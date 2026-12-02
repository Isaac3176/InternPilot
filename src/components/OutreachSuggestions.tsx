import { useState } from "react";
import { confirmEmailSuggestion, dismissEmailSuggestion, linkEmailApplication } from "../db/emails";
import type { ApplicationRow, EmailRow } from "../db/types";
import { userErrorMessage } from "../lib/errors";

/**
 * "Confirm these links": emails Gmail sync thinks belong to an application but
 * wasn't sure enough to link on its own. One click accepts, picks another
 * application, or says it's not about any of them.
 */
export default function OutreachSuggestions({ emails, apps, onChanged }: {
  emails: EmailRow[];
  apps: ApplicationRow[];
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(true);
  const byId = new Map(apps.map((a) => [a.id, a]));
  const label = (a: ApplicationRow) => `${a.company_name ?? "—"} · ${a.role_title}`;
  const sorted = [...apps].sort((a, b) => label(a).localeCompare(label(b)));
  if (emails.length === 0) return null;

  async function act(id: number, fn: () => Promise<void>) {
    setBusy(id); setError("");
    try { await fn(); onChanged(); }
    catch (e) { setError(userErrorMessage(e, "Couldn't update that email.")); }
    finally { setBusy(null); }
  }

  return (
    <section className="outreach-suggest" aria-label="Emails to link">
      <button type="button" className="os-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <b>{emails.length} email{emails.length === 1 ? "" : "s"} might belong to an application</b>
        <span>{open ? "Hide" : "Review"}</span>
      </button>
      {error && <p className="error">{error}</p>}
      {open && (
        <ul>
          {emails.map((e) => {
            const guess = e.suggested_application_id != null ? byId.get(e.suggested_application_id) : undefined;
            const who = e.direction === "sent" ? `To ${e.recipient ?? "—"}` : `From ${e.sender ?? "—"}`;
            return (
              <li key={e.id} data-testid="outreach-suggestion">
                <div className="os-mail">
                  <span className="os-subj">{e.subject || "(no subject)"}</span>
                  <span className="os-meta">{who}{e.received_at ? ` · ${e.received_at.slice(0, 10)}` : ""}</span>
                </div>
                <div className="os-acts">
                  {guess && (
                    <button type="button" disabled={busy === e.id} title={e.match_reason ?? undefined}
                      onClick={() => act(e.id, () => confirmEmailSuggestion(e.id, guess.id))}>
                      Link to {label(guess)}
                    </button>
                  )}
                  <select aria-label="Link to a different application" disabled={busy === e.id} value=""
                    onChange={(ev) => { const id = Number(ev.target.value); if (id) act(e.id, () => linkEmailApplication(e.id, id)); }}>
                    <option value="">{guess ? "Another application…" : "Pick an application…"}</option>
                    {sorted.map((a) => <option key={a.id} value={a.id}>{label(a)}</option>)}
                  </select>
                  <button type="button" className="secondary" disabled={busy === e.id}
                    onClick={() => act(e.id, () => dismissEmailSuggestion(e.id))}>
                    Not related
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
