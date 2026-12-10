import { describe, expect, it } from 'vitest';
import { scanDocument } from '../../../src/engine/scan';

// Lever's additional cards: a heading, then one question whose own label may be only an instruction.
const card = (heading: string, label: string, name: string) => `
<div class="section page-centered application-form" data-qa="additional-cards"><h4 data-qa="card-name">${heading}</h4><ul>
<li class="application-question custom-question"><div><div class="application-label full-width dropdown"><div class="text">${label}<span class="required">✱</span></div></div>
<div class="application-field full-width"><div class="application-dropdown"><select name="${name}">
<option value="">Select...</option><option>Careers Site</option><option>LinkedIn</option><option>Other</option></select></div></div></div></li></ul></div>`;

const keyOf = (html: string) => {
  document.body.innerHTML = `<ul><li class="application-question"><label><div class="application-label">Full name</div><div class="application-field"><input type="text" name="name"></div></label></li></ul>${html}`;
  const { contexts, classifications } = scanDocument(document);
  return classifications[contexts.findIndex((c) => c.control.el.tagName === 'SELECT')]!;
};

describe('a Lever card whose question is only "Please select one from the list below"', () => {
  it('takes the question from the card heading', () => {
    const c = keyOf(card('How did you learn about this job at Quillon Pumps?', 'Please select one from the list below', 'cards[a][field0]'));
    expect(c.fieldKey).toBe('jobIntention.howDidYouHear');
    expect(c.confidence).toBeGreaterThanOrEqual(0.75);
  });

  it('keeps its own label when that asks the question, under a heading that is only a title', () => {
    const c = keyOf(card('Tertiary education AU', 'How did you hear about us?', 'cards[b][field0]'));
    expect(c.fieldKey).toBe('jobIntention.howDidYouHear');
  });
});
