// Everything a resume says, piece by piece, to look up and put in a box by hand. ID numbers, answers to diversity
// questions and files are left out: those are for the applicant to type.
import type { Resume } from '../schema';
import { showValue, type CompareWords } from './compare';
import { MODULES, type FieldMeta, type ModuleName } from './modules';
import { getByPath } from './mutations';

export interface Piece {
  id: string;
  module: ModuleName;
  /** The entry it is of: a company, a school. */
  of: string;
  labelKey: string;
  value: string;
}

const LEFT_OUT: ReadonlySet<ModuleName> = new Set(['diversity', 'attachments', 'customAnswers', 'questions']);
const NOT_SHOWN = new Set(['idType', 'idNumber', 'phoneCountryCode']);

export function piecesOf(resume: Resume, words: CompareWords): Piece[] {
  const out: Piece[] = [];
  const add = (module: ModuleName, prefix: string, of: string, fields: readonly FieldMeta[], entry: Record<string, unknown>) => {
    for (const f of fields) {
      if (NOT_SHOWN.has(f.key) || f.input === 'file' || f.input === 'bool') continue;
      const value = showValue(f, getByPath(entry, f.key), entry, words).trim();
      if (value) out.push({ id: `${prefix}.${f.key}`, module, of, labelKey: f.labelKey, value });
    }
  };
  for (const meta of MODULES) {
    if (LEFT_OUT.has(meta.module)) continue;
    if (meta.module === 'basics') {
      const { familyName, givenName, middleName } = resume.basics;
      const name = (resume.locale === 'zh-CN' ? [familyName, givenName] : [givenName, middleName, familyName]).map((s) => s.trim()).filter(Boolean).join(resume.locale === 'zh-CN' ? '' : ' ');
      if (name) out.push({ id: 'basics.name', module: 'basics', of: '', labelKey: 'options.field.personName', value: name });
    }
    if (meta.container === 'array') {
      const list = resume[meta.module as 'work'] as unknown as Record<string, unknown>[];
      list.forEach((entry, i) => {
        const first = meta.fields.find((f) => f.input === 'text');
        const of = first ? String(getByPath(entry, first.key) ?? '').trim() : '';
        add(meta.module, `${meta.module}.${i}`, of, meta.fields, entry);
      });
    } else {
      const entry = (meta.container === 'root' ? resume : resume[meta.module as 'basics']) as unknown as Record<string, unknown>;
      add(meta.module, meta.module, '', meta.fields, entry);
    }
  }
  return out;
}

/** Those that say every word asked for, in the label, the value or the entry's name. */
export function findPieces(pieces: readonly (Piece & { label: string })[], query: string): (Piece & { label: string })[] {
  const wanted = query.normalize('NFKC').toLowerCase().split(/\s+/).filter(Boolean);
  if (wanted.length === 0) return [];
  return pieces.filter((p) => {
    const text = `${p.label} ${p.of} ${p.value}`.normalize('NFKC').toLowerCase();
    return wanted.every((w) => text.includes(w));
  });
}
