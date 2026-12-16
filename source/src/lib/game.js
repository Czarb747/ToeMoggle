import { rng } from './synth.js'

export const TIERS = [
  { name: 'Bronze', min: 0, color: '#c98a55' },
  { name: 'Silver', min: 900, color: '#c7d0d6' },
  { name: 'Gold', min: 1100, color: '#ffd24a' },
  { name: 'Platinum', min: 1300, color: '#5ff0e0' },
  { name: 'Diamond', min: 1500, color: '#7fb4ff' },
  { name: 'Apex', min: 1700, color: '#ff5fa2' },
  { name: 'Legendary', min: 1900, color: '#3dff8b' },
]
export const START_ELO = 1000

export function tierOf(elo) {
  let i = 0
  for (let k = 0; k < TIERS.length; k++) if (elo >= TIERS[k].min) i = k
  const t = TIERS[i], next = TIERS[i + 1]
  const pct = next ? (elo - t.min) / (next.min - t.min) : 1
  return { ...t, index: i, next, pct: Math.max(0, Math.min(1, pct)) }
}

export function eloUpdate(ra, rb, scoreA, K = 32) {
  const ea = 1 / (1 + 10 ** ((rb - ra) / 400))
  return Math.round(K * (scoreA - ea))
}

const A = ['Arch', 'Heel', 'Toe', 'Sole', 'Pinky', 'Ankle', 'Metatarsal', 'Stride', 'Tiptoe', 'Bunion', 'Instep', 'Barefoot', 'Callus', 'Lace']
const B = ['Angel', 'Titan', 'Harmony', 'Survivor', 'Promise', 'Bandit', 'Mike', 'Legend', 'Wizard', 'Rocket', 'Monarch', 'Ghost', 'Sniper', 'Goblin', 'Baron', 'Viper']

export function makePlayer(seed, eloCenter) {
  const r = rng(seed)
  const name = A[Math.floor(r() * A.length)] + B[Math.floor(r() * B.length)] + (r() > 0.5 ? Math.floor(r() * 99) : '')
  const elo = Math.round(eloCenter != null ? eloCenter + (r() - 0.5) * 160 : 650 + r() * 1550)
  const games = 10 + Math.floor(r() * 300)
  const wr = 0.35 + (elo - 650) / 1550 * 0.4 + (r() - 0.5) * 0.08
  const wins = Math.round(games * wr)
  return { id: 'sim-' + seed, name, elo, wins, losses: games - wins, seed, simulated: true }
}

export function leaderboardPlayers(n = 40) {
  return Array.from({ length: n }, (_, i) => makePlayer(7000 + i * 13))
}

// quality of an AI foot rises with its rating
export const eloToQuality = elo => Math.max(0.05, Math.min(1, (elo - 600) / 1500))

export const AI_LEVELS = [
  { id: 'rookie', name: 'Rookie bot', quality: 0.15, blurb: 'Fresh out of the sock drawer.' },
  { id: 'pro', name: 'Pro bot', quality: 0.55, blurb: 'Pedicure every other week.' },
  { id: 'legend', name: 'Legend bot', quality: 0.95, blurb: 'Carved from marble. Probably.' },
]
