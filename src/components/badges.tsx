import { Bot, UserRound } from "lucide-react";

import type { Owner, Segment } from "@/lib/agent";
import { cn } from "@/lib/utils";

export const segmentStyle: Record<
  Segment,
  { badge: string; dot: string; text: string; bar: string; color: string }
> = {
  Expansion: {
    badge: "bg-expansion/12 text-expansion-ink",
    dot: "bg-expansion",
    text: "text-expansion-ink",
    bar: "bg-expansion",
    color: "var(--expansion)",
  },
  Healthy: {
    badge: "bg-healthy/14 text-healthy-ink",
    dot: "bg-healthy",
    text: "text-healthy-ink",
    bar: "bg-healthy",
    color: "var(--healthy)",
  },
  Watch: {
    badge: "bg-watch/20 text-watch-ink",
    dot: "bg-watch",
    text: "text-watch-ink",
    bar: "bg-watch",
    color: "var(--watch)",
  },
  "At risk": {
    badge: "bg-risk/12 text-risk-ink",
    dot: "bg-risk",
    text: "text-risk-ink",
    bar: "bg-risk",
    color: "var(--risk)",
  },
};

const pill =
  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium";

export function SegmentBadge({ segment, className }: { segment: Segment; className?: string }) {
  const s = segmentStyle[segment];
  return (
    <span className={cn(pill, s.badge, className)}>
      <span className={cn("size-1.5 rounded-full", s.dot)} />
      {segment}
    </span>
  );
}

export function OwnerBadge({ owner, className }: { owner: Owner; className?: string }) {
  return owner === "human" ? (
    <span className={cn(pill, "bg-foreground text-background", className)}>
      <UserRound className="size-3" /> Needs a human
    </span>
  ) : (
    <span className={cn(pill, "bg-accent text-accent-foreground", className)}>
      <Bot className="size-3" /> Handled by agent
    </span>
  );
}

export function ReasonTags({ reasons }: { reasons: string[] }) {
  return (
    <div className="flex flex-wrap gap-1">
      {reasons.map((r) => (
        <span
          key={r}
          className="whitespace-nowrap rounded-md border border-border bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-secondary-foreground"
        >
          {r}
        </span>
      ))}
    </div>
  );
}
