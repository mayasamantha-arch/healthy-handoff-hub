import { useRef } from "react";
import { FlaskConical, RotateCcw, Upload } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { useAgentData } from "@/hooks/use-agent-data";

export function AppHeader() {
  const { source, fileName, summary, loadCsvFile, resetToSample } = useAgentData();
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
        Simulated data
      </span>
      <span className="hidden min-w-0 truncate text-xs text-muted-foreground md:block">
        {source === "upload" ? `Your file: ${fileName}` : "Sample accounts"} · {summary.accounts}{" "}
        accounts
      </span>

      <div className="ml-auto flex shrink-0 items-center gap-2">
        {source === "upload" ? (
          <Button variant="ghost" size="sm" onClick={resetToSample}>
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
        <Button variant="outline" size="sm" onClick={() => input.current?.click()}>
          <Upload className="size-4" />
          Upload CSV
        </Button>
      </div>
    </header>
  );
}
