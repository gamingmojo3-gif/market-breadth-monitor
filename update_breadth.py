#!/usr/bin/env python3
"""Build a calendar-period S&P 500 sector breadth snapshot for Market Breadth Monitor.

Install once:  python -m pip install yfinance pandas tzdata
Run:           python update_breadth.py
Then import breadth-snapshot.csv in the dashboard.

Optional: python update_breadth.py --date 2026-12-17 --output breadth-snapshot.csv
This uses *current* constituents, not historical membership. Returns are based on
Yahoo Finance daily Close (split-adjusted, dividends not reinvested). Only
securities with comparable closes at both exact SPY-defined endpoints count.
"""
import argparse
import csv
import datetime as dt
import io
import pathlib
import sys
import urllib.request
from zoneinfo import ZoneInfo

try:
    import pandas as pd
    import yfinance as yf
except ImportError:
    raise SystemExit("Install dependencies: python -m pip install yfinance pandas tzdata")

SOURCE_URL = "https://raw.githubusercontent.com/lawcal/sp500-components-history/main/data/sp500_components.csv"
SECTORS = {
    "information_technology": "XLK", "technology": "XLK",
    "energy": "XLE", "industrials": "XLI",
    "communication_services": "XLC", "telecommunication_services": "XLC",
    "financials": "XLF", "utilities": "XLU",
    "consumer_discretionary": "XLY", "materials": "XLB",
    "real_estate": "XLRE", "health_care": "XLV", "healthcare": "XLV",
    "consumer_staples": "XLP",
}
ETFS = list(dict.fromkeys(SECTORS.values()))
SOURCE = "Yahoo Finance via yfinance; lawcal current S&P 500 constituents"

def constituents():
    req = urllib.request.Request(SOURCE_URL, headers={"User-Agent": "MarketBreadthMonitor/1.0"})
    with urllib.request.urlopen(req, timeout=45) as response:
        raw = response.read().decode("utf-8-sig")
    rows = list(csv.DictReader(io.StringIO(raw)))
    universe = {}
    for r in rows:
        symbol = r["symbol"].strip().upper().replace(".", "-")
        sector = r["sector"].strip().lower().replace(" ", "_").replace("-", "_")
        if sector not in SECTORS:
            raise ValueError(f"Unknown sector {sector!r} for {symbol}; update SECTORS before running.")
        if symbol in universe:
            raise ValueError(f"Duplicate constituent: {symbol}")
        universe[symbol] = SECTORS[sector]
    if not 450 <= len(universe) <= 550 or set(universe.values()) != set(ETFS):
        raise ValueError("Constituent list did not pass size/sector validation.")
    return universe

def close_prices(symbols, start, end):
    chunks = []
    for offset in range(0, len(symbols), 60):
        batch = symbols[offset:offset+60]
        print(f"Downloading {offset + 1}–{offset + len(batch)} of {len(symbols)} ticker histories", flush=True)
        try:
            frame = yf.download(batch, start=start.isoformat(), end=end.isoformat(),
                                interval="1d", auto_adjust=False, progress=False,
                                group_by="column", threads=True, timeout=30)
            if frame.empty:
                continue
            if isinstance(frame.columns, pd.MultiIndex):
                prices = frame["Close"] if "Close" in frame.columns.get_level_values(0) else frame.xs("Close", level=1, axis=1)
            else:
                prices = frame[["Close"]].rename(columns={"Close": batch[0]})
            prices.index = pd.to_datetime(prices.index).tz_localize(None).normalize()
            chunks.append(prices)
        except Exception as exc:
            print(f"Batch failed: {exc}", file=sys.stderr)
    if not chunks:
        raise ValueError("No price histories could be retrieved.")
    return pd.concat(chunks, axis=1).sort_index()

def comparison(price, symbol, start, end):
    if symbol not in price or start not in price.index or end not in price.index:
        return None
    a, b = price.at[start, symbol], price.at[end, symbol]
    if pd.isna(a) or pd.isna(b) or not a > 0 or not b > 0:
        return None
    return (float(b) / float(a) - 1) * 100

def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--date", type=dt.date.fromisoformat, help="End on or before this calendar date.")
    ap.add_argument("--output", default="breadth-snapshot.csv")
    args = ap.parse_args()
    now = dt.datetime.now(ZoneInfo("America/New_York"))
    if args.date and args.date > now.date():
        raise ValueError("Requested date is in the future.")
    # Exclude today's partial session; allow time for the daily close to settle.
    cutoff = now.date() if now.time() >= dt.time(16, 30) else now.date() - dt.timedelta(days=1)
    requested = min(args.date, cutoff) if args.date else cutoff
    start = requested - dt.timedelta(days=410)
    end = requested + dt.timedelta(days=1)
    universe = constituents()
    symbols = sorted(set(universe) | set(ETFS) | {"SPY", "RSP"})
    prices = close_prices(symbols, start, end)
    if "SPY" not in prices or len(prices["SPY"].dropna()) < 2:
        raise ValueError("SPY closes are missing; cannot establish common session endpoints.")
    sessions = prices.index[prices["SPY"].notna()]
    latest = sessions[-1]
    if (requested - latest.date()).days > 4:
        raise ValueError(f"Latest SPY close {latest.date()} is stale relative to {requested}. No snapshot exported.")
    week_start = latest - pd.Timedelta(days=latest.weekday())
    month_start = latest.replace(day=1)
    year_start = latest.replace(month=1, day=1)
    starts = {"daily": sessions[-2]}
    for label, threshold in (("weekly", week_start), ("monthly", month_start), ("yearly", year_start)):
        before = sessions[sessions < threshold]
        if len(before) == 0:
            raise ValueError(f"No baseline session for {label}.")
        starts[label] = before[-1]
    records = []
    for period, baseline in starts.items():
        values = {symbol: comparison(prices, symbol, baseline, latest) for symbol in symbols}
        for ticker in ["SPY", "RSP", *ETFS]:
            members = list(universe) if ticker == "SPY" else [] if ticker == "RSP" else [s for s, sector in universe.items() if sector == ticker]
            valid = [values[symbol] for symbol in members if values[symbol] is not None]
            higher = sum(v > 1e-10 for v in valid) if members else None
            observed = len(valid) if members else None
            total = len(members) if members else None
            change = values.get(ticker)
            records.append({"period": period, "ticker": ticker,
                            "change": "" if change is None else round(change, 5),
                            "higher": higher, "observed": observed, "total": total,
                            "date": latest.date().isoformat(), "source": SOURCE})
            if members and observed / total < 0.95:
                print(f"WARNING {period} {ticker}: {observed}/{total} constituents covered.", file=sys.stderr)
        print(f"{period}: {baseline.date()} to {latest.date()}")
    path = pathlib.Path(args.output)
    with path.open("w", encoding="utf-8", newline="") as file:
        writer = csv.DictWriter(file, fieldnames=["period", "ticker", "change", "higher", "observed", "total", "date", "source"])
        writer.writeheader()
        writer.writerows(records)
    print(f"Saved {path.resolve()}. Import this CSV into Market Breadth Monitor.")

if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        raise SystemExit(f"Could not refresh data: {exc}") from exc

