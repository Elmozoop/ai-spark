"""Fast unit tests that need no OCR model."""

import gzip
import io
import os
import sqlite3
from datetime import date

import pytest
from conftest import aadhaar_card, jpeg, paste_over
from PIL import Image

from execution import fields, forensics, intake, qr, scoring, store
from execution.models import Signal
from execution.ocr import Line


def lines(*texts, confidence=0.99):
    return [Line(t, confidence, i * 10.0, 0.0) for i, t in enumerate(texts)]


def test_verhoeff():
    assert fields.verhoeff_ok("234567890124")
    assert not any(fields.verhoeff_ok(f"23456789012{d}") for d in "012356789")


def test_vid_is_not_read_as_aadhaar():
    assert fields.find_aadhaar(lines("VID : 9123 4567 8901 2345")) is None
    assert fields.find_aadhaar(lines("9123 4567 8901 2345")) is None
    assert fields.find_aadhaar(lines("2345 6789 0124"))[0] == "234567890124"


def test_passport_check_digits():
    good = "L898902C36UTO7408122F1204159ZE184226B<<<<<10"  # ICAO 9303 specimen
    assert "All passport check digits are valid" in fields.extract(lines(good), "passport").checks
    assert fields.extract(lines(good.replace("740812", "750812")), "passport").problems


@pytest.mark.parametrize("pan,ok", [("ABCPV1234K", True), ("ABCXV1234K", False)])
def test_pan_format(pan, ok):
    result = fields.extract(lines("Income Tax Department", pan), "pan")
    assert bool(result.checks) is ok and bool(result.problems) is not ok
    assert result.values["PAN"] == "••••••234K"


@pytest.mark.parametrize("net,ok", [("45,000.00", True), ("95,000.00", False)])
def test_payslip_arithmetic(net, ok):
    result = fields.extract(lines("Gross Pay: 50,000.00", "Total Deductions: 5,000.00", f"Net Pay: {net}"), "payslip")
    assert bool(result.checks) is ok and bool(result.problems) is not ok


def test_unsure_ocr_only_asks_for_review():
    result = fields.extract(lines("2345 6789 0123", confidence=0.7), "aadhaar")
    signal = fields.check_fields(result, True)
    assert signal.status == "warn" and scoring.verdict_for(signal.floor) == "suspicious"


def test_classification():
    assert fields.classify(lines("INCOME TAX DEPARTMENT", "ABCPV1234K")) == "pan"
    assert fields.classify(lines("Salary Slip March", "Net Pay 100")) == "payslip"
    assert fields.classify(lines("Hello world")) == "unknown"


def test_qr_formats():
    xml = '<?xml version="1.0"?><PrintLetterBarcodeData uid="234567890124" name="Asha Verma" dob="15/08/1995"/>'
    raw = b"\xff".join([b"V2", b"3", b"012420240101120000", b"Asha Verma", b"15-08-1995", b"F", os.urandom(600)])
    secure = str(int.from_bytes(gzip.compress(raw), "big"))
    for payload in (xml, secure):
        data = qr.parse_payload(payload)
        assert (data.name, data.dob, data.id_last4) == ("Asha Verma", date(1995, 8, 15), "0124")
    assert qr.parse_payload("https://example.com") is None
    assert qr.parse_payload("9" * 500) is None
    assert qr.parse_payload('<!DOCTYPE x [<!ENTITY a "b">]><PrintLetterBarcodeData name="&a;"/>') is None


@pytest.mark.parametrize("code", [None, {"name": "Asha Verma"}])
@pytest.mark.parametrize("first,second", [(60, 90), (65, 95), (75, 90), (75, 95), (82, 95)])
def test_pasted_region_is_found_and_clean_resave_is_not(first, second, code):
    original = jpeg(aadhaar_card(qr=code), first)
    resaved = jpeg(Image.open(io.BytesIO(original)).convert("RGB"), second)
    for data, status in ((resaved, "pass"), (paste_over(original, second), "fail"), (original, "info")):
        assert forensics.check_pixels(intake.load_document(data))[0].status == status


