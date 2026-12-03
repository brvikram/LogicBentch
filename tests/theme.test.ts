import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getSchematicPalette,
  parseThemeMode,
  resolveThemeMode,
  THEME_META_COLORS,
} from '../src/theme/theme';

test('parseThemeMode accepts light, dark, and system and falls back to system for invalid inputs', () => {
  assert.equal(parseThemeMode('light'), 'light');
  assert.equal(parseThemeMode('dark'), 'dark');
  assert.equal(parseThemeMode('system'), 'system');
  assert.equal(parseThemeMode(null), 'system');
  assert.equal(parseThemeMode(undefined), 'system');
  assert.equal(parseThemeMode('sepia'), 'system');
  assert.equal(parseThemeMode(''), 'system');
});

test('resolveThemeMode resolves explicit modes and follows OS preference in system mode', () => {
  assert.equal(resolveThemeMode('light', true), 'light');
  assert.equal(resolveThemeMode('light', false), 'light');
  assert.equal(resolveThemeMode('dark', true), 'dark');
  assert.equal(resolveThemeMode('dark', false), 'dark');
  assert.equal(resolveThemeMode('system', true), 'dark');
  assert.equal(resolveThemeMode('system', false), 'light');
});

test('getSchematicPalette returns distinct high-contrast palettes for light and dark themes', () => {
  const dark = getSchematicPalette('dark');
  const light = getSchematicPalette('light');

  assert.notEqual(dark.canvasBg, light.canvasBg);
  assert.notEqual(dark.inkPrimary, light.inkPrimary);
  assert.notEqual(dark.sigIn, light.sigIn);
  assert.notEqual(dark.sigOut, light.sigOut);
  assert.equal(THEME_META_COLORS.dark, '#111113');
  assert.equal(THEME_META_COLORS.light, '#F4F2EE');
});
