import { queryOptions } from '@tanstack/react-query';
import { request } from './client';
import type { ChatHistory } from './types';

const ULID_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function ulid(now = Date.now()): string {
  let time = '';
  let t = now;
  for (let i = 0; i < 10; i++) {
    time = ULID_ALPHABET[t % 32] + time;
    t = Math.floor(t / 32);
  }
  const rand = crypto.getRandomValues(new Uint8Array(16));
  let r = '';
  for (const b of rand) r += ULID_ALPHABET[b % 32];
  return time + r;
}

export const chatKeys = {
  all: ['chat'] as const,
  ride: (rideId: string) => [...chatKeys.all, rideId] as const,
};

export const chatApi = {
  history: (rideId: string, signal?: AbortSignal) =>
    request<ChatHistory>(`/rides/${rideId}/chat`, { query: { limit: 200 }, signal }),
  send: (rideId: string, text: string) =>
    request<{ result: 'sent'; msgId: string }>(`/rides/${rideId}/messages`, {
      method: 'POST',
      body: { kind: 'msg', msgId: ulid(), text, sentAt: Date.now() },
    }),
};

export const chatQuery = (rideId: string, live = true) =>
  queryOptions({
    queryKey: chatKeys.ride(rideId),
    queryFn: ({ signal }) => chatApi.history(rideId, signal),
    refetchInterval: live ? 5_000 : false,
  });
