const assert = require('node:assert/strict');
const {
  PAGE_SIZE,
  MINI_MAX_NODES,
  layoutQuadrantNodes,
  paginateRadarItems,
  selectMiniQuadrantItems,
  filterRadarItems,
  paperTagHref,
  scoreBars,
  rectsOverlap,
} = require('../web/radar.js');

const TRACKS_8 = [
  'AI 图像与视频创作',
  'AI 语音与实时交互',
  'AI 科研与生命科学',
  '垂直行业 AI 应用',
  'Coding 与软件工程',
  '浏览器与终端 Agent',
  '具身智能与硬件 AI',
  '关键能力与评测拐点',
];

function makeItem(idx, maturity, research, overrides = {}) {
  return {
    slug: `item-${idx}`,
    date: '2026-12-08',
    board: idx % 4 === 3 ? 'challenges' : 'products',
    track: TRACKS_8[idx % TRACKS_8.length],
    stage: ['proto', 'early', 'scale'][idx % 3],
    score: 92 - (idx % 20),
    coords: { maturity, research },
    title: `方向条目 ${idx}`,
    short_label: `应用${idx}`,
    summary: `测试摘要 ${idx}`,
    signals: 'GitHub + HN',
    sources: [{ name: 'GitHub', url: 'https://github.com/example/repo', title: 'Repo' }],
    product_insight: { highlight: '亮点', opportunity: '机会' },
    scientist_insight: { wall: '卡点', idea: '脑洞' },
    paper_tags: ['agent/harness'],
    detail: { why_now: '现在', architecture_or_setup: '架构', bottleneck_and_next: '下一步' },
    ...overrides,
  };
}

// 1. Dynamic non-overlapping layout works for arbitrary N (including dense N=14..16)
for (const count of [1, 6, 10, 14, 15, 16]) {
  const items = [];
  for (let i = 0; i < count; i++) {
    // Cluster several items near the same coordinates to stress collision avoidance
    const m = i < 4 ? 75 : (12 + ((i * 23) % 78));
    const r = i < 4 ? 78 : (15 + ((i * 29) % 74));
    items.push(makeItem(i, m, r));
  }
  const bigPlot = { left: 52, top: 18, width: 612, height: 310 };
  const laid = layoutQuadrantNodes(items, {
    plot: bigPlot,
    dotR: 6.4,
    fontSize: 10.8,
    padX: 22,
    padY: 26,
    boundTopPad: 22,
    boundBottomPad: 20,
    cornerHeight: 20,
    maxLabels: 24,
  });
  assert.equal(laid.length, count);

  // Every node dot stays strictly inside plot bounds
  for (const n of laid) {
    assert.ok(n.cx >= bigPlot.left && n.cx <= bigPlot.left + bigPlot.width, `cx out of bounds: ${n.cx}`);
    assert.ok(n.cy >= bigPlot.top && n.cy <= bigPlot.top + bigPlot.height, `cy out of bounds: ${n.cy}`);
  }

  // Coincident nodes are repelled apart
  if (count >= 4) {
    for (let i = 0; i < 4; i++) {
      for (let j = i + 1; j < 4; j++) {
        const d = Math.hypot(laid[i].cx - laid[j].cx, laid[i].cy - laid[j].cy);
        assert.ok(d > 10, `Coincident nodes too close: ${d}`);
      }
    }
  }

  // All shown labels do not overlap each other on big canvas
  const labeled = laid.filter((n) => n.showLabel && n.box);
  assert.equal(labeled.length, count, `All ${count} labels should show on big canvas`);
  let overlaps = 0;
  for (let i = 0; i < labeled.length; i++) {
    for (let j = i + 1; j < labeled.length; j++) {
      if (rectsOverlap(labeled[i].box, labeled[j].box, 0)) overlaps++;
    }
  }
  assert.equal(overlaps, 0, `Expected 0 overlapping labels for N=${count} on big canvas, got ${overlaps}`);

  // Mini canvas with skipOnCollision caps labels cleanly and has zero overlap
  const miniPlot = { left: 36, top: 10, width: 294, height: 150 };
  const miniLaid = layoutQuadrantNodes(items, {
    plot: miniPlot,
    dotR: 4.6,
    fontSize: 9.4,
    padX: 15,
    padY: 19,
    boundTopPad: 16,
    boundBottomPad: 14,
    cornerHeight: 15,
    maxLabels: count >= 12 ? 9 : 8,
    skipOnCollision: true,
  });
  const miniLabeled = miniLaid.filter((n) => n.showLabel && n.box);
  assert.ok(miniLabeled.length <= (count >= 12 ? 9 : 8), `Mini canvas label cap exceeded: ${miniLabeled.length}`);
  let miniOverlaps = 0;
  for (let i = 0; i < miniLabeled.length; i++) {
    for (let j = i + 1; j < miniLabeled.length; j++) {
      if (rectsOverlap(miniLabeled[i].box, miniLabeled[j].box, 0)) miniOverlaps++;
    }
  }
  assert.equal(miniOverlaps, 0, `Expected 0 overlapping labels for N=${count} on mini canvas, got ${miniOverlaps}`);
}

