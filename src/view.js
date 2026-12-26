import {
  BAR_FONT_SIZE_STEP,
  BAR_HEIGHT_STEP,
  COMMAND_IDS,
  DEFAULT_BAR_FONT_SIZE,
  DEFAULT_BAR_HEIGHT,
  DEFAULT_ENTRY_WIDTH,
  DEFAULT_VISIBLE,
  MAX_BAR_FONT_SIZE,
  MAX_BAR_HEIGHT,
  MAX_ENTRY_WIDTH,
  MAX_VISIBLE,
  MIN_BAR_FONT_SIZE,
  MIN_BAR_HEIGHT,
  MIN_ENTRY_WIDTH,
  MIN_VISIBLE,
  WIDTH_STEP,
} from './constants.js';
import { installBarInsets } from './insets.js';
import { formatText } from './toolset/routing.js';
import { settingsSection, settingsField } from './toolset/settings.js';
import { shortcutKeyText, useShortcutEditor } from './toolset/shortcut-editor.js';
import { SM_NEXT_PINNED_ID, SM_PREV_PINNED_ID } from './session-marks/constants.js';

export function createBasicSettings(React, t) {
  const h = React.createElement;
  return function BasicSettings(props) {
    const editor = useShortcutEditor(React, props.shortcutPreferences, undefined, t);
    const hint = `${t('keys.hint')} ${t('keys.messageHint')}`;
    return h('div', { className: 'dnt-settings' },
      settingsSection(h, 'keys', t('config.groupShortcuts'), hint,
        editor.row(COMMAND_IDS.prevMessage, t('prevMessage')),
        editor.row(COMMAND_IDS.nextMessage, t('nextMessage')),
        editor.row(COMMAND_IDS.prevSession, t('prevSession')),
        editor.row(COMMAND_IDS.nextSession, t('nextSession')),
        editor.row(COMMAND_IDS.focusInput, t('focusInput')),
      ),
    );
  };
}

/**
 * Body of the "navigation history" tool page inside the toolset card. The card
 * owns the page header (title, description, status, switch), so this component
 * only renders the settings themselves; the outer card markup lives in
 * `src/toolset/view.js`, which is also what keeps this module testable.
 */
