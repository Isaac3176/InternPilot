import { describe, it, expect, vi, beforeEach } from "vitest";

const notify = vi.fn(async (_title: string, _body: string) => {});
const syncGmail = vi.fn();
let connected = true;
vi.mock("../lib/notify", () => ({ notify }));
vi.mock("../lib/features", () => ({ GMAIL_SYNC_ENABLED: true }));
vi.mock("./config", () => ({ isConnected: () => connected }));
vi.mock("./sync", () => ({ syncGmail, syncSummary: () => "Synced Gmail: 1 new email." }));

const mem = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) });
vi.stubGlobal("window", { dispatchEvent: () => true });
const nav = { onLine: true };
vi.stubGlobal("navigator", nav);

const { autoSyncGmail } = await import("./autoSync");
const HOUR = 3_600_000;
const T0 = Date.parse("2026-12-18T12:00:00Z");
const quiet = { added: 0, classified: 0, sentLinked: 0, suggested: 0, replies: 0 };

describe("autoSyncGmail", () => {
  beforeEach(() => { mem.clear(); notify.mockClear(); syncGmail.mockReset(); connected = true; nav.onLine = true; });

  it("waits 6 hours after a successful sync", async () => {
    syncGmail.mockResolvedValue(quiet);
    await autoSyncGmail(T0);
    await autoSyncGmail(T0 + HOUR);
    expect(syncGmail).toHaveBeenCalledTimes(1);
    await autoSyncGmail(T0 + 7 * HOUR);
    expect(syncGmail).toHaveBeenCalledTimes(2);
    expect(notify).not.toHaveBeenCalled();
  });

  it("retries on the next launch after a failure, and reports the same failure once a day", async () => {
    syncGmail.mockRejectedValue(new Error("Gmail API 500"));
    await expect(autoSyncGmail(T0)).rejects.toThrow("Gmail API 500");
    await expect(autoSyncGmail(T0 + HOUR)).rejects.toThrow();
    expect(syncGmail).toHaveBeenCalledTimes(2);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith("Gmail sync failed", "Gmail API 500");
    await expect(autoSyncGmail(T0 + 25 * HOUR)).rejects.toThrow();
    expect(notify).toHaveBeenCalledTimes(2);
  });

  it("says Gmail disconnected when the sign-in expired", async () => {
    syncGmail.mockImplementation(async () => { connected = false; throw new Error("Gmail access expired"); });
    await expect(autoSyncGmail(T0)).rejects.toThrow();
    expect(notify).toHaveBeenCalledWith("Gmail disconnected", "Gmail access expired");
  });

  it("stays quiet when the computer is offline", async () => {
    nav.onLine = false;
    syncGmail.mockRejectedValue(new Error("network"));
    await expect(autoSyncGmail(T0)).rejects.toThrow();
    expect(notify).not.toHaveBeenCalled();
  });
});
