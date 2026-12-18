import { defineTool } from "eve/tools";
import { z } from "zod";
import { cultureYearOf, removeEvent, summarize, tally } from "../lib/culture.js";

export default defineTool({
  description:
    "Remove a culture outing from the ledger, to fix a mistake or a duplicate. " +
    "Get its id and date from culture_tally. To correct an entry, remove it and " +
    "log it again.",
  inputSchema: z.object({
    id: z.string().describe("The event id from culture_tally."),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .describe("The event's date, ISO YYYY-MM-DD, as shown in culture_tally."),
  }),
  async execute({ id, date }) {
    const year = cultureYearOf(date);
    const removed = await removeEvent(id, year);
    return { removed, tally: summarize(await tally(year)) };
  },
});
