#!/usr/bin/env python3
"""
Scheduled aggregator for hokkaido-weather/data/latest.json (GitHub Actions).

4-tier data architecture:
  1) Ground Obs (Past 30d + Today): JMA ETRN (daily) + JMA AMeDAS JSON (live today)
  2) Short-Range Forecast (Days 1-15):
     - Days 1-3 Temperature: Open-Meteo JMA Seamless / MSM 5km (with automatic fallback to ECMWF)
     - Days 4-15 Temperature & Days 1-15 Snow: Open-Meteo ECMWF IFS HRES 9km + ECMWF IFS 0.25° 51-member Ensemble
       (JMA MSM does not provide native snow_depth; Open-Meteo JMA snowfall is only a 0.7 cm/mm approx.)
  3) Delta Splicing:
     - Anchors ECMWF snow depth onto today's JMA AMeDAS ground observation S_obs(t0):
         S_hat(t) = max(0, S_obs(t0) + [S_ecmwf(t) - S_ecmwf(t0)])
     - Optional Days 16-35 GEFS coarse-grid trend, Delta-spliced onto S_hat(t15).
  4) Medium/Long-Range Outlook: JMA Official 1-Month Forecast (P1M/010100.json) + NOAA CPC ONI.

Zero third-party dependencies (Python 3.9+ stdlib only).
"""

import argparse
import gzip
import http.client
import json
import math
import random
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import zlib
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from build_baselines import fetch_etrn_month
from stations import STATIONS

JST = timezone(timedelta(hours=9))
USER_AGENT = "hokkaido-weather-dashboard/2.0 (+https://github.com)"


class RateLimitedError(RuntimeError):
    """Raised when an upstream API remains rate-limited (HTTP 429) after all retries."""


def http_get_text(url: str, timeout: int = 20, retries: int = 3) -> str:
    headers = {
        "User-Agent": USER_AGENT,
        "Accept-Encoding": "gzip, deflate",
    }
    last_exc = None
    for attempt in range(retries + 1):
        retry_after = None
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = resp.read()
                enc = (resp.headers.get("Content-Encoding") or "").lower().strip()
                if "gzip" in enc or raw[:2] == b"\x1f\x8b":
                    raw = gzip.decompress(raw)
                elif "deflate" in enc:
                    try:
                        raw = zlib.decompress(raw)
                    except zlib.error:
                        raw = zlib.decompress(raw, -zlib.MAX_WBITS)
                return raw.decode("utf-8", errors="replace")
        except urllib.error.HTTPError as exc:
            last_exc = exc
            if exc.code == 429:
                ra = exc.headers.get("Retry-After") if exc.headers else None
                if ra:
                    try:
                        retry_after = max(10.0, min(70.0, float(ra.strip())))
                    except ValueError:
                        retry_after = None
            elif exc.code != 408 and exc.code < 500:
                raise
        except (http.client.IncompleteRead, urllib.error.URLError, TimeoutError, OSError) as exc:
            last_exc = exc
        if attempt < retries:
            if isinstance(last_exc, urllib.error.HTTPError) and last_exc.code == 429:
                schedule = (20.0, 40.0, 65.0)
                base_wait = retry_after if retry_after is not None else schedule[min(attempt, len(schedule) - 1)]
                wait = base_wait + random.uniform(0.5, 3.5)
                print(
                    f"[warn] HTTP 429 on {url[:80]}... sleeping {wait:.1f}s (attempt {attempt + 1}/{retries})",
                    file=sys.stderr,
                    flush=True,
                )
            else:
                wait = 1.5 * (2 ** attempt)
            time.sleep(wait)
    if isinstance(last_exc, urllib.error.HTTPError) and last_exc.code == 429:
        raise RateLimitedError(f"HTTP 429 persisted after {retries} retries: {url[:100]}") from last_exc
    raise last_exc


def http_get_json(url: str, timeout: int = 20, retries: int = 3):
    return json.loads(http_get_text(url, timeout=timeout, retries=retries))


def r1(v):
    return round(float(v), 1) if v is not None else None


def avg(vals):
    clean = [v for v in vals if v is not None]
    return sum(clean) / len(clean) if clean else None


def pct(vals, p: float):
    clean = sorted(v for v in vals if v is not None)
    if not clean:
        return None
    k = (len(clean) - 1) * (p / 100.0)
    f = math.floor(k)
    c = math.ceil(k)
    if f == c:
        return clean[f]
    return clean[f] + (clean[c] - clean[f]) * (k - f)


# ---------------------------------------------------------------------------
# Layer 1: JMA AMeDAS (live today) + JMA ETRN (past 30 days)
# ---------------------------------------------------------------------------

