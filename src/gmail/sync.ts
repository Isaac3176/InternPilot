import { createEmail, getExistingGmailIds, listEmails, markEmailReplied, setEmailClassification, type EmailInput } from "../db/emails";
import { listApplications } from "../db/applications";
import { classifyEmail } from "../ai/email";
import { getMessage, getProfileEmail, getThreadMessages, listJobMessageIds, listSentMessageIds, type GmailMessage } from "./api";
import { getTokens, saveTokens } from "./config";
import { extractAddresses, matchEmailToApplication, type MatchableApplication, type OutreachMatch } from "./outreachMatch";

export interface SyncResult {
  added: number;
  classified: number;
  /** Sent emails linked to an application automatically. */
  sentLinked: number;
  /** Emails (sent or received) waiting for the user to confirm a link. */
  suggested: number;
  /** Linked sent emails that got an answer since the last sync. */
  replies: number;
}

/** Sent emails that matched nothing. Not fetched again until the tracker changes. */
const SKIPPED_KEY = "internpilot.gmail.sentSkipped.v1";
/** The applications the skipped list was checked against (see trackerSignature). */
const SKIPPED_FOR_KEY = "internpilot.gmail.sentSkippedFor.v1";
/** Set once the first, longer look-back over sent mail has run. */
const BACKFILL_KEY = "internpilot.gmail.sentBackfill.v1";
const MAX_SKIPPED = 3000;
/** Stop checking a sent email for replies after this long. */
const REPLY_WATCH_DAYS = 60;

function normalizeDate(raw: string): string | null {
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

/** Changes when an application is added, removed, or has its company or role edited. */
function trackerSignature(apps: MatchableApplication[]): string {
  return JSON.stringify(apps.map((a) => [a.id, a.company_name, a.role_title]).sort((a, b) => Number(a[0]) - Number(b[0])));
}

/**
 * Emails to leave alone this sync. Empty when the tracker changed, because an
 * email sent before its application was recorded can match now.
 */
function readSkipped(signature: string): Set<string> {
  try {
    if (localStorage.getItem(SKIPPED_FOR_KEY) !== signature) return new Set();
    return new Set(JSON.parse(localStorage.getItem(SKIPPED_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}
function writeSkipped(s: Set<string>, signature: string): void {
  try {
    localStorage.setItem(SKIPPED_KEY, JSON.stringify([...s].slice(-MAX_SKIPPED)));
    localStorage.setItem(SKIPPED_FOR_KEY, signature);
  } catch {
    /* ignore */
  }
}

/** Run `fn` over `items`, a few at a time (Gmail allows parallel reads; be polite). */
async function pool<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i]); }
  }));
  return out;
}

/** Store fields for a match: confident → linked; close call → waits for confirmation. */
function linkFields(m: OutreachMatch): Pick<EmailInput, "application_id" | "suggested_application_id" | "link_status" | "match_reason"> {
  const reason = m.reasons.join("; ") || null;
  if (m.status === "auto") return { application_id: m.applicationId, link_status: "auto", match_reason: reason };
  if (m.status === "suggest") return { suggested_application_id: m.applicationId, link_status: "suggested", match_reason: reason };
  return {};
}

/** Missing cloud columns surface as a cryptic PostgREST error — say what to do. */
async function storeEmail(input: EmailInput): Promise<number | null> {
  try {
    return await createEmail(input);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/column|schema cache/i.test(msg) && /direction|thread_id|recipient|link_status|suggested_application_id|match_reason/.test(msg)) {
      throw new Error("Your cloud database is missing the new email columns. Run cloud/schema.sql in Supabase, then sync again.");
    }
    throw e;
  }
}

const isMe = (address: string, me: string) => !!me && address.toLowerCase() === me.toLowerCase();

/**
 * Fetch job-related Gmail messages and your sent mail, store new ones, classify
 * incoming ones, and link each to the application it's about. Sent emails are
 * only stored when they match a tracked application. De-duplicates by Gmail id.
 */
