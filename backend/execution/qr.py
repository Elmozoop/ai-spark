"""Stage 4: decode the QR code and compare what it says with what is printed."""

import json
import re
import xml.etree.ElementTree as ET
import zlib
from dataclasses import dataclass
from datetime import date

import cv2
import numpy as np
from PIL import Image
from rapidfuzz import fuzz

from .fields import Extraction, parse_dates
from .models import CrossCheck, Signal
from .ocr import Line

MAX_DECOMPRESSED = 200_000


@dataclass
class QrData:
    kind: str
    name: str | None = None
    dob: date | None = None
    id_last4: str | None = None


def read_payloads(image: Image.Image) -> list[str]:
    gray = np.asarray(image.convert("L"))
    if max(gray.shape) > 2400:
        ratio = 2400 / max(gray.shape)
        gray = cv2.resize(gray, None, fx=ratio, fy=ratio, interpolation=cv2.INTER_AREA)
    detector = cv2.QRCodeDetector()
    # Dense codes often decode only after enlarging.
    for scale in (1.0, 2.0):
        if scale > 1 and max(gray.shape) * scale > 3600:
            break
        view = gray if scale == 1 else cv2.resize(gray, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
        try:
            found, texts, _, _ = detector.detectAndDecodeMulti(view)
        except (cv2.error, UnicodeDecodeError):
            continue
        if found and any(texts):
            return [t for t in texts if t]
    return []


def _from_mapping(kind: str, data: dict[str, object]) -> QrData | None:
    values = {str(k).lower().replace(" ", "_"): str(v).strip() for k, v in data.items() if v not in (None, "")}
    name = next((values[k] for k in ("name", "full_name", "n") if k in values), None)
    born = next((values[k] for k in ("dob", "date_of_birth", "d") if k in values), "")
    number = re.sub(r"\D", "", next((values[k] for k in ("uid", "aadhaar", "aadhaar_no") if k in values), ""))
    dates = parse_dates(born)
    if not (name or dates or len(number) >= 4):
        return None
    return QrData(kind, name, dates[0] if dates else None, number[-4:] if len(number) >= 4 else None)


def _parse_secure_qr(payload: str) -> QrData | None:
    """UIDAI Secure QR: a big decimal number holding gzip data with 0xFF-separated fields."""
    number = int(payload)
    packed = number.to_bytes((number.bit_length() + 7) // 8, "big")
    try:
        raw = zlib.decompressobj(47).decompress(packed, MAX_DECOMPRESSED)
    except zlib.error:
        return None
    parts = raw.split(b"\xff")
    if re.fullmatch(rb"V\d", parts[0]):  # newer codes start with a version marker
        parts = parts[1:]
    if len(parts) < 5:
        return None
    reference, name, born = (p.decode("latin-1") for p in parts[1:4])
    dates = parse_dates(born)
    return QrData(
        "Aadhaar Secure QR",
        name or None,
        dates[0] if dates else None,
        reference[:4] if reference[:4].isdigit() else None,
    )


def parse_payload(payload: str) -> QrData | None:
    text = payload.strip()
    # The length limit keeps int() within Python's safe digit range.
    if text.isdecimal() and 200 < len(text) <= 4300:
        return _parse_secure_qr(text)
    if "PrintLetterBarcodeData" in text and "<!" not in text:  # refuse DTDs and entities
        try:
            root = ET.fromstring(text[text.index("<") :])
        except (ET.ParseError, ValueError):
            return None
        return _from_mapping("Aadhaar QR (older XML format)", dict(root.attrib))
    if text.startswith("{"):
        try:
            data = json.loads(text)
        except (ValueError, RecursionError):
            return None
        return _from_mapping("QR data", data)
    pairs = dict(re.findall(r"(?m)^\s*([A-Za-z ]{1,20}?)\s*[:=]\s*(.+?)\s*$", text))
    return _from_mapping("QR data", pairs) if pairs else None


def _compare_name(name: str, extraction: Extraction, lines: list[Line]) -> CrossCheck:
    wanted = name.lower()
    candidates = [line.text for line in lines if re.search(r"[A-Za-z]{3}", line.text)]
    if printed := extraction.values.get("Name"):
        candidates.insert(0, printed)
    if not candidates:
        return CrossCheck(field="Name", printed=None, qr=name, status="unclear")
    cleaned = {c: re.sub(r"^.*?\bname\b\s*[:\-/]?", "", c, flags=re.I).strip() for c in candidates}
    best = max(candidates, key=lambda c: fuzz.token_sort_ratio(cleaned[c].lower(), wanted))
    score = fuzz.token_sort_ratio(cleaned[best].lower(), wanted)
    if score >= 85:
        return CrossCheck(field="Name", printed=cleaned[best], qr=name, status="match")
    # Without a labelled name we cannot tell a different name from one OCR did not find.
    different = printed is not None and fuzz.token_sort_ratio(printed.lower(), wanted) < 75
    return CrossCheck(field="Name", printed=printed, qr=name, status="mismatch" if different else "unclear")


def cross_validate(data: QrData, extraction: Extraction, lines: list[Line]) -> list[CrossCheck]:
    checks = []
    if data.name:
        checks.append(_compare_name(data.name, extraction, lines))
    if data.dob:
        shown = extraction.dob or (data.dob if data.dob in extraction.dates else None)
        status = "unclear" if shown is None else "match" if shown == data.dob else "mismatch"
        checks.append(
            CrossCheck(
                field="Date of birth",
                printed=f"{shown:%d/%m/%Y}" if shown else None,
                qr=f"{data.dob:%d/%m/%Y}",
                status=status,
            )
        )
    if data.id_last4 and extraction.doc_type == "aadhaar":
        last4 = extraction.aadhaar[-4:] if extraction.aadhaar else None
        status = "unclear" if last4 is None else "match" if last4 == data.id_last4 else "mismatch"
        checks.append(CrossCheck(field="Aadhaar (last 4)", printed=last4, qr=data.id_last4, status=status))
    return checks


def _one_character_apart(check: CrossCheck) -> bool:
    printed, coded = check.printed or "", check.qr or ""
    return len(printed) == len(coded) and sum(a != b for a, b in zip(printed, coded, strict=True)) == 1


def check_qr(image: Image.Image, extraction: Extraction, lines: list[Line] | None) -> tuple[Signal, list[CrossCheck]]:
    base = {"id": "qr", "title": "QR code vs printed text"}
    payloads = read_payloads(image)
    if not payloads:
        return Signal(
            **base,
            status="skipped",
            summary=("No readable QR code was found, so there was nothing to compare the text with."),
        ), []
    data = next((d for p in payloads if (d := parse_payload(p))), None)
    if data is None:
        return Signal(
            **base,
            status="info",
            risk=15,
            weight=5,
            summary=("A QR code was read, but it does not contain identity details in a known format."),
        ), []
    note = f"Source: {data.kind}. Its digital signature was not verified."
    checks = cross_validate(data, extraction, lines or [])
    wrong = [c for c in checks if c.status == "mismatch"]
    if wrong:
        summary = f"The QR code and the printed text disagree on: {', '.join(c.field for c in wrong)}."
        # A single different digit can be an OCR misread, so it asks for a review instead.
        if len(wrong) == 1 and wrong[0].field != "Name" and _one_character_apart(wrong[0]):
            summary += " Only one digit differs, so it may have been misread."
            return Signal(**base, status="warn", risk=70, floor=60, weight=30, evidence=[note], summary=summary), checks
        return Signal(**base, status="fail", risk=95, floor=80, weight=30, evidence=[note], summary=summary), checks
    matched = [c.field for c in checks if c.status == "match"]
    if not matched:
        return Signal(
            **base,
            status="info",
            risk=20,
            weight=5,
            evidence=[note],
            summary=("The QR code was read, but the matching printed fields could not be found."),
        ), checks
    return Signal(
        **base,
        status="pass",
        weight=30,
        evidence=[note],
        summary=(f"The QR code agrees with the printed text on: {', '.join(matched)}."),
    ), checks
