// Mầm v0.10 Rive rig: v0.9 (v0.3 art plus `sleep`, `speaking`, the MB-818 idle/touch states, the MB-894 airplane-arrival states, the MB-896 variation states and the
// v0.9 dances `moonwalk` and `kpop_cheer`) re-animated in an anime pose-to-pose style, with a face plate, extra eye/mouth shapes, split cheeks and blush,
// per-side half lids, two-part feet and leaves, behind-head arm copies, smear and FX layers. Art from the "Mầm — Character Sheet v0.3" canvas
// (mam_v03_rive_layers.svg), motion from its Motion spec board.
// Control contract (view model, enum IDs, state graph) is unchanged from the
// mam-companion v0.2 rig so a consumer can swap the .riv without code changes.
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const directory = dirname(fileURLToPath(import.meta.url))

// Art is authored in the canvas SVG space (character centre x=120, feet y=244)
// and mapped onto a 512×512 artboard: X = 256 + (x-120)·S, Y = 256 + (y-101)·S.
const S = 1.5
const ORIGIN = [120, 101]
const toArtboard = ([x, y]) => [256 + (x - ORIGIN[0]) * S, 256 + (y - ORIGIN[1]) * S]
const DEG = Math.PI / 180

const C = {
  ink: '#2F5A53', shell: '#5E877F', line: '#3E6B64', cream: '#F5EEDC', belly: '#B8C99D',
  cheek: '#E8B7A3', leaf: '#9CBF7E', vein: '#5E8A5B', amber: '#E0A448', amberLine: '#B07A26',
  glow: '#F2C46D', mouth: '#9E4F45', tongue: '#E8907C', white: '#FFFFFF',
  orbDim: '#D3C7A8', orbDimLine: '#A99D80', tear: '#A9D0D4', tearLine: '#6D9FA5',
}

// ---------- art tree (canvas coordinates) ----------
// node(key, pivot, children, base): pivot is absolute in canvas space; base holds
// rest values (rot in degrees, opacity, scale). Shapes use absolute canvas coords,
// or coords local to `at` (optionally mirrored) for parts drawn around a pivot.
const node = (key, pivot, children, base = {}) => ({ kind: 'node', key, pivot, children, base })
const ell = (name, cx, cy, rx, ry, paint) => ({ kind: 'ellipse', name, c: [cx, cy], rx, ry, paint })
const pth = (name, d, paint, opts = {}) => ({ kind: 'path', name, d, paint, ...opts })
const rect = (name, x, y, w, h, deg, fill) => ({ kind: 'path', name, d: `M${x} ${y} L${x + w} ${y} L${x + w} ${y + h} L${x} ${y + h} Z`, paint: { fill }, spin: [x + w / 2, y + h / 2, deg] })
const fill = (f, op) => ({ fill: f, op })
const stroke = (s, w, op) => ({ stroke: s, w, op })
const star = (name, x, y, r, f, op) => pth(name, `M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r} Z`, fill(f, op))

const LEAF = 'M0 0 C-8 -16 -34 -22 -48 -10 C-36 4 -14 8 0 0 Z'
const VEIN = 'M-5 -2 Q-22 -8 -40 -9'
const ORB = 'M0 -18 C7 -8 12 -1 12 5 C12 12 6.5 16 0 16 C-6.5 16 -12 12 -12 5 C-12 -1 -7 -8 0 -18 Z'
// v0.10: each leaf is two segments split at the middle of LEAF; the tip (`leafL_tip`) bends at the cut for follow-through.
// Fills are closed per segment (the tip overlaps the cut by 2 units to hide the seam); the outline is drawn as open curves.
const LEAF_BASE = 'M0 0 C-4 -8 -12.5 -13.5 -21.75 -15.5 L-23.5 -6 L-24.75 3.25 C-16 5 -7 4 0 0 Z'
const LEAF_BASE_LINE = 'M-21.75 -15.5 C-12.5 -13.5 -4 -8 0 0 C-7 4 -16 5 -24.75 3.25'
const LEAF_TIP = 'M-19.75 -15.1 L-21.75 -15.5 C-31 -17.5 -41 -16 -48 -10 C-42 -3 -33.5 1.5 -24.75 3.25 L-22.75 3.6 Z'
const LEAF_TIP_LINE = 'M-21.75 -15.5 C-31 -17.5 -41 -16 -48 -10 C-42 -3 -33.5 1.5 -24.75 3.25'
const leaf = (key, mirror) => node(key, [120, 26], [
  node(`${key}_tip`, [120 + (mirror ? 23.25 : -23.25), 19.9], [
    pth('tip', LEAF_TIP, fill(C.leaf), { at: [120, 26], mirror }),
    pth('tip_line', LEAF_TIP_LINE, stroke(C.line, 2.5), { at: [120, 26], mirror }),
    pth('tip_vein', 'M-22 -7.2 Q-31 -8.6 -40 -9', stroke(C.vein, 2), { at: [120, 26], mirror }),
  ]),
  pth('leaf', LEAF_BASE, fill(C.leaf), { at: [120, 26], mirror }),
  pth('leaf_line', LEAF_BASE_LINE, stroke(C.line, 2.5), { at: [120, 26], mirror }),
  pth('vein', 'M-5 -2 Q-13 -5.5 -22 -7.2', stroke(C.vein, 2), { at: [120, 26], mirror }),
])

// Eye variants: every variant is drawn in place; only the active one is opaque.
const pupil = (dx, cx, cy, rx, ry, lx, ly, lr, extra) => [
  ell('pupil', cx + dx, cy, rx, ry, fill(C.ink)),
  ell('catchlight', lx + dx, ly, lr, lr, fill(C.white, 0.9)),
  ...(extra ? [ell('catchlight_small', extra[0] + dx, extra[1], extra[2], extra[2], fill(C.white, 0.7))] : []),
]
const eyeVariants = {
  open: (dx) => pupil(dx, 97, 128, 7, 9, 99.4, 124.8, 2.6),
  wide: (dx) => pupil(dx, 97, 128, 8, 10.5, 99.8, 124.2, 3.2, [94.4, 132, 1.3]),
  focus: (dx) => pupil(dx, 97, 128, 6.5, 8.5, 99.2, 125, 2.3),
  lookup: (dx) => pupil(dx, 100, 125, 7, 9, 102.4, 121.8, 2.6),
  soft: (dx) => pupil(dx, 97, 129, 7, 8.5, 99.2, 131.5, 2),
  sad: (dx) => pupil(dx, 97, 128, 7, 9, 99.4, 129.5, 2.2),
  // v0.10: 3/4 view (pupils foreshortened and pushed toward the facing side), surprise dots, anime sparkle eyes, squeezed >< eyes.
  side: (dx) => pupil(dx + 3.5, 97, 128, 5.6, 9, 99.8, 124.8, 2.2),
  dot: (dx) => [ell('pupil', 97 + dx, 128, 3.4, 4, fill(C.ink)), ell('catchlight', 98.2 + dx, 126.6, 1.1, 1.1, fill(C.white, 0.9))],
  sparkle: (dx) => [ell('pupil', 97 + dx, 128, 8.2, 10.6, fill(C.ink)), star('star', 97 + dx, 127, 6.4, C.white), ell('catchlight_small', 93 + dx, 133, 1.4, 1.4, fill(C.white, 0.8))],
  squeeze: (dx) => [pth('squeeze', dx ? 'M151 121 L137 128 L151 135' : 'M89 121 L103 128 L89 135', stroke(C.ink, 4))],
}
const eye = (side, dx, cx) => node(`eye${side}`, [cx, 128], [
  // Gaze moves only the pupils (attention layer keys gaze.x); the smile arc stays put.
  node(`gaze${side}`, [cx, 128], Object.entries(eyeVariants).map(([name, draw]) =>
    node(`eye${side}_${name}`, [cx, 128], draw(dx), { op: name === 'open' ? 1 : 0 }))),
  node(`eye${side}_happy`, [cx, 128], [pth('smile_eye', `M${89 + dx} 131 Q${97 + dx} 119 ${105 + dx} 131`, stroke(C.ink, 4))], { op: 0 }),
])

const browPaths = {
  neutral: ['M104 110 Q97 107 90 110', 'M136 110 Q143 107 150 110'],
  raised: ['M104 105 Q97 101 90 105', 'M136 105 Q143 101 150 105'],
  high: ['M104 102 Q97 97 90 102', 'M136 102 Q143 97 150 102'],
  soft: ['M104 109 Q97 108 90 111', 'M136 109 Q143 108 150 111'],
  sad: ['M104 106 Q97 108 90 113', 'M136 106 Q143 108 150 113'],
  low: ['M104 113 Q97 110 90 109', 'M136 113 Q143 110 150 109'],
}
const brows = ['L', 'R'].map((side, i) => node(`brow${side}`, [i ? 143 : 97, 108],
  Object.entries(browPaths).map(([name, d]) => node(`brow${side}_${name}`, [i ? 143 : 97, 108], [pth('brow', d[i], stroke(C.ink, 3.6))], { op: name === 'neutral' ? 1 : 0 }))))

const mouthShapes = {
  smile: [pth('line', 'M111 147 Q120 155 129 147', stroke(C.ink, 3.4))],
  gentle: [pth('line', 'M113 148 Q120 153.5 127 148', stroke(C.ink, 3.4))],
  rest: [pth('line', 'M114.5 150 Q120 152 125.5 150', stroke(C.ink, 3.4))],
  side: [pth('line', 'M114 151.5 Q121 151.5 127 147', stroke(C.ink, 3.4))],
  frown: [pth('line', 'M112 153 Q120 146 128 153', stroke(C.ink, 3.4))],
  o: [ell('o', 120, 150, 4.6, 5.2, { fill: C.mouth, stroke: C.ink, w: 2.2 })],
  talk: [pth('mouth', 'M111 146 Q120 147.5 129 146 Q127.5 158 120 158 Q112.5 158 111 146 Z', { fill: C.mouth, stroke: C.ink, w: 2.2 }), ell('tongue', 121, 154.3, 4.4, 2.4, fill(C.tongue))],
  open: [pth('mouth', 'M108 145 Q120 147.5 132 145 Q130 160 120 160 Q110 160 108 145 Z', { fill: C.mouth, stroke: C.ink, w: 2.2 }), ell('tongue', 120, 155.6, 6, 3, fill(C.tongue))],
  big: [pth('mouth', 'M104 143 Q120 146.5 136 143 Q134 166 120 166 Q106 166 104 143 Z', { fill: C.mouth, stroke: C.ink, w: 2.2 }), ell('tongue', 120, 160, 8.5, 4.2, fill(C.tongue))],
  // v0.10: one-sided cool grin, a wide anime shout, and a wavy effort line.
  smirk: [pth('line', 'M114 151 Q123 153 130 145', stroke(C.ink, 3.4)), pth('dimple', 'M129 142.5 L132.5 146', stroke(C.ink, 2.4))],
  shout: [pth('mouth', 'M103 142 L137 142 Q131 171 120 171 Q109 171 103 142 Z', { fill: C.mouth, stroke: C.ink, w: 2.2 }), ell('tongue', 120, 164, 8, 4.4, fill(C.tongue))],
  wavy: [pth('line', 'M110 150 Q113 146.5 116 150 Q119 153.5 122 150 Q125 146.5 128 150 Q129.5 152 131 150', stroke(C.ink, 3))],
}
const mouth = node('mouth', [120, 150], Object.entries(mouthShapes).map(([name, shapes]) => node(`mouth_${name}`, [120, 150], shapes, { op: name === 'smile' ? 1 : 0 })))

const lid = (key, left, right, lineL, lineR) => node(key, [120, 124], [
  pth('lid_left', left, fill(C.cream)), pth('lid_line_left', lineL, stroke(C.ink, 2.6)),
  pth('lid_right', right, fill(C.cream)), pth('lid_line_right', lineR, stroke(C.ink, 2.6)),
], { op: 0 })

// v0.8 (MB-896): the arms carry a fist (right: also a thumb), opacity 0 elsewhere, for thumbs_up, fist_pump and hang.
const hand = { fill: C.shell, stroke: C.line, w: 3 }
const arm = (key, x, deg, extra = [], base = {}) => node(key, [x, 186], [ell('arm', x, 204, 9.5, 20, { fill: C.shell, stroke: C.line, w: 3 }), ...extra], { rot: deg, ...base })

// Sleep-only blanket: drawn above body and arms, hidden (opacity 0) in every other state.
const BLANKET = 'M80 186 L160 186 Q174 186 174 200 L174 238 Q174 252 160 252 L80 252 Q66 252 66 238 L66 200 Q66 186 80 186 Z'
const HEM = 'M67.5 200 Q67.5 187.5 80 187.5 L160 187.5 Q172.5 187.5 172.5 200 L172.5 201 L67.5 201 Z'
const blanket = node('blanket', [120, 252], [
  pth('blanket_body', BLANKET, { fill: '#F5E6C6', stroke: '#C77B5C', w: 2.5 }),
  pth('blanket_hem', HEM, fill('#FBF3E2')),
  ...[214, 226, 238].map((y, i) => pth(`blanket_stripe_${i}`, `M72 ${y} L168 ${y}`, stroke('#EFD0B4', 3.2))),
], { op: 0 })

// v0.7 (MB-894): aviator goggles worn on the forehead above the brows, visible only while piloting (opacity 0 elsewhere).
const lens = (key, cx) => node(key, [cx, 89], [
  ell('lens', cx, 89, 13, 13, { fill: '#CFE6E8', stroke: C.line, w: 3, op: 0.92 }),
  ell('lens_shine', cx - 4.5, 83.5, 3.6, 2.3, fill(C.white, 0.9)),
])
const goggles = node('goggles', [120, 92], [
  pth('strap', 'M40 104 Q120 80 200 104', stroke(C.amberLine, 7)),
  pth('bridge', 'M110.5 89 Q120 85 129.5 89', stroke(C.amberLine, 4.5)),
  lens('lensL', 98), lens('lensR', 142),
], { op: 0 })

const head = node('head', [120, 192], [
  node('sprout', [120, 46], [
    node('glow', [120, 0], [ell('glow_outer', 120, 0, 34, 34, fill(C.glow, 0.5)), ell('glow_inner', 120, 0, 21.1, 21.1, fill(C.glow, 0.8))], { op: 0.44, s: 20 / 34 }),
    node('thinkRings', [120, 0], [
      ell('ring_inner', 120, 0, 24, 24, { stroke: C.amberLine, w: 2, op: 0.6, dash: [3, 5] }),
      ell('ring_outer', 120, 0, 34, 34, { stroke: C.amberLine, w: 2, op: 0.32, dash: [3, 6] }),
    ], { op: 0 }),
    pth('stem', 'M120 46 C121.5 36 118.5 26 120 14', stroke(C.line, 6)),
    leaf('leafL', false), leaf('leafR', true),
    node('orb', [120, 0], [
      pth('drop', ORB, { fill: C.amber, stroke: C.amberLine, w: 2 }, { at: [120, 0] }),
      node('orbDim', [120, 0], [pth('drop_dim', ORB, { fill: C.orbDim, stroke: C.orbDimLine, w: 2 }, { at: [120, 0] })], { op: 0 }),
      ell('highlight', 116, 5, 3, 4.5, fill(C.white, 0.65)),
    ]),
  ]),
  pth('head_shell', 'M120 34 C160 38 206 76 206 122 C206 166 170 192 120 192 C70 192 34 166 34 122 C34 76 80 38 120 34 Z', { fill: C.shell, stroke: C.line, w: 3 }),
  // v0.10: the whole face slides/squeezes as one plate for 3/4 turns.
  node('facePlate', [120, 132], [
  ell('face_base', 120, 132, 64, 48, fill(C.cream)),
  node('cheeks', [120, 147], [
    node('cheekL', [80, 147], [ell('cheek_left', 80, 147, 10, 6, fill(C.cheek))]), node('cheekR', [160, 147], [ell('cheek_right', 160, 147, 10, 6, fill(C.cheek))]),
  ], { op: 0.75 }),
  // v0.10: shy/laughing blush lines over both cheeks (opacity 0 elsewhere).
  node('blush', [120, 147], ['L', 'R'].flatMap((side) => [0, 5, 10].map((o, i) => { const x = (side === 'L' ? 73 : 153) + o; return pth(`blush_${side}${i}`, `M${x} 151 L${x + 4} 143`, stroke('#C9776A', 2.2)) })), { op: 0 }),
  eye('L', 0, 97), eye('R', 46, 143),
  lid('lidSoft', 'M87 117 L107 117 L107 128 Q97 131 87 128 Z', 'M133 117 L153 117 L153 128 Q143 131 133 128 Z', 'M88.5 128.5 Q97 131 105.5 128.5', 'M134.5 128.5 Q143 131 151.5 128.5'),
  // Closed eyelid from the sheet's lid_blink; used by sleep with every eye variant hidden.
  lid('lidBlink', 'M87 117 L107 117 L107 127 L87 127 Z', 'M133 117 L153 117 L153 127 L133 127 Z', 'M88.5 127 L105.5 127', 'M134.5 127 L151.5 127'),
  // v0.10: half-closed lid for one eye at a time (sleepy, sly, one eye waking first).
  node('lidHalfL', [97, 124], [pth('lid', 'M87 117 L107 117 L107 128.5 Q97 131.5 87 128.5 Z', fill(C.cream)), pth('lid_line', 'M88.5 129 Q97 131.5 105.5 129', stroke(C.ink, 2.6))], { op: 0 }),
  node('lidHalfR', [143, 124], [pth('lid', 'M133 117 L153 117 L153 128.5 Q143 131.5 133 128.5 Z', fill(C.cream)), pth('lid_line', 'M134.5 129 Q143 131.5 151.5 129', stroke(C.ink, 2.6))], { op: 0 }),
  lid('lidSad', 'M107 116 L87 116 L87 127 L107 122 Z', 'M133 116 L153 116 L153 127 L133 122 Z', 'M105.5 122.6 L88.5 126.4', 'M134.5 122.6 L151.5 126.4'),
  ...brows,
  mouth,
  ]),
  goggles,
  // v0.10: anime sweat drop beside the head.
  node('fxSweat', [44, 92], [pth('drop', 'M44 78 C47 84 50 88 50 92 C50 96 47 98.5 44 98.5 C41 98.5 38 96 38 92 C38 88 41 84 44 78 Z', { fill: '#CFEFF2', stroke: C.tearLine, w: 2 }), ell('shine', 42, 92, 1.6, 2.6, fill(C.white, 0.9))], { op: 0 }),
  node('tear', [151, 146], [pth('drop', 'M151 139 C153 143 155 146 155 148 C155 151 153 152.5 151 152.5 C149 152.5 147 151 147 148 C147 146 149 143 151 139 Z', { fill: C.tear, stroke: C.tearLine, w: 1.5 })], { op: 0 }),
])

const heart = (name, x, y, k) => pth(name, `M0 ${11 * k} C${-20 * k} ${-3 * k} ${-15 * k} ${-17 * k} ${-6 * k} ${-17 * k} C${-3 * k} ${-17 * k} 0 ${-15 * k} 0 ${-12 * k} C0 ${-15 * k} ${3 * k} ${-17 * k} ${6 * k} ${-17 * k} C${15 * k} ${-17 * k} ${20 * k} ${-3 * k} 0 ${11 * k} Z`, { fill: C.tongue, stroke: C.mouth, w: 2 }, { at: [x, y] })

const fx = [
  // v0.10 FX: speed lines (two sets that boil), dust puffs, impact spikes, emphasis marks, spin swooshes.
  node('fxSpeedH', [206, 180], [
    node('speedA', [206, 180], [pth('l1', 'M190 150 L226 150', stroke(C.line, 3, 0.55)), pth('l2', 'M200 182 L238 182', stroke(C.line, 3, 0.45)), pth('l3', 'M192 214 L222 214', stroke(C.line, 3, 0.5))]),
    node('speedB', [206, 180], [pth('l1', 'M196 162 L230 162', stroke(C.line, 3, 0.5)), pth('l2', 'M188 198 L226 198', stroke(C.line, 3, 0.45)), pth('l3', 'M202 228 L232 228', stroke(C.line, 3, 0.4))], { op: 0 }),
  ], { op: 0 }),
  node('fxSpeedV', [120, 262], [pth('v1', 'M86 250 L86 264', stroke(C.line, 3, 0.45)), pth('v2', 'M108 252 L108 264', stroke(C.line, 3, 0.55)), pth('v3', 'M132 252 L132 262', stroke(C.line, 3, 0.55)), pth('v4', 'M154 250 L154 262', stroke(C.line, 3, 0.45))], { op: 0 }),
  node('fxSwoosh', [120, 200], [pth('arc1', 'M58 196 Q120 236 182 196', stroke(C.amberLine, 3.5, 0.7)), pth('arc2', 'M66 170 Q120 204 174 170', stroke(C.amberLine, 3, 0.45))], { op: 0 }),
  node('dustL', [84, 244], [ell('puff1', 84, 244, 10, 8, { fill: '#F3EBDA', stroke: '#C9BFA6', w: 2 }), ell('puff2', 70, 238, 7, 6, { fill: '#F3EBDA', stroke: '#C9BFA6', w: 2 }), ell('puff3', 96, 236, 5.5, 5, { fill: '#F3EBDA', stroke: '#C9BFA6', w: 2 })], { op: 0 }),
  node('dustR', [156, 244], [ell('puff1', 156, 244, 10, 8, { fill: '#F3EBDA', stroke: '#C9BFA6', w: 2 }), ell('puff2', 170, 238, 7, 6, { fill: '#F3EBDA', stroke: '#C9BFA6', w: 2 }), ell('puff3', 144, 236, 5.5, 5, { fill: '#F3EBDA', stroke: '#C9BFA6', w: 2 })], { op: 0 }),
  node('fxImpact', [120, 246], [
    pth('k1', 'M48 240 L30 232', stroke(C.amberLine, 3.5)), pth('k2', 'M54 222 L40 206', stroke(C.amberLine, 3.5)), pth('k3', 'M192 240 L210 232', stroke(C.amberLine, 3.5)), pth('k4', 'M186 222 L200 206', stroke(C.amberLine, 3.5)),
    star('flash_l', 36, 250, 7, C.glow), star('flash_r', 204, 250, 7, C.glow),
  ], { op: 0 }),
  node('fxEmph', [196, 52], [pth('e1', 'M192 54 L204 40', stroke(C.amberLine, 3.5)), pth('e2', 'M200 62 L216 58', stroke(C.amberLine, 3.5)), pth('e3', 'M184 46 L186 30', stroke(C.amberLine, 3.5))], { op: 0 }),
  node('fxCurious', [206, 70], [star('spark', 206, 70, 8, C.amber)], { op: 0 }),
  node('fxListen', [24, 132], [
    node('wave1', [26, 132], [pth('wave', 'M30 116 Q22 132 30 148', stroke(C.amberLine, 3, 0.85))], { op: 0 }),
    node('wave2', [12, 132], [pth('wave', 'M18 106 Q5 132 18 158', stroke(C.amberLine, 3, 0.45))], { op: 0 }),
  ]),
  node('fxThink', [205, 40], [
    node('dot1', [192, 54], [ell('dot', 192, 54, 3.5, 3.5, fill(C.line, 0.5))], { op: 0 }),
    node('dot2', [204, 40], [ell('dot', 204, 40, 4.5, 4.5, fill(C.line, 0.6))], { op: 0 }),
    node('dot3', [218, 24], [ell('dot', 218, 24, 6, 6, fill(C.line, 0.7))], { op: 0 }),
  ]),
  node('fxExplain', [218, 171], [
    pth('tick_top', 'M214 158 L222 150', stroke(C.amberLine, 3)),
    pth('tick_mid', 'M218 171 L229 171', stroke(C.amberLine, 3)),
    pth('tick_low', 'M214 184 L222 191', stroke(C.amberLine, 3)),
  ], { op: 0 }),
  node('fxHappy', [120, 70], [star('spark_right', 208, 64, 9, C.amber), star('spark_left', 34, 80, 6, C.amber, 0.8)], { op: 0 }),
  node('fxSparkle', [120, 95], [
    star('spark_tr', 212, 58, 10, C.amber), star('spark_tl', 28, 68, 7, C.amber),
    star('spark_r', 226, 128, 6, C.glow), star('spark_l', 14, 140, 6, C.glow),
  ], { op: 0 }),
  node('fxRing', [120, 118], [ell('ring', 120, 118, 126, 126, { stroke: C.glow, w: 4, op: 0.9, dash: [2, 12] })], { op: 0 }),
  // v0.9: hearts above the head for the end of `kpop_cheer` (opacity 0 elsewhere).
  node('fxHeart', [120, -30], [heart('heart_big', 120, -34, 1), heart('heart_right', 158, -16, 0.55), heart('heart_left', 84, -20, 0.45)], { op: 0 }),
  node('fxConfetti', [120, 80], [
    rect('c1', 20, 20, 9, 4, 30, C.cheek), rect('c2', 224, 30, 9, 4, -20, C.leaf),
    rect('c3', 42, -22, 8, 4, 60, C.amber), rect('c4', 198, -32, 9, 4, 15, C.belly),
    rect('c5', 6, 186, 8, 4, -40, C.amber), rect('c6', 234, 196, 9, 4, 50, C.cheek),
    rect('c7', 72, -36, 7, 4, 10, C.leaf), rect('c8', 174, -40, 7, 4, -35, C.cheek),
  ], { op: 0 }),
]

