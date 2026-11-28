/**
 * Multitouch input with pointer events: a finger on the left half is a joystick that appears where it
 * lands, fingers on the right half fire. Every finger is tracked by its own `pointerId`, so moving and
 * firing work at the same time, and the debug overlay can show each one.
 */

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
export const STICK_RADIUS = 56

export class Input {
  readonly fingers = new Map<number, Finger>()
  /** Most fingers down at once since the game started. */
  maxFingers = 0
  private stickId: number | null = null

  constructor(private readonly surface: HTMLElement) {
    surface.addEventListener('pointerdown', this.down)
    surface.addEventListener('pointermove', this.move)
    surface.addEventListener('pointerup', this.up)
    surface.addEventListener('pointercancel', this.up)
    surface.addEventListener('lostpointercapture', this.up)
  }

  /** The joystick's direction, each axis from -1 to 1, or zero without a joystick finger. */
  stick(): { x: number; y: number } {
    const finger = this.stickId === null ? undefined : this.fingers.get(this.stickId)
    if (!finger) return { x: 0, y: 0 }
    const dx = finger.x - finger.startX
    const dy = finger.y - finger.startY
    const length = Math.hypot(dx, dy)
    const scale = length > STICK_RADIUS ? STICK_RADIUS / length : 1
    return { x: (dx * scale) / STICK_RADIUS, y: (dy * scale) / STICK_RADIUS }
  }

  /** Whether any finger is on the fire side. */
  firing(): boolean {
    for (const finger of this.fingers.values()) if (finger.role === 'fire') return true
    return false
  }

  /** The joystick finger, for drawing. */
  stickFinger(): Finger | undefined {
    return this.stickId === null ? undefined : this.fingers.get(this.stickId)
  }

  /** Forgets every finger, when the game pauses. */
  clear(): void {
    this.fingers.clear()
    this.stickId = null
  }

  private down = (event: PointerEvent) => {
    event.preventDefault()
    this.surface.setPointerCapture?.(event.pointerId)
    const left = event.clientX < window.innerWidth / 2
    const role = left && this.stickId === null ? 'stick' : 'fire'
    if (role === 'stick') this.stickId = event.pointerId
    this.fingers.set(event.pointerId, {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      startX: event.clientX,
      startY: event.clientY,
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
}
