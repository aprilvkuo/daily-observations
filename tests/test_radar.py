from datetime import date as date_cls, timedelta
from email.utils import parsedate_to_datetime
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET

ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import pipeline as pipeline_mod
import radar as radar_mod


def sample_radar(**overrides):
    item = {
        'schema_version': 1,
        'slug': 'async-sandbox-agents',
        'date': '2026-12-08',
        'generated_at': '2026-12-08T10:30:00+08:00',
        'board': 'products',
        'track': 'Coding 与软件工程',
        'stage': 'scale',
        'score': 88,
        'coords': {'maturity': 82, 'research': 80},
        'title': '后台异步 Coding Agent 与沙箱并行编排',
        'short_label': '异步 Coding',
        'summary': '从 IDE 内单线程副驾驶转向并行派发多个隔离沙箱修单，人类只做验收。',
        'signals': 'Show HN 热议 · GitHub 高增速仓库 · 一线工程复盘',
        'sources': [
            {
                'name': 'GitHub',
                'url': 'https://github.com/example/async-agent',
                'title': 'Async Agent Sandbox Runner',
            },
            {
                'name': 'HN',
                'url': 'https://news.ycombinator.com/item?id=123456',
                'title': 'Show HN: Parallel Worktree Agent',
            },
        ],
        'product_insight': {
            'highlight': '秒级 worktree 快照配合结构化 Diff 审阅队列，把等待变成批处理验收。',
            'opportunity': '中小团队 CI 失败自动起沙箱修单与语义冲突合并门禁。',
        },
        'scientist_insight': {
            'wall': '长程多文件重构在 30+ 轮工具调用后上下文污染且隐含架构约束易破坏。',
            'idea': '过程级 Verifier 与异步轨迹摘要压缩，结合静态契约检查做 RL。',
        },
        'paper_tags': ['agent/harness', 'rsi/verifier', 'agent/memory'],
        'detail': {
            'why_now': '微容器冷启动压到百毫秒级且推理成本下降，并行试错首次跑通经济账。',
            'architecture_or_setup': 'Dispatcher + 隔离容器池 + 轻量验收 Runner，按成功合单计费。',
            'bottleneck_and_next': '最大瓶颈是测试通过但破坏隐含架构边界，下一步看多 Agent 并发冲突仲裁。',
        },
    }
    item.update(overrides)
    return item


