/* ==================== Japan 2027 On-Trip Mobile Toolkit ==================== */
(function () {
  const HOTELS = [
    {
      dates: "1/10–1/11 (D1 · 1晚)",
      city: "东京 · 大森",
      name: "Tmark City Hotel Tokyo Omori",
      jpName: "ティーマークシティホテル東京大森",
      address: "〒143-0016 東京都大田区大森北1-28-8",
      note: "大件行李已存羽田机场，轻装入住",
      map: "https://www.google.com/maps/search/?api=1&query=Tmark+City+Hotel+Tokyo+Omori"
    },
    {
      dates: "1/11–1/13 (D2–D3 · 2晚)",
      city: "函馆",
      name: "HOTEL MYSTAYS Hakodate Station",
      jpName: "ホテルマイステイズ函館駅前",
      address: "〒040-0063 北海道函館市若松町20-7",
      note: "JR 函馆站旁；1/12 记得在函馆站兑 JR 7 日券并领齐 4 段指定席实体票",
      map: "https://www.google.com/maps/search/?api=1&query=HOTEL+MYSTAYS+Hakodate+Station"
    },
    {
      dates: "1/13–1/14 (D4 · 1晚)",
      city: "登别 / 白老竹浦",
      name: "MUROYA HOUSE（竹浦民宿）",
      jpName: "MUROYA HOUSE（ムロヤハウス）",
      address: "〒059-0642 北海道白老郡白老町字竹浦198-332",
      note: "JR 竹浦站步行约 3 分钟；房东同住型，12:25 提前放箱需提前联系",
      map: "https://www.google.com/maps/search/?api=1&query=%E5%8C%97%E6%B5%B7%E9%81%93%E7%99%BD%E8%80%81%E7%94%BA%E5%AD%97%E7%AB%B9%E6%B5%A6198-332"
    },
    {
      dates: "1/14–1/17 (D5–D7 · 3晚)",
      city: "札幌",
      name: "カサオリエンタル（札幌民宿）",
      jpName: "カサオリエンタル",
      address: "〒064-0805 北海道札幌市中央区南5条西12丁目1297-20",
      note: "近西11丁目/薄野一带；1/16 晚早睡备战次日 07:30 宗谷号",
      map: "https://www.google.com/maps/search/?api=1&query=%E5%8C%97%E6%B5%B7%E9%81%93%E6%9C%AD%E5%B9%8C%E5%B8%82%E4%B8%AD%E5%A4%AE%E5%8C%BA%E5%8D%975%E6%9D%A1%E8%A5%BF12%E4%B8%81%E7%9B%AE1297-20"
    },
    {
      dates: "1/17–1/18 (D8 · 1晚)",
      city: "稚内",
      name: "Surfeel Hotel Wakkanai（稚内斯菲尔酒店）",
      jpName: "サフィールホテル稚内",
      address: "〒097-0023 北海道稚内市開運1丁目2-2",
      note: "JR 稚内站步行约 3 分钟，紧邻北防波堤穹顶",
      map: "https://www.google.com/maps/search/?api=1&query=Surfeel+Hotel+Wakkanai"
    },
    {
      dates: "1/18–1/20 (D9–D10 · 2晚)",
      city: "旭川",
      name: "Hotel Crescent Asahikawa",
      jpName: "ホテルクレッセント旭川",
      address: "〒070-0035 北海道旭川市5条通8丁目",
      note: "三人间禁烟；1/16 00:00 前免费取消",
      map: "https://www.google.com/maps/search/?api=1&query=Hotel+Crescent+Asahikawa"
    },
    {
      dates: "1/20–1/21 (D11 · 1晚)",
      city: "东京 · 蒲田",
      name: "Chisun Hotel Kamata（蒲田知乡酒店）",
      jpName: "チサンホテル蒲田",
      address: "〒144-0051 東京都大田区西蒲田8-20-11",
      note: "需完成邮件线上预登记；1/21 早建议打车或京急线去羽田 T2",
      map: "https://www.google.com/maps/search/?api=1&query=Chisun+Hotel+Kamata"
    }
  ];

  const JR_TICKETS = [
    { day: "D4 · 1/13 (三)", train: "特急 Hokuto 5（北斗 5 号）", route: "函馆 → 登别", time: "08:56 → 11:28", seats: "6号车 6C / 6D / 7D" },
    { day: "D5 · 1/14 (四)", train: "快速 Airport 63（核对票面 61/63）", route: "南千岁 → 札幌", time: "11:42 → 12:22", seats: "4号车 10D / 11C / 11D" },
    { day: "D8 · 1/17 (日)", train: "特急 Soya（宗谷号）", route: "札幌 → 稚内", time: "07:30 → 12:42", seats: "3号车 8D / 9C / 9D" },
    { day: "D9 · 1/18 (一)", train: "特急 Sarobetsu 4（佐吕别 4 号）", route: "稚内 → 旭川", time: "13:01 → 16:45", seats: "2号车 7D / 8C / 8D" }
  ];

  const PHRASE_CARDS = [
    {
      tag: "1/12 函馆站 JR 窗口出示",
      title: "兑换 JR 7 日券 + 一次领齐 4 段指定席实体票",
      jpTitle: "JR北海道レールパス引換・指定席発券のお願い",
      jpBody: "大人3名分の「JR北海道レールパス（7日間）」を引き換えたいです。\n利用開始日は【2027年1月13日】からお願いします。\nあわせて、予約済みの指定席4本（大人3名）のきっぷをまとめて発券してください：\n① 1/13 北斗5号（函館→登別 08:56発）\n② 1/14 快速エアポート63号（南千歳→札幌 11:42発）\n③ 1/17 宗谷（札幌→稚内 07:30発）\n④ 1/18 サロベツ4号（稚内→旭川 13:01発）",
      note: "提示：函馆站窗口 10:00–18:00，请一并递交 3 人护照、兑换券与预约确认号。"
    },
    {
      tag: "1/13 竹浦民宿 & 各酒店",
      title: "提前放箱 / 退房寄存行李（3 人）",
      jpTitle: "荷物のお預かりをお願いできますか？",
      jpBody: "こんにちは。本日（または先日）宿泊する（した）者です。\nチェックイン前（またはチェックアウト後）に、スーツケース（大人3名分）を一時的に預かっていただけますでしょうか？\n夕方（または後ほど）取りに戻ります。よろしくお願いいたします。",
      note: "适用：竹浦 MUROYA HOUSE 提前放箱、稚内/札幌/蒲田酒店寄存。"
    },
    {
      tag: "餐厅 · 商店 · 药妆",
      title: "3 人用餐 / 刷卡 / 免税沟通",
      jpTitle: "お食事・お会計・免税のご案内",
      jpBody: "【用餐】大人3名です。空いているお席はありますか？\n【支付】クレジットカード（またはタッチ決済）は使えますか？\n【免税】免税手続きをお願いしたいです。パスポートはこちらです。",
      note: "提示：2026/11 起日本免税改为先付含税全款，离境前在机场核验退税。"
    },
    {
      tag: "D8/D9 宗谷线暴雪备选",
      title: "停运证明 / 改签咨询（JR 窗口）",
      jpTitle: "運休・遅延および振替輸送のご相談",
      jpBody: "すみません。私たちが乗る予定の特急列車は、現在正常に運行していますか？\nもし運休・大幅な遅延になっている場合：\n① 運休証明書（または遅延証明書）をいただけますか？\n② 旭川／札幌方面へ向かう振替輸送や、乗れる次の列車を教えていただけますか？",
      note: "提示：宗谷线停运时凭停运证明向窗口咨询改签，或改搭宗谷巴士高速「わっかない号」。"
    }
  ];

  const FX_CACHE_KEY = "jp_2027_fx_cny_jpy_v2";
  const FX_TTL_MS = 30 * 60 * 1000;
  const FALLBACK_CNY_JPY = 24.11;
  let fxRate = 1 / FALLBACK_CNY_JPY; // fallback JPY -> CNY (aligned with app.js)
  let fxIsLive = false;
  let fxUpdatedTs = 0;
  let fxSource = "";
  let hotelIdx = 0;
  let phraseIdx = 0;
  let modalMode = "hotel";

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
      /* Fullscreen Driver Address Modal */
      .tk-modal {
        position: fixed;
        inset: 0;
        z-index: 1200;
        display: none;
        align-items: center;
        justify-content: center;
        padding: 16px;
        background: rgba(2, 6, 23, 0.86);
        backdrop-filter: blur(6px);
      }
      .tk-modal.open { display: flex; }
      .tk-modal-box {
        width: 100%;
        max-width: 640px;
        background: var(--card, #fff);
        color: var(--text, #1e293b);
        border: 1px solid var(--border, #e2e8f0);
        border-radius: 16px;
        padding: 18px 20px;
        max-height: 90dvh;
        overflow-y: auto;
        box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45);
      }
      .tk-weather-link {
        margin-left: auto;
      }
      .tk-driver-jp {
        font-size: 1.45rem;
        font-weight: 800;
        line-height: 1.35;
        margin: 8px 0 6px;
        word-break: break-all;
      }
      .tk-driver-addr {
        font-size: 1.15rem;
        font-weight: 700;
        padding: 12px 14px;
        border-radius: 10px;
        background: var(--tag-bg, #f1f5f9);
        border: 2px dashed var(--accent, #2563eb);
        margin: 10px 0;
        line-height: 1.45;
      }
      .tk-modal-foot {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        justify-content: space-between;
        align-items: center;
        margin-top: 14px;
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
      [data-theme="dark"] .tk-driver-addr {
        background: #0f172a;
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
        .tk-weather-link {
          margin-left: 0;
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
        .tk-driver-jp { font-size: 1.25rem; }
        .tk-driver-addr { font-size: 1.02rem; }
      }
      @media print {
        .tk-bar, .tk-panel, .tk-modal { display: none !important; }
      }
    `;
    document.head.appendChild(style);
  }

  function ensureModal() {
    let modal = document.getElementById("tk-driver-modal");
    if (modal) return modal;
    modal = document.createElement("div");
    modal.id = "tk-driver-modal";
    modal.className = "tk-modal";
    modal.innerHTML = `
      <div class="tk-modal-box" role="dialog" aria-modal="true" aria-label="日文大字沟通卡">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <span id="tk-m-dates" style="font-size:0.82rem;font-weight:700;color:var(--accent,#2563eb);"></span>
          <button id="tk-m-close" class="tk-btn" type="button">✕ 关闭</button>
        </div>
        <div id="tk-m-sub" style="font-size:0.78rem;color:var(--muted,#64748b);margin-top:4px;">運転手さんへ（请给司机或前台出示此页）</div>
        <div id="tk-m-jp" class="tk-driver-jp"></div>
        <div id="tk-m-en" style="font-size:0.9rem;color:var(--muted,#64748b);"></div>
        <div id="tk-m-addr" class="tk-driver-addr"></div>
        <div id="tk-m-note" style="font-size:0.8rem;color:var(--muted,#475569);"></div>
        <div class="tk-modal-foot">
          <div style="display:flex;gap:6px;">
            <button id="tk-m-prev" class="tk-btn" type="button">← 上一家</button>
            <button id="tk-m-next" class="tk-btn" type="button">下一家 →</button>
          </div>
          <a id="tk-m-map" class="tk-btn is-active" href="#" target="_blank" rel="noopener noreferrer">📍 谷歌地图导航 ↗</a>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    const stepModal = (delta) => {
      if (modalMode === "phrase") {
        phraseIdx = (phraseIdx + delta + PHRASE_CARDS.length) % PHRASE_CARDS.length;
        renderPhraseModal();
      } else {
        hotelIdx = (hotelIdx + delta + HOTELS.length) % HOTELS.length;
        renderHotelModal();
      }
    };
    modal.addEventListener("click", (e) => { if (e.target === modal) modal.classList.remove("open"); });
    document.getElementById("tk-m-close").addEventListener("click", () => modal.classList.remove("open"));
    document.getElementById("tk-m-prev").addEventListener("click", () => stepModal(-1));
    document.getElementById("tk-m-next").addEventListener("click", () => stepModal(1));
    document.addEventListener("keydown", (e) => {
      if (!modal.classList.contains("open")) return;
      if (e.key === "Escape") {
        modal.classList.remove("open");
      } else if (e.key === "ArrowLeft") {
        stepModal(-1);
      } else if (e.key === "ArrowRight") {
        stepModal(1);
      }
    });
    return modal;
  }

  function renderHotelModal() {
    modalMode = "hotel";
    const h = HOTELS[hotelIdx];
    if (!h) return;
    document.getElementById("tk-m-dates").textContent = `${h.dates} · ${h.city}（${hotelIdx + 1}/${HOTELS.length}）`;
    document.getElementById("tk-m-sub").textContent = "運転手さんへ（请给司机或前台出示此页）";
    document.getElementById("tk-m-jp").textContent = h.jpName;
    document.getElementById("tk-m-en").textContent = h.name;
    const addrEl = document.getElementById("tk-m-addr");
    addrEl.style.whiteSpace = "normal";
    addrEl.style.fontSize = "";
    addrEl.textContent = h.address;
    document.getElementById("tk-m-note").textContent = `备注：${h.note}`;
    document.getElementById("tk-m-prev").textContent = "← 上一家";
    document.getElementById("tk-m-next").textContent = "下一家 →";
    const mapEl = document.getElementById("tk-m-map");
    mapEl.href = h.map;
    mapEl.style.display = "";
  }

  function renderPhraseModal() {
    modalMode = "phrase";
    const p = PHRASE_CARDS[phraseIdx];
    if (!p) return;
    document.getElementById("tk-m-dates").textContent = `${p.tag}（${phraseIdx + 1}/${PHRASE_CARDS.length}）`;
    document.getElementById("tk-m-sub").textContent = "スタッフの方へ（请直接向窗口/店员出示此页）";
    document.getElementById("tk-m-jp").textContent = p.jpTitle;
    document.getElementById("tk-m-en").textContent = p.title;
    const addrEl = document.getElementById("tk-m-addr");
    addrEl.style.whiteSpace = "pre-line";
    addrEl.style.fontSize = "1.02rem";
    addrEl.textContent = p.jpBody;
    document.getElementById("tk-m-note").textContent = p.note;
    document.getElementById("tk-m-prev").textContent = "← 上一张";
    document.getElementById("tk-m-next").textContent = "下一张 →";
    document.getElementById("tk-m-map").style.display = "none";
  }

  function openHotelModal(idx) {
    hotelIdx = idx;
    const modal = ensureModal();
    renderHotelModal();
    modal.classList.add("open");
  }

  function openPhraseModal(idx) {
    phraseIdx = idx;
    const modal = ensureModal();
    renderPhraseModal();
    modal.classList.add("open");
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
      <button class="tk-btn" type="button" data-tk="hotels">🏨 住宿大字卡 (7)</button>
      <button class="tk-btn" type="button" data-tk="phrases">🗣️ 日语沟通卡 (4)</button>
      <button class="tk-btn" type="button" data-tk="tickets">🎫 JR 车票夹 (4)</button>
      <button class="tk-btn" type="button" data-tk="fx">🧮 日元换算</button>
      <button class="tk-btn" type="button" data-tk="sos">🆘 应急与停运预案</button>
      <a class="tk-btn tk-weather-link" href="../hokkaido-weather/">❄️ 北海道天气看板 ↗</a>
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

      if (tab === "hotels") {
        panel.innerHTML = `
          <div style="font-size:0.8rem;color:var(--muted,#64748b);margin-bottom:8px;">点击任意住宿即可弹出<strong>全屏日文大字地址卡</strong>，打车或问路时直接给司机/前台看：</div>
          <div class="tk-grid">
            ${HOTELS.map((h, i) => `
              <div class="tk-card" style="cursor:pointer;" data-hotel-idx="${i}">
                <div class="tk-card-title">${h.city} · ${h.name}</div>
                <div class="tk-card-sub">${h.dates}<br/>${h.address}</div>
                <div style="margin-top:6px;display:flex;gap:8px;align-items:center;">
                  <span style="font-size:0.75rem;font-weight:700;color:var(--accent,#2563eb);">🔍 放大给司机看</span>
                  <a href="${h.map}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" style="font-size:0.75rem;color:var(--muted,#64748b);text-decoration:none;">📍 导航 ↗</a>
                </div>
              </div>
            `).join("")}
          </div>
        `;
        panel.querySelectorAll("[data-hotel-idx]").forEach((el) => {
          el.addEventListener("click", () => openHotelModal(Number(el.dataset.hotelIdx)));
        });
      } else if (tab === "phrases") {
        panel.innerHTML = `
          <div style="font-size:0.8rem;color:var(--muted,#64748b);margin-bottom:8px;">点击任意场景即可弹出<strong>全屏日文沟通卡</strong>，直接递给 JR 窗口、酒店前台或店员看：</div>
          <div class="tk-grid">
            ${PHRASE_CARDS.map((p, i) => `
              <div class="tk-card" style="cursor:pointer;" data-phrase-idx="${i}">
                <div class="tk-card-title">${p.title}</div>
                <div class="tk-card-sub">${p.tag}<br/>${p.jpTitle}</div>
                <div style="margin-top:6px;font-size:0.75rem;font-weight:700;color:var(--accent,#2563eb);">🔍 全屏出示给对方</div>
              </div>
            `).join("")}
          </div>
        `;
        panel.querySelectorAll("[data-phrase-idx]").forEach((el) => {
          el.addEventListener("click", () => openPhraseModal(Number(el.dataset.phraseIdx)));
        });
      } else if (tab === "tickets") {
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
