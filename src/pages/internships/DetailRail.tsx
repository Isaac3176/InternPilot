import { useNavigate } from "react-router-dom";
import ReadinessGauge from "../../components/ReadinessGauge";
import type { BestPath } from "../../networking/graph";
import { trackFor, TRACK_LABEL, PRIORITY_LABEL, type TargetCompany } from "../../ranking/companies";
import type { JdMatch } from "../../listings/match";
import type { RankedListing } from "../../listings/types";
import type { ContactRow } from "../../db/types";
import { NotesPanel } from "./NotesPanel";
import { TierPlaybook } from "./TierPlaybook";
import { initials, postedAgo } from "./format";

interface DetailRailProps {
  selected: RankedListing | null;
  selTarget: TargetCompany | null;
  resumeNameForCompany: (company: string) => string | null;
  gaugeValue: number;
  hasRealMatch: boolean;
  effMatch: JdMatch | null;
  matchedSkills: string[];
  bestPath: BestPath | null;
  selContacts: ContactRow[];
  /** Saved notes for the selected listing; the panel remounts per listing. */
  notes: string;
  onSaveNote: (text: string) => Promise<void>;
  onApply: (l: RankedListing) => void;
  onFindPeople: () => void;
}

export function DetailRail({
  selected, selTarget, resumeNameForCompany, gaugeValue, hasRealMatch, effMatch, matchedSkills,
  bestPath, selContacts, notes, onSaveNote, onApply, onFindPeople,
}: DetailRailProps) {
  const navigate = useNavigate();
  return (
    <aside className="rightrail">
      {selected && (
        <>
          {selTarget && (selTarget.priority === "instant" || selTarget.priority === "high") && (
            <div className="panel tierA">
              <div className="panel-head"><span className="lbl">Tier-A playbook</span><span className={`to-tier ${selTarget.priority}`}>{PRIORITY_LABEL[selTarget.priority]}</span></div>
              <p className="tierA-track">{resumeNameForCompany(selected.company)
                ? <>Lead with <b>{resumeNameForCompany(selected.company)}</b> ({TRACK_LABEL[trackFor(selected.company)]}) — auto-selected when you apply.</>
                : <>Lead with your <b>{TRACK_LABEL[trackFor(selected.company)]}</b> track — <button type="button" className="linklike" onClick={() => navigate("/toolkit")}>map it to a résumé</button>.</>}</p>
              <TierPlaybook company={selected.company} onFindPeople={onFindPeople} onApply={() => onApply(selected)} />
            </div>
          )}

          <div className="panel">
            <div className="panel-head"><span className="lbl">Readiness</span></div>
            <ReadinessGauge value={gaugeValue} estimate={!hasRealMatch} />
            <p className="gauge-note">
              {hasRealMatch && effMatch
                ? `${effMatch.matched.length} of ${effMatch.matched.length + effMatch.missing.length} listed skills found on your résumé`
                : "No listed requirements yet — estimated from the title and your target roles"}
            </p>
          </div>

          <NotesPanel key={selected.id} initialValue={notes} onSave={onSaveNote} />

          <div className="panel">
            <div className="panel-head">
              <span className="lbl">Skills</span>
              <button type="button" onClick={() => navigate("/resumes")}>Edit résumé</button>
            </div>
            {effMatch ? (
              <>
                <div className="sub-label">On your résumé ({effMatch.matched.length})</div>
                <div className="skills">
                  {effMatch.matched.length > 0
                    ? effMatch.matched.slice(0, 14).map((m) => <span className="skill" key={m}>✓ {m}</span>)
                    : <span className="muted-note">None of the listed skills matched yet.</span>}
                </div>
                {effMatch.missing.length > 0 && (
                  <>
                    <div className="sub-label">Missing ({effMatch.missing.length})</div>
                    <div className="skills">
                      {effMatch.missing.slice(0, 14).map((m) => <span className="skill miss" key={m}>− {m}</span>)}
                    </div>
                  </>
                )}
              </>
            ) : matchedSkills.length > 0 ? (
              <>
                <div className="sub-label">On your résumé ({matchedSkills.length})</div>
                <div className="skills">
                  {matchedSkills.map((m) => <span className="skill" key={m}>✓ {m}</span>)}
                </div>
              </>
            ) : (
              <p className="muted-note">Loading the job description to match your résumé skills…</p>
            )}
          </div>

          <div className="panel">
            <div className="panel-head">
              <span className="lbl">Contacts at {selected.company}</span>
              <button type="button" onClick={() => navigate("/networking")}>Manage</button>
            </div>
            {bestPath && (
              <div className="rail-bestpath">
                <span className="eyebrow">Best path</span>
                <div className="rbp"><b>{bestPath.path}</b><span className="rbp-score">{bestPath.scored.score}</span></div>
              </div>
            )}
            {selContacts.length > 0 ? selContacts.slice(0, 4).map((c) => (
              <div className="person" key={c.id}>
                <span className="av">{initials(c.name)}</span>
                <span className="who"><b>{c.name}</b><span>{c.title ?? "—"}</span></span>
                <button type="button" className="secondary small" onClick={() => navigate("/networking")}>Ask</button>
              </div>
            )) : (
              <p className="muted-note">No saved contacts here yet — let InternPilot find who's worth reaching out to.</p>
            )}
            <button type="button" className="find-people" onClick={onFindPeople}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="9" cy="8" r="3.2" /><path d="M3.5 19a5.5 5.5 0 0111 0" /><circle cx="18" cy="8.5" r="2.4" /><path d="M18 13a4 4 0 013.8 2.8" /></svg>
              Find people to contact
            </button>
          </div>

          {selected.datePosted && (
            <div className="panel deadline">
              <span className="lbl">Age of posting</span>
              <div className="big">{postedAgo(selected.datePosted).replace("Posted ", "").replace(" ago", "")}</div>
              <p>Older listings fill first — apply sooner rather than later.</p>
            </div>
          )}

          <div className="foot">InternPilot · Internship feed</div>
        </>
      )}
    </aside>
  );
}
