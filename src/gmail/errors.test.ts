import { describe, it, expect } from "vitest";
import { explainConsentError, explainTokenError, projectNumber } from "./errors";

const CLIENT = "694622706232-5rooa51gtupsaoi9ft19aseki8dcmb16.apps.googleusercontent.com";

describe("Gmail connection errors", () => {
  it("reads the project number from a client ID", () => {
    expect(projectNumber(CLIENT)).toBe("694622706232");
    expect(projectNumber("not-a-client")).toBeNull();
  });

  it("explains access_denied with the project to fix", () => {
    const msg = explainConsentError("access_denied", CLIENT);
    expect(msg).toMatch(/Test users/);
    expect(msg).toMatch(/694622706232/);
  });

  it("falls back to the raw code for unknown consent errors", () => {
    expect(explainConsentError("weird_thing", CLIENT)).toBe("Google returned an error: weird_thing");
  });

  it("tells you to reconnect when a refresh token expired", () => {
    expect(explainTokenError(400, '{"error":"invalid_grant"}', CLIENT, "refresh")).toMatch(/reconnect Gmail in Settings/);
    expect(explainTokenError(400, '{"error":"invalid_grant"}', CLIENT, "exchange")).toMatch(/Try Connect Gmail again/);
  });

  it("points at the credential for a bad client", () => {
    expect(explainTokenError(401, '{"error":"invalid_client"}', CLIENT, "exchange")).toMatch(/694622706232/);
  });

  it("keeps the raw details for anything else", () => {
    expect(explainTokenError(500, "oops", CLIENT, "refresh")).toBe("Token refresh failed (500): oops");
  });
});
