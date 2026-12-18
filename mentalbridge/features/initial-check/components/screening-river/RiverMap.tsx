'use client'

import { memo, type ReactNode } from 'react'

import {
  BRIDGE_END,
  BRIDGE_START,
  BUTTERFLIES,
  DECORATIONS,
  DUCKS,
  FROG,
  HARBOR,
  RAPIDS,
  RAPIDS_ROCKS,
  REACH_1,
  REACH_2,
  PHQ9_COUNT,
  SIGN_1,
  SIGN_2,
  VIEW_H,
  VIEW_W,
  dock1,
  dock2,
  stationFrame,
  PART_VIEWBOX,
  partStations,
  type Deco,
  type RiverPart,
} from './river-map'

/** Elements the motion loop writes to every frame; React renders them once and never touches them again. */
export interface RiverRefs {
  svg: SVGSVGElement | null
  boat: SVGGElement | null
  hull: SVGPathElement | null
  parked: SVGGElement | null
  waiting: SVGGElement | null
  ducks: Array<SVGGElement | null>
  butterflies: Array<{
    g: SVGGElement | null
    w1: SVGEllipseElement | null
    w2: SVGEllipseElement | null
  }>
  birds: Array<{ g: SVGGElement | null; wings: Array<SVGPathElement | null> }>
  fish: SVGGElement | null
  ripples: Array<SVGCircleElement | null>
  sparks: Array<SVGCircleElement | null>
}

export const BIRD_POOL = 4
export const SPARK_POOL = 18

/** The motion loop reads `refs`; the map attaches its elements through `bind` and never writes to it itself. */
export function createRiver() {
  const refs: RiverRefs = {
    svg: null,
    boat: null,
    hull: null,
    parked: null,
    waiting: null,
    ducks: [],
    butterflies: BUTTERFLIES.map(() => ({ g: null, w1: null, w2: null })),
    birds: Array.from({ length: BIRD_POOL }, () => ({ g: null, wings: [] })),
    fish: null,
    ripples: [],
    sparks: [],
  }
  const bind = {
    svg: (n: SVGSVGElement | null) => void (refs.svg = n),
    boat: (n: SVGGElement | null) => void (refs.boat = n),
    hull: (n: SVGPathElement | null) => void (refs.hull = n),
    parked: (n: SVGGElement | null) => void (refs.parked = n),
    waiting: (n: SVGGElement | null) => void (refs.waiting = n),
    fish: (n: SVGGElement | null) => void (refs.fish = n),
    duck: (i: number, n: SVGGElement | null) => void (refs.ducks[i] = n),
    butterfly: (
      i: number,
      part: 'g' | 'w1' | 'w2',
      n: SVGGElement | SVGEllipseElement | null,
    ) => void (refs.butterflies[i][part] = n as never),
    bird: (i: number, n: SVGGElement | null) => void (refs.birds[i].g = n),
    wing: (i: number, w: number, n: SVGPathElement | null) =>
      void (refs.birds[i].wings[w] = n),
    ripple: (i: number, n: SVGCircleElement | null) =>
      void (refs.ripples[i] = n),
    spark: (i: number, n: SVGCircleElement | null) => void (refs.sparks[i] = n),
  }
  return { refs, bind }
}
export type RiverBind = ReturnType<typeof createRiver>['bind']

const f = (n: number) => n.toFixed(1)

function LeafBoat({
  hull,
  hullRef,
}: {
  hull: string
  hullRef?: (n: SVGPathElement | null) => void
}) {
  return (
    <>
      <path
        d="M-28 2 Q0 20 28 2 Q0 9 -28 2Z"
        fill="rgba(8,60,72,.18)"
        transform="translate(0 4)"
      />
      <path
        ref={hullRef}
        d="M-27 0 Q-14 14 0 14 Q14 14 27 0 Q14 6 0 6 Q-14 6 -27 0Z"
        fill={hull}
      />
      <path
        d="M-24 0 Q0 9 24 0"
        stroke="#e86f4b"
        strokeWidth={2.2}
        fill="none"
      />
    </>
  )
}

