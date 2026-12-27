/* ==================== Live Airport/Ropeway Status, Flights & Sunset/Wind-Chill Module ==================== */
(function () {
  const WORKER_URL = "https://hokkaido-ops.a2083077314.workers.dev/";
  const FLIGHT_STATUS_URL = "./data/airport_flights.json";

  const CITIES = [
    { id: "tokyo", name: "东京", lat: 35.6762, lon: 139.6503 },
    { id: "enoshima", name: "江之岛", lat: 35.3000, lon: 139.4800 },
    { id: "sapporo", name: "札幌", lat: 43.0618, lon: 141.3545 },
    { id: "hakodate", name: "函馆", lat: 41.7687, lon: 140.7288 },
    { id: "noboribetsu", name: "登别", lat: 42.4936, lon: 141.1422 },
    { id: "wakkanai", name: "稚内", lat: 45.4157, lon: 141.6731 },
    { id: "asahikawa", name: "旭川", lat: 43.7706, lon: 142.3650 }
  ];

  const AIRPORT_META = {
    ZGSZ: { label: "深圳宝安机场", url: "https://www.szairport.com/szairport/cfhb/Departure_Arrival.shtml", order: 0 },
    RJTT: { label: "羽田机场", url: "https://tokyo-haneda.com/en/flight/dms_search.html", order: 1 },
    RJCH: { label: "函馆机场", url: "https://www.airport.ne.jp/", order: 2 },
    RJEC: { label: "旭川机场", url: "https://www.aapb.co.jp/en/", order: 3 }
  };

  function injectStyles() {
    if (document.getElementById("ops-module-style")) return;
    const style = document.createElement("style");
    style.id = "ops-module-style";
    style.textContent = `
      .ops-head-tools {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .ops-sync-meta {
        font-size: 0.72rem;
        color: var(--muted);
        font-variant-numeric: tabular-nums;
      }
      .ops-refresh-btn {
        border: 1px solid var(--border-strong);
        background: var(--card-sub);
        color: var(--fg);
        border-radius: 7px;
        padding: 3px 9px;
        font-size: 0.72rem;
        font-weight: 600;
        cursor: pointer;
        transition: border-color 0.15s ease, color 0.15s ease;
      }
      .ops-refresh-btn:hover {
        border-color: var(--accent);
        color: var(--accent);
      }
      .ops-live-grid {
        display: grid;
        grid-template-columns: repeat(5, minmax(0, 1fr));
        gap: 8px;
        margin-bottom: 10px;
      }
      .ops-live-item {
        padding: 9px 11px;
        border-radius: 10px;
        background: var(--card-sub);
        border: 1px solid var(--border);
        display: flex;
        flex-direction: column;
        gap: 4px;
        text-decoration: none;
        color: inherit;
        transition: border-color 0.15s ease, transform 0.15s ease;
      }
      .ops-live-item:hover {
        border-color: var(--accent);
        transform: translateY(-1px);
      }
      .ops-live-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        font-size: 0.82rem;
        font-weight: 700;
        color: var(--fg);
      }
      .ops-status-pill {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 2px 7px;
        border-radius: 999px;
        font-size: 0.67rem;
        font-weight: 700;
        white-space: nowrap;
      }
      .ops-status-pill::before {
        content: "";
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: currentColor;
      }
      .ops-status-pill.s-ok { background: rgba(16, 185, 129, 0.15); color: #059669; }
      .ops-status-pill.s-info { background: rgba(14, 165, 233, 0.15); color: #0284c7; }
      .ops-status-pill.s-warn { background: rgba(245, 158, 11, 0.16); color: #b45309; }
      .ops-status-pill.s-bad { background: rgba(220, 38, 38, 0.15); color: #dc2626; }
      .ops-status-pill.s-idle { background: rgba(148, 163, 184, 0.16); color: var(--muted); }
      [data-theme="dark"] .ops-status-pill.s-ok { color: #34d399; }
      [data-theme="dark"] .ops-status-pill.s-info { color: #38bdf8; }
      [data-theme="dark"] .ops-status-pill.s-warn { color: #fbbf24; }
      [data-theme="dark"] .ops-status-pill.s-bad { color: #f87171; }
      .ops-live-main {
        font-size: 0.78rem;
        font-weight: 600;
        color: var(--fg);
      }
      .ops-live-sub {
        font-size: 0.71rem;
        color: var(--muted);
        font-variant-numeric: tabular-nums;
      }
      .ops-flt-strip {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        margin-top: 3px;
        padding-top: 5px;
        border-top: 1px dashed var(--border);
      }
      .ops-flt-tag {
        display: inline-flex;
        align-items: center;
        padding: 1px 6px;
        border-radius: 5px;
        font-size: 0.67rem;
        font-weight: 700;
        line-height: 1.45;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }
      .ops-flt-tag.f-ok { background: rgba(16, 185, 129, 0.14); color: #059669; }
      .ops-flt-tag.f-dly { background: rgba(245, 158, 11, 0.16); color: #b45309; }
      .ops-flt-tag.f-can { background: rgba(220, 38, 38, 0.14); color: #dc2626; }
      .ops-flt-tag.f-div { background: rgba(190, 24, 93, 0.14); color: #be185d; }
      .ops-flt-tag.f-zero { background: rgba(148, 163, 184, 0.14); color: var(--muted); font-weight: 600; }
      .ops-flt-tag.f-na { background: rgba(148, 163, 184, 0.12); color: var(--muted); font-weight: 600; }
      .ops-flt-route {
        font-size: 0.66rem;
        color: #b45309;
        font-weight: 600;
        line-height: 1.35;
        margin-top: 1px;
      }
      .ops-flt-route.is-severe { color: #dc2626; }
      [data-theme="dark"] .ops-flt-tag.f-ok { color: #34d399; }
      [data-theme="dark"] .ops-flt-tag.f-dly { color: #fbbf24; }
      [data-theme="dark"] .ops-flt-tag.f-can { color: #f87171; }
      [data-theme="dark"] .ops-flt-tag.f-div { color: #f472b6; }
      [data-theme="dark"] .ops-flt-route { color: #fbbf24; }
      [data-theme="dark"] .ops-flt-route.is-severe { color: #f87171; }
      .ops-link-row {
        display: flex;
        flex-wrap: wrap;
        gap: 7px;
        align-items: center;
      }
      .ops-chip-link {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 5px 10px;
        border-radius: 8px;
        background: var(--card-sub);
        border: 1px solid var(--border-strong);
        color: var(--fg);
        text-decoration: none;
        font-size: 0.76rem;
        font-weight: 600;
        transition: border-color 0.15s ease, color 0.15s ease;
      }
      .ops-chip-link:hover {
        border-color: var(--accent);
        color: var(--accent);
      }
      .ops-chip-link.is-warn {
        border-color: color-mix(in srgb, #d97706 45%, var(--border));
      }
      .ops-sun-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
        gap: 8px;
      }
      .ops-sun-item {
        padding: 9px 10px;
        border-radius: 10px;
        background: var(--card-sub);
        border: 1px solid var(--border);
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .ops-sun-city {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-weight: 700;
        font-size: 0.86rem;
        color: var(--fg);
      }
      .ops-sun-line {
        font-size: 0.74rem;
        color: var(--muted);
        font-variant-numeric: tabular-nums;
      }
      .ops-sun-line strong {
        color: var(--fg);
      }
      .ops-chill-pill {
        display: inline-flex;
        align-items: center;
        width: fit-content;
        padding: 2px 7px;
        border-radius: 999px;
        font-size: 0.68rem;
        font-weight: 700;
        margin-top: 2px;
      }
      .ops-chill-pill.c-mild { background: rgba(14, 165, 233, 0.14); color: #0284c7; }
      .ops-chill-pill.c-cold { background: rgba(245, 158, 11, 0.15); color: #b45309; }
      .ops-chill-pill.c-severe { background: rgba(220, 38, 38, 0.14); color: #dc2626; }
      [data-theme="dark"] .ops-chill-pill.c-mild { color: #38bdf8; }
      [data-theme="dark"] .ops-chill-pill.c-cold { color: #fbbf24; }
      [data-theme="dark"] .ops-chill-pill.c-severe { color: #f87171; }
      @media (prefers-color-scheme: dark) {
        :root:not([data-theme="light"]) .ops-status-pill.s-ok { color: #34d399; }
        :root:not([data-theme="light"]) .ops-status-pill.s-info { color: #38bdf8; }
        :root:not([data-theme="light"]) .ops-status-pill.s-warn { color: #fbbf24; }
        :root:not([data-theme="light"]) .ops-status-pill.s-bad { color: #f87171; }
        :root:not([data-theme="light"]) .ops-chill-pill.c-mild { color: #38bdf8; }
        :root:not([data-theme="light"]) .ops-chill-pill.c-cold { color: #fbbf24; }
        :root:not([data-theme="light"]) .ops-chill-pill.c-severe { color: #f87171; }
        :root:not([data-theme="light"]) .ops-flt-tag.f-ok { color: #34d399; }
        :root:not([data-theme="light"]) .ops-flt-tag.f-dly { color: #fbbf24; }
        :root:not([data-theme="light"]) .ops-flt-tag.f-can { color: #f87171; }
        :root:not([data-theme="light"]) .ops-flt-tag.f-div { color: #f472b6; }
        :root:not([data-theme="light"]) .ops-flt-route { color: #fbbf24; }
        :root:not([data-theme="light"]) .ops-flt-route.is-severe { color: #f87171; }
      }
      @media (max-width: 1024px) {
        .ops-live-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
      @media (max-width: 860px) {
        .ops-sun-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
      @media (max-width: 520px) {
        .ops-head-tools { width: 100%; justify-content: space-between; }
        .ops-refresh-btn { min-height: 36px; padding: 6px 12px; font-size: 0.78rem; }
        .ops-chip-link { min-height: 36px; padding: 6px 11px; }
        .ops-live-grid { grid-template-columns: 1fr; }
        .ops-sun-grid { grid-template-columns: 1fr; }
      }
    `;
    document.head.appendChild(style);
  }

  function decodeWx(wx) {
    if (!wx) return "无显著降水";
    const s = String(wx).toUpperCase();
    const parts = [];
    if (s.includes("TS")) parts.push("雷暴");
    if (s.includes("BLSN")) parts.push("吹雪");
    else if (s.includes("SHSN")) parts.push(s.startsWith("-") ? "小阵雪" : s.startsWith("+") ? "强阵雪" : "阵雪");
    else if (s.includes("SN")) parts.push(s.startsWith("-") ? "小雪" : s.startsWith("+") ? "大雪" : "降雪");
    if (s.includes("FZRA") || s.includes("FZFG")) parts.push("冻雨/冻雾");
    else if (s.includes("RA")) parts.push(s.startsWith("-") ? "小雨" : s.startsWith("+") ? "大雨" : "降雨");
    if (s.includes("FG") && !s.includes("FZFG")) parts.push("浓雾");
    else if (s.includes("BR")) parts.push("轻雾");
    return parts.length ? parts.join(" · ") : wx;
  }

  function fmtVisib(v) {
    if (v == null || v === "") return "—";
    if (String(v).includes("+")) return "≥10 km";
    const num = parseFloat(v);
    if (Number.isNaN(num)) return String(v);
    const km = num * 1.609;
    return km >= 10 ? "≥10 km" : `${km.toFixed(1)} km`;
  }

  function fmtWindMs(kt, gustKt) {
    if (kt == null) return "—";
    const ms = (kt * 0.514444).toFixed(1);
    if (gustKt != null) {
      const gms = (gustKt * 0.514444).toFixed(1);
      return `${ms} m/s (阵风 ${gms})`;
    }
    return `${ms} m/s`;
  }

  function fmtJstTime(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const jst = new Date(d.getTime() + 9 * 3600 * 1000);
    const hh = String(jst.getUTCHours()).padStart(2, "0");
    const mm = String(jst.getUTCMinutes()).padStart(2, "0");
    return `${hh}:${mm} JST`;
  }

  function fltBadge(cat) {
    const c = (cat || "").toUpperCase();
    if (c === "VFR") return { cls: "s-ok", text: "VFR 良好" };
    if (c === "MVFR") return { cls: "s-info", text: "MVFR 边缘" };
    if (c === "IFR") return { cls: "s-warn", text: "IFR 仪表" };
    if (c === "LIFR") return { cls: "s-bad", text: "LIFR 低能见度" };
    return { cls: "s-idle", text: "实况待定" };
  }

  function decodeWmoZhSimple(code) {
    const c = Number(code);
    if (c === 0) return "晴朗";
    if (c === 1) return "大部晴朗";
    if (c === 2) return "多云";
    if (c === 3) return "阴天";
    if (c === 45 || c === 48) return "有雾";
    if (c >= 51 && c <= 57) return "毛毛雨";
    if (c === 61 || c === 80) return "小雨";
    if (c === 63 || c === 81) return "中雨";
    if (c === 65 || c === 82) return "大雨";
    if (c >= 71 && c <= 77) return "降雪";
    if (c >= 95) return "雷阵雨";
    return "多云";
  }

  async function fetchZgszFallback() {
    const url = "https://api.open-meteo.com/v1/forecast?latitude=22.6394&longitude=113.8108&current=temperature_2m,wind_speed_10m,wind_gusts_10m,visibility,weather_code&wind_speed_unit=ms&timezone=Asia%2FShanghai";
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const d = await res.json();
      const cur = d && d.current;
      if (!cur) return null;
      const visM = typeof cur.visibility === "number" ? cur.visibility : null;
      const wCode = typeof cur.weather_code === "number" ? cur.weather_code : null;
      let fltCat = "VFR";
      if ((visM != null && visM < 1600) || (wCode != null && wCode >= 95)) fltCat = "LIFR";
      else if (visM != null && visM < 4800) fltCat = "IFR";
      else if (visM != null && visM < 8000) fltCat = "MVFR";
      const timeStr = typeof cur.time === "string" && cur.time.length >= 16 ? `${cur.time.slice(11, 16)} CST` : "";
      return {
        icao: "ZGSZ",
        name: "深圳宝安机场",
        reportTime: typeof cur.time === "string" ? `${cur.time}+08:00` : "",
        localTimeStr: timeStr,
        fltCat,
        tempC: typeof cur.temperature_2m === "number" ? Number(cur.temperature_2m.toFixed(1)) : null,
        windKt: typeof cur.wind_speed_10m === "number" ? cur.wind_speed_10m / 0.514444 : null,
        gustKt: typeof cur.wind_gusts_10m === "number" ? cur.wind_gusts_10m / 0.514444 : null,
        visibMi: visM == null ? null : (visM >= 10000 ? "6+" : (visM / 1609.34).toFixed(1)),
        wxText: decodeWmoZhSimple(wCode),
        isOpenMeteo: true,
        raw: "Open-Meteo 宝安机场实时气象（Worker 接入 ZGSZ 后自动切换 METAR）"
      };
    } catch (_) {
      return null;
    }
  }

  function escapeAttr(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function renderFlightStrip(apFlt) {
    if (!apFlt || !apFlt.ok) {
      return `<div class="ops-flt-strip"><span class="ops-flt-tag f-na">✈ 航班统计暂不可用</span></div>`;
    }
    const dly = Number(apFlt.delayed || 0);
    const can = Number(apFlt.cancelled || 0);
    const div = apFlt.diverted == null ? null : Number(apFlt.diverted);
    const noteAttr = escapeAttr(apFlt.note || "未单列返航/备降");
    const dlyTip = apFlt.delayed_today != null
      ? ` title="${escapeAttr(`当前待起降延误 ${dly} 班（今日累计延误 ${apFlt.delayed_today} 班）`)}"`
      : "";

    const tags = [];
    if (dly === 0 && can === 0 && (div === 0 || div === null)) {
      tags.push(`<span class="ops-flt-tag f-ok">✈ 延误0 · 取消0${div === 0 ? " · 返航0" : ""}</span>`);
      if (div === null) {
        tags.push(`<span class="ops-flt-tag f-na" title="${noteAttr}">返航未单列</span>`);
      }
    } else {
      if (div !== null) {
        tags.push(`<span class="ops-flt-tag ${div > 0 ? "f-div" : "f-zero"}">返航/备降 ${div}</span>`);
      } else {
        tags.push(`<span class="ops-flt-tag f-na" title="${noteAttr}">返航 —</span>`);
      }
      tags.push(`<span class="ops-flt-tag ${can > 0 ? "f-can" : "f-zero"}">取消 ${can}</span>`);
      tags.push(`<span class="ops-flt-tag ${dly > 0 ? "f-dly" : "f-zero"}"${dlyTip}>延误 ${dly}</span>`);
    }
    if (apFlt.stale) {
      tags.push(`<span class="ops-flt-tag f-na" title="本次抓取失败，显示6小时内缓存">缓存</span>`);
    }

    let routeHtml = "";
    if (Array.isArray(apFlt.route_alerts) && apFlt.route_alerts.length) {
      let hasSevere = false;
      const parts = apFlt.route_alerts.map((r) => {
        const sub = [];
        if (r.diverted > 0) { sub.push(`返航${r.diverted}`); hasSevere = true; }
        if (r.cancelled > 0) { sub.push(`取消${r.cancelled}`); hasSevere = true; }
        if (r.delayed > 0) sub.push(`延误${r.delayed}`);
        return `${r.label} ${sub.join("/")}`;
      }).filter(Boolean);
      if (parts.length) {
        routeHtml = `<div class="ops-flt-route${hasSevere ? " is-severe" : ""}">行程航线：${parts.join(" · ")}</div>`;
      }
    }

    return `<div class="ops-flt-strip">${tags.join("")}</div>${routeHtml}`;
  }

  function buildFlightTooltip(apFlt) {
    if (!apFlt || !apFlt.ok) return "";
    const parts = [];
    if (apFlt.total != null) parts.push(`今日航班 ${apFlt.total} 班`);
    parts.push(`延误 ${apFlt.delayed || 0}`);
    if (apFlt.delayed_today != null) parts.push(`今日累计延误 ${apFlt.delayed_today}`);
    parts.push(`取消 ${apFlt.cancelled || 0}`);
    parts.push(apFlt.diverted == null ? "返航/备降 未单列" : `返航/备降 ${apFlt.diverted}`);
    if (apFlt.source_updated) parts.push(`数据源时间 ${apFlt.source_updated}`);
    if (apFlt.note) parts.push(apFlt.note);
    return parts.join(" · ");
  }

  async function fetchAirportFlights() {
    const res = await fetch(`${FLIGHT_STATUS_URL}?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  function renderLivePlaceholder(msg) {
    const grid = document.getElementById("ops-live-grid");
    if (!grid) return;
    const items = [
      { title: "🚡 函馆山缆车", url: "https://334.co.jp/ropeway/" },
      { title: "🛫 深圳宝安机场 (ZGSZ)", url: AIRPORT_META.ZGSZ.url },
      { title: "🛫 羽田机场 (RJTT)", url: AIRPORT_META.RJTT.url },
      { title: "❄️ 函馆机场 (RJCH)", url: AIRPORT_META.RJCH.url },
      { title: "❄️ 旭川机场 (RJEC)", url: AIRPORT_META.RJEC.url }
    ];
    grid.innerHTML = items.map((it) => `
      <a class="ops-live-item" href="${it.url}" target="_blank" rel="noopener noreferrer">
        <div class="ops-live-top">
          <span>${it.title}</span>
          <span class="ops-status-pill s-idle">${msg || "读取中"}</span>
        </div>
        <div class="ops-live-sub">点击可直达官方运行页 ↗</div>
      </a>
    `).join("");
  }

  function renderLiveOps(data, fltData) {
    const grid = document.getElementById("ops-live-grid");
    if (!grid) return;

    function translateRopewayText(raw) {
      if (!raw) return "";
      let s = String(raw).replace(/\s+/g, " ").trim();
      const rules = [
        [/(\d+)\s*分間隔/g, "每 $1 分钟一班"],
        [/急遽運転を見合わせる可能性があり(?:ます)?[。.]?/g, "有可能临时暂停运营"],
        [/急遽運転を見合わせる場合があり(?:ます)?[。.]?/g, "有可能临时暂停运营"],
        [/強風のため運転を見合わせる(?:可能性|場合)があり(?:ます)?[。.]?/g, "受强风影响，可能暂停运营"],
        [/悪天候のため運転を見合わせる(?:可能性|場合)があり(?:ます)?[。.]?/g, "受恶劣天气影响，可能暂停运营"],
        [/天候(?:により|のため)運転を見合わせる(?:可能性|場合)があり(?:ます)?[。.]?/g, "受天气影响，可能暂停运营"],
        [/天候(?:により|のため)運休となる(?:可能性|場合)があり(?:ます)?[。.]?/g, "受天气影响，可能停运"],
        [/運転を見合わせる(?:可能性|場合|恐れ|おそれ)があり(?:ます)?[。.]?/g, "可能暂停运营"],
        [/運休となる(?:可能性|場合|恐れ|おそれ)があり(?:ます)?[。.]?/g, "可能停运"],
        [/強風のため運転を見合わせております[。.]?/g, "因强风暂停运营"],
        [/強風のため運転見合わせ/g, "因强风暂停运营"],
        [/悪天候のため運転を見合わせております[。.]?/g, "因恶劣天气暂停运营"],
        [/悪天候のため運転見合わせ/g, "因恶劣天气暂停运营"],
        [/強風のため運休/g, "因强风停运"],
        [/悪天候のため運休/g, "因恶劣天气停运"],
        [/法定整備点検のため運休/g, "因法定检修停运"],
        [/整備点検のため運休/g, "因设备检修停运"],
        [/点検のため運休/g, "因检修停运"],
        [/運転を見合わせております[。.]?/g, "暂停运营"],
        [/運転見合わせ/g, "暂停运营"],
        [/終日運休/g, "全天停运"],
        [/運転休止|運転中止/g, "暂停运营"],
        [/運休/g, "停运"],
        [/通常運転|平常運転/g, "正常运行"],
        [/連続運転/g, "连续发车"],
        [/本日の営業は終了しました[。.]?/g, "今日营业已结束"],
        [/営業時間外/g, "非营业时间"],
        [/営業終了/g, "今日营业已结束"],
        [/空いている/g, "空闲"],
        [/やや混雑/g, "略拥挤"],
        [/大変混雑/g, "非常拥挤"],
        [/混雑/g, "拥挤"]
      ];
      for (const [re, rep] of rules) s = s.replace(re, rep);
      return s.replace(/\s*（/g, "（").replace(/（\s+/g, "（").replace(/\s+）/g, "）").replace(/\s+/g, " ").trim();
    }

    function translateRopewayTime(raw) {
      if (!raw) return "";
      const m = String(raw).match(/(\d{1,2}:\d{2})\s*頃/);
      if (m) return `约 ${m[1]}`;
      return String(raw).replace(/頃/g, "左右").trim();
    }

    const rw = data && data.ropeway ? data.ropeway : null;
    let rwPill = { cls: "s-idle", text: "未知" };
    let rwMain = "请查看官网";
    let rwSub = "强风时可能临时停运";
    let rwTip = "点击打开函馆山缆车官网运行页";
    if (rw && rw.ok) {
      const rawSrc = rw.rawStatus || rw.status || "";
      const coreSrc = rawSrc
        .replace(/[（(][^）)]*(?:可能性|場合|恐れ|おそれ|可能|予定)[^）)]*[）)]/g, " ")
        .replace(/[^。、（）()]*?(?:可能性|場合|恐れ|おそれ|有可能|可能暂停|可能停运)[^。]*/g, " ");
      const running = /\d+\s*分間隔|每\s*\d+\s*分钟|通常運転|平常運転|連続運転|正常运行|连续发车/.test(coreSrc);
      const closed = Boolean(rw.closed) || /営業時間外|営業終了|非营业时间|营业已结束/.test(coreSrc);
      const suspended = (typeof rw.caution === "boolean" || typeof rw.closed === "boolean")
        ? Boolean(rw.suspended)
        : (Boolean(rw.suspended) && !running);
      const caution = !suspended && !closed && (
        Boolean(rw.caution) || /(?:見合わせ|運休|暂停|停运)[^。]*?(?:可能性|場合|恐れ|おそれ)|有可能临时暂停|可能暂停|可能停运/.test(rawSrc)
      );

      if (suspended) rwPill = { cls: "s-bad", text: "停运/暂停" };
      else if (closed) rwPill = { cls: "s-idle", text: "非营业时间" };
      else if (caution) rwPill = { cls: "s-warn", text: "正常·预警" };
      else rwPill = { cls: "s-ok", text: "正常运行" };

      const statusText = translateRopewayText(rw.status);
      const crowdText = translateRopewayText(rw.crowd);
      rwMain = statusText + (crowdText ? ` · ${crowdText}` : "");
      const sunParts = [];
      if (rw.sunset) sunParts.push(`日落 ${translateRopewayTime(rw.sunset)}`);
      if (rw.nightview) sunParts.push(`夜景 ${translateRopewayTime(rw.nightview)}`);
      rwSub = sunParts.length ? sunParts.join(" · ") : (rw.date || "函馆山缆车官网实况");
      if (rw.rawStatus) rwTip = escapeAttr(`官网原文：${rw.rawStatus}\n点击打开函馆山缆车官网运行页`);
    }

    const ropewayCard = `
      <a class="ops-live-item" href="https://334.co.jp/ropeway/" target="_blank" rel="noopener noreferrer" title="${rwTip}">
        <div class="ops-live-top">
          <span>🚡 函馆山缆车</span>
          <span class="ops-status-pill ${rwPill.cls}">${rwPill.text}</span>
        </div>
        <div class="ops-live-main">${rwMain}</div>
        <div class="ops-live-sub">${rwSub}</div>
      </a>
    `;

    const fltAirports = (fltData && fltData.airports) ? fltData.airports : {};
    const airports = Array.isArray(data && data.airports) ? data.airports.slice() : [];
    const present = new Set(airports.map((a) => a && a.icao).filter(Boolean));
    Object.keys(AIRPORT_META).forEach((icao) => {
      if (!present.has(icao) && fltAirports[icao]) {
        airports.push({ icao, missingWeather: true });
      }
    });
    airports.sort((a, b) => ((AIRPORT_META[a.icao]?.order ?? 9) - (AIRPORT_META[b.icao]?.order ?? 9)));

    const airportCards = airports.map((ap) => {
      const meta = AIRPORT_META[ap.icao] || { label: ap.name || ap.icao, url: "#" };
      const apFlt = fltAirports[ap.icao];
      const icon = (ap.icao === "RJTT" || ap.icao === "ZGSZ") ? "🛫" : "❄️";
      const fltTip = buildFlightTooltip(apFlt);
      const rawTip = ap.raw || "";
      const tip = escapeAttr([rawTip, fltTip].filter(Boolean).join("\n"));
      const fltStrip = renderFlightStrip(apFlt);

      if (ap.missingWeather) {
        return `
          <a class="ops-live-item" href="${meta.url}" target="_blank" rel="noopener noreferrer" title="${tip}">
            <div class="ops-live-top">
              <span>${icon} ${meta.label}</span>
              <span class="ops-status-pill s-idle">气象待定</span>
            </div>
            <div class="ops-live-sub">实况气象暂不可达 · 点击查看官网 ↗</div>
            ${fltStrip}
          </a>
        `;
      }

      const badge = fltBadge(ap.fltCat);
      const badgeText = ap.isOpenMeteo
        ? (ap.fltCat === "VFR" ? "良好" : ap.fltCat === "MVFR" ? "边缘" : ap.fltCat === "IFR" ? "仪表" : ap.fltCat === "LIFR" ? "低能见度" : "实况")
        : badge.text;
      const temp = ap.tempC != null ? `${ap.tempC}°C` : "—";
      const wx = ap.isOpenMeteo ? (ap.wxText || "—") : decodeWx(ap.wx);
      const vis = fmtVisib(ap.visibMi);
      const wind = fmtWindMs(ap.windKt, ap.gustKt);
      const tStr = ap.isOpenMeteo ? (ap.localTimeStr || "") : fmtJstTime(ap.reportTime);
      return `
        <a class="ops-live-item" href="${meta.url}" target="_blank" rel="noopener noreferrer" title="${tip}">
          <div class="ops-live-top">
            <span>${icon} ${meta.label}</span>
            <span class="ops-status-pill ${badge.cls}">${badgeText}</span>
          </div>
          <div class="ops-live-main">${temp} · ${wx}</div>
          <div class="ops-live-sub">能见度 ${vis} · 风 ${wind}${tStr ? ` · ${tStr}` : ""}</div>
          ${fltStrip}
        </a>
      `;
    }).join("");

    grid.innerHTML = ropewayCard + airportCards;

    const syncEl = document.getElementById("ops-sync-meta");
    if (syncEl) {
      const wxTs = fmtJstTime(data && data.updatedAt);
      const fltTs = fltData && fltData.fetched_at ? String(fltData.fetched_at).replace(/^\d{4}-\d{2}-\d{2}\s+/, "") : "";
      const parts = [];
      if (wxTs) parts.push(`实况 ${wxTs}`);
      if (fltTs) parts.push(`航班统计 ${fltTs}（每20分更新）`);
      syncEl.textContent = parts.length ? parts.join(" · ") : "已同步最新实况";
    }
  }

  async function fetchLiveOps() {
    const syncEl = document.getElementById("ops-sync-meta");
    if (syncEl) syncEl.textContent = "正在同步机场与缆车实况…";

    const [workerRes, fltRes] = await Promise.allSettled([
      fetch(WORKER_URL, { cache: "no-store" }).then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      }),
      fetchAirportFlights()
    ]);

    const fltData = fltRes.status === "fulfilled" ? fltRes.value : null;

    if (workerRes.status === "fulfilled" && workerRes.value) {
      const data = workerRes.value;
      const airports = Array.isArray(data.airports) ? data.airports.slice() : [];
      if (!airports.some((ap) => ap && ap.icao === "ZGSZ")) {
        const zgsz = await fetchZgszFallback();
        if (zgsz) airports.push(zgsz);
      }
      renderLiveOps({ ...data, airports }, fltData);
      return;
    }

    const zgsz = await fetchZgszFallback();
    if (zgsz || (fltData && fltData.airports)) {
      const airports = zgsz ? [zgsz] : [];
      renderLiveOps({ ropeway: null, airports, updatedAt: "" }, fltData);
      if (syncEl) {
        const fltTs = fltData && fltData.fetched_at ? String(fltData.fetched_at).replace(/^\d{4}-\d{2}-\d{2}\s+/, "") : "";
        syncEl.textContent = fltTs
          ? `日本气象接口暂不可达 · 航班统计 ${fltTs}`
          : "日本实况接口暂不可达，已显示深圳宝安实时气象";
      }
    } else {
      renderLivePlaceholder("直连受限");
      if (syncEl) syncEl.textContent = "实时接口暂不可达，可直接点击下方官网按钮查看";
    }
  }

  // Approximate NOAA sunset time (minutes from 00:00 JST) for given lat/lon on today's JST date
  function calcSunsetJst(lat, lon) {
    const now = new Date();
    const jstMs = now.getTime() + 9 * 3600 * 1000;
    const jstDate = new Date(jstMs);
    const startOfYear = Date.UTC(jstDate.getUTCFullYear(), 0, 1);
    const dayOfYear = Math.floor((Date.UTC(jstDate.getUTCFullYear(), jstDate.getUTCMonth(), jstDate.getUTCDate()) - startOfYear) / 86400000) + 1;

    const rad = Math.PI / 180;
    const gamma = (2 * Math.PI / 365) * (dayOfYear - 1);
    const eqtime = 229.18 * (0.000075 + 0.001868 * Math.cos(gamma) - 0.032077 * Math.sin(gamma) - 0.014615 * Math.cos(2 * gamma) - 0.040849 * Math.sin(2 * gamma));
    const decl = 0.006918 - 0.399912 * Math.cos(gamma) + 0.070257 * Math.sin(gamma) - 0.006758 * Math.cos(2 * gamma) + 0.000907 * Math.sin(2 * gamma) - 0.002697 * Math.cos(3 * gamma) + 0.00148 * Math.sin(3 * gamma);
    const zenith = 90.833 * rad;
    const cosH = (Math.cos(zenith) / (Math.cos(lat * rad) * Math.cos(decl))) - Math.tan(lat * rad) * Math.tan(decl);
    const clamped = Math.max(-1, Math.min(1, cosH));
    const haDeg = Math.acos(clamped) / rad;
    const sunsetUtcMin = 720 - 4 * (lon - haDeg) - eqtime;
    const sunsetJstMin = ((sunsetUtcMin + 540) % 1440 + 1440) % 1440;
    return Math.round(sunsetJstMin);
  }

  function fmtMin(m) {
    const hh = String(Math.floor(m / 60) % 24).padStart(2, "0");
    const mm = String(m % 60).padStart(2, "0");
    return `${hh}:${mm}`;
  }

  function calcWindChill(tempC, windMs) {
    if (tempC == null || windMs == null) return null;
    const vKmh = windMs * 3.6;
    if (tempC <= 10 && vKmh >= 4.8) {
      return 13.12 + 0.6215 * tempC - 11.37 * Math.pow(vKmh, 0.16) + 0.3965 * tempC * Math.pow(vKmh, 0.16);
    }
    return tempC;
  }

  function chillAdvice(wc) {
    if (wc == null) return { cls: "c-mild", text: "拉取实时风寒中…" };
    if (wc <= -15) return { cls: "c-severe", text: "极寒风寒 · 面罩+暖贴+防风羽绒" };
    if (wc <= -8) return { cls: "c-cold", text: "严寒 · 厚羽绒+防风帽+手套" };
    if (wc <= 0) return { cls: "c-mild", text: "冰点下 · 羽绒服+防滑靴" };
    return { cls: "c-mild", text: "体感较温和 · 防风外套" };
  }

  function renderTransitCard() {
    const host = document.getElementById("ops-transit-card");
    if (!host) return;
    host.innerHTML = `
      <div class="card-head">
        <div class="card-head-left">
          <h2 class="card-title">🚡 函馆山缆车 & 四机场实时状态</h2>
          <span class="card-sub">实时接入函馆山缆车 + 深圳宝安/羽田/函馆/旭川气象实况与航班延误/取消/返航统计（鼠标悬停看原始报文与明细）</span>
        </div>
        <div class="ops-head-tools">
          <span class="ops-sync-meta" id="ops-sync-meta">读取中…</span>
          <button class="ops-refresh-btn" id="ops-live-refresh" type="button">↻ 刷新实况</button>
        </div>
      </div>
      <div class="ops-live-grid" id="ops-live-grid"></div>
      <div class="ops-link-row">
        <a class="ops-chip-link" href="https://www.ana.co.jp/fs/dom/jp/" target="_blank" rel="noopener noreferrer">✈️ ANA 国内线动态 ↗</a>
        <a class="ops-chip-link" href="https://www.ana.co.jp/fs/int/jp/" target="_blank" rel="noopener noreferrer">🌏 ANA 国际线动态 ↗</a>
        <a class="ops-chip-link" href="https://www.szairport.com/" target="_blank" rel="noopener noreferrer">🛫 深圳宝安机场 ↗</a>
        <a class="ops-chip-link" href="https://tokyo-haneda.com/en/flight/dms_search.html" target="_blank" rel="noopener noreferrer">🛫 羽田机场 ↗</a>
        <a class="ops-chip-link" href="https://www.airport.ne.jp/" target="_blank" rel="noopener noreferrer">❄️ 函馆机场 ↗</a>
        <a class="ops-chip-link" href="https://www.aapb.co.jp/en/" target="_blank" rel="noopener noreferrer">❄️ 旭川机场 ↗</a>
        <a class="ops-chip-link is-warn" href="https://334.co.jp/ropeway/" target="_blank" rel="noopener noreferrer">🚡 函馆山缆车官网 ↗</a>
        <a class="ops-chip-link is-warn" href="http://www.soyabus.co.jp/traffic" target="_blank" rel="noopener noreferrer">🚌 宗谷巴士运行（D9 宗谷岬）↗</a>
      </div>
    `;
    renderLivePlaceholder("读取中");
    const btn = document.getElementById("ops-live-refresh");
    if (btn) btn.addEventListener("click", fetchLiveOps);
  }

  function renderSunGrid(liveMap) {
    const grid = document.getElementById("ops-sun-grid");
    if (!grid) return;
    grid.innerHTML = CITIES.map((c) => {
      const sunsetM = calcSunsetJst(c.lat, c.lon);
      const blueEndM = sunsetM + 32;
      const live = liveMap && liveMap[c.id];
      const tempText = live && live.temp != null ? `${live.temp.toFixed(1)}°C` : "—";
      const windText = live && live.wind != null ? `${live.wind.toFixed(1)} m/s` : "—";
      const wc = live ? calcWindChill(live.temp, live.wind) : null;
      const wcText = wc != null ? `${wc.toFixed(1)}°C` : "—";
      const adv = chillAdvice(wc);
      return `
        <div class="ops-sun-item">
          <div class="ops-sun-city">
            <span>${c.name}</span>
            <span style="font-size:0.75rem;color:var(--muted);">🌅 ${fmtMin(sunsetM)}</span>
          </div>
          <div class="ops-sun-line">蓝调 <strong>${fmtMin(sunsetM)}–${fmtMin(blueEndM)}</strong> JST</div>
          <div class="ops-sun-line">实况 <strong>${tempText}</strong> · 风 <strong>${windText}</strong></div>
          <div class="ops-sun-line">风寒体感 <strong>${wcText}</strong></div>
          <span class="ops-chill-pill ${adv.cls}">${adv.text}</span>
        </div>
      `;
    }).join("");
  }

  async function fetchLiveWindChill() {
    const lats = CITIES.map((c) => c.lat).join(",");
    const lons = CITIES.map((c) => c.lon).join(",");
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&current=temperature_2m,wind_speed_10m&wind_speed_unit=ms&timezone=Asia%2FTokyo`;
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const arr = Array.isArray(data) ? data : [data];
      const map = {};
      CITIES.forEach((c, idx) => {
        const cur = arr[idx] && arr[idx].current;
        if (cur) {
          map[c.id] = {
            temp: typeof cur.temperature_2m === "number" ? cur.temperature_2m : null,
            wind: typeof cur.wind_speed_10m === "number" ? cur.wind_speed_10m : null
          };
        }
      });
      renderSunGrid(map);
      const meta = document.getElementById("ops-sun-meta");
      if (meta) meta.textContent = "NOAA 日落公式 + Open-Meteo 实时风速换算体感温度（JST）";
    } catch (_) {
      renderSunGrid(null);
      const meta = document.getElementById("ops-sun-meta");
      if (meta) meta.textContent = "已计算今日七城日落与蓝调时刻（实时风速暂不可用）";
    }
  }

  function initOps() {
    injectStyles();
    renderTransitCard();
    renderSunGrid(null);
    fetchLiveOps();
    fetchLiveWindChill();

    setInterval(() => {
      if (!document.hidden) fetchLiveOps();
    }, 120000);

    const topRefresh = document.getElementById("refresh-btn");
    if (topRefresh) {
      topRefresh.addEventListener("click", () => {
        fetchLiveOps();
        fetchLiveWindChill();
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initOps);
  } else {
    initOps();
  }
})();
