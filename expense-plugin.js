/**
 * ============================================================================
 * 智慧旅遊計畫 - 花費預算金融看板與快編獨立外掛 (expense-plugin.js)
 * 架構：IIFE + Vue 3 Instance Safe Hooking + Non-Invasive Isolated DOM
 * 特點：完全不修改 index.html，100% 沿用雲端資料庫結構並與【購物】轉入記帳無縫連動
 * 內含 6 大實戰升級（新版 A）：
 *   1. 💳 金融級緊湊總覽儀表板：總花費、人均分攤、多色分類佔比條、人數快設膠囊
 *   2. 🎯 旅程總預算進度條：同時顯示「使用 % 數」、「剩餘 / 超支金額」與「預算上限」並自動存雲端
 *   3. 🏷️ 新版 A 橫滑雙行分類膠囊：每顆同時呈現「圖示＋分類＋% 數」與「台幣金額」，點擊立即快篩
 *   4. 📊 雙視圖切換（「📋 明細」⇄「📊 分組」折疊查帳）＋ 標題列整合「👀 公開 / 🔒 共編」開關
 *   5. ✏️ 正中央快編視窗：8 大分類大圖示快選、幣別即時匯率、多人數明細即時試算、備選不計入切換
 *   6. 📋 一鍵複製「LINE 旅遊花費總結」＋ Vue post-flush 零閃爍渲染 ＋ 預覽隱藏原始切換鈕
 * ============================================================================
 */
