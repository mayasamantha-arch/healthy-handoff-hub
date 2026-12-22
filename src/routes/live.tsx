import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, Pause, Play, RotateCcw } from "lucide-react";

import { OwnerBadge, SegmentBadge } from "@/components/badges";
import { SimulatedEmailNote } from "@/components/handover-bits";
import { PageHeader, Panel } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  RUN_SPEEDS,
  RUN_STEPS,
  useAgentData,
  useAgentRun,
  useHandovers,
} from "@/hooks/use-agent-data";
import type { Analysis } from "@/lib/agent";
import { formatEur, formatPct, formatSigned } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/live")({
  head: () => ({
    meta: [
      { title: "Live run · Scaled CS Agent" },
      {
        name: "description",
        content: "Watch the agent work through every account: read signals, score, triage, act.",
      },
      { property: "og:title", content: "Live run · Scaled CS Agent" },
      {
        property: "og:description",
        content: "Watch the agent work through every account: read signals, score, triage, act.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LiveRun,
});

const LOG_LINES = 120;

function stepText(x: Analysis, step: number): string {
  const a = x.account;
  switch (step) {
    case 0:
      return `Read signals: ${formatPct(x.deploymentRate)} deployed, logins ${formatSigned(a.logins_trend_90d_pct)}, NPS ${a.nps}, ${a.open_p1_tickets} open P1`;
    case 1: {
      const fired = x.rules.filter((r) => r.penalty < 0).length;
      return `Scored health ${x.score}/100 (${fired} ${fired === 1 ? "penalty" : "penalties"})`;
    }
    case 2:
      return x.needsHuman
        ? `Triage: ${x.segment} → needs a human (${x.humanReasons.join("; ")})`
        : `Triage: ${x.segment} → agent keeps it`;
    default:
      return x.needsHuman
        ? `Act: ${x.action} → wrote handover brief`
        : `Act: ${x.action} → drafted email`;
  }
}

function LiveRun() {
  const { analyses } = useAgentData();
  const run = useAgentRun();
  const { assigned, mode } = useHandovers();
  const stepCount = RUN_STEPS.length;

  const processed = Math.floor(run.tick / stepCount);
  const idle = run.tick === 0 && !run.running;
  const currentIndex = Math.min(processed, analyses.length - 1);
  const current = analyses[currentIndex];
  const stepsDone = run.done ? stepCount : run.tick % stepCount;

  let toHuman = 0;
  for (let i = 0; i < processed; i++) if (analyses[i]?.needsHuman) toHuman++;

  const lines: { key: string; index: number; step: number; x: Analysis; mail?: string }[] = [];
  for (let t = run.tick - 1; t >= Math.max(0, run.tick - LOG_LINES); t--) {
    const index = Math.floor(t / stepCount);
    const x = analyses[index];
    if (!x) continue;
    const step = t % stepCount;
    // The handover email follows the Act step, so it sits above it in a newest-first log.
    const csm = step === stepCount - 1 ? assigned.get(x.account.account_id) : undefined;
    if (csm) {
      lines.push({
        key: `${t}-mail`,
        index,
        step,
        x,
        mail:
          mode === "auto"
            ? `✉ Handover sent to ${csm.name}`
            : `✉ Handover draft for ${csm.name} is waiting for review`,
      });
    }
    lines.push({ key: `${t}`, index, step, x });
  }

  const progress = run.totalTicks ? (run.tick / run.totalTicks) * 100 : 0;

  return (
    <>
      <PageHeader
        title="Live run"
        description="Watch the agent work through the accounts one by one, in four steps. One run replays 30 simulated days, so handover emails get opened, acknowledged, reminded and escalated as it goes."
      >
        <SimulatedEmailNote />
      </PageHeader>

      <Panel>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
          <div className="flex flex-wrap items-center gap-2">
            {run.running ? (
              <Button onClick={run.pause} size="lg">
                <Pause className="size-4" /> Pause
              </Button>
            ) : (
              <Button onClick={run.start} size="lg" disabled={analyses.length === 0}>
                <Play className="size-4" />
                {run.done ? "Run again" : idle ? "Run agent" : "Resume"}
              </Button>
            )}
            <Button variant="outline" size="lg" onClick={run.reset} disabled={idle}>
              <RotateCcw className="size-4" /> Reset
            </Button>
          </div>

          <div className="flex items-center gap-2 lg:ml-auto">
            <span className="text-sm text-muted-foreground" id="speed-label">
              Speed
            </span>
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              aria-labelledby="speed-label"
              value={`${run.speed}`}
              onValueChange={(v) => {
                if (v) run.setSpeed(Number(v));
              }}
            >
              {RUN_SPEEDS.map((s) => (
                <ToggleGroupItem
                  key={s}
                  value={`${s}`}
                  aria-label={`${s} times speed`}
                  className="px-3 tabular-nums data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                >
                  {s}×
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        </div>

        <div className="mt-5">
          <div
            role="progressbar"
            aria-label="Run progress"
            aria-valuemin={0}
            aria-valuemax={analyses.length}
            aria-valuenow={processed}
            className="h-2 overflow-hidden rounded-full bg-muted"
          >
            <div className="h-full rounded-full bg-primary" style={{ width: `${progress}%` }} />
          </div>
          <dl className="mt-3 grid grid-cols-3 gap-3 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">Processed</dt>
              <dd className="font-semibold tabular-nums" data-testid="run-processed">
                {processed} / {analyses.length}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Handled by agent</dt>
              <dd className="font-semibold tabular-nums" data-testid="run-agent">
                {processed - toHuman}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Sent to a human</dt>
              <dd className="font-semibold tabular-nums" data-testid="run-human">
                {toHuman}
              </dd>
            </div>
          </dl>
        </div>
      </Panel>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <Panel
          title={run.done ? "Run complete" : idle ? "Ready" : "Working on"}
          hint={
            idle
              ? "Press Run agent to start."
              : run.done
                ? "Every account has been processed."
                : `Account ${currentIndex + 1} of ${analyses.length}`
          }
        >
          {!current || idle ? (
            <ol className="space-y-2">
              {RUN_STEPS.map((s, i) => (
                <li key={s} className="flex items-center gap-3 text-sm text-muted-foreground">
                  <span className="grid size-6 place-items-center rounded-full bg-muted text-xs font-semibold">
                    {i + 1}
                  </span>
                  {s}
                </li>
              ))}
            </ol>
          ) : (
            <>
              <div className="mb-4">
                <p className="truncate font-display text-lg font-bold">
                  {current.account.company_name}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {current.account.account_id} · {current.account.region} ·{" "}
                  {formatEur(current.account.arr_eur)} ARR
                </p>
              </div>
              <ol className="space-y-2">
                {RUN_STEPS.map((s, i) => {
                  const done = i < stepsDone;
                  const active = i === stepsDone && run.running;
                  return (
                    <li
                      key={s}
                      className={cn(
                        "rounded-lg border px-3 py-2.5 transition-colors",
                        done
                          ? "border-border bg-card"
                          : active
                            ? "border-primary/40 bg-accent"
                            : "border-dashed border-border",
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={cn(
                            "grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold",
                            done
                              ? "bg-healthy text-background"
                              : active
                                ? "animate-pulse bg-primary text-primary-foreground"
                                : "bg-muted text-muted-foreground",
                          )}
                        >
                          {done ? <Check className="size-3.5" /> : i + 1}
                        </span>
                        <span
                          className={cn(
                            "text-sm font-medium",
                            !done && !active && "text-muted-foreground",
                          )}
                        >
                          {s}
                        </span>
                        {done && i === 1 ? (
                          <span className="ml-auto text-sm font-semibold tabular-nums">
                            {current.score}/100
                          </span>
                        ) : null}
                        {done && i === 2 ? (
                          <span className="ml-auto flex flex-wrap justify-end gap-1.5">
                            <SegmentBadge segment={current.segment} />
                            <OwnerBadge owner={current.owner} />
                          </span>
                        ) : null}
                        {done && i === 3 ? (
                          <span className="ml-auto text-sm font-semibold">{current.action}</span>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </>
          )}
        </Panel>

        <Panel title="Activity log" hint="Newest first. Select an account to open it.">
          <div
            role="log"
            aria-label="Agent activity"
            className="h-[26rem] overflow-y-auto rounded-lg bg-sidebar p-3 font-mono text-xs leading-relaxed text-sidebar-foreground"
          >
            {lines.length === 0 ? (
              <p className="text-sidebar-foreground/50">Waiting for the agent to start…</p>
            ) : (
              <ul className="space-y-1">
                {lines.map((l) => (
                  <li key={l.key} className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-2">
                    <span className="tabular-nums text-sidebar-foreground/40">
                      {String(l.index + 1).padStart(3, "0")}
                    </span>
                    <span className="min-w-0 break-words">
                      <Link
                        to="/accounts/$accountId"
                        params={{ accountId: l.x.account.account_id }}
                        className="font-medium text-sidebar-accent-foreground underline-offset-2 hover:underline"
                      >
                        {l.x.account.company_name}
                      </Link>{" "}
                      {l.mail ? (
                        <Link
                          to="/outbox"
                          search={{ email: l.x.account.account_id }}
                          className="text-healthy underline-offset-2 hover:underline"
                        >
                          {l.mail}
                        </Link>
                      ) : (
                        <span
                          className={cn(
                            l.step === 2 && l.x.needsHuman && "text-watch",
                            l.step === 3 && "text-sidebar-foreground/70",
                          )}
                        >
                          {stepText(l.x, l.step)}
                        </span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Panel>
      </div>
    </>
  );
}
