import { t } from '../lib/i18n'
import { Copy, Import } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { BackupError, decodeBackup, encodeBackup } from '../lib/backup'
import { flushActivity, getData, isWritable, replaceData, totals, type Data } from '../lib/store'
import { Button, Toggle } from './ui'

const brief = (d: Data) => t('{d} days and {n} tasks', { d: Object.values(d.days).filter(x => x.done).length, n: totals(d).done })

export function Backup() {
  const [code, setCode] = useState('')
  const [copied, setCopied] = useState('')
  const [text, setText] = useState('')
  const [pending, setPending] = useState<Data | null>(null)
  const [withSettings, setWith] = useState(true)
  const [msg, setMsg] = useState<{ bad: boolean; text: string } | null>(null)
  const out = useRef<HTMLTextAreaElement>(null)
  const latest = useRef('')

  const exportCode = async () => {
    flushActivity()
    const c = await encodeBackup(getData())
    setCode(c)
    try { await navigator.clipboard.writeText(c); setCopied(t('Copied {n} characters. Save them outside the browser, for example in a notes app.', { n: c.length })) }
    catch { setCopied(t('The browser blocked copying. Select the code below and copy it yourself.')) }
  }
  // Select everything, to make copying by hand easy, unless the user has already moved on to the import field
  useEffect(() => { if (code && document.activeElement?.id !== 'backup-in') out.current?.select() }, [code])

  const edit = (v: string) => { latest.current = v; setText(v); setPending(null); setMsg(null) }
  const check = async () => {
    const v = text
    try { const d = await decodeBackup(v); if (latest.current === v) { setPending(d); setMsg(null) } }
    catch (e) { if (latest.current === v) setMsg({ bad: true, text: e instanceof BackupError ? e.message : t('This code could not be read') }) }
  }
  const apply = () => {
    replaceData(pending!, !withSettings)
    const done = brief(pending!)
    edit('')
    setCode('')
    setMsg(isWritable() ? { bad: false, text: t('Import complete: {x}.', { x: done }) } : { bad: true, text: t('The data is loaded, but the browser cannot save it. It will be lost when you close this page.') })
  }

  const area = 'mt-3 block w-full resize-y rounded-lg border border-line bg-surface p-3 text-xs break-all'
  return <div className="space-y-8">
    <div>
      <div className="flex flex-wrap items-center gap-4"><Button onClick={exportCode}><Copy size={15} />{t('Export and copy code')}</Button><span className="text-muted" role="status">{copied}</span></div>
      <p className="mt-2 text-xs text-muted">{t('Includes your records, settings and the code from Free practice. It is not encrypted, so do not share it publicly.')}</p>
      {code && <textarea ref={out} readOnly rows={4} value={code} aria-label={t('Backup code')} className={area} />}
    </div>
    <div>
      <label htmlFor="backup-in">{t('Import a backup code')}</label>
      <textarea id="backup-in" rows={3} value={text} onChange={e => edit(e.target.value)} spellCheck={false} autoComplete="off" placeholder={t('Paste a code that starts with KEYFLOW1-')} className={area} />
      {pending ? <div className="mt-4 space-y-4" role="group" aria-label={t('Confirm import')}>
        <p>{t('The backup contains {a}. Importing replaces the {b} in this browser. Records are not merged, and this cannot be undone.', { a: brief(pending), b: brief(getData()) })}</p>
        <Toggle on={withSettings} onChange={setWith} label={t('Import settings too')} desc={t('Turn this off to keep this device’s keyboard and shortcut settings')} />
        <div className="flex gap-3"><Button kind="danger" onClick={apply}>{t('Replace and import')}</Button><Button autoFocus onClick={() => setPending(null)}>{t('Cancel')}</Button></div>
      </div> : <div className="mt-3 flex flex-wrap items-center gap-4"><Button disabled={!text.trim()} onClick={check}><Import size={15} />{t('Import')}</Button>{msg && <span role="status" className={msg.bad ? 'text-bad' : 'text-muted'}>{msg.text}</span>}</div>}
    </div>
  </div>
}
