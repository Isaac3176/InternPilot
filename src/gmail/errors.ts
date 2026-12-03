/**
 * Plain-English versions of the errors Google returns while connecting Gmail,
 * so "access_denied" says what to fix and where, instead of a bare code.
 */

/** The Google Cloud project number is the part of a client ID before the first dash. */
export function projectNumber(clientId: string): string | null {
  const m = clientId.trim().match(/^(\d+)-/);
  return m ? m[1] : null;
}

function projectHint(clientId: string): string {
  const n = projectNumber(clientId);
  return n
    ? `the Google Cloud project numbered ${n} (Dashboard → Project info shows the number)`
    : "the Google Cloud project that owns this client ID";
}

/** Error from the consent screen redirect (`?error=…`). */
export function explainConsentError(code: string, clientId: string): string {
  switch (code) {
    case "access_denied":
      return "Google blocked the connection. While InternPilot is unverified, only test users can connect Gmail — " +
        `add this Google account under OAuth consent screen → Audience → Test users in ${projectHint(clientId)}, ` +
        "then try again. If you already did, check it's the same project, or that you clicked Continue rather than Cancel.";
    case "admin_policy_enforced":
      return "Your Google Workspace administrator doesn't allow this app. Try a personal Gmail account.";
    case "org_internal":
      return `This client is limited to one Google Workspace organisation. Set the audience to External in ${projectHint(clientId)}.`;
    default:
      return `Google returned an error: ${code}`;
  }
}

/** Error body from the token endpoint (code exchange or refresh). */
export function explainTokenError(status: number, body: string, clientId: string, phase: "exchange" | "refresh"): string {
  let code = "";
  try { code = (JSON.parse(body) as { error?: string }).error ?? ""; } catch { /* not JSON */ }
  if (code === "invalid_grant") {
    return phase === "refresh"
      ? "Gmail access expired — reconnect Gmail in Settings. (While the app is in Google's Testing mode, access lasts about 7 days.)"
      : "Google rejected the sign-in code (it may have been used already or expired). Try Connect Gmail again.";
  }
  if (code === "invalid_client" || code === "unauthorized_client") {
    return `Google doesn't recognise this OAuth client. Check the Client ID and secret in Settings match a Desktop app credential in ${projectHint(clientId)}.`;
  }
  const verb = phase === "refresh" ? "Token refresh" : "Token exchange";
  return `${verb} failed (${status}): ${body.slice(0, 300)}`;
}
