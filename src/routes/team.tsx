import { createFileRoute, Link } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";

import { SimulatedEmailNote } from "@/components/handover-bits";
import { PageHeader } from "@/components/page-header";
import { useHandovers } from "@/hooks/use-agent-data";
import { CSM_TEAM } from "@/lib/agent";

export const Route = createFileRoute("/team")({
  head: () => ({
    meta: [
      { title: "Team · Scaled CS Agent" },
      {
        name: "description",
        content:
          "The simulated CSM team: who covers which region and language, and how many handovers each has open.",
      },
      { property: "og:title", content: "Team · Scaled CS Agent" },
      {
        property: "og:description",
        content:
          "The simulated CSM team: who covers which region and language, and how many handovers each has open.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Team,
});

function Chips({ items }: { items: string[] }) {
  return (
    <span className="flex flex-wrap gap-1">
      {items.map((i) => (
        <span
          key={i}
          className="whitespace-nowrap rounded-md border border-border bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-secondary-foreground"
        >
          {i}
        </span>
      ))}
    </span>
  );
}

function Team() {
  const { rows } = useHandovers();
  const escalated = rows.filter((r) => r.status === "Escalated").length;

  return (
    <>
      <PageHeader
        title="Team"
        description="The fictional CSMs the agent hands accounts to. An open handover is one that has not been acknowledged yet."
      >
        <SimulatedEmailNote />
      </PageHeader>

      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {CSM_TEAM.map((c) => {
          const mine = rows.filter((r) => r.csm.id === c.id);
          const manager = c.role === "CS Manager";
          const open =
            mine.filter((r) => r.status !== "Acknowledged" && r.status !== "Escalated").length +
            (manager ? escalated : 0);
          return (
            <li
              key={c.id}
              data-testid={`csm-${c.id}`}
              className="rounded-xl border border-border bg-card p-4 shadow-card"
            >
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                <div className="min-w-0">
                  <p className="truncate font-display text-base font-bold text-card-foreground">
                    {c.name}
                  </p>
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    {manager ? <ShieldAlert className="size-3.5 shrink-0 text-risk" /> : null}
                    {manager ? "CS Manager · escalation contact" : "Customer Success Manager"}
                  </p>
                  <p className="mt-1 break-all text-sm text-foreground/80">{c.email}</p>
                </div>
                <div className="text-right">
                  <p
                    className="font-display text-2xl font-bold tabular-nums text-card-foreground"
                    data-testid="open-handovers"
                  >
                    {open}
                  </p>
                  <p className="text-xs text-muted-foreground">open handovers</p>
                </div>
              </div>

              <dl className="mt-4 space-y-2 text-sm">
                <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-2">
                  <dt className="text-xs text-muted-foreground">Regions</dt>
                  <dd>
                    <Chips items={manager ? ["All regions"] : c.regions} />
                  </dd>
                </div>
                <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-2">
                  <dt className="text-xs text-muted-foreground">Languages</dt>
                  <dd>
                    <Chips items={c.languages} />
                  </dd>
                </div>
                <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-2">
                  <dt className="text-xs text-muted-foreground">
                    {manager ? "Escalated" : "Assigned"}
                  </dt>
                  <dd className="text-xs text-muted-foreground">
                    {manager
                      ? `${escalated} handover${escalated === 1 ? "" : "s"} escalated to her`
                      : `${mine.length} handover${mine.length === 1 ? "" : "s"} in total`}
                  </dd>
                </div>
              </dl>
            </li>
          );
        })}
      </ul>

      <p className="mt-4 text-sm text-muted-foreground">
        See every email in the{" "}
        <Link to="/outbox" className="font-medium text-primary hover:underline">
          Outbox
        </Link>
        .
      </p>
    </>
  );
}
