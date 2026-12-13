import type { MagicTheme } from '../types'
import { getRainbowColorByHue } from './colorEngine'

export type SparkKind = 'dot' | 'star' | 'flash'

export interface WritingSpark {
  active: boolean
  kind: SparkKind
  x: number
  y: number
  vx: number
  vy: number
  size: number
  hueDeg: number
  opacity: number
  life: number
  maxLife: number
  blinkPhase: number
  blinkSpeed: number
  rotation: number
  spinSpeed: number
}

const POOL_SIZE = 340
// Electric Cyan, Hot Pink, Bright Violet, Bright Mint/Emerald, Golden Yellow
const PRISM_SPARK_HUES = [188, 328, 274, 152, 48]

function pickSparkHue(baseHueDeg: number): number {
  if (Math.random() < 0.62) {
    return baseHueDeg + (Math.random() - 0.5) * 26
  }
  const accent = PRISM_SPARK_HUES[Math.floor(Math.random() * PRISM_SPARK_HUES.length)]
  return accent + (Math.random() - 0.5) * 14
}

/**
 * Dedicated HTML Canvas 2D real-time particle emitter attached to the active pen
 * position. Runs in its own continuous animation loop so sparks twinkle, travel
 * outward / behind the writing path, and fade naturally even when writing pauses.
 */
export class WritingSparkEngine {
  private readonly pool: WritingSpark[]
  private writeCursor = 0

  constructor() {
    this.pool = Array.from({ length: POOL_SIZE }, () => ({
      active: false,
      kind: 'dot',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 2,
      hueDeg: 0,
      opacity: 1,
      life: 0,
      maxLife: 0.7,
      blinkPhase: 0,
      blinkSpeed: 10,
      rotation: 0,
      spinSpeed: 0,
    }))
  }

  public get activeCount(): number {
    let count = 0
    for (let i = 0; i < POOL_SIZE; i++) {
      if (this.pool[i].active) count++
    }
    return count
  }

  public clear(): void {
    for (let i = 0; i < POOL_SIZE; i++) {
      this.pool[i].active = false
    }
  }

  /**
   * Deactivates only sparks inside the circular eraser capsule (x1,y1 -> x2,y2),
   * leaving all sparks outside the erased area untouched.
   */
  public eraseInCapsule(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    radius: number
  ): void {
    const rSq = (radius + 4) * (radius + 4)
    const dx = x2 - x1
    const dy = y2 - y1
    const lenSq = dx * dx + dy * dy

    for (let i = 0; i < POOL_SIZE; i++) {
      const p = this.pool[i]
      if (!p.active) continue
      let distSq: number
      if (lenSq === 0) {
        const ex = p.x - x1
        const ey = p.y - y1
        distSq = ex * ex + ey * ey
      } else {
        const t = Math.max(0, Math.min(1, ((p.x - x1) * dx + (p.y - y1) * dy) / lenSq))
        const px = x1 + t * dx
        const py = y1 + t * dy
        const ex = p.x - px
        const ey = p.y - py
        distSq = ex * ex + ey * ey
      }
      if (distSq <= rSq) {
        p.active = false
      }
    }
  }

  private spawn(
    kind: SparkKind,
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    hueDeg: number,
    opacity: number,
    maxLife: number,
    blinkSpeed: number,
    rotation: number,
    spinSpeed: number
  ): void {
    const slot = this.pool[this.writeCursor]
    this.writeCursor = (this.writeCursor + 1) % POOL_SIZE

    slot.active = true
    slot.kind = kind
    slot.x = x
    slot.y = y
    slot.vx = vx
    slot.vy = vy
    slot.size = size
    slot.hueDeg = hueDeg
    slot.opacity = opacity
    slot.life = 0
    slot.maxLife = maxLife
    slot.blinkPhase = Math.random() * Math.PI * 2
    slot.blinkSpeed = blinkSpeed
    slot.rotation = rotation
    slot.spinSpeed = spinSpeed
  }

  /**
   * Emits a rich cluster of miniature sparks immediately on pen touchdown.
   */
  public emitTouchdownBurst(x: number, y: number, hueDeg: number): void {
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2 + Math.random() * 0.55
      const speed = 15 + Math.random() * 28
      const isStar = i % 3 !== 2
      this.spawn(
        isStar ? 'star' : 'dot',
        x + Math.cos(angle) * 2,
        y + Math.sin(angle) * 2,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 4,
        isStar ? 1.35 + Math.random() * 0.85 : 1.25 + Math.random() * 0.9,
        pickSparkHue(hueDeg),
        0.94,
        0.58 + Math.random() * 0.45,
        9 + Math.random() * 8,
        Math.random() * Math.PI * 0.5,
        (Math.random() - 0.5) * 1.6
      )
    }

