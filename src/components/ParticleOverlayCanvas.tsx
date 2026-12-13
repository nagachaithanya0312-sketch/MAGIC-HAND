import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import type { MagicTheme, ParticleEmitterHandle } from '../types'

interface ParticleOverlayCanvasProps {
  theme: MagicTheme
  reducedMotion: boolean
}

interface ParticleSlot {
  active: boolean
  kind: 'pixel' | 'mote' | 'star' | 'flash'
  x: number
  y: number
  vx: number
  vy: number
  size: number
  life: number
  maxLife: number
  r: number
  g: number
  b: number
  alpha: number
  blinkPhase: number
  blinkSpeed: number
  rotation: number
}

const MAX_PARTICLES = 210

function createPool(): ParticleSlot[] {
  const pool: ParticleSlot[] = []
  for (let i = 0; i < MAX_PARTICLES; i++) {
    pool.push({
      active: false,
      kind: 'pixel',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 1.5,
      life: 0,
      maxLife: 0.7,
      r: 255,
      g: 255,
      b: 255,
      alpha: 1,
      blinkPhase: 0,
      blinkSpeed: 10,
      rotation: 0,
    })
  }
  return pool
}

export const ParticleOverlayCanvas = forwardRef<
  ParticleEmitterHandle,
  ParticleOverlayCanvasProps
