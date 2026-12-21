const assert = require('node:assert/strict');
const { filterPapers, resolveSubFromTrack, groupPapers, venueGroupName } = require('../web/library.js');

const papers = [
  {
    slug: 'older',
    date: '2026-10-25',
    search: 'attention vaswani transformer 1706.03762',
    domain: 'ai',
    sub: 'architecture',
    evidence: 'A',
    methods: ['Transformer'],
    tags: ['domain:ai', 'sub:architecture', 'evidence:A', 'AI', 'Transformer'],
  },
  {
    slug: 'newer',
    date: '2026-10-27',
    search: 'agent memory 论文',
    domain: 'agent',
    sub: 'memory',
    evidence: 'B',
    methods: ['Memory / Reflection'],
    tags: ['domain:agent', 'sub:memory', 'evidence:B', 'Agent', 'Memory / Reflection'],
  },
  {
    slug: 'other',
    date: '2026-10-26',
    search: 'attention test code evolution',
    domain: 'rsi',
    sub: '',
    track: 'L2',
    evidence: 'B',
    methods: ['Code Evolution'],
    tags: ['AI', 'track:L2', 'evidence:B', 'Code Evolution'],
  },
  {
    slug: 'skill-sp',
    date: '2026-12-06',
    search: 'skill self-play verifiable reward',
    domain: 'rsi',
    sub: 'model',
    evidence: 'A',
    methods: ['Self-Play', 'Skill Library'],
    tags: ['domain:rsi', 'sub:model', 'evidence:A', 'Self-Play', 'Skill Library'],
  },
];

// Legacy positional signature remains fully compatible
assert.deepEqual(filterPapers(papers, '', '', 'desc').map((p) => p.slug), ['skill-sp', 'newer', 'other', 'older']);
assert.deepEqual(filterPapers(papers, '', '', 'asc').map((p) => p.slug), ['older', 'other', 'newer', 'skill-sp']);
assert.deepEqual(filterPapers(papers, ' ATTENTION  vaswani ', 'AI', 'desc').map((p) => p.slug), ['older']);
assert.equal(filterPapers(papers, '1706.03762', '', 'desc').length, 1);
assert.equal(filterPapers(papers, '论文', 'Agent', 'desc').length, 1);
assert.equal(filterPapers(papers, 'missing', '', 'desc').length, 0);
assert.equal(filterPapers(papers, 'attention', 'Agent', 'desc').length, 0);
assert.deepEqual(filterPapers(papers, '', '', 'desc', 'L2').map((p) => p.slug), ['other']);

// New structured two-tier + evidence + method tag filtering
assert.equal(resolveSubFromTrack('L1'), 'model');
assert.equal(resolveSubFromTrack('L2'), 'harness');
assert.equal(resolveSubFromTrack('L3'), 'harness');
assert.equal(resolveSubFromTrack('L4'), 'data');
assert.equal(resolveSubFromTrack('L5'), 'verifier');
assert.equal(resolveSubFromTrack('L6'), 'verifier');

assert.deepEqual(filterPapers(papers, { domain: 'rsi' }).map((p) => p.slug), ['skill-sp', 'other']);
assert.deepEqual(filterPapers(papers, { domain: 'rsi', sub: 'harness' }).map((p) => p.slug), ['other']);
assert.deepEqual(filterPapers(papers, { evidence: 'A' }).map((p) => p.slug), ['skill-sp', 'older']);
assert.deepEqual(filterPapers(papers, { tag: 'Self-Play' }).map((p) => p.slug), ['skill-sp']);
assert.deepEqual(filterPapers(papers, { domain: 'rsi', sub: 'model', evidence: 'A', tag: 'Skill Library' }).map((p) => p.slug), ['skill-sp']);

// Grouping follows filtered order and resolves legacy track:L2 -> rsi:harness
const groups = groupPapers(filterPapers(papers, { domain: 'rsi' }));
assert.deepEqual(groups.map((g) => g.key), ['rsi:model', 'rsi:harness']);
assert.deepEqual(groups[0].items.map((p) => p.slug), ['skill-sp']);
assert.deepEqual(groups[1].items.map((p) => p.slug), ['other']);

