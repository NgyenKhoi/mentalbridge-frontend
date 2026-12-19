import * as THREE from 'three'
import type { MilestoneAchievement } from '../types/achievements'
import { getHillHeight } from '../utils/achievementsLogic'
import type { SharedGardenMaterials } from './gardenMaterials'

export interface EcosystemCreatureUpdate {
  /** 'always' = sanctuary base companion/fish; otherwise matches a milestone ID */
  milestoneId: string
  group: THREE.Group
  unlockScale: number
  targetUnlock: number
  update: (elapsed: number, delta: number, scale: number) => void
}

export interface EcosystemHandles {
  root: THREE.Group
  creatures: EcosystemCreatureUpdate[]
  syncMilestones: (milestones: MilestoneAchievement[]) => void
  update: (elapsed: number, delta: number) => void
  dispose: () => void
}

function createKoiFishGroup(
  bodyColor: string,
  spotColor: string,
  disposables: Array<{ dispose: () => void }>,
  accentDarkColor?: string,
): { group: THREE.Group; tailPivot: THREE.Group } {
  const group = new THREE.Group()

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: bodyColor,
    roughness: 0.22,
    metalness: 0.04,
    clearcoat: 0.85,
    clearcoatRoughness: 0.15,
  })
  const spotMat = new THREE.MeshPhysicalMaterial({
    color: spotColor,
    roughness: 0.25,
    metalness: 0.04,
    clearcoat: 0.8,
  })
  const finMat = new THREE.MeshPhysicalMaterial({
    color: '#FFF6EB',
    roughness: 0.3,
    transparent: true,
    opacity: 0.84,
    side: THREE.DoubleSide,
  })
  const eyeMat = new THREE.MeshStandardMaterial({
    color: '#111827',
    roughness: 0.15,
  })
  disposables.push(bodyMat, spotMat, finMat, eyeMat)

  const bodyPts = [
    new THREE.Vector2(0.001, -0.24),
    new THREE.Vector2(0.032, -0.14),
    new THREE.Vector2(0.068, -0.02),
    new THREE.Vector2(0.078, 0.08),
    new THREE.Vector2(0.056, 0.19),
    new THREE.Vector2(0.018, 0.24),
    new THREE.Vector2(0, 0.25),
  ]
  const bodyGeo = new THREE.LatheGeometry(bodyPts, 14)
  bodyGeo.rotateX(Math.PI / 2)
  bodyGeo.scale(0.84, 0.95, 1.0)
  const body = new THREE.Mesh(bodyGeo, bodyMat)
  group.add(body)
  disposables.push(bodyGeo)

  const spotGeo = new THREE.SphereGeometry(0.058, 12, 10)
  spotGeo.scale(0.75, 0.45, 1.4)
  const spot1 = new THREE.Mesh(spotGeo, spotMat)
  spot1.position.set(0, 0.048, 0.08)
  const spot2 = new THREE.Mesh(spotGeo, spotMat)
  spot2.scale.set(0.65, 0.4, 0.9)
  spot2.position.set(0, 0.04, -0.08)
  group.add(spot1, spot2)
  disposables.push(spotGeo)

  if (accentDarkColor) {
    const darkMat = new THREE.MeshPhysicalMaterial({
      color: accentDarkColor,
      roughness: 0.28,
    })
    const darkSpot = new THREE.Mesh(spotGeo, darkMat)
    darkSpot.scale.set(0.55, 0.42, 0.72)
    darkSpot.position.set(0.012, 0.052, -0.01)
    group.add(darkSpot)
    disposables.push(darkMat)
  }

  const finShape = new THREE.Shape()
  finShape.moveTo(0, 0)
  finShape.quadraticCurveTo(0.095, -0.03, 0.115, -0.12)
  finShape.quadraticCurveTo(0.03, -0.08, 0, -0.04)
  const finGeo = new THREE.ShapeGeometry(finShape, 6)
  finGeo.rotateX(Math.PI / 2)
  const leftFin = new THREE.Mesh(finGeo, finMat)
  leftFin.position.set(0.048, -0.01, 0.09)
  leftFin.rotation.y = -0.35
  const rightFin = new THREE.Mesh(finGeo, finMat)
  rightFin.position.set(-0.048, -0.01, 0.09)
  rightFin.scale.x = -1
  rightFin.rotation.y = 0.35
  group.add(leftFin, rightFin)
  disposables.push(finGeo)

  const dorsalGeo = new THREE.PlaneGeometry(0.15, 0.06)
  dorsalGeo.rotateY(Math.PI / 2)
  const dorsal = new THREE.Mesh(dorsalGeo, finMat)
  dorsal.position.set(0, 0.075, -0.01)
  group.add(dorsal)
  disposables.push(dorsalGeo)

  const eyeGeo = new THREE.SphereGeometry(0.012, 8, 8)
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat)
  eyeL.position.set(0.04, 0.025, 0.18)
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat)
  eyeR.position.set(-0.04, 0.025, 0.18)
  group.add(eyeL, eyeR)
  disposables.push(eyeGeo)

  const tailPivot = new THREE.Group()
  tailPivot.position.set(0, 0, -0.22)
  const tailShape = new THREE.Shape()
  tailShape.moveTo(0, 0)
  tailShape.lineTo(0.088, 0.14)
  tailShape.quadraticCurveTo(0.03, 0.05, 0, 0.095)
  tailShape.quadraticCurveTo(-0.03, 0.05, -0.088, 0.14)
  tailShape.closePath()
  const tailGeo = new THREE.ShapeGeometry(tailShape, 6)
  tailGeo.rotateX(-Math.PI / 2)
  tailGeo.rotateZ(Math.PI / 2)
  const tailMesh = new THREE.Mesh(tailGeo, finMat)
  tailPivot.add(tailMesh)
  group.add(tailPivot)
  disposables.push(tailGeo)

  const rippleGeo = new THREE.RingGeometry(0.18, 0.24, 20)
  rippleGeo.rotateX(-Math.PI / 2)
  const rippleMat = new THREE.MeshBasicMaterial({
    color: '#ECFEFF',
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  })
  const rippleMesh = new THREE.Mesh(rippleGeo, rippleMat)
  rippleMesh.position.set(0, 0.055, -0.02)
  group.add(rippleMesh)
  disposables.push(rippleGeo, rippleMat)

  return { group, tailPivot }
}

