  // 0) Dark / Light theme toggle with localStorage persistence
  const THEME_KEY = 'jp_2027_theme_v1';
  const themeToggleBtn = document.getElementById('theme-toggle');
  function syncThemeBtn() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    if (themeToggleBtn) {
      themeToggleBtn.textContent = isDark ? '☀️ 日间模式' : '🌙 夜间模式';
    }
    const meta = document.getElementById('theme-color-meta');
    if (meta) meta.setAttribute('content', isDark ? '#07172b' : '#0f3460');
  }
  if (themeToggleBtn) {
    syncThemeBtn();
    themeToggleBtn.addEventListener('click', () => {
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      const next = isDark ? 'light' : 'dark';
      if (next === 'dark') {
        document.documentElement.setAttribute('data-theme', 'dark');
      } else {
        document.documentElement.removeAttribute('data-theme');
      }
      try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
      syncThemeBtn();
    });
  }

  const STORAGE_KEY = 'jp_2027_checklist_v1';
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  const todoCheckboxes = Array.from(document.querySelectorAll('#todo-list input[type="checkbox"]'));
  const checklistProgressEl = document.getElementById('checklist-progress');
  function syncChecklistProgress() {
    if (!checklistProgressEl || !todoCheckboxes.length) return;
    const doneCount = todoCheckboxes.filter((cb) => cb.checked).length;
    const total = todoCheckboxes.length;
    checklistProgressEl.textContent = doneCount === total
      ? `🎉 全部 ${total} 项已完成`
      : `已完成 ${doneCount} / ${total} 项`;
  }
  todoCheckboxes.forEach((cb) => {
    if (saved[cb.id]) {
      cb.checked = true;
      cb.closest('li').classList.add('done');
    }
    cb.addEventListener('change', () => {
      saved[cb.id] = cb.checked;
      cb.closest('li').classList.toggle('done', cb.checked);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
      syncChecklistProgress();
    });
  });
  syncChecklistProgress();

  // 0.5) Inject booked ANA flight seats column into overview flights table
  (function injectFlightSeats() {
    const FLIGHT_SEATS = {
      NH966: '29A(安) / 29B(韩) / 30A(叶)',
      NH559: '23A(安) / 23B(韩) / 23C(叶)',
      NH4782: '12F(安) / 12G(韩) / 13G(叶)',
      NH965: '32H(韩) / 32J(叶) / 32K(安)'
    };
    const overview = document.getElementById('overview');
    if (!overview) return;
    const flightsTable = Array.from(overview.querySelectorAll('table')).find((t) =>
      /NH966/.test(t.textContent || '')
    );
    if (!flightsTable) return;
    const headerRow = flightsTable.querySelector('thead tr');
    if (!headerRow || /已选座位/.test(headerRow.textContent || '')) return;
    const seatTh = document.createElement('th');
    seatTh.textContent = '已选座位（3人）';
    const ths = headerRow.children;
    headerRow.insertBefore(seatTh, ths[ths.length - 1] || null);
    flightsTable.querySelectorAll('tbody tr').forEach((tr) => {
      const text = tr.textContent || '';
      const key = Object.keys(FLIGHT_SEATS).find((k) => text.includes(k));
      const td = document.createElement('td');
      if (key) {
        const strong = document.createElement('strong');
        strong.textContent = FLIGHT_SEATS[key];
        td.appendChild(strong);
      }
      const tds = tr.children;
      tr.insertBefore(td, tds[tds.length - 1] || null);
    });
  })();

  // 1) Auto-populate data-label on all table cells and hide empty cells on mobile
  document.querySelectorAll('table').forEach((table) => {
    const headers = Array.from(table.querySelectorAll('thead th')).map((th) => th.textContent.trim());
    if (!headers.length) return;
    table.querySelectorAll('tbody tr').forEach((tr) => {
      Array.from(tr.children).forEach((td, idx) => {
        if (td.tagName !== 'TD') return;
        const label = headers[idx] || '';
        td.setAttribute('data-label', label);
        if (td.textContent.trim() === '') {
          td.classList.add('cell-empty');
        }
      });
    });
  });

  // 2) Sticky nav dynamic scroll-margin-top + left/right fade hints
  const navWrap = document.querySelector('.nav-wrap');
  const navBar = document.querySelector('.nav-bar');
  const navPills = Array.from(document.querySelectorAll('.nav-pill'));
  const sections = navPills
    .map((pill) => document.querySelector(pill.getAttribute('href')))
    .filter(Boolean);

  function updateNavHeight() {
    if (!navWrap) return;
    const h = Math.ceil(navWrap.getBoundingClientRect().height) + 12;
    document.documentElement.style.setProperty('--sticky-nav-h', h + 'px');
  }

  function updateNavFades() {
    if (!navWrap || !navBar) return;
    const maxScroll = navBar.scrollWidth - navBar.clientWidth;
    navWrap.classList.toggle('can-scroll-left', navBar.scrollLeft > 4);
    navWrap.classList.toggle('can-scroll-right', maxScroll > 4 && navBar.scrollLeft < maxScroll - 4);
  }

  // 3) ScrollSpy active section highlight & auto-center pill
  let lastActiveId = null;
  function setActivePill(id) {
    if (!id || id === lastActiveId) return;
    lastActiveId = id;
    navPills.forEach((pill) => {
      const isActive = pill.getAttribute('href') === '#' + id;
      pill.classList.toggle('active', isActive);
      if (isActive && navBar) {
        const pillLeft = pill.offsetLeft;
        const targetScroll = pillLeft - (navBar.clientWidth / 2) + (pill.offsetWidth / 2);
        navBar.scrollTo({ left: Math.max(0, targetScroll), behavior: 'smooth' });
      }
    });
  }

  function updateScrollSpy() {
    if (!sections.length) return;
    const offset = (navWrap ? navWrap.getBoundingClientRect().height : 60) + 40;
    let current = sections[0].id;
    for (const sec of sections) {
      if (sec.getBoundingClientRect().top <= offset) {
        current = sec.id;
      } else {
        break;
      }
    }
    if ((window.innerHeight + window.scrollY) >= (document.documentElement.scrollHeight - 40)) {
      current = sections[sections.length - 1].id;
    }
    setActivePill(current);
  }

  // 4) Back-to-top button
  const backBtn = document.createElement('button');
  backBtn.id = 'back-to-top';
  backBtn.className = 'back-to-top';
  backBtn.type = 'button';
  backBtn.setAttribute('aria-label', '回到顶部');
  backBtn.title = '回到顶部';
  backBtn.textContent = '↑';
  document.body.appendChild(backBtn);
  backBtn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  function onScroll() {
    backBtn.classList.toggle('show', window.scrollY > 320);
    updateScrollSpy();
  }

  if (navBar) navBar.addEventListener('scroll', updateNavFades, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => {
    updateNavHeight();
    updateNavFades();
    updateScrollSpy();
  }, { passive: true });

  // 5) Amap links: open native Amap App directly on iOS/Android, fallback to web if unavailable
  document.querySelectorAll('a.amap-link').forEach((link) => {
    link.addEventListener('click', (e) => {
      const ua = navigator.userAgent || '';
      const isIOS = /iPhone|iPad|iPod/i.test(ua);
      const isAndroid = /Android/i.test(ua);
      const isWeChat = /MicroMessenger/i.test(ua);
      if ((!isIOS && !isAndroid) || isWeChat) return;

      const dname = encodeURIComponent(link.dataset.dname || '深圳宝安国际机场');
      const dlat = link.dataset.dlat || '22.639444';
      const dlon = link.dataset.dlon || '113.810833';
      const scheme = isIOS
        ? `iosamap://path?sourceApplication=japan2027&dlat=${dlat}&dlon=${dlon}&dname=${dname}&dev=1&t=0`
        : `androidamap://route?sourceApplication=japan2027&dlat=${dlat}&dlon=${dlon}&dname=${dname}&dev=1&t=0`;

      e.preventDefault();
      const fallbackUrl = link.href;
      let appOpened = false;
      const onHide = () => { appOpened = true; };
      document.addEventListener('visibilitychange', onHide, { once: true });
      window.addEventListener('pagehide', onHide, { once: true });

      window.location.href = scheme;
      setTimeout(() => {
        document.removeEventListener('visibilitychange', onHide);
        window.removeEventListener('pagehide', onHide);
        if (!appOpened && !document.hidden) {
          window.location.href = fallbackUrl;
        }
      }, 1500);
    });
  });

  // 6) Live CNY -> JPY exchange rate (Coinbase primary + dual fallback, 30m cache & foreground refresh)
  (function initLiveFx() {
    const FX_CACHE_KEY = 'jp_2027_fx_cny_jpy_v2';
    const FX_TTL_MS = 30 * 60 * 1000;
    const FALLBACK_RATE = 24.11;
    let lastSuccessTs = 0;

    function fmtNum(n) {
      return Math.round(n).toLocaleString('en-US');
    }

    function fmtTimeHm(ts) {
      if (!ts) return '';
      try {
        const d = new Date(ts);
        return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      } catch (e) {
        return '';
      }
    }

    async function fetchJsonWithTimeout(url, timeoutMs) {
      const hasAbort = typeof AbortController !== 'undefined';
      const controller = hasAbort ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
      try {
        const opts = controller ? { cache: 'no-store', signal: controller.signal } : { cache: 'no-store' };
        const r = await fetch(url, opts);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return await r.json();
      } finally {
        if (timer) clearTimeout(timer);
      }
    }

    function applyFxRate(rate, isLive, ts, source) {
      if (!rate || !isFinite(rate) || rate <= 0) return;
      const rateStr = rate.toFixed(2);
      const label = isLive ? '实时汇率' : '参考汇率';
      const timeStr = isLive ? fmtTimeHm(ts) : '';
      const srcLabel = source || '';

      window.__JP2027_FX__ = { rate, ts: ts || 0, isLive: Boolean(isLive), source: srcLabel };
      try {
        window.dispatchEvent(new CustomEvent('jp2027:fx-updated', { detail: window.__JP2027_FX__ }));
      } catch (e) {}

      const heroEl = document.getElementById('fx-hero');
      if (heroEl) {
        heroEl.textContent = `💱 ${label}：1 CNY ≈ ${rateStr} JPY`;
        if (isLive) {
          heroEl.title = `数据源：${srcLabel || '在线汇率'} · 更新于 ${timeStr || '刚刚'} · 每 30 分钟自动刷新`;
        } else {
          heroEl.title = '当前离线，显示预设参考汇率';
        }
      }

      const subEl = document.getElementById('fx-budget-sub');
      if (subEl) {
        subEl.textContent = `不含已付机票 / 住宿 / JR 7 日券 · 1 CNY ≈ ${rateStr} JPY${isLive ? `（实时${timeStr ? ` ${timeStr}` : ''}）` : ''}`;
      }

      const totalEl = document.getElementById('fx-budget-total-cny');
      if (totalEl) {
        const min1 = fmtNum(17255 / rate);
        const max1 = fmtNum(26560 / rate);
        totalEl.textContent = `折合人民币：单人约 ¥${min1} – ¥${max1}`;
      }

      const diningEl = document.getElementById('fx-dining-cny');
      if (diningEl) {
        const dMin = fmtNum(49500 / rate);
        const dMax = fmtNum(82500 / rate);
        diningEl.textContent = `（折合约 ¥${dMin}–¥${dMax} CNY）`;
      }
    }

    async function fetchRate() {
      const sources = [
        {
          name: 'Coinbase',
          get: async () => {
            const d = await fetchJsonWithTimeout('https://api.coinbase.com/v2/exchange-rates?currency=CNY', 4000);
            return d && d.data && d.data.rates && Number(d.data.rates.JPY);
          }
        },
        {
          name: 'ExchangeRate-API',
          get: async () => {
            const d = await fetchJsonWithTimeout('https://open.er-api.com/v6/latest/CNY', 6000);
            return d && d.rates && Number(d.rates.JPY);
          }
        },
        {
          name: 'ECB',
          get: async () => {
            const d = await fetchJsonWithTimeout('https://api.frankfurter.dev/v1/latest?base=CNY&symbols=JPY', 6000);
            return d && d.rates && Number(d.rates.JPY);
          }
        }
      ];

      for (const src of sources) {
        try {
          const rate = await src.get();
          if (rate && isFinite(rate) && rate > 5 && rate < 100) {
            const ts = Date.now();
            lastSuccessTs = ts;
            applyFxRate(rate, true, ts, src.name);
            try {
              localStorage.setItem(FX_CACHE_KEY, JSON.stringify({ rate, ts, source: src.name }));
            } catch (e) {}
            return;
          }
        } catch (e) {}
      }
      if (!lastSuccessTs) {
        applyFxRate(FALLBACK_RATE, false, 0, '');
      }
    }

    // Read valid 30m cache first for instant paint
    let hasFreshCache = false;
    try {
      const cached = JSON.parse(localStorage.getItem(FX_CACHE_KEY) || 'null');
      if (cached && cached.rate && cached.rate > 5 && cached.rate < 100 && (Date.now() - cached.ts) < FX_TTL_MS) {
        lastSuccessTs = cached.ts;
        applyFxRate(Number(cached.rate), true, cached.ts, cached.source || '');
        hasFreshCache = true;
      }
    } catch (e) {}

    if (!hasFreshCache) {
      fetchRate();
    }

    setInterval(() => {
      if (!document.hidden) fetchRate();
    }, FX_TTL_MS);

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && (Date.now() - lastSuccessTs) >= FX_TTL_MS) {
        fetchRate();
      }
    });
  })();

  // 7) Collapsible cards with JST date auto-collapse for past days + localStorage persistence + nav-pill auto-expand
  (function initCollapsibleCards() {
    const COLLAPSE_KEY = 'jp_2027_collapsed_v1';
    const AUTO_DATE_KEY = 'jp_2027_auto_date_v1';
    const TRIP_START = '2027-01-10';
    const TRIP_END = '2027-01-21';
    const cards = Array.from(document.querySelectorAll('main .card'));
    const toggleAllBtn = document.getElementById('toggle-all-cards');

    // Get current date in Japan Standard Time (Asia/Tokyo); supports ?date=YYYY-MM-DD for preview/testing
    let previewDate = null;
    try {
      const p = new URLSearchParams(window.location.search).get('date');
      if (p && /^\d{4}-\d{2}-\d{2}$/.test(p)) previewDate = p;
    } catch (e) {}

    function getTodayJst() {
      if (previewDate) return previewDate;
      try {
        return new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Tokyo',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit'
        }).format(new Date());
      } catch (e) {
        const now = new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      }
    }

    const todayStr = getTodayJst();
    const isDuringTrip = todayStr >= TRIP_START && todayStr <= TRIP_END;

    let state = {};
    let lastAutoDate = '';
    if (!previewDate) {
      try {
        state = JSON.parse(localStorage.getItem(COLLAPSE_KEY) || '{}');
        lastAutoDate = localStorage.getItem(AUTO_DATE_KEY) || '';
      } catch (e) {}
    }

    const saveState = () => {
      if (previewDate) return; // Don't overwrite saved state during ?date= preview
      try {
        localStorage.setItem(COLLAPSE_KEY, JSON.stringify(state));
        localStorage.setItem(AUTO_DATE_KEY, todayStr);
      } catch (e) {}
    };

    const isNewDay = isDuringTrip && (Boolean(previewDate) || lastAutoDate !== todayStr);

    // Wrap everything after .card-header inside .card-body for clean hiding
    cards.forEach((card) => {
      const header = card.querySelector(':scope > .card-header');
      if (!header) return;
      let body = card.querySelector(':scope > .card-body');
      if (!body) {
        body = document.createElement('div');
        body.className = 'card-body';
        while (header.nextSibling) {
          body.appendChild(header.nextSibling);
        }
        card.appendChild(body);
      }

      header.setAttribute('role', 'button');
      header.setAttribute('tabindex', '0');

      const cardDate = card.getAttribute('data-date');
      const isPastDay = Boolean(isDuringTrip && cardDate && cardDate < todayStr);
      const isToday = Boolean(isDuringTrip && cardDate && cardDate === todayStr);

      // Add subtle status badge ("今日" / "已结束") during trip window
      if (isToday || isPastDay) {
        const dateSub = header.querySelector('.date-sub');
        const badge = document.createElement('span');
        badge.className = 'day-status-badge ' + (isToday ? 'is-today' : 'is-past');
        badge.textContent = isToday ? '今日行程' : '已结束';
        if (dateSub) {
          dateSub.prepend(badge);
        } else {
          header.appendChild(badge);
        }
        if (isToday) card.classList.add('is-today');
      }

      const setCollapsed = (isCollapsed, save = true) => {
        card.classList.toggle('collapsed', isCollapsed);
        header.setAttribute('aria-expanded', String(!isCollapsed));
        if (save && card.id) {
          state[card.id] = isCollapsed;
          saveState();
        }
        syncToggleAllBtn();
      };

      const toggle = () => setCollapsed(!card.classList.contains('collapsed'));
      header.addEventListener('click', (e) => {
        if (e.target.closest('a, button, input')) return;
        toggle();
      });
      header.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggle();
        }
      });

      // Determine initial collapsed state:
      // On a new day during the trip (or ?date= preview), auto-collapse all past days and ensure today is expanded
      let initialCollapsed = Boolean(card.id && state[card.id]);
      if (isNewDay && cardDate) {
        if (isPastDay) {
          initialCollapsed = true;
          if (card.id) state[card.id] = true;
        } else if (isToday) {
          initialCollapsed = false;
          if (card.id) state[card.id] = false;
        }
      }
      if (isNewDay && card.id === 'overview') {
        initialCollapsed = true;
        if (!previewDate) state.overview = true;
      }

      if (initialCollapsed) {
        card.classList.add('collapsed');
        header.setAttribute('aria-expanded', 'false');
      } else {
        header.setAttribute('aria-expanded', 'true');
      }
    });

    if (isNewDay) {
      saveState();
    }

    function syncToggleAllBtn() {
      if (!toggleAllBtn) return;
      const allCollapsed = cards.length > 0 && cards.every((c) => c.classList.contains('collapsed'));
      toggleAllBtn.textContent = allCollapsed ? '📖 全部展开' : '📂 全部收起';
    }

    if (toggleAllBtn) {
      toggleAllBtn.addEventListener('click', () => {
        const shouldCollapse = !cards.every((c) => c.classList.contains('collapsed'));
        cards.forEach((card) => {
          const header = card.querySelector(':scope > .card-header');
          card.classList.toggle('collapsed', shouldCollapse);
          if (header) header.setAttribute('aria-expanded', String(!shouldCollapse));
          if (card.id) state[card.id] = shouldCollapse;
        });
        saveState();
        syncToggleAllBtn();
        updateScrollSpy();
      });
    }

    // Auto-expand target section when clicking any in-page anchor link (nav pills / hero buttons)
    document.querySelectorAll('a[href^="#"]').forEach((link) => {
      link.addEventListener('click', () => {
        const id = (link.getAttribute('href') || '').slice(1);
        const target = id ? document.getElementById(id) : null;
        if (target && target.classList.contains('card') && target.classList.contains('collapsed')) {
          target.classList.remove('collapsed');
          const header = target.querySelector(':scope > .card-header');
          if (header) header.setAttribute('aria-expanded', 'true');
          state[id] = false;
          saveState();
          syncToggleAllBtn();
        }
      });
    });

    syncToggleAllBtn();
  })();

  // 8) Lightweight live Hokkaido weather & JR status integration strips (cached for offline use)
  (function initHokkaidoLiveLink() {
    const LIVE_CACHE_KEY = 'jp_2027_hk_live_v1';
    const DAY_LIVE_MAP = {
      '2027-01-11': { cities: ['hakodate'], jr: [] },
      '2027-01-12': { cities: ['hakodate'], jr: [] },
      '2027-01-13': { cities: ['noboribetsu'], jr: ['express', 'hakodate', 'muroran'] },
      '2027-01-14': { cities: ['sapporo'], jr: ['muroran', 'hakochise', 'airport'] },
      '2027-01-15': { cities: ['sapporo'], jr: ['hakochise', 'airport'] },
      '2027-01-16': { cities: ['sapporo'], jr: [] },
      '2027-01-17': { cities: ['wakkanai'], jr: ['express', 'soya', 'hakodate'] },
      '2027-01-18': { cities: ['wakkanai', 'asahikawa'], jr: ['express', 'soya'] },
      '2027-01-19': { cities: ['asahikawa'], jr: ['furano'] },
      '2027-01-20': { cities: ['asahikawa'], jr: [] }
    };
    const CITY_LABEL = { sapporo: '札幌', hakodate: '函馆', noboribetsu: '登别', wakkanai: '稚内', asahikawa: '旭川' };
    const JR_LABEL = { express: '特急', soya: '宗谷线', hakodate: '函馆线', muroran: '室兰线', hakochise: '千岁线', airport: 'Airport', furano: '富良野线' };

    function getEffectiveTodayJst() {
      try {
        const p = new URLSearchParams(window.location.search).get('date');
        if (p && /^\d{4}-\d{2}-\d{2}$/.test(p)) return p;
      } catch (e) {}
      try {
        return new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Tokyo',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit'
        }).format(new Date());
      } catch (e) {
        return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
      }
    }

    function fmtNum1(v) {
      return (v == null || !isFinite(Number(v))) ? '—' : Number(v).toFixed(1);
    }

    function renderJrBadge(jrData, keys) {
      if (!jrData || !jrData.today || !Array.isArray(jrData.today.lines)) return '';
      const lines = jrData.today.lines;
      const targets = keys && keys.length ? lines.filter((l) => keys.includes(l.key)) : lines;
      if (!targets.length) return '';
      const bad = targets.filter((l) => l.status === 1);
      const closed = targets.filter((l) => l.status === 2);
      if (bad.length) {
        const names = bad.map((l) => JR_LABEL[l.key] || l.key).join('/');
        return `<span class="live-jr-pill warn">⚠️ ${names} 停运/延误</span>`;
      }
      if (closed.length === targets.length) {
        return `<span class="live-jr-pill closed">JR 0–5时停服</span>`;
      }
      const label = keys && keys.length ? `JR ${targets.map((l) => JR_LABEL[l.key] || l.key).join('/')} ✓ 正常` : `JR ${targets.length}条线 ✓ 正常`;
      return `<span class="live-jr-pill ok">${label}</span>`;
    }

    function renderFallbackSnapshot() {
      const overview = document.getElementById('overview');
      if (!overview || document.querySelector('.hk-snapshot-strip')) return;
      const snap = document.createElement('div');
      snap.className = 'hk-snapshot-strip';
      snap.innerHTML = `<div class="live-strip-items"><span class="live-chip">❄️ <strong>北海道实时天气、积雪、JR 与实景监控</strong></span></div><a class="live-strip-link" href="../hokkaido-weather/">实时天气与JR看板 ↗</a>`;
      overview.parentNode.insertBefore(snap, overview);
    }

    function render(weather, jr) {
      document.querySelectorAll('.day-live-strip, .hk-snapshot-strip').forEach((el) => el.remove());
      if (!weather || !Array.isArray(weather.dates) || !weather.cities) {
        renderFallbackSnapshot();
        return;
      }

      const todayStr = getEffectiveTodayJst();
      const endIdx = weather.ecmwf_end_idx != null ? weather.ecmwf_end_idx : weather.dates.length - 1;
      const dateIdxMap = {};
      for (let i = 0; i <= Math.min(endIdx, weather.dates.length - 1); i++) {
        dateIdxMap[weather.dates[i]] = i;
      }

      let matchedAny = false;
      Object.entries(DAY_LIVE_MAP).forEach(([dateStr, cfg]) => {
        const idx = dateIdxMap[dateStr];
        if (idx === undefined) return;
        const card = document.querySelector(`main .card[data-date="${dateStr}"]`);
        const body = card ? (card.querySelector(':scope > .card-body') || card) : null;
        if (!card || !body) return;
        matchedAny = true;

        const items = [];
        cfg.cities.forEach((cid) => {
          const c = weather.cities[cid];
          if (!c) return;
          const lo = fmtNum1(c.tmin && c.tmin[idx]);
          const hi = fmtNum1(c.tmax && c.tmax[idx]);
          const sd = c.sd && c.sd[idx] != null ? Math.round(Number(c.sd[idx])) : null;
          const sf = c.sf && c.sf[idx] != null ? Number(c.sf[idx]) : 0;
          const snowPart = sd != null ? ` · 积雪 ${sd}cm${sf >= 0.5 ? `(+${sf.toFixed(1)})` : ''}` : '';
          items.push(`<span class="live-chip">❄️ <strong>${CITY_LABEL[cid] || c.name || cid}</strong> ${lo}~${hi}°C${snowPart}</span>`);
        });
        if (dateStr === todayStr && cfg.jr.length) {
          const pill = renderJrBadge(jr, cfg.jr);
          if (pill) items.push(pill);
        }

        const strip = document.createElement('div');
        strip.className = 'day-live-strip';
        strip.innerHTML = `<div class="live-strip-items">${items.join('')}</div><a class="live-strip-link" href="../hokkaido-weather/">天气与JR看板 ↗</a>`;
        body.prepend(strip);
      });

      const showTopSnapshot = !matchedAny || todayStr === '2027-01-10' || todayStr === '2027-01-21';
      if (showTopSnapshot) {
        const overview = document.getElementById('overview');
        const tIdx = weather.today_idx != null ? weather.today_idx : 0;
        const snapCities = ['sapporo', 'hakodate', 'wakkanai', 'asahikawa'];
        const chips = snapCities.map((cid) => {
          const c = weather.cities[cid];
          if (!c) return '';
          const lo = fmtNum1(c.tmin && c.tmin[tIdx]);
          const hi = fmtNum1(c.tmax && c.tmax[tIdx]);
          const sd = c.sd && c.sd[tIdx] != null ? Math.round(Number(c.sd[tIdx])) : null;
          return `<span class="live-chip"><strong>${CITY_LABEL[cid]}</strong> ${lo}~${hi}°C${sd != null ? `/${sd}cm` : ''}</span>`;
        }).filter(Boolean);
        const jrPill = renderJrBadge(jr, []);
        if (jrPill) chips.push(jrPill);
        if (overview && chips.length) {
          const snap = document.createElement('div');
          snap.className = 'hk-snapshot-strip';
          snap.innerHTML = `<div class="live-strip-items"><span class="live-chip">❄️ <strong>北海道今日实况</strong></span>${chips.join('')}</div><a class="live-strip-link" href="../hokkaido-weather/">实时天气与JR看板 ↗</a>`;
          overview.parentNode.insertBefore(snap, overview);
        } else {
          renderFallbackSnapshot();
        }
      }
    }

    let hadCache = false;
    try {
      const cached = JSON.parse(localStorage.getItem(LIVE_CACHE_KEY) || 'null');
      if (cached && cached.weather) {
        render(cached.weather, cached.jr || null);
        hadCache = true;
      }
    } catch (e) {}
    if (!hadCache) renderFallbackSnapshot();

    if (window.location.protocol === 'file:') return;
    Promise.allSettled([
      fetch('../hokkaido-weather/data/latest.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
      fetch('../hokkaido-weather/data/jr_status.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null))
    ]).then(([wRes, jRes]) => {
      const weather = wRes.status === 'fulfilled' ? wRes.value : null;
      const jr = jRes.status === 'fulfilled' ? jRes.value : null;
      if (weather) {
        try {
          localStorage.setItem(LIVE_CACHE_KEY, JSON.stringify({ weather, jr, ts: Date.now() }));
        } catch (e) {}
        render(weather, jr);
      }
    });
  })();

  // 9) Register minimal PWA service worker for offline access
  if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  updateNavHeight();
  updateNavFades();
  onScroll();
