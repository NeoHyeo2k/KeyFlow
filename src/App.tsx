import { t } from './lib/i18n'
import { Keyboard as KeyboardIcon, Languages, Moon, Sun } from 'lucide-react'
import { Suspense, lazy, useEffect, useState } from 'react'
import { Kbd, cx } from './components/ui'
import { Levels } from './pages/Levels'
import { SettingsPage } from './pages/Settings'
import { Stats } from './pages/Stats'
import { Timed } from './pages/Timed'
import { setSettings, useData } from './lib/store'

const Free = lazy(() => import('./pages/Free'))
const NAV = [
  { id: 'free', name: 'Free practice', key: 'F' }, { id: 'levels', name: 'Levels', key: 'L' }, { id: 'timed', name: 'Timed', key: 'T' },
  { id: 'stats', name: 'Stats', key: 'S' }, { id: 'settings', name: 'Settings', key: ',' },
] as const
type PageId = (typeof NAV)[number]['id']
const read = (): PageId => NAV.find(n => location.hash === '#/' + n.id)?.id ?? 'levels'

export const Loading = () => <p className="p-10 text-center text-muted">{t('Loading editor…')}</p>

export function App() {
  const { settings } = useData()
  const [page, setPage] = useState(read)
  // Remount the page on every nav click, so "Levels" leads from a drill back to the level list
  const [visit, setVisit] = useState(0)
  useEffect(() => { document.documentElement.dataset.theme = settings.theme }, [settings.theme])
  const en = settings.lang === 'en'
  useEffect(() => {
    document.documentElement.lang = en ? 'en' : 'zh-CN'
    document.title = t('KeyFlow · Coding shortcut trainer')
    document.querySelector('meta[name=description]')?.setAttribute('content', t('Practice coding shortcuts in a real code editor and build muscle memory.'))
  }, [en])
  useEffect(() => {
    const f = () => setPage(read())
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  const go = (id: PageId) => { location.hash = '#/' + id; setPage(id); setVisit(v => v + 1) }
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.defaultPrevented) return
      const el = e.target as HTMLElement
      if (el.closest('input, textarea, select, [role=dialog], [data-testid=editor]')) return
      const n = NAV.find(x => x.key === e.key.toUpperCase())
      if (n) { e.preventDefault(); go(n.id) }
    }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [])
  const dark = settings.theme === 'dark'
  return <div className="flex min-h-screen flex-col">
    <header className="border-b border-line">
      <nav aria-label={t('Main navigation')} className="mx-auto flex h-14 max-w-[1180px] items-center gap-1 px-6">
        <button type="button" onClick={() => go('levels')} className="mr-6 flex items-center gap-2.5 text-base font-bold"><KeyboardIcon size={20} className="text-accent" />KeyFlow</button>
        {NAV.map(n => <button key={n.id} type="button" aria-current={page === n.id ? 'page' : undefined} onClick={() => go(n.id)}
          className={cx('flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-1.5 transition-colors', page === n.id ? 'bg-raised text-ink' : 'text-muted hover:text-ink')}>{t(n.name)}<span className="hidden opacity-60 lg:inline"><Kbd small>{n.key}</Kbd></span></button>)}
        <button type="button" lang={en ? 'zh-CN' : 'en'} onClick={() => setSettings({ lang: en ? 'zh' : 'en' })} className="ml-auto flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-muted hover:bg-raised hover:text-ink"><Languages size={16} />{en ? '中文' : 'English'}</button>
        <button type="button" aria-label={dark ? t('Switch to light theme') : t('Switch to dark theme')} title={dark ? t('Switch to light theme') : t('Switch to dark theme')} onClick={() => setSettings({ theme: dark ? 'light' : 'dark' })} className="rounded-lg p-2 text-muted hover:bg-raised hover:text-ink">{dark ? <Sun size={18} /> : <Moon size={18} />}</button>
      </nav>
    </header>
    <Suspense fallback={<Loading />}>
      {page === 'free' && <Free key={visit} />}
      {page === 'levels' && <Levels key={visit} />}
      {page === 'timed' && <Timed key={visit} />}
      {page === 'stats' && <Stats key={visit} />}
      {page === 'settings' && <SettingsPage key={visit} />}
    </Suspense>
  </div>
}
