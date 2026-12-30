import { useState } from "react";
import { DEFAULT_MODEL, getApiKey, getModel, setApiKey, setModel } from "../../ai/settings";
import { getLogoToken, setLogoToken } from "../../listings/logo";

/** The OpenAI and Company logos cards share one save handler and one "Saved" flag. */
export function ApiKeySections() {
  const [apiKey, setApiKeyState] = useState(getApiKey());
  const [logoToken, setLogoTokenState] = useState(getLogoToken());
  const [model, setModelState] = useState(getModel());
  const [saved, setSaved] = useState(false);

  function save() {
    setApiKey(apiKey.trim());
    setModel(model.trim() || DEFAULT_MODEL);
    setLogoToken(logoToken.trim());
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  }

  return (
    <>
      <div className="card">
        <h2>OpenAI</h2>
        <div className="field">
          <label htmlFor="s-key">API key</label>
          <input
            id="s-key"
            type="password"
            value={apiKey}
            onChange={(e) => setApiKeyState(e.target.value)}
            placeholder="sk-..."
          />
          <p className="hint">
            Stored locally on this device only. Used for resume matching, prep plans, and the AI chat. Leave blank
            to use the offline estimate.
          </p>
        </div>
        <div className="field">
          <label htmlFor="s-model">Model</label>
          <input id="s-model" value={model} onChange={(e) => setModelState(e.target.value)} placeholder={DEFAULT_MODEL} />
        </div>
        <button type="button" onClick={save}>{saved ? "Saved ✓" : "Save settings"}</button>
      </div>

      <div className="card">
        <h2>Company logos</h2>
        <div className="field">
          <label htmlFor="s-logo">Logo.dev token <span className="hint" style={{ fontWeight: 400 }}>(optional, recommended)</span></label>
          <input
            id="s-logo"
            value={logoToken}
            onChange={(e) => setLogoTokenState(e.target.value)}
            placeholder="pk_..."
          />
          <p className="hint">
            For professional, high-coverage logos across the feed. Grab a free publishable token at{" "}
            <b>logo.dev</b> (it's client-safe). Without it, logos come from free sources (unavatar + DuckDuckGo)
            and fall back to a colored monogram — decent, but spottier. Saved locally on this device.
          </p>
        </div>
        <button type="button" onClick={save}>{saved ? "Saved ✓" : "Save settings"}</button>
      </div>
    </>
  );
}
