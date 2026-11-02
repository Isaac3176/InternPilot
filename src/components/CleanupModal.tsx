import { useMemo, useState } from "react";
import { deleteApplication } from "../db/applications";
import { reportError } from "../lib/report";
import { userErrorMessage } from "../lib/errors";
import { STATUS_LABELS } from "../db/types";
import type { CleanupCandidate } from "../apply/cleanup";

interface Props {
  candidates: CleanupCandidate[];
  onClose: () => void;
  /** Called after removal with how many rows were deleted (even on a partial failure). */
  onDone: (removed: number) => void;
}

/**
 * Review-then-remove for the tracker clean-up. Safe duplicates start ticked so
 * one click does the obvious thing; anything that might be a real application
 * starts unticked.
 */
export default function CleanupModal({ candidates, onClose, onDone }: Props) {
  const [selected, setSelected] = useState(() => new Set(candidates.filter((c) => c.preselect).map((c) => c.app.id)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const dupes = useMemo(() => candidates.filter((c) => c.kind === "duplicate"), [candidates]);
  const junk = useMemo(() => candidates.filter((c) => c.kind === "junk"), [candidates]);

  const toggle = (id: number) => setSelected((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const setGroup = (group: CleanupCandidate[], on: boolean) => setSelected((prev) => {
    const next = new Set(prev);
    for (const c of group) { if (on) next.add(c.app.id); else next.delete(c.app.id); }
    return next;
  });

  async function remove() {
    setBusy(true);
    setError("");
    let removed = 0;
    try {
      for (const id of selected) { await deleteApplication(id); removed++; }
      onDone(removed);
    } catch (e) {
      reportError("tracker clean-up: delete", e);
      setError(`${userErrorMessage(e, "Couldn't remove every row.")} ${removed} removed before the error.`);
      if (removed) onDone(removed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={busy ? undefined : onClose}>
      <div className="modal cleanup-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Clean up tracker">
        <h2>Clean up tracker</h2>
        {candidates.length === 0 ? (
          <p className="hint">Nothing to clean up — no duplicates or junk entries found.</p>
        ) : (
          <>
            <p className="cleanup-intro">
              Duplicates and junk entries inflate your counts. Ticked rows will be permanently removed; review anything unticked before adding it.
            </p>
            <Group title="Duplicates" hint="Another copy of the same application stays in your tracker." items={dupes} selected={selected} onToggle={toggle} onAll={setGroup} />
            <Group title="Doesn't look like a real company" hint="Usually a careers portal or page title saved by mistake — but the application behind it may be real." items={junk} selected={selected} onToggle={toggle} onAll={setGroup} />
          </>
        )}
        {error && <p className="cleanup-error" role="alert">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="secondary" onClick={onClose} disabled={busy}>{candidates.length ? "Cancel" : "Close"}</button>
          {candidates.length > 0 && (
            <button type="button" className="danger" onClick={remove} disabled={busy || selected.size === 0}>
              {busy ? "Removing…" : `Remove ${selected.size} ${selected.size === 1 ? "entry" : "entries"}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Group({ title, hint, items, selected, onToggle, onAll }: {
  title: string; hint: string; items: CleanupCandidate[]; selected: Set<number>;
  onToggle: (id: number) => void; onAll: (group: CleanupCandidate[], on: boolean) => void;
}) {
  if (items.length === 0) return null;
  const allOn = items.every((c) => selected.has(c.app.id));
  return (
    <section className="cleanup-group">
      <div className="cleanup-group-head">
        <div><b>{title} ({items.length})</b><span>{hint}</span></div>
        <button type="button" className="secondary small" onClick={() => onAll(items, !allOn)}>{allOn ? "Untick all" : "Tick all"}</button>
      </div>
      <ul className="cleanup-list">
        {items.map((c) => (
          <li key={c.app.id}>
            <label>
              <input type="checkbox" checked={selected.has(c.app.id)} onChange={() => onToggle(c.app.id)} />
              <span className="cleanup-row">
                <b>{c.app.company_name ?? "—"}</b> · {c.app.role_title}
                <span className="cleanup-meta">#{c.app.id} · {STATUS_LABELS[c.app.status]}{c.app.date_applied ? ` · applied ${c.app.date_applied.slice(0, 10)}` : ""}</span>
                <span className="cleanup-why">{c.reason}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}
