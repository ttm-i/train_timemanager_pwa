import { setupHolidayEditor } from './holiday-editor.mjs?v=18';
import { setupHolidayImport } from './holiday-csv.mjs?v=18';
import { setupTimeWheel } from './time-wheel.mjs?v=18';
import { setupBackup } from './backup.mjs?v=18';
import { watchForUpdates } from './updates.mjs?v=18';
import { setupManagement } from './management.mjs?v=18';
import { DAY_MS, MINUTE_MS, calendarDate, departureTime, diagramFor, parseTimetable, serviceDate, shiftServiceDate } from './schedule.mjs?v=18';
import { DEFAULT_TIMELINE_SPAN, MAX_DIRECTIONS, startupSet, directionsInOrder, organizeReferences, readSettings, saveSettings } from './settings.mjs?v=18';
import { clockSeconds, clockTime, contrastColor, countdown, scheduledTimes, timelineWindow } from './timeline.mjs?v=18';

const get = (id) => document.getElementById(id);
const scroll = get('scroll');
const rows = get('rows');
const editor = get('editor');
const form = editor.querySelector('form');
const colors = [['緑', '#296c55'], ['青', '#29658b'], ['紫', '#7d4c98'], ['茶', '#a34f2f']];
const auto = { mode: 'auto', serviceDate: null };
const bundledHolidays = await fetch('./holidays.json?v=18').then((response) => {
  if (!response.ok) throw new Error('祝日データを読み込めませんでした。');
  return response.json();
}).catch(() => ({ firstYear: 1, lastYear: 0, dates: {} }));
let storage;
try {
  storage = window.localStorage;
} catch {
  // readSettings reports unavailable storage.
}
const loaded = readSettings(storage);
let settings = loaded.settings;
const holidays = { ...bundledHolidays, imported: settings?.importedHolidays, edits: settings?.holidayEdits };
let columns = [];
let following = true;
let anchorDate;
let anchor = 0;
let trackMinuteHeight = 0;
let lastSecond = -1;
let rowStamp = '';
let frameId = 0;
let tables = new Map();
let originalForm;
let directionEdit;

function status(message) {
  get('status').hidden = !message;
  get('status').textContent = message;
}

function save(next, report = status) {
  const result = saveSettings(storage, next);
  if (!result.ok) {
    report(result.error);
    return false;
  }
  if (settings?.importedHolidays !== next.importedHolidays || settings?.holidayEdits !== next.holidayEdits) {
    holidays.imported = next.importedHolidays;
    holidays.edits = next.holidayEdits;
    invalidate();
  }
  settings = next;
  status('');
  return true;
}

function create(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function toggle(id, report = status) {
  const selected = settings.selectedDirectionIds;
  if (selected.length === MAX_DIRECTIONS && !selected.includes(id)) {
    report('最大4方面まで表示できます');
    return;
  }
  const selectedDirectionIds = selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id];
  if (save(organizeReferences({ ...settings, selectedDirectionIds }), report)) renderColumns();
}

function renderColumns() {
  const choices = directionsInOrder(settings);
  columns = choices.filter(({ direction }) => settings.selectedDirectionIds.includes(direction.id));
  get('headings').replaceChildren(create('span', '時刻', 'axis'), ...columns.map(({ station, line, direction }) => {
    const heading = create('button');
    const label = `${station.name} / ${line.name} / ${direction.name}`;
    heading.setAttribute('aria-label', label);
    heading.append(create('span', station.name), create('span', line.name),
      create('span', direction.name), create('span', '', 'remaining'));
    heading.onclick = () => {
      get('detail-text').textContent = label;
      get('details').showModal();
    };
    return heading;
  }));
  get('headings').hidden = get('view').hidden = columns.length === 0;
  get('empty').hidden = columns.length > 0;
  get('add').hidden = choices.length > 0;
  get('empty-text').textContent = choices.length
    ? '上のボタンから表示する方面を選んでください。'
    : '時刻表を登録すると、ここに次の発車予定が表示されます。';
  get('timeline-span').value = String(settings.timelineSpan ?? DEFAULT_TIMELINE_SPAN);
  const sets = get('sets');
  sets.replaceChildren(new Option('カスタム', ''),
    ...settings.displaySets.map(({ name, id }) => new Option(name, id)));
  sets.options[0].disabled = true;
  sets.value = settings.activeSetId ?? '';
  sets.disabled = settings.displaySets.length === 0;
  get('choose').disabled = choices.length === 0;
  management.refresh();
  document.body.style.setProperty('--columns', columns.length || 1);
  invalidate();
}

function invalidate() {
  tables = new Map();
  lastSecond = -1;
  rowStamp = '';
}

function syncAnchor(date, height) {
  if (anchorDate !== date) {
    anchorDate = date;
    anchor = departureTime(shiftServiceDate(date, -1), '03:00');
    rowStamp = '';
  }
  if (height !== trackMinuteHeight) {
    const previousTop = scroll.scrollTop;
    get('track').style.height = `${3 * DAY_MS / MINUTE_MS * height}px`;
    if (!following && trackMinuteHeight) scroll.scrollTop = previousTop / trackMinuteHeight * height;
    trackMinuteHeight = height;
  }
}

