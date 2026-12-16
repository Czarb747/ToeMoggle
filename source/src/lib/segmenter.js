// On-device AI segmentation (MediaPipe Interactive Segmenter, "Magic Touch").
// We point it at the centre of the on-screen guide and it returns the object
// under that point. Model + runtime ship with the page; nothing is uploaded.
import { FilesetResolver, InteractiveSegmenter } from '@mediapipe/tasks-vision'

let pending = null
export let aiStatus = 'idle' // idle | loading | ready | failed
const listeners = new Set()
export const onAiStatus = f => { listeners.add(f); return () => listeners.delete(f) }
const setStatus = s => { aiStatus = s; listeners.forEach(f => f(s)) }

const base = p => new URL(p, document.baseURI).href

// the model ships as a base64 script (a type the host can serve)
function loadModel() {
  return new Promise((res, rej) => {
    if (self.__magicTouchB64) return res(decode())
    const sc = document.createElement('script')
    sc.src = base('models/magic_touch.js'); sc.async = true
    sc.onload = () => self.__magicTouchB64 ? res(decode()) : rej(new Error('model missing'))
    sc.onerror = () => rej(new Error('model failed to load'))
    document.head.appendChild(sc)
  })
  function decode() { const s = atob(self.__magicTouchB64); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); self.__magicTouchB64 = null; return u }
}

export function loadSegmenter() {
  if (pending) return pending
  setStatus('loading')
  pending = (async () => {
    const fs = await FilesetResolver.forVisionTasks(base('wasm'))
    const buf = await loadModel()
    const make = delegate => InteractiveSegmenter.createFromOptions(fs, {
      baseOptions: { modelAssetBuffer: buf, delegate },
      outputCategoryMask: true, outputConfidenceMasks: true,
    })
    let seg
    try { seg = await make('GPU') } catch { seg = await make('CPU') }
    setStatus('ready')
    return seg
  })().catch(e => { console.warn('AI segmenter unavailable', e); setStatus('failed'); return null })
  return pending
}

// Returns a Uint8Array mask (1 = foot) the size of `canvas`, or null.
// Tries a few points along the guide's centre line and keeps the most foot-like mask.
export async function segmentFoot(canvas, points = [[0.5, 0.55], [0.5, 0.4], [0.5, 0.7]]) {
  const seg = await loadSegmenter()
  if (!seg) return null
  const w = canvas.width, h = canvas.height
  let best = null
  for (const [x, y] of points) {
    let mask = null
    try {
      seg.segment(canvas, { keypoint: { x, y } }, r => {
        const cm = r.confidenceMasks?.[0]
        if (cm) {
          const f = cm.getAsFloat32Array(), mw = cm.width, mh = cm.height
          mask = new Uint8Array(w * h)
          for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
            const sx = Math.min(mw - 1, Math.floor((xx / w) * mw)), sy = Math.min(mh - 1, Math.floor((yy / h) * mh))
            mask[yy * w + xx] = f[sy * mw + sx] > 0.5 ? 1 : 0
          }
        }
        r.close?.()
      })
    } catch (e) { console.warn(e) }
    if (!mask) continue
    let area = 0, minY = h, maxY = 0, minX = w, maxX = 0
    for (let i = 0; i < w * h; i++) if (mask[i]) { area++; const xx = i % w, yy = (i / w) | 0; if (yy < minY) minY = yy; if (yy > maxY) maxY = yy; if (xx < minX) minX = xx; if (xx > maxX) maxX = xx }
    const frac = area / (w * h), tall = (maxY - minY) / h, ar = (maxY - minY + 1) / Math.max(1, maxX - minX + 1)
    // a foot in the guide is tall, fairly narrow and fills a decent chunk of the frame
    const score = (frac > 0.05 && frac < 0.7 ? 1 : 0.2) * Math.min(1, tall / 0.7) * (ar > 1.4 && ar < 4.5 ? 1 : 0.4)
    if (!best || score > best.score) best = { mask, score }
  }
  return best && best.score > 0.3 ? best.mask : null
}
