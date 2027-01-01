// What each box of a Word form gets. The form is rebuilt as a plain web form in a document nobody sees, and the same rules
// that fill a page fill it, with the same caution: what a page would leave for the applicant is left here too.
import { isOtherPersonHeading } from '../dictionary/fields';
import { fieldKeyLabel, planFill, type FillPlan } from '../engine/plan';
import { scanDocument } from '../engine/scan';
import type { FieldReport } from '../engine/types';
import type { Resume } from '../schema';
import { toSimplified } from '../dictionary/normalize';
import { relativePrinted } from '../engine/relativeAsked';
import { historyRows } from './history';
import { listOf, type FormBlock, type FormBox, type WordForm } from './read';

type FieldOutcome = FieldReport['outcome'];

export interface BoxAnswer {
  id: string;
  label: string;
  /** The heading it stands under. */
  part: string | null;
  /** Which line of a list, from 1. */
  row?: number;
  options?: string[];
  long?: boolean;
  max?: number;
  /** What to write, or the option to tick. Empty when it is for the applicant. */
  value: string;
  /** At the start of a list: how many entries of the resume have no line in it. */
  more?: number;
  /** Why it is empty. */
  left?: FieldOutcome;
  /** What the engine made of an empty box, to tell where an answer typed into it could be kept. */
  report?: FieldReport;
  /** For an empty box the engine was not sure of: what it may ask for, and what the resume has. For the person to press. */
  maybe?: { field: string; value: string };
  /** What the engine took the box for, filled or not. */
  fieldKey?: FieldReport['fieldKey'];
}

const numbers = (text: string): number[] => (text.match(/\d+/g) ?? []).map(Number);

/** A date, a month, or two of them, the way the form's own language writes them: 15/03/2002 and 07/2024, or 2002.03.15. */
function inStyle(value: string, label: string): string {
  if (!/^\d{4}[.-]\d{2}(?:[.-]\d{2})?(?:\s*-\s*(?:\d{4}[.-]\d{2}(?:[.-]\d{2})?|present|至今))?$/i.test(value) || /[ymd]{2,4}\s*[-/.]\s*[ymd]{2}|\d{4}\s*[-/.]/i.test(label)) return value;
  const chinese = /[\u3400-\u9fff]/.test(once(label));
  return value.replace(/(\d{4})[.-](\d{2})(?:[.-](\d{2})(?!\d))?/g, (_, y: string, m: string, d?: string) => (chinese ? [y, m, d].filter(Boolean).join('.') : [d, m, y].filter(Boolean).join('/')));
}

/** 2020.09-2024.06 as 2020年9月 至 2024年6月, for a box that has 年 and 月 printed in it. */
function inShape(value: string, box: FormBox): string {
  if (!box.date) return inStyle(value, box.label);
  const n = numbers(value);
  const at = (i: number): string => `${n[i]}年${n[i + 1]}月`;
  if (box.date === 'span') {
    const open = /至今|今|present|now/i.test(value);
    if (n.length === 4) return `${at(0)}至${at(2)}`;
    if (n.length === 6) return `${at(0)}至${at(3)}`;
    return open && n.length >= 2 ? `${at(0)}至今` : value;
  }
  if (n.length < 2) return value;
  return box.date === 'day' && n.length >= 3 ? `${at(0)}${n[2]}日` : box.date === 'month' ? at(0) : value;
}

/** Only 出生年月 and its like want no day. */
const hintFor = (box: FormBox): string | null => (box.date === 'day' ? 'YYYY-MM-DD' : box.date === 'month' || (!box.date && /年月$/.test(box.label)) ? 'YYYY.MM' : null);

