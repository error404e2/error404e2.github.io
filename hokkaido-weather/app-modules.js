/* ==================== JMA Official Tsunami Warnings (Hokkaido Coast) ==================== */
const JMA_TSUNAMI_CACHE_KEY = "hokkaido_jma_tsunami_v1";
const JMA_TSUNAMI_TTL_MS = 2 * 60 * 1000;

const HOKKAIDO_TSUNAMI_AREAS = {
  "100": { zh: "北海道太平洋沿岸东部", cities: "钏路·根室" },
  "101": { zh: "北海道太平洋沿岸中部", cities: "登别·室兰" },
  "102": { zh: "北海道太平洋沿岸西部", cities: "函馆" },
  "110": { zh: "北海道日本海沿岸北部", cities: "稚内" },
  "111": { zh: "北海道日本海沿岸南部", cities: "札幌·小樽" },
  "112": { zh: "鄂霍次克海沿岸", cities: "稚内东·网走" }
};

const JMA_TSUNAMI_KIND = {
  "52": { zh: "大海啸警报", level: "emergency", rank: 4 },
  "53": { zh: "大海啸警报", level: "emergency", rank: 4 },
  "51": { zh: "海啸警报", level: "warning", rank: 3 },
  "62": { zh: "海啸注意报", level: "advisory", rank: 2 },
  "71": { zh: "海啸预报（轻微海面变动）", level: "forecast", rank: 1 },
  "72": { zh: "海啸预报（轻微海面变动）", level: "forecast", rank: 1 },
  "73": { zh: "海啸预报（轻微海面变动）", level: "forecast", rank: 1 }
};

function translateTsunamiHeight(hObj) {
  if (!hObj || typeof hObj !== "object") return "";
  const raw = hObj.TsunamiHeight || hObj.Condition || "";
  if (!raw) return "";
  const s = String(raw).trim();
  if (s === "<0.2") return "<0.2m";
  if (s === "巨大") return "巨大海啸";
  if (s === "高い") return "高海啸";
  return /m$/i.test(s) ? s : (/^\d/.test(s) ? `${s}m` : s);
}

function translateTsunamiArrival(fObj) {
  if (!fObj || typeof fObj !== "object") return "";
  const cond = String(fObj.Condition || "").trim();
  if (cond.includes("到達中")) return "已到达/持续中";
  if (cond.includes("ただちに")) return "预计立即到达";
  if (cond.includes("第１波の到達を確認")) return "已观测到第一波";
  if (fObj.ArrivalTime) return `预计 ${fmtJmaTime(fObj.ArrivalTime)}`;
  return "";
}

function parseJmaTsunamiDetail(detail, listItem, nowMs = Date.now()) {
  if (!detail || typeof detail !== "object") return null;
  const head = detail.Head || {};
  if (head.InfoType === "取消") return null;
  if (head.ValidDateTime) {
    const validMs = Date.parse(head.ValidDateTime);
    if (!Number.isNaN(validMs) && validMs < nowMs) return null;
  } else if (head.ReportDateTime) {
    const repMs = Date.parse(head.ReportDateTime);
    if (!Number.isNaN(repMs) && (nowMs - repMs) > 36 * 3600 * 1000) return null;
  }
  const items = detail.Body && detail.Body.Tsunami && detail.Body.Tsunami.Forecast && detail.Body.Tsunami.Forecast.Item;
  if (!Array.isArray(items)) return null;

  const activeAreas = [];
  for (const it of items) {
    const code = String((it.Area && it.Area.Code) || "");
    const areaInfo = HOKKAIDO_TSUNAMI_AREAS[code];
    if (!areaInfo) continue;
    const kindCode = String((it.Category && it.Category.Kind && it.Category.Kind.Code) || "");
    const kindInfo = JMA_TSUNAMI_KIND[kindCode];
    if (!kindInfo) continue;
    activeAreas.push({
      code,
      areaZh: areaInfo.zh,
      cities: areaInfo.cities,
      kindZh: kindInfo.zh,
      level: kindInfo.level,
      rank: kindInfo.rank,
      height: translateTsunamiHeight(it.MaxHeight),
      arrival: translateTsunamiArrival(it.FirstHeight)
    });
  }
  if (!activeAreas.length) return null;
  activeAreas.sort((a, b) => b.rank - a.rank || a.code.localeCompare(b.code));
  return {
    reportDatetime: head.ReportDateTime || (listItem && listItem.rdt) || "",
    epicenter: (listItem && listItem.anm) || "",
    mag: (listItem && listItem.mag) || "",
    topLevel: activeAreas[0].level,
    topRank: activeAreas[0].rank,
    topKindZh: activeAreas[0].kindZh,
    areas: activeAreas
  };
}

function renderJmaTsunami(state) {
  const bar = document.getElementById("jma-tsunami-bar");
  if (!bar) return;
  const linkHtml = `<a class="warn-link" href="https://www.jma.go.jp/bosai/map.html#contents=tsunami" target="_blank" rel="noopener noreferrer">JMA 海啸官网 ↗</a>`;

  if (!state || state.error) {
    bar.className = "tsunami-bar lvl-err";
    bar.innerHTML = `<div class="tsunami-top"><div class="tsunami-left"><span class="tsunami-label">🌊 北海道沿岸海啸预警</span><span class="w-pill err">暂未获取</span><span class="tsunami-sub">可点击右侧查看官网</span></div>${linkHtml}</div>`;
    return;
  }

  const timeLabel = state.fetchedAt ? fmtJmaTime(new Date(state.fetchedAt).toISOString()) : "";
  if (!state.active || !state.active.length) {
    bar.className = "tsunami-bar is-compact";
    bar.innerHTML = `<div class="tsunami-top"><div class="tsunami-left"><span class="tsunami-label">🌊 北海道沿岸海啸预警</span><span class="w-pill clear">✓ 无预警</span>${timeLabel ? `<span class="tsunami-sub">检测于 ${timeLabel}</span>` : ""}</div><a class="warn-link" href="https://www.jma.go.jp/bosai/map.html#contents=tsunami" target="_blank" rel="noopener noreferrer">官网 ↗</a></div>`;
    return;
  }

  const top = state.active[0];
  const pillCls = top.topLevel === "forecast" ? "advisory" : top.topLevel;
  const eqNote = [top.epicenter, top.mag ? `M${top.mag}` : "", top.reportDatetime ? `发布 ${fmtJmaTime(top.reportDatetime)}` : ""].filter(Boolean).join(" · ");
  const chipsHtml = top.areas.map(a => {
    const pCls = a.level === "forecast" ? "advisory" : a.level;
    const extra = [a.height ? `波高 ${a.height}` : "", a.arrival].filter(Boolean).join(" · ");
    return `<span class="tsunami-area-chip"><span class="w-pill ${pCls}">${a.kindZh}</span><strong>${a.areaZh}</strong><span class="tsunami-sub">(${a.cities}${extra ? " · " + extra : ""})</span></span>`;
  }).join("");

  bar.className = `tsunami-bar lvl-${top.topLevel}`;
  bar.innerHTML = `<div class="tsunami-top"><div class="tsunami-left"><span class="tsunami-label">🌊 北海道沿岸海啸预警</span><span class="w-pill ${pillCls}">${top.topKindZh}</span>${eqNote ? `<span class="tsunami-sub">${eqNote}</span>` : ""}</div>${linkHtml}</div><div class="tsunami-areas">${chipsHtml}</div>`;
}

