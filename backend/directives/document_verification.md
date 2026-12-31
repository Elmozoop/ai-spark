# Directive: verify an identity document

**Goal:** decide whether an uploaded document is `genuine`, `suspicious` or `forged`, and say why.

**Input:** a JPEG, PNG, WebP or PDF up to 10 MB, and an optional document type.
**Entry point:** `execution/pipeline.py` → `analyze()`, exposed as `POST /api/analyze`.

| Stage | Script | What it does |
|---|---|---|
| Intake | `execution/intake.py` | Decodes by content, enforces limits, rejects blurry or tiny images |
| Text | `execution/ocr.py`, `execution/fields.py` | OCR, document type, field extraction, checksums |
| Forensics | `execution/forensics.py` | JPEG ghost analysis, ELA heatmap, metadata |
| Cross-validation | `execution/qr.py` | Compares QR contents with the printed text |
| Scoring | `execution/scoring.py` | Weighted average, floors, verdict, explanation |
| History | `execution/store.py` | Saves outcomes to SQLite, never personal data |

## Rules

- Never report a check that did not run. Use `skipped`, which removes its weight from the score.
- Never auto-approve when the content was not verified, or when no check could have revealed an edit.
- Thresholds live only in `scoring.py`. The frontend shows the verdict it receives.
- Do not store or log names, ID numbers, file names or images.
- A review decision is stored next to the verdict and never changes it. Notes are free text, so the form asks
  reviewers to leave out personal details.
- Dashboard samples come from `execution/make_samples.py`. Rerun it after changing it, then run the tests.
- Tests use synthetic documents only. Never commit a real ID.

## Edge cases learned

- The ELA heatmap is bright on all sharp edges, including clean text, so it is a visual aid and is not scored.
- Ghost analysis needs an earlier JPEG save at a lower quality than the final one. Otherwise it returns `info`.
- It must run on the pixels as stored, before EXIF rotation, or the 8×8 JPEG grid no longer lines up.
- One misread character breaks a checksum, even at high OCR confidence. A failed number rule, or a single digit
  that differs from the QR code, therefore asks for a manual review. "Forged" needs a second finding.
- Aadhaar cards may also print a 16-digit VID. It is not the Aadhaar number.
- OpenCV's QR reader misses clean codes at some sizes, so `qr.py` uses ZXing.
- Missing metadata is normal, because messaging apps strip it.
- UIDAI Secure QR codes are read, but their digital signature is not verified (that needs the UIDAI certificate).
