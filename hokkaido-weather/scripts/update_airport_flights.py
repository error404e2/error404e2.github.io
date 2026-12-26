#!/usr/bin/env python3
"""Aggregate live airport flight disruption stats (delayed/cancelled/diverted)
and per-flight numbers/statuses for SZX (ZGSZ), HND (RJTT), HKD (RJCH), and
AKJ (RJEC) into airport_flights.json.

Uses Python standard library only.
"""

from __future__ import annotations

import gzip
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

JST = timezone(timedelta(hours=9))
CST = timezone(timedelta(hours=8))
UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)
CACHE_MAX_AGE = timedelta(hours=6)

HND_ROUTE_MAP = {
    "HKD": "函馆",
    "AKJ": "旭川",
    "SZX": "深圳",
}

MY_FLIGHTS = {"NH966", "NH965", "NH559", "NH4782", "HD82"}

AIRLINE_3_TO_2 = {
    "ANA": "NH", "JAL": "JL", "ADO": "HD", "SKY": "BC", "SFJ": "7G",
    "SNJ": "6J", "FDA": "JH", "APJ": "MM", "JJP": "GK", "SJO": "IJ",
    "IBX": "FW", "ORC": "OC", "AMX": "MZ", "RAC": "NU", "JTA": "NU",
    "HAC": "JL", "CSZ": "ZH", "CCA": "CA", "CES": "MU", "CSN": "CZ",
    "CQH": "9C", "DKH": "HO", "TTW": "IT", "SJX": "JX", "CAL": "CI",
    "EVA": "BR", "JJA": "7C", "KAL": "KE", "AAR": "OZ", "TWB": "TW",
    "CPA": "CX", "HKE": "UO", "SIA": "SQ", "THA": "TG", "UAE": "EK",
    "QTR": "QR", "UAL": "UA", "DAL": "DL", "AAL": "AA", "BAW": "BA",
    "AFR": "AF", "DLH": "LH", "FIN": "AY", "QFA": "QF", "ANZ": "NZ",
    "PAL": "PR", "VNM": "VN", "MAS": "MH", "GIA": "GA", "ETD": "EY",
    "ACA": "AC", "HAL": "HA",
}

AIRPORT_ZH_MAP = {
    "HND": "东京羽田", "NRT": "东京成田", "HKD": "函馆", "AKJ": "旭川",
    "SZX": "深圳", "CTS": "新千岁", "OKD": "札幌丘珠", "WKJ": "稚内",
    "KUH": "钏路", "OBO": "带广", "MMB": "女满别", "ITM": "大阪伊丹",
    "KIX": "大阪关西", "NGO": "名古屋", "FUK": "福冈", "OKA": "那霸",
    "SDJ": "仙台", "AOJ": "青森", "TPE": "台北桃园", "TSA": "台北松山",
    "ICN": "首尔仁川", "GMP": "首尔金浦", "HKG": "香港", "PVG": "上海浦东",
    "SHA": "上海虹桥", "PEK": "北京首都", "PKX": "北京大兴", "CAN": "广州",
    "SIN": "新加坡",
}

STATUS_RANK = {"diverted": 0, "cancelled": 1, "delayed": 2, "normal": 3}

HOKKAIDO_CODES = {"CTS", "OKD", "HKD", "AKJ", "WKJ", "KUH", "OBO", "MMB", "SHB", "RIS"}

DIVERT_KEYWORDS = ("引き返", "引返", "目的地変更", "ダイバート", "に向かいました", "divert")
CANCEL_KEYWORDS = ("欠航", "cancel")
DELAY_KEYWORDS = ("遅れ", "おくれ", "遅延", "時刻変更", "未定", "天候調査", "調査中", "delay")

_FLIGHT_NO_RE = re.compile(r"^([A-Z0-9]{2,3}?)\s*0*(\d+)([A-Z]?)$")
_HHMM_RE = re.compile(r"\b(\d{2}:\d{2})\b")


def http_get_json(url: str, referer: str | None = None, timeout: int = 20) -> dict:
    headers = {
        "User-Agent": UA,
        "Accept": "application/json, text/plain, */*",
        "Accept-Encoding": "gzip",
    }
    if referer:
        headers["Referer"] = referer
    last_exc: Exception | None = None
    for attempt in range(2):
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw_bytes = resp.read()
                encoding = (resp.headers.get("Content-Encoding") or "").lower()
                if encoding == "gzip" or raw_bytes[:2] == b"\x1f\x8b":
                    raw_bytes = gzip.decompress(raw_bytes)
                raw = raw_bytes.decode("utf-8-sig", errors="replace")
                return json.loads(raw)
        except Exception as exc:
            last_exc = exc
            if attempt == 0:
                time.sleep(2)
    assert last_exc is not None
    raise last_exc


