/**
 * Scaled CS Agent: all agent logic lives in this one module.
 * Health score -> segment -> human-touch triage -> next action -> drafted output.
 */

export interface Account {
  account_id: string;
  company_name: string;
  region: string;
  country: string;
  channel: string;
  product: string;
  arr_eur: number;
  licences_purchased: number;
  licences_deployed: number;
  active_users_30d: number;
  logins_trend_90d_pct: number;
  support_tickets_90d: number;
  open_p1_tickets: number;
  nps: number;
  last_email_sentiment: string;
  champion_left: boolean;
  days_since_csm_contact: number;
  renewal_date: string;
  days_to_renewal: number;
}

export type Segment = "Expansion" | "Healthy" | "Watch" | "At risk";
export const SEGMENTS: readonly Segment[] = ["Expansion", "Healthy", "Watch", "At risk"];

export type NextAction =
  | "Support recovery"
  | "Deployment push"
  | "Re-engagement"
  | "Expansion offer"
  | "Renewal prep"
  | "Adoption tips";

export type Owner = "agent" | "human";

export interface HealthRule {
  id: string;
  label: string;
  /** The observed value, written for people. */
  observed: string;
  /** What the rule checks. */
  rule: string;
  /** 0 when the rule did not fire, otherwise a negative number. */
  penalty: number;
}

export interface HumanCheck {
  id: string;
  /** What the check looks for. */
  label: string;
  /** Short tag shown in lists when the check fires. */
  tag: string;
  triggered: boolean;
}

export type AgentOutput =
  { kind: "email"; subject: string; body: string } | { kind: "brief"; title: string; body: string };

export interface Analysis {
  account: Account;
  /** licences_deployed / licences_purchased, 0 to 1+. */
  deploymentRate: number;
  score: number;
  rules: HealthRule[];
  segment: Segment;
  checks: HumanCheck[];
  /** Tags of the checks that fired. */
  humanReasons: string[];
  needsHuman: boolean;
  owner: Owner;
  action: NextAction;
  output: AgentOutput;
}

const HIGH_ARR = 30000;

const eur = (n: number) => `€${Math.round(n).toLocaleString("en-GB")}`;
const pct = (rate: number) => `${Math.round(rate * 100)}%`;
const signed = (n: number) => `${n > 0 ? "+" : ""}${n}%`;

export function deploymentRate(a: Account): number {
  return a.licences_purchased > 0 ? a.licences_deployed / a.licences_purchased : 0;
}

export function scoreHealth(a: Account): { score: number; rules: HealthRule[] } {
  const deployment = deploymentRate(a);
  const logins = a.logins_trend_90d_pct;
  const negative = a.last_email_sentiment.trim().toLowerCase() === "negative";

  const rules: HealthRule[] = [
    {
      id: "deployment",
      label: "Licence deployment",
      observed: `${pct(deployment)} deployed (${a.licences_deployed} of ${a.licences_purchased})`,
      rule: "Under 50%: −25 · under 80%: −10",
      penalty: deployment < 0.5 ? -25 : deployment < 0.8 ? -10 : 0,
    },
    {
      id: "logins",
      label: "Logins trend (90 days)",
      observed: signed(logins),
      rule: "Below −25%: −25 · below −10%: −10",
      penalty: logins < -25 ? -25 : logins < -10 ? -10 : 0,
    },
    {
      id: "p1",
      label: "Open P1 tickets",
      observed: `${a.open_p1_tickets} open`,
      rule: "Any open P1: −15",
      penalty: a.open_p1_tickets > 0 ? -15 : 0,
    },
    {
      id: "tickets",
      label: "Support tickets (90 days)",
      observed: `${a.support_tickets_90d} ticket${a.support_tickets_90d === 1 ? "" : "s"}`,
      rule: "More than 10: −10",
      penalty: a.support_tickets_90d > 10 ? -10 : 0,
    },
    {
      id: "nps",
      label: "NPS",
      observed: `${a.nps}`,
      rule: "6 or lower: −10",
      penalty: a.nps <= 6 ? -10 : 0,
    },
    {
      id: "sentiment",
      label: "Last email sentiment",
      observed: a.last_email_sentiment,
      rule: "Negative: −10",
      penalty: negative ? -10 : 0,
    },
    {
      id: "champion",
      label: "Champion",
      observed: a.champion_left ? "Champion has left" : "Champion in place",
      rule: "Champion left: −15",
      penalty: a.champion_left ? -15 : 0,
    },
    {
      id: "csm",
      label: "Days since CSM contact",
      observed: `${a.days_since_csm_contact} days`,
      rule: "More than 90 days: −5",
      penalty: a.days_since_csm_contact > 90 ? -5 : 0,
    },
  ];

  const total = rules.reduce((sum, r) => sum + r.penalty, 100);
  return { score: Math.max(0, total), rules };
}

