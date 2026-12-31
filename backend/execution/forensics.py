"""Stage 3: look for signs of editing in the pixels and in the file metadata."""

import io
import re
from datetime import datetime, timedelta
from functools import lru_cache

import cv2
import numpy as np
from PIL import Image

from .intake import Document
from .models import Signal

BLOCK = 16
QUALITY_STEP = 5
# Qualities this close to the final one always dip a little, even in an image saved only once.
OWN_QUALITY_MARGIN = 9
MIN_DIP_SHARE = 0.3  # clean cropped or resized images measured 0.03 or less, edited ones 0.34 or more
MIN_REGION_BLOCKS = 20  # clean re-saves measured 0, pasted regions 90 or more

EDITORS = re.compile(
    r"photoshop|lightroom|gimp|affinity|pixelmator|snapseed|picsart|canva|photopea|paint\.net|"
    r"illustrator|inkscape|coreldraw|facetune|pixlr|fotor|befunky|remini|faceapp|sejda|pdfescape|"
    r"ilovepdf|smallpdf",
    re.I,
)
# EXIF orientation tag -> the transpose that makes the image upright (same as ImageOps).
TRANSPOSE = {
    2: Image.Transpose.FLIP_LEFT_RIGHT,
    3: Image.Transpose.ROTATE_180,
    4: Image.Transpose.FLIP_TOP_BOTTOM,
    5: Image.Transpose.TRANSPOSE,
    6: Image.Transpose.ROTATE_270,
    7: Image.Transpose.TRANSVERSE,
    8: Image.Transpose.ROTATE_90,
}


def ela_heatmap(doc: Document) -> Image.Image:
    """Classic Error Level Analysis picture. A visual aid only, it does not affect the score."""
    image = doc.image
    if max(image.size) > 1400:
        image = image.copy()
        image.thumbnail((1400, 1400))
    original = np.asarray(image)
    buffer = io.BytesIO()
    image.save(buffer, "JPEG", quality=90)
    error = cv2.absdiff(original, np.asarray(Image.open(buffer).convert("RGB"))).max(axis=2)
    error = cv2.GaussianBlur(error.astype(np.float32), (0, 0), 3)
    peak = max(float(np.percentile(error, 99.5)), 4.0)
    colour = cv2.applyColorMap((np.clip(error / peak, 0, 1) * 255).astype(np.uint8), cv2.COLORMAP_INFERNO)
    return Image.fromarray(cv2.cvtColor(colour, cv2.COLOR_BGR2RGB))


@lru_cache(maxsize=1)
def _luma_table_sums() -> list[int]:
    sums = []
    for quality in range(1, 101):
        buffer = io.BytesIO()
        Image.new("L", (8, 8)).save(buffer, "JPEG", quality=quality)
        sums.append(sum(Image.open(buffer).quantization[0]))
    return sums


def jpeg_quality(image: Image.Image) -> int | None:
    tables = getattr(image, "quantization", None)
    if not tables or 0 not in tables:
        return None
    total = sum(tables[0])
    return min(range(1, 101), key=lambda q: abs(_luma_table_sums()[q - 1] - total))


def find_pasted_region(raw: Image.Image, final_quality: int) -> tuple[bool, np.ndarray | None]:
    """JPEG ghost analysis.

    Re-compressing at the quality an image was previously saved with changes it very little,
    which shows as a dip in the error curve. Content pasted in after that earlier save has no
    dip. Returns (an earlier save was found, mask of blocks that do not share it).
    """
    luma = np.asarray(raw.convert("L"))
    rows, cols = luma.shape[0] // BLOCK, luma.shape[1] // BLOCK
    luma = luma[: rows * BLOCK, : cols * BLOCK]
    source = luma.astype(np.float32)
    errors: dict[int, np.ndarray] = {}

    def error(quality: int) -> np.ndarray:
        if quality not in errors:
            encoded = cv2.imencode(".jpg", luma, [cv2.IMWRITE_JPEG_QUALITY, quality])[1]
            diff = source - cv2.imdecode(encoded, cv2.IMREAD_GRAYSCALE)
            errors[quality] = cv2.resize(diff * diff, (cols, rows), interpolation=cv2.INTER_AREA)
        return errors[quality]

    best = None
    last = min(92, final_quality - OWN_QUALITY_MARGIN)
    for quality in range(45, last + 1):
        reference = (error(quality - QUALITY_STEP) + error(quality + QUALITY_STEP)) / 2
        textured = reference > 0.6
        if textured.mean() < 0.05:
            continue
        dip = np.where(textured, error(quality) / np.maximum(reference, 1e-3), 0)
        # A share, not an average: on a plain card most textured blocks can be the pasted ones.
        share = float((textured & (dip < 0.4)).sum() / textured.sum())
        if best is None or share > best[0]:
            best = (share, dip, textured, quality)
    # A dip at the edge of the range means the real one is outside it, too close to the final quality to trust.
    if best is None or best[0] < MIN_DIP_SHARE or best[3] >= last - 1:
        return False, None
    _, dip, textured, _ = best
    odd = (textured & (dip > 0.85)).astype(np.float32)
    dense = (cv2.boxFilter(odd, -1, (3, 3)) > 0.55).astype(np.uint8)
    _, labels, stats, _ = cv2.connectedComponentsWithStats(dense)
    keep = [i for i in range(1, len(stats)) if stats[i][cv2.CC_STAT_AREA] >= MIN_REGION_BLOCKS]
    return True, np.isin(labels, keep) if keep else None


