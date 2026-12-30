import { useState } from "react";
import { IC_BOLT } from "./icons";

const TIER_STEPS = [
  { id: "read", label: "Read the JD — pull its 4-6 strongest signals" },
  { id: "resume", label: "Pick the track résumé & reorder bullets (don't invent tech)" },
  { id: "autofill", label: "Autofill the form & review every field" },
  { id: "submit", label: "Submit — be an early, strong application" },
  { id: "outreach", label: "After: one recruiter or engineer (only if outreach fits)" },
  { id: "prep", label: "Start interview prep today — don't wait for the OA" },
];
export function TierPlaybook({ company, onFindPeople, onApply }: { company: string; onFindPeople: () => void; onApply: () => void }) {
  const key = `internpilot.tierA.${company.toLowerCase().replace(/[^a-z0-9]/g, "")}`;
  const [done, setDone] = useState<Record<string, boolean>>(() => { try { return JSON.parse(localStorage.getItem(key) ?? "{}"); } catch { return {}; } });
  const toggle = (id: string) => setDone((p) => { const n = { ...p, [id]: !p[id] }; try { localStorage.setItem(key, JSON.stringify(n)); } catch { /* ignore */ } return n; });
  return (
    <>
      <div className="tierA-steps">
        {TIER_STEPS.map((s) => (
          <label key={s.id} className={"tierA-step" + (done[s.id] ? " on" : "")}>
            <input type="checkbox" checked={!!done[s.id]} onChange={() => toggle(s.id)} /><span>{s.label}</span>
          </label>
        ))}
      </div>
      <div className="tierA-acts">
        <button type="button" className="secondary small" onClick={onFindPeople}>Find people</button>
        <button type="button" className="small" onClick={onApply}>{IC_BOLT} Apply</button>
      </div>
    </>
  );
}
