import { useState } from "react";
import { fetchAllListings } from "../../listings/sources";
import { buildFeedDiagnostics, type FeedDiagnostics } from "../../listings/diagnostics";
import { getPrefs } from "../../ranking/prefs";
import { getProfile } from "../../db/profile";

export function FeedDiagnosticsSection() {
  const [feedDiagnostics, setFeedDiagnostics] = useState<FeedDiagnostics | null>(null);
  const [diagnosticsBusy, setDiagnosticsBusy] = useState(false);
  const [diagnosticsError, setDiagnosticsError] = useState("");

  async function runFeedDiagnostics() {
    setDiagnosticsBusy(true);
    setDiagnosticsError("");
    try {
      const [rawListings, profile] = await Promise.all([fetchAllListings(true), getProfile()]);
      setFeedDiagnostics(buildFeedDiagnostics(rawListings, profile, getPrefs()));
    } catch (e) {
      setDiagnosticsError(e instanceof Error ? e.message : String(e));
    } finally {
      setDiagnosticsBusy(false);
    }
  }

  return (
    <div className="card prod-health">
      <div className="prod-health-head">
        <div>
          <h2>Feed diagnostics</h2>
          <p className="hint mb-0">
            Shows how many raw postings survive each profile and ranking filter before Fast Apply sees them.
          </p>
        </div>
        <button type="button" className="secondary" onClick={runFeedDiagnostics} disabled={diagnosticsBusy}>
          {diagnosticsBusy ? "Running..." : "Run diagnostics"}
        </button>
      </div>
      {diagnosticsError && <p className="hint text-red">{diagnosticsError}</p>}
      {!feedDiagnostics ? (
        <p className="muted-note">No diagnostic has run in this session.</p>
      ) : (
        <>
          <div className="prod-health-list">
            <div className="prod-health-row">
              <div>
                <b>Raw postings</b>
                <span>Fetched from all enabled sources before user filters.</span>
              </div>
              <strong>{feedDiagnostics.raw}</strong>
            </div>
            {feedDiagnostics.steps.map((step) => (
              <div className="prod-health-row" key={step.key}>
                <div>
                  <b>{step.label}</b>
                  <span>{step.removed} removed at this step.</span>
                </div>
                <strong>{step.count}</strong>
              </div>
            ))}
          </div>
          <p className="hint mb-0" style={{ marginTop: 12 }}>
            Active target: {feedDiagnostics.filters.targetSeason};{" "}
            {feedDiagnostics.filters.roles.length ? feedDiagnostics.filters.roles.join(", ") : "any role"};{" "}
            {feedDiagnostics.filters.locations.length ? feedDiagnostics.filters.locations.join(", ") : "any location"}.
          </p>
        </>
      )}
    </div>
  );
}
