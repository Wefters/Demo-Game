/**
 * Particle, debris, shockwave, afterimage, and floating text FX helpers.
 */

import type { Afterimage, Debris, FloatingText, Shockwave, Spark } from '../../types'
import type { Pool } from '../pool'

export interface FxPools {
  sparks: Pool<Spark>
  debris: Pool<Debris>
  afterimages: Pool<Afterimage>
  shockwaves: Pool<Shockwave>
  popups: Pool<FloatingText>
}

export function emitSpark(
  sparks: Pool<Spark>,
  x: number,
  y: number,
  vx: number,
  vy: number,
  life: number,
  color: string,
  size: number,
): void {
  const sp = sparks.acquire()
  if (!sp) return
  sp.x = x
  sp.y = y
  sp.vx = vx
  sp.vy = vy
  sp.life = life
  sp.maxLife = life
  sp.color = color
  sp.size = size
}

export function emitBurst(sparks: Pool<Spark>, x: number, y: number, count: number, color: string): void {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2
    const speed = 50 + Math.random() * 190
    emitSpark(
      sparks,
      x,
      y,
      Math.cos(angle) * speed,
      Math.sin(angle) * speed,
      0.3 + Math.random() * 0.3,
      color,
      2 + Math.random() * 2.5,
    )
  }
}

export function spawnDebris(debris: Pool<Debris>, x: number, y: number, count: number, color: string): void {
  for (let i = 0; i < count; i++) {
    const d = debris.acquire()
    if (!d) return
    const angle = Math.random() * Math.PI * 2
    const speed = 50 + Math.random() * 140
    d.x = x
    d.y = y
    d.vx = Math.cos(angle) * speed
    d.vy = Math.sin(angle) * speed
    d.angle = Math.random() * Math.PI * 2
    d.spin = (Math.random() - 0.5) * 14
    d.size = 4 + Math.random() * 5
    d.color = color
    d.life = 0.55 + Math.random() * 0.35
    d.maxLife = d.life
  }
}

export function emitShockwave(shockwaves: Pool<Shockwave>, x: number, y: number, maxR: number, color: string): void {
  const sw = shockwaves.acquire()
  if (!sw) return
  sw.x = x
  sw.y = y
  sw.r = 8
  sw.maxR = maxR
  sw.life = 0.38
  sw.maxLife = 0.38
  sw.color = color
}

export function emitPopup(
  popups: Pool<FloatingText>,
  x: number,
  y: number,
  text: string,
  color: string,
  scale = 1,
): void {
  const p = popups.acquire()
  if (!p) return
  p.x = x
  p.y = y
  p.vy = -44
  p.text = text
  p.color = color
  p.life = 0.85
  p.maxLife = 0.85
  p.scale = scale
}

export function stepFxPools(dt: number, fx: FxPools): void {
  for (let i = fx.sparks.count - 1; i >= 0; i--) {
    const s = fx.sparks.items[i]!
    s.x += s.vx * dt
    s.y += s.vy * dt
    s.life -= dt
    if (s.life <= 0) fx.sparks.release(i)
  }
  for (let i = fx.debris.count - 1; i >= 0; i--) {
    const d = fx.debris.items[i]!
    d.x += d.vx * dt
    d.y += d.vy * dt
    d.vx *= 1 - Math.min(1, dt * 1.8)
    d.vy *= 1 - Math.min(1, dt * 1.8)
    d.angle += d.spin * dt
    d.life -= dt
    if (d.life <= 0) fx.debris.release(i)
  }
  for (let i = fx.afterimages.count - 1; i >= 0; i--) {
    const a = fx.afterimages.items[i]!
    a.life -= dt
    if (a.life <= 0) fx.afterimages.release(i)
  }
  for (let i = fx.shockwaves.count - 1; i >= 0; i--) {
    const sw = fx.shockwaves.items[i]!
    sw.life -= dt
    const t = 1 - Math.max(0, sw.life / sw.maxLife)
    sw.r = 8 + (sw.maxR - 8) * (1 - (1 - t) * (1 - t))
    if (sw.life <= 0) fx.shockwaves.release(i)
  }
  for (let i = fx.popups.count - 1; i >= 0; i--) {
    const p = fx.popups.items[i]!
    p.y += p.vy * dt
    p.life -= dt
    if (p.life <= 0) fx.popups.release(i)
  }
}