def parse_iso_utc(ts: str | None) -> datetime | None:
    if not ts or not isinstance(ts, str):
        return None
    s = ts.strip()
    if s.endswith("Z"):
        s = s[:-1] + "+00:00"
    try:
        dt = datetime.fromisoformat(s)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except ValueError:
        return None


def normalize_flight_no(raw: str | None) -> str:
    if not raw:
        return ""
    s = re.sub(r"[\s\-]+", "", str(raw).strip().upper())
    if not s:
        return ""
    m = _FLIGHT_NO_RE.match(s)
    if not m:
        return s
    prefix, num, suffix = m.group(1), m.group(2), m.group(3)
    if len(prefix) == 3 and prefix in AIRLINE_3_TO_2:
        prefix = AIRLINE_3_TO_2[prefix]
    elif len(prefix) == 3 and prefix.isalpha():
        # Try 2-letter airline code followed by a digit part of the flight number
        # e.g. "9C8901" won't hit here because 9C isn't all alpha,
        # but "NH0966" matches prefix="NH" with regex non-greedy if 2 chars.
        pass
    return f"{prefix}{num}{suffix}"


def choose_primary_and_al(nos: list[str]) -> tuple[str, list[str], bool]:
    unique: list[str] = []
    seen: set[str] = set()
    for raw in nos:
        n = normalize_flight_no(raw)
        if n and n not in seen:
            seen.add(n)
            unique.append(n)
    if not unique:
        return "", [], False

    my_matches = [n for n in unique if n in MY_FLIGHTS]
    is_my = bool(my_matches)
    if is_my:
        primary = next((n for n in my_matches if n.startswith("NH")), my_matches[0])
    else:
        primary = unique[0]
    al = [n for n in unique if n != primary][:2]
    return primary, al, is_my


def extract_hhmm(raw: str | None) -> str:
    if not raw:
        return ""
    s = str(raw).strip()
    if not s or "--:--" in s:
        return ""
    m = _HHMM_RE.search(s)
    return m.group(1) if m else ""


def hhmm_to_min(hhmm: str) -> int | None:
    if not hhmm or len(hhmm) != 5 or hhmm[2] != ":":
        return None
    try:
        h, m = int(hhmm[:2]), int(hhmm[3:])
        if 0 <= h < 24 and 0 <= m < 60:
            return h * 60 + m
    except ValueError:
        return None
    return None


def delay_minutes(sched: str, est: str) -> int:
    s_min = hhmm_to_min(sched)
    e_min = hhmm_to_min(est)
    if s_min is None or e_min is None:
        return 0
    diff = e_min - s_min
    if diff < 0 or diff > 720:
        return 0
    return diff


def minute_distance(hhmm: str, now_min: int) -> int:
    t = hhmm_to_min(hhmm)
    if t is None:
        return 9999
    return abs(t - now_min)


def sort_flights(flights: list[dict]) -> list[dict]:
    return sorted(
        flights,
        key=lambda f: (
            0 if f.get("my") else 1,
            STATUS_RANK.get(f.get("status", "normal"), 9),
            0 if f.get("trip") else 1,
            f.get("sched") or "99:99",
            f.get("no") or "",
        ),
    )


def classify_szx_item(item: dict, flag: str) -> tuple[str, bool]:
    """Return (category, is_finished) for a single SZX flight entry.

    category is one of: 'diverted', 'cancelled', 'delayed_active', 'delayed_done', 'normal'.
    """
    norm = str(item.get("fltNormalStatus") or "").strip()
    raw2 = str(item.get("fltNormalStatus2") or "").strip()
    tokens = {t.strip().upper() for t in raw2.split("#") if t.strip()}

    if tokens.intersection({"RTN", "ALT", "BAK"}) or any(kw in norm for kw in ("返航", "备降", "滑回")):
        return "diverted", False
    if tokens.intersection({"CAN", "COB"}) or any(kw in norm for kw in ("取消", "合并")):
        return "cancelled", False

    # Critical: arrivals often show "前站起飞" (departed origin) which contains "起飞" — NOT finished!
    if flag == "D":
        is_finished = (
            "DEP" in tokens
            or ("已于" in norm and "起飞" in norm)
            or "到达" in norm
        )
    else:
        is_finished = (
            "ARR" in tokens
            or ("已于" in norm and "到达" in norm)
            or norm in ("到达本站", "航班到达")
        )

    has_dly = ("DLY" in tokens) or ("延误" in norm)
    if has_dly:
        return ("delayed_done" if is_finished else "delayed_active"), is_finished
    return "normal", is_finished


