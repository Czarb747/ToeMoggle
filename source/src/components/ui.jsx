import React, { useEffect, useRef, useState } from 'react'
import { CATS, grade, SHAPE_INFO } from '../lib/rubric.js'
import { tierOf } from '../lib/game.js'

export function useCountUp(target, dur = 1100, deps = []) {
  const [v, setV] = useState(0)
  useEffect(() => {
    let raf; const s = performance.now()
    const step = n => { const p = Math.min(1, (n - s) / dur); setV(target * (1 - (1 - p) ** 3)); if (p < 1) raf = requestAnimationFrame(step) }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [target, ...deps]) // eslint-disable-line
  return v
}

export function Modal({ open, onClose, title, children, wide }) {
  useEffect(() => {
    if (!open) return
    const k = e => e.key === 'Escape' && onClose?.()
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-3 backdrop-blur-sm" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className={`panel anim-pop max-h-[92vh] w-full overflow-y-auto p-5 ${wide ? 'max-w-3xl' : 'max-w-lg'}`} onClick={e => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="font-display text-2xl font-bold text-white">{title}</h2>
          {onClose && <button className="btn-ghost !min-h-[40px] !px-3" onClick={onClose} aria-label="Close">✕</button>}
        </div>
        {children}
      </div>
    </div>
  )
}

export function Radar({ sets, size = 300 }) {
  const n = CATS.length, cx = size / 2, cy = size / 2, R = size / 2 - 42
  const pt = (i, v) => { const a = -Math.PI / 2 + (i / n) * Math.PI * 2; return [cx + Math.cos(a) * R * v, cy + Math.sin(a) * R * v] }
  const [t, setT] = useState(0)
  useEffect(() => { let raf, s = performance.now(); const f = now => { const p = Math.min(1, (now - s) / 900); setT(1 - (1 - p) ** 3); if (p < 1) raf = requestAnimationFrame(f) }; raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf) }, [JSON.stringify(sets.map(s => s.scores))]) // eslint-disable-line
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="w-full max-w-[340px]" role="img" aria-label="Radar chart of category scores">
      {[0.25, 0.5, 0.75, 1].map(r => <polygon key={r} points={CATS.map((_, i) => pt(i, r).join(',')).join(' ')} fill="none" stroke="rgba(61,255,139,.13)" />)}
      {CATS.map((c, i) => { const [x, y] = pt(i, 1); const [lx, ly] = pt(i, 1.17); return (
        <g key={c.id}><line x1={cx} y1={cy} x2={x} y2={y} stroke="rgba(61,255,139,.1)" />
          <text x={lx} y={ly} fill="#9dffc4" fontSize="10.5" fontFamily="Chakra Petch" textAnchor="middle" dominantBaseline="middle">{c.short}</text></g>) })}
      {sets.map((s, k) => (
        <polygon key={k} points={CATS.map((c, i) => pt(i, (s.scores[c.id] / 100) * t).join(',')).join(' ')} fill={s.color + '33'} stroke={s.color} strokeWidth="2" style={{ filter: `drop-shadow(0 0 6px ${s.color}88)` }} />
      ))}
    </svg>
  )
}

export function ScoreBars({ scores, metrics }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {CATS.map((c, i) => <Bar key={c.id} c={c} v={scores[c.id]} i={i} extra={c.id === 'shape' && metrics ? metrics.shape : null} />)}
    </div>
  )
}
function Bar({ c, v, i, extra }) {
  const n = useCountUp(v, 900 + i * 80, [c.id])
  const col = v >= 85 ? '#3dff8b' : v >= 70 ? '#e8ff3d' : v >= 55 ? '#ffb347' : '#ff4d6d'
  return (
    <div className="rounded-md bg-coal-900/80 p-3 anim-fade" style={{ animationDelay: `${i * 60}ms` }} title={c.desc}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-semibold text-white/85">{c.name}{extra && <span className="ml-1 text-neon"> · {extra}</span>}</span>
        <span className="font-display text-xl font-bold tabular-nums" style={{ color: col }}>{Math.round(n)}</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-coal-600"><div className="h-full rounded-full" style={{ width: `${n}%`, background: col, boxShadow: `0 0 10px ${col}` }} /></div>
      <p className="mt-1.5 text-xs leading-snug text-white/45">{c.desc}</p>
    </div>
  )
}

export function TierBadge({ elo, size = 'md' }) {
  const t = tierOf(elo)
  const s = size === 'lg' ? 'h-16 w-16 text-xl' : size === 'sm' ? 'h-7 w-7 text-[10px]' : 'h-10 w-10 text-xs'
  return (
    <span className={`relative inline-grid shrink-0 place-items-center font-display font-bold ${s}`} title={t.name} style={{ color: t.color }}>
      <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <polygon points="20,2 36,11 36,29 20,38 4,29 4,11" fill={t.color + '1f'} stroke={t.color} strokeWidth="2" />
        {t.index >= 4 && <polygon points="20,8 30,14 30,26 20,32 10,26 10,14" fill="none" stroke={t.color} strokeWidth="1" opacity=".6" />}
      </svg>
      <span className="relative">{t.name[0]}</span>
    </span>
  )
}

