#!/usr/bin/env python3
"""Fetch JR Hokkaido official operation status for itinerary lines and write jr_status.json."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import urllib.request
from datetime import datetime, timezone, timedelta
from pathlib import Path

JST = timezone(timedelta(hours=9))
UA = "Mozilla/5.0 (compatible; HokkaidoWeatherBot/1.0; +https://error404e2.github.io/hokkaido-weather/)"
BASE_URL = "https://www3.jrhokkaido.co.jp/webunkou/json/area"

# 4 JR Hokkaido areas covering the Jan 2027 itinerary:
# 01: 札幌近郊 (spo), 02: 道央 (doo), 03: 道南 (donan), 04: 道北 (dohoku)
AREAS = [
    {"code": "01", "key": "spo", "name": "札幌近郊", "url": "https://www3.jrhokkaido.co.jp/webunkou/area_spo_sc.html"},
    {"code": "02", "key": "doo", "name": "道央地区", "url": "https://www3.jrhokkaido.co.jp/webunkou/area_doo_sc.html"},
    {"code": "03", "key": "donan", "name": "道南地区", "url": "https://www3.jrhokkaido.co.jp/webunkou/area_donan_sc.html"},
    {"code": "04", "key": "dohoku", "name": "道北地区", "url": "https://www3.jrhokkaido.co.jp/webunkou/area_dohoku_sc.html"},
]

ITINERARY_LINES = [
    {
        "key": "express",
        "name": "特急列车（北斗·宗谷·佐吕别）",
        "trip": "1/13 北斗5号 · 1/17 宗谷号 · 1/18 佐吕别4号",
        "area_key": "doo",
        "url": "https://www3.jrhokkaido.co.jp/webunkou/area_doo_sc.html",
    },
    {
        "key": "soya",
        "name": "宗谷线（旭川 ↔ 稚内）",
        "trip": "1/17 宗谷号 · 1/18 佐吕别4号",
        "area_key": "dohoku",
        "url": "https://www3.jrhokkaido.co.jp/webunkou/area_dohoku_sc.html",
    },
    {
        "key": "hakodate",
        "name": "函馆线（函馆 ↔ 札幌 ↔ 旭川）",
        "trip": "1/13 函馆→登别 · 1/17 札幌→旭川段",
        "area_key": "donan",
        "url": "https://www3.jrhokkaido.co.jp/webunkou/area_donan_sc.html",
    },
    {
        "key": "muroran",
        "name": "室兰线（登别 ↔ 竹浦 ↔ 苫小牧）",
        "trip": "1/13 登别→竹浦 · 1/14 竹浦→苫小牧",
        "area_key": "doo",
        "url": "https://www3.jrhokkaido.co.jp/webunkou/area_doo_sc.html",
    },
    {
        "key": "hakochise",
        "name": "函馆·千岁线（小樽 ↔ 札幌 ↔ 南千岁）",
        "trip": "1/14 南千岁→札幌 · 1/15 小樽往返",
        "area_key": "spo",
        "url": "https://www3.jrhokkaido.co.jp/webunkou/area_spo_sc.html",
    },
    {
        "key": "airport",
        "name": "快速 Airport（新千岁 ↔ 札幌 ↔ 小樽）",
        "trip": "1/14 快速 Airport 63 · 1/15 小樽往返",
        "area_key": "spo",
        "url": "https://www3.jrhokkaido.co.jp/webunkou/area_spo_sc.html",
    },
]

WEATHER_KEYWORDS = (
    "大雪", "暴風雪", "吹雪", "除雪", "着雪", "雪", "強風", "暴風", "風",
    "悪天候", "荒天", "大雨", "雨", "雷", "落雷", "濃霧", "霧", "低温",
    "凍結", "なだれ", "雪崩", "高波", "波浪", "台風",
    "暴风雪", "强风", "降雪", "恶劣天气", "天气", "大风", "雷电", "浓雾", "结冰",
)


def fetch_json(url: str, timeout: int = 15) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8-sig"))


def is_weather_related(text: str) -> bool:
    return any(kw in text for kw in WEATHER_KEYWORDS)


def extract_day_block(sc_map: dict, ja_map: dict, day_key: str) -> dict:
    date_text = ""
    area_status = {}
    senku_status = {}
    notices = []
    seen_notices = set()

    for area in AREAS:
        acode = area["code"]
        akey = area["key"]
        sc_day = (sc_map.get(acode) or {}).get(day_key) or {}
        ja_day = (ja_map.get(acode) or {}).get(day_key) or {}

        if not date_text:
            date_text = sc_day.get("dateText") or ja_day.get("dateText") or ""

        a_st = sc_day.get("areaStatus") or ja_day.get("areaStatus") or {}
        if akey in a_st:
            area_status[akey] = a_st[akey]

        s_st = sc_day.get("senkuStatus") or ja_day.get("senkuStatus") or {}
        for line in ITINERARY_LINES:
            lk = line["key"]
            val = s_st.get(lk)
            if val is None:
                continue
            prev = senku_status.get(lk)
            # Priority: 1 (disruption) > 0 (normal) > 2 (service closed)
            if prev is None:
                senku_status[lk] = val
            elif val == 1 or (prev == 2 and val == 0):
                senku_status[lk] = val

        # Collect active announcements (gaikyo)
        sc_gaikyo = sc_day.get("gaikyo") or []
        ja_gaikyo = ja_day.get("gaikyo") or []
        max_len = max(len(sc_gaikyo), len(ja_gaikyo))
        for i in range(max_len):
            sg = sc_gaikyo[i] if i < len(sc_gaikyo) else {}
            jg = ja_gaikyo[i] if i < len(ja_gaikyo) else {}
            eikyo = sg.get("eikyo") or jg.get("eikyo") or {}
            affected_areas = [a["key"] for a in AREAS if eikyo.get(a["key"]) == 1]
            sc_title = (sg.get("title") or "").strip()
            ja_title = (jg.get("title") or "").strip()
            ja_body = (jg.get("honbun") or "").strip()
            sc_body = (sg.get("honbun") or "").strip()
            n_time = (sg.get("time") or jg.get("time") or "").strip()

            # Skip "no delay" placeholder entries
            if not affected_areas and not sc_title and not ja_title:
                continue

            combined = f"{sc_title} {sc_body} {ja_title} {ja_body}"
            dedup_key = f"{sc_title}|{ja_title}|{ja_body}"
            if dedup_key in seen_notices:
                continue
            seen_notices.add(dedup_key)
            notices.append({
                "time": n_time,
                "title_sc": sc_title,
                "title_ja": ja_title,
                "body_ja": ja_body,
                "affected_areas": affected_areas,
                "is_weather": is_weather_related(combined),
            })

    # Determine per-line weather flag if line is disrupted (status == 1)
    lines_out = []
    for line in ITINERARY_LINES:
        lk = line["key"]
        st = senku_status.get(lk, 2)
        area_notices = [n for n in notices if line["area_key"] in n["affected_areas"]]
        weather_hit = st == 1 and any(n["is_weather"] for n in area_notices)
        lines_out.append({
            "key": lk,
            "name": line["name"],
            "trip": line["trip"],
            "area_key": line["area_key"],
            "url": line["url"],
            "status": st,
            "is_weather": weather_hit,
        })

    return {
        "date_text": date_text,
        "area_status": area_status,
        "lines": lines_out,
        "notices": notices,
    }


def commit_if_needed(payload: dict) -> None:
    rel_path = "hokkaido-weather/data/jr_status.json"
    try:
        old_raw = subprocess.check_output(
            ["git", "show", f"HEAD:{rel_path}"], stderr=subprocess.DEVNULL
        ).decode("utf-8")
        old_data = json.loads(old_raw)
    except Exception:
        old_data = None

    changed = (
        old_data is None
        or old_data.get("today") != payload.get("today")
        or old_data.get("tomorrow") != payload.get("tomorrow")
    )
    is_hourly = datetime.now(timezone.utc).minute < 20
    is_manual = os.environ.get("EVENT_NAME", "") == "workflow_dispatch"
    if not (changed or is_hourly or is_manual):
        print("No status change and not hourly heartbeat; skipping commit.")
        return

    print(f"Proceeding to commit (changed={changed}, is_hourly={is_hourly}, is_manual={is_manual}).")
    subprocess.check_call(["git", "config", "user.name", "github-actions[bot]"])
    subprocess.check_call(["git", "config", "user.email", "41898282+github-actions[bot]@users.noreply.github.com"])
    subprocess.check_call(["git", "add", rel_path])
    diff = subprocess.run(["git", "diff", "--cached", "--quiet"])
    if diff.returncode != 0:
        subprocess.check_call(["git", "commit", "-m", "chore(jr-status): update JR Hokkaido operation status"])
        subprocess.check_call(["git", "push"])


def main() -> int:
    sc_map = {}
    ja_map = {}
    jrh_time = ""

    for area in AREAS:
        acode = area["code"]
        try:
            sc_data = fetch_json(f"{BASE_URL}/area_{acode}_sc.json")
            sc_map[acode] = sc_data
            if not jrh_time and sc_data.get("time"):
                jrh_time = sc_data["time"]
        except Exception as exc:
            print(f"WARN: failed to fetch area_{acode}_sc.json: {exc}", file=sys.stderr)
        try:
            ja_data = fetch_json(f"{BASE_URL}/area_{acode}.json")
            ja_map[acode] = ja_data
            if not jrh_time and ja_data.get("time"):
                jrh_time = ja_data["time"]
        except Exception as exc:
            print(f"WARN: failed to fetch area_{acode}.json: {exc}", file=sys.stderr)

    if not sc_map and not ja_map:
        print("ERROR: all JR Hokkaido area endpoints failed.", file=sys.stderr)
        return 1

    now_jst = datetime.now(JST)
    payload = {
        "schema": 1,
        "source": "JR Hokkaido Official WebUnkou",
        "fetched_at": now_jst.strftime("%Y-%m-%d %H:%M JST"),
        "jrh_time": jrh_time,
        "today": extract_day_block(sc_map, ja_map, "today"),
        "tomorrow": extract_day_block(sc_map, ja_map, "tomorrow"),
    }

    out_path = Path(__file__).resolve().parent.parent / "data" / "jr_status.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {out_path} ({out_path.stat().st_size} bytes), jrh_time={jrh_time}")

    if "--commit" in sys.argv[1:]:
        commit_if_needed(payload)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