async function loadJmaTsunami(forceLive = false) {
  if (!forceLive) {
    try {
      const cached = JSON.parse(localStorage.getItem(JMA_TSUNAMI_CACHE_KEY) || "null");
      if (cached && cached.fetchedAt && (Date.now() - cached.fetchedAt) < JMA_TSUNAMI_TTL_MS) {
        renderJmaTsunami(cached);
        return;
      }
    } catch (_) {}
  }
  try {
    const list = await fetchJson("https://www.jma.go.jp/bosai/tsunami/data/list.json", 10000);
    if (!Array.isArray(list)) throw new Error("Invalid JMA tsunami list");
    const nowMs = Date.now();
    const seenEid = new Set();
    const recent = [];
    for (const item of list) {
      if (!item || !item.json) continue;
      const eid = item.eid || item.ctt || item.json;
      if (seenEid.has(eid)) continue;
      seenEid.add(eid);
      const rdtMs = item.rdt ? Date.parse(item.rdt) : NaN;
      if (!Number.isNaN(rdtMs) && (nowMs - rdtMs) > 48 * 3600 * 1000) continue;
      recent.push(item);
      if (recent.length >= 3) break;
    }
    const active = [];
    if (recent.length) {
      const settled = await Promise.allSettled(
        recent.map(it => fetchJson(`https://www.jma.go.jp/bosai/tsunami/data/${it.json}`, 10000))
      );
      settled.forEach((r, idx) => {
        if (r.status === "fulfilled" && r.value) {
          const parsed = parseJmaTsunamiDetail(r.value, recent[idx], nowMs);
          if (parsed) active.push(parsed);
        }
      });
      active.sort((a, b) => b.topRank - a.topRank);
    }
    const payload = { fetchedAt: nowMs, active };
    try {
      localStorage.setItem(JMA_TSUNAMI_CACHE_KEY, JSON.stringify(payload));
    } catch (_) {}
    renderJmaTsunami(payload);
  } catch (err) {
    console.warn("Failed to load JMA tsunami status:", err);
    renderJmaTsunami({ error: true });
  }
}


/* ==================== JR Hokkaido Itinerary Train Status ==================== */
let JR_DATA = null;
let jrSelectedDay = "today";

const JR_FALLBACK_LINES = [
  { key: "express", name: "特急列车（北斗·宗谷·佐吕别）", trip: "1/13 北斗5号 · 1/17 宗谷号 · 1/18 佐吕别4号", url: "https://www3.jrhokkaido.co.jp/webunkou/area_doo_sc.html" },
  { key: "soya", name: "宗谷线（旭川 ↔ 稚内）", trip: "1/17 宗谷号 · 1/18 佐吕别4号", url: "https://www3.jrhokkaido.co.jp/webunkou/area_dohoku_sc.html" },
  { key: "hakodate", name: "函馆线（函馆 ↔ 札幌 ↔ 旭川）", trip: "1/13 函馆→登别 · 1/17 札幌→旭川段", url: "https://www3.jrhokkaido.co.jp/webunkou/area_donan_sc.html" },
  { key: "muroran", name: "室兰线（登别 ↔ 竹浦 ↔ 苫小牧）", trip: "1/13 登别→竹浦 · 1/14 竹浦→苫小牧", url: "https://www3.jrhokkaido.co.jp/webunkou/area_doo_sc.html" },
  { key: "hakochise", name: "函馆·千岁线（小樽 ↔ 札幌 ↔ 南千岁）", trip: "1/14 南千岁→札幌 · 1/15 小樽往返", url: "https://www3.jrhokkaido.co.jp/webunkou/area_spo_sc.html" },
  { key: "airport", name: "快速 Airport（新千岁 ↔ 札幌 ↔ 小樽）", trip: "1/14 快速 Airport 63 · 1/15 小樽往返", url: "https://www3.jrhokkaido.co.jp/webunkou/area_spo_sc.html" },
  { key: "furano", name: "富良野线（旭川 ↔ 美瑛）", trip: "1/19 旭川↔美瑛青池往返", url: "https://www3.jrhokkaido.co.jp/webunkou/area_dohoku_sc.html" }
];

