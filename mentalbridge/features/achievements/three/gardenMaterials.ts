import * as THREE from 'three'
import type { GardenTimeMood } from '../types/achievements'

export interface MoodPalette {
  skyTop: THREE.Color
  skyBottom: THREE.Color
  fogColor: THREE.Color
  fogDensity: number
  sunColor: THREE.Color
  sunIntensity: number
  sunPosition: THREE.Vector3
  hemiSky: THREE.Color
  hemiGround: THREE.Color
  hemiIntensity: number
  waterColor: THREE.Color
  lanternEmissiveIntensity: number
  lanternPointIntensity: number
  fireflyOpacity: number
}

export const MOOD_PALETTES: Record<GardenTimeMood, MoodPalette> = {
  morning: {
    skyTop: new THREE.Color('#CEE9DC'),
    skyBottom: new THREE.Color('#EAF5ED'),
    fogColor: new THREE.Color('#E6F3EA'),
    fogDensity: 0.025,
    sunColor: new THREE.Color('#FFF6E0'),
    sunIntensity: 2.25,
    sunPosition: new THREE.Vector3(7, 11, 6),
    hemiSky: new THREE.Color('#D7F2EA'),
    hemiGround: new THREE.Color('#6C8E64'),
    hemiIntensity: 1.12,
    waterColor: new THREE.Color('#44BEA9'),
    lanternEmissiveIntensity: 0.25,
    lanternPointIntensity: 0.2,
    fireflyOpacity: 0.55,
  },
  golden: {
    skyTop: new THREE.Color('#F2D4B6'),
    skyBottom: new THREE.Color('#FCEADB'),
    fogColor: new THREE.Color('#F9E7D6'),
    fogDensity: 0.027,
    sunColor: new THREE.Color('#FFCC8A'),
    sunIntensity: 2.5,
    sunPosition: new THREE.Vector3(-8, 5.8, 5),
    hemiSky: new THREE.Color('#FFE5C8'),
    hemiGround: new THREE.Color('#6D7C52'),
    hemiIntensity: 1.0,
    waterColor: new THREE.Color('#539A94'),
    lanternEmissiveIntensity: 1.35,
    lanternPointIntensity: 1.3,
    fireflyOpacity: 0.85,
  },
  firefly: {
    skyTop: new THREE.Color('#132823'),
    skyBottom: new THREE.Color('#234339'),
    fogColor: new THREE.Color('#223F36'),
    fogDensity: 0.029,
    sunColor: new THREE.Color('#B5D5EA'),
    sunIntensity: 0.95,
    sunPosition: new THREE.Vector3(5, 9, -6),
    hemiSky: new THREE.Color('#6B97A8'),
    hemiGround: new THREE.Color('#1F3829'),
    hemiIntensity: 0.9,
    waterColor: new THREE.Color('#245A54'),
    lanternEmissiveIntensity: 3.1,
    lanternPointIntensity: 3.8,
    fireflyOpacity: 1.0,
  },
}

export function createGlowParticleTexture(): THREE.CanvasTexture {
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2,
  )
  grad.addColorStop(0, 'rgba(255, 250, 214, 1)')
  grad.addColorStop(0.32, 'rgba(255, 232, 156, 0.78)')
  grad.addColorStop(0.7, 'rgba(255, 214, 112, 0.18)')
  grad.addColorStop(1, 'rgba(255, 214, 112, 0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.needsUpdate = true
  return texture
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    4,
    size / 2,
    size / 2,
    size / 2,
  )
  grad.addColorStop(0, 'rgba(18, 38, 25, 0.42)')
  grad.addColorStop(0.55, 'rgba(18, 38, 25, 0.18)')
  grad.addColorStop(1, 'rgba(18, 38, 25, 0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.needsUpdate = true
  return texture
}

