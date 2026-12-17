// Local, in-browser foot image analysis. No network, no ML model:
// classic image processing (background separation, skin-tone mask,
// connected components, principal axis, width profiles, texture filters).
// It measures real pixels, but it is a heuristic built for entertainment.

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))

export function imageToPixels(src, maxSide = 240) {
  const sw = src.videoWidth || src.naturalWidth || src.width
  const sh = src.videoHeight || src.naturalHeight || src.height
  const s = Math.min(1, maxSide / Math.max(sw, sh))
  const w = Math.max(16, Math.round(sw * s)), h = Math.max(16, Math.round(sh * s))
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(src, 0, 0, w, h)
  return { data: ctx.getImageData(0, 0, w, h).data, w, h, canvas: c }
}

function otsu(values, bins = 256, maxV) {
  const hist = new Float64Array(bins)
  for (let i = 0; i < values.length; i++) hist[Math.min(bins - 1, Math.floor((values[i] / maxV) * (bins - 1)))]++
  const total = values.length
  let sum = 0
  for (let i = 0; i < bins; i++) sum += i * hist[i]
  let sumB = 0, wB = 0, best = 0, thr = 0
  for (let i = 0; i < bins; i++) {
    wB += hist[i]; if (!wB) continue
    const wF = total - wB; if (!wF) break
    sumB += i * hist[i]
    const mB = sumB / wB, mF = (sum - sumB) / wF
    const between = wB * wF * (mB - mF) ** 2
    if (between > best) { best = between; thr = i }
  }
  return (thr / (bins - 1)) * maxV
}

function largestComponent(mask, w, h) {
  const N = w * h, label = new Int32Array(N), q = new Int32Array(N)
  let bestId = 0, bestSize = 0, bestTouch = 0, id = 0
  for (let s = 0; s < N; s++) {
    if (!mask[s] || label[s]) continue
    id++; let head = 0, tail = 0, size = 0, touch = 0
    q[tail++] = s; label[s] = id
    while (head < tail) {
      const p = q[head++]; size++
      const x = p % w, y = (p / w) | 0
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) touch++
      if (x > 0 && mask[p - 1] && !label[p - 1]) { label[p - 1] = id; q[tail++] = p - 1 }
      if (x < w - 1 && mask[p + 1] && !label[p + 1]) { label[p + 1] = id; q[tail++] = p + 1 }
      if (y > 0 && mask[p - w] && !label[p - w]) { label[p - w] = id; q[tail++] = p - w }
      if (y < h - 1 && mask[p + w] && !label[p + w]) { label[p + w] = id; q[tail++] = p + w }
    }
    if (size > bestSize) { bestSize = size; bestId = id; bestTouch = touch }
  }
  const out = new Uint8Array(N)
  for (let i = 0; i < N; i++) if (label[i] === bestId && bestId) out[i] = 1
  // fill holes: flood the background from the border
  const bg = new Uint8Array(N); let head = 0, tail = 0
  const push = p => { if (!out[p] && !bg[p]) { bg[p] = 1; q[tail++] = p } }
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x) }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1) }
  while (head < tail) {
    const p = q[head++], x = p % w, y = (p / w) | 0
    if (x > 0) push(p - 1); if (x < w - 1) push(p + 1); if (y > 0) push(p - w); if (y < h - 1) push(p + w)
  }
  let area = 0
  for (let i = 0; i < N; i++) { if (!bg[i]) out[i] = 1; area += out[i] }
  const perim = 2 * (w + h)
  return { mask: out, area, touch: bestTouch / perim }
}

function smoothMask(m, w, h) {
  const o = new Uint8Array(w * h)
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const p = y * w + x
    const s = m[p - w - 1] + m[p - w] + m[p - w + 1] + m[p - 1] + m[p] + m[p + 1] + m[p + w - 1] + m[p + w] + m[p + w + 1]
    o[p] = s >= 5 ? 1 : 0
  }
  return o
}

