import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { analyseAll, summarise, type Account, type Analysis, type Summary } from "@/lib/agent";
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

  useEffect(() => {
    setTick(0);
    setRunning(false);
  }, [analyses]);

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
        setTick((t) => (t >= totalTicks ? 0 : t));
        setRunning(true);
      },
      pause: () => setRunning(false),
      reset: () => {
        setRunning(false);
        setTick(0);
      },
    }),
    [tick, totalTicks, running, speed],
  );

  return (
    <DataContext.Provider value={data}>
      <RunContext.Provider value={run}>{children}</RunContext.Provider>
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
