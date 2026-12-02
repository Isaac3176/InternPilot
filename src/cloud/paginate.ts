/**
 * Supabase (PostgREST) caps every response at 1,000 rows by default, so a plain
 * `select()` on a big table silently returns only the first 1,000 and every
 * count built from it is wrong. `fetchAllPages` asks for one page at a time
 * with `.range()` until a page comes back short.
 *
 * The query must have a stable order (end it with `.order("id")`), or rows can
 * shift between pages and be skipped or repeated.
 */
export const PAGE_SIZE = 1000;

type PageResult<T> = { data: T[] | null; error: unknown };

export async function fetchAllPages<T>(
  page: (from: number, to: number) => PromiseLike<PageResult<T>>,
  pageSize = PAGE_SIZE,
): Promise<{ data: T[]; error: unknown }> {
  const all: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await page(from, from + pageSize - 1);
    if (error) return { data: all, error };
    const rows = data ?? [];
    all.push(...rows);
    if (rows.length < pageSize) return { data: all, error: null };
  }
}
