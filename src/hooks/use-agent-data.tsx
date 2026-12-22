import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import {
  analyseAll,
  handoverHour,
  handoverKpis,
  handoverState,
  planHandovers,
  runStartMs,
  summarise,
  type Account,
  type Analysis,
  type Csm,
  type Handover,
  type HandoverKpis,
  type HandoverState,
  type Summary,
} from "@/lib/agent";
import { parseAccountsCsv } from "@/lib/csv";

interface AgentData {
  analyses: Analysis[];
  byId: Map<string, Analysis>;
  summary: Summary;
  source: "sample" | "upload";
  /** Name of the uploaded file, or null for the sample data. */
  fileName: string | null;
  /** Set when the sample data could not be fetched. */
  sampleError: string | null;
  /** Reads a CSV file; resolves with the number of accounts and skipped rows, rejects with a readable Error. */
  loadCsvFile: (file: File) => Promise<{ accounts: number; skipped: number }>;
  resetToSample: () => void;
}

const DataContext = createContext<AgentData | null>(null);

export const RUN_STEPS = ["Read signals", "Score health", "Triage", "Act"] as const;
export const RUN_SPEEDS = [1, 2, 5, 25] as const;
const BASE_STEP_MS = 500;

interface AgentRun {
  /** Number of steps finished across all accounts (4 per account). */
  tick: number;
  totalTicks: number;
  running: boolean;
  done: boolean;
  speed: number;
  setSpeed: (speed: number) => void;
  start: () => void;
  pause: () => void;
  reset: () => void;
}

const RunContext = createContext<AgentRun | null>(null);

export type SendMode = "auto" | "review";

export interface HandoverRow extends Handover, HandoverState {
  /** Simulated hour at which the agent handed the account over. */
  handoverAt: number;
  sentAt: number | null;
  edited: boolean;
}

interface Handovers {
  mode: SendMode;
  setMode: (mode: SendMode) => void;
  /** Handover emails for the accounts handed over so far (all of them outside a Live run). */
  rows: HandoverRow[];
  byAccount: Map<string, HandoverRow>;
  /** Assigned CSM for every account that needs a human. */
  assigned: Map<string, Csm>;
  kpis: HandoverKpis;
  /** Turns a simulated hour into a real timestamp in milliseconds. */
  toMs: (hour: number) => number;
  approve: (id: string) => void;
  acknowledge: (id: string) => void;
  saveEdit: (id: string, subject: string, body: string) => void;
}

const HandoverContext = createContext<Handovers | null>(null);

