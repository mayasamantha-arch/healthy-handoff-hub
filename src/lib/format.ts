export const formatEur = (n: number) => `€${Math.round(n).toLocaleString("en-GB")}`;

export function formatEurCompact(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `€${(n / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}M`;
  if (Math.abs(n) >= 1_000) return `€${(n / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  return `€${Math.round(n)}`;
}

export const formatPct = (rate: number) => `${Math.round(rate * 100)}%`;
export const formatSigned = (n: number) => `${n > 0 ? "+" : ""}${n}%`;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const two = (n: number) => String(n).padStart(2, "0");

/** A simulated timestamp, always in UTC so the server and the browser print the same text. */
export function formatSimTime(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()] ?? ""} ${d.getUTCFullYear()}, ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`;
}
