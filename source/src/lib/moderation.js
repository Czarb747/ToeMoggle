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

// Classifies a small copy of the frame (keeps the main thread responsive on phones and tablets).
// Only the explicit classes count. "Sexy" fires on plain bare legs, so it is ignored.
let small = null
export async function check(el) {
  const m = await loadModerator()
  if (!el || (el.tagName === 'VIDEO' && (!el.videoWidth || el.readyState < 2))) return { flagged: false, suspect: false, probs: {} }
  if (!small) { small = document.createElement('canvas'); small.width = 224; small.height = 224 }
  const sw = el.videoWidth || el.width, sh = el.videoHeight || el.height
  const sc = Math.max(224 / sw, 224 / sh)
  small.getContext('2d').drawImage(el, (224 - sw * sc) / 2, (224 - sh * sc) / 2, sw * sc, sh * sc)
  const r = await m.classify(small)
  const probs = Object.fromEntries(r.map(x => [x.className, x.probability]))
  const explicit = (probs.Porn || 0) + (probs.Hentai || 0)
  return { flagged: explicit > 0.85, suspect: explicit > 0.7, probs }
}

// Watches an element on an interval. onCheck(suspect) after every check (use it to blur);
// onFlag after 3 of the last 4 checks are clearly explicit; onClean after the first clean check.
export function watch(getEl, { onFlag, onClean, onCheck, every = 1000 }) {
  let alive = true, hist = [], cleanSent = false, t
  const tick = async () => {
    if (!alive) return
    try {
      const el = getEl()
      if (el && !document.hidden) {
        const { flagged, suspect } = await check(el)
        if (!alive) return
        hist = [...hist.slice(-3), flagged]
        onCheck?.(suspect)
        if (hist.filter(Boolean).length >= 3) { alive = false; onFlag?.(); return }
        if (!suspect && !cleanSent && getEl()?.videoWidth) { cleanSent = true; onClean?.() }
      }
    } catch { /* model not ready; try again */ }
    if (alive) t = setTimeout(tick, every)
  }
  t = setTimeout(tick, 300)
  return () => { alive = false; clearTimeout(t) }
}
