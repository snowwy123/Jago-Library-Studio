# SPDX-License-Identifier: MIT
"""Office files that use what people use: numbered lists, page numbers, long tables, themes, shapes, number formats."""
import sys, zipfile
from pathlib import Path
from docx import Document
from docx.shared import Pt, RGBColor as DocRGB
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from pptx import Presentation
from pptx.util import Inches, Pt as SPt
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN
import datetime
out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
d = Document()
def field(p, code, shown):
    for kind, text in (('begin', None), ('instr', code), ('separate', None), ('text', shown), ('end', None)):
        r = p.add_run()._r
        if kind == 'instr': e = OxmlElement('w:instrText'); e.set(qn('xml:space'), 'preserve'); e.text = code
        elif kind == 'text': e = OxmlElement('w:t'); e.text = text
        else: e = OxmlElement('w:fldChar'); e.set(qn('w:fldCharType'), kind)
        r.append(e)
foot = d.sections[0].footer.paragraphs[0]; foot.add_run('Page '); field(foot, ' PAGE ', '1'); foot.add_run(' of '); field(foot, ' NUMPAGES ', '1')
d.add_heading('Harbour handbook', 0)
for c in range(1, 5):
    d.add_heading('Part %d' % c, 1)
    for k in range(6): d.add_paragraph('Tie the skiff at the third post, then check every rope twice before the tide turns. ' * 4).alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    for k in range(4): d.add_paragraph('Numbered step for part %d' % c, style='List Number')
t = d.add_table(rows=1, cols=3); t.style = 'Table Grid'
for cell, text in zip(t.rows[0].cells, ('Berth', 'Boat', 'Fee')): cell.text = text
for n in range(70):
    for cell, text in zip(t.add_row().cells, ('B%02d' % n, 'Boat %d' % n, '£%d.00' % (n * 5))): cell.text = text
d.save(out / 'Handbook.docx')

b = Workbook(); s = b.active; s.title = 'Fees'; s.merge_cells('A1:D1'); s['A1'] = 'Harbour fees 2026'; s['A1'].font = Font(size=18, bold=True, color='FFFFFF'); s['A1'].fill = PatternFill('solid', fgColor='2F5A86'); s['A1'].alignment = Alignment(horizontal='center')
s.append(['Berth', 'Date', 'Fee', 'Share'])
for cell in s[2]: cell.font = Font(bold=True); cell.border = Border(bottom=Side(style='medium'))
for n in range(60): s.append(['B%02d' % n, datetime.date(2026, 1 + n % 12, 1 + n % 28), n * 1234.5, n / 60])
for row in s.iter_rows(min_row=3): row[1].number_format = 'dd/mm/yyyy'; row[2].number_format = '"£"#,##0.00'; row[3].number_format = '0.0%'
s.column_dimensions['B'].width = 14; s.column_dimensions['C'].width = 16; n = b.create_sheet('Notes'); n['A1'] = 'A note that runs on past its own column into the empty ones beside it'; b.save(out / 'Fees.xlsx')

p = Presentation(); p.slide_width = Inches(13.333); p.slide_height = Inches(7.5)
s = p.slides.add_slide(p.slide_layouts[0]); s.shapes.title.text = 'Lantern festival'; s.placeholders[1].text = 'Proposal, spring 2026'; s.background.fill.solid(); s.background.fill.fore_color.rgb = RGBColor(0x14, 0x25, 0x2b)
for q in (s.shapes.title, s.placeholders[1]):
    for r in q.text_frame.paragraphs[0].runs: r.font.color.rgb = RGBColor(0xf2, 0xb1, 0x2c)
s = p.slides.add_slide(p.slide_layouts[1]); s.shapes.title.text = 'What we need'; tf = s.placeholders[1].text_frame; tf.text = 'Forty lanterns'
for text, level in (('Paper, not plastic', 1), ('A dry barge', 0), ('Two keepers', 0)): q = tf.add_paragraph(); q.text = text; q.level = level
s = p.slides.add_slide(p.slide_layouts[5]); s.shapes.title.text = 'Plan'
for k, shape in enumerate((MSO_SHAPE.ROUNDED_RECTANGLE, MSO_SHAPE.OVAL, MSO_SHAPE.CHEVRON, MSO_SHAPE.DIAMOND)):
    o = s.shapes.add_shape(shape, Inches(.8 + k * 3), Inches(2), Inches(2.6), Inches(1.6)); o.text_frame.text = 'Step %d' % (k + 1); o.text_frame.paragraphs[0].alignment = PP_ALIGN.CENTER
tb = s.shapes.add_table(3, 3, Inches(.8), Inches(4.4), Inches(11.6), Inches(1.8)).table
for r in range(3):
    for c in range(3): tb.cell(r, c).text = ('Week', 'Job', 'Who')[c] if r == 0 else '%d-%d' % (r, c)
p.save(out / 'Festival.pptx')

ns = 'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0"'
with zipfile.ZipFile(out / 'Letter.odt', 'w') as z:
    z.writestr('mimetype', 'application/vnd.oasis.opendocument.text')
    z.writestr('styles.xml', f'<office:document-styles {ns}><office:automatic-styles><style:page-layout style:name="p"><style:page-layout-properties fo:page-width="21cm" fo:page-height="29.7cm" fo:margin="2cm"/></style:page-layout></office:automatic-styles></office:document-styles>')
    z.writestr('content.xml', f'<office:document-content {ns}><office:automatic-styles><style:style style:name="B" style:family="text"><style:text-properties fo:font-weight="bold" fo:color="#2c5a41"/></style:style></office:automatic-styles><office:body><office:text><text:h text:outline-level="1">Letter home</text:h><text:p>The sea was <text:span text:style-name="B">very green</text:span> today.</text:p><text:list><text:list-item><text:p>Bring rope</text:p></text:list-item></text:list>' + '<text:p>Another line about the harbour.</text:p>' * 90 + '</office:text></office:body></office:document-content>')
    z.writestr('META-INF/manifest.xml', '<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"><manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/><manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/></manifest:manifest>')
print('Samples made.')
