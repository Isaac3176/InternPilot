import { getDb } from "./index";
import { isTauri } from "../lib/env";
import { cloudMode, supabase, throwIfSupabaseError } from "../cloud/supabase";
import { fetchAllPages } from "../cloud/paginate";
import type { ApplicationRow, EmailCategory, EmailDirection, EmailLinkStatus, EmailRow } from "./types";
import { E2E_SMOKE, e2eNextId, e2eRead, e2eWrite } from "../lib/e2e";

export interface EmailInput {
  sender?: string | null;
  subject?: string | null;
  body?: string | null;
  received_at?: string | null;
  application_id?: number | null;
  gmail_id?: string | null;
  direction?: EmailDirection | null;
  thread_id?: string | null;
  recipient?: string | null;
  link_status?: EmailLinkStatus | null;
  suggested_application_id?: number | null;
  match_reason?: string | null;
}

/** Fields that can change after an email is stored. */
type EmailPatch = Partial<Pick<EmailRow,
  "classification" | "confidence" | "application_id" | "link_status" | "suggested_application_id" | "match_reason" | "replied_at">>;

// ── E2E smoke mode keeps emails in localStorage like the other tables ──────────
function e2eEmails(): EmailRow[] {
  return e2eRead<EmailRow[]>("emails", []);
}
function e2eJoin(rows: EmailRow[]): EmailRow[] {
  const apps = new Map(e2eRead<ApplicationRow[]>("applications", []).map((a) => [a.id, a]));
  return rows.map((e) => {
    const a = e.application_id != null ? apps.get(e.application_id) : undefined;
    return { ...e, company_name: a?.company_name ?? null, role_title: a?.role_title ?? null };
  }).sort((a, b) => (b.received_at ?? "").localeCompare(a.received_at ?? "") || b.id - a.id);
}

async function patchEmail(id: number, patch: EmailPatch): Promise<void> {
  if (E2E_SMOKE) {
    e2eWrite("emails", e2eEmails().map((e) => (e.id === id ? { ...e, ...patch } : e)));
    return;
  }
  if (cloudMode()) {
    const { error } = await supabase.from("emails").update(patch).eq("id", id);
    throwIfSupabaseError(error);
    return;
  }
  const keys = Object.keys(patch) as (keyof EmailPatch)[];
  if (!keys.length) return;
  const db = await getDb();
  await db.execute(
    `UPDATE emails SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`,
    [...keys.map((k) => patch[k] ?? null), id],
  );
}

export async function listEmails(): Promise<EmailRow[]> {
  if (E2E_SMOKE) return e2eJoin(e2eEmails());
  if (cloudMode()) {
    const { data, error } = await fetchAllPages((from, to) => supabase
      .from("emails")
      .select("*, applications!emails_application_id_fkey(role_title, companies(name))")
      .order("received_at", { ascending: false, nullsFirst: false })
      .order("id", { ascending: false })
      .range(from, to));
    throwIfSupabaseError(error);
    return (data ?? []).map((r) => {
      const row = r as Record<string, unknown>;
      const app = row.applications as { role_title?: string; companies?: { name?: string } | null } | null;
      delete row.applications;
      return { ...row, role_title: app?.role_title ?? null, company_name: app?.companies?.name ?? null } as EmailRow;
    });
  }
  if (!isTauri()) return []; // no local DB in a plain browser (and no cloud session)
  const db = await getDb();
  return db.select<EmailRow[]>(
    `SELECT e.*, c.name AS company_name, a.role_title
     FROM emails e
     LEFT JOIN applications a ON a.id = e.application_id
     LEFT JOIN companies c ON c.id = a.company_id
     ORDER BY (e.received_at IS NULL), e.received_at DESC, e.id DESC`,
  );
}

