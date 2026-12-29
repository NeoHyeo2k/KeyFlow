import { t } from '../lib/i18n'
import { ClipboardPaste, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { CodeEditor, type EditorHandle } from '../components/CodeEditor'
import { EntryKeys, useKeyLog } from '../components/KeyLog'
import { Keyboard } from '../components/Keyboard'
import { Button, Kbd, cx } from '../components/ui'
import { bindingOf, capsText } from '../lib/keys'
import { PLAIN_ARROWS, byId } from '../lib/shortcuts'
import { caret } from '../lib/sim'
import { TOPICS } from '../lib/snippets'
import { flushActivity, getData, recordActivity, recordMouse, update, useData } from '../lib/store'

export default function Free() {
  const { settings: s } = useData()
  const ed = useRef<EditorHandle>(null)
  const [initial] = useState(() => getData().freeText ?? TOPICS[4].code)
  const [topic, setTopic] = useState(4)
  const [msg, setMsg] = useState('')
  const { entries, push } = useKeyLog(s, 9)
  const save = useRef<ReturnType<typeof setTimeout>>(undefined)
  const persist = () => { if (ed.current) { const text = ed.current.state().text; if (text !== getData().freeText) update(() => ({ freeText: text })) } }

  useEffect(() => { ed.current?.focus(); return () => { clearTimeout(save.current); flushActivity() } }, [])
  const load = (text: string) => { ed.current?.load(caret(text, 0)); ed.current?.focus(); update(() => ({ freeText: text })) }
  const paste = async () => {
    try {
      const code = (await navigator.clipboard.readText()).replace(/\r\n?/g, '\n')
      if (code) { load(code); setMsg(t('Loaded code from the clipboard')) } else setMsg(t('The clipboard has no text'))
    } catch { setMsg(capsText(t('The browser blocked clipboard access. Press Cmd + V in the editor to paste.'), s, true)) }
  }

  return <main className="mx-auto flex w-full max-w-[1180px] flex-1 flex-col gap-3 px-6 py-4">
    <div className="flex flex-wrap items-center gap-3">
      <h1 className="font-semibold">{t('Free practice')}</h1>
      <label className="ml-4 flex items-center gap-2 text-muted">{t('Sample code')}
        <select value={topic} onChange={e => { setTopic(+e.target.value); load(TOPICS[+e.target.value].code) }} className="rounded-lg border border-line bg-surface px-2 py-1.5 text-ink">{TOPICS.map((x, i) => <option key={i} value={i}>{t('{a}: {b}', { a: t(x.name), b: t(x.title) })}</option>)}</select>
      </label>
      <Button onClick={() => load(TOPICS[topic].code)}><RotateCcw size={15} />{t('Reset code')}</Button>
      <Button onClick={paste}><ClipboardPaste size={15} />{t('Replace with clipboard')}</Button>
      <span className="text-muted" role="status">{msg}</span>
      <span className="ml-auto flex items-center gap-2 text-xs text-muted"><Kbd small>Esc</Kbd>{t('Leave editor')}</span>
    </div>
    <div className="grid min-h-72 flex-1 grid-cols-[minmax(0,1fr)_300px] gap-5">
      <div className="overflow-hidden rounded-xl border-2 border-line focus-within:border-muted">
        <CodeEditor ref={ed} config={s} theme={s.theme} fontSize={s.fontSize} initial={initial} mouse={!s.noMouse} clipboard
          onShortcut={(k, repeat) => {
            recordActivity()
            const off = s.disableArrows && PLAIN_ARROWS.has(k.id)
            push({ combo: k.id === 'tabout' ? 'Tab' : bindingOf(k.id, s), name: off ? t('Arrow keys are disabled') : t(byId[k.id].name), repeat })
            return !off
          }}
          onType={(text, repeat) => { recordActivity(); push({ text, name: t('Typed text'), repeat }); return true }}
          onUnknown={combo => push({ combo, name: t('Not a shortcut in this profile'), repeat: false })}
          onChange={() => { clearTimeout(save.current); save.current = setTimeout(persist, 600) }}
          onMouse={() => { recordMouse(); setMsg(s.noMouse ? t('No-mouse challenge: the click did not move the cursor') : '') }}
          onEscape={() => { persist(); document.querySelector<HTMLElement>('nav [aria-current=page]')?.focus() }} />
      </div>
      <section aria-label={t('Key log')} className="min-w-0"><h2 className="text-xs text-muted">{t('Recent shortcuts')}</h2>
        <ol className="mt-2 space-y-2.5" data-testid="freelog">{entries.map((e, i) => <li key={e.id} className={cx(i === 0 ? 'rise' : 'opacity-60')}><span className="flex items-center gap-2"><EntryKeys e={e} config={s} small={i > 0} /></span><span className={cx('block', i > 0 && 'text-xs text-muted')}>{e.name}</span></li>)}
          {!entries.length && <li className="text-muted">{t('Press any shortcut in the editor to see what it does.')}</li>}</ol></section>
    </div>
    {s.showKeyboard && <Keyboard config={s} size={s.kbSize} />}
  </main>
}
