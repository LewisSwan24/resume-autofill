import { describe, expect, it } from 'vitest';
import { asksForReach } from '../../../src/tracker/reach';
import { cutReach, hasReach, reachInLines } from '../../../src/tracker/reachInText';

describe('a phone number or an address inside a long answer', () => {
  it.each([
    ['我做过两年后端。方便的话可以打 13911114444 找我，也可以发邮件。谢谢。', '我做过两年后端。也可以发邮件。谢谢。'],
    ['我叫甲某，电话 139-1111-4444，热爱写代码。', '我叫甲某，热爱写代码。'],
    ['我叫甲某，热爱写代码，手机号是１３９１１１１４４４４。', '我叫甲某，热爱写代码。'],
    ['项目上线后零故障。\n联系电话：010-12345678\n期待加入。', '项目上线后零故障。\n期待加入。'],
    ['欢迎加我微信：jia_mou_01，随时可聊。我擅长沟通。', '随时可聊。我擅长沟通。'],
    ['我的微信号是 jiamou2026。', ''],
    ['我住在示例市示例区示例路 12 号 3 单元 402 室，通勤半小时。可以随时到岗。', '通勤半小时。可以随时到岗。'],
    ['可以随时到岗，家住阳光小区 3 号楼 502，离公司很近。', '可以随时到岗，离公司很近。'],
    ['I led a team of five. Call me on 0400 000 000 to talk. I can start in March.', 'I led a team of five. I can start in March.'],
    ['I led a team of five, my number is +61 400 000 000, and I can start in March.', 'I led a team of five, and I can start in March.'],
    ['I live at 12 Example Street, Canberra ACT 2600. I enjoy teaching.', 'I enjoy teaching.'],
    ['I enjoy teaching. Phone: (02) 5550 1234', 'I enjoy teaching.'],
  ])('%s', (text, left) => {
    const got = cutReach(text);
    expect(got.text).toBe(left);
    expect(got.gone.length).toBeGreaterThan(0);
    expect(hasReach(got.text)).toBe(false);
  });

  it.each([
    '2019.09 - 2023.06 在示例大学读书，绩点 3.8/4.0，2023 年 7 月入职。',
    '系统每天处理 13800000000 条记录，峰值 20000 QPS，延迟从 1200ms 降到 180ms。',
    '负责手机 2019-2023 年的市场分析，手机销量 12000000 台，带来 3500 万元收入。',
    '做过微信 miniprogram 开发，也研究过微信支付。我认为微信是 Tencent 最成功的产品。',
    '走访了示例路 12 号的门店和 30 家客户，写了 5 份报告。',
    '客户在中山路 100 号 3 楼 301 室开店，我帮他们上线了收银系统。',
    '订单号 202613911114444 出错后，我用日志定位了原因。',
    '代码在 https://example.com/p/13911114444 ，欢迎查看。',
    '我每周打 3 次电话给客户，2 个月回访 1200 人。',
    '邮箱是 jia@example.com，作品集在 example.com/jia。',
    '我在 3 号线地铁项目里负责 12 号站的客流预测。',
    '算法在 1 号机组和 2 号机组上各跑了 30 天。',
    'In 2019 Wall Street Bank hired me; I handled 1300 calls a month and 45000000 records.',
    'Our store at 12 Example Street sold 300 units a week, and phone sales grew from 2019 to 2023.',
    'I moved 2 Main Road projects forward and saved 1,300,000 dollars in 2023 - 2024.',
    'Contact centre: I answered 120 calls a day. Phone support 2021 - 2023.',
    'ISBN 9787111111111, patent 201910123456, build 20260701.1234, version 10.0.26300.',
    'The Harbour Road project had 14 people and a budget of 0.4 million.',
  ])('not in: %s', (text) => expect(cutReach(text)).toEqual({ text, gone: [] }));

  it('in a form file, also the cell after the one that asks', () => {
    expect(reachInLines(['应聘登记表', '姓名', '', '家庭住址', '示例路 1 号', '咨询电话：010-12345678', '手机', '13911114444', '报名序号', '20260001'], (l) => asksForReach(l))).toEqual(['示例路 1 号', '咨询电话：010-12345678', '13911114444']);
    expect(reachInLines(['应聘登记表', '姓名', '手机', '邮箱', '家庭住址', '紧急联系人电话', '填表说明：2 页，请用黑色笔'], (l) => asksForReach(l))).toEqual([]);
  });
});
