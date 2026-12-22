#!/usr/bin/env python3
"""
Scheduled aggregator for hokkaido-weather/data/latest.json (GitHub Actions).

4-tier data architecture:
  1) Ground Obs (Past 30d + Today): JMA ETRN (daily) + JMA AMeDAS JSON (live today)
  2) Short-Range Forecast (Days 1-15): Open-Meteo ECMWF IFS HRES 9km + ECMWF IFS 0.25° 51-member Ensemble
     (Optional: JMA MSM 1-3d temperature reference only; NEVER uses JMA MSM for snow!)
  3) Delta Splicing:
     - Anchors ECMWF snow depth onto today's JMA AMeDAS ground observation S_obs(t0):
         S_hat(t) = max(0, S_obs(t0) + [S_ecmwf(t) - S_ecmwf(t0)])
     - Optional Days 16-35 GEFS coarse-grid trend, Delta-spliced onto S_hat(t15).
  4) Medium/Long-Range Outlook: JMA Official 1-Month Forecast (P1M/010000.json) + NOAA CPC ONI.

Zero third-party dependencies (Python 3.9+ stdlib only).
"""

import argparse
import json
import math
import re
import sys
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from build_baselines import fetch_etrn_month
from stations import STATIONS

JST = timezone(timedelta(hours=9))
USER_AGENT = "hokkaido-weather-dashboard/2.0 (+https://github.com)"


def http_get_text(url: str, timeout: int = 20) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("utf-8", errors="replace")


def http_get_json(url: str, timeout: int = 20):
    return json.loads(http_get_text(url, timeout=timeout))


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

    temps, snow_depths, snow1h_vals = [], [], []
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

    if not temps and not snow_depths:
        return None

    return {
        "tmean": r1(avg(temps)) if temps else None,
        "tmax": r1(max(temps)) if temps else None,
        "tmin": r1(min(temps)) if temps else None,
        "sd": r1(max(snow_depths)) if snow_depths else None,
        "sf": r1(sum(snow1h_vals)) if snow1h_vals else 0.0,
        "obs_time": latest_ts,
    }


def fetch_past_ground_obs(station: dict, dates_past: list, today_jst: date):
    """Fetch past 30d daily ground obs from JMA ETRN and overlay today's AMeDAS."""
    months_needed = sorted({(int(d[:4]), int(d[5:7])) for d in dates_past})
    etrn_by_date = {}
    for y, m in months_needed:
        mdata = fetch_etrn_month(station, y, m, delay=0.25)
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
            "obs_time": amedas.get("obs_time"),
        }
    return etrn_by_date


