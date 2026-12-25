// How a resume looks on paper: the template, which parts it shows in which order, and size, spacing, colour, photo.
import { z } from 'zod';

export const RESUME_TEMPLATE_IDS = ['ats_clean', 'campus_cn', 'compact_two_col', 'au_grad', 'dates_left', 'banner'] as const;
export const LAYOUT_SECTIONS = [
  'summary', 'intention', 'education', 'work', 'projects', 'works', 'papers', 'training', 'campus', 'skills', 'languages', 'certificates', 'awards', 'hobbies', 'referees',
] as const;
export const LAYOUT_SIZES = ['small', 'medium', 'large'] as const;
export const LAYOUT_ACCENTS = ['template', 'black', 'blue', 'green', 'red'] as const;

const sections = () => z.array(z.enum(LAYOUT_SECTIONS)).max(LAYOUT_SECTIONS.length);
export const ResumeLayoutSchema = z.object({
  template: z.enum(RESUME_TEMPLATE_IDS).default('ats_clean').catch('ats_clean'),
  /** Absent: the template's own order. */
  order: sections().optional().catch(undefined),
  /** Absent: what the template leaves out. */
  hidden: sections().optional().catch(undefined),
  size: z.enum(LAYOUT_SIZES).default('medium').catch('medium'),
  spacing: z.enum(LAYOUT_SIZES).default('medium').catch('medium'),
  accent: z.enum(LAYOUT_ACCENTS).default('template').catch('template'),
  photo: z.boolean().default(false).catch(false),
});

export type ResumeLayout = z.infer<typeof ResumeLayoutSchema>;
export type LayoutSection = (typeof LAYOUT_SECTIONS)[number];
export type ResumeTemplateId = (typeof RESUME_TEMPLATE_IDS)[number];
