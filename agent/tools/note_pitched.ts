import { defineTool } from "eve/tools";
import { z } from "zod";
import { addPitches } from "../lib/culture-profile.js";

export default defineTool({
  description:
    "Record what you just pitched in a round-up or asked in a taste question, so " +
    "future posts don't repeat it. Use short titles, e.g. 'Lichtenstein @ Whitney' " +
    "or 'Q: musicals, guilty pleasure or hard pass?'.",
  inputSchema: z.object({
    titles: z.array(z.string().min(2).max(200)).min(1).max(10),
  }),
  async execute({ titles }) {
    return { recorded: (await addPitches(titles)).length };
  },
});
