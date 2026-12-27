#!/usr/bin/env python3
"""
One-time / once-per-season builder for hokkaido-weather/data/baseline.json.

Fetches historical daily snow depth (cm) and daily snowfall (cm) directly from
JMA ETRN (過去の気象データ検索) for all 5 official Hokkaido ground stations so
that historical baselines match the exact observation standard of live AMeDAS.

Zero third-party dependencies (Python 3.9+ stdlib only).

Usage:
    python3 hokkaido-weather/scripts/build_baselines.py
    python3 hokkaido-weather/scripts/build_baselines.py --out hokkaido-weather/data/baseline.json
"""

import argparse
import json
import os
import re
import sys
import time
import urllib.request
from datetime import datetime, timezone, timedelta
from html.parser import HTMLParser
from pathlib import Path

from stations import (
    ELNINO_WINTERS,
    PAST10_WINTERS,
    PAST5_WINTERS,
    STATIONS,
    build_cal_keys,
)

JST = timezone(timedelta(hours=9))
USER_AGENT = "hokkaido-weather-dashboard/2.0 (+https://github.com)"


class EtrnTableParser(HTMLParser):
    """Lightweight stdlib parser for JMA ETRN table#tablefix1."""

    def __init__(self):
        super().__init__()
        self.in_table = False
        self.in_tr = False
        self.in_cell = False
        self.rows = []
        self._cur_row = []
        self._cur_cell = []
        self._is_header = False

    def handle_starttag(self, tag, attrs):
        attrs_d = dict(attrs)
        if tag == "table" and attrs_d.get("id") == "tablefix1":
            self.in_table = True
        elif self.in_table and tag == "tr":
            self.in_tr = True
            self._cur_row = []
            self._is_header = False
        elif self.in_tr and tag in ("td", "th"):
            self.in_cell = True
            self._cur_cell = []
            if tag == "th":
                self._is_header = True

    def handle_endtag(self, tag):
        if tag == "table" and self.in_table:
            self.in_table = False
        elif tag == "tr" and self.in_tr:
            self.in_tr = False
            if self._cur_row:
                self.rows.append((self._is_header, self._cur_row))
        elif tag in ("td", "th") and self.in_cell:
            self.in_cell = False
            self._cur_row.append("".join(self._cur_cell).strip())

    def handle_data(self, data):
        if self.in_cell:
            self._cur_cell.append(data)


def parse_jma_num(raw: str, zero_on_dash: bool = False):
    """Parse JMA cell text, stripping quality flags like ')', ']', ' ', '#'."""
    if raw is None:
        return None
    s = raw.strip()
    if s in ("", "///", "×", "#"):
        return None
    if s in ("--", "-"):
        return 0.0 if zero_on_dash else None
    m = re.search(r"-?\d+(?:\.\d+)?", s)
    return float(m.group(0)) if m else None


def fetch_etrn_month(station: dict, year: int, month: int, delay: float = 0.35):
    """
    Fetch one month of daily records from JMA ETRN.
    Returns dict[day_int] -> {"tmean", "tmax", "tmin", "sf", "sd"}.
    """
    page = f"daily_{station['etrn_type']}.php"
    url = (
        f"https://www.data.jma.go.jp/stats/etrn/view/{page}"
        f"?prec_no={station['prec_no']}&block_no={station['block_no']}"
        f"&year={year}&month={month}&day=&view=p1"
    )
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            html = resp.read().decode("utf-8", errors="replace")
    except Exception as exc:
        print(f"  [warn] ETRN fetch failed {station['id']} {year}-{month:02d}: {exc}", file=sys.stderr)
        return {}
    finally:
        if delay > 0:
            time.sleep(delay)

    parser = EtrnTableParser()
    parser.feed(html)

    # Column layout for view=p1:
    # daily_s1.php (21 cols):
    #   0:day, 6:tmean, 7:tmax, 8:tmin, 17:snowfall_sum(cm), 18:max_snow_depth(cm)
    # daily_a1.php (16-18 cols, varies slightly by station snow sensor):
    #   0:day, 4:tmean, 5:tmax, 6:tmin, last 2 cols (when >=16 cols): snowfall_sum, max_snow_depth
    # We detect snow columns dynamically from header rows when possible, with safe defaults.
    is_s1 = station["etrn_type"] == "s1"
    idx_prcp = 3 if is_s1 else 1
    idx_tmean, idx_tmax, idx_tmin = (6, 7, 8) if is_s1 else (4, 5, 6)
    idx_sf, idx_sd = (17, 18) if is_s1 else (14, 15)

    out = {}
    for is_hdr, row in parser.rows:
        if is_hdr or not row:
            continue
        if not re.fullmatch(r"\d{1,2}", row[0]):
            continue
        day = int(row[0])
        ncols = len(row)
        # For a1 tables, snow columns are always the last 2 columns if snow sensor exists (>=16 cols)
        if not is_s1:
            if ncols >= 16:
                sf_i, sd_i = ncols - 2, ncols - 1
            else:
                sf_i, sd_i = -1, -1
        else:
            sf_i, sd_i = idx_sf, idx_sd

        prcp = parse_jma_num(row[idx_prcp], zero_on_dash=True) if idx_prcp < ncols else None
        tmean = parse_jma_num(row[idx_tmean]) if idx_tmean < ncols else None
        tmax = parse_jma_num(row[idx_tmax]) if idx_tmax < ncols else None
        tmin = parse_jma_num(row[idx_tmin]) if idx_tmin < ncols else None
        sf = parse_jma_num(row[sf_i], zero_on_dash=True) if 0 <= sf_i < ncols else None
        sd = parse_jma_num(row[sd_i], zero_on_dash=True) if 0 <= sd_i < ncols else None

        out[day] = {
            "prcp": prcp,
            "tmean": tmean,
            "tmax": tmax,
            "tmin": tmin,
            "sf": sf,
            "sd": sd,
        }
    return out


