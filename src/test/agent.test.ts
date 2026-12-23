import { describe, expect, it } from "vitest";

import {
  analyseAccount,
  assignCsms,
  CS_MANAGER,
  CSM_TEAM,
  handoverEmail,
  handoverKpis,
  handoverState,
  simulatedReaction,
  planHandovers,
  SLA_H,
  weekFacts,
  weeklyDigests,
  type WeeklyRow,
  type Account,
} from "@/lib/agent";
import { parseAccountsCsv } from "@/lib/csv";

const base: Account = {
  account_id: "ACC-1",
  company_name: "Test Co",
  region: "DACH",
  country: "Germany",
  channel: "Direct",
  product: "Backup & Recovery",
  arr_eur: 10000,
  licences_purchased: 100,
  licences_deployed: 90,
  active_users_30d: 80,
  logins_trend_90d_pct: 0,
  support_tickets_90d: 0,
  open_p1_tickets: 0,
  nps: 8,
  last_email_sentiment: "neutral",
  champion_left: false,
  days_since_csm_contact: 10,
  renewal_date: "2027-12-01",
  days_to_renewal: 200,
};
const run = (over: Partial<Account> = {}) => analyseAccount({ ...base, ...over });

describe("health score", () => {
  it("starts at 100 with no penalties", () => {
    expect(run().score).toBe(100);
  });
  it("deployment under 50% costs 25, under 80% costs 10", () => {
    expect(run({ licences_deployed: 49 }).score).toBe(75);
    expect(run({ licences_deployed: 50 }).score).toBe(90);
    expect(run({ licences_deployed: 79 }).score).toBe(90);
    expect(run({ licences_deployed: 80 }).score).toBe(100);
  });
  it("logins trend below -25% costs 25, below -10% costs 10", () => {
    expect(run({ logins_trend_90d_pct: -25.1 }).score).toBe(75);
    expect(run({ logins_trend_90d_pct: -25 }).score).toBe(90);
    expect(run({ logins_trend_90d_pct: -10.1 }).score).toBe(90);
    expect(run({ logins_trend_90d_pct: -10 }).score).toBe(100);
  });
  it("an open P1 costs 15", () => {
    expect(run({ open_p1_tickets: 1 }).score).toBe(85);
  });
  it("more than 10 tickets in 90 days costs 10", () => {
    expect(run({ support_tickets_90d: 10 }).score).toBe(100);
    expect(run({ support_tickets_90d: 11 }).score).toBe(90);
  });
  it("NPS of 6 or lower costs 10", () => {
    expect(run({ nps: 7 }).score).toBe(100);
    expect(run({ nps: 6 }).score).toBe(90);
  });
  it("negative sentiment costs 10", () => {
    expect(run({ last_email_sentiment: "negative" }).score).toBe(90);
    expect(run({ last_email_sentiment: "positive" }).score).toBe(100);
  });
  it("a departed champion costs 15", () => {
    expect(run({ champion_left: true }).score).toBe(85);
  });
  it("more than 90 days without CSM contact costs 5", () => {
    expect(run({ days_since_csm_contact: 90 }).score).toBe(100);
    expect(run({ days_since_csm_contact: 91 }).score).toBe(95);
  });
  it("never goes below 0", () => {
    const worst = run({
      licences_deployed: 10,
      logins_trend_90d_pct: -50,
      open_p1_tickets: 2,
      support_tickets_90d: 20,
      nps: 2,
      last_email_sentiment: "negative",
      champion_left: true,
      days_since_csm_contact: 200,
    });
    expect(worst.score).toBe(0);
  });
});

