/**
 * ============================================================================
 * 智慧旅遊計畫 - 隨身票券憑證夾 ＆ 交通路線圖獨立外掛 (wallet-plugin.js)
 * 架構：IIFE + Vue 3 Instance Safe Hooking + Non-Invasive Isolated DOM
 * 特點：完全不修改 index.html 與其他外掛
 *   - 自動將左下角「🚆 動線」替換為「🎫 票夾」
 *   - 自動將左下角「📋 速抄」替換為「🗺️ 路線圖」（圖片 ＋ PDF 自動轉 4K 高清，全螢幕 600% 縮放）
 * ============================================================================
 */
(() => {
  'use strict';

  // 防止重複載入
  if (window.__SMART_WALLET_PLUGIN_LOADED__) return;
  window.__SMART_WALLET_PLUGIN_LOADED__ = true;

  // ==========================================================================
  // 1. 7 大分類配色定義與外掛獨立狀態管理
  // ==========================================================================
  const CATEGORIES = [
    { key: 'ALL',        icon: '📋', label: '全部',        color: '#0f172a', soft: '#f1f5f9', border: '#cbd5e1', grad: 'linear-gradient(135deg,#0f172a,#334155)' },
    { key: 'entry',      icon: '🛂', label: '入境 / QR',   color: '#e11d48', soft: '#fff1f2', border: '#fecdd3', grad: 'linear-gradient(135deg,#be123c,#e11d48)' },
    { key: 'flight',     icon: '✈️', label: '航班',        color: '#2563eb', soft: '#eff6ff', border: '#bfdbfe', grad: 'linear-gradient(135deg,#1e3a8a,#2563eb)' },
    { key: 'hotel',      icon: '🏨', label: '住宿',        color: '#4f46e5', soft: '#eef2ff', border: '#c7d2fe', grad: 'linear-gradient(135deg,#3730a3,#4f46e5)' },
    { key: 'transport',  icon: '🚅', label: '交通 / 租車', color: '#0d9488', soft: '#f0fdfa', border: '#99f6e4', grad: 'linear-gradient(135deg,#0f766e,#0d9488)' },
    { key: 'dining',     icon: '🍽️', label: '美食 / 餐廳', color: '#ea580c', soft: '#fff7ed', border: '#fed7aa', grad: 'linear-gradient(135deg,#c2410c,#f97316)' },
    { key: 'attraction', icon: '🎟️', label: '景點門票',    color: '#7c3aed', soft: '#f5f3ff', border: '#ddd6fe', grad: 'linear-gradient(135deg,#5b21b6,#7c3aed)' },
    { key: 'coupon',     icon: '🏷️', label: '折價券 / 其他', color: '#db2777', soft: '#fdf2f8', border: '#fbcfe8', grad: 'linear-gradient(135deg,#9d174d,#db2777)' }
  ];

  const ADDABLE_CATEGORIES = CATEGORIES.filter(c => c.key !== 'ALL');

  // 路線圖分類定義
  const MAP_CATEGORIES = [
    { key: 'metro', icon: '🚇', label: '地鐵 / 捷運', color: '#1d4ed8', bg: '#eff6ff', border: '#bfdbfe' },
    { key: 'rail',  icon: '🚄', label: 'JR / 新幹線', color: '#047857', bg: '#ecfdf5', border: '#a7f3d0' },
    { key: 'bus',   icon: '🚌', label: '巴士 / 纜車', color: '#b45309', bg: '#fffbeb', border: '#fde68a' },
    { key: 'park',  icon: '🎡', label: '園區 / 樓層', color: '#7c3aed', bg: '#f5f3ff', border: '#ddd6fe' },
    { key: 'other', icon: '🗺️', label: '其他地圖',    color: '#475569', bg: '#f8fafc', border: '#cbd5e1' }
  ];

  // 各熱門旅遊地區官方高清路線圖直達入口（依行程目的地自動排序置頂，防外連破圖）
  const OFFICIAL_MAP_LINKS = [
    { region: '日本東京', keys: ['東京', '關東', '新宿', '淺草', '澀谷', '成田', '羽田', '橫濱', 'tokyo'], icon: '🚇', title: '東京地鐵官方路線圖 (繁中)', url: 'https://www.tokyometro.jp/tcn/subwaymap/' },
    { region: '日本東北/關東', keys: ['東京', '仙台', '東北', '青森', '山形', '盛岡', '秋田', '輕井澤', '日光', '新潟', '函館', '日本', 'sendai', 'tokyo'], icon: '🚄', title: 'JR 東日本 / 東北新幹線路網 (繁中)', url: 'https://www.jreast.co.jp/tc/routemaps/' },
    { region: '日本仙台', keys: ['仙台', '東北', '宮城', '松島', 'sendai'], icon: '🚌', title: '仙台市營地鐵 ＆ 盧葡兒觀光巴士', url: 'https://loople-sendai.jp/tc/' },
    { region: '日本關西', keys: ['大阪', '京都', '神戶', '奈良', '關西', '京阪神', 'osaka', 'kyoto'], icon: '🚇', title: '大阪 Metro 官方路線圖 (繁中)', url: 'https://subway.osakametro.co.jp/guide/routemap.php' },
    { region: '日本關西', keys: ['大阪', '京都', '神戶', '奈良', '關西', '廣島', '岡山', '金澤', 'osaka', 'kyoto'], icon: '🚄', title: 'JR 西日本鐵道路線圖 (繁中)', url: 'https://www.westjr.co.jp/global/tc/timetable/' },
    { region: '日本京都', keys: ['京都', '關西', '京阪神', 'kyoto'], icon: '🚌', title: '京都市巴士 ＆ 地鐵官方觀光地圖', url: 'https://www2.city.kyoto.lg.jp/kotsu/webguide/tc/comm/map.html' },
    { region: '日本北海道', keys: ['北海道', '札幌', '函館', '小樽', '旭川', '登別', 'sapporo', 'hokkaido'], icon: '🚄', title: 'JR 北海道鐵道路線圖 (繁中)', url: 'https://www.jrhokkaido.co.jp/global/chinese/travel/index.html' },
    { region: '日本九州', keys: ['福岡', '博多', '九州', '熊本', '由布院', '長崎', '鹿兒島', 'fukuoka'], icon: '🚄', title: 'JR 九州鐵道 ＆ 福岡地鐵路線圖', url: 'https://www.jrkyushu.co.jp/chinese/routemap/' },
    { region: '日本沖繩', keys: ['沖繩', '那霸', 'okinawa'], icon: '🚝', title: '沖繩單軌電車 Yui-Rail 路線圖', url: 'https://www.yui-rail.co.jp/tc/routemap/' },
    { region: '韓國首爾', keys: ['首爾', '韓國', '明洞', '弘大', '江南', 'seoul'], icon: '🚇', title: '首爾地鐵官方多語路線圖', url: 'https://www.seoulmetro.co.kr/en/cyberStation.do' },
    { region: '韓國釜山', keys: ['釜山', '韓國', '海雲台', 'busan'], icon: '🚇', title: '釜山都市鐵道路線圖', url: 'https://www.humetro.busan.kr/homepage/cyberstation/mapeng.do' },
    { region: '台灣台北', keys: ['台北', '臺北', '新北', '桃園', '基隆', '台灣', 'taipei'], icon: '🚇', title: '台北捷運官方路網圖', url: 'https://www.metro.taipei/cp.aspx?n=91974F2B13D997F1' },
    { region: '台灣高雄', keys: ['高雄', '台南', '屏東', '墾丁', '台灣', 'kaohsiung'], icon: '🚇', title: '高雄捷運 ＆ 輕軌路網圖', url: 'https://www.krtc.com.tw/Guide/guide_map' },
    { region: '香港', keys: ['香港', '九龍', 'hong kong'], icon: '🚇', title: '香港港鐵 MTR 路線圖', url: 'https://www.mtr.com.hk/ch/customer/services/system_map.html' },
    { region: '新加坡', keys: ['新加坡', 'singapore'], icon: '🚇', title: '新加坡地鐵 MRT 官方路線圖', url: 'https://www.lta.gov.sg/content/ltagov/en/getting_around/public_transport/rail_network.html' },
    { region: '泰國曼谷', keys: ['曼谷', '泰國', 'bangkok'], icon: '🚇', title: '曼谷 BTS 空鐵路線圖', url: 'https://www.bts.co.th/eng/routemap.html' }
  ];

  // PDF.js 按需載入設定（僅在上傳 PDF 時才動態載入，平時零負擔；含 CJK 中日韓字型表防缺字）
  const PDFJS_CDN_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
  const PDFJS_WORKER_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  const PDFJS_CMAP_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/cmaps/';
  const PDFJS_STD_FONT_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/standard_fonts/';
  let pdfJsLoadPromise = null;

  const state = {
    vm: null,
    walletOpen: false,
    activeCat: 'ALL',
    addingMode: false,         // 是否開啟「新增 / 編輯自訂憑證」表單
    editCustomId: null,        // null 代表新增，否則為編輯現有自訂憑證 ID
    draft: null,               // { cat, title, sub, date, code, note, link, images: [], tempUrl: '' }
    uploading: false,
    showStaff: null,           // { voucher, imgIdx, zoom, panX, panY } 全螢幕亮票模式
    touch: {
      startX: 0, startY: 0, dragging: false, dragX: 0, dragY: 0,
      pinchDist: 0, pinchZoom: 1, lastTap: 0
    },
    // 🗺️ 路線圖獨立狀態管理
    mapOpen: false,
    mapTab: 'saved',           // 'saved' (本趟路線圖) | 'library' (官方高清圖入口)
    mapAddingMode: false,
    mapEditId: null,
    mapDraft: null,            // { cat, title, sub, url }
    mapUploading: false,
    mapUploadMsg: '',          // 上傳與 PDF 轉 4K 進度文字
    pdfPicker: null,           // { pdfDoc, numPages, previewPage, directAdd, baseName, busy, rendering }
    mapFs: null,               // { mapId, zoom, panX, panY, rot, hudHidden } 全螢幕 600% 縮放檢視
    mapDrag: {
      active: false, moved: false, startX: 0, startY: 0, origPanX: 0, origPanY: 0,
      pinchDist: 0, pinchZoom: 1, lastTap: 0
    },
    scrollLocked: false,
    savedScrollY: 0,
    bodyPrevOverflow: '',
    htmlPrevOverflow: '',
    toastTimer: null,
    dockCheckTimer: null,
    cachedVouchers: [],
    lastDockCount: null,       // 記錄上次左下角徽章數量，避免無謂重繪
    lastWalletCatsHtml: '',    // 記錄分類列快取，避免重複覆寫
    lastWalletBodyHtml: '',    // 記錄票卡區快取，避免背景同步時閃爍
    lastWalletEditor: null     // 記錄編輯權限狀態
  };

  let overlayRootEl = null;
  let toastEl = null;
  let walletHostEl = null;
  let staffHostEl = null;
  let mapHostEl = null;
  let mapFsHostEl = null;
  let pdfPickerHostEl = null;
  let fallbackDockBtnEl = null;
  let fallbackMapBtnEl = null;

  // ==========================================================================
  // 2. 通用工具函式（跳脫、換行、ID 產生、一鍵複製、分類查詢）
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

  function genId(prefix = 'cv_') {
    return prefix + Math.random().toString(36).slice(2, 10);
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

  function getCatMeta(key) {
    return CATEGORIES.find(c => c.key === key) || CATEGORIES[0];
  }

  function getMapCatMeta(key) {
    return MAP_CATEGORIES.find(c => c.key === key) || MAP_CATEGORIES[0];
  }

  function maskPaxName(rawName) {
    const str = String(rawName || '').trim();
    if (!str) return '•••';
    return str
      .split(/([\s,，、]+)/)
      .map(part => {
        if (!part || /^[\s,，、]+$/.test(part)) return part;
        const chars = Array.from(part);
        const dots = '•'.repeat(Math.min(3, Math.max(2, chars.length - 1)));
        return chars[0] + dots;
      })
      .join('');
  }

  // ==========================================================================
  // 3. 跨頁智慧彙整引擎：自動彙整 5 大既有模組 ＋ 自訂憑證清單
  // ==========================================================================
  function collectAllVouchers() {
    const vm = state.vm;
    const t = vm?.tripData;
    if (!t || typeof t !== 'object') return [];

    const vouchers = [];
    const flightPrivacy = t.flightPrivacy || {};
    const hideOrderNo = Boolean(flightPrivacy.hideOrderNo);
    const hidePaxName = Boolean(flightPrivacy.hidePaxName);

    try {
      // 1. 🛂 入境 / QR（抓自 emergencyInfo.qrImages）
      const em = t.emergencyInfo;
      if (em && typeof em === 'object') {
        const qrs = Array.isArray(em.qrImages) ? em.qrImages.filter(Boolean) : [];
        if (qrs.length > 0) {
          vouchers.push({
            id: 'auto_entry_qr',
            cat: 'entry',
            isCustom: false,
            source: '自動彙整自【🛂 入境 / 緊急】',
            title: '入境審查 / 海關申報 QR Code',
            sub: qrs.length > 1 ? `共 ${qrs.length} 張截圖，點開可左右滑動切換` : '過海關與入境審查時直接出示掃描',
            date: t.startDate ? String(t.startDate).replace(/-/g, '/') : '入境必備',
            code: String(em.flightNo || '').trim().toUpperCase(),
            note: [
              em.hotelName ? `第一晚飯店：${em.hotelName}` : '',
              em.hotelPhone ? `電話：${em.hotelPhone}` : '',
              em.hotelAddress ? `地址：${em.hotelAddress}` : ''
            ].filter(Boolean).join('\n'),
            link: '',
            images: qrs.map((url, idx) => ({
              url,
              cap: `入境 / 海關 QR Code（第 ${idx + 1} / ${qrs.length} 張）`
            })),
            jump: () => { vm.showEmergencyModal = true; }
          });
        }
      }

      // 2. ✈️ 航班憑證（抓自 flights：有憑證截圖或班號/訂位代號）
      const flights = Array.isArray(t.flights) ? t.flights.filter(Boolean) : [];
      flights.forEach((f, idx) => {
        const imgs = Array.isArray(f.images) ? f.images.filter(Boolean) : [];
        const ref = String(f.bookingRef || '').trim().toUpperCase();
        const order = !hideOrderNo ? String(f.orderNo || '').trim() : '';
        if (imgs.length === 0 && !ref && !order) return;

        const dep = (f.depCode || '---').toUpperCase();
        const arr = (f.arrCode || '---').toUpperCase();
        const groupPrefix = f.groupName ? `${f.groupName} · ` : '';
        const paxList = Array.isArray(f.passengers) ? f.passengers.filter(p => p && (p.name || p.seat)) : [];
        const paxSummary = paxList.map(p => {
          const n = hidePaxName ? maskPaxName(p.name) : (p.name || '旅客');
          return `${p.avatar || '🧑'}${n}${p.seat ? `(${p.seat})` : ''}`;
        }).join('、');

        vouchers.push({
          id: `auto_flight_${f.id || idx}`,
          cat: 'flight',
          isCustom: false,
          source: '自動彙整自【✈️ 航班】',
          title: `${f.airline ? f.airline.split(' ')[0] + ' ' : ''}${ref || (f.bound || '航班')}（${dep} ➔ ${arr}）`,
          sub: `${groupPrefix}${f.bound || '去程'} ${f.depTime || '--:--'} 起飛 ➔ ${f.arrTime || '--:--'} 抵達`,
          date: f.depDate || '航班憑證',
          code: order || ref,
          codeLabel: order ? '訂單編號' : '航班代號',
          note: [
            ref && order ? `班號 / 代號：${ref}` : '',
            f.depLoc || f.arrLoc ? `航線：${f.depLoc || dep} ➔ ${f.arrLoc || arr}` : '',
            paxSummary ? `旅客：${paxSummary}` : '',
            f.memo ? f.memo : ''
          ].filter(Boolean).join('\n'),
          link: '',
          images: imgs.map((url, i) => ({
            url,
            cap: `${f.bound || '航班'}憑證截圖（第 ${i + 1} / ${imgs.length} 張）`
          })),
          jump: () => { vm.currentView = '航班'; }
        });
      });

      // 3. 🏨 住宿憑證（抓自 accommodations：有訂房憑證圖、訂房代號或訂單連結）
      const hotels = Array.isArray(t.accommodations) ? t.accommodations.filter(Boolean) : [];
      hotels.forEach((h, idx) => {
        const imgs = Array.isArray(h.bookingImages) ? h.bookingImages.filter(Boolean) : [];
        const ref = String(h.bookingRef || '').trim();
        const link = String(h.bookingLink || '').trim();
        if (imgs.length === 0 && !ref && !link) return;

        vouchers.push({
          id: `auto_hotel_${h.id || idx}`,
          cat: 'hotel',
          isCustom: false,
          source: '自動彙整自【🏨 住宿】',
          title: `${h.name || h.nameEn || '飯店訂房憑證'}`,
          sub: [h.roomType, h.checkInTime ? `Check-in ${h.checkInTime}` : ''].filter(Boolean).join(' · ') || (h.nameEn || '櫃檯辦理入住出示'),
          date: h.dateRange || '住宿憑證',
          code: ref,
          codeLabel: '訂房代號',
          note: [
            h.nameEn && h.name ? `英文名：${h.nameEn}` : '',
            h.address ? `地址：${h.address}` : '',
            h.phone ? `電話：${h.phone}` : '',
            h.memo ? h.memo : ''
          ].filter(Boolean).join('\n'),
          link,
          images: imgs.map((url, i) => ({
            url,
            cap: `${h.name || '飯店'}訂房憑證（第 ${i + 1} / ${imgs.length} 張）`
          })),
          jump: () => { vm.currentView = '住宿'; }
        });
      });

      // 4. 🚅 交通 / 租車憑證（抓自 transports：有憑證圖、確認碼或車廂座位）
      const transports = Array.isArray(t.transports) ? t.transports.filter(Boolean) : [];
      transports.forEach((tr, idx) => {
        const imgs = Array.isArray(tr.images) ? tr.images.filter(Boolean) : [];
        const ref = String(tr.bookingRef || '').trim();
        const order = String(tr.orderNo || '').trim();
        if (imgs.length === 0 && !ref && !order) return;

        const isRental = tr.type === '🚗 租車';
        vouchers.push({
          id: `auto_trans_${tr.id || idx}`,
          cat: 'transport',
          isCustom: false,
          source: '自動彙整自【🚅 交通】',
          title: tr.name || (isRental ? `${tr.rentalCompany || '自駕'} 租車確認單` : (tr.type || '交通票券')),
          sub: isRental
            ? [tr.carModel, tr.branchName || tr.depLoc].filter(Boolean).join(' · ') || '取車櫃檯出示'
            : [tr.depLoc && tr.arrLoc ? `${tr.depLoc} ➔ ${tr.arrLoc}` : (tr.depLoc || ''), order ? `座位 ${order}` : ''].filter(Boolean).join(' · ') || '乘車出示憑證',
          date: tr.dateRange || [tr.depDate, tr.depTime].filter(Boolean).join(' ') || '交通憑證',
          code: ref || order,
          codeLabel: ref ? '確認編號' : (isRental ? '訂單編號' : '座位編號'),
          note: isRental
            ? [
                tr.rentalCompany ? `租車公司：${tr.rentalCompany}` : '',
                order && ref ? `訂單編號：${order}` : '',
                tr.driverName ? `駕駛：${tr.driverName}` : '',
                tr.depAddress ? `營業所地址：${tr.depAddress}` : '',
                tr.depPhone ? `電話：${tr.depPhone}` : '',
                tr.depDirections ? `指引：${tr.depDirections}` : ''
              ].filter(Boolean).join('\n')
            : [
                order && ref ? `車廂 / 座位：${order}` : '',
                tr.depTime || tr.arrTime ? `時間：${tr.depTime || '--:--'} ➔ ${tr.arrTime || '--:--'}` : '',
                tr.memo ? tr.memo : ''
              ].filter(Boolean).join('\n'),
          link: tr.depLink || '',
          images: imgs.map((url, i) => ({
            url,
            cap: `${tr.name || '交通'}憑證（第 ${i + 1} / ${imgs.length} 張）`
          })),
          jump: () => { vm.currentView = '交通'; }
        });
      });

      // 5 & 6. 🍽️ 美食 / 餐廳 ＋ 🎟️ 景點門票（自動彙整自行程中填寫了「✅ 已預定」的站點）
      const itinerary = Array.isArray(t.itinerary) ? t.itinerary : [];
      itinerary.forEach((day, dIdx) => {
        const items = Array.isArray(day?.items) ? day.items : [];
        items.forEach((item, iIdx) => {
          if (!item || !item.bookedInfo || item.bookedInfo === false) return;
          const bookedStr = String(item.bookedInfo).trim();
          if (!bookedStr) return;

          const isDining = item.category === '🍽️';
          const imgs = Array.isArray(item.images) ? item.images.filter(Boolean) : [];

          vouchers.push({
            id: `auto_itin_${dIdx}_${item.id || iIdx}`,
            cat: isDining ? 'dining' : 'attraction',
            isCustom: false,
            source: `自動彙整自【📅 Day ${dIdx + 1} 行程 · ${isDining ? '🍽️ 用餐' : '預約站點'}】`,
            title: item.activity || (isDining ? '已預約餐廳' : '已預約景點'),
            sub: `✅ 已預定：${bookedStr}`,
            date: `Day ${dIdx + 1} · ${item.startTime || '--:--'}`,
            code: bookedStr,
            codeLabel: isDining ? '訂位資訊' : '預約資訊',
            note: [
              item.operatingHours && item.operatingHours !== false ? `營業時間：${item.operatingHours}` : '',
              item.memo && item.memo !== false ? String(item.memo) : ''
            ].filter(Boolean).join('\n'),
            link: item.link && item.link !== false ? String(item.link) : '',
            images: imgs.map((url, i) => ({
              url,
              cap: `${item.activity || '預約'}照片 / 憑證（第 ${i + 1} / ${imgs.length} 張）`
            })),
            jump: () => {
              vm.currentView = '行程';
              vm.activeDayTab = dIdx;
            }
          });
        });
      });

      // 7. ➕ 自訂憑證 / 折價券 / 餐廳訂位截圖（存於 tripData.customVouchers，同步雲端）
      const customs = Array.isArray(t.customVouchers) ? t.customVouchers.filter(Boolean) : [];
      customs.forEach((cv, idx) => {
        const catKey = ADDABLE_CATEGORIES.some(c => c.key === cv.cat) ? cv.cat : 'coupon';
        const cm = getCatMeta(catKey);
        const imgs = Array.isArray(cv.images) ? cv.images.filter(Boolean) : [];
        vouchers.push({
          id: cv.id || `custom_${idx}`,
          customId: cv.id,
          cat: catKey,
          isCustom: true,
          source: `自訂新增於【${cm.icon} ${cm.label}】`,
          title: cv.title || '未命名憑證',
          sub: cv.sub || '隨身自訂票券 / 憑證',
          date: cv.date || '隨時可用',
          code: String(cv.code || '').trim(),
          codeLabel: '確認碼 / 條碼',
          note: String(cv.note || '').trim(),
          link: String(cv.link || '').trim(),
          images: imgs.map((url, i) => ({
            url,
            cap: `${cv.title || '憑證'}（第 ${i + 1} / ${imgs.length} 張）`
          })),
          jump: null
        });
      });
    } catch (err) {
      console.error('[wallet-plugin] collect error:', err);
    }

    state.cachedVouchers = vouchers;
    return vouchers;
  }

  // ==========================================================================
  // 4. 獨立樣式注入（#svp-overlay-root 專屬命名空間 ＋ 左下角按鈕無縫替換）
  // ==========================================================================
  function injectStyles() {
    if (document.getElementById('svp-plugin-styles')) return;
    const style = document.createElement('style');
    style.id = 'svp-plugin-styles';
    style.textContent = `
      /* 徹底隱藏 travel-plugin.js 原本的「🚆 動線」按鈕 */
      #stp-btn-route {
        display: none !important;
      }

      /* 隱藏被「🗺️ 路線圖」替換掉的「📋 速抄」按鈕 */
      [data-svp-hidden="1"] {
        display: none !important;
      }

      /* 開啟全螢幕路線圖或亮票時暫停底層跑馬燈動畫，消除 GPU 閃爍 */
      body.svp-fs-open .smp-track,
      body.svp-fs-open .marquee-track {
        animation-play-state: paused !important;
      }

      /* 替換後的「🎫 票夾」與「🗺️ 路線圖」皆沿用左下角工具列原生 .stp-dock-btn 外觀，不額外加外框 */

      /* 若未載入 travel-plugin.js 時的左下角獨立備援按鈕 */
      .svp-fallback-btn {
        position: fixed;
        left: 14px;
        bottom: 18px;
        z-index: 455;
        height: 40px;
        padding: 0 13px;
        border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.22);
        background: rgba(15, 23, 42, 0.92);
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
        color: #fef08a;
        font-size: 13px;
        font-weight: 900;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        box-shadow: 0 10px 26px rgba(15, 23, 42, 0.3);
      }
      .svp-fallback-btn.svp-fallback-map {
        left: 108px;
        color: #99f6e4;
      }
      .svp-fallback-btn.svp-hidden { display: none !important; }

      #svp-overlay-root, #svp-overlay-root * {
        box-sizing: border-box;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang TC", "Microsoft JhengHei", sans-serif;
        -webkit-tap-highlight-color: transparent;
      }
      .svp-tnum { font-variant-numeric: tabular-nums; }
      .svp-no-scroll::-webkit-scrollbar { display: none; }
      .svp-no-scroll { -ms-overflow-style: none; scrollbar-width: none; }

      /* ====================================================================
       * 票夾主視窗（正中央彈出，方案 A 分類膠囊 ＋ Apple Wallet 彩色票卡）
       * ==================================================================== */
      .svp-backdrop {
        position: fixed;
        inset: 0;
        z-index: 755;
        background: rgba(15, 23, 42, 0.8);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 12px;
        overscroll-behavior: contain;
        touch-action: none;
      }
      @keyframes svpPop {
        from { opacity: 0; transform: scale(0.96); }
        to { opacity: 1; transform: scale(1); }
      }
      .svp-modal {
        width: 100%;
        max-width: 480px;
        max-height: 88vh;
        background: #ffffff;
        border-radius: 26px;
        overflow: hidden;
        box-shadow: 0 26px 64px rgba(15, 23, 42, 0.4);
        display: flex;
        flex-direction: column;
        animation: svpPop 0.18s ease-out forwards;
        transform: translateZ(0);
        -webkit-transform: translateZ(0);
        backface-visibility: hidden;
        -webkit-backface-visibility: hidden;
        isolation: isolate;
      }

      .svp-head {
        background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%);
        color: #ffffff;
        padding: 14px 16px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-shrink: 0;
      }
      .svp-head-title {
        margin: 0;
        font-size: 16px;
        font-weight: 900;
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .svp-head-sub {
        font-size: 11px;
        font-weight: 700;
        color: #bae6fd;
        margin-top: 2px;
      }
      .svp-head-acts {
        display: flex;
        align-items: center;
        gap: 7px;
        flex-shrink: 0;
      }
      .svp-add-btn {
        border: none;
        background: #facc15;
        color: #0f172a;
        border-radius: 11px;
        padding: 6px 11px;
        font-size: 12px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
        box-shadow: 0 3px 10px rgba(250, 204, 21, 0.26);
      }
      .svp-add-btn:hover { background: #fde047; }
      .svp-close-btn {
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
      .svp-close-btn:hover { background: rgba(255, 255, 255, 0.32); }

      /* 方案 A：橫向滑動分類膠囊選單 */
      .svp-cat-bar {
        background: #ffffff;
        border-bottom: 1px solid #e2e8f0;
        padding: 10px 14px;
        flex-shrink: 0;
      }
      .svp-cat-scroll {
        display: flex;
        align-items: center;
        gap: 6px;
        overflow-x: auto;
        touch-action: pan-x pan-y;
      }
      .svp-cat-pill {
        flex-shrink: 0;
        border: 1.5px solid #e2e8f0;
        background: #f8fafc;
        color: #475569;
        border-radius: 999px;
        padding: 5px 11px;
        font-size: 11.5px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
        transition: all 0.14s ease;
      }
      .svp-cat-pill:hover {
        background: #f1f5f9;
        border-color: #cbd5e1;
      }

      /* 內容捲動區（獨立 GPU 合成層，滑動零閃爍） */
      .svp-body {
        padding: 13px 14px 18px;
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
        transform: translateZ(0);
        -webkit-transform: translateZ(0);
        backface-visibility: hidden;
        -webkit-backface-visibility: hidden;
      }
      .svp-body > * { flex-shrink: 0; }

      /* Apple Wallet 彩色質感票卡 */
      .svp-wallet-card {
        background: #ffffff;
        border-radius: 20px;
        overflow: hidden;
        border: 1px solid #e2e8f0;
        box-shadow: 0 6px 20px rgba(15, 23, 42, 0.08);
        cursor: pointer;
      }
      @media (hover: hover) {
        .svp-wallet-card {
          transition: transform 0.16s ease, box-shadow 0.16s ease;
        }
        .svp-wallet-card:hover {
          transform: translateY(-1px);
          box-shadow: 0 10px 26px rgba(15, 23, 42, 0.13);
        }
      }
      .svp-card-top {
        padding: 11px 14px;
        color: #ffffff;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .svp-card-meta {
        font-size: 10.5px;
        font-weight: 800;
        color: rgba(255, 255, 255, 0.88);
        display: flex;
        align-items: center;
        gap: 5px;
        flex-wrap: wrap;
      }
      .svp-card-title {
        font-size: 14.5px;
        font-weight: 900;
        color: #ffffff;
        margin-top: 2px;
        line-height: 1.3;
        word-break: break-word;
      }
      .svp-show-pill {
        background: rgba(255, 255, 255, 0.22);
        border: 1px solid rgba(255, 255, 255, 0.34);
        color: #ffffff;
        border-radius: 11px;
        padding: 5px 10px;
        font-size: 11px;
        font-weight: 900;
        white-space: nowrap;
        flex-shrink: 0;
      }

      /* 左右打孔虛線撕票線 */
      .svp-perf {
        position: relative;
        height: 16px;
        background: #ffffff;
        display: flex;
        align-items: center;
        padding: 0 15px;
      }
      .svp-perf-line {
        width: 100%;
        border-top: 2px dashed #e2e8f0;
      }
      .svp-perf::before,
      .svp-perf::after {
        content: "";
        position: absolute;
        top: 50%;
        width: 16px;
        height: 16px;
        border-radius: 999px;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        transform: translateY(-50%);
      }
      .svp-perf::before { left: -9px; }
      .svp-perf::after { right: -9px; }

      .svp-card-body {
        padding: 2px 14px 12px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .svp-card-info {
        min-width: 0;
        flex: 1;
      }
      .svp-card-sub {
        font-size: 11.5px;
        font-weight: 700;
        color: #475569;
        line-height: 1.35;
        word-break: break-word;
      }
      .svp-code-row {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: 7px;
      }
      .svp-code-btn {
        border: 1px solid #cbd5e1;
        background: #f1f5f9;
        color: #0f172a;
        border-radius: 8px;
        padding: 3px 8px;
        font-size: 12px;
        font-weight: 900;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        cursor: pointer;
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .svp-code-btn:hover { background: #e2e8f0; }

      .svp-card-right {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }
      .svp-thumb {
        width: 52px;
        height: 52px;
        border-radius: 12px;
        object-fit: cover;
        border: 1.5px solid #e2e8f0;
        background: #f8fafc;
      }
      .svp-thumb-placeholder {
        width: 52px;
        height: 52px;
        border-radius: 12px;
        border: 1.5px dashed #cbd5e1;
        background: #f8fafc;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 22px;
      }
      .svp-mini-acts {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .svp-mini-icon {
        width: 24px;
        height: 24px;
        border: none;
        border-radius: 7px;
        background: #f1f5f9;
        color: #475569;
        font-size: 11px;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .svp-mini-icon:hover { background: #e2e8f0; color: #0f172a; }
      .svp-mini-icon.svp-del:hover { background: #fee2e2; color: #dc2626; }

      /* 空狀態 */
      .svp-empty {
        background: #ffffff;
        border: 2px dashed #cbd5e1;
        border-radius: 20px;
        padding: 30px 16px;
        text-align: center;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
      }

      /* 新增 / 編輯自訂憑證表單 */
      .svp-form-card {
        background: #ffffff;
        border: 2px solid #818cf8;
        border-radius: 18px;
        padding: 13px;
        display: flex;
        flex-direction: column;
        gap: 9px;
        box-shadow: 0 6px 20px rgba(79, 70, 229, 0.1);
      }
      .svp-field label {
        display: block;
        font-size: 11px;
        font-weight: 800;
        color: #64748b;
        margin-bottom: 3px;
      }
      .svp-input, .svp-select, .svp-textarea {
        width: 100%;
        border: 1.5px solid #cbd5e1;
        border-radius: 10px;
        padding: 7px 10px;
        font-size: 12.5px;
        font-weight: 800;
        color: #0f172a;
        background: #ffffff;
        outline: none;
      }
      .svp-input:focus, .svp-select:focus, .svp-textarea:focus {
        border-color: #4f46e5;
      }
      .svp-textarea {
        resize: vertical;
        min-height: 54px;
        line-height: 1.45;
      }
      .svp-grid-2 {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
      .svp-img-strip {
        display: flex;
        gap: 7px;
        overflow-x: auto;
        padding-bottom: 3px;
      }
      .svp-img-tile {
        width: 70px;
        height: 70px;
        border-radius: 10px;
        overflow: hidden;
        position: relative;
        border: 1.5px solid #e2e8f0;
        flex-shrink: 0;
      }
      .svp-img-tile img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
      .svp-img-rm {
        position: absolute;
        top: 2px;
        right: 2px;
        width: 19px;
        height: 19px;
        border: none;
        border-radius: 999px;
        background: rgba(0, 0, 0, 0.7);
        color: #ffffff;
        font-size: 10px;
        cursor: pointer;
      }
      .svp-upload-lbl {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        border: 1.5px dashed #818cf8;
        background: #eef2ff;
        color: #3730a3;
        border-radius: 10px;
        padding: 6px 11px;
        font-size: 12px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
      }
      .svp-upload-lbl input { display: none; }
      .svp-form-foot {
        display: flex;
        justify-content: flex-end;
        gap: 7px;
        padding-top: 4px;
      }
      .svp-btn-cancel {
        border: 1.5px solid #cbd5e1;
        background: #ffffff;
        color: #475569;
        border-radius: 10px;
        padding: 7px 13px;
        font-size: 12px;
        font-weight: 800;
        cursor: pointer;
      }
      .svp-btn-save {
        border: none;
        background: linear-gradient(135deg, #4f46e5, #2563eb);
        color: #ffffff;
        border-radius: 10px;
        padding: 7px 15px;
        font-size: 12px;
        font-weight: 900;
        cursor: pointer;
        box-shadow: 0 4px 12px rgba(37, 99, 235, 0.25);
      }

      /* ====================================================================
       * 🔒 全螢幕「高亮度亮票給別人看」模式（背景鎖死 ＋ 顯眼白色關閉按鈕）
       * ==================================================================== */
      .svp-staff-backdrop {
        position: fixed;
        inset: 0;
        z-index: 840;
        background: rgba(2, 6, 23, 0.96);
        color: #ffffff;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        padding: max(12px, env(safe-area-inset-top)) 14px max(16px, env(safe-area-inset-bottom));
        overscroll-behavior: contain;
        touch-action: none;
        user-select: none;
        -webkit-user-select: none;
        animation: svpPop 0.16s ease-out forwards;
        transform: translateZ(0);
        -webkit-transform: translateZ(0);
        backface-visibility: hidden;
        -webkit-backface-visibility: hidden;
        isolation: isolate;
      }
      .svp-staff-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-shrink: 0;
      }
      .svp-staff-badge {
        display: inline-block;
        padding: 2px 9px;
        border-radius: 999px;
        font-size: 10.5px;
        font-weight: 900;
        color: #ffffff;
        margin-bottom: 3px;
      }
      .svp-staff-title {
        font-size: 15px;
        font-weight: 900;
        color: #ffffff;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .svp-staff-close {
        height: 36px;
        padding: 0 14px;
        border-radius: 999px;
        border: 1.5px solid rgba(255, 255, 255, 0.4);
        background: #ffffff;
        color: #0f172a;
        font-size: 13px;
        font-weight: 900;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
        box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);
      }
      .svp-staff-close:hover { background: #f1f5f9; }

      .svp-staff-center {
        flex: 1;
        min-height: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 10px 0;
      }
      .svp-bright-card {
        width: 100%;
        max-width: 430px;
        max-height: 100%;
        background: #ffffff;
        color: #0f172a;
        border-radius: 26px;
        padding: 14px;
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
        display: flex;
        flex-direction: column;
        gap: 10px;
        overflow: hidden;
      }
      .svp-staff-img-stage {
        position: relative;
        width: 100%;
        min-height: 220px;
        max-height: 48vh;
        border-radius: 18px;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        touch-action: none;
        transform: translateZ(0);
        -webkit-transform: translateZ(0);
        backface-visibility: hidden;
      }
      .svp-staff-img {
        max-width: 100%;
        max-height: 46vh;
        object-fit: contain;
        border-radius: 12px;
        touch-action: none;
        will-change: transform;
      }
      .svp-staff-arrow {
        position: absolute;
        top: 50%;
        transform: translateY(-50%);
        width: 36px;
        height: 36px;
        border-radius: 999px;
        border: none;
        background: rgba(15, 23, 42, 0.72);
        color: #ffffff;
        font-size: 22px;
        font-weight: 900;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 5;
      }
      .svp-staff-arrow:disabled { opacity: 0.2; cursor: not-allowed; }
      .svp-staff-prev { left: 8px; }
      .svp-staff-next { right: 8px; }

      .svp-staff-details {
        border-top: 2px dashed #e2e8f0;
        padding-top: 10px;
        text-align: center;
        overflow-y: auto;
        max-height: 28vh;
        touch-action: pan-y;
      }
      .svp-staff-bigcode {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        background: #f1f5f9;
        border: 1.5px solid #cbd5e1;
        border-radius: 13px;
        padding: 6px 14px;
        margin-top: 6px;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 18px;
        font-weight: 900;
        color: #0f172a;
        letter-spacing: 0.8px;
        cursor: pointer;
        max-width: 100%;
        word-break: break-all;
      }
      .svp-staff-note {
        margin-top: 8px;
        font-size: 12px;
        font-weight: 700;
        color: #475569;
        line-height: 1.48;
        text-align: left;
        background: #f8fafc;
        border-radius: 12px;
        padding: 8px 10px;
        border: 1px solid #e2e8f0;
        word-break: break-word;
      }
      .svp-staff-actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 7px;
        margin-top: 9px;
      }
      .svp-staff-link {
        text-decoration: none;
        border: 1.5px solid #bfdbfe;
        background: #eff6ff;
        color: #1d4ed8;
        border-radius: 10px;
        padding: 5px 11px;
        font-size: 11.5px;
        font-weight: 900;
        cursor: pointer;
      }

      .svp-staff-foot {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 7px;
        flex-shrink: 0;
      }
      .svp-dots {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .svp-dot {
        width: 7px;
        height: 7px;
        border-radius: 999px;
        border: none;
        padding: 0;
        background: rgba(255, 255, 255, 0.35);
        cursor: pointer;
        transition: all 0.16s ease;
      }
      .svp-dot.svp-active {
        width: 24px;
        background: #facc15;
      }
      .svp-zoom-row {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .svp-zoom-pill {
        height: 30px;
        padding: 0 10px;
        border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.24);
        background: rgba(255, 255, 255, 0.14);
        color: #ffffff;
        font-size: 11.5px;
        font-weight: 900;
        cursor: pointer;
      }

      /* 底部輕提示 */
      .svp-toast {
        position: fixed;
        left: 50%;
        bottom: 72px;
        transform: translateX(-50%) translateY(16px);
        z-index: 960;
        background: rgba(15, 23, 42, 0.94);
        color: #ffffff;
        padding: 9px 16px;
        border-radius: 999px;
        font-size: 12.5px;
        font-weight: 800;
        box-shadow: 0 12px 28px rgba(0, 0, 0, 0.32);
        border: 1px solid rgba(255, 255, 255, 0.16);
        opacity: 0;
        pointer-events: none;
        white-space: nowrap;
        max-width: calc(100vw - 24px);
        overflow: hidden;
        text-overflow: ellipsis;
        transition: opacity 0.2s ease, transform 0.2s ease;
      }
      .svp-toast.svp-show {
        opacity: 1;
        transform: translateX(-50%) translateY(0);
      }

      /* ====================================================================
       * 🗺️ 路線圖總覽視窗 ＆ 真・全螢幕 600% 縮放檢視器樣式
       * ==================================================================== */
      .svp-map-head {
        background: linear-gradient(135deg, #0f172a 0%, #0f766e 100%);
      }
      .svp-map-tabs {
        display: flex;
        gap: 6px;
        padding: 9px 14px;
        background: #ffffff;
        border-bottom: 1px solid #e2e8f0;
        flex-shrink: 0;
      }
      .svp-map-tab {
        flex: 1;
        border: 1.5px solid #e2e8f0;
        background: #f8fafc;
        color: #475569;
        border-radius: 11px;
        padding: 6px 8px;
        font-size: 12px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
        transition: all 0.14s ease;
      }
      .svp-map-tab.svp-active {
        background: #0f172a;
        border-color: #0f172a;
        color: #ffffff;
      }
      .svp-map-quick-upload {
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        background: #ffffff;
        border: 2px dashed #5eead4;
        border-radius: 16px;
        padding: 10px 12px;
        cursor: pointer;
        transition: background 0.14s ease;
      }
      .svp-map-quick-upload:hover { background: #f0fdfa; }
      .svp-map-quick-upload input { display: none; }
      .svp-map-card {
        background: #ffffff;
        border-radius: 18px;
        border: 1px solid #e2e8f0;
        overflow: hidden;
        box-shadow: 0 4px 16px rgba(15, 23, 42, 0.06);
        cursor: pointer;
      }
      @media (hover: hover) {
        .svp-map-card {
          transition: transform 0.15s ease, box-shadow 0.15s ease;
        }
        .svp-map-card:hover {
          transform: translateY(-1px);
          box-shadow: 0 8px 22px rgba(15, 23, 42, 0.11);
        }
      }
      .svp-map-preview {
        position: relative;
        height: 128px;
        background: #f1f5f9;
        overflow: hidden;
        border-bottom: 1px solid #e2e8f0;
      }
      .svp-map-preview img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }
      .svp-map-cat-badge {
        position: absolute;
        top: 8px;
        left: 8px;
        padding: 2px 9px;
        border-radius: 999px;
        border: 1px solid;
        font-size: 10.5px;
        font-weight: 900;
        box-shadow: 0 2px 6px rgba(15, 23, 42, 0.12);
      }
      .svp-map-zoom-badge {
        position: absolute;
        bottom: 8px;
        right: 8px;
        padding: 4px 10px;
        border-radius: 10px;
        background: rgba(15, 23, 42, 0.84);
        color: #ffffff;
        font-size: 11px;
        font-weight: 900;
      }
      .svp-map-card-foot {
        padding: 10px 12px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .svp-map-title {
        font-size: 14px;
        font-weight: 900;
        color: #0f172a;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .svp-map-sub {
        font-size: 11px;
        font-weight: 700;
        color: #64748b;
        margin-top: 2px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .svp-official-card {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 16px;
        padding: 12px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .svp-official-grid {
        display: grid;
        grid-template-columns: 1fr;
        gap: 7px;
      }
      @media (min-width: 420px) {
        .svp-official-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
      .svp-official-link {
        text-decoration: none;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        padding: 8px 10px;
        border-radius: 11px;
        border: 1px solid #e2e8f0;
        background: #f8fafc;
        color: #1e293b;
        font-size: 11.5px;
        font-weight: 800;
        transition: background 0.14s ease, border-color 0.14s ease;
      }
      .svp-official-link:hover {
        background: #f0fdfa;
        border-color: #99f6e4;
        color: #0f766e;
      }
      .svp-official-link.svp-rec {
        background: #f0fdfa;
        border-color: #5eead4;
        color: #115e59;
      }

      /* 🔍 真・全螢幕 600% 無損縮放地圖檢視器（防閃爍純黑合成層） */
      .svp-mapfs-backdrop {
        position: fixed;
        inset: 0;
        z-index: 860;
        background: #020617;
        color: #ffffff;
        display: flex;
        flex-direction: column;
        overscroll-behavior: contain;
        touch-action: none;
        user-select: none;
        -webkit-user-select: none;
        animation: svpPop 0.15s ease-out forwards;
        isolation: isolate;
      }
      .svp-mapfs-top {
        padding: max(12px, env(safe-area-inset-top)) 14px 10px;
        background: linear-gradient(180deg, rgba(2, 6, 23, 0.96) 0%, rgba(2, 6, 23, 0.72) 75%, rgba(2, 6, 23, 0) 100%);
        display: flex;
        flex-direction: column;
        gap: 8px;
        z-index: 15;
        flex-shrink: 0;
        transition: opacity 0.2s ease;
      }
      .svp-mapfs-top-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .svp-mapfs-pills {
        display: flex;
        align-items: center;
        gap: 6px;
        overflow-x: auto;
        touch-action: pan-x;
      }
      .svp-mapfs-pill {
        flex-shrink: 0;
        border: 1px solid rgba(255, 255, 255, 0.22);
        background: rgba(255, 255, 255, 0.12);
        color: #ffffff;
        border-radius: 999px;
        padding: 4px 11px;
        font-size: 11.5px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
      }
      .svp-mapfs-pill.svp-active {
        background: #2dd4bf;
        border-color: #5eead4;
        color: #0f172a;
      }
      .svp-mapfs-stage {
        position: relative;
        flex: 1;
        min-height: 0;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
        touch-action: none;
        cursor: grab;
      }
      .svp-mapfs-stage.svp-dragging { cursor: grabbing; }
      .svp-mapfs-canvas {
        will-change: transform;
        transform-origin: center center;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .svp-mapfs-img {
        max-width: 96vw;
        max-height: 78vh;
        border-radius: 10px;
        background: #ffffff;
        box-shadow: 0 20px 56px rgba(0, 0, 0, 0.6);
        pointer-events: none;
        display: block;
      }
      .svp-mapfs-foot {
        padding: 10px 14px max(16px, env(safe-area-inset-bottom));
        background: linear-gradient(0deg, rgba(2, 6, 23, 0.96) 0%, rgba(2, 6, 23, 0.72) 75%, rgba(2, 6, 23, 0) 100%);
        display: flex;
        align-items: center;
        justify-content: center;
        flex-wrap: wrap;
        gap: 8px;
        z-index: 15;
        flex-shrink: 0;
        transition: opacity 0.2s ease;
      }
      .svp-mapfs-hud-hidden {
        opacity: 0 !important;
        pointer-events: none !important;
      }
      .svp-mapfs-btn {
        height: 36px;
        padding: 0 14px;
        border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.28);
        background: rgba(255, 255, 255, 0.15);
        color: #ffffff;
        font-size: 12.5px;
        font-weight: 900;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        white-space: nowrap;
      }
      .svp-mapfs-btn:hover { background: rgba(255, 255, 255, 0.26); }
      .svp-mapfs-btn.svp-rot-btn {
        background: #facc15;
        border-color: #fde047;
        color: #0f172a;
      }
      .svp-mapfs-btn.svp-rot-btn:hover { background: #fde047; }

      /* 📄 多頁 PDF 預覽挑頁視窗樣式 */
      .svp-pdf-backdrop {
        position: fixed;
        inset: 0;
        z-index: 850;
        background: rgba(15, 23, 42, 0.84);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 12px;
        overscroll-behavior: contain;
        touch-action: none;
      }
      .svp-pdf-preview-stage {
        position: relative;
        width: 100%;
        min-height: 200px;
        max-height: 44vh;
        background: #e2e8f0;
        border: 1.5px solid #cbd5e1;
        border-radius: 16px;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        padding: 8px;
      }
      .svp-pdf-preview-canvas {
        max-width: 100%;
        max-height: 41vh;
        border-radius: 8px;
        background: #ffffff;
        box-shadow: 0 6px 20px rgba(15, 23, 42, 0.16);
        display: block;
      }
      .svp-pdf-pages-strip {
        display: flex;
        align-items: center;
        gap: 6px;
        overflow-x: auto;
        padding: 2px 0;
        touch-action: pan-x;
      }
      .svp-pdf-page-btn {
        flex-shrink: 0;
        border: 1.5px solid #cbd5e1;
        background: #ffffff;
        color: #475569;
        border-radius: 999px;
        padding: 4px 11px;
        font-size: 11.5px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
      }
      .svp-pdf-page-btn.svp-active {
        background: #0f766e;
        border-color: #0f766e;
        color: #ffffff;
      }
      .svp-pdf-foot {
        padding: 11px 14px;
        background: #ffffff;
        border-top: 1px solid #e2e8f0;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: flex-end;
        gap: 7px;
        flex-shrink: 0;
      }

      @media print {
        #svp-overlay-root, #svp-btn-wallet, #svp-btn-map, .svp-fallback-btn { display: none !important; }
      }
    `;
    document.head.appendChild(style);
  }

  // ==========================================================================
  // 5. 建立獨立浮層容器與捲動鎖定管理
  // ==========================================================================
  function ensureOverlayDom() {
    if (document.getElementById('svp-overlay-root')) return;
    overlayRootEl = document.createElement('div');
    overlayRootEl.id = 'svp-overlay-root';

    toastEl = document.createElement('div');
    toastEl.className = 'svp-toast';

    walletHostEl = document.createElement('div');
    walletHostEl.id = 'svp-wallet-host';

    staffHostEl = document.createElement('div');
    staffHostEl.id = 'svp-staff-host';

    mapHostEl = document.createElement('div');
    mapHostEl.id = 'svp-map-host';

    mapFsHostEl = document.createElement('div');
    mapFsHostEl.id = 'svp-mapfs-host';

    pdfPickerHostEl = document.createElement('div');
    pdfPickerHostEl.id = 'svp-pdfpicker-host';

    fallbackDockBtnEl = document.createElement('button');
    fallbackDockBtnEl.type = 'button';
    fallbackDockBtnEl.className = 'svp-fallback-btn svp-hidden';
    fallbackDockBtnEl.innerHTML = '<span>🎫</span><span>票夾</span>';
    fallbackDockBtnEl.addEventListener('click', openWallet);

    fallbackMapBtnEl = document.createElement('button');
    fallbackMapBtnEl.type = 'button';
    fallbackMapBtnEl.className = 'svp-fallback-btn svp-fallback-map svp-hidden';
    fallbackMapBtnEl.innerHTML = '<span>🗺️</span><span>路線圖</span>';
    fallbackMapBtnEl.addEventListener('click', openMapDrawer);

    overlayRootEl.appendChild(fallbackDockBtnEl);
    overlayRootEl.appendChild(fallbackMapBtnEl);
    overlayRootEl.appendChild(toastEl);
    overlayRootEl.appendChild(walletHostEl);
    overlayRootEl.appendChild(staffHostEl);
    overlayRootEl.appendChild(mapHostEl);
    overlayRootEl.appendChild(mapFsHostEl);
    overlayRootEl.appendChild(pdfPickerHostEl);
    document.body.appendChild(overlayRootEl);

    walletHostEl.addEventListener('click', handleWalletClick);
    walletHostEl.addEventListener('change', handleWalletChange);
    walletHostEl.addEventListener('keydown', handleWalletKeydown);

    staffHostEl.addEventListener('click', handleStaffClick);
    staffHostEl.addEventListener('touchstart', handleStaffTouchStart, { passive: false });
    staffHostEl.addEventListener('touchmove', handleStaffTouchMove, { passive: false });
    staffHostEl.addEventListener('touchend', handleStaffTouchEnd, { passive: true });
    staffHostEl.addEventListener('wheel', handleStaffWheel, { passive: false });
    staffHostEl.addEventListener('dblclick', handleStaffDblClick);

    mapHostEl.addEventListener('click', handleMapClick);
    mapHostEl.addEventListener('change', handleMapChange);
    mapHostEl.addEventListener('keydown', handleMapKeydown);

    mapFsHostEl.addEventListener('click', handleMapFsClick);
    mapFsHostEl.addEventListener('wheel', handleMapFsWheel, { passive: false });
    mapFsHostEl.addEventListener('dblclick', handleMapFsDblClick);
    mapFsHostEl.addEventListener('mousedown', handleMapFsMouseDown);
    window.addEventListener('mousemove', handleMapFsMouseMove);
    window.addEventListener('mouseup', handleMapFsMouseUp);
    mapFsHostEl.addEventListener('touchstart', handleMapFsTouchStart, { passive: false });
    mapFsHostEl.addEventListener('touchmove', handleMapFsTouchMove, { passive: false });
    mapFsHostEl.addEventListener('touchend', handleMapFsTouchEnd, { passive: true });

    pdfPickerHostEl.addEventListener('click', handlePdfPickerClick);
  }

  function showToast(msg) {
    if (!toastEl) return;
    if (state.toastTimer) clearTimeout(state.toastTimer);
    toastEl.textContent = msg;
    toastEl.classList.add('svp-show');
    state.toastTimer = setTimeout(() => {
      toastEl.classList.remove('svp-show');
    }, 2300);
  }

  function lockScroll() {
    document.body.classList.add('svp-fs-open');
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
    if (state.walletOpen || state.showStaff || state.mapOpen || state.mapFs || state.pdfPicker) return;
    state.scrollLocked = false;
    document.body.classList.remove('svp-fs-open');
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
  // 6. 將左下角工具列「🚆 動線」換為「🎫 票夾」，並將「📋 速抄」換為「🗺️ 路線圖」
  // ==========================================================================
  function findNativeCheatButton(dockEl) {
    if (!dockEl) return null;
    const byId = document.getElementById('stp-btn-cheat') ||
      document.getElementById('stp-btn-quick') ||
      document.getElementById('stp-btn-copy') ||
      document.getElementById('stp-btn-notes');
    if (byId && dockEl.contains(byId)) return byId;

    const btns = dockEl.querySelectorAll('button');
    for (const btn of btns) {
      if (btn.id === 'svp-btn-wallet' || btn.id === 'svp-btn-map' || btn.id === 'sip-btn-brief') continue;
      const txt = String(btn.textContent || '');
      const title = String(btn.title || '');
      if (txt.includes('速抄') || title.includes('速抄') || txt.includes('📋')) {
        return btn;
      }
    }
    return null;
  }

  function syncDockButton() {
    const vm = state.vm;
    const inTrip = Boolean(vm && vm.appState === 'TRIP');

    const routeBtn = document.getElementById('stp-btn-route');
    const dockEl = routeBtn ? routeBtn.parentElement : document.querySelector('#stp-plugin-root .stp-dock');

    if (dockEl && routeBtn) {
      let walletBtn = document.getElementById('svp-btn-wallet');
      if (!walletBtn) {
        walletBtn = document.createElement('button');
        walletBtn.type = 'button';
        walletBtn.id = 'svp-btn-wallet';
        walletBtn.className = 'stp-dock-btn';
        walletBtn.title = '隨身票券憑證夾（點開直接給別人看）';
        walletBtn.innerHTML = '<span>🎫</span><span class="stp-btn-label">票夾</span>';
        walletBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          openWallet();
        });
        dockEl.insertBefore(walletBtn, routeBtn.nextSibling);
      }
      if (fallbackDockBtnEl) fallbackDockBtnEl.classList.add('svp-hidden');
    } else if (fallbackDockBtnEl) {
      fallbackDockBtnEl.classList.toggle('svp-hidden', !inTrip);
    }

    // 將左下角「📋 速抄」無縫替換為「🗺️ 路線圖」（原生 .stp-dock-btn 無外框外觀）
    if (dockEl) {
      const cheatBtn = findNativeCheatButton(dockEl);
      if (cheatBtn) cheatBtn.setAttribute('data-svp-hidden', '1');

      let mapBtn = document.getElementById('svp-btn-map');
      if (!mapBtn) {
        mapBtn = document.createElement('button');
        mapBtn.type = 'button';
        mapBtn.id = 'svp-btn-map';
        mapBtn.className = 'stp-dock-btn';
        mapBtn.title = '地鐵 / JR / 新幹線高清路線圖（支援全螢幕 600% 縮放與橫轉 90°）';
        mapBtn.innerHTML = '<span>🗺️</span><span class="stp-btn-label">路線圖</span>';
        mapBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          openMapDrawer();
        });
      }
      if (cheatBtn && cheatBtn.parentElement === dockEl) {
        if (mapBtn.previousSibling !== cheatBtn) {
          dockEl.insertBefore(mapBtn, cheatBtn.nextSibling);
        }
      } else if (!mapBtn.parentElement) {
        dockEl.appendChild(mapBtn);
      }
      if (fallbackMapBtnEl) fallbackMapBtnEl.classList.add('svp-hidden');
    } else if (fallbackMapBtnEl) {
      fallbackMapBtnEl.classList.toggle('svp-hidden', !inTrip);
    }
  }

  // ==========================================================================
  // 7. 渲染定案票夾主視窗（外框僅建立一次 ＋ 局部差異更新，徹底消除閃爍）
  // ==========================================================================
  function openWallet() {
    if (!state.vm || state.vm.appState !== 'TRIP') return;
    lockScroll();
    state.walletOpen = true;
    state.addingMode = false;
    state.editCustomId = null;
    state.draft = null;
    state.lastWalletCatsHtml = '';
    state.lastWalletBodyHtml = '';
    state.lastWalletEditor = null;
    renderWallet(true);
  }

  function closeWallet() {
    state.walletOpen = false;
    state.addingMode = false;
    state.editCustomId = null;
    state.draft = null;
    state.lastWalletCatsHtml = '';
    state.lastWalletBodyHtml = '';
    state.lastWalletEditor = null;
    if (walletHostEl) walletHostEl.innerHTML = '';
    unlockScroll();
  }

  function openCustomForm(customItemOrNull, presetCat) {
    if (!state.vm?.isEditor) return;
    state.addingMode = true;
    if (customItemOrNull) {
      state.editCustomId = customItemOrNull.id;
      state.draft = {
        cat: customItemOrNull.cat || 'coupon',
        title: customItemOrNull.title || '',
        sub: customItemOrNull.sub || '',
        date: customItemOrNull.date || '',
        code: customItemOrNull.code || '',
        note: customItemOrNull.note || '',
        link: customItemOrNull.link || '',
        images: Array.isArray(customItemOrNull.images) ? [...customItemOrNull.images] : [],
        tempUrl: ''
      };
    } else {
      state.editCustomId = null;
      const defaultCat = presetCat || (state.activeCat !== 'ALL' ? state.activeCat : 'coupon');
      state.draft = {
        cat: defaultCat,
        title: '',
        sub: '',
        date: '',
        code: '',
        note: '',
        link: '',
        images: [],
        tempUrl: ''
      };
    }
    renderWallet();
  }

  function syncDraftFromForm() {
    const d = state.draft;
    if (!d) return;
    const val = (id) => {
      const el = document.getElementById(id);
      return el ? el.value : null;
    };
    const cat = val('svp-f-cat');
    if (cat !== null) d.cat = cat;
    const title = val('svp-f-title');
    if (title !== null) d.title = title;
    const sub = val('svp-f-sub');
    if (sub !== null) d.sub = sub;
    const date = val('svp-f-date');
    if (date !== null) d.date = date;
    const code = val('svp-f-code');
    if (code !== null) d.code = code;
    const note = val('svp-f-note');
    if (note !== null) d.note = note;
    const link = val('svp-f-link');
    if (link !== null) d.link = link;
    const tu = val('svp-f-imgurl');
    if (tu !== null) d.tempUrl = tu;
  }

  function renderWallet(resetBodyScroll = false) {
    if (!walletHostEl || !state.walletOpen) return;
    const vm = state.vm;
    const all = collectAllVouchers();
    syncDockButton();

    const countOf = (key) => key === 'ALL' ? all.length : all.filter(v => v.cat === key).length;
    const list = state.activeCat === 'ALL' ? all : all.filter(v => v.cat === state.activeCat);
    const curCatMeta = getCatMeta(state.activeCat);

    // 方案 A：橫向滑動 7 大分類膠囊
    const catPillsHtml = CATEGORIES.map(c => {
      const cnt = countOf(c.key);
      const active = state.activeCat === c.key;
      return `
        <button type="button" class="svp-cat-pill" data-act="pick-cat" data-val="${esc(c.key)}"
                style="${active ? `background:${c.color};border-color:${c.color};color:#ffffff;` : ''}">
          ${c.icon} ${esc(c.label)}${cnt > 0 || c.key === 'ALL' ? ` (${cnt})` : ''}
        </button>
      `;
    }).join('');

    // 自訂憑證 / 訂位 / 折價券 新增或編輯表單
    let formHtml = '';
    if (state.addingMode && state.draft && vm.isEditor) {
      const d = state.draft;
      formHtml = `
        <div class="svp-form-card">
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <span style="font-size:12.5px;font-weight:900;color:#3730a3;">
              ${state.editCustomId ? '✏️ 編輯自訂憑證' : '➕ 新增憑證 / 餐廳訂位 / 折價券'}
            </span>
            <button type="button" class="svp-mini-icon" data-act="cancel-form">✕</button>
          </div>

          <div class="svp-grid-2">
            <div class="svp-field">
              <label>憑證分類</label>
              <select id="svp-f-cat" class="svp-select">
                ${ADDABLE_CATEGORIES.map(c => `<option value="${c.key}" ${d.cat === c.key ? 'selected' : ''}>${c.icon} ${esc(c.label)}</option>`).join('')}
              </select>
            </div>
            <div class="svp-field">
              <label>日期 / 時段（選填）</label>
              <input id="svp-f-date" type="text" class="svp-input" value="${esc(d.date)}" placeholder="例：Day 2 18:30 / 全行程" />
            </div>
          </div>

          <div class="svp-field">
            <label>票券 / 訂位標題 *</label>
            <input id="svp-f-title" type="text" class="svp-input" value="${esc(d.title)}" placeholder="例：唐吉訶德 10%+5% 折價券 / 敘敘苑燒肉訂位" />
          </div>

          <div class="svp-grid-2">
            <div class="svp-field">
              <label>確認碼 / 訂位代號（選填）</label>
              <input id="svp-f-code" type="text" class="svp-input" value="${esc(d.code)}" placeholder="例：RES-88291" style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;" />
            </div>
            <div class="svp-field">
              <label>簡短說明（選填）</label>
              <input id="svp-f-sub" type="text" class="svp-input" value="${esc(d.sub)}" placeholder="例：滿萬免稅出示 / 4位包廂" />
            </div>
          </div>

          <div class="svp-field">
            <label>📝 備註與使用須知（選填）</label>
            <textarea id="svp-f-note" class="svp-textarea" placeholder="例：結帳前出示條碼與護照...">${esc(d.note)}</textarea>
          </div>

          <div class="svp-field">
            <label>🔗 電子票 / 折價券網址（選填）</label>
            <input id="svp-f-link" type="text" class="svp-input" value="${esc(d.link)}" placeholder="https://..." />
          </div>

          <div class="svp-field">
            <label>🖼️ QR Code / 條碼 / 截圖圖片（支援多張，上傳後自動存雲端）</label>
            ${d.images.length > 0 ? `
              <div class="svp-img-strip svp-no-scroll">
                ${d.images.map((src, i) => `
                  <div class="svp-img-tile">
                    <img src="${esc(src)}" alt="" />
                    <button type="button" class="svp-img-rm" data-act="rm-draft-img" data-idx="${i}">✕</button>
                  </div>
                `).join('')}
              </div>
            ` : ''}
            <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
              <div style="display:flex;flex:1;min-width:155px;gap:5px;">
                <input id="svp-f-imgurl" type="text" class="svp-input" style="padding:5px 8px;font-size:11.5px;" value="${esc(d.tempUrl)}" placeholder="貼上圖片網址..." />
                <button type="button" class="svp-btn-cancel" style="padding:5px 9px;" data-act="add-draft-url">加入</button>
              </div>
              <label class="svp-upload-lbl">
                <span>${state.uploading ? '⏳ 上傳中...' : '📁 手機/電腦傳圖'}</span>
                <input type="file" accept="image/*" multiple data-svp-upload="1" ${state.uploading ? 'disabled' : ''} />
              </label>
            </div>
          </div>

          <div class="svp-form-foot">
            <button type="button" class="svp-btn-cancel" data-act="cancel-form">取消</button>
            <button type="button" class="svp-btn-save" data-act="save-form">💾 儲存至票夾</button>
          </div>
        </div>
      `;
    }

    // Apple Wallet 彩色票卡清單
    let cardsHtml = '';
    if (list.length === 0) {
      cardsHtml = `
        <div class="svp-empty">
          <div style="font-size:36px;opacity:0.55;">${curCatMeta.icon}</div>
          <div style="font-size:13.5px;font-weight:900;color:#475569;">
            ${state.activeCat === 'ALL'
              ? '票夾目前還沒有憑證或 QR Code'
              : `「${esc(curCatMeta.label)}」目前還沒有放入憑證`}
          </div>
          <div style="font-size:11.5px;font-weight:700;color:#94a3b8;line-height:1.5;">
            在【入境/緊急】【航班】【住宿】【交通】上傳截圖，或在【行程】填寫「✅ 已預定」就會自動出現在這裡！
          </div>
          ${vm.isEditor ? `
            <button type="button" class="svp-btn-save" style="margin-top:4px;" data-act="open-add-cat" data-cat="${esc(state.activeCat === 'ALL' ? 'coupon' : state.activeCat)}">
              ＋ 立即手動新增一張憑證
            </button>
          ` : ''}
        </div>
      `;
    } else {
      cardsHtml = list.map(v => {
        const cm = getCatMeta(v.cat);
        const firstImg = v.images[0]?.url || '';
        const imgCnt = v.images.length;

        return `
          <div class="svp-wallet-card" data-act="open-staff" data-vid="${esc(v.id)}">
            <!-- Apple Wallet 彩色漸層票頭 -->
            <div class="svp-card-top" style="background:${cm.grad};">
              <div style="min-width:0;flex:1;">
                <div class="svp-card-meta">
                  <span>${cm.icon} ${esc(cm.label)}</span>
                  ${v.date ? `<span>·</span><span class="svp-tnum">${esc(v.date)}</span>` : ''}
                </div>
                <div class="svp-card-title">${esc(v.title)}</div>
              </div>
              <span class="svp-show-pill">🔍 亮票${imgCnt > 1 ? ` (${imgCnt})` : ''}</span>
            </div>

            <!-- 打孔撕票線 -->
            <div class="svp-perf"><div class="svp-perf-line"></div></div>

            <!-- 票身：摘要 ＋ 確認碼（附一鍵複製） ＋ QR 縮圖 -->
            <div class="svp-card-body">
              <div class="svp-card-info">
                <div class="svp-card-sub">${esc(v.sub || v.source)}</div>
                <div class="svp-code-row">
                  ${v.code ? `
                    <button type="button" class="svp-code-btn" data-act="copy-code" data-code="${esc(v.code)}" title="點擊複製編號">
                      ${esc(v.code)} 📋
                    </button>
                  ` : `<span style="font-size:10.5px;font-weight:700;color:#94a3b8;">${esc(v.source)}</span>`}
                </div>
              </div>

              <div class="svp-card-right">
                ${firstImg
                  ? `<img src="${esc(firstImg)}" class="svp-thumb" alt="" />`
                  : `<div class="svp-thumb-placeholder" style="background:${cm.soft};border-color:${cm.border};">${cm.icon}</div>`}
                ${(v.isCustom && vm.isEditor) ? `
                  <div class="svp-mini-acts">
                    <button type="button" class="svp-mini-icon" data-act="edit-custom" data-cid="${esc(v.customId)}" title="編輯">✏️</button>
                    <button type="button" class="svp-mini-icon svp-del" data-act="del-custom" data-cid="${esc(v.customId)}" title="刪除">✕</button>
                  </div>
                ` : ''}
              </div>
            </div>
          </div>
        `;
      }).join('');
    }

    const headActsHtml = `
      ${vm.isEditor ? `<button type="button" class="svp-add-btn" data-act="open-add">＋ 新增</button>` : ''}
      <button type="button" class="svp-close-btn" data-act="close-wallet">✕</button>
    `;
    const bodyHtml = `${formHtml}${cardsHtml}`;

    // 外框僅在開啟當下建立一次，後續皆採局部差異更新，避免重跑進場動畫造成閃爍
    let modalEl = document.getElementById('svp-wallet-modal');
    if (!modalEl) {
      walletHostEl.innerHTML = `
        <div class="svp-backdrop" data-act="close-wallet-bg">
          <div id="svp-wallet-modal" class="svp-modal">
            <div class="svp-head">
              <div style="min-width:0;">
                <h3 class="svp-head-title"><span>🎫</span><span>隨身票券憑證夾</span></h3>
                <div class="svp-head-sub">自動彙整各分頁 QR 與訂位 · 點票卡立即全螢幕亮票</div>
              </div>
              <div id="svp-head-acts" class="svp-head-acts">${headActsHtml}</div>
            </div>

            <div class="svp-cat-bar">
              <div id="svp-cat-scroll" class="svp-cat-scroll svp-no-scroll">${catPillsHtml}</div>
            </div>

            <div id="svp-wallet-body" class="svp-body">${bodyHtml}</div>
          </div>
        </div>
      `;
      state.lastWalletEditor = Boolean(vm.isEditor);
      state.lastWalletCatsHtml = catPillsHtml;
      state.lastWalletBodyHtml = bodyHtml;
      return;
    }

    if (state.lastWalletEditor !== Boolean(vm.isEditor)) {
      state.lastWalletEditor = Boolean(vm.isEditor);
      const headActsEl = document.getElementById('svp-head-acts');
      if (headActsEl) headActsEl.innerHTML = headActsHtml;
    }

    if (state.lastWalletCatsHtml !== catPillsHtml) {
      const catEl = document.getElementById('svp-cat-scroll');
      const prevCatLeft = catEl ? catEl.scrollLeft : 0;
      state.lastWalletCatsHtml = catPillsHtml;
      if (catEl) {
        catEl.innerHTML = catPillsHtml;
        catEl.scrollLeft = prevCatLeft;
      }
    }

    const bodyEl = document.getElementById('svp-wallet-body');
    if (bodyEl && state.lastWalletBodyHtml !== bodyHtml) {
      const prevBodyTop = bodyEl.scrollTop;
      state.lastWalletBodyHtml = bodyHtml;
      bodyEl.innerHTML = bodyHtml;
      bodyEl.scrollTop = resetBodyScroll ? 0 : prevBodyTop;
    } else if (bodyEl && resetBodyScroll) {
      bodyEl.scrollTop = 0;
    }
  }

  function saveCustomForm() {
    const vm = state.vm;
    const d = state.draft;
    if (!vm?.isEditor || !d) return;
    syncDraftFromForm();

    if (!Array.isArray(vm.tripData.customVouchers)) vm.tripData.customVouchers = [];
    const payload = {
      cat: d.cat || 'coupon',
      title: String(d.title || '').trim() || '未命名憑證',
      sub: String(d.sub || '').trim(),
      date: String(d.date || '').trim(),
      code: String(d.code || '').trim(),
      note: String(d.note || '').trim(),
      link: String(d.link || '').trim(),
      images: Array.isArray(d.images) ? [...d.images] : []
    };

    if (state.editCustomId) {
      const target = vm.tripData.customVouchers.find(c => c && c.id === state.editCustomId);
      if (target) Object.assign(target, payload);
      showToast('✅ 已更新票夾憑證');
    } else {
      vm.tripData.customVouchers.unshift({ id: genId('cv_'), ...payload });
      showToast('✅ 已新增至隨身票夾');
    }

    state.addingMode = false;
    state.editCustomId = null;
    state.draft = null;
    state.activeCat = payload.cat;
    renderWallet();
  }

  async function uploadVoucherImages(files) {
    if (!files || files.length === 0 || !state.draft) return;
    syncDraftFromForm();
    state.uploading = true;
    renderWallet();

    let okCount = 0;
    for (const file of Array.from(files)) {
      const fd = new FormData();
      fd.append('image', file);
      fd.append('key', '722bc54189bddc68e1f3a24d1c02d6de');
      try {
        const res = await fetch('https://api.imgbb.com/1/upload', { method: 'POST', body: fd });
        const data = await res.json();
        if (data?.success && data?.data?.url && state.draft) {
          state.draft.images.push(data.data.url);
          okCount += 1;
        }
      } catch (e) {
        showToast('⚠️ 圖片上傳失敗，請檢查網路連線');
        break;
      }
    }

    state.uploading = false;
    if (okCount > 0) showToast(`✅ 已上傳 ${okCount} 張憑證截圖`);
    if (state.walletOpen) renderWallet();
  }

  // ==========================================================================
  // 8. 🔒 全螢幕「高亮度亮票給別人看」模式（背景鎖死 ＋ 顯眼關閉 ＋ 左右滑動 ＋ 縮放）
  // ==========================================================================
  function openStaffView(voucherId) {
    const v = state.cachedVouchers.find(item => item.id === voucherId);
    if (!v) return;
    lockScroll();
    state.showStaff = {
      voucher: v,
      imgIdx: 0,
      zoom: 1,
      panX: 0,
      panY: 0
    };
    renderStaffView();
  }

  function closeStaffView() {
    if (!state.showStaff) return;
    state.showStaff = null;
    if (staffHostEl) staffHostEl.innerHTML = '';
    unlockScroll();
  }

  function resetStaffZoom() {
    if (!state.showStaff) return;
    state.showStaff.zoom = 1;
    state.showStaff.panX = 0;
    state.showStaff.panY = 0;
  }

  function applyStaffImgTransform(smooth = true) {
    const s = state.showStaff;
    const img = document.getElementById('svp-staff-img');
    const pct = document.getElementById('svp-staff-zoom-pct');
    if (!s || !img) return;
    img.style.transition = smooth ? 'transform 0.16s ease-out' : 'none';
    img.style.transform = `translate(${s.panX}px, ${s.panY}px) scale(${s.zoom})`;
    if (pct) pct.textContent = `${Math.round(s.zoom * 100)}%`;
  }

  function renderStaffView() {
    if (!staffHostEl || !state.showStaff) {
      if (staffHostEl) staffHostEl.innerHTML = '';
      return;
    }
    const s = state.showStaff;
    const v = s.voucher;
    const cm = getCatMeta(v.cat);
    const totalImgs = v.images.length;
    const curImg = totalImgs > 0 ? v.images[Math.min(s.imgIdx, totalImgs - 1)] : null;

    const visualAreaHtml = curImg
      ? `
        <div class="svp-staff-img-stage">
          ${totalImgs > 1 ? `
            <button type="button" class="svp-staff-arrow svp-staff-prev" data-sact="prev" ${s.imgIdx <= 0 ? 'disabled' : ''}>‹</button>
          ` : ''}
          <img id="svp-staff-img" class="svp-staff-img" src="${esc(curImg.url)}"
               style="transform:translate(${s.panX}px,${s.panY}px) scale(${s.zoom});" alt="${esc(v.title)}" />
          ${totalImgs > 1 ? `
            <button type="button" class="svp-staff-arrow svp-staff-next" data-sact="next" ${s.imgIdx >= totalImgs - 1 ? 'disabled' : ''}>›</button>
          ` : ''}
        </div>
      `
      : `
        <div style="padding:18px 10px;border-radius:18px;background:${cm.soft};border:1.5px solid ${cm.border};text-align:center;">
          <div style="font-size:40px;line-height:1;">${cm.icon}</div>
          <div style="font-size:17px;font-weight:900;color:${cm.color};margin-top:8px;line-height:1.35;">${esc(v.title)}</div>
          ${v.sub ? `<div style="font-size:12.5px;font-weight:800;color:#475569;margin-top:4px;">${esc(v.sub)}</div>` : ''}
        </div>
      `;

    const topInfoHtml = `
      <span class="svp-staff-badge" style="background:${cm.color};">${cm.icon} ${esc(cm.label)}${v.date ? ` · ${esc(v.date)}` : ''}</span>
      <div class="svp-staff-title">${esc(v.title)}</div>
    `;

    const cardInnerHtml = `
      ${visualAreaHtml}

      <div class="svp-staff-details">
        ${curImg ? `<div style="font-size:11.5px;font-weight:800;color:#64748b;">${esc(curImg.cap)}</div>` : ''}

        ${v.code ? `
          <div>
            <div style="font-size:10px;font-weight:800;color:#94a3b8;margin-top:4px;">${esc(v.codeLabel || '確認編號')}（點擊複製）</div>
            <button type="button" class="svp-staff-bigcode" data-sact="copy-code" data-code="${esc(v.code)}">
              <span>${esc(v.code)}</span>
              <span style="font-size:14px;">📋</span>
            </button>
          </div>
        ` : ''}

        ${v.note ? `<div class="svp-staff-note">${nl2br(v.note)}</div>` : ''}

        <div class="svp-staff-actions">
          ${v.link ? `<a href="${esc(v.link)}" target="_blank" rel="noopener noreferrer" class="svp-staff-link">🔗 開啟電子票 / 訂單網頁</a>` : ''}
          ${typeof v.jump === 'function' ? `<button type="button" class="svp-staff-link" data-sact="jump-source">↗ 前往原分頁查看</button>` : ''}
        </div>
      </div>
    `;

    const footInnerHtml = `
      ${totalImgs > 1 ? `
        <div class="svp-dots">
          ${v.images.map((_, i) => `
            <button type="button" class="svp-dot ${i === s.imgIdx ? 'svp-active' : ''}" data-sact="jump-img" data-idx="${i}"></button>
          `).join('')}
        </div>
      ` : ''}

      ${totalImgs > 0 ? `
        <div class="svp-zoom-row">
          <button type="button" class="svp-zoom-pill" data-sact="zoom-out">－</button>
          <button type="button" class="svp-zoom-pill svp-tnum" id="svp-staff-zoom-pct" data-sact="zoom-reset">${Math.round(s.zoom * 100)}%</button>
          <button type="button" class="svp-zoom-pill" data-sact="zoom-in">＋</button>
          ${totalImgs > 1 ? `<span class="svp-zoom-pill svp-tnum" style="cursor:default;">${s.imgIdx + 1} / ${totalImgs}</span>` : ''}
        </div>
      ` : `
        <div style="font-size:11px;font-weight:700;color:#94a3b8;">💡 ${esc(v.source)}</div>
      `}
    `;

    // 亮票全螢幕外框僅建立一次，左右滑動切換多張 QR 時僅局部更新，徹底消除閃爍
    const existingCard = document.getElementById('svp-bright-card');
    if (existingCard) {
      const topInfoEl = document.getElementById('svp-staff-top-info');
      const footEl = document.getElementById('svp-staff-foot');
      if (topInfoEl) topInfoEl.innerHTML = topInfoHtml;
      existingCard.innerHTML = cardInnerHtml;
      if (footEl) footEl.innerHTML = footInnerHtml;
      return;
    }

    staffHostEl.innerHTML = `
      <div class="svp-staff-backdrop" data-sact="close-bg">
        <!-- 頂部資訊 ＋ 顯眼高對比白色關閉鈕 -->
        <div class="svp-staff-top">
          <div id="svp-staff-top-info" style="min-width:0;flex:1;">${topInfoHtml}</div>
          <button type="button" class="svp-staff-close" data-sact="close">
            <span>✕</span><span>關閉</span>
          </button>
        </div>

        <!-- 中央高亮度白底亮票主卡 -->
        <div class="svp-staff-center" data-sact="close-bg">
          <div id="svp-bright-card" class="svp-bright-card">${cardInnerHtml}</div>
        </div>

        <!-- 底部指示點與縮放控制 -->
        <div id="svp-staff-foot" class="svp-staff-foot">${footInnerHtml}</div>
      </div>
    `;
  }

  // ==========================================================================
  // 9. 事件處理器（票夾操作 ＋ 亮票燈箱滑動／雙指縮放）
  // ==========================================================================
  function addDraftUrl() {
    if (!state.draft) return;
    syncDraftFromForm();
    const u = String(state.draft.tempUrl || '').trim();
    if (!u) return;
    state.draft.images.push(u);
    state.draft.tempUrl = '';
    renderWallet();
  }

  function handleWalletChange(e) {
    const t = e.target;
    if (t && t.hasAttribute('data-svp-upload')) {
      uploadVoucherImages(t.files);
      t.value = '';
    }
  }

  function handleWalletKeydown(e) {
    if (e.key === 'Enter' && !e.isComposing && state.addingMode) {
      if (e.target?.id === 'svp-f-imgurl') {
        e.preventDefault();
        addDraftUrl();
      }
    }
  }

  function handleWalletClick(e) {
    const vm = state.vm;
    if (!vm) return;

    if (e.target && e.target.getAttribute && e.target.getAttribute('data-act') === 'close-wallet-bg') {
      // 方案 2 防呆：正在填寫新增／編輯憑證表單時禁止點擊黑背景誤關
      if (state.addingMode) return;
      closeWallet();
      return;
    }

    const el = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!el) return;
    const act = el.getAttribute('data-act');
    if (act === 'close-wallet-bg') return;

    if (act === 'close-wallet') {
      closeWallet();
    } else if (act === 'pick-cat') {
      state.activeCat = el.getAttribute('data-val') || 'ALL';
      renderWallet(true);
    } else if (act === 'copy-code') {
      e.stopPropagation();
      const code = el.getAttribute('data-code') || '';
      copyText(code).then(ok => {
        if (ok) showToast(`📋 已複製：${code}`);
      });
    } else if (act === 'open-staff') {
      openStaffView(el.getAttribute('data-vid'));
    } else if (act === 'open-add') {
      if (state.addingMode && !state.editCustomId) {
        state.addingMode = false;
        state.draft = null;
        renderWallet();
      } else {
        openCustomForm(null);
      }
    } else if (act === 'open-add-cat') {
      openCustomForm(null, el.getAttribute('data-cat') || 'coupon');
    } else if (act === 'cancel-form') {
      state.addingMode = false;
      state.editCustomId = null;
      state.draft = null;
      renderWallet();
    } else if (act === 'add-draft-url') {
      addDraftUrl();
    } else if (act === 'rm-draft-img' && state.draft) {
      syncDraftFromForm();
      state.draft.images.splice(Number(el.getAttribute('data-idx')), 1);
      renderWallet();
    } else if (act === 'save-form') {
      saveCustomForm();
    } else if (act === 'edit-custom' && vm.isEditor) {
      e.stopPropagation();
      const cid = el.getAttribute('data-cid');
      const found = (vm.tripData?.customVouchers || []).find(c => c && c.id === cid);
      if (found) openCustomForm(found);
    } else if (act === 'del-custom' && vm.isEditor) {
      e.stopPropagation();
      const cid = el.getAttribute('data-cid');
      const list = vm.tripData?.customVouchers || [];
      const idx = list.findIndex(c => c && c.id === cid);
      if (idx !== -1) {
        const title = list[idx]?.title || '此憑證';
        const doDel = () => {
          vm.tripData.customVouchers.splice(idx, 1);
          renderWallet();
          showToast('🗑️ 已移除自訂憑證');
        };
        if (typeof vm.customConfirm === 'function') {
          vm.customConfirm(`確定要從票夾刪除「${title}」嗎？`, doDel);
        } else {
          doDel();
        }
      }
    }
  }

  function handleStaffClick(e) {
    const s = state.showStaff;
    if (!s) return;

    if (e.target && e.target.getAttribute && e.target.getAttribute('data-sact') === 'close-bg') {
      closeStaffView();
      return;
    }

    const el = e.target.closest ? e.target.closest('[data-sact]') : null;
    if (!el) return;
    const act = el.getAttribute('data-sact');
    if (act === 'close-bg') return;

    if (act === 'close') {
      closeStaffView();
    } else if (act === 'prev' && s.imgIdx > 0) {
      resetStaffZoom();
      s.imgIdx -= 1;
      renderStaffView();
    } else if (act === 'next' && s.imgIdx < s.voucher.images.length - 1) {
      resetStaffZoom();
      s.imgIdx += 1;
      renderStaffView();
    } else if (act === 'jump-img') {
      resetStaffZoom();
      s.imgIdx = Math.min(Math.max(0, Number(el.getAttribute('data-idx')) || 0), s.voucher.images.length - 1);
      renderStaffView();
    } else if (act === 'zoom-in') {
      s.zoom = Math.min(4, +(s.zoom + 0.5).toFixed(2));
      applyStaffImgTransform(true);
    } else if (act === 'zoom-out') {
      s.zoom = Math.max(1, +(s.zoom - 0.5).toFixed(2));
      if (s.zoom <= 1) { s.panX = 0; s.panY = 0; }
      applyStaffImgTransform(true);
    } else if (act === 'zoom-reset') {
      resetStaffZoom();
      applyStaffImgTransform(true);
    } else if (act === 'copy-code') {
      const code = el.getAttribute('data-code') || '';
      copyText(code).then(ok => {
        if (ok) showToast(`📋 已複製：${code}`);
      });
    } else if (act === 'jump-source') {
      const jumpFn = s.voucher.jump;
      closeStaffView();
      closeWallet();
      if (typeof jumpFn === 'function') jumpFn();
    }
  }

  function handleStaffTouchStart(e) {
    const s = state.showStaff;
    if (!s || s.voucher.images.length === 0) return;
    if (e.target && e.target.closest && e.target.closest('button, a, .svp-staff-details')) return;

    if (e.touches.length === 2) {
      e.preventDefault();
      state.touch.dragging = true;
      state.touch.pinchDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      state.touch.pinchZoom = s.zoom;
    } else if (e.touches.length === 1) {
      const now = Date.now();
      if (now - state.touch.lastTap < 280) {
        e.preventDefault();
        state.touch.lastTap = 0;
        if (s.zoom > 1) resetStaffZoom();
        else { s.zoom = 2.2; s.panX = 0; s.panY = 0; }
        applyStaffImgTransform(true);
        return;
      }
      state.touch.lastTap = now;
      state.touch.startX = e.touches[0].clientX;
      state.touch.startY = e.touches[0].clientY;
      if (s.zoom > 1) {
        state.touch.dragging = true;
        state.touch.dragX = e.touches[0].clientX - s.panX;
        state.touch.dragY = e.touches[0].clientY - s.panY;
      }
    }
  }

  function handleStaffTouchMove(e) {
    const s = state.showStaff;
    if (!s) return;
    if (e.target && e.target.closest && e.target.closest('.svp-staff-details')) return;
    e.preventDefault();

    if (e.touches.length === 2 && state.touch.pinchDist > 0) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      s.zoom = Math.min(4, Math.max(1, +(state.touch.pinchZoom * (dist / state.touch.pinchDist)).toFixed(2)));
      if (s.zoom <= 1) { s.panX = 0; s.panY = 0; }
      applyStaffImgTransform(false);
    } else if (e.touches.length === 1 && s.zoom > 1 && state.touch.dragging) {
      s.panX = e.touches[0].clientX - state.touch.dragX;
      s.panY = e.touches[0].clientY - state.touch.dragY;
      applyStaffImgTransform(false);
    }
  }

  function handleStaffTouchEnd(e) {
    const s = state.showStaff;
    state.touch.dragging = false;
    state.touch.pinchDist = 0;
    if (!s || s.zoom > 1 || s.voucher.images.length <= 1 || e.changedTouches.length !== 1) return;
    if (e.target && e.target.closest && e.target.closest('button, a, .svp-staff-details')) return;

    const dx = e.changedTouches[0].clientX - state.touch.startX;
    const dy = e.changedTouches[0].clientY - state.touch.startY;
    if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0 && s.imgIdx < s.voucher.images.length - 1) {
        resetStaffZoom();
        s.imgIdx += 1;
        renderStaffView();
      } else if (dx > 0 && s.imgIdx > 0) {
        resetStaffZoom();
        s.imgIdx -= 1;
        renderStaffView();
      }
    }
  }

  function handleStaffWheel(e) {
    const s = state.showStaff;
    if (!s || s.voucher.images.length === 0) return;
    if (e.target && e.target.closest && e.target.closest('.svp-staff-details')) return;
    e.preventDefault();
    if (e.deltaY < 0) s.zoom = Math.min(4, +(s.zoom + 0.35).toFixed(2));
    else s.zoom = Math.max(1, +(s.zoom - 0.35).toFixed(2));
    if (s.zoom <= 1) { s.panX = 0; s.panY = 0; }
    applyStaffImgTransform(true);
  }

  function handleStaffDblClick(e) {
    const s = state.showStaff;
    if (!s || e.target?.id !== 'svp-staff-img') return;
    if (s.zoom > 1) resetStaffZoom();
    else { s.zoom = 2.2; s.panX = 0; s.panY = 0; }
    applyStaffImgTransform(true);
  }

  // ==========================================================================
  // 9B. 🗺️ 地鐵 / JR / 新幹線高清路線圖管理與真・全螢幕 600% 縮放檢視器
  // ==========================================================================
  function getTripMaps() {
    const raw = state.vm?.tripData?.transitMaps;
    if (!Array.isArray(raw)) return [];
    return raw.filter(m => m && m.url);
  }

  function getSortedOfficialLinks() {
    const dest = String(state.vm?.tripData?.destination || '').toLowerCase();
    const list = OFFICIAL_MAP_LINKS.map(item => {
      const matched = dest && item.keys.some(k => dest.includes(k.toLowerCase()));
      return { ...item, isRec: Boolean(matched) };
    });
    list.sort((a, b) => Number(b.isRec) - Number(a.isRec));
    return list;
  }

  function openMapDrawer() {
    if (!state.vm || state.vm.appState !== 'TRIP') return;
    lockScroll();
    state.mapOpen = true;
    state.mapAddingMode = false;
    state.mapEditId = null;
    state.mapDraft = null;
    renderMapDrawer(true);
  }

  function closeMapDrawer() {
    if (!state.mapOpen) return;
    state.mapOpen = false;
    state.mapAddingMode = false;
    state.mapEditId = null;
    state.mapDraft = null;
    if (mapHostEl) mapHostEl.innerHTML = '';
    unlockScroll();
  }

  function openMapForm(itemOrNull) {
    if (!state.vm?.isEditor) return;
    state.mapTab = 'saved';
    state.mapAddingMode = true;
    if (itemOrNull) {
      state.mapEditId = itemOrNull.id;
      state.mapDraft = {
        cat: itemOrNull.cat || 'metro',
        title: itemOrNull.title || '',
        sub: itemOrNull.sub || '',
        url: itemOrNull.url || ''
      };
    } else {
      state.mapEditId = null;
      state.mapDraft = { cat: 'metro', title: '', sub: '', url: '' };
    }
    renderMapDrawer(false);
  }

  function syncMapDraftFromDom() {
    const d = state.mapDraft;
    if (!d) return;
    const catEl = document.getElementById('svp-m-cat');
    const titleEl = document.getElementById('svp-m-title');
    const subEl = document.getElementById('svp-m-sub');
    const urlEl = document.getElementById('svp-m-url');
    if (catEl) d.cat = catEl.value;
    if (titleEl) d.title = titleEl.value;
    if (subEl) d.sub = subEl.value;
    if (urlEl) d.url = urlEl.value;
  }

  function saveMapForm() {
    const vm = state.vm;
    const d = state.mapDraft;
    if (!vm?.isEditor || !d) return;
    syncMapDraftFromDom();

    const cleanUrl = String(d.url || '').trim();
    if (!cleanUrl) {
      showToast('⚠️ 請先上傳圖片或貼上路線圖網址');
      return;
    }

    if (!Array.isArray(vm.tripData.transitMaps)) vm.tripData.transitMaps = [];
    const payload = {
      cat: d.cat || 'metro',
      title: String(d.title || '').trim() || '未命名路線圖',
      sub: String(d.sub || '').trim(),
      url: cleanUrl
    };

    if (state.mapEditId) {
      const target = vm.tripData.transitMaps.find(m => m && m.id === state.mapEditId);
      if (target) Object.assign(target, payload);
      showToast('✅ 已更新路線圖');
    } else {
      vm.tripData.transitMaps.unshift({ id: genId('tm_'), ...payload });
      showToast('✅ 已加入本趟路線圖');
    }

    state.mapAddingMode = false;
    state.mapEditId = null;
    state.mapDraft = null;
    renderMapDrawer(false);
  }

  // --- PDF.js 動態按需載入 ＆ 4K 安全高畫質轉換引擎 ---
  function isPdfFile(file) {
    if (!file) return false;
    const type = String(file.type || '').toLowerCase();
    const name = String(file.name || '').toLowerCase();
    return type === 'application/pdf' || name.endsWith('.pdf');
  }

  function detectMapCategory(name) {
    const clean = String(name || '');
    if (/jr|新幹線|鐵道|火車|shinkansen|rail/i.test(clean)) return 'rail';
    if (/巴士|公車|纜車|bus|loople/i.test(clean)) return 'bus';
    if (/樂園|園區|樓層|disney|usj|outlet|floor|park/i.test(clean)) return 'park';
    return 'metro';
  }

  function loadPdfJsLib() {
    if (window.pdfjsLib && typeof window.pdfjsLib.getDocument === 'function') {
      try {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
      } catch (e) {}
      return Promise.resolve(window.pdfjsLib);
    }
    if (pdfJsLoadPromise) return pdfJsLoadPromise;

    pdfJsLoadPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = PDFJS_CDN_URL;
      script.async = true;
      script.onload = () => {
        if (window.pdfjsLib && typeof window.pdfjsLib.getDocument === 'function') {
          try {
            window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
          } catch (e) {}
          resolve(window.pdfjsLib);
        } else {
          pdfJsLoadPromise = null;
          reject(new Error('PDF 引擎初始化失敗'));
        }
      };
      script.onerror = () => {
        pdfJsLoadPromise = null;
        reject(new Error('無法載入 PDF 轉換元件，請確認網路連線'));
      };
      document.head.appendChild(script);
    });
    return pdfJsLoadPromise;
  }

  async function openPdfDocumentFromFile(file) {
    const pdfjsLib = await loadPdfJsLib();
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(arrayBuffer),
      cMapUrl: PDFJS_CMAP_URL,
      cMapPacked: true,
      standardFontDataUrl: PDFJS_STD_FONT_URL
    });
    return loadingTask.promise;
  }

  /**
   * 將指定 PDF 頁渲染成 4K 等級超清晰 JPEG（自動鎖定 iOS Safari 畫布像素上限防白圖）
   */
  async function renderPdfPageTo4KBlob(pdfDoc, pageNum) {
    const page = await pdfDoc.getPage(pageNum);
    const baseVp = page.getViewport({ scale: 1 });
    const baseW = Math.max(1, baseVp.width);
    const baseH = Math.max(1, baseVp.height);

    // 目標最長邊 3600px，同時限制總像素 <= 1300 萬以確保 iPhone Safari 100% 不閃退變白
    const scaleByEdge = 3600 / Math.max(baseW, baseH);
    const scaleByArea = Math.sqrt(13000000 / (baseW * baseH));
    const safeScale = Math.min(4.5, Math.max(1.2, Math.min(scaleByEdge, scaleByArea)));
    const vp = page.getViewport({ scale: safeScale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(vp.width));
    canvas.height = Math.max(1, Math.floor(vp.height));

    const ctx = canvas.getContext('2d', { alpha: false });
    // 先鋪上純白底色，避免透明向量 PDF 轉 JPEG 後底色變黑
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport: vp }).promise;

    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob((b) => {
        if (b) resolve(b);
        else reject(new Error('畫布轉換圖片失敗'));
      }, 'image/jpeg', 0.92);
    });

    // 立即釋放畫布記憶體
    canvas.width = 0;
    canvas.height = 0;
    return blob;
  }

  async function uploadBlobToImgBB(fileOrBlob, fileName = 'transit-map.jpg') {
    const fd = new FormData();
    if (fileOrBlob instanceof File) {
      fd.append('image', fileOrBlob);
    } else {
      fd.append('image', fileOrBlob, fileName);
    }
    fd.append('key', '722bc54189bddc68e1f3a24d1c02d6de');
    const res = await fetch('https://api.imgbb.com/1/upload', { method: 'POST', body: fd });
    const data = await res.json();
    if (data?.success && data?.data?.url) {
      return data.data.url;
    }
    throw new Error('圖床上傳回應失敗');
  }

  function setMapUploadState(uploading, msg = '') {
    state.mapUploading = uploading;
    state.mapUploadMsg = msg;
    if (state.mapOpen) renderMapDrawer(false);
  }

  function addMapRecord(title, url, isPdfConverted) {
    const vm = state.vm;
    if (!vm?.tripData) return null;
    if (!Array.isArray(vm.tripData.transitMaps)) vm.tripData.transitMaps = [];
    const newId = genId('tm_');
    vm.tripData.transitMaps.unshift({
      id: newId,
      cat: detectMapCategory(title),
      title: title || '交通路線圖',
      sub: isPdfConverted ? 'PDF 轉 4K 高清大圖 · 支援 600% 縮放' : '高清原圖 · 點擊全螢幕 600% 縮放',
      url
    });
    return newId;
  }

  // --- 多頁 PDF 預覽挑頁視窗 ---
  function openPdfPicker(pdfDoc, baseName, directAdd) {
    lockScroll();
    state.pdfPicker = {
      pdfDoc,
      numPages: pdfDoc.numPages || 1,
      previewPage: 1,
      directAdd: Boolean(directAdd),
      baseName: baseName || '路線圖',
      busy: false,
      busyText: ''
    };
    renderPdfPickerModal();
    drawPdfPickerPreview();
  }

  function closePdfPicker() {
    if (!state.pdfPicker) return;
    const doc = state.pdfPicker.pdfDoc;
    state.pdfPicker = null;
    if (pdfPickerHostEl) pdfPickerHostEl.innerHTML = '';
    if (doc && typeof doc.destroy === 'function') {
      try { doc.destroy(); } catch (e) {}
    }
    unlockScroll();
  }

  async function drawPdfPickerPreview() {
    const p = state.pdfPicker;
    if (!p || !p.pdfDoc) return;
    const targetPage = p.previewPage;
    const canvas = document.getElementById('svp-pdf-preview-canvas');
    const loadingEl = document.getElementById('svp-pdf-preview-loading');
    if (!canvas) return;
    if (loadingEl) loadingEl.style.display = 'block';

    try {
      const page = await p.pdfDoc.getPage(targetPage);
      if (!state.pdfPicker || state.pdfPicker.previewPage !== targetPage) return;
      const baseVp = page.getViewport({ scale: 1 });
      const scale = Math.min(1.5, 680 / Math.max(baseVp.width, baseVp.height, 1));
      const vp = page.getViewport({ scale });

      canvas.width = Math.max(1, Math.floor(vp.width));
      canvas.height = Math.max(1, Math.floor(vp.height));
      const ctx = canvas.getContext('2d', { alpha: false });
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
    } catch (e) {
      showToast('⚠️ 此頁預覽渲染失敗，仍可嘗試匯入');
    } finally {
      if (loadingEl) loadingEl.style.display = 'none';
    }
  }

  function renderPdfPickerModal() {
    if (!pdfPickerHostEl || !state.pdfPicker) {
      if (pdfPickerHostEl) pdfPickerHostEl.innerHTML = '';
      return;
    }
    const p = state.pdfPicker;
    const pageButtonsHtml = Array.from({ length: p.numPages }, (_, i) => {
      const num = i + 1;
      return `
        <button type="button" class="svp-pdf-page-btn ${num === p.previewPage ? 'svp-active' : ''}"
                data-pact="goto-page" data-page="${num}" ${p.busy ? 'disabled' : ''}>
          第 ${num} 頁
        </button>
      `;
    }).join('');

    pdfPickerHostEl.innerHTML = `
      <div class="svp-pdf-backdrop" data-pact="close-bg">
        <div class="svp-modal" style="max-width:450px;">
          <div class="svp-head svp-map-head">
            <div style="min-width:0;">
              <h3 class="svp-head-title"><span>📄</span><span>選擇要匯入的 PDF 頁面</span></h3>
              <div class="svp-head-sub" style="color:#ccfbf1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                ${esc(p.baseName)}.pdf · 共 ${p.numPages} 頁（將自動轉為 4K 高清大圖）
              </div>
            </div>
            <button type="button" class="svp-close-btn" data-pact="close" ${p.busy ? 'disabled' : ''}>✕</button>
          </div>

          <div class="svp-body" style="gap:10px;">
            <div class="svp-pdf-preview-stage">
              <button type="button" class="svp-staff-arrow svp-staff-prev" data-pact="prev-page" ${p.previewPage <= 1 || p.busy ? 'disabled' : ''}>‹</button>
              <canvas id="svp-pdf-preview-canvas" class="svp-pdf-preview-canvas"></canvas>
              <button type="button" class="svp-staff-arrow svp-staff-next" data-pact="next-page" ${p.previewPage >= p.numPages || p.busy ? 'disabled' : ''}>›</button>
              <div id="svp-pdf-preview-loading" style="position:absolute;padding:5px 12px;border-radius:999px;background:rgba(15,23,42,0.82);color:#ffffff;font-size:11.5px;font-weight:900;">
                ⏳ 預覽載入中...
              </div>
            </div>

            <div class="svp-pdf-pages-strip svp-no-scroll">${pageButtonsHtml}</div>

            ${p.busy ? `
              <div style="background:#f0fdfa;border:1.5px solid #5eead4;border-radius:12px;padding:8px 12px;font-size:12px;font-weight:900;color:#0f766e;text-align:center;">
                ⏳ ${esc(p.busyText || '正在將 PDF 轉成 4K 超高清大圖並上傳...')}
              </div>
            ` : `
              <div style="font-size:11px;font-weight:700;color:#64748b;text-align:center;">
                💡 請先確認上方預覽畫面是您要的路線圖，再按下方按鈕匯入！
              </div>
            `}
          </div>

          <div class="svp-pdf-foot">
            <button type="button" class="svp-btn-cancel" data-pact="close" ${p.busy ? 'disabled' : ''}>取消</button>
            ${(p.directAdd && p.numPages <= 6) ? `
              <button type="button" class="svp-btn-cancel" style="border-color:#0f766e;color:#0f766e;background:#f0fdfa;font-weight:900;"
                      data-pact="import-all" ${p.busy ? 'disabled' : ''}>
                📚 全部匯入 (${p.numPages} 頁)
              </button>
            ` : ''}
            <button type="button" class="svp-btn-save" style="background:linear-gradient(135deg,#0d9488,#0f766e);"
                    data-pact="import-current" ${p.busy ? 'disabled' : ''}>
              ${p.busy ? '⏳ 轉換上傳中...' : `📥 匯入第 ${p.previewPage} 頁（轉 4K）`}
            </button>
          </div>
        </div>
      </div>
    `;
  }

  async function runPdfPagesImport(pageNumbers) {
    const p = state.pdfPicker;
    if (!p || p.busy || !Array.isArray(pageNumbers) || pageNumbers.length === 0) return;

    p.busy = true;
    let okCount = 0;
    let firstAddedId = null;
    const total = pageNumbers.length;

    try {
      for (let i = 0; i < total; i++) {
        const pg = pageNumbers[i];
        p.busyText = total > 1
          ? `正在轉換第 ${pg} 頁為 4K 高清大圖 (${i + 1}/${total})...`
          : `正在將第 ${pg} 頁轉為 4K 高清大圖...`;
        renderPdfPickerModal();
        drawPdfPickerPreview();

        const blob = await renderPdfPageTo4KBlob(p.pdfDoc, pg);

        p.busyText = total > 1
          ? `正在上傳第 ${pg} 頁高清大圖至雲端 (${i + 1}/${total})...`
          : '正在上傳 4K 高清路線圖至雲端...';
        renderPdfPickerModal();

        const uploadedUrl = await uploadBlobToImgBB(blob, `${p.baseName}-p${pg}.jpg`);
        okCount += 1;

        if (p.directAdd) {
          const title = total > 1 || p.numPages > 1 ? `${p.baseName} (P${pg})` : p.baseName;
          const newId = addMapRecord(title, uploadedUrl, true);
          if (!firstAddedId) firstAddedId = newId;
        } else if (state.mapDraft) {
          state.mapDraft.url = uploadedUrl;
          if (!state.mapDraft.title) {
            state.mapDraft.title = p.numPages > 1 ? `${p.baseName} (P${pg})` : p.baseName;
          }
          if (!state.mapDraft.sub) {
            state.mapDraft.sub = 'PDF 轉 4K 高清大圖 · 支援 600% 縮放';
          }
        }
      }

      const wasDirect = p.directAdd;
      closePdfPicker();
      if (state.mapOpen) renderMapDrawer(false);
      if (okCount > 0) {
        showToast(wasDirect
          ? `✅ 已將 PDF 轉成 ${okCount} 張 4K 高清路線圖並同步雲端`
          : '✅ PDF 已轉成 4K 高清圖，請確認標題後儲存');
        if (wasDirect && okCount === 1 && firstAddedId) {
          openMapFullscreen(firstAddedId);
        }
      }
    } catch (err) {
      console.error('[wallet-plugin] pdf import error:', err);
      if (state.pdfPicker) {
        state.pdfPicker.busy = false;
        state.pdfPicker.busyText = '';
        renderPdfPickerModal();
        drawPdfPickerPreview();
      }
      showToast('⚠️ PDF 轉換或上傳失敗，請確認檔案未加密且網路正常');
    }
  }

  function handlePdfPickerClick(e) {
    const p = state.pdfPicker;
    if (!p || p.busy) return;
    if (e.target && e.target.getAttribute && e.target.getAttribute('data-pact') === 'close-bg') {
      closePdfPicker();
      return;
    }
    const el = e.target.closest ? e.target.closest('[data-pact]') : null;
    if (!el) return;
    const act = el.getAttribute('data-pact');
    if (act === 'close-bg') return;

    if (act === 'close') {
      closePdfPicker();
    } else if (act === 'prev-page' && p.previewPage > 1) {
      p.previewPage -= 1;
      renderPdfPickerModal();
      drawPdfPickerPreview();
    } else if (act === 'next-page' && p.previewPage < p.numPages) {
      p.previewPage += 1;
      renderPdfPickerModal();
      drawPdfPickerPreview();
    } else if (act === 'goto-page') {
      const target = Math.min(Math.max(1, Number(el.getAttribute('data-page')) || 1), p.numPages);
      if (target !== p.previewPage) {
        p.previewPage = target;
        renderPdfPickerModal();
        drawPdfPickerPreview();
      }
    } else if (act === 'import-current') {
      runPdfPagesImport([p.previewPage]);
    } else if (act === 'import-all') {
      const pages = Array.from({ length: p.numPages }, (_, i) => i + 1);
      runPdfPagesImport(pages);
    }
  }

  async function uploadTransitMapFiles(files, directAdd = false) {
    const vm = state.vm;
    if (!vm?.isEditor || !files || files.length === 0) return;
    if (!directAdd && state.mapDraft) syncMapDraftFromDom();

    const fileArr = Array.from(files);
    setMapUploadState(true, '正在準備上傳路線圖...');

    let okCount = 0;
    let firstAddedId = null;
    let openedMultiPicker = false;
    if (!Array.isArray(vm.tripData.transitMaps)) vm.tripData.transitMaps = [];

    for (const file of fileArr) {
      const cleanName = String(file.name || '').replace(/\.[^.]+$/, '').trim() || '交通路線圖';
      try {
        if (isPdfFile(file)) {
          setMapUploadState(true, `正在讀取 PDF「${cleanName}」...`);
          const pdfDoc = await openPdfDocumentFromFile(file);

          // 多頁 PDF：開啟預覽挑頁視窗讓使用者確認要匯入哪一頁
          if (pdfDoc.numPages > 1 && fileArr.length === 1) {
            setMapUploadState(false, '');
            openedMultiPicker = true;
            openPdfPicker(pdfDoc, cleanName, directAdd);
            return;
          }

          // 1 頁 PDF（或一次多檔混選時預設轉第 1 頁）：直接全自動轉 4K 高清上傳
          setMapUploadState(true, `正在將 PDF「${cleanName}」轉為 4K 高清大圖...`);
          const blob = await renderPdfPageTo4KBlob(pdfDoc, 1);
          try { pdfDoc.destroy(); } catch (e) {}

          setMapUploadState(true, `正在上傳 4K 高清圖「${cleanName}」至雲端...`);
          const uploadedUrl = await uploadBlobToImgBB(blob, `${cleanName}.jpg`);
          okCount += 1;

          if (directAdd) {
            const newId = addMapRecord(cleanName, uploadedUrl, true);
            if (!firstAddedId) firstAddedId = newId;
          } else if (state.mapDraft) {
            state.mapDraft.url = uploadedUrl;
            if (!state.mapDraft.title) state.mapDraft.title = cleanName;
            if (!state.mapDraft.sub) state.mapDraft.sub = 'PDF 轉 4K 高清大圖 · 支援 600% 縮放';
          }
        } else {
          // 一般圖片（JPG / PNG / WebP）：維持原圖高清直傳
          setMapUploadState(true, `正在上傳高清原圖「${cleanName}」...`);
          const uploadedUrl = await uploadBlobToImgBB(file, file.name);
          okCount += 1;

          if (directAdd) {
            const newId = addMapRecord(cleanName, uploadedUrl, false);
            if (!firstAddedId) firstAddedId = newId;
          } else if (state.mapDraft) {
            state.mapDraft.url = uploadedUrl;
            if (!state.mapDraft.title) state.mapDraft.title = cleanName;
          }
        }
      } catch (e) {
        console.error('[wallet-plugin] map upload error:', e);
        showToast(isPdfFile(file)
          ? `⚠️ PDF「${cleanName}」轉換失敗，請確認檔案未加密且網路正常`
          : '⚠️ 路線圖上傳失敗，請檢查網路連線');
        break;
      }
    }

    if (!openedMultiPicker) {
      setMapUploadState(false, '');
      if (okCount > 0) {
        showToast(directAdd
          ? `✅ 已上傳 ${okCount} 張高清路線圖並同步雲端`
          : '✅ 路線圖已就緒，請確認標題後儲存');
      }
      if (directAdd && okCount === 1 && firstAddedId) {
        openMapFullscreen(firstAddedId);
      }
    }
  }

  function renderMapDrawer(resetScroll = false) {
    if (!mapHostEl || !state.mapOpen) return;
    const vm = state.vm;
    const maps = getTripMaps();
    const isEditor = Boolean(vm?.isEditor);

    let bodyHtml = '';
    if (state.mapTab === 'saved') {
      let formHtml = '';
      if (state.mapAddingMode && state.mapDraft && isEditor) {
        const d = state.mapDraft;
        formHtml = `
          <div class="svp-form-card" style="border-color:#14b8a6;">
            <div style="display:flex;align-items:center;justify-content:space-between;">
              <span style="font-size:12.5px;font-weight:900;color:#0f766e;">
                ${state.mapEditId ? '✏️ 編輯路線圖資訊' : '➕ 新增地鐵 / JR / 新幹線 / 園區圖'}
              </span>
              <button type="button" class="svp-mini-icon" data-mact="cancel-form">✕</button>
            </div>

            <div class="svp-grid-2">
              <div class="svp-field">
                <label>地圖分類</label>
                <select id="svp-m-cat" class="svp-select">
                  ${MAP_CATEGORIES.map(c => `<option value="${c.key}" ${d.cat === c.key ? 'selected' : ''}>${c.icon} ${esc(c.label)}</option>`).join('')}
                </select>
              </div>
              <div class="svp-field">
                <label>簡短備註（選填）</label>
                <input id="svp-m-sub" type="text" class="svp-input" value="${esc(d.sub)}" placeholder="例：含轉乘月台 / 一日券範圍" />
              </div>
            </div>

            <div class="svp-field">
              <label>路線圖標題 *</label>
              <input id="svp-m-title" type="text" class="svp-input" value="${esc(d.title)}" placeholder="例：東京地鐵全線圖 / JR 東北新幹線路網" />
            </div>

            <div class="svp-field">
              <label>🖼️ 貼上圖片網址，或直接上傳「圖片 / 官方 PDF（自動轉 4K）」</label>
              ${d.url ? `<img src="${esc(d.url)}" style="width:100%;max-height:110px;object-fit:cover;border-radius:10px;border:1px solid #cbd5e1;margin-bottom:6px;" alt="" />` : ''}
              <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
                <input id="svp-m-url" type="text" class="svp-input" style="flex:1;min-width:155px;padding:6px 9px;font-size:11.5px;" value="${esc(d.url)}" placeholder="貼上圖片網址，或按右側選圖/PDF..." />
                <label class="svp-upload-lbl" style="border-color:#14b8a6;background:#f0fdfa;color:#0f766e;">
                  <span>${state.mapUploading ? '⏳ 處理中...' : '📁 選圖 / PDF'}</span>
                  <input type="file" accept="image/*,.pdf,application/pdf" data-svp-map-form-upload="1" ${state.mapUploading ? 'disabled' : ''} />
                </label>
              </div>
              ${state.mapUploading && state.mapUploadMsg ? `<div style="font-size:11px;font-weight:800;color:#0f766e;margin-top:4px;">⏳ ${esc(state.mapUploadMsg)}</div>` : ''}
            </div>

            <div class="svp-form-foot">
              <button type="button" class="svp-btn-cancel" data-mact="cancel-form">取消</button>
              <button type="button" class="svp-btn-save" style="background:linear-gradient(135deg,#0d9488,#0f766e);" data-mact="save-form">💾 儲存路線圖</button>
            </div>
          </div>
        `;
      }

      const quickUploadHtml = (isEditor && !state.mapAddingMode) ? `
        <label class="svp-map-quick-upload">
          <div style="display:flex;align-items:center;gap:9px;min-width:0;">
            <span style="width:36px;height:36px;border-radius:11px;background:#ccfbf1;color:#0f766e;display:flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0;">📁</span>
            <div style="min-width:0;">
              <div style="font-size:12.5px;font-weight:900;color:#115e59;">${state.mapUploading ? `⏳ ${esc(state.mapUploadMsg || '正在處理高清路線圖...')}` : '一鍵上傳地鐵 / JR / 新幹線（支援圖片 ＆ PDF）'}</div>
              <div style="font-size:10.5px;font-weight:700;color:#64748b;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">官方 PDF 自動轉 4K 超高清 · 圖片原圖直傳 · 全團同步共用</div>
            </div>
          </div>
          <span style="padding:5px 10px;border-radius:9px;background:#0f766e;color:#ffffff;font-size:11px;font-weight:900;white-space:nowrap;flex-shrink:0;">${state.mapUploading ? '處理中' : '選圖 / PDF'}</span>
          <input type="file" accept="image/*,.pdf,application/pdf" multiple data-svp-map-quick-upload="1" ${state.mapUploading ? 'disabled' : ''} />
        </label>
      ` : '';

      const cardsHtml = maps.length === 0
        ? `
          <div class="svp-empty">
            <div style="font-size:38px;opacity:0.55;">🗺️</div>
            <div style="font-size:13.5px;font-weight:900;color:#475569;">本趟行程還沒有加入交通路線圖</div>
            <div style="font-size:11.5px;font-weight:700;color:#94a3b8;line-height:1.5;">
              點上方「📁 選圖 / PDF」可直接上傳手機裡的圖片或官網下載的向量 <b>PDF</b>（自動轉 4K 高清不糊），或切到「🌐 官方高清圖入口」下載最新路網！
            </div>
            <button type="button" class="svp-btn-save" style="margin-top:4px;background:linear-gradient(135deg,#0d9488,#0f766e);" data-mact="switch-tab" data-tab="library">
              🌐 查看官方高清圖入口
            </button>
          </div>
        `
        : maps.map(m => {
            const cm = getMapCatMeta(m.cat);
            return `
              <div class="svp-map-card" data-mact="open-fs" data-mid="${esc(m.id)}">
                <div class="svp-map-preview">
                  <img src="${esc(m.url)}" alt="${esc(m.title)}" />
                  <span class="svp-map-cat-badge" style="background:${cm.bg};color:${cm.color};border-color:${cm.border};">
                    ${cm.icon} ${esc(cm.label)}
                  </span>
                  <span class="svp-map-zoom-badge">🔍 全螢幕 600%</span>
                </div>
                <div class="svp-map-card-foot">
                  <div style="min-width:0;flex:1;">
                    <div class="svp-map-title">${esc(m.title)}</div>
                    ${m.sub ? `<div class="svp-map-sub">${esc(m.sub)}</div>` : ''}
                  </div>
                  ${isEditor ? `
                    <div style="display:flex;gap:4px;flex-shrink:0;">
                      <button type="button" class="svp-mini-icon" data-mact="edit-map" data-mid="${esc(m.id)}" title="編輯標題與分類">✏️</button>
                      <button type="button" class="svp-mini-icon svp-del" data-mact="del-map" data-mid="${esc(m.id)}" title="刪除路線圖">✕</button>
                    </div>
                  ` : ''}
                </div>
              </div>
            `;
          }).join('');

      bodyHtml = `${formHtml}${quickUploadHtml}${cardsHtml}`;
    } else {
      const links = getSortedOfficialLinks();
      const recLinks = links.filter(l => l.isRec);
      const otherLinks = links.filter(l => !l.isRec);

      bodyHtml = `
        <div style="background:#f0fdfa;border:1.5px solid #99f6e4;border-radius:14px;padding:10px 12px;font-size:11.5px;font-weight:700;color:#115e59;line-height:1.5;">
          💡 點選下方官方網頁直接下載 <b>向量 PDF</b>（最清晰！）或高清圖片，再切回「<b>⭐ 本趟路線圖</b>」上傳，系統會自動轉 <b>4K 超高清大圖</b>並同步全團，放大 <b>600% ＋ 90° 橫轉</b>都不糊！
        </div>

        ${recLinks.length > 0 ? `
          <div class="svp-official-card" style="border-color:#5eead4;">
            <div style="font-size:12px;font-weight:900;color:#0f766e;">✨ 依本趟目的地自動推薦</div>
            <div class="svp-official-grid">
              ${recLinks.map(l => `
                <a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer" class="svp-official-link svp-rec">
                  <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${l.icon} ${esc(l.title)}</span>
                  <span style="flex-shrink:0;">↗</span>
                </a>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <div class="svp-official-card">
          <div style="font-size:12px;font-weight:900;color:#334155;">🌏 亞洲熱門城市官方鐵道 / 地鐵路網</div>
          <div class="svp-official-grid">
            ${otherLinks.map(l => `
              <a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer" class="svp-official-link">
                <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${l.icon} ${esc(l.title)}</span>
                <span style="flex-shrink:0;color:#94a3b8;">↗</span>
              </a>
            `).join('')}
          </div>
        </div>
      `;
    }

    const tabsHtml = `
      <button type="button" class="svp-map-tab ${state.mapTab === 'saved' ? 'svp-active' : ''}" data-mact="switch-tab" data-tab="saved">
        ⭐ 本趟路線圖 (${maps.length})
      </button>
      <button type="button" class="svp-map-tab ${state.mapTab === 'library' ? 'svp-active' : ''}" data-mact="switch-tab" data-tab="library">
        🌐 官方高清圖入口
      </button>
    `;

    // 外框僅建立一次，切換分頁與上傳後局部更新避免重播動畫閃爍
    const existingModal = document.getElementById('svp-map-modal');
    if (existingModal) {
      const tabsEl = document.getElementById('svp-map-tabs');
      const bodyEl = document.getElementById('svp-map-body');
      const prevTop = bodyEl ? bodyEl.scrollTop : 0;
      if (tabsEl) tabsEl.innerHTML = tabsHtml;
      if (bodyEl) {
        bodyEl.innerHTML = bodyHtml;
        bodyEl.scrollTop = resetScroll ? 0 : prevTop;
      }
      return;
    }

    mapHostEl.innerHTML = `
      <div class="svp-backdrop" data-mact="close-map-bg">
        <div id="svp-map-modal" class="svp-modal">
          <div class="svp-head svp-map-head">
            <div style="min-width:0;">
              <h3 class="svp-head-title"><span>🗺️</span><span>交通路線圖 ＆ 園區地圖</span></h3>
              <div class="svp-head-sub" style="color:#ccfbf1;">點圖開啟全螢幕 · 最高 600% 縮放 · 支援橫轉 90°</div>
            </div>
            <div class="svp-head-acts">
              ${isEditor ? `<button type="button" class="svp-add-btn" data-mact="open-add">＋ 新增</button>` : ''}
              <button type="button" class="svp-close-btn" data-mact="close-map">✕</button>
            </div>
          </div>

          <div id="svp-map-tabs" class="svp-map-tabs">${tabsHtml}</div>
          <div id="svp-map-body" class="svp-body">${bodyHtml}</div>
        </div>
      </div>
    `;
  }

  // --- 真・全螢幕 600% 高倍率縮放 ＋ 拖曳 ＋ 90° 旋轉檢視器 ---
  function openMapFullscreen(mapId) {
    const maps = getTripMaps();
    const target = maps.find(m => m.id === mapId) || maps[0];
    if (!target) return;
    lockScroll();
    state.mapFs = {
      mapId: target.id,
      zoom: 1,
      panX: 0,
      panY: 0,
      rot: 0,
      hudHidden: false
    };
    renderMapFullscreen();
  }

  function closeMapFullscreen() {
    if (!state.mapFs) return;
    state.mapFs = null;
    state.mapDrag.active = false;
    if (mapFsHostEl) mapFsHostEl.innerHTML = '';
    unlockScroll();
  }

  function applyMapFsTransform(smooth = false) {
    const fs = state.mapFs;
    const canvas = document.getElementById('svp-mapfs-canvas');
    const pctEl = document.getElementById('svp-mapfs-pct');
    if (!fs || !canvas) return;
    canvas.style.transition = smooth ? 'transform 0.18s cubic-bezier(0.22, 1, 0.36, 1)' : 'none';
    canvas.style.transform = `translate3d(${fs.panX}px, ${fs.panY}px, 0) scale(${fs.zoom}) rotate(${fs.rot}deg)`;
    if (pctEl) pctEl.textContent = `${Math.round(fs.zoom * 100)}%`;
  }

  function renderMapFullscreen() {
    if (!mapFsHostEl || !state.mapFs) {
      if (mapFsHostEl) mapFsHostEl.innerHTML = '';
      return;
    }
    const fs = state.mapFs;
    const maps = getTripMaps();
    const cur = maps.find(m => m.id === fs.mapId) || maps[0];
    if (!cur) {
      closeMapFullscreen();
      return;
    }
    const cm = getMapCatMeta(cur.cat);
    const hudCls = fs.hudHidden ? 'svp-mapfs-hud-hidden' : '';

    const pillsHtml = maps.length > 1
      ? `
        <div class="svp-mapfs-pills svp-no-scroll">
          ${maps.map(m => {
            const c = getMapCatMeta(m.cat);
            return `
              <button type="button" class="svp-mapfs-pill ${m.id === cur.id ? 'svp-active' : ''}" data-fsact="switch" data-mid="${esc(m.id)}">
                ${c.icon} ${esc(m.title)}
              </button>
            `;
          }).join('')}
        </div>
      `
      : '';

    const topHtml = `
      <div class="svp-mapfs-top-row">
        <div style="min-width:0;flex:1;">
          <div class="svp-staff-title">${cm.icon} ${esc(cur.title)}</div>
          <div style="font-size:11px;font-weight:700;color:#94a3b8;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
            雙指縮放 / 拖曳平移 / 雙擊放大 · 單擊隱藏上下介面
          </div>
        </div>
        <button type="button" class="svp-staff-close" data-fsact="close">
          <span>✕</span><span>關閉</span>
        </button>
      </div>
      ${pillsHtml}
    `;

    // 全螢幕切換多張圖時局部更新，避免重跑進場閃爍
    const existingStage = document.getElementById('svp-mapfs-stage');
    if (existingStage) {
      const topEl = document.getElementById('svp-mapfs-top');
      const imgEl = document.getElementById('svp-mapfs-img');
      if (topEl) topEl.innerHTML = topHtml;
      if (imgEl) {
        imgEl.src = cur.url;
        imgEl.alt = cur.title || '路線圖';
      }
      applyMapFsTransform(false);
      return;
    }

    mapFsHostEl.innerHTML = `
      <div class="svp-mapfs-backdrop">
        <div id="svp-mapfs-top" class="svp-mapfs-top ${hudCls}">${topHtml}</div>

        <div id="svp-mapfs-stage" class="svp-mapfs-stage" data-fsact="toggle-hud">
          <div id="svp-mapfs-canvas" class="svp-mapfs-canvas">
            <img id="svp-mapfs-img" class="svp-mapfs-img" src="${esc(cur.url)}" alt="${esc(cur.title)}" />
          </div>
        </div>

        <div id="svp-mapfs-foot" class="svp-mapfs-foot ${hudCls}">
          <button type="button" class="svp-mapfs-btn" data-fsact="zoom-out">－</button>
          <button type="button" id="svp-mapfs-pct" class="svp-mapfs-btn svp-tnum" style="min-width:64px;" data-fsact="zoom-reset">${Math.round(fs.zoom * 100)}%</button>
          <button type="button" class="svp-mapfs-btn" data-fsact="zoom-in">＋</button>
          <button type="button" class="svp-mapfs-btn svp-rot-btn" data-fsact="rotate">
            <span>🔄</span><span>橫轉 90°</span>
          </button>
        </div>
      </div>
    `;
    applyMapFsTransform(false);
  }

  function handleMapChange(e) {
    const t = e.target;
    if (!t) return;
    if (t.hasAttribute('data-svp-map-quick-upload')) {
      uploadTransitMapFiles(t.files, true);
      t.value = '';
    } else if (t.hasAttribute('data-svp-map-form-upload')) {
      uploadTransitMapFiles(t.files, false);
      t.value = '';
    }
  }

  function handleMapKeydown(e) {
    if (e.key === 'Enter' && !e.isComposing && state.mapAddingMode) {
      if (e.target && e.target.tagName === 'INPUT') {
        e.preventDefault();
        saveMapForm();
      }
    }
  }

  function handleMapClick(e) {
    const vm = state.vm;
    if (!vm) return;

    if (e.target && e.target.getAttribute && e.target.getAttribute('data-mact') === 'close-map-bg') {
      // 方案 2 防呆：正在填寫新增／編輯路線圖表單時禁止點擊黑背景誤關
      if (state.mapAddingMode) return;
      closeMapDrawer();
      return;
    }

    const el = e.target.closest ? e.target.closest('[data-mact]') : null;
    if (!el) return;
    const act = el.getAttribute('data-mact');
    if (act === 'close-map-bg') return;

    if (act === 'close-map') {
      closeMapDrawer();
    } else if (act === 'switch-tab') {
      state.mapTab = el.getAttribute('data-tab') || 'saved';
      renderMapDrawer(true);
    } else if (act === 'open-add') {
      if (state.mapAddingMode && !state.mapEditId) {
        state.mapAddingMode = false;
        state.mapDraft = null;
        renderMapDrawer(false);
      } else {
        openMapForm(null);
      }
    } else if (act === 'cancel-form') {
      state.mapAddingMode = false;
      state.mapEditId = null;
      state.mapDraft = null;
      renderMapDrawer(false);
    } else if (act === 'save-form') {
      saveMapForm();
    } else if (act === 'open-fs') {
      openMapFullscreen(el.getAttribute('data-mid'));
    } else if (act === 'edit-map' && vm.isEditor) {
      e.stopPropagation();
      const mid = el.getAttribute('data-mid');
      const found = getTripMaps().find(m => m.id === mid);
      if (found) openMapForm(found);
    } else if (act === 'del-map' && vm.isEditor) {
      e.stopPropagation();
      const mid = el.getAttribute('data-mid');
      const list = vm.tripData?.transitMaps || [];
      const idx = list.findIndex(m => m && m.id === mid);
      if (idx !== -1) {
        const title = list[idx]?.title || '此路線圖';
        const doDel = () => {
          vm.tripData.transitMaps.splice(idx, 1);
          renderMapDrawer(false);
          showToast('🗑️ 已移除路線圖');
        };
        if (typeof vm.customConfirm === 'function') {
          vm.customConfirm(`確定要刪除「${title}」嗎？`, doDel);
        } else {
          doDel();
        }
      }
    }
  }

  function handleMapFsClick(e) {
    const fs = state.mapFs;
    if (!fs) return;
    const el = e.target.closest ? e.target.closest('[data-fsact]') : null;
    if (!el) return;
    const act = el.getAttribute('data-fsact');

    if (act === 'toggle-hud') {
      if (state.mapDrag.moved) return;
      fs.hudHidden = !fs.hudHidden;
      const topEl = document.getElementById('svp-mapfs-top');
      const footEl = document.getElementById('svp-mapfs-foot');
      if (topEl) topEl.classList.toggle('svp-mapfs-hud-hidden', fs.hudHidden);
      if (footEl) footEl.classList.toggle('svp-mapfs-hud-hidden', fs.hudHidden);
    } else if (act === 'close') {
      closeMapFullscreen();
    } else if (act === 'switch') {
      fs.mapId = el.getAttribute('data-mid') || fs.mapId;
      fs.zoom = 1; fs.panX = 0; fs.panY = 0; fs.rot = 0;
      renderMapFullscreen();
    } else if (act === 'zoom-in') {
      fs.zoom = Math.min(6, +(fs.zoom + 0.65).toFixed(2));
      applyMapFsTransform(true);
    } else if (act === 'zoom-out') {
      fs.zoom = Math.max(1, +(fs.zoom - 0.65).toFixed(2));
      if (fs.zoom <= 1) { fs.panX = 0; fs.panY = 0; }
      applyMapFsTransform(true);
    } else if (act === 'zoom-reset') {
      fs.zoom = 1; fs.panX = 0; fs.panY = 0; fs.rot = 0;
      applyMapFsTransform(true);
    } else if (act === 'rotate') {
      fs.rot = (fs.rot + 90) % 360;
      fs.panX = 0; fs.panY = 0;
      applyMapFsTransform(true);
      showToast(fs.rot % 180 === 90 ? '🔄 已切換橫向檢視' : '🔄 已恢復直向檢視');
    }
  }

  function handleMapFsWheel(e) {
    const fs = state.mapFs;
    if (!fs) return;
    if (e.target && e.target.closest && e.target.closest('.svp-mapfs-top, .svp-mapfs-foot')) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.45 : -0.45;
    fs.zoom = Math.min(6, Math.max(1, +(fs.zoom + delta).toFixed(2)));
    if (fs.zoom <= 1) { fs.panX = 0; fs.panY = 0; }
    applyMapFsTransform(true);
  }

  function handleMapFsDblClick(e) {
    const fs = state.mapFs;
    if (!fs) return;
    if (e.target && e.target.closest && e.target.closest('button')) return;
    if (fs.zoom > 1.2) {
      fs.zoom = 1; fs.panX = 0; fs.panY = 0;
    } else {
      fs.zoom = 2.6;
    }
    applyMapFsTransform(true);
  }

  function handleMapFsMouseDown(e) {
    const fs = state.mapFs;
    if (!fs) return;
    if (e.target && e.target.closest && e.target.closest('button')) return;
    e.preventDefault();
    state.mapDrag.active = true;
    state.mapDrag.moved = false;
    state.mapDrag.startX = e.clientX;
    state.mapDrag.startY = e.clientY;
    state.mapDrag.origPanX = fs.panX;
    state.mapDrag.origPanY = fs.panY;
    const stageEl = document.getElementById('svp-mapfs-stage');
    if (stageEl) stageEl.classList.add('svp-dragging');
  }

  function handleMapFsMouseMove(e) {
    const fs = state.mapFs;
    if (!fs || !state.mapDrag.active) return;
    const dx = e.clientX - state.mapDrag.startX;
    const dy = e.clientY - state.mapDrag.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) state.mapDrag.moved = true;
    if (fs.zoom > 1 || fs.rot % 180 !== 0) {
      fs.panX = state.mapDrag.origPanX + dx;
      fs.panY = state.mapDrag.origPanY + dy;
      applyMapFsTransform(false);
    }
  }

  function handleMapFsMouseUp() {
    if (!state.mapDrag.active) return;
    state.mapDrag.active = false;
    const stageEl = document.getElementById('svp-mapfs-stage');
    if (stageEl) stageEl.classList.remove('svp-dragging');
  }

  function handleMapFsTouchStart(e) {
    const fs = state.mapFs;
    if (!fs) return;
    if (e.target && e.target.closest && e.target.closest('button')) return;

    if (e.touches.length === 2) {
      e.preventDefault();
      state.mapDrag.active = true;
      state.mapDrag.moved = true;
      state.mapDrag.pinchDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      state.mapDrag.pinchZoom = fs.zoom;
    } else if (e.touches.length === 1) {
      const now = Date.now();
      if (now - state.mapDrag.lastTap < 280) {
        e.preventDefault();
        state.mapDrag.lastTap = 0;
        if (fs.zoom > 1.2) { fs.zoom = 1; fs.panX = 0; fs.panY = 0; }
        else { fs.zoom = 2.6; }
        applyMapFsTransform(true);
        return;
      }
      state.mapDrag.lastTap = now;
      state.mapDrag.active = true;
      state.mapDrag.moved = false;
      state.mapDrag.startX = e.touches[0].clientX;
      state.mapDrag.startY = e.touches[0].clientY;
      state.mapDrag.origPanX = fs.panX;
      state.mapDrag.origPanY = fs.panY;
    }
  }

  function handleMapFsTouchMove(e) {
    const fs = state.mapFs;
    if (!fs || !state.mapDrag.active) return;
    if (e.target && e.target.closest && e.target.closest('.svp-mapfs-pills')) return;
    e.preventDefault();

    if (e.touches.length === 2 && state.mapDrag.pinchDist > 0) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      fs.zoom = Math.min(6, Math.max(1, +(state.mapDrag.pinchZoom * (dist / state.mapDrag.pinchDist)).toFixed(2)));
      if (fs.zoom <= 1) { fs.panX = 0; fs.panY = 0; }
      applyMapFsTransform(false);
    } else if (e.touches.length === 1) {
      const dx = e.touches[0].clientX - state.mapDrag.startX;
      const dy = e.touches[0].clientY - state.mapDrag.startY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) state.mapDrag.moved = true;
      if (fs.zoom > 1 || fs.rot % 180 !== 0) {
        fs.panX = state.mapDrag.origPanX + dx;
        fs.panY = state.mapDrag.origPanY + dy;
        applyMapFsTransform(false);
      }
    }
  }

  function handleMapFsTouchEnd() {
    state.mapDrag.active = false;
    state.mapDrag.pinchDist = 0;
  }

  // ==========================================================================
  // 10. 安全啟動器：掛載 Vue 3 監聽並持續監控左下角工具列完成按鈕替換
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

    // 鍵盤操作支援（ESC 依序關閉全螢幕路線圖／PDF 挑頁視窗／亮票燈箱 ➔ 關閉路線圖／票夾；左右鍵切換多張 QR）
    document.addEventListener('keydown', (e) => {
      if (state.mapFs) {
        if (e.key === 'Escape') closeMapFullscreen();
        return;
      }
      if (state.pdfPicker) {
        if (e.key === 'Escape' && !state.pdfPicker.busy) closePdfPicker();
        return;
      }
      if (state.showStaff) {
        if (e.key === 'Escape') {
          closeStaffView();
        } else if (e.key === 'ArrowLeft' && state.showStaff.imgIdx > 0) {
          resetStaffZoom();
          state.showStaff.imgIdx -= 1;
          renderStaffView();
        } else if (e.key === 'ArrowRight' && state.showStaff.imgIdx < state.showStaff.voucher.images.length - 1) {
          resetStaffZoom();
          state.showStaff.imgIdx += 1;
          renderStaffView();
        }
        return;
      }
      if (e.key === 'Escape') {
        if (state.mapOpen) closeMapDrawer();
        else if (state.walletOpen) closeWallet();
      }
    });

    // 監聽資料與狀態變化，即時更新左下角按鈕、票夾與路線圖內容
    if (typeof vm.$watch === 'function') {
      vm.$watch(() => vm.appState, (appState) => {
        if (appState !== 'TRIP') {
          closeMapFullscreen();
          closePdfPicker();
          closeMapDrawer();
          closeStaffView();
          closeWallet();
        }
        syncDockButton();
      }, { flush: 'post' });

      vm.$watch(() => vm.isEditor, () => {
        if (state.walletOpen) renderWallet();
        if (state.mapOpen) renderMapDrawer(false);
      }, { flush: 'post' });

      vm.$watch(
        () => [
          vm.tripData?.emergencyInfo,
          vm.tripData?.flights,
          vm.tripData?.flightPrivacy,
          vm.tripData?.accommodations,
          vm.tripData?.transports,
          vm.tripData?.itinerary,
          vm.tripData?.customVouchers
        ],
        () => {
          syncDockButton();
          if (state.walletOpen && !state.addingMode) renderWallet();
        },
        { deep: true, flush: 'post' }
      );

      vm.$watch(
        () => vm.tripData?.transitMaps,
        () => {
          if (state.mapOpen && !state.mapAddingMode) renderMapDrawer(false);
        },
        { deep: true, flush: 'post' }
      );
    }

    // 持續偵測 travel-plugin.js 工具列是否掛載完成，確保 100% 接管「🚆 動線」與「📋 速抄」位置
    syncDockButton();
    let dockChecks = 0;
    state.dockCheckTimer = setInterval(() => {
      dockChecks += 1;
      syncDockButton();
      if ((document.getElementById('svp-btn-wallet') && document.getElementById('svp-btn-map')) || dockChecks > 60) {
        clearInterval(state.dockCheckTimer);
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
