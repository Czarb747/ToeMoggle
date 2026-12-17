import React, { useEffect, useRef, useState } from 'react'
import ToeTap from './components/ToeTap.jsx'
import Scanner from './components/Scanner.jsx'
import Arena from './components/Arena.jsx'
import { FootGlyph } from './components/Scanner.jsx'
import { TierBadge } from './components/ui.jsx'
import { DEFAULT_RUBRIC, scoreMetrics } from './lib/rubric.js'
import { tierOf, TIERS } from './lib/game.js'
import * as net from './lib/online.js'
import { joinChannel, liveSender } from './lib/live.js'
import { OpponentLive, EmoteBar, useBubbles, Bubbles } from './components/LivePanel.jsx'

const ME = '#3dff8b', THEM = '#ff4d6d'
const SITE = 'https://czarb747.github.io/ToeMoggle/'

// sign in once per page load and share the result
let signing = null
export function useOnline(app) {
  const [state, setState] = useState({ status: app.online ? 'ready' : 'connecting', error: '' })
  useEffect(() => {
    if (app.online) return
    signing = signing || net.signIn(app.profile.handle)
    signing.then(p => { app.setOnline(p); setState({ status: 'ready', error: '' }) })
      .catch(e => { signing = null; setState({ status: 'error', error: e.message || 'Could not connect' }) })
  }, []) // eslint-disable-line
  const refresh = async () => { const id = await net.me(); if (id) { const p = await net.getProfile(id); if (p) app.setOnline(p) } }
  return { ...state, refresh, retry: () => { signing = null; setState({ status: 'connecting', error: '' }); net.signIn(app.profile.handle).then(p => { app.setOnline(p); setState({ status: 'ready', error: '' }) }).catch(e => setState({ status: 'error', error: e.message })) } }
}

export function OnlineOffline({ error, retry }) {
  const inFrame = location.hostname.endsWith('claude.ai') || location.hostname.endsWith('claudeusercontent.com')
  return (
    <div className="panel p-6 text-center">
      <h3 className="font-display text-2xl font-bold text-white">Online ranked is offline here</h3>
      <p className="mx-auto mt-2 max-w-lg text-white/60">{inFrame ? 'This preview cannot reach the game server.' : error}</p>
      <p className="mt-2 text-white/60">Play online at <a className="text-neon underline" href={SITE}>{SITE.replace('https://', '')}</a></p>
      {!inFrame && <button className="btn-ghost mt-4" onClick={retry}>Try again</button>}
    </div>
  )
}

