import { describe, it, expect, vi } from "vitest";
import type { ApplicationRow } from "./types";

// metrics.ts imports the DB layers; only the pure function is under test here.
vi.mock("./index", () => ({ getDb: vi.fn() }));
vi.mock("../cloud/supabase", () => ({ cloudMode: () => false, supabase: {}, throwIfSupabaseError: vi.fn() }));
const { funnelRatesFrom } = await import("./metrics");

let nextId = 1;
const mkApp = (p: Partial<ApplicationRow>): ApplicationRow => ({
  id: nextId++, company_id: null, role_title: "SWE Intern", job_link: null, location: null,
  status: "applied", date_saved: "2026-09-01", date_applied: "2026-09-01",
  resume_version_id: null, job_description: null, notes: null, referral: null,
  created_at: "2026-09-01", company_name: "Acme", resume_version_name: null, ...p,
} as ApplicationRow);

describe("funnelRatesFrom", () => {
  it("counts a rejection after an OA as having reached the OA", () => {
    const rates = funnelRatesFrom([
      mkApp({ status: "rejected", furthest_stage: "oa" }),
      mkApp({ status: "rejected", furthest_stage: "oa" }),
      mkApp({ status: "oa", furthest_stage: "oa" }),
      mkApp({ status: "rejected", furthest_stage: "applied" }),
      ...Array.from({ length: 4 }, () => mkApp({})),
      mkApp({ status: "interested", date_applied: null }), // saved only — not in the denominator
    ]);
    expect(rates.oaRate).toBe(38); // 3 of 8, not 1 of 8
    expect(rates.responseRate).toBe(50); // 3 OAs + 1 rejection
    expect(rates.interviewRate).toBe(0);
  });

  it("is all zeros with nothing submitted", () => {
    expect(funnelRatesFrom([mkApp({ status: "interested" })])).toEqual({ responseRate: 0, oaRate: 0, interviewRate: 0, offerRate: 0 });
  });
});
