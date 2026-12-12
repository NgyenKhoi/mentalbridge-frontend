import { useEffect, useMemo, useRef, useState } from 'react'
import { Compass, RotateCcw } from 'lucide-react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import {
  buildConstellationLayout,
  type ConstellationNode,
} from './constellationLogic'
import { formatPaddedDate } from './lookBackLogic'
import {
  EMOTION_LABELS,
  type ChapterDayEntry,
  type EmotionLevel,
} from './look-back-view-model'
import { WeatherGlyph } from './WeatherGlyph'
import styles from './ChapterConstellationMap.module.css'

interface ChapterConstellationMapProps {
  days: ChapterDayEntry[]
  weekMood?: { first: string; second: string }
  isRunning?: boolean
  currentDay?: number
  lengthDays?: number
}

const DEFAULT_TARGET = new THREE.Vector3(0, -0.35, 0)

function getIdealCameraZ(
  width: number,
  height: number,
  compactTwoRows: boolean,
): number {
  const aspect = Math.max(width / Math.max(height, 1), 0.52)
  const halfFovTan = Math.tan(THREE.MathUtils.degToRad(42 / 2))
  const halfSpanX = compactTwoRows ? 3.55 : 6.95
  const requiredZForSpan = halfSpanX / (halfFovTan * aspect)
  return Math.max(compactTwoRows ? 10.6 : 11.6, requiredZForSpan)
}

// Zero-GC scratch helpers
const _projVec = new THREE.Vector3()
const _camGoal = new THREE.Vector3()
const _targetGoal = new THREE.Vector3()

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2')
    if (!gl) return true
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER
    const gpu = String(gl.getParameter(param))
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu)
  } catch {
    return true
  }
}

function createStarSparkTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 30)
    grad.addColorStop(0, 'rgba(255, 250, 236, 1)')
    grad.addColorStop(0.35, 'rgba(218, 239, 224, 0.55)')
    grad.addColorStop(1, 'rgba(218, 239, 224, 0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 64, 64)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function getConstellationNodeHex(node: ConstellationNode): number {
  if (node.kind === 'future') return 0x5c7768
  switch (node.emotionLevel) {
    case 5:
      return 0xf0c975
    case 4:
      return 0x7fd2a4
    case 3:
      return 0xb7cabd
    case 2:
      return 0x8bb4d6
    case 1:
      return 0x7896bd
    default:
      return 0x859c8e
  }
}

function getNodeToneClass(
  level: EmotionLevel | null,
  kind: ConstellationNode['kind'],
): keyof typeof styles {
  if (kind === 'future') return 'nodeFuture'
  if (level === null) return 'nodeEmpty'
  switch (level) {
    case 1:
      return 'nodeStorm'
    case 2:
      return 'nodeRain'
    case 3:
      return 'nodeCloud'
    case 4:
      return 'nodePartlySun'
    case 5:
      return 'nodeSun'
  }
}

