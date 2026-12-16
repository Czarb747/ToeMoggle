// Online ranked via Supabase. Only handles, scores and a simplified foot outline go online.
import { createClient } from '@supabase/supabase-js'

const URL = 'https://ngyclnpbajklsxkbkafu.supabase.co'
const KEY = 'sb_publishable_X0NVf8eam94BfayTCHpMlg_BVIkyLxN'

let sb = null
export function client() {
  if (!sb) sb = createClient(URL, KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'tm_sb_auth' } })
  return sb
}

const must = ({ data, error }) => { if (error) throw new Error(error.message || String(error)); return data }

export async function signIn(handle) {
  const c = client()
  const { data: { session } } = await c.auth.getSession()
  if (!session) {
    const { error } = await c.auth.signInAnonymously()
    if (error) throw new Error(/anonymous/i.test(error.message) ? 'Anonymous sign-ins are turned off in Supabase.' : error.message)
  }
  return must(await c.rpc('ensure_profile', { p_handle: handle || '' }))
}
export async function me() {
  const { data: { session } } = await client().auth.getSession()
  return session?.user?.id || null
}
export const findMatch = async () => must(await client().rpc('find_match'))
export const leaveQueue = async () => { try { await client().rpc('leave_queue') } catch { /* ignore */ } }
export const getMatch = async id => must(await client().from('matches').select('*').eq('id', id).single())
export const getProfiles = async ids => must(await client().from('profiles').select('id,handle,elo,wins,losses,draws').in('id', ids))
export const getProfile = async id => (await getProfiles([id]))[0]
export const submitScan = async (id, scores, shape, geo) => must(await client().rpc('submit_scan', { p_match: id, p_scores: scores, p_shape: shape, p_geo: geo }))
export const claimTimeout = async id => must(await client().rpc('claim_timeout', { p_match: id }))
export const leaderboard = async () => must(await client().from('profiles').select('id,handle,elo,wins,losses,draws').order('elo', { ascending: false }).limit(100))
export const report = async (reported, reason, details, matchId) => must(await client().from('reports').insert({ reported, reason, details, match_id: matchId || null }))
export const block = async blocked => must(await client().from('blocks').upsert({ blocked }, { onConflict: 'blocker,blocked' }))
export const unblock = async blocked => must(await client().from('blocks').delete().eq('blocked', blocked))
export const myBlocks = async () => must(await client().from('blocks').select('blocked'))

// shrink the outline before sending: every other point, 3 decimals
export function packGeo(geo) {
  const r = p => [Math.round(p[0] * 1000) / 1000, Math.round(p[1] * 1000) / 1000]
  return {
    left: geo.left.filter((_, i) => i % 2 === 0).map(r), right: geo.right.filter((_, i) => i % 2 === 0).map(r),
    tips: (geo.tips || []).slice(0, 5).map(r), center: r(geo.center), landmarks: [],
  }
}
