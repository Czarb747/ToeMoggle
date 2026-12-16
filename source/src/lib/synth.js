// Procedural "demo feet" for the demo scan, AI opponents and the hero.
// They are drawn on a canvas and then run through the same real analysis.

export function rng(seed) {
  let a = seed >>> 0
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
export const hashStr = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) } return h >>> 0 }

const TOES = {
  Egyptian: [1, 0.84, 0.7, 0.58, 0.46],
  Greek: [0.78, 1, 0.8, 0.62, 0.48],
  Roman: [1, 0.99, 0.96, 0.68, 0.52],
  Germanic: [1, 0.68, 0.68, 0.67, 0.55],
  Celtic: [0.82, 1, 0.95, 0.72, 0.5],
  Square: [1, 0.98, 0.96, 0.93, 0.88],
}
export const SHAPES = Object.keys(TOES)
const SKIN = ['#f3cdb1', '#e7b693', '#d39b74', '#b97b55', '#93603f', '#6e452d', '#53321f']

// quality 0..1 pulls parameters toward a tidy, "statue-like" foot
export function randomFootParams(seed, quality = 0.5) {
  const r = rng(seed)
  const j = (amt) => (r() - 0.5) * 2 * amt * (1.15 - quality)
  return {
    seed,
    lw: 2.6 + j(0.45),
    arch: Math.max(0, Math.min(1, 0.5 + j(0.6))),
    heel: 0.64 + j(0.1),
    toeLen: 0.24 + j(0.07),
    shape: SHAPES[Math.floor(r() * SHAPES.length)],
    toeJitter: Math.max(0, j(0.12)) + (1 - quality) * 0.05,
    noise: Math.max(0.05, 0.4 - quality * 0.3 + j(0.2)),
    nailVar: Math.max(0, 0.15 + j(0.35)),
    skin: SKIN[Math.floor(r() * SKIN.length)],
    rot: j(0.35),
  }
}

