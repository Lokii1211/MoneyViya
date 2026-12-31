"""Exercise the actual installed PDF reader with a generated one-page document."""
import base64
import io
from pathlib import Path
import sys

from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'frontend/api'))
from chat import extract_pdf_text

writer = PdfWriter()
page = writer.add_blank_page(width=300,height=300)
font = DictionaryObject({NameObject('/Type'):NameObject('/Font'),
                         NameObject('/Subtype'):NameObject('/Type1'),
                         NameObject('/BaseFont'):NameObject('/Helvetica')})
page[NameObject('/Resources')] = DictionaryObject({
    NameObject('/Font'):DictionaryObject({NameObject('/F1'):font})
})
stream = DecodedStreamObject()
stream.set_data(b'BT /F1 12 Tf 12 202 Td (Lunch 180) Tj ET')
page[NameObject('/Contents')] = writer._add_object(stream)
buf = io.BytesIO()
writer.write(buf)
assert extract_pdf_text(base64.b64encode(buf.getvalue())) == ('Lunch 180',None)
assert extract_pdf_text(b'')[0] is None
assert extract_pdf_text(base64.b64encode(b'plain text'))[0] is None
print("PDF receipt and file validation passed")
