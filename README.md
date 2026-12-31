# Satya KYC

Satya KYC checks whether an Indian identity document looks genuine **before** it is used for KYC. It reads the
printed text, looks for signs of editing, compares the QR code with what is printed, and returns a risk score
with the reasons behind it.

Everything runs on your own machine. No document is sent to an outside service, and no API key is needed.

> **This is a screening aid, not legal proof.** The score comes from hand-written rules, tested on synthetic
> documents only. Its accuracy on real documents has not been measured.

## What it checks

| Check | What it does |
|---|---|
| Image quality | Rejects damaged, tiny or very blurry files |
| Document type | Recognises Aadhaar, PAN, passport, salary slip and utility bill from the text |
| Number and field rules | Aadhaar checksum, PAN format, passport check digits, salary slip arithmetic, impossible birth dates |
| Pixel tampering | Finds pasted regions in JPEG files from their compression history |
| File metadata | Finds traces of editing software and date problems |
| QR code vs printed text | Compares name, date of birth and the last 4 digits of the Aadhaar number |

| Score | Verdict | Meaning |
|---|---|---|
| 0–30 | Genuine | No signs of tampering were found |
| 31–65 | Suspicious | A person should review it. A failed number rule alone lands here, as it may be a misread |
| 66–100 | Forged | Strong evidence that it was altered or is invalid |

A check that cannot run is reported as "not checked" and does not count towards the score. A document whose text
could not be verified is never approved automatically.

## Run it

You need Node.js 20.9 or newer and **Python 3.11 to 3.14** (3.13 is the tested version). Python 3.15 does not work
yet, because the OCR runtime has no build for it. With [uv](https://docs.astral.sh/uv/) you can get 3.13 without
changing your system Python.

**Backend** (http://localhost:8000, interactive API docs at `/docs`)

```bash
cd backend
uv venv --python 3.13         # or, with a supported Python: python -m venv .venv
.venv\Scripts\activate        # macOS and Linux: source .venv/bin/activate
uv pip install -r requirements.txt    # or: pip install -r requirements.txt
uvicorn main:app --reload
```

**Frontend** (http://localhost:3000), in a second terminal

```bash
cd frontend
npm install
npm run dev
```

Optional settings are listed in [.env.example](.env.example).

## API

| Endpoint | Purpose |
|---|---|
| `POST /api/analyze` | Check a document. Form fields: `file`, and optionally `doc_type` |
| `GET /api/scans` | Scan history, with `limit`, `offset`, `verdict` and `doc_type` |
| `DELETE /api/scans` | Delete the scan history |
| `GET /api/stats` | Totals for the analytics page |
| `GET /api/health` | Server status, and whether text recognition is available |

```bash
curl -F "file=@document.jpg" http://localhost:8000/api/analyze
```

## Test it

```bash
cd backend && uv pip install -r requirements-dev.txt && pytest
cd frontend && npm run lint && npm run build
```

## Privacy

The scan history holds the date, document type, verdict, score, duration and the outcome of each check. Images,
file names, names and ID numbers are never saved. ID numbers are masked before they reach the browser.

## Known limits

- **There is no login.** Add authentication before putting the API on a public network.
- Pixel tampering works only on JPEG files, and only when the edit was saved at a clearly higher quality than the
  original. PNG and PDF files need a matching QR code to be approved.
- The digital signature inside Aadhaar QR codes is not verified, so a forged QR code that matches forged text
  passes that check.
- PDF files are checked on the first page only.
- Face matching, deepfake detection and font analysis are not implemented.

## Project layout

```
backend/
  main.py          API
  execution/       pipeline stages
  directives/      how the pipeline is meant to behave
  tests/
frontend/src/
  app/             pages
  components/
  lib/             API client and display helpers
```

See [ARCHITECTURE.md](ARCHITECTURE.md) for how the stages fit together.