assert.equal(papers[0].slug, 'older', 'Filtering must not mutate input order');

// Score-based sorting and same-date score tie-breaking
const scored = [
  { slug: 'd1-low', date: '2026-12-06', score: 60, search: 'a', domain: 'rsi', sub: 'model', evidence: 'B', methods: [], tags: [] },
  { slug: 'd1-high', date: '2026-12-06', score: 85, search: 'b', domain: 'rsi', sub: 'model', evidence: 'A', methods: [], tags: [] },
  { slug: 'd0-top', date: '2026-12-01', score: 92, search: 'c', domain: 'rsi', sub: 'harness', evidence: 'A', methods: [], tags: [] },
  { slug: 'd2-none', date: '2026-12-07', score: null, search: 'd', domain: 'rsi', sub: 'harness', evidence: 'C', methods: [], tags: [] },
  { slug: 'd0-tie', date: '2026-12-05', score: 85, search: 'e', domain: 'rsi', sub: 'harness', evidence: 'A', methods: [], tags: [] },
];
// Default desc: newest date first, same date higher score first
assert.deepEqual(
  filterPapers(scored, { order: 'desc' }).map((p) => p.slug),
  ['d2-none', 'd1-high', 'd1-low', 'd0-tie', 'd0-top'],
);
// score_desc: highest score first, same score newest date first, unscored last
assert.deepEqual(
  filterPapers(scored, { order: 'score_desc' }).map((p) => p.slug),
  ['d0-top', 'd1-high', 'd0-tie', 'd1-low', 'd2-none'],
);
// asc: earliest date first
assert.deepEqual(
  filterPapers(scored, { order: 'asc' }).map((p) => p.slug),
  ['d0-top', 'd0-tie', 'd1-high', 'd1-low', 'd2-none'],
);

// Venue grouping & filtering (e.g. ICLR 2026 matches ICLR 2026 / Oral / Spotlight, not Workshop or ICML)
assert.equal(venueGroupName('ICLR 2026 Oral'), 'ICLR 2026');
assert.equal(venueGroupName('ICLR 2026 Spotlight'), 'ICLR 2026');
assert.equal(venueGroupName('ICLR 2026'), 'ICLR 2026');
assert.equal(venueGroupName('ICLR 2026 RSI Workshop Oral'), 'ICLR 2026 RSI Workshop');
assert.equal(venueGroupName('EMNLP 2026 Findings'), 'EMNLP 2026');

const venued = [
  { slug: 'v-oral', date: '2026-12-06', venue: 'ICLR 2026 Oral', venueGroup: 'ICLR 2026', search: 'iclr', domain: 'rsi', sub: 'model', evidence: 'A', methods: [], tags: [] },
  { slug: 'v-spot', date: '2026-12-05', venue: 'ICLR 2026 Spotlight', venueGroup: 'ICLR 2026', search: 'iclr', domain: 'rsi', sub: 'harness', evidence: 'A', methods: [], tags: [] },
  { slug: 'v-plain', date: '2026-12-04', venue: 'ICLR 2026', venueGroup: 'ICLR 2026', search: 'iclr', domain: 'ai', sub: 'reasoning', evidence: 'A', methods: [], tags: [] },
  { slug: 'v-ws', date: '2026-12-03', venue: 'ICLR 2026 RSI Workshop Oral', venueGroup: 'ICLR 2026 RSI Workshop', search: 'ws', domain: 'rsi', sub: 'verifier', evidence: 'A', methods: [], tags: [] },
  { slug: 'v-icml', date: '2026-12-02', venue: 'ICML 2026', venueGroup: 'ICML 2026', search: 'icml', domain: 'ai', sub: 'architecture', evidence: 'A', methods: [], tags: [] },
  { slug: 'v-none', date: '2026-12-01', venue: '', venueGroup: '', search: 'preprint', domain: 'agent', sub: 'memory', evidence: 'B', methods: [], tags: [] },
];
assert.deepEqual(
  filterPapers(venued, { venue: '__any__' }).map((p) => p.slug),
  ['v-oral', 'v-spot', 'v-plain', 'v-ws', 'v-icml'],
);
assert.deepEqual(
  filterPapers(venued, { venue: 'ICLR 2026' }).map((p) => p.slug),
  ['v-oral', 'v-spot', 'v-plain'],
);
assert.deepEqual(
  filterPapers(venued, { venue: 'ICLR 2026 RSI Workshop' }).map((p) => p.slug),
  ['v-ws'],
);

