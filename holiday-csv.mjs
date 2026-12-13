import { isServiceDate } from './schedule.mjs?v=17';

export const DEFAULT_HOLIDAY_SOURCE = 'https://www8.cao.go.jp/chosei/shukujitsu/syukujitsu.csv';
const header = '国民の祝日・休日月日,国民の祝日・休日名称';

export function holidaySourceUrl(value) {
  let url;
  try { url = new URL(value); } catch { return null; }
  return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
}

export function validHolidayData(data) {
  if (!data || !Number.isInteger(data.firstYear) || !Number.isInteger(data.lastYear)
      || data.firstYear < 1 || data.lastYear > 9999 || data.firstYear > data.lastYear
      || !data.dates || typeof data.dates !== 'object' || Array.isArray(data.dates)) return false;
  const entries = Object.entries(data.dates);
  if (!entries.length || !entries.every(([date, name]) => {
    const year = Number(date.slice(0, 4));
    return isServiceDate(date) && year >= data.firstYear && year <= data.lastYear
      && typeof name === 'string' && Boolean(name.trim());
  })) return false;
  for (let year = data.firstYear; year <= data.lastYear; year++) {
    if (!Object.hasOwn(data.dates, String(year).padStart(4, '0') + '-01-01')) return false;
  }
  return true;
}

export function parseHolidayCsv(bytes) {
  const utf8 = new TextDecoder().decode(bytes).trim();
  const text = utf8.startsWith(header) ? utf8 : new TextDecoder('shift_jis').decode(bytes).trim();
  const [columns, ...lines] = text.split(/\r\n?|\n/);
  if (columns.trim() !== header) throw new Error('内閣府の祝日CSV形式と一致しません。');
  const dates = {};
  let firstYear = Infinity;
  let lastYear = 0;
  for (const [index, line] of lines.entries()) {
    if (!line.trim()) continue;
    const row = /^\s*(\d{4})\/(\d{1,2})\/(\d{1,2}),(.*)$/.exec(line);
    if (!row) throw new Error(`${index + 2}行目の形式を確認してください。`);
    const [, year, month, day, raw] = row;
    const date = [year, month.padStart(2, '0'), day.padStart(2, '0')].join('-');
    const name = raw.trim().replace(/^"(.*)"$/, '$1').replaceAll('""', '"');
    if (!isServiceDate(date) || !name || name.includes('�') || Object.hasOwn(dates, date)) {
      throw new Error(`${index + 2}行目の日付または祝日名を確認してください。`);
    }
    dates[date] = name;
    firstYear = Math.min(firstYear, Number(year));
    lastYear = Math.max(lastYear, Number(year));
  }
  const data = { firstYear, lastYear, dates };
  if (!validHolidayData(data)) throw new Error('各年の元日を含む祝日CSVを選んでください。');
  return data;
}

export function setupHolidayImport({ state, update }) {
  const get = (id) => document.getElementById(id);
  const dialog = get('holiday-dialog');
  const source = get('holiday-source');
  const link = get('open-holiday-source');
  const file = get('holiday-file');
  const report = (message) => { get('holiday-status').textContent = message; };

  function render() {
    const { holidaySource, importedHolidays } = state();
    source.value = holidaySource ?? DEFAULT_HOLIDAY_SOURCE;
    link.href = source.value;
    get('holiday-coverage').textContent = importedHolidays
      ? `取込済み：${importedHolidays.firstYear}〜${importedHolidays.lastYear}年`
      : '同梱データを使用中';
  }

  get('open-holidays').onclick = () => {
    report('');
    render();
    dialog.showModal();
  };
  get('holiday-source-form').onsubmit = (event) => {
    event.preventDefault();
    const url = holidaySourceUrl(source.value.trim());
    if (!url) return report('取得元にはHTTPSのURLを入力してください。');
    if (update({ ...state(), holidaySource: url }, report)) {
      render();
      report('取得元を保存しました。');
    }
  };
  get('import-holiday-file').onclick = () => {
    file.value = '';
    file.click();
  };
  file.onchange = async () => {
    const selected = file.files[0];
    if (!selected) return;
    try {
      if (selected.size > 1_000_000) throw new Error('1MB以下の祝日CSVを選んでください。');
      const importedHolidays = parseHolidayCsv(await selected.arrayBuffer());
      if (!dialog.open) return;
      if (update({ ...state(), importedHolidays }, report)) {
        const draftUrl = source.value;
        render();
        source.value = draftUrl;
        report(`祝日データを取り込みました（${importedHolidays.firstYear}〜${importedHolidays.lastYear}年）。`);
      }
    } catch (error) {
      report(error.message);
    }
  };
}
