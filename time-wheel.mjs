import { parseTimetable } from './schedule.mjs';

const pad = (value) => String(value).padStart(2, '0');

function setupWheel(element, minimum, maximum) {
  element.setAttribute('aria-valuemin', minimum);
  element.setAttribute('aria-valuemax', maximum);
  const options = [];
  for (let value = minimum; value <= maximum; value++) {
    const option = document.createElement('div');
    option.textContent = pad(value);
    option.setAttribute('aria-hidden', 'true');
    option.onclick = () => select(value);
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

  element.addEventListener('scroll', sync, { passive: true });
  element.addEventListener('keydown', (event) => {
    const value = sync();
    const commands = {
      ArrowUp: value + 1, ArrowDown: value - 1,
      PageUp: value + 5, PageDown: value - 5, Home: minimum, End: maximum,
    };
    if (!Object.hasOwn(commands, event.key)) return;
    event.preventDefault();
    select(commands[event.key]);
  });

  return { select, value: sync };
}

export function setupTimeWheel(currentTimetable) {
  const get = (id) => document.getElementById(id);
  const dialog = get('time-wheel-dialog');
  const status = get('wheel-status');
  const hours = setupWheel(get('wheel-hour'), 3, 26);
  const minutes = setupWheel(get('wheel-minute'), 0, 59);
  get('open-time-wheel').onclick = () => {
    let initial = '07:00';
    try {
      initial = parseTimetable(currentTimetable().value).at(-1) ?? initial;
    } catch {
      // Keep pasted text and let the editor show its validation error.
    }
    const [hour, minute] = initial.split(':').map(Number);
    status.textContent = '';
    dialog.showModal();
    hours.select(hour);
    minutes.select(minute);
  };
  get('add-wheel-time').onclick = () => {
    const time = pad(hours.value()) + ':' + pad(minutes.value());
    const field = currentTimetable();
    try {
      const times = parseTimetable(field.value);
      if (times.includes(time)) {
        status.textContent = `${time} は追加済みです。`;
        return;
      }
      field.value = [...times, time].sort().join('\n');
      status.textContent = `${time} を追加しました。`;
    } catch (error) {
      status.textContent = error.message;
    }
  };
}
