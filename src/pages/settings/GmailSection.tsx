import { useState } from "react";
import { getClientId, getClientSecret, getTokens, isConnected, setClientId, setClientSecret } from "../../gmail/config";
import { isTauri } from "../../lib/env";
import { GMAIL_SYNC_ENABLED } from "../../lib/features";

export function GmailSection() {
  const [clientId, setClientIdState] = useState(getClientId());
  const [clientSecret, setClientSecretState] = useState(getClientSecret());
  const [connected, setConnected] = useState(isConnected());
  const [connecting, setConnecting] = useState(false);
  const [gmailError, setGmailError] = useState("");

  async function connect() {
    if (!GMAIL_SYNC_ENABLED) {
      setGmailError("Gmail sync is disabled in this production build.");
      return;
    }
    setClientId(clientId.trim());
    setClientSecret(clientSecret.trim());
    setConnecting(true);
    setGmailError("");
    try {
      if (!isTauri()) throw new Error("Gmail sync is only available in the desktop app.");
      const { connectGmail } = await import("../../gmail/oauth");
      await connectGmail();
      setConnected(true);
    } catch (e) {
      setGmailError(e instanceof Error ? e.message : String(e));
    } finally {
      setConnecting(false);
    }
  }

  function disconnect() {
    if (!GMAIL_SYNC_ENABLED) return;
    if (!isTauri()) {
      setConnected(false);
      return;
    }
    import("../../gmail/oauth")
      .then(({ disconnectGmail }) => disconnectGmail())
      .finally(() => setConnected(false));
  }

  return (
    <div className="card">
      <h2>Gmail</h2>
      {!GMAIL_SYNC_ENABLED ? (
        <p className="hint mb-0">
          Gmail sync is disabled in this production build while Google OAuth verification is pending.
          You can still paste job emails into the inbox manually.
        </p>
      ) : connected ? (
        <>
          <p className="hint mb-md">
            Connected{getTokens()?.email ? ` as ${getTokens()?.email}` : ""}. InternPilot reads job-related
            messages and your sent mail (read-only scope), keeps only emails that match a tracked application,
            and never modifies your inbox.
          </p>
          <button type="button" className="danger" onClick={disconnect}>Disconnect Gmail</button>
        </>
      ) : (
        <>
          <div className="field">
            <label htmlFor="g-id">Client ID</label>
            <input id="g-id" value={clientId} onChange={(e) => setClientIdState(e.target.value)} placeholder="...apps.googleusercontent.com" />
          </div>
          <div className="field">
            <label htmlFor="g-secret">Client secret</label>
            <input id="g-secret" type="password" value={clientSecret} onChange={(e) => setClientSecretState(e.target.value)} placeholder="From the same OAuth desktop credential" />
            <p className="hint">
              Read-only Gmail access via OAuth (loopback + PKCE). Tokens are stored locally. In "Testing" status
              Google expires access every ~7 days, so you may need to reconnect.
            </p>
          </div>
          <button type="button" onClick={connect} disabled={connecting}>
            {connecting ? "Waiting for Google…" : "Connect Gmail"}
          </button>
          {gmailError && <p className="hint text-red">{gmailError}</p>}
        </>
      )}
    </div>
  );
}
