import { Link } from "@tanstack/react-router";
import { BellRing, Check, MailX, ShieldAlert } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import type { HandoverRow } from "@/hooks/use-agent-data";
import { useHandovers } from "@/hooks/use-agent-data";
import {
  CS_MANAGER,
  ESCALATE_AFTER_H,
  REMINDER_AFTER_H,
  type Csm,
  type HandoverStatus,
} from "@/lib/agent";
import { formatEur, formatSimTime } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Shown on every screen that has to do with handover emails. */
export function SimulatedEmailNote({ className }: { className?: string }) {
  return (
    <span
      data-testid="simulated-email-note"
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-watch/50 bg-watch/15 px-2.5 py-1 text-xs font-medium text-watch-ink",
        className,
      )}
    >
      <MailX className="size-3.5 shrink-0" />
      Simulated – no real emails are sent
    </span>
  );
}

const statusStyle: Record<HandoverStatus, string> = {
  Draft: "bg-muted text-muted-foreground",
  Sent: "bg-accent text-accent-foreground",
  Opened: "bg-expansion/12 text-expansion-ink",
  Acknowledged: "bg-healthy/14 text-healthy-ink",
  "Reminder sent": "bg-watch/20 text-watch-ink",
  Escalated: "bg-risk/12 text-risk-ink",
};

export function StatusBadge({ status }: { status: HandoverStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium",
        statusStyle[status],
      )}
    >
      {status}
    </span>
  );
}

export function CsmName({ csm, className }: { csm: Csm; className?: string }) {
  const initials = csm.name
    .split(" ")
    .map((p) => p.charAt(0))
    .join("")
    .slice(0, 2);
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2", className)}>
      <span
        aria-hidden="true"
        className="grid size-6 shrink-0 place-items-center rounded-full bg-accent text-[10px] font-semibold text-accent-foreground"
      >
        {initials}
      </span>
      <span className="truncate">{csm.name}</span>
    </span>
  );
}

function Notice({ tone, children }: { tone: string; children: ReactNode }) {
  return (
    <p className={cn("flex items-start gap-2 rounded-lg px-3 py-2 text-sm", tone)}>{children}</p>
  );
}

/** One handover email, laid out like a message in an inbox. */
export function EmailPreview({ row, actions }: { row: HandoverRow; actions?: ReactNode }) {
  const { toMs, acknowledge } = useHandovers();
  const time = (hour: number) => formatSimTime(toMs(hour));
  const a = row.analysis.account;
  const isDraft = row.status === "Draft";
  const reminded = row.sentAt !== null && (row.status === "Reminder sent" || row.escalated);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={row.status} />
        <SimulatedEmailNote />
      </div>

      <dl className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
        <dt className="text-muted-foreground">From</dt>
        <dd className="break-words">Scaled CS Agent &lt;agent@example.com&gt;</dd>
        <dt className="text-muted-foreground">To</dt>
        <dd className="break-words">
          {row.csm.name} &lt;{row.csm.email}&gt;
        </dd>
        {row.escalated ? (
          <>
            <dt className="text-muted-foreground">Cc</dt>
            <dd className="break-words">
              {CS_MANAGER.name} &lt;{CS_MANAGER.email}&gt;
            </dd>
          </>
        ) : null}
        <dt className="text-muted-foreground">{isDraft ? "Status" : "Sent"}</dt>
        <dd>
          {row.sentAt === null || isDraft ? "Not sent yet, waiting for review" : time(row.sentAt)}
        </dd>
        <dt className="text-muted-foreground">Account</dt>
        <dd className="min-w-0">
          <Link
            to="/accounts/$accountId"
            params={{ accountId: a.account_id }}
            className="font-medium text-primary hover:underline"
          >
            {a.company_name}
          </Link>{" "}
          · {formatEur(a.arr_eur)} ARR
        </dd>
      </dl>

      {reminded && row.sentAt !== null ? (
        <Notice tone="bg-watch/15 text-watch-ink">
          <BellRing className="mt-0.5 size-4 shrink-0" />
          Reminder sent to {row.csm.name} on {time(row.sentAt + REMINDER_AFTER_H)}, 2 days after
          sending.
        </Notice>
      ) : null}
      {row.escalated && row.sentAt !== null ? (
        <Notice tone="bg-risk/10 text-risk-ink">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" />
          Escalated to {CS_MANAGER.name} (CS Manager) on {time(row.sentAt + ESCALATE_AFTER_H)}, 4
          days after sending.
        </Notice>
      ) : null}

      <article className="rounded-xl border border-border bg-card shadow-card">
        <h3
          className="break-words border-b border-border px-4 py-3 text-base font-semibold text-card-foreground"
          data-testid="email-subject"
        >
          {row.subject}
        </h3>
        <pre
          data-testid="email-body"
          className="whitespace-pre-wrap break-words px-4 py-4 font-sans text-sm leading-relaxed text-foreground/85"
        >
          {row.body}
        </pre>
        <div className="border-t border-border px-4 py-4">
          {row.status === "Acknowledged" && row.ackAt !== null ? (
            <p className="inline-flex items-center gap-2 text-sm font-medium text-healthy-ink">
              <Check className="size-4" /> Acknowledged by {row.csm.name} on {time(row.ackAt)}
            </p>
          ) : (
            <>
              <Button disabled={isDraft} onClick={() => acknowledge(row.id)}>
                <Check className="size-4" /> Acknowledge handover
              </Button>
              {isDraft ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  The CSM can acknowledge once the email has been sent.
                </p>
              ) : null}
            </>
          )}
        </div>
      </article>

      {actions}
    </div>
  );
}
