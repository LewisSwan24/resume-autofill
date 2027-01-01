// What a Word form asks: 应聘登记表, an application form sent by mail. Its tables and lines come out as headings, boxes with
// a label, and rows of a list, each knowing where in the file its answer goes. Reading the same file twice gives the same
// boxes under the same ids, which is how an answer finds its way back. Pure DOM, nothing is shown.
import { BOX, W, isW, kid, lettersOf, paragraphText, wAttr } from './paragraph';

export type Place =
  | { kind: 'cell'; cell: Element }
  | { kind: 'range'; p: Element; start: number; end: number }
  | { kind: 'ticks'; options: { p: Element; at: number }[] }
  /** Boxes of a PDF: those that take the answer, or one to tick for each option. `values` is what a list writes for each option. */
  | { kind: 'field'; ids: string[]; ticks?: string[]; values?: string[] };

/** 年 月 日 printed in the box: the answer takes the same shape. */
export type DateShape = 'day' | 'month' | 'span';

export interface FormBox {
  id: string;
  label: string;
  place: Place;
  /** The words beside each box to tick. */
  options?: string[];
  date?: DateShape;
  /** Room for more than a line. */
  long?: boolean;
  /** The most letters it takes. */
  max?: number;
}

export type FormBlock =
  /** With no text: a new part that has no name. */
  | { kind: 'heading'; text: string }
  | { kind: 'box'; box: FormBox }
  | { kind: 'rows'; heads: string[]; rows: (FormBox | string)[][] };

export interface WordForm {
  blocks: FormBlock[];
  boxes: FormBox[];
  /** The cell a photo belongs in. */
  photo?: Element;
}

const BLANK = /^[\s_＿\u2000-\u200b\u3000/／\\-]*$/;
/** Word's own grey words in a box nobody has typed in. */
const PROMPT = /^(?:(?:单击|点击|點擊|按一下)(?:或点击|或點選)?(?:此处|这里|此處)?.{0,12}|click (?:or tap )?(?:here )?to enter.{0,12}|choose an item\.?|选择一项。?|[(（]?(?:必填|选填|请填写|请输入|此处填写)[)）]?)$/i;
const PHOTO = /^(?:(?:请)?(?:粘贴|贴|插入|上传)?(?:处)?(?:本人)?(?:近期|近照|电子)?(?:免冠)?(?:彩色)?(?:[一二两12]寸)?(?:免冠|彩色|证件|登记|标准|正面)*(?:照片?|相片|近照)(?:粘贴)?处?|(?:passport )?photo(?:graph)?(?: here)?)(?:[(（].{0,20}[)）])?$/i;
export const SIGNATURE = /签名|签字|签章|盖章|承诺人|填表人|申请人确认|\bsign(?:ed|ature)?\b/i;
/** 年月日 and 年月至年月日, once the room between them is taken out. */
const DATE_SHAPE = /^年月日?$/;
const SPAN_SHAPE = /^年月日?(?:至|到|[-—–~～]{1,4})年?月?日?$/;
const NUMBERED = /^\s*(?:[一二三四五六七八九十]{1,3}\s*[、.．]|[(（][一二三四五六七八九十\d]{1,2}[)）]|\d{1,2}\s*[、.．])\s*/;

const tidy = (text: string): string => {
  const t = text.replace(/[\s\u200b]+/g, ' ').trim();
  // 姓  名, 籍 贯, and 教育经历 written down the side one letter a line.
  return /^(?:[㐀-鿿（）()、/／:：] ?)+$/.test(t) ? t.replace(/ /g, '') : t;
};
export const labelOf = (text: string): string => tidy(text.slice(0, 500)).replace(NUMBERED, '').replace(/[\s:：*＊]+$/, '').trim();
function dateShape(text: string): DateShape | undefined {
  if (text.length > 120) return undefined;
  const bare = text.replace(/[\s_＿]/g, '');
  return SPAN_SHAPE.test(bare) ? 'span' : DATE_SHAPE.test(bare) ? (bare.endsWith('日') ? 'day' : 'month') : undefined;
}

/** "Yes / No" printed in the box, one of them to be kept. */
const EITHER = /^(是|有|男|已婚|能|可以|yes|male)\s*[/／]\s*(否|无|女|未婚|不能|不可以|no|female)$/i;
const either = (text: string): string[] | undefined => (text.length > 40 ? undefined : EITHER.exec(tidy(text).replace(/^[(（]|[)）]$/g, ''))?.slice(1, 3));
/** What stands printed in an empty box: the shape of a date, or the two answers to choose from. */
function printed(text: string): Partial<FormBox> {
  const date = dateShape(text);
  const options = either(text);
  return { ...(date ? { date } : {}), ...(options ? { options } : {}) };
}