class RadarTests(unittest.TestCase):
    def test_schema_validator_accepts_valid_and_rejects_bad_fields(self):
        valid = sample_radar()
        self.assertEqual(radar_mod.validate_radar_item(valid), valid)

        # Optional generated_at omitted is also valid
        minimal = sample_radar()
        minimal.pop('generated_at')
        self.assertEqual(radar_mod.validate_radar_item(minimal), minimal)

        # All 8 tracks are accepted
        expected_tracks = (
            'AI 图像与视频创作',
            'AI 语音与实时交互',
            'AI 科研与生命科学',
            '垂直行业 AI 应用',
            'Coding 与软件工程',
            '浏览器与终端 Agent',
            '具身智能与硬件 AI',
            '关键能力与评测拐点',
        )
        self.assertEqual(radar_mod.TRACKS, expected_tracks)
        for tr in expected_tracks:
            item_tr = sample_radar(track=tr)
            self.assertEqual(radar_mod.validate_radar_item(item_tr)['track'], tr)

        bad_cases = [
            {'schema_version': 2},
            {'schema_version': True},
            {'slug': 'Bad_Slug'},
            {'slug': '../escape'},
            {'date': '2026-02-30'},
            {'date': '2026/12/08'},
            {'generated_at': '2026-12-08T10:30:00Z'},
            {'board': 'unknown'},
            {'track': 'Random Track'},
            {'track': 'Agent Infra'},
            {'track': 'Coding & DevOps'},
            {'stage': 'mature'},
            {'score': 101},
            {'score': -1},
            {'score': True},
            {'coords': {'maturity': 120, 'research': 50}},
            {'coords': {'maturity': 50}},
            {'title': '   '},
            {'short_label': ''},
            {'summary': ''},
            {'signals': ''},
            {'sources': []},
            {'sources': [{'name': 'HN', 'url': 'http://insecure.example.com', 'title': 'HTTP'}]},
            {'sources': [{'name': 'HN', 'url': 'javascript:alert(1)', 'title': 'XSS'}]},
            {'sources': [{'name': 'HN', 'url': 'https://example.com', 'title': ''}]},
            {'product_insight': {'highlight': 'ok', 'opportunity': ''}},
            {'scientist_insight': {'wall': '', 'idea': 'ok'}},
            {'paper_tags': 'agent/harness'},
            {'paper_tags': ['']},
            {'detail': {'why_now': 'a', 'architecture_or_setup': 'b', 'bottleneck_and_next': ''}},
        ]
        for patch in bad_cases:
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                radar_mod.validate_radar_item(sample_radar(**patch))

    def test_ingest_idempotent_and_conflict_guard(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            item = sample_radar()
            self.assertTrue(radar_mod.ingest_radar(root, item))
            self.assertFalse(radar_mod.ingest_radar(root, item))

            modified = sample_radar(score=91)
            with self.assertRaises(ValueError):
                radar_mod.ingest_radar(root, modified)
            self.assertTrue(radar_mod.ingest_radar(root, modified, replace=True))
            loaded = radar_mod.load_radar(root)
            self.assertEqual(len(loaded), 1)
            self.assertEqual(loaded[0]['score'], 91)

    def test_build_radar_page_rss_search_index_and_autodiscovery(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            prod = sample_radar(
                slug='prod-item',
                board='products',
                score=89,
                title='新产品条目 <script>alert(1)</script>',
            )
            chal = sample_radar(
                slug='chal-item',
                board='challenges',
                track='关键能力与评测拐点',
                stage='proto',
                score=84,
                coords={'maturity': 25, 'research': 92},
                title='新难题条目：百级工具安全边界',
                short_label='工具安全墙',
                generated_at='2026-12-08T11:00:00+08:00',
                paper_tags=['agent/eval', 'ai/alignment'],
            )
            radar_mod.ingest_radar(root, prod)
            radar_mod.ingest_radar(root, chal)

            base = 'https://daily.egguo.com'
            pipeline_mod.build(root, base)
            out = root / 'dist'

            # 1. radar.html rendered with dual boards, zero XSS, nav link, paper tag links, no position:fixed drawer
            html_text = (out / 'radar.html').read_text(encoding='utf-8')
            self.assertIn('data-route="radar.html"', html_text)
            self.assertIn('新方向', html_text)
            self.assertIn('全部轻榜', html_text)
            self.assertIn('AI 算法与新应用', html_text)
            self.assertIn('新方向与未解机会', html_text)
            self.assertIn('方向地图', html_text)
            self.assertIn('AI 图像与视频创作', html_text)
            self.assertIn('AI 科研与生命科学', html_text)
            self.assertIn('具身智能与硬件 AI', html_text)
            self.assertIn('关键能力与评测拐点', html_text)
            self.assertIn('偏产品灵感', html_text)
            self.assertIn('偏科研灵感', html_text)
            self.assertIn('id="card-prod-item"', html_text)
            self.assertIn('id="card-chal-item"', html_text)
            self.assertIn('papers.html?domain=agent&amp;sub=harness', html_text)
            self.assertIn('papers.html?domain=agent&amp;sub=eval', html_text)
            self.assertIn('&lt;script&gt;alert(1)&lt;/script&gt;', html_text)
            self.assertNotIn('<script>alert(1)</script>', html_text)
            self.assertIn('src="assets/radar.js"', html_text)
            self.assertTrue((out / 'assets/radar.js').exists())

            # 2. RSS autodiscovery + footer link on index.html and radar.html
            for page in ('index.html', 'radar.html', 'papers.html'):
                page_html = (out / page).read_text(encoding='utf-8')
                self.assertIn(f'href="{base}/feed-radar.xml"', page_html, page)
                self.assertIn('href="feed-radar.xml"', page_html, page)
                self.assertIn('href="radar.html"', page_html, page)

            # 3. Search index data/radar.json
            radar_json = json.loads((out / 'data/radar.json').read_text(encoding='utf-8'))
            self.assertEqual([x['slug'] for x in radar_json], ['prod-item', 'chal-item'])
            site_js = (out / 'assets/site.js').read_text(encoding='utf-8')
            self.assertIn("data/radar.json", site_js)
            self.assertIn("radar.html#card-", site_js)

            # 4. feed-radar.xml format, title prefixes, valid pubDate, safe HTML
            feed_xml = ET.fromstring((out / 'feed-radar.xml').read_bytes())
            self.assertEqual(feed_xml.tag, 'rss')
            items = feed_xml.findall('./channel/item')
            self.assertEqual(len(items), 2)
            titles = [it.findtext('title') for it in items]
            self.assertIn('[84分 · 新方向] 新难题条目：百级工具安全边界', titles)
            self.assertIn('[89分 · AI新应用] 新产品条目 <script>alert(1)</script>', titles)
            for it in items:
                self.assertIsNotNone(parsedate_to_datetime(it.findtext('pubDate')))
                desc = it.findtext('description') or ''
                self.assertNotIn('<script>alert(1)</script>', desc)
                self.assertIn('https://github.com/example/async-agent', desc)

    def test_feed_radar_limits_to_40_latest(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            start = date_cls(2026, 10, 1)
            for i in range(45):
                day = (start + timedelta(days=i)).isoformat()
                radar_mod.ingest_radar(
                    root,
                    sample_radar(
                        slug=f'radar-{i:02d}',
                        date=day,
                        generated_at=f'{day}T09:00:00+08:00',
                        title=f'雷达条目-{i:02d}',
                    ),
                )
            pipeline_mod.build(root, 'https://daily.egguo.com')
            items = ET.parse(root / 'dist/feed-radar.xml').findall('./channel/item')
            self.assertEqual(len(items), 40)
            self.assertIn('雷达条目-44', items[0].findtext('title'))
            all_titles = [it.findtext('title') for it in items]
            self.assertFalse(any('雷达条目-00' in t for t in all_titles))

    def test_large_catalog_72_items_builds_with_40_rss_cap_and_full_json(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            start = date_cls(2026, 9, 20)
            for i in range(72):
                day = (start + timedelta(days=i % 60)).isoformat()
                tr = radar_mod.TRACKS[i % len(radar_mod.TRACKS)]
                board = 'challenges' if (i % 5 == 4) else 'products'
                radar_mod.ingest_radar(
                    root,
                    sample_radar(
                        slug=f'scale-item-{i:02d}',
                        date=day,
                        generated_at=f'{day}T{(8 + i % 12):02d}:00:00+08:00',
                        board=board,
                        track=tr,
                        score=74 + (i % 21),
                        coords={'maturity': 15 + (i * 11) % 75, 'research': 20 + (i * 13) % 72},
                        title=f'大规模雷达条目-{i:02d}',
                        short_label=f'条目{i:02d}',
                    ),
                )
            pipeline_mod.build(root, 'https://daily.egguo.com')
            radar_json = json.loads((root / 'dist/data/radar.json').read_text(encoding='utf-8'))
            self.assertEqual(len(radar_json), 72)
            rss_items = ET.parse(root / 'dist/feed-radar.xml').findall('./channel/item')
            self.assertEqual(len(rss_items), 40)
            html_text = (root / 'dist/radar.html').read_text(encoding='utf-8')
            self.assertIn('id="radar-hero-count">72<', html_text)
            for tr in radar_mod.TRACKS:
                self.assertIn(tr, html_text)

    def test_dispatch_publish_radar_validation_only_and_batch_ingest(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            ev_path = root / 'event.json'
            item1 = sample_radar(slug='dispatch-one', title='单条演练')
            item2 = sample_radar(slug='dispatch-two', board='challenges', title='批量第二条')

            # validation_only=True via ingest_radar_payload does not write files
            changed = radar_mod.ingest_radar_payload(
                root, {'items': [item1, item2], 'validation_only': True}, validation_only=True
            )
            self.assertFalse(changed)
            self.assertFalse((root / 'radar').exists())

            # Real batch ingest writes both files
            changed = radar_mod.ingest_radar_payload(root, {'items': [item1, item2]}, validation_only=False)
            self.assertTrue(changed)
            self.assertTrue((root / 'radar/dispatch-one.json').exists())
            self.assertTrue((root / 'radar/dispatch-two.json').exists())

            # CLI pipeline.py ingest-event validation_only on publish-radar
            ev_path.write_text(
                json.dumps({'action': 'publish-radar', 'client_payload': {'item': item1, 'validation_only': True}}),
                encoding='utf-8',
            )
            env = dict(os.environ, GITHUB_EVENT_PATH=str(ev_path))
            proc = subprocess.run(
                [sys.executable, str(ROOT / 'scripts/pipeline.py'), 'ingest-event'],
                env=env,
                capture_output=True,
                text=True,
                check=True,
            )
            self.assertIn('Validation only; no archive written', proc.stdout)


if __name__ == '__main__':
    unittest.main()
