/**
 * Which content the bottom bar shows. This is a personal display preference:
 * 'pinned' lists marked conversations with live state, 'history' restores the
 * classic browse-history chips. The flag dock stays the full history list in
 * either mode, and the choice is persisted per browser profile.
 */
const BAR_MODE_KEY = 'dsh.nav-history.bar-mode.v1';

function createBarModeStore() {
  let mode = 'pinned';
  try {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(BAR_MODE_KEY) : null;
    if (saved === 'history' || saved === 'pinned') mode = saved;
  } catch (error) {
    // storage unavailable: default pinned, in-memory switching still works
  }
  const listeners = new Set();

  function notify() {
    for (const listener of [...listeners]) {
      try {
        listener();
      } catch (error) {
        // one broken subscriber must not stop the other surfaces
      }
    }
  }

  function set(next) {
    const value = next === 'history' ? 'history' : 'pinned';
    if (value === mode) return false;
    mode = value;
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(BAR_MODE_KEY, mode);
    } catch (error) {
      // privacy mode: the preference still applies for this page lifetime
    }
    notify();
    return true;
  }

  return {
    get: () => mode,
    isHistory: () => mode === 'history',
    set,
    toggle: () => set(mode === 'history' ? 'pinned' : 'history'),
    subscribe(listener) {
      if (typeof listener !== 'function') return () => {};
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose() {
      listeners.clear();
    },
  };
}

export { BAR_MODE_KEY, createBarModeStore };
