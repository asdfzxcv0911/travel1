/**
 * ============================================================================
 * 智慧旅遊計畫 - 精品旅遊雜誌風 PDF 手冊獨立外掛 (pdf-plugin.js)
 * 架構：IIFE + Vue 3 Instance Safe Hooking + Isolated Modal & Print Engine
 * 特點：完全不修改 index.html 與其他外掛，無縫接管頂部「📄 離線 PDF」按鈕
 * 內含 7 大精品手冊規格（風格 A：精品旅遊雜誌風）：
 *   1. 📖 獨立全頁手冊封面（封面視覺／日期／同行成員／每日重點速覽目錄）
 *   2. 🗓️ 嚴格分頁結構：每一天行程保證從嶄新的一頁頂端開始，內容較多時自然順延同天第 2 頁，絕不攔腰切斷單張卡片
 *   3. 🖼️ 完整印出所有照片：單圖採精巧右置並排、多圖自動排成整齊 2～3 欄相簿網格，間隔緊湊不空洞
 *   4. 🧹 零超連結淨化 ＋ 強迫症整齊跨行：徹底濾除所有 http/https/地圖短網址與殘留標籤，所有備忘與欄位整齊分層換行
 *   5. 🛡️ 印前自由決定航班隱私：匯出前可隨時勾選「隱藏訂單編號」與「旅客姓名開頭打碼 (C•••, M•••)」，不更動雲端原資料
 *   6. 🔗 完整整合各模組外掛欄位（航班多組分組色條、住宿訂房代號、行李隨身/托運與數量、花費總預算進度與人均）
 *   7. 🖨️ 智慧圖片預載等待機制：等待照片載入完成後再開啟列印另存 PDF，避免漏圖或白框
 * ============================================================================
 */
