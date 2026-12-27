function getJstNow() {
  const now = new Date();
  const jstMs = now.getTime() + 9 * 3600 * 1000;
  const d = new Date(jstMs);
  const pad = n => String(n).padStart(2, "0");
  const isoDate = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  const ymd = `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
  const hhmm = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  return { d, isoDate, ymd, hour: d.getUTCHours(), hhmm, label: `${isoDate} ${hhmm} JST` };
}

function addDaysIso(isoDate, delta) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  const pad = n => String(n).padStart(2, "0");
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

function dailyMaxDepthCm(times, depths) {
  const out = {};
  if (!Array.isArray(times) || !Array.isArray(depths)) return out;
  for (let i = 0; i < times.length; i++) {
    const v = depths[i];
    if (v == null || Number.isNaN(Number(v))) continue;
    const day = String(times[i]).slice(0, 10);
    const cm = Number(v) * 100.0;
    if (out[day] === undefined || cm > out[day]) out[day] = cm;
  }
  return out;
}

async function fetchAmedasTodayLive(city, jst) {
  const maxBlock = Math.floor(jst.hour / 3) * 3;
  const urls = [];
  for (let h = 0; h <= maxBlock; h += 3) {
    urls.push(`https://www.jma.go.jp/bosai/amedas/data/point/${city.amedas_id}/${jst.ymd}_${String(h).padStart(2, "0")}.json`);
  }
  const results = await Promise.allSettled(urls.map(u => fetchJson(u, 10000)));
  const temps = [], sds = [], s1h = [], p1h = [];
  let latestTs = null;
  for (const r of results) {
    if (r.status !== "fulfilled" || !r.value || typeof r.value !== "object") continue;
    for (const ts of Object.keys(r.value).sort()) {
      const rec = r.value[ts];
      if (!rec || typeof rec !== "object") continue;
      const t = rec.temp;
      if (Array.isArray(t) && t.length >= 2 && t[0] != null && t[1] === 0) {
        temps.push(Number(t[0]));
        latestTs = ts;
      }
      const sd = rec.snow;
      if (Array.isArray(sd) && sd.length >= 2 && sd[0] != null && sd[1] === 0) {
        sds.push(Number(sd[0]));
      }
      const s1 = rec.snow1h;
      if (Array.isArray(s1) && s1.length >= 2 && s1[0] != null && s1[1] === 0 && ts.endsWith("0000")) {
        s1h.push(Number(s1[0]));
      }
      const p1 = rec.precipitation1h;
      if (Array.isArray(p1) && p1.length >= 2 && p1[0] != null && p1[1] === 0 && ts.endsWith("0000")) {
        p1h.push(Number(p1[0]));
      }
    }
  }
  if (!temps.length && !sds.length) return null;
  return {
    tmean: temps.length ? r1(avg(temps)) : null,
    tmax: temps.length ? r1(Math.max(...temps)) : null,
    tmin: temps.length ? r1(Math.min(...temps)) : null,
    sd: sds.length ? r1(Math.max(...sds)) : null,
    sf: s1h.length ? r1(s1h.reduce((a, b) => a + b, 0)) : 0.0,
    prcp: p1h.length ? r1(p1h.reduce((a, b) => a + b, 0)) : 0.0,
    obs_time: latestTs
  };
}

function parseProbTriple(item) {
  const keys = ["below", "normal", "above"];
  const vals = [];
  for (const k of keys) {
    const v = item[k];
    if (v == null || v === "") return null;
    const num = Number(v);
    if (!Number.isFinite(num)) return null;
    vals.push(Math.round(num));
  }
  return vals;
}

function parseJmaP1m(raw, sourceUrl) {
  if (!raw || typeof raw !== "object") return null;
  const published = raw.reportDatetime || raw.publishingOffice || "";
  const headline = raw.headlineText || raw.text || "";
  let periodText = typeof raw.targetDateTime === "string"
    ? raw.targetDateTime
    : (typeof raw.targetDatetime === "string" ? raw.targetDatetime : "");
  let tempAll = null, tempSeaJapan = null, tempPacific = null, snowSeaJapan = null, precipPacific = null;
  const metInfos = raw.metInfos;
  if (Array.isArray(metInfos) && metInfos[0] && typeof metInfos[0] === "object") {
    if (!periodText && typeof metInfos[0].targetDateTime === "string") periodText = metInfos[0].targetDateTime;
    const items = metInfos[0].items || [];
    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      if (item.type !== "地域・期間平均平年偏差各階級の確率") continue;
      const probs = parseProbTriple(item);
      if (!probs) continue;
      const areaCode = String(item.areaCode || "");
      const kind = String(item.kind || "");
      if (areaCode === "010100") {
        if (kind === "気温" && !tempAll) tempAll = probs;
      } else if (areaCode === "010101") {
        if (kind === "気温" && !tempSeaJapan) tempSeaJapan = probs;
        else if (kind === "降雪量" && !snowSeaJapan) snowSeaJapan = probs;
      } else if (areaCode === "010103") {
        if (kind === "気温" && !tempPacific) tempPacific = probs;
        else if (kind === "降水量" && !precipPacific) precipPacific = probs;
      }
    }
  }
  if (!tempSeaJapan) tempSeaJapan = tempAll;
  if (!tempPacific) tempPacific = tempAll;
  return {
    source_url: sourceUrl,
    published_at: typeof published === "string" ? published.slice(0, 16).replace("T", " ") : "",
    period: periodText,
    headline: headline ? String(headline).slice(0, 280) : "",
    temperature: tempSeaJapan,
    temp_pacific: tempPacific,
    snow_sea_japan: snowSeaJapan,
    snow_pacific: null,
    precip_pacific: precipPacific
  };
}

