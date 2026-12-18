import { defineTool } from "eve/tools";
import { z } from "zod";
import { addTrip } from "../lib/culture-profile.js";

export default defineTool({
  description:
    "Save a trip Steven and Amy are taking, so you can scout culture events there " +
    "as it gets close (your round-ups add picks for trips starting within about 4 weeks).",
  inputSchema: z.object({
    place: z.string().min(2).describe("Where, e.g. 'Lisbon' or 'Hudson, NY'."),
    start: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .describe("First day, ISO YYYY-MM-DD."),
    end: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional()
      .describe("Last day, ISO YYYY-MM-DD, if known."),
    note: z.string().optional().describe("Anything useful, e.g. 'anniversary trip'."),
  }),
  async execute(input) {
    return { saved: await addTrip(input) };
  },
});
