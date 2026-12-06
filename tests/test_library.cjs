const assert = require('node:assert/strict');
const { filterPapers, resolveSubFromTrack, groupPapers } = require('../web/library.js');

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

// Grouping follows canonical taxonomy order and resolves legacy track:L2 -> rsi:harness
const groups = groupPapers(filterPapers(papers, { domain: 'rsi' }));
assert.deepEqual(groups.map((g) => g.key), ['rsi:model', 'rsi:harness']);
assert.deepEqual(groups[0].items.map((p) => p.slug), ['skill-sp']);
assert.deepEqual(groups[1].items.map((p) => p.slug), ['other']);

assert.equal(papers[0].slug, 'older', 'Filtering must not mutate input order');
console.log('Paper search, two-tier taxonomy, method tags, grouping, date ordering and input stability verified');
