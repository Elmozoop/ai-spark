"""Runs every stage in order and assembles the result."""

import base64
import io
import time
import uuid
from contextlib import contextmanager
from datetime import UTC, datetime

from PIL import Image

from . import fields, forensics, intake, ocr, qr, scoring
from .models import AnalysisResult


def _data_uri(image: Image.Image) -> str:
    image = image.copy()
    image.thumbnail((1400, 1400))
    buffer = io.BytesIO()
    image.save(buffer, "JPEG", quality=82)
    return "data:image/jpeg;base64," + base64.b64encode(buffer.getvalue()).decode()


def analyze(data: bytes, selected_type: str = "auto") -> AnalysisResult:
    """Raises intake.IntakeError when the upload cannot be analysed."""
    timings: dict[str, int] = {}

    @contextmanager
    def timed(stage: str):
        start = time.perf_counter()
        yield
        timings[stage] = round((time.perf_counter() - start) * 1000)

    with timed("intake"):
        doc = intake.load_document(data)
        integrity = intake.check_integrity(doc)
    with timed("text"):
        lines = ocr.read_lines(doc.image)
        detected = fields.classify(lines) if lines else "unknown"
        # The user's choice decides which rules apply only when the text gives no answer.
        effective = detected if detected != "unknown" or selected_type == "auto" else selected_type
        extraction = fields.extract(lines or [], effective)
        type_signal = fields.check_type(selected_type, detected, lines is not None)
        field_signal = fields.check_fields(extraction, lines is not None)
    with timed("forensics"):
        pixel_signal, heatmap = forensics.check_pixels(doc)
        metadata_signal = forensics.check_metadata(doc)
    with timed("cross_validation"):
        qr_signal, cross_checks = qr.check_qr(doc.image, extraction, lines)

    # Without either check nothing here could reveal an edit, so the document cannot be auto-approved.
    if pixel_signal.status == "skipped" and qr_signal.status != "pass":
        pixel_signal.floor = scoring.REVIEW_FLOOR
        pixel_signal.summary += " No QR match was available either, so a person should look at it."

    signals = [integrity, type_signal, field_signal, pixel_signal, metadata_signal, qr_signal]
    value = scoring.score(signals)
    verdict = scoring.verdict_for(value)
    source = "none" if effective == "unknown" else "detected" if detected != "unknown" else "selected"
    with timed("render"):
        preview, heatmap_uri = _data_uri(doc.image), _data_uri(heatmap)
    return AnalysisResult(
        id=uuid.uuid4().hex[:12],
        created_at=datetime.now(UTC).isoformat(timespec="seconds"),
        doc_type=effective,
        doc_type_source=source,
        verdict=verdict,
        score=value,
        coverage=scoring.coverage(signals),
        explanation=scoring.explain(value, verdict, signals),
        signals=signals,
        fields=extraction.values,
        cross_checks=cross_checks,
        preview=preview,
        heatmap=heatmap_uri,
        timings_ms=timings,
        page_count=doc.page_count,
    )
