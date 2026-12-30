import { useState } from "react";
import {
  DEFAULT_AUTO_URL,
  DEFAULT_SIMPLIFY_URL,
  getAutoUrl,
  getSimplifyUrl,
  isAutoOn,
  isSimplifyOn,
  setAutoOn,
  setAutoUrl,
  setSimplifyOn,
  setSimplifyUrl,
} from "../../listings/config";
import { probeSources, clearListingsCache, type SourceProbe } from "../../listings/sources";
import { isLogosOn, setLogosOn } from "../../listings/logo";

function sourceStatus(p: SourceProbe | undefined): string {
  if (!p) return "";
  if (p.error) return `Error: ${p.error}`;
  return `${p.count} listing${p.count === 1 ? "" : "s"}`;
}

export function SourcesSection() {
  const [simplifyOn, setSimplifyOnState] = useState(isSimplifyOn());
  const [simplifyUrl, setSimplifyUrlState] = useState(getSimplifyUrl());
  const [autoOn, setAutoOnState] = useState(isAutoOn());
  const [autoUrl, setAutoUrlState] = useState(getAutoUrl());
  const [logosOn, setLogosOnState] = useState(isLogosOn());
  const [probe, setProbe] = useState<{ simplify: SourceProbe; auto: SourceProbe } | null>(null);
  const [probing, setProbing] = useState(false);

  async function saveAndTestSources() {
    setSimplifyOn(simplifyOn);
    setAutoOn(autoOn);
    setSimplifyUrl(simplifyUrl.trim());
    setAutoUrl(autoUrl.trim());
    clearListingsCache(); // sources changed — drop the cached feed
    setProbing(true);
    try {
      setProbe(await probeSources());
    } catch (e) {
      console.error(e);
    } finally {
      setProbing(false);
    }
  }

  function resetSources() {
    setSimplifyUrl("");
    setAutoUrl("");
    setSimplifyUrlState(DEFAULT_SIMPLIFY_URL);
    setAutoUrlState(DEFAULT_AUTO_URL);
    setSimplifyOnState(true);
    setAutoOnState(true);
    setSimplifyOn(true);
    setAutoOn(true);
    clearListingsCache();
    setProbe(null);
  }

  return (
    <div className="card">
      <h2>Internship sources</h2>
      <p className="hint mb-md">
        The internship feed merges these sources and de-duplicates across them. Toggle or edit a URL,
        then Save &amp; test. Changes apply on the next Refresh in Internships.
      </p>

      <div className="field">
        <label className="check-row">
          <input type="checkbox" checked={simplifyOn} onChange={(e) => setSimplifyOnState(e.target.checked)} />
          <span>SimplifyJobs (curated)</span>
        </label>
        <input aria-label="SimplifyJobs URL" value={simplifyUrl} onChange={(e) => setSimplifyUrlState(e.target.value)} placeholder={DEFAULT_SIMPLIFY_URL} />
        {probe && <p className="hint">{sourceStatus(probe.simplify)}</p>}
      </div>

      <div className="field">
        <label className="check-row">
          <input type="checkbox" checked={autoOn} onChange={(e) => setAutoOnState(e.target.checked)} />
          <span>Automated ATS engine (skills, salary, sponsorship)</span>
        </label>
        <input aria-label="Automated engine URL" value={autoUrl} onChange={(e) => setAutoUrlState(e.target.value)} placeholder={DEFAULT_AUTO_URL} />
        {probe && <p className="hint">{sourceStatus(probe.auto)}</p>}
      </div>

      <div className="field">
        <label className="check-row">
          <input
            type="checkbox"
            checked={logosOn}
            onChange={(e) => { setLogosOnState(e.target.checked); setLogosOn(e.target.checked); }}
          />
          <span>Show company logos</span>
        </label>
        <p className="hint">
          Loads each company's icon from DuckDuckGo / Google (domain guessed from the name). Turning this off
          keeps everything local — listings show a colored monogram instead, with no third-party image requests.
        </p>
      </div>

      <div className="actions">
        <button type="button" onClick={saveAndTestSources} disabled={probing}>{probing ? "Testing…" : "Save & test"}</button>
        <button type="button" className="secondary" onClick={resetSources}>Reset to defaults</button>
      </div>
    </div>
  );
}
