import React, { useCallback, useEffect, useState } from 'react'
import { Home, Solo, Battle, Ranked, Leaderboard, History, Rubric } from './views.jsx'
import { FootGlyph } from './components/Scanner.jsx'
import { TierBadge } from './components/ui.jsx'
import { DEFAULT_RUBRIC, PRESETS, applyPreset } from './lib/rubric.js'
import { START_ELO, tierOf } from './lib/game.js'
import { usePersist, clearAll, uid } from './lib/store.js'

const ROUTES = { '': Home, solo: Solo, battle: Battle, ranked: Ranked, leaderboard: Leaderboard, history: History, rubric: Rubric }
const NAV = [['solo', 'Solo'], ['battle', 'Toe Battle'], ['ranked', 'Ranked'], ['leaderboard', 'Leaderboard'], ['history', 'History'], ['rubric', 'Rubric & privacy']]
const readHash = () => { const h = location.hash.replace('#', ''); return h in ROUTES ? h : '' }

export default function App() {
  const [route, setRoute] = useState(readHash)
  const [menu, setMenu] = useState(false)
  const [profile, setProfile] = usePersist('tm_profile', { handle: '', elo: START_ELO, wins: 0, losses: 0, draws: 0, adult: false, agreed: false })
  const [rubric, setRubric] = usePersist('tm_rubric', DEFAULT_RUBRIC)
  const [history, setHistory] = usePersist('tm_history', [])
  const [blocked, setBlocked] = usePersist('tm_blocked', [])
  const [reports, setReports] = usePersist('tm_reports', [])
  const [prefs, setPrefs] = usePersist('tm_prefs', { sound: true, photoOnCards: false })
  const [lastResult, setLastResult] = useState(null) // in memory only, never persisted
  const [under, setUnder] = useState(false)
  const [online, setOnline] = useState(null)
  const [rankedTab, setRankedTab] = useState('online')

  useEffect(() => { const f = () => { setRoute(readHash()); setMenu(false); window.scrollTo(0, 0) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  const go = useCallback(r => { if (location.hash.replace('#', '') === r) { window.scrollTo(0, 0); return } location.hash = r }, [])

  const rubricName = Object.keys(PRESETS).find(p => JSON.stringify(applyPreset(p)) === JSON.stringify(rubric)) || 'custom'
  const app = {
    go, profile, setProfile, rubric: { ...DEFAULT_RUBRIC, ...rubric, weights: { ...DEFAULT_RUBRIC.weights, ...(rubric.weights || {}) } }, setRubric, rubricName,
    history, addHistory: e => setHistory(h => [{ id: uid(), at: Date.now(), ...e }, ...h].slice(0, 200)), clearHistory: () => setHistory([]),
    blocked, block: p => setBlocked(b => b.some(x => x.id === p.id) ? b : [...b, { id: p.id, name: p.name, online: !!p.online }]), unblock: id => setBlocked(b => b.filter(x => x.id !== id)),
    reports, addReport: r => setReports(x => [{ ...r, at: Date.now() }, ...x]),
    prefs, setPrefs, lastResult, setLastResult, online, setOnline, rankedTab, setRankedTab: t => { setRankedTab(t); window.scrollTo(0, 0) },
    wipe: () => { clearAll(); setProfile({ handle: '', elo: START_ELO, wins: 0, losses: 0, draws: 0, adult: true, agreed: true }); setRubric(DEFAULT_RUBRIC); setHistory([]); setBlocked([]); setReports([]); setPrefs({ sound: true, photoOnCards: false }); setLastResult(null) },
  }
  const View = ROUTES[route]
  const shownElo = online?.elo ?? profile.elo
  const t = tierOf(shownElo)

  if (under) return <Gate><h1 className="font-display text-4xl font-bold text-white">Adults only</h1><p className="mt-3 text-white/65">ToeMoggle is for people 18 and older. Come back when you’re 18.</p><button className="btn-ghost mt-6" onClick={() => setUnder(false)}>Go back</button></Gate>
  if (!profile.adult || !profile.agreed) return <AgeGate onEnter={handle => setProfile(p => ({ ...p, adult: true, agreed: true, handle: handle || p.handle }))} onUnder={() => setUnder(true)} />

  return (
    <div className="min-h-screen bg-coal-950 text-white">
      <header className="sticky top-0 z-30 border-b border-neon/10 bg-coal-950/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between gap-3 px-4">
          <a href="#" onClick={e => { e.preventDefault(); location.hash = '' }} className="flex items-center gap-2 font-display text-xl font-bold tracking-wide" aria-label="ToeMoggle home">
            <FootGlyph className="h-8 w-8 text-neon" /><span>TOE<span className="text-neon">MOGGLE</span></span>
          </a>
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
            {NAV.map(([id, label]) => <a key={id} href={'#' + id} className={`rounded px-3 py-2 text-sm font-semibold transition ${route === id ? 'bg-neon/10 text-neon' : 'text-white/65 hover:text-neon'}`}>{label}</a>)}
          </nav>
          <div className="flex items-center gap-2">
            <a href="#ranked" className="hidden items-center gap-2 rounded-full border border-white/10 py-1 pl-1 pr-3 sm:flex" title="Your rank"><TierBadge elo={shownElo} size="sm" /><span className="font-display text-sm" style={{ color: t.color }}>{shownElo}</span></a>
            <button className="btn-ghost !min-h-[42px] !px-3 lg:hidden" onClick={() => setMenu(m => !m)} aria-expanded={menu} aria-label="Menu">{menu ? '✕' : '☰'}</button>
          </div>
        </div>
        {menu && (
          <nav className="border-t border-neon/10 bg-coal-900 px-4 py-2 lg:hidden anim-fade" aria-label="Mobile">
            {NAV.map(([id, label]) => <a key={id} href={'#' + id} onClick={() => setMenu(false)} className={`block rounded px-3 py-3 font-semibold ${route === id ? 'text-neon' : 'text-white/75'}`}>{label}</a>)}
          </nav>
        )}
      </header>
      <main><View key={route} app={app} /></main>
      <footer className="border-t border-neon/10 bg-coal-900">
        <div className="mx-auto grid max-w-[1240px] gap-6 px-4 py-10 md:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <div className="flex items-center gap-2 font-display text-lg font-bold"><FootGlyph className="h-6 w-6 text-neon" /><span>TOE<span className="text-neon">MOGGLE</span></span></div>
            <p className="mt-2 max-w-xl text-sm text-white/50">Forget the face card. Check the foot card. An entertainment game for adults. Scores come from a customizable rubric, not a medical, health or beauty standard. Feet only, keep it nonsexual. Images are processed locally and never stored. Online ranked pairs real players and shares only handles, scores and outlines. Practice bots are simulated.</p>
          </div>
          <nav className="flex flex-wrap gap-x-5 gap-y-2 text-sm" aria-label="Footer">
            {NAV.map(([id, label]) => <a key={id} href={'#' + id} className="text-white/60 hover:text-neon">{label}</a>)}
          </nav>
        </div>
      </footer>
    </div>
  )
}

function Gate({ children }) {
  return <div className="grid min-h-screen place-items-center bg-scan p-4"><div className="absolute inset-0 bg-grid opacity-50" aria-hidden="true" /><div className="panel relative w-full max-w-lg p-8 text-center anim-pop">{children}</div></div>
}

function AgeGate({ onEnter, onUnder }) {
  const [ok, setOk] = useState(false)
  const [handle, setHandle] = useState('')
  return (
    <Gate>
      <FootGlyph className="mx-auto h-16 w-16 text-neon anim-flicker" />
      <h1 className="mt-3 font-display text-5xl font-bold leading-none">TOE<span className="text-neon text-glow">MOGGLE</span></h1>
      <p className="mt-3 font-display text-xl text-neon-soft">Forget the face card. Check the foot card.</p>
      <form className="mt-6 space-y-4 text-left" onSubmit={e => { e.preventDefault(); if (ok) onEnter(handle.replace(/[^\w.-]/g, '')) }}>
        <label className="block"><span className="label">Pick a handle (optional)</span><input id="gate-handle" className="input mt-1" maxLength={18} placeholder="ArchNemesis" value={handle} onChange={e => setHandle(e.target.value)} /></label>
        <label className="flex items-start gap-3 rounded-md bg-coal-900 p-3"><input type="checkbox" checked={ok} onChange={e => setOk(e.target.checked)} /><span className="text-sm text-white/80">I’m 18 or older, I’ll only scan feet, and I’ll keep it nonsexual. I understand scores are for fun and that photos are processed on my device and never stored.</span></label>
        <button className="btn-neon w-full text-lg" disabled={!ok}>Enter ToeMoggle</button>
        <button type="button" className="w-full py-2 text-sm text-white/50 hover:text-white" onClick={onUnder}>I’m under 18</button>
      </form>
    </Gate>
  )
}