function createNavHistorySettings(React, controller, fallbackT) {
  const h = React.createElement;
  return function NavHistorySettings(props) {
    const t = props && typeof props.t === 'function' ? props.t : fallbackT;
    const editor = useShortcutEditor(React, props?.shortcutPreferences, props?.shortcutDisabledHint, t);
    const [maxVisible, setMaxVisible] = React.useState(controller.getMaxVisible());
    const [entryWidth, setEntryWidth] = React.useState(controller.getEntryWidth());
    const [barHeight, setBarHeight] = React.useState(controller.getBarHeight());
    const [barFontSize, setBarFontSize] = React.useState(controller.getBarFontSize());
    React.useEffect(() => {
      let alive = true;
      const sync = () => {
        if (!alive) return;
        setMaxVisible(controller.getMaxVisible());
        setEntryWidth(controller.getEntryWidth());
        setBarHeight(controller.getBarHeight());
        setBarFontSize(controller.getBarFontSize());
      };
      const off = controller.subscribe(sync);
      sync();
      return () => {
        alive = false;
        off();
      };
    }, []);

    const visibleLabel = t('config.maxVisible');
    const choices = [];
    for (let value = MIN_VISIBLE; value <= MAX_VISIBLE; value += 1) {
      choices.push(h('button', {
        key: value,
        type: 'button',
        className: 'dnt-segment',
        role: 'radio',
        'aria-checked': value === maxVisible,
        tabIndex: value === maxVisible ? 0 : -1,
        onClick: () => controller.setMaxVisible(value),
      }, String(value)));
    }
    const visibleControl = h('div', {
      className: 'dnt-segments', role: 'radiogroup', 'aria-label': visibleLabel,
      onKeyDown: (event) => {
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const steps = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };
        const step = steps[event.key];
        if (typeof step !== 'number') return;
        const radios = Array.from(event.currentTarget.children);
        const index = radios.indexOf(event.target);
        if (index === -1) return;
        event.preventDefault();
        event.stopPropagation();
        const next = radios[(index + step + radios.length) % radios.length];
        next.focus();
        next.click();
      },
    }, ...choices);

    const widthLabel = t('config.entryWidth');
    const widthValue = formatText(t, 'config.widthValue', { width: entryWidth });
    const widthControl = h('div', { className: 'dnh-cfg-width' },
      h('input', {
        type: 'range',
        min: MIN_ENTRY_WIDTH,
        max: MAX_ENTRY_WIDTH,
        step: WIDTH_STEP,
        value: entryWidth,
        'aria-label': widthLabel,
        'aria-valuetext': widthValue,
        onChange: (event) => controller.setEntryWidth(Number(event.target.value)),
      }),
      h('span', { className: 'dnh-cfg-value', 'aria-hidden': true }, widthValue),
    );

    const heightLabel = t('config.barHeight');
    const heightValue = formatText(t, 'config.heightValue', { height: barHeight });
    const heightControl = h('div', { className: 'dnh-cfg-width' },
      h('input', {
        type: 'range',
        min: MIN_BAR_HEIGHT,
        max: MAX_BAR_HEIGHT,
        step: BAR_HEIGHT_STEP,
        value: barHeight,
        'aria-label': heightLabel,
        'aria-valuetext': heightValue,
        onChange: (event) => controller.setBarHeight(Number(event.target.value)),
      }),
      h('span', { className: 'dnh-cfg-value', 'aria-hidden': true }, heightValue),
    );

    const fontSizeLabel = t('config.barFontSize');
    const fontSizeValue = formatText(t, 'config.fontValue', { size: barFontSize });
    const fontSizeControl = h('div', { className: 'dnh-cfg-width' },
      h('input', {
        type: 'range',
        min: MIN_BAR_FONT_SIZE,
        max: MAX_BAR_FONT_SIZE,
        step: BAR_FONT_SIZE_STEP,
        value: barFontSize,
        'aria-label': fontSizeLabel,
        'aria-valuetext': fontSizeValue,
        onChange: (event) => controller.setBarFontSize(Number(event.target.value)),
      }),
      h('span', { className: 'dnh-cfg-value', 'aria-hidden': true }, fontSizeValue),
    );

    return h('div', {
      className: 'dnt-settings',
      'data-dsh-nav-history-config': '',
      'aria-label': t('config.title'),
    },
      settingsSection(h, 'display', t('config.groupDisplay'), null,
        settingsField(h, 'maxVisible', visibleLabel, t('config.hint'), visibleControl),
        settingsField(h, 'entryWidth', widthLabel,
          formatText(t, 'config.widthHint', { min: MIN_ENTRY_WIDTH, max: MAX_ENTRY_WIDTH }), widthControl),
        settingsField(h, 'barHeight', heightLabel,
          formatText(t, 'config.heightHint', { min: MIN_BAR_HEIGHT, max: MAX_BAR_HEIGHT }), heightControl),
        settingsField(h, 'barFontSize', fontSizeLabel,
          formatText(t, 'config.fontHint', { min: MIN_BAR_FONT_SIZE, max: MAX_BAR_FONT_SIZE }), fontSizeControl),
        h('div', { className: 'dnt-actions' },
          h('button', {
            type: 'button',
            className: 'dnt-button',
            onClick: () => {
              controller.setMaxVisible(DEFAULT_VISIBLE);
              controller.setEntryWidth(DEFAULT_ENTRY_WIDTH);
              controller.setBarHeight(DEFAULT_BAR_HEIGHT);
              controller.setBarFontSize(DEFAULT_BAR_FONT_SIZE);
            },
          }, t('config.reset')),
        ),
      ),
      settingsSection(h, 'shortcuts', t('config.groupShortcuts'), props?.shortcutDisabledHint || t('keys.hint'),
        editor.row(COMMAND_IDS.back, t('back')),
        editor.row(COMMAND_IDS.forward, t('forward')),
        editor.row(SM_PREV_PINNED_ID, t('prevPinned')),
        editor.row(SM_NEXT_PINNED_ID, t('nextPinned')),
      ),
    );
  };
}

