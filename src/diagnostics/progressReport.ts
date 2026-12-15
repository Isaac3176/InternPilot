/**
 * Progress Report — a plain-language account of how the search is going, built
 * from the tracker alone: what was sent, what came back, what's still waiting,
 * how OAs went, and which records need cleaning up. Everything here is computed
 * deterministically; the summary paragraphs can later be reworded by AI
 * (ai/progressSummary.ts) but the numbers always come from this module.
 *
 * Silence is reported as "no response recorded", never as a rejection — the
 * tracker can't see the inbox or the employer portal.
 */
import type { ApplicationRow } from "../db/types";

import type { OutreachImpact } from "./outreachImpact";
const DAY = 86_400_000;
/** Same threshold as GHOST_DAYS in db/applications — the point a follow-up is worth sending. */
export const FOLLOW_UP_DAYS = 21;

export interface ReportRow {
  app: ApplicationRow;
  appliedOn: string | null; // YYYY-MM-DD (local)
  daysWaiting: number | null; // only for applications still waiting on a response
  flags: string[];
}

/** Interviews aren't listed here: once a role reaches interview, furthest_stage no longer records whether an OA came first. */
export type OAResult = "open" | "not advanced";
export interface OAOutcome { app: ApplicationRow; result: OAResult }

export interface DuplicateGroup { company: string; link: string; ids: number[] }

export interface ProgressReport {
  generatedOn: string;
  firstAppliedOn: string | null;
  totals: {
    tracked: number;
    applications: number; // everything past "interested"
    companies: number;
    waiting: number; // still "applied", nothing recorded since
    rejected: number;
    oaOpen: number;
    interviewing: number;
    offers: number;
    saved: number;
  };
  pct: { waiting: number; rejected: number; reachedOA: number }; // whole percents of applications
  aging: { label: string; count: number }[];
  waiting21: number;
  waiting30: number;
  medianWait: number | null;
  oa: OAOutcome[];
  followUps: ReportRow[]; // waiting ≥ FOLLOW_UP_DAYS, oldest first
  topCompanies: { company: string; count: number }[];
  issues: { duplicates: DuplicateGroup[]; missingDate: number };
  rows: ReportRow[]; // all applications, by company
  saved: ReportRow[];
}

export interface ReportSummary {
  overview: string;
  nextSteps: string[];
  source: "template" | "openai";
}

const pad = (n: number) => String(n).padStart(2, "0");
export const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const localMidnight = (t: number) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };

/** The day an application was sent: the explicit date if set, else the captured timestamp. */
export function appliedOn(a: ApplicationRow): string | null {
  if (a.date_applied && /^\d{4}-\d{2}-\d{2}/.test(a.date_applied)) return a.date_applied.slice(0, 10);
  if (a.applied_at) {
    const t = Date.parse(a.applied_at);
    if (!Number.isNaN(t)) return isoDate(new Date(t));
  }
  return null;
}

/** Whole calendar days from a YYYY-MM-DD date to `now` (rounded, so DST can't skew it). */
export function daysSince(ymd: string, now: number): number {
  const [y, m, d] = ymd.split("-").map(Number);
  return Math.max(0, Math.round((localMidnight(now) - new Date(y, m - 1, d).getTime()) / DAY));
}

const RANK: Record<string, number> = { applied: 1, oa: 2, interview: 3, offer: 4 };
const companyOf = (a: ApplicationRow) => (a.company_name ?? "").trim() || "Unknown company";
const normLink = (s: string) => s.trim().replace(/#.*$/, "").replace(/\/+$/, "").toLowerCase();
const share = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);

function oaResult(a: ApplicationRow): OAResult | null {
  if (a.status === "oa") return "open";
  const furthest = RANK[a.furthest_stage ?? ""] ?? 0;
  if (a.status === "rejected" && furthest === 2) return "not advanced";
  return null;
}

