/**
 * Multitouch + keyboard input:
 * - Touch: left half is a floating or fixed virtual joystick; right half fires (double-tap triggers dash).
 * - Keyboard: WASD / Arrow keys steer, Space fires, Shift dashes, Escape / P pauses.
 */

import type { Insets, JoystickMode } from '../types'

/** One finger (or the mouse) on the playfield, in CSS pixels. */
export interface Finger {
  id: number
  x: number
  y: number
  startX: number
  startY: number
  role: 'stick' | 'fire'
}

/** Radius of the joystick, in CSS pixels. */
export const STICK_RADIUS = 48
const DOUBLE_TAP_MS = 260
const STICK_DEADZONE = 0.08

export class Input {
  readonly fingers = new Map<number, Finger>()
  /** Most fingers down at once since the game started. */
  maxFingers = 0
  joystickMode: JoystickMode = 'floating'
  autoFire = false

  private stickId: number | null = null
  private keys = new Set<string>()
  private lastFireTapAt = 0
  private dashQueued = false
  private insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 }
  private viewHeight = 0

  constructor(
    private readonly surface: HTMLElement,
    private readonly onPauseKey?: () => void,
  ) {
    surface.addEventListener('pointerdown', this.down)
    surface.addEventListener('pointermove', this.move)
    surface.addEventListener('pointerup', this.up)
    surface.addEventListener('pointercancel', this.up)
    surface.addEventListener('lostpointercapture', this.up)
    window.addEventListener('keydown', this.keyDown)
    window.addEventListener('keyup', this.keyUp)
  }

  setLayout(height: number, insets: Insets): void {
    this.viewHeight = height
    this.insets = insets
  }

  /** Fixed joystick anchor center in CSS pixels. */
  fixedStickOrigin(): { x: number; y: number } {
    return {
      x: this.insets.left + 96,
      y: Math.max(this.insets.top + 96, this.viewHeight - this.insets.bottom - 96),
    }
  }

  /** Combined joystick + keyboard direction, each axis clamped to -1..1. */
  stick(): { x: number; y: number } {
    let kx = 0
    let ky = 0
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) kx -= 1
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) kx += 1
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) ky -= 1
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) ky += 1
    if (kx !== 0 && ky !== 0) {
      const inv = 1 / Math.SQRT2
      kx *= inv
      ky *= inv
    }

    const finger = this.stickId === null ? undefined : this.fingers.get(this.stickId)
    if (!finger) return { x: kx, y: ky }

    const dx = finger.x - finger.startX
    const dy = finger.y - finger.startY
    const length = Math.hypot(dx, dy)
    if (length < STICK_RADIUS * STICK_DEADZONE) return { x: kx, y: ky }
    const scale = length > STICK_RADIUS ? STICK_RADIUS / length : 1
    const tx = (dx * scale) / STICK_RADIUS
    const ty = (dy * scale) / STICK_RADIUS

    return {
      x: Math.max(-1, Math.min(1, tx + kx)),
      y: Math.max(-1, Math.min(1, ty + ky)),
    }
  }

  /** Whether firing is active (right-side finger, Space key, or auto-fire). */
  firing(): boolean {
    if (this.autoFire || this.keys.has('Space')) return true
    for (const finger of this.fingers.values()) if (finger.role === 'fire') return true
    return false
  }

  /** Consumes a queued dash trigger (Shift key, right-side double-tap, or HUD button). */
  consumeDash(): boolean {
    if (!this.dashQueued) return false
    this.dashQueued = false
    return true
  }

  triggerDash(): void {
    this.dashQueued = true
  }

  /** The joystick finger, for drawing. */
  stickFinger(): Finger | undefined {
    return this.stickId === null ? undefined : this.fingers.get(this.stickId)
  }

  /** Forgets every finger and held key, when the game pauses. */
  clear(): void {
    this.fingers.clear()
    this.keys.clear()
    this.stickId = null
    this.dashQueued = false
  }

  private down = (event: PointerEvent) => {
    event.preventDefault()
    this.surface.setPointerCapture?.(event.pointerId)
    const left = event.clientX < window.innerWidth / 2
    const role = left && this.stickId === null ? 'stick' : 'fire'
    let startX = event.clientX
    let startY = event.clientY
    if (role === 'stick') {
      this.stickId = event.pointerId
      if (this.joystickMode === 'fixed') {
        const origin = this.fixedStickOrigin()
        startX = origin.x
        startY = origin.y
      }
    } else {
      const now = performance.now()
      if (now - this.lastFireTapAt <= DOUBLE_TAP_MS) {
        this.dashQueued = true
        this.lastFireTapAt = 0
      } else {
        this.lastFireTapAt = now
      }
    }
    this.fingers.set(event.pointerId, {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      startX,
      startY,
      role,
    })
    this.maxFingers = Math.max(this.maxFingers, this.fingers.size)
  }

  private move = (event: PointerEvent) => {
    const finger = this.fingers.get(event.pointerId)
    if (!finger) return
    event.preventDefault()
    finger.x = event.clientX
    finger.y = event.clientY
  }

  private up = (event: PointerEvent) => {
    if (!this.fingers.delete(event.pointerId)) return
    if (event.pointerId === this.stickId) this.stickId = null
  }

  private keyDown = (event: KeyboardEvent) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
    if (event.code === 'Escape' || event.code === 'KeyP') {
      if (!event.repeat) this.onPauseKey?.()
      return
    }
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
      if (!event.repeat) this.dashQueued = true
    }
    this.keys.add(event.code)
  }

  private keyUp = (event: KeyboardEvent) => {
    this.keys.delete(event.code)
  }
}
