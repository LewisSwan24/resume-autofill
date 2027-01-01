// The check before sending also reads the resume file: an old one goes out with new answers easily.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { otherVersion } from '../../../src/editor/fileCheck';
import { setLanguage } from '../../../src/i18n';
import { ResumeSchema } from '../../../src/schema';
import { SendCheck } from '../../../src/ui/SendCheck';

const resume = ResumeSchema.parse({
  id: 'r', title: '校招', locale: 'zh-CN',
  basics: { familyName: '陈', givenName: '一鸣' }, contact: { phone: '13900139000', email: 'chen@example.com' },
  education: [{ id: 'e', school: '示例大学', major: '统计学', startDate: '2019-09', endDate: '2023-06' }],
  work: [
    { id: 'a', company: '甲乙科技有限公司', position: '数据分析师', startDate: '2023-07', endDate: '2025-02' },
    { id: 'b', company: '丙丁网络有限公司', position: '高级数据分析师', startDate: '2025-03', current: true },
  ],
  attachments: { resumeFileId: 'f' },
});
const file = (phone: string, jobs: string[]): string =>
  ['陈一鸣', `电话：${phone}`, '邮箱：chen@example.com', '教育经历', '示例大学  统计学  本科  2019.09 - 2023.06', '工作经历', ...jobs, '技能', 'Python SQL 数据分析 数据可视化 实验设计 报表搭建 指标体系 沟通协作 项目管理 文档写作'].join('\n');
const A = '甲乙科技有限公司  数据分析师  2023.07 - 2025.02\n搭建了经营看板，按周输出分析报告，支持业务做出决定。';
const B = '丙丁网络有限公司  高级数据分析师  2025.03 - 至今\n负责增长实验的设计和复盘，带两名同事完成指标体系。';

beforeEach(() => setLanguage('zh'));
afterEach(cleanup);

describe('the resume file beside the answers', () => {
  it('is another version when a number differs or the latest job is missing, and not when an older job was left out', () => {
    expect(otherVersion(file('13900139000', [B, A]), resume)).toEqual([]);
    expect(otherVersion(file('13900139000', [B]), resume)).toEqual([]);
    expect(otherVersion(file('13700137000', [B, A]), resume).map((s) => s.kind)).toEqual(['phone']);
    expect(otherVersion(file('13900139000', [A]), resume).map((s) => [s.kind, s.about.includes('丙丁')])).toEqual([['notInFile', true]]);
  });

  const show = (fileText: (id: string) => Promise<string | null>) => {
    render(<SendCheck check={async () => []} focus={async () => true} resume={resume} fileText={fileText} company="" records={[]} classes={{ box: '', title: '', note: '', list: '', link: '', button: '', row: '' }} onSay={() => {}} />);
    fireEvent.click(screen.getByRole('button'));
  };

  it('is read when the check runs, and what differs is said', async () => {
    const read = vi.fn(async () => file('13700137000', [A]));
    show(read);
    await screen.findByText(/像是另一个版本/);
    expect(read).toHaveBeenCalledWith('f');
    expect(screen.getByText(/13700137000/)).toBeTruthy();
    expect(screen.getByText(/丙丁网络/)).toBeTruthy();
  });

  it('does not stop the check when it cannot be read', async () => {
    show(async () => Promise.reject(new Error('gone')));
    await waitFor(() => expect(screen.getAllByRole('status').length).toBeGreaterThan(0));
    expect(screen.queryByText(/另一个版本/)).toBeNull();
  });
});
