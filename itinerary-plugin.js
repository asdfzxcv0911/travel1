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
 *   7. ⚡ Vue post-flush 零閃爍同步渲染 ＋ 預覽與親友分享連結徹底隱藏原始版面切換 ＋ 鎖定背景大圖滑動燈箱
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

  // 風格 A：6 種護眼粉彩微標籤色票（供「⭐ 我的常用標籤」自由挑選）
  const PREFIX_COLOR_PALETTES = [
    { key: 'sky',    name: '天空藍', bg: '#f0f9ff', border: '#7dd3fc', text: '#0369a1' },
    { key: 'indigo', name: '夜空靛', bg: '#eef2ff', border: '#a5b4fc', text: '#3730a3' },
    { key: 'orange', name: '暖陽橘', bg: '#fff7ed', border: '#fdba74', text: '#c2410c' },
    { key: 'pink',   name: '櫻花粉', bg: '#fdf2f8', border: '#f9a8d4', text: '#be185d' },
    { key: 'green',  name: '抹茶綠', bg: '#ecfdf5', border: '#6ee7b7', text: '#047857' },
    { key: 'purple', name: '薰衣草', bg: '#f5f3ff', border: '#c4b5fd', text: '#6d28d9' }
  ];

  // 風格 A：5 大類旅遊前置提示詞庫（已補齊停車場、加油/充電、休息站、住宿、超市）
  const PREFIX_TAG_GROUPS = [
    {
      label: '🚗 交通自駕',
      colorKey: 'sky',
      bg: '#f0f9ff', border: '#7dd3fc', text: '#0369a1',
      tags: ['停車場', '搭機', '取車', '還車', '加油/充電', '休息站', '搭車/船']
    },
    {
      label: '🏨 住宿行李',
      colorKey: 'indigo',
      bg: '#eef2ff', border: '#a5b4fc', text: '#3730a3',
      tags: ['住宿', '入住', '退房', '寄放行李']
    },
    {
      label: '🍽️ 餐飲美食',
      colorKey: 'orange',
      bg: '#fff7ed', border: '#fdba74', text: '#c2410c',
      tags: ['早餐', '午餐', '下午茶', '晚餐', '宵夜', '咖啡/甜點']
    },
    {
      label: '🛍️ 購物採買',
      colorKey: 'pink',
      bg: '#fdf2f8', border: '#f9a8d4', text: '#be185d',
      tags: ['購物', '超市', '伴手禮', '藥妝', '免稅']
    },
    {
      label: '✨ 特色體驗',
      colorKey: 'green',
      bg: '#ecfdf5', border: '#6ee7b7', text: '#047857',
      tags: ['必去', '泡湯', '夜景', '體驗']
    }
  ];

  const CATEGORY_ART_BG = {
    '📸': 'linear-gradient(135deg, #dcfce7, #bbf7d0)',
    '🍽️': 'linear-gradient(135deg, #ffedd5, #fed7aa)',
    '🚗': 'linear-gradient(135deg, #e0f2fe, #bae6fd)',
    '🛍️': 'linear-gradient(135deg, #fce7f3, #fbcfe8)',
    '🎡': 'linear-gradient(135deg, #f3e8ff, #e9d5ff)',
    '🏨': 'linear-gradient(135deg, #e0e7ff, #c7d2fe)',
    '🔵': 'linear-gradient(135deg, #f1f5f9, #e2e8f0)'
  };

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
    lightbox: null,            // { dayIdx, itemIdx, title, slides, index, zoom, panX, panY, fromDraft }
    lbTouch: {
      startX: 0, startY: 0, dragging: false, dragX: 0, dragY: 0,
      pinchDist: 0, pinchZoom: 1, lastTap: 0
    },
    scrollLocked: false,
    fixedBodyLocked: false,
    savedScrollY: 0,
    microQueued: false,
    lastStageHtml: '',
    lastHeaderHtml: '',
    toastTimer: null,
    bodyPrevOverflow: '',
    htmlPrevOverflow: '',
    nativeViewEl: null,
    nativeHeaderEl: null,
    autoJumpedTripKey: '',
    lastAutoSyncSig: '',       // 自動連動來源指紋，避免重複巡檢
    isSyncingExternal: false,  // 防遞迴同步保護鎖
    briefFilter: 'key',        // 'key' (重點精選) | 'strict' (僅重要/預約) | 'allNoTransit' (全部去交通)
    briefShowHotel: true,      // 簡表每日底部是否顯示當晚住宿
    briefDockTimer: null
  };

  let overlayRootEl = null;
  let toastEl = null;
  let modalHostEl = null;
  let lightboxHostEl = null;
  let fallbackBriefBtnEl = null;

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

  function copyText(text) {
    const str = String(text || '').trim();
    if (!str) return Promise.resolve(false);
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(str).then(() => true).catch(() => fallbackCopyText(str));
    }
    return Promise.resolve(fallbackCopyText(str));
  }

  function fallbackCopyText(str) {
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

  function formatBriefShortDate(dateStr) {
    if (!dateStr) return '';
    const str = String(dateStr).trim();
    // 優先匹配 4 碼年份後的月/日（修正 2027/01/23 誤抓成 27/01 的問題）
    const ymd = str.match(/\d{4}[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    const mdMatch = ymd || str.match(/(?:^|[^\d])(\d{1,2})[\/\-](\d{1,2})(?!\d)/);
    const wk = str.match(/(?:星期|週|周)([日一二三四五六])/) || str.match(/[（(]([日一二三四五六])[）)]/);
    const md = mdMatch
      ? `${mdMatch[1].padStart(2, '0')}/${mdMatch[2].padStart(2, '0')}`
      : str.split(' ')[0];
    return wk ? `${md} (${wk[1]})` : md;
  }

  /**
   * 讀取行程雲端儲存的「⭐ 我的常用標籤」清單
   */
  function getCustomPrefixTags() {
    const raw = state.vm?.tripData?.customPrefixTags;
    if (!Array.isArray(raw)) return [];
    return raw.filter(item => item && String(item.text || '').trim());
  }

  function getPrefixPaletteByKey(key) {
    return PREFIX_COLOR_PALETTES.find(p => p.key === key) || PREFIX_COLOR_PALETTES[5];
  }

  /**
   * 查詢前置提示詞專屬柔和配色（先查自訂常用庫，再查內建庫，保底優雅紫藍）
   */
  function getPrefixTagTone(tagStr) {
    const clean = String(tagStr || '').trim();
    const customHit = getCustomPrefixTags().find(c => String(c.text || '').trim() === clean);
    if (customHit) {
      const pal = getPrefixPaletteByKey(customHit.colorKey);
      return { bg: pal.bg, border: pal.border, text: pal.text, isPreset: false, isCustomSaved: true };
    }
    for (const grp of PREFIX_TAG_GROUPS) {
      if (grp.tags.includes(clean)) {
        return { bg: grp.bg, border: grp.border, text: grp.text, isPreset: true, isCustomSaved: false };
      }
    }
    return { bg: '#f5f3ff', border: '#c4b5fd', text: '#6d28d9', isPreset: false, isCustomSaved: false };
  }

  /**
   * 風格 A：渲染柔和彩色微標籤（無設定時回傳空字串，絕不佔版面）
   */
  function renderPrefixTagHtml(tagStr, compact = false) {
    const clean = String(tagStr || '').trim();
    if (!clean) return '';
    const tone = getPrefixTagTone(clean);
    const cls = compact ? 'sip-prefix-tag sip-prefix-tag-sm' : 'sip-prefix-tag';
    return `<span class="${cls}" style="background:${tone.bg};border-color:${tone.border};color:${tone.text};">${esc(clean)}</span>`;
  }

  /**
   * 方案 A（日系粉彩手帳風）智慧調色引擎：
   * 安全解析 3/6/8 碼 Hex 或 rgb(...)，並一律轉為標準 rgb() 避免漸層失效導致白字隱形；
   * 若選到過淺的顏色，自動加重深色調和，確保日頭卡白字永遠高對比清晰。
   */
  function hexToRgb(colorStr) {
    const raw = String(colorStr || '').trim();
    if (!raw) return { r: 14, g: 165, b: 233 };

    const rgbM = raw.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i);
    if (rgbM) {
      return {
        r: Math.min(255, Math.max(0, Number(rgbM[1]))),
        g: Math.min(255, Math.max(0, Number(rgbM[2]))),
        b: Math.min(255, Math.max(0, Number(rgbM[3])))
      };
    }

    const clean = raw.replace('#', '');
    let hex6 = '';
    if (/^[0-9a-f]{3}$/i.test(clean)) {
      hex6 = clean.split('').map(c => c + c).join('');
    } else if (/^[0-9a-f]{6}$/i.test(clean)) {
      hex6 = clean;
    } else if (/^[0-9a-f]{8}$/i.test(clean)) {
      hex6 = clean.slice(0, 6);
    } else {
      return { r: 14, g: 165, b: 233 };
    }
    const num = parseInt(hex6, 16);
    if (isNaN(num)) return { r: 14, g: 165, b: 233 };
    return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
  }

  function hexRgba(colorStr, alpha) {
    const { r, g, b } = hexToRgb(colorStr);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function mixRgb(rgb, target, ratio) {
    const r = Math.round(rgb.r + (target.r - rgb.r) * ratio);
    const g = Math.round(rgb.g + (target.g - rgb.g) * ratio);
    const b = Math.round(rgb.b + (target.b - rgb.b) * ratio);
    return `rgb(${r}, ${g}, ${b})`;
  }

  function buildDayPalette(colorStr) {
    const rgb = hexToRgb(colorStr);
    const baseRgb = `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
    const lum = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
    const isLight = lum > 0.62;
    // 淺色系（如淡黃、淡粉、純白）自動加重對比，確保漸層日頭卡與白字絕不淡化隱形
    const dark = mixRgb(rgb, { r: 15, g: 23, b: 42 }, isLight ? 0.54 : 0.24);
    const mid = isLight ? mixRgb(rgb, { r: 15, g: 23, b: 42 }, 0.4) : baseRgb;
    const light = isLight ? mixRgb(rgb, { r: 15, g: 23, b: 42 }, 0.26) : mixRgb(rgb, { r: 255, g: 255, b: 255 }, 0.14);
    const textAccent = isLight ? mixRgb(rgb, { r: 15, g: 23, b: 42 }, 0.44) : baseRgb;
    return {
      base: baseRgb,
      fallbackBg: mid,
      textAccent,
      grad: `linear-gradient(135deg, ${dark} 0%, ${mid} 58%, ${light} 100%)`,
      washBg: hexRgba(colorStr, 0.08),
      washBorder: hexRgba(colorStr, 0.24),
      cardBorder: hexRgba(colorStr, 0.28),
      cardShadow: `0 3px 12px ${hexRgba(colorStr, 0.09)}`,
      pillBg: hexRgba(colorStr, 0.12),
      pillBorder: hexRgba(colorStr, 0.3),
      heroShadow: `0 6px 18px ${hexRgba(colorStr, 0.18)}`
    };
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

  function formatMinToHHMM(totalMins) {
    const t = ((Math.round(totalMins) % 1440) + 1440) % 1440;
    const h = Math.floor(t / 60);
    const m = t % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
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

  /**
   * 彈性錨點時間重算引擎：
   * - 未鎖定站點：自動順延接續前站結束時間 ＋ 交通時間
   * - 已鎖定站點 (item.lockTime = true)：穩穩維持原本開始時間不被推歪
   */
  function recalculateDayFlexible(dayIdx) {
    const day = state.vm?.tripData?.itinerary?.[dayIdx];
    if (!day || !Array.isArray(day.items) || day.items.length === 0) return;
    if (!Array.isArray(day.transit)) day.transit = [];

    let prevEndMin = null;
    for (let i = 0; i < day.items.length; i++) {
      const it = day.items[i];
      if (!it) continue;
      const stay = Math.max(0, calcStayFromItem(it));
      it.stay = stay;
      const prevTrDur = (i > 0 && day.transit[i - 1])
        ? Math.max(0, parseInt(day.transit[i - 1].duration, 10) || 0)
        : 0;

      let startMin;
      if (i === 0 || it.lockTime) {
        const parsed = parseHHMMToMin(it.startTime);
        startMin = parsed !== null ? parsed : (prevEndMin !== null ? prevEndMin + prevTrDur : 540);
      } else {
        startMin = prevEndMin !== null ? (prevEndMin + prevTrDur) : (parseHHMMToMin(it.startTime) ?? 540);
      }

      it.startTime = formatMinToHHMM(startMin);
      const endMin = startMin + stay;
      it.endTime = formatMinToHHMM(endMin);
      prevEndMin = endMin;
    }
  }

  /**
   * 計算兩站之間的彈性空檔（正數）或撞車晚到分鐘數（負數）
   */
  function getSegmentGapMins(day, idx) {
    const cur = day?.items?.[idx];
    const next = day?.items?.[idx + 1];
    if (!cur || !next) return 0;
    const curStart = parseHHMMToMin(cur.startTime);
    const nextStart = parseHHMMToMin(next.startTime);
    if (curStart === null || nextStart === null) return 0;
    const curEnd = parseHHMMToMin(cur.endTime) ?? (curStart + calcStayFromItem(cur));
    const trDur = Math.max(0, parseInt(day?.transit?.[idx]?.duration, 10) || 0);
    const diff = nextStart - (curEnd + trDur);
    // 排除跨午夜誤判
    if (Math.abs(diff) > 720) return 0;
    return diff;
  }

  function parseYMDLocal(dateStr) {
    if (!dateStr) return null;
    const m = String(dateStr).trim().match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return isNaN(d.getTime()) ? null : d;
  }

  function ensureAutoSyncConfig() {
    const td = state.vm?.tripData;
    if (!td) return { flight: true, rental: true, hotel: true, ignoredIds: [] };
    if (!td.autoSyncConfig || typeof td.autoSyncConfig !== 'object') {
      td.autoSyncConfig = { flight: true, rental: true, hotel: true, ignoredIds: [] };
    }
    if (td.autoSyncConfig.flight === undefined) td.autoSyncConfig.flight = true;
    if (td.autoSyncConfig.rental === undefined) td.autoSyncConfig.rental = true;
    if (td.autoSyncConfig.hotel === undefined) td.autoSyncConfig.hotel = true;
    if (!Array.isArray(td.autoSyncConfig.ignoredIds)) td.autoSyncConfig.ignoredIds = [];
    return td.autoSyncConfig;
  }

  /**
   * 🛂 跨模組連動：自動由【航班】第 1 筆去程與【住宿】第 1 晚補齊【入境卡小抄】空白欄位
   * （只填空白欄位，絕不覆蓋使用者已手動修改過的內容）
   */
  function autoFillEmergencyFromTrip() {
    const vm = state.vm;
    const td = vm?.tripData;
    if (!vm?.isEditor || vm.appState !== 'TRIP' || !td) return;

    const flights = Array.isArray(td.flights) ? td.flights.filter(Boolean) : [];
    const hotels = Array.isArray(td.accommodations) ? td.accommodations.filter(Boolean) : [];
    if (flights.length === 0 && hotels.length === 0) return;

    if (!td.emergencyInfo || typeof td.emergencyInfo !== 'object') {
      td.emergencyInfo = {};
    }
    const em = td.emergencyInfo;

    const firstOut = flights.find(f => (f.bound || '去程') === '去程') || flights[0];
    if (firstOut && !String(em.flightNo || '').trim()) {
      const code = String(firstOut.bookingRef || firstOut.flightNo || '').trim().toUpperCase();
      if (code) em.flightNo = code;
    }

    const firstHotel = hotels[0];
    if (firstHotel) {
      if (!String(em.hotelName || '').trim()) {
        const hName = [firstHotel.nameEn, firstHotel.name].filter(Boolean).join(' / ');
        if (hName) em.hotelName = hName;
      }
      if (!String(em.hotelAddress || '').trim() && String(firstHotel.address || '').trim()) {
        em.hotelAddress = String(firstHotel.address).trim();
      }
      if (!String(em.hotelPhone || '').trim() && String(firstHotel.phone || '').trim()) {
        em.hotelPhone = String(firstHotel.phone).trim();
      }
    }
  }

  /**
   * ✨ 跨模組彈性自動連動（2A）：
   * 將【航班】【住宿】【租車】自動帶入對應 Day N 行程時間軸，並內建 3 道彈性安全鎖：
   *   1. 刪除過一次就記進 ignoredIds，絕不再生
   *   2. 手動修改過就標記 autoSyncCustomized，絕不覆蓋
   *   3. 舊行程若該天已有同名班號／飯店／取還車紀錄則智慧跳過，絕不重複建立
   */
  function syncExternalToItinerary(force = false) {
    const vm = state.vm;
    const td = vm?.tripData;
    if (!vm || vm.appState !== 'TRIP' || !vm.isEditor || vm.isSetup || !td) return;
    if (state.isSyncingExternal) return;

    const itinerary = Array.isArray(td.itinerary) ? td.itinerary : [];
    const startObj = parseYMDLocal(td.startDate);
    if (!startObj || itinerary.length === 0) return;

    const cfg = ensureAutoSyncConfig();
    const flights = Array.isArray(td.flights) ? td.flights : [];
    const hotels = Array.isArray(td.accommodations) ? td.accommodations : [];
    const transports = Array.isArray(td.transports) ? td.transports : [];

    const sig = JSON.stringify({
      s: td.startDate,
      len: itinerary.length,
      cfg,
      fl: flights.map(f => [f?.id, f?.bound, f?.depDate, f?.depTime, f?.arrTime, f?.airline, f?.bookingRef, f?.depCode, f?.arrCode]),
      ht: hotels.map(h => [h?.id, h?.name, h?.nameEn, h?.dateRange, h?.checkInTime, h?.checkOutTime, h?.bookingRef]),
      tr: transports.map(t => [t?.id, t?.type, t?.name, t?.rentalCompany, t?.branchName, t?.depDate, t?.depTime, t?.arrDate, t?.arrTime, t?.bookingRef])
    });

    if (!force && state.lastAutoSyncSig === sig) return;
    state.lastAutoSyncSig = sig;
    state.isSyncingExternal = true;

    try {
      const startMs = startObj.getTime();
      const getDayIdx = (dateStr) => {
        const d = parseYMDLocal(dateStr);
        if (!d) return -1;
        const idx = Math.round((d.getTime() - startMs) / 86400000);
        return (idx >= 0 && idx < itinerary.length) ? idx : -1;
      };

      const candidates = [];

      // 1. ✈️ 航班
      if (cfg.flight) {
        flights.forEach((f, idx) => {
          if (!f || !f.depDate) return;
          const dIdx = getDayIdx(f.depDate);
          if (dIdx < 0) return;
          const code = String(f.bookingRef || '').trim().toUpperCase();
          const airline = String(f.airline || '').split(' ')[0].trim();
          const route = (f.depCode && f.arrCode) ? `（${f.depCode.toUpperCase()}➔${f.arrCode.toUpperCase()}）` : '';
          const title = `${airline ? airline + ' ' : ''}${code || (f.bound || '航班')}${route}`.trim();
          const depM = parseHHMMToMin(f.depTime);
          const arrM = parseHHMMToMin(f.arrTime);
          let stay = 120;
          if (depM !== null && arrM !== null) {
            const diff = arrM >= depM ? (arrM - depM) : ((arrM + 1440) - depM);
            if (diff > 0 && diff <= 960) stay = diff;
          }
          candidates.push({
            syncId: `fl_${f.id || idx}`,
            syncType: 'flight',
            dayIdx: dIdx,
            startTime: f.depTime || '09:00',
            stay,
            category: '🚗',
            prefixTag: '搭機',
            activity: title || '搭機出發',
            bookedInfo: code ? `${code} ${f.depTime || ''}`.trim() : (f.bound || ''),
            dedupKeys: [code, airline].filter(k => k && k.length >= 2)
          });
        });
      }

      // 2. 🚗 租車取還
      if (cfg.rental) {
        transports.forEach((tr, idx) => {
          if (!tr || tr.type !== '🚗 租車') return;
          const comp = String(tr.rentalCompany || tr.name || '租車').trim();
          const branch = String(tr.branchName || tr.depLoc || '').trim();
          const ref = String(tr.bookingRef || '').trim();

          const pickDay = getDayIdx(tr.depDate);
          if (pickDay >= 0) {
            candidates.push({
              syncId: `tr_pick_${tr.id || idx}`,
              syncType: 'rental',
              dayIdx: pickDay,
              startTime: tr.depTime || '11:00',
              stay: 30,
              category: '🚗',
              prefixTag: '取車',
              activity: `${comp}${branch && !comp.includes(branch) ? ' ' + branch : ''}`.trim(),
              bookedInfo: ref || (tr.depTime ? `${tr.depTime} 取車` : ''),
              dedupKeys: ['取車', comp].filter(Boolean)
            });
          }

          const dropDay = getDayIdx(tr.arrDate);
          if (dropDay >= 0) {
            const dropLoc = String(tr.arrLoc || branch).trim();
            candidates.push({
              syncId: `tr_drop_${tr.id || idx}`,
              syncType: 'rental',
              dayIdx: dropDay,
              startTime: tr.arrTime || '16:00',
              stay: 30,
              category: '🚗',
              prefixTag: '還車',
              activity: `${comp}${dropLoc && !comp.includes(dropLoc) ? ' ' + dropLoc : ''}`.trim(),
              bookedInfo: ref || (tr.arrTime ? `${tr.arrTime} 還車` : ''),
              dedupKeys: ['還車', comp].filter(Boolean)
            });
          }
        });
      }

      // 3. 🏨 住宿入住 / 退房
      if (cfg.hotel) {
        hotels.forEach((h, idx) => {
          if (!h || !h.dateRange) return;
          const parts = String(h.dateRange).split(/\s*(?:至|~|～|to)\s*/i).map(s => s.trim()).filter(Boolean);
          const hName = String(h.name || h.nameEn || '飯店').trim();
          const ref = String(h.bookingRef || '').trim();

          const inDay = getDayIdx(parts[0]);
          if (inDay >= 0) {
            candidates.push({
              syncId: `ht_in_${h.id || idx}`,
              syncType: 'hotel',
              dayIdx: inDay,
              startTime: h.checkInTime || '15:00',
              stay: 30,
              category: '🏨',
              prefixTag: '入住',
              activity: hName,
              bookedInfo: ref || (h.checkInTime ? `${h.checkInTime} Check-in` : ''),
              dedupKeys: [hName.slice(0, 6), '入住'].filter(Boolean)
            });
          }

          if (parts[1] && parts[1] !== parts[0]) {
            const outDay = getDayIdx(parts[1]);
            if (outDay >= 0) {
              candidates.push({
                syncId: `ht_out_${h.id || idx}`,
                syncType: 'hotel',
                dayIdx: outDay,
                startTime: h.checkOutTime || '10:00',
                stay: 20,
                category: '🏨',
                prefixTag: '退房',
                activity: hName,
                bookedInfo: h.checkOutTime ? `${h.checkOutTime} 前退房` : '',
                dedupKeys: [hName.slice(0, 6), '退房'].filter(Boolean)
              });
            }
          }
        });
      }

      const activeCandidateMap = new Map();
      candidates.forEach(c => {
        if (!cfg.ignoredIds.includes(c.syncId)) {
          activeCandidateMap.set(c.syncId, c);
        }
      });

      const touchedDays = new Set();

      // 步驟 A：移除已關閉類別或已從原模組刪除、且使用者未自訂過的舊連動項
      itinerary.forEach((day, dIdx) => {
        if (!Array.isArray(day?.items)) return;
        for (let i = day.items.length - 1; i >= 0; i--) {
          const it = day.items[i];
          if (!it || !it.autoSyncId) continue;
          const keep = activeCandidateMap.has(it.autoSyncId);
          const typeEnabled = !it.autoSyncType || Boolean(cfg[it.autoSyncType]);
          if ((!keep || !typeEnabled) && !it.autoSyncCustomized) {
            day.items.splice(i, 1);
            if (Array.isArray(day.transit) && day.transit.length > 0) {
              day.transit.splice(Math.max(0, i - 1), 1);
            }
            touchedDays.add(dIdx);
          }
        }
      });

      // 步驟 B：新增或靜默更新連動項目
      activeCandidateMap.forEach((c) => {
        let foundDay = -1;
        let foundIdx = -1;
        for (let d = 0; d < itinerary.length; d++) {
          const arr = itinerary[d]?.items || [];
          const idx = arr.findIndex(it => it && it.autoSyncId === c.syncId);
          if (idx !== -1) {
            foundDay = d;
            foundIdx = idx;
            break;
          }
        }

        if (foundDay !== -1) {
          const existing = itinerary[foundDay].items[foundIdx];
          if (existing.autoSyncCustomized) return; // 尊重手改，絕不覆蓋！

          // 若日期改到別天，平順移過去
          if (foundDay !== c.dayIdx) {
            itinerary[foundDay].items.splice(foundIdx, 1);
            if (Array.isArray(itinerary[foundDay].transit) && itinerary[foundDay].transit.length > 0) {
              itinerary[foundDay].transit.splice(Math.max(0, foundIdx - 1), 1);
            }
            touchedDays.add(foundDay);
            foundDay = -1;
          } else {
            let changed = false;
            if (existing.activity !== c.activity) { existing.activity = c.activity; changed = true; }
            if (existing.startTime !== c.startTime) { existing.startTime = c.startTime; changed = true; }
            if (existing.prefixTag !== c.prefixTag) { existing.prefixTag = c.prefixTag; changed = true; }
            if ((existing.bookedInfo || '') !== (c.bookedInfo || '')) { existing.bookedInfo = c.bookedInfo || false; changed = true; }
            if (changed) touchedDays.add(foundDay);
            return;
          }
        }

        // 檢查該天是否已有使用者自己手動打過的同事件（避免對既有行程重複插入）
        const targetDay = itinerary[c.dayIdx];
        if (!targetDay) return;
        if (!Array.isArray(targetDay.items)) targetDay.items = [];
        if (!Array.isArray(targetDay.transit)) targetDay.transit = [];

        const alreadyManual = targetDay.items.some(it => {
          if (!it || it.autoSyncId) return false;
          const hay = `${it.prefixTag || ''} ${it.activity || ''} ${it.bookedInfo || ''}`.toLowerCase();
          if (c.syncType === 'flight' && c.dedupKeys[0] && hay.includes(c.dedupKeys[0].toLowerCase())) return true;
          if (c.syncType === 'rental' && hay.includes(c.prefixTag)) return true;
          if (c.syncType === 'hotel' && c.dedupKeys[0] && hay.includes(c.dedupKeys[0].toLowerCase()) &&
              (hay.includes(c.prefixTag) || (it.category === '🏨' && c.prefixTag === '入住'))) return true;
          return false;
        });
        if (alreadyManual) return;

        const newItem = {
          id: genId('sync_'),
          autoSyncId: c.syncId,
          autoSyncType: c.syncType,
          autoSyncCustomized: false,
          lockTime: true,
          startTime: c.startTime,
          endTime: formatMinToHHMM((parseHHMMToMin(c.startTime) ?? 540) + c.stay),
          stay: c.stay,
          category: c.category,
          prefixTag: c.prefixTag,
          activity: c.activity,
          isImportant: false,
          inSummary: c.syncType !== 'hotel',
          bookedInfo: c.bookedInfo || false,
          operatingHours: false,
          tickets: false,
          memo: false,
          map: false,
          link: false,
          images: false,
          focus: 'center'
        };

        const targetMin = parseHHMMToMin(c.startTime) ?? 540;
        let insertAt = targetDay.items.findIndex(it => (parseHHMMToMin(it?.startTime) ?? 9999) > targetMin);
        if (insertAt === -1) insertAt = targetDay.items.length;

        targetDay.items.splice(insertAt, 0, newItem);
        if (targetDay.items.length > 1) {
          const trInsertAt = Math.min(Math.max(0, insertAt - 1), targetDay.transit.length);
          targetDay.transit.splice(trInsertAt, 0, { method: '走路', duration: 0, customMethod: '', steps: [] });
        }
        touchedDays.add(c.dayIdx);
      });

      touchedDays.forEach(dIdx => recalculateDayFlexible(dIdx));
    } catch (err) {
      console.error('[itinerary-plugin] syncExternalToItinerary error:', err);
    } finally {
      state.isSyncingExternal = false;
    }
  }

  /**
   * 清除舊版自動抓圖殘留的本機快取（確保只顯示使用者親手上傳的照片）
   */
  function clearLegacyAutoImgCache() {
    try {
      ['smarttravel_auto_img_cache_v1', 'smarttravel_spot_auto_imgs_v1'].forEach(k => {
        localStorage.removeItem(k);
      });
    } catch (e) {}
  }

  /**
   * 取得景點相簿封面與全螢幕滑動燈箱清單
   */
  function getSpotGalleryData(item) {
    const imgs = Array.isArray(item?.images) ? item.images.filter(Boolean) : [];
    const slides = imgs.map((url, idx) => ({
      url,
      caption: `${item?.activity || '景點照片'}（第 ${idx + 1} / ${imgs.length} 張）`,
      userIdx: idx
    }));
    return { cover: slides[0] || null, slides };
  }

  /**
   * 建立 Google Maps 搜尋備援網址
   */
  function buildMapsSearchUrl(activity, destination) {
    const q = String(activity || '')
      .replace(/[（(【\[][^）)\]】]*[）)\]】]/g, '')
      .trim();
    if (!q) return '';
    const dest = String(destination || '').split(/[・、,，／]/).pop().trim();
    const full = dest && !q.includes(dest) ? `${dest} ${q}` : q;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(full)}`;
  }

  /**
   * 方案 A：智慧解析站點自動導航起訖點（優先抓取已貼 Maps 網址之座標或精準地名，否則清洗括號備註）
   */
  function extractAutoNavPoint(item, destination) {
    const mapUrl = item?.map && item.map !== false ? String(item.map).trim() : '';
    if (mapUrl) {
      const coord = mapUrl.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
      if (coord) {
        return {
          query: `${coord[1]},${coord[2]}`,
          display: `📍 地圖座標 (${Number(coord[1]).toFixed(4)}, ${Number(coord[2]).toFixed(4)})`
        };
      }
      const qCoord = mapUrl.match(/[?&](?:q|query)=(-?\d+\.\d+),(-?\d+\.\d+)/);
      if (qCoord) {
        return {
          query: `${qCoord[1]},${qCoord[2]}`,
          display: `📍 地圖座標 (${Number(qCoord[1]).toFixed(4)}, ${Number(qCoord[2]).toFixed(4)})`
        };
      }
      const placeM = mapUrl.match(/\/place\/([^\/@?]+)/);
      if (placeM && placeM[1]) {
        try {
          const decoded = decodeURIComponent(placeM[1].replace(/\+/g, ' '));
          return { query: decoded, display: decoded };
        } catch (e) {}
      }
    }
    const cleaned = String(item?.activity || '')
      .replace(/[（(【\[][^）)\]】]*[）)\]】]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    const dest = String(destination || '').split(/[・、,，／]/).pop().trim();
    const query = cleaned ? (dest && !cleaned.includes(dest) ? `${dest} ${cleaned}` : cleaned) : (dest || '地點');
    return {
      query,
      display: cleaned || String(item?.activity || '未命名地點')
    };
  }

  function resolveTransitNavInfo(fromItem, toItem, tr, destination) {
    const meta = getTransitMeta(tr?.method, tr?.customMethod);
    const customO = String(tr?.customOrigin || '').trim();
    const customD = String(tr?.customDestination || '').trim();
    const autoO = extractAutoNavPoint(fromItem, destination);
    const autoD = extractAutoNavPoint(toItem, destination);
    const originQuery = customO || autoO.query;
    const destQuery = customD || autoD.query;
    return {
      url: `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(originQuery)}&destination=${encodeURIComponent(destQuery)}&travelmode=${meta.mapsMode || 'transit'}`,
      originDisplay: customO || autoO.display,
      destDisplay: customD || autoD.display,
      hasCustom: Boolean(customO || customD)
    };
  }

  /**
   * 跨頁比對【購物】必買清單，在行程卡片上自動顯示「🛍️ 本站必買 (N)」
   */
  function textContainsKeyword(hayRaw, kwRaw) {
    if (!hayRaw || !kwRaw) return false;
    const hay = String(hayRaw).toLowerCase().trim();
    const kw = String(kwRaw).toLowerCase().trim();
    if (!hay || !kw) return false;
    if (/^[a-z0-9\s\-_]+$/.test(kw) && kw.replace(/[^a-z0-9]/g, '').length <= 3) {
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

    const tokens = store.split(/[\/／、,，|｜&＆+＋]+/).map(s => s.trim()).filter(s => s.length >= 2);
    for (const tk of tokens) {
      if (textContainsKeyword(actLow, tk)) return true;
      const core = activity.replace(/[\s(（【\[].*$/, '').trim();
      if (core.length >= 2 && textContainsKeyword(tk, core)) return true;
    }
    for (const grp of STORE_ALIAS_GROUPS) {
      if (grp.some(a => textContainsKeyword(storeLow, a)) && grp.some(a => textContainsKeyword(actLow, a))) return true;
    }
    for (const rule of GENERIC_CATEGORY_RULES) {
      if (rule.storeKeywords.some(k => textContainsKeyword(storeLow, k)) &&
          rule.activityKeywords.some(k => textContainsKeyword(actLow, k))) return true;
    }
    return false;
  }

  function getShoppingMatchInfo(activityName) {
    const list = Array.isArray(state.vm?.tripData?.shoppingList) ? state.vm.tripData.shoppingList : [];
    if (!activityName || list.length === 0) return null;
    const matches = list.filter(it => it && it.store && doesStoreMatchActivity(it.store, activityName));
    if (matches.length === 0) return null;
    const unchecked = matches.filter(it => !it.isChecked).length;
    return { total: matches.length, unchecked, allDone: unchecked === 0 };
  }

  /**
   * 判斷今天是否正好落在旅程天數中，並於進行程時自動切換至「今日 Day N」
   */
  function getTodayDayIndex() {
    const td = state.vm?.tripData;
    const startObj = parseYMDLocal(td?.startDate);
    const totalDays = Array.isArray(td?.itinerary) ? td.itinerary.length : 0;
    if (!startObj || totalDays <= 0) return -1;
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const diff = Math.round((todayStart - startObj.getTime()) / 86400000);
    return (diff >= 0 && diff < totalDays) ? diff : -1;
  }

  function tryAutoSelectToday() {
    const vm = state.vm;
    if (!vm || vm.appState !== 'TRIP') return;
    const tripKey = `${vm.currentTripId || ''}|${vm.tripData?.startDate || ''}`;
    if (!tripKey || state.autoJumpedTripKey === tripKey) return;
    const todayIdx = getTodayDayIndex();
    if (todayIdx >= 0) {
      state.autoJumpedTripKey = tripKey;
      vm.activeDayTab = todayIdx;
    }
  }

  // ==========================================================================
  // 3. 獨立樣式注入（#sip-compact-header / #sip-inline-stage / #sip-overlay-root）
  // ==========================================================================
  function injectStyles() {
    if (document.getElementById('sip-plugin-styles')) return;
    const style = document.createElement('style');
    style.id = 'sip-plugin-styles';
    style.textContent = `
      /* 隱藏原生行程與原生 Header 區塊（保留 Vue DOM 供編輯者隨時切回） */
      [data-sip-hidden="1"] {
        display: none !important;
      }

      /* 確保主程式的刪除確認／提示視窗永遠浮在所有外掛編輯視窗之上 */
      #app .fixed.inset-0[class*="z-[500]"],
      #app .fixed.inset-0[class*="z-[999]"] {
        z-index: 880 !important;
      }

      /* 緊湊模式下縮減上方主內容頂距，手機第一屏多看 1~2 站 */
      body.sip-compact-trip .max-w-5xl.pb-12 {
        padding-top: 8px !important;
      }
      @media (min-width: 768px) {
        body.sip-compact-trip .max-w-5xl.pb-12 {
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

      /* 方案 A：緊湊型上半部 Header（維持透明底色，讓背景淡化封面圖完整透出） */
      #sip-compact-header {
        display: block !important;
        opacity: 1 !important;
        visibility: visible !important;
        position: relative;
        z-index: 10;
        width: 100%;
        background: transparent;
      }
      .sip-hdr-wrap {
        max-width: 64rem;
        margin: 0 auto;
        padding: 7px 12px 0;
      }
      @media (min-width: 640px) {
        .sip-hdr-wrap { padding: 8px 24px 0; }
      }
      @media (min-width: 1024px) {
        .sip-hdr-wrap { padding: 9px 32px 0; }
      }
      .sip-hdr-row1 {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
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
      .sip-hdr-weather {
        flex-shrink: 0;
        display: inline-flex;
        align-items: center;
        gap: 3px;
        background: #f0f9ff;
        border: 1px solid #bae6fd;
        color: #0369a1;
        border-radius: 999px;
        padding: 1.5px 7px;
        font-size: 11px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
      }
      .sip-hdr-weather:hover { background: #e0f2fe; }
      .sip-hdr-weather.sip-loading { cursor: default; opacity: 0.78; }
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
        border-radius: 999px;
        padding: 2px 8px;
        font-size: 11px;
        font-weight: 900;
        border: 1px solid;
        cursor: pointer;
        white-space: nowrap;
        transition: filter 0.14s ease;
      }
      .sip-hdr-chip:hover { filter: brightness(0.96); }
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
        line-height: 1.25;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      @media (min-width: 768px) {
        .sip-hdr-title { font-size: 23px; }
      }
      .sip-hdr-sub {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
        margin-top: 2px;
        font-size: 11.5px;
        font-weight: 800;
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
        background: rgba(248, 250, 252, 0.76);
        border-top: 1px solid rgba(241, 245, 249, 0.75);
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
        display: inline-flex;
        align-items: center;
        gap: 5px;
        box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
        transition: all 0.14s ease;
      }
      .sip-hdr-day-pill:hover { filter: brightness(0.96); }
      .sip-hdr-day-pill.sip-active {
        background: var(--theme-color, #e91e63);
        border-color: var(--theme-color, #e91e63);
        color: #ffffff;
        box-shadow: 0 2px 6px rgba(15, 23, 42, 0.15);
      }
      .sip-hdr-day-dot {
        width: 7px;
        height: 7px;
        border-radius: 999px;
        flex-shrink: 0;
      }
      .sip-hdr-day-pill.sip-today:not(.sip-active) {
        box-shadow: 0 0 0 1.5px #10b981;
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

      /* 後台編輯專用：極簡時間鎖圖示 ＋ 精簡空檔與撞車對齊條 */
      .sip-lock-mini {
        border: none;
        background: transparent;
        padding: 0 3px;
        height: 18px;
        border-radius: 5px;
        font-size: 11px;
        line-height: 1;
        cursor: pointer;
        opacity: 0.45;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        transition: opacity 0.14s ease, background 0.14s ease;
      }
      .sip-lock-mini:hover { opacity: 0.9; background: #f1f5f9; }
      .sip-lock-mini.sip-locked {
        opacity: 1;
        background: #fef3c7;
      }
      .sip-gap-line {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
        padding: 0 6px 5px 92px;
      }
      @media (min-width: 640px) {
        .sip-gap-line { padding-left: 111px; }
      }
      .sip-gap-chip {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        padding: 1.5px 8px;
        border-radius: 999px;
        background: #ecfdf5;
        border: 1px solid #a7f3d0;
        color: #047857;
        font-size: 10.5px;
        font-weight: 900;
        white-space: nowrap;
      }
      .sip-late-chip {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        padding: 1.5px 8px;
        border-radius: 999px;
        background: #fff1f2;
        border: 1px solid #fecdd3;
        color: #be123c;
        font-size: 10.5px;
        font-weight: 900;
        white-space: nowrap;
      }
      .sip-align-btn {
        border: none;
        background: #e11d48;
        color: #ffffff;
        border-radius: 999px;
        padding: 2px 9px;
        font-size: 10.5px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
      }
      .sip-align-btn:hover { background: #be123c; }
      .sip-sync-pill {
        border: 1px solid #cbd5e1;
        background: #f8fafc;
        color: #64748b;
        border-radius: 999px;
        padding: 3px 9px;
        font-size: 11px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
      }
      .sip-sync-pill.sip-on {
        background: #ecfdf5;
        border-color: #6ee7b7;
        color: #047857;
      }
      .sip-lock-seg {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 6px;
      }
      .sip-lock-opt {
        border: 1.5px solid #e2e8f0;
        background: #f8fafc;
        color: #475569;
        border-radius: 10px;
        padding: 6px 8px;
        font-size: 11.5px;
        font-weight: 900;
        cursor: pointer;
      }
      .sip-lock-opt.sip-on-auto {
        background: #0284c7;
        border-color: #0284c7;
        color: #ffffff;
      }
      .sip-lock-opt.sip-on-lock {
        background: #d97706;
        border-color: #d97706;
        color: #ffffff;
      }

      /* 每日容器（方案 A：日系淡粉彩手帳外框，換天一眼分明且護眼耐看） */
      .sip-days-stack {
        display: flex;
        flex-direction: column;
        gap: 16px;
      }
      .sip-day-section {
        border-radius: 22px;
        padding: 9px;
        border: 1px solid #e2e8f0;
        transition: background 0.2s ease, border-color 0.2s ease;
      }
      @media (min-width: 640px) {
        .sip-day-section { padding: 12px; border-radius: 24px; }
      }
      /* 🗂️ 三合一緊湊漸層日頭卡（方案 A，附帶實體保底底色防漸層失效） */
      .sip-day-hero {
        position: relative;
        background-color: #0284c7;
        color: #ffffff;
        border: none;
        border-radius: 18px;
        overflow: hidden;
        margin-bottom: 9px;
      }
      .sip-day-glow {
        position: absolute;
        right: -24px;
        top: -32px;
        width: 96px;
        height: 96px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.16);
        pointer-events: none;
      }
      .sip-day-hero-inner {
        position: relative;
        z-index: 2;
        padding: 10px 13px;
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
        background: rgba(255, 255, 255, 0.22);
        border: 1px solid rgba(255, 255, 255, 0.34);
        color: #ffffff;
        font-size: 11.5px;
        font-weight: 900;
        padding: 2px 8px;
        border-radius: 8px;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .sip-day-date {
        font-size: 13.5px;
        font-weight: 900;
        color: #ffffff;
        text-shadow: 0 1px 2px rgba(15, 23, 42, 0.16);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      @media (min-width: 640px) {
        .sip-day-date { font-size: 15px; }
      }
      .sip-today-tag {
        background: rgba(255, 255, 255, 0.94);
        color: #047857;
        border: 1px solid rgba(255, 255, 255, 0.6);
        font-size: 10.5px;
        font-weight: 900;
        padding: 1px 7px;
        border-radius: 999px;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .sip-day-stat {
        font-size: 10.5px;
        font-weight: 900;
        color: #ffffff;
        background: rgba(15, 23, 42, 0.18);
        padding: 2px 8px;
        border-radius: 999px;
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
        border: 1.5px solid rgba(255, 255, 255, 0.42);
        background: rgba(255, 255, 255, 0.22);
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
      .sip-day-hero .sip-tiny-btn,
      .sip-day-hero .sip-tiny-btn.sip-blue {
        border-color: rgba(255, 255, 255, 0.36);
        background: rgba(255, 255, 255, 0.2);
        color: #ffffff;
      }
      .sip-day-hero .sip-tiny-btn:hover,
      .sip-day-hero .sip-tiny-btn.sip-blue:hover {
        background: rgba(255, 255, 255, 0.32);
      }

      /* 住宿與票券精巧膠囊列（漸層日頭卡內採柔光毛玻璃感） */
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
        border: 1px solid rgba(255, 255, 255, 0.28);
        background: rgba(255, 255, 255, 0.18);
        color: #ffffff;
        font-size: 11px;
        font-weight: 800;
        cursor: pointer;
        max-width: 230px;
        transition: background 0.14s ease;
      }
      .sip-meta-chip:hover { background: rgba(255, 255, 255, 0.28); }
      .sip-meta-chip span:last-child {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      /* 本日行程單行折疊摘要 */
      .sip-summary-btn {
        width: 100%;
        border: none;
        border-top: 1px solid rgba(255, 255, 255, 0.22);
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
        gap: 6px;
        min-width: 0;
        flex: 1;
      }
      .sip-summary-tag {
        font-size: 10px;
        font-weight: 900;
        background: rgba(255, 255, 255, 0.22);
        color: #ffffff;
        padding: 1px 6px;
        border-radius: 5px;
        white-space: nowrap;
        flex-shrink: 0;
        margin-top: 1px;
      }
      .sip-summary-text {
        font-size: 11.5px;
        font-weight: 700;
        color: rgba(255, 255, 255, 0.95);
        line-height: 1.45;
      }
      .sip-summary-text.sip-one-line {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .sip-summary-arrow {
        font-size: 10px;
        color: rgba(255, 255, 255, 0.82);
        flex-shrink: 0;
        margin-top: 2px;
        transition: transform 0.2s ease;
      }
      .sip-summary-arrow.sip-rot { transform: rotate(180deg); }

      /* 📍 精實景點卡片（方案 A：純淨白卡面 ＋ 左側當日柔彩飾條 ＋ 淡彩陰影） */
      .sip-spot-card {
        position: relative;
        overflow: hidden;
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 18px;
        padding: 10px 10px 10px 13px;
        display: flex;
        align-items: stretch;
        gap: 10px;
        box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04);
        transition: border-color 0.16s ease, box-shadow 0.16s ease;
      }
      .sip-spot-bar {
        position: absolute;
        left: 0;
        top: 10px;
        bottom: 10px;
        width: 3.5px;
        border-radius: 0 999px 999px 0;
        pointer-events: none;
      }
      @media (min-width: 640px) {
        .sip-spot-card { padding: 12px 14px 12px 17px; gap: 13px; }
      }
      .sip-spot-card.sip-editable:hover {
        filter: brightness(0.995);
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
      /* 開啟編輯視窗或大圖時暫停底層跑馬燈動畫，徹底消除 GPU 合成閃爍 */
      body.sip-modal-open .smp-track,
      body.sip-modal-open .marquee-track {
        animation-play-state: paused !important;
      }

      .sip-lb-backdrop {
        position: fixed;
        inset: 0;
        z-index: 820;
        background: rgba(2, 6, 23, 0.96);
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        color: #ffffff;
        overscroll-behavior: contain;
        touch-action: none;
        user-select: none;
        -webkit-user-select: none;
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

      /* 風格 A：景點前置提示詞彩色微標籤 */
      .sip-prefix-tag {
        display: inline-flex;
        align-items: center;
        padding: 1px 6px;
        margin-right: 5px;
        border-radius: 6px;
        border: 1px solid;
        font-size: 10.5px;
        font-weight: 900;
        line-height: 1.25;
        vertical-align: 1px;
        white-space: nowrap;
      }
      .sip-prefix-tag-sm {
        padding: 0 5px;
        margin-right: 4px;
        font-size: 9.5px;
        border-radius: 5px;
        vertical-align: 0;
      }

      /* 編輯彈窗內：前置提示詞勾選器樣式 */
      .sip-ptag-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
      }
      .sip-ptag-clear {
        border: 1px solid #cbd5e1;
        background: #f8fafc;
        color: #64748b;
        border-radius: 999px;
        padding: 2px 9px;
        font-size: 10.5px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
      }
      .sip-ptag-clear.sip-active {
        background: #0f172a;
        border-color: #0f172a;
        color: #ffffff;
      }
      .sip-ptag-groups {
        display: flex;
        flex-direction: column;
        gap: 7px;
      }
      .sip-ptag-glbl {
        font-size: 10px;
        font-weight: 800;
        color: #94a3b8;
        margin-bottom: 4px;
      }
      .sip-ptag-wrap {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
      }
      .sip-ptag-btn {
        border: 1px solid;
        border-radius: 999px;
        padding: 3px 9px;
        font-size: 11px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
        transition: filter 0.12s ease;
      }
      .sip-ptag-btn:hover { filter: brightness(0.95); }
      .sip-ptag-custom-row {
        display: flex;
        align-items: center;
        gap: 5px;
        padding-top: 7px;
        border-top: 1px dashed #e2e8f0;
      }
      .sip-ptag-custom-box {
        background: #faf5ff;
        border: 1.5px solid #ddd6fe;
        border-radius: 12px;
        padding: 9px 10px;
        margin-bottom: 8px;
        display: flex;
        flex-direction: column;
        gap: 7px;
      }
      .sip-ptag-saved-chip {
        display: inline-flex;
        align-items: center;
        border: 1px solid;
        border-radius: 999px;
        overflow: hidden;
      }
      .sip-ptag-saved-pick {
        border: none;
        background: transparent;
        color: inherit;
        padding: 3px 6px 3px 9px;
        font-size: 11px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
      }
      .sip-ptag-saved-del {
        border: none;
        background: transparent;
        color: inherit;
        padding: 3px 7px 3px 2px;
        font-size: 10px;
        font-weight: 900;
        opacity: 0.65;
        cursor: pointer;
      }
      .sip-ptag-saved-del:hover { opacity: 1; }
      .sip-ptag-color-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        padding-top: 6px;
        border-top: 1px dashed #ddd6fe;
      }
      .sip-ptag-swatches {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .sip-ptag-swatch {
        width: 19px;
        height: 19px;
        border-radius: 999px;
        border: 2px solid #ffffff;
        box-shadow: 0 1px 3px rgba(15, 23, 42, 0.22);
        cursor: pointer;
        padding: 0;
        transition: transform 0.12s ease;
      }
      .sip-ptag-swatch.sip-sel {
        transform: scale(1.22);
        border-color: #0f172a;
        box-shadow: 0 0 0 2px #cbd5e1;
      }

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

      /* 方案 2：對齊文字欄左側之精準時間軸交通接軌列 */
      .sip-transit-row {
        position: relative;
        height: 36px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        padding-left: 92px;
        padding-right: 4px;
      }
      /* 唯讀模式 0 分鐘且無步驟時的緊湊間距 */
      .sip-transit-gap {
        height: 8px;
      }
      @media (min-width: 640px) {
        .sip-transit-row { padding-left: 111px; }
      }
      .sip-transit-rail {
        position: absolute;
        left: 47px;
        top: 0;
        bottom: 0;
        border-left: 2px dashed;
        pointer-events: none;
      }
      .sip-transit-node {
        position: absolute;
        left: 43px;
        top: 50%;
        transform: translateY(-50%);
        width: 10px;
        height: 10px;
        border-radius: 999px;
        border: 2px solid #ffffff;
        box-shadow: 0 1px 3px rgba(15, 23, 42, 0.14);
        pointer-events: none;
        z-index: 2;
      }
      .sip-transit-branch {
        position: absolute;
        left: 53px;
        width: 39px;
        top: 50%;
        transform: translateY(-50%);
        border-top: 1.5px dashed;
        pointer-events: none;
      }
      @media (min-width: 640px) {
        .sip-transit-rail { left: 57px; }
        .sip-transit-node { left: 53px; }
        .sip-transit-branch { left: 63px; width: 48px; }
      }
      .sip-transit-pill {
        position: relative;
        z-index: 2;
        margin-left: 0;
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
        max-width: 100%;
        min-width: 0;
        box-shadow: 0 2px 6px rgba(15, 23, 42, 0.05);
        transition: transform 0.14s ease, box-shadow 0.14s ease;
      }
      .sip-transit-pill.sip-zero-edit {
        background: #f8fafc !important;
        border-style: dashed !important;
        border-color: #cbd5e1 !important;
        color: #64748b !important;
        box-shadow: none !important;
      }
      @media (hover: hover) {
        .sip-transit-pill:hover {
          transform: translateY(-1px) scale(1.02);
          box-shadow: 0 4px 10px rgba(15, 23, 42, 0.1);
        }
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
        padding: 3px 7px;
        border-radius: 999px;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .sip-insert-btn:hover { background: #e0f2fe; color: #0369a1; }

      /* 方案 A：Google Maps 導航起訖點微調卡片 */
      .sip-nav-card {
        border: 1.5px solid #bfdbfe;
        background: #ffffff;
        border-radius: 16px;
        padding: 12px;
        display: flex;
        flex-direction: column;
        gap: 9px;
      }
      .sip-nav-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .sip-nav-lbl-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        margin-bottom: 4px;
      }
      .sip-nav-lbl-row label {
        margin-bottom: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .sip-nav-clear-btn {
        border: none;
        background: transparent;
        color: #e11d48;
        font-size: 10.5px;
        font-weight: 900;
        cursor: pointer;
        padding: 0;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .sip-nav-test-btn {
        border: none;
        background: #2563eb;
        color: #ffffff;
        border-radius: 9px;
        padding: 4px 10px;
        font-size: 11px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .sip-nav-test-btn:hover { background: #1d4ed8; }
      .sip-nav-hint {
        font-size: 10.5px;
        font-weight: 700;
        color: #64748b;
        line-height: 1.45;
      }
      .sip-nav-preview-box {
        margin-top: 10px;
        padding: 7px 10px;
        border-radius: 11px;
        font-size: 11px;
        font-weight: 700;
        line-height: 1.45;
        word-break: break-word;
      }
      .sip-nav-preview-box.sip-custom {
        background: #eff6ff;
        border: 1px solid #bfdbfe;
        color: #1e40af;
      }
      .sip-nav-preview-box.sip-auto {
        background: #f1f5f9;
        border: 1px solid #e2e8f0;
        color: #64748b;
      }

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
       * z-index: 480（高於工具列 450、低於全域確認視窗與大圖 800），移除毛玻璃與殘留 transform 防閃爍
       * ==================================================================== */
      .sip-backdrop {
        position: fixed;
        inset: 0;
        z-index: 480;
        background: rgba(15, 23, 42, 0.76);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 12px;
        overscroll-behavior: contain;
        touch-action: none;
        contain: layout style;
      }
      @keyframes sipFadeIn {
        from { opacity: 0; }
        to { opacity: 1; }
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
        animation: sipFadeIn 0.14s ease-out;
        isolation: isolate;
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
        backface-visibility: hidden;
        -webkit-backface-visibility: hidden;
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

      /* 提高按鈕選擇器權重，防止 Tailwind CDN 動態重註 [type="button"] 蓋成透明淡化 */
      #sip-compact-header button.sip-hdr-weather { background-color: #f0f9ff; }
      #sip-compact-header button.sip-hdr-comp { background-color: #fdf2f8; }
      #sip-compact-header button.sip-hdr-sos { background-color: #fff1f2; }
      #sip-inline-stage .sip-day-hero button.sip-meta-chip { background-color: rgba(255, 255, 255, 0.2); }
      #sip-inline-stage .sip-day-hero button.sip-tiny-btn { background-color: rgba(255, 255, 255, 0.22); }
      #sip-inline-stage button.sip-edit-pill { background-color: #f0f9ff; }
      #sip-inline-stage button.sip-move-btn { background-color: #f1f5f9; }
      #sip-inline-stage button.sip-add-spot-btn { background-color: #f0f9ff; }
      #sip-inline-stage button.sip-backup-toggle { background-color: #fffbeb; }
      #sip-overlay-root button.sip-btn-save { background-image: linear-gradient(135deg, #0284c7, #2563eb); }

      /* ====================================================================
       * 🗓️ 左下角【簡表】工具列按鈕 ＆ 風格 A 精簡時間表彈窗樣式
       * （沿用左下角工具列原生 .stp-dock-btn 外觀，不額外加外框與底色）
       * ==================================================================== */
      .sip-fallback-brief-btn {
        position: fixed;
        left: 14px;
        bottom: 66px;
        z-index: 455;
        height: 38px;
        padding: 0 13px;
        border-radius: 999px;
        border: 1px solid rgba(186, 230, 253, 0.35);
        background: rgba(15, 23, 42, 0.92);
        color: #bae6fd;
        font-size: 12.5px;
        font-weight: 900;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 5px;
        box-shadow: 0 8px 22px rgba(15, 23, 42, 0.28);
      }
      .sip-fallback-brief-btn.sip-hidden { display: none !important; }

      .sip-brief-copy-btn {
        height: 30px;
        padding: 0 10px;
        border: none;
        border-radius: 10px;
        background: #fde047;
        color: #0f172a;
        font-size: 11px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
        box-shadow: 0 2px 8px rgba(15, 23, 42, 0.18);
      }
      .sip-brief-copy-btn:hover { background: #fef08a; }
      .sip-brief-img-btn {
        height: 30px;
        padding: 0 10px;
        border: 1px solid rgba(255, 255, 255, 0.36);
        border-radius: 10px;
        background: #10b981;
        color: #ffffff;
        font-size: 11px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
        box-shadow: 0 2px 8px rgba(15, 23, 42, 0.18);
      }
      .sip-brief-img-btn:hover { background: #059669; }
      #sip-overlay-root button.sip-brief-img-btn { background-color: #10b981; }
      #sip-overlay-root button.sip-brief-copy-btn { background-color: #fde047; }

      .sip-brief-bar {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 14px;
        padding: 8px 10px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
      }
      .sip-brief-pills {
        display: flex;
        align-items: center;
        gap: 5px;
        overflow-x: auto;
        flex: 1;
        min-width: 0;
      }
      .sip-brief-pill {
        flex-shrink: 0;
        border: 1.5px solid #e2e8f0;
        background: #f8fafc;
        color: #475569;
        border-radius: 999px;
        padding: 4px 10px;
        font-size: 11px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
      }
      .sip-brief-pill.sip-active {
        background: #0f172a;
        border-color: #0f172a;
        color: #ffffff;
      }
      .sip-brief-hotel-toggle {
        flex-shrink: 0;
        border: 1.5px solid #e2e8f0;
        background: #f8fafc;
        color: #64748b;
        border-radius: 999px;
        padding: 4px 9px;
        font-size: 11px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
      }
      .sip-brief-hotel-toggle.sip-on {
        background: #eef2ff;
        border-color: #c7d2fe;
        color: #3730a3;
      }

      .sip-brief-day {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 16px;
        overflow: hidden;
        box-shadow: 0 2px 8px rgba(15, 23, 42, 0.04);
      }
      .sip-brief-day-head {
        width: 100%;
        border: none;
        border-bottom: 1px solid;
        padding: 8px 12px;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        text-align: left;
      }
      .sip-brief-day-head-left {
        display: flex;
        align-items: center;
        gap: 7px;
        min-width: 0;
      }
      .sip-brief-day-badge {
        color: #ffffff;
        font-size: 11px;
        font-weight: 900;
        padding: 2px 8px;
        border-radius: 7px;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .sip-brief-day-date {
        font-size: 12.5px;
        font-weight: 900;
        color: #1e293b;
        white-space: nowrap;
      }
      .sip-brief-today-pill {
        background: #ecfdf5;
        color: #047857;
        border: 1px solid #a7f3d0;
        font-size: 10px;
        font-weight: 900;
        padding: 1px 6px;
        border-radius: 999px;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .sip-brief-jump-lbl {
        font-size: 10.5px;
        font-weight: 900;
        white-space: nowrap;
        flex-shrink: 0;
      }

      .sip-brief-list {
        padding: 5px 10px;
        display: flex;
        flex-direction: column;
      }
      .sip-brief-row {
        width: 100%;
        border: none;
        border-bottom: 1px solid #f1f5f9;
        background: transparent;
        padding: 6px 4px;
        cursor: pointer;
        display: flex;
        align-items: center;
        gap: 8px;
        text-align: left;
        border-radius: 8px;
      }
      .sip-brief-row:last-child { border-bottom: none; }
      .sip-brief-row:hover { background: #f8fafc; }
      .sip-brief-time {
        width: 40px;
        flex-shrink: 0;
        font-size: 11.5px;
        font-weight: 900;
      }
      .sip-brief-cat {
        font-size: 13px;
        line-height: 1;
        flex-shrink: 0;
      }
      .sip-brief-name {
        flex: 1;
        min-width: 0;
        font-size: 13px;
        font-weight: 800;
        color: #0f172a;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .sip-brief-name.sip-imp { color: #e11d48; }
      .sip-brief-booked {
        background: #ecfdf5;
        color: #047857;
        border: 1px solid #a7f3d0;
        font-size: 9.5px;
        font-weight: 900;
        padding: 1px 6px;
        border-radius: 6px;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .sip-brief-hotel {
        padding: 6px 12px;
        background: #f8fafc;
        border-top: 1px solid #f1f5f9;
        font-size: 11px;
        font-weight: 800;
        color: #4338ca;
        display: flex;
        align-items: center;
        gap: 5px;
        overflow: hidden;
      }
      .sip-brief-hotel span:last-child {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      @media print {
        #sip-compact-header, #sip-inline-stage, #sip-overlay-root, #sip-btn-brief, .sip-fallback-brief-btn { display: none !important; }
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

    fallbackBriefBtnEl = document.createElement('button');
    fallbackBriefBtnEl.type = 'button';
    fallbackBriefBtnEl.className = 'sip-fallback-brief-btn sip-hidden';
    fallbackBriefBtnEl.innerHTML = '<span>🗓️</span><span>簡表</span>';
    fallbackBriefBtnEl.addEventListener('click', openBriefItineraryModal);

    overlayRootEl.appendChild(fallbackBriefBtnEl);
    overlayRootEl.appendChild(toastEl);
    overlayRootEl.appendChild(modalHostEl);
    overlayRootEl.appendChild(lightboxHostEl);
    document.body.appendChild(overlayRootEl);

    modalHostEl.addEventListener('click', handleGlobalClick);
    modalHostEl.addEventListener('change', handleModalChange);
    modalHostEl.addEventListener('keydown', handleModalKeydown);
    // 阻擋點擊彈窗外圍遮罩時的背景滑動穿透（同時保留內部表單順暢捲動）
    modalHostEl.addEventListener('touchmove', (e) => {
      if (!state.activeModal) return;
      if (e.target && e.target.closest && e.target.closest('.sip-modal-body')) return;
      e.preventDefault();
    }, { passive: false });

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

  function lockScroll(useFixedBody = false) {
    document.body.classList.add('sip-modal-open');
    if (!state.scrollLocked) {
      state.scrollLocked = true;
      state.savedScrollY = window.scrollY || window.pageYOffset || 0;
      state.bodyPrevOverflow = document.body.style.overflow;
      state.htmlPrevOverflow = document.documentElement.style.overflow;
      document.body.style.overflow = 'hidden';
      document.documentElement.style.overflow = 'hidden';
    }
    // 僅全螢幕大圖燈箱啟用 body fixed 鎖定；表單編輯彈窗不鎖定 fixed 以免與手機鍵盤衝突閃爍
    if (useFixedBody && !state.fixedBodyLocked) {
      state.fixedBodyLocked = true;
      state.savedScrollY = window.scrollY || window.pageYOffset || 0;
      document.body.style.position = 'fixed';
      document.body.style.top = `-${state.savedScrollY}px`;
      document.body.style.left = '0';
      document.body.style.right = '0';
      document.body.style.width = '100%';
    }
  }

  function unlockScroll() {
    // 若大圖燈箱已關閉但編輯表單仍開著，立刻解除 fixed 定位避免鍵盤輸入閃動
    if (!state.lightbox && state.fixedBodyLocked) {
      state.fixedBodyLocked = false;
      document.body.style.position = '';
      document.body.style.top = '';
      document.body.style.left = '';
      document.body.style.right = '';
      document.body.style.width = '';
      window.scrollTo(0, state.savedScrollY || 0);
    }
    if (!state.scrollLocked) return;
    if (state.activeModal || state.lightbox) return;
    state.scrollLocked = false;
    document.body.classList.remove('sip-modal-open');
    document.body.style.overflow = state.bodyPrevOverflow || '';
    document.documentElement.style.overflow = state.htmlPrevOverflow || '';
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

  /**
   * 防閃爍彈窗掛載／局部更新器：
   * 同一個彈窗開啟期間只建立一次外殼，按鈕操作時僅局部更新內部欄位並保留捲動高度，絕不整組重畫閃爍
   */
  function mountOrUpdateModal({ key, maxWidth = '480px', headStyle = '', headHtml = '', bodyHtml = '', footHtml = '', footStyle = '', resetScroll = false }) {
    if (!modalHostEl) return;
    const existingShell = document.getElementById('sip-modal-shell');
    if (existingShell && existingShell.getAttribute('data-modal-key') === key) {
      const headEl = document.getElementById('sip-modal-head');
      const bodyEl = document.getElementById('sip-modal-body');
      const footEl = document.getElementById('sip-modal-foot');
      const prevScrollTop = bodyEl ? bodyEl.scrollTop : 0;

      if (headEl) {
        if (headStyle) headEl.setAttribute('style', headStyle);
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
      <div class="sip-backdrop" data-act="close-backdrop">
        <div id="sip-modal-shell" class="sip-modal" data-modal-key="${esc(key)}" style="max-width:${esc(maxWidth)};">
          <div id="sip-modal-head" class="sip-modal-head" style="${headStyle}">
            ${headHtml}
          </div>
          <div id="sip-modal-body" class="sip-modal-body">
            ${bodyHtml}
          </div>
          <div id="sip-modal-foot" class="sip-modal-foot"${footStyle ? ` style="${footStyle}"` : ''}>
            ${footHtml}
          </div>
        </div>
      </div>
    `;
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
    if (!stage || (state.lastStageHtml === html && stage.childElementCount > 0)) return;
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
    const hdr = ensureCompactHeader(nativeHeaderEl);

    try {
      const td = vm.tripData || {};
      const mods = td.modules || {};
      const dest = String(td.destination || '').trim();
      const itineraryList = Array.isArray(td.itinerary) ? td.itinerary : [];
      const daysCount = itineraryList.length;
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

      // 主分頁列（行程 / 航班 / 交通 / 住宿 / 行李 / 購物 / 花費 / 會話）
      const tabs = Array.isArray(vm.visibleTabs) && vm.visibleTabs.length > 0
        ? vm.visibleTabs
        : ['行程', '航班', '交通', '住宿', '行李', '購物', '會話'];
      const tabsHtml = tabs.map(tab => `
        <button type="button" class="sip-hdr-tab ${vm.currentView === tab ? 'sip-active' : ''}" data-act="hdr-tab" data-tab="${esc(tab)}">${esc(tab)}</button>
      `).join('');

      // 總行程 / Day 1 / Day 2 切換列（僅於行程分頁顯示，同步每日專屬色點與「📍 Day N・今」）
      const todayIdx = getTodayDayIndex();
      const dayBarHtml = vm.currentView === '行程'
        ? `
          <div class="sip-hdr-days-bar">
            <div id="sip-hdr-days-scroll" class="sip-hdr-days-inner sip-no-scroll">
              <button type="button" class="sip-hdr-day-pill ${vm.activeDayTab === 'overview' ? 'sip-active' : ''}" data-act="hdr-day" data-day="overview"
                      style="${vm.activeDayTab === 'overview' ? 'background:#0f172a;border-color:#0f172a;color:#ffffff;' : ''}">📋 總行程</button>
              ${itineraryList.map((dy, idx) => {
                const isToday = idx === todayIdx;
                const isActive = vm.activeDayTab === idx;
                const dHex = dy?.themeColor || td.themeColor || '#0ea5e9';
                const dPal = buildDayPalette(dHex);
                const pillStyle = isActive
                  ? `background:${esc(dPal.textAccent)};border-color:${esc(dPal.textAccent)};color:#ffffff;box-shadow:0 2px 8px ${hexRgba(dHex, 0.32)};`
                  : `background:${dPal.pillBg};border-color:${dPal.pillBorder};color:${esc(dPal.textAccent)};`;
                return `
                  <button type="button" class="sip-hdr-day-pill ${isActive ? 'sip-active' : ''} ${isToday ? 'sip-today' : ''}" data-act="hdr-day" data-day="${idx}" style="${pillStyle}">
                    <span class="sip-hdr-day-dot" style="background:${isActive ? '#ffffff' : esc(dPal.textAccent)};"></span>
                    <span>${isToday ? `📍 Day ${idx + 1}・今` : `Day ${idx + 1}`}</span>
                  </button>
                `;
              }).join('')}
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

      // 確認新版 Header 已成功渲染出內容後，才隱藏原生 Header，杜絕任何空白或隱藏異常
      if (state.lastHeaderHtml !== html || hdr.childElementCount === 0) {
        const prevTabsLeft = document.getElementById('sip-hdr-tabs-scroll')?.scrollLeft || 0;
        const prevDaysLeft = document.getElementById('sip-hdr-days-scroll')?.scrollLeft || 0;

        state.lastHeaderHtml = html;
        hdr.innerHTML = html;

        const newTabsEl = document.getElementById('sip-hdr-tabs-scroll');
        const newDaysEl = document.getElementById('sip-hdr-days-scroll');
        if (newTabsEl) newTabsEl.scrollLeft = prevTabsLeft;
        if (newDaysEl) newDaysEl.scrollLeft = prevDaysLeft;
      }
      nativeHeaderEl.setAttribute('data-sip-hidden', '1');
    } catch (err) {
      console.error('[itinerary-plugin] compact header render error:', err);
      nativeHeaderEl.removeAttribute('data-sip-hidden');
    }
  }

  // ==========================================================================
  // 6. 渲染單日區塊（三合一緊湊日頭卡 ＋ 精實時間軸 ＋ 輕量化雨天備案）
  // ==========================================================================
  function renderDayBlock(day, dayIdx, isSingleDayEdit, showSettingsBtn) {
    const vm = state.vm;
    const dayColor = day.themeColor || vm.tripData?.themeColor || '#0ea5e9';
    const pal = buildDayPalette(dayColor);
    const items = Array.isArray(day.items) ? day.items : [];
    const transits = Array.isArray(day.transit) ? day.transit : [];
    const backups = Array.isArray(day.backups) ? day.backups : [];
    const totalDays = Array.isArray(vm.tripData?.itinerary) ? vm.tripData.itinerary.length : 0;

    const hotels = typeof vm.getHotelsForDay === 'function' ? vm.getHotelsForDay(dayIdx + 1) : [];
    const dayTrans = typeof vm.getTransportsForDay === 'function' ? vm.getTransportsForDay(dayIdx + 1) : [];
    const summaryItems = items.filter(i => i && i.inSummary);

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
          <button type="button" class="sip-tiny-btn sip-blue" data-act="jump-edit-day" data-day="${dayIdx}">✏️ 編輯</button>
        </div>
      `;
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
      <div class="sip-day-hero" data-day-hero="${dayIdx}" style="background-color:${pal.fallbackBg};background-image:${pal.grad};box-shadow:${pal.heroShadow};">
        <div class="sip-day-glow"></div>
        <div class="sip-day-hero-inner">
          <div class="sip-day-row1">
            <div class="sip-day-title-wrap">
              <span class="sip-day-badge">DAY ${dayIdx + 1}</span>
              <span class="sip-day-date sip-tnum">${esc(day.dateStr || '')}</span>
              ${dayIdx === getTodayDayIndex() ? '<span class="sip-today-tag">📍 今日</span>' : ''}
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

        const gallery = getSpotGalleryData(item);

        // 左側縮圖（僅顯示使用者自行上傳的照片；沒傳圖則顯示乾淨的分類色塊圖示）
        let thumbHtml = '';
        if (gallery.cover) {
          thumbHtml = `
            <div class="sip-thumb sip-clickable" data-act="open-img" data-day="${dayIdx}" data-idx="${idx}" title="點擊放大並左右滑動看全部照片">
              <img src="${esc(gallery.cover.url)}" style="object-position:${esc(item.focus || 'center')};"
                   onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='flex';" alt="" />
              <div class="sip-thumb-art" style="display:none;background:${artBg};">${catDisplay}</div>
              <span class="sip-seq-badge" style="background:${esc(pal.textAccent)};">${idx + 1}</span>
              ${gallery.slides.length > 1 ? `<span class="sip-photo-more">📷 ${gallery.slides.length}</span>` : ''}
            </div>
          `;
        } else {
          thumbHtml = `
            <div class="sip-thumb ${isSingleDayEdit ? 'sip-clickable' : ''}" ${isSingleDayEdit ? `data-act="open-spot-edit" data-day="${dayIdx}" data-idx="${idx}"` : ''}>
              <div class="sip-thumb-art" style="background:${artBg};">${catDisplay}</div>
              <span class="sip-seq-badge" style="background:${esc(pal.textAccent)};">${idx + 1}</span>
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
          pills.push(`<button type="button" class="sip-pill sip-pill-btn sip-pill-memo" data-act="open-memo" data-day="${dayIdx}" data-idx="${idx}">📝 筆記</button>`);
        }
        if (item.link && item.link !== false) {
          pills.push(`<a href="${esc(item.link)}" target="_blank" rel="noopener noreferrer" class="sip-pill sip-pill-link">🔗 連結</a>`);
        }
        const shopMatch = getShoppingMatchInfo(item.activity);
        if (shopMatch) {
          const shopLbl = shopMatch.allDone
            ? `✅ 本站已買齊 (${shopMatch.total}/${shopMatch.total})`
            : `🛍️ 本站必買 (${shopMatch.unchecked})`;
          pills.push(`<button type="button" class="sip-pill sip-pill-btn sip-pill-shop ${shopMatch.allDone ? 'sip-done' : ''}" data-act="open-haul" data-activity="${esc(item.activity)}">${esc(shopLbl)}</button>`);
        }

        // 交通接軌列（方案 2 對齊文字欄左側 ＋ 方案 A：0 分鐘且無步驟於唯讀隱藏）
        let transitRowHtml = '';
        if (!isLast) {
          const tr = transits[idx] || { method: '地鐵/捷運', duration: 0, steps: [] };
          const durMins = Math.max(0, parseInt(tr.duration, 10) || 0);
          const meta = getTransitMeta(tr.method, tr.customMethod);
          const stepCount = Array.isArray(tr.steps) ? tr.steps.filter(s => s && String(s.text || '').trim()).length : 0;
          const hasCustomNav = Boolean(String(tr.customOrigin || '').trim() || String(tr.customDestination || '').trim());
          const isZeroHidden = durMins <= 0 && stepCount === 0;
          const gapMins = getSegmentGapMins(day, idx);

          // 前台保留清爽「☕ 空檔」(>=30分)；後台編輯加顯示「☕ 空檔」(>=10分) 與「⚠️ 晚 X 分 ＋ ⚡ 對齊」
          let gapLineHtml = '';
          if (isSingleDayEdit && gapMins < 0) {
            const late = Math.abs(gapMins);
            gapLineHtml = `
              <div class="sip-gap-line">
                <span class="sip-late-chip sip-tnum">⚠️ 晚 ${esc(formatDur(late))}</span>
                <button type="button" class="sip-align-btn" data-act="align-prev-stay" data-day="${dayIdx}" data-idx="${idx}" data-late="${late}">⚡ 對齊</button>
              </div>
            `;
          } else if ((isSingleDayEdit && gapMins >= 10) || (!isSingleDayEdit && gapMins >= 30)) {
            gapLineHtml = `
              <div class="sip-gap-line">
                <span class="sip-gap-chip sip-tnum">☕ 空檔 ${esc(formatDur(gapMins))}</span>
              </div>
            `;
          }

          if (isZeroHidden && !isSingleDayEdit) {
            transitRowHtml = gapLineHtml ? `<div style="padding-top:5px;">${gapLineHtml}</div>` : `<div class="sip-transit-gap"></div>`;
          } else if (isZeroHidden && isSingleDayEdit) {
            transitRowHtml = `
              <div class="sip-transit-row">
                <div class="sip-transit-rail" style="border-left-color:#cbd5e1;"></div>
                <div class="sip-transit-node" style="background:#94a3b8;"></div>
                <div class="sip-transit-branch" style="border-top-color:#cbd5e1;"></div>
                <button type="button" class="sip-transit-pill sip-zero-edit"
                        data-act="open-transit-edit"
                        data-day="${dayIdx}" data-idx="${idx}"
                        title="0 分鐘且無步驟，於唯讀預覽與 PDF 自動隱藏（點此編輯）">
                  <span>⚪</span>
                  <span>無移動 · 預覽隱藏</span>
                  <span style="opacity:0.75;">✏️</span>
                </button>
                <button type="button" class="sip-insert-btn" data-act="insert-after" data-day="${dayIdx}" data-idx="${idx}">＋ 插入</button>
              </div>
              ${gapLineHtml}
            `;
          } else {
            transitRowHtml = `
              <div class="sip-transit-row">
                <div class="sip-transit-rail" style="border-left-color:${meta.border};"></div>
                <div class="sip-transit-node" style="background:${meta.color};"></div>
                <div class="sip-transit-branch" style="border-top-color:${meta.border};"></div>
                <button type="button" class="sip-transit-pill"
                        data-act="${isSingleDayEdit ? 'open-transit-edit' : 'open-transit-view'}"
                        data-day="${dayIdx}" data-idx="${idx}"
                        style="background:${meta.bg};border-color:${meta.border};color:${meta.color};">
                  <span>${meta.icon}</span>
                  <span>${esc(meta.label)}</span>
                  ${durMins > 0 ? `<span class="sip-transit-dur sip-tnum">${esc(formatDur(durMins))}</span>` : ''}
                  ${stepCount > 0 ? `<span style="opacity:0.85;">· ${stepCount}步驟</span>` : ''}
                  ${hasCustomNav ? `<span title="已自訂導航地點" style="font-size:10px;">📍</span>` : ''}
                  <span style="opacity:0.75;">${isSingleDayEdit ? '✏️' : '▸'}</span>
                </button>
                ${isSingleDayEdit ? `
                  <button type="button" class="sip-insert-btn" data-act="insert-after" data-day="${dayIdx}" data-idx="${idx}">＋ 插入</button>
                ` : ''}
              </div>
              ${gapLineHtml}
            `;
          }
        }

        return `
          <div>
            <div class="sip-spot-card ${isSingleDayEdit ? 'sip-editable' : ''}" style="border-color:${pal.cardBorder};box-shadow:${pal.cardShadow};">
              <div class="sip-spot-bar" style="background:${esc(pal.textAccent)};"></div>
              ${thumbHtml}
              <div class="sip-spot-main">
                <div class="sip-spot-top">
                  <div class="sip-time-group">
                    <span style="font-size:12px;line-height:1;">${catDisplay}</span>
                    <span class="sip-time-text sip-tnum" style="color:${esc(pal.textAccent)};">${esc(timeRange)}</span>
                    ${(isSingleDayEdit && idx > 0) ? `
                      <button type="button" class="sip-lock-mini ${item.lockTime ? 'sip-locked' : ''}" data-act="toggle-lock" data-day="${dayIdx}" data-idx="${idx}"
                              title="${item.lockTime ? '已鎖定開始時間（點一下改回自動接續）' : '自動接續前站（點一下鎖定此時間）'}">
                        ${item.lockTime ? '🔒' : '🔗'}
                      </button>
                    ` : ''}
                    ${stayMins > 0 ? `<span class="sip-stay-chip sip-tnum" style="background:${pal.pillBg};color:${esc(pal.textAccent)};">${esc(formatDur(stayMins))}</span>` : ''}
                  </div>
                  ${spotRightHtml}
                </div>

                <div class="sip-spot-title ${item.isImportant ? 'sip-imp' : ''} ${isSingleDayEdit ? 'sip-tap' : ''}"
                     ${isSingleDayEdit ? `data-act="open-spot-edit" data-day="${dayIdx}" data-idx="${idx}"` : ''}>
                  ${renderPrefixTagHtml(item.prefixTag, false)}${item.isImportant ? '<span style="font-size:12px;margin-right:2px;">⭐</span>' : ''}${esc(item.activity || '未命名行程')}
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
      <div class="sip-day-section" data-day-section="${dayIdx}" style="background:${pal.washBg};border-color:${pal.washBorder};">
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
      setStageHtml(stage, `<div class="sip-empty-day">尚未建立行程天數，請於行程設定選擇日期範圍。</div>`);
      return;
    }

    const syncCfg = ensureAutoSyncConfig();
    const ignoredCount = syncCfg.ignoredIds.length;
    const settingsPanelHtml = (vm.isEditor && state.settingsOpen)
      ? `
        <div class="sip-settings-panel" style="flex-direction:column;align-items:stretch;gap:8px;">
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;">
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:5px;">
              <span style="font-size:11px;font-weight:900;color:#475569;">✨ 自動帶入：</span>
              <button type="button" class="sip-sync-pill ${syncCfg.flight ? 'sip-on' : ''}" data-act="toggle-autosync" data-stype="flight">✈️ 航班 ${syncCfg.flight ? '✓' : '✕'}</button>
              <button type="button" class="sip-sync-pill ${syncCfg.rental ? 'sip-on' : ''}" data-act="toggle-autosync" data-stype="rental">🚗 租車 ${syncCfg.rental ? '✓' : '✕'}</button>
              <button type="button" class="sip-sync-pill ${syncCfg.hotel ? 'sip-on' : ''}" data-act="toggle-autosync" data-stype="hotel">🏨 住宿 ${syncCfg.hotel ? '✓' : '✕'}</button>
            </div>
            ${ignoredCount > 0 ? `<button type="button" class="sip-raw-link" style="color:#4f46e5;border-color:#c7d2fe;background:#eef2ff;" data-act="restore-autosync">♻️ 找回已刪 (${ignoredCount})</button>` : ''}
          </div>
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding-top:6px;border-top:1px dashed #e2e8f0;">
            <span style="font-size:11px;font-weight:700;color:#64748b;">預覽與親友分享連結一律呈現優化緊湊版面</span>
            <button type="button" class="sip-raw-link" data-act="mode-raw">暫時檢視原始版面</button>
          </div>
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
    const origPrefix = String(item.prefixTag || '').trim();
    const origPrefixTone = origPrefix ? getPrefixTagTone(origPrefix) : null;
    state.spotDraft = {
      activity: item.activity || '',
      prefixTag: origPrefix,
      customPrefixInput: (origPrefix && origPrefixTone && !origPrefixTone.isPreset && !origPrefixTone.isCustomSaved) ? origPrefix : '',
      customPrefixColorKey: 'purple',
      category: item.category || '🔵',
      origStartTime: item.startTime || '09:00',
      startTime: item.startTime || '09:00',
      lockTime: Boolean(item.lockTime),
      autoSyncId: item.autoSyncId || '',
      autoSyncCustomized: Boolean(item.autoSyncCustomized),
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
      tempImageUrl: '',
      moveTargetDay: dayIdx
    };
    renderSpotEditModal();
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
    const cp = val('sip-f-ptag-custom');
    if (cp !== null) d.customPrefixInput = cp;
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

    const headHtml = `
      <h3 class="sip-modal-title">✏️ 編輯 Day ${dayIdx + 1} · 第 ${itemIdx + 1} 站</h3>
      <button type="button" class="sip-modal-close" data-act="close-modal">✕</button>
    `;

    const bodyHtml = `
      <!-- 基本名稱、前置提示詞與分類 -->
      <div class="sip-form-card">
        <div class="sip-field">
          <label>景點 / 餐廳 / 活動名稱</label>
          <input id="sip-f-name" type="text" class="sip-input" value="${esc(d.activity)}" placeholder="輸入行程名稱..." />
        </div>

        <div class="sip-field" style="padding-top:4px;border-top:1px solid #f1f5f9;">
          <div class="sip-ptag-head" style="margin-bottom:5px;">
            <label style="margin:0;">🏷️ 前置提示詞（選填 · 本日摘要不顯示）</label>
            <button type="button" class="sip-ptag-clear ${!d.prefixTag ? 'sip-active' : ''}" data-act="pick-prefix-tag" data-val="">
              ${d.prefixTag ? '✕ 取消標籤' : '⚪ 無前綴'}
            </button>
          </div>
          ${d.prefixTag ? `
            <div style="font-size:11.5px;font-weight:800;color:#334155;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:6px 9px;margin-bottom:7px;">
              <span style="font-size:10px;color:#64748b;margin-right:4px;">顯示預覽：</span>${renderPrefixTagHtml(d.prefixTag, false)}${esc(d.activity || '行程名稱')}
            </div>
          ` : ''}

          <!-- ⭐ 我的常用標籤（可隨時新增並選色，存雲端重複使用） -->
          <div class="sip-ptag-custom-box">
            <div class="sip-ptag-head">
              <span style="font-size:11px;font-weight:900;color:#5b21b6;">⭐ 我的常用標籤（自動存雲端重複用）</span>
              <span style="font-size:10px;font-weight:800;color:#7c3aed;">${getCustomPrefixTags().length} 個</span>
            </div>
            ${getCustomPrefixTags().length > 0 ? `
              <div class="sip-ptag-wrap">
                ${getCustomPrefixTags().map((ct, cIdx) => {
                  const pal = getPrefixPaletteByKey(ct.colorKey);
                  const active = d.prefixTag === ct.text;
                  const chipStyle = active
                    ? `background:${pal.text};border-color:${pal.text};color:#ffffff;box-shadow:0 2px 6px rgba(15,23,42,0.16);`
                    : `background:${pal.bg};border-color:${pal.border};color:${pal.text};`;
                  return `
                    <span class="sip-ptag-saved-chip" style="${chipStyle}">
                      <button type="button" class="sip-ptag-saved-pick" data-act="pick-prefix-tag" data-val="${esc(ct.text)}">${active ? '✓ ' : ''}${esc(ct.text)}</button>
                      <button type="button" class="sip-ptag-saved-del" data-act="del-custom-prefix-tag" data-cidx="${cIdx}" title="從常用移除">✕</button>
                    </span>
                  `;
                }).join('')}
              </div>
            ` : `<div style="font-size:10.5px;font-weight:700;color:#94a3b8;">想到任何新詞（例：集合、換匯、賞雪），在下方輸入就能存成常用按鈕！</div>`}

            <div class="sip-ptag-color-row">
              <span style="font-size:10.5px;font-weight:800;color:#64748b;">挑選標籤顏色：</span>
              <div class="sip-ptag-swatches">
                ${PREFIX_COLOR_PALETTES.map(p => `
                  <button type="button" class="sip-ptag-swatch ${(d.customPrefixColorKey || 'purple') === p.key ? 'sip-sel' : ''}"
                          data-act="pick-prefix-color" data-ckey="${esc(p.key)}" title="${esc(p.name)}"
                          style="background:${p.text};"></button>
                `).join('')}
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:5px;">
              <input id="sip-f-ptag-custom" type="text" maxlength="8" class="sip-input" style="padding:5px 9px;font-size:12px;"
                     value="${esc(d.customPrefixInput || '')}" placeholder="輸入新標籤（例：集合、領票、換匯...）" />
              <button type="button" class="sip-tiny-btn" style="height:31px;background:#6d28d9;border-color:#6d28d9;color:#ffffff;" data-act="add-custom-prefix-tag">＋ 加入常用</button>
            </div>
          </div>

          <div class="sip-ptag-groups">
            ${PREFIX_TAG_GROUPS.map(g => `
              <div>
                <div class="sip-ptag-glbl">${esc(g.label)}</div>
                <div class="sip-ptag-wrap">
                  ${g.tags.map(tg => {
                    const active = d.prefixTag === tg;
                    const btnStyle = active
                      ? `background:${g.text};border-color:${g.text};color:#ffffff;box-shadow:0 2px 6px rgba(15,23,42,0.16);`
                      : `background:${g.bg};border-color:${g.border};color:${g.text};`;
                    return `<button type="button" class="sip-ptag-btn" data-act="pick-prefix-tag" data-val="${esc(tg)}" style="${btnStyle}">${active ? '✓ ' : ''}${esc(tg)}</button>`;
                  }).join('')}
                </div>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="sip-field" style="padding-top:4px;border-top:1px solid #f1f5f9;">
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
        ${itemIdx > 0 ? `
          <div class="sip-lock-seg">
            <button type="button" class="sip-lock-opt ${!d.lockTime ? 'sip-on-auto' : ''}" data-act="pick-lock-mode" data-val="0">🔗 自動接續前站</button>
            <button type="button" class="sip-lock-opt ${d.lockTime ? 'sip-on-lock' : ''}" data-act="pick-lock-mode" data-val="1">🔒 鎖定固定時間</button>
          </div>
        ` : ''}
        <div class="sip-grid-2">
          <div class="sip-field">
            <label>開始時間${itemIdx > 0 ? '（修改將自動鎖定）' : ''}</label>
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
          <span style="font-size:11.5px;font-weight:900;color:#334155;">🖼️ 景點照片相簿 (${d.images.length})</span>
          ${d.images.length > 0 ? `
            <div style="display:flex;align-items:center;gap:3px;">
              <span style="font-size:10px;font-weight:800;color:#64748b;">焦點:</span>
              ${focusBtns.map(fb => `
                <button type="button" class="sip-move-btn" style="${d.focus === fb.pos ? 'background:#0284c7;color:#fff;' : ''}"
                        data-act="pick-focus" data-pos="${esc(fb.pos)}" title="對焦調整">${fb.lbl}</button>
              `).join('')}
            </div>
          ` : ''}
        </div>

        ${d.images.length > 0 ? `
          <div class="sip-img-strip">
            ${d.images.map((src, i) => `
              <div class="sip-img-card">
                <img src="${esc(src)}" data-act="zoom-draft-img" data-img-idx="${i}" alt="" />
                <button type="button" class="sip-img-del" data-act="del-draft-img" data-img-idx="${i}">✕</button>
                ${i === 0
                  ? `<span class="sip-cover-active-tag">★ 首圖</span>`
                  : `<button type="button" class="sip-img-cover" data-act="cover-draft-img" data-img-idx="${i}">⭐ 首圖</button>`}
              </div>
            `).join('')}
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
    `;

    const footHtml = `
      <button type="button" class="sip-btn-danger" data-act="delete-spot">🗑️ 刪除</button>
      <div style="display:flex;gap:7px;">
        <button type="button" class="sip-btn-cancel" data-act="close-modal">取消</button>
        <button type="button" class="sip-btn-save" data-act="save-spot">💾 儲存並重算時間</button>
      </div>
    `;

    mountOrUpdateModal({
      key: 'spot-edit',
      maxWidth: '480px',
      headStyle: `background:${esc(dayColor)};`,
      headHtml,
      bodyHtml,
      footHtml
    });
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
    if (!day || !item) {
      closeModal();
      return;
    }

    item.activity = String(d.activity || '').trim();
    const rawPrefix = String(d.prefixTag || '').trim() || String(d.customPrefixInput || '').trim();
    if (rawPrefix) item.prefixTag = rawPrefix;
    else delete item.prefixTag;
    item.category = d.category || '🔵';
    item.stay = Math.max(0, Number(d.stay) || 0);
    item.isImportant = Boolean(d.isImportant);
    item.inSummary = Boolean(d.inSummary);

    const cleanStr = (v) => String(v || '').trim();
    item.bookedInfo = cleanStr(d.bookedInfo) || false;
    item.operatingHours = cleanStr(d.operatingHours) || false;
    item.map = cleanStr(d.map) || false;
    item.link = cleanStr(d.link) || false;
    item.memo = cleanStr(d.memo) || false;

    const cleanTickets = (d.tickets || [])
      .map(tk => ({ id: tk.id || genId('tk_'), type: cleanStr(tk.type), price: cleanStr(tk.price) }))
      .filter(tk => tk.type || tk.price);
    item.tickets = cleanTickets.length > 0 ? cleanTickets : false;

    const cleanImages = (d.images || []).map(s => cleanStr(s)).filter(Boolean);
    item.images = cleanImages.length > 0 ? cleanImages : false;
    item.focus = d.focus || 'center';

    // 彈性錨點：手動改過開始時間自動上鎖，否則套用選擇的鎖定模式
    if (d.startTime && d.startTime !== d.origStartTime) {
      item.startTime = d.startTime;
      if (itemIdx > 0) item.lockTime = true;
    } else {
      item.lockTime = Boolean(d.lockTime);
    }

    // 若此站原為自動連動項目，儲存後標記為已自訂，後續絕不覆蓋
    if (item.autoSyncId) {
      item.autoSyncCustomized = true;
    }

    recalculateDayFlexible(dayIdx);

    const targetDayIdx = Number(d.moveTargetDay);
    const targetDay = !isNaN(targetDayIdx) ? vm.tripData?.itinerary?.[targetDayIdx] : null;
    if (targetDay && targetDayIdx !== dayIdx) {
      const moved = day.items.splice(itemIdx, 1)[0];
      if (Array.isArray(day.transit) && day.transit.length > 0) {
        day.transit.splice(Math.max(0, itemIdx - 1), 1);
      }
      if (!Array.isArray(targetDay.items)) targetDay.items = [];
      if (!Array.isArray(targetDay.transit)) targetDay.transit = [];
      targetDay.items.push(moved);
      if (targetDay.items.length > 1) {
        targetDay.transit.push({ method: '地鐵/捷運', duration: 30, customMethod: '' });
      }
      recalculateDayFlexible(dayIdx);
      recalculateDayFlexible(targetDayIdx);
      closeModal();
      scheduleRender(true);
      showToast(`⏏️ 已儲存並將行程挪至 Day ${targetDayIdx + 1}`);
      return;
    }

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
      } catch (err) {
        showToast('⚠️ 圖片上傳失敗，請檢查網路連線');
        break;
      }
    }

    state.uploadingImg = false;
    if (okCount > 0) showToast(`✅ 已成功上傳 ${okCount} 張照片`);
    if (state.activeModal === 'spot-edit') renderSpotEditModal();
  }

  // ==========================================================================
  // 9. 彈窗 2：🚆 全新「交通與時間快編小卡」（支援步驟指引與自動順延時間）
  // ==========================================================================
  function openTransitEditModal(dayIdx, segIdx) {
    const vm = state.vm;
    const day = vm?.tripData?.itinerary?.[dayIdx];
    if (!vm?.isEditor || !day || !Array.isArray(day.items) || segIdx >= day.items.length - 1) return;

    const tr = (Array.isArray(day.transit) && day.transit[segIdx])
      ? day.transit[segIdx]
      : { method: '地鐵/捷運', customMethod: '', duration: 0, steps: [] };

    lockScroll(false);
    state.activeModal = 'transit-edit';
    state.modalDayIdx = dayIdx;
    state.modalItemIdx = segIdx;
    state.transitDraft = {
      method: tr.method || '地鐵/捷運',
      customMethod: tr.customMethod || '',
      duration: Math.max(0, parseInt(tr.duration, 10) || 0),
      customOrigin: String(tr.customOrigin || '').trim(),
      customDestination: String(tr.customDestination || '').trim(),
      steps: Array.isArray(tr.steps)
        ? tr.steps.map(s => ({ id: s.id || genId('st_'), icon: s.icon || '🚶', text: s.text || '' }))
        : []
    };
    renderTransitEditModal();
  }

  function syncTransitInputsToDraft() {
    const d = state.transitDraft;
    if (!d) return;
    const customEl = document.getElementById('sip-tr-custom');
    if (customEl) d.customMethod = customEl.value;
    const durEl = document.getElementById('sip-tr-dur');
    if (durEl) d.duration = Math.max(0, parseInt(durEl.value, 10) || 0);
    const originEl = document.getElementById('sip-tr-origin');
    if (originEl) d.customOrigin = originEl.value;
    const destEl = document.getElementById('sip-tr-dest');
    if (destEl) d.customDestination = destEl.value;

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
    const fromItemObj = day?.items?.[state.modalItemIdx] || {};
    const toItemObj = day?.items?.[state.modalItemIdx + 1] || {};
    const fromSpot = fromItemObj.activity || '起點';
    const toSpot = toItemObj.activity || '終點';
    const autoFrom = extractAutoNavPoint(fromItemObj, vm.tripData?.destination);
    const autoTo = extractAutoNavPoint(toItemObj, vm.tripData?.destination);
    const durPresets = [0, 5, 10, 15, 20, 30, 45, 60, 90, 120];

    const headHtml = `
      <div style="min-width:0;">
        <div style="font-size:10.5px;font-weight:800;color:#7dd3fc;">🚆 交通方式 ＆ 移動時間快編</div>
        <div style="font-size:13px;font-weight:900;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(fromSpot)} ➔ ${esc(toSpot)}</div>
      </div>
      <button type="button" class="sip-modal-close" data-act="close-modal">✕</button>
    `;

    const bodyHtml = `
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
              ${m === 0 ? '0分 (隱藏)' : formatDur(m)}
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

      <!-- 方案 A：Google Maps 導航起訖點微調（留空自動抓取前後站 / 地圖座標） -->
      <div class="sip-nav-card">
        <div class="sip-nav-head">
          <span style="font-size:11.5px;font-weight:900;color:#1e40af;">🗺️ 導航起訖點微調（留空即自動）</span>
          <button type="button" class="sip-nav-test-btn" data-act="test-tr-nav" title="直接另開 Google Maps 檢查路線是否正確">🧪 試開導航</button>
        </div>

        <div class="sip-field">
          <div class="sip-nav-lbl-row">
            <label for="sip-tr-origin">起點（留空＝${esc(autoFrom.display)}）</label>
            ${String(d.customOrigin || '').trim() ? `<button type="button" class="sip-nav-clear-btn" data-act="clear-tr-origin">恢復自動</button>` : ''}
          </div>
          <input id="sip-tr-origin" type="text" class="sip-input" style="padding:7px 9px;font-size:12.5px;" value="${esc(d.customOrigin || '')}" placeholder="${esc(autoFrom.display)}" />
        </div>

        <div class="sip-field">
          <div class="sip-nav-lbl-row">
            <label for="sip-tr-dest">終點（留空＝${esc(autoTo.display)}）</label>
            ${String(d.customDestination || '').trim() ? `<button type="button" class="sip-nav-clear-btn" data-act="clear-tr-dest">恢復自動</button>` : ''}
          </div>
          <input id="sip-tr-dest" type="text" class="sip-input" style="padding:7px 9px;font-size:12.5px;" value="${esc(d.customDestination || '')}" placeholder="${esc(autoTo.display)}" />
        </div>

        <div class="sip-nav-hint">
          💡 若前後站已貼 Google Maps 網址，系統會優先自動抓座標或精準地名；若檢查還是抓歪，可在此手動填入正確地名或地址覆寫。
        </div>
      </div>
    `;

    const footHtml = `
      <button type="button" class="sip-btn-cancel" data-act="close-modal">取消</button>
      <button type="button" class="sip-btn-save" style="background:#0f172a;" data-act="save-transit">💾 套用並順延後續時間</button>
    `;

    mountOrUpdateModal({
      key: 'transit-edit',
      maxWidth: '450px',
      headStyle: 'background:linear-gradient(135deg,#0f172a,#1e293b);',
      headHtml,
      bodyHtml,
      footHtml,
      footStyle: 'justify-content:flex-end;'
    });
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
    const cleanOrigin = String(d.customOrigin || '').trim();
    const cleanDest = String(d.customDestination || '').trim();
    const nextTransit = {
      method: d.method || '地鐵/捷運',
      customMethod: d.method === '自訂' ? String(d.customMethod || '').trim() : '',
      duration: Math.max(0, Number(d.duration) || 0),
      steps: cleanSteps,
      showSteps: false
    };
    if (cleanOrigin) nextTransit.customOrigin = cleanOrigin;
    if (cleanDest) nextTransit.customDestination = cleanDest;
    day.transit[segIdx] = nextTransit;

    recalculateDayFlexible(dayIdx);
    closeModal();
    scheduleRender(true);
    showToast('🚆 已更新交通時間與導航設定');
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
    const navInfo = resolveTransitNavInfo(fromItem, toItem, tr, vm.tripData?.destination);

    const headHtml = `
      <div style="min-width:0;">
        <div style="font-size:10.5px;font-weight:800;opacity:0.9;">DAY ${dayIdx + 1} · ${esc((day.dateStr || '').split(' ')[0])}</div>
        <h3 class="sip-modal-title">${meta.icon} ${esc(meta.label)}轉乘票卡</h3>
      </div>
      <button type="button" class="sip-modal-close" data-act="close-modal">✕</button>
    `;

    const bodyHtml = `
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

        <div class="sip-nav-preview-box ${navInfo.hasCustom ? 'sip-custom' : 'sip-auto'}">
          ${navInfo.hasCustom ? '📍 自訂導航：' : '🤖 自動導航：'}<strong>${esc(navInfo.originDisplay)}</strong> ➔ <strong>${esc(navInfo.destDisplay)}</strong>
        </div>

        <a href="${esc(navInfo.url)}" target="_blank" rel="noopener noreferrer"
           style="margin-top:10px;width:100%;display:flex;align-items:center;justify-content:center;gap:6px;padding:10px;border-radius:12px;text-decoration:none;color:#ffffff;font-size:13px;font-weight:900;background:${meta.grad};box-shadow:0 6px 14px rgba(15,23,42,0.16);">
          <span>🗺️</span><span>開啟 Google Maps 路線導航</span>
        </a>
      </div>
    `;

    const footHtml = `
      <button type="button" class="sip-btn-cancel" data-act="view-seg-prev" ${segIdx <= 0 ? 'disabled style="opacity:0.35;"' : ''}>◀ 上一段</button>
      <span style="font-size:12px;font-weight:900;color:#475569;">第 ${segIdx + 1} / ${totalSegs} 段</span>
      <button type="button" class="sip-btn-cancel" data-act="view-seg-next" ${segIdx >= totalSegs - 1 ? 'disabled style="opacity:0.35;"' : ''}>下一段 ▶</button>
    `;

    mountOrUpdateModal({
      key: 'transit-view',
      maxWidth: '440px',
      headStyle: `background:${meta.grad};`,
      headHtml,
      bodyHtml,
      footHtml,
      resetScroll: true
    });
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
    const headHtml = `
      <h3 class="sip-modal-title">${state.backupEditIdx === null ? '☔ 新增雨天備案 / 口袋名單' : '✏️ 編輯備案景點'}</h3>
      <button type="button" class="sip-modal-close" data-act="close-modal">✕</button>
    `;
    const bodyHtml = `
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
    `;
    const footHtml = `
      <button type="button" class="sip-btn-cancel" data-act="close-modal">取消</button>
      <button type="button" class="sip-btn-save" style="background:#d97706;" data-act="save-backup">💾 儲存備案</button>
    `;

    mountOrUpdateModal({
      key: 'backup-edit',
      maxWidth: '430px',
      headStyle: 'background:linear-gradient(135deg,#f59e0b,#d97706);',
      headHtml,
      bodyHtml,
      footHtml,
      footStyle: 'justify-content:flex-end;'
    });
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

    const headHtml = `
      <h3 class="sip-modal-title">⇄ 將 Day ${fromDayIdx + 1} 與他日整天對調</h3>
      <button type="button" class="sip-modal-close" data-act="close-modal">✕</button>
    `;
    const bodyHtml = `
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
    `;
    const footHtml = `<button type="button" class="sip-btn-cancel" data-act="close-modal">取消</button>`;

    mountOrUpdateModal({
      key: 'swap-day',
      maxWidth: '400px',
      headStyle: 'background:linear-gradient(135deg,#2563eb,#1d4ed8);',
      headHtml,
      bodyHtml,
      footHtml,
      footStyle: 'justify-content:flex-end;'
    });
  }

  // ==========================================================================
  // 11A. 🗓️ 左下角【簡表】按鈕掛載 ＆ 風格 A 精簡時間表彈窗（省去交通、只留重點）
  // ==========================================================================
  function syncBriefDockButton() {
    const vm = state.vm;
    const inTrip = Boolean(vm && vm.appState === 'TRIP');
    const walletBtn = document.getElementById('svp-btn-wallet');
    const routeBtn = document.getElementById('stp-btn-route');
    const dockEl = walletBtn?.parentElement || routeBtn?.parentElement || document.querySelector('#stp-plugin-root .stp-dock');

    if (dockEl) {
      let briefBtn = document.getElementById('sip-btn-brief');
      if (!briefBtn) {
        briefBtn = document.createElement('button');
        briefBtn.type = 'button';
        briefBtn.id = 'sip-btn-brief';
        briefBtn.className = 'stp-dock-btn';
        briefBtn.title = '開啟行程簡表（略去交通，一秒總覽重點行程）';
        briefBtn.innerHTML = '<span>🗓️</span><span class="stp-btn-label">簡表</span>';
        briefBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          openBriefItineraryModal();
        });
      }
      // 優先排在「🎫 票夾」正後方，其次排在「🚆 動線」後方，維持左下角視覺順序一致
      const anchor = walletBtn || routeBtn;
      if (anchor && anchor.parentElement === dockEl) {
        if (briefBtn.previousSibling !== anchor) {
          dockEl.insertBefore(briefBtn, anchor.nextSibling);
        }
      } else if (!briefBtn.parentElement) {
        dockEl.appendChild(briefBtn);
      }
      if (fallbackBriefBtnEl) fallbackBriefBtnEl.classList.add('sip-hidden');
    } else if (fallbackBriefBtnEl) {
      fallbackBriefBtnEl.classList.toggle('sip-hidden', !inTrip);
    }
  }

  /**
   * 篩選單日簡表項目：一律略去「🚗 交通」分類，並依目前選擇的精簡度過濾
   */
  function getBriefDayItems(day) {
    const items = Array.isArray(day?.items) ? day.items.filter(Boolean) : [];
    const nonTransit = items.filter(it => (it.category || '🔵') !== '🚗');

    if (state.briefFilter === 'allNoTransit') {
      return nonTransit;
    }
    if (state.briefFilter === 'strict') {
      return nonTransit.filter(it => Boolean(it.isImportant || (it.bookedInfo && it.bookedInfo !== false)));
    }
    // 預設 'key'（重點精選）：保留「本日摘要 / ⭐ 重要 / ✅ 已預定」；若當天皆未標記則退回顯示全部非交通站避免空白
    const picked = nonTransit.filter(it => Boolean(it.inSummary || it.isImportant || (it.bookedInfo && it.bookedInfo !== false)));
    return picked.length > 0 ? picked : nonTransit;
  }

  function buildBriefCopyText() {
    const vm = state.vm;
    const td = vm?.tripData || {};
    const itinerary = Array.isArray(td.itinerary) ? td.itinerary : [];
    const lines = [`${td.tripName || '旅遊行程'}`, ''];

    itinerary.forEach((day, idx) => {
      const items = getBriefDayItems(day);
      const shortDate = formatBriefShortDate(day?.dateStr || '');
      lines.push(`【Day ${idx + 1}${shortDate ? ` · ${shortDate}` : ''}】`);
      if (items.length === 0) {
        lines.push('（無重點行程）');
      } else {
        items.forEach(it => {
          const timeStr = it.startTime || '--:--';
          const actStr = String(it.activity || '未命名行程').trim();
          lines.push(`${timeStr} ${actStr}`);
        });
      }
      if (state.briefShowHotel && typeof vm.getHotelsForDay === 'function') {
        const hotels = vm.getHotelsForDay(idx + 1) || [];
        const hNames = hotels.map(h => h?.name).filter(Boolean).join('、');
        if (hNames) lines.push(`宿：${hNames}`);
      }
      lines.push('');
    });

    return lines.join('\n').trim();
  }

  /**
   * 繪製圓角矩形（支援單一半徑或四角獨立半徑，100% 相容各版本 Safari / Chrome）
   */
  function drawCanvasRoundRect(ctx, x, y, w, h, r) {
    const rad = typeof r === 'number'
      ? { tl: r, tr: r, br: r, bl: r }
      : { tl: r.tl || 0, tr: r.tr || 0, br: r.br || 0, bl: r.bl || 0 };
    ctx.beginPath();
    ctx.moveTo(x + rad.tl, y);
    ctx.lineTo(x + w - rad.tr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad.tr);
    ctx.lineTo(x + w, y + h - rad.br);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad.br, y + h);
    ctx.lineTo(x + rad.bl, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad.bl);
    ctx.lineTo(x, y + rad.tl);
    ctx.quadraticCurveTo(x, y, x + rad.tl, y);
    ctx.closePath();
  }

  /**
   * 自動折行量測（支援中日韓字元與英文單字，並支援第 1 行左側保留微標籤寬度）
   */
  function wrapCanvasLines(ctx, text, maxWidth, firstLineOffset = 0) {
    const str = String(text || '').trim();
    if (!str) return [''];
    const chars = Array.from(str);
    const lines = [];
    let current = '';
    let limit = Math.max(40, maxWidth - firstLineOffset);

    for (let i = 0; i < chars.length; i++) {
      const test = current + chars[i];
      if (current && ctx.measureText(test).width > limit) {
        lines.push(current);
        current = chars[i];
        limit = Math.max(40, maxWidth);
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  /**
   * 🖼️ 一鍵將【行程簡表總覽】繪製為高清長版 JPG 圖片並直接下載
   * （純原生 Canvas 2D，離線可用、零 CORS 風險、自動依總高控管 iOS 安全畫布像素上限）
   */
  function exportBriefItineraryJpg() {
    const vm = state.vm;
    const td = vm?.tripData || {};
    const itinerary = Array.isArray(td.itinerary) ? td.itinerary : [];
    if (itinerary.length === 0) {
      showToast('⚠️ 目前沒有行程天數可以匯出圖片');
      return;
    }

    try {
      const FONT_STACK = '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang TC", "Microsoft JhengHei", "Noto Sans TC", sans-serif';
      const W = 760;
      const PAD_X = 28;
      const CARD_W = W - PAD_X * 2;
      const CARD_PAD_X = 22;
      const TIME_W = 86;
      const TEXT_X_REL = CARD_PAD_X + TIME_W;
      const ROW_LINE_H = 30;
      const ROW_PAD_Y = 14;
      const DAY_HEAD_H = 54;
      const HOTEL_H = 44;
      const DAY_GAP = 18;

      const tripName = String(td.tripName || '旅遊行程').trim();
      const destStr = String(td.destination || '').trim();
      const dateRangeStr = formatCompactDateRange(td.startDate, td.endDate);
      const filterLabelMap = {
        key: '✨ 重點精選',
        strict: '⭐ 僅重要/預約',
        allNoTransit: '📍 全部行程(去交通)'
      };
      const filterLabel = filterLabelMap[state.briefFilter] || '✨ 重點精選';

      // 使用暫存量測畫布計算精準文字折行高度（第 1 輪：Layout Pass）
      const mCanvas = document.createElement('canvas');
      const mCtx = mCanvas.getContext('2d');

      mCtx.font = `900 32px ${FONT_STACK}`;
      const titleLines = wrapCanvasLines(mCtx, tripName, CARD_W - 48, 0);
      const metaSubText = [
        destStr ? `📍 ${destStr}` : '',
        dateRangeStr ? `📅 ${dateRangeStr} (${itinerary.length}天)` : `📅 共 ${itinerary.length} 天`,
        filterLabel
      ].filter(Boolean).join('   ·   ');
      mCtx.font = `700 17px ${FONT_STACK}`;
      const subLines = wrapCanvasLines(mCtx, metaSubText, CARD_W - 48, 0);
      const HERO_H = 44 + titleLines.length * 42 + 12 + subLines.length * 25 + 24;

      const dayLayouts = itinerary.map((day, idx) => {
        const dayColor = day?.themeColor || td.themeColor || '#0ea5e9';
        const pal = buildDayPalette(dayColor);
        const shortDate = formatBriefShortDate(day?.dateStr || '');
        const items = getBriefDayItems(day);
        const hotels = (state.briefShowHotel && typeof vm.getHotelsForDay === 'function')
          ? (vm.getHotelsForDay(idx + 1) || [])
          : [];
        const hotelNames = hotels.map(h => h?.name).filter(Boolean).join('、');

        const rows = items.map(it => {
          const timeStr = String(it.startTime || '--:--').trim();
          const prefixTag = String(it.prefixTag || '').trim();
          const isImp = Boolean(it.isImportant);
          const hasBooked = Boolean(it.bookedInfo && it.bookedInfo !== false);
          const bookedW = hasBooked ? 78 : 0;
          const availTextW = CARD_W - TEXT_X_REL - CARD_PAD_X - bookedW - (hasBooked ? 10 : 0);

          let tagW = 0;
          let tagTone = null;
          if (prefixTag) {
            mCtx.font = `900 15px ${FONT_STACK}`;
            tagW = Math.ceil(mCtx.measureText(prefixTag).width) + 18;
            tagTone = getPrefixTagTone(prefixTag);
          }

          const titleStr = `${isImp ? '⭐ ' : ''}${String(it.activity || '未命名行程').trim()}`;
          mCtx.font = `800 20px ${FONT_STACK}`;
          const lines = wrapCanvasLines(mCtx, titleStr, availTextW, tagW > 0 ? tagW + 8 : 0);
          const rowH = Math.max(54, lines.length * ROW_LINE_H + ROW_PAD_Y * 2);

          return {
            timeStr,
            prefixTag,
            tagW,
            tagTone,
            isImp,
            hasBooked,
            lines,
            rowH
          };
        });

        const listH = rows.length > 0
          ? rows.reduce((sum, r) => sum + r.rowH, 0) + 8
          : 56;
        const cardH = DAY_HEAD_H + listH + (hotelNames ? HOTEL_H : 0);

        return {
          dayNum: idx + 1,
          shortDate,
          pal,
          rows,
          hotelNames,
          cardH
        };
      });

      const FOOTER_H = 54;
      const TOTAL_H = 26 + HERO_H + 20 + dayLayouts.reduce((s, d) => s + d.cardH + DAY_GAP, 0) + FOOTER_H;

      // 自動控管 iOS Safari 畫布上限（總像素 <= 1400 萬且單邊 <= 15500px，預設 2x 高清）
      const maxDprByArea = Math.sqrt(14000000 / (W * TOTAL_H));
      const maxDprByH = 15500 / TOTAL_H;
      const dpr = Math.max(1, Math.min(2, maxDprByArea, maxDprByH));

      // 第 2 輪：實際繪製高清長圖
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(TOTAL_H * dpr);
      const ctx = canvas.getContext('2d', { alpha: false });
      ctx.scale(dpr, dpr);
      ctx.textBaseline = 'middle';

      // 全底色（JPG 無透明通道，鋪設清爽淺灰底）
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(0, 0, W, TOTAL_H);

      // 1. 頂部標題漸層卡片
      let curY = 26;
      const heroPal = buildDayPalette(td.themeColor || '#0284c7');
      const heroGrad = ctx.createLinearGradient(PAD_X, curY, PAD_X + CARD_W, curY + HERO_H);
      heroGrad.addColorStop(0, '#0f172a');
      heroGrad.addColorStop(0.55, heroPal.fallbackBg);
      heroGrad.addColorStop(1, '#0284c7');
      drawCanvasRoundRect(ctx, PAD_X, curY, CARD_W, HERO_H, 22);
      ctx.fillStyle = heroGrad;
      ctx.fill();

      // 頂部標題文字
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 32px ${FONT_STACK}`;
      let hy = curY + 42;
      titleLines.forEach(line => {
        ctx.fillText(line, PAD_X + 26, hy);
        hy += 42;
      });
      hy += 8;
      ctx.fillStyle = 'rgba(224, 242, 254, 0.95)';
      ctx.font = `700 17px ${FONT_STACK}`;
      subLines.forEach(line => {
        ctx.fillText(line, PAD_X + 26, hy);
        hy += 25;
      });

      curY += HERO_H + 20;

      // 2. 逐日繪製卡片
      dayLayouts.forEach(d => {
        const cardX = PAD_X;
        const cardY = curY;

        // 白色圓角外卡
        drawCanvasRoundRect(ctx, cardX, cardY, CARD_W, d.cardH, 18);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // 日頭彩色柔和條
        drawCanvasRoundRect(ctx, cardX, cardY, CARD_W, DAY_HEAD_H, { tl: 18, tr: 18, br: 0, bl: 0 });
        ctx.fillStyle = d.pal.pillBg;
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(cardX, cardY + DAY_HEAD_H);
        ctx.lineTo(cardX + CARD_W, cardY + DAY_HEAD_H);
        ctx.strokeStyle = d.pal.pillBorder;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Day N 膠囊徽章
        const badgeText = `Day ${d.dayNum}`;
        ctx.font = `900 18px ${FONT_STACK}`;
        const badgeW = Math.ceil(ctx.measureText(badgeText).width) + 24;
        drawCanvasRoundRect(ctx, cardX + 18, cardY + 11, badgeW, 32, 9);
        ctx.fillStyle = d.pal.textAccent;
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillText(badgeText, cardX + 30, cardY + 27.5);

        // 正確的日期（例：01/23 (六)）
        ctx.fillStyle = '#0f172a';
        ctx.font = `900 20px ${FONT_STACK}`;
        ctx.fillText(d.shortDate || '', cardX + 18 + badgeW + 12, cardY + 27.5);

        // 右側站數小字
        const cntLabel = `${d.rows.length} 項`;
        ctx.font = `800 15px ${FONT_STACK}`;
        ctx.fillStyle = d.pal.textAccent;
        const cntW = ctx.measureText(cntLabel).width;
        ctx.fillText(cntLabel, cardX + CARD_W - 20 - cntW, cardY + 27.5);

        // 每日行程明細列
        let rowY = cardY + DAY_HEAD_H + 4;
        if (d.rows.length === 0) {
          ctx.fillStyle = '#94a3b8';
          ctx.font = `700 17px ${FONT_STACK}`;
          ctx.fillText('（當日無重點行程）', cardX + CARD_PAD_X, rowY + 26);
          rowY += 52;
        } else {
          d.rows.forEach((r, rIdx) => {
            if (rIdx > 0) {
              ctx.beginPath();
              ctx.moveTo(cardX + CARD_PAD_X, rowY);
              ctx.lineTo(cardX + CARD_W - CARD_PAD_X, rowY);
              ctx.strokeStyle = '#f1f5f9';
              ctx.lineWidth = 1.2;
              ctx.stroke();
            }

            const firstLineY = rowY + ROW_PAD_Y + ROW_LINE_H / 2;

            // 時間欄
            ctx.fillStyle = d.pal.textAccent;
            ctx.font = `900 19px ${FONT_STACK}`;
            ctx.fillText(r.timeStr, cardX + CARD_PAD_X, firstLineY);

            // 前置彩色微標籤（若有）
            let line1X = cardX + TEXT_X_REL;
            if (r.prefixTag && r.tagTone) {
              drawCanvasRoundRect(ctx, line1X, firstLineY - 12, r.tagW, 24, 6);
              ctx.fillStyle = r.tagTone.bg;
              ctx.fill();
              ctx.strokeStyle = r.tagTone.border;
              ctx.lineWidth = 1;
              ctx.stroke();
              ctx.fillStyle = r.tagTone.text;
              ctx.font = `900 15px ${FONT_STACK}`;
              ctx.fillText(r.prefixTag, line1X + 9, firstLineY + 0.5);
              line1X += r.tagW + 8;
            }

            // 景點名稱（自動完整折行）
            ctx.fillStyle = r.isImp ? '#e11d48' : '#0f172a';
            ctx.font = `800 20px ${FONT_STACK}`;
            r.lines.forEach((ln, lIdx) => {
              const lx = lIdx === 0 ? line1X : (cardX + TEXT_X_REL);
              const ly = firstLineY + lIdx * ROW_LINE_H;
              ctx.fillText(ln, lx, ly);
            });

            // 右側「✅ 預約」小徽章
            if (r.hasBooked) {
              const bW = 72;
              const bX = cardX + CARD_W - CARD_PAD_X - bW;
              drawCanvasRoundRect(ctx, bX, firstLineY - 13, bW, 26, 7);
              ctx.fillStyle = '#ecfdf5';
              ctx.fill();
              ctx.strokeStyle = '#a7f3d0';
              ctx.lineWidth = 1;
              ctx.stroke();
              ctx.fillStyle = '#047857';
              ctx.font = `900 14px ${FONT_STACK}`;
              ctx.fillText('✅ 預約', bX + 10, firstLineY + 0.5);
            }

            rowY += r.rowH;
          });
        }

        // 當晚住宿底欄
        if (d.hotelNames) {
          const hyTop = cardY + d.cardH - HOTEL_H;
          drawCanvasRoundRect(ctx, cardX, hyTop, CARD_W, HOTEL_H, { tl: 0, tr: 0, br: 18, bl: 18 });
          ctx.fillStyle = '#f8fafc';
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(cardX, hyTop);
          ctx.lineTo(cardX + CARD_W, hyTop);
          ctx.strokeStyle = '#e2e8f0';
          ctx.lineWidth = 1;
          ctx.stroke();

          ctx.fillStyle = '#4338ca';
          ctx.font = `800 16px ${FONT_STACK}`;
          const maxHotelW = CARD_W - CARD_PAD_X * 2;
          let hStr = `🏨 宿：${d.hotelNames}`;
          while (hStr.length > 6 && ctx.measureText(hStr).width > maxHotelW) {
            hStr = hStr.slice(0, -2) + '…';
          }
          ctx.fillText(hStr, cardX + CARD_PAD_X, hyTop + HOTEL_H / 2 + 0.5);
        }

        curY += d.cardH + DAY_GAP;
      });

      // 3. 底部頁尾資訊
      const footText = `${tripName} · 行程簡表總覽`;
      ctx.fillStyle = '#94a3b8';
      ctx.font = `700 14px ${FONT_STACK}`;
      const fw = ctx.measureText(footText).width;
      ctx.fillText(footText, (W - fw) / 2, curY + 22);

      // 4. 轉成 JPG 並觸發下載
      const safeName = tripName.replace(/[\\/:*?"<>|]/g, '_').slice(0, 40) || '旅遊行程';
      const fileName = `${safeName}_行程簡表.jpg`;

      const triggerDownload = (href, revokeAfter = false) => {
        const a = document.createElement('a');
        a.href = href;
        a.download = fileName;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
          a.remove();
          if (revokeAfter) {
            try { URL.revokeObjectURL(href); } catch (e) {}
          }
        }, 1200);
        showToast(`🖼️ 已產出並下載長圖：${fileName}`);
      };

      if (typeof canvas.toBlob === 'function') {
        canvas.toBlob((blob) => {
          if (blob) {
            triggerDownload(URL.createObjectURL(blob), true);
          } else {
            triggerDownload(canvas.toDataURL('image/jpeg', 0.92), false);
          }
          canvas.width = 0;
          canvas.height = 0;
        }, 'image/jpeg', 0.92);
      } else {
        triggerDownload(canvas.toDataURL('image/jpeg', 0.92), false);
        canvas.width = 0;
        canvas.height = 0;
      }
    } catch (err) {
      console.error('[itinerary-plugin] exportBriefItineraryJpg error:', err);
      showToast('⚠️ 產生簡表長圖失敗，請稍後再試');
    }
  }

  function openBriefItineraryModal() {
    const vm = state.vm;
    if (!vm || vm.appState !== 'TRIP') return;
    lockScroll(false);
    state.activeModal = 'brief-itinerary';
    renderBriefItineraryModal(true);
  }

  function renderBriefItineraryModal(resetScroll = false) {
    if (!modalHostEl || state.activeModal !== 'brief-itinerary') return;
    const vm = state.vm;
    const td = vm?.tripData || {};
    const itinerary = Array.isArray(td.itinerary) ? td.itinerary : [];
    const todayIdx = getTodayDayIndex();

    const filterOpts = [
      { key: 'key', label: '✨ 重點精選', tip: '略去交通，優先留摘要／重要／預約站' },
      { key: 'strict', label: '⭐ 僅重要/預約', tip: '只留星號紅字與已預定站點' },
      { key: 'allNoTransit', label: '📍 全部(去交通)', tip: '顯示全部景點美食，不含純交通站' }
    ];

    let totalShown = 0;

    const daysHtml = itinerary.length === 0
      ? `<div class="sip-empty-day">尚未建立行程天數，請先於上方設定旅遊日期。</div>`
      : itinerary.map((day, idx) => {
          const dayColor = day?.themeColor || td.themeColor || '#0ea5e9';
          const pal = buildDayPalette(dayColor);
          const items = getBriefDayItems(day);
          totalShown += items.length;
          const shortDate = formatBriefShortDate(day?.dateStr || '');
          const hotels = (state.briefShowHotel && typeof vm.getHotelsForDay === 'function')
            ? (vm.getHotelsForDay(idx + 1) || [])
            : [];
          const hotelNames = hotels.map(h => h?.name).filter(Boolean).join('、');

          return `
            <div class="sip-brief-day">
              <button type="button" class="sip-brief-day-head" data-act="brief-jump-day" data-day="${idx}"
                      style="background:${pal.pillBg};border-bottom-color:${pal.pillBorder};">
                <div class="sip-brief-day-head-left">
                  <span class="sip-brief-day-badge" style="background:${esc(pal.textAccent)};">Day ${idx + 1}</span>
                  <span class="sip-brief-day-date sip-tnum">${esc(shortDate || day?.dateStr || '')}</span>
                  ${idx === todayIdx ? '<span class="sip-brief-today-pill">📍 今日</span>' : ''}
                </div>
                <span class="sip-brief-jump-lbl" style="color:${esc(pal.textAccent)};">跳至該天 ➔</span>
              </button>

              <div class="sip-brief-list">
                ${items.length === 0 ? `
                  <div style="text-align:center;padding:8px 4px;font-size:11.5px;font-weight:700;color:#94a3b8;">
                    ${state.briefFilter === 'strict' ? '此天無標記「⭐ 重要」或「✅ 預約」的站點' : '當日尚無安排重點行程'}
                  </div>
                ` : items.map(it => {
                  const cat = it.category && it.category !== '🔵' ? it.category : '📍';
                  const hasBooked = Boolean(it.bookedInfo && it.bookedInfo !== false);
                  return `
                    <button type="button" class="sip-brief-row" data-act="brief-jump-day" data-day="${idx}">
                      <span class="sip-brief-time sip-tnum" style="color:${esc(pal.textAccent)};">${esc(it.startTime || '--:--')}</span>
                      <span class="sip-brief-cat">${cat}</span>
                      <span class="sip-brief-name ${it.isImportant ? 'sip-imp' : ''}">
                        ${renderPrefixTagHtml(it.prefixTag, true)}${it.isImportant ? '⭐' : ''}${esc(it.activity || '未命名行程')}
                      </span>
                      ${hasBooked ? '<span class="sip-brief-booked">✅ 預約</span>' : ''}
                    </button>
                  `;
                }).join('')}
              </div>

              ${hotelNames ? `
                <div class="sip-brief-hotel">
                  <span>🏨</span><span>${esc(hotelNames)}</span>
                </div>
              ` : ''}
            </div>
          `;
        }).join('');

    const headHtml = `
      <div style="min-width:0;">
        <h3 class="sip-modal-title">🗓️ 行程簡表總覽</h3>
        <div style="font-size:10.5px;font-weight:700;color:#bae6fd;margin-top:2px;">已略去交通移動 · 點任一天立即跳轉</div>
      </div>
      <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;">
        <button type="button" class="sip-brief-img-btn" data-act="brief-export-jpg" title="一鍵產出高畫質長版 JPG 圖片並下載">🖼️ 存長圖</button>
        <button type="button" class="sip-brief-copy-btn" data-act="brief-copy" title="一鍵複製純文字簡表貼 LINE">📋 複製</button>
        <button type="button" class="sip-modal-close" data-act="close-modal">✕</button>
      </div>
    `;

    const bodyHtml = `
      <div class="sip-brief-bar">
        <div class="sip-brief-pills sip-no-scroll">
          ${filterOpts.map(opt => `
            <button type="button" class="sip-brief-pill ${state.briefFilter === opt.key ? 'sip-active' : ''}"
                    data-act="brief-filter" data-val="${esc(opt.key)}" title="${esc(opt.tip)}">
              ${esc(opt.label)}
            </button>
          `).join('')}
        </div>
        <button type="button" class="sip-brief-hotel-toggle ${state.briefShowHotel ? 'sip-on' : ''}"
                data-act="brief-toggle-hotel" title="顯示或隱藏每天住宿飯店">
          🏨 宿
        </button>
      </div>
      ${daysHtml}
    `;

    const footHtml = `
      <span class="sip-tnum" style="font-size:11.5px;font-weight:800;color:#64748b;">共 ${itinerary.length} 天 · 顯示 ${totalShown} 項重點</span>
      <button type="button" class="sip-btn-cancel" data-act="close-modal">關閉</button>
    `;

    mountOrUpdateModal({
      key: 'brief-itinerary',
      maxWidth: '460px',
      headStyle: 'background:linear-gradient(135deg,#0c4a6e 0%,#0284c7 100%);',
      headHtml,
      bodyHtml,
      footHtml,
      resetScroll
    });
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

    lockScroll(true);
    state.lightbox = {
      dayIdx,
      itemIdx,
      fromDraft,
      title: targetObj.activity || '景點照片',
      slides: gal.slides,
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

            ${(canEdit && total > 1) ? (
              isCover
                ? `<span class="sip-lb-pill sip-star-on" style="cursor:default;">★ 目前首圖</span>`
                : `<button type="button" class="sip-lb-pill sip-star-act" data-lb-act="set-cover">⭐ 設為首圖</button>`
            ) : ''}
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
      if (!curSlide || !targetObj || !Array.isArray(targetObj.images)) return;

      if (curSlide.userIdx > 0 && targetObj.images[curSlide.userIdx]) {
        const picked = targetObj.images.splice(curSlide.userIdx, 1)[0];
        targetObj.images.unshift(picked);
        showToast('⭐ 已將此照片設為首圖');
      }

      const nextGal = getSpotGalleryData(targetObj);
      lb.slides = nextGal.slides;
      lb.index = 0;
      resetLightboxZoom();
      renderLightbox();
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
    // 即時預覽日頭卡漸層、當日淡粉彩底紙與卡片左側飾條，不中斷系統選色盤拖曳
    const pal = buildDayPalette(inp.value);
    const section = document.querySelector(`[data-day-section="${dayIdx}"]`);
    if (section) {
      section.style.background = pal.washBg;
      section.style.borderColor = pal.washBorder;
      section.querySelectorAll('.sip-spot-bar').forEach(el => { el.style.background = pal.textAccent; });
      section.querySelectorAll('.sip-seq-badge').forEach(el => { el.style.background = pal.textAccent; });
      section.querySelectorAll('.sip-time-text').forEach(el => { el.style.color = pal.textAccent; });
    }
    const hero = document.querySelector(`[data-day-hero="${dayIdx}"]`);
    if (hero) {
      hero.style.backgroundColor = pal.fallbackBg;
      hero.style.backgroundImage = pal.grad;
      hero.style.boxShadow = pal.heroShadow;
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
      } else if (state.activeModal === 'spot-edit' && e.target?.id === 'sip-f-ptag-custom') {
        e.preventDefault();
        addCustomPrefixTag();
      }
    }
  }

  function addCustomPrefixTag() {
    const vm = state.vm;
    if (!state.spotDraft || !vm?.tripData) return;
    syncSpotInputsToDraft();
    const clean = String(state.spotDraft.customPrefixInput || '').trim();
    if (!clean) {
      showToast('⚠️ 請先輸入要新增的標籤文字');
      return;
    }
    const colorKey = state.spotDraft.customPrefixColorKey || 'purple';
    if (!Array.isArray(vm.tripData.customPrefixTags)) vm.tripData.customPrefixTags = [];
    const existing = vm.tripData.customPrefixTags.find(c => c && String(c.text || '').trim() === clean);
    if (existing) {
      existing.colorKey = colorKey;
    } else {
      vm.tripData.customPrefixTags.unshift({ text: clean, colorKey });
    }
    state.spotDraft.prefixTag = clean;
    state.spotDraft.customPrefixInput = '';
    renderSpotEditModal();
    scheduleRender(false);
    showToast(`⭐ 已加入常用標籤「${clean}」並套用`);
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
      // 方案 2 防呆：景點 / 交通 / 備案編輯表單禁止點擊黑背景誤關，防止選字拖出視窗丟稿
      if (state.activeModal === 'spot-edit' || state.activeModal === 'transit-edit' || state.activeModal === 'backup-edit') {
        return;
      }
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
      scheduleRender(true);
    } else if (act === 'mode-raw') {
      if (vm.isEditor) {
        state.proMode = false;
        state.settingsOpen = false;
        scheduleRender(true);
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
      renderItineraryStageNow(0);
    } else if (act === 'toggle-backups' && day) {
      day.showBackups = !day.showBackups;
      renderItineraryStageNow(0);
    } else if (act === 'open-img' && !isNaN(dayIdx) && !isNaN(itemIdx)) {
      openSpotLightbox(dayIdx, itemIdx, 0, false);
    } else if (act === 'open-memo' && day?.items?.[itemIdx]) {
      const it = day.items[itemIdx];
      const memoText = it?.memo && it.memo !== false ? String(it.memo).trim() : '';
      if (!memoText) return;
      if (typeof vm.openMemoModal === 'function') {
        vm.openMemoModal(it);
      } else if (typeof vm.customAlert === 'function') {
        vm.customAlert(`📝 ${it.activity || '景點筆記'}\n\n${memoText}`);
      } else {
        showToast(`📝 ${memoText}`);
      }
    } else if (act === 'open-spot-edit' && vm.isEditor) {
      openSpotEditModal(dayIdx, itemIdx);
    } else if (act === 'open-transit-edit' && vm.isEditor) {
      openTransitEditModal(dayIdx, itemIdx);
    } else if (act === 'open-transit-view') {
      openTransitViewModal(dayIdx, itemIdx);
    } else if (act === 'view-seg-prev' && state.activeModal === 'transit-view') {
      if (state.modalItemIdx > 0) {
        state.modalItemIdx -= 1;
        renderTransitViewModal();
      }
    } else if (act === 'view-seg-next' && state.activeModal === 'transit-view') {
      const curDay = vm.tripData?.itinerary?.[state.modalDayIdx];
      const maxSeg = Math.max(0, (curDay?.items?.length || 1) - 2);
      if (state.modalItemIdx < maxSeg) {
        state.modalItemIdx += 1;
        renderTransitViewModal();
      }
    } else if (act === 'move-up' && vm.isEditor && day?.items) {
      if (itemIdx > 0 && itemIdx < day.items.length) {
        const arr = day.items;
        [arr[itemIdx - 1], arr[itemIdx]] = [arr[itemIdx], arr[itemIdx - 1]];
        recalculateDayFlexible(dayIdx);
        scheduleRender(true);
        showToast('⬆️ 已上移並自動重算時間');
      }
    } else if (act === 'move-down' && vm.isEditor && day?.items) {
      if (itemIdx >= 0 && itemIdx < day.items.length - 1) {
        const arr = day.items;
        [arr[itemIdx + 1], arr[itemIdx]] = [arr[itemIdx], arr[itemIdx + 1]];
        recalculateDayFlexible(dayIdx);
        scheduleRender(true);
        showToast('⬇️ 已下移並自動重算時間');
      }
    } else if (act === 'toggle-lock' && vm.isEditor && day?.items?.[itemIdx]) {
      const target = day.items[itemIdx];
      target.lockTime = !target.lockTime;
      if (target.autoSyncId) target.autoSyncCustomized = true;
      recalculateDayFlexible(dayIdx);
      scheduleRender(true);
      showToast(target.lockTime ? `🔒 已鎖定在 ${target.startTime}` : '🔗 已切回自動接續前站');
    } else if (act === 'align-prev-stay' && vm.isEditor && day?.items?.[itemIdx]) {
      const target = day.items[itemIdx];
      const late = Math.max(0, Number(el.getAttribute('data-late')) || 0);
      const curStay = calcStayFromItem(target);
      target.stay = Math.max(0, curStay - late);
      recalculateDayFlexible(dayIdx);
      scheduleRender(true);
      showToast(`⚡ 已將「${target.activity || '前站'}」縮短 ${formatDur(late)} 對齊時間`);
    } else if (act === 'toggle-autosync' && vm.isEditor) {
      const stype = el.getAttribute('data-stype');
      const cfg = ensureAutoSyncConfig();
      if (stype && stype in cfg) {
        cfg[stype] = !cfg[stype];
        syncExternalToItinerary(true);
        scheduleRender(true);
      }
    } else if (act === 'restore-autosync' && vm.isEditor) {
      const cfg = ensureAutoSyncConfig();
      cfg.ignoredIds = [];
      syncExternalToItinerary(true);
      scheduleRender(true);
      showToast('♻️ 已找回先前刪除的自動連動項目');
    } else if (act === 'pick-lock-mode' && state.spotDraft) {
      syncSpotInputsToDraft();
      state.spotDraft.lockTime = el.getAttribute('data-val') === '1';
      renderSpotEditModal();
    } else if (act === 'add-spot' && vm.isEditor && day) {
      if (typeof vm.addItem === 'function') {
        vm.addItem(dayIdx);
        const newIdx = day.items.length - 1;
        if (day.items[newIdx]) day.items[newIdx].stay = 60;
        recalculateDayFlexible(dayIdx);
        scheduleRender(true);
        openSpotEditModal(dayIdx, newIdx);
      }
    } else if (act === 'insert-after' && vm.isEditor && day) {
      if (typeof vm.insertItemAfter === 'function') {
        vm.insertItemAfter(dayIdx, itemIdx);
        const newIdx = itemIdx + 1;
        if (day.items[newIdx]) day.items[newIdx].stay = 60;
        recalculateDayFlexible(dayIdx);
        scheduleRender(true);
        openSpotEditModal(dayIdx, newIdx);
      }
    } else if (act === 'pick-cat' && state.spotDraft) {
      syncSpotInputsToDraft();
      state.spotDraft.category = el.getAttribute('data-val') || '🔵';
      renderSpotEditModal();
    } else if (act === 'pick-prefix-tag' && state.spotDraft) {
      syncSpotInputsToDraft();
      const val = String(el.getAttribute('data-val') || '').trim();
      // 點同一個已選提示詞可一鍵取消，並清空自訂輸入欄避免誤覆蓋
      state.spotDraft.prefixTag = (state.spotDraft.prefixTag === val) ? '' : val;
      state.spotDraft.customPrefixInput = '';
      renderSpotEditModal();
    } else if (act === 'pick-prefix-color' && state.spotDraft) {
      syncSpotInputsToDraft();
      state.spotDraft.customPrefixColorKey = el.getAttribute('data-ckey') || 'purple';
      renderSpotEditModal();
    } else if (act === 'add-custom-prefix-tag' && state.spotDraft) {
      addCustomPrefixTag();
    } else if (act === 'del-custom-prefix-tag' && state.spotDraft && vm.isEditor) {
      syncSpotInputsToDraft();
      const cIdx = Number(el.getAttribute('data-cidx'));
      const list = vm.tripData?.customPrefixTags;
      if (Array.isArray(list) && !isNaN(cIdx) && list[cIdx]) {
        const removed = list.splice(cIdx, 1)[0];
        if (removed && state.spotDraft.prefixTag === removed.text) {
          state.spotDraft.prefixTag = '';
        }
        renderSpotEditModal();
        scheduleRender(false);
        showToast(`🗑️ 已移除常用標籤「${removed?.text || ''}」`);
      }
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
      renderSpotEditModal();
    } else if (act === 'cover-draft-img' && state.spotDraft) {
      syncSpotInputsToDraft();
      const ii = Number(el.getAttribute('data-img-idx'));
      if (!isNaN(ii) && ii > 0 && state.spotDraft.images[ii]) {
        const picked = state.spotDraft.images.splice(ii, 1)[0];
        state.spotDraft.images.unshift(picked);
        renderSpotEditModal();
        showToast('⭐ 已將此照片設為首圖');
      }
    } else if (act === 'zoom-draft-img' && state.spotDraft) {
      syncSpotInputsToDraft();
      const ii = Number(el.getAttribute('data-img-idx')) || 0;
      openSpotLightbox(state.modalDayIdx, state.modalItemIdx, ii, true);
    } else if (act === 'save-spot') {
      saveSpotEditModal();
    } else if (act === 'delete-spot') {
      const dIdx = state.modalDayIdx;
      const iIdx = state.modalItemIdx;
      const targetItem = vm.tripData?.itinerary?.[dIdx]?.items?.[iIdx];
      const name = targetItem?.activity || '此站行程';
      const doDel = () => {
        // 若刪除的是自動連動帶入的項目，自動記進忽略清單，絕不再自己冒出來
        if (targetItem?.autoSyncId) {
          const cfg = ensureAutoSyncConfig();
          if (!cfg.ignoredIds.includes(targetItem.autoSyncId)) {
            cfg.ignoredIds.push(targetItem.autoSyncId);
          }
        }
        if (typeof vm.deleteItem === 'function') vm.deleteItem(dIdx, iIdx);
        recalculateDayFlexible(dIdx);
        closeModal();
        scheduleRender(true);
        showToast(targetItem?.autoSyncId ? '🗑️ 已刪除（已記住不再自動帶入）' : '🗑️ 已刪除此站並重算時間');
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
    } else if (act === 'clear-tr-origin' && state.transitDraft) {
      syncTransitInputsToDraft();
      state.transitDraft.customOrigin = '';
      renderTransitEditModal();
    } else if (act === 'clear-tr-dest' && state.transitDraft) {
      syncTransitInputsToDraft();
      state.transitDraft.customDestination = '';
      renderTransitEditModal();
    } else if (act === 'test-tr-nav' && state.transitDraft) {
      syncTransitInputsToDraft();
      const d = vm.tripData?.itinerary?.[state.modalDayIdx];
      const fromItem = d?.items?.[state.modalItemIdx] || {};
      const toItem = d?.items?.[state.modalItemIdx + 1] || {};
      const navInfo = resolveTransitNavInfo(fromItem, toItem, state.transitDraft, vm.tripData?.destination);
      window.open(navInfo.url, '_blank', 'noopener,noreferrer');
      showToast(`🧪 已試開導航：${navInfo.originDisplay} ➔ ${navInfo.destDisplay}`);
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
    } else if (act === 'brief-filter') {
      state.briefFilter = el.getAttribute('data-val') || 'key';
      renderBriefItineraryModal(false);
    } else if (act === 'brief-toggle-hotel') {
      state.briefShowHotel = !state.briefShowHotel;
      renderBriefItineraryModal(false);
    } else if (act === 'brief-copy') {
      copyText(buildBriefCopyText()).then(ok => {
        if (ok) showToast('📋 已複製行程簡表，可直接貼到 LINE！');
      });
    } else if (act === 'brief-export-jpg') {
      exportBriefItineraryJpg();
    } else if (act === 'brief-jump-day') {
      if (!isNaN(dayIdx)) {
        closeModal();
        if (typeof vm.switchTab === 'function') vm.switchTab('行程');
        else vm.currentView = '行程';
        vm.activeDayTab = dayIdx;
        window.scrollTo({ top: 0, behavior: 'smooth' });
        showToast(`⚡ 已跳轉至 Day ${dayIdx + 1}`);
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
    clearLegacyAutoImgCache();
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
        if (vm.activeImage || vm.confirmDialog?.show || vm.alertDialog?.show) return;
        closeModal();
      }
    });

    // 使用 flush: 'post' 確保切分頁與切天數瞬間零閃爍
    if (typeof vm.$watch === 'function') {
      vm.$watch(() => vm.appState, (appState) => {
        if (appState !== 'TRIP' && state.activeModal === 'brief-itinerary') {
          closeModal();
        }
        tryAutoSelectToday();
        autoFillEmergencyFromTrip();
        syncExternalToItinerary(false);
        syncBriefDockButton();
        scheduleRender(true);
      }, { flush: 'post' });
      vm.$watch(() => vm.currentTripId, () => {
        state.lastAutoSyncSig = '';
        tryAutoSelectToday();
        autoFillEmergencyFromTrip();
        syncExternalToItinerary(false);
        scheduleRender(true);
      }, { flush: 'post' });
      vm.$watch(() => vm.currentView, (view) => {
        if (view !== '行程') {
          closeLightbox();
          if (state.activeModal && state.activeModal !== 'brief-itinerary') closeModal();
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
          if (state.activeModal && state.activeModal !== 'transit-view' && state.activeModal !== 'brief-itinerary') {
            closeModal();
          }
        }
        scheduleRender(true);
      }, { flush: 'post' });
      vm.$watch(() => vm.tripData?.itinerary, () => {
        scheduleRender(false);
        if (state.activeModal === 'brief-itinerary') renderBriefItineraryModal(false);
      }, { deep: true, flush: 'post' });
      vm.$watch(() => vm.tripData?.customPrefixTags, () => {
        scheduleRender(false);
        if (state.activeModal === 'brief-itinerary') renderBriefItineraryModal(false);
      }, { deep: true, flush: 'post' });
      vm.$watch(() => vm.tripData?.accommodations, () => {
        autoFillEmergencyFromTrip();
        syncExternalToItinerary(false);
        scheduleRender(false);
        if (state.activeModal === 'brief-itinerary') renderBriefItineraryModal(false);
      }, { deep: true, flush: 'post' });
      vm.$watch(() => vm.tripData?.flights, () => {
        autoFillEmergencyFromTrip();
        syncExternalToItinerary(false);
        scheduleRender(false);
      }, { deep: true, flush: 'post' });
      vm.$watch(() => vm.tripData?.transports, () => {
        syncExternalToItinerary(false);
        scheduleRender(false);
      }, { deep: true, flush: 'post' });
      vm.$watch(() => vm.tripData?.shoppingList, () => scheduleRender(false), { deep: true, flush: 'post' });
      vm.$watch(() => vm.tripData?.themeColor, () => scheduleRender(false), { flush: 'post' });
      vm.$watch(() => vm.tripData?.tripName, () => scheduleRender(false), { flush: 'post' });
      vm.$watch(() => vm.tripData?.destination, () => scheduleRender(false), { flush: 'post' });
      vm.$watch(() => vm.tripData?.startDate, () => {
        tryAutoSelectToday();
        syncExternalToItinerary(false);
        scheduleRender(false);
      }, { flush: 'post' });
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
    tryAutoSelectToday();
    autoFillEmergencyFromTrip();
    syncExternalToItinerary(false);
    scheduleRender(true);

    // 確保左下角「🗓️ 簡表」按鈕在 travel-plugin.js 與 wallet-plugin.js 載入後精準排在「🎫 票夾」旁邊
    syncBriefDockButton();
    let briefChecks = 0;
    state.briefDockTimer = setInterval(() => {
      briefChecks += 1;
      syncBriefDockButton();
      if ((document.getElementById('sip-btn-brief') && document.getElementById('svp-btn-wallet')) || briefChecks > 60) {
        clearInterval(state.briefDockTimer);
      }
    }, 150);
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
