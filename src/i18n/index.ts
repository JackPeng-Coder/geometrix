import { useMemo } from 'react';
import { en } from './en';
import type { TranslationKey } from './en';
import { zh } from './zh';
import { useAppStore } from '../state/store';

export type { TranslationKey } from './en';
export type Language = 'en' | 'zh';

const DICTIONARIES = { en, zh } as const;

export function translate(
  language: Language,
  key: TranslationKey,
  variables?: Record<string, string | number>,
): string {
  const template = DICTIONARIES[language][key] ?? en[key] ?? key;
  if (!variables) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = variables[name];
    return value === undefined ? match : String(value);
  });
}

export function preferredLanguage(): Language {
  if (typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('zh')) {
    return 'zh';
  }
  return 'en';
}

export function useT() {
  const language = useAppStore((state) => state.doc.settings.language);
  return useMemo(
    () =>
      (key: TranslationKey, variables?: Record<string, string | number>): string =>
        translate(language, key, variables),
    [language],
  );
}

export type TFunction = ReturnType<typeof useT>;
