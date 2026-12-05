"""Editorial home and independent paper/research collections."""
import html
import json
import re

try:
    from scripts.content import CATEGORIES, article_cards, is_paper
except ModuleNotFoundError:
    from content import CATEGORIES, article_cards, is_paper


TRACK_LABELS = {
    'L1': 'L1 权重/训练层',
    'L2': 'L2 Harness/代码层',
    'L3': 'L3 上下文/记忆层',
    'L4': 'L4 任务/环境层',
    'L5': 'L5 评估器/验证层',
    'L6': 'L6 理论与边界',
}


def paper_track(tags):
    for tag in tags:
        if tag.startswith('track:'):
            return tag.split(':', 1)[1]
    return ''


def paper_cards(articles):
    cards=[]
    for a in articles:
        p=a.get('paper',{});tags=a.get('tags',[]);track=paper_track(tags)
        search=' '.join([a['title'],a.get('summary',''),CATEGORIES[a['category']],
                         p.get('title',''),p.get('arxiv_id',''),*p.get('authors',[]),*tags])
        badges=''.join('<span class="tag">'+html.escape(t)+'</span>' for t in tags)
        source=('arXiv:'+p['arxiv_id']) if p.get('arxiv_id') else '论文解读'
        cards.append(f'<li class="paper-card" data-search="{html.escape(search.casefold(),quote=True)}" data-tags="{html.escape(json.dumps(tags,ensure_ascii=False),quote=True)}" data-track="{html.escape(track,quote=True)}" data-date="{a["date"]}"><div class="paper-card-meta"><time datetime="{a["date"]}">{a["date"]}</time><span>{html.escape(source)}</span></div><h2><a href="articles/{a["slug"]}.html">{html.escape(a["title"])}</a></h2><p>{html.escape(a.get("summary", ""))}</p><div class="tags">{badges}</div><a class="text-link" href="articles/{a["slug"]}.html">阅读全文 <span aria-hidden="true">↗</span></a></li>')
    return ''.join(cards)


def section_count(markdown):
    """Number of `##` columns in an archived daily report."""
    return sum(1 for line in markdown.splitlines() if re.match(r'^##\s+\S', line))


def brief_points(markdown, limit=4):
    """First `###` headlines, used only as a reading preview of the archive."""
    points=[]
    for line in markdown.splitlines():
        match=re.match(r'^###\s+(.+)$', line.strip())
        if not match: continue
        text=re.sub(r'^\d+\s*[.、．:：]\s*', '', match.group(1)).strip().replace('**','').strip()
        if not text: continue
        if len(text)>46: text=text[:45].rstrip()+'…'
        points.append(html.escape(text))
        if len(points)>=limit: break
    return points


