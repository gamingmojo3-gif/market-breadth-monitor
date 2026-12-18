"""Reject incomplete, invalid or regressive shared market snapshots."""
import argparse
import csv
import datetime as dt
import math
from pathlib import Path

PERIODS = {"daily", "weekly", "monthly", "yearly"}
TICKERS = {"SPY", "RSP", "XLK", "XLE", "XLI", "XLC", "XLF", "XLU",
           "XLY", "XLB", "XLRE", "XLV", "XLP"}

def validate(path, allow_seed=False):
    with Path(path).open(encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    keys = [(r["period"], r["ticker"]) for r in rows]
    dates = {dt.date.fromisoformat(r["date"]) for r in rows}
    expected = {(p, t) for p in PERIODS for t in TICKERS}
    seed_keys = {("daily", t) for t in TICKERS}
    seed = allow_seed and set(keys) == seed_keys and dates == {dt.date(2026,12,17)}
    if len(dates) != 1 or len(keys) != len(set(keys)) or (not seed and set(keys) != expected):
        raise ValueError("Snapshot is missing or duplicating dates, tickers or periods.")
    for r in rows:
        if not r["source"].strip():
            raise ValueError("Missing source.")
        ticker = r["ticker"]
        if not (seed and ticker == "RSP"):
            change = float(r["change"])
            if not math.isfinite(change) or change < -100:
                raise ValueError(f"Invalid price change for {ticker}")
        if ticker != "RSP":
            higher, observed, total = (int(r[k]) for k in ("higher", "observed", "total"))
            threshold = .95 if ticker == "SPY" else .90
            if not (0 <= higher <= observed <= total and total > 0 and observed / total >= threshold):
                raise ValueError(f"Invalid or insufficient constituent coverage: {r['period']} {ticker}")
    return dates.pop()

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file")
    parser.add_argument("--allow-seed", action="store_true")
    parser.add_argument("--previous")
    args = parser.parse_args()
    date = validate(args.file, args.allow_seed)
    if args.previous and date < validate(args.previous, True):
        raise SystemExit("New snapshot is older than the previous publication.")
    print(f"Validated snapshot: {date}")
