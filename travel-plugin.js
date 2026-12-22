/**
 * ============================================================================
 * 智慧旅遊計畫 - 非侵入式全能外掛套件 (travel-plugin.js)
 * 架構：IIFE + Vue 3 Instance Safe Hooking + Isolated DOM Injection
 * 特點：完全不修改 index.html 主程式，所有 UI 渲染於 #app 外部獨立節點，零衝突、可隨時熱插拔
 * 內含 8 大模組：
 *   1. ↩️ 上一步 / ↪️ 下一步 (Undo / Redo 歷史時光機，支援 Ctrl+Z / Ctrl+Y)
 *   2. 🛡️ 誤刪即時急救條 (偵測到任何項目減少時，底部跳出 6 秒快速復原提示)
 *   3. 🔍 全行程關鍵字搜尋 (搜遍行程/備忘錄/雨天備案/住宿/航班/交通/購物/行李/花費並一鍵跳轉)
 *   4. 💱 隨手匯率＆退稅計算機 (沿用系統即時匯率、支援免稅 10%/8%、折扣與多人分攤)
 *   5. 📋 重要資訊一鍵速抄卡 (彙整飯店中英文名/地址/電話、訂位代號、入境資訊，自動去重一鍵複製)
 *   6. ⬆️ 一鍵回頂部浮動按鈕 (自動避開右下角新增花費按鈕)
 *   7. 🚆 交通視覺全面升級 (時間軸可愛膠囊美化 ＋ 日系轉乘票卡 ＋ 整日電車路線動線圖)
 *   8. 📄 離線 PDF 手冊美學重排引擎 (自動隱藏所有網址、省略空欄位、電腦/平板/手機與 A4 列印全自適應)
 * ============================================================================
 */
