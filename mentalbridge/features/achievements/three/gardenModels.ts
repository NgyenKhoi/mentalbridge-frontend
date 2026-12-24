import * as THREE from 'three'
import type {
  FlowerSpecies,
  GardenTimeMood,
  MilestoneAchievement,
} from '../types/achievements'
import { getHillHeight } from '../utils/achievementsLogic'
import {
  createLakeWaterMaterial,
  type SharedGardenMaterials,
} from './gardenMaterials'

export interface FlowerInstanceHandle {
  milestoneId: string
  syncAppearance: (milestone: MilestoneAchievement) => void
  root: THREE.Group
  hitProxy: THREE.Mesh
  stemPivot: THREE.Group
  leafPivots: THREE.Group[]
  headGroup: THREE.Group
  petalPivots: THREE.Group[]
  sproutGroup: THREE.Group
  selectionRing: THREE.Mesh
  petalMaterial: THREE.MeshPhysicalMaterial
  ringMaterial: THREE.MeshBasicMaterial
  worldTopPos: THREE.Vector3
  phaseOffset: number
  baseScale: number
  /** 0.0 = dormant sprout, 1.0 = full bloom */
  growthProgress: number
  targetGrowth: number
  growthVelocity: number
  bloomBurstTimer: number
}

export interface GardenWorldHandles {
  terrainGroup: THREE.Group
  waterMaterial: THREE.MeshPhysicalMaterial
  lanternBulbMat: THREE.MeshStandardMaterial
  lanternLight: THREE.PointLight
  cottageWindowMat: THREE.MeshStandardMaterial
  fireflyPoints: THREE.Points
  fireflyMaterial: THREE.PointsMaterial
  fireflyBasePositions: Float32Array
  lilyPadGroups: THREE.Group[]
  dispose: () => void
}

function createLeafShape(length = 0.34, width = 0.13): THREE.Shape {
  const s = new THREE.Shape()
  s.moveTo(0, 0)
  s.bezierCurveTo(width, length * 0.28, width * 0.92, length * 0.78, 0, length)
  s.bezierCurveTo(-width * 0.92, length * 0.78, -width, length * 0.28, 0, 0)
  return s
}

function createPetalShape(
  length = 0.28,
  width = 0.11,
  pointed = false,
): THREE.Shape {
  const s = new THREE.Shape()
  s.moveTo(0, 0)
  if (pointed) {
    s.bezierCurveTo(
      width * 0.95,
      length * 0.32,
      width * 0.7,
      length * 0.78,
      0,
      length,
    )
    s.bezierCurveTo(
      -width * 0.7,
      length * 0.78,
      -width * 0.95,
      length * 0.32,
      0,
      0,
    )
  } else {
    s.bezierCurveTo(
      width,
      length * 0.35,
      width * 0.85,
      length * 0.96,
      0,
      length,
    )
    s.bezierCurveTo(-width * 0.85, length * 0.96, -width, length * 0.35, 0, 0)
  }
  return s
}