(() => {
  'use strict';

  // 防止重複載入
  if (window.__SMART_EXPENSE_PLUGIN_LOADED__) return;
  window.__SMART_EXPENSE_PLUGIN_LOADED__ = true;

  // ==========================================================================
  // 1. 常數設定與外掛獨立狀態管理
  // ==========================================================================
  const CATEGORIES = [
    { name: '機票', icon: '✈️', color: '#3b82f6' },
    { name: '住宿', icon: '🏨', color: '#8b5cf6' },
    { name: '交通', icon: '🚅', color: '#10b981' },
    { name: '餐飲', icon: '🍔', color: '#f59e0b' },
    { name: '門票', icon: '🎟️', color: '#f43f5e' },
    { name: '購物', icon: '🛍️', color: '#ec4899' },
    { name: '娛樂', icon: '🎡', color: '#06b6d4' },
    { name: '其他', icon: '📄', color: '#64748b' }
  ];

  const PAX_TYPES = [
    { key: 'adult',   label: '👨 大人', short: '大人(13+)', color: '#2563eb' },
    { key: 'elder',   label: '👴 長者', short: '長者(65+)', color: '#7c3aed' },
    { key: 'child',   label: '👦 小孩', short: '小孩(6-12)', color: '#059669' },
    { key: 'toddler', label: '👶 幼兒', short: '幼兒(2-6)', color: '#d97706' },
    { key: 'infant',  label: '🍼 嬰兒', short: '嬰兒(0-2)', color: '#db2777' },
    { key: 'single',  label: '🏷️ 單筆', short: '單筆(不乘人數)', color: '#475569' }
  ];

  const FALLBACK_RATES = {
    TWD: 1, JPY: 0.212, KRW: 0.0235, USD: 31.5, THB: 0.88,
    EUR: 34.2, HKD: 4.02, MOP: 3.9, AUD: 20.5, GBP: 40.1, CNY: 4.35
  };

  const FALLBACK_CURRENCIES = [
    { code: 'TWD', name: '台幣', flag: '🇹🇼' },
    { code: 'JPY', name: '日圓', flag: '🇯🇵' },
    { code: 'KRW', name: '韓元', flag: '🇰🇷' },
    { code: 'USD', name: '美金', flag: '🇺🇸' },
    { code: 'THB', name: '泰銖', flag: '🇹🇭' },
    { code: 'EUR', name: '歐元', flag: '🇪🇺' },
    { code: 'HKD', name: '港幣', flag: '🇭🇰' },
    { code: 'MOP', name: '澳門幣', flag: '🇲🇴' },
    { code: 'AUD', name: '澳幣', flag: '🇦🇺' },
    { code: 'GBP', name: '英鎊', flag: '🇬🇧' },
    { code: 'CNY', name: '人民幣', flag: '🇨🇳' }
  ];

  const state = {
    vm: null,
    proMode: true,           // 編輯模式下暫看原始花費頁開關（預覽與分享一律強制為 true）
    settingsOpen: false,     // 編輯模式右上角「⚙️」展開狀態
    viewMode: 'list',        // 'list' (明細) | 'group' (依分類分組)
    filterCat: 'ALL',        // 'ALL' | 分類名稱
    collapsedGroups: {},     // 分組模式收合狀態 { [catName]: true }
    activeModal: null,       // 'edit' | 'pax' | 'budget' | null
    editDraft: null,         // 新增 / 編輯花費草稿
    editOriginalId: null,    // null 代表新增，其餘為現有項目 ID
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
  // 2. 通用計算、幣別、人數與 LINE 總結工具函式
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

  function genId(prefix = 'ep_') {
    return prefix + Math.random().toString(36).slice(2, 11);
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

  function ensureExpenseSettings() {
    const td = state.vm?.tripData;
    if (!td) return { isPublic: false, pax: { adult: 0, elder: 0, child: 0, toddler: 0, infant: 0 }, budgetTWD: 0 };
    if (!td.expenseSettings || typeof td.expenseSettings !== 'object') {
      td.expenseSettings = {
        isPublic: false,
        pax: { adult: 0, elder: 0, child: 0, toddler: 0, infant: 0 },
        currency: 'TWD',
        budgetTWD: 0
      };
    }
    if (!td.expenseSettings.pax || typeof td.expenseSettings.pax !== 'object') {
      td.expenseSettings.pax = { adult: 0, elder: 0, child: 0, toddler: 0, infant: 0 };
    }
    ['adult', 'elder', 'child', 'toddler', 'infant'].forEach(k => {
      if (td.expenseSettings.pax[k] === undefined || td.expenseSettings.pax[k] === null) {
        td.expenseSettings.pax[k] = 0;
      }
    });
    return td.expenseSettings;
  }

  function getPax() {
    const pax = state.vm?.tripData?.expenseSettings?.pax || {};
    return {
      adult: Math.max(0, Number(pax.adult) || 0),
      elder: Math.max(0, Number(pax.elder) || 0),
      child: Math.max(0, Number(pax.child) || 0),
      toddler: Math.max(0, Number(pax.toddler) || 0),
      infant: Math.max(0, Number(pax.infant) || 0)
    };
  }

  function getBudgetTWD() {
    return Math.max(0, Number(state.vm?.tripData?.expenseSettings?.budgetTWD) || 0);
  }

  function getRatesMap() {
    return state.vm?.availableRates || FALLBACK_RATES;
  }

  function getCurrencyList() {
    return Array.isArray(state.vm?.currencyList) && state.vm.currencyList.length > 0
      ? state.vm.currencyList
      : FALLBACK_CURRENCIES;
  }

  function detectCurrencyByDest(dest) {
    if (typeof state.vm?.detectCurrencyByDestination === 'function') {
      return state.vm.detectCurrencyByDestination(dest);
    }
    const d = String(dest || '').toUpperCase();
    if (d.includes('日') || d.includes('東京') || d.includes('大阪') || d.includes('沖繩') || d.includes('北海道') || d.includes('京都') || d.includes('福岡') || d.includes('仙台')) return 'JPY';
    if (d.includes('韓') || d.includes('首爾') || d.includes('釜山') || d.includes('濟州')) return 'KRW';
    if (d.includes('泰') || d.includes('曼谷') || d.includes('清邁')) return 'THB';
    if (d.includes('美') || d.includes('紐約') || d.includes('洛杉磯')) return 'USD';
    if (d.includes('歐') || d.includes('法') || d.includes('德') || d.includes('義') || d.includes('瑞')) return 'EUR';
    if (d.includes('港') && !d.includes('連港')) return 'HKD';
    if (d.includes('澳門')) return 'MOP';
    if (d.includes('澳')) return 'AUD';
    if (d.includes('英') || d.includes('倫敦')) return 'GBP';
    if (d.includes('中') || d.includes('上海') || d.includes('北京')) return 'CNY';
    return 'TWD';
  }

  function getCatMeta(catName) {
    return CATEGORIES.find(c => c.name === catName) || CATEGORIES[CATEGORIES.length - 1];
  }

  function getPaxMeta(typeKey) {
    return PAX_TYPES.find(p => p.key === typeKey) || PAX_TYPES[PAX_TYPES.length - 1];
  }

  function getMult(typeKey) {
    if (typeKey === 'single') return 1;
    const p = getPax();
    return Math.max(0, Number(p[typeKey]) || 0);
  }

  function getPaxShortText() {
    const p = getPax();
    const adults = p.adult + p.elder;
    const kids = p.child + p.toddler + p.infant;
    const parts = [];
    if (adults > 0) parts.push(`${adults}大`);
    if (kids > 0) parts.push(`${kids}小`);
    return parts.length > 0 ? parts.join('') : '設定人數';
  }

  function getHeadcount() {
    const p = getPax();
    return p.adult + p.elder + p.child + p.toddler + p.infant;
  }

  function fmtMoney(val, code = 'TWD') {
    const n = Number(val) || 0;
    try {
      const digits = (code === 'TWD' || code === 'JPY' || code === 'KRW') ? 0 : 2;
      return new Intl.NumberFormat('zh-TW', {
        style: 'currency',
        currency: code,
        maximumFractionDigits: digits
      }).format(n);
    } catch (e) {
      return `${code} ${Math.round(n).toLocaleString('zh-TW')}`;
    }
  }

  function calcExpForeign(exp) {
    const details = Array.isArray(exp?.details) ? exp.details : [];
    return details.reduce((sum, d) => sum + (Number(d?.price) || 0) * getMult(d?.type || 'single'), 0);
  }

  function calcExpTWD(exp) {
    const foreign = calcExpForeign(exp);
    const rate = exp?.currency === 'TWD'
      ? 1
      : ((exp?.exchangeRate !== undefined && exp?.exchangeRate !== null && exp?.exchangeRate !== '')
        ? Number(exp.exchangeRate)
        : (Number(getRatesMap()[exp?.currency || 'TWD']) || 1));
    return Math.round(foreign * (isNaN(rate) ? 1 : rate));
  }

  function computeSummary() {
    const all = Array.isArray(state.vm?.tripData?.expenses)
      ? state.vm.tripData.expenses.filter(Boolean)
      : [];
    const included = all.filter(e => e.isIncluded !== false);
    const totalTWD = included.reduce((s, e) => s + calcExpTWD(e), 0);

    const byCat = CATEGORIES.map(cat => {
      const catAll = all.filter(e => (e.category || '其他') === cat.name);
      const amount = catAll
        .filter(e => e.isIncluded !== false)
        .reduce((s, e) => s + calcExpTWD(e), 0);
      const pct = totalTWD > 0 ? Math.round((amount / totalTWD) * 100) : 0;
      return { ...cat, count: catAll.length, amount, pct };
    })
      .filter(c => c.count > 0)
      .sort((a, b) => b.amount - a.amount || b.count - a.count);

    // 若目前選中的篩選分類已沒有項目，自動切回 ALL
    if (state.filterCat !== 'ALL' && !byCat.some(c => c.name === state.filterCat)) {
      state.filterCat = 'ALL';
    }

    const filtered = state.filterCat === 'ALL'
      ? all
      : all.filter(e => (e.category || '其他') === state.filterCat);
    const filteredTWD = filtered
      .filter(e => e.isIncluded !== false)
      .reduce((s, e) => s + calcExpTWD(e), 0);

    const headcount = getHeadcount();
    const perPersonTWD = headcount > 0 ? Math.round(totalTWD / headcount) : 0;

    return { all, included, totalTWD, filtered, filteredTWD, headcount, perPersonTWD, byCat };
  }

  function buildLineSummaryText(sum) {
    const tripName = state.vm?.tripData?.tripName || '旅遊行程';
    const budgetTWD = getBudgetTWD();
    const lines = [
      `💸 旅遊花費總結（${tripName}）`,
      `總計：${fmtMoney(sum.totalTWD, 'TWD')}${sum.headcount > 0 ? `（共 ${getPaxShortText()}，人均約 ${fmtMoney(sum.perPersonTWD, 'TWD')}）` : ''}`
    ];
    if (budgetTWD > 0) {
      const pct = Math.round((sum.totalTWD / budgetTWD) * 100);
      const diff = budgetTWD - sum.totalTWD;
      lines.push(diff >= 0
        ? `🎯 預算：${fmtMoney(budgetTWD, 'TWD')}（已用 ${pct}%，剩餘 ${fmtMoney(diff, 'TWD')}）`
        : `🎯 預算：${fmtMoney(budgetTWD, 'TWD')}（已達 ${pct}%，超支 ${fmtMoney(Math.abs(diff), 'TWD')}）`);
    }
    lines.push('──────────');
    sum.byCat.forEach(c => {
      if (c.amount > 0) {
        lines.push(`${c.icon} ${c.name}：${fmtMoney(c.amount, 'TWD')} (${c.pct}%)`);
      }
    });
    return lines.join('\n');
  }

  // ==========================================================================
  // 3. 獨立樣式注入（#sep-inline-stage 與 #sep-overlay-root 專屬命名空間）
  // ==========================================================================
  function injectStyles() {
    if (document.getElementById('sep-plugin-styles')) return;
    const style = document.createElement('style');
    style.id = 'sep-plugin-styles';
    style.textContent = `
      [data-sep-hidden="1"] {
        display: none !important;
      }

      #sep-inline-stage, #sep-inline-stage *,
      #sep-overlay-root, #sep-overlay-root * {
        box-sizing: border-box;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang TC", "Microsoft JhengHei", sans-serif;
        -webkit-tap-highlight-color: transparent;
      }

      .sep-tnum { font-variant-numeric: tabular-nums; }
      .sep-no-scroll::-webkit-scrollbar { display: none; }
      .sep-no-scroll { -ms-overflow-style: none; scrollbar-width: none; }

      #sep-inline-stage {
        width: 100%;
        padding: 0 4px 28px;
      }
      @media (min-width: 768px) {
        #sep-inline-stage { padding: 0 0 32px; }
      }

      /* 頂部標題與控制列 */
      .sep-topbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        margin-bottom: 8px;
        padding: 0 2px;
      }
      .sep-title-group {
        display: flex;
        align-items: center;
        gap: 7px;
        min-width: 0;
        flex: 1;
      }
      .sep-title {
        margin: 0;
        font-size: 16.5px;
        font-weight: 900;
        color: #0f172a;
        display: flex;
        align-items: center;
        gap: 4px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      @media (min-width: 520px) {
        .sep-title { font-size: 19.5px; }
      }
      .sep-seg-toggle {
        display: inline-flex;
        background: #e2e8f0;
        padding: 2px;
        border-radius: 9px;
        gap: 2px;
        flex-shrink: 0;
      }
      .sep-seg-opt {
        border: none;
        background: transparent;
        color: #475569;
        border-radius: 7px;
        padding: 3px 8px;
        font-size: 11px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
        transition: all 0.14s ease;
      }
      .sep-seg-opt.sep-active {
        background: #ffffff;
        color: #0f172a;
        box-shadow: 0 1px 4px rgba(15, 23, 42, 0.1);
      }

      .sep-top-actions {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-shrink: 0;
      }
      .sep-desktop-only { display: none; }
      .sep-mobile-only { display: inline; }
      @media (min-width: 520px) {
        .sep-desktop-only { display: inline; }
        .sep-mobile-only { display: none; }
      }

      .sep-btn-ghost {
        height: 29px;
        border: 1.5px solid #cbd5e1;
        background: #ffffff;
        color: #334155;
        border-radius: 10px;
        padding: 0 8px;
        font-size: 11px;
        font-weight: 900;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 3px;
        white-space: nowrap;
        box-shadow: 0 1px 4px rgba(15, 23, 42, 0.05);
        transition: all 0.14s ease;
      }
      .sep-btn-ghost:hover { background: #f1f5f9; }
      .sep-btn-ghost.sep-on {
        background: #0f172a;
        border-color: #0f172a;
        color: #ffffff;
      }
      .sep-btn-ghost.sep-pub {
        background: #ecfdf5;
        border-color: #a7f3d0;
        color: #047857;
      }

      .sep-btn-add {
        height: 29px;
        border: none;
        background: linear-gradient(135deg, #10b981, #059669);
        color: #ffffff;
        border-radius: 10px;
        padding: 0 11px;
        font-size: 11.5px;
        font-weight: 900;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 3px;
        white-space: nowrap;
        box-shadow: 0 3px 10px rgba(5, 150, 105, 0.28);
        transition: transform 0.14s ease, filter 0.14s ease;
      }
      .sep-btn-add:hover { filter: brightness(1.06); transform: translateY(-1px); }

      /* 設定面板與原始模式橫幅 */
      .sep-mode-banner {
        background: linear-gradient(135deg, #ecfdf5, #d1fae5);
        border: 1.5px solid #6ee7b7;
        border-radius: 16px;
        padding: 10px 14px;
        margin-bottom: 12px;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .sep-mode-banner-text {
        font-size: 12px;
        font-weight: 800;
        color: #065f46;
      }
      .sep-mode-banner-btn {
        border: none;
        background: #059669;
        color: #ffffff;
        border-radius: 10px;
        padding: 6px 12px;
        font-size: 12px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
      }

      .sep-settings-panel {
        background: #ffffff;
        border: 1.5px solid #e2e8f0;
        border-radius: 14px;
        padding: 9px 12px;
        margin-bottom: 9px;
        box-shadow: 0 6px 18px rgba(15, 23, 42, 0.06);
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .sep-raw-link {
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
      .sep-raw-link:hover { background: #e2e8f0; }

      /* 💳 深邃藍綠金融級緊湊總覽儀表板 */
      .sep-dash {
        background: linear-gradient(135deg, #0f172a 0%, #1e293b 52%, #0f766e 100%);
        color: #ffffff;
        border-radius: 19px;
        padding: 11px 14px;
        margin-bottom: 9px;
        box-shadow: 0 10px 26px rgba(15, 23, 42, 0.22);
        border: 1px solid rgba(255, 255, 255, 0.1);
      }
      .sep-dash-top {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 8px;
      }
      .sep-dash-left { min-width: 0; flex: 1; }
      .sep-dash-scope {
        font-size: 11px;
        font-weight: 800;
        color: #a7f3d0;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 5px;
      }
      .sep-dash-per {
        color: rgba(255, 255, 255, 0.78);
        font-weight: 700;
      }
      .sep-dash-twd {
        font-size: 24px;
        font-weight: 900;
        color: #fef08a;
        line-height: 1.12;
        margin-top: 2px;
      }
      @media (min-width: 520px) {
        .sep-dash-twd { font-size: 27px; }
      }
      .sep-dash-actions {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-shrink: 0;
        padding-top: 2px;
      }
      .sep-dash-btn {
        border: 1px solid rgba(255, 255, 255, 0.24);
        background: rgba(255, 255, 255, 0.15);
        color: #ffffff;
        border-radius: 9px;
        padding: 4px 8px;
        font-size: 11px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
        transition: background 0.14s ease;
      }
      .sep-dash-btn:hover { background: rgba(255, 255, 255, 0.26); }
      .sep-dash-btn.sep-static { cursor: default; }
      .sep-dash-btn.sep-static:hover { background: rgba(255, 255, 255, 0.15); }
      .sep-dash-btn.sep-yellow {
        background: #fde047;
        border-color: #fde047;
        color: #0f172a;
      }
      .sep-dash-btn.sep-yellow:hover { background: #facc15; }

      /* 🎯 預算進度條（同時呈現 % 數與剩餘/超支及上限金額） */
      .sep-budget-btn {
        width: 100%;
        border: none;
        border-top: 1px solid rgba(255, 255, 255, 0.14);
        background: transparent;
        padding: 8px 0 0;
        margin-top: 8px;
        text-align: left;
        cursor: pointer;
        display: block;
      }
      .sep-budget-btn.sep-static { cursor: default; }
      .sep-budget-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 11px;
        font-weight: 800;
      }
      .sep-budget-track {
        width: 100%;
        height: 5px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.18);
        overflow: hidden;
        margin-top: 5px;
      }
      .sep-budget-fill {
        height: 100%;
        border-radius: 999px;
        transition: width 0.3s ease;
      }
      .sep-budget-set-row {
        display: flex;
        justify-content: flex-end;
        margin-top: 5px;
      }
      .sep-budget-set-pill {
        border: 1px solid rgba(255, 255, 255, 0.24);
        background: rgba(255, 255, 255, 0.12);
        color: #a7f3d0;
        border-radius: 999px;
        padding: 2px 9px;
        font-size: 10.5px;
        font-weight: 900;
        cursor: pointer;
      }
      .sep-budget-set-pill:hover { background: rgba(255, 255, 255, 0.22); }

      /* 多色分類佔比總條 */
      .sep-stack-track {
        width: 100%;
        height: 5px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.16);
        overflow: hidden;
        display: flex;
        gap: 1.5px;
        margin-top: 9px;
      }

      /* 🏷️ 新版 A：橫滑雙行分類膠囊（同時顯示 % 數與台幣金額） */
      .sep-cat-strip {
        display: flex;
        align-items: stretch;
        gap: 6px;
        overflow-x: auto;
        padding: 2px 2px 9px;
        touch-action: pan-x pan-y;
      }
      .sep-cat-chip {
        flex-shrink: 0;
        border: 1.5px solid #e2e8f0;
        background: #ffffff;
        color: #334155;
        border-radius: 13px;
        padding: 6px 10px;
        text-align: left;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: 2px;
        box-shadow: 0 2px 6px rgba(15, 23, 42, 0.04);
        transition: transform 0.14s ease, box-shadow 0.14s ease;
      }
      .sep-cat-chip:hover { transform: translateY(-1px); }
      .sep-cat-chip.sep-active-all {
        background: #0f172a;
        border-color: #0f172a;
        color: #ffffff;
      }
      .sep-cat-line1 {
        display: flex;
        align-items: center;
        gap: 4px;
        font-size: 11px;
        font-weight: 800;
        white-space: nowrap;
      }
      .sep-cat-dot {
        width: 7px;
        height: 7px;
        border-radius: 999px;
        flex-shrink: 0;
      }
      .sep-cat-line2 {
        font-size: 12px;
        font-weight: 900;
        white-space: nowrap;
      }

      /* 帳目卡片列表 */
      .sep-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .sep-card {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 18px;
        padding: 11px 12px;
        box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04);
        transition: box-shadow 0.15s ease;
      }
      .sep-card:hover { box-shadow: 0 6px 18px rgba(15, 23, 42, 0.07); }
      .sep-card.sep-excluded {
        border-style: dashed;
        border-color: #cbd5e1;
        background: #f8fafc;
        opacity: 0.72;
      }
      .sep-card-row {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 10px;
      }
      .sep-card-left {
        display: flex;
        align-items: flex-start;
        gap: 10px;
        min-width: 0;
        flex: 1;
      }
      .sep-cat-badge {
        width: 38px;
        height: 38px;
        border-radius: 12px;
        border: 1px solid;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 18px;
        flex-shrink: 0;
      }
      .sep-card-info {
        min-width: 0;
        flex: 1;
      }
      .sep-card-name-row {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 5px;
      }
      .sep-card-name {
        font-size: 14.5px;
        font-weight: 900;
        color: #0f172a;
        line-height: 1.3;
        word-break: break-word;
      }
      .sep-excluded .sep-card-name {
        color: #94a3b8;
        text-decoration: line-through;
      }
      .sep-excl-tag {
        font-size: 9.5px;
        font-weight: 900;
        background: #e2e8f0;
        color: #475569;
        padding: 1px 6px;
        border-radius: 6px;
        white-space: nowrap;
      }
      .sep-detail-pills {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        margin-top: 5px;
      }
      .sep-detail-pill {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 7px;
        padding: 2px 6px;
        font-size: 10.5px;
        font-weight: 800;
        color: #475569;
      }
      .sep-card-memo {
        font-size: 11.5px;
        font-weight: 700;
        color: #64748b;
        margin-top: 5px;
        line-height: 1.4;
        word-break: break-word;
      }

      .sep-card-right {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 3px;
        flex-shrink: 0;
        text-align: right;
      }
      .sep-card-twd {
        font-size: 15.5px;
        font-weight: 900;
        color: #0f172a;
        line-height: 1.15;
      }
      .sep-excluded .sep-card-twd { color: #94a3b8; }
      .sep-card-foreign {
        font-size: 10.5px;
        font-weight: 800;
        color: #64748b;
      }
      .sep-card-tools {
        display: flex;
        align-items: center;
        gap: 3px;
        margin-top: 3px;
      }
      .sep-mini-btn {
        width: 24px;
        height: 24px;
        border: none;
        border-radius: 7px;
        background: #f1f5f9;
        color: #475569;
        font-size: 11px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .sep-mini-btn:hover:not(:disabled) { background: #e2e8f0; color: #0f172a; }
      .sep-mini-btn:disabled { opacity: 0.28; cursor: not-allowed; }
      .sep-mini-btn.sep-del:hover { background: #fee2e2; color: #dc2626; }

      /* 分組折疊視圖 */
      .sep-group-card {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 18px;
        overflow: hidden;
        box-shadow: 0 3px 12px rgba(15, 23, 42, 0.04);
      }
      .sep-group-head {
        width: 100%;
        border: none;
        padding: 10px 13px;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        text-align: left;
      }
      .sep-group-body {
        padding: 8px;
        background: #f8fafc;
        display: flex;
        flex-direction: column;
        gap: 7px;
      }

      /* 空狀態 */
      .sep-empty-box {
        background: #ffffff;
        border: 2px dashed #cbd5e1;
        border-radius: 22px;
        padding: 34px 18px;
        text-align: center;
      }

      /* ====================================================================
       * 正中央彈窗樣式（記帳快編 / 調整人數 / 設定預算）
       * ==================================================================== */
      .sep-backdrop {
        position: fixed;
        inset: 0;
        z-index: 730;
        background: rgba(15, 23, 42, 0.68);
        backdrop-filter: blur(5px);
        -webkit-backdrop-filter: blur(5px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 12px;
        overscroll-behavior: contain;
        touch-action: none;
      }
      @keyframes sepPop {
        from { opacity: 0; transform: scale(0.95) translateY(8px); }
        to { opacity: 1; transform: scale(1) translateY(0); }
      }
      .sep-modal {
        width: 100%;
        max-width: 460px;
        max-height: 88vh;
        background: #ffffff;
        border-radius: 24px;
        overflow: hidden;
        box-shadow: 0 24px 58px rgba(15, 23, 42, 0.36);
        display: flex;
        flex-direction: column;
        animation: sepPop 0.2s cubic-bezier(0.22, 1, 0.36, 1) forwards;
      }
      .sep-modal-head {
        padding: 13px 16px;
        color: #ffffff;
        background: linear-gradient(135deg, #0f172a, #1e293b);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-shrink: 0;
      }
      .sep-modal-title {
        margin: 0;
        font-size: 15.5px;
        font-weight: 900;
      }
      .sep-modal-close {
        width: 32px;
        height: 32px;
        border: none;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.18);
        color: #ffffff;
        font-size: 16px;
        font-weight: 900;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .sep-modal-close:hover { background: rgba(255, 255, 255, 0.32); }
      .sep-modal-body {
        padding: 14px;
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
        overscroll-behavior: contain;
        touch-action: pan-y;
        background: #f8fafc;
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .sep-modal-body > * { flex-shrink: 0; }
      .sep-modal-foot {
        padding: 11px 15px;
        background: #ffffff;
        border-top: 1px solid #e2e8f0;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-shrink: 0;
      }

      .sep-form-card {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 16px;
        padding: 11px 12px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .sep-field label {
        display: block;
        font-size: 11px;
        font-weight: 800;
        color: #64748b;
        margin-bottom: 4px;
      }
      .sep-input, .sep-select, .sep-textarea {
        width: 100%;
        border: 1.5px solid #cbd5e1;
        border-radius: 10px;
        padding: 8px 10px;
        font-size: 13px;
        font-weight: 800;
        color: #0f172a;
        background: #ffffff;
        outline: none;
      }
      .sep-input:focus, .sep-select:focus, .sep-textarea:focus {
        border-color: #059669;
      }
      .sep-textarea {
        resize: vertical;
        min-height: 54px;
        line-height: 1.45;
      }

      .sep-cat-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 6px;
      }
      .sep-cat-opt {
        border: 1.5px solid #e2e8f0;
        background: #f8fafc;
        color: #475569;
        border-radius: 12px;
        padding: 7px 4px;
        text-align: center;
        cursor: pointer;
        transition: all 0.14s ease;
      }

      .sep-curr-row {
        display: flex;
        gap: 5px;
        overflow-x: auto;
        padding-bottom: 2px;
      }
      .sep-curr-pill {
        flex-shrink: 0;
        border: 1.5px solid #e2e8f0;
        background: #f8fafc;
        color: #475569;
        border-radius: 9px;
        padding: 4px 8px;
        font-size: 11px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
      }
      .sep-curr-pill.sep-active {
        background: #0f172a;
        border-color: #0f172a;
        color: #ffffff;
      }

      .sep-pax-row {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 13px;
        padding: 9px 12px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .sep-stepper {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .sep-step-btn {
        width: 32px;
        height: 32px;
        border: 1.5px solid #cbd5e1;
        background: #f8fafc;
        color: #0f172a;
        border-radius: 9px;
        font-size: 17px;
        font-weight: 900;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .sep-step-btn:hover { background: #e2e8f0; }

      .sep-preset-row {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 6px;
      }
      .sep-preset-pill {
        border: 1px solid #cbd5e1;
        background: #ffffff;
        color: #334155;
        border-radius: 999px;
        padding: 5px 11px;
        font-size: 12px;
        font-weight: 800;
        cursor: pointer;
      }
      .sep-preset-pill:hover { background: #ecfdf5; border-color: #6ee7b7; color: #047857; }

      .sep-btn-save {
        border: none;
        background: linear-gradient(135deg, #10b981, #059669);
        color: #ffffff;
        border-radius: 12px;
        padding: 9px 18px;
        font-size: 13px;
        font-weight: 900;
        cursor: pointer;
        box-shadow: 0 4px 12px rgba(5, 150, 105, 0.26);
        white-space: nowrap;
      }
      .sep-btn-cancel {
        border: 1.5px solid #cbd5e1;
        background: #ffffff;
        color: #475569;
        border-radius: 12px;
        padding: 8px 14px;
        font-size: 12px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
      }
      .sep-btn-danger {
        border: none;
        background: #fff1f2;
        color: #e11d48;
        border-radius: 12px;
        padding: 8px 12px;
        font-size: 12px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
      }

      /* 底部提示條 */
      .sep-toast {
        position: fixed;
        left: 50%;
        bottom: 72px;
        transform: translateX(-50%) translateY(16px);
        z-index: 945;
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
      .sep-toast.sep-show {
        opacity: 1;
        transform: translateX(-50%) translateY(0);
      }

      @media print {
        #sep-inline-stage, #sep-overlay-root { display: none !important; }
      }
    `;
    document.head.appendChild(style);
  }

  // ==========================================================================
  // 4. 建立獨立浮層容器（Toast ＋ 正中央彈窗）
  // ==========================================================================
  function ensureOverlayDom() {
    if (document.getElementById('sep-overlay-root')) return;
    overlayRootEl = document.createElement('div');
    overlayRootEl.id = 'sep-overlay-root';

    toastEl = document.createElement('div');
    toastEl.className = 'sep-toast';

    modalHostEl = document.createElement('div');
    modalHostEl.id = 'sep-modal-host';

    overlayRootEl.appendChild(toastEl);
    overlayRootEl.appendChild(modalHostEl);
    document.body.appendChild(overlayRootEl);

    modalHostEl.addEventListener('click', handleGlobalClick);
    modalHostEl.addEventListener('input', handleModalInput);
    modalHostEl.addEventListener('change', handleModalChange);
    modalHostEl.addEventListener('keydown', handleModalKeydown);
  }

  function showToast(msg) {
    if (!toastEl) return;
    if (state.toastTimer) clearTimeout(state.toastTimer);
    toastEl.textContent = msg;
    toastEl.classList.add('sep-show');
    state.toastTimer = setTimeout(() => {
      toastEl.classList.remove('sep-show');
    }, 2300);
  }

  function lockScroll() {
    if (state.activeModal) return;
    state.bodyPrevOverflow = document.body.style.overflow;
    state.htmlPrevOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
  }

  function unlockScroll() {
    document.body.style.overflow = state.bodyPrevOverflow || '';
    document.documentElement.style.overflow = state.htmlPrevOverflow || '';
  }

  function closeModal() {
    if (!state.activeModal) return;
    state.activeModal = null;
    state.editDraft = null;
    state.editOriginalId = null;
    if (modalHostEl) modalHostEl.innerHTML = '';
    unlockScroll();
  }

  // ==========================================================================
  // 5. 定位原生【花費】區塊並掛載獨立舞台 #sep-inline-stage
  // ==========================================================================
  function findNativeExpenseView() {
    const appEl = document.getElementById('app');
    if (!appEl) return null;
    const h2List = appEl.querySelectorAll('h2');
    for (const h2 of h2List) {
      if (h2.closest('#sep-inline-stage')) continue;
      const txt = h2.textContent || '';
      if (txt.includes('預算與花費總覽') || txt.includes('花費總覽')) {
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
    let stage = document.getElementById('sep-inline-stage');
    if (!stage) {
      stage = document.createElement('div');
      stage.id = 'sep-inline-stage';
      stage.addEventListener('click', handleGlobalClick);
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
    const prevCatLeft = document.getElementById('sep-cat-strip')?.scrollLeft || 0;
    state.lastStageHtml = html;
    stage.innerHTML = html;
    const newCatEl = document.getElementById('sep-cat-strip');
    if (newCatEl) newCatEl.scrollLeft = prevCatLeft;
  }

  function cleanupInlineStage() {
    if (state.nativeViewEl) {
      if (state.nativeViewEl.isConnected) {
        try { state.nativeViewEl.removeAttribute('data-sep-hidden'); } catch (e) {}
      }
      state.nativeViewEl = null;
    }
    const stage = document.getElementById('sep-inline-stage');
    if (stage) stage.remove();
    state.lastStageHtml = '';
  }

  // ==========================================================================
  // 6. 渲染單筆花費卡片 ＆ 分類分組折疊視圖
  // ==========================================================================
  function renderExpenseCard(exp, origIdx, totalLen) {
    if (!exp) return '';
    const vm = state.vm;
    const meta = getCatMeta(exp.category);
    const twd = calcExpTWD(exp);
    const foreign = calcExpForeign(exp);
    const curr = exp.currency || 'TWD';
    const excluded = exp.isIncluded === false;
    const details = Array.isArray(exp.details) ? exp.details : [];

    const detailsHtml = details.map(d => {
      const pm = getPaxMeta(d?.type || 'single');
      return `
        <span class="sep-detail-pill sep-tnum">
          <span style="color:${pm.color};">${esc(pm.label)}</span>
          <span>${esc(fmtMoney(d?.price || 0, curr))}×${getMult(d?.type || 'single')}</span>
        </span>
      `;
    }).join('');

    const toolsHtml = vm.isEditor
      ? `
        <div class="sep-card-tools">
          ${state.viewMode === 'list' && state.filterCat === 'ALL' && totalLen > 1 ? `
            <button type="button" class="sep-mini-btn" data-act="move-up" data-idx="${origIdx}" ${origIdx === 0 ? 'disabled' : ''} title="上移">⬆️</button>
            <button type="button" class="sep-mini-btn" data-act="move-down" data-idx="${origIdx}" ${origIdx >= totalLen - 1 ? 'disabled' : ''} title="下移">⬇️</button>
          ` : ''}
          <button type="button" class="sep-mini-btn" data-act="open-edit" data-id="${esc(exp.id)}" title="編輯花費">✏️</button>
          <button type="button" class="sep-mini-btn sep-del" data-act="delete-exp" data-id="${esc(exp.id)}" title="刪除">✕</button>
        </div>
      `
      : '';

    return `
      <div class="sep-card ${excluded ? 'sep-excluded' : ''}">
        <div class="sep-card-row">
          <div class="sep-card-left">
            <div class="sep-cat-badge" style="background:${meta.color}16;border-color:${meta.color}38;">
              ${meta.icon}
            </div>
            <div class="sep-card-info">
              <div class="sep-card-name-row">
                <span class="sep-card-name">${esc(exp.name || '未命名花費')}</span>
                ${excluded ? '<span class="sep-excl-tag">不計總計</span>' : ''}
              </div>
              ${detailsHtml ? `<div class="sep-detail-pills">${detailsHtml}</div>` : ''}
              ${exp.memo ? `<div class="sep-card-memo">📝 ${esc(exp.memo)}</div>` : ''}
            </div>
          </div>

          <div class="sep-card-right">
            <div class="sep-card-twd sep-tnum">${esc(fmtMoney(twd, 'TWD'))}</div>
            ${curr !== 'TWD' ? `<div class="sep-card-foreign sep-tnum">${esc(fmtMoney(foreign, curr))}</div>` : ''}
            ${toolsHtml}
          </div>
        </div>
      </div>
    `;
  }

  function renderGroupedList(sum) {
    const groups = CATEGORIES.map(cat => ({
      ...cat,
      items: sum.filtered.filter(e => (e.category || '其他') === cat.name)
    })).filter(g => g.items.length > 0);

    return `
      <div class="sep-list">
        ${groups.map(g => {
          const subTWD = g.items
            .filter(i => i.isIncluded !== false)
            .reduce((s, i) => s + calcExpTWD(i), 0);
          const collapsed = Boolean(state.collapsedGroups[g.name]);
          return `
            <div class="sep-group-card">
              <button type="button" class="sep-group-head" data-act="toggle-group" data-cat="${esc(g.name)}"
                      style="background:${g.color}14;border-bottom:${collapsed ? 'none' : `1px solid ${g.color}2b`};">
                <div style="display:flex;align-items:center;gap:7px;">
                  <span style="font-size:16px;">${g.icon}</span>
                  <span style="font-size:14px;font-weight:900;color:#0f172a;">${esc(g.name)}</span>
                  <span style="font-size:10.5px;font-weight:900;background:#ffffff;border:1px solid #e2e8f0;color:#475569;padding:1px 7px;border-radius:999px;">${g.items.length}筆</span>
                </div>
                <div style="display:flex;align-items:center;gap:8px;">
                  <span class="sep-tnum" style="font-size:14px;font-weight:900;color:#0f172a;">${esc(fmtMoney(subTWD, 'TWD'))}</span>
                  <span style="font-size:10px;color:#64748b;">${collapsed ? '▼' : '▲'}</span>
                </div>
              </button>
              ${!collapsed ? `
                <div class="sep-group-body">
                  ${g.items.map(item => renderExpenseCard(item, sum.all.indexOf(item), sum.all.length)).join('')}
                </div>
              ` : ''}
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  // ==========================================================================
  // 7. 渲染花費主舞台（新版 A：金融看板 ＋ 預算進度條 ＋ 橫滑雙行分類膠囊）
  // ==========================================================================
  function renderExpenseStageNow(retryCount = 0) {
    const vm = state.vm;
    if (!vm || vm.appState !== 'TRIP' || vm.currentView !== '花費') {
      cleanupInlineStage();
      return;
    }

    const nativeViewEl = findNativeExpenseView();
    if (!nativeViewEl) {
      if (retryCount < 25) {
        requestAnimationFrame(() => renderExpenseStageNow(retryCount + 1));
      }
      return;
    }
    state.nativeViewEl = nativeViewEl;
    const stage = ensureInlineStage(nativeViewEl);

    // 預覽與親友分享連結：一律強制呈現優化新版，絕不露出原始版面切換
    const effectiveProMode = vm.isEditor ? state.proMode : true;

    if (vm.isEditor && !effectiveProMode) {
      nativeViewEl.removeAttribute('data-sep-hidden');
      setStageHtml(stage, `
        <div class="sep-mode-banner">
          <div class="sep-mode-banner-text">📋 目前暫時顯示原始花費頁面（預覽與分享連結一律呈現優化新版）</div>
          <button type="button" class="sep-mode-banner-btn" data-act="mode-pro">✨ 返回新版花費</button>
        </div>
      `);
      return;
    }

    try {
      const sum = computeSummary();
      const budgetTWD = getBudgetTWD();
      const isPublic = Boolean(vm.tripData?.expenseSettings?.isPublic);
      const displayTWD = state.filterCat === 'ALL' ? sum.totalTWD : sum.filteredTWD;
      const scopeTitle = state.filterCat === 'ALL'
        ? '預估總開銷'
        : `${getCatMeta(state.filterCat).icon} ${state.filterCat}分類小計`;

      // 🎯 預算進度條（同時呈現 % 數 ＋ 剩餘/超支金額 ＋ 上限金額）
      let budgetHtml = '';
      if (budgetTWD > 0) {
        const pct = Math.round((sum.totalTWD / budgetTWD) * 100);
        const barW = Math.min(100, Math.max(0, pct));
        const diff = budgetTWD - sum.totalTWD;
        const isOver = diff < 0;
        const fillGrad = isOver
          ? 'linear-gradient(90deg,#fb7185,#f43f5e)'
          : (pct >= 85 ? 'linear-gradient(90deg,#facc15,#fb923c)' : 'linear-gradient(90deg,#34d399,#2dd4bf)');
        budgetHtml = `
          <button type="button" class="sep-budget-btn ${vm.isEditor ? '' : 'sep-static'}" ${vm.isEditor ? 'data-act="open-budget"' : ''}>
            <div class="sep-budget-row sep-tnum">
              <span style="color:${isOver ? '#fecdd3' : '#a7f3d0'};">
                🎯 預算 ${pct}% · ${isOver ? `超支 ${esc(fmtMoney(Math.abs(diff), 'TWD'))}` : `剩 ${esc(fmtMoney(diff, 'TWD'))}`}
              </span>
              <span style="color:rgba(255,255,255,0.82);">上限 ${esc(fmtMoney(budgetTWD, 'TWD'))}${vm.isEditor ? ' ✏️' : ''}</span>
            </div>
            <div class="sep-budget-track">
              <div class="sep-budget-fill" style="width:${barW}%;background:${fillGrad};"></div>
            </div>
          </button>
        `;
      } else if (vm.isEditor) {
        budgetHtml = `
          <div class="sep-budget-set-row">
            <button type="button" class="sep-budget-set-pill" data-act="open-budget">🎯 設定旅程總預算上限</button>
          </div>
        `;
      }

      // 多色分類佔比總條
      const stackSegments = sum.byCat
        .filter(c => c.amount > 0)
        .map(c => `<div style="width:${c.pct}%;background:${c.color};" title="${esc(c.name)} ${c.pct}% (${esc(fmtMoney(c.amount, 'TWD'))})"></div>`)
        .join('');

      // 🏷️ 新版 A：橫滑雙行分類膠囊（同時顯示 % 數與台幣金額）
      const catStripHtml = sum.all.length > 0
        ? `
          <div id="sep-cat-strip" class="sep-cat-strip sep-no-scroll">
            <button type="button" class="sep-cat-chip ${state.filterCat === 'ALL' ? 'sep-active-all' : ''}" data-act="filter-cat" data-cat="ALL">
              <div class="sep-cat-line1">📋 全部 (${sum.all.length})</div>
              <div class="sep-cat-line2 sep-tnum" style="color:${state.filterCat === 'ALL' ? '#fef08a' : '#0f172a'};">${esc(fmtMoney(sum.totalTWD, 'TWD'))}</div>
            </button>
            ${sum.byCat.map(c => {
              const active = state.filterCat === c.name;
              return `
                <button type="button" class="sep-cat-chip" data-act="filter-cat" data-cat="${esc(c.name)}"
                        style="${active ? `background:${c.color};border-color:${c.color};color:#ffffff;` : ''}">
                  <div class="sep-cat-line1">
                    <span class="sep-cat-dot" style="background:${active ? '#ffffff' : c.color};"></span>
                    <span>${c.icon} ${esc(c.name)}</span>
                    <span class="sep-tnum" style="opacity:0.84;">${c.pct}%</span>
                  </div>
                  <div class="sep-cat-line2 sep-tnum" style="color:${active ? '#ffffff' : '#0f172a'};">${esc(fmtMoney(c.amount, 'TWD'))}</div>
                </button>
              `;
            }).join('')}
          </div>
        `
        : '';

      // 頂部視圖切換與按鈕
      const viewToggleHtml = sum.all.length > 0
        ? `
          <div class="sep-seg-toggle">
            <button type="button" class="sep-seg-opt ${state.viewMode === 'list' ? 'sep-active' : ''}" data-act="view-mode" data-mode="list">📋 明細</button>
            <button type="button" class="sep-seg-opt ${state.viewMode === 'group' ? 'sep-active' : ''}" data-act="view-mode" data-mode="group">📊 分組</button>
          </div>
        `
        : '';

      const topActionsHtml = vm.isEditor
        ? `
          <div class="sep-top-actions">
            <button type="button" class="sep-btn-ghost ${isPublic ? 'sep-pub' : ''}" data-act="toggle-public" title="切換分享連結的訪客是否可見花費">
              ${isPublic ? '👀 公開' : '🔒 共編'}
            </button>
            <button type="button" class="sep-btn-ghost ${state.settingsOpen ? 'sep-on' : ''}" data-act="toggle-settings" title="版面選項">⚙️</button>
            <button type="button" class="sep-btn-add" data-act="open-add">
              <span>＋</span><span class="sep-desktop-only">記一筆</span><span class="sep-mobile-only">記帳</span>
            </button>
          </div>
        `
        : '';

      const settingsPanelHtml = (vm.isEditor && state.settingsOpen)
        ? `
          <div class="sep-settings-panel">
            <span style="font-size:11.5px;font-weight:700;color:#64748b;">預覽與親友分享連結一律呈現優化金融看板</span>
            <button type="button" class="sep-raw-link" data-act="mode-raw">暫時檢視原始版面</button>
          </div>
        `
        : '';

      // 明細內容區
      let contentHtml = '';
      if (sum.all.length === 0) {
        contentHtml = `
          <div class="sep-empty-box">
            <div style="font-size:40px;margin-bottom:8px;">💸</div>
            <div style="font-size:15px;font-weight:900;color:#1e293b;margin-bottom:4px;">尚未記錄任何旅遊花費</div>
            <div style="font-size:12px;font-weight:700;color:#64748b;margin-bottom:14px;">支援多幣別即時匯率、多人數自動乘法與【購物】清單一鍵轉入</div>
            ${vm.isEditor ? `<button type="button" class="sep-btn-add" data-act="open-add" style="height:38px;padding:0 18px;font-size:13px;">＋ 記錄第一筆花費</button>` : ''}
          </div>
        `;
      } else if (state.viewMode === 'group') {
        contentHtml = renderGroupedList(sum);
      } else {
        contentHtml = `
          <div class="sep-list">
            ${sum.filtered.map(item => renderExpenseCard(item, sum.all.indexOf(item), sum.all.length)).join('')}
          </div>
        `;
      }

      setStageHtml(stage, `
        <div class="sep-topbar">
          <div class="sep-title-group">
            <h2 class="sep-title">💸 花費總覽</h2>
            ${viewToggleHtml}
          </div>
          ${topActionsHtml}
        </div>

        ${settingsPanelHtml}

        <!-- 深邃金融級緊湊總覽儀表板 -->
        <div class="sep-dash">
          <div class="sep-dash-top">
            <div class="sep-dash-left">
              <div class="sep-dash-scope">
                <span>${esc(scopeTitle)}</span>
                ${sum.headcount > 0 ? `<span class="sep-dash-per sep-tnum">· 人均 ${esc(fmtMoney(sum.perPersonTWD, 'TWD'))}</span>` : ''}
              </div>
              <div class="sep-dash-twd sep-tnum">${esc(fmtMoney(displayTWD, 'TWD'))}</div>
            </div>
            <div class="sep-dash-actions">
              ${vm.isEditor ? `
                <button type="button" class="sep-dash-btn" data-act="open-pax" title="設定大人/小孩計算人數">
                  👥 ${esc(getPaxShortText())} ✏️
                </button>
              ` : (sum.headcount > 0 ? `<span class="sep-dash-btn sep-static">👥 ${esc(getPaxShortText())}</span>` : '')}
              ${sum.all.length > 0 ? `
                <button type="button" class="sep-dash-btn sep-yellow" data-act="copy-summary" title="一鍵複製花費總結貼到 LINE">
                  📋 總結
                </button>
              ` : ''}
            </div>
          </div>

          ${budgetHtml}

          ${sum.all.length > 0 ? `
            <div class="sep-stack-track">
              ${stackSegments || '<div style="width:100%;background:rgba(255,255,255,0.2);"></div>'}
            </div>
          ` : ''}
        </div>

        ${catStripHtml}
        ${contentHtml}
      `);
      nativeViewEl.setAttribute('data-sep-hidden', '1');
    } catch (err) {
      console.error('[expense-plugin] render error:', err);
      nativeViewEl.removeAttribute('data-sep-hidden');
    }
  }

  function scheduleRender(immediate = false) {
    if (immediate) {
      state.microQueued = false;
      renderExpenseStageNow(0);
      return;
    }
    if (state.microQueued) return;
    state.microQueued = true;
    Promise.resolve().then(() => {
      state.microQueued = false;
      renderExpenseStageNow(0);
    });
  }

  // ==========================================================================
  // 8. 正中央彈窗：👥 人數設定 / 🎯 總預算設定 / ✏️ 記帳快編視窗
  // ==========================================================================
  function openPaxModal() {
    if (!state.vm?.isEditor) return;
    ensureExpenseSettings();
    lockScroll();
    state.activeModal = 'pax';
    renderModal();
  }

  function openBudgetModal() {
    if (!state.vm?.isEditor) return;
    ensureExpenseSettings();
    lockScroll();
    state.activeModal = 'budget';
    renderModal();
  }

  function openEditModal(expOrNull) {
    if (!state.vm?.isEditor) return;
    const defaultCurr = detectCurrencyByDest(state.vm.tripData?.destination);
    const defaultRate = Number(getRatesMap()[defaultCurr]) || 1;

    if (expOrNull) {
      state.editOriginalId = expOrNull.id;
      const details = Array.isArray(expOrNull.details) && expOrNull.details.length > 0
        ? expOrNull.details.map(d => ({
            id: d.id || genId('dt_'),
            type: d.type || 'single',
            price: d.price !== undefined && d.price !== null ? d.price : ''
          }))
        : [{ id: genId('dt_'), type: 'single', price: '' }];
      state.editDraft = {
        category: expOrNull.category || '其他',
        name: expOrNull.name || '',
        isIncluded: expOrNull.isIncluded !== false,
        currency: expOrNull.currency || defaultCurr,
        exchangeRate: (expOrNull.exchangeRate !== undefined && expOrNull.exchangeRate !== null && expOrNull.exchangeRate !== '')
          ? Number(expOrNull.exchangeRate)
          : defaultRate,
        memo: expOrNull.memo || '',
        details
      };
    } else {
      state.editOriginalId = null;
      const defaultCat = state.filterCat !== 'ALL' ? state.filterCat : '餐飲';
      state.editDraft = {
        category: defaultCat,
        name: '',
        isIncluded: true,
        currency: defaultCurr,
        exchangeRate: defaultRate,
        memo: '',
        details: [{ id: genId('dt_'), type: getHeadcount() > 0 ? 'adult' : 'single', price: '' }]
      };
    }

    lockScroll();
    state.activeModal = 'edit';
    renderModal();
  }

  function syncDraftFromDom() {
    const d = state.editDraft;
    if (!d) return;
    const nameEl = document.getElementById('sep-f-name');
    const rateEl = document.getElementById('sep-f-rate');
    const incEl = document.getElementById('sep-f-inc');
    const memoEl = document.getElementById('sep-f-memo');
    if (nameEl) d.name = nameEl.value;
    if (rateEl) d.exchangeRate = Number(rateEl.value) || 1;
    if (incEl) d.isIncluded = incEl.checked;
    if (memoEl) d.memo = memoEl.value;

    document.querySelectorAll('[data-row-type]').forEach(el => {
      const i = Number(el.getAttribute('data-row-type'));
      if (d.details[i]) d.details[i].type = el.value;
    });
    document.querySelectorAll('[data-row-price]').forEach(el => {
      const i = Number(el.getAttribute('data-row-price'));
      if (d.details[i]) d.details[i].price = el.value === '' ? '' : Number(el.value);
    });
  }

  function renderModal() {
    if (!modalHostEl || !state.activeModal) {
      if (modalHostEl) modalHostEl.innerHTML = '';
      return;
    }

    if (state.activeModal === 'pax') {
      const p = getPax();
      modalHostEl.innerHTML = `
        <div class="sep-backdrop" data-act="close-backdrop">
          <div class="sep-modal" style="max-width:380px;">
            <div class="sep-modal-head">
              <h3 class="sep-modal-title">👥 設定家庭旅遊人數</h3>
              <button type="button" class="sep-modal-close" data-act="close-modal">✕</button>
            </div>
            <div class="sep-modal-body">
              <div style="font-size:11.5px;font-weight:700;color:#64748b;">人數將作為多對象花費自動乘法與人均分攤的計算基礎：</div>
              ${PAX_TYPES.slice(0, 5).map(item => `
                <div class="sep-pax-row">
                  <div>
                    <div style="font-size:13.5px;font-weight:900;color:${item.color};">${item.label}</div>
                    <div style="font-size:10.5px;font-weight:700;color:#94a3b8;">${item.short}</div>
                  </div>
                  <div class="sep-stepper">
                    <button type="button" class="sep-step-btn" data-act="step-pax" data-key="${item.key}" data-delta="-1">−</button>
                    <span class="sep-tnum" style="min-width:28px;text-align:center;font-size:16px;font-weight:900;color:#0f172a;">${p[item.key]}</span>
                    <button type="button" class="sep-step-btn" data-act="step-pax" data-key="${item.key}" data-delta="1">＋</button>
                  </div>
                </div>
              `).join('')}
            </div>
            <div class="sep-modal-foot" style="justify-content:flex-end;">
              <button type="button" class="sep-btn-save" data-act="close-modal">✅ 完成並重算</button>
            </div>
          </div>
        </div>
      `;
      return;
    }

    if (state.activeModal === 'budget') {
      const curBudget = getBudgetTWD();
      const presets = [50000, 100000, 150000, 200000, 300000];
      modalHostEl.innerHTML = `
        <div class="sep-backdrop" data-act="close-backdrop">
          <div class="sep-modal" style="max-width:380px;">
            <div class="sep-modal-head" style="background:linear-gradient(135deg,#047857,#0f766e);">
              <h3 class="sep-modal-title">🎯 設定旅程總預算上限 (TWD)</h3>
              <button type="button" class="sep-modal-close" data-act="close-modal">✕</button>
            </div>
            <div class="sep-modal-body">
              <div class="sep-form-card">
                <div class="sep-field">
                  <label>輸入台幣總預算（設為 0 或留空即取消上限）</label>
                  <input id="sep-f-budget" type="number" min="0" step="5000" class="sep-input sep-tnum" style="text-align:center;font-size:18px;"
                         value="${curBudget || ''}" placeholder="例：150000" />
                </div>
                <div class="sep-preset-row">
                  ${presets.map(v => `<button type="button" class="sep-preset-pill" data-act="pick-budget" data-val="${v}">${v / 10000}萬</button>`).join('')}
                  <button type="button" class="sep-preset-pill" data-act="pick-budget" data-val="0" style="background:#f1f5f9;">清除上限</button>
                </div>
              </div>
            </div>
            <div class="sep-modal-foot" style="justify-content:flex-end;">
              <button type="button" class="sep-btn-cancel" data-act="close-modal">取消</button>
              <button type="button" class="sep-btn-save" data-act="save-budget">💾 儲存預算</button>
            </div>
          </div>
        </div>
      `;
      return;
    }

    if (state.activeModal === 'edit' && state.editDraft) {
      const d = state.editDraft;
      const currencies = getCurrencyList();
      const previewTWD = calcExpTWD(d);
      const previewForeign = calcExpForeign(d);

      modalHostEl.innerHTML = `
        <div class="sep-backdrop" data-act="close-backdrop">
          <div class="sep-modal">
            <div class="sep-modal-head">
              <h3 class="sep-modal-title">${state.editOriginalId ? '✏️ 編輯花費項目' : '＋ 記一筆新花費'}</h3>
              <button type="button" class="sep-modal-close" data-act="close-modal">✕</button>
            </div>

            <div class="sep-modal-body">
              <!-- 分類 4x2 快選 -->
              <div class="sep-form-card">
                <div class="sep-field">
                  <label>選擇分類（一點即選）</label>
                  <div class="sep-cat-grid">
                    ${CATEGORIES.map(c => {
                      const active = d.category === c.name;
                      return `
                        <button type="button" class="sep-cat-opt" data-act="draft-cat" data-val="${esc(c.name)}"
                                style="${active ? `background:${c.color}18;border-color:${c.color};color:${c.color};box-shadow:0 0 0 2px ${c.color}30;` : ''}">
                          <div style="font-size:18px;line-height:1;">${c.icon}</div>
                          <div style="font-size:10.5px;font-weight:900;margin-top:3px;">${esc(c.name)}</div>
                        </button>
                      `;
                    }).join('')}
                  </div>
                </div>
              </div>

              <!-- 項目名稱、幣別與匯率 -->
              <div class="sep-form-card">
                <div class="sep-field">
                  <label>項目名稱 *</label>
                  <input id="sep-f-name" type="text" class="sep-input" value="${esc(d.name)}" placeholder="例：環球影城門票 / 飯店住宿 / 租車費" />
                </div>

                <div class="sep-field">
                  <label>幣別（點擊自動帶入即時匯率）</label>
                  <div class="sep-curr-row sep-no-scroll">
                    ${currencies.map(c => `
                      <button type="button" class="sep-curr-pill ${d.currency === c.code ? 'sep-active' : ''}" data-act="draft-curr" data-val="${esc(c.code)}">
                        ${esc(c.flag)} ${esc(c.code)}
                      </button>
                    `).join('')}
                  </div>
                </div>

                ${d.currency !== 'TWD' ? `
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding-top:2px;">
                    <span style="font-size:11.5px;font-weight:800;color:#475569;">換算匯率 (1 ${esc(d.currency)} ➔ TWD)</span>
                    <input id="sep-f-rate" type="number" step="0.0001" class="sep-input sep-tnum" style="width:110px;padding:5px 8px;text-align:center;" value="${esc(d.exchangeRate)}" />
                  </div>
                ` : ''}
              </div>

              <!-- 費用明細與適用對象 -->
              <div class="sep-form-card">
                <div style="display:flex;align-items:center;justify-content:space-between;">
                  <span style="font-size:11.5px;font-weight:900;color:#334155;">💰 費用明細與適用對象</span>
                  <button type="button" class="sep-btn-ghost sep-pub" style="height:26px;font-size:11px;" data-act="draft-add-row">＋ 新增對象</button>
                </div>

                <div style="display:flex;flex-direction:column;gap:6px;">
                  ${d.details.map((row, rIdx) => `
                    <div style="display:flex;align-items:center;gap:6px;">
                      <select data-row-type="${rIdx}" class="sep-select" style="width:112px;padding:6px 6px;font-size:12px;">
                        ${PAX_TYPES.map(pt => `<option value="${pt.key}" ${row.type === pt.key ? 'selected' : ''}>${pt.label}</option>`).join('')}
                      </select>
                      <input type="number" step="any" data-row-price="${rIdx}" class="sep-input sep-tnum" style="flex:1;padding:6px 8px;font-size:13px;"
                             value="${esc(row.price)}" placeholder="單價 (${esc(d.currency)})" />
                      <span class="sep-tnum" style="font-size:11px;font-weight:900;color:#64748b;min-width:26px;text-align:center;">×${getMult(row.type)}</span>
                      ${d.details.length > 1 ? `<button type="button" class="sep-mini-btn sep-del" data-act="draft-del-row" data-ridx="${rIdx}">✕</button>` : ''}
                    </div>
                  `).join('')}
                </div>

                <div style="display:flex;align-items:center;justify-content:space-between;padding-top:8px;border-top:1px solid #f1f5f9;">
                  <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:900;color:#334155;cursor:pointer;margin:0;">
                    <input id="sep-f-inc" type="checkbox" ${d.isIncluded ? 'checked' : ''} style="width:15px;height:15px;accent-color:#059669;" />
                    <span>計入總計</span>
                  </label>
                  <div style="text-align:right;">
                    <div id="sep-draft-twd" class="sep-tnum" style="font-size:15px;font-weight:900;color:#047857;">約 ${esc(fmtMoney(previewTWD, 'TWD'))}</div>
                    ${d.currency !== 'TWD' ? `<div id="sep-draft-for" class="sep-tnum" style="font-size:10.5px;font-weight:800;color:#64748b;">外幣 ${esc(fmtMoney(previewForeign, d.currency))}</div>` : ''}
                  </div>
                </div>
              </div>

              <!-- 備註 -->
              <div class="sep-form-card">
                <div class="sep-field">
                  <label>📝 備註（付款方式、刷卡優惠、誰代墊...）</label>
                  <textarea id="sep-f-memo" class="sep-textarea" placeholder="選填...">${esc(d.memo)}</textarea>
                </div>
              </div>
            </div>

            <div class="sep-modal-foot">
              ${state.editOriginalId
                ? `<button type="button" class="sep-btn-danger" data-act="delete-exp-modal">🗑️ 刪除</button>`
                : '<span></span>'}
              <div style="display:flex;gap:7px;">
                <button type="button" class="sep-btn-cancel" data-act="close-modal">取消</button>
                <button type="button" class="sep-btn-save" data-act="save-exp">💾 儲存花費</button>
              </div>
            </div>
          </div>
        </div>
      `;
    }
  }

  function saveEditModal() {
    const vm = state.vm;
    const d = state.editDraft;
    if (!vm?.isEditor || !d) return;
    syncDraftFromDom();

    if (!Array.isArray(vm.tripData.expenses)) vm.tripData.expenses = [];
    const cleanDetails = (d.details || []).map(row => ({
      id: row.id || genId('dt_'),
      type: row.type || 'single',
      price: row.price === '' ? '' : Number(row.price)
    }));

    const payload = {
      isLocked: true,
      isIncluded: Boolean(d.isIncluded),
      category: d.category || '其他',
      name: String(d.name || '').trim() || '未命名花費',
      memo: String(d.memo || '').trim(),
      currency: d.currency || 'TWD',
      exchangeRate: d.currency === 'TWD' ? 1 : (Number(d.exchangeRate) || 1),
      details: cleanDetails.length > 0 ? cleanDetails : [{ id: genId('dt_'), type: 'single', price: '' }]
    };

    if (state.editOriginalId) {
      const target = vm.tripData.expenses.find(e => e && e.id === state.editOriginalId);
      if (target) Object.assign(target, payload);
      showToast('✅ 已更新花費紀錄');
    } else {
      vm.tripData.expenses.unshift({ id: genId('exp_'), ...payload });
      showToast('✅ 已新增一筆花費');
    }

    closeModal();
    scheduleRender(true);
  }

  // ==========================================================================
  // 9. 互動事件委派處理器
  // ==========================================================================
  function handleModalInput(e) {
    if (state.activeModal !== 'edit' || !state.editDraft) return;
    const t = e.target;
    if (!t) return;
    if (t.id === 'sep-f-rate' || t.hasAttribute('data-row-price') || t.hasAttribute('data-row-type')) {
      syncDraftFromDom();
      const twdEl = document.getElementById('sep-draft-twd');
      const forEl = document.getElementById('sep-draft-for');
      if (twdEl) twdEl.textContent = `約 ${fmtMoney(calcExpTWD(state.editDraft), 'TWD')}`;
      if (forEl) forEl.textContent = `外幣 ${fmtMoney(calcExpForeign(state.editDraft), state.editDraft.currency)}`;
    }
  }

  function handleModalChange(e) {
    if (state.activeModal === 'edit' && e.target && e.target.hasAttribute('data-row-type')) {
      syncDraftFromDom();
      renderModal();
    }
  }

  function handleModalKeydown(e) {
    if (e.key === 'Enter' && !e.isComposing) {
      if (e.target && e.target.tagName === 'TEXTAREA') return;
      if (state.activeModal === 'budget') {
        e.preventDefault();
        const val = Math.max(0, Number(document.getElementById('sep-f-budget')?.value) || 0);
        const settings = ensureExpenseSettings();
        settings.budgetTWD = val;
        closeModal();
        scheduleRender(true);
        showToast(val > 0 ? `🎯 已設定預算上限 ${fmtMoney(val, 'TWD')}` : '🎯 已清除預算上限');
      }
    }
  }

  function handleGlobalClick(e) {
    const vm = state.vm;
    if (!vm) return;

    if (e.target && e.target.getAttribute && e.target.getAttribute('data-act') === 'close-backdrop') {
      closeModal();
      return;
    }

    const el = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!el) return;
    const act = el.getAttribute('data-act');
    if (act === 'close-backdrop') return;

    const list = Array.isArray(vm.tripData?.expenses) ? vm.tripData.expenses : [];

    if (act === 'mode-pro') {
      state.proMode = true;
      state.settingsOpen = false;
      renderExpenseStageNow(0);
    } else if (act === 'mode-raw') {
      if (vm.isEditor) {
        state.proMode = false;
        state.settingsOpen = false;
        renderExpenseStageNow(0);
      }
    } else if (act === 'toggle-settings') {
      state.settingsOpen = !state.settingsOpen;
      renderExpenseStageNow(0);
    } else if (act === 'view-mode') {
      state.viewMode = el.getAttribute('data-mode') || 'list';
      renderExpenseStageNow(0);
    } else if (act === 'filter-cat') {
      state.filterCat = el.getAttribute('data-cat') || 'ALL';
      renderExpenseStageNow(0);
    } else if (act === 'toggle-group') {
      const cat = el.getAttribute('data-cat');
      if (cat) {
        state.collapsedGroups[cat] = !state.collapsedGroups[cat];
        renderExpenseStageNow(0);
      }
    } else if (act === 'toggle-public' && vm.isEditor) {
      const settings = ensureExpenseSettings();
      settings.isPublic = !settings.isPublic;
      scheduleRender(true);
      showToast(settings.isPublic ? '👀 已切換為「訪客可見」' : '🔒 已切換為「僅共編可見」');
    } else if (act === 'open-pax') {
      openPaxModal();
    } else if (act === 'step-pax' && vm.isEditor) {
      const key = el.getAttribute('data-key');
      const delta = Number(el.getAttribute('data-delta')) || 0;
      const settings = ensureExpenseSettings();
      settings.pax[key] = Math.max(0, (Number(settings.pax[key]) || 0) + delta);
      renderModal();
      scheduleRender(true);
    } else if (act === 'open-budget') {
      openBudgetModal();
    } else if (act === 'pick-budget') {
      const inp = document.getElementById('sep-f-budget');
      if (inp) inp.value = el.getAttribute('data-val') || '0';
    } else if (act === 'save-budget' && vm.isEditor) {
      const val = Math.max(0, Number(document.getElementById('sep-f-budget')?.value) || 0);
      const settings = ensureExpenseSettings();
      settings.budgetTWD = val;
      closeModal();
      scheduleRender(true);
      showToast(val > 0 ? `🎯 已設定預算上限 ${fmtMoney(val, 'TWD')}` : '🎯 已清除預算上限');
    } else if (act === 'copy-summary') {
      const sum = computeSummary();
      copyText(buildLineSummaryText(sum)).then(ok => {
        if (ok) showToast('📋 已複製花費總結，可直接貼到 LINE 群組！');
      });
    } else if (act === 'open-add') {
      openEditModal(null);
    } else if (act === 'open-edit') {
      const id = el.getAttribute('data-id');
      const found = list.find(x => x && x.id === id);
      if (found) openEditModal(found);
    } else if (act === 'move-up' && vm.isEditor && typeof vm.moveExpenseUp === 'function') {
      vm.moveExpenseUp(Number(el.getAttribute('data-idx')));
      scheduleRender(true);
    } else if (act === 'move-down' && vm.isEditor && typeof vm.moveExpenseDown === 'function') {
      vm.moveExpenseDown(Number(el.getAttribute('data-idx')));
      scheduleRender(true);
    } else if (act === 'delete-exp' && vm.isEditor) {
      const id = el.getAttribute('data-id');
      const idx = list.findIndex(x => x && x.id === id);
      if (idx !== -1) {
        const name = list[idx]?.name || '此筆花費';
        const doDel = () => {
          vm.tripData.expenses.splice(idx, 1);
          scheduleRender(true);
          showToast('🗑️ 已刪除此筆花費');
        };
        if (typeof vm.customConfirm === 'function') {
          vm.customConfirm(`確定要刪除「${name}」嗎？`, doDel);
        } else {
          doDel();
        }
      }
    } else if (act === 'delete-exp-modal' && vm.isEditor && state.editOriginalId) {
      const idx = list.findIndex(x => x && x.id === state.editOriginalId);
      if (idx !== -1) {
        const name = list[idx]?.name || '此筆花費';
        const doDel = () => {
          vm.tripData.expenses.splice(idx, 1);
          closeModal();
          scheduleRender(true);
          showToast('🗑️ 已刪除此筆花費');
        };
        if (typeof vm.customConfirm === 'function') {
          vm.customConfirm(`確定要刪除「${name}」嗎？`, doDel);
        } else {
          doDel();
        }
      }
    } else if (act === 'draft-cat' && state.editDraft) {
      syncDraftFromDom();
      state.editDraft.category = el.getAttribute('data-val') || '其他';
      renderModal();
    } else if (act === 'draft-curr' && state.editDraft) {
      syncDraftFromDom();
      const code = el.getAttribute('data-val') || 'TWD';
      state.editDraft.currency = code;
      state.editDraft.exchangeRate = Number(getRatesMap()[code]) || 1;
      renderModal();
    } else if (act === 'draft-add-row' && state.editDraft) {
      syncDraftFromDom();
      state.editDraft.details.push({ id: genId('dt_'), type: 'adult', price: '' });
      renderModal();
    } else if (act === 'draft-del-row' && state.editDraft) {
      syncDraftFromDom();
      state.editDraft.details.splice(Number(el.getAttribute('data-ridx')), 1);
      renderModal();
    } else if (act === 'save-exp') {
      saveEditModal();
    } else if (act === 'close-modal') {
      closeModal();
    }
  }

  // ==========================================================================
  // 10. 安全啟動器：等待 Vue 3 實例掛載並以 flush: 'post' 零閃爍接管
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
      if (e.key === 'Escape' && state.activeModal) {
        closeModal();
      }
    });

    if (typeof vm.$watch === 'function') {
      vm.$watch(() => vm.appState, () => scheduleRender(true), { flush: 'post' });
      vm.$watch(() => vm.currentView, (view) => {
        if (view !== '花費') closeModal();
        scheduleRender(true);
      }, { flush: 'post' });
      vm.$watch(() => vm.isEditor, (editing) => {
        if (!editing) {
          state.proMode = true;
          state.settingsOpen = false;
          closeModal();
        }
        scheduleRender(true);
      }, { flush: 'post' });
      vm.$watch(() => vm.tripData?.expenses, () => scheduleRender(false), { deep: true, flush: 'post' });
      vm.$watch(() => vm.tripData?.expenseSettings, () => scheduleRender(false), { deep: true, flush: 'post' });
      vm.$watch(() => vm.availableRates, () => scheduleRender(false), { deep: true, flush: 'post' });
    } else {
      setInterval(() => {
        if (vm.appState === 'TRIP' && vm.currentView === '花費') {
          renderExpenseStageNow(0);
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
      } else if (attempts > 600) {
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
