import assert from 'node:assert/strict';
import { mergeExpandedPeriodSelection } from '../src/utils/dispatchPeriodRange';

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

console.log('regression-dispatch-period-range: ok');