// 2. Filtering across board, 8 tracks, stage, and multi-term search query
const sample = [
  makeItem(0, 80, 80, { board: 'products', track: 'Coding 与软件工程', stage: 'scale', title: '异步沙箱 Agent' }),
  makeItem(1, 30, 90, { board: 'challenges', track: '关键能力与评测拐点', stage: 'proto', title: 'MCP 权限沙箱墙', paper_tags: ['ai/alignment'] }),
  makeItem(2, 60, 70, { board: 'products', track: 'AI 科研与生命科学', stage: 'early', title: 'Isomorphic AI 制药引擎' }),
];
assert.equal(filterRadarItems(sample, { board: 'products' }).length, 2);
assert.equal(filterRadarItems(sample, { board: 'challenges' }).length, 1);
assert.equal(filterRadarItems(sample, { track: 'AI 科研与生命科学' }).length, 1);
assert.equal(filterRadarItems(sample, { stage: 'proto' }).length, 1);
assert.equal(filterRadarItems(sample, { query: 'alignment mcp' }).length, 1);
assert.equal(filterRadarItems(sample, { query: 'AI新应用 制药' }).length, 1);
assert.equal(filterRadarItems(sample, { query: '不存在的关键词' }).length, 0);

// 3. Paper tag links & score bars
assert.equal(paperTagHref('agent/harness'), 'papers.html?domain=agent&sub=harness');
assert.equal(paperTagHref('rsi/verifier'), 'papers.html?domain=rsi&sub=verifier');
assert.equal(paperTagHref('embodied/world-model'), 'papers.html?domain=embodied&sub=world-model');
assert.equal(paperTagHref('custom-topic'), 'papers.html?q=custom-topic');
assert.equal(scoreBars(92), 5);
assert.equal(scoreBars(80), 4);
assert.equal(scoreBars(70), 3);
assert.equal(scoreBars(58), 2);
assert.equal(scoreBars(40), 1);

// 4. Pagination logic (16 per page, load more, show all, single-track <=16 no extra pager)
assert.equal(PAGE_SIZE, 16);
assert.equal(MINI_MAX_NODES, 24);
const items72 = Array.from({ length: 72 }, (_, i) =>
  makeItem(i, 12 + ((i * 19) % 78), 16 + ((i * 23) % 76), { score: 94 - (i % 20) })
);
const page1 = paginateRadarItems(items72, PAGE_SIZE, false);
assert.equal(page1.shownCount, 16);
assert.equal(page1.totalCount, 72);
assert.equal(page1.remaining, 56);
assert.equal(page1.hasMore, true);

const page2 = paginateRadarItems(items72, PAGE_SIZE * 2, false);
assert.equal(page2.shownCount, 32);
assert.equal(page2.remaining, 40);
assert.equal(page2.hasMore, true);

const shownAll = paginateRadarItems(items72, PAGE_SIZE, true);
assert.equal(shownAll.shownCount, 72);
assert.equal(shownAll.remaining, 0);
assert.equal(shownAll.hasMore, false);

const singleTrack = filterRadarItems(items72, { track: TRACKS_8[0] });
assert.equal(singleTrack.length, 9);
const singleTrackPaged = paginateRadarItems(singleTrack, PAGE_SIZE, false);
assert.equal(singleTrackPaged.shownCount, 9);
assert.equal(singleTrackPaged.hasMore, false);

// 5. Hero mini quadrant node selection caps at 24 while keeping focused slug
const miniSelected = selectMiniQuadrantItems(items72, 'item-71', MINI_MAX_NODES);
assert.equal(miniSelected.length, 24);
assert.equal(miniSelected[0].slug, 'item-71');
const miniSmall = selectMiniQuadrantItems(singleTrack, null, MINI_MAX_NODES);
assert.equal(miniSmall.length, 9);

