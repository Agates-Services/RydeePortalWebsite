// Mirrors RydeeBackend src/lib/search.ts so the mock and the in-browser filters match the server's `q`.

// Compares local (03…), bare (92…) and E.164 (+92…) forms by one digit key, so a
// partial query such as "0300 12" still matches a stored "+92300123…".
function phoneDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  return digits.startsWith('0') ? `92${digits.slice(1)}` : digits;
}

const PHONE_LIKE = /^\+?[\d\s-]{3,}$/;

export interface Searchable {
  text?: (string | undefined | null)[];
  phones?: (string | undefined | null)[];
}

export function matchesSearch(q: string | undefined, fields: Searchable): boolean {
  const query = q?.trim();
  if (!query) return true;
  const needle = query.toLowerCase();
  const compact = needle.replace(/[\s-]/g, '');
  for (const value of fields.text ?? []) {
    if (!value) continue;
    const hay = value.toLowerCase();
    if (hay.includes(needle) || hay.replace(/[\s-]/g, '').includes(compact)) return true;
  }
  if (PHONE_LIKE.test(query)) {
    const key = phoneDigits(query);
    for (const phone of fields.phones ?? []) {
      if (phone && phoneDigits(phone).includes(key)) return true;
    }
  }
  return false;
}