def fetch_szx(now_utc_iso: str) -> dict:
    referer = "https://www.szairport.com/szairport/cfhb/Departure_Arrival.shtml"
    base = "https://www.szairport.com/szjchbjk/hbcx/flightInfo?type=cn&currentDate=1&currentTime=12&hbxx_hbh="
    stats = {
        "D": {"total": 0, "delayed": 0, "delayed_today": 0, "cancelled": 0, "diverted": 0},
        "A": {"total": 0, "delayed": 0, "delayed_today": 0, "cancelled": 0, "diverted": 0},
    }
    route_hnd = {"delayed": 0, "cancelled": 0, "diverted": 0}

    now_cst_dt = datetime.now(CST)
    now_cst_min = now_cst_dt.hour * 60 + now_cst_dt.minute

    always_keep: list[dict] = []
    delayed_done_pool: list[dict] = []
    normal_d_pool: list[dict] = []
    normal_a_pool: list[dict] = []

    for flag in ("D", "A"):
        data = http_get_json(f"{base}&flag={flag}", referer=referer, timeout=25)
        flights = data.get("flightList") or []
        if not isinstance(flights, list):
            raise ValueError(f"SZX flag={flag} flightList is not a list")
        bucket = stats[flag]
        for item in flights:
            if not isinstance(item, dict):
                continue
            bucket["total"] += 1
            cat, _ = classify_szx_item(item, flag)
            if cat == "diverted":
                bucket["diverted"] += 1
            elif cat == "cancelled":
                bucket["cancelled"] += 1
            elif cat == "delayed_active":
                bucket["delayed"] += 1
                bucket["delayed_today"] += 1
            elif cat == "delayed_done":
                bucket["delayed_today"] += 1

            orig = str(item.get("startStationThreecharcode") or "").strip()
            dest = str(item.get("terminalStationThreecharcode") or "").strip()
            peer = (dest if flag == "D" else orig) or "未知"
            if "东京" in peer or "羽田" in peer:
                if cat == "diverted":
                    route_hnd["diverted"] += 1
                elif cat == "cancelled":
                    route_hnd["cancelled"] += 1
                elif cat == "delayed_active":
                    route_hnd["delayed"] += 1

            raw_nos = [
                str(h.get("flightNo"))
                for h in (item.get("hbh") or [])
                if isinstance(h, dict) and h.get("flightNo")
            ]
            primary_no, al, is_my = choose_primary_and_al(raw_nos)
            if not primary_no:
                continue

            if "羽田" in peer:
                code = "HND"
            elif "成田" in peer:
                code = "NRT"
            elif "大阪" in peer:
                code = "KIX"
            else:
                code = ""

            sched = extract_hhmm(
                item.get("startSchemeTakeoffTime" if flag == "D" else "terminalSchemeLandinTime")
            )
            est_raw = extract_hhmm(
                item.get("startRealTakeoffTime" if flag == "D" else "terminalRealLandinTime")
            )
            est = est_raw if (est_raw and est_raw != sched) else ""
            norm = str(item.get("fltNormalStatus") or "").strip()

            if cat == "diverted":
                status = "diverted"
                status_text = norm or "返航/备降"
            elif cat == "cancelled":
                status = "cancelled"
                status_text = norm or "航班取消"
            elif cat == "delayed_active":
                status = "delayed"
                status_text = norm or "延误"
            elif cat == "delayed_done":
                status = "delayed"
                status_text = norm if ("延误" in norm) else (f"延误·{norm}" if norm else "延误已起降")
            else:
                status = "normal"
                status_text = norm or "计划正常"

            is_trip = is_my or any(k in peer for k in ("东京", "羽田", "大阪", "札幌"))
            entry = {
                "no": primary_no,
                "al": al,
                "dir": flag,
                "peer": peer,
                "code": code,
                "sched": sched,
                "est": est,
                "status": status,
                "status_text": status_text,
                "trip": is_trip,
                "my": is_my,
            }

            if is_my or is_trip or cat in ("diverted", "cancelled", "delayed_active"):
                always_keep.append(entry)
            elif cat == "delayed_done":
                delayed_done_pool.append(entry)
            elif flag == "D":
                normal_d_pool.append(entry)
            else:
                normal_a_pool.append(entry)

    delayed_done_pool.sort(key=lambda f: (minute_distance(f["sched"], now_cst_min), f["no"]))
    normal_d_pool.sort(key=lambda f: (minute_distance(f["sched"], now_cst_min), f["no"]))
    normal_a_pool.sort(key=lambda f: (minute_distance(f["sched"], now_cst_min), f["no"]))

    curated_flights = sort_flights(
        always_keep
        + delayed_done_pool[:25]
        + normal_d_pool[:12]
        + normal_a_pool[:12]
    )

    dep = stats["D"]
    arr = stats["A"]
    route_alerts = []
    if route_hnd["delayed"] or route_hnd["cancelled"] or route_hnd["diverted"]:
        route_alerts.append({"code": "HND", "label": "羽田", **route_hnd})

    now_cst = now_cst_dt.strftime("%Y-%m-%d %H:%M CST")
    return {
        "ok": True,
        "stale": False,
        "iata": "SZX",
        "name": "深圳宝安机场",
        "source": "深圳机场官网实时航班动态",
        "source_url": referer,
        "source_updated": now_cst,
        "fetched_at_utc": now_utc_iso,
        "total": dep["total"] + arr["total"],
        "delayed": dep["delayed"] + arr["delayed"],
        "delayed_today": dep["delayed_today"] + arr["delayed_today"],
        "cancelled": dep["cancelled"] + arr["cancelled"],
        "diverted": dep["diverted"] + arr["diverted"],
        "diverted_supported": True,
        "dep": {k: dep[k] for k in ("total", "delayed", "cancelled", "diverted")},
        "arr": {k: arr[k] for k in ("total", "delayed", "cancelled", "diverted")},
        "route_alerts": route_alerts,
        "flights_complete": False,
        "flights": curated_flights,
        "note": "延误为当前待起降班次；今日累计延误含已起降班次（含返航/备降/滑回）",
    }


