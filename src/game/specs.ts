import type { BiomeId, BoosterKey, Difficulty, PlayMode, PlayerStats, ShipSkin, TrailColor, Upgrades } from '../types'

export interface ShipSpec {
  id: ShipSkin
  name: string
  role: string
  color: string
  armor: number
  speedMult: number
  fireInterval: number
  dashCooldown: number
  weapon: 'twin' | 'heavy' | 'needle' | 'spread'
  unlockLabel: string
  unlockCost: number
  isUnlocked: (stats: PlayerStats) => boolean
}

export const SHIP_SPECS: Record<ShipSkin, ShipSpec> = {
  interceptor: {
    id: 'interceptor',
    name: 'INTERCEPTOR',
    role: 'Balanced Twin-Laser',
    color: '#5ee7c4',
    armor: 3,
    speedMult: 1.0,
    fireInterval: 0.14,
    dashCooldown: 2.4,
    weapon: 'twin',
    unlockLabel: 'Default',
    unlockCost: 0,
    isUnlocked: () => true,
  },
  vanguard: {
    id: 'vanguard',
    name: 'VANGUARD',
    role: 'Heavy Armor & Knockback',
    color: '#ffb86b',
    armor: 4,
    speedMult: 0.88,
    fireInterval: 0.18,
    dashCooldown: 2.8,
    weapon: 'heavy',
    unlockLabel: 'Best 150+',
    unlockCost: 150,
    isUnlocked: (s) => s.bestScore >= 150,
  },
  phantom: {
    id: 'phantom',
    name: 'PHANTOM',
    role: 'High Speed & Fast Dash',
    color: '#c084fc',
    armor: 2,
    speedMult: 1.24,
    fireInterval: 0.11,
    dashCooldown: 1.45,
    weapon: 'needle',
    unlockLabel: 'Sector 4+',
    unlockCost: 250,
    isUnlocked: (s) => s.bestWave >= 4,
  },
  nova: {
    id: 'nova',
    name: 'NOVA',
    role: 'Built-In 3-Way Spread',
    color: '#fb7185',
    armor: 3,
    speedMult: 1.02,
    fireInterval: 0.16,
    dashCooldown: 2.3,
    weapon: 'spread',
    unlockLabel: '60+ Rocks',
    unlockCost: 350,
    isUnlocked: (s) => s.rocksDestroyed >= 60,
  },
  spectre: {
    id: 'spectre',
    name: 'SPECTRE',
    role: 'Precision Needle Sniper',
    color: '#22d3ee',
    armor: 2,
    speedMult: 1.28,
    fireInterval: 0.1,
    dashCooldown: 1.35,
    weapon: 'needle',
    unlockLabel: 'Sector 6+',
    unlockCost: 500,
    isUnlocked: (s) => s.bestWave >= 6,
  },
  titan: {
    id: 'titan',
    name: 'TITAN',
    role: 'Fortress Heavy Corvette',
    color: '#38bdf8',
    armor: 5,
    speedMult: 0.82,
    fireInterval: 0.19,
    dashCooldown: 2.9,
    weapon: 'heavy',
    unlockLabel: '150+ Rocks',
    unlockCost: 750,
    isUnlocked: (s) => s.rocksDestroyed >= 150,
  },
  valkyrie: {
    id: 'valkyrie',
    name: 'VALKYRIE',
    role: 'Rapid Assault Interceptor',
    color: '#f43f5e',
    armor: 3,
    speedMult: 1.18,
    fireInterval: 0.11,
    dashCooldown: 1.8,
    weapon: 'twin',
    unlockLabel: 'Sector 10+',
    unlockCost: 1000,
    isUnlocked: (s) => s.bestWave >= 10,
  },
  solaris: {
    id: 'solaris',
    name: 'SOLARIS',
    role: 'Apex Solar Starfighter',
    color: '#fde047',
    armor: 4,
    speedMult: 1.22,
    fireInterval: 0.12,
    dashCooldown: 1.6,
    weapon: 'spread',
    unlockLabel: 'Best 2,500+',
    unlockCost: 1500,
    isUnlocked: (s) => s.bestScore >= 2500,
  },
}

export const SHIP_LIST: ShipSpec[] = [
  SHIP_SPECS.interceptor,
  SHIP_SPECS.vanguard,
  SHIP_SPECS.phantom,
  SHIP_SPECS.nova,
  SHIP_SPECS.spectre,
  SHIP_SPECS.titan,
  SHIP_SPECS.valkyrie,
  SHIP_SPECS.solaris,
]

export const DIFFICULTY_SPECS: Record<
  Difficulty,
  { label: string; armorDelta: number; paceMult: number; scoreMult: number }
> = {
  cadet: { label: 'CADET', armorDelta: 1, paceMult: 0.82, scoreMult: 0.8 },
  ace: { label: 'ACE', armorDelta: 0, paceMult: 1.0, scoreMult: 1.0 },
  nightmare: { label: 'NIGHTMARE', armorDelta: -1, paceMult: 1.24, scoreMult: 1.5 },
}

export const PLAY_MODE_LABELS: Record<PlayMode, string> = {
  campaign: 'CAMPAIGN',
  endless: 'ENDLESS',
  boss_rush: 'BOSS RUSH',
}

export const ENV_LIST: BiomeId[] = ['void', 'solar', 'hive', 'crimson', 'glacial', 'nebula', 'cyber', 'abyss']

