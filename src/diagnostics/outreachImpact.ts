import type { ApplicationRow } from "../db/types";
import { reachedRank } from "./recruiting";

/**
 * Do applications where you emailed a recruiter hear back more often than the
 * rest? Compares the two groups using the sent emails Gmail sync linked to
 * applications. It's a correlation — you may email the roles you care about
 * most — so the wording never claims emailing caused anything.
 */

export interface OutreachEmail {
  application_id: number | null;
  direction?: string | null;
  replied_at?: string | null;
}

export interface OutreachGroup {
  applications: number;
  /** Any answer: rejected, an OA or later, or a recruiter reply. */
  heardBack: number;
  /** Got to an online assessment or further. */
  advanced: number;
  heardBackPct: number;
  advancedPct: number;
}

export interface OutreachImpact {
  emailed: OutreachGroup;
  notEmailed: OutreachGroup;
  /** Emailed applications where the recruiter wrote back in the thread. */
  recruiterReplies: number;
  /** Both groups have at least MIN_GROUP applications. */
  enoughData: boolean;
  verdict: string;
}

/** Below this many applications in either group, percentages swing too much to compare. */
export const MIN_GROUP = 5;
/** Percentage-point gap that counts as a real difference rather than noise. */
const MEANINGFUL_GAP = 10;

const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);

function group(apps: ApplicationRow[], replied: Set<number>): OutreachGroup {
  let heardBack = 0, advanced = 0;
  for (const a of apps) {
    const rank = reachedRank(a);
    if (rank >= 2) advanced++;
    if (rank >= 2 || a.status === "rejected" || replied.has(a.id)) heardBack++;
  }
  return { applications: apps.length, heardBack, advanced, heardBackPct: pct(heardBack, apps.length), advancedPct: pct(advanced, apps.length) };
}

export function outreachImpact(apps: ApplicationRow[], emails: OutreachEmail[]): OutreachImpact | null {
  const emailedIds = new Set<number>();
  const replied = new Set<number>();
  for (const e of emails) {
    if (e.direction !== "sent" || e.application_id == null) continue;
    emailedIds.add(e.application_id);
    if (e.replied_at) replied.add(e.application_id);
  }
  // Only applications actually sent count; saved-only roles can't hear back.
  const applied = apps.filter((a) => reachedRank(a) >= 1);
  const emailedApps = applied.filter((a) => emailedIds.has(a.id));
  if (emailedApps.length === 0) return null;
  const otherApps = applied.filter((a) => !emailedIds.has(a.id));

  const emailed = group(emailedApps, replied);
  const notEmailed = group(otherApps, replied);
  const recruiterReplies = emailedApps.filter((a) => replied.has(a.id)).length;
  const enoughData = emailed.applications >= MIN_GROUP && notEmailed.applications >= MIN_GROUP;

  let verdict: string;
  const rates = `${emailed.heardBackPct}% of the ${emailed.applications} you emailed about vs ${notEmailed.heardBackPct}% of the ${notEmailed.applications} you didn't`;
  if (!enoughData) {
    const need = Math.max(0, MIN_GROUP - Math.min(emailed.applications, notEmailed.applications));
    verdict = `Too early to compare — ${emailed.applications} emailed application${emailed.applications === 1 ? "" : "s"} so far. About ${need} more and the comparison becomes meaningful.`;
  } else if (emailed.heardBackPct - notEmailed.heardBackPct >= MEANINGFUL_GAP) {
    verdict = `Emailing a recruiter goes with hearing back more often: ${rates}. Worth keeping up, especially for roles you care about.`;
  } else if (notEmailed.heardBackPct - emailed.heardBackPct >= MEANINGFUL_GAP) {
    verdict = `No sign the emails are helping yet: ${rates}. Try a different recipient (hiring manager, alum) or a shorter, more specific note.`;
  } else {
    verdict = `About the same either way: ${rates}. The emails aren't hurting, but they aren't clearly moving the needle either.`;
  }
  return { emailed, notEmailed, recruiterReplies, enoughData, verdict };
}
