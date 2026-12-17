import React, { useEffect, useRef, useState } from 'react'
import Scanner from './components/Scanner.jsx'
import Arena from './components/Arena.jsx'
import { Modal } from './components/ui.jsx'
import { EmoteBar, Bubbles, useBubbles } from './components/LivePanel.jsx'
import { joinChannel, liveSender } from './lib/live.js'
import { packGeo } from './lib/online.js'
import { DEFAULT_RUBRIC, scoreMetrics } from './lib/rubric.js'
import { watch, loadModerator } from './lib/moderation.js'

const ME = '#3dff8b', THEM = '#ff4d6d'
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }]
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const newCode = () => Array.from({ length: 6 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join('')

export default function FriendMatch({ app, onExit }) {
  const [step, setStep] = useState('consent') // consent | choose | connecting | call | scan | fight
  const [code, setCode] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [host, setHost] = useState(false)
  const [err, setErr] = useState('')
  const [remoteOk, setRemoteOk] = useState(false)
  const [ended, setEnded] = useState(null)
  const [friendName, setFriendName] = useState('Friend')
  const [mine, setMine] = useState(null)
  const [theirs, setTheirs] = useState(null)
  const [round, setRound] = useState(0)
  const [theirBubbles, pushTheir] = useBubbles()
  const [myBubbles, pushMine] = useBubbles()
  const [report, setReport] = useState(false)
  const [facing, setFacing] = useState('user')
  const [flipping, setFlipping] = useState(false)

  const localRef = useRef(null), remoteRef = useRef(null)
  const streamRef = useRef(null), pcRef = useRef(null), chRef = useRef(null)
  const iceQ = useRef([]), stops = useRef([]), hostRef = useRef(false), okRef = useRef(false)
  const sidRef = useRef(Math.random().toString(36).slice(2, 10)), peerSid = useRef(''), gotOffer = useRef(false), offerAt = useRef(0)
  useEffect(() => { loadModerator().catch(() => {}) }, [])
  const sendLive = useRef(liveSender(chRef)).current
  const myName = app.profile.handle || 'You'

  const cleanup = () => {
    stops.current.forEach(f => f()); stops.current = []
    try { pcRef.current?.close() } catch { /* ignore */ }
    pcRef.current = null
    streamRef.current?.getTracks().forEach(t => t.stop()); streamRef.current = null
    chRef.current?.close(); chRef.current = null
  }
  useEffect(() => () => { chRef.current?.send('bye', {}); cleanup() }, []) // eslint-disable-line

  const endCall = (reason, tell = true) => {
    if (tell) chRef.current?.send('end', { reason })
    cleanup(); okRef.current = false; setEnded(reason); setStep('choose'); setRemoteOk(false); setMine(null); setTheirs(null)
  }

  const getCam = f => navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: f }, width: { ideal: 960 } }, audio: false })
  // switch front/back camera mid-call: swap the track the friend receives, keep the call up
  const flipCamera = async () => {
    if (flipping) return
    const next = facing === 'user' ? 'environment' : 'user'
    setFlipping(true)
    const old = streamRef.current
    old?.getVideoTracks().forEach(t => t.stop()) // iPhones only allow one camera at a time
    let ns, used = next
    try { ns = await getCam(next) } catch { used = facing; try { ns = await getCam(facing) } catch { setErr('Could not switch cameras.'); setFlipping(false); return } }
    const nt = ns.getVideoTracks()[0]
    const sender = pcRef.current?.getSenders().find(x => x.track?.kind === 'video' || x.track === null)
    if (sender) await sender.replaceTrack(nt).catch(() => {})
    streamRef.current = ns
    const v = localRef.current
    if (v) { v.srcObject = ns; v.play().catch(() => {}) }
    setFacing(used); setFlipping(false)
  }

  const startCamera = async () => {
    const s = await getCam(facing)
    streamRef.current = s
    if (localRef.current) { localRef.current.srcObject = s; localRef.current.play().catch(() => {}) }
    // check my own outgoing video too: stop sending if it flags
    stops.current.push(watch(() => localRef.current, { every: 2500, onFlag: () => { streamRef.current?.getVideoTracks().forEach(t => (t.enabled = false)); endCall('moderation-self') } }))
    return s
  }

  const makePC = () => {
    try { pcRef.current?.close() } catch { /* ignore */ }
    const pc = new RTCPeerConnection({ iceServers: ICE })
    streamRef.current.getTracks().forEach(t => pc.addTrack(t, streamRef.current))
    pc.onicecandidate = e => e.candidate && chRef.current?.send('ice', { c: e.candidate.toJSON() })
    pc.ontrack = e => {
      const v = remoteRef.current
      if (v && v.srcObject !== e.streams[0]) {
        v.srcObject = e.streams[0]; v.play().catch(() => {})
        setRemoteOk(false)
        stops.current.push(watch(() => remoteRef.current, { every: 1500, onCheck: f => { if (f) { okRef.current = false; setRemoteOk(false) } else if (remoteRef.current?.videoWidth) { okRef.current = true; setRemoteOk(true) } }, onFlag: () => { okRef.current = false; setRemoteOk(false); endCall('moderation') } }))
      }
      setStep(s => (s === 'connecting' ? 'call' : s))
    }
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') setErr('Could not connect directly. Some networks (like school or work Wi-Fi) block video calls. Try mobile data.') }
    pcRef.current = pc
    return pc
  }

  const onMsg = async (ev, pl) => {
    try {
      if (ev === 'hello' && hostRef.current) {
        setFriendName(String(pl.name || 'Friend').slice(0, 18))
        const cur = pcRef.current, st = cur?.connectionState
        if (cur && peerSid.current === pl.sid && st !== 'failed' && st !== 'closed') {
          // same friend asking again: resend our offer if they never answered
          if (!cur.remoteDescription && cur.localDescription && Date.now() - offerAt.current > 3000) { offerAt.current = Date.now(); chRef.current.send('offer', { sdp: cur.localDescription.toJSON() }) }
          return
        }
        peerSid.current = pl.sid || ''
        iceQ.current = []
        chRef.current.send('hello', { name: app.profile.handle || 'Friend', sid: sidRef.current })
        const pc = makePC()
        offerAt.current = Date.now()
        const offer = await pc.createOffer(); await pc.setLocalDescription(offer)
        chRef.current.send('offer', { sdp: pc.localDescription.toJSON() })
      }
      if (ev === 'hello' && !hostRef.current) setFriendName(String(pl.name || 'Friend').slice(0, 18))
      if (ev === 'offer' && !hostRef.current) {
        if (pcRef.current?.remoteDescription?.sdp === pl.sdp?.sdp) return
        gotOffer.current = true
        const pc = makePC()
        await pc.setRemoteDescription(pl.sdp)
        for (const c of iceQ.current.splice(0)) await pc.addIceCandidate(c).catch(() => {})
        const ans = await pc.createAnswer(); await pc.setLocalDescription(ans)
        chRef.current.send('answer', { sdp: pc.localDescription.toJSON() })
      }
      if (ev === 'answer' && hostRef.current && pcRef.current) {
        await pcRef.current.setRemoteDescription(pl.sdp)
        for (const c of iceQ.current.splice(0)) await pcRef.current.addIceCandidate(c).catch(() => {})
      }
      if (ev === 'ice') {
        const pc = pcRef.current
        if (pc && pc.remoteDescription) await pc.addIceCandidate(pl.c).catch(() => {})
        else iceQ.current.push(pl.c)
      }
      if (ev === '_error') setErr('Could not reach the match server. Check your connection and try again.')
      if (ev === 'emote') pushTheir(String(pl.text || ''))
      if (ev === 'result') {
        const snap = document.createElement('canvas')
        const v = remoteRef.current
        const okSnap = v?.videoWidth && okRef.current
        if (okSnap) { snap.width = 450; snap.height = 600; const s = Math.max(450 / v.videoWidth, 600 / v.videoHeight); snap.getContext('2d').drawImage(v, (450 - v.videoWidth * s) / 2, (600 - v.videoHeight * s) / 2, v.videoWidth * s, v.videoHeight * s) }
        setTheirs({ scores: pl.scores, overall: +pl.overall, shape: String(pl.shape || ''), geo: pl.geo, img: okSnap ? snap : null })
      }
      if (ev === 'rematch') { setMine(null); setTheirs(null); setRound(r => r + 1); setStep('call') }
      if (ev === 'end') endCall(pl.reason === 'moderation' || pl.reason === 'moderation-self' ? 'moderation-other' : 'left', false)
      if (ev === 'bye') endCall('left', false)
    } catch (e) { setErr(e.message) }
  }
  const onMsgRef = useRef(onMsg); onMsgRef.current = onMsg

  const begin = async (asHost, c) => {
    setErr(''); setEnded(null)
    try {
      loadModerator().catch(() => {})
      hostRef.current = asHost
      await startCamera()
      const ch = joinChannel('f-' + c, (ev, pl) => onMsgRef.current(ev, pl))
      chRef.current = ch
      setHost(asHost); setCode(c); setStep('connecting')
      if (!asHost) {
        gotOffer.current = false
        const hi = () => ch.send('hello', { name: app.profile.handle || 'Friend', sid: sidRef.current })
        hi()
        let tries = 0
        const iv = setInterval(() => {
          if (gotOffer.current || chRef.current !== ch) { clearInterval(iv); return }
          tries++; hi()
          if (tries === 12) setErr('Still looking for that match. Check the code, and make sure your friend is on the code screen.')
        }, 2500)
        stops.current.push(() => clearInterval(iv))
      }
    } catch (e) {
      cleanup()
      setErr(e?.name === 'NotAllowedError' ? 'Camera access was blocked. Allow the camera for this site and try again.' : e.message || 'Could not start the camera.')
    }
  }
  useEffect(() => { if (step === 'connecting' || step === 'call') { const v = localRef.current; if (v && streamRef.current && v.srcObject !== streamRef.current) { v.srcObject = streamRef.current; v.play().catch(() => {}) } } }, [step])

  const onScan = r => {
    const sc = scoreMetrics(r.metrics, DEFAULT_RUBRIC)
    setMine({ result: r, scored: sc })
    chRef.current?.send('result', { scores: sc.scores, overall: sc.overall, shape: r.metrics.shape, geo: packGeo(r.geo) })
  }
  useEffect(() => { if (mine && theirs && step !== 'fight') setStep('fight') }, [mine, theirs]) // eslint-disable-line
  useEffect(() => { if (step === 'fight') setTimeout(() => document.getElementById('friend-fight')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100) }, [step])
  const emote = text => { chRef.current?.send('emote', { text }); pushMine(text) }

  const inCall = step === 'connecting' || step === 'call' || step === 'scan' || step === 'fight'

  return (
    <div className="space-y-4">
      {err && <p className="rounded-md border border-hot/30 bg-hot/5 p-3 text-sm text-hot">{err}</p>}
      {ended && <p className="rounded-md border border-volt/30 bg-volt/5 p-3 text-sm text-volt">{{
        moderation: 'Call ended: the safety check flagged your friend’s video as possible nudity. Their video was blurred and not shown.',
        'moderation-self': 'Call ended: the safety check flagged your own camera as possible nudity, so it stopped sending. Feet only.',
        'moderation-other': 'Call ended by the safety check.',
        left: 'Your friend left the match.',
        you: 'You ended the call.',
      }[ended] || 'Call ended.'}</p>}

      {step === 'consent' && <FriendConsent onOk={() => setStep('choose')} onExit={onExit} />}

      {step === 'choose' && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="panel p-5">
            <h3 className="font-display text-2xl font-bold text-white">Create a match</h3>
            <p className="mt-1 text-sm text-white/60">Get a code and send it to your friend.</p>
            <button className="btn-neon mt-4 w-full" onClick={() => begin(true, newCode())}>Create invite code</button>
          </div>
          <form className="panel p-5" onSubmit={e => { e.preventDefault(); const c = joinCode.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length === 6) begin(false, c) }}>
            <h3 className="font-display text-2xl font-bold text-white">Join a friend</h3>
            <p className="mt-1 text-sm text-white/60">Type the 6-character code they sent you.</p>
            <input id="join-code" className="input mt-4 text-center font-display text-2xl uppercase tracking-[.3em]" maxLength={6} value={joinCode} onChange={e => setJoinCode(e.target.value.toUpperCase())} placeholder="ABC123" autoComplete="off" aria-label="Invite code" />
            <button className="btn-neon mt-2 w-full" disabled={joinCode.replace(/[^A-Z0-9]/gi, '').length !== 6}>Join</button>
          </form>
        </div>
      )}

      {inCall && (
        <div>
          {step === 'connecting' && (
            <div className="panel mb-4 p-5 text-center">
              {host ? <>
                <p className="text-white/70">Send this code to your friend:</p>
                <div className="my-2 font-display text-5xl font-bold tracking-[.25em] text-neon text-glow">{code}</div>
                <button className="btn-ghost !min-h-[40px]" onClick={() => navigator.clipboard?.writeText(code).catch(() => {})}>Copy code</button>
              </> : <p className="font-display text-neon">Connecting to {code}…</p>}
              <p className="mt-2 text-xs text-white/50">Waiting for them to join. Keep this screen open.</p>
            </div>
          )}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="panel relative p-3">
              <div className="mb-2 font-display font-bold text-neon">{app.profile.handle ? myName + ' (you)' : 'You'}</div>
              {step === 'scan' && !mine
                ? <Scanner key={'fs' + round} liveOnly compact stream={streamRef.current} label="Scan your foot" sound={app.prefs.sound} onDone={onScan} onLive={sendLive} />
                : <div className="relative overflow-hidden rounded-md bg-black"><video ref={el => { localRef.current = el; if (el && streamRef.current && el.srcObject !== streamRef.current) { el.srcObject = streamRef.current; el.play().catch(() => {}) } }} playsInline muted autoPlay className={`aspect-[3/4] w-full object-cover ${facing === 'user' ? '-scale-x-100' : ''}`} />
                  <button type="button" onClick={flipCamera} disabled={flipping} className="btn-ghost absolute bottom-2 right-2 !min-h-[40px] !px-3 text-sm" aria-label="Switch camera">{flipping ? 'Switching…' : facing === 'user' ? 'Back camera' : 'Front camera'}</button></div>}
              {step === 'scan' && mine && <p className="mt-2 text-center font-display text-neon">Locked in. Waiting for {friendName}…</p>}
              <Bubbles items={myBubbles} />
            </div>
            <div className="panel relative p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="font-display font-bold" style={{ color: THEM }}>{friendName}</span>
                <span className={`chip ${remoteOk ? 'bg-neon/10 text-neon' : 'bg-white/5 text-white/60'}`}>{remoteOk ? 'Safety check passed' : 'Safety check…'}</span>
              </div>
              <div className="relative overflow-hidden rounded-md bg-black">
                <video ref={remoteRef} playsInline muted autoPlay className={`aspect-[3/4] w-full object-cover transition ${remoteOk ? '' : 'blur-2xl'}`} />
                {!remoteOk && <p className="absolute inset-x-0 top-1/2 -translate-y-1/2 px-4 text-center font-display text-sm text-white/70">{step === 'connecting' ? 'Waiting for your friend…' : 'Video stays blurred until the on-device safety check passes'}</p>}
              </div>
              <Bubbles items={theirBubbles} />
            </div>
          </div>
          <div className="mt-3"><EmoteBar onSend={emote} disabled={step === 'connecting'} /></div>
          <div className="mt-3 flex flex-wrap gap-2">
            {step === 'call' && <button className="btn-neon" onClick={() => { setMine(null); setStep('scan') }}>Start battle scan</button>}
            <button className="btn-ghost" onClick={() => setReport(true)} disabled={step === 'connecting'}>Report</button>
            <button className="btn-danger" onClick={() => endCall('you')}>End call</button>
          </div>
          <p className="mt-2 text-xs text-white/45">Video goes straight between your two phones (no server records it). No audio. An on-device check blurs and ends the call if it spots nudity.</p>
        </div>
      )}

      {step === 'fight' && mine && theirs && (
        <div id="friend-fight">
        <Arena key={'ff' + round} rubric={DEFAULT_RUBRIC} sound={app.prefs.sound}
          left={{ name: myName, color: ME, result: mine.result, scored: mine.scored }}
          right={{ name: friendName, color: THEM, result: { img: theirs.img, geo: theirs.geo, metrics: { shape: theirs.shape } }, scored: { scores: theirs.scores, overall: theirs.overall } }}
          onFinish={(w, L, R) => app.addHistory({ mode: 'Battle · Friend video', opponent: friendName, you: L.overall, them: R.overall, result: w === 'left' ? 'Win' : w === 'right' ? 'Loss' : 'Draw' })}>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button className="btn-neon" onClick={() => { chRef.current?.send('rematch', {}); setMine(null); setTheirs(null); setRound(r => r + 1); setStep('call') }}>Rematch</button>
            <button className="btn-danger" onClick={() => endCall('you')}>End call</button>
          </div>
        </Arena>
        </div>
      )}

      <Modal open={report} onClose={() => setReport(false)} title={`Report ${friendName}`}>
        <p className="text-white/70">Reporting ends the call right away. Friend matches aren’t recorded anywhere, so if someone broke the rules, don’t share codes with them again.</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button className="btn-ghost" onClick={() => setReport(false)}>Cancel</button>
          <button className="btn-danger" onClick={() => { app.addReport({ id: 'friend-' + code, name: friendName, reason: 'Friend video match', details: '' }); setReport(false); endCall('you') }}>Report and end call</button>
        </div>
      </Modal>
    </div>
  )
}

