import type { Account } from "./agent";

export const SAMPLE_CSV_URL =
  "https://raw.githubusercontent.com/mayasamantha-arch/scaled-cs-agent/main/data/accounts.csv";

export const REQUIRED_COLUMNS = [
  "account_id",
  "company_name",
  "region",
  "country",
  "channel",
  "product",
  "arr_eur",
  "licences_purchased",
  "licences_deployed",
  "active_users_30d",
  "logins_trend_90d_pct",
  "support_tickets_90d",
  "open_p1_tickets",
  "nps",
  "last_email_sentiment",
  "champion_left",
  "days_since_csm_contact",
  "renewal_date",
  "days_to_renewal",
] as const;

const NUMERIC = [
  "arr_eur",
  "licences_purchased",
  "licences_deployed",
  "active_users_30d",
  "logins_trend_90d_pct",
  "support_tickets_90d",
  "open_p1_tickets",
  "nps",
  "days_since_csm_contact",
  "days_to_renewal",
] as const;

/** Splits CSV text into rows of cells, honouring quoted cells. */
export function splitCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

export interface ParsedAccounts {
  accounts: Account[];
  /** Rows left out because a value was missing or not a number. */
  skipped: number;
}

/** Parses an accounts CSV. Throws an Error with a readable message when columns are missing. */
export function parseAccountsCsv(text: string): ParsedAccounts {
  const rows = splitCsv(text);
  const header = rows[0];
  if (!header) throw new Error("The file is empty.");

  const index = new Map<string, number>();
  header.forEach((name, i) => index.set(name.trim().toLowerCase(), i));

  const missing = REQUIRED_COLUMNS.filter((c) => !index.has(c));
  if (missing.length) {
    throw new Error(`Missing column${missing.length === 1 ? "" : "s"}: ${missing.join(", ")}.`);
  }

  const accounts: Account[] = [];
  let skipped = 0;

  for (const cells of rows.slice(1)) {
    const get = (name: string) => (cells[index.get(name) ?? -1] ?? "").trim();
    const nums: Record<string, number> = {};
    let ok = get("account_id") !== "";
    for (const name of NUMERIC) {
      const raw = get(name);
      const n = Number(raw);
      if (raw === "" || !Number.isFinite(n)) ok = false;
      nums[name] = n;
    }
    if (!ok) {
      skipped++;
      continue;
    }
    const num = (name: (typeof NUMERIC)[number]) => nums[name] ?? 0;
    accounts.push({
      account_id: get("account_id"),
      company_name: get("company_name") || get("account_id"),
      region: get("region") || "Unknown",
      country: get("country") || "Unknown",
      channel: get("channel") || "Unknown",
      product: get("product") || "Unknown",
      arr_eur: num("arr_eur"),
      licences_purchased: num("licences_purchased"),
      licences_deployed: num("licences_deployed"),
      active_users_30d: num("active_users_30d"),
      logins_trend_90d_pct: num("logins_trend_90d_pct"),
      support_tickets_90d: num("support_tickets_90d"),
      open_p1_tickets: num("open_p1_tickets"),
      nps: num("nps"),
      last_email_sentiment: get("last_email_sentiment").toLowerCase() || "neutral",
      champion_left: ["true", "1", "yes", "y"].includes(get("champion_left").toLowerCase()),
      days_since_csm_contact: num("days_since_csm_contact"),
      renewal_date: get("renewal_date"),
      days_to_renewal: num("days_to_renewal"),
    });
  }

  if (!accounts.length) throw new Error("No valid account rows were found in the file.");
  return { accounts, skipped };
}
