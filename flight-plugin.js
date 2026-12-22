/**
 * ============================================================================
 * 智慧旅遊計畫 - 航班登機證專業美化獨立外掛 (flight-plugin.js)
 * 架構：IIFE + Vue 3 Instance Safe Hooking + Non-Invasive Isolated DOM
 * 特點：完全不修改 index.html 與 travel-plugin.js，隨時可獨立插拔
 * 內含 6 大專業旅遊 App 功能與彈性顯示控制：
 *   1. 🎨 航空公司專屬品牌漸層換膚（星宇/長榮/華航/虎航/JAL/ANA/樂桃/國泰/大韓等）
 *   2. 🎫 真實 Apple Wallet 登機證票卡（左右打孔缺口、飛行弧線、手機零亂跨行、條碼頁尾）
 *   3. 📊 頂部 Flighty 風格全航程飛行總覽儀表板（彈性開關、預設隱藏以保持清爽）
 *   4. 🔐 獨立「機票訂單編號」隱私收納匣（僅主編者可見、彈性開關預設隱藏、自動合併與遮蔽）
 *   5. 📋 航班編號點擊複製 ＋ 快捷動作列（線上報到 / 航班動態 / 全螢幕登機證）
 *   6. 📱 全螢幕大字體登機證模式（支援上下段切換、點擊憑證呼叫原版雙指縮放放大鏡）
 * ============================================================================
 */
