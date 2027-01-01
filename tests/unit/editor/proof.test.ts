import { expect, it } from 'vitest';
import { slipsInText } from '../../../src/editor/proof';

const mended = (text: string): string => slipsInText(text).reduceRight((t, s) => t.slice(0, s.at) + s.is + t.slice(s.at + s.was.length), text);

it.each([
  ['熟悉 MySQL,做过两个项目 。', '熟悉 MySQL，做过两个项目。'],
  ['负责数据整理,Python 脚本由我编写', '负责数据整理，Python 脚本由我编写'],
  ['主页在 https://example.com/a,b 上可以看到', '主页在 https://example.com/a,b 上可以看到'],
  ['Worked with 许知夏, then moved to Hobart.', 'Worked with 许知夏, then moved to Hobart.'],
])('puts the marks right in %s', (text, want) => {
  expect(mended(text)).toBe(want);
});

it('sees 两个个 and leaves 个个 alone', () => {
  const twice = (text: string) => slipsInText(text).filter((s) => s.kind === 'twice').map((s) => [s.was, s.is]);
  expect([twice('做过两个个项目'), twice('团队里个个都会写测试')]).toEqual([[['个个', '个']], []]);
});
