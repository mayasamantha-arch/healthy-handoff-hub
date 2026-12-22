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
