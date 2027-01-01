"""Editorial home and independent paper/research collections."""
import html
import json
import re
from urllib.parse import quote

try:
    from scripts.content import CATEGORIES, article_cards, is_paper, score_level, score_tier_label
except ModuleNotFoundError:
    from content import CATEGORIES, article_cards, is_paper, score_level, score_tier_label


DOMAINS = (
    ('rsi', 'RSI 自进化'),
    ('agent', 'Agent 系统'),
    ('ai', '基础模型与 AI'),
    ('embodied', '具身智能'),
)
DOMAIN_LABELS = dict(DOMAINS)

SUB_TAXONOMY = {
    'rsi': (
        ('model', 'Model', 'Model · 模型与训练', '改权重、自博弈 RL、技能内化与可执行训练闭环'),
        ('harness', 'Harness', 'Harness · 框架与策略', '改代码、工作流、搜索策略、记忆机制与推理优化'),
        ('data', 'Data & Env', 'Data & Env · 数据与环境', '自动出题、课程刷新与开放式可验证任务环境'),
        ('verifier', 'Verifier', 'Verifier · 验证与边界', '防过拟合/防作弊评估器、递归收敛与理论边界'),
    ),
    'agent': (
        ('harness', 'Harness', 'Harness · 框架与编排', '多智能体协同、工具编排与执行架构'),
        ('memory', 'Memory', 'Memory · 记忆与规划', '长程记忆、上下文管理与反思规划'),
        ('eval', 'Eval', 'Eval · 安全与评测', '基准评测、可靠性与安全护栏'),
    ),
    'ai': (
        ('architecture', 'Architecture', 'Architecture · 架构与效率', '模型架构创新、注意力机制与推理效率'),
        ('reasoning', 'Reasoning', 'Reasoning · 推理与后训练', '强化学习后训练、测试时扩展与推理能力'),
        ('alignment', 'Alignment', 'Alignment · 对齐与理论', '缩放定律、对齐机制与可解释性理论'),
    ),
    'embodied': (
        ('vla', 'VLA', 'VLA · 视觉语言动作', '多模态具身基础模型与策略迁移'),
        ('world-model', 'World Model', 'World Model · 世界模型与仿真', '环境动力学建模、视频预测与仿真训练'),
        ('control', 'Control', 'Control · 操控与策略', '灵巧操作、全身控制与 Sim-to-Real'),
    ),
}

TRACK_LABELS = {
    'L1': 'L1 权重/训练层',
    'L2': 'L2 Harness/代码层',
    'L3': 'L3 上下文/记忆层',
    'L4': 'L4 任务/环境层',
    'L5': 'L5 评估器/验证层',
    'L6': 'L6 理论与边界',
}

TRACK_TO_SUB = {
    'L1': 'model',
    'L2': 'harness',
    'L3': 'harness',
    'L4': 'data',
    'L5': 'verifier',
    'L6': 'verifier',
}

STRUCTURED_PREFIXES = ('domain:', 'sub:', 'evidence:', 'track:', 'venue:')
METHOD_PREVIEW_LIMIT = 12
VENUE_TIER_SUFFIX_RE = re.compile(r'\s+(?:Best Paper|Oral|Spotlight|Findings)$', re.I)


def paper_venue(tags):
    for tag in tags:
        if isinstance(tag, str) and tag.startswith('venue:'):
            val = tag.split(':', 1)[1].strip()
            if val:
                return val
    return ''


def venue_group_name(venue):
    v = str(venue or '').strip()
    if not v:
        return ''
    return VENUE_TIER_SUFFIX_RE.sub('', v).strip()


def paper_track(tags):
    for tag in tags:
        if tag.startswith('track:'):
            return tag.split(':', 1)[1].strip()
    return ''


def paper_domain(article):
    for tag in article.get('tags', []):
        if tag.startswith('domain:'):
            dom = tag.split(':', 1)[1].strip().lower()
            if dom in DOMAIN_LABELS:
                return dom
    if article.get('category') == 'rsi':
        return 'rsi'
    return ''


def paper_sub(article):
    tags = article.get('tags', [])
    for tag in tags:
        if tag.startswith('sub:'):
            sub = tag.split(':', 1)[1].strip().lower()
            if sub:
                return sub
    track = paper_track(tags)
    if track in TRACK_TO_SUB:
        return TRACK_TO_SUB[track]
    return ''


def paper_evidence(tags):
    for tag in tags:
        if tag.startswith('evidence:'):
            ev = tag.split(':', 1)[1].strip().upper()
            if ev in ('A', 'B', 'C'):
                return ev
    return ''


def paper_methods(tags):
    methods = []
    seen = set()
    for tag in tags:
        t = str(tag).strip()
        if not t or t.startswith(STRUCTURED_PREFIXES):
            continue
        if t not in seen:
            seen.add(t)
            methods.append(t)
    return methods


def paper_score(article):
    rec = article.get('recommendation')
    if isinstance(rec, dict):
        total = rec.get('total')
        if isinstance(total, int) and not isinstance(total, bool) and 0 <= total <= 100:
            return total, score_tier_label(total, rec.get('tier', ''))
    return None, ''


