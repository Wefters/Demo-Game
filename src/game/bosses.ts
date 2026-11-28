/**
 * Boss encounter logic: randomized boss sequence per run, sector-level scaling,
 * and 10 distinct boss attack patterns.
 */

import type { Sound } from '../audio/sound'
import type { BossState, EnemyBolt, EnemyKind, Mine, ShipState, SpawnWarning } from '../types'
import type { Pool } from './pool'
import { BOSS_DEFS } from './specs'

export interface BossContext {
  boss: BossState
  ship: ShipState
  bolts: Pool<EnemyBolt>
  mines: Pool<Mine>
  width: number
  top: number
  bottom: number
  lives: number
  maxLives: number
  sound: Sound
  fireBoltAtPlayer: (x: number, y: number, speed: number) => void
  spawnEnemyWave: (pace: number, forcedKind?: EnemyKind) => void
  burst: (x: number, y: number, count: number, color: string) => void
  emitShockwave: (x: number, y: number, maxR: number, color: string) => void
  emitPopup: (x: number, y: number, text: string, color: string, scale?: number) => void
  grantArmorOrShield: () => void
  onKillBoss: (x: number, y: number, points: number, color: string) => void
}

export function shuffleBossOrder(): number[] {
  const order = Array.from({ length: BOSS_DEFS.length }, (_, i) => i)
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = order[i]!
    order[i] = order[j]!
    order[j] = tmp
  }
  return order
}

export function initBossEncounter(
  boss: BossState,
  variant: number,
  sector: number,
  width: number,
  height: number,
  paceMult: number,
  spawnWarnings: Pool<SpawnWarning>,
  sound: Sound,
  emitPopup: (x: number, y: number, text: string, color: string, scale?: number) => void,
): void {
  const def = BOSS_DEFS[variant % BOSS_DEFS.length]!
  boss.active = true
  boss.variant = variant % BOSS_DEFS.length
  boss.sector = sector
  boss.x = width + 110
  boss.y = height / 2
  boss.vy = 95 + Math.min(70, sector * 2.5)
  boss.maxHp = Math.round((20 + sector * 3.5) * paceMult)
  boss.hp = boss.maxHp
  boss.hitFlash = 0
  boss.phase = 0
  boss.fireTimer = 1.6
  boss.escortTimer = 5.5

  const warn = spawnWarnings.acquire()
  if (warn) {
    warn.kind = 'boss'
    warn.y = height / 2
    warn.pace = sector
    warn.timer = 0.65
    warn.maxTimer = 0.65
  }
  sound.bossWarning()
  emitPopup(width * 0.5, height * 0.36, `${def.name}!`, def.color, 1.45)
}

function fireBolt(bolts: Pool<EnemyBolt>, x: number, y: number, vx: number, vy: number, r = 6): void {
  const b = bolts.acquire()
  if (!b) return
  b.x = x
  b.y = y
  b.vx = vx
  b.vy = vy
  b.r = r
}