const art = [
  node('shadow', [120, 256], [ell('ground_shadow', 120, 256, 58, 7, fill(C.ink, 0.16))]),
  node('mam', [120, 244], [
    // v0.10 smear: a translucent stretched ghost of the body, shown for 2-4 frames on fast moves.
    node('smear', [120, 244], [ell('ghost', 120, 212, 42, 46, fill(C.shell, 0.35)), pth('streak1', 'M96 196 L96 262', stroke(C.shell, 5, 0.3)), pth('streak2', 'M144 196 L144 258', stroke(C.shell, 5, 0.3))], { op: 0 }),
    // v0.10: raised-arm copies behind the head (`armLb/armRb`); armSet() swaps to them above RAISED deg so a raised arm reads as an arm, not an ear.
    // v0.11: hidden at rest. Without it every state that does not key these copies (gentle, sit_hug, ...) showed one beside the body.
    arm('armLb', 74, 18, [node('fistLb', [74, 186], [ell('fist', 74, 225, 11.5, 10.5, hand)], { op: 0 })], { op: 0 }),
    arm('armRb', 166, -18, [node('fistRb', [166, 186], [ell('fist', 166, 225, 11.5, 10.5, hand)], { op: 0 })], { op: 0 }),
    // v0.10: two-part feet; the toe pivots at the ball so a heel lift keeps the toe flat.
    node('foot_left', [100, 244], [ell('heel', 96, 244, 13, 9, fill(C.line)), node('toe_left', [106, 244], [ell('toe', 108, 244, 9, 8.5, fill(C.line))])]),
    node('foot_right', [140, 244], [ell('heel', 136, 244, 13, 9, fill(C.line)), node('toe_right', [146, 244], [ell('toe', 148, 244, 9, 8.5, fill(C.line))])]),
    node('body', [120, 244], [ell('body', 120, 206, 50, 38, { fill: C.shell, stroke: C.line, w: 3 }), node('belly', [120, 214], [ell('belly', 120, 214, 30, 22, fill(C.belly))])]),
    head,
    arm('armL', 74, 18, [node('fistL', [74, 186], [ell('fist', 74, 225, 11.5, 10.5, hand)], { op: 0 })]), arm('armR', 166, -18, [
      node('fistR', [166, 186], [ell('fist', 166, 225, 11.5, 10.5, hand)], { op: 0 }),
      node('thumbR', [166, 186], [ell('thumb', 178.5, 222, 8, 4.8, hand)], { op: 0 }),
    ]),
    blanket,
    ...fx,
  ]),
]

// ---------- geometry → RML ----------
const n = (v) => Math.round(v * 1e4) / 1e4
const argb = (hex) => 'ff' + hex.slice(1).toLowerCase()
const esc = (s) => String(s).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')

// Absolute M/L/C/Q/Z only (the canvas never uses relative commands). Q becomes C.
function vertices(d, map) {
  const tokens = d.match(/[MLCQZ]|-?\d*\.?\d+/g)
  const out = []
  let i = 0, cmd, closed = false
  const read = () => [Number(tokens[i++]), Number(tokens[i++])]
  while (i < tokens.length) {
    if (/[MLCQZ]/.test(tokens[i])) cmd = tokens[i++]
    if (cmd === 'Z') { closed = true; break }
    const last = out.at(-1)
    if (cmd === 'M' || cmd === 'L') out.push({ p: read() })
    else if (cmd === 'C') { const [c1, c2, p] = [read(), read(), read()]; last.out = c1; out.push({ p, in: c2 }) }
    else if (cmd === 'Q') {
      const [q, p] = [read(), read()], p0 = last.p
      last.out = [p0[0] + (2 / 3) * (q[0] - p0[0]), p0[1] + (2 / 3) * (q[1] - p0[1])]
      out.push({ p, in: [p[0] + (2 / 3) * (q[0] - p[0]), p[1] + (2 / 3) * (q[1] - p[1])] })
    }
  }
  const first = out[0], end = out.at(-1)
  if (closed && out.length > 1 && end.p[0] === first.p[0] && end.p[1] === first.p[1]) { first.in = end.in; out.pop() }
  return { closed, list: out.map((v) => ({ p: map(v.p), in: v.in && map(v.in), out: v.out && map(v.out) })) }
}

let shapeId = 1000
const nodeIds = new Map()
const idOf = (key) => {
  if (!nodeIds.has(key)) nodeIds.set(key, 10 + nodeIds.size)
  return `0:${nodeIds.get(key)}`
}

function paintMarkup(paint) {
  let markup = ''
  if (paint.fill) markup += `<Fill name="fill"><SolidColor colorValue="${argb(paint.fill)}" name="color"/></Fill>`
  if (paint.stroke) {
    const dash = paint.dash ? `<DashPath name="dashes"><Dash length="${n(paint.dash[0] * S)}" name="on"/><Dash length="${n(paint.dash[1] * S)}" name="off"/></DashPath>` : ''
    markup += `<Stroke name="stroke" thickness="${n(paint.w * S)}" cap="round" join="round"><SolidColor colorValue="${argb(paint.stroke)}" name="color"/>${dash}</Stroke>`
  }
  return markup
}

// Children are listed back-to-front like SVG; Rive paints first-declared on top.
function emit(item, parentPivot) {
  const rel = ([x, y]) => [(x - parentPivot[0]) * S, (y - parentPivot[1]) * S]
  if (item.kind === 'node') {
    const [x, y] = rel(item.pivot), b = item.base
    const attrs = [`x="${n(x)}"`, `y="${n(y)}"`]
    if (b.rot) attrs.push(`rotation="${n(b.rot * DEG)}"`)
    if (b.s !== undefined) attrs.push(`scaleX="${n(b.s)}" scaleY="${n(b.s)}"`)
    if (b.op !== undefined) attrs.push(`opacity="${b.op}"`)
    return `<Node name="${item.key}" id="${idOf(item.key)}" ${attrs.join(' ')}>${[...item.children].reverse().map((c) => emit(c, item.pivot)).join('')}</Node>`
  }
  const op = item.paint.op !== undefined ? ` opacity="${item.paint.op}"` : ''
  if (item.kind === 'ellipse') {
    const [x, y] = rel(item.c)
    return `<Shape name="${item.name}" id="0:${shapeId++}" x="${n(x)}" y="${n(y)}"${op}><Ellipse width="${n(item.rx * 2 * S)}" height="${n(item.ry * 2 * S)}" originX="0.5" originY="0.5" name="geometry"/>${paintMarkup(item.paint)}</Shape>`
  }
  // Paths are emitted in the parent's space; `at` (+ mirror) places local part art.
  const local = item.at
    ? ([x, y]) => rel([item.at[0] + (item.mirror ? -x : x), item.at[1] + y])
    : rel
  let place = '', map = local
  if (item.spin) {
    const [cx, cy, deg] = item.spin, [px, py] = rel([cx, cy])
    place = ` x="${n(px)}" y="${n(py)}" rotation="${n(deg * DEG)}"`
    map = ([x, y]) => [(x - cx) * S, (y - cy) * S]
  }
  const { closed, list } = vertices(item.d, map)
  const handle = (v, h, prefix) => h
    ? `${prefix}Rotation="${n(Math.atan2(h[1] - v.p[1], h[0] - v.p[0]))}" ${prefix}Distance="${n(Math.hypot(h[0] - v.p[0], h[1] - v.p[1]))}"`
    : `${prefix}Distance="0"`
  const verts = list.map((v) => `<CubicDetachedVertex x="${n(v.p[0])}" y="${n(v.p[1])}" ${handle(v, v.in, 'in')} ${handle(v, v.out, 'out')}/>`).join('')
  return `<Shape name="${item.name}" id="0:${shapeId++}"${place}${op}><PointsPath isClosed="${closed}" isClockwise="true" name="geometry">${verts}</PointsPath>${paintMarkup(item.paint)}</Shape>`
}

// Node registry with rest values, for motion keys.
const nodes = new Map()
;(function index(items, parentPivot) {
  for (const item of items) if (item.kind === 'node') {
    const [x, y] = [(item.pivot[0] - parentPivot[0]) * S, (item.pivot[1] - parentPivot[1]) * S]
    nodes.set(item.key, { x, y, rot: item.base.rot ?? 0, s: item.base.s ?? 1, op: item.base.op ?? 1 })
    index(item.children, item.pivot)
  }
})(art, [ORIGIN[0] - 256 / S, ORIGIN[1] - 256 / S])

// ---------- motion ----------
// Keep this order: enum IDs are the v0.2 control contract; new values are appended only.
// v0.6 (MB-818) appends, in this order: drowsy, wake, giggle, tickled, dangle, nod, stretch, look_around, scratch, point.
const behaviors = ['idle', 'curious', 'listening', 'thinking', 'gentle', 'explaining', 'light_success', 'celebrate_soft', 'celebrate_hero', 'rest', 'sad', 'happy', 'sleep', 'speaking',
  'drowsy', 'wake', 'giggle', 'tickled', 'dangle', 'nod', 'stretch', 'look_around', 'scratch', 'point',
  'pilot', 'pilot_wave', 'hop_down', 'wave',
  'spin', 'dance', 'clap', 'thumbs_up', 'fist_pump', 'sit_hug', 'hang', 'pop_up',
  'moonwalk', 'kpop_cheer']
// v0.7 (MB-894) appends, in this order: pilot, pilot_wave, hop_down, wave (ids 24-27).
// v0.8 (MB-896) appends, in this order: spin, dance, clap, thumbs_up, fist_pump, sit_hug, hang, pop_up (ids 28-35). `sit_hug` and `hang` are host-set loops.
// v0.9 appends, in this order: moonwalk, kpop_cheer (ids 36-37), both one-shots. It also reworks happy (a true loop now), celebrate_soft, celebrate_hero, dance and clap.
// One-shots start with `playOnce` and write `idle` when done. `dangle`, `pilot` and `pilot_wave` are host-set loops.
const finite = new Set(['light_success', 'celebrate_soft', 'celebrate_hero', 'drowsy', 'wake', 'giggle', 'tickled', 'nod', 'stretch', 'look_around', 'scratch', 'point', 'hop_down', 'wave', 'spin', 'dance', 'clap', 'thumbs_up', 'fist_pump', 'pop_up', 'moonwalk', 'kpop_cheer'])
const tiered = new Set(['celebrate_soft', 'celebrate_hero'])
const ids = { vm: 3000, instance: 3001, behavior: 3010, attention: 3011, tier: 3012, reduced: 3013, visible: 3014, play: 3015, dock: 3016, machine: 3100 }
// Tier enum lives above the 38 behavior values (3401…3438, clear of 3450 and 3460); the v0.5 ids 3420…3423 would collide.
const TIER_ENUM = 3460
const id = (number) => `0:${number}`
const enumValue = (name) => 3401 + behaviors.indexOf(name)
const allStates = [...behaviors, 'hidden', 'return_to_dock']
// The Face layer mirrors the Behavior graph with 0 ms switches so eye/brow/mouth
// variants swap cleanly instead of cross-fading into a ghosted double face.
const stateId = (name, face) => (face ? 3600 : 3200) + allStates.indexOf(name)
const animationId = (name, face) => (face ? 3700 : 3300) + allStates.indexOf(name)
// Spec: blend 200–300 ms; sad arrives slower (600 ms) so it never feels abrupt.
const blendInto = (name) => (name === 'sad' ? 600 : 260)

function condition(property, type, key, literal, op = 'equal') {
  return `<TransitionViewModelCondition opValue="${op}"><TransitionPropertyViewModelComparator><BindableProperty${type}><DataBindContext sourcePathIds="${id(ids.vm)}-${id(property)}" propertyKey="${key}"/></BindableProperty${type}></TransitionPropertyViewModelComparator><TransitionValue${type}Comparator${literal === undefined ? '' : ` value="${literal}"`}/></TransitionViewModelCondition>`
}
const bool = (property, value) => condition(property, 'Boolean', 634, value)
const behavior = (name) => condition(ids.behavior, 'Enum', 637, id(enumValue(name)))
const trigger = (property) => condition(property, 'Trigger', 686)
const tier = (index) => condition(ids.tier, 'Enum', 637, id(TIER_ENUM + 1 + index))
const permitted = () => bool(ids.visible, true) + bool(ids.reduced, false)
const writeEnum = (property, value) => `<ListenerViewModelChange><BindablePropertyEnum propertyValue="${id(value)}"><DataBindContext sourcePathIds="${id(ids.vm)}-${id(property)}" propertyKey="637" direction="true"/></BindablePropertyEnum></ListenerViewModelChange>`

function outgoing(name, face = false) {
  const route = (target, conditions = '', duration = 260, extra = '') => `<StateTransition stateToId="${id(stateId(target, face))}" duration="${face ? 0 : duration}" enableEarlyExit="true" ${extra}>${conditions}</StateTransition>`
  let result = ''
  if (name !== 'hidden') result += route('hidden', bool(ids.visible, false), 0)
  if (name !== 'rest') {
    result += route('rest', bool(ids.visible, true) + bool(ids.reduced, true), 0)
    result += route('rest', bool(ids.visible, true) + behavior('rest'), 200)
  }
  // Transitions are tried in order and the hidden/rest routes above come first, so every later route may skip
  // visible/reduced checks, except in hidden/rest themselves (they have no route to themselves).
  const ok = name === 'hidden' || name === 'rest' ? permitted() : ''
  if (name !== 'return_to_dock') result += route('return_to_dock', permitted() + trigger(ids.dock), 220)
  if (finite.has(name)) return result + route('return_to_dock', '', 220, 'enableExitTime="true" exitTimeIsPercetange="true" exitTime="100"')
  // Explicit one-shots first: transitions are tried in order, so a tier route below never needs to rule them out.
  for (const target of finite) result += route(target, ok + behavior(target) + trigger(ids.play), 100)
  for (const target of behaviors) {
    if (target === name || target === 'rest') continue
    if (!finite.has(target)) result += route(target, ok + behavior(target), blendInto(target))
    else if (tiered.has(target)) result += route(target, ok + condition(ids.behavior, 'Enum', 637, id(enumValue('rest')), 'notEqual') + tier(target === 'celebrate_soft' ? 1 : 2) + trigger(ids.play), 100)
  }
  // A consumed one-shot cannot resume after hide/reduced motion: recover to idle.
  if (name === 'hidden' || name === 'rest') {
    for (const target of finite) result += route('return_to_dock', permitted() + behavior(target), 0)
  }
  return result
}

// Pose channels, in design units: rot (deg), dx/dy (canvas units), s/sx/sy, op.
// leafL/leafR also accept `lift` (deg; positive raises the leaf tip on both sides).
const F = (...pairs) => pairs
const hold = (v) => [[0, v]]
const face = (spec) => {
  const pick = { eye: 'open', eyeL: undefined, eyeR: undefined, brow: 'neutral', browL: undefined, browR: undefined, mouth: 'smile', lid: undefined, ...spec }
  const pose = {}
  for (const side of ['L', 'R']) {
    const eyeName = pick[`eye${side}`] ?? pick.eye
    for (const v of [...Object.keys(eyeVariants), 'happy']) pose[`eye${side}_${v}.op`] = hold(v === eyeName ? 1 : 0)
    const browName = pick[`brow${side}`] ?? pick.brow
    for (const v of Object.keys(browPaths)) pose[`brow${side}_${v}.op`] = hold(v === browName ? 1 : 0)
  }
  for (const v of Object.keys(mouthShapes)) pose[`mouth_${v}.op`] = hold(v === pick.mouth ? 1 : 0)
  pose['lidSoft.op'] = hold(pick.lid === 'soft' ? 1 : 0)
  pose['lidSad.op'] = hold(pick.lid === 'sad' ? 1 : 0)
  pose['lidBlink.op'] = hold(pick.lid === 'blink' ? 1 : 0)
  pose['lidHalfL.op'] = hold(pick.halfL ? 1 : 0)
  pose['lidHalfR.op'] = hold(pick.halfR ? 1 : 0)
  return pose
}
const glowScale = (r) => r / 34
const glowOp = (o) => o / 0.5
const lift = (side, frames) => ({ [`leaf${side}.rot`]: frames.map(([f, deg, m]) => [f, side === 'L' ? deg : -deg, m]) })
const leaves = (frames) => ({ ...lift('L', frames), ...lift('R', frames) })
const arms = (l, r) => ({ ...(l && { 'armL.rot': l }), ...(r && { 'armR.rot': r }) })

// Voice-call reply: the `explaining` pose with a talking mouth. Mouth shapes switch on a 1-frame
// step (not audio-synced): 12 shapes x 8 frames (~133 ms) = 1.6 s, then `smile` holds 0.4 s.
const SPEAK_MOUTH = ['talk', 'open', 'talk', 'rest', 'open', 'smile', 'talk', 'o', 'talk', 'open', 'talk', 'rest']
const SPEAK_FRAMES = 8
const SPEAK_TALK = SPEAK_MOUTH.length * SPEAK_FRAMES
const SPEAK_END = SPEAK_TALK + 24
// Shapes the cycle never shows keep the single hold key from `face()` (smaller asset).
const speakMouth = Object.fromEntries([...new Set(SPEAK_MOUTH)].map((shape) => {
  const at = (frame) => ((frame >= SPEAK_TALK ? shape === 'smile' : SPEAK_MOUTH[Math.floor(frame / SPEAK_FRAMES)] === shape) ? 1 : 0)
  const flips = SPEAK_MOUTH.flatMap((_, i) => [(i + 1) * SPEAK_FRAMES - 1, (i + 1) * SPEAK_FRAMES]).filter((f) => at(f) !== at(f - 1) || at(f + 1) !== at(f))
  const frames = [...new Set([0, ...flips, SPEAK_END])]
  return [`mouth_${shape}.op`, frames.map((f) => [f, at(Math.min(f, SPEAK_END - 1))])]
}))
const happyFace = face({ eye: 'happy', brow: 'raised', mouth: 'open' })
// Face variants stepped over time: segs = [[startFrame, faceSpec], ...]; each switch flips over one frame.
const faceSeq = (segs) => {
  const poses = segs.map(([frame, spec]) => [frame, face(spec)])
  return Object.fromEntries(Object.keys(poses[0][1]).map((channel) => [channel, poses.reduce((keys, [frame, pose]) => {
    const value = pose[channel][0][1]
    if (!keys.length) return [[frame, value]]
    return value === keys.at(-1)[1] ? keys : [...keys, [frame - 1, keys.at(-1)[1]], [frame, value]]
  }, [])]))
}
// Wiggle around `base`: rest -> base+amp, base-amp ... -> rest at `total`. Periods are multiples of 4 frames.
const osc = (rest, base, amp, period, cycles, total, lead = 0) => {
  const out = lead ? [[0, rest], [lead, rest]] : [[0, rest]]
  for (let c = 0; c < cycles; c++) out.push([lead + c * period + period / 4, base + amp], [lead + c * period + (3 * period) / 4, base - amp])
  out.push([total, rest])
  return out
}
const WAVE_ARM = -150 // raised hand beside and above the head (deg)
const PILOT_ARM = 38 // arms rest on the cockpit rim (deg)
const hop = (peak, period, cycles, total) => osc(0, -peak / 2, peak / 2, period, cycles, total)
// v0.8 (MB-896). Fakes a turn about the vertical axis: scaleX = cos(angle) with an eased angle; linear keys every 4 frames keep it smooth, and it never quite reaches 0.
const spinX = (from, length, turns) => Array.from({ length: length / 4 + 1 }, (_, i) => {
  const t = (i * 4) / length, c = Math.cos(2 * Math.PI * turns * t * t * (3 - 2 * t))
  return [from + i * 4, Math.abs(c) < 0.1 ? (c < 0 ? -0.1 : 0.1) : n(c), 'lin']
})
// v0.9. rep(from, count, period, pattern): the keys of `pattern` ([offset, value[, 'lin']] pairs, or a function of the repeat index) laid down `count` times, `period` frames apart.
const rep = (from, count, period, pattern) => Array.from({ length: count }, (_, i) => (typeof pattern === 'function' ? pattern(i) : pattern).map(([o, v, m]) => [from + i * period + o, v, m])).flat()
// Both arms on one curve, the right one mirrored.
const bothArms = (frames) => arms(frames, frames.map(([f, v, m]) => [f, -v, m]))
// Moonwalk: eight 0.5 s steps from frame 36. On each step one foot is flat and slides back (+6 to -6) while the other is up on its toe and comes forward.
const MW_FROM = 36, MW_STEP = 30, MW_STEPS = 8, MW_END = MW_FROM + MW_STEP * MW_STEPS
const mwFootV09 = (side) => { // v0.9 helper, unused since v0.10
  const name = side === 'L' ? 'foot_left' : 'foot_right'
  const up = (i) => (side === 'L') === (i % 2 === 1)
  const settle = side === 'L' ? 10 : -10
  return {
    [`${name}.dx`]: F([0, 0], ...rep(MW_FROM, MW_STEPS, MW_STEP, (i) => [[0, up(i) ? -6 : 6, 'lin']]), [MW_END, up(MW_STEPS) ? -6 : 6], [288, 0], [372, 0]),
    [`${name}.dy`]: F([0, 0], ...rep(MW_FROM, MW_STEPS, MW_STEP, (i) => (up(i) ? [[0, 0], [5, -4], [25, -3]] : [[0, 0]])), [MW_END, 0], [300, 0], [318, 4], [356, 4], [372, 0]),
    [`${name}.rot`]: F([0, 0], ...rep(MW_FROM, MW_STEPS, MW_STEP, (i) => (up(i) ? [[0, 0], [5, -26], [25, -26]] : [[0, 0]])), [MW_END, 0], [300, 0], [318, settle], [356, settle], [372, 0]),
  }
}
// ---------- v0.10: anime pose-to-pose toolkit ----------
// Spacing curves. `back` overshoots past the target then settles (snap into a pose).
const EASE = { lin: (t) => t, io: (t) => t * t * (3 - 2 * t), out: (t) => 1 - (1 - t) ** 3, in: (t) => t ** 3, back: (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2 }
// tr: a pose-to-pose track sampled on 2s. keys = [[frame, value, ease]]; `ease` shapes the segment that arrives at that key,
// and 'hold' snaps at it (the previous value is held to the frame before: an anime cut, no in-between).
const tr = (keys, step) => {
  const out = [[keys[0][0], keys[0][1], 'lin']]
  for (let k = 1; k < keys.length; k++) {
    const [f, v, e = 'io'] = keys[k], [f0, v0] = keys[k - 1]
    if (f <= f0) continue // a pattern repeated end-to-start repeats its join key
    if (e === 'hold') { if (f - 1 > f0) out.push([f - 1, v0, 'lin']) } else if (v !== v0) {
      const st = step ?? (f - f0 > 18 ? 3 : 2)
      for (let x = f0 + st; x < f; x += st) out.push([x, n(v0 + (v - v0) * EASE[e]((x - f0) / (f - f0))), 'lin'])
    }
    out.push([f, v, 'lin'])
  }
  return out
}
// fnt: sample a function of the frame every `step` frames over [a, b] (procedural cycles such as the moonwalk feet).
const fnt = (a, b, fn, step = 3) => {
  const out = []
  for (let x = a; x < b; x += step) out.push([x, n(fn(x)), 'lin'])
  out.push([b, n(fn(b)), 'lin'])
  return out
}
// cat: join segments in frame order; a key at or before the previous key's frame is dropped.
const cat = (...segs) => {
  const out = []
  for (const k of segs.flat()) if (!out.length || k[0] > out.at(-1)[0]) out.push(k)
  return out
}
// at: read a sampled track at any frame (linear between its keys).
const at = (track, f) => {
  if (f <= track[0][0]) return track[0][1]
  for (let i = 1; i < track.length; i++) if (f <= track[i][0]) {
    const [f0, v0] = track[i - 1], [f1, v1] = track[i]
    return v0 + ((v1 - v0) * (f - f0)) / (f1 - f0)
  }
  return track.at(-1)[1]
}
// plus: sum of two linear tracks on the union of their key frames.
const plus = (a, b) => [...new Set([...a, ...b].map(([f]) => f))].sort((x, y) => x - y).map((f) => [f, n(at(a, f) + at(b, f)), 'lin'])
const map = (track, fn) => track.map(([f, v, m]) => [f, n(fn(v, f)), m])
// flick: an on/off boil (anime FX redrawn every few frames), hold-stepped.
const flick = (a, b, period, on = 1, off = 0, phase = 0) => {
  const out = [[0, off, 'hold']]
  for (let x = a, i = phase; x < b; x += period, i++) out.push([x, i % 2 ? off : on, 'hold'])
  out.push([b, off, 'hold'])
  return out.filter((k, i, all) => !i || k[0] > all[i - 1][0])
}
// Raised arms leave the shoulder and sit beside the head (as v0.9 does): derive x/y offsets from the arm angle.
const upAngle = (rot, side) => { const r = ((((side === 'L' ? rot : -rot) + 180) % 360) + 360) % 360 - 180; return r }
const raiseOffset = (rot, side) => {
  const k = Math.min(1, Math.max(0, (upAngle(rot, side) - 70) / 80))
  return side === 'L' ? [-22 * k, -28 * k] : [22 * k, -28 * k]
}
const RAISED = 125
// The value a track plays at frame f: the key's own interpolation to the next key ('hold', 'lin', else the cubic ease keys() writes).
const easeY = (x) => {
  // cubic-bezier(0.33, 0, 0.2, 1): solve x(t) = x by bisection, return y(t).
  const bx = (t) => 3 * (1 - t) ** 2 * t * 0.33 + 3 * (1 - t) * t ** 2 * 0.2 + t ** 3
  const by = (t) => 3 * (1 - t) * t ** 2 + t ** 3
  let lo = 0, hi = 1
  for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (bx(mid) < x) lo = mid; else hi = mid }
  return by((lo + hi) / 2)
}
const trackAt = (track, f) => {
  const next = track.findIndex(([ff]) => ff > f)
  if (next === -1) return track.at(-1)[1]
  if (next === 0) return track[0][1]
  const [f0, v0, mode] = track[next - 1], [f1, v1] = track[next]
  if (mode === 'hold') return v0
  const x = (f - f0) / (f1 - f0)
  return v0 + (v1 - v0) * (mode === 'lin' ? x : easeY(x))
}
// extra ={ dx, dy } tracks added on top of the raise offset (hands at the mouth, eyes, head).
const armSet = (side, rot, sy, fist, extra = {}) => {
  const out = {}
  const dx = map(rot, (v) => raiseOffset(v, side)[0]), dy = map(rot, (v) => raiseOffset(v, side)[1])
  Object.assign(out, { [`arm${side}.rot`]: rot, [`arm${side}.dx`]: extra.dx ? plus(dx, extra.dx) : dx, [`arm${side}.dy`]: extra.dy ? plus(dy, extra.dy) : dy, ...(sy && { [`arm${side}.sy`]: sy }) })
  // The behind-head copy sits further out and is 15% longer, so the forearm and hand clear the head's outline instead of a stub showing.
  const dxBack = map(rot, (v) => raiseOffset(v, side)[0] * 1.4)
  Object.assign(out, { [`arm${side}b.rot`]: rot, [`arm${side}b.dx`]: extra.dx ? plus(dxBack, extra.dx) : dxBack, [`arm${side}b.dy`]: extra.dy ? plus(dy, extra.dy) : dy,
    [`arm${side}b.sy`]: sy ? map(sy, (v) => v * 1.15) : [[0, 1.15, 'lin']] })
  // Visibility flips (hold keys) on the frame where the interpolated arm crosses RAISED. v0.11: sampled every frame on the
  // curve the runtime plays, not only at keys: a raised key followed by a low one used to keep the behind-head copy until the
  // low key, so the falling arm showed as a stub beside the body (owner report 2026-11-30, the declined-booking pop_up).
  const flips = []
  for (let f = 0; f <= rot.at(-1)[0]; f++) {
    const up = upAngle(trackAt(rot, f), side) > RAISED ? 1 : 0
    if (!flips.length || flips.at(-1)[1] !== up) flips.push([f, up, 'hold'])
  }
  if (flips[0][0] !== 0) flips.unshift([0, 0, 'hold'])
  out[`arm${side}b.op`] = flips
  // The behind-head copy is hidden while the arm is down: keep only its keys around the raised spans (size).
  const shown = (f) => f !== undefined && (flips.filter(([ff]) => ff <= f).at(-1)?.[1] ?? 0) === 1
  for (const ch of ['rot', 'dx', 'dy', 'sy']) {
    const track = out[`arm${side}b.${ch}`]
    if (track) out[`arm${side}b.${ch}`] = track.filter(([f], i) => !i || i === track.length - 1 || shown(f) || shown(track[i - 1][0]) || shown(track[i + 1]?.[0]))
  }
  out[`arm${side}.op`] = flips.map(([f, up]) => [f, 1 - up, 'hold'])
  if (fist) { out[`fist${side}.op`] = fist; out[`fist${side}b.op`] = fist }
  return out
}

