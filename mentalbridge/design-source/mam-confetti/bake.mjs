// Bakes the owner's Confetti.lottie (LottieFiles, 2026-12-02) into public/mam/mam-confetti.json for the party scene.
// Its only expressions are linear spins (`$bm_rt = $bm_mul(time, N)`); they become two linear keyframes, so the
// app can use lottie-web's light player (no expression engine, no eval).
//   node design-source/mam-confetti/bake.mjs <path to Confetti.lottie>
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const source = process.argv[2]
if (!source) throw new Error('usage: node bake.mjs <Confetti.lottie>')
const json = execFileSync('unzip', ['-p', source, 'animations/12345.json'], { encoding: 'utf8', maxBuffer: 16 << 20 })
const data = JSON.parse(json)
const SPIN = /^var \$bm_rt;\n\$bm_rt = \$bm_mul\(time, (-?\d+(?:\.\d+)?)\);$/
const END = 250 // frames: past the longest layer (166), so every spin keeps going while the layer lives
let baked = 0
const walk = (node) => {
  if (Array.isArray(node)) return node.forEach(walk)
  if (!node || typeof node !== 'object') return
  if (typeof node.x === 'string') {
    const match = SPIN.exec(node.x)
    if (!match) throw new Error(`unsupported expression: ${node.x}`)
    const perSecond = Number(match[1])
    node.a = 1
    node.k = [
      { i: { x: [1], y: [1] }, o: { x: [0], y: [0] }, t: 0, s: [0] },
      { t: END, s: [(perSecond * END) / data.fr] },
    ]
    delete node.x
    baked += 1
  }
  Object.values(node).forEach(walk)
}
walk(data)
if (JSON.stringify(data).includes('$bm_')) throw new Error('an expression is left')
writeFileSync(new URL('../../public/mam/mam-confetti.json', import.meta.url), JSON.stringify(data))
console.log(`baked ${baked} spins; ${data.w}x${data.h}, ${((data.op - data.ip) / data.fr).toFixed(2)} s`)
