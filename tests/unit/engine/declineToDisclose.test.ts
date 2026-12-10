import { describe, expect, it } from 'vitest';
import type { FillIntent } from '../../../src/drivers/types';
import type { Control, OptionInfo } from '../../../src/engine/types';
import { toIntent } from '../../../src/engine/values';
import { getFieldKeyDef } from '../../../src/schema/fieldKeys';

// Option lists as a Greenhouse board's diversity questions give them: every one ends in "Decline to disclose".
const QUESTIONS: Record<string, string[]> = {
  'diversity.genderIdentity': ['Man', 'Woman', 'Non-Binary, Non-Conforming', 'Self-Describe', 'Decline to disclose'],
  'diversity.disability': [
    'I have a disability that affects me mentally', 'I have a disability that affects me physically',
    'I do not identify as someone with a disability', 'Self-describe', 'Decline to disclose',
  ],
  'diversity.veteran': ['I am not a Veteran', 'I identify as a Veteran', 'Self-describe', 'Decline to disclose'],
};

const control = (multiple: boolean): Control => ({
  id: 'c1', el: document.createElement('input'), kind: 'select', lib: 'native', multiple,
});

function picked(i: FillIntent | null, options: OptionInfo[]): string {
  const m = i?.kind === 'choice' ? i.match(options) : i?.kind === 'multi' ? i.items[0]?.match(options) : undefined;
  if (!m) throw new Error(`no choice: ${JSON.stringify(i)}`);
  return m.status === 'matched' ? options[m.index]!.label : m.status;
}

describe('a diversity question answered by declining', () => {
  for (const [key, labels] of Object.entries(QUESTIONS)) {
    for (const multiple of [false, true]) {
      it(`${key} (${multiple ? 'several may be picked' : 'one pick'}) takes "Decline to disclose"`, () => {
        const options = labels.map((label) => ({ label }));
        const i = toIntent(getFieldKeyDef(key)!, 'prefer_not_to_say', control(multiple), 'en-AU', {});
        expect(picked(i, options)).toBe('Decline to disclose');
      });
    }
  }
});
