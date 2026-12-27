/**
 * ============================================================================
 * 智慧旅遊計畫 - 交通票券與租車專業美化獨立外掛 (transport-plugin.js)
 * 架構：IIFE + Vue 3 Instance Safe Hooking + Non-Invasive Isolated DOM
 * 特點：完全不修改 index.html / travel-plugin.js / flight-plugin.js / hotel-plugin.js
 * 內含 5 大專業旅遊 App 級功能與零閃爍體驗：
 *   1. 🎨 5 大交通類別專屬票券換膚（租車品牌自動配色 / 日系指定席車票 / 通票 / 渡輪 / 客運）
 *   2. 📱 手機寬度零亂跨行 ＋ 確認碼 / 訂單編號 / 座位 / 地址一鍵複製 ＋ 快捷 Google Maps 導航
 *   3. 🎫 全螢幕「櫃檯亮票模式」（大字體直式票卡、支援前後切換、點憑證圖呼叫原版雙指放大鏡）
 *   4. 🏷️ 多張票券自動顯示分類快篩膠囊（全部 / 租車 / 鐵道 / 票券 / 客運 / 渡輪）
 *   5. ⚡ Vue post-flush 零閃爍同步渲染 ＋ 預覽與分享連結徹底隱藏原始卡片
 * ============================================================================
 */