function createDogGroup(disposables: Array<{ dispose: () => void }>): {
  group: THREE.Group
  tailPivot: THREE.Group
  chestGroup: THREE.Group
} {
  const group = new THREE.Group()
  const furMat = new THREE.MeshStandardMaterial({
    color: '#DDA14B',
    roughness: 0.72,
  })
  const creamMat = new THREE.MeshStandardMaterial({
    color: '#FFF4DC',
    roughness: 0.75,
  })
  const collarMat = new THREE.MeshStandardMaterial({
    color: '#DC2626',
    roughness: 0.45,
  })
  const darkMat = new THREE.MeshStandardMaterial({
    color: '#1F2937',
    roughness: 0.22,
  })
  disposables.push(furMat, creamMat, collarMat, darkMat)

  const chestGroup = new THREE.Group()

  // Seated torso + cream chest bib
  const torsoGeo = new THREE.CapsuleGeometry(0.13, 0.2, 6, 12)
  const torso = new THREE.Mesh(torsoGeo, furMat)
  torso.position.set(0, 0.21, 0)
  torso.rotation.x = 0.28
  torso.castShadow = true

  const bibGeo = new THREE.SphereGeometry(0.115, 10, 10)
  bibGeo.scale(0.85, 1.15, 0.7)
  const bib = new THREE.Mesh(bibGeo, creamMat)
  bib.position.set(0, 0.24, 0.09)

  // Haunches
  const haunchGeo = new THREE.SphereGeometry(0.11, 10, 10)
  haunchGeo.scale(0.85, 0.9, 1.15)
  const hL = new THREE.Mesh(haunchGeo, furMat)
  hL.position.set(0.085, 0.12, -0.06)
  const hR = new THREE.Mesh(haunchGeo, furMat)
  hR.position.set(-0.085, 0.12, -0.06)

  // Front legs + cream paws
  const legGeo = new THREE.CylinderGeometry(0.036, 0.032, 0.22, 8)
  const pawGeo = new THREE.SphereGeometry(0.04, 8, 8)
  pawGeo.scale(0.95, 0.65, 1.25)
  ;[-0.072, 0.072].forEach((lx) => {
    const leg = new THREE.Mesh(legGeo, furMat)
    leg.position.set(lx, 0.12, 0.12)
    leg.castShadow = true
    const paw = new THREE.Mesh(pawGeo, creamMat)
    paw.position.set(lx, 0.025, 0.145)
    chestGroup.add(leg, paw)
  })

  // Collar + golden tag
  const collarGeo = new THREE.TorusGeometry(0.098, 0.02, 8, 16)
  collarGeo.rotateX(Math.PI / 2 - 0.15)
  const collar = new THREE.Mesh(collarGeo, collarMat)
  collar.position.set(0, 0.34, 0.06)

  // Head + muzzle + floppy ears
  const headGeo = new THREE.SphereGeometry(0.115, 14, 12)
  const head = new THREE.Mesh(headGeo, furMat)
  head.position.set(0, 0.43, 0.09)
  head.castShadow = true

  const snoutGeo = new THREE.SphereGeometry(0.062, 10, 8)
  snoutGeo.scale(0.95, 0.78, 1.15)
  const snout = new THREE.Mesh(snoutGeo, creamMat)
  snout.position.set(0, 0.4, 0.185)

  const noseGeo = new THREE.SphereGeometry(0.022, 8, 8)
  const nose = new THREE.Mesh(noseGeo, darkMat)
  nose.position.set(0, 0.425, 0.245)

  const eyeGeo = new THREE.SphereGeometry(0.015, 8, 8)
  const eL = new THREE.Mesh(eyeGeo, darkMat)
  eL.position.set(0.056, 0.46, 0.18)
  const eR = new THREE.Mesh(eyeGeo, darkMat)
  eR.position.set(-0.056, 0.46, 0.18)

  const earGeo = new THREE.ConeGeometry(0.044, 0.11, 8)
  const earL = new THREE.Mesh(earGeo, furMat)
  earL.position.set(0.088, 0.52, 0.075)
  earL.rotation.z = -0.34
  earL.rotation.x = 0.2
  const earR = new THREE.Mesh(earGeo, furMat)
  earR.position.set(-0.088, 0.52, 0.075)
  earR.rotation.z = 0.34
  earR.rotation.x = 0.2

  chestGroup.add(torso, bib, collar, head, snout, nose, eL, eR, earL, earR)

  // Curled fluffy tail
  const tailPivot = new THREE.Group()
  tailPivot.position.set(0, 0.13, -0.15)
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.08, -0.11),
    new THREE.Vector3(0, 0.18, -0.06),
  ])
  const tailGeo = new THREE.TubeGeometry(tailCurve, 10, 0.03, 7, false)
  const tailMesh = new THREE.Mesh(tailGeo, creamMat)
  tailPivot.add(tailMesh)

  group.add(hL, hR, chestGroup, tailPivot)
  disposables.push(
    torsoGeo,
    bibGeo,
    haunchGeo,
    legGeo,
    pawGeo,
    collarGeo,
    headGeo,
    snoutGeo,
    noseGeo,
    eyeGeo,
    earGeo,
    tailGeo,
  )

  return { group, tailPivot, chestGroup }
}

function createCatGroup(disposables: Array<{ dispose: () => void }>): {
  group: THREE.Group
  earL: THREE.Mesh
  tailPivot: THREE.Group
} {
  const group = new THREE.Group()
  const whiteMat = new THREE.MeshStandardMaterial({
    color: '#FFFDF8',
    roughness: 0.72,
  })
  const gingerMat = new THREE.MeshStandardMaterial({
    color: '#EA7937',
    roughness: 0.72,
  })
  const pinkMat = new THREE.MeshStandardMaterial({
    color: '#F472B6',
    roughness: 0.5,
  })
  const eyeMat = new THREE.MeshStandardMaterial({
    color: '#1F2937',
    roughness: 0.2,
  })
  disposables.push(whiteMat, gingerMat, pinkMat, eyeMat)

  // Seated sleek cat torso
  const bodyGeo = new THREE.SphereGeometry(0.11, 14, 12)
  bodyGeo.scale(0.86, 1.25, 1.05)
  const body = new THREE.Mesh(bodyGeo, whiteMat)
  body.position.set(0, 0.13, 0)
  body.castShadow = true

  const backPatchGeo = new THREE.SphereGeometry(0.08, 10, 8)
  const backPatch = new THREE.Mesh(backPatchGeo, gingerMat)
  backPatch.position.set(0.02, 0.15, -0.045)

  const headGeo = new THREE.SphereGeometry(0.088, 14, 12)
  const head = new THREE.Mesh(headGeo, whiteMat)
  head.position.set(0, 0.28, 0.055)
  head.castShadow = true

  const headPatch = new THREE.Mesh(backPatchGeo, gingerMat)
  headPatch.scale.set(0.55, 0.55, 0.55)
  headPatch.position.set(-0.04, 0.31, 0.045)

  const earGeo = new THREE.ConeGeometry(0.036, 0.075, 4)
  const earL = new THREE.Mesh(earGeo, gingerMat)
  earL.position.set(0.052, 0.365, 0.05)
  earL.rotation.z = -0.22
  const earR = new THREE.Mesh(earGeo, whiteMat)
  earR.position.set(-0.052, 0.365, 0.05)
  earR.rotation.z = 0.22

  const noseGeo = new THREE.SphereGeometry(0.013, 6, 6)
  const nose = new THREE.Mesh(noseGeo, pinkMat)
  nose.position.set(0, 0.27, 0.14)

  const eyeGeo = new THREE.SphereGeometry(0.012, 8, 8)
  const eL = new THREE.Mesh(eyeGeo, eyeMat)
  eL.position.set(0.042, 0.295, 0.125)
  const eR = new THREE.Mesh(eyeGeo, eyeMat)
  eR.position.set(-0.042, 0.295, 0.125)

  // Curved resting tail wrapped neatly along its side
  const tailPivot = new THREE.Group()
  tailPivot.position.set(0, 0.04, -0.09)
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.11, 0.01, -0.04),
    new THREE.Vector3(0.16, 0.04, 0.06),
  ])
  const tailGeo = new THREE.TubeGeometry(tailCurve, 10, 0.022, 7, false)
  const tail = new THREE.Mesh(tailGeo, gingerMat)
  tailPivot.add(tail)

  group.add(
    body,
    backPatch,
    head,
    headPatch,
    earL,
    earR,
    nose,
    eL,
    eR,
    tailPivot,
  )
  disposables.push(
    bodyGeo,
    backPatchGeo,
    headGeo,
    earGeo,
    noseGeo,
    eyeGeo,
    tailGeo,
  )

  return { group, earL, tailPivot }
}

