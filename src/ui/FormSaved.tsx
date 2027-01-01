// Under an empty box of a form file: what the applicant wrote before that answers it. It goes in when they press, never by
// itself, and what was written for another company says so.
import { useT } from '../i18n';
import { matchAnswers, type SavedAnswer } from '../library';
import { companyKey } from '../tracker/related';
import type { BoxAnswer } from '../wordForm';

export interface SavedFor {
  answer: SavedAnswer;
  /** The company it was written for, when the form does not name that one. */
  other: string | null;
}

const ASKS = /[?？]\s*$|^(?:why|what|how|describe|tell us|explain|please (?:tell|describe|explain|outline))\b|为什么|为何|如何|怎样|怎么|什么|请(?:简述|描述|谈谈|说明|介绍|列举)|理由|原因|优势|看法|规划|评价/i;

/** The best saved answer for a box, if it is one to write in. `about` is what the form says of itself. */
export function savedFor(box: BoxAnswer, library: readonly SavedAnswer[], about: string): SavedFor | null {
  if (library.length === 0 || box.options || box.row) return null;
  const form = companyKey(about);
  const matches = matchAnswers(box.label, library, { language: /\p{Script=Han}/u.test(box.label) ? 'zh' : 'en', limit: 6 })
    // 姓名 or 电话 is no question to write about, unless that very question was answered before.
    .filter((m) => (m.why === 'same' || box.long || ASKS.test(box.label)) && !(box.max && [...m.answer.answer].length > box.max))
    .map(({ answer }) => {
      const key = companyKey(answer.company);
      return { answer, other: answer.company && !(key.length >= 2 && form.includes(key)) ? answer.company : null };
    });
  return matches.find((m) => !m.other) ?? matches[0] ?? null;
}

const PREVIEW = 120;

export function FormSaved({ saved, classes: c, onUse }: { saved: SavedFor; classes: { row: string; note: string; button: string }; onUse: (text: string) => void }) {
  const t = useT();
  const { question, answer } = saved.answer;
  return (
    <div className={c.row}>
      <span className={c.note}>
        {t('wordForm.wrote', { question })} {answer.length > PREVIEW ? `${answer.slice(0, PREVIEW).trimEnd()}…` : answer}
        {saved.other ? <> {t('library.otherCompany', { company: saved.other })}</> : null}
      </span>
      <button type="button" className={c.button} aria-label={t('wordForm.useSaved', { question })} onClick={() => onUse(answer)}>
        {t('library.fill')}
      </button>
    </div>
  );
}

/** What the resume may have for a box the fill was not sure of. */
export function FormMaybe({ maybe, classes: c, onUse }: { maybe: { field: string; value: string }; classes: { row: string; note: string; button: string }; onUse: (text: string) => void }) {
  const t = useT();
  return (
    <div className={c.row}>
      <span className={c.note}>{t('wordForm.maybe', { field: maybe.field, value: maybe.value.length > PREVIEW ? `${maybe.value.slice(0, PREVIEW).trimEnd()}…` : maybe.value })}</span>
      <button type="button" className={c.button} aria-label={t('wordForm.useMaybe', { field: maybe.field })} onClick={() => onUse(maybe.value)}>
        {t('library.fill')}
      </button>
    </div>
  );
}