// 6. High-density N=40, 72, 80 quadrant layouts: strict 0 overlaps & 0 clipping on big & mini canvases
function assertBoxInsidePlot(box, plot, label) {
  assert.ok(box.x >= plot.left, `${label} left clipped: ${box.x} < ${plot.left}`);
  assert.ok(box.x + box.w <= plot.left + plot.width, `${label} right clipped: ${box.x + box.w} > ${plot.left + plot.width}`);
  assert.ok(box.y >= plot.top, `${label} top clipped: ${box.y} < ${plot.top}`);
  assert.ok(box.y + box.h <= plot.top + plot.height, `${label} bottom clipped: ${box.y + box.h} > ${plot.top + plot.height}`);
}

for (const denseN of [40, 72, 80]) {
  const denseItems = [];
  for (let i = 0; i < denseN; i++) {
    // Include realistic tight clusters plus spread across all 4 quadrants
    const m = i < 8 ? (70 + (i % 4) * 3) : (10 + ((i * 29) % 82));
    const r = i < 8 ? (74 + Math.floor(i / 4) * 4) : (14 + ((i * 37) % 78));
    denseItems.push(makeItem(i, m, r, { score: 95 - (i % 22), short_label: `方向节点${i}` }));
  }

  // Big quadrant draws all N dots, labels Top <=18 non-overlapping & strictly in-bounds
  const bigPlot = { left: 52, top: 18, width: 612, height: 310 };
  const bigLaid = layoutQuadrantNodes(denseItems, {
    plot: bigPlot,
    dotR: denseN > 48 ? 4.8 : 5.4,
    fontSize: 10.2,
    padX: 22,
    padY: 26,
    boundTopPad: 22,
    boundBottomPad: 20,
    cornerHeight: 20,
    otherDotPenalty: 24,
    cornerPenalty: 90,
    collisionThreshold: 240,
    maxLabels: 18,
    skipOnCollision: true,
    selectedSlug: 'item-0',
    labelFn: (it) => it.short_label,
  });
  assert.equal(bigLaid.length, denseN);
  for (const n of bigLaid) {
    assert.ok(n.cx >= bigPlot.left && n.cx <= bigPlot.left + bigPlot.width);
    assert.ok(n.cy >= bigPlot.top && n.cy <= bigPlot.top + bigPlot.height);
  }
  const bigLabeled = bigLaid.filter((n) => n.showLabel && n.box);
  assert.ok(bigLabeled.length >= 12 && bigLabeled.length <= 18, `Expected 12..18 labels for N=${denseN}, got ${bigLabeled.length}`);
  for (let i = 0; i < bigLabeled.length; i++) {
    assertBoxInsidePlot(bigLabeled[i].box, bigPlot, `big N=${denseN} #${i}`);
    for (let j = i + 1; j < bigLabeled.length; j++) {
      assert.equal(
        rectsOverlap(bigLabeled[i].box, bigLabeled[j].box, 0),
        false,
        `Big canvas overlap for N=${denseN} between ${bigLabeled[i].item.slug} and ${bigLabeled[j].item.slug}`
      );
    }
  }

  // Mini quadrant caps to 24 dots, labels Top <=9 non-overlapping & strictly in-bounds
  const miniPlot = { left: 36, top: 10, width: 294, height: 150 };
  const miniSubset = selectMiniQuadrantItems(denseItems, 'item-0', MINI_MAX_NODES);
  assert.equal(miniSubset.length, 24);
  const miniLaid = layoutQuadrantNodes(miniSubset, {
    plot: miniPlot,
    dotR: 3.8,
    fontSize: 8.5,
    padX: 14,
    padY: 17,
    boundTopPad: 14,
    boundBottomPad: 12,
    cornerHeight: 13,
    otherDotPenalty: 34,
    cornerPenalty: 55,
    collisionThreshold: 190,
    maxLabels: 9,
    skipOnCollision: true,
    selectedSlug: 'item-0',
    labelFn: (it) => it.short_label,
  });
  assert.equal(miniLaid.length, 24);
  const miniLabeled = miniLaid.filter((n) => n.showLabel && n.box);
  assert.ok(miniLabeled.length >= 5 && miniLabeled.length <= 9, `Expected 5..9 mini labels for N=${denseN}, got ${miniLabeled.length}`);
  for (let i = 0; i < miniLabeled.length; i++) {
    assertBoxInsidePlot(miniLabeled[i].box, miniPlot, `mini N=${denseN} #${i}`);
    for (let j = i + 1; j < miniLabeled.length; j++) {
      assert.equal(
        rectsOverlap(miniLabeled[i].box, miniLabeled[j].box, 0),
        false,
        `Mini canvas overlap for N=${denseN} between ${miniLabeled[i].item.slug} and ${miniLabeled[j].item.slug}`
      );
    }
  }
}

console.log('Radar quadrant non-overlap layout (up to N=80), pagination, filtering, paper tag links, and meter bars verified');