function buildLiveMergedLatest(baseLatest, ecmwfList, jmaList, amedasMap, p1mLive, jst) {
  const todayIso = jst.isoDate;
  const todayIdx = 30;
  // Preserve extended GEFS horizon count if baseLatest had it
  const baseExtDays = (baseLatest && baseLatest.dates && baseLatest.ecmwf_end_idx != null)
    ? Math.max(0, (baseLatest.dates.length - 1) - baseLatest.ecmwf_end_idx)
    : 0;
  const dates = [];
  for (let d = -30; d <= 14 + baseExtDays; d++) dates.push(addDaysIso(todayIso, d));

  let ecmwfEndIdx = todayIdx + 14;
  const ec0Daily = ecmwfList && ecmwfList[0] && ecmwfList[0].daily;
  if (ec0Daily && Array.isArray(ec0Daily.time) && Array.isArray(ec0Daily.temperature_2m_mean)) {
    const validEcDates = new Set();
    ec0Daily.time.forEach((d, i) => {
      if (ec0Daily.temperature_2m_mean[i] != null) validEcDates.add(d);
    });
    for (let idx = todayIdx + 14; idx >= todayIdx + 1; idx--) {
      if (idx < dates.length && validEcDates.has(dates[idx])) {
        ecmwfEndIdx = idx;
        break;
      }
    }
  }

  const baseDateIdx = {};
  if (baseLatest && Array.isArray(baseLatest.dates)) {
    baseLatest.dates.forEach((d, i) => { baseDateIdx[d] = i; });
  }
  const baseTodayIdx = baseLatest ? Number(baseLatest.today_idx ?? 30) : -1;

  const citiesOut = {};
  for (let cIdx = 0; cIdx < CITIES.length; cIdx++) {
    const city = CITIES[cIdx];
    const ec = ecmwfList[cIdx];
    const jm = jmaList ? jmaList[cIdx] : null;
    const am = amedasMap[city.id] || null;
    const prevCity = (baseLatest && baseLatest.cities && baseLatest.cities[city.id]) || null;

    const ecDaily = {};
    if (ec && ec.daily && Array.isArray(ec.daily.time)) {
      ec.daily.time.forEach((d, i) => {
        ecDaily[d] = {
          tmax: ec.daily.temperature_2m_max ? ec.daily.temperature_2m_max[i] : null,
          tmin: ec.daily.temperature_2m_min ? ec.daily.temperature_2m_min[i] : null,
          tmean: ec.daily.temperature_2m_mean ? ec.daily.temperature_2m_mean[i] : null,
          sf: ec.daily.snowfall_sum && ec.daily.snowfall_sum[i] != null ? Number(ec.daily.snowfall_sum[i]) : 0.0,
          prcp: ec.daily.precipitation_sum && ec.daily.precipitation_sum[i] != null ? Number(ec.daily.precipitation_sum[i]) : 0.0
        };
      });
    }
    const ecSd = ec && ec.hourly ? dailyMaxDepthCm(ec.hourly.time, ec.hourly.snow_depth) : {};

    const jmDaily = {};
    if (jm && jm.daily && Array.isArray(jm.daily.time)) {
      jm.daily.time.forEach((d, i) => {
        jmDaily[d] = {
          tmax: jm.daily.temperature_2m_max ? jm.daily.temperature_2m_max[i] : null,
          tmin: jm.daily.temperature_2m_min ? jm.daily.temperature_2m_min[i] : null,
          tmean: jm.daily.temperature_2m_mean ? jm.daily.temperature_2m_mean[i] : null
        };
      });
    }

    const tmax = [], tmin = [], tmean = [], tmean_p25 = [], tmean_p75 = [];
    const sd = [], sf = [], prcp = [], sd_p25 = [], sd_p75 = [], cum_p25 = [], cum_p75 = [];

    // Helper: read historical observation from baseLatest if within its obs window
    const getBaseObs = (d, field) => {
      if (!prevCity) return null;
      const bi = baseDateIdx[d];
      if (bi === undefined || bi > baseTodayIdx) return null;
      const arr = prevCity[field];
      return (Array.isArray(arr) && arr[bi] != null) ? Number(arr[bi]) : null;
    };
    const getBaseAny = (d, field) => {
      if (!prevCity) return null;
      const bi = baseDateIdx[d];
      if (bi === undefined) return null;
      const arr = prevCity[field];
      return (Array.isArray(arr) && arr[bi] != null) ? Number(arr[bi]) : null;
    };

    // 1) Build temperature arrays
    for (let i = 0; i < dates.length; i++) {
      const d = dates[i];
      let vMean = null, vMax = null, vMin = null;
      if (i < todayIdx) {
        const ecD = ecDaily[d] || {};
        vMean = getBaseObs(d, "tmean") ?? ecD.tmean;
        vMax = getBaseObs(d, "tmax") ?? ecD.tmax;
        vMin = getBaseObs(d, "tmin") ?? ecD.tmin;
      } else if (i === todayIdx) {
        const ecD = ecDaily[d] || {};
        vMean = (am && am.tmean != null) ? am.tmean : (getBaseObs(d, "tmean") ?? ecD.tmean);
        vMax = (am && am.tmax != null) ? am.tmax : (getBaseObs(d, "tmax") ?? ecD.tmax);
        vMin = (am && am.tmin != null) ? am.tmin : (getBaseObs(d, "tmin") ?? ecD.tmin);
      } else if (i <= ecmwfEndIdx) {
        const ecD = ecDaily[d] || {};
        const jmD = (i <= todayIdx + 3 && jmDaily[d]) ? jmDaily[d] : {};
        vMean = jmD.tmean != null ? jmD.tmean : ecD.tmean;
        vMax = jmD.tmax != null ? jmD.tmax : ecD.tmax;
        vMin = jmD.tmin != null ? jmD.tmin : ecD.tmin;
      } else {
        vMean = getBaseAny(d, "tmean") ?? tmean[tmean.length - 1];
        vMax = getBaseAny(d, "tmax") ?? tmax[tmax.length - 1];
        vMin = getBaseAny(d, "tmin") ?? tmin[tmin.length - 1];
      }
      if (vMean == null) vMean = tmean.length ? tmean[tmean.length - 1] : 0;
      if (vMax == null) vMax = vMean;
      if (vMin == null) vMin = vMean;
      const lo = Math.min(vMin, vMean, vMax);
      const hi = Math.max(vMin, vMean, vMax);
      vMean = Math.min(hi, Math.max(lo, vMean));
      tmin.push(r1(lo));
      tmax.push(r1(hi));
      tmean.push(r1(vMean));

      if (i < todayIdx) {
        tmean_p25.push(null);
        tmean_p75.push(null);
      } else if (i === todayIdx) {
        tmean_p25.push(r1(vMean));
        tmean_p75.push(r1(vMean));
      } else {
        const bp25 = getBaseAny(d, "tmean_p25"), bp75 = getBaseAny(d, "tmean_p75"), bm = getBaseAny(d, "tmean");
        if (bp25 != null && bp75 != null && bm != null) {
          tmean_p25.push(r1(vMean + (bp25 - bm)));
          tmean_p75.push(r1(vMean + (bp75 - bm)));
        } else {
          tmean_p25.push(r1(vMean));
          tmean_p75.push(r1(vMean));
        }
      }
    }

    // 2) Build snow depth & snowfall arrays with Delta Splicing onto today's JMA obs
    for (let i = 0; i <= todayIdx; i++) {
      const d = dates[i];
      const ecD = ecDaily[d] || {};
      let sdV = null, sfV = null, prcpV = null;
      if (i < todayIdx) {
        sdV = getBaseObs(d, "sd") ?? ecSd[d] ?? (sd.length ? sd[sd.length - 1] : 0);
        sfV = getBaseObs(d, "sf") ?? ecD.sf ?? 0;
        prcpV = getBaseObs(d, "prcp") ?? ecD.prcp ?? 0;
      } else {
        sdV = (am && am.sd != null) ? am.sd : (getBaseObs(d, "sd") ?? ecSd[d] ?? (sd.length ? sd[sd.length - 1] : 0));
        sfV = (am && am.sf != null) ? am.sf : (getBaseObs(d, "sf") ?? ecD.sf ?? 0);
        prcpV = (am && am.prcp != null) ? am.prcp : (getBaseObs(d, "prcp") ?? ecD.prcp ?? 0);
      }
      sd.push(r1(Math.max(0, Number(sdV || 0))));
      sf.push(r1(Math.max(0, Number(sfV || 0))));
      prcp.push(r1(Math.max(0, Number(prcpV || 0))));
    }

    const sObsT0 = sd[todayIdx];
    const sEcT0 = ecSd[todayIso] !== undefined ? ecSd[todayIso] : sObsT0;
    for (let i = todayIdx + 1; i <= ecmwfEndIdx; i++) {
      const d = dates[i];
      const sEcT = ecSd[d] !== undefined ? ecSd[d] : sEcT0;
      const sdV = Math.max(0, sObsT0 + (sEcT - sEcT0));
      const sfV = ecDaily[d] ? Number(ecDaily[d].sf || 0) : 0;
      const prcpV = ecDaily[d] ? Number(ecDaily[d].prcp || 0) : 0;
      sd.push(r1(sdV));
      sf.push(r1(Math.max(0, sfV)));
      prcp.push(r1(Math.max(0, prcpV)));
    }

    // Extended GEFS days preserved via Delta-splice onto Day 15
    const sHat15 = sd[ecmwfEndIdx];
    const base15Iso = dates[ecmwfEndIdx];
    const baseSd15 = getBaseAny(base15Iso, "sd") ?? sHat15;
    for (let i = ecmwfEndIdx + 1; i < dates.length; i++) {
      const d = dates[i];
      const bSd = getBaseAny(d, "sd");
      const bSf = getBaseAny(d, "sf");
      const bPrcp = getBaseAny(d, "prcp");
      sd.push(r1(Math.max(0, bSd != null ? sHat15 + (bSd - baseSd15) : sHat15)));
      sf.push(r1(Math.max(0, bSf != null ? bSf : 0)));
      prcp.push(r1(Math.max(0, bPrcp != null ? bPrcp : 0)));
    }

    // 3) Carry over relative ensemble bands (P25/P75) from baseLatest if present
    const cumSf = cumSum(sf);
    const baseCumArr = prevCity && Array.isArray(prevCity.sf) ? cumSum(prevCity.sf) : null;
    for (let i = 0; i < dates.length; i++) {
      const d = dates[i];
      if (i < todayIdx) {
        sd_p25.push(null); sd_p75.push(null);
        cum_p25.push(null); cum_p75.push(null);
      } else if (i === todayIdx) {
        sd_p25.push(sd[i]); sd_p75.push(sd[i]);
        cum_p25.push(cumSf[i]); cum_p75.push(cumSf[i]);
      } else {
        const bLo = getBaseAny(d, "sd_p25"), bHi = getBaseAny(d, "sd_p75"), bSd = getBaseAny(d, "sd");
        if (bLo != null && bHi != null && bSd != null) {
          sd_p25.push(r1(Math.max(0, sd[i] + (bLo - bSd))));
          sd_p75.push(r1(Math.max(0, sd[i] + (bHi - bSd))));
        } else {
          sd_p25.push(sd[i]); sd_p75.push(sd[i]);
        }
        const bi = baseDateIdx[d];
        const bcLo = getBaseAny(d, "cum_p25"), bcHi = getBaseAny(d, "cum_p75");
        const bcVal = (baseCumArr && bi !== undefined) ? baseCumArr[bi] : null;
        if (bcLo != null && bcHi != null && bcVal != null) {
          cum_p25.push(r1(Math.max(cumSf[todayIdx], cumSf[i] + (bcLo - bcVal))));
          cum_p75.push(r1(Math.max(cumSf[todayIdx], cumSf[i] + (bcHi - bcVal))));
        } else {
          cum_p25.push(cumSf[i]); cum_p75.push(cumSf[i]);
        }
      }
    }

    citiesOut[city.id] = {
      name: city.name,
      alt_m: city.alt_m,
      alt_note: (prevCity && prevCity.alt_note) || city.alt_note,
      amedas_id: city.amedas_id,
      obs_days_jma: prevCity ? prevCity.obs_days_jma : 0,
      obs_anchor_sd: sObsT0,
      ecmwf_raw_t0_sd: r1(sEcT0),
      delta_offset_cm: r1(sObsT0 - sEcT0),
      tmax, tmin, tmean, tmean_p25, tmean_p75,
      sd, sf, prcp, sd_p25, sd_p75, cum_p25, cum_p75
    };
  }

  return {
    schema: 2,
    live_browser: true,
    generated_at: `${jst.label}（实时）`,
    generated_date: todayIso,
    jma_short_temp_days: jmaList ? 3 : 0,
    dates,
    today_idx: todayIdx,
    ecmwf_end_idx: ecmwfEndIdx,
    has_gefs_extended: dates.length - 1 > ecmwfEndIdx,
    jma_p1m: p1mLive || (baseLatest && baseLatest.jma_p1m) || null,
    oni_latest: (baseLatest && baseLatest.oni_latest) || (BASELINES && BASELINES.oni && BASELINES.oni.latest) || null,
    cities: citiesOut
  };
}

