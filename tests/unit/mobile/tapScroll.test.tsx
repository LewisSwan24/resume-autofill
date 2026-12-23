// Older WebViews scroll the page back to the text cursor at the moment a field loses focus. The focus moves on mousedown,
// so the button under the finger was gone before the tap ended, and the tap was lost.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useTapKeepsScroll } from '../../../mobile/app/src/tapScroll';

const page = () => document.documentElement;

function Probe() {
  useTapKeepsScroll();
  return (
    <div>
      <button type="button">back</button>
      <input aria-label="low field" />
    </div>
  );
}

/** The WebView's own jump, as measured on version 113: during the loss of focus, before the page hears of it. */
const jumpOnBlur = () => {
  page().scrollTop = 1568;
};

beforeEach(() => {
  page().scrollTop = 0;
  render(<Probe />);
  screen.getByLabelText('low field').addEventListener('blur', jumpOnBlur);
  screen.getByLabelText('low field').focus();
});

afterEach(() => {
  cleanup();
  page().scrollTop = 0;
});

describe('useTapKeepsScroll', () => {
  it('puts the page back when a tap takes the focus and the WebView scrolls away', () => {
    const back = screen.getByRole('button', { name: 'back' });
    fireEvent.mouseDown(back);
    back.focus();
    expect(page().scrollTop).toBe(0);
    fireEvent.mouseUp(back);
  });

  it('leaves the page alone when the focus moves without a tap', () => {
    screen.getByRole('button', { name: 'back' }).focus();
    expect(page().scrollTop).toBe(1568);
  });

  it('forgets the tap once the finger is up', () => {
    const field = screen.getByLabelText('low field');
    fireEvent.mouseDown(field);
    fireEvent.mouseUp(field);
    page().scrollTop = 700;
    screen.getByRole('button', { name: 'back' }).focus();
    expect(page().scrollTop).toBe(1568);
  });

  it('stops listening when it is unmounted', () => {
    cleanup();
    fireEvent.mouseDown(document.body);
    page().scrollTop = 300;
    fireEvent.focusOut(document.body);
    expect(page().scrollTop).toBe(300);
  });
});