function renderJrStatus() {
  const grid = document.getElementById("jr-line-grid");
  const meta = document.getElementById("jr-status-meta");
  const noticesBox = document.getElementById("jr-notices");
  const tabsWrap = document.getElementById("jr-day-tabs");
  if (!grid || !meta) return;

  if (!JR_DATA) {
    meta.textContent = "暂未获取到 JR 同步数据 · 请点击右侧直达 JR 北海道官网";
    grid.innerHTML = JR_FALLBACK_LINES.map(l => `
      <a class="jr-line st-closed" href="${l.url}" target="_blank" rel="noopener noreferrer">
        <div class="jr-line-top">
          <span class="jr-line-name">${l.name}</span>
          <span class="w-pill err">查看官网</span>
        </div>
        <div class="jr-line-trip">${l.trip}</div>
      </a>`).join("");
    if (noticesBox) { noticesBox.innerHTML = ""; noticesBox.classList.remove("show"); }
    return;
  }

  const todayBlk = JR_DATA.today || {};
  const tomBlk = JR_DATA.tomorrow || {};
  if (tabsWrap) {
    tabsWrap.querySelectorAll("button").forEach(btn => {
      const dk = btn.dataset.day;
      const dt = dk === "today" ? (todayBlk.date_text || "") : (tomBlk.date_text || "");
      btn.textContent = (dk === "today" ? "今日" : "明日") + (dt ? ` ${dt}` : "");
      btn.classList.toggle("active", jrSelectedDay === dk);
    });
  }

  const block = jrSelectedDay === "tomorrow" ? tomBlk : todayBlk;
  const lines = Array.isArray(block.lines) && block.lines.length ? block.lines : JR_FALLBACK_LINES;
  const notices = Array.isArray(block.notices) ? block.notices : [];

  let disrupted = 0;
  let weatherDisrupted = 0;
  let closedCnt = 0;

  grid.innerHTML = "";
  lines.forEach(line => {
    const st = line.status;
    let cardCls = "st-closed";
    let pillCls = "err";
    let pillTxt = "0–5时停服";
    if (st === 0) {
      cardCls = "st-ok";
      pillCls = "clear";
      pillTxt = "✓ 正常运营";
    } else if (st === 1) {
      disrupted++;
      if (line.is_weather) {
        weatherDisrupted++;
        cardCls = "st-weather";
        pillCls = "warning";
        pillTxt = "❄️ 天气停运/延误";
      } else {
        cardCls = "st-delay";
        pillCls = "advisory";
        pillTxt = "⚠️ 停运/延误 ≥30分";
      }
    } else {
      closedCnt++;
    }

    const a = document.createElement("a");
    a.className = `jr-line ${cardCls}`;
    a.href = line.url || "https://www3.jrhokkaido.co.jp/webunkou/index_sc.html";
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.innerHTML = `
      <div class="jr-line-top">
        <span class="jr-line-name">${line.name}</span>
        <span class="w-pill ${pillCls}">${pillTxt}</span>
      </div>
      <div class="jr-line-trip">${line.trip || ""}</div>
    `;
    grid.appendChild(a);
  });

  const dayLabel = jrSelectedDay === "tomorrow" ? `明日(${block.date_text || ""})` : `今日(${block.date_text || ""})`;
  let summary = "";
  if (disrupted > 0) {
    summary = `${dayLabel} ${disrupted}/${lines.length} 条行程线有停运或延误` + (weatherDisrupted > 0 ? `（含 ${weatherDisrupted} 条天气影响）` : "（非天气原因）");
  } else if (closedCnt === lines.length) {
    summary = `${dayLabel} 夜间服务时间外（00:00–05:00 JST）`;
  } else {
    summary = `${dayLabel} ${lines.length} 条行程线路均正常运营`;
  }
  const timeStr = JR_DATA.fetched_at ? ` · 同步：${JR_DATA.fetched_at}` : (JR_DATA.jrh_time ? ` · JR：${JR_DATA.jrh_time}` : "");
  meta.textContent = `${summary}${timeStr}`;

  if (noticesBox) {
    if (notices.length > 0) {
      noticesBox.innerHTML = notices.map(n => {
        const tag = n.is_weather
          ? `<span class="w-pill warning">❄️ 天气影响</span>`
          : `<span class="w-pill advisory">⚠️ 运行提示</span>`;
        const title = n.title_sc || translateJrNoticeJa(n.title_ja) || "运行异常公告";
        const bodyZh = n.body_zh || translateJrNoticeJa(n.body_ja || "");
        const body = bodyZh ? `<span class="jr-notice-body">${bodyZh}</span>` : "";
        const origHtml = (n.body_ja && n.body_ja !== bodyZh)
          ? `<details class="orig-toggle"><summary>日文原文</summary><span class="orig-text">${n.title_ja ? n.title_ja + " " : ""}${n.body_ja}</span></details>`
          : "";
        const tm = n.time ? `<span class="jr-notice-time">（${n.time}）</span>` : "";
        return `<div class="jr-notice-item">${tag}<strong>${title}</strong>${body}${tm}${origHtml}</div>`;
      }).join("");
      noticesBox.classList.add("show");
    } else {
      noticesBox.innerHTML = "";
      noticesBox.classList.remove("show");
    }
  }
}

async function loadJrStatus(bustCache = false) {
  const meta = document.getElementById("jr-status-meta");
  if (meta && bustCache) meta.textContent = "正在刷新 JR 北海道运行状态…";
  const q = bustCache ? `?t=${Date.now()}` : "";
  try {
    const data = await fetchJson(`./data/jr_status.json${q}`, 10000);
    JR_DATA = data;
    const todayLines = (data.today && data.today.lines) || [];
    const tomLines = (data.tomorrow && data.tomorrow.lines) || [];
    const todayAllClosed = todayLines.length > 0 && todayLines.every(l => l.status === 2);
    const tomHasAlert = tomLines.some(l => l.status === 1);
    if (!bustCache && todayAllClosed && tomHasAlert) {
      jrSelectedDay = "tomorrow";
    }
    renderJrStatus();
  } catch (err) {
    console.warn("Failed to load ./data/jr_status.json:", err);
    JR_DATA = null;
    renderJrStatus();
  }
}


/* ==================== 7-Day City Weather Forecast (JMA Official + ECMWF Wind) ==================== */
const FC7_CACHE_KEY = "hokkaido_fc7_v3";
const FC7_CACHE_TTL_MS = 30 * 60 * 1000;
const FC7_EXTRA_CITIES = [
  {
    id: "tokyo",
    name: "东京",
    lat: 35.6762,
    lon: 139.6503,
    jma_office: "130000",
    jma_d0_area: "130010",
    jma_temp_area: "44132",
    tenki_url: "https://tenki.jp/forecast/3/16/4410/13101/10days.html"
  },
  {
    id: "enoshima",
    name: "江之岛",
    lat: 35.3000,
    lon: 139.4800,
    jma_office: "140000",
    jma_d0_area: "140010",
    jma_temp_area: "46106",
    tenki_url: "https://tenki.jp/forecast/3/17/4610/14205/10days.html"
  }
];
const FC7_CITIES = [...FC7_EXTRA_CITIES, ...CITIES];
const FC7_CITY_MAP = Object.fromEntries(FC7_CITIES.map(c => [c.id, c]));
let FC7_DATA = null;
let fc7City = (typeof getTripCityForDate === "function" && getTripCityForDate()) || "sapporo";