// ---------- v0.10 MOONWALK, 408 frames (6.8 s) ----------
// Beat sheet: 0-18 glance + smirk, 18-44 anticipation step forward and 3/4 turn (head leads, body follows, sprout drags),
// 44-284 eight glide steps of 30 frames (toe foot planted while the flat foot slides back), 284-298 unwind + wind-up,
// 298-326 travelling double spin back to centre (back view hides the face), 326-350 toe-stand snap with wobble and sweat,
// 340 wink + emphasis marks, 350-384 moving hold, 384-408 settle with overlap.
const MW_A = 44, MW_B = 284, MW_T = 30, MW_X0 = 34, MW_X1 = -58
const mwPhase = (x) => (x - MW_A) / MW_T
const mwX = (x) => MW_X0 + ((MW_X1 - MW_X0) * (x - MW_A)) / (MW_B - MW_A)
const MW_HALF = (MW_X0 - MW_X1) / 16 // the toe foot is planted in the world, so it drifts forward by the body's travel per step
const bump = (q, c, w) => Math.exp(-(((q - c) / w) ** 2))
const near = (p) => p - Math.round(p)
// Heel roll of the toe foot: rise fast, moving hold, then the heel snaps down at the end of the step.
const roll = (p) => (p < 0.22 ? EASE.out(p / 0.22) : p < 0.8 ? 1 - 0.1 * Math.sin(((p - 0.22) / 0.58) * Math.PI) : 1 - EASE.in((p - 0.8) / 0.2))
const PROFILE_FOOT = { L: 14, R: -12 } // in 3/4 view the feet line up, one in front of the other
const mwUp = (side, x) => (Math.floor(mwPhase(x) - 1e-9) + (side === 'L' ? 0 : 1)) % 2 === 0
const mwFrac = (x) => { const p = mwPhase(x); const f = p - Math.floor(p - 1e-9); return Math.min(1, f) }
const mwFootDx = (side, x) => PROFILE_FOOT[side] + (mwUp(side, x) ? -MW_HALF + 2 * MW_HALF * mwFrac(x) : MW_HALF - 2 * MW_HALF * mwFrac(x))
const mwFootRot = (side, x) => (mwUp(side, x) ? 36 * roll(mwFrac(x)) : 0)
const mwFootDy = (side, x) => -17 * Math.sin(mwFootRot(side, x) * DEG) // keep the toe on the floor while the heel rises
const mwSwing = (x) => Math.sin(Math.PI * mwPhase(x))
const mwArmR = (x) => -24 - 26 * mwSwing(x)
const mwArmL = (x) => 10 + 20 * mwSwing(x)
const mwBob = (x, lag = 0) => bump(near(mwPhase(x - lag)), 0.03, 0.09)
const mwLeaf = (x) => 10 + 9 * Math.sin(2 * Math.PI * mwPhase(x - 6))
const SPIN_A = 298, SPIN_B = 326
const spinCos = (x) => Math.cos(4 * Math.PI * EASE.io(Math.min(1, Math.max(0, (x - SPIN_A) / (SPIN_B - SPIN_A)))))
const mwFeet = (side) => {
  const name = side === 'L' ? 'foot_left' : 'foot_right'
  return {
    [`${name}.dx`]: cat(tr([[0, 0], [18, side === 'L' ? -2 : 2], [30, PROFILE_FOOT[side] + 3, 'out'], [MW_A, n(mwFootDx(side, MW_A))]]), fnt(MW_A, MW_B, (x) => mwFootDx(side, x)),
      tr([[MW_B, n(mwFootDx(side, MW_B))], [296, 0, 'io'], [326, 0], [408, 0]])),
    [`${name}.dy`]: cat(tr([[0, 0], [22, 0], [28, side === 'R' ? -6 : 0, 'out'], [36, 0, 'in'], [MW_A, n(mwFootDy(side, MW_A))]]), fnt(MW_A, MW_B, (x) => mwFootDy(side, x)),
      tr([[MW_B, 0], [304, side === 'L' ? -5 : 0, 'out'], [312, 0, 'in'], [326, 0], [330, 6, 'out'], [384, 6], [396, 0, 'io'], [408, 0]])),
    [`${name}.rot`]: cat(tr([[0, 0], [MW_A, n(mwFootRot(side, MW_A))]]), fnt(MW_A, MW_B, (x) => mwFootRot(side, x)), tr([[MW_B, 0], [326, 0], [408, 0]])),
    [`toe_${side === 'L' ? 'left' : 'right'}.rot`]: cat(tr([[0, 0], [MW_A, n(-mwFootRot(side, MW_A))]]), fnt(MW_A, MW_B, (x) => -mwFootRot(side, x)), tr([[MW_B, 0], [326, 0], [408, 0]])),
    // Tiptoe in front view: the foot narrows and stands on its point.
    [`${name}.sx`]: tr([[0, 1], [326, 1], [330, 0.62, 'out'], [384, 0.64], [396, 1, 'back'], [408, 1]]),
    [`${name}.sy`]: tr([[0, 1], [326, 1], [330, 1.3, 'out'], [384, 1.28], [396, 1, 'io'], [408, 1]]),
  }
}
const mwBodyDx = cat(tr([[0, 0], [18, -4, 'io'], [40, MW_X0, 'out'], [MW_A, MW_X0]]), fnt(MW_A, MW_B, mwX), tr([[MW_B, MW_X1], [296, MW_X1 + 10, 'io'], [324, 0, 'io'], [408, 0]]))
const mwBodyDy = cat(tr([[0, 0], [12, 2.5, 'io'], [18, 2], [26, -4, 'out'], [34, 0.5, 'in'], [MW_A, 0]]), fnt(MW_A, MW_B, (x) => 1.8 * mwBob(x)),
  tr([[MW_B, 0], [296, 2, 'io'], [304, -6, 'out'], [320, -5], [326, -7], [330, -9.5, 'out'], [336, -6.5], [342, -7.6], [350, -7], [384, -7.4], [394, 1, 'in'], [400, -0.6], [408, 0]]))
const mwFaceSeq = faceSeq([
  [0, {}], [8, { eye: 'side', mouth: 'smirk' }], [24, { eye: 'side', lid: 'soft', brow: 'low', mouth: 'smirk' }],
  [134, { eye: 'side', lid: 'soft', browL: 'low', browR: 'raised', mouth: 'smirk' }], [164, { eye: 'side', lid: 'soft', brow: 'low', mouth: 'o' }],
  [182, { eye: 'side', lid: 'soft', brow: 'low', mouth: 'smirk' }], [224, { eye: 'focus', brow: 'raised', mouth: 'smirk' }], [254, { eye: 'side', lid: 'soft', brow: 'low', mouth: 'smirk' }],
  [284, { eye: 'squeeze', brow: 'low', mouth: 'wavy' }], [298, { eye: 'wide', brow: 'raised', mouth: 'o' }], [326, { eye: 'dot', brow: 'high', mouth: 'wavy' }],
  [340, { eyeL: 'happy', eyeR: 'sparkle', browL: 'neutral', browR: 'raised', mouth: 'smirk' }], [352, { eyeL: 'happy', eyeR: 'sparkle', brow: 'raised', mouth: 'big' }],
  [386, { eye: 'happy', brow: 'raised', mouth: 'smile' }], [398, {}],
])
// The 3/4 feet sit behind the body; during the glide the upper body rides 7 units higher so the heel-toe work stays visible.
const mwLift = tr([[0, 0], [24, 0], [40, -10, 'out'], [MW_B, -10], [296, 0, 'io'], [408, 0]])
const withLift = (set) => Object.fromEntries(Object.entries(set).map(([k, v]) => [k, k.endsWith('.dy') ? plus(v, mwLift) : v]))
const MOONWALK = [408, false, {
  'body.dy': mwLift,
  ...mwFaceSeq,
  'mam.dx': mwBodyDx, 'shadow.dx': mwBodyDx,
  'mam.dy': mwBodyDy,
  'mam.sy': cat(tr([[0, 1], [12, 0.93, 'io'], [18, 0.94], [26, 1.05, 'out'], [34, 0.98], [MW_A, 1]]), fnt(MW_A, MW_B, (x) => 1 - 0.035 * mwBob(x) + 0.012 * bump(near(mwPhase(x)), 0.35, 0.15)),
    tr([[MW_B, 1], [296, 0.9, 'io'], [302, 1.08, 'out'], [322, 1.02], [326, 1.1, 'out'], [332, 0.97], [338, 1.03], [346, 1], [384, 1.01], [392, 0.94, 'in'], [400, 1.02], [408, 1]])),
  'mam.sx': cat(tr([[0, 1], [12, 1.05, 'io'], [18, 1.04], [26, 0.96, 'out'], [34, 1.01], [MW_A, 1]]), fnt(MW_A, MW_B, (x) => 1 + 0.025 * mwBob(x)),
    tr([[MW_B, 1], [292, 1.06, 'io'], [SPIN_A, 1]]), fnt(SPIN_A, SPIN_B, (x) => { const c = spinCos(x); return Math.abs(c) < 0.1 ? (c < 0 ? -0.1 : 0.1) : c }),
    tr([[SPIN_B, 1], [328, 0.94, 'out'], [334, 1.02], [340, 1], [392, 1.05, 'in'], [400, 0.99], [408, 1]])),
  'mam.rot': cat(tr([[0, 0], [18, -2], [30, 4, 'out'], [MW_A, 2]]), fnt(MW_A, MW_B, (x) => 2 + 1.4 * mwSwing(x)),
    tr([[MW_B, 2], [296, -7, 'io'], [302, 3, 'out'], [322, 0], [326, 0], [330, 3.2, 'out'], [334, -2.6], [338, 1.6], [342, -0.6], [348, 0], [408, 0]])),
  'shadow.sx': cat(tr([[0, 1], [MW_A, 0.9]]), fnt(MW_A, MW_B, (x) => 0.9 + 0.03 * mwBob(x)), tr([[MW_B, 0.9], [296, 1.05], [304, 0.86, 'out'], [326, 0.9], [330, 0.78, 'out'], [384, 0.8], [394, 1.08, 'in'], [402, 0.98], [408, 1]])),
  // 3/4 turn: the face plate slides toward the facing side and narrows; head leads, body follows 4 frames later.
  'head.sx': tr([[0, 1], [18, 1.03], [30, 0.88, 'out'], [38, 0.91], [MW_A, 0.9], [MW_B, 0.9], [296, 1, 'io'], [408, 1]]),
  'facePlate.dx': tr([[0, 0], [18, 0], [22, -3, 'io'], [32, 20, 'out'], [38, 16], [MW_A, 17], [MW_B, 17], [296, 0, 'io'], [408, 0]]),
  'facePlate.sx': tr([[0, 1], [18, 1], [22, 1.03], [32, 0.82, 'out'], [MW_A, 0.84], [MW_B, 0.84], [296, 1, 'io'], [408, 1]]),
  // Back view during the spin: the face disappears whenever Mầm faces away.
  'facePlate.op': cat([[0, 1, 'hold'], [SPIN_A, 1, 'hold']], fnt(SPIN_A, SPIN_B, (x) => (spinCos(x) < -0.05 ? 0 : 1)).map(([f, v]) => [f, v, 'hold']), [[SPIN_B, 1, 'hold'], [408, 1, 'hold']]),
  'body.sx': tr([[0, 1], [22, 1], [36, 0.84, 'out'], [MW_A, 0.86], [MW_B, 0.86], [296, 1, 'io'], [408, 1]]),
  'belly.dx': tr([[0, 0], [22, 0], [24, -2], [36, 12, 'out'], [MW_A, 11], [MW_B, 11], [296, 0, 'io'], [408, 0]]),
  'belly.sx': tr([[0, 1], [22, 1], [36, 0.78, 'out'], [MW_A, 0.78], [MW_B, 0.78], [296, 1, 'io'], [408, 1]]),
  'head.rot': cat(tr([[0, 0], [10, -5, 'io'], [18, -6], [30, 6, 'out'], [38, 2], [MW_A, n(3 + 4 * mwBob(MW_A, 4))]]), fnt(MW_A, MW_B, (x) => 3 + 4 * mwBob(x, 4) - 1.5 * mwSwing(x)),
    tr([[MW_B, 3], [296, -6, 'io'], [304, 4, 'out'], [322, -2], [326, 0], [336, 9, 'back'], [384, 11], [394, -3, 'in'], [401, 1.5], [408, 0]])),
  'head.dy': plus(cat(tr([[0, 0], [14, 1.5], [28, -2, 'out'], [MW_A, 0]]), fnt(MW_A, MW_B, (x) => 2.4 * mwBob(x, 4)), tr([[MW_B, 0], [298, 2], [304, -2, 'out'], [326, 0], [330, 2, 'out'], [336, -1], [342, 0], [408, 0]])), mwLift),
  ...mwFeet('L'), ...mwFeet('R'),
  ...withLift(armSet('R', cat(tr([[0, -18], [18, -32, 'io'], [30, -6, 'out'], [MW_A, n(mwArmR(MW_A))]]), fnt(MW_A, MW_B, mwArmR),
    tr([[MW_B, n(mwArmR(MW_B))], [296, -10, 'io'], [304, -82, 'out'], [322, -70], [326, -80], [334, -138, 'back'], [384, -136], [396, -8, 'in'], [402, -24], [408, -18]])),
  tr([[0, 1], [30, 0.86], [MW_B, 0.86], [296, 0.84], [304, 1.12, 'out'], [326, 1.05], [334, 1.1, 'out'], [384, 1.08], [396, 1], [408, 1]]))),
  ...withLift(armSet('L', cat(tr([[0, 18], [18, 30, 'io'], [30, 6, 'out'], [MW_A, n(mwArmL(MW_A))]]), fnt(MW_A, MW_B, mwArmL),
    tr([[MW_B, n(mwArmL(MW_B))], [296, 10, 'io'], [304, 82, 'out'], [322, 70], [326, 72], [334, 40, 'back'], [384, 42], [396, 10, 'in'], [402, 22], [408, 18]])),
  tr([[0, 1], [30, 0.86], [MW_B, 0.86], [296, 0.84], [304, 1.12, 'out'], [326, 1.05], [334, 0.82, 'out'], [384, 0.82], [396, 1], [408, 1]]))),
  'armL.sx': tr([[0, 1], [22, 1], [36, 0.8, 'out'], [MW_B, 0.8], [296, 1, 'io'], [408, 1]]),
  'armR.sx': tr([[0, 1], [408, 1]]),
  ...lift('L', cat(tr([[0, 0], [18, -6, 'io'], [30, 22, 'out'], [40, 6], [MW_A, n(mwLeaf(MW_A))]]), fnt(MW_A, MW_B, mwLeaf), tr([[MW_B, n(mwLeaf(MW_B))], [296, -6, 'io'], [306, 32, 'out'], [322, 26], [330, -8, 'in'], [338, 16, 'out'], [346, 6], [384, 10], [394, -6, 'in'], [402, 4], [408, 0]]))),
  ...lift('R', cat(tr([[0, 0], [18, -6, 'io'], [30, 22, 'out'], [40, 6], [MW_A, n(mwLeaf(MW_A + 15))]]), fnt(MW_A, MW_B, (x) => mwLeaf(x + 15)), tr([[MW_B, n(mwLeaf(MW_B + 15))], [296, -6, 'io'], [306, 32, 'out'], [322, 26], [330, -8, 'in'], [338, 16, 'out'], [346, 6], [384, 10], [394, -6, 'in'], [402, 4], [408, 0]]))),
  'sprout.rot': cat(tr([[0, 0], [18, 4, 'io'], [28, -10, 'out'], [38, 7], [MW_A, 5]]), fnt(MW_A, MW_B, (x) => 5 + 3 * Math.sin(2 * Math.PI * mwPhase(x - 8))),
    tr([[MW_B, 5], [296, -6, 'io'], [306, 9, 'out'], [322, -4], [330, 6, 'out'], [338, -3], [346, 1], [384, 2], [394, -6, 'in'], [402, 3], [408, 0]])),
  // FX: speed lines boil behind the glide, a dust puff kicks off each slide, swooshes during the spin, sweat on the wobble, marks on the wink.
  'fxSpeedH.op': tr([[0, 0], [MW_A, 0], [60, 0.9, 'out'], [270, 0.9], [MW_B, 0, 'in'], [408, 0]]),
  'speedA.op': flick(MW_A, MW_B, 4), 'speedB.op': flick(MW_A, MW_B, 4, 1, 0, 1),
  'dustL.op': cat([[0, 0, 'lin']], fnt(MW_A, MW_B, (x) => { const p = mwFrac(x); return p < 0.04 ? 0 : 0.8 * Math.max(0, 1 - p / 0.45) }), [[MW_B + 2, 0, 'lin'], [408, 0, 'lin']]),
  'dustL.s': cat([[0, 1, 'lin']], fnt(MW_A, MW_B, (x) => 0.45 + 1.1 * mwFrac(x)), [[MW_B + 2, 1, 'lin'], [408, 1, 'lin']]),
  'dustL.dx': cat([[0, 0, 'lin']], fnt(MW_A, MW_B, (x) => 14 + 8 * mwFrac(x)), [[MW_B + 2, 0, 'lin'], [408, 0, 'lin']]),
  'fxSwoosh.op': cat([[0, 0, 'hold']], flick(300, 324, 4, 1, 0.35).slice(1, -1), [[324, 0, 'hold'], [408, 0, 'hold']]),
  'smear.op': cat([[0, 0, 'hold'], [302, 0.7, 'hold'], [306, 0, 'hold'], [312, 0.6, 'hold'], [316, 0, 'hold'], [408, 0, 'hold']]),
  'smear.sx': hold(1.7), 'smear.sy': hold(0.8),
  'fxSweat.op': [[0, 0, 'hold'], [328, 1, 'hold'], [342, 0.6, 'lin'], [348, 0, 'hold'], [408, 0, 'hold']],
  'fxSweat.dy': tr([[0, 0], [328, 0], [346, 9, 'in'], [348, 0, 'hold'], [408, 0]]),
  'fxEmph.op': [[0, 0, 'hold'], [340, 1, 'hold'], [372, 1, 'lin'], [380, 0, 'hold'], [408, 0, 'hold']],
  'fxEmph.s': tr([[0, 0.4], [340, 0.4], [346, 1.18, 'out'], [352, 1], [408, 1]]),
  'fxHappy.op': tr([[0, 0], [338, 0], [344, 1, 'out'], [378, 1], [388, 0], [408, 0]]),
  'fxSparkle.op': tr([[0, 0], [340, 0], [346, 1, 'out'], [376, 1], [388, 0], [408, 0]]), 'fxSparkle.s': tr([[0, 0.7], [340, 0.7], [348, 1.1, 'out'], [360, 0.98], [376, 1.04], [408, 1.1]]),
  'glow.s': tr([[0, glowScale(20)], [326, glowScale(20)], [342, glowScale(28), 'out'], [364, glowScale(25)], [384, glowScale(27)], [408, glowScale(20)]]),
  'glow.op': tr([[0, glowOp(0.22)], [326, glowOp(0.22)], [342, glowOp(0.45), 'out'], [384, glowOp(0.38)], [408, glowOp(0.22)]]),
  'cheeks.op': tr([[0, 0.75], [338, 0.75], [346, 1, 'out'], [384, 1], [408, 0.75]]),
}]

// ---------- v0.10 CHEER (slot `kpop_cheer`), 228 frames (3.8 s) ----------
// Beat sheet: 0-10 startle (dot eyes, "!" marks, leaves pop), 10-34 anticipation crouch with an energy tremble, 36 launch (stretch,
// smear, speed lines, dust), 44-78 airborne hang with sparkle eyes and fists, 78-92 fall, 92 impact (squash, spikes, dust both sides),
// 96-120 overshoot bounce and settle, 126-176 double fist pump (right, then both), 180-212 happy wiggle, 212-228 settle to idle.
const chDy = tr([[0, 0], [6, -3, 'out'], [10, 0, 'in'], [34, 0], [36, -5, 'lin'], [40, -16, 'out'], [48, -26, 'out'], [58, -27, 'out'], [70, -28], [78, -26, 'in'],
  [86, -16, 'in'], [92, 0, 'in'], [96, 1], [102, -9, 'out'], [110, 0, 'in'], [126, 0], [130, 2], [134, -6, 'out'], [142, 0, 'in'], [154, 2], [158, -12, 'out'], [170, 0, 'in'],
  [182, 0], [186, -3, 'out'], [190, 0, 'in'], [194, -3, 'out'], [198, 0, 'in'], [202, -2, 'out'], [206, 0, 'in'], [228, 0]])