// Neural graph & radial mindmap model verification (web/graph.js)
const { buildGraphModel, MAX_METHOD_HUBS } = require('../web/graph.js');

const graphPapers = [
  {
    slug: 'g-1',
    title: 'GRPO Self-Play Paper',
    summary: 'Summary 1',
    href: 'articles/g-1.html',
    date: '2026-12-06',
    domain: 'rsi',
    sub: 'model',
    evidence: 'A',
    venue: 'ICLR 2026 Oral',
    score: 88,
    tier: '强烈推荐（必读）',
    methods: ['GRPO', 'Self-Play', 'UniqueOne'],
  },
  {
    slug: 'g-2',
    title: 'Agent GRPO Harness',
    summary: 'Summary 2',
    href: 'articles/g-2.html',
    date: '2026-12-05',
    domain: 'agent',
    sub: 'harness',
    evidence: 'A',
    venue: 'ICML 2026',
    score: 76,
    tier: '值得精读',
    methods: ['GRPO', 'Skill Library'],
  },
  {
    slug: 'g-3',
    title: 'Embodied World Model',
    summary: 'Summary 3',
    href: 'articles/g-3.html',
    date: '2026-12-04',
    domain: 'embodied',
    sub: 'world-model',
    evidence: 'B',
    venue: '',
    score: 72,
    tier: '值得精读',
    methods: ['Self-Play', 'Flow Matching'],
  },
];

const gm = buildGraphModel(graphPapers);
assert.deepEqual(gm.activeDomains, ['rsi', 'agent', 'embodied']);
// Only methods with frequency >= 2 become shared method synapse hubs
assert.deepEqual(gm.topMethods.sort(), ['GRPO', 'Self-Play']);
assert.ok(gm.nodeMap.has('p:g-1') && gm.nodeMap.has('p:g-2') && gm.nodeMap.has('p:g-3'));
assert.ok(gm.nodeMap.has('m:GRPO') && gm.nodeMap.has('m:Self-Play'));
assert.ok(!gm.nodeMap.has('m:UniqueOne'));
assert.equal(gm.nodeMap.get('p:g-1').isAwardVenue, true);
assert.equal(gm.nodeMap.get('p:g-2').isAwardVenue, false);
assert.equal(gm.nodeMap.get('p:g-1').href, 'articles/g-1.html');
// Mindmap includes domain -> sub -> paper hierarchy and target positions for every node
assert.ok(gm.nodeMap.has('sub:rsi:model') && gm.nodeMap.has('sub:agent:harness'));
for (const n of gm.nodes) {
  const pos = gm.mindPos.get(n.id);
  assert.ok(pos && Number.isFinite(pos.x) && Number.isFinite(pos.y), `missing mindPos for ${n.id}`);
}
// Active method tag filter forces inclusion even with frequency == 1
const gmActiveTag = buildGraphModel([graphPapers[0]], null, { activeTag: 'UniqueOne' });
assert.equal(gmActiveTag.singleDomain, true);
assert.ok(gmActiveTag.topMethods.includes('UniqueOne'));
assert.equal(MAX_METHOD_HUBS, 28);


// A new Agent article must outrank the older RSI group in latest-first mode.
const mixed = [...scored, { ...scored[0], domain: "agent", sub: "harness", date: "2026-12-21", slug: "latest" }];
for (const order of ["desc", "asc", "score_desc"]) {
  const ranked = filterPapers(mixed, { order });
  const grouped = groupPapers(ranked);
  assert.deepEqual(grouped.map(g => g.key), [...new Set(ranked.map(p => p.domain + ":" + p.sub))]);
  assert.equal(grouped[0].items[0], ranked[0]);
}
console.log('Paper search, two-tier taxonomy, venue filtering, method tags, grouping, score & date ordering, graph model, and input stability verified');
