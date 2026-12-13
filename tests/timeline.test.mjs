import assert from 'node:assert/strict';
import test from 'node:test';
import { clockTime, contrastColor, countdown, timelineWindow } from '../timeline.mjs';

const holidays = { firstYear: 2026, lastYear: 2027, dates: {} };
const auto = { mode: 'auto', serviceDate: null };
const direction = { timetable: { weekday: ['12:15', '12:16', '24:15'], holiday: [] } };
const at = (time) => Date.parse(time + '+09:00');

test('現在線は画面の30%、1分の高さは画面の10%', () => {
  const now = at('2026-12-11T12:14:25');
  const { start, minuteHeight } = timelineWindow(now, 500);
  assert.equal(minuteHeight, 50);
  assert.equal((now - start) / 60_000 * minuteHeight, 150);
  assert.equal(at('2026-12-11T12:16:00') - at('2026-12-11T12:15:00'), 60_000);
});

test('秒表示、連続する発車予定分、深夜の日付境界', () => {
  const cases = [
    ['2026-12-11T12:14:25', 'あと35秒'],
    ['2026-12-11T12:15:00', '12:15 発車予定分'],
    ['2026-12-11T12:15:59.999', '12:15 発車予定分'],
    ['2026-12-11T12:16:00', '12:16 発車予定分'],
    ['2026-12-12T00:15:00', '00:15 発車予定分'],
    ['2026-12-12T00:16:00', '本日の予定終了'],
    ['2026-12-12T03:00:00', '時刻表未登録'],
  ];
  for (const [time, expected] of cases) {
    assert.equal(countdown(direction, at(time), holidays, auto), expected);
  }
  assert.equal(clockTime(at('2026-12-12T00:00:00')), '00:00');
});

test('発車セルの色に応じた文字色', () => {
  assert.equal(contrastColor('#FFFFFF'), '#000');
  assert.equal(contrastColor('#000000'), '#fff');
});

test('表示高さを変えても現在線はタイムラインの30%にある', () => {
  const now = at('2026-12-11T12:14:25');
  for (const span of [7, 10, 15]) {
    const { start, minuteHeight } = timelineWindow(now, 420, span);
    assert.equal(minuteHeight, 420 / span);
    assert.ok(Math.abs((now - start) / 60_000 * minuteHeight - 126) < 0.001);
  }
});
