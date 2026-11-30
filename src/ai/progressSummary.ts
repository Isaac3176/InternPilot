/**
 * AI-written wording for the Progress Report. The model only rephrases — it
 * receives the computed facts (never raw tracker rows) and its answer is
 * rejected if it cites a number that isn't in those facts, falling back to the
 * rule-based summary. So the prose can be warmer, but the numbers can't drift.
 */
import { hasApiKey } from "./settings";
import { openaiChat, parseJsonObject } from "./openai";
import { FOLLOW_UP_DAYS, templateSummary, type ProgressReport, type ReportSummary } from "../diagnostics/progressReport";

export interface SummaryResult {
  summary: ReportSummary;
  /** Set when the AI version was unavailable or discarded, explaining why. */
  note?: string;
}

/** Everything the model may cite. Kept small and aggregate on purpose. */
export function reportFacts(r: ProgressReport) {
  const template = templateSummary(r);
  return {
    today: r.generatedOn,
    firstApplied: r.firstAppliedOn,
    totals: r.totals,
    percentOfApplications: r.pct,
    waitingTime: { buckets: r.aging, waiting3PlusWeeks: r.waiting21, waiting30PlusDays: r.waiting30, medianDaysWaiting: r.medianWait, followUpAfterDays: FOLLOW_UP_DAYS },
    assessments: r.oa.map((o) => ({ company: o.app.company_name, role: o.app.role_title, result: o.result })),
    oldestWaiting: r.followUps.slice(0, 5).map((f) => ({ company: f.app.company_name, role: f.app.role_title, daysWaiting: f.daysWaiting })),
    mostAppliedCompanies: r.topCompanies,
    trackingIssues: { duplicateSets: r.issues.duplicates.length, missingDates: r.issues.missingDate },
    suggestedSteps: template.nextSteps,
  };
}

const NUM = /\d[\d,]*(?:\.\d+)?/g;
const toNums = (s: string) => (s.match(NUM) ?? []).map((m) => Number(m.replace(/,/g, "")));

/**
 * Numbers in `text` that don't appear anywhere in `facts`. Small counts (≤ 10)
 * are allowed as ordinary language ("3 steps", "2 weeks").
 */
export function ungroundedNumbers(text: string, facts: unknown): number[] {
  const allowed = new Set(toNums(JSON.stringify(facts)));
  return [...new Set(toNums(text))].filter((n) => n > 10 && !allowed.has(n));
}

const SYSTEM_PROMPT =
  "You write a short progress report for a student applying to software engineering internships. " +
  "Speak to them directly (\"you\"), honest and encouraging, no hype. Use ONLY the facts provided: " +
  "never invent a number, company, date or outcome, and never compute new percentages. Silence is not " +
  "a rejection — call it \"no response yet\". Don't claim why an employer decided anything. " +
  "Respond ONLY with JSON matching the requested schema.";

function buildPrompt(facts: ReturnType<typeof reportFacts>): string {
  return `FACTS:
${JSON.stringify(facts, null, 1)}

Write:
- "overview": 3–5 sentences on how the search is going — volume, responses, assessments, interviews — and the single biggest bottleneck.
- "nextSteps": 3–5 concrete actions, most urgent first. Build on suggestedSteps; name specific companies from the facts where useful.

Return JSON: { "overview": string, "nextSteps": string[] }`;
}

async function openaiSummary(r: ProgressReport): Promise<SummaryResult> {
  const facts = reportFacts(r);
  const content = await openaiChat([
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: buildPrompt(facts) },
  ], { json: true });
  let parsed: { overview?: unknown; nextSteps?: unknown };
  try { parsed = parseJsonObject(content); } catch { parsed = {}; }

  const overview = typeof parsed.overview === "string" ? parsed.overview.trim() : "";
  const nextSteps = Array.isArray(parsed.nextSteps)
    ? parsed.nextSteps.filter((s): s is string => typeof s === "string" && s.trim() !== "").map((s) => s.trim()).slice(0, 5)
    : [];
  if (!overview || nextSteps.length === 0) {
    return { summary: templateSummary(r), note: "The AI response was incomplete, so the standard summary is shown." };
  }
  if (ungroundedNumbers([overview, ...nextSteps].join(" "), facts).length) {
    return { summary: templateSummary(r), note: "The AI summary cited numbers that aren't in your data, so the standard summary is shown." };
  }
  return { summary: { overview, nextSteps, source: "openai" } };
}

/** AI-worded summary when a key is set; otherwise (or on a bad answer) the rule-based one. */
export async function writeProgressSummary(r: ProgressReport): Promise<SummaryResult> {
  if (r.totals.applications === 0) return { summary: templateSummary(r) };
  if (!hasApiKey()) return { summary: templateSummary(r), note: "Add an OpenAI key in Settings for an AI-written summary." };
  return openaiSummary(r);
}
