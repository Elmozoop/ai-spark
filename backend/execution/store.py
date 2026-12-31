"""Scan history in SQLite. Stores outcomes and review decisions: no images, file names or document text."""

import json
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta
from pathlib import Path

from .models import AnalysisResult, ScanRecord

SCHEMA = """
CREATE TABLE IF NOT EXISTS scans (
    id TEXT PRIMARY KEY, created_at TEXT NOT NULL, doc_type TEXT NOT NULL, verdict TEXT NOT NULL,
    score INTEGER NOT NULL, duration_ms INTEGER NOT NULL, signals TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS scans_created ON scans (created_at DESC);
"""


# Added after the first release, so existing databases gain them on startup.
NEW_COLUMNS = {"decision": "TEXT", "note": "TEXT NOT NULL DEFAULT ''", "decided_at": "TEXT"}
AWAITING_REVIEW = "verdict = 'suspicious' AND decision IS NULL"


def _record(row: sqlite3.Row) -> ScanRecord:
    return ScanRecord(**{**dict(row), "signals": json.loads(row["signals"])})


class ScanStore:
    def __init__(self, path: Path):
        path.parent.mkdir(parents=True, exist_ok=True)
        self.path = path
        with self._connect() as db:
            db.executescript(SCHEMA)
            existing = {row["name"] for row in db.execute("PRAGMA table_info(scans)")}
            for name, definition in NEW_COLUMNS.items():
                if name not in existing:
                    db.execute(f"ALTER TABLE scans ADD COLUMN {name} {definition}")

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        db = sqlite3.connect(self.path, timeout=10)
        db.row_factory = sqlite3.Row
        try:
            with db:  # commits, or rolls back on error
                yield db
        finally:
            db.close()

    def add(self, result: AnalysisResult) -> None:
        statuses = json.dumps({s.id: s.status for s in result.signals})
        with self._connect() as db:
            db.execute(
                "INSERT INTO scans (id, created_at, doc_type, verdict, score, duration_ms, signals)"
                " VALUES (?, ?, ?, ?, ?, ?, ?)",
                (
                    result.id,
                    result.created_at,
                    result.doc_type,
                    result.verdict,
                    result.score,
                    sum(result.timings_ms.values()),
                    statuses,
                ),
            )

    def list(
        self, limit: int, offset: int, verdict: str | None, doc_type: str | None, review: str | None = None
    ) -> tuple[int, list[ScanRecord]]:
        clauses, args = [], []
        for column, value in (("verdict", verdict), ("doc_type", doc_type)):
            if value:
                clauses.append(f"{column} = ?")
                args.append(value)
        if review == "awaiting":
            clauses.append(AWAITING_REVIEW)
        elif review:
            clauses.append("decision = ?")
            args.append(review)
        where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        with self._connect() as db:
            total = db.execute(f"SELECT COUNT(*) FROM scans {where}", args).fetchone()[0]
            rows = db.execute(
                f"SELECT * FROM scans {where} ORDER BY created_at DESC, rowid DESC LIMIT ? OFFSET ?",
                [*args, limit, offset],
            ).fetchall()
        return total, [_record(row) for row in rows]

    def decide(self, scan_id: str, decision: str, note: str) -> ScanRecord | None:
        """Record a reviewer's decision, replacing any earlier one. None when the scan is unknown."""
        now = datetime.now(UTC).isoformat(timespec="seconds")
        with self._connect() as db:
            db.execute(
                "UPDATE scans SET decision = ?, note = ?, decided_at = ? WHERE id = ?",
                (decision, note.strip(), now, scan_id),
            )
            row = db.execute("SELECT * FROM scans WHERE id = ?", (scan_id,)).fetchone()
        return _record(row) if row else None

    def clear(self) -> int:
        with self._connect() as db:
            return db.execute("DELETE FROM scans").rowcount

    def stats(self) -> dict:
        since = (datetime.now(UTC) - timedelta(hours=24)).isoformat(timespec="seconds")
        with self._connect() as db:
            total, average, duration = db.execute("SELECT COUNT(*), AVG(score), AVG(duration_ms) FROM scans").fetchone()
            verdicts = dict(db.execute("SELECT verdict, COUNT(*) FROM scans GROUP BY verdict").fetchall())
            recent = dict(
                db.execute(
                    "SELECT verdict, COUNT(*) FROM scans WHERE created_at >= ? GROUP BY verdict", (since,)
                ).fetchall()
            )
            awaiting = db.execute(f"SELECT COUNT(*) FROM scans WHERE {AWAITING_REVIEW}").fetchone()[0]
            signals: dict[str, dict[str, int]] = {}
            for (raw,) in db.execute("SELECT signals FROM scans"):
                for name, status in json.loads(raw).items():
                    entry = signals.setdefault(name, {"ran": 0, "flagged": 0})
                    entry["ran"] += status != "skipped"
                    entry["flagged"] += status in ("warn", "fail")
        names = ("genuine", "suspicious", "forged")
        return {
            "total": total,
            "average_score": round(average or 0, 1),
            "average_duration_ms": round(duration or 0),
            "verdicts": {n: verdicts.get(n, 0) for n in names},
            "last_24h": {n: recent.get(n, 0) for n in names},
            "awaiting_review": awaiting,
            "signals": signals,
        }
