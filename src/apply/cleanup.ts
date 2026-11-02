/**
 * Tracker clean-up — finds rows that make the tracker (and every stat built on
 * it) wrong: the same posting tracked more than once, and rows whose "company"
 * is really a careers portal or an imported page title.
 *
 * Nothing here deletes. It proposes, with a reason per row and a confidence:
 * `preselect` is only true when removing the row is safe — a copy of the same
 * posting stays behind. Anything that might be a distinct real application
 * (same title + day but a different link, or a junk-labelled row) is offered
 * unticked for the user to decide.
 */
import type { ApplicationRow } from "../db/types";
import { reachedRank } from "../diagnostics/recruiting";

export interface CleanupCandidate {
  app: ApplicationRow;
  kind: "duplicate" | "junk";
  reason: string;
  preselect: boolean;
  keep?: ApplicationRow; // for duplicates: the copy that stays
}

// Query params that only track where a click came from — never part of a posting's identity.
const TRACKING_PARAMS = /^(utm_.*|src|source|ref|referrer|lang|locale|iis|iisn|embed|mobile|needsredirect|dcr_ci|nl|fr|icims|type|gh_src|lever-source.*)$/i;
// Trailing path steps of the same posting (apply form, screening page, …).
const APPLY_STEPS = /\/(apply|application|screening|save_page|login|thanks)$/i;
// Locale segments, e.g. Workday's /zh-CN/ or /en-US/.
const LOCALE = /\/[a-z]{2}[-_][a-z]{2}(?=\/)/gi;

/** A canonical form of a job link so cosmetic URL differences don't hide a duplicate. */
export function normalizeJobLink(raw: string | null | undefined): string | null {
  if (!raw?.trim()) return null;
  let url: URL;
  try { url = new URL(raw.trim()); } catch { return raw.trim().toLowerCase(); }
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  let path = url.pathname.replace(LOCALE, "").replace(/\/+$/, "");
  while (APPLY_STEPS.test(path)) path = path.replace(APPLY_STEPS, "");
  const params = [...url.searchParams.entries()]
    .filter(([k]) => !TRACKING_PARAMS.test(k))
    .map(([k, v]) => `${k.toLowerCase()}=${v}`)
    .sort();
  return `${host}${path.toLowerCase()}${params.length ? `?${params.join("&")}` : ""}`;
}

const lc = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

/** The tracker's original "Possible dupe" key: same company, role and applied date. */
export const sameRoleKey = (a: ApplicationRow) => `${lc(a.company_name)}|${lc(a.role_title)}|${a.date_applied ?? ""}`;

/** Role titles that are really a careers-page title. Shared with the tracker's "Check title" flag. */
export function isSuspectTitle(role: string): boolean {
  return /\b(careers?|experience site|lateral)\b/i.test(role) && role.split(/\s+/).length <= 4;
}

const PORTAL = /\b(careers? ?site|candidate ?experience|campus ?careers|bankcampuscareers|myworkdayjobs|workday|greenhouse|lever|ashby(hq)?|smartrecruiters|oneclick|oracle ?cloud|taleo|icims|jobvite|successfactors|talent ?community|job ?board|applicant ?portal)\b/i;

/** Why a row's company label isn't a real employer, or null if it looks fine. */
export function junkReason(a: ApplicationRow): string | null {
  const company = (a.company_name ?? "").trim();
  if (!company) return "No company name";
  if (PORTAL.test(company)) return `"${company}" is a job portal, not the employer`;
  if (company.length > 50 || company.includes("|") || /\b(intern(ship)?|software engineer|20\d\d)\b/i.test(company)) {
    return "Company name looks like an imported page title";
  }
  if (isSuspectTitle(a.role_title)) return "Role looks like a careers-page title, not a job";
  return null;
}

const isFinal = (a: ApplicationRow) => a.status === "rejected" || a.status === "offer";
const richness = (a: ApplicationRow) => [a.date_applied, a.referral, a.notes, a.resume_version_id, a.job_description].filter((v) => v != null && v !== "").length;

/**
 * Which copy of a duplicate to keep: the one that got furthest, then the one
 * carrying a final outcome (it's the latest news), then the most filled-in,
 * then the earliest-created (the original submission).
 */
export function pickKeeper(group: ApplicationRow[]): ApplicationRow {
  return [...group].sort((a, b) =>
    reachedRank(b) - reachedRank(a) ||
    Number(isFinal(b)) - Number(isFinal(a)) ||
    richness(b) - richness(a) ||
    a.id - b.id)[0];
}

function groupBy(apps: ApplicationRow[], key: (a: ApplicationRow) => string | null): ApplicationRow[][] {
  const m = new Map<string, ApplicationRow[]>();
  for (const a of apps) {
    const k = key(a);
    if (k) (m.get(k) ?? m.set(k, []).get(k)!).push(a);
  }
  return [...m.values()].filter((g) => g.length > 1);
}

export function findCleanup(apps: ApplicationRow[]): CleanupCandidate[] {
  const out: CleanupCandidate[] = [];
  const taken = new Set<number>();
  const label = (a: ApplicationRow) => `#${a.id}`;

  // 1. Same posting (normalized link) — safe to remove, one copy stays.
  for (const g of groupBy(apps, (a) => normalizeJobLink(a.job_link))) {
    const keep = pickKeeper(g);
    for (const a of g) {
      if (a.id === keep.id) continue;
      taken.add(a.id);
      out.push({ app: a, kind: "duplicate", keep, preselect: true, reason: `Same job link as ${label(keep)}, which is kept` });
    }
  }

  // 2. Same company + role + day but different links — often separate locations, so the user decides.
  const remaining = apps.filter((a) => !taken.has(a.id));
  for (const g of groupBy(remaining.filter((a) => a.date_applied), sameRoleKey)) {
    const keep = pickKeeper(g);
    for (const a of g) {
      if (a.id === keep.id) continue;
      taken.add(a.id);
      out.push({ app: a, kind: "duplicate", keep, preselect: false, reason: `Same role and date as ${label(keep)} but a different link — could be a separate location` });
    }
  }

  // 3. Junk labels. Never preselected: the application behind a bad label may be real.
  const keepers = new Set(out.map((c) => c.keep?.id));
  for (const a of apps) {
    if (taken.has(a.id)) continue;
    const why = junkReason(a);
    if (why) out.push({ app: a, kind: "junk", preselect: false, reason: keepers.has(a.id) ? `${why}. It's also the copy kept from its duplicates` : why });
  }
  return out;
}
