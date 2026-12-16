import { useEffect, useState } from 'react'

const read = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d } catch { return d } }
export function usePersist(key, initial) {
  const [v, setV] = useState(() => {
    const got = read(key, initial)
    return initial && typeof initial === 'object' && !Array.isArray(initial) ? { ...initial, ...got } : got
  })
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* storage unavailable */ } }, [key, v])
  return [v, setV]
}
export function clearAll() { try { Object.keys(localStorage).filter(k => k.startsWith('tm_')).forEach(k => localStorage.removeItem(k)) } catch { /* noop */ } }

let ctx
export function sfx(on, freq = 660, dur = 0.08, type = 'square', vol = 0.04) {
  if (!on) return
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)()
    const o = ctx.createOscillator(), g = ctx.createGain()
    o.type = type; o.frequency.value = freq
    g.gain.setValueAtTime(vol, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur)
    o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + dur)
  } catch { /* audio unavailable */ }
}
export const uid = () => Math.random().toString(36).slice(2, 10)
export const LOADING = ['Calculating toe ratios…', 'Mapping the arch…', 'Analyzing texture…', 'Establishing toe dominance…']
