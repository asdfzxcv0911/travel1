/**
 * ============================================================================
 * 智慧旅遊計畫 - 花費預算金融看板與快編獨立外掛 (expense-plugin.js)
 * 架構：IIFE + Vue 3 Instance Safe Hooking + Non-Invasive Isolated DOM
 * 特點：完全不修改 index.html 與其他外掛，100% 相容既有花費資料
 * 內含 7 大實戰升級（新版 A ＋ 整筆多人平分）：
 *   1. 💳 金融級緊湊總覽儀表板：總花費、人均分攤、多色分類佔比條、人數快設膠囊
 *   2. ✂️ 整筆多人平分 ＆ 加入我的支出（方案 A）：保留整筆原額、自動算出每人金額、可自選我占幾份並一鍵併入個人支出
 *   3. 🎯 旅程總預算進度條：同時顯示「使用 % 數」、「剩餘 / 超支金額」與「預算上限」並自動存雲端
 *   4. 🏷️ 新版 A 橫滑雙行分類膠囊：每顆同時呈現「圖示＋分類＋% 數」與「台幣金額」，點擊立即快篩
 *   5. 📊 雙視圖切換（「📋 明細」⇄「📊 分組」折疊查帳）＋ 標題列整合「👀 公開 / 🔒 共編」開關
 *   6. ✏️ 正中央快編視窗：8 大分類大圖示快選、幣別即時匯率、多人數明細與平分即時試算
 *   7. 📋 一鍵複製「LINE 旅遊花費總結」與單筆平分明細 ＋ Vue post-flush 零閃爍渲染
 * ============================================================================
 */
