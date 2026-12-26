/**
 * End-to-end check of the model-presets capability inside the nav-history
 * bundle: it must register its surfaces, expose its shortcut commands, drive
 * `directory.select`, restore remembered efforts, and add its settings block to
 * the existing plugin-detail card.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { documentStub, findAll, loadBundle, renderComponent, renderNode, resetStorage, storage } from './support.mjs';
import { createHookRuntime } from './hook-harness.mjs';

const groups = [{
  id: 'p',
  name: 'Provider',
  models: [
    { id: 'm', name: 'Model', reasoning: { efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }], defaultEffort: 'low' } },
    { id: 'm2', name: 'Model 2', reasoning: { efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }], defaultEffort: 'low' } },
  ],
}];

function readySnapshot(current) {
  return { current, groups, status: 'ready', pending: null, error: null, failures: [], routable: true };
}

function makeSnapshotStore(initial) {
  let snapshot = initial;
  const listeners = new Set();
  return {
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    push(next) {
      snapshot = next;
      for (const listener of Array.from(listeners)) listener();
    },
  };
}

/** A client context just complete enough for the whole bundle. */
function makeContext(initial) {
  const selectionState = { panelId: null, sessionId: 's1' };
  const selections = [];
  const openedSessions = [];
  const composerFocuses = [];
  const registeredSlots = [];
  const registeredShortcuts = [];
  const contextMenuContributions = [];
  const effectLabels = [];
  const store = makeSnapshotStore(initial);

  const directory = {
    store,
    load: async () => {},
    select: async (selection) => {
      selections.push(selection);
      store.push(readySnapshot(selection));
      return { ok: true, value: undefined };
    },
  };

  const services = {};
  const shortcutEdits = [];
  const shortcutRecordings = [];
  const shortcutRows = [];
  const statusListeners = new Set();
  let statuses = new Map();
  let projectionsBySession = {};
  const workspaceListeners = new Set();
  const sessionListeners = new Set();
  let archivedSessionIds = [];
  let sessionIds = ['s1', 's2', 's3', 'sub1'];
  const selectionListeners = new Set();
  const panelListeners = new Set();
  // Mirrors SessionListState.phase: 'pending' until the first Host pull lands.
  let sessionPhase = 'ready';
  let sessionById = {
    s1: { displayTitle: 'Session One', cwd: 'C:/one' },
    s2: { displayTitle: 'Session Two', cwd: 'C:/two' },
    s3: { displayTitle: 'Session Three', cwd: 'C:/three' },
    sub1: { displayTitle: 'Subagent One', cwd: 'C:/sub', origin: 'subagent' },
  };
  let workspaceSessionIds = ['s1', 's2', 's3'];
  const setStatuses = (next) => {
    statuses = next;
    for (const listener of Array.from(statusListeners)) listener();
  };
  const setProjections = (next) => {
    projectionsBySession = next && typeof next === 'object' ? next : {};
  };
  const setArchived = (next) => {
    archivedSessionIds = Array.isArray(next) ? [...next] : [];
    for (const listener of Array.from(workspaceListeners)) listener();
  };
  const setSessions = (ids) => {
    sessionIds = [...ids, 'sub1'];
    sessionById = { sub1: { displayTitle: 'Subagent One', cwd: 'C:/sub', origin: 'subagent' } };
    for (const id of ids) sessionById[id] = { displayTitle: `Session ${id}`, cwd: `C:/${id}` };
    workspaceSessionIds = [...ids];
    for (const listener of Array.from(sessionListeners)) listener();
    for (const listener of Array.from(workspaceListeners)) listener();
  };
  const setSessionTitle = (id, displayTitle) => {
    if (!sessionById[id]) return;
    sessionById = { ...sessionById, [id]: { ...sessionById[id], displayTitle } };
    for (const listener of Array.from(sessionListeners)) listener();
    for (const listener of Array.from(workspaceListeners)) listener();
  };
  /** Flip SessionListState.phase and notify, like the first Host list pull. */
  const setSessionPhase = (next) => {
    sessionPhase = next === 'pending' ? 'pending' : 'ready';
    for (const listener of Array.from(sessionListeners)) listener();
  };
  const ctx = {
    effect(callback, label) {
      effectLabels.push(label);
      const dispose = callback();
      return typeof dispose === 'function' ? dispose : () => {};
    },
    get(name) {
      return services[name];
    },
    inject(deps, callback) {
      const scope = Object.create(ctx);
      scope.effect = ctx.effect;
      for (const dep of deps) {
        if (services[dep] !== undefined) scope[dep] = services[dep];
      }
      callback(scope);
      return () => {};
    },
    locale: {
      register() {},
      bind: () => (key) => key,
    },
    slots: {
      inject(name, callback) {
        callback();
      },
      register(options, component) {
        registeredSlots.push({ options, component });
        return () => {};
      },
    },
    shortcuts: {
      register(options) {
        registeredShortcuts.push(options);
        const binding = options.defaults && options.defaults['desktop:windows'];
        shortcutRows.push({
          id: options.id,
          binding: binding || null,
          keys: binding ? ['Alt', '+', 'Shift', '+', String(binding.code).replace(/^(Digit|Key)/, '')] : [],
          issue: null,
          conflicts: [],
          modified: false,
        });
        return () => {};
      },
      catalog: {
        getSnapshot: () => shortcutRows,
        subscribe: () => () => {},
      },
      config: { getSnapshot: () => ({ revision: 'rev-1' }) },
      describeBinding: (binding) => ({ binding, keys: ['Alt', '+', 'X'], issue: null, conflicts: [] }),
      edit: async (edit, revision) => {
        shortcutEdits.push({ edit, revision });
        const row = shortcutRows.find((item) => item.id === edit.id);
        if (row) {
          row.modified = edit.type === 'set';
          row.binding = row.modified ? edit.binding : registeredShortcuts.find((item) => item.id === edit.id)?.defaults?.['desktop:windows'] || null;
          row.keys = [];
        }
        return { status: 'saved', snapshot: {} };
      },
      recording: async (active) => {
        shortcutRecordings.push(active);
      },
    },
    contextMenus: {
      register(contribution) {
        contextMenuContributions.push(contribution);
        return () => {
          const index = contextMenuContributions.indexOf(contribution);
          if (index >= 0) contextMenuContributions.splice(index, 1);
        };
      },
    },
    uiSession: {
      sessionStatus: {
        getSnapshot: () => statuses,
        subscribe: (listener) => {
          statusListeners.add(listener);
          return () => statusListeners.delete(listener);
        },
      },
    },
    layout: {
      panelInfo: {
        getSnapshot: () => ({ activePanelId: selectionState.panelId }),
        subscribe: (listener) => {
          panelListeners.add(listener);
          return () => panelListeners.delete(listener);
        },
      },
      selectPanel(panelId) {
        selectionState.panelId = panelId === undefined ? null : panelId;
        for (const listener of Array.from(panelListeners)) listener();
      },
    },
    uiWorkspace: {
      selection: {
        getSnapshot: () => ({ sessionId: selectionState.sessionId }),
        subscribe: (listener) => {
          selectionListeners.add(listener);
          return () => selectionListeners.delete(listener);
        },
      },
      openSession(id) {
        openedSessions.push(id);
        selectionState.sessionId = id;
        for (const listener of Array.from(selectionListeners)) listener();
      },
    },
    sessions: {
      subagentAddress: () => undefined,
      list: {
        getSnapshot: () => ({
          ids: sessionIds,
          byId: sessionById,
          phase: sessionPhase,
          projectionsBySession,
        }),
        subscribe: (listener) => {
          sessionListeners.add(listener);
          return () => sessionListeners.delete(listener);
        },
      },
      scope: () => ({
        get: (name) => (name === 'conversation'
          ? { input: { for: () => ({ focus: () => composerFocuses.push('focus') }) } }
          : undefined),
      }),
    },
    workspaces: {
      list: {
        getSnapshot: () => ({
          items: [{ workspaceId: 'w1', sessionIds: workspaceSessionIds }],
          pinnedSessionIds: [],
          archivedSessionIds,
        }),
        subscribe: (listener) => {
          workspaceListeners.add(listener);
          return () => workspaceListeners.delete(listener);
        },
      },
    },
  };

  services.shortcuts = ctx.shortcuts;
  services.uiWorkspace = ctx.uiWorkspace;
  services.sessions = ctx.sessions;
  services.uiSession = ctx.uiSession;
  services.workspaces = ctx.workspaces;
  services.layout = ctx.layout;
  services.modelDirectories = { directoryFor: () => directory };

  return { ctx, selections, openedSessions, selectionState, composerFocuses, registeredSlots, registeredShortcuts, contextMenuContributions, effectLabels, store, shortcutEdits, shortcutRecordings, shortcutRows, setStatuses, setProjections, setArchived, setSessions, setSessionTitle, setSessionPhase };
}

function applyBundle(initial, React) {
  const { plugin, window: bundleWindow } = loadBundle(React);
  const harness = makeContext(initial || readySnapshot({ provider: 'p', model: 'm2', reasoningEffort: 'low' }));
  plugin.apply(harness.ctx);
  harness.bundleWindow = bundleWindow;
  return harness;
}

