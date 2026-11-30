import { describe, it, expect, vi, beforeEach } from "vitest";

const httpFetch = vi.fn();
vi.mock("../lib/http", () => ({ httpFetch: (...a: unknown[]) => httpFetch(...a) }));
vi.mock("./settings", () => ({ getApiKey: () => "sk-test", getModel: () => "gpt-test" }));

const { openaiChat, parseJsonObject, openaiErrorMessage } = await import("./openai");

const ok = (content: string) => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content } }] }) });
const fail = (status: number, detail = "") => ({ ok: false, status, text: async () => detail, json: async () => ({}) });
const msgs = [{ role: "user" as const, content: "hi" }];

beforeEach(() => httpFetch.mockReset());

describe("openaiChat", () => {
  it("returns the reply and only asks for JSON when told to", async () => {
    httpFetch.mockResolvedValueOnce(ok("hello"));
    expect(await openaiChat(msgs)).toBe("hello");
    expect(JSON.parse(httpFetch.mock.calls[0][1].body).response_format).toBeUndefined();

    httpFetch.mockResolvedValueOnce(ok("{}"));
    await openaiChat(msgs, { json: true });
    expect(JSON.parse(httpFetch.mock.calls[1][1].body).response_format).toEqual({ type: "json_object" });
  });

  it("retries once on a rate limit, then succeeds", async () => {
    httpFetch.mockResolvedValueOnce(fail(429)).mockResolvedValueOnce(ok("second try"));
    expect(await openaiChat(msgs)).toBe("second try");
    expect(httpFetch).toHaveBeenCalledTimes(2);
  });

  it("retries once on a dropped connection", async () => {
    httpFetch.mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce(ok("back"));
    expect(await openaiChat(msgs)).toBe("back");
  });

  it("does not retry a bad key, and explains it", async () => {
    httpFetch.mockResolvedValueOnce(fail(401, "invalid_api_key"));
    await expect(openaiChat(msgs)).rejects.toThrow(/rejected your API key/);
    expect(httpFetch).toHaveBeenCalledTimes(1);
  });
});

describe("openaiErrorMessage", () => {
  it("tells quota apart from rate limiting", () => {
    expect(openaiErrorMessage(429, "You exceeded your current quota")).toMatch(/out of credit/);
    expect(openaiErrorMessage(429, "Rate limit reached")).toMatch(/rate-limiting/);
  });
});

describe("parseJsonObject", () => {
  it("returns {} for anything that isn't a JSON object", () => {
    expect(parseJsonObject('{"a":1}')).toEqual({ a: 1 });
    expect(parseJsonObject("not json")).toEqual({});
    expect(parseJsonObject("[1,2]")).toEqual({});
    expect(parseJsonObject("")).toEqual({});
  });
});
