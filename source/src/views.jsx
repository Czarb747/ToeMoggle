import React, { useEffect, useMemo, useState } from 'react'
import Scanner, { buildResult, FootGlyph } from './components/Scanner.jsx'
import FootOverlay from './components/FootOverlay.jsx'
import Arena from './components/Arena.jsx'
import { Modal, Radar, ScoreBars, ShareModal, SimTag, TierBadge, useCountUp } from './components/ui.jsx'
import { CATS, DEFAULT_RUBRIC, PRESETS, SHAPE_INFO, applyPreset, botScored, grade, scoreMetrics } from './lib/rubric.js'
import { AI_LEVELS, START_ELO, TIERS, eloToQuality, eloUpdate, leaderboardPlayers, makePlayer, tierOf } from './lib/game.js'
import { synthFoot, hashStr, SHAPES } from './lib/synth.js'
import { LOADING, uid } from './lib/store.js'
import OnlineRanked, { OnlineLeaderboard } from './online.jsx'
import * as net from './lib/online.js'
import FriendMatch from './friend.jsx'

const ME = '#3dff8b', THEM = '#ff4d6d'

// ---------------- Home ----------------
export function Home({ app }) {
  const [demo, setDemo] = useState(null)
  const [p, setP] = useState(0)
  useEffect(() => {
    let seed = 41, t, raf, alive = true
    const next = () => {
      const { canvas } = synthFoot(seed++, 0.4 + Math.random() * 0.6)
      const r = buildResult(canvas, 'demo'); if (!alive) return
      setDemo(r)
      const s = performance.now()
      const step = n => { const q = Math.min(1, (n - s) / 4200); setP(q); if (q < 1) raf = requestAnimationFrame(step); else t = setTimeout(next, 2200) }
      raf = requestAnimationFrame(step)
    }
    next()
    return () => { alive = false; clearTimeout(t); cancelAnimationFrame(raf) }
  }, [])
  const sc = demo ? scoreMetrics(demo.metrics, app.rubric) : null
  const tier = tierOf(app.profile.elo)
  return (
    <div>
      <section className="relative overflow-hidden border-b border-neon/10 bg-scan">
        <div className="absolute inset-0 bg-grid opacity-60" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-[1240px] items-center gap-8 px-4 py-10 md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] md:py-16">
          <div className="anim-fade">
            <div className="chip mb-4 border border-neon/30 bg-neon/5 text-neon"><span className="h-2 w-2 rounded-full bg-neon anim-flicker" /> Season 1 · The Arch Awakens</div>
            <h1 className="font-display text-[clamp(52px,10vw,104px)] font-bold leading-[.9] text-white">TOE<span className="text-neon text-glow">MOGGLE</span></h1>
            <p className="mt-4 max-w-xl font-display text-2xl text-neon-soft sm:text-3xl">Forget the face card. Check the foot card.</p>
            <p className="mt-3 max-w-lg text-white/65">Scan your foot, get tracked point by point, and score ten categories on a rubric you control. Then take your toes to battle and climb from Bronze to Legendary.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <button className="btn-neon text-lg" onClick={() => app.go('solo')}>Start solo scan</button>
              <button className="btn-ghost text-lg" onClick={() => app.go('battle')}>Toe Battle</button>
              <button className="btn-ghost text-lg" onClick={() => app.go('ranked')}>Ranked</button>
            </div>
            <div className="mt-7 flex flex-wrap items-center gap-4 text-sm text-white/60">
              <span className="flex items-center gap-2"><TierBadge elo={app.profile.elo} size="sm" /> {tier.name} · {app.profile.elo} ELO</span>
              <span>Processed on your device</span>
              <span>Adults only</span>
            </div>
          </div>
          <div className="relative">
            <div className="panel relative p-3 shadow-glow">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-display text-sm text-neon">LIVE DEMO SCAN</span>
                <SimTag>Simulated foot</SimTag>
              </div>
              {demo && <FootOverlay source={demo.img} geo={demo.geo} mode={p < 1 ? 'scan' : 'static'} progress={p} maxH={430} />}
              <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
                <div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-coal-600"><div className="h-full bg-neon" style={{ width: `${p * 100}%` }} /></div>
                  <p className="mt-2 font-display text-sm text-neon-soft">{p < 1 ? LOADING[Math.min(3, Math.floor(p * 4))] : `${demo?.metrics.shape} foot detected`}</p>
                </div>
                <div className="text-right">
                  <div className="label">FOOT CARD</div>
                  <div className="font-display text-4xl font-bold text-neon tabular-nums">{p < 1 ? Math.round(p * 100) + '%' : Math.round(sc?.overall || 0)}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="overflow-hidden border-b border-neon/10 bg-coal-900 py-3" aria-hidden="true">
        <div className="anim-ticker flex w-max gap-10 whitespace-nowrap font-display text-sm text-neon/70">
          {[...Array(2)].flatMap((_, k) => [...LOADING, ...TIERS.map(t => `${t.name.toUpperCase()} TIER`), 'TOE DOMINANCE PENDING'].map((m, i) => <span key={k + '-' + i}>▲ {m}</span>))}
        </div>
      </div>

      <section className="mx-auto max-w-[1240px] px-4 py-12">
        <h2 className="font-display text-3xl font-bold text-white sm:text-4xl">Pick your mode</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {[
            { id: 'solo', t: 'Solo Scan', d: 'Full breakdown of your foot: ten animated category scores, a radar chart, shape class and a shareable card.', cta: 'Scan now' },
            { id: 'battle', t: 'Toe Battle', d: 'Side-by-side against a bot or a consenting adult on the same device. Countdown, category reveals, winner.', cta: 'Start a battle' },
            { id: 'ranked', t: 'Ranked', d: 'ELO ladder with seven tiers from Bronze to Legendary. Win to climb, lose and you slide.', cta: 'Find a match' },
          ].map((m, i) => (
            <button key={m.id} onClick={() => app.go(m.id)} className="panel group p-6 text-left transition hover:shadow-neon focus:outline-none focus-visible:ring-2 focus-visible:ring-neon anim-fade" style={{ animationDelay: `${i * 90}ms` }}>
              <div className="font-display text-5xl font-bold text-neon/20 transition group-hover:text-neon/50">{['SOLO', '1V1', 'ELO'][i]}</div>
              <h3 className="mt-2 font-display text-2xl font-bold text-white">{m.t}</h3>
              <p className="mt-2 text-white/60">{m.d}</p>
              <span className="mt-4 inline-block font-display text-neon">{m.cta} →</span>
            </button>
          ))}
        </div>
      </section>

      <section className="border-y border-neon/10 bg-coal-900/60">
        <div className="mx-auto grid max-w-[1240px] gap-8 px-4 py-12 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <div>
            <h2 className="font-display text-3xl font-bold text-white sm:text-4xl">How scoring works</h2>
            <p className="mt-3 text-white/65">There is no scientifically ideal foot. ToeMoggle measures your photo with on-device image processing (outline detection, width profiles, toe-tip tracking, texture filters), then scores each measurement against an entertainment rubric. You can change every target and weight.</p>
            <button className="btn-ghost mt-5" onClick={() => app.go('rubric')}>Customize the rubric</button>
            <div className="mt-6 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
              {SHAPES.map(s => <div key={s} className="rounded-md bg-coal-800 p-3"><div className="font-display text-neon">{s}</div><div className="text-xs text-white/50">{SHAPE_INFO[s]}</div></div>)}
            </div>
          </div>
          <ol className="grid gap-2 sm:grid-cols-2">
            {CATS.map(c => <li key={c.id} className="rounded-md bg-coal-800 p-3"><div className="font-display font-semibold text-white">{c.name}</div><div className="text-sm text-white/55">{c.desc}</div></li>)}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-[1240px] px-4 py-12">
        <h2 className="font-display text-3xl font-bold text-white sm:text-4xl">Fair play, privacy and safety</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['Stays on your device', 'Images are analyzed in your browser. Nothing is uploaded, stored or published. Refresh and they are gone.'],
            ['You choose what is shared', 'Share cards leave your photo out unless you opt in, every time.'],
            ['Adults only', 'Battles and ranked play are for consenting adults 18+. Local opponents must confirm age and consent before scanning.'],
            ['Report and block', 'Any opponent or leaderboard player can be reported or blocked. Blocked players are never matched with you again.'],
          ].map(([t, d]) => <div key={t} className="panel p-5"><h3 className="font-display text-lg font-bold text-neon">{t}</h3><p className="mt-2 text-sm text-white/60">{d}</p></div>)}
        </div>
        <p className="mt-6 text-sm text-white/45">Keep it fun and nonsexual: feet only, no other body parts. Online ranked pairs real players and shares only handles, scores and foot outlines, never photos. Practice bots are simulated.</p>
      </section>
    </div>
  )
}

