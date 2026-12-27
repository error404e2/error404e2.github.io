const SVG_NS = "http://www.w3.org/2000/svg";
const CITIES = [
  { id: "tokyo", name: "东京", en: "Tokyo", lat: 35.6917, lon: 139.7500, amedas_id: "44132", alt_m: 25, alt_note: "", jma_office: "130000", jma_d0_area: "130010", jma_temp_area: "44132", jma_class20: "1310100", jma_region: "东京都", tenki_url: "https://tenki.jp/forecast/3/16/4410/13101/10days.html" },
  { id: "enoshima", name: "江之岛", en: "Enoshima", lat: 35.3200, lon: 139.4500, amedas_id: "46141", alt_m: 5, alt_note: "辻堂海岸站", jma_office: "140000", jma_d0_area: "140010", jma_temp_area: "46106", jma_class20: "1420500", jma_region: "神奈川县", tenki_url: "https://tenki.jp/forecast/3/17/4610/14205/10days.html" },
  { id: "sapporo", name: "札幌", en: "Sapporo", lat: 43.0600, lon: 141.3283, amedas_id: "14163", alt_m: 17, alt_note: "", jma_office: "016000", jma_d0_area: "016010", jma_temp_area: "14163", jma_class20: "0110000", jma_region: "石狩地方", tenki_url: "https://tenki.jp/forecast/1/2/1400/1100/10days.html" },
  { id: "hakodate", name: "函馆", en: "Hakodate", lat: 41.8167, lon: 140.7533, amedas_id: "23232", alt_m: 35, alt_note: "", jma_office: "017000", jma_d0_area: "017010", jma_temp_area: "23232", jma_class20: "0120200", jma_region: "渡岛地方", tenki_url: "https://tenki.jp/forecast/1/4/2300/1202/10days.html" },
  { id: "wakkanai", name: "稚内", en: "Wakkanai", lat: 45.4150, lon: 141.6783, amedas_id: "11016", alt_m: 3, alt_note: "", jma_office: "011000", jma_d0_area: "011000", jma_temp_area: "11016", jma_class20: "0121400", jma_region: "宗谷地方", tenki_url: "https://tenki.jp/forecast/1/1/1100/1214/10days.html" },
  { id: "asahikawa", name: "旭川", en: "Asahikawa", lat: 43.7567, lon: 142.3717, amedas_id: "12442", alt_m: 120, alt_note: "", jma_office: "012000", jma_d0_area: "012010", jma_temp_area: "12442", jma_class20: "0120400", jma_region: "上川地方", tenki_url: "https://tenki.jp/forecast/1/1/1200/1204/10days.html" },
  { id: "noboribetsu", name: "登别", en: "Noboribetsu", lat: 42.4583, lon: 141.1183, amedas_id: "21312", alt_m: 197, alt_note: "197m 温泉侧", jma_office: "015000", jma_d0_area: "015010", jma_temp_area: "21323", jma_class20: "0123000", jma_region: "胆振地方", tenki_url: "https://tenki.jp/forecast/1/4/2100/1230/10days.html" }
];
const LIVE_CACHE_KEY = "hokkaido_weather_live_cache_v2";
let BASE_LATEST = null;
const ORDER = CITIES.map(c => c.id);
const KANTO_IDS = new Set(["tokyo", "enoshima"]);
const HOKKAIDO_ORDER = ORDER.filter(id => !KANTO_IDS.has(id));
const KANTO_ORDER = ORDER.filter(id => KANTO_IDS.has(id));
function isKantoCity(id) { return KANTO_IDS.has(id); }
const CITY_MAP = Object.fromEntries(CITIES.map(c => [c.id, c]));
const FALLBACK_COLORS = {
  tokyo: "#f43f5e",
  enoshima: "#14b8a6",
  sapporo: "var(--c1)",
  hakodate: "var(--c2)",
  wakkanai: "var(--c3)",
  asahikawa: "var(--c4)",
  noboribetsu: "var(--c5)"
};
function isDarkTheme() {
  const attr = document.documentElement.getAttribute("data-theme");
  if (attr === "dark") return true;
  if (attr === "light") return false;
  return !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
}
function getCssColor(varOrHex) {
  if (!varOrHex || !varOrHex.startsWith("var(--")) return varOrHex;
  const name = varOrHex.slice(4, -1);
  const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  if (val) return val;
  const map = isDarkTheme()
    ? { "--c1": "#38bdf8", "--c2": "#34d399", "--c3": "#a78bfa", "--c4": "#fbbf24", "--c5": "#f87171", "--fg": "#f1f5f9", "--muted": "#94a3b8", "--border": "#1f2937", "--border-strong": "#334155", "--card": "#111827", "--ok": "#34d399" }
    : { "--c1": "#0284c7", "--c2": "#10b981", "--c3": "#8b5cf6", "--c4": "#f59e0b", "--c5": "#ef4444", "--fg": "#0f172a", "--muted": "#64748b", "--border": "#e2e8f0", "--border-strong": "#cbd5e1", "--card": "#ffffff", "--ok": "#10b981" };
  return map[name] || "#60a5fa";
}

function svgEl(tag, attrs, text) {
  const node = document.createElementNS(SVG_NS, tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null) node.setAttribute(k, String(v));
    }
  }
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

let BASELINES = null;
let CAL_IDX = {};
let P = null;

function isMobile() { return window.innerWidth < 640; }
function getMargins(W) {
  return W < 480
    ? { top: 24, right: 10, bottom: 26, left: 34 }
    : { top: 22, right: 16, bottom: 28, left: 46 };
}
function avg(a) { return a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0; }
function r1(v) { return Math.round(v * 10) / 10; }
function fmtPct(cur, ref) {
  if (ref == null || ref === 0) return cur > 0 ? "+∞" : "0%";
  const p = ((cur - ref) / ref) * 100;
  return (p >= 0 ? "+" : "") + p.toFixed(0) + "%";
}
function niceMax(v) {
  if (v <= 10) return 10;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1.5 ? 1.5 : n <= 2 ? 2 : n <= 3 ? 3 : n <= 5 ? 5 : n <= 7.5 ? 7.5 : 10) * p;
}
function pathLine(vals, s, e, xFn, yFn) {
  let d = "";
  for (let i = s; i <= e; i++) {
    const v = vals[i];
    if (v == null || Number.isNaN(v)) continue;
    d += (d ? "L" : "M") + xFn(i).toFixed(1) + "," + yFn(v).toFixed(1);
  }
  return d;
}
function pathBand(lo, hi, s, e, xFn, yFn) {
  let up = "", down = "";
  for (let i = s; i <= e; i++) {
    if (lo[i] == null || hi[i] == null) continue;
    const x = xFn(i).toFixed(1);
    up += (up ? "L" : "M") + x + "," + yFn(hi[i]).toFixed(1);
    down = x + "," + yFn(lo[i]).toFixed(1) + (down ? "L" + down : "");
  }
  return up && down ? up + "L" + down + "Z" : "";
}
function jstShortStr(fullStr) {
  const m = String(fullStr || "").match(/\d{4}-(\d{2})-(\d{2}) (\d{2}:\d{2})/);
  return m ? `${m[1]}/${m[2]} ${m[3]}` : String(fullStr || "");
}
function cumSum(arr) {
  const out = [];
  let sum = 0;
  for (const v of arr) { sum += v; out.push(r1(sum)); }
  return out;
}
function cityBadgeHtml(id) {
  const note = CITY_MAP[id].alt_note;
  return note ? `<span class="alt-badge">${note}</span>` : "";
}
function alignBaselinesForDates(cid, dates) {
  const res = {};
  const cityBase = BASELINES && BASELINES.baselines ? BASELINES.baselines[cid] : null;
  for (const grp of ["past5", "past10", "elnino"]) {
    const src = cityBase ? cityBase[grp] : null;
    const sd = [], sf = [], pr = [];
    for (const d of dates) {
      const idx = CAL_IDX[d.slice(5)];
      sd.push(src && idx !== undefined ? src.sd[idx] : 0);
      sf.push(src && idx !== undefined ? src.sf[idx] : 0);
      pr.push(0);
    }
    res[grp] = { snow_depth: sd, daily_snowfall: sf, cum_snowfall: cumSum(sf), daily_precip: pr, cum_precip: pr };
  }
  return res;
}