/** 时间 Period, 姓名 Name: said twice, and the first language says it all. */
const once = (label: string): string => /^([A-Za-z][A-Za-z .,'/&()-]*[A-Za-z.)]) ?[（(]?[\u3400-\u9fff][\u3400-\u9fff（）()/、 ]*$/.exec(label)?.[1] ?? /^([\u3400-\u9fff（）/、]{2,}) ?[A-Za-z][A-Za-z ,.'/&()-]*$/.exec(label)?.[1] ?? label;

/**
 * A paper form that opens with "Full name" asks whose form it is, which a web page may not. The name of the paper
 * ("Supplementary Questionnaire") says nothing about that, so its first part gets a heading that does.
 */
function ownPart(blocks: readonly FormBlock[]): FormBlock | null {
  const first = blocks.findIndex((b) => b.kind !== 'heading');
  const block = blocks[first];
  if (block?.kind !== 'box') return null;
  const chinese = /^(?:中文)?姓\s*名$|^(?:申请人|应聘人|求职者|报名人)$/.test(once(block.box.label));
  if (!chinese && !/^(?:full |legal |full legal |your )?name(?: in full)?$/i.test(block.box.label)) return null;
  const said = blocks.slice(0, first).map((b) => (b.kind === 'heading' ? b.text : ''));
  if (said.some((text) => isOtherPersonHeading(text) || /\b(?:refer|nominat|recommend|guarant|employer|manager|parent|guardian|student'?s?)/i.test(text))) return null;
  // 登记表 is said of visitors and parents too: the paper has to be one that an applicant fills in.
  if (chinese && (!said.some((text) => /应聘|求职|报名|申请|入职|个人|履历|简历|职位|岗位|登记表/.test(text)) || said.some((text) => /推荐|介绍|证明|担保|保证|联系人|家长|家属|亲属|配偶|监护|主管|领导|面试官|考官|访客|来访|会议|单位信息|客户|他人/.test(text)))) return null;
  return blocks[first - 1] ?? null;
}

function rebuild(form: WordForm): Document {
  const paper = form.blocks[0]?.kind === 'heading' ? form.blocks[0].text : '';
  const doc = document.implementation.createHTMLDocument(paper);
  const root = doc.createElement('form');
  doc.body.append(root);
  let part: HTMLElement = root;
  const input = (box: FormBox): HTMLElement => {
    if (box.options) {
      const select = doc.createElement('select');
      select.append(doc.createElement('option'));
      for (const o of box.options) {
        const option = doc.createElement('option');
        option.textContent = o;
        option.value = o;
        select.append(option);
      }
      return select;
    }
    const el = doc.createElement(box.long ? 'textarea' : 'input');
    const hint = hintFor(box);
    if (hint) el.setAttribute('placeholder', hint);
    if (box.max) el.setAttribute('maxlength', String(box.max));
    return el;
  };
  const own = ownPart(form.blocks);
  const ofAChild = form.blocks.some((b) => /幼儿|儿童|孩子|学生姓名|监护|家长|\bchild|\bpupil/i.test(b.kind === 'heading' ? b.text : b.kind === 'box' ? b.box.label : ''));
  let over = '';
  for (const [at, block] of form.blocks.entries()) {
    if (block.kind === 'heading') {
      const next = form.blocks[at + 1];
      part = doc.createElement('section');
      over = block.text;
      if (block.text) {
        const h = doc.createElement('h3');
        h.textContent = own?.kind === 'heading' && block.text === own.text ? (/[\u3400-\u9fff]/.test(block.text) ? '个人信息' : 'Personal details') : /^经历$/.test(toSimplified(block.text)) && next?.kind === 'rows' && next.heads.some((x) => /公司|单位/.test(toSimplified(x))) ? '工作经历' : once(block.text);
        part.append(h);
      }
      root.append(part);
    } else if (block.kind === 'box') {
      const line = doc.createElement('div');
      const label = doc.createElement('label');
      const el = input(block.box);
      el.id = block.box.id;
      label.htmlFor = el.id;
      label.textContent = own && block.box === form.boxes[0] && /[\u3400-\u9fff]/.test(block.box.label) ? '姓名' : once(block.box.label);
      line.append(label, el);
      part.append(line);
    } else {
      const table = doc.createElement('table');
      // 父亲 and 母亲 printed at the start of the lines, under 父母及配偶情况 or nothing at all: the family, in a part of its own.
      const isFamily = !ofAChild && !/家庭|紧急|推荐|证明|family|emergency|refer/i.test(over) && block.heads.some((h) => /^(?:姓\s*名|(?:full )?name)$/i.test(once(h))) && block.rows.some((row) => row.some((c) => typeof c === 'string' && relativePrinted(c) !== null));
      if (isFamily) {
        part = doc.createElement('section');
        const h = doc.createElement('h3');
        h.textContent = /[\u3400-\u9fff]/.test(block.heads.join('')) ? '家庭成员' : 'Family members';
        part.append(h);
        root.append(part);
      }
      const head = doc.createElement('tr');
      for (const text of block.heads) {
        const th = doc.createElement('th');
        // 时间 over a list of schools or jobs is from when to when.
        const plain = toSimplified(once(text));
        // 公司名稱 and 職稱 on a form from Taiwan: the post, not a rank.
        const said = /^职称$/.test(plain) && block.heads.some((x) => /公司|单位/.test(toSimplified(x))) && !block.heads.some((x) => /职务|职位|岗位/.test(toSimplified(x))) && !/推荐|证明|家庭/.test(over) ? '职位' : once(text);
        th.textContent = /^(?:时间|日期)$/.test(said) && /^(?:教育|工作)经历$/.test(listOf(block.heads)) ? '起止时间' : said;
        head.append(th);
      }
      const thead = doc.createElement('thead');
      thead.append(head);
      const body = doc.createElement('tbody');
      for (const row of block.rows) {
        const tr = doc.createElement('tr');
        for (const c of row) {
          const td = doc.createElement('td');
          if (typeof c === 'string') td.textContent = c;
          else {
            const el = input(c);
            el.id = c.id;
            td.append(el);
          }
          tr.append(td);
        }
        body.append(tr);
      }
      table.append(thead, body);
      part.append(table);
      if (isFamily) {
        // What comes next stands under the heading it had.
        part = doc.createElement('section');
        const h = doc.createElement('h3');
        h.textContent = over;
        if (over) part.append(h);
        root.append(part);
      }
    }
  }
  return doc;
}

const ABOUT_OTHERS = /^(?:family|emergencyContact|referees|attachments|diversity)\.|^work\.reference/;
/** Whether the words of a box themselves point at the field: "Thu" and 岗位 may be anything. */
function pointsAt(label: string, key: string): boolean {
  const said = toSimplified(label);
  if (/^contact\./.test(key)) return /电话|手机|邮|地址|住址|联系方式|\b(?:tel|phone|mobile|cell|e-?mail|address|suburb|postcode)\b/i.test(said) && !/联系人|\bperson\b/i.test(said);
  if (/^(?:work|education|projects|campus|training)\./.test(key)) return !/隶属|目标|意向|应聘|实习单位|用人|接收/.test(said) && /现|目前|当前|最近|上一|前(?:一|任|雇主|单位|公司)|原(?:单位|公司)|工作单位|毕业|\b(?:current|present|last|previous|former|latest|most recent)\b/i.test(said);
  return /[\u3400-\u9fff]/.test(said) || said.replace(/[^A-Za-z]/g, '').length > 6;
}

export function answersFor(form: WordForm, resume: Resume, opts: NonNullable<Parameters<typeof planFill>[4]> = {}): BoxAnswer[] {
  const doc = rebuild(form);
  const { contexts, classifications } = scanDocument(doc);
  const plan: FillPlan = planFill(contexts, classifications, resume, {}, opts);
  // The doubtful boxes again, as if there were no doubt. Never somebody else's: whose number it is, is what was in doubt.
  const doubtful = new Set(plan.reports.filter((r) => r.outcome === 'needs_review' && r.fieldKey && !ABOUT_OTHERS.test(r.fieldKey)).map((r) => r.fieldId));
  const maybe = new Map<string, { field: string; value: string }>();
  if (doubtful.size > 0) {
    const sure = classifications.map((cls, i) => (cls.fieldKey && doubtful.has(contexts[i]!.control.id) ? { ...cls, confidence: 1 } : cls));
    for (const step of planFill(contexts, sure, resume, {}, opts).steps) {
      const at = contexts.find((c) => c.control.id === step.fieldId);
      if (at && doubtful.has(step.fieldId) && step.intent.kind === 'text' && step.intent.text.trim() && step.fieldKey) maybe.set(at.control.el.id, { field: fieldKeyLabel(step.fieldKey, resume.locale), value: step.intent.text });
    }
  }
  const byBox = new Map<string, { value: string; left?: FieldOutcome; report?: FieldReport }>();
  const keys = new Map<string, FieldReport['fieldKey']>();
  contexts.forEach((c, i) => {
    const step = plan.steps.find((s) => s.fieldId === c.control.id);
    const report = plan.reports.find((r) => r.fieldId === c.control.id);
    const id = c.control.el.id;
    const key = step?.fieldKey ?? report?.fieldKey ?? classifications[i]?.fieldKey;
    if (key) keys.set(id, key);
    if (!step) return void byBox.set(id, { value: '', left: report?.outcome ?? 'unmatched', ...(report ? { report } : {}) });
    const { intent } = step;
    if (intent.kind === 'text') return void byBox.set(id, { value: intent.text });
    if (intent.kind === 'choice') {
      const options = [...(c.control.el as HTMLSelectElement).options ?? []].slice(1).map((o) => ({ label: o.textContent ?? '', value: o.value }));
      const hit = options.length > 0 ? intent.match(options) : null;
      return void byBox.set(id, hit?.status === 'matched' ? { value: options[hit.index]!.label } : options.length > 0 ? { value: '', left: 'no_option' } : { value: intent.display });
    }
    byBox.set(id, { value: '', left: 'unmatched' });
  });

  const out: BoxAnswer[] = [];
  let part: string | null = null;
  const add = (box: FormBox, row?: number, told?: string, more = 0): void => {
    const got = told !== undefined ? { value: told } : (byBox.get(box.id) ?? { value: '', left: 'unmatched' as const });
    let value = box.options ? got.value : inShape(got.value, box);
    // Cut short it would say something else.
    if (box.max && [...value].length > box.max) value = '';
    out.push({
      id: box.id, label: box.label, part, value,
      ...(value ? {} : { left: ('left' in got && got.left) || 'no_data' }), ...('report' in got && got.report ? { report: got.report } : {}), ...(keys.get(box.id) ? { fieldKey: keys.get(box.id) } : {}), ...(!value && !box.options && !row && keys.get(box.id) && pointsAt(box.label, keys.get(box.id)!) && maybe.has(box.id) ? { maybe: { field: maybe.get(box.id)!.field, value: inShape(maybe.get(box.id)!.value, box) } } : {}), ...(row ? { row } : {}), ...(more > 0 ? { more } : {}), ...(box.options ? { options: box.options } : {}), ...(box.long ? { long: true } : {}), ...(box.max ? { max: box.max } : {}),
    });
  };
  for (const block of form.blocks) {
    if (block.kind === 'heading') part = block.text || null;
    else if (block.kind === 'box') add(block.box);
    else {
      // Lines with something printed in them have an order of their own.
      const open = block.rows.every((row) => row.every((c, k) => typeof c !== 'string' || /序号|^No\.?$/i.test(block.heads[k] ?? '')));
      const both = open ? historyRows(block.heads.map(once), part && once(part), block.rows.length, resume) : null;
      const about = `${part ?? ''} ${listOf(block.heads)}`;
      const held = /教育|学习|education/i.test(about) ? resume.education : /工作|实习|employment|work/i.test(about) ? resume.work : /家庭|family/i.test(about) ? resume.family : [];
      let more = both ? both.more : held.length - block.rows.length;
      block.rows.forEach((row, i) => row.forEach((c, k) => {
        if (typeof c === 'string') return;
        add(c, i + 1, both ? (both.lines[i]?.[k] ?? '') : undefined, more);
        more = 0;
      }));
    }
  }
  return out;
}