// ---------------- Solo ----------------
export function Solo({ app }) {
  const [res, setRes] = useState(null)
  const [share, setShare] = useState(false)
  const sc = res ? scoreMetrics(res.metrics, app.rubric) : null
  const done = r => {
    setRes(r); app.setLastResult(r)
    const s = scoreMetrics(r.metrics, app.rubric)
    app.addHistory({ mode: 'Solo', you: s.overall, shape: r.metrics.shape, simulated: r.simulated })
  }
  return (
    <Page title="Solo Scan" sub="Get the full breakdown of your foot card.">
      {!res && <div className="mx-auto max-w-2xl"><Scanner label="Scan your foot" onDone={done} sound={app.prefs.sound} lastResult={app.lastResult} /></div>}
      {res && sc && <SoloResult res={res} sc={sc} app={app} onAgain={() => setRes(null)} onShare={() => setShare(true)} onDiscard={() => { setRes(null); app.setLastResult(null) }} />}
      <ShareModal open={share} onClose={() => setShare(false)} result={res} scores={sc?.scores} overall={sc?.overall} handle={app.profile.handle} allowPhoto={app.prefs.photoOnCards} />
    </Page>
  )
}

function SoloResult({ res, sc, app, onAgain, onShare, onDiscard }) {
  const o = useCountUp(sc.overall)
  const g = grade(sc.overall)
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,.9fr)_minmax(0,1.1fr)]">
      <div className="panel h-fit p-4">
        <div className="mb-2 flex flex-wrap gap-2">
          <span className="chip bg-neon/10 text-neon">Local analysis</span>
          {res.simulated && <SimTag>Simulated foot</SimTag>}
          {res.confidence < 0.5 && <span className="chip bg-hot/10 text-hot">Low confidence</span>}
        </div>
        <FootOverlay source={res.img} geo={res.geo} maxH={520} />
        {res.confidence < 0.5 && <p className="mt-2 text-sm text-hot/90">The outline was hard to find, so these numbers may be wild. Try a top-down photo of one bare foot on a plain, contrasting floor.</p>}
        <div className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
          <Stat k="Toes tracked" v={res.metrics.toeCount} />
          <Stat k="Length : width" v={res.metrics.lw.toFixed(2)} />
          <Stat k="Confidence" v={Math.round(res.confidence * 100) + '%'} />
        </div>
      </div>
      <div className="space-y-5">
        <div className="panel grid items-center gap-4 p-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div>
            <div className="label">FOOT CARD SCORE</div>
            <div className="font-display text-8xl font-bold leading-none text-neon text-glow tabular-nums">{Math.round(o)}</div>
            <div className="mt-2 font-display text-2xl text-volt">{g.g} · {g.label}</div>
            <div className="mt-4 rounded-md bg-coal-900 p-3">
              <div className="font-display text-lg text-white">{res.metrics.shape} foot</div>
              <div className="text-sm text-white/55">{SHAPE_INFO[res.metrics.shape]}</div>
            </div>
          </div>
          <div className="flex justify-center"><Radar sets={[{ scores: sc.scores, color: ME }]} /></div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-neon" onClick={onShare}>Share results card</button>
          <button className="btn-ghost" onClick={() => app.go('battle')}>Battle with this foot</button>
          <button className="btn-ghost" onClick={onAgain}>Scan again</button>
          <button className="btn-danger" onClick={onDiscard}>Discard photo</button>
        </div>
        <ScoreBars scores={sc.scores} metrics={res.metrics} />
        <p className="text-xs text-white/45">Scores follow your current rubric ({app.rubricName}). Change it in Rubric &amp; privacy and these numbers update instantly. Entertainment only, not a health or beauty assessment.</p>
      </div>
    </div>
  )
}
const Stat = ({ k, v }) => <div className="rounded-md bg-coal-900 p-2"><div className="font-display text-xl text-white">{v}</div><div className="text-xs text-white/50">{k}</div></div>