export default function OnlineRanked({ app, onReport }) {
  const conn = useOnline(app)
  const [step, setStep] = useState('lobby') // lobby | queue | found | waiting | fight | done
  const [matchId, setMatchId] = useState(null)
  const [match, setMatch] = useState(null)
  const [opp, setOpp] = useState(null)
  const [mine, setMine] = useState(null)
  const [wait, setWait] = useState(0)
  const [err, setErr] = useState('')
  const [myId, setMyId] = useState(null)
  const timer = useRef(null)
  const p = app.online
  const chRef = useRef(null)
  const [oppLive, setOppLive] = useState(null)
  const [theirBubbles, pushTheir] = useBubbles()
  const [myBubbles, pushMine] = useBubbles()
  const sendLive = useRef(liveSender(chRef)).current
  useEffect(() => {
    if (!matchId) return
    setOppLive(null)
    const ch = joinChannel('m-' + matchId, (ev, pl) => {
      if (ev === 'live') setOppLive(pl)
      if (ev === 'emote') pushTheir(String(pl.text || ''))
    })
    chRef.current = ch
    return () => { ch.close(); chRef.current = null }
  }, [matchId]) // eslint-disable-line
  const emote = text => { chRef.current?.send('emote', { text }); pushMine(text) }

  useEffect(() => { net.me().then(setMyId) }, [conn.status])
  useEffect(() => () => { clearInterval(timer.current); net.leaveQueue() }, [])

  const side = m => (m && myId && m.p1 === myId ? 'p1' : 'p2')
  const other = m => (side(m) === 'p1' ? 'p2' : 'p1')

  const queue = async () => {
    setErr(''); setStep('queue'); setWait(0); setMine(null); setMatch(null)
    const started = Date.now()
    clearInterval(timer.current)
    const tick = async () => {
      setWait(Math.floor((Date.now() - started) / 1000))
      try {
        const id = await net.findMatch()
        if (id) {
          clearInterval(timer.current)
          const m = await net.getMatch(id)
          const o = await net.getProfile(m.p1 === myId ? m.p2 : m.p1)
          setMatchId(id); setMatch(m); setOpp(o); setStep('found')
        }
      } catch (e) { setErr(e.message) }
    }
    tick(); timer.current = setInterval(tick, 2000)
  }
  const cancel = async () => { clearInterval(timer.current); await net.leaveQueue(); setStep('lobby') }

  const onScan = async r => {
    setMine(r); app.setLastResult(r); setStep('waiting')
    const sc = scoreMetrics(r.metrics, DEFAULT_RUBRIC)
    try {
      const m = await net.submitScan(matchId, sc.scores, r.metrics.shape, net.packGeo(r.geo))
      setMatch(m); poll()
    } catch (e) { setErr(e.message) }
  }
  const poll = () => {
    clearInterval(timer.current)
    const t0 = Date.now()
    const tick = async () => {
      setWait(Math.floor((Date.now() - t0) / 1000))
      try {
        const m = await net.getMatch(matchId)
        setMatch(m)
        if (m.status !== 'active') { clearInterval(timer.current); setStep(m.status === 'done' ? 'fight' : 'lobby') }
      } catch (e) { setErr(e.message) }
    }
    tick(); timer.current = setInterval(tick, 2000)
  }
  const claim = async () => { try { const m = await net.claimTimeout(matchId); setMatch(m); if (m.status === 'done') { clearInterval(timer.current); setStep('fight') } } catch (e) { setErr(e.message) } }

  if (conn.status === 'connecting') return <div className="panel grid min-h-[300px] place-items-center p-8"><div className="text-center"><div className="relative mx-auto h-16 w-16 rounded-full border-2 border-neon ring-pulse" /><p className="mt-4 font-display text-neon">Connecting to the arena…</p></div></div>
  if (conn.status === 'error') return <OnlineOffline error={conn.error} retry={conn.retry} />

  const t = tierOf(p?.elo ?? 1000)
  const meSide = side(match), themSide = other(match)
  const oppName = opp?.handle || 'Opponent'
  const forfeit = match && match.status === 'done' && (!match.p1_scores || !match.p2_scores)

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
      <aside className="panel h-fit p-5">
        <div className="flex items-center gap-4">
          <TierBadge elo={p?.elo ?? 1000} size="lg" />
          <div>
            <div className="font-display text-2xl font-bold" style={{ color: t.color }}>{t.name}</div>
            <div className="font-display text-white/80">{p?.elo} ELO · @{p?.handle}</div>
          </div>
        </div>
        <div className="mt-4">
          <div className="flex justify-between text-xs text-white/50"><span>{t.name}</span><span>{t.next ? `${t.next.name} at ${t.next.min}` : 'Top tier'}</span></div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-coal-600"><div className="h-full transition-all duration-700" style={{ width: `${t.pct * 100}%`, background: t.color }} /></div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          {[['Wins', p?.wins], ['Losses', p?.losses], ['Draws', p?.draws]].map(([k, v]) => <div key={k} className="rounded-md bg-coal-900 p-2"><div className="font-display text-xl text-white">{v ?? 0}</div><div className="text-xs text-white/50">{k}</div></div>)}
        </div>
        <div className="mt-5 space-y-1">{TIERS.map(x => <div key={x.name} className={`flex items-center justify-between rounded px-2 py-1 text-sm ${x.name === t.name ? 'bg-white/5' : ''}`}><span className="flex items-center gap-2"><TierBadge elo={x.min} size="sm" /><span style={{ color: x.color }}>{x.name}</span></span><span className="text-white/40">{x.min}+</span></div>)}</div>
        <p className="mt-4 text-xs text-white/45">Real players, real ELO. Only your handle, scores and foot outline are shared, never your photo. Ranked uses the standard rubric so everyone is judged the same.</p>
      </aside>

      <div>
        {err && <p className="mb-3 rounded-md border border-hot/30 bg-hot/5 p-3 text-sm text-hot">{err}</p>}
        {step === 'lobby' && (
          <div className="panel grid min-h-[360px] place-items-center p-8 text-center">
            <div>
              <FootGlyph className="mx-auto h-24 w-24 text-neon anim-flicker" />
              <h3 className="mt-4 font-display text-3xl font-bold text-white">Find a real opponent</h3>
              <p className="mt-2 text-white/60">You will be paired with another adult player near {p?.elo} ELO. Both of you scan, then the reveal plays on both screens.</p>
              <button className="btn-neon mt-6 text-lg" onClick={queue}>Find match</button>
            </div>
          </div>
        )}
        {step === 'queue' && (
          <div className="panel grid min-h-[360px] place-items-center p-8 text-center">
            <div>
              <div className="relative mx-auto h-24 w-24 rounded-full border-2 border-neon ring-pulse" />
              <p className="mt-6 font-display text-2xl text-neon">Searching for players… {Math.floor(wait / 60)}:{String(wait % 60).padStart(2, '0')}</p>
              <p className="mt-1 text-sm text-white/50">Range widens the longer you wait. Keep this screen open.</p>
              <div className="mt-5"><ToeTap sound={app.prefs.sound} /></div>
              {wait >= 40 && <p className="mx-auto mt-3 max-w-sm text-sm text-volt">Nobody's queued right now. Send a friend the link, or practice against a bot while you wait.</p>}
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <button className="btn-ghost" onClick={cancel}>Cancel</button>
                {wait >= 40 && <button className="btn-ghost" onClick={async () => { await cancel(); app.setRankedTab('bots') }}>Practice vs bot</button>}
              </div>
            </div>
          </div>
        )}
        {step === 'found' && opp && (
          <div className="space-y-4">
            <div className="panel anim-pop flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="flex items-center gap-3">
                <TierBadge elo={opp.elo} />
                <div><div className="font-display text-xl font-bold text-white">{opp.handle}</div><div className="text-sm text-white/55"><span style={{ color: tierOf(opp.elo).color }}>{tierOf(opp.elo).name}</span> · {opp.elo} ELO · {opp.wins}W {opp.losses}L</div></div>
                <span className="chip bg-neon/10 text-neon">Live player</span>
              </div>
              <div className="flex gap-2"><button className="btn-ghost !min-h-[40px]" onClick={() => onReport({ id: opp.id, name: opp.handle, online: true, matchId })}>Report</button><button className="btn-danger !min-h-[40px]" onClick={async () => { await net.block(opp.id).catch(() => {}); app.block({ id: opp.id, name: opp.handle, online: true }); setStep('lobby') }}>Block</button></div>
            </div>
            <p className="text-sm text-white/60">Match found. You have 3 minutes to scan. You'll see their live tracking mesh, and they'll see yours.</p>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="relative"><Scanner key={matchId} liveOnly compact label="You" sound={app.prefs.sound} onDone={onScan} onLive={sendLive} /><Bubbles items={myBubbles} /></div>
              <OpponentLive name={oppName} live={oppLive} bubbles={theirBubbles} />
            </div>
            <EmoteBar onSend={emote} />
          </div>
        )}
        {step === 'waiting' && (
          <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
          <div className="panel relative grid min-h-[300px] place-items-center p-8 text-center"><Bubbles items={myBubbles} />
            <div>
              <div className="relative mx-auto h-20 w-20 rounded-full border-2 border-neon ring-pulse" />
              <p className="mt-5 font-display text-2xl text-neon">Locked in. Waiting for {oppName} to scan…</p>
              <p className="mt-1 text-sm text-white/50">{match && match.created_at ? `Match timer ${Math.max(0, 180 - Math.floor((Date.now() - new Date(match.created_at)) / 1000))}s` : ''}</p>
              {match && Date.now() - new Date(match.created_at) > 180000 && <button className="btn-neon mt-4" onClick={claim}>Opponent timed out: claim the win</button>}
            </div>
          </div>
          <OpponentLive name={oppName} live={oppLive} bubbles={theirBubbles} />
          </div>
          <EmoteBar onSend={emote} />
          </div>
        )}
        {step === 'fight' && match && mine && (
          <Arena key={matchId} rubric={DEFAULT_RUBRIC} sound={app.prefs.sound}
            left={{ name: p?.handle || 'You', result: mine, color: ME, scored: match[meSide + '_scores'] ? { scores: match[meSide + '_scores'], overall: +match[meSide + '_overall'] } : { scores: zero(), overall: 0 } }}
            right={{ name: oppName, color: THEM, result: { remote: true, img: null, geo: match[themSide + '_geo'] || null, metrics: { shape: match[themSide + '_shape'] || (forfeit ? 'No scan' : '?') } }, scored: match[themSide + '_scores'] ? { scores: match[themSide + '_scores'], overall: +match[themSide + '_overall'] } : { scores: zero(), overall: 0 } }}
            onFinish={() => {
              conn.refresh()
              const d = match[meSide + '_delta']
              app.addHistory({ mode: 'Ranked · Online', opponent: oppName, you: +(match[meSide + '_overall'] || 0), them: +(match[themSide + '_overall'] || 0), result: match.winner === myId ? 'Win' : match.winner ? 'Loss' : 'Draw', elo: d, simulated: false })
            }}>
            <div className="panel anim-pop relative mt-4 p-5 text-center">
              <Bubbles items={theirBubbles} />
              <div className="mb-4 flex justify-center"><EmoteBar onSend={emote} /></div>
              {forfeit && <p className="mb-2 text-sm text-volt">Decided by forfeit: one player never scanned.</p>}
              <div className={`font-display text-5xl font-bold ${(match[meSide + '_delta'] ?? 0) >= 0 ? 'text-neon text-glow' : 'text-hot'}`}>{(match[meSide + '_delta'] ?? 0) >= 0 ? '+' : ''}{match[meSide + '_delta'] ?? 0} ELO</div>
              <p className="mt-1 text-white/60">{match[meSide + '_elo']} → {(match[meSide + '_elo'] ?? 0) + (match[meSide + '_delta'] ?? 0)} · {tierOf((match[meSide + '_elo'] ?? 0) + (match[meSide + '_delta'] ?? 0)).name}</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button className="btn-neon" onClick={queue}>Find next match</button>
                <button className="btn-ghost" onClick={() => onReport({ id: opp.id, name: oppName, online: true, matchId })}>Report</button>
                <button className="btn-danger" onClick={async () => { await net.block(opp.id).catch(() => {}); app.block({ id: opp.id, name: oppName, online: true }); setStep('lobby') }}>Block</button>
              </div>
            </div>
          </Arena>
        )}
      </div>
    </div>
  )
}
const zero = () => ({ toeAlignment: 0, symmetry: 0, arch: 0, toeRatio: 0, heel: 0, texture: 0, smoothness: 0, nails: 0, structure: 0, shape: 0 })