function createDeerGroup(disposables: Array<{ dispose: () => void }>): {
  group: THREE.Group
  headPivot: THREE.Group
} {
  const group = new THREE.Group()
  const coatMat = new THREE.MeshStandardMaterial({
    color: '#C57D4D',
    roughness: 0.72,
  })
  const creamMat = new THREE.MeshStandardMaterial({
    color: '#FEF3C7',
    roughness: 0.72,
  })
  const legMat = new THREE.MeshStandardMaterial({
    color: '#9C5E38',
    roughness: 0.75,
  })
  const antlerMat = new THREE.MeshStandardMaterial({
    color: '#713F12',
    roughness: 0.65,
  })
  const darkMat = new THREE.MeshStandardMaterial({
    color: '#1F2937',
    roughness: 0.2,
  })
  disposables.push(coatMat, creamMat, legMat, antlerMat, darkMat)

  // Slender standing legs
  const legGeo = new THREE.CylinderGeometry(0.026, 0.02, 0.38, 8)
  const legPositions: Array<[number, number]> = [
    [0.075, 0.15],
    [-0.075, 0.15],
    [0.075, -0.15],
    [-0.075, -0.15],
  ]
  for (const [lx, lz] of legPositions) {
    const leg = new THREE.Mesh(legGeo, legMat)
    leg.position.set(lx, 0.19, lz)
    leg.castShadow = true
    group.add(leg)
  }

  // Torso + dappled spots + white tail
  const bodyGeo = new THREE.CapsuleGeometry(0.135, 0.26, 6, 12)
  bodyGeo.rotateX(Math.PI / 2)
  const body = new THREE.Mesh(bodyGeo, coatMat)
  body.position.set(0, 0.42, 0)
  body.castShadow = true
  group.add(body)

  const spotGeo = new THREE.SphereGeometry(0.024, 6, 6)
  spotGeo.scale(0.5, 0.85, 0.9)
  const spotCoords: Array<[number, number, number]> = [
    [0.125, 0.46, 0.05],
    [0.128, 0.44, -0.06],
    [0.115, 0.49, -0.01],
    [-0.125, 0.46, 0.05],
    [-0.128, 0.44, -0.06],
    [-0.115, 0.49, -0.01],
  ]
  for (const [sx, sy, sz] of spotCoords) {
    const sp = new THREE.Mesh(spotGeo, creamMat)
    sp.position.set(sx, sy, sz)
    group.add(sp)
  }

  const tailGeo = new THREE.ConeGeometry(0.045, 0.11, 6)
  tailGeo.rotateX(-0.9)
  const tail = new THREE.Mesh(tailGeo, creamMat)
  tail.position.set(0, 0.47, -0.26)
  group.add(tail)

  // Upright graceful neck + head + ears + antlers
  const headPivot = new THREE.Group()
  headPivot.position.set(0, 0.47, 0.18)

  const neckGeo = new THREE.CylinderGeometry(0.055, 0.085, 0.26, 10)
  const neck = new THREE.Mesh(neckGeo, coatMat)
  neck.position.set(0, 0.11, 0.03)
  neck.rotation.x = 0.22
  neck.castShadow = true

  const headGeo = new THREE.SphereGeometry(0.08, 12, 10)
  headGeo.scale(0.85, 0.85, 1.35)
  const head = new THREE.Mesh(headGeo, coatMat)
  head.position.set(0, 0.25, 0.1)
  head.castShadow = true

  const noseGeo = new THREE.SphereGeometry(0.018, 6, 6)
  const nose = new THREE.Mesh(noseGeo, darkMat)
  nose.position.set(0, 0.24, 0.21)

  const eyeGeo = new THREE.SphereGeometry(0.013, 6, 6)
  const eL = new THREE.Mesh(eyeGeo, darkMat)
  eL.position.set(0.052, 0.27, 0.14)
  const eR = new THREE.Mesh(eyeGeo, darkMat)
  eR.position.set(-0.052, 0.27, 0.14)

  const earGeo = new THREE.ConeGeometry(0.032, 0.1, 6)
  const earL = new THREE.Mesh(earGeo, coatMat)
  earL.position.set(0.075, 0.31, 0.05)
  earL.rotation.z = -0.6
  const earR = new THREE.Mesh(earGeo, coatMat)
  earR.position.set(-0.075, 0.31, 0.05)
  earR.rotation.z = 0.6

  const antlerGeo = new THREE.CylinderGeometry(0.009, 0.014, 0.14, 6)
  const antL = new THREE.Mesh(antlerGeo, antlerMat)
  antL.position.set(0.035, 0.36, 0.06)
  antL.rotation.z = -0.25
  const antR = new THREE.Mesh(antlerGeo, antlerMat)
  antR.position.set(-0.035, 0.36, 0.06)
  antR.rotation.z = 0.25

  headPivot.add(neck, head, nose, eL, eR, earL, earR, antL, antR)
  group.add(headPivot)

  disposables.push(
    legGeo,
    bodyGeo,
    spotGeo,
    tailGeo,
    neckGeo,
    headGeo,
    noseGeo,
    eyeGeo,
    earGeo,
    antlerGeo,
  )
  return { group, headPivot }
}