// ---------------- Toe Battle ----------------
export function Battle({ app }) {
  const [opp, setOpp] = useState(null) // {type:'ai', level} | {type:'local'}
  const [step, setStep] = useState('setup')
  const [mine, setMine] = useState(null)
  const [theirs, setTheirs] = useState(null)
  const [consent, setConsent] = useState(false)
  const [p2name, setP2name] = useState('Player 2')
  const [round, setRound] = useState(0)
  const [share, setShare] = useState(false)
  const [final, setFinal] = useState(null)
  const oppName = opp?.type === 'ai' ? opp.level.name : p2name || 'Player 2'

  const begin = o => { setOpp(o); setMine(null); setTheirs(null); setFinal(null); if (o.type === 'local') setConsent(true); else setStep('scan1') }
  const rematch = () => { setTheirs(null); setFinal(null); setRound(r => r + 1); if (opp.type === 'ai') setStep('scan2'); else { setMine(null); setStep('scan1') } }

  return (
    <Page title="Toe Battle" sub="Side-by-side. Category by category. One winner.">
      {step === 'setup' && (
        <div className="grid gap-4 md:grid-cols-4">
          {AI_LEVELS.map(l => (
            <button key={l.id} className="panel p-5 text-left transition hover:shadow-neon focus:outline-none focus-visible:ring-2 focus-visible:ring-neon" onClick={() => begin({ type: 'ai', level: l })}>
              <SimTag>AI opponent</SimTag>
              <h3 className="mt-3 font-display text-2xl font-bold text-white">{l.name}</h3>
              <p className="mt-1 text-sm text-white/55">{l.blurb}</p>
              <span className="mt-3 inline-block font-display text-neon">Challenge →</span>
            </button>
          ))}
          <button className="panel p-5 text-left transition hover:shadow-neon focus:outline-none focus-visible:ring-2 focus-visible:ring-neon" onClick={() => begin({ type: 'local' })}>
            <span className="chip bg-neon/10 text-neon">Same device</span>
            <h3 className="mt-3 font-display text-2xl font-bold text-white">Local 1v1</h3>
            <p className="mt-1 text-sm text-white/55">Pass the device to another consenting adult. Both feet stay on this device.</p>
            <span className="mt-3 inline-block font-display text-neon">Set up →</span>
          </button>
          <button className="panel p-5 text-left transition hover:shadow-neon focus:outline-none focus-visible:ring-2 focus-visible:ring-neon md:col-span-full" onClick={() => setStep('friend')}>
            <span className="chip bg-hot/15 text-hot">Live video · invite code</span>
            <h3 className="mt-3 font-display text-2xl font-bold text-white">Friend video match</h3>
            <p className="mt-1 text-sm text-white/55">Make a code, send it to a friend, and battle over live video, each on your own phone. Video goes straight between your two phones, with an on-device nudity check that ends the call if it triggers. No audio.</p>
            <span className="mt-3 inline-block font-display text-neon">Start →</span>
          </button>
        </div>
      )}

      {step === 'friend' && <FriendMatch app={app} onExit={() => setStep('setup')} />}

      <Modal open={consent} onClose={() => setConsent(false)} title="Player 2 check-in">
        <ConsentForm name={p2name} setName={setP2name} onOk={() => { setConsent(false); setStep('scan1') }} />
      </Modal>

      {step === 'scan1' && <div className="mx-auto max-w-2xl"><Scanner label={`${app.profile.handle || 'You'}: scan your foot`} sound={app.prefs.sound} lastResult={app.lastResult} onDone={r => { setMine(r); app.setLastResult(r); setStep('scan2') }} /></div>}

      {step === 'scan2' && opp && (
        <div className="mx-auto max-w-2xl">
          {opp.type === 'ai'
            ? <Scanner key={'ai' + round} label={`${oppName} is scanning…`} accent={THEM} sound={app.prefs.sound} auto={{ seed: hashStr(opp.level.id + round + (mine?.id || '')), quality: opp.level.quality, name: oppName }} onDone={r => { setTheirs(r); setStep('fight') }} />
            : <Scanner key={'p2' + round} label={`${oppName}: scan your foot`} accent={THEM} sound={app.prefs.sound} onDone={r => { setTheirs(r); setStep('fight') }} />}
        </div>
      )}

      {step === 'fight' && mine && theirs && (
        <Arena key={round} rubric={app.rubric} sound={app.prefs.sound}
          left={{ name: app.profile.handle || 'You', result: mine, color: ME }}
          right={{ name: oppName, result: theirs, color: THEM, scored: opp.type === 'ai' ? botScored(theirs.metrics, app.rubric, opp.level.quality) : undefined }}
          onFinish={(w, L, R) => { setFinal({ w, L, R }); app.addHistory({ mode: opp.type === 'ai' ? 'Battle · AI' : 'Battle · Local', opponent: oppName, you: L.overall, them: R.overall, result: w === 'left' ? 'Win' : w === 'right' ? 'Loss' : 'Draw', simulated: theirs.simulated || mine.simulated }) }}>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button className="btn-neon" onClick={rematch}>Rematch</button>
            <button className="btn-ghost" onClick={() => setShare(true)}>Share result</button>
            <button className="btn-ghost" onClick={() => { setStep('setup'); setOpp(null) }}>New opponent</button>
            {opp.type === 'local' && <button className="btn-danger" onClick={() => { setTheirs(null); setStep('setup'); setOpp(null) }}>Discard Player 2 photo</button>}
          </div>
        </Arena>
      )}
      <ShareModal open={share && !!final} onClose={() => setShare(false)} result={mine} scores={final?.L.scores} overall={final?.L.overall} handle={app.profile.handle} allowPhoto={app.prefs.photoOnCards}
        extraLine={final ? `${final.w === 'left' ? 'Beat' : final.w === 'right' ? 'Lost to' : 'Tied with'} ${oppName} ${final.L.overall.toFixed(1)} to ${final.R.overall.toFixed(1)}` : ''} />
    </Page>
  )
}

