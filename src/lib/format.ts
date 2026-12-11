import type { Lang } from '@/stores/prefs';
import { translate } from '@/i18n';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

export const nf = (n: number) => Math.round(n).toLocaleString('en-US');
export const pkr = (n: number) => `PKR ${nf(n)}`;

export const initials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

const locale = (lang: Lang) => (lang === 'ur' ? 'ur-PK' : 'en-GB');

export function ago(lang: Lang, ts: number, now = Date.now()) {
  const d = Math.max(0, now - ts);
  if (d < MIN) return translate(lang, 'just now');
  if (d < HOUR) return translate(lang, '{n} min ago', { n: Math.round(d / MIN) });
  if (d < DAY) return translate(lang, '{n} h ago', { n: Math.round(d / HOUR) });
  return translate(lang, '{n} d ago', { n: Math.round(d / DAY) });
}

export function fdate(lang: Lang, ts: number) {
  const d = new Date(ts);
  return `${d.toLocaleDateString(locale(lang), { day: 'numeric', month: 'short' })} · ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
}

export function fday(lang: Lang, ts: number) {
  return new Date(ts).toLocaleDateString(locale(lang), { day: 'numeric', month: 'short', year: 'numeric' });
}

export const toMs = (iso: string | number | undefined | null) =>
  iso == null ? 0 : typeof iso === 'number' ? iso : Date.parse(iso) || 0;

export const place = (e: { address?: string; lat: number; lng: number }) =>
  e.address ?? `${e.lat.toFixed(4)}, ${e.lng.toFixed(4)}`;