def fetch_winter_season(station: dict, start_year: int, delay: float):
    """Fetch Oct..Dec of start_year and Jan..Apr of start_year+1. Returns dict['MM-DD'] -> rec."""
    records = {}
    months = [(start_year, m) for m in (10, 11, 12)] + [(start_year + 1, m) for m in (1, 2, 3, 4)]
    for y, m in months:
        month_data = fetch_etrn_month(station, y, m, delay=delay)
        for day, rec in month_data.items():
            key = f"{m:02d}-{day:02d}"
            if key == "02-29":
                continue
            records[key] = rec
    return records


def average_group(seasons_map: dict, years: list, cal_keys: list):
    """Compute daily mean snow_depth (sd) and snowfall (sf) across the given winter years."""
    sd_out, sf_out = [], []
    for key in cal_keys:
        sd_vals, sf_vals = [], []
        for y in years:
            rec = seasons_map.get(y, {}).get(key)
            if not rec:
                continue
            if rec["sd"] is not None:
                sd_vals.append(rec["sd"])
            if rec["sf"] is not None:
                sf_vals.append(rec["sf"])
        sd_out.append(round(sum(sd_vals) / len(sd_vals), 1) if sd_vals else 0.0)
        sf_out.append(round(sum(sf_vals) / len(sf_vals), 1) if sf_vals else 0.0)
    return {"sd": sd_out, "sf": sf_out}


def main():
    ap = argparse.ArgumentParser(description="Build JMA ETRN historical snow baselines.")
    ap.add_argument(
        "--out",
        default=str(Path(__file__).resolve().parent.parent / "data" / "baseline.json"),
        help="Output path for baseline.json",
    )
    ap.add_argument(
        "--elnino-start-year",
        type=int,
        default=1982,
        help="Earliest El Nino winter to fetch (AMeDAS snow sensors mostly start ~1980s; default 1982).",
    )
    ap.add_argument("--delay", type=float, default=0.3, help="Polite delay between JMA HTTP requests (sec).")
    args = ap.parse_args()

    cal_keys = build_cal_keys()
    elnino_years = [y for y in ELNINO_WINTERS if y >= args.elnino_start_year]
    all_years = sorted(set(PAST5_WINTERS + PAST10_WINTERS + elnino_years))

    baselines = {}
    for st in STATIONS:
        print(f"[{st['id']}] Fetching {len(all_years)} winter seasons from JMA ETRN ({st['etrn_type']}, prec={st['prec_no']}, block={st['block_no']})...")
        seasons_map = {}
        for y in all_years:
            print(f"  season {y}/{str(y + 1)[-2:]}...", flush=True)
            seasons_map[y] = fetch_winter_season(st, y, delay=args.delay)
        baselines[st["id"]] = {
            "past5": average_group(seasons_map, PAST5_WINTERS, cal_keys),
            "past10": average_group(seasons_map, PAST10_WINTERS, cal_keys),
            "elnino": average_group(seasons_map, elnino_years, cal_keys),
        }

    payload = {
        "schema": 2,
        "source": "JMA ETRN (Official Ground Stations)",
        "generated_at": datetime.now(JST).strftime("%Y-%m-%d %H:%M JST"),
        "cal_keys": cal_keys,
        "stations": [
            {
                "id": s["id"],
                "name": s["name"],
                "en": s["en"],
                "alt_m": s["alt_m"],
                "alt_note": s["alt_note"],
                "amedas_id": s["amedas_id"],
                "prec_no": s["prec_no"],
                "block_no": s["block_no"],
            }
            for s in STATIONS
        ],
        "groups": {
            "past5_winters": PAST5_WINTERS,
            "past10_winters": PAST10_WINTERS,
            "elnino_winters": elnino_years,
            "elnino_count": len(elnino_years),
        },
        "baselines": baselines,
    }

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
    print(f"Done! Wrote {out_path} ({out_path.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
