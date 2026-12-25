// How a degree went, on a line of its own under it: "GPA：3.7/4.0，专业前 10%", "WAM: 78", "Rank 5/120". Pure.
import { check } from './entries';
import type { DraftField } from './types';

const GPA = /(?:GPA|绩点)\s*(?:为|是|[:：])?\s*(\d(?:\.\d{1,3})?)(?![\d.%])\s*(?:[(（]?\s*(?:[/／]|out of|满分)\s*(\d{1,3}(?:\.\d)?)\s*(?:分制)?[)）]?)?/i;
const AVERAGE = /(?:\bWAM\b|加权平均分?|加权均分|平均分|均分|平均成绩|average mark)\s*(?:为|是|[:：])?\s*(\d{2,3}(?:\.\d{1,2})?)(?![\d.])/i;
const SHARE = /(?:专业|年级|班级|综合|成绩)?(?:排名)?\s*[:：]?\s*(前\s*\d{1,2}(?:\.\d)?\s*[%％])|\b(top\s*\d{1,2}(?:\.\d)?\s*%)/i;
const PLACE = /(?:排名|名次|\brank(?:ed|ing)?\b)\s*[:：]?\s*(?:第\s*)?(\d{1,4}\s*[/／]\s*\d{1,5})/i;

/** Null when the line says nothing of the kind. */
export function marksOn(text: string, prefix: string, line: number): DraftField[] | null {
  const out: DraftField[] = [];
  const gpa = GPA.exec(text);
  if (gpa) {
    out.push(check(`${prefix}.gpa`, gpa[1]!, line));
    if (gpa[2] && Number(gpa[2]) >= Number(gpa[1])) out.push(check(`${prefix}.gpaScale`, gpa[2], line));
  }
  const average = AVERAGE.exec(text);
  if (average && Number(average[1]) <= 100) out.push(check(`${prefix}.averageMark`, average[1]!, line));
  const place = PLACE.exec(text);
  const share = place ? null : SHARE.exec(text);
  const rank = (place?.[1] ?? share?.[1] ?? share?.[2])?.replace(/\s+/g, '');
  if (rank) out.push(check(`${prefix}.ranking`, /^top/i.test(rank) ? rank.replace(/^top/i, 'Top ') : rank, line));
  return out.length > 0 ? out : null;
}
