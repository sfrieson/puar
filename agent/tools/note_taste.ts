import { defineTool } from "eve/tools";
import { z } from "zod";
import { addTaste } from "../lib/culture-profile.js";

export default defineTool({
  description:
    "Save something you learned about Steven's or Amy's culture taste: a like, a " +
    "dislike, a favorite artist, a 'never again', a kind of outing they want more " +
    "of. Keep each note short and specific. It shows up in your context from then on.",
  inputSchema: z.object({
    who: z
      .enum(["Steven", "Amy", "both"])
      .describe("Whose taste it is. 'both' only when it's clearly shared."),
    text: z
      .string()
      .min(3)
      .max(300)
      .describe("The taste, e.g. 'loves small-gallery photography shows; skips blockbuster retrospectives'."),
  }),
  async execute({ who, text }) {
    return { saved: await addTaste(who, text) };
  },
});
