// A resume as plain text: for a box that says "paste your resume", an e-mail, or a system that reads no files. The same
// parts in the same order as the printed page. Pure.
import type { ResumeLayout } from '../schema/layout';
import type { Resume } from '../schema';
import { buildDoc, defaultLayout, type DocEntry } from './document';

function entryText(e: DocEntry): string {
  const head = [[e.title, e.sub].filter(Boolean).join(' · '), e.period].filter(Boolean).join('  |  ');
  return [head, ...e.details, e.link, ...e.bullets.map((b) => `- ${b}`)].filter(Boolean).join('\n');
}

export function renderResumeText(resume: Resume, layout: ResumeLayout = defaultLayout()): string {
  const doc = buildDoc(resume, layout);
  const parts = doc.sections.map((s) => {
    // Capitals mark a heading where there is no other way to; Chinese has its own brackets.
    const title = doc.zh ? `【${s.title}】` : s.title.toUpperCase();
    switch (s.kind) {
      case 'text':
        return [title, ...s.paragraphs].join('\n');
      case 'entries':
        return `${title}\n${s.entries.map(entryText).join('\n\n')}`;
      case 'inline':
        return `${title}\n${s.items.join(doc.zh ? '；' : ' | ')}`;
      case 'list':
        return [title, ...s.items.map((i) => `- ${i}`)].join('\n');
    }
  });
  return [[doc.name, doc.contact.join('  |  ')].filter(Boolean).join('\n'), ...parts].join('\n\n');
}
