import { defineSchedule } from "eve/schedules";
import slack from "../../channels/slack.js";
import { todayInNY } from "../../lib/culture.js";
import {
  CULTURE_CHANNEL_ID,
  getSettings,
  listTrips,
  tripIsSoon,
} from "../../lib/culture-profile.js";

// Twice-weekly culture round-up: Monday for the week ahead, Thursday for the
// weekend. Puar searches the web with their tastes, plans, trips and the
// culture-year tally in context (dynamic instructions), and posts a new thread
// in the channel. Replies in that thread reach Puar like any thread it started.
// Turn off by asking Puar (culture_settings → roundups).
export default defineSchedule({
  cron: "0 9 * * 1,4",
  timezone: "America/New_York",
  run({ to, waitUntil, appAuth }) {
    waitUntil(
      (async () => {
        const settings = await getSettings();
        if (!settings.roundups) return;

        const today = todayInNY();
        const isMonday = new Date(`${today}T12:00:00Z`).getUTCDay() === 1;
        const soonTrips = (await listTrips(today).catch(() => [])).filter((t) =>
          tripIsSoon(t, today),
        );

        const parts = [
          `It's ${isMonday ? "Monday morning" : "Thursday morning"}. Post your culture round-up for Steven and Amy: ` +
            (isMonday
              ? "what's worth doing in NYC this week, with a nod to next weekend."
              : "what's worth doing in NYC this weekend, plus anything coming up next week worth booking now."),
          "This post starts its own thread in the channel; they may reply in it.",
          "Use web_search (and web_fetch when you need details) to find 3-5 picks that fit what you know about their taste. " +
            "Put things closing soon first. Mix it up: art, film, theater, music, talks, oddball stuff. " +
            "Keep the culture-year pace and budget in mind (a free pick is great when they're ahead on spend). " +
            "Skip anything you recently pitched unless it's closing and worth a last nudge.",
          "For each pick: what it is, where, the key dates or price if you found them, and a link. " +
            "Only include facts you found; never invent dates, prices, or links.",
        ];
        if (soonTrips.length) {
          parts.push(
            `They have a trip coming up: ${soonTrips
              .map((t) => `${t.place} (${t.start}${t.end ? ` to ${t.end}` : ""})`)
              .join("; ")}. Add a short section with 1-3 picks for while they're there.`,
          );
        }
        parts.push(
          "If you haven't pitched a day trip or weekend getaway recently, you may add one thing worth a day " +
            "or weekend trip from NYC (Hudson Valley, Philly, Dia Beacon, etc.). Not every time.",
          "Write it like a friend texting, not a listings page: short, opinionated, Slack-formatted.",
        );
        if (settings.roundupQuestion) {
          parts.push(
            "End with one quick, fun question that helps you learn their taste (don't repeat one you already asked).",
          );
        }
        parts.push(
          "Before you post, call note_pitched with short titles of each pick" +
            (settings.roundupQuestion ? " and the question (prefixed 'Q: ')." : "."),
        );

        await to(slack, { channelId: CULTURE_CHANNEL_ID }).send(parts.join("\n\n"), { auth: appAuth });
      })().catch((err: unknown) => {
        console.error("culture round-up failed", err);
      }),
    );
  },
});
