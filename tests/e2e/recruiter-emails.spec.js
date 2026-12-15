import { expect, test } from "@playwright/test";
import { onboardFreshUser } from "./helpers.js";

// Full path: Gmail (faked at the network layer) → "Sync Gmail" → tracker chips.
const DAY = 86_400_000;
const ago = (d) => new Date(Date.now() - d * DAY);
const iso = (d) => ago(d).toISOString();

const MESSAGES = {
  s1: { threadId: "t1", from: "Me <me@example.com>", to: "Jane Doe <jane@gusto.com>", subject: "Software Engineer Intern application", date: ago(7), snippet: "Hi Jane, I just applied" },
  s2: { threadId: "t2", from: "me@example.com", to: "sam@stripe.com", subject: "Backend intern application", date: ago(8), snippet: "Hi Sam" },
  s3: { threadId: "t3", from: "me@example.com", to: "recruiter@gmail.com", subject: "Capital One internship", date: ago(1), snippet: "Hello" },
  s4: { threadId: "t4", from: "me@example.com", to: "mom@gmail.com", subject: "Dinner Sunday", date: ago(1), snippet: "See you" },
};
const THREADS = {
  t1: [{ from: "me@example.com", at: ago(7) }, { from: "Jane Doe <jane@gusto.com>", at: ago(5) }],
  t2: [{ from: "me@example.com", at: ago(8) }],
  t3: [{ from: "me@example.com", at: ago(1) }],
};

function app(id, company, role, appliedDaysAgo) {
  const at = iso(appliedDaysAgo);
  return {
    id, company_id: id, company_name: company, resume_version_name: null, role_title: role, job_link: null,
    location: "Remote", status: "applied", date_saved: at, date_applied: at.slice(0, 10), resume_version_id: null,
    job_description: null, notes: null, referral: null, created_at: at, discovered_at: at, applied_at: at,
    posting_posted_at: null, match_score: null, eligibility: null, source: null, company_priority: null,
    furthest_stage: "applied", result_date: null,
  };
}

async function fakeGmail(page) {
  await page.route("https://gmail.googleapis.com/**", (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace("/gmail/v1/users/me", "");
    const json = (body) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    if (path === "/profile") return json({ emailAddress: "me@example.com" });
    if (path === "/messages") {
      const q = url.searchParams.get("q") ?? "";
      return json({ messages: q.includes("in:sent") ? Object.keys(MESSAGES).map((id) => ({ id })) : [] });
    }
    const msg = path.match(/^\/messages\/(\w+)$/);
    if (msg) {
      const m = MESSAGES[msg[1]];
      return json({ id: msg[1], threadId: m.threadId, snippet: m.snippet, payload: { headers: [
        { name: "From", value: m.from }, { name: "To", value: m.to },
        { name: "Subject", value: m.subject }, { name: "Date", value: m.date.toUTCString() },
      ] } });
    }
    const thread = path.match(/^\/threads\/(\w+)$/);
    if (thread) {
      return json({ messages: (THREADS[thread[1]] ?? []).map((t) => ({
        internalDate: String(t.at.getTime()), payload: { headers: [{ name: "From", value: t.from }] },
      })) });
    }
    return route.fulfill({ status: 404, body: "{}" });
  });
}

test("Gmail sync links emails you sent to recruiters onto the tracker", async ({ page }) => {
  await onboardFreshUser(page, "outreach-smoke@example.com");
  await page.evaluate((apps) => {
    localStorage.setItem("internpilot.e2e.applications", JSON.stringify(apps));
    localStorage.setItem("internpilot.e2e.application.nextId", "10");
    localStorage.setItem("internpilot.gmail.tokens", JSON.stringify({ accessToken: "fake", refreshToken: "fake", expiresAt: Date.now() + 3_600_000 }));
  }, [
    app(1, "Gusto", "Software Engineer Intern", 8),
    app(2, "Stripe", "Backend Engineer Intern", 9),
    app(3, "Stripe", "Frontend Engineer Intern", 9),
    app(4, "Capital One", "Technology Internship", 2),
  ]);
  await fakeGmail(page);

  await page.goto("/emails");
  await page.getByRole("button", { name: "Sync Gmail" }).click();
  await expect(page.getByText(/2 sent emails linked to applications, 1 to confirm on the tracker, 1 recruiter reply/)).toBeVisible();

  await page.goto("/applications");
  const row = (role, company) => page.locator("tr", { hasText: role }).filter({ hasText: company });

  // Recruiter at gusto.com answered → "Replied".
  await expect(row("Software Engineer Intern", "Gusto").getByTestId("outreach-chip")).toHaveText("Replied");
  // stripe.com + "backend" → the backend role, not the frontend one; no answer after 8 days → follow up.
  await expect(row("Backend Engineer Intern", "Stripe").getByTestId("outreach-chip")).toHaveText("Follow up");
  await expect(row("Frontend Engineer Intern", "Stripe").getByTestId("outreach-chip")).toHaveCount(0);
  // Personal mail never shows up anywhere.
  await expect(page.getByText("Dinner Sunday")).toHaveCount(0);

  // A gmail.com recruiter is a close call: confirm it from the tracker.
  const suggestion = page.getByTestId("outreach-suggestion");
  await expect(suggestion).toHaveCount(1);
  await expect(suggestion).toContainText("Capital One internship");
  await suggestion.getByRole("button", { name: /Link to Capital One/ }).click();
  await expect(page.getByTestId("outreach-suggestion")).toHaveCount(0);
  await expect(row("Technology Internship", "Capital One").getByTestId("outreach-chip")).toHaveText("Emailed");

  // Links survive a reload.
  await page.reload();
  await expect(row("Technology Internship", "Capital One").getByTestId("outreach-chip")).toHaveText("Emailed");
  await expect(row("Software Engineer Intern", "Gusto").getByTestId("outreach-chip")).toHaveText("Replied");

  // The progress report compares emailed vs not-emailed applications.
  await page.goto("/report");
  const impact = page.getByTestId("outreach-impact");
  await expect(impact).toContainText("Too early to compare — 3 emailed applications so far");
  await expect(impact.locator("tr", { hasText: "Emailed a recruiter" })).toContainText("3");
  await expect(impact).toContainText("1 recruiter wrote back");
});
