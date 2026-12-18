import { describe, it, expect, vi, beforeEach } from "vitest";
import type { EmailRow } from "../db/types";

// In-memory stand-ins for the database and Gmail.
let store: EmailRow[] = [];
const created: Record<string, unknown>[] = [];
vi.mock("../db/emails", () => ({
  getExistingGmailIds: async () => store.map((e) => e.gmail_id).filter(Boolean),
  listEmails: async () => store,
  createEmail: async (input: Record<string, unknown>) => {
    const id = store.length + 1;
    created.push(input);
    store.push({ id, classification: null, confidence: null, replied_at: null, created_at: "", company_name: null, role_title: null, application_id: null, ...input } as EmailRow);
    return id;
  },
  setEmailClassification: async () => {},
  markEmailReplied: async (id: number, at: string) => { store = store.map((e) => (e.id === id ? { ...e, replied_at: at } : e)); },
}));
const APPS = [
    { id: 10, company_name: "Gusto", role_title: "Software Engineer Intern", status: "applied", date_applied: "2026-11-20", date_saved: "2026-11-20" },
    { id: 11, company_name: "Capital One", role_title: "Technology Internship", status: "applied", date_applied: "2026-11-25", date_saved: "2026-11-25" },
];
let apps = APPS;
vi.mock("../db/applications", () => ({ listApplications: async () => apps }));
vi.mock("../ai/email", () => ({ classifyEmail: async () => ({ category: "other", confidence: 0.5 }) }));
vi.mock("./config", () => ({ getTokens: () => ({ email: "me@gmail.com" }), saveTokens: () => {} }));

const MESSAGES: Record<string, { threadId: string; from: string; to: string; subject: string; date: string; snippet: string }> = {
  s1: { threadId: "t1", from: "Me <me@gmail.com>", to: "Jane <jane@gusto.com>", subject: "Software Engineer Intern application", date: "Fri, 21 Nov 2026 10:00:00 -0500", snippet: "Hi Jane, I just applied" },
  s2: { threadId: "t2", from: "me@gmail.com", to: "recruiter@gmail.com", subject: "Capital One internship", date: "Wed, 26 Nov 2026 10:00:00 -0500", snippet: "Hello" },
  s3: { threadId: "t3", from: "me@gmail.com", to: "mom@gmail.com", subject: "Dinner", date: "Wed, 26 Nov 2026 10:00:00 -0500", snippet: "See you" },
  r1: { threadId: "t1", from: "Jane <jane@gusto.com>", to: "me@gmail.com", subject: "Re: Software Engineer Intern application", date: "Mon, 24 Nov 2026 09:00:00 -0500", snippet: "Thanks for reaching out" },
};
const fetched: string[] = [];
const listSent = vi.fn(async () => ["s1", "s2", "s3"]);
vi.mock("./api", () => ({
  getProfileEmail: async () => "me@gmail.com",
  listJobMessageIds: async () => ["r1", "s1"],
  listSentMessageIds: (...a: unknown[]) => listSent(...(a as [])),
  getMessage: async (id: string) => { fetched.push(id); return { id, ...MESSAGES[id] }; },
  getThreadMessages: async (threadId: string) => threadId === "t1"
    ? [{ from: "me@gmail.com", at: Date.parse("2026-11-21T15:00:00Z") }, { from: "Jane <jane@gusto.com>", at: Date.parse("2026-11-24T14:00:00Z") }]
    : [{ from: "me@gmail.com", at: Date.parse("2026-11-26T15:00:00Z") }],
}));

const mem = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(),
});

const { syncGmail } = await import("./sync");

describe("syncGmail outreach", () => {
  beforeEach(() => { store = []; apps = APPS; created.length = 0; fetched.length = 0; localStorage.clear(); vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-02T12:00:00Z")); });

  it("links sent recruiter emails, asks about close calls, skips personal mail, and spots replies", async () => {
    const r = await syncGmail();
    const byId = (g: string) => store.find((e) => e.gmail_id === g);

    expect(byId("s1")).toMatchObject({ direction: "sent", application_id: 10, link_status: "auto", thread_id: "t1", received_at: "2026-11-21" });
    expect(byId("s1")?.replied_at).toBe("2026-11-24");
    expect(byId("s2")).toMatchObject({ direction: "sent", application_id: null, suggested_application_id: 11, link_status: "suggested" });
    expect(byId("s3")).toBeUndefined(); // unrelated sent mail is never stored
    expect(byId("r1")).toMatchObject({ direction: "received", application_id: 10 });
    // s1 also matched the job query but was stored once, as sent.
    expect(store.filter((e) => e.gmail_id === "s1")).toHaveLength(1);
    expect(r).toMatchObject({ sentLinked: 1, suggested: 1, replies: 1 });
  });

  it("looks back 120 days the first time, then 30, and doesn't refetch unrelated mail", async () => {
    await syncGmail();
    expect(listSent).toHaveBeenLastCalledWith(120, 400);
    const before = created.length;
    fetched.length = 0;
    await syncGmail();
    expect(fetched).toEqual([]);
    expect(listSent).toHaveBeenLastCalledWith(30, 100);
    expect(created.length).toBe(before);
  });

  it("links an email sent before its application was added to the tracker", async () => {
    apps = APPS.filter((a) => a.company_name !== "Capital One");
    await syncGmail();
    expect(store.find((e) => e.gmail_id === "s2")).toBeUndefined();

    apps = APPS;
    await syncGmail();
    expect(store.find((e) => e.gmail_id === "s2")).toMatchObject({ suggested_application_id: 11, link_status: "suggested" });
    expect(store.filter((e) => e.gmail_id === "s1")).toHaveLength(1);
  });
});
