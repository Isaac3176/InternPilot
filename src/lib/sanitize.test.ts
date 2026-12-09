import { describe, it, expect } from "vitest";
import { cleanText, httpUrlOrNull } from "./sanitize";

describe("httpUrlOrNull", () => {
  it("keeps web links", () => {
    expect(httpUrlOrNull(" https://boards.greenhouse.io/gusto/jobs/1 ")).toBe("https://boards.greenhouse.io/gusto/jobs/1");
    expect(httpUrlOrNull("http://example.com")).toBe("http://example.com/");
  });
  it("drops script, data and file links, junk and non-strings", () => {
    for (const bad of ["javascript:alert(1)", "JaVaScRiPt:alert(1)", "data:text/html,<b>x", "file:///C:/x", "not a url", "", 42, null, { href: "x" }]) {
      expect(httpUrlOrNull(bad)).toBeNull();
    }
    expect(httpUrlOrNull("https://x.com/" + "a".repeat(3000))).toBeNull();
  });
});

describe("cleanText", () => {
  it("trims, flattens and caps", () => {
    expect(cleanText("  Gusto\n\tInc.  ", 50)).toBe("Gusto Inc.");
    expect(cleanText("x".repeat(500), 200)).toHaveLength(200);
  });
  it("falls back for non-strings and blanks", () => {
    expect(cleanText({ evil: true }, 50, "Application")).toBe("Application");
    expect(cleanText("   ", 50, "Application")).toBe("Application");
    expect(cleanText(undefined, 50)).toBe("");
  });
});