async function liveRefresh() {
  const btn = document.getElementById("refresh-btn");
  btn.disabled = true;
  setStatus("loading", "正在直连拉取 Open-Meteo / JMA 实时数据…", "实时拉取中…");
  try {
    if (!BASELINES) {
      try {
        BASELINES = await fetchJson(`./data/baseline.json`, 10000);
      } catch (_) {
        BASELINES = await fetchJson(`./baselines.json`, 10000);
      }
      CAL_IDX = {};
      BASELINES.cal_keys.forEach((k, i) => { CAL_IDX[k] = i; });
    }
    if (!BASE_LATEST) {
      try {
        BASE_LATEST = await fetchJson(`./data/latest.json`, 10000);
      } catch (_) {
        BASE_LATEST = null;
      }
    }

    const jst = getJstNow();
    const lats = CITIES.map(c => c.lat.toFixed(4)).join(",");
    const lons = CITIES.map(c => c.lon.toFixed(4)).join(",");
    const ecmwfUrl = `https://api.open-meteo.com/v1/ecmwf?latitude=${lats}&longitude=${lons}&daily=temperature_2m_max,temperature_2m_min,temperature_2m_mean,snowfall_sum,precipitation_sum&hourly=snow_depth&past_days=31&forecast_days=15&timezone=Asia/Tokyo`;
    const jmaUrl = `https://api.open-meteo.com/v1/jma?latitude=${lats}&longitude=${lons}&daily=temperature_2m_max,temperature_2m_min,temperature_2m_mean&forecast_days=4&timezone=Asia/Tokyo`;
    const p1mUrl = `https://www.jma.go.jp/bosai/season/data/P1M/010100.json`;

    const [ecRes, jmaRes, p1mRes, ...amRes] = await Promise.allSettled([
      fetchJson(ecmwfUrl, 15000),
      fetchJson(jmaUrl, 12000),
      fetchJson(p1mUrl, 10000),
      ...CITIES.map(c => fetchAmedasTodayLive(c, jst))
    ]);

    if (ecRes.status !== "fulfilled") {
      throw new Error("ECMWF live fetch failed: " + ecRes.reason);
    }
    const ecmwfList = Array.isArray(ecRes.value) ? ecRes.value : [ecRes.value];
    if (ecmwfList.length !== CITIES.length) {
      throw new Error("Unexpected ECMWF city count: " + ecmwfList.length);
    }
    const jmaList = jmaRes.status === "fulfilled"
      ? (Array.isArray(jmaRes.value) ? jmaRes.value : [jmaRes.value])
      : null;
    const p1mLive = p1mRes.status === "fulfilled" ? parseJmaP1m(p1mRes.value, p1mUrl) : null;
    const amedasMap = {};
    let amHits = 0;
    CITIES.forEach((c, idx) => {
      const r = amRes[idx];
      if (r && r.status === "fulfilled" && r.value) {
        amedasMap[c.id] = r.value;
        amHits++;
      } else {
        amedasMap[c.id] = null;
      }
    });

    const merged = buildLiveMergedLatest(BASE_LATEST, ecmwfList, jmaList, amedasMap, p1mLive, jst);
    try {
      localStorage.setItem(LIVE_CACHE_KEY, JSON.stringify({ saved_at: Date.now(), payload: merged }));
    } catch (_) { /* ignore storage quota errors */ }

    P = buildModelFromLatest(merged);
    renderAll();
    const amTag = amHits > 0 ? `AMeDAS ${amHits}/${CITIES.length}` : "沿用缓存实况";
    setStatus("live", `实时已刷新 · ${jst.hhmm} JST (${amTag})`, `实时 · ${jst.hhmm}`);
  } catch (err) {
    console.warn("Live refresh failed, falling back to data/latest.json:", err);
    await loadData(true, true);
  } finally {
    btn.disabled = false;
  }
}


