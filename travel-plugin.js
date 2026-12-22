/**
 * ============================================================================
 * 智慧旅遊計畫 - 非侵入式全能外掛套件 (travel-plugin.js)
 * 架構：IIFE + Vue 3 Instance Safe Hooking + Isolated DOM Injection
 * 特點：完全不修改 index.html 主程式，所有 UI 渲染於 #app 外部獨立節點，零衝突、可隨時熱插拔
 *
 * 內含 6 大模組：
 *   1. ↩️ 上一步 / ↪️ 下一步 (Undo / Redo 歷史時光機，支援 Ctrl+Z / Ctrl+Y)
 *   2. 🛡️ 誤刪即時急救條 (偵測到任何項目減少時，底部跳出 6 秒快速復原提示)
 *   3. 🔍 全行程關鍵字搜尋 (搜遍行程/備忘錄/雨天備案/住宿/航班/交通/購物/行李/花費並一鍵跳轉)
 *   4. 💱 隨手匯率＆退稅計算機 (沿用系統即時匯率、支援免稅 10%/8%、折扣與多人分攤)
 *   5. 📋 重要資訊一鍵速抄卡 (彙整飯店中英文名/地址/電話、訂位代號、入境資訊，一鍵複製)
 *   6. ⬆️ 一鍵回頂部浮動按鈕 (自動避開右下角新增花費按鈕)
 * ============================================================================
 */