export function createHillsideTerrain(
  materials: SharedGardenMaterials,
  glowTexture: THREE.Texture,
  initialMood: GardenTimeMood,
  isSoftwareGl: boolean,
): GardenWorldHandles {
  const disposables: Array<{ dispose: () => void }> = []
  const terrainGroup = new THREE.Group()

  // 1. Expanded lush hillside island dipping smoothly into a pebbled lakebed
  const hillGeo = new THREE.PlaneGeometry(74, 74, 124, 124)
  hillGeo.rotateX(-Math.PI / 2)
  const posAttr = hillGeo.attributes.position
  const colors = new Float32Array(posAttr.count * 3)

  const cLakeBed = new THREE.Color('#66ADA4')
  const cSand = new THREE.Color('#D9D2B8')
  const cShoreMoss = new THREE.Color('#5E9F62')
  const cMeadow = new THREE.Color('#70B56C')
  const cCrest = new THREE.Color('#91C877')
  const tmpColor = new THREE.Color()

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i)
    const z = posAttr.getZ(i)
    const y = getHillHeight(x, z)
    posAttr.setY(i, y)

    if (y < -0.18) {
      tmpColor.copy(cLakeBed)
    } else if (y < 0.08) {
      tmpColor.copy(cLakeBed).lerp(cSand, (y + 0.18) / 0.26)
    } else if (y < 0.28) {
      tmpColor.copy(cSand).lerp(cShoreMoss, (y - 0.08) / 0.2)
    } else if (y < 0.78) {
      tmpColor.copy(cShoreMoss).lerp(cMeadow, (y - 0.28) / 0.5)
    } else {
      tmpColor.copy(cMeadow).lerp(cCrest, Math.min(1, (y - 0.78) / 0.65))
    }

    colors[i * 3] = tmpColor.r
    colors[i * 3 + 1] = tmpColor.g
    colors[i * 3 + 2] = tmpColor.b
  }
  hillGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  hillGeo.computeVertexNormals()

  const hillMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.02,
  })
  const hillMesh = new THREE.Mesh(hillGeo, hillMat)
  hillMesh.receiveShadow = true
  terrainGroup.add(hillMesh)
  disposables.push(hillGeo, hillMat)

  // 2. Surrounding Animated Water Lake at y = 0.0
  const waterGeo = new THREE.PlaneGeometry(76, 76, 92, 92)
  waterGeo.rotateX(-Math.PI / 2)
  const waterMaterial = createLakeWaterMaterial(initialMood, isSoftwareGl)
  const waterMesh = new THREE.Mesh(waterGeo, waterMaterial)
  waterMesh.position.y = 0.0
  waterMesh.receiveShadow = true
  terrainGroup.add(waterMesh)
  disposables.push(waterGeo, waterMaterial)

  // 3. Always-Present Cozy Wooden Garden Cottage ("Ngôi nhà gỗ ven đồi")
  const cottageGroup = new THREE.Group()
  const cx = -3.85
  const cz = -2.15
  const cy = getHillHeight(cx, cz)
  cottageGroup.position.set(cx, cy - 0.04, cz)
  cottageGroup.rotation.y = 0.36

  const cabinWallMat = new THREE.MeshStandardMaterial({
    color: '#B07D52',
    roughness: 0.76,
  })
  const cabinTrimMat = new THREE.MeshStandardMaterial({
    color: '#784E32',
    roughness: 0.7,
  })
  const roofMat = new THREE.MeshStandardMaterial({
    color: '#583A2E',
    roughness: 0.74,
  })
  const porchDeckMat = new THREE.MeshStandardMaterial({
    color: '#9C6D46',
    roughness: 0.78,
  })
  const doorMat = new THREE.MeshStandardMaterial({
    color: '#5D3D2A',
    roughness: 0.65,
  })
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#FBBF24',
    roughness: 0.3,
    metalness: 0.75,
  })
  const cottageWindowMat = new THREE.MeshStandardMaterial({
    color: '#FFEBB7',
    emissive: '#FFB951',
    emissiveIntensity: 0.45,
    roughness: 0.22,
  })
  const flowerBoxBloomMat = new THREE.MeshStandardMaterial({
    color: '#FB7185',
    roughness: 0.5,
  })

  const plinthCottageGeo = new THREE.BoxGeometry(2.1, 0.28, 1.85)
  const wallsGeo = new THREE.BoxGeometry(1.86, 1.02, 1.42)
  const gableShape = new THREE.Shape()
  gableShape.moveTo(-0.93, 0)
  gableShape.lineTo(0.93, 0)
  gableShape.lineTo(0, 0.68)
  gableShape.closePath()
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, {
    depth: 1.42,
    bevelEnabled: false,
  })
  gableGeo.translate(0, 0, -0.71)

  const roofSlopeGeo = new THREE.BoxGeometry(1.36, 0.09, 1.98)
  const porchGeo = new THREE.BoxGeometry(1.94, 0.12, 0.62)
  const stepGeo = new THREE.BoxGeometry(0.74, 0.08, 0.24)
  const postCottageGeo = new THREE.CylinderGeometry(0.042, 0.048, 0.96, 8)
  const porchRoofGeo = new THREE.BoxGeometry(1.98, 0.07, 0.68)
  const chimneyGeo = new THREE.BoxGeometry(0.26, 0.78, 0.26)
  const doorGeo = new THREE.BoxGeometry(0.42, 0.76, 0.06)
  const knobGeo = new THREE.SphereGeometry(0.028, 8, 8)
  const winPaneGeo = new THREE.BoxGeometry(0.36, 0.36, 0.06)
  const winSideGeo = new THREE.BoxGeometry(0.06, 0.36, 0.44)
  const planterGeo = new THREE.BoxGeometry(0.42, 0.1, 0.14)
  const planterBloomGeo = new THREE.SphereGeometry(0.055, 8, 6)

  disposables.push(
    cabinWallMat,
    cabinTrimMat,
    roofMat,
    porchDeckMat,
    doorMat,
    brassMat,
    cottageWindowMat,
    flowerBoxBloomMat,
    plinthCottageGeo,
    wallsGeo,
    gableGeo,
    roofSlopeGeo,
    porchGeo,
    stepGeo,
    postCottageGeo,
    porchRoofGeo,
    chimneyGeo,
    doorGeo,
    knobGeo,
    winPaneGeo,
    winSideGeo,
    planterGeo,
    planterBloomGeo,
  )

  const cPlinth = new THREE.Mesh(plinthCottageGeo, materials.stone)
  cPlinth.position.set(0, 0.1, 0.12)
  cPlinth.castShadow = true
  cPlinth.receiveShadow = true
  cottageGroup.add(cPlinth)

  const walls = new THREE.Mesh(wallsGeo, cabinWallMat)
  walls.position.set(0, 0.72, -0.05)
  walls.castShadow = true
  walls.receiveShadow = true
  cottageGroup.add(walls)

  const gable = new THREE.Mesh(gableGeo, cabinWallMat)
  gable.position.set(0, 1.22, -0.05)
  gable.castShadow = true
  cottageGroup.add(gable)

  const roofLeft = new THREE.Mesh(roofSlopeGeo, roofMat)
  roofLeft.position.set(-0.56, 1.54, -0.05)
  roofLeft.rotation.z = 0.64
  roofLeft.castShadow = true
  const roofRight = new THREE.Mesh(roofSlopeGeo, roofMat)
  roofRight.position.set(0.56, 1.54, -0.05)
  roofRight.rotation.z = -0.64
  roofRight.castShadow = true
  cottageGroup.add(roofLeft, roofRight)

  const chimney = new THREE.Mesh(chimneyGeo, materials.stone)
  chimney.position.set(-0.52, 1.72, -0.35)
  chimney.castShadow = true
  cottageGroup.add(chimney)

  // Porch deck + steps + veranda overhang
  const porch = new THREE.Mesh(porchGeo, porchDeckMat)
  porch.position.set(0, 0.24, 0.94)
  porch.castShadow = true
  porch.receiveShadow = true
  cottageGroup.add(porch)

  const step1 = new THREE.Mesh(stepGeo, porchDeckMat)
  step1.position.set(0, 0.13, 1.32)
  step1.receiveShadow = true
  cottageGroup.add(step1)

  ;[-0.86, -0.34, 0.34, 0.86].forEach((px) => {
    const p = new THREE.Mesh(postCottageGeo, cabinTrimMat)
    p.position.set(px, 0.75, 1.18)
    p.castShadow = true
    cottageGroup.add(p)
  })

  const porchAwning = new THREE.Mesh(porchRoofGeo, roofMat)
  porchAwning.position.set(0, 1.24, 0.95)
  porchAwning.rotation.x = 0.24
  porchAwning.castShadow = true
  cottageGroup.add(porchAwning)

  // Door + knob
  const door = new THREE.Mesh(doorGeo, doorMat)
  door.position.set(0, 0.64, 0.67)
  const knob = new THREE.Mesh(knobGeo, brassMat)
  knob.position.set(0.13, 0.63, 0.71)
  cottageGroup.add(door, knob)

  // Warm glowing windows + window flower boxes
  ;[-0.55, 0.55].forEach((wx) => {
    const w = new THREE.Mesh(winPaneGeo, cottageWindowMat)
    w.position.set(wx, 0.78, 0.67)
    const box = new THREE.Mesh(planterGeo, cabinTrimMat)
    box.position.set(wx, 0.55, 0.73)
    cottageGroup.add(w, box)
    ;[-0.12, 0, 0.12].forEach((bo) => {
      const fl = new THREE.Mesh(planterBloomGeo, flowerBoxBloomMat)
      fl.position.set(wx + bo, 0.63, 0.74)
      cottageGroup.add(fl)
    })
  })

  const sideWinR = new THREE.Mesh(winSideGeo, cottageWindowMat)
  sideWinR.position.set(0.94, 0.78, -0.05)
  cottageGroup.add(sideWinR)

  terrainGroup.add(cottageGroup)

  // 4. Winding river-stone footpath from cottage porch across the expanded island
  const stonePoints: Array<[number, number, number, number]> = [
    [-3.15, -0.65, 0.34, 0.22],
    [-2.4, -0.15, 0.32, -0.25],
    [-1.4, 0.35, 0.33, 0.32],
    [-0.25, 0.62, 0.34, -0.12],
    [0.85, 0.55, 0.32, 0.28],
    [2.05, 0.38, 0.32, -0.2],
    [3.25, 0.25, 0.3, 0.35],
    [4.4, 0.12, 0.28, -0.18],
  ]
  const baseStoneGeo = new THREE.CylinderGeometry(1, 1.08, 0.08, 12)
  disposables.push(baseStoneGeo)

  for (const [sx, sz, rad, rot] of stonePoints) {
    const sy = getHillHeight(sx, sz)
    const stone = new THREE.Mesh(baseStoneGeo, materials.stone)
    stone.position.set(sx, sy + 0.012, sz)
    stone.scale.set(rad, 1, rad * 0.76)
    stone.rotation.y = rot
    stone.receiveShadow = true
    stone.castShadow = true
    terrainGroup.add(stone)
  }

  // 5. Lush Instanced Grass Blades (680 blades across expanded island)
  const bladeShape = new THREE.Shape()
  bladeShape.moveTo(-0.024, 0)
  bladeShape.quadraticCurveTo(0.01, 0.16, 0.03, 0.3)
  bladeShape.quadraticCurveTo(-0.01, 0.16, 0.024, 0)
  const bladeGeo = new THREE.ShapeGeometry(bladeShape, 4)
  const grassMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.65,
    metalness: 0.02,
    side: THREE.DoubleSide,
  })
  const grassCount = 680
  const grassInstanced = new THREE.InstancedMesh(bladeGeo, grassMat, grassCount)
  grassInstanced.receiveShadow = true
  disposables.push(bladeGeo, grassMat)

  const dummy = new THREE.Object3D()
  const bladeColors = [
    new THREE.Color('#478D56'),
    new THREE.Color('#63A864'),
    new THREE.Color('#7EC26E'),
    new THREE.Color('#3F7E4E'),
  ]

  let placedGrass = 0
  for (let i = 0; i < 1200 && placedGrass < grassCount; i++) {
    const t1 = Math.sin(i * 12.9898) * 43758.5453
    const t2 = Math.sin(i * 78.233 + 1.7) * 29431.123
    const r1 = t1 - Math.floor(t1)
    const r2 = t2 - Math.floor(t2)
    const gx = (r1 - 0.5) * 14.2
    const gz = (r2 - 0.5) * 10.2
    // Keep grass clear from inside the cottage footprint
    if (gx > -5.0 && gx < -2.65 && gz > -3.15 && gz < -1.1) continue
    const gy = getHillHeight(gx, gz)
    if (gy < 0.15) continue

    dummy.position.set(gx, gy - 0.01, gz)
    dummy.rotation.set((r1 - 0.5) * 0.24, r2 * Math.PI * 2, (r2 - 0.5) * 0.2)
    const s = 0.78 + (placedGrass % 7) * 0.1
    dummy.scale.set(s, s * (0.85 + (placedGrass % 5) * 0.13), s)
    dummy.updateMatrix()
    grassInstanced.setMatrixAt(placedGrass, dummy.matrix)
    grassInstanced.setColorAt(
      placedGrass,
      bladeColors[placedGrass % bladeColors.length],
    )
    placedGrass++
  }
  grassInstanced.count = placedGrass
  grassInstanced.instanceMatrix.needsUpdate = true
  if (grassInstanced.instanceColor)
    grassInstanced.instanceColor.needsUpdate = true
  grassInstanced.computeBoundingSphere()
  terrainGroup.add(grassInstanced)

  // 6. Lush Colorful Wildflower Carpet (190 multi-hued wildflower tufts across the expanded meadow)
  const wildflowerGeo = new THREE.IcosahedronGeometry(0.058, 0)
  const wildflowerMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.42,
    metalness: 0.02,
  })
  const wildCount = 190
  const wildInstanced = new THREE.InstancedMesh(
    wildflowerGeo,
    wildflowerMat,
    wildCount,
  )
  disposables.push(wildflowerGeo, wildflowerMat)

  const wildColors = [
    new THREE.Color('#FDE047'),
    new THREE.Color('#FB7185'),
    new THREE.Color('#A78BFA'),
    new THREE.Color('#38BDF8'),
    new THREE.Color('#FB923C'),
    new THREE.Color('#FFFBEB'),
  ]

  let placedWild = 0
  for (let i = 0; i < 600 && placedWild < wildCount; i++) {
    const t1 = Math.sin(i * 31.41 + 0.8) * 19412.31
    const t2 = Math.sin(i * 67.13 + 2.4) * 28174.93
    const r1 = t1 - Math.floor(t1)
    const r2 = t2 - Math.floor(t2)
    const wx = (r1 - 0.5) * 13.4
    const wz = (r2 - 0.5) * 9.5
    if (wx > -5.0 && wx < -2.65 && wz > -3.15 && wz < -1.1) continue
    const wy = getHillHeight(wx, wz)
    if (wy < 0.18) continue

    dummy.position.set(wx, wy + 0.06, wz)
    dummy.rotation.set(r1, r2 * 6, 0)
    dummy.scale.setScalar(0.75 + (placedWild % 4) * 0.22)
    dummy.updateMatrix()
    wildInstanced.setMatrixAt(placedWild, dummy.matrix)
    wildInstanced.setColorAt(
      placedWild,
      wildColors[placedWild % wildColors.length],
    )
    placedWild++
  }
  wildInstanced.count = placedWild
  wildInstanced.instanceMatrix.needsUpdate = true
  if (wildInstanced.instanceColor)
    wildInstanced.instanceColor.needsUpdate = true
  wildInstanced.computeBoundingSphere()
  terrainGroup.add(wildInstanced)

  // 7. Floating Water Lily Pads & Pink Lotus Blossoms around the wider lake
  const lilyPadGroups: THREE.Group[] = []
  const padShape = new THREE.Shape()
  padShape.absarc(0, 0, 0.32, 0.25, Math.PI * 2 - 0.25, false)
  padShape.lineTo(0, 0)
  const padGeo = new THREE.ExtrudeGeometry(padShape, {
    depth: 0.015,
    bevelEnabled: false,
  })
  padGeo.rotateX(-Math.PI / 2)
  const padMat = new THREE.MeshStandardMaterial({
    color: '#3F8F56',
    roughness: 0.45,
  })
  const lotusBudGeo = new THREE.ConeGeometry(0.085, 0.16, 6)
  const lotusBudMat = new THREE.MeshStandardMaterial({
    color: '#F472B6',
    roughness: 0.38,
  })
  disposables.push(padGeo, padMat, lotusBudGeo, lotusBudMat)

  const lilyAngles = [
    0.22, 0.65, 1.08, 1.52, 1.98, 2.45, 2.95, 3.42, 3.9, 4.38, 4.85, 5.32, 5.78,
    6.1,
  ]
  lilyAngles.forEach((ang, idx) => {
    const rFactor = 1.12 + (idx % 3) * 0.08
    const lx = Math.cos(ang) * 7.2 * rFactor
    const lz = Math.sin(ang) * 5.2 * rFactor
    const padGroup = new THREE.Group()
    padGroup.position.set(lx, 0.02, lz)
    padGroup.rotation.y = ang + idx * 0.8

    const pad = new THREE.Mesh(padGeo, padMat)
    pad.scale.setScalar(0.85 + (idx % 3) * 0.22)
    padGroup.add(pad)

    if (idx % 2 === 0) {
      const bud = new THREE.Mesh(lotusBudGeo, lotusBudMat)
      bud.position.y = 0.08
      padGroup.add(bud)
    }
    terrainGroup.add(padGroup)
    lilyPadGroups.push(padGroup)
  })

  // 8. Cedar Garden Bench at the Central Crest
  const benchGroup = new THREE.Group()
  const bx = -0.95
  const bz = -2.95
  const by = getHillHeight(bx, bz)
  benchGroup.position.set(bx, by - 0.02, bz)
  benchGroup.rotation.y = 0.22

  const legGeo = new THREE.BoxGeometry(0.08, 0.34, 0.34)
  const slatGeo = new THREE.BoxGeometry(1.18, 0.045, 0.11)
  const postGeo = new THREE.BoxGeometry(0.06, 0.42, 0.06)
  const footGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.06, 10)
  disposables.push(legGeo, slatGeo, postGeo, footGeo)

  ;[-0.44, 0.44].forEach((ox) => {
    const foot = new THREE.Mesh(footGeo, materials.stone)
    foot.position.set(ox, 0.03, 0)
    foot.receiveShadow = true
    benchGroup.add(foot)

    const leg = new THREE.Mesh(legGeo, materials.darkIron)
    leg.position.set(ox, 0.21, 0)
    leg.castShadow = true
    benchGroup.add(leg)

    const backPost = new THREE.Mesh(postGeo, materials.darkIron)
    backPost.position.set(ox, 0.52, -0.15)
    backPost.rotation.x = -0.14
    backPost.castShadow = true
    benchGroup.add(backPost)
  })

  ;[-0.1, 0.03, 0.16].forEach((oz) => {
    const seatSlat = new THREE.Mesh(slatGeo, materials.wood)
    seatSlat.position.set(0, 0.39, oz)
    seatSlat.castShadow = true
    seatSlat.receiveShadow = true
    benchGroup.add(seatSlat)
  })

  ;[0.57, 0.7].forEach((oy) => {
    const backSlat = new THREE.Mesh(slatGeo, materials.wood)
    backSlat.position.set(0, oy, -0.17)
    backSlat.rotation.x = Math.PI / 2 - 0.16
    backSlat.castShadow = true
    benchGroup.add(backSlat)
  })
  terrainGroup.add(benchGroup)

  // 9. Garden Lantern Post at East Crest
  const lanternGroup = new THREE.Group()
  const lx = 3.1
  const lz = -2.65
  const ly = getHillHeight(lx, lz)
  lanternGroup.position.set(lx, ly - 0.02, lz)
  lanternGroup.rotation.y = -0.35

  const plinthGeo = new THREE.CylinderGeometry(0.16, 0.22, 0.14, 8)
  const poleGeo = new THREE.CylinderGeometry(0.036, 0.052, 1.38, 10)
  const armCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.36, 0),
    new THREE.Vector3(0.08, 1.54, 0.05),
    new THREE.Vector3(0.28, 1.48, 0.12),
  ])
  const armGeo = new THREE.TubeGeometry(armCurve, 12, 0.022, 8, false)
  const capGeo = new THREE.ConeGeometry(0.14, 0.1, 6)
  const bulbGeo = new THREE.CylinderGeometry(0.075, 0.06, 0.16, 6)
  const lanternBulbMat = new THREE.MeshStandardMaterial({
    color: '#FFF4D1',
    emissive: '#FFBE55',
    emissiveIntensity: 0.3,
    roughness: 0.25,
    metalness: 0.05,
  })
  disposables.push(plinthGeo, poleGeo, armGeo, capGeo, bulbGeo, lanternBulbMat)

  const plinth = new THREE.Mesh(plinthGeo, materials.stone)
  plinth.position.y = 0.07
  plinth.castShadow = true
  lanternGroup.add(plinth)

  const pole = new THREE.Mesh(poleGeo, materials.darkIron)
  pole.position.y = 0.72
  pole.castShadow = true
  lanternGroup.add(pole)

  const arm = new THREE.Mesh(armGeo, materials.darkIron)
  arm.castShadow = true
  lanternGroup.add(arm)

  const bulb = new THREE.Mesh(bulbGeo, lanternBulbMat)
  bulb.position.set(0.28, 1.35, 0.12)
  lanternGroup.add(bulb)

  const cap = new THREE.Mesh(capGeo, materials.darkIron)
  cap.position.set(0.28, 1.46, 0.12)
  lanternGroup.add(cap)

  const lanternLight = new THREE.PointLight('#FFC971', 0.3, 10.5, 1.7)
  lanternLight.position.set(0.28, 1.34, 0.12)
  lanternGroup.add(lanternLight)
  terrainGroup.add(lanternGroup)

  // 10. Shoreline Rocks & Lush Island Perimeter Trees framing the Cottage & Meadow
  const rockGeo = new THREE.DodecahedronGeometry(0.28, 1)
  disposables.push(rockGeo)
  const rockPlacements: Array<[number, number, number, number]> = [
    [-6.15, -0.55, 1.25, 0.4],
    [-5.8, -0.1, 0.8, 1.2],
    [6.1, -0.45, 1.2, 0.9],
    [6.45, 0.2, 0.76, 2.1],
    [-3.1, -3.75, 0.95, 1.7],
    [3.5, 2.9, 0.9, 0.5],
  ]
  for (const [rx, rz, rs, rrot] of rockPlacements) {
    const rock = new THREE.Mesh(rockGeo, materials.stone)
    rock.position.set(rx, getHillHeight(rx, rz) + 0.02, rz)
    rock.scale.set(rs, rs * 0.62, rs * 0.86)
    rock.rotation.set(0.1, rrot, 0.08)
    rock.castShadow = true
    rock.receiveShadow = true
    terrainGroup.add(rock)
  }

  const treePositions: Array<[number, number, number, string]> = [
    [-5.45, -2.85, 1.22, '#539962'],
    [-5.85, -1.25, 1.02, '#68B06E'],
    [-2.55, -3.55, 1.05, '#73B974'],
    [5.25, -2.45, 1.18, '#4C915C'],
    [5.8, -1.05, 0.96, '#5FA868'],
    [1.4, -3.75, 1.08, '#58A064'],
  ]
  const trunkGeo = new THREE.CylinderGeometry(0.075, 0.125, 0.85, 8)
  const crownGeo = new THREE.IcosahedronGeometry(0.54, 1)
  disposables.push(trunkGeo, crownGeo)

  for (const [tx, tz, ts, leafHex] of treePositions) {
    const tGroup = new THREE.Group()
    tGroup.position.set(tx, getHillHeight(tx, tz) - 0.03, tz)
    tGroup.scale.setScalar(ts)

    const tMat = new THREE.MeshStandardMaterial({
      color: leafHex,
      roughness: 0.8,
    })
    const tMat2 = new THREE.MeshStandardMaterial({
      color: '#86CA7F',
      roughness: 0.76,
    })
    disposables.push(tMat, tMat2)

    const trunk = new THREE.Mesh(trunkGeo, materials.wood)
    trunk.position.y = 0.42
    trunk.castShadow = true

    const cMain = new THREE.Mesh(crownGeo, tMat)
    cMain.position.set(0, 0.98, 0)
    cMain.scale.set(1.08, 1.15, 1)
    cMain.castShadow = true

    const cSide = new THREE.Mesh(crownGeo, tMat2)
    cSide.position.set(0.3, 0.84, 0.16)
    cSide.scale.set(0.66, 0.72, 0.66)
    cSide.castShadow = true

    const cTop = new THREE.Mesh(crownGeo, tMat2)
    cTop.position.set(-0.2, 1.24, -0.1)
    cTop.scale.set(0.6, 0.64, 0.6)
    cTop.castShadow = true

    tGroup.add(trunk, cMain, cSide, cTop)
    terrainGroup.add(tGroup)
  }

  // 11. Drifting golden pollen / firefly motes
  const moteCount = 92
  const motePositions = new Float32Array(moteCount * 3)
  const fireflyBasePositions = new Float32Array(moteCount * 3)
  for (let i = 0; i < moteCount; i++) {
    const t1 = Math.sin(i * 41.3 + 0.3) * 18421.7
    const t2 = Math.sin(i * 91.7 + 2.1) * 32917.4
    const t3 = Math.sin(i * 19.1 + 4.9) * 14923.2
    const fx = (t1 - Math.floor(t1) - 0.5) * 15.0
    const fz = (t2 - Math.floor(t2) - 0.5) * 10.2
    const fy =
      Math.max(0.25, getHillHeight(fx, fz)) + 0.4 + (t3 - Math.floor(t3)) * 2.1
    motePositions[i * 3] = fx
    motePositions[i * 3 + 1] = fy
    motePositions[i * 3 + 2] = fz
    fireflyBasePositions[i * 3] = fx
    fireflyBasePositions[i * 3 + 1] = fy
    fireflyBasePositions[i * 3 + 2] = fz
  }
  const fireflyGeo = new THREE.BufferGeometry()
  fireflyGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(motePositions, 3),
  )
  const fireflyMaterial = new THREE.PointsMaterial({
    map: glowTexture,
    size: 0.24,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  })
  const fireflyPoints = new THREE.Points(fireflyGeo, fireflyMaterial)
  terrainGroup.add(fireflyPoints)
  disposables.push(fireflyGeo, fireflyMaterial)

  return {
    terrainGroup,
    waterMaterial,
    lanternBulbMat,
    lanternLight,
    cottageWindowMat,
    fireflyPoints,
    fireflyMaterial,
    fireflyBasePositions,
    lilyPadGroups,
    dispose: () => {
      disposables.forEach((d) => d.dispose())
    },
  }
}