function minuteRow(time, height) {
  const day = serviceDate(time);
  if (!tables.has(day)) {
    tables.set(day, columns.map(({ direction }) => new Set(
      scheduledTimes(direction, day, holidays, settings.diagramOverride).map((value) => departureTime(day, value)),
    )));
  }
  const clock = clockTime(time);
  const row = create('div', '', 'minute columns');
  row.style.height = height + 'px';
  row.append(create('div', clock, 'axis'));
  for (const [index, { direction }] of columns.entries()) {
    const cell = create('div', '', 'cell');
    if (tables.get(day)[index].has(time)) {
      cell.dataset.time = clock;
      cell.textContent = clock;
      cell.style.setProperty('--band', direction.color);
      cell.style.setProperty('--ink', contrastColor(direction.color));
    }
    row.append(cell);
  }
  return row;
}

function drawTimeline(now, date) {
  const height = scroll.clientHeight;
  if (!height) return;
  const span = settings.timelineSpan ?? DEFAULT_TIMELINE_SPAN;
  const { start, minuteHeight } = timelineWindow(now, height, span);
  syncAnchor(following ? date : (anchorDate ?? date), minuteHeight);
  const top = following ? (start - anchor) / MINUTE_MS * minuteHeight : scroll.scrollTop;
  if (following && Math.abs(scroll.scrollTop - top) >= 1) scroll.scrollTop = top;
  const index = Math.max(0, Math.floor(top / minuteHeight));
  const stamp = `${index}/${minuteHeight}`;
  if (rowStamp !== stamp) {
    const last = Math.min(index + span + 1, 3 * DAY_MS / MINUTE_MS);
    const visible = [];
    for (let minute = index; minute < last; minute++) {
      visible.push(minuteRow(anchor + minute * MINUTE_MS, minuteHeight));
    }
    rows.replaceChildren(...visible);
    rowStamp = stamp;
  }
  const correction = following ? scroll.scrollTop - top : 0;
  rows.style.transform = `translateY(${index * minuteHeight + correction}px)`;
  const nowOffset = (now - anchor) / MINUTE_MS * minuteHeight - top;
  get('now-line').hidden = !following && (nowOffset < 0 || nowOffset >= height);
  get('now-line').style.top = following ? '30%' : nowOffset + 'px';
}

function draw() {
  frameId = 0;
  if (document.hidden) return;
  const now = Date.now();
  const second = Math.floor(now / 1000);
  const date = serviceDate(now);
  if (second !== lastSecond) {
    if (settings?.diagramOverride.mode !== 'auto' && settings?.diagramOverride.serviceDate
      && settings.diagramOverride.serviceDate !== date) {
      const next = { ...settings, diagramOverride: auto };
      if (!save(next)) settings = next;
      invalidate();
    }
    lastSecond = second;
    get('clock').textContent = clockSeconds(now);
    const override = settings?.diagramOverride ?? auto;
    const diagram = diagramFor(date, holidays, override);
    const select = get('diagram');
    select.options[0].textContent = diagramFor(date, holidays, auto).mode === 'weekday' ? '平日・自動' : '土休日・自動';
    select.value = override.mode;
    get('coverage').textContent = diagram.covered ? '' : '・祝日データ未収録';
    for (const [index, label] of get('headings').querySelectorAll('.remaining').entries()) {
      label.textContent = countdown(columns[index].direction, now, holidays, override);
    }
  }
  if (columns.length) drawTimeline(now, date);
  frameId = requestAnimationFrame(draw);
}

function restart() {
  if (frameId) cancelAnimationFrame(frameId);
  frameId = 0;
  if (document.hidden) return;
  following = true;
  get('resume').hidden = true;
  invalidate();
  draw();
}

function pause() {
  if (!following) return;
  following = false;
  get('resume').hidden = false;
}

get('resume').onclick = restart;
for (const event of ['wheel', 'touchmove']) scroll.addEventListener(event, pause, { passive: true });
scroll.addEventListener('keydown', (event) => {
  if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) pause();
});
document.addEventListener('visibilitychange', restart);
window.addEventListener('pageshow', restart);
get('diagram').onchange = (event) => {
  const mode = event.target.value;
  save({ ...settings, diagramOverride: mode === 'auto' ? auto : { mode, serviceDate: serviceDate(Date.now()) } });
  invalidate();
};
get('timeline-span').onchange = (event) => {
  if (!save({ ...settings, timelineSpan: Number(event.target.value) })) {
    event.target.value = String(settings.timelineSpan ?? DEFAULT_TIMELINE_SPAN);
  }
};
get('sets').onchange = (event) => {
  const set = settings.displaySets.find(({ id }) => id === event.target.value);
  if (!set) return;
  if (save({ ...settings, selectedDirectionIds: [...set.directionIds], activeSetId: set.id })) renderColumns();
  else event.target.value = settings.activeSetId ?? '';
};