(() => {
  'use strict';

  // 防止重複載入
  if (window.__SMART_FLIGHT_PLUGIN_LOADED__) return;
  window.__SMART_FLIGHT_PLUGIN_LOADED__ = true;

  // ==========================================================================
  // 1. 外掛獨立狀態管理（偏好設定獨立存放於 localStorage，不更動雲端資料庫結構）
  // ==========================================================================
  const PREF_KEY = 'smarttravel_flight_prefs_v1';

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(PREF_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          showOverview: Boolean(parsed.showOverview),
          showOrderVault: Boolean(parsed.showOrderVault),
          maskOrderNo: Boolean(parsed.maskOrderNo)
        };
      }
    } catch (e) {}
    return {
      showOverview: false,   // 航程總覽預設關閉，保持畫面清爽
      showOrderVault: false, // 訂單編號收納匣預設關閉，需要時一鍵展開
      maskOrderNo: false     // 訂單編號隱私遮蔽開關
    };
  }

  function savePrefs() {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify({
        showOverview: state.showOverview,
        showOrderVault: state.showOrderVault,
        maskOrderNo: state.maskOrderNo
      }));
    } catch (e) {}
  }

  const savedPrefs = loadPrefs();

  const state = {
    vm: null,
    proMode: true,                     // 編輯模式下的暫時檢視切換（預覽/分享一律強制為 true）
    showOverview: savedPrefs.showOverview,
    showOrderVault: savedPrefs.showOrderVault,
    maskOrderNo: savedPrefs.maskOrderNo,
    settingsOpen: false,               // 編輯模式右上角「⚙️ 顯示設定」展開狀態
    modalFlightIdx: null,              // 全螢幕登機證檢視索引 (null 表示關閉)
    microQueued: false,
    lastStageHtml: '',
    toastTimer: null,
    bodyPrevOverflow: '',
    htmlPrevOverflow: '',
    nativeViewEl: null
  };

  let overlayRootEl = null;
  let toastEl = null;
  let modalHostEl = null;

  // ==========================================================================
  // 2. 航空公司品牌配色與線上報到入口字典
  // ==========================================================================
  const AIRLINE_THEMES = [
    {
      match: ['星宇', 'STARLUX', 'JX'],
      code: 'STARLUX',
      grad: 'linear-gradient(135deg, #1c1917 0%, #44403c 55%, #8c6d46 100%)',
      accent: '#9a7b4f',
      accentSoft: '#faf5ef',
      accentBorder: '#e6d5bc',
      checkInUrl: 'https://www.starlux-airlines.com/zh-TW/check-in-and-fly/check-in-information/online-check-in'
    },
    {
      match: ['長榮', 'EVA', 'BR'],
      code: 'EVA AIR',
      grad: 'linear-gradient(135deg, #065f46 0%, #047857 58%, #059669 100%)',
      accent: '#047857',
      accentSoft: '#ecfdf5',
      accentBorder: '#a7f3d0',
      checkInUrl: 'https://booking.evaair.com/flyeva/EVA/B2C/check-in-login.aspx?lang=zh-tw'
    },
    {
      match: ['中華', 'CHINA AIRLINES', 'CI'],
      code: 'CHINA AIRLINES',
      grad: 'linear-gradient(135deg, #1e3a8a 0%, #3730a3 55%, #86198f 100%)',
      accent: '#3730a3',
      accentSoft: '#eef2ff',
      accentBorder: '#c7d2fe',
      checkInUrl: 'https://www.china-airlines.com/tw/zh/fly/prepare-for-the-fly/check-in/online-check-in'
    },
    {
      match: ['虎航', 'TIGER', 'IT'],
      code: 'TIGERAIR',
      grad: 'linear-gradient(135deg, #1f2937 0%, #b45309 52%, #f59e0b 100%)',
      accent: '#d97706',
      accentSoft: '#fffbeb',
      accentBorder: '#fde68a',
      checkInUrl: 'https://www.tigerairtw.com/zh-tw/welcome-on-board/check-in'
    },
    {
      match: ['日本航空', 'JAL', 'JL'],
      code: 'JAL',
      grad: 'linear-gradient(135deg, #991b1b 0%, #dc2626 60%, #ef4444 100%)',
      accent: '#dc2626',
      accentSoft: '#fef2f2',
      accentBorder: '#fecaca',
      checkInUrl: 'https://www.jal.co.jp/tw/zhtw/inter/boarding/quiic/'
    },
    {
      match: ['全日空', 'ANA', 'NH'],
      code: 'ANA',
      grad: 'linear-gradient(135deg, #0c2340 0%, #1d4ed8 65%, #0284c7 100%)',
      accent: '#1d4ed8',
      accentSoft: '#eff6ff',
      accentBorder: '#bfdbfe',
      checkInUrl: 'https://www.ana.co.jp/zh/tw/travel-information/online-check-in/'
    },
    {
      match: ['樂桃', 'PEACH', 'MM'],
      code: 'PEACH',
      grad: 'linear-gradient(135deg, #831843 0%, #db2777 58%, #c026d3 100%)',
      accent: '#db2777',
      accentSoft: '#fdf2f8',
      accentBorder: '#fbcfe8',
      checkInUrl: 'https://www.flypeach.com/tw/lm/ai/airports/check_in'
    },
    {
      match: ['國泰', 'CATHAY', 'CX'],
      code: 'CATHAY',
      grad: 'linear-gradient(135deg, #0f4c45 0%, #0d9488 65%, #14b8a6 100%)',
      accent: '#0f766e',
      accentSoft: '#f0fdfa',
      accentBorder: '#99f6e4',
      checkInUrl: 'https://www.cathaypacific.com/cx/zh_TW/manage-booking/check-in/check-in-now.html'
    },
    {
      match: ['大韓', 'KOREAN', 'KE'],
      code: 'KOREAN AIR',
      grad: 'linear-gradient(135deg, #0369a1 0%, #0284c7 55%, #38bdf8 100%)',
      accent: '#0284c7',
      accentSoft: '#f0f9ff',
      accentBorder: '#bae6fd',
      checkInUrl: 'https://www.koreanair.com/tw/zh-hk/airport/check-in/online-check-in'
    },
    {
      match: ['酷航', 'SCOOT', 'TR'],
      code: 'SCOOT',
      grad: 'linear-gradient(135deg, #1e293b 0%, #ca8a04 60%, #eab308 100%)',
      accent: '#ca8a04',
      accentSoft: '#fefce8',
      accentBorder: '#fef08a',
      checkInUrl: 'https://www.flyscoot.com/zhtw/fly-scoot/at-the-airport/check-in'
    },
    {
      match: ['亞洲航空', 'AIRASIA', 'AK', 'D7'],
      code: 'AIRASIA',
      grad: 'linear-gradient(135deg, #991b1b 0%, #e11d48 60%, #f43f5e 100%)',
      accent: '#e11d48',
      accentSoft: '#fff1f2',
      accentBorder: '#fecdd3',
      checkInUrl: 'https://www.airasia.com/check-in/v2/zh/tw'
    },
    {
      match: ['華信', 'MANDARIN', 'AE'],
      code: 'MANDARIN',
      grad: 'linear-gradient(135deg, #1e3a8a 0%, #2563eb 60%, #0ea5e9 100%)',
      accent: '#2563eb',
      accentSoft: '#eff6ff',
      accentBorder: '#bfdbfe',
      checkInUrl: 'https://www.mandarin-airlines.com/'
    },
    {
      match: ['立榮', 'UNI AIR', 'B7'],
      code: 'UNI AIR',
      grad: 'linear-gradient(135deg, #14532d 0%, #16a34a 60%, #22c55e 100%)',
      accent: '#16a34a',
      accentSoft: '#f0fdf4',
      accentBorder: '#bbf7d0',
      checkInUrl: 'https://www.uniair.com.tw/'
    }
  ];

  function getAirlineTheme(flight) {
    const hay = `${flight?.airline || ''} ${flight?.bookingRef || ''}`.toUpperCase();
    for (const item of AIRLINE_THEMES) {
      if (item.match.some(kw => hay.includes(kw))) return item;
    }
    // 依去程 / 回程 / 國內線 / 中轉預設高質感漸層
    if (flight?.bound === '回程') {
      return {
        code: 'RETURN',
        grad: 'linear-gradient(135deg, #9f1239 0%, #e11d48 58%, #f43f5e 100%)',
        accent: '#e11d48',
        accentSoft: '#fff1f2',
        accentBorder: '#fecdd3',
        checkInUrl: ''
      };
    }
    if (flight?.bound === '國內線') {
      return {
        code: 'DOMESTIC',
        grad: 'linear-gradient(135deg, #065f46 0%, #059669 60%, #10b981 100%)',
        accent: '#059669',
        accentSoft: '#ecfdf5',
        accentBorder: '#a7f3d0',
        checkInUrl: ''
      };
    }
    if (flight?.bound === '中轉') {
      return {
        code: 'TRANSIT',
        grad: 'linear-gradient(135deg, #4c1d95 0%, #6d28d9 60%, #8b5cf6 100%)',
        accent: '#6d28d9',
        accentSoft: '#f5f3ff',
        accentBorder: '#ddd6fe',
        checkInUrl: ''
      };
    }
    return {
      code: 'OUTBOUND',
      grad: 'linear-gradient(135deg, #1e3a8a 0%, #2563eb 58%, #3b82f6 100%)',
      accent: '#2563eb',
      accentSoft: '#eff6ff',
      accentBorder: '#bfdbfe',
      checkInUrl: ''
    };
  }

  // ==========================================================================
  // 3. 通用工具函式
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

  function maskCode(code) {
    const s = String(code || '').trim();
    if (s.length <= 4) return '••••';
    return `${s.slice(0, 2)}${'•'.repeat(Math.max(3, s.length - 4))}${s.slice(-2)}`;
  }

  function parseDateObj(dateStr) {
    if (!dateStr) return null;
    const m = String(dateStr).trim().match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return isNaN(d.getTime()) ? null : d;
  }

  function formatWeekday(dateStr) {
    const d = parseDateObj(dateStr);
    if (!d) return '';
    const days = ['日', '一', '二', '三', '四', '五', '六'];
    return `(${days[d.getDay()]})`;
  }

  function cleanAirlineName(name) {
    if (!name) return '';
    return String(name).trim();
  }

  function buildOnlineCheckInUrl(flight, theme) {
    if (theme.checkInUrl) return theme.checkInUrl;
    const q = `${flight?.airline || ''} 線上報到 online check in`.trim();
    return `https://www.google.com/search?q=${encodeURIComponent(q)}`;
  }

  function buildFlightStatusUrl(flight) {
    const q = `${flight?.airline || ''} ${flight?.bookingRef || ''} flight status`.trim() || 'flight status';
    return `https://www.google.com/search?q=${encodeURIComponent(q)}`;
  }

  /**
   * 計算全航程總覽：航線串聯 (TPE ➔ SDJ ➔ NRT ➔ TPE) 與起飛倒數
   */
  function computeFlightSummary(flights, tripStartDate) {
    const routeChain = [];
    (flights || []).forEach(f => {
      const dep = (f.depCode || '').trim().toUpperCase();
      const arr = (f.arrCode || '').trim().toUpperCase();
      if (dep && routeChain[routeChain.length - 1] !== dep) routeChain.push(dep);
      if (arr && routeChain[routeChain.length - 1] !== arr) routeChain.push(arr);
    });

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    let nextFlight = null;
    let nextDiffDays = null;

    (flights || []).forEach(f => {
      const d = parseDateObj(f.depDate);
      if (!d) return;
      const diff = Math.round((d.getTime() - todayStart) / 86400000);
      if (diff >= 0 && (nextDiffDays === null || diff < nextDiffDays)) {
        nextDiffDays = diff;
        nextFlight = f;
      }
    });

    if (nextDiffDays === null && tripStartDate) {
      const d = parseDateObj(tripStartDate);
      if (d) {
        const diff = Math.round((d.getTime() - todayStart) / 86400000);
        if (diff >= 0) nextDiffDays = diff;
      }
    }

    let countdown = { type: 'neutral', text: `✈️ 共規劃 ${(flights || []).length} 段航程` };
    if (nextDiffDays === 0) {
      const label = nextFlight ? `${nextFlight.bound || '航班'} ${nextFlight.depTime || ''}`.trim() : '航班';
      countdown = {
        type: 'urgent',
        text: `🚨 今日起飛 (${label})！建議提前 2.5～3 小時抵達機場報到`
      };
    } else if (nextDiffDays === 1) {
      countdown = {
        type: 'soon',
        text: `⏰ 明天就要起飛囉！別忘了確認護照、登機證與網路報到`
      };
    } else if (nextDiffDays !== null && nextDiffDays > 1) {
      const segName = nextFlight?.bound || '出發';
      countdown = {
        type: 'upcoming',
        text: `⏳ 距離${segName}起飛還有 ${nextDiffDays} 天`
      };
    } else if ((flights || []).length > 0) {
      const anyDated = flights.some(f => Boolean(parseDateObj(f.depDate)));
      if (anyDated) {
        countdown = { type: 'done', text: '✨ 所有航段皆已順利完成飛行' };
      }
    }

    return { routeChain, countdown };
  }

  /**
   * 彙整「機票訂單編號」：相同訂單號自動合併去回程，不重複顯示
   */
  function collectOrderGroups(flights) {
    const map = new Map();
    (flights || []).forEach((f, idx) => {
      const raw = String(f.orderNo || '').trim();
      if (!raw) return;
      const key = raw.toUpperCase();
      const segLabel = `${f.bound || `第${idx + 1}段`}${f.depCode && f.arrCode ? ` ${f.depCode.toUpperCase()}➔${f.arrCode.toUpperCase()}` : ''}`;
      if (!map.has(key)) {
        map.set(key, {
          orderNo: raw,
          airline: cleanAirlineName(f.airline),
          segments: [segLabel]
        });
      } else {
        const entry = map.get(key);
        if (!entry.segments.includes(segLabel)) entry.segments.push(segLabel);
        if (!entry.airline && f.airline) entry.airline = cleanAirlineName(f.airline);
      }
    });
    return Array.from(map.values());
  }

  /**
   * 產生精美的純 CSS 裝飾條碼（登機證真實票券感）
   */
  function renderBarcodeSvg(seedStr) {
    const str = String(seedStr || 'SMARTTRAVEL2026');
    const widths = [2, 1, 3, 1, 2, 1, 1, 3, 2, 1, 2, 3, 1, 1, 2, 1, 3, 2, 1, 2, 1, 1, 3, 1, 2, 2, 1, 3, 1, 2, 1, 2];
    let x = 0;
    const rects = [];
    for (let i = 0; i < widths.length; i++) {
      const ch = str.charCodeAt(i % str.length) || 65;
      const w = widths[(i + ch) % widths.length];
      if (i % 2 === 0) {
        rects.push(`<rect x="${x}" y="0" width="${w}" height="24" rx="0.5" fill="currentColor"/>`);
      }
      x += w + 1.5;
    }
    return `<svg viewBox="0 0 ${Math.max(90, x)} 24" preserveAspectRatio="none" class="sfp-barcode-svg" aria-hidden="true">${rects.join('')}</svg>`;
  }

  // ==========================================================================
  // 4. 獨立樣式注入（#sfp-inline-stage 與 #sfp-overlay-root 專屬命名空間）
  // ==========================================================================
  function injectStyles() {
    if (document.getElementById('sfp-plugin-styles')) return;
    const style = document.createElement('style');
    style.id = 'sfp-plugin-styles';
    style.textContent = `
      /* 隱藏原生航班清單（保留 Vue DOM 供編輯模式隨時無縫切換） */
      [data-sfp-hidden="1"] {
        display: none !important;
      }

      #sfp-inline-stage, #sfp-inline-stage *,
      #sfp-overlay-root, #sfp-overlay-root * {
        box-sizing: border-box;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang TC", "Microsoft JhengHei", sans-serif;
      }

      #sfp-inline-stage {
        width: 100%;
        padding: 0 4px 12px;
      }
      @media (min-width: 768px) {
        #sfp-inline-stage { padding: 0 0 16px; }
      }

      /* 頂部標題與精簡控制列 */
      .sfp-topbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 14px;
        padding: 0 2px;
      }
      .sfp-title {
        margin: 0;
        font-size: 18px;
        font-weight: 900;
        color: #0f172a;
        display: flex;
        align-items: center;
        gap: 6px;
        white-space: nowrap;
      }
      @media (min-width: 520px) {
        .sfp-title { font-size: 21px; }
      }
      .sfp-top-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }
      .sfp-desktop-only { display: none; }
      .sfp-mobile-only { display: inline; }
      @media (min-width: 520px) {
        .sfp-desktop-only { display: inline; }
        .sfp-mobile-only { display: none; }
      }

      .sfp-opt-btn {
        height: 33px;
        border: 1.5px solid #cbd5e1;
        background: #ffffff;
        color: #334155;
        border-radius: 11px;
        padding: 0 10px;
        font-size: 12px;
        font-weight: 800;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        white-space: nowrap;
        box-shadow: 0 2px 6px rgba(15, 23, 42, 0.05);
        transition: all 0.15s ease;
      }
      .sfp-opt-btn:hover { background: #f1f5f9; }
      .sfp-opt-btn.sfp-opt-on {
        background: #0f172a;
        border-color: #0f172a;
        color: #ffffff;
      }

      .sfp-add-btn {
        height: 33px;
        border: none;
        background: linear-gradient(135deg, #2563eb, #1d4ed8);
        color: #ffffff;
        border-radius: 11px;
        padding: 0 12px;
        font-size: 12px;
        font-weight: 900;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        white-space: nowrap;
        box-shadow: 0 4px 12px rgba(37, 99, 235, 0.25);
        transition: transform 0.14s ease, filter 0.14s ease;
      }
      .sfp-add-btn:hover { filter: brightness(1.06); transform: translateY(-1px); }

      /* 編輯中 / 原始模式快速返回橫幅 */
      .sfp-mode-banner {
        background: linear-gradient(135deg, #eff6ff, #e0f2fe);
        border: 1.5px solid #93c5fd;
        border-radius: 16px;
        padding: 10px 14px;
        margin-bottom: 14px;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .sfp-mode-banner-text {
        font-size: 12.5px;
        font-weight: 800;
        color: #1e3a8a;
        line-height: 1.45;
      }
      .sfp-mode-banner-btn {
        border: none;
        background: #2563eb;
        color: #ffffff;
        border-radius: 10px;
        padding: 7px 12px;
        font-size: 12px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
        box-shadow: 0 3px 10px rgba(37, 99, 235, 0.24);
      }
      .sfp-mode-banner-btn:hover { background: #1d4ed8; }

      /* 編輯者專屬彈性顯示設定面板 */
      .sfp-settings-panel {
        background: #ffffff;
        border: 1.5px solid #e2e8f0;
        border-radius: 18px;
        padding: 13px 15px;
        margin-bottom: 14px;
        box-shadow: 0 8px 22px rgba(15, 23, 42, 0.06);
        display: flex;
        flex-direction: column;
        gap: 6px;
        animation: sfpPop 0.16s ease-out;
      }
      .sfp-settings-title {
        font-size: 11px;
        font-weight: 900;
        color: #64748b;
        letter-spacing: 0.4px;
        margin-bottom: 2px;
      }
      .sfp-switch-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 7px 6px;
        border-radius: 10px;
        cursor: pointer;
        user-select: none;
        transition: background 0.14s ease;
      }
      .sfp-switch-row:hover { background: #f8fafc; }
      .sfp-switch-label {
        font-size: 13px;
        font-weight: 800;
        color: #1e293b;
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
      }
      .sfp-switch-hint {
        font-size: 10.5px;
        font-weight: 700;
        color: #94a3b8;
        white-space: nowrap;
      }
      .sfp-switch-pill {
        width: 38px;
        height: 22px;
        border-radius: 999px;
        background: #cbd5e1;
        position: relative;
        flex-shrink: 0;
        transition: background 0.18s ease;
      }
      .sfp-switch-pill::after {
        content: "";
        position: absolute;
        top: 3px;
        left: 3px;
        width: 16px;
        height: 16px;
        border-radius: 999px;
        background: #ffffff;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.22);
        transition: transform 0.18s ease;
      }
      .sfp-switch-pill.sfp-on {
        background: #2563eb;
      }
      .sfp-switch-pill.sfp-on::after {
        transform: translateX(16px);
      }
      .sfp-settings-foot {
        border-top: 1px dashed #e2e8f0;
        margin-top: 4px;
        padding-top: 8px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .sfp-settings-note {
        font-size: 10.5px;
        font-weight: 700;
        color: #94a3b8;
      }
      .sfp-raw-link {
        border: none;
        background: transparent;
        color: #64748b;
        font-size: 11px;
        font-weight: 800;
        cursor: pointer;
        padding: 3px 6px;
        border-radius: 7px;
        white-space: nowrap;
        text-decoration: underline;
      }
      .sfp-raw-link:hover { color: #0f172a; background: #f1f5f9; }

      /* 1. Flighty 航程總覽儀表板（彈性開關） */
      .sfp-dash {
        background: linear-gradient(135deg, #0f172a 0%, #1e293b 65%, #334155 100%);
        color: #ffffff;
        border-radius: 22px;
        padding: 15px 16px;
        margin-bottom: 14px;
        box-shadow: 0 12px 28px rgba(15, 23, 42, 0.16);
        border: 1px solid rgba(255, 255, 255, 0.08);
      }
      .sfp-dash-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 10px;
      }
      .sfp-dash-label {
        font-size: 10.5px;
        font-weight: 900;
        letter-spacing: 0.8px;
        color: #94a3b8;
        white-space: nowrap;
      }
      .sfp-dash-count {
        font-size: 11px;
        font-weight: 900;
        background: rgba(255, 255, 255, 0.14);
        color: #e2e8f0;
        padding: 2px 9px;
        border-radius: 999px;
        white-space: nowrap;
      }
      .sfp-chain-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
        margin-bottom: 10px;
      }
      .sfp-chain-code {
        font-size: 17px;
        font-weight: 900;
        letter-spacing: 0.6px;
        color: #ffffff;
        background: rgba(255, 255, 255, 0.1);
        border: 1px solid rgba(255, 255, 255, 0.14);
        padding: 3px 10px;
        border-radius: 10px;
        font-variant-numeric: tabular-nums;
      }
      .sfp-chain-arrow {
        color: #38bdf8;
        font-size: 13px;
        font-weight: 900;
      }
      .sfp-countdown {
        font-size: 12px;
        font-weight: 800;
        padding: 8px 11px;
        border-radius: 12px;
        line-height: 1.45;
      }
      .sfp-cd-urgent {
        background: rgba(239, 68, 68, 0.22);
        border: 1px solid rgba(248, 113, 113, 0.45);
        color: #fecaca;
      }
      .sfp-cd-soon {
        background: rgba(245, 158, 11, 0.22);
        border: 1px solid rgba(251, 191, 36, 0.45);
        color: #fde68a;
      }
      .sfp-cd-upcoming {
        background: rgba(56, 189, 248, 0.16);
        border: 1px solid rgba(56, 189, 248, 0.35);
        color: #bae6fd;
      }
      .sfp-cd-done, .sfp-cd-neutral {
        background: rgba(255, 255, 255, 0.08);
        border: 1px solid rgba(255, 255, 255, 0.12);
        color: #cbd5e1;
      }

      /* 2. 獨立「機票訂單編號」隱私收納匣（僅主編者可見） */
      .sfp-order-vault {
        background: #ffffff;
        border: 1.5px solid #e2e8f0;
        border-radius: 18px;
        overflow: hidden;
        margin-bottom: 14px;
        box-shadow: 0 6px 18px rgba(15, 23, 42, 0.05);
      }
      .sfp-vault-head {
        background: #f8fafc;
        padding: 10px 14px;
        border-bottom: 1px solid #e2e8f0;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .sfp-vault-title {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
        font-size: 13px;
        font-weight: 900;
        color: #0f172a;
      }
      .sfp-vault-badge {
        font-size: 10.5px;
        font-weight: 800;
        color: #64748b;
        background: #e2e8f0;
        padding: 2px 8px;
        border-radius: 999px;
        white-space: nowrap;
      }
      .sfp-vault-controls {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .sfp-vault-mask-btn {
        border: 1px solid #cbd5e1;
        background: #ffffff;
        color: #334155;
        border-radius: 8px;
        padding: 4px 9px;
        font-size: 11px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
      }
      .sfp-vault-mask-btn:hover { background: #f1f5f9; }
      .sfp-vault-body {
        padding: 10px 14px;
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
        margin-bottom: 2px;
        word-break: break-word;
      }
      .sfp-order-code {
        font-size: 14.5px;
        font-weight: 900;
        color: #0f172a;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        letter-spacing: 0.5px;
        word-break: break-all;
      }
      .sfp-copy-mini {
        border: 1.5px solid #bfdbfe;
        background: #eff6ff;
        color: #1d4ed8;
        border-radius: 10px;
        padding: 6px 10px;
        font-size: 11.5px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .sfp-copy-mini:hover { background: #dbeafe; }

      /* 3. Apple Wallet 真實質感登機證票卡 */
      .sfp-pass-list {
        display: flex;
        flex-direction: column;
        gap: 18px;
      }
      .sfp-pass {
        background: #ffffff;
        border-radius: 26px;
        overflow: hidden;
        box-shadow: 0 12px 32px rgba(15, 23, 42, 0.1);
        border: 1px solid rgba(15, 23, 42, 0.08);
        position: relative;
        transition: transform 0.2s ease, box-shadow 0.2s ease;
      }
      .sfp-pass:hover {
        transform: translateY(-2px);
        box-shadow: 0 16px 38px rgba(15, 23, 42, 0.14);
      }

      /* 票頭區（航空專屬品牌色） */
      .sfp-pass-head {
        color: #ffffff;
        padding: 16px 16px 15px;
        position: relative;
      }
      .sfp-pass-head-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 10px;
      }
      .sfp-pass-bound-wrap {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
      }
      .sfp-bound-pill {
        background: rgba(255, 255, 255, 0.22);
        backdrop-filter: blur(6px);
        border: 1px solid rgba(255, 255, 255, 0.25);
        color: #ffffff;
        border-radius: 999px;
        padding: 3px 10px;
        font-size: 11.5px;
        font-weight: 900;
        white-space: nowrap;
      }
      .sfp-date-text {
        font-size: 13px;
        font-weight: 900;
        color: rgba(255, 255, 255, 0.96);
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }
      .sfp-head-edit-tools {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
      }
      .sfp-icon-btn {
        width: 28px;
        height: 28px;
        border: none;
        border-radius: 8px;
        background: rgba(0, 0, 0, 0.22);
        color: #ffffff;
        font-size: 12px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        transition: background 0.14s ease;
      }
      .sfp-icon-btn:hover { background: rgba(0, 0, 0, 0.42); }
      .sfp-icon-btn.sfp-del:hover { background: #ef4444; }
      .sfp-icon-btn:disabled { opacity: 0.35; cursor: not-allowed; }

      .sfp-pass-head-sub {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .sfp-airline-name {
        font-size: 15px;
        font-weight: 900;
        color: #ffffff;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        min-width: 0;
      }
      .sfp-flightno-badge {
        border: 1px solid rgba(255, 255, 255, 0.34);
        background: rgba(255, 255, 255, 0.18);
        color: #ffffff;
        border-radius: 10px;
        padding: 4px 9px;
        font-size: 12.5px;
        font-weight: 900;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        letter-spacing: 0.5px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 5px;
        white-space: nowrap;
        flex-shrink: 0;
        transition: background 0.15s ease, transform 0.12s ease;
      }
      .sfp-flightno-badge:hover {
        background: rgba(255, 255, 255, 0.3);
        transform: scale(1.03);
      }

      /* 票身航線主視覺區（手機寬度零亂跨行） */
      .sfp-route-body {
        padding: 18px 16px 16px;
        background: #ffffff;
      }
      .sfp-route-grid {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 92px minmax(0, 1fr);
        align-items: center;
        gap: 6px;
      }
      @media (min-width: 520px) {
        .sfp-route-grid {
          grid-template-columns: minmax(0, 1fr) 136px minmax(0, 1fr);
          gap: 12px;
        }
      }
      .sfp-airport-col {
        display: flex;
        flex-direction: column;
        min-width: 0;
      }
      .sfp-airport-col.sfp-left { align-items: flex-start; text-align: left; }
      .sfp-airport-col.sfp-right { align-items: flex-end; text-align: right; }

      .sfp-iata {
        font-size: 32px;
        font-weight: 900;
        line-height: 1.05;
        letter-spacing: 0.8px;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }
      @media (min-width: 520px) {
        .sfp-iata { font-size: 40px; }
      }
      .sfp-loc {
        font-size: 11.5px;
        font-weight: 700;
        color: #64748b;
        margin-top: 4px;
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .sfp-time-pill {
        margin-top: 10px;
        font-size: 22px;
        font-weight: 900;
        color: #0f172a;
        line-height: 1;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }
      @media (min-width: 520px) {
        .sfp-time-pill { font-size: 26px; }
      }
      .sfp-time-lbl {
        font-size: 10px;
        font-weight: 800;
        color: #94a3b8;
        margin-top: 3px;
        letter-spacing: 0.4px;
        white-space: nowrap;
      }

      /* 中央飛行弧線軌道 */
      .sfp-arc-col {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        text-align: center;
        gap: 3px;
      }
      .sfp-dur-text {
        font-size: 11px;
        font-weight: 900;
        color: #475569;
        white-space: nowrap;
      }
      .sfp-arc-svg {
        width: 100%;
        height: 28px;
        display: block;
      }
      .sfp-craft-pill {
        font-size: 10px;
        font-weight: 800;
        color: #64748b;
        background: #f1f5f9;
        border: 1px solid #e2e8f0;
        padding: 1px 7px;
        border-radius: 999px;
        white-space: nowrap;
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      /* 快捷動作列（線上報到 / 航班動態 / 全螢幕登機證） */
      .sfp-quick-actions {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 7px;
        margin-top: 15px;
      }
      .sfp-qa-btn {
        text-decoration: none;
        border: 1.5px solid #e2e8f0;
        background: #f8fafc;
        color: #1e293b;
        border-radius: 12px;
        padding: 8px 4px;
        font-size: 11.5px;
        font-weight: 800;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        white-space: nowrap;
        transition: all 0.14s ease;
      }
      .sfp-qa-btn:hover {
        background: #f1f5f9;
        border-color: #cbd5e1;
      }
      .sfp-qa-btn.sfp-qa-primary {
        color: #ffffff;
        border-color: transparent;
        box-shadow: 0 4px 12px rgba(15, 23, 42, 0.15);
      }
      .sfp-qa-btn.sfp-qa-primary:hover {
        filter: brightness(1.07);
      }

      /* 左右半圓打孔虛線撕票線 */
      .sfp-perf-divider {
        position: relative;
        height: 22px;
        background: #ffffff;
        display: flex;
        align-items: center;
        padding: 0 18px;
      }
      .sfp-perf-line {
        width: 100%;
        border-top: 2px dashed #cbd5e1;
      }
      .sfp-perf-divider::before,
      .sfp-perf-divider::after {
        content: "";
        position: absolute;
        top: 50%;
        width: 22px;
        height: 22px;
        border-radius: 999px;
        background: #f3f4f6;
        border: 1px solid rgba(15, 23, 42, 0.08);
        transform: translateY(-50%);
      }
      .sfp-perf-divider::before { left: -12px; }
      .sfp-perf-divider::after { right: -12px; }

      /* 憑證相簿橫列 */
      .sfp-voucher-strip {
        padding: 2px 16px 12px;
        background: #ffffff;
      }
      .sfp-section-mini-lbl {
        font-size: 11px;
        font-weight: 800;
        color: #64748b;
        margin-bottom: 7px;
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .sfp-thumb-row {
        display: flex;
        gap: 8px;
        overflow-x: auto;
        padding-bottom: 2px;
        scrollbar-width: none;
      }
      .sfp-thumb-row::-webkit-scrollbar { display: none; }
      .sfp-thumb-img {
        height: 68px;
        width: auto;
        border-radius: 11px;
        border: 1.5px solid #e2e8f0;
        object-fit: cover;
        cursor: pointer;
        flex-shrink: 0;
        transition: transform 0.16s ease;
      }
      .sfp-thumb-img:hover { transform: scale(1.04); }

      /* 旅客名單區（姓名與座位/行李整齊對齊不擠壓） */
      .sfp-pax-section {
        background: #f8fafc;
        border-top: 1px solid #eef2f6;
      }
      .sfp-pax-toggle {
        width: 100%;
        border: none;
        background: transparent;
        padding: 10px 16px;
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
        padding: 0 14px 12px;
        display: flex;
        flex-direction: column;
        gap: 7px;
      }
      .sfp-pax-row {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 13px;
        padding: 9px 11px;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .sfp-pax-left {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        flex: 1 1 130px;
      }
      .sfp-pax-avatar {
        width: 28px;
        height: 28px;
        border-radius: 999px;
        background: #f1f5f9;
        display: flex;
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
        line-height: 1.25;
      }
      .sfp-pax-pills {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
        margin-left: auto;
      }
      .sfp-pax-pill {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        padding: 3px 8px;
        border-radius: 8px;
        font-size: 11.5px;
        font-weight: 900;
        white-space: nowrap;
        border: 1px solid;
      }

      /* 底部裝飾條碼頁尾 */
      .sfp-pass-foot {
        padding: 10px 16px 13px;
        background: #ffffff;
        border-top: 1px solid #f1f5f9;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .sfp-barcode-wrap {
        flex: 1;
        max-width: 180px;
        color: #334155;
        opacity: 0.72;
      }
      .sfp-barcode-svg {
        width: 100%;
        height: 22px;
        display: block;
      }
      .sfp-foot-meta {
        font-size: 10.5px;
        font-weight: 800;
        color: #94a3b8;
        text-align: right;
        white-space: nowrap;
      }

      /* 空狀態 */
      .sfp-empty {
        background: #ffffff;
        border: 2px dashed #cbd5e1;
        border-radius: 22px;
        padding: 36px 20px;
        text-align: center;
      }

      /* ====================================================================
       * 全螢幕大字體登機證 Modal（z-index: 720，低於主程式大圖 z-[800]）
       * ==================================================================== */
      .sfp-backdrop {
        position: fixed;
        inset: 0;
        z-index: 720;
        background: rgba(15, 23, 42, 0.76);
        backdrop-filter: blur(6px);
        -webkit-backdrop-filter: blur(6px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 12px;
        overscroll-behavior: contain;
        touch-action: none;
      }
      .sfp-modal-shell {
        width: 100%;
        max-width: 440px;
        max-height: 90vh;
        display: flex;
        flex-direction: column;
        gap: 10px;
        animation: sfpPop 0.2s ease-out;
      }
      @keyframes sfpPop {
        from { opacity: 0; transform: scale(0.95) translateY(8px); }
        to { opacity: 1; transform: scale(1) translateY(0); }
      }
      .sfp-modal-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        color: #ffffff;
        padding: 0 4px;
      }
      .sfp-modal-tag {
        font-size: 12.5px;
        font-weight: 900;
        background: rgba(255, 255, 255, 0.16);
        border: 1px solid rgba(255, 255, 255, 0.22);
        padding: 5px 12px;
        border-radius: 999px;
        white-space: nowrap;
      }
      .sfp-modal-close {
        width: 34px;
        height: 34px;
        border: none;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.18);
        color: #ffffff;
        font-size: 17px;
        font-weight: 900;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .sfp-modal-close:hover { background: rgba(255, 255, 255, 0.3); }
      .sfp-modal-scroll {
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
        overscroll-behavior: contain;
        touch-action: pan-y;
        border-radius: 26px;
      }
      .sfp-modal-scroll .sfp-pass:hover {
        transform: none;
      }
      .sfp-modal-scroll .sfp-perf-divider::before,
      .sfp-modal-scroll .sfp-perf-divider::after {
        background: rgba(15, 23, 42, 0.78);
        border-color: transparent;
      }
      .sfp-modal-nav {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 0 4px;
      }
      .sfp-nav-btn {
        border: 1px solid rgba(255, 255, 255, 0.24);
        background: rgba(255, 255, 255, 0.14);
        color: #ffffff;
        border-radius: 12px;
        padding: 8px 14px;
        font-size: 12.5px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
      }
      .sfp-nav-btn:hover:not(:disabled) { background: rgba(255, 255, 255, 0.26); }
      .sfp-nav-btn:disabled { opacity: 0.32; cursor: not-allowed; }
      .sfp-nav-counter {
        font-size: 12px;
        font-weight: 800;
        color: #e2e8f0;
        white-space: nowrap;
      }

      /* 底部複製提示條 */
      .sfp-toast {
        position: fixed;
        left: 50%;
        bottom: 72px;
        transform: translateX(-50%) translateY(16px);
        z-index: 920;
        background: rgba(15, 23, 42, 0.94);
        color: #ffffff;
        padding: 9px 16px;
        border-radius: 999px;
        font-size: 12.5px;
        font-weight: 800;
        box-shadow: 0 12px 28px rgba(0, 0, 0, 0.3);
        border: 1px solid rgba(255, 255, 255, 0.15);
        opacity: 0;
        pointer-events: none;
        white-space: nowrap;
        max-width: calc(100vw - 24px);
        overflow: hidden;
        text-overflow: ellipsis;
        transition: opacity 0.2s ease, transform 0.2s ease;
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
  // 5. 建立獨立浮層容器（Toast ＋ 全螢幕登機證彈窗，完全位於 #app 外部）
  // ==========================================================================
  function ensureOverlayDom() {
    if (document.getElementById('sfp-overlay-root')) return;
    overlayRootEl = document.createElement('div');
    overlayRootEl.id = 'sfp-overlay-root';

    toastEl = document.createElement('div');
    toastEl.className = 'sfp-toast';

    modalHostEl = document.createElement('div');
    modalHostEl.id = 'sfp-modal-host';

    overlayRootEl.appendChild(toastEl);
    overlayRootEl.appendChild(modalHostEl);
    document.body.appendChild(overlayRootEl);

    // 浮層點擊委派
    modalHostEl.addEventListener('click', handleStageOrModalClick);
  }

  function showToast(msg) {
    if (!toastEl) return;
    if (state.toastTimer) clearTimeout(state.toastTimer);
    toastEl.textContent = msg;
    toastEl.classList.add('sfp-show');
    state.toastTimer = setTimeout(() => {
      toastEl.classList.remove('sfp-show');
    }, 2200);
  }

  function lockScroll() {
    if (state.modalFlightIdx !== null) return;
    state.bodyPrevOverflow = document.body.style.overflow;
    state.htmlPrevOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
  }

  function unlockScroll() {
    document.body.style.overflow = state.bodyPrevOverflow || '';
    document.documentElement.style.overflow = state.htmlPrevOverflow || '';
  }

  // ==========================================================================
  // 6. 定位原生「航班」區塊並掛載獨立舞台 #sfp-inline-stage
  // ==========================================================================
  function findNativeFlightView() {
    const appEl = document.getElementById('app');
    if (!appEl) return null;
    const h2List = appEl.querySelectorAll('h2');
    for (const h2 of h2List) {
      if ((h2.textContent || '').includes('航班資訊總覽')) {
        let cur = h2.parentElement;
        while (cur && cur !== appEl) {
          if (cur.classList && cur.classList.contains('space-y-4')) {
            return cur;
          }
          cur = cur.parentElement;
        }
      }
    }
    return null;
  }

  function ensureInlineStage(nativeViewEl) {
    let stage = document.getElementById('sfp-inline-stage');
    if (!stage) {
      stage = document.createElement('div');
      stage.id = 'sfp-inline-stage';
      stage.addEventListener('click', handleStageOrModalClick);
      state.lastStageHtml = '';
    }
    if (nativeViewEl && nativeViewEl.parentElement && stage.nextSibling !== nativeViewEl) {
      nativeViewEl.parentElement.insertBefore(stage, nativeViewEl);
    }
    return stage;
  }

  function setStageHtml(stage, html) {
    if (!stage || state.lastStageHtml === html) return;
    state.lastStageHtml = html;
    stage.innerHTML = html;
  }

  function cleanupInlineStage() {
    if (state.nativeViewEl) {
      if (state.nativeViewEl.isConnected) {
        try { state.nativeViewEl.removeAttribute('data-sfp-hidden'); } catch (e) {}
      }
      state.nativeViewEl = null;
    }
    const stage = document.getElementById('sfp-inline-stage');
    if (stage) stage.remove();
    state.lastStageHtml = '';
  }
    if (nativeViewEl && nativeViewEl.parentElement && stage.nextSibling !== nativeViewEl) {
      nativeViewEl.parentElement.insertBefore(stage, nativeViewEl);
    }
    return stage;
  }

  function cleanupInlineStage() {
    if (state.nativeViewEl) {
      try { state.nativeViewEl.removeAttribute('data-sfp-hidden'); } catch (e) {}
      state.nativeViewEl = null;
    }
    const stage = document.getElementById('sfp-inline-stage');
    if (stage) stage.remove();
  }

  // ==========================================================================
  // 7. 渲染單張 Apple Wallet 登機證票卡（支援列表模式 & 全螢幕大字模式）
  // ==========================================================================
  function renderBoardingPassCard(flight, idx, isModal) {
    const vm = state.vm;
    const theme = getAirlineTheme(flight);
    const totalFlights = vm.tripData?.flights?.length || 0;
    const bound = flight.bound || '去程';
    const boundIcon = bound === '回程' ? '🛬' : (bound === '國內線' ? '✈️' : (bound === '中轉' ? '🔄' : '🛫'));
    const depDateStr = flight.depDate ? `${flight.depDate} ${formatWeekday(flight.depDate)}`.trim() : '尚未設定日期';
    const airlineStr = cleanAirlineName(flight.airline) || '尚未選擇航空公司';
    const flightNoStr = String(flight.bookingRef || '').trim().toUpperCase();
    const depCode = (flight.depCode || '---').trim().toUpperCase();
    const arrCode = (flight.arrCode || '---').trim().toUpperCase();
    const paxList = Array.isArray(flight.passengers) ? flight.passengers : [];
    const imgList = Array.isArray(flight.images) ? flight.images : [];
    const showPax = isModal ? true : (flight.showPax !== false);

    // 編輯模式右上角按鈕（全螢幕模式不顯示編輯鈕）
    const editToolsHtml = (!isModal && vm.isEditor)
      ? `
        <div class="sfp-head-edit-tools">
          ${totalFlights > 1 ? `
            <button type="button" class="sfp-icon-btn" data-act="move-up" data-idx="${idx}" ${idx === 0 ? 'disabled' : ''} title="上移">⬆️</button>
            <button type="button" class="sfp-icon-btn" data-act="move-down" data-idx="${idx}" ${idx === totalFlights - 1 ? 'disabled' : ''} title="下移">⬇️</button>
          ` : ''}
          <button type="button" class="sfp-icon-btn" data-act="edit-flight" data-idx="${idx}" title="編輯航班">✏️</button>
          <button type="button" class="sfp-icon-btn sfp-del" data-act="delete-flight" data-idx="${idx}" title="刪除航班">✕</button>
        </div>
      `
      : '';

    // 航班編號（點擊直接複製）
    const flightNoBadgeHtml = flightNoStr
      ? `<button type="button" class="sfp-flightno-badge" data-act="copy" data-text="${esc(flightNoStr)}" data-label="航班編號 ${esc(flightNoStr)}" title="點擊複製航班編號">
          <span>${esc(flightNoStr)}</span><span style="font-size:10px;opacity:0.9;">📋</span>
         </button>`
      : `<span class="sfp-flightno-badge" style="cursor:default;opacity:0.7;">未填班號</span>`;

    // 快捷動作列（線上報到 / 航班動態 / 全螢幕登機證）
    const checkInUrl = buildOnlineCheckInUrl(flight, theme);
    const statusUrl = buildFlightStatusUrl(flight);
    const quickActionsHtml = `
      <div class="sfp-quick-actions" style="${isModal ? 'grid-template-columns: repeat(2, minmax(0, 1fr));' : ''}">
        <a href="${esc(checkInUrl)}" target="_blank" rel="noopener noreferrer" class="sfp-qa-btn">
          <span>🌐</span><span>線上報到</span>
        </a>
        <a href="${esc(statusUrl)}" target="_blank" rel="noopener noreferrer" class="sfp-qa-btn">
          <span>🔍</span><span>航班動態</span>
        </a>
        ${!isModal ? `
          <button type="button" class="sfp-qa-btn sfp-qa-primary" style="background:${theme.grad};" data-act="open-modal" data-idx="${idx}">
            <span>🎫</span><span>登機證</span>
          </button>
        ` : ''}
      </div>
    `;

    // 憑證照片橫列（點擊呼叫主程式原版雙指縮放放大鏡）
    const vouchersHtml = imgList.length > 0
      ? `
        <div class="sfp-voucher-strip">
          <div class="sfp-section-mini-lbl">
            <span>🖼️ 航班憑證與截圖 (${imgList.length})</span>
            <span style="font-size:10px;color:#94a3b8;">點擊放大</span>
          </div>
          <div class="sfp-thumb-row">
            ${imgList.map((src, imgIdx) => `
              <img src="${esc(src)}" class="sfp-thumb-img" data-act="open-img" data-idx="${idx}" data-img-idx="${imgIdx}" alt="航班憑證" />
            `).join('')}
          </div>
        </div>
      `
      : '';

    // 旅客資訊列
    let paxSectionHtml = '';
    if (paxList.length > 0) {
      const rowsHtml = paxList.map(p => `
        <div class="sfp-pax-row">
          <div class="sfp-pax-left">
            <span class="sfp-pax-avatar">${esc(p.avatar || '🧑')}</span>
            <span class="sfp-pax-name">${esc(p.name || '未填寫旅客姓名')}</span>
          </div>
          <div class="sfp-pax-pills">
            <span class="sfp-pax-pill" style="background:${theme.accentSoft};color:${theme.accent};border-color:${theme.accentBorder};">
              💺 ${esc(p.seat || '--')}
            </span>
            <span class="sfp-pax-pill" style="background:#f8fafc;color:#334155;border-color:#cbd5e1;">
              💼 ${esc(p.baggage || '--')}
            </span>
          </div>
        </div>
      `).join('');

      paxSectionHtml = `
        <div class="sfp-pax-section">
          ${!isModal ? `
            <button type="button" class="sfp-pax-toggle" data-act="toggle-pax" data-idx="${idx}">
              <span>👥 旅客座位與行李 (${paxList.length} 位)</span>
              <span style="font-size:11px;color:#64748b;">${showPax ? '▲ 收合' : '▼ 展開'}</span>
            </button>
          ` : `
            <div style="padding:10px 16px 6px;font-size:11.5px;font-weight:900;color:#475569;">
              👥 旅客座位與行李 (${paxList.length} 位)
            </div>
          `}
          ${showPax ? `<div class="sfp-pax-list">${rowsHtml}</div>` : ''}
        </div>
      `;
    }

    return `
      <div class="sfp-pass">
        <!-- 票頭 -->
        <div class="sfp-pass-head" style="background:${theme.grad};">
          <div class="sfp-pass-head-top">
            <div class="sfp-pass-bound-wrap">
              <span class="sfp-bound-pill">${boundIcon} ${esc(bound)}</span>
              <span class="sfp-date-text">${esc(depDateStr)}</span>
            </div>
            ${editToolsHtml}
          </div>
          <div class="sfp-pass-head-sub">
            <div class="sfp-airline-name" title="${esc(airlineStr)}">${esc(airlineStr)}</div>
            ${flightNoBadgeHtml}
          </div>
        </div>

        <!-- 票身航線 -->
        <div class="sfp-route-body">
          <div class="sfp-route-grid">
            <div class="sfp-airport-col sfp-left">
              <div class="sfp-iata" style="color:${theme.accent};">${esc(depCode)}</div>
              <div class="sfp-loc" title="${esc(flight.depLoc || '')}">${esc(flight.depLoc || '出發機場')}</div>
              <div class="sfp-time-pill">${esc(flight.depTime || '--:--')}</div>
              <div class="sfp-time-lbl">DEPARTURE 起飛</div>
            </div>

            <div class="sfp-arc-col">
              <div class="sfp-dur-text">${esc(flight.duration || '直飛')}</div>
              <svg viewBox="0 0 120 28" class="sfp-arc-svg" aria-hidden="true">
                <path d="M 8 22 Q 60 -2 112 22" fill="none" stroke="${theme.accent}" stroke-width="2" stroke-dasharray="4 4" opacity="0.45"/>
                <circle cx="8" cy="22" r="3" fill="${theme.accent}"/>
                <circle cx="112" cy="22" r="3" fill="${theme.accent}"/>
                <text x="60" y="14" text-anchor="middle" font-size="14">✈️</text>
              </svg>
              ${flight.aircraft ? `<div class="sfp-craft-pill">${esc(flight.aircraft)}</div>` : ''}
            </div>

            <div class="sfp-airport-col sfp-right">
              <div class="sfp-iata" style="color:${theme.accent};">${esc(arrCode)}</div>
              <div class="sfp-loc" title="${esc(flight.arrLoc || '')}">${esc(flight.arrLoc || '抵達機場')}</div>
              <div class="sfp-time-pill">${esc(flight.arrTime || '--:--')}</div>
              <div class="sfp-time-lbl">ARRIVAL 抵達</div>
            </div>
          </div>

          ${quickActionsHtml}
        </div>

        <!-- 左右半圓打孔撕票線 -->
        <div class="sfp-perf-divider"><div class="sfp-perf-line"></div></div>

        <!-- 憑證縮圖 -->
        ${vouchersHtml}

        <!-- 旅客名單 -->
        ${paxSectionHtml}

        <!-- 質感裝飾條碼頁尾 -->
        <div class="sfp-pass-foot">
          <div class="sfp-barcode-wrap">${renderBarcodeSvg(`${depCode}${arrCode}${flightNoStr}${idx}`)}</div>
          <div class="sfp-foot-meta">
            ${esc(theme.code)} · ${paxList.length > 0 ? `${paxList.length} PAX` : 'BOARDING PASS'}
          </div>
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // 8. 渲染航班主舞台（嚴格依權限與彈性開關組裝）
  // ==========================================================================
  function renderFlightStageNow(retryCount = 0) {
    const vm = state.vm;
    if (!vm || vm.appState !== 'TRIP' || vm.currentView !== '航班') {
      cleanupInlineStage();
      return;
    }

    const nativeViewEl = findNativeFlightView();
    if (!nativeViewEl) {
      if (retryCount < 10) {
        requestAnimationFrame(() => renderFlightStageNow(retryCount + 1));
      }
      return;
    }
    state.nativeViewEl = nativeViewEl;
    const stage = ensureInlineStage(nativeViewEl);

    const flights = Array.isArray(vm.tripData?.flights) ? vm.tripData.flights : [];
    const hasUnlocked = Boolean(vm.isEditor && flights.some(f => !f.isLocked));

    // 預覽模式與朋友分享連結：強制只顯示精美登機證，徹底移除原始版面
    const effectiveProMode = vm.isEditor ? state.proMode : true;

    // 狀態 A：僅限「編輯者」於編輯模式手動切換檢視原始卡片
    if (vm.isEditor && !effectiveProMode) {
      nativeViewEl.removeAttribute('data-sfp-hidden');
      setStageHtml(stage, `
        <div class="sfp-mode-banner">
          <div class="sfp-mode-banner-text">
            📋 目前暫時顯示原始卡片版面（預覽與分享連結只會呈現精美登機證）
          </div>
          <button type="button" class="sfp-mode-banner-btn" data-act="mode-pro">✨ 返回登機證</button>
        </div>
      `);
      return;
    }

    // 狀態 B：有航班處於解鎖編輯中 -> 保留原生 Vue 表單 100% 正常運作，上方掛上快速返回條
    if (hasUnlocked) {
      nativeViewEl.removeAttribute('data-sfp-hidden');
      setStageHtml(stage, `
        <div class="sfp-mode-banner">
          <div class="sfp-mode-banner-text">
            ✏️ 目前有航班正在編輯中，編輯完成後點擊卡片右上角 💾 即可回到登機證介面
          </div>
          <button type="button" class="sfp-mode-banner-btn" data-act="lock-all">💾 全部完成並看登機證</button>
        </div>
      `);
      return;
    }
    state.nativeViewEl = nativeViewEl;
    const stage = ensureInlineStage(nativeViewEl);

    const flights = Array.isArray(vm.tripData?.flights) ? vm.tripData.flights : [];
    const hasUnlocked = Boolean(vm.isEditor && flights.some(f => !f.isLocked));

    // 預覽模式與朋友分享連結：強制只顯示精美登機證，徹底移除原始版面
    const effectiveProMode = vm.isEditor ? state.proMode : true;

    // 狀態 A：僅限「編輯者」於編輯模式手動切換檢視原始卡片
    if (vm.isEditor && !effectiveProMode) {
      nativeViewEl.removeAttribute('data-sfp-hidden');
      stage.innerHTML = `
        <div class="sfp-mode-banner">
          <div class="sfp-mode-banner-text">
            📋 目前暫時顯示原始卡片版面（預覽與分享連結只會呈現精美登機證）
          </div>
          <button type="button" class="sfp-mode-banner-btn" data-act="mode-pro">✨ 返回登機證</button>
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

    // 狀態 C：專業登機證視圖（隱藏原生重複列表）
    nativeViewEl.setAttribute('data-sfp-hidden', '1');

    const summary = computeFlightSummary(flights, vm.tripData?.startDate);
    const orderGroups = vm.isOwner ? collectOrderGroups(flights) : [];

    // 編輯者彈性顯示設定面板（控制航程總覽與訂單編號開關）
    const settingsPanelHtml = (vm.isEditor && state.settingsOpen)
      ? `
        <div class="sfp-settings-panel">
          <div class="sfp-settings-title">⚙️ 航班版面顯示開關（自動記住偏好）</div>
          <div class="sfp-switch-row" data-act="toggle-overview">
            <span class="sfp-switch-label">📊 顯示「航程總覽」看板</span>
            <span class="sfp-switch-pill ${state.showOverview ? 'sfp-on' : ''}"></span>
          </div>
          ${vm.isOwner ? `
            <div class="sfp-switch-row" data-act="toggle-vault-show">
              <span class="sfp-switch-label">
                <span>🔐 顯示「機票訂單編號」</span>
                ${orderGroups.length === 0 ? '<span class="sfp-switch-hint">(尚未填寫)</span>' : `<span class="sfp-switch-hint">(${orderGroups.length} 筆)</span>`}
              </span>
              <span class="sfp-switch-pill ${state.showOrderVault ? 'sfp-on' : ''}"></span>
            </div>
          ` : ''}
          <div class="sfp-settings-foot">
            <span class="sfp-settings-note">預覽與分享連結僅保留精美登機證</span>
            <button type="button" class="sfp-raw-link" data-act="mode-raw">檢視原始卡片</button>
          </div>
        </div>
      `
      : '';

    // 1. Flighty 全航程總覽儀表板（受彈性開關控制，預設隱藏）
    const dashHtml = (state.showOverview && flights.length > 0)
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

    // 2. 獨立「機票訂單編號」隱私收納匣（僅主編者可見、受彈性開關控制，預設隱藏）
    const orderVaultHtml = (vm.isOwner && state.showOrderVault && orderGroups.length > 0)
      ? `
        <div class="sfp-order-vault">
          <div class="sfp-vault-head">
            <div class="sfp-vault-title">
              <span>🔐 機票訂單編號</span>
              <span class="sfp-vault-badge">僅主編者可見 · ${orderGroups.length} 筆</span>
            </div>
            <div class="sfp-vault-controls">
              <button type="button" class="sfp-vault-mask-btn" data-act="toggle-mask">
                ${state.maskOrderNo ? '👁️ 顯示' : '🙈 遮蔽'}
              </button>
              <button type="button" class="sfp-vault-mask-btn" data-act="toggle-vault-show" title="隱藏訂單編號">
                ✕ 隱藏
              </button>
            </div>
          </div>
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

    // 頂部精簡按鈕（親友檢視時完全乾淨，無任何多餘按鈕）
    const ownerVaultBtnHtml = (vm.isOwner && orderGroups.length > 0)
      ? `<button type="button" class="sfp-opt-btn ${state.showOrderVault ? 'sfp-opt-on' : ''}" data-act="toggle-vault-show" title="展開或隱藏機票訂單編號">
          <span>🔐</span><span class="sfp-desktop-only">${state.showOrderVault ? '隱藏訂單' : '訂單編號'}</span><span class="sfp-mobile-only">單號</span>
         </button>`
      : '';

    const editorSettingBtnHtml = vm.isEditor
      ? `<button type="button" class="sfp-opt-btn ${state.settingsOpen ? 'sfp-opt-on' : ''}" data-act="toggle-settings" title="版面顯示開關">
          <span>⚙️</span><span class="sfp-desktop-only">顯示</span>
         </button>`
      : '';

    const addFlightBtnHtml = vm.isEditor
      ? `<button type="button" class="sfp-add-btn" data-act="add-flight">
          <span>＋</span><span class="sfp-desktop-only">新增航班</span><span class="sfp-mobile-only">新增</span>
         </button>`
      : '';

    const topActionsHtml = (ownerVaultBtnHtml || editorSettingBtnHtml || addFlightBtnHtml)
      ? `<div class="sfp-top-actions">${ownerVaultBtnHtml}${editorSettingBtnHtml}${addFlightBtnHtml}</div>`
      : '';

    setStageHtml(stage, `
      <div class="sfp-topbar">
        <h2 class="sfp-title">✈️ 航班登機證</h2>
        ${topActionsHtml}
      </div>
      ${settingsPanelHtml}
      ${dashHtml}
      ${orderVaultHtml}
      ${cardsHtml}
    `);
  }

  function scheduleRender(immediate = false) {
    if (immediate) {
      state.microQueued = false;
      renderFlightStageNow(0);
      if (state.modalFlightIdx !== null) renderFullscreenModal();
      return;
    }
    if (state.microQueued) return;
    state.microQueued = true;
    Promise.resolve().then(() => {
      state.microQueued = false;
      renderFlightStageNow(0);
      if (state.modalFlightIdx !== null) renderFullscreenModal();
    });
  }
    // 監聽主程式相關響應式狀態，使用 flush:'post' 在瀏覽器繪製前同步完成替換（零閃爍）
    if (typeof vm.$watch === 'function') {
      vm.$watch(() => vm.appState, () => scheduleRender(true), { flush: 'post' });
      vm.$watch(() => vm.currentView, (view) => {
        if (view !== '航班') closeFullscreenModal();
        scheduleRender(true);
      }, { flush: 'post' });
      vm.$watch(() => vm.isEditor, (editing) => {
        if (!editing) {
          state.proMode = true;
          state.settingsOpen = false;
        }
        scheduleRender(true);
      }, { flush: 'post' });
      vm.$watch(() => vm.isOwner, () => scheduleRender(true), { flush: 'post' });
      vm.$watch(() => vm.tripData?.flights, () => scheduleRender(false), { deep: true, flush: 'post' });
      vm.$watch(() => vm.tripData?.startDate, () => scheduleRender(false), { flush: 'post' });
    } else {
      setInterval(() => {
        if (vm.appState === 'TRIP' && vm.currentView === '航班') {
          renderFlightStageNow();
        }
      }, 600);
    }

    scheduleRender(true);
  }

  function bootstrap() {
    let attempts = 0;
    const timer = setInterval(() => {
      attempts += 1;
      const proxy = findVueProxy();
      if (proxy) {
        clearInterval(timer);
        attachToVue(proxy);
      } else if (attempts > 400) {
        clearInterval(timer);
      }
    }, 30);
  }

  // ==========================================================================
  // 9. 全螢幕大字體登機證檢視 Modal
  // ==========================================================================
  function openFullscreenModal(idx) {
    const flights = state.vm?.tripData?.flights || [];
    if (idx < 0 || idx >= flights.length) return;
    lockScroll();
    state.modalFlightIdx = idx;
    renderFullscreenModal();
  }

  function closeFullscreenModal() {
    if (state.modalFlightIdx === null) return;
    state.modalFlightIdx = null;
    if (modalHostEl) modalHostEl.innerHTML = '';
    unlockScroll();
  }

  function renderFullscreenModal() {
    if (!modalHostEl || state.modalFlightIdx === null) return;
    const flights = state.vm?.tripData?.flights || [];
    const idx = state.modalFlightIdx;
    if (!flights[idx]) {
      closeFullscreenModal();
      return;
    }

    const total = flights.length;
    modalHostEl.innerHTML = `
      <div class="sfp-backdrop" data-act="close-backdrop">
        <div class="sfp-modal-shell">
          <div class="sfp-modal-top">
            <span class="sfp-modal-tag">🎫 電子登機證模式 · ${esc(flights[idx].bound || '航班')}</span>
            <button type="button" class="sfp-modal-close" data-act="close-modal">✕</button>
          </div>
          <div class="sfp-modal-scroll">
            ${renderBoardingPassCard(flights[idx], idx, true)}
          </div>
          ${total > 1 ? `
            <div class="sfp-modal-nav">
              <button type="button" class="sfp-nav-btn" data-act="modal-prev" ${idx <= 0 ? 'disabled' : ''}>◀ 上一段</button>
              <span class="sfp-nav-counter">第 ${idx + 1} / ${total} 航段</span>
              <button type="button" class="sfp-nav-btn" data-act="modal-next" ${idx >= total - 1 ? 'disabled' : ''}>下一段 ▶</button>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // 10. 統一事件委派處理器
  // ==========================================================================
  function handleStageOrModalClick(e) {
    const vm = state.vm;
    if (!vm) return;

    // 點擊背景關閉全螢幕登機證
    if (e.target && e.target.getAttribute && e.target.getAttribute('data-act') === 'close-backdrop') {
      closeFullscreenModal();
      return;
    }

    const el = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!el) return;
    const act = el.getAttribute('data-act');
    if (act === 'close-backdrop') return;

    const flights = vm.tripData?.flights || [];
    const idx = Number(el.getAttribute('data-idx'));

    if (act === 'mode-pro') {
      state.proMode = true;
      state.settingsOpen = false;
      renderFlightStageNow();
    } else if (act === 'mode-raw') {
      if (vm.isEditor) {
        state.proMode = false;
        state.settingsOpen = false;
        renderFlightStageNow();
      }
    } else if (act === 'toggle-settings') {
      state.settingsOpen = !state.settingsOpen;
      renderFlightStageNow();
    } else if (act === 'toggle-overview') {
      state.showOverview = !state.showOverview;
      savePrefs();
      renderFlightStageNow();
    } else if (act === 'toggle-vault-show') {
      e.stopPropagation();
      state.showOrderVault = !state.showOrderVault;
      savePrefs();
      renderFlightStageNow();
    } else if (act === 'toggle-mask') {
      e.stopPropagation();
      state.maskOrderNo = !state.maskOrderNo;
      savePrefs();
      renderFlightStageNow();
    } else if (act === 'add-flight') {
      if (vm.isEditor && typeof vm.addFlight === 'function') {
        vm.addFlight();
        scheduleRender();
      }
    } else if (act === 'edit-flight') {
      if (vm.isEditor && flights[idx]) {
        flights[idx].isLocked = false;
        scheduleRender();
      }
    } else if (act === 'lock-all') {
      if (vm.isEditor) {
        flights.forEach(f => { f.isLocked = true; });
        state.proMode = true;
        scheduleRender();
      }
    } else if (act === 'move-up') {
      if (vm.isEditor && typeof vm.moveFlightUp === 'function') {
        vm.moveFlightUp(idx);
        scheduleRender();
      }
    } else if (act === 'move-down') {
      if (vm.isEditor && typeof vm.moveFlightDown === 'function') {
        vm.moveFlightDown(idx);
        scheduleRender();
      }
    } else if (act === 'delete-flight') {
      if (vm.isEditor && typeof vm.removeFlight === 'function') {
        const label = `${flights[idx]?.bound || '此'}航班 (${flights[idx]?.depCode || '---'} ➔ ${flights[idx]?.arrCode || '---'})`;
        if (typeof vm.customConfirm === 'function') {
          vm.customConfirm(`確定要刪除「${label}」嗎？`, () => {
            vm.removeFlight(idx);
            scheduleRender();
          });
        } else {
          vm.removeFlight(idx);
          scheduleRender();
        }
      }
    } else if (act === 'toggle-pax') {
      if (flights[idx]) {
        flights[idx].showPax = flights[idx].showPax === false ? true : false;
        renderFlightStageNow();
      }
    } else if (act === 'copy') {
      e.stopPropagation();
      const text = el.getAttribute('data-text') || '';
      const label = el.getAttribute('data-label') || '文字';
      copyText(text).then(ok => {
        if (ok) showToast(`✅ 已複製 ${label}`);
      });
    } else if (act === 'open-modal') {
      openFullscreenModal(idx);
    } else if (act === 'close-modal') {
      closeFullscreenModal();
    } else if (act === 'modal-prev') {
      if (state.modalFlightIdx > 0) openFullscreenModal(state.modalFlightIdx - 1);
    } else if (act === 'modal-next') {
      if (state.modalFlightIdx < flights.length - 1) openFullscreenModal(state.modalFlightIdx + 1);
    } else if (act === 'open-img') {
      const imgIdx = Number(el.getAttribute('data-img-idx')) || 0;
      const imgs = flights[idx]?.images;
      if (Array.isArray(imgs) && imgs.length > 0) {
        vm.activeImage = { list: imgs, index: imgIdx };
      }
    }
  }

  // ==========================================================================
  // 11. 安全啟動器：等待主程式 Vue 3 實例掛載後自動接上監聽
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
    ensureOverlayDom();

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.modalFlightIdx !== null) {
        closeFullscreenModal();
      }
    });

    // 監聽主程式相關響應式狀態，即時同步精美登機證
    if (typeof vm.$watch === 'function') {
      vm.$watch(() => vm.appState, () => scheduleRender());
      vm.$watch(() => vm.currentView, (view) => {
        if (view !== '航班') closeFullscreenModal();
        scheduleRender();
      });
      vm.$watch(() => vm.isEditor, (editing) => {
        if (!editing) {
          state.proMode = true;
          state.settingsOpen = false;
        }
        scheduleRender();
      });
      vm.$watch(() => vm.isOwner, () => scheduleRender());
      vm.$watch(() => vm.tripData?.flights, () => scheduleRender(), { deep: true });
      vm.$watch(() => vm.tripData?.startDate, () => scheduleRender());
    } else {
      setInterval(() => {
        if (vm.appState === 'TRIP' && vm.currentView === '航班') {
          renderFlightStageNow();
        }
      }, 600);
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
