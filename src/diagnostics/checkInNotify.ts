import { listApplications } from "../db/applications";
import { notify } from "../lib/notify";
import { computeCheckIn } from "./weeklyCheckIn";

const KEY = "internpilot.checkin.notifiedWeek";

/** Send the weekly check-in as a desktop notification, once per week. Desktop-only caller. */
export async function checkWeeklyCheckInAndNotify(): Promise<void> {
  const c = computeCheckIn(await listApplications());
  if (!c) return;
  let last: string | null = null;
  try { last = localStorage.getItem(KEY); } catch { /* ignore */ }
  if (last === c.weekKey) return;

  // The opening line plus the most actionable one (open OA / follow-ups come before the waiting total).
  await notify("Your weekly check-in", c.lines.slice(0, 2).join(" ") + " Open Progress report for the details.");
  try { localStorage.setItem(KEY, c.weekKey); } catch { /* ignore */ }
}