def build_library(out, base, reports, articles, shell, topics):
    papers=[a for a in articles if is_paper(a)]
    studies=[a for a in articles if not is_paper(a)]
    # Both initial HTML and JS sort by the visible reading date, with slug as tie break.
    papers.sort(key=lambda a:(a['date'],a['slug']), reverse=True)
    tags=sorted({t for a in papers for t in a.get('tags',[])})
    options=''.join(f'<option value="{html.escape(t,quote=True)}">{html.escape(t)}</option>' for t in tags)
    used_tracks=sorted({paper_track(a.get('tags',[])) for a in papers if paper_track(a.get('tags',[]))})
    track_options=''.join(f'<option value="{html.escape(t,quote=True)}">{html.escape(TRACK_LABELS.get(t,t))}</option>' for t in used_tracks)
    controls=f'<form class="library-controls" role="search"><label class="search-field" for="paper-search">搜索论文<input id="paper-search" type="search" placeholder="标题、作者、arXiv ID 或关键词" autocomplete="off"></label><label for="paper-track">RSI 分类<select id="paper-track"><option value="">全部分类</option>{track_options}</select></label><label for="paper-tag">标签<select id="paper-tag"><option value="">全部标签</option>{options}</select></label><label for="paper-sort">解读日期<select id="paper-sort"><option value="desc">最新在前</option><option value="asc">最早在前</option></select></label></form>'
    empty='<div class="empty"><span class="eyebrow">A SPACE FOR IDEAS</span><h2>尚无论文解读</h2><p>论文解读发布后，将在这里按日期归档。先从每日简报中的 AI 与 RSI 动态读起。</p><a class="text-link" href="topics/ai-rsi.html">阅读研究动态 ↗</a></div>'
    results='<p id="paper-status" class="muted" role="status" aria-live="polite">'+str(len(papers))+' 篇论文解读</p><ul id="paper-results" class="paper-grid">'+paper_cards(papers)+'</ul><div id="paper-no-results" class="empty" hidden><h2>没有找到匹配的论文</h2><p>试试其他关键词，或重置筛选条件。</p><button id="paper-reset" type="button">重置筛选</button></div>'
    body='<main><section class="hero compact collection-hero"><span class="eyebrow">PAPERS / IDEAS INTO UNDERSTANDING</span><h1>论文解读</h1><p>读懂一个方法的来处、证据与边界。把论文里的想法，放回实际问题中。</p></section>'+controls+results+(empty if not papers else '')+'<noscript><p class="muted">当前显示全部论文，按最新解读日期排序；启用 JavaScript 后可搜索和筛选。</p></noscript></main><script src="assets/library.js" defer></script>'
    (out/'papers.html').write_text(shell('论文解读',body,base))
    empty_studies='<div class="empty"><h2>专题研究正在积累</h2><p>长期问题，需要持续观察。独立文章发布后，会在这里归档。</p><a class="text-link" href="daily.html">先读每日简报 ↗</a></div>'
    body='<main><section class="hero compact"><span class="eyebrow">RESEARCH / THE LONG VIEW</span><h1>专题研究</h1><p>围绕金融、科技与 AI 展开持续思考，留下推理过程，也留下待验证的问题。</p></section><section>'+ (article_cards(studies) or empty_studies)+'</section></main>'
    (out/'studies.html').write_text(shell('专题研究',body,base))

    topic_links=''.join(f'<a href="topics/{slug}.html">{title} ↗</a>' for slug,title in topics.items())
    if reports:
        first,last=reports[-1]['date'],reports[0]['date']
        span=f'{first[5:]} — {last[5:]}' if first[:4]==last[:4] else f'{first} — {last}'
        intro_foot=f'{first} 起持续归档 · 每日 08:00 更新 · <a href="feed.xml">RSS ↗</a>'
    else:
        span='—'
        intro_foot='等待首份完整日报'
    last_daily=reports[0]['date'] if reports else '—'
    last_paper=papers[0]['date'] if papers else '—'
    last_study=studies[0]['date'] if studies else '—'

    # 首屏右侧：最新一期的真实要点，而不是装饰性面板。
    if reports:
        r=reports[0]
        points=brief_points(r['markdown'])
        points_html=''.join(f'<li><span>{i:02d}</span>{p}</li>' for i,p in enumerate(points,1))
        if not points_html: points_html='<li class="muted">本期要点整理中。</li>'
        latest_panel=f'''<aside class="intro-latest" aria-label="最新一期">
<span class="eyebrow">LATEST EDITION / {r['date']}</span>
<h2><a href="reports/{r['date']}.html">{html.escape(r['title'])}</a></h2>
<p class="intro-latest-meta">北京时间 {html.escape(r['generated_at'][11:16])} · {section_count(r['markdown'])} 个栏目 · 完整正文</p>
<ol class="brief-points">{points_html}</ol>
<a class="text-link" href="reports/{r['date']}.html">阅读完整简报 ↗</a>
</aside>'''
    else:
        latest_panel='<aside class="intro-latest" aria-label="最新一期"><span class="eyebrow">LATEST EDITION</span><h2>等待首份完整日报</h2><p class="muted">收到真实报告后，这里会显示最新一期的要点。</p></aside>'

    band_items=[(str(len(reports)),'期完整简报',''),(span,'归档区间','band-span'),(str(len(topics)),'个固定栏目',''),(str(len(papers)),'篇论文解读',''),(str(len(studies)),'篇专题研究','')]
    band='<section class="archive-band" aria-label="档案概览">'+''.join(
        f'<div class="band-item {extra}"><b>{html.escape(value)}</b><small>{html.escape(label)}</small></div>'
        for value,label,extra in band_items)+'</section>'

    archive_rows=''.join(
        f'<a class="archive-row" href="reports/{x["date"]}.html"><span class="date">{x["date"]}</span>'
        f'<strong>{html.escape(x["title"])}</strong>'
        f'<span class="archive-row-meta">{section_count(x["markdown"])} 栏目</span>'
        f'<span class="arrow">↗</span></a>' for x in reports[1:9])

    collections=''.join(f'<a class="collection-link" href="{url}"><span class="eyebrow">{eyebrow}</span><h2>{title}<span aria-hidden="true">↗</span></h2><p>{desc}</p><small>{count} {unit}</small><small class="collection-updated">最近更新 {updated}</small></a>' for url,eyebrow,title,desc,count,unit,updated in [
        ('daily.html','01 / DAILY BRIEF','每日简报','捕捉金融、科技与 AI 的每日变化。',len(reports),'期完整简报',last_daily),
        ('papers.html','02 / PAPER NOTES','论文解读','拆解方法、实验与可以复用的启发。',len(papers),'篇论文解读',last_paper),
        ('studies.html','03 / RESEARCH','专题研究','围绕长期问题，积累独立判断。',len(studies),'篇专题研究',last_study)])

    paper_preview=paper_cards(papers[:2])
    preview_empty='<div class="quiet-empty"><span class="empty-mark" aria-hidden="true">◇</span><h3>为值得深读的论文留一页</h3><p>论文解读发布后，这里会展示最新内容。</p><a class="text-link" href="papers.html">进入论文库 ↗</a></div>'
    studies_preview=article_cards(studies[:3]) or '<div class="quiet-empty"><h3>把观察，积累成研究</h3><p>专题文章将独立于每日简报归档。</p></div>'

    body=f'''<main id="home" class="home-page">
<section class="home-intro"><div class="intro-main"><span class="eyebrow">DAILY OBSERVATIONS — 001</span><h1>看见变化，<br>积累判断。</h1><p>用简报捕捉当下，用论文理解方法，<br class="desktop-break">用研究连接更长的时间。</p><div class="intro-actions"><a class="button" href="daily.html">阅读每日简报 <span aria-hidden="true">↗</span></a><a class="text-link" href="papers.html">探索论文库 →</a></div><p class="intro-foot">{intro_foot}</p></div>{latest_panel}</section>
{band}
<section class="archive-section"><div class="section-head"><div><span class="eyebrow">RECENT EDITIONS</span><h2>最近归档</h2></div><a class="text-link" href="daily.html">全部 {len(reports)} 期简报 →</a></div><div class="archive-list">{archive_rows or '<p class="muted">尚无归档。</p>'}</div><div class="topic-links" aria-label="日报栏目">{topic_links}</div></section>
<section class="collection-grid" aria-label="内容分类">{collections}</section>
<section><div class="section-head"><div><span class="eyebrow">READ THE ORIGINAL. THINK FURTHER.</span><h2>最近的论文解读</h2></div><a class="text-link" href="papers.html">全部论文 →</a></div>{'<ul class="paper-grid">'+paper_preview+'</ul>' if papers else preview_empty}</section>
<section><div class="section-head"><div><span class="eyebrow">QUESTIONS WORTH KEEPING</span><h2>持续关注的议题</h2></div><a class="text-link" href="studies.html">全部研究 →</a></div>{studies_preview}</section>
<section class="subscribe-strip"><div><span class="eyebrow">KEEP IN PERSPECTIVE</span><h2>让阅读有迹可循。</h2><p>北京时间 08:00 启动日报分析，完成后归档。订阅包含完整简报与独立文章。</p></div><a class="button" href="feed.xml">订阅 RSS ↗</a></section></main>'''
    (out/'index.html').write_text(shell('首页',body,base))
