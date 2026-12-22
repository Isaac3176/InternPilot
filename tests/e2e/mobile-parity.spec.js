import { expect, test } from "@playwright/test";
import { onboardFreshUser } from "./helpers.js";

// Features from the desktop layout that the phone layout shows too.
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const DAY = 86_400_000;
const iso = (daysAgo) => new Date(Date.now() - daysAgo * DAY).toISOString();

function app(id, company, role, appliedDaysAgo, status = "applied") {
  const at = iso(appliedDaysAgo);
  return {
    id, company_id: id, company_name: company, resume_version_name: null, role_title: role, job_link: null,
    location: "Remote", status, date_saved: at, date_applied: at.slice(0, 10), resume_version_id: null,
    job_description: null, notes: null, referral: null, created_at: at, discovered_at: at, applied_at: at,
    posting_posted_at: null, match_score: null, eligibility: null, source: null, company_priority: null,
    furthest_stage: status, result_date: null,
  };
}

async function seed(page, apps, emails = []) {
  await page.evaluate(([a, e]) => {
    localStorage.setItem("internpilot.e2e.applications", JSON.stringify(a));
    localStorage.setItem("internpilot.e2e.emails", JSON.stringify(e));
  }, [apps, emails]);
  await page.reload();
}

async function expectNoHorizontalOverflow(page) {
  const overflow = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(2);
}

test("phone Home shows the weekly check-in", async ({ page }) => {
  await onboardFreshUser(page, "mobile-checkin@example.com");
  await seed(page, [
    app(1, "Gusto", "Software Engineer Intern", 2),
    app(2, "Stripe", "Backend Engineer Intern", 4),
    app(3, "Visa", "Software Engineer Intern", 30, "oa"),
  ]);

  const card = page.getByTestId("m-checkin");
  await expect(card).toBeVisible();
  await expect(card).toContainText("2 new applications sent this week.");
  await expect(card).toContainText("Assessment still open: Visa.");
  await expect(card).toContainText("2 applications still waiting overall.");
  await expectNoHorizontalOverflow(page);
});

test("phone tracker can clean up a duplicate", async ({ page }) => {
  await onboardFreshUser(page, "mobile-cleanup@example.com");
  await seed(page, [
    app(1, "Gusto", "Software Engineer Intern", 2),
    app(2, "Gusto", "Software Engineer Intern", 2),
    app(3, "Stripe", "Backend Engineer Intern", 4),
  ]);

  await page.getByRole("button", { name: "Tracker", exact: true }).click();
  await expect(page.getByText("1 entry to review")).toBeVisible();
  await page.getByRole("button", { name: "Clean up", exact: true }).click();

  const dialog = page.getByRole("dialog", { name: "Clean up tracker" });
  await expect(dialog).toBeVisible();
  await expectNoHorizontalOverflow(page);
  // Same role and date but no link to compare, so it starts unticked.
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "Remove 1 entry" }).click();

  await expect(dialog).toBeHidden();
  await expect(page.getByText("1 entry to review")).toBeHidden();
  await expect(page.getByText("2 roles", { exact: false })).toBeVisible();
});

test("phone Toolkit shows the progress report and downloads it", async ({ page }) => {
  await onboardFreshUser(page, "mobile-report@example.com");
  await seed(page, [
    app(1, "Gusto", "Software Engineer Intern", 2),
    app(2, "Stripe", "Backend Engineer Intern", 30),
    app(3, "Visa", "Software Engineer Intern", 30, "oa"),
  ]);

  await page.getByRole("button", { name: "Toolkit", exact: true }).click();
  const card = page.getByTestId("m-report");
  await expect(card).toBeVisible();
  await expect(card).toContainText("You've sent 3 applications to 3 companies");
  await expectNoHorizontalOverflow(page);

  const download = page.waitForEvent("download");
  await card.getByRole("button", { name: "Download report" }).click();
  expect((await download).suggestedFilename()).toMatch(/^internpilot-progress-report-\d{4}-\d{2}-\d{2}\.md$/);
});