async function fetchJson(url, ms = 12000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal, cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function buildModelFromLatest(latest) {
  const dates = latest.dates;
  const labels = dates.map(d => d.slice(5).replace("-", "/"));
  const todayIdx = latest.today_idx;
  const ecmwfEndIdx = latest.ecmwf_end_idx ?? Math.min(dates.length - 1, todayIdx + 14);
  const jmaShortTempDays = Number(latest.jma_short_temp_days || 0);
  const cities = {};
  for (const cid of ORDER) {
    const fc = latest.cities[cid];
    if (!fc) continue;
    const bases = alignBaselinesForDates(cid, dates);
    const prcp = Array.isArray(fc.prcp) && fc.prcp.length === dates.length ? fc.prcp : dates.map(() => 0);
    cities[cid] = {
      name: CITY_MAP[cid].name,
      alt_note: fc.alt_note || CITY_MAP[cid].alt_note,
      delta_offset_cm: fc.delta_offset_cm,
      obs_days_jma: fc.obs_days_jma,
      snow: {
        current: {
          snow_depth: fc.sd,
          daily_snowfall: fc.sf,
          cum_snowfall: cumSum(fc.sf),
          daily_precip: prcp,
          cum_precip: cumSum(prcp),
          depth_p25: fc.sd_p25,
          depth_p75: fc.sd_p75,
          cum_p25: fc.cum_p25,
          cum_p75: fc.cum_p75
        },
        ...bases
      },
      temp: {
        tmax: fc.tmax,
        tmin: fc.tmin,
        tmean: fc.tmean,
        tmean_p25: fc.tmean_p25,
        tmean_p75: fc.tmean_p75
      }
    };
  }
  return {
    source: latest.schema >= 2 ? "pipeline_v2" : "legacy_fallback",
    updatedLabel: latest.generated_at || "静态快照",
    dates,
    labels,
    today_idx: todayIdx,
    ecmwf_end_idx: ecmwfEndIdx,
    jma_short_temp_days: jmaShortTempDays,
    has_gefs_extended: latest.has_gefs_extended !== false && dates.length - 1 > ecmwfEndIdx,
    jma_p1m: latest.jma_p1m || null,
    oni_latest: latest.oni_latest || (BASELINES && BASELINES.oni && BASELINES.oni.latest) || null,
    cities
  };
}

// Trip-date default city selection (supports ?date=YYYY-MM-DD preview)
function getTripCityForDate() {
  let d = "";
  try {
    const p = new URLSearchParams(window.location.search).get("date");
    if (p && /^\d{4}-\d{2}-\d{2}$/.test(p)) d = p;
  } catch (_) {}
  if (!d) {
    try {
      d = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Tokyo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
      }).format(new Date());
    } catch (_) {
      const j = new Date(Date.now() + 9 * 3600 * 1000);
      d = j.toISOString().slice(0, 10);
    }
  }
  if (d >= "2027-01-11" && d <= "2027-01-12") return "hakodate";
  if (d === "2027-01-13") return "noboribetsu";
  if (d >= "2027-01-14" && d <= "2027-01-16") return "sapporo";
  if (d >= "2027-01-17" && d <= "2027-01-18") return "wakkanai";
  if (d >= "2027-01-19" && d <= "2027-01-20") return "asahikawa";
  return null;
}

const TRIP_DEFAULT_CITY = getTripCityForDate();

// State & configs
const tState = { city: TRIP_DEFAULT_CITY || "all", metric: "tmean", bandMode: "diurnal", showExt: false, visCities: new Set(ORDER), visSeries: new Set(["tmax", "tmean", "tmin"]), hover: null };
const sState = { city: TRIP_DEFAULT_CITY || "sapporo", metric: "snow_depth", showExt: false, visSeries: new Set(["current", "past5", "past10", "elnino"]), visCities: new Set(ORDER), hover: null };
const T_METRICS = [{ key: "tmean", label: "日均温" }, { key: "tmax", label: "最高温" }, { key: "tmin", label: "最低温" }];
const T_BANDS = [{ key: "diurnal", label: "昼夜温差带" }, { key: "ens", label: "ECMWF 51成员区间" }];
const T_SERIES = [{ key: "tmax", label: "最高温", color: "var(--c5)", width: 1.9 }, { key: "tmean", label: "日均温", color: "var(--c1)", width: 2.3 }, { key: "tmin", label: "最低温", color: "var(--c3)", width: 1.9 }];
const S_METRICS = [
  { key: "snow_depth", label: "积雪深度", short: "积雪深度", unit: "cm" },
  { key: "cum_snowfall", label: "累计降雪量", short: "累计降雪", unit: "cm" },
  { key: "daily_snowfall", label: "日降雪量", short: "日降雪", unit: "cm" },
  { key: "daily_precip", label: "日降水量", short: "日降水", unit: "mm" },
  { key: "cum_precip", label: "累计降水量", short: "累计降水", unit: "mm" }
];
function isPrecipMetric(m) { return m === "daily_precip" || m === "cum_precip"; }
function metricUnit(m) { return isPrecipMetric(m) ? "mm" : "cm"; }
const S_SERIES = [
  { key: "current", label: "实况 + Delta锚定预报", short: "实况+预报", color: "var(--c1)", width: 2.4, dash: "" },
  { key: "past5", label: "过去5年均值", short: "5年均值", color: "var(--c2)", width: 1.8, dash: "" },
  { key: "past10", label: "过去10年均值", short: "10年均值", color: "var(--c3)", width: 1.8, dash: "5,3" },
  { key: "elnino", label: "厄尔尼诺均值", short: "厄尔尼诺", color: "var(--c4)", width: 2.0, dash: "2,2" }
];

let lastStatus = { cls: "loading", desktop: "正在初始化…", mobile: "初始化…" };
function setStatus(cls, desktop, mobile) {
  lastStatus = { cls, desktop, mobile: mobile || desktop };
  document.getElementById("status-pill").className = "status-pill " + cls;
  document.getElementById("status-text").textContent = isMobile() ? lastStatus.mobile : lastStatus.desktop;
}

function getWindowLen(showExt) {
  return (showExt && P.has_gefs_extended) ? P.dates.length : (P.ecmwf_end_idx + 1);
}

function getTempPhaseLabel(idx) {
  if (idx <= P.today_idx) return "JMA 实况";
  if (P.jma_short_temp_days > 0 && idx <= P.today_idx + P.jma_short_temp_days) return "JMA MSM 5km";
  if (idx <= P.ecmwf_end_idx) return "ECMWF 9km";
  return "GEFS 粗网格推演";
}

function renderAll() {
  if (!P) return;
  document.getElementById("t-loading").style.display = "none";
  document.getElementById("s-loading").style.display = "none";
  const todayLabel = P.labels[P.today_idx];
  const end15 = P.dates[P.ecmwf_end_idx];
  const jmaNote = P.jma_short_temp_days > 0 ? `1–${P.jma_short_temp_days}d JMA MSM + ` : "";
  document.getElementById("subtitle").textContent = isMobile()
    ? `${P.dates[0].slice(5)} 至 ${end15.slice(5)} · JMA实况(${todayLabel}) + ${jmaNote}ECMWF 15天`
    : `东京 · 江之岛 · 札幌 · 函馆 · 稚内 · 旭川 · 登别(197m)  |  ${P.dates[0]} 至 ${end15}（JMA 地面站实况 + ${jmaNote}ECMWF 9km 15天预报）`;
  document.getElementById("table-date").textContent = `基准日：${P.dates[P.today_idx]}（${isMobile() ? jstShortStr(P.updatedLabel) : P.updatedLabel}）`;

  const tExtBtn = document.getElementById("t-ext-toggle");
  const sExtBtn = document.getElementById("s-ext-toggle");
  tExtBtn.style.display = P.has_gefs_extended ? "" : "none";
  sExtBtn.style.display = P.has_gefs_extended ? "" : "none";
  tExtBtn.classList.toggle("active", tState.showExt);
  sExtBtn.classList.toggle("active", sState.showExt);

  renderOutlook();
  renderTables();
  renderTemp();
  renderSnow();
}

function renderProbBar(label, sub, probs, isSnow) {
  if (!probs || probs.length !== 3) {
    return `<div class="prob-row"><div class="prob-label"><span>${label}</span><span class="prob-label-sub">待 GitHub Actions 同步</span></div><div class="prob-bar"><div class="prob-seg prob-mid" style="width:100%">暂未拉取到官方概率数据</div></div></div>`;
  }
  const [lo, mid, hi] = probs;
  const loLbl = isSnow ? `偏少 ${lo}%` : `偏低 ${lo}%`;
  const midLbl = `平年 ${mid}%`;
  const hiLbl = isSnow ? `偏多 ${hi}%` : `偏高 ${hi}%`;
  return `<div class="prob-row">
    <div class="prob-label"><span><strong>${label}</strong></span><span class="prob-label-sub">${sub}</span></div>
    <div class="prob-bar">
      <div class="prob-seg prob-low ${isSnow ? "snow" : ""}" style="width:${lo}%">${lo >= 15 ? loLbl : ""}</div>
      <div class="prob-seg prob-mid" style="width:${mid}%">${mid >= 15 ? midLbl : ""}</div>
      <div class="prob-seg prob-high ${isSnow ? "snow" : ""}" style="width:${hi}%">${hi >= 15 ? hiLbl : ""}</div>
    </div>
  </div>`;
}

