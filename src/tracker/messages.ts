// First drafts of the e-mails an application needs: asking after no reply, thanks after an interview, another time for
// one, yes and no to an offer, stepping back. They say only what the record holds; a blank in 【】 or [] is for the applicant.
import { sortedEvents } from './events';
import type { ApplicationRecord } from './schema';

export const MESSAGE_KINDS = ['followUp', 'thanks', 'confirm', 'availability', 'reschedule', 'moreTime', 'negotiate', 'accept', 'decline', 'withdraw', 'newContact', 'feedback', 'askReferee', 'briefReferee'] as const;
export type MessageKind = (typeof MESSAGE_KINDS)[number];

export interface MessageInput {
  record: Pick<ApplicationRecord, 'company' | 'position' | 'status' | 'statusAt' | 'outcome' | 'events'>;
  /** The applicant's name, as it goes under a letter. */
  name: string;
  language: 'zh' | 'en';
  /** Local day, YYYY-MM-DD. */
  today: string;
  /** The person it is for; none: the hiring team. */
  to?: string;
  /** How the applicant is reached now, for the letter that says it changed. */
  contact?: { phone: string; email: string };
  /** For the referee who said yes (src/letters/refereeBrief.ts). */
  brief?: { where: string; lines: readonly string[]; wanted: readonly string[] };
}

