"""Product & Direction Radar: schema validator, archive ingestor, static page & RSS helpers."""
from __future__ import annotations

import argparse
from datetime import date, datetime, timedelta, timezone
import html
import json
from pathlib import Path
import re
from urllib.parse import quote, urlparse

BOARDS = {
    'products': 'AI 算法与新应用',
    'challenges': '新方向与未解机会',
}
BOARD_SHORT = {
    'products': 'AI新应用',
    'challenges': '新方向',
}
TRACKS = (
    'AI 图像与视频创作',
    'AI 语音与实时交互',
    'AI 科研与生命科学',
    '垂直行业 AI 应用',
    'Coding 与软件工程',
    '浏览器与终端 Agent',
    '具身智能与硬件 AI',
    '关键能力与评测拐点',
)
STAGES = {
    'proto': '原型探索',
    'early': '早期验证',
    'scale': '放量拐点',
}
PAPER_DOMAINS = {'rsi', 'agent', 'ai', 'embodied'}
SLUG_RE = re.compile(r'[a-z0-9]+(?:-[a-z0-9]+)*')
DATE_RE = re.compile(r'\d{4}-\d{2}-\d{2}')
CST = timezone(timedelta(hours=8))

# Monochrome 12-14px inline SVGs (zero emoji)
SVG_RADAR_RSS = (
    '<svg class="radar-ico radar-ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
    'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    '<path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1"/></svg>'
)
SVG_SEARCH = (
    '<svg class="radar-ico radar-ico-sm radar-search-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
    'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>'
)
SVG_PROD = (
    '<svg class="radar-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
    'stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    '<path d="M12 2 2 7l10 5 10-5-10-5z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/></svg>'
)
SVG_SCI = (
    '<svg class="radar-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
    'stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    '<circle cx="12" cy="12" r="2.2"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(30 12 12)"/>'
    '<ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(-30 12 12)"/></svg>'
)
SVG_CHECK = (
    '<svg class="radar-ico radar-ico-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
    'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    '<path d="M20 6 9 17l-5-5"/></svg>'
)
SVG_CHEV = (
    '<svg class="radar-ico radar-ico-sm radar-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
    'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    '<path d="m6 9 6 6 6-6"/></svg>'
)
SVG_EXT = (
    '<svg class="radar-ico radar-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
    'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    '<path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>'
)


def _require_non_empty_str(obj, key, max_len=None, ctx=''):
    val = obj.get(key)
    prefix = f'{ctx}.{key}' if ctx else key
    if not isinstance(val, str) or not val.strip():
        raise ValueError(f'{prefix} must be a non-empty string')
    if max_len is not None and len(val.strip()) > max_len:
        raise ValueError(f'{prefix} exceeds max length {max_len}')
    return val.strip()


def _require_int_range(val, lo, hi, name):
    if type(val) is not int or not (lo <= val <= hi):
        raise ValueError(f'{name} must be an integer between {lo} and {hi}')
    return val


def _validate_https_url(url, name='url'):
    if not isinstance(url, str) or not url.strip() or any(c.isspace() for c in url):
        raise ValueError(f'{name} must be a valid https URL without whitespace')
    parsed = urlparse(url)
    if parsed.scheme != 'https' or not parsed.netloc or '.' not in parsed.netloc:
        raise ValueError(f'{name} must use https:// with a valid host')
    return url


