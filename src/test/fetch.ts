import { vi } from 'vitest';

export const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

export function mockFetch(...responses: Response[]) {
  const fn = vi.fn<typeof fetch>();
  for (const r of responses) fn.mockResolvedValueOnce(r);
  vi.stubGlobal('fetch', fn);
  return fn;
}

export const headerOf = (fn: ReturnType<typeof mockFetch>, call: number, name: string) =>
  (fn.mock.calls[call]?.[1]?.headers as Record<string, string> | undefined)?.[name];
