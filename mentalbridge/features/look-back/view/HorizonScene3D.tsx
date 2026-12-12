import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import type { HorizonNode3D } from './constellationLogic'
import type { EmotionLevel } from './look-back-view-model'
import styles from './HorizonScene3D.module.css'

interface HorizonScene3DProps {
  nodes: HorizonNode3D[]
  activeIndex: number | null
  activeScreenRatio?: number | null
  scrollProgress?: number
}

const _camTargetPos = new THREE.Vector3()
const _lookAtPos = new THREE.Vector3(0, 0.15, 0)
const _tmpColor = new THREE.Color()
const _targetSkyColor = new THREE.Color(0xf1f5f1)
const _targetSunColor = new THREE.Color(0xffe4ad)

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

function getAtmosphereTarget(level: EmotionLevel | null | undefined): {
  skyHex: number
  sunHex: number
  sunOpacity: number
  beamHex: number
} {
  switch (level) {
    case 5:
      return {
        skyHex: 0xf7f4e8,
        sunHex: 0xffdf99,
        sunOpacity: 0.92,
        beamHex: 0xd99b38,
      }
    case 4:
      return {
        skyHex: 0xeef5ef,
        sunHex: 0xffe8b8,
        sunOpacity: 0.82,
        beamHex: 0x267549,
      }
    case 3:
      return {
        skyHex: 0xeef3f1,
        sunHex: 0xf6ebd2,
        sunOpacity: 0.68,
        beamHex: 0x5d7a69,
      }
    case 2:
      return {
        skyHex: 0xe8eff4,
        sunHex: 0xd9e8f5,
        sunOpacity: 0.52,
        beamHex: 0x456e8f,
      }
    case 1:
      return {
        skyHex: 0xe5ebf2,
        sunHex: 0xcbd8eb,
        sunOpacity: 0.45,
        beamHex: 0x485f80,
      }
    default:
      return {
        skyHex: 0xf0f4f1,
        sunHex: 0xffe5b0,
        sunOpacity: 0.72,
        beamHex: 0x476b57,
      }
  }
}

function createRadialTexture(
  stops: Array<[number, string]>,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 96
  canvas.height = 96
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const grad = ctx.createRadialGradient(48, 48, 2, 48, 48, 46)
    for (const [offset, color] of stops) {
      grad.addColorStop(offset, color)
    }
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 96, 96)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function createBeamGradientTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 128)
    grad.addColorStop(0, 'rgba(255, 255, 255, 0)')
    grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.34)')
    grad.addColorStop(0.85, 'rgba(255, 255, 255, 0.14)')
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 64, 128)

    // Soft horizontal vignette so beam edges feather smoothly
    ctx.globalCompositeOperation = 'destination-in'
    const hGrad = ctx.createLinearGradient(0, 0, 64, 0)
    hGrad.addColorStop(0, 'rgba(0,0,0,0)')
    hGrad.addColorStop(0.5, 'rgba(0,0,0,1)')
    hGrad.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = hGrad
    ctx.fillRect(0, 0, 64, 128)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function createSculptedRidge(
  width: number,
  depth: number,
  xSegs: number,
  zSegs: number,
  yBase: number,
  amplitude: number,
  phase: number,
  crestColorHex: number,
  valleyColorHex: number,
): {
  mesh: THREE.Mesh
  geometry: THREE.PlaneGeometry
  material: THREE.MeshStandardMaterial
} {
  const geometry = new THREE.PlaneGeometry(width, depth, xSegs, zSegs)
  geometry.rotateX(-Math.PI / 2)

  const pos = geometry.attributes.position
  const colors = new Float32Array(pos.count * 3)
  const cCrest = new THREE.Color(crestColorHex)
  const cValley = new THREE.Color(valleyColorHex)

  for (let i = 0; i < pos.count; i += 1) {
    const vx = pos.getX(i)
    const vz = pos.getZ(i)
    const wave =
      Math.sin(vx * 0.33 + phase) * amplitude * 0.56 +
      Math.cos(vx * 0.67 - phase * 0.72) * amplitude * 0.28 +
      Math.sin(vz * 0.85 + vx * 0.16) * amplitude * 0.14
    const ridgePeak =
      Math.exp(-Math.pow((vz + 0.08) / (depth * 0.38), 2)) * amplitude * 0.58
    const y = yBase + wave + ridgePeak
    pos.setY(i, y)

    const hNorm = THREE.MathUtils.clamp(
      (y - (yBase - amplitude)) / (amplitude * 2.1),
      0,
      1,
    )
    _tmpColor.copy(cValley).lerp(cCrest, hNorm)
    colors[i * 3] = _tmpColor.r
    colors[i * 3 + 1] = _tmpColor.g
    colors[i * 3 + 2] = _tmpColor.b
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geometry.computeVertexNormals()

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.04,
    flatShading: true,
  })

  const mesh = new THREE.Mesh(geometry, material)
  return { mesh, geometry, material }
}

