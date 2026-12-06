/* Native Canvas 2D Neural Knowledge Graph & Radial Mindmap for papers.html (zero CDN deps). */
(() => {
  const DOMAIN_ORDER = ['rsi', 'agent', 'ai', 'embodied'];
  const DOMAIN_COLOR = {
    rsi: '#34d399',
    agent: '#38bdf8',
    ai: '#fbbf24',
    embodied: '#c084fc',
    method: '#f472b6',
    root: '#f8fafc',
    other: '#94a3b8',
  };
  const DOMAIN_DEFAULT_LABEL = {
    rsi: 'RSI 自进化',
    agent: 'Agent 系统',
    ai: '基础模型与 AI',
    embodied: '具身智能',
    other: '其他研究',
  };
  const DOMAIN_SHORT_LABEL = {
    rsi: 'RSI 自进化',
    agent: 'Agent 系统',
    ai: '基础模型',
    embodied: '具身智能',
    other: '其他',
  };
  const AWARD_VENUE_RE = /\b(?:Best Paper|Oral|Spotlight)\b/i;
  const MAX_METHOD_HUBS = 28;
  const MIN_ZOOM = 0.28;
  const MAX_ZOOM = 3.4;

  function clamp(val, lo, hi) {
    return Math.max(lo, Math.min(hi, val));
  }

  function hexToRgba(hex, alpha) {
    const clean = String(hex || '#94a3b8').replace('#', '');
    if (clean.length !== 6) return `rgba(148, 163, 184, ${alpha})`;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function resolveDomainLabel(taxonomy, domain) {
    if (taxonomy && Array.isArray(taxonomy.domains)) {
      const found = taxonomy.domains.find((d) => d.id === domain);
      if (found && found.label) return found.label;
    }
    return DOMAIN_DEFAULT_LABEL[domain] || domain || '其他研究';
  }

  function resolveSubMeta(taxonomy, domain, sub) {
    const subs = (taxonomy && taxonomy.subs) || {};
    const list = subs[domain] || [];
    for (const item of list) {
      if (item.id === sub) return item;
    }
    for (const entries of Object.values(subs)) {
      for (const item of entries) {
        if (item.id === sub) return item;
      }
    }
    if (sub) return { id: sub, short: sub, label: sub, desc: '' };
    return { id: 'other', short: '其他', label: '其他论文', desc: '尚未归入细分层的论文解读' };
  }

  function computeDomainAnchors(activeDomains) {
    const anchors = {};
    if (activeDomains.length <= 1) {
      for (const d of activeDomains) anchors[d] = { x: 0, y: 0 };
      return anchors;
    }
    if (
      activeDomains.length === 4 &&
      DOMAIN_ORDER.every((d) => activeDomains.includes(d))
    ) {
      return {
        rsi: { x: -230, y: -135 },
        agent: { x: 230, y: -135 },
        ai: { x: -220, y: 140 },
        embodied: { x: 220, y: 140 },
      };
    }
    const radiusX = activeDomains.length === 2 ? 220 : 235;
    const radiusY = activeDomains.length === 2 ? 60 : 155;
    const startAng = activeDomains.length === 2 ? Math.PI : -Math.PI * 0.75;
    activeDomains.forEach((d, idx) => {
      const ang = startAng + (idx / activeDomains.length) * Math.PI * 2;
      anchors[d] = { x: Math.cos(ang) * radiusX, y: Math.sin(ang) * radiusY };
    });
    return anchors;
  }

  function buildGraphModel(visiblePapers, taxonomy, opts) {
    const options = opts || {};
    const prevPositions = options.prevPositions || new Map();
    const activeTag = String(options.activeTag || '').trim();
    const papers = Array.isArray(visiblePapers) ? visiblePapers : [];

    // 1. Collect domains and sub-categories in canonical order
    const domainPaperMap = new Map();
    const subPaperMap = new Map();
    const methodCounts = new Map();

    for (const p of papers) {
      const dom = p.domain || 'other';
      const sub = p.sub || 'other';
      if (!domainPaperMap.has(dom)) domainPaperMap.set(dom, []);
      domainPaperMap.get(dom).push(p);

      const subKey = `${dom}:${sub}`;
      if (!subPaperMap.has(subKey)) subPaperMap.set(subKey, { domain: dom, sub, papers: [] });
      subPaperMap.get(subKey).papers.push(p);

      const methods = Array.isArray(p.methods) ? p.methods : [];
      for (const m of methods) {
        const clean = String(m || '').trim();
        if (clean) methodCounts.set(clean, (methodCounts.get(clean) || 0) + 1);
      }
    }

    const activeDomains = [];
    for (const d of DOMAIN_ORDER) {
      if (domainPaperMap.has(d)) activeDomains.push(d);
    }
    for (const d of domainPaperMap.keys()) {
      if (!activeDomains.includes(d)) activeDomains.push(d);
    }

    const anchors = computeDomainAnchors(activeDomains);

    // 2. Dynamically select Top 28 shared methods (frequency >= 2, plus activeTag if visible)
    const methodEntries = Array.from(methodCounts.entries())
      .filter(([name, cnt]) => cnt >= 2 || (activeTag && name === activeTag))
      .sort((a, b) => {
        if (activeTag) {
          if (a[0] === activeTag && b[0] !== activeTag) return -1;
          if (b[0] === activeTag && a[0] !== activeTag) return 1;
        }
        return (b[1] - a[1]) || a[0].localeCompare(b[0]);
      })
      .slice(0, MAX_METHOD_HUBS);
    const topMethods = methodEntries.map(([name]) => name);
    const topMethodSet = new Set(topMethods);

    const nodes = [];
    const nodeMap = new Map();
    const edges = [];

    function addNode(n) {
      const prev = prevPositions.get(n.id);
      if (prev && Number.isFinite(prev.x) && Number.isFinite(prev.y)) {
        n.x = prev.x;
        n.y = prev.y;
      }
      nodes.push(n);
      nodeMap.set(n.id, n);
      return n;
    }

    // Center root (used in multi-domain mindmap)
    addNode({
      id: 'root',
      kind: 'root',
      label: 'AI 科研大脑',
      domain: 'root',
      count: papers.length,
      r: 17,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
    });

    // Domain hubs
    for (const dom of activeDomains) {
      const list = domainPaperMap.get(dom) || [];
      const anc = anchors[dom] || { x: 0, y: 0 };
      const venueCount = list.filter((p) => Boolean(p.venue)).length;
      const scored = list.filter((p) => Number.isFinite(p.score));
      const avgScore = scored.length
        ? Math.round(scored.reduce((acc, p) => acc + p.score, 0) / scored.length)
        : null;
      addNode({
        id: `dom:${dom}`,
        kind: 'domain',
        domain: dom,
        label: resolveDomainLabel(taxonomy, dom),
        shortLabel: DOMAIN_SHORT_LABEL[dom] || resolveDomainLabel(taxonomy, dom),
        count: list.length,
        venueCount,
        avgScore,
        r: 12.5 + Math.min(5.5, Math.sqrt(list.length) * 0.72),
        x: anc.x,
        y: anc.y,
        vx: 0,
        vy: 0,
      });
      edges.push({ s: 'root', t: `dom:${dom}`, kind: 'tree-root', layout: 'mindmap' });
    }

    // Sub-category relay hubs (used in mindmap)
    const domainSubsMap = new Map();
    for (const dom of activeDomains) {
      const canonical = ((taxonomy && taxonomy.subs && taxonomy.subs[dom]) || []).map((s) => s.id);
      const present = [];
      for (const sid of canonical) {
        const key = `${dom}:${sid}`;
        if (subPaperMap.has(key)) present.push(subPaperMap.get(key));
      }
      for (const entry of subPaperMap.values()) {
        if (entry.domain === dom && !canonical.includes(entry.sub)) present.push(entry);
      }
      domainSubsMap.set(dom, present);

      present.forEach((entry, sIdx) => {
        const meta = resolveSubMeta(taxonomy, dom, entry.sub === 'other' ? '' : entry.sub);
        const anc = anchors[dom] || { x: 0, y: 0 };
        const ang = (sIdx / Math.max(1, present.length)) * Math.PI * 2;
        const venueCount = entry.papers.filter((p) => Boolean(p.venue)).length;
        const scored = entry.papers.filter((p) => Number.isFinite(p.score));
        const avgScore = scored.length
          ? Math.round(scored.reduce((acc, p) => acc + p.score, 0) / scored.length)
          : null;
        const subId = `sub:${dom}:${entry.sub}`;
        addNode({
          id: subId,
          kind: 'sub',
          domain: dom,
          sub: entry.sub,
          domainLabel: resolveDomainLabel(taxonomy, dom),
          short: meta.short || entry.sub,
          label: meta.label || meta.short || entry.sub,
          desc: meta.desc || '',
          count: entry.papers.length,
          venueCount,
          avgScore,
          r: 8.2 + Math.min(3.8, Math.sqrt(entry.papers.length) * 0.55),
          x: anc.x + Math.cos(ang) * 70,
          y: anc.y + Math.sin(ang) * 70,
          vx: 0,
          vy: 0,
        });
        edges.push({ s: `dom:${dom}`, t: subId, kind: 'tree-sub', layout: 'mindmap' });
      });
    }

    // Paper nodes
    const methodPaperAcc = new Map();
    papers.forEach((p, i) => {
      const dom = p.domain || 'other';
      const sub = p.sub || 'other';
      const anc = anchors[dom] || { x: 0, y: 0 };
      const ang = (i * 2.3999632) % (Math.PI * 2);
      const rad = 60 + ((i * 41) % 145);
      const rawScore = Number.isFinite(p.score) ? p.score : null;
      const visualScore = rawScore !== null ? rawScore : 70;
      const r = 4.0 + Math.max(0, (clamp(visualScore, 45, 100) - 55) * 0.145);
      const meta = resolveSubMeta(taxonomy, dom, sub === 'other' ? '' : sub);
      const venue = String(p.venue || '').trim();
      const node = addNode({
        id: `p:${p.slug}`,
        kind: 'paper',
        slug: p.slug,
        href: p.href || `articles/${p.slug}.html`,
        label: p.title || p.slug,
        summary: p.summary || '',
        domain: dom,
        domainLabel: resolveDomainLabel(taxonomy, dom),
        sub,
        subShort: meta.short || sub,
        subLabel: meta.label || meta.short || sub,
        evidence: p.evidence || '',
        venue,
        isAwardVenue: Boolean(venue && AWARD_VENUE_RE.test(venue)),
        score: visualScore,
        rawScore,
        tier: p.tier || '',
        date: p.date || '',
        methods: Array.isArray(p.methods) ? p.methods : [],
        r,
        x: anc.x + Math.cos(ang) * rad,
        y: anc.y + Math.sin(ang) * rad,
        vx: 0,
        vy: 0,
      });

      edges.push({ s: `dom:${dom}`, t: node.id, kind: 'domain', layout: 'brain' });
      edges.push({ s: `sub:${dom}:${sub}`, t: node.id, kind: 'tree-paper', layout: 'mindmap' });

      for (const m of node.methods) {
        if (topMethodSet.has(m)) {
          edges.push({ s: node.id, t: `m:${m}`, kind: 'method', layout: 'brain' });
          if (!methodPaperAcc.has(m)) methodPaperAcc.set(m, []);
          methodPaperAcc.get(m).push(node);
        }
      }
    });

    // Shared method synapse hubs (positioned initially near centroid of connected papers)
    topMethods.forEach((m, i) => {
      const linked = methodPaperAcc.get(m) || [];
      let cx = 0;
      let cy = 0;
      if (linked.length > 0) {
        for (const p of linked) {
          cx += p.x;
          cy += p.y;
        }
        cx /= linked.length;
        cy /= linked.length;
      } else {
        const ang = (i / Math.max(1, topMethods.length)) * Math.PI * 2;
        cx = Math.cos(ang) * 115;
        cy = Math.sin(ang) * 115;
      }
      const jitterAng = i * 2.3999632;
      addNode({
        id: `m:${m}`,
        kind: 'method',
        domain: 'method',
        label: m,
        count: methodCounts.get(m) || linked.length,
        r: 5.8 + Math.min(6.2, (methodCounts.get(m) || 2) * 0.44),
        x: cx + Math.cos(jitterAng) * 14,
        y: cy + Math.sin(jitterAng) * 14,
        vx: 0,
        vy: 0,
      });
    });

    // Build layout-scoped adjacency maps
    const adjBrain = new Map();
    const adjMindmap = new Map();
    for (const n of nodes) {
      adjBrain.set(n.id, new Set());
      adjMindmap.set(n.id, new Set());
    }
    for (const e of edges) {
      const map = e.layout === 'mindmap' ? adjMindmap : adjBrain;
      if (map.has(e.s) && map.has(e.t)) {
        map.get(e.s).add(e.t);
        map.get(e.t).add(e.s);
      }
    }

    // 3. Precompute radial mindmap target positions: root -> domain -> sub -> score-ordered paper rings
    const mindPos = new Map();
    mindPos.set('root', { x: 0, y: 0 });
    const singleDomain = activeDomains.length === 1;

    if (singleDomain) {
      const dom = activeDomains[0];
      mindPos.set(`dom:${dom}`, { x: 0, y: 0 });
      const subs = domainSubsMap.get(dom) || [];
      const totalWeight = subs.reduce((acc, s) => acc + Math.max(3, s.papers.length), 0) || 1;
      let cursor = -Math.PI * 0.85;
      for (const sEntry of subs) {
        const weight = Math.max(3, sEntry.papers.length);
        const span = (weight / totalWeight) * Math.PI * 2;
        const midAng = cursor + span / 2;
        const subR = subs.length === 1 ? 0 : 128;
        mindPos.set(`sub:${dom}:${sEntry.sub}`, {
          x: Math.cos(midAng) * subR,
          y: Math.sin(midAng) * subR,
        });
        placeMindmapPapers(
          mindPos,
          sEntry.papers,
          nodeMap,
          midAng,
          subs.length === 1 ? Math.PI * 2 * 0.92 : span,
          subs.length === 1 ? 140 : 228,
          52,
          1.06,
          0.94,
        );
        cursor += span;
      }
    } else if (activeDomains.length > 1) {
      const weights = activeDomains.map((d) => Math.max(8, (domainPaperMap.get(d) || []).length));
      const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
      let domCursor = -Math.PI * 0.95;

      activeDomains.forEach((dom, di) => {
        const domSpan = (weights[di] / totalWeight) * Math.PI * 2;
        const domMid = domCursor + domSpan / 2;
        const domR = 122;
        mindPos.set(`dom:${dom}`, {
          x: Math.cos(domMid) * domR * 1.08,
          y: Math.sin(domMid) * domR * 0.94,
        });

        const subs = domainSubsMap.get(dom) || [];
        const domPad = Math.min(0.08, domSpan * 0.06);
        const usableDomSpan = Math.max(0.25, domSpan - domPad * 2);
        const subWeights = subs.map((s) => Math.max(3, s.papers.length));
        const subTotal = subWeights.reduce((a, b) => a + b, 0) || 1;
        let subCursor = domCursor + domPad;

        subs.forEach((sEntry, si) => {
          const sSpan = (subWeights[si] / subTotal) * usableDomSpan;
          const sMid = subCursor + sSpan / 2;
          const subR = 230;
          mindPos.set(`sub:${dom}:${sEntry.sub}`, {
            x: Math.cos(sMid) * subR * 1.08,
            y: Math.sin(sMid) * subR * 0.94,
          });
          placeMindmapPapers(
            mindPos,
            sEntry.papers,
            nodeMap,
            sMid,
            sSpan,
            320,
            52,
            1.08,
            0.94,
          );
          subCursor += sSpan;
        });

        domCursor += domSpan;
      });
    }

    // Method hub parking positions in mindmap (hidden in mindmap, keeps smooth transition back to brain)
    topMethods.forEach((m, i) => {
      const ang = (i / Math.max(1, topMethods.length)) * Math.PI * 2;
      mindPos.set(`m:${m}`, { x: Math.cos(ang) * 76, y: Math.sin(ang) * 66 });
    });

    return {
      nodes,
      nodeMap,
      edges,
      adjBrain,
      adjMindmap,
      mindPos,
      anchors,
      activeDomains,
      topMethods,
      singleDomain,
    };
  }

  function placeMindmapPapers(mindPos, rawPapers, nodeMap, centerAng, sectorSpan, startR, ringGap, scaleX, scaleY) {
    const sorted = rawPapers
      .map((p) => nodeMap.get(`p:${p.slug}`))
      .filter(Boolean)
      .sort((a, b) => (b.score - a.score) || b.date.localeCompare(a.date));

    const pad = Math.min(0.055, sectorSpan * 0.08);
    const usable = Math.max(0.14, sectorSpan - pad * 2);
    let idx = 0;
    let ring = 0;
    while (idx < sorted.length) {
      const radius = startR + ring * ringGap;
      const arcLen = usable * radius;
      const cap = Math.max(2, Math.floor(arcLen / 24));
      const slice = sorted.slice(idx, idx + cap);
      const count = slice.length;
      slice.forEach((node, k) => {
        const t = count === 1 ? 0.5 : k / (count - 1);
        const ang = centerAng - usable / 2 + t * usable;
        mindPos.set(node.id, {
          x: Math.cos(ang) * radius * scaleX,
          y: Math.sin(ang) * radius * scaleY,
        });
      });
      idx += count;
      ring += 1;
    }
  }

  if (typeof module !== 'undefined') {
    module.exports = {
      buildGraphModel,
      computeDomainAnchors,
      DOMAIN_COLOR,
      MAX_METHOD_HUBS,
    };
  }
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  function createController(opts) {
    const options = opts || {};
    const panel = document.querySelector('#paper-graph-panel');
    const stage = document.querySelector('#paper-graph-stage');
    const canvas = document.querySelector('#paper-graph-canvas');
    const layoutGroup = document.querySelector('#paper-graph-layout');
    const zoomInBtn = document.querySelector('#paper-graph-zoom-in');
    const zoomOutBtn = document.querySelector('#paper-graph-zoom-out');
    const resetBtn = document.querySelector('#paper-graph-reset');
    const fullBtn = document.querySelector('#paper-graph-fullscreen');
    const statEl = document.querySelector('#paper-graph-stat');

    const insEl = document.querySelector('#paper-graph-inspector');
    const insBadges = document.querySelector('#graph-ins-badges');
    const insScore = document.querySelector('#graph-ins-score');
    const insTitle = document.querySelector('#graph-ins-title');
    const insSummary = document.querySelector('#graph-ins-summary');
    const insBody = document.querySelector('#graph-ins-body');
    const insFoot = document.querySelector('#graph-ins-foot');
    const insClose = document.querySelector('#graph-ins-close');

    if (!panel || !stage || !canvas) return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    let reducedMotion = Boolean(motionQuery && motionQuery.matches);
    if (motionQuery && motionQuery.addEventListener) {
      motionQuery.addEventListener('change', (e) => {
        reducedMotion = e.matches;
        if (active) {
          if (reducedMotion) {
            stopLoop();
            drawFrame(true);
          } else {
            ensureLoop();
          }
        }
      });
    }

    let W = 900;
    let H = 560;
    let DPR = Math.min(window.devicePixelRatio || 1, 2);

    // Subtle deterministic background starfield
    const stars = (() => {
      let seed = 20261206;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      return Array.from({ length: 78 }, () => ({
        rx: rand(),
        ry: rand(),
        r: 0.6 + rand() * 1.15,
        a: 0.12 + rand() * 0.34,
      }));
    })();

    let model = buildGraphModel([], null);
    let layout = 'brain';
    let active = false;
    let rafId = null;
    let simAlpha = 1.0;
    let physicsSettled = false;
    let mindmapSettled = false;
    let lastFilters = {};
    let activeTagHighlight = '';
    let focusedMethod = '';

    const cam = { x: 0, y: 0, k: 0.88 };
    let camTarget = null;
    let hovered = null;
    let selected = null;
    let dragNode = null;
    let dragMoved = false;
    let pointerDownPos = null;
    let panning = false;
    let panStart = { x: 0, y: 0 };
    const activePointers = new Map();
    let pinchStart = null;
    let pulses = [];
    let isPseudoFullscreen = false;

    function rebuildPulses() {
      const count = clamp(Math.round(model.edges.length * 0.14), 18, 48);
      pulses = Array.from({ length: count }, (_, i) => ({
        edgeIdx: model.edges.length ? (i * 13) % model.edges.length : 0,
        t: (i * 0.173) % 1,
        speed: 0.0045 + ((i * 7) % 10) * 0.00055,
      }));
    }

    function isNodeVisible(n) {
      if (!n) return false;
      if (n.kind === 'root') return layout === 'mindmap' && !model.singleDomain;
      if (n.kind === 'sub') return layout === 'mindmap';
      if (n.kind === 'method') return layout === 'brain';
      return true;
    }

    function isEdgeVisible(e) {
      if (!e || e.layout !== layout) return false;
      const s = model.nodeMap.get(e.s);
      const t = model.nodeMap.get(e.t);
      return isNodeVisible(s) && isNodeVisible(t);
    }

    function activeAdj() {
      return layout === 'mindmap' ? model.adjMindmap : model.adjBrain;
    }

    function resize() {
      const rect = stage.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return false;
      W = Math.max(280, Math.round(rect.width));
      H = Math.max(320, Math.round(rect.height));
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * DPR);
      canvas.height = Math.round(H * DPR);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      return true;
    }

    function screenToWorld(sx, sy) {
      return {
        x: (sx - W / 2) / cam.k + cam.x,
        y: (sy - H / 2) / cam.k + cam.y,
      };
    }

    function computeFitTarget() {
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      let count = 0;

      for (const n of model.nodes) {
        if (!isNodeVisible(n)) continue;
        const pos = layout === 'mindmap' ? (model.mindPos.get(n.id) || n) : n;
        if (!Number.isFinite(pos.x) || !Number.isFinite(pos.y)) continue;
        minX = Math.min(minX, pos.x - n.r - 18);
        maxX = Math.max(maxX, pos.x + n.r + 18);
        minY = Math.min(minY, pos.y - n.r - 22);
        maxY = Math.max(maxY, pos.y + n.r + 18);
        count += 1;
      }

      if (count === 0) return { x: 0, y: 0, k: 0.9 };
      const bw = Math.max(180, maxX - minX);
      const bh = Math.max(180, maxY - minY);
      const padX = W < 520 ? 22 : 40;
      const padY = W < 520 ? 36 : 42;
      const k = clamp(Math.min((W - padX * 2) / bw, (H - padY * 2) / bh), MIN_ZOOM, 1.38);
      return {
        x: (minX + maxX) / 2,
        y: (minY + maxY) / 2,
        k,
      };
    }

    function fitToView(animate) {
      const target = computeFitTarget();
      if (!animate || reducedMotion) {
        cam.x = target.x;
        cam.y = target.y;
        cam.k = target.k;
        camTarget = null;
      } else {
        camTarget = target;
      }
      requestSingleDraw();
    }

    function focusCameraOn(x, y, minScale) {
      const targetK = Math.max(cam.k, minScale || 1.05);
      if (reducedMotion) {
        cam.x = x;
        cam.y = y;
        cam.k = clamp(targetK, MIN_ZOOM, MAX_ZOOM);
        camTarget = null;
      } else {
        camTarget = { x, y, k: clamp(targetK, MIN_ZOOM, MAX_ZOOM) };
      }
      requestSingleDraw();
    }

    function wakePhysics(alpha) {
      simAlpha = Math.max(simAlpha, alpha || 0.7);
      physicsSettled = false;
      mindmapSettled = false;
      ensureLoop();
    }

    function stepBrainPhysics(forceStep) {
      if (!forceStep && physicsSettled && !dragNode) return;

      const visibleNodes = model.nodes.filter(isNodeVisible);
      const visibleCount = visibleNodes.length;
      if (visibleCount === 0) {
        physicsSettled = true;
        return;
      }

      // Compute centroids for method hubs so cross-domain synapses float naturally between clusters
      const methodCentroids = new Map();
      for (const n of visibleNodes) {
        if (n.kind !== 'method') continue;
        const neigh = model.adjBrain.get(n.id);
        if (!neigh || neigh.size === 0) continue;
        let sx = 0;
        let sy = 0;
        let cnt = 0;
        for (const id of neigh) {
          const p = model.nodeMap.get(id);
          if (p && p.kind === 'paper') {
            sx += p.x;
            sy += p.y;
            cnt += 1;
          }
        }
        if (cnt > 0) methodCentroids.set(n.id, { x: sx / cnt, y: sy / cnt });
      }

      for (let i = 0; i < visibleCount; i++) {
        const a = visibleNodes[i];
        if (a.kind === 'method') {
          const cent = methodCentroids.get(a.id) || { x: 0, y: 0 };
          a.vx += (cent.x - a.x) * 0.0085 - a.x * 0.0012;
          a.vy += (cent.y - a.y) * 0.0085 - a.y * 0.0012;
        } else {
          const anc = model.anchors[a.domain] || { x: 0, y: 0 };
          const pull = a.kind === 'domain' ? 0.024 : 0.0046;
          a.vx += (anc.x - a.x) * pull;
          a.vy += (anc.y - a.y) * pull;
        }

        for (let j = i + 1; j < visibleCount; j++) {
          const b = visibleNodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const d2 = dx * dx + dy * dy + 14;
          if (d2 > 24000) continue;
          const d = Math.sqrt(d2);
          const rep =
            a.kind === 'domain' || b.kind === 'domain'
              ? 780
              : a.kind === 'method' || b.kind === 'method'
                ? 330
                : 175;
          let f = rep / d2;
          const minDist = a.r + b.r + (a.kind === 'paper' && b.kind === 'paper' ? 10 : 16);
          if (d < minDist) {
            f += (minDist - d) * 0.16;
          }
          const fx = (dx / d) * f;
          const fy = (dy / d) * f;
          a.vx += fx;
          a.vy += fy;
          b.vx -= fx;
          b.vy -= fy;
        }
      }

      for (const e of model.edges) {
        if (e.layout !== 'brain') continue;
        const s = model.nodeMap.get(e.s);
        const t = model.nodeMap.get(e.t);
        if (!isNodeVisible(s) || !isNodeVisible(t)) continue;
        const dx = t.x - s.x;
        const dy = t.y - s.y;
        const d = Math.sqrt(dx * dx + dy * dy) || 1;
        const ideal = e.kind === 'method' ? 92 : 104;
        const k = e.kind === 'method' ? 0.0085 : 0.0044;
        const f = (d - ideal) * k;
        const fx = (dx / d) * f;
        const fy = (dy / d) * f;
        if (s !== dragNode) {
          s.vx += fx;
          s.vy += fy;
        }
        if (t !== dragNode) {
          t.vx -= fx;
          t.vy -= fy;
        }
      }

      const maxStep = 8 * clamp(simAlpha, 0.25, 1.0);
      let maxVel = 0;
      for (const n of visibleNodes) {
        if (n === dragNode) {
          n.vx = 0;
          n.vy = 0;
          continue;
        }
        n.vx *= 0.82;
        n.vy *= 0.82;
        const stepX = clamp(n.vx, -maxStep, maxStep);
        const stepY = clamp(n.vy, -maxStep, maxStep);
        n.x += stepX;
        n.y += stepY;
        const speed = Math.hypot(stepX, stepY);
        if (speed > maxVel) maxVel = speed;
      }

      if (!dragNode) {
        simAlpha *= 0.986;
        if (simAlpha < 0.015 && maxVel < 0.08) {
          physicsSettled = true;
        }
      }
    }

    function stepMindmapTransition(instant) {
      if (mindmapSettled && !instant) return;
      let maxDelta = 0;
      for (const n of model.nodes) {
        if (n === dragNode) continue;
        const target = model.mindPos.get(n.id) || { x: 0, y: 0 };
        if (instant || reducedMotion) {
          n.x = target.x;
          n.y = target.y;
          n.vx = 0;
          n.vy = 0;
        } else {
          const dx = target.x - n.x;
          const dy = target.y - n.y;
          n.x += dx * 0.14;
          n.y += dy * 0.14;
          n.vx = 0;
          n.vy = 0;
          const dist = Math.hypot(dx, dy);
          if (dist > maxDelta) maxDelta = dist;
        }
      }
      if (instant || reducedMotion || maxDelta < 0.28) {
        mindmapSettled = true;
      }
    }

    function stepCamera() {
      if (!camTarget) return;
      const dx = camTarget.x - cam.x;
      const dy = camTarget.y - cam.y;
      const dk = camTarget.k - cam.k;
      if (Math.abs(dx) < 0.3 && Math.abs(dy) < 0.3 && Math.abs(dk) < 0.002) {
        cam.x = camTarget.x;
        cam.y = camTarget.y;
        cam.k = camTarget.k;
        camTarget = null;
      } else {
        cam.x += dx * 0.16;
        cam.y += dy * 0.16;
        cam.k += dk * 0.16;
      }
    }

    function getHighlightContext() {
      const focus = hovered || selected;
      const primaryIds = new Set();
      const secondaryIds = new Set();
      const hotEdges = new Set();
      const secondaryEdges = new Set();

      if (focus && isNodeVisible(focus)) {
        primaryIds.add(focus.id);
        const adj = activeAdj().get(focus.id);
        if (adj) {
          for (const nid of adj) {
            const neighbor = model.nodeMap.get(nid);
            if (neighbor && isNodeVisible(neighbor)) primaryIds.add(nid);
          }
        }
        // In mindmap mode, trace ancestor chain up to domain & root for crisp hierarchy highlight
        if (layout === 'mindmap') {
          if (focus.kind === 'paper') {
            const subId = `sub:${focus.domain}:${focus.sub}`;
            const domId = `dom:${focus.domain}`;
            if (model.nodeMap.has(subId)) primaryIds.add(subId);
            if (model.nodeMap.has(domId)) primaryIds.add(domId);
            if (isNodeVisible(model.nodeMap.get('root'))) primaryIds.add('root');
          } else if (focus.kind === 'sub') {
            const domId = `dom:${focus.domain}`;
            if (model.nodeMap.has(domId)) primaryIds.add(domId);
            if (isNodeVisible(model.nodeMap.get('root'))) primaryIds.add('root');
          }
        }
        // When focusing a paper in brain mode, also illuminate sibling papers sharing its method synapses!
        if (layout === 'brain' && focus.kind === 'paper') {
          for (const m of focus.methods) {
            const mId = `m:${m}`;
            if (!model.nodeMap.has(mId)) continue;
            const mNeighbors = model.adjBrain.get(mId);
            if (!mNeighbors) continue;
            for (const pid of mNeighbors) {
              if (pid !== focus.id && !primaryIds.has(pid)) {
                secondaryIds.add(pid);
              }
            }
          }
        }
        for (let i = 0; i < model.edges.length; i++) {
          const e = model.edges[i];
          if (!isEdgeVisible(e)) continue;
          if (e.s === focus.id || e.t === focus.id) {
            hotEdges.add(i);
          } else if (layout === 'mindmap' && primaryIds.has(e.s) && primaryIds.has(e.t)) {
            hotEdges.add(i);
          } else if (
            layout === 'brain' &&
            e.kind === 'method' &&
            ((primaryIds.has(e.s) && secondaryIds.has(e.t)) ||
              (primaryIds.has(e.t) && secondaryIds.has(e.s)))
          ) {
            secondaryEdges.add(i);
          }
        }
        return { active: true, focus, primaryIds, secondaryIds, hotEdges, secondaryEdges };
      }

      const methodKey = focusedMethod || activeTagHighlight;
      if (methodKey) {
        const mHubId = `m:${methodKey}`;
        if (layout === 'brain' && model.nodeMap.has(mHubId)) {
          primaryIds.add(mHubId);
        }
        for (const n of model.nodes) {
          if (n.kind === 'paper' && n.methods.includes(methodKey)) {
            primaryIds.add(n.id);
          }
        }
        if (primaryIds.size > 0) {
          for (let i = 0; i < model.edges.length; i++) {
            const e = model.edges[i];
            if (!isEdgeVisible(e)) continue;
            if (e.s === mHubId || e.t === mHubId) hotEdges.add(i);
            else if (primaryIds.has(e.s) || primaryIds.has(e.t)) secondaryEdges.add(i);
          }
          return { active: true, focus: null, primaryIds, secondaryIds, hotEdges, secondaryEdges };
        }
      }

      return { active: false, focus: null, primaryIds, secondaryIds, hotEdges, secondaryEdges };
    }

    function drawBackground() {
      const grad = ctx.createRadialGradient(W * 0.5, H * 0.44, 16, W * 0.5, H * 0.5, Math.max(W, H) * 0.78);
      grad.addColorStop(0, '#131d33');
      grad.addColorStop(0.62, '#0a0f1d');
      grad.addColorStop(1, '#050810');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Subtle deep-space starfield
      for (const s of stars) {
        ctx.beginPath();
        ctx.arc(s.rx * W, s.ry * H, s.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(203, 213, 225, ${s.a})`;
        ctx.fill();
      }
    }

    function drawFrame(skipAdvance) {
      if (!skipAdvance) {
        stepCamera();
        if (layout === 'mindmap') stepMindmapTransition(false);
        else stepBrainPhysics(false);
      }

      drawBackground();

      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(cam.k, cam.k);
      ctx.translate(-cam.x, -cam.y);

      const hl = getHighlightContext();

      // Soft domain nebula glow clouds in brain mode
      if (layout === 'brain') {
        for (const dom of model.activeDomains) {
          const domNode = model.nodeMap.get(`dom:${dom}`);
          if (!domNode) continue;
          const col = DOMAIN_COLOR[dom] || DOMAIN_COLOR.other;
          const rad = 165;
          const g = ctx.createRadialGradient(domNode.x, domNode.y, 8, domNode.x, domNode.y, rad);
          g.addColorStop(0, hexToRgba(col, 0.11));
          g.addColorStop(0.6, hexToRgba(col, 0.035));
          g.addColorStop(1, hexToRgba(col, 0));
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(domNode.x, domNode.y, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 1. Draw edges
      for (let i = 0; i < model.edges.length; i++) {
        const e = model.edges[i];
        if (!isEdgeVisible(e)) continue;
        const s = model.nodeMap.get(e.s);
        const t = model.nodeMap.get(e.t);

        const isHot = hl.hotEdges.has(i);
        const isSecondary = hl.secondaryEdges.has(i);
        const dim = hl.active && !isHot && !isSecondary;

        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        if (e.kind === 'method') {
          const mx = (s.x + t.x) / 2;
          const my = (s.y + t.y) / 2;
          const dx = t.x - s.x;
          const dy = t.y - s.y;
          ctx.quadraticCurveTo(mx - dy * 0.08, my + dx * 0.08, t.x, t.y);
        } else {
          ctx.lineTo(t.x, t.y);
        }

        if (isHot) {
          const col =
            e.kind === 'method'
              ? 'rgba(244, 114, 182, 0.90)'
              : hexToRgba(DOMAIN_COLOR[t.domain] || DOMAIN_COLOR[s.domain] || '#38bdf8', 0.86);
          ctx.strokeStyle = col;
          ctx.lineWidth = (e.kind === 'tree-root' ? 2.1 : 1.65) / cam.k;
        } else if (isSecondary) {
          ctx.strokeStyle =
            e.kind === 'method' ? 'rgba(244, 114, 182, 0.48)' : 'rgba(148, 163, 184, 0.28)';
          ctx.lineWidth = 1.15 / cam.k;
        } else {
          if (e.kind === 'method') {
            ctx.strokeStyle = dim ? 'rgba(244, 114, 182, 0.035)' : 'rgba(244, 114, 182, 0.20)';
            ctx.lineWidth = 0.85 / cam.k;
          } else if (e.kind === 'tree-root' || e.kind === 'tree-sub') {
            const domCol = DOMAIN_COLOR[t.domain] || '#94a3b8';
            ctx.strokeStyle = dim ? 'rgba(148, 163, 184, 0.05)' : hexToRgba(domCol, 0.38);
            ctx.lineWidth = (e.kind === 'tree-root' ? 1.5 : 1.15) / cam.k;
          } else {
            ctx.strokeStyle = dim ? 'rgba(148, 163, 184, 0.035)' : 'rgba(148, 163, 184, 0.14)';
            ctx.lineWidth = 0.78 / cam.k;
          }
        }
        ctx.stroke();
      }

      // 2. Draw flowing neural pulses (skipped when prefers-reduced-motion: reduce)
      if (!reducedMotion && model.edges.length > 0) {
        const hotList = hl.active ? Array.from(hl.hotEdges) : null;
        for (const p of pulses) {
          if (!skipAdvance) {
            p.t += p.speed;
            if (p.t >= 1) {
              p.t = 0;
              if (hotList && hotList.length > 0) {
                p.edgeIdx = hotList[Math.floor(Math.random() * hotList.length)];
              } else {
                p.edgeIdx = Math.floor(Math.random() * model.edges.length);
              }
            }
          }
          const e = model.edges[p.edgeIdx];
          if (!isEdgeVisible(e)) continue;
          if (hl.active && !hl.hotEdges.has(p.edgeIdx) && !hl.secondaryEdges.has(p.edgeIdx)) continue;
          const s = model.nodeMap.get(e.s);
          const t = model.nodeMap.get(e.t);
          let px;
          let py;
          if (e.kind === 'method') {
            const mx = (s.x + t.x) / 2 - (t.y - s.y) * 0.08;
            const my = (s.y + t.y) / 2 + (t.x - s.x) * 0.08;
            const u = 1 - p.t;
            px = u * u * s.x + 2 * u * p.t * mx + p.t * p.t * t.x;
            py = u * u * s.y + 2 * u * p.t * my + p.t * p.t * t.y;
          } else {
            px = s.x + (t.x - s.x) * p.t;
            py = s.y + (t.y - s.y) * p.t;
          }
          const pulseCol =
            e.kind === 'method'
              ? 'rgba(244, 114, 182, 0.94)'
              : hexToRgba(DOMAIN_COLOR[t.domain] || '#7dd3fc', 0.92);
          const pr = 2.3 / Math.sqrt(cam.k);
          ctx.beginPath();
          ctx.arc(px, py, pr * 2.1, 0, Math.PI * 2);
          ctx.fillStyle =
            e.kind === 'method' ? 'rgba(244, 114, 182, 0.22)' : 'rgba(125, 211, 252, 0.20)';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(px, py, pr, 0, Math.PI * 2);
          ctx.fillStyle = pulseCol;
          ctx.fill();
        }
      }

      // 3. Draw nodes (papers first, then methods, subs, domains, root on top)
      const layerRank = { paper: 0, method: 1, sub: 2, domain: 3, root: 4 };
      const drawList = model.nodes
        .filter(isNodeVisible)
        .sort((a, b) => (layerRank[a.kind] || 0) - (layerRank[b.kind] || 0));

      const paperCount = model.nodes.filter((n) => n.kind === 'paper').length;
      const secondaryLabelIds = new Set();
      if (hl.secondaryIds.size > 0) {
        Array.from(hl.secondaryIds)
          .map((id) => model.nodeMap.get(id))
          .filter((x) => x && x.kind === 'paper')
          .sort((a, b) => b.score - a.score)
          .slice(0, 5)
          .forEach((x) => secondaryLabelIds.add(x.id));
      }

      for (const n of drawList) {
        const isPrimary = hl.primaryIds.has(n.id);
        const isSecondary = hl.secondaryIds.has(n.id);
        const isSelected = selected && selected.id === n.id;
        const isHovered = hovered && hovered.id === n.id;
        const dim = hl.active && !isPrimary && !isSecondary;
        const col = DOMAIN_COLOR[n.domain] || DOMAIN_COLOR.other;

        // Glow halo for hubs, high-score (80+) papers, or highlighted nodes
        if (!dim && (n.kind !== 'paper' || n.score >= 80 || isPrimary || isSelected)) {
          const haloMult = isSelected || isHovered ? 2.55 : isPrimary ? 2.2 : n.kind === 'paper' ? 1.95 : 1.75;
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.r * haloMult, 0, Math.PI * 2);
          ctx.fillStyle = hexToRgba(col, isPrimary || isSelected ? 0.26 : 0.14);
          ctx.fill();
        }

        // Golden outer ring for published top-venue papers (brighter for Oral/Spotlight/Best Paper)
        if (!dim && n.kind === 'paper' && n.venue) {
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.r + (n.isAwardVenue ? 2.8 : 2.2), 0, Math.PI * 2);
          ctx.strokeStyle = n.isAwardVenue
            ? 'rgba(253, 224, 71, 0.95)'
            : 'rgba(251, 191, 36, 0.78)';
          ctx.lineWidth = (n.isAwardVenue ? 1.65 : 1.15) / cam.k;
          ctx.stroke();
          if (n.isAwardVenue) {
            ctx.beginPath();
            ctx.arc(n.x, n.y, n.r + 4.8, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(253, 224, 71, 0.28)';
            ctx.lineWidth = 0.9 / cam.k;
            ctx.stroke();
          }
        }

        // Node body
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        if (dim) {
          ctx.fillStyle = 'rgba(100, 116, 139, 0.20)';
        } else if (isSecondary && !isPrimary) {
          ctx.fillStyle = hexToRgba(col, 0.80);
        } else {
          ctx.fillStyle = col;
        }
        ctx.fill();

        // Subtle inner rim for hubs
        if (!dim && n.kind !== 'paper') {
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(248, 250, 252, 0.36)';
          ctx.lineWidth = 1.0 / cam.k;
          ctx.stroke();
        }

        // Selection ring
        if (isSelected || isHovered) {
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.r + 4.4, 0, Math.PI * 2);
          ctx.strokeStyle = isSelected ? 'rgba(248, 250, 252, 0.92)' : 'rgba(125, 211, 252, 0.72)';
          ctx.lineWidth = 1.5 / cam.k;
          ctx.stroke();
        }

        // Labels
        const showLabel =
          n.kind === 'root' ||
          n.kind === 'domain' ||
          n.kind === 'sub' ||
          (n.kind === 'method' && (!dim || isPrimary)) ||
          (n.kind === 'paper' &&
            (isPrimary ||
              (isSecondary && (secondaryLabelIds.has(n.id) || cam.k > 1.32)) ||
              (!dim && (cam.k > 1.32 || paperCount <= 18 || (n.score >= 82 && cam.k > 0.65)))));

        if (showLabel) {
          const text =
            n.kind === 'sub'
              ? n.short
              : n.kind === 'domain'
                ? n.shortLabel || n.label
                : n.label.length > 18
                  ? `${n.label.slice(0, 17)}…`
                  : n.label;
          const fontSize =
            n.kind === 'root' || n.kind === 'domain'
              ? 12
              : n.kind === 'sub'
                ? 11
                : 10.5;
          const weight = n.kind === 'root' || n.kind === 'domain' || n.kind === 'sub' ? '600' : '500';
          ctx.font = `${weight} ${fontSize}px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          const ly = n.y - n.r - 4.5;
          if (!dim) {
            ctx.lineJoin = 'round';
            ctx.lineWidth = 3.2 / Math.max(0.75, cam.k);
            ctx.strokeStyle = 'rgba(5, 8, 16, 0.82)';
            ctx.strokeText(text, n.x, ly);
          }
          ctx.fillStyle = dim
            ? 'rgba(148, 163, 184, 0.22)'
            : n.kind === 'method'
              ? '#fbcfe8'
              : n.kind === 'sub'
                ? '#e2e8f0'
                : '#f8fafc';
          ctx.fillText(text, n.x, ly);
        }
      }

      ctx.restore();
    }

    function loop() {
      if (!active || document.hidden) {
        rafId = null;
        return;
      }
      drawFrame(false);
      if (reducedMotion && !camTarget) {
        rafId = null;
        return;
      }
      rafId = window.requestAnimationFrame(loop);
    }

    function ensureLoop() {
      if (!active || document.hidden) return;
      if (reducedMotion) {
        drawFrame(false);
        return;
      }
      if (!rafId) {
        rafId = window.requestAnimationFrame(loop);
      }
    }

    function requestSingleDraw() {
      if (!active) return;
      if (reducedMotion) {
        drawFrame(false);
      } else {
        ensureLoop();
      }
    }

    function stopLoop() {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    function pickNode(sx, sy) {
      const w = screenToWorld(sx, sy);
      let best = null;
      let bestScore = Infinity;
      for (const n of model.nodes) {
        if (!isNodeVisible(n)) continue;
        const hitPad = Math.max(n.r + 6 / cam.k, 16 / cam.k);
        const d = Math.hypot(n.x - w.x, n.y - w.y);
        if (d <= hitPad && d < bestScore) {
          best = n;
          bestScore = d;
        }
      }
      return best;
    }

    function updateStatBar() {
      if (!statEl) return;
      const paperCount = model.nodes.filter((n) => n.kind === 'paper').length;
      const methodCount = model.topMethods.length;
      const venueCount = model.nodes.filter((n) => n.kind === 'paper' && n.venue).length;
      const modeText =
        layout === 'brain'
          ? `${paperCount} 篇论文 · ${methodCount} 个方法突触 · ${venueCount} 篇顶会`
          : `${paperCount} 篇论文 · ${model.activeDomains.length} 赛道辐射视图 · ${venueCount} 篇顶会`;
      const hint = W < 540 ? '轻点查看 · 双指缩放' : '悬停点亮链路 · 拖拽节点 · 滚轮缩放';
      statEl.textContent = `${modeText} · ${hint}`;
    }

    function makeBadge(text, cls) {
      const span = document.createElement('span');
      span.className = `graph-ins-badge${cls ? ' ' + cls : ''}`;
      span.textContent = text;
      return span;
    }

    function selectNodeById(nodeId, panToIt) {
      const target = model.nodeMap.get(nodeId);
      if (!target || !isNodeVisible(target)) return;
      selected = target;
      focusedMethod = '';
      renderInspector(target);
      if (panToIt) {
        focusCameraOn(target.x, target.y, Math.max(cam.k, 1.08));
      }
      requestSingleDraw();
    }

    function focusMethodInGraph(methodName) {
      const clean = String(methodName || '').trim();
      if (!clean) return;
      const hub = model.nodeMap.get(`m:${clean}`);
      if (layout === 'brain' && hub && isNodeVisible(hub)) {
        selected = hub;
        focusedMethod = '';
        renderInspector(hub);
        focusCameraOn(hub.x, hub.y, Math.max(cam.k, 1.05));
        requestSingleDraw();
        return;
      }
      // Method has <2 papers or user is in mindmap: highlight all matching papers directly in graph!
      focusedMethod = clean;
      selected = null;
      renderMethodFocusInspector(clean);
      const matched = model.nodes.filter((n) => n.kind === 'paper' && n.methods.includes(clean));
      if (matched.length > 0) {
        const cx = matched.reduce((acc, p) => acc + p.x, 0) / matched.length;
        const cy = matched.reduce((acc, p) => acc + p.y, 0) / matched.length;
        focusCameraOn(cx, cy, Math.max(cam.k, 0.96));
      }
      requestSingleDraw();
    }

    function renderRelatedPaperList(papersList) {
      const wrap = document.createElement('div');
      wrap.className = 'graph-ins-paper-list';
      papersList.slice(0, 8).forEach((p) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'graph-ins-paper-item';
        btn.dataset.selectNode = p.id;

        const dot = document.createElement('i');
        dot.className = 'graph-dot';
        dot.style.background = DOMAIN_COLOR[p.domain] || DOMAIN_COLOR.other;
        btn.append(dot);

        if (p.rawScore !== null) {
          const sc = document.createElement('span');
          sc.className = 'graph-ins-item-score';
          sc.textContent = `${p.rawScore}`;
          btn.append(sc);
        }

        const titleSpan = document.createElement('span');
        titleSpan.className = 'graph-ins-item-title';
        titleSpan.textContent = p.label;
        btn.append(titleSpan);

        wrap.append(btn);
      });
      return wrap;
    }

    function renderMethodFocusInspector(methodName) {
      if (!insEl) return;
      const matched = model.nodes
        .filter((n) => n.kind === 'paper' && n.methods.includes(methodName))
        .sort((a, b) => b.score - a.score);

      insEl.hidden = false;
      insBadges.textContent = '';
      insBadges.append(makeBadge('聚焦具体方法', 'is-method'));
      insScore.textContent = `${matched.length} 篇关联`;
      insTitle.textContent = methodName;
      insSummary.textContent =
        matched.length > 1
          ? '已在图谱中高亮携带该方法的全部论文，点击任意论文定位节点：'
          : '当前筛选下仅此论文包含该方法（点击下方定位或同步到全站筛选）：';
      insBody.textContent = '';
      insBody.append(renderRelatedPaperList(matched));

      insFoot.textContent = '';
      if (typeof options.onFilterMethod === 'function') {
        const filterBtn = document.createElement('button');
        filterBtn.type = 'button';
        filterBtn.className = 'graph-ins-action-btn';
        filterBtn.textContent =
          lastFilters.tag === methodName ? '取消该方法筛选' : '同步到顶部方法筛选';
        filterBtn.addEventListener('click', () => options.onFilterMethod(methodName));
        insFoot.append(filterBtn);
      }
    }

    function renderInspector(node) {
      if (!insEl) return;
      if (!node || node.kind === 'root') {
        insEl.hidden = true;
        return;
      }

      insEl.hidden = false;
      insBadges.textContent = '';
      insBody.textContent = '';
      insFoot.textContent = '';

      if (node.kind === 'paper') {
        const domBadge = makeBadge(`${node.domainLabel} · ${node.subShort}`, `is-${node.domain}`);
        insBadges.append(domBadge);
        if (node.venue) {
          insBadges.append(makeBadge(node.venue, node.isAwardVenue ? 'is-venue is-award' : 'is-venue'));
        }
        insScore.textContent = node.rawScore !== null ? `${node.rawScore} / 100` : (node.evidence ? `证据 ${node.evidence}` : '');
        insTitle.textContent = node.label;
        insSummary.textContent = node.summary || '点击下方按钮查看完整论文解读与证据核验。';

        if (node.methods.length > 0) {
          const tagsWrap = document.createElement('div');
          tagsWrap.className = 'graph-ins-tags';
          node.methods.forEach((m) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `graph-ins-tag${model.topMethods.includes(m) ? ' is-hub' : ''}`;
            btn.dataset.focusMethod = m;
            btn.title = '点击在图谱中聚焦该方法';
            btn.textContent = m;
            tagsWrap.append(btn);
          });
          insBody.append(tagsWrap);
        }

        const link = document.createElement('a');
        link.className = 'graph-ins-cta';
        link.href = node.href;
        link.textContent = '阅读完整解读 ↗';
        insFoot.append(link);
        return;
      }

      if (node.kind === 'method') {
        insBadges.append(makeBadge('具体方法神经中枢', 'is-method'));
        const linked = Array.from(model.adjBrain.get(node.id) || [])
          .map((id) => model.nodeMap.get(id))
          .filter((x) => x && x.kind === 'paper')
          .sort((a, b) => b.score - a.score);
        insScore.textContent = `${linked.length} 篇关联`;
        insTitle.textContent = node.label;
        const domSet = new Set(linked.map((p) => p.domainLabel));
        insSummary.textContent =
          domSet.size > 1
            ? `横跨 ${domSet.size} 个赛道（${Array.from(domSet).join(' / ')}），点击下方论文直接居中高亮：`
            : '点击下方关联论文直接跳转选中并居中高亮：';
        insBody.append(renderRelatedPaperList(linked));

        if (typeof options.onFilterMethod === 'function') {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'graph-ins-action-btn';
          btn.textContent =
            lastFilters.tag === node.label ? '清除该方法筛选' : `仅看「${node.label}」论文`;
          btn.addEventListener('click', () => options.onFilterMethod(node.label));
          insFoot.append(btn);
        }
        return;
      }

      if (node.kind === 'domain') {
        insBadges.append(makeBadge('一级主赛道', `is-${node.domain}`));
        insScore.textContent = `${node.count} 篇`;
        insTitle.textContent = node.label;
        const stats = [];
        if (node.venueCount > 0) stats.push(`顶会 ${node.venueCount} 篇`);
        if (node.avgScore !== null) stats.push(`均分 ${node.avgScore}`);
        insSummary.textContent =
          (stats.length ? `${stats.join(' · ')}。` : '') +
          '金环节点代表已录用顶级会议，节点大小由 100 分推荐评分驱动。';

        const linked = model.nodes
          .filter((x) => x.kind === 'paper' && x.domain === node.domain)
          .sort((a, b) => b.score - a.score);
        insBody.append(renderRelatedPaperList(linked));

        if (typeof options.onFilterDomain === 'function') {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'graph-ins-action-btn';
          btn.textContent =
            lastFilters.domain === node.domain ? '返回全部赛道' : `聚焦「${node.shortLabel}」赛道`;
          btn.addEventListener('click', () => options.onFilterDomain(node.domain));
          insFoot.append(btn);
        }
        return;
      }

      if (node.kind === 'sub') {
        insBadges.append(makeBadge(`${node.domainLabel} · 二级分层`, `is-${node.domain}`));
        insScore.textContent = `${node.count} 篇`;
        insTitle.textContent = node.label;
        const stats = [];
        if (node.venueCount > 0) stats.push(`顶会 ${node.venueCount} 篇`);
        if (node.avgScore !== null) stats.push(`均分 ${node.avgScore}`);
        insSummary.textContent = [node.desc, stats.join(' · ')].filter(Boolean).join(' · ');

        const linked = model.nodes
          .filter((x) => x.kind === 'paper' && x.domain === node.domain && x.sub === node.sub)
          .sort((a, b) => b.score - a.score);
        insBody.append(renderRelatedPaperList(linked));

        if (typeof options.onFilterSub === 'function') {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'graph-ins-action-btn';
          btn.textContent =
            lastFilters.domain === node.domain && lastFilters.sub === node.sub
              ? '取消该分层筛选'
              : `聚焦「${node.short}」分层`;
          btn.addEventListener('click', () => options.onFilterSub(node.domain, node.sub));
          insFoot.append(btn);
        }
      }
    }

    // Inspector delegated clicks (focus method tag or select related paper)
    if (insBody) {
      insBody.addEventListener('click', (e) => {
        const methodBtn = e.target.closest('[data-focus-method]');
        if (methodBtn) {
          focusMethodInGraph(methodBtn.dataset.focusMethod);
          return;
        }
        const paperBtn = e.target.closest('[data-select-node]');
        if (paperBtn) {
          selectNodeById(paperBtn.dataset.selectNode, true);
        }
      });
    }

    if (insClose) {
      insClose.addEventListener('click', () => {
        selected = null;
        focusedMethod = '';
        renderInspector(null);
        requestSingleDraw();
      });
    }

    // Layout switcher
    function setLayout(nextLayout) {
      if (nextLayout !== 'brain' && nextLayout !== 'mindmap') return;
      if (layout === nextLayout) return;
      layout = nextLayout;
      if (layoutGroup) {
        layoutGroup.querySelectorAll('[data-graph-layout]').forEach((btn) => {
          const isAct = btn.dataset.graphLayout === layout;
          btn.classList.toggle('is-active', isAct);
          btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
        });
      }
      if (selected && !isNodeVisible(selected)) {
        selected = null;
        renderInspector(null);
      }
      if (layout === 'mindmap') {
        mindmapSettled = false;
        if (reducedMotion) stepMindmapTransition(true);
      } else {
        wakePhysics(0.65);
      }
      fitToView(true);
      updateStatBar();
      requestSingleDraw();
    }

    if (layoutGroup) {
      layoutGroup.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-graph-layout]');
        if (!btn) return;
        setLayout(btn.dataset.graphLayout);
      });
    }

    // Zoom & Reset & Fullscreen controls
    function zoomAtCenter(factor) {
      camTarget = null;
      cam.k = clamp(cam.k * factor, MIN_ZOOM, MAX_ZOOM);
      requestSingleDraw();
    }

    if (zoomInBtn) zoomInBtn.addEventListener('click', () => zoomAtCenter(1.22));
    if (zoomOutBtn) zoomOutBtn.addEventListener('click', () => zoomAtCenter(0.82));
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        selected = null;
        focusedMethod = '';
        renderInspector(null);
        fitToView(true);
      });
    }

    function syncFullscreenButton() {
      const isFull = document.fullscreenElement === panel || isPseudoFullscreen;
      panel.classList.toggle('is-fullscreen', isFull);
      if (fullBtn) {
        fullBtn.setAttribute('aria-pressed', isFull ? 'true' : 'false');
        fullBtn.textContent = isFull ? '退出全屏' : '全屏';
      }
      setTimeout(() => {
        if (resize()) {
          fitToView(false);
          updateStatBar();
        }
      }, 40);
    }

    if (fullBtn) {
      fullBtn.addEventListener('click', () => {
        if (document.fullscreenElement === panel) {
          document.exitFullscreen().catch(() => {});
          return;
        }
        if (isPseudoFullscreen) {
          isPseudoFullscreen = false;
          syncFullscreenButton();
          return;
        }
        if (panel.requestFullscreen) {
          panel.requestFullscreen().catch(() => {
            isPseudoFullscreen = true;
            syncFullscreenButton();
          });
        } else {
          isPseudoFullscreen = true;
          syncFullscreenButton();
        }
      });
    }

    document.addEventListener('fullscreenchange', () => {
      if (active) syncFullscreenButton();
    });

    document.addEventListener('keydown', (e) => {
      if (!active || e.key !== 'Escape') return;
      if (isPseudoFullscreen) {
        isPseudoFullscreen = false;
        syncFullscreenButton();
      } else if (selected || focusedMethod) {
        selected = null;
        focusedMethod = '';
        renderInspector(null);
        requestSingleDraw();
      }
    });

    // Pointer Events: unified Desktop (hover, drag, pan) + Mobile (drag, tap, pinch-to-zoom)
    function canvasPoint(e) {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }

    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      const pt = canvasPoint(e);
      activePointers.set(e.pointerId, pt);
      if (canvas.setPointerCapture) {
        try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      }
      camTarget = null;

      if (activePointers.size === 2) {
        // Begin 2-finger pinch zoom & pan
        dragNode = null;
        panning = false;
        const pts = Array.from(activePointers.values());
        const midX = (pts[0].x + pts[1].x) / 2;
        const midY = (pts[0].y + pts[1].y) / 2;
        pinchStart = {
          dist: Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1,
          k: cam.k,
          worldMid: screenToWorld(midX, midY),
        };
        return;
      }

      pointerDownPos = pt;
      dragMoved = false;
      const hit = pickNode(pt.x, pt.y);
      if (hit) {
        dragNode = hit;
        canvas.style.cursor = 'grabbing';
      } else {
        panning = true;
        panStart = pt;
        canvas.style.cursor = 'grabbing';
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      const pt = canvasPoint(e);
      if (activePointers.has(e.pointerId)) {
        activePointers.set(e.pointerId, pt);
      }

      if (activePointers.size === 2 && pinchStart) {
        const pts = Array.from(activePointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
        const midX = (pts[0].x + pts[1].x) / 2;
        const midY = (pts[0].y + pts[1].y) / 2;
        cam.k = clamp(pinchStart.k * (dist / pinchStart.dist), MIN_ZOOM, MAX_ZOOM);
        cam.x = pinchStart.worldMid.x - (midX - W / 2) / cam.k;
        cam.y = pinchStart.worldMid.y - (midY - H / 2) / cam.k;
        requestSingleDraw();
        return;
      }

      if (dragNode) {
        if (pointerDownPos && Math.hypot(pt.x - pointerDownPos.x, pt.y - pointerDownPos.y) > 5) {
          dragMoved = true;
        }
        const w = screenToWorld(pt.x, pt.y);
        dragNode.x = w.x;
        dragNode.y = w.y;
        dragNode.vx = 0;
        dragNode.vy = 0;
        if (layout === 'brain') wakePhysics(0.55);
        requestSingleDraw();
        return;
      }

      if (panning) {
        if (pointerDownPos && Math.hypot(pt.x - pointerDownPos.x, pt.y - pointerDownPos.y) > 5) {
          dragMoved = true;
        }
        cam.x -= (pt.x - panStart.x) / cam.k;
        cam.y -= (pt.y - panStart.y) / cam.k;
        panStart = pt;
        requestSingleDraw();
        return;
      }

      if (e.pointerType === 'mouse') {
        const hit = pickNode(pt.x, pt.y);
        if (hit !== hovered) {
          hovered = hit;
          canvas.style.cursor = hovered ? 'pointer' : 'grab';
          requestSingleDraw();
        }
      }
    });

    function finishPointer(e) {
      const pt = canvasPoint(e);
      const wasSingle = activePointers.size === 1;
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) pinchStart = null;

      if (wasSingle && !dragMoved) {
        const hit = dragNode || pickNode(pt.x, pt.y);
        if (hit) {
          selected = hit;
          focusedMethod = '';
          renderInspector(hit);
          requestSingleDraw();
        } else if (selected || focusedMethod) {
          selected = null;
          focusedMethod = '';
          renderInspector(null);
          requestSingleDraw();
        }
      }

      dragNode = null;
      panning = false;
      pointerDownPos = null;
      canvas.style.cursor = hovered ? 'pointer' : 'grab';
    }

    canvas.addEventListener('pointerup', finishPointer);
    canvas.addEventListener('pointercancel', finishPointer);
    canvas.addEventListener('pointerleave', () => {
      if (hovered && !dragNode) {
        hovered = null;
        requestSingleDraw();
      }
    });

    // Mouse wheel smooth zoom around cursor
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        camTarget = null;
        const pt = canvasPoint(e);
        const before = screenToWorld(pt.x, pt.y);
        const factor = e.deltaY < 0 ? 1.11 : 0.90;
        cam.k = clamp(cam.k * factor, MIN_ZOOM, MAX_ZOOM);
        cam.x = before.x - (pt.x - W / 2) / cam.k;
        cam.y = before.y - (pt.y - H / 2) / cam.k;
        requestSingleDraw();
      },
      { passive: false },
    );

    // Resize & tab visibility handling
    let resizeTimer = null;
    function onResize() {
      if (!active) return;
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (resize()) {
          updateStatBar();
          requestSingleDraw();
        }
      }, 60);
    }
    window.addEventListener('resize', onResize);
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(onResize);
      ro.observe(stage);
    }

    document.addEventListener('visibilitychange', () => {
      if (!active) return;
      if (document.hidden) stopLoop();
      else ensureLoop();
    });

    function update(payload) {
      const prevPositions = new Map();
      for (const n of model.nodes) {
        prevPositions.set(n.id, { x: n.x, y: n.y });
      }
      const prevSelectedId = selected ? selected.id : null;
      lastFilters = (payload && payload.filters) || {};
      activeTagHighlight = String(lastFilters.tag || '').trim();
      focusedMethod = '';

      model = buildGraphModel(payload && payload.visiblePapers, payload && payload.taxonomy, {
        prevPositions,
        activeTag: activeTagHighlight,
      });
      rebuildPulses();

      // Warm up physics so first rendered frame is already cleanly structured
      simAlpha = 1.0;
      physicsSettled = false;
      mindmapSettled = false;
      if (layout === 'mindmap') {
        stepMindmapTransition(true);
      } else {
        const warmupSteps = reducedMotion ? 115 : 75;
        for (let i = 0; i < warmupSteps; i++) stepBrainPhysics(true);
      }

      if (prevSelectedId && model.nodeMap.has(prevSelectedId)) {
        selected = model.nodeMap.get(prevSelectedId);
        renderInspector(selected);
      } else {
        selected = null;
        renderInspector(null);
      }
      hovered = null;

      if (active) {
        resize();
        fitToView(false);
        updateStatBar();
        drawFrame(true);
        ensureLoop();
      }
    }

    function setActive(nextActive) {
      const flag = Boolean(nextActive);
      if (active === flag) return;
      active = flag;
      if (!active) {
        stopLoop();
        if (isPseudoFullscreen) {
          isPseudoFullscreen = false;
          panel.classList.remove('is-fullscreen');
        }
        return;
      }
      resize();
      fitToView(false);
      updateStatBar();
      drawFrame(true);
      ensureLoop();
    }

    const api = {
      update,
      setActive,
      setLayout,
      fitToView,
      selectNodeById,
      getState: () => ({
        active,
        layout,
        nodeCount: model.nodes.length,
        paperCount: model.nodes.filter((n) => n.kind === 'paper').length,
        methodCount: model.topMethods.length,
        edgeCount: model.edges.length,
        selectedId: selected ? selected.id : null,
        running: rafId !== null,
      }),
      getVisibleNodePoints: () =>
        model.nodes
          .filter(isNodeVisible)
          .map((n) => ({
            id: n.id,
            kind: n.kind,
            slug: n.slug || '',
            label: n.label,
            sx: (n.x - cam.x) * cam.k + W / 2,
            sy: (n.y - cam.y) * cam.k + H / 2,
          })),
    };
    window.PaperGraph.instance = api;
    return api;
  }

  window.PaperGraph = {
    create: createController,
    buildGraphModel,
    DOMAIN_COLOR,
  };
})();
