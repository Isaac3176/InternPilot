import { expect, test } from "@playwright/test";
import { onboardFreshUser } from "./helpers.js";

// The ~450 KB release-history dataset is fetched at runtime, only when a forecast is needed.
const isHistory = (url) => /release-history[^/]*\.json/.test(url);

test("release history downloads only when a forecast is needed", async ({ page }) => {
  const requests = [];
  // Count data downloads only. In dev, Vite also serves a tiny module that holds the file's URL.
  page.on("request", (r) => { if (isHistory(r.url()) && r.resourceType() === "fetch") requests.push(r.url()); });

  await onboardFreshUser(page, "radar-smoke@example.com");

  // No top-tier company on the watchlist: Home renders without downloading it.
  await page.evaluate(() => localStorage.setItem("internpilot.ranking.watchlist", JSON.stringify([
    { id: "w1", name: "Stripe", priority: "normal", preferredRoles: [], blockedRoles: [], preferredLocations: [] },
  ])));
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(requests).toEqual([]);

  // The Radar page needs it: one download, and forecasts still render.
  await page.goto("/radar");
  await expect(page.getByRole("heading", { name: "Release Radar" })).toBeVisible();
  await expect(page.getByText(/likely opening · typical/).first()).toBeVisible();
  expect(requests).toHaveLength(1);
  const res = await page.request.get(requests[0]);
  expect(res.ok()).toBe(true);
  expect((await res.json()).companies.stripe.name).toBe("Stripe");
});
