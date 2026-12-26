// The floating history control belongs to the conversation column, not the
// viewport's left edge: a native sidebar or a fixed overlay sidebar can occupy
// that edge. Measure the host's main column and keep the HUD at its lower-left
// corner, re-measuring while sidebars open, close, resize, or slide.

import { barOwnerDocument, barView, barReadRect, barColumn } from './insets.js';

const HUD_POSITION_GAP = 12;
const HUD_POSITION_MIN_TOP = 48;
const HUD_POSITION_SETTLE_MS = 450;
const HUD_POSITION_SETTLE_FRAMES = 30;
const HUD_POSITION_MUTATION_GAP_MS = 120;
const HUD_POSITION_BURST_GAP_MS = 800;
const HUD_POSITION_ATTRIBUTE_FILTER = [
  'class',
  'data-left',
  'data-sidebar-collapsed',
  'data-sidebar-drawer',
  'data-animating',
];

/** One measurement pass; null means the host column is not available yet. */
function measureHudPosition(hud) {
  if (!hud) return null;
  const doc = barOwnerDocument(hud);
  if (!doc) return null;
  const view = barView(doc);
  if (!view) return null;
  const column = barReadRect(barColumn(doc, hud));
  if (column === null) return null;
  const root = doc.documentElement || null;
  const viewportWidth = Number(view.innerWidth) || Number(root && root.clientWidth) || 0;
  const viewportHeight = Number(view.innerHeight) || Number(root && root.clientHeight) || 0;
  if (!(viewportWidth > 0) || !(viewportHeight > 0)) return null;
  const left = Math.max(HUD_POSITION_GAP, column.left + HUD_POSITION_GAP);
  const top = Math.max(HUD_POSITION_MIN_TOP, column.top + HUD_POSITION_GAP);
  const bottom = Math.max(HUD_POSITION_GAP, viewportHeight - column.bottom + HUD_POSITION_GAP);
  return { left: Math.round(left), top: Math.round(top), bottom: Math.round(bottom) };
}

function hudWriteVariable(style, name, value) {
  try {
    if (value === null) {
      if (typeof style.removeProperty !== 'function') return;
      if (typeof style.getPropertyValue === 'function' && style.getPropertyValue(name) === '') return;
      style.removeProperty(name);
      return;
    }
    const next = `${value}px`;
    if (typeof style.getPropertyValue === 'function' && style.getPropertyValue(name) === next) return;
    if (typeof style.setProperty === 'function') style.setProperty(name, next);
  } catch (error) {
    // Best effort: CSS fallbacks keep the HUD reachable if styling fails.
  }
}

function hudWritePosition(hud, position) {
  const style = hud && hud.style;
  if (!style) return;
  hudWriteVariable(style, '--dnh-hud-left', position ? position.left : null);
  hudWriteVariable(style, '--dnh-hud-top', position ? position.top : null);
  hudWriteVariable(style, '--dnh-hud-bottom', position ? position.bottom : null);
}

