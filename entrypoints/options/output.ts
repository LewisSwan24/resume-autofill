// Getting a page or a file out of the options page.

/** Print a whole document of its own, without leaving this page. */
export function printHtml(html: string): void {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden';
  const gone = () => setTimeout(() => frame.remove(), 500);
  frame.addEventListener('load', () => {
    const win = frame.contentWindow;
    if (!win) return gone();
    win.addEventListener('afterprint', gone);
    win.focus();
    win.print();
  });
  frame.srcdoc = html;
  document.body.append(frame);
}

export const fileNameOf = (...parts: readonly string[]): string =>
  parts
    .map((p) => p.trim().replace(/[\\/:*?"<>|\s]+/g, '_'))
    .filter(Boolean)
    .join('-')
    .slice(0, 100) || 'document';

export function saveBytes(bytes: Uint8Array, name: string, type: string): void {
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const DOCX_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