function msToBeaufort(ms) {
  if (ms == null || Number.isNaN(ms)) return null;
  const limits = [0.3, 1.6, 3.4, 5.5, 8.0, 10.8, 13.9, 17.2, 20.8, 24.5, 28.5, 32.7];
  for (let i = 0; i < limits.length; i++) {
    if (ms < limits[i]) return i;
  }
  return 12;
}

const JMA_TELOP_ZH = {
  "100": { icon: "☀️", label: "晴朗", sev: "clear" },
  "101": { icon: "🌤️", label: "晴间多云", sev: "clear" },
  "102": { icon: "🌦️", label: "晴有时雨", sev: "rain" },
  "103": { icon: "🌦️", label: "晴有时雨", sev: "rain" },
  "104": { icon: "🌨️", label: "晴有时雪", sev: "snow" },
  "105": { icon: "🌨️", label: "晴有时雪", sev: "snow" },
  "106": { icon: "🌨️", label: "晴有时雨雪", sev: "snow" },
  "107": { icon: "🌨️", label: "晴有时雨雪", sev: "snow" },
  "108": { icon: "⛈️", label: "晴有时雷雨", sev: "rain" },
  "110": { icon: "🌤️", label: "晴转多云", sev: "clear" },
  "111": { icon: "⛅", label: "晴转阴", sev: "cloud" },
  "112": { icon: "🌦️", label: "晴转雨", sev: "rain" },
  "113": { icon: "🌦️", label: "晴转雨", sev: "rain" },
  "114": { icon: "🌧️", label: "晴转雨", sev: "rain" },
  "115": { icon: "🌨️", label: "晴转雪", sev: "snow" },
  "116": { icon: "🌨️", label: "晴转雪", sev: "snow" },
  "117": { icon: "❄️", label: "晴转雪", sev: "snow" },
  "118": { icon: "🌨️", label: "晴转雨雪", sev: "snow" },
  "119": { icon: "⛈️", label: "晴转雷雨", sev: "rain" },
  "120": { icon: "🌦️", label: "晴间阵雨", sev: "rain" },
  "121": { icon: "🌦️", label: "晴间阵雨", sev: "rain" },
  "122": { icon: "🌦️", label: "晴转阵雨", sev: "rain" },
  "123": { icon: "⛈️", label: "晴间雷雨", sev: "rain" },
  "124": { icon: "🌨️", label: "晴间阵雪", sev: "snow" },
  "125": { icon: "⛈️", label: "晴转雷雨", sev: "rain" },
  "126": { icon: "🌦️", label: "晴转雨", sev: "rain" },
  "127": { icon: "🌦️", label: "晴转雨", sev: "rain" },
  "128": { icon: "🌧️", label: "晴转雨", sev: "rain" },
  "130": { icon: "🌤️", label: "早雾后晴", sev: "clear" },
  "131": { icon: "🌤️", label: "早雾后晴", sev: "clear" },
  "132": { icon: "🌤️", label: "多云转晴", sev: "clear" },
  "140": { icon: "⛈️", label: "晴间雷阵雨", sev: "rain" },
  "160": { icon: "🌨️", label: "晴有时雪", sev: "snow" },
  "170": { icon: "🌨️", label: "晴有时雪", sev: "snow" },
  "181": { icon: "🌨️", label: "晴转雪", sev: "snow" },

  "200": { icon: "☁️", label: "阴天", sev: "cloud" },
  "201": { icon: "⛅", label: "多云间晴", sev: "cloud" },
  "202": { icon: "🌧️", label: "阴有时雨", sev: "rain" },
  "203": { icon: "🌧️", label: "阴有时雨", sev: "rain" },
  "204": { icon: "🌨️", label: "多云有时雪", sev: "snow" },
  "205": { icon: "🌨️", label: "多云有时雪", sev: "snow" },
  "206": { icon: "🌨️", label: "阴有时雨雪", sev: "snow" },
  "207": { icon: "🌨️", label: "阴有时雨雪", sev: "snow" },
  "208": { icon: "⛈️", label: "阴有时雷雨", sev: "rain" },
  "209": { icon: "🌫️", label: "有雾", sev: "cloud" },
  "210": { icon: "⛅", label: "多云转晴", sev: "cloud" },
  "211": { icon: "🌤️", label: "阴转晴", sev: "clear" },
  "212": { icon: "🌧️", label: "阴转雨", sev: "rain" },
  "213": { icon: "🌧️", label: "阴转雨", sev: "rain" },
  "214": { icon: "🌧️", label: "阴转雨", sev: "rain" },
  "215": { icon: "🌨️", label: "阴转雪", sev: "snow" },
  "216": { icon: "🌨️", label: "阴转雪", sev: "snow" },
  "217": { icon: "❄️", label: "阴转雪", sev: "snow" },
  "218": { icon: "🌨️", label: "阴转雨雪", sev: "snow" },
  "219": { icon: "⛈️", label: "阴转雷雨", sev: "rain" },
  "220": { icon: "🌧️", label: "阴有时雨", sev: "rain" },
  "221": { icon: "🌧️", label: "阴有时雨", sev: "rain" },
  "222": { icon: "🌧️", label: "阴转雨", sev: "rain" },
  "223": { icon: "⛅", label: "多云间晴", sev: "cloud" },
  "224": { icon: "🌧️", label: "阴转雨", sev: "rain" },
  "225": { icon: "🌧️", label: "阴转雨", sev: "rain" },
  "226": { icon: "🌧️", label: "阴转雨", sev: "rain" },
  "228": { icon: "🌨️", label: "阴转雪", sev: "snow" },
  "229": { icon: "🌨️", label: "阴转雪", sev: "snow" },
  "230": { icon: "❄️", label: "阴转雪", sev: "snow" },
  "231": { icon: "🌫️", label: "阴有雾", sev: "cloud" },
  "240": { icon: "⛈️", label: "阴有时雷雨", sev: "rain" },
  "250": { icon: "⛈️", label: "阴有时雷雪", sev: "snow" },
  "260": { icon: "🌨️", label: "阴有时雪", sev: "snow" },
  "270": { icon: "🌨️", label: "阴有时雪", sev: "snow" },
  "281": { icon: "🌨️", label: "阴转雪", sev: "snow" },

  "300": { icon: "🌧️", label: "降雨", sev: "rain" },
  "301": { icon: "🌦️", label: "雨间晴", sev: "rain" },
  "302": { icon: "🌧️", label: "雨有时阴", sev: "rain" },
  "303": { icon: "🌨️", label: "雨夹雪", sev: "snow" },
  "304": { icon: "🌨️", label: "雨夹雪", sev: "snow" },
  "306": { icon: "🌧️", label: "大雨", sev: "heavy" },
  "308": { icon: "⛈️", label: "暴风雨", sev: "blizzard" },
  "309": { icon: "🌨️", label: "雨有时雪", sev: "snow" },
  "311": { icon: "🌦️", label: "雨转晴", sev: "rain" },
  "313": { icon: "🌧️", label: "雨转阴", sev: "rain" },
  "314": { icon: "🌨️", label: "雨转雪", sev: "snow" },
  "315": { icon: "🌨️", label: "雨转雪", sev: "snow" },
  "316": { icon: "🌦️", label: "雨雪转晴", sev: "snow" },
  "317": { icon: "🌨️", label: "雨雪转阴", sev: "snow" },
  "320": { icon: "🌦️", label: "雨转晴", sev: "rain" },
  "321": { icon: "🌧️", label: "雨转阴", sev: "rain" },
  "322": { icon: "🌨️", label: "雨夹雪", sev: "snow" },
  "323": { icon: "🌦️", label: "雨转晴", sev: "rain" },
  "324": { icon: "🌦️", label: "雨转晴", sev: "rain" },
  "325": { icon: "🌦️", label: "雨转晴", sev: "rain" },
  "326": { icon: "🌨️", label: "雨转雪", sev: "snow" },
  "327": { icon: "🌨️", label: "雨转雪", sev: "snow" },
  "328": { icon: "🌧️", label: "强降雨", sev: "heavy" },
  "329": { icon: "🌨️", label: "雨夹雪", sev: "snow" },
  "340": { icon: "🌨️", label: "雪或雨", sev: "snow" },
  "350": { icon: "⛈️", label: "雷雨", sev: "heavy" },
  "361": { icon: "🌦️", label: "雪转晴", sev: "snow" },
  "371": { icon: "🌨️", label: "雪转阴", sev: "snow" },

  "400": { icon: "❄️", label: "降雪", sev: "snow" },
  "401": { icon: "🌨️", label: "雪间晴", sev: "snow" },
  "402": { icon: "🌨️", label: "雪有时多云", sev: "snow" },
  "403": { icon: "🌨️", label: "雪有时雨", sev: "snow" },
  "405": { icon: "❄️", label: "大雪", sev: "heavy" },
  "406": { icon: "🌬️", label: "暴风雪", sev: "blizzard" },
  "407": { icon: "🌬️", label: "强暴风雪", sev: "blizzard" },
  "409": { icon: "🌨️", label: "雪有时雨", sev: "snow" },
  "411": { icon: "🌨️", label: "雪转晴", sev: "snow" },
  "413": { icon: "🌨️", label: "雪转阴", sev: "snow" },
  "414": { icon: "🌨️", label: "雪转雨", sev: "snow" },
  "420": { icon: "🌨️", label: "雪转晴", sev: "snow" },
  "421": { icon: "🌨️", label: "雪转阴", sev: "snow" },
  "422": { icon: "🌨️", label: "雪转雨", sev: "snow" },
  "423": { icon: "🌨️", label: "雪转雨", sev: "snow" },
  "425": { icon: "❄️", label: "强降雪", sev: "heavy" },
  "426": { icon: "🌨️", label: "雪转雨夹雪", sev: "snow" },
  "427": { icon: "🌨️", label: "雪转雨夹雪", sev: "snow" },
  "450": { icon: "⛈️", label: "雷雪", sev: "heavy" }
};