describe("segment", () => {
  it("Expansion needs score >= 80, logins > 15 and NPS >= 9", () => {
    expect(run({ logins_trend_90d_pct: 15.1, nps: 9 }).segment).toBe("Expansion");
    expect(run({ logins_trend_90d_pct: 15, nps: 9 }).segment).toBe("Healthy");
    expect(run({ logins_trend_90d_pct: 20, nps: 8 }).segment).toBe("Healthy");
    // score 75
    expect(run({ logins_trend_90d_pct: 20, nps: 10, licences_deployed: 40 }).segment).toBe(
      "Healthy",
    );
  });
  it("Healthy from 70, Watch from 45, otherwise At risk", () => {
    expect(run({ open_p1_tickets: 1, champion_left: true }).score).toBe(70);
    expect(run({ open_p1_tickets: 1, champion_left: true }).segment).toBe("Healthy");
    const watch = run({
      licences_deployed: 40,
      logins_trend_90d_pct: -30,
      days_since_csm_contact: 100,
    });
    expect(watch.score).toBe(45);
    expect(watch.segment).toBe("Watch");
    const risk = run({ licences_deployed: 40, logins_trend_90d_pct: -30, nps: 5 });
    expect(risk.score).toBe(40);
    expect(risk.segment).toBe("At risk");
  });
});

describe("needs a human", () => {
  const atRisk = { licences_deployed: 40, logins_trend_90d_pct: -30, nps: 5 };
  const watch = { licences_deployed: 40, logins_trend_90d_pct: -30 };

  it("healthy small account stays with the agent", () => {
    const a = run();
    expect(a.needsHuman).toBe(false);
    expect(a.owner).toBe("agent");
    expect(a.output.kind).toBe("email");
  });
  it("At risk with renewal within 120 days", () => {
    expect(run({ ...atRisk, days_to_renewal: 120 }).needsHuman).toBe(true);
    expect(run({ ...atRisk, days_to_renewal: 121 }).needsHuman).toBe(false);
  });
  it("Watch or At risk with ARR of 30,000 or more", () => {
    expect(run({ ...watch, arr_eur: 30000 }).needsHuman).toBe(true);
    expect(run({ ...watch, arr_eur: 29999 }).needsHuman).toBe(false);
    expect(run({ ...atRisk, arr_eur: 30000 }).needsHuman).toBe(true);
    expect(run({ arr_eur: 90000 }).needsHuman).toBe(false);
  });
  it("champion left", () => {
    const a = run({ champion_left: true });
    expect(a.needsHuman).toBe(true);
    expect(a.humanReasons).toEqual(["Champion left"]);
  });
  it("open P1 together with negative sentiment", () => {
    expect(run({ open_p1_tickets: 1, last_email_sentiment: "negative" }).needsHuman).toBe(true);
    expect(run({ open_p1_tickets: 1 }).needsHuman).toBe(false);
    expect(run({ last_email_sentiment: "negative" }).needsHuman).toBe(false);
  });
  it("Expansion with ARR of 30,000 or more", () => {
    const exp = { logins_trend_90d_pct: 20, nps: 9 };
    expect(run({ ...exp, arr_eur: 30000 }).needsHuman).toBe(true);
    expect(run({ ...exp, arr_eur: 29999 }).needsHuman).toBe(false);
  });
  it("keeps every reason and writes a brief", () => {
    const a = run({ ...atRisk, arr_eur: 50000, days_to_renewal: 30, champion_left: true });
    expect(a.humanReasons).toHaveLength(3);
    expect(a.output.kind).toBe("brief");
    for (const reason of a.humanReasons) expect(a.output.body).toContain(reason);
    expect(a.output.body).toContain("2027-12-01");
  });
});

describe("next action (first match wins)", () => {
  it("open P1 comes first", () => {
    expect(run({ open_p1_tickets: 1, licences_deployed: 10 }).action).toBe("Support recovery");
  });
  it("then deployment under 50%", () => {
    expect(run({ licences_deployed: 49, logins_trend_90d_pct: -40 }).action).toBe(
      "Deployment push",
    );
  });
  it("then logins below -25%", () => {
    expect(run({ logins_trend_90d_pct: -26, days_to_renewal: 10 }).action).toBe("Re-engagement");
  });
  it("then Expansion", () => {
    expect(run({ logins_trend_90d_pct: 20, nps: 9, days_to_renewal: 10 }).action).toBe(
      "Expansion offer",
    );
  });
  it("then renewal within 90 days, otherwise adoption tips", () => {
    expect(run({ days_to_renewal: 90 }).action).toBe("Renewal prep");
    expect(run({ days_to_renewal: 91 }).action).toBe("Adoption tips");
  });
});