/**
 * Interactive living Three.js horizon panorama:
 * Three sculpted ridge layers, valley mist, reflective water ribbon,
 * drifting pollen motes, and an atmospheric light beam that glides smoothly
 * to echo the currently hovered or selected day's weather.
 */
export function HorizonScene3D({
  nodes,
  activeIndex,
  activeScreenRatio = null,
  scrollProgress = 0,
}: HorizonScene3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null)
  const activeIndexRef = useRef<number | null>(activeIndex)
  const activeRatioRef = useRef<number | null>(activeScreenRatio)
  const scrollProgressRef = useRef<number>(scrollProgress)
  const requestRenderRef = useRef<(() => void) | null>(null)
  const transitionRemainRef = useRef<number>(0)

  useEffect(() => {
    activeIndexRef.current = activeIndex
    activeRatioRef.current = activeScreenRatio
    scrollProgressRef.current = scrollProgress
    transitionRemainRef.current = 1.4
    requestRenderRef.current?.()
  }, [activeIndex, activeScreenRatio, scrollProgress])

  useEffect(() => {
    const container = mountRef.current
    if (!container) return

    const isSoftwareGl = detectSoftwareWebGL()
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let width = Math.max(container.clientWidth, 320)
    let height = Math.max(container.clientHeight, 210)

    const scene = new THREE.Scene()
    const currentSkyColor = new THREE.Color(0xf0f4f1)
    scene.background = currentSkyColor
    const fog = new THREE.FogExp2(0xf0f4f1, 0.015)
    scene.fog = fog

    const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 80)
    camera.position.set(0, 1.32, 11.4)
    camera.lookAt(_lookAtPos)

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
    renderer.toneMappingExposure = 1.05
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    )
    renderer.setSize(width, height)
    renderer.shadowMap.enabled = false
    renderer.domElement.style.display = 'block'
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    container.appendChild(renderer.domElement)

    const disposables: Array<{ dispose: () => void }> = []

    const pmrem = new THREE.PMREMGenerator(renderer)
    const roomEnv = new RoomEnvironment()
    const envTarget = pmrem.fromScene(roomEnv, 0.04)
    scene.environment = envTarget.texture
    roomEnv.dispose()
    pmrem.dispose()
    disposables.push(envTarget)

    // Three-point botanical light rig
    const hemiLight = new THREE.HemisphereLight(0xf6fbf9, 0x6e9880, 0.92)
    scene.add(hemiLight)

    const sunKey = new THREE.DirectionalLight(0xffe4ad, 1.55)
    sunKey.position.set(-7.5, 5.2, 6.2)
    scene.add(sunKey)

    const skyRim = new THREE.DirectionalLight(0xb5d6e8, 0.62)
    skyRim.position.set(7.5, 4.0, -5.0)
    scene.add(skyRim)

    // Soft glowing sun corona upper-left
    const sunDiscTex = createRadialTexture([
      [0, 'rgba(255, 245, 210, 0.95)'],
      [0.36, 'rgba(255, 232, 180, 0.42)'],
      [1, 'rgba(255, 232, 180, 0)'],
    ])
    const sunMat = new THREE.SpriteMaterial({
      map: sunDiscTex,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    })
    const sunSprite = new THREE.Sprite(sunMat)
    sunSprite.position.set(-5.8, 1.95, -8.5)
    sunSprite.scale.set(5.2, 5.2, 1)
    scene.add(sunSprite)
    disposables.push(sunDiscTex, sunMat)

    // Sculpted 3-tier sage mountain ridges along the wide multi-chapter horizon
    const farMountain = createSculptedRidge(
      56,
      7.6,
      72,
      7,
      -1.16,
      0.94,
      0.55,
      0x90b5a4,
      0xb8d2c6,
    )
    farMountain.mesh.position.set(0, 0, -5.8)
    scene.add(farMountain.mesh)
    disposables.push(farMountain.geometry, farMountain.material)

    const midHills = createSculptedRidge(
      52,
      6.8,
      66,
      7,
      -1.38,
      0.68,
      2.25,
      0x74a38a,
      0x9ec4af,
    )
    midHills.mesh.position.set(0, 0, -3.0)
    scene.add(midHills.mesh)
    disposables.push(midHills.geometry, midHills.material)

    const frontTerrace = createSculptedRidge(
      48,
      5.4,
      62,
      6,
      -1.62,
      0.38,
      4.1,
      0x8db99f,
      0xb8d9c5,
    )
    frontTerrace.mesh.position.set(0, 0, -0.7)
    scene.add(frontTerrace.mesh)
    disposables.push(frontTerrace.geometry, frontTerrace.material)

    // Calm reflective meadow water plane nested at the very base
    const lakeGeo = new THREE.PlaneGeometry(54, 3.2)
    lakeGeo.rotateX(-Math.PI / 2)
    const lakeMat = new THREE.MeshStandardMaterial({
      color: 0xcbe0d5,
      roughness: 0.18,
      metalness: 0.32,
      transparent: true,
      opacity: 0.68,
    })
    const lakeMesh = new THREE.Mesh(lakeGeo, lakeMat)
    lakeMesh.position.set(0, -1.52, 0.8)
    scene.add(lakeMesh)
    disposables.push(lakeGeo, lakeMat)

    // Translucent drifting morning mist ribbon between mid & front hills
    const mistTex = createRadialTexture([
      [0, 'rgba(246, 250, 248, 0.62)'],
      [0.55, 'rgba(238, 245, 241, 0.25)'],
      [1, 'rgba(238, 245, 241, 0)'],
    ])
    const mistPlanes: Array<{
      sprite: THREE.Sprite
      baseX: number
      speed: number
    }> = []
    for (let m = 0; m < 4; m += 1) {
      const mMat = new THREE.SpriteMaterial({
        map: mistTex,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      })
      const mSprite = new THREE.Sprite(mMat)
      const bx = -5.5 + m * 3.8
      mSprite.position.set(bx, -0.95 + (m % 2) * 0.2, -2.0 - (m % 2) * 1.4)
      mSprite.scale.set(6.5, 1.35, 1)
      scene.add(mSprite)
      mistPlanes.push({ sprite: mSprite, baseX: bx, speed: 0.14 + m * 0.03 })
      disposables.push(mMat)
    }
    disposables.push(mistTex)

    // Vertical atmospheric light-column tracking the active/hovered day
    const beamTex = createBeamGradientTexture()
    const beamMat = new THREE.MeshBasicMaterial({
      map: beamTex,
      color: 0x267549,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    const beamGeo = new THREE.PlaneGeometry(0.95, 3.8)
    const beamMesh = new THREE.Mesh(beamGeo, beamMat)
    beamMesh.position.set(0, 0.15, -0.3)
    scene.add(beamMesh)
    disposables.push(beamTex, beamMat, beamGeo)

    // Ground glow halo beneath hovered/selected day
    const beaconTex = createRadialTexture([
      [0, 'rgba(27, 94, 58, 0.34)'],
      [0.45, 'rgba(116, 179, 140, 0.14)'],
      [1, 'rgba(116, 179, 140, 0)'],
    ])
    const beaconMat = new THREE.SpriteMaterial({
      map: beaconTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
    const hoverBeacon = new THREE.Sprite(beaconMat)
    hoverBeacon.position.set(0, -1.15, -0.2)
    hoverBeacon.scale.set(2.5, 1.15, 1)
    scene.add(hoverBeacon)
    disposables.push(beaconTex, beaconMat)

    // Gentle floating botanical light motes
    const moteCount = 34
    const motePos = new Float32Array(moteCount * 3)
    for (let i = 0; i < moteCount; i += 1) {
      const s1 = ((i * 9301 + 49297) % 233280) / 233280
      const s2 = ((i * 7127 + 12347) % 233280) / 233280
      const s3 = ((i * 3571 + 29111) % 233280) / 233280
      motePos[i * 3] = (s1 - 0.5) * 16.5
      motePos[i * 3 + 1] = -0.85 + s2 * 2.5
      motePos[i * 3 + 2] = -5.5 + s3 * 4.2
    }
    const moteGeo = new THREE.BufferGeometry()
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3))
    const moteTex = createRadialTexture([
      [0, 'rgba(255, 252, 238, 0.92)'],
      [0.45, 'rgba(220, 240, 228, 0.32)'],
      [1, 'rgba(220, 240, 228, 0)'],
    ])
    const moteMat = new THREE.PointsMaterial({
      map: moteTex,
      size: 0.17,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      color: 0xffffff,
    })
    const motes = new THREE.Points(moteGeo, moteMat)
    scene.add(motes)
    disposables.push(moteGeo, moteTex, moteMat)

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

    const renderFrame = (now: number) => {
      if (disposed) return
      renderDirty = false

      const dt = Math.min((now - lastTime) / 1000, 0.1)
      lastTime = now
      elapsedTotal += dt

      const activeIdx = activeIndexRef.current
      const activeNode =
        activeIdx !== null ? nodes.find((n) => n.index === activeIdx) : null
      const atmo = getAtmosphereTarget(activeNode?.emotionLevel)

      const dampAlpha = 1 - Math.exp(-9.5 * Math.max(dt, 0.016))

      // Smoothly modulate sky tint, fog & sun illumination toward active day emotion
      _targetSkyColor.setHex(atmo.skyHex)
      currentSkyColor.lerp(_targetSkyColor, dampAlpha)
      fog.color.copy(currentSkyColor)

      _targetSunColor.setHex(atmo.sunHex)
      sunKey.color.lerp(_targetSunColor, dampAlpha)
      sunMat.opacity = THREE.MathUtils.lerp(
        sunMat.opacity,
        atmo.sunOpacity,
        dampAlpha,
      )

      // Panoramic scroll pan across chapters + gentle active day parallax
      const panBaseX =
        (THREE.MathUtils.clamp(scrollProgressRef.current, 0, 1) - 0.5) * 4.4
      const dayParallaxX =
        activeRatioRef.current !== null &&
        Number.isFinite(activeRatioRef.current)
          ? (activeRatioRef.current - 0.5) * 0.65
          : 0
      const targetCamX = panBaseX + dayParallaxX
      const targetCamY = activeNode ? 1.44 : 1.32
      _camTargetPos.set(targetCamX, targetCamY, 11.4)
      camera.position.lerp(_camTargetPos, dampAlpha)
      _lookAtPos.set(panBaseX + dayParallaxX * 0.35, 0.15, 0)
      camera.lookAt(_lookAtPos)

      if (activeNode) {
        const ratio = activeRatioRef.current
        let targetBeamX = activeNode.pos3d.x
        if (ratio !== null && Number.isFinite(ratio)) {
          const halfFovRad = THREE.MathUtils.degToRad(camera.fov * 0.5)
          const distToBeam = camera.position.z - -0.3
          const halfVisibleW = Math.tan(halfFovRad) * distToBeam * camera.aspect
          const lookCenterAtBeam =
            camera.position.x +
            ((_lookAtPos.x - camera.position.x) * distToBeam) /
              (camera.position.z - _lookAtPos.z)
          targetBeamX = lookCenterAtBeam + (ratio - 0.5) * 2 * halfVisibleW
        }

        hoverBeacon.position.x = THREE.MathUtils.lerp(
          hoverBeacon.position.x,
          targetBeamX,
          dampAlpha,
        )
        beaconMat.opacity = THREE.MathUtils.lerp(
          beaconMat.opacity,
          0.85,
          dampAlpha,
        )

        beamMesh.position.x = THREE.MathUtils.lerp(
          beamMesh.position.x,
          targetBeamX,
          dampAlpha,
        )
        _tmpColor.setHex(atmo.beamHex)
        beamMat.color.lerp(_tmpColor, dampAlpha)
        beamMat.opacity = THREE.MathUtils.lerp(beamMat.opacity, 0.36, dampAlpha)
      } else {
        beaconMat.opacity = THREE.MathUtils.lerp(
          beaconMat.opacity,
          0,
          dampAlpha,
        )
        beamMat.opacity = THREE.MathUtils.lerp(beamMat.opacity, 0, dampAlpha)
      }

      if (!prefersReducedMotion) {
        for (let m = 0; m < mistPlanes.length; m += 1) {
          const mp = mistPlanes[m]
          mp.sprite.position.x =
            mp.baseX + Math.sin(elapsedTotal * mp.speed + m) * 0.85
        }
        motes.position.x = Math.sin(elapsedTotal * 0.16) * 0.25
        motes.position.y = Math.cos(elapsedTotal * 0.22) * 0.08
      }

      renderer.render(scene, camera)

      const continueDrift = !isSoftwareGl && !prefersReducedMotion
      if (transitionRemainRef.current > 0) {
        transitionRemainRef.current -= Math.max(dt, 0.016)
        renderDirty = true
      } else if (continueDrift) {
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

    const requestRender = () => {
      if (disposed) return
      if (renderBusy) {
        renderDirty = true
        return
      }
      renderBusy = true
      frameId = window.requestAnimationFrame(renderFrame)
    }

    requestRenderRef.current = requestRender
    transitionRemainRef.current = 0.25
    requestRender()

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (!entry || disposed) return
      width = Math.max(entry.contentRect.width, 280)
      height = Math.max(entry.contentRect.height, 180)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.setSize(width, height)
      requestRender()
    })
    resizeObserver.observe(container)

    return () => {
      disposed = true
      requestRenderRef.current = null
      window.cancelAnimationFrame(frameId)
      window.clearTimeout(frameId)
      resizeObserver.disconnect()
      for (const item of disposables) {
        item.dispose()
      }
      renderer.dispose()
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
    }
  }, [nodes])

  return (
    <div
      ref={mountRef}
      className={styles.canvasHost}
      data-testid="horizon-3d-canvas"
      aria-hidden="true"
    />
  )
}
