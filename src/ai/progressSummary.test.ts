import { describe, it, expect, vi, beforeEach } from "vitest";
import type { ApplicationRow } from "../db/types";

const httpFetch = vi.fn();
vi.mock("../lib/http", () => ({ httpFetch: (...a: unknown[]) => httpFetch(...a) }));
vi.mock("./settings", () => ({ hasApiKey: () => true, getApiKey: () => "sk-test", getModel: () => "gpt-test" }));

const { writeProgressSummary, ungroundedNumbers, reportFacts } = await import("./progressSummary");
const { buildProgressReport } = await import("../diagnostics/progressReport");

const NOW = new Date(2026, 10, 1, 12).getTime();
const mkApp = (id: number, p: Partial<ApplicationRow>): ApplicationRow => ({
  id, company_id: null, role_title: "SWE Intern", job_link: null, location: null,
  status: "applied", date_saved: "2026-08-01", date_applied: "2026-09-01",
  resume_version_id: null, job_description: null, notes: null, referral: null,
  created_at: "2026-08-01", company_name: `Co${id}`, resume_version_name: null, ...p,
} as ApplicationRow);
const report = buildProgressReport(Array.from({ length: 30 }, (_, i) => mkApp(i + 1, i < 12 ? { status: "rejected" } : {})), NOW);

const reply = (content: unknown) => httpFetch.mockResolvedValueOnce({
  ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify(content) } }] }),
});

beforeEach(() => httpFetch.mockReset());

describe("ungroundedNumbers", () => {
  it("allows numbers from the facts and small counts, flags the rest", () => {
    const facts = reportFacts(report);
    expect(ungroundedNumbers("You sent 30 applications; 18 are waiting. Try 3 steps.", facts)).toEqual([]);
    expect(ungroundedNumbers("Your response rate is 37%.", facts)).toEqual([37]);
  });
});

describe("writeProgressSummary", () => {
  it("uses the AI wording when it only cites real numbers", async () => {
    reply({ overview: "You've sent 30 applications and 18 are still waiting.", nextSteps: ["Follow up on the oldest ones."] });
    const r = await writeProgressSummary(report);
    expect(r.summary.source).toBe("openai");
    expect(r.note).toBeUndefined();
    // Raw rows never leave the device — only aggregates.
    expect(String(httpFetch.mock.calls[0][1].body)).not.toContain("date_saved");
  });

  it("falls back to the template when the AI invents a number", async () => {
    reply({ overview: "Your response rate is 37%, above average.", nextSteps: ["Keep going."] });
    const r = await writeProgressSummary(report);
    expect(r.summary.source).toBe("template");
    expect(r.note).toMatch(/numbers that aren't in your data/);
  });

  it("falls back on a malformed answer", async () => {
    reply({ overview: 42 });
    const r = await writeProgressSummary(report);
    expect(r.summary.source).toBe("template");
  });
});