const chSy = tr([[0, 1], [6, 1.05, 'out'], [10, 1], [24, 0.8, 'out'], [34, 0.78], [36, 1.13, 'hold'], [40, 1.1], [48, 0.97, 'out'], [56, 1.03], [64, 1], [78, 1], [88, 1.1, 'in'],
  [92, 0.7, 'hold'], [96, 0.74], [102, 1.1, 'out'], [108, 0.95], [114, 1.03], [120, 1], [126, 0.92], [134, 1.08, 'out'], [142, 0.96], [150, 1], [154, 0.9], [158, 1.12, 'out'],
  [168, 0.97], [178, 1], [184, 0.96], [188, 1.03], [192, 0.96], [196, 1.03], [200, 0.97], [206, 1.02], [214, 1], [228, 1]])
const chArmL = tr([[0, 18], [6, 40, 'out'], [10, 30], [24, 58, 'out'], [34, 62], [36, 150, 'hold'], [44, 160, 'out'], [58, 150], [76, 142], [88, 112, 'in'], [92, 70, 'in'],
  [96, 50], [104, 84, 'out'], [114, 60], [126, 40], [150, 40], [154, 30], [158, 166, 'hold'], [164, 158], [178, 152], [186, 124], [194, 154], [202, 118], [210, 40, 'in'],
  [216, 8, 'in'], [222, 24], [228, 18]])
const chArmR = cat(map(chArmL.filter(([f]) => f <= 120), (v) => -v), tr([[120, n(-at(chArmL, 120))], [126, -22], [132, -14, 'in'], [134, -170, 'hold'], [142, -160],
  [150, -40, 'in'], [154, -30], [158, -166, 'hold'], [164, -158], [178, -152], [186, -154], [194, -124], [202, -150], [210, -40, 'in'], [216, -8, 'in'], [222, -24], [228, -18]]))
const chArmSy = (pump) => tr([[0, 1], [24, 0.9, 'out'], [34, 0.9], [36, 1.42, 'hold'], [40, 1.2], [48, 1.15], [88, 1.1], [92, 1], [126, 0.85], ...(pump ? [[134, 1.45, 'hold'], [138, 1.22], [150, 0.9]] : [[150, 0.9]]),
  [154, 0.85], [158, 1.45, 'hold'], [162, 1.22], [178, 1.15], [210, 1], [228, 1]])
const chFaceSeq = faceSeq([
  [0, { eye: 'dot', brow: 'high', mouth: 'o' }], [10, { eye: 'squeeze', brow: 'low', mouth: 'wavy' }], [36, { eye: 'wide', brow: 'high', mouth: 'shout' }],
  [46, { eye: 'sparkle', brow: 'high', mouth: 'big' }], [80, { eye: 'wide', brow: 'raised', mouth: 'o' }], [92, { eye: 'squeeze', brow: 'low', mouth: 'big' }],
  [100, { eye: 'happy', brow: 'raised', mouth: 'big' }], [124, { eye: 'focus', brow: 'low', mouth: 'wavy' }], [134, { eye: 'squeeze', brow: 'high', mouth: 'shout' }],
  [148, { eye: 'focus', brow: 'low', mouth: 'smirk' }], [158, { eye: 'sparkle', brow: 'high', mouth: 'shout' }], [182, { eye: 'happy', brow: 'raised', mouth: 'big' }],
  [212, { eye: 'happy', brow: 'raised', mouth: 'smile' }], [222, {}],
])
const groundDust = (side) => {
  const name = side === 'L' ? 'dustL' : 'dustR', out = side === 'L' ? -1 : 1
  return {
    [`${name}.op`]: [[0, 0, 'hold'], [36, 0.9, 'lin'], [52, 0, 'hold'], [92, 1, 'lin'], [114, 0, 'hold'], [228, 0, 'hold']],
    [`${name}.s`]: tr([[0, 1], [36, 0.4, 'hold'], [52, 1.2, 'out'], [92, 0.5, 'hold'], [114, 1.45, 'out'], [228, 1]]),
    [`${name}.dx`]: tr([[0, 0], [36, 0, 'hold'], [52, 10 * out, 'out'], [92, 4 * out, 'hold'], [114, 22 * out, 'out'], [228, 0]]),
    // Dust lives inside `mam`; cancel the jump so it stays on the floor.
    [`${name}.dy`]: cat(fnt(0, 56, (x) => -at(chDy, x)), tr([[56, n(-at(chDy, 56))], [92, 0, 'hold'], [114, -4, 'out'], [228, 0]])),
  }
}
const CHEER = [228, false, {
  ...chFaceSeq,
  'mam.dy': chDy, 'mam.sy': chSy, 'mam.sx': map(chSy, (v) => v ** -0.6),
  'mam.dx': [[0, 0, 'hold'], [24, 0.8, 'hold'], [26, -0.8, 'hold'], [28, 0.8, 'hold'], [30, -0.8, 'hold'], [32, 0.8, 'hold'], [34, 0, 'hold'], [228, 0, 'hold']],
  'shadow.dx': hold(0),
  'shadow.sx': cat(map(chDy.filter(([f]) => f < 92), (v) => 1 + 0.009 * v), tr([[92, 1.3, 'hold'], [100, 1.06], [108, 1], [228, 1]])),
  'mam.rot': tr([[0, 0], [24, 0], [40, -4], [58, 6, 'io'], [76, -3], [92, 0], [126, 0], [134, -3], [142, 5, 'out'], [150, 0], [158, -6, 'out'], [178, 0],
    [186, 5], [194, -5], [202, 4], [210, -2], [218, 0], [228, 0]]),
  'head.dy': tr([[0, 0], [6, -1.5], [24, 4, 'out'], [34, 4], [40, 5], [48, -3, 'out'], [58, 0], [92, 0], [98, 5, 'out'], [106, -2], [114, 0], [134, 0], [138, 3, 'out'], [144, 0],
    [158, 0], [162, 3, 'out'], [168, 0], [228, 0]]),
  'head.rot': tr([[0, 0], [6, -4], [24, 0], [58, -6], [76, 4], [92, 0], [100, -5], [110, 3], [120, 0], [134, -7, 'out'], [150, 0], [158, 6, 'out'], [178, 0], [186, -6],
    [194, 6], [202, -4], [210, 2], [218, 0], [228, 0]]),
  ...armSet('L', chArmL, chArmSy(false)), ...armSet('R', chArmR, chArmSy(true)),
  'fistL.op': [[0, 0, 'hold'], [36, 1, 'hold'], [92, 0, 'hold'], [158, 1, 'hold'], [210, 0, 'hold'], [228, 0, 'hold']],
  'fistR.op': [[0, 0, 'hold'], [36, 1, 'hold'], [92, 0, 'hold'], [126, 1, 'hold'], [210, 0, 'hold'], [228, 0, 'hold']],
  'foot_left.dy': tr([[0, 0], [36, 0], [44, -8, 'out'], [76, -6], [90, 0, 'in'], [228, 0]]),
  'foot_right.dy': tr([[0, 0], [36, 0], [44, -8, 'out'], [76, -6], [90, 0, 'in'], [228, 0]]),
  'foot_left.rot': tr([[0, 0], [36, 0], [44, -22, 'out'], [84, -12], [92, 0], [228, 0]]),
  'foot_right.rot': tr([[0, 0], [36, 0], [44, 22, 'out'], [84, 12], [92, 0], [228, 0]]),
  'foot_left.dx': tr([[0, 0], [92, 0], [94, -4, 'hold'], [104, 0], [228, 0]]),
  'foot_right.dx': tr([[0, 0], [92, 0], [94, 4, 'hold'], [104, 0], [228, 0]]),
  ...lift('L', tr([[0, 0], [6, 26, 'out'], [14, 6], [24, -14, 'out'], [34, -16], [36, -30, 'hold'], [46, -10], [58, 20, 'out'], [76, 34], [90, 40], [92, -24, 'hold'], [98, 30, 'out'],
    [106, -10], [114, 12], [122, -4], [130, 2], [134, 22, 'out'], [142, 4], [158, 30, 'out'], [166, 8], [186, 24], [194, 4], [202, 20], [210, 2], [220, 0], [228, 0]])),
  ...lift('R', tr([[0, 0], [6, 26, 'out'], [14, 6], [24, -14, 'out'], [34, -16], [36, -30, 'hold'], [46, -10], [58, 20, 'out'], [76, 34], [90, 40], [92, -24, 'hold'], [98, 30, 'out'],
    [106, -10], [114, 12], [122, -4], [130, 2], [134, 22, 'out'], [142, 4], [158, 30, 'out'], [166, 8], [186, 4], [194, 24], [202, 2], [210, 20], [220, 0], [228, 0]])),
  'sprout.rot': tr([[0, 0], [6, -4], [24, 2], [36, 0], [46, -6], [76, 6], [92, 0], [96, -8], [104, 6], [112, -3], [120, 0], [134, -6], [150, 0], [158, 6], [178, 0], [186, -5],
    [194, 5], [202, -4], [210, 2], [220, 0], [228, 0]]),
  'smear.op': [[0, 0, 'hold'], [36, 0.9, 'hold'], [40, 0.45, 'hold'], [42, 0, 'hold'], [228, 0, 'hold']],
  'smear.sy': hold(1.05), 'smear.dy': hold(-8),
  'fxSpeedV.op': tr([[0, 0], [38, 1, 'hold'], [50, 0.8], [58, 0, 'in'], [228, 0]]),
  ...groundDust('L'), ...groundDust('R'),
  'fxImpact.op': [[0, 0, 'hold'], [92, 1, 'hold'], [98, 0, 'hold'], [228, 0, 'hold']],
  'fxImpact.s': tr([[0, 0.8], [92, 0.8, 'hold'], [98, 1.2, 'out'], [228, 1]]),
  'fxEmph.op': [[0, 0, 'hold'], [2, 1, 'hold'], [12, 0, 'hold'], [134, 1, 'hold'], [146, 0, 'hold'], [158, 1, 'hold'], [174, 0, 'hold'], [228, 0, 'hold']],
  'fxEmph.s': tr([[0, 0.5], [6, 1.1, 'out'], [12, 1], [134, 0.5, 'hold'], [140, 1.18, 'out'], [146, 1], [158, 0.5, 'hold'], [164, 1.18, 'out'], [174, 1], [228, 1]]),
  'fxSparkle.op': [[0, 0, 'hold'], [46, 1, 'hold'], [80, 1, 'lin'], [88, 0, 'hold'], [182, 1, 'hold'], [206, 1, 'lin'], [214, 0, 'hold'], [228, 0, 'hold']],
  'fxSparkle.s': tr([[0, 0.7], [46, 0.7, 'hold'], [58, 1.12, 'out'], [80, 1], [182, 0.7, 'hold'], [192, 1.1, 'out'], [214, 1.05], [228, 1]]),
  'fxConfetti.op': tr([[0, 0], [50, 0], [54, 1, 'out'], [110, 1], [124, 0], [228, 0]]),
  'fxConfetti.dy': tr([[0, 0], [54, 14], [124, 44, 'lin'], [228, 0, 'hold']]),
  'glow.s': tr([[0, glowScale(20)], [36, glowScale(20)], [50, glowScale(27), 'out'], [80, glowScale(25)], [100, glowScale(22)], [158, glowScale(22)], [166, glowScale(30), 'out'], [214, glowScale(24)], [228, glowScale(20)]]),
  'glow.op': tr([[0, glowOp(0.22)], [36, glowOp(0.22)], [50, glowOp(0.5), 'out'], [100, glowOp(0.3)], [158, glowOp(0.3)], [166, glowOp(0.48), 'out'], [228, glowOp(0.22)]]),
  'cheeks.op': tr([[0, 0.75], [46, 1, 'out'], [120, 0.95], [184, 1], [228, 0.75]]),
  'fxHappy.op': tr([[0, 0], [182, 0], [188, 1, 'out'], [210, 1], [220, 0], [228, 0]]),
}]


// ---------- v0.10: anime re-animation of the looks the product uses most ----------
// Every one-shot follows the beat sheet (notice, anticipation, action, impact or peak, overshoot, settle, idle return) with expression
// changes inside the action and lagging secondary motion (head 2-6 frames, leaves 5-8, leaf tips automatic). Loops stay calm enough to sit
// beside reading text: breathing, sway and small gestures only. Comfort looks (gentle, sit_hug) carry no comedic FX.
// cyc: lay a key pattern ([offset, value, ease]) at each start frame.
const cyc = (starts, pattern) => starts.flatMap((o) => pattern.map(([f, v, e]) => [o + f, v, e]))
const mirror = (keys) => keys.map(([f, v, e]) => [f, -v, e])
// alt: values alternating a/b every `period` frames over [from, to) (anime shakes and flaps on 2s/4s).
const alt = (from, to, period, a, b, ease = 'io') => Array.from({ length: Math.ceil((to - from) / period) }, (_, i) => [from + i * period, i % 2 ? b : a, ease])
// Ground dust: each event [frame, length, spread] puffs both sides; `bodyDy` (a mam.dy track) is cancelled so the dust stays on the floor.
const dust = (events, bodyDy, end) => {
  const out = {}
  for (const side of ['L', 'R']) {
    const name = `dust${side}`, dir = side === 'L' ? -1 : 1
    const op = [[0, 0, 'hold']], sc = [[0, 1, 'hold']], dx = [[0, 0, 'hold']]
    for (const [f, len, spread] of events) {
      op.push([f, 0.95, 'lin'], [f + len, 0, 'hold'])
      sc.push([f, 0.45, 'lin'], [f + len, 1.35, 'hold'])
      dx.push([f, 0, 'lin'], [f + len, dir * spread, 'hold'])
    }
    Object.assign(out, { [`${name}.op`]: op, [`${name}.s`]: sc, [`${name}.dx`]: dx })
    if (bodyDy) out[`${name}.dy`] = fnt(0, end, (x) => -at(bodyDy, x), 3)
  }
  return out
}
// Turn about the vertical axis between frames a and b: scaleX = cos of an eased angle, and the face hides while she faces away.
const turn = (a, b, turns, end) => {
  const c = (x) => Math.cos(2 * Math.PI * turns * EASE.io(Math.min(1, Math.max(0, (x - a) / (b - a)))))
  return {
    'mam.sx': cat([[0, 1, 'lin'], [a, 1, 'lin']], fnt(a, b, (x) => (Math.abs(c(x)) < 0.1 ? (c(x) < 0 ? -0.1 : 0.1) : c(x)), 2), [[end, 1, 'lin']]),
    'facePlate.op': cat([[0, 1, 'hold'], [a, 1, 'hold']], fnt(a, b, (x) => (c(x) < -0.05 ? 0 : 1), 2).map(([f, v]) => [f, v, 'hold']), [[b, 1, 'hold'], [end, 1, 'hold']]),
  }
}
const pop = (frame, len, end) => [[0, 0, 'hold'], [frame, 1, 'hold'], [frame + len, 0, 'hold'], [end, 0, 'hold']]
const popScale = (frame, end) => tr([[0, 0.5], [frame, 0.5, 'hold'], [frame + 6, 1.16, 'out'], [frame + 12, 1], [end, 1]])

// Hero jump (micro tier, 118 frames < 2 s).
const heroDy = tr([[0, 0], [4, -1.5, 'out'], [8, 0, 'in'], [16, 0], [18, -4, 'lin'], [26, -12, 'out'], [36, -16, 'out'], [42, -14], [52, 0, 'in'],
  [55, 1], [60, -5, 'out'], [66, 0, 'in'], [72, 0], [76, -5, 'out'], [82, 0, 'in'], [88, 0], [92, -6, 'out'], [98, 0, 'in'], [118, 0]])
const heroSy = tr([[0, 1], [4, 1.03], [8, 1], [14, 0.84, 'out'], [16, 0.83], [18, 1.14, 'hold'], [22, 1.08], [30, 0.96, 'out'], [38, 0.98], [48, 1.06, 'in'],
  [52, 0.76, 'hold'], [55, 0.8], [60, 1.08, 'out'], [66, 0.96], [72, 1.02], [76, 1.05, 'out'], [82, 0.97], [92, 1.06, 'out'], [98, 0.97], [106, 1.01], [118, 1]])
const heroArm = tr([[0, 18], [4, 30], [14, 52, 'out'], [16, 54], [18, 150, 'hold'], [26, 160, 'out'], [36, 70, 'io'], [44, 72], [50, 120, 'out'], [52, 60, 'in'],
  [56, 48], [64, 70], [72, 40], [76, 162, 'hold'], [82, 150], [88, 60, 'in'], [92, 164, 'hold'], [98, 152], [104, 150], [112, 8, 'in'], [116, 22], [118, 18]])
// Drowsy and stretch share the slow yawn arms.
const softArmsUp = (a, peak, hold, down, end) => tr([[0, 18], [a, 18], [peak, 150, 'out'], [hold, 146], [down, 12, 'in'], [down + 6, 22], [end, 18]])