const TREE_GREENS = ['#5fb36a', '#4fa35f', '#6fc17a']
const FLOWER_COLORS = ['#ff8fb5', '#ffd45c', '#ffffff', '#c9a3ff']

function DecoShape({ d }: { d: Deco }) {
  switch (d.k) {
    case 'tree': {
      const c = TREE_GREENS[d.v[0]]
      return (
        <>
          <rect x={-2.5} y={-10} width={5} height={12} fill="#8a5a35" />
          <circle cx={-7} cy={-16} r={9} fill={c} />
          <circle cx={6} cy={-17} r={10} fill={c} />
          <circle cx={0} cy={-25} r={10} fill={c} />
          {[1, 3, 5].map((i) =>
            d.v[i] === undefined ? null : (
              <circle
                key={i}
                cx={d.v[i]}
                cy={d.v[i + 1]}
                r={1.8}
                fill="#ff9fb5"
              />
            ),
          )}
        </>
      )
    }
    case 'pine':
      return (
        <>
          <rect x={-2} y={-6} width={4} height={8} fill="#7a4e2d" />
          {(
            [
              [-6, 12],
              [-14, 10],
              [-21, 7],
            ] as const
          ).map(([y, w]) => (
            <path
              key={y}
              d={`M${-w} ${y} L0 ${y - 13} L${w} ${y}Z`}
              fill="#3f8f5a"
            />
          ))}
        </>
      )
    case 'bamboo':
      return (
        <>
          {[-5, 0, 5].map((x) => (
            <g key={x}>
              <rect
                x={x - 1.5}
                y={-30 - x}
                width={3}
                height={32 + x}
                rx={1.5}
                fill="#6aa84f"
              />
              <path
                d={`M${x} ${-24 - x} q7 -3 11 1 q-6 2 -11 -1`}
                fill="#7cc58a"
              />
            </g>
          ))}
        </>
      )
    case 'bush':
      return (
        <>
          {(
            [
              [-6, 6],
              [0, 8],
              [7, 5.5],
            ] as const
          ).map(([x, r]) => (
            <circle key={x} cx={x} cy={-r} r={r} fill="#59ad66" />
          ))}
          <circle cx={2} cy={-9} r={1.6} fill="#ffd45c" />
        </>
      )
    case 'flowers':
      return (
        <>
          {[1, 3, 5, 7, 9].map((i) => (
            <g key={i}>
              <rect
                x={d.v[i] - 0.5}
                y={d.v[i + 1]}
                width={1}
                height={5}
                fill="#4f9a5a"
              />
              <circle
                cx={d.v[i]}
                cy={d.v[i + 1]}
                r={2.2}
                fill={FLOWER_COLORS[d.v[0]]}
              />
            </g>
          ))}
        </>
      )
    case 'rock':
      return (
        <>
          <ellipse cx={0} cy={-3} rx={8} ry={5.5} fill="#a8b5b2" />
          <ellipse cx={-2} cy={-5} rx={3} ry={1.6} fill="#c9d3d0" />
        </>
      )
    case 'reeds':
      return (
        <>
          {[-4, 0, 4].map((x) => (
            <g key={x}>
              <path
                d={`M${x} 0 q${x / 2} -10 ${x} -18`}
                stroke="#4f9a5a"
                strokeWidth={1.6}
                fill="none"
              />
              <rect
                x={x - 1.5 + x / 2}
                y={-20}
                width={3}
                height={7}
                rx={1.5}
                fill="#8a5a35"
              />
            </g>
          ))}
        </>
      )
    default:
      return (
        <>
          <rect x={-12} y={-14} width={24} height={14} fill="#f6e7c8" />
          <path d="M-16 -13 L0 -26 L16 -13Z" fill="#c2463d" />
          <rect x={-3} y={-9} width={6} height={9} fill="#8a5a35" />
        </>
      )
  }
}

