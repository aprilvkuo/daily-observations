"""Deterministic zero-script inline SVG renderer for simple Mermaid flowcharts.

Supports `flowchart` / `graph` in LR / RL / TD / TB orientations without subgraphs.
Returns ``None`` for unsupported or overly complex diagrams so callers can fall
back to ``<pre class="mermaid">`` for client-side Mermaid.js rendering.
"""
from __future__ import annotations

from dataclasses import dataclass, field
import hashlib
import html
import itertools
import math
import re

_MARKER_SEQ = itertools.count(1)

_HEADER_RE = re.compile(r'^(?:flowchart|graph)\s+(LR|RL|TD|TB)\s*;?$', re.IGNORECASE)
_UNSUPPORTED_RE = re.compile(
    r'^\s*(?:subgraph\b|end\b|sequenceDiagram\b|classDiagram\b|stateDiagram(?:-v2)?\b'
    r'|erDiagram\b|gantt\b|pie\b|mindmap\b|journey\b|gitGraph\b|xychart(?:-beta)?\b'
    r'|timeline\b|quadrantChart\b|sankey-beta\b|click\b|classDef\b|class\b|style\b|linkStyle\b)',
    re.IGNORECASE,
)

# Node shapes: ID["..."], ID[...], ID{"..."}, ID{...}, ID("..."), ID(...), ID(["..."]), ID(["..."])
_NODE_RE = re.compile(
    r'(?P<id>[A-Za-z_][A-Za-z0-9_-]*)'
    r'(?:'
    r'\(\[(?P<stadium>"[^"]*"|[^\]]*)\]\)'
    r'|\(\((?P<circle>"[^"]*"|[^)]*)\)\)'
    r'|\[(?P<rect>"[^"]*"|[^\]]*)\]'
    r'|\{(?P<diamond>"[^"]*"|[^}]*)\}'
    r'|\((?P<round>"[^"]*"|[^)]*)\)'
    r')?'
)

# Edges: -->|label|, -.->|label|, ==>|label|, ---|label|, -- label -->, -. label .->, -- label ---
_EDGE_RE = re.compile(
    r'\s*(?:'
    r'(?P<op1>-->|-\.->|==>|---)\s*(?:\|(?P<lbl1>[^|]*)\|)?'
    r'|--\s+(?P<lbl2>.+?)\s+(?P<op2>-->|---)'
    r'|-\.\s+(?P<lbl3>.+?)\s+(?P<op3>\.->)'
    r')\s*'
)

_MAX_NODES = 24
_MAX_EDGES = 48

# Morandi palette (matching web/style.css Warm Paper light theme for RSS inline styles)
_PALETTE_LIGHT = [
    ('#3f7356', '#eef4f0'),  # green
    ('#416788', '#eef2f6'),  # blue
    ('#8e5d1c', '#f6efe4'),  # gold
    ('#346f73', '#ebf3f3'),  # teal
    ('#6d5478', '#f2eef4'),  # plum
]
_ACCENT_NAMES = ['green', 'blue', 'gold', 'teal', 'plum']
_FONT_STACK = (
    'Inter,-apple-system,BlinkMacSystemFont,Segoe UI,PingFang SC,'
    'Hiragino Sans GB,Microsoft YaHei,sans-serif'
)
_MONO_STACK = 'JetBrains Mono,SFMono-Regular,ui-monospace,Menlo,Consolas,monospace'


@dataclass
class _Node:
    id: str
    label: str
    shape: str = 'rect'  # rect | round | diamond
    order: int = 0
    layer: int = 0
    pos: int = 0
    lines: list[str] = field(default_factory=list)
    x: float = 0.0
    y: float = 0.0
    w: float = 0.0
    h: float = 0.0


@dataclass
class _Edge:
    src: str
    dst: str
    label: str = ''
    dashed: bool = False
    arrow: bool = True


def _strip_quotes(text: str) -> str:
    s = text.strip()
    if len(s) >= 2 and s[0] == '"' and s[-1] == '"':
        s = s[1:-1]
    return s.strip()