const V10 = {
  // Loop, 4 s: lean toward the speaker with the hand cupped behind the ear (behind-head arm), two cupping pulses, sound waves three times,
  // a small acknowledging smile and one lifted brow inside the loop. No jump.
  listening: [240, true, {
    ...faceSeq([[0, { eye: 'focus', brow: 'soft', mouth: 'rest' }], [96, { eye: 'focus', brow: 'soft', mouth: 'gentle' }], [150, { eye: 'focus', browL: 'soft', browR: 'raised', mouth: 'rest' }], [200, { eye: 'focus', brow: 'soft', mouth: 'rest' }]]),
    'mam.rot': tr([[0, -5], [60, -6], [120, -4.5], [180, -6], [240, -5]]),
    'head.rot': tr([[0, -4.5], [66, -7], [126, -3.5], [186, -7], [240, -4.5]]),
    'head.dy': tr([[0, 0], [120, -1], [240, 0]]), 'body.sy': tr([[0, 1], [120, 1.018], [240, 1]]),
    ...armSet('L', tr([[0, 140], [50, 140], [58, 147, 'out'], [66, 137], [74, 140], [170, 140], [178, 147, 'out'], [186, 137], [194, 140], [240, 140]])),
    'sprout.rot': tr([[0, -6], [70, -8], [130, -5], [190, -8], [240, -6]]),
    ...lift('L', tr([[0, 2], [80, 5], [160, 0], [240, 2]])), ...lift('R', tr([[0, 2], [40, 0], [120, 5], [240, 2]])),
    'glow.s': hold(glowScale(21)), 'glow.op': tr([[0, glowOp(0.28)], [120, glowOp(0.34)], [240, glowOp(0.28)]]), 'cheeks.op': hold(0.7),
    'wave1.op': tr(cyc([0, 80, 160], [[0, 0], [20, 1, 'out'], [56, 0], [80, 0]])), 'wave1.dx': fnt(0, 240, (x) => 3 - 6 * ((x % 80) / 80), 4),
    'wave2.op': tr(cyc([0, 80, 160], [[0, 0], [14, 0], [36, 1, 'out'], [70, 0], [80, 0]])), 'wave2.dx': fnt(0, 240, (x) => 3 - 6 * (((x + 66) % 80) / 80), 4),
  }],
  // 0.9 s acknowledgement: chin lifts (anticipation), a firm bow, a smaller second bow, settle; happy eyes and cheeks rise. No arms, no sparkle.
  nod: [54, false, {
    ...faceSeq([[0, {}], [4, { brow: 'raised', mouth: 'smile' }], [8, { eye: 'happy', brow: 'raised', mouth: 'smile' }], [40, { eye: 'happy', brow: 'soft', mouth: 'gentle' }], [48, {}]]),
    'head.dy': tr([[0, 0], [5, -1.5, 'out'], [11, 5, 'in'], [13, 4.6], [18, -1, 'out'], [25, 3.2, 'in'], [30, -0.5, 'out'], [36, 0.3], [54, 0]]),
    'head.sy': tr([[0, 1], [5, 1.02], [11, 0.94, 'in'], [18, 1.01, 'out'], [25, 0.96, 'in'], [30, 1], [54, 1]]),
    'head.rot': tr([[0, 0], [11, 2], [25, -1.5], [36, 0], [54, 0]]),
    'body.sy': tr([[0, 1], [13, 0.98], [18, 1.005], [27, 0.985], [34, 1], [54, 1]]),
    'sprout.rot': tr([[0, 0], [7, 3], [14, -6, 'out'], [21, 5], [28, -4], [34, 2], [42, -1], [54, 0]]),
    ...leaves(tr([[0, 0], [7, 4], [14, -8, 'out'], [21, 6], [28, -5], [36, 2], [54, 0]])),
    'cheeks.op': tr([[0, 0.75], [12, 0.95], [40, 0.95], [54, 0.75]]),
    'cheekL.s': tr([[0, 1], [12, 1.12, 'out'], [40, 1.05], [54, 1]]), 'cheekR.s': tr([[0, 1], [12, 1.12, 'out'], [40, 1.05], [54, 1]]),
    'glow.op': tr([[0, glowOp(0.22)], [14, glowOp(0.32)], [54, glowOp(0.22)]]),
  }],
  // Loop, 4 s, comfort: slow breath, arms folded, a slow sway with the head a beat behind, one slow calm blink and a soft smile. No FX.
  gentle: [240, true, {
    ...faceSeq([[0, { eye: 'soft', lid: 'soft', brow: 'soft', mouth: 'gentle' }], [150, { eye: 'none', lid: 'blink', brow: 'soft', mouth: 'gentle' }], [166, { eye: 'soft', lid: 'soft', brow: 'soft', mouth: 'smile' }], [200, { eye: 'soft', lid: 'soft', brow: 'soft', mouth: 'gentle' }]]),
    'body.sy': tr([[0, 1], [120, 1.02], [240, 1]]), 'body.sx': tr([[0, 1], [120, 0.995], [240, 1]]),
    'head.dy': tr([[0, 0], [130, -1.2], [240, 0]]),
    'mam.rot': tr([[0, 0], [60, 1.2], [180, -1.2], [240, 0]]), 'head.rot': tr([[0, 2], [70, 3.5], [190, -0.5], [240, 2]]),
    'armL.rot': tr([[0, -51], [120, -48], [240, -51]]), 'armR.rot': tr([[0, 51], [120, 48], [240, 51]]),
    ...lift('L', tr([[0, -6], [80, -3], [160, -8], [240, -6]])), ...lift('R', tr([[0, -6], [100, -8], [180, -3], [240, -6]])),
    'sprout.rot': tr([[0, 0], [90, 2], [200, -2], [240, 0]]),
    'glow.s': tr([[0, glowScale(23)], [120, glowScale(25)], [240, glowScale(23)]]), 'glow.op': hold(glowOp(0.3)),
    'cheeks.op': tr([[0, 0.95], [120, 1], [240, 0.95]]),
  }],
  // Loop, 4 s, comfort: seated rocking, a slow squeeze of the hug at the middle (arms and body widen, cheeks warm), toes wiggle once per side. No FX.
  sit_hug: [240, true, {
    ...faceSeq([[0, { eye: 'happy', brow: 'soft', mouth: 'gentle' }], [110, { eye: 'happy', brow: 'soft', mouth: 'smile' }], [170, { eye: 'happy', brow: 'soft', mouth: 'gentle' }]]),
    'body.sy': tr([[0, 0.85], [120, 0.87], [240, 0.85]]), 'body.sx': tr([[0, 1.08], [108, 1.08], [128, 1.1], [158, 1.08], [240, 1.08]]),
    'head.dy': tr([[0, 8], [120, 9], [240, 8]]), 'head.rot': tr([[0, 3], [66, 6], [126, 2], [186, 6], [240, 3]]),
    'mam.rot': tr([[0, -3], [60, 3], [120, -3], [180, 3], [240, -3]]),
    'foot_left.dx': hold(-14), 'foot_right.dx': hold(14), 'foot_left.rot': hold(-18), 'foot_right.rot': hold(18),
    'toe_left.rot': tr([[0, 0], [50, 0], [56, -14, 'out'], [64, 0], [70, -8], [78, 0], [240, 0]]), 'toe_right.rot': tr([[0, 0], [170, 0], [176, 14, 'out'], [184, 0], [190, 8], [198, 0], [240, 0]]),
    'armL.rot': hold(-100), 'armR.rot': hold(100), 'armL.dy': hold(16), 'armR.dy': hold(16),
    'armL.sy': tr([[0, 1.35], [108, 1.35], [128, 1.41], [158, 1.35], [240, 1.35]]), 'armR.sy': tr([[0, 1.35], [108, 1.35], [128, 1.41], [158, 1.35], [240, 1.35]]),
    'sprout.rot': tr([[0, -4], [66, -1], [126, -6], [186, -1], [240, -4]]), ...leaves(tr([[0, -8], [70, -5], [130, -10], [190, -5], [240, -8]])),
    'glow.s': hold(glowScale(22)), 'glow.op': tr([[0, glowOp(0.28)], [130, glowOp(0.36)], [240, glowOp(0.28)]]),
    'cheeks.op': hold(1), 'cheekL.s': tr([[0, 1], [120, 1.1], [160, 1.1], [240, 1]]), 'cheekR.s': tr([[0, 1], [120, 1.1], [160, 1.1], [240, 1]]), 'shadow.sx': hold(1.1),
  }],
  // 1.5 s: lean back and pull the arm in, snap it out (2-frame stretch), hit with a wink and emphasis marks, two pushes, return with overshoot.
  thumbs_up: [90, false, {
    ...faceSeq([[0, {}], [4, { eye: 'focus', brow: 'raised', mouth: 'rest' }], [16, { eyeL: 'happy', eyeR: 'sparkle', brow: 'raised', mouth: 'open' }], [34, { eyeL: 'happy', eyeR: 'open', brow: 'raised', mouth: 'smile' }],
      [46, { eyeL: 'happy', eyeR: 'sparkle', brow: 'raised', mouth: 'big' }], [66, { eye: 'happy', brow: 'raised', mouth: 'smile' }], [80, {}]]),
    'armR.rot': tr([[0, -18], [10, -6, 'io'], [16, -106, 'out'], [22, -98], [28, -102], [36, -95, 'out'], [42, -101], [50, -95, 'out'], [56, -100], [66, -100], [80, -10, 'in'], [86, -21], [90, -18]]),
    'armR.sy': tr([[0, 1], [10, 0.9], [12, 1.38, 'hold'], [16, 1.16], [66, 1.12], [80, 1], [90, 1]]),
    'armR.dx': tr([[0, 0], [10, -2], [16, 10, 'out'], [66, 10], [80, 0], [90, 0]]), 'armR.dy': tr([[0, 0], [16, -10, 'out'], [66, -10], [80, 0], [90, 0]]),
    'fistR.op': pop(10, 66, 90), 'thumbR.op': pop(10, 66, 90),
    'mam.rot': tr([[0, 0], [10, -2.5], [16, 4.5, 'out'], [24, 3], [66, 3], [80, -1], [90, 0]]),
    'head.rot': tr([[0, 0], [12, 2], [20, -6, 'out'], [28, -4], [66, -4], [82, 1], [90, 0]]),
    'mam.dy': tr([[0, 0], [10, 1.8], [16, -3, 'out'], [24, 0.5], [36, -1], [44, 0], [50, -1], [58, 0], [90, 0]]),
    'mam.sy': tr([[0, 1], [10, 0.95], [16, 1.05, 'out'], [24, 0.99], [34, 1], [90, 1]]),
    ...leaves(tr([[0, 0], [10, -6], [18, 16, 'out'], [26, 8], [36, 12], [50, 12], [66, 10], [78, -4], [90, 0]])),
    'cheeks.op': hold(0.95), 'fxEmph.op': pop(16, 24, 90), 'fxEmph.s': popScale(16, 90),
    'fxHappy.op': tr([[0, 0], [20, 1, 'out'], [62, 1], [72, 0], [90, 0]]),
  }],
  // Loop, 2 s: side sway on a 1 s period, a heel lift per side, leaves fluttering out of phase, eyes squinting in turn, a soft bounce on each beat. No jump.
  happy: [120, true, {
    ...faceSeq([[0, { eyeL: 'happy', eyeR: 'open', brow: 'raised', mouth: 'open' }], [30, { eye: 'happy', brow: 'raised', mouth: 'big' }], [60, { eyeL: 'open', eyeR: 'happy', brow: 'raised', mouth: 'open' }], [90, { eye: 'happy', brow: 'raised', mouth: 'big' }]]),
    'mam.rot': tr([[0, 0], [15, 3.5], [45, -3.5], [75, 3.5], [105, -3.5], [120, 0]]), 'mam.dx': tr([[0, 0], [15, 3], [45, -3], [75, 3], [105, -3], [120, 0]]),
    'mam.dy': cat(...[0, 30, 60, 90].map((o) => tr([[o, 0], [o + 8, 1.5, 'in'], [o + 16, -0.8, 'out'], [o + 30, 0]]))),
    'mam.sy': cat(...[0, 30, 60, 90].map((o) => tr([[o, 1], [o + 8, 0.972, 'in'], [o + 16, 1.018, 'out'], [o + 30, 1]]))),
    'head.rot': tr([[0, -1.5], [19, -5], [49, 5], [79, -5], [109, 5], [120, -1.5]]),
    'head.dy': cat(...[0, 30, 60, 90].map((o) => tr([[o, 0], [o + 10, 1], [o + 18, -0.6], [o + 30, 0]]))),
    'sprout.rot': tr([[0, 2], [21, -5], [51, 5], [81, -5], [111, 5], [120, 2]]),
    'foot_left.dy': cat(...[0, 60].map((o) => tr([[o, 0], [o + 6, -2.5, 'out'], [o + 20, -2.5], [o + 26, 0, 'in'], [o + 60, 0]]))),
    'foot_left.rot': cat(...[0, 60].map((o) => tr([[o, 0], [o + 6, -12, 'out'], [o + 20, -12], [o + 26, 0, 'in'], [o + 60, 0]]))),
    'toe_left.rot': cat(...[0, 60].map((o) => tr([[o, 0], [o + 6, 12, 'out'], [o + 20, 12], [o + 26, 0, 'in'], [o + 60, 0]]))),
    'foot_right.dy': cat([[0, 0, 'lin']], ...[30, 90].map((o) => tr([[o, 0], [o + 6, -2.5, 'out'], [o + 20, -2.5], [o + 26, 0, 'in']])), [[120, 0, 'lin']]),
    'foot_right.rot': cat([[0, 0, 'lin']], ...[30, 90].map((o) => tr([[o, 0], [o + 6, 12, 'out'], [o + 20, 12], [o + 26, 0, 'in']])), [[120, 0, 'lin']]),
    'toe_right.rot': cat([[0, 0, 'lin']], ...[30, 90].map((o) => tr([[o, 0], [o + 6, -12, 'out'], [o + 20, -12], [o + 26, 0, 'in']])), [[120, 0, 'lin']]),
    ...lift('L', tr([[0, 10], [15, 22], [30, 4], [45, 22], [60, 4], [75, 22], [90, 4], [105, 22], [120, 10]])),
    ...lift('R', tr([[0, 10], [15, 4], [30, 22], [45, 4], [60, 22], [75, 4], [90, 22], [105, 4], [120, 10]])),
    'armL.rot': tr([[0, 34], [15, 48], [45, 20], [75, 48], [105, 20], [120, 34]]), 'armR.rot': tr([[0, -34], [15, -20], [45, -48], [75, -20], [105, -48], [120, -34]]),
    'glow.s': hold(glowScale(26)), 'glow.op': hold(glowOp(0.38)), 'cheeks.op': hold(0.9),
    'cheekL.s': tr([[0, 1.1], [30, 1.06], [60, 1], [90, 1.06], [120, 1.1]]), 'cheekR.s': tr([[0, 1], [30, 1.06], [60, 1.1], [90, 1.06], [120, 1]]),
    'fxHappy.op': tr([[0, 0.6], [30, 1], [60, 0.6], [90, 1], [120, 0.6]]), 'fxHappy.s': tr([[0, 0.9], [30, 1.1], [60, 0.9], [90, 1.1], [120, 0.9]]),
  }],
  // 2.2 s: notice, arms open wide (anticipation), five claps that accelerate into a 2-frame contact hold with a body bounce and mouth flip,
  // the fifth bigger with emphasis marks, then the arms fling up behind the head and float down with overshoot.
  clap: [132, false, {
    ...faceSeq([[0, { eye: 'wide', brow: 'high', mouth: 'o' }], [12, { eye: 'happy', brow: 'raised', mouth: 'smile' }],
      ...[28, 44, 60, 76].flatMap((c) => [[c, { eye: 'happy', brow: 'raised', mouth: 'open' }], [c + 8, { eye: 'happy', brow: 'raised', mouth: 'o' }]]),
      [92, { eye: 'squeeze', brow: 'high', mouth: 'big' }], [100, { eye: 'sparkle', brow: 'high', mouth: 'big' }], [118, { eye: 'happy', brow: 'raised', mouth: 'smile' }], [128, {}]]),
    ...armSet('L', tr([[0, 18], [12, 26], [24, 72, 'out'], ...cyc([28, 44, 60, 76], [[0, -88, 'in'], [2, -88], [9, 46, 'out']]), [92, -88, 'in'], [94, -88], [104, 152, 'out'], [112, 144], [120, 6, 'in'], [126, 24], [132, 18]]),
      tr([[0, 1], [24, 1.2], [92, 1.22], [104, 1.25], [120, 1], [132, 1]]), null, { dx: tr([[0, 0], ...cyc([28, 44, 60, 76, 92], [[0, 5, 'in'], [2, 5], [9, 0, 'out']]), [132, 0]]) }),
    ...armSet('R', tr(mirror([[0, 18], [12, 26], [24, 72, 'out'], ...cyc([28, 44, 60, 76], [[0, -88, 'in'], [2, -88], [9, 46, 'out']]), [92, -88, 'in'], [94, -88], [104, 152, 'out'], [112, 144], [120, 6, 'in'], [126, 24], [132, 18]])),
      tr([[0, 1], [24, 1.2], [92, 1.22], [104, 1.25], [120, 1], [132, 1]]), null, { dx: tr([[0, 0], ...cyc([28, 44, 60, 76, 92], [[0, -5, 'in'], [2, -5], [9, 0, 'out']]), [132, 0]]) }),
    'mam.dy': tr([[0, 0], [6, -2, 'out'], [12, 0], [24, 1.5], ...cyc([28, 44, 60, 76], [[0, 2.2, 'in'], [8, -1, 'out']]), [92, 2.8, 'in'], [104, -4, 'out'], [114, 0.5], [122, 0], [132, 0]]),
    'mam.sy': tr([[0, 1], [6, 1.03], [12, 1], [24, 0.96], ...cyc([28, 44, 60, 76], [[0, 0.965, 'in'], [8, 1.02, 'out']]), [92, 0.95, 'in'], [104, 1.06, 'out'], [114, 0.98], [124, 1], [132, 1]]),
    'mam.rot': tr([[0, 0], [28, -2], [44, 2], [60, -2], [76, 2], [92, 0], [132, 0]]),
    'head.rot': tr([[0, 0], [30, -4], [46, 4], [62, -4], [78, 4], [94, 0], [104, -3], [118, 2], [132, 0]]),
    'head.dy': tr([[0, 0], ...cyc([28, 44, 60, 76, 92], [[2, 1.6, 'in'], [9, -0.5, 'out']]), [110, -2], [122, 0], [132, 0]]),
    ...leaves(tr([[0, 0], [6, 14, 'out'], [14, 4], [24, -4], ...cyc([28, 44, 60, 76], [[0, 11], [8, 4]]), [92, -6], [104, 28, 'out'], [116, 10], [124, 2], [132, 0]])),
    'cheeks.op': hold(0.95), ...['L', 'R'].reduce((o, side) => ({ ...o, [`cheek${side}.s`]: tr([[0, 1], ...cyc([28, 44, 60, 76, 92], [[2, 1.12, 'in'], [8, 1]]), [132, 1]]) }), {}),
    'fxEmph.op': pop(92, 16, 132), 'fxEmph.s': popScale(92, 132),
    'fxSparkle.op': tr([[0, 0], [96, 0], [102, 1, 'out'], [120, 1], [130, 0], [132, 0]]), 'fxSparkle.s': tr([[0, 0.7], [96, 0.7], [104, 1.1, 'out'], [132, 1.05]]),
    'fxHappy.op': tr([[0, 0], [22, 1, 'out'], [90, 1], [100, 0], [132, 0]]),
  }],
  // 2.5 s, soft: inhale, arms float up behind the head with sparkle eyes, one gentle turn (the face hides when she faces away), arms float down
  // past rest and back, warm cheeks. Confetti drifts; no impact FX.
  celebrate_soft: [150, false, {
    ...faceSeq([[0, { eye: 'soft', brow: 'soft', mouth: 'gentle' }], [18, { eye: 'happy', brow: 'raised', mouth: 'smile' }], [50, { eye: 'sparkle', brow: 'raised', mouth: 'open' }],
      [64, { eye: 'happy', brow: 'raised', mouth: 'open' }], [104, { eye: 'happy', brow: 'soft', mouth: 'gentle' }], [140, {}]]),
    ...turn(62, 102, 1, 150),
    'mam.dy': tr([[0, 0], [16, 0.8], [40, -2.5, 'out'], [70, -3.4], [100, -2.8], [120, 0.5, 'in'], [130, -0.3], [150, 0]]),
    'mam.sy': tr([[0, 1], [16, 0.98], [40, 1.03, 'out'], [100, 1.025], [120, 0.98], [132, 1.005], [150, 1]]),
    'mam.rot': tr([[0, 0], [30, -2], [60, 1.5], [104, -2], [124, 1], [150, 0]]),
    'shadow.sx': tr([[0, 1], [40, 0.94], [100, 0.93], [120, 1.01], [150, 1]]),
    'head.rot': tr([[0, 0], [20, 2], [44, -4], [66, 3], [106, -3], [126, 2], [150, 0]]), 'head.dy': tr([[0, 0], [18, 1], [44, -1], [104, -1], [124, 0.6], [150, 0]]),
    'sprout.rot': tr([[0, 0], [24, 3], [48, -4], [78, 5], [108, -4], [130, 2], [150, 0]]),
    ...leaves(tr([[0, 0], [16, -4], [40, 18, 'out'], [70, 28], [86, 20], [102, 28], [122, 6], [134, 10], [150, 0]])),
    ...armSet('L', tr([[0, 18], [16, 12], [46, 146, 'out'], [96, 140], [108, 144], [124, 8, 'io'], [134, 24], [150, 18]]), tr([[0, 1], [46, 1.15], [108, 1.15], [124, 1], [150, 1]])),
    ...armSet('R', tr(mirror([[0, 18], [16, 12], [46, 146, 'out'], [96, 140], [108, 144], [124, 8, 'io'], [134, 24], [150, 18]])), tr([[0, 1], [46, 1.15], [108, 1.15], [124, 1], [150, 1]])),
    'glow.s': tr([[0, glowScale(20)], [60, glowScale(28)], [150, glowScale(20)]]), 'glow.op': tr([[0, glowOp(0.22)], [60, glowOp(0.42)], [150, glowOp(0.22)]]),
    'cheeks.op': hold(0.95), 'cheekL.s': tr([[0, 1], [50, 1.1], [130, 1.08], [150, 1]]), 'cheekR.s': tr([[0, 1], [50, 1.1], [130, 1.08], [150, 1]]),
    'fxSparkle.op': tr([[0, 0], [30, 0.7], [56, 1], [84, 0.6], [110, 1], [140, 0], [150, 0]]), 'fxSparkle.s': tr([[0, 0.7], [30, 0.95], [150, 1.1]]),
    'fxConfetti.op': tr([[0, 0], [48, 0], [64, 0.85], [120, 0.85], [142, 0], [150, 0]]), 'fxConfetti.dy': tr([[0, 0], [48, 0], [64, 8], [142, 40, 'lin'], [150, 40]]),
    'fxConfetti.s': tr([[0, 0.9], [48, 0.9], [68, 1], [150, 1.06]]),
  }],
  // 1.97 s (micro): notice, crouch with a tremble, launch (stretch, smear, speed lines, dust), tuck jump with sparkle eyes, ring and confetti burst,
  // impact landing (hard cut to squash, spikes, dust), overshoot bounce, two fist pumps with emphasis marks, settle.
  celebrate_hero: [118, false, {
    ...faceSeq([[0, { eye: 'dot', brow: 'high', mouth: 'o' }], [6, { eye: 'squeeze', brow: 'low', mouth: 'wavy' }], [18, { eye: 'wide', brow: 'high', mouth: 'shout' }], [26, { eye: 'sparkle', brow: 'high', mouth: 'big' }],
      [44, { eye: 'wide', brow: 'raised', mouth: 'o' }], [52, { eye: 'squeeze', brow: 'low', mouth: 'big' }], [58, { eye: 'happy', brow: 'high', mouth: 'big' }],
      [76, { eye: 'squeeze', brow: 'high', mouth: 'shout' }], [84, { eye: 'happy', brow: 'high', mouth: 'big' }], [92, { eye: 'sparkle', brow: 'high', mouth: 'shout' }], [104, { eye: 'happy', brow: 'raised', mouth: 'open' }], [114, {}]]),
    'mam.dy': heroDy, 'mam.sy': heroSy, 'mam.sx': map(heroSy, (v) => v ** -0.6),
    'mam.dx': [[0, 0, 'hold'], ...alt(10, 16, 2, 0.7, -0.7, 'hold'), [16, 0, 'hold'], [118, 0, 'hold']],
    'mam.rot': tr([[0, 0], [16, 0], [26, -5], [36, 5], [44, -3], [52, 0], [72, 0], [76, 4, 'out'], [84, 0], [92, -4, 'out'], [100, 0], [118, 0]]),
    'shadow.sx': cat(map(heroDy.filter(([f]) => f < 52), (v) => 1 + 0.014 * v), tr([[52, 1.25, 'hold'], [58, 1.04], [64, 1], [118, 1]])),
    'head.dy': tr([[0, 0], [14, 3.5, 'out'], [18, 3.5], [22, -2, 'out'], [30, 0], [52, 0], [56, 5, 'out'], [62, -1.5], [68, 0], [76, 2], [80, -1], [118, 0]]),
    'head.rot': tr([[0, 0], [4, -3], [16, 0], [28, -3], [38, 4], [52, 0], [58, -4], [66, 2], [74, 0], [78, -5, 'out'], [88, 0], [94, 5, 'out'], [106, 0], [118, 0]]),
    ...armSet('L', heroArm, tr([[0, 1], [16, 0.9], [18, 1.4, 'hold'], [22, 1.18], [52, 1], [72, 0.9], [76, 1.42, 'hold'], [80, 1.2], [92, 1.42, 'hold'], [96, 1.2], [106, 1.15], [114, 1], [118, 1]]), [[0, 0, 'hold'], [18, 1, 'hold'], [36, 0, 'hold'], [76, 1, 'hold'], [108, 0, 'hold'], [118, 0, 'hold']]),
    ...armSet('R', mirror(heroArm), tr([[0, 1], [16, 0.9], [18, 1.4, 'hold'], [22, 1.18], [52, 1], [72, 0.9], [76, 1.42, 'hold'], [80, 1.2], [92, 1.42, 'hold'], [96, 1.2], [106, 1.15], [114, 1], [118, 1]]), [[0, 0, 'hold'], [18, 1, 'hold'], [36, 0, 'hold'], [76, 1, 'hold'], [108, 0, 'hold'], [118, 0, 'hold']]),
    'foot_left.dy': tr([[0, 0], [18, 0], [26, -10, 'out'], [40, -9], [50, 0, 'in'], [118, 0]]), 'foot_right.dy': tr([[0, 0], [18, 0], [26, -10, 'out'], [40, -9], [50, 0, 'in'], [118, 0]]),
    'foot_left.rot': tr([[0, 0], [18, 0], [26, 18, 'out'], [44, 12], [52, 0], [118, 0]]), 'foot_right.rot': tr([[0, 0], [18, 0], [26, -18, 'out'], [44, -12], [52, 0], [118, 0]]),
    'foot_left.dx': tr([[0, 0], [18, 0], [26, 6], [44, 6], [52, -3, 'hold'], [60, 0], [118, 0]]), 'foot_right.dx': tr([[0, 0], [18, 0], [26, -6], [44, -6], [52, 3, 'hold'], [60, 0], [118, 0]]),
    ...leaves(tr([[0, 0], [4, 20, 'out'], [10, -10], [16, -14], [18, -26, 'hold'], [28, 14, 'out'], [40, 30], [50, 36], [52, -20, 'hold'], [58, 26, 'out'], [66, -6], [72, 8], [78, 26, 'out'], [86, 8], [94, 28, 'out'], [102, 10], [110, 2], [118, 0]])),
    'sprout.rot': tr([[0, 0], [4, -4], [18, 0], [28, -6], [42, 6], [52, 0], [56, -8], [64, 5], [72, -2], [80, 4], [96, -4], [110, 0], [118, 0]]),
    'smear.op': [[0, 0, 'hold'], [18, 0.9, 'hold'], [21, 0.45, 'hold'], [23, 0, 'hold'], [118, 0, 'hold']], 'smear.sy': hold(1.05), 'smear.dy': hold(-8),
    'fxSpeedV.op': tr([[0, 0], [20, 1, 'hold'], [30, 0.7], [36, 0, 'in'], [118, 0]]),
    ...dust([[18, 14, 10], [52, 20, 20]], heroDy, 118),
    'fxImpact.op': pop(52, 6, 118), 'fxImpact.s': tr([[0, 0.8], [52, 0.8, 'hold'], [58, 1.2, 'out'], [118, 1]]),
    'fxEmph.op': [[0, 0, 'hold'], [1, 1, 'hold'], [8, 0, 'hold'], [76, 1, 'hold'], [86, 0, 'hold'], [92, 1, 'hold'], [104, 0, 'hold'], [118, 0, 'hold']],
    'fxEmph.s': tr([[0, 0.5], [6, 1.1, 'out'], [10, 1], [76, 0.5, 'hold'], [82, 1.16, 'out'], [92, 0.5, 'hold'], [98, 1.16, 'out'], [104, 1], [118, 1]]),
    'glow.s': tr([[0, glowScale(20)], [24, 0.85, 'out'], [44, 0.82], [76, 0.85], [100, 0.8], [118, glowScale(20)]]), 'glow.op': tr([[0, glowOp(0.22)], [24, 1, 'out'], [100, 0.9], [118, glowOp(0.22)]]),
    'orb.s': tr([[0, 1], [24, 1.2, 'out'], [36, 1.25], [52, 1], [76, 1.12, 'out'], [84, 1], [92, 1.12, 'out'], [100, 1], [118, 1]]), 'cheeks.op': hold(0.95),
    'fxRing.op': tr([[0, 0], [24, 0], [30, 1, 'out'], [52, 0.85], [70, 0], [118, 0]]), 'fxRing.s': tr([[0, 0.6], [24, 0.6], [40, 1, 'out'], [70, 1.08], [118, 1.08]]),
    'fxSparkle.op': [[0, 0, 'hold'], [26, 1, 'hold'], [100, 1, 'lin'], [112, 0, 'hold'], [118, 0, 'hold']], 'fxSparkle.s': tr([[0, 0.7], [26, 0.7, 'hold'], [36, 1.1, 'out'], [112, 1.12], [118, 1.12]]),
    'fxConfetti.op': tr([[0, 0], [26, 0], [30, 1, 'out'], [96, 1], [112, 0], [118, 0]]), 'fxConfetti.dy': tr([[0, 12], [30, 12], [112, 50, 'lin'], [118, 50]]), 'fxConfetti.s': tr([[0, 0.55], [26, 0.55], [38, 1, 'out'], [118, 1.1]]),
  }],
  // Loop, 3 s: three different gestures (present, a bigger point with a nod and high brows, two small taps) with an anticipation dip before
  // each, the head a beat behind and the tick marks pulsing on each gesture. Talking mouth throughout.
  explaining: [180, true, {
    ...faceSeq([[0, { brow: 'raised', mouth: 'talk' }], [70, { brow: 'high', mouth: 'talk' }], [100, { brow: 'raised', mouth: 'talk' }], [128, { eye: 'happy', brow: 'raised', mouth: 'talk' }], [142, { brow: 'raised', mouth: 'talk' }]]),
    'armR.rot': tr([[0, -108], [8, -100], [16, -120, 'out'], [24, -114], [44, -112], [58, -104], [66, -96], [74, -124, 'out'], [82, -118], [104, -116], [118, -106], [128, -114, 'out'], [136, -104], [144, -114, 'out'], [152, -106], [180, -108]]),
    'armR.sy': tr([[0, 1], [16, 1.12, 'out'], [58, 1], [74, 1.15, 'out'], [118, 1], [180, 1]]),
    'armL.rot': tr([[0, 18], [62, 18], [76, 34, 'out'], [110, 30], [124, 18], [180, 18]]),
    'mam.rot': tr([[0, 0], [16, 1.5], [58, 0], [74, 2], [118, 0], [140, 1], [180, 0]]),
    'head.rot': tr([[0, 0], [20, -3], [60, 0], [78, -4], [86, 1], [96, -2], [122, 0], [146, 2], [180, 0]]),
    'head.dy': tr([[0, 0], [78, 1.5], [86, -0.8], [96, 0], [180, 0]]), 'body.sy': tr([[0, 1], [90, 1.015], [180, 1]]),
    'sprout.rot': tr([[0, -3], [24, -5], [80, -1], [130, -4], [180, -3]]),
    ...leaves(tr([[0, 6], [20, 10], [48, 6], [78, 12], [100, 6], [130, 10], [150, 6], [180, 6]])),
    'glow.s': hold(glowScale(22)), 'glow.op': tr([[0, glowOp(0.26)], [20, glowOp(0.34)], [48, glowOp(0.26)], [78, glowOp(0.36)], [104, glowOp(0.26)], [180, glowOp(0.26)]]),
    'fxExplain.op': tr([[0, 0.35], [16, 1, 'out'], [40, 0.35], [74, 1, 'out'], [100, 0.35], [128, 0.9, 'out'], [144, 0.9], [160, 0.35], [180, 0.35]]),
  }],
  // 1.5 s (micro): pull the arm in, snap the point out (2-frame stretch, emphasis marks), the eyes and face plate turn toward it, two taps, return.
  point: [90, false, {
    ...faceSeq([[0, {}], [6, { eye: 'focus', brow: 'raised', mouth: 'rest' }], [14, { eye: 'side', brow: 'raised', mouth: 'open' }], [30, { eye: 'side', brow: 'raised', mouth: 'smile' }], [74, {}]]),
    'armR.rot': tr([[0, -18], [8, -4], [14, -98, 'out'], [18, -90], [22, -93], [34, -93], [38, -88, 'out'], [42, -93], [50, -93], [54, -88, 'out'], [58, -93], [72, -93], [84, -12, 'in'], [90, -18]]),
    'armR.sy': tr([[0, 1], [8, 0.9], [12, 1.4, 'hold'], [16, 1.22], [72, 1.18], [84, 1], [90, 1]]),
    'armR.dy': tr([[0, 0], [14, -10, 'out'], [72, -10], [86, 0], [90, 0]]), 'armR.dx': tr([[0, 0], [14, 4], [38, 7, 'out'], [42, 3], [54, 7, 'out'], [58, 3], [72, 2], [86, 0], [90, 0]]),
    'mam.rot': tr([[0, 0], [8, -3], [16, 6, 'out'], [24, 4.5], [72, 5], [86, -1], [90, 0]]), 'head.rot': tr([[0, 0], [10, -3], [20, 5, 'out'], [28, 3], [72, 3], [86, 0], [90, 0]]),
    'facePlate.dx': tr([[0, 0], [16, 5, 'out'], [72, 5], [86, 0], [90, 0]]), 'facePlate.sx': tr([[0, 1], [16, 0.95, 'out'], [72, 0.95], [86, 1], [90, 1]]),
    ...leaves(tr([[0, 0], [8, -6], [16, 14, 'out'], [26, 8], [72, 10], [86, -2], [90, 0]])),
    'fxExplain.op': tr([[0, 0], [14, 1, 'hold'], [72, 1], [84, 0], [90, 0]]), 'fxEmph.op': pop(14, 14, 90), 'fxEmph.s': popScale(14, 90), 'cheeks.op': hold(0.85),
  }],
  // 1.6 s (micro): dip, the arm whips up behind the head (2-frame stretch), four waves that drag the leaves, a sparkle wink on the third, return with overshoot.
  wave: [96, false, {
    ...faceSeq([[0, {}], [6, { eye: 'open', brow: 'raised', mouth: 'o' }], [16, { eye: 'happy', brow: 'raised', mouth: 'open' }], [48, { eyeL: 'happy', eyeR: 'sparkle', brow: 'raised', mouth: 'big' }], [64, { eye: 'happy', brow: 'raised', mouth: 'open' }], [84, {}]]),
    ...armSet('R', tr([[0, -18], [6, -10], [16, -162, 'out'], [20, -150], ...alt(22, 78, 7, -136, -164), [80, -150], [90, -12, 'in'], [96, -18]]), tr([[0, 1], [14, 1.32, 'hold'], [18, 1.2], [80, 1.2], [90, 1], [96, 1]])),
    'mam.rot': tr([[0, 0], [6, -2], [16, 4, 'out'], [80, 3], [90, -1], [96, 0]]),
    'head.rot': tr([[0, 0], [8, -2], [18, 4, 'out'], ...alt(26, 80, 14, 2, 5), [84, 3], [92, -1], [96, 0]]),
    'mam.dy': tr([[0, 0], [6, 1.5], [16, -2, 'out'], [24, 0], [96, 0]]), 'mam.sy': tr([[0, 1], [6, 0.96], [16, 1.04, 'out'], [26, 1], [96, 1]]),
    ...lift('L', tr([[0, 0], [6, -4], [18, 12, 'out'], ...alt(28, 80, 14, 6, 14), [84, 8], [96, 0]])), ...lift('R', tr([[0, 0], [6, -4], [18, 12, 'out'], ...alt(28, 80, 14, 14, 6), [84, 8], [96, 0]])),
    'sprout.rot': tr([[0, 0], [8, -3], [18, 5, 'out'], ...alt(28, 80, 14, -2, 4), [88, 0], [96, 0]]),
    'cheeks.op': tr([[0, 0.75], [16, 0.95], [80, 0.95], [96, 0.75]]),
  }],
  // 1 s (micro): shoulders scrunch up, a giggle shake on 2s, eyes flipping squeeze/happy, blush lines, then release.
  giggle: [60, false, {
    ...faceSeq([[0, { eye: 'happy', brow: 'raised', mouth: 'smile' }], [4, { eye: 'squeeze', brow: 'raised', mouth: 'open' }], [16, { eye: 'happy', brow: 'raised', mouth: 'big' }], [28, { eye: 'squeeze', brow: 'raised', mouth: 'open' }], [40, { eye: 'happy', brow: 'raised', mouth: 'big' }], [52, { eye: 'happy', brow: 'raised', mouth: 'smile' }]]),
    'body.sy': tr([[0, 1], [4, 0.95, 'out'], [46, 0.96], [54, 1.01], [60, 1]]), 'head.dy': tr([[0, 0], [4, 2, 'out'], [46, 2], [54, -0.5], [60, 0]]),
    'mam.rot': [[0, 0, 'lin'], ...alt(4, 48, 4, 3.5, -3.5, 'lin'), [52, 0, 'lin'], [60, 0, 'lin']],
    'mam.dy': tr([[0, 0], ...cyc([4, 16, 28, 40], [[0, 0], [4, -1.6, 'out'], [8, 0, 'in']]), [60, 0]]),
    'armL.rot': tr([[0, 18], [4, 8, 'out'], ...alt(8, 48, 4, 4, 12), [52, 22], [60, 18]]), 'armR.rot': tr([[0, -18], [4, -8, 'out'], ...alt(8, 48, 4, -12, -4), [52, -22], [60, -18]]),
    ...leaves(tr([[0, 0], ...alt(4, 48, 4, 10, 2), [54, 4], [60, 0]])),
    'cheeks.op': hold(1), 'cheekL.s': tr([[0, 1], [6, 1.14, 'out'], [48, 1.1], [60, 1]]), 'cheekR.s': tr([[0, 1], [6, 1.14, 'out'], [48, 1.1], [60, 1]]),
    'blush.op': tr([[0, 0], [6, 1, 'out'], [46, 1], [56, 0], [60, 0]]),
    'fxHappy.op': tr([[0, 0], [8, 1, 'out'], [44, 1], [56, 0], [60, 0]]),
  }],
  // 1.8 s (micro): startle (dot eyes, marks, flinch up), a wild laugh on 2s (squeeze/happy eyes, shout, flapping arms, jitter, a sweat drop
  // from laughing), then hiccup laughs and settle.
  tickled: [108, false, {
    ...faceSeq([[0, { eye: 'dot', brow: 'high', mouth: 'o' }], [8, { eye: 'squeeze', brow: 'high', mouth: 'shout' }], [20, { eye: 'happy', brow: 'high', mouth: 'big' }], [32, { eye: 'squeeze', brow: 'high', mouth: 'big' }],
      [44, { eye: 'happy', brow: 'high', mouth: 'shout' }], [56, { eye: 'squeeze', brow: 'high', mouth: 'big' }], [68, { eye: 'happy', brow: 'raised', mouth: 'big' }], [80, { eye: 'squeeze', brow: 'raised', mouth: 'open' }],
      [92, { eye: 'happy', brow: 'raised', mouth: 'open' }], [102, { eye: 'happy', brow: 'raised', mouth: 'smile' }]]),
    'mam.dy': tr([[0, 0], [4, -4, 'out'], [8, 0, 'in'], ...cyc([12, 24, 36, 48, 60, 72], [[0, 0], [4, -2.5, 'out'], [8, 0, 'in']]), [92, 0], [96, -1.5, 'out'], [100, 0, 'in'], [104, -0.8], [108, 0]]),
    'mam.sy': tr([[0, 1], [4, 1.06, 'out'], [8, 0.95], [12, 1], [84, 1], [108, 1]]),
    'mam.rot': [[0, 0, 'lin'], ...alt(8, 84, 4, 7, -7, 'lin'), [88, 2, 'lin'], [96, -2, 'lin'], [102, 1, 'lin'], [108, 0, 'lin']],
    'mam.dx': [[0, 0, 'lin'], ...alt(8, 84, 4, 2, -2, 'lin'), [90, 0, 'lin'], [108, 0, 'lin']],
    'armL.rot': tr([[0, 18], [4, 80, 'out'], ...alt(8, 84, 6, 100, 40), [92, 30], [100, 14], [108, 18]]), 'armR.rot': tr([[0, -18], [4, -80, 'out'], ...alt(8, 84, 6, -40, -100), [92, -30], [100, -14], [108, -18]]),
    ...leaves(tr([[0, 0], [4, 26, 'out'], ...alt(8, 84, 4, 24, 6), [92, 10], [100, 4], [108, 0]])),
    'sprout.rot': tr([[0, 0], ...alt(6, 84, 6, 6, -6), [96, 0], [108, 0]]),
    'cheeks.op': hold(1), 'blush.op': tr([[0, 0], [10, 1, 'out'], [92, 1], [104, 0], [108, 0]]), 'glow.op': hold(glowOp(0.36)),
    'fxEmph.op': pop(1, 8, 108), 'fxEmph.s': popScale(1, 108),
    'fxSweat.op': [[0, 0, 'hold'], [50, 1, 'hold'], [72, 1, 'lin'], [80, 0, 'hold'], [108, 0, 'hold']], 'fxSweat.dy': tr([[0, 0], [50, 0], [78, 9, 'in'], [80, 0, 'hold'], [108, 0]]),
    'fxHappy.op': tr([[0, 0], [10, 1, 'out'], [96, 1], [106, 0], [108, 0]]), 'fxHappy.s': tr([[0, 0.6], [20, 1.1], [108, 1]]),
  }],
  // 1.2 s (micro): starts crouched in the host's pot, trembles and squashes deeper, pops up (stretch cut, smear, speed lines), arms fly up
  // behind the head with sparkle eyes, lands back with overshoot.
  pop_up: [72, false, {
    ...faceSeq([[0, { brow: 'raised', mouth: 'gentle' }], [10, { eye: 'squeeze', brow: 'low', mouth: 'wavy' }], [22, { eye: 'wide', brow: 'high', mouth: 'shout' }], [28, { eye: 'sparkle', brow: 'high', mouth: 'big' }], [50, { eye: 'happy', brow: 'raised', mouth: 'open' }], [64, {}]]),
    'mam.dy': tr([[0, 18], [20, 18], [22, 16, 'lin'], [32, -10, 'out'], [42, 0, 'in'], [48, -3, 'out'], [54, 0.5], [60, 0], [72, 0]]),
    'mam.sy': tr([[0, 0.85], [12, 0.82], [20, 0.78, 'out'], [22, 1.18, 'hold'], [28, 1.08], [36, 0.98], [42, 0.92, 'in'], [48, 1.04, 'out'], [56, 0.99], [72, 1]]),
    'mam.sx': tr([[0, 1.05], [20, 1.12, 'out'], [22, 0.9, 'hold'], [28, 0.95], [36, 1.01], [42, 1.06, 'in'], [48, 0.98, 'out'], [72, 1]]),
    'mam.dx': [[0, 0, 'hold'], ...alt(10, 20, 2, 0.7, -0.7, 'hold'), [20, 0, 'hold'], [72, 0, 'hold']],
    'shadow.op': tr([[0, 0], [56, 0], [66, 1], [72, 1]]),
    ...armSet('L', tr([[0, 18], [20, 10], [22, 140, 'hold'], [30, 156, 'out'], [52, 146], [64, 10, 'in'], [68, 22], [72, 18]]), tr([[0, 1], [20, 0.9], [22, 1.38, 'hold'], [26, 1.18], [52, 1.15], [64, 1], [72, 1]])),
    ...armSet('R', tr(mirror([[0, 18], [20, 10], [22, 140, 'hold'], [30, 156, 'out'], [52, 146], [64, 10, 'in'], [68, 22], [72, 18]])), tr([[0, 1], [20, 0.9], [22, 1.38, 'hold'], [26, 1.18], [52, 1.15], [64, 1], [72, 1]])),
    ...leaves(tr([[0, -8], [20, -14], [22, -28, 'hold'], [32, 30, 'out'], [42, 36], [48, 10], [56, 18], [64, 4], [72, 0]])),
    'smear.op': [[0, 0, 'hold'], [22, 0.85, 'hold'], [25, 0.4, 'hold'], [27, 0, 'hold'], [72, 0, 'hold']], 'smear.sy': hold(1.05), 'smear.dy': hold(-8),
    'fxSpeedV.op': tr([[0, 0], [24, 1, 'hold'], [32, 0.7], [38, 0, 'in'], [72, 0]]),
    'cheeks.op': hold(0.95), 'fxSparkle.op': [[0, 0, 'hold'], [28, 1, 'hold'], [58, 1, 'lin'], [68, 0, 'hold'], [72, 0, 'hold']], 'fxSparkle.s': tr([[0, 0.7], [28, 0.7, 'hold'], [38, 1.08, 'out'], [72, 1.1]]),
  }],
  // 1.1 s (micro): from the cockpit pose, a determined crouch, launch (stretch cut, smear), arc with arms up, land with an impact squash and dust,
  // goggles fading, overshoot settle into the dock pose.
  hop_down: [66, false, {
    ...faceSeq([[0, { brow: 'raised', mouth: 'smile' }], [4, { eye: 'focus', brow: 'low', mouth: 'rest' }], [12, { eye: 'wide', brow: 'high', mouth: 'open' }], [20, { eye: 'happy', brow: 'raised', mouth: 'open' }], [42, { eye: 'squeeze', brow: 'raised', mouth: 'big' }], [48, { eye: 'happy', brow: 'raised', mouth: 'smile' }], [60, {}]]),
    'mam.dy': tr([[0, 0], [10, 3, 'out'], [12, 2.5], [24, -14, 'out'], [30, -14], [42, 0, 'in'], [46, 1], [52, -2, 'out'], [58, 0, 'in'], [66, 0]]),
    'mam.sy': tr([[0, 1], [10, 0.9, 'out'], [12, 1.12, 'hold'], [18, 1.04], [30, 1], [40, 1.06, 'in'], [42, 0.8, 'hold'], [46, 0.84], [52, 1.05, 'out'], [58, 0.98], [66, 1]]),
    'mam.sx': tr([[0, 1], [10, 1.06], [12, 0.94, 'hold'], [30, 1], [42, 1.14, 'hold'], [46, 1.1], [52, 0.97, 'out'], [66, 1]]),
    'shadow.op': tr([[0, 0], [32, 0], [42, 1], [66, 1]]), 'shadow.sx': tr([[0, 1], [40, 0.9], [42, 1.2, 'hold'], [50, 1], [66, 1]]),
    'goggles.op': tr([[0, 1], [30, 1], [44, 0], [66, 0]]),
    'cheeks.op': tr([[0, 0.9], [24, 0.95], [66, 0.75]]),
    'sprout.rot': tr([[0, -16], [10, -4], [24, 6, 'out'], [42, -2], [48, 6], [56, -2], [66, 0]]), 'head.rot': tr([[0, -2], [10, 0], [44, 2], [52, -1], [66, 0]]),
    'head.dy': tr([[0, 0], [42, 0], [46, 4, 'out'], [52, -1], [58, 0], [66, 0]]),
    ...lift('L', tr([[0, -6], [10, -8], [12, -18, 'hold'], [26, 30, 'out'], [40, 34], [42, -14, 'hold'], [48, 16, 'out'], [56, 2], [66, 0]])),
    ...lift('R', tr([[0, 118], [10, 40, 'out'], [12, -18, 'hold'], [26, 30, 'out'], [40, 34], [42, -14, 'hold'], [48, 16, 'out'], [56, 2], [66, 0]])),
    ...armSet('L', tr([[0, PILOT_ARM], [10, 8], [12, 130, 'hold'], [24, 138, 'out'], [38, 90], [42, 50, 'in'], [48, 10], [56, 24], [66, 18]])),
    ...armSet('R', tr(mirror([[0, PILOT_ARM], [10, 8], [12, 130, 'hold'], [24, 138, 'out'], [38, 90], [42, 50, 'in'], [48, 10], [56, 24], [66, 18]]))),
    'smear.op': [[0, 0, 'hold'], [12, 0.8, 'hold'], [15, 0, 'hold'], [66, 0, 'hold']], 'smear.sy': hold(1.05), 'smear.dy': hold(-8),
    ...dust([[42, 18, 16]], null, 66),
  }],
  // 1.6 s (micro): stir under the blanket, blanket off, rub both eyes on 2s, one eye opens first (half lid), yawn-stretch with the arms
  // behind the head, eyes pop open with a "!" mark, settle to a smile. Starts from the sleep pose.
  wake: [96, false, {
    ...faceSeq([[0, { eye: 'none', lid: 'blink', brow: 'soft', mouth: 'o' }], [8, { eye: 'none', lid: 'blink', brow: 'soft', mouth: 'wavy' }], [14, { eye: 'none', lid: 'blink', brow: 'soft', mouth: 'gentle' }],
      [40, { eyeL: 'soft', halfL: true, eyeR: 'happy', brow: 'soft', mouth: 'o' }], [50, { eye: 'squeeze', brow: 'raised', mouth: 'big' }], [68, { eye: 'wide', brow: 'high', mouth: 'o' }], [76, { eye: 'open', brow: 'raised', mouth: 'smile' }], [88, {}]]),
    'blanket.op': tr([[0, 1], [6, 1], [14, 0, 'in'], [96, 0]]),
    'body.sy': tr([[0, 1], [4, 0.97], [8, 1.02], [12, 0.99], [50, 1], [60, 1.07, 'out'], [66, 1.05], [70, 0.97, 'in'], [78, 1.01], [96, 1]]),
    ...armSet('L', tr([[0, 18], [12, 210, 'out'], ...alt(16, 40, 4, 200, 218), [40, 200], [50, 152, 'out'], [64, 146], [72, 12, 'in'], [80, 24], [96, 18]]), tr([[0, 1], [50, 1], [56, 1.2], [64, 1.18], [72, 1], [96, 1]]), null,
      { dx: tr([[0, 0], [12, 6], [40, 6], [50, 0], [96, 0]]), dy: tr([[0, 0], [12, -22], [40, -22], [50, 0], [96, 0]]) }),
    ...armSet('R', tr(mirror([[0, 18], [12, 210, 'out'], ...alt(16, 40, 4, 218, 200), [40, 200], [50, 152, 'out'], [64, 146], [72, 12, 'in'], [80, 24], [96, 18]])), tr([[0, 1], [50, 1], [56, 1.2], [64, 1.18], [72, 1], [96, 1]]), null,
      { dx: tr([[0, 0], [12, -6], [40, -6], [50, 0], [96, 0]]), dy: tr([[0, 0], [12, -22], [40, -22], [50, 0], [96, 0]]) }),
    'head.rot': tr([[0, 3], [4, 5], [8, 1], [16, 3], [40, 5], [56, -4, 'out'], [68, -2], [72, 2], [80, -1], [96, 0]]), 'head.dy': tr([[0, 0], [40, 0], [56, -2], [70, 1], [78, 0], [96, 0]]),
    ...leaves(tr([[0, -10], [8, -6], [14, -10], [40, -6], [56, 18, 'out'], [68, 24], [72, 30, 'out'], [80, 6], [88, 10], [96, 0]])),
    'glow.s': tr([[0, glowScale(18)], [56, glowScale(24)], [70, glowScale(27), 'out'], [96, glowScale(20)]]), 'glow.op': tr([[0, glowOp(0.18)], [56, glowOp(0.34)], [96, glowOp(0.22)]]),
    'cheeks.op': tr([[0, 0.85], [96, 0.75]]),
    'fxEmph.op': pop(68, 14, 96), 'fxEmph.s': popScale(68, 96),
  }],
  // 3 s: heavy half-lids, the head nods off and jerks back up (hard cut, dot eyes), a big yawn with the arms up behind the head,
  // arms float down, a second slow droop that ends in the sleep pose (eyes closed, o mouth, leaves -10). The host then lies Mầm down.
  drowsy: [180, false, {
    ...faceSeq([[0, {}], [10, { eye: 'soft', halfL: true, halfR: true, brow: 'soft', mouth: 'gentle' }], [30, { eye: 'none', lid: 'blink', brow: 'soft', mouth: 'rest' }],
      [40, { eye: 'dot', brow: 'high', mouth: 'o' }], [50, { eye: 'soft', halfL: true, halfR: true, brow: 'soft', mouth: 'gentle' }], [62, { eye: 'none', lid: 'blink', brow: 'raised', mouth: 'big' }],
      [108, { eye: 'soft', lid: 'soft', brow: 'soft', mouth: 'gentle' }], [132, { eye: 'soft', halfL: true, halfR: true, brow: 'soft', mouth: 'rest' }], [150, { eye: 'none', lid: 'blink', brow: 'soft', mouth: 'o' }]]),
    'head.dy': tr([[0, 0], [14, 1], [38, 4.5, 'in'], [40, -1.5, 'hold'], [46, 0.5], [52, 0], [62, 0], [80, -2.5, 'out'], [100, -2], [112, 0], [130, 0.5], [150, 3.5, 'in'], [160, 2.5], [170, 0.5], [180, 0]]),
    'head.rot': tr([[0, 0], [38, 6, 'in'], [40, -2, 'hold'], [48, 1], [56, 0], [80, -5, 'out'], [100, -5], [112, 0], [130, 1], [150, 5, 'in'], [162, 3], [180, 0]]),
    'head.sy': tr([[0, 1], [40, 1.04, 'hold'], [46, 0.99], [52, 1], [180, 1]]),
    ...armSet('L', softArmsUp(60, 80, 100, 116, 180), tr([[0, 1], [60, 1], [80, 1.18], [100, 1.18], [116, 1], [180, 1]])),
    ...armSet('R', mirror(softArmsUp(60, 80, 100, 116, 180)), tr([[0, 1], [60, 1], [80, 1.18], [100, 1.18], [116, 1], [180, 1]])),
    'body.sy': tr([[0, 1], [60, 0.98], [80, 1.05, 'out'], [100, 1.05], [116, 0.98], [126, 1], [150, 0.99], [165, 1.015], [180, 1]]),
    'mam.rot': tr([[0, 0], [38, 1.5], [40, -1, 'hold'], [50, 0], [150, -1.5], [180, 0]]),
    ...leaves(tr([[0, 0], [30, -4], [38, -8], [40, 14, 'hold'], [50, 2], [62, 4], [86, 14, 'out'], [104, 10], [118, -2], [140, -4], [160, -12], [180, -10]])),
    'sprout.rot': tr([[0, 0], [38, 4], [40, -6, 'hold'], [50, 2], [58, 0], [150, 3], [180, 0]]),
    'glow.s': tr([[0, glowScale(20)], [180, glowScale(18)]]), 'glow.op': tr([[0, glowOp(0.22)], [180, glowOp(0.18)]]),
    'cheeks.op': tr([[0, 0.75], [180, 0.85]]),
  }],
  // 1.9 s (micro): sink, reach up behind the head with a stretch and a moving-hold tremble (squeezed eyes, wavy mouth, on tiptoe),
  // flop release (hard cut), a quick shake-off that drags the leaves, settle to a smile.
  stretch: [114, false, {
    ...faceSeq([[0, {}], [6, { eye: 'soft', brow: 'soft', mouth: 'gentle' }], [16, { eye: 'squeeze', brow: 'raised', mouth: 'o' }], [34, { eye: 'squeeze', brow: 'raised', mouth: 'wavy' }], [62, { eye: 'happy', brow: 'raised', mouth: 'open' }], [96, { eye: 'happy', brow: 'raised', mouth: 'smile' }], [106, {}]]),
    ...armSet('L', tr([[0, 18], [12, 8], [30, 160, 'out'], [36, 156], [58, 158], [62, 40, 'hold'], [70, 22], [78, 30], [86, 16], [96, 20], [114, 18]]), tr([[0, 1], [12, 0.94], [30, 1.25, 'out'], [58, 1.25], [62, 1, 'hold'], [114, 1]])),
    ...armSet('R', tr(mirror([[0, 18], [12, 8], [30, 160, 'out'], [36, 156], [58, 158], [62, 40, 'hold'], [70, 22], [78, 30], [86, 16], [96, 20], [114, 18]])), tr([[0, 1], [12, 0.94], [30, 1.25, 'out'], [58, 1.25], [62, 1, 'hold'], [114, 1]])),
    'body.sy': cat(tr([[0, 1], [12, 0.95, 'io'], [30, 1.08, 'out']]), [...alt(32, 58, 2, 1.086, 1.074, 'lin')], tr([[58, 1.08], [62, 0.93, 'hold'], [70, 1.02, 'out'], [78, 0.99], [114, 1]])),
    'body.sx': tr([[0, 1], [12, 1.03], [30, 0.96, 'out'], [58, 0.96], [62, 1.05, 'hold'], [70, 0.99], [80, 1], [114, 1]]),
    'mam.dy': tr([[0, 0], [12, 1], [30, -2.5, 'out'], [58, -2.5], [62, 0.5, 'hold'], [70, 0], [114, 0]]),
    'foot_left.sx': tr([[0, 1], [24, 1], [30, 0.8, 'out'], [58, 0.8], [62, 1, 'hold'], [114, 1]]), 'foot_right.sx': tr([[0, 1], [24, 1], [30, 0.8, 'out'], [58, 0.8], [62, 1, 'hold'], [114, 1]]),
    'head.dy': tr([[0, 0], [12, 2], [30, -4, 'out'], [58, -4], [62, 2, 'hold'], [70, 0], [114, 0]]), 'head.rot': tr([[0, 0], [12, 2], [30, -3], [58, -3], [64, 2], [114, 0]]),
    'mam.rot': [[0, 0, 'lin'], [70, 0, 'lin'], ...alt(72, 92, 4, 3, -3, 'lin'), [96, 1, 'lin'], [104, 0, 'lin'], [114, 0, 'lin']],
    'shadow.sx': tr([[0, 1], [30, 0.95], [58, 0.95], [62, 1.06, 'hold'], [72, 1], [114, 1]]),
    ...leaves(tr([[0, 0], [12, -4], [30, 18, 'out'], [58, 18], [62, -16, 'hold'], [70, 8], ...alt(72, 92, 4, 16, 2), [100, 6], [114, 0]])),
    'glow.s': tr([[0, glowScale(20)], [30, glowScale(25)], [58, glowScale(25)], [114, glowScale(20)]]),
  }],
  // 2.5 s: a blink, then the eyes lead left with the head 4 frames later and the body 8 frames later; a blink-cut and a fast swing right;
  // something catches her eye (dot eyes, a "!"), relief smile, back to centre with overshoot.
  look_around: [150, false, {
    ...faceSeq([[0, {}], [4, { eye: 'none', lid: 'blink', brow: 'raised', mouth: 'gentle' }], [8, { eye: 'wide', brow: 'raised', mouth: 'gentle' }], [56, { eye: 'none', lid: 'blink', brow: 'raised', mouth: 'gentle' }],
      [60, { eye: 'wide', brow: 'raised', mouth: 'rest' }], [90, { eye: 'dot', brow: 'high', mouth: 'o' }], [104, { eye: 'happy', brow: 'raised', mouth: 'smile' }], [140, {}]]),
    'eyeL.dx': tr([[0, 0], [8, 0], [14, -9, 'out'], [54, -9], [60, -9], [66, 9, 'out'], [108, 9], [118, -1.5, 'io'], [124, 0], [150, 0]]),
    'eyeR.dx': tr([[0, 0], [8, 0], [14, -9, 'out'], [54, -9], [60, -9], [66, 9, 'out'], [108, 9], [118, -1.5, 'io'], [124, 0], [150, 0]]),
    'head.rot': tr([[0, 0], [12, 0], [24, -8, 'out'], [40, -7], [56, -8.5], [64, -8], [76, 8, 'out'], [90, 6], [94, 9, 'out'], [110, 8], [122, -2, 'io'], [130, 0.5], [150, 0]]),
    'head.dx': tr([[0, 0], [12, 0], [24, -6, 'out'], [56, -6], [64, -6], [76, 6, 'out'], [110, 6], [122, -1], [132, 0], [150, 0]]),
    'facePlate.dx': tr([[0, 0], [14, 0], [26, -6, 'out'], [56, -6], [64, -6], [78, 6, 'out'], [110, 6], [124, 0], [150, 0]]),
    'mam.rot': tr([[0, 0], [16, 0], [30, -2.5, 'out'], [58, -2], [70, 0], [82, 2.5, 'out'], [112, 2], [126, -0.6], [136, 0], [150, 0]]),
    'mam.dy': tr([[0, 0], [86, 0], [90, -2.5, 'out'], [96, 0, 'in'], [150, 0]]),
    'sprout.rot': tr([[0, 0], [30, 6], [60, 6], [84, -6], [112, -6], [128, 2], [150, 0]]),
    ...leaves(tr([[0, 0], [30, 6], [60, 6], [86, -6], [90, 14, 'out'], [100, 2], [112, -4], [130, 2], [150, 0]])),
    'fxEmph.op': pop(90, 14, 150), 'fxEmph.s': popScale(90, 150),
  }],
  // 1.8 s (micro): puzzled brows and a head tilt lead, the hand rises behind the head and scratches on 2s, a sweat drop of confusion,
  // a "hmm" glance up, then the arm drops with overshoot.
  scratch: [108, false, {
    ...faceSeq([[0, {}], [6, { eye: 'soft', browL: 'raised', browR: 'low', mouth: 'wavy' }], [60, { eye: 'lookup', browL: 'raised', browR: 'low', mouth: 'side' }], [84, { eye: 'open', brow: 'raised', mouth: 'gentle' }], [98, {}]]),
    ...armSet('R', tr([[0, -18], [8, -10], [18, -152, 'out'], ...alt(22, 70, 4, -142, -160), [74, -150], [86, -10, 'in'], [92, -24], [100, -18], [108, -18]]), tr([[0, 1], [18, 1.24], [74, 1.24], [86, 1], [108, 1]]), null,
      { dy: tr([[0, 0], [18, -12, 'out'], [74, -12], [86, 0], [108, 0]]) }),
    'head.rot': cat(tr([[0, 0], [8, 6, 'out'], [22, 6]]), [...alt(24, 70, 8, 7.5, 5, 'lin')], tr([[70, 6], [84, -2], [92, 1], [108, 0]])),
    'mam.rot': tr([[0, 0], [10, 2], [70, 2], [86, -1], [96, 0], [108, 0]]),
    'sprout.rot': tr([[0, 0], [12, 4], [40, 7], [70, 4], [90, -3], [108, 0]]),
    ...leaves(tr([[0, 0], [12, 6], ...alt(24, 70, 8, 10, 4), [86, -4], [96, 2], [108, 0]])),
    'fxSweat.op': [[0, 0, 'hold'], [28, 1, 'hold'], [56, 1, 'lin'], [64, 0, 'hold'], [108, 0, 'hold']], 'fxSweat.dy': tr([[0, 0], [28, 0], [62, 10, 'in'], [64, 0, 'hold'], [108, 0]]),
  }],
  // 1.4 s (micro): determined crouch with the fist pulled down, three pumps (each a 2-frame stretched arm, a hop and emphasis marks), dust on the
  // landings, moving hold, return with overshoot.
  fist_pump: [84, false, {
    ...faceSeq([[0, {}], [4, { eye: 'focus', brow: 'low', mouth: 'wavy' }], [10, { eye: 'squeeze', brow: 'high', mouth: 'shout' }], [24, { eye: 'sparkle', brow: 'high', mouth: 'big' }], [40, { eye: 'happy', brow: 'high', mouth: 'shout' }], [62, { eye: 'happy', brow: 'raised', mouth: 'smile' }], [76, {}]]),
    ...armSet('R', tr([[0, -18], [8, -4, 'io'], [10, -160, 'hold'], [16, -150], [22, -122, 'in'], [24, -164, 'hold'], [30, -152], [38, -128, 'in'], [40, -160, 'hold'], [46, -154], [62, -156], [74, -10, 'in'], [80, -22], [84, -18]]),
      tr([[0, 1], [8, 0.88], [10, 1.42, 'hold'], [14, 1.2], [24, 1.42, 'hold'], [28, 1.2], [40, 1.38, 'hold'], [44, 1.2], [62, 1.2], [74, 1], [84, 1]]), [[0, 0, 'hold'], [6, 1, 'hold'], [76, 0, 'hold'], [84, 0, 'hold']]),
    'armL.rot': tr([[0, 18], [8, 28], [12, 40, 'out'], [62, 38], [74, 14], [84, 18]]),
    'mam.dy': tr([[0, 0], [8, 3, 'out'], [10, 2], [16, -9, 'out'], [22, 0, 'in'], [28, -10, 'out'], [34, 0, 'in'], [40, -6, 'out'], [46, 0, 'in'], [84, 0]]),
    'mam.sy': tr([[0, 1], [8, 0.9, 'out'], [10, 1.08, 'hold'], [18, 1.02], [22, 0.92, 'in'], [24, 1.08, 'hold'], [30, 1.02], [34, 0.93, 'in'], [40, 1.06, 'hold'], [46, 0.96], [54, 1.01], [84, 1]]),
    'mam.rot': tr([[0, 0], [8, -2], [12, 4, 'out'], [62, 4], [76, -1], [84, 0]]),
    'head.dy': tr([[0, 0], [10, 2], [16, -1], [22, 2.5], [28, -1], [34, 2.5], [40, -1], [48, 0], [84, 0]]),
    'shadow.sx': tr([[0, 1], [8, 1.05], [16, 0.84], [22, 1.04], [28, 0.83], [34, 1.04], [40, 0.9], [46, 1], [84, 1]]),
    ...leaves(tr([[0, 0], [8, -8], [16, 30, 'out'], [22, 12], [28, 32, 'out'], [34, 12], [40, 26, 'out'], [52, 14], [64, 18], [76, -4], [84, 0]])),
    ...dust([[22, 10, 8], [34, 10, 8]], tr([[0, 0], [8, 3, 'out'], [10, 2], [16, -9, 'out'], [22, 0, 'in'], [28, -10, 'out'], [34, 0, 'in'], [40, -6, 'out'], [46, 0, 'in'], [84, 0]]), 84),
    'cheeks.op': hold(0.95), 'fxEmph.op': [[0, 0, 'hold'], [10, 1, 'hold'], [20, 0, 'hold'], [24, 1, 'hold'], [34, 0, 'hold'], [40, 1, 'hold'], [56, 0, 'hold'], [84, 0, 'hold']],
    'fxEmph.s': tr([[0, 0.5], [10, 0.5, 'hold'], [16, 1.16, 'out'], [24, 0.5, 'hold'], [30, 1.16, 'out'], [40, 0.5, 'hold'], [46, 1.16, 'out'], [52, 1], [84, 1]]),
    'fxHappy.op': tr([[0, 0], [24, 1, 'out'], [62, 1], [74, 0], [84, 0]]),
  }],
  // 1.2 s (micro): a small dip, the right arm pops up behind the head with sparkle eyes, a bounce, the leaves pop and trail, down with overshoot.
  light_success: [72, false, {
    ...faceSeq([[0, {}], [4, { brow: 'raised', mouth: 'o' }], [10, { eye: 'sparkle', brow: 'raised', mouth: 'open' }], [28, { eye: 'happy', brow: 'raised', mouth: 'open' }], [54, { eye: 'happy', brow: 'raised', mouth: 'smile' }], [66, {}]]),
    ...armSet('R', tr([[0, -18], [6, -10], [12, -140, 'out'], [16, -132], [26, -138], [36, -130], [48, -136], [58, -10, 'in'], [64, -24], [72, -18]]), tr([[0, 1], [10, 1.28, 'hold'], [14, 1.18], [50, 1.15], [58, 1], [72, 1]])),
    'mam.dy': tr([[0, 0], [6, 1.5], [12, -3, 'out'], [18, 0, 'in'], [22, -1], [28, 0], [72, 0]]), 'mam.sy': tr([[0, 1], [6, 0.95], [12, 1.05, 'out'], [18, 0.98], [26, 1], [72, 1]]),
    'mam.rot': tr([[0, 0], [12, 3], [50, 2], [62, -1], [72, 0]]), 'head.rot': tr([[0, 0], [14, -3], [24, 1], [50, -2], [64, 0], [72, 0]]),
    ...leaves(tr([[0, 0], [6, -6], [14, 18, 'out'], [24, 8], [36, 12], [56, 10], [64, -3], [72, 0]])),
    'glow.op': tr([[0, glowOp(0.22)], [14, glowOp(0.42), 'out'], [72, glowOp(0.22)]]), 'glow.s': tr([[0, glowScale(20)], [14, glowScale(27), 'out'], [72, glowScale(20)]]),
    'fxHappy.op': tr([[0, 0], [12, 1, 'out'], [54, 1], [68, 0], [72, 0]]), 'cheeks.op': hold(0.9),
  }],
  // 1.3 s (micro): counter-twist wind-up, hop, two turns (the face hides when she faces away, swooshes boil), land with a squash and dust, overshoot.
  spin: [78, false, {
    ...faceSeq([[0, {}], [4, { eye: 'squeeze', brow: 'low', mouth: 'wavy' }], [14, { eye: 'happy', brow: 'raised', mouth: 'open' }], [50, { eye: 'squeeze', brow: 'raised', mouth: 'big' }], [56, { eye: 'happy', brow: 'raised', mouth: 'big' }], [70, {}]]),
    ...turn(14, 46, 2, 78),
    'mam.dy': tr([[0, 0], [10, 3, 'out'], [12, 2.5], [24, -12, 'out'], [38, -11], [50, 0, 'in'], [54, 1], [60, -2.5, 'out'], [66, 0, 'in'], [78, 0]]),
    'mam.sy': tr([[0, 1], [10, 0.92, 'out'], [12, 1.1, 'hold'], [20, 1.03], [40, 1], [48, 1.05, 'in'], [50, 0.84, 'hold'], [54, 0.88], [60, 1.04, 'out'], [66, 0.98], [78, 1]]),
    'mam.rot': tr([[0, 0], [10, -6, 'out'], [14, 0], [50, 0], [60, 2], [70, 0], [78, 0]]),
    'shadow.sx': tr([[0, 1], [10, 1.05], [24, 0.8], [40, 0.82], [50, 1.18, 'hold'], [58, 1], [78, 1]]), 'shadow.op': tr([[0, 1], [24, 0.65], [44, 0.7], [50, 1], [78, 1]]),
    'armL.rot': tr([[0, 18], [10, 4], [18, 100, 'out'], [44, 96], [50, 40, 'in'], [56, 10], [64, 26], [78, 18]]), 'armR.rot': tr([[0, -18], [10, -4], [18, -100, 'out'], [44, -96], [50, -40, 'in'], [56, -10], [64, -26], [78, -18]]),
    ...leaves(tr([[0, 0], [10, -8], [24, 40, 'out'], [44, 38], [50, -12, 'hold'], [58, 16, 'out'], [66, 2], [78, 0]])),
    'fxSwoosh.op': cat([[0, 0, 'hold']], alt(16, 44, 4, 1, 0.35, 'hold'), [[44, 0, 'hold'], [78, 0, 'hold']]),
    ...dust([[50, 16, 14]], null, 78),
    'cheeks.op': hold(0.95), 'fxHappy.op': tr([[0, 0], [24, 1], [56, 1], [70, 0], [78, 0]]),
  }],
}

