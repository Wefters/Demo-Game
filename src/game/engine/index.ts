/**
 * DRIFT core Game engine: coordinates state, player controls, loop updates, and rendering.
 * Combat physics, FX pools, bosses, and wave spawning are modularized in ./physics, ./fx, ../bosses, and ../spawner.
 */

import type { Sound } from '../../audio/sound'
import type { Input } from '../../input/input'
import type {
  ActiveBoosters,
  Afterimage,
  BiomeId,
  BossState,
  Debris,
  Difficulty,
  Enemy,
  EnemyBolt,
  EnemyKind,
  EnvMode,
  FloatingText,
  GameEvents,
  Insets,
  Mine,
  PlayMode,
  PowerUp,
  PowerUpKind,
  Rock,
  Shard,
  ShipSkin,
  ShipState,
  Shockwave,
  Shot,
  Spark,
  SpawnWarning,
  Star,
  TrailColor,
  Upgrades,
} from '../../types'
import {
  createBackdropCanvas,
  createPlaceholderAtlas,
  loadSpriteAtlas,
  type SpriteAtlas,
} from '../assets'
import { initBossEncounter, shuffleBossOrder, stepBossEncounter } from '../bosses'
import { Pool } from '../pool'
import { drawPlayfield } from '../renderer'
import { spawnEnemyEntity, spawnEnemyWaveGroup, spawnRockEntity, stepEnemyBehavior } from '../spawner'
import { BOSS_DEFS, DIFFICULTY_SPECS, ENV_LIST, SHIP_SPECS, TRAIL_COLORS } from '../specs'
import { emitBurst, emitPopup, emitShockwave, emitSpark, spawnDebris, stepFxPools } from './fx'
import { applyRadialKnockback, stepEnemyCollisions, stepRocksPhysics } from './physics'

const SHIP_SPEED = 365
const SHOT_SPEED = 780
const START_LIVES = 3
const DASH_DURATION = 0.22
const DASH_SPEED_MULT = 2.35
const COMBO_DECAY_SECONDS = 3.2
const KILLS_PER_SECTOR = 15

export class Game {
  score = 0
  runShards = 0
  lives = START_LIVES
  maxLives = START_LIVES
  wave = 1
  rocksDestroyed = 0
  comboCount = 0
  comboTimer = 0
  showTouches = true
  godMode = false
  shipSkin: ShipSkin = 'interceptor'
  trailColor: TrailColor = 'teal'
  playMode: PlayMode = 'campaign'
  difficulty: Difficulty = 'ace'
  envMode: EnvMode = 'auto'
  upgrades: Upgrades = {
    armor: 0,
    firepower: 0,
    thrusters: 0,
    dash: 0,
    magnet: 0,
    luck: 0,
    shieldGen: 0,
    overdrive: 0,
  }
  shardBoostActive = false

  private currentBiome: BiomeId = 'void'
  private currentPhase = 1
  private bossOrder: number[] = shuffleBossOrder()
  private bossIndex = 0
  private waveKills = 0
  private initialized = false
  private shipVx = 0
  private shipVy = 0
  private camX = 0
  private camY = 0
  private spawnTimer = 0
  private enemyTimer = 2.2
  private fireTimer = 0
  private exhaustTimer = 0
  private hitstopTimer = 0
  private shake = 0
  private width = 0
  private height = 0
  private stars: Star[] = []
  private atlas: SpriteAtlas
  private backdrop: HTMLCanvasElement | null = null
  private prevBackdrop: HTMLCanvasElement | null = null
  private backdropFade = 1

  private ship: ShipState = {
    x: 90,
    y: 220,
    vy: 0,
    tilt: 0,
    recoil: 0,
    muzzleFlash: 0,
    invulnerable: 0,
    dashCooldown: 0,
    dashActive: 0,
    shield: false,
    spreadTimer: 0,
    rapidTimer: 0,
  }

  private boss: BossState = {
    active: false,
    variant: 0,
    x: 0,
    y: 0,
    vy: 90,
    r: 50,
    hp: 30,
    maxHp: 30,
    hitFlash: 0,
    phase: 0,
    fireTimer: 1.4,
    escortTimer: 4.5,
    sector: 5,
  }

