// One search over everything kept here: resumes, saved answers, applications. Every word typed has to be in the piece.
// ID numbers and equal-opportunity answers are left out: a search box is read over a shoulder. Pure.
import type { SavedAnswer } from '../library/schema';
import type { Resume } from '../schema';
import { isSensitiveFieldKey } from '../schema/sensitive';
import type { ApplicationRecord } from '../tracker/schema';
import type { ProfileTarget } from './fieldTarget';
import { MODULES, type ModuleMeta } from './modules';
import { getByPath } from './mutations';

export type Hit =
  | { kind: 'resume'; id: string; resumeId: string; resumeTitle: string; target: ProfileTarget; labelKey: string; moduleKey: string; text: string }
  | { kind: 'answer'; id: string; question: string; text: string }
  | { kind: 'application'; id: string; recordId: string; name: string; text: string };

export const HITS_PER_KIND = 8;
const MIN_QUERY = 1;
const AROUND = 60;

const fold = (s: string): string => s.normalize('NFKC').toLowerCase();

/** The part of a long text around the first word found. */
export function snippet(text: string, words: readonly string[]): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= AROUND * 2) return flat;
  const lower = flat.toLowerCase();
  const at = Math.max(0, Math.min(...words.map((w) => lower.indexOf(w)).filter((i) => i >= 0), flat.length));
  const from = at === flat.length ? 0 : Math.max(0, at - AROUND / 2);
  const to = Math.min(flat.length, from + AROUND * 2);
  return `${from > 0 ? '…' : ''}${flat.slice(from, to)}${to < flat.length ? '…' : ''}`;
}

function textOf(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  return Array.isArray(value) ? value.filter((v) => typeof v === 'string').join('、') : '';
}

function inModule(resume: Resume, meta: ModuleMeta, matches: (text: string) => boolean, words: readonly string[]): Hit[] {
  if (meta.container === 'attachments' || meta.module === 'diversity') return [];
  const base = meta.container === 'root' ? '' : meta.module;
  const holders: { path: string; entry?: number }[] =
    meta.container === 'array' ? (resume[meta.module as 'education'] as unknown[]).map((_, entry) => ({ path: `${meta.module}[${entry}]`, entry })) : [{ path: base }];
  return holders.flatMap(({ path, entry }) =>
    meta.fields.flatMap((field): Hit[] => {
      if (field.input === 'file' || field.input === 'bool' || field.input === 'select' || isSensitiveFieldKey(`${meta.module}.${field.key}`)) return [];
      const text = textOf(getByPath(resume, path ? `${path}.${field.key}` : field.key));
      if (!text || !matches(text)) return [];
      return [
        {
          kind: 'resume',
          id: `${resume.id}:${path}.${field.key}`,
          resumeId: resume.id,
          resumeTitle: resume.title,
          target: { module: meta.module, field: field.key, ...(entry === undefined ? {} : { entry }) },
          labelKey: field.labelKey,
          moduleKey: meta.labelKey,
          text: snippet(text, words),
        },
      ];
    }),
  );
}

function applicationTexts(r: ApplicationRecord): string[] {
  return [
    r.notes,
    r.title ?? '',
    r.host,
    r.job?.text ?? '',
    r.letter?.text ?? '',
    // What this employer was told, where a copy was kept.
    ...(r.sent?.rows ?? []).map((x) => `${x.label}：${x.value}`),
    ...(r.tags ?? []),
    ...(r.tasks ?? []).map((x) => x.text),
    ...(r.people?.contacts ?? []).flatMap((p) => [p.name, p.role]),
    ...(r.events ?? []).flatMap((e) => [e.title, e.place, e.notes, ...(e.asked ?? []).map((q) => q.question)]),
  ].filter(Boolean);
}

export function findEverywhere(query: string, resumes: readonly Resume[], answers: readonly SavedAnswer[], records: readonly ApplicationRecord[]): { hits: Hit[]; more: boolean } {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.join('').length < MIN_QUERY) return { hits: [], more: false };
  const matches = (text: string) => {
    const all = fold(text);
    return words.every((w) => all.includes(w));
  };
  let more = false;
  const first = <T,>(list: T[]): T[] => {
    if (list.length > HITS_PER_KIND) more = true;
    return list.slice(0, HITS_PER_KIND);
  };
  const applications = [...records]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .flatMap((r): Hit[] => {
      const name = [r.company || r.host, r.position].filter(Boolean).join(' · ');
      const texts = applicationTexts(r);
      if (!matches([name, ...texts].join('\n'))) return [];
      // Shown under the name: the piece that has a word the name does not.
      const text = texts.find((x) => words.some((w) => fold(x).includes(w) && !fold(name).includes(w))) ?? '';
      return [{ kind: 'application', id: r.id, recordId: r.id, name, text: text && snippet(text, words) }];
    });
  const saved = answers.filter((a) => matches(`${a.question}\n${a.answer}\n${a.tags.join('\n')}\n${a.company}`)).map((a): Hit => ({ kind: 'answer', id: a.id, question: a.question, text: snippet(a.answer, words) }));
  const written = resumes.flatMap((resume) => MODULES.flatMap((meta) => inModule(resume, meta, matches, words)));
  return { hits: [...first(applications), ...first(saved), ...first(written)], more };
}
