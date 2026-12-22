import { useRef } from "react";
import { FlaskConical, RotateCcw, Upload } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { useAgentData, useHandovers } from "@/hooks/use-agent-data";

export function AppHeader() {
  const { source, fileName, summary, loadCsvFile, resetToSample } = useAgentData();
  const { mode, setMode } = useHandovers();
  const input = useRef<HTMLInputElement>(null);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const result = await loadCsvFile(file);
      toast.success(`Agent ran on ${result.accounts} accounts from ${file.name}`, {
        ...(result.skipped
          ? { description: `${result.skipped} row(s) were left out because a value was missing.` }
          : {}),
      });
    } catch (error) {
      toast.error("That file could not be used", {
        description: error instanceof Error ? error.message : "Please check it is a CSV file.",
      });
    }
  };

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-border bg-background/85 px-3 backdrop-blur-md sm:px-5">
      <SidebarTrigger className="shrink-0" />
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-watch/50 bg-watch/15 px-2.5 py-1 text-xs font-medium text-watch-ink">
        <FlaskConical className="size-3.5" />
        <span className="hidden sm:inline">Simulated data</span>
        <span className="sm:hidden">Simulated</span>
      </span>
      <span className="hidden min-w-0 truncate text-xs text-muted-foreground lg:block">
        {source === "upload" ? `Your file: ${fileName}` : "Sample accounts"} · {summary.accounts}{" "}
        accounts
      </span>

      <div className="ml-auto flex min-w-0 items-center gap-2">
        {/* A plain button: the library switch adds a hidden input that differs between server and browser. */}
        <button
          type="button"
          role="switch"
          aria-checked={mode === "auto"}
          aria-label="Auto-send handovers"
          onClick={() => setMode(mode === "auto" ? "review" : "auto")}
          className="flex min-w-0 items-center gap-2 rounded-full border border-border bg-card py-1 pl-1.5 pr-3 text-xs font-medium text-foreground outline-hidden transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring"
        >
          <span
            aria-hidden="true"
            className={`flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
              mode === "auto" ? "bg-primary" : "bg-input"
            }`}
          >
            <span
              className={`size-4 rounded-full bg-background shadow-sm transition-transform ${
                mode === "auto" ? "translate-x-4" : "translate-x-0"
              }`}
            />
          </span>
          <span className="min-w-0 truncate" data-testid="send-mode">
            {mode === "auto" ? "Auto-send handovers" : "Review before sending"}
          </span>
        </button>
        {source === "upload" ? (
          <Button variant="ghost" size="sm" className="shrink-0" onClick={resetToSample}>
            <RotateCcw className="size-4" />
            <span className="hidden sm:inline">Use sample data</span>
          </Button>
        ) : null}
        <input
          ref={input}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          aria-label="Upload a CSV file of accounts"
          onChange={(e) => {
            void onFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <Button
          variant="outline"
          size="sm"
          className="shrink-0"
          aria-label="Upload CSV"
          onClick={() => input.current?.click()}
        >
          <Upload className="size-4" />
          <span className="hidden sm:inline">Upload CSV</span>
        </Button>
      </div>
    </header>
  );
}
