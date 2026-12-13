import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  departureTime, diagramFor, expireOverride, parseTimetable, serviceDate, shiftServiceDate, timesAtInterval,
} from '../schedule.mjs';
import {
  emptySettings, organizeReferences, readSettings, saveSettings, SETTINGS_KEY, startupSet, validateSettings,
} from '../settings.mjs';

const holidays = JSON.parse(readFileSync(new URL('../holidays.json', import.meta.url), 'utf8'));
const auto = { mode: 'auto', serviceDate: null };
const friday = '2026-12-11';

function fixture() {
  const settings = emptySettings();
  settings.stations.push({
    id: 's1', name: '蒲田駅',
    lines: [{
      id: 'l1', name: '池上線',
      directions: [{
        id: 'd1', name: '五反田方面', color: '#AABBCC',
        timetable: { weekday: ['05:12', '24:15'], holiday: ['05:30'] },
      }],
    }],
  });
  settings.displaySets.push({ id: 'set1', name: '通勤', directionIds: ['d1'] });
  settings.selectedDirectionIds = ['d1'];
  settings.activeSetId = 'set1';
  return settings;
}

test('時刻表の区切り、全角入力、重複、空欄、不正な時刻', () => {
  assert.deepEqual(parseTimetable('２４：１５、03:00\r\n12:15, 03:00　26:59'),
    ['03:00', '12:15', '24:15', '26:59']);
  assert.deepEqual(parseTimetable('  '), []);
  for (const invalid of ['00:15', '02:59', '27:00', '12:60', '3:15', '12:15:00']) {
    assert.throws(() => parseTimetable('12:15\n' + invalid), /2行目/);
  }
});

test('金曜24:15は金曜ダイヤ、土曜03:00から土休日ダイヤ', () => {
  const midnight = Date.parse('2026-12-12T00:15:00+09:00');
  assert.equal(departureTime(friday, '24:15'), midnight);
  assert.equal(serviceDate(midnight), friday);
  assert.equal(diagramFor(serviceDate(midnight), holidays, auto).mode, 'weekday');
  const boundary = Date.parse('2026-12-12T03:00:00+09:00');
  assert.equal(serviceDate(boundary - 1), friday);
  assert.equal(serviceDate(boundary), '2026-12-12');
  assert.equal(diagramFor(serviceDate(boundary), holidays, auto).mode, 'holiday');
  assert.equal(shiftServiceDate('2027-01-01', -1), '2026-12-31');
});

test('祝日、振替休日、国民の休日、収録年外の曜日判定', () => {
  for (const date of ['2026-01-01', '2026-05-06', '2026-09-22']) {
    assert.deepEqual(diagramFor(date, holidays, auto),
      { mode: 'holiday', manual: false, covered: true });
  }
  assert.deepEqual(diagramFor('2028-02-11', holidays, auto),
    { mode: 'weekday', manual: false, covered: false });
});

test('手動指定は対象運行日のみに適用し、03:00で解除する', () => {
  const settings = { ...emptySettings(), diagramOverride: { mode: 'holiday', serviceDate: friday } };
  assert.equal(diagramFor(friday, holidays, settings.diagramOverride).manual, true);
  assert.equal(diagramFor('2026-12-10', holidays, settings.diagramOverride).mode, 'weekday');
  assert.equal(expireOverride(settings, Date.parse('2026-12-12T02:59:59+09:00')), settings);
  assert.deepEqual(expireOverride(settings, Date.parse('2026-12-12T03:00:00+09:00')).diagramOverride, auto);
});

test('階層・参照の検証と、削除された方面に紐づくデータの整理', () => {
  assert.deepEqual(validateSettings(fixture()), fixture());
  const duplicate = fixture();
  duplicate.stations.push({ id: 's2', name: ' 蒲田駅 ', lines: [] });
  assert.throws(() => validateSettings(duplicate), /同じ名前/);
  const dangling = fixture();
  dangling.stations = [];
  assert.throws(() => validateSettings(dangling), /表示方面/);
  assert.deepEqual(organizeReferences(dangling), emptySettings());
  const overflow = fixture();
  const directions = overflow.stations[0].lines[0].directions;
  for (let index = 2; index <= 5; index++) {
    directions.push({ ...directions[0], id: 'd' + index, name: '方面' + index });
  }
  overflow.selectedDirectionIds = directions.map(({ id }) => id);
  assert.throws(() => validateSettings(overflow), /表示方面/);
});

test('初回起動、設定復元、破損データの保持、保存失敗', () => {
  const map = new Map([['train-boards-v1', '試作データ']]);
  const storage = { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) };
  assert.deepEqual(readSettings(storage), { ok: true, settings: emptySettings() });
  assert.deepEqual(saveSettings(storage, fixture()), { ok: true });
  assert.deepEqual(readSettings(storage), { ok: true, settings: fixture() });
  const legacy = fixture();
  legacy.stations[0].lines[0].directions[0].favorite = true;
  map.set(SETTINGS_KEY, JSON.stringify(legacy));
  assert.deepEqual(readSettings(storage), { ok: true, settings: legacy });
  assert.equal(map.get('train-boards-v1'), '試作データ');
  map.set(SETTINGS_KEY, '{broken');
  assert.equal(readSettings(storage).ok, false);
  assert.equal(map.get(SETTINGS_KEY), '{broken');
  const blocked = { setItem() { throw new Error('quota'); } };
  assert.deepEqual(saveSettings(blocked, fixture()), { ok: false, error: '端末に保存できませんでした。' });
});

test('間隔指定は開始を含み、終了を超えず、深夜の24時台も扱う', () => {
  assert.deepEqual(timesAtInterval('23:50', '24:12', '１０'), ['23:50', '24:00', '24:10']);
  assert.deepEqual(timesAtInterval('07:00', '07:20', '10'), ['07:00', '07:10', '07:20']);
  assert.deepEqual(timesAtInterval('07:00', '07:00', '1'), ['07:00']);
  assert.throws(() => timesAtInterval('07:00', '06:00', '10'), /終了時刻/);
  assert.throws(() => timesAtInterval('07:00', '27:00', '10'), /03:00/);
  for (const invalid of ['', '0', '2.5', '-1', '1e2']) {
    assert.throws(() => timesAtInterval('07:00', '08:00', invalid), /整数/);
  }
});

test('起動時のセットは開始を含み、終了を含まず、日付またぎと優先順を扱う', () => {
  const morning = { id: 'morning', startupWindow: { start: '07:00', end: '09:00' } };
  const night = { id: 'night', startupWindow: { start: '23:00', end: '01:00' } };
  const overlap = { id: 'overlap', startupWindow: { start: '08:00', end: '10:00' } };
  const settings = { displaySets: [morning, night, overlap] };
  for (const [time, expected] of [['06:59', undefined], ['07:00', morning], ['08:00', morning],
    ['09:00', overlap], ['23:30', night], ['00:30', night], ['01:00', undefined]]) {
    assert.equal(startupSet(settings, time), expected);
  }
  const invalid = fixture();
  invalid.displaySets[0].startupWindow = { start: '07:00', end: '07:00' };
  assert.throws(() => validateSettings(invalid), /時間帯/);
});
