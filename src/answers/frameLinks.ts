// Whose jobs a page's jobs are. Any site can be framed on a page, an advertisement included, so the page's own
// links come first, and a frame's count only when it is the same site or a recruiting system. Pure.
import { systemOf } from '../sites/systems';
import { JOB_LINKS_MAX, type JobLink } from './jobLinks';

export interface FrameLinks {
  /** The frame's address or origin, as the browser gives it. */
  url: string;
  links: readonly JobLink[];
}

export const hostOfUrl = (url: string): string => {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
};

/** The same site as the page, or a recruiting system it shows its jobs with. */
export function trustedFrame(frameUrl: string, pageUrl: string): boolean {
  const frame = hostOfUrl(frameUrl);
  const page = hostOfUrl(pageUrl);
  if (!frame || !page) return false;
  return frame === page || frame.endsWith(`.${page}`) || page.endsWith(`.${frame}`) || systemOf(frameUrl) !== null;
}

const usable = (l: JobLink): boolean => typeof l?.url === 'string' && /^https?:\/\//i.test(l.url) && URL.canParse(l.url) && typeof l.title === 'string' && l.title !== '';

export function linksOfPage(page: FrameLinks, frames: readonly FrameLinks[]): JobLink[] {
  const own = page.links.filter(usable);
  const found = own.length > 0 ? own : (frames.filter((f) => trustedFrame(f.url, page.url)).map((f) => f.links.filter(usable)).sort((a, b) => b.length - a.length)[0] ?? []);
  return found.slice(0, JOB_LINKS_MAX);
}

/** The host a link goes to when that is not the page's own; '' when it is. */
export const otherHost = (linkUrl: string, pageUrl: string): string => {
  const host = hostOfUrl(linkUrl);
  return host === hostOfUrl(pageUrl) ? '' : host;
};
