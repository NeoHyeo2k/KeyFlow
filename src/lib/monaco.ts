import * as monaco from 'monaco-editor/editor/editor.api.js'
import 'monaco-editor/editor/browser/coreCommands.js'
import 'monaco-editor/editor/contrib/bracketMatching/browser/bracketMatching.js'
import 'monaco-editor/editor/contrib/clipboard/browser/clipboard.js'
import 'monaco-editor/editor/contrib/comment/browser/comment.js'
import 'monaco-editor/editor/contrib/linesOperations/browser/linesOperations.js'
import 'monaco-editor/editor/contrib/multicursor/browser/multicursor.js'
import 'monaco-editor/editor/contrib/wordOperations/browser/wordOperations.js'
import * as python from 'monaco-editor/languages/definitions/python/python.js'
import EditorWorker from 'monaco-editor/editor/editor.worker.js?worker'
import type { State } from './sim'

self.MonacoEnvironment = { getWorker: () => new EditorWorker() }

// Register Python directly (no lazy loading), so the bracket rules are active when the first task appears
monaco.languages.register({ id: 'python' })
monaco.languages.setMonarchTokensProvider('python', python.language as monaco.languages.IMonarchLanguage)
monaco.languages.setLanguageConfiguration('python', python.conf as monaco.languages.LanguageConfiguration)

monaco.editor.defineTheme('keyflow-dark', {
  base: 'vs-dark', inherit: true,
  rules: [
    { token: '', foreground: 'd6d9dc' }, { token: 'keyword', foreground: 'c4a7e7' }, { token: 'number', foreground: 'f0b88a' },
    { token: 'string', foreground: 'e6d18f' }, { token: 'comment', foreground: '757c84', fontStyle: 'italic' }, { token: 'delimiter', foreground: 'a3aab1' },
  ],
  colors: {
    'editor.background': '#1c1f22', 'editor.foreground': '#d6d9dc', 'editorCursor.foreground': '#ffffff', 'editorLineNumber.foreground': '#4e555c',
    'editorLineNumber.activeForeground': '#a3aab1', 'editor.selectionBackground': '#3d5a80a0', 'editor.inactiveSelectionBackground': '#3d5a8060',
    'editor.lineHighlightBackground': '#ffffff08', 'editor.lineHighlightBorder': '#00000000', 'editorBracketMatch.background': '#ffffff14', 'editorBracketMatch.border': '#6b737b',
    'editorBracketHighlight.foreground1': '#a3aab1', 'editorBracketHighlight.foreground2': '#a3aab1', 'editorBracketHighlight.foreground3': '#a3aab1',
  },
})
monaco.editor.defineTheme('keyflow-light', {
  base: 'vs', inherit: true,
  rules: [
    { token: '', foreground: '24292e' }, { token: 'keyword', foreground: '7a3fb0' }, { token: 'number', foreground: 'a8500f' },
    { token: 'string', foreground: '7d6200' }, { token: 'comment', foreground: '737a80', fontStyle: 'italic' }, { token: 'delimiter', foreground: '59626a' },
  ],
  colors: {
    'editor.background': '#ffffff', 'editor.foreground': '#24292e', 'editorCursor.foreground': '#111315', 'editorLineNumber.foreground': '#b3b9be',
    'editorLineNumber.activeForeground': '#59626a', 'editor.selectionBackground': '#a9c7ee', 'editor.inactiveSelectionBackground': '#d3e1f3',
    'editor.lineHighlightBackground': '#00000006', 'editor.lineHighlightBorder': '#00000000',
  },
})

