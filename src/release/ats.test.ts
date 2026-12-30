import { afterEach, describe, expect, it, vi } from "vitest";

const httpFetch = vi.fn(async () => new Response(JSON.stringify({
  jobPostings: [{ title: "Software Engineering Intern", externalPath: "/job/1", locationsText: "Santa Clara, CA" }],
}), { status: 200 }));
vi.mock("../lib/http", () => ({ httpFetch }));

const { fetchCompanyPostings } = await import("./ats");

afterEach(() => {
  vi.unstubAllGlobals();
  httpFetch.mockClear();
});

describe("Workday boards", () => {
  it("are skipped on the web, where Workday blocks browser requests", async () => {
    vi.stubGlobal("window", {});
    expect(await fetchCompanyPostings("NVIDIA")).toBeNull();
    expect(httpFetch).not.toHaveBeenCalled();
  });

  it("are read in the desktop app", async () => {
    vi.stubGlobal("window", { __TAURI_INTERNALS__: {} });
    const postings = await fetchCompanyPostings("NVIDIA");
    expect(httpFetch).toHaveBeenCalledOnce();
    expect(postings).toEqual([expect.objectContaining({
      title: "Software Engineering Intern",
      url: "https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite/job/1",
    })]);
  });
});
