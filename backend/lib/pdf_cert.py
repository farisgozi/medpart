"""E-certificate PDF rendering (reportlab). Template may be an image (background) or a PDF (overlay)."""

from io import BytesIO

from pypdf import PdfReader, PdfWriter
from reportlab.graphics import renderPDF
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing
from reportlab.lib.colors import HexColor, white
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfgen import canvas

NAVY = HexColor("#1E4A8F")
INK = HexColor("#111C34")
MUTED = HexColor("#5A6A8C")
LINE = HexColor("#D8E2F0")


def _qr(c: canvas.Canvas, text: str, x: float, y: float, size: float) -> None:
    w = QrCodeWidget(text)
    b = w.getBounds()
    bw, bh = b[2] - b[0], b[3] - b[1]
    d = Drawing(size, size, transform=[size / bw, 0, 0, size / bh, 0, 0])
    d.add(w)
    renderPDF.draw(d, c, x, y)


def _fit(text: str, font: str, size: float, max_w: float, min_size: float = 12) -> float:
    while size > min_size and stringWidth(text, font, size) > max_w:
        size -= 1
    return size


def _frame(c: canvas.Canvas, W: float, H: float) -> None:
    c.setFillColor(HexColor("#FAFCFF"))
    c.rect(0, 0, W, H, fill=1, stroke=0)
    c.setStrokeColor(NAVY)
    c.setLineWidth(3)
    c.rect(24, 24, W - 48, H - 48)
    c.setLineWidth(0.8)
    c.rect(34, 34, W - 68, H - 68)
    c.setFillColor(NAVY)
    c.rect(34, H - 44, W - 68, 10, fill=1, stroke=0)
    c.roundRect(W / 2 - 18, H - 104, 36, 36, 8, fill=1, stroke=0)
    c.setFillColor(white)
    c.setFont("Helvetica-Bold", 20)
    c.drawCentredString(W / 2, H - 93, "M")


def _content(c: canvas.Canvas, W: float, H: float, d: dict, signature: bytes | None) -> None:
    cx = W / 2
    c.setFillColor(NAVY)
    size = _fit(d["judul"], "Helvetica-Bold", 34, W - 200)
    c.setFont("Helvetica-Bold", size)
    c.drawCentredString(cx, H * 0.70, d["judul"])
    c.setFillColor(MUTED)
    c.setFont("Helvetica", 13)
    c.drawCentredString(cx, H * 0.625, "Diberikan kepada")
    c.setFillColor(INK)
    size = _fit(d["nama"], "Helvetica-Bold", 32, W - 200)
    c.setFont("Helvetica-Bold", size)
    c.drawCentredString(cx, H * 0.545, d["nama"])
    c.setStrokeColor(LINE)
    c.setLineWidth(1)
    c.line(cx - 180, H * 0.525, cx + 180, H * 0.525)
    c.setFillColor(MUTED)
    c.setFont("Helvetica", 13)
    c.drawCentredString(cx, H * 0.47, d["isi"])
    c.setFillColor(INK)
    size = _fit(d["event"], "Helvetica-Bold", 18, W - 200)
    c.setFont("Helvetica-Bold", size)
    c.drawCentredString(cx, H * 0.425, d["event"])
    c.setFillColor(MUTED)
    c.setFont("Helvetica", 10.5)
    c.drawCentredString(cx, H * 0.385, d["subline"])

    # QR verification, bottom-left
    _qr(c, d["verify_url"], 70, 70, 78)
    c.setFillColor(MUTED)
    c.setFont("Helvetica", 8.5)
    c.drawString(72, 60, "QR verifikasi")

    # Signature block, bottom-right
    sx = W - 240
    if signature:
        try:
            c.drawImage(ImageReader(BytesIO(signature)), sx + 10, 102, width=150, height=55,
                        preserveAspectRatio=True, mask="auto", anchor="c")
        except Exception:
            signature = None
    if not signature:
        c.setStrokeColor(INK)
        c.setLineWidth(1.4)
        p = c.beginPath()
        p.moveTo(sx + 30, 120)
        p.curveTo(sx + 60, 165, sx + 75, 90, sx + 95, 125)
        p.curveTo(sx + 110, 150, sx + 125, 100, sx + 150, 140)
        c.drawPath(p, stroke=1, fill=0)
    c.setStrokeColor(MUTED)
    c.setLineWidth(0.8)
    c.line(sx, 96, sx + 170, 96)
    c.setFillColor(INK)
    c.setFont("Helvetica-Bold", 11)
    c.drawCentredString(sx + 85, 82, d["penandatangan"])
    c.setFillColor(MUTED)
    c.setFont("Helvetica", 9.5)
    c.drawCentredString(sx + 85, 69, d["jabatan"])

    c.setFillColor(MUTED)
    c.setFont("Helvetica", 9.5)
    c.drawCentredString(cx, 56, f"No. {d['no_unik']}")


def render_certificate(d: dict, template: tuple[bytes, str] | None, signature: bytes | None) -> bytes:
    """d: judul, nama, isi, event, subline, verify_url, penandatangan, jabatan, no_unik.
    template: (bytes, "image"|"pdf") or None for the default Medpart frame."""
    if template and template[1] == "pdf":
        base = PdfReader(BytesIO(template[0]))
        page = base.pages[0]
        W, H = float(page.mediabox.width), float(page.mediabox.height)
        buf = BytesIO()
        c = canvas.Canvas(buf, pagesize=(W, H))
        _content(c, W, H, d, signature)
        c.showPage()
        c.save()
        page.merge_page(PdfReader(BytesIO(buf.getvalue())).pages[0])
        writer = PdfWriter()
        writer.add_page(page)
        out = BytesIO()
        writer.write(out)
        return out.getvalue()

    W, H = landscape(A4)
    buf = BytesIO()
    c = canvas.Canvas(buf, pagesize=(W, H))
    c.setTitle(f"{d['judul']} - {d['nama']}")
    if template:
        c.drawImage(ImageReader(BytesIO(template[0])), 0, 0, width=W, height=H, mask="auto")
    else:
        _frame(c, W, H)
    _content(c, W, H, d, signature)
    c.showPage()
    c.save()
    return buf.getvalue()
