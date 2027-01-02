from datetime import date as date_cls, timedelta
from email.utils import parsedate_to_datetime
import html
import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET

sys.path.insert(0, str(Path(__file__).parents[1] / 'scripts'))
import content as content_mod

SPEC = importlib.util.spec_from_file_location('pipeline', Path(__file__).parents[1] / 'scripts/pipeline.py')
pipeline = importlib.util.module_from_spec(SPEC) if SPEC else None
if SPEC and SPEC.loader and SPEC.origin and Path(SPEC.origin).exists():
    SPEC.loader.exec_module(pipeline)

def report(date='2026-10-25'):
    return {'schema_version':1,'date':date,'title':'三市场完整日报','report_type':'full_daily',
            'timezone':'Asia/Shanghai','generated_at':date+'T08:30:00+08:00',
            'markdown':'# 完整日报\n<script>alert(1)</script>\n正文 & 历史',
            'top10':[{'market':'US','symbol':'TEST','name':'测试标的','rank':1}],
            'source':{'producer':'fixture'}}

class PipelineTests(unittest.TestCase):
    def test_pipeline_exists(self):
        self.assertTrue(hasattr(pipeline, 'ingest'), 'report pipeline not implemented')

    def test_archive_is_idempotent_and_conflicts_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            self.assertTrue(pipeline.ingest(root, report()))
            self.assertFalse(pipeline.ingest(root, report()))
            revised=report(); revised['markdown']+=' changed'
            with self.assertRaises(ValueError): pipeline.ingest(root, revised)
            self.assertEqual((root/'reports/2026/10/2026-10-25.md').read_text(),report()['markdown'])

    def test_validation_rejects_partial_dates_duplicates(self):
        for key,value in [('date','../../escape'),('date','2026-02-30'),('report_type','summary'),('markdown',''),('timezone','UTC')]:
            bad=report();bad[key]=value
            with self.subTest(key=key,value=value),self.assertRaises(ValueError):pipeline.validate(bad)
        bad=report();bad['top10']*=2
        with self.assertRaises(ValueError):pipeline.validate(bad)

    def test_build_full_rss_safe_report_and_comparison(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            prior=report('2026-10-24');prior['top10'][0]['rank']=3
            pipeline.ingest(root,prior);pipeline.ingest(root,report())
            pipeline.build(root,'https://example.org/investment-report')
            out=root/'dist'
            feed=ET.parse(out/'feed.xml')
            self.assertEqual(len(feed.findall('./channel/item')),2)
            first_desc=feed.findtext('./channel/item/description')
            self.assertNotIn('<pre style="white-space:pre-wrap">',first_desc)
            self.assertNotIn('# 完整日报',first_desc)
            self.assertIn('<h2 id="完整日报">完整日报</h2>',first_desc)
            self.assertIn('正文 &amp; 历史',first_desc)
            self.assertIn('&lt;script&gt;alert(1)&lt;/script&gt;',first_desc)
            self.assertNotIn('<script>alert(1)',first_desc)
            self.assertIn('在网页阅读完整日报 ↗',first_desc)
            self.assertIn('https://example.org/investment-report/reports/2026-10-25.html',feed.findtext('./channel/item/link'))
            page=(out/'reports/2026-10-25.html').read_text()
            self.assertNotIn('<script>alert',page)
            self.assertIn('&lt;script&gt;',page)
            data=json.loads((out/'data/index.json').read_text())
            self.assertEqual(data['reports'][0]['top10'][0]['rank_change'],2)
            self.assertEqual(data['reports'][0]['previous_date'],'2026-10-24')
            self.assertTrue((out/'reports/2026/10/2026-10-25.json').exists())

    def test_missing_top10_does_not_imply_entries_or_exits(self):
        for old_missing,new_missing in [(False,True),(True,False),(True,True)]:
            with self.subTest(old_missing=old_missing,new_missing=new_missing),tempfile.TemporaryDirectory() as tmp:
                root=Path(tmp);old=report('2026-10-24');new=report()
                if old_missing: old['top10']=[]
                if new_missing: new['top10']=[]
                pipeline.ingest(root,old);pipeline.ingest(root,new);pipeline.build(root,'https://example.org')
                row=json.loads((root/'dist/data/index.json').read_text())['reports'][0]
                self.assertFalse(row['comparison_available'])
                self.assertEqual(row['exited'],[])
                for entry in row['top10']: self.assertEqual(entry['status'],'no_baseline')

    def test_unified_sections_share_one_canonical_report_and_rss_item(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);r=report()
            r['markdown']='# 每日观察日报\n\n## 今日总览\n今日概述\n\n## 金融与市场\n金融正文\n\n## 科技与产业\n科技正文\n\n## AI与RSI\n研究正文\n\n## 风险与行动\n行动正文'
            pipeline.ingest(root,r);pipeline.build(root,'https://example.org')
            self.assertEqual((root/'reports/2026/10/2026-10-25.md').read_text(),r['markdown'])
            self.assertEqual(len(ET.parse(root/'dist/feed.xml').findall('./channel/item')),1)
            for slug,text in [('finance','金融正文'),('technology','科技正文'),('ai-rsi','研究正文')]:
                page=(root/'dist/topics'/f'{slug}.html').read_text()
                self.assertIn(text,page)
                self.assertIn(f'../reports/2026-10-25.html#{slug}',page)
            self.assertIn('每日观察',(root/'dist/index.html').read_text())
            data=json.loads((root/'dist/data/index.json').read_text())
            self.assertEqual(len(data['reports'][0]['sections']),5)

    def test_code_fences_do_not_create_false_topics(self):
        cases=[('~~~markdown','~~~'),('   ```python','   ```'),('````markdown','````')]
        for start,end in cases:
            with self.subTest(start=start):
                inner='```\n' if start.strip().startswith(('~~~~','````','~~~')) else ''
                body='## 金融与市场\n金融\n'+start+'\n'+inner+'## AI与RSI\n示例\n'+inner+end+'\n仍属金融\n## 科技与产业\n技术'
                parts=pipeline.sections(body)
                self.assertEqual([p['id'] for p in parts],['finance','technology'])
                self.assertIn('仍属金融',parts[0]['markdown'])

    def test_section_links_resolve_from_canonical_and_topic_pages(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);r=report();r['markdown']='## 金融与市场\n[查看AI栏目](#ai-rsi)\n## AI与RSI\n研究'
            pipeline.ingest(root,r);pipeline.build(root,'https://example.org')
            self.assertIn('href="#ai-rsi"',(root/'dist/reports/2026-10-25.html').read_text())
            self.assertIn('href="../reports/2026-10-25.html#ai-rsi"',(root/'dist/topics/finance.html').read_text())
            self.assertNotIn('href="javascript:',pipeline.markdown('[危险](javascript:alert)'))

    def test_empty_site_has_no_fake_reports(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);pipeline.build(root,'https://example.org')
            self.assertEqual(json.loads((root/'dist/data/index.json').read_text())['reports'],[])
            self.assertEqual(ET.parse(root/'dist/feed.xml').findall('./channel/item'),[])
            for fname in ('feed.xml', 'feed-daily.xml', 'feed-papers.xml', 'feed-studies.xml'):
                self.assertEqual(ET.parse(root/'dist'/fname).findall('./channel/item'), [])

    def test_four_rss_channels_structure_filtering_and_paper_enrichment(self):
        atom_ns = '{http://www.w3.org/2005/Atom}'
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            pipeline.ingest(root, report('2026-10-25'))
            scored_venue_paper = {
                'schema_version': 1,
                'slug': 'xvla-soft-prompt',
                'category': 'rsi',
                'content_type': 'paper',
                'date': '2026-10-25',
                'generated_at': '2026-10-25T10:00:00+08:00',
                'title': 'X-VLA：用软提示统一跨本体 VLA 训练',
                'summary': '跨本体软提示统一训练',
                'tags': ['domain:embodied', 'sub:vla', 'venue:ICLR 2026', 'evidence:A', 'Soft Prompt', 'Cross-Embodiment'],
                'recommendation': {'total': 85, 'max': 100, 'tier': '强烈推荐（必读）'},
                'markdown': '## 核心方法\n通过软提示对齐多本体动作空间。[相关论文](other-paper.html) <script>x()</script>',
                'source': {'producer': 'fixture'},
            }
            scored_only_paper = {
                'schema_version': 1,
                'slug': 'plain-scored-paper',
                'category': 'rsi',
                'content_type': 'paper',
                'date': '2026-10-25',
                'generated_at': '2026-10-25T09:30:00+08:00',
                'title': '无顶会论文标题',
                'summary': '无顶会',
                'tags': ['domain:rsi', 'sub:model', 'Self-Play'],
                'recommendation': {'total': 74, 'max': 100, 'tier': '值得精读'},
                'markdown': '## 摘要\n纯评分论文正文',
                'source': {'producer': 'fixture'},
            }
            unscored_paper = {
                'schema_version': 1,
                'slug': 'unscored-paper',
                'category': 'rsi',
                'content_type': 'paper',
                'date': '2026-10-25',
                'generated_at': '2026-10-25T09:00:00+08:00',
                'title': '无评分论文原标题',
                'summary': '无评分',
                'tags': ['domain:agent', 'sub:harness'],
                'markdown': '## 正文\n无评分正文',
                'source': {'producer': 'fixture'},
            }
            study = {
                'schema_version': 1,
                'slug': 'roadmap-2026-rsi',
                'category': 'rsi',
                'content_type': 'research',
                'date': '2026-10-25',
                'generated_at': '2026-10-25T11:00:00+08:00',
                'title': '2026 RSI 年度演进专栏',
                'summary': '年度路线图',
                'tags': ['roadmap'],
                'markdown': '## 演进\n参考 [论文库](../papers.html?domain=rsi) 与 [X-VLA](xvla-soft-prompt.html)。',
                'source': {'producer': 'fixture'},
            }
            for art in (scored_venue_paper, scored_only_paper, unscored_paper, study):
                content_mod.ingest_article(root, art)

            base = 'https://example.org/site'
            pipeline.build(root, base)
            out = root / 'dist'

            expected_channels = {
                'feed.xml': ('每日观察 · 金融 / 科技 / AI', f'{base}/feed.xml', 5),
                'feed-daily.xml': ('每日观察 · 每日简报', f'{base}/feed-daily.xml', 1),
                'feed-papers.xml': ('每日观察 · 论文解读', f'{base}/feed-papers.xml', 3),
                'feed-studies.xml': ('每日观察 · 专题研究与年度专栏', f'{base}/feed-studies.xml', 1),
            }
            for fname, (ch_title, self_href, count) in expected_channels.items():
                xml_root = ET.fromstring((out / fname).read_bytes())
                self.assertEqual(xml_root.tag, 'rss')
                self.assertEqual(xml_root.attrib.get('version'), '2.0')
                ch = xml_root.find('channel')
                self.assertEqual(ch.findtext('title'), ch_title)
                atom_link = ch.find(f'{atom_ns}link')
                self.assertIsNotNone(atom_link)
                self.assertEqual(atom_link.attrib.get('rel'), 'self')
                self.assertEqual(atom_link.attrib.get('href'), self_href)
                self.assertEqual(atom_link.attrib.get('type'), 'application/rss+xml')
                items = ch.findall('item')
                self.assertEqual(len(items), count, fname)
                guids = [it.findtext('guid') for it in items]
                self.assertEqual(len(guids), len(set(guids)))
                for it in items:
                    self.assertIsNotNone(parsedate_to_datetime(it.findtext('pubDate')))

            # feed-daily.xml only contains reports
            daily_items = ET.parse(out / 'feed-daily.xml').findall('./channel/item')
            self.assertEqual([it.findtext('link') for it in daily_items], [f'{base}/reports/2026-10-25.html'])
            daily_desc = daily_items[0].findtext('description')
            self.assertNotIn('<pre style="white-space:pre-wrap">', daily_desc)
            self.assertIn('在网页阅读完整日报 ↗', daily_desc)
            self.assertIn('<h2 id="完整日报">完整日报</h2>', daily_desc)

            # feed-papers.xml only contains papers with formatted title prefixes and rich meta header
            paper_items = ET.parse(out / 'feed-papers.xml').findall('./channel/item')
            self.assertEqual(
                [it.findtext('title') for it in paper_items],
                [
                    '[85分 · ICLR 2026] X-VLA：用软提示统一跨本体 VLA 训练',
                    '[74分] 无顶会论文标题',
                    '无评分论文原标题',
                ],
            )
            top_desc = paper_items[0].findtext('description')
            for token in (
                '推荐评分：85/100（强烈推荐（必读））',
                '具身智能 / VLA',
                '顶会：ICLR 2026',
                'Soft Prompt',
                '在网页查看 6 维评分卡与动态图谱 ↗',
                f'{base}/articles/other-paper.html',
                '&lt;script&gt;x()&lt;/script&gt;',
            ):
                self.assertIn(token, top_desc)
            self.assertNotIn('<script>x()', top_desc)

            # feed-studies.xml only contains non-paper studies with absolutized relative links
            study_items = ET.parse(out / 'feed-studies.xml').findall('./channel/item')
            self.assertEqual([it.findtext('link') for it in study_items], [f'{base}/articles/roadmap-2026-rsi.html'])
            study_desc = study_items[0].findtext('description')
            self.assertIn(f'{base}/papers.html?domain=rsi', study_desc)
            self.assertIn(f'{base}/articles/xvla-soft-prompt.html', study_desc)

    def test_rss_channel_item_limits_truncate_to_latest(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            start = date_cls(2026, 9, 1)
            for i in range(35):
                day = (start + timedelta(days=i)).isoformat()
                r = report(day)
                r['title'] = f'日报-{i:02d}'
                r['generated_at'] = f'{day}T08:00:00+08:00'
                pipeline.ingest(root, r)
            for i in range(46):
                day = (start + timedelta(days=i % 25)).isoformat()
                hour = 9 + (i // 25)
                minute = i % 60
                p = {
                    'schema_version': 1,
                    'slug': f'paper-{i:02d}',
                    'category': 'rsi',
                    'content_type': 'paper',
                    'date': day,
                    'generated_at': f'{day}T{hour:02d}:{minute:02d}:00+08:00',
                    'title': f'论文-{i:02d}',
                    'summary': '测试',
                    'tags': ['domain:rsi', 'sub:model'],
                    'recommendation': {'total': 80, 'max': 100},
                    'markdown': f'## 论文 {i:02d}\n内容',
                    'source': {'producer': 'fixture'},
                }
                content_mod.ingest_article(root, p)
            for i in range(33):
                day = (start + timedelta(days=i)).isoformat()
                s = {
                    'schema_version': 1,
                    'slug': f'study-{i:02d}',
                    'category': 'rsi',
                    'content_type': 'research',
                    'date': day,
                    'generated_at': f'{day}T15:00:00+08:00',
                    'title': f'专题-{i:02d}',
                    'summary': '专题摘要',
                    'markdown': f'## 专题 {i:02d}\n内容',
                    'source': {'producer': 'fixture'},
                }
                content_mod.ingest_article(root, s)

            pipeline.build(root, 'https://example.org')
            out = root / 'dist'

            all_items = ET.parse(out / 'feed.xml').findall('./channel/item')
            daily_items = ET.parse(out / 'feed-daily.xml').findall('./channel/item')
            paper_items = ET.parse(out / 'feed-papers.xml').findall('./channel/item')
            study_items = ET.parse(out / 'feed-studies.xml').findall('./channel/item')

            self.assertEqual(len(all_items), 40)
            self.assertEqual(len(daily_items), 30)
            self.assertEqual(len(paper_items), 40)
            self.assertEqual(len(study_items), 30)

            # Confirm newest items are retained and oldest truncated
            daily_titles = [it.findtext('title') for it in daily_items]
            self.assertEqual(daily_titles[0], '日报-34')
            self.assertNotIn('日报-00', daily_titles)

            study_titles = [it.findtext('title') for it in study_items]
            self.assertEqual(study_titles[0], '专题-32')
            self.assertNotIn('专题-00', study_titles)

            paper_links = [it.findtext('link') for it in paper_items]
            self.assertIn('https://example.org/articles/paper-45.html', paper_links)
            self.assertNotIn('https://example.org/articles/paper-00.html', paper_links)

            # Confirm descending chronological order in all feeds
            for items in (all_items, daily_items, paper_items, study_items):
                dts = [parsedate_to_datetime(it.findtext('pubDate')) for it in items]
                self.assertEqual(dts, sorted(dts, reverse=True))

    def test_html_head_rss_autodiscovery_and_footer_links_across_depths(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            r = report('2026-10-25')
            r['markdown'] = '## AI与RSI\n研究正文'
            pipeline.ingest(root, r)
            content_mod.ingest_article(
                root,
                {
                    'schema_version': 1,
                    'slug': 'paper-a',
                    'category': 'rsi',
                    'content_type': 'paper',
                    'date': '2026-10-25',
                    'generated_at': '2026-10-25T10:00:00+08:00',
                    'title': '测试论文 A',
                    'summary': '测试',
                    'markdown': '## 正文\n内容',
                    'source': {'producer': 'fixture'},
                },
            )
            base = 'https://example.org'
            pipeline.build(root, base)
            out = root / 'dist'

            root_pages = ['index.html', 'daily.html', 'papers.html', 'studies.html']
            sub_pages = ['reports/2026-10-25.html', 'articles/paper-a.html', 'topics/ai-rsi.html']
            expected_head_links = [
                f'<link rel="alternate" type="application/rss+xml" title="每日观察（全站最新）" href="{base}/feed.xml">',
                f'<link rel="alternate" type="application/rss+xml" title="每日观察 · 每日简报" href="{base}/feed-daily.xml">',
                f'<link rel="alternate" type="application/rss+xml" title="每日观察 · 论文解读" href="{base}/feed-papers.xml">',
                f'<link rel="alternate" type="application/rss+xml" title="每日观察 · 专题研究与年度专栏" href="{base}/feed-studies.xml">',
            ]
            for rel_page in root_pages + sub_pages:
                text = (out / rel_page).read_text()
                for tag in expected_head_links:
                    self.assertIn(tag, text, rel_page)
                prefix = '../' if '/' in rel_page else ''
                for feed_file in ('feed.xml', 'feed-daily.xml', 'feed-papers.xml', 'feed-studies.xml'):
                    href = f'href="{prefix}{feed_file}"'
                    self.assertIn(href, text, f'{rel_page} missing {href}')
                    resolved = ((out / rel_page).parent / f'{prefix}{feed_file}').resolve()
                    self.assertTrue(resolved.exists(), f'{rel_page} -> {resolved}')

    def test_daily_and_all_feeds_render_semantic_html_and_clean_mermaid(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            rich_daily = report('2026-10-26')
            rich_daily['title'] = '每日观察｜2026-10-26'
            rich_daily['generated_at'] = '2026-10-26T08:00:00+08:00'
            rich_daily['markdown'] = (
                '# 每日观察｜2026-10-26\n\n'
                '## 今日总览\n\n'
                '### 重点事件\n'
                '包含 **加粗**、*斜体*、`行内代码` 与 [外部链接](https://example.com/news) '
                '及 [站内论文](../articles/roadmap-2026-rsi.html)。\n\n'
                '- 列表项一\n'
                '- 列表项二\n\n'
                '> 引用判断：保持独立核验。\n\n'
                '| 指标 | 数值 |\n'
                '| --- | --- |\n'
                '| BTC | $41,000 |\n\n'
                '```python\nprint("ok")\n```\n\n'
                '<script>bad()</script>\n'
            )
            pipeline.ingest(root, rich_daily)
            content_mod.ingest_article(
                root,
                {
                    'schema_version': 1,
                    'slug': 'roadmap-2026-rsi',
                    'category': 'rsi',
                    'content_type': 'research',
                    'date': '2026-10-25',
                    'generated_at': '2026-10-25T12:00:00+08:00',
                    'title': '2026 RSI 年度演进专栏',
                    'summary': '年度路线图',
                    'tags': ['roadmap'],
                    'markdown': '## 演进图\n```mermaid\nflowchart TD\n  A["H1"] --> B["H2"]\n```\n',
                    'source': {'producer': 'fixture'},
                },
            )
            base = 'https://brief.egguo.com'
            pipeline.build(root, base)
            out = root / 'dist'

            for fname in ('feed.xml', 'feed-daily.xml', 'feed-papers.xml', 'feed-studies.xml'):
                xml_root = ET.fromstring((out / fname).read_bytes())
                self.assertEqual(xml_root.tag, 'rss')
                self.assertEqual(xml_root.attrib.get('version'), '2.0')
                for item in xml_root.findall('./channel/item'):
                    desc = item.findtext('description') or ''
                    self.assertNotIn('<pre style="white-space:pre-wrap">', desc, fname)
                    self.assertNotIn('<pre class="mermaid">', desc, fname)

            daily_descs = [
                ET.parse(out / 'feed-daily.xml').findtext('./channel/item/description'),
                ET.parse(out / 'feed.xml').findtext('./channel/item/description'),
            ]
            for desc in daily_descs:
                self.assertNotIn('<pre style="white-space:pre-wrap">', desc)
                self.assertNotIn('## 今日总览', desc)
                self.assertNotIn('### 重点事件', desc)
                self.assertNotIn('<script>bad()', desc)
                for token in (
                    '在网页阅读完整日报 ↗',
                    f'href="{base}/reports/2026-10-26.html"',
                    '<h2 id="今日总览">今日总览</h2>',
                    '<h3 id="重点事件">重点事件</h3>',
                    '<p>',
                    '<strong>加粗</strong>',
                    '<em>斜体</em>',
                    '<code>行内代码</code>',
                    '<a href="https://example.com/news">外部链接</a>',
                    f'<a href="{base}/articles/roadmap-2026-rsi.html">站内论文</a>',
                    '<ul>',
                    '<li>列表项一</li>',
                    '<blockquote>',
                    '<table>',
                    '<td>$41,000</td>',
                    '&lt;script&gt;bad()&lt;/script&gt;',
                ):
                    self.assertIn(token, desc)

            study_desc = ET.parse(out / 'feed-studies.xml').findtext('./channel/item/description')
            self.assertIn('<svg ', study_desc)
            self.assertIn('fill="#ffffff"', study_desc)
            self.assertNotIn('流程图（Mermaid 源码', study_desc)
            self.assertNotIn('<pre class="mermaid">', study_desc)
            self.assertIn(f'{base}/articles/roadmap-2026-rsi.html', study_desc)

if __name__=='__main__': unittest.main()