function decodeJmaCodeZh(code, snowCm, windMs, gustMs) {
  const key = String(code || "").trim();
  const sn = Number(snowCm) || 0;
  const w = Number(windMs) || 0;
  const g = Number(gustMs) || 0;
  let base = JMA_TELOP_ZH[key];
  if (!base && key.length >= 1) {
    if (key.startsWith("1")) base = { icon: "🌤️", label: "晴间多云", sev: "clear" };
    else if (key.startsWith("2")) base = { icon: "☁️", label: "多云/阴", sev: "cloud" };
    else if (key.startsWith("3")) base = { icon: "🌧️", label: "降雨", sev: "rain" };
    else if (key.startsWith("4")) base = { icon: "❄️", label: "降雪", sev: "snow" };
  }
  if (!base) return null;

  if (base.sev === "snow" || base.sev === "heavy") {
    if ((g >= 17.2 || w >= 10.8) && (sn >= 5 || key === "405" || key === "425")) {
      return { icon: "🌬️", label: "暴风雪", sev: "blizzard" };
    }
    if (sn >= 10 && base.sev !== "heavy") {
      return { icon: "❄️", label: `${base.label}(大雪)`, sev: "heavy" };
    }
  }
  return base;
}

function decodeWmoZh(code, snowCm, windMs, gustMs) {
  const c = Number(code);
  const sn = Number(snowCm) || 0;
  const w = Number(windMs) || 0;
  const g = Number(gustMs) || 0;
  const isSnowCode = [71, 73, 75, 77, 85, 86].includes(c);

  if (isSnowCode || sn >= 1.5) {
    if ((g >= 17.2 || w >= 10.8) && (sn >= 5 || c === 75 || c === 86)) {
      return { icon: "🌬️", label: "暴风雪", sev: "blizzard" };
    }
    if (c === 75 || c === 86 || sn >= 10) {
      return { icon: "❄️", label: "大雪", sev: "heavy" };
    }
    if (c === 73 || sn >= 3) {
      return { icon: "❄️", label: "中雪", sev: "snow" };
    }
    if (c === 85) {
      return { icon: "🌨️", label: "阵雪", sev: "snow" };
    }
    return { icon: "🌨️", label: "小雪", sev: "snow" };
  }

  switch (c) {
    case 0: return { icon: "☀️", label: "晴朗", sev: "clear" };
    case 1: return { icon: "🌤️", label: "大部晴朗", sev: "clear" };
    case 2: return { icon: "⛅", label: "多云", sev: "cloud" };
    case 3: return { icon: "☁️", label: "阴天", sev: "cloud" };
    case 45:
    case 48: return { icon: "🌫️", label: "有雾", sev: "cloud" };
    case 51:
    case 53:
    case 55: return { icon: "🌦️", label: "毛毛雨", sev: "rain" };
    case 56:
    case 57: return { icon: "🌧️", label: "冻雨", sev: "rain" };
    case 61: return { icon: "🌧️", label: "小雨", sev: "rain" };
    case 63: return { icon: "🌧️", label: "中雨", sev: "rain" };
    case 65: return { icon: "🌧️", label: "大雨", sev: "heavy" };
    case 66:
    case 67: return { icon: "🌧️", label: "冻雨", sev: "heavy" };
    case 80:
    case 81:
    case 82: return { icon: "🌦️", label: "阵雨", sev: "rain" };
    case 95: return { icon: "⛈️", label: "雷阵雨", sev: "heavy" };
    case 96:
    case 99: return { icon: "⛈️", label: "雷雨冰雹", sev: "blizzard" };
    default: return { icon: "⛅", label: "多云", sev: "cloud" };
  }
}

