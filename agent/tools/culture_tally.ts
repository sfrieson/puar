import { defineTool } from "eve/tools";
import { z } from "zod";
import { tally } from "../lib/culture.js";

export default defineTool({
  description:
    "Show Steven and Amy's culture-year ledger: every logged outing (with ids), " +
    "totals against their event and budget goals, and where an even pace would " +
    "put them by today. Defaults to the current culture year (Dec–Nov).",
  inputSchema: z.object({
    year: z
      .string()
      .regex(/^\d{4}$/)
      .optional()
      .describe("Culture year, named for the year it ends: Dec 2026–Nov 2027 is '2027'."),
  }),
  async execute({ year }) {
    return tally(year);
  },
});