def test_tamper_box_follows_exif_rotation():
    tampered = Image.open(io.BytesIO(paste_over(jpeg(aadhaar_card(), 75))))
    exif = Image.Exif()
    exif[0x0112] = 6
    buffer = io.BytesIO()
    tampered.save(buffer, "JPEG", quality="keep", exif=exif)
    signal, heatmap = forensics.check_pixels(intake.load_document(buffer.getvalue()))
    assert signal.status == "fail" and heatmap.height > heatmap.width


def test_metadata():
    def status(**tags):
        exif = Image.Exif()
        for tag, value in tags.items():
            exif[int(tag[1:])] = value
        return forensics.check_metadata(intake.load_document(jpeg(aadhaar_card(), exif=exif))).status

    assert status(_305="Adobe Photoshop 25.0") == "fail"
    assert status(_271="samsung", _272="SM-A546B") == "pass"
    assert status(_306="2090:01:01 00:00:00") == "warn"
    assert status() == "info"


@pytest.mark.parametrize(
    "data,status",
    [
        (b"", 422),
        (b"not an image", 415),
        (b"%PDF-1.4 broken", 422),
        (b"\xff\xd8\xff\xe0garbage", 415),
        (b"x" * (intake.MAX_BYTES + 1), 413),
    ],
)
def test_bad_uploads_are_refused(data, status):
    with pytest.raises(intake.IntakeError) as error:
        intake.load_document(data)
    assert error.value.status == status


def test_blank_and_tiny_images_are_refused():
    for image in (Image.new("RGB", (900, 600), "white"), aadhaar_card().resize((280, 180))):
        with pytest.raises(intake.IntakeError):
            intake.check_integrity(intake.load_document(jpeg(image)))


def test_scoring_floor_and_corroboration():
    clean = Signal(id="integrity", title="", status="pass", summary="", weight=70)
    bad = Signal(id="qr", title="", status="fail", summary="", risk=95, floor=80, weight=30)
    worse = Signal(id="pixels", title="", status="fail", summary="", risk=85, floor=70, weight=30)
    assert scoring.score([clean]) == 0
    assert scoring.score([clean, bad]) == 80
    assert scoring.score([clean, bad, worse]) == 88
    assert scoring.score([]) == 50  # nothing ran, so nothing can be approved


@pytest.mark.parametrize("quality", [55, 65, 75, 85, 95])
def test_cropped_or_resized_images_are_not_flagged(quality):
    image = Image.open(io.BytesIO(jpeg(aadhaar_card(qr={"name": "Asha Verma"}), quality))).convert("RGB")
    for changed in (image, image.crop((3, 5, 1190, 750)), image.resize((1000, 633))):
        assert forensics.check_pixels(intake.load_document(jpeg(changed, 92)))[0].status != "fail"


def test_nearly_equal_save_qualities_are_not_flagged():
    for first, second in ((80, 88), (87, 97), (87, 92)):
        image = Image.open(io.BytesIO(jpeg(aadhaar_card(seed=3), first))).convert("RGB")
        assert forensics.check_pixels(intake.load_document(jpeg(image, second)))[0].status != "fail"


def test_older_database_gains_the_review_columns(tmp_path):
    path = tmp_path / "old.db"
    with sqlite3.connect(path) as db:
        db.executescript(store.SCHEMA)
        db.execute("INSERT INTO scans VALUES ('a', '2026-01-01T00:00:00+00:00', 'pan', 'suspicious', 50, 900, '{}')")
    db.close()
    for _ in range(2):  # opening it twice must also work
        total, items = store.ScanStore(path).list(10, 0, None, None, "awaiting")
        assert total == 1 and items[0].decision is None and items[0].note == ""
