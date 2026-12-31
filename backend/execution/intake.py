"""Stage 1: decode the upload safely and check that it is good enough to analyse."""

import io
import threading
from dataclasses import dataclass

import cv2
import numpy as np
import pypdfium2 as pdfium
from PIL import Image, ImageOps

from .models import Signal

MAX_BYTES = 10 * 1024 * 1024
MAX_PIXELS = 40_000_000
MIN_SIDE = 300
REJECT_BLUR = 12.0
WARN_BLUR = 60.0
IMAGE_FORMATS = ("JPEG", "PNG", "WEBP")

_pdfium_lock = threading.Lock()  # pdfium is not thread-safe


class IntakeError(ValueError):
    """The upload cannot be analysed. The message is shown to the user."""

    def __init__(self, message: str, status: int = 422):
        super().__init__(message)
        self.status = status


@dataclass
class Document:
    data: bytes
    format: str  # JPEG, PNG, WEBP or PDF
    raw: Image.Image  # pixels exactly as stored, needed for JPEG forensics
    image: Image.Image  # upright RGB, used for everything else
    orientation: int = 1
    page_count: int = 1
    pdf_metadata: dict[str, str] | None = None


def _check_pixels(width: float, height: float) -> None:
    if width * height > MAX_PIXELS:
        raise IntakeError(f"Image is too large ({MAX_PIXELS // 1_000_000} megapixels is the limit).", 413)


def _load_pdf(data: bytes) -> Document:
    with _pdfium_lock:
        try:
            pdf = pdfium.PdfDocument(data)
        except pdfium.PdfiumError as exc:
            raise IntakeError("This PDF is damaged or password-protected.") from exc
        try:
            if len(pdf) == 0:
                raise IntakeError("This PDF has no pages.")
            page = pdf[0]
            width, height = page.get_size()
            # About 200 DPI, reduced for oversized pages so rendering stays bounded.
            scale = min(200 / 72, 3000 / max(width, height, 1))
            image = page.render(scale=scale).to_pil().convert("RGB")
            return Document(data, "PDF", image, image, 1, len(pdf), dict(pdf.get_metadata_dict()))
        except pdfium.PdfiumError as exc:
            raise IntakeError("The first page of this PDF could not be read.") from exc
        finally:
            pdf.close()


def load_document(data: bytes) -> Document:
    """Decode by content. The file extension and MIME type sent by the client are ignored."""
    if not data:
        raise IntakeError("The file is empty.")
    if len(data) > MAX_BYTES:
        raise IntakeError("File is larger than 10 MB.", 413)
    if b"%PDF-" in data[:1024]:
        return _load_pdf(data)
    try:
        raw = Image.open(io.BytesIO(data), formats=IMAGE_FORMATS)
        _check_pixels(*raw.size)
        raw.load()
    except IntakeError:
        raise
    except Image.DecompressionBombError as exc:
        raise IntakeError("Image is too large.", 413) from exc
    except Exception as exc:
        raise IntakeError("Not a readable JPEG, PNG, WebP or PDF file.", 415) from exc
    orientation = raw.getexif().get(0x0112, 1)
    upright = ImageOps.exif_transpose(raw)
    if upright.mode in ("RGBA", "LA", "P"):  # flatten transparency onto white
        rgba = upright.convert("RGBA")
        upright = Image.new("RGB", rgba.size, "white")
        upright.paste(rgba, mask=rgba.getchannel("A"))
    return Document(data, raw.format or "", raw, upright.convert("RGB"), orientation)


def blur_score(image: Image.Image) -> float:
    """Variance of the Laplacian at a fixed width, so it does not depend on resolution."""
    gray = np.asarray(image.convert("L"))
    if gray.shape[1] > 1000:
        size = (1000, round(gray.shape[0] * 1000 / gray.shape[1]))
        gray = cv2.resize(gray, size, interpolation=cv2.INTER_AREA)
    return float(cv2.Laplacian(gray, cv2.CV_64F).var())


def check_integrity(doc: Document) -> Signal:
    width, height = doc.image.size
    if min(width, height) < MIN_SIDE:
        raise IntakeError(f"Image is too small ({width}×{height}). The shorter side must be at least {MIN_SIDE} px.")
    sharpness = blur_score(doc.image)
    if sharpness < REJECT_BLUR:
        raise IntakeError("Image is too blurry or blank to analyse. Please retake the photo.")
    evidence = [f"Format: {doc.format}", f"Resolution: {width}×{height}", f"Sharpness: {sharpness:.0f}"]
    if doc.page_count > 1:
        evidence.append(f"Only page 1 of {doc.page_count} was analysed")
    if sharpness < WARN_BLUR or min(width, height) < 500:
        return Signal(
            id="integrity",
            title="Image quality",
            status="warn",
            risk=40,
            weight=5,
            summary="Low sharpness or resolution. Other checks are less reliable.",
            evidence=evidence,
        )
    return Signal(
        id="integrity",
        title="Image quality",
        status="pass",
        weight=5,
        summary="The file is readable, sharp and large enough to analyse.",
        evidence=evidence,
    )
