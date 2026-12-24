/* ==================== Flights, Ropeway/Bus Links & Sunset/Wind-Chill Module ==================== */
(function () {
  const CITIES = [
    { id: "sapporo", name: "札幌", lat: 43.0618, lon: 141.3545 },
    { id: "hakodate", name: "函馆", lat: 41.7687, lon: 140.7288 },
    { id: "noboribetsu", name: "登别", lat: 42.4936, lon: 141.1422 },
    { id: "wakkanai", name: "稚内", lat: 45.4157, lon: 141.6731 },
    { id: "asahikawa", name: "旭川", lat: 43.7706, lon: 142.3650 }
  ];

  const FLIGHTS = [
    { date: "1/10", code: "NH966", route: "深圳 → 羽田 T2", time: "17:25–22:20", tag: "国际" },
    { date: "1/11", code: "NH559", route: "羽田 T2 → 函馆", time: "18:25–19:45", tag: "国内" },
    { date: "1/20", code: "NH4782 / HD082", route: "旭川 → 羽田 T2", time: "09:25–11:10", tag: "国内" },
    { date: "1/21", code: "NH965", route: "羽田 T2 → 深圳", time: "11:00–15:30", tag: "国际" }
  ];

  function injectStyles() {
    if (document.getElementById("ops-module-style")) return;
    const style = document.createElement("style");
    style.id = "ops-module-style";
    style.textContent = `
      .ops-flight-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 8px;
        margin-bottom: 10px;
      }
      .ops-flight-item {
        padding: 8px 10px;
        border-radius: 9px;
        background: var(--card-sub);
        border: 1px solid var(--border);
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .ops-flight-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 4px;
        font-size: 0.78rem;
        font-weight: 700;
        color: var(--fg);
      }
      .ops-tag {
        font-size: 0.66rem;
        padding: 1px 6px;
        border-radius: 999px;
        background: color-mix(in srgb, var(--accent) 14%, transparent);
        color: var(--accent);
        font-weight: 700;
      }
      .ops-flight-route {
        font-size: 0.75rem;
        color: var(--fg);
      }
      .ops-flight-time {
        font-size: 0.71rem;
        color: var(--muted);
        font-variant-numeric: tabular-nums;
      }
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
        grid-template-columns: repeat(5, minmax(0, 1fr));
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
      @media (max-width: 860px) {
        .ops-flight-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .ops-sun-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
      @media (max-width: 520px) {
        .ops-flight-grid { grid-template-columns: 1fr; }
      }
    `;
    document.head.appendChild(style);
  }

  // Approximate NOAA sunset time (minutes from 00:00 JST) for given lat/lon on today's JST date
  function calcSunsetJst(lat, lon) {
    const now = new Date();
    const jstMs = now.getTime() + 9 * 3600 * 1000;
    const jstDate = new Date(jstMs);
    const startOfYear = Date.UTC(jstDate.getUTCFullYear(), 0, 1);
    const dayOfYear = Math.floor((Date.UTC(jstDate.getUTCFullYear(), jstDate.getUTCMonth(), jstDate.getUTCDate()) - startOfYear) / 86400000) + 1;

    const rad = Math.PI / 180;
    const gamma = (2 * Math.PI / 365) * (dayOfYear - 1 + (12 - 12) / 24);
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
          <h2 class="card-title">✈️ 航班、机场与关键缆车 / 巴士状态直达</h2>
          <span class="card-sub">4 程 ANA 航班与冬季易受强风/暴雪影响的机场、函馆山缆车及宗谷巴士入口</span>
        </div>
      </div>
      <div class="ops-flight-grid">
        ${FLIGHTS.map((f) => `
          <div class="ops-flight-item">
            <div class="ops-flight-top">
              <span>${f.date} · ${f.code}</span>
              <span class="ops-tag">${f.tag}</span>
            </div>
            <div class="ops-flight-route">${f.route}</div>
            <div class="ops-flight-time">${f.time}（当地时间）</div>
          </div>
        `).join("")}
      </div>
      <div class="ops-link-row">
        <a class="ops-chip-link" href="https://www.ana.co.jp/fs/dom/jp/" target="_blank" rel="noopener noreferrer">✈️ ANA 国内线动态 ↗</a>
        <a class="ops-chip-link" href="https://www.ana.co.jp/fs/int/jp/" target="_blank" rel="noopener noreferrer">🌏 ANA 国际线动态 ↗</a>
        <a class="ops-chip-link" href="https://tokyo-haneda.com/en/flight/dms_search.html" target="_blank" rel="noopener noreferrer">🛫 羽田机场 ↗</a>
        <a class="ops-chip-link" href="https://www.airport.ne.jp/" target="_blank" rel="noopener noreferrer">❄️ 函馆机场 ↗</a>
        <a class="ops-chip-link" href="https://www.aapb.co.jp/en/" target="_blank" rel="noopener noreferrer">❄️ 旭川机场 ↗</a>
        <a class="ops-chip-link is-warn" href="https://334.co.jp/ropeway/" target="_blank" rel="noopener noreferrer">🚡 函馆山缆车运行（强风易停）↗</a>
        <a class="ops-chip-link is-warn" href="http://www.soyabus.co.jp/traffic" target="_blank" rel="noopener noreferrer">🚌 宗谷巴士运行（D9 宗谷岬）↗</a>
      </div>
    `;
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
      if (meta) meta.textContent = "已计算今日五城日落与蓝调时刻（实时风速暂不可用）";
    }
  }

  function initOps() {
    injectStyles();
    renderTransitCard();
    renderSunGrid(null);
    fetchLiveWindChill();

    const topRefresh = document.getElementById("refresh-btn");
    if (topRefresh) topRefresh.addEventListener("click", fetchLiveWindChill);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initOps);
  } else {
    initOps();
  }
})();