def sub_info(domain, sub):
    for sid, short, label, desc in SUB_TAXONOMY.get(domain, ()):
        if sid == sub:
            return short, label, desc
    for entries in SUB_TAXONOMY.values():
        for sid, short, label, desc in entries:
            if sid == sub:
                return short, label, desc
    if sub:
        return sub, sub, ''
    return '其他', '其他论文', '尚未归入细分层的论文解读'


def taxonomy_payload():
    return {
        'domains': [{'id': did, 'label': label} for did, label in DOMAINS],
        'subs': {
            dom: [
                {'id': sid, 'short': short, 'label': label, 'desc': desc}
                for sid, short, label, desc in entries
            ]
            for dom, entries in SUB_TAXONOMY.items()
        },
        'trackToSub': TRACK_TO_SUB,
    }


def paper_cards(articles, interactive=False):
    cards = []
    for a in articles:
        p = a.get('paper', {})
        tags = a.get('tags', [])
        domain = paper_domain(a)
        sub = paper_sub(a)
        evidence = paper_evidence(tags)
        track = paper_track(tags)
        venue = paper_venue(tags)
        venue_group = venue_group_name(venue)
        methods = paper_methods(tags)
        score, tier = paper_score(a)
        domain_label = DOMAIN_LABELS.get(domain, '')
        sub_short, sub_label, _ = sub_info(domain, sub) if sub else ('', '', '')

        search = ' '.join([
            a['title'],
            a.get('summary', ''),
            CATEGORIES[a['category']],
            domain_label,
            sub_label,
            venue,
            venue_group,
            p.get('title', ''),
            p.get('arxiv_id', ''),
            *p.get('authors', []),
            *methods,
            *tags,
        ])

        badge_parts = []
        if domain_label:
            badge_parts.append(f'<span class="paper-badge badge-domain">{html.escape(domain_label)}</span>')
        if sub_short:
            badge_parts.append(f'<span class="paper-badge badge-sub">{html.escape(sub_short)}</span>')
        if venue:
            award_cls = ' is-award' if re.search(r'\b(?:Best Paper|Oral|Spotlight)\b', venue, re.I) else ''
            if interactive:
                badge_parts.append(
                    f'<button type="button" class="paper-badge badge-venue{award_cls}"'
                    f' data-venue-filter="{html.escape(venue_group, quote=True)}"'
                    f' title="按顶会筛选：{html.escape(venue_group, quote=True)}"'
                    f' aria-pressed="false">{html.escape(venue)}</button>'
                )
            else:
                badge_parts.append(f'<span class="paper-badge badge-venue{award_cls}">{html.escape(venue)}</span>')
        if evidence:
            badge_parts.append(
                f'<span class="paper-badge badge-ev badge-ev-{evidence.lower()}">证据 {html.escape(evidence)}</span>'
            )
        if score is not None:
            lvl = score_level(score)
            badge_parts.append(
                f'<span class="paper-badge badge-score {lvl}" title="{html.escape(tier, quote=True)}">{score} 分</span>'
            )
        badges_html = f'<div class="paper-badges">{"".join(badge_parts)}</div>' if badge_parts else ''

        if interactive:
            method_chips = ''.join(
                f'<button type="button" class="tag method-chip" data-method="{html.escape(m, quote=True)}">{html.escape(m)}</button>'
                for m in methods
            )
        else:
            method_chips = ''.join(
                f'<a class="tag method-chip" href="papers.html?tag={quote(m)}">{html.escape(m)}</a>'
                for m in methods
            )

        source = ('arXiv:' + p['arxiv_id']) if p.get('arxiv_id') else '论文解读'
        score_attr = '' if score is None else str(score)
        cards.append(
            f'<li class="paper-card"'
            f' data-search="{html.escape(search.casefold(), quote=True)}"'
            f' data-domain="{html.escape(domain, quote=True)}"'
            f' data-sub="{html.escape(sub, quote=True)}"'
            f' data-venue="{html.escape(venue, quote=True)}"'
            f' data-venue-group="{html.escape(venue_group, quote=True)}"'
            f' data-evidence="{html.escape(evidence, quote=True)}"'
            f' data-score="{score_attr}"'
            f' data-tier="{html.escape(tier, quote=True)}"'
            f' data-methods="{html.escape(json.dumps(methods, ensure_ascii=False), quote=True)}"'
            f' data-tags="{html.escape(json.dumps(tags, ensure_ascii=False), quote=True)}"'
            f' data-track="{html.escape(track, quote=True)}"'
            f' data-date="{a["date"]}"'
            f' data-slug="{html.escape(a["slug"], quote=True)}">'
            f'<div class="paper-card-top">{badges_html}'
            f'<div class="paper-card-meta"><time datetime="{a["date"]}">{a["date"]}</time>'
            f'<span class="paper-source">{html.escape(source)}</span></div></div>'
            f'<h2><a href="articles/{a["slug"]}.html">{html.escape(a["title"])}</a></h2>'
            f'<p class="paper-summary">{html.escape(a.get("summary", ""))}</p>'
            f'<div class="paper-card-foot">'
            f'<div class="tags method-tags">{method_chips}</div>'
            f'<a class="text-link" href="articles/{a["slug"]}.html">阅读全文 <span aria-hidden="true">↗</span></a>'
            f'</div></li>'
        )
    return ''.join(cards)