function ConsentForm({ name, setName, onOk }) {
  const [a, setA] = useState(false), [b, setB] = useState(false)
  return (
    <form onSubmit={e => { e.preventDefault(); if (a && b) onOk() }} className="space-y-4">
      <p className="text-white/70">Hand the device to the other player. They need to confirm this themselves.</p>
      <label className="block"><span className="label">Display name</span><input id="p2name" className="input mt-1" value={name} maxLength={18} onChange={e => setName(e.target.value)} /></label>
      <label className="flex items-start gap-3"><input type="checkbox" checked={a} onChange={e => setA(e.target.checked)} /><span className="text-sm text-white/80">I am 18 or older.</span></label>
      <label className="flex items-start gap-3"><input type="checkbox" checked={b} onChange={e => setB(e.target.checked)} /><span className="text-sm text-white/80">I agree to a foot-only scan for this match. My photo stays on this device and is discarded after the match.</span></label>
      <button className="btn-neon w-full" disabled={!(a && b)}>I consent, let’s battle</button>
    </form>
  )
}

// ---------------- Ranked ----------------
export function Ranked({ app }) {
  const [report, setReport] = useState(null)
  const tab = app.rankedTab
  return (
    <Page title="Ranked" sub="Climb the ladder. Every match moves your ELO.">
      <Tabs value={tab} onChange={app.setRankedTab} items={[['online', 'Online'], ['bots', 'Practice vs bots']]} />
      {tab === 'online' ? <OnlineRanked app={app} onReport={setReport} /> : <PracticeRanked app={app} />}
      <ReportModal target={report} onClose={() => setReport(null)} app={app} />
    </Page>
  )
}

function Tabs({ value, onChange, items }) {
  return (
    <div className="mb-5 inline-flex rounded-md bg-coal-800 p-1" role="tablist">
      {items.map(([id, label]) => <button key={id} role="tab" aria-selected={value === id} onClick={() => onChange(id)} className={`btn !min-h-[40px] !px-4 text-sm ${value === id ? 'bg-neon text-coal-950' : 'text-white/70 hover:text-neon'}`}>{label}</button>)}
    </div>
  )
}

