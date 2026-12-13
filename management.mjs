import { directionsInOrder, MAX_DIRECTIONS, organizeReferences, validStartupWindow } from './settings.mjs?v=16';

const get = (id) => document.getElementById(id);
const dialog = get('settings-dialog');
const editor = get('manage-editor');
const form = editor.querySelector('form');
const chooser = get('choose-dialog');

export const directionLabel = ({ station, line, direction }) =>
  `${station.name} / ${line.name} / ${direction.name}`;

function button(label, action, ariaLabel = label) {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = label;
  element.setAttribute('aria-label', ariaLabel);
  element.onclick = action;
  return element;
}

function textNode(tag, text, className) {
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  return element;
}

function errorAt(id, message) {
  const element = get(id);
  element.hidden = !message;
  element.textContent = message;
}

export function setupManagement({ state, update, toggle, editDirection }) {
  const expanded = new Set();
  let editing;
  let original;

  function showError(message) {
    errorAt('settings-error', message);
  }

  function updateSettings(next, report = showError) {
    if (!update(organizeReferences(next), report)) return false;
    showError('');
    return true;
  }

  function listAt(settings, context) {
    if (context.type === 'セット') return settings.displaySets;
    if (!context.stationId) return settings.stations;
    const station = settings.stations.find(({ id }) => id === context.stationId);
    if (!context.lineId) return station.lines;
    return station.lines.find(({ id }) => id === context.lineId).directions;
  }

  function openEditor(context, item) {
    editing = { ...context, id: item?.id };
    form.reset();
    form.elements.name.value = item?.name ?? '';
    const sets = context.type === 'セット';
    get('manage-title').textContent = `${context.type}を${item ? '編集' : '追加'}`;
    get('set-options').hidden = !sets;
    get('startup-window').hidden = !sets;
    form.elements.startupStart.value = item?.startupWindow?.start ?? '';
    form.elements.startupEnd.value = item?.startupWindow?.end ?? '';
    form.elements.startupDays.value = item?.startupWindow?.days ?? 'both';
    get('set-checkboxes').replaceChildren();
    if (sets) {
      const initial = item?.directionIds ?? state().selectedDirectionIds;
      for (const record of directionsInOrder(state())) {
        const label = textNode('label', '', 'check');
        const checkbox = document.createElement('input');
        checkbox.name = 'directionIds';
        checkbox.type = 'checkbox';
        checkbox.value = record.direction.id;
        checkbox.checked = initial.includes(checkbox.value);
        checkbox.onchange = () => {
          if (new FormData(form).getAll('directionIds').length > MAX_DIRECTIONS) {
            checkbox.checked = false;
            errorAt('manage-error', '最大4方面まで表示できます');
          } else errorAt('manage-error', '');
        };
        label.append(checkbox, document.createTextNode(directionLabel(record)));
        get('set-checkboxes').append(label);
      }
    }
    original = JSON.stringify([...new FormData(form)]);
    errorAt('manage-error', '');
    editor.showModal();
  }

  function cancelEdit() {
    if (original !== JSON.stringify([...new FormData(form)])
        && !window.confirm('変更を破棄しますか？')) return;
    editor.close();
  }
  get('cancel-manage').onclick = cancelEdit;
  editor.addEventListener('cancel', (event) => {
    event.preventDefault();
    cancelEdit();
  });

  form.onsubmit = (event) => {
    event.preventDefault();
    const fields = new FormData(form);
    const name = fields.get('name').trim();
    const fail = (message) => errorAt('manage-error', message);
    if (!name) return fail('名前を入力してください。');
    const next = structuredClone(state());
    const list = listAt(next, editing);
    const index = list.findIndex(({ id }) => id === editing.id);
    let item = index >= 0 ? list[index] : { id: crypto.randomUUID() };
    if (editing.type === 'セット') {
      const directionIds = fields.getAll('directionIds');
      if (!directionIds.length || directionIds.length > MAX_DIRECTIONS) return fail('1〜4方面を選んでください。');
      const start = fields.get('startupStart');
      const end = fields.get('startupEnd');
      const startupWindow = start || end ? { start, end, days: fields.get('startupDays') } : null;
      if (startupWindow && !validStartupWindow(startupWindow)) {
        return fail('開始・終了の両方に異なる時刻を入力してください。');
      }
      item = { ...item, directionIds, startupWindow };
    } else {
      if (list.some((other) => other.id !== item.id && other.name.trim() === name)) {
        return fail(`同じ名前の${editing.type}が登録済みです。`);
      }
      if (index < 0) item[editing.type === '駅' ? 'lines' : 'directions'] = [];
    }
    item.name = name;
    if (index >= 0) list[index] = item;
    else list.push(item);
    if (updateSettings(next, fail)) editor.close();
  };

  function remove(context, item) {
    const before = state();
    const next = structuredClone(before);
    const items = listAt(next, context);
    items.splice(items.findIndex(({ id }) => id === item.id), 1);
    const sorted = organizeReferences(next);
    const lostDirections = directionsInOrder(before).length - directionsInOrder(sorted).length;
    const removedSets = before.displaySets.length - sorted.displaySets.length;
    const adjustedSets = sorted.displaySets.filter((set) => {
      const previous = before.displaySets.find(({ id }) => id === set.id);
      return previous.directionIds.length !== set.directionIds.length;
    }).length;
    const message = [`「${item.name}」を削除しますか？`];
    if (context.type === '駅' || context.type === '路線') {
      message.push(`配下の方面 ${lostDirections}件と時刻表も削除します。`);
    }
    if (lostDirections) {
      message.push(`表示セットへの影響：${adjustedSets}件を更新、${removedSets}件を削除します。`);
    }
    if (window.confirm(message.join('\n'))) updateSettings(sorted);
  }

  function move(context, id, offset) {
    const next = structuredClone(state());
    const list = listAt(next, context);
    const index = list.findIndex((item) => item.id === id);
    const target = index + offset;
    if (index < 0 || target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    updateSettings(next);
  }

  function controls(items, index, context, edit) {
    const item = items[index];
    const group = textNode('div', '', 'item-actions');
    const menu = get('item-menu');
    const more = button('⋯', () => {
      get('item-menu-title').textContent = item.name;
      const run = (action) => () => {
        menu.close();
        action();
      };
      const up = button('上に移動', run(() => move(context, item.id, -1)));
      const down = button('下に移動', run(() => move(context, item.id, 1)));
      up.disabled = index === 0;
      down.disabled = index === items.length - 1;
      get('item-menu-actions').replaceChildren(up, down, button('削除', run(() => remove(context, item))));
      menu.showModal();
    }, `${item.name}のその他の操作`);
    more.setAttribute('aria-haspopup', 'dialog');
    group.append(button('編集', edit, `${item.name}を編集`), more);
    return group;
  }

  function branch(item, actions, children) {
    const details = document.createElement('details');
    details.open = expanded.has(item.id);
    details.ontoggle = () => {
      if (details.open) expanded.add(item.id);
      else expanded.delete(item.id);
    };
    details.append(textNode('summary', item.name), children);
    const row = textNode('div', '', 'management-branch');
    row.append(details, actions);
    return row;
  }

  function renderSettings() {
    const { stations, displaySets } = state();
    const stationContext = { type: '駅' };
    get('hierarchy').replaceChildren(...stations.map((station, stationIndex) => {
      const lineContext = { type: '路線', stationId: station.id };
      const lines = textNode('div', '', 'nested-items');
      lines.append(...station.lines.map((line, lineIndex) => {
        const directionContext = { type: '方面', stationId: station.id, lineId: line.id };
        const directions = textNode('div', '', 'nested-items');
        directions.append(...line.directions.map((direction, index) => {
          const row = textNode('div', '', 'management-item');
          row.append(textNode('strong', direction.name),
            controls(line.directions, index, directionContext, () => editDirection({ station, line, direction })));
          return row;
        }), button('方面を追加', () => editDirection({ station, line })));
        return branch(line, controls(station.lines, lineIndex, lineContext, () => openEditor(lineContext, line)), directions);
      }), button('路線を追加', () => openEditor(lineContext)));
      return branch(station, controls(stations, stationIndex, stationContext, () => openEditor(stationContext, station)), lines);
    }));
    const setContext = { type: 'セット' };
    get('set-list').replaceChildren(...displaySets.map((set, index) => {
      const row = textNode('div', '', 'management-item');
      row.append(textNode('strong', set.name),
        controls(displaySets, index, setContext, () => openEditor(setContext, set)));
      return row;
    }));
  }

  function renderChooser() {
    const { selectedDirectionIds } = state();
    const all = directionsInOrder(state());
    get('all-directions').replaceChildren(...all.map((record) => {
      const id = record.direction.id;
      const selected = selectedDirectionIds.includes(id);
      const option = button((selected ? '✓ ' : '') + directionLabel(record), () => {
        toggle(id, (message) => errorAt('choose-error', message));
      });
      option.setAttribute('aria-pressed', String(selected));
      option.dataset.directionId = id;
      return option;
    }));
  }

  get('manage').onclick = () => {
    renderSettings();
    dialog.showModal();
  };
  get('close-settings').onclick = () => dialog.close();
  get('new-station').onclick = () => openEditor({ type: '駅' });
  get('new-set').onclick = () => openEditor({ type: 'セット' });
  get('choose').onclick = () => {
    errorAt('choose-error', '');
    renderChooser();
    chooser.showModal();
  };
  return {
    refresh() {
      if (dialog.open) renderSettings();
      if (chooser.open) {
        errorAt('choose-error', '');
        const focusedId = document.activeElement?.dataset.directionId;
        renderChooser();
        if (focusedId) {
          [...get('all-directions').children].find((child) => child.dataset.directionId === focusedId)?.focus();
        }
      }
    },
  };
}
