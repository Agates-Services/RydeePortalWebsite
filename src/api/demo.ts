// Portal-side APIs for domains RydeeBackend does not expose yet. Same queryOptions shape as the real
// modules, so swapping a domain to a real endpoint only touches this file.
import { queryOptions } from '@tanstack/react-query';
import { db, type Notice, type Promo } from '@/mocks/db';
import { mocksEnabled, wait } from '@/mocks/seed';
import { ApiError } from './client';

const unavailable = () => new ApiError(501, 'not-implemented', 'This area has no backend endpoint yet.');

const read = async <T>(get: () => T): Promise<T> => {
  if (!mocksEnabled) throw unavailable();
  await wait(120);
  return structuredClone(get());
};

const hhmm = () => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

export const demoKeys = {
  chats: ['demo', 'chats'] as const,
  promos: ['demo', 'promos'] as const,
  stations: ['demo', 'stations'] as const,
  notices: ['demo', 'notices'] as const,
};

export const supportChatsQuery = () => queryOptions({ queryKey: demoKeys.chats, queryFn: () => read(() => db.chats) });
export const promosQuery = () => queryOptions({ queryKey: demoKeys.promos, queryFn: () => read(() => db.promos) });
export const stationsQuery = () =>
  queryOptions({ queryKey: demoKeys.stations, queryFn: () => read(() => db.stations) });
export const noticesQuery = () => queryOptions({ queryKey: demoKeys.notices, queryFn: () => read(() => db.notices) });

type AsyncFns = Record<string, (...args: never[]) => Promise<unknown>>;

const guard = <T extends AsyncFns>(api: T): T =>
  Object.fromEntries(
    Object.entries(api).map(([k, fn]) => [
      k,
      (...args: never[]) => (mocksEnabled ? fn(...args) : Promise.reject(unavailable())),
    ]),
  ) as T;

const find = <T>(list: T[], pred: (x: T) => boolean): T => {
  const x = list.find(pred);
  if (!x) throw new Error('not-found');
  return x;
};

export const demoApi = guard({
  sendSupportChat: async (id: string, text: string) => {
    await wait(100);
    const c = find(db.chats, (k) => k.id === id);
    c.msgs.push({ from: 'agent', text, tm: hhmm() });
    c.unread = 0;
    c.waiting = 0;
  },
  readSupportChat: async (id: string) => {
    find(db.chats, (k) => k.id === id).unread = 0;
  },

  savePromo: async (p: Promo) => {
    await wait();
    const i = db.promos.findIndex((x) => x.code === p.code);
    if (i >= 0) db.promos[i] = p;
    else db.promos.unshift(p);
  },
  endPromo: async (code: string) => {
    await wait();
    find(db.promos, (x) => x.code === code).status = 'ended';
  },

  sendNotice: async (n: Omit<Notice, 'id' | 't'>) => {
    await wait();
    const id = `N-${Number(db.notices[0]?.id.slice(2) ?? 0) + 1}`;
    db.notices.unshift({ ...n, id, t: Date.now() });
  },

  messageRider: async (_riderId: string, _text: string) => {
    await wait();
  },
});
