import { afterEach, expect, it, vi } from 'vitest';
import { json, mockFetch } from '@/test/fetch';
import { listAll } from './paging';

afterEach(() => vi.unstubAllGlobals());

it('follows cursors until the last page', async () => {
  const fn = mockFetch(json(200, { items: [1, 2], nextCursor: '2' }), json(200, { items: [3], nextCursor: null }));
  await expect(listAll<number>('/rides', { status: 'completed' })).resolves.toEqual([1, 2, 3]);
  expect(fn.mock.calls[0]?.[0]).toBe('/v1/rides?status=completed&limit=100');
  expect(fn.mock.calls[1]?.[0]).toBe('/v1/rides?status=completed&limit=100&cursor=2');
});

it('stops at the cap', async () => {
  const fn = mockFetch(json(200, { items: [1, 2], nextCursor: '2' }), json(200, { items: [3], nextCursor: '3' }));
  await expect(listAll<number>('/rides', {}, undefined, 2)).resolves.toEqual([1, 2]);
  expect(fn).toHaveBeenCalledTimes(1);
});