// 4 s dance (120 bpm, a beat is 30 frames, beats from frame 24): a "5-6-7-8" dip, a grapevine of hit-and-settle side steps (the crossing foot swings
// over, the body snaps down on the beat and floats up), arms trading with overshoot, the head tilting a beat behind, a new face on every beat
// (open, wink, cool smirk, big, sparkle), and a centred ta-da with emphasis marks and sparkles.
const DB = [24, 54, 84, 114, 144]
const danceSide = (i) => (i % 2 ? -9 : 9)
V10.dance = [240, false, {
  ...faceSeq([[0, {}], [6, { eye: 'focus', brow: 'raised', mouth: 'smirk' }], [24, { eye: 'happy', brow: 'raised', mouth: 'open' }], [54, { eyeL: 'happy', eyeR: 'sparkle', brow: 'raised', mouth: 'big' }],
    [84, { eye: 'side', lid: 'soft', brow: 'low', mouth: 'smirk' }], [114, { eye: 'happy', brow: 'high', mouth: 'big' }], [144, { eye: 'sparkle', brow: 'raised', mouth: 'open' }], [174, { eye: 'squeeze', brow: 'high', mouth: 'shout' }], [184, { eye: 'happy', brow: 'high', mouth: 'big' }], [226, {}]]),
  'mam.dx': tr([[0, 0], ...DB.flatMap((b, i) => [[b + 10, danceSide(i), 'out'], [b + 26, danceSide(i) * 0.85]]), [180, 0, 'io'], [240, 0]]),
  'shadow.dx': tr([[0, 0], ...DB.flatMap((b, i) => [[b + 10, danceSide(i), 'out'], [b + 26, danceSide(i) * 0.85]]), [180, 0, 'io'], [240, 0]]),
  'mam.rot': tr([[0, 0], [12, -2], ...DB.flatMap((b, i) => [[b + 8, i % 2 ? -6 : 6, 'out'], [b + 24, i % 2 ? -4 : 4]]), [180, 0], [240, 0]]),
  'head.rot': tr([[0, 0], ...DB.flatMap((b, i) => [[b + 12, i % 2 ? 9 : -9, 'out'], [b + 28, i % 2 ? 6 : -6]]), [184, 0], [196, -4], [240, 0]]),
  'head.dy': tr([[0, 0], [12, 2], [20, -1], ...DB.flatMap((b) => [[b + 6, 2.2, 'in'], [b + 16, -1.2, 'out'], [b + 28, 0]]), [240, 0]]),
  'mam.dy': tr([[0, 0], [10, 2.5, 'out'], [18, -1], [24, 0], ...DB.flatMap((b) => [[b + 4, 2.4, 'in'], [b + 14, -2.6, 'out'], [b + 28, 0]]), [174, 3, 'out'], [178, -7, 'out'], [186, 0, 'in'], [192, -2], [198, 0], [240, 0]]),
  'mam.sy': tr([[0, 1], [10, 0.95], [18, 1.02], [24, 1], ...DB.flatMap((b) => [[b + 4, 0.95, 'in'], [b + 14, 1.04, 'out'], [b + 28, 1]]), [174, 0.92, 'out'], [178, 1.1, 'hold'], [186, 0.9, 'hold'], [192, 1.04], [200, 0.99], [208, 1], [240, 1]]),
  'shadow.sx': tr([[0, 1], ...DB.flatMap((b) => [[b + 4, 1.06], [b + 14, 0.9], [b + 28, 1]]), [178, 0.8], [186, 1.15, 'hold'], [194, 1], [240, 1]]),
  ...armSet('L', tr([[0, 18], [10, 8], ...DB.flatMap((b, i) => [[b + 6, i % 2 ? 30 : 138, 'out'], [b + 12, i % 2 ? 38 : 128], [b + 26, i % 2 ? 44 : 132]]), [174, 60], [178, 156, 'hold'], [186, 148], [216, 146], [228, 8, 'in'], [234, 22], [240, 18]]),
    tr([[0, 1], ...DB.flatMap((b, i) => [[b + 6, i % 2 ? 0.95 : 1.2]]), [178, 1.3, 'hold'], [186, 1.2], [216, 1.2], [228, 1], [240, 1]])),
  ...armSet('R', tr([[0, -18], [10, -8], ...DB.flatMap((b, i) => [[b + 6, i % 2 ? -138 : -30, 'out'], [b + 12, i % 2 ? -128 : -38], [b + 26, i % 2 ? -132 : -44]]), [174, -60], [178, -156, 'hold'], [186, -148], [216, -146], [228, -8, 'in'], [234, -22], [240, -18]]),
    tr([[0, 1], ...DB.flatMap((b, i) => [[b + 6, i % 2 ? 1.2 : 0.95]]), [178, 1.3, 'hold'], [186, 1.2], [216, 1.2], [228, 1], [240, 1]])),
  // Crossing steps: the left foot swings over on even beats, the right on odd beats; the crossing foot lifts and lands on the hit.
  'foot_left.dx': tr([[0, 0], ...DB.flatMap((b, i) => (i % 2 ? [[b + 8, 0, 'out'], [b + 26, 0]] : [[b + 10, 22, 'out'], [b + 26, 22]])), [176, 0], [240, 0]]),
  'foot_right.dx': tr([[0, 0], ...DB.flatMap((b, i) => (i % 2 ? [[b + 10, -22, 'out'], [b + 26, -22]] : [[b + 8, 0, 'out'], [b + 26, 0]])), [176, 0], [240, 0]]),
  'foot_left.dy': tr([[0, 0], ...DB.flatMap((b, i) => (i % 2 ? [[b + 28, 0]] : [[b + 6, -5, 'out'], [b + 12, 0, 'in'], [b + 28, 0]])), [176, 0], [180, -6, 'out'], [184, 0, 'in'], [240, 0]]),
  'foot_right.dy': tr([[0, 0], ...DB.flatMap((b, i) => (i % 2 ? [[b + 6, -5, 'out'], [b + 12, 0, 'in'], [b + 28, 0]] : [[b + 28, 0]])), [176, 0], [180, -6, 'out'], [184, 0, 'in'], [240, 0]]),
  'foot_left.rot': tr([[0, 0], ...DB.flatMap((b, i) => (i % 2 ? [[b + 28, 0]] : [[b + 6, 14, 'out'], [b + 14, 0], [b + 28, 0]])), [240, 0]]),
  'foot_right.rot': tr([[0, 0], ...DB.flatMap((b, i) => (i % 2 ? [[b + 6, -14, 'out'], [b + 14, 0], [b + 28, 0]] : [[b + 28, 0]])), [240, 0]]),
  ...lift('L', tr([[0, 0], [10, -6], ...DB.flatMap((b, i) => [[b + 8, i % 2 ? 6 : 22, 'out'], [b + 20, i % 2 ? 10 : 14]]), [176, -14, 'hold'], [186, 30, 'out'], [200, 18], [214, 24], [232, 0], [240, 0]])),
  ...lift('R', tr([[0, 0], [10, -6], ...DB.flatMap((b, i) => [[b + 8, i % 2 ? 22 : 6, 'out'], [b + 20, i % 2 ? 14 : 10]]), [176, -14, 'hold'], [186, 30, 'out'], [200, 18], [214, 24], [232, 0], [240, 0]])),
  'sprout.rot': tr([[0, 0], ...DB.flatMap((b, i) => [[b + 14, i % 2 ? 6 : -6]]), [178, -4], [190, 5], [204, -2], [240, 0]]),
  'cheeks.op': hold(0.95), 'fxHappy.op': tr([[0, 0], [30, 1], [170, 1], [180, 0], [240, 0]]),
  'fxEmph.op': pop(178, 22, 240), 'fxEmph.s': popScale(178, 240),
  'fxSparkle.op': [[0, 0, 'hold'], [180, 1, 'hold'], [220, 1, 'lin'], [232, 0, 'hold'], [240, 0, 'hold']], 'fxSparkle.s': tr([[0, 0.7], [180, 0.7, 'hold'], [190, 1.1, 'out'], [240, 1.05]]),
}]

