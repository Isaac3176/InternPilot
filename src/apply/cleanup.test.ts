import { describe, it, expect } from "vitest";
import { normalizeJobLink, junkReason, pickKeeper, findCleanup } from "./cleanup";
import type { ApplicationRow } from "../db/types";

let nextId = 1;
const mkApp = (p: Partial<ApplicationRow>): ApplicationRow => ({
  id: nextId++, company_id: null, role_title: "Software Engineer Intern", job_link: null, location: null,
  status: "applied", date_saved: "2026-08-01", date_applied: "2026-09-01",
  resume_version_id: null, job_description: null, notes: null, referral: null,
  created_at: "2026-08-01", company_name: "Acme", resume_version_name: null, ...p,
} as ApplicationRow);

describe("normalizeJobLink", () => {
  it("ignores www, trailing apply steps, locales and tracking params", () => {
    const base = normalizeJobLink("https://amazon.jobs/en/jobs/10552937/sde-intern");
    expect(normalizeJobLink("https://www.amazon.jobs/en/jobs/10552937/sde-intern/")).toBe(base);
    expect(normalizeJobLink("https://jobs.smartrecruiters.com/x/publication/222c/screening?dcr_ci=WD"))
      .toBe(normalizeJobLink("https://jobs.smartrecruiters.com/x/publication/222c?dcr_ci=WD"));
    expect(normalizeJobLink("https://b.wd1.myworkdayjobs.com/zh-CN/Campus/job/Miami/X_1"))
      .toBe(normalizeJobLink("https://b.wd1.myworkdayjobs.com/en-US/Campus/job/Miami/X_1"));
    expect(normalizeJobLink("https://jobs.ashbyhq.com/a/1/application?embed=true&utm_source=x"))
      .toBe(normalizeJobLink("https://jobs.ashbyhq.com/a/1"));
  });

  it("keeps params that identify the posting", () => {
    expect(normalizeJobLink("https://databricks.com/open-positions/job?gh_jid=1"))
      .not.toBe(normalizeJobLink("https://databricks.com/open-positions/job?gh_jid=2"));
  });
});

describe("junkReason", () => {
  it("flags portals, page titles and careers-page roles", () => {
    expect(junkReason(mkApp({ company_name: "Candidate Experience Site - Lateral" }))).toMatch(/job portal/);
    expect(junkReason(mkApp({ company_name: "2027 Undergrad Software Engineer Intern | AMD" }))).toMatch(/page title/);
    expect(junkReason(mkApp({ company_name: "IBM", role_title: "Careers" }))).toMatch(/careers-page/);
    expect(junkReason(mkApp({ company_name: "Goldman Sachs" }))).toBeNull();
  });
});

describe("pickKeeper", () => {
  it("keeps the furthest stage, then a final outcome, then the most filled-in", () => {
    const applied = mkApp({ status: "applied" });
    const rejected = mkApp({ status: "rejected", furthest_stage: "applied" });
    const oa = mkApp({ status: "rejected", furthest_stage: "oa" });
    expect(pickKeeper([applied, rejected]).id).toBe(rejected.id);
    expect(pickKeeper([applied, rejected, oa]).id).toBe(oa.id);
    const noted = mkApp({ notes: "recruiter call" });
    expect(pickKeeper([applied, noted]).id).toBe(noted.id);
  });
});

describe("findCleanup", () => {
  it("preselects same-link copies and leaves the rest for the user", () => {
    const keep = mkApp({ company_name: "Salesforce", status: "rejected", job_link: "https://s.com/job/1" });
    const copy = mkApp({ company_name: "Salesforce", job_link: "https://s.com/job/1/" });
    const sameDay = mkApp({ company_name: "Amazon", job_link: "https://a.jobs/1" });
    const sameDay2 = mkApp({ company_name: "Amazon", job_link: "https://a.jobs/2" });
    const portal = mkApp({ company_name: "Bankcampuscareers" });
    const real = mkApp({ company_name: "Visa", job_link: "https://v.com/1" });

    const c = findCleanup([keep, copy, sameDay, sameDay2, portal, real]);
    const byId = new Map(c.map((x) => [x.app.id, x]));
    expect(byId.get(copy.id)).toMatchObject({ kind: "duplicate", preselect: true });
    expect(byId.get(copy.id)!.keep!.id).toBe(keep.id);
    expect(byId.has(keep.id)).toBe(false);
    expect(byId.get(sameDay2.id)).toMatchObject({ kind: "duplicate", preselect: false });
    expect(byId.get(portal.id)).toMatchObject({ kind: "junk", preselect: false });
    expect(byId.has(real.id)).toBe(false);
  });

  it("returns nothing for a clean tracker", () => {
    expect(findCleanup([mkApp({ job_link: "https://x.com/1" }), mkApp({ company_name: "Other", job_link: "https://x.com/2" })])).toEqual([]);
  });
});
