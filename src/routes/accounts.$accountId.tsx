import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Mail,
  Minus,
  NotebookPen,
  TriangleAlert,
} from "lucide-react";

import { OwnerBadge, SegmentBadge, segmentStyle } from "@/components/badges";
import { CopyButton } from "@/components/copy-button";
import { SimulatedEmailNote, StatusBadge } from "@/components/handover-bits";
import { PageHeader, Panel } from "@/components/page-header";
import { useAgentData, useHandovers } from "@/hooks/use-agent-data";
import { formatEur, formatPct, formatSigned } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/accounts/$accountId")({
  head: () => ({
    meta: [
      { title: "Account · Scaled CS Agent" },
      {
        name: "description",
        content:
          "One account's signals, health score, triage checks and the agent's drafted output.",
      },
      { property: "og:title", content: "Account · Scaled CS Agent" },
      {
        property: "og:description",
        content:
          "One account's signals, health score, triage checks and the agent's drafted output.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AccountPage,
});

function Signal({
  label,
  value,
  note,
  flag,
}: {
  label: string;
  value: string;
  note?: string;
  flag?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border bg-card p-3.5 shadow-card",
        flag ? "border-risk/35" : "border-border",
      )}
    >
      <p className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="truncate">{label}</span>
        {flag ? (
          <TriangleAlert className="size-3.5 shrink-0 text-risk" aria-label="Flagged" />
        ) : null}
      </p>
      <p className="mt-1 truncate text-base font-semibold text-card-foreground">{value}</p>
      {note ? <p className="truncate text-xs text-muted-foreground">{note}</p> : null}
    </div>
  );
}

function ScoreRing({ score, color }: { score: number; color: string }) {
  const r = 42;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative size-28 shrink-0">
      <svg viewBox="0 0 100 100" className="size-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--muted)" strokeWidth="9" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={`${(score / 100) * c} ${c}`}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <p
            className="font-display text-3xl font-bold leading-none tabular-nums"
            data-testid="health-score"
          >
            {score}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">of 100</p>
        </div>
      </div>
    </div>
  );
}