export const options: monaco.editor.IStandaloneEditorConstructionOptions = {
  language: 'python', automaticLayout: true, minimap: { enabled: false }, contextmenu: false, scrollBeyondLastLine: false,
  fontFamily: "'JetBrains Mono Variable', Menlo, monospace", fontLigatures: false, renderLineHighlight: 'line', overviewRulerLanes: 0,
  hideCursorInOverviewRuler: true, overviewRulerBorder: false, folding: false, glyphMargin: false, lineNumbersMinChars: 3, lineDecorationsWidth: 12,
  padding: { top: 14, bottom: 14 }, cursorStyle: 'line', cursorWidth: 3, cursorBlinking: 'smooth', cursorSmoothCaretAnimation: 'on', smoothScrolling: true,
  tabSize: 4, insertSpaces: true, detectIndentation: false, autoIndent: 'full',
  // Brackets preset by a task are treated like "just auto-closed" ones, so typing over them is always allowed
  autoClosingBrackets: 'languageDefined', autoClosingQuotes: 'languageDefined', autoClosingOvertype: 'always', autoClosingDelete: 'always', autoSurround: 'languageDefined',
  quickSuggestions: false, suggestOnTriggerCharacters: false, wordBasedSuggestions: 'off', parameterHints: { enabled: false }, hover: { enabled: 'off' },
  occurrencesHighlight: 'off', selectionHighlight: false, dragAndDrop: false, links: false, unicodeHighlight: { ambiguousCharacters: false, nonBasicASCII: false },
  bracketPairColorization: { enabled: false }, guides: { indentation: false }, matchBrackets: 'always', find: { addExtraSpaceOnTop: false },
  scrollbar: { alwaysConsumeMouseWheel: false, verticalScrollbarSize: 8, horizontalScrollbarSize: 8 }, wordWrap: 'off', stickyScroll: { enabled: false },
}

type Ed = monaco.editor.IStandaloneCodeEditor
const range = (m: monaco.editor.ITextModel, a: number, h: number) => {
  const p = m.getPositionAt(a), q = m.getPositionAt(h)
  return new monaco.Selection(p.lineNumber, p.column, q.lineNumber, q.column)
}

export function readState(ed: Ed): State {
  const m = ed.getModel()!
  return {
    text: m.getValue(),
    sels: (ed.getSelections() ?? []).map(s => ({
      a: m.getOffsetAt({ lineNumber: s.selectionStartLineNumber, column: s.selectionStartColumn }),
      h: m.getOffsetAt({ lineNumber: s.positionLineNumber, column: s.positionColumn }),
    })),
  }
}

/** Auto-closing and auto-indent depend on tokens, which Monaco computes in the background; tokenize before each key so the rules also hold when typing fast */
export function tokenize(ed: Ed) {
  const m = ed.getModel()! as unknown as { getLineCount(): number; tokenization: { forceTokenization(line: number): void } }
  const line = Math.max(...(ed.getSelections() ?? []).map(s => s.endLineNumber))
  m.tokenization.forceTokenization(Math.min(line, m.getLineCount()))
}

/** Loads a state and clears the undo stack; with base, leaves one base → state undo entry */
export function loadState(ed: Ed, s: State, base?: State) {
  const m = ed.getModel()!
  const first = base ?? s
  m.setEOL(monaco.editor.EndOfLineSequence.LF)
  m.setValue(first.text)
  ed.setSelections(first.sels.map(x => range(m, x.a, x.h)))
  if (base) {
    ed.pushUndoStop()
    ed.executeEdits('keyflow', [{ range: m.getFullModelRange(), text: s.text }], s.sels.map(() => new monaco.Selection(1, 1, 1, 1)))
    ed.pushUndoStop()
    ed.setSelections(s.sels.map(x => range(m, x.a, x.h)))
  }
  tokenize(ed)
  ed.setScrollPosition({ scrollTop: 0, scrollLeft: 0 })
  ed.revealPositionInCenterIfOutsideViewport(m.getPositionAt(s.sels[0].h))
}

/** The only place on the whole site that runs editor commands */
export function runCommand(ed: Ed, cmd: string) {
  if (cmd === 'newline') ed.trigger('keyboard', 'type', { text: '\n' })
  else ed.trigger('keyflow', cmd, null)
}

export const toRange = range
export { monaco }