/* ==================== JMA Official Weather Warnings (Reiwa 8 / r8 API) ==================== */
const JMA_WARN_CACHE_KEY = "hokkaido_jma_warnings_v3";
const JMA_WARN_CODES = {
  "32": { zh: "暴风雪特别警报", ja: "暴風雪特別警報", level: "emergency", rank: 4 },
  "33": { zh: "大雨特别警报", ja: "大雨特別警報", level: "emergency", rank: 4 },
  "35": { zh: "暴风特别警报", ja: "暴風特別警報", level: "emergency", rank: 4 },
  "36": { zh: "大雪特别警报", ja: "大雪特別警報", level: "emergency", rank: 4 },
  "37": { zh: "波浪特别警报", ja: "波浪特別警報", level: "emergency", rank: 4 },
  "38": { zh: "风暴潮特别警报", ja: "高潮特別警報", level: "emergency", rank: 4 },
  "39": { zh: "地质灾害特别警报", ja: "土砂災害特別警報", level: "emergency", rank: 4 },
  "43": { zh: "大雨危险警报", ja: "大雨危険警報", level: "warning", rank: 3 },
  "48": { zh: "风暴潮危险警报", ja: "高潮危険警報", level: "warning", rank: 3 },
  "49": { zh: "地质灾害危险警报", ja: "土砂災害危険警報", level: "warning", rank: 3 },
  "02": { zh: "暴风雪警报", ja: "暴風雪警報", level: "warning", rank: 2 },
  "03": { zh: "大雨警报", ja: "大雨警報", level: "warning", rank: 2 },
  "04": { zh: "洪水警报", ja: "洪水警報", level: "warning", rank: 2 },
  "05": { zh: "暴风警报", ja: "暴風警報", level: "warning", rank: 2 },
  "06": { zh: "大雪警报", ja: "大雪警報", level: "warning", rank: 2 },
  "07": { zh: "波浪警报", ja: "波浪警報", level: "warning", rank: 2 },
  "08": { zh: "风暴潮警报", ja: "高潮警報", level: "warning", rank: 2 },
  "09": { zh: "地质灾害警报", ja: "土砂災害警報", level: "warning", rank: 2 },
  "10": { zh: "大雨注意报", ja: "大雨注意報", level: "advisory", rank: 1 },
  "12": { zh: "大雪注意报", ja: "大雪注意報", level: "advisory", rank: 1 },
  "13": { zh: "风雪注意报", ja: "風雪注意報", level: "advisory", rank: 1 },
  "14": { zh: "雷电注意报", ja: "雷注意報", level: "advisory", rank: 1 },
  "15": { zh: "强风注意报", ja: "強風注意報", level: "advisory", rank: 1 },
  "16": { zh: "波浪注意报", ja: "波浪注意報", level: "advisory", rank: 1 },
  "17": { zh: "融雪注意报", ja: "融雪注意報", level: "advisory", rank: 1 },
  "18": { zh: "洪水注意报", ja: "洪水注意報", level: "advisory", rank: 1 },
  "19": { zh: "风暴潮注意报", ja: "高潮注意報", level: "advisory", rank: 1 },
  "20": { zh: "浓雾注意报", ja: "濃霧注意報", level: "advisory", rank: 1 },
  "21": { zh: "干燥注意报", ja: "乾燥注意報", level: "advisory", rank: 1 },
  "22": { zh: "雪崩注意报", ja: "なだれ注意報", level: "advisory", rank: 1 },
  "23": { zh: "低温注意报", ja: "低温注意報", level: "advisory", rank: 1 },
  "24": { zh: "霜冻注意报", ja: "霜注意報", level: "advisory", rank: 1 },
  "25": { zh: "结冰注意报", ja: "着氷注意報", level: "advisory", rank: 1 },
  "26": { zh: "积雪附着注意报", ja: "着雪注意報", level: "advisory", rank: 1 },
  "27": { zh: "其他注意报", ja: "その他の注意報", level: "advisory", rank: 1 },
  "29": { zh: "地质灾害注意报", ja: "土砂災害注意報", level: "advisory", rank: 1 }
};

