// The resume as one print-ready page: no script, nothing from outside, only the resume's own words, escaped.
import type { MessageKey } from '../i18n';
import type { Resume } from '../schema';
import type { ResumeLayout, ResumeTemplateId } from '../schema/layout';
import { SIDE_SECTIONS, accentOf, buildDoc, defaultLayout, type DocSection } from './document';

export { formatPeriod, joinContact, labelsFor, splitBullets, type Labels } from './document';
export type { ResumeTemplateId } from '../schema/layout';

export interface TemplateMeta {
  id: ResumeTemplateId;
  nameKey: MessageKey;
  descKey: MessageKey;
}

export const RESUME_TEMPLATES: readonly TemplateMeta[] = [
  { id: 'ats_clean', nameKey: 'options.templates.ats_clean.name', descKey: 'options.templates.ats_clean.desc' },
  { id: 'campus_cn', nameKey: 'options.templates.campus_cn.name', descKey: 'options.templates.campus_cn.desc' },
  { id: 'compact_two_col', nameKey: 'options.templates.compact_two_col.name', descKey: 'options.templates.compact_two_col.desc' },
  { id: 'au_grad', nameKey: 'options.templates.au_grad.name', descKey: 'options.templates.au_grad.desc' },
  { id: 'dates_left', nameKey: 'options.templates.dates_left.name', descKey: 'options.templates.dates_left.desc' },
  { id: 'banner', nameKey: 'options.templates.banner.name', descKey: 'options.templates.banner.desc' },
] as const;

export function escHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** The applicant's photo, cut to the shape of an ID photo and made small (photo.ts). */
export interface ResumePhoto {
  dataUrl: string;
  bytes: Uint8Array;
  width: number;
  height: number;
}

/** A4 with the margins below, in the CSS pixels a browser prints with. */
export const PAGE = { width: 794, height: 1123, margin: 53 } as const;

function renderBullets(bullets: readonly string[]): string {
  if (bullets.length === 0) return '';
  if (bullets.length === 1) return `<p class="desc">${escHtml(bullets[0]!)}</p>`;
  return `<ul>${bullets.map((b) => `<li>${escHtml(b)}</li>`).join('')}</ul>`;
}

/** What stands between a name and what follows it: Latin words run together with only a gap, for a reader and a recruiting system alike. */
function renderSection(s: DocSection, between: string): string {
  const inner =
    s.kind === 'text'
      ? s.paragraphs.map((p) => `<p class="desc">${escHtml(p)}</p>`).join('')
      : s.kind === 'inline'
        ? `<p class="inline-list">${s.items.map(escHtml).join(' · ')}</p>`
        : s.kind === 'list'
          ? `<ul>${s.items.map((i) => `<li>${escHtml(i)}</li>`).join('')}</ul>`
          : s.entries
              .map((e) => {
                const period = e.period ? `<span class="meta">${escHtml(e.period)}</span>` : '';
                const head = `<strong>${escHtml(e.title || '—')}</strong>${e.sub ? `${between}<span class="sub">${escHtml(e.sub)}</span>` : ''}`;
                const rest = [...e.details.map((d) => `<p class="muted">${escHtml(d)}</p>`), e.link ? `<p class="muted link">${escHtml(e.link)}</p>` : '', renderBullets(e.bullets)].join('');
                return `<article class="entry"><div class="entry-head"><div class="who">${head}</div>${period}</div><div class="entry-body">${rest}</div></article>`;
              })
              .join('');
  return `<section class="s-${s.id}"><h2>${escHtml(s.title)}</h2>${inner}</section>`;
}