function Sky() {
  return (
    <>
      <rect
        x={-500}
        y={-420}
        width={1640}
        height={1600}
        fill="url(#sr-meadow)"
      />
      <rect x={-500} y={-420} width={1640} height={510} fill="url(#sr-sky)" />
      <circle cx={540} cy={26} r={30} fill="#fff3c4" opacity={0.5} />
      <circle cx={540} cy={26} r={16} fill="#fff6cf" />
      <path
        d="M-500 90 V80 L-260 80 L-200 46 L-140 70 L-60 30 L20 64 L90 36 L170 66 L250 28 L330 62 L420 34 L500 60 L580 30 L660 58 L740 40 L900 64 L1140 64 V90Z"
        fill="#a8c9dc"
        opacity={0.75}
      />
      <path
        d="M-500 92 H-260 Q-120 64 0 84 T260 80 T520 76 T900 84 H1140 V110 H-500Z"
        fill="#a6d487"
      />
      {(
        [
          [60, 18, 1],
          [300, 10, 0.8],
          [620, 30, 0.9],
        ] as const
      ).map(([x, y, s]) => (
        <g
          key={x}
          className="sr-drift"
          style={{ animationDelay: `${-x / 12}s` }}
        >
          <g transform={`translate(${x} ${y}) scale(${s})`}>
            {(
              [
                [0, 9],
                [11, 12],
                [24, 8],
              ] as const
            ).map(([cx, r]) => (
              <circle key={cx} cx={cx} cy={0} r={r} fill="#fff" opacity={0.9} />
            ))}
          </g>
        </g>
      ))}
      {(
        [
          [140, 34, '#ee6b4d', '#ffd45c'],
          [430, 22, '#1fa3b8', '#ffffff'],
        ] as const
      ).map(([x, y, a, b]) => (
        <g
          key={x}
          className="sr-bob"
          style={{ animationDelay: `${-x / 100}s` }}
        >
          <ellipse cx={x} cy={y} rx={11} ry={13} fill={a} />
          <path
            d={`M${x - 4} ${y - 12} Q${x} ${y} ${x - 4} ${y + 12}`}
            stroke={b}
            strokeWidth={3}
            fill="none"
          />
          <rect
            x={x - 4}
            y={y + 15}
            width={8}
            height={6}
            rx={1.5}
            fill="#b57a4b"
          />
        </g>
      ))}
    </>
  )
}

function Rivers() {
  return (
    <>
      {[REACH_1.d, REACH_2.d].map((d) => (
        <g key={d} fill="none" strokeLinecap="round">
          <path d={d} stroke="#f1e4b3" strokeWidth={62} />
          <path d={d} stroke="#3fb5c9" strokeWidth={46} />
          <path d={d} stroke="#1f8ea6" strokeWidth={14} opacity={0.3} />
          <path
            d={d}
            stroke="#d7f6f8"
            strokeWidth={2.4}
            strokeDasharray="12 28"
            className="sr-flow-water"
            opacity={0.9}
          />
        </g>
      ))}
      <ellipse {...RAPIDS} fill="#f1e4b3" />
      <ellipse cx={RAPIDS.cx} cy={RAPIDS.cy} rx={140} ry={18} fill="#56c0d0" />
      {RAPIDS_ROCKS.map((r, k) => (
        <g key={k}>
          <ellipse
            cx={r.x}
            cy={r.y}
            rx={r.rx}
            ry={r.ry}
            fill={k % 2 ? '#9aa8a6' : '#b6c2bf'}
          />
          <path
            d={`M${r.x - 9} ${r.y + 6} q4 -4 8 0 q4 4 8 0`}
            stroke="#fff"
            strokeWidth={1.6}
            fill="none"
            className="sr-foam"
            style={{ animationDelay: `${-k * 0.3}s` }}
          />
        </g>
      ))}
    </>
  )
}

