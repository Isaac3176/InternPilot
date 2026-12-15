import { describe, it, expect } from "vitest";
import { buildProgressReport, templateSummary, reportToMarkdown, appliedOn, daysSince } from "./progressReport";
import type { ApplicationRow } from "../db/types";

const NOW = new Date(2026, 10, 1, 12).getTime(); // Nov 1 2026, local noon
let nextId = 1;
const mkApp = (p: Partial<ApplicationRow>): ApplicationRow => ({
  id: nextId++, company_id: null, role_title: "SWE Intern", job_link: null, location: null,
  status: "applied", date_saved: "2026-08-01", date_applied: "2026-10-01",
  resume_version_id: null, job_description: null, notes: null, referral: null,
  created_at: "2026-08-01", company_name: "Acme", resume_version_name: null, ...p,
} as ApplicationRow);

describe("appliedOn / daysSince", () => {
  it("prefers the explicit date, falls back to applied_at, else null", () => {
    expect(appliedOn(mkApp({ date_applied: "2026-09-02 10:00:00" }))).toBe("2026-09-02");
    expect(appliedOn(mkApp({ date_applied: null, applied_at: new Date(2026, 8, 5, 9).toISOString() }))).toBe("2026-09-05");
    expect(appliedOn(mkApp({ date_applied: null, applied_at: null }))).toBeNull();
  });
  it("counts whole calendar days", () => {
    expect(daysSince("2026-11-01", NOW)).toBe(0);
    expect(daysSince("2026-10-01", NOW)).toBe(31);
  });
});

describe("buildProgressReport", () => {
  const apps = [
    mkApp({ company_name: "Goldman Sachs", status: "rejected", furthest_stage: "oa" }),
    mkApp({ company_name: "Intuit", status: "rejected", furthest_stage: "oa" }),
    mkApp({ company_name: "Visa", status: "oa", furthest_stage: "oa" }),
    mkApp({ company_name: "Amazon", date_applied: "2026-08-20", job_link: "https://a.jobs/1" }),
    mkApp({ company_name: "Amazon", date_applied: "2026-10-28", job_link: "https://a.jobs/1/" }),
    mkApp({ company_name: "Dell", status: "rejected", date_applied: null }),
    mkApp({ company_name: "State Farm", status: "interested", date_applied: null }),
  ];
  const r = buildProgressReport(apps, NOW);

  it("separates saved roles from applications", () => {
    expect(r.totals.applications).toBe(6);
    expect(r.totals.saved).toBe(1);
    expect(r.totals.companies).toBe(5);
    expect(r.totals.waiting).toBe(2);
    expect(r.totals.rejected).toBe(3);
    expect(r.pct.reachedOA).toBe(50);
  });

  it("classifies OA outcomes from status + furthest stage", () => {
    expect(r.oa.map((o) => [o.app.company_name, o.result])).toEqual([
      ["Goldman Sachs", "not advanced"], ["Intuit", "not advanced"], ["Visa", "open"],
    ]);
  });

  it("lists follow-ups oldest first and flags duplicates + missing dates", () => {
    expect(r.followUps.map((f) => f.daysWaiting)).toEqual([73]);
    expect(r.issues.duplicates).toHaveLength(1);
    expect(r.issues.duplicates[0].ids).toHaveLength(2);
    expect(r.issues.missingDate).toBe(1);
    expect(r.aging.find((b) => b.label === "Under 2 weeks")!.count).toBe(1);
  });

  it("writes a template summary naming failed and open OAs", () => {
    const s = templateSummary(r);
    expect(s.overview).toContain("6 applications to 5 companies");
    expect(s.overview).toContain("Goldman Sachs and Intuit didn't move forward");
    expect(s.overview).toContain("Visa is still open");
    expect(s.nextSteps[0]).toContain("Visa");
  });

  it("renders markdown with escaped cells", () => {
    const md = reportToMarkdown(buildProgressReport([mkApp({ role_title: "A | B" })], NOW), templateSummary(r));
    expect(md).toContain("# Application progress report");
    expect(md).toContain("A \\| B");
  });

  it("adds the recruiter-email comparison only when there is one", () => {
    const base = buildProgressReport([mkApp({})], NOW);
    expect(reportToMarkdown(base, templateSummary(base))).not.toContain("## Recruiter emails");
    const g = { applications: 6, heardBack: 3, advanced: 1, heardBackPct: 50, advancedPct: 17 };
    const md = reportToMarkdown(base, templateSummary(base), {
      emailed: g, notEmailed: { ...g, applications: 20, heardBackPct: 25 }, recruiterReplies: 2, enoughData: true, verdict: "Emailing helps.",
    });
    expect(md).toContain("## Recruiter emails");
    expect(md).toContain("| Emailed a recruiter | 6 | 50% | 17% |");
    expect(md).toContain("2 recruiters wrote back");
  });

  it("handles an empty tracker", () => {
    const empty = buildProgressReport([], NOW);
    expect(empty.totals.applications).toBe(0);
    expect(templateSummary(empty).overview).toContain("No applications tracked yet");
  });
});
