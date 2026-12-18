import { connectSlackCredentials } from "@vercel/connect/eve";
import {
  Card,
  Image,
  defaultSlackAuth,
  defineSlackRenderer,
  slackChannel,
  type SlackContext,
  type SlackInboundMessageContext,
  type SlackMessage,
} from "eve/channels/slack";
import { call } from "eve/events";
import { record, type RecentMessage } from "../lib/recent-memory.js";
import { mentionedPeople, nameForSlackId } from "../lib/people.js";

// Attributes an inbound Slack message to a human-readable label. The fixed
// Steven/Amy map wins over Slack profile names, which can be nicknames.
function authorLabel(author: SlackMessage["author"]): string {
  if (!author) return "someone";
  return nameForSlackId(author.userId) ?? author.fullName ?? author.userName ?? `<@${author.userId}>`;
}

// Captures an inbound message into the cross-conversation rolling window
// before dispatch. Fire-and-forget: `record` never throws, but we don't want
// a slow Redis write to delay turn dispatch.
function recordInbound(message: SlackMessage): void {
  const entry: RecentMessage = {
    ts: message.ts,
    channelId: message.channelId,
    threadTs: message.threadTs,
    authorLabel: authorLabel(message.author),
    isPuar: false,
    text: message.markdown || message.text,
  };
  void record(entry);
}

// Slack `ts` is epoch seconds with a microsecond fraction (e.g.
// "1735689600.000200"); eve never converts this for the model, so without this
// the LLM only ever sees the raw string. Rendered in New York time since
// that's the team's home timezone.
const NY_TIMESTAMP_FORMAT = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  dateStyle: "medium",
  timeStyle: "long",
});

function formatSlackTimestamp(ts: string): string {
  return NY_TIMESTAMP_FORMAT.format(new Date(Number(ts) * 1000));
}

// Shared body for every inbound hook: capture into the rolling window and
// inject sender name + human-readable time (eve gives the model a raw Slack
// user id and raw `ts`; names come from the fixed map in lib/people.ts). eve's
// default renderer still posts the "Thinking..." status, so hooks don't.
// An edit re-runs the hook for a message we already recorded, so skip the
// write then to avoid a duplicate entry in the window.
function inboundResult(ctx: SlackContext & { readonly edit?: unknown }, message: SlackMessage) {
  if (!ctx.edit) recordInbound(message);

  const sender = authorLabel(message.author);
  const senderId = message.author?.userId ? ` (Slack ID ${message.author.userId})` : "";
  const context = [
    `The sender of this message is ${sender}${senderId}. It was sent at ${formatSlackTimestamp(message.ts)} (New York time).`,
  ];
  const mentioned = mentionedPeople(message.text);
  if (mentioned.length > 0) context.push(`In this message, ${mentioned.join("; ")}.`);

  return { auth: defaultSlackAuth(message, ctx), context };
}

// Mentions and DMs: always answer.
function onAddressed(ctx: SlackContext, message: SlackMessage) {
  return inboundResult(ctx, message);
}

const THREAD_GUIDANCE =
  "You are part of this Slack thread, so you see replies people send each other. This " +
  "reply doesn't mention you. Answer only if it's meant for you; otherwise call `no_reply` " +
  "right away, without writing any text first.";

// Un-mentioned replies in threads Puar is already part of. eve sends
// `app_mention` and DMs to the hooks above, so this sees plain channel
// messages only. A thread has an active session when Puar was mentioned in it
// (root or reply) or when Puar posted its root (e.g. a reminder nag), so
// `isSubscribed()` covers both. Puar decides per message whether to answer
// and calls `no_reply` otherwise; `status: "deferred"` keeps the thread free
// of a "Thinking..." status unless it actually acts. Requires the
// `message.channels`/`channels:history` (and `message.groups`/
// `groups:history` for private channels) events and scopes on the Connect app.
async function onThreadReply(ctx: SlackInboundMessageContext, message: SlackMessage) {
  // eve already drops Puar's own posts; also ignore other bots.
  if (message.author?.isBot !== false) return null;
  // Mentions belong to onAppMention; eve already drops the `message` copy of
  // one, but guard anyway so a mention can never start a second turn.
  if (ctx.isBotMentioned()) return null;
  // An edit only reaches a thread that already has a session.
  const followed = ctx.edit || (message.threadTs !== message.ts && (await ctx.isSubscribed()));
  if (!followed) return null;

  return {
    ...inboundResult(ctx, message),
    status: "deferred" as const,
    guidance: THREAD_GUIDANCE,
    // Side chat ("lol") arriving while Puar is mid-answer must wait for that
    // turn instead of steering it — otherwise a `no_reply` decision about the
    // side chat could end the turn and drop the original answer.
    turnPolicy: "queue" as const,
  };
}