function AccountPage() {
  const { accountId } = Route.useParams();
  const { byId } = useAgentData();
  const { assigned, byAccount } = useHandovers();
  const x = byId.get(accountId);

  const back = (
    <Link
      to="/handover"
      className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="size-4" /> Handover queue
    </Link>
  );

  if (!x) {
    return (
      <>
        {back}
        <PageHeader
          title="Account not found"
          description={`There is no account with the ID ${accountId} in the current data.`}
        />
      </>
    );
  }

  const a = x.account;
  const csm = assigned.get(a.account_id);
  const mail = byAccount.get(a.account_id);
  const flagged = new Set(x.rules.filter((r) => r.penalty < 0).map((r) => r.id));
  const copyText =
    x.output.kind === "email"
      ? `Subject: ${x.output.subject}\n\n${x.output.body}`
      : `${x.output.title}\n\n${x.output.body}`;

  return (
    <>
      {back}
      <PageHeader
        title={a.company_name}
        description={`${a.account_id} · ${a.product} · ${a.country}, ${a.region} · ${a.channel}`}
      >
        <div className="flex flex-wrap gap-2">
          <SegmentBadge segment={x.segment} />
          <OwnerBadge owner={x.owner} />
        </div>
      </PageHeader>

      <h2 className="mb-2 text-sm font-semibold text-muted-foreground">Signals</h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
        <Signal label="ARR" value={formatEur(a.arr_eur)} />
        <Signal
          label="Licences deployed"
          value={formatPct(x.deploymentRate)}
          note={`${a.licences_deployed} of ${a.licences_purchased}`}
          flag={flagged.has("deployment")}
        />
        <Signal label="Active users, 30 days" value={a.active_users_30d.toLocaleString("en-GB")} />
        <Signal
          label="Logins trend, 90 days"
          value={formatSigned(a.logins_trend_90d_pct)}
          flag={flagged.has("logins")}
        />
        <Signal
          label="Tickets, 90 days"
          value={`${a.support_tickets_90d}`}
          flag={flagged.has("tickets")}
        />
        <Signal label="Open P1 tickets" value={`${a.open_p1_tickets}`} flag={flagged.has("p1")} />
        <Signal label="NPS" value={`${a.nps}`} flag={flagged.has("nps")} />
        <Signal
          label="Email sentiment"
          value={a.last_email_sentiment.charAt(0).toUpperCase() + a.last_email_sentiment.slice(1)}
          flag={flagged.has("sentiment")}
        />
        <Signal
          label="Champion"
          value={a.champion_left ? "Left" : "In place"}
          flag={flagged.has("champion")}
        />
        <Signal
          label="Since CSM contact"
          value={`${a.days_since_csm_contact} days`}
          flag={flagged.has("csm")}
        />
        <Signal label="Renewal" value={a.renewal_date} note={`In ${a.days_to_renewal} days`} />
        <Signal label="Next action" value={x.action} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Health score" hint="Starts at 100. Each rule that fires takes points away.">
          <div className="flex items-center gap-5">
            <ScoreRing score={x.score} color={segmentStyle[x.segment].color} />
            <div className="min-w-0">
              <SegmentBadge segment={x.segment} />
              <p className="mt-2 text-sm text-muted-foreground">
                {flagged.size === 0
                  ? "No rule fired for this account."
                  : `${flagged.size} of ${x.rules.length} rules fired, taking ${Math.abs(
                      x.rules.reduce((s, r) => s + r.penalty, 0),
                    )} points.`}
              </p>
            </div>
          </div>
          <ul className="mt-5 divide-y divide-border border-t border-border">
            {x.rules.map((r) => (
              <li
                key={r.id}
                data-testid={`rule-${r.id}`}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    {r.label}{" "}
                    <span className="font-normal text-muted-foreground">· {r.observed}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">{r.rule}</p>
                </div>
                <span
                  className={cn(
                    "rounded-md px-2 py-0.5 text-sm font-semibold tabular-nums",
                    r.penalty < 0 ? "bg-risk/12 text-risk-ink" : "bg-muted text-muted-foreground",
                  )}
                >
                  {r.penalty < 0 ? `−${Math.abs(r.penalty)}` : "0"}
                </span>
              </li>
            ))}
          </ul>
        </Panel>

        <div className="space-y-4">
          <Panel
            title="Human-touch checks"
            hint="If any check is met, the account goes to a person."
            action={<OwnerBadge owner={x.owner} />}
          >
            <ul className="space-y-2">
              {x.checks.map((c) => (
                <li
                  key={c.id}
                  data-testid={`check-${c.id}`}
                  data-triggered={c.triggered}
                  className={cn(
                    "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-lg border px-3 py-2 text-sm",
                    c.triggered
                      ? "border-primary/30 bg-accent text-accent-foreground"
                      : "border-border text-muted-foreground",
                  )}
                >
                  <span
                    className={cn(
                      "grid size-5 place-items-center rounded-full",
                      c.triggered ? "bg-primary text-primary-foreground" : "bg-muted",
                    )}
                  >
                    {c.triggered ? <Check className="size-3" /> : <Minus className="size-3" />}
                  </span>
                  <span className={c.triggered ? "font-medium" : ""}>{c.label}</span>
                  <span className="text-xs">{c.triggered ? "Met" : "Not met"}</span>
                </li>
              ))}
            </ul>
          </Panel>

          {csm ? (
            <Panel
              title="Assigned CSM"
              hint={`Covers ${csm.role === "CS Manager" ? "all regions" : csm.regions.join(", ")} · speaks ${csm.languages.join(", ")}`}
              action={mail ? <StatusBadge status={mail.status} /> : undefined}
            >
              <div data-testid="assigned-csm">
                <p className="text-base font-semibold text-foreground">{csm.name}</p>
                <p className="break-words text-sm text-muted-foreground">
                  {csm.role === "CS Manager" ? "CS Manager" : "Customer Success Manager"} ·{" "}
                  {csm.email}
                </p>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                {mail ? (
                  <Link
                    to="/outbox"
                    search={{ email: a.account_id }}
                    className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                  >
                    Open the handover email <ArrowRight className="size-4" />
                  </Link>
                ) : (
                  <span className="text-sm text-muted-foreground">
                    The agent has not reached this account in the current Live run yet.
                  </span>
                )}
                <SimulatedEmailNote />
              </div>
            </Panel>
          ) : null}

          <Panel
            title={x.output.kind === "email" ? "Drafted email" : "Handover brief"}
            hint={
              x.output.kind === "email"
                ? `Written by the agent for the "${x.action}" play.`
                : "Written by the agent for the person taking over."
            }
            action={
              <CopyButton
                text={copyText}
                label={x.output.kind === "email" ? "Copy email" : "Copy brief"}
              />
            }
          >
            <div className="rounded-lg border border-border bg-muted/40 p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                {x.output.kind === "email" ? (
                  <Mail className="size-4 shrink-0 text-primary" />
                ) : (
                  <NotebookPen className="size-4 shrink-0 text-primary" />
                )}
                <span className="min-w-0">
                  {x.output.kind === "email" ? `Subject: ${x.output.subject}` : x.output.title}
                </span>
              </p>
              <pre
                data-testid="agent-output"
                className="mt-3 whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-foreground/85"
              >
                {x.output.body}
              </pre>
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}