(() => {
  'use strict';

  // 防止重複載入
  if (window.__SMART_TRANSPORT_PLUGIN_LOADED__) return;
  window.__SMART_TRANSPORT_PLUGIN_LOADED__ = true;

  // ==========================================================================
  // 1. 外掛獨立狀態管理
  // ==========================================================================
  const state = {
    vm: null,
    proMode: true,          // 編輯模式下的暫時檢視開關（預覽與分享一律強制為 true）
    settingsOpen: false,    // 編輯模式右上角「⚙️」展開狀態
    activeFilter: 'ALL',    // 類別篩選狀態
    modalTransIdx: null,    // 全螢幕亮票索引 (null 表示關閉)
    scrollLocked: false,
    savedScrollY: 0,
    microQueued: false,
    lastStageHtml: '',
    lastModalBodyHtml: '',
    toastTimer: null,
    bodyPrevOverflow: '',
    htmlPrevOverflow: '',
    nativeViewEl: null
  };

  let overlayRootEl = null;
  let toastEl = null;
  let modalHostEl = null;

  // ==========================================================================
  // 2. 品牌與交通類別配色字典
  // ==========================================================================
  const RENTAL_BRAND_THEMES = [
    {
      match: ['ORIX', '歐力士'],
      brand: 'ORIX RENT-A-CAR',
      grad: 'linear-gradient(135deg, #0c4a6e 0%, #0369a1 58%, #0284c7 100%)',
      accent: '#0369a1',
      soft: '#f0f9ff',
      border: '#bae6fd'
    },
    {
      match: ['TOYOTA', '豐田'],
      brand: 'TOYOTA RENT A CAR',
      grad: 'linear-gradient(135deg, #991b1b 0%, #dc2626 58%, #ef4444 100%)',
      accent: '#dc2626',
      soft: '#fef2f2',
      border: '#fecaca'
    },
    {
      match: ['TIMES', '時代'],
      brand: 'TIMES CAR RENTAL',
      grad: 'linear-gradient(135deg, #18181b 0%, #3f3f46 52%, #ca8a04 100%)',
      accent: '#b45309',
      soft: '#fefce8',
      border: '#fde047'
    },
    {
      match: ['NISSAN', '日產'],
      brand: 'NISSAN RENT A CAR',
      grad: 'linear-gradient(135deg, #1f2937 0%, #4b5563 52%, #be123c 100%)',
      accent: '#be123c',
      soft: '#fff1f2',
      border: '#fecdd3'
    },
    {
      match: ['NIPPON', '日本租車'],
      brand: 'NIPPON RENT-A-CAR',
      grad: 'linear-gradient(135deg, #7c2d12 0%, #c2410c 58%, #ea580c 100%)',
      accent: '#c2410c',
      soft: '#fff7ed',
      border: '#fed7aa'
    },
    {
      match: ['BUDGET', 'SIXT', '巴吉'],
      brand: 'BUDGET RENT A CAR',
      grad: 'linear-gradient(135deg, #9a3412 0%, #ea580c 58%, #f97316 100%)',
      accent: '#ea580c',
      soft: '#fff7ed',
      border: '#fed7aa'
    },
    {
      match: ['HERTZ', '赫茲'],
      brand: 'HERTZ',
      grad: 'linear-gradient(135deg, #111827 0%, #374151 55%, #d97706 100%)',
      accent: '#b45309',
      soft: '#fffbeb',
      border: '#fde68a'
    },
    {
      match: ['OTS', 'SKY', 'AVIS'],
      brand: 'RENT-A-CAR',
      grad: 'linear-gradient(135deg, #1e3a8a 0%, #1d4ed8 58%, #0ea5e9 100%)',
      accent: '#1d4ed8',
      soft: '#eff6ff',
      border: '#bfdbfe'
    }
  ];

  function getTransportTheme(trans) {
    const type = trans?.type || '🚅 高鐵/火車';

    if (type === '🚗 租車') {
      const hay = `${trans?.rentalCompany || ''} ${trans?.name || ''}`.toUpperCase();
      for (const b of RENTAL_BRAND_THEMES) {
        if (b.match.some(kw => hay.includes(kw))) {
          return {
            icon: '🚗',
            badgeText: '自駕租車',
            code: b.brand,
            grad: b.grad,
            accent: b.accent,
            soft: b.soft,
            border: b.border
          };
        }
      }
      return {
        icon: '🚗',
        badgeText: '自駕租車',
        code: (trans?.rentalCompany || 'CAR RENTAL').toUpperCase(),
        grad: 'linear-gradient(135deg, #065f46 0%, #059669 58%, #10b981 100%)',
        accent: '#059669',
        soft: '#ecfdf5',
        border: '#a7f3d0'
      };
    }

    if (type === '🚅 高鐵/火車') {
      return {
        icon: '🚅',
        badgeText: '鐵道乘車券',
        code: 'RAIL TICKET',
        grad: 'linear-gradient(135deg, #1e3a8a 0%, #1d4ed8 58%, #3b82f6 100%)',
        accent: '#1d4ed8',
        soft: '#eff6ff',
        border: '#bfdbfe'
      };
    }

    if (type === '🚢 渡輪') {
      return {
        icon: '🚢',
        badgeText: '船票憑證',
        code: 'FERRY PASS',
        grad: 'linear-gradient(135deg, #0c4a6e 0%, #0284c7 58%, #38bdf8 100%)',
        accent: '#0284c7',
        soft: '#f0f9ff',
        border: '#bae6fd'
      };
    }

    if (type === '🚌 客運') {
      return {
        icon: '🚌',
        badgeText: '客運乘車券',
        code: 'EXPRESS BUS',
        grad: 'linear-gradient(135deg, #92400e 0%, #d97706 58%, #f59e0b 100%)',
        accent: '#d97706',
        soft: '#fffbeb',
        border: '#fde68a'
      };
    }

    // 🎫 交通票券 (JR Pass / 周遊券 / 地鐵券 / IC 卡)
    return {
      icon: '🎫',
      badgeText: '交通通票',
      code: 'TRAVEL PASS',
      grad: 'linear-gradient(135deg, #115e59 0%, #0d9488 58%, #14b8a6 100%)',
      accent: '#0f766e',
      soft: '#f0fdfa',
      border: '#99f6e4'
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

  function nl2br(str) {
    return esc(str).replace(/\n/g, '<br>');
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

  function buildMapsUrl(explicitLink, fallbackQuery, destination) {
    const link = String(explicitLink || '').trim();
    if (link) return link;
    const q = String(fallbackQuery || '').trim();
    if (!q) return '';
    const dest = String(destination || '').trim();
    const full = dest && !q.includes(dest) ? `${dest} ${q}` : q;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(full)}`;
  }

  function computeRentalDaysLabel(depDate, arrDate) {
    const parse = (s) => {
      if (!s) return null;
      const m = String(s).trim().match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
      if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
      const m2 = String(s).trim().match(/^(\d{1,2})[\/\-](\d{1,2})$/);
      if (m2) return new Date(new Date().getFullYear(), Number(m2[1]) - 1, Number(m2[2]));
      return null;
    };
    const d1 = parse(depDate);
    const d2 = parse(arrDate);
    if (!d1 || !d2 || isNaN(d1.getTime()) || isNaN(d2.getTime())) return '';
    const diff = Math.round((d2.getTime() - d1.getTime()) / 86400000);
    if (diff < 0) return '';
    if (diff === 0) return '當日來回';
    return `共租 ${diff} 天`;
  }

  function renderBarcodeSvg(seedStr) {
    const str = String(seedStr || 'TRANSPORT2026');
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
    return `<svg viewBox="0 0 ${Math.max(90, x)} 24" preserveAspectRatio="none" class="strp-barcode-svg" aria-hidden="true">${rects.join('')}</svg>`;
  }

  // ==========================================================================
  // 4. 獨立樣式注入（#strp-inline-stage 與 #strp-overlay-root 專屬命名空間）
  // ==========================================================================
  function injectStyles() {
    if (document.getElementById('strp-plugin-styles')) return;
    const style = document.createElement('style');
    style.id = 'strp-plugin-styles';
    style.textContent = `
      /* 隱藏原生交通卡片（保留 Vue DOM 供編輯模式隨時無縫切換） */
      [data-strp-hidden="1"] {
        display: none !important;
      }

      /* 開啟亮票模式時暫停底層跑馬燈動畫，徹底消除 GPU 合成閃爍 */
      body.strp-modal-open .smp-track,
      body.strp-modal-open .marquee-track {
        animation-play-state: paused !important;
      }

      #strp-inline-stage, #strp-inline-stage *,
      #strp-overlay-root, #strp-overlay-root * {
        box-sizing: border-box;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang TC", "Microsoft JhengHei", sans-serif;
      }

      #strp-inline-stage {
        width: 100%;
        padding: 0 4px 14px;
      }
      @media (min-width: 768px) {
        #strp-inline-stage { padding: 0 0 18px; }
      }

      /* 頂部標題與控制列 */
      .strp-topbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 12px;
        padding: 0 2px;
      }
      .strp-title {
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
        .strp-title { font-size: 21px; }
      }
      .strp-top-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }
      .strp-desktop-only { display: none; }
      .strp-mobile-only { display: inline; }
      @media (min-width: 520px) {
        .strp-desktop-only { display: inline; }
        .strp-mobile-only { display: none; }
      }

      .strp-opt-btn {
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
      .strp-opt-btn:hover { background: #f1f5f9; }
      .strp-opt-btn.strp-opt-on {
        background: #0f172a;
        border-color: #0f172a;
        color: #ffffff;
      }

      .strp-add-btn {
        height: 33px;
        border: none;
        background: linear-gradient(135deg, #0d9488, #0f766e);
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
        box-shadow: 0 4px 12px rgba(13, 148, 136, 0.25);
        transition: transform 0.14s ease, filter 0.14s ease;
      }
      .strp-add-btn:hover { filter: brightness(1.06); transform: translateY(-1px); }

      /* 編輯者設定面板與模式切換橫幅 */
      .strp-mode-banner {
        background: linear-gradient(135deg, #f0fdfa, #ccfbf1);
        border: 1.5px solid #5eead4;
        border-radius: 16px;
        padding: 10px 14px;
        margin-bottom: 14px;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .strp-mode-banner-text {
        font-size: 12.5px;
        font-weight: 800;
        color: #115e59;
        line-height: 1.45;
      }
      .strp-mode-banner-btn {
        border: none;
        background: #0d9488;
        color: #ffffff;
        border-radius: 10px;
        padding: 7px 12px;
        font-size: 12px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
        box-shadow: 0 3px 10px rgba(13, 148, 136, 0.24);
      }
      .strp-mode-banner-btn:hover { background: #0f766e; }

      .strp-settings-panel {
        background: #ffffff;
        border: 1.5px solid #e2e8f0;
        border-radius: 16px;
        padding: 12px 14px;
        margin-bottom: 12px;
        box-shadow: 0 8px 22px rgba(15, 23, 42, 0.06);
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        animation: strpPop 0.16s ease-out;
      }
      .strp-settings-note {
        font-size: 11.5px;
        font-weight: 700;
        color: #64748b;
      }
      .strp-raw-link {
        border: 1px solid #cbd5e1;
        background: #f8fafc;
        color: #334155;
        font-size: 11.5px;
        font-weight: 800;
        cursor: pointer;
        padding: 5px 10px;
        border-radius: 9px;
        white-space: nowrap;
      }
      .strp-raw-link:hover { background: #e2e8f0; }

      /* 分類篩選膠囊列 */
      .strp-filter-bar {
        display: flex;
        gap: 6px;
        overflow-x: auto;
        padding: 2px 2px 12px;
        scrollbar-width: none;
      }
      .strp-filter-bar::-webkit-scrollbar { display: none; }
      .strp-filter-pill {
        border: 1.5px solid #e2e8f0;
        background: #ffffff;
        color: #475569;
        border-radius: 999px;
        padding: 5px 12px;
        font-size: 12px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
        box-shadow: 0 2px 6px rgba(15, 23, 42, 0.04);
        transition: all 0.15s ease;
      }
      .strp-filter-pill.strp-active {
        background: #0f172a;
        border-color: #0f172a;
        color: #ffffff;
      }

      /* 票卡清單容器 */
      .strp-card-list {
        display: flex;
        flex-direction: column;
        gap: 18px;
      }

      /* 單張電子票券主體 */
      .strp-ticket {
        background: #ffffff;
        border-radius: 26px;
        overflow: hidden;
        box-shadow: 0 10px 28px rgba(15, 23, 42, 0.09);
        border: 1px solid rgba(15, 23, 42, 0.08);
        position: relative;
        backface-visibility: hidden;
        -webkit-backface-visibility: hidden;
      }
      @media (hover: hover) {
        .strp-ticket {
          transition: transform 0.2s ease, box-shadow 0.2s ease;
        }
        .strp-ticket:hover {
          transform: translateY(-2px);
          box-shadow: 0 16px 38px rgba(15, 23, 42, 0.13);
        }
      }

      /* 票頭區 */
      .strp-head {
        color: #ffffff;
        padding: 15px 16px 15px;
        position: relative;
      }
      .strp-head-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 9px;
      }
      .strp-head-badges {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
        min-width: 0;
      }
      .strp-type-pill {
        background: rgba(255, 255, 255, 0.22);
        border: 1px solid rgba(255, 255, 255, 0.26);
        color: #ffffff;
        border-radius: 999px;
        padding: 3px 10px;
        font-size: 11.5px;
        font-weight: 900;
        white-space: nowrap;
      }
      .strp-sub-pill {
        background: rgba(0, 0, 0, 0.2);
        color: rgba(255, 255, 255, 0.96);
        border-radius: 999px;
        padding: 3px 9px;
        font-size: 11px;
        font-weight: 800;
        white-space: nowrap;
      }
      .strp-edit-tools {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
      }
      .strp-icon-btn {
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
      .strp-icon-btn:hover { background: rgba(0, 0, 0, 0.42); }
      .strp-icon-btn.strp-del:hover { background: #ef4444; }
      .strp-icon-btn:disabled { opacity: 0.35; cursor: not-allowed; }

      .strp-head-main {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .strp-ticket-name {
        font-size: 17px;
        font-weight: 900;
        color: #ffffff;
        line-height: 1.3;
        word-break: break-word;
        min-width: 0;
      }
      @media (min-width: 520px) {
        .strp-ticket-name { font-size: 19px; }
      }
      .strp-ref-badge {
        border: 1px solid rgba(255, 255, 255, 0.34);
        background: rgba(255, 255, 255, 0.18);
        color: #ffffff;
        border-radius: 10px;
        padding: 4px 9px;
        font-size: 12px;
        font-weight: 900;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        letter-spacing: 0.4px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        white-space: nowrap;
        flex-shrink: 0;
        transition: background 0.15s ease, transform 0.12s ease;
      }
      .strp-ref-badge:hover {
        background: rgba(255, 255, 255, 0.3);
        transform: scale(1.03);
      }

      /* 票身通用區 */
      .strp-body {
        padding: 16px;
        background: #ffffff;
        display: flex;
        flex-direction: column;
        gap: 14px;
      }

      /* 租車：取還車雙軌看板（手機寬度零亂跨行） */
      .strp-rental-grid {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 26px minmax(0, 1fr);
        align-items: stretch;
        gap: 6px;
      }
      .strp-rental-box {
        background: #f8fafc;
        border: 1.5px solid #e2e8f0;
        border-radius: 16px;
        padding: 11px 10px;
        display: flex;
        flex-direction: column;
        min-width: 0;
      }
      .strp-rental-box.strp-right {
        align-items: flex-end;
        text-align: right;
      }
      .strp-micro-lbl {
        font-size: 10px;
        font-weight: 900;
        color: #64748b;
        letter-spacing: 0.4px;
        white-space: nowrap;
      }
      .strp-rental-date {
        font-size: 12px;
        font-weight: 800;
        color: #334155;
        margin-top: 4px;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }
      .strp-rental-time {
        font-size: 22px;
        font-weight: 900;
        line-height: 1.1;
        margin-top: 2px;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }
      @media (min-width: 520px) {
        .strp-rental-time { font-size: 25px; }
      }
      .strp-rental-loc {
        font-size: 12px;
        font-weight: 800;
        color: #0f172a;
        margin-top: 6px;
        line-height: 1.35;
        word-break: break-word;
      }
      .strp-rental-arrow {
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 15px;
        font-weight: 900;
        color: #94a3b8;
      }

      /* 租車：訂單 / 確認編號 / 駕駛 / SIPP 互動格（全員可見、點擊即複製） */
      .strp-code-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
      .strp-code-cell {
        background: #f8fafc;
        border: 1.5px solid #e2e8f0;
        border-radius: 13px;
        padding: 9px 11px;
        text-align: left;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        gap: 3px;
        min-width: 0;
        transition: border-color 0.15s ease, background 0.15s ease;
      }
      .strp-code-cell:hover {
        border-color: #93c5fd;
        background: #eff6ff;
      }
      .strp-code-cell-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 4px;
        font-size: 10.5px;
        font-weight: 800;
        color: #64748b;
        white-space: nowrap;
      }
      .strp-code-cell-val {
        font-size: 13.5px;
        font-weight: 900;
        color: #0f172a;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        word-break: break-all;
        line-height: 1.3;
      }

      /* 租車：車型與規格膠囊 */
      .strp-car-box {
        border: 1.5px solid;
        border-radius: 16px;
        padding: 12px 13px;
      }
      .strp-car-title-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 8px;
      }
      .strp-car-model {
        font-size: 15.5px;
        font-weight: 900;
        color: #0f172a;
        line-height: 1.3;
        word-break: break-word;
      }
      .strp-spec-row {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .strp-spec-pill {
        background: #ffffff;
        border: 1px solid #cbd5e1;
        color: #334155;
        border-radius: 999px;
        padding: 3px 9px;
        font-size: 11.5px;
        font-weight: 800;
        white-space: nowrap;
      }

      /* 租車：營業所實戰行動卡 */
      .strp-branch-box {
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 16px;
        padding: 12px 13px;
        display: flex;
        flex-direction: column;
        gap: 9px;
      }
      .strp-branch-name {
        font-size: 14px;
        font-weight: 900;
        color: #0f172a;
        display: flex;
        align-items: center;
        gap: 5px;
        line-height: 1.35;
      }
      .strp-info-row {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 8px;
        font-size: 12.5px;
        line-height: 1.45;
      }
      .strp-info-main {
        flex: 1;
        min-width: 0;
        color: #334155;
        font-weight: 700;
        word-break: break-word;
      }
      .strp-mini-act {
        border: 1px solid #cbd5e1;
        background: #ffffff;
        color: #1d4ed8;
        border-radius: 8px;
        padding: 3px 8px;
        font-size: 11px;
        font-weight: 800;
        cursor: pointer;
        text-decoration: none;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .strp-mini-act:hover { background: #eff6ff; border-color: #93c5fd; }

      /* 鐵道 / 渡輪 / 客運：起訖點軌跡 */
      .strp-date-banner {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        border: 1.5px solid;
        border-radius: 14px;
        padding: 9px 12px;
      }
      .strp-date-val {
        font-size: 13px;
        font-weight: 900;
        font-variant-numeric: tabular-nums;
      }
      .strp-day-chip {
        color: #ffffff;
        border-radius: 999px;
        padding: 2px 9px;
        font-size: 11px;
        font-weight: 900;
        white-space: nowrap;
      }

      .strp-route-grid {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 74px minmax(0, 1fr);
        align-items: center;
        gap: 6px;
        padding: 4px 0;
      }
      @media (min-width: 520px) {
        .strp-route-grid {
          grid-template-columns: minmax(0, 1fr) 116px minmax(0, 1fr);
          gap: 10px;
        }
      }
      .strp-station-col {
        display: flex;
        flex-direction: column;
        min-width: 0;
      }
      .strp-station-col.strp-left { align-items: flex-start; text-align: left; }
      .strp-station-col.strp-right { align-items: flex-end; text-align: right; }
      .strp-big-time {
        font-size: 24px;
        font-weight: 900;
        line-height: 1.05;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }
      @media (min-width: 520px) {
        .strp-big-time { font-size: 28px; }
      }
      .strp-station-name {
        font-size: 14px;
        font-weight: 900;
        color: #0f172a;
        margin-top: 5px;
        line-height: 1.3;
        word-break: break-word;
      }
      .strp-track-col {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 3px;
      }
      .strp-track-svg {
        width: 100%;
        height: 26px;
        display: block;
      }

      /* 座位 / 車廂醒目徽章列 */
      .strp-seat-strip {
        background: #f8fafc;
        border: 1.5px solid #e2e8f0;
        border-radius: 13px;
        padding: 9px 12px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .strp-seat-text {
        font-size: 13px;
        font-weight: 900;
        color: #0f172a;
        word-break: break-word;
      }

      /* 備註區塊 */
      .strp-memo-box {
        background: #f8fafc;
        border-left: 3.5px solid #94a3b8;
        border-radius: 0 12px 12px 0;
        padding: 9px 12px;
        font-size: 12.5px;
        font-weight: 700;
        color: #334155;
        line-height: 1.5;
        word-break: break-word;
      }

      /* 底部快捷行動按鈕列（不折字、等寬平衡） */
      .strp-actions {
        display: grid;
        gap: 8px;
      }
      .strp-actions.strp-cols-1 { grid-template-columns: 1fr; }
      .strp-actions.strp-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .strp-actions.strp-cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }

      .strp-act-btn {
        text-decoration: none;
        border: 1.5px solid #e2e8f0;
        background: #f8fafc;
        color: #1e293b;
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
        transition: all 0.14s ease;
      }
      .strp-act-btn:hover { background: #f1f5f9; border-color: #cbd5e1; }
      .strp-act-btn.strp-primary {
        color: #ffffff;
        border-color: transparent;
        box-shadow: 0 4px 12px rgba(15, 23, 42, 0.16);
      }
      .strp-act-btn.strp-primary:hover { filter: brightness(1.07); }

      /* 左右半圓打孔撕票線 */
      .strp-perf-divider {
        position: relative;
        height: 22px;
        background: #ffffff;
        display: flex;
        align-items: center;
        padding: 0 18px;
      }
      .strp-perf-line {
        width: 100%;
        border-top: 2px dashed #cbd5e1;
      }
      .strp-perf-divider::before,
      .strp-perf-divider::after {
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
      .strp-perf-divider::before { left: -12px; }
      .strp-perf-divider::after { right: -12px; }

      /* 憑證相簿橫列 */
      .strp-voucher-strip {
        padding: 2px 16px 13px;
        background: #ffffff;
      }
      .strp-voucher-head {
        font-size: 11px;
        font-weight: 800;
        color: #64748b;
        margin-bottom: 7px;
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .strp-thumb-row {
        display: flex;
        gap: 8px;
        overflow-x: auto;
        padding-bottom: 2px;
        scrollbar-width: none;
      }
      .strp-thumb-row::-webkit-scrollbar { display: none; }
      .strp-thumb-img {
        height: 70px;
        width: auto;
        border-radius: 11px;
        border: 1.5px solid #e2e8f0;
        object-fit: cover;
        cursor: pointer;
        flex-shrink: 0;
      }
      @media (hover: hover) {
        .strp-thumb-img { transition: transform 0.16s ease; }
        .strp-thumb-img:hover { transform: scale(1.04); }
      }

      /* 底部條碼頁尾 */
      .strp-foot {
        padding: 10px 16px 13px;
        background: #ffffff;
        border-top: 1px solid #f1f5f9;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .strp-barcode-wrap {
        flex: 1;
        max-width: 175px;
        color: #334155;
        opacity: 0.72;
      }
      .strp-barcode-svg {
        width: 100%;
        height: 22px;
        display: block;
      }
      .strp-foot-meta {
        font-size: 10.5px;
        font-weight: 800;
        color: #94a3b8;
        text-align: right;
        white-space: nowrap;
      }

      /* 空狀態 */
      .strp-empty {
        background: #ffffff;
        border: 2px dashed #cbd5e1;
        border-radius: 22px;
        padding: 36px 20px;
        text-align: center;
      }

      /* ====================================================================
       * 全螢幕「櫃檯亮票模式」Modal（z-index: 720，低於主程式大圖 z-[800]）
       * 移除毛玻璃濾鏡與殘留 transform，啟用獨立 GPU 捲動層防滑動閃爍
       * ==================================================================== */
      .strp-backdrop {
        position: fixed;
        inset: 0;
        z-index: 720;
        background: rgba(15, 23, 42, 0.88);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 12px;
        overscroll-behavior: contain;
        touch-action: none;
      }
      .strp-modal-shell {
        width: 100%;
        max-width: 450px;
        max-height: 90vh;
        display: flex;
        flex-direction: column;
        gap: 10px;
        animation: strpPop 0.16s ease-out;
        isolation: isolate;
      }
      @keyframes strpPop {
        from { opacity: 0; }
        to { opacity: 1; }
      }
      .strp-modal-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        color: #ffffff;
        padding: 0 4px;
        flex-shrink: 0;
      }
      .strp-modal-tag {
        font-size: 12.5px;
        font-weight: 900;
        background: rgba(255, 255, 255, 0.16);
        border: 1px solid rgba(255, 255, 255, 0.22);
        padding: 5px 12px;
        border-radius: 999px;
        white-space: nowrap;
      }
      .strp-modal-close {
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
      .strp-modal-close:hover { background: rgba(255, 255, 255, 0.3); }
      .strp-modal-scroll {
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
        overscroll-behavior: contain;
        touch-action: pan-y;
        border-radius: 26px;
        transform: translateZ(0);
        -webkit-transform: translateZ(0);
        backface-visibility: hidden;
        -webkit-backface-visibility: hidden;
        isolation: isolate;
      }
      .strp-modal-scroll .strp-ticket {
        transition: none;
      }
      .strp-modal-scroll .strp-ticket:hover {
        transform: none;
        box-shadow: 0 10px 28px rgba(15, 23, 42, 0.09);
      }
      .strp-modal-scroll .strp-perf-divider::before,
      .strp-modal-scroll .strp-perf-divider::after {
        background: #0f172a;
        border-color: transparent;
      }
      .strp-modal-nav {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 0 4px;
      }
      .strp-nav-btn {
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
      .strp-nav-btn:hover:not(:disabled) { background: rgba(255, 255, 255, 0.26); }
      .strp-nav-btn:disabled { opacity: 0.32; cursor: not-allowed; }
      .strp-nav-counter {
        font-size: 12px;
        font-weight: 800;
        color: #e2e8f0;
        white-space: nowrap;
      }

      /* 底部複製提示條 */
      .strp-toast {
        position: fixed;
        left: 50%;
        bottom: 72px;
        transform: translateX(-50%) translateY(16px);
        z-index: 925;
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
      .strp-toast.strp-show {
        opacity: 1;
        transform: translateX(-50%) translateY(0);
      }

      @media print {
        #strp-inline-stage, #strp-overlay-root { display: none !important; }
      }
    `;
    document.head.appendChild(style);
  }

  // ==========================================================================
  // 5. 建立獨立浮層容器（Toast ＋ 全螢幕亮票視窗，位於 #app 外部）
  // ==========================================================================
  function ensureOverlayDom() {
    if (document.getElementById('strp-overlay-root')) return;
    overlayRootEl = document.createElement('div');
    overlayRootEl.id = 'strp-overlay-root';

    toastEl = document.createElement('div');
    toastEl.className = 'strp-toast';

    modalHostEl = document.createElement('div');
    modalHostEl.id = 'strp-modal-host';

    overlayRootEl.appendChild(toastEl);
    overlayRootEl.appendChild(modalHostEl);
    document.body.appendChild(overlayRootEl);

    modalHostEl.addEventListener('click', handleStageOrModalClick);
  }

  function showToast(msg) {
    if (!toastEl) return;
    if (state.toastTimer) clearTimeout(state.toastTimer);
    toastEl.textContent = msg;
    toastEl.classList.add('strp-show');
    state.toastTimer = setTimeout(() => {
      toastEl.classList.remove('strp-show');
    }, 2200);
  }

  function lockScroll() {
    if (state.scrollLocked) return;
    state.scrollLocked = true;
    state.savedScrollY = window.scrollY || window.pageYOffset || 0;
    state.bodyPrevOverflow = document.body.style.overflow;
    state.htmlPrevOverflow = document.documentElement.style.overflow;
    document.body.classList.add('strp-modal-open');
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    document.body.style.position = 'fixed';
    document.body.style.top = `-${state.savedScrollY}px`;
    document.body.style.left = '0';
    document.body.style.right = '0';
    document.body.style.width = '100%';
  }

  function unlockScroll() {
    if (!state.scrollLocked) return;
    if (state.modalTransIdx !== null) return;
    state.scrollLocked = false;
    document.body.classList.remove('strp-modal-open');
    document.body.style.overflow = state.bodyPrevOverflow || '';
    document.documentElement.style.overflow = state.htmlPrevOverflow || '';
    document.body.style.position = '';
    document.body.style.top = '';
    document.body.style.left = '';
    document.body.style.right = '';
    document.body.style.width = '';
    window.scrollTo(0, state.savedScrollY || 0);
  }

  // ==========================================================================
  // 6. 定位原生「交通」區塊並掛載獨立舞台 #strp-inline-stage
  // ==========================================================================
  function findNativeTransportView() {
    const appEl = document.getElementById('app');
    if (!appEl) return null;
    const h2List = appEl.querySelectorAll('h2');
    for (const h2 of h2List) {
      if (h2.closest('#strp-inline-stage')) continue;
      if ((h2.textContent || '').includes('交通票券與租車')) {
        let cur = h2.parentElement;
        while (cur && cur !== appEl) {
          if (cur.classList && cur.classList.contains('space-y-3')) {
            return cur;
          }
          cur = cur.parentElement;
        }
      }
    }
    return null;
  }

  function ensureInlineStage(nativeViewEl) {
    let stage = document.getElementById('strp-inline-stage');
    if (!stage) {
      stage = document.createElement('div');
      stage.id = 'strp-inline-stage';
      stage.addEventListener('click', handleStageOrModalClick);
      state.lastStageHtml = '';
    }
    if (nativeViewEl && nativeViewEl.parentElement && stage.nextSibling !== nativeViewEl) {
      nativeViewEl.parentElement.insertBefore(stage, nativeViewEl);
    }
    return stage;
  }

  function setStageHtml(stage, html) {
    if (!stage) return;
    if (state.lastStageHtml === html && stage.childElementCount > 0) return;
    const prevFilterLeft = stage.querySelector('.strp-filter-bar')?.scrollLeft || 0;
    state.lastStageHtml = html;
    stage.innerHTML = html;
    const newFilterBar = stage.querySelector('.strp-filter-bar');
    if (newFilterBar) newFilterBar.scrollLeft = prevFilterLeft;
  }

  function cleanupInlineStage() {
    if (state.nativeViewEl) {
      if (state.nativeViewEl.isConnected) {
        try { state.nativeViewEl.removeAttribute('data-strp-hidden'); } catch (e) {}
      }
      state.nativeViewEl = null;
    }
    const stage = document.getElementById('strp-inline-stage');
    if (stage) stage.remove();
    state.lastStageHtml = '';
  }

  // ==========================================================================
  // 7. 渲染「🚗 租車」專屬電子憑證票卡
  // ==========================================================================
  function renderRentalCard(trans, idx, totalCount, isModal) {
    const vm = state.vm;
    const theme = getTransportTheme(trans);
    const title = (trans.name || trans.rentalCompany || '自駕租車明細').trim();
    const daysLabel = computeRentalDaysLabel(trans.depDate, trans.arrDate);
    const refStr = String(trans.bookingRef || '').trim().toUpperCase();
    const orderStr = String(trans.orderNo || '').trim();
    const imgList = Array.isArray(trans.images) ? trans.images.filter(Boolean) : [];
    const dest = vm.tripData?.destination || '';

    const editToolsHtml = (!isModal && vm.isEditor)
      ? `
        <div class="strp-edit-tools">
          ${totalCount > 1 ? `
            <button type="button" class="strp-icon-btn" data-act="move-up" data-idx="${idx}" ${idx === 0 ? 'disabled' : ''} title="上移">⬆️</button>
            <button type="button" class="strp-icon-btn" data-act="move-down" data-idx="${idx}" ${idx === totalCount - 1 ? 'disabled' : ''} title="下移">⬇️</button>
          ` : ''}
          <button type="button" class="strp-icon-btn" data-act="edit-trans" data-idx="${idx}" title="編輯">✏️</button>
          <button type="button" class="strp-icon-btn strp-del" data-act="delete-trans" data-idx="${idx}" title="刪除">✕</button>
        </div>
      `
      : '';

    const refBadgeHtml = refStr
      ? `<button type="button" class="strp-ref-badge" data-act="copy" data-text="${esc(refStr)}" data-label="確認編號 ${esc(refStr)}" title="點擊複製確認編號">
          <span>${esc(refStr)}</span><span style="font-size:10px;">📋</span>
         </button>`
      : '';

    // 確認編號 / 訂單編號 / 駕駛姓名互動格
    const codeCells = [];
    if (refStr) {
      codeCells.push(`
        <button type="button" class="strp-code-cell" data-act="copy" data-text="${esc(refStr)}" data-label="確認編號 ${esc(refStr)}">
          <div class="strp-code-cell-head"><span>🔖 確認編號</span><span>📋</span></div>
          <div class="strp-code-cell-val">${esc(refStr)}</div>
        </button>
      `);
    }
    if (orderStr) {
      codeCells.push(`
        <button type="button" class="strp-code-cell" data-act="copy" data-text="${esc(orderStr)}" data-label="訂單編號 ${esc(orderStr)}">
          <div class="strp-code-cell-head"><span>🧾 訂單編號</span><span>📋</span></div>
          <div class="strp-code-cell-val">${esc(orderStr)}</div>
        </button>
      `);
    }
    if (trans.driverName) {
      codeCells.push(`
        <button type="button" class="strp-code-cell" data-act="copy" data-text="${esc(trans.driverName)}" data-label="駕駛姓名">
          <div class="strp-code-cell-head"><span>🪪 駕駛姓名</span><span>📋</span></div>
          <div class="strp-code-cell-val" style="font-family:inherit;">${esc(trans.driverName)}</div>
        </button>
      `);
    }
    if (trans.sippCode) {
      codeCells.push(`
        <button type="button" class="strp-code-cell" data-act="copy" data-text="${esc(trans.sippCode)}" data-label="車組代碼">
          <div class="strp-code-cell-head"><span>🏷️ 車組代碼</span><span>📋</span></div>
          <div class="strp-code-cell-val">${esc(trans.sippCode)}</div>
        </button>
      `);
    }
    const codeGridHtml = codeCells.length > 0
      ? `<div class="strp-code-grid">${codeCells.join('')}</div>`
      : '';

    // 車型與規格膠囊
    const specs = [];
    if (trans.seats) specs.push(`👥 ${trans.seats}人座`);
    if (trans.luggageCapacity) specs.push(`🧳 ${trans.luggageCapacity}件行李`);
    if (trans.transmission) specs.push(`⚙️ ${trans.transmission}`);
    if (trans.hasEtc) specs.push('🛣️ 附 ETC');
    if (trans.hasSnowTires) specs.push('❄️ 雪胎');
    const carBoxHtml = (trans.carModel || specs.length > 0)
      ? `
        <div class="strp-car-box" style="background:${theme.soft};border-color:${theme.border};">
          ${trans.carModel ? `
            <div class="strp-car-title-row">
              <div class="strp-car-model">🚘 ${esc(trans.carModel)}</div>
            </div>
          ` : ''}
          ${specs.length > 0 ? `<div class="strp-spec-row">${specs.map(s => `<span class="strp-spec-pill">${esc(s)}</span>`).join('')}</div>` : ''}
        </div>
      `
      : '';

    // 營業所實戰行動卡
    const hasBranch = Boolean(trans.branchName || trans.depAddress || trans.depPhone || trans.depHours);
    const branchHtml = hasBranch
      ? `
        <div class="strp-branch-box">
          ${trans.branchName ? `<div class="strp-branch-name"><span>🏢</span><span>${esc(trans.branchName)}</span></div>` : ''}
          ${trans.depAddress ? `
            <div class="strp-info-row">
              <div class="strp-info-main">📍 ${esc(trans.depAddress)}</div>
              <button type="button" class="strp-mini-act" data-act="copy" data-text="${esc(trans.depAddress)}" data-label="營業所地址">📋 複製</button>
            </div>
          ` : ''}
          ${trans.depPhone ? `
            <div class="strp-info-row">
              <div class="strp-info-main">📞 <a href="tel:${esc(trans.depPhone)}" style="color:#1d4ed8;text-decoration:none;font-weight:900;">${esc(trans.depPhone)}</a></div>
              <button type="button" class="strp-mini-act" data-act="copy" data-text="${esc(trans.depPhone)}" data-label="營業所電話">📋 複製</button>
            </div>
          ` : ''}
          ${trans.depHours ? `<div class="strp-info-row"><div class="strp-info-main">⏰ 營業時間：${esc(trans.depHours)}</div></div>` : ''}
        </div>
      `
      : '';

    const dirMemoHtml = trans.depDirections
      ? `<div class="strp-memo-box" style="border-left-color:${theme.accent};">🚶 取車指引：${nl2br(trans.depDirections)}</div>`
      : '';
    const memoHtml = trans.memo
      ? `<div class="strp-memo-box" style="border-left-color:${theme.accent};">📝 ${nl2br(trans.memo)}</div>`
      : '';

    // 底部快捷動作列（取車導航 / 還車導航 / 亮票模式）
    const pickMapUrl = buildMapsUrl(trans.depLink, trans.depAddress || trans.branchName || trans.depLoc, dest);
    const dropMapUrl = buildMapsUrl(trans.arrLink, trans.arrLoc, dest);
    const actBtns = [];
    if (pickMapUrl) {
      actBtns.push(`<a href="${esc(pickMapUrl)}" target="_blank" rel="noopener noreferrer" class="strp-act-btn"><span>🗺️</span><span>取車導航</span></a>`);
    }
    if (dropMapUrl && dropMapUrl !== pickMapUrl) {
      actBtns.push(`<a href="${esc(dropMapUrl)}" target="_blank" rel="noopener noreferrer" class="strp-act-btn"><span>🏁</span><span>還車點</span></a>`);
    }
    if (!isModal) {
      actBtns.push(`<button type="button" class="strp-act-btn strp-primary" style="background:${theme.grad};" data-act="open-modal" data-idx="${idx}"><span>🎫</span><span>亮票</span></button>`);
    }
    const actionsHtml = actBtns.length > 0
      ? `<div class="strp-actions strp-cols-${actBtns.length}">${actBtns.join('')}</div>`
      : '';

    const vouchersHtml = imgList.length > 0
      ? `
        <div class="strp-voucher-strip">
          <div class="strp-voucher-head">
            <span>🖼️ 租車憑證與截圖 (${imgList.length})</span>
            <span style="font-size:10px;color:#94a3b8;">點擊放大</span>
          </div>
          <div class="strp-thumb-row">
            ${imgList.map((src, imgIdx) => `
              <img src="${esc(src)}" class="strp-thumb-img" data-act="open-img" data-idx="${idx}" data-img-idx="${imgIdx}" alt="租車憑證" />
            `).join('')}
          </div>
        </div>
      `
      : '';

    return `
      <div class="strp-ticket">
        <div class="strp-head" style="background:${theme.grad};">
          <div class="strp-head-top">
            <div class="strp-head-badges">
              <span class="strp-type-pill">${theme.icon} ${esc(trans.rentalCompany || theme.badgeText)}</span>
              ${daysLabel ? `<span class="strp-sub-pill">${esc(daysLabel)}</span>` : ''}
            </div>
            ${editToolsHtml}
          </div>
          <div class="strp-head-main">
            <div class="strp-ticket-name">${esc(title)}</div>
            ${refBadgeHtml}
          </div>
        </div>

        <div class="strp-body">
          <!-- 取還車雙軌看板 -->
          <div class="strp-rental-grid">
            <div class="strp-rental-box">
              <span class="strp-micro-lbl">PICK-UP 取車</span>
              <div class="strp-rental-date">${esc(trans.depDate || '未設日期')}</div>
              <div class="strp-rental-time" style="color:${theme.accent};">${esc(trans.depTime || '--:--')}</div>
              <div class="strp-rental-loc">${esc(trans.depLoc || trans.branchName || '未填取車點')}</div>
            </div>
            <div class="strp-rental-arrow">➔</div>
            <div class="strp-rental-box strp-right">
              <span class="strp-micro-lbl">DROP-OFF 還車</span>
              <div class="strp-rental-date">${esc(trans.arrDate || '未設日期')}</div>
              <div class="strp-rental-time" style="color:${theme.accent};">${esc(trans.arrTime || '--:--')}</div>
              <div class="strp-rental-loc">${esc(trans.arrLoc || trans.depLoc || '同店還車')}</div>
            </div>
          </div>

          ${codeGridHtml}
          ${carBoxHtml}
          ${branchHtml}
          ${dirMemoHtml}
          ${memoHtml}
          ${actionsHtml}
        </div>

        <div class="strp-perf-divider"><div class="strp-perf-line"></div></div>
        ${vouchersHtml}

        <div class="strp-foot">
          <div class="strp-barcode-wrap">${renderBarcodeSvg(`${refStr}${orderStr}${title}${idx}`)}</div>
          <div class="strp-foot-meta">${esc(theme.code)}</div>
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // 8. 渲染「🚅 高鐵/火車、🎫 交通票券、🚢 渡輪、🚌 客運」專屬電子票卡
  // ==========================================================================
  function renderTransitTicketCard(trans, idx, totalCount, isModal) {
    const vm = state.vm;
    const theme = getTransportTheme(trans);
    const title = (trans.name || '未命名交通憑證').trim();
    const relDays = typeof vm.calculateRelativeDays === 'function' ? vm.calculateRelativeDays(trans.dateRange) : null;
    const dateDisplay = trans.dateRange || trans.depDate || '';
    const refStr = String(trans.bookingRef || '').trim().toUpperCase();
    const seatStr = String(trans.orderNo || '').trim();
    const imgList = Array.isArray(trans.images) ? trans.images : [];
    const dest = vm.tripData?.destination || '';

    const editToolsHtml = (!isModal && vm.isEditor)
      ? `
        <div class="strp-edit-tools">
          ${totalCount > 1 ? `
            <button type="button" class="strp-icon-btn" data-act="move-up" data-idx="${idx}" ${idx === 0 ? 'disabled' : ''} title="上移">⬆️</button>
            <button type="button" class="strp-icon-btn" data-act="move-down" data-idx="${idx}" ${idx === totalCount - 1 ? 'disabled' : ''} title="下移">⬇️</button>
          ` : ''}
          <button type="button" class="strp-icon-btn" data-act="edit-trans" data-idx="${idx}" title="編輯">✏️</button>
          <button type="button" class="strp-icon-btn strp-del" data-act="delete-trans" data-idx="${idx}" title="刪除">✕</button>
        </div>
      `
      : '';

    const refBadgeHtml = refStr
      ? `<button type="button" class="strp-ref-badge" data-act="copy" data-text="${esc(refStr)}" data-label="訂位代號 ${esc(refStr)}" title="點擊複製訂位代號">
          <span>${esc(refStr)}</span><span style="font-size:10px;">📋</span>
         </button>`
      : '';

    // 搭乘/有效日期橫幅
    const dateBannerHtml = (dateDisplay || relDays)
      ? `
        <div class="strp-date-banner" style="background:${theme.soft};border-color:${theme.border};">
          <div class="strp-date-val" style="color:${theme.accent};">📅 ${esc(dateDisplay || '未設定日期')}</div>
          ${relDays ? `<span class="strp-day-chip" style="background:${theme.accent};">${esc(relDays.text)}</span>` : ''}
        </div>
      `
      : '';

    // 智慧判斷是否顯示「出發 ➔ 抵達」軌跡（通票若未填起訖時間地點則自動省略空白，保持版面俐落）
    const hasRouteInfo = Boolean(trans.depTime || trans.arrTime || trans.depLoc || trans.arrLoc);
    const routeHtml = (hasRouteInfo || trans.type !== '🎫 交通票券')
      ? `
        <div class="strp-route-grid">
          <div class="strp-station-col strp-left">
            <span class="strp-micro-lbl">DEPARTURE 出發</span>
            <div class="strp-big-time" style="color:${theme.accent};">${esc(trans.depTime || '--:--')}</div>
            <div class="strp-station-name">${esc(trans.depLoc || '未填寫出發地')}</div>
          </div>

          <div class="strp-track-col">
            <svg viewBox="0 0 110 26" class="strp-track-svg" aria-hidden="true">
              <line x1="6" y1="16" x2="104" y2="16" stroke="${theme.accent}" stroke-width="2.2" stroke-dasharray="4 4" opacity="0.45"/>
              <circle cx="6" cy="16" r="3.5" fill="${theme.accent}"/>
              <circle cx="104" cy="16" r="3.5" fill="${theme.accent}"/>
              <text x="55" y="13" text-anchor="middle" font-size="14">${theme.icon}</text>
            </svg>
          </div>

          <div class="strp-station-col strp-right">
            <span class="strp-micro-lbl">ARRIVAL 抵達</span>
            <div class="strp-big-time" style="color:${theme.accent};">${esc(trans.arrTime || '--:--')}</div>
            <div class="strp-station-name">${esc(trans.arrLoc || '未填寫抵達地')}</div>
          </div>
        </div>
      `
      : '';

    // 座位 / 車廂（或票券序號）醒目列
    const seatHtml = seatStr
      ? `
        <div class="strp-seat-strip">
          <div class="strp-seat-text">
            <span style="color:#64748b;font-size:11.5px;margin-right:4px;">${trans.type === '🎫 交通票券' ? '🔖 備註/編號' : '💺 車廂/座位'}</span>
            <span>${esc(seatStr)}</span>
          </div>
          <button type="button" class="strp-mini-act" data-act="copy" data-text="${esc(seatStr)}" data-label="座位/編號">📋 複製</button>
        </div>
      `
      : '';

    // 備註與兌換說明
    const memoHtml = trans.memo
      ? `<div class="strp-memo-box" style="border-left-color:${theme.accent};">📝 ${nl2br(trans.memo)}</div>`
      : '';

    // 底部快捷動作列（出發導航 / 抵達導航 / 亮票模式）
    const depMapUrl = buildMapsUrl(trans.depLink, trans.depLoc, dest);
    const arrMapUrl = buildMapsUrl(trans.arrLink, trans.arrLoc, dest);
    const actBtns = [];
    if (depMapUrl) {
      actBtns.push(`<a href="${esc(depMapUrl)}" target="_blank" rel="noopener noreferrer" class="strp-act-btn"><span>🗺️</span><span>出發</span></a>`);
    }
    if (arrMapUrl) {
      actBtns.push(`<a href="${esc(arrMapUrl)}" target="_blank" rel="noopener noreferrer" class="strp-act-btn"><span>🗺️</span><span>抵達</span></a>`);
    }
    if (!isModal) {
      actBtns.push(`<button type="button" class="strp-act-btn strp-primary" style="background:${theme.grad};" data-act="open-modal" data-idx="${idx}"><span>🎫</span><span>亮票</span></button>`);
    }
    const actionsHtml = actBtns.length > 0
      ? `<div class="strp-actions strp-cols-${actBtns.length}">${actBtns.join('')}</div>`
      : '';

    // 憑證相簿（QR Code / 車票截圖）
    const vouchersHtml = imgList.length > 0
      ? `
        <div class="strp-voucher-strip">
          <div class="strp-voucher-head">
            <span>🖼️ 票券憑證與 QR Code (${imgList.length})</span>
            <span style="font-size:10px;color:#94a3b8;">點擊放大</span>
          </div>
          <div class="strp-thumb-row">
            ${imgList.map((src, imgIdx) => `
              <img src="${esc(src)}" class="strp-thumb-img" data-act="open-img" data-idx="${idx}" data-img-idx="${imgIdx}" alt="交通憑證" />
            `).join('')}
          </div>
        </div>
      `
      : '';

    return `
      <div class="strp-ticket">
        <div class="strp-head" style="background:${theme.grad};">
          <div class="strp-head-top">
            <div class="strp-head-badges">
              <span class="strp-type-pill">${theme.icon} ${esc(theme.badgeText)}</span>
              ${relDays ? `<span class="strp-sub-pill">${esc(relDays.text)}</span>` : ''}
            </div>
            ${editToolsHtml}
          </div>
          <div class="strp-head-main">
            <div class="strp-ticket-name">${esc(title)}</div>
            ${refBadgeHtml}
          </div>
        </div>

        <div class="strp-body">
          ${dateBannerHtml}
          ${routeHtml}
          ${seatHtml}
          ${memoHtml}
          ${actionsHtml}
        </div>

        <div class="strp-perf-divider"><div class="strp-perf-line"></div></div>
        ${vouchersHtml}

        <div class="strp-foot">
          <div class="strp-barcode-wrap">${renderBarcodeSvg(`${refStr}${seatStr}${title}${idx}`)}</div>
          <div class="strp-foot-meta">${esc(theme.code)}</div>
        </div>
      </div>
    `;
  }

  function renderTransportCard(trans, idx, totalCount, isModal) {
    if (trans?.type === '🚗 租車') {
      return renderRentalCard(trans, idx, totalCount, isModal);
    }
    return renderTransitTicketCard(trans, idx, totalCount, isModal);
  }

  // ==========================================================================
  // 9. 渲染交通主舞台（零閃爍同步替換 ＋ 類別快篩 ＋ 編輯零衝突）
  // ==========================================================================
  function renderTransportStageNow(retryCount = 0) {
    const vm = state.vm;
    if (!vm || vm.appState !== 'TRIP' || vm.currentView !== '交通') {
      cleanupInlineStage();
      return;
    }

    const nativeViewEl = findNativeTransportView();
    if (!nativeViewEl) {
      if (retryCount < 10) {
        requestAnimationFrame(() => renderTransportStageNow(retryCount + 1));
      }
      return;
    }
    state.nativeViewEl = nativeViewEl;
    const stage = ensureInlineStage(nativeViewEl);

    const transports = Array.isArray(vm.tripData?.transports) ? vm.tripData.transports : [];
    const hasUnlocked = Boolean(vm.isEditor && transports.some(t => !t.isLocked));

    // 預覽與朋友分享連結：徹底隱藏原始卡片，強制保留精美新版票卡
    const effectiveProMode = vm.isEditor ? state.proMode : true;

    // 狀態 A：僅限編輯者手動切換暫看原始卡片
    if (vm.isEditor && !effectiveProMode) {
      nativeViewEl.removeAttribute('data-strp-hidden');
      setStageHtml(stage, `
        <div class="strp-mode-banner">
          <div class="strp-mode-banner-text">
            📋 目前暫時顯示原始交通卡片（預覽與分享連結只會呈現精美電子票卡）
          </div>
          <button type="button" class="strp-mode-banner-btn" data-act="mode-pro">✨ 返回精美票卡</button>
        </div>
      `);
      return;
    }

    // 狀態 B：有交通卡片處於解鎖編輯中 -> 保留原生 Vue 表單 100% 正常運作
    if (hasUnlocked) {
      nativeViewEl.removeAttribute('data-strp-hidden');
      setStageHtml(stage, `
        <div class="strp-mode-banner">
          <div class="strp-mode-banner-text">
            ✏️ 目前有交通憑證正在編輯中，完成後點擊卡片右上角 💾 即可回到精美電子票卡
          </div>
          <button type="button" class="strp-mode-banner-btn" data-act="lock-all">💾 全部完成並看票卡</button>
        </div>
      `);
      return;
    }

    // 狀態 C：專業電子票卡視圖（隱藏原生重複列表）
    nativeViewEl.setAttribute('data-strp-hidden', '1');

    // 計算各類別數量以決定是否顯示快篩膠囊
    const typeCounts = new Map();
    transports.forEach(t => {
      const key = t.type || '🚅 高鐵/火車';
      typeCounts.set(key, (typeCounts.get(key) || 0) + 1);
    });
    const distinctTypes = Array.from(typeCounts.keys());

    // 若目前選中的篩選分類已不存在，自動切回 ALL
    if (state.activeFilter !== 'ALL' && !typeCounts.has(state.activeFilter)) {
      state.activeFilter = 'ALL';
    }

    const filterBarHtml = (distinctTypes.length >= 2 || transports.length >= 3)
      ? `
        <div class="strp-filter-bar">
          <button type="button" class="strp-filter-pill ${state.activeFilter === 'ALL' ? 'strp-active' : ''}" data-act="filter" data-filter="ALL">
            📋 全部 (${transports.length})
          </button>
          ${distinctTypes.map(tKey => `
            <button type="button" class="strp-filter-pill ${state.activeFilter === tKey ? 'strp-active' : ''}" data-act="filter" data-filter="${esc(tKey)}">
              ${esc(tKey)} (${typeCounts.get(tKey)})
            </button>
          `).join('')}
        </div>
      `
      : '';

    const visibleItems = transports
      .map((item, origIdx) => ({ item, origIdx }))
      .filter(({ item }) => state.activeFilter === 'ALL' || (item.type || '🚅 高鐵/火車') === state.activeFilter);

    const cardsHtml = transports.length === 0
      ? `
        <div class="strp-empty">
          <div style="font-size:38px;margin-bottom:8px;">🚅</div>
          <div style="font-size:14px;font-weight:800;color:#64748b;margin-bottom:14px;">尚未新增任何交通票券或租車資訊</div>
          ${vm.isEditor ? '<button type="button" class="strp-add-btn" data-act="add-trans">＋ 新增第一筆交通憑證</button>' : ''}
        </div>
      `
      : `<div class="strp-card-list">${visibleItems.map(({ item, origIdx }) => renderTransportCard(item, origIdx, transports.length, false)).join('')}</div>`;

    const settingsPanelHtml = (vm.isEditor && state.settingsOpen)
      ? `
        <div class="strp-settings-panel">
          <span class="strp-settings-note">預覽與親友分享連結一律僅呈現精美電子票卡</span>
          <button type="button" class="strp-raw-link" data-act="mode-raw">暫時檢視原始卡片</button>
        </div>
      `
      : '';

    // 頂部控制列（親友預覽完全乾淨，無多餘按鈕）
    const topActionsHtml = vm.isEditor
      ? `
        <div class="strp-top-actions">
          <button type="button" class="strp-opt-btn ${state.settingsOpen ? 'strp-opt-on' : ''}" data-act="toggle-settings" title="版面選項">
            <span>⚙️</span><span class="strp-desktop-only">選項</span>
          </button>
          <button type="button" class="strp-add-btn" data-act="add-trans">
            <span>＋</span><span class="strp-desktop-only">新增憑證</span><span class="strp-mobile-only">新增</span>
          </button>
        </div>
      `
      : '';

    setStageHtml(stage, `
      <div class="strp-topbar">
        <h2 class="strp-title">🚅 交通票券與租車</h2>
        ${topActionsHtml}
      </div>
      ${settingsPanelHtml}
      ${filterBarHtml}
      ${cardsHtml}
    `);
  }

  function scheduleRender(immediate = false) {
    if (immediate) {
      state.microQueued = false;
      renderTransportStageNow(0);
      if (state.modalTransIdx !== null) renderFullscreenModal(false);
      return;
    }
    if (state.microQueued) return;
    state.microQueued = true;
    Promise.resolve().then(() => {
      state.microQueued = false;
      renderTransportStageNow(0);
      if (state.modalTransIdx !== null) renderFullscreenModal(false);
    });
  }

  // ==========================================================================
  // 10. 全螢幕「櫃檯亮票模式」Modal（外框單次建立 ＋ 局部差異更新，防閃爍）
  // ==========================================================================
  function openFullscreenModal(idx, resetScroll = true) {
    const list = state.vm?.tripData?.transports || [];
    if (idx < 0 || idx >= list.length) return;
    lockScroll();
    state.modalTransIdx = idx;
    renderFullscreenModal(resetScroll);
  }

  function closeFullscreenModal() {
    if (state.modalTransIdx === null) return;
    state.modalTransIdx = null;
    state.lastModalBodyHtml = '';
    if (modalHostEl) modalHostEl.innerHTML = '';
    unlockScroll();
  }

  function renderFullscreenModal(resetScroll = false) {
    if (!modalHostEl || state.modalTransIdx === null) return;
    const list = state.vm?.tripData?.transports || [];
    const idx = state.modalTransIdx;
    const item = list[idx];
    if (!item) {
      closeFullscreenModal();
      return;
    }

    const total = list.length;
    const tagText = `🎫 櫃檯亮票模式 · ${item.type || '交通憑證'}`;
    const cardHtml = renderTransportCard(item, idx, total, true);
    const navHtml = total > 1
      ? `
        <button type="button" class="strp-nav-btn" data-act="modal-prev" ${idx <= 0 ? 'disabled' : ''}>◀ 上一張</button>
        <span class="strp-nav-counter">第 ${idx + 1} / ${total} 張憑證</span>
        <button type="button" class="strp-nav-btn" data-act="modal-next" ${idx >= total - 1 ? 'disabled' : ''}>下一張 ▶</button>
      `
      : '';

    const existingScroll = document.getElementById('strp-modal-scroll');
    if (existingScroll) {
      const tagEl = document.getElementById('strp-modal-tag');
      const navEl = document.getElementById('strp-modal-nav');
      if (tagEl && tagEl.textContent !== tagText) tagEl.textContent = tagText;
      if (state.lastModalBodyHtml !== cardHtml) {
        const prevTop = existingScroll.scrollTop;
        state.lastModalBodyHtml = cardHtml;
        existingScroll.innerHTML = cardHtml;
        existingScroll.scrollTop = resetScroll ? 0 : prevTop;
      } else if (resetScroll) {
        existingScroll.scrollTop = 0;
      }
      if (navEl) {
        navEl.innerHTML = navHtml;
        navEl.style.display = total > 1 ? 'flex' : 'none';
      }
      return;
    }

    state.lastModalBodyHtml = cardHtml;
    modalHostEl.innerHTML = `
      <div class="strp-backdrop" data-act="close-backdrop">
        <div class="strp-modal-shell">
          <div class="strp-modal-top">
            <span id="strp-modal-tag" class="strp-modal-tag">${esc(tagText)}</span>
            <button type="button" class="strp-modal-close" data-act="close-modal">✕</button>
          </div>
          <div id="strp-modal-scroll" class="strp-modal-scroll">
            ${cardHtml}
          </div>
          <div id="strp-modal-nav" class="strp-modal-nav" style="${total > 1 ? '' : 'display:none;'}">
            ${navHtml}
          </div>
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // 11. 統一事件委派處理器
  // ==========================================================================
  function handleStageOrModalClick(e) {
    const vm = state.vm;
    if (!vm) return;

    if (e.target && e.target.getAttribute && e.target.getAttribute('data-act') === 'close-backdrop') {
      closeFullscreenModal();
      return;
    }

    const el = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!el) return;
    const act = el.getAttribute('data-act');
    if (act === 'close-backdrop') return;

    const list = vm.tripData?.transports || [];
    const idx = Number(el.getAttribute('data-idx'));

    if (act === 'mode-pro') {
      state.proMode = true;
      state.settingsOpen = false;
      renderTransportStageNow(0);
    } else if (act === 'mode-raw') {
      if (vm.isEditor) {
        state.proMode = false;
        state.settingsOpen = false;
        renderTransportStageNow(0);
      }
    } else if (act === 'toggle-settings') {
      state.settingsOpen = !state.settingsOpen;
      renderTransportStageNow(0);
    } else if (act === 'filter') {
      state.activeFilter = el.getAttribute('data-filter') || 'ALL';
      renderTransportStageNow(0);
    } else if (act === 'add-trans') {
      if (vm.isEditor && typeof vm.addTransport === 'function') {
        vm.addTransport();
        scheduleRender(false);
      }
    } else if (act === 'edit-trans') {
      if (vm.isEditor && list[idx]) {
        list[idx].isLocked = false;
        scheduleRender(false);
      }
    } else if (act === 'lock-all') {
      if (vm.isEditor) {
        list.forEach(t => { t.isLocked = true; });
        state.proMode = true;
        scheduleRender(false);
      }
    } else if (act === 'move-up') {
      if (vm.isEditor && typeof vm.moveTransportUp === 'function') {
        vm.moveTransportUp(idx);
        scheduleRender(false);
      }
    } else if (act === 'move-down') {
      if (vm.isEditor && typeof vm.moveTransportDown === 'function') {
        vm.moveTransportDown(idx);
        scheduleRender(false);
      }
    } else if (act === 'delete-trans') {
      if (vm.isEditor && typeof vm.removeTransport === 'function') {
        const label = list[idx]?.name || list[idx]?.type || '此交通憑證';
        if (typeof vm.customConfirm === 'function') {
          vm.customConfirm(`確定要刪除「${label}」嗎？`, () => {
            vm.removeTransport(idx);
            scheduleRender(false);
          });
        } else {
          vm.removeTransport(idx);
          scheduleRender(false);
        }
      }
    } else if (act === 'copy') {
      e.stopPropagation();
      const text = el.getAttribute('data-text') || '';
      const label = el.getAttribute('data-label') || '內容';
      copyText(text).then(ok => {
        if (ok) showToast(`✅ 已複製 ${label}`);
      });
    } else if (act === 'open-modal') {
      openFullscreenModal(idx);
    } else if (act === 'close-modal') {
      closeFullscreenModal();
    } else if (act === 'modal-prev') {
      if (state.modalTransIdx > 0) openFullscreenModal(state.modalTransIdx - 1);
    } else if (act === 'modal-next') {
      if (state.modalTransIdx < list.length - 1) openFullscreenModal(state.modalTransIdx + 1);
    } else if (act === 'open-img') {
      const imgIdx = Number(el.getAttribute('data-img-idx')) || 0;
      const imgs = list[idx]?.images;
      if (Array.isArray(imgs) && imgs.length > 0) {
        vm.activeImage = { list: imgs, index: imgIdx };
      }
    }
  }

  // ==========================================================================
  // 12. 安全啟動器：等待主程式 Vue 3 實例掛載後自動接上監聽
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
      if (e.key === 'Escape' && state.modalTransIdx !== null) {
        if (vm.activeImage) return;
        closeFullscreenModal();
      }
    });

    // 使用 flush: 'post' 在瀏覽器繪製前同步完成替換，徹底消除分頁切換閃爍
    if (typeof vm.$watch === 'function') {
      vm.$watch(() => vm.appState, () => scheduleRender(true), { flush: 'post' });
      vm.$watch(() => vm.currentView, (view) => {
        if (view !== '交通') closeFullscreenModal();
        scheduleRender(true);
      }, { flush: 'post' });
      vm.$watch(() => vm.isEditor, (editing) => {
        if (!editing) {
          state.proMode = true;
          state.settingsOpen = false;
        }
        scheduleRender(true);
      }, { flush: 'post' });
      vm.$watch(() => vm.tripData?.transports, () => scheduleRender(false), { deep: true, flush: 'post' });
      vm.$watch(() => vm.tripData?.startDate, () => scheduleRender(false), { flush: 'post' });
    } else {
      setInterval(() => {
        if (vm.appState === 'TRIP' && vm.currentView === '交通') {
          renderTransportStageNow(0);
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

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})();