export function OnlineLeaderboard({ app, onReport }) {
  const conn = useOnline(app)
  const [rows, setRows] = useState(null)
  const [err, setErr] = useState('')
  useEffect(() => { if (conn.status === 'ready') net.leaderboard().then(setRows).catch(e => setErr(e.message)) }, [conn.status])
  if (conn.status === 'connecting') return <p className="text-white/60">Loading…</p>
  if (conn.status === 'error') return <OnlineOffline error={conn.error} retry={conn.retry} />
  if (err) return <p className="text-hot">{err}</p>
  if (!rows) return <p className="text-white/60">Loading…</p>
  const blocked = new Set(app.blocked.map(b => b.id))
  const list = rows.filter(r => r.wins + r.losses + r.draws > 0 || r.id === app.online?.id).filter(r => !blocked.has(r.id))
  return (
    <div className="panel overflow-x-auto">
      <table className="w-full min-w-[560px] text-left">
        <thead className="text-xs text-neon-soft/70"><tr><th className="p-3">#</th><th className="p-3">Player</th><th className="p-3">Tier</th><th className="p-3 text-right">ELO</th><th className="p-3 text-right">W-L-D</th><th className="p-3 text-right">Actions</th></tr></thead>
        <tbody>
          {list.map((r, i) => { const t = tierOf(r.elo), mine = r.id === app.online?.id; return (
            <tr key={r.id} className={`border-t border-white/5 ${mine ? 'bg-neon/10' : ''}`}>
              <td className="p-3 font-display text-white/60">{i + 1}</td>
              <td className="p-3 font-semibold text-white">{r.handle}{mine && <span className="ml-2 chip bg-neon text-coal-950">YOU</span>}</td>
              <td className="p-3"><span className="flex items-center gap-2"><TierBadge elo={r.elo} size="sm" /><span style={{ color: t.color }}>{t.name}</span></span></td>
              <td className="p-3 text-right font-display tabular-nums text-white">{r.elo}</td>
              <td className="p-3 text-right tabular-nums text-white/60">{r.wins}-{r.losses}-{r.draws}</td>
              <td className="p-3 text-right">{!mine && <span className="inline-flex gap-1"><button className="rounded px-2 py-2 text-xs text-white/60 hover:text-neon" onClick={() => onReport({ id: r.id, name: r.handle, online: true })}>Report</button><button className="rounded px-2 py-2 text-xs text-hot/80 hover:text-hot" onClick={async () => { await net.block(r.id).catch(() => {}); app.block({ id: r.id, name: r.handle, online: true }) }}>Block</button></span>}</td>
            </tr>) })}
        </tbody>
      </table>
      {!list.length && <p className="p-6 text-center text-white/50">No ranked matches played yet. Be the first.</p>}
    </div>
  )
}
