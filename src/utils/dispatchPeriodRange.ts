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
