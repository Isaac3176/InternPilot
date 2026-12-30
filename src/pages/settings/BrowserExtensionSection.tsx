import { BRIDGE_PORT, getBridgeToken } from "../../bridge/shared";

export function BrowserExtensionSection() {
  return (
    <div className="card">
      <h2>Browser extension</h2>
      <p className="hint mb-md">
        The InternPilot extension autofills applications from your profile and records them here.
        It talks to the app over a local bridge, so <strong>keep the app running</strong> while you apply.
      </p>
      <div className="field">
        <label htmlFor="bridge-addr">Bridge address</label>
        <input id="bridge-addr" aria-label="Bridge address" readOnly value={`http://127.0.0.1:${BRIDGE_PORT}`} />
      </div>
      <div className="field">
        <label htmlFor="bridge-token">Connection token (paste into the extension)</label>
        <input id="bridge-token" aria-label="Connection token" readOnly value={getBridgeToken()} onFocus={(e) => e.target.select()} />
        <p className="hint">Keep this private — anything with this token can read your profile from the local bridge.</p>
      </div>
      <button type="button" className="secondary" onClick={() => navigator.clipboard.writeText(getBridgeToken()).catch(() => {})}>Copy token</button>
    </div>
  );
}