def _classify_hnd_item(item: dict, sched: str, est: str) -> tuple[str, str, bool]:
    """Return (status, status_text, is_active_abnormal)."""
    code_rem = str(item.get("備考コード") or "").strip()
    ja_rem = str(item.get("備考和名称") or "").strip()
    en_rem = str(item.get("備考英名称") or "").strip()
    zh_rem = str((item.get("備考訳名称") or {}).get("zh-Hans") or "").strip()
    reason_zh = str((item.get("遅延理由訳名称") or {}).get("zh-Hans") or "").strip()
    joined = f"{ja_rem} {en_rem} {zh_rem}".lower()

    if any(kw.lower() in joined for kw in DIVERT_KEYWORDS):
        return "diverted", (zh_rem or "返航/备降"), True

    if code_rem == "015" or "欠航" in ja_rem or "取消" in zh_rem or "cancel" in joined:
        return "cancelled", "航班取消", True

    delay_kw = ("遅", "遅延", "未定", "調査", "不良", "機材", "延误", "delay", "weather", "indefinite", "adjusting")
    if code_rem in ("007", "009", "010", "011", "012", "013") or any(kw in joined for kw in delay_kw):
        if "天候調査" in ja_rem or "weather check" in joined:
            label = "天候调查中"
        elif "未定" in ja_rem or "indefinite" in joined:
            label = "时刻未定"
        elif "天候不良" in ja_rem or "badweather" in joined:
            label = "恶劣天气延误"
        elif "機材" in ja_rem or "adjusting" in joined:
            label = "运力调整延误"
        else:
            label = "延误"
        if reason_zh and reason_zh not in label:
            label = f"{label}·{reason_zh}"
        return "delayed", label, True

    clean_zh = "" if zh_rem.upper().startswith("EXIT") else zh_rem
    diff = delay_minutes(sched, est)
    if diff >= 15:
        if clean_zh in ("已起飞", "已到达"):
            return "delayed", f"延误{diff}分·{clean_zh}", False
        return "delayed", f"延误{diff}分", True

    return "normal", (clean_zh or "计划正常"), False


