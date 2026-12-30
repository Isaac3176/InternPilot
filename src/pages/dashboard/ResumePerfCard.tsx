import type { ResumeVersionPerf } from "../../db/metrics";
import { PerfRate } from "./parts";

export function ResumePerfCard({ perf, onOpenResumes }: { perf: ResumeVersionPerf[]; onOpenResumes: () => void }) {
  let bestId = -1;
  let bestScore = -1;
  for (const p of perf) {
    if (p.total > 0) {
      const s = (p.reachedInterview / p.total) * 100 + p.reachedOa / p.total;
      if (s > bestScore) { bestScore = s; bestId = p.id; }
    }
  }

  return (
      <div className="card">
        <div className="card-head">
          <div><h2>Résumé version performance</h2></div>
          {perf.length > 0 && <button type="button" className="btn small" onClick={() => onOpenResumes()}>Résumé center</button>}
        </div>
        {perf.length === 0 ? (
          <div className="empty">
            <b>Nothing to compare yet</b>
            <p>Assign a résumé version to each application and this table shows which one actually gets replies.</p>
            <button type="button" className="btn small" onClick={() => onOpenResumes()}>Add a version</button>
          </div>
        ) : (
          <table>
            <thead>
              <tr><th>Version</th><th>Apps</th><th>Assessment</th><th>Interview</th><th style={{ textAlign: "right" }}>Offers</th></tr>
            </thead>
            <tbody>
              {perf.map((p) => {
                const oaRate = p.total > 0 ? Math.round((p.reachedOa / p.total) * 100) : 0;
                const ivRate = p.total > 0 ? Math.round((p.reachedInterview / p.total) * 100) : 0;
                return (
                  <tr key={p.id}>
                    <td><b style={{ fontWeight: 600 }}>{p.name}</b>{p.id === bestId && <span className="best">Best</span>}</td>
                    <td className="num-cell">{p.total}</td>
                    <td><PerfRate rate={oaRate} colorVar="--s-oa" /></td>
                    <td><PerfRate rate={ivRate} colorVar="--s-interview" /></td>
                    <td className="num-cell" style={{ textAlign: "right" }}>{p.offers || <span className="muted">0</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
  );
}