function renderOutlook() {
  const p1m = P.jma_p1m;
  const barsEl = document.getElementById("p1m-bars");
  const metaEl = document.getElementById("p1m-meta");
  if (p1m) {
    metaEl.textContent = p1m.published_at ? `发布：${p1m.published_at}` : "JMA 010100.json";
    barsEl.innerHTML =
      renderProbBar("平均气温（日本海侧）", "札幌 · 旭川 · 稚内", p1m.temperature, false) +
      renderProbBar("平均气温（太平洋侧）", "函馆 · 登别", p1m.temp_pacific, false) +
      renderProbBar("降雪量（日本海侧）", "札幌 · 旭川 · 稚内", p1m.snow_sea_japan, true) +
      renderProbBar("降水量（太平洋侧）", "函馆 · 登别 · JMA 仅发总降水量(含雨雪)", p1m.precip_pacific, true);
  } else {
    metaEl.textContent = "等待定时聚合";
    barsEl.innerHTML =
      renderProbBar("平均气温（日本海侧）", "札幌 · 旭川 · 稚内", null, false) +
      renderProbBar("平均气温（太平洋侧）", "函馆 · 登别", null, false) +
      renderProbBar("降雪量（日本海侧）", "札幌 · 旭川 · 稚内", null, true) +
      renderProbBar("降水量（太平洋侧）", "函馆 · 登别 · JMA 仅发总降水量(含雨雪)", null, true);
  }

  const oni = P.oni_latest;
  const oniSeason = document.getElementById("oni-season");
  const oniContent = document.getElementById("oni-content");
  if (oni) {
    oniSeason.textContent = `${oni.season} ${oni.year}`;
    const v = Number(oni.anom);
    const cls = v >= 0.5 ? "warm" : v <= -0.5 ? "cold" : "neutral";
    const status = v >= 1.5 ? "强厄尔尼诺背景" : v >= 0.5 ? "偏暖 / 厄尔尼诺" : v <= -0.5 ? "偏冷 / 拉尼娜" : "ENSO 中性";
    oniContent.innerHTML = `
      <div class="oni-val">${v >= 0 ? "+" : ""}${v.toFixed(2)}°C</div>
      <span class="oni-tag ${cls}">${status}</span>
      <div class="oni-desc">NOAA CPC 三个月滑动海温距平。厄尔尼诺冬季北海道整体偏暖概率略升，但强寒潮与日本海效应局地暴雪仍需结合短期 ECMWF 集合预报判断。</div>
    `;
  } else {
    oniSeason.textContent = "—";
    oniContent.innerHTML = `<div class="oni-desc">暂未获取到 NOAA ONI 指数，运行聚合脚本后自动更新。</div>`;
  }
}

function renderTemp() {
  if (!P) return;
  const TODAY = P.today_idx, E15 = P.ecmwf_end_idx, mob = isMobile();
  const tCityTabs = document.getElementById("t-city-tabs");
  const tModeTabs = document.getElementById("t-mode-tabs");
  const tLegend = document.getElementById("t-legend");
  const tSummary = document.getElementById("t-summary");

  const cityTabs = [{ id: "all", name: "七城对比" }, ...CITIES.map(c => ({ id: c.id, name: c.name }))];
  tCityTabs.innerHTML = cityTabs.map(t => `<button class="tab-btn ${tState.city === t.id ? "active" : ""}" data-id="${t.id}">${t.name}</button>`).join("");
  tCityTabs.querySelectorAll("button").forEach(b => b.onclick = () => { tState.city = b.dataset.id; tState.hover = null; if (b.dataset.id !== "all") { fc7City = b.dataset.id; render7dForecast(); } renderTemp(); });

  if (tState.city === "all") {
    tModeTabs.className = "seg";
    tModeTabs.innerHTML = T_METRICS.map(m => `<button class="tab-btn ${tState.metric === m.key ? "active" : ""}" data-m="${m.key}">${m.label}</button>`).join("");
    tModeTabs.querySelectorAll("button").forEach(b => b.onclick = () => { tState.metric = b.dataset.m; renderTemp(); });
  } else {
    tModeTabs.className = "seg cols-2";
    tModeTabs.innerHTML = T_BANDS.map(b => `<button class="tab-btn ${tState.bandMode === b.key ? "active" : ""}" data-b="${b.key}">${b.label}</button>`).join("");
    tModeTabs.querySelectorAll("button").forEach(b => b.onclick = () => { tState.bandMode = b.dataset.b; renderTemp(); });
  }

  if (tState.city === "all") {
    const shortTag = P.jma_short_temp_days > 0 ? `1–${P.jma_short_temp_days}d JMA MSM · ` : "";
    tLegend.innerHTML = ORDER.map(id => `<button class="leg-btn ${tState.visCities.has(id) ? "" : "off"}" data-c="${id}"><span class="swatch" style="background:${getCssColor(FALLBACK_COLORS[id])}"></span>${P.cities[id].name}</button>`).join("")
      + `<span class="leg-note">实线: JMA实况 · 虚线: ${shortTag}ECMWF 15天</span>`;
    tLegend.querySelectorAll("button").forEach(b => b.onclick = () => {
      const id = b.dataset.c;
      if (tState.visCities.has(id) && tState.visCities.size > 1) tState.visCities.delete(id); else tState.visCities.add(id);
      renderTemp();
    });
  } else {
    const bn = tState.bandMode === "diurnal" ? "最高–最低温差" : "ECMWF P25–P75";
    tLegend.innerHTML = T_SERIES.map(s => `<button class="leg-btn ${tState.visSeries.has(s.key) ? "" : "off"}" data-s="${s.key}"><span class="swatch" style="background:${getCssColor(s.color)}"></span>${s.label}</button>`).join("")
      + `<span class="leg-note"><span class="swatch-box"></span>${bn}</span>`;
    tLegend.querySelectorAll("button").forEach(b => b.onclick = () => {
      const k = b.dataset.s;
      if (tState.visSeries.has(k) && tState.visSeries.size > 1) tState.visSeries.delete(k); else tState.visSeries.add(k);
      renderTemp();
    });
  }

  drawTemp();

  if (tState.city === "all") {
    const ranked = ORDER.map(id => ({ name: P.cities[id].name, futMean: avg(P.cities[id].temp.tmean.slice(TODAY + 1, E15 + 1)), futMin: Math.min(...P.cities[id].temp.tmin.slice(TODAY + 1, E15 + 1)) }));
    const warm = [...ranked].sort((a, b) => b.futMean - a.futMean)[0];
    const cold = [...ranked].sort((a, b) => a.futMin - b.futMin)[0];
    tSummary.innerHTML = `<span>${mob ? "未来15日最暖" : "未来15日最暖均温"}: <strong>${warm.name} ${warm.futMean.toFixed(1)}°C</strong></span><span>最低极值: <strong>${cold.name} ${cold.futMin.toFixed(1)}°C</strong></span>`;
  } else {
    const c = P.cities[tState.city];
    tSummary.innerHTML = `<span>${c.name}${cityBadgeHtml(tState.city)} 近30日均温: <strong>${avg(c.temp.tmean.slice(0, TODAY + 1)).toFixed(1)}°C</strong></span><span>未来15日均温: <strong>${avg(c.temp.tmean.slice(TODAY + 1, E15 + 1)).toFixed(1)}°C</strong></span><span>最低: <strong>${Math.min(...c.temp.tmin.slice(TODAY + 1, E15 + 1)).toFixed(1)}°C</strong></span>`;
  }
}

