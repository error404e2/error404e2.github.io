/* ==================== Japan 2027 On-Trip Mobile Toolkit ==================== */
(function () {
  const JR_TICKETS = [
    { day: "D4 · 1/13 (三)", train: "特急 Hokuto 5（北斗 5 号）", route: "函馆 → 登别", time: "08:56 → 11:28", seats: "6号车 6C / 6D / 7D" },
    { day: "D5 · 1/14 (四)", train: "快速 Airport 63（核对票面 61/63）", route: "南千岁 → 札幌", time: "11:42 → 12:22", seats: "4号车 10D / 11C / 11D" },
    { day: "D8 · 1/17 (日)", train: "特急 Soya（宗谷号）", route: "札幌 → 稚内", time: "07:30 → 12:42", seats: "3号车 8D / 9C / 9D" },
    { day: "D9 · 1/18 (一)", train: "特急 Sarobetsu 4（佐吕别 4 号）", route: "稚内 → 旭川", time: "13:01 → 16:45", seats: "2号车 7D / 8C / 8D" }
  ];

  const FX_CACHE_KEY = "jp_2027_fx_cny_jpy_v2";
  const FX_TTL_MS = 30 * 60 * 1000;
  const FALLBACK_CNY_JPY = 24.11;
  let fxRate = 1 / FALLBACK_CNY_JPY; // fallback JPY -> CNY (aligned with app.js)
  let fxIsLive = false;
  let fxUpdatedTs = 0;
  let fxSource = "";

  function injectStyles() {
    if (document.getElementById("j27-toolkit-style")) return;
    const style = document.createElement("style");
    style.id = "j27-toolkit-style";
    style.textContent = `
      .tk-bar {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin: 12px 0 16px;
        padding: 10px 12px;
        border-radius: 12px;
        background: var(--card, #fff);
        border: 1px solid var(--border, #e2e8f0);
        box-shadow: var(--shadow, 0 2px 10px rgba(15, 23, 42, 0.05));
        align-items: center;
      }
      .tk-btn {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 7px 12px;
        border-radius: 9px;
        border: 1px solid var(--border, #e2e8f0);
        background: var(--tag-bg, #f1f5f9);
        color: var(--text, #1e293b);
        font-size: 0.82rem;
        font-weight: 700;
        cursor: pointer;
        text-decoration: none;
        transition: border-color 0.15s ease, transform 0.12s ease;
      }
      .tk-btn:hover {
        border-color: var(--accent, #2563eb);
        color: var(--accent, #2563eb);
      }
      .tk-btn.is-active {
        background: var(--accent, #2563eb);
        border-color: var(--accent, #2563eb);
        color: #fff;
      }
      .tk-panel {
        display: none;
        margin: -6px 0 16px;
        padding: 14px 16px;
        border-radius: 12px;
        background: var(--card, #fff);
        border: 1px solid var(--border, #e2e8f0);
        box-shadow: 0 8px 24px rgba(15, 23, 42, 0.08);
      }
      .tk-panel.open { display: block; }
      .tk-alert {
        padding: 8px 11px;
        border-radius: 8px;
        background: rgba(220, 38, 38, 0.1);
        border-left: 3.5px solid #dc2626;
        font-size: 0.8rem;
        color: var(--text, #1e293b);
        margin-bottom: 10px;
      }
      .tk-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
      }
      .tk-card {
        padding: 10px 12px;
        border-radius: 10px;
        background: var(--tag-bg, #f1f5f9);
        border: 1px solid var(--border, #e2e8f0);
      }
      .tk-card-title {
        font-weight: 700;
        font-size: 0.86rem;
        color: var(--text, #1e293b);
        margin-bottom: 3px;
      }
      .tk-card-sub {
        font-size: 0.78rem;
        color: var(--muted, #475569);
        line-height: 1.45;
      }
      .tk-seat {
        display: inline-block;
        margin-top: 5px;
        padding: 2px 8px;
        border-radius: 6px;
        background: rgba(37, 99, 235, 0.12);
        color: var(--accent, #2563eb);
        font-weight: 700;
        font-size: 0.78rem;
        font-variant-numeric: tabular-nums;
      }
      .tk-fx-row {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        align-items: center;
      }
      .tk-fx-box {
        display: flex;
        align-items: center;
        gap: 6px;
        background: var(--tag-bg, #f1f5f9);
        border: 1px solid var(--border, #e2e8f0);
        border-radius: 9px;
        padding: 6px 10px;
      }
      .tk-fx-box input {
        width: 110px;
        border: none;
        background: transparent;
        color: var(--text, #1e293b);
        font-size: 1rem;
        font-weight: 700;
        outline: none;
        font-variant-numeric: tabular-nums;
      }
      .tk-quick-pills {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: 8px;
      }
      .tk-pill {
        padding: 3px 9px;
        border-radius: 999px;
        border: 1px solid var(--border, #e2e8f0);
        background: var(--tag-bg, #f1f5f9);
        color: var(--text, #1e293b);
        font-size: 0.74rem;
        cursor: pointer;
      }
      .tk-tel-btn {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 6px 10px;
        border-radius: 8px;
        background: var(--card, #fff);
        border: 1px solid var(--border, #e2e8f0);
        color: var(--text, #1e293b);
        text-decoration: none;
        font-size: 0.8rem;
        font-weight: 700;
      }
      [data-theme="dark"] .tk-panel {
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
      }
      [data-theme="dark"] .tk-btn.is-active {
        background: #2563eb;
        border-color: #2563eb;
        color: #fff;
      }
      [data-theme="dark"] .tk-alert {
        background: rgba(248, 113, 113, 0.14);
        border-left-color: #f87171;
        color: #fecaca;
      }
      [data-theme="dark"] .tk-seat {
        background: rgba(56, 189, 248, 0.16);
        color: #7dd3fc;
      }
      @media (max-width: 680px) {
        .tk-bar {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 7px;
        }
        .tk-btn {
          justify-content: center;
          min-height: 40px;
          padding: 8px 10px;
        }
        .tk-grid { grid-template-columns: 1fr; }
        .tk-fx-row { gap: 8px; }
        .tk-fx-box {
          flex: 1 1 0;
          min-width: 0;
          padding: 8px 10px;
        }
        .tk-fx-box input {
          width: 100%;
          min-width: 0;
        }
        #tk-fx-rate-text { flex-basis: 100%; }
        .tk-pill { min-height: 34px; padding: 5px 11px; }
      }
      @media print {
        .tk-bar, .tk-panel { display: none !important; }
      }
    `;
    document.head.appendChild(style);
  }

  function fmtTimeHm(ts) {
    if (!ts) return "";
    try {
      const d = new Date(ts);
      return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    } catch (_) {
      return "";
    }
  }

  function formatRateText() {
    const val = (fxRate * 100).toFixed(2);
    if (fxIsLive) {
      const hhmm = fmtTimeHm(fxUpdatedTs);
      return `实时汇率：100 JPY ≈ ${val} CNY${hhmm ? `（${hhmm}）` : ""}`;
    }
    return `参考汇率：100 JPY ≈ ${val} CNY`;
  }

  function applyCnyJpyRate(cnyToJpy, isLive, ts, source) {
    if (!cnyToJpy || !Number.isFinite(cnyToJpy) || cnyToJpy <= 0) return;
    fxRate = 1 / cnyToJpy;
    fxIsLive = Boolean(isLive);
    fxUpdatedTs = ts || 0;
    fxSource = source || "";
    const rateEl = document.getElementById("tk-fx-rate-text");
    if (rateEl) {
      rateEl.textContent = formatRateText();
      rateEl.title = fxIsLive
        ? `数据源：${fxSource || "在线汇率"} · 每 30 分钟自动刷新`
        : "当前离线，显示预设参考汇率";
    }
    const jpyIn = document.getElementById("tk-jpy-in");
    if (jpyIn && jpyIn.value) updateFromJpy();
  }

  async function fetchJsonWithTimeout(url, timeoutMs) {
    const hasAbort = typeof AbortController !== "undefined";
    const controller = hasAbort ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const opts = controller ? { cache: "no-store", signal: controller.signal } : { cache: "no-store" };
      const res = await fetch(url, opts);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function syncRate() {
    try {
      const cached = JSON.parse(localStorage.getItem(FX_CACHE_KEY) || "null");
      if (cached && cached.rate && cached.rate > 5 && cached.rate < 100 && (Date.now() - cached.ts) < FX_TTL_MS) {
        applyCnyJpyRate(Number(cached.rate), true, cached.ts, cached.source || "");
        return;
      }
    } catch (_) {}

    const sources = [
      {
        name: "Coinbase",
        get: async () => {
          const data = await fetchJsonWithTimeout("https://api.coinbase.com/v2/exchange-rates?currency=CNY", 4000);
          return data && data.data && data.data.rates && Number(data.data.rates.JPY);
        }
      },
      {
        name: "ExchangeRate-API",
        get: async () => {
          const data = await fetchJsonWithTimeout("https://open.er-api.com/v6/latest/CNY", 6000);
          return data && data.rates && Number(data.rates.JPY);
        }
      },
      {
        name: "ECB",
        get: async () => {
          const data = await fetchJsonWithTimeout("https://api.frankfurter.dev/v1/latest?base=CNY&symbols=JPY", 6000);
          return data && data.rates && Number(data.rates.JPY);
        }
      }
    ];

    for (const src of sources) {
      try {
        const rate = await src.get();
        if (rate && Number.isFinite(rate) && rate > 5 && rate < 100) {
          const ts = Date.now();
          applyCnyJpyRate(rate, true, ts, src.name);
          try {
            localStorage.setItem(FX_CACHE_KEY, JSON.stringify({ rate, ts, source: src.name }));
          } catch (_) {}
          return;
        }
      } catch (_) {}
    }
    applyCnyJpyRate(FALLBACK_CNY_JPY, false, 0, "");
  }

  function updateFromJpy() {
    const jpy = parseFloat(document.getElementById("tk-jpy-in").value);
    const cnyEl = document.getElementById("tk-cny-in");
    const taxEl = document.getElementById("tk-tax-hint");
    const splitEl = document.getElementById("tk-split-hint");
    if (!Number.isFinite(jpy)) {
      cnyEl.value = "";
      if (splitEl) splitEl.textContent = "";
      taxEl.textContent = "满 ¥5,000（不含税）可享免税；2026/11 起实行先含税购买、离境机场核验退税。";
      return;
    }
    const cnyVal = jpy * fxRate;
    cnyEl.value = cnyVal.toFixed(1);
    if (splitEl) {
      const perJpy = Math.round(jpy / 3);
      const perCny = cnyVal / 3;
      splitEl.textContent = `👥 3 人同行均摊：约 ¥${perCny.toFixed(1)} 人民币/人（¥${perJpy.toLocaleString()} JPY/人）`;
    }
    if (jpy >= 5500) {
      const refundJpy = Math.round(jpy / 1.1 * 0.1);
      taxEl.textContent = `约可退 10% 消费税 ¥${refundJpy.toLocaleString()}（≈ ¥${(refundJpy * fxRate).toFixed(1)} 人民币），离境前在机场办理核验退税。`;
    } else {
      taxEl.textContent = "未满 ¥5,500（含税约 ¥5,000 免税门槛）；便利店/餐饮通常不适用免税。";
    }
  }

  function updateFromCny() {
    const cny = parseFloat(document.getElementById("tk-cny-in").value);
    const jpyEl = document.getElementById("tk-jpy-in");
    if (!Number.isFinite(cny)) {
      jpyEl.value = "";
      return;
    }
    jpyEl.value = Math.round(cny / fxRate);
    updateFromJpy();
  }

  function mount() {
    const overview = document.getElementById("overview");
    if (!overview || document.getElementById("j27-tk-bar")) return;
    injectStyles();

    const bar = document.createElement("div");
    bar.id = "j27-tk-bar";
    bar.className = "tk-bar";
    bar.innerHTML = `
      <button class="tk-btn" type="button" data-tk="tickets">🎫 JR 车票夹 (4)</button>
      <button class="tk-btn" type="button" data-tk="fx">🧮 日元换算</button>
      <button class="tk-btn" type="button" data-tk="sos">🆘 应急与停运预案</button>
    `;

    const panel = document.createElement("div");
    panel.id = "j27-tk-panel";
    panel.className = "tk-panel";

    overview.parentNode.insertBefore(bar, overview);
    overview.parentNode.insertBefore(panel, overview);

    let activeTab = "";
    function renderPanel(tab) {
      if (activeTab === tab) {
        activeTab = "";
        panel.classList.remove("open");
        bar.querySelectorAll("[data-tk]").forEach((b) => b.classList.remove("is-active"));
        return;
      }
      activeTab = tab;
      bar.querySelectorAll("[data-tk]").forEach((b) => b.classList.toggle("is-active", b.dataset.tk === tab));
      panel.classList.add("open");

      if (tab === "tickets") {
        panel.innerHTML = `
          <div class="tk-alert"><strong>取票红线提醒：</strong>4 趟指定席均通过 JR-EAST 用 JR Pass 预约（大人 3 人 · ¥0），<strong>须于乘车前一日 21:00 前领取实体票</strong>（否则自动取消）。建议 <strong>1/12 在函馆站（10:00–18:00）一次兑券并领齐全部 4 张实体票</strong>。</div>
          <div class="tk-grid">
            ${JR_TICKETS.map((t) => `
              <div class="tk-card">
                <div class="tk-card-title">${t.day} · ${t.route}</div>
                <div class="tk-card-sub">${t.train}<br/>发到时间：<strong>${t.time}</strong></div>
                <span class="tk-seat">${t.seats}</span>
              </div>
            `).join("")}
          </div>
        `;
      } else if (tab === "fx") {
        panel.innerHTML = `
          <div class="tk-fx-row">
            <div class="tk-fx-box">
              <span style="font-weight:700;font-size:0.85rem;">JPY ¥</span>
              <input id="tk-jpy-in" type="number" inputmode="decimal" placeholder="10000" value="5500" />
            </div>
            <span style="font-weight:700;">⇄</span>
            <div class="tk-fx-box">
              <span style="font-weight:700;font-size:0.85rem;">CNY ¥</span>
              <input id="tk-cny-in" type="number" inputmode="decimal" placeholder="0" />
            </div>
            <span id="tk-fx-rate-text" style="font-size:0.78rem;color:var(--muted,#64748b);"${fxSource ? ` title="数据源：${fxSource} · 每 30 分钟自动刷新"` : ""}>${formatRateText()}</span>
          </div>
          <div class="tk-quick-pills">
            ${[1000, 3000, 5500, 10000, 20000, 50000].map((v) => `<button class="tk-pill" type="button" data-jpy="${v}">¥${v.toLocaleString()}</button>`).join("")}
          </div>
          <div id="tk-split-hint" style="font-size:0.78rem;font-weight:600;color:var(--accent,#2563eb);margin-top:8px;"></div>
          <div id="tk-tax-hint" style="font-size:0.76rem;color:var(--muted,#475569);margin-top:6px;"></div>
        `;
        document.getElementById("tk-jpy-in").addEventListener("input", updateFromJpy);
        document.getElementById("tk-cny-in").addEventListener("input", updateFromCny);
        panel.querySelectorAll("[data-jpy]").forEach((b) => {
          b.addEventListener("click", () => {
            document.getElementById("tk-jpy-in").value = b.dataset.jpy;
            updateFromJpy();
          });
        });
        updateFromJpy();
      } else if (tab === "sos") {
        panel.innerHTML = `
          <div class="tk-grid">
            <div class="tk-card">
              <div class="tk-card-title">📞 日本应急与领保一键拨号（离线可用）</div>
              <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">
                <a class="tk-tel-btn" href="tel:110">🚓 报警 110</a>
                <a class="tk-tel-btn" href="tel:119">🚑 急救/火警 119</a>
                <a class="tk-tel-btn" href="tel:05038162787">🗣️ JNTO 24h中文热线 050-3816-2787</a>
                <a class="tk-tel-btn" href="tel:+81115135335">🏛️ 驻札幌总领馆领保 +81-11-513-5335</a>
                <a class="tk-tel-btn" href="tel:+861012308">🌐 外交部全球领保 +86-10-12308</a>
              </div>
            </div>
            <div class="tk-card">
              <div class="tk-card-title">❄️ D8/D9 宗谷线暴雪停运 Plan B</div>
              <div class="tk-card-sub">
                1. <strong>1/16 晚 & 1/17 06:00</strong> 先看天气看板的 JR 运行状态。<br/>
                2. 若 07:30 宗谷号停运：第一时间联系稚内酒店说明不可抗力取消，改留札幌或直接 JR 去旭川。<br/>
                3. 若在稚内遇 1/18 佐吕别 4 号停运：凭 JR 停运证明到稚内站窗口改签，或改乘宗谷巴士高速「わっかない号」南下札幌/旭川。
              </div>
            </div>
            <div class="tk-card" style="grid-column: 1 / -1;">
              <div class="tk-card-title">🌊 海啸紧急避难 · 最快找避难所（一键直达 + 离线撤离方向）</div>
              <div style="display:flex;flex-wrap:wrap;gap:6px;margin:8px 0;">
                <a class="tk-tel-btn" href="https://www.google.com/maps/search/?api=1&query=%E6%B4%A5%E6%B3%A2%E9%81%BF%E9%9B%A3%E5%A0%B4%E6%89%80" target="_blank" rel="noopener noreferrer">📍 谷歌地图搜最近避难所 ↗</a>
                <a class="tk-tel-btn" href="https://disaportal.gsi.go.jp/maps/" target="_blank" rel="noopener noreferrer">🗺️ 国土地理院海啸图 ↗</a>
                <a class="tk-tel-btn" href="https://www.jma.go.jp/bosai/map.html#contents=tsunami" target="_blank" rel="noopener noreferrer">🌊 JMA 海啸实况 ↗</a>
              </div>
              <div class="tk-card-sub">
                <strong>黄金原则</strong>：强震或海啸警报立刻徒步往高处或绿白「津波避難場所/ビル」标志跑，进 RC 建筑 3F 以上；勿开车、勿在第一波后返回。<br/>
                • <strong>函馆（站前/朝市/金森）</strong>：往南/西南跑上元町坡道、函馆山山麓高地，或入高层 RC 酒店 3F+。<br/>
                • <strong>竹浦/白老（MUROYA HOUSE 靠海）</strong>：切勿往海边！立刻向北（内陆山侧，跨过国道36号与JR线）撤往高台。<br/>
                • <strong>稚内（斯菲尔/防波堤/宗谷岬）</strong>：斯菲尔高层可垂直避难；室外往西上稚内公园高台（海拔50m+）；宗谷岬直接上宗谷丘陵高台。<br/>
                • <strong>小樽（运河/堺町通）</strong>：立刻向西（JR小樽站/手宫山坡方向）往高坡撤离。
              </div>
            </div>
          </div>
        `;
      }
    }

    bar.querySelectorAll("[data-tk]").forEach((btn) => {
      btn.addEventListener("click", () => renderPanel(btn.dataset.tk));
    });
    window.addEventListener("jp2027:fx-updated", (e) => {
      if (e && e.detail && e.detail.rate) {
        applyCnyJpyRate(e.detail.rate, e.detail.isLive, e.detail.ts, e.detail.source);
      }
    });
    if (window.__JP2027_FX__ && window.__JP2027_FX__.rate) {
      const fx = window.__JP2027_FX__;
      applyCnyJpyRate(fx.rate, fx.isLive, fx.ts, fx.source);
    } else {
      syncRate();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
  } else {
    mount();
  }
})();