export function AgentDataProvider({
  sample,
  sampleError,
  children,
}: {
  sample: Account[];
  sampleError: string | null;
  children: ReactNode;
}) {
  const [upload, setUpload] = useState<{ name: string; accounts: Account[] } | null>(null);

  const accounts = upload ? upload.accounts : sample;
  const analyses = useMemo(() => analyseAll(accounts), [accounts]);
  const byId = useMemo(() => new Map(analyses.map((a) => [a.account.account_id, a])), [analyses]);
  const summary = useMemo(() => summarise(analyses), [analyses]);

  const loadCsvFile = useCallback(async (file: File) => {
    const parsed = parseAccountsCsv(await file.text());
    setUpload({ name: file.name, accounts: parsed.accounts });
    return { accounts: parsed.accounts.length, skipped: parsed.skipped };
  }, []);
  const resetToSample = useCallback(() => setUpload(null), []);

  const data = useMemo<AgentData>(
    () => ({
      analyses,
      byId,
      summary,
      source: upload ? "upload" : "sample",
      fileName: upload ? upload.name : null,
      sampleError: upload ? null : sampleError,
      loadCsvFile,
      resetToSample,
    }),
    [analyses, byId, summary, upload, sampleError, loadCsvFile, resetToSample],
  );

  // Live run state lives here so it survives moving between pages.
  const totalTicks = analyses.length * RUN_STEPS.length;
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState<number>(2);

  // Simulated handover emails: only choices people make are stored, the status is worked out from the run clock.
  const [mode, setMode] = useState<SendMode>("auto");
  const [approved, setApproved] = useState<ReadonlyMap<string, number>>(new Map());
  const [acks, setAcks] = useState<ReadonlyMap<string, number>>(new Map());
  const [edits, setEdits] = useState<ReadonlyMap<string, { subject: string; body: string }>>(
    new Map(),
  );
  const clearSends = useCallback(() => {
    setApproved(new Map());
    setAcks(new Map());
  }, []);

  useEffect(() => {
    setTick(0);
    setRunning(false);
    clearSends();
    setEdits(new Map());
  }, [analyses, clearSends]);

  useEffect(() => {
    if (!running) return undefined;
    const interval = Math.max(30, BASE_STEP_MS / speed);
    const steps = Math.max(1, Math.round((speed * interval) / BASE_STEP_MS));
    const id = setInterval(() => setTick((t) => Math.min(totalTicks, t + steps)), interval);
    return () => clearInterval(id);
  }, [running, speed, totalTicks]);

  useEffect(() => {
    if (running && tick >= totalTicks) setRunning(false);
  }, [running, tick, totalTicks]);

  const run = useMemo<AgentRun>(
    () => ({
      tick,
      totalTicks,
      running,
      done: totalTicks > 0 && tick >= totalTicks,
      speed,
      setSpeed,
      start: () => {
        if (totalTicks === 0) return;
        // A new run starts the simulated clock again, so earlier sends no longer apply.
        if (tick === 0 || tick >= totalTicks) clearSends();
        setTick((t) => (t >= totalTicks ? 0 : t));
        setRunning(true);
      },
      pause: () => setRunning(false),
      reset: () => {
        setRunning(false);
        setTick(0);
        clearSends();
      },
    }),
    [tick, totalTicks, running, speed, clearSends],
  );

  const plans = useMemo(() => planHandovers(analyses), [analyses]);
  const assigned = useMemo(() => new Map(plans.map((p) => [p.id, p.csm])), [plans]);
  const startMs = useMemo(() => runStartMs(accounts), [accounts]);
  // During a Live run only the accounts processed so far are handed over; otherwise all of them.
  const inRun = running || (tick > 0 && tick < totalTicks);
  const processed = inRun ? Math.floor(tick / RUN_STEPS.length) : analyses.length;
  const clock = handoverHour(processed - 1, analyses.length);

  const handovers = useMemo<Handovers>(() => {
    const rows = plans
      .filter((p) => p.index < processed)
      .map((p): HandoverRow => {
        const handoverAt = handoverHour(p.index, analyses.length);
        const sentAt = approved.get(p.id) ?? (mode === "auto" ? handoverAt : null);
        const edit = edits.get(p.id);
        return {
          ...p,
          ...(edit ?? {}),
          edited: Boolean(edit),
          handoverAt,
          sentAt,
          ...handoverState(p, sentAt, acks.get(p.id) ?? null, clock),
        };
      });
    return {
      mode,
      setMode,
      rows,
      byAccount: new Map(rows.map((r) => [r.id, r])),
      assigned,
      kpis: handoverKpis(rows),
      toMs: (hour) => startMs + hour * 3_600_000,
      approve: (id) => setApproved((m) => new Map(m).set(id, clock)),
      acknowledge: (id) => setAcks((m) => new Map(m).set(id, clock)),
      saveEdit: (id, subject, body) => setEdits((m) => new Map(m).set(id, { subject, body })),
    };
  }, [plans, assigned, processed, analyses.length, approved, acks, edits, mode, clock, startMs]);

  return (
    <DataContext.Provider value={data}>
      <RunContext.Provider value={run}>
        <HandoverContext.Provider value={handovers}>{children}</HandoverContext.Provider>
      </RunContext.Provider>
    </DataContext.Provider>
  );
}

export function useAgentData(): AgentData {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("useAgentData must be used inside AgentDataProvider");
  return ctx;
}

export function useAgentRun(): AgentRun {
  const ctx = useContext(RunContext);
  if (!ctx) throw new Error("useAgentRun must be used inside AgentDataProvider");
  return ctx;
}

export function useHandovers(): Handovers {
  const ctx = useContext(HandoverContext);
  if (!ctx) throw new Error("useHandovers must be used inside AgentDataProvider");
  return ctx;
}
