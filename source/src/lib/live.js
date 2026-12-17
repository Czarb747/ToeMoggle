// Realtime broadcast channels (Supabase) for live meshes, emotes and friend-call signalling.
import { client, packGeo } from './online.js'

export function joinChannel(name, onMsg) {
  const handlers = ['live', 'emote', 'hello', 'offer', 'answer', 'ice', 'result', 'rematch', 'end', 'scan', 'bye']
  let ch = null, ready = false, closed = false
  const queue = []
  // Supabase hands back an existing channel with the same name, even a closed one, which never
  // reconnects. Remove any old copy first so rejoining a code works without a page refresh.
  const old = client().getChannels().filter(c => c.topic === 'realtime:' + name)
  Promise.all(old.map(c => client().removeChannel(c).catch(() => {}))).then(() => {
    if (closed) return
    ch = client().channel(name, { config: { broadcast: { self: false, ack: false } } })
    handlers.forEach(ev => ch.on('broadcast', { event: ev }, ({ payload }) => onMsg(ev, payload)))
    ch.subscribe(status => {
      if (status === 'SUBSCRIBED') { ready = true; while (queue.length) ch.send(queue.shift()); onMsg('_ready', {}) }
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') onMsg('_error', { status })
    })
  })
  return {
    send(event, payload = {}) { const m = { type: 'broadcast', event, payload }; if (ready && ch) ch.send(m); else if (queue.length < 200) queue.push(m) },
    close() { closed = true; ready = false; if (ch) { try { client().removeChannel(ch) } catch { /* ignore */ } } },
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