export function createSkyGradientMaterial(
  initialMood: GardenTimeMood,
): THREE.ShaderMaterial {
  const pal = MOOD_PALETTES[initialMood]
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: pal.skyTop.clone() },
      uBottomColor: { value: pal.skyBottom.clone() },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uBottomColor;
      varying vec3 vWorldPos;
      void main() {
        float h = clamp((vWorldPos.y + 1.0) / 18.0, 0.0, 1.0);
        vec3 col = mix(uBottomColor, uTopColor, smoothstep(0.0, 1.0, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

export function createLakeWaterMaterial(
  initialMood: GardenTimeMood,
  isSoftwareGl: boolean,
): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    color: MOOD_PALETTES[initialMood].waterColor.clone(),
    roughness: 0.12,
    metalness: 0.04,
    clearcoat: isSoftwareGl ? 0.35 : 0.88,
    clearcoatRoughness: 0.1,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    envMapIntensity: 1.15,
  })

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = { value: 0 }
    mat.userData.waterShader = shader

    shader.vertexShader =
      `uniform float uTime;\nvarying vec3 vWaterWorldPos;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float waveA = sin(position.x * 1.35 + uTime * 1.45) * cos(position.z * 1.25 - uTime * 1.15);
        float waveB = sin((position.x + position.z) * 2.2 - uTime * 1.9);
        transformed.y += (waveA * 0.022 + waveB * 0.009);
        vWaterWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        `,
      )

    shader.fragmentShader =
      `uniform float uTime;\nvarying vec3 vWaterWorldPos;\n` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        float shoreDist = length(vec2(vWaterWorldPos.x / 7.2, vWaterWorldPos.z / 5.2));
        float shoreBand = smoothstep(1.22, 0.98, shoreDist) * smoothstep(0.88, 1.03, shoreDist);
        float rippleRing = sin(shoreDist * 26.0 - uTime * 2.6) * 0.5 + 0.5;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.96, 0.94), shoreBand * (0.28 + 0.24 * rippleRing));
        `,
      )
  }

  return mat
}

export interface SharedGardenMaterials {
  soil: THREE.MeshStandardMaterial
  mossCollar: THREE.MeshStandardMaterial
  stem: THREE.MeshStandardMaterial
  leaf: THREE.MeshStandardMaterial
  sproutLeaf: THREE.MeshStandardMaterial
  stone: THREE.MeshStandardMaterial
  wood: THREE.MeshStandardMaterial
  darkIron: THREE.MeshStandardMaterial
  dewdrop: THREE.MeshPhysicalMaterial
  contactShadow: THREE.MeshBasicMaterial
  dispose: () => void
}

export function createSharedGardenMaterials(
  isSoftwareGl: boolean,
): SharedGardenMaterials {
  const shadowTex = createContactShadowTexture()

  const soil = new THREE.MeshStandardMaterial({
    color: '#6A533F',
    roughness: 0.94,
    metalness: 0.02,
  })

  const mossCollar = new THREE.MeshStandardMaterial({
    color: '#579658',
    roughness: 0.88,
    metalness: 0.02,
  })

  const stem = new THREE.MeshStandardMaterial({
    color: '#2D7B47',
    roughness: 0.62,
    metalness: 0.03,
  })

  const leaf = new THREE.MeshStandardMaterial({
    color: '#3A9459',
    roughness: 0.44,
    metalness: 0.04,
    side: THREE.DoubleSide,
  })

  const sproutLeaf = new THREE.MeshStandardMaterial({
    color: '#7BC46E',
    roughness: 0.36,
    metalness: 0.04,
    side: THREE.DoubleSide,
  })

  const stone = new THREE.MeshStandardMaterial({
    color: '#C7CCC2',
    roughness: 0.86,
    metalness: 0.05,
  })

  const wood = new THREE.MeshStandardMaterial({
    color: '#9C6B43',
    roughness: 0.72,
    metalness: 0.04,
  })

  const darkIron = new THREE.MeshStandardMaterial({
    color: '#2C3D34',
    roughness: 0.38,
    metalness: 0.78,
  })

  const dewdrop = new THREE.MeshPhysicalMaterial({
    color: '#E9F8F5',
    roughness: 0.08,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    transmission: isSoftwareGl ? 0 : 0.72,
    transparent: true,
    opacity: isSoftwareGl ? 0.68 : 0.95,
    ior: 1.33,
  })

  const contactShadow = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.62,
  })

  return {
    soil,
    mossCollar,
    stem,
    leaf,
    sproutLeaf,
    stone,
    wood,
    darkIron,
    dewdrop,
    contactShadow,
    dispose: () => {
      shadowTex.dispose()
      soil.dispose()
      mossCollar.dispose()
      stem.dispose()
      leaf.dispose()
      sproutLeaf.dispose()
      stone.dispose()
      wood.dispose()
      darkIron.dispose()
      dewdrop.dispose()
      contactShadow.dispose()
    },
  }
}
