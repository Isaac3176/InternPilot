import { describe, it, expect } from "vitest";
import { computeCheckIn, weekKey } from "./weeklyCheckIn";
import type { ApplicationRow } from "../db/types";

const NOW = new Date(2026, 10, 4, 12).getTime(); // Wed Nov 4 2026
let nextId = 1;
const mkApp = (p: Partial<ApplicationRow>): ApplicationRow => ({
  id: nextId++, company_id: null, role_title: "SWE Intern", job_link: null, location: null,
  status: "applied", date_saved: "2026-08-01", date_applied: "2026-10-01",
  resume_version_id: null, job_description: null, notes: null, referral: null,
  created_at: "2026-08-01", company_name: "Acme", resume_version_name: null, ...p,
} as ApplicationRow);

describe("weekKey", () => {
  it("is the Monday of the current week", () => {
    expect(weekKey(NOW)).toBe("2026-11-02");
    expect(weekKey(new Date(2026, 10, 8, 23).getTime())).toBe("2026-11-02"); // Sunday
    expect(weekKey(new Date(2026, 10, 9, 1).getTime())).toBe("2026-11-09");
  });
});

describe("computeCheckIn", () => {
  it("returns null with nothing applied", () => {
    expect(computeCheckIn([mkApp({ status: "interested" })], NOW)).toBeNull();
  });

  it("summarizes the last seven days", () => {
    const c = computeCheckIn([
      mkApp({ date_applied: "2026-11-03" }),
      mkApp({ date_applied: "2026-10-13", company_name: "Stripe" }), // 22 days → just crossed
      mkApp({ date_applied: "2026-09-01" }), // long past the threshold — not "just crossed"
      mkApp({ status: "rejected", result_date: new Date(2026, 10, 2).toISOString() }),
      mkApp({ status: "oa", company_name: "Visa" }),
    ], NOW)!;
    expect(c.sent).toBe(1);
    expect(c.rejected).toBe(1);
    expect(c.crossedFollowUp.map((a) => a.company_name)).toEqual(["Stripe"]);
    expect(c.waiting).toBe(3);
    expect(c.lines.join(" ")).toContain("Assessment still open: Visa.");
    expect(c.lines[c.lines.length - 1]).toBe("3 applications still waiting overall.");
  });
});