function FriendConsent({ onOk, onExit }) {
  const [a, setA] = useState(false), [b, setB] = useState(false), [c, setC] = useState(false)
  return (
    <form className="panel mx-auto max-w-xl space-y-4 p-6" onSubmit={e => { e.preventDefault(); if (a && b && c) onOk() }}>
      <h3 className="font-display text-2xl font-bold text-white">Friend video match</h3>
      <p className="text-white/65">Live video with one friend you invite by code. For people you know, not strangers.</p>
      <label className="flex items-start gap-3"><input type="checkbox" checked={a} onChange={e => setA(e.target.checked)} /><span className="text-sm text-white/80">I’m 18 or older, and so is the friend I’m inviting.</span></label>
      <label className="flex items-start gap-3"><input type="checkbox" checked={b} onChange={e => setB(e.target.checked)} /><span className="text-sm text-white/80">My camera will show my feet only. Nothing sexual, no other body parts.</span></label>
      <label className="flex items-start gap-3"><input type="checkbox" checked={c} onChange={e => setC(e.target.checked)} /><span className="text-sm text-white/80">I understand an on-device safety check watches both videos and ends the call if it spots nudity.</span></label>
      <div className="grid grid-cols-2 gap-2"><button type="button" className="btn-ghost" onClick={onExit}>Back</button><button className="btn-neon" disabled={!(a && b && c)}>Continue</button></div>
    </form>
  )
}