describe("CSV", () => {
  it("rejects a file with missing columns", () => {
    expect(() => parseAccountsCsv("account_id,company_name\nA,B")).toThrow(/Missing columns/);
  });
});

describe("handover emails", () => {
  const human = (id: string, region: string, over: Partial<Account> = {}) =>
    analyseAccount({ ...base, account_id: id, region, champion_left: true, ...over });

  it("the team has 7 fictional people on example.com, one of them the CS Manager", () => {
    expect(CSM_TEAM).toHaveLength(7);
    expect(CSM_TEAM.every((c) => c.email.endsWith("@example.com"))).toBe(true);
    expect(CSM_TEAM.filter((c) => c.role === "CS Manager")).toEqual([CS_MANAGER]);
    const covering = (r: string) =>
      CSM_TEAM.filter((c) => c.role === "CSM" && c.regions.includes(r)).length;
    expect(covering("Southern Europe")).toBe(2);
    for (const r of ["UK & Ireland", "DACH", "Nordics", "Middle East"]) expect(covering(r)).toBe(1);
  });
  it("assigns only accounts that need a human, to the CSM covering the region", () => {
    const map = assignCsms([human("A", "DACH"), run({ account_id: "B" }), human("C", "Nordics")]);
    expect(map.get("A")?.regions).toEqual(["DACH"]);
    expect(map.get("C")?.regions).toEqual(["Nordics"]);
    expect(map.has("B")).toBe(false);
  });
  it("balances the load when two CSMs cover a region", () => {
    const map = assignCsms(["1", "2", "3", "4", "5"].map((id) => human(id, "Southern Europe")));
    const counts = new Map<string, number>();
    for (const c of map.values()) counts.set(c.id, (counts.get(c.id) ?? 0) + 1);
    expect([...counts.values()].sort()).toEqual([2, 3]);
  });
  it("a region nobody covers goes to the CS Manager", () => {
    expect(assignCsms([human("A", "Benelux")]).get("A")).toBe(CS_MANAGER);
  });
  it("writes the subject and body from the brief", () => {
    const x = human("A", "DACH", { arr_eur: 42000 });
    const csm = assignCsms([x]).get("A");
    if (!csm) throw new Error("no CSM");
    const mail = handoverEmail(x, csm);
    expect(mail.subject).toBe("Handover: Test Co – Champion left");
    expect(mail.body.startsWith("Hi Lukas,")).toBe(true);
    for (const part of [
      "SITUATION",
      "WHY A HUMAN",
      "- Champion left",
      "RENEWAL DATE",
      "2027-12-01",
      "ARR\n€42,000",
      "SUGGESTED FIRST STEP",
    ]) {
      expect(mail.body).toContain(part);
    }
  });
  it("is a draft until sent, then opened and acknowledged", () => {
    const r = { openAfter: 5, ackAfter: 12 };
    expect(handoverState(r, null, null, 500).status).toBe("Draft");
    expect(handoverState(r, 100, null, 104).status).toBe("Sent");
    expect(handoverState(r, 100, null, 105).status).toBe("Opened");
    const done = handoverState(r, 100, null, 112);
    expect(done.status).toBe("Acknowledged");
    expect(done.withinSla).toBe(true);
  });
  it("sends a reminder after 2 days and escalates after 4 days", () => {
    const r = { openAfter: 5, ackAfter: null };
    expect(handoverState(r, 0, null, 47).status).toBe("Opened");
    expect(handoverState(r, 0, null, 48).status).toBe("Reminder sent");
    expect(handoverState(r, 0, null, 95).status).toBe("Reminder sent");
    const esc = handoverState(r, 0, null, 96);
    expect(esc.status).toBe("Escalated");
    expect(esc.escalated).toBe(true);
    expect(esc.withinSla).toBe(false);
  });
  it("pressing Acknowledge handover acknowledges it", () => {
    const s = handoverState({ openAfter: null, ackAfter: null }, 0, 60, 70);
    expect(s.status).toBe("Acknowledged");
    expect(s.withinSla).toBe(false);
    expect(s.escalated).toBe(false);
  });
  it("counts sent, SLA share and escalations", () => {
    const k = handoverKpis([
      handoverState({ openAfter: 1, ackAfter: 2 }, 0, null, 200),
      handoverState({ openAfter: 1, ackAfter: 60 }, 0, null, 200),
      handoverState({ openAfter: null, ackAfter: null }, 0, null, 200),
      handoverState({ openAfter: 1, ackAfter: 2 }, 199, null, 200),
      handoverState({ openAfter: 1, ackAfter: 2 }, null, null, 200),
    ]);
    expect(k).toEqual({ sent: 4, drafts: 1, slaPct: (1 / 3) * 100, escalations: 1 });
  });
  it("most simulated CSMs acknowledge in time and a few never do", () => {
    const all = Array.from({ length: 300 }, (_, i) => simulatedReaction(`ACC-${1000 + i}`));
    const inTime = all.filter((r) => r.ackAfter !== null && r.ackAfter <= SLA_H).length;
    const never = all.filter((r) => r.ackAfter === null).length;
    expect(inTime).toBeGreaterThan(180);
    expect(never).toBeGreaterThan(0);
    expect(never).toBeLessThan(75);
  });
});