const SANS = 'system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
const BASE_CSS = `
  * { box-sizing: border-box; }
  body { margin: 0; color: #1f2328; font-family: ${SANS}; font-size: var(--size); line-height: var(--line); overflow-wrap: anywhere; }
  header { display: flex; justify-content: space-between; gap: 1.2em; margin-bottom: 1.1em; }
  header .id { flex: 1; min-width: 0; }
  h1 { margin: 0 0 .2em; font-size: 1.7em; line-height: 1.25; }
  .headline { margin: 0 0 .3em; font-weight: 600; }
  .contact { display: flex; flex-wrap: wrap; gap: .2em 1.1em; color: #4a5568; font-size: .92em; }
  .photo { flex: none; width: 26mm; height: 34mm; object-fit: cover; }
  h2 { margin: 1.05em 0 .55em; font-size: 1.05em; line-height: 1.3; color: var(--accent); break-after: avoid; }
  section { margin: 0; }
  .entry { margin-bottom: var(--gap); }
  .entry-head { display: flex; justify-content: space-between; gap: 1em; break-after: avoid; }
  .who { min-width: 0; }
  .sub { margin-left: .7em; }
  .bar + .sub { margin-left: 0; }
  .bar { color: #6b7280; }
  .meta, .muted { color: #4a5568; font-size: .93em; }
  .meta { flex: none; white-space: nowrap; }
  ul { margin: .25em 0 0; padding: 0 0 0 1.4em; }
  li { margin: 0 0 var(--li); break-inside: avoid; }
  p { margin: .2em 0; orphans: 2; widows: 2; }
`;
const TEMPLATE_CSS: Record<ResumeTemplateId, string> = {
  ats_clean: `
  header { border-bottom: 2px solid var(--accent); padding-bottom: .8em; }
  h2 { text-transform: uppercase; letter-spacing: .04em; border-bottom: 1px solid #cbd5e1; padding-bottom: .2em; }`,
  campus_cn: `
  header { background: #f4f7fb; border-left: 4px solid var(--accent); padding: .9em 1.2em; }
  h1 { color: var(--accent); }
  h2 { font-size: 1.12em; border-bottom: 1px solid #c7d2e4; padding-bottom: .2em; }`,
  compact_two_col: `
  header { border-bottom: 1px solid #9ca3af; padding-bottom: .6em; margin-bottom: .6em; }
  .grid { display: grid; grid-template-columns: 31% 66%; gap: 3%; align-items: start; }
  h2 { font-size: .98em; border-bottom: 1px solid #e5e7eb; padding-bottom: .15em; margin-top: .85em; }
  aside .s-skills .inline-list, aside .s-languages .inline-list { line-height: 1.7; }
  .sub { display: block; margin-left: 0; }
  .bar { display: none; }`,
  au_grad: `
  body { font-family: Georgia, "Times New Roman", "PingFang SC", "Microsoft YaHei", serif; }
  header { text-align: center; border-bottom: 1.5px solid var(--accent); padding-bottom: .8em; }
  .contact { justify-content: center; }
  h2 { font-family: ${SANS}; text-transform: uppercase; letter-spacing: .06em; border-bottom: 1px solid #d1d5db; padding-bottom: .15em; }`,
  dates_left: `
  header { padding-bottom: .4em; }
  h2 { border-top: 1px solid #cbd5e1; padding-top: .5em; }
  .entry { display: grid; grid-template-columns: 10.5em 1fr; column-gap: 1em; }
  .entry-head { display: contents; }
  .who { grid-column: 2; grid-row: 1; }
  .meta { grid-column: 1; grid-row: 1; white-space: normal; }
  .entry-body { grid-column: 2; }
  .s-summary p, .s-hobbies p, .inline-list, section > ul { margin-left: 11.5em; }`,
  banner: `
  header { background: var(--accent); color: #fff; padding: 1.3em 1.5em; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .contact { color: #fff; }
  h2 { display: flex; align-items: center; gap: .7em; }
  h2::after { content: ""; flex: 1; border-top: 1px solid #cbd5e1; }`,
};

const SIZE = { small: '11.8px', medium: '13px', large: '14.4px' } as const;
const LINE = { small: '1.36', medium: '1.5', large: '1.66' } as const;
const GAP = { small: '.4em', medium: '.7em', large: '1.05em' } as const;
const LI = { small: '0', medium: '.1em', large: '.3em' } as const;

/** What size and spacing come to on the page. */
export const layoutVars = (layout: Pick<ResumeLayout, 'size' | 'spacing'>): Record<string, string> => ({
  '--size': SIZE[layout.size],
  '--line': LINE[layout.spacing],
  '--gap': GAP[layout.spacing],
  '--li': LI[layout.spacing],
});

/** A complete document for one resume, which comes with what it inherits filled in. */
export function renderResumeHtml(resume: Resume, look: ResumeTemplateId | ResumeLayout, photo?: ResumePhoto | null): string {
  const layout = typeof look === 'string' ? defaultLayout(look) : look;
  const doc = buildDoc(resume, layout);
  const contact = doc.contact.map((c) => `<span>${escHtml(c)}</span>`).join('');
  const headline = layout.template === 'banner' && doc.headline ? `<p class="headline">${escHtml(doc.headline)}</p>` : '';
  const picture = layout.photo && photo && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo.dataUrl) ? `<img class="photo" alt="" src="${photo.dataUrl}" />` : '';
  const header = `<header><div class="id"><h1>${escHtml(doc.name)}</h1>${headline}${contact ? `<div class="contact">${contact}</div>` : ''}</div>${picture}</header>`;
  const section = (s: DocSection): string => renderSection(s, doc.zh ? '' : '<span class="bar"> | </span>');
  const body =
    layout.template === 'compact_two_col'
      ? `${header}<div class="grid"><aside>${doc.sections.filter((s) => SIDE_SECTIONS.has(s.id)).map(section).join('')}</aside><main>${doc.sections.filter((s) => !SIDE_SECTIONS.has(s.id)).map(section).join('')}</main></div>`
      : `${header}${doc.sections.map(section).join('')}`;
  return `<!doctype html>
<html lang="${doc.zh ? 'zh-CN' : 'en'}">
<head>
<meta charset="utf-8" />
<title>${escHtml(doc.name)}</title>
<style>
@page { size: A4; margin: 14mm; }
:root { --accent: #${accentOf(layout)}; ${Object.entries(layoutVars(layout)).map(([k, v]) => `${k}: ${v};`).join(' ')} }
${BASE_CSS}${TEMPLATE_CSS[layout.template]}
@media screen { html { background: #fff; } body { width: ${PAGE.width}px; margin: 0 auto; padding: ${PAGE.margin}px; } }
</style>
</head>
<body>${body}</body>
</html>`;
}

/** How many pages the drawn preview fills, to a tenth: its height without the margins, against a page's. */
export const pagesOf = (bodyHeight: number): number => Math.max(0.1, Math.round(((bodyHeight - PAGE.margin * 2) / (PAGE.height - PAGE.margin * 2)) * 10) / 10);