export function segmentFor(score: number, a: Account): Segment {
  if (score >= 80 && a.logins_trend_90d_pct > 15 && a.nps >= 9) return "Expansion";
  if (score >= 70) return "Healthy";
  if (score >= 45) return "Watch";
  return "At risk";
}

export function humanChecks(a: Account, segment: Segment): HumanCheck[] {
  const negative = a.last_email_sentiment.trim().toLowerCase() === "negative";
  return [
    {
      id: "risk-renewal",
      label: "At risk and renewing within 120 days",
      tag: "At risk, renewal ≤ 120 days",
      triggered: segment === "At risk" && a.days_to_renewal <= 120,
    },
    {
      id: "high-arr-risk",
      label: "Watch or At risk with ARR of €30,000 or more",
      tag: `${segment === "At risk" ? "At risk" : "Watch"}, ARR ≥ €30k`,
      triggered: (segment === "Watch" || segment === "At risk") && a.arr_eur >= HIGH_ARR,
    },
    {
      id: "champion-left",
      label: "Champion has left",
      tag: "Champion left",
      triggered: a.champion_left,
    },
    {
      id: "p1-negative",
      label: "Open P1 ticket and negative sentiment",
      tag: "Open P1 + negative sentiment",
      triggered: a.open_p1_tickets > 0 && negative,
    },
    {
      id: "expansion-high-arr",
      label: "Expansion with ARR of €30,000 or more",
      tag: "Expansion, ARR ≥ €30k",
      triggered: segment === "Expansion" && a.arr_eur >= HIGH_ARR,
    },
  ];
}

export function nextAction(a: Account, segment: Segment): NextAction {
  if (a.open_p1_tickets > 0) return "Support recovery";
  if (deploymentRate(a) < 0.5) return "Deployment push";
  if (a.logins_trend_90d_pct < -25) return "Re-engagement";
  if (segment === "Expansion") return "Expansion offer";
  if (a.days_to_renewal <= 90) return "Renewal prep";
  return "Adoption tips";
}