function shortcut(harness, id) {
  const command = harness.registeredShortcuts.find((item) => item.id === id);
  assert.ok(command, `shortcut ${id} must be registered`);
  return command;
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function mountToolSettings(runtime, harness, id) {
  const config = harness.registeredSlots.find((item) => item.options.name === 'plugins.bundle.config');
  const page = runtime.mount(config.component, { initialView: { kind: 'tool', id } });
  const settings = findAll(page, (node) => node[1]?.toolId === id)[0];
  runtime.unmount();
  return runtime.mount(settings[0], settings[1]);
}

test('the bundle registers the toolset and the preset surfaces', () => {
  resetStorage();
  const harness = applyBundle();
  const names = harness.registeredSlots.map((item) => item.options.name).sort();
  assert.deepEqual(names, [
    'contextMenu.icon',
    'conversation.input.model.options',
    'plugins.bundle.config',
    'shell.bottom',
    'shell.overlay',
    'shell.overlay',
    'shell.overlay',
    'sidebar.session.row.trailing',
    'sidebar.workspaces.session.row.action',
  ]);
  assert.ok(harness.effectLabels.includes('nav-history: tracking'));
  assert.ok(harness.effectLabels.includes('nav-history: model presets binding'));
  assert.ok(harness.effectLabels.includes('nav-history: model-presets dictionaries'));
  assert.ok(harness.effectLabels.includes('nav-history: session-marks dictionaries'));
});

/** Desktop bridge validation: every segment starts with a letter. */
const HOST_COMMAND_PATTERN = /^[a-z][a-zA-Z0-9-]*(?:\.[a-zA-Z][a-zA-Z0-9-]*)+$/u;

test('every shortcut id satisfies the desktop bridge pattern', () => {
  resetStorage();
  const harness = applyBundle();
  for (const command of harness.registeredShortcuts) {
    assert.match(command.id, HOST_COMMAND_PATTERN, `${command.id} must be accepted by the host`);
  }
});
test('only occupied slots register preset shortcut commands', () => {
  resetStorage();
  const empty = applyBundle();
  const emptyIds = empty.registeredShortcuts.map((item) => item.id);
  assert.equal(
    emptyIds.filter((id) => id.startsWith('nav-history.presets.slot')).length,
    0,
    'an empty preset list must not show any slot shortcut',
  );
  assert.ok(emptyIds.includes('nav-history.presets.effort.up'));
  assert.ok(emptyIds.includes('nav-history.presets.effort.down'));
  assert.ok(emptyIds.includes('nav-history.presets.model-menu'), 'the menu opener does not depend on saved slots');

  resetStorage();
  storage.set('dsh.model-presets.v1', JSON.stringify({
    version: 1,
    slots: {
      1: { provider: 'p', model: 'm', effort: 'high' },
      2: { provider: 'p', model: 'm2', effort: 'low' },
    },
    memory: {},
    rememberEffort: true,
    showToast: true,
  }));
  const harness = applyBundle();
  const ids = harness.registeredShortcuts.map((item) => item.id);
  assert.ok(ids.includes('nav-history.presets.slot1'));
  assert.ok(ids.includes('nav-history.presets.slot2'));
  assert.equal(ids.includes('nav-history.presets.slot3'), false, 'only existing slots register commands');
  assert.equal(ids.includes('nav-history.presets.slot9'), false);
});

test('new slots start unbound while effort and menu keep their defaults', () => {
  resetStorage();
  storage.set('dsh.model-presets.v1', JSON.stringify({
    version: 1,
    slots: {
      1: { provider: 'p', model: 'm', effort: 'high' },
      2: { provider: 'p', model: 'm2', effort: 'low' },
    },
    memory: {},
    rememberEffort: true,
    showToast: true,
  }));
  const harness = applyBundle();
  const first = shortcut(harness, 'nav-history.presets.slot1');
  const second = shortcut(harness, 'nav-history.presets.slot2');
  const up = shortcut(harness, 'nav-history.presets.effort.up');
  const down = shortcut(harness, 'nav-history.presets.effort.down');
  const menu = shortcut(harness, 'nav-history.presets.model-menu');
  assert.equal(new Set(harness.registeredShortcuts.map((item) => item.id)).size, harness.registeredShortcuts.length, 'command ids stay unique');

  assert.match(first.label(), /^Nav History: /);
  assert.match(second.label(), /^Nav History: /);
  assert.match(up.label(), /^Nav History: /);
  assert.match(menu.label(), /^Nav History: /);
  /* Slots are picked from the Alt+M menu (or its digits) and carry no global
     chord until the user records one. */
  assert.deepEqual(first.defaults, {});
  assert.deepEqual(second.defaults, {});
  /* The effort keys follow the catalog's list direction: the effort menu runs
     low → high top to bottom, so Down raises and Up lowers. */
  assert.deepEqual(up.defaults['desktop:windows'], { code: 'ArrowDown', modifiers: ['alt', 'shift'] });
  assert.deepEqual(down.defaults['desktop:windows'], { code: 'ArrowUp', modifiers: ['alt', 'shift'] });
  assert.deepEqual(menu.defaults['desktop:windows'], { code: 'KeyM', modifiers: ['alt'] });
  assert.deepEqual(menu.defaults['web:windows'], { code: 'KeyM', modifiers: ['primary', 'shift'] });
  assert.equal(up.defaults['web:windows'], undefined, 'effort keeps its desktop-only default');
  for (const command of [up, down, menu]) {
    assert.ok(command.defaults['desktop:macos']);
  }
});

test('a preset shortcut switches the session model and effort', async () => {
  resetStorage();
  storage.set('dsh.model-presets.v1', JSON.stringify({
    version: 1,
    slots: { 1: { provider: 'p', model: 'm', effort: 'high', label: 'Fast' } },
    memory: {},
    rememberEffort: true,
    showToast: true,
  }));
  const harness = applyBundle();
  const command = shortcut(harness, 'nav-history.presets.slot1');
  assert.equal(command.resolve({ region: 'editable' }).status, 'handled');
  command.resolve({ region: 'page' }).run();
  await tick();
  assert.deepEqual(JSON.parse(JSON.stringify(harness.selections[0])), {
    provider: 'p',
    model: 'm',
    reasoningEffort: 'high',
  });
});

test('effort shortcuts walk the declared levels and stop at the edge', async () => {
  resetStorage();
  const harness = applyBundle();
  shortcut(harness, 'nav-history.presets.effort.up').resolve({ region: 'editable' }).run();
  await tick();
  assert.deepEqual(JSON.parse(JSON.stringify(harness.selections[0])), {
    provider: 'p',
    model: 'm2',
    reasoningEffort: 'high',
  });
  shortcut(harness, 'nav-history.presets.effort.up').resolve({ region: 'editable' }).run();
  await tick();
  assert.equal(harness.selections.length, 1, 'already at the highest level');
});

test('a remembered effort is restored after a model switch', async () => {
  resetStorage();
  storage.set('dsh.model-presets.v1', JSON.stringify({
    version: 1,
    slots: {},
    memory: { 'p/m2': 'high' },
    rememberEffort: true,
    showToast: true,
  }));
  const harness = applyBundle(readySnapshot({ provider: 'p', model: 'm', reasoningEffort: 'low' }));
  assert.deepEqual(harness.selections, [], 'binding alone must not select');
  harness.store.push(readySnapshot({ provider: 'p', model: 'm2' }));
  await tick();
  assert.deepEqual(JSON.parse(JSON.stringify(harness.selections[0])), {
    provider: 'p',
    model: 'm2',
    reasoningEffort: 'high',
  });
});

test('the plugin-detail card carries the preset settings block', () => {
  resetStorage();
  storage.set('dsh.model-presets.v1', JSON.stringify({
    version: 1,
    slots: { 1: { provider: 'p', model: 'm', effort: 'high', label: 'Fast' } },
    memory: {},
    rememberEffort: true,
    showToast: true,
  }));
  const harness = applyBundle();
  const config = harness.registeredSlots.find((item) => item.options.name === 'plugins.bundle.config');
  // The toolset card opens the preset tool's page; the settings live inside it.
  const detail = config.component({ view: 'page', initialView: { kind: 'tool', id: 'model-presets' } });
  const settingsNode = findAll(
    detail,
    (node) => typeof node[0] === 'function' && node[1] && node[1].toolId === 'model-presets',
  )[0];
  assert.ok(settingsNode, 'the preset tool page carries its settings');
  const block = renderNode(settingsNode);
  assert.equal(block[0], 'div');
  assert.equal(block[1].className, 'dnt-settings');
  assert.equal(block[1]['data-dsh-nav-history'], 'model-presets-settings');
  const list = findAll(block, (child) => child[1] && child[1].className === 'dmp-cfg-list')[0];
  assert.ok(list, 'a saved preset renders a list row');
});

test('add a preset from the settings picker using the keyboard', () => {
  resetStorage();
  const runtime = createHookRuntime();
  const harness = applyBundle(readySnapshot({ provider: 'p', model: 'm' }), runtime.React);
  mountToolSettings(runtime, harness, 'model-presets');
  const button = (text) => findAll(runtime.tree, (node) => node[0] === 'button' && node[2] === text)[0];
  const search = () => findAll(runtime.tree, (node) => node[1]?.role === 'combobox')[0];
  const option = (name) => findAll(runtime.tree, (node) => node[1]?.role === 'option' && node[2] === name)[0];
  const modelButton = () => findAll(runtime.tree, (node) => node[1]?.['aria-haspopup'] === 'listbox')[0];
  try {
    button('config.addSlot')[1].onClick();
    modelButton()[1].onClick();
    const picker = findAll(runtime.tree, (node) => node[1]?.className === 'dmp-picker')[0];
    let consumed = false;
    picker[1].onKeyDown({ key: 'Escape', preventDefault() { consumed = true; } });
    assert.ok(consumed && modelButton()[1].autoFocus, 'Escape closes the picker and returns focus inside the form');
    modelButton()[1].onClick();
    const list = findAll(runtime.tree, (node) => node[1]?.role === 'listbox')[0];
    assert.ok(list[1].id);
    assert.equal(search()[1]['aria-controls'], list[1].id);
    assert.equal(search()[1]['aria-activedescendant'], option('Model')[1].id);
    search()[1].onKeyDown({ key: 'ArrowDown', preventDefault() {} });
    assert.equal(search()[1]['aria-activedescendant'], option('Model 2')[1].id);
    search()[1].onKeyDown({ key: 'Enter', preventDefault() {} });
    assert.equal(search(), undefined);
    const effort = findAll(runtime.tree, (node) => node[0] === 'select')[0];
    effort[1].onChange({ currentTarget: { value: 'high' } });
    button('config.addConfirm')[1].onClick();
    const saved = JSON.parse(storage.get('dsh.model-presets.v1')).slots['1'];
    assert.equal(saved.provider, 'p');
    assert.equal(saved.model, 'm2');
    assert.equal(saved.effort, 'high');
  } finally {
    runtime.unmount();
  }
});

test('a message shortcut can be recorded, cleared and restored on the basic settings page', async () => {
  resetStorage();
  const runtime = createHookRuntime();
  const harness = applyBundle(undefined, runtime.React);
  mountToolSettings(runtime, harness, 'basic');
  const control = () => findAll(runtime.tree, (node) => node[1]?.['data-shortcut-id'] === 'nav-history.history.prev-message')[0];
  const action = (name) => findAll(control(), (node) => node[1]?.['data-shortcut-action'] === name)[0];
  const gesture = () => ({ code: 'PageDown', key: 'PageDown', ctrlKey: true, shiftKey: true, preventDefault() {}, stopPropagation() {} });
  try {
    assert.equal(action('record')[2], 'Ctrl+PgUp');
    action('record')[1].onClick();
    await tick();
    documentStub.dispatch('keydown', gesture());
    documentStub.dispatch('keyup', gesture());
    await tick();
    assert.equal(action('record')[2], 'Ctrl+Shift+PgDn');
    assert.deepEqual(harness.shortcutRecordings, [true, false]);
    action('clear')[1].onClick();
    await tick();
    assert.deepEqual(harness.shortcutEdits.at(-1).edit, { type: 'set', id: 'nav-history.history.prev-message', binding: null });
    assert.equal(action('record')[2], 'keys.unbound');
    action('reset')[1].onClick();
    await tick();
    assert.equal(action('record')[2], 'Ctrl+PgUp');
  } finally {
    runtime.unmount();
  }
});

test('record Back and Forward directly on the tool page and show the new keys on the history bar', async () => {
  resetStorage();
  storage.set(BAR_MODE_STORAGE_KEY, 'history');
  const runtime = createHookRuntime();
  const harness = applyBundle(undefined, runtime.React);
  mountToolSettings(runtime, harness, 'nav-history');
  assert.equal(
    findAll(runtime.tree, (node) => node[1]?.['data-shortcut-id'] === 'nav-history.history.prev-message').length,
    0,
    'message shortcuts moved to the basic tool page',
  );
  const commands = [['back', 'KeyJ'], ['forward', 'KeyK']];
  try {
    for (const [action, code] of commands) {
      const id = `nav-history.history.${action}`;
      const group = findAll(runtime.tree, (node) => node[1]?.['data-shortcut-id'] === id)[0];
      findAll(group, (node) => node[1]?.['data-shortcut-action'] === 'record')[0][1].onClick();
      await tick();
      assert.equal(shortcut(harness, 'nav-history.marks.toggle').resolve({ region: 'page' }).status, 'pass');
      const event = { key: code.slice(-1), code, ctrlKey: true, altKey: true, preventDefault() {}, stopPropagation() {} };
      documentStub.dispatch('keydown', event);
      documentStub.dispatch('keyup', event);
      await tick();
      assert.deepEqual(harness.shortcutEdits.at(-1).edit, { type: 'set', id, binding: { code, modifiers: ['control', 'alt'] } });
    }
    runtime.unmount();
    const bar = harness.registeredSlots.find((item) => item.options.name === 'shell.bottom');
    runtime.mount(bar.component, {});
    for (const [action, code] of commands) {
      const button = findAll(runtime.tree, (node) => node[1]?.['aria-label'] === action)[0];
      assert.equal(button[1].title, `${action} (Ctrl+Alt+${code.slice(-1)})`);
      assert.equal(button[1]['data-dock-action'], action, 'history mode keeps the history arrows');
    }
  } finally {
    runtime.unmount();
  }
});

test('disabled tools explain why shortcut editing is unavailable', () => {
  resetStorage();
  const toolIds = ['model-presets', 'session-marks'];
  storage.set('dsh.nav-history.tools.v1', JSON.stringify(Object.fromEntries(toolIds.map((id) => [id, false]))));
  storage.set('dsh.model-presets.v1', JSON.stringify({ version: 1, slots: { 1: { provider: 'p', model: 'm' } } }));
  const harness = applyBundle();
  const config = harness.registeredSlots.find((item) => item.options.name === 'plugins.bundle.config');
  for (const id of toolIds) {
    const page = config.component({ initialView: { kind: 'tool', id } });
    const settings = renderNode(findAll(page, (node) => node[1]?.toolId === id)[0]);
    const recordButtons = findAll(settings, (node) => node[1]?.className === 'dnt-key');
    assert.ok(recordButtons.length > 0);
    assert.ok(recordButtons.every((button) => button[1].disabled === true));
    assert.ok(findAll(settings, (node) => node[2] === 'tools.disabledShortcuts').length > 0);
  }
});

test('a disabled preset tool keeps remembering but never restores', async () => {
  resetStorage();
  storage.set('dsh.nav-history.tools.v1', JSON.stringify({ 'nav-history': true, 'model-presets': false }));
  storage.set('dsh.model-presets.v1', JSON.stringify({
    version: 1,
    slots: {},
    memory: { 'p/m2': 'high' },
    rememberEffort: true,
    showToast: true,
  }));
  const harness = applyBundle(readySnapshot({ provider: 'p', model: 'm', reasoningEffort: 'low' }));
  assert.deepEqual(harness.selections, [], 'binding alone must not select');

  // An explicit effort change on the current route is still recorded, so a
  // re-enabled tool restores the latest choice rather than a staler one.
  harness.store.push(readySnapshot({ provider: 'p', model: 'm', reasoningEffort: 'high' }));
  await tick();
  assert.equal(JSON.parse(storage.get('dsh.model-presets.v1')).memory['p/m'], 'high');

  // Switching to a model whose memory asks for "high" must not touch the
  // selection while the tool is off.
  harness.store.push(readySnapshot({ provider: 'p', model: 'm2' }));
  await tick();
  assert.deepEqual(harness.selections, [], 'a disabled tool must not restore an effort');

  // The host republishes the model's resolved default when it re-syncs inputs.
  // That resolution is not an explicit choice: it must not overwrite memory.
  harness.store.push(readySnapshot({ provider: 'p', model: 'm2', reasoningEffort: 'low' }));
  await tick();
  assert.equal(JSON.parse(storage.get('dsh.model-presets.v1')).memory['p/m2'], 'high');
  assert.deepEqual(harness.selections, [], 'the resolution does not select either');
});

test('the composer model menu renders the preset section', () => {
  resetStorage();
  storage.set('dsh.model-presets.v1', JSON.stringify({
    version: 1,
    slots: { 1: { provider: 'p', model: 'm', effort: 'high', label: 'Fast' } },
    memory: {},
    rememberEffort: true,
    showToast: true,
  }));
  const harness = applyBundle();
  const menu = harness.registeredSlots.find((item) => item.options.name === 'conversation.input.model.options');
  assert.equal(menu.options.locale, 'model-presets');
  const tree = renderComponent(menu.component, { t: (key) => key, sessionId: 's1', dismiss() {}, locked: false });
  assert.equal(tree[0], 'div');
  assert.equal(tree[1].className, 'dmp-section');
  const heading = findAll(tree, (node) => node[1]?.className === 'dmp-head')[0];
  assert.match(heading.slice(2).join(''), /presets\.numberHint/);
  let children = tree.slice(2);
  if (children.length === 1 && Array.isArray(children[0])) children = children[0];
  const row = children.find((child) => Array.isArray(child) && child[1] && String(child[1].className || '').includes('dmp-row'));
  assert.ok(row, 'a preset row renders inside the menu section');
  assert.equal(row[1].role, 'menuitemradio', 'the native menu keyboard traversal must reach preset rows');
  assert.equal(row[1]['aria-checked'], 'false');
  const badge = (row[2] || []).find((child) => Array.isArray(child) && child[1] && child[1].className === 'dmp-badge');
  assert.ok(badge, 'the row shows its slot badge');
  const saveRow = children.find((child) => Array.isArray(child) && child[1] && child[1].role === 'menuitem');
  assert.ok(saveRow, 'the save row is a menu item too');
});

test('the model-menu shortcut activates the native composer trigger', () => {
  resetStorage();
  const clicks = [];
  const focused = [];
  let opened = false;
  const trigger = {
    click: () => { clicks.push('click'); opened = true; },
    getClientRects: () => [{ width: 80, height: 20 }],
  };
  const anchor = { querySelectorAll: () => [trigger] };
  const activeRow = { focus: () => { focused.push('active'); } };
  const section = {
    closest: () => ({}),
    querySelector: (selector) => (selector === '[data-preset-slot][aria-checked="true"]' ? activeRow : null),
    querySelectorAll: () => [activeRow],
  };
  const originalQuerySelectorAll = globalThis.document.querySelectorAll;
  const originalQuerySelector = globalThis.document.querySelector;
  globalThis.document.querySelectorAll = (selector) => (
    selector === '[data-slot="conversation.input.model"]' ? [anchor] : []
  );
  globalThis.document.querySelector = (selector) => (
    selector === '[data-dsh-nav-history="model-presets-menu"]' && opened ? section : null
  );
  try {
    const harness = applyBundle();
    const command = shortcut(harness, 'nav-history.presets.model-menu');
    command.resolve({ region: 'editable' }).run();
    assert.deepEqual(clicks, ['click'], 'the shortcut opens the menu through its real trigger');
    assert.deepEqual(focused, ['active'], 'the keyboard starts on the active preset row');
  } finally {
    if (originalQuerySelectorAll === undefined) delete globalThis.document.querySelectorAll;
    else globalThis.document.querySelectorAll = originalQuerySelectorAll;
    if (originalQuerySelector === undefined) delete globalThis.document.querySelector;
    else globalThis.document.querySelector = originalQuerySelector;
  }
});

test('bare digits pick open preset rows even with a previously saved menu override', () => {
  resetStorage();
  storage.set('dsh.nav-history.shortcuts.v1.desktop:windows.nav-history.presets.menu-slot2', JSON.stringify({ code: 'KeyP', modifiers: [] }));
  storage.set('dsh.model-presets.v1', JSON.stringify({ version: 1, slots: {
    1: { provider: 'p', model: 'm' }, 2: { provider: 'p', model: 'm2' },
  } }));
  applyBundle();
  const clicks = [];
  const row = { click: () => { clicks.push('row'); } };
  const section = {
    closest: () => ({}),
    querySelector: (selector) => (selector === '[data-preset-slot="2"]' ? row : null),
  };
  const originalQuerySelector = globalThis.document.querySelector;
  globalThis.document.querySelector = (selector) => (
    selector === '[data-dsh-nav-history="model-presets-menu"]' ? section : null
  );
  const event = {
    code: 'Digit2',
    defaultPrevented: false,
    isComposing: false,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() {},
  };
  try {
    const oldKey = { ...event, code: 'KeyP' };
    documentStub.dispatch('keydown', oldKey);
    assert.equal(oldKey.defaultPrevented, false);
    documentStub.dispatch('keydown', event);
  } finally {
    if (originalQuerySelector === undefined) delete globalThis.document.querySelector;
    else globalThis.document.querySelector = originalQuerySelector;
  }
  assert.deepEqual(clicks, ['row'], 'the digit clicks the matching preset row');
  assert.equal(event.defaultPrevented, true, 'the menu does not also handle the digit');
});

test('closing the menu with Escape returns focus to the composer', async () => {
  resetStorage();
  const harness = applyBundle();
  const section = { closest: () => ({}) };
  const originalQuerySelector = globalThis.document.querySelector;
  globalThis.document.querySelector = (selector) => (
    selector === '[data-dsh-nav-history="model-presets-menu"]' ? section : null
  );
  const event = {
    key: 'Escape',
    code: 'Escape',
    defaultPrevented: false,
    isComposing: false,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() {},
  };
  try {
    documentStub.dispatch('keydown', event);
  } finally {
    if (originalQuerySelector === undefined) delete globalThis.document.querySelector;
    else globalThis.document.querySelector = originalQuerySelector;
  }
  await tick();
  assert.deepEqual(harness.composerFocuses, ['focus'], 'Escape returns the keyboard to the draft');
});

test('pressing the model-menu shortcut again closes and returns focus', async () => {
  resetStorage();
  const harness = applyBundle();
  const trigger = { click: () => {}, getClientRects: () => [{ width: 80, height: 20 }] };
  const section = { closest: () => ({}) };
  const originalQuerySelectorAll = globalThis.document.querySelectorAll;
  const originalQuerySelector = globalThis.document.querySelector;
  globalThis.document.querySelectorAll = (selector) => (
    selector === '[data-slot="conversation.input.model"]' ? [{ querySelectorAll: () => [trigger] }] : []
  );
  globalThis.document.querySelector = (selector) => (
    selector === '[data-dsh-nav-history="model-presets-menu"]' ? section : null
  );
  try {
    const command = shortcut(harness, 'nav-history.presets.model-menu');
    command.resolve({ region: 'editable' }).run();
  } finally {
    if (originalQuerySelectorAll === undefined) delete globalThis.document.querySelectorAll;
    else globalThis.document.querySelectorAll = originalQuerySelectorAll;
    if (originalQuerySelector === undefined) delete globalThis.document.querySelector;
    else globalThis.document.querySelector = originalQuerySelector;
  }
  await tick();
  assert.deepEqual(harness.composerFocuses, ['focus'], 'the toggle close returns the keyboard to the draft');
});

test('the saved-as status row omits a duplicate leading slot badge', () => {
  resetStorage();
  storage.set('dsh.model-presets.v1', JSON.stringify({
    version: 1,
    slots: { 1: { provider: 'p', model: 'm2', effort: 'low' } },
    memory: {},
    rememberEffort: true,
    showToast: true,
  }));
  const harness = applyBundle();
  const menu = harness.registeredSlots.find((item) => item.options.name === 'conversation.input.model.options');
  const tree = renderComponent(menu.component, {
    t: (key) => (key === 'presets.savedAs' ? 'Saved as {slot}' : key),
    sessionId: 's1',
    dismiss() {},
    locked: false,
  });
  const savedRow = findAll(tree, (node) => node[1] && String(node[1].className || '').includes('dmp-row-static'))[0];
  assert.ok(savedRow, 'the menu shows the saved status row when current settings match a slot');
  const badges = findAll(savedRow, (node) => node[1] && node[1].className === 'dmp-badge');
  assert.equal(badges.length, 0, 'the status row does not repeat the slot badge in front');
  const textNode = findAll(savedRow, (node) => node[1] && node[1].className === 'dmp-name')[0];
  assert.equal(textNode[2], 'Saved as ①');
});

test('picking a preset row returns focus to the composer', async () => {
  resetStorage();
  storage.set('dsh.model-presets.v1', JSON.stringify({
    version: 1,
    slots: { 1: { provider: 'p', model: 'm', effort: 'high' } },
    memory: {},
    rememberEffort: true,
    showToast: true,
  }));
  const harness = applyBundle();
  const menu = harness.registeredSlots.find((item) => item.options.name === 'conversation.input.model.options');
  const tree = renderComponent(menu.component, { t: (key) => key, sessionId: 's1', dismiss() {}, locked: false });
  const row = findAll(tree, (node) => node[1] && node[1]['data-preset-slot'] === '1')[0];
  assert.ok(row, 'the preset row is rendered');
  row[1].onClick();
  await tick();
  assert.deepEqual(harness.composerFocuses, ['focus'], 'the keyboard goes back to the composer');
  const overlay = harness.registeredSlots.find((item) => item.options.name === 'shell.overlay');
  const toastTree = renderComponent(overlay.component, {});
  assert.ok(toastTree, 'a confirmation toast renders after the pick');
  assert.match(String(toastTree[2]), /toast\.preset/u, 'menu picks get the same toast as a global shortcut');
});

test('the tool settings page renders reorder and shortcut controls', () => {
  resetStorage();
  storage.set('dsh.model-presets.v1', JSON.stringify({
    version: 1,
    slots: {
      1: { provider: 'p', model: 'm', effort: 'high', label: 'Fast' },
      2: { provider: 'p', model: 'm2', effort: 'low', label: 'Deep' },
    },
    memory: {},
    rememberEffort: true,
    showToast: true,
  }));
  const harness = applyBundle();
  /* The fake catalog starts slots unbound; mark slot 1 bound so the chip,
     clear and reset controls are all covered. */
  const slotRow = harness.shortcutRows.find((row) => row.id === 'nav-history.presets.slot1');
  assert.ok(slotRow, 'the seeded slot registered a command');
  slotRow.binding = { code: 'Digit1', modifiers: ['alt', 'shift'] };
  slotRow.keys = ['Alt', '+', 'Shift', '+', '1'];
  slotRow.modified = true;
  const config = harness.registeredSlots.find((item) => item.options.name === 'plugins.bundle.config');
  const card = renderComponent(config.component, {
    t: (key) => key,
    view: 'page',
    initialView: { kind: 'tool', id: 'model-presets' },
  });
  // The toolset card mounts the tool's Settings as a component node; render it.
  const settingsNodes = findAll(card, (node) => Array.isArray(node) && typeof node[0] === 'function'
    && node[1] && node[1].toolId === 'model-presets');
  assert.equal(settingsNodes.length, 1, 'the presets settings page is mounted');
  const panel = renderNode(settingsNodes[0]);

  const controls = findAll(panel, (node) => node[1]?.['data-shortcut-id']);
  const getAction = (id, action) => findAll(controls.find((node) => node[1]['data-shortcut-id'] === id),
    (node) => node[1]?.['data-shortcut-action'] === action)[0];
  const first = 'nav-history.presets.slot1';
  const second = 'nav-history.presets.slot2';
  assert.equal(getAction(first, 'record')[2], 'Alt+Shift+1');
  assert.equal(getAction(second, 'record')[2], 'keys.unbound');
  assert.ok(getAction('nav-history.presets.model-menu', 'record'));
  assert.ok(getAction('nav-history.presets.effort.up', 'record'));
  assert.ok(getAction('nav-history.presets.effort.down', 'record'));
  assert.equal(controls.length, 5, 'only the two global slots, menu opener and effort commands are editable');

  const grips = findAll(panel, (node) => Array.isArray(node) && node[1] && node[1].className === 'dmp-grip');
  assert.equal(grips.length, 2, 'each row exposes a drag handle');
  assert.equal(grips[0][1].draggable, true, 'the handle is draggable');

  const rows = findAll(panel, (node) => Array.isArray(node) && node[1] && node[1].className === 'dmp-cfg-item');
  assert.equal(rows.length, 2, 'each slot is one drop target');
  assert.equal(typeof rows[0][1].onDrop, 'function');
  assert.equal(typeof rows[0][1].onDragOver, 'function');

  const names = findAll(panel, (node) => Array.isArray(node) && node[1] && node[1].className === 'dmp-cfg-name');
  assert.deepEqual(names.map((node) => node[2]), ['Model High', 'Model 2 Low'],
    'the slot title mirrors the DSH model + effort composition');

  const addButtons = findAll(panel, (node) => Array.isArray(node) && node[1] && String(node[1].className || '').split(' ').includes('dnt-primary'));
  assert.equal(addButtons.length, 1, 'the settings page offers an add-slot control');
  assert.equal(addButtons[0][2], 'config.addSlot');
  assert.equal(addButtons[0][1].disabled, false);
  assert.ok(getAction(first, 'reset'));
  assert.ok(getAction(first, 'clear'));
  assert.equal(getAction(second, 'clear'), undefined);
  assert.equal(getAction(first, 'assign'), undefined);
  getAction(second, 'assign')[1].onClick();
  const followEdit = harness.shortcutEdits[harness.shortcutEdits.length - 1];
  assert.deepEqual(followEdit.edit, {
    type: 'set',
    id: 'nav-history.presets.slot2',
    binding: { code: 'Digit2', modifiers: ['alt', 'shift'] },
  });
  getAction(first, 'clear')[1].onClick();
  const edit = harness.shortcutEdits[harness.shortcutEdits.length - 1];
  assert.deepEqual(edit.edit, { type: 'set', id: 'nav-history.presets.slot1', binding: null });
  assert.equal(edit.revision, 'rev-1');

  grips[0][1].onKeyDown({ key: 'ArrowDown', preventDefault() {}, stopPropagation() {} });
  const reordered = JSON.parse(storage.get('dsh.model-presets.v1')).slots;
  assert.deepEqual([reordered['1'].model, reordered['2'].model], ['m2', 'm']);
});

const MARKS_STORAGE_KEY = 'dsh.nav-history.marks.v1';
const BAR_MODE_STORAGE_KEY = 'dsh.nav-history.bar-mode.v1';

const hasClass = (node, name) => Boolean(node && node[1] && String(node[1].className || '').split(' ').includes(name));
const click = (node, extra = {}) => node[1].onClick({ stopPropagation() {}, preventDefault() {}, ...extra });

function markInMenu(harness, sessionId, title) {
  const contribution = harness.contextMenuContributions.find((item) => item.id === 'nav-history.session-mark');
  assert.ok(contribution, 'the native session menu provides the mark action');
  contribution.resolve({ sessionId, displayTitle: title || sessionId })[0].run();
}

/**
 * Mount the real bottom bar and the real history HUD in one hook runtime.
 * Both get real store subscriptions, so status, mark and display-mode changes
 * are observed exactly as they are in a mounted page (without React internals).
 */
function mountNavigation(runtime, harness) {
  const barSlot = harness.registeredSlots.find((item) => item.options.name === 'shell.bottom');
  const hudSlot = harness.registeredSlots.find((item) => item.options.id === 'nav-history.session-marks.attention');
  assert.ok(barSlot && hudSlot, 'both navigation surfaces are registered');
  const Bar = barSlot.component;
  const GatedHud = hudSlot.component;
  function Surface() {
    const bar = Bar({});
    const gated = GatedHud({});
    const hud = Array.isArray(gated) && typeof gated[0] === 'function' ? gated[0](gated[1]) : gated;
    return ['div', { 'data-test-surface': 'navigation' }, [bar, hud]];
  }
  return runtime.mount(Surface, {});
}

const pinnedNodes = (tree) => findAll(tree, (node) => hasClass(node, 'dnh-pin'));
const pinnedIds = (tree) => pinnedNodes(tree).map((node) => node[1]['data-session-mark']);
const pinnedNodeFor = (tree, id) => pinnedNodes(tree).find((node) => node[1]['data-session-mark'] === id);
const pinnedMainFor = (tree, id) => findAll(pinnedNodeFor(tree, id), (node) => hasClass(node, 'dnh-pin-main'))[0];
const dockAction = (tree, action) => findAll(tree, (node) => node[1] && node[1]['data-dock-action'] === action)[0];

/**
 * Geometry/event doubles for the visible pins. Nothing here simulates CSS:
 * the test supplies the same original rectangles a browser would measure.
 */
function pinPointerLayout(runtime, options = {}) {
  const left = options.left ?? 100;
  const top = options.top ?? 800;
  const width = options.width ?? 100;
  const gap = options.gap ?? 10;
  const height = options.height ?? 30;
  const nodes = pinnedNodes(runtime.tree);
  const barTop = top - 2;
  const barBottom = top + height + 4;
  const barLeft = left - 8;
  const barRight = left + nodes.length * (width + gap) + 36;
  const elements = new Map();
  const bar = {
    querySelectorAll: (selector) => (selector === '.dnh-pin' ? nodes.map((node) => elements.get(node[1]['data-session-mark']).wrapper) : []),
    getBoundingClientRect: () => ({ left: barLeft, right: barRight, top: barTop, bottom: barBottom, width: barRight - barLeft, height: barBottom - barTop }),
  };
  nodes.forEach((node, index) => {
    const id = node[1]['data-session-mark'];
    const itemLeft = left + index * (width + gap);
    const wrapper = {
      parentElement: bar,
      getAttribute: (name) => (name === 'data-session-mark' ? id : null),
      getBoundingClientRect: () => ({ left: itemLeft, right: itemLeft + width, top, bottom: top + height, width, height }),
    };
    const captures = [];
    const releases = [];
    const button = {
      parentElement: wrapper,
      setPointerCapture: (pointerId) => captures.push(pointerId),
      releasePointerCapture: (pointerId) => releases.push(pointerId),
      hasPointerCapture: (pointerId) => captures.includes(pointerId) && !releases.includes(pointerId),
    };
    elements.set(id, { wrapper, button, captures, releases });
  });
  return { elements, bar, rect: { left: barLeft, right: barRight, top: barTop, bottom: barBottom } };
}

function pinPointerEvent(layout, id, x, y, extra = {}) {
  const button = layout.elements.get(id)?.button;
  assert.ok(button, `no measured pin for ${id}`);
  return {
    currentTarget: button,
    pointerId: 1,
    button: 0,
    isPrimary: true,
    clientX: x,
    clientY: y,
    preventDefault() {},
    stopPropagation() {},
    ...extra,
  };
}

function pinPointer(runtime, id, phase, event) {
  const handler = pinnedMainFor(runtime.tree, id)[1][phase];
  assert.equal(typeof handler, 'function', `pin ${id} exposes ${phase}`);
  return handler(event);
}

const glyphOf = (node) => {
  if (findAll(node, (child) => hasClass(child, 'dnh-pin-spinner')).length > 0) return 'spinner';
  const dot = findAll(node, (child) => hasClass(child, 'dnh-pin-dot'))[0];
  return dot ? dot[1]['data-state'] : null;
};
const historyRows = (tree) => findAll(tree, (node) => node[1] && node[1]['data-history-index'] !== undefined);

test('pinned dock follows mark order and shows waiting, running, failed, completed and idle states', () => {
  resetStorage();
  const runtime = createHookRuntime();
  const harness = applyBundle(undefined, runtime.React);
  try {
    harness.setSessions(['s1', 's2', 's3', 's4', 's5']);
    harness.setSessionTitle('s5', '');
    harness.setStatuses(new Map([
      // A blocked session stays yellow even while its runtime flag is still true.
      ['s3', { running: true, pendingInteraction: { kind: 'approval' }, completionUnread: true, completionFailed: true }],
      // Actual running work outranks a stale failure or completion reminder.
      ['s1', { running: true, completionUnread: true, completionFailed: true }],
      ['s2', { completionFailed: true, completionUnread: true }],
      ['s4', { completionUnread: true }],
      ['s5', {}],
    ]));
    markInMenu(harness, 's3', 'Three');
    markInMenu(harness, 's1', 'One');
    markInMenu(harness, 's2', 'Two');
    markInMenu(harness, 's4', 'Four');
    markInMenu(harness, 's5', 'Five');
    assert.deepEqual(JSON.parse(storage.get(MARKS_STORAGE_KEY)).ids, ['s3', 's1', 's2', 's4', 's5']);

    mountNavigation(runtime, harness);
    assert.equal(harness.bundleWindow.__dshNavHistory.dump().maxVisible, 3);
    assert.deepEqual(pinnedIds(runtime.tree), ['s3', 's1', 's2'], 'the dock keeps mark order, not sidebar order');
    assert.deepEqual(pinnedNodes(runtime.tree).map(glyphOf), ['warning', 'spinner', 'error']);
    assert.equal(findAll(runtime.tree, (node) => hasClass(node, 'dnh-count')).length, 0, 'the pinned dock has no history position counter');
    assert.equal(pinnedNodes(runtime.tree)[0][1]['data-state'], 'waiting');
    assert.equal(pinnedNodes(runtime.tree)[1][1]['data-state'], 'running');
    assert.equal(pinnedNodes(runtime.tree)[2][1]['data-state'], 'failed');
    const visibleMain = pinnedNodes(runtime.tree).map((node) => findAll(node, (child) => hasClass(child, 'dnh-pin-main'))[0]);
    assert.match(visibleMain[0][1]['aria-label'], /pin\.status\.waiting$/, 'the waiting state is part of the accessible name');
    assert.match(visibleMain[1][1]['aria-label'], /pin\.status\.running$/, 'the running state is part of the accessible name');
    assert.match(visibleMain[2][1]['aria-label'], /pin\.status\.failed$/, 'the failed state is part of the accessible name');
    assert.equal(visibleMain[0][1].title, visibleMain[0][1]['aria-label']);

    // A direct child still running makes its parent a running dock item too.
    harness.setProjections({ s1: { values: { subagentCatalog: [{ id: 'sub1' }] } } });
    harness.setStatuses(new Map([
      ['s3', { running: true, pendingInteraction: { kind: 'question' } }],
      ['s1', { completionUnread: true }],
      ['s2', { completionFailed: true, completionUnread: true }],
      ['sub1', { running: true }],
    ]));
    assert.deepEqual(pinnedNodes(runtime.tree).map(glyphOf), ['warning', 'spinner', 'error'],
      'a running subagent shows the spinner on its marked parent');

    // Viewing a finished session or failure clears its reminder; idle is iconless.
    harness.setStatuses(new Map([
      ['s3', { completionUnread: true }],
      ['s1', { completionFailed: true }],
      ['s2', {}],
    ]));
    assert.deepEqual(pinnedNodes(runtime.tree).map(glyphOf), ['done', 'error', null]);

    // More than the display limit is folded into +N with the same live states.
    const moreButton = findAll(runtime.tree, (node) => hasClass(node, 'dnh-more-btn'))[0];
    assert.ok(moreButton);
    assert.match(String(moreButton[2]), /2/);
    assert.equal(moreButton[1]['aria-haspopup'], undefined, 'the popup is a disclosure, not an incomplete ARIA menu');
    click(moreButton);
    assert.equal(findAll(runtime.tree, (node) => hasClass(node, 'dnh-more-menu'))[0][1].role, 'group');
    const moreRows = findAll(runtime.tree, (node) => hasClass(node, 'dnh-more-row'));
    assert.deepEqual(moreRows.map((node) => node[1]['data-session-mark']), ['s4', 's5']);
    assert.deepEqual(moreRows.map(glyphOf), [null, null]);
    const moreTitles = moreRows.map((node) => findAll(node, (child) => hasClass(child, 'dnh-pin-title'))[0][2]);
    assert.equal(moreTitles[1], 'pin.untitled', 'an unnamed conversation uses the dedicated fallback copy');
    assert.ok(moreTitles.every((title) => !String(title).includes('history.untitled')));
    harness.setStatuses(new Map([
      ['s4', { completionUnread: true }],
      ['s5', {}],
    ]));
    assert.deepEqual(findAll(runtime.tree, (node) => hasClass(node, 'dnh-more-row')).map(glyphOf), ['done', null]);

    // Hidden items can be opened and unmarked straight from the +N menu.
    const hiddenMain = findAll(moreRows[0], (node) => hasClass(node, 'dnh-more-main'))[0];
    click(hiddenMain);
    assert.equal(harness.selectionState.sessionId, 's4');
    assert.equal(findAll(runtime.tree, (node) => hasClass(node, 'dnh-more-menu')).length, 0, 'opening a hidden pin closes the menu');

    click(findAll(runtime.tree, (node) => hasClass(node, 'dnh-more-btn'))[0]);
    const refreshedMore = findAll(runtime.tree, (node) => hasClass(node, 'dnh-more-row'));
    click(findAll(refreshedMore[1], (node) => hasClass(node, 'dnh-more-remove'))[0]);
    assert.deepEqual(JSON.parse(storage.get(MARKS_STORAGE_KEY)).ids, ['s3', 's1', 's2', 's4']);
    assert.equal(findAll(runtime.tree, (node) => hasClass(node, 'dnh-pin-remove')).length, 3);

    // The hover remove button unmarks only that conversation.
    click(findAll(runtime.tree, (node) => hasClass(node, 'dnh-pin-remove'))[0]);
    assert.deepEqual(JSON.parse(storage.get(MARKS_STORAGE_KEY)).ids, ['s1', 's2', 's4']);
    assert.deepEqual(pinnedIds(runtime.tree), ['s1', 's2', 's4'], 'a removed item disappears immediately and the next pin fills in');
  } finally {
    runtime.unmount();
  }
});

test('dragging a marked pin previews the move to the right and persists the dropped order', () => {
  resetStorage();
  const runtime = createHookRuntime();
  const harness = applyBundle(undefined, runtime.React);
  try {
    harness.setSessions(['s1', 's2', 's3', 's4', 's5']);
    for (const id of ['s1', 's2', 's3', 's4', 's5']) markInMenu(harness, id);
    mountNavigation(runtime, harness);
    assert.deepEqual(pinnedIds(runtime.tree), ['s1', 's2', 's3'], 'only the first three saved pins are visible');
    const originalStorage = storage.get(MARKS_STORAGE_KEY);
    const layout = pinPointerLayout(runtime);
    assert.equal(harness.selectionState.sessionId, 's1');

    pinPointer(runtime, 's1', 'onPointerDown', pinPointerEvent(layout, 's1', 150, 812, { pointerId: 7 }));
    assert.deepEqual(layout.elements.get('s1').captures, [7], 'the dragged chip captures its pointer');
    pinPointer(runtime, 's1', 'onPointerMove', pinPointerEvent(layout, 's1', 153, 812, { pointerId: 7 }));
    assert.equal(hasClass(findAll(runtime.tree, (node) => hasClass(node, 'dnh-bar'))[0], 'dnh-bar-dragging'), false,
      'a sub-threshold wiggle does not start a drag');

    pinPointer(runtime, 's1', 'onPointerMove', pinPointerEvent(layout, 's1', 380, 812, { pointerId: 7 }));
    let root = findAll(runtime.tree, (node) => hasClass(node, 'dnh-bar'))[0];
    assert.equal(hasClass(root, 'dnh-bar-dragging'), true);
    assert.equal(root[1]['data-dragging'], 's1');
    assert.deepEqual(pinnedIds(runtime.tree), ['s1', 's2', 's3'], 'preview moves with transforms before the drop');
    assert.equal(pinnedNodeFor(runtime.tree, 's1')[1].style.transform, 'translateX(230px)');
    assert.equal(pinnedNodeFor(runtime.tree, 's1')[1].style.transition, 'none');
    assert.equal(pinnedNodeFor(runtime.tree, 's2')[1].style.transform, 'translateX(-110px)', 'the sibling on the way yields one full slot');
    assert.equal(pinnedNodeFor(runtime.tree, 's3')[1].style.transform, 'translateX(-110px)');
    assert.equal(hasClass(pinnedNodeFor(runtime.tree, 's1'), 'dnh-pin-dragging'), true);
    assert.equal(storage.get(MARKS_STORAGE_KEY), originalStorage, 'preview never writes the saved order');

    // Moving back before the first sibling clears their preview displacement.
    pinPointer(runtime, 's1', 'onPointerMove', pinPointerEvent(layout, 's1', 250, 812, { pointerId: 7 }));
    assert.equal(pinnedNodeFor(runtime.tree, 's1')[1].style.transform, 'translateX(100px)');
    assert.equal(pinnedNodeFor(runtime.tree, 's2')[1].style.transform, undefined);
    assert.equal(pinnedNodeFor(runtime.tree, 's3')[1].style.transform, undefined);
    pinPointer(runtime, 's1', 'onPointerMove', pinPointerEvent(layout, 's1', 380, 812, { pointerId: 7 }));
    assert.equal(pinnedNodeFor(runtime.tree, 's2')[1].style.transform, 'translateX(-110px)');
    pinPointer(runtime, 's1', 'onPointerUp', pinPointerEvent(layout, 's1', 380, 812, { pointerId: 7 }));
    assert.deepEqual(layout.elements.get('s1').releases, [7]);
    assert.deepEqual(pinnedIds(runtime.tree), ['s2', 's3', 's1']);
    assert.deepEqual(JSON.parse(storage.get(MARKS_STORAGE_KEY)).ids, ['s2', 's3', 's1', 's4', 's5'],
      'the new pin order persists and hidden pins keep their suffix order');
    assert.deepEqual(pinnedNodes(runtime.tree).map((node) => node[1].style?.transform), [undefined, undefined, undefined]);
    root = findAll(runtime.tree, (node) => hasClass(node, 'dnh-bar'))[0];
    assert.equal(hasClass(root, 'dnh-bar-dragging'), false);
    assert.equal(root[1]['data-dragging'], undefined);

    click(findAll(runtime.tree, (node) => hasClass(node, 'dnh-more-btn'))[0]);
    assert.deepEqual(findAll(runtime.tree, (node) => hasClass(node, 'dnh-more-row')).map((node) => node[1]['data-session-mark']), ['s4', 's5']);
    assert.equal(findAll(runtime.tree, (node) => hasClass(node, 'dnh-more-main'))[0][1].onPointerDown, undefined,
      'pins folded into +N are not oversized draggable rows');

    // The synthetic click after a drag is swallowed once; the next normal click still opens a pin.
    click(pinnedMainFor(runtime.tree, 's2'));
    assert.equal(harness.selectionState.sessionId, 's1', 'the trailing click after a drop does not open a conversation');
    click(pinnedMainFor(runtime.tree, 's2'));
    assert.equal(harness.selectionState.sessionId, 's2');

    // The arrows and their shortcuts follow the new saved order (including wrap-around).
    click(dockAction(runtime.tree, 'next-pinned'));
    assert.equal(harness.selectionState.sessionId, 's3');
    click(dockAction(runtime.tree, 'prev-pinned'));
    assert.equal(harness.selectionState.sessionId, 's2');
    click(dockAction(runtime.tree, 'next-pinned'));
    click(dockAction(runtime.tree, 'next-pinned'));
    assert.equal(harness.selectionState.sessionId, 's1', 'moving the pin to the right makes it follow s3 in cycle order');

    runtime.unmount();
    const remounted = createHookRuntime();
    const harnessAgain = applyBundle(undefined, remounted.React);
    try {
      harnessAgain.setSessions(['s1', 's2', 's3', 's4', 's5']);
      mountNavigation(remounted, harnessAgain);
      assert.deepEqual(pinnedIds(remounted.tree), ['s2', 's3', 's1'], 'a fresh mount restores the dragged dock order');
      assert.deepEqual(JSON.parse(storage.get(MARKS_STORAGE_KEY)).ids, ['s2', 's3', 's1', 's4', 's5']);
    } finally {
      remounted.unmount();
    }
  } finally {
    runtime.unmount();
  }
});

test('dragging a marked pin to the left moves it to the front and shifts the passed pins right', () => {
  resetStorage();
  const runtime = createHookRuntime();
  const harness = applyBundle(undefined, runtime.React);
  try {
    harness.setSessions(['s1', 's2', 's3', 's4']);
    for (const id of ['s1', 's2', 's3', 's4']) markInMenu(harness, id);
    mountNavigation(runtime, harness);
    const layout = pinPointerLayout(runtime);
    pinPointer(runtime, 's3', 'onPointerDown', pinPointerEvent(layout, 's3', 370, 812));
    pinPointer(runtime, 's3', 'onPointerMove', pinPointerEvent(layout, 's3', 120, 812));
    assert.equal(pinnedNodeFor(runtime.tree, 's3')[1].style.transform, 'translateX(-250px)');
    assert.equal(pinnedNodeFor(runtime.tree, 's1')[1].style.transform, 'translateX(110px)');
    assert.equal(pinnedNodeFor(runtime.tree, 's2')[1].style.transform, 'translateX(110px)');
    assert.deepEqual(JSON.parse(storage.get(MARKS_STORAGE_KEY)).ids, ['s1', 's2', 's3', 's4']);
    pinPointer(runtime, 's3', 'onPointerUp', pinPointerEvent(layout, 's3', 120, 812));
    assert.deepEqual(pinnedIds(runtime.tree), ['s3', 's1', 's2']);
    assert.deepEqual(JSON.parse(storage.get(MARKS_STORAGE_KEY)).ids, ['s3', 's1', 's2', 's4'], 'the hidden suffix stays put');
    click(dockAction(runtime.tree, 'prev-pinned'));
    assert.equal(harness.selectionState.sessionId, 's3', 'the former last visible pin is now first in cycle order');
    click(dockAction(runtime.tree, 'next-pinned'));
    assert.equal(harness.selectionState.sessionId, 's1');
  } finally {
    runtime.unmount();
  }
});

test('Escape, leaving the bar, and pointer cancellation restore the original pin order without saving', () => {
  resetStorage();
  const runtime = createHookRuntime();
  const harness = applyBundle(undefined, runtime.React);
  try {
    harness.setSessions(['s1', 's2', 's3', 's4']);
    for (const id of ['s1', 's2', 's3', 's4']) markInMenu(harness, id);
    mountNavigation(runtime, harness);
    const saved = storage.get(MARKS_STORAGE_KEY);
    const rootNode = () => findAll(runtime.tree, (node) => hasClass(node, 'dnh-bar'))[0];

    let layout = pinPointerLayout(runtime);
    pinPointer(runtime, 's1', 'onPointerDown', pinPointerEvent(layout, 's1', 150, 812));
    pinPointer(runtime, 's1', 'onPointerMove', pinPointerEvent(layout, 's1', 380, 812));
    assert.equal(pinnedNodeFor(runtime.tree, 's2')[1].style.transform, 'translateX(-110px)');
    assert.equal(documentStub.listenerCount('keydown'), 1, 'Escape is observed while a drag is active');
    documentStub.dispatch('keydown', { key: 'Escape', preventDefault() {}, stopPropagation() {} });
    assert.equal(hasClass(rootNode(), 'dnh-bar-dragging'), false);
    assert.deepEqual(pinnedNodes(runtime.tree).map((node) => node[1].style?.transform), [undefined, undefined, undefined]);
    assert.deepEqual(JSON.parse(storage.get(MARKS_STORAGE_KEY)).ids, ['s1', 's2', 's3', 's4']);
    assert.equal(storage.get(MARKS_STORAGE_KEY), saved);
    assert.deepEqual(layout.elements.get('s1').releases, [1]);
    pinPointer(runtime, 's1', 'onPointerMove', pinPointerEvent(layout, 's1', 380, 812));
    assert.equal(hasClass(rootNode(), 'dnh-bar-dragging'), false, 'movement after Escape is ignored until a new press');
    pinPointer(runtime, 's1', 'onPointerUp', pinPointerEvent(layout, 's1', 380, 812));
    click(pinnedMainFor(runtime.tree, 's2'));
    assert.equal(harness.selectionState.sessionId, 's1', 'the click trailing an Escape-cancelled drag is swallowed');
    click(pinnedMainFor(runtime.tree, 's2'));
    assert.equal(harness.selectionState.sessionId, 's2');

    layout = pinPointerLayout(runtime);
    pinPointer(runtime, 's1', 'onPointerDown', pinPointerEvent(layout, 's1', 150, 812));
    pinPointer(runtime, 's1', 'onPointerMove', pinPointerEvent(layout, 's1', 380, 780));
    assert.equal(hasClass(rootNode(), 'dnh-bar-dragging'), true);
    assert.equal(hasClass(rootNode(), 'dnh-bar-drag-cancel'), true);
    assert.equal(rootNode()[1]['data-drag-cancel'], 'true');
    assert.equal(hasClass(pinnedNodeFor(runtime.tree, 's1'), 'dnh-pin-drag-cancel'), true);
    assert.equal(pinnedNodeFor(runtime.tree, 's2')[1].style.transform, undefined, 'siblings return to their slots when the drag leaves the bar');
    pinPointer(runtime, 's1', 'onPointerUp', pinPointerEvent(layout, 's1', 380, 780));
    assert.deepEqual(pinnedIds(runtime.tree), ['s1', 's2', 's3']);
    assert.equal(hasClass(rootNode(), 'dnh-bar-dragging'), false);
    assert.equal(storage.get(MARKS_STORAGE_KEY), saved);
    click(pinnedMainFor(runtime.tree, 's3'));
    assert.equal(harness.selectionState.sessionId, 's2', 'releasing outside never opens a conversation either');
    click(pinnedMainFor(runtime.tree, 's3'));
    assert.equal(harness.selectionState.sessionId, 's3');

    layout = pinPointerLayout(runtime);
    pinPointer(runtime, 's1', 'onPointerDown', pinPointerEvent(layout, 's1', 150, 812));
    pinPointer(runtime, 's1', 'onPointerMove', pinPointerEvent(layout, 's1', 380, 812));
    assert.equal(hasClass(rootNode(), 'dnh-bar-dragging'), true);
    pinPointer(runtime, 's1', 'onPointerCancel', pinPointerEvent(layout, 's1', 380, 812));
    assert.equal(hasClass(rootNode(), 'dnh-bar-dragging'), false);
    assert.deepEqual(pinnedNodes(runtime.tree).map((node) => node[1].style?.transform), [undefined, undefined, undefined]);
    assert.equal(storage.get(MARKS_STORAGE_KEY), saved);
    click(pinnedMainFor(runtime.tree, 's2'));
    assert.equal(harness.selectionState.sessionId, 's3');
    click(pinnedMainFor(runtime.tree, 's2'));
    assert.equal(harness.selectionState.sessionId, 's2');

    // A plain press/release without crossing the drag threshold is still a click.
    layout = pinPointerLayout(runtime);
    pinPointer(runtime, 's3', 'onPointerDown', pinPointerEvent(layout, 's3', 370, 812));
    pinPointer(runtime, 's3', 'onPointerUp', pinPointerEvent(layout, 's3', 370, 812));
    click(pinnedMainFor(runtime.tree, 's3'));
    assert.equal(harness.selectionState.sessionId, 's3');
    assert.equal(storage.get(MARKS_STORAGE_KEY), saved);

    // Secondary-button presses are not drags and do not poison the next click.
    layout = pinPointerLayout(runtime);
    pinPointer(runtime, 's1', 'onPointerDown', pinPointerEvent(layout, 's1', 150, 812, { button: 2 }));
    assert.deepEqual(layout.elements.get('s1').captures, []);
    pinPointer(runtime, 's1', 'onPointerMove', pinPointerEvent(layout, 's1', 380, 812));
    assert.equal(hasClass(rootNode(), 'dnh-bar-dragging'), false);
    click(pinnedMainFor(runtime.tree, 's1'));
    assert.equal(harness.selectionState.sessionId, 's1');
  } finally {
    runtime.unmount();
  }
});

test('mark shortcuts keep their bindings, toggle membership, and preserve browse history', () => {
  resetStorage();
  const runtime = createHookRuntime();
  const harness = applyBundle(undefined, runtime.React);
  try {
    const toggle = shortcut(harness, 'nav-history.marks.toggle');
    const attention = shortcut(harness, 'nav-history.marks.attention');
    assert.deepEqual(toggle.defaults['desktop:windows'], { code: 'KeyS', modifiers: ['control', 'alt'] });
    assert.deepEqual(toggle.defaults['web:windows'], { code: 'KeyS', modifiers: ['primary', 'alt'] });
    assert.deepEqual(attention.defaults['desktop:windows'], { code: 'Backquote', modifiers: ['alt'] });
    assert.deepEqual(attention.defaults['web:windows'], { code: 'Backquote', modifiers: ['primary', 'alt'] });
    assert.equal(toggle.id, 'nav-history.marks.toggle');
    assert.equal(attention.id, 'nav-history.marks.attention');

    mountNavigation(runtime, harness);
    assert.deepEqual(pinnedIds(runtime.tree), []);
    assert.equal(harness.selectionState.sessionId, 's1');

    // First press marks the current conversation, second press unmarks it.
    toggle.resolve({ region: 'page' }).run();
    assert.deepEqual(JSON.parse(storage.get(MARKS_STORAGE_KEY)).ids, ['s1']);
    assert.deepEqual(pinnedIds(runtime.tree), ['s1']);
    toggle.resolve({ region: 'page' }).run();
    assert.deepEqual(JSON.parse(storage.get(MARKS_STORAGE_KEY)).ids, []);
    assert.deepEqual(pinnedIds(runtime.tree), []);
    assert.deepEqual(harness.openedSessions, [], 'marking never switches conversations');

    // The native menu still marks too, and the same global shortcut toggles s1.
    markInMenu(harness, 's2', 'Two');
    toggle.resolve({ region: 'page' }).run();
    assert.deepEqual(pinnedIds(runtime.tree), ['s2', 's1']);

    // A normal visit recorded in history survives unmarking the same session.
    harness.ctx.uiWorkspace.openSession('s3');
    const nav = harness.bundleWindow.__dshNavHistory;
    assert.equal(nav.dump().entries[nav.dump().index].sessionId, 's3');
    toggle.resolve({ region: 'page' }).run();
    assert.deepEqual(pinnedIds(runtime.tree), ['s2', 's1', 's3']);
    const beforeUnmark = nav.dump();
    toggle.resolve({ region: 'page' }).run();
    assert.deepEqual(pinnedIds(runtime.tree), ['s2', 's1']);
    assert.deepEqual(nav.dump(), beforeUnmark, 'unmarking does not edit or erase navigation history');
    assert.ok(nav.dump().entries.some((entry) => entry.sessionId === 's3'), 'the unmarked session remains a history destination');
  } finally {
    runtime.unmount();
  }
});

test('pinned sessions are ordinary history visits, do not duplicate the current stop, and trim forward branches', () => {
  resetStorage();
  const runtime = createHookRuntime();
  const harness = applyBundle(undefined, runtime.React);
  try {
    markInMenu(harness, 's3', 'Three');
    markInMenu(harness, 's1', 'One');
    mountNavigation(runtime, harness);
    const nav = harness.bundleWindow.__dshNavHistory;
    const baseline = nav.dump().entries.length;
    const openPin = (id) => {
      const pin = pinnedNodes(runtime.tree).find((node) => node[1]['data-session-mark'] === id);
      assert.ok(pin, `pin ${id} is visible`);
      click(findAll(pin, (node) => hasClass(node, 'dnh-pin-main'))[0]);
    };

    openPin('s3');
    assert.equal(harness.selectionState.sessionId, 's3');
    let state = nav.dump();
    assert.equal(state.entries.length, baseline + 1);
    assert.equal(state.index, state.entries.length - 1);
    assert.equal(state.entries[state.index].sessionId, 's3');
    assert.equal(state.entries[state.index].panelId, null);
    assert.equal(harness.openedSessions.at(-1), 's3');

    const openedOnce = harness.openedSessions.length;
    openPin('s3');
    state = nav.dump();
    assert.equal(state.entries.length, baseline + 1, 'clicking the already-current pin records nothing new');
    assert.equal(harness.openedSessions.length, openedOnce, 'an already-current pin does not reopen or reset the conversation');

    openPin('s1');
    state = nav.dump();
    const fullLength = state.entries.length;
    assert.equal(state.entries.at(-1).sessionId, 's1');
    assert.equal(state.index, fullLength - 1);

    nav.back();
    const backed = nav.dump();
    assert.equal(backed.index, fullLength - 2);
    assert.equal(backed.entries.length, fullLength, 'going back keeps the forward branch');
    assert.equal(backed.entries.at(-1).sessionId, 's1');

    // Opening s1 again from the past discards the old forward branch and appends one new stop.
    openPin('s1');
    state = nav.dump();
    assert.equal(state.entries.length, fullLength);
    assert.equal(state.index, fullLength - 1);
    assert.deepEqual(state.entries.slice(-2).map((entry) => entry.sessionId), ['s3', 's1']);

    // From a full plugin page, clicking a pin returns to the conversation and records that visit.
    harness.ctx.layout.selectPanel('plugins');
    const onPanel = nav.dump();
    assert.equal(onPanel.entries.at(-1).panelId, 'plugins');
    assert.equal(onPanel.entries.at(-1).sessionId, 's1');
    openPin('s1');
    assert.equal(harness.selectionState.panelId, null, 'the plugin page is closed');
    assert.equal(harness.selectionState.sessionId, 's1');
    state = nav.dump();
    assert.equal(state.entries.length, onPanel.entries.length + 1);
    assert.equal(state.entries.at(-1).panelId, null);
    assert.equal(state.entries.at(-1).sessionId, 's1');
    const returnedLength = state.entries.length;
    openPin('s1');
    assert.equal(nav.dump().entries.length, returnedLength, 'once back on the conversation, another click is not recorded');

    // Unmarking s3 only removes its dock pin; its earlier history stop and forward stops remain.
    markInMenu(harness, 's3', 'Three');
    assert.deepEqual(pinnedIds(runtime.tree), ['s1']);
    const historyAfterUnmark = nav.dump();
    assert.deepEqual(historyAfterUnmark, state, 'unmarking leaves the history positions, cursor and forward branch intact');
    assert.equal(historyAfterUnmark.entries.length, returnedLength);
    assert.ok(historyAfterUnmark.entries.some((entry) => entry.panelId === 'plugins'));
  } finally {
    runtime.unmount();
  }
});

test('the flag dock lists every browse-history stop, keeps branches, and jumps by mouse and shortcut', () => {
  resetStorage();
  const runtime = createHookRuntime();
  const harness = applyBundle(undefined, runtime.React);
  try {
    const nav = harness.bundleWindow.__dshNavHistory;
    // Real location changes (the controller writes the selected panel/session to the host).
    nav.openSession('s2');
    harness.ctx.layout.selectPanel('plugins');
    harness.ctx.layout.selectPanel('settings');
    nav.openSession('s3');
    nav.openSession('s1');
    nav.back();
    nav.back();
    const full = nav.dump();
    assert.ok(full.entries.length >= 5);
    assert.ok(full.index > 0 && full.index < full.entries.length - 1, 'there are both visited and forward stops');
    assert.ok(full.entries.some((entry) => entry.panelId !== null), 'plugin pages are recorded');

    mountNavigation(runtime, harness);
    const flagButton = findAll(runtime.tree, (node) => hasClass(node, 'dnh-hist-toggle'))[0];
    const modeButton = findAll(runtime.tree, (node) => hasClass(node, 'dnh-mode-toggle'))[0];
    assert.ok(flagButton && modeButton, 'the flag and display-mode switch sit together in the HUD');
    assert.equal(findAll(runtime.tree, (node) => node[1]?.['data-dsh-nav-history'] === 'attention-list').length, 0);
    assert.equal(nav.historyPanel(), false);
    assert.equal(nav.marks.picker(), null, 'the old attention picker is not used');

    click(flagButton);
    assert.equal(nav.historyPanel(), true);
    let rows = historyRows(runtime.tree);
    assert.equal(rows.length, full.entries.length, 'the HUD lists the entire history, not only the bottom-bar window');
    assert.deepEqual(rows.map((node) => node[1]['data-history-index']), full.entries.map((entry, index) => index));
    assert.deepEqual(rows.map((node) => node[1]['data-entry-kind']),
      full.entries.map((entry) => (entry.panelId !== null ? 'panel' : 'session')));
    assert.deepEqual(rows.map((node) => Boolean(node[1]['aria-selected'])),
      full.entries.map((entry, index) => index === full.index), 'only the current stop is highlighted');
    assert.equal(rows.find((node) => node[1]['aria-current'] === 'page')[1]['data-history-index'], full.index);
    assert.equal(pinnedNodes(runtime.tree).length, 0, 'the bottom bar keeps its own display while the history is open');
    const position = findAll(runtime.tree, (node) => hasClass(node, 'dnh-hist-count'))[0];
    assert.equal(position[2], `${full.index + 1}/${full.entries.length}`);
    assert.equal(findAll(runtime.tree, (node) => hasClass(node, 'smk-picker')).length, 0, 'no mark-filter list is rendered');

    // Clicking a past stop jumps there and keeps every forward branch entry in the list.
    click(rows[1]);
    let moved = nav.dump();
    assert.equal(moved.index, 1);
    assert.equal(moved.entries.length, full.entries.length, 'jumping within the list never discards forward history');
    assert.deepEqual(moved.entries, full.entries);
    assert.equal(harness.selectionState.sessionId, full.entries[1].sessionId);
    assert.equal(harness.selectionState.panelId, full.entries[1].panelId);
    assert.equal(nav.historyPanel(), false, 'choosing a stop closes the list');
    assert.equal(findAll(runtime.tree, (node) => hasClass(node, 'dnh-hist-panel')).length, 0);

    // Alt+` toggles the same full history; it no longer opens the mark filter picker.
    const attention = shortcut(harness, 'nav-history.marks.attention');
    attention.resolve({ region: 'page' }).run();
    assert.equal(nav.historyPanel(), true);
    rows = historyRows(runtime.tree);
    assert.equal(rows.length, full.entries.length);
    assert.deepEqual(rows.map((node) => Boolean(node[1]['aria-selected'])), full.entries.map((entry, index) => index === 1));
    click(rows[full.entries.length - 1]);
    moved = nav.dump();
    assert.equal(moved.index, full.entries.length - 1);
    assert.equal(moved.entries.length, full.entries.length);
    assert.equal(nav.historyPanel(), false);

    // Opening the already-current stop only closes the list.
    attention.resolve({ region: 'page' }).run();
    assert.equal(nav.historyPanel(), true);
    const activeBefore = nav.dump();
    const activeRow = historyRows(runtime.tree).find((node) => node[1]['aria-current'] === 'page');
    assert.ok(activeRow);
    click(activeRow);
    assert.equal(nav.historyPanel(), false);
    assert.deepEqual(nav.dump(), activeBefore);

    // Escape is handled by the open HUD itself.
    attention.resolve({ region: 'page' }).run();
    assert.equal(nav.historyPanel(), true);
    const escape = { key: 'Escape', preventDefault() { this.defaultPrevented = true; }, stopPropagation() {} };
    documentStub.dispatch('keydown', escape);
    assert.equal(escape.defaultPrevented, true);
    assert.equal(nav.historyPanel(), false);
    assert.equal(historyRows(runtime.tree).length, 0);
  } finally {
    runtime.unmount();
  }
});

test('the HUD mode button switches between pinned conversations and history, and persists the choice', () => {
  resetStorage();
  const firstRuntime = createHookRuntime();
  const first = applyBundle(undefined, firstRuntime.React);
  let secondRuntime = null;
  try {
    markInMenu(first, 's2', 'Two');
    markInMenu(first, 's1', 'One');
    mountNavigation(firstRuntime, first);
    let mode = findAll(firstRuntime.tree, (node) => hasClass(node, 'dnh-mode-toggle'))[0];
    assert.ok(mode, 'the small display switch is beside the flag');
    assert.equal(mode[1]['data-bar-mode'], 'pinned');
    assert.equal(mode[1]['aria-pressed'], false);
    const modeName = mode[1]['aria-label'];
    assert.equal(modeName, 'barMode.label', 'the pressed button has a stable accessible name');
    assert.equal(mode[1].title, 'barMode.toHistory');
    assert.equal(findAll(mode, (node) => hasClass(node, 'dnh-mode-label'))[0][2], 'Tag',
      'pinned conversations are identified by the Tag label, not an ambiguous icon');
    assert.equal(findAll(mode, (node) => hasClass(node, 'dnh-mode-icon')).length, 0);
    assert.deepEqual(pinnedIds(firstRuntime.tree), ['s2', 's1']);
    assert.equal(findAll(firstRuntime.tree, (node) => hasClass(node, 'dnh-loc')).length, 0);

    click(mode);
    assert.equal(storage.get(BAR_MODE_STORAGE_KEY), 'history');
    mode = findAll(firstRuntime.tree, (node) => hasClass(node, 'dnh-mode-toggle'))[0];
    assert.equal(mode[1]['data-bar-mode'], 'history');
    assert.equal(mode[1]['aria-pressed'], true);
    assert.equal(mode[1]['aria-label'], modeName, 'only aria-pressed changes with the display mode');
    assert.equal(mode[1].title, 'barMode.toPinned');
    assert.equal(findAll(mode, (node) => hasClass(node, 'dnh-mode-label'))[0][2], 'HIST');
    assert.deepEqual(pinnedIds(firstRuntime.tree), [], 'history mode hides the marked-conversation chips immediately');
    const locators = (tree) => findAll(tree, (node) => hasClass(node, 'dnh-loc') || hasClass(node, 'dnh-item'));
    assert.ok(locators(firstRuntime.tree).length > 0, 'history mode shows the ordinary history bar');
    assert.equal(findAll(firstRuntime.tree, (node) => hasClass(node, 'dnh-mode-toggle')).length, 1);
    assert.equal(findAll(firstRuntime.tree, (node) => hasClass(node, 'dnh-hist-toggle')).length, 1,
      'the separate history flag remains available in history mode');

    // Mark changes still take effect in the background while history display is selected.
    markInMenu(first, 's3', 'Three');
    assert.deepEqual(JSON.parse(storage.get(MARKS_STORAGE_KEY)).ids, ['s2', 's1', 's3']);
    assert.deepEqual(pinnedIds(firstRuntime.tree), []);
    assert.ok(locators(firstRuntime.tree).length > 0, 'history mode stays in use while marks change elsewhere');

    click(findAll(firstRuntime.tree, (node) => hasClass(node, 'dnh-mode-toggle'))[0]);
    assert.equal(storage.get(BAR_MODE_STORAGE_KEY), 'pinned');
    assert.deepEqual(pinnedIds(firstRuntime.tree), ['s2', 's1', 's3']);
    mode = findAll(firstRuntime.tree, (node) => hasClass(node, 'dnh-mode-toggle'))[0];
    assert.equal(mode[1]['data-bar-mode'], 'pinned');
    assert.equal(mode[1]['aria-pressed'], false);
    assert.equal(mode[1]['aria-label'], modeName);

    // Switch back to history, unmount, and mount a fresh instance: the saved choice survives.
    click(mode);
    assert.equal(storage.get(BAR_MODE_STORAGE_KEY), 'history');
    firstRuntime.unmount();
    secondRuntime = createHookRuntime();
    const second = applyBundle(undefined, secondRuntime.React);
    mountNavigation(secondRuntime, second);
    mode = findAll(secondRuntime.tree, (node) => hasClass(node, 'dnh-mode-toggle'))[0];
    assert.equal(mode[1]['data-bar-mode'], 'history');
    assert.equal(mode[1]['aria-pressed'], true);
    assert.equal(findAll(mode, (node) => hasClass(node, 'dnh-mode-label'))[0][2], 'HIST');
    assert.deepEqual(pinnedIds(secondRuntime.tree), []);
    assert.ok(locators(secondRuntime.tree).length > 0, 'history mode is restored on a fresh instance');

    // Switching back persists pinned as well.
    click(mode);
    assert.equal(storage.get(BAR_MODE_STORAGE_KEY), 'pinned');
    mode = findAll(secondRuntime.tree, (node) => hasClass(node, 'dnh-mode-toggle'))[0];
    assert.equal(findAll(mode, (node) => hasClass(node, 'dnh-mode-label'))[0][2], 'Tag');
    assert.deepEqual(pinnedIds(secondRuntime.tree), ['s2', 's1', 's3']);
    assert.equal(second.bundleWindow.__dshNavHistory.historyPanel(), false);
  } finally {
    firstRuntime.unmount();
    secondRuntime?.unmount();
  }
});

test('the bottom bar mode shortcut toggles both displays through the real runtime', () => {
  resetStorage();
  const runtime = createHookRuntime();
  const harness = applyBundle(undefined, runtime.React);
  try {
    markInMenu(harness, 's2', 'Two');
    mountNavigation(runtime, harness);
    const nav = harness.bundleWindow.__dshNavHistory;
    const mode = () => findAll(runtime.tree, (node) => hasClass(node, 'dnh-mode-toggle'))[0];
    const barMode = shortcut(harness, 'nav-history.marks.bar-mode');
    assert.equal(barMode.label(), 'Nav History: shortcut.barMode');
    assert.equal(barMode.defaults['desktop:windows'].code, 'KeyB');
    assert.equal(mode()[1]['data-bar-mode'], 'pinned');
    assert.deepEqual(pinnedIds(runtime.tree), ['s2']);

    assert.equal(barMode.resolve({ region: 'page' }).status, 'handled');
    barMode.resolve({ region: 'page' }).run();
    assert.equal(storage.get(BAR_MODE_STORAGE_KEY), 'history');
    assert.equal(mode()[1]['data-bar-mode'], 'history');
    assert.deepEqual(pinnedIds(runtime.tree), []);
    assert.ok(findAll(runtime.tree, (node) => hasClass(node, 'dnh-item') || hasClass(node, 'dnh-loc')).length > 0);
    assert.equal(nav.historyPanel(), false, 'switching displays does not open the history panel');

    barMode.resolve({ region: 'page' }).run();
    assert.equal(storage.get(BAR_MODE_STORAGE_KEY), 'pinned');
    assert.equal(mode()[1]['data-bar-mode'], 'pinned');
    assert.deepEqual(pinnedIds(runtime.tree), ['s2']);
    assert.equal(shortcut(harness, 'nav-history.marks.toggle').defaults['desktop:windows'].code, 'KeyS',
      'the existing marking shortcut keeps its own default');
    assert.equal(shortcut(harness, 'nav-history.marks.attention').defaults['desktop:windows'].code, 'Backquote');
  } finally {
    runtime.unmount();
  }
});

test('marked-session arrows and shortcuts cycle in mark order, wrap at both ends, and move the dock highlight', () => {
  resetStorage();
  const runtime = createHookRuntime();
  const harness = applyBundle(undefined, runtime.React);
  try {
    const previous = shortcut(harness, 'nav-history.marks.prev');
    const next = shortcut(harness, 'nav-history.marks.next');
    assert.equal(previous.label(), 'Nav History: shortcut.prevPinned');
    assert.equal(next.label(), 'Nav History: shortcut.nextPinned');
    for (const [command, code] of [[previous, 'ArrowLeft'], [next, 'ArrowRight']]) {
      assert.deepEqual(command.defaults, {
        'desktop:windows': { code, modifiers: ['alt', 'shift'] },
        'desktop:macos': { code, modifiers: ['alt', 'shift'] },
      }, 'marked-session stepping keeps desktop-only defaults');
    }
    assert.ok(previous.aliases.includes('上一个标记会话'));
    assert.ok(next.aliases.includes('next marked session'));
    // The pre-existing marking bindings are independent and untouched.
    assert.equal(shortcut(harness, 'nav-history.marks.toggle').defaults['desktop:windows'].code, 'KeyS');
    assert.equal(shortcut(harness, 'nav-history.marks.attention').defaults['desktop:windows'].code, 'Backquote');
    assert.equal(shortcut(harness, 'nav-history.marks.bar-mode').defaults['desktop:windows'].code, 'KeyB');

    harness.setSessions(['s1', 's2', 's3', 's4']);
    mountNavigation(runtime, harness);
    const nav = harness.bundleWindow.__dshNavHistory;
    const arrow = (action) => findAll(runtime.tree, (node) => node[1]?.['data-dock-action'] === action)[0];
    const activeIds = () => pinnedNodes(runtime.tree)
      .filter((node) => node[1]['data-active'] === 'true')
      .map((node) => node[1]['data-session-mark']);

    // With no marks the dock is still in Tag mode, and both arrows are disabled with their own tooltip.
    assert.equal(arrow('prev-pinned')[1]['aria-label'], 'prevPinned');
    assert.equal(arrow('next-pinned')[1]['aria-label'], 'nextPinned');
    assert.equal(arrow('prev-pinned')[1].title, 'prevPinned (Alt+Shift+ArrowLeft)');
    assert.equal(arrow('next-pinned')[1].title, 'nextPinned (Alt+Shift+ArrowRight)');
    assert.equal(arrow('prev-pinned')[1].disabled, true);
    assert.equal(arrow('next-pinned')[1].disabled, true);

    markInMenu(harness, 's3', 'Three');
    markInMenu(harness, 's1', 'One');
    markInMenu(harness, 's2', 'Two');
    markInMenu(harness, 's4', 'Four');
    assert.deepEqual(pinnedIds(runtime.tree), ['s3', 's1', 's2'], 'mark order, not workspace order, drives the cycle');
    assert.deepEqual(activeIds(), ['s1'], 'the currently selected marked conversation is highlighted');
    assert.equal(findAll(runtime.tree, (node) => hasClass(node, 'dnh-item-active')).length, 1);
    const baseline = nav.dump().entries.length;

    click(arrow('next-pinned'));
    assert.equal(harness.selectionState.sessionId, 's2');
    assert.deepEqual(activeIds(), ['s2']);
    assert.equal(harness.openedSessions.at(-1), 's2');
    assert.equal(nav.dump().entries.length, baseline + 1, 'stepping is a normal, recorded visit');

    click(arrow('prev-pinned'));
    assert.equal(harness.selectionState.sessionId, 's1');
    assert.deepEqual(activeIds(), ['s1']);

    next.resolve({ region: 'page' }).run();
    assert.equal(harness.selectionState.sessionId, 's2');
    assert.deepEqual(activeIds(), ['s2']);
    previous.resolve({ region: 'page' }).run();
    assert.equal(harness.selectionState.sessionId, 's1');
    previous.resolve({ region: 'page' }).run();
    assert.equal(harness.selectionState.sessionId, 's3', 'previous wraps from the first mark to the last mark');
    assert.deepEqual(activeIds(), ['s3']);
    previous.resolve({ region: 'page' }).run();
    assert.equal(harness.selectionState.sessionId, 's4');
    assert.deepEqual(activeIds(), [], 'the highlighted hidden pin is not shown as a visible chip');

    // The selected entry folded into +N carries the same highlight.
    click(findAll(runtime.tree, (node) => hasClass(node, 'dnh-more-btn'))[0]);
    const hiddenRows = findAll(runtime.tree, (node) => hasClass(node, 'dnh-more-row'));
    assert.deepEqual(hiddenRows.map((node) => node[1]['data-session-mark']), ['s4']);
    assert.equal(hiddenRows[0][1]['data-active'], 'true');
    assert.equal(hasClass(hiddenRows[0], 'dnh-more-active'), true);
    assert.equal(findAll(hiddenRows[0], (node) => hasClass(node, 'dnh-more-main'))[0][1]['aria-current'], 'page');

    next.resolve({ region: 'page' }).run();
    assert.equal(harness.selectionState.sessionId, 's3', 'next wraps from the last mark back to the first');
    assert.deepEqual(activeIds(), ['s3']);

    // Tooltip keys come from the live shortcut preferences, so remapping is reflected immediately.
    runtime.unmount();
    const previousRow = harness.shortcutRows.find((row) => row.id === 'nav-history.marks.prev');
    previousRow.binding = { code: 'KeyP', modifiers: ['control', 'alt'] };
    previousRow.keys = ['Ctrl', '+', 'Alt', '+', 'P'];
    previousRow.modified = true;
    mountNavigation(runtime, harness);
    assert.equal(arrow('prev-pinned')[1].title, 'prevPinned (Ctrl+Alt+P)');
    assert.deepEqual(activeIds(), ['s3']);
  } finally {
    runtime.unmount();
  }
});

test('a marked conversation stays highlighted on a full-page plugin and single-pin navigation returns to it', () => {
  resetStorage();
  const runtime = createHookRuntime();
  const harness = applyBundle(undefined, runtime.React);
  try {
    harness.setSessions(['s1', 's2']);
    mountNavigation(runtime, harness);
    const nav = harness.bundleWindow.__dshNavHistory;
    const toggle = shortcut(harness, 'nav-history.marks.toggle');
    const arrow = (action) => findAll(runtime.tree, (node) => node[1]?.['data-dock-action'] === action)[0];
    const activeIds = () => pinnedNodes(runtime.tree)
      .filter((node) => node[1]['data-active'] === 'true')
      .map((node) => node[1]['data-session-mark']);

    toggle.resolve({ region: 'page' }).run();
    assert.deepEqual(pinnedIds(runtime.tree), ['s1']);
    assert.deepEqual(activeIds(), ['s1']);
    assert.equal(arrow('prev-pinned')[1].disabled, true, 'one pin on its own open conversation cannot step further');
    assert.equal(arrow('next-pinned')[1].disabled, true);
    assert.equal(hasClass(findAll(runtime.tree, (node) => hasClass(node, 'dnh-mode-toggle'))[0], 'dnh-mode-toggle'), true);

    // A whole-page plugin is open, but s1 is still the selected workspace conversation behind it.
    harness.ctx.layout.selectPanel('plugins');
    assert.equal(harness.selectionState.panelId, 'plugins');
    assert.deepEqual(pinnedIds(runtime.tree), ['s1']);
    assert.deepEqual(activeIds(), ['s1'], 'the marked conversation stays highlighted on a full-page plugin');
    const chip = pinnedNodes(runtime.tree)[0];
    assert.equal(hasClass(chip, 'dnh-pin-active'), true);
    assert.equal(findAll(chip, (node) => hasClass(node, 'dnh-pin-main'))[0][1]['aria-current'], 'page');
    assert.equal(arrow('prev-pinned')[1].disabled, false, 'from the plugin page a single pin can return to its conversation');
    assert.equal(arrow('next-pinned')[1].disabled, false);
    const beforeReturn = nav.dump();
    assert.equal(beforeReturn.entries.at(-1).panelId, 'plugins');
    assert.equal(beforeReturn.entries.at(-1).sessionId, 's1');

    click(arrow('next-pinned'));
    assert.equal(harness.selectionState.panelId, null, 'stepping to the sole marked conversation closes the plugin page');
    assert.equal(harness.selectionState.sessionId, 's1');
    assert.deepEqual(activeIds(), ['s1']);
    assert.equal(arrow('next-pinned')[1].disabled, true);
    const returned = nav.dump();
    assert.equal(returned.entries.length, beforeReturn.entries.length + 1);
    assert.equal(returned.entries.at(-1).panelId, null);
    assert.equal(returned.entries.at(-1).sessionId, 's1');
    const afterReturn = returned.entries.length;
    previousArrowDisabled(arrow('prev-pinned'));
    function previousArrowDisabled(button) {
      assert.equal(button[1].disabled, true, 'already on the only marked conversation, another step is a no-op');
      click(button);
      assert.equal(nav.dump().entries.length, afterReturn, 'a disabled-looking single-pin no-op never grows history');
    }

    // From an unmarked conversation there is no highlight, and the arrows enter the marked cycle.
    nav.openSession('s2');
    assert.equal(harness.selectionState.sessionId, 's2');
    assert.deepEqual(activeIds(), []);
    assert.equal(arrow('prev-pinned')[1].disabled, false);
    click(findAll(runtime.tree, (node) => node[1]?.['data-dock-action'] === 'prev-pinned')[0]);
    assert.equal(harness.selectionState.sessionId, 's1');
    assert.deepEqual(activeIds(), ['s1']);
  } finally {
    runtime.unmount();
  }
});

test('bar height and font size controls update the live bar appearance and persist', () => {
  resetStorage();
  const runtime = createHookRuntime();
  const harness = applyBundle(undefined, runtime.React);
  try {
    mountNavigation(runtime, harness);
    const nav = harness.bundleWindow.__dshNavHistory;
    const bar = () => findAll(runtime.tree, (node) => hasClass(node, 'dnh-bar'))[0];
    assert.equal(bar()[1].style['--dnh-bar-height'], '30px');
    assert.equal(bar()[1].style['--dnh-bar-font-size'], '11.5px');

    mountToolSettings(runtime, harness, 'nav-history');
    const ranges = () => findAll(runtime.tree, (node) => node[0] === 'input' && node[1]?.type === 'range')
      .map((node) => node[1]);
    let controls = ranges();
    const height = () => controls.find((props) => props.min === 28 && props.max === 48);
    const font = () => controls.find((props) => props.min === 10 && props.max === 18);
    assert.equal(controls.length, 3, 'entry width, bar height and font size are adjustable');
    assert.ok(height(), 'height slider exposes the supported range');
    assert.ok(font(), 'font-size slider exposes the supported range');
    assert.equal(height().step, 1);
    assert.equal(height().value, 30);
    assert.equal(font().step, 0.5);
    assert.equal(font().value, 11.5);
    assert.ok(controls.some((props) => props.min === 64 && props.max === 320 && props.value === 160));

    height().onChange({ target: { value: '44' } });
    controls = ranges();
    assert.equal(height().value, 44);
    assert.equal(nav.dump().barHeight, 44);
    assert.equal(JSON.parse(storage.get('dsh.nav-history.settings.v1')).barHeight, 44);

    font().onChange({ target: { value: '16.5' } });
    controls = ranges();
    assert.equal(font().value, 16.5);
    assert.equal(nav.dump().barFontSize, 16.5);
    assert.deepEqual(JSON.parse(storage.get('dsh.nav-history.settings.v1')), {
      maxVisible: 3, entryWidth: 160, barHeight: 44, barFontSize: 16.5,
    });

    // The bottom bar consumes the values as CSS custom properties.
    mountNavigation(runtime, harness);
    assert.equal(bar()[1].style['--dnh-bar-height'], '44px');
    assert.equal(bar()[1].style['--dnh-bar-font-size'], '16.5px');
    assert.ok(findAll(runtime.tree, (node) => hasClass(node, 'dnh-hist-dock')).length === 1,
      'the history dock remains mounted with its positioning hook');

    // Reset returns both new controls and the live bar to their defaults.
    mountToolSettings(runtime, harness, 'nav-history');
    controls = ranges();
    const reset = findAll(runtime.tree, (node) => node[0] === 'button' && node[2] === 'config.reset')[0];
    assert.ok(reset);
    reset[1].onClick();
    controls = ranges();
    assert.equal(height().value, 30);
    assert.equal(font().value, 11.5);
    assert.deepEqual(nav.dump().barHeight, 30);
    assert.deepEqual(nav.dump().barFontSize, 11.5);
    assert.deepEqual(JSON.parse(storage.get('dsh.nav-history.settings.v1')), {
      maxVisible: 3, entryWidth: 160, barHeight: 30, barFontSize: 11.5,
    });
  } finally {
    runtime.unmount();
  }
});

test('saved marks remain loaded in their saved order and the mark settings stay available', () => {
  resetStorage();
  storage.set(MARKS_STORAGE_KEY, JSON.stringify({ version: 1, ids: ['s3', 's1', 's2'], showRowButton: true }));
  const runtime = createHookRuntime();
  const harness = applyBundle(undefined, runtime.React);
  try {
    mountNavigation(runtime, harness);
    assert.deepEqual(harness.bundleWindow.__dshNavHistory.marks.dump().ids, ['s3', 's1', 's2']);
    assert.deepEqual(pinnedIds(runtime.tree), ['s3', 's1', 's2'], 'previously saved marks appear on the dock without re-marking');
  } finally {
    runtime.unmount();
  }

  resetStorage();
  const settingsHarness = applyBundle();
  const config = settingsHarness.registeredSlots.find((item) => item.options.name === 'plugins.bundle.config');
  const page = config.component({ view: 'page', initialView: { kind: 'tool', id: 'session-marks' } });
  const settingsNode = findAll(
    page,
    (node) => typeof node[0] === 'function' && node[1] && node[1].toolId === 'session-marks',
  )[0];
  const settings = renderNode(settingsNode);
  const chips = findAll(settings, (node) => node[1]?.['data-shortcut-id']);
  assert.deepEqual(chips.map((node) => node[1]['data-shortcut-id']), [
    'nav-history.marks.toggle', 'nav-history.marks.attention', 'nav-history.marks.bar-mode',
  ]);
  const labels = findAll(settings, (node) => node[1] && node[1].className === 'dnt-label').map((node) => node[2]);
  assert.ok(labels.includes('shortcut.toggle'));
  assert.ok(labels.includes('shortcut.attention'));
  assert.ok(labels.includes('shortcut.barMode'));
  assert.ok(labels.includes('config.showRowButton'));

  const switches = findAll(settings, (node) => typeof node[0] === 'function' && node[1] && node[1].onChange && node[1].label);
  assert.equal(switches.length, 1, 'the row hover-flag visibility switch remains');
  const rowSwitch = renderNode(switches[0]);
  assert.equal(rowSwitch[1]['aria-checked'], true);
  rowSwitch[1].onClick();
  assert.equal(JSON.parse(storage.get(MARKS_STORAGE_KEY)).showRowButton, false);
  const rowSlot = settingsHarness.registeredSlots.find((item) => item.options.name === 'sidebar.workspaces.session.row.action');
  assert.equal(renderComponent(rowSlot.component, { sessionId: 's1' }), null, 'the hover flag can still be hidden');
});
