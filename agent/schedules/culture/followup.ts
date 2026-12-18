import { defineSchedule } from "eve/schedules";
import slack from "../../channels/slack.js";
import {
  CULTURE_CHANNEL_ID,
  duePlans,
  getSettings,
  markAsked,
} from "../../lib/culture-profile.js";

// Day-after check-ins: each morning, ask how any plan from before today went,
// so Puar can log it in the ledger and learn from their reaction. Posts
// nothing when there's nothing due. A plan is asked about once. Turn off by
// asking Puar (culture_settings → followups).
export default defineSchedule({
  cron: "0 10 * * *",
  timezone: "America/New_York",
  run({ to, waitUntil, appAuth }) {
    waitUntil(
      (async () => {
        const settings = await getSettings();
        if (!settings.followups) return;
        const plans = await duePlans();
        if (plans.length === 0) return;

        const list = plans
          .map((p) => `- [plan ${p.id}] ${p.title}${p.venue ? ` @ ${p.venue}` : ""} on ${p.date}`)
          .join("\n");
        const prompt = [
          `Check in with Steven and Amy about ${plans.length === 1 ? "an outing" : "outings"} they had planned:`,
          list,
          "This post starts its own thread in the channel; they'll reply in it.",
          "Ask how it went, like a friend who wants the gossip. Keep it short; one message. " +
            "Don't call any tools now. When they reply: if they went, check culture_tally first; if it's " +
            "already logged, just remove the plan with remove_culture_note. Otherwise log it with " +
            "log_culture_event (ask the combined cost if you don't know it, and pass the planId). Then ask one quick follow-up " +
            "about what they liked or didn't, and save what you learn with note_taste. " +
            "If they didn't go, remove the plan with remove_culture_note.",
        ].join("\n\n");

        await to(slack, { channelId: CULTURE_CHANNEL_ID }).send(prompt, { auth: appAuth });
        await Promise.all(plans.map(markAsked));
      })().catch((err: unknown) => {
        console.error("culture follow-up failed", err);
      }),
    );
  },
});
