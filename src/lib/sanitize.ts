/**
 * Guards for values that arrive from outside the app — the phone over Wi-Fi,
 * the browser extension, or a user-typed link — before they're stored or
 * rendered.
 */

/** A web link, or null. Anything that isn't http(s) — javascript:, data:, file: — is dropped. */
export function httpUrlOrNull(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const s = value.trim();
  if (!s || s.length > 2048) return null;
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** A trimmed, length-capped single-line string, or `fallback` when it isn't a usable string. */
export function cleanText(value: unknown, max: number, fallback = ""): string {
  if (typeof value !== "string") return fallback;
  // Collapse control characters and newlines so a payload can't smuggle multi-line junk into titles.
  const s = value.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
  return s ? s.slice(0, max) : fallback;
}
