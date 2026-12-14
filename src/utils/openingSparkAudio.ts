/**
 * Lightweight Web Audio synthesizer producing delicate spark crackles and
 * crystalline micro-shimmers strictly while MAGIC HAND is being handwritten
 * on the opening screen. Does not touch or interfere with swipe audio.
 */
const SHIMMER_FREQS = [1760, 2093, 2349, 2637, 3136, 3520]

export class OpeningSparkAudio {
  private ctx: AudioContext | null = null
  private noiseBuffer: AudioBuffer | null = null
  private masterGain: GainNode | null = null
  private disposed = false
  private lastSparkMs = 0
  private sparkCounter = 0

  private readonly handleUnlock = () => {
    if (this.disposed || !this.ctx) return
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {
        // Ignore browser autoplay block silently
      })
    }
  }

  public init(): void {
    if (this.disposed || this.ctx || typeof window === 'undefined') return

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext
    if (!AudioCtx) return

    try {
      const ctx = new AudioCtx()
      const master = ctx.createGain()
      master.gain.value = 0.75
      master.connect(ctx.destination)

      // Pre-build a tiny 60ms white noise buffer reused by all spark crackles
      const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * 0.06))
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate)
      const data = buffer.getChannelData(0)
      for (let i = 0; i < sampleCount; i++) {
        data[i] = Math.random() * 2 - 1
      }

      this.ctx = ctx
      this.masterGain = master
      this.noiseBuffer = buffer

      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {
          // Wait quietly for first user interaction if autoplay is restricted
        })
      }

      window.addEventListener('pointerdown', this.handleUnlock, { passive: true })
      window.addEventListener('touchstart', this.handleUnlock, { passive: true })
      window.addEventListener('keydown', this.handleUnlock, { passive: true })
    } catch {
      // Web Audio unavailable
    }
  }

  public get isRunning(): boolean {
    return Boolean(!this.disposed && this.ctx && this.ctx.state === 'running')
  }

  /**
   * Emits a subtle, soft spark crackle + occasional crystalline micro-chime
   * synchronized with the moving invisible pen nib.
   */
  public emitSpark(): void {
    if (this.disposed || !this.ctx || !this.masterGain || !this.noiseBuffer) {
      return
    }
    if (this.ctx.state !== 'running') {
      // Never queue delayed sounds while suspended
      return
    }

    const nowMs = performance.now()
    if (nowMs - this.lastSparkMs < 42) return
    this.lastSparkMs = nowMs
    this.sparkCounter++

    const t = this.ctx.currentTime

    // 1) Delicate airy spark crackle burst
    const noise = this.ctx.createBufferSource()
    noise.buffer = this.noiseBuffer

    const filter = this.ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(3600 + Math.random() * 2600, t)
    filter.Q.setValueAtTime(3.2, t)

    const crackleGain = this.ctx.createGain()
    const cracklePeak = 0.028 + Math.random() * 0.02
    crackleGain.gain.setValueAtTime(0.0001, t)
    crackleGain.gain.linearRampToValueAtTime(cracklePeak, t + 0.003)
    crackleGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.036)

    noise.connect(filter)
    filter.connect(crackleGain)
    crackleGain.connect(this.masterGain)

    noise.start(t)
    noise.stop(t + 0.04)

    // 2) Soft crystalline glint overtone every ~2 sparks
    if (this.sparkCounter % 2 === 1) {
      const osc = this.ctx.createOscillator()
      osc.type = 'sine'
      const freq =
        SHIMMER_FREQS[(this.sparkCounter + Math.floor(Math.random() * 2)) % SHIMMER_FREQS.length]
      osc.frequency.setValueAtTime(freq, t)

      const shimmerGain = this.ctx.createGain()
      shimmerGain.gain.setValueAtTime(0.0001, t)
      shimmerGain.gain.linearRampToValueAtTime(0.018, t + 0.004)
      shimmerGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.075)

      osc.connect(shimmerGain)
      shimmerGain.connect(this.masterGain)

      osc.start(t)
      osc.stop(t + 0.08)
    }
  }

  public dispose(): void {
    if (this.disposed) return
    this.disposed = true

    if (typeof window !== 'undefined') {
      window.removeEventListener('pointerdown', this.handleUnlock)
      window.removeEventListener('touchstart', this.handleUnlock)
      window.removeEventListener('keydown', this.handleUnlock)
    }

    if (this.ctx) {
      const ctx = this.ctx
      this.ctx = null
      this.masterGain = null
      this.noiseBuffer = null
      ctx.close().catch(() => {
        // Ignore close error
      })
    }
  }
}
