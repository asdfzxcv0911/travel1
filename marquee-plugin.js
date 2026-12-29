/**
 * ============================================================================
 * 智慧旅遊計畫 - 智慧自動播報跑馬燈獨立外掛 (marquee-plugin.js)
 * 架構：IIFE + Vue 3 Instance Safe Hooking + Non-Invasive Isolated DOM
 * 特點：完全不修改 index.html 與其他外掛，零二次輸入自動化身隨身領隊小秘書
 * 定案規格：📜 無縫橫向捲動跑馬燈 ＋ 🎨 依急迫度自動變色
 * 內含 7 大實戰功能：
 *   1. 🤖 免重複輸入自動掃描 6 大模組：依當下真實日期與時間自動播報最該注意的提醒
 *   2. ⏱️ 自訂「提早幾小時 / 幾分鐘」顯示：航班、預約重要站點、一般下一站皆可一鍵調門檻
 *   3. 🎨 依急迫度自動變色：登機/出發紅橘、報到琥珀、進店掃貨莓粉、一般暖黃、晚間預告深藍
 *   4. 📜 GPU 無縫橫向捲動 ＋ 防重設快取：只有提醒內容改變才更新，絕不中途跳回開頭閃爍
 *   5. ⚡ 點擊跑馬燈一鍵展開「進行中提醒總覽」並直接跳轉對應分頁或 Day N
 *   6. 📌 100% 向下相容原手動定時提醒（手動公告自動置頂優先）＋ 設定同步雲端
 *   7. 🙈 預覽／分享模式下沒提醒時自動隱藏不佔空間，編輯模式保留精薄待命條方便隨時設定
 * ============================================================================
 */
