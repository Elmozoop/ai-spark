"""Stage 2b: work out the document type, extract its fields and check them against public rules."""

import re
from dataclasses import dataclass, field
from datetime import date

from .models import DocType, Signal
from .ocr import Line

DOC_LABELS = {
    "aadhaar": "Aadhaar card",
    "pan": "PAN card",
    "passport": "passport",
    "payslip": "salary slip",
    "utility": "utility bill",
    "unknown": "document",
}

KEYWORDS: dict[str, list[tuple[str, int]]] = {
    "aadhaar": [
        (r"aadhaar|aadhar", 3),
        (r"unique identification", 3),
        (r"uidai", 3),
        (r"government of india", 1),
        (r"enrol?ment no", 2),
    ],
    "pan": [
        (r"income\s*tax\s*department", 3),
        (r"permanent\s*account\s*number", 3),
        (r"govt\.? of india", 1),
    ],
    "passport": [(r"passport", 2), (r"republic of india", 2), (r"p<[a-z]{3}", 4), (r"place of issue", 1)],
    "payslip": [
        (r"pay\s*slip|salary\s*slip", 4),
        (r"gross (pay|salary|earnings)", 2),
        (r"net (pay|salary)", 2),
        (r"provident fund|\bpf\b", 1),
        (r"\bhra\b|basic", 1),
        (r"deductions", 1),
    ],
    "utility": [
        (r"electricity|water bill|gas bill|broadband", 2),
        (r"bill (date|no|number|amount)", 2),
        (r"consumer (no|number|id)", 2),
        (r"meter", 1),
        (r"due date", 1),
        (r"units consumed", 2),
    ],
}
AADHAAR = re.compile(r"(?<!\d)(?<!\d\s)([2-9]\d{3})\s?(\d{4})\s?(\d{4})(?!\s?\d)")
PAN_LOOSE = re.compile(r"\b[A-Z0-9]{10}\b")
PAN = re.compile(r"[A-Z]{3}[ABCFGHJLPT][A-Z]\d{4}[A-Z]")
DATE = re.compile(r"\b(\d{1,2})[/\-.\s](\d{1,2})[/\-.\s]((?:19|20)\d{2})\b")
ISO_DATE = re.compile(r"\b((?:19|20)\d{2})-(\d{1,2})-(\d{1,2})\b")
DOB_LABEL = re.compile(r"\bDOB\b|date of birth|birth", re.I)
AMOUNT = r"(?:rs\.?|inr|₹)?\s*([\d,]{3,}(?:\.\d{1,2})?)"