>(function ParticleOverlayCanvas({ theme, reducedMotion }, ref) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const poolRef = useRef<ParticleSlot[]>(createPool())
  const cursorIdxRef = useRef(0)
  const themeRef = useRef<MagicTheme>(theme)
  const reducedRef = useRef<boolean>(reducedMotion)

  themeRef.current = theme
  reducedRef.current = reducedMotion

  const spawn = (
    kind: 'pixel' | 'mote' | 'star' | 'flash',
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    maxLife: number,
    r: number,
    g: number,
    b: number,
    alpha: number,
    blinkSpeed = 10,
    rotation = 0
  ) => {
    if (reducedRef.current) return
    const pool = poolRef.current
    const idx = cursorIdxRef.current
    cursorIdxRef.current = (idx + 1) % MAX_PARTICLES
    const slot = pool[idx]
    slot.active = true
    slot.kind = kind
    slot.x = x
    slot.y = y
    slot.vx = vx
    slot.vy = vy
    slot.size = size
    slot.life = 0
    slot.maxLife = maxLife
    slot.r = r
    slot.g = g
    slot.b = b
    slot.alpha = alpha
    slot.blinkPhase = Math.random() * Math.PI * 2
    slot.blinkSpeed = blinkSpeed
    slot.rotation = rotation
  }

  useImperativeHandle(
    ref,
    () => ({
      emitNibSpark(x, y, rgb) {
        const isWhite = themeRef.current === 'white'
        const [r, g, b] = rgb ?? (isWhite ? [150, 128, 210] : [210, 244, 255])
        const count = Math.random() > 0.45 ? 2 : 1
        for (let i = 0; i < count; i++) {
          const angle = Math.random() * Math.PI * 2
          const speed = 8 + Math.random() * 20
          spawn(
            i === 0 ? 'pixel' : 'mote',
            x + (Math.random() - 0.5) * 4,
            y + (Math.random() - 0.5) * 4,
            Math.cos(angle) * speed * 0.65,
            Math.sin(angle) * speed * 0.65 - 6,
            i === 0 ? 1.4 + Math.random() * 1.1 : 2.0 + Math.random() * 1.4,
            0.48 + Math.random() * 0.45,
            r,
            g,
            b,
            isWhite ? 0.62 : 0.85
          )
        }
      },

      emitLetterPixels(x, y, rgb) {
        const isWhite = themeRef.current === 'white'
        const [r, g, b] = rgb
        const count = 3 + (Math.random() > 0.55 ? 1 : 0)
        for (let i = 0; i < count; i++) {
          const angle = Math.random() * Math.PI * 2
          const offsetRadius = 3 + Math.random() * 10
          const speed = 7 + Math.random() * 18
          spawn(
            i < 2 ? 'pixel' : 'mote',
            x + Math.cos(angle) * offsetRadius,
            y + Math.sin(angle) * offsetRadius - 4,
            Math.cos(angle) * speed * 0.65,
            Math.sin(angle) * speed * 0.65 - 10,
            i < 2 ? 1.3 + Math.random() * 1.1 : 1.9 + Math.random() * 1.5,
            0.55 + Math.random() * 0.42,
            r,
            g,
            b,
            isWhite ? 0.56 : 0.78
          )
        }
      },

      emitTrailSegment(x1, y1, x2, y2, rgb) {
        const dx = x2 - x1
        const dy = y2 - y1
        const dist = Math.hypot(dx, dy)
        if (dist < 1.5 || dist > 150) return

        const isWhite = themeRef.current === 'white'
        const [r, g, b] = rgb
        const steps = Math.min(4, Math.max(2, Math.round(dist / 12)))
        for (let i = 1; i <= steps; i++) {
          const t = i / (steps + 1)
          spawn(
            'mote',
            x1 + dx * t + (Math.random() - 0.5) * 3,
            y1 + dy * t + (Math.random() - 0.5) * 3,
            (Math.random() - 0.5) * 6,
            -6 - Math.random() * 8,
            1.4 + Math.random() * 1.2,
            0.42 + Math.random() * 0.25,
            r,
            g,
            b,
            isWhite ? 0.44 : 0.62
          )
        }
      },

      emitStarSparkle(x, y, rgb, vx = 0, vy = 0) {
        const isWhite = themeRef.current === 'white'
        const [r, g, b] = rgb
        const angle = Math.random() * Math.PI * 2
        const offset = 0.8 + Math.random() * 4.5
        const scatterSpeed = 3 + Math.random() * 9

        // Extremely small blinking star drifting along the writing path
        spawn(
          'star',
          x + Math.cos(angle) * offset,
          y + Math.sin(angle) * offset,
          vx * 0.28 + Math.cos(angle) * scatterSpeed,
          vy * 0.28 + Math.sin(angle) * scatterSpeed - 2.5,
          1.05 + Math.random() * 1.05,
          0.65 + Math.random() * 0.55,
          r,
          g,
          b,
          isWhite ? 0.62 : 0.88,
          10 + Math.random() * 8,
          (Math.random() - 0.5) * 0.5
        )

        // Subtle companion pinpoint twinkle pixel inside/beside the stroke
        if (Math.random() > 0.35) {
          const dustAngle = Math.random() * Math.PI * 2
          spawn(
            'pixel',
            x + Math.cos(dustAngle) * (offset * 0.7),
            y + Math.sin(dustAngle) * (offset * 0.7),
            vx * 0.22 + Math.cos(dustAngle) * 6,
            vy * 0.22 + Math.sin(dustAngle) * 6 - 3,
            0.9 + Math.random() * 0.8,
            0.5 + Math.random() * 0.42,
            isWhite ? r : Math.min(255, r + 35),
            isWhite ? g : Math.min(255, g + 35),
            isWhite ? b : Math.min(255, b + 35),
            isWhite ? 0.46 : 0.76
          )
        }
      },

      emitWritingSparks(x, y, rgb, dirX, dirY, triggerFlash = false) {
        const isWhite = themeRef.current === 'white'
        const [r, g, b] = rgb

        // Tiny glowing spark drifting forward along the handwriting direction
        const spread = (Math.random() - 0.5) * 0.9
        const cosS = Math.cos(spread)
        const sinS = Math.sin(spread)
        const tx = dirX * cosS - dirY * sinS
        const ty = dirX * sinS + dirY * cosS
        const speed = 10 + Math.random() * 18

        spawn(
          'star',
          x + (Math.random() - 0.5) * 3.5,
          y + (Math.random() - 0.5) * 3.5,
          tx * speed,
          ty * speed - 2.5,
          0.95 + Math.random() * 0.95,
          0.55 + Math.random() * 0.48,
          r,
          g,
          b,
          isWhite ? 0.72 : 0.94,
          12 + Math.random() * 8,
          (Math.random() - 0.5) * 0.6
        )

        // Companion micro-pixel traveling along the stroke tangent
        const dustSpeed = 6 + Math.random() * 13
        spawn(
          'pixel',
          x + (Math.random() - 0.5) * 4,
          y + (Math.random() - 0.5) * 4,
          dirX * dustSpeed + (Math.random() - 0.5) * 5,
          dirY * dustSpeed + (Math.random() - 0.5) * 5 - 2,
          0.85 + Math.random() * 0.75,
          0.45 + Math.random() * 0.35,
          isWhite ? r : Math.min(255, r + 36),
          isWhite ? g : Math.min(255, g + 36),
          isWhite ? b : Math.min(255, b + 36),
          isWhite ? 0.56 : 0.86
        )

        // Occasional miniature star-shaped flash right at the active nib
        if (triggerFlash) {
          spawn(
            'flash',
            x + (Math.random() - 0.5) * 3,
            y + (Math.random() - 0.5) * 3,
            dirX * 5,
            dirY * 5 - 1.5,
            1.75 + Math.random() * 0.75,
            0.3 + Math.random() * 0.14,
            isWhite ? r : Math.min(255, r + 55),
            isWhite ? g : Math.min(255, g + 55),
            isWhite ? b : Math.min(255, b + 55),
            isWhite ? 0.78 : 0.98,
            18,
            Math.random() * Math.PI * 0.25
          )
        }
      },

      emitSwipeTrail(x, y, progress, activeTheme) {
        const isWhite = activeTheme === 'white'
        const [r, g, b] = isWhite
          ? progress > 0.5
            ? [164, 134, 214]
            : [216, 148, 178]
          : progress > 0.5
            ? [136, 240, 255]
            : [216, 160, 255]

        const count = 2
        for (let i = 0; i < count; i++) {
          spawn(
            i === 0 ? 'pixel' : 'mote',
            x - 4 + (Math.random() - 0.5) * 8,
            y + (Math.random() - 0.5) * 10,
            -18 - Math.random() * 24,
            (Math.random() - 0.5) * 14,
            i === 0 ? 1.6 + Math.random() * 1.2 : 2.2 + Math.random() * 1.8,
            0.42 + Math.random() * 0.35,
            r,
            g,
            b,
            isWhite ? 0.68 : 0.9
          )
        }
      },

      emitPortalBurst(x, y, activeTheme) {
        const isWhite = activeTheme === 'white'
        const count = 26
        for (let i = 0; i < count; i++) {
          const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.28
          const speed = 28 + Math.random() * 78
          const palette = isWhite
            ? [
                [172, 142, 224],
                [230, 156, 186],
                [138, 198, 218],
              ]
            : [
                [128, 245, 255],
                [214, 158, 255],
                [255, 224, 144],
              ]
          const [r, g, b] = palette[i % palette.length]
          spawn(
            i % 2 === 0 ? 'pixel' : 'mote',
            x,
            y,
            Math.cos(angle) * speed,
            Math.sin(angle) * speed,
            i % 2 === 0 ? 1.8 + Math.random() * 1.5 : 2.5 + Math.random() * 2.0,
            0.58 + Math.random() * 0.45,
            r,
            g,
            b,
            isWhite ? 0.72 : 0.92
          )
        }
      },
    }),
    []
  )

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let width = window.innerWidth
    let height = window.innerHeight
    let dpr = Math.min(window.devicePixelRatio || 1, 2)

    const resize = () => {
      width = window.innerWidth
      height = window.innerHeight
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
    }

    resize()
    window.addEventListener('resize', resize)

    let last = performance.now()
    let rafId = 0

    const frame = (now: number) => {
      rafId = requestAnimationFrame(frame)
      if (document.hidden) {
        last = now
        return
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000))
      last = now

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      const pool = poolRef.current
      const isWhite = themeRef.current === 'white'
      ctx.globalCompositeOperation = isWhite ? 'source-over' : 'lighter'

      for (let i = 0; i < MAX_PARTICLES; i++) {
        const p = pool[i]
        if (!p.active) continue

        p.life += dt
        if (p.life >= p.maxLife) {
          p.active = false
          continue
        }

        const progress = p.life / p.maxLife
        const fade =
          p.kind === 'flash'
            ? Math.sin(Math.PI * progress)
            : progress < 0.14
              ? progress / 0.14
              : Math.pow(1 - (progress - 0.14) / 0.86, 1.5)

        p.vx *= 1 - dt * 2.1
        p.vy *= 1 - dt * 2.1
        p.x += p.vx * dt
        p.y += p.vy * dt

        let a = p.alpha * fade
        if (p.kind === 'star') {
          const blink =
            0.42 +
            0.58 * (0.5 + 0.5 * Math.sin(p.life * p.blinkSpeed + p.blinkPhase))
          a *= blink
        }
        if (a <= 0.01) continue

        if (p.kind === 'flash') {
          // Miniature crisp 4-point star-shaped flash
          const flashScale = 0.65 + 0.55 * Math.sin(Math.PI * progress)
          const rSize = p.size * flashScale
          const arm = rSize * 2.35
          const pinch = Math.max(0.24, rSize * 0.17)

          ctx.save()
          ctx.translate(p.x, p.y)
          ctx.rotate(p.rotation)

          ctx.fillStyle = `rgba(${p.r}, ${p.g}, ${p.b}, ${a * 0.34})`
          ctx.beginPath()
          ctx.arc(0, 0, rSize * 1.4, 0, Math.PI * 2)
          ctx.fill()

          ctx.fillStyle = isWhite
            ? `rgba(${p.r}, ${p.g}, ${p.b}, ${a * 0.92})`
            : `rgba(255, 255, 255, ${a})`
          ctx.beginPath()
          ctx.moveTo(0, -arm)
          ctx.lineTo(pinch, -pinch)
          ctx.lineTo(arm, 0)
          ctx.lineTo(pinch, pinch)
          ctx.lineTo(0, arm)
          ctx.lineTo(-pinch, pinch)
          ctx.lineTo(-arm, 0)
          ctx.lineTo(-pinch, -pinch)
          ctx.closePath()
          ctx.fill()

          ctx.restore()
        } else if (p.kind === 'star') {
          // Very small blinking 4-point star sparkle
          ctx.save()
          ctx.translate(p.x, p.y)
          if (p.rotation !== 0) ctx.rotate(p.rotation)

          // Soft ambient halo
          ctx.fillStyle = `rgba(${p.r}, ${p.g}, ${p.b}, ${a * 0.22})`
          ctx.beginPath()
          ctx.arc(0, 0, p.size * 1.45, 0, Math.PI * 2)
          ctx.fill()

          // Slender 4-point starlight rays
          const arm = p.size * 1.9
          const pinch = Math.max(0.32, p.size * 0.24)
          ctx.fillStyle = `rgba(${p.r}, ${p.g}, ${p.b}, ${a * 0.92})`
          ctx.beginPath()
          ctx.moveTo(0, -arm)
          ctx.lineTo(pinch, -pinch)
          ctx.lineTo(arm, 0)
          ctx.lineTo(pinch, pinch)
          ctx.lineTo(0, arm)
          ctx.lineTo(-pinch, pinch)
          ctx.lineTo(-arm, 0)
          ctx.lineTo(-pinch, -pinch)
          ctx.closePath()
          ctx.fill()

          // Pinpoint bright star center
          ctx.fillStyle = isWhite
            ? `rgba(255, 255, 255, ${a * 0.72})`
            : `rgba(255, 255, 255, ${a * 0.96})`
          ctx.beginPath()
          ctx.arc(0, 0, Math.max(0.55, p.size * 0.28), 0, Math.PI * 2)
          ctx.fill()

          ctx.restore()
        } else if (p.kind === 'pixel') {
          ctx.fillStyle = `rgba(${p.r}, ${p.g}, ${p.b}, ${a * 0.32})`
          const halo = p.size * 2.4
          ctx.fillRect(p.x - halo * 0.5, p.y - halo * 0.5, halo, halo)

          ctx.fillStyle = `rgba(${p.r}, ${p.g}, ${p.b}, ${a})`
          ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size)
        } else {
          ctx.fillStyle = `rgba(${p.r}, ${p.g}, ${p.b}, ${a * 0.25})`
          ctx.beginPath()
          ctx.arc(p.x, p.y, p.size * 1.7, 0, Math.PI * 2)
          ctx.fill()

          ctx.fillStyle = `rgba(${p.r}, ${p.g}, ${p.b}, ${a * 0.88})`
          ctx.beginPath()
          ctx.arc(p.x, p.y, p.size * 0.65, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }

    rafId = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('resize', resize)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="particle-overlay-canvas"
    />
  )
})