function drawTemp() {
  if (!P) return;
  const wrap = document.getElementById("t-wrap"), svg = document.getElementById("t-svg");
  const N = getWindowLen(tState.showExt), TODAY = P.today_idx, E15 = P.ecmwf_end_idx;
  const rect = wrap.getBoundingClientRect();
  const W = Math.max(260, Math.floor(rect.width) || 800), H = Math.floor(rect.height) || (isMobile() ? 235 : 290);
  const M = getMargins(W);
  const iW = W - M.left - M.right, iH = H - M.top - M.bottom;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

  const cFg = getCssColor("var(--fg)"), cMuted = getCssColor("var(--muted)"), cBorder = getCssColor("var(--border)");
  const cBorderStrong = getCssColor("var(--border-strong)"), cCard = getCssColor("var(--card)"), cOk = getCssColor("var(--ok)");
  const cBand = getCssColor("var(--c1)");

  const lines = tState.city === "all"
    ? ORDER.filter(id => tState.visCities.has(id)).map(id => ({ id, label: P.cities[id].name, color: getCssColor(FALLBACK_COLORS[id]), width: W < 480 ? 1.75 : 2, vals: P.cities[id].temp[tState.metric] }))
    : T_SERIES.filter(s => tState.visSeries.has(s.key)).map(s => ({ label: s.label, color: getCssColor(s.color), width: W < 480 ? 1.85 : s.width, vals: P.cities[tState.city].temp[s.key] }));

  let minV = Infinity, maxV = -Infinity;
  for (const ln of lines) for (let i = 0; i < N; i++) { const v = ln.vals[i]; if (v < minV) minV = v; if (v > maxV) maxV = v; }
  let bLo = null, bHi = null, bStart = 0;
  if (tState.city !== "all") {
    const tc = P.cities[tState.city].temp;
    if (tState.bandMode === "diurnal") { bLo = tc.tmin; bHi = tc.tmax; bStart = 0; }
    else { bLo = tc.tmean_p25; bHi = tc.tmean_p75; bStart = TODAY; }
    for (let i = bStart; i < N; i++) {
      if (bLo[i] != null && bLo[i] < minV) minV = bLo[i];
      if (bHi[i] != null && bHi[i] > maxV) maxV = bHi[i];
    }
  }
  const yMin = Math.floor((minV - 1.5) / 5) * 5, yMax = Math.ceil((maxV + 1.5) / 5) * 5;
  const xFn = i => M.left + (i / (N - 1)) * iW;
  const yFn = v => M.top + iH - ((v - yMin) / (yMax - yMin)) * iH;
  const xT = xFn(TODAY), xE = xFn(Math.min(E15, N - 1));
  const fSize = W < 480 ? 11 : 12;

  const frag = document.createDocumentFragment();
  frag.appendChild(svgEl("rect", { x: xT.toFixed(1), y: M.top, width: (xE - xT).toFixed(1), height: iH, fill: isDarkTheme() ? "rgba(96,165,250,0.08)" : "rgba(37,99,235,0.055)" }));
  if (N - 1 > E15) {
    frag.appendChild(svgEl("rect", { x: xE.toFixed(1), y: M.top, width: (M.left + iW - xE).toFixed(1), height: iH, fill: "rgba(148,163,184,0.12)" }));
  }
  const step = (yMax - yMin) > 35 ? 10 : 5;
  for (let v = yMin; v <= yMax; v += step) {
    const y = yFn(v), z = v === 0;
    frag.appendChild(svgEl("line", { x1: M.left, y1: y.toFixed(1), x2: M.left + iW, y2: y.toFixed(1), stroke: z ? cFg : cBorder, "stroke-width": z ? 1.3 : 1, "stroke-opacity": z ? 0.45 : 1, "stroke-dasharray": z ? "4,3" : "2,3" }));
    frag.appendChild(svgEl("text", { x: M.left - 5, y: (y + 4).toFixed(1), "text-anchor": "end", fill: z ? cFg : cMuted, "font-size": fSize, "font-weight": z ? 600 : 400 }, `${v}°`));
  }
  frag.appendChild(svgEl("text", { x: M.left, y: 14, fill: cMuted, "font-size": fSize }, "°C"));
  frag.appendChild(svgEl("line", { x1: xT.toFixed(1), y1: M.top, x2: xT.toFixed(1), y2: M.top + iH, stroke: cMuted, "stroke-width": 1.2, "stroke-dasharray": "3,3", "stroke-opacity": 0.7 }));
  frag.appendChild(svgEl("text", { x: xT.toFixed(1), y: 14, "text-anchor": "middle", fill: cFg, "font-size": fSize, "font-weight": 500 }, `今日 ${P.labels[TODAY]}`));
  if (P.jma_short_temp_days > 0) {
    const xJ = xFn(Math.min(TODAY + P.jma_short_temp_days, N - 1));
    frag.appendChild(svgEl("line", { x1: xJ.toFixed(1), y1: M.top, x2: xJ.toFixed(1), y2: M.top + iH, stroke: cOk, "stroke-width": 1, "stroke-dasharray": "2,3", "stroke-opacity": 0.75 }));
    if (W >= 480) frag.appendChild(svgEl("text", { x: (xJ + 4).toFixed(1), y: M.top + 26, fill: cOk, "font-size": 10.5 }, "JMA MSM 3d"));
  }
  if (N - 1 > E15) {
    frag.appendChild(svgEl("line", { x1: xE.toFixed(1), y1: M.top, x2: xE.toFixed(1), y2: M.top + iH, stroke: cBorderStrong, "stroke-width": 1, "stroke-dasharray": "2,4" }));
    if (W >= 480) frag.appendChild(svgEl("text", { x: (xE + 4).toFixed(1), y: M.top + 14, fill: cMuted, "font-size": 11 }, "15天后为粗网格趋势推演"));
  }

  const ticks = N > E15 + 1
    ? (W < 480 ? [0, 15, TODAY, E15, N - 1] : [0, 10, 20, TODAY, E15, N - 1])
    : (W < 480 ? [0, 15, TODAY, N - 1] : [0, 10, 20, TODAY, Math.round((TODAY + N - 1) / 2), N - 1]);
  for (const i of ticks) {
    frag.appendChild(svgEl("text", { x: xFn(i).toFixed(1), y: H - 6, "text-anchor": i === 0 ? "start" : i === N - 1 ? "end" : "middle", fill: cMuted, "font-size": fSize }, P.labels[i]));
  }
  if (bLo && bHi) {
    const bp = pathBand(bLo, bHi, bStart, N - 1, xFn, yFn);
    if (bp) frag.appendChild(svgEl("path", { d: bp, fill: cBand, "fill-opacity": tState.bandMode === "diurnal" ? 0.11 : 0.18 }));
  }
  for (const ln of lines) {
    frag.appendChild(svgEl("path", { d: pathLine(ln.vals, 0, TODAY, xFn, yFn), fill: "none", stroke: ln.color, "stroke-width": ln.width, "stroke-linecap": "round", "stroke-linejoin": "round" }));
    const jmaEnd = Math.min(TODAY + P.jma_short_temp_days, E15, N - 1);
    if (P.jma_short_temp_days > 0 && jmaEnd > TODAY) {
      frag.appendChild(svgEl("path", { d: pathLine(ln.vals, TODAY, jmaEnd, xFn, yFn), fill: "none", stroke: ln.color, "stroke-width": ln.width + 0.35, "stroke-dasharray": "6,2", "stroke-linecap": "round", "stroke-linejoin": "round" }));
      frag.appendChild(svgEl("path", { d: pathLine(ln.vals, jmaEnd, Math.min(E15, N - 1), xFn, yFn), fill: "none", stroke: ln.color, "stroke-width": ln.width, "stroke-dasharray": "3,3", "stroke-linecap": "round", "stroke-linejoin": "round" }));
    } else {
      frag.appendChild(svgEl("path", { d: pathLine(ln.vals, TODAY, Math.min(E15, N - 1), xFn, yFn), fill: "none", stroke: ln.color, "stroke-width": ln.width, "stroke-dasharray": "5,3", "stroke-linecap": "round", "stroke-linejoin": "round" }));
    }
    if (N - 1 > E15) {
      frag.appendChild(svgEl("path", { d: pathLine(ln.vals, E15, N - 1, xFn, yFn), fill: "none", stroke: ln.color, "stroke-width": Math.max(1.2, ln.width - 0.5), "stroke-dasharray": "2,4", "stroke-opacity": 0.65, "stroke-linecap": "round" }));
    }
    frag.appendChild(svgEl("circle", { cx: xT.toFixed(1), cy: yFn(ln.vals[TODAY]).toFixed(1), r: 3.2, fill: ln.color, stroke: cCard, "stroke-width": 1.3 }));
  }
  const hoverLayer = svgEl("g", { id: "t-hover", style: "pointer-events:none" });
  const hit = svgEl("rect", { id: "t-hit", class: "hit-area", x: M.left, y: M.top, width: iW, height: iH, fill: "transparent" });
  frag.appendChild(hoverLayer);
  frag.appendChild(hit);
  svg.replaceChildren(frag);
  svg._m = { W, H, M, iW, iH, N, xFn, yFn, lines, cFg, cCard };
  if (tState.hover != null && tState.hover >= N) tState.hover = null;
  const move = e => {
    const pt = e.touches ? e.touches[0] : e;
    const r = svg.getBoundingClientRect();
    const px = (pt.clientX - r.left) * (W / r.width);
    const idx = Math.max(0, Math.min(N - 1, Math.round(((px - M.left) / iW) * (N - 1))));
    tState.hover = idx; hoverTemp();
  };
  hit.addEventListener("mousemove", move);
  hit.addEventListener("mouseleave", () => { if (!isMobile()) { tState.hover = null; hoverTemp(); } });
  hit.addEventListener("touchstart", move, { passive: true });
  hit.addEventListener("touchmove", move, { passive: true });
  hoverTemp();
}

