import { describe, it, expect, vi } from "vitest";

vi.mock("./index", () => ({ getDb: vi.fn() }));
vi.mock("../cloud/supabase", () => ({ cloudMode: () => false, supabase: {}, throwIfSupabaseError: vi.fn() }));
const { fileToResumeFile, MAX_RESUME_FILE_BYTES } = await import("./resumeFiles");

describe("fileToResumeFile", () => {
  it("round-trips the exact bytes, including large and non-ASCII content", async () => {
    const bytes = new Uint8Array(100_000).map((_, i) => (i * 37) % 256); // > one 32 KB chunk
    const f = await fileToResumeFile(new File([bytes], "Backend Resume.pdf", { type: "application/pdf" }), 7);
    expect(f).toMatchObject({ resume_version_id: 7, file_name: "Backend Resume.pdf", mime_type: "application/pdf" });
    expect(Uint8Array.from(atob(f.data_base64), (c) => c.charCodeAt(0))).toEqual(bytes);
  });

  it("infers a type when the browser gives none", async () => {
    expect((await fileToResumeFile(new File(["x"], "cv.docx"), 1)).mime_type).toMatch(/wordprocessingml/);
    expect((await fileToResumeFile(new File(["x"], "cv.pdf"), 1)).mime_type).toBe("application/pdf");
  });

  it("rejects oversized files", async () => {
    const big = new File([new Uint8Array(MAX_RESUME_FILE_BYTES + 1)], "huge.pdf");
    await expect(fileToResumeFile(big, 1)).rejects.toThrow(/over 5 MB/);
  });
});
