import { notify } from "../lib/notify";
import { GMAIL_SYNC_ENABLED } from "../lib/features";
import { isConnected } from "./config";
import { syncGmail, syncSummary } from "./sync";
import { EMAILS_SYNCED_EVENT } from "./events";

const LAST_KEY = "internpilot.gmail.lastAutoSync";
/** Don't sync on launch more often than this. */
const MIN_GAP_MS = 6 * 60 * 60 * 1000;

/**
 * Sync Gmail in the background when the desktop app opens (if connected and it
 * hasn't run in the last 6 hours), so emails you sent to recruiters land on the
 * tracker without visiting the Emails page. Notifies only when there's news.
 */
export async function autoSyncGmail(now = Date.now()): Promise<void> {
  if (!GMAIL_SYNC_ENABLED || !isConnected()) return;
  let last = 0;
  try { last = Number(localStorage.getItem(LAST_KEY) ?? 0); } catch { /* ignore */ }
  if (now - last < MIN_GAP_MS) return;
  try { localStorage.setItem(LAST_KEY, String(now)); } catch { /* ignore */ }

  const r = await syncGmail();
  window.dispatchEvent(new CustomEvent(EMAILS_SYNCED_EVENT, { detail: r }));
  if (r.sentLinked || r.suggested || r.replies) {
    await notify("Recruiter emails synced", syncSummary(r).replace(/^Synced Gmail: /, ""));
  }
}