(() => {
  'use strict';

  // 防止重複載入
  if (window.__SMART_MARQUEE_PLUGIN_LOADED__) return;
  window.__SMART_MARQUEE_PLUGIN_LOADED__ = true;

  // ==========================================================================
  // 1. 預設智慧設定、急迫度配色與跨頁店家別名字典
  // ==========================================================================
  const DEFAULT_SMART_CONFIG = {
    enabled: true,             // 智慧自動播報總開關
    autoColor: true,           // 依急迫度自動變色（定案開啟）
    speed: 20,                 // 橫向捲動速度（秒/圈，數字越小越快）
    flightLeadHours: 3,        // 航班起飛提早幾小時提醒 (1 / 2 / 3 / 4)
    bookedLeadMins: 60,        // ⭐ 重要行程 / ✅ 已預定站點提早幾分鐘 (30 / 45 / 60 / 90 / 120)
    spotLeadMins: 30,          // 📍 一般下一站提早幾分鐘 (15 / 30 / 45 / 60)
    nightPreviewHour: 20,      // 🌙 晚間幾點後開始預告明日行程 (19 / 20 / 21 / 22)
    enablePreTrip: true,       // 出發前 1~7 天倒數 ＋ 未打包行李 ＋ 入境 QR
    enableFlight: true,        // 線上報到 (24~48h) ＋ 起飛登機倒數
    enableBooked: true,        // 已預定 / 重要行程（自動加上移動交通時間估算幾點出發）
    enableSpot: true,          // 一般行程下一站預告
    enableShopping: true,      // 正在逛某店家時自動比對【購物】未買清單
    enableHotel: true,         // 入住日 / 退房日提醒
    enableTransport: true,     // 租車取還 ＆ 新幹線/火車/客運/渡輪發車倒數
    enableNightPreview: true   // 晚間自動預告隔天 Day N 第一站
  };

  // 依急迫度自動變色調色盤（優先級數值越大越緊急）
  const LEVEL_THEMES = {
    urgent: {
      priority: 5,
      bg: 'linear-gradient(90deg, #dc2626 0%, #ea580c 100%)',
      text: '#ffffff',
      pillBg: 'rgba(255, 255, 255, 0.22)',
      pillText: '#fef08a',
      badgeBg: '#dc2626'
    },
    pink: {
      priority: 4,
      bg: 'linear-gradient(90deg, #be185d 0%, #db2777 100%)',
      text: '#ffffff',
      pillBg: 'rgba(255, 255, 255, 0.22)',
      pillText: '#fef08a',
      badgeBg: '#db2777'
    },
    warn: {
      priority: 3,
      bg: 'linear-gradient(90deg, #d97706 0%, #f59e0b 100%)',
      text: '#ffffff',
      pillBg: 'rgba(255, 255, 255, 0.24)',
      pillText: '#ffffff',
      badgeBg: '#d97706'
    },
    info: {
      priority: 2,
      bg: 'linear-gradient(90deg, #fef08a 0%, #fde047 100%)',
      text: '#854d0e',
      pillBg: 'rgba(133, 77, 14, 0.14)',
      pillText: '#713f12',
      badgeBg: '#ca8a04'
    },
    night: {
      priority: 1,
      bg: 'linear-gradient(90deg, #1e293b 0%, #312e81 100%)',
      text: '#f8fafc',
      pillBg: 'rgba(255, 255, 255, 0.16)',
      pillText: '#fde047',
      badgeBg: '#312e81'
    }
  };

  const STORE_ALIAS_GROUPS = [
    ['唐吉訶德', '唐吉軻德', '驚安殿堂', '驚安', 'donki', 'don quijote', 'ドンキ'],
    ['7-11', '7-eleven', '小七', 'セブンイレブン', 'セブン'],
    ['全家', 'familymart', 'ファミマ'],
    ['lawson', '羅森', 'ローソン'],
    ['松本清', 'matsukiyo', 'マツキヨ'],
    ['大國藥妝', '大國', 'daikoku', 'ダイコク'],
    ['bic camera', 'biccamera', 'ビックカメラ'],
    ['uniqlo', '優衣庫', 'ユニクロ'],
    ['muji', '無印良品', '無印'],
    ['機場免稅', '空港免稅', '免稅店', '機場'],
    ['藥妝', '藥局', '屈臣氏', '康是美', '寶雅']
  ];

  const state = {
    vm: null,
    activeModal: null,         // 'list' (進行中提醒總覽) | 'settings' (智慧與手動設定) | null
    settingsTab: 'smart',      // 'smart' | 'manual'
    cachedAlerts: [],
    lastBarSignature: '',
    tickTimer: null,
    microQueued: false,
    scrollLocked: false,
    savedScrollY: 0,
    bodyPrevOverflow: '',
    htmlPrevOverflow: '',
    toastTimer: null,
    nativeBarEl: null
  };

  let overlayRootEl = null;
  let toastEl = null;
  let modalHostEl = null;

  // ==========================================================================
  // 2. 日期時間解析與通用輔助函式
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

  function genId(prefix = 'mq_') {
    return prefix + Math.random().toString(36).slice(2, 11);
  }

  function parseYMD(dateStr) {
    if (!dateStr) return null;
    const m = String(dateStr).trim().match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return isNaN(d.getTime()) ? null : d;
  }

  function formatYMD(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function parseHHMM(timeStr) {
    if (!timeStr) return null;
    const m = String(timeStr).trim().match(/^(\d{1,2}):(\d{2})/);
    if (!m) return null;
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (isNaN(h) || isNaN(min) || h < 0 || h > 23 || min < 0 || min > 59) return null;
    return h * 60 + min;
  }

  function formatHHMM(totalMins) {
    const t = ((Math.round(totalMins) % 1440) + 1440) % 1440;
    const h = Math.floor(t / 60);
    const m = t % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  function formatDiffHuman(mins) {
    const m = Math.max(0, Math.round(mins));
    if (m <= 1) return '即將開始';
    if (m < 60) return `${m}分後`;
    const h = Math.floor(m / 60);
    const rm = m % 60;
    return rm > 0 ? `${h}小時${rm}分後` : `${h}小時後`;
  }

  function ensureMarqueeData() {
    const td = state.vm?.tripData;
    if (!td) return { bgColor: '#fef08a', textColor: '#854d0e', speed: 20, items: [], smartConfig: { ...DEFAULT_SMART_CONFIG } };
    if (!td.marquee || typeof td.marquee !== 'object') {
      td.marquee = { bgColor: '#fef08a', textColor: '#854d0e', speed: 20, items: [] };
    }
    if (!Array.isArray(td.marquee.items)) td.marquee.items = [];
    if (!td.marquee.smartConfig || typeof td.marquee.smartConfig !== 'object') {
      td.marquee.smartConfig = { ...DEFAULT_SMART_CONFIG };
    } else {
      Object.keys(DEFAULT_SMART_CONFIG).forEach(k => {
        if (td.marquee.smartConfig[k] === undefined) {
          td.marquee.smartConfig[k] = DEFAULT_SMART_CONFIG[k];
        }
      });
    }
    return td.marquee;
  }

  function getSmartConfig() {
    const raw = state.vm?.tripData?.marquee?.smartConfig;
    return { ...DEFAULT_SMART_CONFIG, ...(raw && typeof raw === 'object' ? raw : {}) };
  }

  function doesStoreMatchActivity(storeRaw, activityRaw) {
    const store = String(storeRaw || '').trim().toLowerCase();
    const act = String(activityRaw || '').trim().toLowerCase();
    if (!store || !act) return false;
    const tokens = store.split(/[\/／、,，|｜&＆+＋]+/).map(s => s.trim()).filter(s => s.length >= 2);
    for (const tk of tokens) {
      if (act.includes(tk)) return true;
    }
    for (const grp of STORE_ALIAS_GROUPS) {
      if (grp.some(a => store.includes(a)) && grp.some(a => act.includes(a))) return true;
    }
    return false;
  }

  // ==========================================================================
  // 3. 🤖 核心智慧自動播報引擎（讀取 6 大模組 ＋ 手動置頂，零二次工）
  // ==========================================================================
  function collectSmartAlerts(nowDate = new Date()) {
    const vm = state.vm;
    const t = vm?.tripData;
    if (!t || typeof t !== 'object') return [];

    const cfg = getSmartConfig();
    const alerts = [];
    const nowMs = nowDate.getTime();
    const todayDate = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
    const todayMs = todayDate.getTime();
    const todayStr = formatYMD(todayDate);
    const curMins = nowDate.getHours() * 60 + nowDate.getMinutes();
    const curHHMM = formatHHMM(curMins);

    try {
      // ----------------------------------------------------------------------
      // A. 📌 手動定時提醒（完整保留原功能，只要符合時段優先置頂！）
      // ----------------------------------------------------------------------
      const manualItems = Array.isArray(t.marquee?.items) ? t.marquee.items : [];
      manualItems.forEach((m, idx) => {
        if (!m || !m.enabled || !String(m.text || '').trim()) return;
        if (m.startDate && todayStr < m.startDate) return;
        if (m.endDate && todayStr > m.endDate) return;
        const sTime = m.startTime || '00:00';
        const eTime = m.endTime || '23:59';
        const inTime = sTime <= eTime
          ? (curHHMM >= sTime && curHHMM <= eTime)
          : (curHHMM >= sTime || curHHMM <= eTime);
        if (!inTime) return;

        alerts.push({
          id: `manual_${m.id || idx}`,
          level: 'urgent',
          tag: '置頂公告',
          icon: '📢',
          text: String(m.text).trim(),
          actionLabel: '手動提醒',
          jump: null
        });
      });

      if (!cfg.enabled) {
        state.cachedAlerts = alerts;
        return alerts;
      }

      const startObj = parseYMD(t.startDate);
      const endObj = parseYMD(t.endDate) || startObj;
      const daysUntilStart = startObj ? Math.round((startObj.getTime() - todayMs) / 86400000) : null;
      const isDuringTrip = Boolean(startObj && endObj && todayMs >= startObj.getTime() && todayMs <= endObj.getTime());
      const currentDayIdx = isDuringTrip ? Math.round((todayMs - startObj.getTime()) / 86400000) : -1;

      // ----------------------------------------------------------------------
      // B. ✈️ 航班模組：登機起飛倒數（提早 N 小時）＋ 24~48h 線上報到提醒
      // ----------------------------------------------------------------------
      if (cfg.enableFlight && Array.isArray(t.flights)) {
        const leadMins = Math.max(1, Number(cfg.flightLeadHours) || 3) * 60;
        t.flights.forEach((f, idx) => {
          if (!f) return;
          const dObj = parseYMD(f.depDate);
          const depM = parseHHMM(f.depTime);
          if (!dObj || depM === null) return;

          const depDateTime = new Date(dObj.getFullYear(), dObj.getMonth(), dObj.getDate(), Math.floor(depM / 60), depM % 60);
          const diffMins = Math.round((depDateTime.getTime() - nowMs) / 60000);
          const codeStr = String(f.bookingRef || '').trim().toUpperCase();
          const airlineShort = String(f.airline || '').split(' ')[0];
          const routeStr = `${(f.depCode || '---').toUpperCase()}➔${(f.arrCode || '---').toUpperCase()}`;
          const grpPrefix = f.groupName ? `[${f.groupName}] ` : '';

          if (diffMins >= -15 && diffMins <= leadMins) {
            alerts.push({
              id: `fl_urgent_${f.id || idx}`,
              level: 'urgent',
              tag: '登機倒數',
              icon: '🛫',
              text: `${grpPrefix}${airlineShort} ${codeStr || (f.bound || '航班')} ${diffMins <= 0 ? '即將起飛' : `將於 ${formatDiffHuman(diffMins)}`} (${f.depTime}) · ${routeStr}`,
              actionLabel: '看登機證',
              jump: () => { vm.currentView = '航班'; }
            });
          } else if (diffMins > leadMins && diffMins <= 48 * 60) {
            const whenLabel = diffMins <= 24 * 60 ? '即將開放/已開放' : '明日將開放';
            alerts.push({
              id: `fl_checkin_${f.id || idx}`,
              level: 'warn',
              tag: '線上報到',
              icon: '🌐',
              text: `${grpPrefix}${airlineShort} ${codeStr || (f.bound || '航班')} (${f.depDate} ${f.depTime}) ${whenLabel}線上報到，記得確認護照與行李！`,
              actionLabel: '去報到',
              jump: () => { vm.currentView = '航班'; }
            });
          }
        });
      }

      // ----------------------------------------------------------------------
      // C. 📅 出發前 1~7 天：倒數 ＋ 行李未打包提醒 ＋ 入境 QR 提醒
      // ----------------------------------------------------------------------
      if (cfg.enablePreTrip && daysUntilStart !== null && daysUntilStart >= 1 && daysUntilStart <= 7) {
        const luggageCats = Array.isArray(t.luggage) ? t.luggage : [];
        const uncheckedNames = [];
        luggageCats.forEach(c => {
          (c?.items || []).forEach(it => {
            if (it && !it.isChecked && it.name) uncheckedNames.push(it.name);
          });
        });

        if (uncheckedNames.length > 0) {
          const sample = uncheckedNames.slice(0, 2).join('、');
          alerts.push({
            id: 'pretrip_luggage',
            level: daysUntilStart <= 2 ? 'warn' : 'info',
            tag: `出發倒數${daysUntilStart}天`,
            icon: '🎒',
            text: `距離出發剩 ${daysUntilStart} 天！行李還有 ${uncheckedNames.length} 件未打包（${sample}${uncheckedNames.length > 2 ? '...' : ''}）`,
            actionLabel: '看行李',
            jump: () => { vm.currentView = '行李'; }
          });
        } else {
          alerts.push({
            id: 'pretrip_ready',
            level: 'info',
            tag: `出發倒數${daysUntilStart}天`,
            icon: '✈️',
            text: `距離「${t.tripName || '旅程'}」出發剩 ${daysUntilStart} 天，祝旅途愉快！`,
            actionLabel: '看行程',
            jump: () => { vm.currentView = '行程'; }
          });
        }

        // 出發前 3 天內提醒確認入境 QR Code
        const qrs = Array.isArray(t.emergencyInfo?.qrImages) ? t.emergencyInfo.qrImages.filter(Boolean) : [];
        if (daysUntilStart <= 3 && qrs.length === 0 && (!t.modules || t.modules.emergency !== false)) {
          alerts.push({
            id: 'pretrip_qr',
            level: 'info',
            tag: '入境準備',
            icon: '🛂',
            text: '別忘了先將入境／海關 QR Code 截圖存入「🛂 入境/緊急」或左下角「🎫 票夾」喔！',
            actionLabel: '去設定',
            jump: () => { vm.showEmergencyModal = true; }
          });
        }
      }

      // ----------------------------------------------------------------------
      // D. 🏨 住宿模組：今日退房（早上）＆ 今日入住（下午）自動提醒
      // ----------------------------------------------------------------------
      if (cfg.enableHotel && Array.isArray(t.accommodations)) {
        t.accommodations.forEach((h, idx) => {
          if (!h || !h.dateRange) return;
          const parts = String(h.dateRange).split(/\s*(?:至|~|～|to)\s*/i).map(s => s.trim()).filter(Boolean);
          const dIn = parseYMD(parts[0]);
          const dOut = parseYMD(parts[1]);
          const hName = h.name || h.nameEn || '飯店';

          // 退房日早上（06:00 ~ 退房時間）
          if (dOut && formatYMD(dOut) === todayStr) {
            const coMin = parseHHMM(h.checkOutTime) || (11 * 60);
            if (curMins >= 360 && curMins <= coMin) {
              alerts.push({
                id: `hotel_out_${h.id || idx}`,
                level: (coMin - curMins) <= 90 ? 'warn' : 'info',
                tag: '今日退房',
                icon: '🧳',
                text: `今日 ${h.checkOutTime || '11:00'} 前退房（${hName}），出門前記得檢查護照、充電器與房卡！`,
                actionLabel: '看住宿',
                jump: () => { vm.currentView = '住宿'; }
              });
            }
          }

          // 入住日（11:00 ~ 19:00）
          if (dIn && formatYMD(dIn) === todayStr) {
            const ciMin = parseHHMM(h.checkInTime) || (15 * 60);
            if (curMins >= Math.max(660, ciMin - 120) && curMins <= ciMin + 180) {
              alerts.push({
                id: `hotel_in_${h.id || idx}`,
                level: 'info',
                tag: '今日入住',
                icon: '🏨',
                text: `今日 ${h.checkInTime || '15:00'} 後辦理入住：${hName}${h.bookingRef ? `（代號 ${h.bookingRef}）` : ''}`,
                actionLabel: '看憑證',
                jump: () => { vm.currentView = '住宿'; }
              });
            }
          }
        });
      }

      // ----------------------------------------------------------------------
      // D2. 🚗 交通與租車模組：租車取還倒數（提醒加油）＆ 車票發車倒數
      // ----------------------------------------------------------------------
      if (cfg.enableTransport && Array.isArray(t.transports)) {
        const transLead = Math.max(30, Number(cfg.bookedLeadMins) || 60);
        t.transports.forEach((tr, idx) => {
          if (!tr) return;
          const refTxt = tr.bookingRef ? ` · 代號 ${tr.bookingRef}` : '';

          if (tr.type === '🚗 租車') {
            const comp = String(tr.rentalCompany || tr.name || '租車').trim();
            const pickDate = parseYMD(tr.depDate);
            const pickM = parseHHMM(tr.depTime);
            if (pickDate && pickM !== null) {
              const dt = new Date(pickDate.getFullYear(), pickDate.getMonth(), pickDate.getDate(), Math.floor(pickM / 60), pickM % 60);
              const diff = Math.round((dt.getTime() - nowMs) / 60000);
              if (diff >= -15 && diff <= transLead) {
                alerts.push({
                  id: `tr_pick_${tr.id || idx}`,
                  level: diff <= 25 ? 'urgent' : 'warn',
                  tag: '取車提醒',
                  icon: '🚗',
                  text: `${diff <= 0 ? '即將取車' : formatDiffHuman(diff)}：${comp}（${tr.depTime}${tr.branchName ? ` · ${tr.branchName}` : ''}${refTxt}），記得備妥駕照與譯本！`,
                  actionLabel: '看憑證',
                  jump: () => { vm.currentView = '交通'; }
                });
              }
            }

            const dropDate = parseYMD(tr.arrDate);
            const dropM = parseHHMM(tr.arrTime);
            if (dropDate && dropM !== null) {
              const dt = new Date(dropDate.getFullYear(), dropDate.getMonth(), dropDate.getDate(), Math.floor(dropM / 60), dropM % 60);
              const diff = Math.round((dt.getTime() - nowMs) / 60000);
              if (diff >= -15 && diff <= transLead + 30) {
                alerts.push({
                  id: `tr_drop_${tr.id || idx}`,
                  level: diff <= 30 ? 'urgent' : 'warn',
                  tag: '還車提醒',
                  icon: '⛽',
                  text: `${diff <= 0 ? '即將還車' : formatDiffHuman(diff)}：${comp}（${tr.arrTime} 前還車${tr.arrLoc ? ` · ${tr.arrLoc}` : ''}），別忘了先加滿油並檢查車內物品！`,
                  actionLabel: '看憑證',
                  jump: () => { vm.currentView = '交通'; }
                });
              }
            }
          } else {
            const rawDate = tr.depDate || (tr.dateRange ? String(tr.dateRange).split(/\s*(?:至|~|～|to)\s*/i)[0] : '');
            const dObj = parseYMD(rawDate);
            const depM = parseHHMM(tr.depTime);
            if (dObj && depM !== null) {
              const dt = new Date(dObj.getFullYear(), dObj.getMonth(), dObj.getDate(), Math.floor(depM / 60), depM % 60);
              const diff = Math.round((dt.getTime() - nowMs) / 60000);
              if (diff >= -10 && diff <= transLead) {
                const icon = tr.type ? tr.type.split(' ')[0] : '🚄';
                const route = (tr.depLoc && tr.arrLoc) ? ` (${tr.depLoc}➔${tr.arrLoc})` : '';
                const seat = tr.orderNo ? ` · 座位 ${tr.orderNo}` : '';
                alerts.push({
                  id: `tr_dep_${tr.id || idx}`,
                  level: diff <= 20 ? 'urgent' : 'warn',
                  tag: '發車倒數',
                  icon,
                  text: `${diff <= 0 ? '即將發車' : formatDiffHuman(diff)}：${tr.name || '交通車次'} ${tr.depTime}${route}${seat}${refTxt}`,
                  actionLabel: '看車票',
                  jump: () => { vm.currentView = '交通'; }
                });
              }
            }
          }
        });
      }

      // ----------------------------------------------------------------------
      // E. 📍 旅程進行中：當日下一站（已預定/重要/一般）＋ 🛍️ 正在逛街防漏買
      // ----------------------------------------------------------------------
      if (isDuringTrip && Array.isArray(t.itinerary) && t.itinerary[currentDayIdx]) {
        const day = t.itinerary[currentDayIdx];
        const items = Array.isArray(day.items) ? day.items : [];
        const transits = Array.isArray(day.transit) ? day.transit : [];

        items.forEach((item, iIdx) => {
          if (!item || !item.activity) return;
          const sMin = parseHHMM(item.startTime);
          const eMin = parseHHMM(item.endTime) ?? (sMin !== null ? sMin + Math.max(30, Number(item.stay) || 60) : null);
          if (sMin === null) return;

          const diffToStart = sMin - curMins;
          const isBookedOrImp = Boolean(item.isImportant || (item.bookedInfo && item.bookedInfo !== false));

          // 1. 即將開始的下一站（重要/已預定 vs 一般站）
          if (diffToStart > 0) {
            const prevTransit = iIdx > 0 ? transits[iIdx - 1] : null;
            const trDur = Math.max(0, parseInt(prevTransit?.duration, 10) || 0);
            const trLabel = prevTransit ? (prevTransit.method === '自訂' ? (prevTransit.customMethod || '移動') : (prevTransit.method || '移動')) : '';
            const leaveAt = trDur > 0 ? formatHHMM(sMin - trDur) : '';

            if (isBookedOrImp && cfg.enableBooked && diffToStart <= Math.max(15, Number(cfg.bookedLeadMins) || 60)) {
              const bookedTxt = (item.bookedInfo && item.bookedInfo !== false) ? ` · ✅ ${item.bookedInfo}` : '';
              const leaveTxt = trDur > 0 ? ` · ${trLabel}需 ${trDur} 分，建議 ${leaveAt} 出發` : '';
              alerts.push({
                id: `spot_imp_${currentDayIdx}_${iIdx}`,
                level: diffToStart <= Math.max(20, trDur + 10) ? 'urgent' : 'warn',
                tag: item.bookedInfo ? '預約將至' : '重要行程',
                icon: item.category && item.category !== '🔵' ? item.category : '⭐',
                text: `${formatDiffHuman(diffToStart)}：${item.activity} (${item.startTime})${bookedTxt}${leaveTxt}`,
                actionLabel: `Day ${currentDayIdx + 1}`,
                jump: () => {
                  vm.currentView = '行程';
                  vm.activeDayTab = currentDayIdx;
                }
              });
            } else if (!isBookedOrImp && cfg.enableSpot && diffToStart <= Math.max(10, Number(cfg.spotLeadMins) || 30)) {
              const leaveTxt = trDur > 0 ? `（${trLabel}約 ${trDur} 分）` : '';
              alerts.push({
                id: `spot_next_${currentDayIdx}_${iIdx}`,
                level: 'info',
                tag: '下一站',
                icon: item.category && item.category !== '🔵' ? item.category : '📍',
                text: `${formatDiffHuman(diffToStart)}：${item.activity} (${item.startTime})${leaveTxt}`,
                actionLabel: `Day ${currentDayIdx + 1}`,
                jump: () => {
                  vm.currentView = '行程';
                  vm.activeDayTab = currentDayIdx;
                }
              });
            }
          }

          // 2. 🛍️ 正在進行中的站點 ➔ 自動連動【購物】未勾選必買清單！
          if (cfg.enableShopping && eMin !== null && curMins >= sMin - 10 && curMins <= eMin) {
            const shopList = Array.isArray(t.shoppingList) ? t.shoppingList : [];
            const matchedUnchecked = shopList.filter(
              sh => sh && !sh.isChecked && sh.store && doesStoreMatchActivity(sh.store, item.activity)
            );
            if (matchedUnchecked.length > 0) {
              const sampleNames = matchedUnchecked.slice(0, 2).map(x => `${x.name || '商品'}${x.qty > 1 ? `×${x.qty}` : ''}`).join('、');
              alerts.push({
                id: `shop_live_${currentDayIdx}_${iIdx}`,
                level: 'pink',
                tag: '掃貨提醒',
                icon: '🛍️',
                text: `正在「${item.activity}」：還有 ${matchedUnchecked.length} 樣必買未勾選（${sampleNames}${matchedUnchecked.length > 2 ? '...' : ''}）！`,
                actionLabel: '看購物',
                jump: () => { vm.currentView = '購物'; }
              });
            }
          }
        });
      }

      // ----------------------------------------------------------------------
      // F. 🌙 晚間（預設 20:00 後）：自動預告隔天 Day N 第一站 ＋ 隔天退房提醒
      // ----------------------------------------------------------------------
      const nightHour = Math.min(23, Math.max(18, Number(cfg.nightPreviewHour) || 20));
      if (cfg.enableNightPreview && nowDate.getHours() >= nightHour && startObj && Array.isArray(t.itinerary)) {
        const tomorrowDate = new Date(todayMs + 86400000);
        const tomorrowStr = formatYMD(tomorrowDate);
        const tomorrowDayIdx = Math.round((tomorrowDate.getTime() - startObj.getTime()) / 86400000);

        if (tomorrowDayIdx >= 0 && tomorrowDayIdx < t.itinerary.length) {
          const nextDay = t.itinerary[tomorrowDayIdx];
          const firstItem = Array.isArray(nextDay?.items) ? nextDay.items.find(i => i && i.activity) : null;
          if (firstItem) {
            const bookedHint = (firstItem.bookedInfo && firstItem.bookedInfo !== false) ? `（✅ ${firstItem.bookedInfo}）` : '';
            alerts.push({
              id: `night_nextday_${tomorrowDayIdx}`,
              level: 'night',
              tag: `明日 Day ${tomorrowDayIdx + 1}`,
              icon: '🌙',
              text: `明日預告：${firstItem.startTime || '早上'} 出發 ➔ ${firstItem.activity}${bookedHint}，早點休息！`,
              actionLabel: `看Day${tomorrowDayIdx + 1}`,
              jump: () => {
                vm.currentView = '行程';
                vm.activeDayTab = tomorrowDayIdx;
              }
            });
          }

          // 若明天早上是退房日，貼心提醒今晚先收行李
          if (cfg.enableHotel && Array.isArray(t.accommodations)) {
            t.accommodations.forEach((h, hIdx) => {
              if (!h || !h.dateRange) return;
              const parts = String(h.dateRange).split(/\s*(?:至|~|～|to)\s*/i).map(s => s.trim()).filter(Boolean);
              const dOut = parseYMD(parts[1]);
              if (dOut && formatYMD(dOut) === tomorrowStr) {
                alerts.push({
                  id: `night_checkout_${h.id || hIdx}`,
                  level: 'night',
                  tag: '明日退房',
                  icon: '🏨',
                  text: `明日 ${h.checkOutTime || '11:00'} 前退房（${h.name || '飯店'}），今晚可以先整理行李與充電器！`,
                  actionLabel: '看住宿',
                  jump: () => { vm.currentView = '住宿'; }
                });
              }
            });
          }
        }
      }
    } catch (err) {
      console.error('[marquee-plugin] collectSmartAlerts error:', err);
    }

    // 依急迫程度由高到低排序（緊急紅橘 ➔ 逛街莓粉 ➔ 琥珀提醒 ➔ 一般暖黃 ➔ 夜間深藍）
    alerts.sort((a, b) => {
      const pa = LEVEL_THEMES[a.level]?.priority || 0;
      const pb = LEVEL_THEMES[b.level]?.priority || 0;
      return pb - pa;
    });

    state.cachedAlerts = alerts;
    return alerts;
  }

  // ==========================================================================
  // 4. 獨立樣式注入（#smp-marquee-bar 與 #smp-overlay-root 專屬命名空間）
  // ==========================================================================
  function injectStyles() {
    if (document.getElementById('smp-plugin-styles')) return;
    const style = document.createElement('style');
    style.id = 'smp-plugin-styles';
    style.textContent = `
      [data-smp-hidden="1"] {
        display: none !important;
      }

      #smp-marquee-bar, #smp-marquee-bar *,
      #smp-overlay-root, #smp-overlay-root * {
        box-sizing: border-box;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang TC", "Microsoft JhengHei", sans-serif;
        -webkit-tap-highlight-color: transparent;
      }

      /* 📜 橫向捲動智慧跑馬燈主橫條（精瘦緊湊高度：手機 28px / 桌機 30px） */
      #smp-marquee-bar {
        width: 100%;
        position: relative;
        overflow: hidden;
        border-bottom: 1px solid rgba(15, 23, 42, 0.12);
        transition: background 0.3s ease;
      }
      .smp-bar-inner {
        width: 100%;
        height: 28px;
        display: flex;
        align-items: center;
        gap: 5px;
        padding-right: 6px;
      }
      @media (min-width: 768px) {
        .smp-bar-inner { height: 30px; }
      }
      .smp-viewport {
        flex: 1;
        min-width: 0;
        height: 100%;
        overflow: hidden;
        padding: 0;
        margin: 0;
        cursor: pointer;
        border: none;
        background: transparent;
        text-align: left;
        color: inherit;
        display: flex;
        align-items: center;
      }

      /* GPU 加速無縫橫向捲動（滑鼠移入暫停方便閱讀） */
      @keyframes smpMarqueeScroll {
        0% { transform: translate3d(0%, 0, 0); }
        100% { transform: translate3d(-50%, 0, 0); }
      }
      .smp-track {
        display: inline-flex;
        align-items: center;
        white-space: nowrap;
        will-change: transform;
        animation-name: smpMarqueeScroll;
        animation-timing-function: linear;
        animation-iteration-count: infinite;
      }
      .smp-track:hover {
        animation-play-state: paused;
      }
      .smp-seg {
        display: inline-flex;
        align-items: center;
        gap: 16px;
        padding-right: 32px;
        font-size: 12px;
        font-weight: 900;
        line-height: 1;
        letter-spacing: 0.2px;
      }
      .smp-item-inline {
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }
      .smp-tag-pill {
        padding: 1.5px 6px;
        border-radius: 5px;
        font-size: 10px;
        font-weight: 900;
        line-height: 1.15;
        white-space: nowrap;
      }
      .smp-sep-dot {
        opacity: 0.55;
        font-size: 10.5px;
      }

      .smp-bar-acts {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
        z-index: 2;
      }
      .smp-bar-btn {
        height: 20px;
        padding: 0 7px;
        border: none;
        border-radius: 6px;
        font-size: 10.5px;
        font-weight: 900;
        line-height: 1;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 3px;
        white-space: nowrap;
        transition: filter 0.14s ease;
      }
      .smp-bar-btn:hover { filter: brightness(1.1); }

      /* 編輯模式待命細條（僅 24px，方便隨時打開設定或手動插播） */
      .smp-idle-bar {
        width: 100%;
        height: 24px;
        background: #f8fafc;
        color: #64748b;
        padding: 0 10px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 10.5px;
        font-weight: 800;
      }
      .smp-idle-text {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        cursor: pointer;
      }
      .smp-idle-btn {
        height: 18px;
        border: 1px solid #cbd5e1;
        background: #ffffff;
        color: #334155;
        border-radius: 5px;
        padding: 0 7px;
        font-size: 10px;
        font-weight: 900;
        line-height: 1;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
        display: inline-flex;
        align-items: center;
      }
      .smp-idle-btn:hover { background: #f1f5f9; }

      /* ====================================================================
       * 彈窗樣式：進行中提醒總覽 / 智慧與手動設定（正中央彈出、鎖定背景）
       * ==================================================================== */
      .smp-backdrop {
        position: fixed;
        inset: 0;
        z-index: 760;
        background: rgba(15, 23, 42, 0.72);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 12px;
        overscroll-behavior: contain;
        touch-action: none;
      }
      @keyframes smpPop {
        from { opacity: 0; transform: scale(0.96); }
        to { opacity: 1; transform: scale(1); }
      }
      .smp-modal {
        width: 100%;
        max-width: 490px;
        max-height: 88vh;
        background: #ffffff;
        border-radius: 24px;
        overflow: hidden;
        box-shadow: 0 26px 64px rgba(15, 23, 42, 0.42);
        display: flex;
        flex-direction: column;
        animation: smpPop 0.18s ease-out forwards;
      }
      .smp-head {
        background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%);
        color: #ffffff;
        padding: 14px 16px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-shrink: 0;
      }
      .smp-head-title {
        margin: 0;
        font-size: 15.5px;
        font-weight: 900;
      }
      .smp-head-sub {
        font-size: 11px;
        font-weight: 700;
        color: #bae6fd;
        margin-top: 2px;
      }
      .smp-close {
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
      .smp-close:hover { background: rgba(255, 255, 255, 0.32); }

      /* 設定分頁切換 */
      .smp-tabs {
        display: flex;
        gap: 6px;
        padding: 8px 14px;
        background: #ffffff;
        border-bottom: 1px solid #e2e8f0;
        flex-shrink: 0;
      }
      .smp-tab {
        flex: 1;
        border: 1.5px solid #e2e8f0;
        background: #f8fafc;
        color: #475569;
        border-radius: 11px;
        padding: 7px 8px;
        font-size: 12px;
        font-weight: 900;
        cursor: pointer;
        transition: all 0.14s ease;
      }
      .smp-tab.smp-active {
        background: #0f172a;
        border-color: #0f172a;
        color: #ffffff;
      }

      .smp-body {
        padding: 13px 14px 16px;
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
      .smp-body > * { flex-shrink: 0; }

      .smp-card {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 16px;
        padding: 12px;
        display: flex;
        flex-direction: column;
        gap: 9px;
      }
      .smp-sec-title {
        font-size: 12px;
        font-weight: 900;
        color: #0f172a;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .smp-lead-lbl {
        font-size: 11.5px;
        font-weight: 800;
        color: #475569;
        margin-bottom: 5px;
      }
      .smp-pill-row {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
      }
      .smp-pill {
        border: 1.5px solid #e2e8f0;
        background: #f8fafc;
        color: #475569;
        border-radius: 999px;
        padding: 4px 10px;
        font-size: 11.5px;
        font-weight: 900;
        cursor: pointer;
        transition: all 0.14s ease;
      }
      .smp-pill.smp-on {
        background: #2563eb;
        border-color: #2563eb;
        color: #ffffff;
      }

      .smp-chk-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 6px;
      }
      .smp-chk-item {
        display: flex;
        align-items: center;
        gap: 6px;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 10px;
        padding: 7px 9px;
        font-size: 11.5px;
        font-weight: 800;
        color: #1e293b;
        cursor: pointer;
      }
      .smp-chk-item.smp-span2 { grid-column: span 2; }
      .smp-chk-item input {
        width: 15px;
        height: 15px;
        accent-color: #2563eb;
        flex-shrink: 0;
      }

      /* 提醒總覽卡片 */
      .smp-alert-card {
        width: 100%;
        text-align: left;
        background: #ffffff;
        border: 1.5px solid #e2e8f0;
        border-radius: 15px;
        padding: 11px 12px;
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 10px;
        cursor: pointer;
        transition: border-color 0.14s ease, box-shadow 0.14s ease;
      }
      .smp-alert-card:hover {
        border-color: #93c5fd;
        box-shadow: 0 4px 14px rgba(37, 99, 235, 0.08);
      }
      .smp-alert-tag {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        padding: 2px 8px;
        border-radius: 7px;
        font-size: 10.5px;
        font-weight: 900;
        margin-bottom: 4px;
      }
      .smp-alert-text {
        font-size: 13px;
        font-weight: 800;
        color: #0f172a;
        line-height: 1.42;
        word-break: break-word;
      }
      .smp-alert-go {
        background: #eff6ff;
        color: #1d4ed8;
        border: 1px solid #bfdbfe;
        border-radius: 9px;
        padding: 4px 8px;
        font-size: 11px;
        font-weight: 900;
        white-space: nowrap;
        flex-shrink: 0;
        align-self: center;
      }

      /* 手動定時提醒輸入框 */
      .smp-input {
        width: 100%;
        border: 1.5px solid #cbd5e1;
        border-radius: 10px;
        padding: 7px 9px;
        font-size: 12.5px;
        font-weight: 800;
        color: #0f172a;
        background: #ffffff;
        outline: none;
      }
      .smp-input:focus { border-color: #2563eb; }
      .smp-grid-2 {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 6px;
      }
      .smp-manual-card {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 14px;
        padding: 10px 11px;
        display: flex;
        flex-direction: column;
        gap: 7px;
      }
      .smp-btn-primary {
        border: none;
        background: linear-gradient(135deg, #2563eb, #1d4ed8);
        color: #ffffff;
        border-radius: 11px;
        padding: 8px 16px;
        font-size: 12.5px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
      }
      .smp-btn-ghost {
        border: 1.5px solid #cbd5e1;
        background: #ffffff;
        color: #475569;
        border-radius: 10px;
        padding: 5px 10px;
        font-size: 11.5px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
      }
      .smp-foot {
        padding: 11px 15px;
        background: #ffffff;
        border-top: 1px solid #e2e8f0;
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 8px;
        flex-shrink: 0;
      }

      /* 底部提示條 */
      .smp-toast {
        position: fixed;
        left: 50%;
        bottom: 72px;
        transform: translateX(-50%) translateY(16px);
        z-index: 965;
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
      .smp-toast.smp-show {
        opacity: 1;
        transform: translateX(-50%) translateY(0);
      }

      @media print {
        #smp-marquee-bar, #smp-overlay-root { display: none !important; }
      }
    `;
    document.head.appendChild(style);
  }

  // ==========================================================================
  // 5. 建立獨立浮層容器與捲動鎖定管理
  // ==========================================================================
  function ensureOverlayDom() {
    if (document.getElementById('smp-overlay-root')) return;
    overlayRootEl = document.createElement('div');
    overlayRootEl.id = 'smp-overlay-root';

    toastEl = document.createElement('div');
    toastEl.className = 'smp-toast';

    modalHostEl = document.createElement('div');
    modalHostEl.id = 'smp-modal-host';

    overlayRootEl.appendChild(toastEl);
    overlayRootEl.appendChild(modalHostEl);
    document.body.appendChild(overlayRootEl);

    modalHostEl.addEventListener('click', handleModalClick);
    modalHostEl.addEventListener('change', handleModalChange);
    modalHostEl.addEventListener('input', handleModalInput);
  }

  function showToast(msg) {
    if (!toastEl) return;
    if (state.toastTimer) clearTimeout(state.toastTimer);
    toastEl.textContent = msg;
    toastEl.classList.add('smp-show');
    state.toastTimer = setTimeout(() => {
      toastEl.classList.remove('smp-show');
    }, 2300);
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
    if (state.activeModal) return;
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
    if (modalHostEl) modalHostEl.innerHTML = '';
    unlockScroll();
  }

  // ==========================================================================
  // 6. 定位並隱藏原生跑馬燈橫條，原地掛載新版智慧橫向跑馬燈 #smp-marquee-bar
  // ==========================================================================
  function findStickyTopContainer() {
    const appEl = document.getElementById('app');
    if (!appEl) return null;
    return appEl.querySelector('.sticky.top-0');
  }

  function findNativeMarqueeEl(stickyEl) {
    if (!stickyEl) return null;
    const children = Array.from(stickyEl.children);
    for (const ch of children) {
      if (ch.id === 'smp-marquee-bar') continue;
      if (ch.querySelector('.marquee-track') || ch.querySelector('[title="跑馬燈設定"]')) {
        return ch;
      }
      if ((ch.textContent || '').includes('跑馬燈提醒')) {
        return ch;
      }
    }
    return null;
  }

  function cleanupMarqueeBar() {
    if (state.nativeBarEl && state.nativeBarEl.isConnected) {
      try { state.nativeBarEl.removeAttribute('data-smp-hidden'); } catch (e) {}
    }
    state.nativeBarEl = null;
    const bar = document.getElementById('smp-marquee-bar');
    if (bar) bar.remove();
    state.lastBarSignature = '';
  }

  function ensureMarqueeBar(stickyEl, nativeBarEl) {
    let bar = document.getElementById('smp-marquee-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'smp-marquee-bar';
      bar.addEventListener('click', handleBarClick);
      state.lastBarSignature = '';
    }
    if (nativeBarEl && nativeBarEl.parentElement === stickyEl) {
      if (bar.nextSibling !== nativeBarEl) {
        stickyEl.insertBefore(bar, nativeBarEl);
      }
    } else if (stickyEl) {
      // 若原生跑馬燈因無手動內容未渲染，改插入至頂部深色列（第一個子節點）正下方
      const headerWhiteBox = stickyEl.querySelector('.bg-white.shadow-sm');
      if (headerWhiteBox && bar.nextSibling !== headerWhiteBox) {
        stickyEl.insertBefore(bar, headerWhiteBox);
      } else if (!bar.parentElement) {
        stickyEl.appendChild(bar);
      }
    }
    return bar;
  }

  // ==========================================================================
  // 7. 渲染橫向捲動智慧跑馬燈（依急迫度自動變色 ＋ 內容無變化不重繪）
  // ==========================================================================
  function renderMarqueeBarNow(retryCount = 0) {
    const vm = state.vm;
    if (!vm || vm.appState !== 'TRIP') {
      cleanupMarqueeBar();
      return;
    }

    // 尊重「⚙️ 行程設定」裡的跑馬燈模組總開關
    const moduleOn = !vm.tripData?.modules || vm.tripData.modules.marquee !== false;
    if (!moduleOn) {
      cleanupMarqueeBar();
      return;
    }

    const stickyEl = findStickyTopContainer();
    if (!stickyEl) {
      if (retryCount < 20) {
        requestAnimationFrame(() => renderMarqueeBarNow(retryCount + 1));
      }
      return;
    }

    const nativeBarEl = findNativeMarqueeEl(stickyEl);
    if (nativeBarEl) {
      state.nativeBarEl = nativeBarEl;
      nativeBarEl.setAttribute('data-smp-hidden', '1');
    }

    const alerts = collectSmartAlerts(new Date());
    const cfg = getSmartConfig();
    const isEditor = Boolean(vm.isEditor);

    // 訪客／預覽模式若當下沒有任何需要提醒的事，100% 自動隱藏不佔版面！
    if (alerts.length === 0 && !isEditor) {
      const existingBar = document.getElementById('smp-marquee-bar');
      if (existingBar) existingBar.remove();
      state.lastBarSignature = 'HIDDEN';
      return;
    }

    const bar = ensureMarqueeBar(stickyEl, nativeBarEl);

    // 編輯模式下若目前時段沒有觸發提醒，顯示極薄 26px 淡雅待命條方便隨時設定或手動插播
    if (alerts.length === 0) {
      const idleSig = `IDLE|${cfg.enabled}|${cfg.flightLeadHours}|${cfg.bookedLeadMins}|${cfg.spotLeadMins}`;
      if (state.lastBarSignature === idleSig && bar.childElementCount > 0) return;
      state.lastBarSignature = idleSig;
      bar.style.background = '';
      bar.style.color = '';
      bar.innerHTML = `
        <div class="smp-idle-bar">
          <span class="smp-idle-text" data-act="open-settings">
            🤖 智慧跑馬燈待命中（${cfg.enabled ? `航班提前${cfg.flightLeadHours}h · 預約提前${cfg.bookedLeadMins}分 · 一般提前${cfg.spotLeadMins}分` : '自動播報已暫停'}）
          </span>
          <button type="button" class="smp-idle-btn" data-act="open-settings">⚙️ 設定</button>
        </div>
      `;
      return;
    }

    // 依最高急迫度（已排序第 0 則）決定整體橫向捲動條配色
    const topAlert = alerts[0];
    const theme = cfg.autoColor
      ? (LEVEL_THEMES[topAlert.level] || LEVEL_THEMES.info)
      : {
          bg: vm.tripData?.marquee?.bgColor || '#fef08a',
          text: vm.tripData?.marquee?.textColor || '#854d0e',
          pillBg: 'rgba(0, 0, 0, 0.12)',
          pillText: vm.tripData?.marquee?.textColor || '#854d0e'
        };

    const speedSec = Math.min(40, Math.max(8, Number(cfg.speed) || Number(vm.tripData?.marquee?.speed) || 20));
    const itemsSig = alerts.map(a => `${a.level}:${a.tag}:${a.text}`).join('|');
    const barSig = `LIVE|${theme.bg}|${theme.text}|${speedSec}|${isEditor}|${itemsSig}`;

    // 防閃爍關鍵：若文字與配色都沒變，絕不重寫 DOM（跑馬燈捲動絲滑不跳針！）
    if (state.lastBarSignature === barSig && bar.childElementCount > 0) return;
    state.lastBarSignature = barSig;

    const oneTrackContent = alerts.map((a, idx) => `
      <span class="smp-item-inline">
        <span class="smp-tag-pill" style="background:${theme.pillBg};color:${theme.pillText};">${a.icon} ${esc(a.tag)}</span>
        <span>${esc(a.text)}</span>
      </span>
      ${idx < alerts.length - 1 ? '<span class="smp-sep-dot">✦</span>' : ''}
    `).join('');

    bar.style.background = theme.bg;
    bar.style.color = theme.text;
    bar.innerHTML = `
      <div class="smp-bar-inner">
        <button type="button" class="smp-viewport" data-act="open-list" title="點擊查看完整提醒並一鍵跳轉">
          <div class="smp-track" style="animation-duration:${speedSec}s;">
            <span class="smp-seg">${oneTrackContent}</span>
            <span class="smp-seg">${oneTrackContent}</span>
          </div>
        </button>

        <div class="smp-bar-acts">
          <button type="button" class="smp-bar-btn" data-act="open-list"
                  style="background:${theme.pillBg};color:${theme.text};" title="查看全部提醒並快速跳轉">
            <span>📋</span><span>${alerts.length}</span>
          </button>
          ${isEditor ? `
            <button type="button" class="smp-bar-btn" data-act="open-settings"
                    style="background:${theme.pillBg};color:${theme.text};" title="智慧跑馬燈設定">
              ⚙️
            </button>
          ` : ''}
        </div>
      </div>
    `;
  }

  function scheduleRender(immediate = false) {
    if (immediate) {
      state.microQueued = false;
      renderMarqueeBarNow(0);
      return;
    }
    if (state.microQueued) return;
    state.microQueued = true;
    Promise.resolve().then(() => {
      state.microQueued = false;
      renderMarqueeBarNow(0);
    });
  }

  // ==========================================================================
  // 8. 彈窗 1：📋 目前進行中提醒總覽（點跑馬燈即展開，每則一鍵跳轉！）
  // ==========================================================================
  function openAlertsListModal() {
    const alerts = collectSmartAlerts(new Date());
    if (alerts.length === 0) {
      if (state.vm?.isEditor) openSettingsModal();
      return;
    }
    lockScroll();
    state.activeModal = 'list';
    renderModal();
  }

  // ==========================================================================
  // 9. 彈窗 2：⚙️ 智慧自動跑馬燈 ＆ 手動定時公告設定視窗
  // ==========================================================================
  function openSettingsModal(defaultTab = 'smart') {
    if (!state.vm?.isEditor) return;
    ensureMarqueeData();
    lockScroll();
    state.activeModal = 'settings';
    state.settingsTab = defaultTab;
    renderModal();
  }

  function renderModal() {
    if (!modalHostEl || !state.activeModal) {
      if (modalHostEl) modalHostEl.innerHTML = '';
      return;
    }
    const vm = state.vm;

    if (state.activeModal === 'list') {
      const alerts = state.cachedAlerts || [];
      modalHostEl.innerHTML = `
        <div class="smp-backdrop" data-act="close-bg">
          <div class="smp-modal" style="max-width:450px;">
            <div class="smp-head">
              <div>
                <h3 class="smp-head-title">📢 目前進行中的旅遊提醒 (${alerts.length})</h3>
                <div class="smp-head-sub">點擊任一則提醒可直接跳轉到對應分頁</div>
              </div>
              <button type="button" class="smp-close" data-act="close-modal">✕</button>
            </div>
            <div class="smp-body">
              ${alerts.map((a, idx) => {
                const th = LEVEL_THEMES[a.level] || LEVEL_THEMES.info;
                return `
                  <button type="button" class="smp-alert-card" data-act="jump-alert" data-idx="${idx}">
                    <div style="flex:1;min-width:0;">
                      <span class="smp-alert-tag" style="background:${th.bg};color:${th.text};">${a.icon} ${esc(a.tag)}</span>
                      <div class="smp-alert-text">${esc(a.text)}</div>
                    </div>
                    ${typeof a.jump === 'function' ? `<span class="smp-alert-go">${esc(a.actionLabel || '前往')} ➔</span>` : ''}
                  </button>
                `;
              }).join('')}
            </div>
            <div class="smp-foot" style="justify-content:space-between;">
              ${vm.isEditor ? `<button type="button" class="smp-btn-ghost" data-act="switch-to-settings">⚙️ 調整提早時間與設定</button>` : '<span></span>'}
              <button type="button" class="smp-btn-primary" data-act="close-modal">關閉</button>
            </div>
          </div>
        </div>
      `;
      return;
    }

    if (state.activeModal === 'settings') {
      const mq = ensureMarqueeData();
      const cfg = mq.smartConfig;
      const manualItems = Array.isArray(mq.items) ? mq.items : [];

      const renderLeadPills = (act, cur, options, unit) => `
        <div class="smp-pill-row">
          ${options.map(v => `
            <button type="button" class="smp-pill ${Number(cur) === v ? 'smp-on' : ''}" data-act="${act}" data-val="${v}">
              提早 ${v}${unit}
            </button>
          `).join('')}
        </div>
      `;

      let tabBodyHtml = '';
      if (state.settingsTab === 'smart') {
        tabBodyHtml = `
          <!-- 總開關與外觀速度 -->
          <div class="smp-card">
            <div class="smp-sec-title">
              <span>🤖 智慧自動播報（免二次輸入）</span>
              <label style="display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:900;color:#2563eb;cursor:pointer;">
                <input type="checkbox" data-scfg="enabled" ${cfg.enabled ? 'checked' : ''} style="width:16px;height:16px;accent-color:#2563eb;" />
                <span>${cfg.enabled ? '已啟用' : '已暫停'}</span>
              </label>
            </div>

            <div class="smp-chk-grid">
              <label class="smp-chk-item smp-span2" style="background:#eff6ff;border-color:#bfdbfe;color:#1e40af;">
                <input type="checkbox" data-scfg="autoColor" ${cfg.autoColor ? 'checked' : ''} />
                <span>🎨 依急迫度自動變色（紅橘緊急／莓粉掃貨／暖黃一般／深藍夜間）</span>
              </label>
            </div>

            <div>
              <div style="display:flex;justify-content:space-between;font-size:11.5px;font-weight:800;color:#475569;margin-bottom:4px;">
                <span>🏃 橫向捲動速度（秒數越少越快）</span>
                <span id="smp-speed-val" style="color:#2563eb;font-weight:900;">${cfg.speed} 秒/圈</span>
              </div>
              <input type="range" min="10" max="36" step="2" data-scfg-range="speed" value="${cfg.speed}" style="width:100%;accent-color:#2563eb;cursor:pointer;" />
            </div>
          </div>

          <!-- 提早多久顯示門檻 -->
          <div class="smp-card">
            <div class="smp-sec-title"><span>⏱️ 自訂「提早多久」顯示提醒</span></div>

            <div>
              <div class="smp-lead-lbl">🛫 航班起飛登機倒數（建議提早 3 小時）</div>
              ${renderLeadPills('set-flight-lead', cfg.flightLeadHours, [1, 2, 3, 4], '小時')}
            </div>

            <div style="border-top:1px solid #f1f5f9;padding-top:8px;">
              <div class="smp-lead-lbl">⭐ 重要行程 / ✅ 已預定站點（建議提早 60 分）</div>
              ${renderLeadPills('set-booked-lead', cfg.bookedLeadMins, [30, 45, 60, 90, 120], '分')}
            </div>

            <div style="border-top:1px solid #f1f5f9;padding-top:8px;">
              <div class="smp-lead-lbl">📍 一般行程下一站預告（建議提早 30 分）</div>
              ${renderLeadPills('set-spot-lead', cfg.spotLeadMins, [15, 30, 45, 60], '分')}
            </div>

            <div style="border-top:1px solid #f1f5f9;padding-top:8px;">
              <div class="smp-lead-lbl">🌙 晚間幾點開始預告明日行程</div>
              <div class="smp-pill-row">
                ${[19, 20, 21, 22].map(h => `
                  <button type="button" class="smp-pill ${Number(cfg.nightPreviewHour) === h ? 'smp-on' : ''}" data-act="set-night-hour" data-val="${h}">
                    ${h}:00 後
                  </button>
                `).join('')}
              </div>
            </div>
          </div>

          <!-- 自動偵測來源開關 -->
          <div class="smp-card">
            <div class="smp-sec-title"><span>📡 自動偵測的旅遊模組</span></div>
            <div class="smp-chk-grid">
              <label class="smp-chk-item"><input type="checkbox" data-scfg="enablePreTrip" ${cfg.enablePreTrip ? 'checked' : ''} /><span>🎒 出發前倒數/行李</span></label>
              <label class="smp-chk-item"><input type="checkbox" data-scfg="enableFlight" ${cfg.enableFlight ? 'checked' : ''} /><span>✈️ 報到與登機倒數</span></label>
              <label class="smp-chk-item"><input type="checkbox" data-scfg="enableBooked" ${cfg.enableBooked ? 'checked' : ''} /><span>⭐ 預約/重要站點</span></label>
              <label class="smp-chk-item"><input type="checkbox" data-scfg="enableSpot" ${cfg.enableSpot ? 'checked' : ''} /><span>📍 一般下一站</span></label>
              <label class="smp-chk-item"><input type="checkbox" data-scfg="enableShopping" ${cfg.enableShopping ? 'checked' : ''} /><span>🛍️ 逛街防漏買提醒</span></label>
              <label class="smp-chk-item"><input type="checkbox" data-scfg="enableHotel" ${cfg.enableHotel ? 'checked' : ''} /><span>🏨 入住與退房提醒</span></label>
              <label class="smp-chk-item"><input type="checkbox" data-scfg="enableTransport" ${cfg.enableTransport ? 'checked' : ''} /><span>🚗 租車取還/車票發車</span></label>
              <label class="smp-chk-item"><input type="checkbox" data-scfg="enableNightPreview" ${cfg.enableNightPreview ? 'checked' : ''} /><span>🌙 晚間明日預告</span></label>
            </div>
          </div>
        `;
      } else {
        // 📌 手動臨時置頂公告管理（100% 沿用 tripData.marquee.items）
        tabBodyHtml = `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <span style="font-size:12px;font-weight:800;color:#475569;">臨時特殊公告（符合時段將優先置頂播報）</span>
            <button type="button" class="smp-btn-primary" style="padding:6px 12px;font-size:11.5px;" data-act="add-manual">＋ 新增公告</button>
          </div>

          ${manualItems.length === 0 ? `
            <div class="smp-card" style="text-align:center;padding:22px 12px;color:#94a3b8;font-size:12px;font-weight:800;">
              目前沒有手動公告（平常交給「🤖 智慧自動播報」即可，有臨時集合改點再新增！）
            </div>
          ` : manualItems.map((m, idx) => `
            <div class="smp-manual-card">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:900;color:#334155;cursor:pointer;">
                  <input type="checkbox" data-m-chk="${idx}" ${m.enabled ? 'checked' : ''} style="width:15px;height:15px;accent-color:#2563eb;" />
                  <span>公告 #${idx + 1}</span>
                </label>
                <div style="display:flex;gap:5px;">
                  <button type="button" class="smp-btn-ghost" style="padding:2px 7px;font-size:10.5px;" data-act="m-today" data-idx="${idx}">設今天</button>
                  <button type="button" class="smp-btn-ghost" style="padding:2px 7px;font-size:10.5px;" data-act="m-trip" data-idx="${idx}">套整趟</button>
                  <button type="button" class="smp-btn-ghost" style="padding:2px 7px;font-size:10.5px;color:#dc2626;" data-act="del-manual" data-idx="${idx}">🗑</button>
                </div>
              </div>
              <input type="text" class="smp-input" data-m-field="text" data-idx="${idx}" value="${esc(m.text || '')}" placeholder="例：15:00 集合地點改在仙台站東口星巴克！" />
              <div class="smp-grid-2">
                <input type="date" class="smp-input" style="font-size:11.5px;padding:5px 7px;" data-m-field="startDate" data-idx="${idx}" value="${esc(m.startDate || '')}" title="開始日期（空白不限）" />
                <input type="date" class="smp-input" style="font-size:11.5px;padding:5px 7px;" data-m-field="endDate" data-idx="${idx}" value="${esc(m.endDate || '')}" title="結束日期（空白不限）" />
              </div>
              <div class="smp-grid-2">
                <input type="time" class="smp-input" style="font-size:11.5px;padding:5px 7px;text-align:center;" data-m-field="startTime" data-idx="${idx}" value="${esc(m.startTime || '00:00')}" />
                <input type="time" class="smp-input" style="font-size:11.5px;padding:5px 7px;text-align:center;" data-m-field="endTime" data-idx="${idx}" value="${esc(m.endTime || '23:59')}" />
              </div>
            </div>
          `).join('')}
        `;
      }

      modalHostEl.innerHTML = `
        <div class="smp-backdrop" data-act="close-bg">
          <div class="smp-modal">
            <div class="smp-head">
              <div>
                <h3 class="smp-head-title">📢 智慧自動跑馬燈設定</h3>
                <div class="smp-head-sub">📜 橫向捲動 · 🎨 依急迫度自動變色 · 設定自動存雲端</div>
              </div>
              <button type="button" class="smp-close" data-act="close-modal">✕</button>
            </div>

            <div class="smp-tabs">
              <button type="button" class="smp-tab ${state.settingsTab === 'smart' ? 'smp-active' : ''}" data-act="tab" data-val="smart">🤖 智慧自動播報</button>
              <button type="button" class="smp-tab ${state.settingsTab === 'manual' ? 'smp-active' : ''}" data-act="tab" data-val="manual">📌 手動置頂公告 (${manualItems.length})</button>
            </div>

            <div class="smp-body">${tabBodyHtml}</div>

            <div class="smp-foot">
              <button type="button" class="smp-btn-primary" data-act="close-modal">✅ 完成儲存</button>
            </div>
          </div>
        </div>
      `;
    }
  }

  // ==========================================================================
  // 10. 互動事件處理器
  // ==========================================================================
  function handleBarClick(e) {
    const el = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
    if (!el) return;
    const act = el.getAttribute('data-act');
    if (act === 'open-settings') {
      openSettingsModal('smart');
    } else if (act === 'open-list') {
      openAlertsListModal();
    }
  }

  function handleModalInput(e) {
    const t = e.target;
    if (!t || !state.vm?.isEditor) return;
    const mq = ensureMarqueeData();

    if (t.hasAttribute('data-scfg-range')) {
      const key = t.getAttribute('data-scfg-range');
      mq.smartConfig[key] = Number(t.value) || 20;
      mq.speed = mq.smartConfig[key];
      const lbl = document.getElementById('smp-speed-val');
      if (lbl) lbl.textContent = `${mq.smartConfig[key]} 秒/圈`;
      scheduleRender(true);
      return;
    }

    if (t.hasAttribute('data-m-field')) {
      const idx = Number(t.getAttribute('data-idx'));
      const field = t.getAttribute('data-m-field');
      if (mq.items[idx]) {
        mq.items[idx][field] = t.value;
        scheduleRender(false);
      }
    }
  }

  function handleModalChange(e) {
    const t = e.target;
    if (!t || !state.vm?.isEditor) return;
    const mq = ensureMarqueeData();

    if (t.hasAttribute('data-scfg')) {
      const key = t.getAttribute('data-scfg');
      mq.smartConfig[key] = t.checked;
      renderModal();
      scheduleRender(true);
      return;
    }

    if (t.hasAttribute('data-m-chk')) {
      const idx = Number(t.getAttribute('data-m-chk'));
      if (mq.items[idx]) {
        mq.items[idx].enabled = t.checked;
        scheduleRender(true);
      }
    }
  }

  function handleModalClick(e) {
    const vm = state.vm;
    if (!vm) return;

    if (e.target && e.target.getAttribute && e.target.getAttribute('data-act') === 'close-bg') {
      // 方案 2 防呆：跑馬燈設定與手動公告編輯表單禁止點擊黑背景誤關
      if (state.activeModal === 'settings') return;
      closeModal();
      return;
    }
    const el = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!el) return;
    const act = el.getAttribute('data-act');
    if (act === 'close-bg') return;

    if (act === 'close-modal') {
      closeModal();
      scheduleRender(true);
    } else if (act === 'switch-to-settings') {
      state.activeModal = 'settings';
      state.settingsTab = 'smart';
      renderModal();
    } else if (act === 'jump-alert') {
      const idx = Number(el.getAttribute('data-idx'));
      const hit = state.cachedAlerts[idx];
      closeModal();
      if (hit && typeof hit.jump === 'function') {
        hit.jump();
        showToast(`⚡ 已跳轉：${hit.tag}`);
      }
    } else if (act === 'tab') {
      state.settingsTab = el.getAttribute('data-val') || 'smart';
      renderModal();
    } else if (vm.isEditor) {
      const mq = ensureMarqueeData();
      if (act === 'set-flight-lead') {
        mq.smartConfig.flightLeadHours = Number(el.getAttribute('data-val')) || 3;
        renderModal();
        scheduleRender(true);
      } else if (act === 'set-booked-lead') {
        mq.smartConfig.bookedLeadMins = Number(el.getAttribute('data-val')) || 60;
        renderModal();
        scheduleRender(true);
      } else if (act === 'set-spot-lead') {
        mq.smartConfig.spotLeadMins = Number(el.getAttribute('data-val')) || 30;
        renderModal();
        scheduleRender(true);
      } else if (act === 'set-night-hour') {
        mq.smartConfig.nightPreviewHour = Number(el.getAttribute('data-val')) || 20;
        renderModal();
        scheduleRender(true);
      } else if (act === 'add-manual') {
        mq.items.unshift({
          id: genId('m_'),
          text: '',
          enabled: true,
          startDate: vm.tripData.startDate || '',
          endDate: vm.tripData.endDate || '',
          startTime: '00:00',
          endTime: '23:59'
        });
        renderModal();
        scheduleRender(true);
      } else if (act === 'del-manual') {
        const idx = Number(el.getAttribute('data-idx'));
        if (!isNaN(idx)) {
          mq.items.splice(idx, 1);
          renderModal();
          scheduleRender(true);
        }
      } else if (act === 'm-today') {
        const idx = Number(el.getAttribute('data-idx'));
        const today = formatYMD(new Date());
        if (mq.items[idx]) {
          mq.items[idx].startDate = today;
          mq.items[idx].endDate = today;
          renderModal();
          scheduleRender(true);
        }
      } else if (act === 'm-trip') {
        const idx = Number(el.getAttribute('data-idx'));
        if (mq.items[idx]) {
          mq.items[idx].startDate = vm.tripData.startDate || '';
          mq.items[idx].endDate = vm.tripData.endDate || '';
          renderModal();
          scheduleRender(true);
        }
      }
    }
  }

  // ==========================================================================
  // 11. 安全啟動器：掛載 Vue 3 監聽、攔截原跑馬燈設定並每 30 秒自動巡檢時間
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
      if (p && 'tripData' in p && 'appState' in p && 'showMarqueeModal' in p) return p;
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
      // 若從任何管道觸發原生 showMarqueeModal，無縫轉交新版智慧設定視窗
      vm.$watch(() => vm.showMarqueeModal, (val) => {
        if (val) {
          vm.showMarqueeModal = false;
          openSettingsModal('smart');
        }
      }, { flush: 'sync' });

      vm.$watch(() => vm.appState, (st) => {
        if (st !== 'TRIP') closeModal();
        scheduleRender(true);
      }, { flush: 'post' });

      vm.$watch(() => vm.isEditor, (editing) => {
        if (!editing && state.activeModal === 'settings') closeModal();
        scheduleRender(true);
      }, { flush: 'post' });

      vm.$watch(
        () => [
          vm.tripData?.modules?.marquee,
          vm.tripData?.startDate,
          vm.tripData?.endDate,
          vm.tripData?.marquee,
          vm.tripData?.itinerary,
          vm.tripData?.flights,
          vm.tripData?.accommodations,
          vm.tripData?.transports,
          vm.tripData?.luggage,
          vm.tripData?.shoppingList,
          vm.tripData?.emergencyInfo?.qrImages
        ],
        () => scheduleRender(false),
        { deep: true, flush: 'post' }
      );
    }

    // 每 30 秒巡檢一次真實時間（只有內容變動才更新，跑馬燈捲動絕不重跳）
    state.tickTimer = setInterval(() => {
      if (state.vm && state.vm.appState === 'TRIP') {
        renderMarqueeBarNow(0);
      }
    }, 30000);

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