export function buildProgressReport(apps: ApplicationRow[], now = Date.now()): ProgressReport {
  const saved = apps.filter((a) => a.status === "interested");
  const applications = apps.filter((a) => a.status !== "interested");

  // Duplicate job links across everything tracked — a repeat entry inflates every count.
  const byLink = new Map<string, ApplicationRow[]>();
  for (const a of apps) {
    if (!a.job_link?.trim()) continue;
    const k = normLink(a.job_link);
    (byLink.get(k) ?? byLink.set(k, []).get(k)!).push(a);
  }
  const duplicates: DuplicateGroup[] = [...byLink.values()]
    .filter((g) => g.length > 1)
    .map((g) => ({ company: companyOf(g[0]), link: g[0].job_link!, ids: g.map((a) => a.id).sort((x, y) => x - y) }))
    .sort((x, y) => x.company.localeCompare(y.company));
  const dupIds = new Set(duplicates.flatMap((g) => g.ids));

  const toRow = (a: ApplicationRow): ReportRow => {
    const on = appliedOn(a);
    const flags: string[] = [];
    if (dupIds.has(a.id)) flags.push("Possible duplicate (same job link)");
    if (!on && a.status !== "interested") flags.push("No application date");
    return { app: a, appliedOn: on, daysWaiting: a.status === "applied" && on ? daysSince(on, now) : null, flags };
  };

  const rows = applications.map(toRow).sort((x, y) =>
    companyOf(x.app).localeCompare(companyOf(y.app)) || (x.appliedOn ?? "").localeCompare(y.appliedOn ?? ""));
  const waitingRows = rows.filter((r) => r.app.status === "applied");
  const waits = waitingRows.map((r) => r.daysWaiting).filter((d): d is number => d != null).sort((x, y) => x - y);

  const aging = [
    { label: "Under 2 weeks", min: 0, max: 13 },
    { label: "2–3 weeks", min: 14, max: 20 },
    { label: "3–4 weeks", min: 21, max: 29 },
    { label: "1–2 months", min: 30, max: 59 },
    { label: "2+ months", min: 60, max: Infinity },
  ].map((b) => ({ label: b.label, count: waits.filter((d) => d >= b.min && d <= b.max).length }));

  const oa = applications
    .map((a) => ({ app: a, result: oaResult(a) }))
    .filter((o): o is OAOutcome => o.result != null)
    .sort((x, y) => companyOf(x.app).localeCompare(companyOf(y.app)));

  const perCompany = new Map<string, number>();
  for (const a of applications) perCompany.set(companyOf(a), (perCompany.get(companyOf(a)) ?? 0) + 1);

  const dates = rows.map((r) => r.appliedOn).filter((d): d is string => !!d).sort();
  const n = applications.length;
  const count = (s: string) => applications.filter((a) => a.status === s).length;
  const reachedOA = applications.filter((a) => Math.max(RANK[a.status] ?? 0, RANK[a.furthest_stage ?? ""] ?? 0) >= 2).length;

  return {
    generatedOn: isoDate(new Date(now)),
    firstAppliedOn: dates[0] ?? null,
    totals: {
      tracked: apps.length,
      applications: n,
      companies: new Set(applications.map((a) => companyOf(a).toLowerCase())).size,
      waiting: waitingRows.length,
      rejected: count("rejected"),
      oaOpen: count("oa"),
      interviewing: count("interview"),
      offers: count("offer"),
      saved: saved.length,
    },
    pct: { waiting: share(waitingRows.length, n), rejected: share(count("rejected"), n), reachedOA: share(reachedOA, n) },
    aging,
    waiting21: waits.filter((d) => d >= FOLLOW_UP_DAYS).length,
    waiting30: waits.filter((d) => d >= 30).length,
    medianWait: waits.length ? waits[Math.floor(waits.length / 2)] : null,
    oa,
    followUps: waitingRows.filter((r) => (r.daysWaiting ?? 0) >= FOLLOW_UP_DAYS).sort((x, y) => (y.daysWaiting ?? 0) - (x.daysWaiting ?? 0)),
    topCompanies: [...perCompany.entries()].filter(([, c]) => c > 1).sort((x, y) => y[1] - x[1]).slice(0, 6).map(([company, c]) => ({ company, count: c })),
    issues: { duplicates, missingDate: rows.filter((r) => !r.appliedOn).length },
    rows,
    saved: saved.map(toRow),
  };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const list = (xs: string[]) => xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
const uniq = (xs: string[]) => [...new Set(xs)];
const longDate = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "long", day: "numeric" });
};

