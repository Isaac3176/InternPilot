/**
 * Weekly check-in — the last seven days of the search in a few lines: what you
 * sent, what came back, what just crossed the follow-up threshold, and which
 * assessments are still open. Shown on Home (web + desktop) and, on desktop,
 * sent once a week as a notification. The full picture lives on /report.
 */
import type { ApplicationRow } from "../db/types";
import { appliedOn, daysSince, isoDate, FOLLOW_UP_DAYS } from "./progressReport";

export interface CheckIn {
  weekKey: string; // Monday of the current week, YYYY-MM-DD
  sent: number;
  rejected: number;
  offers: number;
  crossedFollowUp: ApplicationRow[]; // passed FOLLOW_UP_DAYS with no response during the last 7 days
  openOAs: ApplicationRow[];
  waiting: number;
  lines: string[];
}

/** Monday (local) of the week containing `now`. */
export function weekKey(now: number): string {
  const d = new Date(now);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return isoDate(d);
}

const s = (n: number) => (n === 1 ? "" : "s");
const names = (apps: ApplicationRow[]) => [...new Set(apps.map((a) => a.company_name ?? "Unknown"))].slice(0, 3).join(", ");

/** Null when nothing has been applied to yet — there's nothing to check in on. */
export function computeCheckIn(apps: ApplicationRow[], now = Date.now()): CheckIn | null {
  const applications = apps.filter((a) => a.status !== "interested");
  if (applications.length === 0) return null;

  const inLastWeek = (ymd: string | null) => ymd != null && daysSince(ymd, now) < 7;
  const sent = applications.filter((a) => inLastWeek(appliedOn(a))).length;
  const decided = applications.filter((a) => {
    if (!a.result_date) return false;
    const t = Date.parse(a.result_date);
    return !Number.isNaN(t) && inLastWeek(isoDate(new Date(t)));
  });
  const rejected = decided.filter((a) => a.status === "rejected").length;
  const offers = decided.filter((a) => a.status === "offer").length;
  const waitingApps = applications.filter((a) => a.status === "applied");
  const crossedFollowUp = waitingApps.filter((a) => {
    const on = appliedOn(a);
    if (!on) return false;
    const d = daysSince(on, now);
    return d >= FOLLOW_UP_DAYS && d < FOLLOW_UP_DAYS + 7;
  });
  const openOAs = applications.filter((a) => a.status === "oa");

  const lines = [sent ? `${sent} new application${s(sent)} sent this week.` : "No new applications this week."];
  if (offers) lines.push(`${offers} offer${s(offers)} came in this week!`);
  if (rejected) lines.push(`${rejected} rejection${s(rejected)} came back this week.`);
  if (openOAs.length) lines.push(`Assessment${s(openOAs.length)} still open: ${names(openOAs)}${openOAs.length > 3 ? ` +${openOAs.length - 3} more` : ""}.`);
  if (crossedFollowUp.length) lines.push(`${crossedFollowUp.length} application${s(crossedFollowUp.length)} just passed 3 weeks with no response (${names(crossedFollowUp)}) — a good time to follow up.`);
  lines.push(`${waitingApps.length} application${s(waitingApps.length)} still waiting overall.`);

  return { weekKey: weekKey(now), sent, rejected, offers, crossedFollowUp, openOAs, waiting: waitingApps.length, lines };
}
