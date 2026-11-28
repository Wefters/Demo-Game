export type GameMode = 'title' | 'playing' | 'paused' | 'over'

export type JoystickMode = 'floating' | 'fixed'

export type EnemyKind = 'darter' | 'seeker' | 'spitter' | 'wisp' | 'saucer' | 'sentinel' | 'carrier' | 'pod'

export type PowerUpKind = 'spread' | 'rapid' | 'shield' | 'emp'

export type ShipSkin =
  | 'interceptor'
  | 'vanguard'
  | 'phantom'
  | 'nova'
  | 'spectre'
  | 'titan'
  | 'valkyrie'
  | 'solaris'

export type PlayMode = 'campaign' | 'endless' | 'boss_rush'

export type Difficulty = 'cadet' | 'ace' | 'nightmare'

export type BiomeId = 'void' | 'solar' | 'hive' | 'crimson' | 'glacial' | 'nebula' | 'cyber' | 'abyss'

export type EnvMode = 'auto' | BiomeId

export type TrailColor = 'teal' | 'gold' | 'violet' | 'crimson' | 'emerald' | 'cobalt' | 'magenta' | 'white'

export type HangarTab = 'chassis' | 'upgrades' | 'trail' | 'env'

export type PanelTab = 'mods' | 'system' | 'report'

export type BoosterKey = 'headstart' | 'startShield' | 'shardBoost'

export type Boosters = Record<BoosterKey, number>

export type ActiveBoosters = Record<BoosterKey, boolean>

export interface SpawnWarning {
  kind: EnemyKind | 'boss'
  y: number
  pace: number
  timer: number
  maxTimer: number
}

export interface Upgrades {
  armor: number
  firepower: number
  thrusters: number
  dash: number
  magnet: number
  luck: number
  shieldGen: number
  overdrive: number
}

/** The safe area, in CSS pixels: the playfield stays clear of the notch and home indicator. */
export interface Insets {
  top: number
  right: number
  bottom: number
  left: number
}

export interface Settings {
  musicOn: boolean
  effectsOn: boolean
  hapticsOn: boolean
  autoFire: boolean
  joystickMode: JoystickMode
  showTouches: boolean
  shipSkin: ShipSkin
  trailColor: TrailColor
  playMode: PlayMode
  difficulty: Difficulty
  envMode: EnvMode
  activeBoosters: ActiveBoosters
}

export interface RunRecord {
  score: number
  wave: number
  date: string
}

export interface PlayerStats {
  gamesPlayed: number
  rocksDestroyed: number
  bestScore: number
  bestWave: number
  shards: number
  upgrades: Upgrades
  boosters: Boosters
  unlockedShips: ShipSkin[]
  unlockedTrails: TrailColor[]
}

export interface GameEvents {
  onHit(livesLeft: number): void
  onScore(score: number): void
  onDash(): void
  onPowerUp(kind: PowerUpKind): void
  onGameOver(score: number, wave: number): void
}

export interface Rock {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  spin: number
  angle: number
  hp: number
  maxHp: number
  hitFlash: number
  variant: number
}

export interface Enemy {
  kind: EnemyKind
  x: number
  y: number
  vx: number
  vy: number
  r: number
  hp: number
  maxHp: number
  hitFlash: number
  phase: number
  fireTimer: number
  baseY: number
  shieldHp: number
  beamState: number
}

export interface Mine {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  life: number
  maxLife: number
}

export interface Shard {
  x: number
  y: number
  vx: number
  vy: number
  value: number
  age: number
}

export interface Shot {
  x: number
  y: number
  vx: number
  vy: number
  weapon: 'twin' | 'heavy' | 'needle' | 'spread'
}

export interface EnemyBolt {
  x: number
  y: number
  vx: number
  vy: number
  r: number
}

export interface PowerUp {
  kind: PowerUpKind
  x: number
  y: number
  vx: number
  vy: number
  r: number
  age: number
}

export interface Spark {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  color: string
  size: number
}

export interface Shockwave {
  x: number
  y: number
  r: number
  maxR: number
  life: number
  maxLife: number
  color: string
}

export interface FloatingText {
  x: number
  y: number
  vy: number
  text: string
  color: string
  life: number
  maxLife: number
  scale: number
}

export interface BossState {
  active: boolean
  variant: number
  x: number
  y: number
  vy: number
  r: number
  hp: number
  maxHp: number
  hitFlash: number
  phase: number
  fireTimer: number
  escortTimer: number
  sector: number
}

export interface Star {
  x: number
  y: number
  z: number
}

export interface Debris {
  x: number
  y: number
  vx: number
  vy: number
  angle: number
  spin: number
  size: number
  color: string
  life: number
  maxLife: number
}

export interface Afterimage {
  x: number
  y: number
  tilt: number
  life: number
  maxLife: number
}

export interface ShipState {
  x: number
  y: number
  vy: number
  tilt: number
  recoil: number
  muzzleFlash: number
  invulnerable: number
  dashCooldown: number
  dashActive: number
  shield: boolean
  spreadTimer: number
  rapidTimer: number
}