def fetch_hnd_flight_list(now_jst: datetime) -> list[dict]:
    referer = "https://tokyo-haneda.com/en/flight/dms_search.html"
    today_slash = now_jst.strftime("%Y/%m/%d")
    now_jst_min = now_jst.hour * 60 + now_jst.minute

    endpoints = [
        ("dms", "hdacfdep.json", "D", True),
        ("dms", "hdacfarv.json", "A", True),
        ("int", "hdacfdep.json", "D", False),
        ("int", "hdacfarv.json", "A", False),
    ]

    grouped: dict[tuple, dict] = {}

    for sect, fn, direction, is_dom in endpoints:
        url = f"https://tokyo-haneda.com/app_resource/flight/data/{sect}/{fn}"
        try:
            data = http_get_json(url, referer=referer, timeout=20)
        except Exception as exc:
            print(f"WARN [RJTT] detail fetch {sect}/{fn} failed: {exc}", file=sys.stderr)
            continue
        fi = data.get("flight_info") or []
        if not isinstance(fi, list):
            continue

        for item in fi:
            if not isinstance(item, dict):
                continue
            sched_raw = str(item.get("定刻") or "")
            if not sched_raw.startswith(today_slash):
                continue

            peer_code = str(
                item.get("行先地空港コード" if direction == "D" else "出発地空港コード") or ""
            ).strip().upper()
            peer_ja = str(
                item.get("行先地空港和名称" if direction == "D" else "出発地空港和名称") or ""
            ).strip()
            term = str(item.get("ターミナル区分") or "").strip()
            gate_or_spot = str(
                item.get("ゲート番号コード") or item.get("スポット番号") or item.get("変更時刻") or ""
            ).strip()

            airlines = item.get("航空会社") or []
            raw_nos: list[str] = []
            if isinstance(airlines, list):
                for a in airlines:
                    if not isinstance(a, dict):
                        continue
                    al_code = str(a.get("ＡＬコード") or "").strip()
                    f_num = str(a.get("便名") or "").strip()
                    if al_code and f_num:
                        raw_nos.append(f"{al_code}{f_num}")
            if not raw_nos:
                continue

            key = (is_dom, direction, peer_code, sched_raw, term, gate_or_spot)
            if key not in grouped:
                grouped[key] = {
                    "item": item,
                    "dir": direction,
                    "is_dom": is_dom,
                    "peer_code": peer_code,
                    "peer_ja": peer_ja,
                    "raw_nos": list(raw_nos),
                }
            else:
                grouped[key]["raw_nos"].extend(raw_nos)

    trip_keep: list[dict] = []
    cancel_div_pool: list[tuple[tuple, dict]] = []
    delayed_pool: list[tuple[tuple, dict]] = []
    normal_d_pool: list[tuple[int, str, dict]] = []
    normal_a_pool: list[tuple[int, str, dict]] = []

    for g in grouped.values():
        item = g["item"]
        direction = g["dir"]
        peer_code = g["peer_code"]
        peer = AIRPORT_ZH_MAP.get(peer_code) or g["peer_ja"] or peer_code or "未知"
        primary_no, al, is_my = choose_primary_and_al(g["raw_nos"])
        if not primary_no:
            continue

        sched = extract_hhmm(item.get("定刻"))
        est_raw = extract_hhmm(item.get("変更時刻"))
        est = est_raw if (est_raw and est_raw != sched) else ""
        status, status_text, is_active = _classify_hnd_item(item, sched, est)
        is_trip = is_my or (peer_code in ("HKD", "AKJ", "SZX"))

        entry = {
            "no": primary_no,
            "al": al,
            "dir": direction,
            "peer": peer,
            "code": peer_code,
            "sched": sched,
            "est": est,
            "status": status,
            "status_text": status_text,
            "trip": is_trip,
            "my": is_my,
        }

        if is_my or is_trip:
            trip_keep.append(entry)
        elif status in ("diverted", "cancelled"):
            prio = (
                0 if peer_code in HOKKAIDO_CODES else (1 if g["is_dom"] else 2),
                minute_distance(sched, now_jst_min),
                primary_no,
            )
            cancel_div_pool.append((prio, entry))
        elif status == "delayed":
            prio = (
                0 if is_active else 1,
                0 if peer_code in HOKKAIDO_CODES else 1,
                minute_distance(sched, now_jst_min),
                primary_no,
            )
            delayed_pool.append((prio, entry))
        elif direction == "D":
            normal_d_pool.append((minute_distance(sched, now_jst_min), primary_no, entry))
        else:
            normal_a_pool.append((minute_distance(sched, now_jst_min), primary_no, entry))

    cancel_div_pool.sort(key=lambda x: x[0])
    delayed_pool.sort(key=lambda x: x[0])
    normal_d_pool.sort(key=lambda x: (x[0], x[1]))
    normal_a_pool.sort(key=lambda x: (x[0], x[1]))

    combined = (
        trip_keep
        + [x[1] for x in cancel_div_pool[:45]]
        + [x[1] for x in delayed_pool[:45]]
        + [x[2] for x in normal_d_pool[:12]]
        + [x[2] for x in normal_a_pool[:12]]
    )
    return sort_flights(combined)


