import { defineTool } from "eve/tools";
import { z } from "zod";
import { removeNote } from "../lib/culture-profile.js";

export default defineTool({
  description:
    "Remove a saved taste, plan, or trip by its id (shown in brackets in your " +
    "context): a taste that changed or was wrong, a plan that got cancelled, a " +
    "trip that's off.",
  inputSchema: z.object({
    kind: z.enum(["taste", "plan", "trip"]),
    id: z.string().min(1),
  }),
  async execute({ kind, id }) {
    return { removed: await removeNote(kind, id) };
  },
});
