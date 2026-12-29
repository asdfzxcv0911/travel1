/**
 * ============================================================================
 * 智慧旅遊計畫 - 必買伴手禮與行程連動專業美化獨立外掛 (shopping-plugin.js)
 * 架構：IIFE + Vue 3 Instance Safe Hooking + Non-Invasive Isolated DOM
 * 特點：完全不修改 index.html 與其他外掛，支援台灣與各國旅遊共用
 * 內含 7 大實戰升級：
 *   1. 🔗 跨頁自動連動「📅 行程 ⇄ 🛍️ 購物」：行程符合店家關鍵字自動亮出「🛍️ 本站必買 (N)」，點開當場掃貨
 *   2. 🏪 雙視圖模式（「🗂️ 卡片」⇄「🏪 店家」整合於標題列），進店一秒集中所有代購與自用品
 *   3. 💰 方案 A 精緻緊湊漸層進度條：保留莓紅質感並大幅瘦身，即時呈現已購進度、外幣與台幣小計
 *   4. 📋 代購一鍵複製 LINE 請款明細：篩選特定對象時自動排版品名、數量、外幣、台幣與總額
 *   5. 💸 買完一鍵／批次轉入【花費】記帳：自動寫入「購物」分類並防重複入帳（刪除花費後可重新轉入）
 *   6. 🔎 全螢幕「給店員看」找貨大字卡 ＋ ✏️ 店家與對象快選膠囊編輯器（支援多圖上傳與設首圖）
 *   7. ⚡ Vue post-flush 零閃爍同步渲染 ＋ 預覽與分享連結徹底隱藏原始版面切換
 * ============================================================================
 */
