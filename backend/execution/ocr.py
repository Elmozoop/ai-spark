"""Stage 2a: read printed text. Runs locally with RapidOCR (ONNX), nothing leaves the machine."""

import logging
import threading
from dataclasses import dataclass

import cv2
import numpy as np
from PIL import Image

log = logging.getLogger(__name__)
_lock = threading.Lock()
_engine = None
_load_failed = False


@dataclass
class Line:
    text: str
    confidence: float
    top: float
    left: float


def _get_engine():
    global _engine, _load_failed
    if _engine is None and not _load_failed:
        try:
            from rapidocr import RapidOCR

            _engine = RapidOCR()
            logging.getLogger("RapidOCR").setLevel(logging.WARNING)
        except Exception:
            _load_failed = True
            log.exception("OCR engine unavailable, text checks will be skipped")
    return _engine


def available() -> bool:
    with _lock:
        return _get_engine() is not None


def read_lines(image: Image.Image) -> list[Line] | None:
    """Text lines from top to bottom, or None when OCR is not available."""
    if max(image.size) > 2000:
        image = image.copy()
        image.thumbnail((2000, 2000))
    pixels = cv2.cvtColor(np.asarray(image), cv2.COLOR_RGB2BGR)
    with _lock:
        engine = _get_engine()
        if engine is None:
            return None
        try:
            output = engine(pixels)
        except Exception:
            log.exception("OCR failed on this image")
            return None
    if output.txts is None:
        return []
    lines = [
        Line(text.strip(), float(score), float(min(p[1] for p in box)), float(min(p[0] for p in box)))
        for text, score, box in zip(output.txts, output.scores, output.boxes, strict=True)
        if text.strip()
    ]
    return sorted(lines, key=lambda line: (line.top, line.left))