function draftEmail(a: Account, action: NextAction): AgentOutput {
  const hello = `Hi ${a.company_name} team,`;
  const bye = "Best regards,\nYour Customer Success team";
  const unused = Math.max(0, a.licences_purchased - a.licences_deployed);
  let subject: string;
  let middle: string;

  switch (action) {
    case "Support recovery":
      subject = `Your open priority ticket: where we are`;
      middle = `I can see you have ${a.open_p1_tickets} open priority-1 ticket${a.open_p1_tickets === 1 ? "" : "s"} with us, and I want to make sure it gets the attention it deserves.\n\nOur support team is working on it now. I will send you an update within one working day, and I am happy to set up a short call with the engineer on the case if that helps.`;
      break;
    case "Deployment push":
      subject = `Getting more from your ${a.product} licences`;
      middle = `You currently have ${a.licences_deployed} of your ${a.licences_purchased} ${a.product} licences deployed, which leaves ${unused} unused.\n\nI have put together a short rollout checklist that most teams complete in under two weeks. Would a 30-minute deployment session with one of our specialists be useful?`;
      break;
    case "Re-engagement":
      subject = `Checking in on ${a.product}`;
      middle = `I noticed that logins to ${a.product} have dropped by ${Math.abs(a.logins_trend_90d_pct)}% over the last 90 days, and I wanted to check that everything is working as you expect.\n\nIf something has changed on your side, or the product is getting in your team's way, I would like to hear about it. A quick reply with what is going on is all I need to help.`;
      break;
    case "Expansion offer":
      subject = `An idea for your next step with ${a.product}`;
      middle = `Your team is getting real value from ${a.product}: logins are up ${a.logins_trend_90d_pct}% in the last 90 days and ${a.active_users_30d} people used it in the past month.\n\nTeams at this stage often extend coverage to more users or add a second product. I can share a short proposal sized for your current usage if you would like to see one.`;
      break;
    case "Renewal prep":
      subject = `Your ${a.product} renewal on ${a.renewal_date}`;
      middle = `Your ${a.product} subscription renews on ${a.renewal_date}, in ${a.days_to_renewal} days.\n\nTo keep things simple, I will send a summary of your usage and your renewal options this week. If your licence needs have changed, let me know and I will include that.`;
      break;
    case "Adoption tips":
      subject = `Three quick tips for ${a.product}`;
      middle = `Thanks for being a ${a.product} customer. Here are three things teams like yours use to get more from it:\n\n1. Turn on the weekly usage report for your admins.\n2. Review the recommended policy settings in the admin console.\n3. Invite new starters with the self-service onboarding link.\n\nReply to this email if you would like a walkthrough of any of them.`;
      break;
  }

  return { kind: "email", subject, body: `${hello}\n\n${middle}\n\n${bye}` };
}

function firstStep(a: Account, action: NextAction): string {
  if (a.champion_left) {
    return "Find out who has taken over from the champion and book an introduction call this week.";
  }
  switch (action) {
    case "Support recovery":
      return "Call the main contact today, take ownership of the open P1 and agree a recovery plan with Support.";
    case "Deployment push":
      return "Book a deployment workshop and agree a rollout date for the unused licences.";
    case "Re-engagement":
      return "Call the main contact to find out why usage has dropped before sending anything else.";
    case "Expansion offer":
      return "Set up a commercial conversation with the account owner and bring a sized expansion proposal.";
    case "Renewal prep":
      return "Open the renewal conversation now with a usage summary and a clear proposal.";
    case "Adoption tips":
      return "Hold a health review call and agree two adoption goals for the next 30 days.";
  }
}

function writeBrief(
  a: Account,
  score: number,
  segment: Segment,
  rules: HealthRule[],
  reasons: string[],
  action: NextAction,
): AgentOutput {
  const fired = rules.filter((r) => r.penalty < 0);
  const signals = fired.length
    ? fired.map((r) => `- ${r.label}: ${r.observed} (${r.penalty})`).join("\n")
    : "- No health penalties.";
  const renewal =
    a.days_to_renewal >= 0
      ? `${a.renewal_date} (in ${a.days_to_renewal} days)`
      : `${a.renewal_date} (${Math.abs(a.days_to_renewal)} days ago)`;

  const body = [
    "SITUATION",
    `${a.company_name} (${a.account_id}) uses ${a.product}. Based in ${a.country} (${a.region}), sold through ${a.channel}. ARR ${eur(a.arr_eur)}. Health score ${score}/100, segment ${segment}.`,
    signals,
    "",
    "WHY A HUMAN",
    reasons.map((r) => `- ${r}`).join("\n"),
    "",
    "RENEWAL DATE",
    renewal,
    "",
    "SUGGESTED FIRST STEP",
    `${firstStep(a, action)} (Agent's recommended play: ${action}.)`,
  ].join("\n");

  return { kind: "brief", title: `Handover brief: ${a.company_name}`, body };
}