function Bridge() {
  const ang =
    (Math.atan2(BRIDGE_END.y - BRIDGE_START.y, BRIDGE_END.x - BRIDGE_START.x) *
      180) /
    Math.PI
  const len = Math.hypot(
    BRIDGE_END.x - BRIDGE_START.x,
    BRIDGE_END.y - BRIDGE_START.y,
  )
  const planks: number[] = []
  for (let x = 0; x < len; x += 9) planks.push(x)
  const posts: number[] = []
  for (let i = 0; i <= 5; i++) posts.push((len / 5) * i)
  return (
    <>
      {[dock1(), dock2()].map((d, i) => (
        <g
          key={i}
          transform={`translate(${f(d.x)} ${f(d.y)}) rotate(${f(ang)})`}
        >
          <rect x={-13} y={-6} width={26} height={12} rx={2} fill="#8a5a35" />
          {[-9, -3, 3, 9].map((x) => (
            <rect
              key={x}
              x={x - 1.5}
              y={-5}
              width={3}
              height={10}
              fill="#c9925f"
            />
          ))}
        </g>
      ))}
      <g
        transform={`translate(${BRIDGE_START.x} ${BRIDGE_START.y}) rotate(${f(ang)})`}
      >
        <rect
          x={-4}
          y={-13}
          width={len + 8}
          height={26}
          rx={4}
          fill="rgba(8,60,72,.18)"
          transform="translate(3 5)"
        />
        <rect
          x={-4}
          y={-12}
          width={len + 8}
          height={24}
          rx={4}
          fill="#a9693e"
        />
        {planks.map((x) => (
          <rect
            key={x}
            x={x}
            y={-11}
            width={6.5}
            height={22}
            rx={1.2}
            fill={x % 18 ? '#d9a273' : '#cf9563'}
          />
        ))}
        <rect
          x={-4}
          y={-14}
          width={len + 8}
          height={3.4}
          rx={1.7}
          fill="#6f4426"
        />
        <rect
          x={-4}
          y={10.6}
          width={len + 8}
          height={3.4}
          rx={1.7}
          fill="#6f4426"
        />
        {posts.map((x) => (
          <g key={x}>
            <circle cx={x} cy={-12.3} r={2.6} fill="#5a361d" />
            <circle cx={x} cy={12.3} r={2.6} fill="#5a361d" />
          </g>
        ))}
        {[-6, len + 6].map((x) => (
          <g key={x}>
            <rect x={x - 2} y={-26} width={4} height={14} fill="#5a361d" />
            <circle cx={x} cy={-28} r={5} fill="#e2574c" />
            <circle cx={x} cy={-28} r={9} fill="url(#sr-glow)" opacity={0.7} />
          </g>
        ))}
      </g>
      {(
        [
          [SIGN_2, 'Phần 2 · Lo âu', 84, '#f2b84b', 22],
          [SIGN_1, 'Phần 1 · Tâm trạng', 96, '#f7b3c9', 20],
        ] as const
      ).map(([at, text, w, fill, post]) => (
        <g
          key={text}
          className="sr-sign"
          transform={`translate(${at.x} ${at.y})`}
        >
          <rect x={-1.5} y={0} width={3} height={post} fill="#6f4426" />
          <rect x={-w / 2} y={-14} width={w} height={18} rx={5} fill={fill} />
          <text x={0} y={-5}>
            {text}
          </text>
        </g>
      ))}
    </>
  )
}

const BUNTING = [
  '#ee6b4d',
  '#ffd45c',
  '#3fb5c9',
  '#ff8fb5',
  '#7cc58a',
  '#ee6b4d',
  '#ffd45c',
]

function Harbor({ near }: { near: boolean }) {
  return (
    <g
      className={`sr-harbor${near ? ' near' : ''}`}
      transform={`translate(${HARBOR.x} ${HARBOR.y})`}
    >
      <circle className="sr-glow" cx={0} cy={-16} r={70} fill="url(#sr-glow)" />
      <rect x={-86} y={4} width={70} height={10} rx={2} fill="#b77a4b" />
      <rect x={-26} y={-28} width={52} height={32} fill="#f3ddb0" />
      <path d="M-40 -26 Q0 -48 40 -26 L34 -22 Q0 -38 -34 -22Z" fill="#c2463d" />
      <path
        d="M-44 -24 q-6 -2 -6 -8 M44 -24 q6 -2 6 -8"
        stroke="#c2463d"
        strokeWidth={3}
        fill="none"
        strokeLinecap="round"
      />
      <rect x={-7} y={-18} width={14} height={22} rx={7} fill="#7a4e2d" />
      <path
        d="M-60 -40 Q0 -20 60 -40"
        stroke="#6f4426"
        strokeWidth={1.2}
        fill="none"
      />
      {BUNTING.map((c, k) => {
        const x = -50 + k * 16.6
        const y = -40 + 20 * (1 - Math.pow(x / 60, 2)) * 0.5
        return (
          <path
            key={k}
            className="sr-flag"
            d={`M${f(x - 4)} ${f(y)} L${f(x + 4)} ${f(y)} L${f(x)} ${f(y + 9)}Z`}
            fill={c}
            style={{ animationDelay: `${-k * 0.25}s` }}
          />
        )
      })}
      {[-34, 34].map((x) => (
        <g key={x}>
          <circle cx={x} cy={-12} r={5.5} fill="#e2574c" />
          <circle
            className="sr-glow"
            cx={x}
            cy={-12}
            r={14}
            fill="url(#sr-glow)"
          />
        </g>
      ))}
    </g>
  )
}