  private readonly rocks = new Pool<Rock>(48, () => ({ x: 0, y: 0, vx: 0, vy: 0, r: 20, spin: 1, angle: 0, hp: 1, maxHp: 1, hitFlash: 0, variant: 0 }))
  private readonly enemies = new Pool<Enemy>(24, () => ({ kind: 'darter', x: 0, y: 0, vx: 0, vy: 0, r: 18, hp: 1, maxHp: 1, hitFlash: 0, phase: 0, fireTimer: 1.5, baseY: 0, shieldHp: 0, beamState: 0 }))
  private readonly shots = new Pool<Shot>(96, () => ({ x: 0, y: 0, vx: 0, vy: 0, weapon: 'twin' }))
  private readonly bolts = new Pool<EnemyBolt>(64, () => ({ x: 0, y: 0, vx: 0, vy: 0, r: 5 }))
  private readonly mines = new Pool<Mine>(24, () => ({ x: 0, y: 0, vx: 0, vy: 0, r: 12, life: 0, maxLife: 5 }))
  private readonly shards = new Pool<Shard>(48, () => ({ x: 0, y: 0, vx: 0, vy: 0, value: 1, age: 0 }))
  private readonly powerUps = new Pool<PowerUp>(8, () => ({ kind: 'spread', x: 0, y: 0, vx: 0, vy: 0, r: 16, age: 0 }))
  private readonly sparks = new Pool<Spark>(220, () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, color: '#fff', size: 2 }))
  private readonly debris = new Pool<Debris>(96, () => ({ x: 0, y: 0, vx: 0, vy: 0, angle: 0, spin: 0, size: 5, color: '#fff', life: 0, maxLife: 0.7 }))
  private readonly afterimages = new Pool<Afterimage>(24, () => ({ x: 0, y: 0, tilt: 0, life: 0, maxLife: 0.22 }))
  private readonly shockwaves = new Pool<Shockwave>(16, () => ({ x: 0, y: 0, r: 0, maxR: 100, life: 0, maxLife: 0.4, color: '#5ee7c4' }))
  private readonly popups = new Pool<FloatingText>(32, () => ({ x: 0, y: 0, vy: -40, text: '', color: '#fff', life: 0, maxLife: 0.8, scale: 1 }))
  private readonly spawnWarnings = new Pool<SpawnWarning>(12, () => ({ kind: 'darter', y: 0, pace: 1, timer: 0, maxTimer: 0.5 }))

  constructor(
    private readonly context: CanvasRenderingContext2D,
    private readonly input: Input,
    private readonly sound: Sound,
    private readonly events: GameEvents,
    private insets: Insets,
  ) {
    this.atlas = createPlaceholderAtlas()
    for (let i = 0; i < 95; i++) {
      this.stars.push({ x: Math.random(), y: Math.random(), z: 0.35 + Math.random() * 2.15 })
    }
  }

  async loadAssets(): Promise<void> {
    this.atlas = await loadSpriteAtlas()
  }

  setInsets(insets: Insets): void {
    this.insets = insets
    this.input.setLayout(this.height, insets)
    this.ship.x = clamp(this.ship.x, this.left(), this.right())
    this.ship.y = clamp(this.ship.y, this.top(), this.bottom())
  }

  comboMultiplier(): number {
    if (this.comboCount >= 20) return 4
    if (this.comboCount >= 12) return 3
    if (this.comboCount >= 5) return 2
    return 1
  }

  comboProgress(): number {
    return this.comboCount > 0 ? Math.max(0, Math.min(1, this.comboTimer / COMBO_DECAY_SECONDS)) : 0
  }

  activeBuffs(): { spread: number; rapid: number; shield: boolean } {
    return { spread: this.ship.spreadTimer, rapid: this.ship.rapidTimer, shield: this.ship.shield }
  }

  bossInfo(): { active: boolean; hp: number; maxHp: number; sector: number; name: string } | null {
    if (!this.boss.active) return null
    const def = BOSS_DEFS[this.boss.variant % BOSS_DEFS.length]!
    return { active: true, hp: this.boss.hp, maxHp: this.boss.maxHp, sector: this.boss.sector, name: def.name }
  }

  sectorProgress(): number {
    return Math.max(0, Math.min(1, this.waveKills / KILLS_PER_SECTOR))
  }

  dashReadyRatio(): number {
    const cd = SHIP_SPECS[this.shipSkin].dashCooldown * (1 - this.upgrades.dash * 0.1)
    return this.ship.dashCooldown <= 0 ? 1 : Math.max(0, 1 - this.ship.dashCooldown / cd)
  }

  resize(width: number, height: number, insets: Insets): void {
    this.width = width
    this.height = height
    this.insets = insets
    this.input.setLayout(height, insets)
    this.backdrop = createBackdropCanvas(Math.round(width), Math.round(height), this.currentBiome, this.currentPhase)
    this.prevBackdrop = null
    this.backdropFade = 1
    if (!this.initialized) this.reset()
    this.ship.x = clamp(this.ship.x, this.left(), this.right())
    this.ship.y = clamp(this.ship.y, this.top(), this.bottom())
  }

  clearPreviewFire(): void {
    this.shots.clear()
    this.sparks.clear()
    this.ship.muzzleFlash = 0
    this.ship.recoil = 0
    this.fireTimer = 0
  }

  modSkipSector(delta: number): void {
    this.wave = Math.max(1, this.wave + delta)
    this.waveKills = 0
    this.updateBiome(this.wave)
    emitPopup(this.popups, this.width * 0.5, this.height * 0.36, `SECTOR ${this.wave}`, '#5ee7c4', 1.35)
  }

  modSpawnBoss(): void {
    if (!this.boss.active) this.spawnBoss(Math.max(5, this.wave))
  }

  modSpawnPowerUp(kind: PowerUpKind): void {
    this.collectPowerUp(kind)
  }

  modClearScreen(): void {
    this.rocks.clear()
    this.enemies.clear()
    this.bolts.clear()
    this.mines.clear()
    this.spawnWarnings.clear()
  }

  clearCombat(): void {
    this.rocks.clear()
    this.enemies.clear()
    this.shots.clear()
    this.bolts.clear()
    this.mines.clear()
    this.shards.clear()
    this.powerUps.clear()
    this.debris.clear()
    this.afterimages.clear()
    this.shockwaves.clear()
    this.popups.clear()
    this.spawnWarnings.clear()
    this.boss.active = false
    this.shake = 0
    this.hitstopTimer = 0
    this.camX = 0
    this.camY = 0
    this.shipVx = 0
    this.shipVy = 0
    this.ship.recoil = 0
    this.ship.muzzleFlash = 0
    this.ship.shield = false
    this.ship.spreadTimer = 0
    this.ship.rapidTimer = 0
    this.ship.dashActive = 0
  }

  reset(): void {
    this.initialized = true
    const shipSpec = SHIP_SPECS[this.shipSkin]
    const diffSpec = DIFFICULTY_SPECS[this.difficulty]
    this.maxLives = Math.max(1, shipSpec.armor + this.upgrades.armor + diffSpec.armorDelta)
    this.lives = this.maxLives
    this.score = 0
    this.runShards = 0
    this.wave = this.playMode === 'boss_rush' ? 5 : 1
    this.waveKills = 0
    this.rocksDestroyed = 0
    this.comboCount = 0
    this.comboTimer = 0
    this.sound.comboLevel = 1
    this.shipVx = 0
    this.shipVy = 0
    this.camX = 0
    this.camY = 0
    this.updateBiome(this.wave)

    this.clearCombat()
    this.sparks.clear()
    this.bossOrder = shuffleBossOrder()
    this.bossIndex = 0
    this.spawnTimer = 1.1
    this.enemyTimer = 2.8
    this.fireTimer = 0
    this.ship = {
      x: this.left() + 70,
      y: this.height / 2,
      vy: 0,
      tilt: 0,
      recoil: 0,
      muzzleFlash: 0,
      invulnerable: 1.5,
      dashCooldown: 0,
      dashActive: 0,
      shield: this.upgrades.shieldGen > 0,
      spreadTimer: 0,
      rapidTimer: 0,
    }
    this.shardBoostActive = false

    if (this.playMode === 'boss_rush') this.spawnBoss(5)
  }

  applyStartBoosters(active: ActiveBoosters): void {
    if (active.headstart) {
      this.wave += 2
      this.updateBiome(this.wave)
      this.ship.invulnerable = 4.0
      this.ship.spreadTimer = Math.max(this.ship.spreadTimer, 6)
      this.ship.rapidTimer = Math.max(this.ship.rapidTimer, 6)
      emitShockwave(this.shockwaves, this.ship.x, this.ship.y, 220, '#5ee7c4')
      emitPopup(this.popups, this.width * 0.5, this.height * 0.3, 'HYPER HEADSTART!', '#5ee7c4', 1.45)
    }
    if (active.startShield) {
      this.ship.shield = true
      emitPopup(this.popups, this.ship.x, this.ship.y - 28, 'AEGIS ARMED!', '#60a5fa', 1.2)
    }
    if (active.shardBoost) {
      this.shardBoostActive = true
      emitPopup(this.popups, this.ship.x, this.ship.y + 28, '2× SHARDS ACTIVE!', '#fde047', 1.15)
    }
  }

  updateIdle(dt: number, time: number, hangarBay = false): void {
    const targetX = hangarBay ? this.width * 0.27 : this.left() + Math.min(130, this.width * 0.18)
    const targetY = this.height * (hangarBay ? 0.5 : 0.54) + Math.sin(time * 1.4) * (hangarBay ? 16 : 24)
    const prevY = this.ship.y
    this.ship.x += (targetX - this.ship.x) * Math.min(1, dt * 6)
    this.ship.y += (targetY - this.ship.y) * Math.min(1, dt * 5)
    this.ship.tilt = clamp((this.ship.y - prevY) / Math.max(dt, 0.001) / 350, -0.22, 0.22)
    this.ship.invulnerable = 0
    this.ship.recoil = Math.max(0, this.ship.recoil - dt * 10)
    this.ship.muzzleFlash = Math.max(0, this.ship.muzzleFlash - dt)

    if (hangarBay) {
      const spec = SHIP_SPECS[this.shipSkin]
      this.fireTimer -= dt
      if (this.fireTimer <= 0) {
        this.fireTimer = spec.weapon === 'needle' ? 0.45 : spec.weapon === 'heavy' ? 0.78 : 0.6
        this.ship.recoil = spec.weapon === 'heavy' ? 1.4 : 0.85
        this.ship.muzzleFlash = 0.07
        this.fireWeaponVolley(spec.weapon, 42, spec.weapon === 'needle' ? SHOT_SPEED * 1.25 : SHOT_SPEED, false)
      }
      for (let i = this.shots.count - 1; i >= 0; i--) {
        const s = this.shots.items[i]!
        s.x += s.vx * dt
        s.y += s.vy * dt
        if (s.x > this.width * 0.55) this.shots.release(i)
      }
    }

    this.exhaustTimer -= dt
    if (this.exhaustTimer <= 0) {
      this.exhaustTimer = 0.045
      const trail = TRAIL_COLORS[this.trailColor]
      emitSpark(this.sparks, this.ship.x - (hangarBay ? 34 : 16), this.ship.y + (Math.random() - 0.5) * 8, -120, 0, 0.18, trail.primary, hangarBay ? 3.5 : 2.5)
    }
    this.stepFxAndWarnings(dt)
  }

  update(dt: number): void {
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt)
      this.shake = Math.max(0, this.shake - dt * 20)
      return
    }

    const shipSpec = SHIP_SPECS[this.shipSkin]
    const diffSpec = DIFFICULTY_SPECS[this.difficulty]
    const stick = this.input.stick()

    for (const s of this.stars) {
      s.x -= (dt * 0.055 * s.z * (this.ship.dashActive > 0 ? 2.4 : 1)) / 1.5
      if (s.x < 0) {
        s.x += 1
        s.y = Math.random()
      }
    }

    this.shake = Math.max(0, this.shake - dt * 30)
    this.ship.invulnerable = Math.max(0, this.ship.invulnerable - dt)
    this.ship.dashCooldown = Math.max(0, this.ship.dashCooldown - dt)
    this.ship.recoil = Math.max(0, this.ship.recoil - dt * 10)
    this.ship.muzzleFlash = Math.max(0, this.ship.muzzleFlash - dt)
    this.ship.spreadTimer = Math.max(0, this.ship.spreadTimer - dt)
    this.ship.rapidTimer = Math.max(0, this.ship.rapidTimer - dt)

    if (this.ship.dashActive > 0) {
      this.ship.dashActive = Math.max(0, this.ship.dashActive - dt)
      const ghost = this.afterimages.acquire()
      if (ghost) {
        ghost.x = this.ship.x
        ghost.y = this.ship.y
        ghost.tilt = this.ship.tilt
        ghost.life = 0.2
        ghost.maxLife = 0.2
      }
    }

    if (this.input.consumeDash() && this.ship.dashCooldown <= 0) {
      this.ship.dashActive = DASH_DURATION
      this.ship.dashCooldown = shipSpec.dashCooldown * (1 - this.upgrades.dash * 0.1)
      this.ship.invulnerable = Math.max(this.ship.invulnerable, DASH_DURATION + 0.1)
      this.shake = Math.max(this.shake, 5)
      const trail = TRAIL_COLORS[this.trailColor]
      emitShockwave(this.shockwaves, this.ship.x, this.ship.y, 70, trail.primary)
      emitBurst(this.sparks, this.ship.x - 14, this.ship.y, 12, trail.secondary)
      this.sound.dash()
      this.events.onDash()
    }

    if (this.comboCount > 0) {
      this.comboTimer -= dt
      if (this.comboTimer <= 0) {
        this.comboCount = 0
        this.sound.comboLevel = 1
      }
    }

    const speed = SHIP_SPEED * shipSpec.speedMult * (1 + this.upgrades.thrusters * 0.07) * (this.ship.dashActive > 0 ? DASH_SPEED_MULT : 1)
    const accel = 1 - Math.exp(-16 * dt)
    this.shipVx += (stick.x * speed - this.shipVx) * accel
    this.shipVy += (stick.y * speed - this.shipVy) * accel

    this.ship.x = clamp(this.ship.x + this.shipVx * dt, this.left(), this.right())
    this.ship.y = clamp(this.ship.y + this.shipVy * dt, this.top(), this.bottom())
    this.ship.vy = this.shipVy
    this.ship.tilt += (clamp(this.shipVy / 900, -0.32, 0.32) - this.ship.tilt) * Math.min(1, dt * 14)
    this.camX += (clamp(-this.shipVx * 0.022, -10, 10) - this.camX) * Math.min(1, dt * 8)
    this.camY += (clamp(-this.shipVy * 0.022, -10, 10) - this.camY) * Math.min(1, dt * 8)

    this.exhaustTimer -= dt
    if (this.exhaustTimer <= 0) {
      this.exhaustTimer = 0.035
      const trail = TRAIL_COLORS[this.trailColor]
      emitSpark(this.sparks, this.ship.x - 16, this.ship.y + (Math.random() - 0.5) * 10, -140 - Math.random() * 60, (Math.random() - 0.5) * 24, 0.16, this.ship.dashActive > 0 ? trail.secondary : trail.primary, 2.5)
    }

    this.fireTimer -= dt
    const baseInterval = shipSpec.fireInterval * (1 - this.upgrades.firepower * 0.07)
    if (this.input.firing() && this.fireTimer <= 0) {
      this.fireTimer = this.ship.rapidTimer > 0 ? baseInterval * 0.5 : baseInterval
      this.ship.recoil = shipSpec.weapon === 'heavy' ? 1.5 : 1
      this.ship.muzzleFlash = 0.07
      this.fireWeaponVolley(shipSpec.weapon, 18, shipSpec.weapon === 'needle' ? SHOT_SPEED * 1.25 : SHOT_SPEED, this.ship.spreadTimer > 0)
      this.sound.shoot(this.ship.rapidTimer > 0 || shipSpec.weapon === 'needle')
    }

    const pace = Math.min(0.85 + (this.wave - 1) * 0.11, 1.95) * diffSpec.paceMult
    this.spawnTimer -= dt
    if (this.spawnTimer <= 0) {
      this.spawnTimer = (this.boss.active ? 2.1 : 1.25 + Math.random() * 0.65) / pace
      const r = 14 + Math.random() * 24
      const variant = Math.floor(Math.random() * 15)
      spawnRockEntity(this.rocks, this.width + r, this.top() + Math.random() * Math.max(40, this.bottom() - this.top()), -(75 + Math.random() * 80) * pace, (Math.random() - 0.5) * 48, r, (Math.random() - 0.5) * (variant === 5 ? 4.2 : 2.4), (r >= 28 ? 2 : 1) + (variant === 4 ? 1 : 0), variant)
    }

    if (!this.boss.active) {
      this.enemyTimer -= dt
      if (this.enemyTimer <= 0) {
        this.enemyTimer = Math.max(1.5, 3.1 - this.wave * 0.1)
        this.spawnEnemyWave(pace)
      }
    }

    for (let i = this.shots.count - 1; i >= 0; i--) {
      const s = this.shots.items[i]!
      s.x += s.vx * dt
      s.y += s.vy * dt
      if (s.x > this.width + 30 || s.y < -20 || s.y > this.height + 20) this.shots.release(i)
    }

    for (let i = this.bolts.count - 1; i >= 0; i--) {
      const b = this.bolts.items[i]!
      b.x += b.vx * dt
      b.y += b.vy * dt
      if (b.x < -20 || b.y < -20 || b.y > this.height + 20) {
        this.bolts.release(i)
        continue
      }
      if (this.ship.invulnerable === 0 && Math.hypot(b.x - this.ship.x, b.y - this.ship.y) < b.r + 12) {
        this.bolts.release(i)
        this.damageShip()
      }
    }

    for (let i = this.mines.count - 1; i >= 0; i--) {
      const m = this.mines.items[i]!
      m.x += m.vx * dt
      m.y += m.vy * dt
      m.life -= dt
      if (m.life <= 0 || m.x < -30) {
        emitBurst(this.sparks, m.x, m.y, 10, '#ffb86b')
        emitShockwave(this.shockwaves, m.x, m.y, 44, '#ff5c7a')
        this.mines.release(i)
        continue
      }
      if (this.ship.invulnerable === 0 && Math.hypot(m.x - this.ship.x, m.y - this.ship.y) < m.r + 14) {
        emitBurst(this.sparks, m.x, m.y, 14, '#ff5c7a')
        this.mines.release(i)
        this.damageShip()
      }
    }

    const pullRange = 175 + this.upgrades.magnet * 45
    for (let i = this.shards.count - 1; i >= 0; i--) {
      const sh = this.shards.items[i]!
      sh.age += dt
      const dx = this.ship.x - sh.x
      const dy = this.ship.y - sh.y
      const dist = Math.hypot(dx, dy)
      if (dist < pullRange && dist > 1) {
        const pull = (1 - dist / pullRange) * 900
        sh.vx += (dx / dist) * pull * dt
        sh.vy += (dy / dist) * pull * dt
      }
      sh.x += sh.vx * dt
      sh.y += sh.vy * dt
      if (sh.x < -30) {
        this.shards.release(i)
        continue
      }
      if (dist < 22) {
        this.runShards += sh.value
        this.shards.release(i)
        this.sound.shard()
        emitPopup(this.popups, this.ship.x, this.ship.y - 20, `+${sh.value} ◈`, '#a7f3d0', 0.95)
      }
    }

    for (let i = this.powerUps.count - 1; i >= 0; i--) {
      const p = this.powerUps.items[i]!
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.age += dt
      if (p.x < -30) {
        this.powerUps.release(i)
        continue
      }
      if (Math.hypot(p.x - this.ship.x, p.y - this.ship.y) < p.r + 18) {
        const kind = p.kind
        this.powerUps.release(i)
        this.collectPowerUp(kind)
      }
    }

    const physCtx = {
      rocks: this.rocks,
      enemies: this.enemies,
      shots: this.shots,
      sparks: this.sparks,
      ship: this.ship,
      top: this.top(),
      bottom: this.bottom(),
      sound: this.sound,
      onKill: (x: number, y: number, pts: number, col: string, drop: number) => this.onKill(x, y, pts, col, drop),
      onRockDestroyed: () => {
        this.rocksDestroyed += 1
      },
      spawnShard: (x: number, y: number, cnt: number) => this.spawnShard(x, y, cnt),
      damageShip: () => this.damageShip(),
    }

    stepRocksPhysics(dt, physCtx)

    for (let i = this.enemies.count - 1; i >= 0; i--) {
      const e = this.enemies.items[i]!
      const selfDestructed = stepEnemyBehavior(e, i, dt, pace, {
        enemies: this.enemies,
        mines: this.mines,
        ship: this.ship,
        width: this.width,
        top: this.top(),
        bottom: this.bottom(),
        sound: this.sound,
        fireBoltAtPlayer: (bx, by, spd) => this.fireBoltAtPlayer(bx, by, spd),
        emitShockwave: (sx, sy, mr, col) => emitShockwave(this.shockwaves, sx, sy, mr, col),
        burst: (bx, by, cnt, col) => emitBurst(this.sparks, bx, by, cnt, col),
        damageShip: () => this.damageShip(),
      })
      if (!selfDestructed) stepEnemyCollisions(i, physCtx)
    }

    if (this.boss.active) this.updateBoss(dt, pace)
    this.stepFxAndWarnings(dt)
  }

  draw(time: number, playing: boolean, hangarPreview = false): void {
    drawPlayfield(this.context, this.input, {
      width: this.width,
      height: this.height,
      time,
      playing,
      hangarPreview,
      showTouches: this.showTouches,
      shake: this.shake,
      camX: this.camX,
      camY: this.camY,
      shipSkin: this.shipSkin,
      trailColor: this.trailColor,
      stars: this.stars,
      rocks: this.rocks,
      enemies: this.enemies,
      boss: this.boss,
      shots: this.shots,
      bolts: this.bolts,
      mines: this.mines,
      shards: this.shards,
      powerUps: this.powerUps,
      sparks: this.sparks,
      debris: this.debris,
      afterimages: this.afterimages,
      shockwaves: this.shockwaves,
      popups: this.popups,
      spawnWarnings: this.spawnWarnings,
      ship: this.ship,
      atlas: this.atlas,
      backdrop: this.backdrop,
      prevBackdrop: this.prevBackdrop,
      backdropFade: this.backdropFade,
    })
  }

  private updateBoss(dt: number, pace: number): void {
    const b = this.boss
    stepBossEncounter(
      {
        boss: b,
        ship: this.ship,
        bolts: this.bolts,
        mines: this.mines,
        width: this.width - this.insets.right,
        top: this.top(),
        bottom: this.bottom(),
        lives: this.lives,
        maxLives: this.maxLives,
        sound: this.sound,
        fireBoltAtPlayer: (bx, by, spd) => this.fireBoltAtPlayer(bx, by, spd),
        spawnEnemyWave: (p, k) => this.spawnEnemyWave(p, k),
        burst: (bx, by, cnt, col) => emitBurst(this.sparks, bx, by, cnt, col),
        emitShockwave: (sx, sy, mr, col) => emitShockwave(this.shockwaves, sx, sy, mr, col),
        emitPopup: (px, py, txt, col, sc) => emitPopup(this.popups, px, py, txt, col, sc ?? 1),
        grantArmorOrShield: () => {},
        onKillBoss: () => {},
      },
      dt,
      pace,
    )

    for (let j = this.shots.count - 1; j >= 0; j--) {
      const s = this.shots.items[j]!
      if (Math.hypot(b.x - s.x, b.y - s.y) < b.r) {
        this.shots.release(j)
        b.hp -= 1
        b.hitFlash = 0.06
        emitBurst(this.sparks, s.x, s.y, 3, '#ffb86b')
        this.sound.hit()
        if (b.hp <= 0) {
          b.active = false
          this.hitstopTimer = 0.08
          this.shake = 18
          this.sound.emp()
          emitBurst(this.sparks, b.x, b.y, 40, '#ffb86b')
          emitShockwave(this.shockwaves, b.x, b.y, 260, '#ff5c7a')
          if (this.lives < this.maxLives) {
            this.lives += 1
            emitPopup(this.popups, this.ship.x, this.ship.y - 26, '+1 ARMOR!', '#5ee7c4', 1.25)
          } else {
            this.ship.shield = true
            emitPopup(this.popups, this.ship.x, this.ship.y - 26, 'SHIELD!', '#60a5fa', 1.25)
          }
          this.onKill(b.x, b.y, 50, '#ffb86b', 1.0)
          this.advanceWave(true)
          break
        }
      }
    }

    if (b.active && this.ship.invulnerable === 0 && Math.hypot(b.x - this.ship.x, b.y - this.ship.y) < b.r + 14) {
      this.damageShip()
    }
  }

  private fireBoltAtPlayer(x: number, y: number, speed: number): void {
    const dx = this.ship.x - x
    const dy = this.ship.y - y
    const dist = Math.max(1, Math.hypot(dx, dy))
    const bolt = this.bolts.acquire()
    if (!bolt) return
    bolt.x = x
    bolt.y = y
    bolt.vx = (dx / dist) * speed
    bolt.vy = (dy / dist) * speed
    bolt.r = 5.5
  }

  private onKill(x: number, y: number, basePts: number, color: string, dropChance: number): void {
    this.comboCount += 1
    this.comboTimer = COMBO_DECAY_SECONDS
    const mult = this.comboMultiplier()
    this.sound.comboLevel = mult
    const pts = Math.max(1, Math.round(basePts * mult * DIFFICULTY_SPECS[this.difficulty].scoreMult))
    this.score += pts
    this.shake = Math.max(this.shake, basePts >= 5 ? 7 : 3.5)
    emitBurst(this.sparks, x, y, 14, color)
    spawnDebris(this.debris, x, y, basePts >= 5 ? 6 : 4, color)
    emitShockwave(this.shockwaves, x, y, 36 + basePts * 4, color)
    emitPopup(this.popups, x, y - 10, mult > 1 ? `+${pts} x${mult}` : `+${pts}`, mult > 1 ? '#5ee7c4' : '#eef3ff', mult > 1 ? 1.15 : 1)
    if (mult > 1) this.sound.comboHit(mult)
    if (Math.random() < dropChance) this.spawnPowerUp(x, y)

    if (!this.boss.active) {
      this.waveKills += 1
      if (this.waveKills >= KILLS_PER_SECTOR) this.advanceWave(false)
    }
    this.events.onScore(this.score)
  }

  private advanceWave(fromBoss: boolean): void {
    this.waveKills = 0
    if (this.playMode === 'boss_rush') {
      this.wave += 5
      this.updateBiome(this.wave)
      this.spawnBoss(this.wave)
      return
    }
    this.wave += 1
    this.updateBiome(this.wave)
    if (this.playMode === 'campaign' && !fromBoss && this.wave % 5 === 0) {
      this.spawnBoss(this.wave)
    } else {
      emitPopup(this.popups, this.width * 0.5, this.height * 0.36, `SECTOR ${this.wave}`, '#5ee7c4', 1.35)
    }
  }

  private spawnBoss(sector: number): void {
    const variant = this.bossOrder[this.bossIndex % this.bossOrder.length]!
    this.bossIndex += 1
    if (this.bossIndex % this.bossOrder.length === 0) this.bossOrder = shuffleBossOrder()
    initBossEncounter(this.boss, variant, sector, this.width, this.height, DIFFICULTY_SPECS[this.difficulty].paceMult, this.spawnWarnings, this.sound, (x, y, text, color, scale) => emitPopup(this.popups, x, y, text, color, scale ?? 1))
  }

  private damageShip(): void {
    if (this.godMode) return
    if (this.ship.shield) {
      this.ship.shield = false
      this.ship.invulnerable = 1.2
      this.hitstopTimer = 0.035
      this.shake = 10
      emitShockwave(this.shockwaves, this.ship.x, this.ship.y, 140, '#60a5fa')
      applyRadialKnockback(this.rocks, this.enemies, this.ship.x, this.ship.y, 180, 260, this.top(), this.bottom())
      emitPopup(this.popups, this.ship.x, this.ship.y - 24, 'SHIELD!', '#60a5fa', 1.2)
      this.sound.shieldBreak()
      this.events.onHit(this.lives)
      return
    }
    this.lives -= 1
    this.comboCount = 0
    this.comboTimer = 0
    this.sound.comboLevel = 1
    this.ship.invulnerable = 1.5
    this.hitstopTimer = 0.045
    this.shake = 14
    emitBurst(this.sparks, this.ship.x, this.ship.y, 26, '#ff5c7a')
    emitShockwave(this.shockwaves, this.ship.x, this.ship.y, 90, '#ff5c7a')
    this.sound.lose()
    this.events.onHit(this.lives)
    if (this.lives <= 0) this.events.onGameOver(this.score, this.wave)
  }

  private collectPowerUp(kind: PowerUpKind): void {
    this.sound.powerUp()
    const bonusDur = this.upgrades.overdrive * 1.5
    if (kind === 'spread') {
      this.ship.spreadTimer = 8 + bonusDur
      emitPopup(this.popups, this.ship.x, this.ship.y - 24, 'SPREAD!', '#5ee7c4', 1.2)
    } else if (kind === 'rapid') {
      this.ship.rapidTimer = 7 + bonusDur
      emitPopup(this.popups, this.ship.x, this.ship.y - 24, 'RAPID!', '#ffb86b', 1.2)
    } else if (kind === 'shield') {
      this.ship.shield = true
      emitPopup(this.popups, this.ship.x, this.ship.y - 24, 'SHIELD!', '#60a5fa', 1.2)
    } else {
      this.sound.emp()
      this.shake = 12
      emitShockwave(this.shockwaves, this.ship.x, this.ship.y, 340, '#c084fc')
      emitPopup(this.popups, this.ship.x, this.ship.y - 24, 'EMP!', '#c084fc', 1.35)
      this.bolts.clear()
      for (let i = this.rocks.count - 1; i >= 0; i--) {
        const r = this.rocks.items[i]!
        if (Math.hypot(r.x - this.ship.x, r.y - this.ship.y) < 340) {
          this.rocks.release(i)
          this.onKill(r.x, r.y, 1, '#c084fc', 0)
        }
      }
      for (let i = this.enemies.count - 1; i >= 0; i--) {
        const e = this.enemies.items[i]!
        if (Math.hypot(e.x - this.ship.x, e.y - this.ship.y) < 340) {
          this.enemies.release(i)
          this.onKill(e.x, e.y, 3, '#c084fc', 0)
        }
      }
    }
    this.events.onPowerUp(kind)
  }

  private fireWeaponVolley(weapon: 'twin' | 'heavy' | 'needle' | 'spread', xOffset: number, boltSpd: number, hasSpreadBuff: boolean): void {
    if (weapon === 'twin') {
      this.spawnShot(this.ship.x + xOffset, this.ship.y - 7, boltSpd, 0, weapon)
      this.spawnShot(this.ship.x + xOffset, this.ship.y + 7, boltSpd, 0, weapon)
    } else {
      this.spawnShot(this.ship.x + xOffset + 2, this.ship.y, boltSpd, 0, weapon)
    }
    if (weapon === 'spread' || hasSpreadBuff) {
      const a = 0.21
      this.spawnShot(this.ship.x + xOffset - 2, this.ship.y - 6, Math.cos(a) * boltSpd, -Math.sin(a) * boltSpd, weapon)
      this.spawnShot(this.ship.x + xOffset - 2, this.ship.y + 6, Math.cos(a) * boltSpd, Math.sin(a) * boltSpd, weapon)
    }
    if (weapon === 'spread' && hasSpreadBuff) {
      const a = 0.37
      this.spawnShot(this.ship.x + xOffset - 4, this.ship.y - 8, Math.cos(a) * boltSpd, -Math.sin(a) * boltSpd, weapon)
      this.spawnShot(this.ship.x + xOffset - 4, this.ship.y + 8, Math.cos(a) * boltSpd, Math.sin(a) * boltSpd, weapon)
    }
  }

  private spawnShot(x: number, y: number, vx: number, vy: number, weapon: 'twin' | 'heavy' | 'needle' | 'spread' = 'twin'): void {
    const s = this.shots.acquire()
    if (!s) return
    s.x = x
    s.y = y
    s.vx = vx
    s.vy = vy
    s.weapon = weapon
  }

  private spawnEnemyWave(pace: number, forcedKind?: EnemyKind): void {
    spawnEnemyWaveGroup(this.enemies, this.spawnWarnings, this.wave, pace, this.width, this.top(), this.bottom(), forcedKind)
  }

  private spawnShard(x: number, y: number, count: number): void {
    const luckBonus = this.upgrades.luck > 0 && Math.random() < this.upgrades.luck * 0.12 ? 1 : 0
    const mult = this.shardBoostActive && this.wave <= 2 ? 2 : 1
    for (let i = 0; i < count + luckBonus; i++) {
      const sh = this.shards.acquire()
      if (!sh) return
      sh.x = x + (Math.random() - 0.5) * 16
      sh.y = y + (Math.random() - 0.5) * 16
      sh.vx = -65 + (Math.random() - 0.5) * 40
      sh.vy = (Math.random() - 0.5) * 50
      sh.value = mult
      sh.age = 0
    }
  }

  private spawnPowerUp(x: number, y: number): void {
    const p = this.powerUps.acquire()
    if (!p) return
    const kinds: PowerUpKind[] = ['spread', 'rapid', 'shield', 'emp']
    p.kind = kinds[Math.floor(Math.random() * kinds.length)]!
    p.x = x
    p.y = y
    p.vx = -65
    p.vy = (Math.random() - 0.5) * 30
    p.r = 16
    p.age = 0
  }

  getPhase(): number {
    return this.currentPhase
  }

  setEnvironment(envMode: EnvMode, phase?: number): void {
    this.envMode = envMode
    const nextBiome = envMode === 'auto' ? ENV_LIST[Math.floor((this.wave - 1) / 2) % ENV_LIST.length]! : envMode
    const nextPhase = phase !== undefined ? Math.max(1, Math.min(10, phase)) : (((this.wave - 1) % 10) + 1)
    if (nextBiome !== this.currentBiome || nextPhase !== this.currentPhase) {
      this.currentBiome = nextBiome
      this.currentPhase = nextPhase
      if (this.width > 0 && this.height > 0) {
        this.prevBackdrop = this.backdrop
        this.backdrop = createBackdropCanvas(Math.round(this.width), Math.round(this.height), nextBiome, nextPhase)
        this.backdropFade = 0
      }
    }
  }

  private updateBiome(wave: number): void {
    const next = this.envMode === 'auto' ? ENV_LIST[Math.floor((wave - 1) / 2) % ENV_LIST.length]! : this.envMode
    const nextPhase = ((wave - 1) % 10) + 1
    if (next !== this.currentBiome || nextPhase !== this.currentPhase) {
      this.currentBiome = next
      this.currentPhase = nextPhase
      if (this.width > 0 && this.height > 0) {
        this.prevBackdrop = this.backdrop
        this.backdrop = createBackdropCanvas(Math.round(this.width), Math.round(this.height), next, nextPhase)
        this.backdropFade = 0
      }
    }
  }

  private stepFxAndWarnings(dt: number): void {
    if (this.backdropFade < 1) {
      this.backdropFade = Math.min(1, this.backdropFade + dt / 1.8)
      if (this.backdropFade >= 1) this.prevBackdrop = null
    }
    stepFxPools(dt, {
      sparks: this.sparks,
      debris: this.debris,
      afterimages: this.afterimages,
      shockwaves: this.shockwaves,
      popups: this.popups,
    })
    for (let i = this.spawnWarnings.count - 1; i >= 0; i--) {
      const w = this.spawnWarnings.items[i]!
      w.timer -= dt
      if (w.timer <= 0) {
        const { kind, y, pace } = w
        this.spawnWarnings.release(i)
        if (kind !== 'boss') spawnEnemyEntity(this.enemies, kind, this.width + 24, y, pace, this.top(), this.bottom())
      }
    }
  }

  private left(): number { return this.insets.left + 20 }
  private right(): number { return this.width - this.insets.right - 20 }
  private top(): number { return this.insets.top + 52 }
  private bottom(): number { return this.height - this.insets.bottom - 20 }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max))
}
