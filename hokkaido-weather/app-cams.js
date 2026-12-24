/* ==================== Hokkaido Live Public Webcams (HBC 720p) ==================== */
(function () {
  const HBC_CAMS = [
    {
      id: "sapporo",
      city: "札幌",
      spot: "市区中心实景",
      img: "https://www.hbc.co.jp/info-cam/media/sapporohd_720.jpg",
      page: "https://www.hbc.co.jp/info-cam/sapporo.html"
    },
    {
      id: "hakodate",
      city: "函馆",
      spot: "函馆市区·港湾",
      img: "https://www.hbc.co.jp/info-cam/media/hakodatehd_720.jpg",
      page: "https://www.hbc.co.jp/info-cam/hakodate.html"
    },
    {
      id: "otaru",
      city: "小樽",
      spot: "小樽市区·港湾",
      img: "https://www.hbc.co.jp/info-cam/media/otaruhd_720.jpg",
      page: "https://www.hbc.co.jp/info-cam/otaru.html"
    },
    {
      id: "asahikawa",
      city: "旭川",
      spot: "OMO7 17F 俯瞰市区",
      img: "https://www.hbc.co.jp/info-cam/media/asahikawahd_720.jpg",
      page: "https://www.hbc.co.jp/info-cam/asahikawa.html"
    },
    {
      id: "wakkanai",
      city: "稚内",
      spot: "JR稚内站旁·防波堤",
      img: "https://www.hbc.co.jp/info-cam/media/wakkanaihd_720.jpg",
      page: "https://www.hbc.co.jp/info-cam/wakkanai.html"
    },
    {
      id: "muroran",
      city: "室兰",
      spot: "登别相邻沿海",
      img: "https://www.hbc.co.jp/info-cam/media/muroranhd_720.jpg",
      page: "https://www.hbc.co.jp/info-cam/muroran.html"
    }
  ];

  const AUTO_MS = 60 * 1000;
  let modalIdx = -1;
  let lastStamp = Date.now();

  function formatJstHm() {
    try {
      const parts = new Intl.DateTimeFormat("zh-CN", {
        timeZone: "Asia/Tokyo",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false
      }).formatToParts(new Date());
      const get = (t) => (parts.find((p) => p.type === t) || {}).value || "";
      return `${get("hour")}:${get("minute")}:${get("second")} JST`;
    } catch (_) {
      return new Date().toTimeString().slice(0, 8);
    }
  }

  function buildGrid() {
    const grid = document.getElementById("cam-grid");
    if (!grid) return;
    grid.innerHTML = HBC_CAMS.map((c, idx) => `
      <div class="cam-tile" data-cam-idx="${idx}">
        <div class="cam-img-wrap" data-open-idx="${idx}" title="点击放大查看 ${c.city} 高清实景">
          <img id="cam-img-${c.id}" src="${c.img}?t=${lastStamp}" alt="${c.city} ${c.spot} 实时监控" loading="lazy" referrerpolicy="no-referrer" />
          <span class="cam-live-badge"><span class="cam-live-dot"></span>LIVE</span>
          <div class="cam-err-overlay">
            <span>画面暂时无法加载</span>
            <span style="font-size:0.7rem;opacity:0.8;">可点击右下角查看 HBC 原页</span>
          </div>
        </div>
        <div class="cam-foot">
          <div class="cam-foot-left">
            <span class="cam-city">${c.city}</span>
            <span class="cam-spot">${c.spot}</span>
          </div>
          <a class="cam-ext" href="${c.page}" target="_blank" rel="noopener noreferrer">原页 ↗</a>
        </div>
      </div>
    `).join("");

    HBC_CAMS.forEach((c) => {
      const img = document.getElementById(`cam-img-${c.id}`);
      if (!img) return;
      const wrap = img.closest(".cam-img-wrap");
      img.addEventListener("load", () => { if (wrap) wrap.classList.remove("is-err"); });
      img.addEventListener("error", () => { if (wrap) wrap.classList.add("is-err"); });
    });

    grid.querySelectorAll("[data-open-idx]").forEach((el) => {
      el.addEventListener("click", () => openModal(Number(el.dataset.openIdx)));
    });
  }

  function updateMeta() {
    const meta = document.getElementById("cam-meta");
    if (meta) {
      meta.textContent = `HBC 北海道放送 720p · 每 60 秒自动刷新 · 更新于 ${formatJstHm()} · 点击画面放大`;
    }
  }

  function refreshAllCams() {
    lastStamp = Date.now();
    HBC_CAMS.forEach((c) => {
      const img = document.getElementById(`cam-img-${c.id}`);
      if (!img) return;
      const wrap = img.closest(".cam-img-wrap");
      const nextUrl = `${c.img}?t=${lastStamp}`;
      const pre = new Image();
      pre.referrerPolicy = "no-referrer";
      pre.onload = () => {
        img.src = nextUrl;
        if (wrap) wrap.classList.remove("is-err");
      };
      pre.onerror = () => {
        if (wrap) wrap.classList.add("is-err");
      };
      pre.src = nextUrl;
    });
    if (modalIdx >= 0) renderModal();
    updateMeta();
  }

  function ensureModal() {
    let modal = document.getElementById("cam-modal");
    if (modal) return modal;
    modal = document.createElement("div");
    modal.id = "cam-modal";
    modal.className = "cam-modal";
    modal.innerHTML = `
      <div class="cam-modal-box" role="dialog" aria-modal="true" aria-label="北海道实景放大查看">
        <div class="cam-modal-head">
          <div>
            <span id="cam-modal-title" class="cam-modal-title"></span>
            <span id="cam-modal-sub" class="cam-modal-sub"></span>
          </div>
          <div class="cam-modal-actions">
            <button id="cam-modal-prev" class="cam-modal-btn" type="button">← 上一个</button>
            <button id="cam-modal-next" class="cam-modal-btn" type="button">下一个 →</button>
            <button id="cam-modal-reload" class="cam-modal-btn" type="button">↻ 刷新</button>
            <a id="cam-modal-link" class="warn-link" href="#" target="_blank" rel="noopener noreferrer">HBC 原页 ↗</a>
            <button id="cam-modal-close" class="cam-modal-btn" type="button" aria-label="关闭">✕</button>
          </div>
        </div>
        <div class="cam-modal-img-wrap">
          <img id="cam-modal-img" src="" alt="北海道高清实景" referrerpolicy="no-referrer" />
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal();
    });
    document.getElementById("cam-modal-close").addEventListener("click", closeModal);
    document.getElementById("cam-modal-prev").addEventListener("click", () => {
      modalIdx = (modalIdx - 1 + HBC_CAMS.length) % HBC_CAMS.length;
      renderModal();
    });
    document.getElementById("cam-modal-next").addEventListener("click", () => {
      modalIdx = (modalIdx + 1) % HBC_CAMS.length;
      renderModal();
    });
    document.getElementById("cam-modal-reload").addEventListener("click", () => {
      lastStamp = Date.now();
      renderModal();
      updateMeta();
    });
    document.addEventListener("keydown", (e) => {
      if (modalIdx < 0) return;
      if (e.key === "Escape") closeModal();
      else if (e.key === "ArrowLeft") {
        modalIdx = (modalIdx - 1 + HBC_CAMS.length) % HBC_CAMS.length;
        renderModal();
      } else if (e.key === "ArrowRight") {
        modalIdx = (modalIdx + 1) % HBC_CAMS.length;
        renderModal();
      }
    });
    return modal;
  }

  function renderModal() {
    const c = HBC_CAMS[modalIdx];
    if (!c) return;
    document.getElementById("cam-modal-title").textContent = `📷 ${c.city} · ${c.spot}`;
    document.getElementById("cam-modal-sub").textContent = `HBC 720p · ${formatJstHm()}`;
    document.getElementById("cam-modal-link").href = c.page;
    document.getElementById("cam-modal-img").src = `${c.img}?t=${lastStamp}`;
  }

  function openModal(idx) {
    modalIdx = idx;
    const modal = ensureModal();
    renderModal();
    modal.classList.add("open");
  }

  function closeModal() {
    modalIdx = -1;
    const modal = document.getElementById("cam-modal");
    if (modal) modal.classList.remove("open");
  }

  function initCams() {
    if (!document.getElementById("cam-grid")) return;
    buildGrid();
    updateMeta();

    const btn = document.getElementById("cam-refresh-btn");
    if (btn) btn.addEventListener("click", refreshAllCams);

    const topRefresh = document.getElementById("refresh-btn");
    if (topRefresh) topRefresh.addEventListener("click", refreshAllCams);

    setInterval(() => {
      if (!document.hidden) refreshAllCams();
    }, AUTO_MS);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initCams);
  } else {
    initCams();
  }
})();
