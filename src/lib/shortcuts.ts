import type { Msg } from './i18n'

export type ProfileId = 'macos' | 'vscode' | 'leetcode' | 'custom'
/** native: works in the real environment; conflict: taken by that environment; none: does not exist; sim: simulated on this site only; ext: needs an extension */
export type Support = 'native' | 'conflict' | 'none' | 'sim' | 'ext'

export interface Shortcut {
  id: string
  combo: string // Logical combo, e.g. Ctrl+F, Alt+Shift+ArrowLeft
  name: Msg
  tip: Msg | ''
  cmd: string
  level: number // 0 = basic key, not counted towards mastery
  repeat?: boolean // Whether holding the key repeats the command
  inverse?: string
  env: [macos: Support, vscode: Support, leetcode: Support]
  note?: Msg
}

const N3: Shortcut['env'] = ['native', 'native', 'native']
const VS: Shortcut['env'] = ['none', 'native', 'native']
const s = (id: string, combo: string, name: Msg, tip: Msg | '', cmd: string, level: number, env: Shortcut['env'], x: Partial<Shortcut> = {}): Shortcut =>
  ({ id, combo, name, tip, cmd, level, env, ...x })
const R = { repeat: true }

export const SHORTCUTS: Shortcut[] = [
  // Level 1
  s('ctrl-f', 'Ctrl+F', 'Move right one character', 'F = Forward', 'cursorRight', 1, N3, { ...R, inverse: 'ctrl-b' }),
  s('ctrl-b', 'Ctrl+B', 'Move left one character', 'B = Backward', 'cursorLeft', 1, N3, { ...R, inverse: 'ctrl-f' }),
  s('ctrl-p', 'Ctrl+P', 'Move up one line', 'P = Previous line', 'cursorUp', 1, N3, { ...R, inverse: 'ctrl-n' }),
  s('ctrl-n', 'Ctrl+N', 'Move down one line', 'N = Next line', 'cursorDown', 1, N3, { ...R, inverse: 'ctrl-p' }),
  s('ctrl-a', 'Ctrl+A', 'Move to line start', 'A starts the alphabet, so it goes to the start of the line (column 1, not the first non-blank character)', 'cursorLineStart', 1, N3),
  s('ctrl-e', 'Ctrl+E', 'Move to line end', 'E = End of line', 'cursorLineEnd', 1, N3),
  // Level 2
  s('opt-left', 'Alt+ArrowLeft', 'Move left one word', 'Option widens the step from character to word', 'cursorWordLeft', 2, N3, { ...R, inverse: 'opt-right', note: 'Around punctuation, native macOS fields stop in slightly different places. This site follows VS Code.' }),
  s('opt-right', 'Alt+ArrowRight', 'Move right to word end', 'Option steps by word and stops at the word end when going right', 'cursorWordEndRight', 2, N3, { ...R, inverse: 'opt-left', note: 'Around punctuation, native macOS fields stop in slightly different places. This site follows VS Code.' }),
  s('cmd-left', 'Meta+ArrowLeft', 'Move to line start', 'Cmd widens the step to the whole line. VS Code stops at the first character after the indent.', 'cursorHome', 2, N3, { note: 'VS Code stops at the first non-blank character, and a second press goes to column 1. The macOS profile goes straight to column 1.' }),
  s('cmd-right', 'Meta+ArrowRight', 'Move to line end', 'Cmd covers the whole line, so right means line end', 'cursorEnd', 2, N3),
  s('cmd-up', 'Meta+ArrowUp', 'Move to file start', 'Cmd + up goes all the way to the top', 'cursorTop', 2, N3, { inverse: 'cmd-down' }),
  s('cmd-down', 'Meta+ArrowDown', 'Move to file end', 'Cmd + down goes all the way to the bottom', 'cursorBottom', 2, N3, { inverse: 'cmd-up' }),
  s('jump-bracket', 'Shift+Meta+Backslash', 'Jump to matching bracket', '\\ sits next to [ ]: the key beside the brackets', 'editor.action.jumpToBracket', 2, VS, { note: 'Safari uses this for the tab overview and may not let the page capture it. Use Chrome or Edge.' }),
  // Level 3
  s('ctrl-h', 'Ctrl+H', 'Delete character to the left', 'In terminals, ^H is backspace', 'deleteLeft', 3, N3, R),
  s('ctrl-d', 'Ctrl+D', 'Delete character to the right', 'D = Delete', 'deleteRight', 3, N3, R),
  s('ctrl-k', 'Ctrl+K', 'Delete to line end', 'K = Kill the rest of the line', 'deleteAllRight', 3, N3),
  s('opt-backspace', 'Alt+Backspace', 'Delete previous word', 'Option means word, plus Backspace', 'deleteWordLeft', 3, N3, R),
  s('cmd-backspace', 'Meta+Backspace', 'Delete to line start', 'Cmd means line, plus Backspace', 'deleteAllLeft', 3, N3),
  s('delete-line', 'Shift+Meta+K', 'Delete line', 'K = Kill. Add Shift for the whole line', 'editor.action.deleteLines', 3, VS, { note: 'Firefox opens the web console with this. Use Chrome or Edge.' }),
  // Level 4
  s('shift-left', 'Shift+ArrowLeft', 'Select one character left', 'Shift selects while you move', 'cursorLeftSelect', 4, N3, { ...R, inverse: 'shift-right' }),
  s('shift-right', 'Shift+ArrowRight', 'Select one character right', 'Shift selects while you move', 'cursorRightSelect', 4, N3, { ...R, inverse: 'shift-left' }),
  s('shift-up', 'Shift+ArrowUp', 'Select one line up', 'Shift selects while you move', 'cursorUpSelect', 4, N3, { ...R, inverse: 'shift-down' }),
  s('shift-down', 'Shift+ArrowDown', 'Select one line down', 'Shift selects while you move', 'cursorDownSelect', 4, N3, { ...R, inverse: 'shift-up' }),
  s('opt-shift-left', 'Alt+Shift+ArrowLeft', 'Select one word left', 'Option (word) + Shift (select)', 'cursorWordLeftSelect', 4, N3, { ...R, inverse: 'opt-shift-right' }),
  s('opt-shift-right', 'Alt+Shift+ArrowRight', 'Select one word right', 'Option (word) + Shift (select)', 'cursorWordEndRightSelect', 4, N3, { ...R, inverse: 'opt-shift-left' }),
  s('cmd-shift-left', 'Shift+Meta+ArrowLeft', 'Select to line start', 'Cmd (line) + Shift (select)', 'cursorHomeSelect', 4, N3),
  s('cmd-shift-right', 'Shift+Meta+ArrowRight', 'Select to line end', 'Cmd (line) + Shift (select)', 'cursorEndSelect', 4, N3),
  s('cmd-d', 'Meta+D', 'Select next match', 'D = Duplicate the selection: each press adds one more match', 'editor.action.addSelectionToNextFindMatch', 4, VS, { note: 'Browsers use this for bookmarks. It is captured while the practice editor has focus.' }),
  // Level 5
  s('line-below', 'Meta+Enter', 'Insert line below', 'Enter breaks the line. With Cmd you need not go to the line end first', 'editor.action.insertLineAfter', 5, ['none', 'native', 'conflict'], { note: 'LeetCode submits your code with Cmd + Enter. Instead, press Ctrl + E, then Enter.' }),
  s('line-above', 'Shift+Meta+Enter', 'Insert line above', 'Add Shift to “insert below” to reverse the direction', 'editor.action.insertLineBefore', 5, VS),
  s('move-up', 'Alt+ArrowUp', 'Move line up', 'Option + arrow drags the line along', 'editor.action.moveLinesUpAction', 5, VS, { inverse: 'move-down' }),
  s('move-down', 'Alt+ArrowDown', 'Move line down', 'Option + arrow drags the line along', 'editor.action.moveLinesDownAction', 5, VS, { inverse: 'move-up' }),
  s('copy-up', 'Alt+Shift+ArrowUp', 'Copy line up', 'Moving a line plus Shift makes a copy', 'editor.action.copyLinesUpAction', 5, VS),
  s('copy-down', 'Alt+Shift+ArrowDown', 'Copy line down', 'Moving a line plus Shift makes a copy', 'editor.action.copyLinesDownAction', 5, VS),
  s('comment', 'Meta+Slash', 'Toggle comment', '/ is half of the // comment marker', 'editor.action.commentLine', 5, VS),
  s('tab', 'Tab', 'Indent', 'Tab pushes the line one level right', 'tab', 5, ['none', 'native', 'native'], { inverse: 'outdent' }),
  s('outdent', 'Shift+Tab', 'Outdent', 'Shift reverses Tab', 'outdent', 5, ['none', 'native', 'native'], { inverse: 'tab' }),
  s('undo', 'Meta+Z', 'Undo', 'The universal take-it-back key', 'undo', 5, N3),
  // Level 6
  s('pair-open', '', 'Type an opening bracket or quote to auto-close it', 'Type the left side and let the editor add the right', '', 6, ['sim', 'native', 'native'], { note: 'Native macOS fields do not close brackets. This is simulated here.' }),
  s('pair-close', '', 'Type the closing bracket to jump out', 'Type it as usual. The editor overwrites it instead of adding another', '', 6, ['sim', 'native', 'native'], { note: 'Real editors only overwrite brackets they just auto-closed. In practice, brackets already in the task count as auto-closed too.' }),
  s('tabout', 'Tab', 'TabOut: jump past a bracket or quote', 'With a bracket to the right, Tab means “out”', 'cursorRight', 6, ['sim', 'ext', 'sim'], { note: 'VS Code needs the TabOut extension. LeetCode does not have this feature, so it is only simulated.' }),
  // Basic keys
  s('left', 'ArrowLeft', 'Arrow key: left one character', '', 'cursorLeft', 0, N3, R),
  s('right', 'ArrowRight', 'Arrow key: right one character', '', 'cursorRight', 0, N3, R),
  s('up', 'ArrowUp', 'Arrow key: up one line', '', 'cursorUp', 0, N3, R),
  s('down', 'ArrowDown', 'Arrow key: down one line', '', 'cursorDown', 0, N3, R),
  s('backspace', 'Backspace', 'Delete character to the left', '', 'deleteLeft', 0, N3, R),
  s('delete', 'Delete', 'Delete character to the right', '', 'deleteRight', 0, N3, R),
  s('enter', 'Enter', 'New line', '', 'newline', 0, N3),
  s('redo', 'Shift+Meta+Z', 'Redo', '', 'redo', 0, N3),
  s('select-all', 'Meta+A', 'Select all', '', 'editor.action.selectAll', 0, N3),
]

