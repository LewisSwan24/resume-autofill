import { expect, it } from 'vitest';
import { cutReach } from '../../../src/tracker/reachInText';

it.each([
  ['Chinese without a stop', '我做过两年后端也写过不少文档'.repeat(600)],
  ['numbers in a row', '12 34 56 78 90 '.repeat(550)],
  ['one long number', '1'.repeat(8000)],
  ['capitals', 'The Old Harbour Road Project '.repeat(280)],
  ['numbered capitals', '12 Old Harbour '.repeat(530)],
  ['villages and numbers', '3 号村 12 小区 5 '.repeat(600)],
  ['the word before a number', '电话电话 1 '.repeat(1000)],
  ['spaces', `12${' '.repeat(8000)}x`],
])('the longest answer takes no time: %s', (_name, text) => {
  const start = performance.now();
  cutReach(text.slice(0, 8000));
  expect(performance.now() - start).toBeLessThan(1000);
});
