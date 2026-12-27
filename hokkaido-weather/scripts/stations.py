"""Shared station metadata for Tokyo, Enoshima, and the 5 Hokkaido JMA ground observation stations."""

STATIONS = [
    {
        "id": "tokyo",
        "name": "东京",
        "en": "Tokyo",
        "lat": 35.6917,
        "lon": 139.7500,
        "land": None,
        "alt_m": 25,
        "alt_note": "",
        "amedas_id": "44132",
        "etrn_type": "s1",
        "prec_no": "44",
        "block_no": "47662",
        "jma_region": "关东甲信",
    },
    {
        "id": "enoshima",
        "name": "江之岛",
        "en": "Enoshima",
        "lat": 35.3200,
        "lon": 139.4500,
        "land": None,
        "alt_m": 5,
        "alt_note": "辻堂海岸站",
        "amedas_id": "46141",
        "etrn_type": "a1",
        "prec_no": "46",
        "block_no": "0392",
        "jma_region": "关东甲信",
    },
    {
        "id": "sapporo",
        "name": "札幌",
        "en": "Sapporo",
        "lat": 43.0600,
        "lon": 141.3283,
        "land": None,
        "alt_m": 17,
        "alt_note": "",
        "amedas_id": "14163",
        "etrn_type": "s1",
        "prec_no": "14",
        "block_no": "47412",
        "jma_region": "日本海侧",
    },
    {
        "id": "hakodate",
        "name": "函馆",
        "en": "Hakodate",
        "lat": 41.8167,
        "lon": 140.7533,
        "land": [42.0000, 140.7500],
        "alt_m": 35,
        "alt_note": "",
        "amedas_id": "23232",
        "etrn_type": "s1",
        "prec_no": "23",
        "block_no": "47430",
        "jma_region": "太平洋侧",
    },
    {
        "id": "wakkanai",
        "name": "稚内",
        "en": "Wakkanai",
        "lat": 45.4150,
        "lon": 141.6783,
        "land": [45.0000, 142.0000],
        "alt_m": 3,
        "alt_note": "",
        "amedas_id": "11016",
        "etrn_type": "s1",
        "prec_no": "11",
        "block_no": "47401",
        "jma_region": "日本海侧",
    },
    {
        "id": "asahikawa",
        "name": "旭川",
        "en": "Asahikawa",
        "lat": 43.7567,
        "lon": 142.3717,
        "land": None,
        "alt_m": 120,
        "alt_note": "",
        "amedas_id": "12442",
        "etrn_type": "s1",
        "prec_no": "12",
        "block_no": "47407",
        "jma_region": "日本海侧",
    },
    {
        "id": "noboribetsu",
        "name": "登别",
        "en": "Noboribetsu",
        "lat": 42.4583,
        "lon": 141.1183,
        "land": None,
        "alt_m": 197,
        "alt_note": "海拔 197m 温泉侧",
        "amedas_id": "21312",
        "etrn_type": "a1",
        "prec_no": "21",
        "block_no": "0134",
        "jma_region": "太平洋侧",
    },
]

# Historical El Nino winters (DJF ONI >= +0.5C, start year of winter season)
ELNINO_WINTERS = [
    1951, 1953, 1957, 1963, 1965, 1968, 1972, 1976, 1977, 1982, 1986, 1987,
    1991, 1994, 1997, 2002, 2004, 2006, 2009, 2014, 2015, 2018, 2019, 2023,
]
PAST5_WINTERS = [2021, 2022, 2023, 2024, 2025]
PAST10_WINTERS = [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025]

# Snow-season calendar keys: Oct 15 -> Apr 30 (198 non-leap days)
def build_cal_keys():
    from datetime import date, timedelta
    keys = []
    d = date(2025, 10, 15)
    end = date(2026, 4, 30)
    while d <= end:
        keys.append(d.strftime("%m-%d"))
        d += timedelta(days=1)
    return keys
