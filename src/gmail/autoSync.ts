import { notify } from "../lib/notify";
import { GMAIL_SYNC_ENABLED } from "../lib/features";
import { isConnected } from "./config";
import { syncGmail, syncSummary } from "./sync";
import { EMAILS_SYNCED_EVENT } from "./events";

const LAST_KEY = "internpilot.gmail.lastAutoSync";
/** Don't sync on launch more often than this. */
const MIN_GAP_MS = 6 * 60 * 60 * 1000;
const LAST_ERROR_KEY = "internpilot.gmail.lastAutoSyncError";
/** Don't repeat the same failure notification more often than this. */
const ERROR_GAP_MS = 24 * 60 * 60 * 1000;

/** Notify about a failed sync, unless the computer is offline or the user heard it today. */
async function notifyFailure(message: string, now: number): Promise<void> {
  if (navigator.onLine === false) return;
  try {
    const last = JSON.parse(localStorage.getItem(LAST_ERROR_KEY) ?? "null") as { message: string; at: number } | null;
    if (last?.message === message && now - last.at < ERROR_GAP_MS) return;
    localStorage.setItem(LAST_ERROR_KEY, JSON.stringify({ message, at: now }));
  } catch {
    /* ignore */
  }
  // An expired sign-in clears the tokens, so every later sync would be skipped.
  await notify(isConnected() ? "Gmail sync failed" : "Gmail disconnected", message);
}

/**
 * Sync Gmail in the background when the desktop app opens (if connected and it
 * hasn't run in the last 6 hours), so emails you sent to recruiters land on the
 * tracker without visiting the Emails page. Notifies when there's news or the
 * sync failed. A failed sync doesn't count, so the next launch tries again.
 */
export async function autoSyncGmail(now = Date.now()): Promise<void> {
  if (!GMAIL_SYNC_ENABLED || !isConnected()) return;
  let last = 0;
  try { last = Number(localStorage.getItem(LAST_KEY) ?? 0); } catch { /* ignore */ }
  if (now - last < MIN_GAP_MS) return;

  let r;
  try {
    r = await syncGmail();
  } catch (e) {
    await notifyFailure(e instanceof Error ? e.message : String(e), now);
    throw e;
  }
  try { localStorage.setItem(LAST_KEY, String(now)); } catch { /* ignore */ }
  window.dispatchEvent(new CustomEvent(EMAILS_SYNCED_EVENT, { detail: r }));
  if (r.sentLinked || r.suggested || r.replies) {
    await notify("Recruiter emails synced", syncSummary(r).replace(/^Synced Gmail: /, ""));
  }
}