function PracticeRanked({ app }) {
  const { profile } = app
  const [step, setStep] = useState('lobby')
  const [opp, setOpp] = useState(null)
  const [mine, setMine] = useState(null)
  const [theirs, setTheirs] = useState(null)
  const [delta, setDelta] = useState(null)
  const [report, setReport] = useState(null)
  const [n, setN] = useState(0)
  const t = tierOf(profile.elo)

  const find = () => {
    setStep('search'); setDelta(null); setTheirs(null)
    let seed = hashStr(uid()), p = makePlayer(seed, profile.elo), guard = 0
    while (app.blocked.some(b => b.id === p.id) && guard++ < 20) p = makePlayer(++seed, profile.elo)
    setTimeout(() => { setOpp(p); setStep('found') }, 2400)
  }
  const finish = (w, L, R) => {
    const s = w === 'left' ? 1 : w === 'right' ? 0 : 0.5
    const d = eloUpdate(profile.elo, opp.elo, s)
    const before = profile.elo
    app.setProfile(pr => ({ ...pr, elo: Math.max(0, pr.elo + d), wins: pr.wins + (s === 1), losses: pr.losses + (s === 0), draws: (pr.draws || 0) + (s === 0.5) }))
    setDelta({ d, before, after: before + d })
    app.addHistory({ mode: 'Ranked', opponent: opp.name, oppId: opp.id, you: L.overall, them: R.overall, result: s === 1 ? 'Win' : s === 0 ? 'Loss' : 'Draw', elo: d, simulated: true })
  }

  return (
    <>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        <aside className="panel h-fit p-5">
          <div className="flex items-center gap-4">
            <TierBadge elo={profile.elo} size="lg" />
            <div>
              <div className="font-display text-2xl font-bold" style={{ color: t.color }}>{t.name}</div>
              <div className="font-display text-white/80">{profile.elo} ELO</div>
            </div>
          </div>
          <div className="mt-4">
            <div className="flex justify-between text-xs text-white/50"><span>{t.name}</span><span>{t.next ? `${t.next.name} at ${t.next.min}` : 'Top tier'}</span></div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-coal-600"><div className="h-full transition-all duration-700" style={{ width: `${t.pct * 100}%`, background: t.color }} /></div>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center"><Stat k="Wins" v={profile.wins} /><Stat k="Losses" v={profile.losses} /><Stat k="Draws" v={profile.draws || 0} /></div>
          <div className="mt-5 space-y-1">
            {TIERS.map(x => <div key={x.name} className={`flex items-center justify-between rounded px-2 py-1 text-sm ${x.name === t.name ? 'bg-white/5' : ''}`}><span className="flex items-center gap-2"><TierBadge elo={x.min} size="sm" /><span style={{ color: x.color }}>{x.name}</span></span><span className="text-white/40">{x.min}+</span></div>)}
          </div>
          <p className="mt-4 text-xs text-white/45">Practice ladder, separate from online ELO. Matchmaking and opponents are simulated: they are bots with procedurally generated feet, rated near your ELO.</p>
        </aside>

        <div>
          {step === 'lobby' && (
            <div className="panel grid min-h-[360px] place-items-center p-8 text-center">
              <div>
                <FootGlyph className="mx-auto h-24 w-24 text-neon anim-flicker" />
                <h3 className="mt-4 font-display text-3xl font-bold text-white">Ready for a ranked match?</h3>
                <p className="mt-2 text-white/60">You will be paired with an adult-verified opponent near {profile.elo} ELO.</p>
                <button className="btn-neon mt-6 text-lg" onClick={find}>Find match</button>
                <div className="mt-3"><SimTag>Simulated matchmaking</SimTag></div>
              </div>
            </div>
          )}
          {step === 'search' && (
            <div className="panel grid min-h-[360px] place-items-center p-8 text-center">
              <div>
                <div className="relative mx-auto h-24 w-24 rounded-full border-2 border-neon ring-pulse" />
                <p className="mt-6 font-display text-2xl text-neon">Searching for opponents…</p>
                <p className="mt-1 text-sm text-white/50">Range {profile.elo - 120} to {profile.elo + 120} · adults only</p>
                <button className="btn-ghost mt-5" onClick={() => setStep('lobby')}>Cancel</button>
              </div>
            </div>
          )}
          {step === 'found' && opp && (
            <div className="space-y-4">
              <OppCard opp={opp} onReport={() => setReport(opp)} onBlock={() => { app.block(opp); setStep('lobby') }} />
              <Scanner key={'r' + n} label="Scan your foot to lock in" sound={app.prefs.sound} lastResult={app.lastResult} onDone={r => { setMine(r); app.setLastResult(r); setStep('oppscan') }} />
            </div>
          )}
          {step === 'oppscan' && opp && <Scanner key={'o' + n} label={`${opp.name} is scanning…`} accent={THEM} sound={app.prefs.sound} auto={{ seed: opp.seed + n * 7, quality: eloToQuality(opp.elo), name: opp.name }} onDone={r => { setTheirs(r); setStep('fight') }} />}
          {step === 'fight' && mine && theirs && (
            <Arena key={'f' + n} rubric={app.rubric} sound={app.prefs.sound} left={{ name: profile.handle || 'You', result: mine, color: ME }} right={{ name: opp.name, result: theirs, color: THEM, scored: botScored(theirs.metrics, app.rubric, eloToQuality(opp.elo)) }} onFinish={finish}>
              {delta && (
                <div className="panel anim-pop mt-4 p-5 text-center">
                  <div className={`font-display text-5xl font-bold ${delta.d >= 0 ? 'text-neon text-glow' : 'text-hot'}`}>{delta.d >= 0 ? '+' : ''}{delta.d} ELO</div>
                  <p className="mt-1 text-white/60">{delta.before} → {delta.after} · {tierOf(delta.after).name}{tierOf(delta.after).index !== tierOf(delta.before).index ? (tierOf(delta.after).index > tierOf(delta.before).index ? ' · PROMOTED!' : ' · Demoted') : ''}</p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <button className="btn-neon" onClick={find}>Next match</button>
                    <button className="btn-ghost" onClick={() => { setN(x => x + 1); setTheirs(null); setDelta(null); setStep('oppscan') }}>Rematch {opp.name}</button>
                    <button className="btn-ghost" onClick={() => setReport(opp)}>Report</button>
                    <button className="btn-danger" onClick={() => { app.block(opp); setStep('lobby') }}>Block</button>
                  </div>
                </div>
              )}
            </Arena>
          )}
        </div>
      </div>
      <ReportModal target={report} onClose={() => setReport(null)} app={app} />
    </>
  )
}

function OppCard({ opp, onReport, onBlock }) {
  const t = tierOf(opp.elo)
  return (
    <div className="panel anim-pop flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="flex items-center gap-3">
        <TierBadge elo={opp.elo} />
        <div>
          <div className="font-display text-xl font-bold text-white">{opp.name}</div>
          <div className="text-sm text-white/55"><span style={{ color: t.color }}>{t.name}</span> · {opp.elo} ELO · {opp.wins}W {opp.losses}L</div>
        </div>
        <SimTag>Bot</SimTag>
      </div>
      <div className="flex gap-2"><button className="btn-ghost !min-h-[40px]" onClick={onReport}>Report</button><button className="btn-danger !min-h-[40px]" onClick={onBlock}>Block</button></div>
    </div>
  )
}

