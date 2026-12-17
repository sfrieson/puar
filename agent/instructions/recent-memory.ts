import { defineDynamic, defineInstructions } from "eve/instructions";
import { renderRecentContext, slackThreadOf } from "../lib/recent-memory.js";

// Injects the rolling window of recent cross-conversation messages into Puar's
// context each turn. The current Slack thread (read from the channel metadata
// eve records for the session) is excluded so Puar never sees a message twice —
// once in live history and once here. Returns null when there's nothing to add,
// which composes cleanly after the always-on agent/instructions.md.
export default defineDynamic(async (ctx) => {
  const thread = slackThreadOf(ctx.channel);
  const exclude = thread?.threadTs ? { channelId: thread.channelId, threadTs: thread.threadTs } : null;

  // Runs before every model call; memo on the turn so Redis is read once per turn.
  const markdown = await ctx.memo(["recent-memory", ctx.turn?.id ?? null], () =>
    renderRecentContext(exclude),
  );
  if (!markdown) return null;
  return defineInstructions({ content: markdown });
});
