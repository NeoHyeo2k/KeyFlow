import { t } from '../lib/i18n'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Backup } from '../components/Backup'
import { Keyboard } from '../components/Keyboard'
import { Button, Combo, Kbd, Page, Segmented, Toggle, cx } from '../components/ui'
import { IDENTITY, RESERVED, bindingOf, capsText, comboOf, conflicts, isModifier, modLabel, type Mod, type ModMap } from '../lib/keys'
import { LEVELS } from '../lib/problems'
import { BINDABLE, PROFILES, SUPPORT_LABEL, TRAINABLE, byId, type Support } from '../lib/shortcuts'
import { isWritable, setSettings, useData } from '../lib/store'

const Section = ({ title, desc, children }: { title: string; desc?: string; children: ReactNode }) => <section className="mt-12"><h2 className="text-base font-semibold">{title}</h2>{desc && <p className="mt-1 text-muted">{desc}</p>}<div className="mt-4">{children}</div></section>
const Row = ({ label, children }: { label: string; children: ReactNode }) => <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line py-3"><span>{label}</span>{children}</div>
const MODS: Mod[] = ['Ctrl', 'Alt', 'Meta']
const LOGIC = { Ctrl: 'Control', Alt: 'Option', Meta: 'Command' }

export function SettingsPage() {
  const { settings: s } = useData()
  const custom = s.profile === 'custom'
  const clash = conflicts(s)
  const mapped = MODS.some(m => s.modMap[m] !== m)
  /** The mapping must stay one-to-one, so changing one key swaps it with the other */
  const remap = (phys: Mod, to: Mod) => { const other = MODS.find(m => s.modMap[m] === to)!; setSettings({ modMap: { ...s.modMap, [other]: s.modMap[phys], [phys]: to } as ModMap }) }

  return <Page title={t('Settings')} desc={t('Changes apply immediately and are saved in this browser.')}>
    {!isWritable() && <p className="mt-4 text-bad">{t('The browser blocks local storage. Settings and records will be lost when you close this page.')}</p>}
    <Section title={t('Shortcut profile')} desc={t('Each environment supports different shortcuts. Tasks, hints and checks follow the selected profile.')}>
      <div role="radiogroup" aria-label={t('Shortcut profile')} className="grid gap-3 sm:grid-cols-2">{PROFILES.map(p => <button key={p.id} type="button" role="radio" aria-checked={s.profile === p.id} onClick={() => setSettings({ profile: p.id })}
        className={cx('rounded-xl border p-4 text-left transition-colors', s.profile === p.id ? 'border-accent bg-accent-soft' : 'border-line hover:bg-surface')}><span className="font-semibold">{t(p.name)}</span><span className="mt-1 block text-xs text-muted">{capsText(t(p.desc), s, true)}</span></button>)}</div>
    </Section>

    <Section title={t('Keyboard')} desc={t('Key labels and modifier mapping. The keyboard below shows the keys your browser receives.')}>
      <Detect />
      <Row label={t('Key labels')}><Segmented label={t('Key labels')} value={s.caps} onChange={caps => setSettings({ caps, swapped: false })} options={[{ value: 'mac', label: t('Mac') }, { value: 'win', label: t('Windows') }]} /></Row>
      {s.caps === 'win' && <p className="border-b border-line py-3 text-muted">{t('This changes key names only. You still practice macOS shortcuts: your {cmd} key is Command and your {opt} key is Option.', { cmd: modLabel('Meta', s), opt: modLabel('Alt', s) })}</p>}
      {s.caps === 'win' && <Row label={t('Option and Command are swapped in macOS System Settings')}><Segmented label={t('Swapped in the system')} value={s.swapped ? 1 : 0} onChange={v => setSettings({ swapped: v === 1 })} options={[{ value: 0, label: t('No') }, { value: 1, label: t('Yes') }]} /></Row>}
      <Row label={t('Keyboard size')}><Segmented label={t('Keyboard size')} value={s.kbSize} onChange={kbSize => setSettings({ kbSize })} options={[{ value: '75', label: '75%' }, { value: 'full', label: t('Full size') }]} /></Row>
      {MODS.map(m => <Row key={m} label={t('{key} key acts as', { key: modLabel(m, s) })}><Segmented label={t('{key} key acts as', { key: modLabel(m, s) })} value={s.modMap[m]} onChange={v => remap(m, v)} options={MODS.map(x => ({ value: x, label: LOGIC[x] }))} /></Row>)}
      {mapped && <p className="mt-3 flex flex-wrap items-center gap-3 text-muted">{t('Mapping only applies on this site. VS Code and macOS are unchanged, and remapped keys can still trigger browser shortcuts.')}<Button onClick={() => setSettings({ modMap: { ...IDENTITY } })}>{t('Reset mapping')}</Button></p>}
      <div className="mt-6"><Keyboard config={s} size={s.kbSize} /></div>
    </Section>

    <Section title={t('Practice')}>
      <div className="grid gap-5 sm:grid-cols-2">
        <Toggle on={s.noMouse} onChange={noMouse => setSettings({ noMouse })} label={t('No-mouse challenge')} desc={t('Clicking the editor is a violation and ends your streak')} />
        <Toggle on={s.disableArrows} onChange={disableArrows => setSettings({ disableArrows })} label={t('Disable arrow keys')} desc={capsText(t('Blocks the arrow keys and Shift + arrows. Combinations with Option or Cmd still work.'), s)} />
        <Toggle on={s.tabOut} onChange={tabOut => setSettings({ tabOut })} label={t('Simulate TabOut')} desc={t('Tab jumps over a bracket or quote to the right. Adds matching tasks to level 6.')} />
        <Toggle on={s.showKeyboard} onChange={showKeyboard => setSettings({ showKeyboard })} label={t('Show on-screen keyboard')} />
      </div>
    </Section>
    <Section title={t('Appearance')}>
      <Row label={t('Language')}><Segmented label={t('Language')} value={s.lang} onChange={lang => setSettings({ lang })} options={[{ value: 'zh', label: '中文' }, { value: 'en', label: 'English' }]} /></Row>
      <Row label={t('Theme')}><Segmented label={t('Theme')} value={s.theme} onChange={theme => setSettings({ theme })} options={[{ value: 'dark', label: t('Dark') }, { value: 'light', label: t('Light') }]} /></Row>
      <Row label={t('Code font size')}><Segmented label={t('Code font size')} value={s.fontSize} onChange={fontSize => setSettings({ fontSize })} options={[14, 16, 18, 20, 22].map(v => ({ value: v, label: String(v) }))} /></Row>
    </Section>

    <Section title={t('Data backup')} desc={t('Export your records and settings as a code and keep it somewhere safe. Paste it back after clearing browser data or on another device.')}><Backup /></Section>

    <Section title={t('Shortcuts and where they work')} desc={t('This site runs the editing commands itself. The table shows whether each shortcut also works in the real environment. LeetCode may change its editor and keys, so check the live site.')}>
      {custom ? <p className="mb-3 text-muted">{t('Click Change, then press the new combination. Press Esc to cancel.')}</p> : <p className="mb-3 text-muted">{t('Switch to the Custom profile to change keys.')}</p>}
      <table className="w-full text-left"><thead className="text-xs text-muted"><tr>{[t('Shortcut'), t('Action'), t('Native macOS'), 'VS Code', 'LeetCode', ''].map((h, i) => <th key={i} className="border-b border-line py-2 pr-3 font-normal whitespace-nowrap">{h}</th>)}</tr></thead>
        {LEVELS.slice(0, 6).map(l => <tbody key={l.n}><tr><th colSpan={6} className="pt-5 pb-1 text-xs font-semibold text-muted">Level {l.n} {t(l.name)}</th></tr>
          {TRAINABLE.filter(k => k.level === l.n).map(k => <tr key={k.id} className="border-b border-line align-top">
            <td className="py-2.5 pr-3 whitespace-nowrap">{k.combo ? <Combo combo={k.id === 'tabout' ? 'Tab' : bindingOf(k.id, s)} config={s} small /> : <span className="text-muted">{t('Typing')}</span>}{custom && clash[k.id] && <span className="block text-xs text-bad">{t('Conflicts with “{name}”', { name: t(byId[clash[k.id][0]].name) })}</span>}</td>
            <td className="py-2.5 pr-3">{t(k.name)}{k.note && <span className="block text-xs text-muted">{capsText(t(k.note), s, true)}</span>}</td>
            {k.env.map((e, i) => <td key={i} className="py-2.5 pr-3 text-xs whitespace-nowrap"><Mark v={e} /></td>)}
            <td className="py-1.5 text-right">{custom && BINDABLE.includes(k) && <Recorder id={k.id} />}</td></tr>)}</tbody>)}
      </table>
      {custom && Object.keys(s.custom).length > 0 && <Button className="mt-4" onClick={() => setSettings({ custom: {} })}>{t('Reset all')}</Button>}
    </Section>

    <Section title={t('Keys a web page cannot capture')} desc={t('The browser or macOS handles these first. Practice never uses them, and you cannot bind to them.')}>
      <ul className="grid gap-x-8 gap-y-2 sm:grid-cols-2">{Object.entries(RESERVED).filter(([k]) => k !== 'Escape').map(([k, v]) => <li key={k} className="flex items-center gap-3"><Combo combo={k} config={{ ...s, modMap: IDENTITY }} small /><span className="text-muted">{t(v)}</span></li>)}</ul>
      <p className="mt-4 text-muted">{t('If a practice shortcut does nothing, the system or another app is probably using it. Turn it off in System Settings → Keyboard → Keyboard Shortcuts, or choose another combination in the Custom profile.')}</p>
    </Section>
  </Page>
}

