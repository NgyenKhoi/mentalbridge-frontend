'use client'

import { useEffect, useRef, useState } from 'react'
import {
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  Eye,
  Moon,
  RotateCcw,
  RotateCw,
  ZoomIn,
  ZoomOut,
  Sun,
  Sunrise,
} from 'lucide-react'
import styles from './GardenCanvas3D.module.css'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import {
  createGardenEcosystem,
  type EcosystemHandles,
} from '../three/gardenEcosystem'
import {
  createGlowParticleTexture,
  createSharedGardenMaterials,
  createSkyGradientMaterial,
  MOOD_PALETTES,
} from '../three/gardenMaterials'
import {
  createHillsideTerrain,
  createMilestoneFlowerGroup,
  type FlowerInstanceHandle,
} from '../three/gardenModels'
import type {
  GardenTimeMood,
  MilestoneAchievement,
} from '../types/achievements'

interface GardenCanvas3DProps {
  milestones: MilestoneAchievement[]
  selectedId: string | null
  /** A flower pointed at from outside (a notification): shows its callout once. */
  highlightId?: string | null
  mood: GardenTimeMood
  replayNonce: number
  replayTargetId: string | null
  overviewNonce: number
  onSelectMilestone: (id: string) => void
  onChangeMood: (mood: GardenTimeMood) => void
  onReplayBloom: (id: string) => void
  onResetOverview: () => void
}

const OVERVIEW_CAM_POS = new THREE.Vector3(0.0, 7.6, 14.2)
const OVERVIEW_LOOK_AT = new THREE.Vector3(0.0, 0.35, 0.25)

// Pre-allocated math helpers outside render loop (zero GC)
const _desiredCamPos = new THREE.Vector3()
const _desiredLookAt = new THREE.Vector3()
const _projVec = new THREE.Vector3()
const _tmpColor = new THREE.Color()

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

function stageLabel(ms: MilestoneAchievement) {
  return ms.backendStatus === 'SOURCE_UNAVAILABLE'
    ? 'Chưa thể xác minh'
    : ms.backendStatus === 'DEFERRED'
      ? 'Chưa mở trong phiên bản này'
      : ms.stage === 'bloomed'
        ? `Đã nở · ${ms.unlockedAt ?? ''}`
        : ms.stage === 'sprouting'
          ? 'Đang nhú mầm · Chạm để xem'
          : 'Hạt giống · Chạm để xem'
}

