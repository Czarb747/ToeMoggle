import React, { useEffect, useRef } from 'react'

// Draws a source (image/canvas/video) with an animated tracking mesh on top.
// mode: 'scan' (sweeping line, reveal by progress), 'static', 'live'
export default function FootOverlay({ source, geo, mode = 'static', progress = 1, className = '', label, maxH = 520 }) {
  const ref = useRef(null)
  const st = useRef({ geo, progress, source, mode })
  st.current = { geo, progress, source, mode }

  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const g = cv.getContext('2d')
    let raf, alive = true
    const t0 = performance.now()
    const draw = now => {
      if (!alive) return
      const { geo, progress, source, mode } = st.current
      const sw = source ? (source.videoWidth || source.naturalWidth || source.width) : 3
      const sh = source ? (source.videoHeight || source.naturalHeight || source.height) : 4
      const parentW = cv.parentElement.clientWidth || 300
      let W = parentW, H = (parentW * sh) / (sw || 1)
      if (H > maxH) { H = maxH; W = (H * sw) / sh }
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
        cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr)
        cv.style.width = W + 'px'; cv.style.height = H + 'px'
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.clearRect(0, 0, W, H)
      g.fillStyle = '#0b0c0d'; g.fillRect(0, 0, W, H)
      if (source && sw > 3) { try { g.globalAlpha = 0.9; g.drawImage(source, 0, 0, W, H); g.globalAlpha = 1 } catch { /* not ready */ } }
      g.fillStyle = 'rgba(10,30,18,.28)'; g.fillRect(0, 0, W, H)
      // grid
      g.strokeStyle = 'rgba(61,255,139,.07)'; g.lineWidth = 1
      for (let x = 0; x < W; x += 28) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke() }
      for (let y = 0; y < H; y += 28) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke() }
      const time = (now - t0) / 1000
      const P = ([x, y]) => [x * W, y * H]
      if (geo) {
        const K = geo.left.length
        const shown = mode === 'scan' ? Math.floor(Math.min(1, progress * 1.25) * K) : K
        // ribs and spokes
        const c = P(geo.center)
        for (let i = 0; i < shown; i++) {
          const a = P(geo.left[i]), b = P(geo.right[i])
          if (i % 3 === 0) { g.strokeStyle = 'rgba(61,255,139,.22)'; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke() }
          if (i % 4 === 0) {
            g.strokeStyle = 'rgba(61,255,139,.1)'
            g.beginPath(); g.moveTo(...c); g.lineTo(...a); g.moveTo(...c); g.lineTo(...b); g.stroke()
          }
          if (i % 6 === 0 && i + 6 < shown) {
            g.strokeStyle = 'rgba(61,255,139,.12)'
            const a2 = P(geo.left[i + 6]), b2 = P(geo.right[i + 6])
            g.beginPath(); g.moveTo(...a); g.lineTo(...b2); g.moveTo(...b); g.lineTo(...a2); g.stroke()
          }
        }
        // outline
        g.strokeStyle = 'rgba(61,255,139,.85)'; g.lineWidth = 1.5
        for (const side of [geo.left, geo.right]) {
          g.beginPath()
          side.slice(0, shown).forEach((p, i) => { const q = P(p); i ? g.lineTo(...q) : g.moveTo(...q) })
          g.stroke()
        }
        g.fillStyle = '#3dff8b'
        for (let i = 0; i < shown; i += 2) for (const side of [geo.left, geo.right]) { const [x, y] = P(side[i]); g.fillRect(x - 1.5, y - 1.5, 3, 3) }
        if (mode !== 'live' && progress > 0.55) {
          const pulse = 6 + Math.sin(time * 4) * 2
          ;(geo.tips || []).forEach(t => {
            const [x, y] = P(t)
            g.strokeStyle = '#e8ff3d'; g.lineWidth = 1.5
            g.beginPath(); g.arc(x, y, pulse, 0, Math.PI * 2); g.stroke()
            g.beginPath(); g.moveTo(x - 10, y); g.lineTo(x + 10, y); g.moveTo(x, y - 10); g.lineTo(x, y + 10); g.stroke()
          })
        }
        if (mode !== 'live' && progress > 0.75) {
          g.font = '600 11px "Chakra Petch", sans-serif'
          geo.landmarks.forEach((l, i) => {
            const [x, y] = P(l.p)
            g.strokeStyle = '#3dff8b'; g.lineWidth = 1.5
            g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.stroke()
            g.beginPath(); g.arc(x, y, 9 + ((time * 10 + i * 3) % 8), 0, Math.PI * 2); g.globalAlpha = 0.35; g.stroke(); g.globalAlpha = 1
            if (l.label) {
              const dir = x > W / 2 ? 1 : -1
              const lx = x + dir * 26, ly = y - 14
              g.beginPath(); g.moveTo(x, y); g.lineTo(lx, ly); g.lineTo(lx + dir * 30, ly); g.stroke()
              g.fillStyle = '#9dffc4'; g.textAlign = dir > 0 ? 'left' : 'right'
              g.fillText(l.label.toUpperCase(), lx + dir * 2, ly - 4)
            }
          })
        }
      }
      // scan line
      if (mode === 'scan' || mode === 'live') {
        const y = ((time * 0.45) % 1) * H
        const gr = g.createLinearGradient(0, y - 40, 0, y + 4)
        gr.addColorStop(0, 'rgba(61,255,139,0)'); gr.addColorStop(1, 'rgba(61,255,139,.35)')
        g.fillStyle = gr; g.fillRect(0, y - 40, W, 44)
        g.fillStyle = '#3dff8b'; g.fillRect(0, y, W, 2)
      }
      // HUD corners
      g.strokeStyle = '#3dff8b'; g.lineWidth = 2
      const k = 18
      ;[[6, 6, 1, 1], [W - 6, 6, -1, 1], [6, H - 6, 1, -1], [W - 6, H - 6, -1, -1]].forEach(([x, y, dx, dy]) => {
        g.beginPath(); g.moveTo(x, y + dy * k); g.lineTo(x, y); g.lineTo(x + dx * k, y); g.stroke()
      })
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => { alive = false; cancelAnimationFrame(raf) }
  }, [maxH])

  return (
    <div className={`relative flex justify-center ${className}`}>
      <canvas ref={ref} className="block rounded-md" aria-label={label || 'Foot scan with tracking mesh'} role="img" />
    </div>
  )
}
