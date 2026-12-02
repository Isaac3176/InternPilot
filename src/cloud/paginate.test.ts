import { describe, it, expect } from "vitest";
import { fetchAllPages } from "./paginate";

/** A fake table that, like PostgREST, never returns more than `cap` rows per request. */
function table(n: number, cap = 1000) {
  const rows = Array.from({ length: n }, (_, i) => ({ id: i + 1 }));
  const calls: [number, number][] = [];
  const page = async (from: number, to: number) => {
    calls.push([from, to]);
    return { data: rows.slice(from, Math.min(to + 1, from + cap)), error: null };
  };
  return { rows, calls, page };
}

describe("fetchAllPages", () => {
  it("returns every row past the 1,000-row cap", async () => {
    const t = table(2500);
    const { data, error } = await fetchAllPages(t.page);
    expect(error).toBeNull();
    expect(data).toEqual(t.rows);
    expect(t.calls).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
  });

  it("makes one request for a small table", async () => {
    const t = table(12);
    expect((await fetchAllPages(t.page)).data).toHaveLength(12);
    expect(t.calls).toHaveLength(1);
  });

  it("asks once more when the table is an exact multiple of the page size", async () => {
    const t = table(2000);
    expect((await fetchAllPages(t.page)).data).toHaveLength(2000);
    expect(t.calls).toHaveLength(3);
  });

  it("handles an empty table and null data", async () => {
    expect((await fetchAllPages(async () => ({ data: null, error: null }))).data).toEqual([]);
  });

  it("stops and returns the error from a failing page", async () => {
    let n = 0;
    const boom = new Error("network");
    const { data, error } = await fetchAllPages(async () =>
      n++ === 0 ? { data: Array(1000).fill({}), error: null } : { data: null, error: boom });
    expect(error).toBe(boom);
    expect(data).toHaveLength(1000);
    expect(n).toBe(2);
  });
});
