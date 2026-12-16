import React, { useEffect, useRef, useState } from 'react'
import FootOverlay from './FootOverlay.jsx'
import { CATS, scoreMetrics } from '../lib/rubric.js'
import { sfx } from '../lib/store.js'
import { Radar, useCountUp, SimTag } from './ui.jsx'

// Countdown, then a category-by-category reveal, then the winner.
export default function Arena({ left, right, rubric, sound, onFinish, children }) {
  const L = left.scored || scoreMetrics(left.result.metrics, rubric), R = right.scored || scoreMetrics(right.result.metrics, rubric)
  const [count, setCount] = useState(3)
  const [shown, setShown] = useState(0)
  const [done, setDone] = useState(false)
  const fired = useRef(false)

  useEffect(() => {
    if (count > 0) { sfx(sound, 440, 0.15); const t = setTimeout(() => setCount(c => c - 1), 800); return () => clearTimeout(t) }
    if (count === 0) { sfx(sound, 880, 0.3, 'sawtooth', 0.04); const t = setTimeout(() => setCount(-1), 700); return () => clearTimeout(t) }
  }, [count, sound])
  useEffect(() => {
    if (count !== -1) return
    if (shown < CATS.length) { const t = setTimeout(() => { setShown(s => s + 1); sfx(sound, 520 + shown * 40, 0.06) }, shown ? 620 : 200); return () => clearTimeout(t) }
    const t = setTimeout(() => setDone(true), 600); return () => clearTimeout(t)
  }, [count, shown, sound])
  const winner = L.overall > R.overall ? 'left' : R.overall > L.overall ? 'right' : 'draw'
  useEffect(() => {
    if (done && !fired.current) { fired.current = true; sfx(sound, winner === 'left' ? 1175 : 330, 0.4, 'triangle', 0.06); onFinish?.(winner, L, R) }
  }, [done]) // eslint-disable-line

  let wl = 0, wr = 0
  CATS.slice(0, shown).forEach(c => { if (L.scores[c.id] > R.scores[c.id]) wl++; else if (R.scores[c.id] > L.scores[c.id]) wr++ })

  return (
    <div className="relative">
      {count >= 0 && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-black/80 backdrop-blur-sm" aria-live="assertive">
          <div key={count} className="anim-pop text-center">
            <div className="font-display text-[22vw] font-bold leading-none text-neon text-glow sm:text-[160px]">{count > 0 ? count : 'TOE BATTLE!'}</div>
            <p className="mt-2 font-display text-neon-soft">{left.name} vs {right.name}</p>
          </div>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 sm:gap-5">
        {[left, right].map((p, k) => (
          <div key={k} className={`panel p-3 transition ${done && winner === (k ? 'right' : 'left') ? 'shadow-neon' : ''}`}>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-1">
              <span className="font-display text-base font-bold sm:text-lg" style={{ color: p.color }}>{p.name}</span>
              {p.result.simulated && <SimTag />}
              {p.result.remote && <span className="chip bg-neon/10 text-neon">Live player</span>}
            </div>
            <FootOverlay source={p.result.img} geo={p.result.geo} maxH={300} />
            {p.result.remote && <p className="mt-1 text-center text-[11px] text-white/45">Outline only. Their photo stays on their phone.</p>}
            <div className="mt-2 text-center font-display text-xs text-white/60 sm:text-sm">{p.result.metrics.shape} · {k ? wr : wl} category wins</div>
          </div>
        ))}
      </div>

      <div className="panel mt-4 p-3 sm:p-5">
        <div className="space-y-2">
          {CATS.map((c, i) => {
            const a = L.scores[c.id], b = R.scores[c.id], on = i < shown
            return (
              <div key={c.id} className={`grid grid-cols-[3rem_minmax(0,1fr)_minmax(0,7.5rem)_minmax(0,1fr)_3rem] items-center gap-2 transition-opacity duration-300 sm:grid-cols-[3.5rem_minmax(0,1fr)_minmax(0,11rem)_minmax(0,1fr)_3.5rem] ${on ? 'opacity-100' : 'opacity-20'}`}>
                <span className={`text-right font-display text-lg font-bold tabular-nums ${on && a > b ? 'text-neon text-glow' : 'text-white/60'}`}>{on ? a : '--'}</span>
                <div className="flex h-2 justify-end overflow-hidden rounded-full bg-coal-600"><div className="h-full rounded-full transition-all duration-500" style={{ width: on ? `${a}%` : 0, background: left.color }} /></div>
                <span className="truncate text-center text-[11px] font-semibold text-white/70 sm:text-sm">{c.name}</span>
                <div className="h-2 overflow-hidden rounded-full bg-coal-600"><div className="h-full rounded-full transition-all duration-500" style={{ width: on ? `${b}%` : 0, background: right.color }} /></div>
                <span className={`font-display text-lg font-bold tabular-nums ${on && b > a ? 'text-neon text-glow' : 'text-white/60'}`}>{on ? b : '--'}</span>
              </div>
            )
          })}
        </div>
        {done && <Verdict L={L} R={R} left={left} right={right} winner={winner} />}
      </div>
      {done && children}
    </div>
  )
}

function Verdict({ L, R, left, right, winner }) {
  const a = useCountUp(L.overall), b = useCountUp(R.overall)
  const name = winner === 'left' ? left.name : winner === 'right' ? right.name : null
  return (
    <div className="mt-6 anim-fade">
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 text-center">
        <div><div className="label">{left.name}</div><div className="font-display text-5xl font-bold tabular-nums" style={{ color: left.color }}>{a.toFixed(1)}</div></div>
        <div className="font-display text-xl text-white/40">VS</div>
        <div><div className="label">{right.name}</div><div className="font-display text-5xl font-bold tabular-nums" style={{ color: right.color }}>{b.toFixed(1)}</div></div>
      </div>
      <div className="mt-4 flex justify-center"><Radar sets={[{ scores: L.scores, color: left.color }, { scores: R.scores, color: right.color }]} size={280} /></div>
      <div className="anim-pop mt-2 text-center">
        <div className="font-display text-3xl font-bold sm:text-4xl" style={{ color: winner === 'right' ? right.color : left.color, textShadow: `0 0 18px ${winner === 'right' ? right.color : left.color}88` }}>{name ? `${name} wins` : 'Dead heat'}</div>
        <p className="mt-1 text-sm text-white/60">{name ? 'Toe dominance established.' : 'Perfectly balanced, as all feet should be.'} Winner is the higher overall Foot Card score under the current rubric.</p>
      </div>
    </div>
  )
}
