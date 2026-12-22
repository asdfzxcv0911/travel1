/**
 * ============================================================================
 * 智慧旅遊計畫 - 航班登機證專業美化外掛 (flight-plugin.js)
 * 架構：IIFE + Vue 3 Instance Safe Hooking + Isolated DOM Injection
 * 特點：完全不修改 index.html 與 travel-plugin.js，隨時可獨立熱插拔
 * 內含 6 大專業旅遊 App 級功能：
 *   1. 🎨 航空公司專屬品牌漸層換膚（星宇/長榮/華航/虎航/JAL/ANA/樂桃/國泰/大韓/酷航/亞航等）
 *   2. 🎫 Apple Wallet 質感登機證票卡（打孔缺口、飛行弧線軌道、條碼頁尾、手機版零亂跨行）
 *   3. 📊 頂部 Flighty 風格全航程飛行總覽儀表板（航段統計、串聯航線、起飛倒數與報到提醒）
 *   4. 🔐 獨立「機票訂單編號」隱私收納匣（僅主編者可見、相同訂單自動合併、支援一鍵遮蔽與複製）
 *   5. ⚡ 快捷動作列（航班編號點擊即複製、各航空官方線上報到、即時航班動態查詢）
 *   6. 📱 全螢幕大字體登機證模式（支援多航段左右切換、點擊憑證直接呼叫原版放大鏡）
 * ============================================================================
 */
