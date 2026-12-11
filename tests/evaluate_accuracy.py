"""CLI accuracy benchmark script evaluating Gemini AI on the 20 manually labelled test tickets."""

from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))

from backend.config import settings  # noqa: E402
from backend.gemini_service import AIClassificationError, classify_ticket  # noqa: E402


def main() -> None:
    dataset = json.loads(settings.TEST_DATASET_PATH.read_text(encoding="utf-8"))
    results = []
    cat_hits = prio_hits = sent_hits = team_hits = 0
    evaluated = failed = 0

    print(f"Running live Gemini evaluation ({settings.GEMINI_MODEL}) on {len(dataset)} labelled tickets...\n")

    for item in dataset:
        try:
            pred = classify_ticket(item["customer"], item["subject"], item["message"])
            c_ok = pred.category.value == item["expected_category"]
            p_ok = pred.priority.value == item["expected_priority"]
            s_ok = pred.sentiment.value == item["expected_sentiment"]
            t_ok = pred.assigned_team.value == item["expected_team"]

            cat_hits += int(c_ok)
            prio_hits += int(p_ok)
            sent_hits += int(s_ok)
            team_hits += int(t_ok)
            evaluated += 1

            status_tag = "PASS" if (c_ok and p_ok and s_ok and t_ok) else "PARTIAL"
            print(f"  [#{item['id']:02d}] {status_tag:7s} | {item['subject']}")

            results.append(
                {
                    "id": item["id"],
                    "subject": item["subject"],
                    "expected": {
                        "category": item["expected_category"],
                        "priority": item["expected_priority"],
                        "sentiment": item["expected_sentiment"],
                        "team": item["expected_team"],
                    },
                    "predicted": {
                        "category": pred.category.value,
                        "priority": pred.priority.value,
                        "sentiment": pred.sentiment.value,
                        "team": pred.assigned_team.value,
                    },
                    "matches": {
                        "category": c_ok,
                        "priority": p_ok,
                        "sentiment": s_ok,
                        "team": t_ok,
                    },
                }
            )
        except AIClassificationError as exc:
            failed += 1
            print(f"  [#{item['id']:02d}] ERROR   | {item['subject']} -> {exc}")
            results.append({"id": item["id"], "subject": item["subject"], "error": str(exc)})

    denom = max(evaluated, 1)
    cat_acc = round((cat_hits / denom) * 100, 1) if evaluated else 0.0
    prio_acc = round((prio_hits / denom) * 100, 1) if evaluated else 0.0
    sent_acc = round((sent_hits / denom) * 100, 1) if evaluated else 0.0
    team_acc = round((team_hits / denom) * 100, 1) if evaluated else 0.0
    overall_acc = round(((cat_hits + prio_hits + sent_hits + team_hits) / (4 * denom)) * 100, 1) if evaluated else 0.0

    report = {
        "model": settings.GEMINI_MODEL,
        "evaluated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "evaluated_count": evaluated,
        "failed_count": failed,
        "overall_accuracy": overall_acc,
        "category_accuracy": cat_acc,
        "priority_accuracy": prio_acc,
        "sentiment_accuracy": sent_acc,
        "team_accuracy": team_acc,
        "results": results,
    }

    output_path = BASE_DIR / "tests" / "evaluation_report.json"
    output_path.write_text(json.dumps(report, indent=2), encoding="utf-8")

    print("\n--- Evaluation Summary ---")
    print(f"Evaluated:          {evaluated}/{len(dataset)} (Failed: {failed})")
    print(f"Overall Accuracy:   {overall_acc}%")
    print(f"Category Accuracy:  {cat_acc}%")
    print(f"Priority Accuracy:  {prio_acc}%")
    print(f"Sentiment Accuracy: {sent_acc}%")
    print(f"Team Accuracy:      {team_acc}%")
    print(f"\nDetailed report saved to: {output_path}")


if __name__ == "__main__":
    main()