function parseR8OfficeWarnings(bulletins, city) {
  const list = Array.isArray(bulletins) ? bulletins : [];
  const active = [];
  const seenCode = new Set();
  let latestActiveTime = "";
  let latestAnyTime = "";
  let publishingOffice = "";
  const headlines = [];
  const seenHl = new Set();

  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const dt = item.reportDatetime || "";
    if (dt && dt > latestAnyTime) latestAnyTime = dt;
    if (!publishingOffice && item.publishingOffice) publishingOffice = item.publishingOffice;

    const c20 = item.warning && Array.isArray(item.warning.class20Items)
      ? item.warning.class20Items.find(a => a && a.areaCode === city.jma_class20)
      : null;
    if (!c20 || !Array.isArray(c20.kinds)) continue;

    let bulletinHasActive = false;
    for (const k of c20.kinds) {
      if (!k || !k.code) continue;
      if (k.status !== "発表" && k.status !== "継続") continue;
      bulletinHasActive = true;
      const codeStr = String(k.code);
      if (seenCode.has(codeStr)) continue;
      seenCode.add(codeStr);
      const info = JMA_WARN_CODES[codeStr] || { zh: `预警(${codeStr})`, ja: `コード${codeStr}`, level: "advisory", rank: 1 };
      active.push({ ...info, code: codeStr, status: k.status });
    }
    if (bulletinHasActive) {
      if (dt && dt > latestActiveTime) latestActiveTime = dt;
      const hl = (item.headlineText || "").trim();
      if (hl && !seenHl.has(hl)) {
        seenHl.add(hl);
        headlines.push(hl);
      }
    }
  }

  active.sort((a, b) => b.rank - a.rank || a.code.localeCompare(b.code));
  return {
    reportDatetime: latestActiveTime || latestAnyTime,
    publishingOffice,
    headlineText: headlines.join(" "),
    warnings: active
  };
}