(() => {
  'use strict';

  // 防止重複載入
  if (window.__SMART_FLIGHT_PLUGIN_LOADED__) return;
  window.__SMART_FLIGHT_PLUGIN_LOADED__ = true;

  // ==========================================================================
  // 1. 外掛獨立狀態管理
  // ==========================================================================
  const state = {
    vm: null,
    proMode: true,          // true: 登機證專業視圖 | false: 原始卡片視圖
    maskOrderNo: false,     // 訂單編號隱私遮蔽開關
    orderDrawerOpen: true,  // 機票訂單編號收納匣展開狀態
    modalFlightIdx: null,   // 全螢幕登機證檢視索引 (null 表示關閉)
    renderTimer: null,
    toastTimer: null,
    bodyPrevOverflow: '',
    htmlPrevOverflow: '',
    nativeViewEl: null
  };

  let overlayRootEl = null;
  let modalHostEl = null;
  let toastEl = null;

  // ==========================================================================
  // 2. 基礎工具與航空公司品牌資料庫
  // ==========================================================================
  function esc(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function copyText(text) {
    const str = String(text || '').trim();
    if (!str) return Promise.resolve(false);
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(str).then(() => true).catch(() => fallbackCopy(str));
    }
    return Promise.resolve(fallbackCopy(str));
  }

  function fallbackCopy(str) {
    try {
      const ta = document.createElement('textarea');
      ta.value = str;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) {
      return false;
    }
  }

  /**
   * 依航空公司名稱與航段方向取得專屬品牌色、簡稱與官方線上報到網址
   */
  function getAirlineBrand(airline, bound) {
    const name = String(airline || '').trim();
    const upper = name.toUpperCase();

    if (name.includes('星宇') || upper.includes('STARLUX')) {
      return {
        shortName: 'STARLUX 星宇航空',
        grad: 'linear-gradient(135deg, #18181b 0%, #3b2f24 55%, #8f6f46 100%)',
        accent: '#9a7649', soft: '#faf6f0', border: '#e6d5bc', text: '#6e522e',
        checkinUrl: 'https://www.starlux-airlines.com/zh-TW/check-in'
      };
    }
    if (name.includes('長榮') || upper.includes('EVA')) {
      return {
        shortName: 'EVA AIR 長榮航空',
        grad: 'linear-gradient(135deg, #004d2c 0%, #007a45 60%, #059657 100%)',
        accent: '#007a45', soft: '#ecfdf5', border: '#a7f3d0', text: '#065f46',
        checkinUrl: 'https://booking.evaair.com/flyeva/EVA/B2C/check-in.aspx?lang=zh-tw'
      };
    }
    if (name.includes('中華') || name.includes('華航') || upper.includes('CHINA AIRLINES')) {
      return {
        shortName: 'CHINA AIRLINES 中華航空',
        grad: 'linear-gradient(135deg, #1b3668 0%, #2c4c8c 58%, #9b2c6b 100%)',
        accent: '#23427d', soft: '#eff6ff', border: '#bfdbfe', text: '#1e3a8a',
        checkinUrl: 'https://www.china-airlines.com/tw/zh/fly/prepare-for-the-fly/check-in/online-check-in'
      };
    }
    if (name.includes('虎航') || upper.includes('TIGERAIR')) {
      return {
        shortName: 'tigerair 台灣虎航',
        grad: 'linear-gradient(135deg, #1f2937 0%, #9a3412 52%, #f59e0b 100%)',
        accent: '#d97706', soft: '#fffbeb', border: '#fde68a', text: '#92400e',
        checkinUrl: 'https://www.tigerairtw.com/zh-tw/ready-to-go/check-in'
      };
    }
    if (name.includes('日本航空') || upper.includes('JAL')) {
      return {
        shortName: 'JAL 日本航空',
        grad: 'linear-gradient(135deg, #881337 0%, #c8102e 60%, #e11d48 100%)',
        accent: '#c8102e', soft: '#fef2f2', border: '#fecaca', text: '#991b1b',
        checkinUrl: 'https://www.jal.co.jp/tw/zhtw/inter/boarding/qui/'
      };
    }
    if (name.includes('全日空') || upper.includes('ANA')) {
      return {
        shortName: 'ANA 全日空',
        grad: 'linear-gradient(135deg, #0b2242 0%, #13448c 60%, #0284c7 100%)',
        accent: '#13448c', soft: '#eff6ff', border: '#bae6fd', text: '#1e3a8a',
        checkinUrl: 'https://www.ana.co.jp/zh/tw/travel-information/online-check-in/'
      };
    }
    if (name.includes('樂桃') || upper.includes('PEACH')) {
      return {
        shortName: 'Peach 樂桃航空',
        grad: 'linear-gradient(135deg, #701a75 0%, #c026d3 55%, #ec4899 100%)',
        accent: '#c026d3', soft: '#fdf4ff', border: '#f5d0fe', text: '#86198f',
        checkinUrl: 'https://www.flypeach.com/tw/lm/ai/airports/how_to_checkin'
      };
    }
    if (name.includes('國泰') || upper.includes('CATHAY')) {
      return {
        shortName: 'CATHAY PACIFIC 國泰航空',
        grad: 'linear-gradient(135deg, #00463f 0%, #006564 60%, #0d9488 100%)',
        accent: '#006564', soft: '#f0fdfa', border: '#99f6e4', text: '#115e59',
        checkinUrl: 'https://www.cathaypacific.com/cx/zh_TW/manage-booking/check-in/check-in-now.html'
      };
    }
    if (name.includes('大韓') || upper.includes('KOREAN')) {
      return {
        shortName: 'KOREAN AIR 大韓航空',
        grad: 'linear-gradient(135deg, #0369a1 0%, #0284c7 55%, #38bdf8 100%)',
        accent: '#0284c7', soft: '#f0f9ff', border: '#bae6fd', text: '#075985',
        checkinUrl: 'https://www.koreanair.com/tw/zh-hk/airport/check-in/online-check-in'
      };
    }
    if (name.includes('酷航') || upper.includes('SCOOT')) {
      return {
        shortName: 'Scoot 酷航',
        grad: 'linear-gradient(135deg, #422006 0%, #a16207 55%, #eab308 100%)',
        accent: '#ca8a04', soft: '#fefce8', border: '#fde047', text: '#854d0e',
        checkinUrl: 'https://checkin.flyscoot.com/'
      };
    }
    if (name.includes('亞洲航空') || upper.includes('AIRASIA')) {
      return {
        shortName: 'AirAsia 亞洲航空',
        grad: 'linear-gradient(135deg, #991b1b 0%, #dc2626 55%, #f43f5e 100%)',
        accent: '#dc2626', soft: '#fff1f2', border: '#fecdd3', text: '#9f1239',
        checkinUrl: 'https://www.airasia.com/check-in/zh/tw'
      };
    }
    if (name.includes('華信') || upper.includes('MANDARIN')) {
      return {
        shortName: 'Mandarin 華信航空',
        grad: 'linear-gradient(135deg, #1e3a8a 0%, #0284c7 100%)',
        accent: '#0284c7', soft: '#f0f9ff', border: '#bae6fd', text: '#0c4a6e',
        checkinUrl: 'https://www.mandarin-airlines.com/'
      };
    }
    if (name.includes('立榮') || upper.includes('UNI AIR')) {
      return {
        shortName: 'UNI AIR 立榮航空',
        grad: 'linear-gradient(135deg, #065f46 0%, #10b981 100%)',
        accent: '#059669', soft: '#ecfdf5', border: '#a7f3d0', text: '#065f46',
        checkinUrl: 'https://www.uniair.com.tw/'
      };
    }

    // 預設依去程/回程/國內線/中轉自動配色
    const fallbackUrl = name
      ? `https://www.google.com/search?q=${encodeURIComponent(name + ' 線上報到 online check in')}`
      : 'https://www.google.com/search?q=online+check+in';

    if (bound === '回程') {
      return {
        shortName: name || '回程航班',
        grad: 'linear-gradient(135deg, #9f1239 0%, #e11d48 60%, #fb7185 100%)',
        accent: '#e11d48', soft: '#fff1f2', border: '#fecdd3', text: '#9f1239',
        checkinUrl: fallbackUrl
      };
    }
    if (bound === '國內線') {
      return {
        shortName: name || '國內線航班',
        grad: 'linear-gradient(135deg, #065f46 0%, #059669 60%, #10b981 100%)',
        accent: '#059669', soft: '#ecfdf5', border: '#a7f3d0', text: '#065f46',
        checkinUrl: fallbackUrl
      };
    }
    if (bound === '中轉') {
      return {
        shortName: name || '中轉航班',
        grad: 'linear-gradient(135deg, #3730a3 0%, #4f46e5 60%, #6366f1 100%)',
        accent: '#4f46e5', soft: '#eef2ff', border: '#c7d2fe', text: '#3730a3',
        checkinUrl: fallbackUrl
      };
    }
    return {
      shortName: name || '國際航班',
      grad: 'linear-gradient(135deg, #1e3a8a 0%, #2563eb 60%, #3b82f6 100%)',
      accent: '#2563eb', soft: '#eff6ff', border: '#bfdbfe', text: '#1e40af',
      checkinUrl: fallbackUrl
    };
  }

  function getBoundIcon(bound) {
    if (bound === '回程') return '🛬';
    if (bound === '國內線') return '✈️';
    if (bound === '中轉') return '🔄';
    return '🛫';
  }

  /**
   * 查詢即時航班動態連結（帶入航空公司＋航班編號）
   */
  function buildFlightStatusUrl(flight) {
    const q = [flight.bookingRef || flight.flightNo || '', flight.airline || '', 'flight status'].filter(Boolean).join(' ');
    return `https://www.google.com/search?q=${encodeURIComponent(q || 'flight status')}`;
  }

  /**
   * 解析航班日期為當地零點時間戳，用於計算精準起飛倒數
   */
  function parseFlightDateMs(depDateStr, tripStartDate) {
    if (!depDateStr) return null;
    const nums = String(depDateStr).trim().split(/[-/.]/).map(n => parseInt(n, 10)).filter(n => !isNaN(n));
    if (nums.length >= 3 && nums[0] > 1000) {
      return new Date(nums[0], nums[1] - 1, nums[2]).getTime();
    }
    if (nums.length === 2) {
      let yr = new Date().getFullYear();
      if (tripStartDate) {
        const y = parseInt(String(tripStartDate).slice(0, 4), 10);
        if (!isNaN(y) && y > 2000) yr = y;
      }
      return new Date(yr, nums[0] - 1, nums[1]).getTime();
    }
    return null;
  }

  /**
   * 計算全航程串聯路線與最近一段起飛倒數
   */
  function computeFlightSummary(flights, tripStartDate) {
    const routeChain = [];
    flights.forEach(f => {
      const dep = (f.depCode || '').trim().toUpperCase();
      const arr = (f.arrCode || '').trim().toUpperCase();
      if (dep && routeChain[routeChain.length - 1] !== dep) routeChain.push(dep);
      if (arr && routeChain[routeChain.length - 1] !== arr) routeChain.push(arr);
    });

    const now = new Date();
    const todayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    let upcoming = null;
    let hasDatedFlight = false;

    flights.forEach(f => {
      const ms = parseFlightDateMs(f.depDate, tripStartDate);
      if (ms === null) return;
      hasDatedFlight = true;
      const diffDays = Math.round((ms - todayMs) / 86400000);
      if (diffDays >= 0) {
        if (!upcoming || diffDays < upcoming.diffDays) {
          upcoming = { flight: f, diffDays };
        }
      }
    });

    let countdown = { type: 'none', text: '📅 填寫航班日期後將自動顯示起飛倒數提醒' };
    if (upcoming) {
      const f = upcoming.flight;
      const legLabel = `${f.bound || '去程'}${f.depCode && f.arrCode ? ` (${f.depCode}➔${f.arrCode})` : ''}`;
      if (upcoming.diffDays === 0) {
        countdown = {
          type: 'today',
          text: `🚨 今日起飛！${legLabel}${f.depTime ? ' ' + f.depTime : ''} · 建議提前 2.5～3 小時報到`
        };
      } else if (upcoming.diffDays === 1) {
        countdown = {
          type: 'soon',
          text: `⏰ 明天起飛！${legLabel}${f.depTime ? ' ' + f.depTime : ''} · 別忘記辦理線上報到與檢查護照`
        };
      } else {
        countdown = {
          type: 'future',
          text: `⏳ 距離 ${legLabel} 起飛還有 ${upcoming.diffDays} 天`
        };
      }
    } else if (hasDatedFlight) {
      countdown = { type: 'done', text: '✨ 本趟旅程所有航班皆已順利完成' };
    }

    return { routeChain, countdown };
  }

  /**
   * 將相同機票訂單編號自動合併整理（僅主編者可見）
   */
  function collectOrderGroups(flights) {
    const map = new Map();
    flights.forEach((f, idx) => {
      const raw = String(f.orderNo || '').trim();
      if (!raw) return;
      const key = raw.toUpperCase();
      const segLabel = `${f.bound || `第${idx + 1}段`}${f.depCode && f.arrCode ? ` ${f.depCode}➔${f.arrCode}` : ''}`;
      if (!map.has(key)) {
        map.set(key, { orderNo: raw, airline: f.airline || '', segments: [segLabel] });
      } else {
        map.get(key).segments.push(segLabel);
      }
    });
    return Array.from(map.values());
  }

  function maskCode(str) {
    const s = String(str || '').trim();
    if (s.length <= 3) return '•••';
    return '•'.repeat(Math.max(3, s.length - 3)) + s.slice(-3);
  }

  /**
   * 產生極具登機證質感的決定性 SVG 裝飾條碼
   */
  function buildBarcodeSvg(seedStr) {
    const seed = String(seedStr || 'SMARTTRAVEL2026');
    let hash = 2166136261;
    for (let i = 0; i < seed.length; i++) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const bars = [];
    let x = 0;
    for (let i = 0; i < 48; i++) {
      hash = Math.imul(hash ^ (i * 31 + 17), 16777619);
      const w = ((hash >>> 0) % 3) + 1;
      const gap = (((hash >>> 4) % 2) + 1);
      bars.push(`<rect x="${x}" y="0" width="${w}" height="24" rx="0.5" />`);
      x += w + gap;
    }
    return `<svg viewBox="0 0 ${x} 24" class="sfp-barcode-svg" preserveAspectRatio="none" aria-hidden="true">${bars.join('')}</svg>`;
  }

  /**
   * 飛行弧線 SVG 視覺軌道
   */
  function buildFlightArcSvg(accentColor) {
    return `
      <svg viewBox="0 0 120 34" class="sfp-arc-svg" aria-hidden="true">
        <path d="M 8 28 Q 60 -2 112 28" fill="none" stroke="${esc(accentColor)}" stroke-opacity="0.32" stroke-width="2" stroke-dasharray="4 4" stroke-linecap="round"/>
        <circle cx="8" cy="28" r="3" fill="${esc(accentColor)}" />
        <circle cx="112" cy="28" r="3" fill="#ffffff" stroke="${esc(accentColor)}" stroke-width="2" />
      </svg>
    `;
  }

  // ==========================================================================
  // 3. 專屬隔離樣式表注入（sfp- 命名空間，手機寬度零亂跨行設計）
  // ==========================================================================
  function injectStyles() {
    if (document.getElementById('sfp-plugin-styles')) return;
    const style = document.createElement('style');
    style.id = 'sfp-plugin-styles';
    style.textContent = `
      /* 安全隱藏原生航班清單（僅在登機證檢視模式且無編輯中航班時套用） */
      [data-sfp-hidden="1"] {
        display: none !important;
      }

      #sfp-inline-stage, #sfp-inline-stage *,
      #sfp-overlay-root, #sfp-overlay-root * {
        box-sizing: border-box;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang TC", "Microsoft JhengHei", sans-serif;
      }

      #sfp-inline-stage {
        margin-bottom: 16px;
      }

      /* 頂部控制列 */
      .sfp-topbar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin-bottom: 14px;
        padding: 0 4px;
      }
      .sfp-title {
        margin: 0;
        font-size: 20px;
        font-weight: 900;
        color: #1e293b;
        display: flex;
        align-items: center;
        gap: 7px;
        white-space: nowrap;
      }
      .sfp-top-actions {
        display: flex;
        align-items: center;
        gap: 7px;
        flex-wrap: wrap;
      }
      .sfp-seg-toggle {
        display: inline-flex;
        background: #e2e8f0;
        padding: 3px;
        border-radius: 12px;
        gap: 2px;
      }
      .sfp-seg-btn {
        border: none;
        background: transparent;
        color: #475569;
        font-size: 11.5px;
        font-weight: 800;
        padding: 5px 10px;
        border-radius: 9px;
        cursor: pointer;
        white-space: nowrap;
        transition: all 0.16s ease;
      }
      .sfp-seg-btn.sfp-on {
        background: #ffffff;
        color: #0f172a;
        box-shadow: 0 2px 6px rgba(15, 23, 42, 0.1);
      }
      .sfp-add-btn {
        border: none;
        background: linear-gradient(135deg, #2563eb, #1d4ed8);
        color: #ffffff;
        font-size: 12.5px;
        font-weight: 800;
        padding: 7px 13px;
        border-radius: 12px;
        cursor: pointer;
        white-space: nowrap;
        box-shadow: 0 4px 12px rgba(37, 99, 235, 0.24);
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }
      .sfp-add-btn:hover { filter: brightness(1.06); }

      /* 編輯模式提示條 / 原版切換條 */
      .sfp-mode-banner {
        background: #eff6ff;
        border: 1.5px solid #bfdbfe;
        border-radius: 14px;
        padding: 10px 13px;
        margin-bottom: 12px;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .sfp-mode-banner-text {
        font-size: 12px;
        font-weight: 800;
        color: #1e40af;
        line-height: 1.45;
      }
      .sfp-mode-banner-btn {
        border: none;
        background: #2563eb;
        color: #ffffff;
        border-radius: 10px;
        padding: 6px 12px;
        font-size: 12px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .sfp-mode-banner-btn:hover { background: #1d4ed8; }

      /* Flighty 風格頂部總覽儀表板 */
      .sfp-dash {
        background: linear-gradient(135deg, #0f172a 0%, #1e293b 65%, #334155 100%);
        color: #ffffff;
        border-radius: 22px;
        padding: 15px 16px;
        margin-bottom: 14px;
        box-shadow: 0 12px 28px rgba(15, 23, 42, 0.16);
        border: 1px solid rgba(255, 255, 255, 0.1);
      }
      .sfp-dash-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 10px;
      }
      .sfp-dash-label {
        font-size: 11px;
        font-weight: 800;
        color: #94a3b8;
        letter-spacing: 0.6px;
        text-transform: uppercase;
        white-space: nowrap;
      }
      .sfp-dash-count {
        background: rgba(255, 255, 255, 0.14);
        border: 1px solid rgba(255, 255, 255, 0.18);
        color: #f8fafc;
        border-radius: 999px;
        padding: 2px 10px;
        font-size: 11px;
        font-weight: 800;
        white-space: nowrap;
      }
      .sfp-chain-row {
        display: flex;
        align-items: center;
        gap: 6px;
        overflow-x: auto;
        scrollbar-width: none;
        padding-bottom: 2px;
        margin-bottom: 10px;
      }
      .sfp-chain-row::-webkit-scrollbar { display: none; }
      .sfp-chain-code {
        background: rgba(255, 255, 255, 0.12);
        border: 1px solid rgba(255, 255, 255, 0.18);
        color: #ffffff;
        border-radius: 10px;
        padding: 4px 10px;
        font-size: 15px;
        font-weight: 900;
        letter-spacing: 0.8px;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .sfp-chain-arrow {
        color: #38bdf8;
        font-size: 13px;
        font-weight: 900;
        flex-shrink: 0;
      }
      .sfp-countdown {
        border-radius: 12px;
        padding: 8px 11px;
        font-size: 12px;
        font-weight: 800;
        line-height: 1.45;
      }
      .sfp-cd-future {
        background: rgba(56, 189, 248, 0.14);
        border: 1px solid rgba(56, 189, 248, 0.3);
        color: #bae6fd;
      }
      .sfp-cd-soon {
        background: rgba(251, 191, 36, 0.18);
        border: 1px solid rgba(251, 191, 36, 0.38);
        color: #fef08a;
      }
      .sfp-cd-today {
        background: rgba(244, 63, 94, 0.24);
        border: 1px solid rgba(251, 113, 133, 0.5);
        color: #fecdd3;
      }
      .sfp-cd-done, .sfp-cd-none {
        background: rgba(255, 255, 255, 0.08);
        border: 1px solid rgba(255, 255, 255, 0.14);
        color: #cbd5e1;
      }

      /* 獨立「🔐 機票訂單編號」隱私收納匣（僅主編者可見、不在登機證上） */
      .sfp-order-vault {
        background: #ffffff;
        border: 1.5px solid #e2e8f0;
        border-radius: 18px;
        margin-bottom: 16px;
        overflow: hidden;
        box-shadow: 0 4px 14px rgba(15, 23, 42, 0.04);
      }
      .sfp-vault-head {
        padding: 11px 14px;
        background: #f8fafc;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        cursor: pointer;
      }
      .sfp-vault-title {
        font-size: 12.5px;
        font-weight: 900;
        color: #334155;
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
      }
      .sfp-vault-badge {
        background: #e2e8f0;
        color: #475569;
        border-radius: 999px;
        padding: 1px 7px;
        font-size: 10px;
        font-weight: 800;
        white-space: nowrap;
      }
      .sfp-vault-controls {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }
      .sfp-vault-mask-btn {
        border: 1px solid #cbd5e1;
        background: #ffffff;
        color: #475569;
        border-radius: 8px;
        padding: 3px 8px;
        font-size: 11px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
      }
      .sfp-vault-mask-btn:hover { background: #f1f5f9; }
      .sfp-vault-body {
        padding: 10px 14px 12px;
        border-top: 1px dashed #e2e8f0;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .sfp-order-row {
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 12px;
        padding: 9px 11px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .sfp-order-info {
        flex: 1;
        min-width: 0;
      }
      .sfp-order-segs {
        font-size: 11px;
        font-weight: 800;
        color: #64748b;
        line-height: 1.4;
      }
      .sfp-order-code {
        font-size: 14px;
        font-weight: 900;
        color: #0f172a;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        letter-spacing: 0.6px;
        margin-top: 2px;
        word-break: break-all;
      }
      .sfp-copy-mini {
        border: 1.5px solid #bfdbfe;
        background: #eff6ff;
        color: #1d4ed8;
        border-radius: 9px;
        padding: 6px 10px;
        font-size: 11.5px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .sfp-copy-mini:hover { background: #dbeafe; }

      /* Apple Wallet 登機證票卡列表 */
      .sfp-pass-list {
        display: flex;
        flex-direction: column;
        gap: 18px;
      }
      .sfp-pass {
        background: #ffffff;
        border-radius: 26px;
        box-shadow: 0 12px 32px rgba(15, 23, 42, 0.09);
        border: 1px solid #e2e8f0;
        overflow: hidden;
        position: relative;
        transition: transform 0.2s ease, box-shadow 0.2s ease;
      }
      .sfp-pass:hover {
        box-shadow: 0 16px 38px rgba(15, 23, 42, 0.13);
      }

      /* 票頭（航空公司專屬品牌色） */
      .sfp-pass-head {
        padding: 15px 16px 14px;
        color: #ffffff;
        position: relative;
      }
      .sfp-head-row1 {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .sfp-bound-group {
        display: flex;
        align-items: center;
        gap: 7px;
        min-width: 0;
      }
      .sfp-bound-pill {
        background: rgba(255, 255, 255, 0.22);
        border: 1px solid rgba(255, 255, 255, 0.28);
        color: #ffffff;
        border-radius: 999px;
        padding: 2px 9px;
        font-size: 11.5px;
        font-weight: 900;
        white-space: nowrap;
      }
      .sfp-date-text {
        font-size: 13.5px;
        font-weight: 900;
        letter-spacing: 0.3px;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }
      .sfp-card-edit-btns {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-shrink: 0;
      }
      .sfp-icon-btn {
        width: 28px;
        height: 28px;
        border-radius: 9px;
        border: 1px solid rgba(255, 255, 255, 0.22);
        background: rgba(0, 0, 0, 0.2);
        color: #ffffff;
        font-size: 12px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        transition: background 0.15s ease;
      }
      .sfp-icon-btn:hover { background: rgba(0, 0, 0, 0.38); }
      .sfp-icon-btn.sfp-del:hover { background: #ef4444; border-color: #ef4444; }

      .sfp-head-row2 {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-top: 10px;
      }
      .sfp-airline-name {
        font-size: 14.5px;
        font-weight: 900;
        letter-spacing: 0.3px;
        line-height: 1.25;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .sfp-flightno-chip {
        border: 1px solid rgba(255, 255, 255, 0.34);
        background: rgba(255, 255, 255, 0.18);
        color: #ffffff;
        border-radius: 10px;
        padding: 4px 10px;
        font-size: 13px;
        font-weight: 900;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        letter-spacing: 0.8px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 5px;
        white-space: nowrap;
        flex-shrink: 0;
        transition: background 0.15s ease, transform 0.12s ease;
      }
      .sfp-flightno-chip:hover { background: rgba(255, 255, 255, 0.28); }
      .sfp-flightno-chip:active { transform: scale(0.95); }

      /* 核心起降路線區（手機寬度完美對齊零亂跨行） */
      .sfp-route-core {
        padding: 18px 14px 16px;
        background: #ffffff;
        display: grid;
        grid-template-columns: minmax(0, 1fr) 92px minmax(0, 1fr);
        align-items: center;
        gap: 6px;
        text-align: center;
      }
      @media (min-width: 520px) {
        .sfp-route-core {
          padding: 20px 22px 18px;
          grid-template-columns: minmax(0, 1fr) 128px minmax(0, 1fr);
          gap: 10px;
        }
      }
      .sfp-port-col {
        min-width: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
      }
      .sfp-port-role {
        font-size: 10px;
        font-weight: 800;
        color: #94a3b8;
        letter-spacing: 0.6px;
        text-transform: uppercase;
        white-space: nowrap;
      }
      .sfp-port-code {
        font-size: 32px;
        font-weight: 900;
        letter-spacing: 1px;
        line-height: 1.1;
        margin-top: 2px;
        white-space: nowrap;
      }
      @media (min-width: 520px) {
        .sfp-port-code { font-size: 40px; }
      }
      .sfp-port-loc {
        font-size: 11.5px;
        font-weight: 700;
        color: #64748b;
        margin-top: 3px;
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .sfp-port-time {
        font-size: 22px;
        font-weight: 900;
        color: #0f172a;
        margin-top: 8px;
        line-height: 1;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }
      @media (min-width: 520px) {
        .sfp-port-time { font-size: 26px; }
      }

      .sfp-arc-col {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 2px;
      }
      .sfp-dur-pill {
        font-size: 11px;
        font-weight: 800;
        color: #475569;
        background: #f1f5f9;
        padding: 2px 8px;
        border-radius: 999px;
        white-space: nowrap;
      }
      .sfp-arc-wrap {
        position: relative;
        width: 100%;
        height: 32px;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .sfp-arc-svg {
        width: 100%;
        height: 32px;
        display: block;
      }
      .sfp-arc-plane {
        position: absolute;
        top: 1px;
        left: 50%;
        transform: translateX(-50%) rotate(45deg);
        font-size: 16px;
        line-height: 1;
        filter: drop-shadow(0 2px 3px rgba(15, 23, 42, 0.14));
      }
      .sfp-craft-tag {
        font-size: 10.5px;
        font-weight: 800;
        color: #64748b;
        letter-spacing: 0.4px;
        text-transform: uppercase;
        white-space: nowrap;
      }

      /* 票券打孔撕票線 */
      .sfp-perf {
        position: relative;
        height: 1px;
        margin: 0 18px;
        border-top: 2px dashed #cbd5e1;
      }
      .sfp-perf::before,
      .sfp-perf::after {
        content: "";
        position: absolute;
        top: -12px;
        width: 22px;
        height: 22px;
        border-radius: 999px;
        background: #f3f4f6;
        border: 1px solid #e2e8f0;
      }
      .sfp-perf::before { left: -30px; }
      .sfp-perf::after { right: -30px; }

      /* 快捷動作列（3 格等寬，手機絕不折行） */
      .sfp-action-bar {
        padding: 13px 14px;
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 7px;
        background: #ffffff;
      }
      .sfp-act-btn {
        text-decoration: none;
        border-radius: 12px;
        padding: 9px 6px;
        font-size: 12px;
        font-weight: 800;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        white-space: nowrap;
        border: 1.5px solid #e2e8f0;
        background: #f8fafc;
        color: #1e293b;
        transition: all 0.15s ease;
      }
      .sfp-act-btn:hover { background: #f1f5f9; transform: translateY(-1px); }
      .sfp-act-btn.sfp-act-primary {
        border-color: transparent;
        color: #ffffff;
        box-shadow: 0 4px 12px rgba(15, 23, 42, 0.14);
      }

      /* 憑證相簿縮圖條 */
      .sfp-voucher-bar {
        padding: 0 14px 12px;
        background: #ffffff;
      }
      .sfp-voucher-lbl {
        font-size: 11px;
        font-weight: 800;
        color: #64748b;
        margin-bottom: 6px;
        display: flex;
        align-items: center;
        gap: 5px;
      }
      .sfp-voucher-strip {
        display: flex;
        gap: 8px;
        overflow-x: auto;
        scrollbar-width: none;
      }
      .sfp-voucher-strip::-webkit-scrollbar { display: none; }
      .sfp-voucher-thumb {
        width: 68px;
        height: 68px;
        border-radius: 11px;
        object-fit: cover;
        border: 1.5px solid #e2e8f0;
        cursor: pointer;
        flex-shrink: 0;
        transition: transform 0.15s ease;
      }
      .sfp-voucher-thumb:hover { transform: scale(1.04); }

      /* 旅客資訊摺疊區塊（手機兩層清楚排版，長英文名不變形） */
      .sfp-pax-toggle {
        width: 100%;
        border: none;
        border-top: 1px solid #f1f5f9;
        background: #f8fafc;
        padding: 10px 14px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 12.5px;
        font-weight: 800;
        color: #334155;
        cursor: pointer;
      }
      .sfp-pax-toggle:hover { background: #f1f5f9; }
      .sfp-pax-list {
        background: #f8fafc;
        padding: 2px 14px 13px;
        display: flex;
        flex-direction: column;
        gap: 7px;
      }
      .sfp-pax-card {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 13px;
        padding: 9px 11px;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      @media (min-width: 560px) {
        .sfp-pax-card {
          flex-direction: row;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }
      }
      .sfp-pax-left {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
      }
      .sfp-pax-avatar {
        width: 28px;
        height: 28px;
        border-radius: 999px;
        background: #f1f5f9;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: 15px;
        flex-shrink: 0;
      }
      .sfp-pax-name {
        font-size: 13.5px;
        font-weight: 900;
        color: #0f172a;
        text-transform: uppercase;
        word-break: break-word;
        line-height: 1.3;
      }
      .sfp-pax-pills {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
        flex-shrink: 0;
      }
      .sfp-seat-pill {
        border-radius: 9px;
        padding: 3px 9px;
        font-size: 11.5px;
        font-weight: 900;
        border: 1px solid;
        white-space: nowrap;
      }
      .sfp-bag-pill {
        background: #f1f5f9;
        border: 1px solid #e2e8f0;
        color: #334155;
        border-radius: 9px;
        padding: 3px 9px;
        font-size: 11.5px;
        font-weight: 800;
        white-space: nowrap;
      }

      /* Apple Wallet 裝飾條碼頁尾 */
      .sfp-barcode-foot {
        background: #ffffff;
        border-top: 1px solid #f1f5f9;
        padding: 10px 16px 12px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .sfp-barcode-svg {
        height: 22px;
        width: 145px;
        max-width: 55%;
        fill: #334155;
        opacity: 0.72;
      }
      .sfp-barcode-meta {
        font-size: 10px;
        font-weight: 800;
        color: #94a3b8;
        letter-spacing: 0.8px;
        text-transform: uppercase;
        white-space: nowrap;
      }

      /* 空狀態卡片 */
      .sfp-empty {
        background: #ffffff;
        border: 2px dashed #cbd5e1;
        border-radius: 22px;
        padding: 36px 16px;
        text-align: center;
      }

      /* 全螢幕大字體登機證 Modal (z-index 740，低於原版圖片放大鏡 z-800) */
      .sfp-backdrop {
        position: fixed;
        inset: 0;
        z-index: 740;
        background: rgba(15, 23, 42, 0.72);
        backdrop-filter: blur(6px);
        -webkit-backdrop-filter: blur(6px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 12px;
        overscroll-behavior: contain;
        touch-action: none;
      }
      .sfp-modal {
        width: 100%;
        max-width: 440px;
        max-height: 90vh;
        background: #f8fafc;
        border-radius: 26px;
        overflow: hidden;
        box-shadow: 0 28px 60px rgba(0, 0, 0, 0.38);
        display: flex;
        flex-direction: column;
        animation: sfpPop 0.2s ease-out;
      }
      @keyframes sfpPop {
        from { opacity: 0; transform: scale(0.95) translateY(10px); }
        to { opacity: 1; transform: scale(1) translateY(0); }
      }
      .sfp-modal-body {
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
        overscroll-behavior: contain;
        touch-action: pan-y;
        flex: 1;
        padding: 14px;
      }
      .sfp-modal-ticket {
        background: #ffffff;
        border-radius: 22px;
        overflow: hidden;
        border: 1px solid #e2e8f0;
        box-shadow: 0 8px 24px rgba(15, 23, 42, 0.08);
      }
      .sfp-modal-ticket .sfp-perf::before,
      .sfp-modal-ticket .sfp-perf::after {
        background: #f8fafc;
      }
      .sfp-modal-nav {
        padding: 10px 14px;
        background: #ffffff;
        border-top: 1px solid #e2e8f0;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-shrink: 0;
      }
      .sfp-nav-btn {
        border: 1.5px solid #e2e8f0;
        background: #f8fafc;
        color: #1e293b;
        border-radius: 11px;
        padding: 7px 12px;
        font-size: 12px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
      }
      .sfp-nav-btn:disabled { opacity: 0.35; cursor: not-allowed; }
      .sfp-modal-close {
        width: 30px;
        height: 30px;
        border-radius: 10px;
        border: none;
        background: rgba(255, 255, 255, 0.22);
        color: #ffffff;
        font-size: 15px;
        font-weight: 900;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }

      /* 專屬輕提示 */
      .sfp-toast {
        position: fixed;
        left: 50%;
        bottom: 72px;
        transform: translateX(-50%) translateY(14px);
        z-index: 920;
        background: rgba(15, 23, 42, 0.94);
        color: #ffffff;
        padding: 8px 15px;
        border-radius: 999px;
        font-size: 12.5px;
        font-weight: 800;
        box-shadow: 0 10px 26px rgba(0, 0, 0, 0.28);
        opacity: 0;
        pointer-events: none;
        white-space: nowrap;
        max-width: calc(100vw - 24px);
        overflow: hidden;
        text-overflow: ellipsis;
        transition: opacity 0.18s ease, transform 0.18s ease;
      }
      .sfp-toast.sfp-show {
        opacity: 1;
        transform: translateX(-50%) translateY(0);
      }

      @media print {
        #sfp-inline-stage, #sfp-overlay-root { display: none !important; }
      }
    `;
    document.head.appendChild(style);
  }

  // ==========================================================================
  // 4. 建立外掛獨立圖層（Modal 與 Toast 掛載於 #app 之外）
  // ==========================================================================
  function createOverlayRoot() {
    if (document.getElementById('sfp-overlay-root')) return;
    overlayRootEl = document.createElement('div');
    overlayRootEl.id = 'sfp-overlay-root';

    modalHostEl = document.createElement('div');
    modalHostEl.id = 'sfp-modal-host';

    toastEl = document.createElement('div');
    toastEl.className = 'sfp-toast';

    overlayRootEl.appendChild(modalHostEl);
    overlayRootEl.appendChild(toastEl);
    document.body.appendChild(overlayRootEl);
  }

  function showToast(msg, duration = 2200) {
    if (!toastEl) return;
    if (state.toastTimer) clearTimeout(state.toastTimer);
    toastEl.textContent = msg;
    toastEl.classList.add('sfp-show');
    state.toastTimer = setTimeout(() => {
      toastEl.classList.remove('sfp-show');
    }, duration);
  }

  // ==========================================================================
  // 5. 尋找原生航班區塊並建立安全的平行掛載點
  // ==========================================================================
  function findNativeFlightView() {
    const headings = document.querySelectorAll('#app h2');
    for (const h2 of headings) {
      if ((h2.textContent || '').includes('航班資訊總覽')) {
        const section = h2.closest('.space-y-4');
        if (section && section.parentElement) return section;
      }
    }
    return null;
  }

  function ensureInlineStage(nativeViewEl) {
    const parent = nativeViewEl.parentElement;
    let stage = document.getElementById('sfp-inline-stage');
    if (!stage) {
      stage = document.createElement('div');
      stage.id = 'sfp-inline-stage';
      bindStageEvents(stage);
    }
    if (stage.parentElement !== parent) {
      parent.insertBefore(stage, nativeViewEl);
    }
    return stage;
  }

  function hideInlineStageAndRestoreNative() {
    const stage = document.getElementById('sfp-inline-stage');
    if (stage) {
      stage.style.display = 'none';
      stage.innerHTML = '';
    }
    if (state.nativeViewEl) {
      state.nativeViewEl.removeAttribute('data-sfp-hidden');
      state.nativeViewEl = null;
    }
    document.querySelectorAll('[data-sfp-hidden="1"]').forEach(el => {
      el.removeAttribute('data-sfp-hidden');
    });
  }

  // ==========================================================================
  // 6. 核心渲染：Flighty 總覽看板 ＋ 機票訂單隱私匣 ＋ Apple Wallet 登機證
  // ==========================================================================
  function renderBoardingPassCard(flight, fIdx, isFullscreen = false) {
    const vm = state.vm;
    const brand = getAirlineBrand(flight.airline, flight.bound);
    const bound = flight.bound || '去程';
    const flightNo = String(flight.bookingRef || flight.flightNo || '').trim();
    const depCode = (flight.depCode || '---').toUpperCase();
    const arrCode = (flight.arrCode || '---').toUpperCase();
    const paxList = Array.isArray(flight.passengers) ? flight.passengers : [];
    const images = Array.isArray(flight.images) ? flight.images : [];
    const showPax = isFullscreen ? true : Boolean(flight.showPax);
    const statusUrl = buildFlightStatusUrl(flight);

    const editBtnsHtml = (!isFullscreen && vm.isEditor)
      ? `<div class="sfp-card-edit-btns">
          <button type="button" class="sfp-icon-btn" data-act="edit" data-idx="${fIdx}" title="編輯此航班">✏️</button>
          <button type="button" class="sfp-icon-btn sfp-del" data-act="delete" data-idx="${fIdx}" title="刪除此航班">✕</button>
         </div>`
      : (isFullscreen
        ? `<button type="button" class="sfp-modal-close" data-act="close-modal" title="關閉">✕</button>`
        : '');

    const flightNoBtnHtml = flightNo
      ? `<button type="button" class="sfp-flightno-chip" data-act="copy" data-text="${esc(flightNo)}" data-label="航班編號" title="點擊複製航班編號">
          <span>✈️ ${esc(flightNo)}</span>
          <span style="font-size:10px;opacity:0.85;">📋</span>
         </button>`
      : `<span style="font-size:11px;font-weight:700;opacity:0.75;white-space:nowrap;">未填航班編號</span>`;

    const voucherHtml = images.length > 0
      ? `<div class="sfp-voucher-bar">
          <div class="sfp-voucher-lbl">🧾 航班憑證與相簿（點擊放大）· ${images.length} 張</div>
          <div class="sfp-voucher-strip">
            ${images.map((src, iIdx) => `
              <img src="${esc(src)}" class="sfp-voucher-thumb" data-act="zoom-img" data-fidx="${fIdx}" data-iidx="${iIdx}" alt="" />
            `).join('')}
          </div>
         </div>`
      : '';

    const paxCardsHtml = paxList.length === 0
      ? `<div style="text-align:center;font-size:12px;font-weight:700;color:#94a3b8;padding:8px 0;">尚未新增旅客名單</div>`
      : paxList.map(p => `
          <div class="sfp-pax-card">
            <div class="sfp-pax-left">
              <span class="sfp-pax-avatar">${esc(p.avatar || '🧑')}</span>
              <span class="sfp-pax-name">${esc(p.name || '未填姓名')}</span>
            </div>
            <div class="sfp-pax-pills">
              <span class="sfp-seat-pill" style="background:${brand.soft};border-color:${brand.border};color:${brand.text};">
                💺 ${esc(p.seat || '未劃位')}
              </span>
              <span class="sfp-bag-pill">
                💼 ${esc(p.baggage || '未填額度')}
              </span>
            </div>
          </div>
        `).join('');

    const paxSectionHtml = isFullscreen
      ? `<div class="sfp-pax-list" style="padding-top:10px;border-top:1px solid #f1f5f9;">
          <div style="font-size:11.5px;font-weight:900;color:#475569;margin-bottom:2px;">👥 旅客座位與行李 (${paxList.length} 人)</div>
          ${paxCardsHtml}
         </div>`
      : `<button type="button" class="sfp-pax-toggle" data-act="toggle-pax" data-idx="${fIdx}">
          <span>👥 旅客座位與行李（${paxList.length} 人）</span>
          <span style="color:${brand.accent};font-size:11px;">${showPax ? '▲ 收合' : '▼ 展開'}</span>
         </button>
         ${showPax ? `<div class="sfp-pax-list">${paxCardsHtml}</div>` : ''}`;

    const actionBarHtml = isFullscreen
      ? `<div class="sfp-action-bar" style="grid-template-columns:repeat(2,minmax(0,1fr));">
          <a href="${esc(brand.checkinUrl)}" target="_blank" rel="noopener noreferrer" class="sfp-act-btn sfp-act-primary" style="background:${brand.grad};">
            <span>🌐</span><span>線上報到</span>
          </a>
          <a href="${esc(statusUrl)}" target="_blank" rel="noopener noreferrer" class="sfp-act-btn">
            <span>🔍</span><span>航班動態</span>
          </a>
         </div>`
      : `<div class="sfp-action-bar">
          <a href="${esc(brand.checkinUrl)}" target="_blank" rel="noopener noreferrer" class="sfp-act-btn">
            <span>🌐</span><span>線上報到</span>
          </a>
          <a href="${esc(statusUrl)}" target="_blank" rel="noopener noreferrer" class="sfp-act-btn">
            <span>🔍</span><span>航班動態</span>
          </a>
          <button type="button" class="sfp-act-btn sfp-act-primary" style="background:${brand.grad};" data-act="open-pass" data-idx="${fIdx}">
            <span>🎫</span><span>登機證</span>
          </button>
         </div>`;

    return `
      <div class="${isFullscreen ? 'sfp-modal-ticket' : 'sfp-pass'}">
        <!-- 品牌色票頭 -->
        <div class="sfp-pass-head" style="background:${brand.grad};">
          <div class="sfp-head-row1">
            <div class="sfp-bound-group">
              <span class="sfp-bound-pill">${getBoundIcon(bound)} ${esc(bound)}</span>
              <span class="sfp-date-text">${esc(flight.depDate || '未填日期')}</span>
            </div>
            ${editBtnsHtml}
          </div>
          <div class="sfp-head-row2">
            <div class="sfp-airline-name">${esc(brand.shortName)}</div>
            ${flightNoBtnHtml}
          </div>
        </div>

        <!-- 起降機場與飛行弧線 -->
        <div class="sfp-route-core">
          <div class="sfp-port-col">
            <span class="sfp-port-role">出發 DEP</span>
            <div class="sfp-port-code" style="color:${brand.accent};">${esc(depCode)}</div>
            <div class="sfp-port-loc">${esc(flight.depLoc || '出發機場')}</div>
            <div class="sfp-port-time">${esc(flight.depTime || '--:--')}</div>
          </div>

          <div class="sfp-arc-col">
            <span class="sfp-dur-pill">${esc(flight.duration || '直飛 / 轉機')}</span>
            <div class="sfp-arc-wrap">
              ${buildFlightArcSvg(brand.accent)}
              <span class="sfp-arc-plane">✈️</span>
            </div>
            ${flight.aircraft ? `<span class="sfp-craft-tag">${esc(flight.aircraft)}</span>` : '<span class="sfp-craft-tag">BOARDING</span>'}
          </div>

          <div class="sfp-port-col">
            <span class="sfp-port-role">抵達 ARR</span>
            <div class="sfp-port-code" style="color:${brand.accent};">${esc(arrCode)}</div>
            <div class="sfp-port-loc">${esc(flight.arrLoc || '抵達機場')}</div>
            <div class="sfp-port-time">${esc(flight.arrTime || '--:--')}</div>
          </div>
        </div>

        <!-- 打孔虛線撕票線 -->
        <div class="sfp-perf"></div>

        <!-- 快捷操作按鈕 -->
        ${actionBarHtml}

        <!-- 憑證縮圖 -->
        ${voucherHtml}

        <!-- 旅客名單與座位行李 -->
        ${paxSectionHtml}

        <!-- Apple Wallet 裝飾條碼頁尾 -->
        <div class="sfp-barcode-foot">
          ${buildBarcodeSvg(`${depCode}${arrCode}${flightNo}${flight.depDate}`)}
          <span class="sfp-barcode-meta">PASS · ${paxList.length} PAX</span>
        </div>
      </div>
    `;
  }

  function renderFlightStageNow() {
    const vm = state.vm;
    if (!vm || vm.appState !== 'TRIP' || vm.currentView !== '航班') {
      hideInlineStageAndRestoreNative();
      return;
    }

    const nativeViewEl = findNativeFlightView();
    if (!nativeViewEl) return;
    state.nativeViewEl = nativeViewEl;

    const stage = ensureInlineStage(nativeViewEl);
    stage.style.display = 'block';

    const flights = Array.isArray(vm.tripData?.flights) ? vm.tripData.flights : [];
    const hasUnlocked = Boolean(vm.isEditor && flights.some(f => !f.isLocked));

    // 狀態 A：使用者手動切換為「原始卡片」模式
    if (!state.proMode) {
      nativeViewEl.removeAttribute('data-sfp-hidden');
      stage.innerHTML = `
        <div style="display:flex;justify-content:flex-end;margin-bottom:8px;padding:0 4px;">
          <div class="sfp-seg-toggle">
            <button type="button" class="sfp-seg-btn" data-act="mode-pro">✨ 登機證</button>
            <button type="button" class="sfp-seg-btn sfp-on" data-act="mode-raw">📋 原始卡片</button>
          </div>
        </div>
      `;
      return;
    }

    // 狀態 B：有航班處於解鎖編輯中 -> 保留原生 Vue 表單 100% 正常運作，上方掛上快速返回條
    if (hasUnlocked) {
      nativeViewEl.removeAttribute('data-sfp-hidden');
      stage.innerHTML = `
        <div class="sfp-mode-banner">
          <div class="sfp-mode-banner-text">
            ✏️ 目前有航班正在編輯中，編輯完成後點擊卡片右上角 💾 即可回到登機證介面
          </div>
          <button type="button" class="sfp-mode-banner-btn" data-act="lock-all">💾 全部完成並看登機證</button>
        </div>
      `;
      return;
    }

    // 狀態 C：專業登機證視圖（隱藏原生重複列表，完整呈現 6 大專業功能）
    nativeViewEl.setAttribute('data-sfp-hidden', '1');

    const summary = computeFlightSummary(flights, vm.tripData?.startDate);
    const orderGroups = vm.isOwner ? collectOrderGroups(flights) : [];

    // 1. Flighty 全航程總覽儀表板
    const dashHtml = flights.length > 0
      ? `
        <div class="sfp-dash">
          <div class="sfp-dash-top">
            <span class="sfp-dash-label">FLIGHT OVERVIEW · 航程總覽</span>
            <span class="sfp-dash-count">共 ${flights.length} 航段</span>
          </div>
          ${summary.routeChain.length > 0 ? `
            <div class="sfp-chain-row">
              ${summary.routeChain.map((code, idx) => `
                <span class="sfp-chain-code">${esc(code)}</span>
                ${idx < summary.routeChain.length - 1 ? '<span class="sfp-chain-arrow">➔</span>' : ''}
              `).join('')}
            </div>
          ` : ''}
          <div class="sfp-countdown sfp-cd-${summary.countdown.type}">
            ${esc(summary.countdown.text)}
          </div>
        </div>
      `
      : '';

    // 2. 獨立「機票訂單編號」隱私收納匣（僅主編者可見、不在登機證上）
    const orderVaultHtml = (vm.isOwner && orderGroups.length > 0)
      ? `
        <div class="sfp-order-vault">
          <div class="sfp-vault-head" data-act="toggle-vault">
            <div class="sfp-vault-title">
              <span>🔐 機票訂單編號</span>
              <span class="sfp-vault-badge">僅主編者可見 · ${orderGroups.length} 筆</span>
            </div>
            <div class="sfp-vault-controls">
              <button type="button" class="sfp-vault-mask-btn" data-act="toggle-mask">
                ${state.maskOrderNo ? '👁️ 顯示' : '🙈 遮蔽'}
              </button>
              <span style="font-size:11px;font-weight:900;color:#64748b;">${state.orderDrawerOpen ? '▲' : '▼'}</span>
            </div>
          </div>
          ${state.orderDrawerOpen ? `
            <div class="sfp-vault-body">
              ${orderGroups.map(g => `
                <div class="sfp-order-row">
                  <div class="sfp-order-info">
                    <div class="sfp-order-segs">${esc(g.segments.join(' ＋ '))}${g.airline ? ` · ${esc(g.airline)}` : ''}</div>
                    <div class="sfp-order-code">${esc(state.maskOrderNo ? maskCode(g.orderNo) : g.orderNo)}</div>
                  </div>
                  <button type="button" class="sfp-copy-mini" data-act="copy" data-text="${esc(g.orderNo)}" data-label="機票訂單編號">📋 複製</button>
                </div>
              `).join('')}
            </div>
          ` : ''}
        </div>
      `
      : '';

    // 3. 登機證列表或空狀態
    const cardsHtml = flights.length === 0
      ? `
        <div class="sfp-empty">
          <div style="font-size:38px;margin-bottom:8px;">✈️</div>
          <div style="font-size:14px;font-weight:800;color:#64748b;margin-bottom:14px;">尚未新增任何航班資訊</div>
          ${vm.isEditor ? `<button type="button" class="sfp-add-btn" data-act="add-flight">＋ 新增第一筆航班</button>` : ''}
        </div>
      `
      : `<div class="sfp-pass-list">${flights.map((f, idx) => renderBoardingPassCard(f, idx, false)).join('')}</div>`;

    stage.innerHTML = `
      <div class="sfp-topbar">
        <h2 class="sfp-title">✈️ 航班登機證</h2>
        <div class="sfp-top-actions">
          <div class="sfp-seg-toggle">
            <button type="button" class="sfp-seg-btn sfp-on" data-act="mode-pro">✨ 登機證</button>
            <button type="button" class="sfp-seg-btn" data-act="mode-raw">📋 原始</button>
          </div>
          ${vm.isEditor ? `<button type="button" class="sfp-add-btn" data-act="add-flight">＋ 新增航班</button>` : ''}
        </div>
      </div>
      ${dashHtml}
      ${orderVaultHtml}
      ${cardsHtml}
    `;
  }

  function scheduleRender() {
    if (state.renderTimer) clearTimeout(state.renderTimer);
    state.renderTimer = setTimeout(() => {
      renderFlightStageNow();
      if (state.modalFlightIdx !== null) {
        renderFullscreenPassModal();
      }
    }, 40);
  }

  // ==========================================================================
  // 7. 全螢幕大字體登機證 Modal（支援左右切換航段）
  // ==========================================================================
  function openFullscreenPass(idx) {
    const flights = state.vm?.tripData?.flights || [];
    if (!flights[idx]) return;
    if (state.modalFlightIdx === null) {
      state.bodyPrevOverflow = document.body.style.overflow;
      state.htmlPrevOverflow = document.documentElement.style.overflow;
      document.body.style.overflow = 'hidden';
      document.documentElement.style.overflow = 'hidden';
    }
    state.modalFlightIdx = idx;
    renderFullscreenPassModal();
  }

  function closeFullscreenPass() {
    if (state.modalFlightIdx === null) return;
    state.modalFlightIdx = null;
    if (modalHostEl) modalHostEl.innerHTML = '';
    document.body.style.overflow = state.bodyPrevOverflow || '';
    document.documentElement.style.overflow = state.htmlPrevOverflow || '';
  }

  function renderFullscreenPassModal() {
    if (!modalHostEl) return;
    const flights = state.vm?.tripData?.flights || [];
    const idx = state.modalFlightIdx;
    if (idx === null || !flights[idx]) {
      closeFullscreenPass();
      return;
    }

    const total = flights.length;
    modalHostEl.innerHTML = `
      <div class="sfp-backdrop" id="sfp-modal-backdrop">
        <div class="sfp-modal">
          <div class="sfp-modal-body" id="sfp-modal-body">
            ${renderBoardingPassCard(flights[idx], idx, true)}
          </div>
          <div class="sfp-modal-nav">
            <button type="button" class="sfp-nav-btn" data-act="modal-prev" ${idx <= 0 ? 'disabled' : ''}>◀ 上一段</button>
            <span style="font-size:12px;font-weight:900;color:#475569;white-space:nowrap;">登機證 ${idx + 1} / ${total}</span>
            <button type="button" class="sfp-nav-btn" data-act="modal-next" ${idx >= total - 1 ? 'disabled' : ''}>下一段 ▶</button>
          </div>
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // 8. 統一事件委派（內嵌區塊與全螢幕視窗共用）
  // ==========================================================================
  function handleActionClick(e) {
    const target = e.target;
    if (!target || !target.closest) return;
    const vm = state.vm;
    if (!vm) return;

    // 點擊半透明遮罩關閉全螢幕登機證
    if (target.id === 'sfp-modal-backdrop') {
      closeFullscreenPass();
      return;
    }

    const el = target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;

    if (act === 'mode-pro') {
      state.proMode = true;
      renderFlightStageNow();
    } else if (act === 'mode-raw') {
      state.proMode = false;
      renderFlightStageNow();
    } else if (act === 'add-flight') {
      if (typeof vm.addFlight === 'function') {
        vm.addFlight();
        scheduleRender();
      }
    } else if (act === 'lock-all') {
      (vm.tripData?.flights || []).forEach(f => { f.isLocked = true; });
      scheduleRender();
    } else if (act === 'edit') {
      const idx = Number(el.dataset.idx);
      const flight = vm.tripData?.flights?.[idx];
      if (flight) {
        flight.isLocked = false;
        scheduleRender();
      }
    } else if (act === 'delete') {
      const idx = Number(el.dataset.idx);
      const doRemove = () => {
        if (typeof vm.removeFlight === 'function') vm.removeFlight(idx);
        else vm.tripData?.flights?.splice(idx, 1);
        scheduleRender();
      };
      if (typeof vm.customConfirm === 'function') {
        vm.customConfirm('確定要刪除這筆航班資訊嗎？', doRemove);
      } else {
        doRemove();
      }
    } else if (act === 'toggle-pax') {
      const idx = Number(el.dataset.idx);
      const flight = vm.tripData?.flights?.[idx];
      if (flight) {
        flight.showPax = !flight.showPax;
        scheduleRender();
      }
    } else if (act === 'toggle-mask') {
      e.stopPropagation();
      state.maskOrderNo = !state.maskOrderNo;
      renderFlightStageNow();
    } else if (act === 'toggle-vault') {
      state.orderDrawerOpen = !state.orderDrawerOpen;
      renderFlightStageNow();
    } else if (act === 'copy') {
      e.stopPropagation();
      const text = el.dataset.text || '';
      const label = el.dataset.label || '內容';
      copyText(text).then(ok => {
        if (ok) showToast(`✅ 已複製${label}：${text}`);
      });
    } else if (act === 'open-pass') {
      openFullscreenPass(Number(el.dataset.idx));
    } else if (act === 'close-modal') {
      closeFullscreenPass();
    } else if (act === 'modal-prev') {
      if (state.modalFlightIdx > 0) openFullscreenPass(state.modalFlightIdx - 1);
    } else if (act === 'modal-next') {
      const total = vm.tripData?.flights?.length || 0;
      if (state.modalFlightIdx < total - 1) openFullscreenPass(state.modalFlightIdx + 1);
    } else if (act === 'zoom-img') {
      const fIdx = Number(el.dataset.fidx);
      const iIdx = Number(el.dataset.iidx);
      const imgs = vm.tripData?.flights?.[fIdx]?.images;
      if (Array.isArray(imgs) && imgs[iIdx]) {
        vm.activeImage = { list: imgs, index: iIdx };
      }
    }
  }

  function bindStageEvents(stageEl) {
    stageEl.addEventListener('click', handleActionClick);
  }

  // ==========================================================================
  // 9. 安全掛鉤至 Vue 3 主實例
  // ==========================================================================
  function findVueProxy() {
    const appEl = document.getElementById('app');
    if (!appEl) return null;
    const candidates = [
      appEl.__vue_app__?._instance?.proxy,
      appEl._vnode?.component?.proxy,
      appEl.__vue_app__?._container?._vnode?.component?.proxy,
      appEl.__vueParentComponent?.proxy
    ];
    for (const p of candidates) {
      if (p && 'tripData' in p && 'appState' in p && 'currentView' in p) return p;
    }
    return null;
  }

  function attachToVue(vm) {
    state.vm = vm;
    injectStyles();
    createOverlayRoot();

    if (modalHostEl) {
      modalHostEl.addEventListener('click', handleActionClick);
    }

    // 鍵盤 Escape 關閉全螢幕登機證（若圖片放大鏡開啟中則不搶攔）
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.modalFlightIdx !== null && !vm.activeImage) {
        closeFullscreenPass();
      }
    });

    if (typeof vm.$watch === 'function') {
      vm.$watch(() => vm.appState, () => scheduleRender());
      vm.$watch(() => vm.currentView, () => {
        if (vm.currentView !== '航班' && state.modalFlightIdx !== null) {
          closeFullscreenPass();
        }
        scheduleRender();
      });
      vm.$watch(() => vm.isEditor, () => scheduleRender());
      vm.$watch(() => vm.isOwner, () => scheduleRender());
      vm.$watch(() => vm.tripData?.startDate, () => scheduleRender());
      vm.$watch(() => vm.tripData?.flights, () => scheduleRender(), { deep: true });
    } else {
      setInterval(scheduleRender, 700);
    }

    scheduleRender();
  }

  function bootstrap() {
    let attempts = 0;
    const timer = setInterval(() => {
      attempts += 1;
      const proxy = findVueProxy();
      if (proxy) {
        clearInterval(timer);
        attachToVue(proxy);
      } else if (attempts > 150) {
        clearInterval(timer);
      }
    }, 100);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})();
