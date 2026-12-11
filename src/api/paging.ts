import { request } from './client';
import type { Page } from './types';

type Query = Record<string, string | number | undefined>;

// Tables load the full set (capped) because their counts and KPIs are computed in the browser; search sends `q` instead.
export async function listAll<T>(path: string, query: Query = {}, signal?: AbortSignal, cap = 1000): Promise<T[]> {
  const out: T[] = [];
  let cursor: string | null = null;
  do {
    const page: Page<T> = await request<Page<T>>(path, {
      query: { ...query, limit: 100, cursor: cursor ?? undefined },
      signal,
    });
    out.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor && out.length < cap);
  return out;
}
