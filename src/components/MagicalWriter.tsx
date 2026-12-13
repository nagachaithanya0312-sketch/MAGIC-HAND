import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import type {
  DrawingTool,
  HandwritingStroke,
  MagicTheme,
  ParticleEmitterHandle,
  StrokePoint,
} from '../types'
import { getStrokeInkStyle } from '../utils/colorEngine'
import {
  StrokeSparkleField,
  computeCalligraphicWidth,
  eraseCircularBrushFromStrokes,
  exportHandwritingPng,
  renderActivePenTip,
  renderAllStrokes,
  renderHandwritingStroke,
} from '../utils/handwritingRenderer'
import { WritingSparkEngine } from '../utils/writingSparkEngine'

interface MagicalWriterProps {
  visible: boolean
  theme: MagicTheme
  reducedMotion: boolean
  particleRef: React.RefObject<ParticleEmitterHandle | null>
  onToggleTheme: () => void
  onTypingActivity: (normX: number, normY: number) => void
  onReturnToPortal: () => void
}

const STORAGE_KEY = 'magic-hand:strokes-v1'
const MAX_HISTORY = 50
const ERASER_SIZES = [
  { label: 'Small eraser', radius: 11, dotPx: 6 },
  { label: 'Medium eraser', radius: 19, dotPx: 9 },
  { label: 'Large eraser', radius: 30, dotPx: 13 },
] as const

function loadPersistedStrokes(): HandwritingStroke[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (s): s is HandwritingStroke =>
        s &&
        typeof s.id === 'number' &&
        Array.isArray(s.points) &&
        s.points.length > 0
    )
  } catch {
    return []
  }
}

