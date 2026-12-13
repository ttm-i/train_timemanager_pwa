import { departureTime, diagramFor, MINUTE_MS, serviceDate } from './schedule.mjs';

export const WINDOW_MS = 10 * MINUTE_MS;
export const HISTORY_MS = 3 * MINUTE_MS;

export function timelineWindow(now, height) {
  return { start: now - HISTORY_MS, minuteHeight: height / 10 };
}

export function scheduledTimes(direction, date, holidays, override) {
  const { mode } = diagramFor(date, holidays, override);
  return direction.timetable[mode];
}

export function countdown(direction, now, holidays, override) {
  const date = serviceDate(now);
  const times = scheduledTimes(direction, date, holidays, override);
  if (!times.length) return '時刻表未登録';
  for (const time of times) {
    const scheduled = departureTime(date, time);
    if (scheduled + MINUTE_MS <= now) continue;
    if (scheduled <= now) return `${clockTime(scheduled)} 発車予定分`;
    const seconds = Math.ceil((scheduled - now) / 1000);
    const minutes = Math.floor(seconds / 60);
    return `あと${minutes ? minutes + '分' : ''}${seconds % 60}秒`;
  }
  return '本日の予定終了';
}

const formatter = new Intl.DateTimeFormat('ja-JP', {
  timeZone: 'Asia/Tokyo', hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit',
});
export const clockTime = (time) => formatter.format(time).slice(0, 5);
export const clockSeconds = (time) => formatter.format(time);

export function contrastColor(color) {
  const channels = color.slice(1).match(/../g).map((channel) => {
    const value = parseInt(channel, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const luminance = channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  return luminance >= Math.sqrt(0.0525) - 0.05 ? '#000' : '#fff';
}