export function SimTag({ children = 'Simulated' }) {
  return <span className="chip border border-volt/40 bg-volt/10 text-volt">{children}</span>
}

// ---------- share card ----------
export function renderShareCard({ result, scores, overall, handle, includePhoto, extraLine }) {
  const W = 1080, H = 1350
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d')
  g.fillStyle = '#060707'; g.fillRect(0, 0, W, H)
  const rg = g.createRadialGradient(W * 0.75, 0, 50, W * 0.75, 0, 900)
  rg.addColorStop(0, 'rgba(61,255,139,.25)'); rg.addColorStop(1, 'rgba(61,255,139,0)')
  g.fillStyle = rg; g.fillRect(0, 0, W, H)
  g.strokeStyle = 'rgba(61,255,139,.07)'
  for (let x = 0; x < W; x += 54) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke() }
  for (let y = 0; y < H; y += 54) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke() }
  g.fillStyle = '#3dff8b'; g.font = '700 64px "Chakra Petch", sans-serif'; g.textBaseline = 'top'
  g.shadowColor = 'rgba(61,255,139,.7)'; g.shadowBlur = 24
  g.fillText('TOEMOGGLE', 70, 64); g.shadowBlur = 0
  g.fillStyle = 'rgba(255,255,255,.7)'; g.font = '500 30px Inter, sans-serif'
  g.fillText('Forget the face card. Check the foot card.', 70, 142)
  // photo or emblem
  const px = 70, py = 220, pw = 400, ph = 520
  g.strokeStyle = '#3dff8b'; g.lineWidth = 3; g.strokeRect(px, py, pw, ph)
  if (includePhoto && result.img) {
    const iw = result.img.width, ih = result.img.height, s = Math.max(pw / iw, ph / ih)
    g.save(); g.beginPath(); g.rect(px, py, pw, ph); g.clip()
    g.drawImage(result.img, px + (pw - iw * s) / 2, py + (ph - ih * s) / 2, iw * s, ih * s)
    g.fillStyle = 'rgba(10,30,18,.25)'; g.fillRect(px, py, pw, ph)
    if (result.geo) {
      const map = ([x, y]) => [px + (pw - iw * s) / 2 + x * iw * s, py + (ph - ih * s) / 2 + y * ih * s]
      g.strokeStyle = '#3dff8b'; g.lineWidth = 2
      for (const side of [result.geo.left, result.geo.right]) { g.beginPath(); side.forEach((p, i) => { const q = map(p); i ? g.lineTo(...q) : g.moveTo(...q) }); g.stroke() }
    }
    g.restore()
  } else {
    g.fillStyle = 'rgba(61,255,139,.06)'; g.fillRect(px, py, pw, ph)
    g.fillStyle = '#3dff8b'; g.font = '600 26px "Chakra Petch", sans-serif'; g.textAlign = 'center'
    g.fillText('PHOTO KEPT PRIVATE', px + pw / 2, py + ph / 2 + 120)
    g.font = '700 150px "Chakra Petch", sans-serif'
    g.fillText(result.metrics.shape[0], px + pw / 2, py + ph / 2 - 110)
    g.font = '600 34px "Chakra Petch", sans-serif'
    g.fillText(result.metrics.shape.toUpperCase(), px + pw / 2, py + ph / 2 + 60)
    g.textAlign = 'left'
  }
  // overall
  const gr = grade(overall)
  g.fillStyle = 'rgba(255,255,255,.6)'; g.font = '600 28px "Chakra Petch", sans-serif'
  g.fillText('FOOT CARD SCORE', 520, 230)
  g.fillStyle = '#3dff8b'; g.font = '700 200px "Chakra Petch", sans-serif'
  g.shadowColor = 'rgba(61,255,139,.6)'; g.shadowBlur = 30
  g.fillText(Math.round(overall), 510, 260); g.shadowBlur = 0
  g.fillStyle = '#e8ff3d'; g.font = '700 54px "Chakra Petch", sans-serif'
  g.fillText(`${gr.g} · ${gr.label}`.toUpperCase().slice(0, 26), 520, 480)
  g.fillStyle = '#fff'; g.font = '600 34px Inter, sans-serif'
  g.fillText(`${result.metrics.shape} foot`, 520, 560)
  g.fillStyle = 'rgba(255,255,255,.6)'; g.font = '400 26px Inter, sans-serif'
  wrap(g, SHAPE_INFO[result.metrics.shape] || '', 520, 606, 490, 34)
  if (handle) { g.fillStyle = '#9dffc4'; g.font = '600 30px "Chakra Petch", sans-serif'; g.fillText('@' + handle, 520, 700) }
  // bars
  let y = 800
  CATS.forEach((cat, i) => {
    const col = i % 2 ? 560 : 70, row = Math.floor(i / 2)
    const yy = y + row * 92, v = scores[cat.id]
    g.fillStyle = 'rgba(255,255,255,.8)'; g.font = '500 26px Inter, sans-serif'
    g.fillText(cat.name, col, yy)
    g.fillStyle = '#3dff8b'; g.font = '700 30px "Chakra Petch", sans-serif'; g.textAlign = 'right'
    g.fillText(String(v), col + 450, yy - 2); g.textAlign = 'left'
    g.fillStyle = '#24282b'; g.fillRect(col, yy + 40, 450, 12)
    g.fillStyle = '#3dff8b'; g.fillRect(col, yy + 40, 450 * v / 100, 12)
  })
  g.fillStyle = 'rgba(255,255,255,.45)'; g.font = '400 22px Inter, sans-serif'
  g.fillText((extraLine ? extraLine + ' · ' : '') + (result.simulated ? 'Simulated foot · ' : '') + 'Entertainment rubric, not a health or beauty standard', 70, H - 60)
  return c
}
function wrap(g, text, x, y, w, lh) {
  let line = ''
  for (const word of text.split(' ')) {
    const t = line ? line + ' ' + word : word
    if (g.measureText(t).width > w) { g.fillText(line, x, y); y += lh; line = word } else line = t
  }
  if (line) g.fillText(line, x, y)
}

