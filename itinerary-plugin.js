/**
 * ============================================================================
 * 智慧旅遊計畫 - 主畫面【行程】緊湊排版 ＆ 全新快編體驗獨立外掛 (itinerary-plugin.js)
 * 架構：IIFE + Vue 3 Instance Safe Hooking + Non-Invasive Isolated DOM
 * 內含 7 大核心升級：
 *   1. 📐 上半部緊湊排版（方案 A）：將「幾大幾小」與「緊急」移至頂部右側、收緊主分頁與 Day 列間距
 *   2. 🗂️ 三合一緊湊日頭卡：將 Day 標題、住宿/票券膠囊（可點擊跳頁）與本日摘要濃縮成一張精緻卡片
 *   3. 📍 精實時間軸卡片：序號整合至縮圖角落、減少上下空洞留白，手機第一屏多看 1~2 站行程
 *   4. ✏️ 景點快編視窗：取代雜亂輸入框與 12 格齒輪選單（分類圖示快選、停留時間膠囊、票價/相簿/5向對焦一頁搞定）
 *   5. 🚆 交通與時間快編小卡：編輯時點擊交通膠囊即開大圖示快選＋分鐘微調＋步驟指引，儲存自動順延全天時間
 *   6. 🎫 預覽日系轉乘票卡（螢幕正中央呈現） ＋ 🔗 購物跨頁連動：站點自動亮出「🛍️ 本站必買 (N)」
 *   7. ⚡ Vue post-flush 零閃爍同步渲染 ＋ 預覽與親友分享連結徹底隱藏原始版面切換
 *   8. 🖼️ 模式 B 自動抓代表實景（維基圖庫免金鑰＋7天快取）＋ ⭐ 設為首圖 ＋ 鎖定背景全螢幕滑動燈箱
 * ============================================================================
 */