def validate_radar_item(item):
    """Strictly validate a single radar entry JSON according to schema v1."""
    if not isinstance(item, dict):
        raise ValueError('Radar item must be a JSON object')
    if item.get('schema_version') != 1 or type(item.get('schema_version')) is not int:
        raise ValueError('schema_version must be integer 1')

    slug = item.get('slug')
    if not isinstance(slug, str) or not SLUG_RE.fullmatch(slug) or len(slug) > 100:
        raise ValueError('slug must be a lowercase URL-safe identifier (<=100 chars)')

    day = item.get('date')
    if not isinstance(day, str) or not DATE_RE.fullmatch(day):
        raise ValueError('date must be YYYY-MM-DD')
    date.fromisoformat(day)

    if 'generated_at' in item and item['generated_at'] is not None:
        try:
            stamp = datetime.fromisoformat(str(item['generated_at']))
        except (TypeError, ValueError) as exc:
            raise ValueError('Invalid generated_at timestamp') from exc
        if stamp.utcoffset() is None or stamp.utcoffset().total_seconds() != 28800 or stamp.date().isoformat() != day:
            raise ValueError('generated_at must match date at +08:00')

    if item.get('board') not in BOARDS:
        raise ValueError(f'board must be one of {sorted(BOARDS)}')
    if item.get('track') not in TRACKS:
        raise ValueError(f'track must be one of {list(TRACKS)}')
    if item.get('stage') not in STAGES:
        raise ValueError(f'stage must be one of {sorted(STAGES)}')

    _require_int_range(item.get('score'), 0, 100, 'score')

    coords = item.get('coords')
    if not isinstance(coords, dict):
        raise ValueError('coords must be an object with maturity and research')
    _require_int_range(coords.get('maturity'), 0, 100, 'coords.maturity')
    _require_int_range(coords.get('research'), 0, 100, 'coords.research')

    _require_non_empty_str(item, 'title', max_len=200)
    _require_non_empty_str(item, 'short_label', max_len=36)
    _require_non_empty_str(item, 'summary', max_len=600)
    _require_non_empty_str(item, 'signals', max_len=500)

    sources = item.get('sources')
    if not isinstance(sources, list) or not sources or len(sources) > 12:
        raise ValueError('sources must be a non-empty array (1..12 items)')
    for idx, src in enumerate(sources):
        if not isinstance(src, dict):
            raise ValueError(f'sources[{idx}] must be an object')
        _require_non_empty_str(src, 'name', max_len=100, ctx=f'sources[{idx}]')
        _require_non_empty_str(src, 'title', max_len=300, ctx=f'sources[{idx}]')
        _validate_https_url(src.get('url'), f'sources[{idx}].url')

    prod = item.get('product_insight')
    if not isinstance(prod, dict):
        raise ValueError('product_insight must be an object')
    _require_non_empty_str(prod, 'highlight', max_len=600, ctx='product_insight')
    _require_non_empty_str(prod, 'opportunity', max_len=600, ctx='product_insight')

    sci = item.get('scientist_insight')
    if not isinstance(sci, dict):
        raise ValueError('scientist_insight must be an object')
    _require_non_empty_str(sci, 'wall', max_len=600, ctx='scientist_insight')
    _require_non_empty_str(sci, 'idea', max_len=600, ctx='scientist_insight')

    paper_tags = item.get('paper_tags')
    if not isinstance(paper_tags, list) or len(paper_tags) > 12:
        raise ValueError('paper_tags must be an array of up to 12 strings')
    for idx, tag in enumerate(paper_tags):
        if not isinstance(tag, str) or not tag.strip() or len(tag.strip()) > 60:
            raise ValueError(f'paper_tags[{idx}] must be a non-empty string (<=60 chars)')

    detail = item.get('detail')
    if not isinstance(detail, dict):
        raise ValueError('detail must be an object')
    _require_non_empty_str(detail, 'why_now', max_len=1200, ctx='detail')
    _require_non_empty_str(detail, 'architecture_or_setup', max_len=1200, ctx='detail')
    _require_non_empty_str(detail, 'bottleneck_and_next', max_len=1200, ctx='detail')

    return item


def radar_generated_at(item):
    raw = item.get('generated_at')
    if isinstance(raw, str) and raw.strip():
        return raw.strip()
    return f"{item['date']}T09:00:00+08:00"


def score_bars(score):
    if score >= 88:
        return 5
    if score >= 78:
        return 4
    if score >= 68:
        return 3
    if score >= 55:
        return 2
    return 1


def paper_tag_href(tag, relative=''):
    t = str(tag or '').strip()
    if '/' in t:
        dom, sub = t.split('/', 1)
        dom_l = dom.strip().lower()
        sub_l = sub.strip().lower()
        if dom_l in PAPER_DOMAINS and sub_l:
            return f'{relative}papers.html?domain={quote(dom_l)}&sub={quote(sub_l)}'
    return f'{relative}papers.html?q={quote(t)}'