(() => {
  'use strict';

  // 防止重複載入
  if (window.__SMART_TRAVEL_PLUGIN_LOADED__) return;
  window.__SMART_TRAVEL_PLUGIN_LOADED__ = true;

  // ==========================================================================
  // 1. 全域狀態管理（與主程式完全隔離）
  // ==========================================================================
  const MAX_HISTORY = 40;
  const state = {
    vm: null,
    lastTripId: null,
    history: [],
    historyIndex: -1,
    lastSnapshotStr: '',
    lastItemCount: null,
    isRestoring: false,
    snapshotTimer: null,
    toastTimer: null,
    activeModal: null, // 'search' | 'calc' | 'copy' | 'ticket' | 'route' | null
    searchQuery: '',
    searchCategory: 'ALL',
    calcCurrency: 'JPY',
    calcAmount: '',
    calcTaxMode: 'none', // 'none' | 'tax10' | 'tax8' | 'off10' | 'off20'
    calcSplit: 1,
    ticketDayIdx: 0,
    ticketSegIdx: 0,
    routeDayIdx: 0,
    bodyPrevOverflow: '',
    htmlPrevOverflow: ''
  };

  let rootEl = null;
  let dockEl = null;
  let topBtnEl = null;
  let toastEl = null;
  let modalHostEl = null;

  // ==========================================================================
  // 2. 基礎工具函式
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

  function cloneData(obj) {
    try {
      return JSON.parse(JSON.stringify(obj));
    } catch (e) {
      return null;
    }
  }

  function copyToClipboardText(text) {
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

  /**
   * 交通時間友善格式化 (例：95 -> 1小時35分)
   */
  function formatDurationCN(val) {
    const m = parseInt(val, 10);
    if (isNaN(m) || m <= 0) return '時間未設定';
    if (m < 60) return `${m}分鐘`;
    const h = Math.floor(m / 60);
    const rm = m % 60;
    return rm > 0 ? `${h}小時${rm}分` : `${h}小時`;
  }

  /**
   * 手機儀表板專用的緊湊時間格式（保證單行絕不跨行）
   */
  function formatDurationCompact(val) {
    const m = parseInt(val, 10);
    if (isNaN(m) || m <= 0) return '0分';
    if (m < 60) return `${m}分`;
    const h = Math.floor(m / 60);
    const rm = m % 60;
    return rm > 0 ? `${h}h ${rm}m` : `${h}小時`;
  }

  /**
   * 依交通方式取得日系主題配色與圖示
   */
  function getTransitTheme(method, customMethod) {
    const label = method === '自訂' ? ((customMethod || '').trim() || '自訂交通') : (method || '地鐵/捷運');
    switch (method) {
      case '走路':
        return {
          icon: '🚶', label,
          accent: '#10b981', soft: '#ecfdf5', border: '#a7f3d0', text: '#065f46',
          grad: 'linear-gradient(135deg, #10b981, #059669)', railStyle: 'dashed', mapsMode: 'walking'
        };
      case '地鐵/捷運':
        return {
          icon: '🚇', label,
          accent: '#2563eb', soft: '#eff6ff', border: '#bfdbfe', text: '#1e40af',
          grad: 'linear-gradient(135deg, #2563eb, #1d4ed8)', railStyle: 'solid', mapsMode: 'transit'
        };
      case '高鐵/新幹線':
        return {
          icon: '🚄', label,
          accent: '#7c3aed', soft: '#f5f3ff', border: '#ddd6fe', text: '#5b21b6',
          grad: 'linear-gradient(135deg, #7c3aed, #6d28d9)', railStyle: 'solid', mapsMode: 'transit'
        };
      case '台鐵/火車':
        return {
          icon: '🚂', label,
          accent: '#4f46e5', soft: '#eef2ff', border: '#c7d2fe', text: '#3730a3',
          grad: 'linear-gradient(135deg, #4f46e5, #4338ca)', railStyle: 'solid', mapsMode: 'transit'
        };
      case '公車/客運':
        return {
          icon: '🚌', label,
          accent: '#0d9488', soft: '#f0fdfa', border: '#99f6e4', text: '#115e59',
          grad: 'linear-gradient(135deg, #0d9488, #0f766e)', railStyle: 'solid', mapsMode: 'transit'
        };
      case '自駕':
        return {
          icon: '🚗', label,
          accent: '#ea580c', soft: '#fff7ed', border: '#fed7aa', text: '#9a3412',
          grad: 'linear-gradient(135deg, #f97316, #ea580c)', railStyle: 'solid', mapsMode: 'driving'
        };
      case '計程車':
        return {
          icon: '🚕', label,
          accent: '#d97706', soft: '#fffbeb', border: '#fde68a', text: '#92400e',
          grad: 'linear-gradient(135deg, #f59e0b, #b45309)', railStyle: 'solid', mapsMode: 'driving'
        };
      case '渡輪':
        return {
          icon: '🚢', label,
          accent: '#0284c7', soft: '#f0f9ff', border: '#bae6fd', text: '#075985',
          grad: 'linear-gradient(135deg, #0ea5e9, #0284c7)', railStyle: 'dashed', mapsMode: 'transit'
        };
      case '飛機':
        return {
          icon: '✈️', label,
          accent: '#0369a1', soft: '#f0f9ff', border: '#7dd3fc', text: '#0c4a6e',
          grad: 'linear-gradient(135deg, #0284c7, #1e3a8a)', railStyle: 'dashed', mapsMode: 'transit'
        };
      default:
        return {
          icon: '📍', label,
          accent: '#475569', soft: '#f8fafc', border: '#cbd5e1', text: '#1e293b',
          grad: 'linear-gradient(135deg, #475569, #334155)', railStyle: 'solid', mapsMode: 'transit'
        };
    }
  }

  /**
   * 組合原生 Google Maps 路線導航連結（另開原生 App / 分頁，絕不當機）
   */
  function buildMapsDirUrl(fromItem, toItem, method, destination) {
    const destPrefix = (destination || '').trim();
    const cleanName = (item) => {
      const act = (item?.activity || '').trim();
      if (!act) return destPrefix;
      return destPrefix && !act.includes(destPrefix) ? `${destPrefix} ${act}` : act;
    };
    const origin = cleanName(fromItem);
    const dest = cleanName(toItem);
    const theme = getTransitTheme(method);
    return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(dest)}&travelmode=${encodeURIComponent(theme.mapsMode)}`;
  }

  /**
   * PDF 專用網址清除器：徹底隱藏所有 http/https/www/短網址與殘留空白標籤
   */
  function stripUrls(str) {
    if (str === null || str === undefined) return '';
    let s = String(str);
    s = s.replace(/(?:https?:\/\/|www\.)[^\s<>"'）)】》」』，。；、]+/gi, '');
    s = s.replace(/\b(?:maps\.app\.goo\.gl|goo\.gl\/maps|g\.page|bit\.ly|tinyurl\.com|reurl\.cc)\/[^\s<>"'）)】》」』，。；、]+/gi, '');
    s = s.replace(/[（(\[【]\s*[）)\]】]/g, '');
    const lines = s.split(/\r?\n/).map(line => {
      let l = line.replace(/\s{2,}/g, ' ').trim();
      if (/^(?:google\s*maps?|maps?|url|link|web|官網|網站|網址|連結|地圖|導航|食記|參考|菜單|訂位|預約)?\s*[:：\-—–|｜•·,，。、]*$/i.test(l)) {
        return '';
      }
      l = l.replace(/(?:google\s*maps?|maps?|url|link|官網|網站|網址|連結|地圖|導航)\s*[:：]\s*$/i, '').trim();
      l = l.replace(/^[:：\-—–|｜,，、]+\s*/, '').replace(/\s*[\-—–|｜,，、]+$/, '').trim();
      return l;
    }).filter(Boolean);
    return lines.join('\n');
  }

  /**
   * 去除網址並安全轉為保留換行的 HTML
   */
  function nl2brClean(str) {
    const cleaned = stripUrls(str);
    if (!cleaned) return '';
    return esc(cleaned).replace(/\n/g, '<br>');
  }

  /**
   * PDF 常用會話離線備用字典
   */
  const PDF_PHRASES = {
    'ja-JP': {
      dining: [
        { zh: '不好意思，請問有中文或英文菜單嗎？', target: 'すみません、中国語か英語のメニューはありますか？', romaji: 'Sumimasen, chuugokugo ka eigo no menyuu wa arimasu ka?' },
        { zh: '我要點這個，請給我一份。', target: 'これを一つお願いします。', romaji: 'Kore wo hitotsu onegaishimasu.' },
        { zh: '請問這道菜有含牛肉嗎？', target: 'これに牛肉は入っていますか？', romaji: 'Kore ni gyuuniku wa haitte imasu ka?' },
        { zh: '請給我冰水，謝謝。', target: 'お水をいただけますか？', romaji: 'Omizu wo itadakemasu ka?' },
        { zh: '不好意思，我要結帳。', target: 'すみません、お会計をお願いします。', romaji: 'Sumimasen, okaikei wo onegaishimasu.' },
        { zh: '請問可以刷信用卡嗎？', target: 'クレジットカードは使えますか？', romaji: 'Kurejitto kaado wa tsukaemasu ka?' }
      ],
      shopping: [
        { zh: '請問這個多少錢？', target: 'これはいくらですか？', romaji: 'Kore wa ikura desu ka?' },
        { zh: '請問有新的庫存嗎？', target: '新しい在庫はありますか？', romaji: 'Atarashii zaiko wa arimasu ka?' },
        { zh: '請問這裡可以辦理退稅（免稅）嗎？', target: '免税（めんぜい）はできますか？', romaji: 'Menzei wa dekimasu ka?' },
        { zh: '請問這個可以試穿嗎？', target: '試着（しちゃく）してもいいですか？', romaji: 'Shichaku shitemo ii desu ka?' },
        { zh: '不用袋子，謝謝。', target: '袋は結構です。', romaji: 'Fukuro wa kekkou desu.' }
      ],
      transport: [
        { zh: '請問車站在哪裡？', target: '駅はどこですか？', romaji: 'Eki wa doko desu ka?' },
        { zh: '請載我到這個地址，謝謝。', target: 'この住所までお願いします。', romaji: 'Kono juusho made onegaishimasu.' },
        { zh: '請問這班車會到這個地方嗎？', target: 'この電車はここに行きますか？', romaji: 'Kono densha wa koko ni ikimasu ka?' },
        { zh: '我要在這裡下車。', target: 'ここで降ります。', romaji: 'Koko de orimasu.' }
      ],
      hotel: [
        { zh: '您好，我要辦理入住 (Check-in)。', target: 'チェックインをお願いします。', romaji: 'Chekku-in wo onegaishimasu.' },
        { zh: '請問可以先寄放行李嗎？', target: '荷物を預かってもらえますか？', romaji: 'Nimotsu wo azukatte moraemasu ka?' },
        { zh: '請問早餐是幾點開始？', target: '朝食は何時からですか？', romaji: 'Choushoku wa nanji kara desu ka?' },
        { zh: '我要辦理退房 (Check-out)。', target: 'チェックアウトをお願いします。', romaji: 'Chekku-auto wo onegaishimasu.' }
      ],
      emergency: [
        { zh: '不好意思，請問洗手間在哪裡？', target: 'すみません、お手洗いはどこですか？', romaji: 'Sumimasen, otearai wa doko desu ka?' },
        { zh: '請幫幫我！我遇到麻煩了。', target: '助けてください！困っています。', romaji: 'Tasukete kudasai! Komatte imasu.' },
        { zh: '我的護照弄丟了。', target: 'パスポートをなくしました。', romaji: 'Pasupooto wo nakushimashita.' },
        { zh: '我身體不舒服，需要去醫院。', target: '具合が悪いです。病院へ行きたいです。', romaji: 'Guai ga warui desu. Byouin e ikitai desu.' },
        { zh: '非常謝謝您的幫忙！', target: '本当にありがとうございます！', romaji: 'Hontou ni arigatou gozaimasu!' }
      ]
    },
    'ko-KR': {
      dining: [
        { zh: '不好意思，請問有中文或英文菜單嗎？', target: '저기요, 중국어 또는 영어 메뉴판 있나요?', romaji: 'Jeogiyo, jung-gugeo ttoneun yeongeo menyupan innayo?' },
        { zh: '我要點這個，請給我一份。', target: '이거 하나 주세요.', romaji: 'Igeo hana juseyo.' },
        { zh: '這個請不要做太辣。', target: '안 맵게 해주세요.', romaji: 'An maepge haejuseyo.' },
        { zh: '請給我水，謝謝。', target: '물 좀 주세요.', romaji: 'Mul jom juseyo.' },
        { zh: '不好意思，我要結帳。', target: '계산해 주세요.', romaji: 'Gyesanhae juseyo.' },
        { zh: '請問可以刷卡嗎？', target: '카드 결제 되나요?', romaji: 'Kadeu gyeolje doenayo?' }
      ],
      shopping: [
        { zh: '請問這個多少錢？', target: '이거 얼마예요?', romaji: 'Igeo eolmayeyo?' },
        { zh: '請問有新的商品嗎？', target: '새 상품 있나요?', romaji: 'Sae sangpum innayo?' },
        { zh: '請問可以現場退稅嗎？', target: '택스 리펀(세금 환급) 되나요?', romaji: 'Taekseu ripeon doenayo?' },
        { zh: '請問可以試穿嗎？', target: '입어 봐도 되나요?', romaji: 'Ibeo bwado doenayo?' },
        { zh: '不用袋子，謝謝。', target: '봉투는 필요 없어요.', romaji: 'Bongtuneun piryo eopseoyo.' }
      ],
      transport: [
        { zh: '請問地鐵站在哪裡？', target: '지하철역이 어디예요?', romaji: 'Jihacheol-yeogi eodiyeyo?' },
        { zh: '請載我到這個地址，謝謝。', target: '이 주소로 가 주세요.', romaji: 'I jusoro ga juseyo.' },
        { zh: '請在這裡讓我下車。', target: '여기서 내려 주세요.', romaji: 'Yeogiseo naeryeo juseyo.' }
      ],
      hotel: [
        { zh: '您好，我要辦理入住 (Check-in)。', target: '체크인 부탁합니다.', romaji: 'Chekeu-in butakamnida.' },
        { zh: '請問可以寄放行李嗎？', target: '짐 좀 맡아 주시겠어요?', romaji: 'Jim jom mata jusigesseoyo?' },
        { zh: '請問 Wi-Fi 密碼是什麼？', target: '와이파이 비밀번호가 뭐예요?', romaji: 'Waipai bimilbeonhoga mwoyeyo?' }
      ],
      emergency: [
        { zh: '請問洗手間在哪裡？', target: '화장실이 어디예요?', romaji: 'Hwajangsil-i eodiyeyo?' },
        { zh: '請幫幫我！', target: '도와주세요!', romaji: 'Dowajuseyo!' },
        { zh: '我的護照弄丟了。', target: '여권을 잃어버렸어요.', romaji: 'Yeogwoneul ireobeoryeosseoyo.' },
        { zh: '非常謝謝您！', target: '정말 감사합니다!', romaji: 'Jeongmal gamsahamnida!' }
      ]
    },
    'th-TH': {
      dining: [
        { zh: '請問有英文或圖片菜單嗎？', target: 'มีเมนูภาษาอังกฤษไหมครับ/ค่ะ', romaji: 'Mee menu pha-sa ang-krit mai khrap/kha?' },
        { zh: '我要點這個。', target: 'เอาอันนี้ครับ/ค่ะ', romaji: 'Ao an-nee khrap/kha.' },
        { zh: '請不要加辣。', target: 'ไม่เผ็ดนะครับ/ค่ะ', romaji: 'Mai phet na khrap/kha.' },
        { zh: '我要結帳，謝謝。', target: 'เก็บเงินด้วยครับ/ค่ะ', romaji: 'Kep ngoen duai khrap/kha.' }
      ],
      shopping: [
        { zh: '請問這個多少錢？', target: 'อันนี้เท่าไหร่ครับ/ค่ะ', romaji: 'An-nee thao-rai khrap/kha?' },
        { zh: '可以算便宜一點嗎？', target: 'ลดหน่อยได้ไหมครับ/ค่ะ', romaji: 'Lot noi dai mai khrap/kha?' },
        { zh: '請問可以退稅嗎 (VAT Refund)？', target: 'ขอคืนภาษีได้ไหมครับ/ค่ะ', romaji: 'Kho khuen pha-see dai mai khrap/kha?' }
      ],
      transport: [
        { zh: '請載我到這個地方。', target: 'ไปที่นี่ครับ/ค่ะ', romaji: 'Pai thee-nee khrap/kha.' },
        { zh: '請跳錶計費 (By Meter)。', target: 'กดมิเตอร์นะครับ/ค่ะ', romaji: 'Kot mi-toe na khrap/kha.' },
        { zh: '請在這裡停車。', target: 'จอดตรงนี้ครับ/ค่ะ', romaji: 'Chot trong-nee khrap/kha.' }
      ],
      hotel: [
        { zh: '我要辦理入住 Check-in。', target: 'มาเช็คอินครับ/ค่ะ', romaji: 'Ma check-in khrap/kha.' },
        { zh: '請問可以寄放行李嗎？', target: 'ฝากกระเป๋าได้ไหมครับ/ค่ะ', romaji: 'Fak kra-pao dai mai khrap/kha?' }
      ],
      emergency: [
        { zh: '請問洗手間在哪裡？', target: 'ห้องน้ำอยู่ที่ไหนครับ/ค่ะ', romaji: 'Hong-nam yoo thee-nai khrap/kha?' },
        { zh: '請幫幫我！', target: 'ช่วยด้วยครับ/ค่ะ!', romaji: 'Chuai duai khrap/kha!' },
        { zh: '謝謝您！', target: 'ขอบคุณมากครับ/ค่ะ', romaji: 'Khop-khun mak khrap/kha.' }
      ]
    },
    'en-US': {
      dining: [
        { zh: '請問有英文或圖片菜單嗎？', target: 'Excuse me, do you have an English menu?', romaji: '' },
        { zh: '我要點這個，謝謝。', target: 'I would like to order this one, please.', romaji: '' },
        { zh: '請問這道菜含有牛肉或堅果嗎？', target: 'Does this dish contain beef or nuts?', romaji: '' },
        { zh: '不好意思，我要結帳。', target: 'Excuse me, could we have the check, please?', romaji: '' },
        { zh: '請問可以刷信用卡嗎？', target: 'Do you accept credit cards?', romaji: '' }
      ],
      shopping: [
        { zh: '請問這個多少錢？', target: 'How much is this?', romaji: '' },
        { zh: '請問這個可以退稅嗎？', target: 'Can I get a tax refund for this?', romaji: '' },
        { zh: '請問我可以試穿嗎？', target: 'May I try this on?', romaji: '' },
        { zh: '請問有新的庫存嗎？', target: 'Do you have a new one in stock?', romaji: '' }
      ],
      transport: [
        { zh: '請問最近的車站在哪裡？', target: 'Where is the nearest station?', romaji: '' },
        { zh: '請載我到這個地址，謝謝。', target: 'Please take me to this address.', romaji: '' },
        { zh: '請問這班車有開往這裡嗎？', target: 'Does this train/bus go to this place?', romaji: '' }
      ],
      hotel: [
        { zh: '您好，我要辦理入住 (Check-in)。', target: 'Hi, I would like to check in, please.', romaji: '' },
        { zh: '請問我們可以先寄放行李嗎？', target: 'Could we leave our luggage here for a while?', romaji: '' },
        { zh: '請問早餐是幾點供應？', target: 'What time is breakfast served?', romaji: '' }
      ],
      emergency: [
        { zh: '不好意思，請問洗手間在哪裡？', target: 'Excuse me, where is the restroom?', romaji: '' },
        { zh: '請幫幫我，我弄丟了護照。', target: 'Please help me, I lost my passport.', romaji: '' },
        { zh: '我需要看醫生。', target: "I don't feel well. I need to see a doctor.", romaji: '' }
      ]
    },
    'vi-VN': {
      dining: [
        { zh: '我要點這個，謝謝。', target: 'Cho tôi gọi món này.', romaji: 'Cho toi goi mon nay.' },
        { zh: '請不要加香菜。', target: 'Đừng cho rau mùi nhé.', romaji: 'Dung cho rau mui nhe.' },
        { zh: '我要結帳，謝謝。', target: 'Cho tôi tính tiền.', romaji: 'Cho toi tinh tien.' }
      ],
      shopping: [
        { zh: '請問這個多少錢？', target: 'Cái này bao nhiêu tiền?', romaji: 'Cai nay bao nhieu tien?' },
        { zh: '可以算便宜一點嗎？', target: 'Bớt một chút được không?', romaji: 'Bot mot chut duoc khong?' }
      ],
      transport: [
        { zh: '請載我到這個地址。', target: 'Cho tôi đến địa chỉ này.', romaji: 'Cho toi den dia chi nay.' }
      ],
      hotel: [
        { zh: '我要辦理入住 Check-in。', target: 'Tôi muốn nhận phòng.', romaji: 'Toi muon nhan phong.' },
        { zh: '可以寄放行李嗎？', target: 'Tôi gửi hành lý ở đây được không?', romaji: 'Toi gui hanh ly o day duoc khong?' }
      ],
      emergency: [
        { zh: '請問洗手間在哪裡？', target: 'Nhà vệ sinh ở đâu vậy?', romaji: 'Nha ve sinh o dau vay?' },
        { zh: '謝謝您！', target: 'Cảm ơn rất nhiều!', romaji: 'Cam on rat nhieu!' }
      ]
    },
    'fr-FR': {
      dining: [
        { zh: '您好，請問有英文菜單嗎？', target: 'Bonjour, avez-vous un menu en anglais ?', romaji: 'Bon-zhoor, a-vay voo un me-nu en an-glay?' },
        { zh: '我要點這個，謝謝。', target: "Je voudrais ceci, s'il vous plaît.", romaji: 'Zhe voo-dray se-see, seel voo play.' },
        { zh: '不好意思，我要結帳。', target: "L'addition, s'il vous plaît.", romaji: 'La-dee-syon, seel voo play.' }
      ],
      shopping: [
        { zh: '請問這個多少錢？', target: 'Combien ça coûte ?', romaji: 'Kom-byan sa koot?' },
        { zh: '請問可以辦理退稅嗎？', target: 'Est-ce que je peux avoir la détaxe ?', romaji: 'Es-ke zhe peu a-vwar la day-taks?' }
      ],
      transport: [
        { zh: '請問地鐵站在哪裡？', target: 'Où est la station de métro ?', romaji: 'Oo ay la sta-syon de may-tro?' }
      ],
      hotel: [
        { zh: '您好，我要辦理入住。', target: "Bonjour, j'ai une réservation.", romaji: 'Bon-zhoor, zhay uen ray-zer-va-syon.' }
      ],
      emergency: [
        { zh: '請問洗手間在哪裡？', target: 'Excusez-moi, où sont les toilettes ?', romaji: 'Eks-ku-zay mwa, oo son lay twa-let?' },
        { zh: '非常謝謝您！', target: 'Merci beaucoup !', romaji: 'Mer-see bo-koo!' }
      ]
    }
  };

  // ==========================================================================
  // 3. 獨立外掛樣式注入（#stp-plugin-root 專屬命名空間 + 時間軸可愛膠囊 CSS 美化）
  // ==========================================================================
  function injectStyles() {
    if (document.getElementById('stp-plugin-styles')) return;
    const style = document.createElement('style');
    style.id = 'stp-plugin-styles';
    style.textContent = `
      #stp-plugin-root, #stp-plugin-root * {
        box-sizing: border-box;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang TC", "Microsoft JhengHei", sans-serif;
      }

      /* 左下角毛玻璃懸浮工具列 */
      .stp-dock {
        position: fixed;
        left: 12px;
        bottom: 16px;
        z-index: 450;
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 5px 7px;
        border-radius: 999px;
        background: rgba(15, 23, 42, 0.88);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        border: 1px solid rgba(255, 255, 255, 0.16);
        box-shadow: 0 10px 28px rgba(15, 23, 42, 0.28);
        max-width: calc(100vw - 24px);
        overflow-x: auto;
        scrollbar-width: none;
      }
      .stp-dock::-webkit-scrollbar { display: none; }
      .stp-dock.stp-hidden { display: none !important; }

      .stp-dock-btn {
        height: 34px;
        min-width: 34px;
        padding: 0 8px;
        border: none;
        border-radius: 999px;
        background: transparent;
        color: #f8fafc;
        font-size: 13px;
        font-weight: 800;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        white-space: nowrap;
        flex-shrink: 0;
        transition: background 0.16s ease, transform 0.12s ease, opacity 0.16s ease;
      }
      .stp-dock-btn:hover:not(:disabled) {
        background: rgba(255, 255, 255, 0.16);
      }
      .stp-dock-btn:active:not(:disabled) {
        transform: scale(0.94);
      }
      .stp-dock-btn:disabled {
        opacity: 0.34;
        cursor: not-allowed;
      }
      .stp-dock-sep {
        width: 1px;
        height: 18px;
        background: rgba(255, 255, 255, 0.2);
        margin: 0 2px;
        flex-shrink: 0;
      }
      .stp-btn-label {
        display: none;
      }
      @media (min-width: 640px) {
        .stp-btn-label { display: inline; }
        .stp-dock { left: 20px; bottom: 22px; padding: 6px 10px; gap: 5px; }
        .stp-dock-btn { height: 36px; min-width: 36px; padding: 0 10px; }
      }

      /* 右下角回頂部浮動按鈕 */
      .stp-top-btn {
        position: fixed;
        right: 16px;
        bottom: 20px;
        z-index: 440;
        width: 42px;
        height: 42px;
        border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.28);
        background: rgba(15, 23, 42, 0.78);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        color: #ffffff;
        font-size: 17px;
        font-weight: 900;
        cursor: pointer;
        box-shadow: 0 8px 20px rgba(15, 23, 42, 0.24);
        display: flex;
        align-items: center;
        justify-content: center;
        opacity: 0;
        pointer-events: none;
        transform: translateY(12px);
        transition: opacity 0.2s ease, transform 0.2s ease, bottom 0.2s ease;
      }
      .stp-top-btn.stp-show {
        opacity: 1;
        pointer-events: auto;
        transform: translateY(0);
      }
      .stp-top-btn.stp-lift {
        bottom: 88px;
      }
      @media (min-width: 768px) {
        .stp-top-btn { right: 24px; bottom: 28px; }
        .stp-top-btn.stp-lift { bottom: 112px; }
      }

      /* 底部即時提示 / 誤刪急救條 */
      .stp-toast {
        position: fixed;
        left: 50%;
        bottom: 66px;
        transform: translateX(-50%) translateY(16px);
        z-index: 900;
        background: rgba(15, 23, 42, 0.94);
        color: #ffffff;
        padding: 9px 14px;
        border-radius: 999px;
        font-size: 12.5px;
        font-weight: 800;
        display: flex;
        align-items: center;
        gap: 10px;
        box-shadow: 0 12px 30px rgba(0, 0, 0, 0.3);
        border: 1px solid rgba(255, 255, 255, 0.16);
        opacity: 0;
        pointer-events: none;
        max-width: calc(100vw - 24px);
        transition: opacity 0.2s ease, transform 0.2s ease;
      }
      .stp-toast.stp-show {
        opacity: 1;
        pointer-events: auto;
        transform: translateX(-50%) translateY(0);
      }
      .stp-toast-undo {
        background: #facc15;
        color: #0f172a;
        border: none;
        border-radius: 999px;
        padding: 4px 11px;
        font-size: 12px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
      }
      .stp-toast-undo:hover { background: #fde047; }

      /* 共用外掛彈窗（背景鎖定＋防捲動穿透） */
      .stp-backdrop {
        position: fixed;
        inset: 0;
        z-index: 750;
        background: rgba(15, 23, 42, 0.62);
        backdrop-filter: blur(4px);
        -webkit-backdrop-filter: blur(4px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 12px;
        overscroll-behavior: contain;
        touch-action: none;
      }
      .stp-modal {
        width: 100%;
        max-width: 520px;
        max-height: 86vh;
        background: #ffffff;
        border-radius: 22px;
        overflow: hidden;
        box-shadow: 0 24px 55px rgba(15, 23, 42, 0.32);
        display: flex;
        flex-direction: column;
        animation: stpPop 0.2s ease-out;
      }
      @keyframes stpPop {
        from { opacity: 0; transform: scale(0.95) translateY(8px); }
        to { opacity: 1; transform: scale(1) translateY(0); }
      }
      .stp-modal-head {
        padding: 14px 16px;
        color: #ffffff;
        background: var(--theme-color, #e91e63);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-shrink: 0;
      }
      .stp-modal-title {
        font-size: 15.5px;
        font-weight: 900;
        display: flex;
        align-items: center;
        gap: 6px;
        margin: 0;
        line-height: 1.25;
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
        flex-shrink: 0;
      }
      .stp-close-btn:hover { background: rgba(255, 255, 255, 0.32); }
      .stp-modal-body {
        padding: 14px;
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
        overscroll-behavior: contain;
        touch-action: pan-y;
        background: #f8fafc;
        flex: 1;
      }
      @media (min-width: 640px) {
        .stp-modal-head { padding: 15px 18px; }
        .stp-modal-title { font-size: 16px; }
        .stp-modal-body { padding: 16px; }
      }

      /* 篩選膠囊列 */
      .stp-filter-row {
        display: flex;
        gap: 6px;
        overflow-x: auto;
        padding: 4px 0 8px;
        scrollbar-width: none;
      }
      .stp-filter-row::-webkit-scrollbar { display: none; }
      .stp-pill {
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
        transition: all 0.15s ease;
      }
      .stp-pill.stp-active {
        background: #0f172a;
        border-color: #0f172a;
        color: #ffffff;
      }

      /* 搜尋視窗樣式 */
      .stp-search-input {
        width: 100%;
        border: 2px solid #cbd5e1;
        border-radius: 14px;
        padding: 10px 14px;
        font-size: 14px;
        font-weight: 700;
        color: #0f172a;
        background: #ffffff;
        outline: none;
      }
      .stp-search-input:focus { border-color: #2563eb; }
      .stp-search-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
        margin-top: 6px;
      }
      .stp-search-item {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 14px;
        padding: 11px 12px;
        cursor: pointer;
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
      }
      .stp-search-item:hover {
        border-color: #93c5fd;
        box-shadow: 0 4px 14px rgba(37, 99, 235, 0.08);
      }
      .stp-search-meta {
        font-size: 11px;
        font-weight: 800;
        color: #64748b;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .stp-search-meta span {
        white-space: nowrap;
      }
      .stp-search-meta span:first-child {
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .stp-search-title {
        font-size: 14px;
        font-weight: 900;
        color: #0f172a;
        margin-top: 3px;
        word-break: break-word;
      }
      .stp-search-snippet {
        font-size: 12px;
        font-weight: 600;
        color: #475569;
        margin-top: 4px;
        line-height: 1.45;
        word-break: break-word;
      }

      /* 匯率計算機樣式 */
      .stp-calc-display {
        background: linear-gradient(135deg, #0f172a, #1e293b);
        color: #ffffff;
        border-radius: 16px;
        padding: 14px 16px;
        margin-bottom: 12px;
      }
      .stp-calc-twd {
        font-size: 30px;
        font-weight: 900;
        color: #fde047;
        line-height: 1.15;
        margin: 4px 0;
        font-variant-numeric: tabular-nums;
      }
      .stp-calc-sub {
        font-size: 12px;
        color: #cbd5e1;
        font-weight: 700;
        line-height: 1.5;
      }
      .stp-calc-extra-line {
        font-size: 12px;
        color: #93c5fd;
        font-weight: 700;
        line-height: 1.5;
        margin-top: 4px;
      }
      .stp-calc-box {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 14px;
        padding: 12px;
        margin-bottom: 10px;
      }
      .stp-calc-label {
        font-size: 11px;
        font-weight: 800;
        color: #64748b;
        margin-bottom: 6px;
        display: block;
      }
      .stp-calc-input {
        width: 100%;
        border: 2px solid #cbd5e1;
        border-radius: 12px;
        padding: 10px 12px;
        font-size: 20px;
        font-weight: 900;
        color: #0f172a;
        outline: none;
        font-variant-numeric: tabular-nums;
      }
      .stp-calc-input:focus { border-color: #2563eb; }
      .stp-quick-grid {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: 8px;
      }
      .stp-quick-btn {
        border: 1px solid #cbd5e1;
        background: #f8fafc;
        color: #334155;
        border-radius: 10px;
        padding: 5px 10px;
        font-size: 12px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
      }
      .stp-quick-btn:hover { background: #e2e8f0; }

      /* 速抄卡樣式 */
      .stp-copy-section {
        margin-bottom: 14px;
      }
      .stp-copy-sec-title {
        font-size: 12.5px;
        font-weight: 900;
        color: #334155;
        margin: 0 0 8px;
        display: flex;
        align-items: center;
        gap: 5px;
      }
      .stp-copy-card {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 14px;
        padding: 10px 12px;
        margin-bottom: 8px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .stp-copy-info {
        flex: 1;
        min-width: 0;
      }
      .stp-copy-lbl {
        font-size: 11px;
        font-weight: 800;
        color: #64748b;
        margin-bottom: 2px;
      }
      .stp-copy-val {
        font-size: 13.5px;
        font-weight: 900;
        color: #0f172a;
        line-height: 1.4;
        word-break: break-word;
      }
      .stp-copy-btn {
        border: 1.5px solid #bfdbfe;
        background: #eff6ff;
        color: #1d4ed8;
        border-radius: 10px;
        padding: 7px 11px;
        font-size: 12px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
        transition: background 0.15s ease;
      }
      .stp-copy-btn:hover { background: #dbeafe; }

      /* ====================================================================
       * 方案 C-1：原本時間軸純 CSS 可愛交通膠囊美化（零 DOM 破壞）
       * ==================================================================== */
      #app .group > div[class*="h-[30px]"] {
        height: 44px !important;
        position: relative !important;
      }
      #app .group > div[class*="h-[30px]"]::before {
        content: "";
        position: absolute;
        left: 20px;
        top: 0;
        bottom: 0;
        border-left: 2.5px dashed #cbd5e1;
        pointer-events: none;
      }
      /* 交通膠囊本體升級：移至卡片左緣對齊不切邊、統一立體票卡感，強制單行不跨行 */
      #app .group > div[class*="h-[30px]"] > div[class*="rounded-full"] {
        left: 6px !important;
        transform: none !important;
        cursor: pointer !important;
        padding: 5px 11px !important;
        gap: 4px !important;
        white-space: nowrap !important;
        max-width: calc(100% - 12px) !important;
        box-shadow: 0 3px 12px rgba(15, 23, 42, 0.08) !important;
        transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease !important;
      }
      #app .group > div[class*="h-[30px]"] > div[class*="rounded-full"]:hover {
        transform: translateY(-1px) scale(1.03) !important;
        box-shadow: 0 6px 18px rgba(15, 23, 42, 0.15) !important;
      }
      #app .group > div[class*="h-[30px]"] > div[class*="rounded-full"] > svg {
        display: none !important;
      }
      #app .group > div[class*="h-[30px]"] > div[class*="rounded-full"].theme-bg::after {
        content: "· 轉乘 ▸";
        font-size: 10px;
        font-weight: 800;
        opacity: 0.92;
        margin-left: 2px;
      }
      #app .group > div[class*="h-[30px]"] > div[class*="rounded-full"].bg-white {
        border-color: #cbd5e1 !important;
        background: linear-gradient(180deg, #ffffff, #f8fafc) !important;
        color: #334155 !important;
      }
      #app .group > div[class*="h-[30px]"] > div[class*="rounded-full"].bg-white::after {
        content: "· 票卡 ▸";
        font-size: 10px;
        font-weight: 800;
        color: #3b82f6;
        margin-left: 2px;
      }
      @media (min-width: 640px) {
        #app .group > div[class*="h-[30px]"] > div[class*="rounded-full"].theme-bg::after {
          content: "· 轉乘指引 ▸";
        }
        #app .group > div[class*="h-[30px]"] > div[class*="rounded-full"].bg-white::after {
          content: "· 票卡導航 ▸";
        }
      }

      /* ====================================================================
       * 方案 C-2：🚆 日系乘換案內風「點對點轉乘票卡」樣式（手機寬度最佳化）
       * ==================================================================== */
      .stp-ticket-card {
        background: #ffffff;
        border-radius: 20px;
        box-shadow: 0 8px 26px rgba(15, 23, 42, 0.09);
        border: 1px solid #e2e8f0;
        overflow: hidden;
        position: relative;
      }
      .stp-ticket-route {
        padding: 15px 14px 16px;
        background: #ffffff;
      }
      .stp-ticket-end {
        display: flex;
        align-items: flex-start;
        gap: 10px;
      }
      .stp-ticket-dot {
        width: 13px;
        height: 13px;
        border-radius: 999px;
        flex-shrink: 0;
        margin-top: 4px;
        border: 3px solid #ffffff;
        box-shadow: 0 0 0 2px currentColor;
      }
      .stp-ticket-end-body {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 3px;
      }
      .stp-ticket-time {
        display: inline-flex;
        align-items: center;
        align-self: flex-start;
        font-size: 11px;
        font-weight: 900;
        padding: 2px 8px;
        border-radius: 999px;
        background: #f1f5f9;
        color: #334155;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }
      .stp-ticket-place {
        font-size: 15px;
        font-weight: 900;
        color: #0f172a;
        line-height: 1.35;
        word-break: break-word;
      }
      .stp-ticket-rail-wrap {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 10px 0 10px 5px;
      }
      .stp-ticket-vrail {
        width: 4px;
        min-height: 40px;
        border-radius: 999px;
        flex-shrink: 0;
      }
      .stp-ticket-vrail.stp-dashed {
        background: none !important;
        width: 0;
        margin-left: 1px;
        border-left: 3px dashed;
      }
      .stp-ticket-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 11px;
        border-radius: 13px;
        border: 1.5px solid;
        font-size: 12.5px;
        font-weight: 900;
        max-width: 100%;
        white-space: nowrap;
      }
      .stp-ticket-dur-chip {
        background: #ffffff;
        padding: 1px 8px;
        border-radius: 999px;
        font-size: 11.5px;
        font-weight: 900;
        white-space: nowrap;
      }
      .stp-ticket-perf {
        position: relative;
        border-top: 2px dashed #cbd5e1;
        margin: 0 14px;
        height: 1px;
      }
      .stp-ticket-perf::before,
      .stp-ticket-perf::after {
        content: "";
        position: absolute;
        top: -11px;
        width: 20px;
        height: 20px;
        border-radius: 999px;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
      }
      .stp-ticket-perf::before { left: -24px; }
      .stp-ticket-perf::after { right: -24px; }

      .stp-ticket-steps {
        padding: 14px;
        background: #ffffff;
      }
      .stp-step-list {
        position: relative;
        padding-left: 26px;
        display: flex;
        flex-direction: column;
        gap: 9px;
      }
      .stp-step-list::before {
        content: "";
        position: absolute;
        left: 11px;
        top: 10px;
        bottom: 10px;
        width: 2.5px;
        background: #e2e8f0;
        border-radius: 999px;
      }
      .stp-step-item {
        position: relative;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 12px;
        padding: 9px 11px;
        font-size: 13px;
        font-weight: 700;
        color: #1e293b;
        line-height: 1.5;
        word-break: break-word;
      }
      .stp-step-icon {
        position: absolute;
        left: -26px;
        top: 8px;
        width: 24px;
        height: 24px;
        border-radius: 999px;
        background: #ffffff;
        border: 2px solid;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 12px;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.08);
      }
      .stp-ticket-actions {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
        margin-top: 14px;
      }
      .stp-btn-primary {
        text-decoration: none;
        border: none;
        border-radius: 13px;
        padding: 11px 10px;
        font-size: 13px;
        font-weight: 900;
        color: #ffffff;
        background: linear-gradient(135deg, #2563eb, #1d4ed8);
        box-shadow: 0 6px 16px rgba(37, 99, 235, 0.25);
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        white-space: nowrap;
        transition: transform 0.15s ease, filter 0.15s ease;
      }
      .stp-btn-primary:hover { filter: brightness(1.06); transform: translateY(-1px); }
      .stp-btn-secondary {
        border: 1.5px solid #cbd5e1;
        border-radius: 13px;
        padding: 10px 10px;
        font-size: 13px;
        font-weight: 800;
        color: #334155;
        background: #ffffff;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        white-space: nowrap;
      }
      .stp-btn-secondary:hover { background: #f1f5f9; }
      .stp-ticket-nav {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 10px 14px;
        background: #ffffff;
        border-top: 1px solid #e2e8f0;
        flex-shrink: 0;
      }
      .stp-nav-btn {
        border: 1.5px solid #e2e8f0;
        background: #f8fafc;
        color: #1e293b;
        border-radius: 11px;
        padding: 7px 11px;
        font-size: 12px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
      }
      .stp-nav-btn:hover:not(:disabled) { background: #e2e8f0; }
      .stp-nav-btn:disabled { opacity: 0.35; cursor: not-allowed; }

      /* ====================================================================
       * 方案 C-3：🗺️ 整日電車路線動線總覽圖樣式（手機寬度最佳化）
       * ==================================================================== */
      .stp-route-dash {
        background: linear-gradient(135deg, #0f172a, #1e293b);
        color: #ffffff;
        border-radius: 16px;
        padding: 12px;
        margin-bottom: 14px;
      }
      .stp-dash-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 6px;
      }
      .stp-dash-cell {
        background: rgba(255, 255, 255, 0.08);
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 12px;
        padding: 8px 4px;
        text-align: center;
      }
      .stp-dash-lbl {
        font-size: 10px;
        font-weight: 700;
        color: #cbd5e1;
        white-space: nowrap;
      }
      .stp-dash-val {
        font-size: 14px;
        font-weight: 900;
        color: #fef08a;
        margin-top: 3px;
        white-space: nowrap;
      }
      .stp-ratio-bar {
        display: flex;
        height: 6px;
        border-radius: 999px;
        overflow: hidden;
        background: rgba(255, 255, 255, 0.14);
        margin-top: 10px;
      }
      .stp-ratio-meta {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        font-size: 11px;
        font-weight: 700;
        color: #cbd5e1;
        margin-top: 6px;
      }
      .stp-ratio-meta span {
        white-space: nowrap;
      }
      .stp-walk-tip {
        margin-top: 6px;
        background: rgba(251, 191, 36, 0.16);
        border: 1px solid rgba(251, 191, 36, 0.3);
        color: #fde68a;
        border-radius: 9px;
        padding: 5px 9px;
        font-size: 11px;
        font-weight: 800;
        text-align: center;
      }
      .stp-station-card {
        display: flex;
        align-items: center;
        gap: 10px;
        background: #ffffff;
        border: 1.5px solid #e2e8f0;
        border-radius: 16px;
        padding: 10px 11px;
        box-shadow: 0 3px 10px rgba(15, 23, 42, 0.04);
      }
      .stp-station-badge {
        width: 28px;
        height: 28px;
        border-radius: 999px;
        color: #ffffff;
        font-size: 11.5px;
        font-weight: 900;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        box-shadow: 0 3px 8px rgba(0, 0, 0, 0.15);
      }
      .stp-station-thumb {
        width: 42px;
        height: 42px;
        border-radius: 10px;
        object-fit: cover;
        border: 1px solid #e2e8f0;
        flex-shrink: 0;
      }
      .stp-station-info {
        flex: 1;
        min-width: 0;
      }
      .stp-station-time {
        font-size: 11px;
        font-weight: 900;
        color: #2563eb;
        white-space: nowrap;
      }
      .stp-station-name {
        font-size: 14px;
        font-weight: 900;
        color: #0f172a;
        line-height: 1.3;
        margin-top: 2px;
        word-break: break-word;
      }
      .stp-seg-row {
        display: flex;
        align-items: stretch;
        gap: 10px;
        padding: 6px 0 6px 12px;
      }
      .stp-seg-rail {
        width: 4px;
        border-radius: 999px;
        flex-shrink: 0;
        margin: -6px 0;
      }
      .stp-seg-rail.stp-dashed {
        background: none !important;
        width: 0;
        margin-left: 1px;
        margin-right: 1px;
        border-left: 3.5px dashed;
      }
      .stp-seg-card {
        flex: 1;
        min-width: 0;
        border: 1.5px solid;
        border-radius: 14px;
        padding: 10px 11px;
        cursor: pointer;
        transition: transform 0.15s ease, box-shadow 0.15s ease;
      }
      .stp-seg-card:hover {
        transform: translateY(-1px);
        box-shadow: 0 6px 14px rgba(15, 23, 42, 0.08);
      }
      .stp-seg-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .stp-seg-title {
        font-size: 13px;
        font-weight: 900;
        display: flex;
        align-items: center;
        gap: 5px;
        min-width: 0;
        white-space: nowrap;
      }
      .stp-seg-dur {
        background: #ffffff;
        padding: 2px 8px;
        border-radius: 999px;
        font-size: 11px;
        font-weight: 900;
        border: 1px solid;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .stp-seg-steps-list {
        margin-top: 8px;
        padding-top: 7px;
        border-top: 1px dashed rgba(0, 0, 0, 0.12);
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .stp-seg-step-line {
        font-size: 11.5px;
        font-weight: 700;
        color: #334155;
        line-height: 1.45;
        display: flex;
        align-items: flex-start;
        gap: 5px;
        word-break: break-word;
      }
      .stp-seg-footer {
        margin-top: 8px;
        padding-top: 7px;
        border-top: 1px solid rgba(0, 0, 0, 0.06);
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 6px;
      }
      .stp-mini-btn {
        border: none;
        border-radius: 9px;
        padding: 5px 10px;
        font-size: 11.5px;
        font-weight: 800;
        cursor: pointer;
        text-decoration: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        white-space: nowrap;
        flex-shrink: 0;
      }

      /* 列印 PDF 時徹底隱藏所有外掛介面 */
      @media print {
        #stp-plugin-root { display: none !important; }
      }
    `;
    document.head.appendChild(style);
  }

  // ==========================================================================
  // 4. 建立外掛獨立 DOM 容器（掛載於 body 尾端，完全在 #app 之外）
  // ==========================================================================
  function createPluginDom() {
    if (document.getElementById('stp-plugin-root')) return;

    rootEl = document.createElement('div');
    rootEl.id = 'stp-plugin-root';

    // 左下角工具列
    dockEl = document.createElement('div');
    dockEl.className = 'stp-dock stp-hidden';
    dockEl.innerHTML = `
      <button type="button" class="stp-dock-btn" id="stp-btn-undo" title="上一步 (Ctrl+Z)" disabled>
        <span>↩️</span><span class="stp-btn-label">上一步</span>
      </button>
      <button type="button" class="stp-dock-btn" id="stp-btn-redo" title="下一步 (Ctrl+Y)" disabled>
        <span>↪️</span><span class="stp-btn-label">下一步</span>
      </button>
      <span class="stp-dock-sep" id="stp-dock-sep"></span>
      <button type="button" class="stp-dock-btn" id="stp-btn-route" title="整日電車路線動線圖">
        <span>🚆</span><span class="stp-btn-label">動線</span>
      </button>
      <button type="button" class="stp-dock-btn" id="stp-btn-search" title="全行程關鍵字搜尋">
        <span>🔍</span><span class="stp-btn-label">搜尋</span>
      </button>
      <button type="button" class="stp-dock-btn" id="stp-btn-calc" title="隨手匯率＆退稅計算機">
        <span>💱</span><span class="stp-btn-label">匯率</span>
      </button>
      <button type="button" class="stp-dock-btn" id="stp-btn-copy" title="重要資訊一鍵速抄卡">
        <span>📋</span><span class="stp-btn-label">速抄</span>
      </button>
    `;

    // 右下角回頂部按鈕
    topBtnEl = document.createElement('button');
    topBtnEl.type = 'button';
    topBtnEl.className = 'stp-top-btn';
    topBtnEl.title = '回到頂部';
    topBtnEl.textContent = '⬆️';
    topBtnEl.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    // 底部提示 / 誤刪復原條
    toastEl = document.createElement('div');
    toastEl.className = 'stp-toast';

    // 彈窗容器
    modalHostEl = document.createElement('div');
    modalHostEl.id = 'stp-modal-host';

    rootEl.appendChild(dockEl);
    rootEl.appendChild(topBtnEl);
    rootEl.appendChild(toastEl);
    rootEl.appendChild(modalHostEl);
    document.body.appendChild(rootEl);

    // 綁定工具列事件
    document.getElementById('stp-btn-undo').addEventListener('click', () => undo());
    document.getElementById('stp-btn-redo').addEventListener('click', () => redo());
    document.getElementById('stp-btn-route').addEventListener('click', () => {
      const vm = state.vm;
      const defaultDay = (vm && typeof vm.activeDayTab === 'number') ? vm.activeDayTab : 0;
      openRouteMap(defaultDay);
    });
    document.getElementById('stp-btn-search').addEventListener('click', openSearchModal);
    document.getElementById('stp-btn-calc').addEventListener('click', openCalcModal);
    document.getElementById('stp-btn-copy').addEventListener('click', openCopyModal);
  }

  // ==========================================================================
  // 5. 提示條與視窗開關管理（含底層鎖定防穿透）
  // ==========================================================================
  function showToast(message, options = {}) {
    if (!toastEl) return;
    if (state.toastTimer) clearTimeout(state.toastTimer);

    const { duration = 2600, showUndoBtn = false } = options;
    toastEl.innerHTML = `
      <span>${esc(message)}</span>
      ${showUndoBtn ? `<button type="button" class="stp-toast-undo" id="stp-toast-undo-btn">↩️ 立即復原</button>` : ''}
    `;
    if (showUndoBtn) {
      const btn = document.getElementById('stp-toast-undo-btn');
      if (btn) {
        btn.addEventListener('click', () => {
          toastEl.classList.remove('stp-show');
          undo();
        });
      }
    }
    toastEl.classList.add('stp-show');
    state.toastTimer = setTimeout(() => {
      toastEl.classList.remove('stp-show');
    }, duration);
  }

  function lockBackgroundScroll() {
    if (state.activeModal) return; // 已經鎖定過
    state.bodyPrevOverflow = document.body.style.overflow;
    state.htmlPrevOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
  }

  function unlockBackgroundScroll() {
    document.body.style.overflow = state.bodyPrevOverflow || '';
    document.documentElement.style.overflow = state.htmlPrevOverflow || '';
  }

  function closeModal() {
    if (!state.activeModal) return;
    state.activeModal = null;
    if (modalHostEl) modalHostEl.innerHTML = '';
    unlockBackgroundScroll();
  }

  function openSearchModal() {
    if (!state.vm || !state.vm.tripData) return;
    lockBackgroundScroll();
    state.activeModal = 'search';
    renderSearchModal();
  }

  function openCalcModal() {
    if (!state.vm || !state.vm.tripData) return;
    lockBackgroundScroll();
    state.activeModal = 'calc';
    // 預設自動偵測該趟旅程的目的地幣別
    if (!state.calcAmount && state.vm.tripData.destination) {
      const detected = detectCurrency(state.vm.tripData.destination);
      if (detected && detected !== 'TWD') state.calcCurrency = detected;
    }
    renderCalcModal();
  }

  function openCopyModal() {
    if (!state.vm || !state.vm.tripData) return;
    lockBackgroundScroll();
    state.activeModal = 'copy';
    renderCopyModal();
  }

  function openTransitTicket(dayIdx, segIdx) {
    if (!state.vm || !state.vm.tripData) return;
    lockBackgroundScroll();
    state.activeModal = 'ticket';
    state.ticketDayIdx = dayIdx;
    state.ticketSegIdx = segIdx;
    renderTransitTicketModal();
  }

  function openRouteMap(dayIdx) {
    if (!state.vm || !state.vm.tripData) return;
    lockBackgroundScroll();
    state.activeModal = 'route';
    state.routeDayIdx = dayIdx || 0;
    renderRouteMapModal();
  }

  function detectCurrency(dest) {
    if (!dest) return 'JPY';
    const d = String(dest).toUpperCase();
    if (d.includes('日') || d.includes('東京') || d.includes('大阪') || d.includes('沖繩') || d.includes('北海道') || d.includes('京都') || d.includes('福岡') || d.includes('仙台') || d.includes('名古屋')) return 'JPY';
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
  // 6. 模組一 & 二：↩️ 上一步 / ↪️ 下一步 ＋ 🛡️ 誤刪即時急救條
  // ==========================================================================
  function countTripItems(td) {
    if (!td || typeof td !== 'object') return 0;
    let total = 0;
    if (Array.isArray(td.itinerary)) {
      td.itinerary.forEach(day => {
        if (Array.isArray(day.items)) total += day.items.length;
        if (Array.isArray(day.backups)) total += day.backups.length;
      });
    }
    if (Array.isArray(td.flights)) total += td.flights.length;
    if (Array.isArray(td.transports)) total += td.transports.length;
    if (Array.isArray(td.accommodations)) total += td.accommodations.length;
    if (Array.isArray(td.luggage)) {
      td.luggage.forEach(cat => {
        total += 1 + (Array.isArray(cat.items) ? cat.items.length : 0);
      });
    }
    if (Array.isArray(td.shoppingList)) total += td.shoppingList.length;
    if (Array.isArray(td.expenses)) total += td.expenses.length;
    if (Array.isArray(td.memberList)) total += td.memberList.length;
    if (td.marquee && Array.isArray(td.marquee.items)) total += td.marquee.items.length;
    return total;
  }

  function resetHistory(tripData) {
    const snap = cloneData(tripData);
    if (!snap) return;
    const str = JSON.stringify(snap);
    state.history = [snap];
    state.historyIndex = 0;
    state.lastSnapshotStr = str;
    state.lastItemCount = countTripItems(snap);
    updateDockUI();
  }

  function recordSnapshotNow(tripData) {
    if (state.isRestoring || !tripData) return;
    const snap = cloneData(tripData);
    if (!snap) return;
    const str = JSON.stringify(snap);
    if (str === state.lastSnapshotStr) return;

    const prevCount = state.lastItemCount;
    const newCount = countTripItems(snap);

    // 若目前位於歷史中間，先丟棄未來的分支
    if (state.historyIndex < state.history.length - 1) {
      state.history = state.history.slice(0, state.historyIndex + 1);
    }
    state.history.push(snap);
    if (state.history.length > MAX_HISTORY) {
      state.history.shift();
    }
    state.historyIndex = state.history.length - 1;
    state.lastSnapshotStr = str;
    state.lastItemCount = newCount;
    updateDockUI();

    // 若偵測到項目總數減少，立刻顯示 6 秒誤刪急救條
    if (prevCount !== null && newCount < prevCount) {
      showToast('🗑️ 已移除項目，若是不小心誤刪可點右側救回', {
        duration: 6000,
        showUndoBtn: true
      });
    }
  }

  function scheduleSnapshot(tripData) {
    if (state.isRestoring) return;
    if (state.snapshotTimer) clearTimeout(state.snapshotTimer);
    state.snapshotTimer = setTimeout(() => {
      recordSnapshotNow(tripData);
    }, 450);
  }

  function applyHistoryAt(targetIdx) {
    const vm = state.vm;
    if (!vm || targetIdx < 0 || targetIdx >= state.history.length) return;
    const snap = cloneData(state.history[targetIdx]);
    if (!snap) return;

    state.isRestoring = true;
    state.historyIndex = targetIdx;
    state.lastSnapshotStr = JSON.stringify(snap);
    state.lastItemCount = countTripItems(snap);

    // 寫回 Vue 3 Proxy，會自動觸發主程式的雲端同步儲存
    vm.tripData = snap;
    updateDockUI();

    setTimeout(() => {
      state.isRestoring = false;
    }, 300);
  }

  function undo() {
    if (!state.vm || !state.vm.isEditor) return;
    if (state.historyIndex <= 0) {
      showToast('已經是最早的操作紀錄囉', { duration: 1800 });
      return;
    }
    applyHistoryAt(state.historyIndex - 1);
    showToast(`↩️ 已回復上一步（剩餘 ${state.historyIndex} 步可復原）`, { duration: 2200 });
  }

  function redo() {
    if (!state.vm || !state.vm.isEditor) return;
    if (state.historyIndex >= state.history.length - 1) {
      showToast('已經是最新狀態囉', { duration: 1800 });
      return;
    }
    applyHistoryAt(state.historyIndex + 1);
    showToast('↪️ 已重做下一步', { duration: 2000 });
  }

  function updateDockUI() {
    if (!dockEl || !state.vm) return;
    const vm = state.vm;
    const inTrip = vm.appState === 'TRIP';
    dockEl.classList.toggle('stp-hidden', !inTrip);

    const canEdit = inTrip && Boolean(vm.isEditor);
    const undoBtn = document.getElementById('stp-btn-undo');
    const redoBtn = document.getElementById('stp-btn-redo');
    const sepEl = document.getElementById('stp-dock-sep');

    if (undoBtn) {
      undoBtn.style.display = canEdit ? 'inline-flex' : 'none';
      undoBtn.disabled = state.historyIndex <= 0;
    }
    if (redoBtn) {
      redoBtn.style.display = canEdit ? 'inline-flex' : 'none';
      redoBtn.disabled = state.historyIndex >= state.history.length - 1;
    }
    if (sepEl) {
      sepEl.style.display = canEdit ? 'inline-block' : 'none';
    }

    // 回頂部按鈕避開花費頁右下角新增鈕
    if (topBtnEl) {
      const needLift = inTrip && vm.isEditor && vm.currentView === '花費';
      topBtnEl.classList.toggle('stp-lift', needLift);
    }
  }

  // ==========================================================================
  // 7. 模組三：🔍 全行程關鍵字即時搜尋（解除筆數限制＋分類篩選）
  // ==========================================================================
  function collectSearchEntries() {
    const vm = state.vm;
    const t = vm?.tripData;
    if (!t) return [];
    const entries = [];

    // 每日行程 & 雨天備案
    if (Array.isArray(t.itinerary)) {
      t.itinerary.forEach((day, dIdx) => {
        const dayTag = `Day ${dIdx + 1}`;
        const dateShort = (day.dateStr || '').split(' ')[0];
        (day.items || []).forEach((item, iIdx) => {
          const time = item.startTime || '--:--';
          const tr = day.transit && day.transit[iIdx];
          const trText = tr && Array.isArray(tr.steps) ? tr.steps.map(s => s.text || '').join(' ') : '';
          const parts = [
            item.bookedInfo ? `✅ ${item.bookedInfo}` : '',
            item.operatingHours ? `⏰ ${item.operatingHours}` : '',
            item.memo ? stripUrls(item.memo) : '',
            trText
          ].filter(Boolean);
          entries.push({
            cat: 'itinerary',
            catLabel: `📅 ${dayTag} ${dateShort}`,
            badge: time,
            title: item.activity || '未命名行程',
            snippet: parts.join(' · '),
            searchText: [dayTag, dateShort, item.activity, item.memo, item.bookedInfo, item.operatingHours, trText].join(' ').toLowerCase(),
            jump: () => {
              vm.currentView = '行程';
              vm.activeDayTab = dIdx;
            }
          });
        });

        (day.backups || []).forEach(bk => {
          entries.push({
            cat: 'itinerary',
            catLabel: `☔ ${dayTag} 備案`,
            badge: bk.tag || '備案',
            title: bk.title || '未命名候補點',
            snippet: stripUrls(bk.memo || ''),
            searchText: [dayTag, bk.tag, bk.title, bk.memo].join(' ').toLowerCase(),
            jump: () => {
              vm.currentView = '行程';
              vm.activeDayTab = dIdx;
              day.showBackups = true;
            }
          });
        });
      });
    }

    // 住宿
    (t.accommodations || []).forEach(h => {
      entries.push({
        cat: 'accommodations',
        catLabel: '🏨 住宿',
        badge: h.dateRange || '飯店',
        title: h.name || h.nameEn || '未填寫飯店',
        snippet: [h.nameEn, h.roomType, h.address, h.phone, stripUrls(h.memo)].filter(Boolean).join(' · '),
        searchText: [h.name, h.nameEn, h.roomType, h.address, h.phone, h.bookingRef, h.memo].join(' ').toLowerCase(),
        jump: () => { vm.currentView = '住宿'; }
      });
    });

    // 航班
    (t.flights || []).forEach(f => {
      const paxNames = (f.passengers || []).map(p => p.name || '').join(' ');
      entries.push({
        cat: 'flights',
        catLabel: `✈️ 航班 · ${f.bound || '去程'}`,
        badge: f.depDate || '--/--',
        title: `${f.depCode || '---'} ➔ ${f.arrCode || '---'} ${f.airline || ''}`.trim(),
        snippet: [f.bookingRef ? `代號 ${f.bookingRef}` : '', f.depLoc, f.arrLoc, paxNames].filter(Boolean).join(' · '),
        searchText: [f.bound, f.depDate, f.airline, f.bookingRef, f.depCode, f.arrCode, f.depLoc, f.arrLoc, paxNames].join(' ').toLowerCase(),
        jump: () => { vm.currentView = '航班'; }
      });
    });

    // 交通
    (t.transports || []).forEach(tr => {
      entries.push({
        cat: 'transports',
        catLabel: tr.type || '🚅 交通',
        badge: tr.dateRange || tr.depDate || '交通',
        title: tr.name || tr.carModel || '未命名交通憑證',
        snippet: [tr.rentalCompany, tr.bookingRef ? `代號 ${tr.bookingRef}` : '', tr.depLoc, tr.arrLoc, tr.branchName, stripUrls(tr.memo)].filter(Boolean).join(' · '),
        searchText: [tr.type, tr.name, tr.rentalCompany, tr.bookingRef, tr.carModel, tr.depLoc, tr.arrLoc, tr.branchName, tr.depAddress, tr.memo].join(' ').toLowerCase(),
        jump: () => { vm.currentView = '交通'; }
      });
    });

    // 購物
    (t.shoppingList || []).forEach(item => {
      entries.push({
        cat: 'shopping',
        catLabel: `🛍️ 購物${item.forWho ? ' · ' + item.forWho : ''}`,
        badge: item.isChecked ? '✅ 已購' : '🛒 待買',
        title: item.name || '未命名商品',
        snippet: [item.store ? `📍 ${item.store}` : '', stripUrls(item.memo)].filter(Boolean).join(' · '),
        searchText: [item.name, item.store, item.forWho, item.memo].join(' ').toLowerCase(),
        jump: () => { vm.currentView = '購物'; }
      });
    });

    // 行李
    (t.luggage || []).forEach(cat => {
      (cat.items || []).forEach(i => {
        entries.push({
          cat: 'luggage',
          catLabel: `🎒 行李 · ${cat.name || '分類'}`,
          badge: i.isChecked ? '☑ 已收' : '☐ 未收',
          title: i.name || '未命名物品',
          snippet: '',
          searchText: [cat.name, i.name].join(' ').toLowerCase(),
          jump: () => { vm.currentView = '行李'; }
        });
      });
    });

    // 花費（僅編輯者或公開時納入搜尋）
    if (vm.isEditor || t.expenseSettings?.isPublic) {
      (t.expenses || []).forEach(exp => {
        entries.push({
          cat: 'expenses',
          catLabel: `💸 花費 · ${exp.category || '其他'}`,
          badge: exp.currency || 'TWD',
          title: exp.name || '未命名花費',
          snippet: stripUrls(exp.memo || ''),
          searchText: [exp.category, exp.name, exp.memo].join(' ').toLowerCase(),
          jump: () => { vm.currentView = '花費'; }
        });
      });
    }

    return entries;
  }

  function renderSearchModal() {
    const allEntries = collectSearchEntries();
    const cats = [
      { key: 'ALL', label: '全部' },
      { key: 'itinerary', label: '📅 行程' },
      { key: 'accommodations', label: '🏨 住宿' },
      { key: 'flights', label: '✈️ 航班' },
      { key: 'transports', label: '🚅 交通' },
      { key: 'shopping', label: '🛍️ 購物' },
      { key: 'luggage', label: '🎒 行李' },
      { key: 'expenses', label: '💸 花費' }
    ];

    modalHostEl.innerHTML = `
      <div class="stp-backdrop" id="stp-backdrop">
        <div class="stp-modal">
          <div class="stp-modal-head" style="background:linear-gradient(135deg,#2563eb,#1d4ed8);">
            <h3 class="stp-modal-title">🔍 全行程關鍵字搜尋</h3>
            <button type="button" class="stp-close-btn" id="stp-modal-close">✕</button>
          </div>
          <div class="stp-modal-body">
            <input type="text" id="stp-search-input" class="stp-search-input"
                   placeholder="輸入景點、餐廳、飯店、藥妝、備忘錄關鍵字..."
                   value="${esc(state.searchQuery)}" />
            <div class="stp-filter-row" id="stp-search-cats">
              ${cats.map(c => `
                <button type="button" class="stp-pill ${state.searchCategory === c.key ? 'stp-active' : ''}" data-cat="${c.key}">
                  ${c.label}
                </button>
              `).join('')}
            </div>
            <div id="stp-search-count" style="font-size:11.5px;font-weight:800;color:#64748b;margin-bottom:6px;"></div>
            <div class="stp-search-list" id="stp-search-results"></div>
          </div>
        </div>
      </div>
    `;

    const inputEl = document.getElementById('stp-search-input');
    const resultsEl = document.getElementById('stp-search-results');
    const countEl = document.getElementById('stp-search-count');
    let currentFiltered = [];

    function updateResults() {
      const q = state.searchQuery.trim().toLowerCase();
      currentFiltered = allEntries.filter(item => {
        if (state.searchCategory !== 'ALL' && item.cat !== state.searchCategory) return false;
        if (!q) return true;
        return item.searchText.includes(q);
      });

      countEl.textContent = q
        ? `找到 ${currentFiltered.length} 筆符合「${state.searchQuery.trim()}」的項目`
        : `共收錄 ${currentFiltered.length} 筆完整行程與模組資料`;

      if (currentFiltered.length === 0) {
        resultsEl.innerHTML = `
          <div style="text-align:center;padding:30px 14px;color:#94a3b8;font-weight:800;font-size:13px;">
            找不到相關項目，試試換個關鍵字或切換分類！
          </div>
        `;
        return;
      }

      resultsEl.innerHTML = currentFiltered.map((item, idx) => `
        <div class="stp-search-item" data-idx="${idx}">
          <div class="stp-search-meta">
            <span>${esc(item.catLabel)}</span>
            <span style="background:#f1f5f9;padding:1px 7px;border-radius:999px;color:#334155;">${esc(item.badge)}</span>
          </div>
          <div class="stp-search-title">${esc(item.title)}</div>
          ${item.snippet ? `<div class="stp-search-snippet">${esc(item.snippet.slice(0, 120))}${item.snippet.length > 120 ? '…' : ''}</div>` : ''}
        </div>
      `).join('');
    }

    updateResults();
    setTimeout(() => { try { inputEl.focus(); } catch (e) {} }, 60);

    inputEl.addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      updateResults();
    });

    document.getElementById('stp-search-cats').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cat]');
      if (!btn) return;
      state.searchCategory = btn.dataset.cat;
      document.querySelectorAll('#stp-search-cats .stp-pill').forEach(p => {
        p.classList.toggle('stp-active', p.dataset.cat === state.searchCategory);
      });
      updateResults();
    });

    resultsEl.addEventListener('click', (e) => {
      const card = e.target.closest('[data-idx]');
      if (!card) return;
      const hit = currentFiltered[Number(card.dataset.idx)];
      if (hit && typeof hit.jump === 'function') {
        hit.jump();
        closeModal();
        showToast(`✅ 已跳轉至：${hit.title}`, { duration: 2200 });
      }
    });

    document.getElementById('stp-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'stp-backdrop') closeModal();
    });
    document.getElementById('stp-modal-close').addEventListener('click', closeModal);
  }

  // ==========================================================================
  // 8. 模組四：💱 隨手匯率＆退稅計算機
  // ==========================================================================
  function renderCalcModal() {
    const vm = state.vm;
    const rates = vm?.availableRates || {
      TWD: 1, JPY: 0.212, KRW: 0.0235, USD: 31.5, THB: 0.88,
      EUR: 34.2, HKD: 4.02, MOP: 3.9, AUD: 20.5, GBP: 40.1, CNY: 4.35
    };
    const currencies = [
      { code: 'JPY', label: '🇯🇵 JPY' },
      { code: 'KRW', label: '🇰🇷 KRW' },
      { code: 'USD', label: '🇺🇸 USD' },
      { code: 'THB', label: '🇹🇭 THB' },
      { code: 'EUR', label: '🇪🇺 EUR' },
      { code: 'HKD', label: '🇭🇰 HKD' },
      { code: 'GBP', label: '🇬🇧 GBP' },
      { code: 'AUD', label: '🇦🇺 AUD' },
      { code: 'CNY', label: '🇨🇳 CNY' }
    ];
    const taxModes = [
      { key: 'none', label: '原價' },
      { key: 'tax10', label: '免稅 -10%' },
      { key: 'tax8', label: '免稅 -8%' },
      { key: 'off10', label: '9折' },
      { key: 'off20', label: '8折' }
    ];
    const quickAmounts = state.calcCurrency === 'KRW'
      ? [1000, 5000, 10000, 30000, 50000]
      : (state.calcCurrency === 'JPY'
        ? [500, 1000, 3000, 5000, 10000]
        : [10, 20, 50, 100, 500]);

    modalHostEl.innerHTML = `
      <div class="stp-backdrop" id="stp-backdrop">
        <div class="stp-modal" style="max-width:460px;">
          <div class="stp-modal-head" style="background:linear-gradient(135deg,#0f766e,#0d9488);">
            <h3 class="stp-modal-title">💱 隨手匯率＆退稅計算機</h3>
            <button type="button" class="stp-close-btn" id="stp-modal-close">✕</button>
          </div>
          <div class="stp-modal-body">
            <!-- 幣別選擇 -->
            <div class="stp-filter-row" id="stp-calc-currencies" style="padding-top:0;">
              ${currencies.map(c => `
                <button type="button" class="stp-pill ${state.calcCurrency === c.code ? 'stp-active' : ''}" data-curr="${c.code}">
                  ${c.label}
                </button>
              `).join('')}
            </div>

            <!-- 換算結果看板 -->
            <div class="stp-calc-display">
              <div class="stp-calc-sub" id="stp-calc-rate-info"></div>
              <div class="stp-calc-twd" id="stp-calc-twd">NT$ 0</div>
              <div id="stp-calc-extra"></div>
            </div>

            <!-- 外幣金額輸入 -->
            <div class="stp-calc-box">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <span class="stp-calc-label" style="margin:0;">輸入外幣金額 (${esc(state.calcCurrency)})</span>
                <button type="button" id="stp-calc-clear" style="border:none;background:#fee2e2;color:#b91c1c;border-radius:8px;padding:2px 9px;font-size:11px;font-weight:800;cursor:pointer;">清除</button>
              </div>
              <input type="number" inputmode="decimal" id="stp-calc-input" class="stp-calc-input"
                     placeholder="例如 3980" value="${esc(state.calcAmount)}" />
              <div class="stp-quick-grid" id="stp-calc-quick">
                ${quickAmounts.map(n => `<button type="button" class="stp-quick-btn" data-add="${n}">+${n.toLocaleString()}</button>`).join('')}
              </div>
            </div>

            <!-- 退稅 / 折扣選擇 -->
            <div class="stp-calc-box">
              <span class="stp-calc-label">🏷️ 退稅 / 折扣試算</span>
              <div class="stp-filter-row" id="stp-calc-tax" style="padding:0;">
                ${taxModes.map(m => `
                  <button type="button" class="stp-pill ${state.calcTaxMode === m.key ? 'stp-active' : ''}" data-tax="${m.key}">
                    ${m.label}
                  </button>
                `).join('')}
              </div>
            </div>

            <!-- 多人均分 -->
            <div class="stp-calc-box" style="margin-bottom:0;display:flex;align-items:center;justify-content:space-between;gap:10px;">
              <span class="stp-calc-label" style="margin:0;">👥 分攤人數</span>
              <div style="display:flex;align-items:center;gap:8px;">
                <button type="button" id="stp-split-minus" class="stp-quick-btn" style="width:32px;height:32px;padding:0;font-size:16px;">−</button>
                <span id="stp-split-val" style="font-size:15px;font-weight:900;min-width:44px;text-align:center;color:#0f172a;">${state.calcSplit} 人</span>
                <button type="button" id="stp-split-plus" class="stp-quick-btn" style="width:32px;height:32px;padding:0;font-size:16px;">＋</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    const inputEl = document.getElementById('stp-calc-input');
    const rateInfoEl = document.getElementById('stp-calc-rate-info');
    const twdEl = document.getElementById('stp-calc-twd');
    const extraEl = document.getElementById('stp-calc-extra');
    const splitValEl = document.getElementById('stp-split-val');

    function recalc() {
      const rate = Number(rates[state.calcCurrency]) || 1;
      const raw = parseFloat(state.calcAmount) || 0;
      let adjustedForeign = raw;
      if (state.calcTaxMode === 'tax10') adjustedForeign = raw / 1.1;
      else if (state.calcTaxMode === 'tax8') adjustedForeign = raw / 1.08;
      else if (state.calcTaxMode === 'off10') adjustedForeign = raw * 0.9;
      else if (state.calcTaxMode === 'off20') adjustedForeign = raw * 0.8;

      const totalTWD = Math.round(adjustedForeign * rate);
      const perPersonTWD = Math.round(totalTWD / Math.max(1, state.calcSplit));

      rateInfoEl.textContent = `即時參考匯率：1 ${state.calcCurrency} ≈ NT$ ${rate}`;
      twdEl.textContent = `NT$ ${totalTWD.toLocaleString('zh-TW')}`;
      splitValEl.textContent = `${state.calcSplit} 人`;

      const extras = [];
      if (state.calcTaxMode !== 'none' && raw > 0) {
        const savedTWD = Math.round((raw - adjustedForeign) * rate);
        extras.push(`折後外幣約 ${Math.round(adjustedForeign).toLocaleString()} ${state.calcCurrency}（省約 NT$${savedTWD.toLocaleString()}）`);
      }
      if (state.calcSplit > 1 && raw > 0) {
        extras.push(`👥 平均每人：NT$ ${perPersonTWD.toLocaleString('zh-TW')} / 人`);
      }
      extraEl.innerHTML = extras.map(line => `<div class="stp-calc-extra-line">${esc(line)}</div>`).join('');
    }

    recalc();

    inputEl.addEventListener('input', (e) => {
      state.calcAmount = e.target.value;
      recalc();
    });
    document.getElementById('stp-calc-clear').addEventListener('click', () => {
      state.calcAmount = '';
      inputEl.value = '';
      recalc();
      inputEl.focus();
    });
    document.getElementById('stp-calc-quick').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-add]');
      if (!btn) return;
      const nextVal = (parseFloat(state.calcAmount) || 0) + Number(btn.dataset.add);
      state.calcAmount = String(nextVal);
      inputEl.value = state.calcAmount;
      recalc();
    });
    document.getElementById('stp-calc-currencies').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-curr]');
      if (!btn) return;
      state.calcCurrency = btn.dataset.curr;
      renderCalcModal();
    });
    document.getElementById('stp-calc-tax').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-tax]');
      if (!btn) return;
      state.calcTaxMode = btn.dataset.tax;
      document.querySelectorAll('#stp-calc-tax .stp-pill').forEach(p => {
        p.classList.toggle('stp-active', p.dataset.tax === state.calcTaxMode);
      });
      recalc();
    });
    document.getElementById('stp-split-minus').addEventListener('click', () => {
      if (state.calcSplit > 1) { state.calcSplit -= 1; recalc(); }
    });
    document.getElementById('stp-split-plus').addEventListener('click', () => {
      if (state.calcSplit < 20) { state.calcSplit += 1; recalc(); }
    });
    document.getElementById('stp-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'stp-backdrop') closeModal();
    });
    document.getElementById('stp-modal-close').addEventListener('click', closeModal);
  }

  // ==========================================================================
  // 9. 模組五：📋 重要資訊一鍵速抄卡（強化自動去重，重複住宿只留一筆）
  // ==========================================================================
  function createUniqueCollector() {
    const seen = new Set();
    const list = [];
    const normalizeKey = (val) => String(val || '')
      .replace(/[\s\u00A0\u200B-\u200D\uFEFF\-‐‑‒–—()（）]/g, '')
      .toLowerCase();

    return {
      add(label, value, keyScope = '') {
        const cleanVal = String(value || '').trim();
        if (!cleanVal) return;
        const norm = `${keyScope}::${normalizeKey(cleanVal)}`;
        if (seen.has(norm)) return;
        seen.add(norm);
        list.push({ label, value: cleanVal });
      },
      items: list
    };
  }

  function renderCopyModal() {
    const t = state.vm?.tripData;
    if (!t) return;

    const hotelCol = createUniqueCollector();
    const flightCol = createUniqueCollector();
    const transCol = createUniqueCollector();
    const entryCol = createUniqueCollector();

    // 1. 飯店名稱、地址、電話、訂房代號（嚴格去重）
    (t.accommodations || []).forEach(h => {
      const title = (h.name || h.nameEn || '飯店').trim();
      if (h.nameEn) hotelCol.add(`${title} · 英文飯店名`, h.nameEn, 'hotel-en');
      if (h.address) hotelCol.add(`${title} · 地址`, h.address, 'hotel-addr');
      if (h.phone) hotelCol.add(`${title} · 電話`, h.phone, 'hotel-tel');
      if (h.bookingRef) hotelCol.add(`${title} · 訂房代號`, h.bookingRef, 'hotel-ref');
    });

    // 2. 航班代號與單號（去重）
    (t.flights || []).forEach(f => {
      const title = `${f.bound || '航班'} ${f.depCode || ''}➔${f.arrCode || ''}`.trim();
      if (f.bookingRef) flightCol.add(`${title} · 訂位代號 / 班號`, f.bookingRef, 'flight-ref');
      if (state.vm.isOwner && f.orderNo) flightCol.add(`${title} · 訂單編號`, f.orderNo, 'flight-order');
    });

    // 3. 交通票券與租車（去重）
    (t.transports || []).forEach(tr => {
      const title = (tr.name || tr.branchName || tr.type || '交通').trim();
      if (tr.bookingRef) transCol.add(`${title} · 確認 / 訂位碼`, tr.bookingRef, 'trans-ref');
      if (tr.depAddress) transCol.add(`${title} · 營業所地址`, tr.depAddress, 'trans-addr');
      if (tr.depPhone) transCol.add(`${title} · 營業所電話`, tr.depPhone, 'trans-tel');
    });

    // 4. 入境卡小抄
    const em = t.emergencyInfo || {};
    if (em.flightNo) entryCol.add('入境卡 · 抵達航班', em.flightNo, 'em-flight');
    if (em.hotelName) entryCol.add('入境卡 · 第一晚飯店名稱', em.hotelName, 'em-hname');
    if (em.hotelAddress) entryCol.add('入境卡 · 第一晚飯店地址', em.hotelAddress, 'em-haddr');
    if (em.hotelPhone) entryCol.add('入境卡 · 第一晚飯店電話', em.hotelPhone, 'em-htel');
    if (em.insuranceInfo) entryCol.add('緊急 · 旅平險與救援專線', em.insuranceInfo, 'em-ins');

    const sections = [
      { title: '🏨 飯店名稱、地址與電話', items: hotelCol.items },
      { title: '✈️ 航班訂位代號', items: flightCol.items },
      { title: '🚅 交通票券與租車資訊', items: transCol.items },
      { title: '🛂 入境卡與緊急資訊', items: entryCol.items }
    ].filter(s => s.items.length > 0);

    const flatItems = [];
    const bodyHtml = sections.length === 0
      ? `<div style="text-align:center;padding:34px 14px;color:#94a3b8;font-weight:800;font-size:13px;">尚未填寫飯店地址、電話或訂位代號喔！</div>`
      : sections.map(sec => `
          <div class="stp-copy-section">
            <h4 class="stp-copy-sec-title">${sec.title}</h4>
            ${sec.items.map(it => {
              const id = flatItems.length;
              flatItems.push(it);
              return `
                <div class="stp-copy-card">
                  <div class="stp-copy-info">
                    <div class="stp-copy-lbl">${esc(it.label)}</div>
                    <div class="stp-copy-val">${esc(it.value)}</div>
                  </div>
                  <button type="button" class="stp-copy-btn" data-copy-idx="${id}">📋 複製</button>
                </div>
              `;
            }).join('')}
          </div>
        `).join('');

    modalHostEl.innerHTML = `
      <div class="stp-backdrop" id="stp-backdrop">
        <div class="stp-modal">
          <div class="stp-modal-head" style="background:linear-gradient(135deg,#059669,#047857);">
            <h3 class="stp-modal-title">📋 重要資訊一鍵速抄卡</h3>
            <button type="button" class="stp-close-btn" id="stp-modal-close">✕</button>
          </div>
          <div class="stp-modal-body" id="stp-copy-body">
            <div style="font-size:11.5px;font-weight:700;color:#64748b;margin-bottom:12px;">
              叫計程車、查 Uber、填入境卡或報到時，點一下即可直接複製文字（已自動合併重複項目）！
            </div>
            ${bodyHtml}
          </div>
        </div>
      </div>
    `;

    document.getElementById('stp-copy-body').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-copy-idx]');
      if (!btn) return;
      const item = flatItems[Number(btn.dataset.copyIdx)];
      if (!item) return;
      copyToClipboardText(item.value).then(ok => {
        if (ok) {
          const prev = btn.textContent;
          btn.textContent = '✅ 已複製';
          btn.style.background = '#dcfce7';
          btn.style.color = '#15803d';
          btn.style.borderColor = '#86efac';
          showToast(`✅ 已複製：${item.label}`, { duration: 1800 });
          setTimeout(() => {
            btn.textContent = prev;
            btn.style.background = '';
            btn.style.color = '';
            btn.style.borderColor = '';
          }, 1500);
        }
      });
    });

    document.getElementById('stp-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'stp-backdrop') closeModal();
    });
    document.getElementById('stp-modal-close').addEventListener('click', closeModal);
  }

  // ==========================================================================
  // 10. 模組七（方案 A）：🚆 日系乘換案內風「點對點轉乘導航票卡」
  // ==========================================================================
  function renderTransitTicketModal() {
    const vm = state.vm;
    const itinerary = vm.tripData?.itinerary || [];
    const dayIdx = state.ticketDayIdx;
    const segIdx = state.ticketSegIdx;
    const day = itinerary[dayIdx];
    if (!day || !Array.isArray(day.items) || segIdx >= day.items.length - 1) {
      closeModal();
      return;
    }

    const fromItem = day.items[segIdx] || {};
    const toItem = day.items[segIdx + 1] || {};
    const transit = (day.transit && day.transit[segIdx]) ? day.transit[segIdx] : { method: '地鐵/捷運', duration: 0, steps: [] };
    const totalSegs = Math.max(0, day.items.length - 1);
    const theme = getTransitTheme(transit.method, transit.customMethod);
    const dirUrl = buildMapsDirUrl(fromItem, toItem, transit.method, vm.tripData?.destination);
    const steps = Array.isArray(transit.steps) ? transit.steps.filter(s => s && (s.text || s.icon)) : [];

    const stepsHtml = steps.length > 0
      ? `
        <div style="font-size:11.5px;font-weight:900;color:#475569;margin-bottom:10px;display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <span style="white-space:nowrap;">🚏 詳細轉乘步驟指引</span>
          <span style="background:${theme.soft};color:${theme.text};border:1px solid ${theme.border};padding:1px 8px;border-radius:999px;font-size:10px;white-space:nowrap;">共 ${steps.length} 步驟</span>
        </div>
        <div class="stp-step-list">
          ${steps.map((st, idx) => `
            <div class="stp-step-item">
              <div class="stp-step-icon" style="border-color:${theme.accent};">${esc(st.icon || '🚶')}</div>
              <div style="font-size:10px;font-weight:800;color:#64748b;margin-bottom:2px;">STEP ${idx + 1}</div>
              <div>${esc(st.text || '未填寫步驟說明')}</div>
            </div>
          `).join('')}
        </div>
      `
      : `
        <div style="background:${theme.soft};border:1px dashed ${theme.border};border-radius:14px;padding:13px 12px;text-align:center;">
          <div style="font-size:13px;font-weight:900;color:${theme.text};">💡 尚未填寫細部轉乘步驟</div>
          <div style="font-size:11.5px;font-weight:700;color:#64748b;margin-top:5px;line-height:1.55;">
            可點下方開啟 Google Maps 查詢即時路線；<br>想補記月台或出口，可在編輯模式「📝 備註」新增。
          </div>
        </div>
      `;

    modalHostEl.innerHTML = `
      <div class="stp-backdrop" id="stp-backdrop">
        <div class="stp-modal">
          <div class="stp-modal-head" style="background:${theme.grad};">
            <div style="min-width:0;">
              <div style="font-size:10.5px;font-weight:800;opacity:0.9;letter-spacing:0.4px;white-space:nowrap;">
                DAY ${dayIdx + 1} · ${esc((day.dateStr || '').split(' ')[0])}
              </div>
              <h3 class="stp-modal-title" style="margin-top:2px;">
                <span>${theme.icon}</span>
                <span>${esc(theme.label)}轉乘票卡</span>
              </h3>
            </div>
            <button type="button" class="stp-close-btn" id="stp-modal-close">✕</button>
          </div>

          <div class="stp-modal-body">
            <div class="stp-ticket-card">
              <div class="stp-ticket-route">
                <div class="stp-ticket-end">
                  <div class="stp-ticket-dot" style="background:${theme.accent};color:${theme.accent};"></div>
                  <div class="stp-ticket-end-body">
                    <span class="stp-ticket-time">出發 ${esc(fromItem.endTime || fromItem.startTime || '--:--')}</span>
                    <div class="stp-ticket-place">${esc(fromItem.activity || '起點景點')}</div>
                  </div>
                </div>

                <div class="stp-ticket-rail-wrap">
                  <div class="stp-ticket-vrail ${theme.railStyle === 'dashed' ? 'stp-dashed' : ''}"
                       style="${theme.railStyle === 'dashed' ? `border-left-color:${theme.accent};` : `background:${theme.accent};`}"></div>
                  <div class="stp-ticket-pill" style="background:${theme.soft};border-color:${theme.border};color:${theme.text};">
                    <span>${theme.icon}</span>
                    <span>${esc(theme.label)}</span>
                    <span class="stp-ticket-dur-chip" style="color:${theme.text};border:1px solid ${theme.border};">⏱️ ${esc(formatDurationCN(transit.duration))}</span>
                  </div>
                </div>

                <div class="stp-ticket-end">
                  <div class="stp-ticket-dot" style="background:#ffffff;color:${theme.accent};"></div>
                  <div class="stp-ticket-end-body">
                    <span class="stp-ticket-time" style="background:${theme.soft};color:${theme.text};">抵達 ${esc(toItem.startTime || '--:--')}</span>
                    <div class="stp-ticket-place">${esc(toItem.activity || '終點景點')}</div>
                  </div>
                </div>
              </div>

              <div class="stp-ticket-perf"></div>

              <div class="stp-ticket-steps">
                ${stepsHtml}

                <div class="stp-ticket-actions">
                  <a href="${esc(dirUrl)}" target="_blank" rel="noopener noreferrer" class="stp-btn-primary" style="background:${theme.grad};">
                    <span>🗺️</span><span>Google Maps</span>
                  </a>
                  <button type="button" id="stp-ticket-to-daymap" class="stp-btn-secondary">
                    <span>🚆</span><span>本日總動線</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div class="stp-ticket-nav">
            <button type="button" id="stp-seg-prev" class="stp-nav-btn" ${segIdx <= 0 ? 'disabled' : ''}>◀ 上一段</button>
            <span style="font-size:12px;font-weight:900;color:#475569;white-space:nowrap;">第 ${segIdx + 1} / ${totalSegs} 段</span>
            <button type="button" id="stp-seg-next" class="stp-nav-btn" ${segIdx >= totalSegs - 1 ? 'disabled' : ''}>下一段 ▶</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('stp-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'stp-backdrop') closeModal();
    });
    document.getElementById('stp-modal-close').addEventListener('click', closeModal);
    document.getElementById('stp-ticket-to-daymap').addEventListener('click', () => {
      openRouteMap(dayIdx);
    });
    document.getElementById('stp-seg-prev').addEventListener('click', () => {
      if (state.ticketSegIdx > 0) openTransitTicket(dayIdx, state.ticketSegIdx - 1);
    });
    document.getElementById('stp-seg-next').addEventListener('click', () => {
      if (state.ticketSegIdx < totalSegs - 1) openTransitTicket(dayIdx, state.ticketSegIdx + 1);
    });
  }

  // ==========================================================================
  // 11. 模組七（方案 B）：🗺️ 整日電車路線動線總覽圖（手機寬度最佳化）
  // ==========================================================================
  function renderRouteMapModal() {
    const vm = state.vm;
    const itinerary = vm.tripData?.itinerary || [];
    if (itinerary.length === 0) {
      closeModal();
      return;
    }

    const dayIdx = Math.min(Math.max(0, state.routeDayIdx), itinerary.length - 1);
    state.routeDayIdx = dayIdx;
    const day = itinerary[dayIdx] || { items: [], transit: [] };
    const items = Array.isArray(day.items) ? day.items : [];
    const transits = Array.isArray(day.transit) ? day.transit : [];
    const dayColor = day.themeColor || vm.tripData?.themeColor || '#2563eb';

    let totalMin = 0;
    let walkMin = 0;
    let rideMin = 0;
    const segCount = Math.max(0, items.length - 1);
    for (let i = 0; i < segCount; i++) {
      const tr = transits[i] || {};
      const mins = Math.max(0, parseInt(tr.duration, 10) || 0);
      totalMin += mins;
      if (tr.method === '走路') walkMin += mins;
      else rideMin += mins;
    }
    const walkPct = totalMin > 0 ? Math.round((walkMin / totalMin) * 100) : 0;
    const ridePct = totalMin > 0 ? 100 - walkPct : 0;

    let timelineHtml = '';
    if (items.length === 0) {
      timelineHtml = `
        <div style="text-align:center;padding:34px 14px;background:#ffffff;border:1.5px dashed #cbd5e1;border-radius:16px;color:#94a3b8;font-weight:800;font-size:13px;">
          Day ${dayIdx + 1} 尚未安排景點行程喔！
        </div>
      `;
    } else {
      items.forEach((item, i) => {
        const timeRange = `${item.startTime || '--:--'}${item.endTime && item.endTime !== item.startTime ? ' - ' + item.endTime : ''}`;
        const thumbHtml = (Array.isArray(item.images) && item.images.length > 0)
          ? `<img src="${esc(item.images[0])}" class="stp-station-thumb" alt="">`
          : '';
        const mapBtnHtml = item.map
          ? `<a href="${esc(item.map)}" target="_blank" rel="noopener noreferrer" class="stp-mini-btn" style="background:#eff6ff;color:#2563eb;border:1px solid #bfdbfe;padding:6px 8px;" title="開啟景點地圖">📍</a>`
          : '';

        timelineHtml += `
          <div class="stp-station-card">
            <div class="stp-station-badge" style="background:${esc(dayColor)};">${String(i + 1).padStart(2, '0')}</div>
            ${thumbHtml}
            <div class="stp-station-info">
              <div class="stp-station-time" style="color:${esc(dayColor)};">
                ${esc(item.category && item.category !== '🔵' ? item.category : '📍')} ${esc(timeRange)}
              </div>
              <div class="stp-station-name">${esc(item.activity || '未命名行程')}</div>
            </div>
            ${mapBtnHtml}
          </div>
        `;

        if (i < items.length - 1) {
          const tr = transits[i] || { method: '地鐵/捷運', duration: 0, steps: [] };
          const theme = getTransitTheme(tr.method, tr.customMethod);
          const dirUrl = buildMapsDirUrl(item, items[i + 1], tr.method, vm.tripData?.destination);
          const steps = Array.isArray(tr.steps) ? tr.steps.filter(s => s && s.text) : [];
          const stepsHtml = steps.length > 0
            ? `<div class="stp-seg-steps-list">
                ${steps.map(s => `
                  <div class="stp-seg-step-line">
                    <span style="flex-shrink:0;">${esc(s.icon || '🚶')}</span>
                    <span>${esc(s.text)}</span>
                  </div>
                `).join('')}
               </div>`
            : '';

          timelineHtml += `
            <div class="stp-seg-row">
              <div class="stp-seg-rail ${theme.railStyle === 'dashed' ? 'stp-dashed' : ''}"
                   style="${theme.railStyle === 'dashed' ? `border-left-color:${theme.accent};` : `background:${theme.accent};`}"></div>
              <div class="stp-seg-card" data-open-seg="${i}" style="background:${theme.soft};border-color:${theme.border};">
                <div class="stp-seg-head">
                  <div class="stp-seg-title" style="color:${theme.text};">
                    <span>${theme.icon}</span>
                    <span>${esc(theme.label)}</span>
                  </div>
                  <span class="stp-seg-dur" style="color:${theme.text};border-color:${theme.border};">⏱️ ${esc(formatDurationCN(tr.duration))}</span>
                </div>
                ${stepsHtml}
                <div class="stp-seg-footer">
                  <button type="button" class="stp-mini-btn" data-open-seg="${i}" style="background:${theme.accent};color:#ffffff;">🎫 票卡</button>
                  <a href="${esc(dirUrl)}" target="_blank" rel="noopener noreferrer" class="stp-mini-btn" data-stop-card="1" style="background:#ffffff;color:#1d4ed8;border:1px solid #bfdbfe;">🗺️ Google Maps</a>
                </div>
              </div>
            </div>
          `;
        }
      });

      if (items.length === 1) {
        timelineHtml += `<div style="text-align:center;font-size:11.5px;font-weight:700;color:#64748b;margin-top:10px;">本日目前只有 1 個景點，新增第 2 個景點後就會自動繪製動線！</div>`;
      }
    }

    modalHostEl.innerHTML = `
      <div class="stp-backdrop" id="stp-backdrop">
        <div class="stp-modal" style="max-width:540px;">
          <div class="stp-modal-head" style="background:linear-gradient(135deg,#1e293b,#0f172a);">
            <div style="min-width:0;">
              <h3 class="stp-modal-title">🚆 整日電車路線動線圖</h3>
              <div style="font-size:11px;font-weight:700;color:#cbd5e1;margin-top:3px;white-space:nowrap;">
                Day ${dayIdx + 1} · ${esc(day.dateStr || '')}
              </div>
              <div style="font-size:10px;font-weight:700;color:#94a3b8;margin-top:1px;">
                點擊任一段交通可開啟轉乘票卡
              </div>
            </div>
            <button type="button" class="stp-close-btn" id="stp-modal-close">✕</button>
          </div>

          <div class="stp-modal-body" id="stp-route-body">
            <div class="stp-filter-row" id="stp-route-days" style="padding-top:0;margin-bottom:10px;">
              ${itinerary.map((d, idx) => `
                <button type="button" class="stp-pill ${idx === dayIdx ? 'stp-active' : ''}" data-day="${idx}"
                        style="${idx === dayIdx ? `background:${esc(d.themeColor || dayColor)};border-color:${esc(d.themeColor || dayColor)};` : ''}">
                  Day ${idx + 1} (${esc((d.dateStr || '').split(' ')[0].slice(5))})
                </button>
              `).join('')}
            </div>

            <div class="stp-route-dash">
              <div class="stp-dash-grid">
                <div class="stp-dash-cell">
                  <div class="stp-dash-lbl">⏱️ 本日總移動</div>
                  <div class="stp-dash-val">${esc(formatDurationCompact(totalMin))}</div>
                </div>
                <div class="stp-dash-cell">
                  <div class="stp-dash-lbl">🚶 累積步行</div>
                  <div class="stp-dash-val" style="color:${walkMin >= 60 ? '#fca5a5' : '#6ee7b7'};">${esc(formatDurationCompact(walkMin))}</div>
                </div>
                <div class="stp-dash-cell">
                  <div class="stp-dash-lbl">🚆 乘車 / 開車</div>
                  <div class="stp-dash-val" style="color:#93c5fd;">${esc(formatDurationCompact(rideMin))}</div>
                </div>
              </div>
              ${totalMin > 0 ? `
                <div class="stp-ratio-bar" title="綠色為步行比例，藍色為搭車/開車比例">
                  <div style="width:${walkPct}%;background:#34d399;"></div>
                  <div style="width:${ridePct}%;background:#60a5fa;"></div>
                </div>
                <div class="stp-ratio-meta">
                  <span>🟢 步行 ${walkPct}%</span>
                  <span>🔵 乘車 ${ridePct}% · 共 ${segCount} 段</span>
                </div>
                ${walkMin >= 60 ? `<div class="stp-walk-tip">👟 今天累積步行較多，建議穿好走的鞋！</div>` : ''}
              ` : ''}
            </div>

            <div id="stp-route-timeline">
              ${timelineHtml}
            </div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('stp-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'stp-backdrop') closeModal();
    });
    document.getElementById('stp-modal-close').addEventListener('click', closeModal);

    document.getElementById('stp-route-days').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-day]');
      if (!btn) return;
      openRouteMap(Number(btn.dataset.day));
    });

    document.getElementById('stp-route-timeline').addEventListener('click', (e) => {
      if (e.target.closest('[data-stop-card]')) return;
      const segEl = e.target.closest('[data-open-seg]');
      if (!segEl) return;
      openTransitTicket(dayIdx, Number(segEl.dataset.openSeg));
    });

    const activePill = document.querySelector('#stp-route-days .stp-pill.stp-active');
    if (activePill && activePill.scrollIntoView) {
      activePill.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }

  // ==========================================================================
  // 12. 模組八：📄 飛航離線手冊 (PDF) 美學重排引擎
  // 特色：徹底隱藏所有網址、省略空欄位、清楚分行分層，電腦/平板/手機/A4 列印全自適應
  // ==========================================================================
  function generateEnhancedOfflinePdf() {
    const vm = state.vm;
    if (!vm || !vm.tripData) return;

    const opts = vm.pdfOptions || { imageMode: 'light', sections: {} };
    const sec = opts.sections || {};
    const imgMode = opts.imageMode || 'light';
    const includeVouchers = imgMode === 'light' || imgMode === 'full';
    const includePhotos = imgMode === 'full';
    const t = vm.tripData;
    const themeColor = t.themeColor || '#0284c7';

    const anySelected = Object.values(sec).some(Boolean);
    if (!anySelected) {
      if (typeof vm.customAlert === 'function') vm.customAlert('請至少勾選一個要匯出的模組喔！');
      else showToast('⚠️ 請至少勾選一個要匯出的模組', { duration: 2500 });
      return;
    }

    const fmtDateRange = typeof vm.formatDateRange === 'function'
      ? vm.formatDateRange(t.startDate, t.endDate)
      : (t.startDate && t.endDate ? `${t.startDate.replace(/-/g, '/')} ~ ${t.endDate.replace(/-/g, '/')}` : '');

    const fmtCurrency = (val, code) => {
      if (typeof vm.formatCurrency === 'function') return vm.formatCurrency(val, code);
      return `${code || 'TWD'} ${Number(val || 0).toLocaleString('zh-TW')}`;
    };

    const calcNights = (range) => {
      if (!range || !range.includes(' 至 ')) return '';
      if (typeof vm.calculateNights === 'function') return vm.calculateNights(range);
      return '';
    };

    let bodyHtml = '';

    // 1. 封面與旅程總覽
    if (sec.overview) {
      const members = Array.isArray(t.memberList) ? t.memberList : [];
      const membersHtml = members.length > 0
        ? `<div class="cover-members">
            <div class="cover-sub-lbl">同行成員</div>
            <div class="chip-wrap">${members.map(m => `<span class="cover-chip">${esc(m.avatar || '🧑')} ${esc(m.name || '未命名')}</span>`).join('')}</div>
           </div>`
        : '';
      const metaRows = [];
      if (t.destination) metaRows.push(`<div class="cover-meta-line"><span>📍</span><span>${esc(t.destination)}</span></div>`);
      if (fmtDateRange) metaRows.push(`<div class="cover-meta-line"><span>📅</span><span>${esc(fmtDateRange)}（共 ${t.itinerary?.length || 0} 天）</span></div>`);
      if (vm.companionSummaryText) metaRows.push(`<div class="cover-meta-line"><span>👥</span><span>${esc(vm.companionSummaryText)}</span></div>`);

      bodyHtml += `
        <section class="cover-card avoid-break">
          <div class="cover-badge">✈️ 飛航離線旅遊手冊</div>
          <h1 class="cover-title">${esc(t.tripName || '我的旅遊計畫')}</h1>
          <div class="cover-meta">${metaRows.join('')}</div>
          ${membersHtml}
          <div class="cover-foot">離線版產生時間：${esc(new Date().toLocaleString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }))}</div>
        </section>
      `;
    }

    // 2. 航班資訊
    if (sec.flights && Array.isArray(t.flights) && t.flights.length > 0) {
      const cards = t.flights.map(f => {
        const paxList = Array.isArray(f.passengers) ? f.passengers.filter(p => p && (p.name || p.seat || p.baggage)) : [];
        const paxHtml = paxList.length > 0
          ? `<div class="sub-block">
              <div class="sub-label">👥 旅客座位與行李</div>
              <div class="pax-grid">
                ${paxList.map(p => `
                  <div class="pax-item">
                    <div class="pax-name">${esc(p.avatar || '🧑')} ${esc(p.name || '旅客')}</div>
                    <div class="pax-detail">
                      ${p.seat ? `<span class="mono-pill">💺 ${esc(p.seat)}</span>` : ''}
                      ${p.baggage ? `<span class="mono-pill">💼 ${esc(p.baggage)}</span>` : ''}
                    </div>
                  </div>
                `).join('')}
              </div>
             </div>`
          : '';

        const imgHtml = includeVouchers && Array.isArray(f.images) && f.images.length > 0
          ? `<div class="sub-block"><div class="sub-label">🧾 航班憑證</div><div class="img-grid">${f.images.map(src => `<img src="${esc(src)}" class="voucher-img" alt="" />`).join('')}</div></div>`
          : '';

        const refs = [];
        if (f.bookingRef) refs.push(`<span class="mono-pill">代號 ${esc(f.bookingRef)}</span>`);
        if (vm.isOwner && f.orderNo) refs.push(`<span class="mono-pill">單號 ${esc(f.orderNo)}</span>`);

        return `
          <div class="card avoid-break">
            <div class="card-head-stack">
              <div class="card-head-main">
                <span class="tag">${esc(f.bound || '去程')}</span>
                ${f.depDate ? `<strong class="nowrap">${esc(f.depDate)}</strong>` : ''}
                ${f.airline ? `<span class="head-sub">${esc(f.airline)}</span>` : ''}
              </div>
              ${refs.length > 0 ? `<div class="chip-wrap">${refs.join('')}</div>` : ''}
            </div>

            <div class="flight-route">
              <div class="flight-end">
                <div class="airport-code">${esc(f.depCode || '---')}</div>
                ${f.depLoc ? `<div class="airport-name">${esc(f.depLoc)}</div>` : ''}
                <div class="big-time">${esc(f.depTime || '--:--')}</div>
              </div>
              <div class="flight-mid">
                ${f.duration ? `<div class="flight-dur">${esc(f.duration)}</div>` : ''}
                <div class="flight-line">
                  <span class="flight-dash"></span>
                  <span class="flight-plane">✈️</span>
                  <span class="flight-dash"></span>
                </div>
                ${f.aircraft ? `<div class="flight-craft">${esc(f.aircraft)}</div>` : ''}
              </div>
              <div class="flight-end">
                <div class="airport-code">${esc(f.arrCode || '---')}</div>
                ${f.arrLoc ? `<div class="airport-name">${esc(f.arrLoc)}</div>` : ''}
                <div class="big-time">${esc(f.arrTime || '--:--')}</div>
              </div>
            </div>

            ${paxHtml}
            ${imgHtml}
          </div>
        `;
      }).join('');
      bodyHtml += `<section class="section"><h2 class="sec-title">✈️ 航班資訊</h2>${cards}</section>`;
    }

    // 3. 入境卡小抄 & 緊急資訊
    if (sec.emergency && t.emergencyInfo) {
      const em = t.emergencyInfo;
      const entryFields = [];
      if (em.flightNo) entryFields.push(`<div class="kv-cell"><span class="lbl">抵達航班 Flight No.</span><div class="val">${esc(em.flightNo)}</div></div>`);
      if (em.hotelPhone) entryFields.push(`<div class="kv-cell"><span class="lbl">第一晚飯店電話</span><div class="val">${esc(em.hotelPhone)}</div></div>`);
      if (em.hotelName) entryFields.push(`<div class="kv-cell span-2"><span class="lbl">第一晚飯店名稱</span><div class="val">${esc(em.hotelName)}</div></div>`);
      const cleanHotelAddr = nl2brClean(em.hotelAddress);
      if (cleanHotelAddr) entryFields.push(`<div class="kv-cell span-2"><span class="lbl">第一晚飯店地址</span><div class="val">${cleanHotelAddr}</div></div>`);

      const qrHtml = includeVouchers && Array.isArray(em.qrImages) && em.qrImages.length > 0
        ? `<div class="sub-block"><div class="sub-label">📱 入境審查 / 海關申報 QR Code</div><div class="qr-grid">${em.qrImages.map(src => `<img src="${esc(src)}" class="qr-img" alt="" />`).join('')}</div></div>`
        : '';

      const sosFields = [];
      if (em.policeTel) sosFields.push(`<div class="kv-cell"><span class="lbl">🚓 當地報警</span><div class="val danger">${esc(em.policeTel)}</div></div>`);
      if (em.ambulanceTel) sosFields.push(`<div class="kv-cell"><span class="lbl">🚑 救護車 / 火警</span><div class="val danger">${esc(em.ambulanceTel)}</div></div>`);
      const cleanEmbassy = stripUrls(em.embassyInfo);
      sosFields.push(`<div class="kv-cell span-2"><span class="lbl">🇹🇼 駐外代表處 / 急難救助</span><div class="val">${esc(cleanEmbassy || '外交部旅外急難救助全球專線：+886-800-085-095')}</div></div>`);
      const cleanInsurance = nl2brClean(em.insuranceInfo);
      if (cleanInsurance) sosFields.push(`<div class="kv-cell span-2"><span class="lbl">🛡️ 旅平險與救援專線</span><div class="val">${cleanInsurance}</div></div>`);
      const cleanEmMemo = nl2brClean(em.memo);
      if (cleanEmMemo) sosFields.push(`<div class="kv-cell span-2"><span class="lbl">📝 緊急備忘</span><div class="val">${cleanEmMemo}</div></div>`);

      let emCards = '';
      if (entryFields.length > 0 || qrHtml) {
        emCards += `<div class="card avoid-break">${entryFields.length > 0 ? `<div class="info-grid">${entryFields.join('')}</div>` : ''}${qrHtml}</div>`;
      }
      if (sosFields.length > 0) {
        emCards += `<div class="card avoid-break"><div class="info-grid">${sosFields.join('')}</div></div>`;
      }
      if (emCards) {
        bodyHtml += `<section class="section"><h2 class="sec-title">🛂 入境卡小抄 ＆ 緊急資訊</h2>${emCards}</section>`;
      }
    }

    // 4. 住宿資訊
    if (sec.accommodations && Array.isArray(t.accommodations) && t.accommodations.length > 0) {
      const hotelCards = t.accommodations.map(h => {
        const am = h.amenities || {};
        const amList = [];
        if (am.breakfast) amList.push(am.breakfastInfo ? `☕ 早餐：${stripUrls(am.breakfastInfo)}` : '☕ 含早餐');
        if (am.hasParking) amList.push(am.parkingInfo ? `🅿️ 停車：${stripUrls(am.parkingInfo)}` : '🅿️ 免費停車');
        if (am.wifi) amList.push('📶 免費 WiFi');
        if (am.luggage) amList.push('🧳 可寄放行李');

        const voucherHtml = includeVouchers && Array.isArray(h.bookingImages) && h.bookingImages.length > 0
          ? `<div class="sub-block"><div class="sub-label">🧾 訂房憑證</div><div class="img-grid">${h.bookingImages.map(src => `<img src="${esc(src)}" class="voucher-img" alt="" />`).join('')}</div></div>`
          : '';
        const coverHtml = includePhotos && Array.isArray(h.images) && h.images.length > 0
          ? `<img src="${esc(h.images[0])}" class="hotel-thumb" alt="" />`
          : '';

        const nightsStr = calcNights(h.dateRange);
        const stayPills = [];
        if (h.dateRange) stayPills.push(`<span class="chip">📅 ${esc(h.dateRange)}${nightsStr ? `（${esc(nightsStr)}）` : ''}</span>`);
        if (h.roomType) stayPills.push(`<span class="chip">🛏️ ${esc(h.roomType)}</span>`);
        if (h.checkInTime || h.checkOutTime) {
          stayPills.push(`<span class="chip">🕒 入住 ${esc(h.checkInTime || '--:--')} ／ 退房 ${esc(h.checkOutTime || '--:--')}</span>`);
        }

        const fields = [];
        const cleanAddr = nl2brClean(h.address);
        if (cleanAddr) fields.push(`<div class="kv-cell span-2"><span class="lbl">📍 地址</span><div class="val">${cleanAddr}</div></div>`);
        if (h.phone) fields.push(`<div class="kv-cell"><span class="lbl">📞 電話</span><div class="val">${esc(h.phone)}</div></div>`);
        if (h.bookingRef) fields.push(`<div class="kv-cell"><span class="lbl">🔖 訂房代號</span><div class="val">${esc(h.bookingRef)}</div></div>`);
        if (amList.length > 0) {
          fields.push(`<div class="kv-cell span-2"><span class="lbl">✨ 飯店設施</span><div class="chip-wrap" style="margin-top:3px;">${amList.map(a => `<span class="chip chip-soft">${esc(a)}</span>`).join('')}</div></div>`);
        }
        const cleanMemo = nl2brClean(h.memo);
        if (cleanMemo) fields.push(`<div class="kv-cell span-2"><span class="lbl">📝 住宿備忘</span><div class="val memo-box">${cleanMemo}</div></div>`);

        return `
          <div class="card avoid-break">
            <div class="hotel-top">
              <div class="hotel-head-info">
                <div class="hotel-name">${esc(h.name || '未填寫飯店名稱')}</div>
                ${h.nameEn ? `<div class="hotel-en">${esc(h.nameEn)}</div>` : ''}
                ${stayPills.length > 0 ? `<div class="chip-wrap" style="margin-top:7px;">${stayPills.join('')}</div>` : ''}
              </div>
              ${coverHtml}
            </div>
            ${fields.length > 0 ? `<div class="info-grid" style="margin-top:11px;">${fields.join('')}</div>` : ''}
            ${voucherHtml}
          </div>
        `;
      }).join('');
      bodyHtml += `<section class="section"><h2 class="sec-title">🏨 飯店與住宿</h2>${hotelCards}</section>`;
    }

    // 5. 交通票券與租車
    if (sec.transports && Array.isArray(t.transports) && t.transports.length > 0) {
      const transCards = t.transports.map(tr => {
        const imgHtml = includeVouchers && Array.isArray(tr.images) && tr.images.length > 0
          ? `<div class="sub-block"><div class="sub-label">🧾 票券與憑證</div><div class="img-grid">${tr.images.map(src => `<img src="${esc(src)}" class="voucher-img" alt="" />`).join('')}</div></div>`
          : '';

        if (tr.type === '🚗 租車') {
          const refs = [];
          if (tr.rentalCompany) refs.push(`<span class="mono-pill">${esc(tr.rentalCompany)}</span>`);
          if (tr.bookingRef) refs.push(`<span class="mono-pill">確認碼 ${esc(tr.bookingRef)}</span>`);
          if (tr.orderNo) refs.push(`<span class="mono-pill">單號 ${esc(tr.orderNo)}</span>`);

          const fields = [];
          const pickTime = [tr.depDate, tr.depTime].filter(Boolean).join(' ');
          const dropTime = [tr.arrDate, tr.arrTime].filter(Boolean).join(' ');
          if (pickTime || tr.depLoc) {
            fields.push(`<div class="kv-cell"><span class="lbl">取車 Pick-up</span><div class="val">${pickTime ? `<div>${esc(pickTime)}</div>` : ''}${tr.depLoc ? `<div class="sub-val">${esc(tr.depLoc)}</div>` : ''}</div></div>`);
          }
          if (dropTime || tr.arrLoc) {
            fields.push(`<div class="kv-cell"><span class="lbl">還車 Drop-off</span><div class="val">${dropTime ? `<div>${esc(dropTime)}</div>` : ''}${tr.arrLoc ? `<div class="sub-val">${esc(tr.arrLoc)}</div>` : ''}</div></div>`);
          }
          if (tr.carModel) {
            const spec = [tr.seats ? `${tr.seats}人座` : '', tr.transmission || '自排'].filter(Boolean).join(' / ');
            fields.push(`<div class="kv-cell"><span class="lbl">車型與規格</span><div class="val">${esc(tr.carModel)}${spec ? `（${esc(spec)}）` : ''}</div></div>`);
          }
          if (tr.driverName) fields.push(`<div class="kv-cell"><span class="lbl">駕駛姓名</span><div class="val">${esc(tr.driverName)}</div></div>`);

          const branchParts = [
            tr.branchName ? `<div><strong>${esc(tr.branchName)}</strong></div>` : '',
            tr.depAddress ? `<div>${nl2brClean(tr.depAddress)}</div>` : '',
            (tr.depPhone || tr.depHours) ? `<div class="sub-val">${[tr.depPhone ? `📞 ${esc(tr.depPhone)}` : '', tr.depHours ? `⏰ ${esc(tr.depHours)}` : ''].filter(Boolean).join('　')}</div>` : ''
          ].filter(Boolean).join('');
          if (branchParts) fields.push(`<div class="kv-cell span-2"><span class="lbl">📍 營業所資訊</span><div class="val">${branchParts}</div></div>`);

          const cleanDir = nl2brClean(tr.depDirections);
          if (cleanDir) fields.push(`<div class="kv-cell span-2"><span class="lbl">🚶 步行指引</span><div class="val memo-box">${cleanDir}</div></div>`);

          return `
            <div class="card avoid-break">
              <div class="card-head-stack">
                <div class="card-head-main">
                  <span class="tag">🚗 租車</span>
                  <strong>${esc(tr.name || '自駕租車明細')}</strong>
                </div>
                ${refs.length > 0 ? `<div class="chip-wrap">${refs.join('')}</div>` : ''}
              </div>
              ${fields.length > 0 ? `<div class="info-grid">${fields.join('')}</div>` : ''}
              ${imgHtml}
            </div>
          `;
        } else {
          const refs = [];
          if (tr.dateRange || tr.depDate) refs.push(`<span class="chip">📅 ${esc(tr.dateRange || tr.depDate)}</span>`);
          if (tr.bookingRef) refs.push(`<span class="mono-pill">代號 ${esc(tr.bookingRef)}</span>`);
          if (tr.orderNo) refs.push(`<span class="mono-pill">座位 ${esc(tr.orderNo)}</span>`);

          const fields = [];
          if (tr.depTime || tr.depLoc) {
            fields.push(`<div class="kv-cell"><span class="lbl">出發</span><div class="val">${tr.depTime ? `<span class="nowrap">${esc(tr.depTime)}</span> ` : ''}${esc(tr.depLoc || '')}</div></div>`);
          }
          if (tr.arrTime || tr.arrLoc) {
            fields.push(`<div class="kv-cell"><span class="lbl">抵達</span><div class="val">${tr.arrTime ? `<span class="nowrap">${esc(tr.arrTime)}</span> ` : ''}${esc(tr.arrLoc || '')}</div></div>`);
          }
          const cleanMemo = nl2brClean(tr.memo);
          if (cleanMemo) fields.push(`<div class="kv-cell span-2"><span class="lbl">📝 備註與兌換說明</span><div class="val memo-box">${cleanMemo}</div></div>`);

          return `
            <div class="card avoid-break">
              <div class="card-head-stack">
                <div class="card-head-main">
                  <span class="tag">${esc(tr.type || '🎫 交通票券')}</span>
                  <strong>${esc(tr.name || '交通憑證')}</strong>
                </div>
                ${refs.length > 0 ? `<div class="chip-wrap">${refs.join('')}</div>` : ''}
              </div>
              ${fields.length > 0 ? `<div class="info-grid">${fields.join('')}</div>` : ''}
              ${imgHtml}
            </div>
          `;
        }
      }).join('');
      bodyHtml += `<section class="section"><h2 class="sec-title">🚅 交通票券與租車</h2>${transCards}</section>`;
    }

    // 6. 每日詳細行程
    if (sec.itinerary && Array.isArray(t.itinerary) && t.itinerary.length > 0) {
      const daysHtml = t.itinerary.map((day, dIdx) => {
        const dayColor = day.themeColor || themeColor;
        const summaryItems = (day.items || []).filter(i => i.inSummary && i.activity);
        const summaryHtml = summaryItems.length > 0
          ? `<div class="summary-bar avoid-break">
              <div class="summary-lbl">💡 本日重點動線</div>
              <div class="summary-flow">
                ${summaryItems.map((s, idx) => `
                  <span class="summary-node">${esc(s.activity)}</span>${idx < summaryItems.length - 1 ? '<span class="summary-arrow">➔</span>' : ''}
                `).join('')}
              </div>
             </div>`
          : '';

        const dayHotels = typeof vm.getHotelsForDay === 'function' ? vm.getHotelsForDay(dIdx + 1) : [];
        const dayTrans = typeof vm.getTransportsForDay === 'function' ? vm.getTransportsForDay(dIdx + 1) : [];
        const badgesHtml = (dayHotels.length > 0 || dayTrans.length > 0)
          ? `<div class="chip-wrap" style="margin-bottom:10px;">
              ${dayHotels.map(h => `<span class="chip chip-indigo">🏨 當晚住宿：${esc(h.name || '未填寫')}</span>`).join('')}
              ${dayTrans.map(tr => `<span class="chip chip-teal">🎫 ${esc(tr.name || '交通票券')}</span>`).join('')}
             </div>`
          : '';

        const itemsHtml = (day.items || []).length === 0
          ? `<div class="empty-tip">當日尚未安排行程</div>`
          : day.items.map((item, iIdx) => {
              const timeStr = `${item.startTime || '--:--'}${item.endTime && item.endTime !== item.startTime ? ' ~ ' + item.endTime : ''}`;
              const pills = [];
              if (item.bookedInfo) pills.push(`<span class="pill pill-green">✅ 已預定：${esc(stripUrls(item.bookedInfo))}</span>`);
              if (item.operatingHours) pills.push(`<span class="pill pill-orange">⏰ ${esc(stripUrls(item.operatingHours))}</span>`);
              if (Array.isArray(item.tickets) && item.tickets.length > 0) {
                item.tickets.forEach(tk => {
                  if (tk.type || tk.price) {
                    pills.push(`<span class="pill pill-pink">🎟️ ${esc(tk.type || '票價')} ${tk.price ? '$' + esc(tk.price) : ''}</span>`);
                  }
                });
              }
              const cleanMemo = nl2brClean(item.memo);
              const photoHtml = includePhotos && Array.isArray(item.images) && item.images.length > 0
                ? `<img src="${esc(item.images[0])}" class="spot-thumb" alt="" />`
                : '';

              let transitHtml = '';
              if (iIdx < day.items.length - 1 && day.transit && day.transit[iIdx]) {
                const tr = day.transit[iIdx];
                const trTheme = getTransitTheme(tr.method, tr.customMethod);
                const validSteps = Array.isArray(tr.steps)
                  ? tr.steps.map(st => ({ icon: st.icon || '🚶', text: stripUrls(st.text) })).filter(st => st.text)
                  : [];
                const stepsHtml = validSteps.length > 0
                  ? `<div class="transit-steps">
                      ${validSteps.map(st => `<div class="transit-step-row"><span>${esc(st.icon)}</span><span>${esc(st.text)}</span></div>`).join('')}
                     </div>`
                  : '';
                transitHtml = `
                  <div class="transit-wrap avoid-break">
                    <div class="transit-rail" style="background:${trTheme.accent};"></div>
                    <div class="transit-content">
                      <div class="transit-pill" style="background:${trTheme.soft};border-color:${trTheme.border};color:${trTheme.text};">
                        <span>${trTheme.icon}</span>
                        <span>${esc(trTheme.label)}</span>
                        <span class="transit-dur">${esc(formatDurationCN(tr.duration))}</span>
                      </div>
                      ${stepsHtml}
                    </div>
                  </div>
                `;
              }

              return `
                <div class="spot-card avoid-break">
                  <div class="spot-main">
                    <div class="spot-top-row">
                      <span class="spot-num" style="background:${esc(dayColor)};">${iIdx + 1}</span>
                      <span class="spot-time" style="color:${esc(dayColor)};">${esc(item.category && item.category !== '🔵' ? item.category : '📍')} ${esc(timeStr)}</span>
                    </div>
                    <div class="spot-title ${item.isImportant ? 'important' : ''}">${esc(stripUrls(item.activity) || '未命名行程')}</div>
                    ${pills.length > 0 ? `<div class="pills">${pills.join('')}</div>` : ''}
                    ${cleanMemo ? `<div class="spot-memo">${cleanMemo}</div>` : ''}
                  </div>
                  ${photoHtml}
                </div>
                ${transitHtml}
              `;
            }).join('');

        const backupsList = Array.isArray(day.backups) ? day.backups.filter(bk => bk && (bk.title || bk.memo)) : [];
        const backupsHtml = backupsList.length > 0
          ? `<div class="backup-box avoid-break">
              <div class="backup-title">☔ 當日雨天備案 ＆ 候補名單</div>
              <div class="backup-list">
                ${backupsList.map(bk => {
                  const cleanTitle = stripUrls(bk.title) || '未命名候補點';
                  const cleanMemo = nl2brClean(bk.memo);
                  return `
                    <div class="backup-item">
                      <div class="backup-head">
                        <span class="backup-tag">${esc(bk.tag || '☔ 備案')}</span>
                        <span class="backup-name">${esc(cleanTitle)}</span>
                      </div>
                      ${cleanMemo ? `<div class="backup-memo">${cleanMemo}</div>` : ''}
                    </div>
                  `;
                }).join('')}
              </div>
             </div>`
          : '';

        return `
          <div class="day-block">
            <div class="day-header avoid-break" style="border-left-color: ${esc(dayColor)};">
              <span class="day-num" style="color: ${esc(dayColor)};">Day ${dIdx + 1}</span>
              <span class="day-date">${esc(day.dateStr || '')}</span>
            </div>
            ${summaryHtml}
            ${badgesHtml}
            ${itemsHtml}
            ${backupsHtml}
          </div>
        `;
      }).join('');
      bodyHtml += `<section class="section"><h2 class="sec-title">📅 每日詳細行程</h2>${daysHtml}</section>`;
    }

    // 7. 行李清單
    if (sec.luggage && Array.isArray(t.luggage) && t.luggage.length > 0) {
      const lugHtml = t.luggage.map(cat => {
        const items = Array.isArray(cat.items) ? cat.items.filter(i => i && i.name) : [];
        if (items.length === 0) return '';
        return `
          <div class="card avoid-break">
            <div class="card-head-main" style="margin-bottom:8px;"><strong>🎒 ${esc(cat.name || '行李分類')}</strong></div>
            <div class="check-grid">
              ${items.map(i => `<div class="check-item">${i.isChecked ? '☑' : '☐'} ${esc(i.name)}</div>`).join('')}
            </div>
          </div>
        `;
      }).filter(Boolean).join('');
      if (lugHtml) bodyHtml += `<section class="section"><h2 class="sec-title">🎒 行李打包清單</h2>${lugHtml}</section>`;
    }

    // 8. 購物清單
    if (sec.shopping && Array.isArray(t.shoppingList) && t.shoppingList.length > 0) {
      const shopRows = t.shoppingList.map(item => {
        const twdVal = typeof vm.calculateShoppingItemTWD === 'function' ? vm.calculateShoppingItemTWD(item) : 0;
        const cleanMemo = nl2brClean(item.memo);
        const metaParts = [];
        if (item.store) metaParts.push(`📍 ${esc(stripUrls(item.store))}`);
        metaParts.push(`數量 × ${Number(item.qty) || 1}`);
        if (twdVal > 0) {
          const foreign = (item.currency !== 'TWD' && item.price)
            ? `（${esc(fmtCurrency((Number(item.price) || 0) * (Number(item.qty) || 1), item.currency))}）`
            : '';
          metaParts.push(`預估 ${esc(fmtCurrency(twdVal, 'TWD'))}${foreign}`);
        }
        return `
          <div class="card avoid-break shop-card">
            ${includePhotos && Array.isArray(item.images) && item.images.length > 0 ? `<img src="${esc(item.images[0])}" class="spot-thumb" alt="" />` : ''}
            <div class="shop-body">
              <div class="shop-head">
                <span class="shop-name">${item.isChecked ? '☑' : '☐'} ${esc(stripUrls(item.name) || '未命名商品')}</span>
                ${item.forWho ? `<span class="mono-pill">${esc(item.forWho)}</span>` : ''}
              </div>
              <div class="shop-meta">${metaParts.map(m => `<span class="shop-meta-item">${m}</span>`).join('')}</div>
              ${cleanMemo ? `<div class="spot-memo">${cleanMemo}</div>` : ''}
            </div>
          </div>
        `;
      }).join('');
      bodyHtml += `<section class="section"><h2 class="sec-title">🛍️ 必買伴手禮 ＆ 代購清單</h2>${shopRows}</section>`;
    }

    // 9. 花費預算明細
    if (sec.expenses && Array.isArray(t.expenses) && t.expenses.length > 0) {
      const expCards = t.expenses.map(exp => {
        const twdVal = typeof vm.calculateExpenseItemTotalTWD === 'function' ? vm.calculateExpenseItemTotalTWD(exp) : 0;
        const foreignVal = typeof vm.calculateExpenseItemTotalForeign === 'function' ? vm.calculateExpenseItemTotalForeign(exp) : 0;
        const details = (exp.details || []).map(d => {
          const lbl = typeof vm.getTypeLabel === 'function' ? vm.getTypeLabel(d.type) : d.type;
          const mult = typeof vm.getMultiplier === 'function' ? vm.getMultiplier(d.type) : 1;
          return `${lbl} ${fmtCurrency(d.price || 0, exp.currency)} × ${mult}`;
        });
        const cleanMemo = nl2brClean(exp.memo);

        return `
          <div class="exp-row avoid-break">
            <div class="exp-left">
              <div class="exp-head">
                <span class="chip chip-soft">${esc(exp.category || '其他')}</span>
                <strong class="exp-name">${esc(exp.name || '未命名花費')}</strong>
                ${exp.isIncluded === false ? `<span class="mono-pill">不計入總計</span>` : ''}
              </div>
              ${details.length > 0 ? `<div class="exp-details">${details.map(d => `<span>${esc(d)}</span>`).join('')}</div>` : ''}
              ${cleanMemo ? `<div class="spot-memo">${cleanMemo}</div>` : ''}
            </div>
            <div class="exp-right">
              <div class="exp-twd">${esc(fmtCurrency(twdVal, 'TWD'))}</div>
              ${exp.currency !== 'TWD' ? `<div class="exp-foreign">${esc(fmtCurrency(foreignVal, exp.currency))}</div>` : ''}
            </div>
          </div>
        `;
      }).join('');

      bodyHtml += `
        <section class="section">
          <h2 class="sec-title">💸 花費預算明細</h2>
          <div class="exp-total-bar avoid-break">
            <span>計入總計預估開銷</span>
            <strong>${esc(fmtCurrency(vm.totalExpense || 0, 'TWD'))}</strong>
          </div>
          <div class="exp-list">${expCards}</div>
        </section>
      `;
    }

    // 10. 常用會話小抄
    if (sec.phrases) {
      const langCode = vm.phraseLang || 'ja-JP';
      const langObj = vm.currentLangObj || { flag: '🇯🇵', name: '日語' };
      const cats = Array.isArray(vm.phraseCategories) ? vm.phraseCategories : [
        { key: 'dining', icon: '🍽️', label: '餐廳點餐' },
        { key: 'shopping', icon: '🛍️', label: '購物退稅' },
        { key: 'transport', icon: '🚇', label: '交通問路' },
        { key: 'hotel', icon: '🏨', label: '飯店住宿' },
        { key: 'emergency', icon: '🆘', label: '緊急與萬用' },
        { key: 'custom', icon: '⭐', label: '自訂收藏' }
      ];
      const langPack = PDF_PHRASES[langCode] || PDF_PHRASES['en-US'];
      let phraseBlocks = '';
      cats.forEach(cat => {
        const list = cat.key === 'custom'
          ? (Array.isArray(t.customPhrases) ? t.customPhrases : [])
          : (langPack[cat.key] || PDF_PHRASES['en-US'][cat.key] || []);
        if (list.length > 0) {
          phraseBlocks += `
            <div class="card avoid-break">
              <div class="card-head-main" style="margin-bottom:8px;"><strong>${esc(cat.icon)} ${esc(cat.label)}</strong></div>
              <div class="phrase-list">
                ${list.map(p => `
                  <div class="phrase-item">
                    <div class="phrase-zh">${esc(p.zh)}</div>
                    <div class="phrase-target">${esc(p.target)}</div>
                    ${p.romaji ? `<div class="phrase-romaji">${esc(p.romaji)}</div>` : ''}
                  </div>
                `).join('')}
              </div>
            </div>
          `;
        }
      });
      if (phraseBlocks) {
        bodyHtml += `<section class="section"><h2 class="sec-title">🗣️ 常用旅遊會話（${esc(langObj.flag)} ${esc(langObj.name)}）</h2>${phraseBlocks}</section>`;
      }
    }

    const docHtml = `<!DOCTYPE html>
<html lang="zh-TW">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(t.tripName || '旅遊離線手冊')} - 離線手冊</title>
  <style>
    @page { size: A4; margin: 11mm 12mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang TC", "Microsoft JhengHei", sans-serif;
      color: #1f2937;
      background: #f1f5f9;
      margin: 0;
      padding: 0;
      line-height: 1.55;
      -webkit-text-size-adjust: 100%;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .nowrap { white-space: nowrap; }
    .toolbar {
      position: sticky;
      top: 0;
      z-index: 99;
      background: #0f172a;
      color: #fff;
      padding: 10px 14px;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      box-shadow: 0 2px 10px rgba(15, 23, 42, 0.25);
    }
    .toolbar-title { font-size: 13px; font-weight: 800; }
    .toolbar-btns { display: flex; gap: 8px; }
    .btn-print { background: #0284c7; color: #fff; border: 0; padding: 8px 14px; border-radius: 10px; font-weight: 800; font-size: 13px; cursor: pointer; white-space: nowrap; }
    .btn-close { background: #334155; color: #fff; border: 0; padding: 8px 12px; border-radius: 10px; font-weight: 700; font-size: 13px; cursor: pointer; white-space: nowrap; }
    .page-wrap { max-width: 820px; margin: 14px auto 40px; padding: 0 12px; }
    .cover-card { background: linear-gradient(135deg, ${esc(themeColor)}, #1e293b); color: #fff; border-radius: 18px; padding: 20px 22px; margin-bottom: 20px; }
    .cover-badge { display: inline-block; background: rgba(255,255,255,0.2); padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 800; margin-bottom: 8px; }
    .cover-title { margin: 0 0 10px; font-size: 24px; font-weight: 900; line-height: 1.25; word-break: break-word; }
    .cover-meta { display: flex; flex-direction: column; gap: 4px; font-size: 13px; font-weight: 700; opacity: 0.96; }
    .cover-meta-line { display: flex; align-items: baseline; gap: 6px; }
    .cover-members { margin-top: 12px; padding-top: 10px; border-top: 1px solid rgba(255,255,255,0.2); }
    .cover-sub-lbl { font-size: 10.5px; font-weight: 800; opacity: 0.85; margin-bottom: 6px; }
    .cover-chip { background: rgba(255,255,255,0.18); color: #fff; border: 1px solid rgba(255,255,255,0.26); border-radius: 999px; padding: 2px 9px; font-size: 11.5px; font-weight: 700; white-space: nowrap; }
    .cover-foot { margin-top: 12px; font-size: 10.5px; opacity: 0.78; }
    .section { margin-bottom: 24px; }
    .sec-title { font-size: 17px; font-weight: 900; color: #0f172a; border-bottom: 2.5px solid ${esc(themeColor)}; padding-bottom: 6px; margin: 0 0 12px; break-after: avoid; page-break-after: avoid; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 13px 15px; margin-bottom: 10px; }
    .avoid-break { break-inside: avoid; page-break-inside: avoid; }
    .card-head-stack { display: flex; flex-direction: column; gap: 6px; margin-bottom: 10px; }
    .card-head-main { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; font-size: 14px; }
    .head-sub { font-size: 12.5px; font-weight: 700; color: #475569; }
    .tag { background: ${esc(themeColor)}; color: #fff; padding: 2px 9px; border-radius: 999px; font-size: 11px; font-weight: 800; white-space: nowrap; }
    .mono-pill { background: #f1f5f9; border: 1px solid #cbd5e1; color: #334155; padding: 2px 8px; border-radius: 7px; font-size: 11px; font-weight: 800; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; white-space: nowrap; }
    .chip-wrap { display: flex; flex-wrap: wrap; gap: 6px; }
    .chip { background: #ffffff; color: #1e293b; border: 1px solid #cbd5e1; border-radius: 999px; padding: 2px 9px; font-size: 11.5px; font-weight: 700; white-space: nowrap; }
    .chip-soft { background: #f8fafc; border-color: #e2e8f0; color: #334155; }
    .chip-indigo { background: #eef2ff; color: #3730a3; border-color: #c7d2fe; }
    .chip-teal { background: #f0fdfa; color: #115e59; border-color: #99f6e4; }
    .flight-route { display: flex; align-items: center; justify-content: space-between; gap: 8px; text-align: center; padding: 12px 10px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; }
    .flight-end { flex: 1; min-width: 0; }
    .flight-mid { flex: 0.9; min-width: 72px; display: flex; flex-direction: column; align-items: center; gap: 3px; }
    .airport-code { font-size: 24px; font-weight: 900; color: #2563eb; letter-spacing: 0.5px; line-height: 1.1; }
    .airport-name { font-size: 11px; color: #64748b; font-weight: 700; margin-top: 2px; word-break: break-word; }
    .big-time { font-size: 18px; font-weight: 900; color: #0f172a; margin-top: 4px; font-variant-numeric: tabular-nums; }
    .flight-dur, .flight-craft { font-size: 10.5px; font-weight: 700; color: #64748b; white-space: nowrap; }
    .flight-line { display: flex; align-items: center; width: 100%; gap: 4px; }
    .flight-dash { flex: 1; border-top: 1.5px dashed #94a3b8; }
    .flight-plane { font-size: 14px; }
    .pax-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; }
    .pax-item { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 7px 10px; display: flex; flex-direction: column; gap: 4px; }
    .pax-name { font-size: 12.5px; font-weight: 800; color: #0f172a; }
    .pax-detail { display: flex; flex-wrap: wrap; gap: 5px; }
    .info-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px 14px; }
    .kv-cell { min-width: 0; }
    .span-2 { grid-column: span 2; }
    .lbl { display: block; font-size: 10.5px; font-weight: 800; color: #64748b; margin-bottom: 2px; }
    .val { font-size: 13px; font-weight: 700; color: #111827; word-break: break-word; }
    .sub-val { font-size: 12px; font-weight: 600; color: #475569; margin-top: 2px; }
    .val.danger { color: #dc2626; font-size: 16px; font-weight: 900; }
    .memo-box { background: #f8fafc; border-left: 3px solid #94a3b8; padding: 6px 9px; border-radius: 0 8px 8px 0; font-size: 12px; color: #334155; font-weight: 600; margin-top: 3px; }
    .sub-block { margin-top: 11px; padding-top: 9px; border-top: 1px dashed #e2e8f0; }
    .sub-label { font-size: 11.5px; font-weight: 800; color: #334155; margin-bottom: 7px; }
    .qr-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .qr-img { width: 100%; max-height: 250px; object-fit: contain; border: 1px solid #e2e8f0; border-radius: 10px; background: #fff; padding: 4px; }
    .img-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .voucher-img { width: 100%; max-height: 220px; object-fit: contain; border: 1px solid #e2e8f0; border-radius: 8px; background: #f8fafc; }
    .hotel-top { display: flex; gap: 12px; align-items: flex-start; }
    .hotel-head-info { flex: 1; min-width: 0; }
    .hotel-name { font-size: 16px; font-weight: 900; color: #0f172a; line-height: 1.3; }
    .hotel-en { font-size: 12px; font-weight: 700; color: #475569; margin-top: 2px; word-break: break-word; }
    .hotel-thumb { width: 88px; height: 68px; object-fit: cover; border-radius: 10px; border: 1px solid #e2e8f0; flex-shrink: 0; }
    .day-block { margin-bottom: 22px; }
    .day-header { background: #fff; border: 1px solid #e2e8f0; border-left: 5px solid ${esc(themeColor)}; border-radius: 12px; padding: 9px 13px; margin-bottom: 9px; display: flex; align-items: baseline; flex-wrap: wrap; gap: 8px; break-after: avoid; page-break-after: avoid; }
    .day-num { font-size: 16px; font-weight: 900; white-space: nowrap; }
    .day-date { font-size: 13px; font-weight: 700; color: #475569; white-space: nowrap; }
    .summary-bar { background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 11px; padding: 8px 11px; margin-bottom: 10px; }
    .summary-lbl { font-size: 11px; font-weight: 900; color: #1d4ed8; margin-bottom: 5px; }
    .summary-flow { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; }
    .summary-node { background: #ffffff; border: 1px solid #bfdbfe; color: #1e3a8a; border-radius: 999px; padding: 2px 9px; font-size: 11.5px; font-weight: 800; }
    .summary-arrow { color: #60a5fa; font-size: 11px; font-weight: 900; }
    .spot-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 13px; padding: 11px 13px; display: flex; gap: 11px; align-items: flex-start; }
    .spot-main { flex: 1; min-width: 0; }
    .spot-top-row { display: flex; align-items: center; gap: 7px; margin-bottom: 4px; }
    .spot-num { width: 22px; height: 22px; border-radius: 999px; color: #fff; font-size: 11.5px; font-weight: 900; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .spot-time { font-size: 12.5px; font-weight: 900; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .spot-title { font-size: 15px; font-weight: 900; color: #0f172a; line-height: 1.35; word-break: break-word; }
    .spot-title.important { color: #dc2626; }
    .pills { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px; }
    .pill { font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 7px; border: 1px solid; }
    .pill-green { background: #ecfdf5; color: #047857; border-color: #a7f3d0; }
    .pill-orange { background: #fff7ed; color: #c2410c; border-color: #fed7aa; }
    .pill-pink { background: #fdf2f8; color: #be185d; border-color: #fbcfe8; }
    .spot-memo { margin-top: 7px; background: #f8fafc; border-left: 3px solid #cbd5e1; padding: 6px 9px; font-size: 12px; color: #334155; font-weight: 600; border-radius: 0 8px 8px 0; line-height: 1.5; word-break: break-word; }
    .spot-thumb { width: 72px; height: 72px; object-fit: cover; border-radius: 10px; border: 1px solid #e2e8f0; flex-shrink: 0; }
    .transit-wrap { display: flex; align-items: stretch; gap: 10px; padding: 6px 0 6px 10px; }
    .transit-rail { width: 3px; border-radius: 999px; flex-shrink: 0; opacity: 0.7; }
    .transit-content { flex: 1; min-width: 0; }
    .transit-pill { display: inline-flex; align-items: center; gap: 5px; border: 1px solid; border-radius: 999px; padding: 2px 10px; font-size: 11.5px; font-weight: 800; white-space: nowrap; }
    .transit-dur { background: rgba(255,255,255,0.85); padding: 0 6px; border-radius: 999px; font-size: 11px; }
    .transit-steps { margin-top: 5px; display: flex; flex-direction: column; gap: 3px; padding-left: 4px; }
    .transit-step-row { display: flex; align-items: flex-start; gap: 5px; font-size: 11.5px; font-weight: 600; color: #334155; line-height: 1.45; }
    .backup-box { margin-top: 10px; background: #fffbeb; border: 1px dashed #f59e0b; border-radius: 12px; padding: 10px 12px; }
    .backup-title { font-size: 12px; font-weight: 900; color: #92400e; margin-bottom: 7px; }
    .backup-list { display: flex; flex-direction: column; gap: 7px; }
    .backup-item { background: rgba(255,255,255,0.75); border: 1px solid #fde68a; border-radius: 9px; padding: 7px 9px; }
    .backup-head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    .backup-tag { background: #fef3c7; color: #92400e; border: 1px solid #fcd34d; border-radius: 999px; padding: 1px 7px; font-size: 10.5px; font-weight: 800; white-space: nowrap; }
    .backup-name { font-size: 13px; font-weight: 900; color: #78350f; }
    .backup-memo { margin-top: 4px; padding-left: 4px; font-size: 12px; font-weight: 600; color: #78350f; line-height: 1.45; word-break: break-word; }
    .check-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px 10px; font-size: 12.5px; font-weight: 700; }
    .check-item { word-break: break-word; }
    .shop-card { display: flex; gap: 11px; align-items: flex-start; }
    .shop-body { flex: 1; min-width: 0; }
    .shop-head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    .shop-name { font-size: 14px; font-weight: 900; color: #0f172a; }
    .shop-meta { display: flex; flex-wrap: wrap; gap: 4px 10px; margin-top: 5px; font-size: 12px; font-weight: 700; color: #475569; }
    .shop-meta-item { white-space: nowrap; }
    .exp-total-bar { background: #0f172a; color: #fff; border-radius: 12px; padding: 11px 15px; margin-bottom: 10px; display: flex; justify-content: space-between; align-items: center; font-size: 13px; font-weight: 800; }
    .exp-total-bar strong { font-size: 18px; color: #fde047; white-space: nowrap; }
    .exp-list { display: flex; flex-direction: column; gap: 8px; }
    .exp-row { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 11px 13px; display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
    .exp-left { flex: 1; min-width: 0; }
    .exp-head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    .exp-name { font-size: 13.5px; font-weight: 900; color: #0f172a; }
    .exp-details { display: flex; flex-wrap: wrap; gap: 4px 10px; margin-top: 5px; font-size: 11.5px; font-weight: 700; color: #475569; }
    .exp-right { text-align: right; flex-shrink: 0; }
    .exp-twd { font-size: 14.5px; font-weight: 900; color: #0f172a; white-space: nowrap; }
    .exp-foreign { font-size: 11px; font-weight: 700; color: #64748b; white-space: nowrap; margin-top: 2px; }
    .phrase-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .phrase-item { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 8px 10px; }
    .phrase-zh { font-size: 11.5px; font-weight: 700; color: #64748b; }
    .phrase-target { font-size: 13.5px; font-weight: 900; color: #0f172a; margin-top: 2px; line-height: 1.35; }
    .phrase-romaji { font-size: 10.5px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: #4f46e5; margin-top: 3px; }
    .empty-tip { font-size: 12.5px; color: #94a3b8; font-weight: 700; padding: 8px 4px; }

    @media screen and (max-width: 600px) {
      .page-wrap { margin: 10px auto 32px; padding: 0 10px; }
      .cover-card { padding: 16px 16px; border-radius: 16px; }
      .cover-title { font-size: 20px; }
      .card { padding: 12px 13px; }
      .info-grid { grid-template-columns: 1fr; gap: 9px; }
      .span-2 { grid-column: auto; }
      .pax-grid { grid-template-columns: 1fr; }
      .qr-grid, .img-grid { grid-template-columns: 1fr; }
      .check-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .phrase-list { grid-template-columns: 1fr; }
      .airport-code { font-size: 21px; }
      .big-time { font-size: 16px; }
      .spot-thumb { width: 62px; height: 62px; }
      .hotel-thumb { width: 72px; height: 58px; }
      .exp-row { flex-direction: column; gap: 8px; }
      .exp-right { width: 100%; text-align: right; padding-top: 6px; border-top: 1px dashed #e2e8f0; }
    }
    @media screen and (max-width: 390px) {
      .check-grid { grid-template-columns: 1fr; }
    }
    @media print {
      body { background: #fff; font-size: 12px; }
      .toolbar { display: none !important; }
      .page-wrap { max-width: 100%; margin: 0; padding: 0; }
      .info-grid { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
      .span-2 { grid-column: span 2 !important; }
      .pax-grid { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
      .qr-grid, .img-grid { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
      .check-grid { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }
      .phrase-list { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div class="toolbar-title">📄 飛航離線手冊（已隱藏網址並最佳化排版）</div>
    <div class="toolbar-btns">
      <button id="pdf-print-btn" class="btn-print">🖨️ 另存為 PDF</button>
      <button id="pdf-close-btn" class="btn-close">✕ 關閉</button>
    </div>
  </div>
  <div class="page-wrap">
    ${bodyHtml}
  </div>
</body>
</html>`;

    const printWin = window.open('', '_blank');
    if (printWin) {
      printWin.document.open();
      printWin.document.write(docHtml);
      printWin.document.close();
      vm.showPdfExportModal = false;

      const bindControls = () => {
        try {
          const pBtn = printWin.document.getElementById('pdf-print-btn');
          const cBtn = printWin.document.getElementById('pdf-close-btn');
          if (pBtn) pBtn.onclick = () => printWin.print();
          if (cBtn) cBtn.onclick = () => printWin.close();
        } catch (e) {}
      };
      bindControls();
      setTimeout(() => {
        bindControls();
        try { printWin.focus(); printWin.print(); } catch (e) {}
      }, 600);
    } else {
      const oldFrame = document.getElementById('offline-pdf-iframe');
      if (oldFrame) oldFrame.remove();
      const iframe = document.createElement('iframe');
      iframe.id = 'offline-pdf-iframe';
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);
      const iDoc = iframe.contentWindow.document;
      iDoc.open();
      iDoc.write(docHtml);
      iDoc.close();
      vm.showPdfExportModal = false;
      setTimeout(() => {
        try {
          iframe.contentWindow.focus();
          iframe.contentWindow.print();
        } catch (e) {
          showToast('⚠️ 無法自動開啟列印視窗，請允許彈出視窗後再試', { duration: 3000 });
        }
      }, 600);
    }
  }

  // ==========================================================================
  // 13. 全域事件掛鉤（快捷鍵、捲動回頂部、交通膠囊接管、PDF 引擎接管）
  // ==========================================================================
  function bindGlobalHooks() {
    // 1. 捲動顯示回頂部按鈕
    window.addEventListener('scroll', () => {
      if (!topBtnEl) return;
      const inTrip = state.vm && state.vm.appState === 'TRIP';
      topBtnEl.classList.toggle('stp-show', inTrip && window.scrollY > 280);
    }, { passive: true });

    // 2. 鍵盤快捷鍵（Ctrl+Z / Ctrl+Y / Escape）
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.activeModal) {
        closeModal();
        return;
      }
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) {
        return;
      }
      const isMod = e.ctrlKey || e.metaKey;
      if (!isMod) return;
      if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (state.vm && state.vm.appState === 'TRIP' && state.vm.isEditor) {
          e.preventDefault();
          undo();
        }
      } else if (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey)) {
        if (state.vm && state.vm.appState === 'TRIP' && state.vm.isEditor) {
          e.preventDefault();
          redo();
        }
      }
    });

    // 3. 捕獲階段接管行程時間軸上的交通膠囊點擊 -> 開啟「日系轉乘票卡」
    document.addEventListener('click', (e) => {
      const vm = state.vm;
      if (!vm || vm.appState !== 'TRIP' || vm.currentView !== '行程') return;
      const target = e.target;
      if (!target || !target.closest) return;

      const pill = target.closest('#app .group > div[class*="h-[30px]"] > div[class*="rounded-full"]');
      if (!pill) return;

      const groupEl = pill.closest('.group');
      if (!groupEl || !groupEl.parentElement) return;
      const allGroups = Array.from(groupEl.parentElement.children).filter(el => el.classList && el.classList.contains('group'));
      const segIdx = allGroups.indexOf(groupEl);
      if (segIdx < 0) return;

      // 精準推算 dayIdx（相容總行程與單日預覽模式）
      let dayIdx = -1;
      if (typeof vm.activeDayTab === 'number') {
        dayIdx = vm.activeDayTab;
      } else {
        let cur = groupEl.parentElement;
        while (cur && cur.id !== 'app') {
          const h3 = cur.querySelector(':scope > div > div > h3, :scope > div > h3, h3');
          if (h3) {
            const m = (h3.textContent || '').match(/Day\s*(\d+)/i);
            if (m) {
              dayIdx = parseInt(m[1], 10) - 1;
              break;
            }
          }
          cur = cur.parentElement;
        }
      }

      if (dayIdx >= 0 && vm.tripData?.itinerary?.[dayIdx]) {
        e.preventDefault();
        e.stopPropagation();
        openTransitTicket(dayIdx, segIdx);
      }
    }, true);

    // 4. 捕獲階段無侵入接管「產生手冊並匯出 PDF」按鈕 -> 改由新版美學排版引擎輸出
    document.addEventListener('click', (e) => {
      const vm = state.vm;
      if (!vm || !vm.showPdfExportModal) return;
      const target = e.target;
      if (!target || !target.closest) return;
      const btn = target.closest('#app button');
      if (!btn) return;
      if ((btn.textContent || '').includes('產生手冊並匯出 PDF')) {
        e.preventDefault();
        e.stopPropagation();
        generateEnhancedOfflinePdf();
      }
    }, true);
  }

  // ==========================================================================
  // 14. 安全啟動器：等待主程式 Vue 3 實例掛載後自動接上監聽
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
      if (p && 'tripData' in p && 'appState' in p) return p;
    }
    return null;
  }

  function attachToVue(vm) {
    state.vm = vm;
    injectStyles();
    createPluginDom();
    bindGlobalHooks();
    updateDockUI();

    // 若載入時已在行程內，立刻建立初始快照
    if (vm.appState === 'TRIP' && vm.tripData) {
      state.lastTripId = vm.currentTripId || '__current__';
      resetHistory(vm.tripData);
    }

    // 透過 Vue 3 內建 $watch 安全監聽狀態切換與資料變更
    if (typeof vm.$watch === 'function') {
      vm.$watch(() => vm.appState, (newState) => {
        updateDockUI();
        if (newState === 'TRIP' && vm.tripData) {
          state.lastTripId = vm.currentTripId || '__current__';
          resetHistory(vm.tripData);
        }
      });

      vm.$watch(() => vm.isEditor, () => updateDockUI());
      vm.$watch(() => vm.currentView, () => updateDockUI());

      vm.$watch(() => vm.currentTripId, (newId) => {
        if (vm.appState === 'TRIP' && newId !== state.lastTripId) {
          state.lastTripId = newId;
          setTimeout(() => {
            if (vm.tripData) resetHistory(vm.tripData);
          }, 200);
        }
      });

      vm.$watch(() => vm.tripData, (newVal) => {
        if (vm.appState === 'TRIP' && vm.isEditor && !vm.isSetup && !state.isRestoring) {
          scheduleSnapshot(newVal);
        }
      }, { deep: true });
    } else {
      // 安全備援輪詢（防止極端環境無 $watch）
      setInterval(() => {
        updateDockUI();
        if (vm.appState === 'TRIP' && vm.isEditor && !vm.isSetup && !state.isRestoring) {
          scheduleSnapshot(vm.tripData);
        }
      }, 800);
    }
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
