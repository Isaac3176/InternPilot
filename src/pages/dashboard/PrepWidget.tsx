import { useEffect, useState } from "react";
import { listCodingProblems } from "../../db/codingProblems";
import { listOAAttempts } from "../../db/oaAttempts";
import { buildOverview } from "../../prep/engine";
import { reportError } from "../../lib/report";

export function PrepWidget({ onOpen }: { onOpen: () => void }) {
  const [ov, setOv] = useState<ReturnType<typeof buildOverview> | null>(null);
  useEffect(() => {
    Promise.all([listCodingProblems(), listOAAttempts()])
      .then(([p, o]) => setOv(buildOverview(p, o)))
      .catch((e) => reportError("dashboard: prep widget", e));
  }, []);
  if (!ov || ov.totalAttempts === 0) return null;
  return (
    <div className="card prep-widget">
      <div className="card-head">
        <div><h2>Prep <span className="prep-w-pct">{ov.overall}%</span></h2>
          <p className="sub">{ov.today.length} problems · ~{ov.todayMinutes} min today</p></div>
        <button type="button" className="btn small primary" onClick={onOpen}>Start today's prep</button>
      </div>
      {ov.needsWork.length > 0 && (
        <div className="prep-w-weak">
          <span className="eyebrow">Weakest</span>
          {ov.needsWork.slice(0, 3).map((p) => (
            <span className="prep-w-row" key={p.pattern}>
              <span className="prep-w-name">{p.pattern}</span>
              <span className="prep-w-track"><span className="prep-w-fill" style={{ width: `${p.readiness}%` }} /></span>
              <span className="prep-w-n mono">{p.readiness}%</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
