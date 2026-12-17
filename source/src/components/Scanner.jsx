import React, { useEffect, useRef, useState } from 'react'
import FootOverlay from './FootOverlay.jsx'
import { GuideSVG, PositionTips, Aligner, cropVideo } from './Guide.jsx'
import { analyzeSource, analyzePixels, imageToPixels } from '../lib/analyze.js'
import { segmentFoot, loadSegmenter, onAiStatus, aiStatus } from '../lib/segmenter.js'
import { synthFoot, hashStr } from '../lib/synth.js'
import { LOADING, sfx, uid } from '../lib/store.js'

export function buildResult(src, source, extra = {}) {
  const a = analyzeSource(src, 260)
  if (!a.ok) return { ok: false, reason: a.reason }
  return { ok: true, id: uid(), at: Date.now(), source, simulated: source === 'demo' || source === 'ai', img: src, metrics: a.metrics, geo: a.geo, confidence: a.confidence, ...extra }
}

export async function buildResultAI(src, source) {
  const px = imageToPixels(src, 256)
  const mask = await segmentFoot(px.canvas)
  const a = analyzePixels(px, { mask })
  if (!a.ok) return { ok: false, reason: a.reason }
  return { ok: true, id: uid(), at: Date.now(), source, simulated: false, img: src, metrics: a.metrics, geo: a.geo, confidence: a.confidence, ai: a.ai }
}

const loadImage = file => new Promise((res, rej) => {
  const url = URL.createObjectURL(file)
  const im = new Image()
  im.onload = () => {
    // copy to a canvas so the object URL can be released right away
    const c = document.createElement('canvas')
    const s = Math.min(1, 900 / Math.max(im.naturalWidth, im.naturalHeight))
    c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s)
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height)
    URL.revokeObjectURL(url); res(c)
  }
  im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('That file could not be read as an image.')) }
  im.src = url
})