function getZhDow(isoDate, idx) {
  if (idx === 0) return "今日";
  if (idx === 1) return "明日";
  const parts = String(isoDate).split("-").map(Number);
  if (parts.length !== 3) return "";
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const names = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  return names[d.getUTCDay()];
}

function parseJmaOfficeForecast(jmaData, city) {
  const byDate = {};
  if (!Array.isArray(jmaData) || !jmaData.length) return byDate;
  const ensure = (dt) => {
    if (!byDate[dt]) byDate[dt] = { jmaCode: null, pop: null, tmax: null, tmin: null };
    return byDate[dt];
  };

  const d0 = jmaData[0];
  if (d0 && Array.isArray(d0.timeSeries)) {
    const tsWx = d0.timeSeries[0];
    if (tsWx && Array.isArray(tsWx.timeDefines) && Array.isArray(tsWx.areas)) {
      const area = tsWx.areas.find(a => a.area && a.area.code === city.jma_d0_area) || tsWx.areas[0];
      if (area && Array.isArray(area.weatherCodes)) {
        tsWx.timeDefines.forEach((td, i) => {
          const dt = String(td).slice(0, 10);
          const code = area.weatherCodes[i];
          if (dt && code) ensure(dt).jmaCode = String(code);
        });
      }
    }
    const tsPop = d0.timeSeries[1];
    if (tsPop && Array.isArray(tsPop.timeDefines) && Array.isArray(tsPop.areas)) {
      const area = tsPop.areas.find(a => a.area && a.area.code === city.jma_d0_area) || tsPop.areas[0];
      if (area && Array.isArray(area.pops)) {
        tsPop.timeDefines.forEach((td, i) => {
          const dt = String(td).slice(0, 10);
          const raw = area.pops[i];
          if (dt && raw !== "" && raw != null && !Number.isNaN(Number(raw))) {
            const val = Number(raw);
            const rec = ensure(dt);
            if (rec.pop == null || val > rec.pop) rec.pop = val;
          }
        });
      }
    }
    const tsTemp = d0.timeSeries[2];
    if (tsTemp && Array.isArray(tsTemp.timeDefines) && Array.isArray(tsTemp.areas)) {
      const area = tsTemp.areas.find(a => a.area && a.area.code === city.jma_temp_area) || tsTemp.areas[0];
      if (area && Array.isArray(area.temps)) {
        const grouped = {};
        tsTemp.timeDefines.forEach((td, i) => {
          const dt = String(td).slice(0, 10);
          const hh = String(td).slice(11, 13);
          const raw = area.temps[i];
          if (dt && raw !== "" && raw != null && !Number.isNaN(Number(raw))) {
            if (!grouped[dt]) grouped[dt] = [];
            grouped[dt].push({ hh, val: Number(raw) });
          }
        });
        Object.entries(grouped).forEach(([dt, items]) => {
          const rec = ensure(dt);
          if (items.length >= 2 && items[0].hh === "00") {
            rec.tmin = items[0].val;
            rec.tmax = items[1].val;
          } else if (items.length >= 1) {
            rec.tmax = Math.max(...items.map(x => x.val));
          }
        });
      }
    }
  }

  const d1 = jmaData[1];
  if (d1 && Array.isArray(d1.timeSeries)) {
    const tsW = d1.timeSeries[0];
    if (tsW && Array.isArray(tsW.timeDefines) && Array.isArray(tsW.areas)) {
      const area = tsW.areas.find(a => a.area && (a.area.code === city.jma_d0_area || a.area.code === city.jma_office)) || tsW.areas[0];
      if (area) {
        tsW.timeDefines.forEach((td, i) => {
          const dt = String(td).slice(0, 10);
          if (!dt) return;
          const rec = ensure(dt);
          if (!rec.jmaCode && area.weatherCodes && area.weatherCodes[i]) {
            rec.jmaCode = String(area.weatherCodes[i]);
          }
          const rawPop = area.pops ? area.pops[i] : "";
          if (rawPop !== "" && rawPop != null && !Number.isNaN(Number(rawPop))) {
            rec.pop = Number(rawPop);
          }
        });
      }
    }
    const tsT = d1.timeSeries[1];
    if (tsT && Array.isArray(tsT.timeDefines) && Array.isArray(tsT.areas)) {
      const area = tsT.areas.find(a => a.area && a.area.code === city.jma_temp_area) || tsT.areas[0];
      if (area) {
        tsT.timeDefines.forEach((td, i) => {
          const dt = String(td).slice(0, 10);
          if (!dt) return;
          const rec = ensure(dt);
          const rawMin = area.tempsMin ? area.tempsMin[i] : "";
          const rawMax = area.tempsMax ? area.tempsMax[i] : "";
          if (rawMin !== "" && rawMin != null && !Number.isNaN(Number(rawMin))) rec.tmin = Number(rawMin);
          if (rawMax !== "" && rawMax != null && !Number.isNaN(Number(rawMax))) rec.tmax = Number(rawMax);
        });
      }
    }
  }
  return byDate;
}