export function ShareModal({ open, onClose, result, scores, overall, handle, allowPhoto, extraLine }) {
  const [photo, setPhoto] = useState(false)
  const [url, setUrl] = useState('')
  const [note, setNote] = useState('')
  const canvasRef = useRef(null)
  useEffect(() => { if (!open) { setPhoto(false); setNote('') } }, [open])
  useEffect(() => {
    if (!open || !result) return
    const c = renderShareCard({ result, scores, overall, handle, includePhoto: photo && allowPhoto, extraLine })
    canvasRef.current = c
    setUrl(c.toDataURL('image/png'))
  }, [open, photo, result, scores, overall, handle, allowPhoto, extraLine])
  if (!open || !result) return null
  const text = `My ToeMoggle foot card: ${Math.round(overall)}/100 (${grade(overall).g}), ${result.metrics.shape} foot. ${extraLine ? extraLine + '. ' : ''}Forget the face card. Check the foot card.`
  const copy = async () => { try { await navigator.clipboard.writeText(text); setNote('Copied to clipboard.') } catch { setNote('Copy was blocked here. Select the text below and copy it.') } }
  const download = async () => {
    try {
      const dl = window.claude?.use ? await window.claude.use('downloads') : null
      if (dl) {
        const blob = await new Promise(r => canvasRef.current.toBlob(r, 'image/png'))
        await dl.save({ filename: 'toemoggle-foot-card.png', data: blob })
        setNote('Saved.'); return
      }
    } catch { setNote('Save was cancelled or blocked. Long-press or right-click the card to save it.'); return }
    try { const a = document.createElement('a'); a.href = url; a.download = 'toemoggle-foot-card.png'; document.body.appendChild(a); a.click(); a.remove(); setNote('If nothing downloaded, long-press or right-click the card to save it.') } catch { setNote('Downloads are blocked here. Long-press or right-click the card to save it.') }
  }
  return (
    <Modal open={open} onClose={onClose} title="Share your foot card" wide>
      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <img src={url} alt="Your shareable ToeMoggle results card" className="w-full rounded-md border border-neon/30" />
        <div className="space-y-4">
          <label className={`flex items-start gap-3 rounded-md bg-coal-900 p-3 ${allowPhoto && result.img ? '' : 'opacity-50'}`}>
            <input type="checkbox" checked={photo} disabled={!allowPhoto || !result.img} onChange={e => setPhoto(e.target.checked)} />
            <span className="text-sm text-white/80">Include my foot photo on this card. I understand anyone I share it with will see the image.
              {!allowPhoto && <span className="block text-xs text-volt">Turn on “Allow photos on share cards” in Rubric &amp; privacy first.</span>}</span>
          </label>
          <p className="text-sm text-white/60">The card is built on your device. Nothing is posted anywhere unless you share it yourself.</p>
          <div className="grid grid-cols-2 gap-2">
            <button className="btn-neon" onClick={download}>Download PNG</button>
            <button className="btn-ghost" onClick={copy}>Copy caption</button>
          </div>
          <textarea readOnly value={text} className="input min-h-[96px] py-2 text-sm" aria-label="Share caption" />
          {note && <p className="text-sm text-neon-soft">{note}</p>}
        </div>
      </div>
    </Modal>
  )
}
