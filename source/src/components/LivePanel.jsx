import React, { useEffect, useState } from 'react'
import FootOverlay from './FootOverlay.jsx'
import { EMOTES } from '../lib/live.js'

const PHASE = { idle: 'Waiting to start', camera: 'Camera on, lining up', confirm: 'Checking the outline', scanning: 'Scanning', done: 'Locked in' }

// Opponent's live mesh: their outline only, never their image.
export function OpponentLive({ name, live, bubbles, color = '#ff4d6d' }) {
  const ph = live?.phase || 'idle'
  return (
    <div className="panel relative p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="font-display font-bold" style={{ color }}>{name}</span>
        <span className="chip bg-white/5 text-white/70"><span className={`h-2 w-2 rounded-full ${ph === 'idle' ? 'bg-white/30' : 'bg-neon anim-flicker'}`} />{PHASE[ph]}{ph === 'scanning' ? ` ${Math.round((live.progress || 0) * 100)}%` : ''}</span>
      </div>
      <div className="relative">
        <FootOverlay source={null} geo={live?.geo || null} mode={ph === 'scanning' ? 'scan' : ph === 'camera' ? 'live' : 'static'} progress={ph === 'scanning' ? live.progress : 1} maxH={340} />
        <Bubbles items={bubbles} />
        {!live?.geo && <p className="absolute inset-x-0 top-1/2 -translate-y-1/2 text-center font-display text-sm text-white/50">{ph === 'idle' ? 'Waiting for their camera…' : 'Searching for their foot…'}</p>}
      </div>
      <p className="mt-1 text-center text-[11px] text-white/45">Live tracking mesh only. Their photo and video stay on their phone.</p>
    </div>
  )
}

export function Bubbles({ items = [] }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {items.map(b => (
        <span key={b.id} className="absolute bottom-4 anim-float rounded-full bg-black/70 px-3 py-1 font-display text-lg text-white shadow-neon" style={{ left: `${b.x}%` }}>{b.text}</span>
      ))}
    </div>
  )
}

export function useBubbles() {
  const [items, setItems] = useState([])
  const push = text => {
    if (!EMOTES.includes(text)) return
    const id = Math.random().toString(36).slice(2)
    setItems(x => [...x.slice(-6), { id, text, x: 10 + Math.random() * 60 }])
    setTimeout(() => setItems(x => x.filter(b => b.id !== id)), 2600)
  }
  return [items, push]
}

export function EmoteBar({ onSend, disabled }) {
  const [cool, setCool] = useState(false)
  useEffect(() => { if (!cool) return; const t = setTimeout(() => setCool(false), 900); return () => clearTimeout(t) }, [cool])
  return (
    <div className="flex flex-wrap gap-1.5" aria-label="Reactions">
      {EMOTES.map(e => (
        <button key={e} disabled={disabled || cool} onClick={() => { setCool(true); onSend(e) }} className="min-h-[40px] rounded-full border border-neon/25 bg-coal-800 px-3 font-display text-sm text-white transition hover:border-neon hover:text-neon disabled:opacity-40">{e}</button>
      ))}
    </div>
  )
}
