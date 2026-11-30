/**
 * The one place the app talks to OpenAI's chat completions API. Every AI
 * feature goes through here so they all share the same timeout, retry and
 * error messages instead of each hand-rolling the request.
 */
import { getApiKey, getModel } from "./settings";
import { httpFetch } from "../lib/http";

export interface ChatMessage { role: "system" | "user" | "assistant"; content: string }

const URL = "https://api.openai.com/v1/chat/completions";
export const TIMEOUT_MS = 60_000;
const RETRY_DELAY_MS = 1_200;
const RETRYABLE = new Set([429, 500, 502, 503, 504]);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A user-facing message for a failed response. */
export function openaiErrorMessage(status: number, detail: string): string {
  if (status === 401) return "OpenAI rejected your API key — check it in Settings.";
  if (status === 429) {
    return /quota|billing/i.test(detail)
      ? "Your OpenAI account is out of credit — check billing at platform.openai.com."
      : "OpenAI is rate-limiting requests — wait a minute and try again.";
  }
  return `OpenAI request failed (${status}): ${detail.slice(0, 300)}`;
}

async function attempt(body: string): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    return await httpFetch(URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${getApiKey()}` },
      body,
      signal: ctrl.signal,
    });
  } catch (e) {
    if (ctrl.signal.aborted) throw new Error("OpenAI took too long to respond — try again.");
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Send a chat request and return the reply text. `json: true` asks for a JSON
 * object (pair it with parseJsonObject). Retries once on a rate limit, a 5xx or
 * a dropped connection; a timeout is not retried.
 */
export async function openaiChat(messages: ChatMessage[], opts: { json?: boolean } = {}): Promise<string> {
  const body = JSON.stringify({
    model: getModel(),
    ...(opts.json ? { response_format: { type: "json_object" } } : {}),
    messages,
  });

  let res: Response;
  try {
    res = await attempt(body);
    if (RETRYABLE.has(res.status)) { await sleep(RETRY_DELAY_MS); res = await attempt(body); }
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("OpenAI took too long")) throw e;
    await sleep(RETRY_DELAY_MS); // network blip — one more try
    res = await attempt(body);
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(openaiErrorMessage(res.status, detail));
  }
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  return typeof content === "string" ? content : "";
}

/**
 * Parse a JSON-mode reply. Returns {} for anything that isn't a JSON object, so
 * callers' per-field defaults (`parsed.x ?? []`) always apply.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function parseJsonObject<T = Record<string, any>>(content: string): Partial<T> {
  try {
    const v = JSON.parse(content || "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}