function createSwanGroup(disposables: Array<{ dispose: () => void }>): {
  group: THREE.Group
  neckPivot: THREE.Group
} {
  const group = new THREE.Group()
  const whiteMat = new THREE.MeshStandardMaterial({
    color: '#FFFDF8',
    roughness: 0.42,
  })
  const wingMat = new THREE.MeshStandardMaterial({
    color: '#F1F5F9',
    roughness: 0.48,
  })
  const beakMat = new THREE.MeshStandardMaterial({
    color: '#F59E0B',
    roughness: 0.35,
  })
  const eyeMat = new THREE.MeshStandardMaterial({
    color: '#111827',
    roughness: 0.2,
  })
  disposables.push(whiteMat, wingMat, beakMat, eyeMat)

  const bodyGeo = new THREE.SphereGeometry(0.18, 16, 12)
  bodyGeo.scale(0.88, 0.68, 1.45)
  const body = new THREE.Mesh(bodyGeo, whiteMat)
  body.position.y = 0.06
  body.castShadow = true
  group.add(body)

  const wingGeo = new THREE.SphereGeometry(0.14, 12, 10)
  wingGeo.scale(0.45, 0.65, 1.35)
  const wL = new THREE.Mesh(wingGeo, wingMat)
  wL.position.set(0.12, 0.11, -0.02)
  wL.rotation.z = -0.22
  const wR = new THREE.Mesh(wingGeo, wingMat)
  wR.position.set(-0.12, 0.11, -0.02)
  wR.rotation.z = 0.22
  group.add(wL, wR)

  const tailGeo = new THREE.ConeGeometry(0.075, 0.18, 8)
  tailGeo.rotateX(-1.1)
  const tail = new THREE.Mesh(tailGeo, whiteMat)
  tail.position.set(0, 0.13, -0.26)
  group.add(tail)

  const neckPivot = new THREE.Group()
  neckPivot.position.set(0, 0.1, 0.18)
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.18, 0.08),
    new THREE.Vector3(0, 0.36, 0.01),
    new THREE.Vector3(0, 0.43, 0.09),
  ])
  const neckGeo = new THREE.TubeGeometry(neckCurve, 12, 0.036, 8, false)
  const neck = new THREE.Mesh(neckGeo, whiteMat)
  neck.castShadow = true

  const headGeo = new THREE.SphereGeometry(0.058, 12, 10)
  const head = new THREE.Mesh(headGeo, whiteMat)
  head.position.set(0, 0.43, 0.11)

  const beakGeo = new THREE.ConeGeometry(0.024, 0.075, 8)
  beakGeo.rotateX(Math.PI / 2 + 0.18)
  const beak = new THREE.Mesh(beakGeo, beakMat)
  beak.position.set(0, 0.42, 0.18)

  const eyeGeo = new THREE.SphereGeometry(0.01, 6, 6)
  const eL = new THREE.Mesh(eyeGeo, eyeMat)
  eL.position.set(0.042, 0.445, 0.135)
  const eR = new THREE.Mesh(eyeGeo, eyeMat)
  eR.position.set(-0.042, 0.445, 0.135)

  neckPivot.add(neck, head, beak, eL, eR)
  group.add(neckPivot)
  disposables.push(bodyGeo, wingGeo, tailGeo, neckGeo, headGeo, beakGeo, eyeGeo)

  return { group, neckPivot }
}

function createBunnyGroup(disposables: Array<{ dispose: () => void }>): {
  group: THREE.Group
  earL: THREE.Group
  earR: THREE.Group
  headGroup: THREE.Group
} {
  const group = new THREE.Group()
  const furMat = new THREE.MeshStandardMaterial({
    color: '#FAF6EE',
    roughness: 0.78,
  })
  const pinkMat = new THREE.MeshStandardMaterial({
    color: '#F9A8D4',
    roughness: 0.58,
  })
  const eyeMat = new THREE.MeshStandardMaterial({
    color: '#1F2937',
    roughness: 0.2,
  })
  disposables.push(furMat, pinkMat, eyeMat)

  const bodyGeo = new THREE.SphereGeometry(0.14, 14, 12)
  bodyGeo.scale(0.92, 0.96, 1.24)
  const body = new THREE.Mesh(bodyGeo, furMat)
  body.position.set(0, 0.13, 0)
  body.castShadow = true
  group.add(body)

  const tailGeo = new THREE.SphereGeometry(0.052, 10, 8)
  const tail = new THREE.Mesh(tailGeo, furMat)
  tail.position.set(0, 0.1, -0.17)
  group.add(tail)

  const pawGeo = new THREE.SphereGeometry(0.036, 8, 8)
  pawGeo.scale(0.85, 0.65, 1.3)
  const pL = new THREE.Mesh(pawGeo, furMat)
  pL.position.set(0.06, 0.03, 0.13)
  const pR = new THREE.Mesh(pawGeo, furMat)
  pR.position.set(-0.06, 0.03, 0.13)
  group.add(pL, pR)

  const headGroup = new THREE.Group()
  headGroup.position.set(0, 0.24, 0.11)
  const headGeo = new THREE.SphereGeometry(0.095, 14, 12)
  const head = new THREE.Mesh(headGeo, furMat)
  head.castShadow = true
  headGroup.add(head)

  const noseGeo = new THREE.SphereGeometry(0.016, 8, 8)
  const nose = new THREE.Mesh(noseGeo, pinkMat)
  nose.position.set(0, -0.01, 0.092)
  headGroup.add(nose)

  const eyeGeo = new THREE.SphereGeometry(0.014, 8, 8)
  const eL = new THREE.Mesh(eyeGeo, eyeMat)
  eL.position.set(0.055, 0.02, 0.072)
  const eR = new THREE.Mesh(eyeGeo, eyeMat)
  eR.position.set(-0.055, 0.02, 0.072)
  headGroup.add(eL, eR)

  const earGeo = new THREE.CapsuleGeometry(0.024, 0.12, 4, 8)
  const innerEarGeo = new THREE.CapsuleGeometry(0.013, 0.085, 4, 6)

  const earL = new THREE.Group()
  earL.position.set(0.042, 0.075, -0.01)
  earL.rotation.set(-0.18, 0, -0.18)
  const earLOuter = new THREE.Mesh(earGeo, furMat)
  earLOuter.position.y = 0.07
  const earLInner = new THREE.Mesh(innerEarGeo, pinkMat)
  earLInner.position.set(0, 0.07, 0.014)
  earL.add(earLOuter, earLInner)

  const earR = new THREE.Group()
  earR.position.set(-0.042, 0.075, -0.01)
  earR.rotation.set(-0.14, 0, 0.2)
  const earROuter = new THREE.Mesh(earGeo, furMat)
  earROuter.position.y = 0.07
  const earRInner = new THREE.Mesh(innerEarGeo, pinkMat)
  earRInner.position.set(0, 0.07, 0.014)
  earR.add(earROuter, earRInner)

  headGroup.add(earL, earR)
  group.add(headGroup)
  disposables.push(
    bodyGeo,
    tailGeo,
    pawGeo,
    headGeo,
    noseGeo,
    eyeGeo,
    earGeo,
    innerEarGeo,
  )

  return { group, earL, earR, headGroup }
}

