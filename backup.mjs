import { expireOverride } from './schedule.mjs?v=15';
import { emptySettings, validateSettings } from './settings.mjs?v=15';

export function parseBackup(text, now = Date.now()) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('JSONファイルを読み込めませんでした。');
  }
  return expireOverride(validateSettings(data), now);
}

const dateStamp = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function setupBackup({ state, replace }) {
  const byId = (id) => document.getElementById(id);
  const dialog = byId('backup-dialog');
  const input = byId('backup-file');
  const exportButton = byId('export-backup');
  const resetButton = byId('reset-settings');
  const report = (message) => { byId('backup-status').textContent = message; };

  function open() {
    exportButton.disabled = !state();
    resetButton.hidden = Boolean(state());
    report('');
    dialog.showModal();
  }
  byId('open-backup').onclick = byId('recover').onclick = open;
  exportButton.onclick = () => {
    const stamp = dateStamp.format(new Date()).replaceAll('-', '');
    const data = new Blob([JSON.stringify(state(), null, 2) + '\n'], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(data);
    const link = document.createElement('a');
    link.href = url;
    link.download = `train_timemanager_backup_${stamp}.json`;
    dialog.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  };
  byId('import-backup').onclick = () => {
    input.value = '';
    input.click();
  };
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    let next;
    try {
      next = parseBackup(await file.text());
    } catch (error) {
      report(error.message);
      return;
    }
    if (!dialog.open) return;
    if (!window.confirm('バックアップで、この端末の時刻表と設定をすべて置き換えます。復元しますか？')) return;
    if (replace(next, report)) {
      exportButton.disabled = false;
      resetButton.hidden = true;
      report('バックアップを復元しました。');
    }
  };
  resetButton.onclick = () => {
    if (!window.confirm('現在の保存データを削除し、空の設定に戻しますか？')) return;
    if (replace(emptySettings(), report)) {
      exportButton.disabled = false;
      resetButton.hidden = true;
      report('設定を初期化しました。');
    }
  };
}
