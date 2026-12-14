import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import type { MagicTheme, ParticleEmitterHandle } from '../types'
import { OpeningSparkAudio } from '../utils/openingSparkAudio'

interface StrokeDef {
  id: string
  d: string
  groupOffsetX: number
  pauseAfter?: number
  speedFactor?: number
}

// Carefully plotted calligraphic strokes in a 600x220 coordinate space
const MAGIC_STROKES: StrokeDef[] = [
  // M
  {
    id: 'm-1',
    groupOffsetX: 15.5,
    d: 'M 103 88 Q 108 59 112 30 Q 122 52 132 72 Q 144 50 154 30 Q 157 59 160 88 Q 162 91 167 86',
    pauseAfter: 0.05,
  },
  // A
  {
    id: 'a1-arch',
    groupOffsetX: 15.5,
    d: 'M 193 88 Q 207 58 222 29 Q 234 58 245 88 Q 247 91 251 87',
    pauseAfter: 0.04,
  },
  {
    id: 'a1-bar',
    groupOffsetX: 15.5,
    d: 'M 200 66 C 212 63, 226 62, 238 64',
    pauseAfter: 0.05,
    speedFactor: 1.15,
  },
  // G
  {
    id: 'g-1',
    groupOffsetX: 15.5,
    d: 'M 327 38 C 318 26, 294 27, 284 44 C 274 60, 280 86, 304 89 C 320 91, 330 78, 331 64',
    pauseAfter: 0.04,
  },
  {
    id: 'g-bar',
    groupOffsetX: 15.5,
    d: 'M 311 64 Q 322 63 332 64',
    pauseAfter: 0.05,
    speedFactor: 1.35,
  },
  // I
  {
    id: 'i-top',
    groupOffsetX: 15.5,
    d: 'M 363 31 Q 371 30 379 31',
    pauseAfter: 0.02,
    speedFactor: 1.35,
  },
  {
    id: 'i-stem',
    groupOffsetX: 15.5,
    d: 'M 371 31 Q 368 60 366 88',
    pauseAfter: 0.02,
    speedFactor: 1.1,
  },
  {
    id: 'i-base',
    groupOffsetX: 15.5,
    d: 'M 359 89 Q 367 88 375 88',
    pauseAfter: 0.04,
    speedFactor: 1.35,
  },
  // C
  {
    id: 'c-1',
    groupOffsetX: 15.5,
    d: 'M 462 39 C 452 26, 428 27, 418 44 C 408 61, 414 86, 437 89 C 450 91, 460 85, 466 79',
    pauseAfter: 0.16,
  },
  // H
  {
    id: 'h-left',
    groupOffsetX: 13.5,
    d: 'M 145 129 Q 141 159 137 188',
    pauseAfter: 0.03,
  },
  {
    id: 'h-right',
    groupOffsetX: 13.5,
    d: 'M 191 129 Q 187 159 183 188',
    pauseAfter: 0.03,
  },
  {
    id: 'h-bar',
    groupOffsetX: 13.5,
    d: 'M 140 160 C 155 157, 172 156, 188 158',
    pauseAfter: 0.05,
    speedFactor: 1.15,
  },
  // A
  {
    id: 'a2-arch',
    groupOffsetX: 13.5,
    d: 'M 218 187 Q 232 157 247 128 Q 259 157 270 187 Q 272 190 276 186',
    pauseAfter: 0.04,
  },
  {
    id: 'a2-bar',
    groupOffsetX: 13.5,
    d: 'M 225 165 C 237 162, 251 161, 263 163',
    pauseAfter: 0.05,
    speedFactor: 1.15,
  },
  // N
  {
    id: 'n-1',
    groupOffsetX: 13.5,
    d: 'M 301 187 Q 306 158 310 129 Q 327 158 343 187 Q 348 158 353 129',
    pauseAfter: 0.05,
  },
  // D
  {
    id: 'd-stem',
    groupOffsetX: 13.5,
    d: 'M 390 129 Q 386 159 382 188',
    pauseAfter: 0.03,
  },
  {
    id: 'd-bowl',
    groupOffsetX: 13.5,
    d: 'M 386 131 C 414 126, 439 138, 437 158 C 435 178, 412 190, 381 187',
    pauseAfter: 0.12,
  },
]

