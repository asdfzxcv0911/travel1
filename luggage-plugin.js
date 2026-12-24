/**
 * ============================================================================
 * 智慧旅遊計畫 - 行李打包清單專業美化獨立外掛 (luggage-plugin.js)
 * 架構：IIFE + Vue 3 Instance Safe Hooking + Non-Invasive Isolated DOM
 * 特點：完全不修改 index.html / travel-plugin.js / flight-plugin.js / transport-plugin.js / hotel-plugin.js
 * 內含核心特色：
 *   1. 📊 頂部「智慧打包儀表板」：進度條、剩餘件數、隨身/托運統計、100% 慶祝橫幅與回程重置
 *   2. 🔎 實戰快篩膠囊：全部 / ⏳ 還沒收 / ✅ 已打包 / 🎒 隨身 / 🧳 托運（有標記自動出現）
 *   3. 🎒 隨身 / 🧳 托運一鍵標記 ＋ 🔢 精巧數量膠囊（國內外通用，未標記時完全不佔視覺）
 *   4. 🎨 分類自動配色與圖示 ＋ 點擊標題收合 ＋ 底部「打字按 Enter 連加」超快輸入列
 *   5. ⚡ 內建 7 大情境打包模板庫（國內/出國/自駕/冬季賞雪/海島戲水/親子/攝影，勾選疊加不重複）
 *   6. ⚡ Vue post-flush 零閃爍同步渲染 ＋ 預覽與分享連結徹底隱藏原始版面
 * ============================================================================
 */