function segment(data, w, h) {
  const N = w * h
  const lum = new Float32Array(N), dist = new Float32Array(N), skin = new Uint8Array(N)
  // background colour from the image border
  let br = 0, bgc = 0, bb = 0, n = 0
  const bord = []
  for (let x = 0; x < w; x++) bord.push(x, (h - 1) * w + x)
  for (let y = 0; y < h; y++) bord.push(y * w, y * w + w - 1)
  for (const p of bord) { br += data[p * 4]; bgc += data[p * 4 + 1]; bb += data[p * 4 + 2]; n++ }
  br /= n; bgc /= n; bb /= n
  for (let i = 0; i < N; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2]
    const Y = 0.299 * r + 0.587 * g + 0.114 * b
    const Cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b
    const Cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b
    lum[i] = Y
    dist[i] = Math.sqrt((r - br) ** 2 + (g - bgc) ** 2 + (b - bb) ** 2)
    skin[i] = Cr > 133 && Cr < 180 && Cb > 77 && Cb < 135 && Y > 35 ? 1 : 0
  }
  const thr = otsu(dist, 256, 442)
  const a = new Uint8Array(N), c = new Uint8Array(N)
  for (let i = 0; i < N; i++) { a[i] = dist[i] > thr ? 1 : 0; c[i] = a[i] && skin[i] ? 1 : 0 }
  const cands = [a, skin, c].map(m => largestComponent(smoothMask(m, w, h), w, h))
  const quality = r => {
    const f = r.area / N
    const areaQ = f < 0.04 ? f / 0.04 : f > 0.85 ? Math.max(0, (1 - f) / 0.15) : 1
    return areaQ * (1 - clamp(r.touch * 3))
  }
  let best = cands[0], bq = quality(cands[0])
  for (const r of cands.slice(1)) { const q = quality(r); if (q > bq + 0.05) { best = r; bq = q } }
  return { ...best, lum, quality: bq }
}


// The on-screen guide: foot centred, toes up, filling the frame top to bottom.
export const GUIDE = { cx: 0.5, cy: 0.5, rx: 0.34, ry: 0.47 }

function kmeans(pts, k, iters = 10) {
  const n = pts.length / 3
  if (n < k) return []
  const C = []
  for (let j = 0; j < k; j++) { const i = Math.floor(((j + 0.5) / k) * n); C.push([pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]]) }
  const asg = new Int32Array(n)
  for (let it = 0; it < iters; it++) {
    for (let i = 0; i < n; i++) {
      let best = 0, bd = 1e18
      for (let j = 0; j < k; j++) { const d = (pts[i * 3] - C[j][0]) ** 2 + (pts[i * 3 + 1] - C[j][1]) ** 2 + (pts[i * 3 + 2] - C[j][2]) ** 2; if (d < bd) { bd = d; best = j } }
      asg[i] = best
    }
    const S = Array.from({ length: k }, () => [0, 0, 0, 0])
    for (let i = 0; i < n; i++) { const s = S[asg[i]]; s[0] += pts[i * 3]; s[1] += pts[i * 3 + 1]; s[2] += pts[i * 3 + 2]; s[3]++ }
    S.forEach((s, j) => { if (s[3]) C[j] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]] })
  }
  // per-cluster variance and weight
  const V = Array.from({ length: k }, () => [0, 0, 0, 0])
  for (let i = 0; i < n; i++) { const c = C[asg[i]], v = V[asg[i]]; v[0] += (pts[i * 3] - c[0]) ** 2; v[1] += (pts[i * 3 + 1] - c[1]) ** 2; v[2] += (pts[i * 3 + 2] - c[2]) ** 2; v[3]++ }
  return C.map((c, j) => ({ m: c, v: V[j].slice(0, 3).map((x, d) => Math.max([9, 9, 30][d], x / Math.max(1, V[j][3]))), w: V[j][3] / n })).filter(c => c.w > 0.03)
}
const cdist = (f0, f1, f2, cs) => { let b = 1e18; for (const c of cs) { const d = (f0 - c.m[0]) ** 2 / c.v[0] + (f1 - c.m[1]) ** 2 / c.v[1] + (f2 - c.m[2]) ** 2 / c.v[2] + Math.log(c.v[0] * c.v[1] * c.v[2]) * 0.5; if (d < b) b = d } return b }

