"""Drawing helpers for native HaiEdu figures (docs/question-illustration-policy.md).

Questions show pictures through <img>, which cannot use the page's font or colours. So labels
become outlines of the platform font and the figure colours are written into the file.
Needs fontTools. Rebuild the three examples:  python scripts/native_figure.py
"""
from pathlib import Path
from xml.sax.saxutils import escape, quoteattr
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
# Figure colours. Colour never carries the meaning alone: label it, or draw it differently.
INK, MUTED, GRID = '#23392f', '#58695f', '#dce4da'
OBJECT, WATER, KEY, KEY2 = '#c1d8bc', '#b9dcea', '#b5521b', '#285b45'
FONT = TTFont(ROOT / 'web/assets/fonts/noto-sans-armenian-variable.ttf')
CMAP, GLYPHS = FONT.getBestCmap(), FONT.getGlyphSet(location={'wght': 600, 'wdth': 100})
UNITS = FONT['head'].unitsPerEm


def label(x, y, text, size=16, anchor='start', fill=INK):
    """Text as outlines. Sizes are for a figure 360 wide; 16 stays 14 px on a 320 px phone."""
    if size < 16:
        raise ValueError('Labels below 16 are too small on a phone')
    scale, pen, advance = size / UNITS, SVGPathPen(GLYPHS, lambda v: f'{v:.1f}'.rstrip('0').rstrip('.')), 0
    missing = [c for c in text if ord(c) not in CMAP]
    if missing:
        raise ValueError(f'The platform font has no {missing}')
    names = [CMAP[ord(c)] for c in text]
    width = sum(GLYPHS[n].width for n in names) * scale
    x -= {'start': 0, 'middle': width / 2, 'end': width}[anchor]
    for name in names:
        GLYPHS[name].draw(TransformPen(pen, (scale, 0, 0, -scale, x + advance * scale, y)))
        advance += GLYPHS[name].width
    return f'<path fill="{fill}" d="{pen.getCommands()}"/>'


def line(x1, y1, x2, y2, stroke=INK, width=2):
    return f'<path d="M{x1} {y1}L{x2} {y2}" stroke="{stroke}" stroke-width="{width}" fill="none" stroke-linecap="round"/>'


def arrow(x1, y1, x2, y2, stroke=INK, width=2):
    """The point of the head is exactly at x2, y2, so the length can be measured."""
    length = ((x2 - x1) ** 2 + (y2 - y1) ** 2) ** .5
    ux, uy, head, half = (x2 - x1) / length, (y2 - y1) / length, 4 + 3 * width, 2 + 1.5 * width
    bx, by = x2 - ux * head, y2 - uy * head
    return (f'<path d="M{x1} {y1}L{bx:.1f} {by:.1f}" stroke="{stroke}" stroke-width="{width}" fill="none"/>'
            f'<path fill="{stroke}" d="M{x2} {y2}L{bx - uy * half:.1f} {by + ux * half:.1f}L{bx + uy * half:.1f} {by - ux * half:.1f}Z"/>')


def figure(width, height, title, source, parts):
    """title is the Armenian description; source names the book, page and figure."""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}" role="img" aria-label={quoteattr(title)}>'
            f'<title>{escape(title)}</title><desc>{escape(source)}</desc><rect width="{width}" height="{height}" fill="#fff"/>' + ''.join(parts) + '</svg>\n')


BOOK = 'Ֆիզիկա 7, Է. Մելիքյան, Գ. Մաիլյան, 2023'


def work_time():
    x = lambda t: 60 + t * 57
    y = lambda a: 236 - a * 1.9
    return figure(360, 280, 'Աշխատանքի կախումը ժամանակից. ուղիղ գիծ սկզբնակետից մինչև 4 վ և 100 Ջ', f'Redrawn from: {BOOK}, p. 104', [
        *[line(x(t), y(0), x(t), y(100), GRID) for t in range(1, 5)], *[line(x(0), y(a), x(4), y(a), GRID) for a in range(20, 101, 20)],
        arrow(x(0), y(0), x(0), 22), arrow(x(0), y(0), 340, y(0)),
        line(x(0), y(0), x(4), y(100), KEY2, 4),
        *[label(x(t), y(0) + 24, str(t), anchor='middle') for t in range(5)], *[label(x(0) - 10, y(a) + 6, str(a), anchor='end') for a in range(20, 101, 20)],
        label(x(0) + 12, 30, 'A, Ջ'), label(352, y(0) + 24, 't, վ', anchor='end')])