(() => {
  'use strict';

  // 防止重複載入
  if (window.__SMART_LUGGAGE_PLUGIN_LOADED__) return;
  window.__SMART_LUGGAGE_PLUGIN_LOADED__ = true;

  // ==========================================================================
  // 1. 外掛獨立狀態管理
  // ==========================================================================
  const state = {
    vm: null,
    proMode: true,             // 編輯模式下暫看原始清單的開關（預覽與分享一律強制為 true）
    settingsOpen: false,       // 編輯模式右上角「⚙️」展開狀態
    activeFilter: 'ALL',       // 'ALL' | 'UNCHECKED' | 'CHECKED' | 'CARRY' | 'HOLD'
    collapsedCats: {},         // 記錄已收合的分類 { [catIdx]: true }
    quickDrafts: {},           // 暫存各分類快速新增輸入文字 { [catIdx]: string }
    activeModal: null,         // 'templates' | 'edit-item' | 'edit-cat' | null
    activeTemplateKey: 'outbound',
    templateSelection: {},     // 記錄模板內各品項勾選狀態 { [key_idx]: boolean }
    editTarget: null,          // { catIdx, itemIdx } 或 { catIdx }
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
  // 2. 分類智慧配色字典與 7 大情境打包模板庫（台灣 & 出國通用）
  // ==========================================================================
  const CATEGORY_THEMES = [
    {
      match: ['證件', '文件', '金錢', '護照', '錢包', '證照', '卡', '票'],
      icon: '🪪',
      accent: '#2563eb',
      headBg: 'linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)',
      border: '#bfdbfe',
      text: '#1e40af'
    },
    {
      match: ['電子', '3C', '充電', '攝影', '相機', '器材', '網路'],
      icon: '🔌',
      accent: '#7c3aed',
      headBg: 'linear-gradient(135deg, #f5f3ff 0%, #ede9fe 100%)',
      border: '#ddd6fe',
      text: '#5b21b6'
    },
    {
      match: ['衣物', '穿搭', '服飾', '鞋', '保暖', '冬季', '賞雪', '外套'],
      icon: '👕',
      accent: '#e11d48',
      headBg: 'linear-gradient(135deg, #fff1f2 0%, #ffe4e6 100%)',
      border: '#fecdd3',
      text: '#9f1239'
    },
    {
      match: ['盥洗', '保養', '化妝', '清潔', '洗沐', '日用'],
      icon: '🧴',
      accent: '#0d9488',
      headBg: 'linear-gradient(135deg, #f0fdfa 0%, #ccfbf1 100%)',
      border: '#99f6e4',
      text: '#115e59'
    },
    {
      match: ['醫藥', '藥品', '保健', '急救', '醫療', '健康'],
      icon: '💊',
      accent: '#dc2626',
      headBg: 'linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%)',
      border: '#fecaca',
      text: '#991b1b'
    },
    {
      match: ['親子', '育兒', '小孩', '嬰兒', '寶寶', '兒童'],
      icon: '🧸',
      accent: '#d97706',
      headBg: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)',
      border: '#fde68a',
      text: '#92400e'
    },
    {
      match: ['自駕', '開車', '車用', '海島', '戲水', '戶外', '露營', '裝備'],
      icon: '🧭',
      accent: '#0284c7',
      headBg: 'linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%)',
      border: '#bae6fd',
      text: '#075985'
    }
  ];

  const FALLBACK_THEMES = [
    { icon: '🎒', accent: '#d97706', headBg: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)', border: '#fde68a', text: '#92400e' },
    { icon: '📦', accent: '#4f46e5', headBg: 'linear-gradient(135deg, #eef2ff 0%, #e0e7ff 100%)', border: '#c7d2fe', text: '#3730a3' },
    { icon: '✨', accent: '#059669', headBg: 'linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%)', border: '#a7f3d0', text: '#065f46' },
    { icon: '🧳', accent: '#db2777', headBg: 'linear-gradient(135deg, #fdf2f8 0%, #fce7f3 100%)', border: '#fbcfe8', text: '#9d174d' }
  ];

  function getCategoryTheme(name, idx) {
    const str = String(name || '').toUpperCase();
    for (const t of CATEGORY_THEMES) {
      if (t.match.some(kw => str.includes(kw.toUpperCase()))) {
        return t;
      }
    }
    return FALLBACK_THEMES[idx % FALLBACK_THEMES.length];
  }

  /**
   * 內建 7 大情境打包模板庫（可自由勾選補入，自動略過重複品項）
   * carryType: '' (不拘) | 'carry' (🎒 隨身) | 'checked' (🧳 托運)
   */
  const PACKING_TEMPLATES = [
    {
      key: 'domestic',
      icon: '🇹🇼',
      title: '國內輕旅行必備',
      desc: '適合週末小旅行、台灣環島或溫泉住宿',
      items: [
        { category: '重要文件與金錢', name: '身分證 / 健保卡', carryType: 'carry' },
        { category: '重要文件與金錢', name: '現金與信用卡', carryType: 'carry' },
        { category: '電子產品', name: '手機與充電線', carryType: 'carry' },
        { category: '電子產品', name: '行動電源', carryType: 'carry' },
        { category: '衣物與盥洗', name: '換洗衣物與貼身衣物', carryType: '' },
        { category: '衣物與盥洗', name: '睡衣 / 輕便外套', carryType: '' },
        { category: '衣物與盥洗', name: '個人盥洗與保養品', carryType: '' },
        { category: '衣物與盥洗', name: '折疊傘 / 環保水壺', carryType: '' }
      ]
    },
    {
      key: 'outbound',
      icon: '✈️',
      title: '出國通用必備',
      desc: '搭機安檢已自動區分「隨身」與「托運」',
      items: [
        { category: '重要文件與金錢', name: '護照（確認效期滿 6 個月）', carryType: 'carry' },
        { category: '重要文件與金錢', name: '外幣現金與海外回饋信用卡', carryType: 'carry' },
        { category: '重要文件與金錢', name: '機票 / 飯店 / 保險憑證影本', carryType: 'carry' },
        { category: '重要文件與金錢', name: '原子筆（飛機上填入境卡）', carryType: 'carry' },
        { category: '電子產品', name: '行動電源（限隨身禁托運）', carryType: 'carry' },
        { category: '電子產品', name: 'SIM 卡針 / eSIM 漫遊確認', carryType: 'carry' },
        { category: '電子產品', name: '萬國轉接頭 / 多孔充電器', carryType: 'checked' },
        { category: '衣物與盥洗', name: '超過 100ml 液體與保養品', carryType: 'checked' },
        { category: '衣物與盥洗', name: '指甲剪 / 小剪刀（禁隨身）', carryType: 'checked' },
        { category: '衣物與盥洗', name: '電子行李秤 / 折疊購物袋', carryType: 'checked' },
        { category: '醫藥保健', name: '個人常備藥 / 暈機藥 / OK繃', carryType: 'carry' }
      ]
    },
    {
      key: 'selfdrive',
      icon: '🚗',
      title: '自駕旅遊裝備包',
      desc: '租車取車證件與車內實戰好物',
      items: [
        { category: '自駕裝備', name: '台灣駕照正本', carryType: 'carry' },
        { category: '自駕裝備', name: '日文譯本 / 國際駕照', carryType: 'carry' },
        { category: '自駕裝備', name: '車用手機支架', carryType: 'checked' },
        { category: '自駕裝備', name: '車用充電器與充電線', carryType: 'carry' },
        { category: '自駕裝備', name: '太陽眼鏡（防逆光）', carryType: 'carry' },
        { category: '自駕裝備', name: '零錢袋（過路費與停車費）', carryType: 'carry' }
      ]
    },
    {
      key: 'winter',
      icon: '❄️',
      title: '冬季 / 賞雪裝備',
      desc: '防寒保暖與雪地行走防滑準備',
      items: [
        { category: '冬季保暖', name: '發熱衣與發熱褲', carryType: 'checked', qty: 3 },
        { category: '冬季保暖', name: '防風防水保暖外套', carryType: 'carry' },
        { category: '冬季保暖', name: '毛帽 / 圍巾 / 防風觸控手套', carryType: 'carry' },
        { category: '冬季保暖', name: '暖暖包（貼式 / 手握）', carryType: 'checked', qty: 6 },
        { category: '冬季保暖', name: '防水防滑靴 / 簡易冰爪', carryType: 'checked' },
        { category: '冬季保暖', name: '高保濕乳液 / 護唇膏 / 護手霜', carryType: 'carry' }
      ]
    },
    {
      key: 'beach',
      icon: '☀️',
      title: '海島 / 戲水裝備',
      desc: '防曬、防水與玩水換洗衣物',
      items: [
        { category: '海島戲水', name: '泳衣 / 泳褲 / 泳鏡', carryType: 'checked' },
        { category: '海島戲水', name: '防曬乳（海洋友善）', carryType: 'checked' },
        { category: '海島戲水', name: '太陽眼鏡與遮陽帽', carryType: 'carry' },
        { category: '海島戲水', name: '手機防水袋', carryType: 'carry' },
        { category: '海島戲水', name: '海灘拖鞋 / 涼鞋', carryType: 'checked' },
        { category: '海島戲水', name: '曬後修護蘆薈凝膠', carryType: 'checked' }
      ]
    },
    {
      key: 'family',
      icon: '👶',
      title: '親子 / 帶小孩同行',
      desc: '隨身照護備品與安撫用品',
      items: [
        { category: '親子用品', name: '兒童護照 / 健保卡', carryType: 'carry' },
        { category: '親子用品', name: '兒童常備藥（退燒 / 感冒 / 腸胃）', carryType: 'carry' },
        { category: '親子用品', name: '濕紙巾與乾洗手噴霧', carryType: 'carry' },
        { category: '親子用品', name: '備用替換衣物（防弄濕）', carryType: 'carry' },
        { category: '親子用品', name: '兒童水壺與安撫小零食', carryType: 'carry' },
        { category: '親子用品', name: '輕便折疊推車 / 背巾', carryType: 'checked' }
      ]
    },
    {
      key: 'photo',
      icon: '📷',
      title: '攝影 / 記錄裝備',
      desc: '鋰電池提醒隨身攜帶、腳架托運',
      items: [
        { category: '電子產品', name: '相機與鏡頭', carryType: 'carry' },
        { category: '電子產品', name: '相機備用鋰電池（限隨身）', carryType: 'carry', qty: 2 },
        { category: '電子產品', name: '記憶卡與讀卡機', carryType: 'carry' },
        { category: '電子產品', name: '輕便腳架 / 自拍棒（大支需托運）', carryType: 'checked' },
        { category: '電子產品', name: '拭鏡布與電池充電器', carryType: 'checked' }
      ]
    }
  ];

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

  function genId() {
    return 'lg_' + Math.random().toString(36).slice(2, 11);
  }

  function getCarryMeta(carryType) {
    if (carryType === 'carry') {
      return { key: 'carry', icon: '🎒', label: '隨身', cls: 'slp-tag-carry', title: '隨身登機行李（點擊切換）' };
    }
    if (carryType === 'checked') {
      return { key: 'checked', icon: '🧳', label: '托運', cls: 'slp-tag-hold', title: '托運行李（點擊切換）' };
    }
    return { key: '', icon: '＋', label: '隨身/托運', cls: 'slp-tag-none', title: '點擊標記為「隨身」或「托運」' };
  }

  function nextCarryType(current) {
    if (!current) return 'carry';
    if (current === 'carry') return 'checked';
    return '';
  }

  function computeDetailedStats(categories) {
    let total = 0;
    let checked = 0;
    let carryTotal = 0;
    let carryDone = 0;
    let holdTotal = 0;
    let holdDone = 0;

    (categories || []).forEach(cat => {
      const items = Array.isArray(cat.items) ? cat.items : [];
      items.forEach(item => {
        total += 1;
        if (item.isChecked) checked += 1;
        if (item.carryType === 'carry') {
          carryTotal += 1;
          if (item.isChecked) carryDone += 1;
        } else if (item.carryType === 'checked') {
          holdTotal += 1;
          if (item.isChecked) holdDone += 1;
        }
      });
    });

    const unchecked = Math.max(0, total - checked);
    const pct = total > 0 ? Math.round((checked / total) * 100) : 0;
    return { total, checked, unchecked, pct, carryTotal, carryDone, holdTotal, holdDone };
  }

  function itemMatchesFilter(item, filter) {
    if (filter === 'ALL') return true;
    if (filter === 'UNCHECKED') return !item.isChecked;
    if (filter === 'CHECKED') return Boolean(item.isChecked);
    if (filter === 'CARRY') return item.carryType === 'carry';
    if (filter === 'HOLD') return item.carryType === 'checked';
    return true;
  }

  // ==========================================================================
  // 4. 獨立樣式注入（#slp-inline-stage 與 #slp-overlay-root 專屬命名空間）
  // ==========================================================================
  function injectStyles() {
    if (document.getElementById('slp-plugin-styles')) return;
    const style = document.createElement('style');
    style.id = 'slp-plugin-styles';
    style.textContent = `
      /* 隱藏原生行李清單（保留 Vue DOM 供編輯者暫切原版） */
      [data-slp-hidden="1"] {
        display: none !important;
      }

      #slp-inline-stage, #slp-inline-stage *,
      #slp-overlay-root, #slp-overlay-root * {
        box-sizing: border-box;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang TC", "Microsoft JhengHei", sans-serif;
      }

      #slp-inline-stage {
        width: 100%;
        padding: 0 4px 20px;
      }
      @media (min-width: 768px) {
        #slp-inline-stage { padding: 0 0 24px; }
      }

      /* 頂部標題與操作列 */
      .slp-topbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 12px;
        padding: 0 2px;
      }
      .slp-title {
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
        .slp-title { font-size: 21px; }
      }
      .slp-top-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }
      .slp-desktop-only { display: none; }
      .slp-mobile-only { display: inline; }
      @media (min-width: 520px) {
        .slp-desktop-only { display: inline; }
        .slp-mobile-only { display: none; }
      }

      .slp-btn-ghost {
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
        transition: all 0.14s ease;
      }
      .slp-btn-ghost:hover { background: #f1f5f9; }
      .slp-btn-ghost.slp-on {
        background: #0f172a;
        border-color: #0f172a;
        color: #ffffff;
      }

      .slp-btn-tpl {
        height: 33px;
        border: 1.5px solid #fde68a;
        background: #fffbeb;
        color: #b45309;
        border-radius: 11px;
        padding: 0 10px;
        font-size: 12px;
        font-weight: 900;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        white-space: nowrap;
        box-shadow: 0 2px 6px rgba(245, 158, 11, 0.12);
        transition: all 0.14s ease;
      }
      .slp-btn-tpl:hover { background: #fef3c7; }

      .slp-btn-add {
        height: 33px;
        border: none;
        background: linear-gradient(135deg, #f59e0b, #d97706);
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
        box-shadow: 0 4px 12px rgba(217, 119, 6, 0.25);
        transition: transform 0.14s ease, filter 0.14s ease;
      }
      .slp-btn-add:hover { filter: brightness(1.06); transform: translateY(-1px); }

      /* 設定面板與暫切原版返回橫幅 */
      .slp-mode-banner {
        background: linear-gradient(135deg, #fffbeb, #fef3c7);
        border: 1.5px solid #fcd34d;
        border-radius: 16px;
        padding: 10px 14px;
        margin-bottom: 14px;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .slp-mode-banner-text {
        font-size: 12.5px;
        font-weight: 800;
        color: #92400e;
        line-height: 1.45;
      }
      .slp-mode-banner-btn {
        border: none;
        background: #d97706;
        color: #ffffff;
        border-radius: 10px;
        padding: 7px 12px;
        font-size: 12px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
      }

      .slp-settings-panel {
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
        animation: slpPop 0.16s ease-out;
      }
      .slp-settings-note {
        font-size: 11.5px;
        font-weight: 700;
        color: #64748b;
      }
      .slp-raw-link {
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
      .slp-raw-link:hover { background: #e2e8f0; }

      /* 頂部「智慧打包儀表板」 */
      .slp-dash {
        background: linear-gradient(135deg, #0f172a 0%, #1e293b 60%, #334155 100%);
        color: #ffffff;
        border-radius: 22px;
        padding: 15px 16px;
        margin-bottom: 12px;
        box-shadow: 0 12px 28px rgba(15, 23, 42, 0.15);
        border: 1px solid rgba(255, 255, 255, 0.08);
        transition: background 0.3s ease;
      }
      .slp-dash.slp-dash-done {
        background: linear-gradient(135deg, #065f46 0%, #059669 60%, #10b981 100%);
      }
      .slp-dash-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin-bottom: 10px;
      }
      .slp-dash-left {
        min-width: 0;
      }
      .slp-dash-status {
        font-size: 14.5px;
        font-weight: 900;
        color: #ffffff;
        line-height: 1.3;
      }
      .slp-dash-sub {
        font-size: 11.5px;
        font-weight: 700;
        color: rgba(255, 255, 255, 0.8);
        margin-top: 2px;
        font-variant-numeric: tabular-nums;
      }
      .slp-dash-right {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
      }
      .slp-dash-pct {
        font-size: 24px;
        font-weight: 900;
        color: #fde047;
        line-height: 1;
        font-variant-numeric: tabular-nums;
      }
      .slp-dash-done .slp-dash-pct {
        color: #ffffff;
      }
      .slp-reset-btn {
        border: 1px solid rgba(255, 255, 255, 0.25);
        background: rgba(255, 255, 255, 0.14);
        color: #ffffff;
        border-radius: 10px;
        padding: 5px 9px;
        font-size: 11px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
        transition: background 0.14s ease;
      }
      .slp-reset-btn:hover { background: rgba(255, 255, 255, 0.26); }

      .slp-prog-track {
        width: 100%;
        height: 8px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.18);
        overflow: hidden;
      }
      .slp-prog-fill {
        height: 100%;
        border-radius: 999px;
        background: linear-gradient(90deg, #fbbf24, #34d399);
        transition: width 0.3s ease;
      }
      .slp-dash-done .slp-prog-fill {
        background: #ffffff;
      }
      .slp-dash-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: 10px;
      }
      .slp-dash-chip {
        background: rgba(255, 255, 255, 0.12);
        border: 1px solid rgba(255, 255, 255, 0.18);
        color: #f8fafc;
        border-radius: 999px;
        padding: 2px 9px;
        font-size: 11px;
        font-weight: 800;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }

      /* 快篩膠囊列 */
      .slp-filter-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 12px;
      }
      .slp-filter-scroll {
        display: flex;
        gap: 6px;
        overflow-x: auto;
        padding: 2px;
        scrollbar-width: none;
        flex: 1;
        min-width: 0;
      }
      .slp-filter-scroll::-webkit-scrollbar { display: none; }
      .slp-pill {
        border: 1.5px solid #e2e8f0;
        background: #ffffff;
        color: #475569;
        border-radius: 999px;
        padding: 5px 11px;
        font-size: 12px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
        box-shadow: 0 2px 5px rgba(15, 23, 42, 0.04);
        transition: all 0.14s ease;
      }
      .slp-pill.slp-active {
        background: #0f172a;
        border-color: #0f172a;
        color: #ffffff;
      }
      .slp-pill.slp-pill-carry.slp-active {
        background: #0284c7;
        border-color: #0284c7;
      }
      .slp-pill.slp-pill-hold.slp-active {
        background: #7c3aed;
        border-color: #7c3aed;
      }
      .slp-collapse-all-btn {
        border: 1px solid #cbd5e1;
        background: #ffffff;
        color: #475569;
        border-radius: 999px;
        padding: 5px 9px;
        font-size: 11px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .slp-collapse-all-btn:hover { background: #f1f5f9; }

      /* 分類卡片網格（手機單欄 / 桌機雙欄） */
      .slp-cat-grid {
        display: grid;
        grid-template-columns: 1fr;
        gap: 14px;
        align-items: start;
      }
      @media (min-width: 768px) {
        .slp-cat-grid {
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 16px;
        }
      }

      /* 單張分類卡片 */
      .slp-cat-card {
        background: #ffffff;
        border-radius: 22px;
        overflow: hidden;
        box-shadow: 0 8px 24px rgba(15, 23, 42, 0.06);
        border: 1.5px solid #e2e8f0;
        transition: box-shadow 0.18s ease;
      }
      .slp-cat-card:hover {
        box-shadow: 0 12px 30px rgba(15, 23, 42, 0.09);
      }

      .slp-cat-head {
        padding: 12px 14px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        border-bottom: 1px solid;
        cursor: pointer;
        user-select: none;
      }
      .slp-cat-head-left {
        display: flex;
        align-items: center;
        gap: 7px;
        min-width: 0;
        flex: 1;
      }
      .slp-cat-icon {
        font-size: 18px;
        line-height: 1;
        flex-shrink: 0;
      }
      .slp-cat-name {
        font-size: 15px;
        font-weight: 900;
        line-height: 1.25;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .slp-cat-badge {
        background: rgba(255, 255, 255, 0.85);
        border-radius: 999px;
        padding: 2px 8px;
        font-size: 11px;
        font-weight: 900;
        white-space: nowrap;
        flex-shrink: 0;
        font-variant-numeric: tabular-nums;
      }
      .slp-cat-badge.slp-done {
        background: #10b981;
        color: #ffffff !important;
      }
      .slp-cat-tools {
        display: flex;
        align-items: center;
        gap: 3px;
        flex-shrink: 0;
      }
      .slp-mini-icon {
        width: 26px;
        height: 26px;
        border: none;
        border-radius: 8px;
        background: rgba(255, 255, 255, 0.65);
        color: #334155;
        font-size: 11.5px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        transition: background 0.12s ease;
      }
      .slp-mini-icon:hover { background: #ffffff; }
      .slp-mini-icon.slp-del:hover { background: #ef4444; color: #ffffff; }
      .slp-mini-icon:disabled { opacity: 0.3; cursor: not-allowed; }
      .slp-chevron {
        font-size: 10px;
        opacity: 0.7;
        margin-left: 2px;
        transition: transform 0.2s ease;
      }
      .slp-chevron.slp-rot { transform: rotate(-90deg); }

      /* 分類物品列表 */
      .slp-cat-body {
        padding: 10px 12px 12px;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .slp-item-row {
        display: flex;
        align-items: center;
        gap: 9px;
        padding: 8px 9px;
        border-radius: 13px;
        background: #f8fafc;
        border: 1px solid #eef2f6;
        transition: background 0.14s ease, border-color 0.14s ease;
      }
      .slp-item-row:hover {
        background: #f1f5f9;
        border-color: #e2e8f0;
      }
      .slp-item-row.slp-checked {
        background: #ffffff;
        border-color: #f1f5f9;
        opacity: 0.72;
      }

      /* 精緻圓角勾選框 */
      .slp-check-btn {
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
        transition: all 0.15s ease;
      }
      .slp-check-btn.slp-is-checked {
        background: #10b981;
        border-color: #10b981;
      }

      .slp-item-main {
        flex: 1;
        min-width: 0;
        cursor: pointer;
      }
      .slp-item-name {
        font-size: 13.5px;
        font-weight: 800;
        color: #0f172a;
        line-height: 1.35;
        word-break: break-word;
      }
      .slp-checked .slp-item-name {
        color: #94a3b8;
        text-decoration: line-through;
      }

      .slp-item-right {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
      }
      .slp-qty-pill {
        background: #fef3c7;
        color: #92400e;
        border: 1px solid #fde68a;
        border-radius: 999px;
        padding: 1px 7px;
        font-size: 11px;
        font-weight: 900;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }

      /* 🎒 隨身 / 🧳 托運 標籤膠囊 */
      .slp-carry-pill {
        border-radius: 999px;
        padding: 2px 8px;
        font-size: 10.5px;
        font-weight: 900;
        white-space: nowrap;
        border: 1px solid;
        display: inline-flex;
        align-items: center;
        gap: 2px;
        transition: all 0.14s ease;
      }
      .slp-carry-pill.slp-clickable { cursor: pointer; }
      .slp-carry-pill.slp-clickable:hover { filter: brightness(0.95); transform: scale(1.03); }
      .slp-tag-carry {
        background: #e0f2fe;
        border-color: #7dd3fc;
        color: #0369a1;
      }
      .slp-tag-hold {
        background: #f3e8ff;
        border-color: #d8b4fe;
        color: #6b21a8;
      }
      .slp-tag-none {
        background: #ffffff;
        border-color: #cbd5e1;
        border-style: dashed;
        color: #94a3b8;
        font-size: 10px;
        padding: 2px 6px;
      }

      .slp-row-btn {
        width: 25px;
        height: 25px;
        border: none;
        border-radius: 7px;
        background: transparent;
        color: #94a3b8;
        font-size: 12px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .slp-row-btn:hover { background: #e2e8f0; color: #0f172a; }
      .slp-row-btn.slp-del:hover { background: #fee2e2; color: #dc2626; }

      /* 分類底部「快速輸入按 Enter 連加」列 */
      .slp-quick-add {
        display: flex;
        align-items: center;
        gap: 6px;
        margin-top: 4px;
        padding-top: 8px;
        border-top: 1px dashed #e2e8f0;
      }
      .slp-quick-input {
        flex: 1;
        min-width: 0;
        border: 1.5px solid #e2e8f0;
        background: #ffffff;
        border-radius: 10px;
        padding: 7px 10px;
        font-size: 12.5px;
        font-weight: 700;
        color: #0f172a;
        outline: none;
        transition: border-color 0.14s ease;
      }
      .slp-quick-input:focus { border-color: #f59e0b; }
      .slp-quick-btn {
        height: 33px;
        padding: 0 12px;
        border: none;
        border-radius: 10px;
        background: #0f172a;
        color: #ffffff;
        font-size: 13px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .slp-quick-btn:hover { background: #1e293b; }

      .slp-cat-empty {
        text-align: center;
        padding: 12px 8px;
        font-size: 12px;
        font-weight: 700;
        color: #94a3b8;
      }

      /* 整頁空狀態 */
      .slp-empty-box {
        background: #ffffff;
        border: 2px dashed #cbd5e1;
        border-radius: 24px;
        padding: 34px 18px;
        text-align: center;
      }
      .slp-empty-actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 8px;
        margin-top: 14px;
      }

      /* ====================================================================
       * 彈窗樣式：情境模板庫 / 物品與分類快速編輯
       * ==================================================================== */
      .slp-backdrop {
        position: fixed;
        inset: 0;
        z-index: 730;
        background: rgba(15, 23, 42, 0.65);
        backdrop-filter: blur(5px);
        -webkit-backdrop-filter: blur(5px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 12px;
        overscroll-behavior: contain;
        touch-action: none;
      }
      @keyframes slpPop {
        from { opacity: 0; transform: scale(0.95) translateY(8px); }
        to { opacity: 1; transform: scale(1) translateY(0); }
      }
      .slp-modal {
        width: 100%;
        max-width: 500px;
        max-height: 86vh;
        background: #ffffff;
        border-radius: 24px;
        overflow: hidden;
        box-shadow: 0 24px 55px rgba(15, 23, 42, 0.35);
        display: flex;
        flex-direction: column;
        animation: slpPop 0.2s ease-out;
      }
      .slp-modal-head {
        background: linear-gradient(135deg, #0f172a, #1e293b);
        color: #ffffff;
        padding: 14px 18px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-shrink: 0;
      }
      .slp-modal-title {
        margin: 0;
        font-size: 16px;
        font-weight: 900;
      }
      .slp-modal-close {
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
      .slp-modal-close:hover { background: rgba(255, 255, 255, 0.3); }

      .slp-modal-body {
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
        gap: 12px;
      }
      .slp-modal-foot {
        padding: 12px 16px;
        background: #ffffff;
        border-top: 1px solid #e2e8f0;
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 8px;
        flex-shrink: 0;
      }

      /* 模板庫頂部固定分頁選單（獨立於捲動區外，絕不被壓縮隱藏） */
      .slp-tpl-tabs-bar {
        background: #ffffff;
        border-bottom: 1px solid #e2e8f0;
        padding: 10px 14px;
        flex-shrink: 0;
      }
      .slp-tpl-tabs {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .slp-tpl-tab {
        border: 1.5px solid #e2e8f0;
        background: #f8fafc;
        color: #334155;
        border-radius: 999px;
        padding: 5px 10px;
        font-size: 12px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
        transition: all 0.14s ease;
      }
      .slp-tpl-tab:hover {
        background: #f1f5f9;
        border-color: #cbd5e1;
      }
      .slp-tpl-tab.slp-active {
        background: #f59e0b;
        border-color: #f59e0b;
        color: #ffffff;
        box-shadow: 0 2px 8px rgba(245, 158, 11, 0.28);
      }
      .slp-tpl-card {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 16px;
        padding: 12px 13px;
        flex-shrink: 0;
      }
      .slp-tpl-desc {
        font-size: 12px;
        font-weight: 700;
        color: #64748b;
        margin-bottom: 10px;
      }
      .slp-tpl-list {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .slp-tpl-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 7px 9px;
        border-radius: 10px;
        background: #f8fafc;
        border: 1px solid #eef2f6;
        cursor: pointer;
      }
      .slp-tpl-row:hover { background: #f1f5f9; }
      .slp-tpl-row-left {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        flex: 1;
      }
      .slp-tpl-row-left input {
        width: 16px;
        height: 16px;
        accent-color: #f59e0b;
        flex-shrink: 0;
      }
      .slp-tpl-item-name {
        font-size: 13px;
        font-weight: 800;
        color: #0f172a;
        word-break: break-word;
      }
      .slp-tpl-cat-sub {
        font-size: 10px;
        font-weight: 700;
        color: #94a3b8;
      }

      /* 編輯表單元素 */
      .slp-field {
        display: flex;
        flex-direction: column;
        gap: 5px;
      }
      .slp-field label {
        font-size: 11.5px;
        font-weight: 800;
        color: #475569;
      }
      .slp-input, .slp-select {
        width: 100%;
        border: 1.5px solid #cbd5e1;
        border-radius: 11px;
        padding: 9px 11px;
        font-size: 13.5px;
        font-weight: 800;
        color: #0f172a;
        background: #ffffff;
        outline: none;
      }
      .slp-input:focus, .slp-select:focus { border-color: #f59e0b; }

      .slp-seg-3 {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 7px;
      }
      .slp-seg-btn {
        border: 1.5px solid #cbd5e1;
        background: #ffffff;
        color: #475569;
        border-radius: 12px;
        padding: 9px 6px;
        font-size: 12.5px;
        font-weight: 900;
        cursor: pointer;
        text-align: center;
        white-space: nowrap;
        transition: all 0.14s ease;
      }
      .slp-seg-btn.slp-seg-none.slp-active { background: #334155; border-color: #334155; color: #ffffff; }
      .slp-seg-btn.slp-seg-carry.slp-active { background: #0284c7; border-color: #0284c7; color: #ffffff; }
      .slp-seg-btn.slp-seg-hold.slp-active { background: #7c3aed; border-color: #7c3aed; color: #ffffff; }

      .slp-stepper {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .slp-step-btn {
        width: 36px;
        height: 36px;
        border: 1.5px solid #cbd5e1;
        background: #ffffff;
        color: #0f172a;
        border-radius: 10px;
        font-size: 18px;
        font-weight: 900;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .slp-step-btn:hover { background: #f1f5f9; }
      .slp-step-val {
        min-width: 44px;
        text-align: center;
        font-size: 17px;
        font-weight: 900;
        color: #0f172a;
        font-variant-numeric: tabular-nums;
      }

      .slp-btn-primary {
        border: none;
        background: linear-gradient(135deg, #f59e0b, #d97706);
        color: #ffffff;
        border-radius: 12px;
        padding: 9px 18px;
        font-size: 13px;
        font-weight: 900;
        cursor: pointer;
        box-shadow: 0 4px 12px rgba(217, 119, 6, 0.25);
        white-space: nowrap;
      }
      .slp-btn-primary:hover { filter: brightness(1.06); }
      .slp-btn-cancel {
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
      .slp-btn-cancel:hover { background: #f1f5f9; }

      /* 底部提示條 */
      .slp-toast {
        position: fixed;
        left: 50%;
        bottom: 72px;
        transform: translateX(-50%) translateY(16px);
        z-index: 935;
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
      .slp-toast.slp-show {
        opacity: 1;
        transform: translateX(-50%) translateY(0);
      }

      @media print {
        #slp-inline-stage, #slp-overlay-root { display: none !important; }
      }
    `;
    document.head.appendChild(style);
  }

  // ==========================================================================
  // 5. 建立獨立浮層容器（Toast ＋ 模板庫 / 編輯彈窗）
  // ==========================================================================
  function ensureOverlayDom() {
    if (document.getElementById('slp-overlay-root')) return;
    overlayRootEl = document.createElement('div');
    overlayRootEl.id = 'slp-overlay-root';

    toastEl = document.createElement('div');
    toastEl.className = 'slp-toast';

    modalHostEl = document.createElement('div');
    modalHostEl.id = 'slp-modal-host';

    overlayRootEl.appendChild(toastEl);
    overlayRootEl.appendChild(modalHostEl);
    document.body.appendChild(overlayRootEl);

    modalHostEl.addEventListener('click', handleStageOrModalClick);
    modalHostEl.addEventListener('change', handleModalChange);
    modalHostEl.addEventListener('keydown', handleModalKeydown);
  }

  function showToast(msg) {
    if (!toastEl) return;
    if (state.toastTimer) clearTimeout(state.toastTimer);
    toastEl.textContent = msg;
    toastEl.classList.add('slp-show');
    state.toastTimer = setTimeout(() => {
      toastEl.classList.remove('slp-show');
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
    state.editTarget = null;
    if (modalHostEl) modalHostEl.innerHTML = '';
    unlockScroll();
  }

  // ==========================================================================
  // 6. 定位原生「行李」區塊並掛載獨立舞台 #slp-inline-stage
  // ==========================================================================
  function findNativeLuggageView() {
    const appEl = document.getElementById('app');
    if (!appEl) return null;
    const h2List = appEl.querySelectorAll('h2');
    for (const h2 of h2List) {
      if ((h2.textContent || '').includes('行李清單')) {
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
    let stage = document.getElementById('slp-inline-stage');
    if (!stage) {
      stage = document.createElement('div');
      stage.id = 'slp-inline-stage';
      stage.addEventListener('click', handleStageOrModalClick);
      stage.addEventListener('input', handleStageInput);
      stage.addEventListener('keydown', handleStageKeydown);
      state.lastStageHtml = '';
    }
    if (nativeViewEl && nativeViewEl.parentElement && stage.nextSibling !== nativeViewEl) {
      nativeViewEl.parentElement.insertBefore(stage, nativeViewEl);
    }
    return stage;
  }

  function setStageHtml(stage, html, refocusCatIdx = null) {
    if (!stage || (state.lastStageHtml === html && refocusCatIdx === null)) return;

    // 若使用者正在某個快速新增欄打字，記住游標位置以防打斷
    let savedCat = refocusCatIdx;
    let savedPos = null;
    const activeEl = document.activeElement;
    if (savedCat === null && activeEl && stage.contains(activeEl) && activeEl.hasAttribute('data-quick-cat')) {
      savedCat = Number(activeEl.getAttribute('data-quick-cat'));
      savedPos = activeEl.selectionStart;
    }

    state.lastStageHtml = html;
    stage.innerHTML = html;

    if (savedCat !== null && !isNaN(savedCat)) {
      const targetInput = stage.querySelector(`input[data-quick-cat="${savedCat}"]`);
      if (targetInput) {
        try {
          targetInput.focus();
          if (savedPos !== null) targetInput.setSelectionRange(savedPos, savedPos);
        } catch (e) {}
      }
    }
  }

  function cleanupInlineStage() {
    if (state.nativeViewEl) {
      if (state.nativeViewEl.isConnected) {
        try { state.nativeViewEl.removeAttribute('data-slp-hidden'); } catch (e) {}
      }
      state.nativeViewEl = null;
    }
    const stage = document.getElementById('slp-inline-stage');
    if (stage) stage.remove();
    state.lastStageHtml = '';
  }

  // ==========================================================================
  // 7. 渲染單張分類卡片
  // ==========================================================================
  function renderCategoryCard(cat, catIdx, totalCats) {
    const vm = state.vm;
    const theme = getCategoryTheme(cat.name, catIdx);
    const items = Array.isArray(cat.items) ? cat.items : [];
    const totalCount = items.length;
    const doneCount = items.filter(i => i.isChecked).length;
    const isCatDone = totalCount > 0 && doneCount === totalCount;
    const isCollapsed = Boolean(state.collapsedCats[catIdx]);

    const filteredItems = items
      .map((item, origIdx) => ({ item, origIdx }))
      .filter(({ item }) => itemMatchesFilter(item, state.activeFilter));

    // 當套用篩選條件且該分類沒有符合項目時，在預覽模式下自動隱藏該空分類
    if (state.activeFilter !== 'ALL' && filteredItems.length === 0) {
      return '';
    }

    const editCatToolsHtml = vm.isEditor
      ? `
        ${totalCats > 1 ? `
          <button type="button" class="slp-mini-icon" data-act="move-cat-up" data-cat="${catIdx}" ${catIdx === 0 ? 'disabled' : ''} data-stop-cat="1" title="上移分類">⬆️</button>
          <button type="button" class="slp-mini-icon" data-act="move-cat-down" data-cat="${catIdx}" ${catIdx === totalCats - 1 ? 'disabled' : ''} data-stop-cat="1" title="下移分類">⬇️</button>
        ` : ''}
        <button type="button" class="slp-mini-icon" data-act="open-edit-cat" data-cat="${catIdx}" data-stop-cat="1" title="重新命名分類">✏️</button>
        <button type="button" class="slp-mini-icon slp-del" data-act="delete-cat" data-cat="${catIdx}" data-stop-cat="1" title="刪除分類">✕</button>
      `
      : '';

    const itemsHtml = filteredItems.length === 0
      ? `<div class="slp-cat-empty">${totalCount === 0 ? '尚無物品，在下方打字按 Enter 即可連加' : '此篩選條件下沒有符合的物品'}</div>`
      : filteredItems.map(({ item, origIdx }) => {
          const qty = Math.max(1, Number(item.qty) || 1);
          const carryMeta = getCarryMeta(item.carryType);

          // 隨身 / 托運標籤：編輯模式永遠可一鍵切換，預覽模式只在有標記時顯示
          let carryHtml = '';
          if (vm.isEditor) {
            carryHtml = `
              <button type="button" class="slp-carry-pill slp-clickable ${carryMeta.cls}"
                      data-act="cycle-carry" data-cat="${catIdx}" data-item="${origIdx}"
                      title="${esc(carryMeta.title)}">
                <span>${carryMeta.icon}</span><span>${carryMeta.key ? carryMeta.label : '標記'}</span>
              </button>
            `;
          } else if (carryMeta.key) {
            carryHtml = `
              <span class="slp-carry-pill ${carryMeta.cls}">
                <span>${carryMeta.icon}</span><span>${carryMeta.label}</span>
              </span>
            `;
          }

          return `
            <div class="slp-item-row ${item.isChecked ? 'slp-checked' : ''}">
              <button type="button" class="slp-check-btn ${item.isChecked ? 'slp-is-checked' : ''}"
                      data-act="toggle-check" data-cat="${catIdx}" data-item="${origIdx}"
                      aria-label="切換打包狀態">
                ${item.isChecked ? '✓' : ''}
              </button>

              <div class="slp-item-main" data-act="toggle-check" data-cat="${catIdx}" data-item="${origIdx}">
                <div class="slp-item-name">${esc(item.name || '未填寫物品')}</div>
              </div>

              <div class="slp-item-right">
                ${qty > 1 ? `<span class="slp-qty-pill">×${qty}</span>` : ''}
                ${carryHtml}
                ${vm.isEditor ? `
                  <button type="button" class="slp-row-btn" data-act="open-edit-item" data-cat="${catIdx}" data-item="${origIdx}" title="編輯品名、隨身/托運與數量">✏️</button>
                  <button type="button" class="slp-row-btn slp-del" data-act="delete-item" data-cat="${catIdx}" data-item="${origIdx}" title="刪除物品">✕</button>
                ` : ''}
              </div>
            </div>
          `;
        }).join('');

    // 分類底部快速新增列（僅編輯模式且處於「全部 / 還沒收」篩選時顯示）
    const quickAddHtml = (vm.isEditor && (state.activeFilter === 'ALL' || state.activeFilter === 'UNCHECKED' || state.activeFilter === 'CARRY' || state.activeFilter === 'HOLD'))
      ? `
        <div class="slp-quick-add">
          <input type="text" class="slp-quick-input" data-quick-cat="${catIdx}"
                 value="${esc(state.quickDrafts[catIdx] || '')}"
                 placeholder="${state.activeFilter === 'CARRY' ? '快速新增「隨身」物品，按 Enter 連加...' : (state.activeFilter === 'HOLD' ? '快速新增「托運」物品，按 Enter 連加...' : '快速新增物品，按 Enter 連加...')}" />
          <button type="button" class="slp-quick-btn" data-act="quick-add" data-cat="${catIdx}">＋</button>
        </div>
      `
      : '';

    return `
      <div class="slp-cat-card" style="border-color:${theme.border};">
        <div class="slp-cat-head" data-act="toggle-cat" data-cat="${catIdx}" style="background:${theme.headBg};border-bottom-color:${theme.border};">
          <div class="slp-cat-head-left">
            <span class="slp-cat-icon">${theme.icon}</span>
            <span class="slp-cat-name" style="color:${theme.text};">${esc(cat.name || '未命名分類')}</span>
            <span class="slp-cat-badge ${isCatDone ? 'slp-done' : ''}" style="color:${theme.text};">
              ${isCatDone ? '✅ 完成' : `${doneCount}/${totalCount}`}
            </span>
          </div>
          <div class="slp-cat-tools">
            ${editCatToolsHtml}
            <span class="slp-chevron ${isCollapsed ? 'slp-rot' : ''}" style="color:${theme.text};">▼</span>
          </div>
        </div>

        ${!isCollapsed ? `
          <div class="slp-cat-body">
            ${itemsHtml}
            ${quickAddHtml}
          </div>
        ` : ''}
      </div>
    `;
  }

  // ==========================================================================
  // 8. 渲染行李主舞台（零閃爍同步替換）
  // ==========================================================================
  function renderLuggageStageNow(retryCount = 0, refocusCatIdx = null) {
    const vm = state.vm;
    if (!vm || vm.appState !== 'TRIP' || vm.currentView !== '行李') {
      cleanupInlineStage();
      return;
    }

    const nativeViewEl = findNativeLuggageView();
    if (!nativeViewEl) {
      if (retryCount < 10) {
        requestAnimationFrame(() => renderLuggageStageNow(retryCount + 1, refocusCatIdx));
      }
      return;
    }
    state.nativeViewEl = nativeViewEl;
    const stage = ensureInlineStage(nativeViewEl);

    const categories = Array.isArray(vm.tripData?.luggage) ? vm.tripData.luggage : [];
    const effectiveProMode = vm.isEditor ? state.proMode : true;

    // 僅限編輯者手動切換暫看原始版面
    if (vm.isEditor && !effectiveProMode) {
      nativeViewEl.removeAttribute('data-slp-hidden');
      setStageHtml(stage, `
        <div class="slp-mode-banner">
          <div class="slp-mode-banner-text">
            📋 目前暫時顯示原始行李清單（預覽與分享連結僅會呈現新版打包介面）
          </div>
          <button type="button" class="slp-mode-banner-btn" data-act="mode-pro">✨ 返回新版清單</button>
        </div>
      `);
      return;
    }

    // 隱藏原生清單，切換至外掛專業舞台
    nativeViewEl.setAttribute('data-slp-hidden', '1');

    const stats = computeDetailedStats(categories);

    // 若篩選「隨身/托運」但已經沒有對應項目，自動切回 ALL
    if (state.activeFilter === 'CARRY' && stats.carryTotal === 0) state.activeFilter = 'ALL';
    if (state.activeFilter === 'HOLD' && stats.holdTotal === 0) state.activeFilter = 'ALL';

    // 頂部操作列（預覽與親友分享連結完全乾淨）
    const topActionsHtml = vm.isEditor
      ? `
        <div class="slp-top-actions">
          <button type="button" class="slp-btn-tpl" data-act="open-templates" title="從內建情境模板快速補入必備物品">
            <span>⚡</span><span class="slp-desktop-only">打包模板</span><span class="slp-mobile-only">模板</span>
          </button>
          <button type="button" class="slp-btn-ghost ${state.settingsOpen ? 'slp-on' : ''}" data-act="toggle-settings" title="版面選項">
            <span>⚙️</span>
          </button>
          <button type="button" class="slp-btn-add" data-act="add-cat">
            <span>＋</span><span class="slp-desktop-only">新增分類</span><span class="slp-mobile-only">分類</span>
          </button>
        </div>
      `
      : '';

    const settingsPanelHtml = (vm.isEditor && state.settingsOpen)
      ? `
        <div class="slp-settings-panel">
          <span class="slp-settings-note">預覽與親友分享連結一律僅呈現新版打包介面</span>
          <button type="button" class="slp-raw-link" data-act="mode-raw">暫時檢視原始版面</button>
        </div>
      `
      : '';

    // 智慧打包儀表板
    let dashHtml = '';
    if (stats.total > 0) {
      const isAllDone = stats.checked === stats.total;
      const statusTitle = isAllDone
        ? '🎉 全部打包完成，準備出發！'
        : (stats.checked === 0 ? '🧳 開始逐項檢查打包吧' : `📦 還差 ${stats.unchecked} 件尚未打包`);
      const breakdownChips = [];
      if (stats.carryTotal > 0) breakdownChips.push(`<span class="slp-dash-chip">🎒 隨身 ${stats.carryDone}/${stats.carryTotal}</span>`);
      if (stats.holdTotal > 0) breakdownChips.push(`<span class="slp-dash-chip">🧳 托運 ${stats.holdDone}/${stats.holdTotal}</span>`);

      dashHtml = `
        <div class="slp-dash ${isAllDone ? 'slp-dash-done' : ''}">
          <div class="slp-dash-top">
            <div class="slp-dash-left">
              <div class="slp-dash-status">${statusTitle}</div>
              <div class="slp-dash-sub">已收 ${stats.checked} / 共 ${stats.total} 件物品</div>
            </div>
            <div class="slp-dash-right">
              ${(vm.isEditor && stats.checked > 0) ? `<button type="button" class="slp-reset-btn" data-act="reset-checks" title="清空全部勾選（回程打包超好用）">🔄 重置</button>` : ''}
              <div class="slp-dash-pct">${stats.pct}%</div>
            </div>
          </div>
          <div class="slp-prog-track">
            <div class="slp-prog-fill" style="width:${stats.pct}%;"></div>
          </div>
          ${breakdownChips.length > 0 ? `<div class="slp-dash-chips">${breakdownChips.join('')}</div>` : ''}
        </div>
      `;
    }

    // 快篩膠囊列（有分類時呈現）
    let filterRowHtml = '';
    if (categories.length > 0) {
      const allCollapsed = categories.length > 0 && categories.every((_, idx) => Boolean(state.collapsedCats[idx]));
      filterRowHtml = `
        <div class="slp-filter-row">
          <div class="slp-filter-scroll">
            <button type="button" class="slp-pill ${state.activeFilter === 'ALL' ? 'slp-active' : ''}" data-act="filter" data-filter="ALL">
              📋 全部 (${stats.total})
            </button>
            <button type="button" class="slp-pill ${state.activeFilter === 'UNCHECKED' ? 'slp-active' : ''}" data-act="filter" data-filter="UNCHECKED">
              ⏳ 還沒收 (${stats.unchecked})
            </button>
            <button type="button" class="slp-pill ${state.activeFilter === 'CHECKED' ? 'slp-active' : ''}" data-act="filter" data-filter="CHECKED">
              ✅ 已打包 (${stats.checked})
            </button>
            ${stats.carryTotal > 0 ? `
              <button type="button" class="slp-pill slp-pill-carry ${state.activeFilter === 'CARRY' ? 'slp-active' : ''}" data-act="filter" data-filter="CARRY">
                🎒 隨身 (${stats.carryTotal})
              </button>
            ` : ''}
            ${stats.holdTotal > 0 ? `
              <button type="button" class="slp-pill slp-pill-hold ${state.activeFilter === 'HOLD' ? 'slp-active' : ''}" data-act="filter" data-filter="HOLD">
                🧳 托運 (${stats.holdTotal})
              </button>
            ` : ''}
          </div>
          ${categories.length >= 2 ? `
            <button type="button" class="slp-collapse-all-btn" data-act="toggle-all-cats">
              ${allCollapsed ? '▼ 全展開' : '▲ 全收合'}
            </button>
          ` : ''}
        </div>
      `;
    }

    // 分類清單內容或空狀態
    let contentHtml = '';
    if (categories.length === 0) {
      contentHtml = `
        <div class="slp-empty-box">
          <div style="font-size:40px;margin-bottom:8px;">🎒</div>
          <div style="font-size:15px;font-weight:900;color:#1e293b;margin-bottom:4px;">尚未建立任何行李打包清單</div>
          <div style="font-size:12px;font-weight:700;color:#64748b;">可從內建的台灣／出國／自駕／賞雪模板一鍵補入，或自行建立分類</div>
          ${vm.isEditor ? `
            <div class="slp-empty-actions">
              <button type="button" class="slp-btn-tpl" data-act="open-templates" style="height:38px;padding:0 16px;font-size:13px;">⚡ 開啟打包模板庫</button>
              <button type="button" class="slp-btn-add" data-act="add-cat" style="height:38px;padding:0 16px;font-size:13px;">＋ 新增空白分類</button>
            </div>
          ` : ''}
        </div>
      `;
    } else {
      const renderedCards = categories.map((cat, idx) => renderCategoryCard(cat, idx, categories.length)).filter(Boolean);
      if (renderedCards.length === 0) {
        const emptyHint = state.activeFilter === 'UNCHECKED'
          ? '🎉 太棒了！目前沒有「還沒收」的物品囉！'
          : '此篩選條件下目前沒有符合的物品';
        contentHtml = `
          <div class="slp-empty-box" style="padding:28px 18px;">
            <div style="font-size:14px;font-weight:900;color:#475569;margin-bottom:10px;">${emptyHint}</div>
            <button type="button" class="slp-btn-ghost" data-act="filter" data-filter="ALL">顯示全部清單</button>
          </div>
        `;
      } else {
        contentHtml = `<div class="slp-cat-grid">${renderedCards.join('')}</div>`;
      }
    }

    setStageHtml(stage, `
      <div class="slp-topbar">
        <h2 class="slp-title">🎒 行李清單</h2>
        ${topActionsHtml}
      </div>
      ${settingsPanelHtml}
      ${dashHtml}
      ${filterRowHtml}
      ${contentHtml}
    `, refocusCatIdx);
  }

  function scheduleRender(immediate = false, refocusCatIdx = null) {
    if (immediate) {
      state.microQueued = false;
      renderLuggageStageNow(0, refocusCatIdx);
      return;
    }
    if (state.microQueued && refocusCatIdx === null) return;
    state.microQueued = true;
    Promise.resolve().then(() => {
      state.microQueued = false;
      renderLuggageStageNow(0, refocusCatIdx);
    });
  }

  // ==========================================================================
  // 9. 彈窗渲染：⚡ 情境打包模板庫 / ✏️ 物品編輯 / ✏️ 分類重新命名
  // ==========================================================================
  function openTemplateModal() {
    if (!state.vm?.isEditor) return;
    lockScroll();
    state.activeModal = 'templates';
    // 預設全部勾選目前模板的項目
    const tpl = PACKING_TEMPLATES.find(t => t.key === state.activeTemplateKey) || PACKING_TEMPLATES[0];
    tpl.items.forEach((_, idx) => {
      const k = `${tpl.key}_${idx}`;
      if (state.templateSelection[k] === undefined) state.templateSelection[k] = true;
    });
    renderTemplateModal();
  }

  function renderTemplateModal() {
    if (!modalHostEl || state.activeModal !== 'templates') return;
    const tpl = PACKING_TEMPLATES.find(t => t.key === state.activeTemplateKey) || PACKING_TEMPLATES[0];
    tpl.items.forEach((_, idx) => {
      const k = `${tpl.key}_${idx}`;
      if (state.templateSelection[k] === undefined) state.templateSelection[k] = true;
    });

    const selectedCount = tpl.items.filter((_, idx) => state.templateSelection[`${tpl.key}_${idx}`] !== false).length;

    modalHostEl.innerHTML = `
      <div class="slp-backdrop" data-act="close-backdrop">
        <div class="slp-modal">
          <div class="slp-modal-head">
            <h3 class="slp-modal-title">⚡ 情境打包模板庫</h3>
            <button type="button" class="slp-modal-close" data-act="close-modal">✕</button>
          </div>

          <div class="slp-tpl-tabs-bar">
            <div class="slp-tpl-tabs">
              ${PACKING_TEMPLATES.map(t => `
                <button type="button" class="slp-tpl-tab ${t.key === tpl.key ? 'slp-active' : ''}" data-act="select-tpl" data-tpl="${esc(t.key)}">
                  ${t.icon} ${esc(t.title)}
                </button>
              `).join('')}
            </div>
          </div>

          <div class="slp-modal-body">
            <div class="slp-tpl-card">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;">
                <div style="font-size:15px;font-weight:900;color:#0f172a;">${tpl.icon} ${esc(tpl.title)}</div>
                <button type="button" class="slp-raw-link" data-act="toggle-tpl-all" data-tpl="${esc(tpl.key)}">
                  ${selectedCount === tpl.items.length ? '取消全選' : '全部勾選'}
                </button>
              </div>
              <div class="slp-tpl-desc">${esc(tpl.desc)}（已存在的重複物品會自動略過，不會覆蓋原清單）</div>

              <div class="slp-tpl-list">
                ${tpl.items.map((item, idx) => {
                  const k = `${tpl.key}_${idx}`;
                  const checked = state.templateSelection[k] !== false;
                  const cm = getCarryMeta(item.carryType);
                  return `
                    <label class="slp-tpl-row">
                      <div class="slp-tpl-row-left">
                        <input type="checkbox" data-tpl-check="${esc(k)}" ${checked ? 'checked' : ''} />
                        <div style="min-width:0;">
                          <div class="slp-tpl-item-name">${esc(item.name)}${item.qty > 1 ? ` <span style="color:#b45309;">×${item.qty}</span>` : ''}</div>
                          <div class="slp-tpl-cat-sub">分類：${esc(item.category)}</div>
                        </div>
                      </div>
                      ${cm.key ? `<span class="slp-carry-pill ${cm.cls}">${cm.icon} ${cm.label}</span>` : ''}
                    </label>
                  `;
                }).join('')}
              </div>
            </div>
          </div>

          <div class="slp-modal-foot">
            <button type="button" class="slp-btn-cancel" data-act="close-modal">關閉</button>
            <button type="button" class="slp-btn-primary" data-act="apply-tpl" data-tpl="${esc(tpl.key)}" ${selectedCount === 0 ? 'disabled style="opacity:0.4;cursor:not-allowed;"' : ''}>
              ＋ 加入勾選的 ${selectedCount} 項物品
            </button>
          </div>
        </div>
      </div>
    `;
  }

  function applySelectedTemplate(tplKey) {
    const vm = state.vm;
    const tpl = PACKING_TEMPLATES.find(t => t.key === tplKey);
    if (!vm?.isEditor || !tpl) return;
    if (!Array.isArray(vm.tripData.luggage)) vm.tripData.luggage = [];

    let added = 0;
    let skipped = 0;

    tpl.items.forEach((tplItem, idx) => {
      const k = `${tpl.key}_${idx}`;
      if (state.templateSelection[k] === false) return;

      // 尋找或建立對應分類
      let targetCat = vm.tripData.luggage.find(c => (c.name || '').trim() === tplItem.category);
      if (!targetCat) {
        targetCat = { name: tplItem.category, items: [] };
        vm.tripData.luggage.push(targetCat);
      }
      if (!Array.isArray(targetCat.items)) targetCat.items = [];

      // 檢查整個行李清單是否已有同名品項（避免重複洗版）
      const normName = tplItem.name.trim().toLowerCase();
      const exists = vm.tripData.luggage.some(c =>
        (c.items || []).some(it => String(it.name || '').trim().toLowerCase() === normName)
      );

      if (exists) {
        skipped += 1;
      } else {
        const newItem = {
          id: genId(),
          name: tplItem.name,
          isChecked: false
        };
        if (tplItem.carryType) newItem.carryType = tplItem.carryType;
        if (tplItem.qty && tplItem.qty > 1) newItem.qty = tplItem.qty;
        targetCat.items.push(newItem);
        added += 1;
      }
    });

    closeModal();
    state.activeFilter = 'ALL';
    scheduleRender(true);

    if (added > 0 && skipped > 0) {
      showToast(`✅ 已補入 ${added} 項物品（略過 ${skipped} 項重複）`);
    } else if (added > 0) {
      showToast(`✅ 已加入「${tpl.title}」共 ${added} 項物品`);
    } else {
      showToast('✨ 勾選的物品都已經在清單裡囉');
    }
  }

  function openEditItemModal(catIdx, itemIdx) {
    const vm = state.vm;
    const item = vm?.tripData?.luggage?.[catIdx]?.items?.[itemIdx];
    if (!vm?.isEditor || !item) return;
    lockScroll();
    state.activeModal = 'edit-item';
    state.editTarget = {
      catIdx,
      itemIdx,
      name: item.name || '',
      carryType: item.carryType || '',
      qty: Math.max(1, Number(item.qty) || 1),
      moveCatIdx: catIdx
    };
    renderEditItemModal();
  }

  function renderEditItemModal() {
    if (!modalHostEl || state.activeModal !== 'edit-item' || !state.editTarget) return;
    const t = state.editTarget;
    const categories = state.vm?.tripData?.luggage || [];

    modalHostEl.innerHTML = `
      <div class="slp-backdrop" data-act="close-backdrop">
        <div class="slp-modal" style="max-width:430px;">
          <div class="slp-modal-head">
            <h3 class="slp-modal-title">✏️ 編輯行李物品</h3>
            <button type="button" class="slp-modal-close" data-act="close-modal">✕</button>
          </div>

          <div class="slp-modal-body">
            <div class="slp-field">
              <label>物品名稱</label>
              <input type="text" id="slp-edit-item-name" class="slp-input" value="${esc(t.name)}" placeholder="輸入物品名稱..." />
            </div>

            <div class="slp-field">
              <label>隨身 / 托運標記（國內旅遊可選「不拘」）</label>
              <div class="slp-seg-3">
                <button type="button" class="slp-seg-btn slp-seg-none ${t.carryType === '' ? 'slp-active' : ''}" data-act="edit-set-carry" data-val="">⚪ 不拘</button>
                <button type="button" class="slp-seg-btn slp-seg-carry ${t.carryType === 'carry' ? 'slp-active' : ''}" data-act="edit-set-carry" data-val="carry">🎒 隨身</button>
                <button type="button" class="slp-seg-btn slp-seg-hold ${t.carryType === 'checked' ? 'slp-active' : ''}" data-act="edit-set-carry" data-val="checked">🧳 托運</button>
              </div>
            </div>

            <div class="slp-field">
              <label>數量（數量為 1 時自動隱藏標籤）</label>
              <div class="slp-stepper">
                <button type="button" class="slp-step-btn" data-act="edit-qty-minus">−</button>
                <span class="slp-step-val" id="slp-edit-qty-val">${t.qty}</span>
                <button type="button" class="slp-step-btn" data-act="edit-qty-plus">＋</button>
              </div>
            </div>

            ${categories.length > 1 ? `
              <div class="slp-field">
                <label>所屬分類</label>
                <select id="slp-edit-item-cat" class="slp-select">
                  ${categories.map((c, idx) => `<option value="${idx}" ${idx === t.moveCatIdx ? 'selected' : ''}>${esc(c.name || `分類 ${idx + 1}`)}</option>`).join('')}
                </select>
              </div>
            ` : ''}
          </div>

          <div class="slp-modal-foot">
            <button type="button" class="slp-btn-cancel" data-act="close-modal">取消</button>
            <button type="button" class="slp-btn-primary" data-act="save-edit-item">💾 儲存變更</button>
          </div>
        </div>
      </div>
    `;

    setTimeout(() => {
      const inp = document.getElementById('slp-edit-item-name');
      if (inp) {
        try { inp.focus(); inp.select(); } catch (e) {}
      }
    }, 40);
  }

  function saveEditItemModal() {
    const vm = state.vm;
    const t = state.editTarget;
    if (!vm?.isEditor || !t) return;
    const list = vm.tripData?.luggage || [];
    const srcCat = list[t.catIdx];
    if (!srcCat || !Array.isArray(srcCat.items) || !srcCat.items[t.itemIdx]) {
      closeModal();
      return;
    }

    const nameInput = document.getElementById('slp-edit-item-name');
    const catSelect = document.getElementById('slp-edit-item-cat');
    const newName = (nameInput ? nameInput.value : t.name).trim();
    const targetCatIdx = catSelect ? Number(catSelect.value) : t.catIdx;

    const item = srcCat.items[t.itemIdx];
    item.name = newName || '未命名物品';
    if (t.carryType) item.carryType = t.carryType;
    else delete item.carryType;

    if (t.qty > 1) item.qty = t.qty;
    else delete item.qty;

    // 若變更了所屬分類，安全搬移過去
    if (!isNaN(targetCatIdx) && targetCatIdx !== t.catIdx && list[targetCatIdx]) {
      const moved = srcCat.items.splice(t.itemIdx, 1)[0];
      if (!Array.isArray(list[targetCatIdx].items)) list[targetCatIdx].items = [];
      list[targetCatIdx].items.push(moved);
    }

    closeModal();
    scheduleRender(true);
    showToast('✅ 已更新物品設定');
  }

  function openEditCatModal(catIdx) {
    const vm = state.vm;
    const cat = vm?.tripData?.luggage?.[catIdx];
    if (!vm?.isEditor || !cat) return;
    lockScroll();
    state.activeModal = 'edit-cat';
    state.editTarget = { catIdx, name: cat.name || '' };

    modalHostEl.innerHTML = `
      <div class="slp-backdrop" data-act="close-backdrop">
        <div class="slp-modal" style="max-width:400px;">
          <div class="slp-modal-head">
            <h3 class="slp-modal-title">✏️ 編輯分類名稱</h3>
            <button type="button" class="slp-modal-close" data-act="close-modal">✕</button>
          </div>
          <div class="slp-modal-body">
            <div class="slp-field">
              <label>分類名稱（會自動對應專屬色系與圖示）</label>
              <input type="text" id="slp-edit-cat-name" class="slp-input" value="${esc(cat.name || '')}" placeholder="例：重要文件與金錢、電子產品、衣物..." />
            </div>
          </div>
          <div class="slp-modal-foot">
            <button type="button" class="slp-btn-cancel" data-act="close-modal">取消</button>
            <button type="button" class="slp-btn-primary" data-act="save-edit-cat">💾 儲存名稱</button>
          </div>
        </div>
      </div>
    `;

    setTimeout(() => {
      const inp = document.getElementById('slp-edit-cat-name');
      if (inp) {
        try { inp.focus(); inp.select(); } catch (e) {}
      }
    }, 40);
  }

  function saveEditCatModal() {
    const vm = state.vm;
    const t = state.editTarget;
    if (!vm?.isEditor || !t) return;
    const cat = vm.tripData?.luggage?.[t.catIdx];
    if (!cat) {
      closeModal();
      return;
    }
    const inp = document.getElementById('slp-edit-cat-name');
    const newName = (inp ? inp.value : t.name).trim();
    cat.name = newName || '未命名分類';
    closeModal();
    scheduleRender(true);
    showToast('✅ 已更新分類名稱');
  }

  // ==========================================================================
  // 10. 互動事件處理器（點擊、快速輸入連加、模板勾選）
  // ==========================================================================
  function performQuickAdd(catIdx) {
    const vm = state.vm;
    if (!vm?.isEditor) return;
    const cat = vm.tripData?.luggage?.[catIdx];
    if (!cat) return;

    const text = String(state.quickDrafts[catIdx] || '').trim();
    if (!text) return;

    if (!Array.isArray(cat.items)) cat.items = [];
    const newItem = {
      id: genId(),
      name: text,
      isChecked: false
    };
    // 若使用者正篩選在「🎒 隨身」或「🧳 托運」底下直接快速新增，自動貼上對應標籤！
    if (state.activeFilter === 'CARRY') newItem.carryType = 'carry';
    else if (state.activeFilter === 'HOLD') newItem.carryType = 'checked';

    cat.items.push(newItem);
    state.quickDrafts[catIdx] = '';
    scheduleRender(true, catIdx);
  }

  function handleStageInput(e) {
    const target = e.target;
    if (!target || !target.hasAttribute('data-quick-cat')) return;
    const catIdx = Number(target.getAttribute('data-quick-cat'));
    state.quickDrafts[catIdx] = target.value;
  }

  function handleStageKeydown(e) {
    const target = e.target;
    if (!target || !target.hasAttribute('data-quick-cat')) return;
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      const catIdx = Number(target.getAttribute('data-quick-cat'));
      performQuickAdd(catIdx);
    }
  }

  function handleModalChange(e) {
    const target = e.target;
    if (!target) return;
    if (target.hasAttribute('data-tpl-check')) {
      const k = target.getAttribute('data-tpl-check');
      state.templateSelection[k] = target.checked;
      renderTemplateModal();
    }
  }

  function handleModalKeydown(e) {
    if (e.key === 'Enter' && !e.isComposing) {
      if (state.activeModal === 'edit-item') {
        e.preventDefault();
        saveEditItemModal();
      } else if (state.activeModal === 'edit-cat') {
        e.preventDefault();
        saveEditCatModal();
      }
    }
  }

  function handleStageOrModalClick(e) {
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

    // 避免點擊分類標題上的小按鈕時觸發標題收合
    if (act === 'toggle-cat' && e.target.closest('[data-stop-cat]')) {
      return;
    }

    const categories = Array.isArray(vm.tripData?.luggage) ? vm.tripData.luggage : [];
    const catIdx = Number(el.getAttribute('data-cat'));
    const itemIdx = Number(el.getAttribute('data-item'));

    if (act === 'mode-pro') {
      state.proMode = true;
      state.settingsOpen = false;
      renderLuggageStageNow(0);
    } else if (act === 'mode-raw') {
      if (vm.isEditor) {
        state.proMode = false;
        state.settingsOpen = false;
        renderLuggageStageNow(0);
      }
    } else if (act === 'toggle-settings') {
      state.settingsOpen = !state.settingsOpen;
      renderLuggageStageNow(0);
    } else if (act === 'filter') {
      state.activeFilter = el.getAttribute('data-filter') || 'ALL';
      renderLuggageStageNow(0);
    } else if (act === 'toggle-cat') {
      state.collapsedCats[catIdx] = !state.collapsedCats[catIdx];
      renderLuggageStageNow(0);
    } else if (act === 'toggle-all-cats') {
      const allCollapsed = categories.every((_, i) => Boolean(state.collapsedCats[i]));
      categories.forEach((_, i) => {
        state.collapsedCats[i] = !allCollapsed;
      });
      renderLuggageStageNow(0);
    } else if (act === 'toggle-check') {
      const item = categories[catIdx]?.items?.[itemIdx];
      if (item) {
        item.isChecked = !item.isChecked;
        scheduleRender(true);
      }
    } else if (act === 'cycle-carry') {
      e.stopPropagation();
      const item = categories[catIdx]?.items?.[itemIdx];
      if (vm.isEditor && item) {
        const next = nextCarryType(item.carryType);
        if (next) item.carryType = next;
        else delete item.carryType;
        scheduleRender(true);
        if (next === 'carry') showToast('🎒 已標記為「隨身」行李');
        else if (next === 'checked') showToast('🧳 已標記為「托運」行李');
        else showToast('⚪ 已清除隨身／托運標記');
      }
    } else if (act === 'quick-add') {
      performQuickAdd(catIdx);
    } else if (act === 'add-cat') {
      if (vm.isEditor) {
        if (!Array.isArray(vm.tripData.luggage)) vm.tripData.luggage = [];
        vm.tripData.luggage.push({ name: '新分類', items: [] });
        const newIdx = vm.tripData.luggage.length - 1;
        state.activeFilter = 'ALL';
        state.collapsedCats[newIdx] = false;
        scheduleRender(true);
        setTimeout(() => openEditCatModal(newIdx), 40);
      }
    } else if (act === 'move-cat-up') {
      e.stopPropagation();
      if (vm.isEditor && catIdx > 0) {
        const moved = vm.tripData.luggage.splice(catIdx, 1)[0];
        vm.tripData.luggage.splice(catIdx - 1, 0, moved);
        scheduleRender(true);
      }
    } else if (act === 'move-cat-down') {
      e.stopPropagation();
      if (vm.isEditor && catIdx < categories.length - 1) {
        const moved = vm.tripData.luggage.splice(catIdx, 1)[0];
        vm.tripData.luggage.splice(catIdx + 1, 0, moved);
        scheduleRender(true);
      }
    } else if (act === 'open-edit-cat') {
      e.stopPropagation();
      openEditCatModal(catIdx);
    } else if (act === 'save-edit-cat') {
      saveEditCatModal();
    } else if (act === 'delete-cat') {
      e.stopPropagation();
      if (vm.isEditor && categories[catIdx]) {
        const label = categories[catIdx].name || '此分類';
        const doDelete = () => {
          vm.tripData.luggage.splice(catIdx, 1);
          state.collapsedCats = {};
          scheduleRender(true);
        };
        if (typeof vm.customConfirm === 'function') {
          vm.customConfirm(`確定要刪除整個「${label}」分類與裡面的所有物品嗎？`, doDelete);
        } else {
          doDelete();
        }
      }
    } else if (act === 'open-edit-item') {
      e.stopPropagation();
      openEditItemModal(catIdx, itemIdx);
    } else if (act === 'edit-set-carry') {
      if (state.editTarget) {
        const nameInput = document.getElementById('slp-edit-item-name');
        const catSelect = document.getElementById('slp-edit-item-cat');
        if (nameInput) state.editTarget.name = nameInput.value;
        if (catSelect) state.editTarget.moveCatIdx = Number(catSelect.value);
        state.editTarget.carryType = el.getAttribute('data-val') || '';
        renderEditItemModal();
      }
    } else if (act === 'edit-qty-minus') {
      if (state.editTarget && state.editTarget.qty > 1) {
        state.editTarget.qty -= 1;
        const valEl = document.getElementById('slp-edit-qty-val');
        if (valEl) valEl.textContent = String(state.editTarget.qty);
      }
    } else if (act === 'edit-qty-plus') {
      if (state.editTarget && state.editTarget.qty < 99) {
        state.editTarget.qty += 1;
        const valEl = document.getElementById('slp-edit-qty-val');
        if (valEl) valEl.textContent = String(state.editTarget.qty);
      }
    } else if (act === 'save-edit-item') {
      saveEditItemModal();
    } else if (act === 'delete-item') {
      e.stopPropagation();
      if (vm.isEditor && categories[catIdx]?.items?.[itemIdx]) {
        categories[catIdx].items.splice(itemIdx, 1);
        scheduleRender(true);
      }
    } else if (act === 'reset-checks') {
      if (vm.isEditor && typeof vm.resetLuggageChecks === 'function') {
        vm.resetLuggageChecks();
      }
    } else if (act === 'open-templates') {
      openTemplateModal();
    } else if (act === 'select-tpl') {
      state.activeTemplateKey = el.getAttribute('data-tpl') || 'outbound';
      renderTemplateModal();
    } else if (act === 'toggle-tpl-all') {
      const tplKey = el.getAttribute('data-tpl');
      const tpl = PACKING_TEMPLATES.find(t => t.key === tplKey);
      if (tpl) {
        const allChecked = tpl.items.every((_, idx) => state.templateSelection[`${tplKey}_${idx}`] !== false);
        tpl.items.forEach((_, idx) => {
          state.templateSelection[`${tplKey}_${idx}`] = !allChecked;
        });
        renderTemplateModal();
      }
    } else if (act === 'apply-tpl') {
      applySelectedTemplate(el.getAttribute('data-tpl'));
    } else if (act === 'close-modal') {
      closeModal();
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
      if (e.key === 'Escape' && state.activeModal) {
        closeModal();
      }
    });

    // 使用 flush: 'post' 在瀏覽器繪製前同步完成替換，徹底消除分頁切換閃爍
    if (typeof vm.$watch === 'function') {
      vm.$watch(() => vm.appState, () => scheduleRender(true), { flush: 'post' });
      vm.$watch(() => vm.currentView, (view) => {
        if (view !== '行李') closeModal();
        scheduleRender(true);
      }, { flush: 'post' });
      vm.$watch(() => vm.isEditor, (editing) => {
        if (!editing) {
          state.proMode = true;
          state.settingsOpen = false;
          if (state.activeModal) closeModal();
        }
        scheduleRender(true);
      }, { flush: 'post' });
      vm.$watch(() => vm.tripData?.luggage, () => scheduleRender(false), { deep: true, flush: 'post' });
    } else {
      setInterval(() => {
        if (vm.appState === 'TRIP' && vm.currentView === '行李') {
          renderLuggageStageNow(0);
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