function erodeDilate(m, w, h, r, erode) {
  const o = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = erode ? 1 : 0
    for (let dy = -r; dy <= r && (erode ? v : !v); dy++) for (let dx = -r; dx <= r; dx++) {
      const xx = x + dx, yy = y + dy
      const q = xx < 0 || yy < 0 || xx >= w || yy >= h ? 0 : m[yy * w + xx]
      if (erode && !q) { v = 0; break } if (!erode && q) { v = 1; break }
    }
    o[y * w + x] = v
  }
  return o
}

function segmentGuided(data, w, h) {
  const N = w * h, F = new Float32Array(N * 3), lum = new Float32Array(N)
  for (let i = 0; i < N; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2]
    const Y = 0.299 * r + 0.587 * g + 0.114 * b
    F[i * 3] = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b
    F[i * 3 + 1] = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b
    F[i * 3 + 2] = Y * 0.45
    lum[i] = Y
  }
  const fg = [], bg = []
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const u = x / w, v = y / h, i = y * w + x
    if (u > 0.44 && u < 0.56 && v > 0.32 && v < 0.78) fg.push(F[i * 3], F[i * 3 + 1], F[i * 3 + 2])
    else if (u < 0.09 || u > 0.91 || v < 0.025) bg.push(F[i * 3], F[i * 3 + 1], F[i * 3 + 2])
  }
  const fC = kmeans(fg, 2), bC = kmeans(bg, 4)
  if (!fC.length || !bC.length) return null
  let m = new Uint8Array(N)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x
    const e = ((x / w - GUIDE.cx) / GUIDE.rx) ** 2 + ((y / h - GUIDE.cy) / GUIDE.ry) ** 2
    if (e > 1.6) continue
    const dF = cdist(F[i * 3], F[i * 3 + 1], F[i * 3 + 2], fC), dB = cdist(F[i * 3], F[i * 3 + 1], F[i * 3 + 2], bC)
    m[i] = dF + (e > 1 ? 3 : -1) < dB ? 1 : 0
  }
  // open to cut thin bridges to similar-coloured background, then close
  const r = Math.max(1, Math.round(Math.min(w, h) / 90))
  m = erodeDilate(erodeDilate(m, w, h, r, true), w, h, r, false)
  m = erodeDilate(erodeDilate(m, w, h, r, false), w, h, r, true)
  // keep the component that covers the centre core
  const res = componentAt(m, w, h)
  if (!res) return null
  const f = res.area / N
  const core = res.core
  const quality = clamp(core) * (f < 0.05 ? f / 0.05 : f > 0.75 ? 0.3 : 1)
  return { mask: res.mask, area: res.area, lum, quality, guided: true }
}

function componentAt(mask, w, h) {
  const N = w * h, label = new Int32Array(N), q = new Int32Array(N)
  let id = 0, best = null
  for (let s = 0; s < N; s++) {
    if (!mask[s] || label[s]) continue
    id++; let head = 0, tail = 0, size = 0, core = 0, coreN = 0
    q[tail++] = s; label[s] = id
    while (head < tail) {
      const p = q[head++]; size++
      const x = p % w, y = (p / w) | 0
      if (Math.abs(x / w - 0.5) < 0.06 && y / h > 0.35 && y / h < 0.75) core++
      if (x > 0 && mask[p - 1] && !label[p - 1]) { label[p - 1] = id; q[tail++] = p - 1 }
      if (x < w - 1 && mask[p + 1] && !label[p + 1]) { label[p + 1] = id; q[tail++] = p + 1 }
      if (y > 0 && mask[p - w] && !label[p - w]) { label[p - w] = id; q[tail++] = p - w }
      if (y < h - 1 && mask[p + w] && !label[p + w]) { label[p + w] = id; q[tail++] = p + w }
    }
    void coreN
    const score = core * 4 + size * 0.01
    if (!best || score > best.score) best = { id, size, core, score }
  }
  if (!best) return null
  let coreTotal = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (Math.abs(x / w - 0.5) < 0.06 && y / h > 0.35 && y / h < 0.75) coreTotal++
  const out = new Uint8Array(N)
  for (let i = 0; i < N; i++) if (label[i] === best.id) out[i] = 1
  const filled = largestComponent(out, w, h) // fills holes
  return { mask: filled.mask, area: filled.area, core: best.core / Math.max(1, coreTotal) }
}