function buildPetalsForSpecies(
  species: FlowerSpecies,
  petalMat: THREE.MeshPhysicalMaterial,
  centerMat: THREE.MeshStandardMaterial,
  disposables: Array<{ dispose: () => void }>,
): { headGroup: THREE.Group; petalPivots: THREE.Group[] } {
  const headGroup = new THREE.Group()
  const petalPivots: THREE.Group[] = []

  const calyxPts = [
    new THREE.Vector2(0, -0.06),
    new THREE.Vector2(0.045, -0.04),
    new THREE.Vector2(0.085, 0.02),
    new THREE.Vector2(0.03, 0.03),
  ]
  const calyxGeo = new THREE.LatheGeometry(calyxPts, 14)
  const calyxMat = new THREE.MeshStandardMaterial({
    color: '#397F4E',
    roughness: 0.55,
  })
  const calyx = new THREE.Mesh(calyxGeo, calyxMat)
  headGroup.add(calyx)
  disposables.push(calyxGeo, calyxMat)

  if (species === 'chamomile' || species === 'sunburst') {
    const centerGeo = new THREE.SphereGeometry(0.11, 16, 12)
    centerGeo.scale(1, 0.65, 1)
    const center = new THREE.Mesh(centerGeo, centerMat)
    center.position.y = 0.04
    center.castShadow = true
    headGroup.add(center)
    disposables.push(centerGeo)

    const petalShape = createPetalShape(
      species === 'sunburst' ? 0.34 : 0.3,
      0.082,
      species === 'sunburst',
    )
    const petalGeo = new THREE.ExtrudeGeometry(petalShape, {
      depth: 0.016,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 2,
    })
    petalGeo.rotateX(-Math.PI / 2)
    disposables.push(petalGeo)

    const count = species === 'sunburst' ? 12 : 10
    for (let i = 0; i < count; i++) {
      const pivot = new THREE.Group()
      pivot.rotation.y = (i / count) * Math.PI * 2
      pivot.position.y = 0.02 + (i % 2) * 0.012

      const petal = new THREE.Mesh(petalGeo, petalMat)
      petal.position.z = 0.075
      petal.rotation.x = 0.14 + (i % 2) * 0.08
      petal.castShadow = true
      pivot.add(petal)
      headGroup.add(pivot)
      petalPivots.push(pivot)
    }
  } else if (species === 'camellia' || species === 'wildrose') {
    const centerGeo = new THREE.SphereGeometry(0.085, 14, 12)
    const center = new THREE.Mesh(centerGeo, centerMat)
    center.position.y = 0.06
    headGroup.add(center)
    disposables.push(centerGeo)

    const petalShape = createPetalShape(0.27, 0.145, false)
    const petalGeo = new THREE.ExtrudeGeometry(petalShape, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
    })
    petalGeo.rotateX(-Math.PI / 2 + 0.38)
    disposables.push(petalGeo)

    const rings: Array<{
      count: number
      radius: number
      y: number
      tilt: number
      scale: number
    }> = [
      { count: 6, radius: 0.055, y: 0.025, tilt: 0.25, scale: 1.05 },
      { count: 5, radius: 0.032, y: 0.055, tilt: 0.62, scale: 0.78 },
    ]
    rings.forEach((ring, ringIdx) => {
      for (let i = 0; i < ring.count; i++) {
        const pivot = new THREE.Group()
        pivot.rotation.y = (i / ring.count) * Math.PI * 2 + ringIdx * 0.4
        pivot.position.y = ring.y

        const petal = new THREE.Mesh(petalGeo, petalMat)
        petal.position.z = ring.radius
        petal.rotation.x = -ring.tilt
        petal.scale.setScalar(ring.scale)
        petal.castShadow = true
        pivot.add(petal)
        headGroup.add(pivot)
        petalPivots.push(pivot)
      }
    })
  } else if (species === 'lotus') {
    const podGeo = new THREE.CylinderGeometry(0.085, 0.05, 0.08, 12)
    const pod = new THREE.Mesh(podGeo, centerMat)
    pod.position.y = 0.06
    headGroup.add(pod)
    disposables.push(podGeo)

    const petalShape = createPetalShape(0.32, 0.115, true)
    const petalGeo = new THREE.ExtrudeGeometry(petalShape, {
      depth: 0.016,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 2,
    })
    petalGeo.rotateX(-Math.PI / 2 + 0.55)
    disposables.push(petalGeo)

    for (let i = 0; i < 8; i++) {
      const pivot = new THREE.Group()
      pivot.rotation.y = (i / 8) * Math.PI * 2
      pivot.position.y = 0.02 + (i % 2) * 0.025
      const petal = new THREE.Mesh(petalGeo, petalMat)
      petal.position.z = 0.065
      petal.castShadow = true
      pivot.add(petal)
      headGroup.add(pivot)
      petalPivots.push(pivot)
    }
  } else if (species === 'bellflower') {
    const bellPts = [
      new THREE.Vector2(0.01, 0.14),
      new THREE.Vector2(0.075, 0.08),
      new THREE.Vector2(0.115, -0.02),
      new THREE.Vector2(0.165, -0.1),
      new THREE.Vector2(0.14, -0.11),
      new THREE.Vector2(0.08, 0.01),
    ]
    const bellGeo = new THREE.LatheGeometry(bellPts, 16)
    const stamenGeo = new THREE.SphereGeometry(0.045, 10, 8)
    disposables.push(bellGeo, stamenGeo)

    for (let i = 0; i < 3; i++) {
      const pivot = new THREE.Group()
      pivot.rotation.y = (i / 3) * Math.PI * 2 + 0.3
      pivot.position.set(0, -0.04 + i * 0.05, 0)

      const bell = new THREE.Mesh(bellGeo, petalMat)
      bell.position.set(0, -0.03, 0.14)
      bell.rotation.x = 0.55
      bell.scale.setScalar(0.88 - i * 0.08)
      bell.castShadow = true

      const stamen = new THREE.Mesh(stamenGeo, centerMat)
      stamen.position.set(0, -0.08, 0.18)

      pivot.add(bell, stamen)
      headGroup.add(pivot)
      petalPivots.push(pivot)
    }
  } else {
    const budGeo = new THREE.SphereGeometry(0.058, 10, 8)
    budGeo.scale(0.85, 1.35, 0.85)
    disposables.push(budGeo)

    for (let tier = 0; tier < 4; tier++) {
      const countInTier = 4
      for (let i = 0; i < countInTier; i++) {
        const pivot = new THREE.Group()
        pivot.position.y = 0.04 + tier * 0.095
        pivot.rotation.y = (i / countInTier) * Math.PI * 2 + tier * 0.45
        const floret = new THREE.Mesh(budGeo, petalMat)
        floret.position.set(0, 0, 0.055 - tier * 0.008)
        floret.rotation.x = 0.4
        floret.scale.setScalar(1 - tier * 0.13)
        floret.castShadow = true
        pivot.add(floret)
        headGroup.add(pivot)
        petalPivots.push(pivot)
      }
    }
  }

  return { headGroup, petalPivots }
}