/** Everything that never changes while answering: sky, water, bank, bridge, harbor shell and the animals' elements. */
const Scenery = memo(function Scenery({ bind }: { bind: RiverBind }) {
  return (
    <>
      <Sky />
      <Rivers />
      {DECORATIONS.map((d, i) => (
        <g
          key={i}
          transform={`translate(${f(d.x)} ${f(d.y)}) scale(${d.s.toFixed(2)})`}
        >
          <g
            className={d.sway === null ? undefined : 'sr-sway'}
            style={
              d.sway === null
                ? undefined
                : { animationDelay: `${d.sway.toFixed(2)}s` }
            }
          >
            <DecoShape d={d} />
          </g>
        </g>
      ))}
      <g className="sr-bridge">
        <Bridge />
      </g>
      <g className="sr-animals">
        {DUCKS.map((_, i) => (
          <g key={i} ref={(n) => bind.duck(i, n)}>
            <ellipse cx={0} cy={0} rx={7} ry={4.6} fill="#fff" />
            <circle cx={5.5} cy={-3.5} r={3.3} fill="#2f8a5c" />
            <path d="M8.4 -3.5 l3.2 .9 -3.2 1Z" fill="#f2a03a" />
            <path
              d="M-6 -1 q3 -3 6 0"
              stroke="#cfd8d5"
              fill="none"
              strokeWidth={1}
            />
          </g>
        ))}
        {BUTTERFLIES.map((b, k) => (
          <g
            key={k}
            ref={(n) => bind.butterfly(k, 'g', n)}
            transform={`translate(${b.x} ${b.y})`}
          >
            <ellipse
              ref={(n) => bind.butterfly(k, 'w1', n)}
              cx={-3}
              cy={0}
              rx={3.5}
              ry={2.6}
              fill={b.color}
            />
            <ellipse
              ref={(n) => bind.butterfly(k, 'w2', n)}
              cx={3}
              cy={0}
              rx={3.5}
              ry={2.6}
              fill={b.color}
            />
            <rect x={-0.6} y={-2.5} width={1.2} height={5} fill="#3b3b3b" />
          </g>
        ))}
        <g transform={`translate(${f(FROG.x)} ${f(FROG.y)})`}>
          <circle r={8} fill="#4fa35f" />
          <path d="M0 0 L8 -2 L8 2Z" fill="#cfe9b0" />
          <g className="sr-bob">
            <ellipse cx={0} cy={-2} rx={5} ry={3.6} fill="#7cc58a" />
            <circle cx={-2.2} cy={-5} r={1.8} fill="#7cc58a" />
            <circle cx={2.2} cy={-5} r={1.8} fill="#7cc58a" />
            <circle cx={-2.2} cy={-5.3} r={0.8} fill="#17302a" />
            <circle cx={2.2} cy={-5.3} r={0.8} fill="#17302a" />
          </g>
        </g>
        {Array.from({ length: BIRD_POOL }, (_, i) => (
          <g key={i} ref={(n) => bind.bird(i, n)} visibility="hidden">
            {[0, 1, 2].map((w) => (
              <path
                key={w}
                ref={(n) => bind.wing(i, w, n)}
                stroke="#2e4a48"
                strokeWidth={1.6}
                fill="none"
                strokeLinecap="round"
              />
            ))}
          </g>
        ))}
      </g>
      <g className="sr-fx">
        <g ref={(n) => bind.fish(n)} visibility="hidden">
          <ellipse cx={0} cy={0} rx={6} ry={3} fill="#f28c38" />
          <path d="M-5 0 l-5 -3.5 v7Z" fill="#f28c38" />
          <circle cx={3} cy={-0.8} r={0.9} fill="#17302a" />
        </g>
        {[0, 1].map((i) => (
          <circle
            key={i}
            ref={(n) => bind.ripple(i, n)}
            r={2}
            fill="none"
            stroke="#e8fbfc"
            strokeWidth={1.6}
            opacity={0}
          />
        ))}
        {Array.from({ length: SPARK_POOL }, (_, i) => (
          <circle
            key={i}
            ref={(n) => bind.spark(i, n)}
            r={1.8}
            fill="#fff3a3"
            opacity={0}
          />
        ))}
      </g>
    </>
  )
})

