import { getEmotionAriaLabel, type HorizonChapterSegment } from './lookBackLogic';
import type { ChapterDayEntry, EmotionLevel } from './look-back-view-model';

export type SkyViewMode = 'bands' | 'constellation';

export interface Point3D {
  x: number;
  y: number;
  z: number;
}

export interface ConstellationNode {
  index: number;
  dayNumber: number;
  week: 1 | 2;
  kind: 'recorded' | 'unrecorded' | 'future';
  localDate?: string;
  emotionLevel: EmotionLevel | null;
  ariaLabel: string;
  pos3d: Point3D;
}

export interface ConstellationEdge {
  fromIndex: number;
  toIndex: number;
  kind: 'sequence' | 'bridge' | 'resonance';
  week: 1 | 2 | 'bridge';
}

export interface ConstellationLayout {
  nodes: ConstellationNode[];
  edges: ConstellationEdge[];
}

export interface HorizonNode3D {
  index: number;
  chapterNumber: number;
  localDate: string;
  emotionLevel: EmotionLevel | null;
  pos3d: Point3D;
}

function emotionToAltitude(level: EmotionLevel | null): number {
  switch (level) {
    case 5:
      return 1.75;
    case 4:
      return 1.05;
    case 3:
      return 0.25;
    case 2:
      return -0.55;
    case 1:
      return -1.25;
    case null:
      return -1.55;
  }
}

/**
 * Generates deterministic 3D coordinates and star-map connections for a 14-day chapter.
 * Week 1 occupies the left celestial arc and Week 2 flows across the right arc with subtle
 * depth parallax (z) and elevation driven by recorded emotionLevel (never color-judged).
 */
