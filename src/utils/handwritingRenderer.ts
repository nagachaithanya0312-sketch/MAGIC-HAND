import type { HandwritingStroke, MagicTheme, StrokePoint } from '../types'
import { getStrokeInkStyle } from './colorEngine'

const SPAN_STRIDE = 2

function traceSpanBezier(
  ctx: CanvasRenderingContext2D,
  pts: StrokePoint[],
  startSeg: number,
  endSeg: number,
  centerX: number
): { startX: number; startY: number; endX: number; endY: number } {
  const len = pts.length
  const pFirst = pts[startSeg]
  const pNext = pts[startSeg + 1]

  let startX: number
  let startY: number

  ctx.beginPath()
  if (startSeg === 0) {
    startX = pFirst.x + centerX
    startY = pFirst.y
    ctx.moveTo(startX, startY)
    ctx.lineTo((pFirst.x + pNext.x) * 0.5 + centerX, (pFirst.y + pNext.y) * 0.5)
  } else {
    const prev = pts[startSeg - 1]
    startX = (prev.x + pFirst.x) * 0.5 + centerX
    startY = (prev.y + pFirst.y) * 0.5
    const midX = (pFirst.x + pNext.x) * 0.5 + centerX
    const midY = (pFirst.y + pNext.y) * 0.5
    ctx.moveTo(startX, startY)
    ctx.quadraticCurveTo(pFirst.x + centerX, pFirst.y, midX, midY)
  }

  for (let i = startSeg + 1; i <= endSeg; i++) {
    const p0 = pts[i]
    const p1 = pts[i + 1]
    const midX = (p0.x + p1.x) * 0.5 + centerX
    const midY = (p0.y + p1.y) * 0.5
    ctx.quadraticCurveTo(p0.x + centerX, p0.y, midX, midY)
  }

  let endX = (pts[endSeg].x + pts[endSeg + 1].x) * 0.5 + centerX
  let endY = (pts[endSeg].y + pts[endSeg + 1].y) * 0.5

  if (endSeg === len - 2) {
    endX = pts[len - 1].x + centerX
    endY = pts[len - 1].y
    ctx.lineTo(endX, endY)
  }

  return { startX, startY, endX, endY }
}

function makeRainbowSpanGradient(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  hueStart: number,
  hueEnd: number,
  theme: MagicTheme,
  channel: 'glowRgb' | 'coreRgb' | 'highlightRgb',
  alpha: number
): string | CanvasGradient {
  if (Math.hypot(x1 - x0, y1 - y0) < 0.8) {
    const [r, g, b] = getStrokeInkStyle(hueStart, theme)[channel]
    return `rgba(${r}, ${g}, ${b}, ${alpha})`
  }

  const grad = ctx.createLinearGradient(x0, y0, x1, y1)
  const hueDiff = Math.abs(hueEnd - hueStart)
  // Insert intermediate HSL stops every ~20° so fast strokes never wash out to grey/brown
  const stopCount = Math.max(2, Math.min(6, Math.ceil(hueDiff / 20) + 1))

  for (let i = 0; i < stopCount; i++) {
    const t = i / (stopCount - 1)
    const hue = hueStart + (hueEnd - hueStart) * t
    const [r, g, b] = getStrokeInkStyle(hue, theme)[channel]
    grad.addColorStop(t, `rgba(${r}, ${g}, ${b}, ${alpha})`)
  }
  return grad
}

/**
 * Renders a stroke with smooth midpoint quadratic interpolation, continuous
 * flowing rainbow-ink linear gradients along each curved span, subtle outer
 * aura, and an inner liquid-light filament.
 */
