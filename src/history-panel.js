/**
 * The full browse-history list and its small flag toggle. The bottom bar
 * belongs to pinned conversations; this dock is the only place that lists
 * every recorded stop, including entries behind the current cursor.
 */

function createHistoryPanel(options) {
  const opts = options || {};
  const controller = opts.controller || opts.nav || null;
  const listeners = new Set();
  let open = false;

  function notify() {
    for (const listener of [...listeners]) {
      try {
        listener();
      } catch (error) {
        // one broken subscriber must not keep the panel from closing
      }
    }
  }

  function setOpen(next) {
    const value = next === true;
    if (open === value) return false;
    open = value;
    notify();
    return true;
  }

  return {
    controller,
    isOpen: () => open,
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!open),
    subscribe(listener) {
      if (typeof listener !== 'function') return () => {};
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose() {
      open = false;
      listeners.clear();
    },
  };
}

function createHistoryHud(React, nav, marks, panel, t, preferences, barMode) {
  const h = React.createElement;
  const useLayoutEffect = React.useLayoutEffect ?? React.useEffect;
  const label = (key) => (typeof t === 'function' ? t(key) : key);
  const flagIcon = (key) => h('svg', {
    key,
    className: 'smk-attn-muted-icon dnh-hist-flag',
    viewBox: '0 0 16 16',
    width: 14,
    height: 14,
    fill: 'none',
    'aria-hidden': 'true',
    focusable: 'false',
  }, [
    h('path', { key: 'stem', d: 'M3.8 2.2v11.6', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' }),
    h('path', { key: 'cloth', d: 'M3.8 3.2h7.8L10 5.7l1.6 2.6H3.8', stroke: 'currentColor', strokeWidth: 1.4, strokeLinejoin: 'round' }),
  ]);
  const kindIcon = (kind, key) => h('svg', {
    key,
    className: `dnh-hist-kind${kind === 'panel' ? ' is-panel' : ''}`,
    viewBox: '0 0 16 16',
    width: 14,
    height: 14,
    fill: 'none',
    'aria-hidden': 'true',
    focusable: 'false',
  }, kind === 'panel'
    ? [
      h('rect', { key: 'frame', x: 2.5, y: 2.8, width: 11, height: 10.4, rx: 1.7, stroke: 'currentColor', strokeWidth: 1.3 }),
      h('path', { key: 'bar', d: 'M2.8 5.8h10.4', stroke: 'currentColor', strokeWidth: 1.3 }),
      h('path', { key: 'dots', d: 'M4.5 4.35h.1M6.2 4.35h.1', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' }),
    ]
    : [
      h('path', { key: 'bubble', d: 'M3.2 3.4h9.6c.5 0 .9.4.9.9v5.1c0 .5-.4.9-.9.9H7.4L4.2 12.8v-2.5h-1c-.5 0-.9-.4-.9-.9V4.3c0-.5.4-.9.9-.9Z', stroke: 'currentColor', strokeWidth: 1.3, strokeLinejoin: 'round' }),
      h('path', { key: 'lines', d: 'M5 6h6M5 8.1h3.6', stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round' }),
    ]);
  const modeIcon = (key) => h('svg', {
    key,
    className: 'smk-attn-muted-icon dnh-mode-icon',
    viewBox: '0 0 16 16',
    width: 14,
    height: 14,
    fill: 'none',
    'aria-hidden': 'true',
    focusable: 'false',
  }, [
    h('path', { key: 'top', d: 'M2.5 4.5h10.5M2.5 11.5h10.5', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' }),
    h('circle', { key: 'top-knob', cx: 5.5, cy: 4.5, r: 1.6, fill: 'currentColor' }),
    h('circle', { key: 'bottom-knob', cx: 10.5, cy: 11.5, r: 1.6, fill: 'currentColor' }),
  ]);

  return function HistoryHud() {
    const [, bump] = React.useState(0);
    const rootRef = React.useRef(null);
    const panelRef = React.useRef(null);
    const toggleRef = React.useRef(null);
    const activeRef = React.useRef(null);
    const previousFocus = React.useRef(null);

    React.useEffect(() => {
      let alive = true;
      const refresh = () => {
        if (alive) bump((value) => value + 1);
      };
      const disposers = [
        panel.subscribe(refresh),
        nav.subscribe(refresh),
        marks?.subscribe?.(refresh),
        preferences?.subscribe?.(refresh),
        barMode?.subscribe?.(refresh),
      ].filter((dispose) => typeof dispose === 'function');
      return () => {
        alive = false;
        for (const dispose of disposers) {
          try {
            dispose();
          } catch (error) {
            // ignore
          }
        }
      };
    }, []);

    // Position is measured against the live conversation column, not guessed
    // from window width, so native/drawer sidebars and their slide animations
    // all move the HUD to the same lower-left corner as the column.
    useLayoutEffect(() => {
      return installHudPosition(rootRef.current);
    }, []);

    const open = panel.isOpen();
    const snapshot = nav.getSnapshot();
    const history = Array.isArray(snapshot.history) ? snapshot.history : [];
    const anchor = marks?.getSnapshot?.()?.anchor === 'top' ? 'top' : 'bottom';
    const historyDock = Boolean(barMode && typeof barMode.isHistory === 'function' && barMode.isHistory());
    const modeTitle = label(historyDock ? 'barMode.toPinned' : 'barMode.toHistory');
    const modeLabel = label('barMode.label');
    const entry = preferences?.entry?.(SM_ATTENTION_ID);
    const keys = entry?.available && !entry.issue && !entry.conflicts?.length ? shortcutKeyText(entry) : '';
    const title = keys ? `${label('history.title')} (${keys})` : label('history.title');
    const position = history.length > 0 ? `${snapshot.index + 1}/${history.length}` : '0/0';

    useLayoutEffect(() => {
      if (!open) return undefined;
      const root = rootRef.current;
      const doc = root?.ownerDocument || (typeof document !== 'undefined' ? document : null);
      const active = doc?.activeElement || null;
      const body = doc?.body || null;
      // The flag and its sibling controls are hidden while the list is open,
      // so the focused trigger may already have fallen back to <body>.
      previousFocus.current = active && active !== body && active.isConnected !== false
        ? active
        : toggleRef.current;
      const focusable = activeRef.current || panelRef.current;
      try {
        focusable?.focus?.({ preventScroll: true });
        activeRef.current?.scrollIntoView?.({ block: 'nearest' });
      } catch (error) {
        // focus is a nicety; the list still works with the pointer
      }
      return () => {
        const saved = previousFocus.current;
        previousFocus.current = null;
        const current = doc?.activeElement || null;
        const insideRoot = Boolean(root && current && typeof root.contains === 'function' && root.contains(current));
        const focusLost = !current || current === body || current.isConnected === false || insideRoot;
        // An outside click has already focused its own target; leave it there.
        if (!focusLost) return;
        const previous = saved && saved !== body && saved.isConnected !== false ? saved : toggleRef.current;
        try {
          previous?.focus?.({ preventScroll: true });
        } catch (error) {
          // ignore
        }
      };
    }, [open]);

    React.useEffect(() => {
      if (!open || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return undefined;
      const outside = (event) => {
        const root = rootRef.current;
        const target = event && event.target;
        if (root && target && typeof root.contains === 'function' && root.contains(target)) return;
        panel.close();
      };
      const onKey = (event) => {
        if (!event || event.key !== 'Escape' || event.defaultPrevented) return;
        event.preventDefault?.();
        event.stopPropagation?.();
        panel.close();
      };
      document.addEventListener('pointerdown', outside, true);
      document.addEventListener('keydown', onKey, true);
      return () => {
        document.removeEventListener('pointerdown', outside, true);
        document.removeEventListener('keydown', onKey, true);
      };
    }, [open]);

    const moveFocus = (event) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const steps = { ArrowUp: -1, ArrowDown: 1 };
      const step = steps[event.key];
      const buttons = event.currentTarget && typeof event.currentTarget.querySelectorAll === 'function'
        ? Array.from(event.currentTarget.querySelectorAll('[data-history-index]'))
        : [];
      if (buttons.length === 0) return;
      const focused = event.target?.closest?.('[data-history-index]') || event.target;
      let at = buttons.indexOf(focused);
      if (at < 0) at = buttons.indexOf(event.target);
      let next = null;
      if (typeof step === 'number') next = buttons[(Math.max(0, at) + step + buttons.length) % buttons.length];
      else if (event.key === 'Home') next = buttons[0];
      else if (event.key === 'End') next = buttons[buttons.length - 1];
      if (!next) return;
      event.preventDefault?.();
      event.stopPropagation?.();
      next.focus?.();
    };

    const toggle = h('button', {
      key: 'toggle',
      ref: toggleRef,
      type: 'button',
      className: 'smk-attn-toggle smk-attn-toggle-muted dnh-hist-toggle',
      style: open ? { display: 'none' } : undefined,
      'data-muted': 'true',
      title,
      'aria-label': title,
      'aria-haspopup': 'dialog',
      'aria-expanded': open,
      onClick: () => panel.toggle(),
    }, flagIcon('flag'));
    const modeButton = barMode ? h('button', {
      key: 'mode',
      type: 'button',
      className: 'smk-attn-toggle smk-attn-toggle-muted dnh-mode-toggle',
      title: modeTitle,
      'aria-label': modeLabel,
      'aria-pressed': historyDock,
      'data-bar-mode': historyDock ? 'history' : 'pinned',
      onClick: () => barMode.toggle(),
    }, modeIcon('mode')) : null;
    const actions = h('div', {
      key: 'actions',
      className: 'dnh-hist-actions',
      style: open ? { display: 'none' } : undefined,
    }, [toggle, modeButton]);
    const list = open ? h('div', {
      key: 'panel',
      ref: panelRef,
      className: 'smk-attn-panel dnh-hist-panel',
      tabIndex: -1,
      role: 'dialog',
      'aria-label': label('history.title'),
      'data-shortcut-modal': SM_ATTENTION_ID,
      'data-dsh-nav-history': 'attention-list',
      'data-panel-kind': 'history',
      onBlur: (event) => {
        const next = event.relatedTarget;
        if (!next || event.currentTarget.contains?.(next)) return;
        panel.close();
      },
    }, [
      h('div', { key: 'head', className: 'dnh-hist-head' },
        h('span', { key: 'title', className: 'dnh-hist-title' }, label('history.title')),
        h('span', { key: 'count', className: 'dnh-hist-count', 'aria-hidden': 'true' }, position),
      ),
      history.length > 0
        ? h('div', {
          key: 'list',
          className: 'dnh-hist-list',
          role: 'listbox',
          'aria-label': label('history.title'),
          onKeyDown: moveFocus,
        }, ...history.map((item) => {
          const text = item.label || label('history.emptyLabel');
          return h('button', {
            key: `history-${item.index}-${item.at}`,
            type: 'button',
            role: 'option',
            ref: item.active ? (node) => { activeRef.current = node; } : undefined,
            className: `dnh-hist-item${item.active ? ' is-active' : ''}${item.kind === 'panel' ? ' is-panel' : ''}`,
            'aria-selected': item.active,
            'aria-current': item.active ? 'page' : undefined,
            'data-history-index': item.index,
            'data-entry-kind': item.kind,
            title: item.active ? `${text} · ${label('history.current')}` : text,
            onClick: () => {
              if (!item.active) nav.jumpTo(item.index);
              panel.close();
            },
          }, kindIcon(item.kind, 'kind'), h('span', { key: 'label', className: 'dnh-hist-label' }, text));
        }))
        : h('div', { key: 'empty', className: 'dnh-hist-empty' }, label('history.empty')),
    ]) : null;

    return h('div', {
      ref: rootRef,
      className: 'smk-attn dnh-hist-dock',
      'data-anchor': anchor,
      'data-open': open ? 'true' : 'false',
      'data-dsh-nav-history': 'history-hud',
    }, [actions, list]);
  };
}

export { createHistoryPanel, createHistoryHud };