const timelines = {
  idle: [420, true, {
    ...face({}),
    'body.sy': F([0, 1], [105, 1.02], [210, 1], [315, 1.02], [420, 1]),
    'head.dy': F([0, 0], [105, -1], [210, 0], [315, -1], [420, 0]),
    ...lift('L', F([0, 0], [105, 4], [210, 0], [315, -4], [420, 0])),
    ...lift('R', F([0, 0], [105, -4], [210, 0], [315, 4], [420, 0])),
    'glow.op': F([0, glowOp(0.22)], [105, glowOp(0.3)], [210, glowOp(0.22)], [315, glowOp(0.3)], [420, glowOp(0.22)]),
  }],
  curious: [60, false, {
    ...face({ eye: 'wide', browR: 'high', mouth: 'o' }),
    'mam.rot': hold(7), 'sprout.rot': hold(10), ...leaves(hold(10)),
    'glow.s': hold(glowScale(24)), 'glow.op': F([0, glowOp(0.32)], [15, glowOp(0.46)], [45, glowOp(0.32)]),
    'orb.s': F([0, 1], [15, 1.12], [45, 1]),
    ...arms(null, hold(170)),
    'fxCurious.op': F([0, 0], [14, 1]), 'fxCurious.s': F([0, 0.4], [18, 1.15], [30, 1]),
  }],
  thinking: [90, true, {
    ...face({ eye: 'lookup', browL: 'raised', browR: 'low', mouth: 'side' }),
    'mam.rot': hold(3), 'sprout.rot': hold(6),
    ...leaves(F([0, -4], [22, -2], [45, -4], [67, -6], [90, -4])),
    'glow.s': hold(glowScale(18)), 'glow.op': hold(glowOp(0.2)), 'cheeks.op': hold(0.6),
    'thinkRings.op': F([0, 0.7], [45, 1], [90, 0.7]), 'thinkRings.s': F([0, 1], [45, 1.06], [90, 1]),
    ...arms(null, hold(118)),
    'dot1.op': F([0, 0], [10, 1], [76, 1], [90, 0]),
    'dot2.op': F([0, 0], [24, 0], [34, 1], [76, 1], [90, 0]),
    'dot3.op': F([0, 0], [44, 0], [54, 1], [76, 1], [90, 0]),
  }],
  sad: [90, false, {
    ...face({ eye: 'sad', lid: 'sad', brow: 'sad', mouth: 'frown' }),
    'mam.dy': hold(3), 'shadow.sx': hold(0.953), 'sprout.rot': hold(-8), ...leaves(hold(-26)),
    'glow.op': hold(0), 'orbDim.op': hold(1), 'cheeks.op': hold(0.45),
    ...arms(hold(4), hold(-4)),
    'tear.op': F([0, 0], [40, 0], [70, 1]), 'tear.dy': F([0, -3], [40, -3], [90, 0]),
  }],
  // 3.4 s breath loop (204 frames): body and the mouth "o" swell together. Lying down and "z z Z" are host-side.
  sleep: [204, true, {
    ...face({ eye: 'none', lid: 'blink', brow: 'soft', mouth: 'o' }),
    'body.sy': F([0, 1], [102, 1.02], [204, 1]),
    'head.dy': F([0, 0], [102, -1], [204, 0]),
    'mouth_o.s': F([0, 1], [102, 1.14], [204, 1]),
    ...leaves(hold(-10)),
    'glow.s': hold(glowScale(18)), 'glow.op': hold(glowOp(0.18)), 'cheeks.op': hold(0.85),
    'blanket.op': hold(1),
  }],
  speaking: [SPEAK_END, true, {
    ...face({ brow: 'raised', mouth: 'talk' }),
    ...speakMouth,
    'sprout.rot': hold(-3), ...leaves(F([0, 6], [24, 10], [48, 6], [72, 10], [96, 6], [SPEAK_END, 6])),
    'glow.s': hold(glowScale(22)), 'glow.op': F([0, glowOp(0.26)], [24, glowOp(0.34)], [48, glowOp(0.26)], [72, glowOp(0.34)], [96, glowOp(0.26)], [SPEAK_END, glowOp(0.26)]),
    ...arms(null, F([0, -108], [24, -96], [48, -108], [72, -96], [96, -108], [SPEAK_END, -108])),
    'fxExplain.op': F([0, 0.35], [24, 1], [48, 0.35], [72, 1], [96, 0.35], [SPEAK_END, 0.35]),
    'eyeL.sy': F([0, 1], [60, 1], [65, 0.1], [71, 1], [SPEAK_END, 1]),
    'eyeR.sy': F([0, 1], [60, 1], [65, 0.1], [71, 1], [SPEAK_END, 1]),
  }],
  // Held by the pointer for the whole drag: lifted, arms up, feet kicking (loop 0.8 s).
  dangle: [48, true, {
    ...face({ eye: 'wide', brow: 'high', mouth: 'o' }),
    'mam.dy': hold(-5), 'mam.rot': F([0, 0], [12, 3], [24, 0], [36, -3], [48, 0]),
    'shadow.sx': hold(0.78), 'shadow.op': hold(0.5),
    'body.sy': hold(1.04), 'head.dy': F([0, 0], [24, -1], [48, 0]),
    'sprout.rot': F([0, 0], [12, 4], [24, 0], [36, -4], [48, 0]),
    ...leaves(F([0, 16], [12, 24], [24, 16], [36, 24], [48, 16])),
    ...arms(F([0, 116], [12, 126], [24, 116], [36, 126], [48, 116]), F([0, -116], [12, -126], [24, -116], [36, -126], [48, -116])),
    'armL.sy': hold(1.12), 'armR.sy': hold(1.12),
    'foot_left.dy': F([0, 0], [12, -5], [24, 0], [36, 4], [48, 0]), 'foot_right.dy': F([0, 0], [12, 4], [24, 0], [36, -5], [48, 0]),
    'foot_left.dx': F([0, 0], [12, -2], [24, 0], [36, 2], [48, 0]), 'foot_right.dx': F([0, 0], [12, 2], [24, 0], [36, -2], [48, 0]),
    'foot_left.rot': F([0, 0], [12, -12], [24, 0], [36, 10], [48, 0]), 'foot_right.rot': F([0, 0], [12, 10], [24, 0], [36, -12], [48, 0]),
    'glow.s': hold(glowScale(22)),
  }],
  // ---- v0.7 (MB-894). `pilot` and `pilot_wave` are host-set loops (the airplane scene); `hop_down` and `wave` are one-shots. ----
  // Seated in the cockpit, flying right: arms rest on the rim, goggles on, leaves and sprout swept back (left) by the wind.
  pilot: [72, true, {
    ...face({ brow: 'raised', mouth: 'smile' }),
    'goggles.op': hold(1), 'shadow.op': hold(0), 'cheeks.op': hold(0.9),
    ...arms(osc(PILOT_ARM, PILOT_ARM, 3, 24, 3, 72), osc(-PILOT_ARM, -PILOT_ARM, -3, 24, 3, 72)),
    'head.dy': F([0, 0], [36, -1.5], [72, 0]), 'body.sy': F([0, 1], [36, 1.01], [72, 1]),
    'sprout.rot': osc(-16, -16, 4, 12, 6, 72), 'head.rot': hold(-2),
    ...lift('L', osc(-6, -6, 8, 12, 6, 72)), ...lift('R', osc(118, 118, 8, 12, 6, 72)),
  }],
  // `pilot` with the right hand raised, waving at the user.
  pilot_wave: [48, true, {
    ...happyFace,
    'goggles.op': hold(1), 'shadow.op': hold(0), 'cheeks.op': hold(0.95),
    ...arms(osc(PILOT_ARM, PILOT_ARM, 3, 24, 2, 48), osc(WAVE_ARM, WAVE_ARM, 16, 16, 3, 48)),
    'armR.dx': hold(24), 'armR.dy': hold(-24), 'armR.sy': hold(1.2),
    'head.dy': F([0, 0], [24, -1.5], [48, 0]), 'body.sy': F([0, 1], [24, 1.01], [48, 1]),
    'sprout.rot': osc(-16, -16, 4, 12, 4, 48), 'head.rot': hold(-2),
    ...lift('L', osc(-6, -6, 8, 12, 4, 48)), ...lift('R', osc(118, 118, 8, 12, 4, 48)),
  }],
  // Host-set loop: both fists up on the parachute straps (about (30,140) and (210,140) canvas), feet kicking, leaves lifted by the air.
  hang: [72, true, {
    ...face({ brow: 'raised', mouth: 'open' }),
    'shadow.op': hold(0),
    'mam.rot': F([0, -2.5], [36, 2.5], [72, -2.5]), 'head.dy': F([0, 0], [36, -1], [72, 0]),
    ...arms(hold(138), hold(-138)), 'armL.dy': hold(-4), 'armR.dy': hold(-4), 'armL.dx': hold(-12), 'armR.dx': hold(12), 'armL.sy': hold(1.35), 'armR.sy': hold(1.35),
    'fistL.op': hold(1), 'fistR.op': hold(1),
    'sprout.rot': F([0, -5], [36, 5], [72, -5]), ...leaves(F([0, 22], [18, 30], [36, 22], [54, 30], [72, 22])),
    'foot_left.dy': F([0, 6], [18, 1], [36, 6], [54, 10], [72, 6]), 'foot_right.dy': F([0, 6], [18, 10], [36, 6], [54, 1], [72, 6]),
    'foot_left.rot': F([0, 0], [18, -12], [36, 0], [54, 10], [72, 0]), 'foot_right.rot': F([0, 0], [18, 10], [36, 0], [54, -12], [72, 0]),
    'body.sy': hold(1.03), 'cheeks.op': hold(0.95),
  }],
  ...V10,
  moonwalk: MOONWALK, kpop_cheer: CHEER,
  rest: [1, false, face({})],
  hidden: [1, false, { ...face({}), 'mam.op': hold(0), 'shadow.op': hold(0) }],
  return_to_dock: [1, false, face({})],
}

