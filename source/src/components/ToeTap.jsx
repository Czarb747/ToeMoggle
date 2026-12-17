import React, { useCallback, useEffect, useRef, useState } from 'react'
import { usePersist, sfx } from '../lib/store.js'

// Toe Tap: a quick reflex game to play while matchmaking runs.
// Tap a toe when it glows green. Leave red (stubbed) toes alone. Miss 3 green toes and it's over.
const TOES = [ // x, y, r on a 240x200 board, big toe first
  { x: 52, y: 70, r: 27 }, { x: 102, y: 48, r: 20 }, { x: 142, y: 46, r: 18 }, { x: 178, y: 56, r: 16 }, { x: 208, y: 76, r: 14 },
]
const KEYS = ['1', '2', '3', '4', '5']
const KEYS2 = ['a', 's', 'd', 'f', 'g']

export default function ToeTap({ sound = true }) {
  const [best, setBest] = usePersist('tm_toetap_best', 0)
  const [state, setState] = useState('idle') // idle | play | over
  const [lit, setLit] = useState({}) // idx -> 'go' | 'bad'
  const [score, setScore] = useState(0)
  const [combo, setCombo] = useState(0)
  const [lives, setLives] = useState(3)
  const [pops, setPops] = useState([])
  const g = useRef(null)

  const stop = () => { if (g.current) { g.current.timers.forEach(clearTimeout); g.current.alive = false } }
  useEffect(() => stop, [])

  const pop = (i, text, good) => {
    const id = Math.random()
    setPops(p => [...p.slice(-5), { id, i, text, good }])
    setTimeout(() => setPops(p => p.filter(x => x.id !== id)), 650)
  }

  const end = useCallback(() => {
    stop(); setLit({}); setState('over')
    const final = g.current?.score || 0
    setBest(b => Math.max(b, final))
    sfx(sound, 180, 0.25, 'sawtooth', 0.05)
  }, [sound, setBest])

  const spawn = useCallback(() => {
    const G = g.current
    if (!G?.alive) return
    const t = (performance.now() - G.t0) / 1000
    const life = Math.max(430, 1100 - t * 14) // ms a toe stays lit
    const gap = Math.max(260, 750 - t * 10)
    const free = TOES.map((_, i) => i).filter(i => !G.lit[i])
    if (free.length) {
      const i = free[Math.floor(Math.random() * free.length)]
      const kind = t > 4 && Math.random() < 0.22 ? 'bad' : 'go'
      G.lit[i] = kind; setLit({ ...G.lit })
      const id = setTimeout(() => {
        if (!G.alive || G.lit[i] !== kind) return
        delete G.lit[i]; setLit({ ...G.lit })
        if (kind === 'go') {
          G.lives--; setLives(G.lives); setCombo(0); G.combo = 0; pop(i, 'miss', false)
          sfx(sound, 220, 0.12, 'triangle', 0.05)
          if (G.lives <= 0) end()
        }
      }, life)
      G.timers.push(id)
    }
    G.timers.push(setTimeout(spawn, gap))
  }, [sound, end])

  const start = () => {
    stop()
    g.current = { alive: true, t0: performance.now(), lit: {}, lives: 3, combo: 0, score: 0, timers: [] }
    setLit({}); setScore(0); setCombo(0); setLives(3); setState('play')
    g.current.timers.push(setTimeout(spawn, 500))
  }

  const tap = i => {
    const G = g.current
    if (state !== 'play' || !G?.alive) return
    const kind = G.lit[i]
    if (kind === 'go') {
      delete G.lit[i]; setLit({ ...G.lit })
      G.combo++; const pts = 10 * Math.min(5, 1 + Math.floor(G.combo / 5))
      G.score += pts; setScore(G.score); setCombo(G.combo); pop(i, '+' + pts, true)
      sfx(sound, 520 + Math.min(G.combo, 20) * 25, 0.06, 'square', 0.035)
    } else if (kind === 'bad') {
      delete G.lit[i]; setLit({ ...G.lit })
      G.score = Math.max(0, G.score - 15); setScore(G.score); G.combo = 0; setCombo(0); pop(i, 'ouch −15', false)
      sfx(sound, 150, 0.15, 'sawtooth', 0.05)
    } else {
      G.combo = 0; setCombo(0)
    }
  }

  useEffect(() => {
    if (state !== 'play') return
    const onKey = e => { const k = e.key.toLowerCase(); let i = KEYS.indexOf(k); if (i < 0) i = KEYS2.indexOf(k); if (i >= 0) tap(i) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const mult = Math.min(5, 1 + Math.floor(combo / 5))
  return (
    <div className="mx-auto w-full max-w-sm select-none rounded-lg border border-neon/20 bg-black/30 p-4" style={{ touchAction: 'manipulation' }}>
      <div className="flex items-center justify-between font-display text-sm">
        <span className="text-neon">TOE TAP</span>
        <span className="text-white/60">Best {best}</span>
      </div>
      <div className="mt-1 flex items-center justify-between font-display">
        <span className="text-2xl font-bold text-white">{score}</span>
        <span className={`text-sm ${mult > 1 ? 'text-volt' : 'text-white/40'}`}>x{mult} combo</span>
        <span className="text-hot" aria-label={`${lives} lives`}>{'●'.repeat(Math.max(0, lives))}<span className="text-white/15">{'●'.repeat(3 - Math.max(0, lives))}</span></span>
      </div>
      <div className="relative mt-2">
        <svg viewBox="0 0 240 200" className="w-full overflow-visible" role="group" aria-label="Toe Tap board">
          <path d="M28 96 C30 70 210 66 222 92 C232 120 214 190 150 196 C80 200 22 160 28 96 Z" fill="#14181b" stroke="#3dff8b" strokeOpacity=".35" strokeWidth="2" />
          {TOES.map((t, i) => {
            const k = lit[i]
            const fill = k === 'go' ? '#3dff8b' : k === 'bad' ? '#ff4d6d' : '#1d2226'
            return (
              <g key={i} onPointerDown={e => { e.preventDefault(); tap(i) }} style={{ cursor: 'pointer' }}>
                <circle cx={t.x} cy={t.y} r={t.r + 8} fill="transparent" />
                <circle cx={t.x} cy={t.y} r={t.r} fill={fill} stroke="#3dff8b" strokeOpacity={k ? 0.9 : 0.4} strokeWidth="2" style={{ transition: 'fill 80ms', filter: k === 'go' ? 'drop-shadow(0 0 8px #3dff8b)' : k === 'bad' ? 'drop-shadow(0 0 8px #ff4d6d)' : 'none' }} />
                <ellipse cx={t.x} cy={t.y - t.r * 0.35} rx={t.r * 0.45} ry={t.r * 0.3} fill={k ? '#ffffff' : '#3dff8b'} opacity={k ? 0.55 : 0.12} />
                {k === 'bad' && <text x={t.x} y={t.y + 5} textAnchor="middle" fontSize={t.r * 0.9} fill="#fff" fontWeight="700">✕</text>}
              </g>
            )
          })}
          {pops.map(p => <text key={p.id} x={TOES[p.i].x} y={TOES[p.i].y - TOES[p.i].r - 6} textAnchor="middle" fontSize="13" fontWeight="700" fill={p.good ? '#e8ff3d' : '#ff4d6d'} className="anim-float">{p.text}</text>)}
        </svg>
        {state !== 'play' && (
          <div className="absolute inset-0 grid place-items-center rounded-md bg-black/60 text-center">
            <div className="px-4">
              {state === 'over' && <p className="font-display text-xl font-bold text-white">Score {score}{score > 0 && score >= best ? ' · best yet!' : ''}</p>}
              <p className="mt-1 text-xs text-white/65">Tap green toes. Don’t touch the red ones. 3 misses and you’re out.</p>
              <button type="button" className="btn-neon mt-3 !min-h-[40px]" onClick={start}>{state === 'over' ? 'Play again' : 'Play while you wait'}</button>
            </div>
          </div>
        )}
      </div>
      <p className="mt-1 text-center text-[11px] text-white/35">Keyboard: 1–5 or A S D F G</p>
    </div>
  )
}