function Stations({
  stepIndex,
  answered,
  part,
}: {
  stepIndex: number
  answered: readonly number[]
  part?: RiverPart
}) {
  const [first, end] = partStations(part)
  return (
    <>
      {Array.from({ length: end - first }, (_, k) => {
        const i = first + k
        const a = stationFrame(i)
        const pink = i < PHQ9_COUNT
        const done = answered.includes(i)
        return (
          <g
            key={i}
            className={`sr-st${done ? ' done' : ''}${i === stepIndex ? ' cur' : ''}`}
            data-station={i}
            transform={`translate(${f(a.x)} ${f(a.y)})`}
          >
            <circle className="sr-pad" r={11} />
            <circle className="sr-ring" r={12} />
            <text className="sr-n" y={0.5}>
              {pink ? i + 1 : i - PHQ9_COUNT + 1}
            </text>
            <g className="sr-bloom">
              {[0, 1, 2, 3, 4, 5].map((k) => (
                <ellipse
                  key={k}
                  cx={0}
                  cy={-5.5}
                  rx={3.4}
                  ry={6.4}
                  fill={pink ? '#ff8fb5' : '#ffd45c'}
                  transform={`rotate(${k * 60})`}
                />
              ))}
              <circle r={3} fill={pink ? '#ffd45c' : '#fff3c4'} />
            </g>
          </g>
        )
      })}
    </>
  )
}

export function RiverMap({
  stepIndex,
  answered,
  bind,
  part,
}: {
  stepIndex: number
  answered: readonly number[]
  bind: RiverBind
  part?: RiverPart
}): ReactNode {
  const d1 = dock1()
  const d2 = dock2()
  return (
    <svg
      ref={(n) => bind.svg(n)}
      className="sr-map"
      viewBox={part ? PART_VIEWBOX[part] : `0 0 ${VIEW_W} ${VIEW_H}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="sr-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#bfe3f0" />
          <stop offset="1" stopColor="#eaf6ee" />
        </linearGradient>
        <linearGradient id="sr-meadow" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#cfe9b0" />
          <stop offset="1" stopColor="#b8dc8a" />
        </linearGradient>
        <radialGradient id="sr-glow">
          <stop offset="0" stopColor="#ffe9a3" />
          <stop offset="1" stopColor="#ffe9a3" stopOpacity={0} />
        </radialGradient>
      </defs>
      <Scenery bind={bind} />
      <Stations stepIndex={stepIndex} answered={answered} part={part} />
      <Harbor near={stepIndex >= 14} />
      <g
        ref={(n) => bind.parked(n)}
        transform={`translate(${f(d1.x)} ${f(d1.y)})`}
        opacity={0}
      >
        <LeafBoat hull="#1e7a52" />
      </g>
      <g
        ref={(n) => bind.waiting(n)}
        transform={`translate(${f(d2.x)} ${f(d2.y)})`}
      >
        <g className="sr-bob">
          <LeafBoat hull="#c98a2c" />
        </g>
      </g>
      <g ref={(n) => bind.boat(n)} visibility="hidden">
        <LeafBoat hull="#1e7a52" hullRef={(n) => bind.hull(n)} />
      </g>
    </svg>
  )
}
