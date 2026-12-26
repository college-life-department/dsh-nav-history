const CSS = `
  .dnh-bar {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: 4px;
    height: var(--dnh-bar-height, 30px);
    padding: 0 10px;
    /* Fixed overlays can cover the shell's edges (ds-bot's portalled left
       column); src/insets.js measures the main column and pads in by that
       amount. Both variables fall back to 0, so a missing selector restores
       the plain bar. */
    padding-left: calc(10px + var(--dnh-inset-left, 0px));
    padding-right: calc(10px + var(--dnh-inset-right, 0px));
    font: inherit;
    font-size: var(--dnh-bar-font-size, 11.5px);
    line-height: 1;
    color: var(--dsw-alias-label-secondary);
    background: var(--dsw-alias-bg-base);
    border-top: 1px solid var(--dsw-alias-border-l1);
    position: relative;
    /* Keep the +N popup above the fixed flag dock (z-index 2200). */
    z-index: 2250;
    overflow: visible;
    user-select: none;
  }
  .dnh-btn {
    appearance: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
    width: 24px;
    height: 24px;
    padding: 0;
    border: 1px solid transparent;
    border-radius: 6px;
    background: transparent;
    color: var(--dsw-alias-label-secondary);
    cursor: pointer;
  }
  .dnh-btn:hover:not(:disabled) {
    background: var(--dsw-alias-bg-layer-2);
    color: var(--dsw-alias-label-primary);
  }
  .dnh-btn:active:not(:disabled) {
    transform: translateY(0.5px);
  }
  .dnh-btn:disabled {
    opacity: 0.32;
    cursor: default;
  }
  .dnh-btn:focus-visible {
    outline: 2px solid var(--dsw-alias-brand-primary);
    outline-offset: 1px;
  }
  .dnh-sep {
    flex: none;
    width: 1px;
    height: 13px;
    margin: 0 3px;
    background: var(--dsw-alias-border-l1);
  }
  .dnh-loc {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--dsw-alias-label-primary);
    max-width: 46vw;
  }
  .dnh-loc-panel {
    color: var(--dsw-alias-label-secondary);
  }
  .dnh-item {
    appearance: none;
    box-sizing: border-box;
    flex: 0 1 auto;
    min-width: 0;
    min-height: calc(var(--dnh-bar-height, 30px) - 6px);
    max-width: 22ch;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    padding: 4px 8px;
    border: 1px solid transparent;
    border-radius: 6px;
    background: transparent;
    color: var(--dsw-alias-label-secondary);
    font: inherit;
    font-size: var(--dnh-bar-font-size, 11.5px);
    line-height: 1;
    cursor: pointer;
  }
  .dnh-item:hover {
    background: var(--dsw-alias-bg-layer-2);
    color: var(--dsw-alias-label-primary);
  }
  .dnh-item-active {
    border-color: var(--dsw-alias-border-l2);
    background: var(--dsw-alias-bg-layer-2);
    color: var(--dsw-alias-label-primary);
    font-weight: 600;
  }
  .dnh-item-panel {
    color: var(--dsw-alias-label-secondary);
  }
  .dnh-item-active.dnh-item-panel {
    color: var(--dsw-alias-label-primary);
  }
  .dnh-count {
    flex: none;
    margin-left: auto;
    padding-left: 10px;
    font-variant-numeric: tabular-nums;
    opacity: 0.6;
  }
  .dnh-pin {
    position: relative;
    display: inline-flex;
    align-items: center;
    flex: 0 1 auto;
    min-width: 0;
  }
  .dnh-pin-main {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    max-width: 100%;
    padding: 4px 26px 4px 8px;
    cursor: grab;
    touch-action: pan-y;
  }
  .dnh-bar-dragging .dnh-pin {
    transition: transform 140ms cubic-bezier(0.2, 0, 0, 1);
  }
  .dnh-bar-dragging .dnh-pin-main,
  .dnh-bar-dragging .dnh-pin-remove {
    cursor: grabbing;
  }
  .dnh-pin.dnh-pin-dragging .dnh-pin-main {
    border-color: var(--dsw-alias-border-l2);
    background: var(--dsw-alias-bg-layer-2);
    color: var(--dsw-alias-label-primary);
    box-shadow: 0 3px 10px var(--dsw-alias-bg-layer-3, rgba(0, 0, 0, 0.28));
  }
  .dnh-pin.dnh-pin-drag-cancel .dnh-pin-main {
    border-style: dashed;
    opacity: 0.52;
    box-shadow: none;
  }
  .dnh-pin.dnh-pin-dragging .dnh-pin-remove {
    opacity: 0;
    pointer-events: none;
  }
  .dnh-pin-title {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .smk-state-dot.dnh-pin-dot {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: var(--dsw-alias-bg-layer-3, rgba(127, 127, 127, 0.16));
    font-size: 10px;
    font-weight: 700;
    line-height: 1;
  }
  .smk-state-dot.dnh-pin-dot::after {
    content: '';
    position: static;
    inset: auto;
    border-radius: 0;
    background: transparent;
  }
  .smk-state-dot.dnh-pin-dot[data-state='warning']::after {
    content: '…';
  }
  .smk-state-dot.dnh-pin-dot[data-state='error']::after {
    content: '!';
  }
  .smk-state-dot.dnh-pin-dot[data-state='done']::after {
    content: '✓';
  }
  .dnh-pin-spinner {
    flex: none;
    color: var(--dsw-alias-label-secondary);
    animation: dnh-pin-spin 1.45s linear infinite;
  }
  @keyframes dnh-pin-spin {
    to { transform: rotate(360deg); }
  }
  @media (prefers-reduced-motion: reduce) {
    .dnh-pin-spinner { animation: none; }
    .dnh-bar-dragging .dnh-pin { transition: none; }
  }
  .dnh-pin-remove {
    appearance: none;
    position: absolute;
    right: 2px;
    top: 50%;
    transform: translateY(-50%);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: 0;
    border-radius: 5px;
    background: transparent;
    color: var(--dsw-alias-label-tertiary);
    font: inherit;
    font-size: 14px;
    line-height: 1;
    cursor: pointer;
    opacity: 0;
    pointer-events: none;
  }
  .dnh-pin:hover .dnh-pin-remove,
  .dnh-pin:focus-within .dnh-pin-remove {
    opacity: 1;
    pointer-events: auto;
  }
  .dnh-pin-remove:hover {
    background: var(--dsw-alias-bg-layer-3, var(--dsw-alias-bg-layer-2));
    color: var(--dsw-alias-label-primary);
  }
  @media (hover: none) {
    .dnh-pin-remove {
      opacity: 0.72;
      pointer-events: auto;
    }
  }
  .dnh-pin-remove:focus-visible,
  .dnh-more-btn:focus-visible,
  .dnh-more-main:focus-visible,
  .dnh-more-remove:focus-visible {
    outline: 2px solid var(--dsw-alias-brand-primary);
    outline-offset: -1px;
  }
  .dnh-pin-empty {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    padding: 0 4px;
    font-size: var(--dnh-bar-font-size, 11.5px);
    opacity: 0.62;
  }
  .dnh-more-wrap {
    position: relative;
    flex: none;
  }
  .dnh-more-btn {
    font-variant-numeric: tabular-nums;
  }
  .dnh-more-menu {
    position: absolute;
    right: 0;
    bottom: calc(100% + 8px);
    z-index: 2300;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: 1px;
    width: max-content;
    min-width: 180px;
    max-width: min(300px, calc(100vw - 24px));
    max-height: min(320px, 60vh);
    overflow-y: auto;
    padding: 5px;
    border: 1px solid var(--dsw-alias-border-l2, var(--dsw-alias-border-l1));
    border-radius: 10px;
    background: var(--dsw-alias-bg-layer-2);
    box-shadow: var(--dsw-elevation-prominent);
    color: var(--dsw-alias-label-secondary);
  }
  .dnh-more-head {
    padding: 5px 8px 6px;
    font-size: 11px;
    color: var(--dsw-alias-label-tertiary);
    white-space: nowrap;
  }
  .dnh-more-row {
    display: flex;
    align-items: center;
    gap: 2px;
    min-width: 0;
    border-radius: 6px;
  }
  .dnh-more-row:hover {
    background: var(--dsw-alias-bg-layer-3, rgba(127, 127, 127, 0.12));
  }
  .dnh-more-row.dnh-more-active {
    background: var(--dsw-alias-bg-layer-3, rgba(127, 127, 127, 0.12));
  }
  .dnh-more-row.dnh-more-active .dnh-more-main {
    color: var(--dsw-alias-label-primary);
    font-weight: 600;
  }
  .dnh-more-main {
    appearance: none;
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 7px 8px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--dsw-alias-label-secondary);
    font: inherit;
    font-size: var(--dnh-bar-font-size, 11.5px);
    line-height: 1.2;
    text-align: left;
    cursor: pointer;
  }
  .dnh-more-main:hover {
    color: var(--dsw-alias-label-primary);
  }
  .dnh-more-remove {
    appearance: none;
    flex: none;
    width: 24px;
    height: 24px;
    margin-right: 2px;
    padding: 0;
    border: 0;
    border-radius: 5px;
    background: transparent;
    color: var(--dsw-alias-label-tertiary);
    font: inherit;
    font-size: 14px;
    line-height: 1;
    cursor: pointer;
  }
  .dnh-more-remove:hover {
    color: var(--dsw-alias-label-primary);
    background: var(--dsw-alias-bg-layer-3, rgba(127, 127, 127, 0.16));
  }
  .dnh-cfg-width {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 8px;
    width: 14rem;
    max-width: 100%;
    min-width: 0;
  }
  .dnh-cfg-width input[type='range'] {
    width: 100%;
    min-width: 0;
    margin: 0;
    accent-color: var(--dsw-alias-brand-primary);
    cursor: pointer;
  }
  .dnh-cfg-value {
    min-width: 6ch;
    text-align: end;
    white-space: nowrap;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    color: var(--dsw-alias-label-secondary);
  }
`;

export { CSS };
