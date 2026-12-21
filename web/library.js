/* Progressive enhancement: every card is already present in the static HTML. */
(() => {
  const TRACK_TO_SUB = {
    L1: 'model',
    L2: 'harness',
    L3: 'harness',
    L4: 'data',
    L5: 'verifier',
    L6: 'verifier',
  };

  const DEFAULT_TAXONOMY = {
    domains: [
      { id: 'rsi', label: 'RSI 自进化' },
      { id: 'agent', label: 'Agent 系统' },
      { id: 'ai', label: '基础模型与 AI' },
      { id: 'embodied', label: '具身智能' },
    ],
    subs: {
      rsi: [
        { id: 'model', short: 'Model', label: 'Model · 模型与训练', desc: '改权重、自博弈 RL、技能内化与可执行训练闭环' },
        { id: 'harness', short: 'Harness', label: 'Harness · 框架与策略', desc: '改代码、工作流、搜索策略、记忆机制与推理优化' },
        { id: 'data', short: 'Data & Env', label: 'Data & Env · 数据与环境', desc: '自动出题、课程刷新与开放式可验证任务环境' },
        { id: 'verifier', short: 'Verifier', label: 'Verifier · 验证与边界', desc: '防过拟合/防作弊评估器、递归收敛与理论边界' },
      ],
      agent: [
        { id: 'harness', short: 'Harness', label: 'Harness · 框架与编排', desc: '多智能体协同、工具编排与执行架构' },
        { id: 'memory', short: 'Memory', label: 'Memory · 记忆与规划', desc: '长程记忆、上下文管理与反思规划' },
        { id: 'eval', short: 'Eval', label: 'Eval · 安全与评测', desc: '基准评测、可靠性与安全护栏' },
      ],
      ai: [
        { id: 'architecture', short: 'Architecture', label: 'Architecture · 架构与效率', desc: '模型架构创新、注意力机制与推理效率' },
        { id: 'reasoning', short: 'Reasoning', label: 'Reasoning · 推理与后训练', desc: '强化学习后训练、测试时扩展与推理能力' },
        { id: 'alignment', short: 'Alignment', label: 'Alignment · 对齐与理论', desc: '缩放定律、对齐机制与可解释性理论' },
      ],
      embodied: [
        { id: 'vla', short: 'VLA', label: 'VLA · 视觉语言动作', desc: '多模态具身基础模型与策略迁移' },
        { id: 'world-model', short: 'World Model', label: 'World Model · 世界模型与仿真', desc: '环境动力学建模、视频预测与仿真训练' },
        { id: 'control', short: 'Control', label: 'Control · 操控与策略', desc: '灵巧操作、全身控制与 Sim-to-Real' },
      ],
    },
    trackToSub: TRACK_TO_SUB,
  };

  const GROUP_PREVIEW_LIMIT = 4;
  const METHOD_PREVIEW_LIMIT = 12;

  function resolveSubFromTrack(track) {
    if (!track) return '';
    return TRACK_TO_SUB[String(track).trim().toUpperCase()] || '';
  }

  function venueGroupName(venue) {
    return String(venue || '').trim().replace(/\s+(?:Best Paper|Oral|Spotlight|Findings)$/i, '').trim();
  }

  function matchesVenueFilter(paper, venueFilter) {
    const target = String(venueFilter || '').trim();
    if (!target) return true;
    const pv = String(paper.venue || '').trim();
    const pg = String(paper.venueGroup || venueGroupName(pv)).trim();
    if (target === '__any__' || target.toLowerCase() === 'any') {
      return Boolean(pv || pg);
    }
    if (!pv && !pg) return false;
    const tLow = target.toLocaleLowerCase();
    const tGroupLow = venueGroupName(target).toLocaleLowerCase();
    return pv.toLocaleLowerCase() === tLow || pg.toLocaleLowerCase() === tGroupLow;
  }

  function parseScore(val) {
    if (val === null || val === undefined || val === '') return null;
    const n = Number(val);
    return Number.isFinite(n) ? n : null;
  }

  function normalizeOrder(val) {
    if (val === 'asc' || val === 'score_desc') return val;
    return 'desc';
  }

  function filterPapers(papers, queryOrOpts, tag, order, track) {
    let opts;
    if (queryOrOpts && typeof queryOrOpts === 'object') {
      opts = {
        query: String(queryOrOpts.query || ''),
        domain: String(queryOrOpts.domain || ''),
        sub: String(queryOrOpts.sub || ''),
        tag: String(queryOrOpts.tag || ''),
        evidence: String(queryOrOpts.evidence || ''),
        venue: String(queryOrOpts.venue || ''),
        track: String(queryOrOpts.track || ''),
        order: normalizeOrder(queryOrOpts.order),
      };
    } else {
      opts = {
        query: String(queryOrOpts || ''),
        domain: '',
        sub: '',
        tag: String(tag || ''),
        evidence: '',
        venue: '',
        track: String(track || ''),
        order: normalizeOrder(order),
      };
    }

    const terms = opts.query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    const evTarget = opts.evidence.trim().toUpperCase();

    return papers
      .filter((p) => {
        if (terms.length && !terms.every((t) => (p.search || '').includes(t))) return false;
        if (opts.domain && (p.domain || '') !== opts.domain) return false;
        const pSub = p.sub || resolveSubFromTrack(p.track || '');
        if (opts.sub && pSub !== opts.sub) return false;
        if (opts.track) {
          if (p.track) {
            if (p.track !== opts.track) return false;
          } else if (pSub !== resolveSubFromTrack(opts.track)) {
            return false;
          }
        }
        if (evTarget && String(p.evidence || '').toUpperCase() !== evTarget) return false;
        if (opts.venue && !matchesVenueFilter(p, opts.venue)) return false;
        if (opts.tag) {
          const methods = Array.isArray(p.methods) ? p.methods : [];
          const rawTags = Array.isArray(p.tags) ? p.tags : [];
          if (!methods.includes(opts.tag) && !rawTags.includes(opts.tag)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const aScore = parseScore(a.score);
        const bScore = parseScore(b.score);
        if (opts.order === 'score_desc') {
          if (aScore !== null && bScore === null) return -1;
          if (aScore === null && bScore !== null) return 1;
          if (aScore !== null && bScore !== null && aScore !== bScore) return bScore - aScore;
          return b.date.localeCompare(a.date) || b.slug.localeCompare(a.slug);
        }
        if (opts.order === 'asc') {
          return a.date.localeCompare(b.date) || a.slug.localeCompare(b.slug);
        }
        const dateCmp = b.date.localeCompare(a.date);
        if (dateCmp !== 0) return dateCmp;
        if (aScore !== null || bScore !== null) {
          const av = aScore === null ? -1 : aScore;
          const bv = bScore === null ? -1 : bScore;
          if (av !== bv) return bv - av;
        }
        return b.slug.localeCompare(a.slug);
      });
  }

  function lookupSubMeta(taxonomy, domain, sub) {
    const subs = (taxonomy && taxonomy.subs) || DEFAULT_TAXONOMY.subs;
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

  function groupPapers(papers, taxonomy) {
    const tax = taxonomy || DEFAULT_TAXONOMY;
    const buckets = new Map();
    for (const p of papers) {
      const dom = p.domain || 'other';
      const sub = p.sub || resolveSubFromTrack(p.track || '') || 'other';
      const key = `${dom}:${sub}`;
      if (!buckets.has(key)) buckets.set(key, { key, domain: dom, sub, items: [] });
      buckets.get(key).items.push(p);
    }

    const ordered = [];
    const seen = new Set();
    for (const d of tax.domains || []) {
      for (const s of (tax.subs && tax.subs[d.id]) || []) {
        const key = `${d.id}:${s.id}`;
        if (buckets.has(key)) {
          seen.add(key);
          ordered.push({
            key,
            domain: d.id,
            domainLabel: d.label,
            sub: s.id,
            short: s.short,
            label: s.label,
            desc: s.desc,
            items: buckets.get(key).items,
          });
        }
      }
    }

    for (const [key, bucket] of buckets.entries()) {
      if (seen.has(key)) continue;
      const meta = lookupSubMeta(tax, bucket.domain, bucket.sub === 'other' ? '' : bucket.sub);
      const domObj = (tax.domains || []).find((d) => d.id === bucket.domain);
      ordered.push({
        key,
        domain: bucket.domain,
        domainLabel: domObj ? domObj.label : '',
        sub: bucket.sub,
        short: meta.short,
        label: meta.label,
        desc: meta.desc,
        items: bucket.items,
      });
    }
    // Preserve first appearance in the sorted results, including fallback groups.
    const byKey = new Map(ordered.map(group => [group.key, group]));
    return Array.from(buckets.keys(), key => byKey.get(key));
  }

  if (typeof module !== 'undefined') {
    module.exports = { filterPapers, resolveSubFromTrack, groupPapers, venueGroupName, matchesVenueFilter, TRACK_TO_SUB };
  }
  if (typeof document === 'undefined') return;

  const list = document.querySelector('#paper-results');
  const groupsEl = document.querySelector('#paper-groups');
  const graphPanel = document.querySelector('#paper-graph-panel');
  const searchInput = document.querySelector('#paper-search');
  const domainTabs = document.querySelector('#paper-domain-tabs');
  const subTabs = document.querySelector('#paper-sub-tabs');
  const evTabs = document.querySelector('#paper-evidence-tabs');
  const venueSelect = document.querySelector('#paper-venue');
  const sortGroup = document.querySelector('#paper-sort');
  const viewGroup = document.querySelector('#paper-view');
  const methodRow = document.querySelector('#paper-methods-row');
  const methodList = document.querySelector('#paper-method-tags');
  const statusEl = document.querySelector('#paper-status');
  const clearBtn = document.querySelector('#paper-clear-filters');
  const emptyEl = document.querySelector('#paper-no-results');
  const resetBtn = document.querySelector('#paper-reset');

  if (!list || !searchInput) return;
  const form = searchInput.closest('form');
  if (form) form.addEventListener('submit', (e) => e.preventDefault());

  let taxonomy = DEFAULT_TAXONOMY;
  const taxScript = document.querySelector('#paper-taxonomy');
  if (taxScript && taxScript.textContent) {
    try {
      taxonomy = JSON.parse(taxScript.textContent);
    } catch (_) { /* keep default */ }
  }

  const papers = Array.from(list.children).map((el) => {
    const parseArr = (raw) => {
      try { const v = JSON.parse(raw || '[]'); return Array.isArray(v) ? v : []; } catch (_) { return []; }
    };
    const link = el.querySelector('h2 a, a');
    const summaryEl = el.querySelector('.paper-summary');
    const slug = el.dataset.slug || (link ? link.getAttribute('href') : '');
    return {
      el,
      title: link ? link.textContent.trim() : slug,
      summary: summaryEl ? summaryEl.textContent.trim() : '',
      href: link ? link.getAttribute('href') : (slug ? `articles/${slug}.html` : '#'),
      search: el.dataset.search || '',
      domain: el.dataset.domain || '',
      sub: el.dataset.sub || resolveSubFromTrack(el.dataset.track || ''),
      venue: el.dataset.venue || '',
      venueGroup: el.dataset.venueGroup || venueGroupName(el.dataset.venue || ''),
      evidence: (el.dataset.evidence || '').toUpperCase(),
      score: parseScore(el.dataset.score),
      tier: el.dataset.tier || '',
      track: el.dataset.track || '',
      methods: parseArr(el.dataset.methods),
      tags: parseArr(el.dataset.tags),
      date: el.dataset.date || '',
      slug,
    };
  });

  const allDomains = new Set(papers.map((p) => p.domain).filter(Boolean));
  const allSubs = new Set(papers.map((p) => p.sub).filter(Boolean));
  const allMethods = new Set(papers.flatMap((p) => p.methods));
  const allEvs = new Set(papers.map((p) => p.evidence).filter(Boolean));
  const allVenueGroups = new Set(papers.map((p) => p.venueGroup).filter(Boolean));

  const state = {
    domain: '',
    sub: '',
    tag: '',
    ev: '',
    venue: '',
    q: '',
    sort: 'desc',
    view: 'grouped',
    methodsExpanded: false,
    expandedGroups: new Set(),
    collapsedSmallGroups: new Set(),
  };

  // Restore initial state from URL query (including legacy ?track=L1..L6)
  const params = new URLSearchParams(location.search);
  state.q = params.get('q') || '';
  searchInput.value = state.q;
  const qDomain = (params.get('domain') || '').trim().toLowerCase();
  if (qDomain && allDomains.has(qDomain)) state.domain = qDomain;
  const qSub = (params.get('sub') || '').trim().toLowerCase();
  const qTrack = (params.get('track') || '').trim().toUpperCase();
  if (qSub && allSubs.has(qSub)) {
    state.sub = qSub;
  } else if (qTrack) {
    const mapped = resolveSubFromTrack(qTrack);
    if (mapped && allSubs.has(mapped)) {
      state.sub = mapped;
      if (!state.domain && allDomains.has('rsi')) state.domain = 'rsi';
    }
  }
  const qTag = params.get('tag') || '';
  if (qTag && allMethods.has(qTag)) state.tag = qTag;
  const qEv = (params.get('ev') || '').trim().toUpperCase();
  if (qEv && allEvs.has(qEv)) state.ev = qEv;
  const qVenue = (params.get('venue') || '').trim();
  if (qVenue) {
    if (qVenue === '__any__' || qVenue.toLowerCase() === 'any') {
      if (allVenueGroups.size > 0) state.venue = '__any__';
    } else {
      const qvg = venueGroupName(qVenue);
      const matchedVg = Array.from(allVenueGroups).find((g) => g.toLocaleLowerCase() === qvg.toLocaleLowerCase());
      if (matchedVg) state.venue = matchedVg;
    }
  }
  const qSort = params.get('sort');
  if (qSort === 'asc' || qSort === 'score_desc') state.sort = qSort;
  const qView = params.get('view');
  if (qView === 'flat' || qView === 'compact' || qView === 'list' || qView === 'graph') {
    state.view = qView === 'list' ? 'compact' : qView;
  }

  let graphController = null;
  function ensureGraph() {
    if (graphController) return graphController;
    if (typeof window !== 'undefined' && window.PaperGraph && typeof window.PaperGraph.create === 'function') {
      graphController = window.PaperGraph.create({
        onFilterDomain: (dom) => {
          state.domain = state.domain === dom ? '' : dom;
          state.sub = '';
          render();
        },
        onFilterSub: (dom, sub) => {
          if (state.domain === dom && state.sub === sub) {
            state.sub = '';
          } else {
            state.domain = dom;
            state.sub = sub;
          }
          render();
        },
        onFilterMethod: (method) => {
          state.tag = state.tag === method ? '' : method;
          render();
        },
      });
    }
    return graphController;
  }

  function makePillButton(text, count, attrs, active, extraClass) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `pill-tab${extraClass ? ' ' + extraClass : ''}${active ? ' is-active' : ''}`;
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    for (const [k, v] of Object.entries(attrs)) btn.dataset[k] = v;
    btn.append(document.createTextNode(text + ' '));
    const span = document.createElement('span');
    span.className = 'pill-count';
    span.textContent = String(count);
    btn.append(span);
    return btn;
  }

  function renderSubTabs() {
    if (!subTabs) return;
    const domainPool = state.domain ? papers.filter((p) => p.domain === state.domain) : papers;
    const subCounts = new Map();
    for (const p of domainPool) {
      if (p.sub) subCounts.set(p.sub, (subCounts.get(p.sub) || 0) + 1);
    }

    // Determine ordered sub-category definitions for active domain (or all populated domains)
    const targetDomains = state.domain
      ? [state.domain]
      : (taxonomy.domains || []).map((d) => d.id).filter((id) => allDomains.has(id));
    const defs = [];
    const seen = new Set();
    for (const did of targetDomains) {
      for (const s of (taxonomy.subs && taxonomy.subs[did]) || []) {
        if (!seen.has(s.id) && (subCounts.get(s.id) || 0) > 0) {
          seen.add(s.id);
          defs.push(s);
        }
      }
    }
    for (const sid of subCounts.keys()) {
      if (!seen.has(sid)) {
        seen.add(sid);
        defs.push({ id: sid, short: sid });
      }
    }

    if (state.sub && !subCounts.has(state.sub)) state.sub = '';

    subTabs.textContent = '';
    subTabs.append(makePillButton('全部', domainPool.length, { sub: '' }, state.sub === '', 'pill-sub'));
    for (const def of defs) {
      const cnt = subCounts.get(def.id) || 0;
      subTabs.append(makePillButton(def.short, cnt, { sub: def.id }, state.sub === def.id, 'pill-sub'));
    }
  }

  function renderMethodChips() {
    if (!methodList || !methodRow) return;
    // Scope methods to current domain + sub + evidence so counts stay meaningful
    const scope = filterPapers(papers, {
      domain: state.domain,
      sub: state.sub,
      evidence: state.ev,
      venue: state.venue,
      order: state.sort,
    });
    const counts = new Map();
    for (const p of scope) {
      for (const m of p.methods) counts.set(m, (counts.get(m) || 0) + 1);
    }
    if (state.tag && !counts.has(state.tag)) counts.set(state.tag, 0);

    const sorted = Array.from(counts.entries()).sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0]));
    if (sorted.length === 0) {
      methodRow.hidden = true;
      return;
    }
    methodRow.hidden = false;

    const activeIdx = state.tag ? sorted.findIndex(([m]) => m === state.tag) : -1;
    const expanded = state.methodsExpanded || activeIdx >= METHOD_PREVIEW_LIMIT;

    methodList.textContent = '';
    sorted.forEach(([m, cnt], idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isOverflow = idx >= METHOD_PREVIEW_LIMIT;
      const isActive = state.tag === m;
      btn.className = `method-filter-chip${isOverflow ? ' is-overflow' : ''}${isActive ? ' is-active' : ''}`;
      btn.dataset.method = m;
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      if (isOverflow && !expanded) btn.hidden = true;
      btn.append(document.createTextNode(m + ' '));
      const span = document.createElement('span');
      span.className = 'chip-count';
      span.textContent = String(cnt);
      btn.append(span);
      methodList.append(btn);
    });

    if (sorted.length > METHOD_PREVIEW_LIMIT) {
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.id = 'paper-methods-toggle';
      toggle.className = 'method-toggle-btn';
      toggle.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      toggle.textContent = expanded ? '收起方法 ▴' : `展开全部 ${sorted.length} 个方法 ▾`;
      methodList.append(toggle);
    }
  }

  function syncControlStates() {
    if (domainTabs) {
      domainTabs.querySelectorAll('[data-domain]').forEach((btn) => {
        const active = btn.dataset.domain === state.domain;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }
    if (evTabs) {
      evTabs.querySelectorAll('[data-ev]').forEach((btn) => {
        const active = btn.dataset.ev === state.ev;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }
    if (venueSelect) {
      venueSelect.value = state.venue;
    }
    if (sortGroup) {
      if (sortGroup.tagName === 'SELECT') {
        sortGroup.value = state.sort;
      } else {
        sortGroup.querySelectorAll('[data-sort]').forEach((btn) => {
          const active = btn.dataset.sort === state.sort;
          btn.classList.toggle('is-active', active);
          btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
      }
    }
    if (viewGroup) {
      viewGroup.querySelectorAll('[data-view]').forEach((btn) => {
        const active = btn.dataset.view === state.view;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }
    // Highlight active method chip & venue badge on every card
    for (const p of papers) {
      p.el.querySelectorAll('.method-chip[data-method]').forEach((chip) => {
        const active = state.tag && chip.dataset.method === state.tag;
        chip.classList.toggle('is-active', Boolean(active));
        chip.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      p.el.querySelectorAll('.badge-venue[data-venue-filter]').forEach((badge) => {
        const active = state.venue && state.venue !== '__any__' && badge.dataset.venueFilter === state.venue;
        badge.classList.toggle('is-active', Boolean(active));
        badge.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }
  }

  function syncUrl() {
    const next = new URLSearchParams();
    if (state.domain) next.set('domain', state.domain);
    if (state.sub) next.set('sub', state.sub);
    if (state.tag) next.set('tag', state.tag);
    if (state.ev) next.set('ev', state.ev);
    if (state.venue) next.set('venue', state.venue);
    if (state.q.trim()) next.set('q', state.q.trim());
    if (state.sort === 'asc' || state.sort === 'score_desc') next.set('sort', state.sort);
    if (state.view !== 'grouped') next.set('view', state.view);
    try {
      history.replaceState(null, '', location.pathname + (next.size ? '?' + next.toString() : ''));
    } catch (_) { /* file previews stay usable */ }
  }

  function renderGrouped(visible) {
    if (!groupsEl) return;
    list.hidden = true;
    list.classList.remove('is-compact');
    groupsEl.hidden = false;
    groupsEl.textContent = '';

    const groups = groupPapers(visible, taxonomy);
    const multiDomain = new Set(groups.map((g) => g.domain)).size > 1;

    for (const g of groups) {
      const section = document.createElement('section');
      section.className = 'paper-group';
      section.dataset.groupKey = g.key;

      const head = document.createElement('div');
      head.className = 'paper-group-head';

      const titleWrap = document.createElement('div');
      titleWrap.className = 'paper-group-title';

      const headingRow = document.createElement('div');
      headingRow.className = 'paper-group-heading';

      if (multiDomain && g.domainLabel) {
        const domBadge = document.createElement('span');
        domBadge.className = 'paper-badge badge-domain';
        domBadge.textContent = g.domainLabel;
        headingRow.append(domBadge);
      }

      const subBadge = document.createElement('span');
      subBadge.className = 'paper-badge badge-sub';
      subBadge.textContent = g.short;
      headingRow.append(subBadge);

      const h2 = document.createElement('h2');
      h2.textContent = g.label;
      headingRow.append(h2);

      const countEl = document.createElement('span');
      countEl.className = 'paper-group-count';
      countEl.textContent = `${g.items.length} 篇`;
      headingRow.append(countEl);

      titleWrap.append(headingRow);

      if (g.desc) {
        const descP = document.createElement('p');
        descP.className = 'paper-group-desc';
        descP.textContent = g.desc;
        titleWrap.append(descP);
      }

      const hasOverflow = g.items.length > GROUP_PREVIEW_LIMIT;
      const isExpanded = state.expandedGroups.has(g.key);
      const isSmallCollapsed = !hasOverflow && state.collapsedSmallGroups.has(g.key);

      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'paper-group-toggle';
      toggleBtn.dataset.groupToggle = g.key;
      if (hasOverflow) {
        toggleBtn.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');
        toggleBtn.textContent = isExpanded ? '收起至 4 篇 ▴' : `展开全部 ${g.items.length} 篇 ▾`;
      } else {
        toggleBtn.setAttribute('aria-expanded', isSmallCollapsed ? 'false' : 'true');
        toggleBtn.textContent = isSmallCollapsed ? '展开 ▾' : '收起 ▴';
      }

      head.append(titleWrap, toggleBtn);
      section.append(head);

      const ul = document.createElement('ul');
      ul.className = 'paper-grid';
      if (isSmallCollapsed) ul.hidden = true;

      g.items.forEach((p, idx) => {
        p.el.hidden = hasOverflow && !isExpanded && idx >= GROUP_PREVIEW_LIMIT;
        ul.append(p.el);
      });
      section.append(ul);

      if (hasOverflow) {
        const remain = g.items.length - GROUP_PREVIEW_LIMIT;
        const moreBtn = document.createElement('button');
        moreBtn.type = 'button';
        moreBtn.className = 'paper-group-more';
        moreBtn.dataset.groupMore = g.key;
        moreBtn.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');
        moreBtn.textContent = isExpanded
          ? `收起其余 ${remain} 篇 ${g.short} 论文 ▴`
          : `展开其余 ${remain} 篇 ${g.short} 论文 ▾`;
        section.append(moreBtn);
      }

      groupsEl.append(section);
    }
  }

  function renderFlat(visible) {
    if (groupsEl) {
      groupsEl.hidden = true;
      groupsEl.textContent = '';
    }
    list.hidden = visible.length === 0;
    list.classList.toggle('is-compact', state.view === 'compact');
    const selected = new Set(visible);
    for (const p of papers) {
      if (!selected.has(p)) {
        p.el.hidden = true;
        list.append(p.el);
      }
    }
    for (const p of visible) {
      p.el.hidden = false;
      list.append(p.el);
    }
  }

  function render() {
    renderSubTabs();
    renderMethodChips();
    syncControlStates();

    const visible = filterPapers(papers, {
      query: state.q,
      domain: state.domain,
      sub: state.sub,
      tag: state.tag,
      evidence: state.ev,
      venue: state.venue,
      order: state.sort,
    });

    const hasActiveFilter = Boolean(
      state.domain || state.sub || state.tag || state.ev || state.venue || state.q.trim() || state.sort !== 'desc'
    );
    const isGraphView = state.view === 'graph' && Boolean(graphPanel);
    const shouldGroup = state.view === 'grouped' && !state.sub && !state.q.trim() && !state.tag;

    if (isGraphView) {
      if (groupsEl) {
        groupsEl.hidden = true;
        groupsEl.textContent = '';
      }
      list.hidden = true;
      graphPanel.hidden = visible.length === 0;
      const ctrl = ensureGraph();
      if (ctrl) {
        if (visible.length > 0) {
          ctrl.update({
            papers,
            visiblePapers: visible,
            taxonomy,
            filters: {
              domain: state.domain,
              sub: state.sub,
              tag: state.tag,
              ev: state.ev,
              venue: state.venue,
              q: state.q,
            },
          });
          ctrl.setActive(true);
        } else {
          ctrl.setActive(false);
        }
      }
    } else {
      if (graphPanel) graphPanel.hidden = true;
      if (graphController) graphController.setActive(false);
      if (visible.length === 0) {
        if (groupsEl) {
          groupsEl.hidden = true;
          groupsEl.textContent = '';
        }
        list.hidden = true;
      } else if (shouldGroup) {
        renderGrouped(visible);
      } else {
        renderFlat(visible);
      }
    }

    if (statusEl) {
      const parts = [];
      if (state.domain) {
        const d = (taxonomy.domains || []).find((x) => x.id === state.domain);
        if (d) parts.push(d.label);
      }
      if (state.sub) {
        const meta = lookupSubMeta(taxonomy, state.domain || 'rsi', state.sub);
        parts.push(meta.short);
      }
      if (state.ev) parts.push(`证据 ${state.ev} 级`);
      if (state.venue) parts.push(state.venue === '__any__' ? '仅看顶会' : `顶会：${state.venue}`);
      if (state.tag) parts.push(`方法：${state.tag}`);
      if (state.q.trim()) parts.push(`"${state.q.trim()}"`);
      if (state.sort === 'score_desc') parts.push('推荐分高→低');
      else if (state.sort === 'asc') parts.push('最早在前');
      const prefix = visible.length === papers.length && !parts.length
        ? `${papers.length} 篇论文解读`
        : `显示 ${visible.length} / ${papers.length} 篇论文解读`;
      statusEl.textContent = parts.length ? `${prefix} · ${parts.join(' / ')}` : prefix;
    }

    if (clearBtn) clearBtn.hidden = !hasActiveFilter;
    if (emptyEl) emptyEl.hidden = visible.length > 0 || papers.length === 0;
    syncUrl();
  }

  function resetAll() {
    state.domain = '';
    state.sub = '';
    state.tag = '';
    state.ev = '';
    state.venue = '';
    state.q = '';
    state.sort = 'desc';
    state.expandedGroups.clear();
    state.collapsedSmallGroups.clear();
    searchInput.value = '';
    render();
  }

  if (domainTabs) {
    domainTabs.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-domain]');
      if (!btn) return;
      state.domain = btn.dataset.domain || '';
      state.sub = '';
      render();
    });
  }

  if (subTabs) {
    subTabs.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-sub]');
      if (!btn) return;
      state.sub = btn.dataset.sub || '';
      render();
    });
  }

  if (evTabs) {
    evTabs.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-ev]');
      if (!btn) return;
      state.ev = btn.dataset.ev || '';
      render();
    });
  }

  if (venueSelect) {
    venueSelect.addEventListener('change', () => {
      state.venue = venueSelect.value || '';
      render();
    });
  }

  if (sortGroup) {
    if (sortGroup.tagName === 'SELECT') {
      sortGroup.addEventListener('change', () => {
        state.sort = normalizeOrder(sortGroup.value);
        render();
      });
    } else {
      sortGroup.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-sort]');
        if (!btn) return;
        state.sort = normalizeOrder(btn.dataset.sort);
        render();
      });
    }
  }

  if (viewGroup) {
    viewGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-view]');
      if (!btn) return;
      const v = btn.dataset.view;
      if (v === 'grouped' || v === 'flat' || v === 'compact' || v === 'graph') {
        state.view = v;
        render();
      }
    });
  }

  if (methodList) {
    methodList.addEventListener('click', (e) => {
      const toggle = e.target.closest('#paper-methods-toggle');
      if (toggle) {
        state.methodsExpanded = !state.methodsExpanded;
        renderMethodChips();
        return;
      }
      const chip = e.target.closest('[data-method]');
      if (!chip) return;
      const m = chip.dataset.method || '';
      state.tag = state.tag === m ? '' : m;
      render();
    });
  }

  function handleCardAndGroupClick(e) {
    const moreBtn = e.target.closest('[data-group-more]');
    if (moreBtn) {
      const key = moreBtn.dataset.groupMore;
      if (state.expandedGroups.has(key)) state.expandedGroups.delete(key);
      else state.expandedGroups.add(key);
      render();
      return;
    }
    const toggleBtn = e.target.closest('[data-group-toggle]');
    if (toggleBtn) {
      const key = toggleBtn.dataset.groupToggle;
      const section = toggleBtn.closest('.paper-group');
      const count = section ? section.querySelectorAll('.paper-card').length : 0;
      if (count > GROUP_PREVIEW_LIMIT) {
        if (state.expandedGroups.has(key)) state.expandedGroups.delete(key);
        else state.expandedGroups.add(key);
      } else {
        if (state.collapsedSmallGroups.has(key)) state.collapsedSmallGroups.delete(key);
        else state.collapsedSmallGroups.add(key);
      }
      render();
      return;
    }
    const venueBadge = e.target.closest('.badge-venue[data-venue-filter]');
    if (venueBadge) {
      const vg = venueBadge.dataset.venueFilter || '';
      if (vg) {
        state.venue = state.venue === vg ? '' : vg;
        render();
      }
      return;
    }
    const methodChip = e.target.closest('.method-chip[data-method]');
    if (methodChip) {
      const m = methodChip.dataset.method || '';
      state.tag = state.tag === m ? '' : m;
      render();
    }
  }

  list.addEventListener('click', handleCardAndGroupClick);
  if (groupsEl) groupsEl.addEventListener('click', handleCardAndGroupClick);

  searchInput.addEventListener('input', () => {
    state.q = searchInput.value;
    render();
  });

  if (clearBtn) clearBtn.addEventListener('click', resetAll);
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      resetAll();
      searchInput.focus();
    });
  }

  render();
})();