export function analyseAccount(a: Account): Analysis {
  const { score, rules } = scoreHealth(a);
  const segment = segmentFor(score, a);
  const checks = humanChecks(a, segment);
  const humanReasons = checks.filter((c) => c.triggered).map((c) => c.tag);
  const needsHuman = humanReasons.length > 0;
  const action = nextAction(a, segment);
  const output = needsHuman
    ? writeBrief(a, score, segment, rules, humanReasons, action)
    : draftEmail(a, action);

  return {
    account: a,
    deploymentRate: deploymentRate(a),
    score,
    rules,
    segment,
    checks,
    humanReasons,
    needsHuman,
    owner: needsHuman ? "human" : "agent",
    action,
    output,
  };
}

export function analyseAll(accounts: Account[]): Analysis[] {
  return accounts.map(analyseAccount);
}

export interface Summary {
  accounts: number;
  totalArr: number;
  agentHandled: number;
  agentHandledPct: number;
  sentToHuman: number;
  arrAtRisk: number;
}

export function summarise(analyses: Analysis[]): Summary {
  const sentToHuman = analyses.filter((x) => x.needsHuman).length;
  const agentHandled = analyses.length - sentToHuman;
  return {
    accounts: analyses.length,
    totalArr: analyses.reduce((s, x) => s + x.account.arr_eur, 0),
    agentHandled,
    agentHandledPct: analyses.length ? (agentHandled / analyses.length) * 100 : 0,
    sentToHuman,
    arrAtRisk: analyses
      .filter((x) => x.segment === "At risk")
      .reduce((s, x) => s + x.account.arr_eur, 0),
  };
}

// ---------------------------------------------------------------------------
// Simulated handover email workflow. No real email is ever sent.
// ---------------------------------------------------------------------------

export interface Csm {
  id: string;
  name: string;
  email: string;
  role: "CSM" | "CS Manager";
  regions: string[];
  languages: string[];
}

const ALL_REGIONS = ["Southern Europe", "UK & Ireland", "DACH", "Nordics", "Middle East"];

/** Escalation contact. Covers every region and takes accounts no CSM covers. */
export const CS_MANAGER: Csm = {
  id: "csm-manager",
  name: "Claire Dubois",
  email: "claire.dubois@example.com",
  role: "CS Manager",
  regions: ALL_REGIONS,
  languages: ["English", "French"],
};

/** Fictional team. Every address is @example.com. */
export const CSM_TEAM: readonly Csm[] = [
  {
    id: "csm-se-1",
    name: "Giulia Moretti",
    email: "giulia.moretti@example.com",
    role: "CSM",
    regions: ["Southern Europe"],
    languages: ["Italian", "Spanish", "English"],
  },
  {
    id: "csm-se-2",
    name: "Tiago Ferreira",
    email: "tiago.ferreira@example.com",
    role: "CSM",
    regions: ["Southern Europe"],
    languages: ["Portuguese", "Spanish", "English"],
  },
  {
    id: "csm-uki",
    name: "Hannah Whitfield",
    email: "hannah.whitfield@example.com",
    role: "CSM",
    regions: ["UK & Ireland"],
    languages: ["English"],
  },
  {
    id: "csm-dach",
    name: "Lukas Brandt",
    email: "lukas.brandt@example.com",
    role: "CSM",
    regions: ["DACH"],
    languages: ["German", "English"],
  },
  {
    id: "csm-nordics",
    name: "Ingrid Solberg",
    email: "ingrid.solberg@example.com",
    role: "CSM",
    regions: ["Nordics"],
    languages: ["Norwegian", "Swedish", "English"],
  },
  {
    id: "csm-me",
    name: "Omar Al-Farsi",
    email: "omar.alfarsi@example.com",
    role: "CSM",
    regions: ["Middle East"],
    languages: ["Arabic", "English"],
  },
  CS_MANAGER,
];

/**
 * Gives every account that needs a human to the CSM covering its region.
 * When two CSMs cover it, the one with fewer accounts so far gets it.
 */