(() => {
  'use strict';

  // 防止重複載入
  if (window.__SMART_PDF_PLUGIN_LOADED__) return;
  window.__SMART_PDF_PLUGIN_LOADED__ = true;

  // ==========================================================================
  // 1. 外掛獨立狀態、配色與離線常用會話字典
  // ==========================================================================
  const GROUP_COLORS = [
    { bg: '#eff6ff', border: '#93c5fd', text: '#1d4ed8' },
    { bg: '#fdf2f8', border: '#f9a8d4', text: '#be185d' },
    { bg: '#ecfdf5', border: '#6ee7b7', text: '#047857' },
    { bg: '#fffbeb', border: '#fcd34d', text: '#b45309' },
    { bg: '#f5f3ff', border: '#c4b5fd', text: '#6d28d9' },
    { bg: '#f0fdfa', border: '#5eead4', text: '#0f766e' }
  ];

  const EXPENSE_CATEGORIES = [
    { name: '機票', icon: '✈️', color: '#3b82f6' },
    { name: '住宿', icon: '🏨', color: '#8b5cf6' },
    { name: '交通', icon: '🚅', color: '#10b981' },
    { name: '餐飲', icon: '🍔', color: '#f59e0b' },
    { name: '門票', icon: '🎟️', color: '#f43f5e' },
    { name: '購物', icon: '🛍️', color: '#ec4899' },
    { name: '娛樂', icon: '🎡', color: '#06b6d4' },
    { name: '其他', icon: '📄', color: '#64748b' }
  ];

  // 與 itinerary-plugin.js 一致的風格 A 彩色前置提示詞色票與自訂調色盤
  const PREFIX_COLOR_PALETTES = {
    sky:    { bg: '#f0f9ff', border: '#7dd3fc', text: '#0369a1' },
    indigo: { bg: '#eef2ff', border: '#a5b4fc', text: '#3730a3' },
    orange: { bg: '#fff7ed', border: '#fdba74', text: '#c2410c' },
    pink:   { bg: '#fdf2f8', border: '#f9a8d4', text: '#be185d' },
    green:  { bg: '#ecfdf5', border: '#6ee7b7', text: '#047857' },
    purple: { bg: '#f5f3ff', border: '#c4b5fd', text: '#6d28d9' }
  };

  const PREFIX_TAG_GROUPS = [
    { bg: '#f0f9ff', border: '#7dd3fc', text: '#0369a1', tags: ['停車場', '搭機', '取車', '還車', '加油/充電', '休息站', '搭車/船'] },
    { bg: '#eef2ff', border: '#a5b4fc', text: '#3730a3', tags: ['住宿', '入住', '退房', '寄放行李'] },
    { bg: '#fff7ed', border: '#fdba74', text: '#c2410c', tags: ['早餐', '午餐', '下午茶', '晚餐', '宵夜', '咖啡/甜點'] },
    { bg: '#fdf2f8', border: '#f9a8d4', text: '#be185d', tags: ['購物', '超市', '伴手禮', '藥妝', '免稅'] },
    { bg: '#ecfdf5', border: '#6ee7b7', text: '#047857', tags: ['必去', '泡湯', '夜景', '體驗'] }
  ];

  const BUILTIN_PHRASES = {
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

  const state = {
    vm: null,
    isOpen: false,
    imageMode: 'full',       // 預設 'full'（全圖文雜誌手冊）| 'light'（僅憑證 QR）| 'none'（純文字）
    hideOrderNo: false,      // 印前自由勾選：隱藏航班訂單編號
    hidePaxName: false,      // 印前自由勾選：旅客姓名開頭打碼
    sections: {
      overview: true,
      flights: true,
      emergency: true,
      accommodations: true,
      transports: true,
      itinerary: true,
      luggage: false,
      shopping: false,
      expenses: false,
      phrases: false
    },
    scrollLocked: false,
    savedScrollY: 0,
    bodyPrevOverflow: '',
    htmlPrevOverflow: '',
    toastTimer: null
  };

  let overlayRootEl = null;
  let toastEl = null;
  let modalHostEl = null;

  // ==========================================================================
  // 2. 通用淨化、格式化與資料計算工具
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

  /**
   * 徹底淨化所有超連結網址與紙本無意義的連結標籤，確保 PDF 乾淨俐落
   */
  function stripUrls(str) {
    if (str === null || str === undefined) return '';
    let s = String(str);
    // 移除 http / https / www 完整網址
    s = s.replace(/(?:https?:\/\/|www\.)[^\s<>"'）)】》」』，。；、]+/gi, '');
    // 移除常見地圖與縮網址網域
    s = s.replace(/\b(?:maps\.app\.goo\.gl|goo\.gl\/maps|g\.page|bit\.ly|tinyurl\.com|reurl\.cc|line\.me|instagram\.com|facebook\.com|youtu\.be|youtube\.com)\/[^\s<>"'）)】》」』，。；、]+/gi, '');
    // 移除殘留空括號
    s = s.replace(/[（(\[【]\s*[）)\]】]/g, '');

    const lines = s.split(/\r?\n/).map(line => {
      let l = line.replace(/\s{2,}/g, ' ').trim();
      // 若整行只剩連結類標籤則清除
      if (/^(?:🔗|🌐|🗺️)?\s*(?:google\s*maps?|maps?|url|link|web|website|官網|網站|網址|連結|地圖|地圖連結|導航|導航連結|食記|食記連結|參考|參考連結|菜單|訂位連結|預約連結)?\s*[:：\-—–|｜•·,，。、]*$/i.test(l)) {
        return '';
      }
      // 清除行尾孤立的「官網：」「連結：」標籤
      l = l.replace(/(?:🔗|🌐|🗺️)?\s*(?:google\s*maps?|maps?|url|link|官網|網站|網址|連結|地圖|地圖連結|導航|導航連結)\s*[:：]\s*$/i, '').trim();
      l = l.replace(/^[:：\-—–|｜,，、]+\s*/, '').replace(/\s*[\-—–|｜,，、]+$/, '').trim();
      return l;
    }).filter(Boolean);

    return lines.join('\n');
  }

  function nl2brClean(str) {
    const cleaned = stripUrls(str);
    if (!cleaned) return '';
    return esc(cleaned).replace(/\n/g, '<br>');
  }

  /**
   * 旅客姓名開頭打碼（例：CHEN, MING -> C•••, M•••；王大明 -> 王••）
   */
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

  function formatDurationCN(val) {
    const m = parseInt(val, 10);
    if (isNaN(m) || m <= 0) return '';
    if (m < 60) return `${m}分鐘`;
    const h = Math.floor(m / 60);
    const rm = m % 60;
    return rm > 0 ? `${h}小時${rm}分` : `${h}小時`;
  }

  function renderPrefixTagHtml(tagStr, customTags) {
    const clean = String(tagStr || '').trim();
    if (!clean) return '';
    let tone = PREFIX_COLOR_PALETTES.purple;
    const customHit = Array.isArray(customTags)
      ? customTags.find(c => c && String(c.text || '').trim() === clean)
      : null;
    if (customHit && PREFIX_COLOR_PALETTES[customHit.colorKey]) {
      tone = PREFIX_COLOR_PALETTES[customHit.colorKey];
    } else {
      for (const grp of PREFIX_TAG_GROUPS) {
        if (grp.tags.includes(clean)) {
          tone = grp;
          break;
        }
      }
    }
    return `<span class="spot-prefix-tag" style="background:${tone.bg};border-color:${tone.border};color:${tone.text};">${esc(clean)}</span>`;
  }

  function getTransitMeta(method, customMethod) {
    const label = method === '自訂' ? ((customMethod || '').trim() || '自訂交通') : (method || '地鐵/捷運');
    const map = {
      '走路':       { icon: '🚶', color: '#059669', soft: '#ecfdf5', border: '#a7f3d0' },
      '地鐵/捷運':  { icon: '🚇', color: '#2563eb', soft: '#eff6ff', border: '#bfdbfe' },
      '高鐵/新幹線':{ icon: '🚄', color: '#7c3aed', soft: '#f5f3ff', border: '#ddd6fe' },
      '台鐵/火車':  { icon: '🚂', color: '#4f46e5', soft: '#eef2ff', border: '#c7d2fe' },
      '公車/客運':  { icon: '🚌', color: '#0d9488', soft: '#f0fdfa', border: '#99f6e4' },
      '自駕':       { icon: '🚗', color: '#ea580c', soft: '#fff7ed', border: '#fed7aa' },
      '計程車':     { icon: '🚕', color: '#b45309', soft: '#fffbeb', border: '#fde68a' },
      '渡輪':       { icon: '🚢', color: '#0284c7', soft: '#f0f9ff', border: '#bae6fd' },
      '飛機':       { icon: '✈️', color: '#0369a1', soft: '#f0f9ff', border: '#7dd3fc' }
    };
    const base = map[method] || { icon: '📍', color: '#475569', soft: '#f8fafc', border: '#cbd5e1' };
    return { ...base, label };
  }

  function fmtCurrency(val, code = 'TWD') {
    const vm = state.vm;
    if (vm && typeof vm.formatCurrency === 'function') {
      return vm.formatCurrency(val, code);
    }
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

  function fmtDateRange(start, end) {
    if (state.vm && typeof state.vm.formatDateRange === 'function') {
      return state.vm.formatDateRange(start, end);
    }
    return start && end ? `${String(start).replace(/-/g, '/')} ~ ${String(end).replace(/-/g, '/')}` : '';
  }

  function calcNights(rangeStr) {
    if (!rangeStr || !String(rangeStr).includes(' 至 ')) return '';
    if (state.vm && typeof state.vm.calculateNights === 'function') {
      return state.vm.calculateNights(rangeStr);
    }
    try {
      const parts = String(rangeStr).split(' 至 ');
      const diff = Math.ceil(Math.abs(new Date(parts[1]) - new Date(parts[0])) / 86400000);
      return diff > 0 ? `共住 ${diff} 晚` : '同日退房';
    } catch (e) {
      return '';
    }
  }

  function getDayShortDate(dateStr) {
    if (!dateStr) return '';
    const m = String(dateStr).match(/(\d{1,2})\/(\d{1,2})/);
    const wk = String(dateStr).match(/星期([日一二三四五六])/);
    const md = m ? `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}` : String(dateStr).split(' ')[0];
    return wk ? `${md} (${wk[1]})` : md;
  }

  function getPaxCountTotal(tripData) {
    const pax = tripData?.expenseSettings?.pax || {};
    return (Number(pax.adult) || 0) + (Number(pax.elder) || 0) +
      (Number(pax.child) || 0) + (Number(pax.toddler) || 0) + (Number(pax.infant) || 0);
  }

  function getFlightGroups(flights) {
    const list = [];
    (flights || []).forEach(f => {
      const g = String(f?.groupName || '').trim();
      if (g && !list.includes(g)) list.push(g);
    });
    return list;
  }

  function getGroupStyle(groupName, allGroups) {
    if (!groupName) return null;
    const idx = allGroups.indexOf(groupName);
    return GROUP_COLORS[(idx >= 0 ? idx : 0) % GROUP_COLORS.length];
  }

  /**
   * 安全讀取當日住宿與交通票券，避免部分舊行程缺少欄位時拋出 TypeError
   */
  function safeGetHotelsForDay(vm, dayNum) {
    try {
      if (vm && typeof vm.getHotelsForDay === 'function' && Array.isArray(vm.tripData?.accommodations)) {
        return vm.getHotelsForDay(dayNum) || [];
      }
    } catch (e) {}
    return [];
  }

  function safeGetTransportsForDay(vm, dayNum) {
    try {
      if (vm && typeof vm.getTransportsForDay === 'function' && Array.isArray(vm.tripData?.transports)) {
        return vm.getTransportsForDay(dayNum) || [];
      }
    } catch (e) {}
    return [];
  }

  // ==========================================================================
  // 3. 獨立印前設定視窗樣式注入（#spdf-overlay-root 專屬命名空間）
  // ==========================================================================
  function injectStyles() {
    if (document.getElementById('spdf-plugin-styles')) return;
    const style = document.createElement('style');
    style.id = 'spdf-plugin-styles';
    style.textContent = `
      #spdf-overlay-root, #spdf-overlay-root * {
        box-sizing: border-box;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang TC", "Microsoft JhengHei", sans-serif;
        -webkit-tap-highlight-color: transparent;
      }

      .spdf-backdrop {
        position: fixed;
        inset: 0;
        z-index: 760;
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

      @keyframes spdfPop {
        from { opacity: 0; transform: scale(0.95) translateY(8px); }
        to { opacity: 1; transform: scale(1) translateY(0); }
      }

      .spdf-modal {
        width: 100%;
        max-width: 530px;
        max-height: 90vh;
        background: #ffffff;
        border-radius: 24px;
        overflow: hidden;
        box-shadow: 0 26px 64px rgba(15, 23, 42, 0.4);
        display: flex;
        flex-direction: column;
        animation: spdfPop 0.2s cubic-bezier(0.22, 1, 0.36, 1) forwards;
      }

      .spdf-head {
        background: linear-gradient(135deg, #0c4a6e 0%, #0284c7 60%, #1d4ed8 100%);
        color: #ffffff;
        padding: 15px 18px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-shrink: 0;
      }
      .spdf-head-title {
        margin: 0;
        font-size: 16.5px;
        font-weight: 900;
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .spdf-head-sub {
        font-size: 11px;
        font-weight: 700;
        color: #bae6fd;
        margin-top: 3px;
      }
      .spdf-close {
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
      .spdf-close:hover { background: rgba(255, 255, 255, 0.32); }

      .spdf-body {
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
      .spdf-body > * { flex-shrink: 0; }

      .spdf-card {
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 16px;
        padding: 12px 13px;
        display: flex;
        flex-direction: column;
        gap: 9px;
      }
      .spdf-card-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .spdf-card-title {
        font-size: 12px;
        font-weight: 900;
        color: #0f172a;
      }

      /* 圖片模式三格 */
      .spdf-mode-grid {
        display: grid;
        grid-template-columns: 1fr;
        gap: 7px;
      }
      @media (min-width: 520px) {
        .spdf-mode-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      }
      .spdf-mode-btn {
        text-align: left;
        border: 1.5px solid #e2e8f0;
        background: #f8fafc;
        border-radius: 13px;
        padding: 9px 10px;
        cursor: pointer;
        transition: all 0.14s ease;
      }
      .spdf-mode-btn:hover { background: #f1f5f9; }
      .spdf-mode-btn.spdf-active {
        background: #f0f9ff;
        border-color: #0284c7;
        box-shadow: 0 0 0 2px rgba(2, 132, 199, 0.15);
      }
      .spdf-mode-name {
        font-size: 12.5px;
        font-weight: 900;
        color: #0f172a;
      }
      .spdf-mode-desc {
        font-size: 10.5px;
        font-weight: 700;
        color: #64748b;
        margin-top: 2px;
        line-height: 1.35;
      }

      /* 印前隱私開關列 */
      .spdf-priv-grid {
        display: grid;
        grid-template-columns: 1fr;
        gap: 7px;
      }
      @media (min-width: 480px) {
        .spdf-priv-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
      .spdf-priv-toggle {
        border: 1.5px solid #e2e8f0;
        background: #f8fafc;
        color: #334155;
        border-radius: 12px;
        padding: 9px 11px;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 12px;
        font-weight: 900;
        transition: all 0.14s ease;
      }
      .spdf-priv-toggle.spdf-on {
        background: #0f172a;
        border-color: #0f172a;
        color: #fef08a;
      }
      .spdf-priv-sub {
        font-size: 10px;
        font-weight: 700;
        opacity: 0.78;
        margin-top: 2px;
      }

      /* 章節勾選網格 */
      .spdf-preset-btns {
        display: flex;
        gap: 5px;
      }
      .spdf-mini-btn {
        border: 1px solid #cbd5e1;
        background: #f8fafc;
        color: #475569;
        border-radius: 8px;
        padding: 3px 9px;
        font-size: 10.5px;
        font-weight: 800;
        cursor: pointer;
      }
      .spdf-mini-btn:hover { background: #e2e8f0; }

      .spdf-sec-grid {
        display: grid;
        grid-template-columns: 1fr;
        gap: 6px;
      }
      @media (min-width: 480px) {
        .spdf-sec-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
      .spdf-sec-item {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 10px;
        border-radius: 11px;
        border: 1px solid #e2e8f0;
        background: #f8fafc;
        cursor: pointer;
        font-size: 12px;
        font-weight: 800;
        color: #1e293b;
        transition: background 0.12s ease, border-color 0.12s ease;
      }
      .spdf-sec-item:hover { background: #f0f9ff; border-color: #bae6fd; }
      .spdf-sec-item input {
        width: 15px;
        height: 15px;
        accent-color: #0284c7;
        flex-shrink: 0;
        cursor: pointer;
      }

      .spdf-tip-box {
        background: #fffbeb;
        border: 1px solid #fde68a;
        border-radius: 12px;
        padding: 9px 11px;
        font-size: 11px;
        font-weight: 700;
        color: #92400e;
        line-height: 1.5;
      }

      .spdf-foot {
        padding: 12px 16px;
        background: #ffffff;
        border-top: 1px solid #e2e8f0;
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 8px;
        flex-shrink: 0;
      }
      .spdf-btn-cancel {
        border: 1.5px solid #cbd5e1;
        background: #ffffff;
        color: #475569;
        border-radius: 12px;
        padding: 9px 15px;
        font-size: 12.5px;
        font-weight: 800;
        cursor: pointer;
      }
      .spdf-btn-cancel:hover { background: #f1f5f9; }
      .spdf-btn-go {
        border: none;
        background: linear-gradient(135deg, #0284c7, #2563eb);
        color: #ffffff;
        border-radius: 12px;
        padding: 9px 18px;
        font-size: 13px;
        font-weight: 900;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        box-shadow: 0 6px 16px rgba(2, 132, 199, 0.3);
        transition: transform 0.14s ease, filter 0.14s ease;
      }
      .spdf-btn-go:hover { filter: brightness(1.06); transform: translateY(-1px); }

      /* 底部輕提示條 */
      .spdf-toast {
        position: fixed;
        left: 50%;
        bottom: 72px;
        transform: translateX(-50%) translateY(16px);
        z-index: 955;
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
      .spdf-toast.spdf-show {
        opacity: 1;
        transform: translateX(-50%) translateY(0);
      }

      @media print {
        #spdf-overlay-root { display: none !important; }
      }
    `;
    document.head.appendChild(style);
  }

  // ==========================================================================
  // 4. 建立獨立浮層容器與捲動鎖定管理
  // ==========================================================================
  function ensureOverlayDom() {
    if (document.getElementById('spdf-overlay-root')) return;
    overlayRootEl = document.createElement('div');
    overlayRootEl.id = 'spdf-overlay-root';

    toastEl = document.createElement('div');
    toastEl.className = 'spdf-toast';

    modalHostEl = document.createElement('div');
    modalHostEl.id = 'spdf-modal-host';

    overlayRootEl.appendChild(toastEl);
    overlayRootEl.appendChild(modalHostEl);
    document.body.appendChild(overlayRootEl);

    modalHostEl.addEventListener('click', handleModalClick);
    modalHostEl.addEventListener('change', handleModalChange);
  }

  function showToast(msg) {
    if (!toastEl) return;
    if (state.toastTimer) clearTimeout(state.toastTimer);
    toastEl.textContent = msg;
    toastEl.classList.add('spdf-show');
    state.toastTimer = setTimeout(() => {
      toastEl.classList.remove('spdf-show');
    }, 2400);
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

  function openPdfModal() {
    const vm = state.vm;
    if (!vm || vm.appState !== 'TRIP') return;

    // 預設帶入航班頁目前的隱私開關狀態，印前可隨時自由調整（不會更動雲端設定）
    const fp = vm.tripData?.flightPrivacy;
    state.hideOrderNo = Boolean(fp && fp.hideOrderNo);
    state.hidePaxName = Boolean(fp && fp.hidePaxName);

    // 確保非編輯者且未公開花費時，預設不勾選花費章節
    const canSeeExpense = Boolean(vm.isEditor || vm.tripData?.expenseSettings?.isPublic);
    if (!canSeeExpense) state.sections.expenses = false;

    lockScroll();
    state.isOpen = true;
    renderPdfModal();
  }

  function closePdfModal() {
    if (!state.isOpen) return;
    state.isOpen = false;
    if (modalHostEl) modalHostEl.innerHTML = '';
    unlockScroll();
  }

  // ==========================================================================
  // 5. 渲染印前設定彈窗（圖片模式 / 航班隱私開關 / 自由勾選章節）
  // ==========================================================================
  function renderPdfModal() {
    if (!modalHostEl || !state.isOpen) return;
    const vm = state.vm;
    const canSeeExpense = Boolean(vm?.isEditor || vm?.tripData?.expenseSettings?.isPublic);

    const sectionDefs = [
      { key: 'overview', label: '📌 獨立全頁封面（含每日目錄）' },
      { key: 'flights', label: '✈️ 航班登機證 ＆ 旅客座位' },
      { key: 'emergency', label: '🛂 入境卡小抄 ＆ QR Code' },
      { key: 'accommodations', label: '🏨 飯店與住宿明細（含憑證）' },
      { key: 'transports', label: '🚅 交通票券 ＆ 自駕租車' },
      { key: 'itinerary', label: '📅 每日行程（每天強制新起頁）' },
      { key: 'luggage', label: '🎒 行李清單（含隨身／托運）' },
      { key: 'shopping', label: '🛍️ 必買伴手禮 ＆ 代購清單' },
      ...(canSeeExpense ? [{ key: 'expenses', label: '💸 花費預算明細（含人均）' }] : []),
      { key: 'phrases', label: '🗣️ 常用旅遊會話小抄' }
    ];

    modalHostEl.innerHTML = `
      <div class="spdf-backdrop" data-act="close-backdrop">
        <div class="spdf-modal">
          <div class="spdf-head">
            <div>
              <h3 class="spdf-head-title">📖 匯出精品旅遊手冊 (PDF)</h3>
              <div class="spdf-head-sub">風格 A 雜誌排版 · 每天從新頁開始 · 零網址淨化 · 全圖片印出</div>
            </div>
            <button type="button" class="spdf-close" data-act="close">✕</button>
          </div>

          <div class="spdf-body">
            <!-- 1. 圖片模式 -->
            <div class="spdf-card">
              <div class="spdf-card-head">
                <span class="spdf-card-title">🖼️ 選擇圖片列印模式</span>
              </div>
              <div class="spdf-mode-grid">
                <button type="button" class="spdf-mode-btn ${state.imageMode === 'full' ? 'spdf-active' : ''}" data-act="img-mode" data-val="full">
                  <div class="spdf-mode-name">🖼️ 完整圖文手冊</div>
                  <div class="spdf-mode-desc">印出全部景點照片（多張全印）、商品圖與憑證（推薦）</div>
                </button>
                <button type="button" class="spdf-mode-btn ${state.imageMode === 'light' ? 'spdf-active' : ''}" data-act="img-mode" data-val="light">
                  <div class="spdf-mode-name">🧾 輕量憑證版</div>
                  <div class="spdf-mode-desc">只印 QR Code、航班／訂房／交通憑證，最省頁數</div>
                </button>
                <button type="button" class="spdf-mode-btn ${state.imageMode === 'none' ? 'spdf-active' : ''}" data-act="img-mode" data-val="none">
                  <div class="spdf-mode-name">📝 純文字極速版</div>
                  <div class="spdf-mode-desc">不印任何照片，檔案最小、黑白影印最清晰</div>
                </button>
              </div>
            </div>

            <!-- 2. 印前航班隱私決定（不更動原行程雲端資料） -->
            <div class="spdf-card">
              <div class="spdf-card-head">
                <span class="spdf-card-title">🛡️ 印前隱私保護（本次 PDF 生效，印給同行朋友超安心）</span>
              </div>
              <div class="spdf-priv-grid">
                <button type="button" class="spdf-priv-toggle ${state.hideOrderNo ? 'spdf-on' : ''}" data-act="toggle-hide-order">
                  <div style="text-align:left;">
                    <div>${state.hideOrderNo ? '🙈 隱藏訂單編號' : '🔐 顯示訂單編號'}</div>
                    <div class="spdf-priv-sub">${state.hideOrderNo ? 'PDF 不印出航班訂單單號' : 'PDF 會印出各組航班單號'}</div>
                  </div>
                  <span style="font-size:13px;">${state.hideOrderNo ? 'ON' : 'OFF'}</span>
                </button>
                <button type="button" class="spdf-priv-toggle ${state.hidePaxName ? 'spdf-on' : ''}" data-act="toggle-hide-name">
                  <div style="text-align:left;">
                    <div>${state.hidePaxName ? '🙈 旅客姓名打碼' : '👤 顯示完整姓名'}</div>
                    <div class="spdf-priv-sub">${state.hidePaxName ? '顯示如 C•••, M••• / 王••' : '印出完整護照英文姓名'}</div>
                  </div>
                  <span style="font-size:13px;">${state.hidePaxName ? 'ON' : 'OFF'}</span>
                </button>
              </div>
            </div>

            <!-- 3. 章節自由勾選 -->
            <div class="spdf-card">
              <div class="spdf-card-head">
                <span class="spdf-card-title">📋 自由勾選要打包的手冊章節</span>
                <div class="spdf-preset-btns">
                  <button type="button" class="spdf-mini-btn" data-act="preset" data-val="default">常用預設</button>
                  <button type="button" class="spdf-mini-btn" data-act="preset" data-val="all">全部勾選</button>
                </div>
              </div>
              <div class="spdf-sec-grid">
                ${sectionDefs.map(def => `
                  <label class="spdf-sec-item">
                    <input type="checkbox" data-sec-key="${def.key}" ${state.sections[def.key] ? 'checked' : ''} />
                    <span>${esc(def.label)}</span>
                  </label>
                `).join('')}
              </div>
            </div>

            <div class="spdf-tip-box">
              💡 <b>印出最美色彩秘訣：</b>點擊下方按鈕後會開啟 A4 雜誌手冊視窗。於瀏覽器列印視窗選「<b>另存為 PDF</b>」並勾選「<b>背景圖形</b>」，封面漸層與每日色條就會 100% 完美保留！
            </div>
          </div>

          <div class="spdf-foot">
            <button type="button" class="spdf-btn-cancel" data-act="close">取消</button>
            <button type="button" class="spdf-btn-go" data-act="generate">
              <span>🖨️</span><span>產生精品雜誌手冊 (PDF)</span>
            </button>
          </div>
        </div>
      </div>
    `;
  }

  function handleModalChange(e) {
    const inp = e.target;
    if (!inp || !inp.hasAttribute('data-sec-key')) return;
    const key = inp.getAttribute('data-sec-key');
    if (key in state.sections) {
      state.sections[key] = inp.checked;
    }
  }

  function handleModalClick(e) {
    if (e.target && e.target.getAttribute && e.target.getAttribute('data-act') === 'close-backdrop') {
      closePdfModal();
      return;
    }
    const el = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!el) return;
    const act = el.getAttribute('data-act');
    if (act === 'close-backdrop') return;

    if (act === 'close') {
      closePdfModal();
    } else if (act === 'img-mode') {
      state.imageMode = el.getAttribute('data-val') || 'full';
      renderPdfModal();
    } else if (act === 'toggle-hide-order') {
      state.hideOrderNo = !state.hideOrderNo;
      renderPdfModal();
    } else if (act === 'toggle-hide-name') {
      state.hidePaxName = !state.hidePaxName;
      renderPdfModal();
    } else if (act === 'preset') {
      const mode = el.getAttribute('data-val');
      const canSeeExpense = Boolean(state.vm?.isEditor || state.vm?.tripData?.expenseSettings?.isPublic);
      if (mode === 'all') {
        Object.keys(state.sections).forEach(k => {
          state.sections[k] = k === 'expenses' ? canSeeExpense : true;
        });
      } else {
        state.sections = {
          overview: true,
          flights: true,
          emergency: true,
          accommodations: true,
          transports: true,
          itinerary: true,
          luggage: false,
          shopping: false,
          expenses: false,
          phrases: false
        };
      }
      renderPdfModal();
    } else if (act === 'generate') {
      generateMagazinePdf();
    }
  }

  // ==========================================================================
  // 6. 風格 A：精品旅遊雜誌手冊各章節 HTML 建構器
  // ==========================================================================

  /**
   * 第 1 頁：獨立一整頁手冊封面（封面視覺 ＋ 同行成員 ＋ 每日重點速覽目錄）
   */
  function buildCoverPageHtml(t, vm, themeColor) {
    const tripName = stripUrls(t.tripName) || '我的智慧旅遊計畫';
    const dest = stripUrls(t.destination) || '專屬旅程';
    const dateRange = fmtDateRange(t.startDate, t.endDate);
    const itinerary = Array.isArray(t.itinerary) ? t.itinerary : [];
    const totalDays = itinerary.length;
    const members = Array.isArray(t.memberList) ? t.memberList : [];
    const hasCoverImg = Boolean(t.coverImage && state.imageMode !== 'none');

    // 同行成員膠囊
    const membersHtml = members.length > 0
      ? `
        <div class="cov-block">
          <div class="cov-sec-lbl">👥 同行成員 MEMBERS（${members.length} 人）</div>
          <div class="chip-wrap">
            ${members.map(m => `<span class="cov-member-chip">${esc(m.avatar || '🧑')} ${esc(m.name || '成員')}</span>`).join('')}
          </div>
        </div>
      `
      : '';

    // 每日重點速覽目錄（超過 8 天自動改為精實 2 欄，確保獨立封面穩穩容納於第 1 頁）
    const isDenseToc = itinerary.length > 8;
    const tocRowsHtml = itinerary.map((day, idx) => {
      const dayColor = day.themeColor || themeColor;
      const items = Array.isArray(day.items) ? day.items.filter(i => i && i.activity) : [];
      const summaryPicked = items.filter(i => i.inSummary);
      const highlightSource = summaryPicked.length > 0 ? summaryPicked : items.slice(0, 4);
      const highlightText = highlightSource.length > 0
        ? highlightSource.map(i => stripUrls(i.activity)).filter(Boolean).join(' ➔ ')
        : '自由探索 / 尚未排定';
      const hotels = safeGetHotelsForDay(vm, idx + 1);
      const hotelNames = hotels.map(h => stripUrls(h && h.name)).filter(Boolean).join('、');

      return `
        <div class="toc-row">
          <span class="toc-day-badge" style="background:${esc(dayColor)};">Day ${idx + 1}</span>
          <span class="toc-date">${esc(getDayShortDate(day.dateStr))}</span>
          <div class="toc-content">
            <div class="toc-spots">${esc(highlightText)}</div>
            ${hotelNames ? `<div class="toc-hotel">🏨 ${esc(hotelNames)}</div>` : ''}
          </div>
        </div>
      `;
    }).join('');

    const yearStr = (t.startDate && String(t.startDate).slice(0, 4)) || String(new Date().getFullYear());
    const genTimeStr = new Date().toLocaleString('zh-TW', {
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
    });

    return `
      <section class="booklet-page cover-page">
        <div class="cov-hero" style="background:linear-gradient(145deg, ${esc(themeColor)} 0%, #1e3a8a 52%, #0f172a 100%);">
          ${hasCoverImg ? `<img src="${esc(t.coverImage)}" class="cov-hero-img" alt="" />` : ''}
          <div class="cov-hero-overlay"></div>
          <div class="cov-hero-top">
            <span class="cov-pill">✈️ TRAVEL HANDBOOK · 離線旅遊手冊</span>
            <span class="cov-edition">${esc(yearStr)} EDITION</span>
          </div>
          <div class="cov-hero-bottom">
            <div class="cov-dest">📍 ${esc(dest)}</div>
            <h1 class="cov-title">${esc(tripName)}</h1>
            <div class="cov-meta-row">
              ${dateRange ? `<span class="cov-meta-pill">📅 ${esc(dateRange)}${totalDays > 0 ? `（共 ${totalDays} 天）` : ''}</span>` : ''}
              ${vm.companionSummaryText ? `<span class="cov-meta-pill">👥 ${esc(vm.companionSummaryText)}</span>` : ''}
            </div>
          </div>
        </div>

        <div class="cov-body">
          ${membersHtml}

          ${itinerary.length > 0 ? `
            <div class="cov-block" style="flex:1;">
              <div class="cov-toc-head">
                <span class="cov-toc-title">📋 每日重點速覽目錄</span>
                <span class="cov-toc-sub">AT A GLANCE</span>
              </div>
              <div class="toc-list ${isDenseToc ? 'toc-two-col' : ''}">
                ${tocRowsHtml}
              </div>
            </div>
          ` : ''}
        </div>

        <div class="cov-foot">
          <span>${esc(tripName)}</span>
          <span>手冊產生時間：${esc(genTimeStr)}</span>
        </div>
      </section>
    `;
  }

  /**
   * ✈️ 航班登機證章節（支援多組分組色條、印前隱私隱藏單號與打碼姓名、完整憑證圖）
   */
  function buildFlightsSectionHtml(t, includeVouchers) {
    const flights = Array.isArray(t.flights) ? t.flights.filter(Boolean) : [];
    if (flights.length === 0) return '';

    const allGroups = getFlightGroups(flights);
    const hasGroups = allGroups.length > 0;
    const hideOrder = state.hideOrderNo;
    const hideName = state.hidePaxName;

    const cardsHtml = flights.map(f => {
      const gName = String(f.groupName || '').trim();
      const gs = getGroupStyle(gName, allGroups);
      const paxList = Array.isArray(f.passengers)
        ? f.passengers.filter(p => p && (p.name || p.seat || p.baggage))
        : [];
      const imgs = includeVouchers && Array.isArray(f.images) ? f.images.filter(Boolean) : [];

      const paxHtml = paxList.length > 0
        ? `
          <div class="pax-grid">
            ${paxList.map(p => {
              const nameText = hideName ? maskPaxName(p.name) : (p.name || '旅客');
              return `
                <div class="pax-cell">
                  <div class="pax-name">${esc(p.avatar || '🧑')} ${esc(nameText)}</div>
                  <div class="pax-meta">
                    ${p.seat ? `<span>💺 ${esc(p.seat)}</span>` : ''}
                    ${p.baggage ? `<span>💼 ${esc(p.baggage)}</span>` : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `
        : '';

      const vouchersHtml = imgs.length > 0
        ? `
          <div class="sub-block">
            <div class="sub-lbl">🧾 航班憑證截圖（${imgs.length} 張）</div>
            <div class="voucher-grid ${imgs.length === 1 ? 'cols-1' : ''}">
              ${imgs.map(src => `<img src="${esc(src)}" class="voucher-img" alt="" />`).join('')}
            </div>
          </div>
        `
        : '';

      const cleanMemo = nl2brClean(f.memo);

      return `
        <div class="mag-card avoid-break">
          <div class="fl-head" style="${gs ? `background:${gs.bg};border-bottom-color:${gs.border};` : ''}">
            <div class="fl-head-left">
              ${hasGroups && gName ? `<span class="fl-group-tag" style="background:#fff;border-color:${gs.border};color:${gs.text};">${esc(gName)}</span>` : ''}
              <span class="tag-dark">${esc(f.bound || '去程')}</span>
              ${f.depDate ? `<strong class="tnum">${esc(f.depDate)}</strong>` : ''}
              ${f.airline ? `<span class="fl-airline">${esc(f.airline)}</span>` : ''}
            </div>
            <div class="fl-head-right">
              ${f.bookingRef ? `<span class="code-solid">${esc(String(f.bookingRef).toUpperCase())}</span>` : ''}
              ${(!hideOrder && f.orderNo) ? `<span class="code-outline">單號 ${esc(f.orderNo)}</span>` : ''}
            </div>
          </div>

          <div class="fl-route">
            <div class="fl-end left">
              <div class="fl-code-line">
                <span class="fl-iata">${esc((f.depCode || '---').toUpperCase())}</span>
                <span class="fl-time tnum">${esc(f.depTime || '--:--')}</span>
              </div>
              <div class="fl-loc">${esc(f.depLoc || '出發機場')}</div>
            </div>
            <div class="fl-mid">
              <div class="fl-dash-line">──── ✈️ ────</div>
              <div class="fl-dur">${esc([f.duration, f.aircraft].filter(Boolean).join(' · ') || '直飛')}</div>
            </div>
            <div class="fl-end right">
              <div class="fl-code-line right">
                <span class="fl-time tnum">${esc(f.arrTime || '--:--')}</span>
                <span class="fl-iata">${esc((f.arrCode || '---').toUpperCase())}</span>
              </div>
              <div class="fl-loc">${esc(f.arrLoc || '抵達機場')}</div>
            </div>
          </div>

          ${paxHtml}
          ${cleanMemo ? `<div class="note-line">📝 ${cleanMemo}</div>` : ''}
          ${vouchersHtml}
        </div>
      `;
    }).join('');

    const privNote = [
      hideOrder ? '🙈 已隱藏單號' : '',
      hideName ? '🙈 姓名已打碼' : ''
    ].filter(Boolean).join(' · ');

    return `
      <div class="sec-block">
        <h2 class="sec-title">
          <span>✈️ 航班登機證與旅客座位</span>
          ${privNote ? `<span class="sec-title-note">${esc(privNote)}</span>` : ''}
        </h2>
        ${cardsHtml}
      </div>
    `;
  }

  /**
   * 🛂 入境卡小抄 ＆ 🆘 緊急聯絡資訊章節（空白欄位自動由第 1 筆去程航班與第 1 晚住宿補齊）
   */
  function buildEmergencySectionHtml(t, includeVouchers) {
    const em = (t.emergencyInfo && typeof t.emergencyInfo === 'object') ? t.emergencyInfo : {};
    const flights = Array.isArray(t.flights) ? t.flights.filter(Boolean) : [];
    const hotels = Array.isArray(t.accommodations) ? t.accommodations.filter(Boolean) : [];
    const firstOut = flights.find(f => (f.bound || '去程') === '去程') || flights[0];
    const firstHotel = hotels[0];

    const flightNo = String(em.flightNo || '').trim() || String(firstOut?.bookingRef || firstOut?.flightNo || '').trim().toUpperCase();
    const hotelName = String(em.hotelName || '').trim() || [firstHotel?.nameEn, firstHotel?.name].filter(Boolean).join(' / ');
    const hotelAddress = String(em.hotelAddress || '').trim() || String(firstHotel?.address || '').trim();
    const hotelPhone = String(em.hotelPhone || '').trim() || String(firstHotel?.phone || '').trim();

    const entryCells = [];
    if (flightNo) entryCells.push(`<div class="kv"><span class="kv-lbl">抵達航班 Flight No.</span><div class="kv-val mono">${esc(flightNo)}</div></div>`);
    if (hotelPhone) entryCells.push(`<div class="kv"><span class="kv-lbl">第一晚飯店電話 Hotel Phone</span><div class="kv-val tnum">${esc(hotelPhone)}</div></div>`);
    if (hotelName) entryCells.push(`<div class="kv span-2"><span class="kv-lbl">第一晚飯店名稱 Hotel Name</span><div class="kv-val">${esc(stripUrls(hotelName))}</div></div>`);
    const cleanAddr = nl2brClean(hotelAddress);
    if (cleanAddr) entryCells.push(`<div class="kv span-2"><span class="kv-lbl">第一晚飯店地址 Hotel Address</span><div class="kv-val">${cleanAddr}</div></div>`);

    const qrList = includeVouchers && Array.isArray(em.qrImages) ? em.qrImages.filter(Boolean) : [];
    const qrHtml = qrList.length > 0
      ? `
        <div class="sub-block">
          <div class="sub-lbl">📱 入境審查 / 海關申報 QR Code（${qrList.length} 張）</div>
          <div class="qr-grid">
            ${qrList.map(src => `<img src="${esc(src)}" class="qr-img" alt="" />`).join('')}
          </div>
        </div>
      `
      : '';

    const sosCells = [];
    if (em.policeTel) sosCells.push(`<div class="kv"><span class="kv-lbl">🚓 當地報警電話</span><div class="kv-val danger tnum">${esc(em.policeTel)}</div></div>`);
    if (em.ambulanceTel) sosCells.push(`<div class="kv"><span class="kv-lbl">🚑 救護車 / 火警</span><div class="kv-val danger tnum">${esc(em.ambulanceTel)}</div></div>`);
    const cleanEmbassy = nl2brClean(em.embassyInfo);
    sosCells.push(`<div class="kv span-2"><span class="kv-lbl">🇹🇼 台灣駐當地代表處 / 急難救助</span><div class="kv-val">${cleanEmbassy || '外交部旅外國人急難救助全球免付費專線：+886-800-085-095'}</div></div>`);
    const cleanIns = nl2brClean(em.insuranceInfo);
    if (cleanIns) sosCells.push(`<div class="kv span-2"><span class="kv-lbl">🛡️ 旅平險與海外救援專線</span><div class="kv-val">${cleanIns}</div></div>`);
    const cleanMemo = nl2brClean(em.memo);
    if (cleanMemo) sosCells.push(`<div class="kv span-2"><span class="kv-lbl">📝 其他緊急備忘</span><div class="kv-val note-box">${cleanMemo}</div></div>`);

    let cards = '';
    if (entryCells.length > 0 || qrHtml) {
      cards += `<div class="mag-card pad avoid-break">${entryCells.length > 0 ? `<div class="kv-grid">${entryCells.join('')}</div>` : ''}${qrHtml}</div>`;
    }
    if (sosCells.length > 0) {
      cards += `<div class="mag-card pad avoid-break"><div class="kv-grid">${sosCells.join('')}</div></div>`;
    }
    if (!cards) return '';

    return `
      <div class="sec-block">
        <h2 class="sec-title"><span>🛂 入境卡小抄 ＆ 🆘 緊急聯絡資訊</span></h2>
        ${cards}
      </div>
    `;
  }

  /**
   * 🏨 飯店與住宿明細章節（整齊分層跨行、零網址、全照片與憑證皆可印出）
   */
  function buildAccommodationsSectionHtml(t, includeVouchers, includePhotos) {
    const hotels = Array.isArray(t.accommodations) ? t.accommodations.filter(Boolean) : [];
    if (hotels.length === 0) return '';

    const cardsHtml = hotels.map(h => {
      const am = h.amenities || {};
      const amTags = [];
      if (am.breakfast) amTags.push(am.breakfastInfo ? `☕ 早餐：${stripUrls(am.breakfastInfo)}` : '☕ 包含早餐');
      if (am.hasParking || am.parking) amTags.push(am.parkingInfo ? `🅿️ 停車：${stripUrls(am.parkingInfo)}` : '🅿️ 免費停車');
      if (am.wifi) amTags.push('📶 免費 WiFi');
      if (am.luggage) amTags.push('🧳 可寄放行李');

      const nights = calcNights(h.dateRange);
      const stars = Math.min(5, Math.max(0, Number(h.stars) || 0));
      const photos = includePhotos && Array.isArray(h.images) ? h.images.filter(Boolean) : [];
      const vouchers = includeVouchers && Array.isArray(h.bookingImages) ? h.bookingImages.filter(Boolean) : [];

      const rightThumb = photos.length === 1
        ? `<img src="${esc(photos[0])}" class="hotel-right-thumb" alt="" />`
        : '';
      const multiPhotos = photos.length > 1
        ? `
          <div class="sub-block">
            <div class="sub-lbl">🖼️ 飯店相簿（${photos.length} 張）</div>
            <div class="photo-grid ${photos.length === 2 ? 'cols-2' : 'cols-3'}">
              ${photos.map(src => `<img src="${esc(src)}" class="photo-grid-img" alt="" />`).join('')}
            </div>
          </div>
        `
        : '';
      const vouchersHtml = vouchers.length > 0
        ? `
          <div class="sub-block">
            <div class="sub-lbl">🧾 訂房憑證（${vouchers.length} 張）</div>
            <div class="voucher-grid ${vouchers.length === 1 ? 'cols-1' : ''}">
              ${vouchers.map(src => `<img src="${esc(src)}" class="voucher-img" alt="" />`).join('')}
            </div>
          </div>
        `
        : '';

      const fields = [];
      if (h.dateRange) fields.push(`<div class="kv"><span class="kv-lbl">📅 入住期間</span><div class="kv-val tnum">${esc(h.dateRange)}${nights ? `（${esc(nights)}）` : ''}</div></div>`);
      if (h.checkInTime || h.checkOutTime) fields.push(`<div class="kv"><span class="kv-lbl">🕒 入退時間</span><div class="kv-val tnum">入住 ${esc(h.checkInTime || '--:--')} ／ 退房 ${esc(h.checkOutTime || '--:--')}</div></div>`);
      if (h.roomType) fields.push(`<div class="kv"><span class="kv-lbl">🛏️ 預訂房型</span><div class="kv-val">${esc(stripUrls(h.roomType))}</div></div>`);
      if (h.bookingRef) fields.push(`<div class="kv"><span class="kv-lbl">🔖 訂房確認代號</span><div class="kv-val mono">${esc(h.bookingRef)}</div></div>`);
      if (h.phone) fields.push(`<div class="kv"><span class="kv-lbl">📞 聯絡電話</span><div class="kv-val tnum">${esc(h.phone)}</div></div>`);
      const cleanAddr = nl2brClean(h.address);
      if (cleanAddr) fields.push(`<div class="kv span-2"><span class="kv-lbl">📍 飯店地址</span><div class="kv-val">${cleanAddr}</div></div>`);
      if (amTags.length > 0) {
        fields.push(`<div class="kv span-2"><span class="kv-lbl">✨ 飯店設施與服務</span><div class="kv-val">${esc(amTags.join('　｜　'))}</div></div>`);
      }

      const cleanMemo = nl2brClean(h.memo);

      return `
        <div class="mag-card pad avoid-break">
          <div class="hotel-top">
            <div style="flex:1;min-width:0;">
              <div class="hotel-title">
                <span>${esc(stripUrls(h.name) || '未填寫飯店名稱')}</span>
                ${stars > 0 ? `<span class="stars">${'★'.repeat(stars)}</span>` : ''}
              </div>
              ${h.nameEn ? `<div class="hotel-en">${esc(stripUrls(h.nameEn))}</div>` : ''}
            </div>
            ${rightThumb}
          </div>
          ${fields.length > 0 ? `<div class="kv-grid" style="margin-top:9px;">${fields.join('')}</div>` : ''}
          ${cleanMemo ? `<div class="note-line">📝 ${cleanMemo}</div>` : ''}
          ${multiPhotos}
          ${vouchersHtml}
        </div>
      `;
    }).join('');

    return `
      <div class="sec-block">
        <h2 class="sec-title"><span>🏨 飯店與住宿資訊</span></h2>
        ${cardsHtml}
      </div>
    `;
  }

  /**
   * 🚅 交通票券與自駕租車章節
   */
  function buildTransportsSectionHtml(t, includeVouchers) {
    const list = Array.isArray(t.transports) ? t.transports.filter(Boolean) : [];
    if (list.length === 0) return '';

    const cardsHtml = list.map(tr => {
      const imgs = includeVouchers && Array.isArray(tr.images) ? tr.images.filter(Boolean) : [];
      const vouchersHtml = imgs.length > 0
        ? `
          <div class="sub-block">
            <div class="sub-lbl">🧾 交通憑證與 QR Code（${imgs.length} 張）</div>
            <div class="voucher-grid ${imgs.length === 1 ? 'cols-1' : ''}">
              ${imgs.map(src => `<img src="${esc(src)}" class="voucher-img" alt="" />`).join('')}
            </div>
          </div>
        `
        : '';

      if (tr.type === '🚗 租車') {
        const fields = [];
        const pick = [tr.depDate, tr.depTime].filter(Boolean).join(' ');
        const drop = [tr.arrDate, tr.arrTime].filter(Boolean).join(' ');
        if (pick || tr.depLoc) {
          fields.push(`<div class="kv"><span class="kv-lbl">取車 Pick-up</span><div class="kv-val">${pick ? `<div class="tnum">${esc(pick)}</div>` : ''}${tr.depLoc ? `<div class="kv-sub">${esc(stripUrls(tr.depLoc))}</div>` : ''}</div></div>`);
        }
        if (drop || tr.arrLoc) {
          fields.push(`<div class="kv"><span class="kv-lbl">還車 Drop-off</span><div class="kv-val">${drop ? `<div class="tnum">${esc(drop)}</div>` : ''}${tr.arrLoc ? `<div class="kv-sub">${esc(stripUrls(tr.arrLoc))}</div>` : ''}</div></div>`);
        }
        if (tr.carModel) {
          const spec = [tr.seats ? `${tr.seats}人座` : '', tr.luggageCapacity ? `${tr.luggageCapacity}件行李` : '', tr.transmission || '自排'].filter(Boolean).join(' / ');
          fields.push(`<div class="kv"><span class="kv-lbl">預訂車型與規格</span><div class="kv-val">${esc(stripUrls(tr.carModel))}${spec ? `（${esc(spec)}）` : ''}</div></div>`);
        }
        if (tr.driverName) fields.push(`<div class="kv"><span class="kv-lbl">駕駛姓名</span><div class="kv-val">${esc(tr.driverName)}</div></div>`);

        const branchLines = [
          tr.branchName ? `<strong>${esc(stripUrls(tr.branchName))}</strong>` : '',
          tr.depAddress ? nl2brClean(tr.depAddress) : '',
          (tr.depPhone || tr.depHours) ? [tr.depPhone ? `📞 ${esc(tr.depPhone)}` : '', tr.depHours ? `⏰ ${esc(tr.depHours)}` : ''].filter(Boolean).join('　｜　') : ''
        ].filter(Boolean).join('<br>');
        if (branchLines) fields.push(`<div class="kv span-2"><span class="kv-lbl">📍 營業所聯絡資訊</span><div class="kv-val">${branchLines}</div></div>`);

        const cleanDir = nl2brClean(tr.depDirections);

        return `
          <div class="mag-card pad avoid-break">
            <div class="tr-head">
              <div class="tr-head-left">
                <span class="tag-teal">🚗 自駕租車</span>
                <strong>${esc(stripUrls(tr.name) || '自駕租車明細')}</strong>
              </div>
              <div class="fl-head-right">
                ${tr.rentalCompany ? `<span class="code-outline">${esc(tr.rentalCompany)}</span>` : ''}
                ${tr.bookingRef ? `<span class="code-solid">確認碼 ${esc(tr.bookingRef)}</span>` : ''}
                ${tr.orderNo ? `<span class="code-outline">單號 ${esc(tr.orderNo)}</span>` : ''}
              </div>
            </div>
            ${fields.length > 0 ? `<div class="kv-grid" style="margin-top:9px;">${fields.join('')}</div>` : ''}
            ${cleanDir ? `<div class="note-line">🚶 步行指引：${cleanDir}</div>` : ''}
            ${vouchersHtml}
          </div>
        `;
      } else {
        const fields = [];
        if (tr.dateRange || tr.depDate) fields.push(`<div class="kv span-2"><span class="kv-lbl">📅 搭乘 / 有效日期</span><div class="kv-val tnum">${esc(tr.dateRange || tr.depDate)}</div></div>`);
        if (tr.depTime || tr.depLoc) fields.push(`<div class="kv"><span class="kv-lbl">出發 Departure</span><div class="kv-val">${tr.depTime ? `<strong class="tnum">${esc(tr.depTime)}</strong>　` : ''}${esc(stripUrls(tr.depLoc || '-'))}</div></div>`);
        if (tr.arrTime || tr.arrLoc) fields.push(`<div class="kv"><span class="kv-lbl">抵達 Arrival</span><div class="kv-val">${tr.arrTime ? `<strong class="tnum">${esc(tr.arrTime)}</strong>　` : ''}${esc(stripUrls(tr.arrLoc || '-'))}</div></div>`);
        const cleanMemo = nl2brClean(tr.memo);

        return `
          <div class="mag-card pad avoid-break">
            <div class="tr-head">
              <div class="tr-head-left">
                <span class="tag-teal">${esc(tr.type || '🎫 交通票券')}</span>
                <strong>${esc(stripUrls(tr.name) || '交通憑證')}</strong>
              </div>
              <div class="fl-head-right">
                ${tr.bookingRef ? `<span class="code-solid">代號 ${esc(tr.bookingRef)}</span>` : ''}
                ${tr.orderNo ? `<span class="code-outline">座位 ${esc(tr.orderNo)}</span>` : ''}
              </div>
            </div>
            ${fields.length > 0 ? `<div class="kv-grid" style="margin-top:9px;">${fields.join('')}</div>` : ''}
            ${cleanMemo ? `<div class="note-line">📝 ${cleanMemo}</div>` : ''}
            ${vouchersHtml}
          </div>
        `;
      }
    }).join('');

    return `
      <div class="sec-block">
        <h2 class="sec-title"><span>🚅 交通票券與自駕租車</span></h2>
        ${cardsHtml}
      </div>
    `;
  }

  /**
   * 📅 每日詳細行程章節：
   *   - 每一天強制從新的一頁頂端開始 (page-break-before: always)
   *   - 緊湊不空洞、該跨行就跨行、所有圖片皆完整印出（1張右置並排，2張以上整齊網格全印）
   *   - 若單天行程或照片較多，自然順延至該天第 2 頁，單站絕不切半
   */
  function buildItineraryPagesHtml(t, vm, themeColor, includePhotos) {
    const itinerary = Array.isArray(t.itinerary) ? t.itinerary : [];
    if (itinerary.length === 0) return '';

    const tripName = stripUrls(t.tripName) || '旅遊手冊';

    return itinerary.map((day, dIdx) => {
      const dayColor = day.themeColor || themeColor;
      const items = Array.isArray(day.items) ? day.items : [];
      const transits = Array.isArray(day.transit) ? day.transit : [];
      const hotels = safeGetHotelsForDay(vm, dIdx + 1);
      const dayTrans = safeGetTransportsForDay(vm, dIdx + 1);

      const summaryPicked = items.filter(i => i && i.inSummary && i.activity);
      const summaryText = summaryPicked.map(i => stripUrls(i.activity)).filter(Boolean).join(' ➔ ');

      const spotsHtml = items.length === 0
        ? `<div class="empty-tip">當日尚未安排行程</div>`
        : items.map((item, iIdx) => {
            if (!item) return '';
            const tStart = item.startTime || '--:--';
            const tEnd = (item.endTime && item.endTime !== item.startTime) ? item.endTime : '';
            const catIcon = (item.category && item.category !== '🔵') ? item.category : '📍';
            const title = stripUrls(item.activity) || '未命名行程';

            const pills = [];
            if (item.bookedInfo && item.bookedInfo !== false) {
              const b = stripUrls(item.bookedInfo);
              if (b) pills.push(`<span class="pill pill-green">✅ 已預定：${esc(b)}</span>`);
            }
            if (item.operatingHours && item.operatingHours !== false) {
              const h = stripUrls(item.operatingHours);
              if (h) pills.push(`<span class="pill pill-orange">⏰ ${esc(h)}</span>`);
            }
            if (Array.isArray(item.tickets) && item.tickets.length > 0) {
              item.tickets.forEach(tk => {
                if (tk && (tk.type || tk.price)) {
                  pills.push(`<span class="pill pill-pink">🎟️ ${esc(tk.type || '票價')}${tk.price ? ` $${esc(tk.price)}` : ''}</span>`);
                }
              });
            }

            const cleanMemo = nl2brClean(item.memo);

            // 完整印出該景點所有圖片（1張右置節省高度；2張以上下方整齊網格全印！）
            const imgs = includePhotos && Array.isArray(item.images) ? item.images.filter(Boolean) : [];
            const singleRightImg = imgs.length === 1
              ? `<img src="${esc(imgs[0])}" class="spot-single-img" style="object-position:${esc(item.focus || 'center')};" alt="" />`
              : '';
            const multiImgsHtml = imgs.length > 1
              ? `
                <div class="spot-photo-grid ${imgs.length === 2 ? 'cols-2' : 'cols-3'}">
                  ${imgs.map(src => `<img src="${esc(src)}" class="spot-grid-img" alt="" />`).join('')}
                </div>
              `
              : '';

            // 兩站間的緊湊交通接軌列（方案 A：0 分鐘且無轉乘步驟時自動隱藏，僅保留緊湊間距）
            let transitHtml = '';
            if (iIdx < items.length - 1 && transits[iIdx]) {
              const tr = transits[iIdx];
              const durMins = Math.max(0, parseInt(tr.duration, 10) || 0);
              const trMeta = getTransitMeta(tr.method, tr.customMethod);
              const durText = formatDurationCN(durMins);
              const validSteps = Array.isArray(tr.steps)
                ? tr.steps
                    .filter(Boolean)
                    .map(st => ({ icon: st.icon || '•', text: stripUrls(st.text) }))
                    .filter(st => st.text)
                : [];

              if (durMins <= 0 && validSteps.length === 0) {
                transitHtml = `<div class="tr-gap"></div>`;
              } else {
                transitHtml = `
                  <div class="tr-connector avoid-break">
                    <div class="tr-rail" style="background:${trMeta.color};"></div>
                    <div class="tr-body">
                      <div class="tr-pill" style="background:${trMeta.soft};border-color:${trMeta.border};color:${trMeta.color};">
                        <span>${trMeta.icon}</span>
                        <span>${esc(trMeta.label)}</span>
                        ${durText ? `<span class="tr-dur tnum">${esc(durText)}</span>` : ''}
                      </div>
                      ${validSteps.length > 0 ? `
                        <div class="tr-steps">
                          ${validSteps.map(st => `<div class="tr-step-row"><span>${esc(st.icon)}</span><span>${esc(st.text)}</span></div>`).join('')}
                        </div>
                      ` : ''}
                    </div>
                  </div>
                `;
              }
            } else if (iIdx < items.length - 1) {
              transitHtml = `<div class="tr-gap"></div>`;
            }

            return `
              <div class="spot-block">
                <div class="spot-card avoid-break">
                  <div class="spot-time-col">
                    <span class="spot-seq" style="background:${esc(dayColor)};">${String(iIdx + 1).padStart(2, '0')}</span>
                    <div class="spot-t1 tnum">${esc(tStart)}</div>
                    ${tEnd ? `<div class="spot-t2 tnum">${esc(tEnd)}</div>` : ''}
                  </div>

                  <div class="spot-main">
                    <div class="spot-top-flex">
                      <div class="spot-text-col">
                        <div class="spot-title ${item.isImportant ? 'important' : ''}">
                          <span class="spot-cat">${esc(catIcon)}</span>${renderPrefixTagHtml(item.prefixTag, t.customPrefixTags)}${item.isImportant ? '<span class="spot-star">⭐</span>' : ''}${esc(title)}
                        </div>
                        ${pills.length > 0 ? `<div class="pills">${pills.join('')}</div>` : ''}
                        ${cleanMemo ? `<div class="spot-memo">${cleanMemo}</div>` : ''}
                      </div>
                      ${singleRightImg}
                    </div>
                    ${multiImgsHtml}
                  </div>
                </div>
                ${transitHtml}
              </div>
            `;
          }).join('');

      // 當日雨天備案 & 候補名單
      const backups = Array.isArray(day.backups) ? day.backups.filter(b => b && (b.title || b.memo)) : [];
      const backupsHtml = backups.length > 0
        ? `
          <div class="backup-box avoid-break">
            <div class="backup-head">☔ 當日雨天備案 ＆ 候補口袋名單</div>
            <div class="backup-grid">
              ${backups.map(bk => {
                const bTitle = stripUrls(bk.title) || '候補景點';
                const bMemo = nl2brClean(bk.memo);
                return `
                  <div class="backup-card">
                    <div class="backup-title"><span class="backup-tag">${esc(bk.tag || '備案')}</span> ${esc(bTitle)}</div>
                    ${bMemo ? `<div class="backup-memo">${bMemo}</div>` : ''}
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        `
        : '';

      return `
        <section class="booklet-page day-page">
          <div class="running-head">
            <span>${esc(tripName)}</span>
            <span>DAY ${dIdx + 1} · ${esc(day.dateStr || '')}</span>
          </div>

          <div class="day-hero avoid-break" style="border-color:${esc(dayColor)}45;background:${esc(dayColor)}12;">
            <div class="day-hero-top">
              <div class="day-hero-left">
                <span class="day-badge" style="background:${esc(dayColor)};">Day ${dIdx + 1}</span>
                <span class="day-date-lbl tnum">${esc(day.dateStr || '')}</span>
              </div>
              ${(hotels.length > 0 || dayTrans.length > 0) ? `
                <div class="day-hero-chips">
                  ${hotels.map(h => `<span class="mini-chip indigo">🏨 ${esc(stripUrls(h.name) || '住宿')}</span>`).join('')}
                  ${dayTrans.map(tr => `<span class="mini-chip teal">🎫 ${esc(stripUrls(tr.name) || '票券')}</span>`).join('')}
                </div>
              ` : ''}
            </div>
            ${summaryText ? `
              <div class="day-hero-summary" style="border-top-color:${esc(dayColor)}30;">
                <strong style="color:${esc(dayColor)};">💡 本日動線：</strong>${esc(summaryText)}
              </div>
            ` : ''}
          </div>

          <div class="day-spots-wrap">
            ${spotsHtml}
          </div>

          ${backupsHtml}
        </section>
      `;
    }).join('');
  }

  /**
   * 🎒 行李打包清單章節（整合 luggage-plugin.js 隨身/托運標記與數量）
   */
  function buildLuggageSectionHtml(t) {
    const cats = Array.isArray(t.luggage) ? t.luggage.filter(c => c && Array.isArray(c.items) && c.items.length > 0) : [];
    if (cats.length === 0) return '';

    const cardsHtml = cats.map(cat => {
      const items = cat.items.filter(i => i && i.name);
      if (items.length === 0) return '';
      return `
        <div class="mag-card pad avoid-break">
          <div class="cat-sub-head">🎒 ${esc(cat.name || '行李分類')}（${items.length} 項）</div>
          <div class="check-grid">
            ${items.map(i => {
              const qty = Math.max(1, Number(i.qty) || 1);
              const carry = i.carryType === 'carry'
                ? '<span class="badge-carry">隨身</span>'
                : (i.carryType === 'checked' ? '<span class="badge-hold">托運</span>' : '');
              return `
                <div class="check-cell">
                  <span class="chk-box">${i.isChecked ? '☑' : '☐'}</span>
                  <span class="chk-name">${esc(i.name)}${qty > 1 ? ` ×${qty}` : ''}</span>
                  ${carry}
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }).filter(Boolean).join('');

    if (!cardsHtml) return '';
    return `
      <div class="sec-block">
        <h2 class="sec-title"><span>🎒 行李打包清單</span></h2>
        ${cardsHtml}
      </div>
    `;
  }

  /**
   * 🛍️ 必買伴手禮 ＆ 代購清單章節（完整印出所有商品參考圖）
   */
  function buildShoppingSectionHtml(t, vm, includePhotos) {
    const list = Array.isArray(t.shoppingList) ? t.shoppingList.filter(Boolean) : [];
    if (list.length === 0) return '';

    const calcTWD = (item) => {
      if (typeof vm.calculateShoppingItemTWD === 'function') return vm.calculateShoppingItemTWD(item);
      const p = Number(item.price) || 0;
      const q = Math.max(1, Number(item.qty) || 1);
      const r = Number(item.exchangeRate) || 1;
      return p * q * r;
    };

    const totalTWD = list.reduce((s, i) => s + calcTWD(i), 0);

    const rowsHtml = list.map(item => {
      const twdVal = calcTWD(item);
      const qty = Math.max(1, Number(item.qty) || 1);
      const curr = item.currency || 'TWD';
      const foreignVal = (Number(item.price) || 0) * qty;
      const imgs = includePhotos && Array.isArray(item.images) ? item.images.filter(Boolean) : [];
      const cleanMemo = nl2brClean(item.memo);

      const singleThumb = imgs.length === 1 ? `<img src="${esc(imgs[0])}" class="shop-thumb" alt="" />` : '';
      const multiImgs = imgs.length > 1
        ? `<div class="spot-photo-grid ${imgs.length === 2 ? 'cols-2' : 'cols-3'}" style="margin-top:6px;">${imgs.map(src => `<img src="${esc(src)}" class="spot-grid-img" alt="" />`).join('')}</div>`
        : '';

      return `
        <div class="mag-card pad avoid-break">
          <div class="shop-row">
            ${singleThumb}
            <div style="flex:1;min-width:0;">
              <div class="shop-head">
                <span class="shop-title">${item.isChecked ? '☑' : '☐'} ${esc(stripUrls(item.name) || '未命名商品')}</span>
                ${item.forWho ? `<span class="code-outline">🏷️ ${esc(item.forWho)}</span>` : ''}
              </div>
              <div class="shop-meta">
                ${item.store ? `<span>📍 ${esc(stripUrls(item.store))}</span>` : ''}
                <span>數量 × ${qty}</span>
                ${twdVal > 0 ? `<strong class="tnum">預估 ${esc(fmtCurrency(twdVal, 'TWD'))}${curr !== 'TWD' && foreignVal > 0 ? `（${esc(fmtCurrency(foreignVal, curr))}）` : ''}</strong>` : ''}
              </div>
              ${cleanMemo ? `<div class="note-line">📝 ${cleanMemo}</div>` : ''}
              ${multiImgs}
            </div>
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="sec-block">
        <h2 class="sec-title">
          <span>🛍️ 必買伴手禮 ＆ 代購清單</span>
          ${totalTWD > 0 ? `<span class="sec-title-note tnum">預估總計 ${esc(fmtCurrency(totalTWD, 'TWD'))}</span>` : ''}
        </h2>
        ${rowsHtml}
      </div>
    `;
  }

  /**
   * 💸 花費預算明細章節（整合整筆多人平分、總預算進度、人均分攤、分類佔比與明細靠右等寬對齊）
   */
  function buildExpensesSectionHtml(t, vm) {
    const list = Array.isArray(t.expenses) ? t.expenses.filter(Boolean) : [];
    if (list.length === 0) return '';

    const getMult = (type) => {
      if (typeof vm.getMultiplier === 'function') return vm.getMultiplier(type);
      if (type === 'single') return 1;
      return Math.max(0, Number(t.expenseSettings?.pax?.[type]) || 0);
    };
    const calcForeign = (exp) => {
      try {
        if (typeof vm.calculateExpenseItemTotalForeign === 'function') return vm.calculateExpenseItemTotalForeign(exp);
      } catch (e) {}
      return (exp.details || []).filter(Boolean).reduce((s, d) => s + (Number(d.price) || 0) * getMult(d.type), 0);
    };
    const calcTWD = (exp) => {
      try {
        if (typeof vm.calculateExpenseItemTotalTWD === 'function') return vm.calculateExpenseItemTotalTWD(exp);
      } catch (e) {}
      const r = exp.currency === 'TWD' ? 1 : (Number(exp.exchangeRate) || 1);
      return calcForeign(exp) * r;
    };

    const calcSplitPdf = (exp) => {
      const grossForeign = calcForeign(exp);
      const grossTWD = Math.round(calcTWD(exp));
      const isIncluded = exp.isIncluded !== false;
      const sp = exp.split;
      if (!sp || !sp.enabled) {
        return {
          isSplit: false, grossForeign, grossTWD,
          myForeign: grossForeign, myTWD: grossTWD,
          perForeign: grossForeign, perTWD: grossTWD,
          othersTWD: 0, splitBy: 1, myShares: 1,
          addedToMine: true, settled: false,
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
      const othersTWD = Math.max(0, grossTWD - myTWD);
      const addedToMine = sp.addedToMine !== false;
      const settled = Boolean(sp.settled);
      return {
        isSplit: true, grossForeign, grossTWD,
        myForeign, myTWD, perForeign, perTWD,
        othersTWD, splitBy, myShares, addedToMine, settled,
        effectiveTWD: (isIncluded && addedToMine) ? myTWD : 0
      };
    };

    let grandTotal = 0;
    let grossTotal = 0;
    let pendingCollect = 0;
    let hasAnySplit = false;
    list.forEach(e => {
      const sp = calcSplitPdf(e);
      if (sp.isSplit) hasAnySplit = true;
      if (e.isIncluded !== false) {
        grossTotal += sp.grossTWD;
        grandTotal += sp.effectiveTWD;
        if (sp.isSplit && !sp.settled && sp.othersTWD > 0) pendingCollect += sp.othersTWD;
      }
    });

    const headcount = getPaxCountTotal(t);
    const perPerson = headcount > 0 ? Math.round(grandTotal / headcount) : 0;
    const budgetTWD = Math.max(0, Number(t.expenseSettings?.budgetTWD) || 0);

    const byCat = EXPENSE_CATEGORIES.map(c => {
      const amount = list
        .filter(e => (e.category || '其他') === c.name)
        .reduce((s, e) => s + calcSplitPdf(e).effectiveTWD, 0);
      const pct = grandTotal > 0 ? Math.round((amount / grandTotal) * 100) : 0;
      return { ...c, amount, pct };
    }).filter(c => c.amount > 0).sort((a, b) => b.amount - a.amount);

    const rowsHtml = list.map(exp => {
      const sp = calcSplitPdf(exp);
      const curr = exp.currency || 'TWD';
      const detailStr = (exp.details || []).filter(Boolean).map(d => {
        const lbl = typeof vm.getTypeLabel === 'function' ? vm.getTypeLabel(d.type) : (d.type || '單筆');
        return `${lbl} ${fmtCurrency(d.price || 0, curr)}×${getMult(d.type)}`;
      }).join('；');
      const splitLine = sp.isSplit
        ? `✂️ 整筆 ${fmtCurrency(sp.grossForeign, curr)}${curr !== 'TWD' ? ` (≈${fmtCurrency(sp.grossTWD, 'TWD')})` : ''} ÷ ${sp.splitBy}人 ＝ 每人 ${fmtCurrency(sp.perTWD, 'TWD')}（我占 ${sp.myShares} 份${sp.settled ? ' · 已收齊' : ''}）`
        : '';
      const cleanMemo = nl2brClean(exp.memo);
      const isDimmed = exp.isIncluded === false || (sp.isSplit && !sp.addedToMine);

      return `
        <tr class="${isDimmed ? 'exp-excl' : ''}">
          <td class="nowrap"><strong>${esc(exp.category || '其他')}</strong></td>
          <td>
            <div style="font-weight:800;">
              ${esc(stripUrls(exp.name) || '未命名花費')}
              ${exp.isIncluded === false ? ' <span class="code-outline">不計總計</span>' : ''}
              ${(sp.isSplit && !sp.addedToMine) ? ' <span class="code-outline">尚未併入我</span>' : ''}
            </div>
            ${splitLine ? `<div class="kv-sub" style="color:#0369a1;">${esc(splitLine)}</div>` : (detailStr ? `<div class="kv-sub">${esc(detailStr)}</div>` : '')}
            ${cleanMemo ? `<div class="kv-sub">📝 ${cleanMemo}</div>` : ''}
          </td>
          <td class="tnum" style="text-align:right;white-space:nowrap;">
            <strong>${esc(fmtCurrency(sp.isSplit ? sp.myTWD : sp.grossTWD, 'TWD'))}</strong>
            ${curr !== 'TWD' ? `<div class="kv-sub">${esc(fmtCurrency(sp.isSplit ? sp.myForeign : sp.grossForeign, curr))}</div>` : ''}
          </td>
        </tr>
      `;
    }).join('');

    return `
      <div class="sec-block">
        <h2 class="sec-title"><span>💸 花費預算總覽與明細</span></h2>

        <div class="exp-summary-card avoid-break">
          <div class="exp-sum-top">
            <div>
              <div class="exp-sum-lbl">${hasAnySplit ? '我的實際總支出 (TWD)' : '計入總計預估總花費 (TWD)'}</div>
              <div class="exp-sum-val tnum">${esc(fmtCurrency(grandTotal, 'TWD'))}</div>
            </div>
            <div class="exp-sum-right tnum">
              ${hasAnySplit ? `<div>🧾 全部整筆原額：<strong>${esc(fmtCurrency(grossTotal, 'TWD'))}</strong></div>` : ''}
              ${(hasAnySplit && pendingCollect > 0) ? `<div>💰 待向他人收回：<strong>${esc(fmtCurrency(pendingCollect, 'TWD'))}</strong></div>` : ''}
              ${(!hasAnySplit && headcount > 0) ? `<div>👥 ${headcount} 人均攤：<strong>${esc(fmtCurrency(perPerson, 'TWD'))} / 人</strong></div>` : ''}
              ${budgetTWD > 0 ? `<div>🎯 預算上限 ${esc(fmtCurrency(budgetTWD, 'TWD'))}（已用 ${Math.round((grandTotal / budgetTWD) * 100)}%）</div>` : ''}
            </div>
          </div>
          ${byCat.length > 0 ? `
            <div class="exp-cat-grid">
              ${byCat.map(c => `
                <div class="exp-cat-chip tnum">
                  <span class="dot" style="background:${c.color};"></span>
                  <span>${c.icon} ${esc(c.name)} ${c.pct}%</span>
                  <strong>${esc(fmtCurrency(c.amount, 'TWD'))}</strong>
                </div>
              `).join('')}
            </div>
          ` : ''}
        </div>

        <div class="mag-card pad">
          <table class="mag-table">
            <thead>
              <tr>
                <th style="width:68px;">分類</th>
                <th>項目與明細</th>
                <th style="text-align:right;width:118px;">${hasAnySplit ? '我的支出 (TWD)' : '小計 (TWD)'}</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      </div>
    `;
  }

  /**
   * 🗣️ 常用旅遊會話小抄章節
   */
  function buildPhrasesSectionHtml(t, vm) {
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
    const langPack = BUILTIN_PHRASES[langCode] || BUILTIN_PHRASES['en-US'];

    const blocks = cats.map(cat => {
      const list = cat.key === 'custom'
        ? (Array.isArray(t.customPhrases) ? t.customPhrases : [])
        : (langPack[cat.key] || BUILTIN_PHRASES['en-US'][cat.key] || []);
      if (list.length === 0) return '';
      return `
        <div class="mag-card pad avoid-break">
          <div class="cat-sub-head">${esc(cat.icon)} ${esc(cat.label)}</div>
          <div class="phrase-grid">
            ${list.map(p => `
              <div class="phrase-cell">
                <div class="phrase-zh">${esc(p.zh)}</div>
                <div class="phrase-target">${esc(p.target)}</div>
                ${p.romaji ? `<div class="phrase-romaji">${esc(p.romaji)}</div>` : ''}
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }).filter(Boolean).join('');

    if (!blocks) return '';
    return `
      <div class="sec-block">
        <h2 class="sec-title"><span>🗣️ 常用旅遊會話小抄（${esc(langObj.flag)} ${esc(langObj.name)}）</span></h2>
        ${blocks}
      </div>
    `;
  }

  // ==========================================================================
  // 7. 組合完整 A4 精品雜誌手冊 HTML 文件（螢幕紙張感預覽 ＋ 原生 A4 精準分頁列印）
  // ==========================================================================
  function buildFullBookletDocument() {
    const vm = state.vm;
    const t = vm.tripData || {};
    const sec = state.sections;
    const themeColor = t.themeColor || '#0284c7';
    const tripName = stripUrls(t.tripName) || '旅遊離線手冊';

    const includeVouchers = state.imageMode === 'light' || state.imageMode === 'full';
    const includePhotos = state.imageMode === 'full';

    const pages = [];

    // 第 1 頁：獨立全頁手冊封面
    if (sec.overview) {
      pages.push(buildCoverPageHtml(t, vm, themeColor));
    }

    // 行前重要資訊頁（航班 / 入境緊急 / 住宿 / 交通，自封面後起新頁）
    const preInfoBlocks = [
      sec.flights ? buildFlightsSectionHtml(t, includeVouchers) : '',
      sec.emergency ? buildEmergencySectionHtml(t, includeVouchers) : '',
      sec.accommodations ? buildAccommodationsSectionHtml(t, includeVouchers, includePhotos) : '',
      sec.transports ? buildTransportsSectionHtml(t, includeVouchers) : ''
    ].filter(Boolean);

    if (preInfoBlocks.length > 0) {
      pages.push(`
        <section class="booklet-page info-page">
          <div class="running-head">
            <span>${esc(tripName)}</span>
            <span>行前重要憑證 · 航班 / 入境 / 住宿 / 交通</span>
          </div>
          ${preInfoBlocks.join('')}
        </section>
      `);
    }

    // 每日詳細行程：每一天各自成為獨立分頁區段（強制從新頁開始）
    if (sec.itinerary) {
      const dayPagesHtml = buildItineraryPagesHtml(t, vm, themeColor, includePhotos);
      if (dayPagesHtml) pages.push(dayPagesHtml);
    }

    // 附錄頁（行李 / 購物 / 花費 / 會話：有勾選的各自從新頁開始，整齊不雜揉）
    const appendixDefs = [
      { flag: sec.luggage, title: '行李打包清單', html: sec.luggage ? buildLuggageSectionHtml(t) : '' },
      { flag: sec.shopping, title: '必買伴手禮與代購', html: sec.shopping ? buildShoppingSectionHtml(t, vm, includePhotos) : '' },
      { flag: sec.expenses, title: '花費預算總覽', html: sec.expenses ? buildExpensesSectionHtml(t, vm) : '' },
      { flag: sec.phrases, title: '常用旅遊會話小抄', html: sec.phrases ? buildPhrasesSectionHtml(t, vm) : '' }
    ];

    appendixDefs.forEach(ap => {
      if (ap.flag && ap.html) {
        pages.push(`
          <section class="booklet-page info-page">
            <div class="running-head">
              <span>${esc(tripName)}</span>
              <span>附錄 · ${esc(ap.title)}</span>
            </div>
            ${ap.html}
          </section>
        `);
      }
    });

    const pagesHtml = pages.join('');
    if (!pagesHtml.trim()) return '';

    return `<!DOCTYPE html>
<html lang="zh-TW">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(tripName)} - 旅遊手冊</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 10mm 11mm;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang TC", "Microsoft JhengHei", "Noto Sans TC", sans-serif;
      color: #0f172a;
      background: #dbe3ec;
      line-height: 1.48;
      -webkit-text-size-adjust: 100%;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .tnum { font-variant-numeric: tabular-nums; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
    .nowrap { white-space: nowrap; }
    .avoid-break {
      break-inside: avoid;
      page-break-inside: avoid;
    }

    /* 頂部列印工具列（列印時自動隱藏） */
    .toolbar {
      position: sticky;
      top: 0;
      z-index: 100;
      background: #0f172a;
      color: #ffffff;
      padding: 10px 16px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      box-shadow: 0 4px 16px rgba(15, 23, 42, 0.28);
    }
    .tb-left {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .tb-title {
      font-size: 13.5px;
      font-weight: 900;
    }
    .tb-tip {
      font-size: 11px;
      color: #93c5fd;
      font-weight: 700;
    }
    .tb-btns {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .btn-print {
      border: none;
      background: linear-gradient(135deg, #0284c7, #2563eb);
      color: #ffffff;
      padding: 8px 16px;
      border-radius: 10px;
      font-size: 13px;
      font-weight: 900;
      cursor: pointer;
      white-space: nowrap;
    }
    .btn-close {
      border: 1px solid rgba(255, 255, 255, 0.25);
      background: #334155;
      color: #ffffff;
      padding: 8px 13px;
      border-radius: 10px;
      font-size: 13px;
      font-weight: 800;
      cursor: pointer;
      white-space: nowrap;
    }

    /* 螢幕紙張預覽容器 */
    .booklet-wrap {
      max-width: 810px;
      margin: 18px auto 46px;
      padding: 0 12px;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    .booklet-page {
      background: #ffffff;
      border-radius: 14px;
      box-shadow: 0 16px 42px rgba(15, 23, 42, 0.14);
      border: 1px solid rgba(15, 23, 42, 0.08);
      overflow: hidden;
      padding: 16px 20px 20px;
    }
    .booklet-page.cover-page {
      padding: 0;
      min-height: 266mm;
      display: flex;
      flex-direction: column;
    }

    /* 頁首細標 */
    .running-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding-bottom: 7px;
      margin-bottom: 12px;
      border-bottom: 1px solid #e2e8f0;
      font-size: 10px;
      font-weight: 800;
      color: #64748b;
      letter-spacing: 0.3px;
    }

    /* ==================== 第 1 頁：精品雜誌封面 ==================== */
    .cov-hero {
      position: relative;
      min-height: 86mm;
      padding: 24px 26px;
      color: #ffffff;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      overflow: hidden;
    }
    .cov-hero-img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      opacity: 0.34;
    }
    .cov-hero-overlay {
      position: absolute;
      inset: 0;
      background: linear-gradient(180deg, rgba(15,23,42,0.28) 0%, rgba(15,23,42,0.58) 100%);
    }
    .cov-hero-top, .cov-hero-bottom {
      position: relative;
      z-index: 2;
    }
    .cov-hero-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .cov-pill {
      background: rgba(255, 255, 255, 0.2);
      border: 1px solid rgba(255, 255, 255, 0.32);
      padding: 4px 12px;
      border-radius: 999px;
      font-size: 10.5px;
      font-weight: 900;
      letter-spacing: 0.8px;
    }
    .cov-edition {
      font-size: 11px;
      font-weight: 800;
      color: #bae6fd;
      letter-spacing: 0.8px;
    }
    .cov-dest {
      font-size: 13px;
      font-weight: 800;
      color: #e0f2fe;
      margin-bottom: 6px;
    }
    .cov-title {
      margin: 0;
      font-size: 30px;
      font-weight: 900;
      line-height: 1.2;
      letter-spacing: -0.3px;
      word-break: break-word;
    }
    .cov-meta-row {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 12px;
    }
    .cov-meta-pill {
      background: rgba(255, 255, 255, 0.16);
      border: 1px solid rgba(255, 255, 255, 0.26);
      border-radius: 999px;
      padding: 4px 12px;
      font-size: 12px;
      font-weight: 800;
    }
    .cov-body {
      padding: 20px 26px 16px;
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .cov-sec-lbl {
      font-size: 10.5px;
      font-weight: 900;
      color: #64748b;
      letter-spacing: 0.8px;
      margin-bottom: 7px;
    }
    .chip-wrap {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .cov-member-chip {
      background: #f1f5f9;
      border: 1px solid #e2e8f0;
      color: #334155;
      border-radius: 999px;
      padding: 3px 10px;
      font-size: 11.5px;
      font-weight: 800;
    }
    .cov-toc-head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 5px;
      margin-bottom: 8px;
    }
    .cov-toc-title {
      font-size: 14px;
      font-weight: 900;
      color: #0f172a;
    }
    .cov-toc-sub {
      font-size: 10px;
      font-weight: 800;
      color: #94a3b8;
      letter-spacing: 0.8px;
    }
    .toc-list {
      display: flex;
      flex-direction: column;
    }
    .toc-list.toc-two-col {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 6px 14px;
    }
    .toc-row {
      display: flex;
      align-items: flex-start;
      gap: 9px;
      padding: 6.5px 0;
      border-bottom: 1px solid #f1f5f9;
    }
    .toc-two-col .toc-row {
      padding: 5px 0;
    }
    .toc-day-badge {
      color: #ffffff;
      border-radius: 6px;
      padding: 2px 7px;
      font-size: 10.5px;
      font-weight: 900;
      white-space: nowrap;
      flex-shrink: 0;
      margin-top: 1px;
    }
    .toc-date {
      width: 66px;
      font-size: 11px;
      font-weight: 800;
      color: #64748b;
      white-space: nowrap;
      flex-shrink: 0;
      margin-top: 2px;
    }
    .toc-content {
      flex: 1;
      min-width: 0;
    }
    .toc-spots {
      font-size: 12px;
      font-weight: 800;
      color: #1e293b;
      line-height: 1.38;
      word-break: break-word;
    }
    .toc-hotel {
      font-size: 10.5px;
      font-weight: 700;
      color: #4f46e5;
      margin-top: 2px;
    }
    .cov-foot {
      margin-top: auto;
      padding: 10px 26px;
      border-top: 1px solid #f1f5f9;
      display: flex;
      justify-content: space-between;
      font-size: 10px;
      font-weight: 700;
      color: #94a3b8;
    }

    /* ==================== 通用章節與卡片樣式 ==================== */
    .sec-block {
      margin-bottom: 16px;
    }
    .sec-block:last-child { margin-bottom: 0; }
    .sec-title {
      font-size: 15px;
      font-weight: 900;
      color: #0f172a;
      border-bottom: 2px solid ${esc(themeColor)};
      padding-bottom: 4px;
      margin: 0 0 10px;
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
      break-after: avoid;
      page-break-after: avoid;
    }
    .sec-title-note {
      font-size: 10.5px;
      font-weight: 800;
      color: #64748b;
    }

    .mag-card {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 12px;
      margin-bottom: 9px;
      overflow: hidden;
    }
    .mag-card:last-child { margin-bottom: 0; }
    .mag-card.pad { padding: 11px 13px; }

    .tag-dark {
      background: #0f172a;
      color: #ffffff;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 10.5px;
      font-weight: 900;
      white-space: nowrap;
    }
    .tag-teal {
      background: #0f766e;
      color: #ffffff;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 10.5px;
      font-weight: 900;
      white-space: nowrap;
    }
    .code-solid {
      background: #0f172a;
      color: #ffffff;
      padding: 2px 8px;
      border-radius: 6px;
      font-size: 11px;
      font-weight: 900;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      white-space: nowrap;
    }
    .code-outline {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      color: #334155;
      padding: 1.5px 7px;
      border-radius: 6px;
      font-size: 10.5px;
      font-weight: 800;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      white-space: nowrap;
    }

    /* 航班登機證卡片 */
    .fl-head {
      padding: 7px 12px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      font-size: 12px;
    }
    .fl-head-left, .fl-head-right {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }
    .fl-group-tag {
      border: 1px solid;
      border-radius: 6px;
      padding: 1px 7px;
      font-size: 10.5px;
      font-weight: 900;
      white-space: nowrap;
    }
    .fl-airline {
      font-weight: 800;
      color: #475569;
    }
    .fl-route {
      padding: 9px 13px;
      display: grid;
      grid-template-columns: minmax(0, 1fr) 110px minmax(0, 1fr);
      align-items: center;
      gap: 8px;
    }
    .fl-end.right { text-align: right; }
    .fl-code-line {
      display: flex;
      align-items: baseline;
      gap: 6px;
    }
    .fl-code-line.right { justify-content: flex-end; }
    .fl-iata {
      font-size: 20px;
      font-weight: 900;
      color: ${esc(themeColor)};
      line-height: 1;
    }
    .fl-time {
      font-size: 16px;
      font-weight: 900;
      color: #0f172a;
      line-height: 1;
    }
    .fl-loc {
      font-size: 10.5px;
      font-weight: 700;
      color: #64748b;
      margin-top: 3px;
    }
    .fl-mid {
      text-align: center;
      color: #64748b;
    }
    .fl-dash-line {
      font-size: 11px;
      font-weight: 800;
      color: #94a3b8;
    }
    .fl-dur {
      font-size: 10px;
      font-weight: 800;
      margin-top: 2px;
    }
    .pax-grid {
      padding: 7px 12px 9px;
      background: #f8fafc;
      border-top: 1px dashed #cbd5e1;
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 5px;
    }
    .pax-cell {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 7px;
      padding: 4px 7px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
      font-size: 10.5px;
    }
    .pax-name {
      font-weight: 900;
      color: #0f172a;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .pax-meta {
      display: flex;
      gap: 4px;
      font-weight: 800;
      color: #475569;
      white-space: nowrap;
      flex-shrink: 0;
    }

    /* Key-Value 結構網格（確保整齊對齊與換行） */
    .kv-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 7px 14px;
    }
    .kv { min-width: 0; }
    .kv.span-2 { grid-column: span 2; }
    .kv-lbl {
      display: block;
      font-size: 10px;
      font-weight: 800;
      color: #64748b;
      margin-bottom: 1.5px;
    }
    .kv-val {
      font-size: 12px;
      font-weight: 800;
      color: #0f172a;
      line-height: 1.42;
      word-break: break-word;
    }
    .kv-val.danger {
      color: #dc2626;
      font-size: 15px;
      font-weight: 900;
    }
    .kv-sub {
      font-size: 10.5px;
      font-weight: 700;
      color: #64748b;
      margin-top: 1px;
    }
    .note-line {
      margin-top: 8px;
      padding: 6px 9px;
      background: #f8fafc;
      border-left: 3px solid #94a3b8;
      border-radius: 0 7px 7px 0;
      font-size: 11px;
      font-weight: 700;
      color: #334155;
      line-height: 1.48;
      word-break: break-word;
    }
    .sub-block {
      margin-top: 9px;
      padding-top: 8px;
      border-top: 1px dashed #cbd5e1;
    }
    .sub-lbl {
      font-size: 10.5px;
      font-weight: 900;
      color: #475569;
      margin-bottom: 6px;
    }

    /* 飯店與交通標題列 */
    .hotel-top {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
    }
    .hotel-title {
      font-size: 15px;
      font-weight: 900;
      color: #0f172a;
      line-height: 1.3;
    }
    .stars {
      color: #f59e0b;
      font-size: 11.5px;
      margin-left: 5px;
    }
    .hotel-en {
      font-size: 11.5px;
      font-weight: 700;
      color: #64748b;
      margin-top: 1px;
    }
    .hotel-right-thumb {
      width: 96px;
      height: 70px;
      border-radius: 9px;
      object-fit: cover;
      border: 1px solid #cbd5e1;
      flex-shrink: 0;
    }
    .tr-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      font-size: 13px;
    }
    .tr-head-left {
      display: flex;
      align-items: center;
      gap: 7px;
    }

    /* 圖片網格（憑證 / QR Code / 多圖相簿） */
    .voucher-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }
    .voucher-grid.cols-1 {
      grid-template-columns: 1fr;
    }
    .voucher-img {
      width: 100%;
      max-height: 220px;
      object-fit: contain;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      background: #f8fafc;
    }
    .qr-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }
    .qr-img {
      width: 100%;
      max-height: 230px;
      object-fit: contain;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      background: #ffffff;
      padding: 4px;
    }
    .photo-grid {
      display: grid;
      gap: 7px;
    }
    .photo-grid.cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .photo-grid.cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .photo-grid-img {
      width: 100%;
      height: 92px;
      object-fit: cover;
      border-radius: 8px;
      border: 1px solid #cbd5e1;
    }

    /* ==================== 📅 每日詳細行程頁（緊湊雜誌時間軸） ==================== */
    .day-hero {
      border: 1.5px solid;
      border-radius: 12px;
      overflow: hidden;
      margin-bottom: 10px;
    }
    .day-hero-top {
      padding: 7px 11px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .day-hero-left {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .day-badge {
      color: #ffffff;
      border-radius: 7px;
      padding: 2px 9px;
      font-size: 12.5px;
      font-weight: 900;
      white-space: nowrap;
    }
    .day-date-lbl {
      font-size: 13.5px;
      font-weight: 900;
      color: #0f172a;
    }
    .day-hero-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }
    .mini-chip {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 2px 7px;
      font-size: 10.5px;
      font-weight: 800;
      white-space: nowrap;
    }
    .mini-chip.indigo { color: #3730a3; border-color: #c7d2fe; }
    .mini-chip.teal { color: #115e59; border-color: #99f6e4; }
    .day-hero-summary {
      padding: 5px 11px;
      background: rgba(255, 255, 255, 0.85);
      border-top: 1px solid;
      font-size: 11px;
      font-weight: 700;
      color: #334155;
      line-height: 1.4;
    }

    .spot-card {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 12px;
      padding: 8px 10px;
      display: flex;
      align-items: flex-start;
      gap: 9px;
    }
    .spot-time-col {
      width: 50px;
      flex-shrink: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      padding-top: 1px;
    }
    .spot-seq {
      width: 22px;
      height: 22px;
      border-radius: 999px;
      color: #ffffff;
      font-size: 10.5px;
      font-weight: 900;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .spot-t1 {
      font-size: 11.5px;
      font-weight: 900;
      color: #0f172a;
      margin-top: 3px;
      line-height: 1.15;
    }
    .spot-t2 {
      font-size: 10px;
      font-weight: 700;
      color: #64748b;
      line-height: 1.15;
    }
    .spot-main {
      flex: 1;
      min-width: 0;
    }
    .spot-top-flex {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px;
    }
    .spot-text-col {
      flex: 1;
      min-width: 0;
    }
    .spot-title {
      font-size: 13.5px;
      font-weight: 900;
      color: #0f172a;
      line-height: 1.32;
      word-break: break-word;
    }
    .spot-title.important { color: #dc2626; }
    .spot-cat { margin-right: 4px; }
    .spot-star { font-size: 11px; margin-right: 2px; }
    .spot-prefix-tag {
      display: inline-block;
      padding: 0.5px 5.5px;
      margin-right: 4px;
      border-radius: 5px;
      border: 1px solid;
      font-size: 9.5px;
      font-weight: 900;
      line-height: 1.3;
      vertical-align: 1px;
      white-space: nowrap;
    }
    .pills {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-top: 4px;
    }
    .pill {
      font-size: 10px;
      font-weight: 800;
      padding: 1.5px 6px;
      border-radius: 5px;
      border: 1px solid;
      line-height: 1.3;
    }
    .pill-green { background: #ecfdf5; color: #047857; border-color: #a7f3d0; }
    .pill-orange { background: #fff7ed; color: #c2410c; border-color: #fed7aa; }
    .pill-pink { background: #fdf2f8; color: #be185d; border-color: #fbcfe8; }
    .spot-memo {
      margin-top: 5px;
      padding: 4px 8px;
      background: #f8fafc;
      border-left: 2.5px solid #cbd5e1;
      border-radius: 0 6px 6px 0;
      font-size: 11px;
      font-weight: 600;
      color: #334155;
      line-height: 1.45;
      word-break: break-word;
    }
    .spot-single-img {
      width: 102px;
      height: 74px;
      object-fit: cover;
      border-radius: 9px;
      border: 1px solid #cbd5e1;
      flex-shrink: 0;
    }
    .spot-photo-grid {
      margin-top: 7px;
      display: grid;
      gap: 6px;
    }
    .spot-photo-grid.cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .spot-photo-grid.cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .spot-grid-img {
      width: 100%;
      height: 92px;
      object-fit: cover;
      border-radius: 8px;
      border: 1px solid #cbd5e1;
    }

    /* 超薄交通接軌條 */
    .tr-connector {
      display: flex;
      align-items: stretch;
      gap: 10px;
      padding: 3.5px 0 3.5px 34px;
    }
    .tr-gap {
      height: 7px;
    }
    .tr-rail {
      width: 2.5px;
      border-radius: 999px;
      opacity: 0.55;
      flex-shrink: 0;
    }
    .tr-body {
      flex: 1;
      min-width: 0;
    }
    .tr-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      border: 1px solid;
      border-radius: 999px;
      padding: 1.5px 8px;
      font-size: 10px;
      font-weight: 900;
      white-space: nowrap;
    }
    .tr-dur {
      background: rgba(255, 255, 255, 0.88);
      padding: 0 5px;
      border-radius: 999px;
    }
    .tr-steps {
      margin-top: 3px;
      padding-left: 3px;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .tr-step-row {
      display: flex;
      align-items: flex-start;
      gap: 4px;
      font-size: 10.5px;
      font-weight: 600;
      color: #475569;
      line-height: 1.38;
    }

    /* 雨天備案盒 */
    .backup-box {
      margin-top: 9px;
      background: #fffbeb;
      border: 1px dashed #f59e0b;
      border-radius: 10px;
      padding: 8px 10px;
    }
    .backup-head {
      font-size: 11px;
      font-weight: 900;
      color: #92400e;
      margin-bottom: 6px;
    }
    .backup-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 6px;
    }
    .backup-card {
      background: #ffffff;
      border: 1px solid #fde68a;
      border-radius: 7px;
      padding: 6px 8px;
    }
    .backup-title {
      font-size: 11px;
      font-weight: 900;
      color: #78350f;
    }
    .backup-tag {
      background: #fef3c7;
      padding: 0 5px;
      border-radius: 4px;
      font-size: 9.5px;
    }
    .backup-memo {
      font-size: 10px;
      font-weight: 600;
      color: #64748b;
      margin-top: 2px;
      line-height: 1.38;
    }

    /* 行李 / 購物 / 花費 / 會話 */
    .cat-sub-head {
      font-size: 12.5px;
      font-weight: 900;
      color: #0f172a;
      margin-bottom: 7px;
      padding-bottom: 4px;
      border-bottom: 1px solid #e2e8f0;
    }
    .check-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 5px 10px;
    }
    .check-cell {
      display: flex;
      align-items: center;
      gap: 4px;
      font-size: 11.5px;
      font-weight: 700;
      color: #1e293b;
      min-width: 0;
    }
    .chk-name {
      word-break: break-word;
    }
    .badge-carry {
      background: #e0f2fe;
      color: #0369a1;
      font-size: 9px;
      font-weight: 900;
      padding: 0 4px;
      border-radius: 4px;
      flex-shrink: 0;
    }
    .badge-hold {
      background: #f3e8ff;
      color: #6b21a8;
      font-size: 9px;
      font-weight: 900;
      padding: 0 4px;
      border-radius: 4px;
      flex-shrink: 0;
    }

    .shop-row {
      display: flex;
      align-items: flex-start;
      gap: 10px;
    }
    .shop-thumb {
      width: 72px;
      height: 72px;
      border-radius: 9px;
      object-fit: cover;
      border: 1px solid #cbd5e1;
      flex-shrink: 0;
    }
    .shop-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }
    .shop-title {
      font-size: 13px;
      font-weight: 900;
      color: #0f172a;
    }
    .shop-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 10px;
      font-size: 11px;
      font-weight: 700;
      color: #475569;
      margin-top: 3px;
    }

    .exp-summary-card {
      background: linear-gradient(135deg, #0f172a 0%, #1e293b 55%, #0f766e 100%);
      color: #ffffff;
      border-radius: 12px;
      padding: 12px 14px;
      margin-bottom: 10px;
    }
    .exp-sum-top {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: 8px;
    }
    .exp-sum-lbl {
      font-size: 10.5px;
      font-weight: 800;
      color: #a7f3d0;
    }
    .exp-sum-val {
      font-size: 22px;
      font-weight: 900;
      color: #fef08a;
      line-height: 1.1;
      margin-top: 2px;
    }
    .exp-sum-right {
      font-size: 11px;
      font-weight: 700;
      text-align: right;
      line-height: 1.5;
    }
    .exp-cat-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 9px;
      padding-top: 8px;
      border-top: 1px solid rgba(255, 255, 255, 0.16);
    }
    .exp-cat-chip {
      background: rgba(255, 255, 255, 0.14);
      border-radius: 7px;
      padding: 3px 8px;
      font-size: 10.5px;
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }
    .exp-cat-chip .dot {
      width: 7px;
      height: 7px;
      border-radius: 999px;
    }

    .mag-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11.5px;
    }
    .mag-table th, .mag-table td {
      border-bottom: 1px solid #e2e8f0;
      padding: 6px 7px;
      text-align: left;
      vertical-align: top;
    }
    .mag-table th {
      background: #f8fafc;
      font-weight: 900;
      color: #475569;
      font-size: 10.5px;
    }
    .mag-table tr.exp-excl { opacity: 0.55; }

    .phrase-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 7px;
    }
    .phrase-cell {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 6px 8px;
    }
    .phrase-zh {
      font-size: 10.5px;
      font-weight: 700;
      color: #64748b;
    }
    .phrase-target {
      font-size: 12.5px;
      font-weight: 900;
      color: #0f172a;
      margin-top: 2px;
      line-height: 1.32;
    }
    .phrase-romaji {
      font-size: 10px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      color: #4f46e5;
      margin-top: 2px;
    }
    .empty-tip {
      text-align: center;
      padding: 18px;
      font-size: 12px;
      font-weight: 700;
      color: #94a3b8;
    }

    /* 手機螢幕檢視自適應 */
    @media screen and (max-width: 600px) {
      .booklet-wrap { margin: 10px auto 30px; padding: 0 8px; gap: 14px; }
      .booklet-page { padding: 12px 13px 16px; }
      .booklet-page.cover-page { min-height: auto; }
      .cov-hero { min-height: 220px; padding: 18px; }
      .cov-title { font-size: 22px; }
      .cov-body { padding: 16px 18px; }
      .toc-list.toc-two-col { grid-template-columns: 1fr; }
      .pax-grid { grid-template-columns: 1fr; }
      .kv-grid { grid-template-columns: 1fr; }
      .kv.span-2 { grid-column: auto; }
      .backup-grid, .phrase-grid { grid-template-columns: 1fr; }
      .check-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }

    /* ==================== 真實 A4 印刷分頁規則 ==================== */
    @media print {
      html, body {
        background: #ffffff !important;
      }
      .toolbar {
        display: none !important;
      }
      .booklet-wrap {
        max-width: 100%;
        margin: 0;
        padding: 0;
        gap: 0;
        display: block;
      }
      .booklet-page {
        box-shadow: none !important;
        border: none !important;
        border-radius: 0 !important;
        padding: 0 !important;
        margin: 0 !important;
        overflow: visible !important;
      }
      /* 每個章節與每一天強制從新的一頁開始！ */
      .booklet-page + .booklet-page {
        page-break-before: always;
        break-before: page;
      }
      .booklet-page.cover-page {
        min-height: 262mm;
        page-break-after: always;
        break-after: page;
      }
      .booklet-page.cover-page + .booklet-page {
        page-break-before: auto;
        break-before: auto;
      }
      /* 強制列印時維持 2 欄／3 欄對齊，不因視窗寬度變形 */
      .kv-grid { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
      .kv.span-2 { grid-column: span 2 !important; }
      .pax-grid { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }
      .backup-grid, .phrase-grid { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
      .check-grid { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div class="tb-left">
      <div class="tb-title">📖 ${esc(tripName)} · 精品雜誌手冊預覽</div>
      <div class="tb-tip">💡 另存 PDF 時請勾選「背景圖形」，封面與每日色條將完整呈現（每天自動從新頁開始）</div>
    </div>
    <div class="tb-btns">
      <button id="spdf-do-print" class="btn-print" type="button">🖨️ 另存為 PDF / 列印</button>
      <button id="spdf-do-close" class="btn-close" type="button">✕ 關閉</button>
    </div>
  </div>

  <div class="booklet-wrap">
    ${pagesHtml}
  </div>
  <script>
    (function () {
      var pBtn = document.getElementById('spdf-do-print');
      var cBtn = document.getElementById('spdf-do-close');
      if (pBtn) pBtn.addEventListener('click', function () { window.print(); });
      if (cBtn) cBtn.addEventListener('click', function () { window.close(); });
    })();
  <\/script>
</body>
</html>`;
  }

  // ==========================================================================
  // 8. 智慧等待圖片載入後觸發列印 / 另存 PDF（含彈窗阻擋自動降級 iframe）
  // ==========================================================================
  function waitForImagesInDoc(doc, maxWaitMs = 2500) {
    return new Promise((resolve) => {
      try {
        const imgs = Array.from(doc.querySelectorAll('img'));
        const pending = imgs.filter(img => !img.complete);
        if (pending.length === 0) {
          resolve();
          return;
        }
        let finished = false;
        let remain = pending.length;
        const done = () => {
          if (finished) return;
          finished = true;
          resolve();
        };
        const onOneDone = () => {
          remain -= 1;
          if (remain <= 0) done();
        };
        pending.forEach(img => {
          img.addEventListener('load', onOneDone, { once: true });
          img.addEventListener('error', onOneDone, { once: true });
        });
        setTimeout(done, maxWaitMs);
      } catch (e) {
        resolve();
      }
    });
  }

  function printViaHiddenIframe(docHtml) {
    try {
      const oldFrame = document.getElementById('spdf-print-iframe');
      if (oldFrame) oldFrame.remove();
      const iframe = document.createElement('iframe');
      iframe.id = 'spdf-print-iframe';
      iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
      document.body.appendChild(iframe);

      const iWin = iframe.contentWindow;
      const iDoc = iWin && iWin.document;
      if (!iDoc) {
        showToast('⚠️ 無法開啟列印視窗，請允許瀏覽器彈出視窗後再試！');
        return;
      }
      iDoc.open();
      iDoc.write(docHtml);
      iDoc.close();

      waitForImagesInDoc(iDoc, 2500).then(() => {
        setTimeout(() => {
          try {
            iWin.focus();
            iWin.print();
          } catch (e) {
            showToast('⚠️ 無法自動開啟列印視窗，請允許彈出視窗後再試！');
          }
        }, 250);
      });
    } catch (err) {
      console.error('[pdf-plugin] iframe print error:', err);
      showToast('⚠️ 列印初始化失敗，請重整頁面後再試！');
    }
  }

  function generateMagazinePdf() {
    const anySelected = Object.values(state.sections).some(Boolean);
    if (!anySelected) {
      showToast('⚠️ 請至少勾選一個要匯出的手冊章節！');
      return;
    }

    let docHtml = '';
    try {
      docHtml = buildFullBookletDocument();
    } catch (err) {
      console.error('[pdf-plugin] build booklet error:', err);
      showToast('⚠️ 產生手冊時發生資料異常，請稍後再試！');
      return;
    }

    if (!docHtml) {
      showToast('⚠️ 勾選的章節目前沒有資料可以匯出喔！');
      return;
    }

    closePdfModal();

    let openedOk = false;
    try {
      const printWin = window.open('', '_blank');
      if (printWin && printWin.document) {
        printWin.document.open();
        printWin.document.write(docHtml);
        printWin.document.close();
        openedOk = true;

        waitForImagesInDoc(printWin.document, 2500).then(() => {
          setTimeout(() => {
            try {
              printWin.focus();
              printWin.print();
            } catch (e) {}
          }, 250);
        });
      }
    } catch (err) {
      console.warn('[pdf-plugin] popup print fallback to iframe:', err);
      openedOk = false;
    }

    if (!openedOk) {
      printViaHiddenIframe(docHtml);
    }
  }

  // ==========================================================================
  // 9. 安全啟動器：無縫攔截原生「📄 離線 PDF」按鈕並取代舊版匯出視窗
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
      if (p && 'tripData' in p && 'appState' in p && 'showPdfExportModal' in p) return p;
    }
    return null;
  }

  function attachToVue(vm) {
    state.vm = vm;
    injectStyles();
    ensureOverlayDom();

    // ESC 鍵關閉 PDF 設定彈窗
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.isOpen) {
        closePdfModal();
      }
    });

    // 捕獲階段攔截頂部「📄 離線 PDF」按鈕（零閃爍直接開啟新版設定視窗）
    document.addEventListener('click', (e) => {
      if (!state.vm || state.vm.appState !== 'TRIP') return;
      const targetEl = e.target && e.target.nodeType === 1 ? e.target : e.target?.parentElement;
      const btn = targetEl && targetEl.closest
        ? targetEl.closest('#app button[title="產生飛航離線手冊並另存為 PDF"]')
        : null;
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      openPdfModal();
    }, true);

    // 同步攔截 vm.showPdfExportModal，確保從任何管道觸發皆由新版接手，並避免與 travel-plugin.js 衝突
    if (typeof vm.$watch === 'function') {
      vm.$watch(() => vm.showPdfExportModal, (val) => {
        try {
          if (val) {
            vm.showPdfExportModal = false;
            openPdfModal();
          }
        } catch (err) {
          console.error('[pdf-plugin] watch modal error:', err);
        }
      }, { flush: 'sync' });

      vm.$watch(() => vm.appState, (appState) => {
        if (appState !== 'TRIP') closePdfModal();
      });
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
