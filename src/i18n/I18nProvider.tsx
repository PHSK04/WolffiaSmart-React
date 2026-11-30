import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { en } from './en';

export type Lang = 'th' | 'en';
type Vars = Record<string, string | number | null | undefined>;

const STORAGE_KEY = 'wolffia-lang';
const missing = new Set<string>();

function readLang(): Lang {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'en' ? 'en' : 'th';
  } catch {
    return 'th';
  }
}

/**
 * Thai source text is the lookup key (gettext style), so components stay readable
 * and any string without an English entry falls back to Thai.
 * String variables are translated too when they match a key (e.g. sensor labels).
 */
function translate(lang: Lang, text: string, vars?: Vars) {
  let out = text;
  if (lang === 'en') {
    const hit = en[text];
    if (hit !== undefined) out = hit;
    else if (import.meta.env.DEV && /[\u0E00-\u0E7F]/.test(text) && !missing.has(text)) {
      missing.add(text);
      console.warn(`[i18n] missing English text: ${text}`);
    }
  }
  if (!vars) return out;
  return out.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = vars[name];
    if (value === undefined || value === null) return match;
    return typeof value === 'string' && lang === 'en' ? (en[value] ?? value) : String(value);
  });
}

type I18n = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (text: string, vars?: Vars) => string;
  /** BCP 47 locale for dates and numbers. */
  locale: 'th-TH' | 'en-GB';
};

const I18nContext = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readLang);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* Private mode: the choice lasts for this session only. */
    }
  }, []);
  const value = useMemo<I18n>(
    () => ({
      lang,
      setLang,
      t: (text, vars) => translate(lang, text, vars),
      locale: lang === 'en' ? 'en-GB' : 'th-TH',
    }),
    [lang, setLang],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const context = useContext(I18nContext);
  if (!context) throw new Error('useI18n must be used inside I18nProvider');
  return context;
}