def fetch_amedas_today(station: dict, today_jst: date):
    """
    Fetch today's 3-hourly JMA AMeDAS point JSON files up to current JST hour.
    Returns {"tmean", "tmax", "tmin", "sd", "sf", "obs_time"} or None on failure.
    """
    stnid = station["amedas_id"]
    ymd = today_jst.strftime("%Y%m%d")
    now_jst = datetime.now(JST)
    max_block = (now_jst.hour // 3) * 3 if now_jst.date() == today_jst else 21

    temps, snow_depths, snow1h_vals, prcp1h_vals = [], [], [], []
    latest_ts = None

    for h3 in range(0, max_block + 1, 3):
        url = f"https://www.jma.go.jp/bosai/amedas/data/point/{stnid}/{ymd}_{h3:02d}.json"
        try:
            data = http_get_json(url, timeout=12)
        except Exception:
            continue
        for ts_key in sorted(data.keys()):
            rec = data[ts_key]
            if not isinstance(rec, dict):
                continue
            t = rec.get("temp")
            if isinstance(t, list) and len(t) >= 2 and t[0] is not None and t[1] == 0:
                temps.append(float(t[0]))
                latest_ts = ts_key
            sd = rec.get("snow")
            if isinstance(sd, list) and len(sd) >= 2 and sd[0] is not None and sd[1] == 0:
                snow_depths.append(float(sd[0]))
            s1 = rec.get("snow1h")
            if isinstance(s1, list) and len(s1) >= 2 and s1[0] is not None and s1[1] == 0:
                # Only count hourly entries (MMSS == 0000) to avoid 10-min double-counting
                if ts_key.endswith("0000"):
                    snow1h_vals.append(float(s1[0]))
            p1 = rec.get("precipitation1h")
            if isinstance(p1, list) and len(p1) >= 2 and p1[0] is not None and p1[1] == 0:
                if ts_key.endswith("0000"):
                    prcp1h_vals.append(float(p1[0]))

    if not temps and not snow_depths:
        return None

    return {
        "tmean": r1(avg(temps)) if temps else None,
        "tmax": r1(max(temps)) if temps else None,
        "tmin": r1(min(temps)) if temps else None,
        "sd": r1(max(snow_depths)) if snow_depths else None,
        "sf": r1(sum(snow1h_vals)) if snow1h_vals else 0.0,
        "prcp": r1(sum(prcp1h_vals)) if prcp1h_vals else 0.0,
        "obs_time": latest_ts,
    }


def fetch_past_ground_obs(station: dict, dates_past: list, today_jst: date):
    """Fetch past 30d daily ground obs from JMA ETRN and overlay today's AMeDAS."""
    months_needed = sorted({(int(d[:4]), int(d[5:7])) for d in dates_past})
    etrn_by_date = {}
    for y, m in months_needed:
        try:
            mdata = fetch_etrn_month(station, y, m, delay=0.25)
        except Exception as exc:
            print(f"[warn] [{station['id']}] ETRN {y:04d}-{m:02d} fetch failed (skipping): {exc}", file=sys.stderr)
            continue
        for day_int, rec in mdata.items():
            etrn_by_date[f"{y:04d}-{m:02d}-{day_int:02d}"] = rec

    today_iso = today_jst.isoformat()
    amedas = fetch_amedas_today(station, today_jst)
    if amedas:
        prev = etrn_by_date.get(today_iso, {})
        etrn_by_date[today_iso] = {
            "tmean": amedas["tmean"] if amedas["tmean"] is not None else prev.get("tmean"),
            "tmax": amedas["tmax"] if amedas["tmax"] is not None else prev.get("tmax"),
            "tmin": amedas["tmin"] if amedas["tmin"] is not None else prev.get("tmin"),
            "sd": amedas["sd"] if amedas["sd"] is not None else prev.get("sd"),
            "sf": amedas["sf"] if amedas["sf"] is not None else prev.get("sf"),
            "prcp": amedas["prcp"] if amedas.get("prcp") is not None else prev.get("prcp"),
            "obs_time": amedas.get("obs_time"),
        }
    return etrn_by_date


# ---------------------------------------------------------------------------
# Layer 2 & 3: Open-Meteo JMA MSM (1-3d Temp) + ECMWF IFS HRES (9km) + Ensemble + GEFS
# ---------------------------------------------------------------------------

def daily_max_depth_cm(hourly_times, hourly_depths):
    by_day = {}
    for t, v in zip(hourly_times, hourly_depths):
        if v is None:
            continue
        d = t[:10]
        cm = float(v) * 100.0  # Open-Meteo snow_depth is in meters
        if d not in by_day or cm > by_day[d]:
            by_day[d] = cm
    return by_day


def fetch_open_meteo_layers():
    lats = ",".join(f"{s['lat']:.4f}" for s in STATIONS)
    lons = ",".join(f"{s['lon']:.4f}" for s in STATIONS)

    # 0) Optional JMA Seamless / MSM 5km (Days 1-3 temperature only; JMA has no native snow_depth)
    jma_list = None
    try:
        jma_url = (
            f"https://api.open-meteo.com/v1/jma"
            f"?latitude={lats}&longitude={lons}"
            f"&daily=temperature_2m_max,temperature_2m_min,temperature_2m_mean"
            f"&forecast_days=4&timezone=Asia/Tokyo"
        )
        jma_raw = http_get_json(jma_url, timeout=20)
        jma_list = jma_raw if isinstance(jma_raw, list) else [jma_raw]
    except Exception as exc:
        print(f"[warn] JMA 1-3d temp fetch skipped (falling back to ECMWF): {exc}", file=sys.stderr)

    # 1) ECMWF IFS HRES 9km (up to 15 days + past 31 days for smooth overlap/fallback)
    #    Pace requests slightly to avoid bursting Open-Meteo shared-IP limits.
    time.sleep(2.0)
    ecmwf_url = (
        f"https://api.open-meteo.com/v1/ecmwf"
        f"?latitude={lats}&longitude={lons}"
        f"&daily=temperature_2m_max,temperature_2m_min,temperature_2m_mean,snowfall_sum,precipitation_sum"
        f"&hourly=snow_depth&past_days=31&forecast_days=15&timezone=Asia/Tokyo"
    )
    try:
        ecmwf_raw = http_get_json(ecmwf_url, timeout=25, retries=4)
        ecmwf_list = ecmwf_raw if isinstance(ecmwf_raw, list) else [ecmwf_raw]
        if len(ecmwf_list) != len(STATIONS):
            raise ValueError(f"Expected {len(STATIONS)} ECMWF items, got {len(ecmwf_list)}")
    except Exception as exc:
        print(f"[warn] ECMWF HRES batch failed, falling back to per-station: {exc}", file=sys.stderr, flush=True)
        ecmwf_list = []
        for idx, s in enumerate(STATIONS):
            if idx > 0:
                time.sleep(2.5)
            single_url = (
                f"https://api.open-meteo.com/v1/ecmwf"
                f"?latitude={s['lat']:.4f}&longitude={s['lon']:.4f}"
                f"&daily=temperature_2m_max,temperature_2m_min,temperature_2m_mean,snowfall_sum,precipitation_sum"
                f"&hourly=snow_depth&past_days=31&forecast_days=15&timezone=Asia/Tokyo"
            )
            ecmwf_list.append(http_get_json(single_url, timeout=25, retries=3))

    # 2) ECMWF IFS 0.25° Ensemble (51 members, 15 days)
    #    Batch first; on failure fall back to per-station requests; degrade missing stations to None.
    time.sleep(2.0)
    ecmwf_ens_url = (
        f"https://ensemble-api.open-meteo.com/v1/ensemble"
        f"?latitude={lats}&longitude={lons}"
        f"&models=ecmwf_ifs025"
        f"&daily=temperature_2m_mean,snowfall_sum"
        f"&hourly=snow_depth&forecast_days=15&timezone=Asia/Tokyo"
    )
    ecmwf_ens_list = None
    try:
        ecmwf_ens_raw = http_get_json(ecmwf_ens_url, timeout=35)
        parsed = ecmwf_ens_raw if isinstance(ecmwf_ens_raw, list) else [ecmwf_ens_raw]
        if len(parsed) == len(STATIONS):
            ecmwf_ens_list = parsed
        else:
            raise ValueError(f"Expected {len(STATIONS)} ensemble items, got {len(parsed)}")
    except Exception as exc:
        print(f"[warn] ECMWF 51m batch failed, falling back to per-station: {exc}", file=sys.stderr)
        ecmwf_ens_list = []
        for s in STATIONS:
            single_url = (
                f"https://ensemble-api.open-meteo.com/v1/ensemble"
                f"?latitude={s['lat']:.4f}&longitude={s['lon']:.4f}"
                f"&models=ecmwf_ifs025"
                f"&daily=temperature_2m_mean,snowfall_sum"
                f"&hourly=snow_depth&forecast_days=15&timezone=Asia/Tokyo"
            )
            try:
                ecmwf_ens_list.append(http_get_json(single_url, timeout=30))
            except Exception as s_exc:
                print(f"[warn] [{s['id']}] ECMWF 51m degraded to None: {s_exc}", file=sys.stderr)
                ecmwf_ens_list.append(None)

    # 3) Optional GEFS 0.5° Ensemble (35 days, coarse extended trend for Days 16-35)
    time.sleep(2.0)
    gefs_list, land_map = None, {}
    try:
        gefs_url = (
            f"https://ensemble-api.open-meteo.com/v1/ensemble"
            f"?latitude={lats}&longitude={lons}"
            f"&models=gfs05"
            f"&daily=temperature_2m_max,temperature_2m_min,temperature_2m_mean,snowfall_sum,precipitation_sum"
            f"&hourly=snow_depth&forecast_days=35&timezone=Asia/Tokyo"
        )
        gefs_raw = http_get_json(gefs_url, timeout=30)
        gefs_list = gefs_raw if isinstance(gefs_raw, list) else [gefs_raw]

        land_stations = [s for s in STATIONS if s["land"]]
        if land_stations:
            llats = ",".join(f"{s['land'][0]:.4f}" for s in land_stations)
            llons = ",".join(f"{s['land'][1]:.4f}" for s in land_stations)
            land_url = (
                f"https://ensemble-api.open-meteo.com/v1/ensemble"
                f"?latitude={llats}&longitude={llons}"
                f"&models=gfs05&daily=snowfall_sum&hourly=snow_depth"
                f"&forecast_days=35&timezone=Asia/Tokyo"
            )
            land_raw = http_get_json(land_url, timeout=30)
            land_list = land_raw if isinstance(land_raw, list) else [land_raw]
            for s, item in zip(land_stations, land_list):
                land_map[s["id"]] = item
    except Exception as exc:
        print(f"[warn] GEFS extended fetch skipped: {exc}", file=sys.stderr)

    return ecmwf_list, ecmwf_ens_list, gefs_list, land_map, jma_list


# ---------------------------------------------------------------------------
# Layer 4: JMA Official 1-Month Forecast (P1M) + NOAA CPC ONI
# ---------------------------------------------------------------------------

def _parse_prob_triple(item: dict):
    """Parse top-level string/number below/normal/above values into [below, normal, above] ints."""
    vals = []
    for k in ("below", "normal", "above"):
        v = item.get(k)
        if v is None or v == "":
            return None
        try:
            vals.append(int(round(float(v))))
        except (ValueError, TypeError):
            return None
    return vals


def fetch_jma_p1m():
    """
    Fetch JMA Official 1-Month Forecast for Hokkaido (P1M/010100.json).
    Returns normalized dict for UI probability cards, or None if unavailable.
    """
    url = "https://www.jma.go.jp/bosai/season/data/P1M/010100.json"
    try:
        raw = http_get_json(url, timeout=15)
    except Exception as exc:
        print(f"[warn] JMA P1M fetch failed: {exc}", file=sys.stderr)
        return None

    published = raw.get("reportDatetime") or raw.get("publishingOffice") or ""
    headline = raw.get("headlineText") or raw.get("text") or ""
    period_text = ""
    if isinstance(raw.get("targetDateTime"), str):
        period_text = raw["targetDateTime"]

    temp_all = None
    temp_sea_japan = None
    temp_pacific = None
    snow_sea_japan = None
    precip_pacific = None

    if not period_text and isinstance(raw.get("targetDatetime"), str):
        period_text = raw["targetDatetime"]

    met_infos = raw.get("metInfos")
    if isinstance(met_infos, list) and met_infos and isinstance(met_infos[0], dict):
        if not period_text and isinstance(met_infos[0].get("targetDateTime"), str):
            period_text = met_infos[0]["targetDateTime"]
        items = met_infos[0].get("items") or []
        for item in items:
            if not isinstance(item, dict):
                continue
            if item.get("type") != "地域・期間平均平年偏差各階級の確率":
                continue
            probs = _parse_prob_triple(item)
            if not probs:
                continue
            area_code = str(item.get("areaCode") or "")
            kind = str(item.get("kind") or "")
            if area_code == "010100":
                if kind == "気温" and temp_all is None:
                    temp_all = probs
            elif area_code == "010101":
                if kind == "気温" and temp_sea_japan is None:
                    temp_sea_japan = probs
                elif kind == "降雪量" and snow_sea_japan is None:
                    snow_sea_japan = probs
            elif area_code == "010103":
                if kind == "気温" and temp_pacific is None:
                    temp_pacific = probs
                elif kind == "降水量" and precip_pacific is None:
                    precip_pacific = probs

    # JMA 1-month forecast publishes temperature probability at Hokkaido-wide level (010100)
    if temp_sea_japan is None:
        temp_sea_japan = temp_all
    if temp_pacific is None:
        temp_pacific = temp_all

    return {
        "source_url": url,
        "published_at": published[:16].replace("T", " ") if isinstance(published, str) else "",
        "period": period_text,
        "headline": str(headline)[:280] if headline else "",
        "temperature": temp_sea_japan,      # 日本海侧气温 [偏低%, 平年%, 偏高%]
        "temp_pacific": temp_pacific,       # 太平洋侧气温 [偏低%, 平年%, 偏高%]
        "snow_sea_japan": snow_sea_japan,   # 日本海侧降雪量 [偏少%, 平年%, 偏多%]
        "snow_pacific": None,               # JMA 无太平洋侧降雪量概率
        "precip_pacific": precip_pacific,   # 太平洋侧降水量 [偏少%, 平年%, 偏多%]
    }


def fetch_noaa_oni():
    """Fetch latest Oceanic Nino Index from NOAA CPC oni.ascii.txt."""
    url = "https://www.cpc.ncep.noaa.gov/data/indices/oni.ascii.txt"
    try:
        txt = http_get_text(url, timeout=15)
        lines = [ln.strip() for ln in txt.splitlines() if ln.strip()]
        for ln in reversed(lines):
            parts = ln.split()
            if len(parts) >= 4 and re.fullmatch(r"[A-Z]{3}", parts[0]) and re.fullmatch(r"\d{4}", parts[1]):
                return {
                    "season": parts[0],
                    "year": int(parts[1]),
                    "anom": round(float(parts[3]), 2),
                }
    except Exception as exc:
        print(f"[warn] NOAA ONI fetch failed: {exc}", file=sys.stderr)
    return None


# ---------------------------------------------------------------------------
# Core Delta Splicing & Model Assembly
# ---------------------------------------------------------------------------

def delta_splice_snow(s_obs_t0: float, s_model_t0: float, s_model_t: float) -> float:
    """S_hat(t) = max(0, S_obs(t0) + [S_model(t) - S_model(t0)])."""
    return max(0.0, s_obs_t0 + (s_model_t - s_model_t0))


def assemble_city(st: dict, dates: list, today_idx: int, ecmwf_end_idx: int,
                  ground_obs: dict, ecmwf: dict, ecmwf_ens: dict, gefs, gefs_land,
                  jma=None, jma_temp_days: int = 3):
    today_iso = dates[today_idx]
    splice_iso = dates[ecmwf_end_idx]

    # Parse optional JMA MSM/Seamless daily temperature (Days 1-3)
    jma_daily = {}
    if jma and isinstance(jma.get("daily"), dict):
        j_times = jma["daily"].get("time") or []
        j_tmax = jma["daily"].get("temperature_2m_max") or []
        j_tmin = jma["daily"].get("temperature_2m_min") or []
        j_tmean = jma["daily"].get("temperature_2m_mean") or []
        for i, d in enumerate(j_times):
            jma_daily[d] = {
                "tmax": j_tmax[i] if i < len(j_tmax) else None,
                "tmin": j_tmin[i] if i < len(j_tmin) else None,
                "tmean": j_tmean[i] if i < len(j_tmean) else None,
            }

    # Parse ECMWF HRES daily & hourly snow depth
    ec_daily = {}
    for i, d in enumerate(ecmwf["daily"]["time"]):
        ec_daily[d] = {
            "tmax": ecmwf["daily"]["temperature_2m_max"][i],
            "tmin": ecmwf["daily"]["temperature_2m_min"][i],
            "tmean": ecmwf["daily"]["temperature_2m_mean"][i],
            "sf": ecmwf["daily"]["snowfall_sum"][i] or 0.0,
            "prcp": (ecmwf["daily"].get("precipitation_sum") or [0.0] * len(ecmwf["daily"]["time"]))[i] or 0.0,
        }
    ec_sd = daily_max_depth_cm(ecmwf["hourly"]["time"], ecmwf["hourly"]["snow_depth"])

    # Parse ECMWF 51-member ensemble (gracefully handle None)
    ens_daily_idx = {}
    ens_tmean_keys, ens_sf_keys, ens_sd_keys, ens_mem_sd = [], [], [], []
    ec_ens_t_mean, ec_ens_t_p25, ec_ens_t_p75 = {}, {}, {}
    ec_ens_sd_mean, ec_ens_sd_p25, ec_ens_sd_p75 = {}, {}, {}
    if ecmwf_ens and isinstance(ecmwf_ens.get("daily"), dict) and isinstance(ecmwf_ens.get("hourly"), dict):
        ens_daily_idx = {d: i for i, d in enumerate(ecmwf_ens["daily"].get("time") or [])}
        ens_tmean_keys = [k for k in ecmwf_ens["daily"] if k.startswith("temperature_2m_mean")]
        ens_sf_keys = [k for k in ecmwf_ens["daily"] if k.startswith("snowfall_sum")]
        ens_sd_keys = [k for k in ecmwf_ens["hourly"] if k.startswith("snow_depth")]
        ens_times = ecmwf_ens["hourly"].get("time") or []
        ens_mem_sd = [daily_max_depth_cm(ens_times, ecmwf_ens["hourly"][k]) for k in ens_sd_keys]

        for i in range(today_idx, ecmwf_end_idx + 1):
            d = dates[i]
            di = ens_daily_idx.get(d)
            if di is not None:
                tv = [ecmwf_ens["daily"][k][di] for k in ens_tmean_keys if ecmwf_ens["daily"][k][di] is not None]
                if tv:
                    ec_ens_t_mean[d] = avg(tv)
                    ec_ens_t_p25[d] = pct(tv, 25)
                    ec_ens_t_p75[d] = pct(tv, 75)
            dv = [m[d] for m in ens_mem_sd if d in m]
            if dv:
                ec_ens_sd_mean[d] = avg(dv)
                ec_ens_sd_p25[d] = pct(dv, 25)
                ec_ens_sd_p75[d] = pct(dv, 75)

    # Parse optional GEFS 16-35d coarse trend
    g_tmean, g_tmax, g_tmin, g_sf, g_prcp, g_sd, g_sd_p25, g_sd_p75 = {}, {}, {}, {}, {}, {}, {}, {}
    g_tmean_p25, g_tmean_p75 = {}, {}
    gefs_scale = 1.0
    if gefs:
        g_idx = {d: i for i, d in enumerate(gefs["daily"]["time"])}
        for short, api_var, target in (
            ("tmean", "temperature_2m_mean", g_tmean),
            ("tmax", "temperature_2m_max", g_tmax),
            ("tmin", "temperature_2m_min", g_tmin),
            ("sf", "snowfall_sum", g_sf),
            ("prcp", "precipitation_sum", g_prcp),
        ):
            keys = [k for k in gefs["daily"] if k.startswith(api_var)]
            for i in range(today_idx, len(dates)):
                d = dates[i]
                di = g_idx.get(d)
                if di is None:
                    continue
                vals = [gefs["daily"][k][di] for k in keys if gefs["daily"][k][di] is not None]
                if vals:
                    target[d] = avg(vals)
                    if short == "tmean":
                        g_tmean_p25[d] = pct(vals, 25)
                        g_tmean_p75[d] = pct(vals, 75)

        src_depth = gefs_land if (st["land"] and gefs_land) else gefs
        sd_keys = [k for k in src_depth["hourly"] if k.startswith("snow_depth")]
        mem_sd = [daily_max_depth_cm(src_depth["hourly"]["time"], src_depth["hourly"][k]) for k in sd_keys]
        for i in range(ecmwf_end_idx, len(dates)):
            d = dates[i]
            dv = [m[d] for m in mem_sd if d in m]
            if dv:
                g_sd[d] = avg(dv)
                g_sd_p25[d] = pct(dv, 25)
                g_sd_p75[d] = pct(dv, 75)

        if st["land"] and gefs_land:
            l_idx = {d: i for i, d in enumerate(gefs_land["daily"]["time"])}
            lsf_keys = [k for k in gefs_land["daily"] if k.startswith("snowfall_sum")]
            st_sum = sum(g_sf.get(dates[i], 0.0) for i in range(ecmwf_end_idx + 1, len(dates)))
            ld_sum = 0.0
            for i in range(ecmwf_end_idx + 1, len(dates)):
                di = l_idx.get(dates[i])
                if di is not None:
                    lv = [gefs_land["daily"][k][di] for k in lsf_keys if gefs_land["daily"][k][di] is not None]
                    if lv:
                        ld_sum += avg(lv)
            if ld_sum > 0:
                gefs_scale = min(1.0, max(0.35, st_sum / ld_sum))

    # --- Assemble Temperature ---
    tmax, tmin, tmean, tmean_p25, tmean_p75 = [], [], [], [], []
    # Bias between ECMWF and GEFS over overlap Days 0..15 for smooth extended splice
    t_biases = {}
    for key, g_map in (("tmax", g_tmax), ("tmin", g_tmin), ("tmean", g_tmean)):
        diffs = [
            ec_daily[dates[i]][key] - g_map[dates[i]]
            for i in range(today_idx, ecmwf_end_idx + 1)
            if dates[i] in ec_daily and ec_daily[dates[i]][key] is not None and dates[i] in g_map
        ]
        t_biases[key] = avg(diffs) if diffs else 0.0

    for i, d in enumerate(dates):
        if i <= today_idx:
            obs = ground_obs.get(d, {})
            ec = ec_daily.get(d, {})
            v_mean = obs.get("tmean") if obs.get("tmean") is not None else ec.get("tmean")
            v_max = obs.get("tmax") if obs.get("tmax") is not None else ec.get("tmax")
            v_min = obs.get("tmin") if obs.get("tmin") is not None else ec.get("tmin")
        elif i <= ecmwf_end_idx:
            ec = ec_daily.get(d, {})
            jm = jma_daily.get(d, {}) if i <= today_idx + jma_temp_days else {}
            v_mean = jm.get("tmean") if jm.get("tmean") is not None else ec.get("tmean")
            v_max = jm.get("tmax") if jm.get("tmax") is not None else ec.get("tmax")
            v_min = jm.get("tmin") if jm.get("tmin") is not None else ec.get("tmin")
        else:
            k = i - ecmwf_end_idx
            def ext_temp(key, g_map, prev_arr):
                if d not in g_map:
                    return prev_arr[-1]
                anchor_ec = ec_daily.get(splice_iso, {}).get(key)
                if anchor_ec is None:
                    anchor_ec = prev_arr[-1]
                anchor_g = g_map.get(splice_iso)
                if anchor_g is None:
                    anchor_g = g_map[d]
                res = anchor_ec - (anchor_g + t_biases[key])
                return g_map[d] + t_biases[key] + res * math.exp(-k / 2.5)
            v_mean = ext_temp("tmean", g_tmean, tmean)
            v_max = ext_temp("tmax", g_tmax, tmax)
            v_min = ext_temp("tmin", g_tmin, tmin)

        # Fallback to previous day if missing
        v_mean = v_mean if v_mean is not None else (tmean[-1] if tmean else 0.0)
        v_max = v_max if v_max is not None else v_mean
        v_min = v_min if v_min is not None else v_mean
        lo, hi = min(v_min, v_mean, v_max), max(v_min, v_mean, v_max)
        v_mean = min(hi, max(lo, v_mean))
        tmin.append(r1(lo))
        tmax.append(r1(hi))
        tmean.append(r1(v_mean))

        if i < today_idx:
            tmean_p25.append(None)
            tmean_p75.append(None)
        elif i == today_idx:
            tmean_p25.append(r1(v_mean))
            tmean_p75.append(r1(v_mean))
        elif i <= ecmwf_end_idx and d in ec_ens_t_mean:
            tmean_p25.append(r1(v_mean + (ec_ens_t_p25[d] - ec_ens_t_mean[d])))
            tmean_p75.append(r1(v_mean + (ec_ens_t_p75[d] - ec_ens_t_mean[d])))
        elif i > ecmwf_end_idx and d in g_tmean:
            tmean_p25.append(r1(v_mean + (g_tmean_p25[d] - g_tmean[d])))
            tmean_p75.append(r1(v_mean + (g_tmean_p75[d] - g_tmean[d])))
        else:
            tmean_p25.append(r1(v_mean))
            tmean_p75.append(r1(v_mean))

    # --- Assemble Snow Depth & Daily Snowfall with Delta Splicing ---
    # 1) Ground obs up to today (t0)
    sd, sf, prcp = [], [], []
    obs_source_count = 0
    for i in range(today_idx + 1):
        d = dates[i]
        obs = ground_obs.get(d, {})
        if obs.get("sd") is not None:
            sd_v = float(obs["sd"])
            obs_source_count += 1
        else:
            sd_v = ec_sd.get(d, sd[-1] if sd else 0.0)
        sf_v = float(obs["sf"]) if obs.get("sf") is not None else float(ec_daily.get(d, {}).get("sf", 0.0))
        prcp_v = float(obs["prcp"]) if obs.get("prcp") is not None else float(ec_daily.get(d, {}).get("prcp", 0.0))
        sd.append(r1(max(0.0, sd_v)))
        sf.append(r1(max(0.0, sf_v)))
        prcp.append(r1(max(0.0, prcp_v)))

    # 2) Days 1..15: ECMWF IFS HRES anchored onto S_obs(t0) via Delta Splicing
    s_obs_t0 = sd[today_idx]
    s_ec_t0 = ec_sd.get(today_iso, s_obs_t0)
    for i in range(today_idx + 1, ecmwf_end_idx + 1):
        d = dates[i]
        s_ec_t = ec_sd.get(d, s_ec_t0)
        sd_v = delta_splice_snow(s_obs_t0, s_ec_t0, s_ec_t)
        sf_v = float(ec_daily.get(d, {}).get("sf", 0.0))
        prcp_v = float(ec_daily.get(d, {}).get("prcp", 0.0))
        sd.append(r1(sd_v))
        sf.append(r1(max(0.0, sf_v)))
        prcp.append(r1(max(0.0, prcp_v)))

    # 3) Days 16..35: GEFS coarse trend anchored onto S_hat(t15) via Delta Splicing
    s_hat_t15 = sd[ecmwf_end_idx]
    s_gefs_t15 = g_sd.get(splice_iso, s_hat_t15)
    for i in range(ecmwf_end_idx + 1, len(dates)):
        d = dates[i]
        s_gefs_t = g_sd.get(d, s_gefs_t15)
        sd_v = max(0.0, s_hat_t15 + gefs_scale * (s_gefs_t - s_gefs_t15))
        sf_v = float(g_sf.get(d, 0.0))
        prcp_v = float(g_prcp.get(d, 0.0))
        sd.append(r1(sd_v))
        sf.append(r1(max(0.0, sf_v)))
        prcp.append(r1(max(0.0, prcp_v)))

    # Confidence bands (ECMWF 51-member for Days 1-15, GEFS for Days 16-35)
    sd_p25, sd_p75 = [], []
    for i, d in enumerate(dates):
        if i < today_idx:
            sd_p25.append(None)
            sd_p75.append(None)
        elif i == today_idx:
            sd_p25.append(sd[i])
            sd_p75.append(sd[i])
        elif i <= ecmwf_end_idx and d in ec_ens_sd_mean:
            sd_p25.append(r1(max(0.0, sd[i] + (ec_ens_sd_p25[d] - ec_ens_sd_mean[d]))))
            sd_p75.append(r1(max(0.0, sd[i] + (ec_ens_sd_p75[d] - ec_ens_sd_mean[d]))))
        elif i > ecmwf_end_idx and d in g_sd:
            sd_p25.append(r1(max(0.0, sd[i] + gefs_scale * (g_sd_p25[d] - g_sd[d]))))
            sd_p75.append(r1(max(0.0, sd[i] + gefs_scale * (g_sd_p75[d] - g_sd[d]))))
        else:
            sd_p25.append(sd[i])
            sd_p75.append(sd[i])

    # Cumulative snowfall P25/P75 over Days 1-15 from ECMWF 51-member ensemble
    cum_sf = []
    running = 0.0
    for v in sf:
        running += v
        cum_sf.append(r1(running))
    base_cum = cum_sf[today_idx]
    cum_p25, cum_p75 = [], []
    for i in range(len(dates)):
        if i < today_idx:
            cum_p25.append(None)
            cum_p75.append(None)
        elif i == today_idx:
            cum_p25.append(base_cum)
            cum_p75.append(base_cum)
        elif i <= ecmwf_end_idx:
            mem_cums = []
            for k in ens_sf_keys:
                s_val, ok = 0.0, True
                for j in range(today_idx + 1, i + 1):
                    dj = ens_daily_idx.get(dates[j])
                    if dj is None or ecmwf_ens["daily"][k][dj] is None:
                        ok = False
                        break
                    s_val += float(ecmwf_ens["daily"][k][dj])
                if ok:
                    mem_cums.append(s_val)
            if mem_cums:
                mm = avg(mem_cums)
                cum_p25.append(r1(max(base_cum, cum_sf[i] + (pct(mem_cums, 25) - mm))))
                cum_p75.append(r1(max(base_cum, cum_sf[i] + (pct(mem_cums, 75) - mm))))
            else:
                cum_p25.append(cum_sf[i])
                cum_p75.append(cum_sf[i])
        else:
            # Beyond Day 15, widen gently from the last valid ECMWF ensemble spread
            spread_anchor = ecmwf_end_idx
            for k in range(ecmwf_end_idx, today_idx, -1):
                if cum_p25[k] is not None and cum_p75[k] is not None and cum_p75[k] > cum_p25[k]:
                    spread_anchor = k
                    break
            spread_lo = (cum_sf[spread_anchor] - cum_p25[spread_anchor]) if cum_p25[spread_anchor] is not None else 0.0
            spread_hi = (cum_p75[spread_anchor] - cum_sf[spread_anchor]) if cum_p75[spread_anchor] is not None else 0.0
            factor = 1.0 + 0.05 * (i - spread_anchor)
            cum_p25.append(r1(max(base_cum, cum_sf[i] - spread_lo * factor)))
            cum_p75.append(r1(cum_sf[i] + spread_hi * factor))

    return {
        "name": st["name"],
        "alt_m": st["alt_m"],
        "alt_note": st["alt_note"],
        "amedas_id": st["amedas_id"],
        "obs_days_jma": obs_source_count,
        "obs_anchor_sd": s_obs_t0,
        "ecmwf_raw_t0_sd": r1(s_ec_t0),
        "delta_offset_cm": r1(s_obs_t0 - s_ec_t0),
        "tmax": tmax,
        "tmin": tmin,
        "tmean": tmean,
        "tmean_p25": tmean_p25,
        "tmean_p75": tmean_p75,
        "sd": sd,
        "sf": sf,
        "prcp": prcp,
        "sd_p25": sd_p25,
        "sd_p75": sd_p75,
        "cum_p25": cum_p25,
        "cum_p75": cum_p75,
    }


def main():
    ap = argparse.ArgumentParser(description="Aggregate 4-tier Hokkaido weather data into latest.json")
    ap.add_argument(
        "--out",
        default=str(Path(__file__).resolve().parent.parent / "data" / "latest.json"),
        help="Output path for latest.json",
    )
    args = ap.parse_args()

    now_jst = datetime.now(JST)
    today_jst = now_jst.date()
    # Window: past 30 days + today + 14 days ECMWF (15-day horizon incl. today) + 17 days GEFS extended = 62 days
    dates = [(today_jst + timedelta(days=d)).isoformat() for d in range(-30, 32)]
    today_idx = 30
    ecmwf_end_idx = 44  # today + 14 days = 15-day ECMWF IFS window
    past_dates = dates[: today_idx + 1]

    out_path = Path(args.out)
    print(f"Updating Hokkaido weather for JST date {today_jst.isoformat()}...")
    try:
        ecmwf_list, ecmwf_ens_list, gefs_list, land_map, jma_list = fetch_open_meteo_layers()
    except RateLimitedError as exc:
        if out_path.exists():
            is_fresh = False
            try:
                existing = json.loads(out_path.read_text(encoding="utf-8"))
                gen_at = str(existing.get("generated_at") or "").replace(" JST", "").strip()
                gen_dt = datetime.strptime(gen_at, "%Y-%m-%d %H:%M").replace(tzinfo=JST)
                age_sec = (now_jst - gen_dt).total_seconds()
                is_fresh = 0 <= age_sec < 24 * 3600
            except Exception:
                age_sec = time.time() - out_path.stat().st_mtime
                is_fresh = age_sec < 24 * 3600
            if is_fresh:
                print(
                    f"[warn] Open-Meteo shared-IP 429 persisted ({exc}); keeping existing latest.json for next scheduled run.",
                    file=sys.stderr,
                )
                return
        raise

    ecmwf_end_idx = today_idx + 14
    ec0_daily = (ecmwf_list[0].get("daily") or {}) if ecmwf_list else {}
    ec0_times = ec0_daily.get("time") or []
    ec0_tmean = ec0_daily.get("temperature_2m_mean") or []
    valid_ec_dates = {d for d, v in zip(ec0_times, ec0_tmean) if v is not None}
    for idx in range(today_idx + 14, today_idx, -1):
        if dates[idx] in valid_ec_dates:
            ecmwf_end_idx = idx
            break
    print(f"  ECMWF valid end index: {ecmwf_end_idx} ({dates[ecmwf_end_idx]})")

    cities_out = {}
    for idx, st in enumerate(STATIONS):
        print(f"  [{st['id']}] Fetching JMA ETRN + AMeDAS ({st['amedas_id']})...", flush=True)
        ground_obs = fetch_past_ground_obs(st, past_dates, today_jst)
        gefs_city = gefs_list[idx] if gefs_list else None
        jma_city = jma_list[idx] if jma_list else None
        cities_out[st["id"]] = assemble_city(
            st=st,
            dates=dates,
            today_idx=today_idx,
            ecmwf_end_idx=ecmwf_end_idx,
            ground_obs=ground_obs,
            ecmwf=ecmwf_list[idx],
            ecmwf_ens=ecmwf_ens_list[idx],
            gefs=gefs_city,
            gefs_land=land_map.get(st["id"]),
            jma=jma_city,
            jma_temp_days=3,
        )

    p1m = fetch_jma_p1m()
    oni = fetch_noaa_oni()

    pipeline_desc = (
        "JMA AMeDAS/ETRN + JMA MSM 5km (1-3d Temp) + ECMWF IFS 9km/51m (Delta Spliced) + JMA P1M + NOAA ONI"
        if jma_list
        else "JMA AMeDAS/ETRN + ECMWF IFS 9km/51m (Delta Spliced) + JMA P1M + NOAA ONI"
    )

    payload = {
        "schema": 2,
        "generated_at": now_jst.strftime("%Y-%m-%d %H:%M JST"),
        "generated_date": today_jst.isoformat(),
        "pipeline": pipeline_desc,
        "jma_short_temp_days": 3 if jma_list else 0,
        "dates": dates,
        "today_idx": today_idx,
        "ecmwf_end_idx": ecmwf_end_idx,
        "has_gefs_extended": gefs_list is not None,
        "jma_p1m": p1m,
        "oni_latest": oni,
        "cities": cities_out,
    }

    out_path.parent.mkdir(parents=True, exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
    print(f"Done! Wrote {out_path} ({out_path.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
