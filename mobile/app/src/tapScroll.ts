import { useEffect } from 'react';

/**
 * Keeps the page still while a tap moves the focus. Older WebViews (113, on Android 14) scroll back to the text cursor
 * at the moment a field loses focus. With the keyboard open, a person who had typed low on a page and scrolled up lost
 * the first tap on 返回: the page jumped away under the finger. The focus moves between mousedown and mouseup, so only a
 * scroll in between is undone.
 */
export function useTapKeepsScroll(): void {
  useEffect(() => {
    const page = document.documentElement;
    let tapped: number | null = null;
    const down = () => {
      tapped = page.scrollTop;
    };
    const focusLost = () => {
      if (tapped !== null && page.scrollTop !== tapped) page.scrollTop = tapped;
    };
    const up = () => {
      tapped = null;
    };
    document.addEventListener('mousedown', down, true);
    document.addEventListener('focusout', focusLost, true);
    document.addEventListener('mouseup', up, true);
    return () => {
      document.removeEventListener('mousedown', down, true);
      document.removeEventListener('focusout', focusLost, true);
      document.removeEventListener('mouseup', up, true);
    };
  }, []);
}