def fetch_hnd(now_utc_iso: str) -> dict:
    url = "https://tokyo-haneda.com/app_resource/flight/flightStatus/flight_status.json"
    data = http_get_json(url, referer="https://tokyo-haneda.com/flight/dms_search.html", timeout=20)
    if not isinstance(data, dict) or ("domesticFlights" not in data and "internationalFlights" not in data):
        raise ValueError("HND flight_status.json unexpected schema")

    dep = {"total": None, "delayed": 0, "cancelled": 0, "diverted": None}
    arr = {"total": None, "delayed": 0, "cancelled": 0, "diverted": None}
    route_acc: dict[str, dict[str, int]] = {
        code: {"delayed": 0, "cancelled": 0, "diverted": 0} for code in HND_ROUTE_MAP
    }

    for sect in ("domesticFlights", "internationalFlights"):
        sect_obj = data.get(sect) or {}
        for direction, target in (("departure", dep), ("arrival", arr)):
            regions = (sect_obj.get(direction) or {}).get("regions") or []
            for reg in regions:
                for loc in (reg.get("locations") or []):
                    st = loc.get("status") or {}
                    df = int(st.get("delayedFlights") or 0)
                    cf = int(st.get("cancelledFlights") or 0)
                    target["delayed"] += df
                    target["cancelled"] += cf
                    code = str(loc.get("cityCode") or "").upper()
                    if code in route_acc:
                        route_acc[code]["delayed"] += df
                        route_acc[code]["cancelled"] += cf

    route_alerts = []
    for code, label in HND_ROUTE_MAP.items():
        r = route_acc[code]
        if r["delayed"] or r["cancelled"]:
            route_alerts.append({
                "code": code,
                "label": label,
                "delayed": r["delayed"],
                "cancelled": r["cancelled"],
                "diverted": None,
            })

    now_jst = (parse_iso_utc(now_utc_iso) or datetime.now(timezone.utc)).astimezone(JST)
    flight_list = fetch_hnd_flight_list(now_jst)

    return {
        "ok": True,
        "stale": False,
        "iata": "HND",
        "name": "羽田机场",
        "source": "羽田机场官网实时汇总",
        "source_url": "https://tokyo-haneda.com/en/flight/dms_search.html",
        "source_updated": str(data.get("gettingAt") or ""),
        "fetched_at_utc": now_utc_iso,
        "total": None,
        "delayed": dep["delayed"] + arr["delayed"],
        "cancelled": dep["cancelled"] + arr["cancelled"],
        "diverted": None,
        "diverted_supported": False,
        "dep": dep,
        "arr": arr,
        "route_alerts": route_alerts,
        "flights_complete": False,
        "flights": flight_list,
        "note": "羽田官网公开汇总未单列返航/备降",
    }


def _extract_hap_remarks(item: dict) -> tuple[list[str], set[str]]:
    airlines = item.get("Airline") or []
    if not isinstance(airlines, list):
        airlines = []
    op = next((a for a in airlines if str(a.get("SharingfltDiv")) == "0"), airlines[0] if airlines else {})
    candidates = [op] if op else []

    def gather(entry: dict) -> list[str]:
        out: list[str] = []
        for k in ("Remark", "RemarkID"):
            v = entry.get(k)
            if isinstance(v, str) and v.strip():
                out.append(v.strip())
        rem_list = entry.get("Remarks")
        if isinstance(rem_list, list):
            for v in rem_list:
                if isinstance(v, str) and v.strip():
                    out.append(v.strip())
        return out

    remarks = []
    for c in candidates:
        remarks.extend(gather(c))
    if not remarks:
        for a in airlines:
            remarks.extend(gather(a))

    area_codes = {
        str(a.get("AreaCode") or "").upper()
        for a in airlines
        if isinstance(a, dict) and a.get("AreaCode")
    }
    return remarks, area_codes


def classify_hap_remarks(remarks: list[str]) -> str:
    """Priority: diverted MUST be checked before cancelled (引き返し overlaps internal cancel tables)."""
    if not remarks:
        return "normal"
    joined = " | ".join(remarks).lower()
    if any(kw.lower() in joined for kw in DIVERT_KEYWORDS):
        return "diverted"
    if any(kw.lower() in joined for kw in CANCEL_KEYWORDS):
        return "cancelled"
    if any(kw.lower() in joined for kw in DELAY_KEYWORDS):
        return "delayed"
    return "normal"


def _translate_hap_normal_remark(joined: str) -> str:
    if "到着済み" in joined or "arrived" in joined:
        return "已到达"
    if "出発済み" in joined or "departed" in joined:
        return "已起飞"
    if "搭乗中" in joined or "boarding" in joined:
        return "正在登机"
    if "搭乗案内中" in joined:
        return "登机中"
    if "最終搭乗" in joined or "final call" in joined:
        return "最终登机"
    if "手荷物引渡中" in joined:
        return "行李提取中"
    if "搭乗手続中" in joined or "check-in" in joined:
        return "办理登机"
    if "搭乗終了" in joined:
        return "登机结束"
    return ""