# ---------------------------------------------------------------------------
# Layer 2 & 3: Open-Meteo ECMWF IFS HRES (9km) + ECMWF Ensemble (51m) + GEFS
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

    # 1) ECMWF IFS HRES 9km (up to 15 days + past 5 days for smooth overlap/fallback)
    ecmwf_url = (
        f"https://api.open-meteo.com/v1/ecmwf"
        f"?latitude={lats}&longitude={lons}"
        f"&daily=temperature_2m_max,temperature_2m_min,temperature_2m_mean,snowfall_sum"
        f"&hourly=snow_depth&past_days=31&forecast_days=15&timezone=Asia/Tokyo"
    )
    ecmwf_raw = http_get_json(ecmwf_url, timeout=25)
    ecmwf_list = ecmwf_raw if isinstance(ecmwf_raw, list) else [ecmwf_raw]

    # 2) ECMWF IFS 0.25° Ensemble (51 members, 15 days)
    ecmwf_ens_url = (
        f"https://ensemble-api.open-meteo.com/v1/ensemble"
        f"?latitude={lats}&longitude={lons}"
        f"&models=ecmwf_ifs025"
        f"&daily=temperature_2m_mean,snowfall_sum"
        f"&hourly=snow_depth&forecast_days=15&timezone=Asia/Tokyo"
    )
    ecmwf_ens_raw = http_get_json(ecmwf_ens_url, timeout=30)
    ecmwf_ens_list = ecmwf_ens_raw if isinstance(ecmwf_ens_raw, list) else [ecmwf_ens_raw]

    # 3) Optional GEFS 0.5° Ensemble (35 days, coarse extended trend for Days 16-35)
    gefs_list, land_map = None, {}
    try:
        gefs_url = (
            f"https://ensemble-api.open-meteo.com/v1/ensemble"
            f"?latitude={lats}&longitude={lons}"
            f"&models=gfs05"
            f"&daily=temperature_2m_max,temperature_2m_min,temperature_2m_mean,snowfall_sum"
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

    return ecmwf_list, ecmwf_ens_list, gefs_list, land_map


# ---------------------------------------------------------------------------
# Layer 4: JMA Official 1-Month Forecast (P1M) + NOAA CPC ONI
# ---------------------------------------------------------------------------

def _extract_probs_from_node(node):
    """Best-effort extraction of [below, normal, above] 3-class probabilities from JMA P1M JSON."""
    if isinstance(node, list) and len(node) == 3 and all(isinstance(x, (int, float)) for x in node):
        if 95 <= sum(node) <= 105:
            return [int(round(x)) for x in node]
    if isinstance(node, dict):
        for keys in (("below", "normal", "above"), ("low", "normal", "high"), ("less", "normal", "more")):
            if all(k in node for k in keys):
                return [int(round(node[k])) for k in keys]
    return None


def fetch_jma_p1m():
    """
    Fetch JMA Official 1-Month Forecast for Hokkaido (010000.json).
    Returns normalized dict for UI probability cards, or None if unavailable.
    """
    url = "https://www.jma.go.jp/bosai/season/data/P1M/010000.json"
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

    # Walk JSON to extract temperature & snowfall 3-class probabilities by region
    items = []

    def walk(obj, path=""):
        if isinstance(obj, dict):
            # Look for JMA probability blocks (typically kind/element + area + probs)
            name = obj.get("name") or obj.get("kind") or obj.get("element") or ""
            area = ""
            if isinstance(obj.get("area"), dict):
                area = obj["area"].get("name", "")
            elif isinstance(obj.get("areaName"), str):
                area = obj["areaName"]

            for pk in ("probs", "probabilities", "probability", "values", "rate"):
                if pk in obj:
                    p = _extract_probs_from_node(obj[pk])
                    if p:
                        items.append({"path": path, "name": str(name), "area": str(area), "probs": p})
            for k, v in obj.items():
                walk(v, f"{path}.{k}" if path else k)
        elif isinstance(obj, list):
            for idx, v in enumerate(obj):
                walk(v, f"{path}[{idx}]")

    walk(raw)

    temp_probs = None
    snow_sea_japan = None
    snow_pacific = None

    for it in items:
        ctx = f"{it['path']} {it['name']} {it['area']}".lower()
        if temp_probs is None and ("気温" in ctx or "temp" in ctx):
            temp_probs = it["probs"]
        if "降雪" in ctx or "snow" in ctx:
            if "日本海" in ctx and snow_sea_japan is None:
                snow_sea_japan = it["probs"]
            elif "太平洋" in ctx and snow_pacific is None:
                snow_pacific = it["probs"]
            elif snow_sea_japan is None:
                snow_sea_japan = it["probs"]

    return {
        "source_url": url,
        "published_at": published[:16].replace("T", " ") if isinstance(published, str) else "",
        "period": period_text,
        "headline": str(headline)[:280] if headline else "",
        "temperature": temp_probs,       # [偏低%, 平年%, 偏高%]
        "snow_sea_japan": snow_sea_japan, # [偏少%, 平年%, 偏多%]
        "snow_pacific": snow_pacific,     # [偏少%, 平年%, 偏多%]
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
                  ground_obs: dict, ecmwf: dict, ecmwf_ens: dict, gefs, gefs_land):
    today_iso = dates[today_idx]
    splice_iso = dates[ecmwf_end_idx]

    # Parse ECMWF HRES daily & hourly snow depth
    ec_daily = {}
    for i, d in enumerate(ecmwf["daily"]["time"]):
        ec_daily[d] = {
            "tmax": ecmwf["daily"]["temperature_2m_max"][i],
            "tmin": ecmwf["daily"]["temperature_2m_min"][i],
            "tmean": ecmwf["daily"]["temperature_2m_mean"][i],
            "sf": ecmwf["daily"]["snowfall_sum"][i] or 0.0,
        }
    ec_sd = daily_max_depth_cm(ecmwf["hourly"]["time"], ecmwf["hourly"]["snow_depth"])

    # Parse ECMWF 51-member ensemble
    ens_daily_idx = {d: i for i, d in enumerate(ecmwf_ens["daily"]["time"])}
    ens_tmean_keys = [k for k in ecmwf_ens["daily"] if k.startswith("temperature_2m_mean")]
    ens_sf_keys = [k for k in ecmwf_ens["daily"] if k.startswith("snowfall_sum")]
    ens_sd_keys = [k for k in ecmwf_ens["hourly"] if k.startswith("snow_depth")]
    ens_mem_sd = [daily_max_depth_cm(ecmwf_ens["hourly"]["time"], ecmwf_ens["hourly"][k]) for k in ens_sd_keys]

    ec_ens_t_mean, ec_ens_t_p25, ec_ens_t_p75 = {}, {}, {}
    ec_ens_sd_mean, ec_ens_sd_p25, ec_ens_sd_p75 = {}, {}, {}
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
    g_tmean, g_tmax, g_tmin, g_sf, g_sd, g_sd_p25, g_sd_p75 = {}, {}, {}, {}, {}, {}, {}
    g_tmean_p25, g_tmean_p75 = {}, {}
    gefs_scale = 1.0
    if gefs:
        g_idx = {d: i for i, d in enumerate(gefs["daily"]["time"])}
        for short, api_var, target in (
            ("tmean", "temperature_2m_mean", g_tmean),
            ("tmax", "temperature_2m_max", g_tmax),
            ("tmin", "temperature_2m_min", g_tmin),
            ("sf", "snowfall_sum", g_sf),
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
            v_mean, v_max, v_min = ec.get("tmean"), ec.get("tmax"), ec.get("tmin")
        else:
            k = i - ecmwf_end_idx
            def ext_temp(key, g_map, prev_arr):
                if d not in g_map:
                    return prev_arr[-1]
                anchor_ec = ec_daily.get(splice_iso, {}).get(key, prev_arr[-1])
                anchor_g = g_map.get(splice_iso, g_map[d])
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
    sd, sf = [], []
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
        sd.append(r1(max(0.0, sd_v)))
        sf.append(r1(max(0.0, sf_v)))

    # 2) Days 1..15: ECMWF IFS HRES anchored onto S_obs(t0) via Delta Splicing
    s_obs_t0 = sd[today_idx]
    s_ec_t0 = ec_sd.get(today_iso, s_obs_t0)
    for i in range(today_idx + 1, ecmwf_end_idx + 1):
        d = dates[i]
        s_ec_t = ec_sd.get(d, s_ec_t0)
        sd_v = delta_splice_snow(s_obs_t0, s_ec_t0, s_ec_t)
        sf_v = float(ec_daily.get(d, {}).get("sf", 0.0))
        sd.append(r1(sd_v))
        sf.append(r1(max(0.0, sf_v)))

    # 3) Days 16..35: GEFS coarse trend anchored onto S_hat(t15) via Delta Splicing
    s_hat_t15 = sd[ecmwf_end_idx]
    s_gefs_t15 = g_sd.get(splice_iso, s_hat_t15)
    for i in range(ecmwf_end_idx + 1, len(dates)):
        d = dates[i]
        s_gefs_t = g_sd.get(d, s_gefs_t15)
        sd_v = max(0.0, s_hat_t15 + gefs_scale * (s_gefs_t - s_gefs_t15))
        sf_v = float(g_sf.get(d, 0.0))
        sd.append(r1(sd_v))
        sf.append(r1(max(0.0, sf_v)))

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
            # Beyond Day 15, widen gently from Day-15 spread
            spread_lo = (cum_sf[ecmwf_end_idx] - cum_p25[ecmwf_end_idx]) if cum_p25[ecmwf_end_idx] is not None else 0.0
            spread_hi = (cum_p75[ecmwf_end_idx] - cum_sf[ecmwf_end_idx]) if cum_p75[ecmwf_end_idx] is not None else 0.0
            factor = 1.0 + 0.05 * (i - ecmwf_end_idx)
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

    print(f"Updating Hokkaido weather for JST date {today_jst.isoformat()}...")
    ecmwf_list, ecmwf_ens_list, gefs_list, land_map = fetch_open_meteo_layers()

    cities_out = {}
    for idx, st in enumerate(STATIONS):
        print(f"  [{st['id']}] Fetching JMA ETRN + AMeDAS ({st['amedas_id']})...", flush=True)
        ground_obs = fetch_past_ground_obs(st, past_dates, today_jst)
        gefs_city = gefs_list[idx] if gefs_list else None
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
        )

    p1m = fetch_jma_p1m()
    oni = fetch_noaa_oni()

    payload = {
        "schema": 2,
        "generated_at": now_jst.strftime("%Y-%m-%d %H:%M JST"),
        "generated_date": today_jst.isoformat(),
        "pipeline": "JMA AMeDAS/ETRN + ECMWF IFS 9km/51m (Delta Spliced) + JMA P1M + NOAA ONI",
        "dates": dates,
        "today_idx": today_idx,
        "ecmwf_end_idx": ecmwf_end_idx,
        "has_gefs_extended": gefs_list is not None,
        "jma_p1m": p1m,
        "oni_latest": oni,
        "cities": cities_out,
    }

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
    print(f"Done! Wrote {out_path} ({out_path.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
