export const DAY_MS = 86_400_000;
export const MINUTE_MS = 60_000;
const JST_OFFSET = 9 * 60 * MINUTE_MS;
const SERVICE_START = 3 * 60 * MINUTE_MS;

export function calendarDate(now) {
  return new Date(now + JST_OFFSET).toISOString().slice(0, 10);
}

export function serviceDate(now) {
  return new Date(now + JST_OFFSET - SERVICE_START).toISOString().slice(0, 10);
}

export function departureTime(date, time) {
  const [hour, minute] = time.split(':').map(Number);
  return Date.parse(date + 'T00:00:00+09:00') + (hour * 60 + minute) * MINUTE_MS;
}

export function isServiceDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

export function shiftServiceDate(date, days) {
  return new Date(Date.parse(date + 'T00:00:00Z') + days * DAY_MS).toISOString().slice(0, 10);
}

export function holidayDataForYear(holidays, year) {
  const imported = holidays.imported;
  return imported && year >= imported.firstYear && year <= imported.lastYear ? imported : holidays;
}

export function diagramFor(date, holidays, override) {
  const year = Number(date.slice(0, 4));
  const data = holidayDataForYear(holidays, year);
  const covered = year >= data.firstYear && year <= data.lastYear;
  const day = new Date(date + 'T00:00:00Z').getUTCDay();
  const isHoliday = Object.hasOwn(holidays.edits ?? {}, date)
    ? holidays.edits[date] !== null : covered && Object.hasOwn(data.dates, date);
  const automatic = day === 0 || day === 6 || isHoliday
    ? 'holiday' : 'weekday';
  const manual = override.mode !== 'auto' && override.serviceDate === date;
  return { mode: manual ? override.mode : automatic, manual, covered };
}

export function expireOverride(settings, now) {
  const override = settings.diagramOverride;
  if (override.mode === 'auto' || override.serviceDate === serviceDate(now)) return settings;
  return { ...settings, diagramOverride: { mode: 'auto', serviceDate: null } };
}

export function validTimetableTime(value) {
  return typeof value === 'string' && /^(?:0[3-9]|1[0-9]|2[0-6]):[0-5][0-9]$/.test(value);
}

function normalizeTimeText(text) {
  return text.replace(/[０-９]/g, (digit) =>
    String.fromCharCode(digit.charCodeAt(0) - 0xfee0)).replaceAll('：', ':');
}

export function parseTimetable(text) {
  const times = new Set();
  for (const [index, line] of text.split(/\r\n?|\n/).entries()) {
    const normalized = normalizeTimeText(line);
    for (const value of normalized.split(/[\s,、，]+/).filter(Boolean)) {
      if (!validTimetableTime(value)) {
        throw new Error(`${index + 1}行目「${value}」は無効です。03:00〜26:59のHH:mmで入力してください。`);
      }
      times.add(value);
    }
  }
  return [...times].sort();
}

export function timesAtInterval(start, end, intervalText) {
  if (!validTimetableTime(start) || !validTimetableTime(end)) {
    throw new Error('開始・終了時刻は03:00〜26:59で指定してください。');
  }
  const wholeMinutes = normalizeTimeText(intervalText.trim());
  const interval = Number(wholeMinutes);
  if (!/^\d+$/.test(wholeMinutes) || !Number.isSafeInteger(interval) || interval < 1) {
    throw new Error('間隔は1分以上の整数で入力してください。');
  }
  const toMinutes = (time) => {
    const [hour, minute] = time.split(':').map(Number);
    return hour * 60 + minute;
  };
  const first = toMinutes(start);
  const last = toMinutes(end);
  if (last < first) throw new Error('終了時刻は開始時刻以降にしてください。');
  const pad = (value) => String(value).padStart(2, '0');
  const times = [];
  for (let minute = first; minute <= last; minute += interval) {
    times.push(pad(Math.floor(minute / 60)) + ':' + pad(minute % 60));
  }
  return times;
}
