// Making a resume fit its page: the least tightening of spacing and size that does it, tried on the drawn preview itself.
import { LAYOUT_SECTIONS, LAYOUT_SIZES, type LayoutSection, type ResumeLayout } from '../schema/layout';
import { PAGE, layoutVars } from './renderHtml';

type Tightness = Pick<ResumeLayout, 'size' | 'spacing'>;

const innerHeight = PAGE.height - PAGE.margin * 2;
/** Printing breaks a little earlier than the screen: an entry never starts on the last line. */
const SPARE = 12;

/** From how it is now to as tight as it goes. Spacing gives way before size, which is what is read. */
export function tighterSteps(from: Tightness): Tightness[] {
  const [size, spacing] = [LAYOUT_SIZES.indexOf(from.size), LAYOUT_SIZES.indexOf(from.spacing)];
  const steps: { step: Tightness; cost: number }[] = [];
  for (let s = size; s >= 0; s -= 1) {
    for (let p = spacing; p >= 0; p -= 1) steps.push({ step: { size: LAYOUT_SIZES[s]!, spacing: LAYOUT_SIZES[p]! }, cost: (size - s) * 1.5 + (spacing - p) });
  }
  return steps.sort((a, b) => a.cost - b.cost).map((x) => x.step);
}

export interface FitResult {
  /** Null: not even the tightest one fits. */
  step: Tightness | null;
  /** The parts that take the most room, the longest first. */
  longest: LayoutSection[];
}

export function fitToPages(doc: Document, layout: ResumeLayout, pages: number): FitResult {
  const root = doc.documentElement;
  const before = root.getAttribute('style');
  const room = pages * innerHeight + PAGE.margin * 2 - SPARE;
  try {
    for (const step of tighterSteps(layout)) {
      for (const [name, value] of Object.entries(layoutVars({ ...layout, ...step }))) root.style.setProperty(name, value);
      if (doc.body.getBoundingClientRect().height <= room) return { step, longest: [] };
    }
    const longest = LAYOUT_SECTIONS.map((id) => ({ id, height: doc.querySelector(`.s-${id}`)?.getBoundingClientRect().height ?? 0 }))
      .filter((s) => s.height > 0)
      .sort((a, b) => b.height - a.height)
      .slice(0, 2)
      .map((s) => s.id);
    return { step: null, longest };
  } finally {
    if (before === null) root.removeAttribute('style');
    else root.setAttribute('style', before);
  }
}