export function createMilestoneFlowerGroup(
  milestone: MilestoneAchievement,
  materials: SharedGardenMaterials,
  isSoftwareGl: boolean,
): { handle: FlowerInstanceHandle; dispose: () => void } {
  const disposables: Array<{ dispose: () => void }> = []
  const root = new THREE.Group()
  const { x, z, scale } = milestone.gardenPos
  const groundY = getHillHeight(x, z)
  root.position.set(x, groundY - 0.015, z)

  const shadowGeo = new THREE.PlaneGeometry(0.95 * scale, 0.95 * scale)
  shadowGeo.rotateX(-Math.PI / 2)
  const shadowMesh = new THREE.Mesh(shadowGeo, materials.contactShadow)
  shadowMesh.position.y = 0.025
  root.add(shadowMesh)
  disposables.push(shadowGeo)

  const moundPts = [
    new THREE.Vector2(0, 0.1),
    new THREE.Vector2(0.18, 0.095),
    new THREE.Vector2(0.32, 0.045),
    new THREE.Vector2(0.39, 0),
  ]
  const moundGeo = new THREE.LatheGeometry(moundPts, 18)
  const mound = new THREE.Mesh(
    moundGeo,
    milestone.stage === 'bloomed' ? materials.mossCollar : materials.soil,
  )
  mound.receiveShadow = true
  mound.castShadow = true
  root.add(mound)
  disposables.push(moundGeo)

  const ringGeo = new THREE.RingGeometry(0.39, 0.47, 28)
  ringGeo.rotateX(-Math.PI / 2)
  const ringMaterial = new THREE.MeshBasicMaterial({
    color: milestone.isLatest ? '#D97706' : '#1B5E3A',
    transparent: true,
    opacity: milestone.isLatest ? 0.55 : 0,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  const selectionRing = new THREE.Mesh(ringGeo, ringMaterial)
  selectionRing.position.y = 0.032
  root.add(selectionRing)
  disposables.push(ringGeo, ringMaterial)

  const sproutGroup = new THREE.Group()
  sproutGroup.position.y = 0.08
  const sproutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.02, 0.14, 0.01),
    new THREE.Vector3(0, 0.26, 0),
  ])
  const sproutStemGeo = new THREE.TubeGeometry(sproutCurve, 8, 0.022, 6, false)
  const sproutStem = new THREE.Mesh(sproutStemGeo, materials.sproutLeaf)
  sproutGroup.add(sproutStem)

  const tinyLeafGeo = new THREE.ExtrudeGeometry(createLeafShape(0.16, 0.065), {
    depth: 0.01,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 1,
  })
  tinyLeafGeo.rotateX(-Math.PI / 2 + 0.35)
  const leftCotyledon = new THREE.Mesh(tinyLeafGeo, materials.sproutLeaf)
  leftCotyledon.position.set(0, 0.24, 0)
  leftCotyledon.rotation.y = 1.2
  const rightCotyledon = new THREE.Mesh(tinyLeafGeo, materials.sproutLeaf)
  rightCotyledon.position.set(0, 0.24, 0)
  rightCotyledon.rotation.y = -1.9
  sproutGroup.add(leftCotyledon, rightCotyledon)

  const orbGeo = new THREE.SphereGeometry(0.055, 14, 10)
  const orbMat = new THREE.MeshPhysicalMaterial({
    color: milestone.stage === 'sprouting' ? milestone.petalColor : '#C7E8CE',
    roughness: 0.14,
    metalness: 0.05,
    clearcoat: 1.0,
    emissive:
      milestone.stage === 'sprouting' ? milestone.petalColor : '#4C8B5C',
    emissiveIntensity: milestone.stage === 'sprouting' ? 0.32 : 0.12,
  })
  const orb = new THREE.Mesh(orbGeo, orbMat)
  orb.position.set(0, 0.29, 0)
  sproutGroup.add(orb)
  root.add(sproutGroup)
  disposables.push(sproutStemGeo, tinyLeafGeo, orbGeo, orbMat)

  const stemPivot = new THREE.Group()
  stemPivot.position.y = 0.07
  const stemHeight = 0.85 * scale
  const leanX = ((milestone.order % 3) - 1) * 0.08
  const leanZ = (((milestone.order + 1) % 3) - 1) * 0.06
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(leanX * 0.6, stemHeight * 0.45, leanZ * 0.6),
    new THREE.Vector3(leanX, stemHeight, leanZ),
  ])
  const stemGeo = new THREE.TubeGeometry(stemCurve, 14, 0.028, 8, false)
  const stemMesh = new THREE.Mesh(stemGeo, materials.stem)
  stemMesh.castShadow = true
  stemPivot.add(stemMesh)
  disposables.push(stemGeo)

  const leafGeo = new THREE.ExtrudeGeometry(createLeafShape(0.32, 0.11), {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 2,
  })
  leafGeo.rotateX(-Math.PI / 2 + 0.45)
  disposables.push(leafGeo)

  const leafPivots: THREE.Group[] = []
  const leafHeights = [0.34, 0.56]
  leafHeights.forEach((t, idx) => {
    const pt = stemCurve.getPoint(t)
    const lPivot = new THREE.Group()
    lPivot.position.copy(pt)
    lPivot.rotation.y =
      idx === 0 ? milestone.order * 1.1 : milestone.order * 1.1 + Math.PI * 0.92
    const leafMesh = new THREE.Mesh(leafGeo, materials.leaf)
    leafMesh.castShadow = true
    lPivot.add(leafMesh)
    stemPivot.add(lPivot)
    leafPivots.push(lPivot)
  })

  const petalMaterial = new THREE.MeshPhysicalMaterial({
    color: milestone.petalColor,
    roughness: 0.34,
    metalness: 0.02,
    sheen: isSoftwareGl ? 0 : 0.75,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color('#FFF8EC'),
    clearcoat: 0.22,
    clearcoatRoughness: 0.35,
    side: THREE.DoubleSide,
  })
  const centerMat = new THREE.MeshStandardMaterial({
    color: milestone.centerColor,
    roughness: 0.68,
    metalness: 0.04,
  })
  disposables.push(petalMaterial, centerMat)

  const { headGroup, petalPivots } = buildPetalsForSpecies(
    milestone.species,
    petalMaterial,
    centerMat,
    disposables,
  )
  const topPt = stemCurve.getPoint(1)
  headGroup.position.copy(topPt)
  headGroup.rotation.x = 0.16
  headGroup.rotation.y = milestone.order * 0.7
  stemPivot.add(headGroup)
  root.add(stemPivot)

  const proxyGeo = new THREE.CylinderGeometry(0.42, 0.42, 1.35 * scale, 10)
  const proxyMat = new THREE.MeshBasicMaterial({ visible: false })
  const hitProxy = new THREE.Mesh(proxyGeo, proxyMat)
  hitProxy.position.y = 0.65 * scale
  hitProxy.layers.set(1)
  hitProxy.userData.milestoneId = milestone.id
  root.add(hitProxy)
  disposables.push(proxyGeo, proxyMat)

  const initialGrowth = milestone.stage === 'bloomed' ? 1 : 0

  return {
    handle: {
      milestoneId: milestone.id,
      syncAppearance: (next) => {
        mound.material =
          next.stage === 'bloomed' ? materials.mossCollar : materials.soil
        orbMat.color.set(
          next.stage === 'sprouting' ? next.petalColor : '#C7E8CE',
        )
        orbMat.emissive.set(
          next.stage === 'sprouting' ? next.petalColor : '#4C8B5C',
        )
        orbMat.emissiveIntensity = next.stage === 'sprouting' ? 0.32 : 0.12
      },
      root,
      hitProxy,
      stemPivot,
      leafPivots,
      headGroup,
      petalPivots,
      sproutGroup,
      selectionRing,
      petalMaterial,
      ringMaterial,
      worldTopPos: new THREE.Vector3(x, groundY + stemHeight + 0.25, z),
      phaseOffset: milestone.order * 0.85,
      baseScale: scale,
      growthProgress: initialGrowth,
      targetGrowth: initialGrowth,
      growthVelocity: 0,
      bloomBurstTimer: 0,
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose())
    },
  }
}
