import { useCallback, useEffect, useRef, useState } from 'react'
import { MagicUniverseCanvas } from './components/MagicUniverseCanvas'
import { MagicalWriter } from './components/MagicalWriter'
import { OpeningHandwriting } from './components/OpeningHandwriting'
import { ParticleOverlayCanvas } from './components/ParticleOverlayCanvas'
import { SwipeToEnter } from './components/SwipeToEnter'
import { ThemePortalSelector } from './components/ThemePortalSelector'
import type { AppPhase, MagicTheme, ParticleEmitterHandle } from './types'
import { useReducedMotion } from './utils/reducedMotion'
import { SwipeAudioController } from './utils/swipeAudio'
import swipeAudioUrl from '../moon.mp3'

export function App() {
  const reducedMotion = useReducedMotion()

  const [phase, setPhase] = useState<AppPhase>('opening')
  const [theme, setTheme] = useState<MagicTheme>('black')
  const [selectedTheme, setSelectedTheme] = useState<MagicTheme | null>(null)
  const [swipeProgress, setSwipeProgress] = useState(0)
  const [writingPulse, setWritingPulse] = useState(0)
  const [focalPoint, setFocalPoint] = useState({ x: 0, y: 0 })
  const [swipeMountKey, setSwipeMountKey] = useState(0)

  const particleRef = useRef<ParticleEmitterHandle | null>(null)
  const enterTimerRef = useRef<number | null>(null)
  const swipeAudioRef = useRef<SwipeAudioController | null>(null)

  const getSwipeAudio = useCallback(() => {
    if (!swipeAudioRef.current) {
      swipeAudioRef.current = new SwipeAudioController(swipeAudioUrl)
    }
    return swipeAudioRef.current
  }, [])

  // Keep browser chrome theme-color in sync with Black Magic / White Magic
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) {
      meta.setAttribute('content', theme === 'white' ? '#ffffff' : '#000000')
    }
    document.documentElement.dataset.theme = theme
  }, [theme])

  useEffect(() => {
    // Eagerly initialize and preload swipe audio on application mount (no autoplay)
    getSwipeAudio().init()

    const onVisibilityChange = () => {
      if (document.hidden) {
        swipeAudioRef.current?.stop()
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      if (enterTimerRef.current) window.clearTimeout(enterTimerRef.current)
      swipeAudioRef.current?.dispose()
      swipeAudioRef.current = null
    }
  }, [getSwipeAudio])

  // Guarantee audio stays completely silent outside the swipe-to-enter phase
  useEffect(() => {
    if (phase !== 'portal' && phase !== 'entering') {
      swipeAudioRef.current?.stop()
    }
  }, [phase])

  // Gentle ambient parallax from pointer on intro/portal screen
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phase === 'writing' || reducedMotion) return
    const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1
    const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1
    setFocalPoint({ x: nx, y: ny })
  }

  const handleOpeningComplete = useCallback(() => {
    setPhase((prev) => (prev === 'opening' ? 'portal' : prev))
  }, [])

  const handleSelectTheme = useCallback(
    (nextTheme: MagicTheme) => {
      setSelectedTheme(nextTheme)
      setTheme(nextTheme)
      // Silently ensure preload has begun (no audio plays on theme selection)
      getSwipeAudio().prepare()
    },
    [getSwipeAudio]
  )

  const handleSwipeStart = useCallback(() => {
    if (phase !== 'portal' && phase !== 'entering') return
    getSwipeAudio().start()
  }, [getSwipeAudio, phase])

  const handleSwipeCancel = useCallback(() => {
    swipeAudioRef.current?.stop()
  }, [])

  const handleSwipeComplete = useCallback(() => {
    setPhase('entering')
    if (enterTimerRef.current) window.clearTimeout(enterTimerRef.current)
    enterTimerRef.current = window.setTimeout(
      () => {
        swipeAudioRef.current?.stop()
        setPhase('writing')
        setSwipeProgress(0)
      },
      reducedMotion ? 240 : 680
    )
  }, [reducedMotion])

  const handleToggleThemeInWriter = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'black' ? 'white' : 'black'
      setSelectedTheme(next)
      return next
    })
  }, [])

  const handleTypingActivity = useCallback((normX: number, normY: number) => {
    setWritingPulse((p) => p + 1)
    setFocalPoint({ x: normX, y: normY })
  }, [])

  const handleReturnToPortal = useCallback(() => {
    setSwipeProgress(0)
    setSwipeMountKey((k) => k + 1)
    setPhase('portal')
  }, [])

  const showPortalStage = phase !== 'writing'

  return (
    <main
      className={`magic-universe-shell theme-${theme} phase-${phase}`}
      onPointerMove={handlePointerMove}
    >
      {/* Pure 3D Three.js atmospheric light & pixel universe */}
      <MagicUniverseCanvas
        theme={theme}
        phase={phase}
        swipeProgress={swipeProgress}
        writingPulse={writingPulse}
        focalPoint={focalPoint}
        reducedMotion={reducedMotion}
      />

      {/* Opening + Portal + Swipe Stage */}
      {showPortalStage && (
        <section
          className={`intro-portal-stage ${phase === 'entering' ? 'is-entering' : ''}`}
          aria-label="Magic Hand Entrance"
        >
          <div className="intro-centerpiece">
            <OpeningHandwriting
              theme={theme}
              elevated={phase === 'portal' || phase === 'entering'}
              skipAnimation={phase !== 'opening'}
              reducedMotion={reducedMotion}
              particleRef={particleRef}
              onWritingComplete={handleOpeningComplete}
            />

            <ThemePortalSelector
              visible={phase === 'portal' || phase === 'entering'}
              activeTheme={theme}
              selectedTheme={selectedTheme}
              onSelectTheme={handleSelectTheme}
            />

            <SwipeToEnter
              key={swipeMountKey}
              visible={selectedTheme !== null && (phase === 'portal' || phase === 'entering')}
              theme={theme}
              reducedMotion={reducedMotion}
              particleRef={particleRef}
              onProgress={setSwipeProgress}
              onSwipeStart={handleSwipeStart}
              onSwipeCancel={handleSwipeCancel}
              onComplete={handleSwipeComplete}
            />
          </div>
        </section>
      )}

      {/* Main Magical Writing Sanctuary */}
      <MagicalWriter
        visible={phase === 'writing'}
        theme={theme}
        reducedMotion={reducedMotion}
        particleRef={particleRef}
        onToggleTheme={handleToggleThemeInWriter}
        onTypingActivity={handleTypingActivity}
        onReturnToPortal={handleReturnToPortal}
      />

      {/* Crisp 2D high-DPI pixel sparks & comet trails */}
      <ParticleOverlayCanvas
        ref={particleRef}
        theme={theme}
        reducedMotion={reducedMotion}
      />
    </main>
  )
}

export default App
