import assert from 'node:assert/strict';
import test from 'node:test';
import { parseBackup } from '../backup.mjs';
import { emptySettings } from '../settings.mjs';

test('バックアップが日本語を保持し、期限切れのダイヤ指定を解除する', () => {
  const settings = emptySettings();
  settings.stations.push({ id: 'station', name: '東京駅', lines: [] });
  settings.diagramOverride = { mode: 'holiday', serviceDate: '2026-12-12' };
  const serialized = JSON.stringify(settings);
  assert.deepEqual(parseBackup(serialized, Date.parse('2026-12-13T02:59:59+09:00')), settings);
  assert.deepEqual(parseBackup(serialized, Date.parse('2026-12-13T03:00:00+09:00')), {
    ...settings, diagramOverride: emptySettings().diagramOverride,
  });
});

test('不正JSON、非対応のバージョン、存在しない方面への参照を拒否する', () => {
  assert.throws(() => parseBackup('{'), /JSON/);
  assert.throws(() => parseBackup(JSON.stringify({ ...emptySettings(), schemaVersion: 2 })), /対応/);
  assert.throws(() => parseBackup(JSON.stringify({ ...emptySettings(), selectedDirectionIds: ['missing'] })), /表示方面/);
});