(() => {
  'use strict';

  // 防止重複載入
  if (window.__SMART_ITINERARY_PLUGIN_LOADED__) return;
  window.__SMART_ITINERARY_PLUGIN_LOADED__ = true;

  // ==========================================================================
  // 1. 常數設定與外掛獨立狀態管理
  // ==========================================================================
  const CATEGORIES = [
    { val: '📸', label: '景點' },
    { val: '🍽️', label: '用餐' },
    { val: '🚗', label: '交通' },
    { val: '🛍️', label: '購物' },
    { val: '🎡', label: '娛樂' },
    { val: '🏨', label: '住宿' },
    { val: '🔵', label: '一般' }
  ];

  const TRANSIT_MODES = [
    { key: '走路', icon: '🚶', color: '#059669', bg: '#ecfdf5', border: '#a7f3d0', grad: 'linear-gradient(135deg,#10b981,#059669)', mapsMode: 'walking' },
    { key: '地鐵/捷運', icon: '🚇', color: '#2563eb', bg: '#eff6ff', border: '#bfdbfe', grad: 'linear-gradient(135deg,#2563eb,#1d4ed8)', mapsMode: 'transit' },
    { key: '自駕', icon: '🚗', color: '#ea580c', bg: '#fff7ed', border: '#fed7aa', grad: 'linear-gradient(135deg,#f97316,#ea580c)', mapsMode: 'driving' },
    { key: '公車/客運', icon: '🚌', color: '#0d9488', bg: '#f0fdfa', border: '#99f6e4', grad: 'linear-gradient(135deg,#0d9488,#0f766e)', mapsMode: 'transit' },
    { key: '高鐵/新幹線', icon: '🚄', color: '#7c3aed', bg: '#f5f3ff', border: '#ddd6fe', grad: 'linear-gradient(135deg,#7c3aed,#6d28d9)', mapsMode: 'transit' },
    { key: '台鐵/火車', icon: '🚂', color: '#4f46e5', bg: '#eef2ff', border: '#c7d2fe', grad: 'linear-gradient(135deg,#4f46e5,#4338ca)', mapsMode: 'transit' },
    { key: '計程車', icon: '🚕', color: '#b45309', bg: '#fffbeb', border: '#fde68a', grad: 'linear-gradient(135deg,#f59e0b,#b45309)', mapsMode: 'driving' },
    { key: '渡輪', icon: '🚢', color: '#0284c7', bg: '#f0f9ff', border: '#bae6fd', grad: 'linear-gradient(135deg,#0ea5e9,#0284c7)', mapsMode: 'transit' },
    { key: '飛機', icon: '✈️', color: '#0369a1', bg: '#f0f9ff', border: '#7dd3fc', grad: 'linear-gradient(135deg,#0284c7,#1e3a8a)', mapsMode: 'transit' },
    { key: '自訂', icon: '📍', color: '#475569', bg: '#f8fafc', border: '#cbd5e1', grad: 'linear-gradient(135deg,#475569,#334155)', mapsMode: 'transit' }
  ];

  const STEP_ICONS = ['🚶', '🚇', '🚌', '🚕', '🚄', '✈️', '🚢', '🎫', '🅿️', '⚠️', '📍'];

  const BACKUP_TAGS = ['☔ 雨天備案', '🍽️ 候補美食', '💡 口袋景點', '🛍️ 順路逛逛'];

  const CATEGORY_ART_BG = {
    '📸': 'linear-gradient(135deg, #dcfce7, #bbf7d0)',
    '🍽️': 'linear-gradient(135deg, #ffedd5, #fed7aa)',
    '🚗': 'linear-gradient(135deg, #e0f2fe, #bae6fd)',
    '🛍️': 'linear-gradient(135deg, #fce7f3, #fbcfe8)',
    '🎡': 'linear-gradient(135deg, #f3e8ff, #e9d5ff)',
    '🏨': 'linear-gradient(135deg, #e0e7ff, #c7d2fe)',
    '🔵': 'linear-gradient(135deg, #f1f5f9, #e2e8f0)'
  };

  // 自動抓代表圖設定（維基百科公開圖庫免費 API ＋ 7 天本機快取）
  const AUTO_IMG_CACHE_KEY = 'smarttravel_spot_auto_img_cache_v1';
  const AUTO_IMG_TTL_MS = 7 * 24 * 60 * 60 * 1000;
  const AUTO_IMG_SKIP_WORDS = ['起床', '集合', '出發', '退房', '回飯店', '放行李', '寄放行李', '休息', '睡覺', '自由活動', '整理行李', '返家', '回家', 'check-in', 'check-out', 'check in', 'check out'];
  const AUTO_IMG_CORE_KEYWORDS = [
    '牛舌', '拉麵', '壽司', '燒肉', '居酒屋', '鰻魚飯', '豬排', '抹茶', '溫泉', '夜市',
    '唐吉訶德', '水族館', '動物園', '美術館', '博物館', '展望台', '神社', '商店街', '機場', '滑雪場', '纜車', '遊樂園'
  ];

  // 與 shopping-plugin.js 一致的常見店家別名（跨頁顯示「🛍️ 本站必買」）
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

  const state = {
    vm: null,
    proMode: true,             // 編輯模式下暫切原版開關（預覽與分享一律強制為 true）
    settingsOpen: false,       // 編輯模式右上角「⚙️」展開狀態
    activeModal: null,         // 'spot-edit' | 'transit-edit' | 'transit-view' | 'backup-edit' | 'swap-day' | null
    modalDayIdx: 0,
    modalItemIdx: 0,
    spotDraft: null,           // 景點快編表單草稿
    transitDraft: null,        // 交通快編表單草稿
    backupDraft: null,         // 雨天備案快編草稿
    backupEditIdx: null,       // null 代表新增備案，否則為編輯索引
    uploadingImg: false,
    autoImgCache: {},          // { [cacheKey]: { ts, list: [{ url, title, sourceLabel }] } }
    autoImgInflight: new Set(),// 避免重複並行抓取同一關鍵字
    lightbox: null,            // { dayIdx, itemIdx, title, slides, index, zoom, panX, panY, fromDraft }
    lbTouch: {
      startX: 0, startY: 0, dragging: false, dragX: 0, dragY: 0,
      pinchDist: 0, pinchZoom: 1, lastTap: 0
    },
    scrollLocked: false,
    savedScrollY: 0,
    microQueued: false,
    lastStageHtml: '',
    lastHeaderHtml: '',
    toastTimer: null,
    bodyPrevOverflow: '',
    htmlPrevOverflow: '',
    nativeViewEl: null,
    nativeHeaderEl: null
  };

  let overlayRootEl = null;
  let toastEl = null;
  let modalHostEl = null;
  let lightboxHostEl = null;

  // ==========================================================================
  // 2. 基礎工具與跨頁購物配對函式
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

  function genId(prefix = 'it_') {
    return prefix + Math.random().toString(36).slice(2, 11);
  }

  function getTransitMeta(method, customMethod) {
    const found = TRANSIT_MODES.find(m => m.key === method) || TRANSIT_MODES[1];
    const label = method === '自訂' ? ((customMethod || '').trim() || '自訂交通') : (method || '地鐵/捷運');
    return { ...found, label };
  }

  function formatDur(val) {
    const m = parseInt(val, 10);
    if (isNaN(m) || m <= 0) return '0分';
    if (m < 60) return `${m}分`;
    const h = Math.floor(m / 60);
    const rm = m % 60;
    return rm > 0 ? `${h}h${rm}m` : `${h}小時`;
  }

  function formatDurCN(val) {
    const m = parseInt(val, 10);
    if (isNaN(m) || m <= 0) return '時間未設定';
    if (m < 60) return `${m}分鐘`;
    const h = Math.floor(m / 60);
    const rm = m % 60;
    return rm > 0 ? `${h}小時${rm}分` : `${h}小時`;
  }

  function parseHHMMToMin(hhmm) {
    const parts = String(hhmm || '').split(':').map(Number);
    if (parts.length < 2 || isNaN(parts[0]) || isNaN(parts[1])) return null;
    return parts[0] * 60 + parts[1];
  }

  function calcStayFromItem(item) {
    if (item && Number(item.stay) > 0) return Number(item.stay);
    const s = parseHHMMToMin(item?.startTime);
    const e = parseHHMMToMin(item?.endTime);
    if (s !== null && e !== null) {
      return e >= s ? (e - s) : ((e + 1440) - s);
    }
    return 0;
  }

  function buildMapsSearchUrl(activity, destination) {
    const act = String(activity || '').trim();
    if (!act) return '';
    const dest = String(destination || '').trim();
    const q = dest && !act.includes(dest) ? `${dest} ${act}` : act;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  }

  function buildMapsDirUrl(fromItem, toItem, method, destination) {
    const destPrefix = String(destination || '').trim();
    const cleanName = (item) => {
      const act = String(item?.activity || '').trim();
      if (!act) return destPrefix;
      return destPrefix && !act.includes(destPrefix) ? `${destPrefix} ${act}` : act;
    };
    const meta = getTransitMeta(method);
    return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(cleanName(fromItem))}&destination=${encodeURIComponent(cleanName(toItem))}&travelmode=${encodeURIComponent(meta.mapsMode)}`;
  }

  function textContainsKeyword(haystackRaw, kwRaw) {
    if (!haystackRaw || !kwRaw) return false;
    const hay = String(haystackRaw).toLowerCase().trim();
    const kw = String(kwRaw).toLowerCase().trim();
    if (!hay || !kw) return false;
    const isPureAscii = /^[a-z0-9\s\-_]+$/.test(kw);
    if (isPureAscii && kw.replace(/[^a-z0-9]/g, '').length <= 3) {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i').test(hay);
    }
    return hay.includes(kw);
  }

  function doesStoreMatchActivity(storeRaw, activityRaw) {
    const store = String(storeRaw || '').trim();
    const activity = String(activityRaw || '').trim();
    if (!store || !activity) return false;
    const storeLow = store.toLowerCase();
    const actLow = activity.toLowerCase();

    const storeTokens = store.split(/[\/／、,，|｜&＆+＋]+/).map(s => s.trim()).filter(s => s.length >= 2);
    for (const tk of storeTokens) {
      if (textContainsKeyword(actLow, tk)) return true;
      const actCore = activity.replace(/[\s(（【\[].*$/, '').trim();
      if (actCore.length >= 2 && textContainsKeyword(tk, actCore)) return true;
    }
    for (const group of STORE_ALIAS_GROUPS) {
      if (group.some(a => textContainsKeyword(storeLow, a)) && group.some(a => textContainsKeyword(actLow, a))) {
        return true;
      }
    }
    for (const rule of GENERIC_CATEGORY_RULES) {
      if (rule.storeKeywords.some(k => textContainsKeyword(storeLow, k)) &&
          rule.activityKeywords.some(k => textContainsKeyword(actLow, k))) {
        return true;
      }
    }
    if ((textContainsKeyword(storeLow, 'gu') && textContainsKeyword(actLow, 'gu')) ||
        (textContainsKeyword(storeLow, 'gu') && textContainsKeyword(actLow, 'ジーユー')) ||
        (textContainsKeyword(storeLow, 'ジーユー') && textContainsKeyword(actLow, 'gu'))) {
      return true;
    }
    return false;
  }

  function getShoppingMatchInfo(activityName) {
    const list = Array.isArray(state.vm?.tripData?.shoppingList) ? state.vm.tripData.shoppingList : [];
    if (!activityName || list.length === 0) return null;
    const matches = list.filter(item => item && item.store && doesStoreMatchActivity(item.store, activityName));
    if (matches.length === 0) return null;
    const unchecked = matches.filter(i => !i.isChecked).length;
    return { total: matches.length, unchecked, allDone: unchecked === 0 };
  }

  // ==========================================================================
  // 2B. 模式 B 自動抓代表實景引擎（維基百科公開 API ＋ 7 天快取 ＋ ⭐ 設為首圖支援）
  // ==========================================================================
  function loadAutoImgCache() {
    try {
      const raw = localStorage.getItem(AUTO_IMG_CACHE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;
      const now = Date.now();
      const cleaned = {};
      Object.keys(parsed).forEach(k => {
        const entry = parsed[k];
        if (entry && Array.isArray(entry.list) && (now - (entry.ts || 0)) < AUTO_IMG_TTL_MS) {
          cleaned[k] = entry;
        }
      });
      state.autoImgCache = cleaned;
    } catch (e) {}
  }

  function saveAutoImgCache() {
    try {
      const keys = Object.keys(state.autoImgCache);
      if (keys.length > 160) {
        keys
          .sort((a, b) => (state.autoImgCache[a]?.ts || 0) - (state.autoImgCache[b]?.ts || 0))
          .slice(0, keys.length - 140)
          .forEach(k => { delete state.autoImgCache[k]; });
      }
      localStorage.setItem(AUTO_IMG_CACHE_KEY, JSON.stringify(state.autoImgCache));
    } catch (e) {}
  }

  function extractSingleDestCity() {
    let raw = String(state.vm?.tripData?.destination || '').trim();
    if (!raw) return '';
    if (raw.includes('・')) raw = raw.split('・').pop().trim();
    if (/[、,，／]/.test(raw)) raw = raw.split(/[、,，／]/)[0].trim();
    const prefixes = ['台灣', '臺灣', '日本', '北海道', '韓國', '泰國', '越南', '英國', '法國', '義大利', '瑞士', '德國', '美國'];
    for (const p of prefixes) {
      if (raw.startsWith(p) && raw.length > p.length) {
        raw = raw.slice(p.length).trim();
        break;
      }
    }
    return raw;
  }

  function getAutoImgCacheKey(activity) {
    const cleanAct = String(activity || '').trim().toLowerCase();
    const dest = extractSingleDestCity().toLowerCase();
    return `${cleanAct}@@${dest}`;
  }

  function shouldSkipAutoImage(activity) {
    const clean = String(activity || '').trim().toLowerCase();
    if (!clean || clean.length < 2) return true;
    return AUTO_IMG_SKIP_WORDS.some(w => clean === w || (clean.length <= 6 && clean.includes(w)));
  }

  function buildSpotSearchQueries(rawActivity) {
    const clean = String(rawActivity || '')
      .replace(/[（(【\[].*?[）)\]】]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const queries = [];
    if (clean) queries.push(clean);

    const firstSeg = clean.split(/[\s＆&＋+・\/／\-－]+/)[0]?.trim();
    if (firstSeg && firstSeg.length >= 2 && !queries.includes(firstSeg)) {
      queries.push(firstSeg);
    }

    for (const kw of AUTO_IMG_CORE_KEYWORDS) {
      if (clean.includes(kw) && !queries.includes(kw)) {
        queries.push(kw);
      }
    }

    const destCity = extractSingleDestCity();
    if (destCity && !queries.includes(destCity)) {
      queries.push(destCity);
    }
    return queries;
  }

  async function queryWikiThumbnails(lang, keyword) {
    try {
      const url = `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(keyword)}&gsrlimit=4&prop=pageimages&piprop=thumbnail&pithumbsize=560&format=json&origin=*`;
      const res = await fetch(url);
      if (!res.ok) return [];
      const data = await res.json();
      const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
      pages.sort((a, b) => (a.index || 99) - (b.index || 99));
      const langLabel = lang === 'zh' ? '中文維基' : (lang === 'ja' ? '日文維基' : '英文維基');
      return pages
        .map(p => ({
          url: p?.thumbnail?.source || '',
          title: p?.title || keyword,
          sourceLabel: `${langLabel}：${p?.title || keyword}`
        }))
        .filter(item =>
          item.url &&
          !/\.svg(\?|$)/i.test(item.url) &&
          !/map|logo|flag|icon|locator|coat_of_arms|emblem|diagram|blank|commons-logo/i.test(item.url)
        );
    } catch (e) {
      return [];
    }
  }

  function getCachedAutoList(activity) {
    if (!activity) return null;
    const entry = state.autoImgCache[getAutoImgCacheKey(activity)];
    return entry && Array.isArray(entry.list) ? entry.list : null;
  }

  function ensureSpotAutoImage(activity, isDisabled = false) {
    if (isDisabled || shouldSkipAutoImage(activity)) return;
    const key = getAutoImgCacheKey(activity);
    if (state.autoImgCache[key] || state.autoImgInflight.has(key)) return;

    state.autoImgInflight.add(key);
    (async () => {
      try {
        const queries = buildSpotSearchQueries(activity);
        const collected = [];
        const seen = new Set();

        for (const q of queries) {
          const zhHits = await queryWikiThumbnails('zh', q);
          zhHits.forEach(h => {
            if (!seen.has(h.url)) {
              seen.add(h.url);
              collected.push(h);
            }
          });
          if (collected.length >= 2) break;

          const jaHits = await queryWikiThumbnails('ja', q);
          jaHits.forEach(h => {
            if (!seen.has(h.url)) {
              seen.add(h.url);
              collected.push(h);
            }
          });
          if (collected.length >= 2) break;
        }

        state.autoImgCache[key] = { ts: Date.now(), list: collected.slice(0, 4) };
        saveAutoImgCache();
      } catch (e) {
        state.autoImgCache[key] = { ts: Date.now(), list: [] };
      } finally {
        state.autoImgInflight.delete(key);
        renderItineraryStageNow(0);
        if (state.activeModal === 'spot-edit') {
          updateSpotAutoBoxInModal();
        }
      }
    })();
  }

  /**
   * 依「模式 B ＋ ⭐ 設為首圖」規則，計算某站的封面與完整左右滑動相簿清單：
   * - 預設（preferUserCover !== true）：自動代表圖為封面（第 1 張），往左滑為使用者額外加入的照片
   * - 按下自傳照 ⭐ 首圖（preferUserCover === true）：該自傳照成為封面（排最前），自動代表圖附於後方
   */
  function getSpotGalleryData(itemOrDraft) {
    const userImgs = Array.isArray(itemOrDraft?.images) ? itemOrDraft.images.filter(Boolean) : [];
    const autoDisabled = Boolean(itemOrDraft?.autoImgDisabled);
    const activity = String(itemOrDraft?.activity || '').trim();
    const cachedList = (!autoDisabled && activity) ? (getCachedAutoList(activity) || []) : [];

    let autoSlide = null;
    if (!autoDisabled) {
      if (itemOrDraft?.autoImgUrl) {
        autoSlide = {
          url: itemOrDraft.autoImgUrl,
          caption: `✨ 自動代表圖（${activity || '景點'}）`,
          isAuto: true,
          userIdx: -1
        };
      } else if (cachedList.length > 0) {
        const idx = Math.max(0, Number(itemOrDraft?.autoImgIdx) || 0) % cachedList.length;
        const pick = cachedList[idx];
        autoSlide = {
          url: pick.url,
          caption: `✨ 自動代表圖（${pick.sourceLabel}）`,
          isAuto: true,
          userIdx: -1
        };
      }
    }

    const userSlides = userImgs.map((url, idx) => ({
      url,
      caption: `📸 自傳照片 ${idx + 1}`,
      isAuto: false,
      userIdx: idx
    }));

    const preferUser = Boolean(itemOrDraft?.preferUserCover) && userSlides.length > 0;
    const slides = [];
    if (preferUser) {
      userSlides.forEach(s => slides.push(s));
      if (autoSlide) slides.push(autoSlide);
    } else {
      if (autoSlide) slides.push(autoSlide);
      userSlides.forEach(s => slides.push(s));
    }

    const isLoading = !autoDisabled && !autoSlide && !shouldSkipAutoImage(activity) &&
      state.autoImgInflight.has(getAutoImgCacheKey(activity));

    return {
      cover: slides[0] || null,
      slides,
      autoSlide,
      autoCandidates: cachedList,
      preferUser,
      userImgs,
      isLoading
    };
  }

  // ==========================================================================
  // 3. 獨立樣式注入（#sip-inline-stage 與 #sip-overlay-root 專屬命名空間）
  // ==========================================================================
  function injectStyles() {
    if (document.getElementById('sip-plugin-styles')) return;
    const style = document.createElement('style');
    style.id = 'sip-plugin-styles';
    style.textContent = `
      [data-sip-hidden="1"] {
        display: none !important;
      }

      /* 方案 A：收緊主內容區頂部留白（僅於 TRIP 行程頁生效，不影響大廳） */
      body.sip-compact-trip #app .max-w-5xl.pb-12 {
        padding-top: 8px !important;
      }
      @media (min-width: 768px) {
        body.sip-compact-trip #app .max-w-5xl.pb-12 {
          padding-top: 12px !important;
        }
      }

      #sip-compact-header, #sip-compact-header *,
      #sip-inline-stage, #sip-inline-stage *,
      #sip-overlay-root, #sip-overlay-root * {
        box-sizing: border-box;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang TC", "Microsoft JhengHei", sans-serif;
        -webkit-tap-highlight-color: transparent;
      }

      /* ====================================================================
       * 📐 上半部「方案 A」緊湊 Header（幾大幾小與緊急移至第 1 列右側）
       * ==================================================================== */
      #sip-compact-header {
        position: relative;
        z-index: 10;
        width: 100%;
      }
      .sip-hdr-wrap {
        max-width: 64rem;
        margin: 0 auto;
        padding: 7px 12px 0;
      }
      @media (min-width: 640px) {
        .sip-hdr-wrap { padding: 9px 24px 0; }
      }
      @media (min-width: 1024px) {
        .sip-hdr-wrap { padding: 10px 32px 0; }
      }
      .sip-hdr-row1 {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        flex-wrap: nowrap;
      }
      .sip-hdr-left {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        flex: 1;
      }
      .sip-hdr-dest {
        font-size: 12px;
        font-weight: 800;
        color: #475569;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      @media (min-width: 640px) {
        .sip-hdr-dest { font-size: 13.5px; }
      }
      .sip-hdr-weather {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        background: #f0f9ff;
        color: #0369a1;
        border: 1px solid #bae6fd;
        border-radius: 999px;
        padding: 2px 8px;
        font-size: 11px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
        box-shadow: 0 1px 3px rgba(2, 132, 199, 0.08);
        transition: background 0.14s ease;
      }
      .sip-hdr-weather:hover { background: #e0f2fe; }
      .sip-hdr-weather.sip-loading {
        background: #f8fafc;
        color: #94a3b8;
        border-color: #e2e8f0;
        cursor: default;
      }
      .sip-hdr-right {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-shrink: 0;
      }
      .sip-hdr-chip {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        padding: 2px 8px;
        border-radius: 999px;
        border: 1px solid;
        font-size: 11px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
        box-shadow: 0 1px 3px rgba(15, 23, 42, 0.05);
        transition: filter 0.14s ease;
      }
      .sip-hdr-chip:hover { filter: brightness(0.95); }
      .sip-hdr-comp {
        background: #fdf2f8;
        border-color: #fbcfe8;
        color: #be185d;
      }
      .sip-hdr-sos {
        background: #fff1f2;
        border-color: #fecdd3;
        color: #be123c;
      }
      .sip-hdr-desk { display: none; }
      @media (min-width: 640px) {
        .sip-hdr-desk { display: inline; }
      }

      .sip-hdr-title {
        margin: 3px 0 0;
        font-size: 19px;
        font-weight: 900;
        color: #0f172a;
        line-height: 1.2;
        letter-spacing: -0.2px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      @media (min-width: 768px) {
        .sip-hdr-title { font-size: 26px; margin-top: 4px; }
      }
      .sip-hdr-sub {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: 3px;
        font-size: 11.5px;
        font-weight: 700;
        color: #64748b;
      }
      @media (min-width: 768px) {
        .sip-hdr-sub { font-size: 13px; }
      }
      .sip-hdr-cd {
        display: inline-flex;
        align-items: center;
        padding: 1px 7px;
        border-radius: 999px;
        font-size: 10.5px;
        font-weight: 900;
        border: 1px solid;
        white-space: nowrap;
      }
      .sip-cd-soon { background: #fffbeb; color: #b45309; border-color: #fde68a; }
      .sip-cd-live { background: #ecfdf5; color: #047857; border-color: #a7f3d0; }
      .sip-cd-done { background: #f1f5f9; color: #475569; border-color: #e2e8f0; }

      /* 主分頁列（行程 / 航班 / 交通 / 住宿 / 行李 / 購物 / 花費 / 會話） */
      .sip-hdr-tabs {
        display: flex;
        align-items: center;
        gap: 16px;
        margin-top: 6px;
        overflow-x: auto;
        touch-action: pan-x pan-y;
      }
      @media (min-width: 768px) {
        .sip-hdr-tabs { gap: 24px; margin-top: 8px; }
      }
      .sip-hdr-tab {
        border: none;
        background: transparent;
        padding: 2px 2px 6px;
        font-size: 13.5px;
        font-weight: 900;
        color: #64748b;
        border-bottom: 3px solid transparent;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
        transition: color 0.14s ease, border-color 0.14s ease;
      }
      @media (min-width: 768px) {
        .sip-hdr-tab { font-size: 15px; padding-bottom: 7px; }
      }
      .sip-hdr-tab:hover { color: #334155; }
      .sip-hdr-tab.sip-active {
        color: var(--theme-color, #e91e63);
        border-bottom-color: var(--theme-color, #e91e63);
      }

      /* 總行程 / Day 1 / Day 2 精實切換條 */
      .sip-hdr-days-bar {
        background: rgba(248, 250, 252, 0.9);
        border-top: 1px solid #f1f5f9;
        width: 100%;
      }
      .sip-hdr-days-inner {
        max-width: 64rem;
        margin: 0 auto;
        padding: 6px 12px;
        display: flex;
        align-items: center;
        gap: 6px;
        overflow-x: auto;
        touch-action: pan-x pan-y;
      }
      @media (min-width: 640px) {
        .sip-hdr-days-inner { padding: 6px 24px; }
      }
      @media (min-width: 1024px) {
        .sip-hdr-days-inner { padding: 7px 32px; }
      }
      .sip-hdr-day-pill {
        border: 1px solid #e2e8f0;
        background: #ffffff;
        color: #475569;
        border-radius: 999px;
        padding: 3px 10px;
        font-size: 11.5px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
        box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
        transition: all 0.14s ease;
      }
      .sip-hdr-day-pill:hover { background: #f1f5f9; }
      .sip-hdr-day-pill.sip-active {
        background: var(--theme-color, #e91e63);
        border-color: var(--theme-color, #e91e63);
        color: #ffffff;
        box-shadow: 0 2px 6px rgba(15, 23, 42, 0.15);
      }

      .sip-tnum { font-variant-numeric: tabular-nums; }
      .sip-no-scroll::-webkit-scrollbar { display: none; }
      .sip-no-scroll { -ms-overflow-style: none; scrollbar-width: none; }

      #sip-inline-stage {
        width: 100%;
        padding: 0 2px 24px;
      }
      @media (min-width: 768px) {
        #sip-inline-stage { padding: 0 0 28px; }
      }

      /* 暫切原版返回橫幅與設定條 */
      .sip-mode-banner {
        background: linear-gradient(135deg, #f0f9ff, #e0f2fe);
        border: 1.5px solid #7dd3fc;
        border-radius: 16px;
        padding: 10px 14px;
        margin-bottom: 12px;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .sip-mode-banner-text {
        font-size: 12px;
        font-weight: 800;
        color: #075985;
      }
      .sip-mode-banner-btn {
        border: none;
        background: #0284c7;
        color: #ffffff;
        border-radius: 10px;
        padding: 6px 12px;
        font-size: 12px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
      }

      .sip-settings-panel {
        background: #ffffff;
        border: 1.5px solid #e2e8f0;
        border-radius: 14px;
        padding: 10px 13px;
        margin-bottom: 10px;
        box-shadow: 0 6px 18px rgba(15, 23, 42, 0.06);
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .sip-raw-link {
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
      .sip-raw-link:hover { background: #e2e8f0; }

      /* 每日容器（總行程模式下保持適中清爽間距，告別空洞） */
      .sip-days-stack {
        display: flex;
        flex-direction: column;
        gap: 18px;
      }

      /* 🗂️ 三合一緊湊日頭卡 */
      .sip-day-hero {
        position: relative;
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 18px;
        overflow: hidden;
        box-shadow: 0 3px 12px rgba(15, 23, 42, 0.045);
        margin-bottom: 8px;
      }
      .sip-day-stripe {
        position: absolute;
        left: 0;
        top: 0;
        bottom: 0;
        width: 5px;
      }
      .sip-day-hero-inner {
        padding: 10px 12px 10px 15px;
        display: flex;
        flex-direction: column;
        gap: 7px;
      }
      .sip-day-row1 {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .sip-day-title-wrap {
        display: flex;
        align-items: center;
        gap: 7px;
        min-width: 0;
      }
      .sip-day-badge {
        color: #ffffff;
        font-size: 12px;
        font-weight: 900;
        padding: 2px 8px;
        border-radius: 8px;
        white-space: nowrap;
        flex-shrink: 0;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.12);
      }
      .sip-day-date {
        font-size: 13.5px;
        font-weight: 900;
        color: #1e293b;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      @media (min-width: 640px) {
        .sip-day-date { font-size: 15px; }
      }
      .sip-day-stat {
        font-size: 11px;
        font-weight: 800;
        color: #94a3b8;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .sip-day-ctrl {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-shrink: 0;
      }
      .sip-color-label {
        width: 26px;
        height: 26px;
        border-radius: 999px;
        border: 1.5px solid #e2e8f0;
        background: #f8fafc;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: 12px;
        cursor: pointer;
        position: relative;
        overflow: hidden;
      }
      .sip-color-label input {
        position: absolute;
        inset: 0;
        opacity: 0;
        cursor: pointer;
        width: 100%;
        height: 100%;
      }
      .sip-tiny-btn {
        height: 26px;
        padding: 0 8px;
        border-radius: 8px;
        border: 1px solid #cbd5e1;
        background: #f8fafc;
        color: #334155;
        font-size: 11px;
        font-weight: 900;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 3px;
        white-space: nowrap;
      }
      .sip-tiny-btn:hover { background: #e2e8f0; }
      .sip-tiny-btn.sip-blue {
        border-color: #bfdbfe;
        background: #eff6ff;
        color: #1d4ed8;
      }
      .sip-tiny-btn.sip-blue:hover { background: #dbeafe; }

      /* 住宿與票券精巧膠囊列 */
      .sip-day-meta-strip {
        display: flex;
        align-items: center;
        gap: 6px;
        overflow-x: auto;
        touch-action: pan-x pan-y;
      }
      .sip-meta-chip {
        flex-shrink: 0;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 3px 8px;
        border-radius: 8px;
        border: 1px solid;
        font-size: 11px;
        font-weight: 800;
        cursor: pointer;
        max-width: 230px;
        transition: filter 0.14s ease;
      }
      .sip-meta-chip:hover { filter: brightness(0.95); }
      .sip-meta-chip span:last-child {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .sip-meta-hotel {
        background: #eef2ff;
        border-color: #c7d2fe;
        color: #3730a3;
      }
      .sip-meta-trans {
        background: #f0fdfa;
        border-color: #99f6e4;
        color: #115e59;
      }

      /* 本日行程單行折疊摘要 */
      .sip-summary-btn {
        width: 100%;
        border: none;
        border-top: 1px solid #f1f5f9;
        background: transparent;
        padding: 6px 0 0;
        text-align: left;
        cursor: pointer;
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 8px;
      }
      .sip-summary-left {
        display: flex;
        align-items: flex-start;
        gap: 5px;
        min-width: 0;
        flex: 1;
      }
      .sip-summary-tag {
        font-size: 11px;
        font-weight: 900;
        color: #0284c7;
        white-space: nowrap;
        flex-shrink: 0;
        margin-top: 1px;
      }
      .sip-summary-text {
        font-size: 11.5px;
        font-weight: 700;
        color: #475569;
        line-height: 1.45;
      }
      .sip-summary-text.sip-one-line {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .sip-summary-arrow {
        font-size: 10px;
        color: #94a3b8;
        flex-shrink: 0;
        margin-top: 2px;
        transition: transform 0.2s ease;
      }
      .sip-summary-arrow.sip-rot { transform: rotate(180deg); }

      /* 📍 精實景點卡片 */
      .sip-spot-card {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 18px;
        padding: 10px;
        display: flex;
        align-items: stretch;
        gap: 10px;
        box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04);
        transition: border-color 0.16s ease, box-shadow 0.16s ease;
      }
      @media (min-width: 640px) {
        .sip-spot-card { padding: 12px 14px; gap: 13px; }
      }
      .sip-spot-card.sip-editable {
        border-color: #bae6fd;
      }
      .sip-spot-card.sip-editable:hover {
        border-color: #38bdf8;
        box-shadow: 0 5px 16px rgba(14, 165, 233, 0.1);
      }

      /* 左側正方形縮圖 ＋ 內嵌序號角標（節省左側大留白） */
      .sip-thumb {
        position: relative;
        width: 68px;
        height: 68px;
        border-radius: 13px;
        overflow: hidden;
        flex-shrink: 0;
        border: 1px solid #e2e8f0;
        align-self: center;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      @media (min-width: 640px) {
        .sip-thumb { width: 80px; height: 80px; border-radius: 14px; }
      }
      .sip-thumb.sip-clickable { cursor: pointer; }
      .sip-thumb img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
        transition: transform 0.25s ease;
      }
      .sip-thumb.sip-clickable:hover img { transform: scale(1.06); }
      .sip-thumb-art {
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 26px;
        user-select: none;
      }
      .sip-seq-badge {
        position: absolute;
        top: 4px;
        left: 4px;
        min-width: 20px;
        height: 20px;
        padding: 0 4px;
        border-radius: 6px;
        color: #ffffff;
        font-size: 10.5px;
        font-weight: 900;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 2px 5px rgba(0, 0, 0, 0.24);
        z-index: 2;
      }
      .sip-photo-more {
        position: absolute;
        bottom: 3px;
        right: 3px;
        background: rgba(15, 23, 42, 0.72);
        color: #ffffff;
        font-size: 9.5px;
        font-weight: 900;
        padding: 1px 5px;
        border-radius: 6px;
        z-index: 2;
      }
      .sip-auto-tag {
        position: absolute;
        top: 3px;
        right: 3px;
        background: rgba(15, 23, 42, 0.68);
        color: #fde047;
        font-size: 9px;
        font-weight: 900;
        padding: 1px 4px;
        border-radius: 5px;
        line-height: 1.2;
        z-index: 2;
      }
      @keyframes sipShimmer {
        0% { background-position: -200% 0; }
        100% { background-position: 200% 0; }
      }
      .sip-thumb-skel {
        width: 100%;
        height: 100%;
        background: linear-gradient(90deg, #e2e8f0 25%, #f8fafc 50%, #e2e8f0 75%);
        background-size: 200% 100%;
        animation: sipShimmer 1.3s infinite linear;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 22px;
      }

      /* 景點快編視窗：自動代表圖管理列 */
      .sip-auto-row {
        display: flex;
        align-items: center;
        gap: 10px;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 12px;
        padding: 8px 10px;
      }
      .sip-auto-mini-thumb {
        width: 50px;
        height: 50px;
        border-radius: 9px;
        overflow: hidden;
        border: 1.5px solid #cbd5e1;
        flex-shrink: 0;
        background: #e2e8f0;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        position: relative;
      }
      .sip-auto-mini-thumb img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }
      .sip-cover-active-tag {
        position: absolute;
        bottom: 3px;
        left: 3px;
        background: #f59e0b;
        color: #ffffff;
        font-size: 9px;
        font-weight: 900;
        padding: 1px 5px;
        border-radius: 5px;
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
      }

      /* ====================================================================
       * 🔒 專屬全螢幕滑動大圖燈箱（嚴格鎖定背景捲動 ＋ 頂部高對比顯眼關閉按鈕）
       * ==================================================================== */
      .sip-lb-backdrop {
        position: fixed;
        inset: 0;
        z-index: 820;
        background: rgba(2, 6, 23, 0.94);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        color: #ffffff;
        overscroll-behavior: contain;
        touch-action: none;
        user-select: none;
        -webkit-user-select: none;
        animation: sipSheetPop 0.18s ease-out forwards;
      }
      .sip-lb-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: max(12px, env(safe-area-inset-top)) 14px 10px;
        background: linear-gradient(180deg, rgba(2, 6, 23, 0.85) 0%, rgba(2, 6, 23, 0) 100%);
        flex-shrink: 0;
        z-index: 10;
      }
      .sip-lb-titles {
        min-width: 0;
        flex: 1;
      }
      .sip-lb-title {
        font-size: 15px;
        font-weight: 900;
        color: #ffffff;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .sip-lb-sub {
        font-size: 11.5px;
        font-weight: 700;
        color: #cbd5e1;
        margin-top: 2px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .sip-lb-close {
        height: 36px;
        padding: 0 14px;
        border-radius: 999px;
        border: 1.5px solid rgba(255, 255, 255, 0.36);
        background: rgba(255, 255, 255, 0.95);
        color: #0f172a;
        font-size: 13px;
        font-weight: 900;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        flex-shrink: 0;
        box-shadow: 0 4px 16px rgba(0, 0, 0, 0.35);
      }
      .sip-lb-close:hover { background: #ffffff; transform: scale(1.03); }

      .sip-lb-stage {
        position: relative;
        flex: 1;
        min-height: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 8px 12px;
        overflow: hidden;
        touch-action: none;
      }
      .sip-lb-img {
        max-width: 100%;
        max-height: 100%;
        object-fit: contain;
        border-radius: 14px;
        box-shadow: 0 20px 50px rgba(0, 0, 0, 0.55);
        touch-action: none;
        will-change: transform;
      }
      .sip-lb-arrow {
        position: absolute;
        top: 50%;
        transform: translateY(-50%);
        width: 42px;
        height: 42px;
        border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.28);
        background: rgba(15, 23, 42, 0.65);
        color: #ffffff;
        font-size: 26px;
        font-weight: 900;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 12;
      }
      .sip-lb-arrow:hover:not(:disabled) { background: rgba(15, 23, 42, 0.9); }
      .sip-lb-arrow:disabled { opacity: 0.22; cursor: not-allowed; }
      .sip-lb-prev { left: 10px; }
      .sip-lb-next { right: 10px; }

      .sip-lb-bottom {
        padding: 10px 14px max(16px, env(safe-area-inset-bottom));
        background: linear-gradient(0deg, rgba(2, 6, 23, 0.88) 0%, rgba(2, 6, 23, 0) 100%);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 9px;
        flex-shrink: 0;
        z-index: 10;
      }
      .sip-lb-dots {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .sip-lb-dot {
        height: 7px;
        width: 7px;
        border-radius: 999px;
        border: none;
        padding: 0;
        background: rgba(255, 255, 255, 0.35);
        cursor: pointer;
        transition: all 0.18s ease;
      }
      .sip-lb-dot.sip-active {
        width: 24px;
        background: #38bdf8;
      }
      .sip-lb-controls {
        display: flex;
        align-items: center;
        justify-content: center;
        flex-wrap: wrap;
        gap: 7px;
      }
      .sip-lb-pill {
        height: 32px;
        padding: 0 11px;
        border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.24);
        background: rgba(255, 255, 255, 0.14);
        color: #ffffff;
        font-size: 12px;
        font-weight: 900;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        white-space: nowrap;
      }
      .sip-lb-pill:hover { background: rgba(255, 255, 255, 0.26); }
      .sip-lb-pill.sip-star-on {
        background: #f59e0b;
        border-color: #fbbf24;
        color: #ffffff;
      }
      .sip-lb-pill.sip-star-act {
        background: rgba(250, 204, 21, 0.22);
        border-color: rgba(253, 224, 71, 0.65);
        color: #fef08a;
      }

      /* 右側資訊主欄 */
      .sip-spot-main {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: 4px;
      }
      .sip-spot-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
      }
      .sip-time-group {
        display: flex;
        align-items: center;
        gap: 5px;
        min-width: 0;
        flex-wrap: wrap;
      }
      .sip-time-text {
        font-size: 12.5px;
        font-weight: 900;
        white-space: nowrap;
      }
      @media (min-width: 640px) {
        .sip-time-text { font-size: 14px; }
      }
      .sip-stay-chip {
        background: #f1f5f9;
        color: #64748b;
        font-size: 10px;
        font-weight: 800;
        padding: 1px 6px;
        border-radius: 6px;
        white-space: nowrap;
      }

      /* 編輯操作小按鈕群 / 預覽導航按鈕 */
      .sip-spot-acts {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
      }
      .sip-move-btn {
        width: 24px;
        height: 24px;
        border: none;
        border-radius: 7px;
        background: #f1f5f9;
        color: #475569;
        font-size: 10.5px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .sip-move-btn:hover:not(:disabled) { background: #e2e8f0; }
      .sip-move-btn:disabled { opacity: 0.28; cursor: not-allowed; }

      .sip-edit-pill {
        height: 24px;
        padding: 0 8px;
        border-radius: 7px;
        border: 1px solid #bae6fd;
        background: #f0f9ff;
        color: #0369a1;
        font-size: 11px;
        font-weight: 900;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 3px;
        white-space: nowrap;
      }
      .sip-edit-pill:hover { background: #e0f2fe; }

      .sip-nav-circle {
        width: 29px;
        height: 29px;
        border-radius: 999px;
        background: #3b82f6;
        color: #ffffff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        text-decoration: none;
        box-shadow: 0 3px 8px rgba(59, 130, 246, 0.3);
        flex-shrink: 0;
        transition: transform 0.14s ease, background 0.14s ease;
      }
      .sip-nav-circle:hover { background: #2563eb; transform: scale(1.06); }
      .sip-nav-circle.sip-soft {
        background: #eff6ff;
        color: #3b82f6;
        border: 1px solid #bfdbfe;
        box-shadow: none;
      }

      /* 景點標題（刻意不用 h4，避免與 shopping-plugin.js MutationObserver 衝突重複注入） */
      .sip-spot-title {
        font-size: 15.5px;
        font-weight: 900;
        color: #0f172a;
        line-height: 1.3;
        word-break: break-word;
      }
      @media (min-width: 640px) {
        .sip-spot-title { font-size: 17px; }
      }
      .sip-spot-title.sip-imp { color: #e11d48; }
      .sip-spot-title.sip-tap { cursor: pointer; }
      .sip-spot-title.sip-tap:hover { color: #0284c7; }

      /* 精巧附件膠囊列 */
      .sip-pills-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px;
        margin-top: 2px;
      }
      .sip-pill {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        padding: 2px 7px;
        border-radius: 7px;
        border: 1px solid;
        font-size: 10.5px;
        font-weight: 800;
        line-height: 1.35;
        text-decoration: none;
        white-space: nowrap;
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .sip-pill-btn { cursor: pointer; }
      .sip-pill-btn:hover { filter: brightness(0.95); }
      .sip-pill-booked { background: #ecfdf5; border-color: #a7f3d0; color: #047857; }
      .sip-pill-hours { background: #fff7ed; border-color: #fed7aa; color: #c2410c; }
      .sip-pill-ticket { background: #fdf2f8; border-color: #fbcfe8; color: #be185d; }
      .sip-pill-memo { background: #f1f5f9; border-color: #cbd5e1; color: #334155; }
      .sip-pill-link { background: #eff6ff; border-color: #bfdbfe; color: #2563eb; }
      .sip-pill-shop {
        background: linear-gradient(135deg, #fdf2f8, #fce7f3);
        border-color: #f9a8d4;
        color: #be185d;
        border-radius: 999px;
        padding: 2px 9px;
        font-weight: 900;
        box-shadow: 0 2px 6px rgba(219, 39, 119, 0.14);
      }
      .sip-pill-shop.sip-done {
        background: linear-gradient(135deg, #ecfdf5, #d1fae5);
        border-color: #86efac;
        color: #047857;
      }

      /* 俐落細軌交通接軌列（精準 34px 高度，不空洞） */
      .sip-transit-row {
        position: relative;
        height: 34px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding-left: 34px;
        padding-right: 4px;
      }
      @media (min-width: 640px) {
        .sip-transit-row { padding-left: 40px; }
      }
      .sip-transit-rail {
        position: absolute;
        left: 43px;
        top: 0;
        bottom: 0;
        border-left: 2px dashed;
        pointer-events: none;
      }
      @media (min-width: 640px) {
        .sip-transit-rail { left: 53px; }
      }
      .sip-transit-pill {
        position: relative;
        z-index: 2;
        margin-left: 16px;
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 3px 10px;
        border-radius: 999px;
        border: 1.5px solid;
        font-size: 11px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
        box-shadow: 0 2px 6px rgba(15, 23, 42, 0.05);
        transition: transform 0.14s ease, box-shadow 0.14s ease;
      }
      .sip-transit-pill:hover {
        transform: translateY(-1px) scale(1.02);
        box-shadow: 0 4px 10px rgba(15, 23, 42, 0.1);
      }
      .sip-transit-dur {
        background: rgba(255, 255, 255, 0.92);
        padding: 0 6px;
        border-radius: 999px;
        font-size: 10.5px;
      }
      .sip-insert-btn {
        border: none;
        background: transparent;
        color: #94a3b8;
        font-size: 11px;
        font-weight: 800;
        padding: 3px 8px;
        border-radius: 999px;
        cursor: pointer;
        white-space: nowrap;
      }
      .sip-insert-btn:hover { background: #e0f2fe; color: #0369a1; }

      /* 底部新增行程鈕 */
      .sip-add-spot-btn {
        margin-top: 10px;
        width: 100%;
        padding: 10px 14px;
        border-radius: 15px;
        border: 2px dashed #7dd3fc;
        background: #f0f9ff;
        color: #0369a1;
        font-size: 13px;
        font-weight: 900;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        transition: background 0.14s ease;
      }
      .sip-add-spot-btn:hover { background: #e0f2fe; }

      /* 輕量化雨天備案專區 */
      .sip-backup-wrap {
        margin-top: 10px;
      }
      .sip-backup-toggle {
        width: 100%;
        border: 1px solid #fde68a;
        background: #fffbeb;
        color: #92400e;
        border-radius: 13px;
        padding: 8px 12px;
        font-size: 12px;
        font-weight: 900;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .sip-backup-toggle:hover { background: #fef3c7; }
      .sip-backup-count {
        background: #f59e0b;
        color: #ffffff;
        font-size: 10px;
        font-weight: 900;
        padding: 1px 7px;
        border-radius: 999px;
      }
      .sip-backup-list {
        margin-top: 6px;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .sip-backup-card {
        background: #ffffff;
        border: 1px solid #fde68a;
        border-radius: 13px;
        padding: 9px 11px;
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 8px;
      }
      .sip-backup-tag {
        display: inline-block;
        background: #fef3c7;
        color: #92400e;
        font-size: 10px;
        font-weight: 900;
        padding: 1px 7px;
        border-radius: 6px;
      }
      .sip-backup-title {
        font-size: 13.5px;
        font-weight: 900;
        color: #0f172a;
        margin-top: 3px;
        word-break: break-word;
      }
      .sip-backup-memo {
        font-size: 11.5px;
        font-weight: 700;
        color: #64748b;
        margin-top: 2px;
        word-break: break-word;
      }
      .sip-backup-acts {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
      }
      .sip-promote-btn {
        border: none;
        background: #f59e0b;
        color: #ffffff;
        border-radius: 8px;
        padding: 4px 8px;
        font-size: 11px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
      }
      .sip-promote-btn:hover { background: #d97706; }

      .sip-empty-day {
        background: #ffffff;
        border: 1.5px dashed #cbd5e1;
        border-radius: 16px;
        padding: 20px 14px;
        text-align: center;
        font-size: 12.5px;
        font-weight: 800;
        color: #94a3b8;
      }

      /* ====================================================================
       * 彈窗樣式：景點快編 / 交通快編 / 日系轉乘票卡 / 備案編輯 / 整天對調
       * z-index: 730（低於原生大圖放大鏡 z-[800]），全裝置穩穩垂直置中
       * ==================================================================== */
      .sip-backdrop {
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
      @keyframes sipSheetPop {
        from { opacity: 0; transform: translateY(8px) scale(0.95); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }
      .sip-modal {
        width: 100%;
        max-width: 480px;
        max-height: 88vh;
        background: #ffffff;
        border-radius: 24px;
        overflow: hidden;
        box-shadow: 0 24px 58px rgba(15, 23, 42, 0.36);
        display: flex;
        flex-direction: column;
        animation: sipSheetPop 0.2s cubic-bezier(0.22, 1, 0.36, 1) forwards;
      }
      .sip-modal-head {
        padding: 13px 16px;
        color: #ffffff;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-shrink: 0;
      }
      .sip-modal-title {
        margin: 0;
        font-size: 15.5px;
        font-weight: 900;
        line-height: 1.25;
      }
      .sip-modal-close {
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
      .sip-modal-close:hover { background: rgba(255, 255, 255, 0.34); }
      .sip-modal-body {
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
        gap: 11px;
      }
      .sip-modal-body > * { flex-shrink: 0; }
      .sip-modal-foot {
        padding: 11px 15px;
        background: #ffffff;
        border-top: 1px solid #e2e8f0;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-shrink: 0;
      }

      /* 表單卡片與輸入控制 */
      .sip-form-card {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 16px;
        padding: 12px;
        display: flex;
        flex-direction: column;
        gap: 9px;
      }
      .sip-field label {
        display: block;
        font-size: 11px;
        font-weight: 800;
        color: #64748b;
        margin-bottom: 4px;
      }
      .sip-input, .sip-select, .sip-textarea {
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
      .sip-input:focus, .sip-select:focus, .sip-textarea:focus {
        border-color: #0284c7;
      }
      .sip-textarea {
        resize: vertical;
        min-height: 62px;
        line-height: 1.45;
      }
      .sip-grid-2 {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }

      /* 分類圖示一鍵選 */
      .sip-cat-grid {
        display: grid;
        grid-template-columns: repeat(7, minmax(0, 1fr));
        gap: 4px;
      }
      .sip-cat-btn {
        border: 1.5px solid #e2e8f0;
        background: #f8fafc;
        border-radius: 11px;
        padding: 6px 2px;
        text-align: center;
        cursor: pointer;
        transition: all 0.14s ease;
      }
      .sip-cat-btn.sip-active {
        background: #f0f9ff;
        border-color: #0284c7;
        box-shadow: 0 0 0 2px rgba(2, 132, 199, 0.16);
      }

      /* 交通方式大圖示 5 欄格 */
      .sip-trmode-grid {
        display: grid;
        grid-template-columns: repeat(5, minmax(0, 1fr));
        gap: 6px;
      }
      .sip-trmode-btn {
        border: 1.5px solid #e2e8f0;
        background: #f8fafc;
        color: #475569;
        border-radius: 12px;
        padding: 7px 3px;
        text-align: center;
        cursor: pointer;
        transition: all 0.14s ease;
      }

      /* 時間快選膠囊 */
      .sip-preset-row {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
      }
      .sip-preset-pill {
        border: 1px solid #cbd5e1;
        background: #f8fafc;
        color: #475569;
        border-radius: 999px;
        padding: 4px 10px;
        font-size: 11.5px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
      }
      .sip-preset-pill.sip-active {
        background: #0f172a;
        border-color: #0f172a;
        color: #ffffff;
      }

      /* 圖片相簿管理列 */
      .sip-img-strip {
        display: flex;
        gap: 8px;
        overflow-x: auto;
        padding-bottom: 4px;
      }
      .sip-img-card {
        width: 78px;
        height: 78px;
        border-radius: 11px;
        overflow: hidden;
        position: relative;
        border: 1.5px solid #e2e8f0;
        flex-shrink: 0;
      }
      .sip-img-card img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        cursor: pointer;
      }
      .sip-img-del {
        position: absolute;
        top: 3px;
        right: 3px;
        width: 20px;
        height: 20px;
        border: none;
        border-radius: 999px;
        background: rgba(0, 0, 0, 0.68);
        color: #ffffff;
        font-size: 10px;
        cursor: pointer;
      }
      .sip-img-cover {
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
      .sip-upload-label {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        border: 1.5px dashed #7dd3fc;
        background: #f0f9ff;
        color: #0369a1;
        border-radius: 10px;
        padding: 6px 11px;
        font-size: 12px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
      }
      .sip-upload-label input { display: none; }

      /* 底部彈窗按鈕 */
      .sip-btn-save {
        border: none;
        background: linear-gradient(135deg, #0284c7, #2563eb);
        color: #ffffff;
        border-radius: 12px;
        padding: 9px 16px;
        font-size: 12.5px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
        box-shadow: 0 4px 12px rgba(37, 99, 235, 0.26);
      }
      .sip-btn-cancel {
        border: 1.5px solid #cbd5e1;
        background: #ffffff;
        color: #475569;
        border-radius: 12px;
        padding: 8px 13px;
        font-size: 12px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
      }
      .sip-btn-danger {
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
      .sip-btn-danger:hover { background: #ffe4e6; }

      /* 預覽模式：日系轉乘票卡樣式 */
      .sip-ticket-box {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 18px;
        padding: 14px;
      }
      .sip-ticket-end {
        display: flex;
        align-items: flex-start;
        gap: 10px;
      }
      .sip-ticket-dot {
        width: 12px;
        height: 12px;
        border-radius: 999px;
        flex-shrink: 0;
        margin-top: 4px;
        border: 2.5px solid #ffffff;
        box-shadow: 0 0 0 2px currentColor;
      }
      .sip-ticket-vrail {
        width: 4px;
        min-height: 36px;
        border-radius: 999px;
        margin-left: 4px;
        flex-shrink: 0;
      }
      .sip-step-list {
        position: relative;
        padding-left: 26px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .sip-step-list::before {
        content: "";
        position: absolute;
        left: 11px;
        top: 10px;
        bottom: 10px;
        width: 2px;
        background: #e2e8f0;
      }
      .sip-step-item {
        position: relative;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 11px;
        padding: 8px 10px;
        font-size: 12.5px;
        font-weight: 700;
        color: #1e293b;
        line-height: 1.45;
      }
      .sip-step-icon {
        position: absolute;
        left: -26px;
        top: 7px;
        width: 22px;
        height: 22px;
        border-radius: 999px;
        background: #ffffff;
        border: 2px solid;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 11px;
      }

      /* 底部輕提示 */
      .sip-toast {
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
      .sip-toast.sip-show {
        opacity: 1;
        transform: translateX(-50%) translateY(0);
      }

      @media print {
        #sip-compact-header, #sip-inline-stage, #sip-overlay-root { display: none !important; }
      }
    `;
    document.head.appendChild(style);
  }

  // ==========================================================================
  // 4. 建立獨立浮層容器（Toast ＋ 各項快編/票卡彈窗 ＋ 鎖定背景全螢幕燈箱）
  // ==========================================================================
  function ensureOverlayDom() {
    if (document.getElementById('sip-overlay-root')) return;
    overlayRootEl = document.createElement('div');
    overlayRootEl.id = 'sip-overlay-root';

    toastEl = document.createElement('div');
    toastEl.className = 'sip-toast';

    modalHostEl = document.createElement('div');
    modalHostEl.id = 'sip-modal-host';

    lightboxHostEl = document.createElement('div');
    lightboxHostEl.id = 'sip-lightbox-host';

    overlayRootEl.appendChild(toastEl);
    overlayRootEl.appendChild(modalHostEl);
    overlayRootEl.appendChild(lightboxHostEl);
    document.body.appendChild(overlayRootEl);

    modalHostEl.addEventListener('click', handleGlobalClick);
    modalHostEl.addEventListener('change', handleModalChange);
    modalHostEl.addEventListener('keydown', handleModalKeydown);

    lightboxHostEl.addEventListener('click', handleLightboxClick);
    lightboxHostEl.addEventListener('touchstart', handleLightboxTouchStart, { passive: false });
    lightboxHostEl.addEventListener('touchmove', handleLightboxTouchMove, { passive: false });
    lightboxHostEl.addEventListener('touchend', handleLightboxTouchEnd, { passive: true });
    lightboxHostEl.addEventListener('wheel', handleLightboxWheel, { passive: false });
    lightboxHostEl.addEventListener('mousedown', handleLightboxMouseDown);
    lightboxHostEl.addEventListener('mousemove', handleLightboxMouseMove);
    lightboxHostEl.addEventListener('mouseup', handleLightboxMouseUp);
    lightboxHostEl.addEventListener('mouseleave', handleLightboxMouseUp);
    lightboxHostEl.addEventListener('dblclick', handleLightboxDblClick);
  }

  function showToast(msg) {
    if (!toastEl) return;
    if (state.toastTimer) clearTimeout(state.toastTimer);
    toastEl.textContent = msg;
    toastEl.classList.add('sip-show');
    state.toastTimer = setTimeout(() => {
      toastEl.classList.remove('sip-show');
    }, 2200);
  }

  function lockScroll() {
    if (state.scrollLocked) return;
    state.scrollLocked = true;
    state.savedScrollY = window.scrollY || window.pageYOffset || 0;
    state.bodyPrevOverflow = document.body.style.overflow;
    state.htmlPrevOverflow = document.documentElement.style.overflow;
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
    if (state.activeModal || state.lightbox) return;
    state.scrollLocked = false;
    document.body.style.overflow = state.bodyPrevOverflow || '';
    document.documentElement.style.overflow = state.htmlPrevOverflow || '';
    document.body.style.position = '';
    document.body.style.top = '';
    document.body.style.left = '';
    document.body.style.right = '';
    document.body.style.width = '';
    window.scrollTo(0, state.savedScrollY || 0);
  }

  function closeModal() {
    if (!state.activeModal) return;
    state.activeModal = null;
    state.spotDraft = null;
    state.transitDraft = null;
    state.backupDraft = null;
    state.backupEditIdx = null;
    if (modalHostEl) modalHostEl.innerHTML = '';
    unlockScroll();
  }

  // ==========================================================================
  // 5. 定位原生【行程】區塊並掛載獨立舞台 #sip-inline-stage
  // ==========================================================================
  function findNativeItineraryView() {
    const appEl = document.getElementById('app');
    if (!appEl) return null;
    const container = appEl.querySelector('.max-w-5xl.pb-12');
    if (!container) return null;
    const children = Array.from(container.children);
    for (const child of children) {
      if (!child.id && child.classList && child.classList.contains('space-y-4')) {
        // 排除其他模組的 space-y-4（住宿/航班/行李/購物/花費/會話皆有 h2）
        const firstH2 = child.querySelector('h2');
        if (!firstH2) return child;
      }
    }
    return null;
  }

  function ensureInlineStage(nativeViewEl) {
    let stage = document.getElementById('sip-inline-stage');
    if (!stage) {
      stage = document.createElement('div');
      stage.id = 'sip-inline-stage';
      stage.addEventListener('click', handleGlobalClick);
      stage.addEventListener('input', handleStageColorInput);
      stage.addEventListener('change', handleStageColorChange);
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
        try { state.nativeViewEl.removeAttribute('data-sip-hidden'); } catch (e) {}
      }
      state.nativeViewEl = null;
    }
    const stage = document.getElementById('sip-inline-stage');
    if (stage) stage.remove();
    state.lastStageHtml = '';
  }

  // ==========================================================================
  // 5B. 上半部「方案 A」緊湊 Header 渲染引擎（全分頁生效，不破壞原版 Vue 節點）
  // ==========================================================================
  function findNativeHeaderInner() {
    if (state.nativeHeaderEl && state.nativeHeaderEl.isConnected) {
      return state.nativeHeaderEl;
    }
    const appEl = document.getElementById('app');
    if (!appEl) return null;
    const sticky = appEl.querySelector('.sticky.top-0');
    if (!sticky) return null;
    const candidates = sticky.querySelectorAll('.max-w-5xl');
    for (const box of candidates) {
      if (!box.closest('#sip-compact-header') && box.querySelector('h1')) {
        return box;
      }
    }
    return null;
  }

  function ensureCompactHeader(nativeHeaderEl) {
    let hdr = document.getElementById('sip-compact-header');
    if (!hdr) {
      hdr = document.createElement('div');
      hdr.id = 'sip-compact-header';
      hdr.addEventListener('click', handleHeaderClick);
      state.lastHeaderHtml = '';
    }
    if (nativeHeaderEl && nativeHeaderEl.parentElement && hdr.nextSibling !== nativeHeaderEl) {
      nativeHeaderEl.parentElement.insertBefore(hdr, nativeHeaderEl);
    }
    return hdr;
  }

  function cleanupCompactHeader() {
    document.body.classList.remove('sip-compact-trip');
    if (state.nativeHeaderEl) {
      if (state.nativeHeaderEl.isConnected) {
        try { state.nativeHeaderEl.removeAttribute('data-sip-hidden'); } catch (e) {}
      }
      state.nativeHeaderEl = null;
    }
    const hdr = document.getElementById('sip-compact-header');
    if (hdr) hdr.remove();
    state.lastHeaderHtml = '';
  }

  function formatCompactDateRange(start, end) {
    if (!start || !end) return '';
    const s = String(start).replace(/-/g, '/');
    const e = String(end).replace(/-/g, '/');
    const sParts = s.split('/');
    const eParts = e.split('/');
    if (sParts.length === 3 && eParts.length === 3 && sParts[0] === eParts[0]) {
      return `${s} ~ ${eParts[1]}/${eParts[2]}`;
    }
    return `${s} ~ ${e}`;
  }

  function handleHeaderClick(e) {
    const vm = state.vm;
    if (!vm) return;
    const el = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
    if (!el) return;
    const act = el.getAttribute('data-act');

    if (act === 'hdr-weather') {
      // 若已掛載 weather-plugin.js，由其捕獲監聽器接管；否則開啟原版天氣視窗
      if (!window.__SMART_WEATHER_PLUGIN_LOADED__) {
        vm.showWeatherModal = true;
      }
    } else if (act === 'hdr-companion') {
      vm.showCompanionModal = true;
    } else if (act === 'hdr-emergency') {
      vm.showEmergencyModal = true;
    } else if (act === 'hdr-tab') {
      const tab = el.getAttribute('data-tab');
      if (tab) {
        if (typeof vm.switchTab === 'function') vm.switchTab(tab);
        else vm.currentView = tab;
      }
    } else if (act === 'hdr-day') {
      const val = el.getAttribute('data-day');
      vm.activeDayTab = val === 'overview' ? 'overview' : Number(val);
    }
  }

  function renderCompactHeaderNow(retryCount = 0) {
    const vm = state.vm;
    if (!vm || vm.appState !== 'TRIP') {
      cleanupCompactHeader();
      return;
    }

    const nativeHeaderEl = findNativeHeaderInner();
    if (!nativeHeaderEl) {
      if (retryCount < 12) {
        requestAnimationFrame(() => renderCompactHeaderNow(retryCount + 1));
      }
      return;
    }
    state.nativeHeaderEl = nativeHeaderEl;

    // 編輯者暫時切換檢視原始行程版面時，一併還原原生上半部
    if (vm.isEditor && !state.proMode && vm.currentView === '行程') {
      document.body.classList.remove('sip-compact-trip');
      nativeHeaderEl.removeAttribute('data-sip-hidden');
      const oldHdr = document.getElementById('sip-compact-header');
      if (oldHdr) oldHdr.remove();
      state.lastHeaderHtml = '';
      return;
    }

    document.body.classList.add('sip-compact-trip');
    nativeHeaderEl.setAttribute('data-sip-hidden', '1');
    const hdr = ensureCompactHeader(nativeHeaderEl);

    const td = vm.tripData || {};
    const mods = td.modules || {};
    const dest = String(td.destination || '').trim();
    const daysCount = Array.isArray(td.itinerary) ? td.itinerary.length : 0;
    const dateRangeStr = formatCompactDateRange(td.startDate, td.endDate);

    // 天氣小膠囊（保留 title="點擊查看一周天氣" 與 weather-plugin.js 無縫連動）
    let weatherHtml = '';
    if (vm.currentWeather) {
      weatherHtml = `
        <button type="button" class="sip-hdr-weather" data-act="hdr-weather" title="點擊查看一周天氣">
          <span>${esc(vm.currentWeather.icon)}</span>
          <span class="sip-tnum">${esc(vm.currentWeather.temp)}°C</span>
        </button>
      `;
    } else if (vm.weatherLoading) {
      weatherHtml = `<span class="sip-hdr-weather sip-loading">🌤️ 讀取中...</span>`;
    } else if (window.__SMART_WEATHER_PLUGIN_LOADED__) {
      weatherHtml = `
        <button type="button" class="sip-hdr-weather" data-act="hdr-weather" title="點擊查看一周天氣">
          <span>🌤️</span><span>天氣</span>
        </button>
      `;
    }

    // 方案 A：將「👥 幾大幾小」與「🛂 緊急」移至第 1 列右側
    const showComp = mods.companions !== false && (Boolean(vm.companionSummaryText) || Boolean(vm.isEditor));
    const showSos = mods.emergency !== false;
    const compLabel = vm.companionSummaryText || (vm.isEditor ? '成員 +' : '');

    const rightChipsHtml = (showComp || showSos)
      ? `
        <div class="sip-hdr-right">
          ${showComp ? `
            <button type="button" class="sip-hdr-chip sip-hdr-comp" data-act="hdr-companion" title="查看或設定旅遊成員">
              <span>👥</span><span>${esc(compLabel)}</span>
            </button>
          ` : ''}
          ${showSos ? `
            <button type="button" class="sip-hdr-chip sip-hdr-sos" data-act="hdr-emergency" title="入境卡小抄與緊急聯絡資訊">
              <span>🛂</span><span><span class="sip-hdr-desk">入境 / </span>緊急</span>
            </button>
          ` : ''}
        </div>
      `
      : '';

    // 倒數徽章（精簡字數，確保手機與日期單行並排不擠壓）
    let cdHtml = '';
    if (vm.tripCountdownBadge && vm.tripCountdownBadge.text) {
      const rawCd = String(vm.tripCountdownBadge.text);
      const compactCd = rawCd.replace(/距離出發還有\s*(\d+)\s*天/, '倒數 $1 天');
      const clsStr = String(vm.tripCountdownBadge.class || '');
      const cdTone = clsStr.includes('emerald') ? 'sip-cd-live' : (clsStr.includes('amber') ? 'sip-cd-soon' : 'sip-cd-done');
      cdHtml = `<span class="sip-hdr-cd ${cdTone} sip-tnum">${esc(compactCd)}</span>`;
    }

    // 主分頁列
    const tabs = Array.isArray(vm.visibleTabs) ? vm.visibleTabs : [];
    const tabsHtml = tabs.map(tab => `
      <button type="button" class="sip-hdr-tab ${vm.currentView === tab ? 'sip-active' : ''}" data-act="hdr-tab" data-tab="${esc(tab)}">
        ${esc(tab)}
      </button>
    `).join('');

    // 總行程 / Day 1 / Day 2 切換列（僅於行程分頁顯示）
    const dayBarHtml = vm.currentView === '行程'
      ? `
        <div class="sip-hdr-days-bar">
          <div id="sip-hdr-days-scroll" class="sip-hdr-days-inner sip-no-scroll">
            <button type="button" class="sip-hdr-day-pill ${vm.activeDayTab === 'overview' ? 'sip-active' : ''}" data-act="hdr-day" data-day="overview">📋 總行程</button>
            ${(td.itinerary || []).map((_, idx) => `
              <button type="button" class="sip-hdr-day-pill ${vm.activeDayTab === idx ? 'sip-active' : ''}" data-act="hdr-day" data-day="${idx}">Day ${idx + 1}</button>
            `).join('')}
          </div>
        </div>
      `
      : '';

    const html = `
      <div class="sip-hdr-wrap">
        <div class="sip-hdr-row1">
          <div class="sip-hdr-left">
            <span class="sip-hdr-dest" title="${esc(dest)}">📍 ${esc(dest || '未設定目的地')}</span>
            ${weatherHtml}
          </div>
          ${rightChipsHtml}
        </div>
        <h1 class="sip-hdr-title">${esc(td.tripName || '未命名行程')}</h1>
        <div class="sip-hdr-sub sip-tnum">
          ${dateRangeStr ? `<span>📅 ${esc(dateRangeStr)} (${daysCount}天)</span>` : ''}
          ${cdHtml}
        </div>
        <div id="sip-hdr-tabs-scroll" class="sip-hdr-tabs sip-no-scroll">${tabsHtml}</div>
      </div>
      ${dayBarHtml}
    `;

    if (state.lastHeaderHtml === html) return;

    // 保留主分頁與 Day 列的橫向捲動位置，點選後面天數不會跳回最左側
    const prevTabsLeft = document.getElementById('sip-hdr-tabs-scroll')?.scrollLeft || 0;
    const prevDaysLeft = document.getElementById('sip-hdr-days-scroll')?.scrollLeft || 0;

    state.lastHeaderHtml = html;
    hdr.innerHTML = html;

    const newTabsEl = document.getElementById('sip-hdr-tabs-scroll');
    const newDaysEl = document.getElementById('sip-hdr-days-scroll');
    if (newTabsEl) newTabsEl.scrollLeft = prevTabsLeft;
    if (newDaysEl) newDaysEl.scrollLeft = prevDaysLeft;
  }

  // ==========================================================================
  // 6. 渲染單日區塊（三合一緊湊日頭卡 ＋ 精實時間軸 ＋ 輕量化雨天備案）
  // ==========================================================================
  function renderDayBlock(day, dayIdx, isSingleDayEdit, showSettingsBtn) {
    const vm = state.vm;
    const dayColor = day.themeColor || vm.tripData?.themeColor || '#0ea5e9';
    const items = Array.isArray(day.items) ? day.items : [];
    const transits = Array.isArray(day.transit) ? day.transit : [];
    const backups = Array.isArray(day.backups) ? day.backups : [];
    const totalDays = Array.isArray(vm.tripData?.itinerary) ? vm.tripData.itinerary.length : 0;

    const hotels = typeof vm.getHotelsForDay === 'function' ? vm.getHotelsForDay(dayIdx + 1) : [];
    const dayTrans = typeof vm.getTransportsForDay === 'function' ? vm.getTransportsForDay(dayIdx + 1) : [];
    const summaryItems = items.filter(i => i && i.inSummary);

    let totalTransitMin = 0;
    for (let i = 0; i < Math.max(0, items.length - 1); i++) {
      totalTransitMin += Math.max(0, parseInt(transits[i]?.duration, 10) || 0);
    }

    // 1. 🗂️ 三合一緊湊日頭卡
    let rightControlsHtml = '';
    if (isSingleDayEdit) {
      rightControlsHtml = `
        <div class="sip-day-ctrl">
          <label class="sip-color-label" title="切換當日專屬主題色">
            <span>🎨</span>
            <input type="color" data-day-color="${dayIdx}" value="${esc(dayColor)}" />
          </label>
          ${totalDays > 1 ? `
            <button type="button" class="sip-tiny-btn sip-blue" data-act="open-swap-day" data-day="${dayIdx}" title="與其他天數整天對調">⇄ 對調</button>
          ` : ''}
          ${showSettingsBtn ? `
            <button type="button" class="sip-tiny-btn" data-act="toggle-settings" title="版面選項">⚙️</button>
          ` : ''}
        </div>
      `;
    } else if (vm.isEditor && vm.activeDayTab === 'overview') {
      rightControlsHtml = `
        <div class="sip-day-ctrl">
          <span class="sip-day-stat sip-tnum">${items.length}站${totalTransitMin > 0 ? ` · ${formatDur(totalTransitMin)}` : ''}</span>
          <button type="button" class="sip-tiny-btn sip-blue" data-act="jump-edit-day" data-day="${dayIdx}">✏️ 編輯</button>
        </div>
      `;
    } else {
      rightControlsHtml = `<span class="sip-day-stat sip-tnum">${items.length}站${totalTransitMin > 0 ? ` · 移動${formatDur(totalTransitMin)}` : ''}</span>`;
    }

    const metaChipsHtml = (hotels.length > 0 || dayTrans.length > 0)
      ? `
        <div class="sip-day-meta-strip sip-no-scroll">
          ${hotels.map(h => `
            <button type="button" class="sip-meta-chip sip-meta-hotel" data-act="goto-tab" data-tab="住宿" title="點擊前往【住宿】查看詳細資訊">
              <span>🏨</span><span>${esc(h.name || '未填寫飯店')}</span>
            </button>
          `).join('')}
          ${dayTrans.map(tr => `
            <button type="button" class="sip-meta-chip sip-meta-trans" data-act="goto-tab" data-tab="交通" title="點擊前往【交通】查看票券">
              <span>${esc(tr.type ? tr.type.split(' ')[0] : '🎫')}</span><span>${esc(tr.name || '未命名票券')}</span>
            </button>
          `).join('')}
        </div>
      `
      : '';

    const summaryLine = summaryItems
      .map(i => `${i.category && i.category !== '🔵' ? i.category : '📍'}${i.activity || '未命名行程'}`)
      .join(' ➔ ');
    const summaryHtml = summaryItems.length > 0
      ? `
        <button type="button" class="sip-summary-btn" data-act="toggle-summary" data-day="${dayIdx}">
          <div class="sip-summary-left">
            <span class="sip-summary-tag">💡 本日</span>
            <span class="sip-summary-text ${day.showSummary ? '' : 'sip-one-line'}">${esc(summaryLine)}</span>
          </div>
          <span class="sip-summary-arrow ${day.showSummary ? 'sip-rot' : ''}">▼</span>
        </button>
      `
      : '';

    const heroHtml = `
      <div class="sip-day-hero" data-day-hero="${dayIdx}">
        <div class="sip-day-stripe" style="background:${esc(dayColor)};"></div>
        <div class="sip-day-hero-inner">
          <div class="sip-day-row1">
            <div class="sip-day-title-wrap">
              <span class="sip-day-badge" style="background:${esc(dayColor)};">Day ${dayIdx + 1}</span>
              <span class="sip-day-date sip-tnum">${esc(day.dateStr || '')}</span>
            </div>
            ${rightControlsHtml}
          </div>
          ${metaChipsHtml}
          ${summaryHtml}
        </div>
      </div>
    `;

    // 2. 📍 精實時間軸卡片
    let itemsHtml = '';
    if (items.length === 0) {
      itemsHtml = `<div class="sip-empty-day">${isSingleDayEdit ? '尚未安排當日行程，點下方「➕ 新增行程」開始規劃吧！' : '當日尚未安排行程'}</div>`;
    } else {
      itemsHtml = items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        const cat = item.category || '🔵';
        const catDisplay = cat === '🔵' ? '📍' : cat;
        const stayMins = calcStayFromItem(item);
        const timeRange = `${item.startTime || '--:--'}${item.endTime && item.endTime !== item.startTime ? ' - ' + item.endTime : ''}`;
        const artBg = CATEGORY_ART_BG[cat] || CATEGORY_ART_BG['🔵'];

        // 觸發背景免費自動抓代表圖（有快取則零請求）並計算模式 B 封面與相簿
        ensureSpotAutoImage(item.activity, Boolean(item.autoImgDisabled));
        const gallery = getSpotGalleryData(item);

        // 左側縮圖（模式 B：預設代表圖封面，按過自傳照 ⭐ 則以自傳照為封面，點擊開啟鎖背景左右滑動燈箱）
        let thumbHtml = '';
        if (gallery.cover) {
          const objPos = gallery.cover.isAuto ? 'center' : (item.focus || 'center');
          thumbHtml = `
            <div class="sip-thumb sip-clickable" data-act="open-img" data-day="${dayIdx}" data-idx="${idx}" title="點擊放大並左右滑動看全部照片">
              <img src="${esc(gallery.cover.url)}" style="object-position:${esc(objPos)};"
                   onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='flex';" alt="" />
              <div class="sip-thumb-art" style="display:none;background:${artBg};">${catDisplay}</div>
              <span class="sip-seq-badge" style="background:${esc(dayColor)};">${idx + 1}</span>
              ${gallery.cover.isAuto ? `<span class="sip-auto-tag" title="依景點自動抓取的代表圖">✨</span>` : ''}
              ${gallery.slides.length > 1 ? `<span class="sip-photo-more">📷 ${gallery.slides.length}</span>` : ''}
            </div>
          `;
        } else if (gallery.isLoading) {
          thumbHtml = `
            <div class="sip-thumb ${isSingleDayEdit ? 'sip-clickable' : ''}" ${isSingleDayEdit ? `data-act="open-spot-edit" data-day="${dayIdx}" data-idx="${idx}"` : ''}>
              <div class="sip-thumb-skel">${catDisplay}</div>
              <span class="sip-seq-badge" style="background:${esc(dayColor)};">${idx + 1}</span>
            </div>
          `;
        } else {
          thumbHtml = `
            <div class="sip-thumb ${isSingleDayEdit ? 'sip-clickable' : ''}" ${isSingleDayEdit ? `data-act="open-spot-edit" data-day="${dayIdx}" data-idx="${idx}"` : ''}>
              <div class="sip-thumb-art" style="background:${artBg};">${catDisplay}</div>
              <span class="sip-seq-badge" style="background:${esc(dayColor)};">${idx + 1}</span>
            </div>
          `;
        }

        // 右上角控制按鈕（編輯模式：上下移動＋編輯；預覽模式：地圖導航）
        let spotRightHtml = '';
        if (isSingleDayEdit) {
          spotRightHtml = `
            <div class="sip-spot-acts">
              <button type="button" class="sip-move-btn" data-act="move-up" data-day="${dayIdx}" data-idx="${idx}" ${idx === 0 ? 'disabled' : ''} title="上移">⬆️</button>
              <button type="button" class="sip-move-btn" data-act="move-down" data-day="${dayIdx}" data-idx="${idx}" ${isLast ? 'disabled' : ''} title="下移">⬇️</button>
              <button type="button" class="sip-edit-pill" data-act="open-spot-edit" data-day="${dayIdx}" data-idx="${idx}">✏️ 編輯</button>
            </div>
          `;
        } else {
          const explicitMap = item.map && item.map !== false ? String(item.map).trim() : '';
          const fallbackMap = !explicitMap && item.activity ? buildMapsSearchUrl(item.activity, vm.tripData?.destination) : '';
          if (explicitMap) {
            spotRightHtml = `
              <a href="${esc(explicitMap)}" target="_blank" rel="noopener noreferrer" class="sip-nav-circle" title="開啟 Google Maps 導航">
                <svg viewBox="0 0 24 24" fill="currentColor" style="width:14px;height:14px;margin-left:-1px;margin-top:1px;"><polygon points="3 11 22 2 13 21 11 13 3 11"></polygon></svg>
              </a>
            `;
          } else if (fallbackMap) {
            spotRightHtml = `
              <a href="${esc(fallbackMap)}" target="_blank" rel="noopener noreferrer" class="sip-nav-circle sip-soft" title="在 Google Maps 搜尋此地點">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" style="width:14px;height:14px;margin-left:-1px;margin-top:1px;"><polygon points="3 11 22 2 13 21 11 13 3 11"></polygon></svg>
              </a>
            `;
          }
        }

        // 精巧資訊膠囊列（包含與 shopping-plugin.js 無縫連動的「🛍️ 本站必買」）
        const pills = [];
        if (item.bookedInfo && item.bookedInfo !== false) {
          pills.push(`<span class="sip-pill sip-pill-booked">✅ ${esc(item.bookedInfo)}</span>`);
        }
        if (item.operatingHours && item.operatingHours !== false) {
          pills.push(`<span class="sip-pill sip-pill-hours">⏰ ${esc(item.operatingHours)}</span>`);
        }
        if (Array.isArray(item.tickets) && item.tickets.length > 0) {
          item.tickets.forEach(tk => {
            if (tk && (tk.type || tk.price)) {
              pills.push(`<span class="sip-pill sip-pill-ticket">🎟️ ${esc(tk.type || '票價')}${tk.price ? ` $${esc(tk.price)}` : ''}</span>`);
            }
          });
        }
        if (item.memo && item.memo !== false) {
          pills.push(`<button type="button" class="sip-pill sip-pill-memo sip-pill-btn" data-act="open-memo" data-day="${dayIdx}" data-idx="${idx}">📝 筆記</button>`);
        }
        if (item.link && item.link !== false) {
          pills.push(`<a href="${esc(item.link)}" target="_blank" rel="noopener noreferrer" class="sip-pill sip-pill-link sip-pill-btn">🔗 連結</a>`);
        }

        const shopMatch = getShoppingMatchInfo(item.activity);
        if (shopMatch) {
          const shopLbl = shopMatch.allDone
            ? `✅ 本站已買齊 (${shopMatch.total}/${shopMatch.total})`
            : `🛍️ 本站必買 (${shopMatch.unchecked})`;
          pills.push(`
            <button type="button" class="sip-pill sip-pill-shop sip-pill-btn ${shopMatch.allDone ? 'sip-done' : ''}"
                    data-act="open-haul" data-activity="${esc(item.activity)}">
              ${esc(shopLbl)}
            </button>
          `);
        }

        // 交通接軌列
        let transitRowHtml = '';
        if (!isLast) {
          const tr = transits[idx] || { method: '地鐵/捷運', duration: 0, steps: [] };
          const meta = getTransitMeta(tr.method, tr.customMethod);
          const stepCount = Array.isArray(tr.steps) ? tr.steps.filter(s => s && s.text).length : 0;

          transitRowHtml = `
            <div class="sip-transit-row">
              <div class="sip-transit-rail" style="border-left-color:${meta.border};"></div>
              <button type="button" class="sip-transit-pill"
                      data-act="${isSingleDayEdit ? 'open-transit-edit' : 'open-transit-view'}"
                      data-day="${dayIdx}" data-idx="${idx}"
                      style="background:${meta.bg};border-color:${meta.border};color:${meta.color};">
                <span>${meta.icon}</span>
                <span>${esc(meta.label)}</span>
                <span class="sip-transit-dur sip-tnum">${esc(formatDur(tr.duration))}</span>
                ${stepCount > 0 ? `<span style="opacity:0.85;">· ${stepCount}步驟</span>` : ''}
                <span style="opacity:0.75;">${isSingleDayEdit ? '✏️' : '▸'}</span>
              </button>
              ${isSingleDayEdit ? `
                <button type="button" class="sip-insert-btn" data-act="insert-after" data-day="${dayIdx}" data-idx="${idx}">＋ 插入一站</button>
              ` : ''}
            </div>
          `;
        }

        return `
          <div>
            <div class="sip-spot-card ${isSingleDayEdit ? 'sip-editable' : ''}">
              ${thumbHtml}
              <div class="sip-spot-main">
                <div class="sip-spot-top">
                  <div class="sip-time-group">
                    <span style="font-size:12px;line-height:1;">${catDisplay}</span>
                    <span class="sip-time-text sip-tnum" style="color:${esc(dayColor)};">${esc(timeRange)}</span>
                    ${stayMins > 0 ? `<span class="sip-stay-chip sip-tnum">${esc(formatDur(stayMins))}</span>` : ''}
                  </div>
                  ${spotRightHtml}
                </div>

                <div class="sip-spot-title ${item.isImportant ? 'sip-imp' : ''} ${isSingleDayEdit ? 'sip-tap' : ''}"
                     ${isSingleDayEdit ? `data-act="open-spot-edit" data-day="${dayIdx}" data-idx="${idx}"` : ''}>
                  ${item.isImportant ? '<span style="font-size:12px;margin-right:2px;">⭐</span>' : ''}${esc(item.activity || '未命名行程')}
                </div>

                ${pills.length > 0 ? `<div class="sip-pills-row">${pills.join('')}</div>` : ''}
              </div>
            </div>
            ${transitRowHtml}
          </div>
        `;
      }).join('');
    }

    // 3. 編輯模式底部「➕ 新增行程」鈕
    const addSpotHtml = isSingleDayEdit
      ? `<button type="button" class="sip-add-spot-btn" data-act="add-spot" data-day="${dayIdx}"><span>➕</span><span>新增行程（開啟快編視窗）</span></button>`
      : '';

    // 4. 輕量化雨天備案專區（預覽有資料才顯示；編輯隨時可展開管理）
    let backupsHtml = '';
    if (backups.length > 0 || isSingleDayEdit) {
      const showB = Boolean(day.showBackups);
      backupsHtml = `
        <div class="sip-backup-wrap">
          <button type="button" class="sip-backup-toggle" data-act="toggle-backups" data-day="${dayIdx}">
            <span style="display:flex;align-items:center;gap:6px;">
              <span>☔</span>
              <span>當日雨天備案 ＆ 口袋名單</span>
              <span class="sip-backup-count">${backups.length}</span>
            </span>
            <span style="font-size:11px;">${showB ? '▲ 收合' : '▼ 展開'}</span>
          </button>

          ${showB ? `
            <div class="sip-backup-list">
              ${backups.length === 0 ? `<div class="sip-empty-day" style="padding:12px;">尚無雨天備案或候補餐廳</div>` : backups.map((bk, bIdx) => `
                <div class="sip-backup-card">
                  <div style="flex:1;min-width:0;">
                    <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                      <span class="sip-backup-tag">${esc(bk.tag || '☔ 雨天備案')}</span>
                      ${bk.link ? `<a href="${esc(bk.link)}" target="_blank" rel="noopener noreferrer" class="sip-pill sip-pill-link" style="padding:1px 6px;">🔗 介紹</a>` : ''}
                    </div>
                    <div class="sip-backup-title">${esc(bk.title || '未命名候補點')}</div>
                    ${bk.memo ? `<div class="sip-backup-memo">${esc(bk.memo)}</div>` : ''}
                  </div>
                  <div class="sip-backup-acts">
                    ${bk.map ? `
                      <a href="${esc(bk.map)}" target="_blank" rel="noopener noreferrer" class="sip-nav-circle" style="width:27px;height:27px;" title="開啟地圖導航">
                        <svg viewBox="0 0 24 24" fill="currentColor" style="width:12px;height:12px;margin-left:-1px;"><polygon points="3 11 22 2 13 21 11 13 3 11"></polygon></svg>
                      </a>
                    ` : ''}
                    ${isSingleDayEdit ? `
                      <button type="button" class="sip-promote-btn" data-act="promote-backup" data-day="${dayIdx}" data-bidx="${bIdx}" title="轉入當日正式時間軸">⬆️ 轉入</button>
                      <button type="button" class="sip-move-btn" data-act="open-backup-edit" data-day="${dayIdx}" data-bidx="${bIdx}" title="編輯備案">✏️</button>
                      <button type="button" class="sip-move-btn" data-act="delete-backup" data-day="${dayIdx}" data-bidx="${bIdx}" title="刪除備案">✕</button>
                    ` : ''}
                  </div>
                </div>
              `).join('')}

              ${isSingleDayEdit ? `
                <button type="button" class="sip-add-spot-btn" style="margin-top:2px;border-color:#fcd34d;background:#fffbeb;color:#b45309;padding:8px;"
                        data-act="open-backup-add" data-day="${dayIdx}">
                  ＋ 新增雨天備案 / 候補口袋名單
                </button>
              ` : ''}
            </div>
          ` : ''}
        </div>
      `;
    }

    return `
      <div class="sip-day-section">
        ${heroHtml}
        <div>${itemsHtml}</div>
        ${addSpotHtml}
        ${backupsHtml}
      </div>
    `;
  }

  // ==========================================================================
  // 7. 渲染主舞台（零閃爍同步替換原生行程區塊）
  // ==========================================================================
  function renderItineraryStageNow(retryCount = 0) {
    const vm = state.vm;
    if (!vm || vm.appState !== 'TRIP' || vm.currentView !== '行程') {
      cleanupInlineStage();
      return;
    }

    const nativeViewEl = findNativeItineraryView();
    if (!nativeViewEl) {
      if (retryCount < 12) {
        requestAnimationFrame(() => renderItineraryStageNow(retryCount + 1));
      }
      return;
    }
    state.nativeViewEl = nativeViewEl;
    const stage = ensureInlineStage(nativeViewEl);

    // 預覽與親友分享連結：一律強制新版緊湊版面，絕不出現原始版面切換鈕
    const effectiveProMode = vm.isEditor ? state.proMode : true;

    if (vm.isEditor && !effectiveProMode) {
      nativeViewEl.removeAttribute('data-sip-hidden');
      setStageHtml(stage, `
        <div class="sip-mode-banner">
          <div class="sip-mode-banner-text">📋 目前暫時顯示原始行程版面（預覽與分享連結一律呈現優化新版）</div>
          <button type="button" class="sip-mode-banner-btn" data-act="mode-pro">✨ 返回優化新版</button>
        </div>
      `);
      return;
    }

    nativeViewEl.setAttribute('data-sip-hidden', '1');

    const itinerary = Array.isArray(vm.tripData?.itinerary) ? vm.tripData.itinerary : [];
    if (itinerary.length === 0) {
      setStageHtml(stage, `<div class="sip-empty-day">尚未建立行程天數，請點上方「⚙️ 設定」設定旅遊日期。</div>`);
      return;
    }

    const settingsPanelHtml = (vm.isEditor && state.settingsOpen)
      ? `
        <div class="sip-settings-panel">
          <span style="font-size:11.5px;font-weight:700;color:#64748b;">預覽與親友分享連結一律呈現優化緊湊版面</span>
          <button type="button" class="sip-raw-link" data-act="mode-raw">暫時檢視原始版面</button>
        </div>
      `
      : '';

    const activeTab = vm.activeDayTab;
    let bodyHtml = '';

    if (activeTab === 'overview') {
      bodyHtml = `<div class="sip-days-stack">${itinerary.map((d, idx) => renderDayBlock(d, idx, false, false)).join('')}</div>`;
    } else {
      const idx = Math.min(Math.max(0, Number(activeTab) || 0), itinerary.length - 1);
      const day = itinerary[idx];
      const isSingleDayEdit = Boolean(vm.isEditor);
      bodyHtml = renderDayBlock(day, idx, isSingleDayEdit, isSingleDayEdit);
    }

    setStageHtml(stage, `${settingsPanelHtml}${bodyHtml}`);
  }

  function scheduleRender(immediate = false) {
    if (immediate) {
      state.microQueued = false;
      renderCompactHeaderNow(0);
      renderItineraryStageNow(0);
      return;
    }
    if (state.microQueued) return;
    state.microQueued = true;
    Promise.resolve().then(() => {
      state.microQueued = false;
      renderCompactHeaderNow(0);
      renderItineraryStageNow(0);
    });
  }

  // ==========================================================================
  // 8. 彈窗 1：✏️ 全新「景點快編視窗」（取代所有分散輸入框與齒輪選單）
  // ==========================================================================
  function openSpotEditModal(dayIdx, itemIdx) {
    const vm = state.vm;
    const item = vm?.tripData?.itinerary?.[dayIdx]?.items?.[itemIdx];
    if (!vm?.isEditor || !item) return;

    lockScroll();
    state.activeModal = 'spot-edit';
    state.modalDayIdx = dayIdx;
    state.modalItemIdx = itemIdx;
    state.spotDraft = {
      activity: item.activity || '',
      category: item.category || '🔵',
      origStartTime: item.startTime || '09:00',
      startTime: item.startTime || '09:00',
      stay: calcStayFromItem(item),
      isImportant: Boolean(item.isImportant),
      inSummary: Boolean(item.inSummary),
      bookedInfo: item.bookedInfo && item.bookedInfo !== false ? String(item.bookedInfo) : '',
      operatingHours: item.operatingHours && item.operatingHours !== false ? String(item.operatingHours) : '',
      map: item.map && item.map !== false ? String(item.map) : '',
      link: item.link && item.link !== false ? String(item.link) : '',
      memo: item.memo && item.memo !== false ? String(item.memo) : '',
      tickets: Array.isArray(item.tickets)
        ? item.tickets.map(t => ({ id: t.id || genId('tk_'), type: t.type || '', price: t.price || '' }))
        : [],
      images: Array.isArray(item.images) ? [...item.images] : [],
      focus: item.focus || 'center',
      preferUserCover: Boolean(item.preferUserCover),
      autoImgDisabled: Boolean(item.autoImgDisabled),
      autoImgIdx: Number(item.autoImgIdx) || 0,
      autoImgUrl: item.autoImgUrl || '',
      origActivity: item.activity || '',
      tempImageUrl: '',
      moveTargetDay: dayIdx
    };
    ensureSpotAutoImage(state.spotDraft.activity, state.spotDraft.autoImgDisabled);
    renderSpotEditModal();
  }

  function buildSpotAutoBoxHtml(d) {
    if (!d) return '';
    const gal = getSpotGalleryData(d);
    const autoSlide = gal.autoSlide;
    const isAutoCover = Boolean(autoSlide && !gal.preferUser);
    const canCycle = gal.autoCandidates.length > 1;

    if (d.autoImgDisabled) {
      return `
        <div class="sip-auto-row" style="justify-content:space-between;">
          <span style="font-size:11.5px;font-weight:800;color:#64748b;">🚫 此站已關閉自動抓取代表圖</span>
          <button type="button" class="sip-tiny-btn sip-blue" data-act="toggle-draft-auto">✨ 重新開啟</button>
        </div>
      `;
    }

    return `
      <div class="sip-auto-row">
        <div class="sip-auto-mini-thumb" ${autoSlide ? 'data-act="zoom-draft-auto"' : ''} title="${autoSlide ? '點擊預覽代表圖' : ''}">
          ${autoSlide
            ? `<img src="${esc(autoSlide.url)}" alt="" />${isAutoCover ? '<span class="sip-cover-active-tag" style="font-size:8px;padding:0 3px;">★首圖</span>' : ''}`
            : `<span style="font-size:18px;">${gal.isLoading ? '⏳' : '✨'}</span>`}
        </div>
        <div style="flex:1;min-width:0;">
          <div style="font-size:11.5px;font-weight:900;color:#0f172a;">
            ${autoSlide ? (isAutoCover ? '✨ 自動代表圖（目前首圖）' : '✨ 自動代表圖（點入可滑動看）') : (gal.isLoading ? '⏳ 正在搜尋景點代表圖...' : '✨ 尚未抓到此站代表圖')}
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px;">
            ${(autoSlide && !isAutoCover) ? `<button type="button" class="sip-tiny-btn" style="height:23px;background:#fef3c7;border-color:#fcd34d;color:#b45309;" data-act="cover-draft-auto">⭐ 設為首圖</button>` : ''}
            ${canCycle ? `<button type="button" class="sip-tiny-btn sip-blue" style="height:23px;" data-act="cycle-draft-auto">🔄 換一張 (${(d.autoImgIdx % gal.autoCandidates.length) + 1}/${gal.autoCandidates.length})</button>` : ''}
            <button type="button" class="sip-tiny-btn" style="height:23px;" data-act="toggle-draft-auto">🚫 停用</button>
          </div>
        </div>
      </div>
    `;
  }

  function updateSpotAutoBoxInModal() {
    const host = document.getElementById('sip-draft-auto-host');
    if (host && state.spotDraft) {
      host.innerHTML = buildSpotAutoBoxHtml(state.spotDraft);
    }
  }

  function syncSpotInputsToDraft() {
    const d = state.spotDraft;
    if (!d) return;
    const val = (id) => {
      const el = document.getElementById(id);
      return el ? el.value : null;
    };
    const chk = (id) => {
      const el = document.getElementById(id);
      return el ? el.checked : null;
    };

    const name = val('sip-f-name');
    if (name !== null) d.activity = name;
    const st = val('sip-f-start');
    if (st !== null) d.startTime = st;
    const stay = val('sip-f-stay');
    if (stay !== null) d.stay = Math.max(0, parseInt(stay, 10) || 0);
    const imp = chk('sip-f-imp');
    if (imp !== null) d.isImportant = imp;
    const sum = chk('sip-f-sum');
    if (sum !== null) d.inSummary = sum;
    const bk = val('sip-f-booked');
    if (bk !== null) d.bookedInfo = bk;
    const hr = val('sip-f-hours');
    if (hr !== null) d.operatingHours = hr;
    const mp = val('sip-f-map');
    if (mp !== null) d.map = mp;
    const lk = val('sip-f-link');
    if (lk !== null) d.link = lk;
    const mm = val('sip-f-memo');
    if (mm !== null) d.memo = mm;
    const tu = val('sip-f-imgurl');
    if (tu !== null) d.tempImageUrl = tu;
    const mv = val('sip-f-moveday');
    if (mv !== null) d.moveTargetDay = Number(mv);

    document.querySelectorAll('[data-tk-type]').forEach(el => {
      const i = Number(el.getAttribute('data-tk-type'));
      if (d.tickets[i]) d.tickets[i].type = el.value;
    });
    document.querySelectorAll('[data-tk-price]').forEach(el => {
      const i = Number(el.getAttribute('data-tk-price'));
      if (d.tickets[i]) d.tickets[i].price = el.value;
    });
  }

  function renderSpotEditModal() {
    if (!modalHostEl || state.activeModal !== 'spot-edit' || !state.spotDraft) return;
    const vm = state.vm;
    const d = state.spotDraft;
    const dayIdx = state.modalDayIdx;
    const itemIdx = state.modalItemIdx;
    const day = vm.tripData?.itinerary?.[dayIdx];
    const dayColor = day?.themeColor || vm.tripData?.themeColor || '#0ea5e9';
    const itinerary = vm.tripData?.itinerary || [];
    const stayPresets = [0, 30, 45, 60, 90, 120, 180];

    const focusBtns = [
      { pos: 'left center', lbl: '⬅️' },
      { pos: 'center top', lbl: '⬆️' },
      { pos: 'center', lbl: '⏺️' },
      { pos: 'center bottom', lbl: '⬇️' },
      { pos: 'right center', lbl: '➡️' }
    ];

    modalHostEl.innerHTML = `
      <div class="sip-backdrop" data-act="close-backdrop">
        <div class="sip-modal">
          <div class="sip-modal-head" style="background:${esc(dayColor)};">
            <h3 class="sip-modal-title">✏️ 編輯 Day ${dayIdx + 1} · 第 ${itemIdx + 1} 站</h3>
            <button type="button" class="sip-modal-close" data-act="close-modal">✕</button>
          </div>

          <div class="sip-modal-body">
            <!-- 基本名稱與分類 -->
            <div class="sip-form-card">
              <div class="sip-field">
                <label>景點 / 餐廳 / 活動名稱</label>
                <input id="sip-f-name" type="text" class="sip-input" value="${esc(d.activity)}" placeholder="輸入行程名稱..." />
              </div>
              <div class="sip-field">
                <label>分類圖示（一點即選）</label>
                <div class="sip-cat-grid">
                  ${CATEGORIES.map(c => `
                    <button type="button" class="sip-cat-btn ${d.category === c.val ? 'sip-active' : ''}" data-act="pick-cat" data-val="${esc(c.val)}">
                      <div style="font-size:17px;line-height:1;">${c.val}</div>
                      <div style="font-size:9.5px;font-weight:800;color:#475569;margin-top:3px;">${c.label}</div>
                    </button>
                  `).join('')}
                </div>
              </div>
            </div>

            <!-- 時間與停留快選 -->
            <div class="sip-form-card">
              <div class="sip-grid-2">
                <div class="sip-field">
                  <label>開始時間</label>
                  <input id="sip-f-start" type="time" class="sip-input sip-tnum" style="text-align:center;" value="${esc(d.startTime)}" />
                </div>
                <div class="sip-field">
                  <label>停留時間（分鐘）</label>
                  <input id="sip-f-stay" type="number" min="0" step="5" class="sip-input sip-tnum" style="text-align:center;" value="${d.stay}" />
                </div>
              </div>

              <div class="sip-preset-row">
                ${stayPresets.map(m => `
                  <button type="button" class="sip-preset-pill ${Number(d.stay) === m ? 'sip-active' : ''}" data-act="pick-stay" data-val="${m}">
                    ${m === 0 ? '不停留' : formatDur(m)}
                  </button>
                `).join('')}
              </div>

              <div style="display:flex;flex-wrap:wrap;gap:14px;padding-top:6px;border-top:1px solid #f1f5f9;">
                <label style="display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:900;color:#e11d48;cursor:pointer;">
                  <input id="sip-f-imp" type="checkbox" ${d.isImportant ? 'checked' : ''} style="width:15px;height:15px;accent-color:#e11d48;" />
                  <span>⭐ 重要紅字標記</span>
                </label>
                <label style="display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:900;color:#0369a1;cursor:pointer;">
                  <input id="sip-f-sum" type="checkbox" ${d.inSummary ? 'checked' : ''} style="width:15px;height:15px;accent-color:#0284c7;" />
                  <span>📌 加入本日摘要</span>
                </label>
              </div>
            </div>

            <!-- 附件資訊一頁整理 -->
            <div class="sip-form-card">
              <div class="sip-grid-2">
                <div class="sip-field">
                  <label>✅ 已預定備註</label>
                  <input id="sip-f-booked" type="text" class="sip-input" value="${esc(d.bookedInfo)}" placeholder="例：18:00 4位 / Klook" />
                </div>
                <div class="sip-field">
                  <label>⏰ 營業時間</label>
                  <input id="sip-f-hours" type="text" class="sip-input" value="${esc(d.operatingHours)}" placeholder="例：09:00-18:00" />
                </div>
              </div>
              <div class="sip-grid-2">
                <div class="sip-field">
                  <label>📍 Google Maps 網址</label>
                  <input id="sip-f-map" type="text" class="sip-input" value="${esc(d.map)}" placeholder="貼上地圖連結..." />
                </div>
                <div class="sip-field">
                  <label>🔗 官網 / 食記連結</label>
                  <input id="sip-f-link" type="text" class="sip-input" value="${esc(d.link)}" placeholder="貼上相關網址..." />
                </div>
              </div>
              <div class="sip-field">
                <label>📝 筆記 / 備忘錄</label>
                <textarea id="sip-f-memo" class="sip-textarea" placeholder="輸入必點菜色、門票注意事項或攻略...">${esc(d.memo)}</textarea>
              </div>

              <!-- 票價設定 -->
              <div style="border-top:1px dashed #e2e8f0;padding-top:8px;">
                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
                  <span style="font-size:11px;font-weight:900;color:#be185d;">🎟️ 門票 / 票價 (${d.tickets.length})</span>
                  <button type="button" class="sip-tiny-btn" style="color:#be185d;border-color:#fbcfe8;background:#fdf2f8;" data-act="add-ticket">＋ 新增票種</button>
                </div>
                ${d.tickets.length > 0 ? `
                  <div style="display:flex;flex-direction:column;gap:6px;">
                    ${d.tickets.map((tk, ti) => `
                      <div style="display:flex;align-items:center;gap:6px;">
                        <input type="text" data-tk-type="${ti}" class="sip-input" style="width:96px;padding:6px 8px;font-size:12px;" value="${esc(tk.type)}" placeholder="票種(全票)" />
                        <input type="number" data-tk-price="${ti}" class="sip-input" style="flex:1;padding:6px 8px;font-size:12px;" value="${esc(tk.price)}" placeholder="金額" />
                        <button type="button" class="sip-move-btn" data-act="del-ticket" data-tidx="${ti}">✕</button>
                      </div>
                    `).join('')}
                  </div>
                ` : ''}
              </div>
            </div>

            <!-- 景點相簿與封面裁切對焦 -->
            <div class="sip-form-card">
              <div style="display:flex;align-items:center;justify-content:space-between;">
                <span style="font-size:11.5px;font-weight:900;color:#334155;">🖼️ 景點照片 ＆ 自動代表圖 (${d.images.length} 張自傳)</span>
                ${d.images.length > 0 ? `
                  <div style="display:flex;align-items:center;gap:3px;">
                    <span style="font-size:10px;font-weight:800;color:#64748b;">自傳焦點:</span>
                    ${focusBtns.map(fb => `
                      <button type="button" class="sip-move-btn" style="${d.focus === fb.pos ? 'background:#0284c7;color:#fff;' : ''}"
                              data-act="pick-focus" data-pos="${esc(fb.pos)}" title="對焦調整">${fb.lbl}</button>
                    `).join('')}
                  </div>
                ` : ''}
              </div>

              <!-- 模式 B 自動代表圖狀態與控制（換圖 / ⭐ 設回首圖 / 停用） -->
              <div id="sip-draft-auto-host">${buildSpotAutoBoxHtml(d)}</div>

              ${d.images.length > 0 ? `
                <div class="sip-img-strip">
                  ${d.images.map((src, i) => {
                    const gal = getSpotGalleryData(d);
                    const isThisCover = gal.preferUser ? (i === 0) : (!gal.autoSlide && i === 0);
                    return `
                      <div class="sip-img-card">
                        <img src="${esc(src)}" data-act="zoom-draft-img" data-img-idx="${i}" alt="" />
                        <button type="button" class="sip-img-del" data-act="del-draft-img" data-img-idx="${i}">✕</button>
                        ${isThisCover
                          ? `<span class="sip-cover-active-tag">★ 首圖</span>`
                          : `<button type="button" class="sip-img-cover" data-act="cover-draft-img" data-img-idx="${i}">⭐ 首圖</button>`}
                      </div>
                    `;
                  }).join('')}
                </div>
              ` : ''}

              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;">
                <div style="display:flex;flex:1;min-width:165px;gap:5px;">
                  <input id="sip-f-imgurl" type="text" class="sip-input" style="padding:6px 9px;font-size:12px;" value="${esc(d.tempImageUrl)}" placeholder="貼上圖片網址..." />
                  <button type="button" class="sip-tiny-btn" style="height:33px;" data-act="add-draft-imgurl">加入</button>
                </div>
                <label class="sip-upload-label">
                  <span>${state.uploadingImg ? '⏳ 上傳中...' : '📁 本機傳圖'}</span>
                  <input type="file" accept="image/*" multiple data-sip-upload="1" ${state.uploadingImg ? 'disabled' : ''} />
                </label>
              </div>

              ${itinerary.length > 1 ? `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:8px;border-top:1px dashed #e2e8f0;">
                  <span style="font-size:11.5px;font-weight:800;color:#475569;white-space:nowrap;">⏏️ 挪至他日</span>
                  <select id="sip-f-moveday" class="sip-select" style="width:auto;flex:1;padding:6px 9px;font-size:12px;">
                    ${itinerary.map((dy, idx) => `
                      <option value="${idx}" ${idx === d.moveTargetDay ? 'selected' : ''}>
                        Day ${idx + 1} (${esc((dy.dateStr || '').split(' ')[0])})${idx === dayIdx ? '（目前天數）' : ''}
                      </option>
                    `).join('')}
                  </select>
                </div>
              ` : ''}
            </div>
          </div>

          <div class="sip-modal-foot">
            <button type="button" class="sip-btn-danger" data-act="delete-spot">🗑️ 刪除</button>
            <div style="display:flex;gap:7px;">
              <button type="button" class="sip-btn-cancel" data-act="close-modal">取消</button>
              <button type="button" class="sip-btn-save" data-act="save-spot">💾 儲存並重算時間</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function saveSpotEditModal() {
    const vm = state.vm;
    const d = state.spotDraft;
    if (!vm?.isEditor || !d) return;
    syncSpotInputsToDraft();

    const dayIdx = state.modalDayIdx;
    const itemIdx = state.modalItemIdx;
    const day = vm.tripData?.itinerary?.[dayIdx];
    const item = day?.items?.[itemIdx];
    if (!item) {
      closeModal();
      return;
    }

    item.activity = String(d.activity || '').trim();
    item.category = d.category || '🔵';
    item.stay = Math.max(0, Number(d.stay) || 0);
    item.isImportant = Boolean(d.isImportant);
    item.inSummary = Boolean(d.inSummary);
    item.bookedInfo = String(d.bookedInfo || '').trim() || false;
    item.operatingHours = String(d.operatingHours || '').trim() || false;
    item.map = String(d.map || '').trim() || false;
    item.link = String(d.link || '').trim() || false;
    item.memo = String(d.memo || '').trim() || false;
    item.focus = d.focus || 'center';

    const cleanTickets = (d.tickets || []).filter(t => String(t.type || '').trim() || String(t.price || '').trim());
    item.tickets = cleanTickets.length > 0 ? cleanTickets : false;
    item.images = Array.isArray(d.images) && d.images.length > 0 ? [...d.images] : false;
    item.preferUserCover = Boolean(d.preferUserCover && Array.isArray(d.images) && d.images.length > 0);
    item.autoImgDisabled = Boolean(d.autoImgDisabled);

    // 若使用者更改了景點名稱，重置自動代表圖索引讓系統自動抓新景點的代表實景
    if (String(d.activity || '').trim() !== String(d.origActivity || '').trim()) {
      item.autoImgIdx = 0;
      item.autoImgUrl = '';
    } else {
      item.autoImgIdx = Number(d.autoImgIdx) || 0;
      item.autoImgUrl = d.autoImgUrl || '';
    }

    // 處理開始時間變更（維持與 index.html 相同的智慧交通推算邏輯）
    if (d.startTime && d.startTime !== d.origStartTime) {
      item.startTime = d.startTime;
      if (itemIdx > 0 && day.items[itemIdx - 1]) {
        const prevEnd = parseHHMMToMin(day.items[itemIdx - 1].endTime || '00:00');
        const newStart = parseHHMMToMin(d.startTime);
        if (prevEnd !== null && newStart !== null) {
          const diff = newStart >= prevEnd ? (newStart - prevEnd) : ((newStart + 1440) - prevEnd);
          if (!Array.isArray(day.transit)) day.transit = [];
          if (!day.transit[itemIdx - 1]) day.transit[itemIdx - 1] = { method: '地鐵/捷運', duration: diff, customMethod: '' };
          else day.transit[itemIdx - 1].duration = diff;
        }
      }
    } else if (itemIdx === 0 && d.startTime) {
      item.startTime = d.startTime;
    }

    // 若使用者選擇「挪至他日」
    const targetDayIdx = Number(d.moveTargetDay);
    if (!isNaN(targetDayIdx) && targetDayIdx !== dayIdx && vm.tripData.itinerary[targetDayIdx]) {
      const moved = day.items.splice(itemIdx, 1)[0];
      if (Array.isArray(day.transit) && day.transit.length > 0) {
        day.transit.splice(Math.max(0, itemIdx - 1), 1);
      }
      if (typeof vm.recalculateDay === 'function') vm.recalculateDay(dayIdx);

      const destDay = vm.tripData.itinerary[targetDayIdx];
      if (!Array.isArray(destDay.items)) destDay.items = [];
      if (!Array.isArray(destDay.transit)) destDay.transit = [];
      destDay.items.push(moved);
      if (destDay.items.length > 1) {
        destDay.transit.push({ method: '地鐵/捷運', duration: 30, customMethod: '' });
      }
      if (typeof vm.recalculateDay === 'function') vm.recalculateDay(targetDayIdx);
      closeModal();
      scheduleRender(true);
      showToast(`⏏️ 已將行程挪至 Day ${targetDayIdx + 1}`);
      return;
    }

    if (typeof vm.recalculateDay === 'function') vm.recalculateDay(dayIdx);
    closeModal();
    scheduleRender(true);
    showToast('✅ 已儲存景點並自動重算時間');
  }

  async function uploadSpotImages(files) {
    if (!files || files.length === 0 || !state.spotDraft) return;
    syncSpotInputsToDraft();
    state.uploadingImg = true;
    renderSpotEditModal();

    let okCount = 0;
    for (const file of Array.from(files)) {
      const fd = new FormData();
      fd.append('image', file);
      fd.append('key', '722bc54189bddc68e1f3a24d1c02d6de');
      try {
        const res = await fetch('https://api.imgbb.com/1/upload', { method: 'POST', body: fd });
        const data = await res.json();
        if (data?.success && data?.data?.url && state.spotDraft) {
          state.spotDraft.images.push(data.data.url);
          okCount += 1;
        }
      } catch (e) {
        showToast('⚠️ 照片上傳失敗，請檢查網路');
        break;
      }
    }

    state.uploadingImg = false;
    if (okCount > 0) showToast(`✅ 已成功上傳 ${okCount} 張照片`);
    if (state.activeModal === 'spot-edit') renderSpotEditModal();
  }

  // ==========================================================================
  // 9. 彈窗 2：🚆 全新「交通與時間快編小卡」（一點換工具＆改分鐘＆步驟）
  // ==========================================================================
  function openTransitEditModal(dayIdx, segIdx) {
    const vm = state.vm;
    const day = vm?.tripData?.itinerary?.[dayIdx];
    if (!vm?.isEditor || !day || segIdx >= (day.items?.length || 0) - 1) return;

    if (!Array.isArray(day.transit)) day.transit = [];
    const tr = day.transit[segIdx] || { method: '地鐵/捷運', duration: 30, customMethod: '', steps: [] };

    lockScroll();
    state.activeModal = 'transit-edit';
    state.modalDayIdx = dayIdx;
    state.modalItemIdx = segIdx;
    state.transitDraft = {
      method: tr.method || '地鐵/捷運',
      customMethod: tr.customMethod || '',
      duration: Math.max(0, parseInt(tr.duration, 10) || 0),
      steps: Array.isArray(tr.steps)
        ? tr.steps.map(s => ({ id: s.id || genId('st_'), icon: s.icon || '🚶', text: s.text || '' }))
        : []
    };
    renderTransitEditModal();
  }

  function syncTransitInputsToDraft() {
    const d = state.transitDraft;
    if (!d) return;
    const durEl = document.getElementById('sip-tr-dur');
    if (durEl) d.duration = Math.max(0, parseInt(durEl.value, 10) || 0);
    const custEl = document.getElementById('sip-tr-custom');
    if (custEl) d.customMethod = custEl.value;
    document.querySelectorAll('[data-st-icon]').forEach(el => {
      const i = Number(el.getAttribute('data-st-icon'));
      if (d.steps[i]) d.steps[i].icon = el.value;
    });
    document.querySelectorAll('[data-st-text]').forEach(el => {
      const i = Number(el.getAttribute('data-st-text'));
      if (d.steps[i]) d.steps[i].text = el.value;
    });
  }

  function renderTransitEditModal() {
    if (!modalHostEl || state.activeModal !== 'transit-edit' || !state.transitDraft) return;
    const vm = state.vm;
    const d = state.transitDraft;
    const day = vm.tripData?.itinerary?.[state.modalDayIdx];
    const fromSpot = day?.items?.[state.modalItemIdx]?.activity || '起點';
    const toSpot = day?.items?.[state.modalItemIdx + 1]?.activity || '終點';
    const durPresets = [5, 10, 15, 20, 30, 45, 60, 90, 120];

    modalHostEl.innerHTML = `
      <div class="sip-backdrop" data-act="close-backdrop">
        <div class="sip-modal" style="max-width:450px;">
          <div class="sip-modal-head" style="background:linear-gradient(135deg,#0f172a,#1e293b);">
            <div style="min-width:0;">
              <div style="font-size:10.5px;font-weight:800;color:#7dd3fc;">🚆 交通方式 ＆ 移動時間快編</div>
              <div style="font-size:13px;font-weight:900;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(fromSpot)} ➔ ${esc(toSpot)}</div>
            </div>
            <button type="button" class="sip-modal-close" data-act="close-modal">✕</button>
          </div>

          <div class="sip-modal-body">
            <!-- 交通方式大圖示快選 -->
            <div class="sip-form-card">
              <div class="sip-field">
                <label>選擇交通方式（一點切換）</label>
                <div class="sip-trmode-grid">
                  ${TRANSIT_MODES.map(m => {
                    const active = d.method === m.key;
                    return `
                      <button type="button" class="sip-trmode-btn" data-act="pick-tr-mode" data-val="${esc(m.key)}"
                              style="${active ? `background:${m.bg};border-color:${m.color};color:${m.color};box-shadow:0 0 0 2px ${m.border};` : ''}">
                        <div style="font-size:18px;line-height:1;">${m.icon}</div>
                        <div style="font-size:10px;font-weight:900;margin-top:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(m.key.split('/')[0])}</div>
                      </button>
                    `;
                  }).join('')}
                </div>
              </div>
              ${d.method === '自訂' ? `
                <div class="sip-field">
                  <label>自訂交通名稱</label>
                  <input id="sip-tr-custom" type="text" class="sip-input" value="${esc(d.customMethod)}" placeholder="例：纜車 / 接駁車 / 腳踏車" />
                </div>
              ` : ''}
            </div>

            <!-- 移動時間快選膠囊與 ±5 分鐘微調 -->
            <div class="sip-form-card">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                <span style="font-size:11.5px;font-weight:800;color:#475569;">⏱️ 移動時間（分鐘）</span>
                <div style="display:flex;align-items:center;gap:6px;">
                  <button type="button" class="sip-move-btn" style="width:32px;height:32px;font-size:16px;font-weight:900;" data-act="step-tr-dur" data-delta="-5">−</button>
                  <input id="sip-tr-dur" type="number" min="0" class="sip-input sip-tnum" style="width:72px;padding:6px;text-align:center;font-size:15px;" value="${d.duration}" />
                  <button type="button" class="sip-move-btn" style="width:32px;height:32px;font-size:16px;font-weight:900;" data-act="step-tr-dur" data-delta="5">＋</button>
                </div>
              </div>
              <div class="sip-preset-row">
                ${durPresets.map(m => `
                  <button type="button" class="sip-preset-pill ${Number(d.duration) === m ? 'sip-active' : ''}" data-act="pick-tr-dur" data-val="${m}">
                    ${formatDur(m)}
                  </button>
                `).join('')}
              </div>
            </div>

            <!-- 轉乘步驟指引 -->
            <div class="sip-form-card">
              <div style="display:flex;align-items:center;justify-content:space-between;">
                <span style="font-size:11.5px;font-weight:900;color:#334155;">📍 轉乘步驟指引 (${d.steps.length})</span>
                <button type="button" class="sip-tiny-btn sip-blue" data-act="add-tr-step">＋ 新增步驟</button>
              </div>
              ${d.steps.length === 0 ? `
                <div style="text-align:center;padding:8px;font-size:11.5px;font-weight:700;color:#94a3b8;">選填：可記錄搭乘線別、月台出口或停車資訊</div>
              ` : `
                <div style="display:flex;flex-direction:column;gap:6px;">
                  ${d.steps.map((st, si) => `
                    <div style="display:flex;align-items:center;gap:5px;">
                      <select data-st-icon="${si}" class="sip-select" style="width:52px;padding:6px 4px;text-align:center;">
                        ${STEP_ICONS.map(ic => `<option value="${ic}" ${st.icon === ic ? 'selected' : ''}>${ic}</option>`).join('')}
                      </select>
                      <input type="text" data-st-text="${si}" class="sip-input" style="flex:1;padding:6px 9px;font-size:12px;" value="${esc(st.text)}" placeholder="輸入步驟說明..." />
                      <button type="button" class="sip-move-btn" data-act="del-tr-step" data-sidx="${si}">✕</button>
                    </div>
                  `).join('')}
                </div>
              `}
            </div>
          </div>

          <div class="sip-modal-foot" style="justify-content:flex-end;">
            <button type="button" class="sip-btn-cancel" data-act="close-modal">取消</button>
            <button type="button" class="sip-btn-save" style="background:#0f172a;" data-act="save-transit">💾 套用並順延後續時間</button>
          </div>
        </div>
      </div>
    `;
  }

  function saveTransitEditModal() {
    const vm = state.vm;
    const d = state.transitDraft;
    if (!vm?.isEditor || !d) return;
    syncTransitInputsToDraft();

    const dayIdx = state.modalDayIdx;
    const segIdx = state.modalItemIdx;
    const day = vm.tripData?.itinerary?.[dayIdx];
    if (!day) {
      closeModal();
      return;
    }
    if (!Array.isArray(day.transit)) day.transit = [];
    const cleanSteps = (d.steps || []).filter(s => String(s.text || '').trim());
    day.transit[segIdx] = {
      method: d.method || '地鐵/捷運',
      customMethod: d.method === '自訂' ? String(d.customMethod || '').trim() : '',
      duration: Math.max(0, Number(d.duration) || 0),
      steps: cleanSteps,
      showSteps: false
    };

    if (typeof vm.recalculateDay === 'function') vm.recalculateDay(dayIdx);
    closeModal();
    scheduleRender(true);
    showToast('🚆 已更新交通時間並順延後續行程');
  }

  // ==========================================================================
  // 10. 彈窗 3：🎫 預覽模式「日系轉乘導航票卡」（支援前後段切換與 Google Maps）
  // ==========================================================================
  function openTransitViewModal(dayIdx, segIdx) {
    const day = state.vm?.tripData?.itinerary?.[dayIdx];
    if (!day || !Array.isArray(day.items) || segIdx >= day.items.length - 1) return;
    if (!state.activeModal) lockScroll();
    state.activeModal = 'transit-view';
    state.modalDayIdx = dayIdx;
    state.modalItemIdx = segIdx;
    renderTransitViewModal();
  }

  function renderTransitViewModal() {
    if (!modalHostEl || state.activeModal !== 'transit-view') return;
    const vm = state.vm;
    const dayIdx = state.modalDayIdx;
    const segIdx = state.modalItemIdx;
    const day = vm.tripData?.itinerary?.[dayIdx];
    if (!day || segIdx >= (day.items?.length || 0) - 1) {
      closeModal();
      return;
    }

    const fromItem = day.items[segIdx] || {};
    const toItem = day.items[segIdx + 1] || {};
    const tr = (day.transit && day.transit[segIdx]) ? day.transit[segIdx] : { method: '地鐵/捷運', duration: 0, steps: [] };
    const meta = getTransitMeta(tr.method, tr.customMethod);
    const totalSegs = Math.max(0, day.items.length - 1);
    const steps = Array.isArray(tr.steps) ? tr.steps.filter(s => s && s.text) : [];
    const dirUrl = buildMapsDirUrl(fromItem, toItem, tr.method, vm.tripData?.destination);

    modalHostEl.innerHTML = `
      <div class="sip-backdrop" data-act="close-backdrop">
        <div class="sip-modal" style="max-width:440px;">
          <div class="sip-modal-head" style="background:${meta.grad};">
            <div style="min-width:0;">
              <div style="font-size:10.5px;font-weight:800;opacity:0.9;">DAY ${dayIdx + 1} · ${esc((day.dateStr || '').split(' ')[0])}</div>
              <h3 class="sip-modal-title">${meta.icon} ${esc(meta.label)}轉乘票卡</h3>
            </div>
            <button type="button" class="sip-modal-close" data-act="close-modal">✕</button>
          </div>

          <div class="sip-modal-body">
            <div class="sip-ticket-box">
              <div class="sip-ticket-end">
                <div class="sip-ticket-dot" style="background:${meta.color};color:${meta.color};"></div>
                <div style="flex:1;min-width:0;">
                  <span style="font-size:10.5px;font-weight:900;background:#f1f5f9;color:#475569;padding:1px 7px;border-radius:999px;" class="sip-tnum">出發 ${esc(fromItem.endTime || fromItem.startTime || '--:--')}</span>
                  <div style="font-size:15px;font-weight:900;color:#0f172a;margin-top:3px;">${esc(fromItem.activity || '起點')}</div>
                </div>
              </div>

              <div style="display:flex;align-items:center;gap:12px;padding:10px 0;">
                <div class="sip-ticket-vrail" style="background:${meta.color};"></div>
                <div style="display:inline-flex;align-items:center;gap:6px;padding:6px 11px;border-radius:12px;border:1.5px solid ${meta.border};background:${meta.bg};color:${meta.color};font-size:12.5px;font-weight:900;">
                  <span>${meta.icon}</span>
                  <span>${esc(meta.label)}</span>
                  <span style="background:#fff;padding:1px 8px;border-radius:999px;font-size:11.5px;">⏱️ ${esc(formatDurCN(tr.duration))}</span>
                </div>
              </div>

              <div class="sip-ticket-end">
                <div class="sip-ticket-dot" style="background:#ffffff;color:${meta.color};"></div>
                <div style="flex:1;min-width:0;">
                  <span style="font-size:10.5px;font-weight:900;background:${meta.bg};color:${meta.color};padding:1px 7px;border-radius:999px;" class="sip-tnum">抵達 ${esc(toItem.startTime || '--:--')}</span>
                  <div style="font-size:15px;font-weight:900;color:#0f172a;margin-top:3px;">${esc(toItem.activity || '終點')}</div>
                </div>
              </div>
            </div>

            <div class="sip-ticket-box">
              ${steps.length > 0 ? `
                <div style="font-size:11.5px;font-weight:900;color:#475569;margin-bottom:10px;">🚏 轉乘步驟指引 (${steps.length})</div>
                <div class="sip-step-list">
                  ${steps.map((st, i) => `
                    <div class="sip-step-item">
                      <div class="sip-step-icon" style="border-color:${meta.color};">${esc(st.icon || '🚶')}</div>
                      <div style="font-size:10px;font-weight:800;color:#64748b;">STEP ${i + 1}</div>
                      <div>${esc(st.text)}</div>
                    </div>
                  `).join('')}
                </div>
              ` : `
                <div style="text-align:center;padding:8px;font-size:12px;font-weight:700;color:#64748b;">
                  尚未填寫細部轉乘步驟，可直接點下方開啟 Google Maps 規劃即時路線。
                </div>
              `}

              <a href="${esc(dirUrl)}" target="_blank" rel="noopener noreferrer"
                 style="margin-top:12px;width:100%;display:flex;align-items:center;justify-content:center;gap:6px;padding:10px;border-radius:12px;text-decoration:none;color:#ffffff;font-size:13px;font-weight:900;background:${meta.grad};box-shadow:0 6px 14px rgba(15,23,42,0.16);">
                <span>🗺️</span><span>開啟 Google Maps 路線導航</span>
              </a>
            </div>
          </div>

          <div class="sip-modal-foot">
            <button type="button" class="sip-btn-cancel" data-act="view-seg-prev" ${segIdx <= 0 ? 'disabled style="opacity:0.35;"' : ''}>◀ 上一段</button>
            <span style="font-size:12px;font-weight:900;color:#475569;">第 ${segIdx + 1} / ${totalSegs} 段</span>
            <button type="button" class="sip-btn-cancel" data-act="view-seg-next" ${segIdx >= totalSegs - 1 ? 'disabled style="opacity:0.35;"' : ''}>下一段 ▶</button>
          </div>
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // 11. 彈窗 4 & 5：☔ 雨天備案快編 ＆ ⇄ 與他日整天對調
  // ==========================================================================
  function openBackupModal(dayIdx, bIdxOrNull) {
    const vm = state.vm;
    const day = vm?.tripData?.itinerary?.[dayIdx];
    if (!vm?.isEditor || !day) return;

    const existing = (bIdxOrNull !== null && day.backups?.[bIdxOrNull]) ? day.backups[bIdxOrNull] : null;
    lockScroll();
    state.activeModal = 'backup-edit';
    state.modalDayIdx = dayIdx;
    state.backupEditIdx = bIdxOrNull;
    state.backupDraft = existing
      ? { tag: existing.tag || '☔ 雨天備案', title: existing.title || '', map: existing.map || '', link: existing.link || '', memo: existing.memo || '' }
      : { tag: '☔ 雨天備案', title: '', map: '', link: '', memo: '' };
    renderBackupModal();
  }

  function renderBackupModal() {
    if (!modalHostEl || state.activeModal !== 'backup-edit' || !state.backupDraft) return;
    const d = state.backupDraft;
    modalHostEl.innerHTML = `
      <div class="sip-backdrop" data-act="close-backdrop">
        <div class="sip-modal" style="max-width:430px;">
          <div class="sip-modal-head" style="background:linear-gradient(135deg,#f59e0b,#d97706);">
            <h3 class="sip-modal-title">${state.backupEditIdx === null ? '☔ 新增雨天備案 / 口袋名單' : '✏️ 編輯備案景點'}</h3>
            <button type="button" class="sip-modal-close" data-act="close-modal">✕</button>
          </div>
          <div class="sip-modal-body">
            <div class="sip-form-card">
              <div class="sip-field">
                <label>標籤分類</label>
                <div class="sip-preset-row">
                  ${BACKUP_TAGS.map(tg => `
                    <button type="button" class="sip-preset-pill ${d.tag === tg ? 'sip-active' : ''}" data-act="pick-bk-tag" data-val="${esc(tg)}">${esc(tg)}</button>
                  `).join('')}
                </div>
              </div>
              <div class="sip-field">
                <label>候補景點或餐廳名稱 *</label>
                <input id="sip-bk-title" type="text" class="sip-input" value="${esc(d.title)}" placeholder="輸入名稱..." />
              </div>
              <div class="sip-field">
                <label>📍 Google Maps 網址（選填）</label>
                <input id="sip-bk-map" type="text" class="sip-input" value="${esc(d.map)}" placeholder="貼上導航連結..." />
              </div>
              <div class="sip-field">
                <label>🔗 介紹 / 食記網址（選填）</label>
                <input id="sip-bk-link" type="text" class="sip-input" value="${esc(d.link)}" placeholder="貼上連結..." />
              </div>
              <div class="sip-field">
                <label>📝 備註</label>
                <textarea id="sip-bk-memo" class="sip-textarea" placeholder="必點菜色、營業時間或雨天備案原因...">${esc(d.memo)}</textarea>
              </div>
            </div>
          </div>
          <div class="sip-modal-foot" style="justify-content:flex-end;">
            <button type="button" class="sip-btn-cancel" data-act="close-modal">取消</button>
            <button type="button" class="sip-btn-save" style="background:#d97706;" data-act="save-backup">💾 儲存備案</button>
          </div>
        </div>
      </div>
    `;
  }

  function saveBackupModal() {
    const vm = state.vm;
    const d = state.backupDraft;
    const day = vm?.tripData?.itinerary?.[state.modalDayIdx];
    if (!vm?.isEditor || !d || !day) return;

    const title = (document.getElementById('sip-bk-title')?.value || '').trim();
    const map = (document.getElementById('sip-bk-map')?.value || '').trim();
    const link = (document.getElementById('sip-bk-link')?.value || '').trim();
    const memo = (document.getElementById('sip-bk-memo')?.value || '').trim();

    if (!Array.isArray(day.backups)) day.backups = [];
    day.showBackups = true;

    const payload = {
      id: state.backupEditIdx !== null && day.backups[state.backupEditIdx]?.id ? day.backups[state.backupEditIdx].id : genId('bk_'),
      tag: d.tag || '☔ 雨天備案',
      title: title || '未命名候補點',
      map,
      link,
      memo
    };

    if (state.backupEditIdx !== null && day.backups[state.backupEditIdx]) {
      day.backups[state.backupEditIdx] = payload;
    } else {
      day.backups.push(payload);
    }

    closeModal();
    scheduleRender(true);
    showToast('☔ 已儲存雨天備案');
  }

  function openSwapDayModal(fromDayIdx) {
    const itinerary = state.vm?.tripData?.itinerary || [];
    if (!state.vm?.isEditor || itinerary.length < 2) return;
    lockScroll();
    state.activeModal = 'swap-day';
    state.modalDayIdx = fromDayIdx;

    modalHostEl.innerHTML = `
      <div class="sip-backdrop" data-act="close-backdrop">
        <div class="sip-modal" style="max-width:400px;">
          <div class="sip-modal-head" style="background:linear-gradient(135deg,#2563eb,#1d4ed8);">
            <h3 class="sip-modal-title">⇄ 將 Day ${fromDayIdx + 1} 與他日整天對調</h3>
            <button type="button" class="sip-modal-close" data-act="close-modal">✕</button>
          </div>
          <div class="sip-modal-body">
            <div style="font-size:12px;font-weight:700;color:#64748b;">日期順序不變，僅將兩天的所有景點、交通與雨天備案整組互換：</div>
            <div style="display:flex;flex-direction:column;gap:7px;">
              ${itinerary.map((dy, idx) => {
                if (idx === fromDayIdx) return '';
                const count = Array.isArray(dy.items) ? dy.items.length : 0;
                return `
                  <button type="button" data-act="exec-swap-day" data-target-day="${idx}"
                          style="width:100%;border:1.5px solid #e2e8f0;background:#ffffff;border-radius:13px;padding:11px 13px;display:flex;align-items:center;justify-content:space-between;cursor:pointer;text-align:left;">
                    <div>
                      <div style="font-size:14px;font-weight:900;color:#0f172a;">Day ${idx + 1} · ${esc((dy.dateStr || '').split(' ')[0])}</div>
                      <div style="font-size:11px;font-weight:700;color:#64748b;margin-top:2px;">目前共有 ${count} 站行程</div>
                    </div>
                    <span style="background:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe;padding:4px 10px;border-radius:999px;font-size:11.5px;font-weight:900;">⇄ 對調</span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
          <div class="sip-modal-foot" style="justify-content:flex-end;">
            <button type="button" class="sip-btn-cancel" data-act="close-modal">取消</button>
          </div>
        </div>
      </div>
    `;
  }

  // ==========================================================================
  // 11B. 🔒 專屬全螢幕滑動大圖燈箱（背景鎖死 ＋ 顯眼關閉按鈕 ＋ 左右滑動 ＋ 雙指縮放 ＋ ⭐ 首圖）
  // ==========================================================================
  function openSpotLightbox(dayIdx, itemIdx, startIndex = 0, fromDraft = false) {
    const targetObj = fromDraft
      ? state.spotDraft
      : state.vm?.tripData?.itinerary?.[dayIdx]?.items?.[itemIdx];
    if (!targetObj) return;

    const gal = getSpotGalleryData(targetObj);
    if (!gal.slides || gal.slides.length === 0) return;

    lockScroll();
    state.lightbox = {
      dayIdx,
      itemIdx,
      fromDraft,
      title: targetObj.activity || '景點照片',
      slides: gal.slides,
      autoCandidatesCount: gal.autoCandidates.length,
      index: Math.min(Math.max(0, startIndex), gal.slides.length - 1),
      zoom: 1,
      panX: 0,
      panY: 0
    };
    renderLightbox();
  }

  function closeLightbox() {
    if (!state.lightbox) return;
    state.lightbox = null;
    if (lightboxHostEl) lightboxHostEl.innerHTML = '';
    unlockScroll();
  }

  function resetLightboxZoom() {
    if (!state.lightbox) return;
    state.lightbox.zoom = 1;
    state.lightbox.panX = 0;
    state.lightbox.panY = 0;
  }

  function applyLightboxImgTransform(smooth = true) {
    const lb = state.lightbox;
    const img = document.getElementById('sip-lb-img');
    const pctEl = document.getElementById('sip-lb-zoom-pct');
    if (!lb || !img) return;
    img.style.transition = smooth ? 'transform 0.18s ease-out' : 'none';
    img.style.transform = `translate(${lb.panX}px, ${lb.panY}px) scale(${lb.zoom})`;
    img.style.cursor = lb.zoom > 1 ? 'grab' : 'zoom-in';
    if (pctEl) pctEl.textContent = `${Math.round(lb.zoom * 100)}%`;
  }

  function renderLightbox() {
    if (!lightboxHostEl || !state.lightbox) {
      if (lightboxHostEl) lightboxHostEl.innerHTML = '';
      return;
    }
    const lb = state.lightbox;
    const vm = state.vm;
    const cur = lb.slides[lb.index];
    if (!cur) {
      closeLightbox();
      return;
    }

    const total = lb.slides.length;
    const isCover = lb.index === 0;
    const canEdit = Boolean(vm?.isEditor);

    lightboxHostEl.innerHTML = `
      <div class="sip-lb-backdrop" data-lb-act="close-bg">
        <!-- 頂部固定資訊列與高對比顯眼關閉按鈕 -->
        <div class="sip-lb-top">
          <div class="sip-lb-titles">
            <div class="sip-lb-title">${esc(lb.title)}</div>
            <div class="sip-lb-sub">${esc(cur.caption)}</div>
          </div>
          <button type="button" class="sip-lb-close" data-lb-act="close">
            <span>✕</span><span>關閉</span>
          </button>
        </div>

        <!-- 中央圖片區（支援觸控左右滑動、雙指縮放與雙擊放大） -->
        <div class="sip-lb-stage" data-lb-act="close-bg">
          ${total > 1 ? `
            <button type="button" class="sip-lb-arrow sip-lb-prev" data-lb-act="prev" ${lb.index <= 0 ? 'disabled' : ''} aria-label="上一張">‹</button>
          ` : ''}

          <img id="sip-lb-img" class="sip-lb-img" src="${esc(cur.url)}"
               style="transform:translate(${lb.panX}px,${lb.panY}px) scale(${lb.zoom});cursor:${lb.zoom > 1 ? 'grab' : 'zoom-in'};"
               alt="${esc(lb.title)}" />

          ${total > 1 ? `
            <button type="button" class="sip-lb-arrow sip-lb-next" data-lb-act="next" ${lb.index >= total - 1 ? 'disabled' : ''} aria-label="下一張">›</button>
          ` : ''}
        </div>

        <!-- 底部指示點、縮放控制與「⭐ 設為首圖」快捷按鈕 -->
        <div class="sip-lb-bottom">
          ${total > 1 ? `
            <div class="sip-lb-dots">
              ${lb.slides.map((_, i) => `
                <button type="button" class="sip-lb-dot ${i === lb.index ? 'sip-active' : ''}" data-lb-act="jump" data-idx="${i}" aria-label="第 ${i + 1} 張"></button>
              `).join('')}
            </div>
          ` : ''}

          <div class="sip-lb-controls">
            <button type="button" class="sip-lb-pill" data-lb-act="zoom-out" title="縮小">－</button>
            <button type="button" class="sip-lb-pill sip-tnum" id="sip-lb-zoom-pct" data-lb-act="zoom-reset" title="重設 100%">${Math.round(lb.zoom * 100)}%</button>
            <button type="button" class="sip-lb-pill" data-lb-act="zoom-in" title="放大">＋</button>

            ${total > 1 ? `<span class="sip-lb-pill sip-tnum" style="cursor:default;">${lb.index + 1} / ${total}</span>` : ''}

            ${canEdit ? (
              isCover
                ? `<span class="sip-lb-pill sip-star-on" style="cursor:default;">★ 目前首圖</span>`
                : `<button type="button" class="sip-lb-pill sip-star-act" data-lb-act="set-cover">⭐ 設為首圖</button>`
            ) : ''}

            ${(canEdit && cur.isAuto && lb.autoCandidatesCount > 1) ? `
              <button type="button" class="sip-lb-pill" data-lb-act="cycle-auto">🔄 換代表圖</button>
            ` : ''}
          </div>
        </div>
      </div>
    `;
  }

  function handleLightboxClick(e) {
    const lb = state.lightbox;
    if (!lb) return;

    if (e.target && e.target.getAttribute && e.target.getAttribute('data-lb-act') === 'close-bg') {
      closeLightbox();
      return;
    }

    const el = e.target.closest ? e.target.closest('[data-lb-act]') : null;
    if (!el) return;
    const act = el.getAttribute('data-lb-act');
    if (act === 'close-bg') return;

    if (act === 'close') {
      closeLightbox();
    } else if (act === 'prev' && lb.index > 0) {
      resetLightboxZoom();
      lb.index -= 1;
      renderLightbox();
    } else if (act === 'next' && lb.index < lb.slides.length - 1) {
      resetLightboxZoom();
      lb.index += 1;
      renderLightbox();
    } else if (act === 'jump') {
      resetLightboxZoom();
      lb.index = Math.min(Math.max(0, Number(el.getAttribute('data-idx')) || 0), lb.slides.length - 1);
      renderLightbox();
    } else if (act === 'zoom-in') {
      lb.zoom = Math.min(4, +(lb.zoom + 0.5).toFixed(2));
      applyLightboxImgTransform(true);
    } else if (act === 'zoom-out') {
      lb.zoom = Math.max(1, +(lb.zoom - 0.5).toFixed(2));
      if (lb.zoom <= 1) { lb.panX = 0; lb.panY = 0; }
      applyLightboxImgTransform(true);
    } else if (act === 'zoom-reset') {
      resetLightboxZoom();
      applyLightboxImgTransform(true);
    } else if (act === 'set-cover' && state.vm?.isEditor) {
      const curSlide = lb.slides[lb.index];
      const targetObj = lb.fromDraft
        ? state.spotDraft
        : state.vm?.tripData?.itinerary?.[lb.dayIdx]?.items?.[lb.itemIdx];
      if (!curSlide || !targetObj) return;

      if (curSlide.isAuto) {
        targetObj.preferUserCover = false;
        showToast('⭐ 已將「自動代表圖」設為首圖');
      } else if (Array.isArray(targetObj.images) && curSlide.userIdx >= 0 && targetObj.images[curSlide.userIdx]) {
        if (curSlide.userIdx > 0) {
          const picked = targetObj.images.splice(curSlide.userIdx, 1)[0];
          targetObj.images.unshift(picked);
        }
        targetObj.preferUserCover = true;
        showToast('⭐ 已將此照片設為首圖');
      }

      const nextGal = getSpotGalleryData(targetObj);
      lb.slides = nextGal.slides;
      lb.index = 0;
      resetLightboxZoom();
      renderLightbox();
      if (lb.fromDraft) renderSpotEditModal();
      else scheduleRender(true);
    } else if (act === 'cycle-auto' && state.vm?.isEditor) {
      const targetObj = lb.fromDraft
        ? state.spotDraft
        : state.vm?.tripData?.itinerary?.[lb.dayIdx]?.items?.[lb.itemIdx];
      if (!targetObj) return;
      const cached = getCachedAutoList(targetObj.activity) || [];
      if (cached.length < 2) return;
      const nextIdx = ((Number(targetObj.autoImgIdx) || 0) + 1) % cached.length;
      targetObj.autoImgIdx = nextIdx;
      targetObj.autoImgUrl = cached[nextIdx]?.url || '';

      const nextGal = getSpotGalleryData(targetObj);
      lb.slides = nextGal.slides;
      const autoPos = lb.slides.findIndex(s => s.isAuto);
      if (autoPos >= 0) lb.index = autoPos;
      resetLightboxZoom();
      renderLightbox();
      showToast(`🔄 已換為候選代表圖 ${nextIdx + 1} / ${cached.length}`);
      if (lb.fromDraft) renderSpotEditModal();
      else scheduleRender(true);
    }
  }

  function handleLightboxTouchStart(e) {
    const lb = state.lightbox;
    if (!lb) return;
    if (e.target && e.target.closest && e.target.closest('button')) return;

    if (e.touches.length === 2) {
      e.preventDefault();
      state.lbTouch.dragging = true;
      state.lbTouch.pinchDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      state.lbTouch.pinchZoom = lb.zoom;
    } else if (e.touches.length === 1) {
      const now = Date.now();
      if (now - state.lbTouch.lastTap < 280) {
        e.preventDefault();
        state.lbTouch.lastTap = 0;
        if (lb.zoom > 1) resetLightboxZoom();
        else { lb.zoom = 2.2; lb.panX = 0; lb.panY = 0; }
        applyLightboxImgTransform(true);
        return;
      }
      state.lbTouch.lastTap = now;
      state.lbTouch.startX = e.touches[0].clientX;
      state.lbTouch.startY = e.touches[0].clientY;
      if (lb.zoom > 1) {
        state.lbTouch.dragging = true;
        state.lbTouch.dragX = e.touches[0].clientX - lb.panX;
        state.lbTouch.dragY = e.touches[0].clientY - lb.panY;
      }
    }
  }

  function handleLightboxTouchMove(e) {
    const lb = state.lightbox;
    if (!lb) return;
    // 嚴格阻擋底層背景上下滑動與彈性捲動
    e.preventDefault();

    if (e.touches.length === 2 && state.lbTouch.pinchDist > 0) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      lb.zoom = Math.min(4, Math.max(1, +(state.lbTouch.pinchZoom * (dist / state.lbTouch.pinchDist)).toFixed(2)));
      if (lb.zoom <= 1) { lb.panX = 0; lb.panY = 0; }
      applyLightboxImgTransform(false);
    } else if (e.touches.length === 1 && lb.zoom > 1 && state.lbTouch.dragging) {
      lb.panX = e.touches[0].clientX - state.lbTouch.dragX;
      lb.panY = e.touches[0].clientY - state.lbTouch.dragY;
      applyLightboxImgTransform(false);
    }
  }

  function handleLightboxTouchEnd(e) {
    const lb = state.lightbox;
    state.lbTouch.dragging = false;
    state.lbTouch.pinchDist = 0;
    if (!lb || lb.zoom > 1 || e.changedTouches.length !== 1) return;
    if (e.target && e.target.closest && e.target.closest('button')) return;

    const dx = e.changedTouches[0].clientX - state.lbTouch.startX;
    const dy = e.changedTouches[0].clientY - state.lbTouch.startY;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0 && lb.index < lb.slides.length - 1) {
        resetLightboxZoom();
        lb.index += 1;
        renderLightbox();
      } else if (dx > 0 && lb.index > 0) {
        resetLightboxZoom();
        lb.index -= 1;
        renderLightbox();
      }
    }
  }

  function handleLightboxWheel(e) {
    const lb = state.lightbox;
    if (!lb) return;
    e.preventDefault();
    if (e.deltaY < 0) lb.zoom = Math.min(4, +(lb.zoom + 0.35).toFixed(2));
    else lb.zoom = Math.max(1, +(lb.zoom - 0.35).toFixed(2));
    if (lb.zoom <= 1) { lb.panX = 0; lb.panY = 0; }
    applyLightboxImgTransform(true);
  }

  function handleLightboxMouseDown(e) {
    const lb = state.lightbox;
    if (!lb || lb.zoom <= 1 || e.target?.id !== 'sip-lb-img') return;
    e.preventDefault();
    state.lbTouch.dragging = true;
    state.lbTouch.dragX = e.clientX - lb.panX;
    state.lbTouch.dragY = e.clientY - lb.panY;
  }

  function handleLightboxMouseMove(e) {
    const lb = state.lightbox;
    if (!lb || !state.lbTouch.dragging || lb.zoom <= 1) return;
    lb.panX = e.clientX - state.lbTouch.dragX;
    lb.panY = e.clientY - state.lbTouch.dragY;
    applyLightboxImgTransform(false);
  }

  function handleLightboxMouseUp() {
    state.lbTouch.dragging = false;
  }

  function handleLightboxDblClick(e) {
    const lb = state.lightbox;
    if (!lb || e.target?.id !== 'sip-lb-img') return;
    if (lb.zoom > 1) resetLightboxZoom();
    else { lb.zoom = 2.2; lb.panX = 0; lb.panY = 0; }
    applyLightboxImgTransform(true);
  }

  // ==========================================================================
  // 12. 事件委派處理器
  // ==========================================================================
  function handleStageColorInput(e) {
    const inp = e.target;
    if (!inp || !inp.hasAttribute('data-day-color')) return;
    const dayIdx = Number(inp.getAttribute('data-day-color'));
    const day = state.vm?.tripData?.itinerary?.[dayIdx];
    if (!day) return;
    // 即時預覽日頭條與徽章顏色，不中斷系統選色盤拖曳
    const hero = document.querySelector(`[data-day-hero="${dayIdx}"]`);
    if (hero) {
      const stripe = hero.querySelector('.sip-day-stripe');
      const badge = hero.querySelector('.sip-day-badge');
      if (stripe) stripe.style.background = inp.value;
      if (badge) badge.style.background = inp.value;
    }
  }

  function handleStageColorChange(e) {
    const inp = e.target;
    if (!inp || !inp.hasAttribute('data-day-color')) return;
    const dayIdx = Number(inp.getAttribute('data-day-color'));
    const day = state.vm?.tripData?.itinerary?.[dayIdx];
    if (!day) return;
    day.themeColor = inp.value;
    scheduleRender(true);
    showToast(`🎨 已更新 Day ${dayIdx + 1} 主題色`);
  }

  function handleModalChange(e) {
    const target = e.target;
    if (target && target.hasAttribute('data-sip-upload')) {
      uploadSpotImages(target.files);
      target.value = '';
    }
  }

  function handleModalKeydown(e) {
    if (e.key === 'Enter' && !e.isComposing) {
      if (e.target && e.target.tagName === 'TEXTAREA') return;
      if (state.activeModal === 'spot-edit' && e.target?.id === 'sip-f-imgurl') {
        e.preventDefault();
        addDraftImageUrl();
      }
    }
  }

  function addDraftImageUrl() {
    if (!state.spotDraft) return;
    syncSpotInputsToDraft();
    const url = String(state.spotDraft.tempImageUrl || '').trim();
    if (!url) return;
    state.spotDraft.images.push(url);
    state.spotDraft.tempImageUrl = '';
    renderSpotEditModal();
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

    // 交由 shopping-plugin.js 處理「🛍️ 本站必買」點擊；若未掛載購物外掛則切換至購物頁
    if (act === 'open-haul') {
      if (!window.__SMART_SHOPPING_PLUGIN_LOADED__) {
        vm.currentView = '購物';
      }
      return;
    }

    const dayIdx = Number(el.getAttribute('data-day'));
    const itemIdx = Number(el.getAttribute('data-idx'));
    const day = vm.tripData?.itinerary?.[dayIdx];

    if (act === 'mode-pro') {
      state.proMode = true;
      state.settingsOpen = false;
      renderCompactHeaderNow(0);
      renderItineraryStageNow(0);
    } else if (act === 'mode-raw') {
      if (vm.isEditor) {
        state.proMode = false;
        state.settingsOpen = false;
        renderCompactHeaderNow(0);
        renderItineraryStageNow(0);
      }
    } else if (act === 'toggle-settings') {
      state.settingsOpen = !state.settingsOpen;
      renderItineraryStageNow(0);
    } else if (act === 'goto-tab') {
      const tab = el.getAttribute('data-tab');
      if (tab) {
        if (typeof vm.switchTab === 'function') vm.switchTab(tab);
        else vm.currentView = tab;
      }
    } else if (act === 'jump-edit-day') {
      if (!isNaN(dayIdx)) {
        vm.activeDayTab = dayIdx;
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } else if (act === 'toggle-summary' && day) {
      day.showSummary = !day.showSummary;
      scheduleRender(true);
    } else if (act === 'toggle-backups' && day) {
      day.showBackups = !day.showBackups;
      scheduleRender(true);
    } else if (act === 'open-memo' && day?.items?.[itemIdx]) {
      vm.activeMemo = day.items[itemIdx].memo;
    } else if (act === 'open-img' && day?.items?.[itemIdx]) {
      openSpotLightbox(dayIdx, itemIdx, 0, false);
    } else if (act === 'open-spot-edit') {
      openSpotEditModal(dayIdx, itemIdx);
    } else if (act === 'open-transit-edit') {
      openTransitEditModal(dayIdx, itemIdx);
    } else if (act === 'open-transit-view') {
      openTransitViewModal(dayIdx, itemIdx);
    } else if (act === 'view-seg-prev') {
      if (state.modalItemIdx > 0) openTransitViewModal(state.modalDayIdx, state.modalItemIdx - 1);
    } else if (act === 'view-seg-next') {
      const d = vm.tripData?.itinerary?.[state.modalDayIdx];
      if (d && state.modalItemIdx < (d.items?.length || 0) - 2) {
        openTransitViewModal(state.modalDayIdx, state.modalItemIdx + 1);
      }
    } else if (act === 'move-up' && vm.isEditor && typeof vm.moveItemUp === 'function') {
      vm.moveItemUp(dayIdx, itemIdx);
      scheduleRender(true);
      showToast('⬆️ 已上移並自動重算時間');
    } else if (act === 'move-down' && vm.isEditor && typeof vm.moveItemDown === 'function') {
      vm.moveItemDown(dayIdx, itemIdx);
      scheduleRender(true);
      showToast('⬇️ 已下移並自動重算時間');
    } else if (act === 'add-spot' && vm.isEditor && day) {
      if (typeof vm.addItem === 'function') {
        vm.addItem(dayIdx);
        const newIdx = day.items.length - 1;
        if (day.items[newIdx]) day.items[newIdx].stay = 60;
        if (typeof vm.recalculateDay === 'function') vm.recalculateDay(dayIdx);
        scheduleRender(true);
        openSpotEditModal(dayIdx, newIdx);
      }
    } else if (act === 'insert-after' && vm.isEditor && day) {
      if (typeof vm.insertItemAfter === 'function') {
        vm.insertItemAfter(dayIdx, itemIdx);
        const newIdx = itemIdx + 1;
        if (day.items[newIdx]) day.items[newIdx].stay = 60;
        if (typeof vm.recalculateDay === 'function') vm.recalculateDay(dayIdx);
        scheduleRender(true);
        openSpotEditModal(dayIdx, newIdx);
      }
    } else if (act === 'pick-cat' && state.spotDraft) {
      syncSpotInputsToDraft();
      state.spotDraft.category = el.getAttribute('data-val') || '🔵';
      renderSpotEditModal();
    } else if (act === 'pick-stay' && state.spotDraft) {
      syncSpotInputsToDraft();
      state.spotDraft.stay = Number(el.getAttribute('data-val')) || 0;
      renderSpotEditModal();
    } else if (act === 'pick-focus' && state.spotDraft) {
      syncSpotInputsToDraft();
      state.spotDraft.focus = el.getAttribute('data-pos') || 'center';
      renderSpotEditModal();
    } else if (act === 'add-ticket' && state.spotDraft) {
      syncSpotInputsToDraft();
      state.spotDraft.tickets.push({ id: genId('tk_'), type: '', price: '' });
      renderSpotEditModal();
    } else if (act === 'del-ticket' && state.spotDraft) {
      syncSpotInputsToDraft();
      state.spotDraft.tickets.splice(Number(el.getAttribute('data-tidx')), 1);
      renderSpotEditModal();
    } else if (act === 'add-draft-imgurl') {
      addDraftImageUrl();
    } else if (act === 'del-draft-img' && state.spotDraft) {
      syncSpotInputsToDraft();
      const rmIdx = Number(el.getAttribute('data-img-idx'));
      state.spotDraft.images.splice(rmIdx, 1);
      if (state.spotDraft.images.length === 0) state.spotDraft.preferUserCover = false;
      renderSpotEditModal();
    } else if (act === 'cover-draft-img' && state.spotDraft) {
      syncSpotInputsToDraft();
      const ii = Number(el.getAttribute('data-img-idx'));
      if (!isNaN(ii) && state.spotDraft.images[ii]) {
        if (ii > 0) {
          const picked = state.spotDraft.images.splice(ii, 1)[0];
          state.spotDraft.images.unshift(picked);
        }
        state.spotDraft.preferUserCover = true;
        renderSpotEditModal();
        showToast('⭐ 已將此照片設為首圖');
      }
    } else if (act === 'cover-draft-auto' && state.spotDraft) {
      syncSpotInputsToDraft();
      state.spotDraft.preferUserCover = false;
      renderSpotEditModal();
      showToast('⭐ 已將「自動代表圖」設回首圖');
    } else if (act === 'cycle-draft-auto' && state.spotDraft) {
      syncSpotInputsToDraft();
      const cached = getCachedAutoList(state.spotDraft.activity) || [];
      if (cached.length > 1) {
        const nextIdx = ((Number(state.spotDraft.autoImgIdx) || 0) + 1) % cached.length;
        state.spotDraft.autoImgIdx = nextIdx;
        state.spotDraft.autoImgUrl = cached[nextIdx]?.url || '';
        renderSpotEditModal();
        showToast(`🔄 已切換代表圖 ${nextIdx + 1} / ${cached.length}`);
      }
    } else if (act === 'toggle-draft-auto' && state.spotDraft) {
      syncSpotInputsToDraft();
      state.spotDraft.autoImgDisabled = !state.spotDraft.autoImgDisabled;
      if (!state.spotDraft.autoImgDisabled) {
        ensureSpotAutoImage(state.spotDraft.activity, false);
      }
      renderSpotEditModal();
      showToast(state.spotDraft.autoImgDisabled ? '🚫 已關閉此站自動代表圖' : '✨ 已重新開啟自動代表圖');
    } else if (act === 'zoom-draft-auto' && state.spotDraft) {
      syncSpotInputsToDraft();
      const gal = getSpotGalleryData(state.spotDraft);
      const pos = gal.slides.findIndex(s => s.isAuto);
      openSpotLightbox(state.modalDayIdx, state.modalItemIdx, pos >= 0 ? pos : 0, true);
    } else if (act === 'zoom-draft-img' && state.spotDraft) {
      syncSpotInputsToDraft();
      const ii = Number(el.getAttribute('data-img-idx')) || 0;
      const gal = getSpotGalleryData(state.spotDraft);
      const pos = gal.slides.findIndex(s => !s.isAuto && s.userIdx === ii);
      openSpotLightbox(state.modalDayIdx, state.modalItemIdx, pos >= 0 ? pos : 0, true);
    } else if (act === 'save-spot') {
      saveSpotEditModal();
    } else if (act === 'delete-spot') {
      const dIdx = state.modalDayIdx;
      const iIdx = state.modalItemIdx;
      const name = vm.tripData?.itinerary?.[dIdx]?.items?.[iIdx]?.activity || '此站行程';
      const doDel = () => {
        if (typeof vm.deleteItem === 'function') vm.deleteItem(dIdx, iIdx);
        closeModal();
        scheduleRender(true);
        showToast('🗑️ 已刪除此站並重算時間');
      };
      if (typeof vm.customConfirm === 'function') {
        vm.customConfirm(`確定要刪除「${name}」嗎？`, doDel);
      } else {
        doDel();
      }
    } else if (act === 'pick-tr-mode' && state.transitDraft) {
      syncTransitInputsToDraft();
      state.transitDraft.method = el.getAttribute('data-val') || '地鐵/捷運';
      renderTransitEditModal();
    } else if (act === 'pick-tr-dur' && state.transitDraft) {
      syncTransitInputsToDraft();
      state.transitDraft.duration = Number(el.getAttribute('data-val')) || 0;
      renderTransitEditModal();
    } else if (act === 'step-tr-dur' && state.transitDraft) {
      syncTransitInputsToDraft();
      state.transitDraft.duration = Math.max(0, state.transitDraft.duration + (Number(el.getAttribute('data-delta')) || 0));
      renderTransitEditModal();
    } else if (act === 'add-tr-step' && state.transitDraft) {
      syncTransitInputsToDraft();
      state.transitDraft.steps.push({ id: genId('st_'), icon: '🚶', text: '' });
      renderTransitEditModal();
    } else if (act === 'del-tr-step' && state.transitDraft) {
      syncTransitInputsToDraft();
      state.transitDraft.steps.splice(Number(el.getAttribute('data-sidx')), 1);
      renderTransitEditModal();
    } else if (act === 'save-transit') {
      saveTransitEditModal();
    } else if (act === 'open-backup-add') {
      openBackupModal(dayIdx, null);
    } else if (act === 'open-backup-edit') {
      openBackupModal(dayIdx, Number(el.getAttribute('data-bidx')));
    } else if (act === 'pick-bk-tag' && state.backupDraft) {
      state.backupDraft.tag = el.getAttribute('data-val') || '☔ 雨天備案';
      state.backupDraft.title = document.getElementById('sip-bk-title')?.value ?? state.backupDraft.title;
      state.backupDraft.map = document.getElementById('sip-bk-map')?.value ?? state.backupDraft.map;
      state.backupDraft.link = document.getElementById('sip-bk-link')?.value ?? state.backupDraft.link;
      state.backupDraft.memo = document.getElementById('sip-bk-memo')?.value ?? state.backupDraft.memo;
      renderBackupModal();
    } else if (act === 'save-backup') {
      saveBackupModal();
    } else if (act === 'delete-backup' && vm.isEditor) {
      const bIdx = Number(el.getAttribute('data-bidx'));
      if (typeof vm.removeDayBackup === 'function') vm.removeDayBackup(dayIdx, bIdx);
      scheduleRender(true);
      showToast('🗑️ 已移除該項備案');
    } else if (act === 'promote-backup' && vm.isEditor) {
      const bIdx = Number(el.getAttribute('data-bidx'));
      if (typeof vm.promoteBackupToItinerary === 'function') vm.promoteBackupToItinerary(dayIdx, bIdx);
      scheduleRender(true);
      showToast('⬆️ 已轉入當日正式行程時間軸');
    } else if (act === 'open-swap-day') {
      openSwapDayModal(dayIdx);
    } else if (act === 'exec-swap-day') {
      const fromIdx = state.modalDayIdx;
      const toIdx = Number(el.getAttribute('data-target-day'));
      const dayA = vm.tripData?.itinerary?.[fromIdx];
      const dayB = vm.tripData?.itinerary?.[toIdx];
      if (!dayA || !dayB) return;

      const doSwap = () => {
        const tmpItems = dayA.items;
        const tmpTransit = dayA.transit;
        const tmpBackups = dayA.backups || [];
        dayA.items = dayB.items;
        dayA.transit = dayB.transit;
        dayA.backups = dayB.backups || [];
        dayB.items = tmpItems;
        dayB.transit = tmpTransit;
        dayB.backups = tmpBackups;
        if (typeof vm.recalculateDay === 'function') {
          vm.recalculateDay(fromIdx);
          vm.recalculateDay(toIdx);
        }
        closeModal();
        scheduleRender(true);
        showToast(`⇄ 已將 Day ${fromIdx + 1} 與 Day ${toIdx + 1} 整天對調`);
      };

      if (typeof vm.customConfirm === 'function') {
        vm.customConfirm(`確定要將「Day ${fromIdx + 1}」與「Day ${toIdx + 1}」整天的行程對調嗎？`, doSwap);
      } else {
        doSwap();
      }
    } else if (act === 'close-modal') {
      closeModal();
    }
  }

  // ==========================================================================
  // 13. 安全啟動器：等待 Vue 3 實例掛載並以 flush: 'post' 零閃爍接管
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
    loadAutoImgCache();
    injectStyles();
    ensureOverlayDom();

    document.addEventListener('keydown', (e) => {
      if (state.lightbox) {
        if (e.key === 'Escape') {
          closeLightbox();
        } else if (e.key === 'ArrowLeft' && state.lightbox.index > 0) {
          resetLightboxZoom();
          state.lightbox.index -= 1;
          renderLightbox();
        } else if (e.key === 'ArrowRight' && state.lightbox.index < state.lightbox.slides.length - 1) {
          resetLightboxZoom();
          state.lightbox.index += 1;
          renderLightbox();
        }
        return;
      }
      if (e.key === 'Escape' && state.activeModal) {
        if (vm.activeImage) return;
        closeModal();
      }
    });

    // 使用 flush: 'post' 確保切分頁與切天數瞬間零閃爍
    if (typeof vm.$watch === 'function') {
      vm.$watch(() => vm.appState, () => scheduleRender(true), { flush: 'post' });
      vm.$watch(() => vm.currentView, (view) => {
        if (view !== '行程') {
          closeLightbox();
          closeModal();
        }
        scheduleRender(true);
      }, { flush: 'post' });
      vm.$watch(() => vm.activeDayTab, () => {
        closeLightbox();
        closeModal();
        scheduleRender(true);
      }, { flush: 'post' });
      vm.$watch(() => vm.isEditor, (editing) => {
        if (!editing) {
          state.proMode = true;
          state.settingsOpen = false;
          if (state.activeModal && state.activeModal !== 'transit-view') closeModal();
        }
        scheduleRender(true);
      }, { flush: 'post' });
      vm.$watch(() => vm.tripData?.itinerary, () => scheduleRender(false), { deep: true, flush: 'post' });
      vm.$watch(() => vm.tripData?.accommodations, () => scheduleRender(false), { deep: true, flush: 'post' });
      vm.$watch(() => vm.tripData?.transports, () => scheduleRender(false), { deep: true, flush: 'post' });
      vm.$watch(() => vm.tripData?.shoppingList, () => scheduleRender(false), { deep: true, flush: 'post' });
      vm.$watch(() => vm.tripData?.themeColor, () => scheduleRender(false), { flush: 'post' });
      vm.$watch(() => vm.tripData?.tripName, () => scheduleRender(false), { flush: 'post' });
      vm.$watch(() => vm.tripData?.destination, () => scheduleRender(false), { flush: 'post' });
      vm.$watch(() => vm.tripData?.startDate, () => scheduleRender(false), { flush: 'post' });
      vm.$watch(() => vm.tripData?.endDate, () => scheduleRender(false), { flush: 'post' });
      vm.$watch(() => vm.tripData?.modules, () => scheduleRender(false), { deep: true, flush: 'post' });
      vm.$watch(() => vm.visibleTabs, () => scheduleRender(false), { deep: true, flush: 'post' });
      vm.$watch(() => vm.currentWeather, () => scheduleRender(false), { deep: true, flush: 'post' });
      vm.$watch(() => vm.weatherLoading, () => scheduleRender(false), { flush: 'post' });
      vm.$watch(() => vm.companionSummaryText, () => scheduleRender(false), { flush: 'post' });
      vm.$watch(() => vm.tripCountdownBadge, () => scheduleRender(false), { deep: true, flush: 'post' });
    } else {
      setInterval(() => {
        if (vm.appState === 'TRIP') {
          renderCompactHeaderNow(0);
          if (vm.currentView === '行程') renderItineraryStageNow(0);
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
