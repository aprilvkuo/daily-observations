import json
from html.parser import HTMLParser
from pathlib import Path
import tempfile
import unittest
import xml.etree.ElementTree as ET
from urllib.parse import unquote, urlsplit

from test_pipeline import pipeline, report
from test_articles import article, content


def paper(**changes):
    a = dict(article(), slug='attention-notes', content_type='paper',
             tags=['Transformer', 'AI'], title='Attention 论文解读',
             markdown='## 核心思路\n正文 $x^2$\n\n## 核心思路\n\n```python\nprint(1)\n```\n\n```mermaid\ngraph LR\nA-->B\n```\n\n![示意图](https://example.org/image.png)\n\n$$\na^2+b^2=c^2\n$$\n\n<script>bad()</script>',
             paper={'arxiv_id':'1706.03762', 'title':'Attention Is All You Need',
                    'authors':['Ashish Vaswani', 'Noam Shazeer'], 'published':'2017-06-12',
                    'abstract':'A paper about attention.',
                    'code_url':'https://github.com/example/research'})
    return dict(a, **changes)


class LibraryTests(unittest.TestCase):
    def test_toc_reserves_shell_anchor_and_ignores_fenced_headings(self):
        from reading import render_reading,render_toc
        rendered,outline=render_reading('## main-content\n## main-content\n```text\n## fake\n```')
        anchors=[anchor for _,anchor,_ in outline]
        self.assertEqual(len(anchors),2)
        self.assertEqual(len(set(anchors)),2)
        self.assertNotIn('main-content',anchors)
        self.assertNotIn('fake',render_toc(outline))

    def test_generated_local_links_and_directory_anchors_resolve(self):
        class Links(HTMLParser):
            def __init__(self):
                super().__init__();self.links=[];self.ids=set()
            def handle_starttag(self,tag,attrs):
                attrs=dict(attrs)
                if 'id' in attrs: self.ids.add(attrs['id'])
                for name in ('href','src'):
                    if name in attrs: self.links.append(attrs[name])
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);content.ingest_article(root,paper());pipeline.ingest(root,report())
            pipeline.build(root,'https://example.org/site');out=root/'dist'
            for page in out.rglob('*.html'):
                parser=Links();parser.feed(page.read_text())
                for link in parser.links:
                    url=urlsplit(link)
                    if url.scheme or url.netloc: continue
                    target=(page.parent/unquote(url.path)).resolve() if url.path else page
                    self.assertTrue(target.exists(),f'{page.name}: {link}')
                    if target.suffix=='.html' and url.fragment:
                        dest=Links();dest.feed(target.read_text())
                        self.assertIn(unquote(url.fragment),dest.ids,f'{page.name}: {link}')

    def test_gpt_latex_delimiters_render_without_touching_code(self):
        from reading import render_reading
        rendered,_=render_reading(r'Inline \(x^2\)'+'\n\n'+r'\['+'\n'+r'\frac{a}{b}'+'\n'+r'\]'+'\n\n```text\n'+r'\(literal\)'+'\n```')
        self.assertIn('<span class="math inline">x^2</span>',rendered)
        self.assertIn('<div class="math block">',rendered)
        self.assertIn(r'\(literal\)',rendered)

    def test_optional_metadata_is_validated_and_old_article_remains_valid(self):
        self.assertEqual(content.validate_article(article()), article())
        self.assertEqual(content.validate_article(paper()), paper())
        for changes in [dict(content_type='oops'), dict(tags='AI'), dict(tags=[3]),
                        dict(paper={'arxiv_id':'../escape'}),
                        dict(paper={'authors':'unknown'}),
                        dict(paper={'published':'2026-02-30'}),
                        dict(paper={'code_url':'javascript:alert(1)'}),
                        dict(paper={'pdf_url':'//evil.example/file'}),
                        dict(paper={'abstract':[]})]:
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                content.validate_article(paper(**changes))

    def test_paper_detail_has_metadata_unique_toc_safe_rich_reading_and_raw_downloads(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);a=paper();content.ingest_article(root,a)
            pipeline.build(root,'https://example.org/site')
            out=root/'dist';page=(out/'articles/attention-notes.html').read_text()
            for text in ['1706.03762','Attention Is All You Need','Ashish Vaswani','2017-06-12',
                         'https://arxiv.org/abs/1706.03762','https://arxiv.org/pdf/1706.03762',
                         'https://github.com/example/research','文章目录',
                         'href="#核心思路"','href="#核心思路-2"','class="mermaid"',
                         'class="highlight"','class="math', '<img ', 'loading="lazy"']:
                self.assertIn(text,page)
            self.assertNotIn('<script>bad()',page)
            self.assertEqual((out/'articles/attention-notes.md').read_text(),a['markdown'])
            self.assertEqual(json.loads((out/'articles/attention-notes.json').read_text()),a)
            entries=ET.parse(out/'feed.xml').findall('./channel/item')
            self.assertEqual(len(entries),1)
            self.assertEqual(entries[0].findtext('guid'),'https://example.org/site/articles/attention-notes.html')

    def test_studies_page_groups_by_category_in_fixed_order(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            tech=dict(article(),slug='tech-older',category='technology',date='2026-10-20',generated_at='2026-10-20T10:00:00+08:00',title='科技旧文')
            tech2=dict(article(),slug='tech-newer',category='technology',date='2026-11-02',generated_at='2026-11-02T10:00:00+08:00',title='科技新文')
            for a in (article(),tech,tech2):content.ingest_article(root,a)
            pipeline.ingest(root,report());pipeline.build(root,'https://example.org/site')
            studies=(root/'dist'/'studies.html').read_text()
            rsi=studies.index('id="study-rsi-title"');techh=studies.index('id="study-technology-title"')
            self.assertLess(rsi,techh)
            self.assertNotIn('study-finance',studies);self.assertNotIn('study-notes',studies)
            self.assertIn('href="#study-rsi"',studies);self.assertIn('href="#study-technology"',studies)
            self.assertLess(rsi,studies.index('rsi-research-notes.html'))
            self.assertLess(techh,studies.index('tech-newer.html'))
            self.assertLess(studies.index('tech-newer.html'),studies.index('tech-older.html'))
            index=(root/'dist'/'index.html').read_text()
            self.assertNotIn('study-nav',index)

    def test_series_tag_and_daily_topic_nav(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            content.ingest_article(root,dict(article(),series='年度专栏'))
            content.ingest_article(root,dict(article(),slug='no-series',title='无系列'))
            with self.assertRaises(ValueError):content.validate_article(dict(article(),series=''))
            pipeline.ingest(root,report());pipeline.build(root,'https://example.org/site')
            out=root/'dist';studies=(out/'studies.html').read_text()
            self.assertEqual(studies.count('class="tag tag-series"'),1)
            self.assertIn('<span class="tag tag-series">年度专栏</span>',studies)
            daily=(out/'daily.html').read_text()
            nav=daily[daily.index('aria-label="日报栏目"'):]
            self.assertLess(daily.index('aria-label="日报栏目"'),daily.index('class="report-card"'))
            for slug in pipeline.TOPICS:
                self.assertIn(f'href="topics/{slug}.html"',nav)
                self.assertTrue((out/'topics'/(slug+'.html')).exists())

    def test_collections_are_separate_and_old_routes_and_feed_survive(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);content.ingest_article(root,paper());content.ingest_article(root,article())
            pipeline.ingest(root,report());pipeline.build(root,'https://example.org/site')
            out=root/'dist'
            for route in ['daily.html','compare.html','research.html','notes.html',
                          *['topics/'+key+'.html' for key in pipeline.TOPICS]]:
                self.assertTrue((out/route).exists(),route)
            papers=(out/'papers.html').read_text();studies=(out/'studies.html').read_text()
            self.assertIn('Attention 论文解读',papers)
            self.assertNotIn('rsi-research-notes.html',papers)
            self.assertIn('rsi-research-notes.html',studies)
            self.assertNotIn('attention-notes.html',studies)
            research=(out/'research.html').read_text()
            self.assertIn('rsi-research-notes.html',research)
            self.assertNotIn('attention-notes.html',research)
            self.assertIn('篇相关论文解读',research)
            for name in ['paper-domain-tabs', 'paper-sub-tabs', 'paper-search',
                         'paper-evidence-tabs', 'paper-venue', 'paper-sort', 'paper-view',
                         'paper-method-tags', 'paper-groups', 'paper-results', 'paper-status',
                         'paper-graph-panel', 'paper-graph-canvas', 'paper-graph-inspector']:
                self.assertIn('id="'+name+'"',papers)
            self.assertIn('data-view="graph"', papers)
            self.assertIn('data-graph-layout="brain"', papers)
            self.assertIn('data-graph-layout="mindmap"', papers)
            self.assertIn('src="assets/graph.js"', papers)
            self.assertTrue((out / 'assets/graph.js').exists())
            self.assertEqual(len(ET.parse(out/'feed.xml').findall('./channel/item')),3)
            self.assertEqual(json.loads((out/'data/index.json').read_text())['reports'][0]['date'],report()['date'])

    def test_two_tier_taxonomy_method_tags_and_legacy_track_fallback(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            p1 = paper(
                slug='skill-self-play',
                title='Skill Self-Play 解读',
                tags=['domain:rsi', 'sub:model', 'evidence:A', 'Self-Play', 'Skill Library'],
            )
            p2 = paper(
                slug='legacy-track-paper',
                title='旧格式 Track 论文',
                tags=['track:L2', 'evidence:B', 'Code Evolution'],
            )
            p3 = paper(
                slug='agent-memory-paper',
                title='Agent Memory 论文',
                tags=['domain:agent', 'sub:memory', 'evidence:A', 'Episodic Memory'],
            )
            for item in (p1, p2, p3):
                content.ingest_article(root, item)
            pipeline.build(root, 'https://example.org/site')
            page = (root / 'dist/papers.html').read_text()
            self.assertIn('data-domain="rsi"', page)
            self.assertIn('data-sub="model"', page)
            self.assertIn('data-evidence="A"', page)
            # Legacy track:L2 gracefully falls back to sub:harness and domain:rsi
            self.assertIn('data-sub="harness"', page)
            self.assertIn('data-track="L2"', page)
            # Multi-domain pill rendered when present
            self.assertIn('Agent 系统', page)
            # Structured tags never appear as method filter chips
            self.assertNotIn('data-method="domain:rsi"', page)
            self.assertNotIn('data-method="sub:model"', page)
            self.assertNotIn('data-method="evidence:A"', page)
            self.assertNotIn('data-method="track:L2"', page)
            # Concrete method chips present
            self.assertIn('data-method="Self-Play"', page)
            self.assertIn('data-method="Code Evolution"', page)

    def test_venue_badges_dropdown_and_detail_rendering(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            p_oral = paper(
                slug='iclr-oral-paper',
                date='2026-12-06',
                generated_at='2026-12-06T10:00:00+08:00',
                title='ICLR Oral 论文',
                tags=['domain:rsi', 'sub:model', 'evidence:A', 'venue:ICLR 2026 Oral', 'Self-Play'],
            )
            p_plain = paper(
                slug='iclr-plain-paper',
                date='2026-12-05',
                generated_at='2026-12-05T10:00:00+08:00',
                title='ICLR 普通录用论文',
                tags=['domain:rsi', 'sub:harness', 'evidence:A', 'venue:ICLR 2026', 'Code Evolution'],
            )
            p_ws = paper(
                slug='iclr-ws-paper',
                date='2026-12-04',
                generated_at='2026-12-04T10:00:00+08:00',
                title='ICLR RSI Workshop 论文',
                tags=['domain:rsi', 'sub:verifier', 'evidence:B', 'venue:ICLR 2026 RSI Workshop Oral', 'Bandit'],
            )
            p_preprint = paper(
                slug='preprint-paper',
                date='2026-12-03',
                generated_at='2026-12-03T10:00:00+08:00',
                title='纯预印本论文',
                tags=['domain:ai', 'sub:reasoning', 'evidence:B', 'GRPO'],
            )
            for item in (p_oral, p_plain, p_ws, p_preprint):
                content.ingest_article(root, item)
            pipeline.build(root, 'https://example.org/site')
            out = root / 'dist'

            papers_html = (out / 'papers.html').read_text()
            self.assertIn('id="paper-venue"', papers_html)
            self.assertIn('<option value="__any__">仅看顶会 (3)</option>', papers_html)
            self.assertIn('<option value="ICLR 2026">ICLR 2026 (2)</option>', papers_html)
            self.assertIn('<option value="ICLR 2026 RSI Workshop">ICLR 2026 RSI Workshop (1)</option>', papers_html)
            self.assertIn('data-venue="ICLR 2026 Oral"', papers_html)
            self.assertIn('data-venue-group="ICLR 2026"', papers_html)
            self.assertIn('data-venue-filter="ICLR 2026"', papers_html)
            self.assertIn('badge-venue is-award', papers_html)
            # venue:* must never leak into concrete method filter chips
            self.assertNotIn('data-method="venue:ICLR 2026 Oral"', papers_html)
            self.assertNotIn('data-method="ICLR 2026 Oral"', papers_html)

            detail_html = (out / 'articles/iclr-oral-paper.html').read_text()
            self.assertIn('class="tag tag-venue is-award"', detail_html)
            self.assertIn('href="../papers.html?venue=ICLR%202026"', detail_html)
            self.assertIn('>ICLR 2026 Oral</a>', detail_html)
            self.assertIn('<dt>发表会议</dt><dd>ICLR 2026 Oral</dd>', detail_html)
            self.assertNotIn('>venue:ICLR 2026 Oral<', detail_html)

    def test_empty_collection_has_no_fabricated_papers(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);pipeline.build(root,'https://example.org')
            page=(root/'dist/papers.html').read_text()
            self.assertIn('尚无论文解读',page)
            self.assertEqual(json.loads((root/'dist/data/articles.json').read_text()),[])

    def test_paper_scorecard_badges_and_sort_controls(self):
        def make_rec(total, tier, deductions=None):
            return {
                'total': total,
                'max': 100,
                'tier': tier,
                'objective_score': min(50, total // 2),
                'rubric_score': total - min(50, total // 2),
                'breakdown': {
                    'reproducibility': {'score': 15, 'max': 20, 'reason': '官方开源代码'},
                    'credibility': {'score': 14, 'max': 20, 'reason': '公开基准验证'},
                    'community': {'score': 8, 'max': 10, 'reason': '多平台交叉'},
                    'novelty': {'score': 16, 'max': 20, 'reason': '方法增量清晰'},
                    'rigor': {'score': 12, 'max': 15, 'reason': '消融实验较完整'},
                    'practicality': {'score': 12, 'max': 15, 'reason': '模块可直接复用'},
                },
                'deductions': deductions or [],
            }

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            p_high = paper(
                slug='paper-high',
                date='2026-12-05',
                generated_at='2026-12-05T10:00:00+08:00',
                title='高分论文',
                tags=['domain:rsi', 'sub:model', 'evidence:A', 'Self-Play'],
                recommendation=make_rec(88, '强烈推荐（必读）', ['示例封顶提醒']),
            )
            p_mid = paper(
                slug='paper-mid',
                date='2026-12-06',
                generated_at='2026-12-06T09:00:00+08:00',
                title='中分最新论文',
                tags=['domain:rsi', 'sub:harness', 'evidence:B', 'Code Evolution'],
                recommendation=make_rec(74, '值得精读'),
            )
            p_low = paper(
                slug='paper-low',
                date='2026-12-06',
                generated_at='2026-12-06T08:00:00+08:00',
                title='低分同日论文',
                tags=['domain:rsi', 'sub:harness', 'evidence:C', 'Bandit'],
                recommendation=make_rec(52, '谨慎参考'),
            )
            p_inline = paper(
                slug='paper-inline',
                date='2026-12-04',
                generated_at='2026-12-04T08:00:00+08:00',
                title='自带评分卡正文论文',
                markdown='# 标题\n\n> **推荐评分：80 / 100 · 值得精读**\n\n正文内容',
                recommendation=make_rec(80, '值得精读'),
            )
            for item in (p_high, p_mid, p_low, p_inline):
                content.ingest_article(root, item)
            pipeline.build(root, 'https://example.org/site')
            out = root / 'dist'

            # Article detail page renders native 6-dim scorecard + deductions once
            high_html = (out / 'articles/paper-high.html').read_text()
            self.assertIn('class="paper-scorecard score-high"', high_html)
            self.assertIn('88<small> / 100</small>', high_html)
            self.assertIn('强烈推荐（必读）', high_html)
            self.assertIn('可复现与工程落地', high_html)
            self.assertIn('实用与长期启发', high_html)
            self.assertIn('示例封顶提醒', high_html)

            # Inline scorecard in markdown suppresses duplicate native scorecard
            inline_html = (out / 'articles/paper-inline.html').read_text()
            self.assertNotIn('class="paper-scorecard', inline_html)

            # papers.html renders score badges, sort select options, and default date-desc -> score-desc order
            papers_html = (out / 'papers.html').read_text()
            self.assertIn('badge-score score-high', papers_html)
            self.assertIn('88 分', papers_html)
            self.assertIn('badge-score score-mid', papers_html)
            self.assertIn('74 分', papers_html)
            self.assertIn('badge-score score-low', papers_html)
            self.assertIn('52 分', papers_html)
            self.assertIn('data-score="88"', papers_html)
            self.assertIn('<option value="desc" selected>最新在前</option>', papers_html)
            self.assertIn('<option value="score_desc">推荐分高→低</option>', papers_html)
            self.assertIn('<option value="asc">最早在前</option>', papers_html)
            # Same day (2026-12-06): 74-pt paper-mid must precede 52-pt paper-low, both ahead of 2026-12-05 paper-high
            self.assertLess(papers_html.index('data-slug="paper-mid"'), papers_html.index('data-slug="paper-low"'))
            self.assertLess(papers_html.index('data-slug="paper-low"'), papers_html.index('data-slug="paper-high"'))

    def test_image_urls_cannot_execute_script(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            content.ingest_article(root,paper(markdown='![bad](javascript:alert)\n<img src=x onerror=alert(1)>'))
            pipeline.build(root,'https://example.org')
            page=(root/'dist/articles/attention-notes.html').read_text()
            self.assertNotIn('src="javascript:',page)
            self.assertNotIn('<img src=x',page)

    def test_cockpit_home_renders_metrics_bento_interleaved_stream_ledger_and_rss(self):
        import radar as radar_mod
        from test_radar import sample_radar

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            # Ingest 10 reports so ledger shows reports[1:9] (8 rows)
            for day_idx in range(1, 11):
                day = f'2026-12-{day_idx:02d}'
                r = report(day)
                r['title'] = f'每日观察｜{day}'
                r['generated_at'] = f'{day}T08:06:00+08:00'
                r['markdown'] = (
                    f'# {r["title"]}\n\n'
                    '## 今日总览\n'
                    '### 1. 第一条核心焦点\n内容一\n'
                    '### 2. 第二条核心焦点\n内容二\n'
                    '### 3. 第三条核心焦点\n内容三\n'
                    '### 4. 第四条核心焦点\n内容四\n'
                    '## 金融与市场\n金融\n## 科技与产业\n科技\n## AI与RSI\n研究\n## 风险与行动\n行动\n'
                )
                pipeline.ingest(root, r)

            # Ingest 5 papers and 2 studies
            for idx in range(5):
                day = f'2026-12-{10 - idx:02d}'
                content.ingest_article(
                    root,
                    paper(
                        slug=f'paper-stream-{idx}',
                        date=day,
                        generated_at=f'{day}T10:00:00+08:00',
                        title=f'测试论文解读 {idx}',
                        tags=['domain:agent', 'sub:harness', 'evidence:A', 'Code Evolution'],
                        recommendation={'total': 80 - idx, 'max': 100, 'tier': '值得精读'},
                    ),
                )
            for idx in range(2):
                content.ingest_article(
                    root,
                    dict(
                        article(),
                        slug=f'roadmap-study-{idx}',
                        date='2026-12-09',
                        generated_at=f'2026-12-09T1{idx}:00:00+08:00',
                        title=f'2026 年度路线图 {idx}',
                        series='年度专栏',
                    ),
                )

            # Ingest 5 radar items
            for idx in range(5):
                day = f'2026-12-{10 - idx:02d}'
                radar_mod.ingest_radar(
                    root,
                    sample_radar(
                        slug=f'radar-stream-{idx}',
                        date=day,
                        generated_at=f'{day}T09:00:00+08:00',
                        score=90 - idx,
                        title=f'新方向信号 {idx}',
                        short_label=f'方向{idx}',
                    ),
                )

            pipeline.build(root, 'https://daily.egguo.com')
            out = root / 'dist'
            home = (out / 'index.html').read_text(encoding='utf-8')

            # Theme color meta & system theme preservation + compact 52px header
            self.assertIn('content="#f6f5f0" media="(prefers-color-scheme: light)"', home)
            self.assertIn('content="#161419" media="(prefers-color-scheme: dark)"', home)
            self.assertIn('daily-observations-theme', home)
            self.assertIn('prefers-color-scheme: dark', home)
            self.assertIn('data-route="index.html"', home)
            self.assertIn('class="brand-badge"', home)

            # 32px metrics pill strip
            for token in (
                '08:06 已更新',
                '10 期简报',
                '2026-12-01 — 2026-12-10',
                '论文 5',
                '新方向 5',
                '专题 2',
            ):
                self.assertIn(token, home)

            # Focus card with 4 points & all 5 topic links
            self.assertIn('EDITION · 2026-12-10', home)
            self.assertIn('5 栏目 · 完整正文', home)
            self.assertIn('第一条核心焦点', home)
            self.assertIn('第四条核心焦点', home)
            self.assertIn('打开全文', home)
            self.assertIn('查看往期', home)
            for slug in pipeline.TOPICS:
                self.assertIn(f'href="topics/{slug}.html"', home)

            # Interleaved stream: 2 radar + 2 paper visible in "all", plus 2 hidden radar + 2 hidden paper
            self.assertEqual(home.count('data-stream-all="true"'), 4)
            self.assertEqual(home.count('data-stream-kind="radar"'), 4)
            self.assertEqual(home.count('data-stream-kind="paper"'), 4)
            self.assertIn('role="tablist"', home)
            self.assertIn('data-stream-tab="all"', home)
            self.assertIn('data-stream-tab="paper"', home)
            self.assertIn('data-stream-tab="radar"', home)
            # Check exact alternating order of initial 4 cards: radar-0 -> paper-0 -> radar-1 -> paper-1
            r0 = home.index('href="radar.html#card-radar-stream-0"')
            p0 = home.index('href="articles/paper-stream-0.html"')
            r1 = home.index('href="radar.html#card-radar-stream-1"')
            p1 = home.index('href="articles/paper-stream-1.html"')
            self.assertTrue(r0 < p0 < r1 < p1)

            # Archive ledger shows 8 prior reports (reports[1:9])
            self.assertEqual(home.count('class="cockpit-ledger-row"'), 8)
            self.assertIn('href="reports/2026-12-09.html"', home)
            self.assertIn('href="reports/2026-12-02.html"', home)
            self.assertNotIn('href="reports/2026-12-01.html"', home)

            # Roadmaps + compact 5-channel RSS strip
            self.assertIn('2026–2027 年度路线图', home)
            self.assertIn('2026 年度路线图 0', home)
            for feed_name in ('feed.xml', 'feed-daily.xml', 'feed-papers.xml', 'feed-radar.xml', 'feed-studies.xml'):
                self.assertIn(f'href="{feed_name}"', home)
            self.assertIn('08:00 自动归档', home)

    def test_cockpit_home_handles_empty_radar_empty_reports_and_legacy_call(self):
        import library as library_mod

        # Case 1: completely empty site (no reports, no papers, no radar)
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            pipeline.build(root, 'https://example.org')
            home = (root / 'dist/index.html').read_text(encoding='utf-8')
            self.assertIn('每日 08:00', home)
            self.assertIn('新方向 0', home)
            self.assertIn('论文 0', home)
            self.assertNotIn('等待首篇独立文章', home)
            for slug in pipeline.TOPICS:
                self.assertIn(f'href="topics/{slug}.html"', home)

        # Case 2: papers exist, radar_items empty -> all-tab falls back gracefully to papers
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for idx in range(3):
                content.ingest_article(
                    root,
                    paper(
                        slug=f'only-paper-{idx}',
                        date=f'2026-12-0{idx + 1}',
                        generated_at=f'2026-12-0{idx + 1}T10:00:00+08:00',
                        title=f'仅论文 {idx}',
                    ),
                )
            pipeline.build(root, 'https://example.org')
            home = (root / 'dist/index.html').read_text(encoding='utf-8')
            self.assertEqual(home.count('data-stream-all="true"'), 3)
            self.assertEqual(home.count('data-stream-kind="radar"'), 0)
            self.assertNotIn('等待首篇独立文章', home)

        # Case 3: direct legacy call to build_library without radar_items kwarg stays compatible
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp)
            library_mod.build_library(out, 'https://example.org', [], [], pipeline.shell, pipeline.TOPICS)
            self.assertTrue((out / 'index.html').exists())
            self.assertIn('新方向 0', (out / 'index.html').read_text(encoding='utf-8'))


if __name__=='__main__': unittest.main()