function createSongbirdGroup(disposables: Array<{ dispose: () => void }>): {
  group: THREE.Group
  wingL: THREE.Mesh
  wingR: THREE.Mesh
  headGroup: THREE.Group
} {
  const group = new THREE.Group()
  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#38BDF8',
    roughness: 0.45,
  })
  const breastMat = new THREE.MeshStandardMaterial({
    color: '#FEF3C7',
    roughness: 0.55,
  })
  const beakMat = new THREE.MeshStandardMaterial({
    color: '#F59E0B',
    roughness: 0.4,
  })
  const eyeMat = new THREE.MeshStandardMaterial({
    color: '#111827',
    roughness: 0.2,
  })
  disposables.push(bodyMat, breastMat, beakMat, eyeMat)

  const bodyGeo = new THREE.SphereGeometry(0.08, 12, 10)
  bodyGeo.scale(0.88, 0.9, 1.25)
  const body = new THREE.Mesh(bodyGeo, bodyMat)
  body.position.y = 0.08
  body.castShadow = true

  const breastGeo = new THREE.SphereGeometry(0.068, 10, 8)
  const breast = new THREE.Mesh(breastGeo, breastMat)
  breast.position.set(0, 0.065, 0.032)

  const wingGeo = new THREE.SphereGeometry(0.062, 10, 8)
  wingGeo.scale(0.35, 0.6, 1.2)
  const wingL = new THREE.Mesh(wingGeo, bodyMat)
  wingL.position.set(0.068, 0.09, -0.01)
  const wingR = new THREE.Mesh(wingGeo, bodyMat)
  wingR.position.set(-0.068, 0.09, -0.01)

  const tailGeo = new THREE.BoxGeometry(0.04, 0.012, 0.12)
  const tail = new THREE.Mesh(tailGeo, bodyMat)
  tail.position.set(0, 0.09, -0.11)
  tail.rotation.x = 0.35

  const headGroup = new THREE.Group()
  headGroup.position.set(0, 0.155, 0.058)
  const headGeo = new THREE.SphereGeometry(0.052, 10, 10)
  const head = new THREE.Mesh(headGeo, bodyMat)
  const beakGeo = new THREE.ConeGeometry(0.016, 0.048, 6)
  beakGeo.rotateX(Math.PI / 2)
  const beak = new THREE.Mesh(beakGeo, beakMat)
  beak.position.set(0, -0.005, 0.056)
  const eyeGeo = new THREE.SphereGeometry(0.009, 6, 6)
  const eL = new THREE.Mesh(eyeGeo, eyeMat)
  eL.position.set(0.038, 0.015, 0.03)
  const eR = new THREE.Mesh(eyeGeo, eyeMat)
  eR.position.set(-0.038, 0.015, 0.03)
  headGroup.add(head, beak, eL, eR)

  group.add(body, breast, wingL, wingR, tail, headGroup)
  disposables.push(
    bodyGeo,
    breastGeo,
    wingGeo,
    tailGeo,
    headGeo,
    beakGeo,
    eyeGeo,
  )

  return { group, wingL, wingR, headGroup }
}

function createButterflyGroup(
  wingHex: string,
  accentHex: string,
  disposables: Array<{ dispose: () => void }>,
): { group: THREE.Group; wingLPivot: THREE.Group; wingRPivot: THREE.Group } {
  const group = new THREE.Group()
  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#292524',
    roughness: 0.6,
  })
  const wingMat = new THREE.MeshPhysicalMaterial({
    color: wingHex,
    emissive: accentHex,
    emissiveIntensity: 0.18,
    roughness: 0.35,
    side: THREE.DoubleSide,
  })
  disposables.push(bodyMat, wingMat)

  const bodyGeo = new THREE.CapsuleGeometry(0.012, 0.08, 4, 6)
  bodyGeo.rotateX(Math.PI / 2)
  const body = new THREE.Mesh(bodyGeo, bodyMat)
  group.add(body)

  const wingShape = new THREE.Shape()
  wingShape.moveTo(0, 0)
  wingShape.bezierCurveTo(0.11, 0.11, 0.15, 0.04, 0.09, -0.02)
  wingShape.bezierCurveTo(0.12, -0.08, 0.05, -0.11, 0, -0.04)
  wingShape.closePath()

  const wingGeo = new THREE.ShapeGeometry(wingShape, 8)
  wingGeo.rotateX(-Math.PI / 2)

  const wingLPivot = new THREE.Group()
  const wingL = new THREE.Mesh(wingGeo, wingMat)
  wingLPivot.add(wingL)

  const wingRPivot = new THREE.Group()
  const wingR = new THREE.Mesh(wingGeo, wingMat)
  wingR.scale.x = -1
  wingRPivot.add(wingR)

  group.add(wingLPivot, wingRPivot)
  disposables.push(bodyGeo, wingGeo)

  return { group, wingLPivot, wingRPivot }
}

function createDragonflyGroup(disposables: Array<{ dispose: () => void }>): {
  group: THREE.Group
  wings: THREE.Mesh[]
} {
  const group = new THREE.Group()
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: '#06B6D4',
    roughness: 0.2,
    metalness: 0.65,
    clearcoat: 0.8,
  })
  const wingMat = new THREE.MeshPhysicalMaterial({
    color: '#E0F2FE',
    roughness: 0.15,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
  })
  disposables.push(bodyMat, wingMat)

  const tailGeo = new THREE.CylinderGeometry(0.008, 0.004, 0.18, 6)
  tailGeo.rotateX(Math.PI / 2)
  const tail = new THREE.Mesh(tailGeo, bodyMat)
  tail.position.z = -0.06

  const thoraxGeo = new THREE.SphereGeometry(0.018, 8, 8)
  const thorax = new THREE.Mesh(thoraxGeo, bodyMat)
  thorax.position.z = 0.03

  const wingGeo = new THREE.PlaneGeometry(0.14, 0.026)
  wingGeo.rotateX(-Math.PI / 2)
  const wings: THREE.Mesh[] = []
  const offsets: Array<[number, number, number]> = [
    [0.075, 0.01, 0.035],
    [-0.075, 0.01, 0.035],
    [0.068, 0.01, 0.005],
    [-0.068, 0.01, 0.005],
  ]
  offsets.forEach(([wx, wy, wz], idx) => {
    const w = new THREE.Mesh(wingGeo, wingMat)
    w.position.set(wx, wy, wz)
    w.rotation.y = (idx % 2 === 0 ? 1 : -1) * (idx < 2 ? -0.18 : 0.15)
    group.add(w)
    wings.push(w)
  })

  group.add(tail, thorax)
  disposables.push(tailGeo, thoraxGeo, wingGeo)
  return { group, wings }
}

function createBlossomShrubTree(
  blossomColor: string,
  materials: SharedGardenMaterials,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const tree = new THREE.Group()
  const trunkGeo = new THREE.CylinderGeometry(0.06, 0.1, 0.72, 8)
  const crownGeo = new THREE.IcosahedronGeometry(0.42, 1)
  const leafMat = new THREE.MeshStandardMaterial({
    color: '#4E945F',
    roughness: 0.78,
  })
  const blossomMat = new THREE.MeshStandardMaterial({
    color: blossomColor,
    roughness: 0.55,
  })
  disposables.push(trunkGeo, crownGeo, leafMat, blossomMat)

  const trunk = new THREE.Mesh(trunkGeo, materials.wood)
  trunk.position.y = 0.35
  trunk.castShadow = true
  tree.add(trunk)

  const puffs: Array<[number, number, number, number, boolean]> = [
    [0, 0.85, 0, 1.0, false],
    [0.24, 0.72, 0.14, 0.68, true],
    [-0.22, 0.92, -0.1, 0.64, true],
    [0.06, 1.06, 0.16, 0.52, true],
  ]
  for (const [px, py, pz, ps, isBlossom] of puffs) {
    const m = new THREE.Mesh(crownGeo, isBlossom ? blossomMat : leafMat)
    m.position.set(px, py, pz)
    m.scale.setScalar(ps)
    m.castShadow = true
    tree.add(m)
  }
  return tree
}