function buildFc7Payload(ecList, jmaOfficialByCity, jst) {
  const cities = {};
  let hasJmaOfficial = false;
  FC7_CITIES.forEach((c, idx) => {
    const ec = ecList[idx] && ecList[idx].daily ? ecList[idx].daily : null;
    const jmaMap = jmaOfficialByCity && jmaOfficialByCity[c.id] ? jmaOfficialByCity[c.id] : {};
    const days = [];
    if (ec && Array.isArray(ec.time)) {
      for (let i = 0; i < Math.min(7, ec.time.length); i++) {
        const dt = ec.time[i];
        const j = jmaMap[dt] || null;
        if (j && j.jmaCode) hasJmaOfficial = true;
        let tmax = (j && j.tmax != null) ? j.tmax : (ec.temperature_2m_max ? ec.temperature_2m_max[i] : null);
        let tmin = (j && j.tmin != null) ? j.tmin : (ec.temperature_2m_min ? ec.temperature_2m_min[i] : null);
        if (tmax != null && tmin != null && tmin > tmax) {
          const tmp = tmax; tmax = tmin; tmin = tmp;
        }
        days.push({
          date: dt,
          tmax,
          tmin,
          jmaCode: j && j.jmaCode ? j.jmaCode : null,
          pop: j && j.pop != null ? j.pop : null,
          wmo: ec.weather_code ? ec.weather_code[i] : null,
          wind: ec.wind_speed_10m_max ? ec.wind_speed_10m_max[i] : null,
          gust: ec.wind_gusts_10m_max ? ec.wind_gusts_10m_max[i] : null,
          snow: ec.snowfall_sum ? ec.snowfall_sum[i] : null,
          src: (j && j.jmaCode) ? "JMA" : "ECMWF"
        });
      }
    }
    cities[c.id] = days;
  });
  return {
    updated_at: `${jst.isoDate} ${jst.hhmm} JST`,
    has_jma_official: hasJmaOfficial,
    cities
  };
}

function render7dForecast() {
  const tabsEl = document.getElementById("fc7-city-tabs");
  const gridEl = document.getElementById("fc7-grid");
  const metaEl = document.getElementById("fc7-meta");
  const tenkiEl = document.getElementById("fc7-tenki-link");
  if (!tabsEl || !gridEl) return;

  const curCity = FC7_CITY_MAP[fc7City] || FC7_CITIES[0];
  if (tenkiEl && curCity && curCity.tenki_url) {
    tenkiEl.href = curCity.tenki_url;
    tenkiEl.textContent = `tenki.jp ${curCity.name} ↗`;
  }

  tabsEl.innerHTML = FC7_CITIES.map(c =>
    `<button class="tab-btn ${fc7City === c.id ? "active" : ""}" type="button" data-city="${c.id}">${c.name}</button>`
  ).join("");
  tabsEl.querySelectorAll("button").forEach(btn => {
    btn.addEventListener("click", () => {
      fc7City = btn.dataset.city;
      render7dForecast();
    });
  });

  if (!FC7_DATA || !FC7_DATA.cities || !FC7_DATA.cities[fc7City] || !FC7_DATA.cities[fc7City].length) {
    gridEl.innerHTML = `<div class="fc7-loading">暂未获取到未来 7 天天气预报，可点击顶部「实时刷新」重试</div>`;
    return;
  }

  const days = FC7_DATA.cities[fc7City];
  if (metaEl) {
    const srcNote = FC7_DATA.has_jma_official
      ? "日本气象厅 (JMA) 官方 7 天预报 + ECMWF 风速"
      : "ECMWF 9km 预报";
    metaEl.textContent = `${srcNote} · ${FC7_DATA.updated_at}`;
  }

  const validMax = days.map(d => d.tmax).filter(v => v != null);
  const validMin = days.map(d => d.tmin).filter(v => v != null);
  const wkHi = validMax.length ? Math.max(...validMax) : 5;
  const wkLo = validMin.length ? Math.min(...validMin) : -10;
  const span = Math.max(1, wkHi - wkLo);

  gridEl.innerHTML = days.map((d, idx) => {
    const wx = (d.jmaCode ? decodeJmaCodeZh(d.jmaCode, d.snow, d.wind, d.gust) : null)
      || decodeWmoZh(d.wmo, d.snow, d.wind, d.gust);
    const md = String(d.date).slice(5).replace("-", "/");
    const dow = getZhDow(d.date, idx);
    const fmtT = (v) => v != null ? (Number.isInteger(v) ? `${v}°` : `${v.toFixed(1)}°`) : "—";
    const hiStr = fmtT(d.tmax);
    const loStr = fmtT(d.tmin);
    const leftPct = d.tmin != null ? Math.max(0, Math.min(92, ((d.tmin - wkLo) / span) * 100)) : 0;
    const widthPct = (d.tmax != null && d.tmin != null)
      ? Math.max(8, Math.min(100 - leftPct, ((d.tmax - d.tmin) / span) * 100))
      : 100;
    const bf = msToBeaufort(d.wind);
    const windStr = d.wind != null ? `💨 ${d.wind.toFixed(1)} m/s${bf != null ? ` (${bf}级)` : ""}` : "风速 —";
    const showGust = d.gust != null && d.gust >= 12.0;
    const gustHigh = d.gust != null && d.gust >= 17.2;
    const gustHtml = showGust
      ? `<span class="fc7-gust ${gustHigh ? "high" : ""}">阵风 ${d.gust.toFixed(1)} m/s</span>`
      : "";
    const popHtml = d.pop != null
      ? `<span class="fc7-pop ${d.pop >= 50 ? "high" : ""}">💧 ${d.pop}%</span>`
      : "";
    const snowHtml = (d.snow != null && d.snow >= 0.5)
      ? `<span class="fc7-snow">❄ ${d.snow.toFixed(1)}cm</span>`
      : "";
    const subRowHtml = (popHtml || snowHtml)
      ? `<div class="fc7-sub-row">${popHtml}${snowHtml}</div>`
      : "";
    const cls = ["fc7-day"];
    if (idx === 0) cls.push("is-today");
    if (wx.sev === "heavy") cls.push("sev-heavy");
    if (wx.sev === "blizzard") cls.push("sev-blizzard");

    return `<div class="${cls.join(" ")}">
      <div class="fc7-date">${md}<span class="fc7-dow">${dow}</span></div>
      <div class="fc7-wx">
        <span class="fc7-icon" aria-hidden="true">${wx.icon}</span>
        <div class="fc7-wx-text">
          <span class="fc7-cond">${wx.label}</span>
          ${subRowHtml}
        </div>
      </div>
      <div class="fc7-temps">
        <div class="fc7-temps-row"><span class="fc7-hi">${hiStr}</span><span class="fc7-lo">${loStr}</span></div>
        <div class="fc7-bar-track" aria-hidden="true"><div class="fc7-bar-fill" style="left:${leftPct.toFixed(1)}%;width:${widthPct.toFixed(1)}%"></div></div>
      </div>
      <div class="fc7-wind">
        <span>${windStr}</span>
        ${gustHtml}
      </div>
    </div>`;
  }).join("");
}