def _outline(heatmap: Image.Image, mask: np.ndarray, doc: Document) -> Image.Image:
    """Draw the suspicious regions on the upright heatmap."""
    raw_w, raw_h = doc.raw.size
    full = np.zeros((raw_h, raw_w), np.uint8)
    rows, cols = mask.shape
    full[: rows * BLOCK, : cols * BLOCK] = np.kron(mask.astype(np.uint8) * 255, np.ones((BLOCK, BLOCK), np.uint8))
    upright = Image.fromarray(full)
    if doc.orientation in TRANSPOSE:
        upright = upright.transpose(TRANSPOSE[doc.orientation])
    upright = upright.resize(heatmap.size, Image.Resampling.NEAREST)
    canvas = np.array(heatmap)
    contours, _ = cv2.findContours(np.asarray(upright), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    for contour in contours:
        x, y, w, h = cv2.boundingRect(contour)
        cv2.rectangle(canvas, (x, y), (x + w, y + h), (64, 224, 255), 3)
    return Image.fromarray(canvas)


def check_pixels(doc: Document) -> tuple[Signal, Image.Image]:
    heatmap = ela_heatmap(doc)
    base = {"id": "pixels", "title": "Pixel tampering"}
    quality = jpeg_quality(doc.raw) if doc.format == "JPEG" else None
    if quality is None:
        return Signal(
            **base,
            status="skipped",
            summary=(
                f"Compression history can only be read from JPEG files, and this is a {doc.format}. "
                "The heatmap is shown for visual review."
            ),
        ), heatmap
    resaved, mask = find_pasted_region(doc.raw, quality)
    evidence = [f"JPEG quality: about {quality}"]
    if mask is not None:
        share = float(mask.mean())
        evidence.append(f"Affected area: {share:.1%} of the image")
        return Signal(
            **base,
            status="fail",
            risk=85,
            floor=70,
            weight=30,
            evidence=evidence,
            summary=(
                "Part of the image has a different compression history from the rest, which happens when "
                "content is pasted in or painted over."
            ),
        ), _outline(heatmap, mask, doc)
    if resaved:
        evidence.append("The whole image shares one earlier save")
        return Signal(
            **base,
            status="pass",
            weight=30,
            evidence=evidence,
            summary=("The image was re-saved, but every region shares the same compression history."),
        ), heatmap
    return Signal(
        **base,
        status="info",
        risk=10,
        weight=15,
        evidence=evidence,
        summary=(
            "No local differences in compression were found. An edit saved at a similar or lower quality "
            "than the original would not be visible to this check."
        ),
    ), heatmap


def _parse_exif_date(value: object) -> datetime | None:
    try:
        return datetime.strptime(str(value)[:19], "%Y:%m:%d %H:%M:%S")
    except ValueError:
        return None


def _parse_pdf_date(value: str) -> datetime | None:
    match = re.match(r"(?:D:)?(\d{14})", value)
    try:
        return datetime.strptime(match[1], "%Y%m%d%H%M%S") if match else None
    except ValueError:
        return None


def check_metadata(doc: Document) -> Signal:
    base = {"id": "metadata", "title": "File metadata"}
    evidence: list[str] = []
    software: list[str] = []
    created = modified = None
    if doc.pdf_metadata is not None:
        meta = doc.pdf_metadata
        software = [meta.get(key, "") for key in ("Creator", "Producer")]
        created, modified = (
            _parse_pdf_date(meta.get("CreationDate", "")),
            _parse_pdf_date(meta.get("ModDate", "")),
        )
    else:
        exif = doc.raw.getexif()
        details = exif.get_ifd(0x8769)
        software = [str(exif.get(0x0131, "")), str(exif.get(0x013B, ""))]
        # Editors also leave a name in XMP or in Photoshop resource blocks, even without EXIF.
        header = doc.data[:200_000]
        software += [m.decode("latin-1") for m in re.findall(rb"CreatorTool[>=\"' ]+([^<\"']{3,60})", header)]
        if b"Photoshop 3.0\x008BIM" in header and b"photoshop:" in header:
            software.append("Adobe Photoshop")
        created, modified = _parse_exif_date(details.get(0x9003)), _parse_exif_date(exif.get(0x0132))
        camera = " ".join(str(exif.get(tag, "")).strip("\x00 ") for tag in (0x010F, 0x0110)).strip()
        if camera:
            evidence.append(f"Camera: {camera[:60]}")
    software = list(dict.fromkeys(s.strip("\x00 ")[:80] for s in software if s.strip("\x00 ")))
    if software:
        evidence.append("Software: " + ", ".join(software))
    if created:
        evidence.append(f"Created: {created:%d %b %Y %H:%M}")
    if modified:
        evidence.append(f"Modified: {modified:%d %b %Y %H:%M}")

    editor = next((s for s in software if EDITORS.search(s)), None)
    if editor:
        return Signal(
            **base,
            status="fail",
            risk=75,
            floor=50,
            weight=15,
            evidence=evidence,
            summary=f"The file was saved by editing software ({editor}).",
        )
    # One day of slack because EXIF dates carry no timezone.
    if any(d and d > datetime.now() + timedelta(days=1) for d in (created, modified)):
        return Signal(
            **base,
            status="warn",
            risk=50,
            floor=35,
            weight=15,
            evidence=evidence,
            summary="The file claims to have been created in the future.",
        )
    if created and modified and modified - created > timedelta(minutes=5):
        return Signal(
            **base,
            status="warn",
            risk=35,
            weight=15,
            evidence=evidence,
            summary="The file was modified after it was first created.",
        )
    if not evidence:
        return Signal(
            **base,
            status="info",
            risk=10,
            weight=5,
            summary=(
                "No metadata is present. Messaging apps strip it, so this is common and not suspicious by itself."
            ),
        )
    return Signal(
        **base,
        status="pass",
        weight=15,
        evidence=evidence,
        summary="No trace of editing software and no date problems.",
    )
