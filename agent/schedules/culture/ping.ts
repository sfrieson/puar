import { defineSchedule } from "eve/schedules";
import slack from "../../channels/slack.js";
import { CULTURE_CHANNEL_ID, getSettings } from "../../lib/culture-profile.js";

// One standalone taste question a week (Saturday late morning), to learn what
// Steven and Amy are into between round-ups. Weekly on purpose: with two
// round-ups and day-after check-ins, more would be noise. Turn off by asking
// Puar (culture_settings → pings).
export default defineSchedule({
  cron: "0 11 * * 6",
  timezone: "America/New_York",
  run({ to, waitUntil, appAuth }) {
    waitUntil(
      (async () => {
        const settings = await getSettings();
        if (!settings.pings) return;

        const prompt = [
          "Post one quick, playful question to Steven and Amy that helps you learn their culture taste.",
          "This post starts its own thread in the channel; they may reply in it.",
          "Make it specific and easy to answer in a few words: a this-or-that, a 'never / someday / yes please', " +
            "a 'what was the last thing that blew you away', a hot take to react to. " +
            "Aim at a gap in what you know about them, and don't repeat a question you already asked.",
          "One or two lines, in your voice. No tools other than note_pitched: call it with the question " +
            "prefixed 'Q: ' before you post.",
        ].join("\n\n");

        await to(slack, { channelId: CULTURE_CHANNEL_ID }).send(prompt, { auth: appAuth });
      })().catch((err: unknown) => {
        console.error("culture ping failed", err);
      }),
    );
  },
});
