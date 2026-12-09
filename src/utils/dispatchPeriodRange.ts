import { isCounselingPeriod } from './periodConfig';

/**
 * 連續派代勾選：
 * 第一次進入範圍時全選。
 * 之後範圍變大（例如迄節從 7 改成 8）時，只補上新進入範圍的課堂；
 * 使用者已取消的節次維持不勾。範圍縮小則拿掉超出的節。
 */
export function mergeExpandedPeriodSelection(params: {
  entering: boolean;
  previousSelected: string[];
  previousRangeIds: string[];
  nextRangeIds: string[];
}): string[] {
  const { entering, previousSelected, previousRangeIds, nextRangeIds } = params;
  if (entering) return [...nextRangeIds];
  const nextSet = new Set(nextRangeIds);
  const prevRange = new Set(previousRangeIds);
  const kept = previousSelected.filter((id) => nextSet.has(id));
  const keptSet = new Set(kept);
  const added = nextRangeIds.filter((id) => !prevRange.has(id) && !keptSet.has(id));
  return [...kept, ...added];
}

export type PeriodSubstituteOption = {
  teacherId: string;
  hasClash: boolean;
  examClashWaived: boolean;
  isSameSubject: boolean;
  isSameDept: boolean;
};

/**
 * 連續節次的空堂補代理人。
 * 已寫入的節次不覆寫。使用者已指定代理人時，只把同一人補到新勾選、且該人此節不衝堂的課堂；
 * 尚未指定時才依同科目、同科別、空堂自動挑人。使用者清空代理人後不再自動補。
 * 沒有變動時回傳原本的物件，方便略過多餘的狀態更新。
 */
export function fillEmptySessionSubstitutes(params: {
  sessionIds: string[];
  current: Record<string, string>;
  userHasChosen: boolean;
  chosenTeacherId: string;
  candidatesBySession: Record<string, PeriodSubstituteOption[]>;
}): Record<string, string> {
  const { sessionIds, current, userHasChosen, chosenTeacherId, candidatesBySession } = params;
  const next = { ...current };
  let changed = false;
  for (const sessionId of sessionIds) {
    if (next[sessionId]) continue;
    const options = candidatesBySession[sessionId] || [];
    if (userHasChosen) {
      if (!chosenTeacherId) continue;
      const chosen = options.find((option) => option.teacherId === chosenTeacherId);
      if (!chosen || chosen.hasClash) continue;
      next[sessionId] = chosenTeacherId;
      changed = true;
      continue;
    }
    const free = options.filter((option) => !option.hasClash && !option.examClashWaived);
    const best =
      free.find((option) => option.isSameSubject) ||
      free.find((option) => option.isSameDept) ||
      free[0];
    if (!best) continue;
    next[sessionId] = best.teacherId;
    changed = true;
  }
  return changed ? next : current;
}

/** 公費派代摘要的鐘點費。連續節次同時含日間與課輔時，兩種費率都要寫出來。 */
export function publicDispatchRateCaption(
  periods: number[],
  config: Parameters<typeof isCounselingPeriod>[1],
  dayRate: number,
  nightRate: number
): string {
  const counselingFlags = periods.map((period) => isCounselingPeriod(period, config));
  const hasCounseling = counselingFlags.some(Boolean);
  const hasDaytime = counselingFlags.some((flag) => !flag);
  if (hasCounseling && hasDaytime) {
    return `🏛️ 公費派代（日間 ${dayRate}元/節、課輔 ${nightRate}元/節）`;
  }
  const rate = hasCounseling ? nightRate : dayRate;
  return `🏛️ 公費派代 (${rate}元/節)`;
}