export async function createEmail(input: EmailInput): Promise<number | null> {
  // Empty strings are invalid for a Postgres timestamptz — coerce to null.
  const received = input.received_at && input.received_at.trim() ? input.received_at : null;
  const row = {
    sender: input.sender ?? null,
    subject: input.subject ?? null,
    body: input.body ?? null,
    received_at: received,
    application_id: input.application_id ?? null,
    gmail_id: input.gmail_id ?? null,
    direction: input.direction ?? null,
    thread_id: input.thread_id ?? null,
    recipient: input.recipient ?? null,
    link_status: input.link_status ?? null,
    suggested_application_id: input.suggested_application_id ?? null,
    match_reason: input.match_reason ?? null,
  };
  if (E2E_SMOKE) {
    const id = e2eNextId("email.nextId");
    e2eWrite("emails", [...e2eEmails(), {
      ...row, id, classification: null, confidence: null, replied_at: null,
      created_at: new Date().toISOString(), company_name: null, role_title: null,
    }]);
    return id;
  }
  if (cloudMode()) {
    const { data, error } = await supabase.from("emails").insert(row).select("id").single();
    throwIfSupabaseError(error);
    return (data?.id as number) ?? null;
  }
  const db = await getDb();
  const cols = Object.keys(row) as (keyof typeof row)[];
  const res = await db.execute(
    `INSERT INTO emails (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
    cols.map((c) => row[c]),
  );
  return res.lastInsertId ?? null;
}

/** Gmail message ids already stored, used to avoid re-importing on sync. */
export async function getExistingGmailIds(): Promise<string[]> {
  if (E2E_SMOKE) return e2eEmails().map((e) => e.gmail_id).filter((g): g is string => !!g);
  if (cloudMode()) {
    const { data, error } = await fetchAllPages((from, to) =>
      supabase.from("emails").select("gmail_id").not("gmail_id", "is", null).order("id").range(from, to));
    throwIfSupabaseError(error);
    return (data ?? []).map((r) => r.gmail_id as string).filter(Boolean);
  }
  if (!isTauri()) return [];
  const db = await getDb();
  const rows = await db.select<{ gmail_id: string }[]>(
    "SELECT gmail_id FROM emails WHERE gmail_id IS NOT NULL",
  );
  return rows.map((r) => r.gmail_id);
}

export async function setEmailClassification(
  id: number,
  classification: EmailCategory,
  confidence: number,
): Promise<void> {
  await patchEmail(id, { classification, confidence });
}

/** The user picked (or cleared) the application by hand. */
export async function linkEmailApplication(id: number, applicationId: number | null): Promise<void> {
  await patchEmail(id, {
    application_id: applicationId,
    link_status: applicationId == null ? "dismissed" : "manual",
    suggested_application_id: null,
  });
}

/** Accept the suggested link ("Yes, that's the one"). */
export async function confirmEmailSuggestion(id: number, applicationId: number): Promise<void> {
  await patchEmail(id, { application_id: applicationId, link_status: "confirmed", suggested_application_id: null });
}

/** Reject the suggested link — the email stays, unlinked, and isn't asked about again. */
export async function dismissEmailSuggestion(id: number): Promise<void> {
  await patchEmail(id, { link_status: "dismissed", suggested_application_id: null });
}

export async function markEmailReplied(id: number, repliedAt: string): Promise<void> {
  await patchEmail(id, { replied_at: repliedAt });
}

/** Total stored emails — cheap count for the sidebar "Replies" badge. */
export async function countEmails(): Promise<number> {
  if (E2E_SMOKE) return e2eEmails().length;
  if (cloudMode()) {
    const { count, error } = await supabase.from("emails").select("*", { count: "exact", head: true });
    throwIfSupabaseError(error);
    return count ?? 0;
  }
  if (!isTauri()) return 0;
  const db = await getDb();
  const rows = await db.select<{ n: number }[]>("SELECT COUNT(*) AS n FROM emails");
  return rows[0]?.n ?? 0;
}

export async function deleteEmail(id: number): Promise<void> {
  if (E2E_SMOKE) {
    e2eWrite("emails", e2eEmails().filter((e) => e.id !== id));
    return;
  }
  if (cloudMode()) {
    const { error } = await supabase.from("emails").delete().eq("id", id);
    throwIfSupabaseError(error);
    return;
  }
  const db = await getDb();
  await db.execute("DELETE FROM emails WHERE id = ?", [id]);
}