async function load7dForecast(bustCache = false) {
  const gridEl = document.getElementById("fc7-grid");
  if (!bustCache) {
    try {
      const raw = localStorage.getItem(FC7_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.saved_at && (Date.now() - parsed.saved_at) < FC7_CACHE_TTL_MS && parsed.payload && parsed.payload.cities) {
          FC7_DATA = parsed.payload;
          render7dForecast();
          return;
        }
      }
    } catch (_) { /* ignore cache errors */ }
  } else if (gridEl) {
    gridEl.innerHTML = `<div class="fc7-loading">正在刷新日本气象厅官方 7 天预报…</div>`;
  }

  const jst = getJstNow();
  const lats = FC7_CITIES.map(c => c.lat.toFixed(4)).join(",");
  const lons = FC7_CITIES.map(c => c.lon.toFixed(4)).join(",");
  const ecUrl = `https://api.open-meteo.com/v1/ecmwf?latitude=${lats}&longitude=${lons}&daily=temperature_2m_max,temperature_2m_min,weather_code,wind_speed_10m_max,wind_gusts_10m_max,snowfall_sum&forecast_days=7&timezone=Asia/Tokyo&wind_speed_unit=ms`;

  try {
    const [ecRes, ...jmaResults] = await Promise.allSettled([
      fetchJson(ecUrl, 12000),
      ...FC7_CITIES.map(c => fetchJson(`https://www.jma.go.jp/bosai/forecast/data/forecast/${c.jma_office}.json`, 10000))
    ]);
    if (ecRes.status !== "fulfilled") throw new Error("ECMWF 7d fetch failed");
    const ecList = Array.isArray(ecRes.value) ? ecRes.value : [ecRes.value];
    const jmaOfficialByCity = {};
    FC7_CITIES.forEach((c, idx) => {
      const r = jmaResults[idx];
      if (r && r.status === "fulfilled" && Array.isArray(r.value)) {
        jmaOfficialByCity[c.id] = parseJmaOfficeForecast(r.value, c);
      }
    });
    FC7_DATA = buildFc7Payload(ecList, jmaOfficialByCity, jst);
    try {
      localStorage.setItem(FC7_CACHE_KEY, JSON.stringify({ saved_at: Date.now(), payload: FC7_DATA }));
    } catch (_) { /* ignore storage quota */ }
    render7dForecast();
  } catch (err) {
    console.warn("Failed to load 7-day forecast:", err);
    render7dForecast();
  }
}

let lastMob = isMobile();
function init() {
  document.getElementById("theme-toggle").addEventListener("click", () => {
    const cur = document.documentElement.getAttribute("data-theme");
    const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.setAttribute("data-theme", cur ? (cur === "dark" ? "light" : "dark") : (prefersDark ? "light" : "dark"));
    renderAll();
  });
  document.getElementById("refresh-btn").addEventListener("click", () => { liveRefresh(); loadJmaWarnings(true); loadJmaTsunami(true); loadJrStatus(true); load7dForecast(true); });
  document.getElementById("status-pill").addEventListener("click", () => liveRefresh());
  document.getElementById("t-ext-toggle").addEventListener("click", () => {
    tState.showExt = !tState.showExt;
    document.getElementById("t-ext-toggle").classList.toggle("active", tState.showExt);
    drawTemp();
  });
  document.getElementById("s-ext-toggle").addEventListener("click", () => {
    sState.showExt = !sState.showExt;
    document.getElementById("s-ext-toggle").classList.toggle("active", sState.showExt);
    drawSnow();
  });

  window.addEventListener("resize", () => {
    const mob = isMobile();
    if (mob !== lastMob) { lastMob = mob; renderAll(); }
    else { drawTemp(); drawSnow(); }
    setStatus(lastStatus.cls, lastStatus.desktop, lastStatus.mobile);
  });
  new ResizeObserver(() => { drawTemp(); }).observe(document.getElementById("t-wrap"));
  new ResizeObserver(() => { drawSnow(); }).observe(document.getElementById("s-wrap"));

  const jrTabs = document.getElementById("jr-day-tabs");
  if (jrTabs) {
    jrTabs.querySelectorAll("button").forEach(btn => {
      btn.addEventListener("click", () => {
        jrSelectedDay = btn.dataset.day;
        renderJrStatus();
      });
    });
  }

  document.querySelectorAll(".hw-collapsible > .card-head").forEach(head => {
    head.addEventListener("click", (e) => {
      if (e.target.closest("a")) return;
      const otherBtn = e.target.closest("button");
      if (otherBtn && !otherBtn.classList.contains("hw-collapse-btn")) return;
      const card = head.closest(".hw-collapsible");
      if (!card) return;
      const collapsed = card.classList.toggle("is-collapsed");
      const btn = head.querySelector(".hw-collapse-btn");
      if (btn) {
        btn.setAttribute("aria-expanded", String(!collapsed));
        btn.textContent = collapsed ? "展开 ▾" : "收起 ▴";
      }
      if (!collapsed && typeof drawTemp === "function") { drawTemp(); drawSnow(); }
    });
  });

  loadData(false);
  loadJmaWarnings(false);
  loadJmaTsunami(false);
  loadJrStatus(false);
  load7dForecast(false);
}

init();
