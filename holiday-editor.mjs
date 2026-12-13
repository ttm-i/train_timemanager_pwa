import { calendarDate, holidayDataForYear, isServiceDate } from './schedule.mjs?v=16';

export function setupHolidayEditor({ state, update, holidays }) {
  const get = (id) => document.getElementById(id);
  const dialog = get('holiday-review');
  const entry = get('holiday-entry');
  const form = entry.querySelector('form');
  const yearPicker = get('holiday-year');
  let editingDate;
  let snapshot;

  function report(id, message) {
    const element = get(id);
    element.textContent = message;
    element.hidden = !message;
  }

  function button(text, date, action) {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = text;
    element.setAttribute('aria-label', `${date}を${text}`);
    element.onclick = action;
    return element;
  }

  function sourceFor(date) {
    return holidayDataForYear(holidays, Number(date.slice(0, 4))).dates[date];
  }

  function render(year) {
    const imported = holidays.imported;
    const edits = state().holidayEdits ?? {};
    const years = new Set([year, Number(calendarDate(Date.now()).slice(0, 4))]);
    for (const { firstYear, lastYear } of [holidays, imported].filter(Boolean)) {
      for (let n = firstYear; n <= lastYear; n++) years.add(n);
    }
    Object.keys(edits).forEach((date) => years.add(Number(date.slice(0, 4))));
    yearPicker.replaceChildren(...[...years].sort((a, b) => b - a).map((n) => new Option(n + '年', n)));
    yearPicker.value = String(year);

    const data = holidayDataForYear(holidays, year);
    get('holiday-year-source').textContent = imported && data === imported
      ? '取り込んだCSVと手動変更'
      : year >= data.firstYear && year <= data.lastYear ? '同梱データと手動変更' : '手動変更のみ';
    const dates = new Set([...Object.keys(data.dates), ...Object.keys(edits)].filter((date) => Number(date.slice(0, 4)) === year));
    const rows = [...dates].sort().map((date) => {
      const changed = Object.hasOwn(edits, date);
      const name = changed ? edits[date] : data.dates[date];
      const row = document.createElement('div');
      row.className = 'management-item';
      const label = document.createElement('strong');
      label.textContent = `${date} ${name ?? '削除済み'}${changed && name ? '（手動）' : ''}`;
      const actions = document.createElement('div');
      actions.className = 'holiday-row-actions';
      if (name !== null) {
        actions.append(button('編集', date, () => openEntry(date, name)),
          button('削除', date, () => {
            if (!window.confirm(`${date}の祝日を削除しますか？`)) return;
            const next = { ...edits };
            if (sourceFor(date)) next[date] = null;
            else delete next[date];
            persist(next, year);
          }));
      }
      if (changed) {
        actions.append(button('手動変更を解除', date, () => {
          if (!window.confirm(`${date}の手動変更を解除しますか？`)) return;
          const next = { ...edits };
          delete next[date];
          persist(next, year);
        }));
      }
      row.append(label, actions);
      return row;
    });
    get('holiday-list').replaceChildren(...rows);
    report('holiday-review-status', rows.length ? '' : 'この年に祝日は登録されていません。');
  }

  function persist(edits, year, errorId = 'holiday-review-status') {
    if (!update({ ...state(), holidayEdits: edits }, (message) => report(errorId, message))) return false;
    render(year);
    return true;
  }

  function openEntry(date, name) {
    editingDate = date;
    form.reset();
    form.elements.date.value = date ?? '';
    form.elements.name.value = name ?? '';
    snapshot = JSON.stringify([...new FormData(form)]);
    get('holiday-entry-title').textContent = date ? '祝日を編集' : '祝日を追加';
    report('holiday-entry-status', '');
    entry.showModal();
  }

  function cancelEntry() {
    if (snapshot === JSON.stringify([...new FormData(form)]) || window.confirm('変更を破棄しますか？')) entry.close();
  }

  get('review-holidays').onclick = () => {
    const year = Number(calendarDate(Date.now()).slice(0, 4));
    const imported = holidays.imported;
    render(imported && (year < imported.firstYear || year > imported.lastYear) ? imported.lastYear : year);
    dialog.showModal();
  };
  yearPicker.onchange = () => render(Number(yearPicker.value));
  get('new-holiday').onclick = () => openEntry();
  get('cancel-holiday-entry').onclick = cancelEntry;
  entry.addEventListener('cancel', (event) => {
    event.preventDefault();
    cancelEntry();
  });
  form.onsubmit = (event) => {
    event.preventDefault();
    const date = form.elements.date.value;
    const name = form.elements.name.value.trim();
    const fail = (message) => report('holiday-entry-status', message);
    if (!isServiceDate(date) || !name) return fail('日付と祝日名を入力してください。');
    const edits = { ...state().holidayEdits };
    const existing = Object.hasOwn(edits, date) ? edits[date] : sourceFor(date);
    if (date !== editingDate && existing) return fail('その日付の祝日は登録済みです。一覧から編集してください。');
    if (editingDate && date !== editingDate) {
      if (sourceFor(editingDate)) edits[editingDate] = null;
      else delete edits[editingDate];
    }
    if (name === sourceFor(date)) delete edits[date];
    else edits[date] = name;
    if (persist(edits, Number(date.slice(0, 4)), 'holiday-entry-status')) entry.close();
  };
}
