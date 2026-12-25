// "Company, Location, I currently work here": a bare "Location" among the boxes of a job is where the job was, and among
// those of a degree where the school is. The home address belongs in neither. Pure.
import { getFieldKeyDef } from '../schema';
import type { FieldScores, SectionResult } from './classify';
import type { FieldContext } from './types';

const BARE = /^(?:location|city|town|city \/ town|place|城市|地点|所在地|所在城市|所在地点)$/i;
const HOME: ReadonlySet<string> = new Set(['basics.currentLocation', 'contact.addressCity']);
const PLACE_OF: Readonly<Record<string, string>> = { work: 'work.city', education: 'education.city' };
const SURE = 0.8;
/** Left for the applicant to look at. */
const UNSURE = 0.7;

const moduleOf = (key: string | undefined): string => key?.split('.')[0] ?? '';

export function settlePlacesByNeighbours(contexts: FieldContext[], scores: FieldScores[], sections: SectionResult[]): void {
  contexts.forEach((ctx, i) => {
    const top = scores[i]!.candidates[0];
    if (scores[i]!.neverFill || !top || !HOME.has(top.fieldKey)) return;
    if (!BARE.test((ctx.evidence[0]?.text ?? '').normalize('NFKC').replace(/[\s*:]+$/, '').trim())) return;
    if (sections[i]!.section === 'basics' || sections[i]!.section === 'contact') {
      if (!sections[i]!.inferred) return;
    }
    const near = (k: number): string => {
      const other = contexts[k];
      if (!other || other.sectionRoot !== ctx.sectionRoot || other.group?.key !== ctx.group?.key || other.group?.index !== ctx.group?.index) return '';
      const c = scores[k]!.candidates[0];
      return c && c.confidence >= UNSURE ? moduleOf(c.fieldKey) : '';
    };
    const before = near(i - 1);
    const place = PLACE_OF[before];
    if (!place) return;
    // "Company, Location" and then an e-mail is one line about someone; with the dates or the duties after it, a job's card.
    const inside = near(i + 1) === before || near(i + 2) === before;
    if (!inside) {
      for (const c of scores[i]!.candidates) c.confidence = Math.min(c.confidence, UNSURE);
      return;
    }
    scores[i]!.candidates = [{ fieldKey: place, confidence: SURE, weight: 1, score: SURE }, ...scores[i]!.candidates.filter((c) => !HOME.has(c.fieldKey) && c.fieldKey !== place)];
    sections[i] = { section: getFieldKeyDef(place)?.sections[0] ?? null, confidence: SURE, inferred: true };
  });
}