def section_count(markdown):
    """Number of `##` columns in an archived daily report."""
    return sum(1 for line in markdown.splitlines() if re.match(r'^##\s+\S', line))


def brief_points(markdown, limit=4):
    """First `###` headlines, used only as a reading preview of the archive."""
    points = []
    for line in markdown.splitlines():
        match = re.match(r'^###\s+(.+)$', line.strip())
        if not match:
            continue
        text = re.sub(r'^\d+\s*[.、．:：]\s*', '', match.group(1)).strip().replace('**', '').strip()
        if not text:
            continue
        if len(text) > 46:
            text = text[:45].rstrip() + '…'
        points.append(html.escape(text))
        if len(points) >= limit:
            break
    return points


def render_library_controls(papers):
    domain_counts = {}
    sub_counts = {}
    ev_counts = {}
    method_counts = {}
    venue_group_counts = {}
    venue_total = 0

    for a in papers:
        tags = a.get('tags', [])
        dom = paper_domain(a)
        sub = paper_sub(a)
        ev = paper_evidence(tags)
        vg = venue_group_name(paper_venue(tags))
        if dom:
            domain_counts[dom] = domain_counts.get(dom, 0) + 1
        if sub:
            sub_counts[(dom, sub)] = sub_counts.get((dom, sub), 0) + 1
        if ev:
            ev_counts[ev] = ev_counts.get(ev, 0) + 1
        if vg:
            venue_total += 1
            venue_group_counts[vg] = venue_group_counts.get(vg, 0) + 1
        for m in paper_methods(tags):
            method_counts[m] = method_counts.get(m, 0) + 1

    # Row 1: Domain pills (only show populated domains so current corpus stays focused)
    domain_btns = [
        f'<button type="button" class="pill-tab is-active" data-domain="" aria-pressed="true">'
        f'全部 <span class="pill-count">{len(papers)}</span></button>'
    ]
    for did, label in DOMAINS:
        cnt = domain_counts.get(did, 0)
        if cnt > 0:
            domain_btns.append(
                f'<button type="button" class="pill-tab" data-domain="{html.escape(did, quote=True)}" aria-pressed="false">'
                f'{html.escape(label)} <span class="pill-count">{cnt}</span></button>'
            )

    # Row 2: Concise sub-category pills (initial render for active domains / rsi default)
    active_domains = [did for did, _ in DOMAINS if domain_counts.get(did, 0) > 0]
    sub_btns = [
        f'<button type="button" class="pill-tab pill-sub is-active" data-sub="" aria-pressed="true">'
        f'全部 <span class="pill-count">{len(papers)}</span></button>'
    ]
    seen_subs = set()
    for did in (active_domains or ['rsi']):
        for sid, short, _, _ in SUB_TAXONOMY.get(did, ()):
            cnt = sub_counts.get((did, sid), 0)
            if cnt > 0 and sid not in seen_subs:
                seen_subs.add(sid)
                sub_btns.append(
                    f'<button type="button" class="pill-tab pill-sub" data-sub="{html.escape(sid, quote=True)}" aria-pressed="false">'
                    f'{html.escape(short)} <span class="pill-count">{cnt}</span></button>'
                )

    # Row 3: Search + Evidence + Venue + Sort + View
    ev_btns = [
        '<button type="button" class="seg-btn is-active" data-ev="" aria-pressed="true">全部</button>',
        '<button type="button" class="seg-btn" data-ev="A" aria-pressed="false">A 级</button>',
        '<button type="button" class="seg-btn" data-ev="B" aria-pressed="false">B 级</button>',
    ]
    if ev_counts.get('C', 0) > 0:
        ev_btns.append('<button type="button" class="seg-btn" data-ev="C" aria-pressed="false">C 级</button>')

    venue_opts = ['<option value="" selected>全部来源</option>']
    if venue_total > 0:
        venue_opts.append(f'<option value="__any__">仅看顶会 ({venue_total})</option>')
        for vg, cnt in sorted(venue_group_counts.items(), key=lambda kv: (-kv[1], kv[0].casefold())):
            venue_opts.append(f'<option value="{html.escape(vg, quote=True)}">{html.escape(vg)} ({cnt})</option>')
    venue_select_html = (
        f'<select id="paper-venue" class="sort-select venue-select" aria-label="顶会筛选">'
        f'{"".join(venue_opts)}</select>'
    )

    # Row 4: Method tag chips sorted by frequency
    sorted_methods = sorted(method_counts.items(), key=lambda kv: (-kv[1], kv[0].casefold()))
    method_btns = []
    for idx, (m, cnt) in enumerate(sorted_methods):
        overflow = idx >= METHOD_PREVIEW_LIMIT
        extra_cls = ' is-overflow' if overflow else ''
        hidden_attr = ' hidden' if overflow else ''
        method_btns.append(
            f'<button type="button" class="method-filter-chip{extra_cls}" data-method="{html.escape(m, quote=True)}"'
            f' aria-pressed="false"{hidden_attr}>{html.escape(m)} <span class="chip-count">{cnt}</span></button>'
        )
    toggle_html = ''
    if len(sorted_methods) > METHOD_PREVIEW_LIMIT:
        toggle_html = (
            f'<button type="button" id="paper-methods-toggle" class="method-toggle-btn" aria-expanded="false">'
            f'展开全部 {len(sorted_methods)} 个方法 ▾</button>'
        )
    methods_row = (
        f'<div class="filter-row filter-row-methods" id="paper-methods-row">'
        f'<span class="filter-label">具体方法</span>'
        f'<div id="paper-method-tags" class="method-chip-list" role="group" aria-label="按具体方法筛选">'
        f'{"".join(method_btns)}{toggle_html}</div></div>'
    ) if sorted_methods else '<div class="filter-row filter-row-methods" id="paper-methods-row" hidden><div id="paper-method-tags" class="method-chip-list"></div></div>'

    return (
        '<section class="library-panel" aria-label="论文筛选">'
        '<form class="library-controls" role="search">'
        f'<div class="filter-row filter-row-domain">'
        f'<span class="filter-label">主赛道</span>'
        f'<div id="paper-domain-tabs" class="pill-strip" role="group" aria-label="主赛道筛选">{"".join(domain_btns)}</div>'
        f'</div>'
        f'<div class="filter-row filter-row-sub">'
        f'<span class="filter-label">分层</span>'
        f'<div id="paper-sub-tabs" class="pill-strip pill-strip-scroll" role="group" aria-label="二级分类筛选">{"".join(sub_btns)}</div>'
        f'</div>'
        '<div class="library-toolbar">'
        '<label class="search-field" for="paper-search"><span class="sr-only">搜索论文</span>'
        '<input id="paper-search" type="search" placeholder="搜索标题、摘要、作者、arXiv 或方法…" autocomplete="off"></label>'
        '<div class="toolbar-controls">'
        f'<div id="paper-evidence-tabs" class="segmented" role="group" aria-label="证据等级">{"".join(ev_btns)}</div>'
        f'{venue_select_html}'
        '<select id="paper-sort" class="sort-select" aria-label="排序方式">'
        '<option value="desc" selected>最新在前</option>'
        '<option value="score_desc">推荐分高→低</option>'
        '<option value="asc">最早在前</option>'
        '</select>'
        '<div id="paper-view" class="segmented" role="group" aria-label="视图模式">'
        '<button type="button" class="seg-btn is-active" data-view="grouped" aria-pressed="true">分组</button>'
        '<button type="button" class="seg-btn" data-view="flat" aria-pressed="false">平铺</button>'
        '<button type="button" class="seg-btn" data-view="compact" aria-pressed="false">清单</button>'
        '<button type="button" class="seg-btn" data-view="graph" aria-pressed="false">图谱</button>'
        '</div>'
        '</div>'
        '</div>'
        f'{methods_row}'
        '</form>'
        '</section>'
    )