function fmtJmaTime(iso) {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    const parts = new Intl.DateTimeFormat("zh-CN", {
      timeZone: "Asia/Tokyo", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false
    }).formatToParts(d);
    const get = t => (parts.find(p => p.type === t) || {}).value || "";
    return `${get("month")}/${get("day")} ${get("hour")}:${get("minute")} JST`;
  } catch (_) {
    return iso.slice(5, 16).replace("T", " ");
  }
}

const JMA_OFFICE_ZH = {
  "札幌管区気象台": "札幌管区气象台",
  "函館地方気象台": "函馆地方气象台",
  "稚内地方気象台": "稚内地方气象台",
  "旭川地方気象台": "旭川地方气象台",
  "室蘭地方気象台": "室兰地方气象台",
  "釧路地方気象台": "钏路地方气象台",
  "帯広測候所": "带广测候所",
  "網走地方気象台": "网走地方气象台"
};

function translateJmaOffice(office) {
  if (!office) return "";
  return JMA_OFFICE_ZH[office] || office
    .replace(/気象台/g, "气象台")
    .replace(/測候所/g, "测候所")
    .replace(/函館/g, "函馆")
    .replace(/室蘭/g, "室兰")
    .replace(/釧路/g, "钏路")
    .replace(/帯広/g, "带广")
    .replace(/網走/g, "网走");
}

