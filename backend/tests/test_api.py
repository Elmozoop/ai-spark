"""End-to-end tests through the HTTP API, including the real OCR model."""

import io

import pytest
from conftest import INVALID_AADHAAR, aadhaar_card, draw_card, jpeg, paste_over
from PIL import Image

import main
from execution import make_samples

QR_OK = {"name": "Asha Verma", "dob": "15/08/1995", "uid": "234567890124"}


def scan(client, data, doc_type="auto", name="doc.jpg"):
    response = client.post("/api/analyze", files={"file": (name, data)}, data={"doc_type": doc_type})
    assert response.status_code == 200, response.text
    body = response.json()
    body["by_id"] = {s["id"]: s["status"] for s in body["signals"]}
    return body


def test_ocr_is_available(client):
    assert client.get("/api/health").json()["ocr"] is True


def test_clean_document(client):
    # The old demo decided from the file name, so a clean file called "forged" must pass.
    result = scan(client, jpeg(aadhaar_card(qr=QR_OK)), name="forged.jpg")
    assert result["verdict"] == "genuine", result["explanation"]
    assert result["doc_type"] == "aadhaar"
    assert result["by_id"]["qr"] == "pass" and result["by_id"]["fields"] == "pass"
    assert result["fields"]["Aadhaar number"] == "••••••••0124"


def test_qr_mismatch_is_forged(client):
    result = scan(client, jpeg(aadhaar_card(name="Rohan Mehta", qr=QR_OK)))
    assert result["verdict"] == "forged"
    assert [c["status"] for c in result["cross_checks"]] == ["mismatch", "match", "match"]


def test_pasted_name_is_forged(client):
    result = scan(client, paste_over(jpeg(aadhaar_card(), 75)))
    assert result["by_id"]["pixels"] == "fail" and result["verdict"] == "forged"


def test_invalid_aadhaar_number_needs_a_second_finding_to_be_forged(client):
    alone = scan(client, jpeg(aadhaar_card(number=INVALID_AADHAAR)))
    assert alone["by_id"]["fields"] == "fail" and alone["verdict"] == "suspicious"
    exif = Image.Exif()
    exif[305] = "Adobe Photoshop 25.0"
    assert scan(client, jpeg(aadhaar_card(number=INVALID_AADHAAR), exif=exif))["verdict"] == "forged"


def test_one_digit_qr_difference_needs_review(client):
    assert scan(client, jpeg(aadhaar_card(dob="15/08/1996", qr=QR_OK)))["verdict"] == "suspicious"
    assert scan(client, jpeg(aadhaar_card(dob="21/03/1988", qr=QR_OK)))["verdict"] == "forged"


@pytest.mark.parametrize("number", ["BOIPS0681I", "ZGCPD5013O"])
def test_poor_photo_of_a_valid_pan_is_not_forged(client, number):
    card = draw_card(["INCOME TAX DEPARTMENT", "Name: Asha Verma", "Permanent Account Number", number])
    card = card.rotate(2.5, fillcolor=(90, 90, 90), resample=Image.Resampling.BICUBIC).resize((500, 317))
    assert scan(client, jpeg(card, 30))["verdict"] != "forged"


def test_photoshop_alone_needs_review(client):
    exif = Image.Exif()
    exif[305] = "Adobe Photoshop 25.0"
    assert scan(client, jpeg(aadhaar_card(qr=QR_OK), exif=exif))["verdict"] == "suspicious"


def test_unrelated_image_is_never_approved(client):
    assert scan(client, jpeg(draw_card(["Holiday photo"])))["verdict"] == "suspicious"
    assert scan(client, jpeg(draw_card(["Holiday photo"])), "aadhaar")["verdict"] == "suspicious"


def test_wrong_type_selected_needs_review(client):
    assert scan(client, jpeg(aadhaar_card(qr=QR_OK)), "pan")["verdict"] == "suspicious"


def test_pdf(client):
    buffer = io.BytesIO()
    aadhaar_card(qr=QR_OK).save(buffer, "PDF", resolution=150)
    result = scan(client, buffer.getvalue(), name="card.pdf")
    assert result["by_id"]["pixels"] == "skipped" and result["doc_type"] == "aadhaar"
    assert result["preview"].startswith("data:image/jpeg")


