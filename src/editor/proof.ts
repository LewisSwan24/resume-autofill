// Slips in the resume's own words, each with what it should be: names of tools written the wrong way, half-width marks
// between Chinese words, a word said twice, stray spaces, lines of one list that end differently. Pure.
import type { Resume } from '../schema';
import type { ProfileTarget } from './fieldTarget';
import type { ModuleName } from './modules';
import { getByPath, setByPath } from './mutations';

export type SlipKind = 'name' | 'mark' | 'twice' | 'space' | 'ending';
export interface Slip {
  id: string;
  kind: SlipKind;
  target: ProfileTarget;
  path: string;
  at: number;
  was: string;
  /** Empty when the words simply go. */
  is: string;
  /** The words around it. */
  before: string;
  after: string;
}

const MAX = 60;
const AROUND = 10;

/** Only names whose wrong spelling is no word of its own: excel, word, react and go are left alone. */
const NAMES =
  'JavaScript TypeScript GitHub GitLab MySQL PostgreSQL MongoDB Redis SQLite NoSQL GraphQL jQuery WebSocket WebGL WebAssembly PowerPoint WeChat LinkedIn YouTube TikTok AutoCAD SolidWorks MATLAB TensorFlow PyTorch NumPy SciPy OpenCV OpenAI ChatGPT DeepSeek Kubernetes RabbitMQ MyBatis PyCharm IntelliJ WordPress Shopify InDesign Photoshop SketchUp HTML CSS JSON XML SQL iOS macOS Linux Ubuntu Android KPI ROI CRM ERP SaaS LaTeX SPSS'.split(' ');
const PHRASES: readonly [RegExp, string][] = [
  [/node\s?\.?js/gi, 'Node.js'],
  [/vue\s?\.?js/gi, 'Vue.js'],
  [/next\.?js/gi, 'Next.js'],
  [/spring\s?boot/gi, 'Spring Boot'],
  [/power\s?bi/gi, 'Power BI'],
  [/scikit[-\s]learn/gi, 'scikit-learn'],
];
/** latex is also a material, and these are common in other words of a sentence written small. */
const ONLY_NEAR_TECH: ReadonlySet<string> = new Set(['LaTeX']);
const KNOWN = new Map(NAMES.filter((n) => !ONLY_NEAR_TECH.has(n)).map((n) => [n.toLowerCase(), n]));

const HAN = '\\p{Script=Han}';
const FULL: Readonly<Record<string, string>> = { ',': '，', ';': '；', ':': '：', '?': '？', '!': '！' };
const TWICE_FINE = new Set(['that', 'had', 'very', 'ha', 'bye', 'so']);

interface Found {
  kind: SlipKind;
  at: number;
  was: string;
  is: string;
}

/** Part of an address, a file name or a handle: written as it has to be. */
const inAddress = (text: string, at: number, end: number): boolean => {
  const from = Math.max(text.lastIndexOf(' ', at - 1), text.lastIndexOf('\n', at - 1)) + 1;
  const rest = text.slice(end).search(/[\s，。；、）)]/);
  const token = text.slice(from, rest === -1 ? undefined : end + rest);
  return /:\/\/|www\.|@|\.(?:com|cn|org|net|io|dev|au|edu|html?|css|json|js|ts|py|sql|xml)\b|[_\\]|\w\/\w+\//i.test(token) && !/^(?:node|vue|next)\.js/i.test(token);
};

function endings(text: string): Found | null {
  const lines = text.split('\n');
  const own = lines.map((l) => l.trimEnd()).filter((l) => l.trim().length >= 6);
  if (own.length < 3) return null;
  const stop = /[。.；;]$/;
  const closed = own.filter((l) => stop.test(l));
  // One way has to be clearly the habit before the other counts as a slip.
  if (closed.length === 0 || closed.length === own.length || Math.min(closed.length, own.length - closed.length) * 2 > own.length - 1) return null;
  const close = closed.length * 2 > own.length;
  const mark = closed.filter((l) => /。$/.test(l)).length * 2 >= closed.length ? '。' : closed.filter((l) => /\.$/.test(l)).length * 2 >= closed.length ? '.' : closed[0]!.slice(-1);
  const changed = lines.map((l) => {
    const line = l.trimEnd();
    if (line.trim().length < 6 || stop.test(line) === close) return l;
    if (close) return /[，,、：:！!？?…)）]$/.test(line) ? l : `${line}${mark}`;
    return /(?:etc|Inc|Ltd|Co)\.$|等[。.]$/i.test(line) ? l : line.replace(stop, '');
  });
  const is = changed.join('\n');
  return is === text ? null : { kind: 'ending', at: 0, was: text, is };
}