function translateJmaHeadlineJa(text) {
  if (!text || !text.trim()) return "";
  const sentences = text.trim().split(/(?<=。)/).map(s => s.trim()).filter(Boolean);
  const translated = sentences.map(raw => {
    let s = raw;
    // Normalize full-width spaces
    s = s.replace(/\u3000+/g, " ");
    // Handle "<region>では、<body...>に(厳重に警戒|警戒|注意)してください。"
    const m = s.match(/^(.+?)では、(.+?)に(厳重に警戒|警戒|注意)してください。?$/);
    let prefix = "";
    let verb = "";
    let body = s;
    if (m) {
      prefix = m[1];
      body = m[2];
      verb = m[3] === "厳重に警戒" ? "严加防范" : m[3] === "警戒" ? "警惕" : "注意";
    }

    const regionMap = [
      ["石狩・空知・後志地方", "石狩、空知、后志地区"],
      ["渡島・檜山地方", "渡岛、桧山地区"],
      ["上川・留萌地方", "上川、留萌地区"],
      ["胆振・日高地方", "胆振、日高地区"],
      ["網走・北見・紋別地方", "网走、北见、纹别地区"],
      ["釧路・根室地方", "钏路、根室地区"],
      ["宗谷地方", "宗谷地区"],
      ["十勝地方", "十胜地区"],
      ["後志", "后志"], ["渡島", "渡岛"], ["檜山", "桧山"],
      ["網走", "网走"], ["紋別", "纹别"], ["釧路", "钏路"], ["十勝", "十胜"],
      ["地方", "地区"], ["北部", "北部"], ["南部", "南部"], ["東部", "东部"], ["西部", "西部"],
      ["沿岸", "沿海"]
    ];
    for (const [a, b] of regionMap) {
      prefix = prefix.split(a).join(b);
      body = body.split(a).join(b);
    }

    // Time expressions
    body = body
      .replace(/(\d+)日明け方まで/g, "$1日凌晨前")
      .replace(/(\d+)日朝まで/g, "$1日早晨前")
      .replace(/(\d+)日昼前まで/g, "$1日中午前")
      .replace(/(\d+)日昼過ぎまで/g, "$1日午后前")
      .replace(/(\d+)日夕方まで/g, "$1日傍晚前")
      .replace(/(\d+)日夜のはじめ頃まで/g, "$1日入夜前")
      .replace(/(\d+)日夜遅くまで/g, "$1日深夜前")
      .replace(/(\d+)日夜まで/g, "$1日夜间前")
      .replace(/明け方まで/g, "至凌晨")
      .replace(/朝まで/g, "至早晨")
      .replace(/昼前まで/g, "至中午前")
      .replace(/昼過ぎまで/g, "至午后")
      .replace(/夕方まで/g, "至傍晚")
      .replace(/夜のはじめ頃まで/g, "至入夜")
      .replace(/夜遅くまで/g, "至深夜")
      .replace(/にかけて/g, "期间");

    // Weather hazard phrases (ordered longest first)
    const phraseMap = [
      ["猛ふぶきや吹きだまりによる交通障害", "强暴风雪及积雪堆造成的交通受阻"],
      ["ふぶきや吹きだまりによる交通障害", "暴风雪及积雪堆造成的交通受阻"],
      ["吹きだまりによる交通障害", "风吹积雪堆造成的交通受阻"],
      ["大雪による交通障害", "大雪造成的交通受阻"],
      ["大雪や電線等への着雪", "大雪及电线等积雪附着"],
      ["電線等への着雪", "电线等积雪附着"],
      ["農作物や農業施設の管理", "农作物及农业设施防护"],
      ["濃霧による視程障害", "浓雾导致的能见度下降"],
      ["視程障害", "能见度下降"],
      ["竜巻などの激しい突風", "龙卷风等剧烈阵风"],
      ["急な強い雨", "突发性强降雨"],
      ["落雷", "雷电"],
      ["ひょう", "冰雹"],
      ["暴風雪", "暴风雪"],
      ["暴風", "暴风"],
      ["強風", "强风"],
      ["風雪", "风雪"],
      ["大雪", "大雪"],
      ["着雪", "积雪附着"],
      ["着氷", "结冰"],
      ["なだれ", "雪崩"],
      ["融雪による土砂災害", "融雪引发的地质灾害"],
      ["融雪", "融雪"],
      ["土砂災害", "地质灾害"],
      ["低い土地の浸水", "低洼地区积水"],
      ["河川の増水", "河水上涨"],
      ["高波", "大浪"],
      ["高潮", "风暴潮"],
      ["低温", "低温"],
      ["水道管の凍結", "水管结冰"],
      ["路面の凍結", "路面结冰"],
      ["凍結", "结冰"],
      ["空気の乾燥による火の取り扱い", "空气干燥引发的用火安全"],
      ["乾燥", "空气干燥"],
      ["霜", "霜冻"],
      ["大雨", "大雨"],
      ["、また、", "；此外，"],
      ["また、", "此外，"],
      ["による", "导致的"],
      ["や", "、"],
      ["に注意してください。", "请注意。"],
      ["に警戒してください。", "请警惕。"],
      ["に厳重に警戒してください。", "请严加防范。"],
      ["では、", "："]
    ];
    for (const [a, b] of phraseMap) {
      body = body.split(a).join(b);
    }
    body = body.replace(/雷(?!电)/g, "雷电").replace(/、{2,}/g, "、").replace(/は、/g, "，");
    if (m) {
      return `${prefix}请${verb}${body}。`;
    }
    return body;
  });
  return translated.join(" ");
}

function translateJrNoticeJa(text) {
  if (!text || !text.trim()) return "";
  const rules = [
    ["車両不具合が発生した影響により、", "受车辆故障影响，"],
    ["車両不具合の影響により、", "受车辆故障影响，"],
    ["大雪の影響により、", "受大雪影响，"],
    ["暴風雪の影響により、", "受暴风雪影响，"],
    ["悪天候の影響により、", "受恶劣天气影响，"],
    ["強風の影響により、", "受强风影响，"],
    ["除雪作業のため、", "因除雪作业，"],
    ["除雪作業の影響により、", "受除雪作业影响，"],
    ["線路点検の影響により、", "受线路检查影响，"],
    ["信号設備点検の影響により、", "受信号设备检修影响，"],
    ["鹿と衝突した影響により、", "受列车撞鹿影响，"],
    ["一部列車に運休または遅れが発生しています。", "部分列车出现停运或延误。"],
    ["一部列車に運休や遅れが発生しています。", "部分列车出现停运或延误。"],
    ["一部の列車に運休または遅れが発生しています。", "部分列车出现停运或延误。"],
    ["一部列車に遅れが発生しています。", "部分列车出现延误。"],
    ["一部列車に運休が発生しています。", "部分列车停运。"],
    ["運転を見合わせています。", "目前暂停运行。"],
    ["終日運転を見合わせます。", "全天暂停运行。"],
    ["運休または遅れ", "停运或延误"],
    ["運休や遅れ", "停运或延误"],
    ["運転見合わせ", "暂停运行"],
    ["運休", "停运"],
    ["遅れ", "延误"],
    ["車両不具合", "车辆故障"],
    ["暴風雪", "暴风雪"],
    ["悪天候", "恶劣天气"],
    ["強風", "强风"],
    ["除雪作業", "除雪作业"],
    ["列車", "列车"]
  ];
  let out = text.trim();
  for (const [a, b] of rules) out = out.split(a).join(b);
  return out;
}