export function ChapterConstellationMap({
  days,
  weekMood,
  isRunning = false,
  currentDay = 0,
  lengthDays = 14,
}: ChapterConstellationMapProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 600 : false,
  )

  useEffect(() => {
    const viewportEl = viewportRef.current
    if (!viewportEl) return
    const syncCompact = () => {
      const next = viewportEl.clientWidth > 0 && viewportEl.clientWidth < 560
      setIsCompactViewport((prev) => (prev === next ? prev : next))
    }
    syncCompact()
    const ro = new ResizeObserver(syncCompact)
    ro.observe(viewportEl)
    return () => ro.disconnect()
  }, [])

  const layout = useMemo(
    () =>
      buildConstellationLayout(days, {
        isRunning,
        currentDay,
        lengthDays,
        compactTwoRows: isCompactViewport,
      }),
    [days, isRunning, currentDay, lengthDays, isCompactViewport],
  )

  const defaultSelectedIdx = useMemo(() => {
    const lastRecorded = [...layout.nodes]
      .reverse()
      .find((n) => n.kind === 'recorded')
    return lastRecorded ? lastRecorded.index : 0
  }, [layout])

  const [activeIndex, setActiveIndex] = useState<number>(defaultSelectedIdx)

  // Another chặng: start again from its last recorded day.
  const [shownDefault, setShownDefault] = useState(defaultSelectedIdx)
  if (shownDefault !== defaultSelectedIdx) {
    setShownDefault(defaultSelectedIdx)
    setActiveIndex(defaultSelectedIdx)
  }

  const mountRef = useRef<HTMLDivElement | null>(null)
  const nodeButtonRefs = useRef<Array<HTMLButtonElement | null>>([])
  const activeIndexRef = useRef<number>(activeIndex)
  const glideActiveRef = useRef<boolean>(false)
  const resetGoalRef = useRef<boolean>(false)
  const requestRenderRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    activeIndexRef.current = activeIndex
    requestRenderRef.current?.()
  }, [activeIndex])

  const handleSelectNode = (idx: number) => {
    setActiveIndex(idx)
    glideActiveRef.current = true
    requestRenderRef.current?.()
  }

  const handleResetView = () => {
    resetGoalRef.current = true
    glideActiveRef.current = true
    requestRenderRef.current?.()
  }

  useEffect(() => {
    const viewportEl = viewportRef.current
    const container = mountRef.current
    if (!viewportEl || !container) return

    const isSoftwareGl = detectSoftwareWebGL()
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let width = Math.max(viewportEl.clientWidth, 320)
    let height = Math.max(viewportEl.clientHeight, 340)

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x16271f)
    scene.fog = new THREE.FogExp2(0x182b22, 0.042)

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 90)
    const idealZ = getIdealCameraZ(width, height, isCompactViewport)
    camera.position.set(0, 0.45, idealZ)
    camera.lookAt(DEFAULT_TARGET)

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: false,
        powerPreference: 'high-performance',
      })
    } catch {
      return
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.08
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    )
    renderer.setSize(width, height)
    renderer.shadowMap.enabled = false
    renderer.domElement.style.display = 'block'
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    container.appendChild(renderer.domElement)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.target.copy(DEFAULT_TARGET)
    controls.enableZoom = false
    controls.enablePan = false
    controls.enableDamping = !isSoftwareGl
    controls.dampingFactor = 0.06
    controls.minPolarAngle = Math.PI * 0.34
    controls.maxPolarAngle = Math.PI * 0.58
    controls.minAzimuthAngle = -Math.PI * 0.24
    controls.maxAzimuthAngle = Math.PI * 0.24
    controls.rotateSpeed = 0.55

    const disposables: Array<{ dispose: () => void }> = []

    const pmrem = new THREE.PMREMGenerator(renderer)
    const roomEnv = new RoomEnvironment()
    const envTarget = pmrem.fromScene(roomEnv, 0.04)
    scene.environment = envTarget.texture
    roomEnv.dispose()
    pmrem.dispose()
    disposables.push(envTarget)

    // Warm dusk lantern key light + cool twilight sky hemisphere fill
    const hemi = new THREE.HemisphereLight(0xcbe0d4, 0x101c16, 0.9)
    scene.add(hemi)

    const warmLight = new THREE.DirectionalLight(0xf6dfae, 1.15)
    warmLight.position.set(6, 7, 8)
    scene.add(warmLight)

    const coolRim = new THREE.DirectionalLight(0x8bb9d9, 0.65)
    coolRim.position.set(-7, 3, -5)
    scene.add(coolRim)

    // Subtle twilight horizon mountain silhouette tucked cleanly at bottom of dome
    const ridgeGeo = new THREE.PlaneGeometry(36, 8, 46, 8)
    ridgeGeo.rotateX(-Math.PI / 2)
    const rPos = ridgeGeo.attributes.position
    for (let i = 0; i < rPos.count; i += 1) {
      const vx = rPos.getX(i)
      const vz = rPos.getZ(i)
      const hill =
        Math.sin(vx * 0.32 + 0.5) * 0.62 +
        Math.cos(vx * 0.72 - 0.8) * 0.24 +
        Math.sin(vz * 0.8) * 0.12
      rPos.setY(i, -3.45 + hill)
    }
    ridgeGeo.computeVertexNormals()
    const ridgeMat = new THREE.MeshStandardMaterial({
      color: 0x1d3328,
      roughness: 0.92,
      metalness: 0.04,
      flatShading: true,
    })
    const ridgeMesh = new THREE.Mesh(ridgeGeo, ridgeMat)
    ridgeMesh.position.set(0, 0, -4.5)
    scene.add(ridgeMesh)
    disposables.push(ridgeGeo, ridgeMat)

    // Subtle meridian dividing Week 1 and Week 2 sky space (vertical on desktop, horizontal horizon band on mobile)
    const meridianGeo = new THREE.BufferGeometry().setFromPoints(
      isCompactViewport
        ? [new THREE.Vector3(-2.9, 0.12, 0), new THREE.Vector3(2.9, 0.12, 0)]
        : [new THREE.Vector3(0, -2.55, 0), new THREE.Vector3(0, 2.75, 0)],
    )
    const meridianMat = new THREE.LineDashedMaterial({
      color: 0x5c7d6b,
      dashSize: 0.15,
      gapSize: 0.18,
      transparent: true,
      opacity: 0.38,
    })
    const meridianLine = new THREE.Line(meridianGeo, meridianMat)
    meridianLine.computeLineDistances()
    scene.add(meridianLine)
    disposables.push(meridianGeo, meridianMat)

    // Subtle celestial background starfield
    const bgCount = 110
    const bgPos = new Float32Array(bgCount * 3)
    const bgColors = new Float32Array(bgCount * 3)
    const cCream = new THREE.Color(0xf6eed8)
    const cSage = new THREE.Color(0x9bd2b3)
    for (let i = 0; i < bgCount; i += 1) {
      const s1 = ((i * 8191 + 17231) % 233280) / 233280
      const s2 = ((i * 5119 + 42193) % 233280) / 233280
      const s3 = ((i * 2971 + 11489) % 233280) / 233280
      bgPos[i * 3] = (s1 - 0.5) * 26
      bgPos[i * 3 + 1] = -2.2 + s2 * 8.4
      bgPos[i * 3 + 2] = -9.5 + s3 * 5.0
      const c = i % 3 === 0 ? cSage : cCream
      bgColors[i * 3] = c.r
      bgColors[i * 3 + 1] = c.g
      bgColors[i * 3 + 2] = c.b
    }
    const bgGeo = new THREE.BufferGeometry()
    bgGeo.setAttribute('position', new THREE.BufferAttribute(bgPos, 3))
    bgGeo.setAttribute('color', new THREE.BufferAttribute(bgColors, 3))
    const starTex = createStarSparkTexture()
    const bgMat = new THREE.PointsMaterial({
      map: starTex,
      size: 0.22,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
    const bgStars = new THREE.Points(bgGeo, bgMat)
    scene.add(bgStars)
    disposables.push(bgGeo, starTex, bgMat)

    // Subtle 3D elliptical orbital ring arcs framing Tuần 1 and Tuần 2
    const orbitArcMat = new THREE.LineDashedMaterial({
      color: 0x5c7d6b,
      dashSize: 0.22,
      gapSize: 0.18,
      transparent: true,
      opacity: 0.42,
    })
    disposables.push(orbitArcMat)
    const orbitCenters: Array<{ cx: number; cy: number; rx: number }> =
      isCompactViewport
        ? [
            { cx: 0, cy: 1.12, rx: 2.85 },
            { cx: 0, cy: -0.82, rx: 2.85 },
          ]
        : [
            { cx: -2.45, cy: -0.1, rx: 2.55 },
            { cx: 2.45, cy: -0.1, rx: 2.55 },
          ]
    for (const oc of orbitCenters) {
      const pts: THREE.Vector3[] = []
      for (let s = 0; s <= 40; s += 1) {
        const ang = (s / 40) * Math.PI * 2
        pts.push(
          new THREE.Vector3(
            oc.cx + Math.cos(ang) * oc.rx,
            Math.sin(ang) * 0.42 + oc.cy,
            Math.sin(ang) * 1.15,
          ),
        )
      }
      const arcGeo = new THREE.BufferGeometry().setFromPoints(pts)
      const arcLine = new THREE.Line(arcGeo, orbitArcMat)
      arcLine.computeLineDistances()
      scene.add(arcLine)
      disposables.push(arcGeo)
    }

    // Spatial edges connecting constellation nodes
    const week1SeqMat = new THREE.MeshStandardMaterial({
      color: 0x89cea7,
      emissive: 0x2c6346,
      emissiveIntensity: 0.45,
      roughness: 0.35,
      metalness: 0.25,
      transparent: true,
      opacity: 0.78,
    })
    const week2SeqMat = new THREE.MeshStandardMaterial({
      color: 0xe6c788,
      emissive: 0x715523,
      emissiveIntensity: 0.38,
      roughness: 0.35,
      metalness: 0.3,
      transparent: true,
      opacity: 0.78,
    })
    const bridgeLineMat = new THREE.LineDashedMaterial({
      color: 0xcfe2d6,
      dashSize: 0.16,
      gapSize: 0.12,
      transparent: true,
      opacity: 0.72,
    })
    const resonanceMat = new THREE.LineDashedMaterial({
      color: 0xa4c6b2,
      dashSize: 0.12,
      gapSize: 0.18,
      transparent: true,
      opacity: 0.34,
    })
    disposables.push(week1SeqMat, week2SeqMat, bridgeLineMat, resonanceMat)

    for (const edge of layout.edges) {
      const from = layout.nodes[edge.fromIndex]
      const to = layout.nodes[edge.toIndex]
      const p1 = new THREE.Vector3(from.pos3d.x, from.pos3d.y, from.pos3d.z)
      const p2 = new THREE.Vector3(to.pos3d.x, to.pos3d.y, to.pos3d.z)

      if (edge.kind === 'sequence') {
        const mid = p1.clone().add(p2).multiplyScalar(0.5)
        mid.y += 0.08
        const curve = new THREE.CatmullRomCurve3([p1, mid, p2])
        const tubeGeo = new THREE.TubeGeometry(curve, 14, 0.017, 6, false)
        const tubeMesh = new THREE.Mesh(
          tubeGeo,
          edge.week === 1 ? week1SeqMat : week2SeqMat,
        )
        scene.add(tubeMesh)
        disposables.push(tubeGeo)
      } else {
        const mid = p1.clone().add(p2).multiplyScalar(0.5)
        mid.y += edge.kind === 'bridge' ? 0.26 : 0.36
        const curve = new THREE.CatmullRomCurve3([p1, mid, p2])
        const lineGeo = new THREE.BufferGeometry().setFromPoints(
          curve.getPoints(18),
        )
        const line = new THREE.Line(
          lineGeo,
          edge.kind === 'bridge' ? bridgeLineMat : resonanceMat,
        )
        line.computeLineDistances()
        scene.add(line)
        disposables.push(lineGeo)
      }
    }

    // Minimalist 3D celestial orbital halo rings behind each projected star medallion (zero clutter under day tags)
    const ringGeo = new THREE.TorusGeometry(0.24, 0.014, 8, 28)
    disposables.push(ringGeo)

    const starObjects: Array<{
      index: number
      group: THREE.Group
      ring: THREE.Mesh
    }> = []

    for (const node of layout.nodes) {
      const hex = getConstellationNodeHex(node)
      const isRecorded = node.kind === 'recorded'

      const group = new THREE.Group()
      group.position.set(node.pos3d.x, node.pos3d.y, node.pos3d.z)

      const ringMat = new THREE.MeshStandardMaterial({
        color: hex,
        emissive: hex,
        emissiveIntensity: isRecorded ? 0.35 : 0.1,
        roughness: 0.38,
        metalness: 0.45,
        transparent: true,
        opacity: isRecorded ? 0.62 : 0.2,
      })
      disposables.push(ringMat)

      const ring = new THREE.Mesh(ringGeo, ringMat)
      ring.rotation.x = Math.PI * 0.38
      ring.rotation.y = node.index * 0.35

      group.add(ring)
      scene.add(group)
      starObjects.push({ index: node.index, group, ring })
    }

    // Projection helper synchronizing DOM glyph overlays with 3D world coords
    const syncOverlayPositions = () => {
      for (let i = 0; i < layout.nodes.length; i += 1) {
        const btn = nodeButtonRefs.current[i]
        if (!btn) continue
        const pos = layout.nodes[i].pos3d
        _projVec.set(pos.x, pos.y, pos.z)
        _projVec.project(camera)
        const sx = (_projVec.x + 1) * 0.5 * width
        const sy = (-_projVec.y + 1) * 0.5 * height
        btn.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`
      }
    }

    let disposed = false
    let frameId = 0
    let renderBusy = false
    let renderDirty = false
    let lastTime = performance.now()
    let elapsedTotal = 0

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
      gl.flush()
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync)
          return
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS)
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5)
        } else {
          if (sync) gl.deleteSync(sync)
          frameId = window.setTimeout(cb, 80)
        }
      }
      frameId = window.setTimeout(poll, 5)
    }

    const onControlStart = () => {
      glideActiveRef.current = false
      resetGoalRef.current = false
    }
    const onControlChange = () => {
      requestRender()
    }
    controls.addEventListener('start', onControlStart)
    controls.addEventListener('change', onControlChange)

    const renderFrame = (now: number) => {
      if (disposed) return
      renderDirty = false

      const dt = Math.min((now - lastTime) / 1000, 0.1)
      lastTime = now
      elapsedTotal += dt

      const dampAlpha = 1 - Math.exp(-6.0 * Math.max(dt, 0.016))

      if (glideActiveRef.current) {
        const curIdealZ = getIdealCameraZ(width, height, isCompactViewport)
        if (resetGoalRef.current) {
          _camGoal.set(0, 0.45, curIdealZ)
          _targetGoal.copy(DEFAULT_TARGET)
        } else {
          const focusedNode = layout.nodes[activeIndexRef.current]
          const aspect = width / Math.max(height, 1)
          if (focusedNode && aspect >= 1.1) {
            _targetGoal.set(
              THREE.MathUtils.clamp(focusedNode.pos3d.x * 0.14, -0.8, 0.8),
              THREE.MathUtils.clamp(
                focusedNode.pos3d.y * 0.1 - 0.35,
                -0.5,
                0.05,
              ),
              0,
            )
            _camGoal.set(
              _targetGoal.x * 1.35,
              0.42 + (_targetGoal.y + 0.35) * 0.35,
              curIdealZ,
            )
          } else {
            _camGoal.set(0, 0.42, curIdealZ)
            _targetGoal.copy(DEFAULT_TARGET)
          }
        }

        camera.position.lerp(_camGoal, dampAlpha)
        controls.target.lerp(_targetGoal, dampAlpha)

        if (
          camera.position.distanceTo(_camGoal) < 0.025 &&
          controls.target.distanceTo(_targetGoal) < 0.02
        ) {
          camera.position.copy(_camGoal)
          controls.target.copy(_targetGoal)
          glideActiveRef.current = false
          resetGoalRef.current = false
        } else {
          renderDirty = true
        }
      }

      controls.update()

      const selIdx = activeIndexRef.current
      for (const obj of starObjects) {
        const targetScale = obj.index === selIdx ? 1.45 : 1.0
        const s = THREE.MathUtils.lerp(
          obj.group.scale.x,
          targetScale,
          dampAlpha,
        )
        obj.group.scale.setScalar(s)
        obj.ring.rotation.z = elapsedTotal * 0.4 + obj.index * 0.45
      }

      if (!prefersReducedMotion) {
        bgStars.rotation.y = Math.sin(elapsedTotal * 0.05) * 0.03
      }

      renderer.render(scene, camera)
      syncOverlayPositions()

      if (!isSoftwareGl && !prefersReducedMotion) {
        renderDirty = true
      }

      const done = () => {
        renderBusy = false
        if (!disposed && renderDirty) {
          requestRender()
        }
      }

      if (isSoftwareGl) {
        afterDraw(done)
      } else {
        done()
      }
    }

    function requestRender() {
      if (disposed) return
      if (renderBusy) {
        renderDirty = true
        return
      }
      renderBusy = true
      frameId = window.requestAnimationFrame(renderFrame)
    }

    requestRenderRef.current = requestRender
    requestRender()

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (!entry || disposed) return
      width = Math.max(entry.contentRect.width, 300)
      height = Math.max(entry.contentRect.height, 340)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      const nextIdealZ = getIdealCameraZ(width, height, isCompactViewport)
      if (!glideActiveRef.current) {
        camera.position.z = nextIdealZ
      }
      renderer.setSize(width, height)
      requestRender()
    })
    resizeObserver.observe(viewportEl)

    return () => {
      disposed = true
      requestRenderRef.current = null
      window.cancelAnimationFrame(frameId)
      window.clearTimeout(frameId)
      controls.removeEventListener('start', onControlStart)
      controls.removeEventListener('change', onControlChange)
      controls.dispose()
      resizeObserver.disconnect()
      for (const d of disposables) {
        d.dispose()
      }
      renderer.dispose()
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
    }
  }, [layout, isCompactViewport])

  const activeNode = layout.nodes[activeIndex] ?? layout.nodes[0]
  const activeMoodLabel =
    activeNode.kind === 'future'
      ? 'Chưa tới ngày này'
      : activeNode.emotionLevel !== null
        ? EMOTION_LABELS[activeNode.emotionLevel]
        : 'Không ghi cảm xúc'
  const activeDateText = activeNode.localDate
    ? formatPaddedDate(activeNode.localDate)
    : `Ngày ${activeNode.dayNumber}`

  return (
    <div className={styles.constellationWrapper}>
      <div
        ref={viewportRef}
        className={styles.viewport}
        data-testid="constellation-3d-viewport"
        role="region"
        aria-label="Bản đồ chòm sao cảm xúc 14 ngày trong không gian"
      >
        <div ref={mountRef} className={styles.canvasHost} aria-hidden="true" />

        {/* Projected 3D-aligned interactive weather glyphs */}
        <div className={styles.nodesOverlay}>
          {layout.nodes.map((node, idx) => {
            const isSelected = activeIndex === node.index
            const toneKey = getNodeToneClass(node.emotionLevel, node.kind)
            return (
              <button
                key={node.dayNumber}
                ref={(el) => {
                  nodeButtonRefs.current[idx] = el
                }}
                type="button"
                aria-label={node.ariaLabel}
                aria-pressed={isSelected}
                onClick={() => handleSelectNode(node.index)}
                onFocus={() => handleSelectNode(node.index)}
                className={`${styles.starButton} ${styles[toneKey]} ${
                  isSelected ? styles.starButtonSelected : ''
                }`}
              >
                <span className={styles.starGlyphCircle}>
                  {node.kind === 'recorded' && node.emotionLevel !== null ? (
                    <WeatherGlyph level={node.emotionLevel} size={16} />
                  ) : node.kind === 'unrecorded' ? (
                    <span
                      className={styles.unrecordedSeed}
                      aria-hidden="true"
                    />
                  ) : (
                    <span className={styles.futureRing} aria-hidden="true" />
                  )}
                </span>
                <span className={styles.starDayTag}>N{node.dayNumber}</span>
              </button>
            )
          })}
        </div>

        {/* Minimal corner week legend (static, no backdrop-filter over WebGL) */}
        <div className={styles.topLegend} aria-hidden="true">
          <span className={styles.legendChip}>
            <span className={`${styles.legendDot} ${styles.legendWeek1}`} />
            Tuần 1
          </span>
          <span className={styles.legendChip}>
            <span className={`${styles.legendDot} ${styles.legendWeek2}`} />
            Tuần 2
          </span>
        </div>

        {/* Unified compact bottom dock (zero center occlusion, no backdrop-filter) */}
        <div className={styles.bottomDock}>
          <div className={styles.dockSelectedInfo}>
            <span className={styles.dockBadge}>
              <Compass size={13} aria-hidden="true" />
              <span>
                Ngày {activeNode.dayNumber}/14 · {activeDateText}
              </span>
            </span>
            <p className={styles.dockReading}>
              {activeMoodLabel}
              <span className={styles.dockWeekTag}>
                {' '}
                · Tuần {activeNode.week}
              </span>
            </p>
            {(weekMood?.first || weekMood?.second) && (
              <p className={styles.dockMoodSummary}>
                {weekMood.first ? `Tuần 1: ${weekMood.first}` : ''}
                {weekMood.first && weekMood.second ? ' · ' : ''}
                {weekMood.second ? `Tuần 2: ${weekMood.second}` : ''}
              </p>
            )}
          </div>

          <div className={styles.dockRight}>
            <span className={styles.orbitHint}>
              Kéo nhẹ để nghiêng bầu trời
            </span>
            <button
              type="button"
              onClick={handleResetView}
              className={styles.resetButton}
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>Đặt lại góc nhìn</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
