import { defineDynamic, defineInstructions } from "eve/instructions";
import { getRedis } from "../lib/redis.js";
import { renderProfile } from "../lib/culture-profile.js";

// Puts what Puar knows about Steven and Amy's taste (tastes, plans, trips,
// recent pitches) in context each turn, including scheduled round-ups, so
// suggestions build on it. Skipped when Redis isn't configured or fails.
export default defineDynamic(async (ctx) => {
  if (!getRedis()) return null;
  const content = await ctx.memo(["culture-profile", ctx.turn?.id ?? null], async () => {
    try {
      return await renderProfile();
    } catch (err) {
      console.error("culture-profile: failed", err);
      return null;
    }
  });
  if (!content) return null;
  return defineInstructions({ content });
});