/** Back/forward chevron, built as a component so the bar owns no markup helpers. */
function createNavIcon(React) {
  const h = React.createElement;
  return function NavIcon({ direction }) {
    const path = direction === 'back'
      ? 'M9.8 3.6 5.2 8l4.6 4.4'
      : 'M6.2 3.6 10.8 8l-4.6 4.4';
    return h(
      'svg',
      {
        viewBox: '0 0 16 16',
        width: 14,
        height: 14,
        'aria-hidden': 'true',
        focusable: 'false',
        style: { display: 'block' },
      },
      h('path', {
        d: path,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.7,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      }),
    );
  };
}

/**
 * Bottom navigation strip: back/forward arrows and the marked-conversation
 * dock. Without a marks controller it keeps the original history-window
 * rendering for embedders and tests that mount the bar on its own.
 * `gate` carries the tool's on/off state: when the navigation tool is switched
 * off the strip renders nothing, but the slot stays registered so flipping the
 * switch back on restores it without a reload.
 */
function createNavBar(React, controller, fallbackT, gate, preferences, marks, marksT, marksGate, barMode) {
  const h = React.createElement;
  const NavIcon = createNavIcon(React);
  // The ref callback is created once so React only calls it on mount/unmount;
  // an inline one would re-measure on every history change.
  let barNode = null;
  let releaseInsets = null;
  const attachBar = (node) => {
    if (!node) {
      if (typeof releaseInsets === 'function') {
        try {
          releaseInsets();
        } catch (error) {
          // ignore
        }
        releaseInsets = null;
      }
      barNode = null;
      return;
    }
    if (barNode === node && typeof releaseInsets === 'function') return;
    if (typeof releaseInsets === 'function') {
      try {
        releaseInsets();
      } catch (error) {
        // ignore
      }
      releaseInsets = null;
    }
    barNode = node;
    try {
      releaseInsets = installBarInsets(node);
    } catch (error) {
      releaseInsets = null;
    }
  };
  return function NavBar(props) {
    const t = props && typeof props.t === 'function' ? props.t : fallbackT;
    const pinT = typeof marksT === 'function' ? marksT : t;
    const [enabled, setEnabled] = React.useState(() => (gate ? gate.enabled() : true));
    const [snapshot, setSnapshot] = React.useState(controller.getSnapshot());
    const [, refreshShortcuts] = React.useState(0);
    const [pinned, setPinned] = React.useState(() => (marks && typeof marks.getPinnedEntries === 'function' ? marks.getPinnedEntries() : []));
    const [marksEnabled, setMarksEnabled] = React.useState(() => (marksGate ? marksGate.enabled() : true));
    const [historyDock, setHistoryDock] = React.useState(() => (barMode ? barMode.isHistory() : false));
    const [menuOpen, setMenuOpen] = React.useState(false);
    const menuButtonRef = React.useRef(null);
    React.useEffect(() => {
      let alive = true;
      const refresh = () => {
        if (alive) setSnapshot(controller.getSnapshot());
      };
      const off = controller.subscribe(refresh);
      const offShortcuts = preferences?.subscribe(() => refreshShortcuts((version) => version + 1));
      const offBarMode = barMode ? barMode.subscribe(() => {
        if (alive) setHistoryDock(barMode.isHistory());
      }) : null;
      const offGate = gate ? gate.subscribe(() => setEnabled(gate.enabled())) : null;
      refresh();
      return () => {
        alive = false;
        off();
        offShortcuts?.();
        if (typeof offBarMode === 'function') offBarMode();
        if (typeof offGate === 'function') offGate();
      };
    }, []);
    React.useEffect(() => {
      if (!marks || typeof marks.subscribe !== 'function') return undefined;
      let alive = true;
      const refresh = () => {
        if (alive) setPinned(typeof marks.getPinnedEntries === 'function' ? marks.getPinnedEntries() : []);
      };
      const off = marks.subscribe(refresh);
      const offGate = marksGate ? marksGate.subscribe(() => {
        if (alive) setMarksEnabled(marksGate.enabled());
      }) : null;
      refresh();
      return () => {
        alive = false;
        off();
        if (typeof offGate === 'function') offGate();
      };
    }, []);
    React.useEffect(() => {
      if (!menuOpen || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return undefined;
      const outside = (event) => {
        const target = event && event.target;
        if (target && typeof target.closest === 'function' && target.closest('[data-dsh-nav-history="more"]')) return;
        setMenuOpen(false);
      };
      const escape = (event) => {
        if (!event || event.key !== 'Escape') return;
        event.preventDefault?.();
        event.stopPropagation?.();
        setMenuOpen(false);
        try {
          menuButtonRef.current?.focus?.({ preventScroll: true });
        } catch (error) {
          // returning focus to the disclosure is a nicety; Escape still closes it
        }
      };
      document.addEventListener('pointerdown', outside, true);
      document.addEventListener('keydown', escape, true);
      return () => {
        document.removeEventListener('pointerdown', outside, true);
        document.removeEventListener('keydown', escape, true);
      };
    }, [menuOpen]);

    if (!enabled) return null;

    const pinnedDock = Boolean(marks && marksEnabled && !historyDock);
    const titleWithKeys = (label, id) => {
      const entry = preferences?.entry(id);
      const keys = entry?.available && !entry.issue && !entry.conflicts?.length ? shortcutKeyText(entry) : '';
      return keys ? `${label} (${keys})` : label;
    };
    const buttonTitle = (action) => titleWithKeys(t(action), COMMAND_IDS[action]);
    const backLabel = pinnedDock ? t('prevPinned') : t('back');
    const forwardLabel = pinnedDock ? t('nextPinned') : t('forward');
    const backTitle = pinnedDock ? titleWithKeys(backLabel, SM_PREV_PINNED_ID) : buttonTitle('back');
    const forwardTitle = pinnedDock ? titleWithKeys(forwardLabel, SM_NEXT_PINNED_ID) : buttonTitle('forward');
    const canPinnedStep = pinnedDock &&
      typeof marks.cycle === 'function' &&
      pinned.length > 0 &&
      !(pinned.length === 1 && snapshot.panelId === null && pinned[0].sessionId === snapshot.sessionId);
    const backDisabled = pinnedDock ? !canPinnedStep : !snapshot.canBack;
    const forwardDisabled = pinnedDock ? !canPinnedStep : !snapshot.canForward;
    const count = snapshot.length > 1
      ? t('count')
        .replace('{index}', String(snapshot.index + 1))
        .replace('{total}', String(snapshot.length))
      : '';

    const children = [
      h(
        'button',
        {
          type: 'button',
          className: 'dnh-btn',
          disabled: backDisabled,
          title: backTitle,
          'aria-label': backLabel,
          'data-dock-action': pinnedDock ? 'prev-pinned' : 'back',
          onClick: () => (pinnedDock ? marks.cycle(-1) : controller.back()),
        },
        h(NavIcon, { direction: 'back' }),
      ),
      h(
        'button',
        {
          type: 'button',
          className: 'dnh-btn',
          disabled: forwardDisabled,
          title: forwardTitle,
          'aria-label': forwardLabel,
          'data-dock-action': pinnedDock ? 'next-pinned' : 'forward',
          onClick: () => (pinnedDock ? marks.cycle(1) : controller.forward()),
        },
        h(NavIcon, { direction: 'forward' }),
      ),
      h('span', { className: 'dnh-sep', 'aria-hidden': 'true' }),
    ];

    const pinIcon = (state, key) => {
      if (state === 'running') {
        return h('svg', {
          key,
          className: 'dnh-pin-spinner',
          viewBox: '0 0 24 24',
          width: 13,
          height: 13,
          'aria-hidden': 'true',
          focusable: 'false',
        },
          h('circle', { cx: 12, cy: 12, r: 9, fill: 'none', stroke: 'currentColor', strokeWidth: 2.6, opacity: 0.22 }),
          h('circle', { cx: 12, cy: 12, r: 9, fill: 'none', stroke: 'currentColor', strokeWidth: 2.6, strokeLinecap: 'round', strokeDasharray: '16 41' }),
        );
      }
      if (state === 'waiting' || state === 'failed' || state === 'completed') {
        // Each state has its own glyph as well as its own colour, so the dot
        // does not rely on colour alone to communicate waiting / failed / done.
        return h('span', {
          key,
          className: 'smk-state-dot dnh-pin-dot',
          'data-state': state === 'completed' ? 'done' : state === 'failed' ? 'error' : 'warning',
          'aria-hidden': 'true',
        });
      }
      return null;
    };
    const pinLabel = (entry) => entry.title || pinT('pin.untitled');
    const statusTitle = (entry) => (entry.status && entry.status !== 'idle'
      ? `${pinLabel(entry)} · ${pinT(`pin.status.${entry.status}`)}`
      : pinLabel(entry));
    const openPinned = (sessionId) => {
      setMenuOpen(false);
      if (typeof controller.openSession === 'function') controller.openSession(sessionId);
      else if (typeof marks.open === 'function') marks.open(sessionId);
    };
    const removePinned = (sessionId) => {
      marks.toggle(sessionId);
      setMenuOpen(false);
    };

    // Marked-session docking belongs to the session-marks tool. If that tool
    // is off, pinnedDock is false and the bar (and its arrows) use history.
    if (pinnedDock) {
      const list = pinned;
      const visible = list.slice(0, Math.max(1, snapshot.maxVisible));
      const hidden = list.slice(visible.length);
      if (list.length === 0) {
        children.push(h('span', { key: 'pin-empty', className: 'dnh-pin-empty' }, pinT('pin.empty')));
      }
      for (const entry of visible) {
        const label = pinLabel(entry);
        const accessibleName = statusTitle(entry);
        const active = snapshot.sessionId === entry.sessionId;
        children.push(h('div', {
          key: `pin-${entry.sessionId}`,
          className: `dnh-pin${active ? ' dnh-pin-active' : ''}`,
          style: { maxWidth: `${snapshot.entryWidth}px` },
          'data-session-mark': entry.sessionId,
          'data-state': entry.status,
          'data-active': active ? 'true' : undefined,
        },
          h('button', {
            type: 'button',
            className: `dnh-item dnh-pin-main${active ? ' dnh-item-active' : ''}`,
            title: accessibleName,
            'aria-label': accessibleName,
            'aria-current': active ? 'page' : undefined,
            'data-session-id': entry.sessionId,
            onClick: () => openPinned(entry.sessionId),
          },
            pinIcon(entry.status, 'state'),
            h('span', { className: 'dnh-pin-title' }, label),
          ),
          h('button', {
            type: 'button',
            className: 'dnh-pin-remove',
            title: pinT('pin.unmark'),
            'aria-label': `${pinT('pin.unmark')} ${label}`,
            onClick: (event) => {
              event?.stopPropagation?.();
              removePinned(entry.sessionId);
            },
          }, '×'),
        ));
      }
      if (hidden.length > 0) {
        const moreLabel = `${pinT('pin.more')} ${hidden.length}`;
        children.push(h('div', {
          key: 'pin-more',
          className: 'dnh-more-wrap',
          'data-dsh-nav-history': 'more',
          onBlur: (event) => {
            const next = event?.relatedTarget;
            if (!next || !event.currentTarget?.contains?.(next)) setMenuOpen(false);
          },
        },
          h('button', {
            ref: menuButtonRef,
            type: 'button',
            className: 'dnh-item dnh-more-btn',
            title: pinT('pin.moreTitle').replace('{count}', String(hidden.length)),
            'aria-label': pinT('pin.moreTitle').replace('{count}', String(hidden.length)),
            'aria-expanded': menuOpen,
            onClick: () => setMenuOpen((current) => !current),
          }, moreLabel),
          menuOpen ? h('div', {
            key: 'popup',
            className: 'dnh-more-menu',
            role: 'group',
            'aria-label': pinT('pin.moreTitle').replace('{count}', String(hidden.length)),
          },
            h('div', { className: 'dnh-more-head' }, pinT('pin.moreTitle').replace('{count}', String(hidden.length))),
            ...hidden.map((entry) => {
              const label = pinLabel(entry);
              const accessibleName = statusTitle(entry);
              const active = snapshot.sessionId === entry.sessionId;
              return h('div', {
                key: `more-${entry.sessionId}`,
                className: `dnh-more-row${active ? ' dnh-more-active' : ''}`,
                'data-session-mark': entry.sessionId,
                'data-state': entry.status,
                'data-active': active ? 'true' : undefined,
              },
                h('button', {
                  type: 'button',
                  className: 'dnh-more-main',
                  title: accessibleName,
                  'aria-label': accessibleName,
                  'aria-current': active ? 'page' : undefined,
                  'data-session-id': entry.sessionId,
                  onClick: () => openPinned(entry.sessionId),
                }, pinIcon(entry.status, 'state'), h('span', { className: 'dnh-pin-title' }, label)),
                h('button', {
                  type: 'button',
                  className: 'dnh-more-remove',
                  title: pinT('pin.unmark'),
                  'aria-label': `${pinT('pin.unmark')} ${label}`,
                  onClick: () => removePinned(entry.sessionId),
                }, '×'),
              );
            }),
          ) : null,
        ));
      }
    } else if (snapshot.items.length <= 1) {
      const current = snapshot.items[0];
      children.push(
        h(
          'span',
          {
            key: 'current',
            className: snapshot.kind === 'panel' ? 'dnh-loc dnh-loc-panel' : 'dnh-loc',
            style: { maxWidth: `${snapshot.entryWidth}px` },
            title: (current && current.label) || snapshot.label || t('empty'),
          },
          (current && current.label) || snapshot.label || t('empty'),
        ),
      );
    } else {
      for (const item of snapshot.items) {
        children.push(
          h(
            'button',
            {
              key: `entry-${item.index}`,
              type: 'button',
              className: `dnh-item${item.active ? ' dnh-item-active' : ''}${item.kind === 'panel' ? ' dnh-item-panel' : ''}`,
              style: { maxWidth: `${snapshot.entryWidth}px` },
              title: item.label || t('empty'),
              'aria-current': item.active ? 'page' : undefined,
              onClick: () => controller.jumpTo(item.index),
            },
            item.label || t('empty'),
          ),
        );
      }
    }

    if (!pinnedDock && count !== '') {
      children.push(h('span', { key: 'count', className: 'dnh-count', 'aria-hidden': 'true' }, count));
    }

    return h(
      'div',
      {
        className: 'dnh-bar',
        role: 'toolbar',
        'aria-label': t('bar'),
        'data-dsh-nav-history': 'bar',
        style: {
          '--dnh-bar-height': `${snapshot.barHeight}px`,
          '--dnh-bar-font-size': `${snapshot.barFontSize}px`,
        },
        ref: attachBar,
      },
      ...children,
    );
  };
}

export { createNavHistorySettings, createNavBar };