    this.spawn(
      'flash',
      x,
      y,
      0,
      -5,
      2.35,
      hueDeg,
      1.0,
      0.34,
      16,
      Math.random() * 0.4,
      0.8
    )
  }

  /**
   * Emits sparks continuously from the exact moving pen tip coordinates:
   * - Miniature 4-point star particles and very small glowing dots
   * - Mix of trailing sparks gliding behind the stroke & gentle outward drift
   * - Cyan, pink, violet, green & golden accents mixed with live stroke hue
   * - Occasional brighter micro-flashes along the writing path
   */
  public emitFromPenMove(
    x: number,
    y: number,
    dirX: number,
    dirY: number,
    hueDeg: number,
    triggerFlash: boolean
  ): void {
    // 1) Miniature 4-point sparkling star trailing behind the writing stroke
    const wakeSpread = (Math.random() - 0.5) * 0.85
    const cosW = Math.cos(wakeSpread)
    const sinW = Math.sin(wakeSpread)
    const backX = -dirX * cosW + dirY * sinW
    const backY = -dirX * sinW - dirY * cosW
    const wakeSpeed = 16 + Math.random() * 28

    this.spawn(
      Math.random() > 0.26 ? 'star' : 'dot',
      x + (Math.random() - 0.5) * 3,
      y + (Math.random() - 0.5) * 3,
      backX * wakeSpeed,
      backY * wakeSpeed - 3,
      1.2 + Math.random() * 0.95,
      pickSparkHue(hueDeg),
      0.92 + Math.random() * 0.08,
      0.55 + Math.random() * 0.55,
      9 + Math.random() * 8,
      Math.random() * Math.PI * 0.5,
      (Math.random() - 0.5) * 1.8
    )

    // 2) Very small glowing dot drifting gently outward from the pen tip
    const sideAngle =
      Math.atan2(dirY, dirX) +
      (Math.random() > 0.5 ? 1 : -1) * (Math.PI * 0.35 + Math.random() * 0.7)
    const outSpeed = 10 + Math.random() * 22
    this.spawn(
      'dot',
      x + Math.cos(sideAngle) * 2,
      y + Math.sin(sideAngle) * 2,
      Math.cos(sideAngle) * outSpeed,
      Math.sin(sideAngle) * outSpeed - 4,
      1.05 + Math.random() * 1.05,
      pickSparkHue(hueDeg),
      0.86 + Math.random() * 0.14,
      0.48 + Math.random() * 0.48,
      10 + Math.random() * 8,
      0,
      0
    )

    // 3) Extra miniature star particle twinkling closely along fresh strokes
    if (Math.random() > 0.3) {
      this.spawn(
        'star',
        x + (Math.random() - 0.5) * 7,
        y + (Math.random() - 0.5) * 7,
        (Math.random() - 0.5) * 9,
        -3 - Math.random() * 8,
        1.05 + Math.random() * 0.85,
        pickSparkHue(hueDeg),
        0.9,
        0.68 + Math.random() * 0.55,
        8 + Math.random() * 7,
        Math.random() * 0.8,
        (Math.random() - 0.5) * 1.2
      )
    }

    // 4) Occasional brighter miniature 4-point star flash
    if (triggerFlash) {
      this.spawn(
        'flash',
        x + (Math.random() - 0.5) * 3,
        y + (Math.random() - 0.5) * 3,
        backX * 7,
        backY * 7 - 2,
        2.25 + Math.random() * 0.75,
        pickSparkHue(hueDeg),
        1.0,
        0.34 + Math.random() * 0.14,
        16,
        Math.random() * Math.PI * 0.25,
        1.2
      )
    }
  }

  /**
   * Advances physics and renders all active sparks onto the dedicated 2D canvas.
   */
  public stepAndRender(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    dpr: number,
    theme: MagicTheme,
    dt: number
  ): void {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, height)

    const isWhite = theme === 'white'
    ctx.save()
    ctx.globalCompositeOperation = isWhite ? 'source-over' : 'lighter'

    for (let i = 0; i < POOL_SIZE; i++) {
      const p = this.pool[i]
      if (!p.active) continue

      p.life += dt
      if (p.life >= p.maxLife) {
        p.active = false
        continue
      }

      const progress = p.life / p.maxLife
      const envelope =
        p.kind === 'flash'
          ? Math.sin(Math.PI * progress)
          : progress < 0.1
            ? progress / 0.1
            : Math.pow(1 - (progress - 0.1) / 0.9, 1.4)

      p.vx *= 1 - dt * 1.85
      p.vy *= 1 - dt * 1.85
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.rotation += p.spinSpeed * dt

      const blink =
        p.kind === 'flash'
          ? 1
          : 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(p.life * p.blinkSpeed + p.blinkPhase))

      const alpha = p.opacity * envelope * blink
      if (alpha <= 0.015) continue

      const color = getRainbowColorByHue(p.hueDeg, theme)
      const [r, g, b] = color.sparkleRgb

      if (p.kind === 'dot') {
        const outerR = p.size * 2.8
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, outerR)
        grad.addColorStop(
          0,
          isWhite
            ? `rgba(${r}, ${g}, ${b}, ${alpha * 0.95})`
            : `rgba(255, 255, 255, ${alpha * 0.98})`
        )
        grad.addColorStop(0.35, `rgba(${r}, ${g}, ${b}, ${alpha * 0.72})`)
        grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)

        ctx.fillStyle = grad
        ctx.beginPath()
        ctx.arc(p.x, p.y, outerR, 0, Math.PI * 2)
        ctx.fill()
      } else {
        // 'star' or 'flash': soft radial light halo + delicate 4-point star
        const scale = p.kind === 'flash' ? 0.65 + 0.6 * Math.sin(Math.PI * progress) : 1
        const rSize = p.size * scale
        const haloR = rSize * (p.kind === 'flash' ? 2.6 : 2.3)

        const halo = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, haloR)
        halo.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${alpha * 0.52})`)
        halo.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)

        ctx.fillStyle = halo
        ctx.beginPath()
        ctx.arc(p.x, p.y, haloR, 0, Math.PI * 2)
        ctx.fill()

        const arm = rSize * (p.kind === 'flash' ? 2.45 : 2.1)
        const pinch = Math.max(0.28, rSize * 0.2)

        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(p.rotation)

        ctx.fillStyle = isWhite
          ? `rgba(${r}, ${g}, ${b}, ${alpha * 0.95})`
          : `rgba(255, 255, 255, ${alpha * 0.98})`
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
      }
    }

    ctx.restore()
  }
}