export async function syncGmail(): Promise<SyncResult> {
  let me = getTokens()?.email ?? "";
  // Persist the connected account email for display (non-fatal on failure).
  try {
    const email = await getProfileEmail();
    const tokens = getTokens();
    if (tokens && email && tokens.email !== email) saveTokens({ ...tokens, email });
    if (email) me = email;
  } catch {
    /* ignore */
  }

  const [apps, existingIds, stored] = await Promise.all([listApplications(), getExistingGmailIds(), listEmails()]);
  const existing = new Set(existingIds);
  const matchable: MatchableApplication[] = apps;
  // A reply in a thread you started about an application belongs to it too.
  const threadApp = new Map<string, number>();
  for (const e of stored) if (e.thread_id && e.application_id != null) threadApp.set(e.thread_id, e.application_id);

  const result: SyncResult = { added: 0, classified: 0, sentLinked: 0, suggested: 0, replies: 0 };

  // ── Incoming job mail ──────────────────────────────────────────────────────
  const ids = (await listJobMessageIds(25)).filter((id) => !existing.has(id));
  const incoming = await pool(ids, 5, getMessage);
  for (const msg of incoming) {
    // The job query also matches your own sent mail — that's handled below as "sent".
    if (extractAddresses(msg.from).some((a) => isMe(a, me))) continue;
    const date = normalizeDate(msg.date);
    const inThread = msg.threadId ? threadApp.get(msg.threadId) : undefined;
    const link = inThread != null
      ? { application_id: inThread, link_status: "auto" as const, match_reason: "reply in the same thread" }
      : linkFields(matchEmailToApplication({ counterparts: extractAddresses(msg.from), subject: msg.subject, snippet: msg.snippet, date }, matchable));
    const emailId = await storeEmail({
      sender: msg.from, subject: msg.subject, body: msg.snippet, received_at: date, gmail_id: msg.id,
      direction: "received", thread_id: msg.threadId || null, ...link,
    });
    existing.add(msg.id);
    result.added++;
    if (link.link_status === "suggested") result.suggested++;

    if (emailId) {
      try {
        const c = await classifyEmail({ sender: msg.from, subject: msg.subject, body: msg.snippet });
        await setEmailClassification(emailId, c.category, c.confidence);
        result.classified++;
      } catch {
        /* classification failure is non-fatal; the email is still stored */
      }
    }
  }

  // ── Mail you sent (recruiter outreach) ─────────────────────────────────────
  // First sync looks back further so emails sent after earlier applications count.
  let backfilled = false;
  try { backfilled = localStorage.getItem(BACKFILL_KEY) === "1"; } catch { /* ignore */ }
  const signature = trackerSignature(matchable);
  const skipped = readSkipped(signature);
  const sentIds = (await listSentMessageIds(backfilled ? 30 : 120, backfilled ? 100 : 400))
    .filter((id) => !existing.has(id) && !skipped.has(id));
  const sent: GmailMessage[] = await pool(sentIds, 5, getMessage);
  for (const msg of sent) {
    const counterparts = extractAddresses(msg.to).filter((a) => !isMe(a, me));
    const date = normalizeDate(msg.date);
    const m = counterparts.length
      ? matchEmailToApplication({ counterparts, subject: msg.subject, snippet: msg.snippet, date }, matchable)
      : null;
    if (!m || m.status === "none") { skipped.add(msg.id); continue; }
    await storeEmail({
      sender: msg.from, recipient: msg.to, subject: msg.subject, body: msg.snippet, received_at: date,
      gmail_id: msg.id, direction: "sent", thread_id: msg.threadId || null, ...linkFields(m),
    });
    existing.add(msg.id);
    result.added++;
    if (m.status === "auto") result.sentLinked++; else result.suggested++;
  }
  writeSkipped(skipped, signature);
  try { localStorage.setItem(BACKFILL_KEY, "1"); } catch { /* ignore */ }

  // ── Did anyone answer? ─────────────────────────────────────────────────────
  const cutoff = Date.now() - REPLY_WATCH_DAYS * 86_400_000;
  const awaiting = (await listEmails()).filter((e) =>
    e.direction === "sent" && !e.replied_at && e.thread_id && e.application_id != null &&
    e.received_at && new Date(e.received_at).getTime() >= cutoff);
  // One thread request per conversation, even if you emailed twice in it.
  const byThread = new Map<string, typeof awaiting>();
  for (const e of awaiting) byThread.set(e.thread_id!, [...(byThread.get(e.thread_id!) ?? []), e]);
  await pool([...byThread.entries()], 5, async ([threadId, emails]) => {
    let msgs;
    try { msgs = await getThreadMessages(threadId); } catch { return; }
    const mine = (m: { from: string }) => extractAddresses(m.from).some((a) => isMe(a, me));
    for (const e of emails) {
      const dayStart = new Date(`${e.received_at!.slice(0, 10)}T00:00:00Z`).getTime();
      const firstMine = msgs.filter((m) => mine(m) && m.at >= dayStart).sort((a, b) => a.at - b.at)[0];
      const reply = firstMine && msgs.filter((m) => !mine(m) && m.at > firstMine.at).sort((a, b) => a.at - b.at)[0];
      if (reply) {
        await markEmailReplied(e.id, new Date(reply.at).toISOString().slice(0, 10));
        result.replies++;
      }
    }
  });

  return result;
}

/** One line describing what a Gmail sync did. */
export function syncSummary(r: SyncResult): string {
  const parts = [`${r.added} new email${r.added === 1 ? "" : "s"}`];
  if (r.sentLinked) parts.push(`${r.sentLinked} sent email${r.sentLinked === 1 ? "" : "s"} linked to applications`);
  if (r.suggested) parts.push(`${r.suggested} to confirm on the tracker`);
  if (r.replies) parts.push(`${r.replies} recruiter repl${r.replies === 1 ? "y" : "ies"}`);
  return `Synced Gmail: ${parts.join(", ")}.`;
}