// Drops a linear key when the straight line between the last kept key and the next key passes within eps of it and of every key dropped since.
// Hold keys and eased (cubic) keys stay.
const simplify = (values, eps) => {
  const out = [values[0]]
  let since = []
  for (let i = 1; i < values.length - 1; i++) {
    const [f0, v0, m0] = out.at(-1), [f1, v1] = values[i + 1]
    const line = (fx) => v0 + ((v1 - v0) * (fx - f0)) / (f1 - f0)
    const pending = [...since, values[i]]
    if (m0 === 'lin' && values[i][2] === 'lin' && pending.every(([fx, vx]) => Math.abs(line(fx) - vx) <= eps)) { since = pending; continue }
    out.push(values[i]); since = []
  }
  if (values.length > 1) out.push(values.at(-1))
  return out
}
const channel = { rot: 'rotation', dx: 'x', dy: 'y', sx: 'scaleX', sy: 'scaleY', op: 'opacity' }
function resolve(timeline) {
  // Expand `s` into scaleX/scaleY and convert units into RML property values.
  const out = {}
  for (const [path, frames] of Object.entries(timeline)) {
    const [key, ch] = path.split('.')
    if (!nodes.has(key)) throw Error(`Unknown node ${key}`)
    const rest = nodes.get(key)
    const conv = {
      rot: (v) => v * DEG, dx: (v) => rest.x + v * S, dy: (v) => rest.y + v * S, op: (v) => v,
      sx: (v) => v, sy: (v) => v, s: (v) => v,
    }[ch]
    frames.forEach(([f], i) => { if (i && f <= frames[i - 1][0]) throw Error(`${path}: frame ${f} does not follow ${frames[i - 1][0]}`) })
    const values = simplify(frames.map(([f, v, mode]) => [f, n(conv(v)), mode]), ch === 'rot' ? 0.2 * DEG : ch === 'dx' || ch === 'dy' ? 0.1 * S : 0.003)
    for (const prop of ch === 's' ? ['scaleX', 'scaleY'] : [channel[ch]]) out[`${key}.${prop}`] = values
  }
  return out
}
// v0.10 leaf-tip follow-through: wherever a timeline keys a leaf but not its tip, the tip trails the leaf's own motion by 5 frames.
for (const [, [duration, loop, t]] of Object.entries(timelines)) for (const side of ['L', 'R']) {
  const leafTrack = t[`leaf${side}.rot`], tipKey = `leaf${side}_tip.rot`
  if (!leafTrack || t[tipKey] || leafTrack.length < 2) continue
  const back = (x) => (loop ? ((x - 5) % duration + duration) % duration : Math.max(0, x - 5))
  t[tipKey] = fnt(0, duration, (x) => Math.max(-28, Math.min(28, 0.8 * (at(leafTrack, back(x)) - at(leafTrack, x)))), 3)
}
const resolved = Object.fromEntries(Object.entries(timelines).map(([name, [, , t]]) => [name, resolve(t)]))
// Every animation keys every animated channel so blends between states are exact.
const animated = [...new Set(Object.values(resolved).flatMap((t) => Object.keys(t)))]
// Face-mix self-check: on every frame of every animation, each eye shows exactly one variant (or none under a closed lid),
// each brow one, and the mouth one. Two variants at once would draw a ghosted double face.
for (const [name, [duration]] of Object.entries(timelines)) {
  const t = timelines[name][2]
  const value = (ch, f) => { const track = t[ch]; if (!track) return nodes.get(ch.split('.')[0]).op; const before = track.filter(([ff]) => ff <= f).at(-1); return before ? before[1] : track[0][1] }
  for (let f = 0; f <= duration; f++) {
    const shown = (prefix) => Object.keys(t).filter((ch) => ch.startsWith(prefix) && ch.endsWith('.op') && value(ch, f) > 0.5).length
    const closed = value('lidBlink.op', f) > 0.5
    for (const [prefix, need] of [['eyeL_', closed ? [0, 1] : [1]], ['eyeR_', closed ? [0, 1] : [1]], ['browL_', [1]], ['browR_', [1]], ['mouth_', [1]]]) {
      const count = shown(prefix)
      if (Object.keys(t).some((ch) => ch.startsWith(prefix)) && !need.includes(count)) throw Error(`face mix: ${name} frame ${f}: ${count} ${prefix} variants`)
    }
  }
}
const restValue = (key, prop) => {
  const r = nodes.get(key)
  return { x: r.x, y: r.y, rotation: n(r.rot * DEG), scaleX: r.s, scaleY: r.s, opacity: r.op }[prop]
}
const keys = (values) => values.map(([frame, value, mode], index) => mode === 'hold' && index < values.length - 1
  ? `<KeyFrameDouble frame="${frame}" value="${value}" interpolationType="hold"/>`
  : index === values.length - 1 || mode === 'lin'
  ? `<KeyFrameDouble frame="${frame}" value="${value}" interpolationType="linear"/>`
  : `<KeyFrameDouble frame="${frame}" value="${value}" interpolationType="cubic"><CubicEaseInterpolator x1="0.33" y1="0" x2="0.2" y2="1"/></KeyFrameDouble>`).join('')

// v0.10 size rule. A one-shot is always entered from a loop (or rest/hidden/dock) and always leaves through return_to_dock, hidden or rest,
// and those states key every channel. So a one-shot may skip a channel that it holds at rest, when every such state also holds it at rest:
// the value is already right on entry. Skipped in one-shots only; loops and the special states still key everything.
const atRest = (channelKey, track) => {
  const [key, prop] = channelKey.split('.')
  return !track || track.every(([, v]) => v === restValue(key, prop))
}
const SPARSE = new Set(animated.filter((c) => allStates.filter((name) => !finite.has(name)).every((name) => atRest(c, resolved[name]?.[c]))))
const isFace = (channelKey) => /^(eye[LR]_|brow[LR]_|mouth_|lid)/.test(channelKey)
function animation(name, face = false) {
  const [duration, loop] = timelines[name]
  const byObject = new Map()
  for (const channelKey of animated.filter((c) => isFace(c) === face)) {
    const [key, prop] = channelKey.split('.')
    // v0.10 size rule: rarely used FX/rig channels are keyed only where used, plus every loop and the rest/hidden/dock states
    // (a one-shot is entered from one of those and always leaves through return_to_dock, hidden or rest).
    if (finite.has(name) && SPARSE.has(channelKey) && atRest(channelKey, resolved[name][channelKey])) continue
    if (!byObject.has(key)) byObject.set(key, [])
    byObject.get(key).push(`<KeyedProperty property="${prop}">${keys(resolved[name][channelKey] ?? [[0, restValue(key, prop)]])}</KeyedProperty>`)
  }
  const objects = [...byObject].map(([key, props]) => `<KeyedObject objectId="${idOf(key)}">${props.join('')}</KeyedObject>`).join('')
  return `<LinearAnimation name="${face ? `face_${name}` : name}" id="${id(animationId(name, face))}" fps="60" duration="${duration}" loopValue="${loop ? 'loop' : 'oneShot'}">${objects}</LinearAnimation>`
}

function buildMotion() {
  const rootMarkup = `<DataEnumCustom name="MamBehavior" id="0:3400">${behaviors.map((name) => `<DataEnumValue key="${name}" value="${name}" id="${id(enumValue(name))}"/>`).join('')}</DataEnumCustom>
<DataEnumCustom name="MamCelebrationTier" id="${id(TIER_ENUM)}">${['none', 'soft', 'hero'].map((name, index) => `<DataEnumValue key="${name}" value="${name}" id="${id(TIER_ENUM + 1 + index)}"/>`).join('')}</DataEnumCustom>
<DataConverterRangeMapper minInput="-1" maxInput="1" minOutput="0" maxOutput="100" clampLower="true" clampUpper="true" name="AttentionRange" id="0:3450"/>
<ViewModel name="MamControls" id="0:3000" defaultInstanceId="0:3001">
<ViewModelPropertyEnumCustom name="behaviorState" id="0:3010" enumId="0:3400"/>
<ViewModelPropertyNumber name="attentionDirection" id="0:3011"/>
<ViewModelPropertyEnumCustom name="celebrationTier" id="0:3012" enumId="${id(TIER_ENUM)}"/>
<ViewModelPropertyBoolean name="reducedMotion" id="0:3013"/>
<ViewModelPropertyBoolean name="isVisible" id="0:3014"/>
<ViewModelPropertyTrigger name="playOnce" id="0:3015"/>
<ViewModelPropertyTrigger name="returnToDock" id="0:3016"/>
<ViewModelInstance exports="true" name="Default" id="0:3001">
<ViewModelInstanceEnum viewModelPropertyId="0:3010" propertyValue="0:3401"/>
<ViewModelInstanceNumber viewModelPropertyId="0:3011" propertyValue="0"/>
<ViewModelInstanceEnum viewModelPropertyId="0:3012" propertyValue="${id(TIER_ENUM + 1)}"/>
<ViewModelInstanceBoolean viewModelPropertyId="0:3013" propertyValue="false"/>
<ViewModelInstanceBoolean viewModelPropertyId="0:3014" propertyValue="true"/>
<ViewModelInstanceTrigger viewModelPropertyId="0:3015"/>
<ViewModelInstanceTrigger viewModelPropertyId="0:3016"/>
</ViewModelInstance></ViewModel>`
  // Only the Behavior layer writes back to the view model on return_to_dock.
  const states = (face) => allStates.map((name, index) => `<AnimationState stateName="${name}" stateCaption="${name}" x="${160 + (index % 4) * 240}" y="${120 + Math.floor(index / 4) * 220}" reset="true" animationId="${id(animationId(name, face))}" id="${id(stateId(name, face))}">${name === 'return_to_dock' && !face ? writeEnum(ids.behavior, enumValue('idle')) + writeEnum(ids.tier, TIER_ENUM + 1) : ''}${outgoing(name, face)}</AnimationState>`).join('')
  const layer = (label, layerId, face) => `<StateMachineLayer name="${label}" id="${layerId}"><AnyState x="0" y="-120"/><ExitState x="1080" y="-120"/><EntryState x="0" y="120"><StateTransition stateToId="${id(stateId('idle', face))}"/></EntryState>${states(face)}</StateMachineLayer>`
  // Blink (v0.6): a 12-frame blink in idle, then a random 3/4/5/6 s gap (state-machine `random`), so the host pays nothing.
  // The layer keys only eyeL/eyeR scaleY during the blink; the gap animations key a no-op channel.
  const gapSeconds = [3, 4, 5, 6]
  const gapState = (k) => 3260 + k, blinkState = 3264
  const idleOnly = permitted() + behavior('idle')
  const exitAt100 = 'enableExitTime="true" exitTimeIsPercetange="true" exitTime="100"'
  const blinkLayer = `<StateMachineLayer name="Blink" id="0:3104"><AnyState x="0" y="-120"/><ExitState x="1080" y="-120"/><EntryState x="0" y="120"><StateTransition stateToId="${id(gapState(0))}"/></EntryState>${gapSeconds.map((s, k) => `<AnimationState stateName="blink_gap_${s}s" stateCaption="blink_gap_${s}s" x="${160 + k * 240}" y="120" reset="true" animationId="${id(3361 + k)}" id="${id(gapState(k))}"><StateTransition stateToId="${id(blinkState)}" duration="0" ${exitAt100}>${idleOnly}</StateTransition></AnimationState>`).join('')}<AnimationState stateName="blink" stateCaption="blink" x="560" y="340" reset="true" random="true" animationId="${id(3360)}" id="${id(blinkState)}">${gapSeconds.map((_, k) => `<StateTransition stateToId="${id(gapState(k))}" duration="0" ${exitAt100} randomWeight="1"/>`).join('')}</AnimationState></StateMachineLayer>`
  const blinkKey = (property, values) => ['eyeL', 'eyeR'].map((key) => `<KeyedObject objectId="${idOf(key)}"><KeyedProperty property="${property}">${keys(values)}</KeyedProperty></KeyedObject>`).join('')
  const blinkAnimations = `<LinearAnimation name="blink_close" id="${id(3360)}" fps="60" duration="12" loopValue="oneShot">${blinkKey('scaleY', [[0, 1], [6, 0.1], [12, 1]])}</LinearAnimation>` +
    gapSeconds.map((s, k) => `<LinearAnimation name="blink_gap_${s}s" id="${id(3361 + k)}" fps="60" duration="${s * 60}" loopValue="oneShot"><KeyedObject objectId="${idOf('shadow')}"><KeyedProperty property="rotation">${keys([[0, 0]])}</KeyedProperty></KeyedObject></LinearAnimation>`).join('')
  const machine = `<StateMachine name="MamBehaviorController" id="0:3100">${layer('Behavior', '0:3101', false)}${layer('Face', '0:3103', true)}<StateMachineLayer name="Attention" id="0:3102"><AnyState x="0" y="-120"/><ExitState x="400" y="-120"/><EntryState x="0" y="0"><StateTransition stateToId="0:3250"/></EntryState><BlendState1DViewModel stateName="attention" x="200" y="0" id="0:3250"><BindablePropertyNumber><DataBindContext sourcePathIds="0:3000-0:3011" propertyKey="636" converterId="0:3450"/></BindablePropertyNumber><BlendAnimation1D animationId="0:3350" value="0"/><BlendAnimation1D animationId="0:3351" value="50"/><BlendAnimation1D animationId="0:3352" value="100"/></BlendState1DViewModel></StateMachineLayer>${blinkLayer}</StateMachine>`
  // Gaze: pupils shift up to 4 canvas units (6 px) left/right; behavior layer never keys gaze.
  const gaze = ['left', 'center', 'right'].map((name, index) => `<LinearAnimation name="attention_${name}" id="${id(3350 + index)}" duration="1">${['gazeL', 'gazeR'].map((key) => `<KeyedObject objectId="${idOf(key)}"><KeyedProperty property="x">${keys([[0, n(nodes.get(key).x + (index - 1) * 4 * S)]])}</KeyedProperty></KeyedObject>`).join('')}</LinearAnimation>`).join('')
  return { rootMarkup, artboardMarkup: machine + allStates.map((name) => animation(name) + animation(name, true)).join('') + gaze + blinkAnimations }
}

function buildScene(background) {
  shapeId = 1000
  const body = [...art].reverse().map((item) => emit(item, [ORIGIN[0] - 256 / S, ORIGIN[1] - 256 / S])).join('\n')
  const motion = buildMotion()
  const ground = background ? `<Fill name="capture background"><SolidColor name="capture ground" colorValue="${argb(background)}"/></Fill>` : ''
  return `<Rive version="1" kind="fragment">${motion.rootMarkup}<Artboard name="companion_main" id="0:2" styleId="0:3" width="512" height="512" defaultStateMachineId="0:3100" viewModelId="0:3000" viewModelInstanceId="0:3001"><LayoutComponentStyle name="companion canvas" id="0:3"/>${ground}${body}\n${motion.artboardMarkup}</Artboard></Rive>\n`
}

if (nodeIds.size === 0) for (const key of nodes.keys()) idOf(key)
if (nodeIds.size + 10 >= 1000) throw Error('Node IDs overlap shape IDs')
await mkdir(join(directory, 'rig'), { recursive: true })
await mkdir(join(directory, 'capture'), { recursive: true })
await writeFile(join(directory, 'rig', 'scene.rml'), buildScene())
await writeFile(join(directory, 'rig', 'rive.yaml'), 'name: mam-v11\nmain: companion_main\nlogs:\n  file: build/rive.log\n  problems: build/problems.log\n')
await writeFile(join(directory, 'capture', 'scene.rml'), buildScene('#F1F4EB'))
await writeFile(join(directory, 'capture', 'rive.yaml'), 'name: mam-v11-capture\nmain: companion_main\n')
console.log(JSON.stringify({ artboard: 'companion_main', nodes: nodeIds.size, shapes: shapeId - 1000, states: allStates.length }))
