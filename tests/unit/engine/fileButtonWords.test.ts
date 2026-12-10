import { describe, expect, it } from 'vitest';
import { scanDocument } from '../../../src/engine/scan';

// Greenhouse's upload boxes: a group named by its heading, and an "Attach" button labelling the file input.
const upload = (id: string, heading: string) => `
<div role="group" aria-labelledby="upload-label-${id}"><div id="upload-label-${id}">${heading}</div>
  <div><button type="button">Attach</button><label for="${id}">Attach</label><input id="${id}" type="file" accept=".pdf,.doc,.docx"></div>
</div>`;

const keyOf = (html: string, id: string) => {
  document.body.innerHTML = html;
  const { contexts, classifications } = scanDocument(document);
  const i = contexts.findIndex((c) => c.control.el.id === id);
  if (i < 0) throw new Error(`no control #${id}`);
  return classifications[i]!.fieldKey;
};

describe('an upload box named only "Attach", under its own heading', () => {
  it('under "Resume/CV" takes the resume', () => {
    expect(keyOf(upload('resume', 'Resume/CV'), 'resume')).toBe('attachments.resume');
  });

  it('under "Cover Letter" is not a portfolio: the resume keeps no cover letter, so nothing goes in', () => {
    expect(keyOf(upload('resume', 'Resume/CV') + upload('cover_letter', 'Cover Letter'), 'cover_letter')).not.toBe('attachments.portfolio');
  });

  it('under "Portfolio" still takes the portfolio', () => {
    expect(keyOf(upload('work', 'Portfolio'), 'work')).toBe('attachments.portfolio');
  });
});

describe('a file picker that says "Choose file or drag and drop here"', () => {
  it('is named by its heading alone: a photo box is a photo, sure enough to fill', () => {
    document.body.innerHTML = `<span id="h">Photo (Optional)</span>
<div><label role="button" for="p" id="d">Choose file</label> <span>or drag and drop here</span></div>
<input id="p" type="file" aria-labelledby="h d" accept=".jpg">`;
    const [c] = scanDocument(document).classifications;
    expect(c!.fieldKey).toBe('attachments.photo');
    expect(c!.confidence).toBeGreaterThanOrEqual(0.75);
  });
});