let timetableMode;
setupTimeWheel(() => form.elements[timetableMode]);

function showTimetable(mode) {
  timetableMode = mode;
  for (const day of ['weekday', 'holiday']) {
    get(day + '-input').hidden = day !== mode;
    get('edit-' + day).setAttribute('aria-pressed', String(day === mode));
  }
}
for (const mode of ['weekday', 'holiday']) {
  get('edit-' + mode).onclick = () => {
    showTimetable(mode);
  };
}

function openDirection({ station, line, direction } = {}) {
  directionEdit = { direction, station, line };
  form.reset();
  get('editor-title').textContent = direction ? '方面を編集' : '時刻表を登録';
  for (const [field, parent] of [['station', station], ['line', line]]) {
    form.elements[field].value = parent?.name ?? '';
    form.elements[field].readOnly = Boolean(parent);
  }
  form.elements.direction.value = direction?.name ?? '';
  form.elements.weekday.value = direction?.timetable.weekday.join('\n') ?? '';
  form.elements.holiday.value = direction?.timetable.holiday.join('\n') ?? '';
  form.elements.color.value = direction?.color ?? colors[directionsInOrder(settings).length % colors.length][1];
  showTimetable('weekday');
  originalForm = JSON.stringify([...new FormData(form)]);
  get('form-error').textContent = '';
  editor.showModal();
}

get('add').onclick = () => openDirection();
get('palette').replaceChildren(...colors.map(([label, color]) => {
  const button = create('button', label);
  button.type = 'button';
  button.style.background = color;
  button.style.color = contrastColor(color);
  button.onclick = () => { form.elements.color.value = color; };
  return button;
}));

function closeEditor() {
  if (originalForm !== JSON.stringify([...new FormData(form)])
      && !window.confirm('変更を破棄しますか？')) return;
  editor.close();
}
get('cancel').onclick = closeEditor;
editor.addEventListener('cancel', (event) => {
  event.preventDefault();
  closeEditor();
});
form.onsubmit = (event) => {
  event.preventDefault();
  const fields = new FormData(form);
  const fail = (message) => { get('form-error').textContent = message; };
  const names = ['station', 'line', 'direction'].map((field) => fields.get(field).trim());
  if (names.some((name) => !name)) return fail('駅・路線・方面を入力してください。');
  const timetable = {};
  for (const [mode, label] of [['weekday', '平日'], ['holiday', '土休日']]) {
    try {
      timetable[mode] = parseTimetable(fields.get(mode));
    } catch (error) {
      showTimetable(mode);
      return fail(`${label} ${error.message}`);
    }
  }
  const next = structuredClone(settings);
  let station = next.stations.find(({ id, name }) =>
    directionEdit.station ? id === directionEdit.station.id : name.trim() === names[0]);
  if (!station) {
    station = { id: crypto.randomUUID(), name: names[0], lines: [] };
    next.stations.push(station);
  }
  let line = station.lines.find(({ id, name }) =>
    directionEdit.line ? id === directionEdit.line.id : name.trim() === names[1]);
  if (!line) {
    line = { id: crypto.randomUUID(), name: names[1], directions: [] };
    station.lines.push(line);
  }
  const previousId = directionEdit.direction?.id;
  if (line.directions.some(({ id, name }) => id !== previousId && name.trim() === names[2])) {
    return fail('同じ名前の方面が登録済みです。');
  }
  const id = previousId ?? crypto.randomUUID();
  const direction = { id, name: names[2], color: fields.get('color'), timetable };
  if (previousId) {
    line.directions[line.directions.findIndex((item) => item.id === previousId)] = direction;
  } else {
    line.directions.push(direction);
    if (next.selectedDirectionIds.length < MAX_DIRECTIONS) next.selectedDirectionIds.push(id);
  }
  if (save(organizeReferences(next), fail)) {
    editor.close();
    renderColumns();
  }
};

const management = setupManagement({
  state: () => settings,
  update(next, report) {
    if (!save(next, report)) return false;
    renderColumns();
    return true;
  },
  toggle,
  editDirection: openDirection,
});
setupBackup({
  storage,
  state: () => settings,
  replace(next, report) {
    if (!save(next, report)) return false;
    get('manage').disabled = get('diagram').disabled = get('add').disabled = false;
    get('recover').hidden = true;
    renderColumns();
    return true;
  },
});
setupHolidayImport({ state: () => settings, update: save });
setupHolidayEditor({ state: () => settings, update: save, holidays });
if (loaded.ok) {
  const now = Date.now();
  const dayType = diagramFor(calendarDate(now), holidays, auto).mode;
  const initialSet = startupSet(settings, clockTime(now), dayType);
  if (initialSet) {
    settings = { ...settings, selectedDirectionIds: [...initialSet.directionIds], activeSetId: initialSet.id };
  }
  renderColumns();
} else {
  status(loaded.error);
  get('recover').hidden = false;
  get('add').hidden = true;
  for (const id of ['add', 'diagram', 'manage', 'choose', 'sets']) get(id).disabled = true;
}
restart();
watchForUpdates();
