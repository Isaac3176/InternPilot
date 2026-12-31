import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// WCAG 2.1 AA checks with axe on the main pages, in both color schemes.
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
const DESKTOP_PAGES = ["/dashboard", "/internships", "/applications", "/report", "/settings", "/toolkit"];
const PHONE_TABS = ["Home", "Jobs", "Tracker", "Toolkit", "Coach"];

function describeViolations(violations) {
  return violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
}

async function expectNoViolations(page, label) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(1_000); // let late rows (demo data, lists) render before scanning
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(describeViolations(violations), label).toEqual([]);
}

async function enterDemo(page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Try demo workspace" }).click();
}

for (const colorScheme of ["light", "dark"]) {
  test.describe(`${colorScheme} theme`, () => {
    test.use({ colorScheme });

    test("desktop pages meet WCAG AA", async ({ page }) => {
      test.setTimeout(90_000); // seven full-page scans
      await page.goto("/");
      await expectNoViolations(page, "sign-in");
      await page.getByRole("button", { name: "Try demo workspace" }).click();
      for (const path of DESKTOP_PAGES) {
        await page.evaluate((p) => { history.pushState({}, "", p); dispatchEvent(new PopStateEvent("popstate")); }, path);
        await expect(page.locator("main h1").first()).toBeVisible({ timeout: 20_000 });
        await expectNoViolations(page, path);
      }
    });

    test.describe("phone", () => {
      test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

      test("phone tabs meet WCAG AA", async ({ page }) => {
        await enterDemo(page);
        for (const tab of PHONE_TABS) {
          await page.locator("nav.tabbar button", { hasText: tab }).click();
          await expect(page.locator(".m-shell .apphead h2").first()).toBeVisible();
          await expectNoViolations(page, `phone ${tab}`);
        }
      });
    });
  });
}
