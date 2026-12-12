const get = (id) => document.getElementById(id);
const sample = {
  station: 'みほん駅', line: 'サンプル線', direction: '市街地方面',
  times: Array.from({ length: 144 }, (_, index) => index * 10),
};
const storageKey = 'train-timetables-v1';
let saved;
try {
  saved = JSON.parse(localStorage.getItem(storageKey));
} catch {
  saved = null;
}
let boards = saved?.boards ?? [];
let selected = saved?.selected ?? -1;
const dialog = document.querySelector('dialog');
const form = dialog.querySelector('form');
const timeline = get('timeline');
const japanClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
let editing;
let lastNext = -1;
let following = true;
let departures = [];

function formatTime(minutes) {
  const withinDay = minutes % 1440;
  return [Math.floor(withinDay / 60), withinDay % 60]
    .map((part) => String(part).padStart(2, '0')).join(':');
}

function showBoard() {
  const board = boards[selected] ?? sample;
  get('boards').replaceChildren(
    new Option('サンプル時刻表', '-1'),
    ...boards.map((item, index) => new Option(
      `${item.station} · ${item.line} · ${item.direction}`, String(index),
    )),
  );
  get('boards').value = String(selected);
  get('station').textContent = board.station;
  get('line').textContent = board.line;
  get('direction').textContent = board.direction;
  get('edit').hidden = selected === -1;
  departures = [...new Set([-1440, 0, 1440].flatMap(
    (offset) => board.times.map((minute) => minute + offset),
  ))].filter((minute) => minute >= 0 && minute < 2880).sort((a, b) => a - b);
  timeline.replaceChildren(...departures.map((minute) => {
    const row = document.createElement('li');
    const time = document.createElement('span');
    time.className = 'departure';
    time.textContent = formatTime(minute);
    if (minute >= 1440) {
      const day = document.createElement('span');
      day.className = 'day';
      day.textContent = '翌日';
      time.append(day);
    }
    row.append(time, document.createElement('span'));
    return row;
  }));
  lastNext = -1;
  following = true;
  tick();
}

function scrollToNext() {
  const row = timeline.children[lastNext];
  if (row) {
    timeline.scrollTo({
      top: row.getBoundingClientRect().top - timeline.getBoundingClientRect().top
        + timeline.scrollTop - row.offsetHeight,
      behavior: 'smooth',
    });
  }
}

function tick() {
  const time = japanClock.format(new Date());
  get('clock').textContent = `${time.slice(0, 5)} JST`;
  const [hour, minute, second] = time.split(':').map(Number);
  const now = hour * 3600 + minute * 60 + second;
  const nextIndex = departures.findIndex((departure) => (departure + 1) * 60 > now);
  const next = departures[nextIndex];
  if (next === undefined) return;
  const remaining = Math.ceil((next * 60 - now) / 60);
  get('count').textContent = remaining <= 0 ? '発車時刻' : `約 ${remaining} 分`;
  get('next').textContent = `${next >= 1440 ? '翌日 ' : ''}${formatTime(next)} 発`;
  if (nextIndex !== lastNext) {
    for (const [index, row] of Array.from(timeline.children).entries()) {
      row.classList.toggle('past', index < nextIndex);
      row.classList.toggle('up-next', index === nextIndex);
      row.lastElementChild.textContent = index === nextIndex ? '次の発車' : '';
    }
    lastNext = nextIndex;
    if (following) scrollToNext();
  }
}

function openForm(index) {
  editing = index;
  const board = boards[index];
  form.reset();
  get('error').textContent = '';
  get('form-title').textContent = board ? '時刻表を編集' : '時刻表を登録';
  if (board) {
    for (const field of ['station', 'line', 'direction']) {
      form.elements[field].value = board[field];
    }
    form.elements.times.value = board.times.map((minute) => (
      minute >= 1440 ? `${24 + Math.floor((minute - 1440) / 60)}:${formatTime(minute).slice(3)}`
        : formatTime(minute)
    )).join(' ');
  }
  dialog.showModal();
}

function save(newBoards, newSelection) {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ boards: newBoards, selected: newSelection }));
  } catch {
    return false;
  }
  return true;
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const fields = new FormData(form);
  const board = Object.fromEntries(
    ['station', 'line', 'direction'].map((field) => [field, fields.get(field).trim()]),
  );
  const entries = fields.get('times').trim().split(/[\s,、，]+/).filter(Boolean);
  const validTime = /^(?:[01]?\d|2\d):[0-5]\d$/;
  if (!board.station || !board.line || !board.direction || !entries.length
      || entries.some((entry) => !validTime.test(entry))) {
    get('error').textContent = '駅・路線・方面と、0:00〜29:59 の発車時刻を入力してください。';
    return;
  }
  board.times = [...new Set(entries.map((entry) => {
    const [hour, minute] = entry.split(':').map(Number);
    return hour * 60 + minute;
  }))].sort((a, b) => a - b);
  const updated = [...boards];
  const index = editing < 0 ? updated.length : editing;
  updated[index] = board;
  if (!save(updated, index)) {
    get('error').textContent = 'このブラウザに保存できませんでした。';
    return;
  }
  boards = updated;
  selected = index;
  dialog.close();
  showBoard();
});

get('add').onclick = () => openForm(-1);
get('edit').onclick = () => openForm(selected);
get('cancel').onclick = () => dialog.close();
get('boards').onchange = (event) => {
  selected = Number(event.target.value);
  save(boards, selected);
  showBoard();
};
get('follow').onclick = () => {
  following = true;
  scrollToNext();
};
for (const event of ['wheel', 'touchmove', 'keydown', 'pointerdown']) {
  timeline.addEventListener(event, () => { following = false; }, { passive: true });
}
document.addEventListener('visibilitychange', tick);
window.addEventListener('pageshow', tick);
showBoard();
setInterval(tick, 1000);
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(console.error);
}
