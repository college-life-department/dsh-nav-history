import assert from 'node:assert/strict';
import test from 'node:test';
import { HUD_POSITION_GAP, installHudPosition, measureHudPosition } from '../src/hud-position.js';

function rect(left, top, right, bottom) {
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}

function makeStyle() {
  const values = new Map();
  return {
    values,
    getPropertyValue: (key) => (values.has(key) ? values.get(key) : ''),
    setProperty: (key, value) => values.set(key, String(value)),
    removeProperty: (key) => values.delete(key),
  };
}

function setup(initialRect, { width = 1440, height = 900 } = {}) {
  let columnRect = initialRect;
  const queue = [];
  const cancelled = new Set();
  const listeners = new Map();
  let nextId = 1;
  const doc = { defaultView: null, documentElement: { clientWidth: width, clientHeight: height } };
  doc.querySelector = (selector) => (selector === '[class*="_centerCol"]' && columnRect ? { getBoundingClientRect: () => columnRect } : null);
  const view = {
    innerWidth: width,
    innerHeight: height,
    addEventListener: (name, callback) => listeners.set(name, callback),
    removeEventListener: (name, callback) => {
      if (listeners.get(name) === callback) listeners.delete(name);
    },
    requestAnimationFrame: (callback) => {
      const id = nextId++;
      queue.push({ id, callback });
      return id;
    },
    cancelAnimationFrame: (id) => { cancelled.add(id); },
  };
  doc.defaultView = view;
  const hud = { ownerDocument: doc, style: makeStyle(), getBoundingClientRect: () => rect(0, 0, 40, 30) };
  return {
    doc,
    hud,
    view,
    queue,
    listeners,
    setColumn(next) { columnRect = next; },
    drain() {
      for (let guard = 0; queue.length > 0 && guard < 200; guard += 1) {
        const entry = queue.shift();
        if (!cancelled.has(entry.id)) entry.callback();
      }
      assert.ok(queue.length === 0, 'animation frame callbacks settle');
    },
  };
}

test('the history dock sits at the measured main column lower-left corner', () => {
  assert.equal(HUD_POSITION_GAP, 12);
  assert.equal(measureHudPosition(null), null);
  const centered = setup(rect(260, 60, 1200, 860));
  assert.deepEqual(measureHudPosition(centered.hud), { left: 272, top: 72, bottom: 52 });
  centered.setColumn(rect(0, 0, 1440, 860));
  assert.deepEqual(measureHudPosition(centered.hud), { left: 12, top: 48, bottom: 52 },
    'with the sidebar closed the dock moves left but stays above the bottom bar');
  centered.setColumn(rect(88, 0, 1440, 860));
  assert.deepEqual(measureHudPosition(centered.hud), { left: 100, top: 48, bottom: 52 });
  centered.setColumn(rect(-40, 4, 900, 950));
  assert.deepEqual(measureHudPosition(centered.hud), { left: 12, top: 48, bottom: 12 }, 'offsets stay inside the viewport');
});

test('a missing, hidden or unmeasured column cannot place the dock', () => {
  const missing = setup(null);
  assert.equal(measureHudPosition(missing.hud), null);
  assert.equal(measureHudPosition({ ownerDocument: { defaultView: missing.view }, style: makeStyle() }), null);
  for (const hidden of [rect(0, 0, 0, 0), rect(100, 100, 100, 400)]) {
    const hiddenColumn = setup(hidden);
    assert.equal(measureHudPosition(hiddenColumn.hud), null);
  }
  const viewportless = setup(rect(260, 60, 1200, 860), { width: 0, height: 0 });
  viewportless.view.innerWidth = 0;
  viewportless.view.innerHeight = 0;
  viewportless.doc.documentElement.clientWidth = 0;
  viewportless.doc.documentElement.clientHeight = 0;
  assert.equal(measureHudPosition(viewportless.hud), null);
});

