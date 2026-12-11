import type { CSSProperties } from 'react';
import { usePrefs } from '@/stores/prefs';

export function LangSwitch({ style }: { style?: CSSProperties }) {
  const lang = usePrefs((s) => s.lang);
  const setLang = usePrefs((s) => s.setLang);
  return (
    <div className="lang" style={style}>
      <button
        type="button"
        className={lang === 'en' ? 'on' : ''}
        aria-pressed={lang === 'en'}
        onClick={() => setLang('en')}
      >
        EN
      </button>
      <button
        type="button"
        className={lang === 'ur' ? 'on' : ''}
        aria-pressed={lang === 'ur'}
        onClick={() => setLang('ur')}
        style={{ fontFamily: "'Noto Nastaliq Urdu',serif" }}
      >
        اردو
      </button>
    </div>
  );
}
