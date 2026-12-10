import assert from 'node:assert/strict';
import { test } from 'vitest';
import { buildConstellationLayout, buildHorizon3DNodes } from './constellationLogic';
import { buildHorizonSegments } from './lookBackLogic';
import { LOOK_BACK_MOCK_DATA } from './look-back-view-fixture';

test('buildConstellationLayout generates 14 spatial nodes split across Week 1 and Week 2', () => {
  const ch1 = LOOK_BACK_MOCK_DATA.chapters[0];
  const layout = buildConstellationLayout(ch1.days);

  assert.equal(layout.nodes.length, 14);
  assert.equal(layout.nodes.filter((n) => n.week === 1).length, 7);
  assert.equal(layout.nodes.filter((n) => n.week === 2).length, 7);
  assert.equal(layout.nodes.filter((n) => n.kind === 'recorded').length, 11);
  assert.equal(layout.nodes.filter((n) => n.kind === 'unrecorded').length, 3);
  assert.ok(layout.edges.some((e) => e.kind === 'bridge'));
  assert.ok(layout.edges.some((e) => e.kind === 'sequence'));
});

test('buildConstellationLayout elevates higher emotion levels above lower ones', () => {
  const ch1 = LOOK_BACK_MOCK_DATA.chapters[0];
  const layout = buildConstellationLayout(ch1.days);

  const dayLevel5 = layout.nodes.find((n) => n.emotionLevel === 5);
  const dayLevel1 = layout.nodes.find((n) => n.emotionLevel === 1);
  assert.ok(dayLevel5 && dayLevel1);
  assert.ok(dayLevel5.pos3d.y > dayLevel1.pos3d.y);
});

test('buildConstellationLayout marks remaining slots as future for running chapters', () => {
  const running = LOOK_BACK_MOCK_DATA.running!;
  const layout = buildConstellationLayout(running.days ?? [], {
    isRunning: true,
    currentDay: running.currentDay,
    lengthDays: running.lengthDays,
  });

  assert.equal(layout.nodes.length, 14);
  assert.equal(layout.nodes.filter((n) => n.kind !== 'future').length, running.currentDay);
  assert.equal(layout.nodes.filter((n) => n.kind === 'future').length, 14 - running.currentDay);
  assert.equal(layout.edges.filter((e) => e.kind === 'bridge').length, 0);
});

test('buildHorizon3DNodes maps all elapsed days across chapters monotonically on X', () => {
  const segments = buildHorizonSegments(LOOK_BACK_MOCK_DATA);
  const nodes = buildHorizon3DNodes(segments);

  assert.equal(nodes.length, 30);
  for (let i = 1; i < nodes.length; i += 1) {
    assert.ok(nodes[i].pos3d.x > nodes[i - 1].pos3d.x);
  }
});

test('buildConstellationLayout compactTwoRows stacks Week 1 above Week 2 with clean spacing', () => {
  const ch1 = LOOK_BACK_MOCK_DATA.chapters[0];
  const layout = buildConstellationLayout(ch1.days, { compactTwoRows: true });

  const week1 = layout.nodes.filter((n) => n.week === 1);
  const week2 = layout.nodes.filter((n) => n.week === 2);
  const minWeek1Y = Math.min(...week1.map((n) => n.pos3d.y));
  const maxWeek2Y = Math.max(...week2.map((n) => n.pos3d.y));
  assert.ok(minWeek1Y > maxWeek2Y);

  for (let i = 1; i < week1.length; i += 1) {
    assert.ok(week1[i].pos3d.x - week1[i - 1].pos3d.x >= 0.7);
  }
  for (let i = 1; i < week2.length; i += 1) {
    assert.ok(week2[i].pos3d.x - week2[i - 1].pos3d.x >= 0.7);
  }
});