export function ReportModal({ target, onClose, app }) {
  const [reason, setReason] = useState('Inappropriate image')
  const [details, setDetails] = useState('')
  const [alsoBlock, setAlsoBlock] = useState(true)
  const [sent, setSent] = useState(false)
  useEffect(() => { if (target) { setSent(false); setDetails('') } }, [target])
  if (!target) return null
  return (
    <Modal open onClose={onClose} title={sent ? 'Report saved' : `Report ${target.name}`}>
      {sent ? (
        <div className="space-y-4"><p className="text-white/70">Thanks. {target.online ? `Your report was sent${alsoBlock ? ' and the player is blocked' : ''}. Blocked players are never matched with you again.` : `Your report is saved on this device${alsoBlock ? ' and the player is blocked' : ''}. This is a practice bot, so nothing is sent to a server.`}</p><button className="btn-neon w-full" onClick={onClose}>Done</button></div>
      ) : (
        <form className="space-y-3" onSubmit={async e => {
          e.preventDefault()
          app.addReport({ id: target.id, name: target.name, reason, details })
          if (target.online) { try { await net.report(target.id, reason, details, target.matchId); if (alsoBlock) await net.block(target.id) } catch { /* saved locally */ } }
          if (alsoBlock) app.block(target); setSent(true)
        }}>
          {['Inappropriate image', 'Not a foot', 'Sexual content', 'Suspected minor', 'Harassment or hate', 'Cheating', 'Other'].map(r => (
            <label key={r} className="flex min-h-[40px] items-center gap-3 rounded-md bg-coal-900 px-3"><input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} /><span className="text-white/85">{r}</span></label>
          ))}
          <textarea id="report-details" className="input min-h-[80px] py-2" placeholder="Anything else? (optional)" value={details} onChange={e => setDetails(e.target.value)} />
          <label className="flex items-center gap-3"><input type="checkbox" checked={alsoBlock} onChange={e => setAlsoBlock(e.target.checked)} /><span className="text-sm text-white/80">Also block this player</span></label>
          <button className="btn-neon w-full">Submit report</button>
        </form>
      )}
    </Modal>
  )
}