function hoverTemp() {
  const svg = document.getElementById("t-svg"), tip = document.getElementById("t-tooltip"), mobBox = document.getElementById("t-mob-readout");
  const m = svg._m, layer = svg.querySelector("#t-hover");
  if (!m || !layer || !P) return;
  const idx = tState.hover;
  if (idx == null || idx >= m.N) {
    layer.replaceChildren(); tip.classList.remove("show"); mobBox.classList.remove("active");
    mobBox.innerHTML = "轻触或左右滑动图表查看当日气温数值";
    return;
  }
  const x = m.xFn(idx);
  const gFrag = document.createDocumentFragment();
  gFrag.appendChild(svgEl("line", { x1: x.toFixed(1), y1: m.M.top, x2: x.toFixed(1), y2: m.M.top + m.iH, stroke: m.cFg, "stroke-width": 1, "stroke-opacity": 0.35 }));
  for (const ln of m.lines) gFrag.appendChild(svgEl("circle", { cx: x.toFixed(1), cy: m.yFn(ln.vals[idx]).toFixed(1), r: 3.8, fill: ln.color, stroke: m.cCard, "stroke-width": 1.5 }));
  layer.replaceChildren(gFrag);

  const phase = getTempPhaseLabel(idx);
  if (isMobile()) {
    tip.classList.remove("show");
    let itemsHtml = "";
    if (tState.city === "all") {
      itemsHtml = [...m.lines].sort((a, b) => b.vals[idx] - a.vals[idx]).map(ln =>
        `<span class="mr-item"><span class="dot" style="background:${ln.color}"></span>${ln.label} <span class="mr-val">${ln.vals[idx].toFixed(1)}°</span></span>`
      ).join("");
    } else {
      const tc = P.cities[tState.city].temp;
      itemsHtml = T_SERIES.map(s => `<span class="mr-item"><span class="dot" style="background:${getCssColor(s.color)}"></span>${s.label} <span class="mr-val">${tc[s.key][idx].toFixed(1)}°</span></span>`).join("")
        + `<span class="mr-sub">差${(tc.tmax[idx] - tc.tmin[idx]).toFixed(1)}°</span>`;
    }
    mobBox.classList.add("active");
    mobBox.innerHTML = `<div class="mr-top"><span>${P.dates[idx]}<span class="mr-phase">${phase}</span></span><button class="mr-close" type="button" aria-label="关闭">×</button></div><div class="mr-grid">${itemsHtml}</div>`;
    const cb = mobBox.querySelector(".mr-close");
    if (cb) cb.onclick = () => { tState.hover = null; hoverTemp(); };
    return;
  }
  let h = `<div class="tt-head"><span>${P.dates[idx]}</span><span class="tt-phase">${phase}</span></div>`;
  if (tState.city === "all") {
    h += [...m.lines].sort((a, b) => b.vals[idx] - a.vals[idx]).map(ln => `<div class="tt-row"><span class="tt-left"><span class="dot" style="background:${ln.color}"></span>${ln.label}</span><span class="tt-val">${ln.vals[idx].toFixed(1)}°C</span></div>`).join("");
  } else {
    const tc = P.cities[tState.city].temp;
    h += T_SERIES.map(s => `<div class="tt-row"><span class="tt-left"><span class="dot" style="background:${getCssColor(s.color)}"></span>${s.label}</span><span class="tt-val">${tc[s.key][idx].toFixed(1)}°C</span></div>`).join("");
    h += `<div class="tt-foot">昼夜温差: ${(tc.tmax[idx] - tc.tmin[idx]).toFixed(1)}°C</div>`;
    if (idx > P.today_idx && tc.tmean_p25[idx] != null) h += `<div style="color:var(--muted);font-variant-numeric:tabular-nums;">集合 P25–P75: ${tc.tmean_p25[idx].toFixed(1)}–${tc.tmean_p75[idx].toFixed(1)}°C</div>`;
  }
  tip.innerHTML = h; tip.classList.add("show");
  const tw = tip.offsetWidth || 195, th = tip.offsetHeight || 120;
  let left = x + 12; if (left + tw > m.W - 4) left = x - tw - 12; if (left < 4) left = 4;
  let top = m.M.top + 8; if (top + th > m.H - 4) top = m.H - th - 4;
  tip.style.left = left + "px"; tip.style.top = top + "px";
}

function renderSnow() {
  if (!P) return;
  const TODAY = P.today_idx, E15 = P.ecmwf_end_idx, mob = isMobile();
  const sCityTabs = document.getElementById("s-city-tabs");
  const sModeTabs = document.getElementById("s-mode-tabs");
  const sLegend = document.getElementById("s-legend");
  const sSummary = document.getElementById("s-summary");

  // Enforce region-appropriate metrics: Kanto = precipitation only, Hokkaido = snow only
  if (sState.city !== "all") {
    if (isKantoCity(sState.city) && !isPrecipMetric(sState.metric)) {
      sState.metric = "daily_precip";
    } else if (!isKantoCity(sState.city) && isPrecipMetric(sState.metric)) {
      sState.metric = "snow_depth";
    }
  }

  const cityTabs = [{ id: "all", name: "多城对比" }, ...CITIES.map(c => ({ id: c.id, name: c.name }))];
  sCityTabs.innerHTML = cityTabs.map(t => `<button class="tab-btn ${sState.city === t.id ? "active" : ""}" data-id="${t.id}">${t.name}</button>`).join("");
  sCityTabs.querySelectorAll("button").forEach(b => b.onclick = () => { sState.city = b.dataset.id; sState.hover = null; renderSnow(); });

  const allowedMetrics = sState.city === "all"
    ? S_METRICS
    : (isKantoCity(sState.city) ? S_METRICS.filter(m => isPrecipMetric(m.key)) : S_METRICS.filter(m => !isPrecipMetric(m.key)));
  sModeTabs.innerHTML = allowedMetrics.map(m => `<button class="tab-btn ${sState.metric === m.key ? "active" : ""}" data-m="${m.key}">${mob ? m.short : m.label}</button>`).join("");
  sModeTabs.querySelectorAll("button").forEach(b => b.onclick = () => { sState.metric = b.dataset.m; renderSnow(); });

  const isPrcp = isPrecipMetric(sState.metric);
  const activeOrder = isPrcp ? KANTO_ORDER : HOKKAIDO_ORDER;
  if (activeOrder.every(id => !sState.visCities.has(id))) {
    activeOrder.forEach(id => sState.visCities.add(id));
  }
  const unit = metricUnit(sState.metric);
  const showBand = sState.city !== "all" && !isPrcp && sState.metric !== "daily_snowfall";
  if (sState.city === "all") {
    sLegend.innerHTML = activeOrder.map(id => `<button class="leg-btn ${sState.visCities.has(id) ? "" : "off"}" data-c="${id}"><span class="swatch" style="background:${getCssColor(FALLBACK_COLORS[id])}"></span>${P.cities[id].name}</button>`).join("")
      + `<span class="leg-note">实线: JMA实测 · 虚线: ${isPrcp ? "ECMWF 9km预报" : "ECMWF Delta锚定"}</span>`;
    sLegend.querySelectorAll("button").forEach(b => b.onclick = () => {
      const id = b.dataset.c;
      const visInGroup = activeOrder.filter(x => sState.visCities.has(x));
      if (sState.visCities.has(id) && visInGroup.length > 1) sState.visCities.delete(id); else sState.visCities.add(id);
      renderSnow();
    });
  } else if (isPrcp) {
    sLegend.innerHTML = `<span class="leg-btn"><span class="swatch" style="background:${getCssColor("var(--c1)")}"></span>JMA 实测 + ECMWF 15日预报 (mm)</span>`
      + `<span class="leg-note">实线: JMA实测 · 虚线: ECMWF 9km预报</span>`;
  } else {
    sLegend.innerHTML = S_SERIES.map(s => {
      const sw = s.dash ? `<span class="swatch-dash" style="border-color:${getCssColor(s.color)}"></span>` : `<span class="swatch" style="background:${getCssColor(s.color)}"></span>`;
      return `<button class="leg-btn ${sState.visSeries.has(s.key) ? "" : "off"}" data-s="${s.key}">${sw}${mob ? s.short : s.label}</button>`;
    }).join("") + (showBand ? `<span class="leg-note"><span class="swatch-box"></span>ECMWF 51成员 P25–P75</span>` : "");
    sLegend.querySelectorAll("button").forEach(b => b.onclick = () => {
      const k = b.dataset.s;
      if (sState.visSeries.has(k) && sState.visSeries.size > 1) sState.visSeries.delete(k); else sState.visSeries.add(k);
      renderSnow();
    });
  }

  drawSnow();

  const m = sState.metric, ml = S_METRICS.find(x => x.key === m).short;
  if (sState.city === "all") {
    const ranked = activeOrder.map(id => ({ name: P.cities[id].name, v: P.cities[id].snow.current[m][E15] })).sort((a, b) => b.v - a.v);
    sSummary.innerHTML = `<span>${P.labels[E15]}(+15日)${ml}最高: <strong>${ranked[0].name} ${ranked[0].v.toFixed(1)}${unit}</strong></span><span>最低: <strong>${ranked[ranked.length - 1].name} ${ranked[ranked.length - 1].v.toFixed(1)}${unit}</strong></span>`;
  } else {
    const c = P.cities[sState.city];
    const nowV = c.snow.current[m][TODAY], end15V = c.snow.current[m][E15];
    if (isPrcp) {
      const past30 = c.snow.current.cum_precip[TODAY];
      const fut15 = r1(c.snow.current.cum_precip[E15] - past30);
      const tot45 = c.snow.current.cum_precip[E15];
      sSummary.innerHTML = `<span>${c.name}${cityBadgeHtml(sState.city)} ${P.labels[TODAY]}: <strong>${c.snow.current.daily_precip[TODAY].toFixed(1)}mm</strong></span><span>近30日累计: <strong>${past30.toFixed(1)}mm</strong></span><span>未来15日预计: <strong>${fut15.toFixed(1)}mm</strong></span><span>45日总计: <strong>${tot45.toFixed(1)}mm</strong></span>`;
    } else if (m === "daily_snowfall") {
      const totC = c.snow.current.cum_snowfall[E15], totE = c.snow.elnino.cum_snowfall[E15];
      sSummary.innerHTML = `<span>${c.name}${cityBadgeHtml(sState.city)} ${P.labels[TODAY]}: <strong>${nowV.toFixed(1)}cm</strong></span><span>45日累计: <strong>${totC.toFixed(1)}cm</strong></span><span>较厄尔尼诺: <strong>${fmtPct(totC, totE)}</strong></span>`;
    } else {
      sSummary.innerHTML = `<span>${c.name}${cityBadgeHtml(sState.city)} ${P.labels[TODAY]}实测: <strong>${nowV.toFixed(1)}cm</strong></span><span>${P.labels[E15]}(+15日)锚定预计: <strong>${end15V.toFixed(1)}cm</strong></span><span>较10年: <strong>${fmtPct(end15V, c.snow.past10[m][E15])}</strong></span><span>较厄尔尼诺: <strong>${fmtPct(end15V, c.snow.elnino[m][E15])}</strong></span>`;
    }
  }
}

