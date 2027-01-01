// Tiny i18n layer: flat, namespaced dictionaries (`common.*`, `options.*`, `fab.*`, `panel.*`).
// `zh.ts` defines the key set; `en.ts` is typed `Record<MessageKey, string>` so both must match.
import { useCallback, useSyncExternalStore } from 'react';
import { en } from './en';
import { zh, type MessageKey } from './zh';

export type Language = 'zh' | 'en';
export type LanguageSetting = 'auto' | Language;
export type { MessageKey };
export type MessageParams = Record<string, string | number>;

export const DICTIONARIES: Readonly<Record<Language, Readonly<Record<MessageKey, string>>>> = { zh, en };

/** `auto` follows the browser UI language: any `zh*` locale → Chinese, everything else → English. */
export function resolveLanguage(setting: LanguageSetting, navigatorLanguage?: string | null): Language {
  if (setting === 'zh' || setting === 'en') return setting;
  return /^zh\b/i.test((navigatorLanguage ?? '').trim()) ? 'zh' : 'en';
}

const initialNavigatorLanguage = typeof navigator !== 'undefined' ? navigator.language : undefined;
let current: Language = resolveLanguage('auto', initialNavigatorLanguage);
const listeners = new Set<() => void>();

export function getLanguage(): Language {
  return current;
}

export function setLanguage(language: Language): void {
  if (language === current) return;
  current = language;
  for (const listener of [...listeners]) listener();
}

/** Subscribe to language changes; returns an unsubscribe function. */
export function onLanguageChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Replace `{name}` placeholders. Unknown placeholders are left untouched. */
function interpolate(template: string, params?: MessageParams): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const value = params[name];
    return value === undefined ? whole : String(value);
  });
}

/** "1 dates", "1 rows have": the English texts are written for many, and one of something reads otherwise. */
const NOT_MANY = /^(?:this|is|was|has|as|its|across|plus|always|previous)$/;
const singular = (word: string): string =>
  NOT_MANY.test(word) ? word : /[^aeiou]ies$/.test(word) ? word.replace(/ies$/, 'y') : /(?:x|ch|sh|ss)es$/.test(word) ? word.slice(0, -2) : /[^s]s$/.test(word) ? word.slice(0, -1) : word;
const VERBS: Readonly<Record<string, string>> = { are: 'is', were: 'was', have: 'has' };
const forOne = (template: string): string =>
  template
    .replace(/\bThere are \{n\}/g, 'There is {n}')
    .replace(/\{n\} ((?:more|other|upcoming) )?([a-z]+)( (?:are|were|have)\b)?/g, (_all, more: string | undefined, word: string, verb: string | undefined) => `{n} ${more ?? ''}${singular(word)}${verb ? ` ${VERBS[verb.trim()]!}` : ''}`);

/** Translate `key` into `language` (default: the current language). Unknown keys return the key itself. */
export function translate(language: Language, key: MessageKey | (string & {}), params?: MessageParams): string {
  const dict: Readonly<Record<string, string>> = DICTIONARIES[language];
  const template = dict[key] ?? (DICTIONARIES.en as Readonly<Record<string, string>>)[key] ?? key;
  return interpolate(language === 'en' && params && String(params.n) === '1' ? forOne(template) : template, params);
}

export function t(key: MessageKey | (string & {}), params?: MessageParams): string {
  return translate(current, key, params);
}

/** React hook: returns `t` bound to the current language and re-renders when the language changes. */
export function useT(): typeof t {
  const language = useSyncExternalStore(onLanguageChange, getLanguage, getLanguage);
  return useCallback((key, params) => translate(language, key, params), [language]);
}

/** React hook: the current language (re-renders on change). */
export function useLanguage(): Language {
  return useSyncExternalStore(onLanguageChange, getLanguage, getLanguage);
}
