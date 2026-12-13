import { expireOverride } from './schedule.mjs?v=18';
import { emptySettings, validateSettings } from './settings.mjs?v=18';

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

const LAST_EXPORT_KEY = 'train_timemanager.backupLastExport';
const exportDateFormat = new Intl.DateTimeFormat('ja-JP', {
  timeZone: 'Asia/Tokyo', dateStyle: 'long', timeStyle: 'short',
});

export function setupBackup({ state, replace, storage }) {
  const byId = (id) => document.getElementById(id);
  const dialog = byId('backup-dialog');
  const input = byId('backup-file');
  const exportButton = byId('export-backup');
  const resetButton = byId('reset-settings');
  const report = (message) => { byId('backup-status').textContent = message; };

  function showLastExport(date) {
    byId('last-backup-export').textContent = Number.isFinite(date?.getTime())
      ? exportDateFormat.format(date) : '記録なし';
  }

  function open() {
    let date;
    try {
      const stored = storage.getItem(LAST_EXPORT_KEY);
      if (stored) date = new Date(stored);
    } catch {
      // Backup export can still be used when metadata is unavailable.
    }
    showLastExport(date);
    exportButton.disabled = !state();
    resetButton.hidden = Boolean(state());
    report('');
    dialog.showModal();
  }
  byId('open-backup').onclick = byId('recover').onclick = open;
  exportButton.onclick = () => {
    const now = new Date();
    const stamp = dateStamp.format(now).replaceAll('-', '');
    const data = new Blob([JSON.stringify(state(), null, 2) + '\n'], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(data);
    const link = document.createElement('a');
    link.href = url;
    link.download = `train_timemanager_backup_${stamp}.json`;
    dialog.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
    report('');
    try {
      storage.setItem(LAST_EXPORT_KEY, now.toISOString());
      showLastExport(now);
    } catch {
      report('書き出し日時を端末に記録できませんでした。');
    }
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