export function createGardenEcosystem(
  initialMilestones: MilestoneAchievement[],
  materials: SharedGardenMaterials,
): EcosystemHandles {
  const root = new THREE.Group()
  const disposables: Array<{ dispose: () => void }> = []
  const creatures: EcosystemCreatureUpdate[] = []

  // === ALWAYS-PRESENT CALM SANCTUARY PETS & BIG LAKE FISH ===

  // A. Friendly Golden Garden Dog sitting calmly beside the Wooden Cottage Porch
  const dog = createDogGroup(disposables)
  const dogX = -2.42
  const dogZ = -0.68
  const dogY = getHillHeight(dogX, dogZ)
  dog.group.position.set(dogX, dogY - 0.02, dogZ)
  dog.group.rotation.y = 0.45
  dog.group.scale.setScalar(1.26)
  root.add(dog.group)
  creatures.push({
    milestoneId: 'always',
    group: dog.group,
    unlockScale: 1,
    targetUnlock: 1,
    update: (t) => {
      // Calm seated posture: slow relaxed tail sway + gentle breathing
      dog.tailPivot.rotation.y = Math.sin(t * 2.1) * 0.2
      dog.chestGroup.position.y = Math.sin(t * 1.4) * 0.008
    },
  })

  // B. Cozy Calico Cat sitting calmly in front-left of the cottage porch
  const cat = createCatGroup(disposables)
  const catX = -4.05
  const catZ = -0.35
  const catY = getHillHeight(catX, catZ)
  cat.group.position.set(catX, catY - 0.01, catZ)
  cat.group.rotation.y = 0.42
  cat.group.scale.setScalar(1.22)
  root.add(cat.group)
  creatures.push({
    milestoneId: 'always',
    group: cat.group,
    unlockScale: 1,
    targetUnlock: 1,
    update: (t) => {
      // Stationary sunlit cat with minimal ear & tail micro-motion
      cat.tailPivot.rotation.y = Math.sin(t * 0.85) * 0.1
      cat.earL.rotation.z = -0.22 + Math.max(0, Math.sin(t * 1.2)) * 0.08
    },
  })

  // C. Always-Present Big Fish #1: Giant Silver-Jade Lake Carp
  const bigSilverFish = createKoiFishGroup(
    '#CBD5E1',
    '#0284C7',
    disposables,
    '#0F172A',
  )
  root.add(bigSilverFish.group)
  creatures.push({
    milestoneId: 'always',
    group: bigSilverFish.group,
    unlockScale: 1,
    targetUnlock: 1,
    update: (t) => {
      const ang = t * 0.19 + 0.18
      const rx = 8.45
      const rz = 6.1
      const x = Math.cos(ang) * rx
      const z = Math.sin(ang) * rz
      const dx = -Math.sin(ang) * rx
      const dz = Math.cos(ang) * rz
      bigSilverFish.group.position.set(x, -0.042 + Math.sin(t * 1.4) * 0.01, z)
      bigSilverFish.group.rotation.y = Math.atan2(dx, dz)
      bigSilverFish.tailPivot.rotation.y = Math.sin(t * 4.5) * 0.32
      bigSilverFish.group.scale.setScalar(2.05)
    },
  })

  // D. Always-Present Big Fish #2: Giant Golden Lake Carp
  const bigGoldCarp = createKoiFishGroup('#F59E0B', '#FEF3C7', disposables)
  root.add(bigGoldCarp.group)
  creatures.push({
    milestoneId: 'always',
    group: bigGoldCarp.group,
    unlockScale: 1,
    targetUnlock: 1,
    update: (t) => {
      const ang = -t * 0.17 + 2.35
      const rx = 8.15
      const rz = 5.88
      const x = Math.cos(ang) * rx
      const z = Math.sin(ang) * rz
      const dx = Math.sin(ang) * rx
      const dz = -Math.cos(ang) * rz
      bigGoldCarp.group.position.set(x, -0.044 + Math.cos(t * 1.3) * 0.01, z)
      bigGoldCarp.group.rotation.y = Math.atan2(dx, dz)
      bigGoldCarp.tailPivot.rotation.y = Math.sin(t * 4.2 + 0.7) * 0.34
      bigGoldCarp.group.scale.setScalar(1.96)
    },
  })

  // === MILESTONE-UNLOCKED KOI, BIG FISH, SWANS, DEER, BUNNY, SONGBIRD & INSECTS ===

  // 1. Koi Fish #1: Yamabuki Golden Koi (ms-tai-nguyen-dau-tien)
  const koiGold = createKoiFishGroup('#FF9900', '#FEF08A', disposables)
  root.add(koiGold.group)
  creatures.push({
    milestoneId: 'koi-gold',
    group: koiGold.group,
    unlockScale: 0,
    targetUnlock: 0,
    update: (t, _dt, scale) => {
      const ang = t * 0.3 + 1.25
      const rx = 7.8
      const rz = 5.7
      const x = Math.cos(ang) * rx
      const z = Math.sin(ang) * rz
      const dx = -Math.sin(ang) * rx
      const dz = Math.cos(ang) * rz
      koiGold.group.position.set(x, -0.042 + Math.sin(t * 1.8) * 0.012, z)
      koiGold.group.rotation.y = Math.atan2(dx, dz)
      koiGold.tailPivot.rotation.y = Math.sin(t * 7.2) * 0.38
      koiGold.group.scale.setScalar(scale * 1.44)
    },
  })

  // 2. Giant Crimson-Obsidian Koi (ms-thuc-hanh-tron-ven-2)
  const koiCrimson = createKoiFishGroup(
    '#FFF7F7',
    '#EF4444',
    disposables,
    '#1E293B',
  )
  root.add(koiCrimson.group)
  creatures.push({
    milestoneId: 'koi-crimson',
    group: koiCrimson.group,
    unlockScale: 0,
    targetUnlock: 0,
    update: (t, _dt, scale) => {
      const ang = -t * 0.24 + 0.55
      const rx = 8.45
      const rz = 6.1
      const x = Math.cos(ang) * rx
      const z = Math.sin(ang) * rz
      const dx = Math.sin(ang) * rx
      const dz = -Math.cos(ang) * rz
      koiCrimson.group.position.set(x, -0.042 + Math.cos(t * 1.6) * 0.012, z)
      koiCrimson.group.rotation.y = Math.atan2(dx, dz)
      koiCrimson.tailPivot.rotation.y = Math.sin(t * 5.8 + 1.1) * 0.36
      koiCrimson.group.scale.setScalar(scale * 1.86)
    },
  })

  // 3 & 4. Kohaku Orange-White Koi Pair (ms-ba-ngay-lang-nghe)
  const koiKohakuA = createKoiFishGroup('#FFFFFF', '#FF6B00', disposables)
  const koiKohakuB = createKoiFishGroup('#FF6B00', '#FFFFFF', disposables)
  root.add(koiKohakuA.group, koiKohakuB.group)
  ;[koiKohakuA, koiKohakuB].forEach((koi, idx) => {
    creatures.push({
      milestoneId: `koi-kohaku-${idx}`,
      group: koi.group,
      unlockScale: 0,
      targetUnlock: 0,
      update: (t, _dt, scale) => {
        const ang = t * 0.27 + 2.35 + idx * 0.42
        const rx = 7.75 + idx * 0.45
        const rz = 5.65 + idx * 0.32
        const x = Math.cos(ang) * rx
        const z = Math.sin(ang) * rz
        const dx = -Math.sin(ang) * rx
        const dz = Math.cos(ang) * rz
        koi.group.position.set(x, -0.04 + Math.sin(t * 2 + idx) * 0.012, z)
        koi.group.rotation.y = Math.atan2(dx, dz)
        koi.tailPivot.rotation.y = Math.sin(t * 7.6 + idx * 1.5) * 0.4
        koi.group.scale.setScalar(scale * (1.42 - idx * 0.14))
      },
    })
  })

  // 5. White Swan Pair + Giant Royal Gold Koi + Giant Emerald Carp (ms-mot-chuong-moi)
  const swanA = createSwanGroup(disposables)
  const swanB = createSwanGroup(disposables)
  const koiRoyal = createKoiFishGroup('#FDE047', '#EA580C', disposables)
  const bigEmeraldCarp = createKoiFishGroup(
    '#34D399',
    '#ECFDF5',
    disposables,
    '#065F46',
  )
  root.add(swanA.group, swanB.group, koiRoyal.group, bigEmeraldCarp.group)
  ;[swanA, swanB].forEach((swan, idx) => {
    creatures.push({
      milestoneId: `swan-${idx}`,
      group: swan.group,
      unlockScale: 0,
      targetUnlock: 0,
      update: (t, _dt, scale) => {
        const ang = t * 0.15 + 0.9 + idx * 0.34
        const rx = 8.95 + idx * 0.42
        const rz = 6.5 + idx * 0.25
        const x = Math.cos(ang) * rx
        const z = Math.sin(ang) * rz
        const dx = -Math.sin(ang) * rx
        const dz = Math.cos(ang) * rz
        swan.group.position.set(x, -0.02 + Math.sin(t * 1.7 + idx) * 0.015, z)
        swan.group.rotation.y = Math.atan2(dx, dz)
        swan.neckPivot.rotation.x = Math.sin(t * 1.4 + idx) * 0.08
        swan.group.scale.setScalar(scale * (1.14 - idx * 0.12))
      },
    })
  })
  creatures.push({
    milestoneId: 'koi-royal',
    group: koiRoyal.group,
    unlockScale: 0,
    targetUnlock: 0,
    update: (t, _dt, scale) => {
      const ang = -t * 0.28 + 4.9
      const rx = 8.1
      const rz = 5.9
      const x = Math.cos(ang) * rx
      const z = Math.sin(ang) * rz
      const dx = Math.sin(ang) * rx
      const dz = -Math.cos(ang) * rz
      koiRoyal.group.position.set(x, -0.042, z)
      koiRoyal.group.rotation.y = Math.atan2(dx, dz)
      koiRoyal.tailPivot.rotation.y = Math.sin(t * 6.5) * 0.36
      koiRoyal.group.scale.setScalar(scale * 1.92)
    },
  })
  creatures.push({
    milestoneId: 'koi-emerald',
    group: bigEmeraldCarp.group,
    unlockScale: 0,
    targetUnlock: 0,
    update: (t, _dt, scale) => {
      const ang = t * 0.21 + 4.2
      const rx = 8.85
      const rz = 6.42
      const x = Math.cos(ang) * rx
      const z = Math.sin(ang) * rz
      const dx = -Math.sin(ang) * rx
      const dz = Math.cos(ang) * rz
      bigEmeraldCarp.group.position.set(x, -0.044, z)
      bigEmeraldCarp.group.rotation.y = Math.atan2(dx, dz)
      bigEmeraldCarp.tailPivot.rotation.y = Math.sin(t * 4.8) * 0.34
      bigEmeraldCarp.group.scale.setScalar(scale * 1.88)
    },
  })

  // 6. Hilltop Meadow Bunny & Calm Standing Spotted Deer (ms-bay-ngay-lan-dau)
  const bunny = createBunnyGroup(disposables)
  const bx = 1.9
  const bz = -1.65
  const by = getHillHeight(bx, bz)
  bunny.group.position.set(bx, by - 0.01, bz)
  bunny.group.rotation.y = -0.55
  root.add(bunny.group)
  creatures.push({
    milestoneId: 'bunny',
    group: bunny.group,
    unlockScale: 0,
    targetUnlock: 0,
    update: (t, _dt, scale) => {
      const hop = Math.max(0, Math.sin(t * 2.0)) * 0.025
      bunny.group.position.y = by - 0.01 + hop
      bunny.earL.rotation.x = -0.18 + Math.sin(t * 3.4) * 0.08
      bunny.earR.rotation.x = -0.14 + Math.cos(t * 3.0) * 0.07
      bunny.headGroup.rotation.y = Math.sin(t * 0.8) * 0.18
      bunny.group.scale.setScalar(scale * 1.25)
    },
  })

  const deer = createDeerGroup(disposables)
  const dx = 4.35
  const dz = 0.05
  const dy = getHillHeight(dx, dz)
  deer.group.position.set(dx, dy - 0.02, dz)
  deer.group.rotation.y = -0.68
  root.add(deer.group)
  creatures.push({
    milestoneId: 'deer',
    group: deer.group,
    unlockScale: 0,
    targetUnlock: 0,
    update: (t, _dt, scale) => {
      // Calm standing meadow deer with slow gentle head gaze
      deer.headPivot.rotation.y = Math.sin(t * 0.45) * 0.14
      deer.headPivot.rotation.x = Math.sin(t * 0.7) * 0.04
      deer.group.scale.setScalar(scale * 1.32)
    },
  })

  // 7. Songbird perched calmly on the Cedar Bench backrest (ms-nhip-viet-tinh-thuc)
  const songbird = createSongbirdGroup(disposables)
  const benchTopY = getHillHeight(-0.95, -2.95) + 0.725
  songbird.group.position.set(-0.56, benchTopY, -3.2)
  songbird.group.rotation.y = 0.3
  root.add(songbird.group)
  creatures.push({
    milestoneId: 'bird',
    group: songbird.group,
    unlockScale: 0,
    targetUnlock: 0,
    update: (t, _dt, scale) => {
      const hop = Math.abs(Math.sin(t * 2.8)) * 0.024
      songbird.group.position.y = benchTopY + hop
      songbird.headGroup.rotation.y = Math.sin(t * 2.2) * 0.32
      songbird.headGroup.rotation.z = Math.sin(t * 1.8) * 0.1
      songbird.wingL.rotation.z = -Math.abs(Math.sin(t * 2.8)) * 0.2
      songbird.wingR.rotation.z = Math.abs(Math.sin(t * 2.8)) * 0.2
      songbird.group.scale.setScalar(scale * 1.45)
    },
  })

  // 8. Golden Monarch Butterfly Pair (ms-mot-nhip-viet-moi)
  const bGoldA = createButterflyGroup('#F59E0B', '#FDE047', disposables)
  const bGoldB = createButterflyGroup('#FB923C', '#FEF08A', disposables)
  root.add(bGoldA.group, bGoldB.group)
  ;[bGoldA, bGoldB].forEach((bf, idx) => {
    creatures.push({
      milestoneId: `butterfly-gold-${idx}`,
      group: bf.group,
      unlockScale: 0,
      targetUnlock: 0,
      update: (t, _dt, scale) => {
        const ang = t * (0.9 + idx * 0.18) + idx * 2.1
        const cx = -2.2 + Math.cos(ang) * (0.85 + idx * 0.25)
        const cz = 0.55 + Math.sin(ang * 2) * 0.55
        const cy = getHillHeight(cx, cz) + 1.08 + Math.sin(t * 2.6 + idx) * 0.18
        bf.group.position.set(cx, cy, cz)
        bf.group.rotation.y = Math.atan2(-Math.sin(ang), Math.cos(ang * 2) * 2)
        const flap = Math.sin(t * 14 + idx * 2) * 0.85
        bf.wingLPivot.rotation.z = flap
        bf.wingRPivot.rotation.z = -flap
        bf.group.scale.setScalar(scale * 1.25)
      },
    })
  })

  // 9. Emerald & Rose Butterfly Pair around Hilltop Camellia (ms-lang-nghe-cam-xuc)
  const bRoseA = createButterflyGroup('#EC4899', '#FBCFE8', disposables)
  const bRoseB = createButterflyGroup('#2DD4BF', '#A7F3D0', disposables)
  root.add(bRoseA.group, bRoseB.group)
  ;[bRoseA, bRoseB].forEach((bf, idx) => {
    creatures.push({
      milestoneId: `butterfly-rose-${idx}`,
      group: bf.group,
      unlockScale: 0,
      targetUnlock: 0,
      update: (t, _dt, scale) => {
        const ang = -t * (0.82 + idx * 0.15) + idx * 3.1
        const cx = -0.2 + Math.cos(ang) * 0.95
        const cz = -0.95 + Math.sin(ang) * 0.72
        const cy = getHillHeight(cx, cz) + 1.28 + Math.cos(t * 2.8 + idx) * 0.16
        bf.group.position.set(cx, cy, cz)
        bf.group.rotation.y = Math.atan2(Math.sin(ang), -Math.cos(ang))
        const flap = Math.sin(t * 15 + idx) * 0.85
        bf.wingLPivot.rotation.z = flap
        bf.wingRPivot.rotation.z = -flap
        bf.group.scale.setScalar(scale * 1.3)
      },
    })
  })

  // 10. Iridescent Dragonfly Pair skimming over East Lake Shore (ms-kham-pha-ba-buoc)
  const dfA = createDragonflyGroup(disposables)
  const dfB = createDragonflyGroup(disposables)
  root.add(dfA.group, dfB.group)
  ;[dfA, dfB].forEach((df, idx) => {
    creatures.push({
      milestoneId: `dragonfly-${idx}`,
      group: df.group,
      unlockScale: 0,
      targetUnlock: 0,
      update: (t, _dt, scale) => {
        const ang = t * 0.7 + idx * 1.7
        const cx = 6.5 + Math.cos(ang) * 1.15
        const cz = 1.85 + Math.sin(ang * 1.5) * 1.2
        const cy = 0.28 + Math.sin(t * 3.4 + idx) * 0.08
        df.group.position.set(cx, cy, cz)
        df.group.rotation.y = Math.atan2(
          -Math.sin(ang),
          Math.cos(ang * 1.5) * 1.5,
        )
        const flutter = Math.sin(t * 28 + idx) * 0.25
        df.wings.forEach((w, wIdx) => {
          w.rotation.z = (wIdx % 2 === 0 ? 1 : -1) * flutter
        })
        df.group.scale.setScalar(scale * 1.35)
      },
    })
  })

  // 11. Flowering Blossom Trees unlocked by Practice Week 1 (ms-thuc-hanh-tron-ven-1)
  const sakuraTree = createBlossomShrubTree('#F9A8D4', materials, disposables)
  sakuraTree.position.set(4.55, getHillHeight(4.55, -2.1) - 0.02, -2.1)
  const apricotTree = createBlossomShrubTree('#FDBA74', materials, disposables)
  apricotTree.position.set(5.45, getHillHeight(5.45, -0.55) - 0.02, -0.55)
  root.add(sakuraTree, apricotTree)
  ;[sakuraTree, apricotTree].forEach((tr, idx) => {
    creatures.push({
      milestoneId: `tree-east-${idx}`,
      group: tr,
      unlockScale: 0,
      targetUnlock: 0,
      update: (t, _dt, scale) => {
        tr.rotation.z = Math.sin(t * 1.1 + idx) * 0.02
        tr.scale.setScalar(scale * (idx === 0 ? 1.16 : 0.92))
      },
    })
  })

  // 12. Extra West Yellow Blossom Tree unlocked by First Journal Entry (ms-trang-viet-dau-tien)
  const westBush = createBlossomShrubTree('#FDE047', materials, disposables)
  westBush.position.set(-5.35, getHillHeight(-5.35, 0.75) - 0.02, 0.75)
  root.add(westBush)
  creatures.push({
    milestoneId: 'tree-west',
    group: westBush,
    unlockScale: 0,
    targetUnlock: 0,
    update: (t, _dt, scale) => {
      westBush.rotation.z = Math.cos(t * 1.2) * 0.02
      westBush.scale.setScalar(scale * 0.92)
    },
  })

  const syncMilestones = (milestones: MilestoneAchievement[]) => {
    const unlocked = new Set(
      milestones
        .filter((item) => item.stage === 'bloomed')
        .flatMap((item) => item.rewardIds),
    )
    for (const c of creatures) {
      if (c.milestoneId === 'always') {
        c.targetUnlock = 1
        continue
      }
      c.targetUnlock = unlocked.has(c.milestoneId) ? 1 : 0
    }
  }

  syncMilestones(initialMilestones)
  for (const c of creatures) {
    c.unlockScale = c.targetUnlock
    c.group.visible = c.unlockScale > 0.01
  }

  return {
    root,
    creatures,
    syncMilestones,
    update: (elapsed: number, delta: number) => {
      for (const c of creatures) {
        c.unlockScale = THREE.MathUtils.damp(
          c.unlockScale,
          c.targetUnlock,
          5.2,
          delta,
        )
        c.group.visible = c.unlockScale > 0.02
        if (c.group.visible) {
          c.update(elapsed, delta, c.unlockScale)
        }
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose())
    },
  }
}
