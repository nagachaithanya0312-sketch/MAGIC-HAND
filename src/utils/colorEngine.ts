import type { CharColor, MagicTheme } from '../types'

const BLACK_MAGIC_STOPS: Array<[number, number, number]> = [
  [185, 92, 74],
  [215, 90, 77],
  [262, 86, 78],
  [312, 86, 77],
  [345, 88, 76],
  [36, 92, 75],
  [148, 82, 73],
]

const WHITE_MAGIC_STOPS: Array<[number, number, number]> = [
  [218, 48, 38],
  [264, 42, 42],
  [318, 46, 40],
  [348, 48, 42],
  [26, 48, 39],
  [162, 46, 34],
  [196, 50, 36],
]

export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hue = ((h % 360) + 360) % 360
  const sat = Math.max(0, Math.min(100, s)) / 100
  const light = Math.max(0, Math.min(100, l)) / 100

  const c = (1 - Math.abs(2 * light - 1)) * sat
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1))
  const m = light - c / 2

  let r1 = 0
  let g1 = 0
  let b1 = 0

  if (hue < 60) {
    r1 = c; g1 = x; b1 = 0
  } else if (hue < 120) {
    r1 = x; g1 = c; b1 = 0
  } else if (hue < 180) {
    r1 = 0; g1 = c; b1 = x
  } else if (hue < 240) {
    r1 = 0; g1 = x; b1 = c
  } else if (hue < 300) {
    r1 = x; g1 = 0; b1 = c
  } else {
    r1 = c; g1 = 0; b1 = x
  }

  return [
    Math.round((r1 + m) * 255),
    Math.round((g1 + m) * 255),
    Math.round((b1 + m) * 255),
  ]
}

function interpolateStops(
  stops: Array<[number, number, number]>,
  stepValue: number
): [number, number, number] {
  const len = stops.length
  const normalized = ((stepValue % len) + len) % len
  const idx = Math.floor(normalized)
  const nextIdx = (idx + 1) % len
  const t = normalized - idx
  const smoothT = 0.5 - 0.5 * Math.cos(t * Math.PI)

  const [h1, s1, l1] = stops[idx]
  const [h2, s2, l2] = stops[nextIdx]

  let dh = h2 - h1
  if (dh > 180) dh -= 360
  if (dh < -180) dh += 360

  return [
    (h1 + dh * smoothT + 360) % 360,
    s1 + (s2 - s1) * smoothT,
    l1 + (l2 - l1) * smoothT,
  ]
}

function shortestHueDist(a: number, b: number): number {
  let d = ((a - b) % 360 + 540) % 360 - 180
  if (d < -180) d += 360
  return Math.abs(d)
}

export function advanceHueStep(currentStep: number, char: string): number {
  if (char === '\n') return currentStep + 0.55
  if (char === ' ') return currentStep + 0.24
  if (/[.,!?;:—\-]/.test(char)) return currentStep + 0.38
  return currentStep + 0.165
}

export function getCharColor(hueStep: number, theme: MagicTheme): CharColor {
  if (theme === 'black') {
    const [h, s, l] = interpolateStops(BLACK_MAGIC_STOPS, hueStep)
    const rgb = hslToRgb(h, s, l)
    const glowRgb = hslToRgb(h, Math.min(100, s + 6), Math.max(58, l - 10))
    return {
      cssColor: `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`,
      glowCss: `0 0 11px rgba(${glowRgb[0]}, ${glowRgb[1]}, ${glowRgb[2]}, 0.36)`,
      rgb,
    }
  }

  const [h, s, l] = interpolateStops(WHITE_MAGIC_STOPS, hueStep)
  const rgb = hslToRgb(h, s, l)
  const pastelHaloRgb = hslToRgb(h, 74, 72)
  return {
    cssColor: `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`,
    glowCss: `0 0 12px rgba(${pastelHaloRgb[0]}, ${pastelHaloRgb[1]}, ${pastelHaloRgb[2]}, 0.34)`,
    rgb: pastelHaloRgb,
  }
}

