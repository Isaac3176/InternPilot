import { describe, it, expect } from "vitest";
import {
  domainMatchesCompany, domainRoot, extractAddresses, matchEmailToApplication, mentionsCompany,
  normalizeCompany, roleKeywords, summarizeOutreach, type MatchableApplication,
} from "./outreachMatch";

const app = (id: number, company: string, role: string, applied: string, status = "applied"): MatchableApplication =>
  ({ id, company_name: company, role_title: role, status, date_applied: applied, date_saved: applied });

const APPS = [
  app(1, "Gusto", "Software Engineer Intern", "2026-11-20"),
  app(2, "Goldman Sachs", "Summer Analyst – Engineering", "2026-10-01", "rejected"),
  app(3, "Capital One", "Technology Internship Program", "2026-11-25"),
  app(4, "Stripe", "Backend Engineer Intern", "2026-11-26"),
  app(5, "Stripe", "Frontend Engineer Intern", "2026-11-26"),
];
const email = (to: string, subject: string, date: string, snippet = "") =>
  ({ counterparts: extractAddresses(to), subject, snippet, date });

describe("address helpers", () => {
  it("extracts every address from a header", () => {
    expect(extractAddresses('Jane Doe <Jane@Gusto.com>, "Bob" <bob@x.io>; c@y.co.uk')).toEqual(["jane@gusto.com", "bob@x.io", "c@y.co.uk"]);
  });
  it("finds the organisation in a domain", () => {
    expect(domainRoot("jane@careers.gusto.com")).toBe("gusto");
    expect(domainRoot("a@mail.monzo.co.uk")).toBe("monzo");
    expect(domainRoot("a@capitalone.com")).toBe("capitalone");
    expect(domainRoot("nope")).toBeNull();
  });
  it("normalizes company names", () => {
    expect(normalizeCompany("Gusto, Inc.")).toBe("gusto");
    expect(normalizeCompany("AT&T Corporation")).toBe("at and t");
    expect(normalizeCompany("Nestlé S.A.")).toBe("nestle s a");
  });
  it("matches domains to companies but not free mail or ATS senders", () => {
    expect(domainMatchesCompany("goldmansachs", "Goldman Sachs")).toBe(true);
    expect(domainMatchesCompany("capitalone", "Capital One Financial")).toBe(true);
    expect(domainMatchesCompany("scale", "Scale AI")).toBe(true);
    expect(domainMatchesCompany("bloomberg", "Bloomberg LP")).toBe(true);
    expect(domainMatchesCompany("gmail", "Gmail")).toBe(false);
    expect(domainMatchesCompany("greenhouse", "Greenhouse Software")).toBe(false);
    expect(domainMatchesCompany("hp", "HPE")).toBe(false);
  });
  it("only counts whole-word company mentions", () => {
    expect(mentionsCompany("Following up on my Gusto application", "Gusto, Inc.")).toBe(true);
    expect(mentionsCompany("metadata pipeline", "Meta")).toBe(false);
  });
  it("keeps only distinctive role words", () => {
    expect(roleKeywords("Backend Software Engineer Intern - Summer 2027")).toEqual(["backend"]);
  });
});

describe("matchEmailToApplication", () => {
  it("auto-links an email to a recruiter at the company, sent right after applying", () => {
    const m = matchEmailToApplication(email("Jane <jane@gusto.com>", "Software Engineer Intern application", "2026-11-21"), APPS);
    expect(m).toMatchObject({ status: "auto", applicationId: 1 });
    expect(m.reasons.join(" ")).toMatch(/Gusto address/);
  });

  it("uses the company name when the recruiter writes from a personal address", () => {
    const m = matchEmailToApplication(email("recruiter@gmail.com", "Capital One internship — quick intro", "2026-11-26"), APPS);
    expect(m).toMatchObject({ status: "suggest", applicationId: 3 });
  });

  it("tells two roles at one company apart by the role words", () => {
    const m = matchEmailToApplication(email("sam@stripe.com", "Backend intern application", "2026-11-26"), APPS);
    expect(m).toMatchObject({ status: "auto", applicationId: 4 });
  });

  it("asks instead of guessing when two roles at the company fit equally", () => {
    const m = matchEmailToApplication(email("sam@stripe.com", "Quick question", "2026-11-26"), APPS);
    expect(m.status).toBe("suggest");
    expect([4, 5]).toContain(m.applicationId);
  });

  it("only suggests a link to a long-closed application", () => {
    const m = matchEmailToApplication(email("a@gs.com, b@goldmansachs.com", "Hello", "2026-12-01"), APPS);
    expect(m).toMatchObject({ status: "suggest", applicationId: 2 });
  });

  it("ignores email that isn't about any tracked company", () => {
    expect(matchEmailToApplication(email("mom@gmail.com", "Backend dinner plans", "2026-11-26"), APPS).status).toBe("none");
    expect(matchEmailToApplication(email("prof@rutgers.edu", "Office hours", "2026-11-21"), APPS).status).toBe("none");
  });
});

describe("summarizeOutreach", () => {
  const status = (id: number) => (id === 2 ? "oa" : "applied");
  const today = new Date("2026-12-02T12:00:00Z");
  it("rolls up sent emails per application and flags overdue follow-ups", () => {
    const m = summarizeOutreach([
      { application_id: 1, direction: "sent", received_at: "2026-11-21", replied_at: null, subject: "Hi" },
      { application_id: 1, direction: "sent", received_at: "2026-11-24", replied_at: null, subject: "Following up" },
      { application_id: 3, direction: "sent", received_at: "2026-11-30", replied_at: null, subject: "Intro" },
      { application_id: 2, direction: "sent", received_at: "2026-11-01", replied_at: null, subject: "Hey" },
      { application_id: 4, direction: "sent", received_at: "2026-11-01", replied_at: "2026-11-02", subject: "Hey" },
      { application_id: 5, direction: "received", received_at: "2026-11-01", replied_at: null, subject: "Rejected" },
    ], status, today);
    expect(m.get(1)).toMatchObject({ sent: 2, lastSent: "2026-11-24", replied: false, followUpDue: true });
    expect(m.get(3)?.followUpDue).toBe(false); // only 2 days ago
    expect(m.get(2)?.followUpDue).toBe(false); // moved to OA on its own
    expect(m.get(4)).toMatchObject({ replied: true, followUpDue: false });
    expect(m.has(5)).toBe(false);
  });
});