def render_study_sections(studies, empty_html):
    """Hero tail + one section per category in CATEGORIES order; empty categories are skipped."""
    groups = []
    for key, label in CATEGORIES.items():
        items = sorted(
            (a for a in studies if a.get('category') == key),
            key=lambda a: (a['date'], a.get('generated_at', ''), a['slug']),
            reverse=True,
        )
        if items:
            groups.append((key, label, items))
    if not groups:
        return '</section><section>' + empty_html + '</section>'
    nav = ''
    if len(groups) > 1:
        nav = '<nav class="topic-links study-nav" aria-label="栏目导航">' + ''.join(
            f'<a href="#study-{key}">{html.escape(label)} · {len(items)}</a>' for key, label, items in groups
        ) + '</nav>'
    sections = ''.join(
        f'<section class="study-group" id="study-{key}" aria-labelledby="study-{key}-title">'
        f'<div class="section-head"><div><span class="eyebrow">{key.upper()} · {len(items)} 篇</span>'
        f'<h2 id="study-{key}-title">{html.escape(label)}</h2></div></div>'
        + article_cards(items) + '</section>'
        for key, label, items in groups
    )
    return nav + '</section>' + sections


def _render_stream_paper_card(a, in_all):
    p = a.get('paper', {})
    tags = a.get('tags', [])
    domain = paper_domain(a)
    sub = paper_sub(a)
    evidence = paper_evidence(tags)
    venue = paper_venue(tags)
    score, _ = paper_score(a)
    domain_label = DOMAIN_LABELS.get(domain, '')
    sub_short, _, _ = sub_info(domain, sub) if sub else ('', '', '')

    if domain_label and sub_short:
        left_tag = f'论文 · {domain_label} / {sub_short}'
    elif domain_label:
        left_tag = f'论文 · {domain_label}'
    else:
        left_tag = '论文解读'

    right_badges = []
    if venue:
        right_badges.append(f'<span class="cockpit-badge badge-gold">{html.escape(venue)}</span>')
    ev_score = []
    if evidence:
        ev_score.append(f'证据 {evidence}')
    if score is not None:
        ev_score.append(f'{score} 分')
    if ev_score:
        ev_cls = 'badge-green' if evidence == 'A' else 'badge-gray'
        right_badges.append(f'<span class="cockpit-badge {ev_cls}">{html.escape(" · ".join(ev_score))}</span>')

    source = ('arXiv:' + p['arxiv_id']) if p.get('arxiv_id') else '论文解读'
    hidden_attr = '' if in_all else ' hidden'
    return (
        f'<a class="cockpit-feed-card" href="articles/{a["slug"]}.html"'
        f' data-stream-kind="paper" data-stream-all="{"true" if in_all else "false"}"{hidden_attr}>'
        f'<div class="cockpit-feed-top">'
        f'<span class="cockpit-badge badge-blue">{html.escape(left_tag)}</span>'
        f'<div class="cockpit-feed-right">{"".join(right_badges)}</div>'
        f'</div>'
        f'<h3>{html.escape(a["title"])}</h3>'
        f'<div class="cockpit-feed-sub">{html.escape(a["date"])} · {html.escape(source)}</div>'
        f'</a>'
    )


