import { afterEach, describe, expect, it, vi } from "vitest";

const select = vi.fn(async () => [{ email: "me@example.com" }]);
const getDb = vi.fn(async () => ({ select }));
vi.mock("../db", () => ({ getDb }));

const { getAccountEmail } = await import("./index");

afterEach(() => {
  vi.unstubAllGlobals();
  getDb.mockClear();
});

describe("getAccountEmail", () => {
  it("returns null on the web without opening the desktop database", async () => {
    vi.stubGlobal("window", {});
    expect(await getAccountEmail()).toBeNull();
    expect(getDb).not.toHaveBeenCalled();
  });

  it("reads the local account in the desktop app", async () => {
    vi.stubGlobal("window", { __TAURI_INTERNALS__: {} });
    expect(await getAccountEmail()).toBe("me@example.com");
    expect(getDb).toHaveBeenCalledOnce();
  });
});