function drawSnow() {
  if (!P) return;
  const wrap = document.getElementById("s-wrap"), svg = document.getElementById("s-svg");
  const N = getWindowLen(sState.showExt), TODAY = P.today_idx, E15 = P.ecmwf_end_idx;
  const rect = wrap.getBoundingClientRect();
  const W = Math.max(260, Math.floor(rect.width) || 800), H = Math.floor(rect.height) || (isMobile() ? 235 : 290);
  const M = getMargins(W);
  const iW = W - M.left - M.right, iH = H - M.top - M.bottom;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

  const cFg = getCssColor("var(--fg)"), cMuted = getCssColor("var(--muted)"), cBorder = getCssColor("var(--border)");
  const cBorderStrong = getCssColor("var(--border-strong)"), cCard = getCssColor("var(--card)"), cBand = getCssColor("var(--c1)");

  const m = sState.metric;
  const isPrcp = isPrecipMetric(m);
  const unit = metricUnit(m);
  const activeOrder = isPrcp ? KANTO_ORDER : HOKKAIDO_ORDER;
  const activeSeries = isPrcp ? [S_SERIES[0]] : S_SERIES.filter(s => sState.visSeries.has(s.key));
  const lines = sState.city === "all"
    ? activeOrder.filter(id => sState.visCities.has(id)).map(id => ({ id, label: P.cities[id].name, color: getCssColor(FALLBACK_COLORS[id]), width: W < 480 ? 1.75 : 2, dash: "", split: true, vals: P.cities[id].snow.current[m] }))
    : activeSeries.map(s => ({ label: isPrcp ? "降水量" : s.label, short: isPrcp ? "降水" : s.short, color: getCssColor(s.color), width: W < 480 ? Math.min(2.1, s.width) : s.width, dash: s.dash, split: s.key === "current", vals: P.cities[sState.city].snow[s.key][m] }));

  let maxV = 0;
  for (const ln of lines) for (let i = 0; i < N; i++) if (ln.vals[i] > maxV) maxV = ln.vals[i];
  let bLo = null, bHi = null;
  if (sState.city !== "all" && sState.visSeries.has("current")) {
    const cur = P.cities[sState.city].snow.current;
    if (m === "snow_depth") { bLo = cur.depth_p25; bHi = cur.depth_p75; }
    else if (m === "cum_snowfall") { bLo = cur.cum_p25; bHi = cur.cum_p75; }
    if (bHi) for (let i = 0; i < N; i++) if (bHi[i] != null && bHi[i] > maxV) maxV = bHi[i];
  }

  const yMax = niceMax(maxV * 1.06);
  const xFn = i => M.left + (i / (N - 1)) * iW;
  const yFn = v => M.top + iH - (v / yMax) * iH;
  const xT = xFn(TODAY), xE = xFn(Math.min(E15, N - 1));
  const fSize = W < 480 ? 11 : 12;

  const frag = document.createDocumentFragment();
  frag.appendChild(svgEl("rect", { x: xT.toFixed(1), y: M.top, width: (xE - xT).toFixed(1), height: iH, fill: isDarkTheme() ? "rgba(96,165,250,0.08)" : "rgba(37,99,235,0.055)" }));
  if (N - 1 > E15) {
    frag.appendChild(svgEl("rect", { x: xE.toFixed(1), y: M.top, width: (M.left + iW - xE).toFixed(1), height: iH, fill: "rgba(148,163,184,0.12)" }));
  }
  for (let t = 0; t <= 4; t++) {
    const v = (yMax / 4) * t, y = yFn(v);
    frag.appendChild(svgEl("line", { x1: M.left, y1: y.toFixed(1), x2: M.left + iW, y2: y.toFixed(1), stroke: cBorder, "stroke-width": 1, "stroke-dasharray": t === 0 ? "" : "2,3" }));
    frag.appendChild(svgEl("text", { x: M.left - 5, y: (y + 4).toFixed(1), "text-anchor": "end", fill: cMuted, "font-size": fSize }, `${Math.round(v)}`));
  }
  frag.appendChild(svgEl("text", { x: M.left, y: 14, fill: cMuted, "font-size": fSize }, unit));
  frag.appendChild(svgEl("line", { x1: xT.toFixed(1), y1: M.top, x2: xT.toFixed(1), y2: M.top + iH, stroke: cMuted, "stroke-width": 1.2, "stroke-dasharray": "3,3", "stroke-opacity": 0.7 }));
  frag.appendChild(svgEl("text", { x: xT.toFixed(1), y: 14, "text-anchor": "middle", fill: cFg, "font-size": fSize, "font-weight": 500 }, `今日 ${P.labels[TODAY]}`));
  if (N - 1 > E15) {
    frag.appendChild(svgEl("line", { x1: xE.toFixed(1), y1: M.top, x2: xE.toFixed(1), y2: M.top + iH, stroke: cBorderStrong, "stroke-width": 1, "stroke-dasharray": "2,4" }));
    if (W >= 480) frag.appendChild(svgEl("text", { x: (xE + 4).toFixed(1), y: M.top + 14, fill: cMuted, "font-size": 11 }, "15天后为粗网格趋势推演"));
  }

  const ticks = N > E15 + 1
    ? (W < 480 ? [0, 15, TODAY, E15, N - 1] : [0, 10, 20, TODAY, E15, N - 1])
    : (W < 480 ? [0, 15, TODAY, N - 1] : [0, 10, 20, TODAY, Math.round((TODAY + N - 1) / 2), N - 1]);
  for (const i of ticks) {
    frag.appendChild(svgEl("text", { x: xFn(i).toFixed(1), y: H - 6, "text-anchor": i === 0 ? "start" : i === N - 1 ? "end" : "middle", fill: cMuted, "font-size": fSize }, P.labels[i]));
  }
  if (bLo && bHi) {
    const bp = pathBand(bLo, bHi, TODAY, N - 1, xFn, yFn);
    if (bp) frag.appendChild(svgEl("path", { d: bp, fill: cBand, "fill-opacity": 0.16 }));
  }
  for (const ln of lines) {
    if (ln.split) {
      frag.appendChild(svgEl("path", { d: pathLine(ln.vals, 0, TODAY, xFn, yFn), fill: "none", stroke: ln.color, "stroke-width": ln.width, "stroke-linecap": "round", "stroke-linejoin": "round" }));
      frag.appendChild(svgEl("path", { d: pathLine(ln.vals, TODAY, Math.min(E15, N - 1), xFn, yFn), fill: "none", stroke: ln.color, "stroke-width": ln.width, "stroke-dasharray": "5,3", "stroke-linecap": "round", "stroke-linejoin": "round" }));
      if (N - 1 > E15) {
        frag.appendChild(svgEl("path", { d: pathLine(ln.vals, E15, N - 1, xFn, yFn), fill: "none", stroke: ln.color, "stroke-width": Math.max(1.2, ln.width - 0.6), "stroke-dasharray": "2,4", "stroke-opacity": 0.65, "stroke-linecap": "round" }));
      }
      frag.appendChild(svgEl("circle", { cx: xT.toFixed(1), cy: yFn(ln.vals[TODAY]).toFixed(1), r: 3.2, fill: ln.color, stroke: cCard, "stroke-width": 1.3 }));
    } else {
      frag.appendChild(svgEl("path", { d: pathLine(ln.vals, 0, N - 1, xFn, yFn), fill: "none", stroke: ln.color, "stroke-width": ln.width, "stroke-dasharray": ln.dash || "", "stroke-linecap": "round", "stroke-linejoin": "round", opacity: 0.92 }));
    }
  }
  const hoverLayer = svgEl("g", { id: "s-hover", style: "pointer-events:none" });
  const hit = svgEl("rect", { id: "s-hit", class: "hit-area", x: M.left, y: M.top, width: iW, height: iH, fill: "transparent" });
  frag.appendChild(hoverLayer);
  frag.appendChild(hit);
  svg.replaceChildren(frag);
  svg._m = { W, H, M, iW, iH, N, xFn, yFn, lines, bLo, bHi, cFg, cCard };
  if (sState.hover != null && sState.hover >= N) sState.hover = null;
  const move = e => {
    const pt = e.touches ? e.touches[0] : e;
    const r = svg.getBoundingClientRect();
    const px = (pt.clientX - r.left) * (W / r.width);
    const idx = Math.max(0, Math.min(N - 1, Math.round(((px - M.left) / iW) * (N - 1))));
    sState.hover = idx; hoverSnow();
  };
  hit.addEventListener("mousemove", move);
  hit.addEventListener("mouseleave", () => { if (!isMobile()) { sState.hover = null; hoverSnow(); } });
  hit.addEventListener("touchstart", move, { passive: true });
  hit.addEventListener("touchmove", move, { passive: true });
  hoverSnow();
}

