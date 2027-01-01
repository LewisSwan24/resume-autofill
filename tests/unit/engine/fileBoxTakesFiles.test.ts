import { afterEach, expect, it } from 'vitest';
import { scanDocument } from '../../../src/engine/scan';

afterEach(() => document.body.replaceChildren());

const keyOf = (label: string, type: 'file' | 'text') => {
  document.body.innerHTML = `<form><div><label for="b">${label}</label><input id="b" type="${type}"></div></form>`;
  const c = scanDocument(document).classifications[0];
  return { key: c?.fieldKey ?? null, others: (c?.candidates ?? []).map((x) => x.fieldKey) };
};

it.each(['Employment reference (Optional)', 'Referee name', 'Visa', '学历', '身份证'])('a box for a file is never a box for words: %s', (label) => {
  const { key, others } = keyOf(label, 'file');
  for (const k of [key, ...others]) if (k) expect(k).toMatch(/^attachments\.|fileId$/);
});
it('a file still finds its place, and words theirs', () => {
  expect(keyOf('Cover letter', 'file').key).toBe('attachments.coverLetter');
  expect(keyOf('学历', 'text').key).not.toBeNull();
});
