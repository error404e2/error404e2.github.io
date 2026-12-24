/* ==================== Hokkaido Live Public Webcams (HBC 1080p + YouTube Live) ==================== */
(function () {
  const HBC_CAMS = [
    {
      id: "sapporo",
      city: "札幌",
      spot: "市区中心实景",
      img: "https://www.hbc.co.jp/info-cam/media/sapporohd_1080.jpg",
      fallbackImg: "https://www.hbc.co.jp/info-cam/media/sapporohd_720.jpg",
      page: "https://www.hbc.co.jp/info-cam/sapporo.html",
      ytLabel: "藻岩山直播",
      yt: "https://www.youtube.com/channel/UCQIw-e2W8a1e628l4_P1ZfQ/live"
    },
    {
      id: "hakodate",
      city: "函馆",
      spot: "函馆市区·港湾",
      img: "https://www.hbc.co.jp/info-cam/media/hakodatehd_1080.jpg",
      fallbackImg: "https://www.hbc.co.jp/info-cam/media/hakodatehd_720.jpg",
      page: "https://www.hbc.co.jp/info-cam/hakodate.html",
      ytLabel: "站前直播",
      yt: "https://www.youtube.com/@HAKODATELIVECAMERA"
    },
    {
      id: "otaru",
      city: "小樽",
      spot: "小樽市区·港湾",
      img: "https://www.hbc.co.jp/info-cam/media/otaruhd_1080.jpg",
      fallbackImg: "https://www.hbc.co.jp/info-cam/media/otaruhd_720.jpg",
      page: "https://www.hbc.co.jp/info-cam/otaru.html",
      ytLabel: "钱函海岸4K",
      yt: "https://www.youtube.com/channel/UCpeY0Kqqr90NaC2PsbJpCmg/live"
    },
    {
      id: "asahikawa",
      city: "旭川",
      spot: "OMO7 17F 俯瞰市区",
      img: "https://www.hbc.co.jp/info-cam/media/asahikawahd_1080.jpg",
      fallbackImg: "https://www.hbc.co.jp/info-cam/media/asahikawahd_720.jpg",
      page: "https://www.hbc.co.jp/info-cam/asahikawa.html",
      ytLabel: "市区直播",
      yt: "https://www.youtube.com/user/maru2net"
    },
    {
      id: "wakkanai",
      city: "稚内",
      spot: "JR稚内站旁·防波堤",
      img: "https://www.hbc.co.jp/info-cam/media/wakkanaihd_1080.jpg",
      fallbackImg: "https://www.hbc.co.jp/info-cam/media/wakkanaihd_720.jpg",
      page: "https://www.hbc.co.jp/info-cam/wakkanai.html",
      ytLabel: "中央直播",
      yt: "https://www.youtube.com/@%E7%A8%9A%E5%86%85%E5%B8%82%E4%B8%AD%E5%A4%AE%E3%83%A9%E3%82%A4%E3%83%96/live"
    },
    {
      id: "noboribetsu",
      city: "登别",
      spot: "地狱谷·JMA火山监控",
      jmaVolcamUrl: "https://www.data.jma.go.jp/vois/data/obs/volcam/volcam.php?VC=11102",
      jmaVolcamDir: "https://www.data.jma.go.jp/vois/data/obs/camera/111_82002CEC/",
      img: "https://cam.river.go.jp/cam/now/100257368.jpg",
      fallbackImg: "https://cam.river.go.jp/cam/now/100257368.jpg",
      resLabel: "JMA 实况",
      fallbackResLabel: "登别温泉",
      sourceLabel: "JMA 登别地狱谷",
      page: "https://www.data.jma.go.jp/vois/data/obs/volcam/volcam.php?VC=11102",
      extraLabel: "温泉河实景",
      extraUrl: "https://cam.river.go.jp/cam/now/100257368.jpg"
    },
    {
      id: "takeura",
      city: "竹浦",
      spot: "白老町·敷生川1.2KP",
      img: "https://cam.river.go.jp/cam/now/100257337.jpg",
      fallbackImg: "https://info-dam.hdb.hkd.mlit.go.jp/images/camera/1DE0FE36.jpg",
      resLabel: "国土交通省",
      fallbackResLabel: "白老海岸",
      sourceLabel: "国土交通省 河川监控",
      page: "https://www.river.go.jp/index/twninfo/pc?prefCd=105&type=obs&tm=cctv",
      extraLabel: "白老海岸",
      extraUrl: "https://info-dam.hdb.hkd.mlit.go.jp/river/detail3/1de0fe36.htm"
    }
  ];

  const AUTO_MS = 30 * 1000;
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

  async function resolveDynamicImg(c) {
    if (!c.jmaVolcamUrl) return null;
    try {
      const sep = c.jmaVolcamUrl.includes("?") ? "&" : "?";
      const res = await fetch(`${c.jmaVolcamUrl}${sep}t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) return null;
      const html = await res.text();
      const matches = Array.from(html.matchAll(/\.\.\/camera\/111_82002CEC\/(\d+\.jpg)/g), (m) => m[1]);
      if (!matches.length) return null;
      matches.sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
      c._resolvedImg = `${c.jmaVolcamDir}${matches[0]}`;
      return c._resolvedImg;
    } catch (_) {
      return null;
    }
  }

  function preloadImage(url, onOk, onErr) {
    const pre = new Image();
    pre.referrerPolicy = "no-referrer";
    pre.onload = onOk;
    pre.onerror = onErr;
    pre.src = url;
  }

  function loadWithFallback(c, stamp, onOk, onErr) {
    const tryFallback = () => {
      if (!c.fallbackImg) {
        onErr();
        return;
      }
      const fbUrl = `${c.fallbackImg}?t=${stamp}`;
      preloadImage(fbUrl, () => onOk(fbUrl, c.fallbackResLabel || "720p"), onErr);
    };

    if (c.jmaVolcamUrl) {
      resolveDynamicImg(c).then((dynUrl) => {
        if (dynUrl) {
          preloadImage(dynUrl, () => onOk(dynUrl, c.resLabel || "JMA 实况"), tryFallback);
        } else {
          tryFallback();
        }
      });
      return;
    }

    const primaryUrl = `${c.img}?t=${stamp}`;
    preloadImage(primaryUrl, () => onOk(primaryUrl, c.resLabel || "1080p"), tryFallback);
  }

  function refreshSingleCam(c, stamp = lastStamp) {
    const img = document.getElementById(`cam-img-${c.id}`);
    const badge = document.getElementById(`cam-res-${c.id}`);
    if (!img) return;
    const wrap = img.closest(".cam-img-wrap");
    loadWithFallback(
      c,
      stamp,
      (url, res) => {
        img.dataset.fallbackTried = res === (c.fallbackResLabel || "720p") ? "1" : "0";
        img.src = url;
        if (badge) badge.textContent = `LIVE ${res}`;
        if (wrap) wrap.classList.remove("is-err");
      },
      () => {
        if (wrap) wrap.classList.add("is-err");
      }
    );
  }

  function buildGrid() {
    const grid = document.getElementById("cam-grid");
    if (!grid) return;
    grid.innerHTML = HBC_CAMS.map((c, idx) => {
      const initRes = c.resLabel || "1080p";
      const initSrc = c.jmaVolcamUrl ? "" : `${c.img}?t=${lastStamp}`;
      const secondaryLink = c.yt
        ? `<a class="cam-ext cam-yt" href="${c.yt}" target="_blank" rel="noopener noreferrer" title="打开 ${c.city} YouTube 实时直播">${c.ytLabel || "YouTube"} ↗</a>`
        : (c.extraUrl ? `<a class="cam-ext" href="${c.extraUrl}" target="_blank" rel="noopener noreferrer" title="查看 ${c.city} ${c.extraLabel || "更多画面"}">${c.extraLabel || "更多"} ↗</a>` : "");
      return `
      <div class="cam-tile" data-cam-idx="${idx}">
        <div class="cam-img-wrap" data-open-idx="${idx}" title="点击放大查看 ${c.city} ${c.spot} 实景">
          <img id="cam-img-${c.id}" src="${initSrc}" alt="${c.city} ${c.spot} 实时监控" loading="lazy" referrerpolicy="no-referrer" />
          <span class="cam-live-badge"><span class="cam-live-dot"></span><span id="cam-res-${c.id}">LIVE ${initRes}</span></span>
          <div class="cam-err-overlay">
            <span>画面暂时无法加载</span>
            <span style="font-size:0.7rem;opacity:0.8;">可点击右下角查看官方原页${c.yt ? "或 YouTube 直播" : ""}</span>
          </div>
        </div>
        <div class="cam-foot">
          <div class="cam-foot-left">
            <span class="cam-city">${c.city}</span>
            <span class="cam-spot">${c.spot}</span>
          </div>
          <div class="cam-foot-links">
            ${secondaryLink}
            <a class="cam-ext" href="${c.page}" target="_blank" rel="noopener noreferrer">原页 ↗</a>
          </div>
        </div>
      </div>`;
    }).join("");

    HBC_CAMS.forEach((c) => {
      const img = document.getElementById(`cam-img-${c.id}`);
      const badge = document.getElementById(`cam-res-${c.id}`);
      if (!img) return;
      const wrap = img.closest(".cam-img-wrap");
      img.addEventListener("load", () => {
        if (wrap) wrap.classList.remove("is-err");
      });
      img.addEventListener("error", () => {
        if (c.jmaVolcamUrl && !img.getAttribute("src")) return;
        if (img.dataset.fallbackTried === "1" || !c.fallbackImg) {
          if (wrap) wrap.classList.add("is-err");
          return;
        }
        img.dataset.fallbackTried = "1";
        img.src = `${c.fallbackImg}?t=${lastStamp}`;
        if (badge) badge.textContent = `LIVE ${c.fallbackResLabel || "720p"}`;
      });
    });

    grid.querySelectorAll("[data-open-idx]").forEach((el) => {
      el.addEventListener("click", () => openModal(Number(el.dataset.openIdx)));
    });
  }

  function updateMeta() {
    const meta = document.getElementById("cam-meta");
    if (meta) {
      meta.textContent = `HBC 1080p + JMA/国土交通省实景 · 每 30 秒自动刷新 · 更新于 ${formatJstHm()} · 点击放大`;
    }
  }

  function refreshAllCams() {
    lastStamp = Date.now();
    HBC_CAMS.forEach((c) => refreshSingleCam(c, lastStamp));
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
            <a id="cam-modal-yt" class="warn-link" href="#" target="_blank" rel="noopener noreferrer">YouTube 直播 ↗</a>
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
      const cur = HBC_CAMS[modalIdx];
      if (cur && cur.jmaVolcamUrl) {
        cur._resolvedImg = "";
      }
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
    const srcLbl = c.sourceLabel || "HBC 1080p";
    document.getElementById("cam-modal-title").textContent = `📷 ${c.city} · ${c.spot}`;
    document.getElementById("cam-modal-sub").textContent = `${srcLbl} · ${formatJstHm()}`;
    const pageLink = document.getElementById("cam-modal-link");
    pageLink.href = c.page;
    pageLink.textContent = c.sourceLabel ? "官方原页 ↗" : "HBC 原页 ↗";
    const ytLink = document.getElementById("cam-modal-yt");
    if (ytLink) {
      if (c.yt) {
        ytLink.href = c.yt;
        ytLink.textContent = `${c.ytLabel || "YouTube 直播"} ↗`;
        ytLink.style.display = "";
      } else if (c.extraUrl) {
        ytLink.href = c.extraUrl;
        ytLink.textContent = `${c.extraLabel || "备用实景"} ↗`;
        ytLink.style.display = "";
      } else {
        ytLink.style.display = "none";
      }
    }
    const modalImg = document.getElementById("cam-modal-img");
    modalImg.onerror = () => {
      if (c.fallbackImg && !modalImg.src.startsWith(c.fallbackImg)) {
        modalImg.src = `${c.fallbackImg}?t=${lastStamp}`;
        document.getElementById("cam-modal-sub").textContent = `${c.fallbackResLabel || "HBC 720p"} (回退) · ${formatJstHm()}`;
      }
    };
    if (c.jmaVolcamUrl) {
      if (c._resolvedImg) {
        modalImg.src = c._resolvedImg;
      } else {
        resolveDynamicImg(c).then((dynUrl) => {
          if (modalIdx < 0 || HBC_CAMS[modalIdx] !== c) return;
          modalImg.src = dynUrl || `${c.fallbackImg}?t=${lastStamp}`;
          if (!dynUrl) {
            document.getElementById("cam-modal-sub").textContent = `${c.fallbackResLabel || "登别温泉"} (回退) · ${formatJstHm()}`;
          }
        });
      }
    } else {
      modalImg.src = `${c.img}?t=${lastStamp}`;
    }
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
    HBC_CAMS.forEach((c) => {
      if (c.jmaVolcamUrl) refreshSingleCam(c, lastStamp);
    });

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