// Trim a foot mask down to the foot: drop pixels whose colour doesn't match the skin at the
// centre of the guide (jeans, socks, floor, walls), drop anything well outside the guide,
// cut thin bridges, then keep the piece that covers the guide's centre.
export function refineFootMask(data, mask, w, h) {
  const N = w * h
  const cb = new Float32Array(N), cr = new Float32Array(N), Y = new Float32Array(N)
  for (let i = 0; i < N; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2]
    Y[i] = 0.299 * r + 0.587 * g + 0.114 * b
    cb[i] = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b
    cr[i] = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b
  }
  // skin model from the centre core of the mask (median + MAD, robust to a bit of leak)
  const sb = [], sr = [], sy = []
  for (let y = Math.round(h * 0.3); y < h * 0.72; y++) for (let x = Math.round(w * 0.4); x < w * 0.6; x++) {
    const i = y * w + x; if (mask[i]) { sb.push(cb[i]); sr.push(cr[i]); sy.push(Y[i]) }
  }
  if (sb.length < 30) return null
  const med = a => { const t = Float32Array.from(a).sort(); return t[t.length >> 1] }
  const mad = (a, m) => med(a.map(v => Math.abs(v - m)))
  const mb = med(sb), mr = med(sr), my = med(sy)
  const db = Math.max(3.5, mad(sb, mb) * 1.48), dr = Math.max(3.5, mad(sr, mr) * 1.48), dy = Math.max(22, mad(sy, my) * 1.48)
  let m = new Uint8Array(N), before = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x
    if (!mask[i]) continue
    before++
    const e = ((x / w - GUIDE.cx) / GUIDE.rx) ** 2 + ((y / h - GUIDE.cy) / GUIDE.ry) ** 2
    if (e > 1.35) continue
    const d = ((cb[i] - mb) / db) ** 2 + ((cr[i] - mr) / dr) ** 2 + ((Y[i] - my) / (dy * 2.2)) ** 2
    m[i] = d < (e > 1 ? 6 : 10) ? 1 : 0
  }
  m = smoothMask(m, w, h)
  const r = Math.max(1, Math.round(Math.min(w, h) / 45))
  m = erodeDilate(erodeDilate(m, w, h, r, true), w, h, r, false)
  const res = componentAt(m, w, h)
  if (!res || res.area < before * 0.25 || res.area < N * 0.03) return null
  return res
}

