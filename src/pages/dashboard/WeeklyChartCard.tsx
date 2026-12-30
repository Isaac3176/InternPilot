import type { WeekBucket } from "../../db/metrics";
import { WEEKLY_GOAL } from "./format";

export function WeeklyChartCard({ weekly }: { weekly: WeekBucket[] }) {
  const maxWeek = Math.max(1, ...weekly.map((w) => w.count), WEEKLY_GOAL);
  return (
      <div className="card">
        <div className="card-head">
          <div><h2>Applications per week</h2><p className="sub">Last 8 weeks against your goal of {WEEKLY_GOAL} a week.</p></div>
        </div>
        {weekly.length === 0 ? (
          <p className="hint">No application dates recorded yet.</p>
        ) : (
          <div className="chart">
            <div className="goal" style={{ bottom: (WEEKLY_GOAL / maxWeek) * 118 + 28 }}><span>Goal {WEEKLY_GOAL}</span></div>
            {weekly.map((w, i) => (
              <div className={`col${i === weekly.length - 1 ? " now" : ""}`} key={i}>
                <span className={`v${w.count === 0 ? " zero" : ""}`}>{w.count}</span>
                <div className={`b${w.count === 0 ? " empty" : ""}`} style={{ height: Math.max(3, (w.count / maxWeek) * 118) }} />
                <span className="l">{w.label}</span>
              </div>
            ))}
          </div>
        )}
      </div>
  );
}
