import { describe, it, expect } from "vitest";
import type { ApplicationRow } from "../db/types";
import { outreachImpact, type OutreachEmail } from "./outreachImpact";

let nextId = 1;
const app = (status: string, extra: Partial<ApplicationRow> = {}) =>
  ({ id: nextId++, status, date_applied: "2026-11-01", furthest_stage: null, applied_at: null, ...extra }) as unknown as ApplicationRow;
const sent = (a: ApplicationRow, replied = false): OutreachEmail =>
  ({ application_id: a.id, direction: "sent", replied_at: replied ? "2026-11-05" : null });

describe("outreachImpact", () => {
  it("returns nothing until at least one application has a linked sent email", () => {
    const apps = [app("applied"), app("rejected")];
    expect(outreachImpact(apps, [])).toBeNull();
    expect(outreachImpact(apps, [{ application_id: apps[0].id, direction: "received", replied_at: null }])).toBeNull();
  });

  it("counts rejections, OAs and recruiter replies as hearing back", () => {
    const emailed = [app("rejected"), app("oa"), app("applied"), app("applied"), app("applied", { furthest_stage: "interview" })];
    const others = [app("applied"), app("applied"), app("applied"), app("applied"), app("rejected")];
    const r = outreachImpact([...emailed, ...others], [...emailed.map((a) => sent(a)), sent(emailed[2], true)])!;
    expect(r.emailed).toMatchObject({ applications: 5, heardBack: 4, advanced: 2, heardBackPct: 80, advancedPct: 40 });
    expect(r.notEmailed).toMatchObject({ applications: 5, heardBack: 1, heardBackPct: 20 });
    expect(r.recruiterReplies).toBe(1);
    expect(r.enoughData).toBe(true);
    expect(r.verdict).toMatch(/hearing back more often: 80% of the 5 you emailed about vs 20% of the 5/);
  });

  it("says when the emails aren't helping", () => {
    const emailed = Array.from({ length: 5 }, () => app("applied"));
    const others = [app("rejected"), app("oa"), app("rejected"), app("applied"), app("applied")];
    expect(outreachImpact([...emailed, ...others], emailed.map((a) => sent(a)))!.verdict).toMatch(/No sign the emails are helping/);
  });

  it("calls a small gap a wash", () => {
    const emailed = [app("rejected"), ...Array.from({ length: 4 }, () => app("applied"))];
    const others = [app("rejected"), ...Array.from({ length: 4 }, () => app("applied"))];
    expect(outreachImpact([...emailed, ...others], emailed.map((a) => sent(a)))!.verdict).toMatch(/About the same either way/);
  });

  it("holds off on a verdict with too little data, and ignores saved-only roles", () => {
    const emailed = [app("applied"), app("oa")];
    const saved = app("interested", { date_applied: null });
    const r = outreachImpact([...emailed, saved, app("applied")], [...emailed.map((a) => sent(a)), sent(saved)])!;
    expect(r.enoughData).toBe(false);
    expect(r.emailed.applications).toBe(2);
    expect(r.verdict).toMatch(/Too early to compare — 2 emailed applications so far/);
  });

  it("counts an application once however many emails were sent", () => {
    const a = app("applied");
    expect(outreachImpact([a], [sent(a), sent(a), sent(a)])!.emailed.applications).toBe(1);
  });
});
