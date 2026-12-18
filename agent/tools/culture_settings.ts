import { defineTool } from "eve/tools";
import { z } from "zod";
import { SETTINGS, getSettings, setSetting, type SettingName } from "../lib/culture-profile.js";

const names = Object.keys(SETTINGS) as [SettingName, ...SettingName[]];

export default defineTool({
  description:
    "Show or change which of your proactive culture posts are on: " +
    names.map((n) => `${n} (${SETTINGS[n]})`).join("; ") +
    ". Call with no arguments to see them; pass feature and enabled to turn one on or off.",
  inputSchema: z.object({
    feature: z.enum(names).optional(),
    enabled: z.boolean().optional(),
  }),
  async execute({ feature, enabled }) {
    const settings =
      feature && enabled !== undefined ? await setSetting(feature, enabled) : await getSettings();
    return { settings, meanings: SETTINGS };
  },
});
