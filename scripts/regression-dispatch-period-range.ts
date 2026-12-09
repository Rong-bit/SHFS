import assert from 'node:assert/strict';
import {
  fillEmptySessionSubstitutes,
  mergeExpandedPeriodSelection,
  publicDispatchRateCaption,
  type PeriodSubstituteOption,
} from '../src/utils/dispatchPeriodRange';

const periods1to7 = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
const periods1to8 = [...periods1to7, 'p8'];

const entered = mergeExpandedPeriodSelection({
  entering: true,
  previousSelected: [],
  previousRangeIds: [],
  nextRangeIds: periods1to8,
});
assert.deepEqual(entered, periods1to8);

const expanded = mergeExpandedPeriodSelection({
  entering: false,
  previousSelected: periods1to7.filter((id) => id !== 'p3'),
  previousRangeIds: periods1to7,
  nextRangeIds: periods1to8,
});
assert.deepEqual(expanded, ['p1', 'p2', 'p4', 'p5', 'p6', 'p7', 'p8']);

const unchanged = mergeExpandedPeriodSelection({
  entering: false,
  previousSelected: periods1to8.filter((id) => id !== 'p8'),
  previousRangeIds: periods1to8,
  nextRangeIds: periods1to8,
});
assert.deepEqual(unchanged, periods1to7);

const shrunk = mergeExpandedPeriodSelection({
  entering: false,
  previousSelected: periods1to8,
  previousRangeIds: periods1to8,
  nextRangeIds: periods1to7,
});
assert.deepEqual(shrunk, periods1to7);

const option = (
  teacherId: string,
  extra: Partial<PeriodSubstituteOption> = {}
): PeriodSubstituteOption => ({
  teacherId,
  hasClash: false,
  examClashWaived: false,
  isSameSubject: false,
  isSameDept: false,
  ...extra,
});

const chosenThenExpanded = fillEmptySessionSubstitutes({
  sessionIds: periods1to8,
  current: Object.fromEntries(periods1to7.map((id) => [id, 't-a'])),
  userHasChosen: true,
  chosenTeacherId: 't-a',
  candidatesBySession: {
    p8: [option('t-a'), option('t-b', { isSameSubject: true })],
  },
});
assert.equal(chosenThenExpanded.p8, 't-a');
assert.equal(chosenThenExpanded.p3, 't-a');

const clashLeavesEighthEmpty = fillEmptySessionSubstitutes({
  sessionIds: ['p8'],
  current: {},
  userHasChosen: true,
  chosenTeacherId: 't-a',
  candidatesBySession: {
    p8: [option('t-a', { hasClash: true }), option('t-b')],
  },
});
assert.equal(clashLeavesEighthEmpty.p8, undefined);

const clearedDoesNotAutoFill = fillEmptySessionSubstitutes({
  sessionIds: ['p8'],
  current: {},
  userHasChosen: true,
  chosenTeacherId: '',
  candidatesBySession: { p8: [option('t-b', { isSameSubject: true })] },
});
assert.equal(clearedDoesNotAutoFill.p8, undefined);

const autoPicksSameSubject = fillEmptySessionSubstitutes({
  sessionIds: ['p8'],
  current: {},
  userHasChosen: false,
  chosenTeacherId: '',
  candidatesBySession: {
    p8: [option('t-a'), option('t-b', { isSameSubject: true })],
  },
});
assert.equal(autoPicksSameSubject.p8, 't-b');

const keepsExisting = fillEmptySessionSubstitutes({
  sessionIds: ['p1', 'p8'],
  current: { p1: 't-a' },
  userHasChosen: true,
  chosenTeacherId: 't-b',
  candidatesBySession: {
    p1: [option('t-b')],
    p8: [option('t-b')],
  },
});
assert.equal(keepsExisting.p1, 't-a');
assert.equal(keepsExisting.p8, 't-b');

const unchangedMap = { p1: 't-a' };
const sameRef = fillEmptySessionSubstitutes({
  sessionIds: ['p1'],
  current: unchangedMap,
  userHasChosen: true,
  chosenTeacherId: 't-b',
  candidatesBySession: { p1: [option('t-b')] },
});
assert.equal(sameRef, unchangedMap);

assert.equal(
  publicDispatchRateCaption([1, 2, 3, 4, 5, 6, 7], { maxPeriod: 8, counselingPeriods: [8] }, 505, 660),
  '🏛️ 公費派代 (505元/節)'
);
assert.equal(
  publicDispatchRateCaption([8], { maxPeriod: 8, counselingPeriods: [8] }, 505, 660),
  '🏛️ 公費派代 (660元/節)'
);
assert.equal(
  publicDispatchRateCaption([1, 8], { maxPeriod: 8, counselingPeriods: [8] }, 505, 660),
  '🏛️ 公費派代（日間 505元/節、課輔 660元/節）'
);

console.log('regression-dispatch-period-range: ok');