export function slipsInText(text: string): Found[] {
  const out: Found[] = [];
  const add = (f: Found) => {
    if (f.was !== f.is && !out.some((o) => f.at < o.at + o.was.length && o.at < f.at + f.was.length)) out.push(f);
  };
  for (const [re, is] of PHRASES) {
    for (const m of text.matchAll(re)) {
      const edge = /[A-Za-z0-9]/;
      if (edge.test(text[m.index - 1] ?? '') || edge.test(text[m.index + m[0].length] ?? '') || inAddress(text, m.index, m.index + m[0].length)) continue;
      add({ kind: 'name', at: m.index, was: m[0], is });
    }
  }
  for (const m of text.matchAll(/(?<![A-Za-z0-9.@/_-])[A-Za-z]{2,}(?![A-Za-z0-9@/_-]|\.[A-Za-z])/g)) {
    const is = KNOWN.get(m[0].toLowerCase());
    if (is && !inAddress(text, m.index, m.index + m[0].length)) add({ kind: 'name', at: m.index, was: m[0], is });
  }
  for (const m of text.matchAll(new RegExp(`(?<=${HAN})\\s?([,;:?!])\\s?(?=${HAN})`, 'gu'))) add({ kind: 'mark', at: m.index, was: m[0], is: FULL[m[1]!]! });
  // MySQL,做过: Chinese on one side only, in a text that is Chinese.
  if ((text.match(new RegExp(HAN, 'gu')) ?? []).length >= 6) {
    for (const m of text.matchAll(new RegExp(`(?<=${HAN})[,;](?=[A-Za-z])|(?<=[A-Za-z)])[,;](?=${HAN})`, 'gu'))) if (!inAddress(text, m.index, m.index + 1)) add({ kind: 'mark', at: m.index, was: m[0], is: FULL[m[0]]! });
  }
  for (const m of text.matchAll(/(?<=\S)[ ]+(?=[，。；：！？、])/g)) add({ kind: 'space', at: m.index, was: m[0], is: '' });
  for (const m of text.matchAll(new RegExp(`(?<=${HAN})\\(([^()\\n]{1,30})\\)`, 'gu'))) if (new RegExp(HAN, 'u').test(m[1]!)) add({ kind: 'mark', at: m.index, was: m[0], is: `（${m[1]}）` });
  for (const m of text.matchAll(/(?<![\w'-])([A-Za-z]{2,})[ ]+\1(?![\w'-])/gi)) if (!TWICE_FINE.has(m[1]!.toLowerCase())) add({ kind: 'twice', at: m.index, was: m[0], is: m[1]! });
  for (const m of text.matchAll(/的的|了了(?!解|如|事)|和和|是是|在在|并并|[，]{2,}|[。]{2}(?!。)|、、+/g)) add({ kind: 'twice', at: m.index, was: m[0], is: m[0][0]! });
  // 两个个项目, and not 个个都会.
  for (const m of text.matchAll(/(?<=[一二两三四五六七八九十几\d])个个/g)) add({ kind: 'twice', at: m.index, was: m[0], is: '个' });
  for (const m of text.matchAll(/(?<=\S)[ \u3000]{2,}(?=\S)/g)) add({ kind: 'space', at: m.index, was: m[0], is: ' ' });
  for (const m of text.matchAll(/(?<=[A-Za-z0-9)])[ ]+(?=[,.;:!?](?:\s|$))/g)) add({ kind: 'space', at: m.index, was: m[0], is: '' });
  return out.sort((a, b) => a.at - b.at);
}

const LISTS = ['work', 'projects', 'works', 'papers', 'training', 'campus', 'awards'] as const satisfies readonly ModuleName[];

interface Place {
  path: string;
  target: ProfileTarget;
  lines: boolean;
}

function places(resume: Resume): Place[] {
  const out: Place[] = [{ path: 'selfIntroduction', target: { module: 'about', field: 'selfIntroduction' }, lines: false }];
  for (const module of LISTS) {
    (resume[module] as readonly object[]).forEach((entry, i) => {
      if ('description' in entry) out.push({ path: `${module}.${i}.description`, target: { module, entry: i, field: 'description' }, lines: true });
    });
  }
  resume.skills.forEach((s, i) => {
    if (typeof s.name === 'string') out.push({ path: `skills.${i}.name`, target: { module: 'skills', entry: i, field: 'name' }, lines: false });
  });
  return out;
}

export function slipsIn(resume: Resume): Slip[] {
  const out: Slip[] = [];
  for (const { path, target, lines } of places(resume)) {
    const text = getByPath(resume, path);
    if (typeof text !== 'string' || !text.trim()) continue;
    const ending = lines ? endings(text) : null;
    for (const f of [...slipsInText(text), ...(ending ? [ending] : [])]) {
      const whole = f.kind === 'ending';
      out.push({
        ...f,
        id: `${path}:${f.kind}:${f.at}`,
        path,
        target,
        before: whole ? '' : text.slice(Math.max(0, f.at - AROUND), f.at).replace(/^.*\n/s, ''),
        after: whole ? '' : text.slice(f.at + f.was.length, f.at + f.was.length + AROUND).replace(/\n.*$/s, ''),
      });
      if (out.length === MAX) return out;
    }
  }
  return out;
}

/** The slip put right; the same resume when the words are no longer there. */
export function mend(resume: Resume, slip: Slip): Resume {
  const text = getByPath(resume, slip.path);
  if (typeof text !== 'string' || text.slice(slip.at, slip.at + slip.was.length) !== slip.was) return resume;
  return setByPath(resume, slip.path, text.slice(0, slip.at) + slip.is + text.slice(slip.at + slip.was.length));
}

export function mendAll(resume: Resume, slips: readonly Slip[]): Resume {
  // From the back, so that places still count; line endings go last, on the text as it is by then.
  const small = slips.filter((s) => s.kind !== 'ending').sort((a, b) => (a.path === b.path ? b.at - a.at : a.path < b.path ? -1 : 1));
  let next = small.reduce(mend, resume);
  for (const s of slips.filter((x) => x.kind === 'ending')) {
    const text = getByPath(next, s.path);
    const fresh = typeof text === 'string' ? endings(text) : null;
    if (fresh) next = setByPath(next, s.path, fresh.is);
  }
  return next;
}
