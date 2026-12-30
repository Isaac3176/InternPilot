import CompanyLogo from "../../components/CompanyLogo";
import { TRACK_LABEL, trackFor, type TargetCompany } from "../../ranking/companies";
import type { RankedListing } from "../../listings/types";
import { IC_ARROW_UR, IC_X } from "./icons";

export interface TargetOpening { l: RankedListing; tc: TargetCompany }

interface TargetOpeningsProps {
  openings: TargetOpening[];
  resumeNameForCompany: (company: string) => string | null;
  onApply: (l: RankedListing) => void;
  onDismiss: () => void;
}

export function TargetOpenings({ openings, resumeNameForCompany, onApply, onDismiss }: TargetOpeningsProps) {
  return (
    <div className="target-openings">
      <div className="to-head">
        <b>🎯 Your targets just opened</b>
        <span>{openings.length} watchlist {openings.length === 1 ? "company" : "companies"} posted a new role — apply fast</span>
        <button type="button" className="to-x" onClick={() => onDismiss()} aria-label="Dismiss">{IC_X}</button>
      </div>
      <div className="to-list">
        {openings.map(({ l, tc }) => (
          <button type="button" className={`to-item ${tc.priority}`} key={l.id} title={`Apply to ${l.company} — opens the posting & starts your tailored apply flow`} onClick={() => onApply(l)}>
            <CompanyLogo company={l.company} />
            <span className="to-tx">
              <b>{l.company}</b>
              <span>{l.title}</span>
            </span>
            <span className="to-track" title={`Lead with your ${TRACK_LABEL[trackFor(l.company)]} résumé`}>Use {resumeNameForCompany(l.company) ?? TRACK_LABEL[trackFor(l.company)]}</span>
            <span className="to-go" aria-hidden>{IC_ARROW_UR}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
