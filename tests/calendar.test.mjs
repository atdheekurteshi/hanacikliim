import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseISODate, formatISODate, differenceInDays, formatToAlbanianDate, getCycleState } from '../.test-build/cycle.js';

test('invalid and impossible calendar dates are rejected', () => {
  for (const date of ['2026-02-30', '2026-13-01', '2026-04-31', '2026-1-01', '', null]) {
    assert.throws(() => parseISODate(date), /Invalid calendar date/);
  }
});
test('valid dates round-trip including leap day and early years', () => {
  for (const date of ['2024-02-29', '2026-12-31', '0099-01-01']) {
    assert.equal(formatISODate(parseISODate(date)), date);
  }
});
test('calendar differences survive Vienna daylight saving transitions', () => {
  assert.equal(differenceInDays(parseISODate('2026-03-30'), parseISODate('2026-03-29')), 1);
  assert.equal(differenceInDays(parseISODate('2026-10-26'), parseISODate('2026-10-25')), 1);
});
test('calendar differences preserve early years across the first century', () => {
  for (const [later, earlier, expected] of [
    ['0100-01-01', '0099-12-31', 1],
    ['0000-03-01', '0000-02-28', 2],
    ['0001-01-01', '0000-01-01', 366],
    ['0100-03-01', '0100-02-28', 1],
    ['2000-03-01', '2000-02-28', 2],
  ]) {
    assert.equal(differenceInDays(parseISODate(later), parseISODate(earlier)), expected);
    assert.equal(differenceInDays(parseISODate(earlier), parseISODate(later)), -expected);
  }
});
test('display formatting retains an invalid value instead of silently moving its date', () => {
  assert.equal(formatToAlbanianDate('2026-02-30'), '2026-02-30');
});
test('invalid persisted dates show an unconfigured state without crashing', () => {
  const state = getCycleState('2026-11-07', { lastPeriodStart: '2026-02-30', cycleLength: 28, periodLength: 5 });
  assert.equal(state.cycleDay, 0);
  assert.equal(state.nextPeriodDateFormatted, '-');
});
