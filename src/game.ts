/**
 * Drift: steer a ship with the left thumb, fire with the right, and break up the rocks drifting in from
 * the right before they hit you. Three lives; the rocks come faster as the score grows.
 */

import { STICK_RADIUS, type Input } from './input'
import type { Sound } from './sound'

interface Rock {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  spin: number
  angle: number
}

interface Shot {
  x: number
  y: number
}

interface Spark {
  x: number
  y: number
  vx: number
  vy: number
  life: number
}

/** The safe area, in CSS pixels: the playfield stays clear of the notch and home indicator. */
export interface Insets {
  top: number
  right: number
  bottom: number
  left: number
}

const SHIP_SPEED = 360
const SHOT_SPEED = 720
const FIRE_INTERVAL = 0.14
const START_LIVES = 3

export interface GameEvents {
  /** A rock hit the ship. */
  onHit(livesLeft: number): void
  /** A shot broke a rock. */
  onScore(score: number): void
  /** The last life is gone. */
  onGameOver(score: number): void
}

export class Game {
  score = 0
  lives = START_LIVES
  showTouches = true
  private ship = { x: 0, y: 0, invulnerable: 0 }
  private rocks: Rock[] = []
  private shots: Shot[] = []
  private sparks: Spark[] = []
  private spawnTimer = 0
  private fireTimer = 0
  private width = 0
  private height = 0
  private stars: { x: number; y: number; z: number }[] = []

  constructor(
    private readonly context: CanvasRenderingContext2D,
    private readonly input: Input,
    private readonly sound: Sound,
    private readonly events: GameEvents,
    private insets: Insets,
  ) {
    for (let i = 0; i < 90; i++) {
      this.stars.push({ x: Math.random(), y: Math.random(), z: 0.2 + Math.random() * 0.8 })
    }
  }

  /** Sizes the playfield to the canvas, in CSS pixels. */
  resize(width: number, height: number, insets: Insets): void {
    this.width = width
    this.height = height
    this.insets = insets
    if (this.ship.x === 0) this.reset()
    this.ship.x = clamp(this.ship.x, this.left(), this.right())
    this.ship.y = clamp(this.ship.y, this.top(), this.bottom())
  }

  reset(): void {
    this.score = 0
    this.lives = START_LIVES
    this.rocks = []
    this.shots = []
    this.sparks = []
    this.spawnTimer = 0.6
    this.ship = { x: this.left() + 80, y: this.height / 2, invulnerable: 1.5 }
  }

  /** Advances the game by `dt` seconds. */
  update(dt: number): void {
    const stick = this.input.stick()
    this.ship.x = clamp(this.ship.x + stick.x * SHIP_SPEED * dt, this.left(), this.right())
    this.ship.y = clamp(this.ship.y + stick.y * SHIP_SPEED * dt, this.top(), this.bottom())
    this.ship.invulnerable = Math.max(0, this.ship.invulnerable - dt)

    this.fireTimer -= dt
    if (this.input.firing() && this.fireTimer <= 0) {
      this.fireTimer = FIRE_INTERVAL
      this.shots.push({ x: this.ship.x + 18, y: this.ship.y })
      this.sound.shoot()
    }

    this.spawnTimer -= dt
    if (this.spawnTimer <= 0) {
      const pace = Math.min(1 + this.score / 40, 3)
      this.spawnTimer = (0.9 + Math.random() * 0.6) / pace
      const r = 14 + Math.random() * 22
      this.rocks.push({
        x: this.width + r,
        y: this.top() + Math.random() * (this.bottom() - this.top()),
        vx: -(90 + Math.random() * 110) * pace,
        vy: (Math.random() - 0.5) * 60,
        r,
        spin: (Math.random() - 0.5) * 3,
        angle: 0,
      })
    }

    for (const shot of this.shots) shot.x += SHOT_SPEED * dt
    this.shots = this.shots.filter((shot) => shot.x < this.width + 20)

    for (const rock of this.rocks) {
      rock.x += rock.vx * dt
      rock.y += rock.vy * dt
      rock.angle += rock.spin * dt
      if (rock.y < this.top() || rock.y > this.bottom()) rock.vy *= -1
    }

    for (const rock of this.rocks) {
      for (const shot of this.shots) {
        if (Math.hypot(rock.x - shot.x, rock.y - shot.y) < rock.r) {
          rock.r = 0
          shot.x = Infinity
          this.score += 1
          this.burst(rock.x, rock.y, 10)
          this.sound.hit()
          this.events.onScore(this.score)
          break
        }
      }
      if (
        rock.r > 0 &&
        this.ship.invulnerable === 0 &&
        Math.hypot(rock.x - this.ship.x, rock.y - this.ship.y) < rock.r + 12
      ) {
        rock.r = 0
        this.lives -= 1
        this.ship.invulnerable = 1.5
        this.burst(this.ship.x, this.ship.y, 24)
        this.sound.lose()
        this.events.onHit(this.lives)
        if (this.lives <= 0) this.events.onGameOver(this.score)
      }
    }
    this.rocks = this.rocks.filter((rock) => rock.r > 0 && rock.x > -60)

    for (const spark of this.sparks) {
      spark.x += spark.vx * dt
      spark.y += spark.vy * dt
      spark.life -= dt
    }
    this.sparks = this.sparks.filter((spark) => spark.life > 0)
  }