def _char_width(ch: str) -> float:
    code = ord(ch)
    if code <= 0x7F:
        return 0.56
    if 0x2000 <= code <= 0x206F:
        return 0.6
    return 1.0


def _text_width(text: str) -> float:
    return sum(_char_width(c) for c in text)


def _wrap_text(text: str, max_units: float = 9.5) -> list[str]:
    text = re.sub(r'\s+', ' ', text).strip()
    if not text:
        return ['']
    if _text_width(text) <= max_units:
        return [text]
    break_chars = set(' ，,、；;：:/|-·')
    lines: list[str] = []
    buf: list[str] = []
    buf_w = 0.0
    last_break = -1
    for ch in text:
        cw = _char_width(ch)
        if buf_w + cw > max_units and buf:
            if last_break >= max(1, len(buf) // 3):
                line = ''.join(buf[: last_break + 1]).strip()
                rem = buf[last_break + 1 :]
                lines.append(line)
                buf = rem + [ch]
            else:
                lines.append(''.join(buf).strip())
                buf = [ch]
            buf_w = sum(_char_width(c) for c in buf)
            last_break = -1
            for idx, c in enumerate(buf):
                if c in break_chars:
                    last_break = idx
        else:
            if ch in break_chars:
                last_break = len(buf)
            buf.append(ch)
            buf_w += cw
    if buf:
        tail = ''.join(buf).strip()
        if tail:
            lines.append(tail)
    return lines or ['']


def _parse_mermaid(src: str) -> tuple[str, list[_Node], list[_Edge]] | None:
    if not isinstance(src, str) or not src.strip():
        return None
    raw_lines = [
        line.strip()
        for line in src.splitlines()
        if line.strip() and not line.strip().startswith('%%')
    ]
    if not raw_lines:
        return None
    header = _HEADER_RE.match(raw_lines[0])
    if not header:
        return None
    direction = header.group(1).upper()
    if direction == 'TB':
        direction = 'TD'

    nodes: dict[str, _Node] = {}
    edges: list[_Edge] = []

    def upsert_node(match: re.Match[str]) -> str | None:
        nid = match.group('id')
        if nid.lower() in ('subgraph', 'end', 'style', 'classdef', 'click', 'class'):
            return None
        raw_label = None
        shape = 'rect'
        if match.group('stadium') is not None:
            raw_label = match.group('stadium')
            shape = 'round'
        elif match.group('circle') is not None:
            raw_label = match.group('circle')
            shape = 'round'
        elif match.group('rect') is not None:
            raw_label = match.group('rect')
            shape = 'rect'
        elif match.group('diamond') is not None:
            raw_label = match.group('diamond')
            shape = 'diamond'
        elif match.group('round') is not None:
            raw_label = match.group('round')
            shape = 'round'

        if nid not in nodes:
            label = _strip_quotes(raw_label) if raw_label is not None else nid
            nodes[nid] = _Node(id=nid, label=label or nid, shape=shape, order=len(nodes))
        elif raw_label is not None:
            nodes[nid].label = _strip_quotes(raw_label) or nodes[nid].label
            nodes[nid].shape = shape
        return nid

    statements: list[str] = []
    for line in raw_lines[1:]:
        if _UNSUPPORTED_RE.match(line):
            return None
        for part in line.split(';'):
            part = part.strip()
            if part:
                statements.append(part)

    for stmt in statements:
        if _UNSUPPORTED_RE.match(stmt):
            return None
        pos = 0
        m = _NODE_RE.match(stmt, pos)
        if not m:
            return None
        prev_id = upsert_node(m)
        if prev_id is None:
            return None
        pos = m.end()
        while pos < len(stmt):
            em = _EDGE_RE.match(stmt, pos)
            if not em:
                return None
            op = em.group('op1') or em.group('op2') or em.group('op3') or '-->'
            lbl = em.group('lbl1') or em.group('lbl2') or em.group('lbl3') or ''
            pos = em.end()
            nm = _NODE_RE.match(stmt, pos)
            if not nm:
                return None
            next_id = upsert_node(nm)
            if next_id is None:
                return None
            pos = nm.end()
            edges.append(
                _Edge(
                    src=prev_id,
                    dst=next_id,
                    label=_strip_quotes(lbl),
                    dashed=op in ('-.->', '.->'),
                    arrow=op != '---',
                )
            )
            prev_id = next_id
            if len(edges) > _MAX_EDGES:
                return None
        if len(nodes) > _MAX_NODES:
            return None

    if not nodes or not edges:
        return None
    return direction, list(nodes.values()), edges


def _assign_layers(nodes: list[_Node], edges: list[_Edge], direction: str) -> list[list[_Node]]:
    by_id = {n.id: n for n in nodes}
    indeg: dict[str, int] = {n.id: 0 for n in nodes}
    adj: dict[str, list[str]] = {n.id: [] for n in nodes}
    for e in edges:
        if e.src != e.dst:
            adj[e.src].append(e.dst)
            indeg[e.dst] += 1

    # Longest-path layering with cycle safety
    layer_map: dict[str, int] = {n.id: 0 for n in nodes}
    # Start relaxation with Kahn order for DAG nodes, then relax any remaining cycle edges
    queue = [n.id for n in nodes if indeg[n.id] == 0]
    visited: set[str] = set()
    topo: list[str] = []
    temp_indeg = dict(indeg)
    while queue:
        u = queue.pop(0)
        if u in visited:
            continue
        visited.add(u)
        topo.append(u)
        for v in adj[u]:
            if layer_map[v] < layer_map[u] + 1:
                layer_map[v] = layer_map[u] + 1
            temp_indeg[v] -= 1
            if temp_indeg[v] == 0:
                queue.append(v)

    if len(topo) < len(nodes):
        # Graph contains a cycle: assign remaining nodes deterministically without looping forever
        remaining = [n.id for n in nodes if n.id not in visited]
        for _ in range(len(nodes)):
            changed = False
            for u in topo + remaining:
                for v in adj[u]:
                    if v in remaining and layer_map[v] < layer_map[u] + 1 and layer_map[u] + 1 < len(nodes):
                        layer_map[v] = layer_map[u] + 1
                        changed = True
            if not changed:
                break

    max_layer = max(layer_map.values(), default=0)
    if direction == 'RL':
        layer_map = {k: max_layer - v for k, v in layer_map.items()}

    buckets: list[list[_Node]] = [[] for _ in range(max_layer + 1)]
    for n in sorted(nodes, key=lambda item: item.order):
        n.layer = layer_map[n.id]
        buckets[n.layer].append(n)

    # Light barycenter ordering per layer to reduce edge crossings
    preds: dict[str, list[str]] = {n.id: [] for n in nodes}
    for e in edges:
        if by_id[e.src].layer < by_id[e.dst].layer:
            preds[e.dst].append(e.src)
    for li, bucket in enumerate(buckets):
        if li > 0:
            def sort_key(node: _Node) -> tuple[float, int]:
                ps = preds[node.id]
                if not ps:
                    return (float(node.order), node.order)
                return (sum(by_id[p].pos for p in ps) / len(ps), node.order)
            bucket.sort(key=sort_key)
        for pi, node in enumerate(bucket):
            node.pos = pi
    return [b for b in buckets if b]


def _layout(
    direction: str,
    nodes: list[_Node],
    edges: list[_Edge],
) -> tuple[float, float, dict[str, _Node]]:
    buckets = _assign_layers(nodes, edges, direction)
    horizontal = direction in ('LR', 'RL')
    font_size = 13.0
    line_h = 19.0
    pad_x = 18.0
    gap_layer = 66.0 if horizontal else 56.0
    gap_node = 24.0 if horizontal else 26.0
    outer_x = 28.0
    outer_y = 28.0

    # Extra gap if any edge between adjacent layers carries a label
    by_id = {n.id: n for n in nodes}
    for e in edges:
        if e.label:
            if horizontal:
                gap_layer = max(gap_layer, min(124.0, _text_width(e.label) * 12.0 + 36.0))
            else:
                gap_layer = max(gap_layer, 68.0)

    for n in nodes:
        n.lines = _wrap_text(n.label, max_units=9.5)
        max_w = max((_text_width(ln) for ln in n.lines), default=4.0)
        text_w = max_w * (font_size * 1.06)
        text_h = len(n.lines) * line_h
        if n.shape == 'diamond':
            n.w = max(148.0, math.ceil(text_w + 54.0))
            n.h = max(78.0, math.ceil(text_h + 44.0))
        else:
            n.w = max(128.0, math.ceil(text_w + pad_x * 2))
            n.h = max(62.0, math.ceil(22.0 + text_h + 14.0))

    if horizontal:
        layer_spans = [max(n.w for n in b) for b in buckets]
        col_heights = [sum(n.h for n in b) + gap_node * (len(b) - 1) for b in buckets]
        max_col_h = max(col_heights, default=64.0)
        cursor_x = outer_x
        for b, lw, ch in zip(buckets, layer_spans, col_heights):
            cursor_y = outer_y + (max_col_h - ch) / 2.0
            for n in b:
                n.x = cursor_x + (lw - n.w) / 2.0
                n.y = cursor_y
                cursor_y += n.h + gap_node
            cursor_x += lw + gap_layer
        canvas_w = cursor_x - gap_layer + outer_x
        canvas_h = max_col_h + outer_y * 2
    else:
        layer_spans = [max(n.h for n in b) for b in buckets]
        row_widths = [sum(n.w for n in b) + gap_node * (len(b) - 1) for b in buckets]
        max_row_w = max(row_widths, default=140.0)
        cursor_y = outer_y
        for b, lh, rw in zip(buckets, layer_spans, row_widths):
            cursor_x = outer_x + (max_row_w - rw) / 2.0
            for n in b:
                n.x = cursor_x
                n.y = cursor_y + (lh - n.h) / 2.0
                cursor_x += n.w + gap_node
            cursor_y += lh + gap_layer
        canvas_w = max_row_w + outer_x * 2
        canvas_h = cursor_y - gap_layer + outer_y

    # Reserve bottom clearance if there are backward/self edges
    has_back = any(by_id[e.dst].layer <= by_id[e.src].layer for e in edges)
    has_skip = any(abs(by_id[e.dst].layer - by_id[e.src].layer) > 1 for e in edges)
    if has_back:
        if horizontal:
            canvas_h += 38.0
        else:
            canvas_w += 42.0
    if has_skip:
        if horizontal:
            canvas_h += 24.0
        else:
            canvas_w += 24.0

    return round(canvas_w, 1), round(canvas_h, 1), by_id


def _edge_path(
    edge: _Edge,
    by_id: dict[str, _Node],
    direction: str,
    canvas_w: float,
    canvas_h: float,
    skip_idx: int,
) -> tuple[str, float, float]:
    s = by_id[edge.src]
    d = by_id[edge.dst]
    horizontal = direction in ('LR', 'RL')

    if edge.src == edge.dst:
        x1, y1 = s.x + s.w * 0.72, s.y + s.h
        x2, y2 = s.x + s.w * 0.28, s.y + s.h
        ly = s.y + s.h + 30.0
        path = f'M {x1:.1f} {y1:.1f} C {x1:.1f} {ly:.1f}, {x2:.1f} {ly:.1f}, {x2:.1f} {y2:.1f}'
        return path, (x1 + x2) / 2.0, ly - 3.0

    if horizontal:
        forward = d.layer > s.layer
        go_right = (d.x >= s.x)
        if forward:
            if go_right:
                x1, y1 = s.x + s.w, s.y + s.h / 2.0
                x2, y2 = d.x, d.y + d.h / 2.0
            else:
                x1, y1 = s.x, s.y + s.h / 2.0
                x2, y2 = d.x + d.w, d.y + d.h / 2.0
            if abs(d.layer - s.layer) > 1:
                arc_y = max(y1, y2) + 28.0 + (skip_idx % 2) * 18.0
                arc_y = min(arc_y, canvas_h - 16.0)
                mx = (x1 + x2) / 2.0
                path = f'M {x1:.1f} {y1:.1f} C {mx:.1f} {arc_y:.1f}, {mx:.1f} {arc_y:.1f}, {x2:.1f} {y2:.1f}'
                return path, mx, 0.125 * y1 + 0.75 * arc_y + 0.125 * y2
            dx = (x2 - x1) * 0.48
            path = f'M {x1:.1f} {y1:.1f} C {x1 + dx:.1f} {y1:.1f}, {x2 - dx:.1f} {y2:.1f}, {x2:.1f} {y2:.1f}'
            return path, (x1 + x2) / 2.0, (y1 + y2) / 2.0
        # Backward edge routes cleanly underneath
        x1, y1 = s.x + s.w / 2.0, s.y + s.h
        x2, y2 = d.x + d.w / 2.0, d.y + d.h
        arc_y = max(y1, y2) + 34.0 + (skip_idx % 2) * 16.0
        arc_y = min(arc_y, canvas_h - 12.0)
        path = f'M {x1:.1f} {y1:.1f} C {x1:.1f} {arc_y:.1f}, {x2:.1f} {arc_y:.1f}, {x2:.1f} {y2:.1f}'
        return path, (x1 + x2) / 2.0, 0.125 * y1 + 0.75 * arc_y + 0.125 * y2

    # Vertical (TD)
    if d.layer > s.layer:
        x1, y1 = s.x + s.w / 2.0, s.y + s.h
        x2, y2 = d.x + d.w / 2.0, d.y
        if abs(d.layer - s.layer) > 1:
            arc_x = max(x1, x2) + 38.0 + (skip_idx % 2) * 18.0
            arc_x = min(arc_x, canvas_w - 16.0)
            my = (y1 + y2) / 2.0
            path = f'M {x1:.1f} {y1:.1f} C {arc_x:.1f} {my:.1f}, {arc_x:.1f} {my:.1f}, {x2:.1f} {y2:.1f}'
            return path, 0.125 * x1 + 0.75 * arc_x + 0.125 * x2, my
        dy = (y2 - y1) * 0.48
        path = f'M {x1:.1f} {y1:.1f} C {x1:.1f} {y1 + dy:.1f}, {x2:.1f} {y2 - dy:.1f}, {x2:.1f} {y2:.1f}'
        return path, (x1 + x2) / 2.0, (y1 + y2) / 2.0
    # Backward vertical edge routes on the right side
    x1, y1 = s.x + s.w, s.y + s.h / 2.0
    x2, y2 = d.x + d.w, d.y + d.h / 2.0
    arc_x = max(x1, x2) + 34.0 + (skip_idx % 2) * 16.0
    arc_x = min(arc_x, canvas_w - 12.0)
    path = f'M {x1:.1f} {y1:.1f} C {arc_x:.1f} {y1:.1f}, {arc_x:.1f} {y2:.1f}, {x2:.1f} {y2:.1f}'
    return path, 0.125 * x1 + 0.75 * arc_x + 0.125 * x2, (y1 + y2) / 2.0


def render_mermaid_svg(src: str, inline_styles: bool = False) -> str | None:
    """Render a simple Mermaid flowchart/graph into deterministic zero-script inline SVG."""
    parsed = _parse_mermaid(src)
    if parsed is None:
        return None
    direction, nodes, edges = parsed
    canvas_w, canvas_h, by_id = _layout(direction, nodes, edges)

    digest = hashlib.sha256(src.encode('utf-8')).hexdigest()[:6]
    seq = next(_MARKER_SEQ)
    marker_id = f'arr-{digest}-{seq}'

    aria_parts = [n.label for n in nodes[:5]]
    aria_label = html.escape('流程图：' + ' → '.join(aria_parts), quote=True)

    parts: list[str] = []
    if inline_styles:
        parts.append(
            '<figure style="margin:18px 0;padding:12px 10px;border:1px solid #e5e1d6;'
            'border-radius:10px;background:#faf9f5;overflow-x:auto">'
        )
        parts.append(
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {canvas_w:.1f} {canvas_h:.1f}" '
            f'width="{canvas_w:.0f}" height="{canvas_h:.0f}" role="img" aria-label="{aria_label}" '
            f'style="max-width:100%;height:auto;display:block;margin:0 auto;font-family:{_FONT_STACK}">'
        )
        parts.append(
            f'<defs><marker id="{marker_id}" viewBox="0 0 10 10" refX="8.5" refY="5" '
            f'markerWidth="7" markerHeight="7" orient="auto-start-reverse">'
            f'<path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="#8b867b"/></marker></defs>'
        )
        parts.append(
            f'<rect x="0" y="0" width="{canvas_w:.1f}" height="{canvas_h:.1f}" rx="8" fill="#faf9f5"/>'
        )
    else:
        parts.append('<figure class="diagram-card">')
        parts.append(
            f'<svg class="flow-svg" xmlns="http://www.w3.org/2000/svg" '
            f'viewBox="0 0 {canvas_w:.1f} {canvas_h:.1f}" width="{canvas_w:.0f}" height="{canvas_h:.0f}" '
            f'role="img" aria-label="{aria_label}" style="max-width:100%;height:auto;display:block">'
        )
        parts.append(
            f'<defs><marker id="{marker_id}" viewBox="0 0 10 10" refX="8.5" refY="5" '
            f'markerWidth="7" markerHeight="7" orient="auto-start-reverse">'
            f'<path class="flow-arrow-head" d="M 1 1.5 L 9 5 L 1 8.5 z"/></marker></defs>'
        )

    # Render edges underneath boxes
    skip_idx = 0
    edge_labels: list[tuple[float, float, str]] = []
    for e in edges:
        d_str, lx, ly = _edge_path(e, by_id, direction, canvas_w, canvas_h, skip_idx)
        if abs(by_id[e.dst].layer - by_id[e.src].layer) > 1 or by_id[e.dst].layer <= by_id[e.src].layer:
            skip_idx += 1
        marker_attr = f' marker-end="url(#{marker_id})"' if e.arrow else ''
        if inline_styles:
            dash_attr = ' stroke-dasharray="5 4"' if e.dashed else ''
            parts.append(
                f'<path d="{d_str}" fill="none" stroke="#8b867b" stroke-width="1.6"'
                f'{dash_attr}{marker_attr}/>'
            )
        else:
            cls = 'flow-edge flow-edge-dashed' if e.dashed else 'flow-edge'
            parts.append(f'<path class="{cls}" d="{d_str}" fill="none"{marker_attr}/>')
        if e.label:
            edge_labels.append((lx, ly, e.label))

    # Render edge labels above edges
    for lx, ly, label in edge_labels:
        safe_lbl = html.escape(label)
        lw = max(28.0, _text_width(label) * 11.5 + 12.0)
        lh = 20.0
        if inline_styles:
            parts.append(
                f'<rect x="{lx - lw / 2:.1f}" y="{ly - lh / 2:.1f}" width="{lw:.1f}" height="{lh:.1f}" '
                f'rx="6" fill="#faf9f5" stroke="#e5e1d6" stroke-width="1"/>'
            )
            parts.append(
                f'<text x="{lx:.1f}" y="{ly + 4:.1f}" text-anchor="middle" font-size="11" '
                f'fill="#625f58" font-family="{_FONT_STACK}">{safe_lbl}</text>'
            )
        else:
            parts.append(
                f'<rect class="flow-edge-label-bg" x="{lx - lw / 2:.1f}" y="{ly - lh / 2:.1f}" '
                f'width="{lw:.1f}" height="{lh:.1f}" rx="6"/>'
            )
            parts.append(
                f'<text class="flow-edge-label" x="{lx:.1f}" y="{ly + 4:.1f}" '
                f'text-anchor="middle" font-size="11">{safe_lbl}</text>'
            )

    # Render nodes
    ordered_nodes = sorted(nodes, key=lambda item: item.order)
    for idx, n in enumerate(ordered_nodes):
        color_idx = idx % len(_PALETTE_LIGHT)
        stroke_hex, tint_hex = _PALETTE_LIGHT[color_idx]
        accent_name = _ACCENT_NAMES[color_idx]
        step_txt = f'{idx + 1:02d}'

        if n.shape == 'diamond':
            cx, cy = n.x + n.w / 2.0, n.y + n.h / 2.0
            inset = 18.0
            pts = (
                f'{n.x + inset:.1f},{n.y:.1f} '
                f'{n.x + n.w - inset:.1f},{n.y:.1f} '
                f'{n.x + n.w:.1f},{cy:.1f} '
                f'{n.x + n.w - inset:.1f},{n.y + n.h:.1f} '
                f'{n.x + inset:.1f},{n.y + n.h:.1f} '
                f'{n.x:.1f},{cy:.1f}'
            )
            if inline_styles:
                parts.append(
                    f'<polygon points="{pts}" fill="#ffffff" stroke="{stroke_hex}" stroke-width="1.5"/>'
                )
            else:
                parts.append(f'<polygon class="flow-box flow-accent-{accent_name}" points="{pts}"/>')
        else:
            rx = '20' if n.shape == 'round' else '10'
            if inline_styles:
                parts.append(
                    f'<rect x="{n.x:.1f}" y="{n.y:.1f}" width="{n.w:.1f}" height="{n.h:.1f}" '
                    f'rx="{rx}" fill="#ffffff" stroke="{stroke_hex}" stroke-width="1.5"/>'
                )
            else:
                parts.append(
                    f'<rect class="flow-box flow-accent-{accent_name}" '
                    f'x="{n.x:.1f}" y="{n.y:.1f}" width="{n.w:.1f}" height="{n.h:.1f}" rx="{rx}"/>'
                )

        # Subtle top step badge
        badge_w = 24.0
        badge_h = 15.0
        bx = n.x + n.w / 2.0 - badge_w / 2.0
        by = n.y + 8.0
        if inline_styles:
            parts.append(
                f'<rect x="{bx:.1f}" y="{by:.1f}" width="{badge_w:.1f}" height="{badge_h:.1f}" '
                f'rx="4" fill="{tint_hex}"/>'
            )
            parts.append(
                f'<text x="{n.x + n.w / 2.0:.1f}" y="{by + 11.2:.1f}" text-anchor="middle" '
                f'font-size="9.5" font-weight="600" fill="{stroke_hex}" '
                f'font-family="{_MONO_STACK}">{step_txt}</text>'
            )
        else:
            parts.append(
                f'<rect class="flow-step-bg flow-accent-{accent_name}" '
                f'x="{bx:.1f}" y="{by:.1f}" width="{badge_w:.1f}" height="{badge_h:.1f}" rx="4"/>'
            )
            parts.append(
                f'<text class="flow-step flow-accent-{accent_name}" '
                f'x="{n.x + n.w / 2.0:.1f}" y="{by + 11.2:.1f}" text-anchor="middle" '
                f'font-size="9.5" font-weight="600">{step_txt}</text>'
            )

        # Label lines centered below step badge
        line_h = 19.0
        block_h = len(n.lines) * line_h
        avail_top = n.y + 26.0
        avail_h = n.h - 32.0
        first_y = avail_top + (avail_h - block_h) / 2.0 + 14.0
        cx = n.x + n.w / 2.0
        if inline_styles:
            parts.append(
                f'<text text-anchor="middle" font-size="13" font-weight="600" '
                f'fill="#2b2a27" font-family="{_FONT_STACK}">'
            )
        else:
            parts.append('<text class="flow-label" text-anchor="middle" font-size="13" font-weight="600">')
        for li, line in enumerate(n.lines):
            ly = first_y + li * line_h
            parts.append(f'<tspan x="{cx:.1f}" y="{ly:.1f}">{html.escape(line)}</tspan>')
        parts.append('</text>')

    parts.append('</svg></figure>')
    return ''.join(parts)