const dayText = (date: string, zh: boolean): string => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return zh ? `${m}月${d}日` : new Intl.DateTimeFormat('en-AU', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(y, m - 1, d));
};
const localDay = (at: number): string => {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Which draft the state of the application calls for, or null. */
export function messageFor(record: MessageInput['record'], today: string, quietDays = 14): MessageKind | null {
  const events = sortedEvents(record as ApplicationRecord);
  const days = (from: string) => Math.round((Date.parse(today) - Date.parse(from)) / 86_400_000);
  if (record.status === 'closed') return record.outcome === 'rejected' && events.some((e) => e.kind === 'interview') && days(localDay(record.statusAt)) <= quietDays ? 'feedback' : null;
  if (record.outcome === 'offer' || events.some((e) => e.kind === 'offer' && !e.done)) return 'moreTime';
  if (events.some((e) => e.kind === 'interview' && days(e.date) >= 0 && days(e.date) <= 2)) return 'thanks';
  if (events.some((e) => e.kind === 'interview' && !e.done && days(e.date) < 0)) return 'confirm';
  if ((record.status === 'submitted' || record.status === 'interview') && days(localDay(record.statusAt)) >= quietDays) return 'followUp';
  return null;
}

export function draftMessage(kind: MessageKind, { record, name, language, today, to = '', contact, brief }: MessageInput): { subject: string; body: string } {
  const zh = language === 'zh';
  const events = sortedEvents(record as ApplicationRecord).filter((e) => e.kind === 'interview');
  const past = events.filter((e) => e.date <= today).at(-1);
  const next = events.find((e) => e.date >= today && !e.done);
  const company = record.company || (zh ? '贵公司' : 'your company');
  const job = record.position;
  const me = name || (zh ? '【你的名字】' : '[your name]');
  const sent = record.status === 'submitted' ? dayText(localDay(record.statusAt), zh) : '';
  const when = next ? `${dayText(next.date, zh)}${next.time ? (zh ? ` ${next.time}` : ` at ${next.time}`) : ''}` : '';
  const wrap = (subject: string, lines: readonly string[]) => ({
    subject,
    body: (zh ? [to.trim() ? `${to.trim()}，您好！` : '您好！', ...lines, `${me}`] : [`Dear ${to.trim() || 'Hiring Team'},`, ...lines, `Kind regards,\n${me}`]).filter(Boolean).join('\n\n'),
  });
  const re = zh ? (job ? `${me} - ${job}` : me) : job ? `${job} - ${me}` : me;

  if (zh) {
    const role = job ? `${job}一职` : '贵公司的职位';
    switch (kind) {
      case 'followUp':
        return wrap(`询问申请进展：${re}`, [
          events.some((e) => e.done || e.date < today)
            ? `我是${me}，${past ? `${dayText(past.date, true)}参加了${job || '贵公司职位'}的面试` : `正在应聘${role}`}。想请问目前的进展，以及大概什么时候会有结果。`
            : `我是${me}，${sent ? `${sent}` : ''}投递了${company}的${role}。想请问我的申请目前到了哪一步。`,
          '我对这个岗位仍然很感兴趣，如果需要补充材料，请随时告诉我。谢谢！',
        ]);
      case 'thanks':
        return wrap(`感谢您的面试：${re}`, [
          `我是${me}。谢谢您${past && past.date !== today ? `${dayText(past.date, true)}` : '今天'}抽时间和我聊${job ? `${job}这个岗位` : '这个岗位'}。`,
          '聊到的【面试里印象最深的一点】让我更想加入。如果还需要我补充什么，请随时联系我。',
        ]);
      case 'confirm':
        return wrap(`确认面试时间：${re}`, [`我是${me}，应聘${role}。${when ? `已收到通知，我会在${when}准时参加面试。` : '已收到面试通知，我会准时参加。'}`, '如果时间或方式有变化，请告诉我。谢谢！']);
      case 'availability':
        return wrap(`可以面试的时间：${re}`, [`我是${me}，应聘${role}。谢谢您的邀请，我很期待这次面试。`, '以下时间我都可以：【时间一】、【时间二】、【时间三】。请选一个您方便的，谢谢！']);
      case 'reschedule':
        return wrap(`申请调整面试时间：${re}`, [
          `我是${me}，应聘${role}。${when ? `原定${when}的面试` : '原定的面试'}，我因为【原因】没有办法参加，很抱歉给您添麻烦。`,
          '以下时间我都可以：【时间一】、【时间二】、【时间三】。如果方便，请帮我改到其中一个，谢谢！',
        ]);
      case 'moreTime':
        return wrap(`关于录用通知的回复时间：${re}`, [`我是${me}。谢谢${company}给我${role}的录用通知，我很珍惜这个机会。`, '为了认真考虑，想请问能不能把回复时间延到【日期】？在那之前我一定给您明确的答复。']);
      case 'negotiate':
        return wrap(`关于录用条件：${re}`, [
          `我是${me}。谢谢${company}给我${role}的录用通知，我很想加入。`,
          '看过条件以后，我想和您商量一下【薪资／入职时间／工作地点】：我希望是【你的期望】，因为【理由，例如手上的另一个 Offer、市场水平或相关经验】。',
          '如果有可以调整的空间，我很愿意聊一聊。谢谢！',
        ]);
      case 'newContact':
        return wrap(`更新联系方式：${re}`, [
          `我是${me}，应聘${company}的${role}。我的联系方式有变动，之前填的已经不用了。`,
          [`新的手机号：${contact?.phone || '【新的手机号】'}`, `新的邮箱：${contact?.email || '【新的邮箱】'}`].join('\n'),
          '麻烦您帮我更新，之后请用新的方式联系我。谢谢！',
        ]);
      case 'feedback':
        return wrap(`想请教面试反馈：${re}`, [
          `我是${me}，应聘过${role}。谢谢您告诉我结果，也谢谢您${past ? `${dayText(past.date, true)}` : ''}抽时间面试我。`,
          '如果方便，想请您说说我哪些地方还可以做得更好，一两句就很有帮助。希望以后还有机会。',
        ]);
      case 'askReferee':
        return wrap(`想请您做我的推荐人：${me}`, [
          `我是${me}。我正在应聘${company}的${role}，对方需要联系推荐人，想请问您愿不愿意做我的推荐人。`,
          '他们可能会问到【你们共事或上课的那段经历】。如果您愿意，请告诉我您方便的电话、邮箱和时间，我会把岗位介绍和我的简历发给您。',
          '如果不方便也完全没关系。谢谢您！',
        ]);
      case 'briefReferee':
        return wrap(`推荐人电话前的一点说明：${me}`, [
          `谢谢您愿意做我的推荐人。${company}正在考虑我应聘的${role}，近期可能会联系您。下面几点供您参考。`,
          brief?.wanted.length ? `这个岗位看重：${brief.wanted.join('、')}。` : '',
          brief?.lines.length ? `他们可能会问到我在${brief.where}的这些事：\n${brief.lines.map((l) => `- ${l}`).join('\n')}` : '他们可能会问到【你们共事或上课时，你做过的两三件事】。',
          '这些和我简历上写的一致。如果您记得的不一样，请按您的记忆说，也请告诉我。',
          '岗位介绍和我的简历随信附上。再次谢谢您！',
        ]);
      case 'accept':
        return wrap(`接受录用：${re}`, [`我是${me}。很高兴接受${company}${role}的录用通知。`, '请告诉我接下来要办的手续和需要准备的材料。期待和大家一起工作！']);
      case 'decline':
        return wrap(`关于录用通知的回复：${re}`, [`我是${me}。谢谢${company}给我${role}的录用通知，也谢谢您这段时间的安排。`, '经过认真考虑，我决定不接受这次的录用。很抱歉，希望以后还有机会合作。']);
      case 'withdraw':
        return wrap(`撤回申请：${re}`, [`我是${me}，应聘${company}的${role}。因为个人安排有变，我想撤回这次申请。`, '谢谢您花时间看我的材料，给您添麻烦了。']);
    }
  }
  const role = job ? `the ${job} role` : 'the role';
  const at = record.company ? ` at ${record.company}` : '';
  switch (kind) {
    case 'followUp':
      return wrap(`Following up on my application: ${re}`, [
        past
          ? `I interviewed for ${role}${at} on ${dayText(past.date, false)}, and I wanted to ask whether there is any news and when a decision might be made.`
          : `I applied for ${role}${at}${sent ? ` on ${sent}` : ''}, and I wanted to ask where my application stands.`,
        'I am still very interested. If there is anything else you need from me, please let me know.',
      ]);
    case 'thanks':
      return wrap(`Thank you: ${re}`, [
        `Thank you for your time ${past && past.date !== today ? `on ${dayText(past.date, false)}` : 'today'} and for telling me more about ${role}${at}.`,
        'I especially enjoyed hearing about [something from the interview]. If you would like anything else from me, I am happy to send it.',
      ]);
    case 'confirm':
      return wrap(`Interview confirmation: ${re}`, [`Thank you for the invitation to interview for ${role}${at}. ${when ? `I confirm that I will be there on ${when}.` : 'I confirm that I will attend.'}`, 'Please let me know if the time or the format changes.']);
    case 'availability':
      return wrap(`My availability: ${re}`, [`Thank you for the invitation to interview for ${role}${at}. I am looking forward to it.`, 'I am free at any of these times: [time one], [time two], [time three]. Please choose the one that suits you best.']);
    case 'reschedule':
      return wrap(`Request to move my interview: ${re}`, [
        `Thank you for the invitation to interview for ${role}${at}. Unfortunately I cannot make ${when ? `the time on ${when}` : 'the time we planned'} because [reason], and I am sorry for the trouble.`,
        'I am free at any of these times: [time one], [time two], [time three]. Would one of them suit you?',
      ]);
    case 'moreTime':
      return wrap(`Time to consider the offer: ${re}`, [`Thank you for offering me ${role}${at}. I am very glad to have it.`, 'I would like to consider it carefully. Would it be possible to reply by [date]? You will have a clear answer from me by then.']);
    case 'negotiate':
      return wrap(`Your offer: ${re}`, [
        `Thank you for offering me ${role}${at}. I would very much like to join you.`,
        'Having read the terms, I would like to talk about [the salary / the start date / the place of work]. I was hoping for [what you want], because [your reason: another offer, what the market pays, your experience].',
        'If there is some room, I would be glad to talk it over.',
      ]);
    case 'newContact':
      return wrap(`New contact details: ${re}`, [
        `I applied for ${role}${at}. My contact details have changed, and the ones in my application no longer reach me.`,
        [`Phone: ${contact?.phone || '[new phone number]'}`, `Email: ${contact?.email || '[new email address]'}`].join('\n'),
        'Could you please update them and use these from now on? Thank you.',
      ]);
    case 'feedback':
      return wrap(`Feedback on my interview: ${re}`, [
        `Thank you for letting me know about ${role}${at}, and for your time${past ? ` on ${dayText(past.date, false)}` : ''}.`,
        'If you have a moment, I would be grateful to hear what I could do better next time. A line or two would help a lot. I hope there will be another chance.',
      ]);
    case 'askReferee':
      return wrap(`Would you be a referee for me? ${me}`, [
        `I am applying for ${role}${at}, and they would like to speak to a referee. Would you be willing to be one of mine?`,
        'They may ask about [the time you worked or studied together]. If you are happy to do it, please tell me the phone number, email address and times that suit you, and I will send you the job description and my resume.',
        'If it is not a good time, that is completely fine.',
      ]);
    case 'briefReferee':
      return wrap(`Some notes before they call you: ${me}`, [
        `Thank you for agreeing to be my referee. They are considering me for ${role}${at} and may contact you soon. These notes may help.`,
        brief?.wanted.length ? `The job asks for: ${brief.wanted.join(', ')}.` : '',
        brief?.lines.length ? `They may ask about my time at ${brief.where}:\n${brief.lines.map((l) => `- ${l}`).join('\n')}` : 'They may ask about [two or three things you did while you worked or studied together].',
        'This is what my resume says. If you remember any of it differently, please say it as you remember it, and let me know.',
        'The job description and my resume are attached. Thank you again.',
      ]);
    case 'accept':
      return wrap(`Accepting the offer: ${re}`, [`I am delighted to accept the offer for ${role}${at}.`, 'Please let me know the next steps and any documents you need. I look forward to joining the team.']);
    case 'decline':
      return wrap(`Your offer: ${re}`, [`Thank you for offering me ${role}${at}, and for the time everyone gave me.`, 'After careful thought I have decided not to accept. I am sorry, and I hope we may cross paths again.']);
    case 'withdraw':
      return wrap(`Withdrawing my application: ${re}`, [`I would like to withdraw my application for ${role}${at}, as my plans have changed.`, 'Thank you for the time you have given it.']);
  }
}

/** A link that opens the draft in the computer's or phone's own mail app. Long ones are cut by some apps, so not offered. */
export function mailLink(to: string, subject: string, body: string): string | null {
  const link = `mailto:${encodeURIComponent(to.trim()).replace(/%40/g, '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\n/g, '\r\n'))}`;
  return link.length <= 1900 ? link : null;
}
