import assert from 'node:assert/strict';
import test from 'node:test';
import { holidaySourceUrl, parseHolidayCsv } from '../holiday-csv.mjs';
import { calendarDate, diagramFor } from '../schedule.mjs';
import { startupSet } from '../settings.mjs';

const header = '国民の祝日・休日月日,国民の祝日・休日名称\n';
const csv = (body) => new TextEncoder().encode(header + body);

test('祝日CSVを検証し、取り込んだ年のダイヤに反映する', () => {
  const imported = parseHolidayCsv(csv('2028/1/1,元日\n2028/1/10,成人の日\n'));
  const holidays = { firstYear: 2027, lastYear: 2027, dates: { '2027-01-01': '元日' }, imported };
  const auto = { mode: 'auto' };
  assert.deepEqual(diagramFor('2028-01-10', holidays, auto), { mode: 'holiday', manual: false, covered: true });
  assert.equal(diagramFor('2027-01-01', holidays, auto).mode, 'holiday');
  assert.equal(diagramFor('2029-01-01', holidays, auto).covered, false);
  assert.throws(() => parseHolidayCsv(csv('2028/2/30,無効')), /2行目/);
  assert.throws(() => parseHolidayCsv(csv('2028/1/10,成人の日')), /元日/);
});

test('安全な取得元URLと日本時間の日種別に合う表示セットだけを使う', () => {
  assert.equal(holidaySourceUrl('javascript:alert(1)'), null);
  assert.equal(holidaySourceUrl('https://user:secret@example.test/'), null);
  assert.equal(holidaySourceUrl('https://example.test/data.csv'), 'https://example.test/data.csv');
  assert.equal(calendarDate(Date.parse('2027-01-01T00:30:00+09:00')), '2027-01-01');
  const weekday = { startupWindow: { start: '07:00', end: '09:00', days: 'weekday' } };
  const holiday = { startupWindow: { start: '07:00', end: '09:00', days: 'holiday' } };
  const settings = { displaySets: [weekday, holiday] };
  assert.equal(startupSet(settings, '08:00', 'holiday'), holiday);
  assert.equal(startupSet(settings, '08:00', 'weekday'), weekday);
});

test('手動追加・削除がCSVに優先し、土日は土休日のまま', () => {
  const imported = parseHolidayCsv(csv('2028/1/1,元日\n2028/1/10,成人の日\n'));
  const holidays = {
    firstYear: 2027, lastYear: 2027, dates: {}, imported,
    edits: { '2028-01-10': null, '2028-01-01': null, '2029-01-02': '手動追加' },
  };
  const auto = { mode: 'auto' };
  assert.equal(diagramFor('2028-01-10', holidays, auto).mode, 'weekday');
  assert.equal(diagramFor('2028-01-01', holidays, auto).mode, 'holiday');
  assert.deepEqual(diagramFor('2029-01-02', holidays, auto), { mode: 'holiday', manual: false, covered: false });
});
