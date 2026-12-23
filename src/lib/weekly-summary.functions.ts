import { createServerFn } from "@tanstack/react-start";

import { weekFactsSchema } from "@/lib/weekly-summary";
import { writeWeeklySummary } from "@/lib/weekly-summary.server";

/** Writes the AI summary of one week of handovers from that week's figures. */
export const summariseWeek = createServerFn({ method: "POST" })
  .inputValidator((data) => weekFactsSchema.parse(data))
  .handler(async ({ data }) => writeWeeklySummary(data));
