import type { Strategy } from "../../ai/strategy";

export function StrategyCard({ strategy, loading, onGenerate }: { strategy: Strategy | null; loading: boolean; onGenerate: () => void }) {
  return (
      <div className="card">
        <div className="card-head">
          <div><h2>This week's strategy</h2></div>
          <button type="button" className="btn small" onClick={onGenerate} disabled={loading}>
            {loading ? "Thinking…" : strategy ? "Refresh" : "Generate"}
          </button>
        </div>
        {strategy ? (
          <>
            {strategy.headline && <p className="strategy-head">{strategy.headline}</p>}
            <ul className="prep-list">
              {strategy.recommendations.map((r, i) => <li key={i}>{r}</li>)}
            </ul>
            <span className={`badge ${strategy.source === "openai" ? "" : "offline"}`}>
              {strategy.source === "openai" ? "AI-generated" : "Offline strategy"}
            </span>
          </>
        ) : (
          <div className="empty" style={{ textAlign: "left", padding: "16px 0", border: "none", background: "none" }}>
            <b>No plan yet this week</b>
            <p style={{ marginInline: 0 }}>Reads your funnel and tells you the one thing to change — more volume, better targeting, or a résumé swap.</p>
            <button type="button" className="btn small primary" onClick={onGenerate} disabled={loading}>
              {loading ? "Thinking…" : "Generate plan"}
            </button>
          </div>
        )}
      </div>
  );
}