export function drawFoot(p, W = 300, H = 420) {
  const r = rng(p.seed ^ 0x9e3779b9)
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d')
  const dark = ['#93603f', '#6e452d', '#53321f'].includes(p.skin)
  // backdrop
  const bg = g.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, dark ? '#d9dee2' : '#1d2226'); bg.addColorStop(1, dark ? '#c7cdd2' : '#14181b')
  g.fillStyle = bg; g.fillRect(0, 0, W, H)
  if (p.bg === 'wood') { for (let y = 0; y < H; y += 22) { g.fillStyle = `hsl(${28 + r() * 8},${35 + r() * 15}%,${48 + r() * 14}%)`; g.fillRect(0, y, W, 21); for (let k = 0; k < 30; k++) { g.fillStyle = 'rgba(60,30,10,.15)'; g.fillRect(r() * W, y + r() * 20, 20 + r() * 60, 1) } } }
  if (p.bg === 'tile') { for (let y = 0; y < H; y += 60) for (let x = 0; x < W; x += 60) { g.fillStyle = (x + y) / 60 % 2 ? '#e8e4dc' : '#cfc8bb'; g.fillRect(x, y, 58, 58) } }
  if (p.bg === 'clutter') { g.fillStyle = '#5a6b7c'; g.fillRect(0, 0, W, H); g.fillStyle = '#c33'; g.fillRect(10, 30, 50, 90); g.fillStyle = '#fd5'; g.beginPath(); g.arc(W - 40, H - 80, 35, 0, 7); g.fill() }

  const f = document.createElement('canvas'); f.width = W; f.height = H
  const x = f.getContext('2d')
  x.translate(W / 2, H / 2); x.rotate(p.rot)
  const L = H * 0.8, Wm = L / p.lw, heelW = Wm * p.heel
  const toeL = L * p.toeLen * 0.6
  const yHeel = L / 2, bodyLen = L - toeL - L * 0.05, yBall = yHeel - bodyLen
  const ss = (a, b, t) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k) }
  const med = [], lat = []
  const steps = 40
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    let wt = heelW + (Wm - heelW) * ss(0.12, 0.95, t)
    if (t < 0.1) wt *= Math.sqrt(t / 0.1) * 0.5 + 0.5
    const bump = Math.exp(-(((t - 0.45) / 0.17) ** 2))
    const y = yHeel - t * bodyLen
    med.push([-wt * 0.5 * (1 - p.arch * 0.24 * bump) - wt * 0.03, y])
    lat.push([wt * 0.5, y])
  }
  // forefoot cap up to toe bases
  const capY = yBall - L * 0.05
  x.beginPath()
  x.moveTo(...lat[0])
  lat.forEach(pt => x.lineTo(...pt))
  x.quadraticCurveTo(Wm * 0.5, capY + L * 0.03, Wm * 0.36, capY + L * 0.02)
  x.lineTo(-Wm * 0.45, capY - L * 0.01)
  x.quadraticCurveTo(-Wm * 0.53, yBall, med[steps][0], med[steps][1])
  for (let i = steps; i >= 0; i--) x.lineTo(...med[i])
  x.quadraticCurveTo(0, yHeel + heelW * 0.32, lat[0][0], lat[0][1])
  x.closePath()
  x.fillStyle = p.skin; x.fill()
  if (p.leg) { x.fillRect(-heelW * 0.42, yHeel - L * 0.25, heelW * 0.8, L) }

  // toes, medial (big toe) to lateral
  const rel = TOES[p.shape]
  const widths = [0.29, 0.19, 0.18, 0.17, 0.16].map(v => v * Wm)
  let cursor = -Wm * 0.5
  const tips = []
  rel.forEach((k, i) => {
    const tw = widths[i]
    const cxT = cursor + tw / 2
    cursor += tw * 0.98
    const baseY = capY + L * 0.03 + L * 0.005 * i * i
    const jit = (r() - 0.5) * p.toeJitter * toeL
    const tipY = capY - toeL * k - jit + L * 0.004 * i * i
    const len = baseY - tipY
    x.beginPath()
    x.ellipse(cxT, tipY + len / 2, tw * 0.51, len / 2, 0, 0, Math.PI * 2)
    x.fillStyle = p.skin; x.fill()
    x.fillRect(cxT - tw / 2, tipY + len / 2, tw, baseY - (tipY + len / 2) + L * 0.04)
    tips.push([cxT, tipY, tw])
  })
  // shading
  x.globalCompositeOperation = 'source-atop'
  const sh = x.createLinearGradient(-Wm / 2, 0, Wm / 2, 0)
  sh.addColorStop(0, 'rgba(0,0,0,.18)'); sh.addColorStop(0.35, 'rgba(255,255,255,.08)'); sh.addColorStop(1, 'rgba(0,0,0,.22)')
  x.fillStyle = sh; x.fillRect(-W, -H, W * 2, H * 2)
  // nails
  tips.forEach(([tx, ty, tw]) => {
    const v = (r() - 0.5) * p.nailVar
    x.fillStyle = `rgba(255,${235 + v * 20},${225 + v * 30},${0.42 + v * 0.6})`
    x.beginPath(); x.ellipse(tx, ty + tw * 0.42, tw * 0.3 * (1 + v * 0.4), tw * 0.34, 0, 0, Math.PI * 2); x.fill()
  })
  // skin texture speckle
  const n = Math.floor(2600 * p.noise)
  for (let i = 0; i < n; i++) {
    const px = (r() - 0.5) * Wm * 1.1, py = (r() - 0.5) * L
    x.fillStyle = r() > 0.5 ? `rgba(0,0,0,${0.05 + r() * 0.12 * p.noise})` : `rgba(255,255,255,${0.04 + r() * 0.1 * p.noise})`
    x.fillRect(px, py, 1 + r() * 2, 1 + r() * 2)
  }
  g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 18
  g.drawImage(f, 0, 0)
  return c
}

export function synthFoot(seed, quality) {
  const params = randomFootParams(seed, quality)
  return { params, canvas: drawFoot(params) }
}