function hoverSnow() {
  const svg = document.getElementById("s-svg"), tip = document.getElementById("s-tooltip"), mobBox = document.getElementById("s-mob-readout");
  const m = svg._m, layer = svg.querySelector("#s-hover");
  if (!m || !layer || !P) return;
  const idx = sState.hover;
  if (idx == null || idx >= m.N) {
    layer.replaceChildren(); tip.classList.remove("show"); mobBox.classList.remove("active");
    mobBox.innerHTML = "轻触或左右滑动图表查看当日积雪/降雪对比";
    return;
  }
  const x = m.xFn(idx), mk = sState.metric;
  const gFrag = document.createDocumentFragment();
  gFrag.appendChild(svgEl("line", { x1: x.toFixed(1), y1: m.M.top, x2: x.toFixed(1), y2: m.M.top + m.iH, stroke: m.cFg, "stroke-width": 1, "stroke-opacity": 0.35 }));
  for (const ln of m.lines) gFrag.appendChild(svgEl("circle", { cx: x.toFixed(1), cy: m.yFn(ln.vals[idx]).toFixed(1), r: 3.8, fill: ln.color, stroke: m.cCard, "stroke-width": 1.5 }));
  layer.replaceChildren(gFrag);

  const isPrcp = isPrecipMetric(mk);
  const unit = metricUnit(mk);
  const phase = idx <= P.today_idx ? "JMA 实测" : idx <= P.ecmwf_end_idx ? (isPrcp ? "ECMWF 9km" : "ECMWF Delta锚定") : "GEFS 粗网格推演";
  if (isMobile()) {
    tip.classList.remove("show");
    let itemsHtml = "";
    if (sState.city === "all") {
      itemsHtml = [...m.lines].sort((a, b) => b.vals[idx] - a.vals[idx]).map(ln =>
        `<span class="mr-item"><span class="dot" style="background:${ln.color}"></span>${ln.label} <span class="mr-val">${ln.vals[idx].toFixed(1)}${unit}</span></span>`
      ).join("");
    } else if (isPrcp) {
      const sc = P.cities[sState.city].snow.current;
      itemsHtml = `<span class="mr-item"><span class="dot" style="background:${getCssColor("var(--c1)")}"></span>日降水 <span class="mr-val">${sc.daily_precip[idx].toFixed(1)}mm</span></span>`
        + `<span class="mr-item">累计 <span class="mr-val">${sc.cum_precip[idx].toFixed(1)}mm</span></span>`;
    } else {
      const sc = P.cities[sState.city].snow;
      itemsHtml = S_SERIES.filter(s => sState.visSeries.has(s.key)).map(s =>
        `<span class="mr-item"><span class="dot" style="background:${getCssColor(s.color)}"></span>${s.short} <span class="mr-val">${sc[s.key][mk][idx].toFixed(1)}</span></span>`
      ).join("");
    }
    mobBox.classList.add("active");
    mobBox.innerHTML = `<div class="mr-top"><span>${P.dates[idx]}<span class="mr-phase">${phase}</span></span><button class="mr-close" type="button" aria-label="关闭">×</button></div><div class="mr-grid">${itemsHtml}</div>`;
    const cb = mobBox.querySelector(".mr-close");
    if (cb) cb.onclick = () => { sState.hover = null; hoverSnow(); };
    return;
  }
  let h = `<div class="tt-head"><span>${P.dates[idx]}</span><span class="tt-phase">${phase}</span></div>`;
  if (sState.city === "all") {
    h += [...m.lines].sort((a, b) => b.vals[idx] - a.vals[idx]).map(ln => `<div class="tt-row"><span class="tt-left"><span class="dot" style="background:${ln.color}"></span>${ln.label}</span><span class="tt-val">${ln.vals[idx].toFixed(1)} ${unit}</span></div>`).join("");
  } else if (isPrcp) {
    const sc = P.cities[sState.city].snow.current;
    h += `<div class="tt-row"><span class="tt-left"><span class="dot" style="background:${getCssColor("var(--c1)")}"></span>当日降水量</span><span class="tt-val">${sc.daily_precip[idx].toFixed(1)} mm</span></div>`;
    h += `<div class="tt-row"><span class="tt-left">区间累计降水</span><span class="tt-val">${sc.cum_precip[idx].toFixed(1)} mm</span></div>`;
  } else {
    const sc = P.cities[sState.city].snow, cv = sc.current[mk][idx];
    h += S_SERIES.filter(s => sState.visSeries.has(s.key)).map(s => {
      const v = sc[s.key][mk][idx];
      const df = s.key !== "current" && mk !== "daily_snowfall" ? `<span class="tt-diff">${fmtPct(cv, v)}</span>` : "";
      return `<div class="tt-row"><span class="tt-left"><span class="dot" style="background:${getCssColor(s.color)}"></span>${s.label}</span><span class="tt-val">${v.toFixed(1)} ${unit}${df}</span></div>`;
    }).join("");
    if (m.bLo && m.bHi && m.bLo[idx] != null && idx > P.today_idx) {
      const bandTitle = idx <= P.ecmwf_end_idx ? "ECMWF 51成员 P25–P75" : "GEFS 粗网格 P25–P75";
      h += `<div class="tt-foot">${bandTitle}: ${m.bLo[idx].toFixed(1)}–${m.bHi[idx].toFixed(1)} cm</div>`;
    }
  }
  tip.innerHTML = h; tip.classList.add("show");
  const tw = tip.offsetWidth || 205, th = tip.offsetHeight || 125;
  let left = x + 12; if (left + tw > m.W - 4) left = x - tw - 12; if (left < 4) left = 4;
  let top = m.M.top + 8; if (top + th > m.H - 4) top = m.H - th - 4;
  tip.style.left = left + "px"; tip.style.top = top + "px";
}