export function GardenCanvas3D({
  milestones,
  selectedId,
  highlightId = null,
  mood,
  replayNonce,
  replayTargetId,
  overviewNonce,
  onSelectMilestone,
  onChangeMood,
  onReplayBloom,
  onResetOverview,
}: GardenCanvas3DProps) {
  const [paused, setPaused] = useState(false)
  const [reduced, setReduced] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const pausedRef = useRef(false)
  const reducedRef = useRef(false)
  const wakeRef = useRef<(() => void) | null>(null)
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => {
      reducedRef.current = media.matches
      setReduced(media.matches)
      wakeRef.current?.()
    }
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])
  useEffect(() => {
    pausedRef.current = paused
    wakeRef.current?.()
  }, [paused])
  const mountRef = useRef<HTMLDivElement | null>(null)
  const cameraActionsRef = useRef<
    ((action: 'left' | 'right' | 'in' | 'out') => void) | null
  >(null)
  const [dockCollapsed, setDockCollapsed] = useState(false)
  const [hoveredInfo, setHoveredInfo] = useState<{
    id: string
    title: string
    stageLabel: string
    rewardLabel: string
    x: number
    y: number
  } | null>(null)

  // Mutable refs for React -> Three.js bridge without tearing down WebGL context
  const milestonesRef = useRef(milestones)
  const selectedIdRef = useRef(selectedId)
  const highlightRef = useRef(highlightId)
  const calloutRef = useRef<HTMLDivElement | null>(null)
  const [dismissedFor, setDismissedFor] = useState<string | null>(null)
  const moodRef = useRef(mood)
  const onSelectRef = useRef(onSelectMilestone)
  const handlesRef = useRef<Map<string, FlowerInstanceHandle>>(new Map())
  const ecosystemRef = useRef<EcosystemHandles | null>(null)
  const cameraGlideRef = useRef<{
    active: boolean
    camPos: THREE.Vector3
    lookAt: THREE.Vector3
  }>({
    active: false,
    camPos: OVERVIEW_CAM_POS.clone(),
    lookAt: OVERVIEW_LOOK_AT.clone(),
  })

  useEffect(() => {
    milestonesRef.current = milestones
    for (const m of milestones) {
      const handle = handlesRef.current.get(m.id)
      if (handle) {
        const nextTarget = m.stage === 'bloomed' ? 1 : 0
        if (nextTarget === 1 && handle.targetGrowth === 0) {
          handle.bloomBurstTimer = 1.6
        }
        handle.targetGrowth = nextTarget
        handle.syncAppearance(m)
      }
    }
    ecosystemRef.current?.syncMilestones(milestones)
    wakeRef.current?.()
  }, [milestones])

  useEffect(() => {
    selectedIdRef.current = selectedId
    if (!selectedId) return
    const handle = handlesRef.current.get(selectedId)
    if (!handle) return
    const pos = handle.root.position
    cameraGlideRef.current.camPos.set(
      pos.x * 0.65 + 0.5,
      pos.y + 2.35,
      pos.z + 4.35,
    )
    cameraGlideRef.current.lookAt.set(pos.x, pos.y + 0.55, pos.z)
    cameraGlideRef.current.active = true
    wakeRef.current?.()
  }, [selectedId])

  // A narrow screen starts a highlight with the dock folded so it hides nothing.
  useEffect(() => {
    if (!highlightId) return
    const timer = window.setTimeout(() => {
      if (window.matchMedia('(max-width: 767px)').matches)
        setDockCollapsed(true)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [highlightId])

  useEffect(() => {
    highlightRef.current = highlightId
    // The callout mounts after hover ends or a flower is chosen: draw it once.
    wakeRef.current?.()
  }, [highlightId, dismissedFor, hoveredInfo])

  useEffect(() => {
    moodRef.current = mood
    wakeRef.current?.()
  }, [mood])

  useEffect(() => {
    onSelectRef.current = onSelectMilestone
  }, [onSelectMilestone])

  // Trigger smooth camera glide back to overview
  useEffect(() => {
    if (overviewNonce === 0) return
    cameraGlideRef.current.camPos.copy(OVERVIEW_CAM_POS)
    cameraGlideRef.current.lookAt.copy(OVERVIEW_LOOK_AT)
    cameraGlideRef.current.active = true
    wakeRef.current?.()
  }, [overviewNonce])

  useEffect(() => {
    const container = mountRef.current
    if (!container) return

    const isSoftwareGl = detectSoftwareWebGL()
    const width = Math.max(container.clientWidth, 320)
    const height = Math.max(container.clientHeight, 320)

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      })
    } catch {
      const timer = window.setTimeout(
        () =>
          setFailure(
            'Khu vườn chưa hiển thị được trên thiết bị này. Bạn vẫn có thể xem các dấu mốc bên dưới.',
          ),
        0,
      )
      return () => window.clearTimeout(timer)
    }
    const readyTimer = window.setTimeout(() => setFailure(null), 0)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.08
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    )
    renderer.setSize(width, height)
    renderer.shadowMap.enabled = !isSoftwareGl
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.domElement.setAttribute('aria-hidden', 'true')
    renderer.domElement.style.display = 'block'
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    container.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const initialPal = MOOD_PALETTES[moodRef.current]
    scene.fog = new THREE.FogExp2(
      initialPal.fogColor.getHex(),
      initialPal.fogDensity,
    )

    const pmremGenerator = new THREE.PMREMGenerator(renderer)
    const roomEnv = new RoomEnvironment()
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04)
    scene.environment = envTarget.texture
    roomEnv.dispose()
    pmremGenerator.dispose()

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 115)
    camera.position.copy(OVERVIEW_CAM_POS)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.target.copy(OVERVIEW_LOOK_AT)
    controls.enableDamping = !isSoftwareGl
    controls.dampingFactor = 0.06
    controls.enablePan = false
    controls.minPolarAngle = 0.36
    controls.maxPolarAngle = Math.PI / 2.25
    controls.minAzimuthAngle = -Math.PI / 2.2
    controls.maxAzimuthAngle = Math.PI / 2.2
    controls.minDistance = 4.6
    controls.maxDistance = 22.5
    controls.update()
    cameraActionsRef.current = (action) => {
      cameraGlideRef.current.active = false
      const offset = camera.position.clone().sub(controls.target)
      if (action === 'left' || action === 'right') {
        offset.applyAxisAngle(
          new THREE.Vector3(0, 1, 0),
          action === 'left' ? 0.18 : -0.18,
        )
      } else {
        offset
          .multiplyScalar(action === 'in' ? 0.88 : 1.12)
          .clampLength(controls.minDistance, controls.maxDistance)
      }
      camera.position.copy(controls.target).add(offset)
      controls.update()
      wakeRef.current?.()
    }

    const cancelGlideOnUserStart = () => {
      cameraGlideRef.current.active = false
    }
    controls.addEventListener('start', cancelGlideOnUserStart)

    // Sky Dome
    const skyGeo = new THREE.SphereGeometry(54, 24, 16)
    const skyMat = createSkyGradientMaterial(moodRef.current)
    const skyDome = new THREE.Mesh(skyGeo, skyMat)
    scene.add(skyDome)

    // 3-Point Studio + Sunlight Rig
    const hemiLight = new THREE.HemisphereLight(
      initialPal.hemiSky,
      initialPal.hemiGround,
      initialPal.hemiIntensity,
    )
    scene.add(hemiLight)

    const sunLight = new THREE.DirectionalLight(
      initialPal.sunColor,
      initialPal.sunIntensity,
    )
    sunLight.position.copy(initialPal.sunPosition)
    sunLight.castShadow = !isSoftwareGl
    sunLight.shadow.mapSize.width = 1024
    sunLight.shadow.mapSize.height = 1024
    sunLight.shadow.camera.near = 1
    sunLight.shadow.camera.far = 36
    sunLight.shadow.camera.left = -11.5
    sunLight.shadow.camera.right = 11.5
    sunLight.shadow.camera.top = 9.5
    sunLight.shadow.camera.bottom = -9.5
    sunLight.shadow.bias = -0.0005
    sunLight.shadow.normalBias = 0.02
    scene.add(sunLight)

    const rimLight = new THREE.DirectionalLight('#CBEAD9', 0.55)
    rimLight.position.set(-4, 6, -7)
    scene.add(rimLight)

    // Terrain, lake water, lily pads, grass, wildflowers, bench, lantern, fireflies
    const sharedMaterials = createSharedGardenMaterials(isSoftwareGl)
    const glowTex = createGlowParticleTexture()
    const world = createHillsideTerrain(
      sharedMaterials,
      glowTex,
      moodRef.current,
      isSoftwareGl,
    )
    scene.add(world.terrainGroup)

    // Living ecosystem (Koi fish, swans, bunny, songbird, butterflies, dragonflies, blossom trees)
    const ecosystem = createGardenEcosystem(
      milestonesRef.current,
      sharedMaterials,
    )
    scene.add(ecosystem.root)
    ecosystemRef.current = ecosystem

    // Build all 11 milestone flowers
    const flowerDisposers: Array<() => void> = []
    const hitProxies: THREE.Object3D[] = []
    const handlesMap = new Map<string, FlowerInstanceHandle>()

    for (const ms of milestonesRef.current) {
      const { handle, dispose } = createMilestoneFlowerGroup(
        ms,
        sharedMaterials,
        isSoftwareGl,
      )
      scene.add(handle.root)
      handlesMap.set(ms.id, handle)
      hitProxies.push(handle.hitProxy)
      flowerDisposers.push(dispose)
    }
    handlesRef.current = handlesMap
    const initialSelected = selectedIdRef.current
      ? handlesMap.get(selectedIdRef.current)
      : null
    if (initialSelected) {
      const pos = initialSelected.root.position
      cameraGlideRef.current.camPos.set(
        pos.x * 0.65 + 0.5,
        pos.y + 2.35,
        pos.z + 4.35,
      )
      cameraGlideRef.current.lookAt.set(pos.x, pos.y + 0.55, pos.z)
      cameraGlideRef.current.active = true
    }

    // Sparkle burst particles when a flower sprouts/blooms
    const burstCount = 24
    const burstPositions = new Float32Array(burstCount * 3)
    const burstGeo = new THREE.BufferGeometry()
    burstGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(burstPositions, 3),
    )
    const burstMat = new THREE.PointsMaterial({
      map: glowTex,
      color: '#FFE58F',
      size: 0.28,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    const burstPoints = new THREE.Points(burstGeo, burstMat)
    burstPoints.visible = false
    scene.add(burstPoints)

    if (!isSoftwareGl) {
      renderer.compile(scene, camera)
    }

    // Raycasting setup (restricted to layer 1 simplified proxies)
    const raycaster = new THREE.Raycaster()
    raycaster.layers.set(1)
    const pointerNdc = new THREE.Vector2()
    let pointerDownPos = { x: 0, y: 0 }
    let lastHoverCheck = 0
    let currentHoverId: string | null = null

    const updatePointerNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect()
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1
      return rect
    }

    const handlePointerMove = (e: PointerEvent) => {
      const now = performance.now()
      if (now - lastHoverCheck < 45) return
      lastHoverCheck = now

      const rect = updatePointerNdc(e.clientX, e.clientY)
      raycaster.setFromCamera(pointerNdc, camera)
      const hits = raycaster.intersectObjects(hitProxies, false)

      if (hits.length > 0) {
        const hitId: unknown = hits[0].object.userData.milestoneId
        if (typeof hitId !== 'string') return
        currentHoverId = hitId
        if (hitId !== highlightRef.current)
          setDismissedFor(highlightRef.current)
        renderer.domElement.style.cursor = 'pointer'
        wakeRef.current?.()
        const handle = handlesMap.get(hitId)
        const ms = milestonesRef.current.find((m) => m.id === hitId)
        if (handle && ms) {
          _projVec.copy(handle.worldTopPos).project(camera)
          const sx = ((_projVec.x + 1) / 2) * rect.width
          const sy = ((-_projVec.y + 1) / 2) * rect.height
          setHoveredInfo({
            id: ms.id,
            title: ms.title,
            stageLabel: stageLabel(ms),
            rewardLabel: ms.reward.label,
            x: Math.max(110, Math.min(rect.width - 110, sx)),
            y: Math.max(46, Math.min(rect.height - 96, sy - 14)),
          })
        }
      } else if (currentHoverId !== null) {
        currentHoverId = null
        renderer.domElement.style.cursor = 'grab'
        setHoveredInfo(null)
      }
    }

    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY }
    }

    const handlePointerUp = (e: PointerEvent) => {
      const dx = e.clientX - pointerDownPos.x
      const dy = e.clientY - pointerDownPos.y
      if (dx * dx + dy * dy > 36) return // Dragged camera, not a click

      updatePointerNdc(e.clientX, e.clientY)
      raycaster.setFromCamera(pointerNdc, camera)
      const hits = raycaster.intersectObjects(hitProxies, false)
      if (hits.length > 0) {
        const hitId: unknown = hits[0].object.userData.milestoneId
        if (typeof hitId !== 'string') return
        onSelectRef.current(hitId)
      }
    }

    const handlePointerLeave = () => {
      currentHoverId = null
      renderer.domElement.style.cursor = 'grab'
      setHoveredInfo(null)
      wakeRef.current?.()
    }

    renderer.domElement.style.cursor = 'grab'
    renderer.domElement.addEventListener('pointermove', handlePointerMove)
    renderer.domElement.addEventListener('pointerdown', handlePointerDown)
    renderer.domElement.addEventListener('pointerup', handlePointerUp)
    renderer.domElement.addEventListener('pointerleave', handlePointerLeave)

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (!entry) return
      const nw = Math.max(Math.floor(entry.contentRect.width), 280)
      const nh = Math.max(Math.floor(entry.contentRect.height), 280)
      camera.aspect = nw / nh
      camera.updateProjectionMatrix()
      renderer.setSize(nw, nh)
      wakeRef.current?.()
    })
    resizeObserver.observe(container)

    // Animation Loop with Software-WebGL Pacing
    let lastTimeMs = performance.now()
    let elapsed = 0
    let frameId = 0
    let disposed = false
    let inView = true
    let contextLost = false
    let scheduled = false
    let drawing = false
    const visible = () => inView && !document.hidden && !contextLost
    const wake = () => {
      if (disposed || scheduled || drawing || !visible()) return
      scheduled = true
      lastTimeMs = performance.now()
      frameId = requestAnimationFrame(tick)
    }
    wakeRef.current = wake
    const onVisibility = () => wake()
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry?.isIntersecting ?? true
      wake()
    })
    observer.observe(container)
    document.addEventListener('visibilitychange', onVisibility)
    controls.addEventListener('change', wake)
    const onLost = (event: Event) => {
      event.preventDefault()
      contextLost = true
      setFailure(
        'Khu vườn tạm ngừng hiển thị. Thử mở lại hoặc tiếp tục xem các dấu mốc bên dưới.',
      )
    }
    const onRestored = () => setAttempt((value) => value + 1)
    renderer.domElement.addEventListener('webglcontextlost', onLost)
    renderer.domElement.addEventListener('webglcontextrestored', onRestored)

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

    function tick() {
      scheduled = false
      if (disposed || !visible()) return
      drawing = true
      const moving = !pausedRef.current && !reducedRef.current
      controls.enableDamping = !isSoftwareGl && moving
      const nowMs = performance.now()
      const elapsedDelta = (nowMs - lastTimeMs) / 1000
      const delta = Math.min(elapsedDelta, 0.08)
      lastTimeMs = nowMs
      if (moving) elapsed += elapsedDelta

      // 1. Smoothly interpolate mood lighting & sky palette
      const targetPal = MOOD_PALETTES[moodRef.current]
      const dampLambda = moving ? 4.5 : 10000
      skyMat.uniforms.uTopColor.value.lerp(
        targetPal.skyTop,
        1 - Math.exp(-dampLambda * delta),
      )
      skyMat.uniforms.uBottomColor.value.lerp(
        targetPal.skyBottom,
        1 - Math.exp(-dampLambda * delta),
      )
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.lerp(
          targetPal.fogColor,
          1 - Math.exp(-dampLambda * delta),
        )
        scene.fog.density = THREE.MathUtils.damp(
          scene.fog.density,
          targetPal.fogDensity,
          dampLambda,
          delta,
        )
      }
      sunLight.color.lerp(targetPal.sunColor, 1 - Math.exp(-dampLambda * delta))
      sunLight.intensity = THREE.MathUtils.damp(
        sunLight.intensity,
        targetPal.sunIntensity,
        dampLambda,
        delta,
      )
      sunLight.position.lerp(
        targetPal.sunPosition,
        1 - Math.exp(-dampLambda * delta),
      )
      hemiLight.color.lerp(targetPal.hemiSky, 1 - Math.exp(-dampLambda * delta))
      hemiLight.groundColor.lerp(
        targetPal.hemiGround,
        1 - Math.exp(-dampLambda * delta),
      )
      hemiLight.intensity = THREE.MathUtils.damp(
        hemiLight.intensity,
        targetPal.hemiIntensity,
        dampLambda,
        delta,
      )
      world.lanternBulbMat.emissiveIntensity = THREE.MathUtils.damp(
        world.lanternBulbMat.emissiveIntensity,
        targetPal.lanternEmissiveIntensity,
        dampLambda,
        delta,
      )
      world.cottageWindowMat.emissiveIntensity = THREE.MathUtils.damp(
        world.cottageWindowMat.emissiveIntensity,
        0.35 + targetPal.lanternEmissiveIntensity * 0.55,
        dampLambda,
        delta,
      )
      world.lanternLight.intensity = THREE.MathUtils.damp(
        world.lanternLight.intensity,
        targetPal.lanternPointIntensity,
        dampLambda,
        delta,
      )
      world.fireflyMaterial.opacity = THREE.MathUtils.damp(
        world.fireflyMaterial.opacity,
        targetPal.fireflyOpacity,
        dampLambda,
        delta,
      )
      world.waterMaterial.color.lerp(
        targetPal.waterColor,
        1 - Math.exp(-dampLambda * delta),
      )
      if (world.waterMaterial.userData.waterShader) {
        world.waterMaterial.userData.waterShader.uniforms.uTime.value = elapsed
      }

      // Gently bob floating lake lily pads
      for (let i = 0; i < world.lilyPadGroups.length; i++) {
        world.lilyPadGroups[i].position.y =
          0.018 + Math.sin(elapsed * 1.4 + i) * 0.01
      }

      // Animate swimming Koi, swans, bunny, songbird, butterflies, dragonflies & blossom trees
      ecosystem.update(elapsed, delta)

      // 2. Animate drifting fireflies / golden pollen motes
      const moteAttr = world.fireflyPoints.geometry.attributes
        .position as THREE.BufferAttribute
      const basePos = world.fireflyBasePositions
      for (let i = 0; i < moteAttr.count; i++) {
        const bx = basePos[i * 3]
        const by = basePos[i * 3 + 1]
        const bz = basePos[i * 3 + 2]
        moteAttr.setXYZ(
          i,
          bx + Math.sin(elapsed * 0.55 + i * 0.9) * 0.24,
          by + Math.sin(elapsed * 0.8 + i * 1.3) * 0.16,
          bz + Math.cos(elapsed * 0.48 + i * 0.7) * 0.22,
        )
      }
      moteAttr.needsUpdate = true

      // 3. Animate each milestone flower (spring growth, wind sway, selection ring, burst)
      let activeBurstHandle: FlowerInstanceHandle | null = null
      const curSelected = selectedIdRef.current

      handlesMap.forEach((h) => {
        if (!moving) {
          h.growthProgress = h.targetGrowth
          h.growthVelocity = 0
          h.bloomBurstTimer = 0
        }
        // Second-order spring on growthProgress for organic sprout->bloom unfurl
        const force = (h.targetGrowth - h.growthProgress) * 24
        const dampForce = -h.growthVelocity * 6.8
        h.growthVelocity += (force + dampForce) * delta
        h.growthProgress = Math.max(
          0,
          Math.min(1.12, h.growthProgress + h.growthVelocity * delta),
        )

        const g = Math.max(0, Math.min(1.08, h.growthProgress))
        const stemScale = Math.max(0.001, Math.min(1.05, g * 1.15))
        h.stemPivot.visible = g > 0.02
        h.stemPivot.scale.set(
          Math.min(1, 0.45 + g * 0.55),
          stemScale,
          Math.min(1, 0.45 + g * 0.55),
        )

        // Leaves unfurl midway (0.28 -> 0.75)
        const leafProg = THREE.MathUtils.clamp((g - 0.22) / 0.55, 0.05, 1)
        for (const lp of h.leafPivots) {
          lp.scale.setScalar(leafProg)
        }

        // Flower head & petals unfold gracefully (0.45 -> 1.0)
        const bloomProg = THREE.MathUtils.clamp((g - 0.4) / 0.6, 0.001, 1.06)
        h.headGroup.scale.setScalar(bloomProg)
        for (let pIdx = 0; pIdx < h.petalPivots.length; pIdx++) {
          const pp = h.petalPivots[pIdx]
          // Petals open outward as bloomProg -> 1
          pp.rotation.z = (1 - Math.min(1, bloomProg)) * 0.52
        }

        // Tender sprout shrinks gently once flower rises
        const sproutVis = THREE.MathUtils.clamp(1 - g * 1.4, 0, 1)
        h.sproutGroup.visible = sproutVis > 0.04
        h.sproutGroup.scale.setScalar(Math.max(0.01, sproutVis))

        // Gentle meadow breeze sway
        const swayAmp = h.targetGrowth > 0.5 ? 0.045 : 0.025
        const breezeX = Math.sin(elapsed * 1.45 + h.phaseOffset) * swayAmp
        const breezeZ =
          Math.cos(elapsed * 1.15 + h.phaseOffset * 0.7) * swayAmp * 0.7
        h.stemPivot.rotation.x = breezeX
        h.stemPivot.rotation.z = breezeZ
        h.sproutGroup.rotation.x = breezeX * 1.2

        // Selection or hover halo
        const isSel = h.milestoneId === curSelected
        const isHover = h.milestoneId === currentHoverId
        const ms = milestonesRef.current.find((m) => m.id === h.milestoneId)
        const targetOpacity = isSel
          ? 0.85
          : isHover
            ? 0.6
            : ms?.isLatest
              ? 0.42
              : 0
        h.ringMaterial.opacity = THREE.MathUtils.damp(
          h.ringMaterial.opacity,
          targetOpacity,
          9,
          delta,
        )
        _tmpColor.set(isSel ? '#1B5E3A' : isHover ? '#2F855A' : '#D97706')
        h.ringMaterial.color.lerp(_tmpColor, 1 - Math.exp(-9 * delta))
        h.selectionRing.scale.setScalar(
          isSel ? 1.08 + Math.sin(elapsed * 2.5) * 0.04 : 1.0,
        )

        if (h.bloomBurstTimer > 0 && activeBurstHandle === null) {
          h.bloomBurstTimer = Math.max(0, h.bloomBurstTimer - delta)
          activeBurstHandle = h
        }
      })

      // 4. Bloom burst sparkle cascade
      if (activeBurstHandle) {
        const bHandle = activeBurstHandle as FlowerInstanceHandle
        const progress = 1 - bHandle.bloomBurstTimer / 1.8
        burstPoints.visible = true
        burstMat.opacity = Math.sin(progress * Math.PI) * 0.95
        const bAttr = burstGeo.attributes.position as THREE.BufferAttribute
        const cx = bHandle.root.position.x
        const cy = bHandle.root.position.y + 0.55
        const cz = bHandle.root.position.z
        for (let i = 0; i < burstCount; i++) {
          const ang = (i / burstCount) * Math.PI * 2 + progress * 2.4
          const rad = 0.2 + progress * 0.75 * (0.6 + (i % 3) * 0.25)
          bAttr.setXYZ(
            i,
            cx + Math.cos(ang) * rad,
            cy +
              progress * (0.85 + (i % 4) * 0.25) -
              Math.pow(progress, 2) * 0.25,
            cz + Math.sin(ang) * rad,
          )
        }
        bAttr.needsUpdate = true
      } else {
        burstPoints.visible = false
      }

      // 5. Smooth camera glide (cancelled automatically if user drags OrbitControls)
      if (cameraGlideRef.current.active && !moving) {
        camera.position.copy(cameraGlideRef.current.camPos)
        controls.target.copy(cameraGlideRef.current.lookAt)
        cameraGlideRef.current.active = false
      }
      if (cameraGlideRef.current.active) {
        _desiredCamPos.copy(cameraGlideRef.current.camPos)
        _desiredLookAt.copy(cameraGlideRef.current.lookAt)
        camera.position.x = THREE.MathUtils.damp(
          camera.position.x,
          _desiredCamPos.x,
          4.5,
          delta,
        )
        camera.position.y = THREE.MathUtils.damp(
          camera.position.y,
          _desiredCamPos.y,
          4.5,
          delta,
        )
        camera.position.z = THREE.MathUtils.damp(
          camera.position.z,
          _desiredCamPos.z,
          4.5,
          delta,
        )
        controls.target.x = THREE.MathUtils.damp(
          controls.target.x,
          _desiredLookAt.x,
          4.5,
          delta,
        )
        controls.target.y = THREE.MathUtils.damp(
          controls.target.y,
          _desiredLookAt.y,
          4.5,
          delta,
        )
        controls.target.z = THREE.MathUtils.damp(
          controls.target.z,
          _desiredLookAt.z,
          4.5,
          delta,
        )

        if (
          camera.position.distanceTo(_desiredCamPos) < 0.05 &&
          controls.target.distanceTo(_desiredLookAt) < 0.04
        ) {
          cameraGlideRef.current.active = false
        }
      }

      controls.update()
      renderer.render(scene, camera)

      // Highlight callout follows its flower through the camera glide.
      const callout = calloutRef.current
      const highlighted = highlightRef.current
        ? handlesMap.get(highlightRef.current)
        : undefined
      if (callout && highlighted) {
        const width = renderer.domElement.clientWidth
        const height = renderer.domElement.clientHeight
        _projVec.copy(highlighted.worldTopPos).project(camera)
        callout.style.left = `${Math.max(110, Math.min(width - 110, ((_projVec.x + 1) / 2) * width))}px`
        callout.style.top = `${Math.max(46, Math.min(height - 96, ((-_projVec.y + 1) / 2) * height - 14))}px`
        // Fade in only once the flower is drawn and the camera has settled on it.
        if (!cameraGlideRef.current.active) callout.dataset.ready = 'true'
      }

      drawing = false
      if (moving && visible()) {
        scheduled = true
        if (isSoftwareGl) afterDraw(tick)
        else frameId = requestAnimationFrame(tick)
      }
    }

    wake()

    return () => {
      disposed = true
      cameraActionsRef.current = null
      window.clearTimeout(readyTimer)
      wakeRef.current = null
      observer.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      controls.removeEventListener('change', wake)
      renderer.domElement.removeEventListener('webglcontextlost', onLost)
      renderer.domElement.removeEventListener(
        'webglcontextrestored',
        onRestored,
      )
      handlesRef.current.clear()
      cancelAnimationFrame(frameId)
      clearTimeout(frameId)
      resizeObserver.disconnect()
      controls.removeEventListener('start', cancelGlideOnUserStart)
      controls.dispose()
      renderer.domElement.removeEventListener('pointermove', handlePointerMove)
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown)
      renderer.domElement.removeEventListener('pointerup', handlePointerUp)
      renderer.domElement.removeEventListener(
        'pointerleave',
        handlePointerLeave,
      )
      flowerDisposers.forEach((d) => d())
      ecosystem.dispose()
      ecosystemRef.current = null
      world.dispose()
      sharedMaterials.dispose()
      glowTex.dispose()
      burstGeo.dispose()
      burstMat.dispose()
      skyGeo.dispose()
      skyMat.dispose()
      envTarget.dispose()
      renderer.dispose()
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
    }
  }, [attempt])

  const selectedMilestone = milestones.find((m) => m.id === selectedId) ?? null
  const highlightedMilestone =
    milestones.find((m) => m.id === highlightId) ?? null

  // Trigger bloom replay animation from 0.05 -> 1.0 when requested
  useEffect(() => {
    if (replayNonce === 0 || !replayTargetId) return
    const handle = handlesRef.current.get(replayTargetId)
    if (handle) {
      handle.growthProgress = 0.02
      handle.growthVelocity = 0
      handle.targetGrowth = 1
      handle.bloomBurstTimer = 1.8
      const pos = handle.root.position
      cameraGlideRef.current.camPos.set(
        pos.x * 0.65 + 0.5,
        pos.y + 2.35,
        pos.z + 4.35,
      )
      cameraGlideRef.current.lookAt.set(pos.x, pos.y + 0.55, pos.z)
      cameraGlideRef.current.active = true
    }
    wakeRef.current?.()
  }, [replayNonce, replayTargetId])

  return (
    <div
      className={styles.frame}
      data-garden-motion={reduced ? 'reduced' : paused ? 'paused' : 'full'}
    >
      <div
        ref={mountRef}
        className={styles.mount}
        role="img"
        aria-label="Khu vườn 3D tương tác. Chọn dấu mốc bằng danh sách bên dưới."
      />
      {failure && (
        <div className={styles.failure} role="status">
          <p>{failure}</p>
          <button
            type="button"
            onClick={() => setAttempt((value) => value + 1)}
          >
            Mở lại khu vườn
          </button>
        </div>
      )}
      <div
        className={styles.top}
        inert={failure ? true : undefined}
        aria-hidden={failure ? true : undefined}
      >
        <div className={styles.caption}>
          <strong>Khu vườn Nảy mầm</strong>
          <span>Kéo để xoay · Cuộn để phóng to · Chạm vào hoa</span>
        </div>
        <button type="button" onClick={onResetOverview}>
          <Eye aria-hidden="true" size={16} />
          Toàn cảnh
        </button>
      </div>
      {hoveredInfo && !failure && (
        <div
          className={styles.callout}
          style={{ left: hoveredInfo.x, top: hoveredInfo.y }}
        >
          <strong>{hoveredInfo.title}</strong>
          <span>{hoveredInfo.stageLabel}</span>
          <span>{hoveredInfo.rewardLabel}</span>
        </div>
      )}
      {!hoveredInfo &&
        !failure &&
        highlightId &&
        dismissedFor !== highlightId &&
        highlightedMilestone && (
          <div
            key={highlightId}
            ref={calloutRef}
            className={`${styles.callout} ${styles.highlightCallout}`}
            aria-hidden="true"
          >
            <strong>{highlightedMilestone.title}</strong>
            <span>{stageLabel(highlightedMilestone)}</span>
            <span>{highlightedMilestone.reward.label}</span>
          </div>
        )}
      <div
        className={styles.dockWrap}
        inert={failure ? true : undefined}
        aria-hidden={failure ? true : undefined}
      >
        <button
          type="button"
          className={styles.collapse}
          onClick={() => setDockCollapsed((value) => !value)}
          aria-expanded={!dockCollapsed}
          aria-controls="garden-controls"
        >
          {dockCollapsed ? (
            <ChevronUp size={16} aria-hidden="true" />
          ) : (
            <ChevronDown size={16} aria-hidden="true" />
          )}
          {dockCollapsed ? 'Mở bảng điều khiển' : 'Thu gọn'}
        </button>
        {!dockCollapsed && (
          <div className={styles.dock} id="garden-controls">
            <div className={styles.selected}>
              {selectedMilestone ? (
                <>
                  <strong>{selectedMilestone.title}</strong>
                  <span>
                    {selectedMilestone.backendStatus === 'SOURCE_UNAVAILABLE'
                      ? 'Chưa thể xác minh'
                      : selectedMilestone.backendStatus === 'DEFERRED'
                        ? 'Chưa mở trong phiên bản này'
                        : selectedMilestone.stage === 'bloomed'
                          ? `Đã nở · ${selectedMilestone.unlockedAt ?? ''}`
                          : 'Đang ươm mầm'}
                  </span>
                </>
              ) : (
                <span>
                  Chọn một đóa hoa hoặc mầm xanh để xem dấu mốc của bạn.
                </span>
              )}
            </div>
            {selectedMilestone?.stage === 'bloomed' && (
              <button
                type="button"
                onClick={() => onReplayBloom(selectedMilestone.id)}
              >
                <RotateCcw size={16} aria-hidden="true" />
                Phát lại nảy mầm
              </button>
            )}
            <div
              className={styles.moods}
              role="group"
              aria-label="Ánh sáng khu vườn"
            >
              {(
                [
                  { id: 'morning', label: 'Sáng mai', Icon: Sunrise },
                  { id: 'golden', label: 'Nắng chiều', Icon: Sun },
                  { id: 'firefly', label: 'Đêm đom đóm', Icon: Moon },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  type="button"
                  key={id}
                  aria-pressed={mood === id}
                  onClick={() => onChangeMood(id)}
                >
                  <Icon size={16} aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
            <div
              className={styles.navigation}
              role="group"
              aria-label="Góc nhìn khu vườn"
            >
              {(
                [
                  { action: 'left', label: 'Xoay sang trái', Icon: RotateCcw },
                  { action: 'right', label: 'Xoay sang phải', Icon: RotateCw },
                  { action: 'in', label: 'Phóng to khu vườn', Icon: ZoomIn },
                  { action: 'out', label: 'Thu nhỏ khu vườn', Icon: ZoomOut },
                ] as const
              ).map(({ action, label, Icon }) => (
                <button
                  type="button"
                  key={action}
                  aria-label={label}
                  title={label}
                  onClick={() => cameraActionsRef.current?.(action)}
                >
                  <Icon size={16} aria-hidden="true" />
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setPaused((value) => !value)}
              aria-pressed={paused}
              disabled={reduced}
              aria-label={
                reduced
                  ? 'Chuyển động đã giảm theo cài đặt thiết bị'
                  : paused
                    ? 'Tiếp tục chuyển động'
                    : 'Tạm dừng chuyển động'
              }
            >
              {paused || reduced ? (
                <Play size={16} aria-hidden="true" />
              ) : (
                <Pause size={16} aria-hidden="true" />
              )}
              <span>
                {reduced
                  ? 'Giảm chuyển động'
                  : paused
                    ? 'Tiếp tục'
                    : 'Tạm dừng'}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
