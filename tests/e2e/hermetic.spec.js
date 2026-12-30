import { expect, test } from "@playwright/test";

// playwright.config.js blocks outside hosts so a slow third-party server
// (Google Fonts, unavatar.io) can't stall page loads. This fails if that
// setting is lost.
test("tests run without internet access", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const started = performance.now();
    try {
      await fetch("https://fonts.googleapis.com/css2?family=Inter", { mode: "no-cors" });
      return { blocked: false, ms: performance.now() - started };
    } catch {
      return { blocked: true, ms: performance.now() - started };
    }
  });
  expect(result.blocked).toBe(true);
  expect(result.ms).toBeLessThan(2_000);
});
