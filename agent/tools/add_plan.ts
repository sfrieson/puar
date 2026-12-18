import { defineTool } from "eve/tools";
import { z } from "zod";
import { addPlan } from "../lib/culture-profile.js";

export default defineTool({
  description:
    "Save a culture outing Steven and Amy plan to go to on a specific date (a show " +
    "they booked, an exhibit they're seeing Saturday). The morning after, you'll " +
    "check in to ask how it went and offer to log it.",
  inputSchema: z.object({
    title: z.string().min(2).describe("What it is, e.g. 'Hamlet at the Public'."),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .describe("When they're going, ISO YYYY-MM-DD."),
    venue: z.string().optional().describe("Where, if known."),
  }),
  async execute(input) {
    return { saved: await addPlan(input) };
  },
});
