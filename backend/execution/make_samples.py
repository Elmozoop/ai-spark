"""Draws the sample documents offered in the dashboard.

Run from the backend folder: python -m execution.make_samples
They are plainly marked as specimens, use an invented person, and carry a test Aadhaar number.
"""

import io
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

OUTPUT = Path(__file__).parents[2] / "frontend" / "public" / "samples"
SIZE = (1200, 760)
INK = (28, 36, 40)
TEST_NUMBER = "9999 9999 0019"
DOB = "15/08/1995"
NAME_BOX = (380, 170, 860, 240)
PHOTO_BOX = (64, 176, 324, 496)


def _portrait(shirt: tuple[int, int, int], skin: tuple[int, int, int]) -> Image.Image:
    """A drawn figure, so that no real face is used."""
    image = Image.new("RGB", (260, 320), (196, 210, 214))
    draw = ImageDraw.Draw(image)
    draw.ellipse((20, 220, 240, 460), fill=shirt)
    draw.rectangle((108, 170, 152, 240), fill=skin)
    draw.ellipse((72, 50, 188, 200), fill=skin)
    draw.pieslice((64, 32, 196, 180), 180, 360, fill=(40, 32, 30))
    return image


def _qr(payload: dict[str, str]) -> Image.Image:
    code = cv2.QRCodeEncoder.create().encode(json.dumps(payload))
    # Whole pixels per module, because an uneven scale makes the code hard to read.
    return Image.fromarray(np.kron(code, np.ones((7, 7), np.uint8))).convert("RGB")


def draw_card(name: str, shirt: tuple[int, int, int], skin: tuple[int, int, int]) -> Image.Image:
    image = Image.new("RGB", SIZE, (244, 241, 230))
    draw = ImageDraw.Draw(image)
    for i in range(0, SIZE[1] + 240, 14):  # wavy line work, like security paper
        points = [(x, i - 120 + 40 * np.sin((x + i * 3) / 150)) for x in range(0, SIZE[0] + 20, 20)]
        draw.line(points, fill=(224, 230, 214), width=2)
    draw.rectangle((0, 0, SIZE[0], 14), fill=(238, 150, 60))
    draw.rectangle((0, SIZE[1] - 14, SIZE[0], SIZE[1]), fill=(60, 140, 90))
    draw.text((64, 48), "Government of India", font=ImageFont.load_default(44), fill=INK)
    draw.text((64, 112), "SPECIMEN - NOT A REAL ID", font=ImageFont.load_default(26), fill=(178, 48, 40))
    image.paste(_portrait(shirt, skin), PHOTO_BOX[:2])
    for i, text in enumerate((f"Name: {name}", f"DOB: {DOB}", "Female", "Aadhaar")):
        draw.text((384, 180 + i * 76), text, font=ImageFont.load_default(38), fill=INK)
    draw.text((384, 580), TEST_NUMBER, font=ImageFont.load_default(56), fill=INK)
    image.paste(_qr({"name": "Asha Verma", "dob": DOB, "uid": TEST_NUMBER.replace(" ", "")}), (888, 440))
    # Slight grain, so that it behaves like a photo and not like flat artwork.
    grain = np.random.default_rng(7).normal(0, 2, (SIZE[1], SIZE[0], 3))
    return Image.fromarray(np.clip(np.asarray(image) + grain, 0, 255).astype("uint8"))


def _jpeg(image: Image.Image, quality: int, **options) -> bytes:
    buffer = io.BytesIO()
    image.save(buffer, "JPEG", quality=quality, **options)
    return buffer.getvalue()


def build() -> dict[str, bytes]:
    original = draw_card("Asha Verma", (70, 110, 150), (198, 146, 112))
    exif = Image.Exif()
    exif[0x0131] = "Adobe Photoshop 25.0"
    # The edited one: saved once, then given another name and photo, then saved again.
    edited = Image.open(io.BytesIO(_jpeg(original, 75))).convert("RGB")
    other = draw_card("Meera Nair", (160, 80, 90), (166, 116, 86))
    for box in (NAME_BOX, PHOTO_BOX):
        edited.paste(other.crop(box), box[:2])
    return {
        "genuine.jpg": _jpeg(original, 90),
        "suspicious.jpg": _jpeg(original, 90, exif=exif),
        "forged.jpg": _jpeg(edited, 95),
    }


if __name__ == "__main__":
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for file_name, data in build().items():
        (OUTPUT / file_name).write_bytes(data)
        print(f"{file_name}: {len(data) // 1024} KB")
