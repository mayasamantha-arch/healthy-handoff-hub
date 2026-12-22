import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, ArrowUpDown, X } from "lucide-react";

import { ReasonTags, SegmentBadge } from "@/components/badges";
import { CsmName, SimulatedEmailNote, StatusBadge } from "@/components/handover-bits";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAgentData, useHandovers } from "@/hooks/use-agent-data";
import { SEGMENTS, type Analysis } from "@/lib/agent";
import { formatEur } from "@/lib/format";

type SortKey = "company" | "segment" | "score" | "arr" | "renewal";
const SORT_KEYS: readonly SortKey[] = ["company", "segment", "score", "arr", "renewal"];

interface QueueSearch {
  region?: string;
  segment?: string;
  channel?: string;
  sort?: string;
  dir?: string;
}
type FilterKey = "region" | "segment" | "channel";

export const Route = createFileRoute("/handover")({
  validateSearch: (search: Record<string, unknown>): QueueSearch => {
    const out: QueueSearch = {};
    for (const key of ["region", "segment", "channel", "sort", "dir"] as const) {
      const value = search[key];
      if (typeof value === "string" && value !== "") out[key] = value;
    }
    return out;
  },
  head: () => ({
    meta: [
      { title: "Handover queue · Scaled CS Agent" },
      {
        name: "description",
        content: "Accounts the agent passed to a person, with the reasons for each handover.",
      },
      { property: "og:title", content: "Handover queue · Scaled CS Agent" },
      {
        property: "og:description",
        content: "Accounts the agent passed to a person, with the reasons for each handover.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: HandoverQueue,
});

const sorters: Record<SortKey, (a: Analysis, b: Analysis) => number> = {
  company: (a, b) => a.account.company_name.localeCompare(b.account.company_name),
  segment: (a, b) => SEGMENTS.indexOf(a.segment) - SEGMENTS.indexOf(b.segment),
  score: (a, b) => a.score - b.score,
  arr: (a, b) => a.account.arr_eur - b.account.arr_eur,
  renewal: (a, b) => a.account.days_to_renewal - b.account.days_to_renewal,
};

function HandoverQueue() {
  const { analyses } = useAgentData();
  const { assigned, byAccount } = useHandovers();
  const search = Route.useSearch();
  const setSearch = Route.useNavigate();
  const navigate = useNavigate();

  const queue = analyses.filter((a) => a.needsHuman);
  const options = (pick: (a: Analysis) => string) => [...new Set(queue.map(pick))].sort();
  const regions = options((a) => a.account.region);
  const channels = options((a) => a.account.channel);

  const sort: SortKey = SORT_KEYS.find((k) => k === search.sort) ?? "arr";
  const dir = search.dir === "asc" || search.dir === "desc" ? search.dir : "desc";

  const rows = queue
    .filter(
      (a) =>
        (!search.region || a.account.region === search.region) &&
        (!search.segment || a.segment === search.segment) &&
        (!search.channel || a.account.channel === search.channel),
    )
    .sort((a, b) => sorters[sort](a, b) * (dir === "asc" ? 1 : -1));

  const setFilter = (key: FilterKey, value: string) =>
    void setSearch({
      to: ".",
      replace: true,
      search: (prev) => {
        const next = { ...prev };
        if (value === "all") delete next[key];
        else next[key] = value;
        return next;
      },
    });

  const toggleSort = (key: SortKey) =>
    void setSearch({
      to: ".",
      replace: true,
      search: (prev) => ({
        ...prev,
        sort: key,
        dir: sort === key ? (dir === "asc" ? "desc" : "asc") : key === "company" ? "asc" : "desc",
      }),
    });

  const filtered = Boolean(search.region || search.segment || search.channel);

  const Head = ({
    label,
    k,
    className = "",
  }: {
    label: string;
    k: SortKey;
    className?: string;
  }) => (
    <th
      scope="col"
      aria-sort={sort === k ? (dir === "asc" ? "ascending" : "descending") : "none"}
      className={`px-3 py-2.5 font-medium ${className}`}
    >
      <button
        type="button"
        onClick={() => toggleSort(k)}
        className="inline-flex items-center gap-1 rounded hover:text-foreground"
      >
        {label}
        {sort !== k ? (
          <ArrowUpDown className="size-3.5 opacity-40" />
        ) : dir === "asc" ? (
          <ArrowUp className="size-3.5 text-primary" />
        ) : (
          <ArrowDown className="size-3.5 text-primary" />
        )}
      </button>
    </th>
  );

  const Filter = ({
    label,
    k,
    values,
  }: {
    label: string;
    k: FilterKey;
    values: readonly string[];
  }) => (
    <Select value={search[k] ?? "all"} onValueChange={(v) => setFilter(k, v)}>
      <SelectTrigger aria-label={label} className="h-9 w-full bg-card sm:w-44">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All {label.toLowerCase()}s</SelectItem>
        {values.map((v) => (
          <SelectItem key={v} value={v}>
            {v}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return (
    <>
      <PageHeader
        title="Handover queue"
        description="Accounts the agent decided a person should own, who they were assigned to, and why."
      >
        <SimulatedEmailNote />
      </PageHeader>

      <div className="mb-3 grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
        <Filter label="Region" k="region" values={regions} />
        <Filter label="Segment" k="segment" values={SEGMENTS} />
        <Filter label="Channel" k="channel" values={channels} />
        {filtered ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              void setSearch({
                to: ".",
                replace: true,
                search: (prev) => {
                  const next = { ...prev };
                  delete next.region;
                  delete next.segment;
                  delete next.channel;
                  return next;
                },
              })
            }
          >
            <X className="size-4" /> Clear filters
          </Button>
        ) : null}
        <p className="text-sm text-muted-foreground sm:ml-auto" data-testid="queue-count">
          {rows.length} of {queue.length} accounts
        </p>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-sm">
            <thead className="border-b border-border bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <Head label="Account" k="company" className="pl-5" />
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Assigned CSM
                </th>
                <Head label="Segment" k="segment" />
                <Head label="Score" k="score" />
                <Head label="ARR" k="arr" />
                <Head label="Renewal" k="renewal" />
                <th scope="col" className="px-3 py-2.5 pr-5 font-medium">
                  Why a human
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((a) => (
                <tr
                  key={a.account.account_id}
                  className="cursor-pointer transition-colors hover:bg-muted/50"
                  onClick={() =>
                    void navigate({
                      to: "/accounts/$accountId",
                      params: { accountId: a.account.account_id },
                    })
                  }
                >
                  <td className="py-3 pl-5 pr-3">
                    <Link
                      to="/accounts/$accountId"
                      params={{ accountId: a.account.account_id }}
                      onClick={(e) => e.stopPropagation()}
                      className="font-semibold text-foreground hover:text-primary hover:underline"
                    >
                      {a.account.company_name}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {a.account.region} · {a.account.channel}
                    </p>
                  </td>
                  <td className="max-w-48 px-3 py-3" data-testid="queue-csm">
                    {(() => {
                      const csm = assigned.get(a.account.account_id);
                      const mail = byAccount.get(a.account.account_id);
                      return csm ? (
                        <>
                          <CsmName csm={csm} className="max-w-full font-medium" />
                          <p className="mt-1">
                            {mail ? (
                              <StatusBadge status={mail.status} />
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                Not handed over yet
                              </span>
                            )}
                          </p>
                        </>
                      ) : null;
                    })()}
                  </td>
                  <td className="px-3 py-3">
                    <SegmentBadge segment={a.segment} />
                  </td>
                  <td className="px-3 py-3 font-medium tabular-nums">{a.score}</td>
                  <td className="px-3 py-3 font-medium tabular-nums">
                    {formatEur(a.account.arr_eur)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 tabular-nums">
                    {a.account.days_to_renewal} days
                    <p className="text-xs text-muted-foreground">{a.account.renewal_date}</p>
                  </td>
                  <td className="py-3 pl-3 pr-5">
                    <ReasonTags reasons={a.humanReasons} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-muted-foreground">
            {queue.length === 0
              ? "No accounts need a person right now."
              : "No accounts match these filters."}
          </p>
        ) : null}
      </div>
    </>
  );
}
