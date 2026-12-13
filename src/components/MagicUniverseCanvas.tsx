import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import type { AppPhase, MagicTheme } from '../types'

interface MagicUniverseCanvasProps {
  theme: MagicTheme
  phase: AppPhase
  swipeProgress: number
  writingPulse: number
  focalPoint: { x: number; y: number }
  reducedMotion: boolean
}

const VERTEX_SHADER = /* glsl */ `
  attribute float aSeed;
  attribute float aSize;
  attribute float aBirth;
  attribute vec3 aBlackColor;
  attribute vec3 aWhiteColor;
  attribute float aLayer;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uReveal;
  uniform float uThemeMix;
  uniform float uSwipe;
  uniform float uActivity;
  uniform float uReduced;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vLayer;
  varying float vTwinkle;

  void main() {
    vec3 pos = position;

    float motionScale = mix(1.0, 0.12, uReduced);

    // Gentle organic 3D drift
    float t = uTime * (0.28 + aSeed * 0.22) * motionScale;
    pos.x += sin(t + aSeed * 19.0) * (0.35 + aLayer * 0.25);
    pos.y += cos(t * 0.85 + aSeed * 27.0) * (0.32 + aLayer * 0.2);

    // Forward depth breathing + swipe warp response
    float zDrift = mod(pos.z + uTime * 0.35 * motionScale + uSwipe * 6.5, 22.0) - 11.0;
    pos.z = mix(pos.z, zDrift, 0.85);

    // Subtle radial pull during swipe-to-enter
    float radialExpansion = 1.0 + uSwipe * 0.16 * (1.0 - aLayer * 0.4);
    pos.xy *= radialExpansion;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float depthScale = 14.0 / max(2.2, -mvPosition.z);
    float activityBoost = 1.0 + uActivity * 0.22;
    gl_PointSize = aSize * uPixelRatio * depthScale * activityBoost;
    gl_PointSize = clamp(gl_PointSize, 1.5, 28.0);

    // Birth fade across the initial opening black void
    float birthFade = smoothstep(aBirth, aBirth + 0.26, uReveal);

    // Gentle individual twinkle
    float twinkle = 0.65 + 0.35 * sin(uTime * (1.2 + aSeed * 2.1) + aSeed * 41.0);
    vTwinkle = mix(1.0, twinkle, motionScale);

    // Distance attenuation so foreground/background fade cleanly
    float distFade = smoothstep(-14.0, -3.5, mvPosition.z) * (1.0 - smoothstep(-1.5, 1.0, mvPosition.z));

    vColor = mix(aBlackColor, aWhiteColor, uThemeMix);
    float baseAlpha = mix(0.82, 0.16, aLayer);
    float themeAlphaBoost = mix(1.0, 0.92, uThemeMix);
    vAlpha = birthFade * distFade * baseAlpha * themeAlphaBoost * (0.85 + uActivity * 0.25);
    vLayer = aLayer;
  }
`

const FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vLayer;
  varying float vTwinkle;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    // Layer 0 = tiny crisp glowing pixels; Layer 1 = soft bokeh motes
    float pixelCore = smoothstep(0.46, 0.06, d);
    float diamondHint = max(0.0, 1.0 - (abs(uv.x) + abs(uv.y)) * 2.2);
    float crispPixel = mix(pixelCore * pixelCore, max(pixelCore * 0.85, diamondHint * 0.7), 0.38);

    float softBokeh = smoothstep(0.5, 0.0, d);
    softBokeh = pow(softBokeh, 2.2);

    float shape = mix(crispPixel, softBokeh, vLayer);
    float alpha = shape * vAlpha * vTwinkle;

    gl_FragColor = vec4(vColor, alpha);
  }
