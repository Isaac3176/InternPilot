import { useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { cloudTestConnection } from "../../cloud/auth";
import { isTauri } from "../../lib/env";
import { AUTH_CAPTCHA_ENABLED, GMAIL_SYNC_ENABLED } from "../../lib/features";
import { HealthBadge, type HealthCheckItem } from "./HealthBadge";

async function pageReachable(path: string): Promise<boolean> {
  try {
    const res = await fetch(path, { cache: "no-store" });
    return res.ok;
  } catch {
    return false;
  }
}

export function ProductionHealthSection({ cloud }: { cloud: Session | null }) {
  const [healthChecks, setHealthChecks] = useState<HealthCheckItem[]>([]);
  const [healthBusy, setHealthBusy] = useState(false);

  async function runHealthCheck() {
    setHealthBusy(true);
    try {
      const [privacyOk, termsOk, cloudOk] = await Promise.all([
        pageReachable("/privacy.html"),
        pageReachable("/terms.html"),
        cloud ? cloudTestConnection().then(() => true).catch(() => false) : Promise.resolve(false),
      ]);
      const isHosted = typeof window !== "undefined" && window.location.protocol === "https:";
      const isLocal = typeof window !== "undefined" && /^localhost$|^127\./.test(window.location.hostname);
      setHealthChecks([
        {
          label: "Cloud auth",
          state: cloudOk ? "ok" : cloud ? "fail" : "warn",
          detail: cloudOk
            ? "Signed-in Supabase session can read the RLS-scoped schema."
            : cloud
              ? "Signed in, but the schema/RLS connection test failed."
              : "Sign in with a cloud account to verify schema and RLS from this device.",
        },
        {
          label: "CAPTCHA",
          state: AUTH_CAPTCHA_ENABLED ? "ok" : "warn",
          detail: AUTH_CAPTCHA_ENABLED
            ? "Turnstile site key is present, so auth challenges can render."
            : "Turnstile is not configured in this build. Keep Supabase CAPTCHA off until it is.",
        },
        {
          label: "Legal pages",
          state: privacyOk && termsOk ? "ok" : "fail",
          detail: privacyOk && termsOk
            ? "Privacy Policy and Terms pages are reachable."
            : "One or both public legal pages failed to load.",
        },
        {
          label: "Secure origin",
          state: isHosted || isLocal ? "ok" : "warn",
          detail: isHosted
            ? "Running on HTTPS, which is required for a trustworthy public web app."
            : isLocal
              ? "Running locally. Production should be HTTPS."
              : "This origin is not HTTPS. Deploy behind TLS before public release.",
        },
        {
          label: "Gmail web surface",
          state: GMAIL_SYNC_ENABLED && !isTauri() && import.meta.env.PROD ? "warn" : "ok",
          detail: GMAIL_SYNC_ENABLED && !isTauri() && import.meta.env.PROD
            ? "Gmail sync is enabled on web production. Confirm OAuth verification before release."
            : "Gmail sync is limited to approved runtimes for this build.",
        },
      ]);
    } finally {
      setHealthBusy(false);
    }
  }

  return (
    <div className="card prod-health">
      <div className="prod-health-head">
        <div>
          <h2>Production health</h2>
          <p className="hint mb-0">
            Run this before release or after deployment changes to catch auth, security, and public-page wiring issues.
          </p>
        </div>
        <button type="button" className="secondary" onClick={runHealthCheck} disabled={healthBusy}>
          {healthBusy ? "Checking..." : "Run check"}
        </button>
      </div>
      {healthChecks.length === 0 ? (
        <p className="muted-note">No check has run in this session.</p>
      ) : (
        <div className="prod-health-list">
          {healthChecks.map((item) => (
            <div className="prod-health-row" key={item.label}>
              <div>
                <b>{item.label}</b>
                <span>{item.detail}</span>
              </div>
              <HealthBadge state={item.state} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