def test_png_without_qr_is_not_auto_approved(client):
    def png(image):
        buffer = io.BytesIO()
        image.save(buffer, "PNG")
        return buffer.getvalue()

    assert scan(client, png(aadhaar_card(qr=QR_OK)))["verdict"] == "genuine"
    result = scan(client, png(aadhaar_card()))
    assert result["verdict"] == "suspicious" and "a person should look" in result["explanation"]


def test_without_ocr_the_pipeline_still_works(client, monkeypatch):
    monkeypatch.setattr("execution.ocr.read_lines", lambda image: None)
    result = scan(client, jpeg(aadhaar_card(qr=QR_OK)))
    assert result["by_id"]["document_type"] == "skipped" and result["coverage"] < 1
    assert result["verdict"] != "genuine"


@pytest.mark.parametrize("data,status", [(b"hello", 415), (b"x" * (11 * 1024 * 1024), 413)])
def test_errors_reach_the_browser(client, data, status):
    response = client.post("/api/analyze", files={"file": ("a.jpg", data)}, headers={"Origin": "http://localhost:3000"})
    assert response.status_code == status and response.json()["detail"]
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"


def test_history_holds_no_personal_data(client):
    client.delete("/api/scans")
    scan(client, jpeg(aadhaar_card(qr=QR_OK)), name="asha_verma.jpg")
    stored = main.store.path.read_bytes().lower()
    assert b"asha" not in stored and b"verma" not in stored
    with main.store._connect() as db:
        columns = [row[1] for row in db.execute("PRAGMA table_info(scans)")]
    assert columns == ["id", "created_at", "doc_type", "verdict", "score", "duration_ms", "signals"] + [
        "decision",
        "note",
        "decided_at",
    ]
    listing = client.get("/api/scans").json()
    assert listing["total"] == 1 and listing["items"][0]["verdict"] == "genuine"
    assert client.get("/api/scans?verdict=forged").json()["total"] == 0
    stats = client.get("/api/stats").json()
    assert stats["total"] == 1 and stats["last_24h"]["genuine"] == 1 and stats["signals"]["qr"]["ran"] == 1
    assert client.delete("/api/scans").json() == {"deleted": 1}
    assert client.get("/api/stats").json()["total"] == 0


def test_review_decisions(client):
    client.delete("/api/scans")
    exif = Image.Exif()
    exif[305] = "Adobe Photoshop 25.0"
    scan_id = scan(client, jpeg(aadhaar_card(qr=QR_OK), exif=exif))["id"]
    assert client.get("/api/stats").json()["awaiting_review"] == 1
    assert client.get("/api/scans?review=awaiting").json()["total"] == 1

    url = f"/api/scans/{scan_id}/decision"
    saved = client.put(url, json={"decision": "approved", "note": "  Original card seen  "}).json()
    assert (saved["decision"], saved["note"], saved["verdict"]) == ("approved", "Original card seen", "suspicious")
    assert client.get("/api/stats").json()["awaiting_review"] == 0
    assert client.put(url, json={"decision": "rejected"}).json()["note"] == ""
    assert client.get("/api/scans?review=rejected").json()["items"][0]["id"] == scan_id

    assert client.put(url, json={"decision": "maybe"}).status_code == 422
    assert client.put(url, json={"decision": "approved", "note": "x" * 281}).status_code == 422
    assert client.put("/api/scans/unknown/decision", json={"decision": "approved"}).status_code == 404


def test_browser_may_send_decisions(client):
    headers = {"Origin": "http://localhost:3000", "Access-Control-Request-Method": "PUT"}
    assert client.options("/api/scans/x/decision", headers=headers).status_code == 200


@pytest.mark.parametrize("verdict", ["genuine", "suspicious", "forged"])
def test_dashboard_samples_give_the_verdict_they_promise(client, verdict):
    path = make_samples.OUTPUT / f"{verdict}.jpg"
    result = scan(client, path.read_bytes())
    assert result["verdict"] == verdict, result["explanation"]
    expected = "fail" if verdict == "forged" else "pass"
    assert result["by_id"]["qr"] == expected and (verdict != "forged" or result["by_id"]["pixels"] == "fail")
