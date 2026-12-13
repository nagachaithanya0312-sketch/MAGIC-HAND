import { useCallback, useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import type { MagicTheme, ParticleEmitterHandle } from '../types'

interface SwipeToEnterProps {
  visible: boolean
  theme: MagicTheme
  reducedMotion: boolean
  particleRef: React.RefObject<ParticleEmitterHandle | null>
  onProgress: (progress: number) => void
  onSwipeStart?: () => void
  onSwipeCancel?: () => void
  onComplete: () => void
}

const COMPLETE_THRESHOLD = 0.82

export function SwipeToEnter({
  visible,
  theme,
  reducedMotion,
  particleRef,
  onProgress,
  onSwipeStart,
  onSwipeCancel,
  onComplete,
}: SwipeToEnterProps) {
  const trackRef = useRef<HTMLDivElement | null>(null)
  const orbRef = useRef<HTMLDivElement | null>(null)
  const [progress, setProgress] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const [isCompleted, setIsCompleted] = useState(false)
  const [maxTravel, setMaxTravel] = useState(220)

  const progressRef = useRef(0)
  const dragStateRef = useRef({
    active: false,
    pointerId: -1,
    startX: 0,
    startProgress: 0,
    maxTravel: 220,
    lastTrailAt: 0,
  })
  const tweenRef = useRef<gsap.core.Tween | null>(null)
  const onSwipeCancelRef = useRef(onSwipeCancel)
  onSwipeCancelRef.current = onSwipeCancel

  useEffect(() => {
    const track = trackRef.current
    if (!track) return
    const updateTravel = () => {
      setMaxTravel(Math.max(120, track.clientWidth - 36))
    }
    updateTravel()
    const ro = new ResizeObserver(updateTravel)
    ro.observe(track)
    return () => ro.disconnect()
  }, [])

  const applyProgress = useCallback(
    (next: number) => {
      const clamped = Math.max(0, Math.min(1, next))
      progressRef.current = clamped
      setProgress(clamped)
      onProgress(clamped)
    },
    [onProgress]
  )

  const triggerCompletion = useCallback(() => {
    if (isCompleted) return
    setIsCompleted(true)
    setIsDragging(false)
    tweenRef.current?.kill()

    const proxy = { p: progressRef.current }
    tweenRef.current = gsap.to(proxy, {
      p: 1,
      duration: reducedMotion ? 0.15 : 0.24,
      ease: 'power2.out',
      onUpdate: () => applyProgress(proxy.p),
      onComplete: () => {
        const track = trackRef.current
        if (track) {
          const rect = track.getBoundingClientRect()
          particleRef.current?.emitPortalBurst(
            rect.right - 18,
            rect.top + rect.height * 0.5,
            theme
          )
        }
        onComplete()
      },
    })
  }, [applyProgress, isCompleted, onComplete, particleRef, reducedMotion, theme])

  const springBack = useCallback(() => {
    tweenRef.current?.kill()
    const proxy = { p: progressRef.current }
    tweenRef.current = gsap.to(proxy, {
      p: 0,
      duration: reducedMotion ? 0.15 : 0.45,
      ease: 'power3.out',
      onUpdate: () => applyProgress(proxy.p),
    })
  }, [applyProgress, reducedMotion])

  useEffect(() => {
    return () => {
      tweenRef.current?.kill()
      if (dragStateRef.current.active) {
        dragStateRef.current.active = false
        onSwipeCancelRef.current?.()
      }
    }
  }, [])

  const measureMaxTravel = () => {
    const track = trackRef.current
    if (!track) return 220
    // Handle radius padding (~18px on each side)
    return Math.max(120, track.clientWidth - 36)
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!visible || isCompleted) return
    e.preventDefault()
    tweenRef.current?.kill()

    const track = trackRef.current
    if (!track) return
    try {
      track.setPointerCapture(e.pointerId)
    } catch {
      // Ignore synthetic pointer capture error so audio & drag still start
    }

    const maxTravel = measureMaxTravel()
    const rect = track.getBoundingClientRect()
    const relativeX = e.clientX - (rect.left + 18)
    const clickedNearTrack = relativeX >= 0 && relativeX <= maxTravel

    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startProgress: clickedNearTrack
        ? Math.min(progressRef.current, Math.max(0, relativeX / maxTravel))
        : progressRef.current,
      maxTravel,
      lastTrailAt: 0,
    }
    setIsDragging(true)
    onSwipeStart?.()
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current
    if (!drag.active || drag.pointerId !== e.pointerId || isCompleted) return

    const dx = e.clientX - drag.startX
    const next = Math.max(0, Math.min(1, drag.startProgress + dx / drag.maxTravel))
    applyProgress(next)

    const now = performance.now()
    if (now - drag.lastTrailAt > 18 && orbRef.current) {
      drag.lastTrailAt = now
      const orbRect = orbRef.current.getBoundingClientRect()
      particleRef.current?.emitSwipeTrail(
        orbRect.left + orbRect.width * 0.5,
        orbRect.top + orbRect.height * 0.5,
        next,
        theme
      )
    }

    if (next >= 0.96) {
      drag.active = false
      triggerCompletion()
    }
  }

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current
    if (!drag.active || drag.pointerId !== e.pointerId) return
    drag.active = false
    setIsDragging(false)

    if (progressRef.current >= COMPLETE_THRESHOLD) {
      triggerCompletion()
    } else {
      onSwipeCancel?.()
      springBack()
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!visible || isCompleted) return
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') {
      e.preventDefault()
      onSwipeStart?.()
      triggerCompletion()
    }
  }

  const orbOffsetPx = progress * maxTravel

  return (
    <div
      className={`swipe-stage ${visible ? 'is-visible' : ''} ${isCompleted ? 'is-complete' : ''}`}
      data-theme={theme}
      aria-hidden={!visible}
    >
      <div
        ref={trackRef}
        className={`swipe-rail ${isDragging ? 'is-dragging' : ''}`}
        role="slider"
        tabIndex={visible ? 0 : -1}
        aria-label="Swipe right to enter MAGIC HAND"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
        onPointerDown={handlePointerDown}
        onTouchStart={() => {
          if (visible && !isCompleted) onSwipeStart?.()
        }}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onKeyDown={handleKeyDown}
      >
        {/* Thin celestial horizon thread */}
        <span className="swipe-thread-base" aria-hidden="true" />

        {/* Luminous trail behind the orb */}
        <span
          className="swipe-thread-active"
          aria-hidden="true"
          style={{
            width: `calc(${(progress * 100).toFixed(2)}% + 10px)`,
            opacity: 0.35 + progress * 0.65,
          }}
        />

        {/* Subtle destination star */}
        <span
          className="swipe-dest-node"
          aria-hidden="true"
          style={{
            opacity: 0.25 + progress * 0.75,
            transform: `scale(${1 + progress * 0.45})`,
          }}
        />

        {/* Draggable luminous orb */}
        <div
          ref={orbRef}
          className="swipe-orb-handle"
          style={{
            transform: `translate3d(${orbOffsetPx.toFixed(2)}px, -50%, 0) scale(${
              isDragging ? 1.15 : 1
            })`,
          }}
        >
          <span className="swipe-orb-aura" />
          <span className="swipe-orb-core" />
        </div>
      </div>

      <p
        className="swipe-whisper-label"
        style={{
          opacity: visible ? Math.max(0, 1 - progress * 2.1) : 0,
        }}
      >
        <span className="swipe-whisper-text">Swipe to enter</span>
        <span className="swipe-whisper-chevron" aria-hidden="true">
          &rarr;
        </span>
      </p>
    </div>
  )
}