interface OpeningHandwritingProps {
  theme: MagicTheme
  elevated: boolean
  skipAnimation?: boolean
  reducedMotion: boolean
  particleRef: React.RefObject<ParticleEmitterHandle | null>
  onWritingComplete: () => void
}

export function OpeningHandwriting({
  theme,
  elevated,
  skipAnimation = false,
  reducedMotion,
  particleRef,
  onWritingComplete,
}: OpeningHandwritingProps) {
  const svgRef = useRef<SVGSVGElement | null>(null)
  const corePathsRef = useRef<Array<SVGPathElement | null>>([])
  const glowPathsRef = useRef<Array<SVGPathElement | null>>([])
  const nibGroupRef = useRef<SVGGElement | null>(null)
  const completedRef = useRef(false)
  const onCompleteRef = useRef(onWritingComplete)
  onCompleteRef.current = onWritingComplete

  useEffect(() => {
    const svg = svgRef.current
    const nibGroup = nibGroupRef.current
    if (!svg || !nibGroup) return

    const corePaths = corePathsRef.current
    const glowPaths = glowPathsRef.current
    const instantReveal = reducedMotion || skipAnimation

    // Measure every stroke upfront and hide it before animation starts
    const lengths = MAGIC_STROKES.map((_, i) => {
      const core = corePaths[i]
      const glow = glowPaths[i]
      if (!core || !glow) return 0
      const len = core.getTotalLength()
      core.style.strokeDasharray = `${len}`
      glow.style.strokeDasharray = `${len}`
      if (instantReveal) {
        core.style.strokeDashoffset = '0'
        glow.style.strokeDashoffset = '0'
      } else {
        core.style.strokeDashoffset = `${len}`
        glow.style.strokeDashoffset = `${len}`
      }
      return len
    })

    if (instantReveal) {
      nibGroup.style.opacity = '0'
      gsap.fromTo(
        svg,
        { opacity: skipAnimation ? 1 : 0 },
        {
          opacity: 1,
          duration: skipAnimation ? 0.25 : 0.65,
          ease: 'power2.out',
          onComplete: () => {
            if (!completedRef.current) {
              completedRef.current = true
              onCompleteRef.current()
            }
          },
        }
      )
      return
    }

    const svgPoint = svg.createSVGPoint()
    let lastSparkAt = 0
    const sparkAudio = new OpeningSparkAudio()
    sparkAudio.init()

    const updateNibPosition = (path: SVGPathElement, offsetX: number, dist: number) => {
      const pt = path.getPointAtLength(dist)
      const viewX = pt.x + offsetX
      const viewY = pt.y
      nibGroup.setAttribute('transform', `translate(${viewX.toFixed(2)}, ${viewY.toFixed(2)})`)

      const now = performance.now()
      if (now - lastSparkAt > 24) {
        lastSparkAt = now
        const ctm = path.getScreenCTM()
        if (ctm) {
          svgPoint.x = pt.x
          svgPoint.y = pt.y
          const screenPt = svgPoint.matrixTransform(ctm)
          particleRef.current?.emitNibSpark(screenPt.x, screenPt.y, [196, 240, 255])
        }
        sparkAudio.emitSpark()
      }
    }

    const tl = gsap.timeline({
      delay: 0.85,
      onComplete: () => {
        sparkAudio.dispose()
        if (!completedRef.current) {
          completedRef.current = true
          onCompleteRef.current()
        }
      },
    })

    // Fade in the luminous pen nib right at the first stroke's origin
    const firstPath = corePaths[0]
    if (firstPath) {
      const startPt = firstPath.getPointAtLength(0)
      nibGroup.setAttribute(
        'transform',
        `translate(${(startPt.x + MAGIC_STROKES[0].groupOffsetX).toFixed(2)}, ${startPt.y.toFixed(2)})`
      )
    }

    tl.to(nibGroup, {
      opacity: 1,
      duration: 0.25,
      ease: 'power2.out',
    })

    MAGIC_STROKES.forEach((stroke, idx) => {
      const core = corePaths[idx]
      const glow = glowPaths[idx]
      const len = lengths[idx]
      if (!core || !glow || len <= 0) return

      const proxy = { progress: 0 }
      const baseDuration = Math.max(0.11, len * 0.00245)
      const duration = baseDuration / (stroke.speedFactor ?? 1)

      tl.to(proxy, {
        progress: 1,
        duration,
        ease: 'sine.inOut',
        onStart: () => {
          updateNibPosition(core, stroke.groupOffsetX, 0)
        },
        onUpdate: () => {
          const offset = len * (1 - proxy.progress)
          core.style.strokeDashoffset = `${offset}`
          glow.style.strokeDashoffset = `${offset}`
          updateNibPosition(core, stroke.groupOffsetX, len * proxy.progress)
        },
      })

      if (stroke.pauseAfter) {
        tl.to({}, { duration: stroke.pauseAfter })
      }
    })

    // Gently dissolve the nib after completing the final D curve
    tl.to(nibGroup, {
      opacity: 0,
      duration: 0.4,
      ease: 'power2.out',
    })

    return () => {
      tl.kill()
      sparkAudio.dispose()
    }
  }, [particleRef, reducedMotion, skipAnimation])

  return (
    <div
      className={`opening-title-wrap ${elevated ? 'is-elevated' : ''}`}
      data-theme={theme}
    >
      <svg
        ref={svgRef}
        className="opening-title-svg"
        viewBox="0 0 600 220"
        role="img"
        aria-label="MAGIC HAND"
      >
        <defs>
          <linearGradient id="magicBlackStroke" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="48%" stopColor="#cceeff" />
            <stop offset="100%" stopColor="#e2c9ff" />
          </linearGradient>

          <linearGradient id="magicWhiteStroke" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#26233a" />
            <stop offset="52%" stopColor="#4c456e" />
            <stop offset="100%" stopColor="#6a4870" />
          </linearGradient>

          <filter id="magicGlowFilter" x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="3.4" result="blur" />
          </filter>

          <radialGradient id="nibFlare" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="35%" stopColor="#a7f3ff" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#c49bff" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Outer luminous aura strokes */}
        <g aria-hidden="true" filter="url(#magicGlowFilter)">
          {MAGIC_STROKES.map((stroke, idx) => (
            <path
              key={`${stroke.id}-glow`}
              ref={(el) => {
                glowPathsRef.current[idx] = el
              }}
              transform={`translate(${stroke.groupOffsetX}, 0)`}
              d={stroke.d}
              fill="none"
              className="title-stroke-glow"
              strokeWidth="7.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </g>

        {/* Crisp handwritten inner strokes */}
        <g>
          {MAGIC_STROKES.map((stroke, idx) => (
            <path
              key={stroke.id}
              ref={(el) => {
                corePathsRef.current[idx] = el
              }}
              transform={`translate(${stroke.groupOffsetX}, 0)`}
              d={stroke.d}
              fill="none"
              className="title-stroke-core"
              stroke={theme === 'white' ? 'url(#magicWhiteStroke)' : 'url(#magicBlackStroke)'}
              strokeWidth="2.55"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </g>

        {/* Luminous invisible-hand nib light node */}
        <g ref={nibGroupRef} style={{ opacity: 0 }} aria-hidden="true">
          <circle r="13" fill="url(#nibFlare)" />
          <circle r="2.2" fill="#ffffff" />
        </g>
      </svg>
    </div>
  )
}
