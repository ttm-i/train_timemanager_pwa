import { parseTimetable, timesAtInterval } from './schedule.mjs?v=16';

const pad = (value) => String(value).padStart(2, '0');

function setupWheel(element, minimum, maximum, changed) {
  element.setAttribute('aria-valuemin', minimum);
  element.setAttribute('aria-valuemax', maximum);
  const options = [];
  for (let value = minimum; value <= maximum; value++) {
    const option = document.createElement('div');
    option.textContent = pad(value);
    option.setAttribute('aria-hidden', 'true');
    option.onclick = () => {
      select(value);
      changed();
    };
    options.push(option);
    element.append(option);
  }

  let selected = minimum;
  function sync() {
    const height = options[0].offsetHeight;
    if (!height) return selected;
    selected = Math.min(maximum, Math.max(minimum, minimum + Math.round(element.scrollTop / height)));
    element.setAttribute('aria-valuenow', selected);
    element.setAttribute('aria-valuetext', pad(selected));
    return selected;
  }

  function select(value) {
    const next = Math.min(maximum, Math.max(minimum, value));
    element.scrollTop = (next - minimum) * options[0].offsetHeight;
    sync();
  }

  element.addEventListener('scroll', changed, { passive: true });
  element.addEventListener('keydown', (event) => {
    const value = sync();
    const commands = {
      ArrowUp: value + 1, ArrowDown: value - 1,
      PageUp: value + 5, PageDown: value - 5, Home: minimum, End: maximum,
    };
    if (!Object.hasOwn(commands, event.key)) return;
    event.preventDefault();
    select(commands[event.key]);
    changed();
  });

  return { select, value: sync };
}

export function setupTimeWheel(currentTimetable) {
  const get = (id) => document.getElementById(id);
  const dialog = get('time-wheel-dialog');
  const status = get('wheel-status');
  const interval = get('wheel-interval');
  const addButton = get('add-wheel-time');
  const hours = setupWheel(get('wheel-hour'), 3, 26, updateSelected);
  const minutes = setupWheel(get('wheel-minute'), 0, 59, updateSelected);
  let mode;
  let endpoint;
  let range;
  let singleTime;

  function selectedTime() {
    return pad(hours.value()) + ':' + pad(minutes.value());
  }

  function selectTime(time) {
    const [hour, minute] = time.split(':').map(Number);
    hours.select(hour);
    minutes.select(minute);
  }

  function updateSelected() {
    const time = selectedTime();
    if (mode === 'single') {
      singleTime = time;
      return;
    }
    range[endpoint] = time;
    get('wheel-start').textContent = '開始 ' + range.start;
    get('wheel-end').textContent = '終了 ' + range.end;
  }

  function chooseEndpoint(next) {
    updateSelected();
    endpoint = next;
    for (const key of ['start', 'end']) {
      get('wheel-' + key).setAttribute('aria-pressed', String(endpoint === key));
    }
    selectTime(range[endpoint]);
    status.textContent = '';
  }

  function showMode(next) {
    mode = next;
    const rangeMode = next === 'range';
    get('wheel-range-controls').hidden = !rangeMode;
    get('wheel-single').setAttribute('aria-pressed', String(!rangeMode));
    get('wheel-range').setAttribute('aria-pressed', String(rangeMode));
    addButton.textContent = rangeMode ? 'まとめて追加' : '追加';
    selectTime(rangeMode ? range[endpoint] : singleTime);
    updateSelected();
    status.textContent = '';
  }

  get('wheel-single').onclick = () => {
    if (mode === 'single') return;
    updateSelected();
    showMode('single');
  };
  get('wheel-range').onclick = () => {
    if (mode === 'range') return;
    updateSelected();
    showMode('range');
  };
  get('wheel-start').onclick = () => chooseEndpoint('start');
  get('wheel-end').onclick = () => chooseEndpoint('end');
  interval.addEventListener('input', () => { status.textContent = ''; });
  interval.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    addButton.click();
  });

  get('open-time-wheel').onclick = () => {
    singleTime = '07:00';
    try {
      singleTime = parseTimetable(currentTimetable().value).at(-1) ?? singleTime;
    } catch {
      // Keep pasted text and let the editor show its validation error.
    }
    range = { start: singleTime, end: singleTime };
    endpoint = 'start';
    interval.value = '10';
    get('wheel-start').setAttribute('aria-pressed', 'true');
    get('wheel-end').setAttribute('aria-pressed', 'false');
    dialog.showModal();
    showMode('single');
  };

  addButton.onclick = () => {
    const field = currentTimetable();
    updateSelected();
    try {
      const times = new Set(parseTimetable(field.value));
      const candidates = mode === 'range'
        ? timesAtInterval(range.start, range.end, interval.value)
        : [singleTime];
      const additions = candidates.filter((time) => !times.has(time));
      if (additions.length) field.value = [...times, ...additions].sort().join('\n');
      if (mode === 'single') {
        status.textContent = additions.length ? `${singleTime} を追加しました。` : `${singleTime} は追加済みです。`;
      } else {
        status.textContent = additions.length
          ? `${additions.length}本を追加しました。`
          : 'この範囲の時刻はすべて追加済みです。';
      }
    } catch (error) {
      status.textContent = error.message;
    }
  };
}