export function renderHandwritingStroke(
  ctx: CanvasRenderingContext2D,
  stroke: HandwritingStroke,
  centerX: number,
  theme: MagicTheme,
  flowPhase = 0
): void {
  const pts = stroke.points
  const len = pts.length
  if (len === 0) return

  const isWhite = theme === 'white'
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  if (len === 1) {
    const p = pts[0]
    const style = getStrokeInkStyle(p.hueStep - flowPhase, theme)
    const sx = p.x + centerX
    const sy = p.y

    ctx.fillStyle = `rgba(${style.glowRgb[0]}, ${style.glowRgb[1]}, ${style.glowRgb[2]}, ${
      isWhite ? 0.16 : 0.2
    })`
    ctx.beginPath()
    ctx.arc(sx, sy, Math.max(1.8, p.width * 1.15), 0, Math.PI * 2)
    ctx.fill()

    ctx.fillStyle = `rgba(${style.coreRgb[0]}, ${style.coreRgb[1]}, ${style.coreRgb[2]}, 0.96)`
    ctx.beginPath()
    ctx.arc(sx, sy, Math.max(1.2, p.width * 0.52), 0, Math.PI * 2)
    ctx.fill()

    ctx.fillStyle = `rgba(${style.highlightRgb[0]}, ${style.highlightRgb[1]}, ${
      style.highlightRgb[2]
    }, ${isWhite ? 0.28 : 0.45})`
    ctx.beginPath()
    ctx.arc(sx, sy, Math.max(0.6, p.width * 0.22), 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    return
  }

  const maxSeg = len - 2

  // Pass 1: Soft outer luminous glow
  for (let startSeg = 0; startSeg <= maxSeg; startSeg += SPAN_STRIDE) {
    const endSeg = Math.min(maxSeg, startSeg + SPAN_STRIDE - 1)
    const pStart = pts[startSeg]
    const pEnd = pts[endSeg + 1]
    const avgW = (pStart.width + pEnd.width) * 0.5

    const { startX, startY, endX, endY } = traceSpanBezier(
      ctx,
      pts,
      startSeg,
      endSeg,
      centerX
    )
    ctx.strokeStyle = makeRainbowSpanGradient(
      ctx,
      startX,
      startY,
      endX,
      endY,
      pStart.hueStep - flowPhase,
      pEnd.hueStep - flowPhase,
      theme,
      'glowRgb',
      isWhite ? 0.16 : 0.17
    )
    ctx.lineWidth = Math.max(1.6, avgW * 2.35)
    ctx.stroke()
  }

  // Pass 2: Main flowing rainbow-ink body (luminous & readable)
  for (let startSeg = 0; startSeg <= maxSeg; startSeg += SPAN_STRIDE) {
    const endSeg = Math.min(maxSeg, startSeg + SPAN_STRIDE - 1)
    const pStart = pts[startSeg]
    const pEnd = pts[endSeg + 1]
    const avgW = (pStart.width + pEnd.width) * 0.5

    const { startX, startY, endX, endY } = traceSpanBezier(
      ctx,
      pts,
      startSeg,
      endSeg,
      centerX
    )
    ctx.strokeStyle = makeRainbowSpanGradient(
      ctx,
      startX,
      startY,
      endX,
      endY,
      pStart.hueStep - flowPhase,
      pEnd.hueStep - flowPhase,
      theme,
      'coreRgb',
      isWhite ? 0.95 : 0.98
    )
    ctx.lineWidth = Math.max(1.2, avgW)
    ctx.stroke()
  }

  // Pass 3: Delicate inner liquid-light shimmer thread inside the stroke
  for (let startSeg = 0; startSeg <= maxSeg; startSeg += SPAN_STRIDE) {
    const endSeg = Math.min(maxSeg, startSeg + SPAN_STRIDE - 1)
    const pStart = pts[startSeg]
    const pEnd = pts[endSeg + 1]
    const avgW = (pStart.width + pEnd.width) * 0.5

    // Subtle traveling brightness wave inside the liquid ink (degrees -> radians)
    const midHue = (pStart.hueStep + pEnd.hueStep) * 0.5
    const wave = 0.5 + 0.5 * Math.sin(((midHue - flowPhase * 1.35) * Math.PI) / 48)
    const filamentAlpha = isWhite
      ? 0.16 + wave * 0.18
      : 0.26 + wave * 0.28

    const { startX, startY, endX, endY } = traceSpanBezier(
      ctx,
      pts,
      startSeg,
      endSeg,
      centerX
    )
    ctx.strokeStyle = makeRainbowSpanGradient(
      ctx,
      startX,
      startY,
      endX,
      endY,
      pStart.hueStep - flowPhase,
      pEnd.hueStep - flowPhase,
      theme,
      'highlightRgb',
      filamentAlpha
    )
    ctx.lineWidth = Math.max(0.65, avgW * 0.36)
    ctx.stroke()
  }

  ctx.restore()
}

export function renderAllStrokes(
  ctx: CanvasRenderingContext2D,
  strokes: HandwritingStroke[],
  width: number,
  height: number,
  dpr: number,
  theme: MagicTheme,
  flowPhase = 0
): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, width, height)
  const centerX = width * 0.5
  for (let i = 0; i < strokes.length; i++) {
    renderHandwritingStroke(ctx, strokes[i], centerX, theme, flowPhase)
  }
}

