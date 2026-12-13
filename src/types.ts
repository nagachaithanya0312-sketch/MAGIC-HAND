export type MagicTheme = 'black' | 'white'

export type AppPhase = 'opening' | 'portal' | 'entering' | 'writing'

export type ScriptStyle = 'handwritten' | 'calligraphy'

export type DrawingTool = 'pen' | 'eraser'

export interface CharColor {
  cssColor: string
  glowCss: string
  rgb: [number, number, number]
}

export interface CharacterToken {
  id: number
  char: string
  hueStep: number
  color: CharColor
  isNew: boolean
}

export interface StrokePoint {
  /** Horizontal offset relative to canvas horizontal center (CSS px) */
  x: number
  /** Vertical offset relative to canvas top (CSS px) */
  y: number
  /** Normalized stylus/touch pressure (0..1) */
  pressure: number
  /** Continuous rainbow progression index */
  hueStep: number
  /** Computed calligraphic stroke width (CSS px) */
  width: number
}

export interface HandwritingStroke {
  id: number
  points: StrokePoint[]
}

export interface ParticleEmitterHandle {
  emitNibSpark: (x: number, y: number, rgb?: [number, number, number]) => void
  emitLetterPixels: (x: number, y: number, rgb: [number, number, number]) => void
  emitTrailSegment: (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    rgb: [number, number, number]
  ) => void
  emitStarSparkle: (
    x: number,
    y: number,
    rgb: [number, number, number],
    vx?: number,
    vy?: number
  ) => void
  emitWritingSparks: (
    x: number,
    y: number,
    rgb: [number, number, number],
    dirX: number,
    dirY: number,
    triggerFlash?: boolean
  ) => void
  emitSwipeTrail: (
    x: number,
    y: number,
    progress: number,
    theme: MagicTheme
  ) => void
  emitPortalBurst: (x: number, y: number, theme: MagicTheme) => void
}
