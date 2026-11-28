/**
 * Combat collision, asteroid-to-asteroid elastic bounce, and radial knockback physics.
 */

import type { Sound } from '../../audio/sound'
import type { Enemy, Rock, ShipState, Shot, Spark } from '../../types'
import type { Pool } from '../pool'
import { spawnRockEntity } from '../spawner'
import { emitBurst, emitSpark } from './fx'

const ROCK_COLORS = [
  '#94a3b8', '#5ee7c4', '#ff5c7a', '#bae6fd', '#cbd5e1',
  '#a78bfa', '#facc15', '#4ade80', '#fbbf24', '#e879f9',
  '#c084fc', '#fb923c', '#60a5fa', '#d1d5db', '#5ee7c4',
]

export interface PhysicsContext {
  rocks: Pool<Rock>
  enemies: Pool<Enemy>
  shots: Pool<Shot>
  sparks: Pool<Spark>
  ship: ShipState
  top: number
  bottom: number
  sound: Sound
  onKill: (x: number, y: number, pts: number, color: string, dropChance: number) => void
  onRockDestroyed: () => void
  spawnShard: (x: number, y: number, count: number) => void
  damageShip: () => void
}

export function stepRocksPhysics(dt: number, ctx: PhysicsContext): void {
  const { rocks, shots, sparks, ship } = ctx
  for (let i = rocks.count - 1; i >= 0; i--) {
    const rock = rocks.items[i]!
    rock.x += rock.vx * dt
    rock.y += rock.vy * dt
    rock.angle += rock.spin * dt
    rock.hitFlash = Math.max(0, rock.hitFlash - dt)

    if ((rock.variant === 3 || rock.variant === 12) && Math.random() < 0.35) {
      emitSpark(sparks, rock.x + rock.r * 0.6, rock.y + (Math.random() - 0.5) * rock.r * 0.8, 35, (Math.random() - 0.5) * 20, 0.25, rock.variant === 12 ? '#93c5fd' : '#bae6fd', 2.5)
    } else if ((rock.variant === 2 || rock.variant === 11) && Math.random() < 0.25) {
      emitSpark(sparks, rock.x + rock.r * 0.4, rock.y + (Math.random() - 0.5) * rock.r * 0.7, 30, (Math.random() - 0.5) * 26, 0.22, '#fb923c', 2.2)
    }

    if (rock.y < ctx.top || rock.y > ctx.bottom) rock.vy *= -1
    if (rock.x < -70) {
      rocks.release(i)
      continue
    }

    let destroyed = false
    for (let j = shots.count - 1; j >= 0; j--) {
      const shot = shots.items[j]!
      if (Math.hypot(rock.x - shot.x, rock.y - shot.y) < rock.r) {
        shots.release(j)
        rock.hp -= 1
        rock.hitFlash = 0.08
        if (rock.hp <= 0) {
          const { x: rx, y: ry, r: oldR, vx: rvx, vy: rvy, spin: rspin, variant } = rock
          const wasBig = rock.maxHp > 1
          rocks.release(i)
          const rockColor = ROCK_COLORS[variant % ROCK_COLORS.length]!
          ctx.onKill(rx, ry, wasBig ? 2 : 1, rockColor, wasBig ? 0.18 : 0.05)
          ctx.onRockDestroyed()
          const bonusShards = variant === 1 || variant === 8 || variant === 10 || variant === 14
          if (bonusShards || Math.random() < 0.35) {
            ctx.spawnShard(rx, ry, variant === 14 ? 3 : bonusShards ? 2 : 1)
          }
          ctx.sound.explosion(wasBig)
          if (oldR >= (variant === 13 ? 22 : 26)) {
            for (const dir of [-1, 1]) {
              spawnRockEntity(rocks, rx, ry + dir * 10, rvx * 1.2, rvy + dir * (40 + Math.random() * 40), oldR * 0.52, rspin * 1.4, 1, (variant + 1) % 15)
            }
          }
          destroyed = true
        } else {
          rock.vx += 24
          emitBurst(sparks, shot.x, rock.y, 4, '#ffffff')
          ctx.sound.hit()
        }
        break
      }
    }
    if (destroyed) continue

    if (ship.invulnerable === 0 && Math.hypot(rock.x - ship.x, rock.y - ship.y) < rock.r + 12) {
      emitBurst(sparks, rock.x, rock.y, 14, '#ff6b81')
      rocks.release(i)
      ctx.damageShip()
    }
  }

  // Elastic asteroid-to-asteroid bounce
  for (let i = 0; i < rocks.count; i++) {
    const a = rocks.items[i]!
    for (let j = i + 1; j < rocks.count; j++) {
      const b = rocks.items[j]!
      const dx = b.x - a.x
      const dy = b.y - a.y
      const minDist = a.r + b.r
      const distSq = dx * dx + dy * dy
      if (distSq > 0 && distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq)
        const nx = dx / dist
        const ny = dy / dist
        const overlap = (minDist - dist) * 0.5
        a.x -= nx * overlap
        a.y -= ny * overlap
        b.x += nx * overlap
        b.y += ny * overlap

        const velAlongNormal = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny
        if (velAlongNormal < 0) {
          const ma = a.r * a.r
          const mb = b.r * b.r
          const impulse = -(1.7 * velAlongNormal) / (1 / ma + 1 / mb)
          a.vx -= (impulse / ma) * nx
          a.vy -= (impulse / ma) * ny
          b.vx += (impulse / mb) * nx
          b.vy += (impulse / mb) * ny
          emitSpark(sparks, (a.x + b.x) * 0.5, (a.y + b.y) * 0.5, 0, -20, 0.18, '#9ab0de', 2.5)
        }
      }
    }
  }
}

