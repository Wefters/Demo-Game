/**
 * Canvas 2D renderer for DRIFT: cached nebula backdrop, 3-layer parallax starfield,
 * pre-rendered ship/boss/power-up sprites, additive plasma & sparks, and controls overlay.
 */

import { STICK_RADIUS, type Input } from '../input/input'
import type {
  Afterimage,
  BossState,
  Debris,
  Enemy,
  EnemyBolt,
  FloatingText,
  Mine,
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
} from '../types'
import type { SpriteAtlas } from './assets'
import type { Pool } from './pool'
import { TRAIL_COLORS } from './specs'

export interface RenderState {
  width: number
  height: number
  time: number
  playing: boolean
  hangarPreview: boolean
  showTouches: boolean
  shake: number
  camX: number
  camY: number
  shipSkin: ShipSkin
  trailColor: TrailColor
  stars: Star[]
  rocks: Pool<Rock>
  enemies: Pool<Enemy>
  boss: BossState
  shots: Pool<Shot>
  bolts: Pool<EnemyBolt>
  mines: Pool<Mine>
  shards: Pool<Shard>
  powerUps: Pool<PowerUp>
  sparks: Pool<Spark>
  debris: Pool<Debris>
  afterimages: Pool<Afterimage>
  shockwaves: Pool<Shockwave>
  popups: Pool<FloatingText>
  spawnWarnings: Pool<SpawnWarning>
  ship: ShipState
  atlas: SpriteAtlas
  backdrop: HTMLCanvasElement | null
  prevBackdrop: HTMLCanvasElement | null
  backdropFade: number
}

const POWERUP_COLORS: Record<PowerUpKind, { glow: string; label: string; color: string }> = {
  spread: { glow: 'rgba(94, 231, 196, 0.35)', label: 'SPREAD', color: '#5ee7c4' },
  rapid: { glow: 'rgba(255, 184, 107, 0.35)', label: 'RAPID', color: '#ffb86b' },
  shield: { glow: 'rgba(96, 165, 250, 0.35)', label: 'SHIELD', color: '#60a5fa' },
  emp: { glow: 'rgba(192, 132, 252, 0.35)', label: 'EMP', color: '#c084fc' },
}

