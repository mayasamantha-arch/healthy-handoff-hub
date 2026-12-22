import { createFileRoute } from "@tanstack/react-router";
import { Pencil, Send } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { CsmName, EmailPreview, SimulatedEmailNote, StatusBadge } from "@/components/handover-bits";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useHandovers, type HandoverRow } from "@/hooks/use-agent-data";
import { formatEur, formatSimTime } from "@/lib/format";

interface OutboxSearch {
  tab?: string;
  email?: string;
}

export const Route = createFileRoute("/outbox")({
  validateSearch: (search: Record<string, unknown>): OutboxSearch => {
    const out: OutboxSearch = {};
    for (const key of ["tab", "email"] as const) {
      const value = search[key];
      if (typeof value === "string" && value !== "") out[key] = value;
    }
    return out;
  },
  head: () => ({
    meta: [
      { title: "Outbox · Scaled CS Agent" },
      {
        name: "description",
        content:
          "Every simulated handover email the agent wrote for a CSM, with its status from draft to acknowledged or escalated.",
      },
      { property: "og:title", content: "Outbox · Scaled CS Agent" },
      {
        property: "og:description",
        content:
          "Every simulated handover email the agent wrote for a CSM, with its status from draft to acknowledged or escalated.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Outbox,
});

function Outbox() {
  const { rows: all, byAccount, mode, toMs, approve, saveEdit } = useHandovers();
  const search = Route.useSearch();
  const setSearch = Route.useNavigate();
  const [edit, setEdit] = useState<{ id: string; subject: string; body: string } | null>(null);

  const tab = search.tab === "drafts" ? "drafts" : "all";
  const drafts = all.filter((r) => r.status === "Draft");
  const rows = (tab === "drafts" ? drafts : all)
    .slice()
    .sort((a, b) => (b.at ?? b.handoverAt) - (a.at ?? a.handoverAt));
  const selected = search.email ? byAccount.get(search.email) : undefined;

  const open = (id: string | null) =>
    void setSearch({
      to: ".",
      replace: true,
      search: (prev) => {
        const next = { ...prev };
        if (id) next.email = id;
        else delete next.email;
        return next;
      },
    });
  const setTab = (value: string) =>
    void setSearch({
      to: ".",
      replace: true,
      search: (prev) => {
        const next = { ...prev };
        if (value === "drafts") next.tab = "drafts";
        else delete next.tab;
        return next;
      },
    });

  const send = (r: HandoverRow) => {
    approve(r.id);
    toast.success(`Handover sent to ${r.csm.name}`, {
      description: "Simulated – no real email was sent.",
    });
  };
  const startEdit = (r: HandoverRow) => setEdit({ id: r.id, subject: r.subject, body: r.body });

  const draftActions = (r: HandoverRow) => (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" onClick={() => send(r)}>
        <Send className="size-4" /> Approve &amp; send
      </Button>
      <Button size="sm" variant="outline" onClick={() => startEdit(r)}>
        <Pencil className="size-4" /> Edit
      </Button>
    </div>
  );

  return (
    <>
      <PageHeader
        title="Outbox"
        description="Every handover email the agent wrote for a CSM. Select a row to read the email."
      >
        <SimulatedEmailNote />
      </PageHeader>

      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="all">All emails ({all.length})</TabsTrigger>
            <TabsTrigger value="drafts">Drafts ({drafts.length})</TabsTrigger>
          </TabsList>
        </Tabs>
        <p className="text-sm text-muted-foreground">
          {mode === "auto"
            ? "Auto-send is on: emails go out the moment the agent hands over."
            : "Review before sending is on: emails wait in Drafts until you approve them."}
        </p>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-border bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="py-2.5 pl-5 pr-3 font-medium">
                  Status
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  {tab === "drafts" ? "Handed over" : "Last update"}
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  CSM
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Account
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  ARR
                </th>
                {tab === "drafts" ? (
                  <th scope="col" className="py-2.5 pl-3 pr-5 font-medium">
                    Actions
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => (
                <tr
                  key={r.id}
                  data-testid="outbox-row"
                  className="cursor-pointer transition-colors hover:bg-muted/50"
                  onClick={() => open(r.id)}
                >
                  <td className="py-3 pl-5 pr-3">
                    <StatusBadge status={r.status} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 tabular-nums text-muted-foreground">
                    {formatSimTime(toMs(r.at ?? r.handoverAt))}
                  </td>
                  <td className="max-w-44 px-3 py-3">
                    <CsmName csm={r.csm} />
                  </td>
                  <td className="max-w-80 px-3 py-3">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        open(r.id);
                      }}
                      className="block max-w-full truncate text-left font-semibold text-foreground hover:text-primary hover:underline"
                    >
                      {r.analysis.account.company_name}
                    </button>
                    <p className="truncate text-xs text-muted-foreground">{r.subject}</p>
                  </td>
                  <td className="px-3 py-3 font-medium tabular-nums">
                    {formatEur(r.analysis.account.arr_eur)}
                  </td>
                  {tab === "drafts" ? (
                    <td className="py-3 pl-3 pr-5" onClick={(e) => e.stopPropagation()}>
                      {draftActions(r)}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-muted-foreground">
            {tab === "drafts"
              ? mode === "auto"
                ? "No drafts. Switch to “Review before sending” in the top bar to hold emails here."
                : "No drafts are waiting for review."
              : "No handover emails yet."}
          </p>
        ) : null}
      </div>

      <Sheet open={Boolean(selected)} onOpenChange={(o) => (o ? undefined : open(null))}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>Inbox preview</SheetTitle>
            <SheetDescription>
              What {selected?.csm.name ?? "the CSM"} sees when the handover arrives.
            </SheetDescription>
          </SheetHeader>
          {selected ? (
            <div className="px-4 pb-6">
              <EmailPreview
                row={selected}
                actions={selected.status === "Draft" ? draftActions(selected) : undefined}
              />
            </div>
          ) : null}
        </SheetContent>
      </Sheet>

      <Dialog open={Boolean(edit)} onOpenChange={(o) => (o ? undefined : setEdit(null))}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit handover email</DialogTitle>
            <DialogDescription>Change the draft before you approve and send it.</DialogDescription>
          </DialogHeader>
          {edit ? (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                saveEdit(edit.id, edit.subject.trim() || "Handover", edit.body);
                setEdit(null);
                toast.success("Draft updated");
              }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="edit-subject">Subject</Label>
                <Input
                  id="edit-subject"
                  value={edit.subject}
                  onChange={(e) => setEdit({ ...edit, subject: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-body">Message</Label>
                <Textarea
                  id="edit-body"
                  rows={14}
                  value={edit.body}
                  onChange={(e) => setEdit({ ...edit, body: e.target.value })}
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEdit(null)}>
                  Cancel
                </Button>
                <Button type="submit">Save draft</Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
