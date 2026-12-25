#!/usr/bin/env python3
"""Aggregate live airport flight disruption stats (delayed/cancelled/diverted)
for SZX (ZGSZ), HND (RJTT), HKD (RJCH), and AKJ (RJEC) into airport_flights.json.

Uses Python standard library only.
"""

from __future__ import annotations

import json
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

JST = timezone(timedelta(hours=9))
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

DIVERT_KEYWORDS = ("引き返", "引返", "目的地変更", "ダイバート", "に向かいました", "divert")
CANCEL_KEYWORDS = ("欠航", "cancel")
DELAY_KEYWORDS = ("遅れ", "おくれ", "遅延", "時刻変更", "未定", "天候調査", "調査中", "delay")


def http_get_json(url: str, referer: str | None = None, timeout: int = 20) -> dict:
    headers = {"User-Agent": UA, "Accept": "application/json, text/plain, */*"}
    if referer:
        headers["Referer"] = referer
    last_exc: Exception | None = None
    for attempt in range(2):
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = resp.read().decode("utf-8-sig", errors="replace")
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

            orig = str(item.get("startStationThreecharcode") or "")
            dest = str(item.get("terminalStationThreecharcode") or "")
            peer = dest if flag == "D" else orig
            if "东京" in peer or "羽田" in peer:
                if cat == "diverted":
                    route_hnd["diverted"] += 1
                elif cat == "cancelled":
                    route_hnd["cancelled"] += 1
                elif cat == "delayed_active":
                    route_hnd["delayed"] += 1

    dep = stats["D"]
    arr = stats["A"]
    route_alerts = []
    if route_hnd["delayed"] or route_hnd["cancelled"] or route_hnd["diverted"]:
        route_alerts.append({"code": "HND", "label": "羽田", **route_hnd})

    now_cst = datetime.now(timezone(timedelta(hours=8))).strftime("%Y-%m-%d %H:%M CST")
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
        "note": "延误为当前待起降班次；今日累计延误含已起降班次（含返航/备降/滑回）",
    }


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
    return (
        f"{icao} ({ap.get('iata')}){stale_tag}: total={tot_str} "
        f"delayed={ap.get('delayed')}{dly_extra} cancelled={ap.get('cancelled')} diverted={div_str} "
        f"routes={len(ap.get('route_alerts') or [])}"
    )


def main() -> int:
    out_path = Path(__file__).resolve().parent.parent / "data" / "airport_flights.json"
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
