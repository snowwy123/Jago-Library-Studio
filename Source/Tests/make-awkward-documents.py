# SPDX-License-Identifier: MIT
"""Documents that readers often fail on: fax and scan encodings, a password, fonts that are not embedded, mixed pages."""
import io, struct, sys, zlib
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from pypdf import PdfReader, PdfWriter
from pypdf.generic import DecodedStreamObject, NameObject, NumberObject, DictionaryObject, BooleanObject, ArrayObject, StreamObject
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.cidfonts import UnicodeCIDFont

out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
scan = Image.new('L', (1240, 1754), 255); d = ImageDraw.Draw(scan)
font = ImageFont.truetype('arial.ttf', 90)
d.text((120, 160), 'Scanned letter', font=font, fill=0); d.rectangle((120, 320, 1120, 1500), outline=0, width=12); d.ellipse((320, 600, 920, 1200), fill=0)
bits = scan.convert('1')

def picture_page(name, data, entries):
    writer = PdfWriter(); page = writer.add_blank_page(595, 842)
    image = StreamObject(); image._data = data
    image.update({NameObject('/Type'): NameObject('/XObject'), NameObject('/Subtype'): NameObject('/Image'), NameObject('/Width'): NumberObject(1240), NameObject('/Height'): NumberObject(1754), **entries})
    content = DecodedStreamObject(); content.set_data(b'q 595 0 0 842 0 0 cm /Im0 Do Q')
    page[NameObject('/Resources')] = DictionaryObject({NameObject('/XObject'): DictionaryObject({NameObject('/Im0'): writer._add_object(image)})})
    page[NameObject('/Contents')] = writer._add_object(content)
    writer.write(out / name)

tiff = io.BytesIO(); bits.save(tiff, 'TIFF', compression='group4', strip_size=10**9)
t = Image.open(io.BytesIO(tiff.getvalue())); raw = tiff.getvalue(); start, size = t.tag_v2[273][0], t.tag_v2[279][0]; g4 = raw[start:start + size]
black = t.tag_v2[262] == 1
gray = {NameObject('/ColorSpace'): NameObject('/DeviceGray')}
picture_page('Fax scan.pdf', g4, {**gray, NameObject('/BitsPerComponent'): NumberObject(1), NameObject('/Filter'): NameObject('/CCITTFaxDecode'), NameObject('/DecodeParms'): DictionaryObject({NameObject('/K'): NumberObject(-1), NameObject('/Columns'): NumberObject(1240), NameObject('/Rows'): NumberObject(1754), NameObject('/BlackIs1'): BooleanObject(black)})})
def segment(number, kind, data): return struct.pack('>IBBBI', number, kind, 0, 1, len(data)) + data
page_info = struct.pack('>IIIIBH', 1240, 1754, 0, 0, 0, 0)
inverted = Image.eval(scan, lambda v: 255 - v).convert('1') if black else bits
tiff = io.BytesIO(); (bits if not black else inverted).save(tiff, 'TIFF', compression='group4', strip_size=10**9); t = Image.open(io.BytesIO(tiff.getvalue())); g4j = tiff.getvalue()[t.tag_v2[273][0]:][:t.tag_v2[279][0]]
region = struct.pack('>IIIIB', 1240, 1754, 0, 0, 0) + b'\x01' + g4j
picture_page('Office scan.pdf', segment(0, 48, page_info) + segment(1, 38, region), {**gray, NameObject('/BitsPerComponent'): NumberObject(1), NameObject('/Filter'): NameObject('/JBIG2Decode')})
jp2 = io.BytesIO(); scan.convert('RGB').save(jp2, 'JPEG2000'); picture_page('Archive scan.pdf', jp2.getvalue(), {NameObject('/ColorSpace'): NameObject('/DeviceRGB'), NameObject('/BitsPerComponent'): NumberObject(8), NameObject('/Filter'): NameObject('/JPXDecode')})

pdfmetrics.registerFont(UnicodeCIDFont('HeiseiMin-W3'))
c = canvas.Canvas(str(out / 'Japanese.pdf')); c.setFont('HeiseiMin-W3', 32); c.drawString(72, 700, '世界の地図を描く'); c.setFont('Symbol', 32); c.drawString(72, 620, 'αβγδ'); c.setFont('ZapfDingbats', 32); c.drawString(72, 560, '✁✂✃✄'); c.save()

c = canvas.Canvas(str(out / 'Mixed pages.pdf')); sizes = [(595, 842), (842, 595), (400, 400), (595, 842), (1191, 842)]
for n, size in enumerate(sizes, 1):
    c.setPageSize(size); c.bookmarkPage('p%d' % n); c.addOutlineEntry('Chapter %d' % n, 'p%d' % n, 0); c.setFont('Helvetica-Bold', 26); c.drawString(40, size[1] - 60, 'Chapter %d' % n)
    c.setFont('Helvetica', 12); y = size[1] - 100
    for k in range(12): c.drawString(40, y, 'The lantern keeper walked the harbour wall, line %d.' % (k + 1)); y -= 18
    text = c.beginText(40, y - 10); text.setFont('Helvetica', 12); text.textOut('A split '); text.setFont('Helvetica-Bold', 12); text.textOut('phrase to '); text.setFont('Helvetica', 12); text.textOut('find'); c.drawText(text)
    if n == 1: c.linkRect('', 'p4', (40, 40, 200, 60)); c.drawString(44, 46, 'Go to chapter 4'); c.linkURL('https://example.org/', (240, 40, 400, 60)); c.drawString(244, 46, 'example.org')
    c.showPage()
c.save()
w = PdfWriter(clone_from=str(out / 'Mixed pages.pdf')); w.encrypt('lantern'); w.write(out / 'Locked.pdf')
w = PdfWriter(clone_from=str(out / 'Mixed pages.pdf')); w.encrypt('', 'owner'); w.write(out / 'Owner locked.pdf')
c = canvas.Canvas(str(out / 'Long.pdf'))
for n in range(420): c.drawString(72, 700, 'Page number %d' % (n + 1)); c.showPage()
c.save()
data = (out / 'Mixed pages.pdf').read_bytes(); (out / 'Damaged.pdf').write_bytes(data[:len(data) * 2 // 3])
print('\n'.join(sorted(p.name for p in out.glob('*.pdf'))))