export function getActiveCursorColor(hueStep: number, theme: MagicTheme): CharColor {
  return getCharColor(hueStep, theme)
}

export interface InkStrokeStyle {
  hueDeg: number
  coreRgb: [number, number, number]
  glowRgb: [number, number, number]
  highlightRgb: [number, number, number]
  sparkleRgb: [number, number, number]
}

/**
 * Smooth monotonic bijection across 0–360° that lingers gently across bright
 * cool luminous hues (mint, emerald, turquoise, aqua, cyan, sky blue, electric
 * blue, lavender, violet, magenta, hot pink) while traversing the entire wheel.
 */
function mapVibrantHue(hueDeg: number): number {
  const wrapped = ((hueDeg % 360) + 360) % 360
  const warped = wrapped - 18 * Math.sin(((wrapped - 210) * Math.PI) / 180)
  return ((warped % 360) + 360) % 360
}

/**
 * Generates continuously changing, bright, cool-luminous rainbow colors across
 * the complete 0–360° HSL spectrum with high saturation and elevated
 * perceptual brightness—eliminating dark, muddy, or nearly black ink on both
 * Black Magic (#000000) and White Magic (#ffffff).
 */
export function getRainbowColorByHue(hueDeg: number, theme: MagicTheme): InkStrokeStyle {
  const h = mapVibrantHue(hueDeg)

  if (theme === 'black') {
    const blueVioletLift = Math.exp(-Math.pow(shortestHueDist(h, 250) / 56, 2))
    const coralPinkLift = Math.exp(-Math.pow(shortestHueDist(h, 350) / 40, 2))
    const yellowTrim = Math.exp(-Math.pow(shortestHueDist(h, 58) / 28, 2))

    const coreL = 70 + 9 * blueVioletLift + 5 * coralPinkLift - 2 * yellowTrim
    const glowL = 64 + 8 * blueVioletLift + 3 * coralPinkLift
    const sparkleL = 77 + 6 * blueVioletLift

    return {
      hueDeg: h,
      coreRgb: hslToRgb(h, 98, coreL),
      glowRgb: hslToRgb(h, 100, glowL),
      highlightRgb: hslToRgb((h + 8) % 360, 96, 90),
      sparkleRgb: hslToRgb((h + 10) % 360, 100, sparkleL),
    }
  }

  // White Magic: bright cool-electric jewel shades with crisp contrast on white
  const blueVioletLift = Math.exp(-Math.pow(shortestHueDist(h, 248) / 54, 2))
  const pinkCoralLift = Math.exp(-Math.pow(shortestHueDist(h, 344) / 38, 2))
  const yellowBalance = Math.exp(-Math.pow(shortestHueDist(h, 58) / 32, 2))
  const mintCyanBalance = Math.exp(-Math.pow(shortestHueDist(h, 155) / 48, 2))

  const coreL =
    56 + 8 * blueVioletLift + 4 * pinkCoralLift - 6 * yellowBalance - 5 * mintCyanBalance
  const glowL = 72 + 4 * blueVioletLift - 3 * yellowBalance
  const highlightL = 68 + 5 * blueVioletLift - 4 * yellowBalance
  const sparkleL =
    59 + 7 * blueVioletLift + 3 * pinkCoralLift - 4 * yellowBalance - 4 * mintCyanBalance

  return {
    hueDeg: h,
    coreRgb: hslToRgb(h, 96, coreL),
    glowRgb: hslToRgb(h, 95, glowL),
    highlightRgb: hslToRgb((h + 8) % 360, 96, highlightL),
    sparkleRgb: hslToRgb((h + 10) % 360, 98, sparkleL),
  }
}

export function getStrokeInkStyle(hueDeg: number, theme: MagicTheme): InkStrokeStyle {
  return getRainbowColorByHue(hueDeg, theme)
}
