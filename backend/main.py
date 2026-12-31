"""Satya KYC API. Run from this folder with: uvicorn main:app --reload"""

import logging
import os
import threading
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated, Literal

from fastapi import FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from execution import ocr
from execution.intake import MAX_BYTES, IntakeError
from execution.models import AnalysisResult, DecisionRequest, DocType, ScanRecord, Verdict
from execution.pipeline import analyze
from execution.store import ScanStore

log = logging.getLogger("satya")
DB_PATH = Path(os.getenv("SATYA_DB_PATH") or Path(__file__).parent / "data" / "scans.db")
ORIGINS = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000").split(",") if o.strip()]
MAX_PARALLEL_SCANS = 2

store = ScanStore(DB_PATH)
_slots = threading.BoundedSemaphore(MAX_PARALLEL_SCANS)


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Load the OCR model in the background so the first scan is not slow.
    threading.Thread(target=ocr.available, daemon=True).start()
    yield


app = FastAPI(title="Satya KYC API", version="1.0.0", lifespan=lifespan)


@app.middleware("http")
async def reject_oversized(request: Request, call_next):
    """Refuse a declared oversized body before it is read. The endpoint checks the real size too."""
    length = request.headers.get("content-length", "")
    if length.isdigit() and int(length) > MAX_BYTES + 100_000:
        return JSONResponse({"detail": "File is larger than 10 MB."}, status_code=413)
    return await call_next(request)


# Added last so it wraps the middleware above and its error responses carry CORS headers too.
app.add_middleware(
    CORSMiddleware, allow_origins=ORIGINS, allow_methods=["GET", "POST", "PUT", "DELETE"], allow_headers=["*"]
)


@app.get("/api/health")
def health() -> dict[str, object]:
    return {"status": "ok", "version": app.version, "ocr": ocr.available()}


@app.post("/api/analyze")
def analyze_document(
    file: Annotated[UploadFile, File()],
    doc_type: Annotated[Literal["auto", "aadhaar", "pan", "passport", "payslip", "utility"], Form()] = "auto",
) -> AnalysisResult:
    data = file.file.read(MAX_BYTES + 1)
    if not _slots.acquire(timeout=30):
        raise HTTPException(503, "The server is busy. Please try again in a moment.")
    try:
        result = analyze(data, doc_type)
    except IntakeError as exc:
        raise HTTPException(exc.status, str(exc)) from exc
    except Exception as exc:
        log.exception("Analysis failed")
        raise HTTPException(500, "The analysis failed unexpectedly. Please try another file.") from exc
    finally:
        _slots.release()
    store.add(result)
    return result


@app.get("/api/scans")
def list_scans(
    limit: Annotated[int, Query(ge=1, le=100)] = 25,
    offset: Annotated[int, Query(ge=0)] = 0,
    verdict: Verdict | None = None,
    doc_type: DocType | None = None,
    review: Literal["awaiting", "approved", "rejected"] | None = None,
) -> dict[str, int | list[ScanRecord]]:
    total, items = store.list(limit, offset, verdict, doc_type, review)
    return {"total": total, "items": items}


@app.put("/api/scans/{scan_id}/decision")
def decide(scan_id: str, body: DecisionRequest) -> ScanRecord:
    record = store.decide(scan_id, body.decision, body.note)
    if record is None:
        raise HTTPException(404, "This scan is no longer in the history, so the decision was not saved.")
    return record


@app.delete("/api/scans")
def clear_scans() -> dict[str, int]:
    return {"deleted": store.clear()}


@app.get("/api/stats")
def get_stats() -> dict:
    return store.stats()