def fetch_hokkaido_airport(
    ver: str,
    slug: str,
    iata: str,
    name: str,
    source_url: str,
    now_utc_iso: str,
) -> dict:
    dep = {"total": 0, "delayed": 0, "cancelled": 0, "diverted": 0}
    arr = {"total": 0, "delayed": 0, "cancelled": 0, "diverted": 0}
    route_hnd = {"delayed": 0, "cancelled": 0, "diverted": 0}
    updated_candidates: list[str] = []
    fetched_routes = 0
    flight_rows: list[dict] = []

    for route in ("domestic", "international"):
        url = f"https://www.hokkaido-airports.com/api/{ver}/{slug}/static/fis/{route}/today.json"
        data = http_get_json(url, referer=f"https://www.hokkaido-airports.com/ja/{slug}/", timeout=20)
        if not isinstance(data, dict) or "items" not in data:
            raise ValueError(f"{iata} {ver}/{route} unexpected schema")
        fetched_routes += 1
        upd = data.get("updated")
        if isinstance(upd, str) and upd.strip():
            updated_candidates.append(upd.strip())
        items = data.get("items") or []
        for item in items:
            if not isinstance(item, dict):
                continue
            da = str(item.get("DA") or "").upper()
            bucket = dep if da == "D" else arr if da == "A" else None
            if bucket is None:
                continue
            bucket["total"] += 1
            remarks, area_codes = _extract_hap_remarks(item)
            cat = classify_hap_remarks(remarks)
            if cat in ("diverted", "cancelled", "delayed"):
                bucket[cat] += 1
                if "HND" in area_codes:
                    route_hnd[cat] += 1

            airlines = item.get("Airline") or []
            if not isinstance(airlines, list):
                airlines = []
            op = next(
                (a for a in airlines if isinstance(a, dict) and str(a.get("SharingfltDiv")) == "0"),
                next((a for a in airlines if isinstance(a, dict)), {}),
            )
            ordered_nos: list[str] = []
            if isinstance(op, dict) and op.get("Flight"):
                ordered_nos.append(str(op.get("Flight")))
            for a in airlines:
                if isinstance(a, dict) and a.get("Flight"):
                    ordered_nos.append(str(a.get("Flight")))
            primary_no, al, is_my = choose_primary_and_al(ordered_nos)
            if not primary_no:
                continue

            peer_code = str(op.get("AreaCode") or "").strip().upper()
            peer_raw = str(op.get("AreaName") or "").strip()
            peer = AIRPORT_ZH_MAP.get(peer_code) or peer_raw or peer_code or "未知"

            sched = extract_hhmm(item.get("ST"))
            est_raw = extract_hhmm(item.get("ET_AT"))
            est = est_raw if (est_raw and est_raw != sched) else ""

            joined_rem = " | ".join(remarks)
            joined_low = joined_rem.lower()
            if cat == "diverted":
                row_status = "diverted"
                status_text = "备降变更" if "目的地変更" in joined_rem else "返航/备降"
            elif cat == "cancelled":
                row_status = "cancelled"
                status_text = "航班取消"
            elif cat == "delayed":
                row_status = "delayed"
                status_text = "天候调查中" if "調査" in joined_rem else "延误"
            else:
                base_zh = _translate_hap_normal_remark(joined_low)
                diff = delay_minutes(sched, est)
                if diff >= 15:
                    row_status = "delayed"
                    status_text = f"延误{diff}分" + (f"·{base_zh}" if base_zh else "")
                else:
                    row_status = "normal"
                    status_text = base_zh or "计划正常"

            flight_rows.append({
                "no": primary_no,
                "al": al,
                "dir": da,
                "peer": peer,
                "code": peer_code,
                "sched": sched,
                "est": est,
                "status": row_status,
                "status_text": status_text,
                "trip": is_my or ("HND" in area_codes),
                "my": is_my,
            })

    if fetched_routes == 0:
        raise ValueError(f"{iata} no routes fetched")

    route_alerts = []
    if route_hnd["delayed"] or route_hnd["cancelled"] or route_hnd["diverted"]:
        route_alerts.append({"code": "HND", "label": "羽田", **route_hnd})

    source_updated = max(updated_candidates) if updated_candidates else ""
    return {
        "ok": True,
        "stale": False,
        "iata": iata,
        "name": name,
        "source": f"北海道エアポート公式 ({ver})",
        "source_url": source_url,
        "source_updated": source_updated,
        "fetched_at_utc": now_utc_iso,
        "total": dep["total"] + arr["total"],
        "delayed": dep["delayed"] + arr["delayed"],
        "cancelled": dep["cancelled"] + arr["cancelled"],
        "diverted": dep["diverted"] + arr["diverted"],
        "diverted_supported": True,
        "dep": dep,
        "arr": arr,
        "route_alerts": route_alerts,
        "flights_complete": True,
        "flights": sort_flights(flight_rows),
        "note": "含当日国内/国际线（引き返し/目的地変更归入返航/备降）",
    }