function Mark({ v }: { v: Support }) {
  return <span className={v === 'native' ? 'text-accent' : v === 'conflict' ? 'text-bad' : 'text-muted'}>{t(SUPPORT_LABEL[v])}</span>
}

/** A web page cannot read the keyboard model, so the layout is inferred from the key left of Space */
function Detect() {
  const { settings: s } = useData()
  const [on, setOn] = useState(false)
  const [msg, setMsg] = useState('')
  useEffect(() => {
    if (!on) return
    const f = (e: KeyboardEvent) => {
      e.preventDefault(); e.stopPropagation()
      if (e.key === 'Alt') { setSettings({ caps: 'win', swapped: false }); setMsg(t('Detected Windows key labels.')) }
      else if (e.key === 'Meta') { const win = s.caps === 'win'; setSettings({ swapped: win }); setMsg(win ? t('Detected Windows key labels, with Win and Alt swapped by the system.') : t('Detected Mac key labels. If the key says Alt, set Key labels to Windows and detect again.')) }
      else setMsg(e.key === 'Escape' ? t('Canceled.') : t('That is not the modifier left of the space bar. Try again.'))
      setOn(false)
    }
    window.addEventListener('keydown', f, true)
    return () => window.removeEventListener('keydown', f, true)
  }, [on, s.caps])
  return <Row label={t('Detect keyboard layout')}><span className="flex items-center gap-3"><span className="text-muted" role="status">{on ? t('Press the key directly left of the space bar') : msg}</span><Button onClick={() => { setMsg(''); setOn(true) }} disabled={on}>{t('Detect')}</Button></span></Row>
}