(() => {
  'use strict';

  // 防止重複載入
  if (window.__SMART_SHOPPING_PLUGIN_LOADED__) return;
  window.__SMART_SHOPPING_PLUGIN_LOADED__ = true;

  // ==========================================================================
  // 1. 外掛獨立狀態管理
  // ==========================================================================
  const state = {
    vm: null,
    proMode: true,             // 編輯模式下暫看原始清單開關（預覽/分享一律強制為 true）
    settingsOpen: false,       // 編輯模式右上角「⚙️」展開狀態
    viewMode: 'cards',         // 'cards' (清單卡片) | 'stores' (依店家分組)
    filterType: 'ALL',         // 'ALL' | 'UNCHECKED' | 'CHECKED' | 'OWNER' | 'STORE'
    filterValue: '',           // 當 filterType 為 OWNER / STORE 時的值
    collapsedStores: {},       // 店家分組模式的收合狀態 { [storeKey]: true }
    activeModal: null,         // 'edit' | 'finder' | 'store-haul' | null
    editDraft: null,           // 新增 / 編輯商品時的暫存表單物件
    editOriginalId: null,      // null 代表新增，其餘代表編輯現有商品 ID
    uploadingImg: false,       // 圖片上傳中狀態
    finderIds: [],             // 找貨大字卡當前可切換的商品 ID 清單
    finderIndex: 0,            // 找貨大字卡當前索引
    haulContext: null,         // { activityText, firstStore } 跨頁行程掃貨彈窗資訊
    microQueued: false,
    badgeQueued: false,
    lastStageHtml: '',
    toastTimer: null,
    bodyPrevOverflow: '',
    htmlPrevOverflow: '',
    nativeViewEl: null,
    itineraryObserver: null,
    isMutatingBadges: false
  };

  let overlayRootEl = null;
  let toastEl = null;
  let modalHostEl = null;

  // 備用匯率表（優先讀取主程式即時匯率 vm.availableRates）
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

  // ==========================================================================
  // 2. 常見店家別名與跨頁關鍵字智慧配對引擎（行程 ⇄ 購物）
  // ==========================================================================
  const STORE_ALIAS_GROUPS = [
    ['唐吉訶德', '唐吉軻德', '驚安殿堂', '驚安', 'donki', 'don quijote', 'donquijote', 'ドンキ', 'ドン・キホーテ'],
    ['7-11', '7-eleven', 'seven-eleven', 'seven eleven', '小七', 'セブンイレブン', 'セブン', '711'],
    ['全家', 'familymart', 'family mart', 'ファミマ', 'ファミリーマート'],
    ['lawson', '羅森', 'ローソン'],
    ['松本清', 'matsukiyo', 'matsumoto kiyoshi', 'マツキヨ'],
    ['大國藥妝', '大國', 'daikoku', 'ダイコク'],
    ['sundrug', '尚都樂客', 'サンドラッグ'],
    ['sugi', 'スギ薬局', 'スギ藥局', '杉藥局'],
    ['welcia', 'ウエルシア'],
    ['olive young', 'oliveyoung', '올리브영'],
    ['大創', 'daiso', 'ダイソー'],
    ['uniqlo', '優衣庫', 'ユニクロ'],
    ['bic camera', 'biccamera', 'ビックカメラ', '必酷'],
    ['yodobashi', '友都八喜', 'ヨドバシ'],
    ['muji', '無印良品', '無印'],
    ['loft', 'ロフト'],
    ['@cosme', 'cosme'],
    ['東急hands', '東急手創', 'tokyu hands', 'ハンズ'],
    ['寶可夢', 'pokemon', 'ポケモン'],
    ['空港免稅', '機場免稅', '機場免稅店', 'airport duty free', 'duty free', '免稅店', '機場'],
    ['costco', '好市多'],
    ['全聯', 'pxmart'],
    ['寶雅', 'poya'],
    ['屈臣氏', 'watsons'],
    ['康是美', 'cosmed']
  ];

  // 泛型分類連動（當購物清單寫「藥妝店」而行程寫「松本清」時也能貼心命中）
  const GENERIC_CATEGORY_RULES = [
    {
      storeKeywords: ['藥妝', '藥局', 'drugstore', 'pharmacy'],
      activityKeywords: ['藥妝', '藥局', '松本清', '大國', 'sundrug', 'sugi', 'welcia', 'cocokara', 'tsuruha', '札幌藥妝', 'olive young', '屈臣氏', '康是美', '寶雅', 'スギ', 'マツキヨ', 'ダイコク']
    },
    {
      storeKeywords: ['超商', '便利商店', 'convenience store', 'コンビニ'],
      activityKeywords: ['超商', '便利商店', '7-11', '7-eleven', '全家', 'familymart', 'lawson', '羅森', 'seicomart', 'ministop', 'セブン', 'ファミマ', 'ローソン']
    },
    {
      storeKeywords: ['百貨', 'mall', 'outlet'],
      activityKeywords: ['百貨', 'outlet', 'mitsui', '三井', 'parco', '高島屋', '伊勢丹', '大丸', '阪急', '丸井', 'lalaport', 'aeon', '永旺', 'dream mall', '夢時代', '漢神', 'sogo', '新光三越']
    }
  ];

  // 安全關鍵字比對：避免極短英文字母（例如 "gu"）誤中 "guide"
  function textContainsKeyword(haystackRaw, kwRaw) {
    if (!haystackRaw || !kwRaw) return false;
    const hay = String(haystackRaw).toLowerCase().trim();
    const kw = String(kwRaw).toLowerCase().trim();
    if (!hay || !kw) return false;

    const isPureAscii = /^[a-z0-9\s\-_]+$/.test(kw);
    if (isPureAscii && kw.replace(/[^a-z0-9]/g, '').length <= 3) {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const reg = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
      return reg.test(hay);
    }
    return hay.includes(kw);
  }

  /**
   * 判斷某個「購物商品的店家」是否對應到某個「行程活動名稱」
   */
  function doesStoreMatchActivity(storeRaw, activityRaw) {
    const store = String(storeRaw || '').trim();
    const activity = String(activityRaw || '').trim();
    if (!store || !activity) return false;

    const storeLow = store.toLowerCase();
    const actLow = activity.toLowerCase();

    // 1. 直接子字串匹配（忽略大小寫與多餘空白，支援「唐吉訶德/藥妝店」等多重寫法）
    const storeTokens = store
      .split(/[\/／、,，|｜&＆+＋]+/)
      .map(s => s.trim())
      .filter(s => s.length >= 2);

    for (const tk of storeTokens) {
      if (textContainsKeyword(actLow, tk)) return true;
      const actCore = activity.replace(/[\s(（【\[].*$/, '').trim();
      if (actCore.length >= 2 && textContainsKeyword(tk, actCore)) return true;
    }

    // 2. 常見店家別名群組比對
    for (const group of STORE_ALIAS_GROUPS) {
      const storeInGroup = group.some(alias => textContainsKeyword(storeLow, alias));
      const actInGroup = group.some(alias => textContainsKeyword(actLow, alias));
      if (storeInGroup && actInGroup) return true;
    }

    // 3. 泛型品類規則（如「藥妝店」命中「松本清 / 大國」）
    for (const rule of GENERIC_CATEGORY_RULES) {
      const storeIsGeneric = rule.storeKeywords.some(k => textContainsKeyword(storeLow, k));
      if (storeIsGeneric && rule.activityKeywords.some(k => textContainsKeyword(actLow, k))) {
        return true;
      }
    }

    // 4. 針對「GU」特別處理詞邊界
    if (textContainsKeyword(storeLow, 'gu') && textContainsKeyword(actLow, 'gu')) return true;
    if ((textContainsKeyword(storeLow, 'gu') && textContainsKeyword(actLow, 'ジーユー')) ||
        (textContainsKeyword(storeLow, 'ジーユー') && textContainsKeyword(actLow, 'gu'))) {
      return true;
    }

    return false;
  }

  /**
   * 取得符合特定行程站點的所有購物清單項目
   */
  function getMatchingItemsForActivity(activityName) {
    const list = Array.isArray(state.vm?.tripData?.shoppingList) ? state.vm.tripData.shoppingList : [];
    if (!activityName || list.length === 0) return [];
    return list.filter(item => item && item.store && doesStoreMatchActivity(item.store, activityName));
  }

  // ==========================================================================
  // 3. 通用工具函式（金額、幣別、複製、LINE 請款格式化）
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

  function genId(prefix = 'sp_') {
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

  function fmtCurrency(val, code = 'TWD') {
    const n = Number(val) || 0;
    try {
      const digits = (code === 'JPY' || code === 'KRW' || code === 'TWD') ? 0 : 2;
      return new Intl.NumberFormat('zh-TW', {
        style: 'currency',
        currency: code,
        maximumFractionDigits: digits
      }).format(n);
    } catch (e) {
      return `${code} ${Math.round(n).toLocaleString('zh-TW')}`;
    }
  }

  function calcItemForeign(item) {
    const p = Number(item?.price) || 0;
    const q = Math.max(1, Number(item?.qty) || 1);
    return p * q;
  }

  function calcItemTWD(item) {
    const foreign = calcItemForeign(item);
    const rate = (item?.exchangeRate !== undefined && item?.exchangeRate !== null && item?.exchangeRate !== '')
      ? Number(item.exchangeRate)
      : (Number(getRatesMap()[item?.currency || 'TWD']) || 1);
    return foreign * (isNaN(rate) ? 1 : rate);
  }

  /**
   * 統計指定清單的動態小計（含已購件數、台幣總計、各外幣分組小計）
   */
  function computeListStats(items) {
    const list = Array.isArray(items) ? items : [];
    const totalCount = list.length;
    const checkedCount = list.filter(i => i.isChecked).length;
    const uncheckedCount = Math.max(0, totalCount - checkedCount);
    const pct = totalCount > 0 ? Math.round((checkedCount / totalCount) * 100) : 0;

    let totalTWD = 0;
    const foreignByCurr = {};

    list.forEach(item => {
      const twd = calcItemTWD(item);
      totalTWD += twd;
      const curr = item.currency || 'TWD';
      const fVal = calcItemForeign(item);
      if (fVal > 0 && curr !== 'TWD') {
        foreignByCurr[curr] = (foreignByCurr[curr] || 0) + fVal;
      }
    });

    const foreignEntries = Object.entries(foreignByCurr);
    return { totalCount, checkedCount, uncheckedCount, pct, totalTWD, foreignEntries };
  }

  /**
   * 檢查商品是否已經轉入【花費】，且該花費項目仍存在（若被刪掉則允許重新轉入）
   */
  function isItemSyncedToExpense(item) {
    if (!item || !item.expenseId) return false;
    const expenses = Array.isArray(state.vm?.tripData?.expenses) ? state.vm.tripData.expenses : [];
    return expenses.some(exp => exp && exp.id === item.expenseId);
  }

  /**
   * 將單一購物商品轉入【花費】的「購物」分類
   */
  function syncSingleItemToExpense(item, silent = false) {
    const vm = state.vm;
    if (!vm?.isEditor || !item) return false;
    if (isItemSyncedToExpense(item)) {
      if (!silent) showToast('✅ 這項商品已經轉入【花費】囉');
      return false;
    }

    if (!Array.isArray(vm.tripData.expenses)) vm.tripData.expenses = [];
    const qty = Math.max(1, Number(item.qty) || 1);
    const unitPrice = Number(item.price) || 0;
    const totalForeign = unitPrice * qty;
    const curr = item.currency || 'TWD';
    const rate = (item.exchangeRate !== undefined && item.exchangeRate !== null && item.exchangeRate !== '')
      ? Number(item.exchangeRate)
      : (Number(getRatesMap()[curr]) || 1);

    const memoParts = [];
    if (item.forWho) memoParts.push(`對象：${item.forWho}`);
    if (item.store) memoParts.push(`地點：${item.store}`);
    if (qty > 1) memoParts.push(`單價 ${fmtCurrency(unitPrice, curr)} × ${qty}`);
    if (item.memo) memoParts.push(item.memo);

    const expId = genId('exp_');
    vm.tripData.expenses.push({
      id: expId,
      isLocked: true,
      isIncluded: true,
      category: '購物',
      name: `${item.name || '購物商品'}${qty > 1 ? ` ×${qty}` : ''}`,
      memo: memoParts.join('｜'),
      currency: curr,
      exchangeRate: rate,
      details: [
        {
          id: genId('dt_'),
          type: 'single',
          price: totalForeign
        }
      ]
    });

    item.expenseId = expId;
    if (!silent) {
      showToast(`💸 已轉入【花費】購物分類：${item.name || '商品'}`);
    }
    return true;
  }

  /**
   * 產生漂亮的 LINE 請款明細純文字
   */
  function buildCopySummaryText(items, headerLabel) {
    const stats = computeListStats(items);
    const lines = [`🛍️ ${headerLabel}`];
    items.forEach((item, idx) => {
      const status = item.isChecked ? '✅' : '🛒';
      const qty = Math.max(1, Number(item.qty) || 1);
      const curr = item.currency || 'TWD';
      const foreignVal = calcItemForeign(item);
      const twdVal = calcItemTWD(item);
      let pricePart = '';
      if (foreignVal > 0) {
        if (curr !== 'TWD') {
          pricePart = ` — ${fmtCurrency(foreignVal, curr)}（約 ${fmtCurrency(twdVal, 'TWD')}）`;
        } else {
          pricePart = ` — ${fmtCurrency(twdVal, 'TWD')}`;
        }
      }
      const memoHint = item.memo ? `（${item.memo}）` : '';
      lines.push(`${idx + 1}. ${status} ${item.name || '未命名商品'} ×${qty}${pricePart}${memoHint}`);
    });
    lines.push('──────────');
    if (stats.foreignEntries.length > 0) {
      const fStr = stats.foreignEntries.map(([c, amt]) => fmtCurrency(amt, c)).join(' ＋ ');
      lines.push(`外幣小計：${fStr}`);
    }
    lines.push(`台幣合計：${fmtCurrency(stats.totalTWD, 'TWD')}`);
    return lines.join('\n');
  }

  function getUniqueOwners() {
    const list = Array.isArray(state.vm?.tripData?.shoppingList) ? state.vm.tripData.shoppingList : [];
    const set = new Set();
    list.forEach(i => {
      const w = String(i?.forWho || '').trim();
      if (w) set.add(w);
    });
    return Array.from(set);
  }

  function getUniqueStores() {
    const list = Array.isArray(state.vm?.tripData?.shoppingList) ? state.vm.tripData.shoppingList : [];
    const set = new Set();
    list.forEach(i => {
      const s = String(i?.store || '').trim();
      if (s) set.add(s);
    });
    return Array.from(set);
  }

  function getQuickOwnerSuggestions() {
    const set = new Set(['自用']);
    getUniqueOwners().forEach(o => set.add(o));
    const members = Array.isArray(state.vm?.tripData?.memberList) ? state.vm.tripData.memberList : [];
    members.forEach(m => {
      const n = String(m?.name || '').trim();
      if (n) set.add(n);
    });
    return Array.from(set).slice(0, 14);
  }

  function getQuickStoreSuggestions() {
    const set = new Set();
    getUniqueStores().forEach(s => set.add(s));
    ['唐吉訶德', '藥妝店', '超商', '機場免稅'].forEach(d => set.add(d));
    return Array.from(set).slice(0, 14);
  }

  function getFilteredItems() {
    const list = Array.isArray(state.vm?.tripData?.shoppingList)
      ? state.vm.tripData.shoppingList.filter(Boolean)
      : [];
    if (state.filterType === 'UNCHECKED') return list.filter(i => !i.isChecked);
    if (state.filterType === 'CHECKED') return list.filter(i => Boolean(i.isChecked));
    if (state.filterType === 'OWNER') {
      return list.filter(i => String(i?.forWho || '').trim() === state.filterValue);
    }
    if (state.filterType === 'STORE') {
      if (state.filterValue === '__NONE__') return list.filter(i => !String(i?.store || '').trim());
      return list.filter(i => String(i?.store || '').trim() === state.filterValue);
    }
    return list;
  }

  // ==========================================================================
  // 4. 獨立樣式注入（#ssp-inline-stage / #ssp-overlay-root / 行程連動徽章）
  // ==========================================================================
  function injectStyles() {
    if (document.getElementById('ssp-plugin-styles')) return;
    const style = document.createElement('style');
    style.id = 'ssp-plugin-styles';
    style.textContent = `
      /* 隱藏原生購物模組（保留 Vue DOM 供編輯者暫切原始版面） */
      [data-ssp-hidden="1"] {
        display: none !important;
      }

      #ssp-inline-stage, #ssp-inline-stage *,
      #ssp-overlay-root, #ssp-overlay-root *,
      .ssp-spot-badge-wrap, .ssp-spot-badge-wrap * {
        box-sizing: border-box;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang TC", "Microsoft JhengHei", sans-serif;
      }

      #ssp-inline-stage {
        width: 100%;
        padding: 0 4px 24px;
      }
      @media (min-width: 768px) {
        #ssp-inline-stage { padding: 0 0 28px; }
      }

      /* 行程頁面跨頁連動徽章（🛍️ 本站必買 N / ✅ 本站已買齊） */
      .ssp-spot-badge-wrap {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: 6px;
      }
      .ssp-spot-badge-edit {
        margin-top: 6px;
        padding-left: 2px;
      }
      .ssp-spot-badge {
        border: 1.5px solid #f9a8d4;
        background: linear-gradient(135deg, #fdf2f8 0%, #fce7f3 100%);
        color: #be185d;
        border-radius: 999px;
        padding: 3px 10px;
        font-size: 11.5px;
        font-weight: 900;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        white-space: nowrap;
        box-shadow: 0 2px 8px rgba(219, 39, 119, 0.14);
        transition: transform 0.14s ease, filter 0.14s ease;
      }
      .ssp-spot-badge:hover {
        transform: translateY(-1px);
        filter: brightness(0.97);
      }
      .ssp-spot-badge.ssp-done {
        border-color: #86efac;
        background: linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%);
        color: #047857;
        box-shadow: 0 2px 8px rgba(16, 185, 129, 0.12);
      }

      /* 頂部標題列（方案 A 緊湊整合：標題 ＋ 卡片/店家切換 ＋ 新增鈕） */
      .ssp-topbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        margin-bottom: 8px;
        padding: 0 2px;
      }
      .ssp-title-group {
        display: flex;
        align-items: center;
        gap: 7px;
        min-width: 0;
        flex: 1;
      }
      .ssp-title {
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
        .ssp-title { font-size: 19.5px; }
      }
      .ssp-top-actions {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-shrink: 0;
      }
      .ssp-desktop-only { display: none; }
      .ssp-mobile-only { display: inline; }
      @media (min-width: 520px) {
        .ssp-desktop-only { display: inline; }
        .ssp-mobile-only { display: none; }
      }

      .ssp-btn-ghost {
        height: 29px;
        border: 1.5px solid #cbd5e1;
        background: #ffffff;
        color: #334155;
        border-radius: 10px;
        padding: 0 8px;
        font-size: 11.5px;
        font-weight: 800;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        white-space: nowrap;
        box-shadow: 0 2px 5px rgba(15, 23, 42, 0.05);
        transition: all 0.14s ease;
      }
      .ssp-btn-ghost:hover { background: #f1f5f9; }
      .ssp-btn-ghost.ssp-on {
        background: #0f172a;
        border-color: #0f172a;
        color: #ffffff;
      }

      .ssp-btn-add {
        height: 29px;
        border: none;
        background: linear-gradient(135deg, #ec4899, #db2777);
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
        box-shadow: 0 3px 10px rgba(219, 39, 119, 0.26);
        transition: transform 0.14s ease, filter 0.14s ease;
      }
      .ssp-btn-add:hover { filter: brightness(1.06); transform: translateY(-1px); }

      /* 設定面板與原始模式橫幅 */
      .ssp-mode-banner {
        background: linear-gradient(135deg, #fdf2f8, #fce7f3);
        border: 1.5px solid #f9a8d4;
        border-radius: 16px;
        padding: 10px 14px;
        margin-bottom: 12px;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .ssp-mode-banner-text {
        font-size: 12.5px;
        font-weight: 800;
        color: #9d174d;
        line-height: 1.45;
      }
      .ssp-mode-banner-btn {
        border: none;
        background: #db2777;
        color: #ffffff;
        border-radius: 10px;
        padding: 7px 12px;
        font-size: 12px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
      }

      .ssp-settings-panel {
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
        animation: sspPop 0.16s ease-out;
      }
      .ssp-settings-note {
        font-size: 11.5px;
        font-weight: 700;
        color: #64748b;
      }
      .ssp-raw-link {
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
      .ssp-raw-link:hover { background: #e2e8f0; }

      /* 方案 A：精緻緊湊莓紅漸層進度條（大幅瘦身省空間） */
      .ssp-dash {
        background: linear-gradient(135deg, #9d174d 0%, #be185d 55%, #db2777 100%);
        color: #ffffff;
        border-radius: 17px;
        padding: 9px 12px;
        margin-bottom: 9px;
        box-shadow: 0 8px 20px rgba(157, 23, 77, 0.2);
        border: 1px solid rgba(255, 255, 255, 0.14);
      }
      .ssp-dash-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .ssp-dash-left { min-width: 0; flex: 1; }
      .ssp-dash-amt-row {
        display: flex;
        align-items: baseline;
        flex-wrap: wrap;
        gap: 5px;
      }
      .ssp-dash-twd {
        font-size: 19px;
        font-weight: 900;
        color: #fef08a;
        line-height: 1.05;
        font-variant-numeric: tabular-nums;
      }
      @media (min-width: 520px) {
        .ssp-dash-twd { font-size: 21px; }
      }
      .ssp-dash-foreign {
        font-size: 11px;
        font-weight: 800;
        color: rgba(255, 255, 255, 0.88);
        font-variant-numeric: tabular-nums;
      }
      .ssp-dash-meta {
        font-size: 10.5px;
        font-weight: 800;
        color: rgba(255, 255, 255, 0.88);
        margin-top: 3px;
        line-height: 1.25;
        font-variant-numeric: tabular-nums;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .ssp-dash-actions {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 5px;
        flex-shrink: 0;
      }
      .ssp-dash-btn {
        border: 1px solid rgba(255, 255, 255, 0.34);
        background: rgba(255, 255, 255, 0.18);
        backdrop-filter: blur(4px);
        color: #ffffff;
        border-radius: 9px;
        padding: 4px 8px;
        font-size: 11px;
        font-weight: 900;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 3px;
        white-space: nowrap;
        transition: background 0.14s ease;
      }
      .ssp-dash-btn:hover { background: rgba(255, 255, 255, 0.3); }
      .ssp-dash-btn.ssp-yellow {
        background: #fde047;
        border-color: #fde047;
        color: #0f172a;
      }
      .ssp-dash-btn.ssp-yellow:hover { background: #facc15; }
      .ssp-prog-track {
        width: 100%;
        height: 4px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.25);
        overflow: hidden;
        margin-top: 8px;
      }
      .ssp-prog-fill {
        height: 100%;
        border-radius: 999px;
        background: linear-gradient(90deg, #fde047, #6ee7b7);
        transition: width 0.3s ease;
      }

      /* 雙視圖切換膠囊（整合至頂部標題列） ＋ 緊湊篩選列 */
      .ssp-seg-toggle {
        display: inline-flex;
        background: #e2e8f0;
        padding: 2px;
        border-radius: 9px;
        gap: 2px;
        flex-shrink: 0;
      }
      .ssp-seg-opt {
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
      .ssp-seg-opt.ssp-active {
        background: #ffffff;
        color: #0f172a;
        box-shadow: 0 1px 4px rgba(15, 23, 42, 0.1);
      }

      .ssp-filter-scroll {
        display: flex;
        gap: 5px;
        overflow-x: auto;
        padding: 1px 2px 8px;
        scrollbar-width: none;
      }
      .ssp-filter-scroll::-webkit-scrollbar { display: none; }
      .ssp-pill {
        border: 1.5px solid #e2e8f0;
        background: #ffffff;
        color: #475569;
        border-radius: 999px;
        padding: 4px 10px;
        font-size: 11.5px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
        box-shadow: 0 1px 4px rgba(15, 23, 42, 0.04);
        transition: all 0.14s ease;
      }
      .ssp-pill.ssp-active {
        background: #0f172a;
        border-color: #0f172a;
        color: #ffffff;
      }
      .ssp-pill.ssp-owner.ssp-active {
        background: #db2777;
        border-color: #db2777;
      }
      .ssp-pill.ssp-store.ssp-active {
        background: #2563eb;
        border-color: #2563eb;
      }
      .ssp-filter-sep {
        width: 1px;
        height: 20px;
        background: #cbd5e1;
        align-self: center;
        flex-shrink: 0;
        margin: 0 2px;
      }

      /* 清單卡片網格（手機單欄 / 桌機雙欄） */
      .ssp-card-grid {
        display: grid;
        grid-template-columns: 1fr;
        gap: 13px;
      }
      @media (min-width: 768px) {
        .ssp-card-grid {
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 15px;
        }
      }

      /* 單張商品卡片 */
      .ssp-card {
        background: #ffffff;
        border-radius: 22px;
        border: 1.5px solid #f1f5f9;
        box-shadow: 0 8px 24px rgba(15, 23, 42, 0.06);
        overflow: hidden;
        display: flex;
        flex-direction: column;
        transition: transform 0.16s ease, box-shadow 0.16s ease;
      }
      .ssp-card:hover {
        box-shadow: 0 12px 30px rgba(15, 23, 42, 0.1);
      }
      .ssp-card.ssp-checked {
        background: #f8fafc;
        border-color: #e2e8f0;
        opacity: 0.86;
      }
      .ssp-card-main {
        padding: 13px;
        display: flex;
        gap: 12px;
        align-items: flex-start;
      }

      /* 左側商品圖片縮圖（點擊開全螢幕找貨大字卡） */
      .ssp-thumb-box {
        width: 88px;
        height: 88px;
        border-radius: 16px;
        overflow: hidden;
        background: linear-gradient(135deg, #fdf2f8, #fce7f3);
        border: 1.5px solid #fbcfe8;
        flex-shrink: 0;
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
      }
      @media (min-width: 520px) {
        .ssp-thumb-box { width: 96px; height: 96px; }
      }
      .ssp-thumb-box img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }
      .ssp-thumb-zoom-tag {
        position: absolute;
        bottom: 4px;
        right: 4px;
        background: rgba(15, 23, 42, 0.68);
        color: #ffffff;
        font-size: 9.5px;
        font-weight: 900;
        padding: 2px 5px;
        border-radius: 6px;
      }
      .ssp-thumb-count {
        position: absolute;
        top: 4px;
        left: 4px;
        background: rgba(15, 23, 42, 0.68);
        color: #ffffff;
        font-size: 9.5px;
        font-weight: 900;
        padding: 1px 5px;
        border-radius: 999px;
      }

      .ssp-info-col {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .ssp-info-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
      }
      .ssp-check-wrap {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        flex-wrap: wrap;
      }
      .ssp-check-btn {
        width: 22px;
        height: 22px;
        border-radius: 7px;
        border: 2px solid #cbd5e1;
        background: #ffffff;
        color: #ffffff;
        font-size: 13px;
        font-weight: 900;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        transition: all 0.14s ease;
      }
      .ssp-check-btn.ssp-is-checked {
        background: #10b981;
        border-color: #10b981;
      }
      .ssp-owner-pill {
        background: #fdf2f8;
        border: 1px solid #fbcfe8;
        color: #be185d;
        border-radius: 999px;
        padding: 1px 8px;
        font-size: 10.5px;
        font-weight: 900;
        white-space: nowrap;
      }
      .ssp-edit-icons {
        display: flex;
        align-items: center;
        gap: 3px;
        flex-shrink: 0;
      }
      .ssp-mini-icon {
        width: 26px;
        height: 26px;
        border: none;
        border-radius: 8px;
        background: #f1f5f9;
        color: #475569;
        font-size: 11.5px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .ssp-mini-icon:hover { background: #e2e8f0; color: #0f172a; }
      .ssp-mini-icon.ssp-del:hover { background: #fee2e2; color: #dc2626; }

      .ssp-item-name {
        font-size: 15.5px;
        font-weight: 900;
        color: #0f172a;
        line-height: 1.3;
        word-break: break-word;
        cursor: pointer;
      }
      .ssp-checked .ssp-item-name {
        color: #94a3b8;
        text-decoration: line-through;
      }

      .ssp-meta-pills {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
      }
      .ssp-store-pill {
        background: #eff6ff;
        border: 1px solid #bfdbfe;
        color: #1d4ed8;
        border-radius: 8px;
        padding: 2px 7px;
        font-size: 11px;
        font-weight: 800;
        white-space: nowrap;
      }
      .ssp-qty-pill {
        background: #fef3c7;
        border: 1px solid #fde68a;
        color: #92400e;
        border-radius: 8px;
        padding: 2px 7px;
        font-size: 11px;
        font-weight: 900;
        white-space: nowrap;
      }
      .ssp-item-memo {
        font-size: 11.5px;
        font-weight: 700;
        color: #64748b;
        line-height: 1.4;
        word-break: break-word;
      }

      /* 底部金額與動作列 */
      .ssp-card-foot {
        padding: 9px 13px;
        background: #f8fafc;
        border-top: 1px solid #eef2f6;
        margin-top: auto;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
      }
      .ssp-foot-btns {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-wrap: wrap;
      }
      .ssp-act-chip {
        border: 1px solid #cbd5e1;
        background: #ffffff;
        color: #334155;
        border-radius: 9px;
        padding: 4px 8px;
        font-size: 11px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
        display: inline-flex;
        align-items: center;
        gap: 3px;
      }
      .ssp-act-chip:hover { background: #f1f5f9; }
      .ssp-act-chip.ssp-exp-go {
        border-color: #fde047;
        background: #fef9c3;
        color: #854d0e;
      }
      .ssp-act-chip.ssp-exp-go:hover { background: #fef08a; }
      .ssp-act-chip.ssp-exp-done {
        border-color: #a7f3d0;
        background: #ecfdf5;
        color: #047857;
      }
      .ssp-price-col {
        text-align: right;
        margin-left: auto;
      }
      .ssp-price-twd {
        font-size: 15px;
        font-weight: 900;
        color: #0f172a;
        line-height: 1.15;
        font-variant-numeric: tabular-nums;
      }
      .ssp-price-foreign {
        font-size: 10.5px;
        font-weight: 800;
        color: #64748b;
        font-variant-numeric: tabular-nums;
      }

      /* 🏪 依店家分組逛街模式 */
      .ssp-store-list {
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      .ssp-store-card {
        background: #ffffff;
        border-radius: 22px;
        border: 1.5px solid #bfdbfe;
        overflow: hidden;
        box-shadow: 0 8px 24px rgba(37, 99, 235, 0.07);
      }
      .ssp-store-head {
        background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
        padding: 12px 14px;
        border-bottom: 1px solid #bfdbfe;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        cursor: pointer;
        user-select: none;
      }
      .ssp-store-head-left {
        display: flex;
        align-items: center;
        gap: 7px;
        min-width: 0;
        flex: 1;
      }
      .ssp-store-title {
        font-size: 15.5px;
        font-weight: 900;
        color: #1e3a8a;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .ssp-store-badge {
        background: #ffffff;
        color: #1d4ed8;
        border-radius: 999px;
        padding: 2px 8px;
        font-size: 11px;
        font-weight: 900;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .ssp-store-badge.ssp-done {
        background: #10b981;
        color: #ffffff;
      }
      .ssp-store-subbar {
        padding: 7px 14px;
        background: #f8fafc;
        border-bottom: 1px solid #e2e8f0;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        font-size: 11.5px;
        font-weight: 800;
        color: #475569;
      }
      .ssp-store-body {
        padding: 10px 12px;
        display: flex;
        flex-direction: column;
        gap: 7px;
      }
      .ssp-haul-row {
        display: flex;
        align-items: center;
        gap: 9px;
        padding: 8px 9px;
        border-radius: 13px;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
      }
      .ssp-haul-row.ssp-checked {
        background: #ffffff;
        border-color: #f1f5f9;
        opacity: 0.76;
      }
      .ssp-haul-thumb {
        width: 44px;
        height: 44px;
        border-radius: 10px;
        object-fit: cover;
        border: 1px solid #e2e8f0;
        cursor: pointer;
        flex-shrink: 0;
      }
      .ssp-haul-main {
        flex: 1;
        min-width: 0;
      }
      .ssp-haul-name {
        font-size: 13.5px;
        font-weight: 900;
        color: #0f172a;
        line-height: 1.3;
        word-break: break-word;
      }
      .ssp-checked .ssp-haul-name {
        color: #94a3b8;
        text-decoration: line-through;
      }
      .ssp-haul-sub {
        font-size: 11px;
        font-weight: 700;
        color: #64748b;
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        margin-top: 2px;
      }
      .ssp-haul-right {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 3px;
        flex-shrink: 0;
      }

      /* 空狀態 */
      .ssp-empty-box {
        background: #ffffff;
        border: 2px dashed #cbd5e1;
        border-radius: 24px;
        padding: 34px 18px;
        text-align: center;
      }

      /* ====================================================================
       * 彈窗樣式：編輯表單 / 找貨大字卡 / 行程掃貨彈窗（z-index: 730 低於大圖 z-[800]）
       * ==================================================================== */
      .ssp-backdrop {
        position: fixed;
        inset: 0;
        z-index: 730;
        background: rgba(15, 23, 42, 0.72);
        backdrop-filter: blur(5px);
        -webkit-backdrop-filter: blur(5px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 12px;
        overscroll-behavior: contain;
        touch-action: none;
      }
      @keyframes sspPop {
        from { opacity: 0; transform: scale(0.95) translateY(8px); }
        to { opacity: 1; transform: scale(1) translateY(0); }
      }
      .ssp-modal {
        width: 100%;
        max-width: 500px;
        max-height: 88vh;
        background: #ffffff;
        border-radius: 24px;
        overflow: hidden;
        box-shadow: 0 24px 55px rgba(15, 23, 42, 0.36);
        display: flex;
        flex-direction: column;
        animation: sspPop 0.2s ease-out;
      }
      .ssp-modal-head {
        background: linear-gradient(135deg, #be185d, #db2777);
        color: #ffffff;
        padding: 14px 18px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-shrink: 0;
      }
      .ssp-modal-title {
        margin: 0;
        font-size: 16px;
        font-weight: 900;
        line-height: 1.25;
      }
      .ssp-modal-close {
        width: 32px;
        height: 32px;
        border: none;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.2);
        color: #ffffff;
        font-size: 16px;
        font-weight: 900;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .ssp-modal-close:hover { background: rgba(255, 255, 255, 0.34); }
      .ssp-modal-body {
        padding: 14px 16px;
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
        overscroll-behavior: contain;
        touch-action: pan-y;
        background: #f8fafc;
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        gap: 11px;
      }
      .ssp-modal-foot {
        padding: 12px 16px;
        background: #ffffff;
        border-top: 1px solid #e2e8f0;
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 8px;
        flex-shrink: 0;
      }

      /* 編輯表單欄位 */
      .ssp-form-box {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 16px;
        padding: 12px 13px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .ssp-field label {
        display: block;
        font-size: 11px;
        font-weight: 800;
        color: #475569;
        margin-bottom: 4px;
      }
      .ssp-input, .ssp-select, .ssp-textarea {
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
      .ssp-input:focus, .ssp-select:focus, .ssp-textarea:focus {
        border-color: #db2777;
      }
      .ssp-textarea {
        resize: vertical;
        min-height: 60px;
        line-height: 1.45;
      }
      .ssp-grid-2 {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
      .ssp-quick-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
        margin-top: 5px;
      }
      .ssp-qchip {
        border: 1px solid #e2e8f0;
        background: #f8fafc;
        color: #475569;
        border-radius: 999px;
        padding: 3px 9px;
        font-size: 11px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
      }
      .ssp-qchip:hover { background: #fdf2f8; border-color: #f9a8d4; color: #be185d; }
      .ssp-stepper {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .ssp-step-btn {
        width: 34px;
        height: 34px;
        border: 1.5px solid #cbd5e1;
        background: #ffffff;
        border-radius: 9px;
        font-size: 17px;
        font-weight: 900;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .ssp-step-val {
        min-width: 34px;
        text-align: center;
        font-size: 16px;
        font-weight: 900;
      }

      /* 編輯視窗圖片管理 */
      .ssp-img-strip {
        display: flex;
        gap: 8px;
        overflow-x: auto;
        padding-bottom: 4px;
      }
      .ssp-img-card {
        width: 82px;
        height: 82px;
        border-radius: 11px;
        overflow: hidden;
        position: relative;
        border: 1.5px solid #e2e8f0;
        flex-shrink: 0;
      }
      .ssp-img-card img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        cursor: pointer;
      }
      .ssp-img-del {
        position: absolute;
        top: 3px;
        right: 3px;
        width: 20px;
        height: 20px;
        border: none;
        border-radius: 999px;
        background: rgba(0, 0, 0, 0.65);
        color: #ffffff;
        font-size: 11px;
        cursor: pointer;
      }
      .ssp-img-cover {
        position: absolute;
        bottom: 3px;
        left: 3px;
        border: none;
        border-radius: 6px;
        background: rgba(0, 0, 0, 0.72);
        color: #fde047;
        font-size: 9.5px;
        font-weight: 800;
        padding: 1px 5px;
        cursor: pointer;
      }
      .ssp-upload-label {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        border: 1.5px dashed #f9a8d4;
        background: #fdf2f8;
        color: #be185d;
        border-radius: 10px;
        padding: 7px 12px;
        font-size: 12px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
      }
      .ssp-upload-label input { display: none; }

      .ssp-btn-primary {
        border: none;
        background: linear-gradient(135deg, #ec4899, #db2777);
        color: #ffffff;
        border-radius: 12px;
        padding: 9px 18px;
        font-size: 13px;
        font-weight: 900;
        cursor: pointer;
        box-shadow: 0 4px 12px rgba(219, 39, 119, 0.25);
        white-space: nowrap;
      }
      .ssp-btn-cancel {
        border: 1.5px solid #cbd5e1;
        background: #ffffff;
        color: #475569;
        border-radius: 12px;
        padding: 8px 14px;
        font-size: 12.5px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
      }

      /* 🔎 全螢幕「給店員看」找貨大字卡 */
      .ssp-finder-card {
        width: 100%;
        max-width: 440px;
        max-height: 92vh;
        background: #ffffff;
        border-radius: 26px;
        overflow: hidden;
        box-shadow: 0 26px 60px rgba(0, 0, 0, 0.48);
        display: flex;
        flex-direction: column;
        animation: sspPop 0.2s ease-out;
      }
      .ssp-finder-head {
        background: #0f172a;
        color: #ffffff;
        padding: 12px 16px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-shrink: 0;
      }
      .ssp-finder-body {
        padding: 16px;
        overflow-y: auto;
        flex: 1;
        display: flex;
        flex-direction: column;
        align-items: center;
        text-align: center;
        gap: 12px;
      }
      .ssp-finder-img-wrap {
        width: 100%;
        max-height: 300px;
        border-radius: 18px;
        overflow: hidden;
        background: #f8fafc;
        border: 1.5px solid #e2e8f0;
        display: flex;
        align-items: center;
        justify-content: center;
        position: relative;
        cursor: zoom-in;
      }
      .ssp-finder-img-wrap img {
        max-width: 100%;
        max-height: 296px;
        object-fit: contain;
        display: block;
      }
      .ssp-finder-name {
        font-size: 22px;
        font-weight: 900;
        color: #0f172a;
        line-height: 1.3;
        word-break: break-word;
      }
      .ssp-finder-qty {
        font-size: 26px;
        font-weight: 900;
        color: #be185d;
        background: #fdf2f8;
        border: 2px solid #f9a8d4;
        padding: 4px 20px;
        border-radius: 999px;
      }
      .ssp-finder-memo {
        width: 100%;
        background: #fffbeb;
        border: 1.5px solid #fde68a;
        border-radius: 14px;
        padding: 10px 14px;
        font-size: 14.5px;
        font-weight: 800;
        color: #92400e;
        line-height: 1.45;
        word-break: break-word;
      }
      .ssp-finder-nav {
        padding: 11px 16px;
        background: #f8fafc;
        border-top: 1px solid #e2e8f0;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-shrink: 0;
      }

      /* 底部提示條 */
      .ssp-toast {
        position: fixed;
        left: 50%;
        bottom: 72px;
        transform: translateX(-50%) translateY(16px);
        z-index: 940;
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
      .ssp-toast.ssp-show {
        opacity: 1;
        transform: translateX(-50%) translateY(0);
      }

      @media print {
        #ssp-inline-stage, #ssp-overlay-root, .ssp-spot-badge-wrap {
          display: none !important;
        }
      }
    `;
    document.head.appendChild(style);
  }

  // ==========================================================================
  // 5. 建立獨立浮層容器（Toast ＋ 彈窗）
  // ==========================================================================
  function ensureOverlayDom() {
    if (document.getElementById('ssp-overlay-root')) return;
    overlayRootEl = document.createElement('div');
    overlayRootEl.id = 'ssp-overlay-root';

    toastEl = document.createElement('div');
    toastEl.className = 'ssp-toast';

    modalHostEl = document.createElement('div');
    modalHostEl.id = 'ssp-modal-host';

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
    toastEl.classList.add('ssp-show');
    state.toastTimer = setTimeout(() => {
      toastEl.classList.remove('ssp-show');
    }, 2400);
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
    state.haulContext = null;
    if (modalHostEl) modalHostEl.innerHTML = '';
    unlockScroll();
  }

  // ==========================================================================
  // 6. 跨頁連動引擎：在【行程】卡片上自動掛載「🛍️ 本站必買 (N)」膠囊
  // ==========================================================================
  function clearItineraryBadges() {
    document.querySelectorAll('.ssp-spot-badge-wrap').forEach(el => el.remove());
  }

  function injectItineraryBadgesNow() {
    const vm = state.vm;
    if (!vm || vm.appState !== 'TRIP' || vm.currentView !== '行程') {
      return;
    }
    if (state.isMutatingBadges) return;
    state.isMutatingBadges = true;

    try {
      const appEl = document.getElementById('app');
      if (!appEl) return;

      const shopList = Array.isArray(vm.tripData?.shoppingList) ? vm.tripData.shoppingList : [];
      if (shopList.length === 0) {
        clearItineraryBadges();
        return;
      }

      const isOverviewOrReadonly = !vm.isEditor || vm.activeDayTab === 'overview';
      const seenWraps = new Set();

      if (isOverviewOrReadonly) {
        const h4Nodes = appEl.querySelectorAll('h4');
        h4Nodes.forEach(h4 => {
          const activityText = String(h4.textContent || '').trim();
          if (!activityText || activityText === '未命名行程') return;
          const matches = getMatchingItemsForActivity(activityText);
          const next = h4.nextElementSibling;
          const existing = (next && next.classList && next.classList.contains('ssp-spot-badge-wrap')) ? next : null;

          if (matches.length === 0) {
            if (existing) existing.remove();
            return;
          }

          const uncheckedCount = matches.filter(i => !i.isChecked).length;
          const allDone = uncheckedCount === 0;
          const label = allDone
            ? `✅ 本站已買齊 (${matches.length}/${matches.length})`
            : `🛍️ 本站必買 (${uncheckedCount})`;
          const sig = `${activityText}|${matches.length}|${uncheckedCount}`;

          if (existing && existing.getAttribute('data-sig') === sig) {
            seenWraps.add(existing);
            return;
          }

          const wrap = existing || document.createElement('div');
          wrap.className = 'ssp-spot-badge-wrap';
          wrap.setAttribute('data-sig', sig);
          wrap.innerHTML = `
            <button type="button" class="ssp-spot-badge ${allDone ? 'ssp-done' : ''}"
                    data-act="open-haul" data-activity="${esc(activityText)}">
              ${esc(label)}
            </button>
          `;
          if (!existing && h4.parentElement) {
            h4.insertAdjacentElement('afterend', wrap);
          }
          seenWraps.add(wrap);
        });
      } else {
        const inputs = appEl.querySelectorAll('input[placeholder="行程名稱"]');
        inputs.forEach(inp => {
          const activityText = String(inp.value || '').trim();
          const card = inp.closest('.rounded-lg');
          if (!card) return;
          const existing = card.querySelector(':scope > .ssp-spot-badge-wrap');

          if (!activityText) {
            if (existing) existing.remove();
            return;
          }

          const matches = getMatchingItemsForActivity(activityText);
          if (matches.length === 0) {
            if (existing) existing.remove();
            return;
          }

          const uncheckedCount = matches.filter(i => !i.isChecked).length;
          const allDone = uncheckedCount === 0;
          const label = allDone
            ? `✅ 本站已買齊 (${matches.length}/${matches.length})`
            : `🛍️ 本站必買 (${uncheckedCount})`;
          const sig = `edit|${activityText}|${matches.length}|${uncheckedCount}`;

          if (existing && existing.getAttribute('data-sig') === sig) {
            seenWraps.add(existing);
            return;
          }

          const wrap = existing || document.createElement('div');
          wrap.className = 'ssp-spot-badge-wrap ssp-spot-badge-edit';
          wrap.setAttribute('data-sig', sig);
          wrap.innerHTML = `
            <button type="button" class="ssp-spot-badge ${allDone ? 'ssp-done' : ''}"
                    data-act="open-haul" data-activity="${esc(activityText)}">
              ${esc(label)}
            </button>
          `;
          if (!existing) card.appendChild(wrap);
          seenWraps.add(wrap);
        });
      }

      appEl.querySelectorAll('.ssp-spot-badge-wrap').forEach(w => {
        if (!seenWraps.has(w)) w.remove();
      });
    } catch (e) {
      console.error('[shopping-plugin] badge sync error:', e);
    } finally {
      state.isMutatingBadges = false;
    }
  }

  function scheduleBadgeSync() {
    if (state.badgeQueued) return;
    state.badgeQueued = true;
    requestAnimationFrame(() => {
      state.badgeQueued = false;
      injectItineraryBadgesNow();
    });
  }

  // ==========================================================================
  // 7. 定位原生「購物」區塊並掛載獨立舞台 #ssp-inline-stage
  // ==========================================================================
  function findNativeShoppingView() {
    const appEl = document.getElementById('app');
    if (!appEl) return null;
    const h2List = appEl.querySelectorAll('h2');
    for (const h2 of h2List) {
      if (h2.closest('#ssp-inline-stage')) continue;
      if ((h2.textContent || '').includes('必買伴手禮')) {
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
    let stage = document.getElementById('ssp-inline-stage');
    if (!stage) {
      stage = document.createElement('div');
      stage.id = 'ssp-inline-stage';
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
    state.lastStageHtml = html;
    stage.innerHTML = html;
  }

  function cleanupInlineStage() {
    if (state.nativeViewEl) {
      if (state.nativeViewEl.isConnected) {
        try { state.nativeViewEl.removeAttribute('data-ssp-hidden'); } catch (e) {}
      }
      state.nativeViewEl = null;
    }
    const stage = document.getElementById('ssp-inline-stage');
    if (stage) stage.remove();
    state.lastStageHtml = '';
  }

  // ==========================================================================
  // 8. 渲染單張商品卡片 ＆ 依店家分組掃貨卡
  // ==========================================================================
  function renderItemExpenseControl(item) {
    const vm = state.vm;
    if (!vm?.isEditor || !item.isChecked) return '';
    if (isItemSyncedToExpense(item)) {
      return `
        <button type="button" class="ssp-act-chip ssp-exp-done" data-act="goto-expense" title="已轉入花費的「購物」分類，點此前往查看">
          ✅ 已入帳
        </button>
      `;
    }
    return `
      <button type="button" class="ssp-act-chip ssp-exp-go" data-act="sync-expense" data-id="${esc(item.id)}" title="一鍵新增到【花費】的「購物」分類">
        💸 轉入花費
      </button>
    `;
  }

  function renderShoppingCard(item) {
    if (!item) return '';
    const vm = state.vm;
    const imgs = Array.isArray(item.images) ? item.images : [];
    const qty = Math.max(1, Number(item.qty) || 1);
    const curr = item.currency || 'TWD';
    const foreignVal = calcItemForeign(item);
    const twdVal = calcItemTWD(item);

    const thumbHtml = imgs.length > 0
      ? `
        <div class="ssp-thumb-box" data-act="open-finder" data-id="${esc(item.id)}" title="點擊開啟找貨大字卡">
          <img src="${esc(imgs[0])}" alt="${esc(item.name || '商品')}" />
          ${imgs.length > 1 ? `<span class="ssp-thumb-count">${imgs.length}</span>` : ''}
          <span class="ssp-thumb-zoom-tag">🔍 找貨</span>
        </div>
      `
      : `
        <div class="ssp-thumb-box" data-act="open-finder" data-id="${esc(item.id)}" title="點擊開啟找貨大字卡">
          <span style="font-size:32px;opacity:0.32;">🎁</span>
        </div>
      `;

    return `
      <div class="ssp-card ${item.isChecked ? 'ssp-checked' : ''}">
        <div class="ssp-card-main">
          ${thumbHtml}
          <div class="ssp-info-col">
            <div class="ssp-info-top">
              <div class="ssp-check-wrap">
                <button type="button" class="ssp-check-btn ${item.isChecked ? 'ssp-is-checked' : ''}"
                        data-act="toggle-check" data-id="${esc(item.id)}" aria-label="切換已購買狀態">
                  ${item.isChecked ? '✓' : ''}
                </button>
                ${item.forWho ? `<span class="ssp-owner-pill">🏷️ ${esc(item.forWho)}</span>` : ''}
              </div>
              ${vm.isEditor ? `
                <div class="ssp-edit-icons">
                  <button type="button" class="ssp-mini-icon" data-act="open-edit" data-id="${esc(item.id)}" title="編輯商品">✏️</button>
                  <button type="button" class="ssp-mini-icon ssp-del" data-act="delete-item" data-id="${esc(item.id)}" title="刪除商品">✕</button>
                </div>
              ` : ''}
            </div>

            <div class="ssp-item-name" data-act="toggle-check" data-id="${esc(item.id)}">
              ${esc(item.name || '未命名商品')}
            </div>

            <div class="ssp-meta-pills">
              ${item.store ? `<span class="ssp-store-pill">📍 ${esc(item.store)}</span>` : ''}
              <span class="ssp-qty-pill">× ${qty}</span>
            </div>

            ${item.memo ? `<div class="ssp-item-memo">📝 ${esc(item.memo)}</div>` : ''}
          </div>
        </div>

        <div class="ssp-card-foot">
          <div class="ssp-foot-btns">
            <button type="button" class="ssp-act-chip" data-act="open-finder" data-id="${esc(item.id)}">🔍 給店員看</button>
            ${renderItemExpenseControl(item)}
          </div>
          <div class="ssp-price-col">
            <div class="ssp-price-twd">${foreignVal > 0 ? esc(fmtCurrency(twdVal, 'TWD')) : '<span style="color:#cbd5e1;font-size:12px;">未填金額</span>'}</div>
            ${(foreignVal > 0 && curr !== 'TWD') ? `<div class="ssp-price-foreign">${esc(fmtCurrency(foreignVal, curr))}</div>` : ''}
          </div>
        </div>
      </div>
    `;
  }

  function renderStoreGroupedList(items) {
    const vm = state.vm;
    const groupsMap = new Map();
    items.forEach(item => {
      const storeName = String(item.store || '').trim();
      const key = storeName || '__NONE__';
      if (!groupsMap.has(key)) {
        groupsMap.set(key, { key, label: storeName || '未指定店家', items: [] });
      }
      groupsMap.get(key).items.push(item);
    });

    const groups = Array.from(groupsMap.values()).sort((a, b) => {
      if (a.key === '__NONE__') return 1;
      if (b.key === '__NONE__') return -1;
      return b.items.length - a.items.length;
    });

    return `
      <div class="ssp-store-list">
        ${groups.map(g => {
          const stats = computeListStats(g.items);
          const isDone = stats.totalCount > 0 && stats.checkedCount === stats.totalCount;
          const isCollapsed = Boolean(state.collapsedStores[g.key]);
          const foreignSummary = stats.foreignEntries.map(([c, amt]) => fmtCurrency(amt, c)).join(' ＋ ');

          return `
            <div class="ssp-store-card">
              <div class="ssp-store-head" data-act="toggle-store" data-store-key="${esc(g.key)}">
                <div class="ssp-store-head-left">
                  <span style="font-size:17px;">${g.key === '__NONE__' ? '📦' : '🏪'}</span>
                  <span class="ssp-store-title">${esc(g.label)}</span>
                  <span class="ssp-store-badge ${isDone ? 'ssp-done' : ''}">
                    ${isDone ? '✅ 買齊' : `${stats.checkedCount}/${stats.totalCount}`}
                  </span>
                </div>
                <span style="font-size:11px;color:#1d4ed8;font-weight:900;">${isCollapsed ? '▼ 展開' : '▲ 收合'}</span>
              </div>

              ${!isCollapsed ? `
                <div class="ssp-store-subbar">
                  <span>小計：<strong>${esc(fmtCurrency(stats.totalTWD, 'TWD'))}</strong>${foreignSummary ? `（${esc(foreignSummary)}）` : ''}</span>
                  ${vm.isEditor && g.key !== '__NONE__' ? `
                    <button type="button" class="ssp-act-chip" data-act="add-in-store" data-store="${esc(g.label)}">＋ 新增至此店</button>
                  ` : ''}
                </div>
                <div class="ssp-store-body">
                  ${g.items.map(item => {
                    const imgs = Array.isArray(item.images) ? item.images : [];
                    const qty = Math.max(1, Number(item.qty) || 1);
                    const curr = item.currency || 'TWD';
                    const foreignVal = calcItemForeign(item);
                    const twdVal = calcItemTWD(item);
                    return `
                      <div class="ssp-haul-row ${item.isChecked ? 'ssp-checked' : ''}">
                        <button type="button" class="ssp-check-btn ${item.isChecked ? 'ssp-is-checked' : ''}"
                                data-act="toggle-check" data-id="${esc(item.id)}">
                          ${item.isChecked ? '✓' : ''}
                        </button>
                        ${imgs.length > 0 ? `<img src="${esc(imgs[0])}" class="ssp-haul-thumb" data-act="open-finder" data-id="${esc(item.id)}" alt="" />` : ''}
                        <div class="ssp-haul-main" data-act="open-finder" data-id="${esc(item.id)}" style="cursor:pointer;">
                          <div class="ssp-haul-name">${esc(item.name || '未命名商品')} <span style="color:#b45309;font-size:12px;">×${qty}</span></div>
                          <div class="ssp-haul-sub">
                            ${item.forWho ? `<span style="color:#be185d;">🏷️ ${esc(item.forWho)}</span>` : ''}
                            ${item.memo ? `<span>· ${esc(item.memo)}</span>` : ''}
                          </div>
                        </div>
                        <div class="ssp-haul-right">
                          ${foreignVal > 0 ? `<span style="font-size:12.5px;font-weight:900;color:#0f172a;">${esc(fmtCurrency(curr !== 'TWD' ? foreignVal : twdVal, curr))}</span>` : ''}
                          <div style="display:flex;gap:3px;align-items:center;">
                            ${renderItemExpenseControl(item)}
                            ${vm.isEditor ? `<button type="button" class="ssp-mini-icon" style="width:24px;height:24px;" data-act="open-edit" data-id="${esc(item.id)}" title="編輯">✏️</button>` : ''}
                          </div>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              ` : ''}
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  // ==========================================================================
  // 9. 渲染購物主舞台（零閃爍同步替換 ＋ 方案 A 緊湊進度條）
  // ==========================================================================
  function renderShoppingStageNow(retryCount = 0) {
    const vm = state.vm;
    if (!vm || vm.appState !== 'TRIP' || vm.currentView !== '購物') {
      cleanupInlineStage();
      return;
    }

    const nativeViewEl = findNativeShoppingView();
    if (!nativeViewEl) {
      if (retryCount < 25) {
        requestAnimationFrame(() => renderShoppingStageNow(retryCount + 1));
      }
      return;
    }
    state.nativeViewEl = nativeViewEl;
    const stage = ensureInlineStage(nativeViewEl);

    const allItems = Array.isArray(vm.tripData?.shoppingList) ? vm.tripData.shoppingList.filter(Boolean) : [];
    const effectiveProMode = vm.isEditor ? state.proMode : true;

    // 僅限編輯者手動切換暫看原始版面
    if (vm.isEditor && !effectiveProMode) {
      nativeViewEl.removeAttribute('data-ssp-hidden');
      setStageHtml(stage, `
        <div class="ssp-mode-banner">
          <div class="ssp-mode-banner-text">
            📋 目前暫時顯示原始購物清單（預覽與分享連結僅會呈現新版介面）
          </div>
          <button type="button" class="ssp-mode-banner-btn" data-act="mode-pro">✨ 返回新版清單</button>
        </div>
      `);
      return;
    }

    try {
      const owners = getUniqueOwners();
      const stores = getUniqueStores();

      if (state.filterType === 'OWNER' && !owners.includes(state.filterValue)) {
        state.filterType = 'ALL';
        state.filterValue = '';
      }
      if (state.filterType === 'STORE' && state.filterValue !== '__NONE__' && !stores.includes(state.filterValue)) {
        state.filterType = 'ALL';
        state.filterValue = '';
      }

      const filteredItems = getFilteredItems();
      const stats = computeListStats(filteredItems);
      const unsyncedChecked = vm.isEditor
        ? filteredItems.filter(i => i.isChecked && !isItemSyncedToExpense(i))
        : [];

      // 計算動態儀表板標題（方案 A 精緻緊湊條）
      let scopeLabel = '全體購物預估';
      let copyLabel = '購物清單';
      if (state.filterType === 'UNCHECKED') {
        scopeLabel = '🛒 待買預估';
        copyLabel = '待買清單';
      } else if (state.filterType === 'CHECKED') {
        scopeLabel = '✅ 已購小計';
        copyLabel = '已購清單';
      } else if (state.filterType === 'OWNER') {
        scopeLabel = `🏷️ ${state.filterValue} 代購小計`;
        copyLabel = `代購清單（${state.filterValue}）`;
      } else if (state.filterType === 'STORE') {
        const sName = state.filterValue === '__NONE__' ? '未指定店家' : state.filterValue;
        scopeLabel = `🏪 ${sName} 掃貨`;
        copyLabel = `${sName} 掃貨清單`;
      }

      const foreignSummaryStr = stats.foreignEntries.length > 0
        ? stats.foreignEntries.map(([c, amt]) => fmtCurrency(amt, c)).join(' ＋ ')
        : '';
      const foreignInlineHtml = foreignSummaryStr
        ? `<span class="ssp-dash-foreign">(${esc(foreignSummaryStr)})</span>`
        : '';

      const copyBtnShort = state.filterType === 'OWNER' ? '📋 請款' : '📋 複製';

      const dashHtml = allItems.length > 0
        ? `
          <div class="ssp-dash">
            <div class="ssp-dash-top">
              <div class="ssp-dash-left">
                <div class="ssp-dash-amt-row">
                  <span class="ssp-dash-twd">${esc(fmtCurrency(stats.totalTWD, 'TWD'))}</span>
                  ${foreignInlineHtml}
                </div>
                <div class="ssp-dash-meta">
                  ${esc(scopeLabel)} · 已買 ${stats.checkedCount}/${stats.totalCount} (${stats.pct}%)
                </div>
              </div>
              ${filteredItems.length > 0 ? `
                <div class="ssp-dash-actions">
                  <button type="button" class="ssp-dash-btn ${state.filterType === 'OWNER' ? 'ssp-yellow' : ''}"
                          data-act="copy-summary" data-header="${esc(copyLabel)}"
                          title="${state.filterType === 'OWNER' ? `複製「${esc(state.filterValue)}」LINE 請款明細` : '複製目前清單明細'}">
                    ${copyBtnShort}
                  </button>
                  ${unsyncedChecked.length > 0 ? `
                    <button type="button" class="ssp-dash-btn ssp-yellow" data-act="batch-sync-expense" title="將已購商品批次轉入花費">
                      💸 入帳(${unsyncedChecked.length})
                    </button>
                  ` : ''}
                </div>
              ` : ''}
            </div>
            <div class="ssp-prog-track"><div class="ssp-prog-fill" style="width:${stats.pct}%;"></div></div>
          </div>
        `
        : '';

      // 視圖切換整合進標題列，下方僅保留單行緊湊篩選膠囊
      const viewToggleHtml = allItems.length > 0
        ? `
          <div class="ssp-seg-toggle">
            <button type="button" class="ssp-seg-opt ${state.viewMode === 'cards' ? 'ssp-active' : ''}" data-act="view-mode" data-mode="cards">🗂️ 卡片</button>
            <button type="button" class="ssp-seg-opt ${state.viewMode === 'stores' ? 'ssp-active' : ''}" data-act="view-mode" data-mode="stores">🏪 店家</button>
          </div>
        `
        : '';

      let controlsHtml = '';
      if (allItems.length > 0) {
        const uncheckedTotal = allItems.filter(i => !i.isChecked).length;
        const checkedTotal = allItems.filter(i => i.isChecked).length;

        controlsHtml = `
          <div class="ssp-filter-scroll">
            <button type="button" class="ssp-pill ${state.filterType === 'ALL' ? 'ssp-active' : ''}" data-act="filter" data-ftype="ALL">
              📋 全部 (${allItems.length})
            </button>
            <button type="button" class="ssp-pill ${state.filterType === 'UNCHECKED' ? 'ssp-active' : ''}" data-act="filter" data-ftype="UNCHECKED">
              🛒 待買 (${uncheckedTotal})
            </button>
            <button type="button" class="ssp-pill ${state.filterType === 'CHECKED' ? 'ssp-active' : ''}" data-act="filter" data-ftype="CHECKED">
              ✅ 已買 (${checkedTotal})
            </button>
            ${owners.length > 0 ? `<span class="ssp-filter-sep"></span>` : ''}
            ${owners.map(o => `
              <button type="button" class="ssp-pill ssp-owner ${state.filterType === 'OWNER' && state.filterValue === o ? 'ssp-active' : ''}"
                      data-act="filter" data-ftype="OWNER" data-fval="${esc(o)}">
                🏷️ ${esc(o)}
              </button>
            `).join('')}
            ${stores.length > 0 ? `<span class="ssp-filter-sep"></span>` : ''}
            ${stores.map(s => `
              <button type="button" class="ssp-pill ssp-store ${state.filterType === 'STORE' && state.filterValue === s ? 'ssp-active' : ''}"
                      data-act="filter" data-ftype="STORE" data-fval="${esc(s)}">
                🏪 ${esc(s)}
              </button>
            `).join('')}
          </div>
        `;
      }

      // 內容區
      let contentHtml = '';
      if (allItems.length === 0) {
        contentHtml = `
          <div class="ssp-empty-box">
            <div style="font-size:40px;margin-bottom:8px;">🛍️</div>
            <div style="font-size:15px;font-weight:900;color:#1e293b;margin-bottom:4px;">尚未新增任何必買伴手禮或代購清單</div>
            <div style="font-size:12px;font-weight:700;color:#64748b;margin-bottom:14px;">只要填寫「哪裡買」，就會自動與【行程】頁面連動提醒！</div>
            ${vm.isEditor ? `<button type="button" class="ssp-btn-add" data-act="open-add" style="height:38px;padding:0 18px;font-size:13px;">＋ 新增第一樣必買商品</button>` : ''}
          </div>
        `;
      } else if (filteredItems.length === 0) {
        contentHtml = `
          <div class="ssp-empty-box" style="padding:26px 16px;">
            <div style="font-size:14px;font-weight:900;color:#475569;margin-bottom:10px;">此篩選條件下目前沒有商品</div>
            <button type="button" class="ssp-btn-ghost" data-act="filter" data-ftype="ALL">顯示全部購物清單</button>
          </div>
        `;
      } else if (state.viewMode === 'stores') {
        contentHtml = renderStoreGroupedList(filteredItems);
      } else {
        contentHtml = `<div class="ssp-card-grid">${filteredItems.map(renderShoppingCard).join('')}</div>`;
      }

      const topActionsHtml = vm.isEditor
        ? `
          <div class="ssp-top-actions">
            <button type="button" class="ssp-btn-ghost ${state.settingsOpen ? 'ssp-on' : ''}" data-act="toggle-settings" title="版面選項">⚙️</button>
            <button type="button" class="ssp-btn-add" data-act="open-add">
              <span>＋</span><span class="ssp-desktop-only">新增必買</span><span class="ssp-mobile-only">新增</span>
            </button>
          </div>
        `
        : '';

      const settingsPanelHtml = (vm.isEditor && state.settingsOpen)
        ? `
          <div class="ssp-settings-panel">
            <span class="ssp-settings-note">預覽與親友分享連結一律僅呈現新版購物介面</span>
            <button type="button" class="ssp-raw-link" data-act="mode-raw">暫時檢視原始版面</button>
          </div>
        `
        : '';

      setStageHtml(stage, `
        <div class="ssp-topbar">
          <div class="ssp-title-group">
            <h2 class="ssp-title">🛍️ 必買清單</h2>
            ${viewToggleHtml}
          </div>
          ${topActionsHtml}
        </div>
        ${settingsPanelHtml}
        ${dashHtml}
        ${controlsHtml}
        ${contentHtml}
      `);
      nativeViewEl.setAttribute('data-ssp-hidden', '1');
    } catch (err) {
      console.error('[shopping-plugin] render error:', err);
      nativeViewEl.removeAttribute('data-ssp-hidden');
    }
  }

  function scheduleRender(immediate = false) {
    if (immediate) {
      state.microQueued = false;
      renderShoppingStageNow(0);
      if (state.activeModal === 'store-haul') renderStoreHaulModal();
      if (state.activeModal === 'finder') renderFinderModal();
      scheduleBadgeSync();
      return;
    }
    if (state.microQueued) return;
    state.microQueued = true;
    Promise.resolve().then(() => {
      state.microQueued = false;
      renderShoppingStageNow(0);
      if (state.activeModal === 'store-haul') renderStoreHaulModal();
      if (state.activeModal === 'finder') renderFinderModal();
      scheduleBadgeSync();
    });
  }

  // ==========================================================================
  // 10. 彈窗 1：✏️ 新增 / 編輯商品（含店家與對象快選膠囊 ＋ 多圖上傳）
  // ==========================================================================
  function openEditModal(itemOrNull, prefillStore = '') {
    const vm = state.vm;
    if (!vm?.isEditor) return;

    const defaultCurr = detectCurrencyByDest(vm.tripData?.destination);
    const defaultRate = Number(getRatesMap()[defaultCurr]) || 1;

    if (itemOrNull) {
      state.editOriginalId = itemOrNull.id;
      state.editDraft = {
        name: itemOrNull.name || '',
        store: itemOrNull.store || '',
        forWho: itemOrNull.forWho || '自用',
        qty: Math.max(1, Number(itemOrNull.qty) || 1),
        currency: itemOrNull.currency || defaultCurr,
        price: itemOrNull.price !== undefined && itemOrNull.price !== null ? itemOrNull.price : '',
        exchangeRate: (itemOrNull.exchangeRate !== undefined && itemOrNull.exchangeRate !== null && itemOrNull.exchangeRate !== '')
          ? Number(itemOrNull.exchangeRate)
          : defaultRate,
        memo: itemOrNull.memo || '',
        isChecked: Boolean(itemOrNull.isChecked),
        images: Array.isArray(itemOrNull.images) ? [...itemOrNull.images] : [],
        tempImageUrl: ''
      };
    } else {
      state.editOriginalId = null;
      const presetStore = prefillStore || (state.filterType === 'STORE' && state.filterValue !== '__NONE__' ? state.filterValue : '');
      const presetOwner = state.filterType === 'OWNER' ? state.filterValue : '自用';
      state.editDraft = {
        name: '',
        store: presetStore,
        forWho: presetOwner,
        qty: 1,
        currency: defaultCurr,
        price: '',
        exchangeRate: defaultRate,
        memo: '',
        isChecked: false,
        images: [],
        tempImageUrl: ''
      };
    }

    lockScroll();
    state.activeModal = 'edit';
    renderEditModal();
  }

  function renderEditModal() {
    if (!modalHostEl || state.activeModal !== 'edit' || !state.editDraft) return;
    const d = state.editDraft;
    const currencies = getCurrencyList();
    const storeChips = getQuickStoreSuggestions();
    const ownerChips = getQuickOwnerSuggestions();
    const previewTWD = calcItemTWD(d);

    modalHostEl.innerHTML = `
      <div class="ssp-backdrop" data-act="close-backdrop">
        <div class="ssp-modal">
          <div class="ssp-modal-head">
            <h3 class="ssp-modal-title">${state.editOriginalId ? '✏️ 編輯必買商品' : '＋ 新增必買商品'}</h3>
            <button type="button" class="ssp-modal-close" data-act="close-modal">✕</button>
          </div>

          <div class="ssp-modal-body">
            <div class="ssp-form-box">
              <div class="ssp-field">
                <label>商品名稱 *</label>
                <input type="text" class="ssp-input" data-draft="name" value="${esc(d.name)}" placeholder="例：合利他命 EX Plus / 白色戀人" />
              </div>

              <div class="ssp-field">
                <label>📍 哪裡買（填寫後會自動與【行程】同名站點連動提醒！）</label>
                <input type="text" class="ssp-input" data-draft="store" value="${esc(d.store)}" placeholder="例：唐吉訶德、松本清、機場免稅" />
                ${storeChips.length > 0 ? `
                  <div class="ssp-quick-chips">
                    ${storeChips.map(s => `<button type="button" class="ssp-qchip" data-act="pick-store" data-val="${esc(s)}">${esc(s)}</button>`).join('')}
                  </div>
                ` : ''}
              </div>

              <div class="ssp-field">
                <label>🏷️ 幫誰買（篩選對象後可一鍵複製 LINE 請款）</label>
                <input type="text" class="ssp-input" data-draft="forWho" value="${esc(d.forWho)}" placeholder="例：自用、媽媽、同事" />
                <div class="ssp-quick-chips">
                  ${ownerChips.map(o => `<button type="button" class="ssp-qchip" data-act="pick-owner" data-val="${esc(o)}">${esc(o)}</button>`).join('')}
                </div>
              </div>
            </div>

            <div class="ssp-form-box">
              <div class="ssp-grid-2">
                <div class="ssp-field">
                  <label>數量</label>
                  <div class="ssp-stepper">
                    <button type="button" class="ssp-step-btn" data-act="draft-qty-minus">−</button>
                    <span class="ssp-step-val" id="ssp-draft-qty-val">${d.qty}</span>
                    <button type="button" class="ssp-step-btn" data-act="draft-qty-plus">＋</button>
                  </div>
                </div>
                <div class="ssp-field">
                  <label>幣別</label>
                  <select class="ssp-select" data-draft="currency">
                    ${currencies.map(c => `<option value="${esc(c.code)}" ${c.code === d.currency ? 'selected' : ''}>${esc(c.flag)} ${esc(c.name)} (${esc(c.code)})</option>`).join('')}
                  </select>
                </div>
              </div>

              <div class="ssp-grid-2">
                <div class="ssp-field">
                  <label>預估單價 (${esc(d.currency)})</label>
                  <input type="number" step="any" class="ssp-input" data-draft="price" value="${esc(d.price)}" placeholder="選填" />
                </div>
                <div class="ssp-field" ${d.currency === 'TWD' ? 'style="opacity:0.45;"' : ''}>
                  <label>換算匯率</label>
                  <input type="number" step="0.0001" class="ssp-input" data-draft="exchangeRate" value="${esc(d.exchangeRate)}" ${d.currency === 'TWD' ? 'disabled' : ''} />
                </div>
              </div>

              <div id="ssp-draft-preview" style="font-size:12px;font-weight:900;color:#be185d;text-align:right;font-variant-numeric:tabular-nums;">
                小計預估：${esc(fmtCurrency(previewTWD, 'TWD'))}
              </div>
            </div>

            <div class="ssp-form-box">
              <div class="ssp-field">
                <label>📝 備註（色號、口味、容量或免稅條件，會放大在「給店員看」字卡）</label>
                <textarea class="ssp-textarea" data-draft="memo" placeholder="例：限定抹茶口味、180錠大罐裝...">${esc(d.memo)}</textarea>
              </div>

              <div class="ssp-field">
                <label>🖼️ 商品參考圖片（可放多張，點擊縮圖可設為首圖）</label>
                ${d.images.length > 0 ? `
                  <div class="ssp-img-strip">
                    ${d.images.map((src, i) => `
                      <div class="ssp-img-card">
                        <img src="${esc(src)}" data-act="zoom-draft-img" data-img-idx="${i}" alt="" />
                        <button type="button" class="ssp-img-del" data-act="draft-del-img" data-img-idx="${i}">✕</button>
                        ${i > 0 ? `<button type="button" class="ssp-img-cover" data-act="draft-cover-img" data-img-idx="${i}">⭐ 首圖</button>` : ''}
                      </div>
                    `).join('')}
                  </div>
                ` : ''}
                <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                  <div style="display:flex;flex:1;min-width:180px;gap:5px;">
                    <input type="text" class="ssp-input" data-draft="tempImageUrl" value="${esc(d.tempImageUrl)}" placeholder="貼上圖片網址..." style="padding:6px 9px;font-size:12px;" />
                    <button type="button" class="ssp-btn-ghost" data-act="draft-add-url">加入</button>
                  </div>
                  <label class="ssp-upload-label">
                    <span>${state.uploadingImg ? '⏳ 上傳中...' : '📁 手機/電腦傳圖'}</span>
                    <input type="file" accept="image/*" multiple data-draft-upload="1" ${state.uploadingImg ? 'disabled' : ''} />
                  </label>
                </div>
              </div>
            </div>
          </div>

          <div class="ssp-modal-foot">
            <button type="button" class="ssp-btn-cancel" data-act="close-modal">取消</button>
            <button type="button" class="ssp-btn-primary" data-act="save-draft">💾 儲存商品</button>
          </div>
        </div>
      </div>
    `;
  }

  function saveEditDraft() {
    const vm = state.vm;
    const d = state.editDraft;
    if (!vm?.isEditor || !d) return;

    if (!Array.isArray(vm.tripData.shoppingList)) vm.tripData.shoppingList = [];
    const payload = {
      name: String(d.name || '').trim() || '未命名商品',
      store: String(d.store || '').trim(),
      forWho: String(d.forWho || '').trim() || '自用',
      qty: Math.max(1, Number(d.qty) || 1),
      currency: d.currency || 'TWD',
      price: d.price === '' ? '' : Number(d.price),
      exchangeRate: d.currency === 'TWD' ? 1 : (Number(d.exchangeRate) || 1),
      memo: String(d.memo || '').trim(),
      images: Array.isArray(d.images) ? d.images : [],
      tempImageUrl: ''
    };

    if (state.editOriginalId) {
      const target = vm.tripData.shoppingList.find(i => i.id === state.editOriginalId);
      if (target) {
        Object.assign(target, payload);
        target.isLocked = true;
      }
      showToast('✅ 已更新商品資訊');
    } else {
      vm.tripData.shoppingList.unshift({
        id: genId('sp_'),
        isLocked: true,
        isChecked: false,
        ...payload
      });
      showToast('✅ 已加入必買清單');
    }

    closeModal();
    scheduleRender(true);
  }

  async function uploadImagesToImgBB(files) {
    if (!files || files.length === 0 || !state.editDraft) return;
    state.uploadingImg = true;
    renderEditModal();

    let successCount = 0;
    for (const file of Array.from(files)) {
      const formData = new FormData();
      formData.append('image', file);
      formData.append('key', '722bc54189bddc68e1f3a24d1c02d6de');
      try {
        const res = await fetch('https://api.imgbb.com/1/upload', { method: 'POST', body: formData });
        const data = await res.json();
        if (data?.success && data?.data?.url && state.editDraft) {
          state.editDraft.images.push(data.data.url);
          successCount += 1;
        }
      } catch (e) {
        showToast('⚠️ 圖片上傳失敗，請檢查網路連線');
        break;
      }
    }

    state.uploadingImg = false;
    if (successCount > 0) showToast(`✅ 已成功上傳 ${successCount} 張圖片`);
    if (state.activeModal === 'edit') renderEditModal();
  }

  // ==========================================================================
  // 11. 彈窗 2：🔎 全螢幕「給店員看」找貨大字卡
  // ==========================================================================
  function openFinderModal(itemId, customIdList = null) {
    const baseList = Array.isArray(customIdList)
      ? customIdList
      : getFilteredItems().map(i => i.id);
    const idx = baseList.indexOf(itemId);
    state.finderIds = baseList.length > 0 ? baseList : [itemId];
    state.finderIndex = idx >= 0 ? idx : 0;

    if (!state.activeModal) lockScroll();
    state.activeModal = 'finder';
    renderFinderModal();
  }

  function renderFinderModal() {
    if (!modalHostEl || state.activeModal !== 'finder') return;
    const allList = Array.isArray(state.vm?.tripData?.shoppingList) ? state.vm.tripData.shoppingList : [];
    const itemId = state.finderIds[state.finderIndex];
    const item = allList.find(i => i.id === itemId);
    if (!item) {
      closeModal();
      return;
    }

    const imgs = Array.isArray(item.images) ? item.images : [];
    const qty = Math.max(1, Number(item.qty) || 1);
    const curr = item.currency || 'TWD';
    const foreignVal = calcItemForeign(item);
    const total = state.finderIds.length;

    modalHostEl.innerHTML = `
      <div class="ssp-backdrop" data-act="close-backdrop">
        <div class="ssp-finder-card">
          <div class="ssp-finder-head">
            <span style="font-size:13px;font-weight:900;">🔎 給店員看 · 找貨字卡</span>
            <button type="button" class="ssp-modal-close" data-act="close-modal">✕</button>
          </div>

          <div class="ssp-finder-body">
            ${imgs.length > 0 ? `
              <div class="ssp-finder-img-wrap" data-act="zoom-finder-img" data-id="${esc(item.id)}" data-img-idx="0">
                <img src="${esc(imgs[0])}" alt="${esc(item.name || '商品')}" />
                <span class="ssp-thumb-zoom-tag">點圖雙指放大</span>
              </div>
              ${imgs.length > 1 ? `
                <div class="ssp-img-strip" style="justify-content:center;">
                  ${imgs.map((src, i) => `
                    <img src="${esc(src)}" style="width:52px;height:52px;border-radius:10px;object-fit:cover;border:1.5px solid #cbd5e1;cursor:pointer;"
                         data-act="zoom-finder-img" data-id="${esc(item.id)}" data-img-idx="${i}" alt="" />
                  `).join('')}
                </div>
              ` : ''}
            ` : `<div style="font-size:64px;opacity:0.25;padding:12px 0;">🎁</div>`}

            <div class="ssp-finder-name">${esc(item.name || '未命名商品')}</div>
            <div class="ssp-finder-qty">× ${qty}</div>

            ${item.memo ? `<div class="ssp-finder-memo">📝 ${esc(item.memo)}</div>` : ''}

            <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:6px;font-size:12px;font-weight:800;color:#64748b;">
              ${item.store ? `<span class="ssp-store-pill">📍 ${esc(item.store)}</span>` : ''}
              ${item.forWho ? `<span class="ssp-owner-pill">🏷️ ${esc(item.forWho)}</span>` : ''}
              ${foreignVal > 0 ? `<span class="ssp-qty-pill">參考 ${esc(fmtCurrency(foreignVal, curr))}</span>` : ''}
            </div>

            <button type="button" class="ssp-btn-primary" style="width:100%;margin-top:4px;background:${item.isChecked ? '#10b981' : '#0f172a'};"
                    data-act="toggle-check" data-id="${esc(item.id)}">
              ${item.isChecked ? '✅ 已購買（點此取消勾選）' : '🛒 標記為已購買'}
            </button>
          </div>

          ${total > 1 ? `
            <div class="ssp-finder-nav">
              <button type="button" class="ssp-btn-ghost" data-act="finder-prev" ${state.finderIndex <= 0 ? 'disabled style="opacity:0.35;"' : ''}>◀ 上一樣</button>
              <span style="font-size:12px;font-weight:900;color:#475569;">${state.finderIndex + 1} / ${total}</span>
              <button type="button" class="ssp-btn-ghost" data-act="finder-next" ${state.finderIndex >= total - 1 ? 'disabled style="opacity:0.35;"' : ''}>下一樣 ▶</button>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // 12. 彈窗 3：🏪 跨頁「行程 ➔ 本站掃貨清單」彈窗
  // ==========================================================================
  function openStoreHaulModal(activityText) {
    const matches = getMatchingItemsForActivity(activityText);
    if (matches.length === 0) return;
    lockScroll();
    state.activeModal = 'store-haul';
    state.haulContext = {
      activityText,
      firstStore: String(matches[0].store || '').trim()
    };
    renderStoreHaulModal();
  }

  function renderStoreHaulModal() {
    if (!modalHostEl || state.activeModal !== 'store-haul' || !state.haulContext) return;
    const { activityText, firstStore } = state.haulContext;
    const items = getMatchingItemsForActivity(activityText);
    const stats = computeListStats(items);
    const foreignSummary = stats.foreignEntries.map(([c, amt]) => fmtCurrency(amt, c)).join(' ＋ ');

    modalHostEl.innerHTML = `
      <div class="ssp-backdrop" data-act="close-backdrop">
        <div class="ssp-modal">
          <div class="ssp-modal-head" style="background:linear-gradient(135deg,#be185d,#9d174d);">
            <div style="min-width:0;">
              <h3 class="ssp-modal-title">🛍️ 本站必買清單</h3>
              <div style="font-size:11.5px;font-weight:700;opacity:0.92;margin-top:2px;">📍 ${esc(activityText)}（已購 ${stats.checkedCount}/${stats.totalCount}）</div>
            </div>
            <button type="button" class="ssp-modal-close" data-act="close-modal">✕</button>
          </div>

          <div class="ssp-modal-body">
            <div style="background:#fdf2f8;border:1.5px solid #fbcfe8;border-radius:14px;padding:10px 13px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <div>
                <div style="font-size:11px;font-weight:800;color:#9d174d;">本站預估合計</div>
                <div style="font-size:18px;font-weight:900;color:#be185d;">${esc(fmtCurrency(stats.totalTWD, 'TWD'))}${foreignSummary ? ` <span style="font-size:12px;color:#64748b;">(${esc(foreignSummary)})</span>` : ''}</div>
              </div>
              <span style="background:${stats.uncheckedCount === 0 ? '#10b981' : '#db2777'};color:#ffffff;font-size:11.5px;font-weight:900;padding:4px 10px;border-radius:999px;">
                ${stats.uncheckedCount === 0 ? '✅ 全部買齊' : `還差 ${stats.uncheckedCount} 件`}
              </span>
            </div>

            <div style="display:flex;flex-direction:column;gap:8px;">
              ${items.map(item => {
                const imgs = Array.isArray(item.images) ? item.images : [];
                const qty = Math.max(1, Number(item.qty) || 1);
                const curr = item.currency || 'TWD';
                const foreignVal = calcItemForeign(item);
                return `
                  <div class="ssp-haul-row ${item.isChecked ? 'ssp-checked' : ''}" style="background:#ffffff;">
                    <button type="button" class="ssp-check-btn ${item.isChecked ? 'ssp-is-checked' : ''}"
                            data-act="toggle-check" data-id="${esc(item.id)}">
                      ${item.isChecked ? '✓' : ''}
                    </button>
                    ${imgs.length > 0 ? `<img src="${esc(imgs[0])}" class="ssp-haul-thumb" data-act="open-finder-from-haul" data-id="${esc(item.id)}" alt="" />` : ''}
                    <div class="ssp-haul-main" data-act="open-finder-from-haul" data-id="${esc(item.id)}" style="cursor:pointer;">
                      <div class="ssp-haul-name">${esc(item.name || '未命名商品')} <span style="color:#b45309;font-size:12px;">×${qty}</span></div>
                      <div class="ssp-haul-sub">
                        ${item.forWho ? `<span style="color:#be185d;">🏷️ ${esc(item.forWho)}</span>` : ''}
                        ${item.store ? `<span>· 📍 ${esc(item.store)}</span>` : ''}
                        ${item.memo ? `<span>· ${esc(item.memo)}</span>` : ''}
                      </div>
                    </div>
                    <div class="ssp-haul-right">
                      ${foreignVal > 0 ? `<span style="font-size:12px;font-weight:900;color:#0f172a;">${esc(fmtCurrency(foreignVal, curr))}</span>` : ''}
                      ${renderItemExpenseControl(item)}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          <div class="ssp-modal-foot" style="justify-content:space-between;">
            <button type="button" class="ssp-btn-cancel" data-act="close-modal">關閉</button>
            <button type="button" class="ssp-btn-primary" data-act="goto-shopping-store" data-store="${esc(firstStore)}">
              前往完整購物頁 ➔
            </button>
          </div>
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // 13. 統一事件處理器（點擊、輸入、上傳、快捷鍵）
  // ==========================================================================
  function handleModalInput(e) {
    const target = e.target;
    if (!target || !state.editDraft) return;
    const key = target.getAttribute('data-draft');
    if (!key) return;
    state.editDraft[key] = target.value;

    if (key === 'price' || key === 'exchangeRate') {
      const prevEl = document.getElementById('ssp-draft-preview');
      if (prevEl) prevEl.textContent = `小計預估：${fmtCurrency(calcItemTWD(state.editDraft), 'TWD')}`;
    }
  }

  function handleModalChange(e) {
    const target = e.target;
    if (!target) return;
    if (target.hasAttribute('data-draft-upload')) {
      uploadImagesToImgBB(target.files);
      target.value = '';
      return;
    }
    if (!state.editDraft) return;
    const key = target.getAttribute('data-draft');
    if (key === 'currency') {
      state.editDraft.currency = target.value;
      state.editDraft.exchangeRate = Number(getRatesMap()[target.value]) || 1;
      renderEditModal();
    }
  }

  function handleModalKeydown(e) {
    if (e.key === 'Enter' && !e.isComposing && state.activeModal === 'edit') {
      if (e.target && e.target.tagName === 'TEXTAREA') return;
      if (e.target && e.target.getAttribute('data-draft') === 'tempImageUrl') {
        e.preventDefault();
        addDraftImageUrl();
        return;
      }
      e.preventDefault();
      saveEditDraft();
    }
  }

  function addDraftImageUrl() {
    if (!state.editDraft) return;
    const url = String(state.editDraft.tempImageUrl || '').trim();
    if (!url) return;
    state.editDraft.images.push(url);
    state.editDraft.tempImageUrl = '';
    renderEditModal();
  }

  function handleGlobalClick(e) {
    const vm = state.vm;
    if (!vm) return;

    if (e.target && e.target.getAttribute && e.target.getAttribute('data-act') === 'close-backdrop') {
      // 方案 2 防呆：新增／編輯商品表單禁止點擊黑背景誤關，防止選字拖出視窗丟稿
      if (state.activeModal === 'edit') {
        return;
      }
      closeModal();
      return;
    }

    const el = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!el) return;
    const act = el.getAttribute('data-act');
    if (act === 'close-backdrop') return;

    const list = Array.isArray(vm.tripData?.shoppingList) ? vm.tripData.shoppingList : [];
    const itemId = el.getAttribute('data-id');
    const item = itemId ? list.find(i => i.id === itemId) : null;

    if (act === 'open-haul') {
      e.stopPropagation();
      e.preventDefault();
      openStoreHaulModal(el.getAttribute('data-activity') || '');
    } else if (act === 'mode-pro') {
      state.proMode = true;
      state.settingsOpen = false;
      renderShoppingStageNow(0);
    } else if (act === 'mode-raw') {
      if (vm.isEditor) {
        state.proMode = false;
        state.settingsOpen = false;
        renderShoppingStageNow(0);
      }
    } else if (act === 'toggle-settings') {
      state.settingsOpen = !state.settingsOpen;
      renderShoppingStageNow(0);
    } else if (act === 'view-mode') {
      state.viewMode = el.getAttribute('data-mode') || 'cards';
      renderShoppingStageNow(0);
    } else if (act === 'filter') {
      state.filterType = el.getAttribute('data-ftype') || 'ALL';
      state.filterValue = el.getAttribute('data-fval') || '';
      renderShoppingStageNow(0);
    } else if (act === 'toggle-store') {
      const k = el.getAttribute('data-store-key');
      if (k) {
        state.collapsedStores[k] = !state.collapsedStores[k];
        renderShoppingStageNow(0);
      }
    } else if (act === 'open-add') {
      openEditModal(null);
    } else if (act === 'add-in-store') {
      openEditModal(null, el.getAttribute('data-store') || '');
    } else if (act === 'open-edit' && item) {
      e.stopPropagation();
      openEditModal(item);
    } else if (act === 'save-draft') {
      saveEditDraft();
    } else if (act === 'pick-store' && state.editDraft) {
      state.editDraft.store = el.getAttribute('data-val') || '';
      renderEditModal();
    } else if (act === 'pick-owner' && state.editDraft) {
      state.editDraft.forWho = el.getAttribute('data-val') || '';
      renderEditModal();
    } else if (act === 'draft-qty-minus' && state.editDraft) {
      if (state.editDraft.qty > 1) {
        state.editDraft.qty -= 1;
        const valEl = document.getElementById('ssp-draft-qty-val');
        const prevEl = document.getElementById('ssp-draft-preview');
        if (valEl) valEl.textContent = String(state.editDraft.qty);
        if (prevEl) prevEl.textContent = `小計預估：${fmtCurrency(calcItemTWD(state.editDraft), 'TWD')}`;
      }
    } else if (act === 'draft-qty-plus' && state.editDraft) {
      if (state.editDraft.qty < 99) {
        state.editDraft.qty += 1;
        const valEl = document.getElementById('ssp-draft-qty-val');
        const prevEl = document.getElementById('ssp-draft-preview');
        if (valEl) valEl.textContent = String(state.editDraft.qty);
        if (prevEl) prevEl.textContent = `小計預估：${fmtCurrency(calcItemTWD(state.editDraft), 'TWD')}`;
      }
    } else if (act === 'draft-add-url') {
      addDraftImageUrl();
    } else if (act === 'draft-del-img' && state.editDraft) {
      const imgIdx = Number(el.getAttribute('data-img-idx'));
      if (!isNaN(imgIdx)) {
        state.editDraft.images.splice(imgIdx, 1);
        renderEditModal();
      }
    } else if (act === 'draft-cover-img' && state.editDraft) {
      const imgIdx = Number(el.getAttribute('data-img-idx'));
      if (!isNaN(imgIdx) && imgIdx > 0 && state.editDraft.images[imgIdx]) {
        const tmp = state.editDraft.images[0];
        state.editDraft.images[0] = state.editDraft.images[imgIdx];
        state.editDraft.images[imgIdx] = tmp;
        renderEditModal();
      }
    } else if (act === 'zoom-draft-img' && state.editDraft) {
      const imgIdx = Number(el.getAttribute('data-img-idx')) || 0;
      if (state.editDraft.images.length > 0) {
        vm.activeImage = { list: state.editDraft.images, index: imgIdx };
      }
    } else if (act === 'toggle-check' && item) {
      e.stopPropagation();
      item.isChecked = !item.isChecked;
      scheduleRender(true);
    } else if (act === 'delete-item' && item) {
      e.stopPropagation();
      if (vm.isEditor) {
        const doDel = () => {
          const idx = vm.tripData.shoppingList.findIndex(i => i.id === item.id);
          if (idx !== -1) vm.tripData.shoppingList.splice(idx, 1);
          scheduleRender(true);
        };
        if (typeof vm.customConfirm === 'function') {
          vm.customConfirm(`確定要刪除「${item.name || '此商品'}」嗎？`, doDel);
        } else {
          doDel();
        }
      }
    } else if (act === 'sync-expense' && item) {
      e.stopPropagation();
      if (syncSingleItemToExpense(item, false)) {
        scheduleRender(true);
      }
    } else if (act === 'batch-sync-expense') {
      if (!vm.isEditor) return;
      const targets = getFilteredItems().filter(i => i.isChecked && !isItemSyncedToExpense(i));
      if (targets.length === 0) return;
      const doBatch = () => {
        let count = 0;
        targets.forEach(t => { if (syncSingleItemToExpense(t, true)) count += 1; });
        scheduleRender(true);
        showToast(`💸 已批次轉入 ${count} 筆至【花費】購物分類`);
      };
      if (typeof vm.customConfirm === 'function') {
        vm.customConfirm(`確定要將已購買的 ${targets.length} 件商品全部轉入【花費】的「購物」分類嗎？`, doBatch);
      } else {
        doBatch();
      }
    } else if (act === 'goto-expense') {
      closeModal();
      vm.currentView = '花費';
      showToast('💸 已切換至【花費】查看購物記帳');
    } else if (act === 'copy-summary') {
      const items = getFilteredItems();
      const header = el.getAttribute('data-header') || '購物清單';
      copyText(buildCopySummaryText(items, header)).then(ok => {
        if (ok) showToast(`✅ 已複製「${header}」，可直接貼到 LINE！`);
      });
    } else if (act === 'open-finder' && item) {
      e.stopPropagation();
      openFinderModal(item.id);
    } else if (act === 'open-finder-from-haul' && item) {
      e.stopPropagation();
      const haulItems = state.haulContext
        ? getMatchingItemsForActivity(state.haulContext.activityText).map(i => i.id)
        : [item.id];
      openFinderModal(item.id, haulItems);
    } else if (act === 'finder-prev') {
      if (state.finderIndex > 0) {
        state.finderIndex -= 1;
        renderFinderModal();
      }
    } else if (act === 'finder-next') {
      if (state.finderIndex < state.finderIds.length - 1) {
        state.finderIndex += 1;
        renderFinderModal();
      }
    } else if (act === 'zoom-finder-img' && item) {
      const imgIdx = Number(el.getAttribute('data-img-idx')) || 0;
      if (Array.isArray(item.images) && item.images.length > 0) {
        vm.activeImage = { list: item.images, index: imgIdx };
      }
    } else if (act === 'goto-shopping-store') {
      const st = el.getAttribute('data-store') || '';
      closeModal();
      if (st) {
        state.filterType = 'STORE';
        state.filterValue = st;
        state.viewMode = 'stores';
      } else {
        state.filterType = 'ALL';
        state.filterValue = '';
      }
      vm.currentView = '購物';
    } else if (act === 'close-modal') {
      closeModal();
    }
  }

  // ==========================================================================
  // 14. 安全啟動器：掛載 Vue 3 監聽 ＋ 行程頁面跨頁徽章監控
  // ==========================================================================
  function setupItineraryBadgeObserver() {
    const appEl = document.getElementById('app');
    if (!appEl || state.itineraryObserver) return;

    appEl.addEventListener('click', (e) => {
      const badge = e.target && e.target.closest ? e.target.closest('[data-act="open-haul"]') : null;
      if (!badge) return;
      e.preventDefault();
      e.stopPropagation();
      openStoreHaulModal(badge.getAttribute('data-activity') || '');
    });

    state.itineraryObserver = new MutationObserver(() => {
      if (state.isMutatingBadges) return;
      if (state.vm && state.vm.appState === 'TRIP' && state.vm.currentView === '行程') {
        scheduleBadgeSync();
      }
    });
    state.itineraryObserver.observe(appEl, { childList: true, subtree: true });
  }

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
    setupItineraryBadgeObserver();

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.activeModal) {
        if (vm.activeImage) return;
        closeModal();
      }
    });

    if (typeof vm.$watch === 'function') {
      vm.$watch(() => vm.appState, () => scheduleRender(true), { flush: 'post' });
      vm.$watch(() => vm.currentView, (view) => {
        if (view !== '購物' && view !== '行程') closeModal();
        scheduleRender(true);
      }, { flush: 'post' });
      vm.$watch(() => vm.activeDayTab, () => scheduleBadgeSync(), { flush: 'post' });
      vm.$watch(() => vm.isEditor, (editing) => {
        if (!editing) {
          state.proMode = true;
          state.settingsOpen = false;
          if (state.activeModal === 'edit') closeModal();
        }
        scheduleRender(true);
      }, { flush: 'post' });
      vm.$watch(() => vm.tripData?.shoppingList, () => scheduleRender(false), { deep: true, flush: 'post' });
      vm.$watch(() => vm.tripData?.itinerary, () => scheduleBadgeSync(), { deep: true, flush: 'post' });
      vm.$watch(() => vm.tripData?.expenses, () => {
        if (vm.currentView === '購物' || state.activeModal === 'store-haul') scheduleRender(false);
      }, { deep: true, flush: 'post' });
    } else {
      setInterval(() => {
        if (vm.appState === 'TRIP') {
          if (vm.currentView === '購物') renderShoppingStageNow(0);
          else if (vm.currentView === '行程') scheduleBadgeSync();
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
