export const CATS = [
  { id: 'toeAlignment', name: 'Toe alignment', short: 'ALIGN', desc: 'How cleanly the toe tips trace one smooth arc. Measured from the front edge of the toe outline.' },
  { id: 'symmetry', name: 'Foot symmetry', short: 'SYM', desc: 'How balanced the outline is around the foot’s long axis.' },
  { id: 'arch', name: 'Arch shape', short: 'ARCH', desc: 'Midfoot width versus forefoot width, compared with the arch style you prefer.' },
  { id: 'toeRatio', name: 'Toe-to-foot proportions', short: 'TOE%', desc: 'How much of the total length sits in front of the ball of the foot.' },
  { id: 'heel', name: 'Heel shape', short: 'HEEL', desc: 'Heel width relative to the forefoot, against your target.' },
  { id: 'texture', name: 'Visible skin texture', short: 'TONE', desc: 'Evenness of skin tone across the foot (lighting matters a lot).' },
  { id: 'smoothness', name: 'Surface smoothness', short: 'SMOOTH', desc: 'Amount of fine high-frequency detail on the skin surface.' },
  { id: 'nails', name: 'Nail uniformity', short: 'NAILS', desc: 'How consistent the brightest spots (usually nails) are across the toe tips.' },
  { id: 'structure', name: 'Structural proportions', short: 'BUILD', desc: 'Length-to-width ratio of the whole foot against your target.' },
  { id: 'shape', name: 'Foot shape class', short: 'CLASS', desc: 'How clearly the toes match a classic shape, with a bonus for your favourite.' },
]

export const SHAPE_INFO = {
  Egyptian: 'Big toe leads, the rest taper down in a neat diagonal.',
  Greek: 'Second toe is the longest. The classic statue look.',
  Roman: 'First two or three toes line up almost evenly.',
  Germanic: 'Big toe leads, the other four sit at nearly the same length.',
  Celtic: 'Second and third toes lead together.',
  Square: 'All toes land close to one line.',
}

export const DEFAULT_RUBRIC = {
  weights: Object.fromEntries(CATS.map(c => [c.id, 1])),
  archPref: 'medium',
  shapePref: 'any',
  lwTarget: 2.6,
  toeRatioTarget: 0.23,
  heelTarget: 0.64,
  strictness: 1,
}

export const PRESETS = {
  Balanced: {},
  'Statue mode': { shapePref: 'Greek', archPref: 'high', weights: { shape: 2, symmetry: 1.5, toeAlignment: 1.5, texture: 0.5, smoothness: 0.5 } },
  'Skin purist': { weights: { texture: 2.5, smoothness: 2.5, nails: 2, toeAlignment: 0.5, structure: 0.5, shape: 0.3 } },
  'Structure nerd': { weights: { structure: 2, toeRatio: 2, heel: 1.5, arch: 1.5, texture: 0.3, smoothness: 0.3, nails: 0.5 } },
  'Flat-foot pride': { archPref: 'flat', weights: { arch: 2.5 } },
}

export function applyPreset(name) {
  const p = PRESETS[name] || {}
  return { ...DEFAULT_RUBRIC, ...p, weights: { ...DEFAULT_RUBRIC.weights, ...(p.weights || {}) } }
}

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const FLOOR = 28

export function scoreMetrics(m, rub = DEFAULT_RUBRIC) {
  const k = rub.strictness || 1
  const gauss = (v, t, tol) => FLOOR + (100 - FLOOR) * Math.exp(-(((v - t) / (tol / k)) ** 2))
  const lin = (v, good, bad) => FLOOR + (100 - FLOOR) * clamp(1 - ((v - good) / (bad - good)) * k)
  const archT = { high: 0.62, medium: 0.69, flat: 0.8 }[rub.archPref] ?? 0.69
  let shape
  if (rub.shapePref === 'any') shape = 60 + 38 * m.shapeConf
  else if (rub.shapePref === m.shape) shape = 86 + 14 * m.shapeConf
  else shape = 42 + 26 * m.shapeConf
  const s = {
    toeAlignment: lin(m.alignRms, 0.018, 0.06),
    symmetry: lin(-m.symmetry, -0.95, -0.84),
    arch: gauss(m.archIndex, archT, 0.08),
    toeRatio: gauss(m.toeRatio, rub.toeRatioTarget, 0.07),
    heel: gauss(m.heelRatio, rub.heelTarget, 0.09),
    texture: lin(m.toneCv, 0.04, 0.22),
    smoothness: lin(m.hf, 0.008, 0.09),
    nails: lin(m.nailCv, 0.01, 0.15),
    structure: gauss(m.lw, rub.lwTarget, 0.5),
    shape: clamp(shape, 0, 100),
  }
  for (const key in s) s[key] = Math.round(s[key])
  let tw = 0, acc = 0
  for (const c of CATS) { const wt = rub.weights[c.id] ?? 1; tw += wt; acc += wt * s[c.id] }
  const overall = tw ? Math.round((acc / tw) * 10) / 10 : 0
  return { scores: s, overall }
}

export function grade(o) {
  if (o >= 93) return { g: 'S+', label: 'Mythic foot card' }
  if (o >= 87) return { g: 'S', label: 'Elite foot card' }
  if (o >= 80) return { g: 'A', label: 'Certified foot card' }
  if (o >= 72) return { g: 'B', label: 'Solid foot card' }
  if (o >= 62) return { g: 'C', label: 'Respectable foot card' }
  return { g: 'D', label: 'Underdog foot card' }
}

// Bots are drawn feet, which are cleaner than any real photo, so their scores are scaled by
// difficulty: quality 0.15 (Rookie) lands well below a decent real scan, 0.95 (Legend) near the top.
export function botScored(m, rub, quality = 0.5) {
  const base = scoreMetrics(m, rub)
  const k = 0.6 + 0.4 * Math.max(0, Math.min(1, quality))
  const s = {}
  for (const key in base.scores) s[key] = Math.max(12, Math.round(base.scores[key] * k))
  let tw = 0, acc = 0
  for (const c of CATS) { const wt = rub.weights[c.id] ?? 1; tw += wt; acc += wt * s[c.id] }
  return { scores: s, overall: tw ? Math.round((acc / tw) * 10) / 10 : 0 }
}
