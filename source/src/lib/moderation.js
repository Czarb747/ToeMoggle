// On-device nudity check (NSFWJS, MobileNetV2). Runs in the browser; frames are never uploaded.
let pending = null
const load = src => new Promise((res, rej) => {
  const s = document.createElement('script')
  s.src = new URL(src, document.baseURI).href; s.async = false
  s.onload = res; s.onerror = () => rej(new Error('Could not load ' + src))
  document.head.appendChild(s)
})

export function loadModerator() {
  if (!pending) pending = (async () => {
    if (!window.nsfwjs) { await load('vendor/nsfwjs.min.js'); await load('vendor/nsfw_model.min.js'); await load('vendor/nsfw_shard.min.js') }
    return window.nsfwjs.load()
  })().catch(e => { pending = null; throw e })
  return pending
}

// Returns { flagged, probs } for a video/canvas/image element.
export async function check(el) {
  const m = await loadModerator()
  if (!el || (el.videoWidth === 0 && el.tagName === 'VIDEO')) return { flagged: false, probs: {} }
  const r = await m.classify(el)
  const probs = Object.fromEntries(r.map(x => [x.className, x.probability]))
  const flagged = (probs.Porn || 0) + (probs.Hentai || 0) > 0.6 || (probs.Sexy || 0) > 0.8
  return { flagged, probs }
}

// Watches an element on an interval. Calls onFlag after 2 of the last 3 checks flag; onClean after the first clean check.
export function watch(getEl, { onFlag, onClean, onCheck, every = 1000 }) {
  let alive = true, hist = [], cleanSent = false, t
  const tick = async () => {
    if (!alive) return
    try {
      const { flagged } = await check(getEl())
      hist = [...hist.slice(-2), flagged]
      onCheck?.(flagged)
      if (hist.filter(Boolean).length >= 2) { alive = false; onFlag?.(); return }
      if (!flagged && !cleanSent && getEl()?.videoWidth) { cleanSent = true; onClean?.() }
    } catch { /* model not ready; try again */ }
    if (alive) t = setTimeout(tick, every)
  }
  tick()
  return () => { alive = false; clearTimeout(t) }
}
