import { t } from '../lib/i18n'
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'
import { comboOf, commandOf, isBrowserKey, isClipboardKey, isModifier, isPrintable, resolve, type KeyConfig } from '../lib/keys'
import { loadState, monaco, options, readState, runCommand, tokenize, toRange } from '../lib/monaco'
import { byId, type Shortcut } from '../lib/shortcuts'
import { isCloser, type State } from '../lib/sim'

export interface EditorHandle {
  load(s: State, base?: State): void
  focus(): void
  state(): State
  /** Show the target cursor / selection; null clears it */
  target(s: State | null): void
}
export interface EditorEvents {
  /** Return false to block the command */
  onShortcut?(s: Shortcut, repeat: boolean): boolean
  onType?(ch: string, repeat: boolean): boolean
  onUnknown?(combo: string): void
  onChange?(s: State): void
  onEscape?(): void
  onMouse?(): void
  onIme?(): void
  onFocus?(focused: boolean): void
}
interface Props extends EditorEvents {
  ref?: Ref<EditorHandle>
  config: KeyConfig
  theme: 'dark' | 'light'
  fontSize: number
  initial?: string
  /** Whether the mouse may move the cursor */
  mouse?: boolean
  clipboard?: boolean
}

export function CodeEditor(props: Props) {
  const host = useRef<HTMLDivElement>(null)
  const ed = useRef<monaco.editor.IStandaloneCodeEditor>(null)
  const latest = useRef(props)
  latest.current = props
  const deco = useRef<monaco.editor.IEditorDecorationsCollection>(null)
  const widget = useRef<{ pos: monaco.IPosition | null; w: monaco.editor.IContentWidget }>(null)
  const loading = useRef(false)

  useEffect(() => {
    const el = host.current!
    const e = monaco.editor.create(el, { ...options, ariaLabel: t('Code practice editor. Press Esc to leave or open the menu.'), value: latest.current.initial ?? '', theme: 'keyflow-' + latest.current.theme, fontSize: latest.current.fontSize, lineHeight: 1.65 })
    ed.current = e
    deco.current = e.createDecorationsCollection()
    const node = document.createElement('div')
    node.className = 'goal-caret'
    node.setAttribute('aria-hidden', 'true')
    const g = { pos: null as monaco.IPosition | null, w: { getId: () => 'keyflow.goal', getDomNode: () => node, getPosition: () => g.pos && { position: g.pos, preference: [monaco.editor.ContentWidgetPositionPreference.EXACT] } } }
    widget.current = g
    e.addContentWidget(g.w)
    void document.fonts?.ready.then(() => monaco.editor.remeasureFonts())

    // One key press can fire a content event and then a cursor event; read once after both, so a half-way state is never judged
    let queued = false
    const changed = () => {
      if (queued || loading.current) return
      queued = true
      queueMicrotask(() => { queued = false; if (ed.current === e && !loading.current) latest.current.onChange?.(readState(e)) })
    }
    const subs = [
      e.onDidChangeModelContent(changed), e.onDidChangeCursorSelection(changed),
      e.onDidFocusEditorWidget(() => latest.current.onFocus?.(true)), e.onDidBlurEditorWidget(() => latest.current.onFocus?.(false)),
    ]

    const block = (ev: Event) => { ev.preventDefault(); ev.stopPropagation() }
    // Intercept in the capture phase: handled keys never reach Monaco, so nothing runs twice
    const onKey = (ev: KeyboardEvent) => {
      const p = latest.current
      if (isModifier(ev.key)) return
      if (ev.isComposing || ev.keyCode === 229) { p.onIme?.(); return }
      if (ev.key === 'Escape') { block(ev); if (!ev.repeat) p.onEscape?.(); return }
      const combo = comboOf(ev, p.config.modMap)
      const pos = e.getPosition()!, m = e.getModel()!
      const sel = e.getSelection()!
      const closer = sel.isEmpty() && isCloser(m.getLineContent(pos.lineNumber)[pos.column - 1])
      const s = resolve(combo, p.config, closer)
      if (s) {
        block(ev)
        // Ignore key repeat for whole-line commands, so one press cannot change several lines
        if (ev.repeat && !byId[s.id].repeat) return
        if (p.onShortcut?.(s, ev.repeat) !== false) { tokenize(e); runCommand(e, commandOf(s.id, p.config)) }
      } else if (isPrintable(ev, p.config.modMap)) {
        if (p.onType?.(ev.key, ev.repeat) === false) block(ev)
        else { tokenize(e); ev.stopPropagation() } // Let the browser produce the input; Monaco receives it from the input event
      } else if ((p.clipboard && isClipboardKey(ev)) || isBrowserKey(ev) || /^F\d+$/.test(ev.key)) ev.stopPropagation()
      else { block(ev); if (!ev.repeat) p.onUnknown?.(combo) }
    }
    const onMouse = (ev: MouseEvent) => {
      const p = latest.current
      if (p.mouse) { if (ev.type === 'pointerdown') p.onMouse?.(); return }
      const had = e.hasTextFocus()
      block(ev)
      // A click while unfocused only focuses the editor and does not count as moving the cursor
      if (ev.type !== 'pointerdown') return
      if (had) p.onMouse?.()
      else e.focus()
    }
    const mice = ['pointerdown', 'mousedown', 'dblclick', 'contextmenu'] as const
    el.addEventListener('keydown', onKey, true)
    mice.forEach(n => el.addEventListener(n, onMouse as EventListener, true))
    const noPaste = (ev: Event) => { if (!latest.current.clipboard) block(ev) }
    ;['paste', 'cut', 'drop'].forEach(t => el.addEventListener(t, noPaste, true))
    return () => {
      el.removeEventListener('keydown', onKey, true)
      mice.forEach(n => el.removeEventListener(n, onMouse as EventListener, true))
      ;['paste', 'cut', 'drop'].forEach(t => el.removeEventListener(t, noPaste, true))
      subs.forEach(s => s.dispose())
      ed.current = null
      e.getModel()?.dispose()
      e.dispose()
    }
  }, [])

  useEffect(() => { monaco.editor.setTheme('keyflow-' + props.theme) }, [props.theme])
  useEffect(() => { ed.current?.updateOptions({ fontSize: props.fontSize }); widget.current!.w.getDomNode().style.fontSize = props.fontSize + 'px' }, [props.fontSize])

  useImperativeHandle(props.ref, () => ({
    load(s, base) {
      loading.current = true
      try { loadState(ed.current!, s, base) } finally { loading.current = false }
    },
    focus: () => ed.current?.focus(),
    state: () => readState(ed.current!),
    target(s) {
      const e = ed.current!, m = e.getModel()!, g = widget.current!
      const one = s && s.sels.length === 1 && s.sels[0].a === s.sels[0].h
      g.pos = one ? m.getPositionAt(s.sels[0].h) : null
      e.layoutContentWidget(g.w)
      deco.current!.set(s && !one ? s.sels.map(x => ({ range: monaco.Range.lift(toRange(m, Math.min(x.a, x.h), Math.max(x.a, x.h))), options: { className: 'goal-sel' } })) : [])
    },
  }), [])

  return <div ref={host} className="h-full w-full" data-testid="editor" />
}
