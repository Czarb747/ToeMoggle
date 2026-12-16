// Realtime broadcast channels (Supabase) for live meshes, emotes and friend-call signalling.
import { client, packGeo } from './online.js'

export function joinChannel(name, onMsg) {
  const ch = client().channel(name, { config: { broadcast: { self: false, ack: false } } })
  const handlers = ['live', 'emote', 'hello', 'offer', 'answer', 'ice', 'result', 'rematch', 'end', 'scan', 'bye']
  handlers.forEach(ev => ch.on('broadcast', { event: ev }, ({ payload }) => onMsg(ev, payload)))
  let ready = false
  const queue = []
  ch.subscribe(status => {
    if (status === 'SUBSCRIBED') { ready = true; while (queue.length) ch.send(queue.shift()); onMsg('_ready', {}) }
    if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') onMsg('_error', { status })
  })
  return {
    send(event, payload = {}) { const m = { type: 'broadcast', event, payload }; if (ready) ch.send(m); else queue.push(m) },
    close() { try { client().removeChannel(ch) } catch { /* ignore */ } },
  }
}

// throttle live mesh updates to ~5 per second
export function liveSender(chRef) {
  let last = 0, lastPhase = ''
  return st => {
    const now = performance.now()
    if (st.phase === lastPhase && now - last < 200) return
    last = now; lastPhase = st.phase
    chRef.current?.send('live', { phase: st.phase, progress: st.progress || 0, geo: st.geo ? packGeo(st.geo) : null })
  }
}

export const EMOTES = ['🔥', '😂', '👀', '💀', '👑', '🦶', 'GG', 'Arch nemesis', 'Toe-tally cooked', 'Heel no']