// Wraps eve's default rendering (replies, status, task cards) with two
// additions: generated images post as a native Block Kit image, and Puar's
// replies are recorded into the rolling-memory window.
//
// Slack only auto-unfurls bare, standalone URLs, and treats bot-posted links
// conservatively — so a generated image URL dropped into the reply text renders
// as a link chip, not a picture. The model still shares the raw URL in its
// reply as a fallback for channels that don't render image blocks (eve web).
//
// It also shows a typing indicator while Puar writes a reply. Un-mentioned
// thread replies use `status: "deferred"` so a `no_reply` turn leaves no
// trace, but that means eve shows no status unless Puar calls a tool, and a
// plain text reply never does. So when reply text starts streaming (by then
// Puar has decided to answer), set the status ourselves. Slack clears it when
// the reply posts; we clear it again when the turn settles in case none did.
const TYPING_STATUS = "is typing...";
const typingTurns = new Set<string>();

const puarRenderer = defineSlackRenderer({
  events: {
    async "content.delta"(event, ctx, next) {
      await next();
      // Only the first record of a part carries its kind.
      const turnId = event.scope?.turnId;
      if (event.data.kind !== "text" || !turnId || typingTurns.has(turnId)) return;
      // turn.settled may land on another instance; keep this from growing.
      if (typingTurns.size >= 500) typingTurns.clear();
      typingTurns.add(turnId);
      try {
        await ctx.channel.thread.startTyping(TYPING_STATUS);
      } catch {
        // A missing indicator isn't worth failing the reply over.
      }
    },

    // Staying quiet: if a stray bit of text already raised the indicator,
    // drop it as soon as the model starts calling `no_reply` (the first
    // `call.input` record names the tool), not when the turn ends.
    async "call.input"(event, ctx, next) {
      await next();
      const turnId = event.scope?.turnId;
      if (event.data.name !== "no_reply" || !turnId || !typingTurns.delete(turnId)) return;
      try {
        await ctx.channel.thread.startTyping();
      } catch {
        // Slack drops the status on its own after a while.
      }
    },

    async "turn.settled"(event, ctx, next) {
      await next();
      const turnId = event.scope?.turnId;
      if (!turnId || !typingTurns.delete(turnId)) return;
      try {
        await ctx.channel.thread.startTyping(); // no argument clears it
      } catch {
        // Slack drops the status on its own after a while.
      }
    },

    async "call.settled"(event, ctx, next) {
      await next();
      if (event.data.outcome !== "completed") return;
      if (call(ctx.view, event.data.callId)?.name !== "generate_puar_image") return;

      const output = event.data.output as { imageUrl?: string; scene?: string } | null | undefined;
      if (!output?.imageUrl) return;

      const alt = output.scene ?? "Puar";
      await ctx.channel.thread.post({
        card: Card({ children: [Image({ url: output.imageUrl, alt })] }),
        fallbackText: alt,
      });
    },

    async "content.completed"(event, ctx, next) {
      await next(); // eve posts the reply
      const { kind, phase, value } = event.data;
      if (phase !== "reply" || kind !== "text" || typeof value !== "string" || !value) return;

      const { channelId, threadTs } = ctx.channel.state;
      if (!channelId) return;
      // The default renderer doesn't hand back the posted message's ts, so
      // score the entry by "now"; it only orders the rolling window.
      const entry: RecentMessage = {
        ts: (Date.now() / 1000).toFixed(6),
        channelId,
        threadTs: threadTs ?? undefined,
        authorLabel: "Puar",
        isPuar: true,
        text: value,
      };
      void record(entry);
    },
  },
});

export default slackChannel({
  credentials: connectSlackCredentials("slack/puar"),
  // Puts each sender's name in the model's <sender> block. Steven and Amy come
  // straight from the fixed map (no API call), so Puar sees their names
  // instead of raw IDs. Anyone else falls back to Slack's `users.info`
  // (needs `users:read`; a failed lookup is skipped and the message still
  // delivers).
  messageContext: {
    users: {
      resolve: async ({ userId }, next) => {
        const name = nameForSlackId(userId);
        return name ? { displayName: name, realName: name } : next();
      },
    },
  },
  onAppMention: onAddressed,
  onDirectMessage: onAddressed,
  onMessage: onThreadReply,
  renderers: [puarRenderer],
});
