import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Bot,
  Building2,
  Euro,
  MailCheck,
  Send,
  ShieldAlert,
  Siren,
  UserRound,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, Tooltip, XAxis, YAxis } from "recharts";

import { ReasonTags, SegmentBadge, segmentStyle } from "@/components/badges";
import { SimulatedEmailNote } from "@/components/handover-bits";
import { PageHeader, Panel } from "@/components/page-header";
import { WeeklySummary } from "@/components/weekly-summary";
import { ChartContainer } from "@/components/ui/chart";
import { useAgentData, useHandovers } from "@/hooks/use-agent-data";
import { SEGMENTS } from "@/lib/agent";
import { formatEur, formatEurCompact } from "@/lib/format";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Overview · Scaled CS Agent" },
      {
        name: "description",
        content:
          "Portfolio overview: accounts, ARR, how much the agent handles and which accounts go to a person.",
      },
      {
        property: "og:title",
        content: "Scaled CS Agent: AI + human-in-the-loop customer success",
      },
      {
        property: "og:description",
        content:
          "Watch an AI agent score 300 accounts, draft outreach and hand the right ones to a human CSM.",
      },
      { property: "og:url", content: "https://healthy-handoff-hub.lovable.app" },
      {
        property: "og:image",
        content: "https://healthy-handoff-hub.lovable.app/og-image.png",
      },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Overview,
});

const tooltipStyle = {
  background: "var(--popover)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  fontSize: 12,
  color: "var(--popover-foreground)",
};

function Kpi({
  label,
  value,
  note,
  icon: Icon,
  tone = "bg-accent text-accent-foreground",
}: {
  label: string;
  value: string;
  note: string;
  icon: LucideIcon;
  tone?: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-card">
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-xs font-medium text-muted-foreground">{label}</p>
        <span className={`grid size-7 shrink-0 place-items-center rounded-lg ${tone}`}>
          <Icon className="size-4" />
        </span>
      </div>
      <p className="mt-2 font-display text-2xl font-bold tabular-nums text-card-foreground">
        {value}
      </p>
      <p className="mt-0.5 truncate text-xs text-muted-foreground">{note}</p>
    </div>
  );
}

