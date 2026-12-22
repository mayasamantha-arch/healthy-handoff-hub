export const formatEur = (n: number) => `€${Math.round(n).toLocaleString("en-GB")}`;

export function formatEurCompact(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `€${(n / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}M`;
  if (Math.abs(n) >= 1_000) return `€${(n / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  return `€${Math.round(n)}`;
}

export const formatPct = (rate: number) => `${Math.round(rate * 100)}%`;
export const formatSigned = (n: number) => `${n > 0 ? "+" : ""}${n}%`;
