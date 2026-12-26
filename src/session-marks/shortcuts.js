/** Editable global shortcuts for marking the active session, its attention list and marked-session navigation. */
import { registerPluginShortcut } from '../shortcuts.js';
import { LABEL_PREFIX } from '../constants.js';
import {
  SM_ATTENTION_ID,
  SM_BAR_MODE_ID,
  SM_NEXT_PINNED_ID,
  SM_PREV_PINNED_ID,
  SM_REGIONS,
  SM_TOGGLE_ID,
} from './constants.js';

/** Desktop Ctrl+Alt+S (mark/unmark); the Web runtime needs a primary-modifier chord. */
function toggleBinding() {
  const desktop = { code: 'KeyS', modifiers: ['control', 'alt'] };
  const web = { code: 'KeyS', modifiers: ['primary', 'alt'] };
  return {
    'desktop:windows': { ...desktop, modifiers: desktop.modifiers.slice() },
    'desktop:macos': { ...desktop, modifiers: desktop.modifiers.slice() },
    'web:windows': { ...web, modifiers: web.modifiers.slice() },
    'web:macos': { ...web, modifiers: web.modifiers.slice() },
  };
}

/** Alt+` (the ~ key, no Shift); Web needs a primary-modifier chord. */
function attentionBinding() {
  const desktop = { code: 'Backquote', modifiers: ['alt'] };
  const web = { code: 'Backquote', modifiers: ['primary', 'alt'] };
  return {
    'desktop:windows': { ...desktop, modifiers: desktop.modifiers.slice() },
    'desktop:macos': { ...desktop, modifiers: desktop.modifiers.slice() },
    'web:windows': { ...web, modifiers: web.modifiers.slice() },
    'web:macos': { ...web, modifiers: web.modifiers.slice() },
  };
}

/** Ctrl+Alt+B on desktop switches the bottom bar between its two modes. */
function barModeBinding() {
  const desktop = { code: 'KeyB', modifiers: ['control', 'alt'] };
  const web = { code: 'KeyB', modifiers: ['primary', 'alt'] };
  return {
    'desktop:windows': { ...desktop, modifiers: desktop.modifiers.slice() },
    'desktop:macos': { ...desktop, modifiers: desktop.modifiers.slice() },
    'web:windows': { ...web, modifiers: web.modifiers.slice() },
    'web:macos': { ...web, modifiers: web.modifiers.slice() },
  };
}

/** Desktop Alt+Shift+← / → step through marked conversations in the dock's order. */
function pinnedStepBinding(code) {
  const desktop = { code, modifiers: ['alt', 'shift'] };
  return {
    'desktop:windows': { ...desktop, modifiers: desktop.modifiers.slice() },
    'desktop:macos': { ...desktop, modifiers: desktop.modifiers.slice() },
  };
}

function registerSessionMarkShortcuts(shortcuts, controller, t, preferences, historyPanel, barMode) {
  if (!shortcuts || typeof shortcuts.register !== 'function') return () => {};
  const disposers = [];

  const add = (id, labelKey, aliases, run, defaults = {}) => {
    try {
      disposers.push(registerPluginShortcut(shortcuts, {
        id,
        label: () => `${LABEL_PREFIX}${t(labelKey)}`,
        aliases,
        defaults,
        regions: SM_REGIONS,
        modals: id === SM_ATTENTION_ID ? [SM_ATTENTION_ID] : [],
        resolve: (context) => {
          if (preferences?.isRecording?.() || context?.region === 'terminal') return { status: 'pass' };
          if (context?.modal && !(id === SM_ATTENTION_ID && context.modal === SM_ATTENTION_ID)) return { status: 'pass' };
          return { status: 'handled', run };
        },
      }));
    } catch (error) {
      console.warn(`[nav-history] session-mark shortcut ${id} registration failed:`, error);
    }
  };

  add(SM_TOGGLE_ID, 'shortcut.toggle', [
    'mark session', 'unmark session', 'session mark', '会话标记', '标记会话', '取消标记',
  ], () => {
    const sessionId = controller.currentSessionId();
    if (sessionId === null) {
      controller.notify(t('toast.noCurrent'));
      return;
    }
    controller.toggle(sessionId);
  }, toggleBinding());

  add(SM_ATTENTION_ID, 'shortcut.attention', [
    'attention', 'history', 'browse history', '浏览历史', '历史记录', '关注', '~',
  ], () => {
    if (historyPanel && typeof historyPanel.toggle === 'function') historyPanel.toggle();
    else controller.toggleMarkPicker();
  }, attentionBinding());

  add(SM_BAR_MODE_ID, 'shortcut.barMode', [
    'bottom bar mode', 'toggle bottom bar', 'pinned conversations', 'browse history bar',
    '切换底栏', '底栏模式', '标记会话栏', '浏览历史栏',
  ], () => {
    if (barMode && typeof barMode.toggle === 'function') barMode.toggle();
  }, barModeBinding());

  add(SM_PREV_PINNED_ID, 'shortcut.prevPinned', [
    'previous marked conversation', 'previous marked session', 'previous pinned conversation',
    'previous marked', '上一个标记会话', '上一个标记对话', '上一个标记', '切换上一个标记会话',
  ], () => controller.cycle(-1), pinnedStepBinding('ArrowLeft'));

  add(SM_NEXT_PINNED_ID, 'shortcut.nextPinned', [
    'next marked conversation', 'next marked session', 'next pinned conversation',
    'next marked', '下一个标记会话', '下一个标记对话', '下一个标记', '切换下一个标记会话',
  ], () => controller.cycle(1), pinnedStepBinding('ArrowRight'));

  return () => {
    for (const dispose of disposers.splice(0)) {
      try {
        dispose();
      } catch (error) {
        // ignore
      }
    }
  };
}

export { registerSessionMarkShortcuts };