export default function Scanner({ label = 'Your foot', onDone, sound, auto, lastResult, accent = '#3dff8b', compact, liveOnly, stream, onLive }) {
  const [phase, setPhase] = useState(auto ? 'scanning' : 'pick') // pick | align | camera | confirm | scanning | error
  const [pending, setPending] = useState(null)
  const [raw, setRaw] = useState(null)
  const [progress, setProgress] = useState(0)
  const [err, setErr] = useState('')
  const [camErr, setCamErr] = useState('')
  const [liveGeo, setLiveGeo] = useState(null)
  const [drag, setDrag] = useState(false)
  const [from, setFrom] = useState('pick')
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const fileRef = useRef(null)
  const shotRef = useRef(null)
  const maskRef = useRef(null)
  const [ai, setAi] = useState(aiStatus)
  useEffect(() => { if (!auto) loadSegmenter(); return onAiStatus(setAi) }, []) // eslint-disable-line

  const live = useRef(onLive); live.current = onLive
  const emit = st => { try { live.current?.(st) } catch { /* ignore */ } }
  const stopCam = () => { streamRef.current?.getTracks().forEach(t => t.stop()); streamRef.current = null }
  useEffect(() => stopCam, [])

  const toConfirm = (res, back) => {
    setFrom(back)
    if (!res.ok) { setErr(res.reason); setPhase('error'); return }
    setPending(res); setPhase('confirm'); emit({ phase: 'confirm', geo: res.geo })
  }
  const startScan = res => {
    if (!res.ok) { setErr(res.reason); setPhase('error'); return }
    setPending(res); setProgress(0); setPhase('scanning')
  }

  useEffect(() => {
    if (auto && !pending) {
      const { canvas } = synthFoot(auto.seed, auto.quality)
      startScan(buildResult(canvas, 'ai', { name: auto.name }))
    }
  }, [auto]) // eslint-disable-line

  useEffect(() => {
    if (phase !== 'scanning' || !pending) return
    let raf, start = performance.now(), lastTick = -1
    const dur = auto ? 2600 : 4200
    const step = now => {
      const p = Math.min(1, (now - start) / dur)
      setProgress(p)
      const tick = Math.floor(p * 20)
      if (tick !== lastTick) { lastTick = tick; sfx(sound, 420 + tick * 30, 0.03, 'sine', 0.02); emit({ phase: 'scanning', geo: pending.geo, progress: p }) }
      if (p < 1) raf = requestAnimationFrame(step)
      else { sfx(sound, 1046, 0.18, 'triangle', 0.05); emit({ phase: 'done', geo: pending.geo, progress: 1 }); onDone(pending) }
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [phase, pending]) // eslint-disable-line

  // live detection on the same 3:4 crop the capture will use; AI mask is painted over the video
  useEffect(() => {
    if (phase !== 'camera') return
    let alive = true, timer
    const loop = async () => {
      if (!alive) return
      const v = videoRef.current
      if (v && v.videoWidth) {
        const c = cropVideo(v, 168)
        let mask = null
        if (aiStatus === 'ready') mask = await segmentFoot(c, [[0.5, 0.55]])
        const px = c.getContext('2d').getImageData(0, 0, c.width, c.height)
        const a = analyzePixels({ data: px.data, w: c.width, h: c.height }, { mask })
        const good = a.ok && a.confidence > 0.55
        setLiveGeo(good ? a.geo : null)
        emit({ phase: 'camera', geo: good ? a.geo : null })
        const mc = maskRef.current
        if (mc) {
          mc.width = c.width; mc.height = c.height
          const g = mc.getContext('2d'); g.clearRect(0, 0, c.width, c.height)
          if (mask && good && a.mask) {
            const fm = a.mask
            const img = g.createImageData(c.width, c.height)
            for (let i = 0; i < fm.length; i++) if (fm[i]) { img.data[i * 4] = 61; img.data[i * 4 + 1] = 255; img.data[i * 4 + 2] = 139; img.data[i * 4 + 3] = 95 }
            g.putImageData(img, 0, 0)
          }
        }
      }
      if (alive) timer = setTimeout(loop, aiStatus === 'ready' ? 60 : 300)
    }
    loop()
    return () => { alive = false; clearTimeout(timer) }
  }, [phase])

  const openCamera = async () => {
    setCamErr('')
    if (stream) {
      setPhase('camera'); emit({ phase: 'camera', geo: null })
      requestAnimationFrame(() => { if (videoRef.current) { videoRef.current.srcObject = stream; videoRef.current.play().catch(() => {}) } })
      return
    }
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('unsupported')
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false })
      streamRef.current = s
      setPhase('camera'); emit({ phase: 'camera', geo: null })
      requestAnimationFrame(() => { if (videoRef.current) { videoRef.current.srcObject = s; videoRef.current.play().catch(() => {}) } })
    } catch (e) {
      setCamErr(e?.name === 'NotAllowedError' || e?.name === 'SecurityError'
        ? 'Camera access is blocked here (this preview frame does not allow cameras, or permission was denied). Upload a photo or try the demo foot instead.'
        : 'No camera available on this device or browser. Upload a photo or try the demo foot instead.')
    }
  }
  const capture = () => {
    const v = videoRef.current
    if (!v?.videoWidth) return
    const c = cropVideo(v)
    stopCam(); sfx(sound, 880, 0.08)
    setPhase('working'); buildResultAI(c, 'camera').then(r => toConfirm(r, 'camera'))
  }
  const onFile = async f => {
    if (!f) return
    if (!f.type.startsWith('image/')) { setErr('Please choose an image file.'); setPhase('error'); return }
    try { const c = await loadImage(f); setRaw(c); setPhase('align') } catch (e) { setErr(e.message); setPhase('error') }
  }
  const demo = () => {
    const seed = hashStr(uid())
    const { canvas } = synthFoot(seed, Math.random())
    startScan(buildResult(canvas, 'demo'))
  }
  const retake = () => { setPending(null); if (from === 'camera') openCamera(); else if (from === 'align' && raw) setPhase('align'); else setPhase('pick') }

  const msg = LOADING[Math.min(LOADING.length - 1, Math.floor(progress * LOADING.length))]

  return (
    <div className="panel p-4 sm:p-5 anim-fade">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="font-display text-lg font-bold" style={{ color: accent }}>{label}</h3>
        {phase === 'scanning' && <span className="chip bg-neon/10 text-neon">{Math.round(progress * 100)}%</span>}
      </div>

      {phase === 'pick' && (
        <div>
          <div className="grid gap-4 md:grid-cols-[minmax(0,200px)_minmax(0,1fr)]">
            <div
              onDragOver={e => { e.preventDefault(); setDrag(true) }}
              onDragLeave={() => setDrag(false)}
              onDrop={e => { e.preventDefault(); setDrag(false); onFile(e.dataTransfer.files?.[0]) }}
              className={`relative mx-auto aspect-[3/4] w-full max-w-[220px] rounded-md border-2 border-dashed ${drag ? 'border-neon bg-neon/5' : 'border-white/10'} bg-grid`}
            >
              <GuideSVG />
              <p className="absolute inset-x-0 top-1/2 -translate-y-1/2 px-3 text-center font-display text-sm text-white/80">Drop a photo<br />or pick below</p>
            </div>
            <div>
              <h4 className="mb-2 font-display text-white">How to position your foot</h4>
              <PositionTips compact />
            </div>
          </div>
          {liveOnly ? (
            <div className="mt-4">
              <button className="btn-neon w-full text-lg" onClick={openCamera}>Start live camera</button>
              <p className="mt-2 text-xs text-volt">Ranked is live camera only: no uploads or saved photos, so every match is a fresh scan.</p>
            </div>
          ) : (
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <button className="btn-neon" onClick={() => fileRef.current?.click()}>Upload photo</button>
            <button className="btn-ghost" onClick={() => shotRef.current?.click()}>Take photo</button>
            <button className="btn-ghost" onClick={openCamera}>Live camera</button>
            <button className="btn-ghost" onClick={demo}>Demo foot</button>
          </div>
          )}
          {!liveOnly && lastResult?.ok && <button className="btn-ghost mt-2 w-full" onClick={() => startScan({ ...lastResult, id: uid(), at: Date.now() })}>Reuse my last scan from this session</button>}
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={e => { onFile(e.target.files?.[0]); e.target.value = '' }} />
          <input ref={shotRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={e => { onFile(e.target.files?.[0]); e.target.value = '' }} />
          <p className="mt-2 text-xs text-white/50">AI foot detection: {ai === 'ready' ? <span className="text-neon">ready, runs on this device</span> : ai === 'loading' ? 'loading model…' : ai === 'failed' ? <span className="text-volt">unavailable here, using the basic detector</span> : 'starting…'}</p>
          {camErr && <p className="mt-3 rounded-md border border-volt/30 bg-volt/5 p-3 text-sm text-volt">{liveOnly ? 'Ranked needs your live camera. Allow camera access for this site in your browser settings, then try again.' : camErr}</p>}
          <p className="mt-3 text-xs text-white/45">Processed on this device only. Photos are never uploaded or saved, and disappear when you leave or refresh.</p>
        </div>
      )}

      {phase === 'align' && raw && <Aligner source={raw} onCancel={() => setPhase('pick')} onDone={c => { setPhase('working'); buildResultAI(c, 'upload').then(r => toConfirm(r, 'align')) }} />}

      {phase === 'camera' && (
        <div>
          <div className="relative mx-auto aspect-[3/4] w-full max-w-[380px] overflow-hidden rounded-md bg-black">
            <video ref={videoRef} playsInline muted className="absolute inset-0 h-full w-full object-cover" />
            <canvas ref={maskRef} className="pointer-events-none absolute inset-0 h-full w-full" style={{ imageRendering: 'auto' }} />
            <GuideSVG geo={liveGeo} locked={!!liveGeo} />
            <div className="absolute left-3 top-8 chip bg-black/70 text-neon"><span className="h-2 w-2 rounded-full bg-hot anim-flicker" /> LIVE · {liveGeo ? 'foot locked, hold still' : 'line your foot up with the outline'}</div>
          </div>
          <p className="mx-auto mt-2 max-w-[380px] text-center text-xs text-white/55">Phone flat and straight above. Toes on the top line, heel on the bottom line.</p>
          <div className="mx-auto mt-3 grid max-w-[380px] grid-cols-2 gap-2">
            <button className="btn-neon" onClick={capture}>Capture</button>
            <button className="btn-ghost" onClick={() => { stopCam(); setPhase('pick') }}>Cancel</button>
          </div>
        </div>
      )}

      {phase === 'working' && (
        <div className="grid min-h-[260px] place-items-center text-center">
          <div><div className="relative mx-auto h-16 w-16 rounded-full border-2 border-neon ring-pulse" /><p className="mt-4 font-display text-neon">Finding your foot…</p><p className="text-xs text-white/50">{ai === 'ready' ? 'AI segmentation on this device' : 'Basic detector'}</p></div>
        </div>
      )}

      {phase === 'confirm' && pending && (
        <div>
          <p className="mb-2 text-center font-display text-lg text-white">Is the green outline around your foot?</p>
          <div className="relative mx-auto w-full max-w-[360px]">
            <FootOverlay source={pending.img} geo={{ ...pending.geo, landmarks: [], tips: pending.geo.tips }} mode="static" progress={0.6} maxH={480} />
          </div>
          {pending.confidence < 0.6 && <p className="mx-auto mt-2 max-w-[360px] text-center text-sm text-volt">Detection looks shaky. A plainer floor and the foot centred in the outline usually fixes it.</p>}
          <div className="mx-auto mt-3 grid max-w-[360px] grid-cols-2 gap-2">
            <button className="btn-neon" onClick={() => startScan(pending)}>Yes, scan it</button>
            <button className="btn-ghost" onClick={retake}>No, retake</button>
          </div>
        </div>
      )}

      {phase === 'scanning' && pending && (
        <div>
          <FootOverlay source={pending.img} geo={pending.geo} mode="scan" progress={progress} maxH={compact ? 380 : 460} />
          <div className="mt-3">
            <div className="h-2 overflow-hidden rounded-full bg-coal-600"><div className="h-full bg-neon shadow-glow" style={{ width: `${progress * 100}%` }} /></div>
            <p className="mt-2 font-display text-sm text-neon-soft">{msg}</p>
            {pending.simulated && <p className="mt-1 text-xs text-volt">Simulated foot: procedurally drawn, then measured by the real analyzer.</p>}
          </div>
        </div>
      )}

      {phase === 'error' && (
        <div className="rounded-md border border-hot/30 bg-hot/5 p-4">
          <p className="text-hot">{err}</p>
          <div className="mt-3"><PositionTips compact /></div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn-ghost" onClick={retake}>Try again</button>
            {!liveOnly && <button className="btn-ghost" onClick={demo}>Use demo foot</button>}
          </div>
        </div>
      )}
    </div>
  )
}

export function FootGlyph({ className = '' }) {
  return (
    <svg viewBox="0 0 64 64" className={className} fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
      <path d="M22 60c-7 0-9-6-8-13 1-6 3-10 3-16 0-5 1-9 5-11 5-2 13-1 17 2 3 3 3 8 2 13-1 7-4 12-6 17-2 5-6 8-13 8z" />
      <ellipse cx="20" cy="12" rx="5" ry="6" /><circle cx="30" cy="8" r="3.4" /><circle cx="37" cy="10" r="3" /><circle cx="43" cy="14" r="2.6" /><circle cx="47" cy="19" r="2.2" />
    </svg>
  )
}