/** Rule-based summary — always available, and the fallback whenever AI isn't. */
export function templateSummary(r: ProgressReport): ReportSummary {
  const t = r.totals;
  if (t.applications === 0) {
    return {
      overview: t.saved
        ? `You've saved ${plural(t.saved, "role")} but haven't recorded any applications yet. Once you mark roles as applied, this report tracks responses, assessments and follow-ups.`
        : "No applications tracked yet. Once you start applying, this report tracks responses, assessments and follow-ups.",
      nextSteps: ["Apply to your top saved roles and mark them as applied in the tracker."],
      source: "template",
    };
  }

  const open = r.oa.filter((o) => o.result === "open").map((o) => companyOf(o.app));
  const failed = uniq(r.oa.filter((o) => o.result === "not advanced").map((o) => companyOf(o.app)));

  const parts = [
    `You've sent ${plural(t.applications, "application")} to ${plural(t.companies, "company", "companies")}${r.firstAppliedOn ? ` since ${longDate(r.firstAppliedOn)}` : ""}.`,
    `${t.waiting} (${r.pct.waiting}%) have no response recorded yet${r.waiting30 ? `, and ${r.waiting30} of those ${r.waiting30 === 1 ? "has" : "have"} been waiting 30+ days` : ""}.`,
    t.rejected ? `${t.rejected} (${r.pct.rejected}%) ended in a rejection.` : "",
    r.oa.length
      ? `${plural(uniq(r.oa.map((o) => companyOf(o.app))).length, "company", "companies")} sent you an online assessment${failed.length ? `; ${list(failed)} didn't move forward after it` : ""}${open.length ? `; ${list(open)} ${open.length === 1 ? "is" : "are"} still open` : ""}.`
      : "No online assessments recorded yet.",
    t.interviewing || t.offers
      ? `You have ${plural(t.interviewing, "interview")} in progress and ${plural(t.offers, "offer")}.`
      : "No interviews or offers yet.",
  ];

  const steps: string[] = [];
  if (open.length) steps.push(`Finish or confirm the status of your open ${open.length === 1 ? "assessment" : "assessments"}: ${list(open)}.`);
  if (r.followUps.length) steps.push(`Follow up on the ${plural(r.followUps.length, "application")} waiting 3+ weeks, oldest first: ${list(uniq(r.followUps.slice(0, 3).map((f) => companyOf(f.app))))}.`);
  if (failed.length) steps.push(`Write down what went wrong in the ${list(failed)} ${failed.length === 1 ? "OA" : "OAs"} (question types, time, unfinished parts) in OA Lab, then practice those patterns under a timer.`);
  if (t.applications >= 15 && r.pct.reachedOA < 15) steps.push(`Only ${r.pct.reachedOA}% of applications reach an assessment — tailor your résumé to each role before applying and check Diagnostics for automatic-screen risks.`);
  if (r.issues.duplicates.length) steps.push(`Clean up ${plural(r.issues.duplicates.length, "set", "sets")} of duplicate entries so your stats stay accurate.`);
  if (r.issues.missingDate) steps.push(`Add application dates to ${plural(r.issues.missingDate, "record")} so waiting times are measurable.`);
  if (steps.length < 3) steps.push("Keep a steady application pace while the backlog resolves — most responses take several weeks.");

  return { overview: parts.filter(Boolean).join(" "), nextSteps: steps.slice(0, 5), source: "template" };
}

// ---------------------------------------------------------------- Markdown

const cell = (s: string | number | null | undefined) => String(s ?? "").replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ");
const STATUS_TEXT: Record<string, string> = { applied: "Waiting", oa: "Assessment", interview: "Interview", offer: "Offer", rejected: "Rejected", interested: "Saved" };
const OA_TEXT: Record<OAResult, string> = { open: "Still open", "not advanced": "Didn't move forward" };

function table(head: string[], body: (string | number | null)[][]): string {
  return [
    `| ${head.join(" | ")} |`,
    `| ${head.map(() => "---").join(" | ")} |`,
    ...body.map((r) => `| ${r.map(cell).join(" | ")} |`),
  ].join("\n");
}

/** Unescaped — table() escapes every cell, link text included. */
const roleCell = (a: ApplicationRow) => a.job_link ? `[${a.role_title}](<${a.job_link}>)` : a.role_title;

