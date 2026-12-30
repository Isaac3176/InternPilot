import { memo, useState } from "react";

/** Notes textarea with its own local state — typing never touches the parent
 * (which also holds the 200-item job list), only the blur-time save does.
 * Remounted (via `key`) when the selected listing changes, which resets the
 * draft to that listing's saved notes. */
export const NotesPanel = memo(function NotesPanel({ initialValue, onSave }: { initialValue: string; onSave: (text: string) => Promise<void> }) {
  const [value, setValue] = useState(initialValue);
  const [saving, setSaving] = useState(false);
  async function commit() {
    if (value === initialValue || saving) return;
    setSaving(true);
    try { await onSave(value); } finally { setSaving(false); }
  }
  return (
    <div className="panel">
      <div className="panel-head"><span className="lbl">Notes</span>{saving && <span className="muted-note">Saving…</span>}</div>
      <textarea
        className="notes-inline"
        aria-label="Notes on this posting"
        placeholder="Recruiter name, deadline, anything you don't want to forget…"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={commit}
      />
    </div>
  );
});