/** What a list with no heading is a list of, by its columns. */
export function listOf(heads: readonly string[]): string {
  const some = (re: RegExp): boolean => heads.some((h) => re.test(h));
  const school = some(/学校|院校|school|universit|institution/i);
  const job = some(/单位|公司|雇主|employer|company|organi[sz]ation/i) && some(/职务|职位|岗位|position|title|role/i);
  if (some(/^(?:称谓|关系|与本人关系|relationship)/i)) return some(/推荐|证明/) ? '推荐人' : some(/姓名/) ? '家庭成员' : '';
  if (school && !job) return some(/[\u4e00-\u9fff]/) ? '教育经历' : 'Education';
  // Somebody's phone makes it a list of referees, unless it asks when and why the job ended.
  if (job && !school && (!some(/姓名|name|phone|电话|学习/i) || some(/离职|任职(?:时间|起止|期)|reason for leaving|duties/i))) return some(/[\u4e00-\u9fff]/) ? '工作经历' : 'Employment history';
  return '';
}

/** 应聘人员登记表, "Application form": what the paper is called. */
const FORM_NAME = /(?:登记|报名|申请|信息|情况|应聘|履历|简历|求职|入职)(?:登记|信息)?表$|\b(?:application|registration|information) form$/i;

/** A part or a box that the employer or a school fills in after the form comes back. */
export const FOR_THE_OFFICE = /(?:for )?(?:office|official|internal|hr|company|employer|staff) use(?: only)?|to be completed by (?:the )?(?:hr|human resources|company|employer|interviewer|office)|(?:以下|此栏|本栏|此部分).{0,8}由.{0,14}(?:填写|填寫)|(?:公司|单位|人事部?|人力资源部?|面试官|招聘部门|用人部门)(?:专用|填写)|公司專用|(?:审核|审查|审批|复核|面试|录用|用人部门|用人单位|人事部门|人力资源部|学校|院系|主管部门)[^，。]{0,8}意见$/i;

export const ONE_OF_SEVERAL = /(?:\d|[一二三])$|^(?:first|second|third|第[一二三])/i;

/** A line that asks something is short. Longer ones are what the form tells the reader. */
const MAX_LINE = 1000;

interface Cell {
  el: Element;
  start: number;
  span: number;
  text: string;
  /** A cell joined to the one above it: whose text it carries on. */
  joined: boolean;
  /** How many rows a joined cell runs over. */
  height: number;
}

const cellParagraphs = (cell: Element): Element[] => [...cell.getElementsByTagNameNS(W, 'p')].filter((p) => nearest(p, 'tc') === cell);
function nearest(el: Element, name: string): Element | null {
  for (let up = el.parentElement; up; up = up.parentElement) if (isW(up, name)) return up;
  return null;
}
const cellText = (cell: Element): string => cellParagraphs(cell).map(paragraphText).join('\n');

/** Content controls wrap rows and cells as well as words. */
function within(el: Element, name: string): Element[] {
  return [...el.children].flatMap((c) => (isW(c, name) ? [c] : isW(c, 'sdt') ? within(kid(c, 'sdtContent') ?? c, name) : isW(c, 'customXml') || isW(c, 'ins') ? within(c, name) : []));
}

function gridOf(table: Element): Cell[][] {
  const open = new Map<number, Cell>();
  // A row marked hidden asks nothing of anybody who looks at the form.
  const isHidden = (tr: Element): boolean => { const h = kid(kid(tr, 'trPr') ?? tr, 'hidden'); return !!h && !/^(?:0|false|off)$/i.test(wAttr(h, 'val') ?? ''); };
  return within(table, 'tr').filter((tr) => !isHidden(tr)).map((tr) => {
    let at = Number(wAttr(kid(kid(tr, 'trPr') ?? tr, 'gridBefore'), 'val') ?? 0) || 0;
    return within(tr, 'tc').map((el) => {
      const pr = kid(el, 'tcPr');
      const span = Math.max(1, Number(wAttr(pr && kid(pr, 'gridSpan'), 'val') ?? 1) || 1);
      const merge = pr && kid(pr, 'vMerge');
      const start = at;
      at += span;
      const above = open.get(start);
      if (merge && wAttr(merge, 'val') !== 'restart' && above) {
        above.height += 1;
        return { el: above.el, start, span, text: above.text, joined: true, height: above.height };
      }
      const cell: Cell = { el, start, span, text: cellText(el), joined: false, height: 1 };
      if (merge) open.set(start, cell);
      else open.delete(start);
      return cell;
    });
  });
}