(() => {
  'use strict';

  // 防止重複載入
  if (window.__SMART_EXPENSE_PLUGIN_LOADED__) return;
  window.__SMART_EXPENSE_PLUGIN_LOADED__ = true;

  // ==========================================================================
  // 1. 基礎常數、幣別備援與外掛獨立狀態管理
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
    { key: 'adult',   label: '👨 大人', fullLabel: '👨 大人 (13+)', color: '#2563eb' },
    { key: 'elder',   label: '👴 長者', fullLabel: '👴 長者 (65+)', color: '#7c3aed' },
    { key: 'child',   label: '👦 小孩', fullLabel: '👦 小孩 (6-12)', color: '#059669' },
    { key: 'toddler', label: '👶 幼兒', fullLabel: '👶 幼兒 (2-6)', color: '#d97706' },
    { key: 'infant',  label: '🍼 嬰兒', fullLabel: '🍼 嬰兒 (0-2)', color: '#db2777' },
    { key: 'single',  label: '🏷️ 單筆', fullLabel: '🏷️ 單筆總額',   color: '#475569' }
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
    proMode: true,             // 編輯模式下暫看原始花費頁開關（預覽與分享一律為 true）
    settingsOpen: false,       // 編輯模式右上角「⚙️」展開狀態
    viewMode: 'list',          // 'list' (明細卡片) | 'group' (依分類折疊分組)
    filterCat: 'ALL',          // 'ALL' | 分類名稱
    collapsedGroups: {},       // 分組模式的收合狀態 { [catName]: true }
    activeModal: null,         // 'edit' | 'pax' | 'budget' | null
    editOriginalId: null,      // null 表示新增，否則為編輯既有花費 ID
    editDraft: null,           // 編輯表單暫存草稿
    microQueued: false,
    lastStageHtml: '',
    toastTimer: null,
    scrollLocked: false,
    savedScrollY: 0,
    bodyPrevOverflow: '',
    htmlPrevOverflow: '',
    nativeViewEl: null
  };

  let overlayRootEl = null;
  let toastEl = null;
  let modalHostEl = null;

  // ==========================================================================
  // 2. 通用工具、幣別匯率、人數與「方案 A 整筆平分」核心計算引擎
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

  function genId(prefix = 'exp_') {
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

  function getCatMeta(catName) {
    return CATEGORIES.find(c => c.name === catName) || CATEGORIES[CATEGORIES.length - 1];
  }

  function getPaxMeta(typeKey) {
    return PAX_TYPES.find(p => p.key === typeKey) || PAX_TYPES[PAX_TYPES.length - 1];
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
    if (d.includes('歐') || d.includes('法') || d.includes('德') || d.includes('義')) return 'EUR';
    if (d.includes('港') && !d.includes('連港')) return 'HKD';
    if (d.includes('澳門')) return 'MOP';
    if (d.includes('澳')) return 'AUD';
    if (d.includes('英') || d.includes('倫敦')) return 'GBP';
    if (d.includes('中') || d.includes('上海') || d.includes('北京')) return 'CNY';
    return 'TWD';
  }

  function ensureExpenseSettings() {
    const td = state.vm?.tripData;
    if (!td) return { isPublic: false, budgetTWD: 0, pax: { adult: 2, elder: 0, child: 0, toddler: 0, infant: 0 } };
    if (!td.expenseSettings || typeof td.expenseSettings !== 'object') {
      td.expenseSettings = {
        isPublic: false,
        budgetTWD: 0,
        pax: { adult: 2, elder: 0, child: 0, toddler: 0, infant: 0 }
      };
    }
    if (!td.expenseSettings.pax || typeof td.expenseSettings.pax !== 'object') {
      td.expenseSettings.pax = { adult: 2, elder: 0, child: 0, toddler: 0, infant: 0 };
    }
    return td.expenseSettings;
  }

  function getPaxObj() {
    const p = state.vm?.tripData?.expenseSettings?.pax || {};
    return {
      adult: Math.max(0, Number(p.adult) || 0),
      elder: Math.max(0, Number(p.elder) || 0),
      child: Math.max(0, Number(p.child) || 0),
      toddler: Math.max(0, Number(p.toddler) || 0),
      infant: Math.max(0, Number(p.infant) || 0)
    };
  }

  function getMult(typeKey) {
    if (typeKey === 'single') return 1;
    const p = getPaxObj();
    return Math.max(0, Number(p[typeKey]) || 0);
  }

  function getHeadcount() {
    const p = getPaxObj();
    return p.adult + p.elder + p.child + p.toddler + p.infant;
  }

  function getPaxShortText() {
    const p = getPaxObj();
    const adults = p.adult + p.elder;
    const kids = p.child + p.toddler + p.infant;
    const parts = [];
    if (adults > 0) parts.push(`${adults}大`);
    if (kids > 0) parts.push(`${kids}小`);
    return parts.length > 0 ? parts.join('') : '0人';
  }

  function getBudgetTWD() {
    return Math.max(0, Number(state.vm?.tripData?.expenseSettings?.budgetTWD) || 0);
  }

  function fmtMoney(val, code = 'TWD') {
    const n = Number(val) || 0;
    const symMap = {
      TWD: 'NT$', JPY: '¥', KRW: '₩', USD: 'US$', THB: '฿',
      EUR: '€', HKD: 'HK$', MOP: 'MOP$', AUD: 'A$', GBP: '£', CNY: '¥'
    };
    const sym = symMap[code] || `${code} `;
    const digits = (code === 'TWD' || code === 'JPY' || code === 'KRW') ? 0 : 2;
    return `${sym}${n.toLocaleString('zh-TW', { maximumFractionDigits: digits })}`;
  }

  function calcExpForeign(exp) {
    const details = Array.isArray(exp?.details) ? exp.details : [];
    return details.reduce((s, d) => {
      if (!d) return s;
      return s + (Number(d.price) || 0) * getMult(d.type || 'single');
    }, 0);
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

  /**
   * 方案 A 核心：計算單筆花費的整筆原額、平分每人金額、我的份額與待向他人收回金額
   */
  function calcExpSplit(exp) {
    const grossForeign = calcExpForeign(exp);
    const grossTWD = calcExpTWD(exp);
    const sp = exp?.split;
    const isIncluded = exp?.isIncluded !== false;

    if (!sp || !sp.enabled) {
      return {
        isSplit: false,
        splitBy: 1,
        myShares: 1,
        grossForeign,
        grossTWD,
        perForeign: grossForeign,
        perTWD: grossTWD,
        myForeign: grossForeign,
        myTWD: grossTWD,
        othersForeign: 0,
        othersTWD: 0,
        addedToMine: true,
        settled: false,
        isCounted: isIncluded,
        effectiveTWD: isIncluded ? grossTWD : 0
      };
    }

    const splitBy = Math.max(2, parseInt(sp.splitBy, 10) || 2);
    const rawMy = sp.myShares !== undefined && sp.myShares !== null ? Number(sp.myShares) : 1;
    const myShares = Math.min(splitBy, Math.max(0, isNaN(rawMy) ? 1 : rawMy));
    const perForeign = grossForeign / splitBy;
    const perTWD = Math.round(grossTWD / splitBy);
    const myForeign = (grossForeign * myShares) / splitBy;
    const myTWD = Math.round((grossTWD * myShares) / splitBy);
    const othersForeign = Math.max(0, grossForeign - myForeign);
    const othersTWD = Math.max(0, grossTWD - myTWD);
    const addedToMine = sp.addedToMine !== false;
    const settled = Boolean(sp.settled);
    const isCounted = Boolean(isIncluded && addedToMine);

    return {
      isSplit: true,
      splitBy,
      myShares,
      grossForeign,
      grossTWD,
      perForeign,
      perTWD,
      myForeign,
      myTWD,
      othersForeign,
      othersTWD,
      addedToMine,
      settled,
      isCounted,
      effectiveTWD: isCounted ? myTWD : 0
    };
  }

  function computeSummary() {
    const all = Array.isArray(state.vm?.tripData?.expenses)
      ? state.vm.tripData.expenses.filter(Boolean)
      : [];
    const included = all.filter(e => e.isIncluded !== false);

    let totalTWD = 0;
    let grossTotalTWD = 0;
    let pendingCollectTWD = 0;
    let pendingAddCount = 0;
    let hasAnySplit = false;

    all.forEach(e => {
      const sp = calcExpSplit(e);
      if (sp.isSplit) hasAnySplit = true;
      if (e.isIncluded !== false) {
        grossTotalTWD += sp.grossTWD;
        totalTWD += sp.effectiveTWD;
        if (sp.isSplit && !sp.settled && sp.othersTWD > 0) {
          pendingCollectTWD += sp.othersTWD;
        }
        if (sp.isSplit && !sp.addedToMine) {
          pendingAddCount += 1;
        }
      }
    });

    const byCat = CATEGORIES.map(cat => {
      const catAll = all.filter(e => (e.category || '其他') === cat.name);
      const amount = catAll.reduce((s, e) => s + calcExpSplit(e).effectiveTWD, 0);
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
    const filteredTWD = filtered.reduce((s, e) => s + calcExpSplit(e).effectiveTWD, 0);

    const headcount = getHeadcount();
    const perPersonTWD = headcount > 0 ? Math.round(totalTWD / headcount) : 0;

    return {
      all, included, totalTWD, grossTotalTWD, pendingCollectTWD,
      pendingAddCount, hasAnySplit, filtered, filteredTWD, headcount, perPersonTWD, byCat
    };
  }

  function buildLineSummaryText(sum) {
    const tripName = state.vm?.tripData?.tripName || '旅遊行程';
    const budgetTWD = getBudgetTWD();
    const lines = [
      `💸 旅遊花費總結（${tripName}）`,
      sum.hasAnySplit
        ? `我的實際總支出：${fmtMoney(sum.totalTWD, 'TWD')}（整筆原額 ${fmtMoney(sum.grossTotalTWD, 'TWD')}）`
        : `總計：${fmtMoney(sum.totalTWD, 'TWD')}${sum.headcount > 0 ? `（共 ${getPaxShortText()}，人均約 ${fmtMoney(sum.perPersonTWD, 'TWD')}）` : ''}`
    ];
    if (sum.hasAnySplit && sum.pendingCollectTWD > 0) {
      lines.push(`💰 待向他人收回：${fmtMoney(sum.pendingCollectTWD, 'TWD')}`);
    }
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

  function buildSingleSplitCopyText(exp) {
    const sp = calcExpSplit(exp);
    const curr = exp.currency || 'TWD';
    const lines = [
      `💸 ${exp.name || '平分花費'}`,
      `整筆總額：${fmtMoney(sp.grossForeign, curr)}${curr !== 'TWD' ? `（約 ${fmtMoney(sp.grossTWD, 'TWD')}）` : ''}`,
      `平分人數：${sp.splitBy} 人`,
      `👉 每人金額：${fmtMoney(sp.perTWD, 'TWD')}${curr !== 'TWD' ? `（${fmtMoney(sp.perForeign, curr)}）` : ''}`
    ];
    if (exp.memo) lines.push(`📝 備註：${exp.memo}`);
    return lines.join('\n');
  }

  /**
   * 🎟️ 跨模組連動：掃描【行程】中填寫過門票票價、但尚未匯入【花費】的景點門票
   */
  function mapTicketLabelToPaxType(label) {
    const s = String(label || '').trim();
    if (!s) return 'single';
    if (/全票|成人|大人|一般/.test(s)) return getMult('adult') > 0 ? 'adult' : 'single';
    if (/長者|敬老|高齡|銀髮/.test(s)) return getMult('elder') > 0 ? 'elder' : 'single';
    if (/兒童|小孩|國小|學童|半票/.test(s)) return getMult('child') > 0 ? 'child' : 'single';
    if (/幼兒|幼童/.test(s)) return getMult('toddler') > 0 ? 'toddler' : 'single';
    if (/嬰兒/.test(s)) return getMult('infant') > 0 ? 'infant' : 'single';
    return 'single';
  }

  function collectPendingItineraryTickets() {
    const td = state.vm?.tripData;
    const itinerary = Array.isArray(td?.itinerary) ? td.itinerary : [];
    const expenses = Array.isArray(td?.expenses) ? td.expenses : [];
    const existingKeys = new Set(expenses.map(e => e?.ticketSourceKey).filter(Boolean));
    const pending = [];

    itinerary.forEach((day, dIdx) => {
      const items = Array.isArray(day?.items) ? day.items : [];
      items.forEach((item, iIdx) => {
        if (!item || !Array.isArray(item.tickets) || item.tickets.length === 0) return;
        const validTickets = item.tickets.filter(tk => tk && Number(tk.price) > 0);
        if (validTickets.length === 0) return;

        const sourceKey = `itin_tk_${dIdx}_${item.id || (item.activity || iIdx)}`;
        if (existingKeys.has(sourceKey)) return;

        pending.push({
          sourceKey,
          dayNum: dIdx + 1,
          activity: String(item.activity || '景點門票').trim(),
          tickets: validTickets
        });
      });
    });

    return pending;
  }

  function importItineraryTicketsToExpenses() {
    const vm = state.vm;
    if (!vm?.isEditor || !vm.tripData) return 0;
    const pending = collectPendingItineraryTickets();
    if (pending.length === 0) return 0;

    if (!Array.isArray(vm.tripData.expenses)) vm.tripData.expenses = [];
    const curr = detectCurrencyByDest(vm.tripData.destination);
    const rate = curr === 'TWD' ? 1 : (Number(getRatesMap()[curr]) || 1);

    pending.forEach(entry => {
      const details = entry.tickets.map(tk => ({
        id: genId('dt_'),
        type: mapTicketLabelToPaxType(tk.type),
        price: Number(tk.price) || 0
      }));
      const memoDesc = entry.tickets.map(tk => `${tk.type || '票價'} $${tk.price}`).join('、');
      vm.tripData.expenses.push({
        id: genId('exp_'),
        ticketSourceKey: entry.sourceKey,
        isLocked: true,
        isIncluded: true,
        category: '門票',
        name: `${entry.activity} 門票`,
        memo: `由 Day ${entry.dayNum} 行程門票匯入（${memoDesc}）`,
        currency: curr,
        exchangeRate: rate,
        details
      });
    });

    return pending.length;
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

      /* 確保主程式確認視窗層級永遠高於本外掛快編視窗 */
      #app .fixed.inset-0[class*="z-[500]"],
      #app .fixed.inset-0[class*="z-[999]"] {
        z-index: 880 !important;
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
        display: block !important;
        opacity: 1 !important;
        visibility: visible !important;
        width: 100%;
        padding: 0 2px 24px;
      }
      @media (min-width: 768px) {
        #sep-inline-stage { padding: 0 0 28px; }
      }

      /* 頂部標題與視圖切換列 */
      .sep-topbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        margin-bottom: 9px;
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
        box-shadow: 0 3px 10px rgba(5, 150, 105, 0.24);
      }
      .sep-btn-add:hover { filter: brightness(1.06); }

      /* 暫切原版返回橫幅與設定條 */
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

      /* 💳 金融級深邃緊湊儀表板 */
      .sep-dash {
        background: linear-gradient(135deg, #0f172a 0%, #1e293b 52%, #0f766e 100%);
        color: #ffffff;
        border-radius: 19px;
        padding: 11px 14px;
        margin-bottom: 9px;
        box-shadow: 0 10px 24px rgba(15, 23, 42, 0.18);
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
        align-items: center;
        flex-wrap: wrap;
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
        line-height: 1.1;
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
        background: rgba(255, 255, 255, 0.14);
        color: #ffffff;
        border-radius: 9px;
        padding: 4px 8px;
        font-size: 11px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
        display: inline-flex;
        align-items: center;
        gap: 3px;
      }
      .sep-dash-btn:hover { background: rgba(255, 255, 255, 0.26); }
      .sep-dash-btn.sep-yellow {
        background: #fde047;
        border-color: #fde047;
        color: #0f172a;
      }
      .sep-dash-btn.sep-yellow:hover { background: #fef08a; }
      .sep-dash-btn.sep-static { cursor: default; }

      /* 🎯 預算進度條 */
      .sep-budget-btn {
        width: 100%;
        border: none;
        border-top: 1px solid rgba(255, 255, 255, 0.14);
        background: transparent;
        color: #ffffff;
        margin-top: 8px;
        padding: 7px 0 0;
        text-align: left;
        cursor: pointer;
      }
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
        background: rgba(255, 255, 255, 0.16);
        overflow: hidden;
        margin-top: 5px;
      }
      .sep-budget-fill {
        height: 100%;
        border-radius: 999px;
        transition: width 0.3s ease;
      }
      .sep-budget-empty {
        margin-top: 7px;
        display: flex;
        justify-content: flex-end;
      }

      /* ✂️ 方案 A：整筆平分對帳條 */
      .sep-reconcile-grid {
        margin-top: 9px;
        padding-top: 8px;
        border-top: 1px solid rgba(255, 255, 255, 0.14);
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 7px;
      }
      .sep-reconcile-cell {
        background: rgba(255, 255, 255, 0.1);
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 11px;
        padding: 6px 9px;
      }
      .sep-reconcile-cell.sep-due {
        background: rgba(244, 63, 94, 0.24);
        border-color: rgba(253, 164, 175, 0.36);
      }
      .sep-reconcile-cell.sep-clear {
        background: rgba(16, 185, 129, 0.2);
        border-color: rgba(110, 231, 183, 0.3);
      }
      .sep-reconcile-lbl {
        font-size: 9.5px;
        font-weight: 800;
        color: rgba(255, 255, 255, 0.78);
      }
      .sep-reconcile-val {
        font-size: 13px;
        font-weight: 900;
        color: #ffffff;
        margin-top: 1px;
      }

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

      /* 🏷️ 新版 A：橫滑雙行分類膠囊（圖示+名稱+% ＆ 台幣金額） */
      .sep-cat-strip {
        display: flex;
        align-items: stretch;
        gap: 6px;
        overflow-x: auto;
        padding: 1px 2px 9px;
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
        box-shadow: 0 2px 6px rgba(15, 23, 42, 0.04);
        transition: all 0.14s ease;
      }
      .sep-cat-chip:hover { border-color: #cbd5e1; }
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
        font-weight: 900;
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
        margin-top: 2px;
        white-space: nowrap;
      }

      /* 未加入我的支出提醒條 */
      .sep-pending-banner {
        background: #fffbeb;
        border: 1.5px solid #fde68a;
        color: #92400e;
        border-radius: 12px;
        padding: 7px 11px;
        margin-bottom: 8px;
        font-size: 11.5px;
        font-weight: 800;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }

      /* 帳目卡片列表 */
      .sep-list {
        display: flex;
        flex-direction: column;
        gap: 9px;
      }
      .sep-card {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 18px;
        padding: 11px 12px;
        box-shadow: 0 3px 12px rgba(15, 23, 42, 0.05);
      }
      .sep-card.sep-excluded {
        border-style: dashed;
        border-color: #cbd5e1;
        background: #f8fafc;
        opacity: 0.72;
      }
      .sep-card.sep-split-added {
        border: 1.5px solid #a7f3d0;
      }
      .sep-card.sep-split-pending {
        border: 1.5px solid #fcd34d;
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
        gap: 9px;
        min-width: 0;
        flex: 1;
      }
      .sep-cat-badge {
        width: 36px;
        height: 36px;
        border-radius: 11px;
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
        font-size: 14px;
        font-weight: 900;
        color: #0f172a;
        line-height: 1.35;
        word-break: break-word;
      }
      .sep-excluded .sep-card-name {
        color: #94a3b8;
        text-decoration: line-through;
      }
      .sep-excl-tag {
        background: #f1f5f9;
        color: #64748b;
        border: 1px solid #cbd5e1;
        border-radius: 6px;
        padding: 0 5px;
        font-size: 9.5px;
        font-weight: 900;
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
        color: #475569;
        border-radius: 7px;
        padding: 1.5px 6px;
        font-size: 10.5px;
        font-weight: 800;
        white-space: nowrap;
      }
      .sep-card-memo {
        font-size: 11px;
        font-weight: 700;
        color: #64748b;
        margin-top: 4px;
        line-height: 1.4;
        word-break: break-word;
      }

      .sep-card-right {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        flex-shrink: 0;
        text-align: right;
      }
      .sep-card-twd {
        font-size: 15.5px;
        font-weight: 900;
        color: #0f172a;
        line-height: 1.15;
      }
      .sep-card-foreign {
        font-size: 10.5px;
        font-weight: 800;
        color: #64748b;
        margin-top: 1px;
      }
      .sep-card-tools {
        display: flex;
        align-items: center;
        gap: 3px;
        margin-top: 6px;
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

      /* ✂️ 方案 A：卡片內平分試算盒與加入我的支出控制 */
      .sep-gross-badge {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        background: #f1f5f9;
        border: 1px solid #e2e8f0;
        color: #475569;
        border-radius: 7px;
        padding: 2px 7px;
        font-size: 10.5px;
        font-weight: 800;
      }
      .sep-mine-badge {
        display: inline-block;
        padding: 1px 6px;
        border-radius: 6px;
        font-size: 9.5px;
        font-weight: 900;
        white-space: nowrap;
        margin-bottom: 2px;
      }
      .sep-mine-badge.sep-in {
        background: #d1fae5;
        color: #065f46;
      }
      .sep-mine-badge.sep-out {
        background: #fef3c7;
        color: #92400e;
      }
      .sep-split-box {
        margin-top: 9px;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 12px;
        padding: 7px 10px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .sep-split-per {
        font-size: 12.5px;
        font-weight: 900;
        color: #0f172a;
        margin-top: 1px;
      }
      .sep-split-foot {
        margin-top: 8px;
        padding-top: 8px;
        border-top: 1px solid #f1f5f9;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        flex-wrap: wrap;
      }
      .sep-addmine-btn {
        border: 1.5px solid;
        border-radius: 10px;
        padding: 4px 10px;
        font-size: 11px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        transition: filter 0.14s ease;
      }
      .sep-addmine-btn:hover { filter: brightness(0.96); }
      .sep-addmine-btn.sep-added {
        background: #059669;
        border-color: #059669;
        color: #ffffff;
      }
      .sep-addmine-btn.sep-pending {
        background: #fbbf24;
        border-color: #f59e0b;
        color: #0f172a;
      }
      .sep-settled-btn {
        border: 1px solid;
        border-radius: 9px;
        padding: 4px 8px;
        font-size: 10.5px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
      }
      .sep-settled-btn.sep-due {
        background: #fff1f2;
        border-color: #fecdd3;
        color: #be123c;
      }
      .sep-settled-btn.sep-done {
        background: #e2e8f0;
        border-color: #cbd5e1;
        color: #64748b;
        text-decoration: line-through;
      }

      /* 📊 分類折疊分組卡片 */
      .sep-group-card {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 18px;
        overflow: hidden;
        box-shadow: 0 3px 12px rgba(15, 23, 42, 0.05);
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
      .sep-group-left {
        display: flex;
        align-items: center;
        gap: 7px;
        min-width: 0;
      }
      .sep-group-body {
        padding: 8px 9px 10px;
        background: #f8fafc;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }

      /* 空狀態 */
      .sep-empty-box {
        background: #ffffff;
        border: 2px dashed #cbd5e1;
        border-radius: 20px;
        padding: 32px 16px;
        text-align: center;
      }

      /* ====================================================================
       * 正中央快編彈窗樣式（編輯花費 / 設定人數 / 設定總預算，防閃爍優化）
       * ==================================================================== */
      body.sep-modal-open .smp-track,
      body.sep-modal-open .marquee-track {
        animation-play-state: paused !important;
      }

      .sep-backdrop {
        position: fixed;
        inset: 0;
        z-index: 490;
        background: rgba(15, 23, 42, 0.76);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 12px;
        overscroll-behavior: contain;
        touch-action: none;
        contain: layout style;
      }
      @keyframes sepFade {
        from { opacity: 0; }
        to { opacity: 1; }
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
        animation: sepFade 0.14s ease-out;
        isolation: isolate;
      }
      .sep-modal-head {
        background: linear-gradient(135deg, #0f172a, #1e293b);
        color: #ffffff;
        padding: 13px 16px;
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
      }
      .sep-modal-close:hover { background: rgba(255, 255, 255, 0.32); }

      .sep-modal-body {
        padding: 13px 14px;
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
        backface-visibility: hidden;
        -webkit-backface-visibility: hidden;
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
        padding: 12px;
        display: flex;
        flex-direction: column;
        gap: 9px;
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
        min-height: 58px;
        line-height: 1.45;
      }

      /* 8 大分類 4x2 快選網格 */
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

      /* 幣別橫向快選列 */
      .sep-curr-row {
        display: flex;
        align-items: center;
        gap: 5px;
        overflow-x: auto;
        padding-bottom: 2px;
        touch-action: pan-x;
      }
      .sep-curr-pill {
        flex-shrink: 0;
        border: 1.5px solid #e2e8f0;
        background: #f8fafc;
        color: #475569;
        border-radius: 9px;
        padding: 5px 9px;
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

      /* 步進器、快選膠囊與人數列 */
      .sep-stepper {
        display: flex;
        align-items: center;
        gap: 7px;
      }
      .sep-step-btn {
        width: 32px;
        height: 32px;
        border: 1.5px solid #cbd5e1;
        background: #f8fafc;
        color: #0f172a;
        border-radius: 9px;
        font-size: 16px;
        font-weight: 900;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .sep-step-btn:hover { background: #e2e8f0; }

      .sep-preset-row {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 5px;
      }
      .sep-preset-pill {
        border: 1px solid #cbd5e1;
        background: #f8fafc;
        color: #334155;
        border-radius: 999px;
        padding: 4px 10px;
        font-size: 11.5px;
        font-weight: 900;
        cursor: pointer;
      }
      .sep-preset-pill:hover { background: #ecfdf5; border-color: #6ee7b7; }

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

      .sep-split-preview-box {
        background: #eff6ff;
        border: 1.5px solid #bfdbfe;
        border-radius: 12px;
        padding: 8px 10px;
        text-align: center;
      }
      .sep-split-addmine-card {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        background: #ecfdf5;
        border: 1.5px solid #a7f3d0;
        border-radius: 12px;
        padding: 8px 10px;
        cursor: pointer;
      }

      .sep-btn-save {
        border: none;
        background: linear-gradient(135deg, #10b981, #059669);
        color: #ffffff;
        border-radius: 11px;
        padding: 8px 16px;
        font-size: 12.5px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
        box-shadow: 0 4px 12px rgba(5, 150, 105, 0.24);
      }
      .sep-btn-cancel {
        border: 1.5px solid #cbd5e1;
        background: #ffffff;
        color: #475569;
        border-radius: 11px;
        padding: 8px 13px;
        font-size: 12px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
      }
      .sep-btn-danger {
        border: none;
        background: #fff1f2;
        color: #e11d48;
        border-radius: 11px;
        padding: 8px 12px;
        font-size: 12px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
      }
      .sep-btn-danger:hover { background: #ffe4e6; }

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
        border: 1px solid rgba(255, 255, 255, 0.16);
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

      /* 拉高按鈕選擇器權重，防止 Tailwind CDN Preflight 將按鈕底色蓋成透明 */
      #sep-inline-stage button.sep-btn-ghost { background-color: #ffffff; }
      #sep-inline-stage button.sep-btn-ghost.sep-pub { background-color: #ecfdf5; }
      #sep-inline-stage button.sep-btn-ghost.sep-on { background-color: #0f172a; }
      #sep-inline-stage button.sep-btn-add { background-image: linear-gradient(135deg, #10b981, #059669); }
      #sep-inline-stage button.sep-dash-btn { background-color: rgba(255, 255, 255, 0.14); }
      #sep-inline-stage button.sep-dash-btn.sep-yellow { background-color: #fde047; }
      #sep-inline-stage button.sep-cat-chip { background-color: #ffffff; }
      #sep-inline-stage button.sep-cat-chip.sep-active-all { background-color: #0f172a; }
      #sep-inline-stage button.sep-mini-btn { background-color: #f1f5f9; }
      #sep-inline-stage button.sep-addmine-btn.sep-added { background-color: #059669; }
      #sep-inline-stage button.sep-addmine-btn.sep-pending { background-color: #fbbf24; }
      #sep-inline-stage button.sep-settled-btn.sep-due { background-color: #fff1f2; }
      #sep-inline-stage button.sep-settled-btn.sep-done { background-color: #e2e8f0; }
      #sep-overlay-root button.sep-btn-save { background-image: linear-gradient(135deg, #10b981, #059669); }
      #sep-overlay-root button.sep-btn-cancel { background-color: #ffffff; }
      #sep-overlay-root button.sep-btn-danger { background-color: #fff1f2; }

      @media print {
        #sep-inline-stage, #sep-overlay-root { display: none !important; }
      }
    `;
    document.head.appendChild(style);
  }

  // ==========================================================================
  // 4. 建立獨立浮層容器與捲動鎖定管理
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
    document.body.classList.add('sep-modal-open');
    if (state.scrollLocked) return;
    state.scrollLocked = true;
    state.savedScrollY = window.scrollY || window.pageYOffset || 0;
    state.bodyPrevOverflow = document.body.style.overflow;
    state.htmlPrevOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
  }

  function unlockScroll() {
    if (!state.scrollLocked) return;
    if (state.activeModal) return;
    state.scrollLocked = false;
    document.body.classList.remove('sep-modal-open');
    document.body.style.overflow = state.bodyPrevOverflow || '';
    document.documentElement.style.overflow = state.htmlPrevOverflow || '';
  }

  function closeModal() {
    if (!state.activeModal) return;
    state.activeModal = null;
    state.editOriginalId = null;
    state.editDraft = null;
    if (modalHostEl) {
      modalHostEl.innerHTML = '';
      modalHostEl.removeAttribute('data-modal-type');
    }
    unlockScroll();
  }

  /**
   * 防閃爍彈窗掛載／局部更新器：
   * 同一個彈窗開啟期間只建立一次外殼與遮罩，調整項目時僅局部更新內容區並保留捲動高度，絕不重播進場動畫閃爍
   */
  function mountOrUpdateModal({ key, maxWidth = '460px', headStyle = '', headHtml = '', bodyHtml = '', footHtml = '', footStyle = '', resetScroll = false }) {
    if (!modalHostEl) return;
    const existingShell = document.getElementById('sep-modal-shell');
    if (existingShell && existingShell.getAttribute('data-modal-key') === key) {
      const headEl = document.getElementById('sep-modal-head');
      const bodyEl = document.getElementById('sep-modal-body');
      const footEl = document.getElementById('sep-modal-foot');
      const prevScrollTop = bodyEl ? bodyEl.scrollTop : 0;

      if (headEl) {
        if (headStyle) headEl.setAttribute('style', headStyle);
        else headEl.removeAttribute('style');
        if (headEl.innerHTML !== headHtml) headEl.innerHTML = headHtml;
      }
      if (bodyEl) {
        bodyEl.innerHTML = bodyHtml;
        bodyEl.scrollTop = resetScroll ? 0 : prevScrollTop;
      }
      if (footEl) {
        if (footStyle) footEl.setAttribute('style', footStyle);
        else footEl.removeAttribute('style');
        if (footEl.innerHTML !== footHtml) footEl.innerHTML = footHtml;
      }
      return;
    }

    modalHostEl.innerHTML = `
      <div class="sep-backdrop" data-act="close-backdrop">
        <div id="sep-modal-shell" class="sep-modal" data-modal-key="${esc(key)}" style="max-width:${esc(maxWidth)};">
          <div id="sep-modal-head" class="sep-modal-head"${headStyle ? ` style="${headStyle}"` : ''}>
            ${headHtml}
          </div>
          <div id="sep-modal-body" class="sep-modal-body">
            ${bodyHtml}
          </div>
          <div id="sep-modal-foot" class="sep-modal-foot"${footStyle ? ` style="${footStyle}"` : ''}>
            ${footHtml}
          </div>
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // 5. 定位原生「花費」區塊並掛載獨立舞台 #sep-inline-stage
  // ==========================================================================
  function findMainContentContainer() {
    const appEl = document.getElementById('app');
    if (!appEl) return null;
    const primary = appEl.querySelector('.max-w-5xl.pb-12');
    if (primary) return primary;
    const candidates = appEl.querySelectorAll('.max-w-5xl');
    for (const el of candidates) {
      if (el.closest('.sticky') || el.closest('#sip-compact-header')) continue;
      return el;
    }
    return null;
  }

  function findNativeExpenseView(container) {
    if (!container) return null;
    const children = Array.from(container.children).filter(ch => {
      if (!ch || ch.nodeType !== 1) return false;
      if (ch.id && /^s[a-z]+p-/.test(ch.id)) return false;
      if (ch.classList && ch.classList.contains('fixed')) return false;
      return true;
    });

    // 1. 優先精準鎖定內含花費／預算標題的直屬子容器
    for (const ch of children) {
      const headings = ch.querySelectorAll('h2, h3');
      for (const h of headings) {
        const txt = String(h.textContent || '');
        if (txt.includes('花費') || txt.includes('預算')) {
          return ch;
        }
      }
    }

    // 2. 次優先：檢查文字特徵（相容標題樣式或文字改動）
    for (const ch of children) {
      const txt = String(ch.textContent || '');
      if (txt.includes('預估總開銷') || txt.includes('家庭旅遊人數') || txt.includes('預算與花費')) {
        return ch;
      }
    }

    // 3. 最後保底：在「花費」分頁下若主容器內只有一個原生子節點，即直接鎖定它
    if (children.length === 1) {
      return children[0];
    }
    return null;
  }

  function ensureInlineStage(container, nativeViewEl) {
    let stage = document.getElementById('sep-inline-stage');
    if (!stage) {
      stage = document.createElement('div');
      stage.id = 'sep-inline-stage';
      stage.addEventListener('click', handleGlobalClick);
      state.lastStageHtml = '';
    }
    if (nativeViewEl && nativeViewEl.parentElement === container) {
      if (stage.parentElement !== container || stage.nextSibling !== nativeViewEl) {
        container.insertBefore(stage, nativeViewEl);
      }
    } else if (container && stage.parentElement !== container) {
      container.appendChild(stage);
    }
    return stage;
  }

  function setStageHtml(stage, html) {
    if (!stage) return;
    if (state.lastStageHtml === html && stage.childElementCount > 0) return;
    const prevCatLeft = document.getElementById('sep-cat-strip')?.scrollLeft || 0;
    state.lastStageHtml = html;
    stage.innerHTML = html;
    const newCatStrip = document.getElementById('sep-cat-strip');
    if (newCatStrip) newCatStrip.scrollLeft = prevCatLeft;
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
    const sp = calcExpSplit(exp);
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
          ${!sp.isSplit ? `<button type="button" class="sep-mini-btn" data-act="open-quick-split" data-id="${esc(exp.id)}" title="開啟整筆多人平分">✂️</button>` : ''}
          <button type="button" class="sep-mini-btn" data-act="open-edit" data-id="${esc(exp.id)}" title="編輯花費">✏️</button>
          <button type="button" class="sep-mini-btn sep-del" data-act="delete-exp" data-id="${esc(exp.id)}" title="刪除">✕</button>
        </div>
      `
      : '';

    // 一般未開啟平分的單筆卡片
    if (!sp.isSplit) {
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
              <div class="sep-card-twd sep-tnum">${esc(fmtMoney(sp.grossTWD, 'TWD'))}</div>
              ${curr !== 'TWD' ? `<div class="sep-card-foreign sep-tnum">${esc(fmtMoney(sp.grossForeign, curr))}</div>` : ''}
              ${toolsHtml}
            </div>
          </div>
        </div>
      `;
    }

    // ✂️ 方案 A：整筆多人平分卡片（保留整筆原額 ＋ 平分每人金額 ＋ 一鍵加入我的支出）
    const cardToneCls = excluded
      ? 'sep-excluded'
      : (sp.addedToMine ? 'sep-split-added' : 'sep-split-pending');

    return `
      <div class="sep-card ${cardToneCls}">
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
              <div class="sep-detail-pills">
                <span class="sep-gross-badge sep-tnum">
                  🧾 整筆 ${esc(fmtMoney(sp.grossForeign, curr))}${curr !== 'TWD' ? ` (≈${esc(fmtMoney(sp.grossTWD, 'TWD'))})` : ''}
                </span>
              </div>
              ${exp.memo ? `<div class="sep-card-memo">📝 ${esc(exp.memo)}</div>` : ''}
            </div>
          </div>

          <div class="sep-card-right">
            ${sp.addedToMine ? `
              <span class="sep-mine-badge sep-in">我的支出 (${sp.myShares}份)</span>
              <div class="sep-card-twd sep-tnum" style="${excluded ? '' : 'color:#047857;'}">${esc(fmtMoney(sp.myTWD, 'TWD'))}</div>
              ${curr !== 'TWD' ? `<div class="sep-card-foreign sep-tnum">${esc(fmtMoney(sp.myForeign, curr))}</div>` : ''}
            ` : `
              <span class="sep-mine-badge sep-out">尚未併入我</span>
              <div class="sep-card-twd sep-tnum" style="color:#94a3b8;">${esc(fmtMoney(sp.myTWD, 'TWD'))}</div>
              ${curr !== 'TWD' ? `<div class="sep-card-foreign sep-tnum">${esc(fmtMoney(sp.myForeign, curr))}</div>` : ''}
            `}
            ${toolsHtml}
          </div>
        </div>

        <!-- ✂️ 平分計算條：清楚呈現每人金額 -->
        <div class="sep-split-box">
          <div style="min-width:0;">
            <div style="font-size:10px;font-weight:800;color:#64748b;">✂️ 平分計算（共 ${sp.splitBy} 人分攤 · 我占 ${sp.myShares} 份）</div>
            <div class="sep-split-per sep-tnum">
              每人 <span style="color:#1d4ed8;">${esc(fmtMoney(sp.perTWD, 'TWD'))}</span>
              ${curr !== 'TWD' ? `<span style="font-size:11px;font-weight:800;color:#64748b;margin-left:3px;">(${esc(fmtMoney(sp.perForeign, curr))})</span>` : ''}
            </div>
          </div>
          ${vm.isEditor ? `
            <button type="button" class="sep-btn-ghost" style="height:26px;font-size:10.5px;padding:0 8px;" data-act="open-edit" data-id="${esc(exp.id)}">
              ✏️ 調人數/份數
            </button>
          ` : ''}
        </div>

        <!-- 底部一鍵加入我的支出 ＋ 待收回註記 ＋ 複製平分明細 -->
        <div class="sep-split-foot">
          ${vm.isEditor ? `
            <button type="button" class="sep-addmine-btn ${sp.addedToMine ? 'sep-added' : 'sep-pending'}" data-act="toggle-add-mine" data-id="${esc(exp.id)}">
              ${sp.addedToMine
                ? '✅ 已加入我的支出'
                : `➕ 加入我的支出 (${esc(fmtMoney(sp.myTWD, 'TWD'))})`}
            </button>
          ` : `
            <span class="sep-mine-badge ${sp.addedToMine ? 'sep-in' : 'sep-out'}">
              ${sp.addedToMine ? '✅ 已計入個人支出' : '⏳ 尚未計入個人支出'}
            </span>
          `}

          <div style="display:flex;align-items:center;gap:5px;margin-left:auto;">
            ${(vm.isEditor && sp.othersTWD > 0) ? `
              <button type="button" class="sep-settled-btn sep-tnum ${sp.settled ? 'sep-done' : 'sep-due'}" data-act="toggle-settled" data-id="${esc(exp.id)}" title="點此註記他人分攤款項是否已收齊">
                ${sp.settled ? '✓ 已收齊' : `待收 ${esc(fmtMoney(sp.othersTWD, 'TWD'))}`}
              </button>
            ` : ''}
            <button type="button" class="sep-mini-btn" style="width:auto;padding:0 7px;font-size:10.5px;font-weight:900;" data-act="copy-split" data-id="${esc(exp.id)}" title="複製這筆平分金額明細貼 LINE">
              📋 平分
            </button>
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
          const subTWD = g.items.reduce((s, i) => s + calcExpSplit(i).effectiveTWD, 0);
          const collapsed = Boolean(state.collapsedGroups[g.name]);
          return `
            <div class="sep-group-card">
              <button type="button" class="sep-group-head" data-act="toggle-group" data-group="${esc(g.name)}"
                      style="background:${g.color}12;border-bottom:${collapsed ? 'none' : `1px solid ${g.color}28`};">
                <div class="sep-group-left">
                  <span style="font-size:16px;">${g.icon}</span>
                  <span style="font-size:14px;font-weight:900;color:#0f172a;">${esc(g.name)}</span>
                  <span style="font-size:10.5px;font-weight:900;background:#ffffff;border:1px solid #e2e8f0;color:#475569;padding:1px 7px;border-radius:999px;">${g.items.length}筆</span>
                </div>
                <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
                  <span class="sep-tnum" style="font-size:14px;font-weight:900;color:#0f172a;">${esc(fmtMoney(subTWD, 'TWD'))}</span>
                  <span style="font-size:10.5px;color:#64748b;">${collapsed ? '▼' : '▲'}</span>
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
  // 7. 渲染花費主舞台（零閃爍同步替換原生區塊）
  // ==========================================================================
  function renderExpenseStageNow(retryCount = 0) {
    const vm = state.vm;
    if (!vm || vm.appState !== 'TRIP' || vm.currentView !== '花費') {
      cleanupInlineStage();
      return;
    }

    const container = findMainContentContainer();
    if (!container) {
      if (retryCount < 30) {
        requestAnimationFrame(() => renderExpenseStageNow(retryCount + 1));
      }
      return;
    }

    const nativeViewEl = findNativeExpenseView(container);
    // 給 Vue 幾幀時間掛載原生分頁節點；若仍未出現則直接保底掛進主容器，絕不白屏
    if (!nativeViewEl && retryCount < 6) {
      requestAnimationFrame(() => renderExpenseStageNow(retryCount + 1));
      return;
    }

    if (state.nativeViewEl && state.nativeViewEl !== nativeViewEl && state.nativeViewEl.isConnected) {
      try { state.nativeViewEl.removeAttribute('data-sep-hidden'); } catch (e) {}
    }
    state.nativeViewEl = nativeViewEl;
    const stage = ensureInlineStage(container, nativeViewEl);

    const effectiveProMode = vm.isEditor ? state.proMode : true;

    // 僅編輯者手動切換暫看原始版面
    if (vm.isEditor && !effectiveProMode) {
      if (nativeViewEl) nativeViewEl.removeAttribute('data-sep-hidden');
      setStageHtml(stage, `
        <div class="sep-mode-banner">
          <div class="sep-mode-banner-text">📋 目前暫時顯示原始花費版面（預覽與分享連結僅會呈現新版金融看板）</div>
          <button type="button" class="sep-mode-banner-btn" data-act="mode-pro">✨ 返回新版花費看板</button>
        </div>
      `);
      return;
    }

    // 若非編輯者且未公開花費，安全提示並隱藏原頁
    const isPublic = Boolean(vm.tripData?.expenseSettings?.isPublic);
    if (!vm.isEditor && !isPublic) {
      if (nativeViewEl) nativeViewEl.setAttribute('data-sep-hidden', '1');
      setStageHtml(stage, `
        <div class="sep-empty-box">
          <div style="font-size:36px;margin-bottom:8px;">🔒</div>
          <div style="font-size:14.5px;font-weight:900;color:#334155;">此行程花費目前設定為僅限共編成員檢視</div>
        </div>
      `);
      return;
    }

    try {
      const sum = computeSummary();
      const budgetTWD = getBudgetTWD();
      const displayTWD = state.filterCat === 'ALL' ? sum.totalTWD : sum.filteredTWD;
      const scopeTitle = state.filterCat === 'ALL'
        ? (sum.hasAnySplit ? '💼 我的實際總支出' : '預估總開銷')
        : `${getCatMeta(state.filterCat).icon} ${state.filterCat}${sum.hasAnySplit ? '我的小計' : '分類小計'}`;

      // 🎯 預算進度條（同時呈現 % 數 ＋ 剩餘/超支金額 ＋ 上限金額）
      let budgetHtml = '';
      if (budgetTWD > 0) {
        const pct = Math.round((sum.totalTWD / budgetTWD) * 100);
        const barW = Math.min(100, Math.max(0, pct));
        const diff = budgetTWD - sum.totalTWD;
        const isOver = diff < 0;
        const fillBg = isOver
          ? 'linear-gradient(90deg, #fb7185, #f43f5e)'
          : (pct >= 85 ? 'linear-gradient(90deg, #facc15, #fb923c)' : 'linear-gradient(90deg, #34d399, #2dd4bf)');
        budgetHtml = `
          <button type="button" class="sep-budget-btn" ${vm.isEditor ? 'data-act="open-budget"' : 'style="cursor:default;"'}>
            <div class="sep-budget-row sep-tnum">
              <span style="color:${isOver ? '#fecdd3' : '#a7f3d0'};">
                🎯 預算 ${pct}% · ${isOver ? `超支 ${esc(fmtMoney(Math.abs(diff), 'TWD'))}` : `剩 ${esc(fmtMoney(diff, 'TWD'))}`}
              </span>
              <span style="color:rgba(255,255,255,0.78);">上限 ${esc(fmtMoney(budgetTWD, 'TWD'))}${vm.isEditor ? ' ✏️' : ''}</span>
            </div>
            <div class="sep-budget-track">
              <div class="sep-budget-fill" style="width:${barW}%;background:${fillBg};"></div>
            </div>
          </button>
        `;
      } else if (vm.isEditor) {
        budgetHtml = `
          <div class="sep-budget-empty">
            <button type="button" class="sep-dash-btn" style="font-size:10.5px;padding:3px 9px;" data-act="open-budget">🎯 設定總預算上限</button>
          </div>
        `;
      }

      // ✂️ 只要有啟用平分的帳目，儀表板自動多出「整筆原額 vs 待收回」雙欄核對條
      const reconcileHtml = sum.hasAnySplit
        ? `
          <div class="sep-reconcile-grid sep-tnum">
            <div class="sep-reconcile-cell">
              <div class="sep-reconcile-lbl">🧾 全部整筆原額</div>
              <div class="sep-reconcile-val">${esc(fmtMoney(sum.grossTotalTWD, 'TWD'))}</div>
            </div>
            <div class="sep-reconcile-cell ${sum.pendingCollectTWD > 0 ? 'sep-due' : 'sep-clear'}">
              <div class="sep-reconcile-lbl" style="color:${sum.pendingCollectTWD > 0 ? '#fecdd3' : '#a7f3d0'};">💰 待向他人收回</div>
              <div class="sep-reconcile-val" style="color:${sum.pendingCollectTWD > 0 ? '#fef08a' : '#a7f3d0'};">
                ${sum.pendingCollectTWD > 0 ? esc(fmtMoney(sum.pendingCollectTWD, 'TWD')) : '已全數收齊 ✨'}
              </div>
            </div>
          </div>
        `
        : '';

      const stackSegments = sum.byCat
        .filter(c => c.amount > 0)
        .map(c => `<div style="width:${c.pct}%;background:${c.color};" title="${esc(c.name)} ${c.pct}%"></div>`)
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

      const pendingAddBannerHtml = (vm.isEditor && sum.pendingAddCount > 0)
        ? `
          <div class="sep-pending-banner">
            <span>💡 有 ${sum.pendingAddCount} 筆已平分的公帳尚未「加入我的支出」</span>
          </div>
        `
        : '';

      const pendingTickets = vm.isEditor ? collectPendingItineraryTickets() : [];
      const pendingTicketsBannerHtml = pendingTickets.length > 0
        ? `
          <div class="sep-pending-banner" style="background:#fdf2f8;border-color:#fbcfe8;color:#9d174d;">
            <span>🎟️ 行程中有 ${pendingTickets.length} 筆景點門票尚未入帳</span>
            <button type="button" class="sep-btn-add" style="height:25px;padding:0 10px;font-size:11px;background:linear-gradient(135deg,#ec4899,#db2777);" data-act="import-itin-tickets">
              💸 一鍵匯入
            </button>
          </div>
        `
        : '';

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
            <button type="button" class="sep-btn-ghost ${isPublic ? 'sep-pub' : ''}" data-act="toggle-public" title="切換訪客是否可查看花費">
              ${isPublic ? '👀 公開' : '🔒 共編'}
            </button>
            <button type="button" class="sep-btn-ghost ${state.settingsOpen ? 'sep-on' : ''}" data-act="toggle-settings" title="版面選項">⚙️</button>
            <button type="button" class="sep-btn-add" data-act="open-add">＋ 記一筆</button>
          </div>
        `
        : '';

      const settingsPanelHtml = (vm.isEditor && state.settingsOpen)
        ? `
          <div class="sep-settings-panel">
            <span style="font-size:11.5px;font-weight:700;color:#64748b;">預覽與分享連結一律呈現新版金融看板</span>
            <button type="button" class="sep-raw-link" data-act="mode-raw">暫時檢視原始版面</button>
          </div>
        `
        : '';

      let contentHtml = '';
      if (sum.all.length === 0) {
        contentHtml = `
          <div class="sep-empty-box">
            <div style="font-size:38px;margin-bottom:8px;">💸</div>
            <div style="font-size:15px;font-weight:900;color:#1e293b;margin-bottom:4px;">尚未新增任何花費紀錄</div>
            <div style="font-size:12px;font-weight:700;color:#64748b;margin-bottom:14px;">支援多幣別即時換算、多人平分公帳與一鍵加入個人支出！</div>
            ${vm.isEditor ? `<button type="button" class="sep-btn-add" style="height:36px;padding:0 16px;font-size:13px;" data-act="open-add">＋ 記下第一筆花費</button>` : ''}
          </div>
        `;
      } else if (state.viewMode === 'group') {
        contentHtml = renderGroupedList(sum);
      } else {
        contentHtml = `<div class="sep-list">${sum.filtered.map(item => renderExpenseCard(item, sum.all.indexOf(item), sum.all.length)).join('')}</div>`;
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

        <div class="sep-dash">
          <div class="sep-dash-top">
            <div class="sep-dash-left">
              <div class="sep-dash-scope">
                <span>${esc(scopeTitle)}</span>
                ${(!sum.hasAnySplit && sum.headcount > 0) ? `<span class="sep-dash-per sep-tnum">· 人均 ${esc(fmtMoney(sum.perPersonTWD, 'TWD'))}</span>` : ''}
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
          ${reconcileHtml}

          ${sum.all.length > 0 ? `
            <div class="sep-stack-track">
              ${stackSegments || '<div style="width:100%;background:rgba(255,255,255,0.2);"></div>'}
            </div>
          ` : ''}
        </div>

        ${catStripHtml}
        ${pendingTicketsBannerHtml}
        ${pendingAddBannerHtml}
        ${contentHtml}
      `);
      if (nativeViewEl) nativeViewEl.setAttribute('data-sep-hidden', '1');
    } catch (err) {
      console.error('[expense-plugin] render error:', err);
      if (nativeViewEl) nativeViewEl.removeAttribute('data-sep-hidden');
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
  // 8. 正中央彈窗：👥 設定人數 / 🎯 設定預算 / ✏️ 記一筆＆整筆平分快編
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

  function openEditModal(expOrNull, forceEnableSplit = false) {
    if (!state.vm?.isEditor) return;
    const defaultCurr = detectCurrencyByDest(state.vm.tripData?.destination);
    const defaultRate = Number(getRatesMap()[defaultCurr]) || 1;
    const defaultSplitBy = Math.max(2, getHeadcount() || 2);

    if (expOrNull) {
      state.editOriginalId = expOrNull.id;
      const details = Array.isArray(expOrNull.details) && expOrNull.details.length > 0
        ? expOrNull.details.map(d => ({
            id: d.id || genId('dt_'),
            type: d.type || 'single',
            price: d.price !== undefined && d.price !== null ? d.price : ''
          }))
        : [{ id: genId('dt_'), type: 'single', price: '' }];
      const origSp = expOrNull.split || {};
      const spEnabled = Boolean(forceEnableSplit || origSp.enabled);
      const spBy = Math.max(2, parseInt(origSp.splitBy, 10) || defaultSplitBy);
      const spMy = origSp.myShares !== undefined && origSp.myShares !== null
        ? Math.min(spBy, Math.max(0, Number(origSp.myShares) || 0))
        : 1;
      state.editDraft = {
        category: expOrNull.category || '其他',
        name: expOrNull.name || '',
        isIncluded: expOrNull.isIncluded !== false,
        currency: expOrNull.currency || defaultCurr,
        exchangeRate: (expOrNull.exchangeRate !== undefined && expOrNull.exchangeRate !== null && expOrNull.exchangeRate !== '')
          ? Number(expOrNull.exchangeRate)
          : defaultRate,
        memo: expOrNull.memo || '',
        details,
        split: {
          enabled: spEnabled,
          splitBy: spBy,
          myShares: spMy,
          addedToMine: origSp.addedToMine !== false,
          settled: Boolean(origSp.settled)
        }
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
        details: [{ id: genId('dt_'), type: forceEnableSplit ? 'single' : (getHeadcount() > 0 ? 'adult' : 'single'), price: '' }],
        split: {
          enabled: Boolean(forceEnableSplit),
          splitBy: defaultSplitBy,
          myShares: 1,
          addedToMine: true,
          settled: false
        }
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
    const splitOnEl = document.getElementById('sep-f-split-on');
    const addMineEl = document.getElementById('sep-f-add-mine');
    if (nameEl) d.name = nameEl.value;
    if (rateEl) d.exchangeRate = Number(rateEl.value) || 1;
    if (incEl) d.isIncluded = incEl.checked;
    if (memoEl) d.memo = memoEl.value;
    if (d.split) {
      if (splitOnEl) d.split.enabled = splitOnEl.checked;
      if (addMineEl) d.split.addedToMine = addMineEl.checked;
    }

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

    modalHostEl.setAttribute('data-modal-type', state.activeModal);

    if (state.activeModal === 'pax') {
      const pax = getPaxObj();
      mountOrUpdateModal({
        key: 'pax',
        maxWidth: '390px',
        headHtml: `
          <h3 class="sep-modal-title">👥 設定家庭計算人數</h3>
          <button type="button" class="sep-modal-close" data-act="close-modal">✕</button>
        `,
        bodyHtml: PAX_TYPES.slice(0, 5).map(pt => `
          <div class="sep-pax-row">
            <span style="font-size:13px;font-weight:900;color:${pt.color};">${esc(pt.fullLabel)}</span>
            <div class="sep-stepper">
              <button type="button" class="sep-step-btn" data-act="step-pax" data-key="${pt.key}" data-delta="-1">−</button>
              <span class="sep-tnum" style="min-width:26px;text-align:center;font-size:15.5px;font-weight:900;color:#0f172a;">${pax[pt.key]}</span>
              <button type="button" class="sep-step-btn" data-act="step-pax" data-key="${pt.key}" data-delta="1">＋</button>
            </div>
          </div>
        `).join(''),
        footStyle: 'justify-content:flex-end;',
        footHtml: `<button type="button" class="sep-btn-save" style="width:100%;" data-act="close-modal">✅ 完成並重算花費</button>`
      });
      return;
    }

    if (state.activeModal === 'budget') {
      const curBudget = getBudgetTWD();
      const presets = [30000, 50000, 100000, 150000, 200000, 300000];
      const alreadyOpen = document.getElementById('sep-modal-shell')?.getAttribute('data-modal-key') === 'budget';
      mountOrUpdateModal({
        key: 'budget',
        maxWidth: '390px',
        headStyle: 'background:linear-gradient(135deg,#047857,#0f766e);',
        headHtml: `
          <h3 class="sep-modal-title">🎯 設定旅程總預算 (TWD)</h3>
          <button type="button" class="sep-modal-close" data-act="close-modal">✕</button>
        `,
        bodyHtml: `
          <div class="sep-form-card">
            <div class="sep-field">
              <label>台幣總預算上限（輸入 0 或留空代表不設限）</label>
              <input id="sep-f-budget" type="number" step="5000" min="0" class="sep-input sep-tnum" style="text-align:center;font-size:18px;"
                     value="${curBudget || ''}" placeholder="例如：150000" />
            </div>
            <div class="sep-preset-row">
              ${presets.map(v => `
                <button type="button" class="sep-preset-pill" data-act="pick-budget" data-val="${v}">${v / 10000}萬</button>
              `).join('')}
              <button type="button" class="sep-preset-pill" style="background:#f1f5f9;color:#64748b;" data-act="pick-budget" data-val="0">清除</button>
            </div>
          </div>
        `,
        footStyle: 'justify-content:flex-end;',
        footHtml: `
          <button type="button" class="sep-btn-cancel" data-act="close-modal">取消</button>
          <button type="button" class="sep-btn-save" data-act="save-budget">💾 儲存預算</button>
        `
      });
      if (!alreadyOpen) {
        setTimeout(() => {
          const inp = document.getElementById('sep-f-budget');
          if (inp) { try { inp.focus(); inp.select(); } catch (e) {} }
        }, 30);
      }
      return;
    }

    if (state.activeModal === 'edit' && state.editDraft) {
      const d = state.editDraft;
      const currencies = getCurrencyList();
      const sp = calcExpSplit(d);
      const previewTWD = sp.grossTWD;
      const previewForeign = sp.grossForeign;
      const splitObj = d.split || { enabled: false, splitBy: 2, myShares: 1, addedToMine: true, settled: false };
      const splitPresets = [2, 3, 4, 5, 6, 8, 10];

      const headHtml = `
        <h3 class="sep-modal-title">${state.editOriginalId ? '✏️ 編輯花費項目' : '＋ 記一筆新花費'}</h3>
        <button type="button" class="sep-modal-close" data-act="close-modal">✕</button>
      `;

      const bodyHtml = `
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
            <span style="font-size:11.5px;font-weight:900;color:#334155;">💰 ${splitObj.enabled ? '整筆原始金額明細' : '費用明細與適用對象'}</span>
            <button type="button" class="sep-btn-ghost sep-pub" style="height:26px;font-size:11px;" data-act="draft-add-row">＋ 新增對象</button>
          </div>

          <div style="display:flex;flex-direction:column;gap:6px;">
            ${d.details.map((row, rIdx) => `
              <div style="display:flex;align-items:center;gap:6px;">
                <select data-row-type="${rIdx}" class="sep-select" style="width:112px;padding:6px 6px;font-size:12px;">
                  ${PAX_TYPES.map(pt => `<option value="${pt.key}" ${row.type === pt.key ? 'selected' : ''}>${pt.label}</option>`).join('')}
                </select>
                <input type="number" step="any" data-row-price="${rIdx}" class="sep-input sep-tnum" style="flex:1;padding:6px 8px;font-size:13px;"
                       value="${esc(row.price)}" placeholder="${splitObj.enabled ? `整筆總額 (${esc(d.currency)})` : `單價 (${esc(d.currency)})`}" />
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
              <div id="sep-draft-twd" class="sep-tnum" style="font-size:15px;font-weight:900;color:#047857;">${splitObj.enabled ? '整筆 ' : '約 '}${esc(fmtMoney(previewTWD, 'TWD'))}</div>
              ${d.currency !== 'TWD' ? `<div id="sep-draft-for" class="sep-tnum" style="font-size:10.5px;font-weight:800;color:#64748b;">外幣 ${esc(fmtMoney(previewForeign, d.currency))}</div>` : ''}
            </div>
          </div>
        </div>

        <!-- ✂️ 方案 A：整筆多人平分 ＆ 加入我的支出設定 -->
        <div class="sep-form-card" style="${splitObj.enabled ? 'border:1.5px solid #34d399;' : ''}">
          <label style="display:flex;align-items:center;justify-content:space-between;gap:8px;cursor:pointer;margin:0;">
            <span style="font-size:12.5px;font-weight:900;color:#0f172a;">✂️ 這筆需要多人平分（保留整筆原額）</span>
            <input id="sep-f-split-on" type="checkbox" ${splitObj.enabled ? 'checked' : ''} style="width:16px;height:16px;accent-color:#059669;" />
          </label>

          ${splitObj.enabled ? `
            <div style="padding-top:8px;border-top:1px solid #f1f5f9;display:flex;flex-direction:column;gap:9px;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <span style="font-size:11.5px;font-weight:800;color:#475569;">總共幾人 / 幾份平分？</span>
                <div class="sep-stepper">
                  <button type="button" class="sep-step-btn" style="width:28px;height:28px;font-size:15px;" data-act="step-split-by" data-delta="-1">−</button>
                  <span class="sep-tnum" style="min-width:28px;text-align:center;font-size:15px;font-weight:900;color:#0f172a;">${splitObj.splitBy}</span>
                  <button type="button" class="sep-step-btn" style="width:28px;height:28px;font-size:15px;" data-act="step-split-by" data-delta="1">＋</button>
                </div>
              </div>

              <div class="sep-preset-row" style="justify-content:flex-start;">
                ${splitPresets.map(num => `
                  <button type="button" class="sep-preset-pill" style="padding:3px 9px;font-size:11px;${splitObj.splitBy === num ? 'background:#0f172a;border-color:#0f172a;color:#ffffff;' : ''}"
                          data-act="pick-split-by" data-val="${num}">${num}人</button>
                `).join('')}
              </div>

              <div id="sep-split-live" class="sep-split-preview-box">
                <div style="font-size:10.5px;font-weight:800;color:#1d4ed8;">平分後「每人金額」</div>
                <div class="sep-tnum" style="font-size:18px;font-weight:900;color:#1e3a8a;margin-top:2px;">
                  ${esc(fmtMoney(sp.perTWD, 'TWD'))}
                  ${d.currency !== 'TWD' ? `<span style="font-size:12px;font-weight:800;color:#2563eb;margin-left:4px;">(${esc(fmtMoney(sp.perForeign, d.currency))})</span>` : ''}
                </div>
              </div>

              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:4px;border-top:1px dashed #e2e8f0;">
                <div>
                  <div style="font-size:11.5px;font-weight:800;color:#334155;">我自己（或我們家）占幾份？</div>
                  <div style="font-size:10px;font-weight:700;color:#94a3b8;">個人 1 份 / 幫家人共出 2 份 / 純代墊 0 份</div>
                </div>
                <div class="sep-stepper">
                  <button type="button" class="sep-step-btn" style="width:28px;height:28px;font-size:15px;" data-act="step-my-shares" data-delta="-1">−</button>
                  <span class="sep-tnum" style="min-width:28px;text-align:center;font-size:15px;font-weight:900;color:#047857;">${splitObj.myShares}</span>
                  <button type="button" class="sep-step-btn" style="width:28px;height:28px;font-size:15px;" data-act="step-my-shares" data-delta="1">＋</button>
                </div>
              </div>

              <label class="sep-split-addmine-card">
                <div>
                  <div style="font-size:12px;font-weight:900;color:#065f46;">➕ 加入「我的實際總支出」</div>
                  <div id="sep-split-mine-txt" class="sep-tnum" style="font-size:10.5px;font-weight:800;color:#047857;margin-top:1px;">
                    將計入 ${esc(fmtMoney(sp.myTWD, 'TWD'))}（他人分攤 ${esc(fmtMoney(sp.othersTWD, 'TWD'))}）
                  </div>
                </div>
                <input id="sep-f-add-mine" type="checkbox" ${splitObj.addedToMine ? 'checked' : ''} style="width:16px;height:16px;accent-color:#059669;flex-shrink:0;" />
              </label>
            </div>
          ` : `
            <div style="font-size:11px;font-weight:700;color:#94a3b8;">
              勾選後可除以人數算出每人金額，並只把「您的份額」加入個人總支出（同時保留整筆原始金額方便對帳）。
            </div>
          `}
        </div>

        <!-- 備註 -->
        <div class="sep-form-card">
          <div class="sep-field">
            <label>📝 備註（付款方式、刷卡優惠、誰代墊...）</label>
            <textarea id="sep-f-memo" class="sep-textarea" placeholder="選填...">${esc(d.memo)}</textarea>
          </div>
        </div>
      `;

      const footHtml = `
        ${state.editOriginalId
          ? `<button type="button" class="sep-btn-danger" data-act="delete-exp-modal">🗑️ 刪除</button>`
          : '<span></span>'}
        <div style="display:flex;gap:7px;">
          <button type="button" class="sep-btn-cancel" data-act="close-modal">取消</button>
          <button type="button" class="sep-btn-save" data-act="save-exp">💾 儲存花費</button>
        </div>
      `;

      mountOrUpdateModal({
        key: 'edit',
        maxWidth: '460px',
        headHtml,
        bodyHtml,
        footHtml
      });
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

    if (d.split && d.split.enabled) {
      const splitBy = Math.max(2, parseInt(d.split.splitBy, 10) || 2);
      const myShares = Math.min(splitBy, Math.max(0, Number(d.split.myShares ?? 1)));
      payload.split = {
        enabled: true,
        splitBy,
        myShares,
        addedToMine: Boolean(d.split.addedToMine),
        settled: Boolean(d.split.settled)
      };
    }

    if (state.editOriginalId) {
      const target = vm.tripData.expenses.find(e => e && e.id === state.editOriginalId);
      if (target) {
        Object.assign(target, payload);
        if (!payload.split && target.split) delete target.split;
      }
      showToast('✅ 已更新花費紀錄');
    } else {
      vm.tripData.expenses.unshift({ id: genId('exp_'), ...payload });
      showToast('✅ 已新增一筆花費');
    }

    closeModal();
    scheduleRender(true);
  }

  function confirmDeleteExpenseById(id, closeAfter = false) {
    const vm = state.vm;
    if (!vm?.isEditor || !Array.isArray(vm.tripData?.expenses)) return;
    const idx = vm.tripData.expenses.findIndex(e => e && e.id === id);
    if (idx === -1) return;
    const name = vm.tripData.expenses[idx]?.name || '此筆花費';
    const doDel = () => {
      const curIdx = vm.tripData.expenses.findIndex(e => e && e.id === id);
      if (curIdx !== -1) vm.tripData.expenses.splice(curIdx, 1);
      if (closeAfter) closeModal();
      scheduleRender(true);
      showToast('🗑️ 已刪除此筆花費');
    };
    if (typeof vm.customConfirm === 'function') {
      vm.customConfirm(`確定要刪除「${name}」嗎？`, doDel);
    } else {
      doDel();
    }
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
      const sp = calcExpSplit(state.editDraft);
      const curr = state.editDraft.currency || 'TWD';
      const twdEl = document.getElementById('sep-draft-twd');
      const forEl = document.getElementById('sep-draft-for');
      const liveBox = document.getElementById('sep-split-live');
      const mineTxt = document.getElementById('sep-split-mine-txt');
      if (twdEl) twdEl.textContent = `${sp.isSplit ? '整筆 ' : '約 '}${fmtMoney(sp.grossTWD, 'TWD')}`;
      if (forEl) forEl.textContent = `外幣 ${fmtMoney(sp.grossForeign, curr)}`;
      if (liveBox && sp.isSplit) {
        liveBox.innerHTML = `
          <div style="font-size:10.5px;font-weight:800;color:#1d4ed8;">平分後「每人金額」</div>
          <div class="sep-tnum" style="font-size:18px;font-weight:900;color:#1e3a8a;margin-top:2px;">
            ${esc(fmtMoney(sp.perTWD, 'TWD'))}
            ${curr !== 'TWD' ? `<span style="font-size:12px;font-weight:800;color:#2563eb;margin-left:4px;">(${esc(fmtMoney(sp.perForeign, curr))})</span>` : ''}
          </div>
        `;
      }
      if (mineTxt && sp.isSplit) {
        mineTxt.textContent = `將計入 ${fmtMoney(sp.myTWD, 'TWD')}（他人分攤 ${fmtMoney(sp.othersTWD, 'TWD')}）`;
      }
    }
  }

  function handleModalChange(e) {
    const t = e.target;
    if (state.activeModal !== 'edit' || !t) return;
    if (t.id === 'sep-f-add-mine' || t.id === 'sep-f-inc') {
      syncDraftFromDom();
      return;
    }
    if (t.hasAttribute('data-row-type') || t.id === 'sep-f-split-on') {
      syncDraftFromDom();
      renderModal();
    }
  }

  function handleModalKeydown(e) {
    if (e.key === 'Enter' && !e.isComposing) {
      if (e.target && e.target.tagName === 'TEXTAREA') return;
      if (state.activeModal === 'budget' && e.target?.id === 'sep-f-budget') {
        e.preventDefault();
        const cfg = ensureExpenseSettings();
        cfg.budgetTWD = Math.max(0, Number(e.target.value) || 0);
        closeModal();
        scheduleRender(true);
        showToast(cfg.budgetTWD > 0 ? `🎯 已設定總預算 ${fmtMoney(cfg.budgetTWD, 'TWD')}` : '🎯 已清除總預算上限');
      } else if (state.activeModal === 'edit') {
        e.preventDefault();
        saveEditModal();
      }
    }
  }

  function handleGlobalClick(e) {
    const vm = state.vm;
    if (!vm) return;

    if (e.target && e.target.getAttribute && e.target.getAttribute('data-act') === 'close-backdrop') {
      // 方案 2 防呆：記帳編輯與預算輸入表單禁止點擊黑背景誤關，防止選字拖出視窗丟稿
      if (state.activeModal === 'edit' || state.activeModal === 'budget') {
        return;
      }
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
      const cat = el.getAttribute('data-cat') || 'ALL';
      state.filterCat = (state.filterCat === cat && cat !== 'ALL') ? 'ALL' : cat;
      renderExpenseStageNow(0);
    } else if (act === 'toggle-group') {
      const g = el.getAttribute('data-group');
      if (g) {
        state.collapsedGroups[g] = !state.collapsedGroups[g];
        renderExpenseStageNow(0);
      }
    } else if (act === 'toggle-public' && vm.isEditor) {
      const cfg = ensureExpenseSettings();
      cfg.isPublic = !cfg.isPublic;
      scheduleRender(true);
      showToast(cfg.isPublic ? '👀 已切換為「訪客可見」' : '🔒 已切換為「僅共編可見」');
    } else if (act === 'open-pax') {
      openPaxModal();
    } else if (act === 'step-pax' && vm.isEditor) {
      const cfg = ensureExpenseSettings();
      const key = el.getAttribute('data-key');
      const delta = Number(el.getAttribute('data-delta')) || 0;
      if (key && key in cfg.pax) {
        cfg.pax[key] = Math.max(0, (Number(cfg.pax[key]) || 0) + delta);
        renderModal();
        scheduleRender(true);
      }
    } else if (act === 'open-budget') {
      openBudgetModal();
    } else if (act === 'pick-budget') {
      const inp = document.getElementById('sep-f-budget');
      if (inp) inp.value = el.getAttribute('data-val') || '0';
    } else if (act === 'save-budget' && vm.isEditor) {
      const cfg = ensureExpenseSettings();
      const val = Number(document.getElementById('sep-f-budget')?.value) || 0;
      cfg.budgetTWD = Math.max(0, val);
      closeModal();
      scheduleRender(true);
      showToast(cfg.budgetTWD > 0 ? `🎯 已設定總預算 ${fmtMoney(cfg.budgetTWD, 'TWD')}` : '🎯 已清除總預算上限');
    } else if (act === 'copy-summary') {
      const sum = computeSummary();
      copyText(buildLineSummaryText(sum)).then(ok => {
        if (ok) showToast('📋 已複製花費總結，可直接貼到 LINE！');
      });
    } else if (act === 'import-itin-tickets' && vm.isEditor) {
      const count = importItineraryTicketsToExpenses();
      if (count > 0) {
        scheduleRender(true);
        showToast(`🎟️ 已將 ${count} 筆行程門票匯入【花費】門票分類！`);
      }
    } else if (act === 'open-add') {
      openEditModal(null, false);
    } else if (act === 'open-edit') {
      const id = el.getAttribute('data-id');
      const found = list.find(x => x && x.id === id);
      if (found) openEditModal(found, false);
    } else if (act === 'open-quick-split' && vm.isEditor) {
      const id = el.getAttribute('data-id');
      const found = list.find(x => x && x.id === id);
      if (found) openEditModal(found, true);
    } else if (act === 'delete-exp') {
      confirmDeleteExpenseById(el.getAttribute('data-id'), false);
    } else if (act === 'delete-exp-modal' && state.editOriginalId) {
      confirmDeleteExpenseById(state.editOriginalId, true);
    } else if (act === 'toggle-add-mine' && vm.isEditor) {
      const id = el.getAttribute('data-id');
      const found = list.find(x => x && x.id === id);
      if (found && found.split && found.split.enabled) {
        found.split.addedToMine = found.split.addedToMine === false ? true : false;
        const sp = calcExpSplit(found);
        scheduleRender(true);
        showToast(found.split.addedToMine
          ? `✅ 已將您的份額 ${fmtMoney(sp.myTWD, 'TWD')} 加入「我的總支出」`
          : '⬜ 已暫時移出我的個人總支出');
      }
    } else if (act === 'toggle-settled' && vm.isEditor) {
      const id = el.getAttribute('data-id');
      const found = list.find(x => x && x.id === id);
      if (found && found.split && found.split.enabled) {
        found.split.settled = !found.split.settled;
        scheduleRender(true);
        showToast(found.split.settled ? '✅ 已標記他人分攤款項收齊' : '💰 已改回待收回狀態');
      }
    } else if (act === 'copy-split') {
      const id = el.getAttribute('data-id');
      const found = list.find(x => x && x.id === id);
      if (found) {
        copyText(buildSingleSplitCopyText(found)).then(ok => {
          if (ok) showToast('📋 已複製平分金額明細，可直接貼 LINE！');
        });
      }
    } else if (act === 'draft-cat' && state.editDraft) {
      syncDraftFromDom();
      state.editDraft.category = el.getAttribute('data-val') || '其他';
      renderModal();
    } else if (act === 'draft-curr' && state.editDraft) {
      syncDraftFromDom();
      const code = el.getAttribute('data-val') || 'TWD';
      state.editDraft.currency = code;
      state.editDraft.exchangeRate = code === 'TWD' ? 1 : (Number(getRatesMap()[code]) || 1);
      renderModal();
    } else if (act === 'draft-add-row' && state.editDraft) {
      syncDraftFromDom();
      state.editDraft.details.push({ id: genId('dt_'), type: 'single', price: '' });
      renderModal();
    } else if (act === 'draft-del-row' && state.editDraft) {
      syncDraftFromDom();
      const rIdx = Number(el.getAttribute('data-ridx'));
      if (!isNaN(rIdx) && state.editDraft.details.length > 1) {
        state.editDraft.details.splice(rIdx, 1);
        renderModal();
      }
    } else if (act === 'step-split-by' && state.editDraft?.split) {
      syncDraftFromDom();
      const next = Math.max(2, (parseInt(state.editDraft.split.splitBy, 10) || 2) + (Number(el.getAttribute('data-delta')) || 0));
      state.editDraft.split.splitBy = next;
      if (state.editDraft.split.myShares > next) state.editDraft.split.myShares = next;
      renderModal();
    } else if (act === 'pick-split-by' && state.editDraft?.split) {
      syncDraftFromDom();
      const num = Math.max(2, Number(el.getAttribute('data-val')) || 2);
      state.editDraft.split.splitBy = num;
      if (state.editDraft.split.myShares > num) state.editDraft.split.myShares = num;
      renderModal();
    } else if (act === 'step-my-shares' && state.editDraft?.split) {
      syncDraftFromDom();
      const maxS = Math.max(2, parseInt(state.editDraft.split.splitBy, 10) || 2);
      const cur = state.editDraft.split.myShares !== undefined ? Number(state.editDraft.split.myShares) : 1;
      state.editDraft.split.myShares = Math.min(maxS, Math.max(0, cur + (Number(el.getAttribute('data-delta')) || 0)));
      renderModal();
    } else if (act === 'save-exp') {
      saveEditModal();
    } else if (act === 'move-up' && vm.isEditor) {
      const idx = Number(el.getAttribute('data-idx'));
      if (typeof vm.moveExpenseUp === 'function') {
        vm.moveExpenseUp(idx);
      } else if (!isNaN(idx) && idx > 0 && idx < list.length) {
        const moved = list.splice(idx, 1)[0];
        list.splice(idx - 1, 0, moved);
      }
      scheduleRender(true);
    } else if (act === 'move-down' && vm.isEditor) {
      const idx = Number(el.getAttribute('data-idx'));
      if (typeof vm.moveExpenseDown === 'function') {
        vm.moveExpenseDown(idx);
      } else if (!isNaN(idx) && idx >= 0 && idx < list.length - 1) {
        const moved = list.splice(idx, 1)[0];
        list.splice(idx + 1, 0, moved);
      }
      scheduleRender(true);
    } else if (act === 'close-modal') {
      closeModal();
    }
  }

  // ==========================================================================
  // 10. 安全啟動器：掛載 Vue 3 監聽並以 flush: 'post' 零閃爍渲染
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
        if (vm.confirmDialog?.show || vm.alertDialog?.show) return;
        closeModal();
      }
    });

    if (typeof vm.$watch === 'function') {
      vm.$watch(() => vm.appState, () => scheduleRender(true), { flush: 'post' });
      vm.$watch(() => vm.currentTripId, () => scheduleRender(true), { flush: 'post' });
      vm.$watch(() => vm.isSetup, () => scheduleRender(true), { flush: 'post' });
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
      vm.$watch(() => vm.tripData, () => scheduleRender(false), { flush: 'post' });
      vm.$watch(() => vm.tripData?.expenses, () => scheduleRender(false), { deep: true, flush: 'post' });
      vm.$watch(() => vm.tripData?.expenseSettings, () => scheduleRender(false), { deep: true, flush: 'post' });
      vm.$watch(() => vm.tripData?.itinerary, () => {
        if (vm.currentView === '花費') scheduleRender(false);
      }, { deep: true, flush: 'post' });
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
