import { useNavigate } from "react-router-dom";

export function TargetSummary({ chips }: { chips: string[] }) {
  const navigate = useNavigate();
  return (
    <div className="target-summary">
      <div>
        <span className="eyebrow">Tailored from your profile</span>
        <p>
          Showing roles that match your target role family, season, job type, eligibility, and work preferences.
        </p>
      </div>
      <div className="target-summary-chips">
        {chips.slice(0, 8).map((chip) => <span key={chip}>{chip}</span>)}
        {chips.length > 8 && <span>+{chips.length - 8}</span>}
      </div>
      <button type="button" className="secondary small" onClick={() => navigate("/profile")}>Edit profile</button>
    </div>
  );
}
