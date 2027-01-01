// "工作经验（由最近开始）", "Education (most recent first)": the order a part of a form wants its entries in. Pure.

const RECENT_FIRST = /由近[及到至]远|(?:由|从)(?:最)?高(?:学历|的)?[及到至]低|倒序|倒叙|(?:从|由|自)(?:您?的?)?(?:最近|最新|最高学历|最后学历|现在|目前)|最近的?(?:一[份段个家])?(?:工作|单位|经历)?(?:开始|往前|在前|填起|写起|填写起|起填)|(?:最高|最后|最新|目前|现在?)(?:的)?(?:学历|学位|学校|工作|单位)?(?:填起|写起|开始|起填|往前|在前)|most recent.{0,16}first|(?:start|begin)(?:ing|ning)? (?:with|from) (?:the |your )?(?:most recent|latest|current|present|highest)|reverse chronological|(?:latest|newest) first/i;
const OLDEST_FIRST = /由远[及到至]近|正序|(?:从|由|自)(?:高中|中学|大学|大专|本科|最早|第一份)|(?:按|依)时间(?:先后)?顺序|chronological order|(?:earliest|oldest) first/i;

/** Which way round the words above a part want its entries. Null when they do not say. */
export function orderAsked(text: string): 'recent' | 'oldest' | null {
  return RECENT_FIRST.test(text) ? 'recent' : OLDEST_FIRST.test(text) ? 'oldest' : null;
}

/** Entries that way round. An entry with no date has no place in time, so then they stay as the resume has them. */
export function inOrder<T extends { entry: unknown }>(rows: T[], order: 'recent' | 'oldest'): T[] {
  const until = ({ entry }: T): string => {
    const e = entry as { startDate?: string | null; endDate?: string | null; current?: boolean };
    return e.current ? `9999${e.startDate ?? ''}` : (e.endDate || e.startDate || '');
  };
  if (rows.some((r) => !until(r))) return rows;
  return [...rows].sort((a, b) => (order === 'recent' ? -1 : 1) * until(a).localeCompare(until(b)));
}