def load_previous(out_path: Path) -> dict:
    try:
        return json.loads(out_path.read_text(encoding="utf-8")).get("airports") or {}
    except Exception:
        return {}


def resolve_airport(icao: str, iata: str, name: str, source_url: str, fetcher, prev_map: dict, now_utc: datetime) -> dict:
    now_utc_iso = now_utc.strftime("%Y-%m-%dT%H:%M:%SZ")
    try:
        entry = fetcher(now_utc_iso)
        return entry
    except Exception as exc:
        err_msg = str(exc)
        prev = prev_map.get(icao)
        if isinstance(prev, dict) and prev.get("ok"):
            prev_dt = parse_iso_utc(prev.get("fetched_at_utc"))
            if prev_dt and (now_utc - prev_dt) < CACHE_MAX_AGE:
                kept = dict(prev)
                kept["stale"] = True
                kept["last_error"] = err_msg
                print(f"WARN [{icao}] fetch failed ({err_msg}); keeping fresh cache from {prev.get('fetched_at_utc')}", file=sys.stderr)
                return kept
        print(f"ERR  [{icao}] fetch failed ({err_msg}); no fresh cache", file=sys.stderr)
        return {
            "ok": False,
            "stale": False,
            "iata": iata,
            "name": name,
            "source_url": source_url,
            "error": err_msg,
        }


def fmt_summary(icao: str, ap: dict) -> str:
    if not ap.get("ok"):
        return f"{icao}: FAILED ({ap.get('error', 'unknown')})"
    stale_tag = " [STALE]" if ap.get("stale") else ""
    div_str = "N/A" if ap.get("diverted") is None else str(ap.get("diverted"))
    dly_extra = f" (today={ap['delayed_today']})" if "delayed_today" in ap else ""
    tot_str = str(ap.get("total")) if ap.get("total") is not None else "-"
    fl_count = len(ap.get("flights") or [])
    comp = "all" if ap.get("flights_complete") else "curated"
    return (
        f"{icao} ({ap.get('iata')}){stale_tag}: total={tot_str} "
        f"delayed={ap.get('delayed')}{dly_extra} cancelled={ap.get('cancelled')} diverted={div_str} "
        f"routes={len(ap.get('route_alerts') or [])} flights={fl_count}({comp})"
    )


def main() -> int:
    env_out = os.environ.get("AIRPORT_FLIGHTS_OUT")
    out_path = (
        Path(env_out)
        if env_out
        else Path(__file__).resolve().parent.parent / "data" / "airport_flights.json"
    )
    out_path.parent.mkdir(parents=True, exist_ok=True)
    prev_map = load_previous(out_path)
    now_utc = datetime.now(timezone.utc)
    now_jst = now_utc.astimezone(JST)

    specs = [
        ("ZGSZ", "SZX", "深圳宝安机场", "https://www.szairport.com/szairport/cfhb/Departure_Arrival.shtml", fetch_szx),
        ("RJTT", "HND", "羽田机场", "https://tokyo-haneda.com/en/flight/dms_search.html", fetch_hnd),
        (
            "RJCH",
            "HKD",
            "函馆机场",
            "https://www.airport.ne.jp/",
            lambda ts: fetch_hokkaido_airport("v1", "hakodate", "HKD", "函馆机场", "https://www.airport.ne.jp/", ts),
        ),
        (
            "RJEC",
            "AKJ",
            "旭川机场",
            "https://www.aapb.co.jp/en/",
            lambda ts: fetch_hokkaido_airport("v2", "asahikawa", "AKJ", "旭川机场", "https://www.aapb.co.jp/en/", ts),
        ),
    ]

    airports: dict[str, dict] = {}
    ok_count = 0
    for icao, iata, name, source_url, fn in specs:
        ap = resolve_airport(icao, iata, name, source_url, fn, prev_map, now_utc)
        airports[icao] = ap
        if ap.get("ok"):
            ok_count += 1
        print(fmt_summary(icao, ap))

    if ok_count == 0:
        print("ERROR: all 4 airport endpoints failed with no valid cache.", file=sys.stderr)
        return 1

    payload = {
        "schema": 1,
        "fetched_at": now_jst.strftime("%Y-%m-%d %H:%M JST"),
        "fetched_at_utc": now_utc.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "airports": airports,
    }
    out_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {out_path} ({out_path.stat().st_size} bytes), ok={ok_count}/4")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
