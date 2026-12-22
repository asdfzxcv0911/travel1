/**
 * ============================================================================
 * 智慧旅遊計畫 - 飯店與住宿精品美化獨立外掛 (hotel-plugin.js)
 * 架構：IIFE + Vue 3 Instance Safe Hooking + Non-Invasive Isolated DOM
 * 特點：完全不修改 index.html / travel-plugin.js / flight-plugin.js / transport-plugin.js
 * 內含 6 大專業旅遊 App 級功能：
 *   1. 📸 雜誌感全幅飯店主圖 ＋ 浮動玻璃徽章（Day X ~ Day Y / 共住幾晚 / 入住倒數 / 點圖看相簿）
 *   2. 🕒 精品 Check-in / Check-out 時間軸 ＋ 房型 ＋ 訂房代號一鍵複製（補齊原版缺少的訂房代號輸入框）
 *   3. ✨ 卡片正面直接呈現地址、電話、設施膠囊、備忘錄與憑證縮圖，免反覆點開四宮格
 *   4. 🚕 全螢幕「給司機看 / 櫃檯報到卡」（大字體高對比地址＋日本自駕車機電話＋前後飯店切換）
 *   5. 🏷️ 多飯店快速篩選跳轉膠囊（適合 13 天多飯店切換旅程）
 *   6. 🛡️ 預覽與分享連結徹底隱藏原始卡片，編輯模式提供精品快速編輯視窗並無縫串接原版傳圖
 * ============================================================================
 */