export function assignCsms(analyses: Analysis[]): Map<string, Csm> {
  const load = new Map<string, number>();
  const out = new Map<string, Csm>();
  for (const x of analyses) {
    if (!x.needsHuman) continue;
    let pick = CS_MANAGER;
    let best = Infinity;
    for (const c of CSM_TEAM) {
      if (c.role !== "CSM" || !c.regions.includes(x.account.region)) continue;
      const n = load.get(c.id) ?? 0;
      if (n < best) {
        best = n;
        pick = c;
      }
    }
    load.set(pick.id, (load.get(pick.id) ?? 0) + 1);
    out.set(x.account.account_id, pick);
  }
  return out;
}

/** The email the agent writes to the assigned CSM, built from the handover brief. */
export function handoverEmail(x: Analysis, csm: Csm): { subject: string; body: string } {
  const a = x.account;
  const first = csm.name.split(" ")[0] ?? csm.name;
  const brief = x.output.kind === "brief" ? x.output.body : "";
  const withArr = brief.replace(
    "\nSUGGESTED FIRST STEP\n",
    `\nARR\n${eur(a.arr_eur)}\n\nSUGGESTED FIRST STEP\n`,
  );
  return {
    subject: `Handover: ${a.company_name} – ${x.humanReasons[0] ?? "Needs a human"}`,
    body: [
      `Hi ${first},`,
      "",
      `The agent is handing ${a.company_name} over to you. Here is what you need to take it from here.`,
      "",
      withArr,
      "",
      "Please acknowledge this handover so we know the account has an owner.",
      "",
      "Scaled CS Agent",
    ].join("\n"),
  };
}

/** One Live run replays this many simulated days. */
export const RUN_DAYS = 30;
/** Hours after sending: reminder, escalation to the CS Manager, and the acknowledgement SLA. */
export const REMINDER_AFTER_H = 48;
export const ESCALATE_AFTER_H = 96;
export const SLA_H = 48;
const DAY_MS = 86_400_000;

/** Simulated hour, from the start of the run, at which account number `index` is handed over. */
export function handoverHour(index: number, totalAccounts: number): number {
  return totalAccounts > 0 ? ((index + 1) * RUN_DAYS * 24) / totalAccounts : 0;
}

