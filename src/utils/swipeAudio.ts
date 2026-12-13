export interface AudioElementLike {
  autoplay: boolean
  loop: boolean
  preload: string
  currentTime: number
  paused: boolean
  readyState: number
  networkState?: number
  error?: unknown
  load: () => void
  play: () => Promise<void> | void
  pause: () => void
  addEventListener: (
    type: string,
    listener: () => void,
    options?: boolean | { once?: boolean }
  ) => void
  removeEventListener: (type: string, listener: () => void) => void
}

export type AudioFactory = (src: string) => AudioElementLike

const NETWORK_LOADING = 2

/**
 * Manages audio playback strictly for the swipe-to-enter gesture & transition.
 * Eagerly initializes and preloads on app mount (with autoplay disabled) so
 * the very first swipe plays immediately without requiring a page refresh.
 */
export class SwipeAudioController {
  private audio: AudioElementLike | null = null
  private activeSwipe = false
  private disposed = false
  private waitingForReady = false
  private lastError: unknown = null
  private readonly src: string
  private readonly createAudio?: AudioFactory

  private readonly onEnded = () => {
    this.activeSwipe = false
    this.waitingForReady = false
  }

  private readonly onError = () => {
    const err = this.audio?.error ?? new Error('Audio element error')
    this.lastError = err
    this.activeSwipe = false
    this.waitingForReady = false
    console.error('[MagicHand Audio] Failed to load swipe audio:', err)
  }

  private readonly onCanPlay = () => {
    if (!this.waitingForReady) return
    this.waitingForReady = false
    if (!this.activeSwipe || this.disposed || !this.audio) return
    if (this.audio.paused) {
      this.invokePlay(this.audio)
    }
  }

  constructor(src: string, createAudio?: AudioFactory) {
    this.src = src
    this.createAudio = createAudio
  }

  private ensureAudio(): AudioElementLike | null {
    if (this.disposed) return null
    if (this.audio) return this.audio

    let instance: AudioElementLike | null = null
    if (this.createAudio) {
      instance = this.createAudio(this.src)
    } else if (typeof Audio !== 'undefined') {
      instance = new Audio(this.src)
    }
    if (!instance) return null

    instance.autoplay = false
    instance.loop = false
    instance.preload = 'auto'
    instance.addEventListener('ended', this.onEnded)
    instance.addEventListener('error', this.onError)
    instance.addEventListener('canplay', this.onCanPlay)
    this.audio = instance
    return instance
  }

  /**
   * Initializes and preloads the audio element when the application opens,
   * without triggering autoplay or restarting an in-flight download.
   */
  public init(): void {
    const audio = this.ensureAudio()
    if (!audio) return
    if (audio.readyState === 0 && audio.networkState !== NETWORK_LOADING) {
      try {
        audio.load()
      } catch (err) {
        this.lastError = err
        console.error('[MagicHand Audio] Audio preload error:', err)
      }
    }
  }

  /**
   * Ensures loading has started after an earlier silent interaction (such as
   * theme selection) on mobile browsers that defer background preloading.
   */
  public prepare(): void {
    this.init()
  }

  public get isReady(): boolean {
    return Boolean(this.audio && this.audio.readyState >= 2)
  }

  public get isPlaying(): boolean {
    return this.activeSwipe && Boolean(this.audio && !this.audio.paused)
  }

  public get error(): unknown {
    return this.lastError
  }

  private invokePlay(audio: AudioElementLike): void {
    if (audio.readyState >= 1) {
      try {
        audio.currentTime = 0
      } catch (err) {
        console.warn('[MagicHand Audio] Could not seek before play:', err)
      }
    }

    try {
      const result = audio.play()
      if (result && typeof result.then === 'function') {
        result.then(
          () => {
            this.waitingForReady = false
            if (!this.activeSwipe || this.disposed) {
              audio.pause()
              if (audio.readyState >= 1) {
                try {
                  audio.currentTime = 0
                } catch {
                  // Ignore seek failure
                }
              }
            }
          },
          (err: unknown) => {
            const isExpectedCancel =
              !this.activeSwipe &&
              typeof err === 'object' &&
              err !== null &&
              'name' in err &&
              (err as { name?: string }).name === 'AbortError'

            if (!isExpectedCancel) {
              this.lastError = err
              console.error('[MagicHand Audio] Playback rejected:', err)
              if (audio.readyState >= 2) {
                this.activeSwipe = false
                this.waitingForReady = false
              }
            }
          }
        )
      }
    } catch (err) {
      this.lastError = err
      this.activeSwipe = false
      this.waitingForReady = false
      console.error('[MagicHand Audio] Playback threw synchronously:', err)
    }
  }

  /**
   * Starts playback once when the user begins swiping.
   * Calls play() synchronously inside the user interaction handler so mobile
   * and desktop browsers retain gesture activation, and falls back to `canplay`
   * if the audio was still buffering.
   */
  public start(): void {
    if (this.disposed || this.activeSwipe) return
    const audio = this.ensureAudio()
    if (!audio) return

    this.activeSwipe = true
    this.lastError = null

    if (audio.readyState >= 2) {
      this.waitingForReady = false
      this.invokePlay(audio)
      return
    }

    // Not buffered yet: start loading if idle, bind user activation via play()
    // when metadata exists or listen for `canplay` as soon as ready
    this.waitingForReady = true
    if (audio.readyState === 0 && audio.networkState !== NETWORK_LOADING) {
      try {
        audio.load()
      } catch (err) {
        this.lastError = err
        console.error('[MagicHand Audio] Failed to start preload:', err)
      }
    }
    this.invokePlay(audio)
  }

  /**
   * Immediately stops playback and resets position to zero.
   */
  public stop(): void {
    this.activeSwipe = false
    this.waitingForReady = false
    const audio = this.audio
    if (!audio) return

    try {
      audio.pause()
    } catch (err) {
      console.warn('[MagicHand Audio] Pause failed:', err)
    }
    if (audio.readyState >= 1) {
      try {
        audio.currentTime = 0
      } catch (err) {
        console.warn('[MagicHand Audio] Reset currentTime failed:', err)
      }
    }
  }

  /**
   * Stops playback and detaches all listeners cleanly on unmount.
   */
  public dispose(): void {
    this.stop()
    this.disposed = true
    if (this.audio) {
      this.audio.removeEventListener('ended', this.onEnded)
      this.audio.removeEventListener('error', this.onError)
      this.audio.removeEventListener('canplay', this.onCanPlay)
      this.audio = null
    }
  }
}
