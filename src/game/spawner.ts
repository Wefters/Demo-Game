/**
 * Enemy & asteroid spawning plus per-kind enemy AI movement/attack logic.
 */

import type { Sound } from '../audio/sound'
import type { Enemy, EnemyKind, Mine, Rock, ShipState, SpawnWarning } from '../types'
import type { Pool } from './pool'

export interface EnemyContext {
  enemies: Pool<Enemy>
  mines: Pool<Mine>
  ship: ShipState
  width: number
  top: number
  bottom: number
  sound: Sound
  fireBoltAtPlayer: (x: number, y: number, speed: number) => void
  emitShockwave: (x: number, y: number, maxR: number, color: string) => void
  burst: (x: number, y: number, count: number, color: string) => void
  damageShip: () => void
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

export function spawnRockEntity(
  rocks: Pool<Rock>,
  x: number,
  y: number,
  vx: number,
  vy: number,
  r: number,
  spin: number,
  hp: number,
  variant: number,
): void {
  const rock = rocks.acquire()
  if (!rock) return
  rock.x = x
  rock.y = y
  rock.vx = vx
  rock.vy = vy
  rock.r = r
  rock.spin = spin
  rock.angle = 0
  rock.hp = hp
  rock.maxHp = hp
  rock.hitFlash = 0
  rock.variant = variant
}

export function spawnEnemyEntity(
  enemies: Pool<Enemy>,
  kind: EnemyKind,
  x: number,
  y: number,
  pace: number,
  top: number,
  bottom: number,
): Enemy | null {
  const e = enemies.acquire()
  if (!e) return null
  e.kind = kind
  e.x = x
  e.y = clamp(y, top, bottom)
  e.baseY = e.y
  e.vy = 0
  e.phase = Math.random() * Math.PI * 2
  e.hitFlash = 0
  e.fireTimer = 1.2
  e.shieldHp = 0
  e.beamState = 0

  if (kind === 'darter') {
    e.vx = -195 * pace
    e.r = 16
    e.hp = 1
  } else if (kind === 'wisp') {
    e.vx = -165 * pace
    e.r = 16
    e.hp = 1
  } else if (kind === 'seeker') {
    e.vx = -135 * pace
    e.r = 18
    e.hp = 2
  } else if (kind === 'pod') {
    e.vx = -110 * pace
    e.r = 18
    e.hp = 2
  } else if (kind === 'saucer') {
    e.vx = -125 * pace
    e.r = 20
    e.hp = 3
    e.fireTimer = 1.6
  } else if (kind === 'sentinel') {
    e.vx = -115 * pace
    e.r = 21
    e.hp = 3
    e.fireTimer = 1.1
  } else if (kind === 'carrier') {
    e.vx = -75 * pace
    e.r = 24
    e.hp = 4
    e.shieldHp = 3
    e.fireTimer = 2.4
  } else {
    e.vx = -105 * pace
    e.r = 20
    e.hp = 3
  }
  e.maxHp = e.hp
  return e
}

export function spawnEnemyWaveGroup(
  enemies: Pool<Enemy>,
  spawnWarnings: Pool<SpawnWarning>,
  wave: number,
  pace: number,
  width: number,
  top: number,
  bottom: number,
  forcedKind?: EnemyKind,
): void {
  const roll = Math.random()
  let kind: EnemyKind = forcedKind ?? 'darter'
  if (!forcedKind) {
    if (wave >= 4 && roll > 0.84) kind = 'sentinel'
    else if (wave >= 4 && roll > 0.72) kind = 'carrier'
    else if (wave >= 3 && roll > 0.58) kind = 'saucer'
    else if (wave >= 2 && roll > 0.44) kind = 'pod'
    else if (wave >= 2 && roll > 0.28) kind = 'seeker'
    else if (roll > 0.14) kind = 'wisp'
  }

  const baseY = top + 36 + Math.random() * Math.max(40, bottom - top - 72)
  if (kind === 'wisp' && !forcedKind) {
    for (let k = 0; k < 3; k++) {
      spawnEnemyEntity(enemies, 'wisp', width + 30 + k * 34, baseY + (k - 1) * 18, pace, top, bottom)
    }
    return
  }
  if (kind === 'darter' || kind === 'sentinel') {
    const warn = spawnWarnings.acquire()
    if (warn) {
      warn.kind = kind
      warn.y = clamp(baseY, top, bottom)
      warn.pace = pace
      warn.timer = 0.5
      warn.maxTimer = 0.5
      return
    }
  }
  spawnEnemyEntity(enemies, kind, width + 30, baseY, pace, top, bottom)
}

/** Updates one enemy's movement/attack AI. Returns true if the enemy self-destructed (pod split). */
export function stepEnemyBehavior(e: Enemy, index: number, dt: number, pace: number, ctx: EnemyContext): boolean {
  e.phase += dt
  e.hitFlash = Math.max(0, e.hitFlash - dt)

  if (e.kind === 'darter') {
    e.x += e.vx * dt
    e.y = clamp(e.baseY + Math.sin(e.phase * 4.5) * 46, ctx.top, ctx.bottom)
  } else if (e.kind === 'wisp') {
    e.x += e.vx * dt
    e.y = clamp(e.baseY + Math.sin(e.phase * 6.0) * 58, ctx.top, ctx.bottom)
  } else if (e.kind === 'seeker') {
    e.x += e.vx * dt
    const dy = ctx.ship.y - e.y
    e.vy += clamp(dy * 3.5, -240, 240) * dt
    e.vy = clamp(e.vy, -160, 160)
    e.y = clamp(e.y + e.vy * dt, ctx.top, ctx.bottom)
  } else if (e.kind === 'spitter') {
    const stopX = ctx.width * 0.76
    if (e.x > stopX) e.x += e.vx * dt
    e.y = clamp(e.baseY + Math.sin(e.phase * 2.2) * 32, ctx.top, ctx.bottom)
    e.fireTimer -= dt
    if (e.fireTimer <= 0) {
      e.fireTimer = 1.95
      ctx.fireBoltAtPlayer(e.x - 16, e.y, 260)
    }
  } else if (e.kind === 'saucer') {
    const stopX = ctx.width * 0.7
    if (e.x > stopX) e.x += e.vx * dt
    e.fireTimer -= dt
    if (e.fireTimer <= 0) {
      e.fireTimer = 2.4
      ctx.emitShockwave(e.x, e.y, 32, '#38bdf8')
      const mine = ctx.mines.acquire()
      if (mine) {
        mine.x = e.x - 18
        mine.y = e.y
        mine.vx = -52
        mine.vy = (Math.random() - 0.5) * 20
        mine.r = 12
        mine.life = 5.5
        mine.maxLife = 5.5
      }
      e.y = ctx.top + 36 + Math.random() * Math.max(40, ctx.bottom - ctx.top - 72)
      ctx.emitShockwave(e.x, e.y, 36, '#38bdf8')
    }
  } else if (e.kind === 'sentinel') {
    const stopX = ctx.width * 0.84
    if (e.x > stopX) {
      e.x += e.vx * dt
    } else {
      e.fireTimer -= dt
      if (e.beamState === 0 && e.fireTimer <= 0) {
        e.beamState = 1
        e.fireTimer = 0.9
      } else if (e.beamState === 1 && e.fireTimer <= 0) {
        e.beamState = 2
        e.fireTimer = 0.42
        ctx.sound.emp()
      } else if (e.beamState === 2) {
        if (ctx.ship.invulnerable === 0 && ctx.ship.x < e.x && Math.abs(ctx.ship.y - e.y) < 13) {
          ctx.damageShip()
        }
        if (e.fireTimer <= 0) {
          e.beamState = 0
          e.fireTimer = 2.0
        }
      }
    }
  } else if (e.kind === 'carrier') {
    e.x += e.vx * dt
    e.y = clamp(e.baseY + Math.sin(e.phase * 1.4) * 28, ctx.top, ctx.bottom)
    e.fireTimer -= dt
    if (e.fireTimer <= 0) {
      e.fireTimer = 3.4
      spawnEnemyEntity(ctx.enemies, 'darter', e.x - 20, e.y, pace, ctx.top, ctx.bottom)
    }
  } else if (e.kind === 'pod') {
    e.x += e.vx * dt
    if (e.x < ctx.width * 0.48) {
      const px = e.x
      const py = e.y
      ctx.enemies.release(index)
      ctx.burst(px, py, 14, '#fde047')
      ctx.emitShockwave(px, py, 48, '#fde047')
      for (const vy of [-110, 0, 110]) {
        const dart = spawnEnemyEntity(ctx.enemies, 'darter', px, py, pace * 1.15, ctx.top, ctx.bottom)
        if (dart) dart.vy = vy
      }
      return true
    }
  }
  return false
}