export function buildConstellationLayout(
  days: ChapterDayEntry[],
  options?: {
    isRunning?: boolean;
    currentDay?: number;
    lengthDays?: number;
    compactTwoRows?: boolean;
  },
): ConstellationLayout {
  const isRunning = Boolean(options?.isRunning);
  const currentDay = options?.currentDay ?? days.length;
  const totalSlots = options?.lengthDays ?? 14;
  const compactTwoRows = Boolean(options?.compactTwoRows);

  const nodes: ConstellationNode[] = [];

  for (let i = 0; i < totalSlots; i += 1) {
    const week: 1 | 2 = i < 7 ? 1 : 2;
    const isFuture = isRunning && i >= currentDay;
    const dayEntry = !isFuture ? days[i] : undefined;

    const kind: ConstellationNode['kind'] = isFuture
      ? 'future'
      : dayEntry && dayEntry.emotionLevel !== null
        ? 'recorded'
        : 'unrecorded';

    const emotionLevel = !isFuture && dayEntry ? dayEntry.emotionLevel : null;
    const ariaLabel = isFuture
      ? `Ngày ${i + 1}: chưa tới`
      : dayEntry
        ? getEmotionAriaLabel(dayEntry.localDate, dayEntry.emotionLevel)
        : `Ngày ${i + 1}: chưa tới`;

    const t = totalSlots > 1 ? i / (totalSlots - 1) : 0.5;
    const baseY = isFuture ? -1.15 : emotionToAltitude(emotionLevel);

    let x: number;
    let y: number;
    let z: number;

    if (compactTwoRows) {
      // Narrow mobile (<560px): 7 stars per celestial band so labels never collide horizontally
      const slotInWeek = i % 7;
      const weekT = slotInWeek / 6;
      x = (weekT - 0.5) * 5.2;
      const tierCenterY = week === 1 ? 1.15 : -0.78;
      const tierOffsetY = baseY * 0.36;
      const futureWave = kind !== 'recorded' ? (slotInWeek % 2 === 0 ? 0.14 : -0.14) : 0;
      y = tierCenterY + tierOffsetY + Math.sin(weekT * Math.PI) * 0.2 + futureWave;
      z = Math.sin(slotInWeek * 0.85 + (week === 2 ? 0.6 : 0)) * 0.42;
    } else {
      // Desktop / tablet: wide horizontal two-week celestial span [-5.5, +5.5]
      const weekGapOffset = week === 2 ? 0.45 : -0.45;
      const organicWaveX = Math.sin(i * 0.9) * 0.05;
      x = (t - 0.5) * 10.1 + weekGapOffset + organicWaveX;

      const futureStagger = kind !== 'recorded' ? (i % 2 === 0 ? 0.16 : -0.1) : 0;
      const arcLift = Math.sin(t * Math.PI) * 0.36 + Math.cos(i * 1.45) * 0.14 + futureStagger;
      y = baseY + arcLift;

      // Restrained 3D depth so perspective foreshortening never bunches nodes horizontally
      z = Math.sin(i * 0.68 + (week === 2 ? 0.4 : 0)) * 0.68;
    }

    nodes.push({
      index: i,
      dayNumber: i + 1,
      week,
      kind,
      localDate: dayEntry?.localDate,
      emotionLevel,
      ariaLabel,
      pos3d: {
        x: Number(x.toFixed(3)),
        y: Number(y.toFixed(3)),
        z: Number(z.toFixed(3)),
      },
    });
  }

  const edges: ConstellationEdge[] = [];

  // 1. Sequential filaments within each week (across non-future days)
  for (let i = 1; i < nodes.length; i += 1) {
    const prev = nodes[i - 1];
    const curr = nodes[i];
    if (prev.kind === 'future' || curr.kind === 'future') continue;

    if (prev.week === curr.week) {
      edges.push({
        fromIndex: prev.index,
        toIndex: curr.index,
        kind: 'sequence',
        week: curr.week,
      });
    } else {
      edges.push({
        fromIndex: prev.index,
        toIndex: curr.index,
        kind: 'bridge',
        week: 'bridge',
      });
    }
  }

  // 2. Subtle harmonic constellation chords linking same-level recorded days (at least 2 days apart, capped at 4)
  const recordedNodes = nodes.filter((n) => n.kind === 'recorded' && n.emotionLevel !== null);
  let resonanceCount = 0;
  for (let a = 0; a < recordedNodes.length && resonanceCount < 4; a += 1) {
    for (let b = a + 1; b < recordedNodes.length && resonanceCount < 4; b += 1) {
      const nodeA = recordedNodes[a];
      const nodeB = recordedNodes[b];
      if (
        nodeA.emotionLevel === nodeB.emotionLevel &&
        nodeB.index - nodeA.index >= 2 &&
        nodeB.index - nodeA.index <= 6
      ) {
        edges.push({
          fromIndex: nodeA.index,
          toIndex: nodeB.index,
          kind: 'resonance',
          week: nodeA.week === nodeB.week ? nodeA.week : 'bridge',
        });
        resonanceCount += 1;
        break;
      }
    }
  }

  return { nodes, edges };
}

/**
 * Maps multi-chapter HorizonStrip segments onto a continuous 3D scenic ridge span
 * for the subtle Three.js Horizon backdrop.
 */
export function buildHorizon3DNodes(segments: HorizonChapterSegment[]): HorizonNode3D[] {
  const flat: Array<{ chapterNumber: number; day: ChapterDayEntry }> = [];
  for (const seg of segments) {
    for (const day of seg.days) {
      flat.push({ chapterNumber: seg.chapterNumber, day });
    }
  }
  const total = flat.length;
  if (total === 0) return [];

  return flat.map((entry, idx) => {
    const t = total > 1 ? idx / (total - 1) : 0.5;
    const x = (t - 0.5) * 14.0;
    const lvl = entry.day.emotionLevel;
    const y =
      lvl === null
        ? -0.35
        : ((lvl - 3) / 2) * 0.85 + 0.45;
    const z = Math.sin(t * Math.PI * 2.2) * 0.45;

    return {
      index: idx,
      chapterNumber: entry.chapterNumber,
      localDate: entry.day.localDate,
      emotionLevel: lvl,
      pos3d: {
        x: Number(x.toFixed(3)),
        y: Number(y.toFixed(3)),
        z: Number(z.toFixed(3)),
      },
    };
  });
}