// ---------------- Leaderboard ----------------
export function Leaderboard({ app }) {
  const [q, setQ] = useState('')
  const [tier, setTier] = useState('All')
  const [report, setReport] = useState(null)
  const all = useMemo(() => leaderboardPlayers(40), [])
  const me = { id: 'me', name: app.profile.handle || 'You', elo: app.profile.elo, wins: app.profile.wins, losses: app.profile.losses, me: true }
  const blockedIds = new Set(app.blocked.map(b => b.id))
  const rows = [...all.filter(p => !blockedIds.has(p.id)), me].sort((a, b) => b.elo - a.elo).map((p, i) => ({ ...p, rank: i + 1 }))
    .filter(p => (tier === 'All' || tierOf(p.elo).name === tier) && p.name.toLowerCase().includes(q.toLowerCase()))
  const hidden = all.filter(p => blockedIds.has(p.id)).length
  const [tab, setTab] = useState('online')
  if (tab === 'online') return (
    <Page title="Leaderboard" sub="Season 1 online standings.">
      <Tabs value={tab} onChange={setTab} items={[['online', 'Online players'], ['bots', 'Practice bots']]} />
      <OnlineLeaderboard app={app} onReport={setReport} />
      <ReportModal target={report} onClose={() => setReport(null)} app={app} />
    </Page>
  )
  return (
    <Page title="Leaderboard" sub="Practice ladder." right={<SimTag>Simulated players</SimTag>}>
      <Tabs value={tab} onChange={setTab} items={[['online', 'Online players'], ['bots', 'Practice bots']]} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input id="lb-search" className="input max-w-xs" placeholder="Search players" value={q} onChange={e => setQ(e.target.value)} aria-label="Search players" />
        <div className="flex flex-wrap gap-1">
          {['All', ...TIERS.map(t => t.name)].map(t => <button key={t} onClick={() => setTier(t)} className={`btn !min-h-[38px] !px-3 text-sm ${tier === t ? 'bg-neon text-coal-950' : 'bg-coal-700 text-white/70 hover:text-neon'}`}>{t}</button>)}
        </div>
      </div>
      <div className="panel overflow-x-auto">
        <table className="w-full min-w-[560px] text-left">
          <thead className="text-xs text-neon-soft/70"><tr><th className="p-3">#</th><th className="p-3">Player</th><th className="p-3">Tier</th><th className="p-3 text-right">ELO</th><th className="p-3 text-right">W-L</th><th className="p-3 text-right">Actions</th></tr></thead>
          <tbody>
            {rows.map(p => {
              const t = tierOf(p.elo)
              return (
                <tr key={p.id} className={`border-t border-white/5 ${p.me ? 'bg-neon/10' : ''}`}>
                  <td className="p-3 font-display text-white/60">{p.rank}</td>
                  <td className="p-3 font-semibold text-white">{p.name}{p.me && <span className="ml-2 chip bg-neon text-coal-950">YOU</span>}</td>
                  <td className="p-3"><span className="flex items-center gap-2"><TierBadge elo={p.elo} size="sm" /><span style={{ color: t.color }}>{t.name}</span></span></td>
                  <td className="p-3 text-right font-display tabular-nums text-white">{p.elo}</td>
                  <td className="p-3 text-right tabular-nums text-white/60">{p.wins}-{p.losses}</td>
                  <td className="p-3 text-right">{!p.me && <span className="inline-flex gap-1"><button className="rounded px-2 py-2 text-xs text-white/60 hover:text-neon" onClick={() => setReport(p)}>Report</button><button className="rounded px-2 py-2 text-xs text-hot/80 hover:text-hot" onClick={() => app.block(p)}>Block</button></span>}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {!rows.length && <p className="p-6 text-center text-white/50">No players match.</p>}
      </div>
      {hidden > 0 && <p className="mt-3 text-sm text-white/45">{hidden} blocked player{hidden > 1 ? 's' : ''} hidden. Manage them in Rubric &amp; privacy.</p>}
      <ReportModal target={report} onClose={() => setReport(null)} app={app} />
    </Page>
  )
}

// ---------------- History ----------------
export function History({ app }) {
  const [confirm, setConfirm] = useState(false)
  const h = app.history
  const wins = h.filter(x => x.result === 'Win').length, games = h.filter(x => x.result).length
  return (
    <Page title="Match history" sub="Scores only. Photos are never saved." right={h.length > 0 && <button className="btn-danger" onClick={() => setConfirm(true)}>Clear history</button>}>
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat k="Entries" v={h.length} /><Stat k="Battles" v={games} /><Stat k="Win rate" v={games ? Math.round((wins / games) * 100) + '%' : '--'} /><Stat k="Best score" v={h.length ? Math.max(...h.map(x => x.you)).toFixed(1) : '--'} />
      </div>
      {!h.length ? (
        <div className="panel p-10 text-center"><p className="text-white/60">No matches yet.</p><button className="btn-neon mt-4" onClick={() => app.go('battle')}>Start a Toe Battle</button></div>
      ) : (
        <ul className="space-y-2">
          {h.map(x => (
            <li key={x.id} className="panel grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-4 anim-fade">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display font-bold text-white">{x.mode}</span>
                  {x.opponent && <span className="text-white/60">vs {x.opponent}</span>}
                  {x.simulated && <SimTag />}
                </div>
                <div className="text-xs text-white/45">{new Date(x.at).toLocaleString()}{x.shape ? ` · ${x.shape} foot` : ''}</div>
              </div>
              <div className="text-right">
                <div className="font-display text-lg tabular-nums text-white">{x.you.toFixed(1)}{x.them != null && <span className="text-white/40"> – {x.them.toFixed(1)}</span>}</div>
                {x.result && <div className={`font-display text-sm ${x.result === 'Win' ? 'text-neon' : x.result === 'Loss' ? 'text-hot' : 'text-white/60'}`}>{x.result}{x.elo != null ? ` · ${x.elo >= 0 ? '+' : ''}${x.elo} ELO` : ''}</div>}
              </div>
            </li>
          ))}
        </ul>
      )}
      <Modal open={confirm} onClose={() => setConfirm(false)} title="Clear match history?">
        <p className="text-white/70">This removes all {h.length} entries from this device. Your ELO stays as it is.</p>
        <div className="mt-4 grid grid-cols-2 gap-2"><button className="btn-ghost" onClick={() => setConfirm(false)}>Keep</button><button className="btn-danger" onClick={() => { app.clearHistory(); setConfirm(false) }}>Clear</button></div>
      </Modal>
    </Page>
  )
}

// ---------------- Rubric & privacy ----------------
export function Rubric({ app }) {
  const { rubric: r, setRubric } = app
  const [wipe, setWipe] = useState(false)
  const set = (k, v) => setRubric(x => ({ ...x, [k]: v }))
  const setW = (k, v) => setRubric(x => ({ ...x, weights: { ...x.weights, [k]: v } }))
  const preview = app.lastResult ? scoreMetrics(app.lastResult.metrics, r) : null
  return (
    <Page title="Rubric & privacy" sub="Your game, your rules. Changes apply to every score instantly.">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <section className="panel p-5">
            <h2 className="font-display text-xl font-bold text-white">Presets</h2>
            <div className="mt-3 flex flex-wrap gap-2">{Object.keys(PRESETS).map(p => <button key={p} className="btn-ghost !min-h-[40px]" onClick={() => setRubric(applyPreset(p))}>{p}</button>)}</div>
            {preview && <p className="mt-3 text-sm text-neon-soft">Your last scan scores <b className="font-display text-lg text-neon">{preview.overall.toFixed(1)}</b> under this rubric.</p>}
          </section>
          <section className="panel p-5">
            <h2 className="font-display text-xl font-bold text-white">Category weights</h2>
            <p className="text-sm text-white/50">0 turns a category off. 3 makes it count triple.</p>
            <div className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {CATS.map(c => (
                <label key={c.id} className="block">
                  <span className="flex justify-between text-sm text-white/80"><span>{c.name}</span><span className="font-display text-neon">{(r.weights[c.id] ?? 1).toFixed(1)}×</span></span>
                  <input id={'w-' + c.id} type="range" min="0" max="3" step="0.1" value={r.weights[c.id] ?? 1} onChange={e => setW(c.id, +e.target.value)} className="w-full" />
                </label>
              ))}
            </div>
          </section>
          <section className="panel p-5">
            <h2 className="font-display text-xl font-bold text-white">Targets</h2>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              <div>
                <span className="label">Preferred arch</span>
                <div className="mt-1 grid grid-cols-3 gap-1">{['flat', 'medium', 'high'].map(a => <button key={a} onClick={() => set('archPref', a)} className={`btn !min-h-[40px] !px-2 text-sm capitalize ${r.archPref === a ? 'bg-neon text-coal-950' : 'bg-coal-700 text-white/70'}`}>{a}</button>)}</div>
              </div>
              <label className="block"><span className="label">Favourite foot shape</span>
                <select id="shapePref" className="input mt-1" value={r.shapePref} onChange={e => set('shapePref', e.target.value)}><option value="any">No favourite</option>{SHAPES.map(s => <option key={s}>{s}</option>)}</select>
              </label>
              <Slider id="lw" label="Length-to-width target" v={r.lwTarget} min={2.1} max={3.2} step={0.05} fmt={v => v.toFixed(2)} on={v => set('lwTarget', v)} />
              <Slider id="toe" label="Toe share of length" v={r.toeRatioTarget} min={0.15} max={0.32} step={0.01} fmt={v => Math.round(v * 100) + '%'} on={v => set('toeRatioTarget', v)} />
              <Slider id="heel" label="Heel-to-forefoot width" v={r.heelTarget} min={0.5} max={0.8} step={0.01} fmt={v => Math.round(v * 100) + '%'} on={v => set('heelTarget', v)} />
              <Slider id="strict" label="Judge strictness" v={r.strictness} min={0.5} max={2} step={0.1} fmt={v => v.toFixed(1) + '×'} on={v => set('strictness', v)} />
            </div>
            <button className="btn-ghost mt-5" onClick={() => setRubric(DEFAULT_RUBRIC)}>Reset to defaults</button>
          </section>
        </div>

        <div className="space-y-5">
          <section className="panel p-5">
            <h2 className="font-display text-xl font-bold text-white">Profile</h2>
            <label className="mt-3 block"><span className="label">Handle</span><input id="handle" className="input mt-1" maxLength={18} value={app.profile.handle} onChange={e => app.setProfile(p => ({ ...p, handle: e.target.value.replace(/[^\w.-]/g, '') }))} /></label>
            <label className="mt-4 flex items-center gap-3"><input id="sound" type="checkbox" checked={app.prefs.sound} onChange={e => app.setPrefs(p => ({ ...p, sound: e.target.checked }))} /><span className="text-white/80">Sound effects</span></label>
            <button className="btn-ghost mt-4" onClick={() => app.setProfile(p => ({ ...p, elo: START_ELO, wins: 0, losses: 0, draws: 0 }))}>Reset ranked progress</button>
          </section>
          <section className="panel p-5">
            <h2 className="font-display text-xl font-bold text-white">Privacy</h2>
            <ul className="mt-2 space-y-1 text-sm text-white/60">
              <li>Photos are processed in your browser and never uploaded.</li>
              <li>Photos are never saved. History keeps scores only.</li>
              <li>Settings and history live in this browser’s storage.</li>
            </ul>
            <label className="mt-4 flex items-start gap-3"><input id="photoCards" type="checkbox" checked={app.prefs.photoOnCards} onChange={e => app.setPrefs(p => ({ ...p, photoOnCards: e.target.checked }))} /><span className="text-white/80">Allow photos on share cards <span className="block text-xs text-white/45">You still opt in on each card. Off by default.</span></span></label>
            <button className="btn-ghost mt-4" onClick={() => app.setLastResult(null)} disabled={!app.lastResult}>Discard current session photo</button>
          </section>
          <section className="panel p-5">
            <h2 className="font-display text-xl font-bold text-white">Blocked players</h2>
            {!app.blocked.length ? <p className="mt-2 text-sm text-white/50">Nobody blocked.</p> : (
              <ul className="mt-2 space-y-1">{app.blocked.map(b => <li key={b.id} className="flex items-center justify-between rounded bg-coal-900 px-3 py-1"><span className="text-white/80">{b.name}</span><button className="px-2 py-2 text-sm text-neon" onClick={() => { if (b.online) net.unblock(b.id).catch(() => {}); app.unblock(b.id) }}>Unblock</button></li>)}</ul>
            )}
            <h3 className="mt-4 font-display text-white">Reports you filed</h3>
            {!app.reports.length ? <p className="mt-1 text-sm text-white/50">None.</p> : <ul className="mt-1 space-y-1 text-sm text-white/60">{app.reports.map((x, i) => <li key={i}>{x.name}: {x.reason} · {new Date(x.at).toLocaleDateString()}</li>)}</ul>}
          </section>
          <section className="panel border-hot/20 p-5">
            <h2 className="font-display text-xl font-bold text-hot">Danger zone</h2>
            <button className="btn-danger mt-3" onClick={() => setWipe(true)}>Delete all ToeMoggle data</button>
          </section>
        </div>
      </div>
      <Modal open={wipe} onClose={() => setWipe(false)} title="Delete everything?">
        <p className="text-white/70">This wipes your rating, history, rubric, blocks and reports from this browser. It cannot be undone.</p>
        <div className="mt-4 grid grid-cols-2 gap-2"><button className="btn-ghost" onClick={() => setWipe(false)}>Cancel</button><button className="btn-danger" onClick={() => { app.wipe(); setWipe(false) }}>Delete</button></div>
      </Modal>
    </Page>
  )
}
function Slider({ id, label, v, min, max, step, fmt, on }) {
  return (
    <label className="block">
      <span className="flex justify-between text-sm text-white/80"><span>{label}</span><span className="font-display text-neon">{fmt(v)}</span></span>
      <input id={id} type="range" min={min} max={max} step={step} value={v} onChange={e => on(+e.target.value)} className="w-full" />
    </label>
  )
}

export function Page({ title, sub, right, children }) {
  return (
    <div className="mx-auto max-w-[1240px] px-4 py-8 anim-fade">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="font-display text-4xl font-bold text-white sm:text-5xl">{title}</h1>{sub && <p className="mt-1 text-white/60">{sub}</p>}</div>
        {right}
      </div>
      {children}
    </div>
  )
}
