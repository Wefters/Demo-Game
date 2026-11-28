/**
 * Sound made with Web Audio, without any files: short effects and a looping bass line. The context starts
 * on the first touch, as browsers require; in the app `audio.autoplay` (on in the game profile) lets it
 * start earlier. It is suspended while the game is paused or the app is in the background.
 */

const STEP_SECONDS = 0.25
const BASS_LINE = [55, 55, 82.41, 55, 65.41, 55, 98, 73.42]

export class Sound {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private musicTimer: number | null = null
  private step = 0
  private nextStepAt = 0
  musicOn = true
  effectsOn = true

  /** Creates or resumes the audio context; call from a touch. */
  unlock(): void {
    if (!this.context) {
      this.context = new AudioContext()
      this.master = this.context.createGain()
      this.master.gain.value = 0.5
      this.master.connect(this.context.destination)
    }
    void this.context.resume()
  }

  /** The context's state, for the test panel. */
  state(): string {
    return this.context?.state ?? 'not started'
  }

  /** Pauses all sound. */
  suspend(): void {
    void this.context?.suspend()
  }

  /** Resumes sound after a pause. */
  resume(): void {
    void this.context?.resume()
  }

  startMusic(): void {
    if (this.musicTimer !== null || !this.context) return
    this.nextStepAt = this.context.currentTime + 0.05
    this.musicTimer = window.setInterval(() => this.scheduleMusic(), 50)
  }

  stopMusic(): void {
    if (this.musicTimer !== null) window.clearInterval(this.musicTimer)
    this.musicTimer = null
  }

  shoot(): void {
    this.blip('square', 880, 440, 0.06, 0.08)
  }

  hit(): void {
    this.blip('triangle', 300, 60, 0.18, 0.25)
  }

  lose(): void {
    this.blip('sawtooth', 220, 40, 0.5, 0.3)
  }

  /** Schedules the bass line a little ahead, so timers that run late don't stutter. */
  private scheduleMusic(): void {
    const context = this.context
    if (!context || !this.master || context.state !== 'running') return
    while (this.nextStepAt < context.currentTime + 0.2) {
      if (this.musicOn) {
        const frequency = BASS_LINE[this.step % BASS_LINE.length] ?? 55
        this.tone('triangle', frequency, frequency, this.nextStepAt, STEP_SECONDS * 0.9, 0.12)
      }
      this.step += 1
      this.nextStepAt += STEP_SECONDS
    }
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