def _render_stream_radar_card(item, in_all):
    track = item.get('track') or '前沿方向'
    score = item.get('score')
    short_label = item.get('short_label') or ''
    score_badge = f'<span class="cockpit-badge badge-gold">{score} 分</span>' if score is not None else ''
    sub_parts = [item['date']]
    if short_label:
        sub_parts.append(short_label)
    hidden_attr = '' if in_all else ' hidden'
    return (
        f'<a class="cockpit-feed-card" href="radar.html#card-{html.escape(item["slug"], quote=True)}"'
        f' data-stream-kind="radar" data-stream-all="{"true" if in_all else "false"}"{hidden_attr}>'
        f'<div class="cockpit-feed-top">'
        f'<span class="cockpit-badge badge-teal">新方向 · {html.escape(track)}</span>'
        f'<div class="cockpit-feed-right">{score_badge}</div>'
        f'</div>'
        f'<h3>{html.escape(item["title"])}</h3>'
        f'<div class="cockpit-feed-sub">{html.escape(" · ".join(sub_parts))}</div>'
        f'</a>'
    )


def _build_home_stream_cards(papers, radar_list):
    top_radars = list(radar_list[:4])
    top_papers = list(papers[:4])
    if not top_radars and not top_papers:
        return '<div class="cockpit-feed-empty" data-stream-empty>暂无最新论文或新方向动态。</div>'

    # Default "all" tab: interleave up to 2 radars + 2 papers (gracefully fills up to 4 if one side is sparse)
    all_entries = []
    ri = 0
    pi = 0
    while len(all_entries) < 4 and (ri < len(top_radars) or pi < len(top_papers)):
        if ri < len(top_radars) and (ri < 2 or pi >= len(top_papers)):
            all_entries.append(('radar', top_radars[ri]))
            ri += 1
        if len(all_entries) >= 4:
            break
        if pi < len(top_papers) and (pi < 2 or ri >= len(top_radars)):
            all_entries.append(('paper', top_papers[pi]))
            pi += 1

    all_ids = {(kind, obj['slug']) for kind, obj in all_entries}
    ordered = [(kind, obj, True) for kind, obj in all_entries]
    for item in top_radars:
        if ('radar', item['slug']) not in all_ids:
            ordered.append(('radar', item, False))
    for art in top_papers:
        if ('paper', art['slug']) not in all_ids:
            ordered.append(('paper', art, False))

    rendered = [
        _render_stream_radar_card(obj, in_all) if kind == 'radar' else _render_stream_paper_card(obj, in_all)
        for kind, obj, in_all in ordered
    ]
    rendered.append('<div class="cockpit-feed-empty" data-stream-empty hidden></div>')
    return ''.join(rendered)


