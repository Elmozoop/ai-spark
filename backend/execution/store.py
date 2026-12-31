"""Scan history in SQLite. Stores outcomes only: no images, file names or personal details."""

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


class ScanStore:
    def __init__(self, path: Path):
        path.parent.mkdir(parents=True, exist_ok=True)
        self.path = path
        with self._connect() as db:
            db.executescript(SCHEMA)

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
                "INSERT INTO scans VALUES (?, ?, ?, ?, ?, ?, ?)",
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

    def list(self, limit: int, offset: int, verdict: str | None, doc_type: str | None) -> tuple[int, list[ScanRecord]]:
        clauses, args = [], []
        for column, value in (("verdict", verdict), ("doc_type", doc_type)):
            if value:
                clauses.append(f"{column} = ?")
                args.append(value)
        where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        with self._connect() as db:
            total = db.execute(f"SELECT COUNT(*) FROM scans {where}", args).fetchone()[0]
            rows = db.execute(
                f"SELECT * FROM scans {where} ORDER BY created_at DESC, rowid DESC LIMIT ? OFFSET ?",
                [*args, limit, offset],
            ).fetchall()
        return total, [ScanRecord(**{**dict(r), "signals": json.loads(r["signals"])}) for r in rows]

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
            "signals": signals,
        }
