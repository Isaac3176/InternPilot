import { useEffect, useState } from "react";
import { listApplications } from "../../db/applications";
import { computeCheckIn, type CheckIn } from "../../diagnostics/weeklyCheckIn";
import { reportError } from "../../lib/report";

/** The last seven days in a few lines, linking to the full Progress report. */
export function WeeklyCheckInCard({ onOpen }: { onOpen: () => void }) {
  const [checkIn, setCheckIn] = useState<CheckIn | null>(null);
  useEffect(() => {
    listApplications().then((apps) => setCheckIn(computeCheckIn(apps))).catch((e) => reportError("dashboard: weekly check-in", e));
  }, []);
  if (!checkIn) return null;
  return (
    <div className="card dash-insight accent">
      <div className="card-head">
        <div><span className="eyebrow">Weekly check-in</span><h2>{checkIn.sent} sent this week · {checkIn.waiting} waiting overall</h2></div>
        <button type="button" className="btn small" onClick={onOpen}>Full report</button>
      </div>
      <ul className="dash-insight-list">{checkIn.lines.slice(0, -1).map((t, i) => <li key={i}>{t}</li>)}</ul>
    </div>
  );
}