describe("weekly handover digest", () => {
  // Three accounts that need a human, handed over at the given simulated hours.
  const rows = (hours: number[], clock: number, sent = true): WeeklyRow[] =>
    planHandovers(
      hours.map((_, i) =>
        analyseAccount({
          ...base,
          account_id: `W-${i}`,
          company_name: `Co ${i}`,
          arr_eur: 10000 * (i + 1),
          champion_left: true,
        }),
      ),
    ).map((p, i) => {
      const handoverAt = hours[i] ?? 0;
      return {
        ...p,
        handoverAt,
        ...handoverState(
          { openAfter: 1, ackAfter: i === 0 ? 2 : null },
          sent ? handoverAt : null,
          null,
          clock,
        ),
      };
    });

  it("groups new handovers by the week they were handed over in", () => {
    const weeks = weeklyDigests(rows([10, 168, 400], 720));
    expect(weeks.map((w) => [w.week, w.rows.length])).toEqual([
      [1, 2],
      [2, 0],
      [3, 1],
    ]);
    expect(weeks[0]?.arr).toBe(30000);
    expect(weeks[0]?.reasons).toEqual([{ reason: "Champion left", count: 2 }]);
  });
  it("unresolved means sent but not acknowledged; drafts are counted apart", () => {
    const [week] = weeklyDigests(rows([10, 20, 30], 720));
    expect(week?.acknowledged).toBe(1);
    expect(week?.unresolved.map((r) => r.id)).toEqual(["W-2", "W-1"]);
    expect(week?.escalated).toBe(2);
    const [drafts] = weeklyDigests(rows([10, 20, 30], 720, false));
    expect(drafts?.drafts).toBe(3);
    expect(drafts?.unresolved).toEqual([]);
  });
  it("hands the model only the week's figures", () => {
    const [week] = weeklyDigests(rows([10, 20, 30], 720));
    if (!week) throw new Error("no week");
    const facts = weekFacts(week, "1 Jan – 7 Jan");
    expect(facts.handovers).toBe(3);
    expect(facts.unresolvedCount).toBe(2);
    expect(facts.topAccounts[0]).toMatchObject({
      company: "Co 2",
      arrEur: 30000,
      status: "Escalated",
    });
    expect(facts.unresolved.map((u) => u.company)).toEqual(["Co 2", "Co 1"]);
  });
});
