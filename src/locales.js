/**
 * Bilingual copy for the navigation tool and its settings page.
 *
 * DSH's locale contract is a flat `Record<key, template>` map — `lookup()` does
 * `dict[key]`, there is no nested-object flattening. Nested groups such as
 * `config: { title }` therefore translate to the key itself, which is exactly
 * how this card once displayed raw `config.*` strings. Keep every key flat.
 */
const zh = {
  back: '后退',
  forward: '前进',
  empty: '暂无历史',
  bar: '标记会话与浏览历史导航',
  count: '{index}/{total}',
  prevMessage: '上一条用户消息',
  nextMessage: '下一条用户消息',
  prevSession: '工作区上一个会话',
  nextSession: '工作区下一个会话',
  prevPinned: '切换到上一个标记会话',
  nextPinned: '切换到下一个标记会话',
  focusInput: '聚焦会话输入框',

  'config.title': '标记会话与导航',
  'config.groupDisplay': '显示',
  'config.groupShortcuts': '快捷键',
  'config.reset': '恢复默认',
  'config.maxVisible': '底栏最多显示标记数',
  'config.hint': '超出的标记会话收进「更多」菜单。点击底栏会话直接打开；悬停 × 或再按一次标记快捷键取消标记。',
  'config.entryWidth': '标记会话最大宽度',
  'config.widthValue': '{width} px',
  'config.widthHint': '范围为 {min}–{max} 像素，超长标题以省略号显示。',
  'config.barHeight': '底栏高度',
  'config.heightValue': '{height} px',
  'config.heightHint': '范围为 {min}–{max} 像素，调整整个底栏的高度。',
  'config.barFontSize': '底栏字号',
  'config.fontValue': '{size} px',
  'config.fontHint': '范围为 {min}–{max} 像素，步进 0.5，调整底栏按钮与会话标题的字号。',
};

const en = {
  back: 'Back',
  forward: 'Forward',
  empty: 'No history',
  bar: 'Marked conversations and browse history',
  count: '{index}/{total}',
  prevMessage: 'Previous user message',
  nextMessage: 'Next user message',
  prevSession: 'Previous workspace session',
  nextSession: 'Next workspace session',
  prevPinned: 'Switch to previous marked conversation',
  nextPinned: 'Switch to next marked conversation',
  focusInput: 'Focus the session message box',

  'config.title': 'Marked conversations and navigation',
  'config.groupDisplay': 'Display',
  'config.groupShortcuts': 'Shortcuts',
  'config.reset': 'Restore defaults',
  'config.maxVisible': 'Maximum marked conversations in the bottom bar',
  'config.hint': 'Extra marked conversations move into More. Click a conversation to open it; unmark it with its × on hover or by pressing the mark shortcut again.',
  'config.entryWidth': 'Maximum marked conversation width',
  'config.widthValue': '{width} px',
  'config.widthHint': 'Choose {min}–{max} px. Longer titles end in an ellipsis.',
  'config.barHeight': 'Bottom bar height',
  'config.heightValue': '{height} px',
  'config.heightHint': 'Choose {min}–{max} px to resize the whole bottom bar.',
  'config.barFontSize': 'Bottom bar font size',
  'config.fontValue': '{size} px',
  'config.fontHint': 'Choose {min}–{max} px in 0.5 px steps for the bar controls and conversation titles.',
};

export { zh, en };
