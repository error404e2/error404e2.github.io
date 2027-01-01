(function initTripCountdown() {
  const PREP_START_MS = new Date('2026-09-13T00:00:00+08:00').getTime(); // 9月13日开始计时
  const TRIP_START_MS = new Date('2027-01-10T17:25:00+08:00').getTime(); // NH966 SZX -> HND
  const TRIP_END_MS = new Date('2027-01-21T15:30:00+08:00').getTime();   // NH965 HND -> SZX
  const TOTAL_DAYS = 12;

  const heroMeta = document.querySelector('.hero-meta');
  if (!heroMeta || !heroMeta.parentElement) return;

  const style = document.createElement('style');
  style.textContent = `
    .countdown-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 14px;
      margin: 0 0 16px;
      padding: 10px 14px;
      border-radius: 10px;
      background: rgba(255, 255, 255, 0.14);
      border: 1px solid rgba(255, 255, 255, 0.24);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      color: #fff;
      font-size: 0.9rem;
    }
    .countdown-label {
      font-weight: 600;
      opacity: 0.95;
      letter-spacing: 0.2px;
    }
    .countdown-units {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-variant-numeric: tabular-nums;
    }
    .cd-box {
      display: inline-flex;
      align-items: baseline;
      gap: 2px;
      padding: 3px 8px;
      border-radius: 7px;
      background: rgba(15, 23, 42, 0.28);
      border: 1px solid rgba(255, 255, 255, 0.16);
      font-size: 0.78rem;
      color: rgba(255, 255, 255, 0.88);
    }
    .cd-num {
      font-size: 1.08rem;
      font-weight: 700;
      color: #fff;
      line-height: 1.2;
      min-width: 1.6ch;
      text-align: center;
    }
    .countdown-sub {
      font-size: 0.82rem;
      opacity: 0.85;
      margin-left: auto;
    }
    .cd-progress-wrap {
      flex: 1 0 100%;
      display: flex;
      flex-direction: column;
      gap: 5px;
      padding-top: 8px;
      margin-top: 2px;
      border-top: 1px solid rgba(255, 255, 255, 0.16);
    }
    .cd-progress-head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
      font-size: 0.78rem;
      color: rgba(255, 255, 255, 0.88);
    }
    .cd-progress-pct {
      font-size: 0.92rem;
      font-weight: 700;
      color: #fff;
      font-variant-numeric: tabular-nums;
      letter-spacing: 0.2px;
    }
    .cd-progress-track {
      width: 100%;
      height: 7px;
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.34);
      overflow: hidden;
    }
    .cd-progress-fill {
      height: 100%;
      border-radius: 999px;
      background: linear-gradient(90deg, #38bdf8 0%, #818cf8 65%, #e0f2fe 100%);
      transition: width 0.4s ease;
    }
    @media (max-width: 720px) {
      .countdown-bar {
        padding: 9px 11px;
        gap: 6px 8px;
        margin-bottom: 12px;
      }
      .countdown-label {
        width: 100%;
        font-size: 0.84rem;
      }
      .countdown-sub {
        display: none;
      }
      .cd-box {
        padding: 3px 7px;
        font-size: 0.74rem;
      }
      .cd-num {
        font-size: 1rem;
      }
      .cd-progress-head {
        font-size: 0.74rem;
      }
      .cd-progress-pct {
        font-size: 0.86rem;
      }
    }
    @media print {
      .countdown-bar { display: none !important; }
    }
  `;
  document.head.appendChild(style);

  const bar = document.createElement('div');
  bar.id = 'trip-countdown';
  bar.className = 'countdown-bar';
  bar.setAttribute('aria-live', 'off');
  heroMeta.insertAdjacentElement('afterend', bar);

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  function splitMs(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const days = Math.floor(totalSec / 86400);
    const hours = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    return { days, hours, mins, secs };
  }

  function render() {
    const now = Date.now();
    if (now < TRIP_START_MS) {
      const { days, hours, mins, secs } = splitMs(TRIP_START_MS - now);
      const rawPct = ((now - PREP_START_MS) / (TRIP_START_MS - PREP_START_MS)) * 100;
      const pct = Math.min(100, Math.max(0, rawPct));
      const pctText = `${pct.toFixed(2)}%`;
      bar.innerHTML =
        '<span class="countdown-label">⏳ 距离出发还有</span>' +
        '<span class="countdown-units">' +
          `<span class="cd-box"><span class="cd-num">${days}</span>天</span>` +
          `<span class="cd-box"><span class="cd-num">${pad(hours)}</span>时</span>` +
          `<span class="cd-box"><span class="cd-num">${pad(mins)}</span>分</span>` +
          `<span class="cd-box"><span class="cd-num">${pad(secs)}</span>秒</span>` +
        '</span>' +
        '<span class="countdown-sub">NH966 · 2027/01/10 17:25 深圳宝安起飞</span>' +
        '<div class="cd-progress-wrap">' +
          '<div class="cd-progress-head">' +
            '<span>📅 2026/09/13 至今等待进度</span>' +
            `<span class="cd-progress-pct">${pctText}</span>` +
          '</div>' +
          `<div class="cd-progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct.toFixed(2)}">` +
            `<div class="cd-progress-fill" style="width:${pct.toFixed(4)}%"></div>` +
          '</div>' +
        '</div>';
    } else if (now <= TRIP_END_MS) {
      const elapsedDays = Math.floor((now - new Date('2027-01-10T00:00:00+09:00').getTime()) / 86400000) + 1;
      const dayNum = Math.min(TOTAL_DAYS, Math.max(1, elapsedDays));
      const { days, hours, mins } = splitMs(TRIP_END_MS - now);
      bar.innerHTML =
        `<span class="countdown-label">✈️ 旅程进行中 · 第 ${dayNum} / ${TOTAL_DAYS} 天</span>` +
        '<span class="countdown-units">' +
          `<span class="cd-box">距返深 <span class="cd-num">${days}</span>天</span>` +
          `<span class="cd-box"><span class="cd-num">${pad(hours)}</span>时</span>` +
          `<span class="cd-box"><span class="cd-num">${pad(mins)}</span>分</span>` +
        '</span>' +
        '<span class="countdown-sub">NH965 · 2027/01/21 15:30 抵深</span>';
    } else {
      bar.innerHTML =
        '<span class="countdown-label">🎉 2027 日本关东 × 北海道之旅已圆满结束</span>' +
        '<span class="countdown-sub">2027/01/10 — 01/21 · 12天11晚</span>';
    }
  }

  render();
  setInterval(render, 1000);
})();