/**
 * Draws a subtle luminous rainbow starlight point right at the live pen tip
 * while the user is actively writing.
 */
export function renderActivePenTip(
  ctx: CanvasRenderingContext2D,
  pt: StrokePoint,
  centerX: number,
  theme: MagicTheme,
  flowPhase = 0
): void {
  const isWhite = theme === 'white'
  const style = getStrokeInkStyle(pt.hueStep - flowPhase, theme)
  const sx = pt.x + centerX
  const sy = pt.y

  ctx.save()
  ctx.globalCompositeOperation = isWhite ? 'source-over' : 'lighter'

  const outerR = Math.max(8, pt.width * 2.8)
  const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, outerR)
  grad.addColorStop(
    0,
    isWhite
      ? `rgba(${style.coreRgb[0]}, ${style.coreRgb[1]}, ${style.coreRgb[2]}, 0.55)`
      : `rgba(255, 255, 255, 0.85)`
  )
  grad.addColorStop(
    0.4,
    `rgba(${style.sparkleRgb[0]}, ${style.sparkleRgb[1]}, ${style.sparkleRgb[2]}, ${
      isWhite ? 0.25 : 0.45
    })`
  )
  grad.addColorStop(1, `rgba(${style.glowRgb[0]}, ${style.glowRgb[1]}, ${style.glowRgb[2]}, 0)`)

  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.arc(sx, sy, outerR, 0, Math.PI * 2)
  ctx.fill()

  ctx.restore()
}

interface EmbeddedMicroStar {
  strokeId: number
  t: number
  tangentSpeed: number
  perpOffset: number
  life: number
  maxLife: number
  blinkPhase: number
  blinkSpeed: number
  size: number
  isCross: boolean
}

/**
 * Lightweight, bounded pool of extremely tiny twinkling stars embedded inside
 * and drifting softly along the user's handwritten strokes.
 */
export class StrokeSparkleField {
  private stars: EmbeddedMicroStar[] = []
  private lastStrokeSignature = ''
  private strokeMap = new Map<number, HandwritingStroke>()
  private readonly maxStars: number

  constructor(maxStars = 72) {
    this.maxStars = maxStars
  }

  private spawnOnStroke(
    strokes: HandwritingStroke[],
    randomAge: boolean
  ): EmbeddedMicroStar | null {
    if (strokes.length === 0) return null
    const chosen = strokes[Math.floor(Math.random() * strokes.length)]
    const pts = chosen?.points
    if (!pts || pts.length === 0) return null

    const maxT = Math.max(0, pts.length - 1)
    const t = Math.random() * maxT
    const drifts = Math.random() > 0.38
    const maxLife = 1.2 + Math.random() * 1.4

    return {
      strokeId: chosen.id,
      t,
      tangentSpeed: drifts ? 0.75 + Math.random() * 1.65 : 0,
      perpOffset: (Math.random() - 0.5) * 2.4,
      life: randomAge ? Math.random() * maxLife : 0,
      maxLife,
      blinkPhase: Math.random() * Math.PI * 2,
      blinkSpeed: 5.5 + Math.random() * 6.5,
      size: 0.72 + Math.random() * 0.78,
      isCross: Math.random() > 0.58,
    }
  }

