import { z } from "zod";

import type { WeekFacts } from "@/lib/agent";

const text = z.string().trim().min(1).max(120);
const count = z.number().int().min(0).max(100_000);
const money = z.number().min(0).max(1e12);

/** The only input the summary accepts: one week's figures, never free text to send to the model. */
export const weekFactsSchema = z.object({
  week: z.number().int().min(1).max(60),
  period: text,
  handovers: count,
  arrEur: money,
  drafts: count,
  acknowledged: count,
  unresolvedCount: count,
  escalated: count,
  reasons: z.array(z.object({ reason: text, count })).max(12),
  topAccounts: z
    .array(
      z.object({
        company: text,
        arrEur: money,
        segment: text,
        healthScore: z.number().min(0).max(100),
        daysToRenewal: z.number().int().min(-100_000).max(100_000),
        reasons: z.array(text).max(6),
        csm: text,
        status: text,
      }),
    )
    .max(8),
  unresolved: z.array(z.object({ company: text, arrEur: money, csm: text, status: text })).max(12),
}) satisfies z.ZodType<WeekFacts>;

export interface WeeklySummary {
  headline: string;
  keyRisks: string[];
  unresolved: string[];
}

export type WeeklySummaryResult =
  { ok: true; summary: WeeklySummary } | { ok: false; error: string };