def force():
    unit, ax, ay = 68, 150, 120  # unit = 4 N; the force is exactly two units long
    return figure(360, 200, 'Գնդի վրա A կետում կիրառված F ուժը՝ ուղղված դեպի աջ։ Մասշտաբի հատվածը 4 Ն է', f'Redrawn from: {BOOK}, p. 73', [
        f'<rect x="16" y="166" width="328" height="12" fill="{GRID}"/>', line(16, 165, 344, 165, INK, 3),
        f'<circle cx="{ax - 44}" cy="{ay}" r="43" fill="{OBJECT}" stroke="{INK}" stroke-width="2"/>',
        arrow(ax, ay, ax + 2 * unit, ay, KEY, 4), f'<circle cx="{ax}" cy="{ay}" r="5" fill="{KEY}"/>',
        label(ax + 4, ay - 14, 'A', 18), label(ax + 2 * unit - 8, ay - 20, 'F', 20, 'middle', KEY),
        arrow(ax + 2 * unit - 17, ay - 41, ax + 2 * unit + 3, ay - 41, KEY, 1.5),
        line(ax + 34, 44, ax + 34 + unit, 44), line(ax + 34, 37, ax + 34, 51), line(ax + 34 + unit, 37, ax + 34 + unit, 51),
        label(ax + 34 + unit / 2, 30, '4 Ն', 18, 'middle')])


def vessels():
    parts = []
    def pair(n, left, level, name, shapes, funnel=''):
        """shapes: (path, inner width). Every part shares one water level."""
        bodies = lambda colour, extra: ''.join(f'<path d="{d}" fill="none" stroke="{colour}" stroke-width="{w + extra}"/>' for d, w in shapes)
        cone = lambda fill, stroke, w: f'<path d="{funnel}" fill="{fill}" stroke="{stroke}" stroke-width="{w}"/>' if funnel else ''
        parts.append(f'<clipPath id="w{n}"><path d="M0 {level}H360V300H0Z"/></clipPath><g>{cone(INK, INK, 4)}{bodies(INK, 4)}</g>'
                     f'<g>{cone("#fff", "none", 0)}{bodies("#fff", 0)}</g><g clip-path="url(#w{n})">{cone(WATER, "none", 0)}{bodies(WATER, 0)}</g>')
        parts.append(label(left + 29, 286, name, 18, 'middle'))
    u = lambda x: f'V216a29 29 0 0 0 58 0'
    pair(1, 28, 72, 'ա', [(f'M28 24{u(28)}V205', 14), ('M86 24V216', 6)])
    parts += [line(78, 205, 82, 205), line(90, 205, 94, 205)]
    pair(2, 138, 60, 'բ', [(f'M138 24{u(138)}V120', 14)], 'M170 24L189 126H203L222 24Z')
    parts.append(line(172, 24, 220, 24, '#fff', 5))
    pair(3, 252, 66, 'գ', [(f'M252 24{u(252)}V190C310 165 282 155 290 138C298 122 338 126 334 96C331 72 312 54 296 32', 14)])
    return figure(360, 300, 'Հաղորդակից անոթների երեք զույգ՝ ա, բ, գ։ Յուրաքանչյուր զույգում ջրի մակարդակը երկու ճյուղերում նույնն է', f'Redrawn from: {BOOK}, p. 131, fig. 92', parts)


if __name__ == '__main__':
    out = ROOT / 'docs/design/framework/figures'
    for name, draw in {'work-time': work_time, 'force': force, 'vessels': vessels}.items():
        (out / f'{name}.svg').write_text(draw(), encoding='utf-8')
