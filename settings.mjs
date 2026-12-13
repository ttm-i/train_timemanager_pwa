import { holidaySourceUrl, validHolidayData } from './holiday-csv.mjs?v=17';
import { expireOverride, isServiceDate, validTimetableTime } from './schedule.mjs?v=17';

export const SETTINGS_KEY = 'train_timemanager.settings';
export const MAX_DIRECTIONS = 4;

export const TIMELINE_SPANS = [15, 10, 7];
export const DEFAULT_TIMELINE_SPAN = 10;

export function validStartupWindow(window) {
  const clock = /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;
  return record(window) && typeof window.start === 'string' && typeof window.end === 'string'
    && clock.test(window.start) && clock.test(window.end) && window.start !== window.end
    && (window.days === undefined || ['both', 'weekday', 'holiday'].includes(window.days));
}

export function startupSet(settings, time, dayType) {
  return settings.displaySets.find(({ startupWindow }) => {
    if (!startupWindow) return false;
    const { start, end, days = 'both' } = startupWindow;
    if (days !== 'both' && days !== dayType) return false;
    return start < end ? start <= time && time < end : start <= time || time < end;
  });
}

export function emptySettings() {
  return {
    schemaVersion: 1,
    stations: [],
    displaySets: [],
    selectedDirectionIds: [],
    activeSetId: null,
    diagramOverride: { mode: 'auto', serviceDate: null },
  };
}

export function directionsInOrder(settings) {
  return settings.stations.flatMap((station) => station.lines.flatMap((line) =>
    line.directions.map((direction) => ({ station, line, direction }))));
}

export function sameSelection(first, second) {
  return first.length === second.length && first.every((id) => second.includes(id));
}

export function organizeReferences(settings) {
  const ids = new Set(directionsInOrder(settings).map(({ direction }) => direction.id));
  const selectedDirectionIds = settings.selectedDirectionIds.filter((id) => ids.has(id));
  const displaySets = settings.displaySets.map((set) => ({
    ...set, directionIds: set.directionIds.filter((id) => ids.has(id)),
  })).filter((set) => set.directionIds.length > 0);
  const active = displaySets.find((set) => set.id === settings.activeSetId);
  const activeSetId = active && sameSelection(active.directionIds, selectedDirectionIds)
    ? active.id : null;
  return { ...settings, selectedDirectionIds, displaySets, activeSetId };
}

function requireValid(value, message) {
  if (!value) throw new Error(message);
}

function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function validateSettings(data) {
  requireValid(record(data) && data.schemaVersion === 1, '対応していない設定データです。');
  const ids = new Set();
  const directionIds = new Set();

  function readItems(items, label, check, uniqueNames = true) {
    requireValid(Array.isArray(items), `${label}の一覧が不正です。`);
    const names = new Set();
    for (const item of items) {
      requireValid(record(item) && typeof item.id === 'string' && item.id.trim()
        && !ids.has(item.id), `${label}のIDが不正または重複しています。`);
      requireValid(typeof item.name === 'string' && item.name.trim(), `${label}名が空です。`);
      const name = item.name.trim();
      requireValid(!uniqueNames || !names.has(name), `同じ名前の${label}があります。`);
      ids.add(item.id);
      names.add(name);
      check(item);
    }
  }

  readItems(data.stations, '駅', (station) => {
    readItems(station.lines, '路線', (line) => {
      readItems(line.directions, '方面', (direction) => {
        directionIds.add(direction.id);
        requireValid(typeof direction.color === 'string' && /^#[0-9a-f]{6}$/i.test(direction.color),
          `方面「${direction.name}」の色が不正です。`);
        requireValid(record(direction.timetable),
          `方面「${direction.name}」の設定が不正です。`);
        for (const mode of ['weekday', 'holiday']) {
          const times = direction.timetable[mode];
          requireValid(Array.isArray(times) && times.every((time, index) =>
            validTimetableTime(time) && (index === 0 || times[index - 1] < time)),
          `方面「${direction.name}」の時刻表が不正です。`);
        }
      });
    });
  });

  function checkSelection(selection, minimum) {
    requireValid(Array.isArray(selection) && selection.length >= minimum
      && selection.length <= MAX_DIRECTIONS && new Set(selection).size === selection.length
      && selection.every((id) => directionIds.has(id)), '表示方面の指定が不正です。');
  }

  readItems(data.displaySets, '表示セット', (set) => {
    checkSelection(set.directionIds, 1);
    requireValid(set.startupWindow == null || validStartupWindow(set.startupWindow), '起動時の時間帯が不正です。');
  }, false);
  requireValid(data.timelineSpan === undefined || TIMELINE_SPANS.includes(data.timelineSpan),
    '時間軸の表示高さが不正です。');
  requireValid(data.holidaySource === undefined
    || (typeof data.holidaySource === 'string' && holidaySourceUrl(data.holidaySource)), '祝日の取得元URLが不正です。');
  requireValid(data.importedHolidays === undefined || validHolidayData(data.importedHolidays), '祝日データが不正です。');
  requireValid(data.holidayEdits === undefined || (record(data.holidayEdits)
    && Object.entries(data.holidayEdits).every(([date, name]) =>
      isServiceDate(date) && (name === null || (typeof name === 'string' && name.trim())))),
  '祝日の手動変更が不正です。');
  checkSelection(data.selectedDirectionIds, 0);
  requireValid(data.activeSetId === null || data.displaySets.some((set) =>
    set.id === data.activeSetId && sameSelection(set.directionIds, data.selectedDirectionIds)),
  '適用中の表示セットが不正です。');
  const override = data.diagramOverride;
  requireValid(record(override) && (
    (override.mode === 'auto' && override.serviceDate === null)
    || (['weekday', 'holiday'].includes(override.mode) && isServiceDate(override.serviceDate))
  ), 'ダイヤの指定が不正です。');
  return data;
}

export function readSettings(storage, now = Date.now()) {
  let raw;
  try {
    raw = storage.getItem(SETTINGS_KEY);
  } catch {
    return { ok: false, error: '端末の保存データを読み込めませんでした。', raw: null };
  }
  if (raw === null) return { ok: true, settings: emptySettings() };
  try {
    return { ok: true, settings: expireOverride(validateSettings(JSON.parse(raw)), now) };
  } catch {
    return {
      ok: false, raw,
      error: '保存データが破損しているか、対応していません。バックアップを復元するか、明示的に初期化してください。',
    };
  }
}

export function saveSettings(storage, settings) {
  try {
    validateSettings(settings);
  } catch (error) {
    return { ok: false, error: error.message };
  }
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    return { ok: false, error: '端末に保存できませんでした。' };
  }
  return { ok: true };
}
