// Which fields the applicant's fills found empty in the resume, on this computer only.
import { browser } from 'wxt/browser';
import { noteGaps, readMetGaps, type MetGaps } from '../editor/gaps';
import type { FieldReport } from '../engine/types';

export const MET_GAPS_KEY = 'metGaps';

export const loadMetGaps = async (): Promise<MetGaps> => readMetGaps((await browser.storage.local.get(MET_GAPS_KEY))[MET_GAPS_KEY]);

export async function addMetGaps(fields: readonly FieldReport[]): Promise<void> {
  const met = await loadMetGaps();
  const next = noteGaps(met, fields, Date.now());
  if (next !== met) await browser.storage.local.set({ [MET_GAPS_KEY]: next });
}