`

const BLACK_RGB_PALETTE: Array<[number, number, number]> = [
  [0.46, 0.94, 1.0],  // Cyan glow
  [0.78, 0.62, 1.0],  // Violet prism
  [1.0, 0.56, 0.82],  // Neon rose
  [0.98, 0.87, 0.56], // Starlight gold
  [0.52, 1.0, 0.80],  // Mint aura
  [0.95, 0.97, 1.0],  // Pure star white
]

const WHITE_PASTEL_PALETTE: Array<[number, number, number]> = [
  [0.74, 0.62, 0.90], // Soft lavender
  [0.92, 0.65, 0.77], // Pastel rose quartz
  [0.56, 0.78, 0.88], // Sky mist
  [0.60, 0.84, 0.76], // Seafoam pastel
  [0.93, 0.74, 0.60], // Warm peach
  [0.66, 0.72, 0.88], // Periwinkle mist
]

export function MagicUniverseCanvas({
  theme,
  phase,
  swipeProgress,
  writingPulse,
  focalPoint,
  reducedMotion,
}: MagicUniverseCanvasProps) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const stateRef = useRef({
    theme,
    phase,
    swipeProgress,
    writingPulse,
    focalPoint,
    reducedMotion,
  })

  stateRef.current = {
    theme,
    phase,
    swipeProgress,
    writingPulse,
    focalPoint,
    reducedMotion,
  }

  useEffect(() => {
    const container = hostRef.current
    if (!container) return

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: true,
        powerPreference: 'high-performance',
      })
    } catch {
      return
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    renderer.setPixelRatio(dpr)
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight)
    renderer.setClearColor(0x000000, 0)
    renderer.domElement.style.display = 'block'
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    container.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(
      52,
      (container.clientWidth || window.innerWidth) /
        Math.max(1, container.clientHeight || window.innerHeight),
      0.1,
      50
    )
    camera.position.z = 9.5

    const isMobile = (container.clientWidth || window.innerWidth) < 768
    const count = isMobile ? 250 : 380

    const positions = new Float32Array(count * 3)
    const seeds = new Float32Array(count)
    const sizes = new Float32Array(count)
    const births = new Float32Array(count)
    const blackColors = new Float32Array(count * 3)
    const whiteColors = new Float32Array(count * 3)
    const layers = new Float32Array(count)

    for (let i = 0; i < count; i++) {
      const isBokeh = i % 5 === 0
      const spreadX = isMobile ? 12 : 18
      const spreadY = 14
      positions[i * 3] = (Math.random() - 0.5) * spreadX
      positions[i * 3 + 1] = (Math.random() - 0.5) * spreadY
      positions[i * 3 + 2] = -Math.random() * 14 + 2.5

      seeds[i] = Math.random()
      layers[i] = isBokeh ? 1.0 : 0.0
      sizes[i] = isBokeh ? 8.0 + Math.random() * 10.0 : 1.8 + Math.random() * 2.4
      // Staggered appearance during the first moments of opening
      births[i] = 0.05 + Math.random() * 0.72

      const bc = BLACK_RGB_PALETTE[i % BLACK_RGB_PALETTE.length]
      blackColors[i * 3] = bc[0]
      blackColors[i * 3 + 1] = bc[1]
      blackColors[i * 3 + 2] = bc[2]

      const wc = WHITE_PASTEL_PALETTE[i % WHITE_PASTEL_PALETTE.length]
      whiteColors[i * 3] = wc[0]
      whiteColors[i * 3 + 1] = wc[1]
      whiteColors[i * 3 + 2] = wc[2]
    }

    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1))
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))
    geometry.setAttribute('aBirth', new THREE.BufferAttribute(births, 1))
    geometry.setAttribute('aBlackColor', new THREE.BufferAttribute(blackColors, 3))
    geometry.setAttribute('aWhiteColor', new THREE.BufferAttribute(whiteColors, 3))
    geometry.setAttribute('aLayer', new THREE.BufferAttribute(layers, 1))

    const uniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: dpr },
      uReveal: { value: stateRef.current.reducedMotion ? 1.0 : 0.0 },
      uThemeMix: { value: stateRef.current.theme === 'white' ? 1.0 : 0.0 },
      uSwipe: { value: 0.0 },
      uActivity: { value: 0.0 },
      uReduced: { value: stateRef.current.reducedMotion ? 1.0 : 0.0 },
    }

    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    })

    const points = new THREE.Points(geometry, material)
    scene.add(points)

    let lastTime = performance.now()
    let revealTimer = stateRef.current.reducedMotion ? 2.5 : 0
    let smoothPulse = 0
    let prevWritingPulse = stateRef.current.writingPulse
    let rafId = 0

    const handleResize = () => {
      const width = container.clientWidth || window.innerWidth
      const height = Math.max(1, container.clientHeight || window.innerHeight)
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2)
      renderer.setPixelRatio(nextDpr)
      renderer.setSize(width, height)
      uniforms.uPixelRatio.value = nextDpr
      camera.aspect = width / height
      camera.updateProjectionMatrix()
    }

    const ro = new ResizeObserver(handleResize)
    ro.observe(container)

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate)

      if (document.hidden) {
        lastTime = now
        return
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000))
      lastTime = now

      const {
        theme: curTheme,
        phase: curPhase,
        swipeProgress: curSwipe,
        writingPulse: curWritingPulse,
        focalPoint: curFocal,
        reducedMotion: curReduced,
      } = stateRef.current

      uniforms.uTime.value += dt
      uniforms.uReduced.value = curReduced ? 1.0 : 0.0

      // Smooth reveal starting after a brief pure-black breath (~0.25s)
      if (curPhase !== 'opening' || curReduced) {
        uniforms.uReveal.value += (1.0 - uniforms.uReveal.value) * Math.min(1, dt * 4.5)
      } else {
        revealTimer += dt
        const targetReveal = Math.min(1, Math.max(0, (revealTimer - 0.25) / 1.85))
        uniforms.uReveal.value += (targetReveal - uniforms.uReveal.value) * Math.min(1, dt * 3.5)
      }

      // Smooth theme transition between Black Magic (0) and White Magic (1)
      const targetThemeMix = curTheme === 'white' ? 1.0 : 0.0
      uniforms.uThemeMix.value += (targetThemeMix - uniforms.uThemeMix.value) * Math.min(1, dt * 4.2)

      // Smooth swipe-to-enter parallax boost
      const targetSwipe = curPhase === 'entering' ? 1.0 : curSwipe
      uniforms.uSwipe.value += (targetSwipe - uniforms.uSwipe.value) * Math.min(1, dt * 8.0)

      // Trigger subtle pulse when typing increments writingPulse
      if (curWritingPulse !== prevWritingPulse) {
        prevWritingPulse = curWritingPulse
        smoothPulse = Math.min(1.0, smoothPulse + 0.45)
      }
      smoothPulse = Math.max(0, smoothPulse - dt * 1.15)
      uniforms.uActivity.value = smoothPulse

      // Gentle camera parallax responding to pointer/caret & writing depth
      const parallaxAmp = curReduced ? 0.06 : 0.42
      const targetCamX = curFocal.x * parallaxAmp
      const targetCamY = -curFocal.y * parallaxAmp * 0.75
      const targetCamZ = curPhase === 'entering' ? 7.6 : curPhase === 'writing' ? 8.8 : 9.5 - curSwipe * 0.8

      camera.position.x += (targetCamX - camera.position.x) * Math.min(1, dt * 3.0)
      camera.position.y += (targetCamY - camera.position.y) * Math.min(1, dt * 3.0)
      camera.position.z += (targetCamZ - camera.position.z) * Math.min(1, dt * 3.6)

      renderer.render(scene, camera)
    }

    rafId = requestAnimationFrame(animate)

    return () => {
      cancelAnimationFrame(rafId)
      ro.disconnect()
      geometry.dispose()
      material.dispose()
      renderer.dispose()
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
    }
  }, [])

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="universe-canvas-host"
    />
  )
}
