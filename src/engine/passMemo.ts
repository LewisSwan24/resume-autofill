// What one pass over the page (a scan) has already worked out about an element. A scan does not change the page, so
// while one runs, the answer for a given element stays the same. Without this, every field of a long list re-read the
// whole list once for each question before it: 400 questions took longer than the app waits for the page.
// Only work that leaves the page as it is runs inside a pass; outside one, every read goes to the page.

let memo: Map<string, Map<Element, unknown>> | null = null;

/** Run `fn` as one pass (a nested call joins the outer pass). */
export function withPassMemo<T>(fn: () => T): T {
  if (memo) return fn();
  memo = new Map();
  try {
    return fn();
  } finally {
    memo = null;
  }
}

/** `read(el)`, worked out once per pass for each `kind` of question. */
export function remember<T>(kind: string, el: Element, read: (el: Element) => T): T {
  if (!memo) return read(el);
  let known = memo.get(kind);
  if (!known) memo.set(kind, (known = new Map()));
  if (known.has(el)) return known.get(el) as T;
  const value = read(el);
  known.set(el, value);
  return value;
}
