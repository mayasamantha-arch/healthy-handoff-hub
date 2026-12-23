import { useIsFetching, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, LoaderCircle, RefreshCw, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";

import { SimulatedEmailNote } from "@/components/handover-bits";
import { Panel } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { useHandovers } from "@/hooks/use-agent-data";
import { weekFacts, weeklyDigests } from "@/lib/agent";
import { formatEurCompact, formatSimTime } from "@/lib/format";
import { summariseWeek } from "@/lib/weekly-summary.functions";
import { cn } from "@/lib/utils";

const QUERY_KEY = "weekly-summary";

function Figure({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: string | undefined;
}) {
  return (
    <div className="rounded-lg bg-muted/60 px-3 py-2.5">
      <dt className="truncate text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("mt-0.5 font-display text-lg font-bold tabular-nums", tone)}>{value}</dd>
    </div>
  );
}

function Points({ title, items, empty }: { title: string; items: string[]; empty: string }) {
  return (
    <div className="min-w-0">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </h3>
      {items.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-foreground/90">
          {items.map((item, i) => (
            <li key={i} className="break-words">
              {item}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Overview panel: new handovers per simulated week, put into words by an AI model on request. */
export function WeeklySummary() {
  const { rows, toMs } = useHandovers();
  const digests = useMemo(() => weeklyDigests(rows), [rows]);
  const [picked, setPicked] = useState<number | null>(null);
  const digest = digests.find((d) => d.week === picked) ?? digests[digests.length - 1];

  const day = (hour: number) => formatSimTime(toMs(hour)).split(",")[0] ?? "";
  // The last hour of the week belongs to its last day, not to the first day of the next one.
  const period = digest ? `${day(digest.fromHour)} – ${day(digest.toHour - 1)}` : "";
  const facts = useMemo(() => (digest ? weekFacts(digest, period) : null), [digest, period]);

  const summarise = useServerFn(summariseWeek);
  // Keyed on the figures themselves: when they change, the old text no longer applies.
  const query = useQuery({
    queryKey: [QUERY_KEY, facts],
    queryFn: async () => {
      if (!facts) throw new Error("Nothing to summarise");
      const result = await summarise({ data: facts });
      if (!result.ok) throw new Error(result.error);
      return result.summary;
    },
    enabled: false,
    retry: false,
    staleTime: Infinity,
    gcTime: Infinity,
  });
  // One summary at a time, also while another week's is still being written.
  const busy = useIsFetching({ queryKey: [QUERY_KEY] }) > 0;

  if (!digest || !facts) {
    return (
      <Panel className="mt-4" title="Weekly handover summary" action={<SimulatedEmailNote />}>
        <p className="text-sm text-muted-foreground">No accounts have been handed over yet.</p>
      </Panel>
    );
  }

  const summary = query.data;

  return (
    <Panel
      className="mt-4"
      title="Weekly handover summary"
      hint="New handovers in each simulated week, summarised by AI"
      action={<SimulatedEmailNote className="hidden sm:inline-flex" />}
    >
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Week">
        {digests.map((d) => (
          <button
            key={d.week}
            type="button"
            aria-pressed={d.week === digest.week}
            onClick={() => setPicked(d.week)}
            className={cn(
              "rounded-full border px-3 py-1 text-sm font-medium transition-colors",
              d.week === digest.week
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:bg-muted",
            )}
          >
            Week {d.week}
          </button>
        ))}
        <span className="text-xs text-muted-foreground">{period}</span>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5" data-testid="week-figures">
        <Figure label="New handovers" value={String(digest.rows.length)} />
        <Figure label="ARR handed over" value={formatEurCompact(digest.arr)} />
        <Figure label="Acknowledged" value={String(digest.acknowledged)} tone="text-healthy-ink" />
        <Figure
          label="Not acknowledged"
          value={String(digest.unresolved.length)}
          tone={digest.unresolved.length > 0 ? "text-watch-ink" : undefined}
        />
        <Figure
          label="Escalated"
          value={String(digest.escalated)}
          tone={digest.escalated > 0 ? "text-risk-ink" : undefined}
        />
      </dl>
      {digest.drafts > 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">
          {digest.drafts} of these {digest.drafts === 1 ? "is" : "are"} still a draft waiting for
          review.
        </p>
      ) : null}

      <div className="mt-4 border-t border-border pt-4" aria-live="polite">
        {digest.rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No new handovers in this week.</p>
        ) : summary ? (
          <div data-testid="ai-summary">
            <p className="text-sm font-semibold leading-relaxed text-foreground">
              {summary.headline}
            </p>
            <div className="mt-4 grid gap-5 lg:grid-cols-2">
              <Points title="Key risks" items={summary.keyRisks} empty="No risks stood out." />
              <Points
                title="Unresolved acknowledgements"
                items={summary.unresolved}
                empty="Every handover sent this week has been acknowledged."
              />
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <Sparkles className="size-3.5 shrink-0" />
                Written by AI from this week's figures. Check the Outbox before acting on it.
              </p>
              <div className="flex items-center gap-3">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => void query.refetch()}
                >
                  {busy ? (
                    <LoaderCircle className="size-4 animate-spin" />
                  ) : (
                    <RefreshCw className="size-4" />
                  )}
                  Write again
                </Button>
                <Link
                  to="/outbox"
                  className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                >
                  Outbox <ArrowRight className="size-4" />
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <Button disabled={busy} onClick={() => void query.refetch()}>
              {query.isFetching ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <Sparkles className="size-4" />
              )}
              {query.isFetching ? "Writing summary…" : "Write AI summary"}
            </Button>
            {query.isError && !query.isFetching ? (
              <p role="alert" className="text-sm text-risk-ink">
                {query.error.message}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                Key risks and unacknowledged handovers for week {digest.week}, in a few lines.
              </p>
            )}
          </div>
        )}
      </div>
    </Panel>
  );
}