function Overview() {
  const { analyses, summary } = useAgentData();
  const { kpis } = useHandovers();

  const segments = SEGMENTS.map((segment) => {
    const rows = analyses.filter((a) => a.segment === segment);
    return {
      segment,
      count: rows.length,
      arr: rows.reduce((s, a) => s + a.account.arr_eur, 0),
    };
  });

  const regionMap = new Map<string, number>();
  for (const a of analyses) {
    regionMap.set(a.account.region, (regionMap.get(a.account.region) ?? 0) + a.account.arr_eur);
  }
  const regions = [...regionMap.entries()]
    .map(([region, arr]) => ({ region, arr }))
    .sort((a, b) => b.arr - a.arr);

  const top = analyses
    .filter((a) => a.needsHuman)
    .sort((a, b) => b.account.arr_eur - a.account.arr_eur)
    .slice(0, 10);

  return (
    <>
      <PageHeader
        title="Overview"
        description="What the agent found across the portfolio, and what it passed to a person."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi
          label="Accounts"
          value={summary.accounts.toLocaleString("en-GB")}
          note="In this data set"
          icon={Building2}
        />
        <Kpi
          label="Total ARR"
          value={formatEurCompact(summary.totalArr)}
          note={formatEur(summary.totalArr)}
          icon={Euro}
        />
        <Kpi
          label="Handled by agent"
          value={`${Math.round(summary.agentHandledPct)}%`}
          note={`${summary.agentHandled} accounts`}
          icon={Bot}
        />
        <Kpi
          label="Sent to a human"
          value={summary.sentToHuman.toLocaleString("en-GB")}
          note="Accounts in the queue"
          icon={UserRound}
          tone="bg-foreground text-background"
        />
        <div className="col-span-2 lg:col-span-1">
          <Kpi
            label="ARR at risk"
            value={formatEurCompact(summary.arrAtRisk)}
            note="ARR in At risk accounts"
            icon={ShieldAlert}
            tone="bg-risk/12 text-risk-ink"
          />
        </div>
      </div>

      <div className="mt-5 mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-muted-foreground">Handover emails</h2>
        <SimulatedEmailNote />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Link to="/outbox" className="rounded-xl transition-shadow hover:shadow-md">
          <Kpi
            label="Handovers sent"
            value={kpis.sent.toLocaleString("en-GB")}
            note={
              kpis.drafts > 0 ? `${kpis.drafts} waiting for review` : "Emails sent to the CSM team"
            }
            icon={Send}
          />
        </Link>
        <Kpi
          label="Acknowledged within SLA"
          value={kpis.slaPct === null ? "–" : `${Math.round(kpis.slaPct)}%`}
          note="Within 2 days of sending"
          icon={MailCheck}
          tone="bg-healthy/14 text-healthy-ink"
        />
        <Kpi
          label="Escalations"
          value={kpis.escalations.toLocaleString("en-GB")}
          note="To the CS Manager after 4 days"
          icon={Siren}
          tone="bg-risk/12 text-risk-ink"
        />
      </div>

      <WeeklySummary />

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Segment distribution" hint="Accounts in each health segment">
          <div className="grid items-center gap-4 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)]">
            <ChartContainer config={{}} className="mx-auto aspect-square h-44">
              <PieChart>
                <Tooltip contentStyle={tooltipStyle} />
                <Pie
                  data={segments}
                  dataKey="count"
                  nameKey="segment"
                  innerRadius="62%"
                  outerRadius="100%"
                  paddingAngle={2}
                  strokeWidth={0}
                  isAnimationActive={false}
                >
                  {segments.map((s) => (
                    <Cell key={s.segment} fill={segmentStyle[s.segment].color} />
                  ))}
                </Pie>
              </PieChart>
            </ChartContainer>
            <ul className="space-y-2.5">
              {segments.map((s) => {
                const share = summary.accounts ? (s.count / summary.accounts) * 100 : 0;
                return (
                  <li key={s.segment} data-testid={`segment-${s.segment}`}>
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <SegmentBadge segment={s.segment} />
                      <span className="tabular-nums text-muted-foreground">
                        <span className="font-semibold text-foreground">{s.count}</span> ·{" "}
                        {Math.round(share)}% · {formatEurCompact(s.arr)}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className={`h-full rounded-full ${segmentStyle[s.segment].bar}`}
                        style={{ width: `${share}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </Panel>

        <Panel title="ARR by region" hint="Annual recurring revenue, in euros">
          <ChartContainer config={{}} className="aspect-auto h-56 w-full">
            <BarChart data={regions} layout="vertical" margin={{ left: 0, right: 16 }}>
              <CartesianGrid horizontal={false} />
              <XAxis
                type="number"
                tickFormatter={(v: number) => formatEurCompact(v)}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                type="category"
                dataKey="region"
                width={112}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                cursor={{ fill: "var(--muted)" }}
                contentStyle={tooltipStyle}
                formatter={(value) => [formatEur(Number(value)), "ARR"]}
              />
              <Bar
                dataKey="arr"
                fill="var(--chart-1)"
                radius={[0, 6, 6, 0]}
                barSize={22}
                isAnimationActive={false}
              />
            </BarChart>
          </ChartContainer>
        </Panel>
      </div>

      <Panel
        className="mt-4"
        title="Top 10 human handovers by ARR"
        hint="The largest accounts the agent passed to a person"
        action={
          <Link
            to="/handover"
            className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            Full queue <ArrowRight className="size-4" />
          </Link>
        }
      >
        {top.length === 0 ? (
          <p className="text-sm text-muted-foreground">No accounts need a person right now.</p>
        ) : (
          <ol className="-my-2 divide-y divide-border">
            {top.map((a, i) => (
              <li key={a.account.account_id}>
                <Link
                  to="/accounts/$accountId"
                  params={{ accountId: a.account.account_id }}
                  className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-3 rounded-lg px-1 py-3 transition-colors hover:bg-muted/60"
                >
                  <span className="text-xs tabular-nums text-muted-foreground">{i + 1}</span>
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-semibold text-foreground">
                        {a.account.company_name}
                      </span>
                      <SegmentBadge segment={a.segment} />
                    </span>
                    <span className="mt-1.5 block">
                      <ReasonTags reasons={a.humanReasons} />
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block text-sm font-semibold tabular-nums text-foreground">
                      {formatEur(a.account.arr_eur)}
                    </span>
                    <span className="block text-xs text-muted-foreground">{a.account.region}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </Panel>
    </>
  );
}