  public syncStrokes(strokes: HandwritingStroke[]): void {
    const signature = strokes.map((s) => `${s.id}:${s.points.length}`).join(',')
    if (signature === this.lastStrokeSignature) return
    this.lastStrokeSignature = signature

    this.strokeMap.clear()
    for (let i = 0; i < strokes.length; i++) {
      this.strokeMap.set(strokes[i].id, strokes[i])
    }

    if (strokes.length === 0) {
      this.stars = []
      return
    }

    const totalPoints = strokes.reduce((sum, s) => sum + s.points.length, 0)
    const targetCount = Math.min(
      this.maxStars,
      Math.max(4, Math.round(totalPoints / 6))
    )

    const valid = this.stars.filter((star) => {
      const s = this.strokeMap.get(star.strokeId)
      return Boolean(s && s.points.length > 0 && star.t <= s.points.length - 1)
    })

    while (valid.length > targetCount) {
      valid.pop()
    }
    while (valid.length < targetCount) {
      const next = this.spawnOnStroke(strokes, true)
      if (!next) break
      valid.push(next)
    }

    this.stars = valid
  }

  public updateAndRender(
    ctx: CanvasRenderingContext2D,
    strokes: HandwritingStroke[],
    centerX: number,
    theme: MagicTheme,
    flowPhase: number,
    dt: number,
    reducedMotion: boolean
  ): void {
    if (strokes.length === 0 || this.stars.length === 0) return

    const isWhite = theme === 'white'
    ctx.save()
    ctx.globalCompositeOperation = isWhite ? 'source-over' : 'lighter'

    for (let i = 0; i < this.stars.length; i++) {
      const star = this.stars[i]
      const stroke = this.strokeMap.get(star.strokeId)
      if (!stroke || stroke.points.length === 0) continue

      const pts = stroke.points
      const maxT = pts.length - 1

      if (!reducedMotion) {
        star.life += dt
        if (maxT > 0 && star.tangentSpeed > 0) {
          star.t += star.tangentSpeed * dt
          if (star.t > maxT) {
            star.t = 0
          }
        }
        if (star.life >= star.maxLife) {
          const replacement = this.spawnOnStroke(strokes, false)
          if (replacement) {
            this.stars[i] = replacement
            continue
          }
        }
      }

      const clampedT = Math.max(0, Math.min(maxT, star.t))
      const idx0 = Math.floor(clampedT)
      const idx1 = Math.min(maxT, idx0 + 1)
      const frac = clampedT - idx0
      const p0 = pts[idx0]
      const p1 = pts[idx1]

      const xBase = p0.x + (p1.x - p0.x) * frac + centerX
      const yBase = p0.y + (p1.y - p0.y) * frac
      const hue = p0.hueStep + (p1.hueStep - p0.hueStep) * frac

      // Offset slightly along the local stroke normal so sparkles stay inside the letter
      let nx = 0
      let ny = 0
      if (idx1 !== idx0) {
        const dx = p1.x - p0.x
        const dy = p1.y - p0.y
        const segLen = Math.hypot(dx, dy)
        if (segLen > 0.01) {
          nx = -dy / segLen
          ny = dx / segLen
        }
      }

      const x = xBase + nx * star.perpOffset
      const y = yBase + ny * star.perpOffset

      const lifeProgress = star.life / star.maxLife
      const fadeEnvelope = reducedMotion
        ? 0.72
        : Math.sin(Math.PI * lifeProgress)
      const blinkPulse = reducedMotion
        ? 1
        : 0.32 +
          0.68 * (0.5 + 0.5 * Math.sin(star.life * star.blinkSpeed + star.blinkPhase))

      const alpha = fadeEnvelope * blinkPulse * (isWhite ? 0.78 : 0.92)
      if (alpha <= 0.03) continue

      const ink = getStrokeInkStyle(hue - flowPhase, theme)
      const [r, g, b] = ink.sparkleRgb

      if (star.isCross) {
        const arm = star.size * 1.9
        const pinch = Math.max(0.24, star.size * 0.22)

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha * 0.26})`
        ctx.beginPath()
        ctx.arc(x, y, star.size * 1.45, 0, Math.PI * 2)
        ctx.fill()

        ctx.fillStyle = isWhite
          ? `rgba(${r}, ${g}, ${b}, ${alpha * 0.88})`
          : `rgba(255, 255, 255, ${alpha * 0.94})`
        ctx.beginPath()
        ctx.moveTo(x, y - arm)
        ctx.lineTo(x + pinch, y - pinch)
        ctx.lineTo(x + arm, y)
        ctx.lineTo(x + pinch, y + pinch)
        ctx.lineTo(x, y + arm)
        ctx.lineTo(x - pinch, y + pinch)
        ctx.lineTo(x - arm, y)
        ctx.lineTo(x - pinch, y - pinch)
        ctx.closePath()
        ctx.fill()
      } else {
        // Tiny glowing pinpoint twinkle inside the stroke
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha * 0.34})`
        ctx.beginPath()
        ctx.arc(x, y, star.size * 1.55, 0, Math.PI * 2)
        ctx.fill()

        ctx.fillStyle = isWhite
          ? `rgba(${r}, ${g}, ${b}, ${alpha * 0.9})`
          : `rgba(255, 255, 255, ${alpha * 0.96})`
        ctx.beginPath()
        ctx.arc(x, y, Math.max(0.55, star.size * 0.65), 0, Math.PI * 2)
        ctx.fill()
      }
    }

    ctx.restore()
  }
}

function pointToSegmentDistSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax
  const dy = by - ay
  const lenSq = dx * dx + dy * dy
  if (lenSq === 0) {
    const ex = px - ax
    const ey = py - ay
    return ex * ex + ey * ey
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq))
  const projX = ax + t * dx
  const projY = ay + t * dy
  const distX = px - projX
  const distY = py - projY
  return distX * distX + distY * distY
}

export interface EraseStrokesResult {
  strokes: HandwritingStroke[]
  changed: boolean
}

/**
 * Localized circular stroke-segment splitter eraser.
 * Subdivides only segments near the eraser capsule (x1,y1 -> x2,y2) and
 * cleanly splits intersecting strokes around the circular brush radius,
 * preserving all untouched portions, letters, and words intact.
 */
export function eraseCircularBrushFromStrokes(
  strokes: HandwritingStroke[],
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  eraserRadius: number,
  allocateId: () => number
): EraseStrokesResult {
  const margin = eraserRadius + 8
  const minEx = Math.min(x1, x2) - margin
  const maxEx = Math.max(x1, x2) + margin
  const minEy = Math.min(y1, y2) - margin
  const maxEy = Math.max(y1, y2) + margin
  const rSq = eraserRadius * eraserRadius

  const nextStrokes: HandwritingStroke[] = []
  let changed = false

  for (let sIdx = 0; sIdx < strokes.length; sIdx++) {
    const stroke = strokes[sIdx]
    const pts = stroke.points
    if (pts.length === 0) continue

    // Fast stroke-level bounding box check
    let sMinX = pts[0].x
    let sMaxX = pts[0].x
    let sMinY = pts[0].y
    let sMaxY = pts[0].y
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i]
      if (p.x < sMinX) sMinX = p.x
      if (p.x > sMaxX) sMaxX = p.x
      if (p.y < sMinY) sMinY = p.y
      if (p.y > sMaxY) sMaxY = p.y
    }

    if (sMaxX < minEx || sMinX > maxEx || sMaxY < minEy || sMinY > maxEy) {
      nextStrokes.push(stroke)
      continue
    }

    if (pts.length === 1) {
      const p = pts[0]
      const hitR = eraserRadius + p.width * 0.45
      if (pointToSegmentDistSq(p.x, p.y, x1, y1, x2, y2) <= hitR * hitR) {
        changed = true
      } else {
        nextStrokes.push(stroke)
      }
      continue
    }

    // Refine only segments overlapping the eraser bounding box for smooth cuts
    const refined: StrokePoint[] = [pts[0]]
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]
      const b = pts[i + 1]
      const segMinX = Math.min(a.x, b.x)
      const segMaxX = Math.max(a.x, b.x)
      const segMinY = Math.min(a.y, b.y)
      const segMaxY = Math.max(a.y, b.y)

      if (
        segMaxX >= minEx &&
        segMinX <= maxEx &&
        segMaxY >= minEy &&
        segMinY <= maxEy
      ) {
        const segLen = Math.hypot(b.x - a.x, b.y - a.y)
        const subSteps = Math.max(1, Math.ceil(segLen / 2.2))
        for (let k = 1; k <= subSteps; k++) {
          const t = k / subSteps
          refined.push({
            x: a.x + (b.x - a.x) * t,
            y: a.y + (b.y - a.y) * t,
            pressure: a.pressure + (b.pressure - a.pressure) * t,
            hueStep: a.hueStep + (b.hueStep - a.hueStep) * t,
            width: a.width + (b.width - a.width) * t,
          })
        }
      } else {
        refined.push(b)
      }
    }

    let anyHit = false
    const survivingRuns: StrokePoint[][] = []
    let currentRun: StrokePoint[] = []

    for (let i = 0; i < refined.length; i++) {
      const p = refined[i]
      const isHit = pointToSegmentDistSq(p.x, p.y, x1, y1, x2, y2) <= rSq
      if (isHit) {
        anyHit = true
        if (currentRun.length > 0) {
          survivingRuns.push(currentRun)
          currentRun = []
        }
      } else {
        currentRun.push(p)
      }
    }
    if (currentRun.length > 0) {
      survivingRuns.push(currentRun)
    }

    if (!anyHit) {
      nextStrokes.push(stroke)
      continue
    }

    changed = true
    for (let rIdx = 0; rIdx < survivingRuns.length; rIdx++) {
      const run = survivingRuns[rIdx]
      if (run.length >= 2) {
        nextStrokes.push({
          id: allocateId(),
          points: run,
        })
      }
    }
  }

  return { strokes: nextStrokes, changed }
}

