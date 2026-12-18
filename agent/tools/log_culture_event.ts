import { defineTool } from "eve/tools";
import { z } from "zod";
import { logEvent, summarize, tally, cultureYearOf } from "../lib/culture.js";
import { removeNote } from "../lib/culture-profile.js";

export default defineTool({
  description:
    "Log a culture outing Steven and Amy went to (show, exhibit, film, concert, " +
    "fair, etc.) in their culture-year ledger, which tracks events and spend " +
    "against their yearly goals. Returns the updated tally. Check culture_tally " +
    "first if it might already be logged.",
  inputSchema: z.object({
    title: z.string().min(2).describe("What it was, e.g. 'Roy Lichtenstein'."),
    venue: z.string().optional().describe("Where, e.g. 'The Whitney'."),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .describe("When they went, ISO YYYY-MM-DD. Use today if they just went."),
    cost: z
      .number()
      .min(0)
      .describe(
        "Total dollars for both of them combined (e.g. $30 each → 60). 0 if free.",
      ),
    note: z.string().optional().describe("Optional short note, e.g. who went or a reaction."),
    planId: z
      .string()
      .optional()
      .describe("If this was a saved plan, its id, so the plan is cleared."),
  }),
  async execute({ planId, ...input }) {
    const event = await logEvent(input);
    if (planId) await removeNote("plan", planId);
    const t = await tally(cultureYearOf(event.date));
    return { logged: event, tally: summarize(t) };
  },
});
