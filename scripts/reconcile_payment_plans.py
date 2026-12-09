"""Compare payment-plan snapshots by source row and prepare a private review payload."""

import argparse
import csv
import json
from pathlib import Path


def plan_index(snapshot):
    rows = snapshot["payment_plan_milestones"]
    index = {(r["unit_id"], r["source_sheet"], r["source_row"]): r for r in rows}
    if len(rows) != len(index):
        raise ValueError("Payment plan has duplicate source rows")
    return index


def build_review(before, after):
    if {k: v for k, v in before.items() if k != "payment_plan_milestones"} != {
        k: v for k, v in after.items() if k != "payment_plan_milestones"
    }:
        raise ValueError("Non-payment-plan data changed")
    old, new = plan_index(before), plan_index(after)
    return [
        {"before": old.get(key), "after": new.get(key)}
        for key in sorted(old.keys() | new.keys())
        if old.get(key) != new.get(key)
    ]


def spreadsheet_text(value):
    if isinstance(value, str) and value.lstrip().startswith(("=", "+", "-", "@")):
        return "'" + value
    return value


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("before", type=Path)
    parser.add_argument("after", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    before, after = (json.loads(p.read_text(encoding="utf-8")) for p in (args.before, args.after))
    changes = build_review(before, after)
    args.output.mkdir(parents=True, exist_ok=True)
    with (args.output / "payment-plan-changes.json").open("w", encoding="utf-8") as f:
        json.dump(changes, f, ensure_ascii=True, separators=(",", ":"))
    fields = ("milestone_raw", "sequence_no", "due_percent", "due_amount")
    metadata = ("planName", "dueDate", "basisRaw", "totalAmount", "baseAmount")
    with (args.output / "payment-plan-changes.csv").open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["Unit", "Source sheet", "Source row", "Change",
                         *(f"{side}_{field}" for side in ("old", "new") for field in fields),
                         *metadata])
        for change in changes:
            old, new = change["before"] or {}, change["after"] or {}
            source = new or old
            cells = [source["unit_id"], source["source_sheet"], source["source_row"],
                     "Remove" if not new else "Add" if not old else "Update",
                     *(row.get(field) for row in (old, new) for field in fields),
                     *(new.get("raw_values", {}).get(field) for field in metadata)]
            writer.writerow(map(spreadsheet_text, cells))
    print(f"{len(changes)} changed rows across {len({(c['after'] or c['before'])['unit_id'] for c in changes})} units.")


if __name__ == "__main__":
    main()
