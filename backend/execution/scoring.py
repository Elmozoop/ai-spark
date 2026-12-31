"""Stage 5: combine the signals into one score, a verdict and a plain-language explanation."""

from .models import Signal, Verdict

GENUINE_MAX = 30
REVIEW_FLOOR = 35  # lowest score that still asks for a manual review
SUSPICIOUS_MAX = 65
# Highest weight each check can carry, used to report how much of the pipeline really ran.
FULL_WEIGHT = {"integrity": 5, "document_type": 10, "fields": 25, "pixels": 30, "metadata": 15, "qr": 30}
CORROBORATION_BONUS = 8


def score(signals: list[Signal]) -> int:
    """Weighted average of the checks that ran, raised to the floor of the most serious finding.

    The floor stops one decisive finding from being averaged away by clean checks. Each further
    finding with a floor adds a little, because independent problems support each other.
    """
    ran = [s for s in signals if s.status != "skipped" and s.weight > 0]
    total = sum(s.weight for s in ran)
    average = sum(s.risk * s.weight for s in ran) / total if total else 50
    floors = [s.floor for s in signals if s.floor]
    if not floors:
        return round(average)
    return min(100, round(max(average, max(floors) + CORROBORATION_BONUS * (len(floors) - 1))))


def verdict_for(value: int) -> Verdict:
    return "genuine" if value <= GENUINE_MAX else "suspicious" if value <= SUSPICIOUS_MAX else "forged"


def coverage(signals: list[Signal]) -> float:
    ran = sum(FULL_WEIGHT[s.id] for s in signals if s.status != "skipped")
    return round(ran / sum(FULL_WEIGHT.values()), 2)


def explain(value: int, verdict: Verdict, signals: list[Signal]) -> str:
    opening = {
        "genuine": f"No signs of tampering were found. Risk score {value}/100.",
        "suspicious": f"This document needs a manual review. Risk score {value}/100.",
        "forged": f"There is strong evidence that this document was altered or is invalid. Risk score {value}/100.",
    }[verdict]
    problems = sorted(
        (s for s in signals if s.floor or s.status in ("fail", "warn")), key=lambda s: (-s.floor, -s.risk)
    )
    parts = [opening, *(f"{s.title}: {s.summary}" for s in problems)]
    if not problems:
        parts += [f"{s.title}: {s.summary}" for s in signals if s.status == "pass" and s.id != "integrity"]
    if skipped := [s.title for s in signals if s.status == "skipped"]:
        parts.append(f"Not checked: {', '.join(skipped)}.")
    return " ".join(parts)
