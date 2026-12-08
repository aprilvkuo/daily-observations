const assert = require('node:assert/strict');
const {
  layoutQuadrantNodes,
  filterRadarItems,
  paperTagHref,
  scoreBars,
  rectsOverlap,
} = require('../web/radar.js');

function makeItem(idx, maturity, research, overrides = {}) {
  return {
    slug: `item-${idx}`,
    date: '2026-12-08',
    board: idx % 2 === 0 ? 'products' : 'challenges',
    track: ['Coding & DevOps', 'Browser & OS', '垂直工作流', 'Agent Infra', 'Voice & 多模态'][idx % 5],
    stage: ['proto', 'early', 'scale'][idx % 3],
    score: 90 - (idx % 20),
    coords: { maturity, research },
    title: `方向条目 ${idx}`,
    short_label: `方向${idx}`,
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

// 1. Dynamic non-overlapping layout works for arbitrary N (including dense/coincident nodes)
for (const count of [1, 6, 10, 14]) {
  const items = [];
  for (let i = 0; i < count; i++) {
    // Cluster several items near the same coordinates to stress collision avoidance
    const m = i < 4 ? 75 : (15 + ((i * 23) % 75));
    const r = i < 4 ? 78 : (18 + ((i * 29) % 72));
    items.push(makeItem(i, m, r));
  }
  const plot = { left: 52, top: 18, width: 612, height: 266 };
  const laid = layoutQuadrantNodes(items, { plot, dotR: 6.8, fontSize: 11.5, maxLabels: 14 });
  assert.equal(laid.length, count);

  // Every node dot stays strictly inside plot bounds
  for (const n of laid) {
    assert.ok(n.cx >= plot.left && n.cx <= plot.left + plot.width, `cx out of bounds: ${n.cx}`);
    assert.ok(n.cy >= plot.top && n.cy <= plot.top + plot.height, `cy out of bounds: ${n.cy}`);
  }

  // Coincident nodes are repelled apart
  if (count >= 4) {
    for (let i = 0; i < 4; i++) {
      for (let j = i + 1; j < 4; j++) {
        const d = Math.hypot(laid[i].cx - laid[j].cx, laid[i].cy - laid[j].cy);
        assert.ok(d > 8, `Coincident nodes too close: ${d}`);
      }
    }
  }

  // Shown labels do not overlap each other on spacious big canvas
  const labeled = laid.filter((n) => n.showLabel && n.box);
  let overlaps = 0;
  for (let i = 0; i < labeled.length; i++) {
    for (let j = i + 1; j < labeled.length; j++) {
      if (rectsOverlap(labeled[i].box, labeled[j].box, 0)) overlaps++;
    }
  }
  assert.equal(overlaps, 0, `Expected 0 overlapping labels for N=${count}, got ${overlaps}`);
}

// 2. Filtering across board, track, stage, and multi-term search query
const sample = [
  makeItem(0, 80, 80, { board: 'products', track: 'Coding & DevOps', stage: 'scale', title: '异步沙箱 Agent' }),
  makeItem(1, 30, 90, { board: 'challenges', track: 'Agent Infra', stage: 'proto', title: 'MCP 权限沙箱墙', paper_tags: ['ai/alignment'] }),
  makeItem(2, 60, 70, { board: 'products', track: 'Browser & OS', stage: 'early', title: '语义编译浏览器' }),
];
assert.equal(filterRadarItems(sample, { board: 'products' }).length, 2);
assert.equal(filterRadarItems(sample, { board: 'challenges' }).length, 1);
assert.equal(filterRadarItems(sample, { track: 'Browser & OS' }).length, 1);
assert.equal(filterRadarItems(sample, { stage: 'proto' }).length, 1);
assert.equal(filterRadarItems(sample, { query: 'alignment mcp' }).length, 1);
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

console.log('Radar quadrant non-overlap layout, filtering, paper tag links, and meter bars verified');