export function computeCalligraphicWidth(
  prevWidth: number,
  dist: number,
  dtMs: number,
  pressure: number,
  pointerType: string
): number {
  const safeDt = Math.max(4, dtMs)
  const velocity = dist / safeDt
  const speedFactor = Math.max(0, Math.min(1, velocity / 2.2))

  const baseMin = 2.1
  const baseMax = pointerType === 'pen' ? 5.6 : 4.4
  const pressureInfluence = pointerType === 'pen' ? 0.4 + pressure * 0.8 : 0.72
  const rawTarget = (baseMax - speedFactor * (baseMax - baseMin)) * pressureInfluence
  const clamped = Math.max(1.9, Math.min(6.0, rawTarget))
  return prevWidth * 0.68 + clamped * 0.32
}

export function exportHandwritingPng(
  strokes: HandwritingStroke[],
  width: number,
  height: number,
  theme: MagicTheme,
  flowPhase = 0
): void {
  if (strokes.length === 0 || width <= 0 || height <= 0) return
  const scale = 2
  const out = document.createElement('canvas')
  out.width = Math.floor(width * scale)
  out.height = Math.floor(height * scale)

  const ctx = out.getContext('2d')
  if (!ctx) return

  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.fillStyle = theme === 'white' ? '#ffffff' : '#000000'
  ctx.fillRect(0, 0, width, height)

  const centerX = width * 0.5
  for (const stroke of strokes) {
    renderHandwritingStroke(ctx, stroke, centerX, theme, flowPhase)
    const step = Math.max(8, Math.floor(stroke.points.length / 8))
    for (let i = 1; i < stroke.points.length; i += step) {
      const pt: StrokePoint = stroke.points[i]
      const style = getStrokeInkStyle(pt.hueStep - flowPhase, theme)
      const [r, g, b] = style.sparkleRgb
      const offsetX = Math.sin(i * 1.7 + stroke.id) * 1.4
      const offsetY = Math.cos(i * 2.3 + stroke.id) * 1.4
      ctx.fillStyle =
        theme === 'white'
          ? `rgba(${r}, ${g}, ${b}, 0.72)`
          : `rgba(255, 255, 255, 0.88)`
      ctx.beginPath()
      ctx.arc(pt.x + centerX + offsetX, pt.y + offsetY, 0.95, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  out.toBlob((blob) => {
    if (!blob) return
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `magic-hand-${theme}.png`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }, 'image/png')
}
