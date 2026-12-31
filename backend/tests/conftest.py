"""Synthetic documents only. No real identity document is used anywhere in the tests."""

import io
import json
import os
import tempfile

os.environ["SATYA_DB_PATH"] = os.path.join(tempfile.mkdtemp(), "test.db")

import cv2
import numpy as np
import pytest
import qrcode
from PIL import Image, ImageDraw, ImageFont

VALID_AADHAAR = "2345 6789 0124"
INVALID_AADHAAR = "2345 6789 0123"


def draw_card(lines, qr=None, seed=0, size=(1200, 760)) -> Image.Image:
    rng = np.random.default_rng(seed)
    image = Image.new("RGB", size, (236, 230, 215))
    draw = ImageDraw.Draw(image)
    for y in range(0, size[1], 12):
        draw.line((0, y, size[0], y + 60), fill=(222, 225, 205))
    font = ImageFont.load_default(36)
    photo = cv2.resize(rng.integers(60, 200, (12, 10, 3)).astype("uint8"), (220, 280), interpolation=cv2.INTER_CUBIC)
    image.paste(Image.fromarray(photo), (60, 100))
    for i, text in enumerate(lines):
        draw.text((330, 60 + i * 75), text, font=font, fill=(20, 20, 20))
    if qr is not None:
        code = qrcode.make(qr if isinstance(qr, str) else json.dumps(qr)).convert("RGB").resize((260, 260))
        image.paste(code, (900, 460))
    noisy = np.asarray(image).astype(float) + rng.normal(0, 2, (size[1], size[0], 3))
    return Image.fromarray(np.clip(noisy, 0, 255).astype("uint8"))


def jpeg(image: Image.Image, quality=90, **kwargs) -> bytes:
    buffer = io.BytesIO()
    image.save(buffer, "JPEG", quality=quality, **kwargs)
    return buffer.getvalue()


def aadhaar_card(name="Asha Verma", number=VALID_AADHAAR, dob="15/08/1995", qr=None, seed=0) -> Image.Image:
    return draw_card(
        ["Government of India", f"Name: {name}", f"DOB: {dob}", "Female", number, "Aadhaar"], qr=qr, seed=seed
    )


def paste_over(original: bytes, quality=95) -> bytes:
    """Replace the name and photo on an already compressed card, then save it again."""
    image = Image.open(io.BytesIO(original)).convert("RGB")
    donor = aadhaar_card(name="Rohan Mehta", seed=9)
    for box in ((320, 125, 760, 195), (60, 100, 280, 380)):
        image.paste(donor.crop(box), box[:2])
    return jpeg(image, quality)


@pytest.fixture(scope="session")
def client():
    from fastapi.testclient import TestClient

    import main

    with TestClient(main.app) as test_client:
        yield test_client