export function stepBossEncounter(ctx: BossContext, dt: number, pace: number): boolean {
  const b = ctx.boss
  const def = BOSS_DEFS[b.variant % BOSS_DEFS.length]!
  b.hitFlash = Math.max(0, b.hitFlash - dt)
  b.phase += dt

  const targetX = ctx.width - 110
  if (b.x > targetX) b.x = Math.max(targetX, b.x - 125 * dt)

  const phase2 = b.hp <= b.maxHp * 0.5
  const levelBoost = 1 + Math.min(0.65, b.sector * 0.03)
  const patrolSpeed = (def.pattern === 'homing' ? 140 : 95) * (phase2 ? 1.4 : 1) * levelBoost
  b.y += Math.sign(b.vy || 1) * patrolSpeed * dt
  if (b.y < ctx.top + 54) {
    b.y = ctx.top + 54
    b.vy = Math.abs(b.vy || 95)
  } else if (b.y > ctx.bottom - 54) {
    b.y = ctx.bottom - 54
    b.vy = -Math.abs(b.vy || 95)
  }

  b.fireTimer -= dt
  if (b.fireTimer <= 0) {
    const cadence = Math.max(0.85, (phase2 ? 1.3 : 1.85) / levelBoost)
    b.fireTimer = cadence
    const speed = (phase2 ? 250 : 215) * levelBoost

    switch (def.pattern) {
      case 'spread': {
        // Iron Warden: staggered 3-to-5 fan volley
        const n = phase2 ? 2 : 1
        for (let k = -n; k <= n; k++) {
          const a = Math.PI + k * 0.24
          fireBolt(ctx.bolts, b.x - 38, b.y, Math.cos(a) * speed, Math.sin(a) * speed, 6.5)
        }
        break
      }
      case 'arc': {
        // Solar Leviathan: sweeping sinusoidal wave-arc
        for (let k = -2; k <= 2; k++) {
          const a = Math.PI + k * 0.16 + Math.sin(b.phase * 2.5) * 0.22
          fireBolt(ctx.bolts, b.x - 38, b.y + k * 10, Math.cos(a) * speed, Math.sin(a) * speed, 6)
        }
        break
      }
      case 'swarm': {
        // Hive Matriarch: bio-spit + extra Wisp hatch
        fireBolt(ctx.bolts, b.x - 36, b.y - 16, -speed, -35, 6)
        fireBolt(ctx.bolts, b.x - 36, b.y + 16, -speed, 35, 6)
        if (phase2) ctx.spawnEnemyWave(pace, 'wisp')
        break
      }
      case 'mines': {
        // Cryo Bastion: vertical mine wall + aimed frost bolt
        const count = phase2 ? 2 : 1
        for (let k = -count; k <= count; k += 2) {
          const m = ctx.mines.acquire()
          if (m) {
            m.x = b.x - 36
            m.y = b.y + k * 28
            m.vx = -125 * levelBoost
            m.vy = k * 14
            m.r = 11
            m.life = 5.5
            m.maxLife = 5.5
          }
        }
        ctx.fireBoltAtPlayer(b.x - 38, b.y, speed * 1.1)
        break
      }
      case 'burst': {
        // Phantom Weaver: vertical blink teleport + 3-bolt burst
        ctx.emitShockwave(b.x, b.y, 44, def.color)
        b.y = ctx.top + 64 + Math.random() * Math.max(40, ctx.bottom - ctx.top - 128)
        ctx.emitShockwave(b.x, b.y, 48, def.color)
        for (let k = 0; k < (phase2 ? 4 : 3); k++) {
          ctx.fireBoltAtPlayer(b.x - 34 - k * 14, b.y + (k - 1) * 10, speed * 1.18)
        }
        break
      }
      case 'ring': {
        // Magma Colossus: expanding radial magma ring
        const count = phase2 ? 10 : 7
        ctx.emitShockwave(b.x, b.y, 64, def.color)
        for (let k = 0; k < count; k++) {
          const a = Math.PI * 0.5 + (k / (count - 1)) * Math.PI
          fireBolt(ctx.bolts, b.x - 24, b.y, Math.cos(a) * speed, Math.sin(a) * speed, 6.5)
        }
        break
      }
      case 'beam': {
        // Aegis Citadel: 5-bolt rail-lance stream + flanking shots
        for (let k = 0; k < 4; k++) {
          fireBolt(ctx.bolts, b.x - 36 - k * 22, b.y, -speed * 1.35, 0, 5.5)
        }
        if (phase2) {
          fireBolt(ctx.bolts, b.x - 32, b.y - 30, -speed, -45, 6)
          fireBolt(ctx.bolts, b.x - 32, b.y + 30, -speed, 45, 6)
        }
        break
      }
      case 'lanes': {
        // Void Hydra: 3-lane plasma barrage + diagonal cross
        for (const dy of [-34, 0, 34]) {
          fireBolt(ctx.bolts, b.x - 38, b.y + dy, -speed * 1.15, 0, 6.5)
        }
        if (phase2) {
          fireBolt(ctx.bolts, b.x - 34, b.y, -speed, -110, 6)
          fireBolt(ctx.bolts, b.x - 34, b.y, -speed, 110, 6)
        }
        break
      }
      case 'homing': {
        // Chrono Valkyrie: rapid aimed triple-salvo
        ctx.fireBoltAtPlayer(b.x - 38, b.y - 14, speed * 1.25)
        ctx.fireBoltAtPlayer(b.x - 42, b.y, speed * 1.3)
        ctx.fireBoltAtPlayer(b.x - 38, b.y + 14, speed * 1.25)
        break
      }
      case 'omega': {
        // Omega Singularity: alternating spiral ring + tri-lane + aimed finisher
        const step = Math.floor(b.phase) % 3
        if (step === 0) {
          const count = phase2 ? 10 : 8
          for (let k = 0; k < count; k++) {
            const a = Math.PI * 0.52 + (k / (count - 1)) * Math.PI * 0.96
            fireBolt(ctx.bolts, b.x - 28, b.y, Math.cos(a) * speed, Math.sin(a) * speed, 6.5)
          }
        } else if (step === 1) {
          for (const dy of [-32, 0, 32]) {
            fireBolt(ctx.bolts, b.x - 38, b.y + dy, -speed * 1.2, 0, 6.5)
          }
        } else {
          ctx.fireBoltAtPlayer(b.x - 38, b.y - 12, speed * 1.25)
          ctx.fireBoltAtPlayer(b.x - 38, b.y + 12, speed * 1.25)
        }
        break
      }
    }
  }

  b.escortTimer -= dt
  if (b.escortTimer <= 0) {
    b.escortTimer = Math.max(3.6, (phase2 ? 4.6 : 6.2) / levelBoost)
    ctx.spawnEnemyWave(pace, def.escort)
  }

  return false
}
