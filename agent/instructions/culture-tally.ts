import { defineDynamic, defineInstructions } from "eve/instructions";
import { getRedis } from "../lib/redis.js";
import { summarize, tally } from "../lib/culture.js";

// Puts a one-line culture-year tally in Puar's context each turn, so it knows
// where Steven and Amy stand against their goals without calling a tool and
// can bring it up on its own. Skipped when Redis isn't configured or fails.
export default defineDynamic(async (ctx) => {
  if (!getRedis()) return null;
  const line = await ctx.memo(["culture-tally", ctx.turn?.id ?? null], async () => {
    try {
      return summarize(await tally());
    } catch (err) {
      console.error("culture-tally: failed", err);
      return null;
    }
  });
  if (!line) return null;
  return defineInstructions({ content: `# Culture year so far\n\n${line}` });
});