(() => {
  'use strict';

  // 防止重複載入
  if (window.__SMART_HOTEL_PLUGIN_LOADED__) return;
  window.__SMART_HOTEL_PLUGIN_LOADED__ = true;

  // ==========================================================================
  // 1. 外掛獨立狀態管理
  // ==========================================================================
  const state = {
    vm: null,
    proMode: true,             // 編輯模式下的暫時檢視切換（預覽與分享一律強制為 true）
    settingsOpen: false,       // 編輯模式右上角「⚙️」展開狀態
    activeFilterIdx: 'ALL',    // 'ALL' 或 飯店索引數字
    expandedMemos: {},         // 記錄已展開全文的備忘錄 { [hotelId]: true }
    driverModalIdx: null,      // 全螢幕「給司機看」飯店索引 (null 表示關閉)
    editModalIdx: null,        // 精品快速編輯視窗飯店索引 (null 表示關閉)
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

  // 無封面照片時的高級飯店建築感漸層字典
  const LUXURY_GRADIENTS = [
    'linear-gradient(135deg, #0f172a 0%, #1e3a8a 52%, #3b82f6 100%)',
    'linear-gradient(135deg, #1c1917 0%, #44403c 48%, #a16207 100%)',
    'linear-gradient(135deg, #064e3b 0%, #0f766e 55%, #14b8a6 100%)',
    'linear-gradient(135deg, #312e81 0%, #4f46e5 55%, #8b5cf6 100%)',
    'linear-gradient(135deg, #4c0519 0%, #9f1239 55%, #e11d48 100%)'
  ];

  // ==========================================================================
  // 2. 通用工具與日期解析函式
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

  function parseDateObj(dateStr) {
    if (!dateStr) return null;
    const m = String(dateStr).trim().match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return isNaN(d.getTime()) ? null : d;
  }

  function formatShortDateWithWeekday(dateStr) {
    const d = parseDateObj(dateStr);
    if (!d) return dateStr || '未設日期';
    const days = ['日', '一', '二', '三', '四', '五', '六'];
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${mm}/${dd} (${days[d.getDay()]})`;
  }

  function splitStayRange(rangeStr) {
    if (!rangeStr) return { inStr: '', outStr: '', nights: 0, nightsLabel: '' };
    const parts = String(rangeStr).split(/\s*(?:至|~|～|to)\s*/i).map(s => s.trim()).filter(Boolean);
    const inStr = parts[0] || '';
    const outStr = parts[1] || '';
    const d1 = parseDateObj(inStr);
    const d2 = parseDateObj(outStr);
    let nights = 0;
    let nightsLabel = '';
    if (d1 && d2) {
      nights = Math.round((d2.getTime() - d1.getTime()) / 86400000);
      if (nights > 0) nightsLabel = `共住 ${nights} 晚`;
      else if (nights === 0) nightsLabel = '同日退房';
    }
    return { inStr, outStr, nights, nightsLabel };
  }

  /**
   * 計算入住狀態徽章（今晚入住 / 倒數天數 / 已退房）
   */
  function getStayStatusBadge(rangeStr) {
    const { inStr, outStr } = splitStayRange(rangeStr);
    const dIn = parseDateObj(inStr);
    const dOut = parseDateObj(outStr) || dIn;
    if (!dIn) return null;

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const tIn = dIn.getTime();
    const tOut = dOut.getTime();

    if (today >= tIn && today < tOut) {
      return { text: '✨ 入住中', cls: 'shp-status-live' };
    }
    if (today === tIn && today === tOut) {
      return { text: '✨ 今日入住', cls: 'shp-status-live' };
    }
    if (today === tOut) {
      return { text: '🧳 今日退房', cls: 'shp-status-soon' };
    }
    if (today < tIn) {
      const diff = Math.round((tIn - today) / 86400000);
      if (diff <= 30) {
        return { text: `⏳ ${diff} 天後入住`, cls: 'shp-status-upcoming' };
      }
      return null;
    }
    return { text: '✓ 已退房', cls: 'shp-status-done' };
  }

  /**
   * 自動組合 Google Maps 導航網址（即使沒手動貼連結也能直接導航）
   */
  function buildHotelMapsUrl(hotel, destination) {
    const explicit = String(hotel?.addressLink || '').trim();
    if (explicit) return explicit;
    const queryBase = String(hotel?.address || hotel?.nameEn || hotel?.name || '').trim();
    if (!queryBase) return '';
    const dest = String(destination || '').trim();
    const full = dest && !queryBase.includes(dest) ? `${dest} ${queryBase}` : queryBase;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(full)}`;
  }

  /**
   * 讀取飯店設施清單（相容舊版 parking 欄位）
   */
  function getActiveAmenities(hotel) {
    const am = hotel?.amenities || {};
    const list = [];
    if (am.breakfast) {
      const info = String(am.breakfastInfo || '').trim();
      list.push({ icon: '☕', text: info ? `早餐：${info}` : '包含早餐', tone: 'amber' });
    }
    const hasPark = am.hasParking === true || am.parking === true || Boolean(am.parkingInfo && String(am.parkingInfo).trim());
    if (hasPark) {
      const info = String(am.parkingInfo || '').trim();
      list.push({ icon: '🅿️', text: info && info !== '免費停車' ? `停車：${info}` : '免費停車', tone: 'blue' });
    }
    if (am.wifi) {
      list.push({ icon: '📶', text: '免費 WiFi', tone: 'emerald' });
    }
    if (am.luggage) {
      list.push({ icon: '🧳', text: '可寄放行李', tone: 'indigo' });
    }
    return list;
  }

  /**
   * 確保飯店資料物件包含完整的 amenities 與陣列欄位
   */
  function ensureHotelDefaults(hotel) {
    if (!hotel) return;
    if (!Array.isArray(hotel.images)) hotel.images = [];
    if (!Array.isArray(hotel.bookingImages)) hotel.bookingImages = [];
    if (hotel.bookingRef === undefined) hotel.bookingRef = '';
    if (!hotel.amenities || typeof hotel.amenities !== 'object') {
      hotel.amenities = {
        breakfast: false,
        breakfastInfo: '',
        hasParking: false,
        parkingInfo: '',
        wifi: false,
        luggage: false
      };
    } else {
      if (hotel.amenities.hasParking === undefined) {
        hotel.amenities.hasParking = Boolean(hotel.amenities.parking || hotel.amenities.parkingInfo);
      }
      if (hotel.amenities.breakfastInfo === undefined) hotel.amenities.breakfastInfo = '';
      if (hotel.amenities.parkingInfo === undefined) hotel.amenities.parkingInfo = '';
    }
  }

  // ==========================================================================
  // 3. 獨立精品樣式注入（#shp-inline-stage 與 #shp-overlay-root 專屬命名空間）
  // ==========================================================================
  function injectStyles() {
    if (document.getElementById('shp-plugin-styles')) return;
    const style = document.createElement('style');
    style.id = 'shp-plugin-styles';
    style.textContent = `
      /* 隱藏原生住宿卡片（保留 Vue DOM 供需要時無縫切換） */
      [data-shp-hidden="1"] {
        display: none !important;
      }

      #shp-inline-stage, #shp-inline-stage *,
      #shp-overlay-root, #shp-overlay-root * {
        box-sizing: border-box;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang TC", "Microsoft JhengHei", sans-serif;
      }

      #shp-inline-stage {
        width: 100%;
        padding: 0 4px 16px;
      }
      @media (min-width: 768px) {
        #shp-inline-stage { padding: 0 0 20px; }
      }

      /* 頂部標題與操作列 */
      .shp-topbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 12px;
        padding: 0 2px;
      }
      .shp-title-wrap {
        display: flex;
        flex-direction: column;
        min-width: 0;
      }
      .shp-title {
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
        .shp-title { font-size: 21px; }
      }
      .shp-subtitle {
        font-size: 11px;
        font-weight: 800;
        color: #64748b;
        margin-top: 2px;
        white-space: nowrap;
      }
      .shp-top-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }
      .shp-desktop-only { display: none; }
      .shp-mobile-only { display: inline; }
      @media (min-width: 520px) {
        .shp-desktop-only { display: inline; }
        .shp-mobile-only { display: none; }
      }

      .shp-opt-btn {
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
      .shp-opt-btn:hover { background: #f1f5f9; }
      .shp-opt-btn.shp-opt-on {
        background: #0f172a;
        border-color: #0f172a;
        color: #ffffff;
      }

      .shp-add-btn {
        height: 33px;
        border: none;
        background: linear-gradient(135deg, #4f46e5, #3730a3);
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
        box-shadow: 0 4px 12px rgba(79, 70, 229, 0.25);
        transition: transform 0.14s ease, filter 0.14s ease;
      }
      .shp-add-btn:hover { filter: brightness(1.06); transform: translateY(-1px); }

      /* 設定面板與原始模式返回橫幅 */
      .shp-mode-banner {
        background: linear-gradient(135deg, #eef2ff, #e0e7ff);
        border: 1.5px solid #a5b4fc;
        border-radius: 16px;
        padding: 10px 14px;
        margin-bottom: 14px;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .shp-mode-banner-text {
        font-size: 12.5px;
        font-weight: 800;
        color: #312e81;
        line-height: 1.45;
      }
      .shp-mode-banner-btn {
        border: none;
        background: #4f46e5;
        color: #ffffff;
        border-radius: 10px;
        padding: 7px 12px;
        font-size: 12px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
        box-shadow: 0 3px 10px rgba(79, 70, 229, 0.25);
      }
      .shp-mode-banner-btn:hover { background: #4338ca; }

      .shp-settings-panel {
        background: #ffffff;
        border: 1.5px solid #e2e8f0;
        border-radius: 16px;
        padding: 11px 14px;
        margin-bottom: 12px;
        box-shadow: 0 8px 22px rgba(15, 23, 42, 0.06);
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        animation: shpPop 0.16s ease-out;
      }
      .shp-settings-note {
        font-size: 11.5px;
        font-weight: 700;
        color: #64748b;
      }
      .shp-raw-link {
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
      .shp-raw-link:hover { background: #e2e8f0; }

      /* 多飯店快速切換膠囊列 */
      .shp-filter-bar {
        display: flex;
        gap: 6px;
        overflow-x: auto;
        padding: 2px 2px 12px;
        scrollbar-width: none;
      }
      .shp-filter-bar::-webkit-scrollbar { display: none; }
      .shp-filter-pill {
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
      .shp-filter-pill.shp-active {
        background: #0f172a;
        border-color: #0f172a;
        color: #ffffff;
      }

      /* 精品飯店卡片列表 */
      .shp-card-list {
        display: flex;
        flex-direction: column;
        gap: 20px;
      }

      /* 單張精品住宿卡片 */
      .shp-card {
        background: #ffffff;
        border-radius: 26px;
        overflow: hidden;
        box-shadow: 0 14px 36px rgba(15, 23, 42, 0.09);
        border: 1px solid rgba(15, 23, 42, 0.08);
        position: relative;
        transition: transform 0.22s ease, box-shadow 0.22s ease;
      }
      .shp-card:hover {
        transform: translateY(-2px);
        box-shadow: 0 18px 42px rgba(15, 23, 42, 0.13);
      }

      /* 頂部雜誌風全幅視覺 Hero 區 */
      .shp-hero {
        position: relative;
        width: 100%;
        height: 205px;
        background-size: cover;
        background-position: center;
        overflow: hidden;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        padding: 14px 15px 15px;
      }
      @media (min-width: 640px) {
        .shp-hero { height: 245px; padding: 16px 20px 18px; }
      }
      .shp-hero-clickable { cursor: pointer; }
      .shp-hero::after {
        content: "";
        position: absolute;
        inset: 0;
        background: linear-gradient(
          180deg,
          rgba(15, 23, 42, 0.42) 0%,
          rgba(15, 23, 42, 0.08) 38%,
          rgba(15, 23, 42, 0.68) 82%,
          rgba(15, 23, 42, 0.88) 100%
        );
        pointer-events: none;
        z-index: 1;
      }
      .shp-hero-top {
        position: relative;
        z-index: 3;
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 8px;
      }
      .shp-hero-badges {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 5px;
        min-width: 0;
      }
      .shp-glass-pill {
        background: rgba(15, 23, 42, 0.48);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        border: 1px solid rgba(255, 255, 255, 0.24);
        color: #ffffff;
        border-radius: 999px;
        padding: 3px 9px;
        font-size: 11px;
        font-weight: 900;
        white-space: nowrap;
      }
      .shp-status-live {
        background: rgba(16, 185, 129, 0.88);
        border-color: rgba(255, 255, 255, 0.35);
      }
      .shp-status-soon {
        background: rgba(245, 158, 11, 0.9);
        border-color: rgba(255, 255, 255, 0.35);
      }
      .shp-status-upcoming {
        background: rgba(59, 130, 246, 0.84);
        border-color: rgba(255, 255, 255, 0.32);
      }
      .shp-status-done {
        background: rgba(71, 85, 105, 0.78);
        border-color: rgba(255, 255, 255, 0.22);
      }

      .shp-hero-right {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-shrink: 0;
      }
      .shp-icon-btn {
        width: 29px;
        height: 29px;
        border: 1px solid rgba(255, 255, 255, 0.22);
        border-radius: 9px;
        background: rgba(15, 23, 42, 0.48);
        backdrop-filter: blur(6px);
        color: #ffffff;
        font-size: 12px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        transition: background 0.14s ease, transform 0.12s ease;
      }
      .shp-icon-btn:hover { background: rgba(15, 23, 42, 0.75); transform: scale(1.04); }
      .shp-icon-btn.shp-del:hover { background: #ef4444; border-color: #ef4444; }
      .shp-icon-btn:disabled { opacity: 0.35; cursor: not-allowed; }

      .shp-hero-bottom {
        position: relative;
        z-index: 3;
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 10px;
      }
      .shp-hero-titles {
        min-width: 0;
        flex: 1;
      }
      .shp-stars-row {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        font-size: 11px;
        color: #fbbf24;
        letter-spacing: 1px;
        margin-bottom: 3px;
        text-shadow: 0 1px 4px rgba(0, 0, 0, 0.45);
      }
      .shp-hotel-name {
        margin: 0;
        font-size: 20px;
        font-weight: 900;
        color: #ffffff;
        line-height: 1.25;
        word-break: break-word;
        text-shadow: 0 2px 10px rgba(0, 0, 0, 0.45);
      }
      @media (min-width: 520px) {
        .shp-hotel-name { font-size: 24px; }
      }
      .shp-hotel-name a {
        color: #ffffff;
        text-decoration: none;
      }
      .shp-hotel-name a:hover { text-decoration: underline; }
      .shp-hotel-en {
        font-size: 12px;
        font-weight: 700;
        color: rgba(255, 255, 255, 0.88);
        margin-top: 3px;
        line-height: 1.3;
        word-break: break-word;
        text-shadow: 0 1px 6px rgba(0, 0, 0, 0.4);
      }
      .shp-photo-pill {
        border: 1px solid rgba(255, 255, 255, 0.32);
        background: rgba(15, 23, 42, 0.56);
        backdrop-filter: blur(8px);
        color: #ffffff;
        border-radius: 10px;
        padding: 5px 9px;
        font-size: 11px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }
      .shp-photo-pill:hover { background: rgba(15, 23, 42, 0.82); }

      /* 卡片主體區 */
      .shp-body {
        padding: 15px 15px 14px;
        display: flex;
        flex-direction: column;
        gap: 13px;
      }
      @media (min-width: 640px) {
        .shp-body { padding: 18px 20px 16px; gap: 15px; }
      }

      /* 精品 Check-in / Check-out 雙軌時間軸 */
      .shp-stay-grid {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
        align-items: center;
        gap: 8px;
        background: #f8fafc;
        border: 1.5px solid #e2e8f0;
        border-radius: 18px;
        padding: 12px 12px;
      }
      .shp-stay-col {
        display: flex;
        flex-direction: column;
        min-width: 0;
      }
      .shp-stay-col.shp-right {
        align-items: flex-end;
        text-align: right;
      }
      .shp-stay-lbl {
        font-size: 10px;
        font-weight: 900;
        color: #64748b;
        letter-spacing: 0.5px;
        white-space: nowrap;
      }
      .shp-stay-date {
        font-size: 12.5px;
        font-weight: 800;
        color: #334155;
        margin-top: 3px;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }
      .shp-stay-time {
        font-size: 23px;
        font-weight: 900;
        color: #0f172a;
        line-height: 1.1;
        margin-top: 2px;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }
      @media (min-width: 520px) {
        .shp-stay-time { font-size: 27px; }
      }
      .shp-stay-mid {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 3px;
      }
      .shp-nights-pill {
        background: linear-gradient(135deg, #eef2ff, #e0e7ff);
        border: 1px solid #c7d2fe;
        color: #4338ca;
        border-radius: 999px;
        padding: 4px 10px;
        font-size: 11px;
        font-weight: 900;
        white-space: nowrap;
      }

      /* 房型與訂房代號重點條 */
      .shp-meta-strip {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 7px;
      }
      .shp-room-pill {
        background: #faf5ff;
        border: 1px solid #e9d5ff;
        color: #6b21a8;
        border-radius: 10px;
        padding: 5px 10px;
        font-size: 12px;
        font-weight: 800;
        display: inline-flex;
        align-items: center;
        gap: 5px;
        max-width: 100%;
        word-break: break-word;
      }
      .shp-ref-btn {
        border: 1.5px solid #bfdbfe;
        background: #eff6ff;
        color: #1d4ed8;
        border-radius: 10px;
        padding: 5px 10px;
        font-size: 12px;
        font-weight: 900;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 5px;
        white-space: nowrap;
        transition: background 0.15s ease;
      }
      .shp-ref-btn:hover { background: #dbeafe; }
      .shp-ref-add-hint {
        border: 1.5px dashed #cbd5e1;
        background: #f8fafc;
        color: #64748b;
        border-radius: 10px;
        padding: 5px 10px;
        font-size: 11.5px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
      }
      .shp-ref-add-hint:hover { border-color: #94a3b8; color: #334155; }
      .shp-order-link-pill {
        text-decoration: none;
        border: 1.5px solid #a7f3d0;
        background: #ecfdf5;
        color: #047857;
        border-radius: 10px;
        padding: 5px 10px;
        font-size: 12px;
        font-weight: 900;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        white-space: nowrap;
        transition: background 0.15s ease;
      }
      .shp-order-link-pill:hover { background: #d1fae5; }

      /* 飯店設施膠囊列 */
      .shp-amenities-row {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .shp-am-chip {
        border-radius: 999px;
        padding: 4px 10px;
        font-size: 11.5px;
        font-weight: 800;
        border: 1px solid;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        line-height: 1.3;
      }
      .shp-am-amber { background: #fffbeb; border-color: #fde68a; color: #92400e; }
      .shp-am-blue { background: #eff6ff; border-color: #bfdbfe; color: #1e40af; }
      .shp-am-emerald { background: #ecfdf5; border-color: #a7f3d0; color: #065f46; }
      .shp-am-indigo { background: #eef2ff; border-color: #c7d2fe; color: #3730a3; }

      /* 地址與電話實戰行動卡 */
      .shp-contact-box {
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 16px;
        padding: 11px 12px;
        display: flex;
        flex-direction: column;
        gap: 9px;
      }
      .shp-contact-row {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 8px;
        font-size: 12.5px;
        line-height: 1.45;
      }
      .shp-contact-main {
        flex: 1;
        min-width: 0;
        color: #1e293b;
        font-weight: 700;
        word-break: break-word;
      }
      .shp-mini-act {
        border: 1px solid #cbd5e1;
        background: #ffffff;
        color: #1d4ed8;
        border-radius: 8px;
        padding: 3px 8px;
        font-size: 11px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .shp-mini-act:hover { background: #eff6ff; border-color: #93c5fd; }

      /* 住宿備忘錄卡片（自動摺疊過長文字） */
      .shp-memo-box {
        background: #fffbeb;
        border: 1px solid #fde68a;
        border-left: 4px solid #f59e0b;
        border-radius: 12px;
        padding: 10px 12px;
      }
      .shp-memo-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 4px;
      }
      .shp-memo-lbl {
        font-size: 11px;
        font-weight: 900;
        color: #b45309;
      }
      .shp-memo-toggle {
        border: none;
        background: transparent;
        color: #b45309;
        font-size: 11px;
        font-weight: 900;
        cursor: pointer;
        padding: 0;
        white-space: nowrap;
      }
      .shp-memo-text {
        font-size: 12.5px;
        font-weight: 700;
        color: #78350f;
        line-height: 1.55;
        word-break: break-word;
      }

      /* 底部三大行動按鈕列（不折字、等寬平衡） */
      .shp-actions {
        display: grid;
        gap: 8px;
      }
      .shp-actions.shp-cols-1 { grid-template-columns: 1fr; }
      .shp-actions.shp-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .shp-actions.shp-cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }

      .shp-act-btn {
        text-decoration: none;
        border: 1.5px solid #e2e8f0;
        background: #f8fafc;
        color: #1e293b;
        border-radius: 13px;
        padding: 10px 6px;
        font-size: 12px;
        font-weight: 900;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        white-space: nowrap;
        transition: all 0.14s ease;
      }
      .shp-act-btn:hover { background: #f1f5f9; border-color: #cbd5e1; }
      .shp-act-btn.shp-driver-cta {
        background: linear-gradient(135deg, #18181b 0%, #3f3f46 55%, #b45309 100%);
        color: #ffffff;
        border-color: transparent;
        box-shadow: 0 5px 14px rgba(15, 23, 42, 0.22);
      }
      .shp-act-btn.shp-driver-cta:hover { filter: brightness(1.08); }

      /* 左右半圓打孔撕票線（延續航班與交通的票券家族 DNA） */
      .shp-perf-divider {
        position: relative;
        height: 20px;
        background: #ffffff;
        display: flex;
        align-items: center;
        padding: 0 18px;
      }
      .shp-perf-line {
        width: 100%;
        border-top: 2px dashed #cbd5e1;
      }
      .shp-perf-divider::before,
      .shp-perf-divider::after {
        content: "";
        position: absolute;
        top: 50%;
        width: 20px;
        height: 20px;
        border-radius: 999px;
        background: #f3f4f6;
        border: 1px solid rgba(15, 23, 42, 0.08);
        transform: translateY(-50%);
      }
      .shp-perf-divider::before { left: -11px; }
      .shp-perf-divider::after { right: -11px; }

      /* 憑證縮圖與訂房網連結列 */
      .shp-voucher-strip {
        padding: 2px 15px 14px;
        background: #ffffff;
      }
      @media (min-width: 640px) {
        .shp-voucher-strip { padding: 2px 20px 16px; }
      }
      .shp-voucher-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 8px;
      }
      .shp-voucher-lbl {
        font-size: 11px;
        font-weight: 800;
        color: #64748b;
      }
      .shp-link-chip {
        text-decoration: none;
        background: #ecfdf5;
        border: 1px solid #a7f3d0;
        color: #047857;
        border-radius: 999px;
        padding: 2px 9px;
        font-size: 11px;
        font-weight: 800;
        white-space: nowrap;
      }
      .shp-link-chip:hover { background: #d1fae5; }
      .shp-thumb-row {
        display: flex;
        gap: 8px;
        overflow-x: auto;
        padding-bottom: 2px;
        scrollbar-width: none;
      }
      .shp-thumb-row::-webkit-scrollbar { display: none; }
      .shp-thumb-img {
        height: 68px;
        width: auto;
        border-radius: 11px;
        border: 1.5px solid #e2e8f0;
        object-fit: cover;
        cursor: pointer;
        flex-shrink: 0;
        transition: transform 0.16s ease;
      }
      .shp-thumb-img:hover { transform: scale(1.04); }

      /* 空狀態 */
      .shp-empty {
        background: #ffffff;
        border: 2px dashed #cbd5e1;
        border-radius: 22px;
        padding: 36px 20px;
        text-align: center;
      }

      /* ====================================================================
       * 全螢幕「🚕 給司機看 / 飯店報到出示卡」Modal (z-index: 720)
       * ==================================================================== */
      .shp-backdrop {
        position: fixed;
        inset: 0;
        z-index: 720;
        background: rgba(15, 23, 42, 0.84);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 12px;
        overscroll-behavior: contain;
        touch-action: none;
      }
      .shp-backdrop.shp-edit-layer {
        z-index: 560; /* 低於主程式原生傳圖彈窗 z-[600] 與大圖 z-[800]，讓傳圖無縫疊在上方 */
        background: rgba(15, 23, 42, 0.65);
      }
      .shp-modal-shell {
        width: 100%;
        max-width: 460px;
        max-height: 90vh;
        display: flex;
        flex-direction: column;
        gap: 10px;
        animation: shpPop 0.2s ease-out;
      }
      @keyframes shpPop {
        from { opacity: 0; transform: scale(0.95) translateY(8px); }
        to { opacity: 1; transform: scale(1) translateY(0); }
      }
      .shp-modal-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        color: #ffffff;
        padding: 0 4px;
      }
      .shp-modal-tag {
        font-size: 12.5px;
        font-weight: 900;
        background: rgba(255, 255, 255, 0.16);
        border: 1px solid rgba(255, 255, 255, 0.24);
        padding: 5px 12px;
        border-radius: 999px;
        white-space: nowrap;
      }
      .shp-modal-close {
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
      .shp-modal-close:hover { background: rgba(255, 255, 255, 0.3); }

      /* 司機卡高對比超大字主體 */
      .shp-driver-card {
        background: #ffffff;
        border-radius: 26px;
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
        overscroll-behavior: contain;
        touch-action: pan-y;
        box-shadow: 0 22px 50px rgba(0, 0, 0, 0.4);
      }
      .shp-driver-head {
        background: linear-gradient(135deg, #0f172a 0%, #1e293b 58%, #92400e 100%);
        color: #ffffff;
        padding: 20px 18px 18px;
      }
      .shp-driver-prompt {
        font-size: 11px;
        font-weight: 800;
        color: #fde68a;
        letter-spacing: 0.4px;
        margin-bottom: 6px;
      }
      .shp-driver-hname {
        font-size: 24px;
        font-weight: 900;
        line-height: 1.25;
        word-break: break-word;
      }
      .shp-driver-hen {
        font-size: 15px;
        font-weight: 800;
        color: #e2e8f0;
        margin-top: 5px;
        line-height: 1.35;
        word-break: break-word;
      }
      .shp-driver-body {
        padding: 18px;
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      .shp-driver-block {
        background: #f8fafc;
        border: 1.5px solid #cbd5e1;
        border-radius: 16px;
        padding: 13px 14px;
      }
      .shp-driver-blbl {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 11px;
        font-weight: 900;
        color: #64748b;
        margin-bottom: 5px;
      }
      .shp-driver-bigval {
        font-size: 18px;
        font-weight: 900;
        color: #0f172a;
        line-height: 1.45;
        word-break: break-word;
      }
      .shp-driver-tel {
        font-size: 22px;
        font-weight: 900;
        color: #1d4ed8;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        text-decoration: none;
        letter-spacing: 0.5px;
        display: block;
      }
      .shp-driver-tip {
        font-size: 11px;
        font-weight: 800;
        color: #047857;
        background: #ecfdf5;
        border: 1px solid #a7f3d0;
        border-radius: 9px;
        padding: 5px 9px;
        margin-top: 7px;
        display: inline-block;
      }
      .shp-driver-stay {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
      .shp-driver-stay-cell {
        background: #eef2ff;
        border: 1px solid #c7d2fe;
        border-radius: 13px;
        padding: 10px 11px;
      }
      .shp-modal-nav {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 0 4px;
      }
      .shp-nav-btn {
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
      .shp-nav-btn:hover:not(:disabled) { background: rgba(255, 255, 255, 0.26); }
      .shp-nav-btn:disabled { opacity: 0.32; cursor: not-allowed; }
      .shp-nav-counter {
        font-size: 12px;
        font-weight: 800;
        color: #e2e8f0;
        white-space: nowrap;
      }

      /* ====================================================================
       * 精品快速編輯視窗（含補上的 🔖 訂房代號輸入框）
       * ==================================================================== */
      .shp-edit-card {
        width: 100%;
        max-width: 520px;
        max-height: 88vh;
        background: #ffffff;
        border-radius: 24px;
        overflow: hidden;
        box-shadow: 0 24px 55px rgba(15, 23, 42, 0.35);
        display: flex;
        flex-direction: column;
        animation: shpPop 0.2s ease-out;
      }
      .shp-edit-head {
        background: linear-gradient(135deg, #4f46e5, #3730a3);
        color: #ffffff;
        padding: 14px 18px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-shrink: 0;
      }
      .shp-edit-title {
        margin: 0;
        font-size: 16px;
        font-weight: 900;
      }
      .shp-edit-body {
        padding: 15px 16px;
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
        overscroll-behavior: contain;
        touch-action: pan-y;
        background: #f8fafc;
        display: flex;
        flex-direction: column;
        gap: 12px;
        flex: 1;
      }
      .shp-form-box {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 16px;
        padding: 12px 13px;
        display: flex;
        flex-direction: column;
        gap: 9px;
      }
      .shp-form-sec-title {
        font-size: 11.5px;
        font-weight: 900;
        color: #4f46e5;
        letter-spacing: 0.3px;
      }
      .shp-field-grid-2 {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
      .shp-field {
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 0;
      }
      .shp-field label {
        font-size: 11px;
        font-weight: 800;
        color: #64748b;
      }
      .shp-input, .shp-select, .shp-textarea {
        width: 100%;
        border: 1.5px solid #cbd5e1;
        border-radius: 10px;
        padding: 8px 10px;
        font-size: 13px;
        font-weight: 700;
        color: #0f172a;
        background: #ffffff;
        outline: none;
      }
      .shp-input:focus, .shp-select:focus, .shp-textarea:focus {
        border-color: #4f46e5;
      }
      .shp-textarea {
        resize: vertical;
        min-height: 76px;
        line-height: 1.5;
      }
      .shp-am-edit-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
      .shp-am-edit-item {
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 11px;
        padding: 8px 9px;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .shp-am-check {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 12.5px;
        font-weight: 800;
        color: #1e293b;
        cursor: pointer;
      }
      .shp-am-check input {
        width: 15px;
        height: 15px;
        accent-color: #4f46e5;
      }
      .shp-media-btn-row {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
      .shp-media-btn {
        border: 1.5px solid #c7d2fe;
        background: #eef2ff;
        color: #3730a3;
        border-radius: 12px;
        padding: 10px 8px;
        font-size: 12px;
        font-weight: 900;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        white-space: nowrap;
      }
      .shp-media-btn:hover { background: #e0e7ff; }
      .shp-edit-foot {
        padding: 12px 16px;
        background: #ffffff;
        border-top: 1px solid #e2e8f0;
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 8px;
        flex-shrink: 0;
      }
      .shp-btn-save {
        border: none;
        background: linear-gradient(135deg, #4f46e5, #3730a3);
        color: #ffffff;
        border-radius: 12px;
        padding: 9px 22px;
        font-size: 13px;
        font-weight: 900;
        cursor: pointer;
        box-shadow: 0 4px 12px rgba(79, 70, 229, 0.28);
      }
      .shp-btn-save:hover { filter: brightness(1.06); }

      /* 底部提示條 */
      .shp-toast {
        position: fixed;
        left: 50%;
        bottom: 72px;
        transform: translateX(-50%) translateY(16px);
        z-index: 930;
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
      .shp-toast.shp-show {
        opacity: 1;
        transform: translateX(-50%) translateY(0);
      }

      @media print {
        #shp-inline-stage, #shp-overlay-root { display: none !important; }
      }
    `;
    document.head.appendChild(style);
  }

  // ==========================================================================
  // 4. 建立獨立浮層容器（Toast ＋ 給司機看視窗 ＋ 快速編輯視窗）
  // ==========================================================================
  function ensureOverlayDom() {
    if (document.getElementById('shp-overlay-root')) return;
    overlayRootEl = document.createElement('div');
    overlayRootEl.id = 'shp-overlay-root';

    toastEl = document.createElement('div');
    toastEl.className = 'shp-toast';

    modalHostEl = document.createElement('div');
    modalHostEl.id = 'shp-modal-host';

    overlayRootEl.appendChild(toastEl);
    overlayRootEl.appendChild(modalHostEl);
    document.body.appendChild(overlayRootEl);

    modalHostEl.addEventListener('click', handleStageOrModalClick);
  }

  function showToast(msg) {
    if (!toastEl) return;
    if (state.toastTimer) clearTimeout(state.toastTimer);
    toastEl.textContent = msg;
    toastEl.classList.add('shp-show');
    state.toastTimer = setTimeout(() => {
      toastEl.classList.remove('shp-show');
    }, 2200);
  }

  function lockScroll() {
    if (state.driverModalIdx !== null || state.editModalIdx !== null) return;
    state.bodyPrevOverflow = document.body.style.overflow;
    state.htmlPrevOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
  }

  function unlockScroll() {
    if (state.driverModalIdx !== null || state.editModalIdx !== null) return;
    document.body.style.overflow = state.bodyPrevOverflow || '';
    document.documentElement.style.overflow = state.htmlPrevOverflow || '';
  }

  // ==========================================================================
  // 5. 定位原生「住宿」區塊並掛載獨立舞台 #shp-inline-stage
  // ==========================================================================
  function findNativeHotelView() {
    const appEl = document.getElementById('app');
    if (!appEl) return null;
    const h2List = appEl.querySelectorAll('h2');
    for (const h2 of h2List) {
      if ((h2.textContent || '').includes('飯店與住宿')) {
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
    let stage = document.getElementById('shp-inline-stage');
    if (!stage) {
      stage = document.createElement('div');
      stage.id = 'shp-inline-stage';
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
        try { state.nativeViewEl.removeAttribute('data-shp-hidden'); } catch (e) {}
      }
      state.nativeViewEl = null;
    }
    const stage = document.getElementById('shp-inline-stage');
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
      try { state.nativeViewEl.removeAttribute('data-shp-hidden'); } catch (e) {}
      state.nativeViewEl = null;
    }
    const stage = document.getElementById('shp-inline-stage');
    if (stage) stage.remove();
  }

  // ==========================================================================
  // 6. 渲染單張精品星級飯店卡片
  // ==========================================================================
  function renderHotelCard(hotel, idx, totalCount) {
    const vm = state.vm;
    const images = Array.isArray(hotel.images) ? hotel.images : [];
    const vouchers = Array.isArray(hotel.bookingImages) ? hotel.bookingImages : [];
    const coverImg = images.length > 0 ? images[0] : '';
    const heroBg = coverImg
      ? `background-image:url('${esc(coverImg)}');`
      : `background:${LUXURY_GRADIENTS[idx % LUXURY_GRADIENTS.length]};`;

    const relDays = typeof vm.calculateRelativeDays === 'function'
      ? vm.calculateRelativeDays(hotel.dateRange)
      : null;
    const stay = splitStayRange(hotel.dateRange);
    const statusBadge = getStayStatusBadge(hotel.dateRange);
    const starNum = Math.min(5, Math.max(1, Number(hotel.stars) || 5));
    const amenities = getActiveAmenities(hotel);
    const mapsUrl = buildHotelMapsUrl(hotel, vm.tripData?.destination);
    const hotelKey = hotel.id || `h_${idx}`;

    // 編輯模式右上角控制按鈕
    const editToolsHtml = vm.isEditor
      ? `
        <div class="shp-hero-right">
          ${totalCount > 1 ? `
            <button type="button" class="shp-icon-btn" data-act="move-up" data-idx="${idx}" ${idx === 0 ? 'disabled' : ''} title="上移">⬆️</button>
            <button type="button" class="shp-icon-btn" data-act="move-down" data-idx="${idx}" ${idx === totalCount - 1 ? 'disabled' : ''} title="下移">⬇️</button>
          ` : ''}
          <button type="button" class="shp-icon-btn" data-act="open-edit" data-idx="${idx}" title="編輯飯店資訊">✏️</button>
          <button type="button" class="shp-icon-btn shp-del" data-act="delete-hotel" data-idx="${idx}" title="刪除住宿">✕</button>
        </div>
      `
      : '';

    // 飯店名稱（若有官網連結則可點擊）
    const titleInner = hotel.nameLink
      ? `<a href="${esc(hotel.nameLink)}" target="_blank" rel="noopener noreferrer" data-stop-hero="1">${esc(hotel.name || '未填寫飯店名稱')} <span style="font-size:13px;opacity:0.85;">↗</span></a>`
      : esc(hotel.name || '未填寫飯店名稱');

    // 右下角相簿張數膠囊
    const photoPillHtml = images.length > 0
      ? `<button type="button" class="shp-photo-pill" data-act="open-gallery-lightbox" data-idx="${idx}" data-stop-hero="1">
          <span>🖼️</span><span>${images.length} 張</span>
        </button>`
      : (vm.isEditor
        ? `<button type="button" class="shp-photo-pill" data-act="open-native-modal" data-modal="gallery" data-idx="${idx}" data-stop-hero="1">
            <span>🖼️</span><span>＋照片</span>
          </button>`
        : '');

    // 房型、訂房代號與訂單連結重點條
    const refStr = String(hotel.bookingRef || '').trim();
    const metaItems = [];
    if (hotel.roomType) {
      metaItems.push(`<span class="shp-room-pill"><span>🛏️</span><span>${esc(hotel.roomType)}</span></span>`);
    }
    if (refStr) {
      metaItems.push(`
        <button type="button" class="shp-ref-btn" data-act="copy" data-text="${esc(refStr)}" data-label="訂房代號 ${esc(refStr)}" title="點擊複製訂房代號">
          <span>🔖 ${esc(refStr)}</span><span style="font-size:10px;">📋</span>
        </button>
      `);
    } else if (vm.isEditor) {
      metaItems.push(`
        <button type="button" class="shp-ref-add-hint" data-act="open-edit" data-idx="${idx}">
          ＋ 補填訂房代號
        </button>
      `);
    }
    if (hotel.bookingLink) {
      metaItems.push(`
        <a href="${esc(hotel.bookingLink)}" target="_blank" rel="noopener noreferrer" class="shp-order-link-pill">
          <span>🔗</span><span>訂單連結</span><span style="font-size:10px;">↗</span>
        </a>
      `);
    }
    const metaStripHtml = metaItems.length > 0
      ? `<div class="shp-meta-strip">${metaItems.join('')}</div>`
      : '';

    // 設施膠囊列
    const amenitiesHtml = amenities.length > 0
      ? `
        <div class="shp-amenities-row">
          ${amenities.map(a => `<span class="shp-am-chip shp-am-${a.tone}"><span>${a.icon}</span><span>${esc(a.text)}</span></span>`).join('')}
        </div>
      `
      : '';

    // 地址與電話實戰行動卡
    const hasContact = Boolean(hotel.address || hotel.phone);
    const contactHtml = hasContact
      ? `
        <div class="shp-contact-box">
          ${hotel.address ? `
            <div class="shp-contact-row">
              <div class="shp-contact-main">📍 ${esc(hotel.address)}</div>
              <button type="button" class="shp-mini-act" data-act="copy" data-text="${esc(hotel.address)}" data-label="飯店地址">📋 複製</button>
            </div>
          ` : ''}
          ${hotel.phone ? `
            <div class="shp-contact-row">
              <div class="shp-contact-main">📞 <a href="tel:${esc(hotel.phone)}" style="color:#1d4ed8;text-decoration:none;font-weight:900;">${esc(hotel.phone)}</a></div>
              <button type="button" class="shp-mini-act" data-act="copy" data-text="${esc(hotel.phone)}" data-label="飯店電話">📋 複製</button>
            </div>
          ` : ''}
        </div>
      `
      : '';

    // 住宿備忘錄（超過 95 字自動摺疊，點擊可展開全文）
    let memoHtml = '';
    const memoStr = String(hotel.memo || '').trim();
    if (memoStr) {
      const isLong = memoStr.length > 95 || memoStr.split('\n').length > 3;
      const isExp = Boolean(state.expandedMemos[hotelKey]);
      const displayMemo = (isLong && !isExp) ? `${memoStr.slice(0, 92)}…` : memoStr;
      memoHtml = `
        <div class="shp-memo-box">
          <div class="shp-memo-head">
            <span class="shp-memo-lbl">📝 住宿備忘錄</span>
            ${isLong ? `<button type="button" class="shp-memo-toggle" data-act="toggle-memo" data-key="${esc(hotelKey)}">${isExp ? '▲ 收合' : '▼ 展開全文'}</button>` : ''}
          </div>
          <div class="shp-memo-text">${nl2br(displayMemo)}</div>
        </div>
      `;
    }

    // 底部三大行動按鈕列（給司機看 / Google Maps / 憑證或相簿）
    const actionBtns = [];
    actionBtns.push(`
      <button type="button" class="shp-act-btn shp-driver-cta" data-act="open-driver" data-idx="${idx}">
        <span>🚕</span><span>給司機看</span>
      </button>
    `);
    if (mapsUrl) {
      actionBtns.push(`
        <a href="${esc(mapsUrl)}" target="_blank" rel="noopener noreferrer" class="shp-act-btn">
          <span>🗺️</span><span>Google Maps</span>
        </a>
      `);
    }
    if (vm.isEditor) {
      actionBtns.push(`
        <button type="button" class="shp-act-btn" data-act="open-native-modal" data-modal="booking" data-idx="${idx}">
          <span>🧾</span><span>憑證${vouchers.length > 0 ? `(${vouchers.length})` : ''}</span>
        </button>
      `);
    } else if (vouchers.length > 0) {
      actionBtns.push(`
        <button type="button" class="shp-act-btn" data-act="open-voucher-lightbox" data-idx="${idx}" data-img-idx="0">
          <span>🧾</span><span>${vouchers.length > 1 ? `憑證(${vouchers.length})` : '訂房憑證'}</span>
        </button>
      `);
    } else if (images.length > 0) {
      actionBtns.push(`
        <button type="button" class="shp-act-btn" data-act="open-gallery-lightbox" data-idx="${idx}">
          <span>🖼️</span><span>飯店相簿</span>
        </button>
      `);
    }

    const actionsHtml = `<div class="shp-actions shp-cols-${actionBtns.length}">${actionBtns.join('')}</div>`;

    // 底部憑證縮圖列：預覽與分享模式徹底隱藏（已由上方「🧾 訂房憑證」按鈕取代），僅編輯模式保留快速預覽
    let bottomVoucherSection = '';
    if (vm.isEditor && vouchers.length > 0) {
      bottomVoucherSection = `
        <div class="shp-perf-divider"><div class="shp-perf-line"></div></div>
        <div class="shp-voucher-strip">
          <div class="shp-voucher-head">
            <span class="shp-voucher-lbl">🧾 已上傳訂房憑證 (${vouchers.length})</span>
          </div>
          <div class="shp-thumb-row">
            ${vouchers.map((src, imgIdx) => `
              <img src="${esc(src)}" class="shp-thumb-img" data-act="open-voucher-lightbox" data-idx="${idx}" data-img-idx="${imgIdx}" alt="訂房憑證" />
            `).join('')}
          </div>
        </div>
      `;
    }

    return `
      <div class="shp-card">
        <!-- 雜誌感全幅封面 -->
        <div class="shp-hero ${images.length > 0 ? 'shp-hero-clickable' : ''}" style="${heroBg}" ${images.length > 0 ? `data-act="hero-gallery" data-idx="${idx}"` : ''}>
          <div class="shp-hero-top">
            <div class="shp-hero-badges">
              ${relDays ? `<span class="shp-glass-pill">📅 ${esc(relDays.text)}</span>` : ''}
              ${stay.nightsLabel ? `<span class="shp-glass-pill">🌙 ${esc(stay.nightsLabel)}</span>` : ''}
              ${statusBadge ? `<span class="shp-glass-pill ${statusBadge.cls}">${esc(statusBadge.text)}</span>` : ''}
            </div>
            ${editToolsHtml}
          </div>

          <div class="shp-hero-bottom">
            <div class="shp-hero-titles">
              <div class="shp-stars-row" aria-label="${starNum}星級">${'★'.repeat(starNum)}</div>
              <h3 class="shp-hotel-name">${titleInner}</h3>
              ${hotel.nameEn ? `<div class="shp-hotel-en">${esc(hotel.nameEn)}</div>` : ''}
            </div>
            ${photoPillHtml}
          </div>
        </div>

        <!-- 精品飯店資訊主體 -->
        <div class="shp-body">
          <!-- Check-in / Check-out 雙軌時間軸 -->
          <div class="shp-stay-grid">
            <div class="shp-stay-col">
              <span class="shp-stay-lbl">CHECK-IN 入住</span>
              <span class="shp-stay-date">${esc(stay.inStr ? formatShortDateWithWeekday(stay.inStr) : '未設日期')}</span>
              <span class="shp-stay-time">${esc(hotel.checkInTime || '15:00')}</span>
            </div>

            <div class="shp-stay-mid">
              <span class="shp-nights-pill">${esc(stay.nightsLabel || '入住期間')}</span>
            </div>

            <div class="shp-stay-col shp-right">
              <span class="shp-stay-lbl">CHECK-OUT 退房</span>
              <span class="shp-stay-date">${esc(stay.outStr ? formatShortDateWithWeekday(stay.outStr) : '未設日期')}</span>
              <span class="shp-stay-time">${esc(hotel.checkOutTime || '11:00')}</span>
            </div>
          </div>

          ${metaStripHtml}
          ${amenitiesHtml}
          ${contactHtml}
          ${memoHtml}
          ${actionsHtml}
        </div>

        ${bottomVoucherSection}
      </div>
    `;
  }

  // ==========================================================================
  // 7. 渲染住宿主舞台（多飯店快篩 ＋ 乾淨預覽 ＋ 編輯零衝突）
  // ==========================================================================
  function renderHotelStageNow(retryCount = 0) {
    const vm = state.vm;
    if (!vm || vm.appState !== 'TRIP' || vm.currentView !== '住宿') {
      cleanupInlineStage();
      return;
    }

    const nativeViewEl = findNativeHotelView();
    if (!nativeViewEl) {
      if (retryCount < 10) {
        requestAnimationFrame(() => renderHotelStageNow(retryCount + 1));
      }
      return;
    }
    state.nativeViewEl = nativeViewEl;
    const stage = ensureInlineStage(nativeViewEl);

    const hotels = Array.isArray(vm.tripData?.accommodations) ? vm.tripData.accommodations : [];
    const effectiveProMode = vm.isEditor ? state.proMode : true;

    // 僅限編輯者手動切換暫看原始卡片
    if (vm.isEditor && !effectiveProMode) {
      nativeViewEl.removeAttribute('data-shp-hidden');
      setStageHtml(stage, `
        <div class="shp-mode-banner">
          <div class="shp-mode-banner-text">
            📋 目前暫時顯示原始住宿卡片（預覽與分享連結只會呈現精品飯店卡）
          </div>
          <button type="button" class="shp-mode-banner-btn" data-act="mode-pro">✨ 返回精品卡片</button>
        </div>
      `);
      return;
    }
    state.nativeViewEl = nativeViewEl;
    const stage = ensureInlineStage(nativeViewEl);

    const hotels = Array.isArray(vm.tripData?.accommodations) ? vm.tripData.accommodations : [];
    const effectiveProMode = vm.isEditor ? state.proMode : true;

    // 僅限編輯者手動切換暫看原始卡片
    if (vm.isEditor && !effectiveProMode) {
      nativeViewEl.removeAttribute('data-shp-hidden');
      stage.innerHTML = `
        <div class="shp-mode-banner">
          <div class="shp-mode-banner-text">
            📋 目前暫時顯示原始住宿卡片（預覽與分享連結只會呈現精品飯店卡）
          </div>
          <button type="button" class="shp-mode-banner-btn" data-act="mode-pro">✨ 返回精品卡片</button>
        </div>
      `;
      return;
    }

    // 隱藏原生重複區塊，呈現精品飯店舞台
    nativeViewEl.setAttribute('data-shp-hidden', '1');

    // 計算總共住宿晚數
    let totalNights = 0;
    hotels.forEach(h => {
      const s = splitStayRange(h.dateRange);
      if (s.nights > 0) totalNights += s.nights;
    });

    // 若篩選索引已超出範圍，重置為 ALL
    if (state.activeFilterIdx !== 'ALL' && (state.activeFilterIdx < 0 || state.activeFilterIdx >= hotels.length)) {
      state.activeFilterIdx = 'ALL';
    }

    // 多飯店快速篩選列（2 間以上自動顯示，方便 13 天長旅程秒切換）
    const filterBarHtml = hotels.length >= 2
      ? `
        <div class="shp-filter-bar">
          <button type="button" class="shp-filter-pill ${state.activeFilterIdx === 'ALL' ? 'shp-active' : ''}" data-act="filter" data-filter="ALL">
            🏨 全部 (${hotels.length})
          </button>
          ${hotels.map((h, i) => {
            const rel = typeof vm.calculateRelativeDays === 'function' ? vm.calculateRelativeDays(h.dateRange) : null;
            const shortName = (h.name || h.nameEn || `飯店 ${i + 1}`).trim();
            const clipped = shortName.length > 11 ? `${shortName.slice(0, 10)}…` : shortName;
            const prefix = rel ? `D${rel.start} ` : `${i + 1}. `;
            return `
              <button type="button" class="shp-filter-pill ${state.activeFilterIdx === i ? 'shp-active' : ''}" data-act="filter" data-filter="${i}">
                ${esc(prefix + clipped)}
              </button>
            `;
          }).join('')}
        </div>
      `
      : '';

    const visibleHotels = hotels
      .map((hotel, origIdx) => ({ hotel, origIdx }))
      .filter(({ origIdx }) => state.activeFilterIdx === 'ALL' || state.activeFilterIdx === origIdx);

    const cardsHtml = hotels.length === 0
      ? `
        <div class="shp-empty">
          <div style="font-size:40px;margin-bottom:8px;">🏨</div>
          <div style="font-size:14px;font-weight:800;color:#64748b;margin-bottom:14px;">尚未新增任何飯店與住宿資訊</div>
          ${vm.isEditor ? `<button type="button" class="shp-add-btn" data-act="add-hotel">＋ 新增第一間飯店</button>` : ''}
        </div>
      `
      : `<div class="shp-card-list">${visibleHotels.map(({ hotel, origIdx }) => renderHotelCard(hotel, origIdx, hotels.length)).join('')}</div>`;

    const settingsPanelHtml = (vm.isEditor && state.settingsOpen)
      ? `
        <div class="shp-settings-panel">
          <span class="shp-settings-note">預覽與親友分享連結一律僅呈現精品飯店卡片</span>
          <button type="button" class="shp-raw-link" data-act="mode-raw">暫時檢視原始卡片</button>
        </div>
      `
      : '';

    // 頂部操作列（親友預覽完全乾淨）
    const topActionsHtml = vm.isEditor
      ? `
        <div class="shp-top-actions">
          <button type="button" class="shp-opt-btn ${state.settingsOpen ? 'shp-opt-on' : ''}" data-act="toggle-settings" title="版面選項">
            <span>⚙️</span><span class="shp-desktop-only">選項</span>
          </button>
          <button type="button" class="shp-add-btn" data-act="add-hotel">
            <span>＋</span><span class="shp-desktop-only">新增住宿</span><span class="shp-mobile-only">新增</span>
          </button>
        </div>
      `
      : '';

    const subtitleText = hotels.length > 0
      ? `共 ${hotels.length} 間住宿${totalNights > 0 ? ` · 合計 ${totalNights} 晚` : ''}`
      : '';

    setStageHtml(stage, `
      <div class="shp-topbar">
        <div class="shp-title-wrap">
          <h2 class="shp-title">🏨 飯店與住宿</h2>
          ${subtitleText ? `<div class="shp-subtitle">${esc(subtitleText)}</div>` : ''}
        </div>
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
      renderHotelStageNow(0);
      if (state.driverModalIdx !== null) renderDriverModal();
      return;
    }
    if (state.microQueued) return;
    state.microQueued = true;
    Promise.resolve().then(() => {
      state.microQueued = false;
      renderHotelStageNow(0);
      if (state.driverModalIdx !== null) renderDriverModal();
    });
  }

  function scheduleRender() {
    if (state.renderTimer) clearTimeout(state.renderTimer);
    state.renderTimer = setTimeout(() => {
      renderHotelStageNow(0);
      if (state.driverModalIdx !== null) renderDriverModal();
    }, 30);
  }

  // ==========================================================================
  // 8. 全螢幕「🚕 給司機看 / 櫃檯報到卡」Modal
  // ==========================================================================
  function openDriverModal(idx) {
    const list = state.vm?.tripData?.accommodations || [];
    if (idx < 0 || idx >= list.length) return;
    lockScroll();
    state.editModalIdx = null;
    state.driverModalIdx = idx;
    renderDriverModal();
  }

  function closeAllModals() {
    if (state.driverModalIdx === null && state.editModalIdx === null) return;
    state.driverModalIdx = null;
    state.editModalIdx = null;
    if (modalHostEl) modalHostEl.innerHTML = '';
    unlockScroll();
  }

  function renderDriverModal() {
    if (!modalHostEl || state.driverModalIdx === null) return;
    const list = state.vm?.tripData?.accommodations || [];
    const idx = state.driverModalIdx;
    const h = list[idx];
    if (!h) {
      closeAllModals();
      return;
    }

    const total = list.length;
    const stay = splitStayRange(h.dateRange);
    const vouchers = Array.isArray(h.bookingImages) ? h.bookingImages : [];
    const refStr = String(h.bookingRef || '').trim();

    modalHostEl.innerHTML = `
      <div class="shp-backdrop" data-act="close-backdrop">
        <div class="shp-modal-shell">
          <div class="shp-modal-top">
            <span class="shp-modal-tag">🚕 給司機看 / 櫃檯報到出示卡</span>
            <button type="button" class="shp-modal-close" data-act="close-modal">✕</button>
          </div>

          <div class="shp-driver-card">
            <div class="shp-driver-head">
              <div class="shp-driver-prompt">PLEASE TAKE ME TO THIS HOTEL · このホテルまでお願いします</div>
              <div class="shp-driver-hname">${esc(h.name || '未填寫飯店名稱')}</div>
              ${h.nameEn ? `<div class="shp-driver-hen">${esc(h.nameEn)}</div>` : ''}
            </div>

            <div class="shp-driver-body">
              <!-- 超大字地址 -->
              <div class="shp-driver-block">
                <div class="shp-driver-blbl">
                  <span>📍 飯店地址 ADDRESS</span>
                  ${h.address ? `<button type="button" class="shp-mini-act" data-act="copy" data-text="${esc(h.address)}" data-label="飯店地址">📋 複製</button>` : ''}
                </div>
                <div class="shp-driver-bigval">${h.address ? nl2br(h.address) : '尚未填寫飯店地址'}</div>
              </div>

              <!-- 超大字電話（日本自駕車機輸入電話導航神器） -->
              <div class="shp-driver-block">
                <div class="shp-driver-blbl">
                  <span>📞 飯店電話 PHONE</span>
                  ${h.phone ? `<button type="button" class="shp-mini-act" data-act="copy" data-text="${esc(h.phone)}" data-label="飯店電話">📋 複製</button>` : ''}
                </div>
                ${h.phone
                  ? `<a href="tel:${esc(h.phone)}" class="shp-driver-tel">${esc(h.phone)}</a>
                     <div class="shp-driver-tip">🚗 日本自駕車機導航可直接輸入此電話號碼搜尋</div>`
                  : `<div class="shp-driver-bigval" style="color:#94a3b8;font-size:15px;">尚未填寫飯店電話</div>`
                }
              </div>

              <!-- 訂房代號（櫃檯報到用） -->
              ${refStr ? `
                <div class="shp-driver-block" style="background:#eff6ff;border-color:#93c5fd;">
                  <div class="shp-driver-blbl">
                    <span style="color:#1d4ed8;">🔖 訂房確認代號 BOOKING REF</span>
                    <button type="button" class="shp-mini-act" data-act="copy" data-text="${esc(refStr)}" data-label="訂房代號">📋 複製</button>
                  </div>
                  <div class="shp-driver-bigval" style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:#1e3a8a;font-size:21px;">${esc(refStr)}</div>
                </div>
              ` : ''}

              <!-- 入住退房摘要 -->
              <div class="shp-driver-stay">
                <div class="shp-driver-stay-cell">
                  <div style="font-size:10px;font-weight:900;color:#4f46e5;">CHECK-IN 入住</div>
                  <div style="font-size:14px;font-weight:900;color:#0f172a;margin-top:3px;">${esc(stay.inStr ? formatShortDateWithWeekday(stay.inStr) : '--/--')}</div>
                  <div style="font-size:12px;font-weight:800;color:#475569;">${esc(h.checkInTime || '15:00')}</div>
                </div>
                <div class="shp-driver-stay-cell">
                  <div style="font-size:10px;font-weight:900;color:#4f46e5;">CHECK-OUT 退房</div>
                  <div style="font-size:14px;font-weight:900;color:#0f172a;margin-top:3px;">${esc(stay.outStr ? formatShortDateWithWeekday(stay.outStr) : '--/--')}</div>
                  <div style="font-size:12px;font-weight:800;color:#475569;">${esc(h.checkOutTime || '11:00')}</div>
                </div>
              </div>

              <!-- 訂房憑證快速放大 -->
              ${(vouchers.length > 0 || h.bookingLink) ? `
                <div>
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:7px;">
                    <span style="font-size:11px;font-weight:900;color:#64748b;">🧾 訂房憑證${vouchers.length > 0 ? '（點擊全螢幕放大）' : ''}</span>
                    ${h.bookingLink ? `<a href="${esc(h.bookingLink)}" target="_blank" rel="noopener noreferrer" class="shp-link-chip">🔗 開啟訂單連結 ↗</a>` : ''}
                  </div>
                  ${vouchers.length > 0 ? `
                    <div class="shp-thumb-row">
                      ${vouchers.map((src, imgIdx) => `
                        <img src="${esc(src)}" class="shp-thumb-img" style="height:82px;" data-act="open-voucher-lightbox" data-idx="${idx}" data-img-idx="${imgIdx}" alt="訂房憑證" />
                      `).join('')}
                    </div>
                  ` : ''}
                </div>
              ` : ''}
            </div>
          </div>

          ${total > 1 ? `
            <div class="shp-modal-nav">
              <button type="button" class="shp-nav-btn" data-act="driver-prev" ${idx <= 0 ? 'disabled' : ''}>◀ 上一間</button>
              <span class="shp-nav-counter">第 ${idx + 1} / ${total} 間飯店</span>
              <button type="button" class="shp-nav-btn" data-act="driver-next" ${idx >= total - 1 ? 'disabled' : ''}>下一間 ▶</button>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // 9. 精品快速編輯視窗（即時雙向同步 Vue 資料，並補齊 🔖 訂房代號輸入框）
  // ==========================================================================
  function openEditModal(idx) {
    const vm = state.vm;
    const list = vm?.tripData?.accommodations || [];
    if (!vm?.isEditor || idx < 0 || idx >= list.length) return;
    ensureHotelDefaults(list[idx]);
    lockScroll();
    state.driverModalIdx = null;
    state.editModalIdx = idx;
    renderEditModal();
  }

  function renderEditModal() {
    if (!modalHostEl || state.editModalIdx === null) return;
    const vm = state.vm;
    const idx = state.editModalIdx;
    const h = vm?.tripData?.accommodations?.[idx];
    if (!h) {
      closeAllModals();
      return;
    }
    ensureHotelDefaults(h);
    const am = h.amenities;

    modalHostEl.innerHTML = `
      <div class="shp-backdrop shp-edit-layer" data-act="close-backdrop">
        <div class="shp-edit-card">
          <div class="shp-edit-head">
            <h3 class="shp-edit-title">✏️ 編輯飯店與住宿資訊</h3>
            <button type="button" class="shp-modal-close" data-act="close-modal">✕</button>
          </div>

          <div class="shp-edit-body" id="shp-edit-form">
            <!-- 基本資料 -->
            <div class="shp-form-box">
              <div class="shp-form-sec-title">🏨 飯店基本資料</div>
              <div class="shp-field">
                <label>飯店名稱</label>
                <input type="text" class="shp-input" data-bind="name" value="${esc(h.name || '')}" placeholder="例：仙台西口大和魯內 PREMIER 飯店" />
              </div>
              <div class="shp-field">
                <label>英文 / 當地飯店名稱（給司機看或填入境卡用）</label>
                <input type="text" class="shp-input" data-bind="nameEn" value="${esc(h.nameEn || '')}" placeholder="例：Daiwa Roynet Hotel Sendai-nishiguchi PREMIER" />
              </div>
              <div class="shp-field-grid-2">
                <div class="shp-field">
                  <label>⭐ 星級</label>
                  <select class="shp-select" data-bind="stars">
                    <option value="5" ${String(h.stars || '5') === '5' ? 'selected' : ''}>⭐⭐⭐⭐⭐ (5星)</option>
                    <option value="4" ${String(h.stars) === '4' ? 'selected' : ''}>⭐⭐⭐⭐ (4星)</option>
                    <option value="3" ${String(h.stars) === '3' ? 'selected' : ''}>⭐⭐⭐ (3星)</option>
                    <option value="2" ${String(h.stars) === '2' ? 'selected' : ''}>⭐⭐ (2星)</option>
                    <option value="1" ${String(h.stars) === '1' ? 'selected' : ''}>⭐ (1星)</option>
                  </select>
                </div>
                <div class="shp-field">
                  <label>🔖 訂房確認代號 (Booking Ref)</label>
                  <input type="text" class="shp-input" data-bind="bookingRef" value="${esc(h.bookingRef || '')}" placeholder="例：AG12345678" style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;" />
                </div>
              </div>
              <div class="shp-field">
                <label>🛏️ 房型</label>
                <input type="text" class="shp-input" data-bind="roomType" value="${esc(h.roomType || '')}" placeholder="例：豪華雙床房（禁菸）" />
              </div>
              <div class="shp-field">
                <label>🔗 飯店官網連結（選填）</label>
                <input type="text" class="shp-input" data-bind="nameLink" value="${esc(h.nameLink || '')}" placeholder="https://..." />
              </div>
            </div>

            <!-- 入住期間與時間 -->
            <div class="shp-form-box">
              <div class="shp-form-sec-title">📅 入住日期與 Check-in / out</div>
              <div class="shp-field">
                <label>入住期間（點擊選擇起訖日）</label>
                <input type="text" id="shp-edit-daterange" class="shp-input" data-bind="dateRange" value="${esc(h.dateRange || '')}" placeholder="例：2026/05/01 至 2026/05/03" />
              </div>
              <div class="shp-field-grid-2">
                <div class="shp-field">
                  <label>Check-in 時間</label>
                  <input type="text" id="shp-edit-checkin" class="shp-input" data-bind="checkInTime" value="${esc(h.checkInTime || '15:00')}" placeholder="15:00" />
                </div>
                <div class="shp-field">
                  <label>Check-out 時間</label>
                  <input type="text" id="shp-edit-checkout" class="shp-input" data-bind="checkOutTime" value="${esc(h.checkOutTime || '11:00')}" placeholder="11:00" />
                </div>
              </div>
            </div>

            <!-- 位置與聯絡 -->
            <div class="shp-form-box">
              <div class="shp-form-sec-title">📍 位置與聯絡方式</div>
              <div class="shp-field">
                <label>完整地址</label>
                <input type="text" class="shp-input" data-bind="address" value="${esc(h.address || '')}" placeholder="輸入飯店完整地址" />
              </div>
              <div class="shp-field-grid-2">
                <div class="shp-field">
                  <label>聯絡電話</label>
                  <input type="text" class="shp-input" data-bind="phone" value="${esc(h.phone || '')}" placeholder="例：+81-22-217-7255" />
                </div>
                <div class="shp-field">
                  <label>Google Maps 連結（選填）</label>
                  <input type="text" class="shp-input" data-bind="addressLink" value="${esc(h.addressLink || '')}" placeholder="空白將自動用地址導航" />
                </div>
              </div>
              <div class="shp-field">
                <label>🧾 訂房網訂單網址（選填）</label>
                <input type="text" class="shp-input" data-bind="bookingLink" value="${esc(h.bookingLink || '')}" placeholder="Agoda / Booking 訂單網址..." />
              </div>
            </div>

            <!-- 設施與服務 -->
            <div class="shp-form-box">
              <div class="shp-form-sec-title">✨ 設施與服務</div>
              <div class="shp-am-edit-grid">
                <div class="shp-am-edit-item">
                  <label class="shp-am-check">
                    <input type="checkbox" data-bind-am="breakfast" ${am.breakfast ? 'checked' : ''} />
                    <span>☕ 包含早餐</span>
                  </label>
                  <input type="text" class="shp-input" data-bind-am="breakfastInfo" value="${esc(am.breakfastInfo || '')}" placeholder="備註 (如 07:00-10:00)" style="padding:5px 8px;font-size:12px;" />
                </div>
                <div class="shp-am-edit-item">
                  <label class="shp-am-check">
                    <input type="checkbox" data-bind-am="hasParking" ${am.hasParking ? 'checked' : ''} />
                    <span>🅿️ 停車資訊</span>
                  </label>
                  <input type="text" class="shp-input" data-bind-am="parkingInfo" value="${esc(am.parkingInfo || '')}" placeholder="備註 (空白為免費停車)" style="padding:5px 8px;font-size:12px;" />
                </div>
                <div class="shp-am-edit-item">
                  <label class="shp-am-check">
                    <input type="checkbox" data-bind-am="wifi" ${am.wifi ? 'checked' : ''} />
                    <span>📶 免費 WiFi</span>
                  </label>
                </div>
                <div class="shp-am-edit-item">
                  <label class="shp-am-check">
                    <input type="checkbox" data-bind-am="luggage" ${am.luggage ? 'checked' : ''} />
                    <span>🧳 可寄放行李</span>
                  </label>
                </div>
              </div>
            </div>

            <!-- 備忘錄與照片管理 -->
            <div class="shp-form-box">
              <div class="shp-form-sec-title">📝 住宿備忘錄 ＆ 圖片管理</div>
              <div class="shp-field">
                <textarea class="shp-textarea" data-bind="memo" placeholder="輸入入住須知、溫泉開放時間、周邊超商、接駁車資訊...">${esc(h.memo || '')}</textarea>
              </div>
              <div class="shp-media-btn-row">
                <button type="button" class="shp-media-btn" data-act="open-native-modal" data-modal="gallery" data-idx="${idx}">
                  <span>🖼️</span><span>管理飯店相簿 (${h.images.length})</span>
                </button>
                <button type="button" class="shp-media-btn" data-act="open-native-modal" data-modal="booking" data-idx="${idx}">
                  <span>🧾</span><span>管理訂房憑證 (${h.bookingImages.length})</span>
                </button>
              </div>
            </div>
          </div>

          <div class="shp-edit-foot">
            <button type="button" class="shp-btn-save" data-act="close-modal">💾 完成編輯</button>
          </div>
        </div>
      </div>
    `;

    // 綁定即時雙向同步至 Vue 資料（會自動觸發 Firebase 雲端存檔與 Undo 記錄）
    const formEl = document.getElementById('shp-edit-form');
    if (formEl) {
      const syncField = (e) => {
        const target = e.target;
        const hotel = state.vm?.tripData?.accommodations?.[idx];
        if (!hotel) return;
        ensureHotelDefaults(hotel);

        const field = target.getAttribute('data-bind');
        if (field) {
          hotel[field] = target.value;
          scheduleRender();
          return;
        }
        const amField = target.getAttribute('data-bind-am');
        if (amField) {
          hotel.amenities[amField] = target.type === 'checkbox' ? target.checked : target.value;
          scheduleRender();
        }
      };
      formEl.addEventListener('input', syncField);
      formEl.addEventListener('change', syncField);
    }

    // 掛載主程式已載入的 Flatpickr 日期區間與時間選擇器
    try {
      if (typeof window.flatpickr === 'function') {
        const rangeEl = document.getElementById('shp-edit-daterange');
        const ciEl = document.getElementById('shp-edit-checkin');
        const coEl = document.getElementById('shp-edit-checkout');
        if (rangeEl) {
          window.flatpickr(rangeEl, {
            mode: 'range',
            dateFormat: 'Y/m/d',
            disableMobile: 'true',
            appendTo: document.body,
            locale: { rangeSeparator: ' 至 ' },
            onChange: (_, dateStr) => {
              const hotel = state.vm?.tripData?.accommodations?.[idx];
              if (hotel && dateStr) {
                hotel.dateRange = dateStr;
                scheduleRender();
              }
            }
          });
        }
        if (ciEl) {
          window.flatpickr(ciEl, {
            enableTime: true,
            noCalendar: true,
            dateFormat: 'H:i',
            time_24hr: true,
            disableMobile: 'true',
            appendTo: document.body,
            onChange: (_, timeStr) => {
              const hotel = state.vm?.tripData?.accommodations?.[idx];
              if (hotel && timeStr) {
                hotel.checkInTime = timeStr;
                scheduleRender();
              }
            }
          });
        }
        if (coEl) {
          window.flatpickr(coEl, {
            enableTime: true,
            noCalendar: true,
            dateFormat: 'H:i',
            time_24hr: true,
            disableMobile: 'true',
            appendTo: document.body,
            onChange: (_, timeStr) => {
              const hotel = state.vm?.tripData?.accommodations?.[idx];
              if (hotel && timeStr) {
                hotel.checkOutTime = timeStr;
                scheduleRender();
              }
            }
          });
        }
      }
    } catch (e) {}
  }

  // ==========================================================================
  // 10. 統一事件委派處理器
  // ==========================================================================
  function handleStageOrModalClick(e) {
    const vm = state.vm;
    if (!vm) return;

    // 點擊背景關閉彈窗
    if (e.target && e.target.getAttribute && e.target.getAttribute('data-act') === 'close-backdrop') {
      closeAllModals();
      return;
    }

    const el = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!el) return;
    const act = el.getAttribute('data-act');
    if (act === 'close-backdrop') return;

    // 防止 Hero 上方的按鈕冒泡觸發 Hero 點圖
    if (act === 'hero-gallery' && e.target.closest('[data-stop-hero], button, a')) {
      return;
    }

    const list = vm.tripData?.accommodations || [];
    const idx = Number(el.getAttribute('data-idx'));

    if (act === 'mode-pro') {
      state.proMode = true;
      state.settingsOpen = false;
      renderHotelStageNow();
    } else if (act === 'mode-raw') {
      if (vm.isEditor) {
        state.proMode = false;
        state.settingsOpen = false;
        renderHotelStageNow();
      }
    } else if (act === 'toggle-settings') {
      state.settingsOpen = !state.settingsOpen;
      renderHotelStageNow();
    } else if (act === 'filter') {
      const f = el.getAttribute('data-filter');
      state.activeFilterIdx = f === 'ALL' ? 'ALL' : Number(f);
      renderHotelStageNow();
    } else if (act === 'add-hotel') {
      if (vm.isEditor && typeof vm.addAccommodation === 'function') {
        vm.addAccommodation();
        state.activeFilterIdx = 'ALL';
        const newIdx = (vm.tripData?.accommodations?.length || 1) - 1;
        scheduleRender();
        setTimeout(() => openEditModal(newIdx), 60);
      }
    } else if (act === 'open-edit') {
      e.stopPropagation();
      openEditModal(idx);
    } else if (act === 'move-up') {
      e.stopPropagation();
      if (vm.isEditor && typeof vm.moveAccommodationUp === 'function') {
        vm.moveAccommodationUp(idx);
        scheduleRender();
      }
    } else if (act === 'move-down') {
      e.stopPropagation();
      if (vm.isEditor && typeof vm.moveAccommodationDown === 'function') {
        vm.moveAccommodationDown(idx);
        scheduleRender();
      }
    } else if (act === 'delete-hotel') {
      e.stopPropagation();
      if (vm.isEditor && typeof vm.removeAccommodation === 'function') {
        const label = list[idx]?.name || list[idx]?.nameEn || '此飯店住宿';
        if (typeof vm.customConfirm === 'function') {
          vm.customConfirm(`確定要刪除「${label}」嗎？`, () => {
            vm.removeAccommodation(idx);
            scheduleRender();
          });
        } else {
          vm.removeAccommodation(idx);
          scheduleRender();
        }
      }
    } else if (act === 'copy') {
      e.stopPropagation();
      const text = el.getAttribute('data-text') || '';
      const label = el.getAttribute('data-label') || '文字';
      copyText(text).then(ok => {
        if (ok) showToast(`✅ 已複製 ${label}`);
      });
    } else if (act === 'toggle-memo') {
      const key = el.getAttribute('data-key');
      if (key) {
        state.expandedMemos[key] = !state.expandedMemos[key];
        renderHotelStageNow();
      }
    } else if (act === 'open-driver') {
      openDriverModal(idx);
    } else if (act === 'driver-prev') {
      if (state.driverModalIdx > 0) openDriverModal(state.driverModalIdx - 1);
    } else if (act === 'driver-next') {
      if (state.driverModalIdx < list.length - 1) openDriverModal(state.driverModalIdx + 1);
    } else if (act === 'close-modal') {
      closeAllModals();
      scheduleRender();
    } else if (act === 'hero-gallery' || act === 'open-gallery-lightbox') {
      e.stopPropagation();
      const imgs = list[idx]?.images;
      if (Array.isArray(imgs) && imgs.length > 0) {
        vm.activeImage = { list: imgs, index: 0 };
      }
    } else if (act === 'open-voucher-lightbox') {
      e.stopPropagation();
      const imgIdx = Number(el.getAttribute('data-img-idx')) || 0;
      const imgs = list[idx]?.bookingImages;
      if (Array.isArray(imgs) && imgs.length > 0) {
        vm.activeImage = { list: imgs, index: imgIdx };
      }
    } else if (act === 'open-native-modal') {
      e.stopPropagation();
      const mType = el.getAttribute('data-modal');
      if (mType && typeof vm.openAccModal === 'function') {
        vm.openAccModal(mType, idx);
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
      if (e.key === 'Escape' && (state.driverModalIdx !== null || state.editModalIdx !== null)) {
        // 若原生大圖或原生傳圖視窗正開啟，先交給主程式處理
        if (vm.activeImage || vm.activeAccModalType) return;
        closeAllModals();
      }
    });

    if (typeof vm.$watch === 'function') {
      vm.$watch(() => vm.appState, () => scheduleRender(true), { flush: 'post' });
      vm.$watch(() => vm.currentView, (view) => {
        if (view !== '住宿') closeAllModals();
        scheduleRender(true);
      }, { flush: 'post' });
      vm.$watch(() => vm.isEditor, (editing) => {
        if (!editing) {
          state.proMode = true;
          state.settingsOpen = false;
          if (state.editModalIdx !== null) closeAllModals();
        }
        scheduleRender(true);
      }, { flush: 'post' });
      vm.$watch(() => vm.tripData?.accommodations, () => scheduleRender(false), { deep: true, flush: 'post' });
      vm.$watch(() => vm.tripData?.startDate, () => scheduleRender(false), { flush: 'post' });
      // 當關閉原版傳圖視窗後，同步更新快速編輯視窗上的照片數量
      vm.$watch(() => vm.activeAccModalType, (newVal) => {
        if (!newVal && state.editModalIdx !== null) {
          renderEditModal();
        }
      }, { flush: 'post' });
    } else {
      setInterval(() => {
        if (vm.appState === 'TRIP' && vm.currentView === '住宿') {
          renderHotelStageNow();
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
        scheduleRender();
      });
      vm.$watch(() => vm.tripData?.accommodations, () => scheduleRender(), { deep: true });
      vm.$watch(() => vm.tripData?.startDate, () => scheduleRender());
      // 當關閉原版傳圖視窗後，同步更新快速編輯視窗上的照片數量
      vm.$watch(() => vm.activeAccModalType, (newVal) => {
        if (!newVal && state.editModalIdx !== null) {
          renderEditModal();
        }
      });
    } else {
      setInterval(() => {
        if (vm.appState === 'TRIP' && vm.currentView === '住宿') {
          renderHotelStageNow();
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