export function analyzePixels({ data, w, h }, opts = {}) {
  const N = w * h
  let seg = null
  if (opts.mask) {
    let m = smoothMask(opts.mask, w, h)
    const res = (opts.refine !== false && refineFootMask(data, m, w, h)) || componentAt(m, w, h)
    if (res && res.area > N * 0.03) {
      const lum = new Float32Array(N)
      for (let i = 0; i < N; i++) lum[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]
      seg = { mask: res.mask, area: res.area, lum, quality: 1, guided: true, ai: true }
    }
  }
  if (!seg && opts.guided !== false) { seg = segmentGuided(data, w, h); if (seg) { const rf = refineFootMask(data, seg.mask, w, h); if (rf) seg = { ...seg, mask: rf.mask, area: rf.area } } }
  if (!seg?.ai && (!seg || seg.quality < 0.45)) { const alt = segment(data, w, h); if (!seg || alt.quality > seg.quality + 0.15) seg = alt }
  const { mask, area, lum, quality } = seg
  const guided = !!seg.guided
  if (area < N * 0.01) return { ok: false, reason: 'No foot-like shape found. Try a top-down photo of one bare foot on a plain background.' }

  // principal axis
  let cx = 0, cy = 0
  for (let i = 0; i < N; i++) if (mask[i]) { cx += i % w; cy += (i / w) | 0 }
  cx /= area; cy /= area
  let m20 = 0, m02 = 0, m11 = 0
  for (let i = 0; i < N; i++) if (mask[i]) { const dx = i % w - cx, dy = ((i / w) | 0) - cy; m20 += dx * dx; m02 += dy * dy; m11 += dx * dy }
  const th = 0.5 * Math.atan2(2 * m11, m20 - m02)
  const ux = Math.cos(th), uy = Math.sin(th)
  const vx = -uy, vy = ux

  let amin = 1e9, amax = -1e9
  const A = new Float32Array(area), B = new Float32Array(area), IDX = new Int32Array(area)
  let k = 0
  for (let i = 0; i < N; i++) if (mask[i]) {
    const dx = i % w - cx, dy = ((i / w) | 0) - cy
    const a = dx * ux + dy * uy, b = dx * vx + dy * vy
    A[k] = a; B[k] = b; IDX[k] = i; k++
    if (a < amin) amin = a; if (a > amax) amax = a
  }
  const K = 48, len = Math.max(1, amax - amin)
  const bmin = new Float32Array(K).fill(1e9), bmax = new Float32Array(K).fill(-1e9)
  for (let j = 0; j < area; j++) {
    const bin = Math.min(K - 1, Math.floor(((A[j] - amin) / len) * K))
    if (B[j] < bmin[bin]) bmin[bin] = B[j]; if (B[j] > bmax[bin]) bmax[bin] = B[j]
  }
  for (let i = 0; i < K; i++) if (bmin[i] > bmax[i]) { bmin[i] = 0; bmax[i] = 0 }
  let widths = Array.from({ length: K }, (_, i) => bmax[i] - bmin[i])
  const mean = (arr, s, e) => { let t = 0, c = 0; for (let i = Math.floor(s * K); i < Math.ceil(e * K); i++) { t += arr[i]; c++ } return t / Math.max(1, c) }
  // toes are at the wider end
  const mx = (s, e) => Math.max(...widths.slice(Math.floor(s * K), Math.ceil(e * K)))
  let flip = mx(0.04, 0.5) > mx(0.5, 0.96)
  // guide says toes point up: trust it when the foot is roughly vertical
  if (guided && Math.abs(uy) > 0.75) flip = uy > 0 // amin end is the top when uy > 0

  let lo = Array.from(bmin), hi = Array.from(bmax)
  if (flip) { widths.reverse(); lo.reverse(); hi.reverse() }
  const tA = a => flip ? (amax - a) / len : (a - amin) / len // 0 heel .. 1 toe tip

  const maxW = Math.max(...widths.slice(Math.floor(K * 0.5), Math.floor(K * 0.92)), 1)
  let ballBin = Math.floor(K * 0.5)
  for (let i = Math.floor(K * 0.45); i < Math.floor(K * 0.92); i++) if (widths[i] >= widths[ballBin]) ballBin = i
  const tBall = (ballBin + 0.5) / K
  const heelW = mean(widths, 0.06, 0.18)
  let midW = 1e9
  for (let i = Math.floor(K * 0.3); i < Math.floor(K * 0.62); i++) midW = Math.min(midW, widths[i])
  const archIndex = midW / maxW
  const heelRatio = heelW / maxW
  const heelRound = widths[1] / Math.max(1, heelW)
  const lw = len / maxW
  const toeRatio = 1 - tBall

  // symmetry: centre offset relative to width, per bin
  let symAcc = 0, symW = 0
  for (let i = 2; i < K - 2; i++) { const wd = hi[i] - lo[i]; if (wd < 2) continue; symAcc += (1 - Math.abs(hi[i] + lo[i]) / wd) * wd; symW += wd }
  const symmetry = symW ? symAcc / symW : 0.5

  // front envelope of toes
  const M = 36, fb = new Float32Array(M).fill(-1)
  let bLo = 1e9, bHi = -1e9
  for (let j = 0; j < area; j++) if (tA(A[j]) > 0.62) { if (B[j] < bLo) bLo = B[j]; if (B[j] > bHi) bHi = B[j] }
  const bSpan = Math.max(1, bHi - bLo)
  const tipPix = new Int32Array(M).fill(-1)
  for (let j = 0; j < area; j++) {
    const t = tA(A[j]); if (t <= 0.62) continue
    const s = Math.min(M - 1, Math.floor(((B[j] - bLo) / bSpan) * M))
    if (t > fb[s]) { fb[s] = t; tipPix[s] = IDX[j] }
  }
  const f = Array.from(fb, v => (v < 0 ? 0.62 : v))
  const fs = f.map((v, i) => (f[Math.max(0, i - 1)] + 2 * v + f[Math.min(M - 1, i + 1)]) / 4)
  // quadratic fit residual -> alignment
  let S0 = 0, S1 = 0, S2 = 0, S3 = 0, S4 = 0, T0 = 0, T1 = 0, T2 = 0
  for (let i = 0; i < M; i++) { const x = i / (M - 1) - 0.5, y = fs[i]; S0++; S1 += x; S2 += x * x; S3 += x ** 3; S4 += x ** 4; T0 += y; T1 += x * y; T2 += x * x * y }
  const det3 = (a, b, c, d, e, f2, g, h2, i2) => a * (e * i2 - f2 * h2) - b * (d * i2 - f2 * g) + c * (d * h2 - e * g)
  const D = det3(S0, S1, S2, S1, S2, S3, S2, S3, S4) || 1
  const c0 = det3(T0, S1, S2, T1, S2, S3, T2, S3, S4) / D
  const c1 = det3(S0, T0, S2, S1, T1, S3, S2, T2, S4) / D
  const c2 = det3(S0, S1, T0, S1, S2, T1, S2, S3, T2) / D
  let rss = 0
  for (let i = 0; i < M; i++) { const x = i / (M - 1) - 0.5; rss += (fs[i] - (c0 + c1 * x + c2 * x * x)) ** 2 }
  const alignRms = Math.sqrt(rss / M)
  // toe peaks
  const peaks = []
  for (let i = 1; i < M - 1; i++) if (f[i] >= f[i - 1] && f[i] > f[i + 1] && f[i] > 0.7) peaks.push(i)
  const toeCount = clamp(peaks.length, 1, 5)

  // foot shape class
  const left = fs.slice(0, 6).reduce((a, b) => a + b, 0), right = fs.slice(M - 6).reduce((a, b) => a + b, 0)
  const ordered = left >= right ? fs : [...fs].reverse()
  const at = p => ordered[Math.min(M - 1, Math.round(p * (M - 1)))]
  let p = [0.12, 0.3, 0.48, 0.66, 0.84].map(at)
  if (peaks.length >= 3) {
    const pk = (left >= right ? peaks : peaks.map(i => M - 1 - i).reverse()).map(i => (left >= right ? f : [...f].reverse())[i])
    p = pk.slice(0, 5); while (p.length < 5) p.push(p[p.length - 1] - 0.03)
  }
  const rng3 = arr => Math.max(...arr) - Math.min(...arr)
  const d12 = p[0] - p[1], d23 = p[1] - p[2]
  let shape, shapeConf
  if (rng3(p.slice(0, 4)) < 0.025 && p[0] - p[4] < 0.06) { shape = 'Square'; shapeConf = 1 - rng3(p.slice(0, 4)) / 0.025 }
  else if (d12 < -0.004) {
    if (Math.abs(d23) < 0.01) { shape = 'Celtic'; shapeConf = clamp(0.5 + (0.01 - Math.abs(d23)) * 50) }
    else { shape = 'Greek'; shapeConf = clamp(0.4 - d12 * 20) }
  }
  else if (d12 < 0.015 && d23 < 0.022) { shape = 'Roman'; shapeConf = clamp(1 - d12 / 0.015 * 0.5) }
  else if (d12 > 0.035 && rng3(p.slice(1, 4)) < 0.035) { shape = 'Germanic'; shapeConf = clamp(d12 / 0.08) }
  else { shape = 'Egyptian'; shapeConf = clamp(0.4 + d12 * 10 + (p[1] - p[3]) * 6) }

  // texture: tone evenness (low freq) + fine detail (high freq) inside an eroded mask
  let lapSum = 0, cnt = 0, tSum = 0, tSq = 0
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const p0 = y * w + x
    if (!(mask[p0] && mask[p0 - 2] && mask[p0 + 2] && mask[p0 - 2 * w] && mask[p0 + 2 * w])) continue
    const lap = Math.abs(4 * lum[p0] - lum[p0 - 1] - lum[p0 + 1] - lum[p0 - w] - lum[p0 + w])
    const blur = (lum[p0] + lum[p0 - 1] + lum[p0 + 1] + lum[p0 - w] + lum[p0 + w]) / 5
    lapSum += lap; tSum += blur; tSq += blur * blur; cnt++
  }
  const lm = cnt ? tSum / cnt : 128
  const hf = cnt ? lapSum / cnt / Math.max(20, lm) : 0.1
  const toneCv = cnt ? Math.sqrt(Math.max(0, tSq / cnt - lm * lm)) / Math.max(20, lm) : 0.3

  // nails: brightest pixels per segment across the toe tip band
  const segs = Array.from({ length: 5 }, () => [])
  for (let j = 0; j < area; j++) {
    const t = tA(A[j]); if (t < 0.86) continue
    const s = Math.min(4, Math.floor(((B[j] - bLo) / bSpan) * 5))
    segs[s].push(lum[IDX[j]])
  }
  const tops = segs.filter(s => s.length > 2).map(s => { s.sort((a, b) => b - a); const n2 = Math.max(1, Math.floor(s.length * 0.2)); return s.slice(0, n2).reduce((a, b) => a + b, 0) / n2 })
  const tm = tops.reduce((a, b) => a + b, 0) / Math.max(1, tops.length)
  const nailCv = tops.length > 1 ? Math.sqrt(tops.reduce((a, b) => a + (b - tm) ** 2, 0) / tops.length) / Math.max(20, tm) : 0.12

  // geometry for drawing (normalised image coords)
  const toXY = (t, b) => { const a = flip ? amax - t * len : amin + t * len; return [(cx + a * ux + b * vx) / w, (cy + a * uy + b * vy) / h] }
  const left2 = [], right2 = []
  for (let i = 0; i < K; i++) { const t = (i + 0.5) / K; left2.push(toXY(t, lo[i])); right2.push(toXY(t, hi[i])) }
  const tips = peaks.map(i => tipPix[i]).filter(v => v >= 0).map(pp => [(pp % w) / w, ((pp / w) | 0) / h])
  const medialLo = left >= right // lower-b side has the big toe
  const archB = medialLo ? lo[Math.floor(K * 0.45)] : hi[Math.floor(K * 0.45)]
  const landmarks = [
    { id: 'heel', label: 'Heel', p: toXY(0.02, (lo[1] + hi[1]) / 2) },
    { id: 'arch', label: 'Arch', p: toXY(0.45, archB) },
    { id: 'ballM', label: 'Ball', p: toXY(tBall, medialLo ? lo[ballBin] : hi[ballBin]) },
    { id: 'ballL', label: '', p: toXY(tBall, medialLo ? hi[ballBin] : lo[ballBin]) },
    { id: 'mid', label: 'Midfoot', p: toXY(0.5, (lo[24] + hi[24]) / 2) },
  ]

  const frac = area / N
  if (lw < 1.5 || lw > 4.6 || frac < 0.03) return { ok: false, reason: 'Could not lock onto a foot inside the guide.' }
  const confidence = clamp(quality * 0.6 + (lw > 1.7 && lw < 4.2 ? 0.25 : 0) + (cnt > 200 ? 0.15 : 0))
  return {
    ok: true, confidence, ai: !!seg.ai, mask,
    metrics: { alignRms, symmetry, archIndex, toeRatio, heelRatio, heelRound, toneCv, hf, nailCv, lw, toeCount, shape, shapeConf, shapeProfile: p },
    geo: { left: left2, right: right2, tips, landmarks, center: [cx / w, cy / h], aspect: w / h },
  }
}

export function analyzeSource(src, maxSide = 240, opts) {
  return analyzePixels(imageToPixels(src, maxSide), opts)
}
