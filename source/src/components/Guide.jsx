import React, { useEffect, useRef, useState } from 'react'

export const FRAME_W = 450, FRAME_H = 600 // every scan is normalised to this 3:4 frame

// Dashed foot silhouette that shows where the foot goes (toes up, heel down, centred)
export function GuideSVG({ geo, locked, className = '' }) {
  const col = locked ? '#3dff8b' : '#e8ff3d'
  return (
    <svg viewBox="0 0 300 400" className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} aria-hidden="true">
      <line x1="0" y1="12" x2="300" y2="12" stroke={col} strokeOpacity=".5" strokeDasharray="4 6" />
      <line x1="0" y1="388" x2="300" y2="388" stroke={col} strokeOpacity=".5" strokeDasharray="4 6" />
      <line x1="150" y1="20" x2="150" y2="380" stroke={col} strokeOpacity=".18" strokeDasharray="2 8" />
      <text x="8" y="26" fill={col} fontSize="11" fontFamily="Chakra Petch" fontWeight="600">TOES TOUCH THIS LINE</text>
      <text x="8" y="382" fill={col} fontSize="11" fontFamily="Chakra Petch" fontWeight="600">HEEL ON THIS LINE</text>
      <g fill="none" stroke={col} strokeWidth="2" strokeDasharray="7 6" opacity={geo ? 0.35 : 0.9}>
        <path d="M150 388 C112 388 104 356 106 318 C108 280 116 246 110 206 C104 166 90 130 94 96 C96 80 104 72 118 70 L232 78 C242 82 246 96 244 116 C240 160 228 200 222 250 C216 300 214 340 204 364 C196 382 176 388 150 388 Z" />
        <ellipse cx="122" cy="48" rx="17" ry="28" /><ellipse cx="156" cy="42" rx="11" ry="19" /><ellipse cx="181" cy="48" rx="10" ry="17" /><ellipse cx="203" cy="58" rx="9" ry="14" /><ellipse cx="223" cy="71" rx="8" ry="11" />
      </g>
      {geo && [geo.left, geo.right].map((side, k) => (
        <polyline key={k} points={side.map(([x, y]) => `${x * 300},${y * 400}`).join(' ')} fill="none" stroke="#3dff8b" strokeWidth="3" style={{ filter: 'drop-shadow(0 0 4px #3dff8b)' }} />
      ))}
    </svg>
  )
}

export function PositionTips({ compact }) {
  const tips = [
    ['One bare foot, plain floor', 'Pick a floor that contrasts with your skin. Roll pant legs up out of the shot.'],
    ['Phone flat, straight above', 'Hold the camera parallel to the floor, about knee height, pointing straight down.'],
    ['Toes up, heel down, centred', 'Toes touch the top line, heel sits on the bottom line, foot fills the dashed outline.'],
    ['Relax and light it evenly', 'Toes relaxed and slightly apart. Avoid harsh shadows and flash glare.'],
  ]
  return (
    <ol className={`grid gap-2 ${compact ? '' : 'sm:grid-cols-2'}`}>
      {tips.map(([t, d], i) => (
        <li key={t} className="flex gap-3 rounded-md bg-coal-900 p-3">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-neon font-display text-sm font-bold text-coal-950">{i + 1}</span>
          <span><span className="block text-sm font-semibold text-white">{t}</span><span className="block text-xs text-white/55">{d}</span></span>
        </li>
      ))}
    </ol>
  )
}

// Rotate / zoom / drag an uploaded photo until the foot sits in the guide.
export function Aligner({ source, onDone, onCancel }) {
  const ref = useRef(null)
  const [rot, setRot] = useState(() => (source.width > source.height ? 90 : 0))
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const drag = useRef(null)

  const render = (c, W, H) => {
    const g = c.getContext('2d')
    g.fillStyle = '#111'; g.fillRect(0, 0, W, H)
    const r = (rot * Math.PI) / 180, sw = rot % 180 ? source.height : source.width, sh = rot % 180 ? source.width : source.height
    const s = Math.max(W / sw, H / sh) * zoom
    g.save(); g.translate(W / 2 + pan.x * W, H / 2 + pan.y * H); g.rotate(r); g.scale(s, s)
    g.drawImage(source, -source.width / 2, -source.height / 2); g.restore()
  }
  useEffect(() => {
    const c = ref.current; if (!c) return
    c.width = 300; c.height = 400; render(c, 300, 400)
  }) // eslint-disable-line

  const down = e => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, p: pan } }
  const move = e => {
    if (!drag.current) return
    const box = e.currentTarget.getBoundingClientRect()
    setPan({ x: drag.current.p.x + (e.clientX - drag.current.x) / box.width, y: drag.current.p.y + (e.clientY - drag.current.y) / box.height })
  }
  const lock = () => { const c = document.createElement('canvas'); c.width = FRAME_W; c.height = FRAME_H; render(c, FRAME_W, FRAME_H); onDone(c) }

  return (
    <div>
      <p className="mb-2 text-sm text-white/70">Line your foot up with the outline: drag to move, zoom to fit, rotate so the toes point up.</p>
      <div className="relative mx-auto aspect-[3/4] w-full max-w-[360px] touch-none overflow-hidden rounded-md border border-neon/30 bg-black"
        onPointerDown={down} onPointerMove={move} onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)}>
        <canvas ref={ref} className="h-full w-full cursor-grab active:cursor-grabbing" />
        <GuideSVG />
      </div>
      <div className="mx-auto mt-3 max-w-[360px] space-y-3">
        <label className="block"><span className="flex justify-between text-sm text-white/70"><span>Zoom</span><span className="font-display text-neon">{zoom.toFixed(1)}×</span></span>
          <input id="align-zoom" type="range" min="0.5" max="3" step="0.05" value={zoom} onChange={e => setZoom(+e.target.value)} className="w-full" /></label>
        <div className="grid grid-cols-3 gap-2">
          <button className="btn-ghost !px-2" onClick={() => setRot(r => (r + 270) % 360)} aria-label="Rotate left">↺ Rotate</button>
          <button className="btn-ghost !px-2" onClick={() => setRot(r => (r + 90) % 360)} aria-label="Rotate right">Rotate ↻</button>
          <button className="btn-ghost !px-2" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }) }}>Reset</button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button className="btn-neon" onClick={lock}>Lock position</button>
          <button className="btn-ghost" onClick={onCancel}>Back</button>
        </div>
      </div>
    </div>
  )
}

// Centre-crop a video frame to the 3:4 scan frame
export function cropVideo(v, outW = FRAME_W) {
  const outH = Math.round((outW * 4) / 3)
  const c = document.createElement('canvas'); c.width = outW; c.height = outH
  const vw = v.videoWidth, vh = v.videoHeight
  const s = Math.max(outW / vw, outH / vh)
  c.getContext('2d').drawImage(v, (outW - vw * s) / 2, (outH - vh * s) / 2, vw * s, vh * s)
  return c
}
