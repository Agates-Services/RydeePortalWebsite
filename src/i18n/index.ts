import { useCallback } from 'react';
import { usePrefs, type Lang } from '@/stores/prefs';
import { ur } from './ur';

export type Vars = Record<string, string | number>;

export function translate(lang: Lang, key: string, vars?: Vars): string {
  let s = (lang === 'ur' && ur[key]) || key;
  if (vars) for (const k in vars) s = s.split(`{${k}}`).join(String(vars[k]));
  return s;
}

export function useT() {
  const lang = usePrefs((s) => s.lang);
  return useCallback((key: string, vars?: Vars) => translate(lang, key, vars), [lang]);
}

export function useLocale() {
  const lang = usePrefs((s) => s.lang);
  return lang === 'ur' ? 'ur-PK' : 'en-GB';
}

export function useLang() {
  return usePrefs((s) => s.lang);
}