export function MagicalWriter({
  visible,
  theme,
  reducedMotion,
  particleRef,
  onToggleTheme,
  onTypingActivity,
  onReturnToPortal,
}: MagicalWriterProps) {
  const [historyState, setHistoryState] = useState<{
    stack: HandwritingStroke[][]
    index: number
  }>(() => ({
    stack: [loadPersistedStrokes()],
    index: 0,
  }))
  const [tool, setTool] = useState<DrawingTool>('pen')
  const [eraserRadius, setEraserRadius] = useState<number>(19)
  const [isDrawing, setIsDrawing] = useState(false)
  const [savedNotice, setSavedNotice] = useState(false)
  const [hoverVisible, setHoverVisible] = useState(false)

  const strokes = historyState.stack[historyState.index] ?? []
  const canUndo = historyState.index > 0
  const canRedo = historyState.index < historyState.stack.length - 1

  const stageRef = useRef<HTMLDivElement | null>(null)
  const committedCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const activeCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const sparkCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const hoverNibRef = useRef<HTMLDivElement | null>(null)

  const strokesRef = useRef<HandwritingStroke[]>(strokes)
  strokesRef.current = strokes

  const sizeRef = useRef({ width: 0, height: 0, dpr: 1 })
  const nextStrokeIdRef = useRef(
    strokes.reduce((max, s) => Math.max(max, s.id), 0) + 1
  )
  // Continuous hue in full 0-360+ degrees
  const hueCursorRef = useRef(185)
  const flowPhaseRef = useRef(0)
  const sparkleFieldRef = useRef(new StrokeSparkleField(72))
  const activeSparkleFieldRef = useRef(new StrokeSparkleField(24))
  const sparkEngineRef = useRef(new WritingSparkEngine())
  const wasCommittedEmptyRef = useRef(true)
  const activePointerIdRef = useRef<number | null>(null)
  const activeStrokeRef = useRef<HandwritingStroke | null>(null)
  const lastSampleMetaRef = useRef({
    time: 0,
    width: 3.2,
    screenX: 0,
    screenY: 0,
    sparkleDist: 0,
    flashDist: 0,
    pulseAt: 0,
  })
  const eraserSessionRef = useRef<{
    active: boolean
    removedAny: boolean
    workingStrokes: HandwritingStroke[]
    prevX: number
    prevY: number
  }>({
    active: false,
    removedAny: false,
    workingStrokes: [],
    prevX: 0,
    prevY: 0,
  })
  const savedTimerRef = useRef<number | null>(null)

  // Persist handwriting automatically until cleared or erased
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(strokes))
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [strokes])

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current)
    }
  }, [])

  const pushHistory = useCallback((nextStrokes: HandwritingStroke[]) => {
    setHistoryState(({ stack, index }) => {
      const sliced = stack.slice(0, index + 1)
      const combined = [...sliced, nextStrokes]
      if (combined.length > MAX_HISTORY) {
        const trimmed = combined.slice(combined.length - MAX_HISTORY)
        return { stack: trimmed, index: trimmed.length - 1 }
      }
      return { stack: combined, index: combined.length - 1 }
    })
  }, [])

  const handleUndo = useCallback(() => {
    setHistoryState(({ stack, index }) => ({
      stack,
      index: Math.max(0, index - 1),
    }))
  }, [])

  const handleRedo = useCallback(() => {
    setHistoryState(({ stack, index }) => ({
      stack,
      index: Math.min(stack.length - 1, index + 1),
    }))
  }, [])

  const handleClear = useCallback(() => {
    if (strokesRef.current.length === 0) return
    sparkEngineRef.current.clear()
    pushHistory([])
    const stage = stageRef.current
    if (stage) {
      const rect = stage.getBoundingClientRect()
      particleRef.current?.emitPortalBurst(
        rect.left + rect.width * 0.5,
        rect.top + rect.height * 0.45,
        theme
      )
    }
  }, [particleRef, pushHistory, theme])

  const handleSave = useCallback(() => {
    const { width, height } = sizeRef.current
    if (strokesRef.current.length === 0 || width <= 0 || height <= 0) return
    exportHandwritingPng(
      strokesRef.current,
      width,
      height,
      theme,
      reducedMotion ? 0 : flowPhaseRef.current
    )
    setSavedNotice(true)
    if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current)
    savedTimerRef.current = window.setTimeout(() => setSavedNotice(false), 1800)
  }, [reducedMotion, theme])

  // Desktop keyboard shortcuts (Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl/Cmd+Y)
  useEffect(() => {
    if (!visible) return
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) {
          handleRedo()
        } else {
          handleUndo()
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        handleRedo()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleRedo, handleUndo, visible])

  const redrawCommitted = useCallback(
    (overrideStrokes?: HandwritingStroke[], dt = 0) => {
      const canvas = committedCanvasRef.current
      if (!canvas) return
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      const { width, height, dpr } = sizeRef.current
      if (width <= 0 || height <= 0) return

      const targetStrokes =
        overrideStrokes ??
        (eraserSessionRef.current.active
          ? eraserSessionRef.current.workingStrokes
          : strokesRef.current)

      if (targetStrokes.length === 0) {
        if (!wasCommittedEmptyRef.current) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
          ctx.clearRect(0, 0, width, height)
          wasCommittedEmptyRef.current = true
          sparkleFieldRef.current.syncStrokes(targetStrokes)
        }
        return
      }

      wasCommittedEmptyRef.current = false
      const flow = flowPhaseRef.current
      renderAllStrokes(ctx, targetStrokes, width, height, dpr, theme, flow)
      sparkleFieldRef.current.syncStrokes(targetStrokes)
      sparkleFieldRef.current.updateAndRender(
        ctx,
        targetStrokes,
        width * 0.5,
        theme,
        flow,
        dt,
        false
      )
    },
    [theme]
  )

  const redrawActive = useCallback(
    (dt = 0) => {
      const canvas = activeCanvasRef.current
      if (!canvas) return
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      const { width, height, dpr } = sizeRef.current
      if (width <= 0 || height <= 0) return

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)
      const active = activeStrokeRef.current
      if (active) {
        const flow = flowPhaseRef.current
        const centerX = width * 0.5
        renderHandwritingStroke(ctx, active, centerX, theme, flow)

        const activeList = [active]
        activeSparkleFieldRef.current.syncStrokes(activeList)
        activeSparkleFieldRef.current.updateAndRender(
          ctx,
          activeList,
          centerX,
          theme,
          flow,
          dt,
          false
        )

        const tipPt = active.points[active.points.length - 1]
        if (tipPt) {
          renderActivePenTip(ctx, tipPt, centerX, theme, flow)
        }
      } else {
        activeSparkleFieldRef.current.syncStrokes([])
      }
    },
    [theme]
  )

  // Loop 1: Continuous rainbow color flow along strokes & embedded twinkling stars
  useEffect(() => {
    if (!visible) return

    let last = performance.now()
    let rafId = 0

    const tickStrokes = (now: number) => {
      rafId = requestAnimationFrame(tickStrokes)
      if (document.hidden) {
        last = now
        return
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000))
      last = now
      // Advance hue flow smoothly in degrees/sec along the writing direction
      flowPhaseRef.current += dt * (reducedMotion ? 22 : 68)

      const hasCommitted =
        (eraserSessionRef.current.active
          ? eraserSessionRef.current.workingStrokes.length
          : strokesRef.current.length) > 0

      if (hasCommitted || !wasCommittedEmptyRef.current) {
        redrawCommitted(undefined, dt)
      }
      if (activeStrokeRef.current) {
        redrawActive(dt)
      }
    }

    rafId = requestAnimationFrame(tickStrokes)
    return () => cancelAnimationFrame(rafId)
  }, [visible, reducedMotion, redrawCommitted, redrawActive])

  // Loop 2: Separate continuous animation loop for the pen-tip spark particle system
  useEffect(() => {
    if (!visible) return

    let last = performance.now()
    let rafId = 0

    const tickSparks = (now: number) => {
      rafId = requestAnimationFrame(tickSparks)
      if (document.hidden) {
        last = now
        return
      }

      const canvas = sparkCanvasRef.current
      if (!canvas) return
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      const { width, height, dpr } = sizeRef.current
      if (width <= 0 || height <= 0) return

      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000))
      last = now
      sparkEngineRef.current.stepAndRender(ctx, width, height, dpr, theme, dt)
    }

    rafId = requestAnimationFrame(tickSparks)
    return () => cancelAnimationFrame(rafId)
  }, [visible, theme])

  // Resize all three handwriting layers cleanly to match device pixel ratio
  useLayoutEffect(() => {
    const stage = stageRef.current
    const committed = committedCanvasRef.current
    const active = activeCanvasRef.current
    const spark = sparkCanvasRef.current
    if (!stage || !committed || !active || !spark) return

    const updateSize = () => {
      const width = stage.clientWidth
      const height = stage.clientHeight
      if (width <= 0 || height <= 0) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      sizeRef.current = { width, height, dpr }

      for (const canvas of [committed, active, spark]) {
        canvas.width = Math.floor(width * dpr)
        canvas.height = Math.floor(height * dpr)
        canvas.style.width = `${width}px`
        canvas.style.height = `${height}px`
      }
      wasCommittedEmptyRef.current = false
      redrawCommitted()
      redrawActive()
    }

    updateSize()
    const ro = new ResizeObserver(updateSize)
    ro.observe(stage)
    return () => ro.disconnect()
  }, [redrawActive, redrawCommitted, visible])

  // Re-render committed strokes whenever history state or theme changes
  useEffect(() => {
    wasCommittedEmptyRef.current = false
    redrawCommitted()
  }, [historyState, theme, redrawCommitted])

  const eraseAlongSegment = useCallback(
    (x1: number, y1: number, x2: number, y2: number, stageRect: DOMRect) => {
      const session = eraserSessionRef.current
      const halfW = stageRect.width * 0.5

      // Remove only live sparks directly underneath the circular eraser brush
      sparkEngineRef.current.eraseInCapsule(
        x1 + halfW,
        y1,
        x2 + halfW,
        y2,
        eraserRadius
      )

      const result = eraseCircularBrushFromStrokes(
        session.workingStrokes,
        x1,
        y1,
        x2,
        y2,
        eraserRadius,
        () => nextStrokeIdRef.current++
      )

      if (result.changed) {
        session.removedAny = true
        session.workingStrokes = result.strokes
        wasCommittedEmptyRef.current = false
        redrawCommitted(session.workingStrokes)
      }
    },
    [eraserRadius, redrawCommitted]
  )

  const appendPenSample = useCallback(
    (
      clientX: number,
      clientY: number,
      pressure: number,
      timeStamp: number,
      pointerType: string,
      stageRect: DOMRect
    ) => {
      const stroke = activeStrokeRef.current
      if (!stroke) return

      const logicalX = clientX - stageRect.left - stageRect.width * 0.5
      const logicalY = clientY - stageRect.top
      const pts = stroke.points
      const lastPt = pts[pts.length - 1]
      const meta = lastSampleMetaRef.current

      const dx = logicalX - lastPt.x
      const dy = logicalY - lastPt.y
      const dist = Math.hypot(dx, dy)
      if (dist < 0.9) return

      const dtMs = Math.max(4, timeStamp - meta.time)
      const nextWidth = computeCalligraphicWidth(
        meta.width,
        dist,
        dtMs,
        pressure,
        pointerType
      )

      // Advance continuously across the full 0-360 HSL rainbow spectrum
      hueCursorRef.current += dist * 1.45
      const nextPoint: StrokePoint = {
        x: logicalX,
        y: logicalY,
        pressure,
        hueStep: hueCursorRef.current,
        width: nextWidth,
      }
      pts.push(nextPoint)

      // Emit real-time sparks directly at the moving pen coordinates
      meta.sparkleDist += dist
      meta.flashDist += dist
      if (meta.sparkleDist >= 4.0) {
        meta.sparkleDist = 0
        const dirX = dx / dist
        const dirY = dy / dist
        const shouldFlash = meta.flashDist >= 42
        if (shouldFlash) meta.flashDist = 0
        sparkEngineRef.current.emitFromPenMove(
          clientX - stageRect.left,
          clientY - stageRect.top,
          dirX,
          dirY,
          hueCursorRef.current - flowPhaseRef.current,
          shouldFlash
        )
      }

      meta.time = timeStamp
      meta.width = nextWidth
      meta.screenX = clientX
      meta.screenY = clientY

      const now = performance.now()
      if (now - meta.pulseAt > 55) {
        meta.pulseAt = now
        const normX = (clientX / Math.max(1, window.innerWidth)) * 2 - 1
        const normY = (clientY / Math.max(1, window.innerHeight)) * 2 - 1
        onTypingActivity(normX, normY)
      }
    },
    [onTypingActivity, particleRef, reducedMotion, theme]
  )

  const syncHoverNib = useCallback(
    (clientX: number, clientY: number, pointerType: string, rect: DOMRect) => {
      const showTouchEraser = pointerType === 'touch' && tool === 'eraser' && activePointerIdRef.current !== null
      if (pointerType === 'touch' && !showTouchEraser) {
        if (hoverVisible) setHoverVisible(false)
        return
      }
      if (!hoverVisible) setHoverVisible(true)
      const nib = hoverNibRef.current
      if (!nib) return
      const ink = getStrokeInkStyle(
        hueCursorRef.current - (reducedMotion ? 0 : flowPhaseRef.current),
        theme
      )
      nib.style.transform = `translate3d(${(clientX - rect.left).toFixed(1)}px, ${(
        clientY - rect.top
      ).toFixed(1)}px, 0)`
      nib.style.color = `rgb(${ink.coreRgb[0]}, ${ink.coreRgb[1]}, ${ink.coreRgb[2]})`
    },
    [hoverVisible, reducedMotion, theme, tool]
  )

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!visible || activePointerIdRef.current !== null) return
    // Ignore secondary mouse buttons
    if (e.pointerType === 'mouse' && e.button !== 0) return

    const stage = stageRef.current
    if (!stage) return
    e.preventDefault()
    try {
      stage.setPointerCapture(e.pointerId)
    } catch {
      // Ignore synthetic pointer capture rejection on touch devices
    }
    activePointerIdRef.current = e.pointerId
    setIsDrawing(true)

    const rect = stage.getBoundingClientRect()
    syncHoverNib(e.clientX, e.clientY, e.pointerType, rect)
    const logicalX = e.clientX - rect.left - rect.width * 0.5
    const logicalY = e.clientY - rect.top

    if (tool === 'eraser') {
      eraserSessionRef.current = {
        active: true,
        removedAny: false,
        workingStrokes: [...strokesRef.current],
        prevX: logicalX,
        prevY: logicalY,
      }
      eraseAlongSegment(logicalX, logicalY, logicalX, logicalY, rect)
      return
    }

    const pressure = e.pressure > 0 ? e.pressure : 0.5
    const initialWidth = e.pointerType === 'pen' ? 2.4 + pressure * 2.2 : 3.2
    hueCursorRef.current += 24

    const initialPoint: StrokePoint = {
      x: logicalX,
      y: logicalY,
      pressure,
      hueStep: hueCursorRef.current,
      width: initialWidth,
    }

    activeStrokeRef.current = {
      id: nextStrokeIdRef.current++,
      points: [initialPoint],
    }

    lastSampleMetaRef.current = {
      time: e.timeStamp,
      width: initialWidth,
      screenX: e.clientX,
      screenY: e.clientY,
      sparkleDist: 0,
      flashDist: 0,
      pulseAt: performance.now(),
    }

    sparkEngineRef.current.emitTouchdownBurst(
      e.clientX - rect.left,
      e.clientY - rect.top,
      hueCursorRef.current - flowPhaseRef.current
    )

    const normX = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1
    const normY = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1
    onTypingActivity(normX, normY)

    redrawActive()
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!visible) return
    const stage = stageRef.current
    if (!stage) return
    const rect = stage.getBoundingClientRect()

    syncHoverNib(e.clientX, e.clientY, e.pointerType, rect)

    if (activePointerIdRef.current !== e.pointerId) return

    if (tool === 'eraser' && eraserSessionRef.current.active) {
      const logicalX = e.clientX - rect.left - rect.width * 0.5
      const logicalY = e.clientY - rect.top
      const { prevX, prevY } = eraserSessionRef.current
      eraseAlongSegment(prevX, prevY, logicalX, logicalY, rect)
      eraserSessionRef.current.prevX = logicalX
      eraserSessionRef.current.prevY = logicalY
      return
    }

    const nativeEvent = e.nativeEvent as PointerEvent
    const coalesced =
      typeof nativeEvent.getCoalescedEvents === 'function'
        ? nativeEvent.getCoalescedEvents()
        : null

    if (coalesced && coalesced.length > 0) {
      for (const sample of coalesced) {
        if (
          !Number.isFinite(sample.clientX) ||
          !Number.isFinite(sample.clientY) ||
          (sample.clientX === 0 && sample.clientY === 0 && (e.clientX > 10 || e.clientY > 10))
        ) {
          continue
        }
        appendPenSample(
          sample.clientX,
          sample.clientY,
          sample.pressure > 0 ? sample.pressure : 0.5,
          sample.timeStamp || e.timeStamp,
          sample.pointerType || e.pointerType,
          rect
        )
      }
    } else {
      appendPenSample(
        e.clientX,
        e.clientY,
        e.pressure > 0 ? e.pressure : 0.5,
        e.timeStamp,
        e.pointerType,
        rect
      )
    }

    redrawActive()
  }

  const finishPointerGesture = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return
    activePointerIdRef.current = null
    setIsDrawing(false)

    if (tool === 'eraser' && eraserSessionRef.current.active) {
      if (e.pointerType === 'touch' && hoverVisible) {
        setHoverVisible(false)
      }
      const { removedAny, workingStrokes } = eraserSessionRef.current
      eraserSessionRef.current.active = false
      if (removedAny) {
        pushHistory(workingStrokes)
      }
      return
    }

    const finished = activeStrokeRef.current
    activeStrokeRef.current = null
    redrawActive()

    if (finished && finished.points.length > 0) {
      pushHistory([...strokesRef.current, finished])
    }
  }

  const isEmpty = strokes.length === 0 && !isDrawing

  return (
    <section
      className={`writer-sanctuary ${visible ? 'is-visible' : ''}`}
      data-theme={theme}
      aria-label="Magic Hand Writing Sanctuary"
      aria-hidden={!visible}
    >
      {/* Minimal floating top navigation & theme toggle (unchanged aesthetic) */}
      <header className={`writer-topbar ${isDrawing ? 'is-dimmed' : ''}`}>
        <button
          type="button"
          className="writer-brand-whisper"
          onClick={onReturnToPortal}
          tabIndex={visible ? 0 : -1}
          title="Return to atmosphere portals"
        >
          MAGIC HAND
        </button>

        <div className="writer-controls">
          <button
            type="button"
            className="writer-theme-orb-btn"
            onClick={onToggleTheme}
            tabIndex={visible ? 0 : -1}
            aria-label={`Switch to ${theme === 'black' ? 'White Magic' : 'Black Magic'} theme`}
            title={`Switch to ${theme === 'black' ? 'White Magic' : 'Black Magic'}`}
          >
            <span className={`mini-theme-orb ${theme}`} aria-hidden="true" />
            <span className="mini-theme-label">
              {theme === 'black' ? 'Black' : 'White'}
            </span>
          </button>
        </div>
      </header>

      {/* Large, responsive magical handwriting canvas */}
      <div
        ref={stageRef}
        className={`handwriting-canvas-stage tool-${tool}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishPointerGesture}
        onPointerCancel={finishPointerGesture}
        onPointerLeave={() => {
          if (hoverVisible) setHoverVisible(false)
        }}
        role="application"
        aria-label="Magical handwriting canvas"
      >
        <canvas
          ref={committedCanvasRef}
          className="handwriting-layer"
          aria-hidden="true"
        />
        <canvas
          ref={activeCanvasRef}
          className="handwriting-layer"
          aria-hidden="true"
        />
        <canvas
          ref={sparkCanvasRef}
          className="handwriting-layer"
          aria-hidden="true"
        />

        {isEmpty && (
          <div className="handwriting-empty-whisper" aria-hidden="true">
            <span className="handwriting-empty-text">
              Write freely with light and stars...
            </span>
          </div>
        )}

        {visible && (
          <div
            ref={hoverNibRef}
            aria-hidden="true"
            className={`handwriting-hover-nib ${tool === 'eraser' ? 'is-eraser' : 'is-pen'}`}
            style={{
              opacity: hoverVisible ? 1 : 0,
              ...(tool === 'eraser'
                ? {
                    width: `${eraserRadius * 2}px`,
                    height: `${eraserRadius * 2}px`,
                    marginTop: `-${eraserRadius}px`,
                    marginLeft: `-${eraserRadius}px`,
                  }
                : {}),
            }}
          />
        )}
      </div>

      {/* Minimal unboxed bottom floating controls for pen, erase, undo, redo, clear, save */}
      <nav
        className={`handwriting-dock ${isDrawing ? 'is-dimmed' : ''}`}
        aria-label="Handwriting controls"
      >
        <button
          type="button"
          className={`dock-action ${tool === 'pen' ? 'is-active' : ''}`}
          onClick={() => setTool('pen')}
          tabIndex={visible ? 0 : -1}
          aria-pressed={tool === 'pen'}
          title="Magical pen"
        >
          <svg className="dock-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path
              d="M13.8 3.2a1.9 1.9 0 0 1 2.7 2.7L7.1 15.3l-3.6.9.9-3.6 9.4-9.4Z"
              stroke="currentColor"
              strokeWidth="1.35"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>Write</span>
        </button>

        <button
          type="button"
          className={`dock-action ${tool === 'eraser' ? 'is-active' : ''}`}
          onClick={() => setTool('eraser')}
          tabIndex={visible ? 0 : -1}
          aria-pressed={tool === 'eraser'}
          title="Erase strokes"
        >
          <svg className="dock-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path
              d="M11.7 3.8a1.8 1.8 0 0 1 2.5 0l2.4 2.4a1.8 1.8 0 0 1 0 2.5L9.4 16H4.6l-1.2-1.2a1.8 1.8 0 0 1 0-2.5l8.3-8.5Z"
              stroke="currentColor"
              strokeWidth="1.35"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M8.5 16h7.5"
              stroke="currentColor"
              strokeWidth="1.35"
              strokeLinecap="round"
            />
          </svg>
          <span>Erase</span>
        </button>

        {tool === 'eraser' && (
          <div className="eraser-size-group" role="group" aria-label="Eraser brush size">
            {ERASER_SIZES.map((sz) => (
              <button
                key={sz.radius}
                type="button"
                className={`eraser-size-btn ${eraserRadius === sz.radius ? 'is-active' : ''}`}
                onClick={() => setEraserRadius(sz.radius)}
                tabIndex={visible ? 0 : -1}
                aria-label={sz.label}
                aria-pressed={eraserRadius === sz.radius}
                title={sz.label}
              >
                <span
                  className="eraser-size-dot"
                  style={{ width: `${sz.dotPx}px`, height: `${sz.dotPx}px` }}
                />
              </button>
            ))}
          </div>
        )}

        <span className="dock-divider" aria-hidden="true" />

        <button
          type="button"
          className="dock-action"
          onClick={handleUndo}
          disabled={!canUndo}
          tabIndex={visible ? 0 : -1}
          aria-label="Undo"
          title="Undo (Ctrl+Z)"
        >
          <svg className="dock-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path
              d="M6.5 7.5H3.5v-3M3.8 7.4A6.2 6.2 0 1 1 5.4 14"
              stroke="currentColor"
              strokeWidth="1.35"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>Undo</span>
        </button>

        <button
          type="button"
          className="dock-action"
          onClick={handleRedo}
          disabled={!canRedo}
          tabIndex={visible ? 0 : -1}
          aria-label="Redo"
          title="Redo (Ctrl+Y)"
        >
          <svg className="dock-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path
              d="M13.5 7.5h3v-3M16.2 7.4A6.2 6.2 0 1 0 14.6 14"
              stroke="currentColor"
              strokeWidth="1.35"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>Redo</span>
        </button>

        <span className="dock-divider" aria-hidden="true" />

        <button
          type="button"
          className="dock-action"
          onClick={handleClear}
          disabled={strokes.length === 0}
          tabIndex={visible ? 0 : -1}
          title="Clear writing"
        >
          <span>Clear</span>
        </button>

        <button
          type="button"
          className="dock-action"
          onClick={handleSave}
          disabled={strokes.length === 0}
          tabIndex={visible ? 0 : -1}
          title="Save as image"
        >
          <span>{savedNotice ? 'Saved' : 'Save'}</span>
        </button>
      </nav>
    </section>
  )
}