_D = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
    [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
    [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
    [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
    [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
    [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
    [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
    [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
    [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
]
_P = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
    [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
    [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
    [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
    [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
    [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
    [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
]


def verhoeff_ok(number: str) -> bool:
    """Checksum used by the last digit of every Aadhaar number."""
    check = 0
    for i, digit in enumerate(reversed(number)):
        check = _D[check][_P[i % 8][int(digit)]]
    return check == 0


def mrz_digit(text: str) -> str:
    """ICAO 9303 check digit."""
    values = (0 if c == "<" else int(c) if c.isdigit() else ord(c) - 55 for c in text)
    return str(sum(v * (7, 3, 1)[i % 3] for i, v in enumerate(values)) % 10)


@dataclass
class Extraction:
    doc_type: DocType = "unknown"
    values: dict[str, str] = field(default_factory=dict)
    dates: set[date] = field(default_factory=set)
    dob: date | None = None
    aadhaar: str | None = None
    # (problem, confidence that OCR read the text correctly)
    problems: list[tuple[str, float]] = field(default_factory=list)
    checks: list[str] = field(default_factory=list)


def classify(lines: list[Line]) -> DocType:
    text = "\n".join(line.text for line in lines).lower()
    scores = {t: sum(w for pattern, w in rules if re.search(pattern, text)) for t, rules in KEYWORDS.items()}
    if find_aadhaar(lines):
        scores["aadhaar"] += 2
    if any(PAN.fullmatch(token) for line in lines for token in PAN_LOOSE.findall(line.text)):
        scores["pan"] += 2
    best = max(scores, key=scores.__getitem__)
    return best if scores[best] >= 3 else "unknown"  # type: ignore[return-value]


def find_aadhaar(lines: list[Line]) -> tuple[str, float] | None:
    for line in lines:
        if re.search(r"\bVID\b", line.text, re.I):  # 16-digit virtual ID, not the Aadhaar number
            continue
        if match := AADHAAR.search(line.text):
            return "".join(match.groups()), line.confidence
    return None


def parse_dates(text: str) -> list[date]:
    found = []
    parts = [(y, m, d) for d, m, y in DATE.findall(text)] + ISO_DATE.findall(text)
    for year, month, day in parts:
        try:
            found.append(date(int(year), int(month), int(day)))
        except ValueError:
            continue
    return found


def _mask(number: str) -> str:
    return "•" * (len(number) - 4) + number[-4:]


def _value_after(lines: list[Line], label: str) -> str | None:
    """Value printed after a label on the same line, or on the next line."""
    for i, line in enumerate(lines):
        if match := re.search(rf"(?:{label})\s*[:\-/]?\s*(.*)$", line.text, re.I):
            value = match[1].strip(" :-/")
            if not value and i + 1 < len(lines):
                value = lines[i + 1].text
            if re.fullmatch(r"[A-Za-z][A-Za-z .']{2,60}", value):
                return value.strip()
    return None


def _amount(text: str, label: str) -> float | None:
    match = re.search(rf"(?:{label})[^\d\n₹]{{0,20}}\n?\s*{AMOUNT}", text, re.I)
    return float(match[1].replace(",", "")) if match and match[1].strip(",") else None


def _check_aadhaar(lines: list[Line], out: Extraction) -> None:
    if not (found := find_aadhaar(lines)):
        return
    out.aadhaar, confidence = found
    out.values["Aadhaar number"] = _mask(out.aadhaar)
    if verhoeff_ok(out.aadhaar):
        out.checks.append("Aadhaar checksum is valid")
    else:
        out.problems.append(("The Aadhaar number fails its checksum, so it cannot be a real number", confidence))


def _fix_lookalikes(token: str) -> str:
    """Undo common OCR mix-ups in a PAN, whose layout is always 5 letters, 4 digits, 1 letter."""
    to_digit, to_letter = str.maketrans("OQDILZSGB", "000112568"), str.maketrans("012568", "OIZSGB")
    return token[:5].translate(to_letter) + token[5:9].translate(to_digit) + token[9].translate(to_letter)


def _check_pan(lines: list[Line], out: Extraction) -> None:
    for line in lines:
        for token in PAN_LOOSE.findall(line.text.upper()):
            # A PAN has 4 digits in positions 6 to 9. Skip ordinary ten-letter words.
            if sum(c.isdigit() for c in token[5:9]) < 2 or sum(c.isalpha() for c in token[:5]) < 3:
                continue
            token = _fix_lookalikes(token)
            out.values["PAN"] = _mask(token)
            if PAN.fullmatch(token):
                out.checks.append("PAN format and holder type are valid")
            else:
                out.problems.append(("The PAN does not follow the official format", line.confidence))
            return


def _check_passport(lines: list[Line], out: Extraction) -> None:
    for line in lines:
        mrz = re.sub(r"\s", "", line.text.upper()).replace("«", "<<")
        # Second line of a TD3 machine-readable zone.
        if not re.fullmatch(r"[A-Z0-9<]{9}[0-9][A-Z<]{3}\d{6}\d[MFX<]\d{6}\d[A-Z0-9<]{14}[0-9<]\d", mrz):
            continue
        out.values["Passport number"] = _mask(mrz[:9].rstrip("<"))
        parts = [
            ("passport number", mrz[:9], mrz[9]),
            ("date of birth", mrz[13:19], mrz[19]),
            ("expiry date", mrz[21:27], mrz[27]),
            ("overall", mrz[:10] + mrz[13:20] + mrz[21:43], mrz[43]),
        ]
        wrong = [name for name, value, digit in parts if mrz_digit(value) != digit]
        if wrong:
            out.problems.append((f"Passport check digits are wrong for: {', '.join(wrong)}", line.confidence))
        else:
            out.checks.append("All passport check digits are valid")
        return


def _check_payslip(lines: list[Line], out: Extraction) -> None:
    text = "\n".join(line.text for line in lines)
    gross = _amount(text, r"gross (?:pay|salary|earnings)|total earnings")
    deductions = _amount(text, r"total deductions?")
    net = _amount(text, r"net (?:pay|salary)")
    for label, value in (("Gross pay", gross), ("Total deductions", deductions), ("Net pay", net)):
        if value is not None:
            out.values[label] = f"₹{value:,.2f}"
    if gross is None or deductions is None or net is None:
        return
    if abs(gross - deductions - net) > 1:
        confidence = min(line.confidence for line in lines if re.search(r"\d{3}", line.text))
        out.problems.append(("Gross pay minus deductions does not equal net pay", confidence))
    else:
        out.checks.append("Gross pay minus deductions equals net pay")


def extract(lines: list[Line], doc_type: DocType) -> Extraction:
    out = Extraction(doc_type)
    checker = {
        "aadhaar": _check_aadhaar,
        "pan": _check_pan,
        "passport": _check_passport,
        "payslip": _check_payslip,
    }.get(doc_type)
    if name := _value_after(lines, r"\b(?:employee\s+)?name"):
        out.values["Name"] = name
    for i, line in enumerate(lines):
        dates = parse_dates(line.text)
        out.dates.update(dates)
        if out.dob is None and DOB_LABEL.search(line.text):
            nearby = dates or (parse_dates(lines[i + 1].text) if i + 1 < len(lines) else [])
            if nearby:
                out.dob = nearby[0]
                out.values["Date of birth"] = f"{out.dob:%d/%m/%Y}"
                age = (date.today() - out.dob).days / 365.25
                if not 0 <= age <= 120:
                    out.problems.append(("The date of birth is impossible", line.confidence))
    if checker:
        checker(lines, out)
    return out


def check_type(selected: str, detected: DocType, ocr_ran: bool) -> Signal:
    base = {"id": "document_type", "title": "Document type"}
    if not ocr_ran:
        return Signal(
            **base,
            status="skipped",
            floor=35,
            summary=("Text recognition is not available on this server, so the content was not verified."),
        )
    if detected == "unknown":
        return Signal(
            **base,
            status="warn",
            risk=50,
            floor=40,
            weight=10,
            summary=("The text does not match any supported document, so its content could not be verified."),
        )
    label = DOC_LABELS[detected]
    if selected not in ("auto", detected):
        return Signal(
            **base,
            status="warn",
            risk=70,
            floor=45,
            weight=10,
            summary=(f"You selected {DOC_LABELS[selected]}, but the printed text matches {label}."),
        )
    return Signal(**base, status="pass", weight=10, summary=f"Recognised as {label} from the printed text.")


def check_fields(extraction: Extraction, ocr_ran: bool) -> Signal:
    base = {"id": "fields", "title": "Number and field rules"}
    if not ocr_ran or extraction.doc_type == "unknown":
        return Signal(**base, status="skipped", summary="There were no recognised fields to check.")
    if extraction.problems:
        # One misread character also breaks a rule, even when OCR is confident. So this alone asks for a manual
        # review, and only a second finding raises the score to "forged".
        certain = max(confidence for _, confidence in extraction.problems) >= 0.9
        return Signal(
            **base,
            status="fail" if certain else "warn",
            risk=90 if certain else 50,
            floor=60 if certain else 40,
            weight=25,
            summary=". ".join(p for p, _ in extraction.problems) + ("." if certain else ". The text was hard to read."),
            evidence=extraction.checks,
        )
    if extraction.checks:
        return Signal(**base, status="pass", weight=25, summary=". ".join(extraction.checks) + ".")
    if extraction.doc_type == "utility":
        return Signal(
            **base,
            status="info",
            risk=20,
            weight=10,
            summary="Utility bills have no standard number format, so there is no rule to check.",
        )
    return Signal(
        **base,
        status="warn",
        risk=45,
        floor=35,
        weight=15,
        summary=("The ID number or amounts expected on this document could not be read."),
    )
