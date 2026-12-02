/**
 * Matches an email you sent (or received) to the application it's about, so a
 * note to a recruiter right after applying shows up on that application.
 *
 * Signals, strongest first:
 *  - the other party's email domain is the company's (jane@gusto.com → Gusto)
 *  - the company name appears in the subject or opening lines
 *  - it was sent within a couple of weeks of applying
 *  - words from the role title appear (tells two roles at one company apart)
 *
 * Pure functions only — sync.ts does the Gmail and database work.
 */

export interface MatchableEmail {
  /** Addresses on the other side: recipients for a sent email, the sender for a received one. */
  counterparts: string[];
  subject: string;
  snippet: string;
  /** ISO date (or datetime) the email was sent/received. */
  date: string | null;
}

export interface MatchableApplication {
  id: number;
  company_name: string | null;
  role_title: string;
  status: string;
  applied_at?: string | null;
  date_applied?: string | null;
  date_saved?: string | null;
}

export type MatchStatus = "auto" | "suggest" | "none";

export interface OutreachMatch {
  status: MatchStatus;
  applicationId: number | null;
  score: number;
  reasons: string[];
}

/** Linked without asking at or above this score, when nothing else is close. */
export const AUTO_SCORE = 60;
/** Offered as a "Confirm this link" suggestion at or above this score. */
export const SUGGEST_SCORE = 25;
/** The best match must beat the runner-up by this much to be linked automatically. */
export const AUTO_MARGIN = 10;

const FREE_MAIL = new Set([
  "gmail", "googlemail", "outlook", "hotmail", "live", "msn", "yahoo", "ymail", "icloud", "me", "mac",
  "aol", "proton", "protonmail", "pm", "gmx", "mail", "zoho", "yandex", "qq", "163", "fastmail",
]);
/** Applicant-tracking and job-board senders: their domain says nothing about the company. */
const ATS = new Set([
  "greenhouse", "lever", "myworkdayjobs", "myworkday", "workday", "ashbyhq", "smartrecruiters", "icims",
  "jobvite", "linkedin", "indeed", "handshake", "joinhandshake", "hirevue", "codesignal", "hackerrank",
  "taleo", "successfactors", "eightfold", "paradox", "gem", "rippling", "bamboohr", "breezy", "recruitee",
  "workablemail", "workable", "oraclecloud", "avature", "phenompeople", "brassring", "ultipro",
]);
const SECOND_LEVEL = new Set(["co", "com", "ac", "org", "net", "gov", "edu"]);
const COMPANY_SUFFIX = /\b(incorporated|inc|llc|l\.l\.c|ltd|limited|corp|corporation|co|company|plc|gmbh|ag|sa|holdings|group|technologies|technology)\b\.?/g;
const ROLE_STOP = new Set([
  "intern", "internship", "interns", "engineer", "engineering", "software", "developer", "summer", "fall",
  "spring", "winter", "the", "and", "for", "of", "co", "op", "coop", "student", "new", "grad", "graduate",
  "university", "early", "career", "program", "i", "ii", "iii", "us", "usa", "remote", "hybrid", "onsite",
]);