def ingest_radar(root, item, replace=False):
    validate_radar_item(item)
    folder = Path(root) / 'radar'
    path = folder / f"{item['slug']}.json"
    if path.exists():
        existing = json.loads(path.read_text(encoding='utf-8'))
        if existing == item:
            return False
        if not replace:
            raise ValueError(f"Radar item already exists ({item['slug']}): use replace=True for a reviewed revision")
    folder.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(item, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    return True


def ingest_radar_payload(root, payload, validation_only=False):
    """Validate/ingest a repository_dispatch client_payload supporting `item` or `items`."""
    if not isinstance(payload, dict):
        raise ValueError('Radar dispatch payload must be an object')
    replace = bool(payload.get('replace'))
    if 'items' in payload and payload['items'] is not None:
        raw_items = payload['items']
        if not isinstance(raw_items, list) or not raw_items:
            raise ValueError('payload.items must be a non-empty list')
    elif 'item' in payload and payload['item'] is not None:
        raw_items = [payload['item']]
    else:
        raise ValueError('Radar dispatch payload requires `item` or `items`')

    slugs = set()
    for it in raw_items:
        validate_radar_item(it)
        if it['slug'] in slugs:
            raise ValueError(f"Duplicate slug in batch: {it['slug']}")
        slugs.add(it['slug'])

    if validation_only:
        return False

    changed = False
    for it in raw_items:
        if ingest_radar(root, it, replace=replace):
            changed = True
    return changed


def load_radar(root):
    folder = Path(root) / 'radar'
    if not folder.exists():
        return []
    items = []
    for path in sorted(folder.glob('*.json')):
        data = validate_radar_item(json.loads(path.read_text(encoding='utf-8')))
        if path.stem != data['slug']:
            raise ValueError(f"Radar filename {path.name} must match slug {data['slug']}")
        items.append(data)
    items.sort(
        key=lambda x: (x['date'], x['score'], radar_generated_at(x), x['slug']),
        reverse=True,
    )
    return items


def rss_radar_title(item):
    board_tag = BOARD_SHORT.get(item['board'], '新方向')
    return f"[{item['score']}分 · {board_tag}] {item['title']}"


def rss_radar_description(item, base, url):
    esc = html.escape
    board_label = BOARDS.get(item['board'], item['board'])
    stage_label = STAGES.get(item['stage'], item['stage'])
    meta_parts = [
        f"<strong>{esc(board_label)}</strong>",
        f"赛道：{esc(item['track'])}",
        f"阶段：{esc(stage_label)}",
        f"信号分：{item['score']}/100",
        f'<a href="{esc(url, quote=True)}">在网页查看交互象限与双视角卡片 ↗</a>',
    ]
    meta_bar = (
        '<p style="padding:10px 12px;border:1px solid rgba(128,128,128,.28);'
        'border-radius:6px;background:rgba(128,128,128,.08);font-size:13px;line-height:1.6">'
        + ' · '.join(meta_parts)
        + '</p>'
    )
    sources_li = ''.join(
        f'<li><a href="{esc(s["url"], quote=True)}" rel="noreferrer">'
        f'[{esc(s["name"])}] {esc(s["title"])}</a></li>'
        for s in item['sources']
    )
    prod = item['product_insight']
    sci = item['scientist_insight']
    det = item['detail']
    tags_html = ' '.join(f'<code>{esc(t)}</code>' for t in item.get('paper_tags', []))
    return (
        f'{meta_bar}\n'
        f'<p><strong>一句话亮点：</strong>{esc(item["summary"])}</p>\n'
        f'<p><strong>实测信号：</strong>{esc(item["signals"])}</p>\n'
        f'<h3>产品与研发启发</h3>\n'
        f'<ul><li><strong>交互/工程巧思：</strong>{esc(prod["highlight"])}</li>'
        f'<li><strong>可切入机会：</strong>{esc(prod["opportunity"])}</li></ul>\n'
        f'<h3>科学家脑洞</h3>\n'
        f'<ul><li><strong>技术卡点：</strong>{esc(sci["wall"])}</li>'
        f'<li><strong>可琢磨方向：</strong>{esc(sci["idea"])}</li></ul>\n'
        f'<h3>深度拆解</h3>\n'
        f'<p><strong>为什么是现在：</strong>{esc(det["why_now"])}</p>\n'
        f'<p><strong>架构与玩法：</strong>{esc(det["architecture_or_setup"])}</p>\n'
        f'<p><strong>瓶颈与下一步：</strong>{esc(det["bottleneck_and_next"])}</p>\n'
        + (f'<p><strong>关联论文赛道：</strong>{tags_html}</p>\n' if tags_html else '')
        + f'<h3>原始信源</h3>\n<ul>{sources_li}</ul>'
    )


def _render_meter_html(bars):
    heights = (4, 6, 8, 10, 12)
    spans = ''.join(
        f'<span class="radar-bar{" is-on" if i < bars else ""}" style="height:{h}px"></span>'
        for i, h in enumerate(heights)
    )
    return f'<span class="radar-bars" aria-hidden="true">{spans}</span>'


def _render_static_cards(items):
    """Server-rendered initial cards for no-JS / first-paint progressive enhancement."""
    if not items:
        return (
            '<div class="radar-empty">'
            '<h2>产品与方向雷达筹备就绪</h2>'
            '<p>首批公开信源精选条目入库后，将按「AI 算法与新应用」与「新方向与未解机会」轻双榜呈现。</p>'
            '</div>'
        )
    esc = html.escape
    cards = []
    for idx, item in enumerate(items, 1):
        num = f'{idx:02d}'
        slug = item['slug']
        board = item['board']
        board_label = BOARD_SHORT[board]
        stage = item['stage']
        stage_label = STAGES[stage]
        bars = score_bars(item['score'])
        prod = item['product_insight']
        sci = item['scientist_insight']
        det = item['detail']

        source_links = ''.join(
            f'<a class="radar-src-link" href="{esc(s["url"], quote=True)}" '
            f'target="_blank" rel="noopener noreferrer" title="{esc(s["title"], quote=True)}">'
            f'{esc(s["name"])} {SVG_EXT}</a>'
            for s in item['sources']
        )
        paper_chips = ''.join(
            f'<a class="radar-paper-chip" href="{esc(paper_tag_href(t), quote=True)}">{esc(t)}</a>'
            for t in item.get('paper_tags', [])
        )
        source_rows = ''.join(
            f'<li><span class="radar-evidence-num">{i:02d}</span>'
            f'<a href="{esc(s["url"], quote=True)}" target="_blank" rel="noopener noreferrer">'
            f'<strong>{esc(s["name"])}</strong> · {esc(s["title"])} {SVG_EXT}</a></li>'
            for i, s in enumerate(item['sources'], 1)
        )

        cards.append(
            f'<article id="card-{esc(slug)}" class="radar-card" data-slug="{esc(slug)}" '
            f'data-board="{esc(board)}" data-track="{esc(item["track"])}" data-stage="{esc(stage)}">'
            f'<div class="radar-card-top">'
            f'<div class="radar-card-meta-left">'
            f'<span class="radar-idx">{num}</span>'
            f'<span class="radar-board-pill is-{esc(board)}">{esc(board_label)}</span>'
            f'<span class="radar-track-label">{esc(item["track"])}</span>'
            f'<span class="radar-meta-dot" aria-hidden="true">/</span>'
            f'<span class="radar-stage-inline"><span class="radar-stage-dot dot-{esc(stage)}"></span>{esc(stage_label)}</span>'
            f'<span class="radar-meta-dot" aria-hidden="true">/</span>'
            f'<time class="radar-date" datetime="{esc(item["date"])}">{esc(item["date"])}</time>'
            f'</div>'
            f'<div class="radar-score-meter">{_render_meter_html(bars)}<span>{item["score"]} / 100</span></div>'
            f'</div>'
            f'<h2 class="radar-card-title">{esc(item["title"])}</h2>'
            f'<p class="radar-card-deck">{esc(item["summary"])}</p>'
            f'<div class="radar-prov-strip">'
            f'<span class="radar-prov-lead">{SVG_CHECK} 外部信号</span>'
            f'<span class="radar-prov-text">{esc(item["signals"])}</span>'
            f'<span class="radar-prov-links">{source_links}</span>'
            f'</div>'
            f'<div class="radar-split">'
            f'<div class="radar-col-prod">'
            f'<div class="radar-cap-bar cap-prod"></div>'
            f'<div class="radar-col-head">'
            f'<span class="radar-col-title">{SVG_PROD} 产品与研发启发</span>'
            f'<span class="radar-col-sub">PRODUCT &amp; ENG</span>'
            f'</div>'
            f'<ul class="radar-col-points">'
            f'<li><span class="radar-point-key">玩法巧思：</span>{esc(prod["highlight"])}</li>'
            f'<li><span class="radar-point-key">可切入机会：</span>{esc(prod["opportunity"])}</li>'
            f'</ul>'
            f'<div class="radar-collapsed-line"><strong>产品灵感：</strong>{esc(prod["opportunity"])}</div>'
            f'</div>'
            f'<div class="radar-col-sci">'
            f'<div class="radar-cap-bar cap-sci"></div>'
            f'<div class="radar-col-head">'
            f'<span class="radar-col-title">{SVG_SCI} 科学家脑洞</span>'
            f'<span class="radar-col-sub">SCIENTIST IDEAS</span>'
            f'</div>'
            f'<ul class="radar-col-points">'
            f'<li><span class="radar-point-key">技术卡点：</span>{esc(sci["wall"])}</li>'
            f'<li><span class="radar-point-key">可琢磨方向：</span>{esc(sci["idea"])}</li>'
            f'</ul>'
            f'<div class="radar-collapsed-line"><strong>科研脑洞：</strong>{esc(sci["idea"])}</div>'
            f'</div>'
            f'</div>'
            f'<div class="radar-card-foot">'
            f'<div class="radar-paper-links"><span>关联论文赛道</span>{paper_chips}</div>'
            f'<button type="button" class="radar-drawer-btn" data-toggle="{esc(slug)}" aria-expanded="false">'
            f'深度拆解 {SVG_CHEV}</button>'
            f'</div>'
            f'<div class="radar-drawer">'
            f'<div class="radar-drawer-tabs" role="tablist">'
            f'<button type="button" class="radar-tab-btn is-active" data-tab-item="{esc(slug)}" data-tab="why">01 拐点与玩法</button>'
            f'<button type="button" class="radar-tab-btn" data-tab-item="{esc(slug)}" data-tab="wall">02 技术卡点与延伸</button>'
            f'<button type="button" class="radar-tab-btn" data-tab-item="{esc(slug)}" data-tab="sources">03 多源原始链接</button>'
            f'</div>'
            f'<div class="radar-tab-panel">'
            f'<div class="radar-tab-block"><h4>01 · 为什么是现在</h4><p>{esc(det["why_now"])}</p></div>'
            f'<div class="radar-tab-block"><h4>02 · 架构与玩法拆解</h4><p>{esc(det["architecture_or_setup"])}</p></div>'
            f'</div>'
            f'<noscript><div class="radar-tab-panel is-single" style="margin-top:12px;">'
            f'<div class="radar-tab-block"><h4>技术卡点与延伸</h4><p>{esc(det["bottleneck_and_next"])}</p></div>'
            f'<div class="radar-tab-block"><h4>多源原始链接</h4><ul class="radar-evidence-list">{source_rows}</ul></div>'
            f'</div></noscript>'
            f'</div>'
            f'</article>'
        )
    return '<div class="radar-cards">' + ''.join(cards) + '</div>'


def build_radar(root, out, base, shell):
    """Build dist/data/radar.json and dist/radar.html."""
    items = load_radar(root)
    payload = [dict(it, generated_at=radar_generated_at(it)) for it in items]
    (out / 'data/radar.json').write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + '\n',
        encoding='utf-8',
    )

    products_cnt = sum(1 for x in items if x['board'] == 'products')
    challenges_cnt = sum(1 for x in items if x['board'] == 'challenges')
    source_hosts = {
        urlparse(s['url']).netloc.removeprefix('www.')
        for x in items
        for s in x['sources']
    }
    embedded_json = json.dumps(payload, ensure_ascii=False).replace('</', '<\\/')

    track_pills = [
        f'<button type="button" class="radar-pill is-active" data-track="all" aria-pressed="true">'
        f'全部 <span class="radar-pill-cnt">{len(items)}</span></button>'
    ]
    for tr in TRACKS:
        cnt = sum(1 for x in items if x['track'] == tr)
        track_pills.append(
            f'<button type="button" class="radar-pill" data-track="{html.escape(tr, quote=True)}" aria-pressed="false">'
            f'{html.escape(tr)} <span class="radar-pill-cnt">{cnt}</span></button>'
        )

    stage_pills = [
        f'<button type="button" class="radar-pill is-active" data-stage="all" aria-pressed="true">'
        f'全部 <span class="radar-pill-cnt">{len(items)}</span></button>'
    ]
    for st_key, st_label in STAGES.items():
        cnt = sum(1 for x in items if x['stage'] == st_key)
        stage_pills.append(
            f'<button type="button" class="radar-pill" data-stage="{st_key}" aria-pressed="false">'
            f'<span class="radar-stage-dot dot-{st_key}"></span>{html.escape(st_label)} '
            f'<span class="radar-pill-cnt">{cnt}</span></button>'
        )

    body = f'''<main id="radar-page" class="radar-page" data-perspective="dual">
<section class="radar-masthead">
  <div class="radar-masthead-copy">
    <span class="radar-eyebrow">RADAR · LIGHT DUAL-BOARD</span>
    <h1>产品与方向雷达</h1>
    <p class="radar-masthead-desc">30 秒读完一条 AI 算法驱动的新应用产品与前沿方向机会——70%+ 聚焦多模态、科研、垂直行业、Coding、终端 Agent 与具身硬件应用，严格过滤非 AI 工具，双视角启发产品研发与科研探索。</p>
    <div class="radar-kpi-line">
      <span class="radar-kpi-item">当前精选 <strong id="radar-hero-count">{len(items)}</strong> 条</span>
      <span class="radar-kpi-sep" aria-hidden="true"></span>
      <span class="radar-kpi-item">AI新应用 <strong>{products_cnt}</strong></span>
      <span class="radar-kpi-sep" aria-hidden="true"></span>
      <span class="radar-kpi-item">新方向 <strong>{challenges_cnt}</strong></span>
      <span class="radar-kpi-sep" aria-hidden="true"></span>
      <span class="radar-kpi-item">公开信源 <strong>{len(source_hosts)}</strong> 站</span>
      <span class="radar-kpi-sep" aria-hidden="true"></span>
      <a class="radar-rss-pill" href="feed-radar.xml">{SVG_RADAR_RSS} feed-radar.xml</a>
    </div>
  </div>
  <div class="radar-mini-box">
    <div class="radar-mini-head">
      <strong>战略象限 · 成熟度 × 科研价值</strong>
      <span>点击节点聚焦</span>
    </div>
    <svg id="radar-mini-quadrant" class="radar-svg" viewBox="0 0 340 186" role="img" aria-label="产品与方向战略象限迷你图"></svg>
  </div>
</section>

<section class="radar-deck" aria-label="轻双榜筛选与视图控制">
  <div class="radar-deck-top">
    <div id="radar-view-seg" class="radar-segmented radar-view-seg" role="group" aria-label="栏目视图切换">
      <button type="button" class="radar-seg-btn is-active" data-view="all" aria-pressed="true">全部轻榜</button>
      <button type="button" class="radar-seg-btn" data-view="products" aria-pressed="false">AI 算法与新应用</button>
      <button type="button" class="radar-seg-btn" data-view="challenges" aria-pressed="false">新方向与未解机会</button>
      <button type="button" class="radar-seg-btn" data-view="map" aria-pressed="false">方向地图</button>
    </div>
    <div class="radar-lens-wrap">
      <span class="radar-deck-label radar-label-auto">阅读视角</span>
      <div id="radar-lens-seg" class="radar-segmented" role="group" aria-label="阅读视角切换">
        <button type="button" class="radar-seg-btn is-active" data-persp="dual" aria-pressed="true">双视角</button>
        <button type="button" class="radar-seg-btn" data-persp="product" aria-pressed="false">偏产品灵感</button>
        <button type="button" class="radar-seg-btn" data-persp="scientist" aria-pressed="false">偏科研灵感</button>
      </div>
    </div>
  </div>

  <div class="radar-deck-row radar-deck-tracks">
    <span class="radar-deck-label">方向赛道</span>
    <div id="radar-track-pills" class="radar-pills" role="group" aria-label="方向赛道筛选">{"".join(track_pills)}</div>
  </div>

  <div class="radar-deck-row radar-deck-bottom">
    <div class="radar-deck-left">
      <span class="radar-deck-label">信号阶段</span>
      <div id="radar-stage-pills" class="radar-pills" role="group" aria-label="信号阶段筛选">{"".join(stage_pills)}</div>
    </div>
    <div class="radar-search-box">
      {SVG_SEARCH}
      <input id="radar-search" class="radar-search-input" type="search" placeholder="搜索 AI 新应用、赛道、灵感或标签…" autocomplete="off" aria-label="搜索雷达条目">
    </div>
  </div>
</section>

<div id="radar-focus-banner" class="radar-focus-banner" aria-live="polite">
  <span id="radar-focus-text"></span>
  <button type="button" id="radar-focus-clear" class="radar-focus-clear">清除聚焦</button>
</div>

<div id="radar-status-bar" class="radar-status-bar" role="status" aria-live="polite">
  <span>视图：全部轻榜 · 视角：双视角</span>
  <span>显示 {len(items)} / {len(items)} 条公开信号</span>
</div>

<div id="radar-content">{_render_static_cards(items)}</div>

<section class="radar-sources-foot" aria-label="公开信源说明">
  <div class="radar-sources-head">
    <span>100% 外部公开信源 · 0-TOKEN 采集 + FREE-POOL 0.00X 提炼</span>
    <a href="feed-radar.xml">RSS 订阅：feed-radar.xml ↗</a>
  </div>
  <div class="radar-layers">
    <div class="radar-layer-col">
      <strong>01 AI 应用与开源发射台</strong>
      <span>YC AI/GenAI/垂直赛道 · HF Spaces &amp; Models · Show HN · GitHub 专题与 Releases · Replicate · fal.ai · ElevenLabs · Product Hunt</span>
    </div>
    <div class="radar-layer-col">
      <strong>02 顶级实验室与科研前沿</strong>
      <span>OpenAI · Anthropic · DeepMind · Qwen · Hugging Face · Sakana AI · Nature ML/Biotech · bioRxiv · NVIDIA</span>
    </div>
    <div class="radar-layer-col">
      <strong>03 全球垂直与行业媒体</strong>
      <span>TechCrunch AI · The Decoder · MarkTechPost · IEEE Robotics · Robot Report · MIT Tech Review · 量子位 · 极客公园 · 少数派</span>
    </div>
    <div class="radar-layer-col">
      <strong>04 顶级 VC 与编程工具链</strong>
      <span>YC RFS &amp; Blog · a16z · Sequoia · Menlo · Greylock · Replit · Sourcegraph · GitHub AI · Aider</span>
    </div>
    <div class="radar-layer-col">
      <strong>05 一线工程、Evals 与拐点</strong>
      <span>Latent Space · Simon Willison · Hamel Husain · Eugene Yan · Chip Huyen · Epoch AI · METR · ARC/SWE/OSWorld/Terminal-Bench</span>
    </div>
  </div>
</section>
<script id="radar-data" type="application/json">{embedded_json}</script>
</main>
<script src="assets/radar.js" defer></script>'''

    (out / 'radar.html').write_text(shell('产品与方向雷达', body, base), encoding='utf-8')
    return items


def main():
    parser = argparse.ArgumentParser(description='Validate or ingest radar JSON entries')
    parser.add_argument('action', choices=['validate', 'ingest'])
    parser.add_argument('path', type=Path, help='Path to a radar item JSON file or a JSON array of items')
    parser.add_argument('--replace', action='store_true')
    args = parser.parse_args()

    raw = json.loads(args.path.read_text(encoding='utf-8'))
    items = raw if isinstance(raw, list) else [raw]
    root = Path(__file__).resolve().parents[1]
    if args.action == 'validate':
        for item in items:
            validate_radar_item(item)
        print(f'Validated {len(items)} radar item(s)')
    else:
        changed = 0
        for item in items:
            if ingest_radar(root, item, replace=args.replace):
                changed += 1
        print(f'Ingested {len(items)} radar item(s), changed={changed}')


if __name__ == '__main__':
    main()