(function () {
  'use strict';

  // 防止重複載入
  if (window.__SMART_TRAVEL_PLUGIN_LOADED__) return;
  window.__SMART_TRAVEL_PLUGIN_LOADED__ = true;

  // ==========================================================================
  // 1. 全域狀態與設定
  // ==========================================================================
  const MAX_HISTORY = 40;

  const state = {
    vm: null,
    unwatchTrip: null,
    unwatchApp: null,
    // Undo / Redo 歷史堆疊
    undoStack: [],
    redoStack: [],
    lastSnapshotStr: null,
    lastCleanHash: null,
    lastCounts: null,
    activeTripKey: null,
    isRestoring: false,
    recordTimer: null,
    // UI 狀態
    activeModal: null, // null | 'search' | 'calc' | 'copy'
    toastTimer: null,
    scrollLocked: false,
    prevBodyOverflow: '',
    prevHtmlOverflow: '',
    searchFilter: 'ALL',
    // 計算機狀態
    calcCurrency: 'JPY',
    calcCustomRate: null,
    calcAmount: '',
    calcTaxMode: 'none', // 'none' | 'tax10' | 'tax8' | 'disc95' | 'disc90'
    calcSplit: 1
  };

  // ==========================================================================
  // 2. 工具函式 (安全存取 Vue 實例、剪貼簿、防 XSS、資料雜湊)
  // ==========================================================================

  /**
   * 非侵入式取得 #app 上的 Vue 3 根元件 Proxy 實例
   */
  function getVueVM() {
    try {
      const el = document.getElementById('app');
      if (!el) return null;
      if (el._vnode && el._vnode.component && el._vnode.component.proxy) {
        return el._vnode.component.proxy;
      }
      if (el.__vue_app__ && el.__vue_app__._instance) {
        return el.__vue_app__._instance.proxy || el.__vue_app__._instance.setupState;
      }
      if (el.__vue_app__ && el.__vue_app__._container && el.__vue_app__._container._vnode?.component?.proxy) {
        return el.__vue_app__._container._vnode.component.proxy;
      }
    } catch (e) {
      // 尚未掛載完成時靜默忽略
    }
    return null;
  }

  /**
   * HTML 字元跳脫，防止 XSS
   */
  function esc(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * 跨環境安全複製文字（相容 iFrame 與手機瀏覽器）
   */
  function copyTextSafe(text, label) {
    if (!text) return;
    const str = String(text).trim();
    if (!str) return;

    let copied = false;
    try {
      const ta = document.createElement('textarea');
      ta.value = str;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, str.length);
      copied = document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (e) {
      copied = false;
    }

    if (!copied && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(str).then(() => {
        showToast(`✅ 已複製${label ? '「' + label + '」' : ''}`, { duration: 2200 });
      }).catch(() => {
        showToast('❌ 複製失敗，請手動選取文字', { duration: 2500 });
      });
      return;
    }

    if (copied) {
      showToast(`✅ 已複製${label ? '「' + label + '」' : ''}`, { duration: 2200 });
    } else {
      showToast('❌ 複製失敗，請手動選取文字', { duration: 2500 });
    }
  }

  /**
   * 去除純 UI 展開/鎖定暫存欄位，取得純內容雜湊字串
   * 避免點開齒輪選單或展開收合時誤觸歷史記錄
   */
  const VOLATILE_KEYS = new Set([
    'showMenu', 'showSummary', 'showBackups', 'showPax', 'showSteps',
    'isLocked', 'tempImageUrl', 'tempBookingImageUrl', 'tempQrUrl',
    'editLink', 'editMap', 'editMemo', 'editOperatingHours',
    'editBookedInfo', 'editTickets', 'editBookingLink'
  ]);

  function getCleanDataHash(obj) {
    try {
      return JSON.stringify(obj, (key, val) => {
        if (VOLATILE_KEYS.has(key)) return undefined;
        return val;
      });
    } catch (e) {
      return '';
    }
  }

  /**
   * 計算各模組資料筆數，用於精準偵測「誤刪」事件
   */
  function getDataCounts(data) {
    if (!data || typeof data !== 'object') return null;
    const itineraryItems = Array.isArray(data.itinerary)
      ? data.itinerary.reduce((s, d) => s + (Array.isArray(d.items) ? d.items.length : 0), 0)
      : 0;
    const backups = Array.isArray(data.itinerary)
      ? data.itinerary.reduce((s, d) => s + (Array.isArray(d.backups) ? d.backups.length : 0), 0)
      : 0;
    const luggageItems = Array.isArray(data.luggage)
      ? data.luggage.reduce((s, c) => s + (Array.isArray(c.items) ? c.items.length : 0), 0)
      : 0;

    return {
      itineraryItems,
      backups,
      flights: Array.isArray(data.flights) ? data.flights.length : 0,
      transports: Array.isArray(data.transports) ? data.transports.length : 0,
      accommodations: Array.isArray(data.accommodations) ? data.accommodations.length : 0,
      luggageCats: Array.isArray(data.luggage) ? data.luggage.length : 0,
      luggageItems,
      shopping: Array.isArray(data.shoppingList) ? data.shoppingList.length : 0,
      expenses: Array.isArray(data.expenses) ? data.expenses.length : 0
    };
  }

  function detectDeletedLabel(prevC, nextC) {
    if (!prevC || !nextC) return null;
    if (nextC.itineraryItems < prevC.itineraryItems) return '行程景點';
    if (nextC.backups < prevC.backups) return '雨天備案';
    if (nextC.flights < prevC.flights) return '航班資訊';
    if (nextC.transports < prevC.transports) return '交通/租車';
    if (nextC.accommodations < prevC.accommodations) return '住宿飯店';
    if (nextC.luggageCats < prevC.luggageCats) return '行李分類';
    if (nextC.luggageItems < prevC.luggageItems) return '行李物品';
    if (nextC.shopping < prevC.shopping) return '購物項目';
    if (nextC.expenses < prevC.expenses) return '花費紀錄';
    return null;
  }

  /**
   * 依據目的地自動推測預設外幣
   */
  function detectDefaultCurrency(dest) {
    if (!dest) return 'JPY';
    const d = String(dest).toUpperCase();
    if (d.includes('日') || d.includes('東京') || d.includes('大阪') || d.includes('沖繩') || d.includes('北海道') || d.includes('京都') || d.includes('福岡') || d.includes('仙台')) return 'JPY';
    if (d.includes('韓') || d.includes('首爾') || d.includes('釜山') || d.includes('濟州')) return 'KRW';
    if (d.includes('泰') || d.includes('曼谷') || d.includes('清邁')) return 'THB';
    if (d.includes('美') || d.includes('紐約') || d.includes('洛杉磯')) return 'USD';
    if (d.includes('歐') || d.includes('法') || d.includes('德') || d.includes('義') || d.includes('荷') || d.includes('瑞')) return 'EUR';
    if (d.includes('英') || d.includes('倫敦')) return 'GBP';
    if (d.includes('港') && !d.includes('連港')) return 'HKD';
    if (d.includes('澳門')) return 'MOP';
    if (d.includes('澳')) return 'AUD';
    if (d.includes('中') || d.includes('北京') || d.includes('上海')) return 'CNY';
    return 'JPY';
  }

  // ==========================================================================
  // 3. 獨立外掛樣式注入 (完全 Scoped，不干擾主頁面樣式)
  // ==========================================================================
  function injectStyles() {
    if (document.getElementById('stp-plugin-styles')) return;
    const style = document.createElement('style');
    style.id = 'stp-plugin-styles';
    style.textContent = `
      #stp-plugin-root {
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang TC", "Microsoft JhengHei", sans-serif;
        color: #1f2937;
      }
      /* 底部左下懸浮膠囊工具列 */
      .stp-dock {
        position: fixed;
        left: 14px;
        bottom: 18px;
        z-index: 160;
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 6px 8px;
        background: rgba(17, 24, 39, 0.88);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 999px;
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.25);
        transition: opacity 0.22s ease, transform 0.22s ease;
      }
      .stp-dock.stp-hidden {
        opacity: 0;
        pointer-events: none;
        transform: translateY(14px);
      }
      .stp-dock-btn {
        position: relative;
        height: 36px;
        min-width: 36px;
        padding: 0 10px;
        border: none;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.11);
        color: #ffffff;
        font-size: 13px;
        font-weight: 800;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        transition: background 0.15s ease, transform 0.12s ease, opacity 0.15s ease;
        -webkit-tap-highlight-color: transparent;
        white-space: nowrap;
      }
      .stp-dock-btn:hover:not(:disabled) {
        background: rgba(255, 255, 255, 0.24);
      }
      .stp-dock-btn:active:not(:disabled) {
        transform: scale(0.92);
      }
      .stp-dock-btn:disabled {
        opacity: 0.32;
        cursor: not-allowed;
      }
      .stp-dock-divider {
        width: 1px;
        height: 20px;
        background: rgba(255, 255, 255, 0.2);
        margin: 0 1px;
      }
      .stp-badge {
        font-size: 10px;
        background: rgba(255, 255, 255, 0.22);
        color: #fef08a;
        padding: 0 5px;
        border-radius: 999px;
        line-height: 15px;
      }
      .stp-btn-label {
        display: none;
      }
      @media (min-width: 640px) {
        .stp-btn-label { display: inline; }
        .stp-dock { left: 20px; bottom: 22px; padding: 7px 10px; }
      }

      /* 右下回頂部浮動按鈕 */
      .stp-top-btn {
        position: fixed;
        right: 18px;
        bottom: 20px;
        z-index: 155;
        width: 44px;
        height: 44px;
        border-radius: 999px;
        border: 1px solid rgba(0, 0, 0, 0.08);
        background: rgba(255, 255, 255, 0.92);
        backdrop-filter: blur(8px);
        color: #1f2937;
        font-size: 18px;
        font-weight: 900;
        cursor: pointer;
        box-shadow: 0 6px 20px rgba(0, 0, 0, 0.16);
        display: flex;
        align-items: center;
        justify-content: center;
        opacity: 0;
        pointer-events: none;
        transform: translateY(12px);
        transition: all 0.22s ease;
      }
      .stp-top-btn.stp-visible {
        opacity: 1;
        pointer-events: auto;
        transform: translateY(0);
      }
      .stp-top-btn.stp-raised {
        bottom: 94px;
      }
      .stp-top-btn:hover {
        background: #ffffff;
        transform: translateY(-2px);
      }

      /* 底部提示與誤刪急救 Toast */
      .stp-toast {
        position: fixed;
        left: 50%;
        bottom: 74px;
        transform: translateX(-50%) translateY(16px);
        z-index: 980;
        background: #111827;
        color: #ffffff;
        padding: 10px 16px;
        border-radius: 14px;
        box-shadow: 0 12px 30px rgba(0, 0, 0, 0.3);
        border: 1px solid rgba(255, 255, 255, 0.15);
        display: flex;
        align-items: center;
        gap: 10px;
        font-size: 13px;
        font-weight: 800;
        max-width: calc(100vw - 28px);
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.2s ease, transform 0.2s ease;
      }
      .stp-toast.stp-show {
        opacity: 1;
        pointer-events: auto;
        transform: translateX(-50%) translateY(0);
      }
      .stp-toast-undo {
        background: #f59e0b;
        color: #111827;
        border: none;
        border-radius: 9px;
        padding: 5px 11px;
        font-size: 12px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .stp-toast-undo:hover { background: #fbbf24; }

      /* 獨立 Modal 遮罩與視窗 */
      .stp-backdrop {
        position: fixed;
        inset: 0;
        z-index: 940;
        background: rgba(15, 23, 42, 0.62);
        backdrop-filter: blur(4px);
        -webkit-backdrop-filter: blur(4px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 14px;
        overscroll-behavior: contain;
        touch-action: none;
      }
      .stp-modal {
        background: #ffffff;
        width: 100%;
        max-width: 500px;
        max-height: 86vh;
        border-radius: 22px;
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.32);
        overflow: hidden;
        display: flex;
        flex-direction: column;
        animation: stpPop 0.2s cubic-bezier(0.18, 0.89, 0.32, 1.2) forwards;
      }
      @keyframes stpPop {
        from { opacity: 0; transform: scale(0.95) translateY(8px); }
        to { opacity: 1; transform: scale(1) translateY(0); }
      }
      .stp-modal-head {
        padding: 15px 18px;
        color: #ffffff;
        background: var(--theme-color, #e91e63);
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-shrink: 0;
      }
      .stp-modal-title {
        font-size: 16px;
        font-weight: 900;
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 0;
      }
      .stp-close-btn {
        background: rgba(255, 255, 255, 0.2);
        border: none;
        color: #ffffff;
        width: 32px;
        height: 32px;
        border-radius: 10px;
        font-size: 16px;
        font-weight: 900;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .stp-close-btn:hover { background: rgba(255, 255, 255, 0.32); }
      .stp-modal-body {
        padding: 16px;
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
        overscroll-behavior: contain;
        touch-action: pan-y;
        background: #f8fafc;
        flex: 1;
      }
      .stp-filter-row {
        display: flex;
        gap: 6px;
        overflow-x: auto;
        padding: 10px 0 2px;
        scrollbar-width: none;
        -ms-overflow-style: none;
      }
      .stp-filter-row::-webkit-scrollbar {
        display: none;
      }
      .stp-filter-row .stp-pill {
        flex-shrink: 0;
        white-space: nowrap;
        padding: 5px 10px;
        font-size: 11px;
      }
      .stp-input {
        width: 100%;
        box-sizing: border-box;
        border: 1.5px solid #cbd5e1;
        border-radius: 12px;
        padding: 10px 13px;
        font-size: 15px;
        font-weight: 700;
        color: #111827;
        background: #ffffff;
        outline: none;
      }
      .stp-input:focus {
        border-color: var(--theme-color, #e91e63);
      }

      /* 搜尋結果項目 */
      .stp-search-item {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 14px;
        padding: 11px 13px;
        margin-bottom: 8px;
        cursor: pointer;
        transition: all 0.15s ease;
        display: flex;
        flex-direction: column;
        gap: 3px;
      }
      .stp-search-item:hover {
        border-color: var(--theme-color, #e91e63);
        transform: translateY(-1px);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.06);
      }
      .stp-search-meta {
        font-size: 11px;
        font-weight: 800;
        color: #64748b;
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .stp-search-title {
        font-size: 14px;
        font-weight: 900;
        color: #111827;
      }
      .stp-search-sub {
        font-size: 12px;
        font-weight: 600;
        color: #475569;
        line-height: 1.4;
      }
      .stp-hl {
        background: #fef08a;
        color: #854d0e;
        padding: 0 2px;
        border-radius: 3px;
      }

      /* 匯率計算機樣式 */
      .stp-pill-row {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-bottom: 12px;
      }
      .stp-pill {
        border: 1.5px solid #e2e8f0;
        background: #ffffff;
        color: #334155;
        padding: 6px 10px;
        border-radius: 10px;
        font-size: 12px;
        font-weight: 800;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .stp-pill.stp-active {
        background: var(--theme-color, #e91e63);
        border-color: var(--theme-color, #e91e63);
        color: #ffffff;
      }
      .stp-calc-result-box {
        background: linear-gradient(135deg, #0f172a, #1e293b);
        color: #ffffff;
        border-radius: 16px;
        padding: 16px;
        margin-top: 12px;
      }
      .stp-calc-twd {
        font-size: 32px;
        font-weight: 900;
        letter-spacing: -0.5px;
        color: #fde047;
        margin: 2px 0;
      }
      .stp-calc-sub {
        font-size: 12px;
        color: #cbd5e1;
        font-weight: 700;
      }

      /* 速抄卡樣式 */
      .stp-copy-group {
        margin-bottom: 14px;
      }
      .stp-copy-group-title {
        font-size: 12px;
        font-weight: 900;
        color: #475569;
        margin-bottom: 7px;
        display: flex;
        align-items: center;
        gap: 5px;
      }
      .stp-copy-card {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 13px;
        padding: 10px 12px;
        margin-bottom: 7px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .stp-copy-info {
        min-width: 0;
        flex: 1;
      }
      .stp-copy-lbl {
        font-size: 10px;
        font-weight: 800;
        color: #64748b;
      }
      .stp-copy-val {
        font-size: 13px;
        font-weight: 800;
        color: #0f172a;
        word-break: break-word;
        margin-top: 2px;
      }
      .stp-copy-btn {
        background: #eff6ff;
        color: #1d4ed8;
        border: 1px solid #bfdbfe;
        border-radius: 10px;
        padding: 7px 11px;
        font-size: 12px;
        font-weight: 800;
        cursor: pointer;
        flex-shrink: 0;
        white-space: nowrap;
      }
      .stp-copy-btn:hover { background: #dbeafe; }

      /* 列印 PDF 時徹底隱藏所有外掛介面 */
      @media print {
        #stp-plugin-root { display: none !important; }
      }
    `;
    document.head.appendChild(style);
  }

  // ==========================================================================
  // 4. 建立外掛專屬 DOM 容器 (完全獨立於 #app 之外)
  // ==========================================================================
  let rootEl, dockEl, topBtnEl, toastEl, modalHostEl;
  let btnUndoEl, btnRedoEl, undoBadgeEl, redoBadgeEl, undoDividerEl;

  function buildPluginDOM() {
    if (document.getElementById('stp-plugin-root')) return;

    rootEl = document.createElement('div');
    rootEl.id = 'stp-plugin-root';

    // 1. 懸浮工具列 Dock
    dockEl = document.createElement('div');
    dockEl.className = 'stp-dock stp-hidden';
    dockEl.innerHTML = `
      <button type="button" id="stp-btn-undo" class="stp-dock-btn" title="回上一步 (Ctrl+Z)" disabled>
        <span>↩️</span><span class="stp-btn-label">上一步</span><span id="stp-undo-badge" class="stp-badge" style="display:none;">0</span>
      </button>
      <button type="button" id="stp-btn-redo" class="stp-dock-btn" title="下一步 (Ctrl+Y)" disabled>
        <span>↪️</span><span class="stp-btn-label">下一步</span><span id="stp-redo-badge" class="stp-badge" style="display:none;">0</span>
      </button>
      <div id="stp-undo-divider" class="stp-dock-divider"></div>
      <button type="button" id="stp-btn-search" class="stp-dock-btn" title="全行程關鍵字搜尋 (Ctrl+K)">
        <span>🔍</span><span class="stp-btn-label">搜尋</span>
      </button>
      <button type="button" id="stp-btn-calc" class="stp-dock-btn" title="匯率與退稅計算機">
        <span>💱</span><span class="stp-btn-label">匯率</span>
      </button>
      <button type="button" id="stp-btn-copy" class="stp-dock-btn" title="重要資訊一鍵速抄卡">
        <span>📋</span><span class="stp-btn-label">速抄</span>
      </button>
    `;

    // 2. 一鍵回頂部按鈕
    topBtnEl = document.createElement('button');
    topBtnEl.type = 'button';
    topBtnEl.className = 'stp-top-btn';
    topBtnEl.title = '回到頂部';
    topBtnEl.textContent = '⬆️';
    topBtnEl.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    // 3. Toast 提示與誤刪急救條
    toastEl = document.createElement('div');
    toastEl.className = 'stp-toast';

    // 4. 彈出視窗容器
    modalHostEl = document.createElement('div');

    rootEl.appendChild(dockEl);
    rootEl.appendChild(topBtnEl);
    rootEl.appendChild(toastEl);
    rootEl.appendChild(modalHostEl);
    document.body.appendChild(rootEl);

    // 綁定工具列按鈕事件
    btnUndoEl = document.getElementById('stp-btn-undo');
    btnRedoEl = document.getElementById('stp-btn-redo');
    undoBadgeEl = document.getElementById('stp-undo-badge');
    redoBadgeEl = document.getElementById('stp-redo-badge');
    undoDividerEl = document.getElementById('stp-undo-divider');

    btnUndoEl.addEventListener('click', performUndo);
    btnRedoEl.addEventListener('click', performRedo);
    document.getElementById('stp-btn-search').addEventListener('click', () => openModal('search'));
    document.getElementById('stp-btn-calc').addEventListener('click', () => openModal('calc'));
    document.getElementById('stp-btn-copy').addEventListener('click', () => openModal('copy'));
  }

  // ==========================================================================
  // 5. Toast 顯示控制器 (含防誤刪快速復原按鈕)
  // ==========================================================================
  function showToast(message, options = {}) {
    if (!toastEl) return;
    if (state.toastTimer) clearTimeout(state.toastTimer);

    const { showUndo = false, duration = 2600 } = options;
    toastEl.innerHTML = '';

    const msgSpan = document.createElement('span');
    msgSpan.textContent = message;
    toastEl.appendChild(msgSpan);

    if (showUndo && state.undoStack.length > 0) {
      const undoBtn = document.createElement('button');
      undoBtn.type = 'button';
      undoBtn.className = 'stp-toast-undo';
      undoBtn.textContent = '↩️ 立即復原';
      undoBtn.addEventListener('click', () => {
        toastEl.classList.remove('stp-show');
        performUndo();
      });
      toastEl.appendChild(undoBtn);
    }

    toastEl.classList.add('stp-show');
    state.toastTimer = setTimeout(() => {
      toastEl.classList.remove('stp-show');
    }, duration);
  }

  // ==========================================================================
  // 6. 核心模組一：↩️ 上一步 / ↪️ 下一步 + 🛡️ 防誤刪監控
  // ==========================================================================
  function getCurrentTripKey(vm) {
    const urlId = new URLSearchParams(window.location.search).get('id') || 'local';
    return `${urlId}::${vm.tripData?.startDate || ''}`;
  }

  function resetHistory(vm) {
    if (state.recordTimer) clearTimeout(state.recordTimer);
    state.undoStack = [];
    state.redoStack = [];
    if (vm && vm.appState === 'TRIP' && vm.tripData) {
      try {
        state.lastSnapshotStr = JSON.stringify(vm.tripData);
        state.lastCleanHash = getCleanDataHash(vm.tripData);
        state.lastCounts = getDataCounts(vm.tripData);
        state.activeTripKey = getCurrentTripKey(vm);
      } catch (e) {
        state.lastSnapshotStr = null;
        state.lastCleanHash = null;
        state.lastCounts = null;
      }
    } else {
      state.lastSnapshotStr = null;
      state.lastCleanHash = null;
      state.lastCounts = null;
      state.activeTripKey = null;
    }
    refreshDockUI();
  }

  function commitHistorySnapshot(vm, deletedLabel) {
    if (!vm || !vm.tripData || state.isRestoring) return;
    try {
      const newCleanHash = getCleanDataHash(vm.tripData);
      if (!newCleanHash || newCleanHash === state.lastCleanHash) return;

      const newSnapshotStr = JSON.stringify(vm.tripData);
      const newCounts = getDataCounts(vm.tripData);

      if (state.lastSnapshotStr) {
        state.undoStack.push(state.lastSnapshotStr);
        if (state.undoStack.length > MAX_HISTORY) {
          state.undoStack.shift();
        }
        state.redoStack = [];
      }

      const finalDeleted = deletedLabel || detectDeletedLabel(state.lastCounts, newCounts);

      state.lastSnapshotStr = newSnapshotStr;
      state.lastCleanHash = newCleanHash;
      state.lastCounts = newCounts;
      refreshDockUI();

      // 若偵測到刪除項目，立刻彈出 6 秒鐘的急救復原條！
      if (finalDeleted && vm.isEditor) {
        showToast(`🛡️ 已移除「${finalDeleted}」`, { showUndo: true, duration: 6000 });
      }
    } catch (e) {
      console.warn('[travel-plugin] snapshot error:', e);
    }
  }

  function handleTripMutation(vm) {
    if (!vm || state.isRestoring) return;
    if (vm.appState !== 'TRIP' || !vm.isEditor || vm.isSetup) return;

    // 確認是否切換了不同行程
    const currentKey = getCurrentTripKey(vm);
    if (state.activeTripKey && currentKey !== state.activeTripKey) {
      resetHistory(vm);
      return;
    }

    if (!state.lastSnapshotStr) {
      resetHistory(vm);
      return;
    }

    const newCleanHash = getCleanDataHash(vm.tripData);
    if (newCleanHash === state.lastCleanHash) return;

    // 檢查是否屬於刪除操作（若為刪除則縮短防抖時間立即保護）
    const newCounts = getDataCounts(vm.tripData);
    const deletedLabel = detectDeletedLabel(state.lastCounts, newCounts);

    if (state.recordTimer) clearTimeout(state.recordTimer);
    state.recordTimer = setTimeout(() => {
      commitHistorySnapshot(vm, deletedLabel);
    }, deletedLabel ? 120 : 650);
  }

  function applySnapshot(snapshotStr, actionName) {
    const vm = state.vm;
    if (!vm || !snapshotStr) return;

    try {
      const restored = JSON.parse(snapshotStr);
      state.isRestoring = true;
      if (state.recordTimer) clearTimeout(state.recordTimer);

      // 安全防呆：避免還原後 activeDayTab 或住宿 Modal 索引超出範圍
      if (typeof vm.activeDayTab === 'number' && Array.isArray(restored.itinerary)) {
        if (vm.activeDayTab >= restored.itinerary.length) {
          vm.activeDayTab = 'overview';
        }
      }
      if (vm.activeAccHotelIdx !== null && (!Array.isArray(restored.accommodations) || vm.activeAccHotelIdx >= restored.accommodations.length)) {
        vm.activeAccModalType = '';
        vm.activeAccHotelIdx = null;
      }

      // 寫回 Vue 響應式 tripData（主程式的 watch 會自動幫您同步回 Firebase 雲端！）
      vm.tripData = restored;
      state.lastSnapshotStr = snapshotStr;
      state.lastCleanHash = getCleanDataHash(restored);
      state.lastCounts = getDataCounts(restored);
      refreshDockUI();

      showToast(actionName, { duration: 2200 });

      setTimeout(() => {
        state.isRestoring = false;
      }, 180);
    } catch (e) {
      state.isRestoring = false;
      console.error('[travel-plugin] restore failed:', e);
      showToast('❌ 還原失敗', { duration: 2500 });
    }
  }

  function performUndo() {
    const vm = state.vm;
    if (!vm || !vm.isEditor || state.undoStack.length === 0) return;

    // 若有尚未落盤的即時變更，先視為目前狀態存入 redoStack
    const currentStr = JSON.stringify(vm.tripData);
    state.redoStack.push(currentStr);
    if (state.redoStack.length > MAX_HISTORY) state.redoStack.shift();

    const prevStr = state.undoStack.pop();
    applySnapshot(prevStr, `↩️ 已復原上一步（剩餘 ${state.undoStack.length} 步）`);
  }

  function performRedo() {
    const vm = state.vm;
    if (!vm || !vm.isEditor || state.redoStack.length === 0) return;

    const currentStr = JSON.stringify(vm.tripData);
    state.undoStack.push(currentStr);
    if (state.undoStack.length > MAX_HISTORY) state.undoStack.shift();

    const nextStr = state.redoStack.pop();
    applySnapshot(nextStr, '↪️ 已重做下一步');
  }

  // ==========================================================================
  // 7. 工具列與回頂部按鈕顯示狀態同步
  // ==========================================================================
  function refreshDockUI() {
    const vm = state.vm;
    if (!dockEl || !vm) return;

    const inTrip = vm.appState === 'TRIP';
    const isBlockedByFullscreen = Boolean(
      vm.isSetup || vm.activeImage || vm.showConversationModal || vm.activePhraseCard
    );

    // 同步主題色變數至獨立容器
    if (vm.tripData && vm.tripData.themeColor && rootEl) {
      rootEl.style.setProperty('--theme-color', vm.tripData.themeColor);
    }

    if (!inTrip || isBlockedByFullscreen) {
      dockEl.classList.add('stp-hidden');
    } else {
      dockEl.classList.remove('stp-hidden');
    }

    // 編輯模式才顯示上一步 / 下一步
    const showUndoRedo = Boolean(vm.isEditor);
    btnUndoEl.style.display = showUndoRedo ? 'inline-flex' : 'none';
    btnRedoEl.style.display = showUndoRedo ? 'inline-flex' : 'none';
    undoDividerEl.style.display = showUndoRedo ? 'block' : 'none';

    btnUndoEl.disabled = state.undoStack.length === 0;
    btnRedoEl.disabled = state.redoStack.length === 0;

    if (state.undoStack.length > 0) {
      undoBadgeEl.style.display = 'inline';
      undoBadgeEl.textContent = state.undoStack.length;
    } else {
      undoBadgeEl.style.display = 'none';
    }

    if (state.redoStack.length > 0) {
      redoBadgeEl.style.display = 'inline';
      redoBadgeEl.textContent = state.redoStack.length;
    } else {
      redoBadgeEl.style.display = 'none';
    }

    refreshScrollTopButton();
  }

  function refreshScrollTopButton() {
    if (!topBtnEl) return;
    const vm = state.vm;
    const scrolled = window.scrollY > 360;
    const isBlocked = vm && Boolean(vm.isSetup || vm.activeImage || vm.showConversationModal || vm.activePhraseCard);

    if (scrolled && !isBlocked) {
      topBtnEl.classList.add('stp-visible');
    } else {
      topBtnEl.classList.remove('stp-visible');
    }

    // 在「花費」編輯畫面時，自動上移閃避右下角黃色「＋」按鈕
    if (vm && vm.appState === 'TRIP' && vm.currentView === '花費' && vm.isEditor) {
      topBtnEl.classList.add('stp-raised');
    } else {
      topBtnEl.classList.remove('stp-raised');
    }
  }

  // ==========================================================================
  // 8. 彈出視窗管理 (搜尋 / 匯率退稅計算機 / 重要資訊速抄卡)
  // ==========================================================================
  function lockPageScroll() {
    if (state.scrollLocked) return;
    state.prevBodyOverflow = document.body.style.overflow;
    state.prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    state.scrollLocked = true;
  }

  function unlockPageScroll() {
    if (!state.scrollLocked) return;
    document.body.style.overflow = state.prevBodyOverflow || '';
    document.documentElement.style.overflow = state.prevHtmlOverflow || '';
    state.scrollLocked = false;
  }

  function bindBackdropScrollGuard() {
    const backdrop = document.getElementById('stp-backdrop');
    if (!backdrop) return;
    // 防止手指滑到半透明遮罩時拉動底層網頁
    backdrop.addEventListener('touchmove', (e) => {
      if (e.target === backdrop) e.preventDefault();
    }, { passive: false });
  }

  function closeModal() {
    state.activeModal = null;
    if (modalHostEl) modalHostEl.innerHTML = '';
    unlockPageScroll();
  }

  function openModal(type) {
    if (!state.vm || state.vm.appState !== 'TRIP') return;
    state.activeModal = type;
    lockPageScroll();

    if (type === 'search') renderSearchModal();
    else if (type === 'calc') renderCalcModal();
    else if (type === 'copy') renderCopyModal();

    bindBackdropScrollGuard();
  }

  // --------------------------------------------------------------------------
  // 模組二：🔍 全行程關鍵字即時搜尋
  // --------------------------------------------------------------------------
  function buildSearchIndex(vm) {
    const t = vm.tripData || {};
    const list = [];

    // 1. 每日行程與備忘錄、交通步驟、雨天備案
    if (Array.isArray(t.itinerary)) {
      t.itinerary.forEach((day, dIdx) => {
        const dayLabel = `Day ${dIdx + 1} (${(day.dateStr || '').split(' ')[0]})`;
        if (Array.isArray(day.items)) {
          day.items.forEach((item, iIdx) => {
            const stepsTxt = (day.transit && day.transit[iIdx] && Array.isArray(day.transit[iIdx].steps))
              ? day.transit[iIdx].steps.map(s => s.text).filter(Boolean).join(' / ')
              : '';
            const extra = [item.bookedInfo ? `已預定:${item.bookedInfo}` : '', item.operatingHours, item.memo, stepsTxt]
              .filter(Boolean).join(' · ');
            list.push({
              module: '📅 行程',
              badge: dayLabel,
              title: `${item.startTime || '--:--'} ${item.activity || '未命名行程'}`,
              sub: extra,
              searchBlob: `${dayLabel} ${item.activity || ''} ${extra}`.toLowerCase(),
              jump: () => {
                vm.currentView = '行程';
                vm.activeDayTab = dIdx;
              }
            });
          });
        }
        if (Array.isArray(day.backups)) {
          day.backups.forEach(bk => {
            list.push({
              module: '☔ 備案',
              badge: dayLabel,
              title: `${bk.tag || '雨天備案'} ${bk.title || '未命名'}`,
              sub: bk.memo || '',
              searchBlob: `${dayLabel} ${bk.tag || ''} ${bk.title || ''} ${bk.memo || ''}`.toLowerCase(),
              jump: () => {
                vm.currentView = '行程';
                vm.activeDayTab = dIdx;
                day.showBackups = true;
              }
            });
          });
        }
      });
    }

    // 2. 住宿
    if (Array.isArray(t.accommodations)) {
      t.accommodations.forEach(h => {
        const sub = [h.nameEn, h.dateRange, h.roomType, h.address, h.phone, h.memo].filter(Boolean).join(' · ');
        list.push({
          module: '🏨 住宿',
          badge: h.dateRange || '住宿',
          title: h.name || '未命名飯店',
          sub,
          searchBlob: `${h.name || ''} ${sub}`.toLowerCase(),
          jump: () => { vm.currentView = '住宿'; }
        });
      });
    }

    // 3. 航班
    if (Array.isArray(t.flights)) {
      t.flights.forEach(f => {
        const paxStr = Array.isArray(f.passengers) ? f.passengers.map(p => `${p.name || ''} ${p.seat || ''}`).join(' ') : '';
        const sub = [f.depDate, f.airline, f.bookingRef ? `代號:${f.bookingRef}` : '', f.orderNo ? `單號:${f.orderNo}` : '', f.depLoc, f.arrLoc, paxStr].filter(Boolean).join(' · ');
        list.push({
          module: '✈️ 航班',
          badge: f.bound || '航班',
          title: `${f.depCode || '---'} ➔ ${f.arrCode || '---'} (${f.airline || '航班'})`,
          sub,
          searchBlob: `${f.bound || ''} ${f.depCode || ''} ${f.arrCode || ''} ${sub}`.toLowerCase(),
          jump: () => { vm.currentView = '航班'; }
        });
      });
    }

    // 4. 交通與租車
    if (Array.isArray(t.transports)) {
      t.transports.forEach(tr => {
        const sub = [tr.dateRange || tr.depDate, tr.bookingRef ? `代號:${tr.bookingRef}` : '', tr.depLoc, tr.arrLoc, tr.carModel, tr.branchName, tr.depAddress, tr.memo].filter(Boolean).join(' · ');
        list.push({
          module: '🚅 交通',
          badge: tr.type || '交通',
          title: tr.name || tr.carModel || '交通憑證',
          sub,
          searchBlob: `${tr.type || ''} ${tr.name || ''} ${sub}`.toLowerCase(),
          jump: () => { vm.currentView = '交通'; }
        });
      });
    }

    // 5. 購物清單
    if (Array.isArray(t.shoppingList)) {
      t.shoppingList.forEach(s => {
        const sub = [s.forWho ? `對象:${s.forWho}` : '', s.store ? `地點:${s.store}` : '', s.memo].filter(Boolean).join(' · ');
        list.push({
          module: '🛍️ 購物',
          badge: s.isChecked ? '✅ 已買' : '🛒 未買',
          title: s.name || '未命名商品',
          sub,
          searchBlob: `${s.name || ''} ${sub}`.toLowerCase(),
          jump: () => { vm.currentView = '購物'; }
        });
      });
    }

    // 6. 行李清單
    if (Array.isArray(t.luggage)) {
      t.luggage.forEach(cat => {
        if (Array.isArray(cat.items)) {
          cat.items.forEach(item => {
            list.push({
              module: '🎒 行李',
              badge: cat.name || '行李',
              title: `${item.isChecked ? '☑' : '☐'} ${item.name || '未命名物品'}`,
              sub: `分類：${cat.name || ''}`,
              searchBlob: `${cat.name || ''} ${item.name || ''}`.toLowerCase(),
              jump: () => { vm.currentView = '行李'; }
            });
          });
        }
      });
    }

    // 7. 花費 (若為編輯者或有公開花費才搜尋)
    const canSeeExpenses = vm.isEditor || (t.expenseSettings && t.expenseSettings.isPublic);
    if (canSeeExpenses && Array.isArray(t.expenses)) {
      t.expenses.forEach(exp => {
        list.push({
          module: '💸 花費',
          badge: exp.category || '花費',
          title: exp.name || '未命名花費',
          sub: exp.memo || `${exp.currency || 'TWD'}`,
          searchBlob: `${exp.category || ''} ${exp.name || ''} ${exp.memo || ''}`.toLowerCase(),
          jump: () => { vm.currentView = '花費'; }
        });
      });
    }

    return list;
  }

  function highlightMatch(text, keyword) {
    const safe = esc(text);
    if (!keyword) return safe;
    const escapedKw = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    try {
      return safe.replace(new RegExp(`(${escapedKw})`, 'gi'), '<mark class="stp-hl">$1</mark>');
    } catch (e) {
      return safe;
    }
  }

  function renderSearchModal() {
    const vm = state.vm;
    const allItems = buildSearchIndex(vm);
    state.searchFilter = 'ALL';

    // 統計各模組現有筆數，產生快速篩選標籤
    const moduleOrder = ['📅 行程', '☔ 備案', '🏨 住宿', '✈️ 航班', '🚅 交通', '🛍️ 購物', '🎒 行李', '💸 花費'];
    const moduleCounts = {};
    allItems.forEach(it => {
      moduleCounts[it.module] = (moduleCounts[it.module] || 0) + 1;
    });
    const activeModules = moduleOrder.filter(m => moduleCounts[m] > 0);

    modalHostEl.innerHTML = `
      <div class="stp-backdrop" id="stp-backdrop">
        <div class="stp-modal">
          <div class="stp-modal-head">
            <h3 class="stp-modal-title">🔍 全行程關鍵字搜尋</h3>
            <button type="button" class="stp-close-btn" id="stp-modal-close">✕</button>
          </div>
          <div class="stp-modal-body">
            <input type="text" id="stp-search-input" class="stp-input" placeholder="輸入景點、餐廳、飯店、伴手禮、訂位代號或備忘錄...">
            <div class="stp-filter-row" id="stp-search-filters">
              <button type="button" class="stp-pill stp-active" data-mod="ALL">全部 (${allItems.length})</button>
              ${activeModules.map(m => `
                <button type="button" class="stp-pill" data-mod="${esc(m)}">${esc(m)} (${moduleCounts[m]})</button>
              `).join('')}
            </div>
            <div id="stp-search-count" style="font-size:11px;font-weight:800;color:#64748b;margin:8px 2px;"></div>
            <div id="stp-search-results"></div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('stp-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'stp-backdrop') closeModal();
    });
    document.getElementById('stp-modal-close').addEventListener('click', closeModal);

    const inputEl = document.getElementById('stp-search-input');
    const filterRowEl = document.getElementById('stp-search-filters');
    const countEl = document.getElementById('stp-search-count');
    const listEl = document.getElementById('stp-search-results');

    function updateResults() {
      const kw = inputEl.value.trim();
      const kwLower = kw.toLowerCase();

      // 先依模組快篩，再依關鍵字比對（完全解除 18 / 60 筆截斷限制）
      const scoped = state.searchFilter === 'ALL'
        ? allItems
        : allItems.filter(it => it.module === state.searchFilter);

      const matched = kwLower
        ? scoped.filter(it => it.searchBlob.includes(kwLower))
        : scoped;

      countEl.textContent = kw
        ? `找到 ${matched.length} 筆符合「${kw}」的項目（點擊可直接跳轉）`
        : `目前顯示全部 ${matched.length} 筆資料（點擊可直接跳轉）：`;

      listEl.innerHTML = '';
      if (matched.length === 0) {
        listEl.innerHTML = `<div style="text-align:center;padding:30px 10px;color:#94a3b8;font-weight:800;font-size:13px;">找不到符合條件的資料 🧐</div>`;
        return;
      }

      const frag = document.createDocumentFragment();
      matched.forEach(item => {
        const div = document.createElement('div');
        div.className = 'stp-search-item';
        div.innerHTML = `
          <div class="stp-search-meta">
            <span>${esc(item.module)} · ${esc(item.badge)}</span>
            <span style="color:#3b82f6;">前往 ➔</span>
          </div>
          <div class="stp-search-title">${highlightMatch(item.title, kw)}</div>
          ${item.sub ? `<div class="stp-search-sub">${highlightMatch(item.sub.slice(0, 120), kw)}</div>` : ''}
        `;
        div.addEventListener('click', () => {
          item.jump();
          closeModal();
          showToast(`📍 已跳轉至 ${item.module} (${item.badge})`, { duration: 2000 });
        });
        frag.appendChild(div);
      });
      listEl.appendChild(frag);
    }

    filterRowEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-mod]');
      if (!btn) return;
      state.searchFilter = btn.dataset.mod;
      filterRowEl.querySelectorAll('.stp-pill').forEach(p => {
        p.classList.toggle('stp-active', p.dataset.mod === state.searchFilter);
      });
      updateResults();
    });

    inputEl.addEventListener('input', updateResults);
    updateResults();
    setTimeout(() => inputEl.focus(), 60);
  }

  // --------------------------------------------------------------------------
  // 模組三：💱 隨手匯率＆退稅計算機
  // --------------------------------------------------------------------------
  function renderCalcModal() {
    const vm = state.vm;
    const rates = vm.availableRates || { TWD: 1, JPY: 0.212, KRW: 0.0235, USD: 31.5, THB: 0.88, EUR: 34.2, HKD: 4.02, GBP: 40.1, CNY: 4.35 };
    const currList = (vm.currencyList || []).filter(c => c.code !== 'TWD');
    const currencies = currList.length > 0 ? currList : [
      { code: 'JPY', name: '日圓', flag: '🇯🇵' },
      { code: 'KRW', name: '韓元', flag: '🇰🇷' },
      { code: 'USD', name: '美金', flag: '🇺🇸' },
      { code: 'THB', name: '泰銖', flag: '🇹🇭' },
      { code: 'EUR', name: '歐元', flag: '🇪🇺' },
      { code: 'HKD', name: '港幣', flag: '🇭🇰' }
    ];

    // 首次開啟時依目的地自動帶入幣別
    if (!state.calcCurrencyInitialized) {
      state.calcCurrency = detectDefaultCurrency(vm.tripData?.destination);
      state.calcCurrencyInitialized = true;
    }

    const activeRate = state.calcCustomRate !== null ? state.calcCustomRate : (rates[state.calcCurrency] || 0.212);

    modalHostEl.innerHTML = `
      <div class="stp-backdrop" id="stp-backdrop">
        <div class="stp-modal">
          <div class="stp-modal-head" style="background:linear-gradient(135deg,#0284c7,#2563eb);">
            <h3 class="stp-modal-title">💱 隨手匯率 ＆ 退稅計算機</h3>
            <button type="button" class="stp-close-btn" id="stp-modal-close">✕</button>
          </div>
          <div class="stp-modal-body">
            <!-- 幣別選擇 -->
            <div style="font-size:11px;font-weight:800;color:#64748b;margin-bottom:6px;">選擇外幣幣別（自動連動系統即時匯率）</div>
            <div class="stp-pill-row" id="stp-curr-pills">
              ${currencies.map(c => `
                <button type="button" class="stp-pill ${c.code === state.calcCurrency ? 'stp-active' : ''}" data-curr="${esc(c.code)}">
                  ${esc(c.flag)} ${esc(c.code)}
                </button>
              `).join('')}
            </div>

            <!-- 匯率微調與金額輸入 -->
            <div style="display:flex;gap:8px;align-items:center;margin-bottom:10px;">
              <div style="flex:1;">
                <label style="display:block;font-size:11px;font-weight:800;color:#64748b;margin-bottom:4px;">輸入外幣標價 (<span id="stp-curr-label">${esc(state.calcCurrency)}</span>)</label>
                <input type="number" inputmode="decimal" id="stp-calc-amount" class="stp-input" placeholder="例如：3980" value="${esc(state.calcAmount)}">
              </div>
              <div style="width:112px;">
                <label style="display:block;font-size:11px;font-weight:800;color:#64748b;margin-bottom:4px;">即時匯率</label>
                <input type="number" step="0.0001" id="stp-calc-rate" class="stp-input" style="font-size:13px;padding:10px 8px;text-align:center;" value="${esc(activeRate)}">
              </div>
            </div>

            <!-- 快速累加金額鍵 -->
            <div class="stp-pill-row" id="stp-quick-add">
              <button type="button" class="stp-pill" data-add="100">+100</button>
              <button type="button" class="stp-pill" data-add="500">+500</button>
              <button type="button" class="stp-pill" data-add="1000">+1,000</button>
              <button type="button" class="stp-pill" data-add="5000">+5,000</button>
              <button type="button" class="stp-pill" data-add="10000">+1萬</button>
              <button type="button" class="stp-pill" data-add="clear" style="color:#dc2626;border-color:#fecaca;background:#fef2f2;">歸零</button>
            </div>

            <!-- 退稅 / 折扣切換 -->
            <div style="font-size:11px;font-weight:800;color:#64748b;margin-bottom:6px;">免稅 / 折扣試算</div>
            <div class="stp-pill-row" id="stp-tax-pills">
              <button type="button" class="stp-pill ${state.calcTaxMode === 'none' ? 'stp-active' : ''}" data-tax="none">原價</button>
              <button type="button" class="stp-pill ${state.calcTaxMode === 'tax10' ? 'stp-active' : ''}" data-tax="tax10">🏷️ 退稅 10%</button>
              <button type="button" class="stp-pill ${state.calcTaxMode === 'tax8' ? 'stp-active' : ''}" data-tax="tax8">🍱 退稅 8%</button>
              <button type="button" class="stp-pill ${state.calcTaxMode === 'disc95' ? 'stp-active' : ''}" data-tax="disc95">95折</button>
              <button type="button" class="stp-pill ${state.calcTaxMode === 'disc90' ? 'stp-active' : ''}" data-tax="disc90">9折</button>
            </div>

            <!-- 多人分攤 -->
            <div style="display:flex;align-items:center;justify-content:space-between;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:8px 12px;">
              <span style="font-size:12px;font-weight:800;color:#334155;">👥 多人分攤（除以幾人）</span>
              <div style="display:flex;align-items:center;gap:6px;">
                <button type="button" class="stp-pill" id="stp-split-minus" style="padding:3px 10px;">－</button>
                <span id="stp-split-val" style="font-size:15px;font-weight:900;min-width:24px;text-align:center;">${state.calcSplit}</span>
                <button type="button" class="stp-pill" id="stp-split-plus" style="padding:3px 10px;">＋</button>
              </div>
            </div>

            <!-- 試算結果大字看板 -->
            <div class="stp-calc-result-box">
              <div class="stp-calc-sub" id="stp-calc-desc">約合新台幣 (TWD)</div>
              <div class="stp-calc-twd" id="stp-calc-twd">NT$ 0</div>
              <div class="stp-calc-sub" id="stp-calc-extra" style="margin-top:4px;color:#93c5fd;"></div>
            </div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('stp-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'stp-backdrop') closeModal();
    });
    document.getElementById('stp-modal-close').addEventListener('click', closeModal);

    const amountEl = document.getElementById('stp-calc-amount');
    const rateEl = document.getElementById('stp-calc-rate');
    const currLabelEl = document.getElementById('stp-curr-label');
    const twdEl = document.getElementById('stp-calc-twd');
    const descEl = document.getElementById('stp-calc-desc');
    const extraEl = document.getElementById('stp-calc-extra');
    const splitValEl = document.getElementById('stp-split-val');

    function recompute() {
      const raw = parseFloat(amountEl.value) || 0;
      const rate = parseFloat(rateEl.value) || 0;
      state.calcAmount = amountEl.value;

      let adjustedForeign = raw;
      let modeText = '原價換算';
      if (state.calcTaxMode === 'tax10') { adjustedForeign = raw / 1.1; modeText = '扣除 10% 消費稅後'; }
      else if (state.calcTaxMode === 'tax8') { adjustedForeign = raw / 1.08; modeText = '扣除 8% 食品稅後'; }
      else if (state.calcTaxMode === 'disc95') { adjustedForeign = raw * 0.95; modeText = '95 折優惠後'; }
      else if (state.calcTaxMode === 'disc90') { adjustedForeign = raw * 0.90; modeText = '9 折優惠後'; }

      const totalTWD = Math.round(adjustedForeign * rate);
      const perPersonTWD = state.calcSplit > 1 ? Math.round(totalTWD / state.calcSplit) : totalTWD;

      descEl.textContent = `${modeText}（1 ${state.calcCurrency} ≈ ${rate} TWD）`;
      twdEl.textContent = `NT$ ${totalTWD.toLocaleString('zh-TW')}`;

      const extras = [];
      if (state.calcTaxMode !== 'none' && raw > 0) {
        const savedTWD = Math.round((raw - adjustedForeign) * rate);
        extras.push(`折後外幣約 ${Math.round(adjustedForeign).toLocaleString()} ${state.calcCurrency}（省約 NT$${savedTWD.toLocaleString()}）`);
      }
      if (state.calcSplit > 1 && raw > 0) {
        extras.push(`👥 平均每人：NT$ ${perPersonTWD.toLocaleString('zh-TW')} / 人`);
      }
      extraEl.textContent = extras.join(' ｜ ');
    }

    // 綁定幣別切換
    document.getElementById('stp-curr-pills').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-curr]');
      if (!btn) return;
      state.calcCurrency = btn.dataset.curr;
      state.calcCustomRate = null;
      currLabelEl.textContent = state.calcCurrency;
      rateEl.value = rates[state.calcCurrency] || 1;
      document.querySelectorAll('#stp-curr-pills .stp-pill').forEach(p => {
        p.classList.toggle('stp-active', p.dataset.curr === state.calcCurrency);
      });
      recompute();
    });

    // 綁定快速加金額
    document.getElementById('stp-quick-add').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-add]');
      if (!btn) return;
      if (btn.dataset.add === 'clear') {
        amountEl.value = '';
      } else {
        const cur = parseFloat(amountEl.value) || 0;
        amountEl.value = String(cur + Number(btn.dataset.add));
      }
      recompute();
    });

    // 綁定退稅/折扣切換
    document.getElementById('stp-tax-pills').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-tax]');
      if (!btn) return;
      state.calcTaxMode = btn.dataset.tax;
      document.querySelectorAll('#stp-tax-pills .stp-pill').forEach(p => {
        p.classList.toggle('stp-active', p.dataset.tax === state.calcTaxMode);
      });
      recompute();
    });

    // 綁定人數分攤
    document.getElementById('stp-split-minus').addEventListener('click', () => {
      state.calcSplit = Math.max(1, state.calcSplit - 1);
      splitValEl.textContent = state.calcSplit;
      recompute();
    });
    document.getElementById('stp-split-plus').addEventListener('click', () => {
      state.calcSplit = Math.min(20, state.calcSplit + 1);
      splitValEl.textContent = state.calcSplit;
      recompute();
    });

    amountEl.addEventListener('input', recompute);
    rateEl.addEventListener('input', () => {
      state.calcCustomRate = parseFloat(rateEl.value) || 0;
      recompute();
    });

    recompute();
    setTimeout(() => amountEl.focus(), 60);
  }

  // --------------------------------------------------------------------------
  // 模組四：📋 重要資訊一鍵速抄卡 (叫車/報關/櫃檯報到超方便)
  // --------------------------------------------------------------------------
  function renderCopyModal() {
    const t = state.vm.tripData || {};
    const groups = [];

    // 去重收集器：忽略前後空白、多餘空格/換行與英文字母大小寫，重複項目只保留第一筆
    const createUniqueCollector = () => {
      const items = [];
      const seen = new Set();
      return {
        items,
        add(label, value) {
          if (value === null || value === undefined) return;
          const cleanVal = String(value).trim();
          if (!cleanVal) return;
          const key = cleanVal.replace(/\s+/g, ' ').toLowerCase();
          if (seen.has(key)) return;
          seen.add(key);
          items.push({ label, value: cleanVal });
        }
      };
    };

    // 1. 住宿資訊 (中英文名、地址、電話，重複入住的相同資料只保留一筆)
    if (Array.isArray(t.accommodations) && t.accommodations.length > 0) {
      const col = createUniqueCollector();
      t.accommodations.forEach(h => {
        const prefix = (h.name || '住宿').trim();
        col.add(`${prefix} · 英文飯店名`, h.nameEn);
        col.add(`${prefix} · 地址`, h.address);
        col.add(`${prefix} · 電話`, h.phone);
        col.add(`${prefix} · 訂房代號`, h.bookingRef);
      });
      if (col.items.length > 0) groups.push({ title: '🏨 飯店名稱、地址與電話', items: col.items });
    }

    // 2. 航班訂位代號 / 單號 (去回程同代號也自動合併保留一筆)
    if (Array.isArray(t.flights) && t.flights.length > 0) {
      const col = createUniqueCollector();
      t.flights.forEach(f => {
        const tag = `${f.bound || '航班'} ${f.depCode || ''}→${f.arrCode || ''}`.trim();
        col.add(`${tag} · 訂位代號/班號`, f.bookingRef);
        if (state.vm.isOwner) col.add(`${tag} · 訂單編號`, f.orderNo);
      });
      if (col.items.length > 0) groups.push({ title: '✈️ 航班訂位代號', items: col.items });
    }

    // 3. 交通票券與租車 (相同營業所地址、電話或確認碼只保留一筆)
    if (Array.isArray(t.transports) && t.transports.length > 0) {
      const col = createUniqueCollector();
      t.transports.forEach(tr => {
        const tag = (tr.name || tr.type || '交通').trim();
        col.add(`${tag} · 確認/訂位編號`, tr.bookingRef);
        col.add(`${tag} · 訂單/座位`, tr.orderNo);
        col.add(`${tag} · 取車營業所地址`, tr.depAddress);
        col.add(`${tag} · 營業所電話`, tr.depPhone);
      });
      if (col.items.length > 0) groups.push({ title: '🚅 交通票券 ＆ 租車確認碼', items: col.items });
    }

    // 4. 入境卡小抄與緊急電話
    if (t.emergencyInfo) {
      const em = t.emergencyInfo;
      const col = createUniqueCollector();
      col.add('入境卡 · 抵達航班號', em.flightNo);
      col.add('入境卡 · 第一晚飯店名稱', em.hotelName);
      col.add('入境卡 · 第一晚飯店地址', em.hotelAddress);
      col.add('入境卡 · 第一晚飯店電話', em.hotelPhone);
      col.add('🆘 旅平險與救援資訊', em.insuranceInfo);
      if (col.items.length > 0) groups.push({ title: '🛂 入境卡小抄 ＆ 緊急資訊', items: col.items });
    }

    const bodyContent = groups.length === 0
      ? `<div style="text-align:center;padding:36px 14px;color:#94a3b8;font-weight:800;font-size:13px;">
           目前尚未填寫飯店地址、電話或航班訂位代號喔！<br>填寫後這裡就會自動整理成一鍵複製清單。
         </div>`
      : groups.map((g, gIdx) => `
          <div class="stp-copy-group">
            <div class="stp-copy-group-title">${esc(g.title)}</div>
            ${g.items.map((it, iIdx) => `
              <div class="stp-copy-card">
                <div class="stp-copy-info">
                  <div class="stp-copy-lbl">${esc(it.label)}</div>
                  <div class="stp-copy-val">${esc(it.value)}</div>
                </div>
                <button type="button" class="stp-copy-btn" data-g="${gIdx}" data-i="${iIdx}">📋 複製</button>
              </div>
            `).join('')}
          </div>
        `).join('');

    modalHostEl.innerHTML = `
      <div class="stp-backdrop" id="stp-backdrop">
        <div class="stp-modal">
          <div class="stp-modal-head" style="background:linear-gradient(135deg,#059669,#0d9488);">
            <h3 class="stp-modal-title">📋 重要資訊一鍵速抄卡</h3>
            <button type="button" class="stp-close-btn" id="stp-modal-close">✕</button>
          </div>
          <div class="stp-modal-body" id="stp-copy-list">
            <p style="font-size:11px;font-weight:700;color:#64748b;margin:0 0 12px;">
              叫計程車、查 Uber、填入境卡或報到時，點一下即可直接複製文字！
            </p>
            ${bodyContent}
          </div>
        </div>
      </div>
    `;

    document.getElementById('stp-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'stp-backdrop') closeModal();
    });
    document.getElementById('stp-modal-close').addEventListener('click', closeModal);

    const listEl = document.getElementById('stp-copy-list');
    listEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.stp-copy-btn');
      if (!btn) return;
      const g = groups[Number(btn.dataset.g)];
      const item = g && g.items[Number(btn.dataset.i)];
      if (item) copyTextSafe(item.value, item.label);
    });
  }

  // ==========================================================================
  // 9. 全域快捷鍵與預覽文字被動複製掛鉤 (零 DOM 侵入)
  // ==========================================================================
  function bindGlobalListeners() {
    // 滾動監聽 -> 回頂部按鈕
    window.addEventListener('scroll', refreshScrollTopButton, { passive: true });

    // 鍵盤快捷鍵：Ctrl+Z (上一步)、Ctrl+Y / Ctrl+Shift+Z (下一步)、Ctrl+K (搜尋)、Esc (關視窗)
    window.addEventListener('keydown', (e) => {
      const vm = state.vm;
      if (!vm || vm.appState !== 'TRIP') return;

      if (e.key === 'Escape' && state.activeModal) {
        closeModal();
        return;
      }

      const isMod = e.ctrlKey || e.metaKey;
      if (!isMod) return;

      const key = e.key.toLowerCase();

      // Ctrl+K 開啟全行程搜尋
      if (key === 'k') {
        e.preventDefault();
        openModal('search');
        return;
      }

      // 若游標正在輸入框內，保留瀏覽器原生文字復原，不攔截 Ctrl+Z
      const tag = (document.activeElement && document.activeElement.tagName || '').toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (key === 'z' && !e.shiftKey && vm.isEditor) {
        if (state.undoStack.length > 0) {
          e.preventDefault();
          performUndo();
        }
      } else if ((key === 'y' || (key === 'z' && e.shiftKey)) && vm.isEditor) {
        if (state.redoStack.length > 0) {
          e.preventDefault();
          performRedo();
        }
      }
    });

    // 非侵入式被動掛鉤：在預覽/鎖定畫面中，點擊「代號: XXX」膠囊直接複製代號
    document.addEventListener('click', (e) => {
      const vm = state.vm;
      if (!vm || vm.appState !== 'TRIP') return;
      const target = e.target;
      if (!target || !target.closest || !target.closest('#app')) return;
      if (target.closest('button, a, input, textarea, select, label')) return;

      const text = (target.textContent || '').trim();
      if (text.startsWith('代號:') && text.length < 40) {
        const code = text.replace(/^代號:\s*/, '').trim();
        if (code && code !== '---') copyTextSafe(code, '訂位代號');
      }
    });
  }

  // ==========================================================================
  // 10. 安全啟動器：等待主程式 Vue 3 實例掛載後自動接上監聽
  // ==========================================================================
  function attachToVue(vm) {
    state.vm = vm;
    injectStyles();
    buildPluginDOM();
    bindGlobalListeners();

    // 使用 Vue 3 原生 $watch 安全監聽狀態（絕不改寫主程式任何方法）
    try {
      // 監聽頁面與彈窗狀態切換，即時更新外掛顯示與重設歷史堆疊
      state.unwatchApp = vm.$watch(
        () => [
          vm.appState,
          vm.isEditor,
          vm.isSetup,
          vm.currentView,
          Boolean(vm.activeImage),
          Boolean(vm.showConversationModal),
          Boolean(vm.activePhraseCard),
          vm.tripData?.themeColor
        ],
        (newVals, oldVals) => {
          const prevAppState = oldVals ? oldVals[0] : null;
          const curAppState = newVals[0];
          const prevSetup = oldVals ? oldVals[2] : null;
          const curSetup = newVals[2];

          // 切換進入新行程或完成設定時，建立新的歷史基準點
          if (curAppState !== 'TRIP') {
            resetHistory(null);
            closeModal();
          } else if (prevAppState !== 'TRIP' || (prevSetup === true && curSetup === false)) {
            state.calcCurrencyInitialized = false;
            setTimeout(() => resetHistory(vm), 250);
          }

          refreshDockUI();
        },
        { immediate: true }
      );

      // 深度監聽 tripData 變化以驅動 Undo / Redo 與防誤刪保護
      state.unwatchTrip = vm.$watch(
        () => vm.tripData,
        () => {
          handleTripMutation(vm);
        },
        { deep: true }
      );
    } catch (e) {
      console.warn('[travel-plugin] $watch fallback enabled:', e);
      // 極端情況備援：低頻輪詢同步
      setInterval(() => {
        refreshDockUI();
        handleTripMutation(vm);
      }, 1000);
    }

    // 掛鉤 history.pushState / popstate 以確保跨行程切換時重置歷史
    try {
      const origPush = window.history.pushState;
      window.history.pushState = function () {
        const res = origPush.apply(this, arguments);
        setTimeout(() => {
          if (state.vm && state.vm.appState === 'TRIP') {
            const newKey = getCurrentTripKey(state.vm);
            if (newKey !== state.activeTripKey) resetHistory(state.vm);
          }
        }, 300);
        return res;
      };
    } catch (e) {}

    console.log('✅ 智慧旅遊全能外掛 (travel-plugin.js) 已安全掛載完成！');
  }

  // 等待 ES Module 載入完 Vue 3 並掛載到 #app
  let bootAttempts = 0;
  const bootInterval = setInterval(() => {
    bootAttempts++;
    const vm = getVueVM();
    if (vm && vm.tripData !== undefined && vm.appState !== undefined) {
      clearInterval(bootInterval);
      attachToVue(vm);
    } else if (bootAttempts > 160) {
      // 超過 40 秒仍未偵測到主程式則自動停止輪詢
      clearInterval(bootInterval);
    }
  }, 250);
})();