/** Start of the simulated run: 30 days before the date the account data was taken. */
export function runStartMs(accounts: Account[]): number {
  const first = accounts[0];
  const today = first
    ? Date.parse(`${first.renewal_date}T00:00:00Z`) - first.days_to_renewal * DAY_MS
    : NaN;
  return (Number.isFinite(today) ? today : Date.UTC(2026, 11, 21)) - RUN_DAYS * DAY_MS;
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export interface Handover {
  /** The account ID. */
  id: string;
  /** Position of the account in the run. */
  index: number;
  analysis: Analysis;
  csm: Csm;
  subject: string;
  body: string;
  /** Simulated CSM behaviour, in hours after sending. null = never. */
  openAfter: number | null;
  ackAfter: number | null;
}

/**
 * How the simulated CSM reacts, fixed per account so every run looks the same:
 * most open and acknowledge in time, some acknowledge only after the reminder,
 * a few never acknowledge and are escalated.
 */
export function simulatedReaction(accountId: string): {
  openAfter: number | null;
  ackAfter: number | null;
} {
  const bucket = hash(accountId) % 100;
  const r1 = hash(`${accountId}:open`);
  const r2 = hash(`${accountId}:ack`);
  if (bucket < 82) {
    const openAfter = 1 + (r1 % 20);
    return { openAfter, ackAfter: openAfter + 1 + (r2 % 20) };
  }
  if (bucket < 93) return { openAfter: 10 + (r1 % 30), ackAfter: 52 + (r2 % 36) };
  return { openAfter: bucket % 2 === 0 ? 20 + (r1 % 60) : null, ackAfter: null };
}

export function planHandovers(analyses: Analysis[]): Handover[] {
  const assigned = assignCsms(analyses);
  const out: Handover[] = [];
  analyses.forEach((analysis, index) => {
    const csm = assigned.get(analysis.account.account_id);
    if (!csm) return;
    out.push({
      id: analysis.account.account_id,
      index,
      analysis,
      csm,
      ...handoverEmail(analysis, csm),
      ...simulatedReaction(analysis.account.account_id),
    });
  });
  return out;
}

export type HandoverStatus =
  "Draft" | "Sent" | "Opened" | "Acknowledged" | "Reminder sent" | "Escalated";
export const HANDOVER_STATUSES: readonly HandoverStatus[] = [
  "Draft",
  "Sent",
  "Opened",
  "Acknowledged",
  "Reminder sent",
  "Escalated",
];

export interface HandoverState {
  status: HandoverStatus;
  /** Simulated hour of the latest status change (null while a draft). */
  at: number | null;
  ackAt: number | null;
  /** True once the email reached the CS Manager, even if acknowledged later. */
  escalated: boolean;
  /** null until the SLA outcome is known. */
  withinSla: boolean | null;
}

/**
 * Status of one handover email at simulated hour `clock`.
 * sentAt null = still a draft. manualAckAt = someone pressed "Acknowledge handover".
 */
export function handoverState(
  reaction: { openAfter: number | null; ackAfter: number | null },
  sentAt: number | null,
  manualAckAt: number | null,
  clock: number,
): HandoverState {
  if (sentAt === null || sentAt > clock) {
    return { status: "Draft", at: null, ackAt: null, escalated: false, withinSla: null };
  }
  const elapsed = clock - sentAt;
  const acks = [manualAckAt, reaction.ackAfter === null ? null : sentAt + reaction.ackAfter].filter(
    (t): t is number => t !== null && t <= clock,
  );
  if (acks.length) {
    const ackAt = Math.max(sentAt, Math.min(...acks));
    return {
      status: "Acknowledged",
      at: ackAt,
      ackAt,
      escalated: ackAt - sentAt >= ESCALATE_AFTER_H,
      withinSla: ackAt - sentAt <= SLA_H,
    };
  }
  const open = { ackAt: null, withinSla: elapsed > SLA_H ? false : null };
  if (elapsed >= ESCALATE_AFTER_H) {
    return { status: "Escalated", at: sentAt + ESCALATE_AFTER_H, escalated: true, ...open };
  }
  if (elapsed >= REMINDER_AFTER_H) {
    return { status: "Reminder sent", at: sentAt + REMINDER_AFTER_H, escalated: false, ...open };
  }
  if (reaction.openAfter !== null && elapsed >= reaction.openAfter) {
    return { status: "Opened", at: sentAt + reaction.openAfter, escalated: false, ...open };
  }
  return { status: "Sent", at: sentAt, escalated: false, ...open };
}

export interface HandoverKpis {
  /** Emails that have left the drafts. */
  sent: number;
  drafts: number;
  /** Share of sent emails with a known outcome that were acknowledged within the SLA. null = none yet. */
  slaPct: number | null;
  escalations: number;
}

export function handoverKpis(states: HandoverState[]): HandoverKpis {
  const sent = states.filter((s) => s.status !== "Draft");
  const decided = sent.filter((s) => s.withinSla !== null);
  return {
    sent: sent.length,
    drafts: states.length - sent.length,
    slaPct: decided.length
      ? (decided.filter((s) => s.withinSla).length / decided.length) * 100
      : null,
    escalations: sent.filter((s) => s.escalated).length,
  };
}

// ---------------------------------------------------------------------------
// Weekly digest of new handovers. The figures are worked out here; an AI model
// only puts them into words (src/lib/weekly-summary.server.ts).
// ---------------------------------------------------------------------------

export const WEEK_H = 7 * 24;

export interface WeeklyRow extends Handover, HandoverState {
  /** Simulated hour at which the agent handed the account over. */
  handoverAt: number;
}

export interface WeekDigest<T extends WeeklyRow = WeeklyRow> {
  /** 1 = the first seven simulated days of the run. */
  week: number;
  fromHour: number;
  toHour: number;
  /** Accounts handed over in this week, largest ARR first. */
  rows: T[];
  arr: number;
  /** Handover reasons in this week, most frequent first. */
  reasons: { reason: string; count: number }[];
  drafts: number;
  acknowledged: number;
  /** Sent but not acknowledged yet, largest ARR first. */
  unresolved: T[];
  escalated: number;
}

/** Week of the run in which a handover happened: hours 0–168 are week 1, and so on. */
export function weekOf(handoverAt: number): number {
  return Math.max(1, Math.ceil(handoverAt / WEEK_H));
}

/** Groups handovers by the week they were handed over in, with no gaps between weeks. */
export function weeklyDigests<T extends WeeklyRow>(rows: T[]): WeekDigest<T>[] {
  const last = rows.reduce((m, r) => Math.max(m, weekOf(r.handoverAt)), 0);
  const out: WeekDigest<T>[] = [];
  for (let week = 1; week <= last; week++) {
    const mine = rows
      .filter((r) => weekOf(r.handoverAt) === week)
      .sort((a, b) => b.analysis.account.arr_eur - a.analysis.account.arr_eur);
    const counts = new Map<string, number>();
    for (const r of mine) {
      for (const reason of r.analysis.humanReasons) {
        counts.set(reason, (counts.get(reason) ?? 0) + 1);
      }
    }
    out.push({
      week,
      fromHour: (week - 1) * WEEK_H,
      toHour: Math.min(week * WEEK_H, RUN_DAYS * 24),
      rows: mine,
      arr: mine.reduce((s, r) => s + r.analysis.account.arr_eur, 0),
      reasons: [...counts.entries()]
        .map(([reason, count]) => ({ reason, count }))
        .sort((a, b) => b.count - a.count),
      drafts: mine.filter((r) => r.status === "Draft").length,
      acknowledged: mine.filter((r) => r.status === "Acknowledged").length,
      unresolved: mine.filter((r) => r.status !== "Draft" && r.status !== "Acknowledged"),
      escalated: mine.filter((r) => r.escalated).length,
    });
  }
  return out;
}

/** The plain figures of one week that the AI model is asked to summarise. */
export interface WeekFacts {
  week: number;
  period: string;
  handovers: number;
  arrEur: number;
  drafts: number;
  acknowledged: number;
  unresolvedCount: number;
  escalated: number;
  reasons: { reason: string; count: number }[];
  /** The largest accounts handed over this week. */
  topAccounts: {
    company: string;
    arrEur: number;
    segment: string;
    healthScore: number;
    daysToRenewal: number;
    reasons: string[];
    csm: string;
    status: string;
  }[];
  /** Sent handovers nobody has acknowledged yet. */
  unresolved: { company: string; arrEur: number; csm: string; status: string }[];
}

export const WEEK_FACTS_TOP = 8;
export const WEEK_FACTS_UNRESOLVED = 12;

export function weekFacts(d: WeekDigest, period: string): WeekFacts {
  return {
    week: d.week,
    period,
    handovers: d.rows.length,
    arrEur: d.arr,
    drafts: d.drafts,
    acknowledged: d.acknowledged,
    unresolvedCount: d.unresolved.length,
    escalated: d.escalated,
    reasons: d.reasons,
    topAccounts: d.rows.slice(0, WEEK_FACTS_TOP).map((r) => ({
      company: r.analysis.account.company_name,
      arrEur: r.analysis.account.arr_eur,
      segment: r.analysis.segment,
      healthScore: r.analysis.score,
      daysToRenewal: r.analysis.account.days_to_renewal,
      reasons: r.analysis.humanReasons,
      csm: r.csm.name,
      status: r.status,
    })),
    unresolved: d.unresolved.slice(0, WEEK_FACTS_UNRESOLVED).map((r) => ({
      company: r.analysis.account.company_name,
      arrEur: r.analysis.account.arr_eur,
      csm: r.csm.name,
      status: r.status,
    })),
  };
}