def build_library(out, base, reports, articles, shell, topics, radar_items=()):
    papers = [a for a in articles if is_paper(a)]
    studies = [a for a in articles if not is_paper(a)]
    radar_list = list(radar_items or ())
    # Both initial HTML and JS default to latest reading date desc, then score desc, then slug desc.
    papers.sort(
        key=lambda a: (a['date'], paper_score(a)[0] if paper_score(a)[0] is not None else -1, a['slug']),
        reverse=True,
    )

    controls = render_library_controls(papers) if papers else ''
    taxonomy_json = json.dumps(taxonomy_payload(), ensure_ascii=False).replace('</', '<\\/')
    empty = (
        '<div class="empty"><span class="eyebrow">A SPACE FOR IDEAS</span>'
        '<h2>尚无论文解读</h2>'
        '<p>论文解读发布后，将在这里按日期归档。先从每日简报中的 AI 与 RSI 动态读起。</p>'
        '<a class="text-link" href="topics/ai-rsi.html">阅读研究动态 ↗</a></div>'
    )
    graph_panel = (
        '<section id="paper-graph-panel" class="paper-graph-panel" hidden aria-label="论文知识图谱">'
        '<div class="paper-graph-bar">'
        '<div class="graph-layout-switch" id="paper-graph-layout" role="group" aria-label="图谱布局">'
        '<button type="button" class="graph-chip is-active" data-graph-layout="brain" aria-pressed="true">神经网络图谱</button>'
        '<button type="button" class="graph-chip" data-graph-layout="mindmap" aria-pressed="false">辐射思维导图</button>'
        '</div>'
        '<div class="graph-legend" aria-label="图谱图例">'
        '<span class="graph-legend-item"><i class="graph-dot is-rsi" aria-hidden="true"></i>RSI</span>'
        '<span class="graph-legend-item"><i class="graph-dot is-agent" aria-hidden="true"></i>Agent</span>'
        '<span class="graph-legend-item"><i class="graph-dot is-ai" aria-hidden="true"></i>基础模型</span>'
        '<span class="graph-legend-item"><i class="graph-dot is-embodied" aria-hidden="true"></i>具身</span>'
        '<span class="graph-legend-item"><i class="graph-dot is-method" aria-hidden="true"></i>方法突触</span>'
        '<span class="graph-legend-item"><i class="graph-ring is-venue" aria-hidden="true"></i>顶会</span>'
        '<span class="graph-legend-item graph-legend-size">大小=推荐分</span>'
        '</div>'
        '<div class="graph-actions" role="group" aria-label="画布操作">'
        '<button type="button" class="graph-tool-btn" id="paper-graph-zoom-out" aria-label="缩小图谱" title="缩小">−</button>'
        '<button type="button" class="graph-tool-btn" id="paper-graph-zoom-in" aria-label="放大图谱" title="放大">+</button>'
        '<button type="button" class="graph-tool-btn" id="paper-graph-reset" aria-label="居中重置">居中重置</button>'
        '<button type="button" class="graph-tool-btn" id="paper-graph-fullscreen" aria-label="全屏切换" aria-pressed="false">全屏</button>'
        '</div>'
        '</div>'
        '<div class="paper-graph-stage" id="paper-graph-stage">'
        '<canvas id="paper-graph-canvas" aria-label="论文神经网络知识图谱画布"></canvas>'
        '<aside id="paper-graph-inspector" class="graph-inspector" hidden aria-label="选中节点详情">'
        '<div class="graph-ins-head">'
        '<div class="graph-ins-badges" id="graph-ins-badges"></div>'
        '<div class="graph-ins-head-right">'
        '<span class="graph-ins-score" id="graph-ins-score"></span>'
        '<button type="button" class="graph-ins-close" id="graph-ins-close" aria-label="关闭详情">×</button>'
        '</div>'
        '</div>'
        '<h3 class="graph-ins-title" id="graph-ins-title"></h3>'
        '<p class="graph-ins-summary" id="graph-ins-summary"></p>'
        '<div class="graph-ins-body" id="graph-ins-body"></div>'
        '<div class="graph-ins-foot" id="graph-ins-foot"></div>'
        '</aside>'
        '<div class="graph-hud-foot" id="paper-graph-stat" aria-live="polite"></div>'
        '</div>'
        '</section>'
    )
    results = (
        '<div class="library-status-bar">'
        f'<p id="paper-status" class="muted" role="status" aria-live="polite">{len(papers)} 篇论文解读</p>'
        '<button type="button" id="paper-clear-filters" class="link-button" hidden>重置筛选</button>'
        '</div>'
        '<div id="paper-groups" class="paper-groups" hidden></div>'
        f'<ul id="paper-results" class="paper-grid">{paper_cards(papers, interactive=True)}</ul>'
        + graph_panel
        + '<div id="paper-no-results" class="empty" hidden>'
        '<h2>没有找到匹配的论文</h2>'
        '<p>试试其他关键词、分层或具体方法，或重置全部筛选条件。</p>'
        '<button id="paper-reset" type="button">重置筛选</button>'
        '</div>'
    )
    body = (
        '<main><section class="hero compact collection-hero">'
        '<span class="eyebrow">PAPERS / IDEAS INTO UNDERSTANDING</span>'
        '<h1>论文解读</h1>'
        '<p>按赛道与研究分层定位问题，按具体方法横向串联论文，读懂每项工作的证据与边界。</p>'
        '</section>'
        + controls
        + (results if papers else '')
        + (empty if not papers else '')
        + f'<script id="paper-taxonomy" type="application/json">{taxonomy_json}</script>'
        + '<noscript><p class="muted">当前显示全部论文，按最新解读日期排序；启用 JavaScript 后可使用分组折叠、分层与方法筛选。</p></noscript>'
        + '</main><script src="assets/graph.js" defer></script><script src="assets/library.js" defer></script>'
    )
    (out / 'papers.html').write_text(shell('论文解读', body, base))

    empty_studies = (
        '<div class="empty"><h2>专题研究正在积累</h2>'
        '<p>长期问题，需要持续观察。独立文章发布后，会在这里归档。</p>'
        '<a class="text-link" href="daily.html">先读每日简报 ↗</a></div>'
    )
    body = (
        '<main><section class="hero compact"><span class="eyebrow">RESEARCH / THE LONG VIEW</span>'
        '<h1>专题研究</h1><p>围绕金融、科技与 AI 展开持续思考，留下推理过程，也留下待验证的问题。</p>'
        + render_study_sections(studies, empty_studies) + '</main>'
    )
    (out / 'studies.html').write_text(shell('专题研究', body, base))

    # 方案 B · 今日情报驾驶舱首页
    topic_chips = ''.join(
        f'<a class="cockpit-topic-chip" href="topics/{slug}.html">{html.escape(title)}</a>'
        for slug, title in topics.items()
    )
    if reports:
        first, last = reports[-1]['date'], reports[0]['date']
        span = f'{first} — {last}'
        update_label = f"{reports[0]['generated_at'][11:16]} 已更新"
    else:
        span = '每日 08:00 归档'
        update_label = '每日 08:00'

    metrics_strip = (
        '<section class="cockpit-strip" aria-label="情报指标概览">'
        '<div class="cockpit-strip-inner no-scrollbar">'
        f'<span class="cockpit-pill pill-live"><span class="live-dot" aria-hidden="true"></span>{html.escape(update_label)}</span>'
        f'<a class="cockpit-pill pill-gold" href="daily.html">{len(reports)} 期简报</a>'
        f'<span class="cockpit-pill pill-neutral">{html.escape(span)}</span>'
        f'<a class="cockpit-pill pill-blue" href="papers.html">论文 {len(papers)}</a>'
        f'<a class="cockpit-pill pill-teal" href="radar.html">新方向 {len(radar_list)}</a>'
        f'<a class="cockpit-pill pill-plum" href="studies.html">专题 {len(studies)}</a>'
        '</div>'
        '</section>'
    )

    if reports:
        r = reports[0]
        points = brief_points(r['markdown'])
        points_html = ''.join(
            f'<li><span class="pt-num">{i:02d}</span><span class="pt-text">{p}</span></li>'
            for i, p in enumerate(points, 1)
        )
        if not points_html:
            points_html = '<li class="pt-empty">本期要点整理中，请打开完整正文阅读。</li>'
        focus_card = (
            '<section class="cockpit-focus-card" aria-label="最新一期每日简报">'
            '<div class="focus-head">'
            f'<span class="cockpit-eyebrow eyebrow-gold">EDITION · {html.escape(r["date"])}</span>'
            f'<span class="cockpit-badge badge-green">{section_count(r["markdown"])} 栏目 · 完整正文</span>'
            '</div>'
            '<div class="focus-title-row">'
            f'<h1><a href="reports/{r["date"]}.html">{html.escape(r["title"])}</a></h1>'
            f'<time class="focus-time" datetime="{html.escape(r["generated_at"])}">{html.escape(r["generated_at"][11:16])}</time>'
            '</div>'
            f'<ol class="cockpit-points">{points_html}</ol>'
            f'<nav class="cockpit-topic-chips" aria-label="日报栏目">{topic_chips}</nav>'
            '<div class="focus-actions">'
            f'<a class="cockpit-btn-gold" href="reports/{r["date"]}.html">打开全文 <span aria-hidden="true">↗</span></a>'
            '<a class="cockpit-btn-ghost" href="daily.html">查看往期 <span aria-hidden="true">→</span></a>'
            '</div>'
            '</section>'
        )
    else:
        focus_card = (
            '<section class="cockpit-focus-card" aria-label="最新一期每日简报">'
            '<div class="focus-head">'
            '<span class="cockpit-eyebrow eyebrow-gold">EDITION · DAILY BRIEF</span>'
            '<span class="cockpit-badge badge-green">每日 08:00 更新</span>'
            '</div>'
            '<div class="focus-title-row"><h1>每日观察</h1></div>'
            '<p class="focus-empty-copy">等待首份完整日报归档。发布后这里会直出当日焦点要点与全文入口。</p>'
            f'<nav class="cockpit-topic-chips" aria-label="日报栏目">{topic_chips}</nav>'
            '<div class="focus-actions">'
            '<a class="cockpit-btn-gold" href="daily.html">浏览简报档案 <span aria-hidden="true">↗</span></a>'
            '<a class="cockpit-btn-ghost" href="papers.html">进入论文库 <span aria-hidden="true">→</span></a>'
            '</div>'
            '</section>'
        )

    stream_cards_html = _build_home_stream_cards(papers, radar_list)
    stream_panel = (
        '<section class="cockpit-card cockpit-stream-card" aria-label="最新研究与方向信号">'
        '<div class="cockpit-stream-head">'
        '<div>'
        '<span class="cockpit-eyebrow">LIVE STREAM</span>'
        '<h2>最新研究与方向信号</h2>'
        '</div>'
        '<div class="cockpit-seg-tabs" role="tablist" aria-label="动态流筛选" data-stream-tabs>'
        '<button type="button" class="cockpit-seg-btn is-active" role="tab" aria-selected="true" data-stream-tab="all" tabindex="0">全部动态</button>'
        f'<button type="button" class="cockpit-seg-btn" role="tab" aria-selected="false" data-stream-tab="paper" tabindex="-1">论文 {len(papers)}</button>'
        f'<button type="button" class="cockpit-seg-btn" role="tab" aria-selected="false" data-stream-tab="radar" tabindex="-1">新方向 {len(radar_list)}</button>'
        '</div>'
        '</div>'
        f'<div class="cockpit-feed-list" role="tabpanel" data-stream-list>{stream_cards_html}</div>'
        '<div class="cockpit-stream-foot">'
        f'<a class="cockpit-more-link" href="papers.html">全部 {len(papers)} 篇论文 →</a>'
        f'<a class="cockpit-more-link link-teal" href="radar.html">全部 {len(radar_list)} 条新方向 →</a>'
        '</div>'
        '</section>'
    )

    ledger_rows = ''.join(
        f'<a class="cockpit-ledger-row" href="reports/{x["date"]}.html">'
        f'<span class="ledger-date">{html.escape(x["date"])}</span>'
        f'<span class="ledger-title">{html.escape(x["title"])}</span>'
        f'<span class="ledger-status"><span class="cockpit-badge badge-green">{section_count(x["markdown"])} 栏目</span></span>'
        f'</a>'
        for x in reports[1:9]
    )
    if not ledger_rows:
        ledger_empty_text = '首期简报已在上方展示，往期归档将从下一期起累积。' if reports else '尚无历史归档，日报发布后将按期次自动记录。'
        ledger_rows = f'<div class="cockpit-ledger-empty">{ledger_empty_text}</div>'

    ledger_panel = (
        '<section class="cockpit-card cockpit-ledger-card" aria-label="近期简报账本">'
        '<div class="cockpit-section-head">'
        '<div>'
        '<span class="cockpit-eyebrow eyebrow-green">ARCHIVE LEDGER</span>'
        '<h2>近期简报账本</h2>'
        '</div>'
        f'<a class="cockpit-more-link" href="daily.html">全部 {len(reports)} 期 →</a>'
        '</div>'
        '<div class="cockpit-ledger">'
        '<div class="cockpit-ledger-head" aria-hidden="true"><span>日期</span><span>期次</span><span class="ledger-col-status">状态</span></div>'
        f'{ledger_rows}'
        '</div>'
        '</section>'
    )

    study_items = ''.join(
        f'<a class="cockpit-study-card" href="articles/{s["slug"]}.html">'
        '<div class="cockpit-study-meta">'
        f'<time class="study-date" datetime="{html.escape(s["date"])}">{html.escape(s["date"][5:])}</time>'
        f'<span class="cockpit-badge badge-plum">{html.escape(s.get("series") or CATEGORIES[s["category"]])}</span>'
        '<span class="study-arrow" aria-hidden="true">↗</span>'
        '</div>'
        f'<h3>{html.escape(s["title"])}</h3>'
        '</a>'
        for s in studies[:4]
    )
    if not study_items:
        study_items = '<div class="cockpit-ledger-empty">专题研究与年度路线图将独立于每日简报归档于此。</div>'

    studies_panel = (
        '<section class="cockpit-card cockpit-studies-card" aria-label="年度路线图与持续关注的议题">'
        '<div class="cockpit-section-head">'
        '<div>'
        '<span class="cockpit-eyebrow eyebrow-plum">LONG-TERM TRACKS</span>'
        '<h2>2026–2027 年度路线图</h2>'
        '</div>'
        f'<a class="cockpit-more-link" href="studies.html">全部 {len(studies)} 篇 →</a>'
        '</div>'
        f'<div class="cockpit-study-list">{study_items}</div>'
        '</section>'
    )

    rss_strip = (
        '<section class="cockpit-rss-strip" aria-label="RSS 分频道订阅">'
        '<nav class="cockpit-rss-channels" aria-label="RSS 频道入口">'
        '<span class="rss-strip-title">RSS</span>'
        '<a href="feed.xml">全站</a><span class="rss-sep" aria-hidden="true">·</span>'
        '<a href="feed-daily.xml">简报</a><span class="rss-sep" aria-hidden="true">·</span>'
        '<a href="feed-papers.xml">论文</a><span class="rss-sep" aria-hidden="true">·</span>'
        '<a href="feed-radar.xml">雷达</a><span class="rss-sep" aria-hidden="true">·</span>'
        '<a href="feed-studies.xml">专题</a>'
        '</nav>'
        '<span class="cockpit-badge badge-gold"><span class="live-dot-gold" aria-hidden="true"></span>08:00 自动归档</span>'
        '</section>'
    )

    body = (
        '<main id="home" class="home-page cockpit-home">'
        + metrics_strip
        + '<div class="cockpit-body">'
        + f'<section class="cockpit-bento">{focus_card}{stream_panel}</section>'
        + f'<section class="cockpit-lower">{ledger_panel}{studies_panel}</section>'
        + rss_strip
        + '</div></main>'
    )
    (out / 'index.html').write_text(shell('首页', body, base))
