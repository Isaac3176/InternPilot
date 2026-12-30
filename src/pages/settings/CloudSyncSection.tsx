import { useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { cloudSignIn, cloudSignUp, cloudSignOut, cloudTestConnection } from "../../cloud/auth";
import { authErrorMessage } from "../../lib/errors";

export function CloudSyncSection({ cloud }: { cloud: Session | null }) {
  const [cEmail, setCEmail] = useState("");
  const [cPass, setCPass] = useState("");
  const [cMsg, setCMsg] = useState("");
  const [cBusy, setCBusy] = useState(false);

  async function cloudDo(fn: () => Promise<void>, ok: string) {
    setCBusy(true); setCMsg("");
    try { await fn(); setCMsg(ok); }
    catch (e) { setCMsg(authErrorMessage(e)); }
    finally { setCBusy(false); }
  }

  return (
    <div className="card">
      <h2>Cloud sync <span className="badge interested">beta</span></h2>
      <p className="hint mb-md">
        Supabase keeps your tracker, profile, resumes, emails, referrals, interviews, diagnostics, and prep logs available across signed-in devices.
        Some fast-apply preferences are still stored on this device.
      </p>
      {cloud ? (
        <>
          <p className="hint mb-md">Signed in as <strong>{cloud.user.email}</strong>.</p>
          <div className="actions">
            <button type="button" disabled={cBusy} onClick={() => cloudDo(cloudTestConnection, "Connection OK — schema + security are working ✓")}>Test connection</button>
            <button type="button" className="secondary" disabled={cBusy} onClick={() => cloudDo(cloudSignOut, "Signed out.")}>Sign out</button>
          </div>
        </>
      ) : (
        <>
          <div className="field-row">
            <div className="field"><label htmlFor="c-email">Email</label><input id="c-email" type="email" value={cEmail} onChange={(e) => setCEmail(e.target.value)} autoComplete="username" /></div>
            <div className="field"><label htmlFor="c-pass">Password</label><input id="c-pass" type="password" value={cPass} onChange={(e) => setCPass(e.target.value)} autoComplete="current-password" /></div>
          </div>
          <div className="actions">
            <button type="button" disabled={cBusy || !cEmail || !cPass} onClick={() => cloudDo(() => cloudSignIn(cEmail, cPass), "Signed in ✓")}>Sign in</button>
            <button type="button" className="secondary" disabled={cBusy || !cEmail || !cPass} onClick={() => cloudDo(async () => {
              const r = await cloudSignUp(cEmail, cPass);
              if (r === "check_email") return;
            }, "Check your email for next steps, then sign in.")}>Create account</button>
          </div>
        </>
      )}
      {cMsg && <p className="hint" style={{ marginTop: 10 }}>{cMsg}</p>}
    </div>
  );
}
