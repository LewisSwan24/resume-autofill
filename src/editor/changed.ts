// What the applicant changed after the fill: a value put otherwise, an option picked where the list had none for the resume's
// words, a box emptied again. Each with what could be done about it next time; none of it is kept unless they tick it. Pure.
import { getByPath } from './mutations';
import { valuesEquivalent } from '../drivers/equivalence';
import type { FieldReport } from '../engine/types';
import { askKey } from '../library/askKey';
import { TAUGHT_TO_MAX, canTeach, canTeachValue, taughtBoxOf } from '../library/taught';
import type { Profile, Resume } from '../schema';
import { isSensitiveFieldKey } from '../schema/sensitive';
import { ownFieldOf, type Destination, type TypedRow, type TypedValue } from './typed';

/** Rows the fill wrote, or had an answer for and found no option: what is there now may be the applicant's. */
export const rowsWritten = (fields: readonly FieldReport[]): FieldReport[] =>
  fields.filter((f) => (f.outcome === 'filled' || f.outcome === 'no_option') && !!f.value && canTeach(f.label, f.fieldKey) && !isSensitiveFieldKey(f.fieldKey));

/** `education[1].school` as the editor names it. Null for what was put together from several places. */
const pathOf = (source: string | undefined): string | null => (source && /^[A-Za-z]+(?:\[\d+\])?(?:\.[A-Za-z]+)+$/.test(source) ? source.replace(/\[(\d+)\]/g, '.$1') : null);

/** The same place in the resume with the new words, when it held exactly what went onto the page. */
function intoResume(field: FieldReport, now: string, resume: Resume): Destination | null {
  const path = pathOf(field.source);
  const own = field.fieldKey ? ownFieldOf(field.fieldKey) : null;
  // A version keeps only what differs from its base: which of the two to change is for the editor.
  if (!path || !own || resume.variantOf) return null;
  const held = getByPath(resume, path);
  const was = own.read(field.value ?? '');
  const value = own.read(now);
  if (was === null || value === null || value === '' || value === was || held !== was) return null;
  return { to: 'change', path, was, value, shown: own.show(value, now), labelKey: own.labelKey };
}

export function changedRows(fields: readonly FieldReport[], values: readonly TypedValue[], profile: Profile, resumeId: string | null, language: 'zh' | 'en'): TypedRow[] {
  const resume = profile.resumes.find((r) => r.id === resumeId);
  if (!resume) return [];
  const names = new Map<string, number>();
  for (const f of fields) names.set(askKey(f.label), (names.get(askKey(f.label)) ?? 0) + 1);
  return rowsWritten(fields).flatMap((field): TypedRow[] => {
    const frameId = field.frameId ?? 0;
    const read = values.find((v) => v.fieldId === field.fieldId && v.frameId === frameId);
    if (!read) return [];
    const now = read.value.trim();
    // A list may show words of its own while nothing is picked.
    const put = field.observed ?? (field.outcome === 'filled' ? field.value! : '');
    if (valuesEquivalent(put, now) || (now !== '' && valuesEquivalent(field.value!, now)) || (now === '' && put === '')) return [];
    const box = { question: field.label, key: field.fieldKey!, was: field.value! };
    const options: Destination[] = [];
    // Of two boxes of one name, nothing says next time which of them was meant, unless the resume says something else in each.
    const alone = names.get(askKey(field.label)) === 1;
    const apart = alone || rowsWritten(fields).filter((f) => taughtBoxOf(f.label, f.fieldKey!, f.value!) === taughtBoxOf(box.question, box.key, box.was)).length === 1;
    if (now === '') {
      if (alone) options.push({ to: 'taught', ...box, answer: null });
    } else {
      if (apart && canTeachValue(field.label, field.fieldKey) && [...now].length <= TAUGHT_TO_MAX) options.push({ to: 'taught', ...box, answer: now });
      const back = intoResume(field, now, resume);
      if (back) options.push(back);
    }
    const [destination, ...others] = options;
    return destination ? [{ id: `changed:${frameId}:${field.fieldId}`, label: field.label, destination, ...(others.length > 0 ? { others } : {}), changed: { was: field.outcome === 'filled' && put ? put : field.value!, now } }] : [];
  });
}