export function stepEnemyCollisions(enemyIndex: number, ctx: PhysicsContext): boolean {
  const { enemies, shots, sparks, ship } = ctx
  const e = enemies.items[enemyIndex]!
  if (e.x < -55) {
    enemies.release(enemyIndex)
    return true
  }

  for (let j = shots.count - 1; j >= 0; j--) {
    const s = shots.items[j]!
    if (Math.hypot(e.x - s.x, e.y - s.y) < e.r + 4) {
      shots.release(j)
      if (e.kind === 'carrier' && e.shieldHp > 0 && s.x < e.x) {
        e.shieldHp -= 1
        emitBurst(sparks, s.x, s.y, 6, '#60a5fa')
        ctx.sound.hit()
        break
      }
      e.hp -= 1
      e.hitFlash = 0.08
      if (e.hp <= 0) {
        const { x: ex, y: ey, kind } = e
        const basePts =
          kind === 'carrier' ? 12 : kind === 'sentinel' || kind === 'saucer' ? 9 : kind === 'spitter' ? 8 : kind === 'seeker' || kind === 'pod' ? 5 : 3
        const color =
          kind === 'spitter' ? '#c084fc' : kind === 'seeker' || kind === 'sentinel' ? '#ff6b81' : kind === 'pod' ? '#fde047' : kind === 'saucer' || kind === 'carrier' ? '#38bdf8' : '#5ee7c4'
        enemies.release(enemyIndex)
        ctx.onKill(ex, ey, basePts, color, 0.25)
        ctx.spawnShard(ex, ey, basePts >= 8 ? 2 : 1)
        ctx.sound.explosion(basePts >= 8)
        return true
      }
      e.x += 4
      emitBurst(sparks, s.x, s.y, 4, '#ffffff')
      ctx.sound.hit()
      break
    }
  }

  if (ship.invulnerable === 0 && Math.hypot(e.x - ship.x, e.y - ship.y) < e.r + 13) {
    emitBurst(sparks, e.x, e.y, 16, '#ff6b81')
    enemies.release(enemyIndex)
    ctx.damageShip()
    return true
  }
  return false
}

export function applyRadialKnockback(
  rocks: Pool<Rock>,
  enemies: Pool<Enemy>,
  x: number,
  y: number,
  radius: number,
  force: number,
  top: number,
  bottom: number,
): void {
  for (let i = 0; i < rocks.count; i++) {
    const r = rocks.items[i]!
    const dx = r.x - x
    const dy = r.y - y
    const d = Math.hypot(dx, dy)
    if (d > 1 && d < radius) {
      const scale = (1 - d / radius) * force
      r.vx += (dx / d) * scale
      r.vy += (dy / d) * scale
    }
  }
  for (let i = 0; i < enemies.count; i++) {
    const e = enemies.items[i]!
    const dx = e.x - x
    const dy = e.y - y
    const d = Math.hypot(dx, dy)
    if (d > 1 && d < radius) {
      const scale = (1 - d / radius) * force
      e.x += (dx / d) * scale * 0.12
      e.y = Math.min(Math.max(e.y + (dy / d) * scale * 0.12, top), bottom)
    }
  }
}