/** Employer, Position, From, To, and the same four again below: a list written out, with a line for each round. */
export function repeated(blocks: readonly FormBlock[]): FormBlock[] {
  const out: FormBlock[] = [];
  const labelAt = (i: number): string | null => {
    const b = blocks[i];
    return b?.kind === 'box' ? b.box.label : null;
  };
  for (let i = 0; i < blocks.length; ) {
    let size = 0;
    let rounds = 1;
    for (let n = 2; n <= 15 && labelAt(i + n - 1) !== null && size === 0; n += 1) {
      const again = (round: number): boolean => Array.from({ length: n }, (_, k) => labelAt(i + k)).every((label, k) => label !== null && label === labelAt(i + round * n + k));
      while (again(rounds)) rounds += 1;
      if (rounds > 1) size = n;
    }
    if (size === 0) {
      out.push(blocks[i]!);
      i += 1;
      continue;
    }
    const boxesOf = blocks.slice(i, i + size * rounds).flatMap((b) => (b.kind === 'box' ? [b.box] : []));
    out.push({ kind: 'rows', heads: boxesOf.slice(0, size).map((b) => b.label), rows: Array.from({ length: rounds }, (_, r) => boxesOf.slice(r * size, (r + 1) * size)) });
    i += size * rounds;
  }
  return out;
}

