export const DAY_MS = 86_400_000;

export const startOfDay = (d = new Date()) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

export const daysAgoIso = (n: number) => new Date(startOfDay().getTime() - n * DAY_MS).toISOString();

export const dayKey = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function lastNDays(n: number, locale: string) {
  const today = startOfDay();
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(today.getTime() - (n - 1 - i) * DAY_MS);
    return { key: dayKey(d.toISOString()), label: d.toLocaleDateString(locale, { day: 'numeric', month: 'short' }) };
  });
}

export function greetingKey(now = new Date()) {
  const h = now.getHours();
  return h < 12 ? 'Good morning, {n}' : h < 17 ? 'Good afternoon, {n}' : 'Good evening, {n}';
}