export function drawPlayfield(ctx: CanvasRenderingContext2D, input: Input, state: RenderState): void {
  const {
    width,
    height,
    time,
    playing,
    hangarPreview,
    showTouches,
    shake,
    camX,
    camY,
    shipSkin,
    trailColor,
    stars,
    rocks,
    enemies,
    boss,
    shots,
    bolts,
    mines,
    shards,
    powerUps,
    sparks,
    debris,
    afterimages,
    shockwaves,
    popups,
    spawnWarnings,
    ship,
    atlas,
    backdrop,
    prevBackdrop,
    backdropFade,
  } = state

  if (prevBackdrop && backdropFade < 1) {
    ctx.drawImage(prevBackdrop, 0, 0, width, height)
    if (backdrop) {
      ctx.save()
      ctx.globalAlpha = Math.max(0, Math.min(1, backdropFade))
      ctx.drawImage(backdrop, 0, 0, width, height)
      ctx.restore()
    }
  } else if (backdrop) {
    ctx.drawImage(backdrop, 0, 0, width, height)
  } else {
    ctx.fillStyle = '#070b14'
    ctx.fillRect(0, 0, width, height)
  }

  // Layer 2 (0.14x): Distant space-station & asteroid-belt silhouettes
  ctx.save()
  const stX = (((width * 0.7 - time * 8) % (width + 320)) + width + 320) % (width + 320) - 160
  const stY = height * 0.74
  ctx.fillStyle = 'rgba(18, 28, 52, 0.55)'
  ctx.fillRect(stX - 48, stY - 6, 96, 12)
  ctx.fillRect(stX - 18, stY - 26, 12, 52)
  ctx.fillRect(stX + 14, stY - 18, 10, 36)
  ctx.fillStyle = 'rgba(94, 231, 196, 0.25)'
  ctx.fillRect(stX - 14, stY - 2, 6, 4)
  ctx.fillRect(stX + 16, stY - 2, 6, 4)

  ctx.fillStyle = 'rgba(14, 21, 40, 0.5)'
  for (let i = 0; i < 6; i++) {
    const bx = (((width * (0.18 * i) - time * (10 + i)) % (width + 120)) + width + 120) % (width + 120) - 60
    const by = height * (0.18 + (i % 3) * 0.28)
    ctx.beginPath()
    ctx.arc(bx, by, 10 + (i % 4) * 5, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()

  // Layer 3: Drifting ambient nebula dust wisps
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 4; i++) {
    const wx = (((width * (0.25 * i + 0.1) - time * (14 + i * 4)) % (width + 260)) + width + 260) % (width + 260) - 130
    const wy = height * (0.2 + i * 0.2) + Math.sin(time * 0.4 + i) * 24
    ctx.fillStyle = i % 2 === 0 ? 'rgba(94, 231, 196, 0.035)' : 'rgba(255, 184, 107, 0.03)'
    ctx.beginPath()
    ctx.ellipse(wx, wy, 130, 38, -0.15, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()

  ctx.save()
  const sx = shake > 0.2 ? (Math.random() - 0.5) * shake : 0
  const sy = shake > 0.2 ? (Math.random() - 0.5) * shake : 0
  ctx.translate(camX + sx, camY + sy)

  // 3-layer parallax starfield (stretches into speed lines during Dash)
  const dashBoost = ship.dashActive > 0 ? 1 : 0
  for (let i = 0; i < stars.length; i++) {
    const star = stars[i]!
    const x = (((star.x * width - time * 48 * star.z) % width) + width) % width
    ctx.fillStyle = `rgba(210, 224, 255, ${star.z * 0.7})`
    const w = dashBoost ? star.z * 16 : star.z * 2.4
    ctx.fillRect(x, star.y * height, w, star.z * 2.2)
  }

  // Rocks
  for (let i = 0; i < rocks.count; i++) {
    const rock = rocks.items[i]!
    ctx.save()
    ctx.translate(rock.x, rock.y)
    ctx.rotate(rock.angle)
    const rIdx = rock.variant % atlas.rocks.length
    const sprite = rock.hitFlash > 0 ? atlas.rocksFlash[rIdx]! : atlas.rocks[rIdx]!
    const drawSize = rock.r * 2.65
    ctx.drawImage(sprite, -drawSize / 2, -drawSize / 2, drawSize, drawSize)
    if (rock.maxHp > 1 && rock.hitFlash <= 0) {
      ctx.strokeStyle = 'rgba(255, 184, 107, 0.45)'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.arc(0, 0, rock.r + 3, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.restore()
  }

  // Enemies with multi-part procedural animations
  for (let i = 0; i < enemies.count; i++) {
    const e = enemies.items[i]!

    // Sentinel telegraphed sightline & piercing laser beam
    if (e.kind === 'sentinel' && e.beamState > 0) {
      if (e.beamState === 1) {
        ctx.save()
        ctx.strokeStyle = `rgba(255, 92, 122, ${0.35 + Math.sin(time * 28) * 0.25})`
        ctx.lineWidth = 2
        ctx.setLineDash([8, 6])
        ctx.beginPath()
        ctx.moveTo(e.x - 20, e.y)
        ctx.lineTo(-40, e.y)
        ctx.stroke()
        ctx.restore()
      } else if (e.beamState === 2) {
        ctx.save()
        ctx.globalCompositeOperation = 'lighter'
        ctx.fillStyle = 'rgba(255, 92, 122, 0.35)'
        ctx.fillRect(-40, e.y - 12, e.x + 24, 24)
        ctx.fillStyle = '#ffe4e6'
        ctx.fillRect(-40, e.y - 4, e.x + 24, 8)
        ctx.restore()
      }
    }

    ctx.save()
    ctx.translate(e.x, e.y)

    if (e.kind === 'wisp') {
      // Swaying bioluminescent tentacles
      ctx.strokeStyle = 'rgba(94, 231, 196, 0.65)'
      ctx.lineWidth = 2.5
      ctx.lineCap = 'round'
      for (const ty of [-7, 0, 7]) {
        const wave = Math.sin(time * 9 + e.phase + ty) * 6
        ctx.beginPath()
        ctx.moveTo(8, ty)
        ctx.quadraticCurveTo(20, ty + wave, 30, ty - wave * 0.7)
        ctx.stroke()
      }
      const breath = 1 + Math.sin(time * 6 + e.phase) * 0.08
      ctx.scale(breath, 2 - breath)
    } else if (e.kind === 'saucer') {
      ctx.save()
      ctx.rotate(Math.sin(time * 4 + e.phase) * 0.14)
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.ellipse(0, 2, e.r * 1.35, e.r * 0.45, 0, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    } else if (e.kind === 'pod') {
      const swell = 1 + Math.sin(e.phase * 8) * 0.07 + Math.min(0.32, e.phase * 0.08)
      ctx.scale(swell, swell)
    }

    const sprite = e.hitFlash > 0 ? atlas.enemiesFlash[e.kind] : atlas.enemies[e.kind]
    const size = e.r * 2.5
    ctx.drawImage(sprite, -size / 2, -size / 2, size, size)

    if (e.kind === 'carrier' && e.shieldHp > 0) {
      ctx.strokeStyle = 'rgba(96, 165, 250, 0.9)'
      ctx.lineWidth = 3.5
      ctx.beginPath()
      ctx.arc(-4, 0, e.r + 8, Math.PI * 0.62, Math.PI * 1.38)
      ctx.stroke()
    }

    ctx.restore()
  }

  // Floating plasma mines (from Alien Saucers)
  for (let i = 0; i < mines.count; i++) {
    const m = mines.items[i]!
    const pulse = 1 + Math.sin(m.life * 14) * 0.18
    ctx.save()
    ctx.translate(m.x, m.y)
    ctx.strokeStyle = 'rgba(255, 184, 107, 0.75)'
    ctx.fillStyle = 'rgba(255, 92, 122, 0.35)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(0, 0, m.r * pulse, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#fde68a'
    ctx.beginPath()
    ctx.arc(0, 0, 4, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  // Sector Boss
  if (boss.active) {
    ctx.save()
    ctx.translate(boss.x, boss.y)
    const pulse = 1 + Math.sin(time * 5) * 0.03
    ctx.scale(pulse, pulse)
    const bIdx = boss.variant % atlas.bosses.length
    const sprite = boss.hitFlash > 0 ? atlas.bossesFlash[bIdx]! : atlas.bosses[bIdx]!
    const size = boss.r * 2.4
    ctx.drawImage(sprite, -size / 2, -size / 2, size, size)
    ctx.restore()
  }

  // Magnetic Aether Shards
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < shards.count; i++) {
    const sh = shards.items[i]!
    const pulse = 1 + Math.sin(sh.age * 8) * 0.15
    ctx.save()
    ctx.translate(sh.x, sh.y)
    ctx.rotate(sh.age * 2.5)
    ctx.scale(pulse, pulse)
    ctx.fillStyle = 'rgba(94, 231, 196, 0.35)'
    ctx.beginPath()
    ctx.arc(0, 0, 10, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#a7f3d0'
    ctx.beginPath()
    ctx.moveTo(0, -7)
    ctx.lineTo(5, 0)
    ctx.lineTo(0, 7)
    ctx.lineTo(-5, 0)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }
  ctx.restore()

  // Animated Power-up beacons (distinct octagonal halo + rotating ring + label)
  for (let i = 0; i < powerUps.count; i++) {
    const p = powerUps.items[i]!
    const meta = POWERUP_COLORS[p.kind]
    const pulse = 1 + Math.sin(p.age * 5.5) * 0.1
    const bob = Math.sin(p.age * 4) * 3
    ctx.save()
    ctx.translate(p.x, p.y + bob)
    ctx.fillStyle = meta.glow
    ctx.beginPath()
    ctx.arc(0, 0, p.r * 1.75 * pulse, 0, Math.PI * 2)
    ctx.fill()

    ctx.save()
    ctx.rotate(p.age * 1.8)
    ctx.strokeStyle = meta.color
    ctx.globalAlpha = 0.7
    ctx.lineWidth = 1.6
    ctx.setLineDash([7, 5])
    ctx.beginPath()
    ctx.arc(0, 0, p.r * 1.55, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()

    ctx.save()
    ctx.rotate(Math.sin(p.age * 3) * 0.1)
    ctx.scale(pulse, pulse)
    const icon = atlas.powerUps[p.kind]
    ctx.drawImage(icon, -21, -21, 42, 42)
    ctx.restore()

    ctx.font = '900 9px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    ctx.fillStyle = meta.color
    ctx.fillText(meta.label, 0, p.r + 7)
    ctx.restore()
  }

  // Additive glow pass for shots, enemy bolts, shockwaves, and sparks
  const trail = TRAIL_COLORS[trailColor]
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'

  for (let i = 0; i < shots.count; i++) {
    const shot = shots.items[i]!
    if (shot.weapon === 'heavy') {
      ctx.fillStyle = trail.secondary
      ctx.globalAlpha = 0.4
      ctx.beginPath()
      ctx.arc(shot.x, shot.y, 9, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = trail.primary
      ctx.globalAlpha = 0.85
      ctx.fillRect(shot.x - 16, shot.y - 4, 22, 8)
      ctx.fillStyle = '#ffffff'
      ctx.globalAlpha = 1
      ctx.beginPath()
      ctx.arc(shot.x + 2, shot.y, 4, 0, Math.PI * 2)
      ctx.fill()
    } else if (shot.weapon === 'needle') {
      ctx.fillStyle = trail.secondary
      ctx.globalAlpha = 0.4
      ctx.fillRect(shot.x - 20, shot.y - 2.5, 40, 5)
      ctx.fillStyle = '#ffffff'
      ctx.globalAlpha = 1
      ctx.fillRect(shot.x - 15, shot.y - 1, 32, 2)
    } else if (shot.weapon === 'spread') {
      ctx.save()
      ctx.translate(shot.x, shot.y)
      ctx.rotate(Math.atan2(shot.vy, shot.vx))
      ctx.fillStyle = trail.secondary
      ctx.globalAlpha = 0.45
      ctx.beginPath()
      ctx.moveTo(12, 0)
      ctx.lineTo(-8, -6)
      ctx.lineTo(-4, 0)
      ctx.lineTo(-8, 6)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.globalAlpha = 1
      ctx.beginPath()
      ctx.moveTo(9, 0)
      ctx.lineTo(-4, -3)
      ctx.lineTo(-4, 3)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    } else {
      ctx.fillStyle = trail.secondary
      ctx.globalAlpha = 0.35
      ctx.fillRect(shot.x - 14, shot.y - 4, 28, 8)
      ctx.fillStyle = trail.primary
      ctx.globalAlpha = 0.82
      ctx.fillRect(shot.x - 10, shot.y - 1.8, 20, 3.6)
      ctx.fillStyle = '#ffffff'
      ctx.globalAlpha = 1
      ctx.fillRect(shot.x - 4, shot.y - 0.9, 13, 1.8)
    }
  }

  for (let i = 0; i < bolts.count; i++) {
    const b = bolts.items[i]!
    ctx.fillStyle = 'rgba(192, 132, 252, 0.45)'
    ctx.beginPath()
    ctx.arc(b.x, b.y, b.r * 2.1, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#f5d0fe'
    ctx.beginPath()
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2)
    ctx.fill()
  }

  for (let i = 0; i < shockwaves.count; i++) {
    const sw = shockwaves.items[i]!
    const alpha = Math.max(0, sw.life / sw.maxLife)
    ctx.strokeStyle = sw.color
    ctx.globalAlpha = alpha * 0.8
    ctx.lineWidth = 3 * alpha + 1
    ctx.beginPath()
    ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2)
    ctx.stroke()
  }

  for (let i = 0; i < sparks.count; i++) {
    const spark = sparks.items[i]!
    const alpha = Math.max(0, Math.min(spark.life / spark.maxLife, 1))
    ctx.fillStyle = spark.color
    ctx.globalAlpha = alpha
    ctx.fillRect(spark.x - spark.size * 0.5, spark.y - spark.size * 0.5, spark.size, spark.size)
  }
  ctx.restore()

  // Tumbling debris shards
  for (let i = 0; i < debris.count; i++) {
    const d = debris.items[i]!
    const alpha = Math.max(0, Math.min(1, d.life / d.maxLife))
    ctx.save()
    ctx.translate(d.x, d.y)
    ctx.rotate(d.angle)
    ctx.globalAlpha = alpha
    ctx.fillStyle = d.color
    ctx.beginPath()
    ctx.moveTo(d.size, 0)
    ctx.lineTo(-d.size * 0.7, -d.size * 0.65)
    ctx.lineTo(-d.size * 0.4, d.size * 0.75)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }
  ctx.globalAlpha = 1

  // Dash ghost afterimages
  for (let i = 0; i < afterimages.count; i++) {
    const a = afterimages.items[i]!
    ctx.save()
    ctx.translate(a.x, a.y)
    ctx.rotate(a.tilt)
    ctx.globalAlpha = (a.life / a.maxLife) * 0.35
    ctx.drawImage(atlas.ships[shipSkin], -28, -21, 56, 42)
    ctx.restore()
  }
  ctx.globalAlpha = 1

  // Player ship sprite + banking squash + firing recoil + muzzle flash + trail color
  const shipScale = hangarPreview ? 2.25 : 1
  const blink = !hangarPreview && ship.invulnerable > 0 && ship.dashActive <= 0 && Math.floor(time * 12) % 2 === 0

  if (hangarPreview) {
    // Rotating Hangar dock reticle behind ship
    ctx.save()
    ctx.translate(ship.x, ship.y)
    ctx.strokeStyle = 'rgba(94, 231, 196, 0.2)'
    ctx.lineWidth = 2
    ctx.setLineDash([12, 10])
    ctx.rotate(time * 0.4)
    ctx.beginPath()
    ctx.arc(0, 0, 92, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }

  if (!blink) {
    ctx.save()
    ctx.translate(ship.x - ship.recoil * 5, ship.y)
    ctx.rotate(ship.tilt)
    const squashY = 1 - Math.abs(ship.tilt) * 0.45
    ctx.scale(shipScale, shipScale * squashY)

    const flameLen = (ship.dashActive > 0 ? 28 : 15) + Math.sin(time * 48) * 4
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    for (const ey of [-5.5, 5.5]) {
      const flameGrad = ctx.createLinearGradient(-18, ey, -18 - flameLen, ey)
      flameGrad.addColorStop(0, trail.primary)
      flameGrad.addColorStop(0.5, trail.secondary)
      flameGrad.addColorStop(1, 'transparent')
      ctx.fillStyle = flameGrad
      ctx.beginPath()
      ctx.moveTo(-18, ey - 3)
      ctx.lineTo(-18 - flameLen, ey)
      ctx.lineTo(-18, ey + 3)
      ctx.closePath()
      ctx.fill()
    }
    if (ship.muzzleFlash > 0) {
      const f = ship.muzzleFlash / 0.07
      ctx.fillStyle = trail.primary
      if (shipSkin === 'vanguard' || shipSkin === 'titan') {
        ctx.beginPath()
        ctx.arc(24, 0, 12 * f, 0, Math.PI * 2)
        ctx.fill()
      } else if (shipSkin === 'phantom' || shipSkin === 'spectre') {
        ctx.beginPath()
        ctx.moveTo(42 * f + 18, 0)
        ctx.lineTo(22, -4 * f)
        ctx.lineTo(22, 4 * f)
        ctx.closePath()
        ctx.fill()
      } else if (shipSkin === 'nova' || shipSkin === 'solaris') {
        for (const dy of [-8, 0, 8]) {
          ctx.beginPath()
          ctx.arc(24, dy, 5.5 * f, 0, Math.PI * 2)
          ctx.fill()
        }
      } else {
        ctx.beginPath()
        ctx.arc(24, -6, 5 * f, 0, Math.PI * 2)
        ctx.arc(24, 6, 5 * f, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    ctx.restore()

    if (ship.dashActive > 0) {
      ctx.strokeStyle = trail.primary
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(0, 0, 29, 0, Math.PI * 2)
      ctx.stroke()
    }

    if (ship.shield) {
      const shieldR = 31 + Math.sin(time * 8) * 1.5
      ctx.strokeStyle = 'rgba(96, 165, 250, 0.88)'
      ctx.fillStyle = 'rgba(96, 165, 250, 0.14)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(0, 0, shieldR, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.save()
      ctx.rotate(time * 2.4)
      ctx.strokeStyle = 'rgba(191, 219, 254, 0.7)'
      ctx.lineWidth = 1.5
      ctx.setLineDash([10, 8])
      ctx.beginPath()
      ctx.arc(0, 0, shieldR + 4, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    }

    ctx.drawImage(atlas.ships[shipSkin], -28, -21, 56, 42)
    ctx.restore()
  }

  // Edge warp-in warning indicators
  for (let i = 0; i < spawnWarnings.count; i++) {
    const w = spawnWarnings.items[i]!
    const pulse = 0.45 + 0.55 * Math.abs(Math.sin(w.timer * 24))
    const color = w.kind === 'boss' ? '#ff5c7a' : w.kind === 'sentinel' ? '#ffb86b' : '#fb7185'
    const wx = width - 22
    ctx.save()
    ctx.globalAlpha = pulse
    ctx.strokeStyle = color
    ctx.fillStyle = color
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.moveTo(wx - 10, w.y)
    ctx.lineTo(wx + 2, w.y - 8)
    ctx.lineTo(wx + 2, w.y + 8)
    ctx.closePath()
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(wx + 8, w.y - 12)
    ctx.lineTo(wx + 8, w.y + 12)
    ctx.stroke()
    ctx.font = '900 10px system-ui, sans-serif'
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    ctx.fillText(w.kind === 'boss' ? 'BOSS' : '!', wx - 16, w.y)
    ctx.restore()
  }

  // Floating score / status popups
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (let i = 0; i < popups.count; i++) {
    const p = popups.items[i]!
    const alpha = Math.max(0, Math.min(1, p.life / p.maxLife))
    ctx.globalAlpha = alpha
    ctx.font = `900 ${Math.round(13 * p.scale)}px system-ui, sans-serif`
    ctx.fillStyle = p.color
    ctx.fillText(p.text, p.x, p.y)
  }
  ctx.globalAlpha = 1

  // Layer 4 (1.65x): Foreground fast space dust for 3D depth
  ctx.fillStyle = 'rgba(200, 225, 255, 0.22)'
  for (let i = 0; i < 14; i++) {
    const fx = (((width * ((i * 0.17) % 1) - time * (160 + (i % 3) * 45)) % width) + width) % width
    const fy = height * ((i * 0.29 + 0.07) % 1)
    ctx.fillRect(fx, fy, dashBoost ? 14 : 3.5, 1.5)
  }

  ctx.restore()

  if (playing) drawControls(ctx, input, showTouches)
}

function drawControls(ctx: CanvasRenderingContext2D, input: Input, showTouches: boolean): void {
  const stick = input.stickFinger()
  if (input.joystickMode === 'fixed' || stick) {
    const origin = stick ? { x: stick.startX, y: stick.startY } : input.fixedStickOrigin()
    ctx.strokeStyle = 'rgba(94, 231, 196, 0.24)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(origin.x, origin.y, STICK_RADIUS, 0, Math.PI * 2)
    ctx.stroke()

    const direction = input.stick()
    ctx.fillStyle = stick ? 'rgba(94, 231, 196, 0.55)' : 'rgba(255, 255, 255, 0.14)'
    ctx.beginPath()
    ctx.arc(
      origin.x + direction.x * STICK_RADIUS,
      origin.y + direction.y * STICK_RADIUS,
      20,
      0,
      Math.PI * 2,
    )
    ctx.fill()
  }

  if (!showTouches) return
  ctx.font = '600 12px system-ui, sans-serif'
  ctx.textAlign = 'center'
  for (const finger of input.fingers.values()) {
    ctx.strokeStyle = finger.role === 'stick' ? '#5ee7c4' : '#ffb86b'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.arc(finger.x, finger.y, 32, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = '#e8ecf6'
    ctx.fillText(`#${finger.id}`, finger.x, finger.y - 40)
  }
}