/** Keep the HUD anchored to the host's main column while mounted. */
function installHudPosition(hud) {
  const noop = () => {};
  if (!hud) return noop;
  const doc = barOwnerDocument(hud);
  if (!doc) return noop;
  const view = barView(doc);
  if (!view) return noop;

  const raf = typeof view.requestAnimationFrame === 'function'
    ? view.requestAnimationFrame.bind(view)
    : (callback) => setTimeout(callback, 16);
  const cancel = typeof view.cancelAnimationFrame === 'function'
    ? view.cancelAnimationFrame.bind(view)
    : (id) => clearTimeout(id);

  let stopped = false;
  let frame = null;
  let pending = false;
  let watchedColumn = null;
  let resizeObserver = null;
  let mutationObserver = null;
  let lastPosition = null;
  let lastMutationAt = 0;
  let lastBurstAt = 0;
  let burstUntil = 0;
  let burstFrames = 0;
  let burstFrame = null;
  let trailingTimer = null;

  const flush = () => {
    if (stopped) return;
    const column = barColumn(doc, hud);
    if (column !== watchedColumn) {
      watchedColumn = column;
      if (resizeObserver) {
        try {
          resizeObserver.disconnect();
        } catch (error) {
          // ignore
        }
        resizeObserver = null;
      }
      const ResizeCtor = typeof ResizeObserver !== 'undefined'
        ? ResizeObserver
        : (view && typeof view.ResizeObserver === 'function' ? view.ResizeObserver : null);
      if (ResizeCtor) {
        try {
          resizeObserver = new ResizeCtor(() => schedule());
          resizeObserver.observe(hud);
          if (column) resizeObserver.observe(column);
        } catch (error) {
          resizeObserver = null;
        }
      }
    }
    const position = measureHudPosition(hud);
    const changed = lastPosition !== null && (
      position === null
        ? true
        : position.left !== lastPosition.left
          || position.top !== lastPosition.top
          || position.bottom !== lastPosition.bottom
    );
    lastPosition = position;
    hudWritePosition(hud, position);
    if (changed) armSettle(false);
  };

  const schedule = () => {
    if (stopped || pending) return;
    pending = true;
    const run = () => {
      pending = false;
      frame = null;
      flush();
    };
    try {
      frame = raf(run);
    } catch (error) {
      pending = false;
      frame = null;
    }
  };

  const armSettle = (fromMutation) => {
    const now = Date.now();
    if (stopped || now < burstUntil) return;
    if (fromMutation && now - lastBurstAt < HUD_POSITION_BURST_GAP_MS) return;
    lastBurstAt = now;
    burstUntil = now + HUD_POSITION_SETTLE_MS;
    burstFrames = 0;
    const tick = () => {
      burstFrame = null;
      if (stopped || burstFrames >= HUD_POSITION_SETTLE_FRAMES || Date.now() >= burstUntil) return;
      burstFrames += 1;
      flush();
      try {
        burstFrame = raf(tick);
      } catch (error) {
        burstFrame = null;
      }
    };
    try {
      burstFrame = raf(tick);
    } catch (error) {
      burstFrame = null;
    }
  };

  const measureAfterMutation = () => {
    lastMutationAt = Date.now();
    schedule();
    armSettle(true);
  };

  const onMutation = () => {
    if (stopped) return;
    const now = Date.now();
    if (now - lastMutationAt >= HUD_POSITION_MUTATION_GAP_MS) {
      measureAfterMutation();
      return;
    }
    if (trailingTimer === null && typeof setTimeout === 'function') {
      trailingTimer = setTimeout(() => {
        trailingTimer = null;
        if (stopped) return;
        measureAfterMutation();
      }, HUD_POSITION_MUTATION_GAP_MS);
      return;
    }
    schedule();
  };

  if (typeof view.addEventListener === 'function') {
    try {
      view.addEventListener('resize', schedule);
    } catch (error) {
      // ignore
    }
  }

  const MutationCtor = typeof MutationObserver !== 'undefined'
    ? MutationObserver
    : (view && typeof view.MutationObserver === 'function' ? view.MutationObserver : null);
  const mutationTarget = doc.documentElement || doc.body || null;
  if (MutationCtor && mutationTarget) {
    try {
      mutationObserver = new MutationCtor(onMutation);
      mutationObserver.observe(mutationTarget, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: HUD_POSITION_ATTRIBUTE_FILTER,
      });
    } catch (error) {
      mutationObserver = null;
    }
  }

  schedule();

  return () => {
    stopped = true;
    if (frame !== null) {
      try {
        cancel(frame);
      } catch (error) {
        // ignore
      }
      frame = null;
    }
    if (burstFrame !== null) {
      try {
        cancel(burstFrame);
      } catch (error) {
        // ignore
      }
      burstFrame = null;
    }
    if (trailingTimer !== null && typeof clearTimeout === 'function') {
      try {
        clearTimeout(trailingTimer);
      } catch (error) {
        // ignore
      }
      trailingTimer = null;
    }
    if (resizeObserver) {
      try {
        resizeObserver.disconnect();
      } catch (error) {
        // ignore
      }
      resizeObserver = null;
    }
    if (mutationObserver) {
      try {
        mutationObserver.disconnect();
      } catch (error) {
        // ignore
      }
      mutationObserver = null;
    }
    if (typeof view.removeEventListener === 'function') {
      try {
        view.removeEventListener('resize', schedule);
      } catch (error) {
        // ignore
      }
    }
  };
}

export { HUD_POSITION_GAP, measureHudPosition, installHudPosition };
