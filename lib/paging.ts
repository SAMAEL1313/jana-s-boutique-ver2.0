export const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

/**
 * Reads ?page= (1-based) and ?pageSize= from a query. Bad or missing values fall back
 * to page 1 and the default size. from/to are the 0-based inclusive range for .range().
 */
export function parsePage(query: { page?: unknown; pageSize?: unknown }) {
  const whole = (v: unknown) => (typeof v === "string" && /^\d+$/.test(v) ? Number(v) : NaN);
  const page = whole(query.page) >= 1 ? whole(query.page) : 1;
  const size = whole(query.pageSize);
  const pageSize = size >= 1 ? Math.min(size, MAX_PAGE_SIZE) : DEFAULT_PAGE_SIZE;
  const from = (page - 1) * pageSize;
  return { page, pageSize, from, to: from + pageSize - 1 };
}

/** Number of pages for a total; at least 1, so an empty list still shows "Page 1 of 1". */
export const pageCount = (total: number, pageSize: number) => Math.max(1, Math.ceil(total / pageSize));