function renderJmaWarnings(resultsMap, fetchedAt) {
  const grid = document.getElementById("jma-warn-grid");
  const meta = document.getElementById("jma-warn-meta");
  const hlBox = document.getElementById("jma-warn-headlines");
  if (!grid || !meta) return;

  let activeCities = 0;
  let okCount = 0;
  let latestReport = "";
  const headlines = [];
  const seenHl = new Set();

  grid.innerHTML = "";
  CITIES.forEach((city) => {
    const res = resultsMap[city.id];
    const a = document.createElement("a");
    a.className = "warn-city";
    a.href = `https://www.jma.go.jp/bosai/warning/#area_type=class20s&area_code=${city.jma_class20}`;
    a.target = "_blank";
    a.rel = "noopener noreferrer";

    const top = document.createElement("div");
    top.className = "warn-city-top";
    top.innerHTML = `<span class="warn-city-name">${city.name}</span><span class="warn-city-region">${city.jma_region}</span>`;

    const badges = document.createElement("div");
    badges.className = "warn-badges";

    if (!res || res.error) {
      badges.innerHTML = `<span class="w-pill err">暂未获取</span>`;
    } else {
      okCount++;
      if (res.reportDatetime && res.reportDatetime > latestReport) latestReport = res.reportDatetime;
      const list = res.warnings || [];
      if (list.length === 0) {
        a.classList.add("lvl-clear");
        badges.innerHTML = `<span class="w-pill clear">✓ 无预警</span>`;
      } else {
        activeCities++;
        const topLvl = list[0].level;
        a.classList.add(`lvl-${topLvl}`);
        list.forEach((w) => {
          const sp = document.createElement("span");
          sp.className = `w-pill ${w.level}`;
          sp.title = `${w.ja}（${w.status}）`;
          sp.textContent = w.zh;
          badges.appendChild(sp);
        });
        if (res.headlineText && res.headlineText.trim()) {
          const key = `${res.publishingOffice || city.name}:${res.headlineText.trim()}`;
          if (!seenHl.has(key)) {
            seenHl.add(key);
            headlines.push({ office: res.publishingOffice || city.name, text: res.headlineText.trim() });
          }
        }
      }
    }

    a.appendChild(top);
    a.appendChild(badges);
    grid.appendChild(a);
  });

  if (okCount === 0) {
    meta.textContent = "JMA 预警接口暂时不可达 · 请点击右侧查看官网";
  } else {
    const timeLabel = latestReport ? fmtJmaTime(latestReport) : (fetchedAt ? fmtJmaTime(new Date(fetchedAt).toISOString()) : "");
    const summary = activeCities > 0 ? `当前 ${activeCities}/${CITIES.length} 城有生效预警` : "七城当前均无气象预警";
    meta.textContent = `${summary}${timeLabel ? " · JMA 发布：" + timeLabel : ""} · 点击城市查详情`;
  }

  if (hlBox) {
    if (headlines.length > 0) {
      hlBox.innerHTML = headlines.map(h => {
        const officeZh = translateJmaOffice(h.office);
        const textZh = translateJmaHeadlineJa(h.text);
        const origHtml = (textZh && textZh !== h.text)
          ? `<details class="orig-toggle"><summary>日文原文</summary><span class="orig-text">${h.office}：${h.text}</span></details>`
          : "";
        return `<div class="warn-headline-item"><strong>${officeZh}</strong>：${textZh}${origHtml}</div>`;
      }).join("");
      hlBox.classList.add("show");
    } else {
      hlBox.innerHTML = "";
      hlBox.classList.remove("show");
    }
  }
}

async function loadJmaWarnings(forceLive = false) {
  const meta = document.getElementById("jma-warn-meta");
  if (!forceLive) {
    try {
      const cached = JSON.parse(localStorage.getItem(JMA_WARN_CACHE_KEY) || "null");
      if (cached && cached.data && (Date.now() - cached.saved_at) < 10 * 60 * 1000) {
        renderJmaWarnings(cached.data, cached.saved_at);
        return;
      }
    } catch (_) {}
  }
  if (meta) meta.textContent = "正在直连日本气象厅（JMA）拉取七城最新预警…";

  const settled = await Promise.allSettled(
    CITIES.map(c => fetchJson(`https://www.jma.go.jp/bosai/warning/data/r8/${c.jma_office}.json`, 10000))
  );
  const resultsMap = {};
  let anyOk = false;
  CITIES.forEach((city, idx) => {
    const r = settled[idx];
    if (r && r.status === "fulfilled" && Array.isArray(r.value)) {
      anyOk = true;
      resultsMap[city.id] = parseR8OfficeWarnings(r.value, city);
    } else {
      resultsMap[city.id] = { error: true };
    }
  });

  if (anyOk) {
    const nowTs = Date.now();
    try {
      localStorage.setItem(JMA_WARN_CACHE_KEY, JSON.stringify({ saved_at: nowTs, data: resultsMap }));
    } catch (_) {}
    renderJmaWarnings(resultsMap, nowTs);
  } else {
    renderJmaWarnings(resultsMap, null);
  }
}
