// Whether a page says that an application has gone in: 投递成功, "Thank you for applying". Only a short message in plain
// sight counts, and not while the page still shows a form to fill. It is a hint for a question, never an answer.
const SAID =
  /(?:投递|提交|申请|报名)\s*(?:已经?)?\s*(?:成功|完成)|(?:已|已经)\s*(?:成功)?\s*(?:投递|提交|收到您的(?:申请|简历))|感谢(?:您|你)的?(?:申请|投递|报名)|\bapplication (?:has been |was |is )?(?:successfully )?(?:submitted|received|sent|complete)\b|\b(?:successfully|you(?:'ve| have)) (?:submitted|applied)\b|\bthank(?:s| you) for (?:applying|submitting|your application|your interest in)\b|\bwe(?:'ve| have) received your application\b/i;
/** The same words before the event: a button, a condition, a list of what was sent earlier. */
const NOT_YET = /(?:后|才|请|点击|确认|是否|未|没有|无法|不能|失败|将|即可|之前|如果|若)|\b(?:once|after|before|when|if|will|not|please|to be|until|click)\b/i;
const MAX_LENGTH = 160;
const MAX_BOXES = 3;

const shown = (el: Element): boolean => {
  const view = el.ownerDocument.defaultView;
  for (let node: Element | null = el; node; node = node.parentElement) {
    if (node.hasAttribute('hidden') || node.getAttribute('aria-hidden') === 'true') return false;
    const style = view?.getComputedStyle(node);
    if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;
  }
  return true;
};

export function saysSent(doc: Document): boolean {
  const body = doc.body;
  if (!body) return false;
  const boxes = Array.from(body.querySelectorAll('input:not([type=hidden]):not([type=search]):not([type=button]):not([type=submit]), textarea, select')).filter(shown);
  if (boxes.length > MAX_BOXES) return false;
  const walker = doc.createTreeWalker(body, 4 /* text */);
  let seen = 0;
  for (let node = walker.nextNode(); node && seen < 4000; node = walker.nextNode()) {
    seen++;
    const own = (node.nodeValue ?? '').trim();
    if (own.length < 4) continue;
    const parent = node.parentElement;
    if (!parent || /^(?:SCRIPT|STYLE|NOSCRIPT|OPTION|BUTTON|A|TEXTAREA)$/.test(parent.tagName) || parent.closest('nav, footer, button, a')) continue;
    // A sentence split over tags (Your <b>application</b> …) is read from the element around it.
    const text = (parent.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (text.length > MAX_LENGTH) continue;
    const said = SAID.exec(text);
    if (!said) continue;
    const clause = text.slice(0, said.index).split(/[。！!？?；;.]/).at(-1) ?? '';
    if (NOT_YET.test(clause) || /[？?]\s*$/.test(text) || !shown(parent)) continue;
    return true;
  }
  return false;
}