export const ENVIRONMENT_DEFS: Record<BiomeId, { id: BiomeId; label: string; color: string }> = {
  void: { id: 'void', label: 'AETHER VOID', color: '#5ee7c4' },
  solar: { id: 'solar', label: 'SOLAR FORGE', color: '#ffb86b' },
  hive: { id: 'hive', label: 'BIO-HIVE', color: '#4ade80' },
  crimson: { id: 'crimson', label: 'CRIMSON RIFT', color: '#ff5c7a' },
  glacial: { id: 'glacial', label: 'GLACIAL ABYSS', color: '#93c5fd' },
  nebula: { id: 'nebula', label: 'ION STORM', color: '#a78bfa' },
  cyber: { id: 'cyber', label: 'SYNTH GRID', color: '#22d3ee' },
  abyss: { id: 'abyss', label: 'DEEP ABYSS', color: '#fde047' },
}

export const BOSS_DEFS: {
  name: string
  color: string
  escort: 'darter' | 'wisp' | 'seeker'
  pattern: 'spread' | 'arc' | 'swarm' | 'mines' | 'burst' | 'ring' | 'beam' | 'lanes' | 'homing' | 'omega'
}[] = [
  { name: 'IRON WARDEN', color: '#ff5c7a', escort: 'darter', pattern: 'spread' },
  { name: 'SOLAR LEVIATHAN', color: '#fbbf24', escort: 'darter', pattern: 'arc' },
  { name: 'HIVE MATRIARCH', color: '#4ade80', escort: 'wisp', pattern: 'swarm' },
  { name: 'CRYO BASTION', color: '#38bdf8', escort: 'darter', pattern: 'mines' },
  { name: 'PHANTOM WEAVER', color: '#c084fc', escort: 'seeker', pattern: 'burst' },
  { name: 'MAGMA COLOSSUS', color: '#fb923c', escort: 'darter', pattern: 'ring' },
  { name: 'AEGIS CITADEL', color: '#60a5fa', escort: 'seeker', pattern: 'beam' },
  { name: 'VOID HYDRA', color: '#f472b6', escort: 'wisp', pattern: 'lanes' },
  { name: 'CHRONO VALKYRIE', color: '#5ee7c4', escort: 'darter', pattern: 'homing' },
  { name: 'OMEGA SINGULARITY', color: '#e879f9', escort: 'seeker', pattern: 'omega' },
]

export const TRAIL_COLORS: Record<TrailColor, { label: string; primary: string; secondary: string; cost: number }> = {
  teal: { label: 'PLASMA TEAL', primary: '#5ee7c4', secondary: '#38bdf8', cost: 0 },
  gold: { label: 'SOLAR GOLD', primary: '#ffb86b', secondary: '#fde047', cost: 0 },
  violet: { label: 'HYPER VIOLET', primary: '#c084fc', secondary: '#f0abfc', cost: 0 },
  crimson: { label: 'CRIMSON FLARE', primary: '#ff5c7a', secondary: '#fb7185', cost: 0 },
  emerald: { label: 'EMERALD ION', primary: '#4ade80', secondary: '#a7f3d0', cost: 120 },
  cobalt: { label: 'COBALT FROST', primary: '#60a5fa', secondary: '#bae6fd', cost: 160 },
  magenta: { label: 'MAGENTA NOVA', primary: '#f472b6', secondary: '#fbcfe8', cost: 220 },
  white: { label: 'PURE STARLIGHT', primary: '#ffffff', secondary: '#cbd5e1', cost: 300 },
}

export const UPGRADE_DEFS: {
  key: keyof Upgrades
  name: string
  desc: string
  max: number
  costs: number[]
}[] = [
  { key: 'armor', name: 'HULL PLATING', desc: '+1 Max Armor per level', max: 5, costs: [20, 45, 80, 140, 240] },
  { key: 'firepower', name: 'CANNON CORE', desc: '+7% Fire Rate per level', max: 5, costs: [15, 30, 55, 90, 160] },
  { key: 'thrusters', name: 'THRUSTERS', desc: '+7% Ship Speed per level', max: 5, costs: [15, 30, 55, 90, 160] },
  { key: 'dash', name: 'DASH CAPACITOR', desc: '-10% Dash Cooldown', max: 5, costs: [15, 30, 55, 90, 160] },
  { key: 'magnet', name: 'SHARD MAGNET', desc: '+45px Shard Pull Range', max: 5, costs: [20, 45, 90, 160, 270] },
  { key: 'luck', name: 'SALVAGE SCANNER', desc: '+12% Shard & Buff Drops', max: 5, costs: [25, 55, 110, 190, 320] },
  { key: 'shieldGen', name: 'AEGIS CORE', desc: 'Start Runs with Shield', max: 3, costs: [80, 180, 340] },
  { key: 'overdrive', name: 'HYPER OVERDRIVE', desc: '+1.5s Buff Duration', max: 5, costs: [20, 50, 100, 180, 300] },
]

export const BOOSTER_DEFS: {
  key: BoosterKey
  name: string
  desc: string
  cost: number
  color: string
}[] = [
  { key: 'headstart', name: 'HEADSTART SURGE', desc: 'Skip +2 Sectors · 6s Rapid+Spread', cost: 40, color: '#5ee7c4' },
  { key: 'startShield', name: 'AEGIS START', desc: 'Begin Mission with Energy Shield', cost: 25, color: '#60a5fa' },
  { key: 'shardBoost', name: '2× SHARD MAGNET', desc: 'Double Shard Drops in Sectors 1–2', cost: 30, color: '#fde047' },
]