export function reportToMarkdown(r: ProgressReport, s: ReportSummary, outreach?: OutreachImpact | null): string {
  const t = r.totals;
  const out: string[] = [
    "# Application progress report",
    `*Generated ${longDate(r.generatedOn)}, ${r.generatedOn.slice(0, 4)} by InternPilot*`,
    s.overview,
    "## Next steps",
    s.nextSteps.map((x, i) => `${i + 1}. ${x}`).join("\n"),
    "## Statistics",
    table(["Metric", "Count", "Share of applications"], [
      ["Applications sent", t.applications, "100%"],
      ["No response recorded", t.waiting, `${r.pct.waiting}%`],
      ["Rejected", t.rejected, `${r.pct.rejected}%`],
      ["Assessment in progress", t.oaOpen, ""],
      ["Interviewing", t.interviewing, ""],
      ["Offers", t.offers, ""],
      ["Ever reached an assessment", "", `${r.pct.reachedOA}%`],
      ["Saved, not applied", t.saved, "not counted"],
    ]),
  ];
  if (t.waiting) {
    out.push("## Waiting for a response",
      `How long the ${t.waiting} unanswered applications have been waiting${r.medianWait != null ? ` (median ${r.medianWait} days)` : ""}. Silence isn't a rejection — many employers take 4–8 weeks.`,
      table(["Waiting", "Applications"], r.aging.map((b) => [b.label, b.count])));
  }
  if (r.oa.length) {
    out.push("## Online assessments", table(["Company", "Role", "Result"], r.oa.map((o) => [companyOf(o.app), roleCell(o.app), OA_TEXT[o.result]])));
  }
  if (r.followUps.length) {
    out.push(`## Worth a follow-up (${FOLLOW_UP_DAYS}+ days, oldest first)`,
      table(["Company", "Role", "Applied", "Days waiting"], r.followUps.map((f) => [companyOf(f.app), roleCell(f.app), f.appliedOn, f.daysWaiting])));
  }
  if (outreach) {
    const o = outreach;
    out.push("## Recruiter emails", o.verdict,
      table(["", "Applications", "Heard back", "Reached an assessment"], [
        ["Emailed a recruiter", o.emailed.applications, `${o.emailed.heardBackPct}%`, `${o.emailed.advancedPct}%`],
        ["Didn't", o.notEmailed.applications, `${o.notEmailed.heardBackPct}%`, `${o.notEmailed.advancedPct}%`],
      ]),
      `*${plural(o.recruiterReplies, "recruiter")} wrote back. Correlation, not cause — you may email about the roles you're strongest for.*`);
  }
  if (r.topCompanies.length) {
    out.push("## Most-applied companies", r.topCompanies.map((c) => `- ${c.company}: ${c.count}`).join("\n"));
  }
  if (r.issues.duplicates.length || r.issues.missingDate) {
    out.push("## Tracking issues",
      [
        ...r.issues.duplicates.map((g) => `- ${g.company}: ${g.ids.length} entries share one job link — possibly the same application tracked twice.`),
        ...(r.issues.missingDate ? [`- ${plural(r.issues.missingDate, "application")} ${r.issues.missingDate === 1 ? "has" : "have"} no application date.`] : []),
      ].join("\n"));
  }
  out.push(`## All applications (${t.applications})`,
    table(["Company", "Role", "Status", "Applied", "Days waiting", "Notes"],
      r.rows.map((x) => [companyOf(x.app), roleCell(x.app), STATUS_TEXT[x.app.status] ?? x.app.status, x.appliedOn ?? "Unknown", x.daysWaiting ?? "", x.flags.join("; ")])));
  if (r.saved.length) {
    out.push(`## Saved, not applied (${r.saved.length})`, table(["Company", "Role"], r.saved.map((x) => [companyOf(x.app), roleCell(x.app)])));
  }
  out.push("---", "*Counts come from your InternPilot tracker. \"No response recorded\" means nothing was logged — check your inbox and the employer portal before assuming an outcome.*");
  return out.join("\n\n") + "\n";
}

export const reportFileName = (r: ProgressReport) => `internpilot-progress-report-${r.generatedOn}.md`;