export function readForm(xml: Document): WordForm {
  const blocks: FormBlock[] = [];
  const boxes: FormBox[] = [];
  let photo: Element | undefined;
  let n = 0;

  const box = (label: string, place: Place, more: Partial<FormBox> = {}): FormBox => {
    n += 1;
    const made: FormBox = { id: `w${n}`, label, place, ...more };
    boxes.push(made);
    return made;
  };
  const ask = (label: string, place: Place, more: Partial<FormBox> = {}): void => {
    // 请核实以下信息： leads to what follows, and asks nothing itself.
    if (!label || label.length > 120 || SIGNATURE.test(label) || FOR_THE_OFFICE.test(label) || /(?:以下|如下|下列|下述)[^？?]{0,8}$|\b(?:the following|as follows|below)(?: \w+)?$/i.test(label)) return;
    blocks.push({ kind: 'box', box: box(label, place, more) });
  };
  /** The last heading that was not written down the side of a table. */
  let over = '';
  const heading = (text: string, aside = false): void => {
    // "Section D: Next of kin" is a heading for all its colon.
    const said = labelOf(text.replace(/^\s*(?:(?:section|part|step)\s+[A-Z\d]{1,4}|第[一二三四五六七八九十\d]{1,3}(?:部分|步|项|节))\s*[:：.–—-]\s*(?=\S)/i, ''));
    if (!said || said.length > (/[\u4e00-\u9fff]/.test(said) ? 40 : 100) || /[。；;：:]/.test(said) || SIGNATURE.test(said)) return;
    blocks.push({ kind: 'heading', text: said });
    if (!aside) over = said;
  };

  const isEmpty = (c: Cell): boolean => BLANK.test(c.text) || PROMPT.test(tidy(c.text)) || dateShape(c.text) !== undefined || either(c.text) !== undefined;
  const isPhoto = (c: Cell): boolean => c.text.length < 60 && PHOTO.test(tidy(c.text).replace(/ /g, ''));

  /** □男 □女 and 男□ 女□, in the paragraphs of one cell or one line. `from` skips the label before them. */
  function choices(paragraphs: { p: Element; from: number }[]): { options: string[]; places: { p: Element; at: number }[] } | null {
    const options: string[] = [];
    const places: { p: Element; at: number }[] = [];
    for (const { p, from } of paragraphs) {
      const text = paragraphText(p);
      if (text.length > MAX_LINE) continue;
      const marks = [...text].flatMap((ch, i) => (ch === BOX && i >= from ? [i] : []));
      if (marks.length === 0) continue;
      const chars = [...text];
      const before = chars.slice(from, marks[0]).join('').trim() !== '';
      marks.forEach((at, i) => {
        const said = before ? chars.slice(i === 0 ? from : marks[i - 1]! + 1, at) : chars.slice(at + 1, marks[i + 1] ?? chars.length);
        const option = tidy(said.join('')).replace(/^[\s,，;；、/／]+|[\s,，;；、/／_＿:：]+$/g, '');
        if (!option) return;
        options.push(option);
        places.push({ p, at });
      });
    }
    return options.length > 0 ? { options, places } : null;
  }

  /** 姓名：______ 性别：□男 □女, one after another in a line. Says whether it asked anything. */
  function line(p: Element, inTable: boolean): boolean {
    const chars = lettersOf(p).map((l) => l.ch);
    const text = chars.join('');
    if (!text.trim() || text.length > MAX_LINE) return false;
    if (FOR_THE_OFFICE.test(labelOf(text))) return false;
    // JavaScript counts letters outside the first plane as two; the places here are whole letters.
    if (text.length !== chars.length) return false;
    const found: { label: string; from: number }[] = [];
    const LABEL = /([^\s:：_＿□☑][^:：_＿□☑\n\t]{0,40}?)\s*[:：]/g;
    for (let m = LABEL.exec(text); m; m = LABEL.exec(text)) found.push({ label: m[1]!, from: m.index + m[0].length });
    const firstBox = text.indexOf(BOX);
    // 您是否有犯罪记录？ □是 □否, or "Have you ...?  Yes ☐  No ☐".
    const asked = /^.*[?？](?=[^?？]{0,20}$)/.exec(text.slice(0, Math.max(0, firstBox)))?.[0].length ?? 0;
    if (asked > 1 && (found.length === 0 || found[0]!.from > firstBox)) {
      const inside = choices([{ p, from: asked }]);
      if (inside) {
        ask(labelOf(text.slice(0, asked)), { kind: 'ticks', options: inside.places }, { options: inside.options });
        return true;
      }
    }
    if (found.length === 0) {
      // Name ________, without a colon.
      const RULE = /([^\s_＿□][^_＿□\n]{0,40}?)\s*([_＿]{3,})/g;
      let any = false;
      for (let m = RULE.exec(text); m; m = RULE.exec(text)) {
        const end = m.index + m[0].length;
        // What follows a signature is for the day it is signed.
        if (SIGNATURE.test(labelOf(m[1]!))) return true;
        ask(labelOf(m[1]!), { kind: 'range', p, start: end - m[2]!.length, end });
        any = true;
      }
      return any;
    }
    let any = false;
    const signed = found.findIndex((f) => SIGNATURE.test(f.label));
    found.forEach((f, i) => {
      // The date after a signature is the day it is signed.
      if (signed >= 0 && i >= signed) return;
      const next = found[i + 1];
      const until = next ? next.from - (text.slice(0, next.from).match(/[:：]\s*$/)?.[0].length ?? 1) - next.label.length : text.length;
      const stop = Math.max(f.from, until);
      // Labels run together (现工资：    期望工资：) leave the words of the next one out.
      const rest = text.slice(f.from, stop);
      const label = labelOf(f.label.split(/\s{2,}/).at(-1)!);
      if (rest.includes(BOX)) {
        // "Supervisor's name:            May we contact them?  Yes ☐  No ☐": room to write, and then another question.
        const other = /^([ \u3000_＿\t]{3,})(\S[^?？□]*[?？])(?=[^?？□]{0,20}□)/.exec(rest);
        if (other) ask(label, { kind: 'range', p, start: f.from, end: f.from + other[1]!.length - 1 });
        const line = choices([{ p, from: f.from + (other?.[0].length ?? 0) }]);
        const inside = line && line.places.map((x, k) => ({ at: x.at, option: line.options[k]! })).filter((x) => x.at < stop);
        if (inside && inside.length > 0) {
          ask(other ? labelOf(other[2]!) : label, { kind: 'ticks', options: inside.map((x) => ({ p, at: x.at })) }, { options: inside.map((x) => x.option.replace(/\s{2,}.*$/, '')) });
          any = true;
        }
        return;
      }
      if (BLANK.test(rest) || dateShape(rest) || PROMPT.test(rest.trim())) {
        // In running text a colon with nothing after it introduces what follows, not a box.
        if (!inTable && rest.trim() === '' && rest.length < 2 && (next || label.length > 15)) return;
        const tail = next ? /\s*$/.exec(rest)![0].length : 0;
        const blank = rest.slice(0, rest.length - tail);
        // One space stays between the answer and the next label; a line of underscores is written on, not cut.
        const start = f.from + (blank === '' ? 0 : /^\s*(?=[_＿])/.exec(blank)?.[0].length ?? 0);
        const end = f.from + (blank === '' ? Math.max(0, rest.length - (next ? 1 : 0)) : blank.length);
        const shape = dateShape(rest);
        ask(label, { kind: 'range', p, start, end }, shape ? { date: shape } : {});
        any = true;
      }
    });
    return any;
  }

  function tableBlocks(table: Element): void {
    const grid = gridOf(table);
    let side = '';
    /** The words above each column, for a box with none beside it. */
    let lastHeading: string | null = null;
    for (let r = 0; r < grid.length; r += 1) {
      const row = grid[r]!;
      const photoCell = row.find((c) => !c.joined && isPhoto(c));
      if (photoCell && !photo) photo = photoCell.el;
      const first = row[0];
      const isSide = (c: Cell | undefined): boolean => !!c && row.length > 1 && !isEmpty(c) && !isPhoto(c) && !c.text.includes(BOX) && (c.joined || (c.height > 1 && c === row[0]));
      const title = isSide(first) ? labelOf(first!.text) : '';
      if (title && title !== side) heading(title, true);
      // Below 教育经历 down the side the table goes on with what it was about.
      else if (!title && side) blocks.push({ kind: 'heading', text: over });
      side = title;
      const cells = row.filter((c) => !(c === first && title) && !isPhoto(c) && !c.joined);
      if (cells.length === 0) continue;

      // The name of the form itself, with room left beside it.
      const words = cells.filter((c) => !isEmpty(c));
      if (words.length === 1 && cells.length > 1 && FORM_NAME.test(labelOf(words[0]!.text))) {
        heading(words[0]!.text);
        lastHeading = null;
        continue;
      }

      if (cells.length === 1) {
        const only = cells[0]!;
        if (isEmpty(only)) {
          const label = side || lastHeading;
          if (label) ask(label, { kind: 'cell', cell: only.el }, { long: true, ...printed(only.text) });
          lastHeading = null;
          continue;
        }
        lastHeading = null;
        const asked = cellAsks(only, side);
        if (!asked && !title) {
          heading(only.text);
          lastHeading = labelOf(only.text).length <= 40 ? labelOf(only.text) : null;
        }
        continue;
      }
      lastHeading = null;

      // Referee 1 and Referee 2 side by side, with Name, Position and Phone down the first column: a list on its side.
      const people = cells.slice(1);
      if (people.length > 1 && !cells[0]!.text.trim() && people.every((c) => !isEmpty(c) && ONE_OF_SEVERAL.test(labelOf(c.text)))) {
        const lines: Cell[][] = [];
        for (let k = r + 1; k < grid.length; k += 1) {
          const line = grid[k]!;
          if (line.length !== row.length || isEmpty(line[0]!) || !line.slice(1).every((c) => isEmpty(c) && !c.joined)) break;
          lines.push(line);
        }
        if (lines.length > 1) {
          blocks.push({
            kind: 'rows',
            heads: lines.map((line) => labelOf(line[0]!.text)),
            rows: people.map((_, n) => lines.map((line) => box(labelOf(line[0]!.text), { kind: 'cell', cell: line[n + 1]!.el }))),
          });
          r += lines.length;
          continue;
        }
      }

      const below = columnsBelow(grid, r, cells);
      if (below.length > 0) {
        const heads = cells.map((c) => labelOf(c.text));
        // A list that follows other boxes with no heading of its own is not about what they are about. Its columns say.
        if (blocks.at(-1)?.kind !== 'heading') blocks.push({ kind: 'heading', text: listOf(heads) });
        const numbers = /^(?:序号|编号|no\.?|#)$/i.test(heads[0]!) ? 1 : 0;
        blocks.push({
          kind: 'rows',
          heads: heads.slice(numbers),
          rows: below.map((line) =>
            line.slice(numbers).map((c, k): FormBox | string => {
              if (!isEmpty(c)) return tidy(c.text);
              return box(heads[k + numbers]!, { kind: 'cell', cell: c.el }, printed(c.text));
            }),
          ),
        });
        r += below.length;
        continue;
      }

      let pending: string | null = null;
      for (const [k, c] of cells.entries()) {
        // "Address:" with a cell of its own beside it.
        if (/^[^:：]{1,60}[:：]\s*$/.test(c.text) && cells[k + 1] && isEmpty(cells[k + 1]!)) {
          pending = labelOf(c.text);
          continue;
        }
        if (isEmpty(c)) {
          const label = pending ?? above(grid, r, c);
          if (label) ask(label, { kind: 'cell', cell: c.el }, { ...printed(c.text), ...(c.height > 1 ? { long: true } : {}) });
          pending = null;
          continue;
        }
        if (cellAsks(c, pending)) pending = null;
        else pending = labelOf(c.text);
      }
    }
  }

  /** The boxes inside a cell that holds words too: 性别：□男 □女, or □是 □否 beside its label. */
  function cellAsks(c: Cell, label: string | null): boolean {
    const paragraphs = cellParagraphs(c.el);
    if (c.text.includes(BOX) && label && !/[:：]/.test(c.text.slice(0, c.text.indexOf(BOX)))) {
      const found = choices(paragraphs.map((p) => ({ p, from: 0 })));
      if (found) {
        ask(label, { kind: 'ticks', options: found.places }, { options: found.options });
        return true;
      }
    }
    let any = false;
    paragraphs.forEach((p, i) => {
      const text = paragraphText(p);
      // 自我评价： on a line of its own with room under it: the answer goes there.
      const alone = /^[^:：]{1,60}[:：]\s*$/.test(text) && paragraphs[i + 1] && !paragraphText(paragraphs[i + 1]!).trim();
      if (alone) {
        ask(labelOf(text), { kind: 'range', p: paragraphs[i + 1]!, start: 0, end: 0 }, { long: true });
        any = true;
      } else if (line(p, true)) any = true;
    });
    return any;
  }

  /** The rows under a row of column names, as long as they stay empty and in line with it. */
  function columnsBelow(grid: Cell[][], r: number, heads: Cell[]): Cell[][] {
    if (heads.length < 2 || heads.some((c) => isEmpty(c) || c.text.includes(BOX) || /[_＿]{2,}|[:：]\s*$|[。；;]/.test(c.text) || SIGNATURE.test(c.text))) return [];
    const out: Cell[][] = [];
    for (let k = r + 1; k < grid.length; k += 1) {
      const line = heads.map((h) => grid[k]!.find((c) => c.start === h.start && !(c.joined && isPhoto(c))));
      if (line.some((c) => !c || c.joined)) break;
      const cells = line as Cell[];
      // 1, 2, 3 or 父亲, 母亲 may stand in the first column.
      if (cells.slice(1).some((c) => !isEmpty(c)) || (!isEmpty(cells[0]!) && cells[0]!.text.trim().length > 12)) break;
      const own = grid[k]!.filter((c) => !c.joined && !isPhoto(c) && !heads.some((h) => h.start === c.start));
      if (own.some((c) => !isEmpty(c))) break;
      out.push(cells);
    }
    return out;
  }

  /** The words right above an empty cell of the same column. */
  function above(grid: Cell[][], r: number, c: Cell): string | null {
    const row = grid[r - 1] ?? [];
    const at = row.findIndex((x) => x.start === c.start && x.span === c.span && !x.joined);
    const over = row[at];
    // Words with an empty cell of their own beside them ask for that one, and the row below is only room.
    const beside = row[at + 1];
    if (beside && !beside.joined && isEmpty(beside)) return null;
    return over && !isEmpty(over) && !isPhoto(over) ? labelOf(over.text) : null;
  }

  function walk(el: Element): void {
    for (const child of [...el.children]) {
      if (isW(child, 'tbl')) tableBlocks(child);
      else if (isW(child, 'p')) {
        if (line(child, false)) continue;
        const text = paragraphText(child).trim();
        if (text && text.length <= 40 && !/[。；;，,]$/.test(text)) heading(text);
      } else if (isW(child, 'sdt')) walk(kid(child, 'sdtContent') ?? child);
      else if (isW(child, 'customXml') || isW(child, 'ins')) walk(child);
    }
  }
  const body = xml.getElementsByTagNameNS(W, 'body')[0];
  if (body) walk(body);
  // A heading with nothing under it says nothing.
  let office = false;
  const asked = blocks.filter((b) => {
    if (b.kind === 'heading') office = FOR_THE_OFFICE.test(b.text);
    return !office;
  });
  const kept = asked.filter((b, i) => b.kind !== 'heading' || (asked[i + 1] !== undefined && asked[i + 1]!.kind !== 'heading'));
  const left = new Set(kept.flatMap((b) => (b.kind === 'box' ? [b.box] : b.kind === 'rows' ? b.rows.flat().filter((c) => typeof c !== 'string') : [])));
  return { blocks: repeated(kept), boxes: boxes.filter((b) => left.has(b)), ...(photo ? { photo } : {}) };
}

export const parseXml = (text: string): Document | null => {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  return doc.getElementsByTagName('parsererror').length > 0 ? null : doc;
};
