// Reads the job a tab describes. Every frame is asked, since many careers sites show the job in an iframe; the fullest
// answer of the site itself or of a recruiting system wins, and the address and title are the tab's own.
import { linksOfPage, trustedFrame } from '../answers/frameLinks';
import type { FrameJobPage } from '../answers/jobPage';
import { sendToFrame } from '../messaging';
import { listFrameIds, withTimeout } from './frames';

const JOB_TIMEOUT_MS = 4_000;

const isAnswer = (x: unknown): x is FrameJobPage =>
  typeof x === 'object' && x !== null && typeof (x as FrameJobPage).url === 'string' && typeof (x as FrameJobPage).title === 'string';

export async function readTabJob(tabId: number): Promise<FrameJobPage | null> {
  const frames = await listFrameIds(tabId);
  const answers = await Promise.all(
    frames.slice(0, 20).map((frameId) =>
      withTimeout(sendToFrame(tabId, frameId, { type: 'frame:jobPage' }), JOB_TIMEOUT_MS).then(
        (answer: unknown) => (isAnswer(answer) ? { frameId, answer } : null),
        () => null,
      ),
    ),
  );
  const top = answers.find((a) => a?.frameId === 0)?.answer;
  if (!top) return null;
  const jobs = answers.flatMap((a) => (a?.answer.job && (a.frameId === 0 || trustedFrame(a.answer.url, top.url)) ? [a.answer.job] : []));
  const best = jobs.sort((a, b) => Number(b.position !== '') - Number(a.position !== '') || b.text.length - a.text.length)[0] ?? null;
  const listOf = (answer: FrameJobPage) => ({ url: answer.url, links: Array.isArray(answer.links) ? answer.links : [] });
  const safe = linksOfPage(listOf(top), answers.flatMap((a) => (a && a.frameId !== 0 ? [listOf(a.answer)] : [])));
  return { url: top.url, title: top.title, job: best, ...(safe.length > 0 ? { links: safe } : {}), sent: answers.some((a) => a?.answer.sent === true) };
}