test('the installed dock follows sidebar changes, column resizes and removal, then cleans up', async () => {
  const fixture = setup(rect(260, 60, 1200, 860));
  const originalMutationObserver = globalThis.MutationObserver;
  const originalResizeObserver = globalThis.ResizeObserver;
  let mutationCallback = null;
  let mutationOptions = null;
  let mutationTarget = null;
  let observerDisposed = 0;
  let resizeCallback = null;
  const observed = [];
  class FakeMutationObserver {
    constructor(callback) { mutationCallback = callback; }
    observe(target, options) { mutationTarget = target; mutationOptions = options; }
    disconnect() { observerDisposed += 1; }
  }
  class FakeResizeObserver {
    constructor(callback) { resizeCallback = callback; }
    observe(target) { observed.push(target); }
    disconnect() {}
  }
  globalThis.MutationObserver = FakeMutationObserver;
  globalThis.ResizeObserver = FakeResizeObserver;
  try {
    const dispose = installHudPosition(fixture.hud);
    assert.equal(typeof dispose, 'function');
    fixture.drain();
    assert.equal(fixture.hud.style.getPropertyValue('--dnh-hud-left'), '272px');
    assert.equal(fixture.hud.style.getPropertyValue('--dnh-hud-top'), '72px');
    assert.equal(fixture.hud.style.getPropertyValue('--dnh-hud-bottom'), '52px');
    assert.equal(mutationTarget, fixture.doc.documentElement);
    assert.equal(mutationOptions.subtree, true);
    assert.equal(mutationOptions.childList, true);
    assert.equal(mutationOptions.attributes, true);
    assert.ok(mutationOptions.attributeFilter.includes('class'), 'sidebar toggle classes are observed');
    assert.equal(observed.length, 2, 'both the dock and the main column can resize');

    // A class mutation while the overlay sidebar slides open triggers a re-measure.
    fixture.setColumn(rect(88, 60, 1200, 860));
    mutationCallback([{ type: 'attributes' }]);
    fixture.drain();
    assert.equal(fixture.hud.style.getPropertyValue('--dnh-hud-left'), '100px');
    assert.equal(fixture.listeners.has('resize'), true);

    // The column's own ResizeObserver also moves the dock without a host class change.
    fixture.setColumn(rect(0, 60, 1200, 860));
    resizeCallback();
    fixture.drain();
    assert.equal(fixture.hud.style.getPropertyValue('--dnh-hud-left'), '12px');

    // A page resize listener handles viewport height changes as well.
    fixture.view.innerHeight = 930;
    fixture.listeners.get('resize')();
    fixture.drain();
    assert.equal(fixture.hud.style.getPropertyValue('--dnh-hud-bottom'), '82px');

    // A host re-render can replace the column; removal falls back to CSS defaults.
    fixture.setColumn(null);
    mutationCallback([{ type: 'childList' }]);
    await new Promise((resolve) => setTimeout(resolve, 160));
    fixture.drain();
    assert.equal(fixture.hud.style.getPropertyValue('--dnh-hud-left'), '');
    assert.equal(fixture.hud.style.getPropertyValue('--dnh-hud-top'), '');
    assert.equal(fixture.hud.style.getPropertyValue('--dnh-hud-bottom'), '');
    fixture.setColumn(rect(300, 60, 1200, 860));
    resizeCallback();
    fixture.drain();
    assert.equal(fixture.hud.style.getPropertyValue('--dnh-hud-left'), '312px');

    // A queued frame is cancelled and no observer or listener survives disposal.
    fixture.setColumn(rect(400, 60, 1200, 860));
    fixture.listeners.get('resize')();
    assert.ok(fixture.queue.length > 0);
    const beforeDispose = fixture.hud.style.getPropertyValue('--dnh-hud-left');
    dispose();
    fixture.drain();
    assert.equal(fixture.hud.style.getPropertyValue('--dnh-hud-left'), beforeDispose);
    assert.equal(observerDisposed, 1);
    assert.equal(fixture.listeners.has('resize'), false);
    mutationCallback([]);
    resizeCallback();
    assert.equal(fixture.queue.length, 0, 'disposed observers schedule no more work');
  } finally {
    if (originalMutationObserver === undefined) delete globalThis.MutationObserver;
    else globalThis.MutationObserver = originalMutationObserver;
    if (originalResizeObserver === undefined) delete globalThis.ResizeObserver;
    else globalThis.ResizeObserver = originalResizeObserver;
  }
});

test('installation without a document or window is a harmless no-op', () => {
  for (const value of [null, {}, { ownerDocument: {} }]) {
    const dispose = installHudPosition(value);
    assert.equal(typeof dispose, 'function');
    dispose();
  }
});