export const byId: Record<string, Shortcut> = Object.fromEntries(SHORTCUTS.map(x => [x.id, x]))
export const TRAINABLE = SHORTCUTS.filter(x => x.level > 0)
export const BINDABLE = TRAINABLE.filter(x => x.combo && x.id !== 'tabout')
export const PLAIN_ARROWS = new Set(['left', 'right', 'up', 'down', 'shift-left', 'shift-right', 'shift-up', 'shift-down'])

export const PROFILES: { id: ProfileId; name: Msg; desc: Msg }[] = [
  { id: 'macos', name: 'macOS / Emacs', desc: 'Editing keys of native text fields. They mostly work in Notes, browser inputs and the terminal. No VS Code commands.' },
  { id: 'vscode', name: 'VS Code Mac', desc: 'Default keys of desktop VS Code. Includes every shortcut on this site.' },
  { id: 'leetcode', name: 'LeetCode web (simulated)', desc: 'Simulates the LeetCode web editor, where Cmd + Enter submits your code instead of inserting a line.' },
  { id: 'custom', name: 'Custom', desc: 'Starts from VS Code Mac. Change individual keys below.' },
]
export const SUPPORT_LABEL: Record<Support, Msg> = {
  native: 'Works', conflict: 'Taken', none: 'Not supported', sim: 'Simulated here', ext: 'Needs extension',
}
