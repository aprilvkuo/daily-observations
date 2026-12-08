/* 产品与方向雷达 · 轻双榜交互 + 动态非重叠战略象限排布（零 Emoji） */
(function () {
  'use strict';

  var TRACKS = [
    { id: 'all', label: '全部' },
    { id: 'Coding & DevOps', label: 'Coding & DevOps' },
    { id: 'Browser & OS', label: 'Browser & OS' },
    { id: '垂直工作流', label: '垂直工作流' },
    { id: 'Agent Infra', label: 'Agent Infra' },
    { id: 'Voice & 多模态', label: 'Voice & 多模态' }
  ];

  var STAGES = [
    { id: 'all', label: '全部', dotClass: '' },
    { id: 'proto', label: '原型探索', dotClass: 'dot-proto' },
    { id: 'early', label: '早期验证', dotClass: 'dot-early' },
    { id: 'scale', label: '放量拐点', dotClass: 'dot-scale' }
  ];

  var BOARD_LABELS = {
    products: '新产品',
    challenges: '新难题'
  };

  var STAGE_LABELS = {
    proto: '原型探索',
    early: '早期验证',
    scale: '放量拐点'
  };

  var PAPER_DOMAINS = { rsi: true, agent: true, ai: true, embodied: true };

  var SVG_ICONS = {
    prod: '<svg class="radar-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2 2 7l10 5 10-5-10-5z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/></svg>',
    sci: '<svg class="radar-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="2.2"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(30 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(-30 12 12)"/></svg>',
    check: '<svg class="radar-ico radar-ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
    chev: '<svg class="radar-ico radar-ico-sm radar-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
    arrow: '<svg class="radar-ico radar-ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>',
    ext: '<svg class="radar-ico radar-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>'
  };

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function scoreBars(score) {
    var n = Number(score) || 0;
    if (n >= 88) return 5;
    if (n >= 78) return 4;
    if (n >= 68) return 3;
    if (n >= 55) return 2;
    return 1;
  }

  function paperTagHref(tag) {
    var t = String(tag || '').trim();
    var slash = t.indexOf('/');
    if (slash > 0) {
      var dom = t.slice(0, slash).trim().toLowerCase();
      var sub = t.slice(slash + 1).trim().toLowerCase();
      if (PAPER_DOMAINS[dom] && sub) {
        return 'papers.html?domain=' + encodeURIComponent(dom) + '&sub=' + encodeURIComponent(sub);
      }
    }
    return 'papers.html?q=' + encodeURIComponent(t);
  }

  function estimateTextWidth(text, fontSize) {
    var str = String(text || '');
    var width = 0;
    for (var i = 0; i < str.length; i++) {
      var code = str.charCodeAt(i);
      width += code > 0x2e80 ? fontSize * 1.02 : fontSize * 0.6;
    }
    return Math.ceil(width + 6);
  }

  function rectsOverlap(a, b, pad) {
    var p = pad || 0;
    return !(
      a.x + a.w + p <= b.x ||
      b.x + b.w + p <= a.x ||
      a.y + a.h + p <= b.y ||
      b.y + b.h + p <= a.y
    );
  }

  function rectCircleOverlap(rect, cx, cy, r) {
    var closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
    var closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
    var dx = cx - closestX;
    var dy = cy - closestY;
    return (dx * dx + dy * dy) < (r * r);
  }

  function clamp(val, lo, hi) {
    return Math.max(lo, Math.min(hi, val));
  }

  /**
   * Dynamic non-overlapping SVG quadrant layout for arbitrary N nodes.
   * Returns array of { item, cx, cy, labelX, labelY, anchor, showLabel, leader, box }.
   */
  function layoutQuadrantNodes(items, opts) {
    var plot = opts.plot; // { left, top, width, height }
    var dotR = opts.dotR || 5.5;
    var fontSize = opts.fontSize || 10.5;
    var padX = opts.padX || 18;
    var padY = opts.padY || 22;
    var maxLabels = opts.maxLabels || 20;
    var skipOnCollision = !!opts.skipOnCollision;
    var selectedSlug = opts.selectedSlug || null;
    var activeSet = opts.activeSet || null;
    var labelFn = opts.labelFn || function (it) { return it.short_label || it.title; };

    var minX = plot.left + padX;
    var maxX = plot.left + plot.width - padX;
    var minY = plot.top + padY;
    var maxY = plot.top + plot.height - padY;

    // 1. Map normalized (maturity, research) in [0,100] -> (cx, cy)
    var nodes = items.map(function (it, idx) {
      var m = clamp(Number(it.coords && it.coords.maturity) || 50, 0, 100);
      var r = clamp(Number(it.coords && it.coords.research) || 50, 0, 100);
      var cx = minX + (m / 100) * (maxX - minX);
      var cy = maxY - (r / 100) * (maxY - minY);
      return {
        item: it,
        idx: idx,
        cx: cx,
        cy: cy,
        score: Number(it.score) || 0,
        active: !activeSet || !!activeSet[it.slug],
        selected: selectedSlug === it.slug
      };
    });

    // 2. Gentle deterministic repulsion so coincident nodes never completely stack
    var minDist = dotR * 2.4 + 2;
    for (var iter = 0; iter < 14; iter++) {
      var moved = false;
      for (var i = 0; i < nodes.length; i++) {
        for (var j = i + 1; j < nodes.length; j++) {
          var dx = nodes[j].cx - nodes[i].cx;
          var dy = nodes[j].cy - nodes[i].cy;
          var d = Math.sqrt(dx * dx + dy * dy);
          if (d < minDist) {
            moved = true;
            var angle = d > 0.001 ? Math.atan2(dy, dx) : ((i * 1.7 + j * 2.3) % (Math.PI * 2));
            var push = (minDist - d) * 0.52;
            var px = Math.cos(angle) * push;
            var py = Math.sin(angle) * push;
            nodes[i].cx = clamp(nodes[i].cx - px, minX, maxX);
            nodes[i].cy = clamp(nodes[i].cy - py, minY, maxY);
            nodes[j].cx = clamp(nodes[j].cx + px, minX, maxX);
            nodes[j].cy = clamp(nodes[j].cy + py, minY, maxY);
          }
        }
      }
      if (!moved) break;
    }

    // 3. Reserve corner label zones inside plot
    var cornerZones = [
      { x: plot.left + 4, y: plot.top + 2, w: plot.width * 0.34, h: 17 },
      { x: plot.left + plot.width * 0.66, y: plot.top + 2, w: plot.width * 0.34 - 4, h: 17 },
      { x: plot.left + 4, y: plot.top + plot.height - 19, w: plot.width * 0.34, h: 17 },
      { x: plot.left + plot.width * 0.66, y: plot.top + plot.height - 19, w: plot.width * 0.34 - 4, h: 17 }
    ];

    // Prioritize selected -> active -> highest score
    var order = nodes.slice().sort(function (a, b) {
      if (a.selected !== b.selected) return a.selected ? -1 : 1;
      if (a.active !== b.active) return a.active ? -1 : 1;
      if (b.score !== a.score) return b.score - a.score;
      return a.idx - b.idx;
    });

    var placedBoxes = [];
    var labelCount = 0;
    var labelH = Math.ceil(fontSize * 1.32);

    var r1 = dotR + 6;
    var r2 = dotR + 18;
    var r3 = dotR + 30;
    var candidatesSpec = [
      { dx: r1, dy: 0, anchor: 'start' },
      { dx: -r1, dy: 0, anchor: 'end' },
      { dx: 0, dy: -(dotR + labelH * 0.65), anchor: 'middle' },
      { dx: 0, dy: (dotR + labelH * 0.8), anchor: 'middle' },
      { dx: r1, dy: -labelH * 0.72, anchor: 'start' },
      { dx: r1, dy: labelH * 0.78, anchor: 'start' },
      { dx: -r1, dy: -labelH * 0.72, anchor: 'end' },
      { dx: -r1, dy: labelH * 0.78, anchor: 'end' },
      { dx: r2, dy: -labelH * 0.5, anchor: 'start' },
      { dx: r2, dy: labelH * 0.65, anchor: 'start' },
      { dx: -r2, dy: -labelH * 0.5, anchor: 'end' },
      { dx: -r2, dy: labelH * 0.65, anchor: 'end' },
      { dx: 0, dy: -(dotR + labelH * 1.65), anchor: 'middle' },
      { dx: 0, dy: (dotR + labelH * 1.8), anchor: 'middle' },
      { dx: r3, dy: -labelH, anchor: 'start' },
      { dx: -r3, dy: -labelH, anchor: 'end' },
      { dx: r3, dy: labelH, anchor: 'start' },
      { dx: -r3, dy: labelH, anchor: 'end' }
    ];

    var boundLeft = plot.left + 4;
    var boundRight = plot.left + plot.width - 4;
    var boundTop = plot.top + 14;
    var boundBottom = plot.top + plot.height - 6;

    order.forEach(function (n) {
      var labelText = labelFn(n.item, n.idx);
      n.labelText = labelText;

      if (!n.selected && labelCount >= maxLabels) {
        n.showLabel = false;
        return;
      }

      var w = estimateTextWidth(labelText, fontSize);
      var best = null;

      for (var k = 0; k < candidatesSpec.length; k++) {
        var sp = candidatesSpec[k];
        var lx = n.cx + sp.dx;
        var ly = n.cy + sp.dy;
        var bx = sp.anchor === 'start' ? lx : (sp.anchor === 'end' ? lx - w : lx - w / 2);
        var by = ly - labelH * 0.76;

        // Clamp slightly inside horizontal bounds if near edge when anchor=middle
        if (sp.anchor === 'middle') {
          if (bx < boundLeft) { bx = boundLeft; lx = bx + w / 2; }
          if (bx + w > boundRight) { bx = boundRight - w; lx = bx + w / 2; }
        }

        var box = { x: bx, y: by, w: w, h: labelH };
        var penalty = 0;

        // Out-of-bounds penalty
        if (box.x < boundLeft) penalty += 500 + (boundLeft - box.x) * 20;
        if (box.x + box.w > boundRight) penalty += 500 + (box.x + box.w - boundRight) * 20;
        if (box.y < boundTop) penalty += 500 + (boundTop - box.y) * 20;
        if (box.y + box.h > boundBottom) penalty += 500 + (box.y + box.h - boundBottom) * 20;

        // Overlap with already-placed labels
        for (var p = 0; p < placedBoxes.length; p++) {
          if (rectsOverlap(box, placedBoxes[p], 2)) {
            penalty += 300;
          }
        }

        // Overlap with any dot
        for (var dIdx = 0; dIdx < nodes.length; dIdx++) {
          var dn = nodes[dIdx];
          if (rectCircleOverlap(box, dn.cx, dn.cy, dotR + 2.5)) {
            penalty += (dn === n ? 220 : 120);
          }
        }

        // Overlap with quadrant corner captions
        for (var cz = 0; cz < cornerZones.length; cz++) {
          if (rectsOverlap(box, cornerZones[cz], 1)) {
            penalty += 35;
          }
        }

        // Slight distance preference so closest clean spot wins
        var dist = Math.sqrt(sp.dx * sp.dx + sp.dy * sp.dy);
        penalty += dist * 0.25 + k * 0.1;

        if (!best || penalty < best.penalty) {
          best = { penalty: penalty, lx: lx, ly: ly, anchor: sp.anchor, box: box, dist: dist };
        }
      }

      if (skipOnCollision && !n.selected && best.penalty >= 120) {
        n.showLabel = false;
        return;
      }

      n.showLabel = true;
      n.labelX = Math.round(best.lx * 10) / 10;
      n.labelY = Math.round((best.ly + fontSize * 0.32) * 10) / 10;
      n.anchor = best.anchor;
      n.box = best.box;
      n.leader = best.dist > dotR + 13;
      placedBoxes.push(best.box);
      labelCount += 1;
    });

    return nodes.map(function (n) {
      n.cx = Math.round(n.cx * 10) / 10;
      n.cy = Math.round(n.cy * 10) / 10;
      return n;
    });
  }

  function matchesQuery(item, q) {
    if (!q) return true;
    var terms = String(q).trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return true;
    var srcText = (item.sources || []).map(function (s) { return s.name + ' ' + s.title; }).join(' ');
    var hay = [
      item.title,
      item.short_label,
      item.summary,
      item.track,
      item.signals,
      item.board === 'products' ? '新产品 新玩法 products' : '新难题 挑战 challenges',
      STAGE_LABELS[item.stage] || '',
      item.product_insight && item.product_insight.highlight,
      item.product_insight && item.product_insight.opportunity,
      item.scientist_insight && item.scientist_insight.wall,
      item.scientist_insight && item.scientist_insight.idea,
      item.detail && item.detail.why_now,
      item.detail && item.detail.architecture_or_setup,
      item.detail && item.detail.bottleneck_and_next,
      srcText,
      (item.paper_tags || []).join(' ')
    ].join(' ').toLowerCase();
    return terms.every(function (t) { return hay.indexOf(t) !== -1; });
  }

  function filterRadarItems(items, opts) {
    var board = opts.board || 'all';
    var track = opts.track || 'all';
    var stage = opts.stage || 'all';
    var query = opts.query || '';
    return items.filter(function (it) {
      if (board === 'products' && it.board !== 'products') return false;
      if (board === 'challenges' && it.board !== 'challenges') return false;
      if (track !== 'all' && it.track !== track) return false;
      if (stage !== 'all' && it.stage !== stage) return false;
      if (!matchesQuery(it, query)) return false;
      return true;
    });
  }

  if (typeof module !== 'undefined') {
    module.exports = {
      layoutQuadrantNodes: layoutQuadrantNodes,
      filterRadarItems: filterRadarItems,
      paperTagHref: paperTagHref,
      scoreBars: scoreBars,
      rectsOverlap: rectsOverlap
    };
  }
  if (typeof document === 'undefined') return;

  var pageEl = document.getElementById('radar-page');
  var dataScript = document.getElementById('radar-data');
  var miniSvgEl = document.getElementById('radar-mini-quadrant');
  var trackPillsEl = document.getElementById('radar-track-pills');
  var stagePillsEl = document.getElementById('radar-stage-pills');
  var searchEl = document.getElementById('radar-search');
  var viewSegEl = document.getElementById('radar-view-seg');
  var lensSegEl = document.getElementById('radar-lens-seg');
  var focusBannerEl = document.getElementById('radar-focus-banner');
  var focusTextEl = document.getElementById('radar-focus-text');
  var focusClearBtn = document.getElementById('radar-focus-clear');
  var statusBarEl = document.getElementById('radar-status-bar');
  var contentEl = document.getElementById('radar-content');
  var heroCountEl = document.getElementById('radar-hero-count');

  if (!pageEl || !dataScript || !contentEl) return;

  var ITEMS = [];
  try {
    ITEMS = JSON.parse(dataScript.textContent || '[]');
  } catch (_) {
    ITEMS = [];
  }

  var state = {
    view: 'all', // all | products | challenges | map
    perspective: 'dual', // dual | product | scientist
    track: 'all',
    stage: 'all',
    query: '',
    focusSlug: null,
    spotlightSlug: ITEMS.length ? ITEMS[0].slug : null,
    expanded: {},
    drawerTab: {}
  };

  // Parse URL params & #card-<slug> hash
  (function initFromUrl() {
    var params = new URLSearchParams(location.search);
    var v = params.get('view');
    if (v === 'products' || v === 'challenges' || v === 'map' || v === 'all') state.view = v;
    var p = params.get('perspective');
    if (p === 'dual' || p === 'product' || p === 'scientist') state.perspective = p;
    var tr = params.get('track');
    if (tr && TRACKS.some(function (t) { return t.id === tr; })) state.track = tr;
    var st = params.get('stage');
    if (st && STAGES.some(function (s) { return s.id === st; })) state.stage = st;
    var q = params.get('q');
    if (q) {
      state.query = q;
      if (searchEl) searchEl.value = q;
    }
    var hash = (location.hash || '').replace(/^#/, '');
    if (hash.indexOf('card-') === 0) {
      var slug = hash.slice(5);
      if (ITEMS.some(function (x) { return x.slug === slug; })) {
        state.focusSlug = slug;
        state.spotlightSlug = slug;
        state.expanded[slug] = true;
      }
    }
  })();

  function nodeColor(stage) {
    if (stage === 'proto') return 'var(--sci)';
    if (stage === 'early') return 'var(--amber)';
    return 'var(--accent)';
  }

  function renderMeter(score) {
    var bars = scoreBars(score);
    var heights = [4, 6, 8, 10, 12];
    return '<span class="radar-bars" aria-hidden="true">' + heights.map(function (h, i) {
      return '<span class="radar-bar' + (i < bars ? ' is-on' : '') + '" style="height:' + h + 'px"></span>';
    }).join('') + '</span>';
  }

  function renderQuadrantSvg(svgItems, filteredSet, mode) {
    var isBig = mode === 'big';
    var plot = isBig
      ? { left: 52, top: 18, width: 612, height: 266 }
      : { left: 36, top: 10, width: 294, height: 150 };
    var midX = plot.left + plot.width / 2;
    var midY = plot.top + plot.height / 2;
    var selected = isBig ? state.spotlightSlug : (state.focusSlug || (state.view === 'map' ? state.spotlightSlug : null));

    var laid = layoutQuadrantNodes(svgItems, {
      plot: plot,
      dotR: isBig ? 6.8 : 4.8,
      fontSize: isBig ? 11.5 : 9.6,
      padX: isBig ? 24 : 16,
      padY: isBig ? 26 : 20,
      maxLabels: isBig ? 18 : 7,
      skipOnCollision: !isBig,
      selectedSlug: selected,
      activeSet: filteredSet,
      labelFn: function (it, idx) {
        var prefix = (idx + 1 < 10 ? '0' : '') + (idx + 1) + ' ';
        return isBig ? (prefix + it.short_label + ' (' + it.score + ')') : (prefix + it.short_label);
      }
    });

    var parts = [];
    parts.push(
      '<rect x="' + plot.left + '" y="' + plot.top + '" width="' + plot.width + '" height="' + plot.height +
      '" rx="' + (isBig ? 8 : 6) + '" fill="var(--bg)" stroke="var(--border)" stroke-width="1" pointer-events="none"/>'
    );
    parts.push(
      '<line x1="' + midX + '" y1="' + plot.top + '" x2="' + midX + '" y2="' + (plot.top + plot.height) +
      '" stroke="var(--border-strong)" stroke-width="1" stroke-dasharray="' + (isBig ? '4 4' : '3 3') + '" pointer-events="none"/>'
    );
    parts.push(
      '<line x1="' + plot.left + '" y1="' + midY + '" x2="' + (plot.left + plot.width) + '" y2="' + midY +
      '" stroke="var(--border-strong)" stroke-width="1" stroke-dasharray="' + (isBig ? '4 4' : '3 3') + '" pointer-events="none"/>'
    );

    if (isBig) {
      parts.push('<text x="' + (plot.left + 14) + '" y="' + (plot.top + 18) + '" font-size="10.5" fill="var(--muted)" font-family="var(--font-mono)">FRONTIER LAB · 前沿探索</text>');
      parts.push('<text x="' + (plot.left + plot.width - 14) + '" y="' + (plot.top + 18) + '" text-anchor="end" font-size="10.5" fill="var(--accent)" font-weight="600" font-family="var(--font-mono)">DUAL SWEET SPOT · 双拐点</text>');
      parts.push('<text x="' + (plot.left + 14) + '" y="' + (plot.top + plot.height - 10) + '" font-size="10.5" fill="var(--muted)" font-family="var(--font-mono)">EARLY NICHE · 垂直试水</text>');
      parts.push('<text x="' + (plot.left + plot.width - 14) + '" y="' + (plot.top + plot.height - 10) + '" text-anchor="end" font-size="10.5" fill="var(--muted)" font-family="var(--font-mono)">INFRA SCALE · 放量落地</text>');
      parts.push('<text x="' + midX + '" y="' + (plot.top + plot.height + 24) + '" text-anchor="middle" font-size="11.5" fill="var(--text-soft)" font-family="var(--font-sans)">商业成熟度与验证信号（原型 → 放量）→</text>');
      parts.push('<text x="20" y="' + midY + '" text-anchor="middle" font-size="11.5" fill="var(--text-soft)" font-family="var(--font-sans)" transform="rotate(-90 20 ' + midY + ')">科研攻坚价值与脑洞空间 →</text>');
    } else {
      parts.push('<text x="' + (plot.left + 8) + '" y="' + (plot.top + 13) + '" font-size="8.5" fill="var(--muted)" font-family="var(--font-mono)">FRONTIER</text>');
      parts.push('<text x="' + (plot.left + plot.width - 8) + '" y="' + (plot.top + 13) + '" text-anchor="end" font-size="8.5" fill="var(--accent)" font-family="var(--font-mono)">SWEET SPOT</text>');
      parts.push('<text x="' + (plot.left + 8) + '" y="' + (plot.top + plot.height - 6) + '" font-size="8.5" fill="var(--muted)" font-family="var(--font-mono)">NICHE</text>');
      parts.push('<text x="' + (plot.left + plot.width - 8) + '" y="' + (plot.top + plot.height - 6) + '" text-anchor="end" font-size="8.5" fill="var(--muted)" font-family="var(--font-mono)">SCALE</text>');
      parts.push('<text x="' + midX + '" y="' + (plot.top + plot.height + 18) + '" text-anchor="middle" font-size="9.5" fill="var(--muted)" font-family="var(--font-sans)">商业成熟度 →</text>');
      parts.push('<text x="15" y="' + midY + '" text-anchor="middle" font-size="9.5" fill="var(--muted)" font-family="var(--font-sans)" transform="rotate(-90 15 ' + midY + ')">科研攻坚价值 →</text>');
    }

    // Draw labels first (layer 1) and clickable node markers on top (layer 2) so labels never block dots
    laid.sort(function (a, b) {
      if (a.selected !== b.selected) return a.selected ? 1 : -1;
      return a.idx - b.idx;
    });

    laid.forEach(function (n) {
      if (!n.showLabel) return;
      var it = n.item;
      var op = n.active ? '1' : '0.22';
      var attr = isBig ? 'data-spot="' + esc(it.slug) + '"' : 'data-node="' + esc(it.slug) + '"';
      parts.push('<g class="radar-svg-label" ' + attr + ' opacity="' + op + '">');
      if (n.leader) {
        parts.push(
          '<line x1="' + n.cx + '" y1="' + n.cy + '" x2="' + n.labelX + '" y2="' + (n.labelY - 3) +
          '" stroke="var(--border-strong)" stroke-width="0.9" stroke-dasharray="2 2" pointer-events="none"/>'
        );
      }
      parts.push(
        '<text x="' + n.labelX + '" y="' + n.labelY + '" text-anchor="' + n.anchor +
        '" font-size="' + (isBig ? 11.5 : 9.6) + '" font-weight="' + (n.selected ? '700' : '500') +
        '" fill="' + (n.selected ? 'var(--text)' : 'var(--text-soft)') +
        '" font-family="var(--font-sans)">' + esc(n.labelText) + '</text>'
      );
      parts.push('</g>');
    });

    laid.forEach(function (n) {
      var it = n.item;
      var fill = nodeColor(it.stage);
      var op = n.active ? '1' : '0.22';
      var attr = isBig ? 'data-spot="' + esc(it.slug) + '"' : 'data-node="' + esc(it.slug) + '"';
      var isChallenge = it.board === 'challenges';
      parts.push('<g class="radar-svg-node" ' + attr + ' opacity="' + op + '" tabindex="0" role="button" aria-label="' + esc(it.title) + '">');
      parts.push('<title>' + esc(it.title + '（' + it.score + '分 · ' + BOARD_LABELS[it.board] + '）') + '</title>');

      if (n.selected) {
        parts.push('<circle cx="' + n.cx + '" cy="' + n.cy + '" r="' + (isBig ? 14 : 10) + '" fill="none" stroke="' + fill + '" stroke-width="1.6" stroke-opacity="0.5" pointer-events="none"/>');
      }

      // Generous invisible hit area so small SVG nodes are effortless to click/tap
      parts.push('<circle class="radar-hit" cx="' + n.cx + '" cy="' + n.cy + '" r="' + (isBig ? 13 : 9.5) + '" fill="transparent"/>');

      // Products = filled circle, Challenges = rotated diamond marker for instant visual distinction
      if (isChallenge) {
        var dr = n.selected ? (isBig ? 7.8 : 5.6) : (isBig ? 6.2 : 4.5);
        var pts = [
          n.cx + ',' + (n.cy - dr),
          (n.cx + dr) + ',' + n.cy,
          n.cx + ',' + (n.cy + dr),
          (n.cx - dr) + ',' + n.cy
        ].join(' ');
        parts.push('<polygon points="' + pts + '" fill="' + fill + '" stroke="var(--surface)" stroke-width="' + (isBig ? 1.8 : 1.4) + '"/>');
      } else {
        var cr = n.selected ? (isBig ? 8 : 5.8) : (isBig ? 6.4 : 4.6);
        parts.push('<circle cx="' + n.cx + '" cy="' + n.cy + '" r="' + cr + '" fill="' + fill + '" stroke="var(--surface)" stroke-width="' + (isBig ? 1.8 : 1.4) + '"/>');
      }
      parts.push('</g>');
    });

    return parts.join('');
  }

  function renderPills() {
    var boardFilter = (state.view === 'products' || state.view === 'challenges') ? state.view : 'all';

    if (trackPillsEl) {
      var baseTrack = filterRadarItems(ITEMS, { board: boardFilter, track: 'all', stage: state.stage, query: state.query });
      trackPillsEl.innerHTML = TRACKS.map(function (t) {
        var cnt = t.id === 'all'
          ? baseTrack.length
          : baseTrack.filter(function (x) { return x.track === t.id; }).length;
        var active = state.track === t.id;
        return '<button type="button" class="radar-pill' + (active ? ' is-active' : '') +
          '" data-track="' + esc(t.id) + '" aria-pressed="' + (active ? 'true' : 'false') + '">' +
          esc(t.label) + ' <span class="radar-pill-cnt">' + cnt + '</span></button>';
      }).join('');
    }

    if (stagePillsEl) {
      var baseStage = filterRadarItems(ITEMS, { board: boardFilter, track: state.track, stage: 'all', query: state.query });
      stagePillsEl.innerHTML = STAGES.map(function (s) {
        var cnt = s.id === 'all'
          ? baseStage.length
          : baseStage.filter(function (x) { return x.stage === s.id; }).length;
        var active = state.stage === s.id;
        var dot = s.dotClass ? '<span class="radar-stage-dot ' + s.dotClass + '"></span>' : '';
        return '<button type="button" class="radar-pill' + (active ? ' is-active' : '') +
          '" data-stage="' + esc(s.id) + '" aria-pressed="' + (active ? 'true' : 'false') + '">' +
          dot + esc(s.label) + ' <span class="radar-pill-cnt">' + cnt + '</span></button>';
      }).join('');
    }
  }

  function renderCards(items) {
    if (!items.length) {
      return '<div class="radar-empty"><h2>当前筛选下暂无匹配条目</h2><p>试试清空关键词，或切换赛道与信号阶段。</p></div>';
    }
    return '<div class="radar-cards">' + items.map(function (item, idx) {
      var num = (idx + 1 < 10 ? '0' : '') + (idx + 1);
      var slug = item.slug;
      var isOpen = !!state.expanded[slug];
      var activeTab = state.drawerTab[slug] || 'why';
      var isFocused = state.focusSlug === slug;
      var boardLabel = BOARD_LABELS[item.board] || '新方向';
      var stageLabel = STAGE_LABELS[item.stage] || item.stage;

      var sourceLinks = (item.sources || []).map(function (s) {
        return '<a class="radar-src-link" href="' + esc(s.url) +
          '" target="_blank" rel="noopener noreferrer" title="' + esc(s.title) + '">' +
          esc(s.name) + ' ' + SVG_ICONS.ext + '</a>';
      }).join('');

      var paperChips = (item.paper_tags || []).map(function (t) {
        return '<a class="radar-paper-chip" href="' + esc(paperTagHref(t)) + '">' + esc(t) + '</a>';
      }).join('');

      var tabBody = '';
      if (activeTab === 'why') {
        tabBody =
          '<div class="radar-tab-panel">' +
            '<div class="radar-tab-block"><h4>01 · 为什么是现在</h4><p>' + esc(item.detail.why_now) + '</p></div>' +
            '<div class="radar-tab-block"><h4>02 · 架构与玩法拆解</h4><p>' + esc(item.detail.architecture_or_setup) + '</p></div>' +
          '</div>';
      } else if (activeTab === 'wall') {
        tabBody =
          '<div class="radar-tab-panel">' +
            '<div class="radar-tab-block"><h4>01 · 核心瓶颈与下一步演进</h4><p>' + esc(item.detail.bottleneck_and_next) + '</p></div>' +
            '<div class="radar-tab-block"><h4>02 · 延伸科研脑洞</h4><p>' + esc(item.scientist_insight.idea) + '</p></div>' +
          '</div>';
      } else {
        tabBody =
          '<div class="radar-tab-panel is-single">' +
            '<div class="radar-tab-block"><h4>多源原始链接（100% 外部公开可查）</h4>' +
              '<ul class="radar-evidence-list">' +
                (item.sources || []).map(function (s, i) {
                  var n = (i + 1 < 10 ? '0' : '') + (i + 1);
                  return '<li><span class="radar-evidence-num">' + n + '</span>' +
                    '<a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' +
                    '<strong>' + esc(s.name) + '</strong> · ' + esc(s.title) + ' ' + SVG_ICONS.ext + '</a></li>';
                }).join('') +
              '</ul>' +
            '</div>' +
          '</div>';
      }

      return (
        '<article id="card-' + esc(slug) + '" class="radar-card' + (isFocused ? ' is-focused' : '') + '" data-slug="' + esc(slug) + '">' +
          '<div class="radar-card-top">' +
            '<div class="radar-card-meta-left">' +
              '<span class="radar-idx">' + num + '</span>' +
              '<span class="radar-board-pill is-' + esc(item.board) + '">' + esc(boardLabel) + '</span>' +
              '<span class="radar-track-label">' + esc(item.track) + '</span>' +
              '<span class="radar-meta-dot" aria-hidden="true">/</span>' +
              '<span class="radar-stage-inline"><span class="radar-stage-dot dot-' + esc(item.stage) + '"></span>' + esc(stageLabel) + '</span>' +
              '<span class="radar-meta-dot" aria-hidden="true">/</span>' +
              '<time class="radar-date" datetime="' + esc(item.date) + '">' + esc(item.date) + '</time>' +
            '</div>' +
            '<div class="radar-score-meter">' + renderMeter(item.score) + '<span>' + item.score + ' / 100</span></div>' +
          '</div>' +
          '<h2 class="radar-card-title">' + esc(item.title) + '</h2>' +
          '<p class="radar-card-deck">' + esc(item.summary) + '</p>' +
          '<div class="radar-prov-strip">' +
            '<span class="radar-prov-lead">' + SVG_ICONS.check + ' 外部信号</span>' +
            '<span class="radar-prov-text">' + esc(item.signals) + '</span>' +
            '<span class="radar-prov-links">' + sourceLinks + '</span>' +
          '</div>' +
          '<div class="radar-split">' +
            '<div class="radar-col-prod">' +
              '<div class="radar-cap-bar cap-prod"></div>' +
              '<div class="radar-col-head">' +
                '<span class="radar-col-title">' + SVG_ICONS.prod + ' 产品与研发启发</span>' +
                '<span class="radar-col-sub">PRODUCT &amp; ENG</span>' +
              '</div>' +
              '<ul class="radar-col-points">' +
                '<li><span class="radar-point-key">玩法巧思：</span>' + esc(item.product_insight.highlight) + '</li>' +
                '<li><span class="radar-point-key">可切入机会：</span>' + esc(item.product_insight.opportunity) + '</li>' +
              '</ul>' +
              '<div class="radar-collapsed-line"><strong>产品灵感：</strong>' + esc(item.product_insight.opportunity) + '</div>' +
            '</div>' +
            '<div class="radar-col-sci">' +
              '<div class="radar-cap-bar cap-sci"></div>' +
              '<div class="radar-col-head">' +
                '<span class="radar-col-title">' + SVG_ICONS.sci + ' 科学家脑洞</span>' +
                '<span class="radar-col-sub">SCIENTIST IDEAS</span>' +
              '</div>' +
              '<ul class="radar-col-points">' +
                '<li><span class="radar-point-key">技术卡点：</span>' + esc(item.scientist_insight.wall) + '</li>' +
                '<li><span class="radar-point-key">可琢磨方向：</span>' + esc(item.scientist_insight.idea) + '</li>' +
              '</ul>' +
              '<div class="radar-collapsed-line"><strong>科研脑洞：</strong>' + esc(item.scientist_insight.idea) + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="radar-card-foot">' +
            '<div class="radar-paper-links"><span>关联论文赛道</span>' + paperChips + '</div>' +
            '<button type="button" class="radar-drawer-btn" data-toggle="' + esc(slug) + '" aria-expanded="' + (isOpen ? 'true' : 'false') + '">' +
              (isOpen ? '收起拆解' : '深度拆解') + ' ' + SVG_ICONS.chev +
            '</button>' +
          '</div>' +
          '<div class="radar-drawer' + (isOpen ? ' is-open' : '') + '">' +
            '<div class="radar-drawer-tabs" role="tablist">' +
              '<button type="button" class="radar-tab-btn' + (activeTab === 'why' ? ' is-active' : '') + '" data-tab-item="' + esc(slug) + '" data-tab="why">01 拐点与玩法</button>' +
              '<button type="button" class="radar-tab-btn' + (activeTab === 'wall' ? ' is-active' : '') + '" data-tab-item="' + esc(slug) + '" data-tab="wall">02 技术卡点与延伸</button>' +
              '<button type="button" class="radar-tab-btn' + (activeTab === 'sources' ? ' is-active' : '') + '" data-tab-item="' + esc(slug) + '" data-tab="sources">03 多源原始链接</button>' +
            '</div>' +
            tabBody +
          '</div>' +
        '</article>'
      );
    }).join('') + '</div>';
  }

  function renderMapView(filtered, filteredSet) {
    if (!ITEMS.length) {
      return '<div class="radar-empty"><h2>方向地图等待条目入库</h2><p>发布条目后将自动生成商业成熟度 × 科研攻坚价值 2×2 象限分布。</p></div>';
    }
    var spot = ITEMS.find(function (x) { return x.slug === state.spotlightSlug; }) || filtered[0] || ITEMS[0];
    if (filtered.length && !filteredSet[spot.slug]) {
      spot = filtered[0];
      state.spotlightSlug = spot.slug;
    }

    var spotIdx = ITEMS.indexOf(spot) + 1;
    var spotNum = (spotIdx < 10 ? '0' : '') + spotIdx;
    var spotLinks = (spot.sources || []).map(function (s) {
      return '<a class="radar-src-link" href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' +
        esc(s.name) + ' ' + SVG_ICONS.ext + '</a>';
    }).join('');

    var bigSvg = renderQuadrantSvg(ITEMS, filteredSet, 'big');

    return (
      '<div class="radar-quad-wrap">' +
        '<div class="radar-quad-canvas-card">' +
          '<div class="radar-quad-head">' +
            '<h3>方向地图（点击任意节点查看双视角聚光灯）</h3>' +
            '<div class="radar-quad-legend">' +
              '<span class="radar-legend-item"><span class="radar-shape-dot"></span>圆点=新产品</span>' +
              '<span class="radar-legend-item"><span class="radar-shape-diamond"></span>菱形=新难题</span>' +
              '<span class="radar-legend-item"><span class="radar-stage-dot dot-scale"></span>放量拐点</span>' +
              '<span class="radar-legend-item"><span class="radar-stage-dot dot-early"></span>早期验证</span>' +
              '<span class="radar-legend-item"><span class="radar-stage-dot dot-proto"></span>原型探索</span>' +
            '</div>' +
          '</div>' +
          '<svg id="radar-big-quadrant" class="radar-svg" viewBox="0 0 680 318" role="img" aria-label="产品与方向战略象限大图">' + bigSvg + '</svg>' +
        '</div>' +
        '<div class="radar-spotlight">' +
          '<div class="radar-spotlight-top">' +
            '<div class="radar-card-meta-left">' +
              '<span class="radar-idx">' + spotNum + '</span>' +
              '<span class="radar-board-pill is-' + esc(spot.board) + '">' + esc(BOARD_LABELS[spot.board]) + '</span>' +
              '<span class="radar-track-label">' + esc(spot.track) + '</span>' +
              '<span class="radar-meta-dot">/</span>' +
              '<span class="radar-stage-inline"><span class="radar-stage-dot dot-' + esc(spot.stage) + '"></span>' + esc(STAGE_LABELS[spot.stage]) + '</span>' +
            '</div>' +
            '<span class="radar-score-meter">' + renderMeter(spot.score) + '<span>' + spot.score + ' / 100</span></span>' +
          '</div>' +
          '<h3 class="radar-spotlight-title">' + esc(spot.title) + '</h3>' +
          '<p class="radar-card-deck radar-deck-tight">' + esc(spot.summary) + '</p>' +
          '<div class="radar-spotlight-grid">' +
            '<div><strong class="radar-spot-label is-prod">产品与研发启发</strong><p>' + esc(spot.product_insight.highlight) + ' ' + esc(spot.product_insight.opportunity) + '</p></div>' +
            '<div><strong class="radar-spot-label is-sci">科学家脑洞</strong><p>' + esc(spot.scientist_insight.wall) + ' ' + esc(spot.scientist_insight.idea) + '</p></div>' +
          '</div>' +
          '<div class="radar-spotlight-foot">' +
            '<div class="radar-prov-links"><span class="radar-prov-text">' + esc(spot.signals) + '</span>' + spotLinks + '</div>' +
            '<button type="button" class="radar-jump-dossier" data-jump-card="' + esc(spot.slug) + '">在轻榜中展开完整拆解 ' + SVG_ICONS.arrow + '</button>' +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  function syncButtons() {
    pageEl.setAttribute('data-perspective', state.perspective);
    if (viewSegEl) {
      viewSegEl.querySelectorAll('[data-view]').forEach(function (b) {
        var active = b.getAttribute('data-view') === state.view;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }
    if (lensSegEl) {
      lensSegEl.querySelectorAll('[data-persp]').forEach(function (b) {
        var active = b.getAttribute('data-persp') === state.perspective;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }
  }

  function render() {
    syncButtons();
    renderPills();

    var boardFilter = (state.view === 'products' || state.view === 'challenges') ? state.view : 'all';
    var filtered = filterRadarItems(ITEMS, {
      board: boardFilter,
      track: state.track,
      stage: state.stage,
      query: state.query
    });
    var filteredSet = {};
    filtered.forEach(function (x) { filteredSet[x.slug] = true; });

    if (heroCountEl) heroCountEl.textContent = String(filtered.length);
    if (miniSvgEl) miniSvgEl.innerHTML = renderQuadrantSvg(ITEMS, filteredSet, 'mini');

    if (focusBannerEl && focusTextEl) {
      var fItem = state.focusSlug ? ITEMS.find(function (x) { return x.slug === state.focusSlug; }) : null;
      if (fItem) {
        focusTextEl.textContent = '象限聚焦：' + fItem.title + '（' + BOARD_LABELS[fItem.board] + ' · ' + fItem.track + ' · ' + fItem.score + ' 分）';
        focusBannerEl.classList.add('is-visible');
      } else {
        focusBannerEl.classList.remove('is-visible');
      }
    }

    var viewNames = {
      all: '全部轻榜',
      products: '新产品与新玩法',
      challenges: '新难题与挑战',
      map: '方向地图'
    };
    var perspNames = {
      dual: '双视角',
      product: '偏产品灵感',
      scientist: '偏科研灵感'
    };
    if (statusBarEl) {
      statusBarEl.innerHTML =
        '<span>视图：' + esc(viewNames[state.view] || '全部轻榜') + ' · 视角：' + esc(perspNames[state.perspective] || '双视角') + '</span>' +
        '<span>显示 ' + filtered.length + ' / ' + ITEMS.length + ' 条公开信号</span>';
    }

    if (state.view === 'map') {
      contentEl.innerHTML = renderMapView(filtered, filteredSet);
    } else {
      contentEl.innerHTML = renderCards(filtered);
    }
  }

  function focusAndOpenCard(slug) {
    state.view = 'all';
    state.track = 'all';
    state.stage = 'all';
    state.query = '';
    if (searchEl) searchEl.value = '';
    state.focusSlug = slug;
    state.spotlightSlug = slug;
    state.expanded[slug] = true;
    render();
    var el = document.getElementById('card-' + slug);
    if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  if (miniSvgEl) {
    miniSvgEl.addEventListener('click', function (e) {
      var node = e.target.closest('[data-node]');
      if (!node) return;
      var slug = node.getAttribute('data-node');
      if (state.view === 'map') {
        state.spotlightSlug = slug;
        state.focusSlug = slug;
        render();
        return;
      }
      if (state.focusSlug === slug) {
        state.focusSlug = null;
        render();
        return;
      }
      state.focusSlug = slug;
      state.spotlightSlug = slug;
      // Ensure card is visible if current board filter hid it
      var target = ITEMS.find(function (x) { return x.slug === slug; });
      if (target && state.view !== 'all' && state.view !== target.board) {
        state.view = 'all';
      }
      render();
      var el = document.getElementById('card-' + slug);
      if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }

  if (focusClearBtn) {
    focusClearBtn.addEventListener('click', function () {
      state.focusSlug = null;
      render();
    });
  }

  if (trackPillsEl) {
    trackPillsEl.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-track]');
      if (!btn) return;
      state.track = btn.getAttribute('data-track');
      render();
    });
  }

  if (stagePillsEl) {
    stagePillsEl.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-stage]');
      if (!btn) return;
      state.stage = btn.getAttribute('data-stage');
      render();
    });
  }

  if (searchEl) {
    searchEl.addEventListener('input', function () {
      state.query = searchEl.value.trim();
      render();
    });
  }

  if (viewSegEl) {
    viewSegEl.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-view]');
      if (!btn) return;
      state.view = btn.getAttribute('data-view');
      render();
    });
  }

  if (lensSegEl) {
    lensSegEl.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-persp]');
      if (!btn) return;
      state.perspective = btn.getAttribute('data-persp');
      render();
    });
  }

  contentEl.addEventListener('click', function (e) {
    var toggleBtn = e.target.closest('[data-toggle]');
    if (toggleBtn) {
      var slug = toggleBtn.getAttribute('data-toggle');
      state.expanded[slug] = !state.expanded[slug];
      render();
      return;
    }
    var tabBtn = e.target.closest('[data-tab]');
    if (tabBtn) {
      var itemSlug = tabBtn.getAttribute('data-tab-item');
      var tab = tabBtn.getAttribute('data-tab');
      state.drawerTab[itemSlug] = tab;
      render();
      return;
    }
    var spotNode = e.target.closest('[data-spot]');
    if (spotNode) {
      var spotSlug = spotNode.getAttribute('data-spot');
      state.spotlightSlug = spotSlug;
      state.focusSlug = spotSlug;
      render();
      return;
    }
    var jumpBtn = e.target.closest('[data-jump-card]');
    if (jumpBtn) {
      focusAndOpenCard(jumpBtn.getAttribute('data-jump-card'));
    }
  });

  window.addEventListener('hashchange', function () {
    var hash = (location.hash || '').replace(/^#/, '');
    if (hash.indexOf('card-') === 0) {
      var slug = hash.slice(5);
      if (ITEMS.some(function (x) { return x.slug === slug; })) {
        focusAndOpenCard(slug);
      }
    }
  });

  render();
  if (state.focusSlug) {
    var initialEl = document.getElementById('card-' + state.focusSlug);
    if (initialEl && initialEl.scrollIntoView) {
      initialEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }
})();