function renderTables() {
  const TODAY = P.today_idx, E15 = P.ecmwf_end_idx;
  document.getElementById("temp-table").innerHTML =
    `<thead><tr><th>城市</th><th>近30日均温</th><th>近30日最低 / 最高</th><th>今日 ${P.labels[TODAY]}</th><th>未来15日均温</th><th>未来15日最低 / 最高</th></tr></thead><tbody>`
    + ORDER.map(id => {
      const c = P.cities[id], t = c.temp;
      return `<tr><td>${c.name}${cityBadgeHtml(id)}</td><td>${avg(t.tmean.slice(0, TODAY + 1)).toFixed(1)}</td><td>${Math.min(...t.tmin.slice(0, TODAY + 1)).toFixed(1)} / ${Math.max(...t.tmax.slice(0, TODAY + 1)).toFixed(1)}</td><td>${t.tmin[TODAY].toFixed(1)} ~ ${t.tmax[TODAY].toFixed(1)}</td><td><strong>${avg(t.tmean.slice(TODAY + 1, E15 + 1)).toFixed(1)}</strong></td><td>${Math.min(...t.tmin.slice(TODAY + 1, E15 + 1)).toFixed(1)} / ${Math.max(...t.tmax.slice(TODAY + 1, E15 + 1)).toFixed(1)}</td></tr>`;
    }).join("") + `</tbody>`;

  document.getElementById("snow-table").innerHTML =
    `<thead><tr><th>城市 (北海道)</th><th>${P.labels[TODAY]} 实测</th><th>${P.labels[E15]} (+15日)</th><th>过去5年</th><th>过去10年</th><th>厄尔尼诺</th><th>45日降雪</th><th>厄尔尼诺降雪</th></tr></thead><tbody>`
    + HOKKAIDO_ORDER.map(id => {
      const c = P.cities[id], s = c.snow;
      return `<tr><td>${c.name}${cityBadgeHtml(id)}</td><td>${s.current.snow_depth[TODAY].toFixed(1)}</td><td><strong>${s.current.snow_depth[E15].toFixed(1)}</strong></td><td>${s.past5.snow_depth[E15].toFixed(1)}</td><td>${s.past10.snow_depth[E15].toFixed(1)}</td><td>${s.elnino.snow_depth[E15].toFixed(1)}</td><td><strong>${s.current.cum_snowfall[E15].toFixed(1)}</strong></td><td>${s.elnino.cum_snowfall[E15].toFixed(1)}</td></tr>`;
    }).join("") + `</tbody>`;

  document.getElementById("mobile-city-cards").innerHTML = ORDER.map(id => {
    const c = P.cities[id], t = c.temp, s = c.snow;
    const futMean = avg(t.tmean.slice(TODAY + 1, E15 + 1)).toFixed(1);
    const futMin = Math.min(...t.tmin.slice(TODAY + 1, E15 + 1)).toFixed(1);
    let bottomHtml = "";
    if (isKantoCity(id)) {
      const p30 = s.current.cum_precip[TODAY];
      const p15 = r1(s.current.cum_precip[E15] - p30);
      bottomHtml = `<div>
          <div class="m-stat-label">近30日累计降水</div>
          <div class="m-stat-val">${p30.toFixed(1)} mm<span class="m-stat-sub">今日 ${s.current.daily_precip[TODAY].toFixed(1)}</span></div>
        </div>
        <div>
          <div class="m-stat-label">未来15日预计降水</div>
          <div class="m-stat-val">${p15.toFixed(1)} mm</div>
        </div>`;
    } else {
      const sdNow = s.current.snow_depth[TODAY].toFixed(1);
      const sd15 = s.current.snow_depth[E15];
      const sdEn = s.elnino.snow_depth[E15];
      const sf15 = s.current.cum_snowfall[E15];
      const sfEn = s.elnino.cum_snowfall[E15];
      bottomHtml = `<div>
          <div class="m-stat-label">积雪 (${P.labels[TODAY]} → ${P.labels[E15]})</div>
          <div class="m-stat-val">${sdNow} → ${sd15.toFixed(1)} cm<span class="m-stat-sub">${fmtPct(sd15, sdEn)}</span></div>
        </div>
        <div>
          <div class="m-stat-label">45日降雪 (较厄尔尼诺)</div>
          <div class="m-stat-val">${sf15.toFixed(1)} cm<span class="m-stat-sub">${fmtPct(sf15, sfEn)}</span></div>
        </div>`;
    }
    return `<div class="m-card">
      <div class="m-card-head">
        <span class="m-city-name"><span class="dot" style="background:${getCssColor(FALLBACK_COLORS[id])}"></span>${c.name}${cityBadgeHtml(id)}</span>
        <span class="m-city-today">今日 ${t.tmin[TODAY].toFixed(1)} ~ ${t.tmax[TODAY].toFixed(1)}°C</span>
      </div>
      <div class="m-grid">
        <div>
          <div class="m-stat-label">未来15日均温</div>
          <div class="m-stat-val">${futMean}°C<span class="m-stat-sub">最低 ${futMin}°</span></div>
        </div>
        <div>
          <div class="m-stat-label">近30日均温</div>
          <div class="m-stat-val">${avg(t.tmean.slice(0, TODAY + 1)).toFixed(1)}°C</div>
        </div>
        ${bottomHtml}
      </div>
    </div>`;
  }).join("");
}

async function loadData(bustCache = false, isFallback = false) {
  const btn = document.getElementById("refresh-btn");
  btn.disabled = true;
  if (!isFallback) setStatus("loading", "正在加载静态聚合数据…", "加载中…");
  const q = bustCache ? `?t=${Date.now()}` : "";

  try {
    try {
      BASELINES = await fetchJson(`./data/baseline.json${q}`, 10000);
    } catch (_) {
      BASELINES = await fetchJson(`./baselines.json${q}`, 10000);
    }
    CAL_IDX = {};
    BASELINES.cal_keys.forEach((k, i) => { CAL_IDX[k] = i; });

    let latest = null;
    try {
      latest = await fetchJson(`./data/latest.json${q}`, 10000);
      BASE_LATEST = latest;
    } catch (_) {
      if (BASELINES && BASELINES.fallback) {
        latest = {
          schema: 1,
          generated_at: BASELINES.fallback.generated_at + "（旧版快照，请运行 Actions）",
          dates: BASELINES.fallback.dates,
          today_idx: BASELINES.fallback.today_idx,
          ecmwf_end_idx: Math.min(BASELINES.fallback.dates.length - 1, BASELINES.fallback.today_idx + 14),
          has_gefs_extended: true,
          cities: BASELINES.fallback.cities
        };
      }
    }

    let usedCache = false;
    if (!isFallback) {
      try {
        const rawCache = localStorage.getItem(LIVE_CACHE_KEY);
        if (rawCache) {
          const parsed = JSON.parse(rawCache);
          if (parsed && parsed.payload && parsed.payload.generated_date && parsed.payload.cities) {
            const baseDate = latest && latest.generated_date ? latest.generated_date : "";
            const baseTime = latest && latest.generated_at ? latest.generated_at.slice(0, 16) : "";
            const cacheTime = String(parsed.payload.generated_at || "").slice(0, 16);
            if (!latest || parsed.payload.generated_date > baseDate || (parsed.payload.generated_date === baseDate && cacheTime >= baseTime)) {
              latest = parsed.payload;
              usedCache = true;
            }
          }
        }
      } catch (_) { /* ignore corrupted cache */ }
    }

    if (!latest) throw new Error("No data/latest.json or fallback found");
    P = buildModelFromLatest(latest);
    renderAll();
    if (isFallback) {
      setStatus("offline", `实时不可用，已回退静态 · ${jstShortStr(P.updatedLabel)}`, `已回退静态 · ${jstShortStr(P.updatedLabel)}`);
    } else if (usedCache) {
      setStatus("live", `本地实时缓存 · ${P.updatedLabel}`, `缓存 · ${jstShortStr(P.updatedLabel)}`);
    } else if (P.source === "pipeline_v2") {
      setStatus("live", `已同步 · ${P.updatedLabel}`, `已同步 · ${jstShortStr(P.updatedLabel)}`);
    } else {
      setStatus("offline", `兼容模式 · ${P.updatedLabel}`, `兼容快照`);
    }
  } catch (err) {
    console.error("Failed to load weather data:", err);
    setStatus("offline", "数据加载失败，请点击刷新", "加载失败 · 点重试");
    document.getElementById("t-loading").textContent = "无法加载 data/latest.json 或 baseline.json，请确认已完成首次构建。";
    document.getElementById("s-loading").textContent = "无法加载 data/latest.json 或 baseline.json，请确认已完成首次构建。";
  } finally {
    btn.disabled = false;
  }
}