/** Pulls bare addresses out of a header like `Jane Doe <jane@gusto.com>, bob@x.io`. */
export function extractAddresses(header: string): string[] {
  return (header.match(/[^\s<>,;"'()]+@[^\s<>,;"'()]+\.[a-z]{2,}/gi) ?? []).map((a) => a.toLowerCase());
}

/** The organisation part of an address's domain: `jane@careers.gusto.co.uk` → `gusto`. */
export function domainRoot(address: string): string | null {
  const host = address.split("@")[1]?.toLowerCase().replace(/\.+$/, "");
  if (!host) return null;
  const labels = host.split(".").filter(Boolean);
  if (labels.length < 2) return null;
  const tld = labels[labels.length - 1];
  const sld = labels[labels.length - 2];
  const root = tld.length === 2 && SECOND_LEVEL.has(sld) && labels.length >= 3 ? labels[labels.length - 3] : sld;
  return root || null;
}

/** Lowercase, accent-free, suffix-free company name: `Gusto, Inc.` → `gusto`. */
export function normalizeCompany(name: string): string {
  return name.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/&/g, " and ").replace(COMPANY_SUFFIX, " ").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
}

/** Does an email domain root belong to this company? `goldmansachs` ↔ `Goldman Sachs`. */
export function domainMatchesCompany(root: string, company: string): boolean {
  if (FREE_MAIL.has(root) || ATS.has(root)) return false;
  const norm = normalizeCompany(company);
  if (!norm) return false;
  const squashed = norm.replace(/ /g, "");
  if (root === squashed) return true;
  // `capitalone` ↔ `Capital One Financial`, `scale` ↔ `Scale AI`, `jpmorgan` ↔ `JPMorgan Chase`
  if (root.length >= 4 && squashed.startsWith(root)) return true;
  if (squashed.length >= 4 && root.startsWith(squashed)) return true;
  // First word of a multi-word name, when it's distinctive enough: `bloomberg` ↔ `Bloomberg LP`
  const first = norm.split(" ")[0];
  return first.length >= 5 && root === first;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Company name appears as a whole word/phrase in the text. */
export function mentionsCompany(text: string, company: string): boolean {
  const norm = normalizeCompany(company);
  if (norm.length < 2) return false;
  const hay = ` ${text.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ")} `;
  return new RegExp(`(?<![a-z0-9])${escapeRe(norm)}(?![a-z0-9])`).test(hay);
}

/** Distinctive words of a role title (drops "software", "intern", years…). */
export function roleKeywords(title: string): string[] {
  return [...new Set(title.toLowerCase().replace(/[^a-z0-9+#]+/g, " ").split(" ")
    .filter((w) => w.length >= 2 && !ROLE_STOP.has(w) && !/^\d+$/.test(w)))];
}

function dayNumber(d: string | null | undefined): number | null {
  if (!d) return null;
  const t = new Date(d.length === 10 ? `${d}T12:00:00Z` : d).getTime();
  return Number.isNaN(t) ? null : Math.floor(t / 86_400_000);
}

/** Score one application against one email. Exposed for tests and the "why" tooltip. */
export function scoreApplication(email: MatchableEmail, app: MatchableApplication): { score: number; reasons: string[]; gap: number | null } {
  const company = app.company_name ?? "";
  const reasons: string[] = [];
  let score = 0;
  if (!company.trim()) return { score: 0, reasons, gap: null };

  const roots = email.counterparts.map(domainRoot).filter((r): r is string => !!r);
  const domainHit = roots.find((r) => domainMatchesCompany(r, company));
  if (domainHit) { score += 60; reasons.push(`sent to a ${company} address`); }

  const text = `${email.subject}\n${email.snippet}`;
  if (mentionsCompany(text, company)) { score += 25; reasons.push(`mentions ${company}`); }
  // Role words and timing only separate applications at a company the email is
  // already about — on their own they'd match unrelated mail.
  if (score === 0) return { score: 0, reasons, gap: null };

  const lowered = text.toLowerCase();
  const kws = roleKeywords(app.role_title);
  const hits = kws.filter((k) => new RegExp(`(?<![a-z0-9])${escapeRe(k)}(?![a-z0-9])`).test(lowered));
  if (hits.length) { score += Math.min(15, 10 * hits.length); reasons.push(`mentions ${hits.slice(0, 3).join(", ")}`); }

  const sent = dayNumber(email.date);
  const applied = dayNumber(app.applied_at ?? app.date_applied ?? app.date_saved);
  const gap = sent != null && applied != null ? sent - applied : null;
  if (gap != null) {
    if (gap >= -3 && gap <= 14) { score += gap >= 0 && gap <= 3 ? 20 : 15; reasons.push(gap === 0 ? "same day you applied" : gap > 0 ? `${gap}d after applying` : `${-gap}d before applying`); }
    else if (gap > 45 || gap < -14) score -= 15;
  }
  return { score, reasons, gap };
}

/**
 * Pick the application an email belongs to.
 *  - "auto": confident — link it.
 *  - "suggest": plausible — ask the user to confirm.
 *  - "none": not about any tracked application (don't store it).
 */
export function matchEmailToApplication(email: MatchableEmail, apps: MatchableApplication[]): OutreachMatch {
  const scored = apps
    .map((app) => ({ app, ...scoreApplication(email, app) }))
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || Math.abs(a.gap ?? 999) - Math.abs(b.gap ?? 999) || b.app.id - a.app.id);
  const best = scored[0];
  if (!best || best.score < SUGGEST_SCORE) return { status: "none", applicationId: null, score: best?.score ?? 0, reasons: [] };
  const runnerUp = scored[1]?.score ?? 0;
  const status: MatchStatus = best.score >= AUTO_SCORE && best.score - runnerUp >= AUTO_MARGIN ? "auto" : "suggest";
  return { status, applicationId: best.app.id, score: best.score, reasons: best.reasons };
}

/** Days to wait for a reply before the tracker says "Follow up". */
export const FOLLOW_UP_AFTER_DAYS = 5;

export interface OutreachSummary {
  sent: number;
  lastSent: string | null;
  replied: boolean;
  followUpDue: boolean;
  subjects: string[];
}

/**
 * Per-application roll-up of linked sent emails for the tracker badge.
 * A follow-up is due when nothing came back within FOLLOW_UP_AFTER_DAYS and the
 * application hasn't moved past "applied" on its own.
 */
export function summarizeOutreach(
  emails: { application_id: number | null; direction?: string | null; received_at: string | null; replied_at?: string | null; subject: string | null }[],
  statusOf: (applicationId: number) => string | undefined,
  today: Date = new Date(),
): Map<number, OutreachSummary> {
  const out = new Map<number, OutreachSummary>();
  for (const e of emails) {
    if (e.direction !== "sent" || e.application_id == null) continue;
    const s = out.get(e.application_id) ?? { sent: 0, lastSent: null, replied: false, followUpDue: false, subjects: [] };
    s.sent += 1;
    if (e.received_at && (!s.lastSent || e.received_at > s.lastSent)) s.lastSent = e.received_at;
    if (e.replied_at) s.replied = true;
    if (e.subject) s.subjects.push(e.subject);
    out.set(e.application_id, s);
  }
  const todayN = Math.floor(today.getTime() / 86_400_000);
  for (const [id, s] of out) {
    const last = dayNumber(s.lastSent);
    const st = statusOf(id);
    s.followUpDue = !s.replied && last != null && todayN - last >= FOLLOW_UP_AFTER_DAYS && (st === "applied" || st === "interested");
  }
  return out;
}
