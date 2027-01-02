from pathlib import Path
import re
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET

sys.path.insert(0, str(Path(__file__).parents[1] / 'scripts'))
import diagrams
import pipeline


class DiagramAndV3RenderTests(unittest.TestCase):
    def test_render_lr_td_rl_tb_and_shapes(self):
        cases = [
            'flowchart LR\n  A["输入数据"] --> B("模型推理") --> C{"验收通过"}',
            'graph TD\n  A[第一步] -->|传递| B[第二步] -.->|复核| C[第三步]',
            'flowchart RL\n  A["终局"] --- B["起点"]',
            'flowchart TB\n  A["开始"] --> B["结束"]',
        ]
        for src in cases:
            with self.subTest(src=src):
                svg = diagrams.render_mermaid_svg(src, inline_styles=False)
                self.assertIsNotNone(svg)
                self.assertIn('<figure class="diagram-card">', svg)
                self.assertIn('<svg class="flow-svg"', svg)
                self.assertIn('max-width:100%;height:auto', svg)
                self.assertNotIn('<script', svg.lower())
                # Verify XML well-formedness of the generated figure+svg fragment
                ET.fromstring(svg)

    def test_inline_styles_mode_has_explicit_fill_and_stroke_for_rss(self):
        src = 'flowchart LR\n  A["换模型改提示"] --> B["快慢双轨"] --> C["密封评测"]'
        svg = diagrams.render_mermaid_svg(src, inline_styles=True)
        self.assertIsNotNone(svg)
        self.assertNotIn('class="flow-box', svg)
        self.assertIn('fill="#ffffff"', svg)
        self.assertIn('stroke="#3f7356"', svg)
        self.assertIn('font-family=', svg)
        ET.fromstring(svg)

    def test_cjk_wrapping_and_xss_escaping(self):
        src = (
            'flowchart LR\n'
            '  A["超长中文混排English标签自动换行不裁切测试"] --> '
            'B["<script>alert(1)</script> & 100%"]'
        )
        svg = diagrams.render_mermaid_svg(src, inline_styles=True)
        self.assertIsNotNone(svg)
        self.assertNotIn('<script>', svg)
        self.assertIn('&lt;script&gt;', svg)
        self.assertIn('&amp;', svg)
        # Long CJK label should split into multiple <tspan> lines
        self.assertGreaterEqual(svg.count('<tspan '), 3)
        ET.fromstring(svg)

    def test_unique_marker_ids_even_for_identical_diagrams(self):
        src = 'flowchart LR\n  A["一"] --> B["二"] --> C["三"]'
        svg1 = diagrams.render_mermaid_svg(src, inline_styles=True)
        svg2 = diagrams.render_mermaid_svg(src, inline_styles=True)
        ids1 = re.findall(r'<marker id="([^"]+)"', svg1)
        ids2 = re.findall(r'<marker id="([^"]+)"', svg2)
        self.assertEqual(len(ids1), 1)
        self.assertEqual(len(ids2), 1)
        self.assertNotEqual(ids1[0], ids2[0])

    def test_unsupported_diagrams_return_none(self):
        unsupported = [
            'sequenceDiagram\n  A->>B: Hi',
            'classDiagram\n  class Foo',
            'flowchart LR\n  subgraph S1\n    A --> B\n  end',
            'flowchart LR\n  A["单独节点"]',
            '',
        ]
        for src in unsupported:
            with self.subTest(src=src):
                self.assertIsNone(diagrams.render_mermaid_svg(src))

    def test_daily_page_rich_markdown_anchors_and_inline_svg(self):
        md = (
            '# 每日观察｜2027-01-01\n\n'
            '> 信息截至上午。\n\n'
            '## 今日总览\n'
            '- **RSI**：要点一\n'
            '- **科技**：要点二\n\n'
            '## AI与RSI\n\n'
            '```mermaid\n'
            'flowchart LR\n'
            '  A["起"] --> B["承"] --> C["合"]\n'
            '```\n\n'
            '| 研究 | 结果 |\n|---|---|\n| [示例](https://example.com) | 提升 |\n\n'
            '```mermaid\n'
            'flowchart LR\n'
            '  subgraph G\n    X --> Y\n  end\n'
            '```\n\n'
            '*注：预印本。*\n\n'
            '## 科技与产业\n'
            '正文 [站内跳转](#actions) 与 [危险](javascript:alert(1))。\n\n'
            '## 金融与市场\n'
            '金融正文。\n\n'
            '## 风险与行动\n'
            '1. 动作一\n2. 动作二\n'
        )
        rendered = pipeline.markdown(md, fragment_base='../reports/2027-01-01.html')
        for anchor in ('id="overview"', 'id="ai-rsi"', 'id="technology"', 'id="finance"', 'id="actions"'):
            self.assertIn(anchor, rendered)
        for tag in ('<ul>', '<ol>', '<blockquote>', '<div class="table-scroll"><table>', '<thead>', '<th>', '<tbody>', '<em>'):
            self.assertIn(tag, rendered)
        self.assertIn('rel="noreferrer"', rendered)
        self.assertIn('href="../reports/2027-01-01.html#actions"', rendered)
        self.assertNotIn('href="javascript:', rendered)
        # Simple flowchart renders as SVG; subgraph falls back to <pre class="mermaid">
        self.assertIn('<figure class="diagram-card">', rendered)
        self.assertIn('<svg class="flow-svg"', rendered)
        self.assertIn('<pre class="mermaid">', rendered)
        self.assertIn('subgraph G', rendered)

    def test_rss_report_description_contains_inline_svg_and_valid_xml(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            rep = {
                'schema_version': 1,
                'date': '2027-01-01',
                'title': '每日观察｜2027-01-01',
                'report_type': 'full_daily',
                'timezone': 'Asia/Shanghai',
                'generated_at': '2027-01-01T08:00:00+08:00',
                'top10': [],
                'source': {'producer': 'fixture'},
                'markdown': (
                    '# 每日观察｜2027-01-01\n\n'
                    '## 今日总览\n概览\n\n'
                    '## AI与RSI\n\n'
                    '```mermaid\n'
                    'flowchart LR\n'
                    '  A["节点一"] --> B["节点二"] --> C["节点三"]\n'
                    '```\n\n'
                    '```mermaid\n'
                    'flowchart LR\n'
                    '  A["节点一"] --> B["节点二"] --> C["节点三"]\n'
                    '```\n\n'
                    '## 科技与产业\n科技\n\n'
                    '## 金融与市场\n金融\n\n'
                    '## 风险与行动\n行动\n'
                ),
            }
            pipeline.ingest(root, rep)
            pipeline.build(root, 'https://daily.egguo.com')
            out = root / 'dist'
            for fname in ('feed.xml', 'feed-daily.xml'):
                xml_root = ET.fromstring((out / fname).read_bytes())
                desc = xml_root.findtext('./channel/item/description')
                self.assertIn('<svg ', desc, fname)
                self.assertIn('fill="#ffffff"', desc, fname)
                self.assertNotIn('流程图（Mermaid 源码', desc, fname)
                self.assertNotIn('<pre class="mermaid">', desc, fname)
                marker_ids = re.findall(r'<marker id="([^"]+)"', desc)
                self.assertEqual(len(marker_ids), 2, fname)
                self.assertEqual(len(set(marker_ids)), 2, fname)

    def test_articles_and_studies_render_inline_svg_with_fallback(self):
        import content as content_mod
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            md = (
                '## 闭环示意\n\n'
                '```mermaid\n'
                'flowchart LR\n'
                '  A["自动出题"] --> B["改大脑与工具箱"] --> C["裁判验收"]\n'
                '```\n\n'
                '## 复杂图回退\n\n'
                '```mermaid\n'
                'sequenceDiagram\n'
                '  A->>B: ping\n'
                '```\n'
            )
            study = {
                'schema_version': 1,
                'slug': 'svg-study-fixture',
                'category': 'rsi',
                'content_type': 'research',
                'date': '2027-01-02',
                'generated_at': '2027-01-02T12:00:00+08:00',
                'title': 'SVG 专栏测试',
                'summary': '验证专栏与论文内联 SVG',
                'tags': ['RSI'],
                'markdown': md,
                'source': {'producer': 'fixture'},
            }
            paper_item = {
                'schema_version': 1,
                'slug': 'svg-paper-fixture',
                'category': 'rsi',
                'content_type': 'paper',
                'date': '2027-01-02',
                'generated_at': '2027-01-02T11:00:00+08:00',
                'title': 'SVG 论文测试',
                'summary': '验证论文内联 SVG',
                'tags': ['domain:rsi', 'sub:model', 'evidence:A'],
                'markdown': md,
                'source': {'producer': 'fixture'},
            }
            content_mod.ingest_article(root, study)
            content_mod.ingest_article(root, paper_item)
            pipeline.build(root, 'https://daily.egguo.com')
            out = root / 'dist'

            for slug in ('svg-study-fixture', 'svg-paper-fixture'):
                page = (out / 'articles' / f'{slug}.html').read_text()
                self.assertIn('<figure class="diagram-card">', page, slug)
                self.assertIn('<svg class="flow-svg"', page, slug)
                self.assertIn('<pre class="mermaid">sequenceDiagram', page, slug)

            for fname, expected_title in (
                ('feed-studies.xml', 'SVG 专栏测试'),
                ('feed-papers.xml', 'SVG 论文测试'),
            ):
                xml_root = ET.fromstring((out / fname).read_bytes())
                desc = xml_root.findtext('./channel/item/description')
                self.assertIn('<svg ', desc, fname)
                self.assertIn('fill="#ffffff"', desc, fname)
                self.assertIn('流程图（Mermaid 源码', desc, fname)
                self.assertNotIn('<pre class="mermaid">', desc, fname)
                self.assertIn(expected_title, xml_root.findtext('./channel/item/title'), fname)


if __name__ == '__main__':
    unittest.main()