  /** Draws the playfield, and the fingers when `showTouches` is on. */
  draw(time: number, playing: boolean): void {
    const ctx = this.context
    ctx.fillStyle = '#0b0f1a'
    ctx.fillRect(0, 0, this.width, this.height)

    for (const star of this.stars) {
      const x =
        (((star.x * this.width - time * 40 * star.z) % this.width) + this.width) % this.width
      ctx.fillStyle = `rgba(200, 215, 255, ${star.z * 0.6})`
      ctx.fillRect(x, star.y * this.height, star.z * 2, star.z * 2)
    }

    ctx.strokeStyle = '#a7b4d6'
    ctx.lineWidth = 2
    for (const rock of this.rocks) {
      ctx.save()
      ctx.translate(rock.x, rock.y)
      ctx.rotate(rock.angle)
      ctx.beginPath()
      for (let i = 0; i < 7; i++) {
        const angle = (i / 7) * Math.PI * 2
        const r = rock.r * (i % 2 === 0 ? 1 : 0.78)
        ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r)
      }
      ctx.closePath()
      ctx.stroke()
      ctx.restore()
    }

    ctx.fillStyle = '#5ee7c4'
    for (const shot of this.shots) ctx.fillRect(shot.x - 6, shot.y - 1.5, 12, 3)

    for (const spark of this.sparks) {
      ctx.fillStyle = `rgba(255, 196, 120, ${Math.min(spark.life * 2, 1)})`
      ctx.fillRect(spark.x, spark.y, 3, 3)
    }

    const blink = this.ship.invulnerable > 0 && Math.floor(time * 10) % 2 === 0
    if (!blink) {
      ctx.fillStyle = '#e8ecf6'
      ctx.beginPath()
      ctx.moveTo(this.ship.x + 18, this.ship.y)
      ctx.lineTo(this.ship.x - 12, this.ship.y - 11)
      ctx.lineTo(this.ship.x - 6, this.ship.y)
      ctx.lineTo(this.ship.x - 12, this.ship.y + 11)
      ctx.closePath()
      ctx.fill()
    }

    if (playing) this.drawControls()
  }

  private drawControls(): void {
    const ctx = this.context
    const stick = this.input.stickFinger()
    if (stick) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(stick.startX, stick.startY, STICK_RADIUS, 0, Math.PI * 2)
      ctx.stroke()
      const direction = this.input.stick()
      ctx.fillStyle = 'rgba(94, 231, 196, 0.5)'
      ctx.beginPath()
      ctx.arc(
        stick.startX + direction.x * STICK_RADIUS,
        stick.startY + direction.y * STICK_RADIUS,
        22,
        0,
        Math.PI * 2,
      )
      ctx.fill()
    }
    if (!this.showTouches) return
    ctx.font = '600 12px system-ui, sans-serif'
    ctx.textAlign = 'center'
    for (const finger of this.input.fingers.values()) {
      ctx.strokeStyle = finger.role === 'stick' ? '#5ee7c4' : '#ffb86b'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(finger.x, finger.y, 34, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fillStyle = '#e8ecf6'
      ctx.fillText(`#${finger.id}`, finger.x, finger.y - 42)
    }
  }

  private burst(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2
      const speed = 60 + Math.random() * 200
      this.sparks.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.3 + Math.random() * 0.4,
      })
    }
  }

  private left(): number {
    return this.insets.left + 20
  }
  private right(): number {
    return this.width - this.insets.right - 20
  }
  private top(): number {
    return this.insets.top + 48
  }
  private bottom(): number {
    return this.height - this.insets.bottom - 20
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max))
}