function Recorder({ id }: { id: string }) {
  const { settings: s } = useData()
  const [on, setOn] = useState(false)
  const [msg, setMsg] = useState('')
  const btn = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!on) return
    const f = (e: KeyboardEvent) => {
      e.preventDefault(); e.stopPropagation()
      if (isModifier(e.key)) return
      if (e.key === 'Escape') { setOn(false); return }
      const c = comboOf(e, s.modMap)
      if (RESERVED[c]) return setMsg(t('Not available: {why}', { why: t(RESERVED[c]) }))
      if (!/^(Ctrl|Alt|Meta|Shift\+Meta)\+/.test(c)) return setMsg(capsText(t('Include Ctrl, Option or Cmd'), s, true))
      const next = { ...s.custom, [id]: c }
      if (c === byId[id].combo) delete next[id]
      setSettings({ custom: next }); setMsg(''); setOn(false)
    }
    const stop = () => setOn(false)
    window.addEventListener('keydown', f, true); window.addEventListener('blur', stop)
    return () => { window.removeEventListener('keydown', f, true); window.removeEventListener('blur', stop); btn.current?.focus() }
  }, [on, s, id])
  return <span className="inline-flex items-center gap-2 whitespace-nowrap">
    {on && msg && <span className="text-xs text-bad">{msg}</span>}
    {s.custom[id] && !on && <Button kind="quiet" className="py-1!" onClick={() => { const { [id]: _, ...rest } = s.custom; setSettings({ custom: rest }) }}>{t('Reset')}</Button>}
    <Button ref={btn} className="py-1!" aria-label={t('Change the shortcut for “{name}”', { name: t(byId[id].name) })} onClick={() => { setMsg(''); setOn(!on) }}>{on ? <>{t('Press new keys')}<Kbd small>Esc</Kbd></> : t('Change')}</Button>
  </span>
}
