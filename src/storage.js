import {
  DEFAULT_BAR_FONT_SIZE,
  DEFAULT_BAR_HEIGHT,
  DEFAULT_ENTRY_WIDTH,
  DEFAULT_VISIBLE,
  SETTINGS_KEY,
  STORE_KEY,
} from './constants.js';
import { clampBarFontSize, clampBarHeight, clampEntryWidth, clampVisible } from './utils.js';

function defaultSettings() {
  return {
    maxVisible: DEFAULT_VISIBLE,
    entryWidth: DEFAULT_ENTRY_WIDTH,
    barHeight: DEFAULT_BAR_HEIGHT,
    barFontSize: DEFAULT_BAR_FONT_SIZE,
  };
}

export function loadHistory() {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(STORE_KEY);
    if (raw === null) return null;
    return JSON.parse(raw);
  } catch (error) {
    return null;
  }
}

export function saveHistory(entries, index) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STORE_KEY, JSON.stringify({ entries, index }));
  } catch (error) {
    // storage quota / privacy mode: history stays in memory only
  }
}

/** Persisted, range-checked preferences. */
export function loadSettings() {
  try {
    if (typeof localStorage === 'undefined') {
      return defaultSettings();
    }
    const raw = localStorage.getItem(SETTINGS_KEY);
    const parsed = raw === null ? null : JSON.parse(raw);
    return {
      maxVisible: parsed === null ? DEFAULT_VISIBLE : clampVisible(parsed.maxVisible),
      entryWidth: parsed === null ? DEFAULT_ENTRY_WIDTH : clampEntryWidth(parsed.entryWidth),
      barHeight: parsed === null ? DEFAULT_BAR_HEIGHT : clampBarHeight(parsed.barHeight),
      barFontSize: parsed === null ? DEFAULT_BAR_FONT_SIZE : clampBarFontSize(parsed.barFontSize),
    };
  } catch (error) {
    return defaultSettings();
  }
}

export function saveSettings(settings) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({
        maxVisible: clampVisible(settings && settings.maxVisible),
        entryWidth: clampEntryWidth(settings && settings.entryWidth),
        barHeight: clampBarHeight(settings && settings.barHeight),
        barFontSize: clampBarFontSize(settings && settings.barFontSize),
      }),
    );
  } catch (error) {
    // storage quota / privacy mode: settings stay in memory only
  }
}
