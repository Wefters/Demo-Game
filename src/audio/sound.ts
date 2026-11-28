/**
 * Zero-asset Web Audio synthesizer:
 * - Pre-built white-noise buffer for punchy filtered explosions
 * - Pitch-escalating combo chimes, power-up arpeggios, EMP & shield SFX
 * - Dynamic multi-voice synthwave bass + arpeggio loop that intensifies with combo
 */

const STEP_SECONDS = 0.22
const BASS_LINE = [55, 55, 82.41, 55, 65.41, 55, 98, 73.42]
const ARP_LINE = [220, 261.63, 329.63, 392, 329.63, 261.63, 293.66, 392]

export class Sound {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private noiseBuffer: AudioBuffer | null = null
  private musicTimer: number | null = null
  private step = 0
  private nextStepAt = 0
  musicOn = true
  effectsOn = true
  comboLevel = 1

  /** Creates or resumes the audio context; call from a touch. */
  unlock(): void {
    if (!this.context) {
      this.context = new AudioContext()
      this.master = this.context.createGain()
      this.master.gain.value = 0.5
      this.master.connect(this.context.destination)
      this.noiseBuffer = this.buildNoiseBuffer(this.context)
    }
    void this.context.resume()
  }

  state(): string {
    return this.context?.state ?? 'not started'
  }

  suspend(): void {
    void this.context?.suspend()
  }

  resume(): void {
    void this.context?.resume()
  }

  startMusic(): void {
    if (this.musicTimer !== null || !this.context) return
    this.nextStepAt = this.context.currentTime + 0.05
    this.musicTimer = window.setInterval(() => this.scheduleMusic(), 45)
  }

  stopMusic(): void {
    if (this.musicTimer !== null) window.clearInterval(this.musicTimer)
    this.musicTimer = null
  }

  shoot(rapid = false): void {
    this.blip('square', rapid ? 1040 : 880, rapid ? 520 : 440, 0.055, 0.07)
  }

  hit(): void {
    this.blip('triangle', 320, 75, 0.14, 0.2)
  }

  explosion(big = false): void {
    if (!this.effectsOn || !this.context || !this.master || !this.noiseBuffer) return
    const now = this.context.currentTime
    const dur = big ? 0.38 : 0.22
    const src = this.context.createBufferSource()
    src.buffer = this.noiseBuffer

    const filter = this.context.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(big ? 950 : 1400, now)
    filter.frequency.exponentialRampToValueAtTime(110, now + dur)

    const gain = this.context.createGain()
    gain.gain.setValueAtTime(big ? 0.35 : 0.22, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur)

    src.connect(filter).connect(gain).connect(this.master)
    src.start(now)
    src.stop(now + dur + 0.02)
  }

  comboHit(multiplier: number): void {
    if (!this.effectsOn || !this.context) return
    const base = 440 + Math.min(multiplier, 5) * 90
    this.tone('sine', base, base * 1.25, this.context.currentTime, 0.09, 0.09)
  }

  powerUp(): void {
    if (!this.effectsOn || !this.context) return
    const now = this.context.currentTime
    this.tone('triangle', 440, 440, now, 0.08, 0.14)
    this.tone('triangle', 554.37, 554.37, now + 0.06, 0.08, 0.14)
    this.tone('triangle', 659.25, 880, now + 0.12, 0.14, 0.16)
  }

  shieldBreak(): void {
    this.blip('sawtooth', 680, 120, 0.28, 0.22)
  }

  emp(): void {
    this.blip('sine', 960, 48, 0.42, 0.28)
    this.explosion(true)
  }

  bossWarning(): void {
    if (!this.effectsOn || !this.context) return
    const now = this.context.currentTime
    this.tone('sawtooth', 180, 320, now, 0.22, 0.16)
    this.tone('sawtooth', 180, 320, now + 0.28, 0.22, 0.16)
  }

  dash(): void {
    this.blip('sine', 240, 760, 0.14, 0.16)
  }

  shard(): void {
    this.blip('sine', 740, 1180, 0.08, 0.1)
  }

  lose(): void {
    this.blip('sawtooth', 220, 40, 0.5, 0.3)
    this.explosion(true)
  }

  private scheduleMusic(): void {
    const context = this.context
    if (!context || !this.master || context.state !== 'running') return
    while (this.nextStepAt < context.currentTime + 0.2) {
      if (this.musicOn) {
        const idx = this.step % BASS_LINE.length
        const bass = BASS_LINE[idx] ?? 55
        this.tone('triangle', bass, bass, this.nextStepAt, STEP_SECONDS * 0.9, 0.12)
        if (this.comboLevel >= 2 && this.step % 2 === 0) {
          const arp = ARP_LINE[idx] ?? 220
          this.tone('sine', arp, arp, this.nextStepAt, STEP_SECONDS * 0.5, 0.045)
        }
      }
      this.step += 1
      this.nextStepAt += STEP_SECONDS
    }
  }

  private buildNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.5)
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
    return buffer
  }

  private blip(
    type: OscillatorType,
    from: number,
    to: number,
    seconds: number,
    volume: number,
  ): void {
    if (!this.effectsOn || !this.context) return
    this.tone(type, from, to, this.context.currentTime, seconds, volume)
  }

  private tone(
    type: OscillatorType,
    from: number,
    to: number,
    at: number,
    seconds: number,
    volume: number,
  ): void {
    const context = this.context
    if (!context || !this.master) return
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = type
    oscillator.frequency.setValueAtTime(from, at)
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(to, 1), at + seconds)
    gain.gain.setValueAtTime(volume, at)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds)
    oscillator.connect(gain).connect(this.master)
    oscillator.start(at)
    oscillator.stop(at + seconds + 0.02)
  }
}
