"""Data contract shared by every pipeline stage and by the frontend."""

from typing import Literal

from pydantic import BaseModel, Field

DocType = Literal["aadhaar", "pan", "passport", "payslip", "utility", "unknown"]
Verdict = Literal["genuine", "suspicious", "forged"]
# pass: ran, nothing wrong. info: ran, nothing conclusive. warn / fail: found a problem.
# skipped: could not run, so it carries no weight in the score.
Decision = Literal["approved", "rejected"]
Status = Literal["pass", "info", "warn", "fail", "skipped"]


class Signal(BaseModel):
    id: str
    title: str
    status: Status
    summary: str
    risk: int = Field(0, ge=0, le=100)
    weight: float = 0
    # Minimum overall score this finding forces, however clean the other signals are.
    floor: int = 0
    evidence: list[str] = []


class CrossCheck(BaseModel):
    field: str
    printed: str | None
    qr: str | None
    status: Literal["match", "mismatch", "unclear"]


class AnalysisResult(BaseModel):
    id: str
    created_at: str
    doc_type: DocType
    doc_type_source: Literal["detected", "selected", "none"]
    verdict: Verdict
    score: int
    # Share of the total signal weight that actually ran, 0 to 1.
    coverage: float
    explanation: str
    signals: list[Signal]
    fields: dict[str, str]
    cross_checks: list[CrossCheck]
    preview: str
    heatmap: str | None
    timings_ms: dict[str, int]
    page_count: int


class ScanRecord(BaseModel):
    """What is persisted. Deliberately has no file name, field values or images."""

    id: str
    created_at: str
    doc_type: DocType
    verdict: Verdict
    score: int
    duration_ms: int
    signals: dict[str, Status]
    # The reviewer's own conclusion. It never changes the verdict, which stays as the pipeline gave it.
    decision: Decision | None = None
    note: str = ""
    decided_at: str | None = None


class DecisionRequest(BaseModel):
    decision: Decision
    note: str = Field("", max_length=280)
