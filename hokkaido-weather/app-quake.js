/* ==================== JMA Real-Time Earthquake Feed (Hokkaido + Japan) ==================== */
(function () {
  const JMA_QUAKE_LIST = "https://www.jma.go.jp/bosai/quake/data/list.json";
  const JMA_QUAKE_PAGE = "https://www.jma.go.jp/bosai/map.html#contents=hypo";
  const AUTO_MS = 60 * 1000;
  const HK_NAME_RE = /北海道|十勝|釧路|根室|網走|宗谷|留萌|上川|空知|石狩|後志|胆振|日高|渡島|檜山|浦河|千島|オホーツク|津軽海峡/;
  const SHINDO_RANK = { "1": 1, "2": 2, "3": 3, "4": 4, "5-": 5, "5+": 6, "6-": 7, "6+": 8, "7": 9 };
  let quakeUserExpanded = false;

  function injectStyles() {
    if (document.getElementById("jma-quake-style")) return;
    const style = document.createElement("style");
    style.id = "jma-quake-style";
    style.textContent = `
      .quake-list {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: 2px;
      }
      .quake-chip {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 3px 8px;
        border-radius: 7px;
        background: var(--card);
        border: 1px solid var(--border);
        font-size: 0.74rem;
        color: var(--fg);
        line-height: 1.35;
      }
      .quake-chip.is-hk {
        border-color: color-mix(in srgb, var(--accent) 45%, var(--border));
      }
      .quake-shindo {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 32px;
        padding: 1px 6px;
        border-radius: 5px;
        font-weight: 700;
        font-size: 0.7rem;
        font-variant-numeric: tabular-nums;
        color: #fff;
        background: #64748b;
      }
      .quake-shindo.s-1, .quake-shindo.s-2 { background: #0284c7; }
      .quake-shindo.s-3 { background: #0d9488; }
      .quake-shindo.s-4 { background: #d97706; }
      .quake-shindo.s-5 { background: #dc2626; }
      .quake-shindo.s-6, .quake-shindo.s-7 { background: #7e22ce; }
      .quake-meta {
        color: var(--muted);
        font-size: 0.72rem;
      }
      .quake-hk-tag {
        padding: 1px 5px;
        border-radius: 4px;
        font-size: 0.68rem;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        background: color-mix(in srgb, var(--accent) 16%, transparent);
        color: var(--accent);
      }
      .quake-note {
        font-size: 0.7rem;
        color: var(--muted);
        margin-top: 1px;
      }
    `;
    document.head.appendChild(style);
  }

  function escHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function normalizeShindoRaw(s) {
    if (s == null) return "";
    const map = {
      "１": "1", "２": "2", "３": "3", "４": "4", "５": "5", "６": "6", "７": "7",
      "一": "1", "二": "2", "三": "3", "四": "4", "五": "5", "六": "6", "七": "7"
    };
    return String(s).trim().replace(/[１-７一二三四五六七]/g, (ch) => map[ch] || ch);
  }

  function formatShindo(s) {
    const norm = normalizeShindoRaw(s);
    if (!norm) return "未知";
    return norm.replace("-", "弱").replace("+", "強");
  }

  function shindoClass(s) {
    const r = SHINDO_RANK[normalizeShindoRaw(s)] || 0;
    if (r >= 9) return "s-7";
    if (r >= 7) return "s-6";
    if (r >= 5) return "s-5";
    if (r === 4) return "s-4";
    if (r === 3) return "s-3";
    if (r >= 1) return "s-2";
    return "";
  }

  function parseDepth(cod) {
    const m = String(cod || "").match(/([+-][\d.]+)([+-][\d.]+)([+-]\d+)?/);
    if (!m || !m[3]) return "";
    const km = Math.abs(parseInt(m[3], 10)) / 1000;
    if (!Number.isFinite(km)) return "";
    return km === 0 ? "极浅" : `${Math.round(km)}km`;
  }

  function formatJstTime(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    try {
      const parts = new Intl.DateTimeFormat("zh-CN", {
        timeZone: "Asia/Tokyo",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
      }).formatToParts(d);
      const get = (t) => (parts.find((p) => p.type === t) || {}).value || "";
      return `${get("month")}/${get("day")} ${get("hour")}:${get("minute")}`;
    } catch (_) {
      return iso.slice(5, 16).replace("T", " ");
    }
  }

  function formatAgo(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const diffMin = Math.max(0, Math.floor((Date.now() - d.getTime()) / 60000));
    if (diffMin < 2) return "刚刚";
    if (diffMin < 60) return `${diffMin}分钟前`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}小时前`;
    return `${Math.floor(diffHr / 24)}天前`;
  }

  function dedupeQuakes(list) {
    const map = new Map();
    for (const item of list) {
      if (!item || !item.eid) continue;
      const prev = map.get(item.eid);
      if (!prev) {
        map.set(item.eid, Object.assign({}, item));
      } else {
        if (!prev.anm && item.anm) prev.anm = item.anm;
        if (!prev.mag && item.mag) prev.mag = item.mag;
        if (!prev.maxi && item.maxi) prev.maxi = item.maxi;
        if (!prev.cod && item.cod) prev.cod = item.cod;
        if ((!Array.isArray(prev.int) || prev.int.length === 0) && Array.isArray(item.int) && item.int.length > 0) {
          prev.int = item.int;
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      const ta = new Date(a.at || a.rdt || 0).getTime();
      const tb = new Date(b.at || b.rdt || 0).getTime();
      return tb - ta;
    });
  }

  function getHokkaidoInfo(q) {
    const hkInt = Array.isArray(q.int) ? q.int.find((x) => String(x.code) === "01") : null;
    const isHkArea = HK_NAME_RE.test(q.anm || "");
    return {
      affectsHk: Boolean(hkInt || isHkArea),
      hkMaxi: hkInt ? hkInt.maxi : (isHkArea ? q.maxi : null)
    };
  }

  function renderChip(q, isHkBadge) {
    const hk = getHokkaidoInfo(q);
    const displayMaxi = (isHkBadge && hk.hkMaxi) ? hk.hkMaxi : q.maxi;
    const shindoText = formatShindo(displayMaxi);
    const depth = parseDepth(q.cod);
    const magText = q.mag ? `M${q.mag}` : "";
    const timeText = formatJstTime(q.at || q.rdt);
    const ago = formatAgo(q.at || q.rdt);
    const detail = [magText, depth].filter(Boolean).join(" · ");
    return `
      <span class="quake-chip${hk.affectsHk ? " is-hk" : ""}" title="${escHtml(q.ttl || "地震情报")} · ${escHtml(timeText)} JST">
        <span class="quake-shindo ${shindoClass(displayMaxi)}" translate="no">震度 ${escHtml(shindoText)}</span>
        ${hk.affectsHk ? `<span class="quake-hk-tag" translate="no">北海道${hk.hkMaxi ? ` ${escHtml(formatShindo(hk.hkMaxi))}` : ""}</span>` : ""}
        <strong>${escHtml(q.anm || "震源调查中")}</strong>
        ${detail ? `<span class="quake-meta" translate="no">${escHtml(detail)}</span>` : ""}
        <span class="quake-meta" translate="no">${escHtml(timeText)} (${escHtml(ago)})</span>
      </span>
    `;
  }

  function renderQuakeBar(quakes) {
    const bar = document.getElementById("jma-quake-bar");
    if (!bar) return;

    const now = Date.now();
    const DAY_MS = 24 * 3600 * 1000;
    const hkQuakes = quakes.filter((q) => getHokkaidoInfo(q).affectsHk);
    const latestHk = hkQuakes[0] || null;

    let lvlClass = "";
    let statusText = "北海道近 24 小时无有感地震";
    let isAlert = false;
    if (latestHk) {
      const hkTime = new Date(latestHk.at || latestHk.rdt || 0).getTime();
      const hkInfo = getHokkaidoInfo(latestHk);
      const rawMaxi = hkInfo.hkMaxi || latestHk.maxi;
      const rank = SHINDO_RANK[normalizeShindoRaw(rawMaxi)] || 0;
      const in24h = (now - hkTime) <= DAY_MS;

      if (in24h) {
        if (rank >= 7) lvlClass = "lvl-emergency";
        else if (rank >= 5) lvlClass = "lvl-warning";
        else if (rank >= 3) lvlClass = "lvl-advisory";
        else lvlClass = "lvl-forecast";
        isAlert = rank >= 3;
        statusText = `北海道近 24h 有感地震（最大震度 ${formatShindo(rawMaxi)} · ${latestHk.anm || "震源调查中"}）`;
      } else {
        statusText = `北海道近 24h 无有感地震 · 最近一次 ${formatAgo(latestHk.at || latestHk.rdt)}（${latestHk.anm || ""} 震度 ${formatShindo(rawMaxi)}）`;
      }
    }

    const compactCls = !isAlert ? ` is-compact${quakeUserExpanded ? " is-expanded" : ""}` : "";
    bar.className = `tsunami-bar${lvlClass ? " " + lvlClass : ""}${compactCls}`;

    const shown = [];
    const seen = new Set();
    if (latestHk) {
      shown.push(latestHk);
      seen.add(latestHk.eid);
    }
    for (const q of quakes) {
      if (shown.length >= 3) break;
      if (seen.has(q.eid)) continue;
      if (!q.maxi && !q.anm) continue;
      shown.push(q);
      seen.add(q.eid);
    }

    const chipsHtml = shown.length
      ? `<div class="quake-list">${shown.map((q) => renderChip(q, true)).join("")}</div>`
      : "";
    const toggleBtnHtml = !isAlert
      ? `<button type="button" class="quake-toggle-btn" aria-expanded="${quakeUserExpanded}">${quakeUserExpanded ? "收起 ▴" : "近期震况 ▾"}</button>`
      : "";

    bar.innerHTML = `
      <div class="tsunami-top">
        <div class="tsunami-left">
          <span class="tsunami-label">🌋 北海道 / 日本地震速报</span>
          <span class="tsunami-sub" translate="no">${escHtml(statusText)}</span>
        </div>
        <div class="quake-top-right">
          ${toggleBtnHtml}
          <a class="warn-link" href="${JMA_QUAKE_PAGE}" target="_blank" rel="noopener noreferrer">JMA 地震官网 ↗</a>
        </div>
      </div>
      <div class="quake-details-body">
        ${chipsHtml}
        <div class="quake-note">数据源：JMA 震源・震度情报（每 60 秒自动刷新，仅作震后速报参考；在日秒级预警请开启手机紧急警报或防灾 App）</div>
      </div>
    `;

    const toggleBtn = bar.querySelector(".quake-toggle-btn");
    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => {
        quakeUserExpanded = !quakeUserExpanded;
        bar.classList.toggle("is-expanded", quakeUserExpanded);
        toggleBtn.setAttribute("aria-expanded", String(quakeUserExpanded));
        toggleBtn.textContent = quakeUserExpanded ? "收起 ▴" : "近期震况 ▾";
      });
    }
  }

  function renderError() {
    const bar = document.getElementById("jma-quake-bar");
    if (!bar) return;
    bar.className = "tsunami-bar lvl-err";
    bar.innerHTML = `
      <div class="tsunami-top">
        <div class="tsunami-left">
          <span class="tsunami-label">🌋 北海道 / 日本地震速报</span>
          <span class="tsunami-sub">暂时无法连接 JMA 地震接口，请点击右侧查看官网</span>
        </div>
        <a class="warn-link" href="${JMA_QUAKE_PAGE}" target="_blank" rel="noopener noreferrer">JMA 地震官网 ↗</a>
      </div>
    `;
  }

  async function fetchQuakes() {
    try {
      const res = await fetch(`${JMA_QUAKE_LIST}?t=${Math.floor(Date.now() / 30000)}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const raw = await res.json();
      if (!Array.isArray(raw)) throw new Error("Invalid JMA quake JSON");
      const quakes = dedupeQuakes(raw);
      renderQuakeBar(quakes);
    } catch (_) {
      renderError();
    }
  }

  function initQuake() {
    if (!document.getElementById("jma-quake-bar")) return;
    injectStyles();
    fetchQuakes();

    const topRefresh = document.getElementById("refresh-btn");
    if (topRefresh) topRefresh.addEventListener("click", fetchQuakes);

    setInterval(() => {
      if (!document.hidden) fetchQuakes();
    }, AUTO_MS);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initQuake);
  } else {
    initQuake();
  }
})();
