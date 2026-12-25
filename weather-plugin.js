/**
 * ============================================================================
 * 智慧旅遊計畫 - Apple Weather 風格旅遊氣象獨立外掛 (weather-plugin.js)
 * 架構：IIFE + Vue 3 Instance Safe Hooking + Non-Invasive Isolated DOM
 * 特點：完全不修改 index.html 與其他外掛，免 API Key（串接免費 Open-Meteo API）
 * 內含 7 大實戰升級：
 *   1. 🎨 動態天空主視覺 ＋ 細微天氣粒子（晴光 / 多雲 / 雨絲 / 飄雪 / 星空夜晚自動切換）
 *   2. 🧥 智慧穿搭 ＆ 出門裝備提醒（依即時溫差、體感、降雨機率、紫外線與風速自動分析）
 *   3. 🕒 未來 24 小時逐時預報橫向滑動列（含逐時降雨機率 % 與溫度）
 *   4. 📅 14 天完整預報 ＋ Apple Weather 溫度彩條 ＋ 自動對齊行程 Day 1 ~ Day N（點列原地展開）
 *   5. 🏨 方案 B「隨住宿自動切換」：依每晚入住飯店城市自動抓即時與 14 天逐日拼接預報
 *   6. 🏙️ 單一城市極簡標題 ＋ 預設城市快切列 ＋ 全球城市搜尋新增
 *   7. 📍 內建 80+ 台灣與各國熱門旅遊區與飯店商圈防呆字典，解決廣域地名抓不到天氣的痛點
 * ============================================================================
 */
(() => {
  'use strict';

  // 防止重複載入
  if (window.__SMART_WEATHER_PLUGIN_LOADED__) return;
  window.__SMART_WEATHER_PLUGIN_LOADED__ = true;

  // ==========================================================================
  // 1. 常數與外掛獨立狀態管理
  // ==========================================================================
  const STORAGE_KEY = 'smarttravel_weather_extra_cities_v1';
  const CACHE_TTL_MS = 10 * 60 * 1000; // 10 分鐘氣象智慧快取
  const AUTO_HOTEL_ID = '__auto_hotel__';

  const state = {
    vm: null,
    isOpen: false,
    cities: [],               // [{ id, name, short, lat, lng, isDefault, isTripDest }]
    activeCityId: '',
    lastDestSynced: '',
    hotelSchedule: null,      // { hasMultiHotelMode, dateCityMap, todayCity, firstCity, uniqueCities }
    weatherCache: new Map(),  // "lat,lng" -> { ts, data }
    loadingCityId: '',
    errorMsg: '',
    expandedDayIdx: null,
    searchOpen: false,
    searchQuery: '',
    searchLoading: false,
    searchResults: [],
    searchError: '',
    renderedTheme: '',
    toastTimer: null,
    bodyPrevOverflow: '',
    htmlPrevOverflow: ''
  };

  let overlayRootEl = null;
  let toastEl = null;
  let modalHostEl = null;

  // ==========================================================================
  // 2. 內建 80+ 台灣與各國熱門旅遊地區座標字典（含常見飯店地址行政區關鍵字）
  // ==========================================================================
  const PRESET_LOCATIONS = [
    // 🇹🇼 台灣各地與熱門景點
    { name: '台灣台北', short: '台北', lat: 25.0330, lng: 121.5654, keys: ['台北', '臺北', 'taipei', '淡水', '北投', '陽明山', '九份', '信義區', '西門町', '大安區', '中山區', '松山區'] },
    { name: '台灣新北', short: '新北', lat: 25.0120, lng: 121.4657, keys: ['新北', '板橋', '烏來', '瑞芳', 'new taipei'] },
    { name: '台灣基隆', short: '基隆', lat: 25.1276, lng: 121.7392, keys: ['基隆', 'keelung'] },
    { name: '台灣桃園', short: '桃園', lat: 24.9936, lng: 121.3010, keys: ['桃園', '中壢', '大溪', 'taoyuan'] },
    { name: '台灣新竹', short: '新竹', lat: 24.8138, lng: 120.9675, keys: ['新竹', 'hsinchu'] },
    { name: '台灣苗栗', short: '苗栗', lat: 24.5602, lng: 120.8214, keys: ['苗栗', '南庄', '三義', 'miaoli'] },
    { name: '台灣台中', short: '台中', lat: 24.1477, lng: 120.6736, keys: ['台中', '臺中', 'taichung', '谷關', '逢甲', '西屯'] },
    { name: '台灣南投', short: '南投', lat: 23.8601, lng: 120.9163, keys: ['南投', '日月潭', '清境', '溪頭', '埔里', '合歡山', 'nantou', 'sun moon lake'] },
    { name: '台灣彰化', short: '彰化', lat: 24.0518, lng: 120.5161, keys: ['彰化', '鹿港', 'changhua'] },
    { name: '台灣雲林', short: '雲林', lat: 23.7092, lng: 120.4313, keys: ['雲林', 'yunlin'] },
    { name: '台灣嘉義', short: '嘉義', lat: 23.4801, lng: 120.4491, keys: ['嘉義', '阿里山', 'chiayi', 'alishan'] },
    { name: '台灣台南', short: '台南', lat: 22.9999, lng: 120.2269, keys: ['台南', '臺南', '安平', 'tainan'] },
    { name: '台灣高雄', short: '高雄', lat: 22.6273, lng: 120.3014, keys: ['高雄', '旗津', '左營', 'kaohsiung'] },
    { name: '台灣屏東', short: '屏東', lat: 22.6714, lng: 120.4881, keys: ['屏東', '東港', '小琉球', 'pingtung'] },
    { name: '台灣墾丁', short: '墾丁', lat: 21.9465, lng: 120.7975, keys: ['墾丁', '恆春', 'kenting', 'hengchun'] },
    { name: '台灣宜蘭', short: '宜蘭', lat: 24.7570, lng: 121.7530, keys: ['宜蘭', '礁溪', '羅東', '太平山', 'yilan', 'jiaoxi'] },
    { name: '台灣花蓮', short: '花蓮', lat: 23.9872, lng: 121.6015, keys: ['花蓮', '花東', '太魯閣', 'hualien'] },
    { name: '台灣台東', short: '台東', lat: 22.7583, lng: 121.1444, keys: ['台東', '臺東', '池上', '知本', '綠島', '蘭嶼', 'taitung'] },
    { name: '台灣澎湖', short: '澎湖', lat: 23.5712, lng: 119.5793, keys: ['澎湖', '馬公', 'penghu'] },
    { name: '台灣金門', short: '金門', lat: 24.4367, lng: 118.3186, keys: ['金門', 'kinmen'] },
    { name: '台灣馬祖', short: '馬祖', lat: 26.1506, lng: 119.9289, keys: ['馬祖', 'matsu'] },

    // 🇯🇵 日本熱門城市、溫泉區與常見飯店商圈
    { name: '日本東京', short: '東京', lat: 35.6762, lng: 139.6503, keys: ['東京', '關東', '新宿', '淺草', '浅草', '澀谷', '渋谷', '銀座', '品川', '上野', '池袋', '秋葉原', '六本木', '台場', '千代田', '中央区', '港区', '舞濱', '舞浜', '浦安', '成田', '羽田', '迪士尼', 'tokyo', 'shinjuku', 'shibuya', 'asakusa', 'ginza', 'ueno', 'ikebukuro', 'shinagawa'] },
    { name: '日本大阪', short: '大阪', lat: 34.6937, lng: 135.5023, keys: ['大阪', '關西', '京阪神', '難波', '梅田', '心齋橋', '心斎橋', '天王寺', '新大阪', '環球影城', 'osaka', 'namba', 'umeda', 'shinsaibashi'] },
    { name: '日本京都', short: '京都', lat: 35.0116, lng: 135.7681, keys: ['京都', '嵐山', '宇治', '四條', '四条', '河原町', '祇園', 'kyoto'] },
    { name: '日本仙台', short: '仙台', lat: 38.2682, lng: 140.8694, keys: ['仙台', '日本東北', '東北', '宮城', '松島', '青葉区', '宮城野区', '秋保', '作並', 'sendai', 'miyagi'] },
    { name: '日本銀山溫泉', short: '銀山溫泉', lat: 38.5700, lng: 140.5305, keys: ['銀山溫泉', '銀山温泉', '銀山', '尾花澤', '尾花沢', 'ginzan'] },
    { name: '日本山形', short: '山形', lat: 38.2554, lng: 140.3396, keys: ['山形', '藏王', '蔵王', '天童', '上山', 'yamagata', 'zao'] },
    { name: '日本青森', short: '青森', lat: 40.8222, lng: 140.7474, keys: ['青森', '奧入瀨', '奥入瀬', '弘前', '八戶', '八戸', '十和田', 'aomori', 'hirosaki'] },
    { name: '日本盛岡', short: '盛岡', lat: 39.7020, lng: 141.1545, keys: ['盛岡', '岩手', '花卷', '花巻', '一關', '一関', 'morioka', 'iwate'] },
    { name: '日本秋田', short: '秋田', lat: 39.7200, lng: 140.1025, keys: ['秋田', '角館', '田澤湖', '田沢湖', '乳頭溫泉', '男鹿', 'akita'] },
    { name: '日本福島', short: '福島', lat: 37.7608, lng: 140.4747, keys: ['福島', '會津若松', '会津若松', '郡山', '豬苗代', '大內宿', 'fukushima', 'aizu'] },
    { name: '北海道札幌', short: '札幌', lat: 43.0618, lng: 141.3545, keys: ['札幌', '北海道', '薄野', 'すすきの', '大通', '定山溪', '千歲', '千歳', 'sapporo', 'hokkaido'] },
    { name: '北海道函館', short: '函館', lat: 41.7687, lng: 140.7288, keys: ['函館', '湯之川', 'hakodate'] },
    { name: '北海道小樽', short: '小樽', lat: 43.1907, lng: 140.9947, keys: ['小樽', 'otaru'] },
    { name: '北海道旭川', short: '旭川', lat: 43.7706, lng: 142.3650, keys: ['旭川', '富良野', '美瑛', '層雲峽', 'asahikawa', 'furano'] },
    { name: '北海道登別', short: '登別', lat: 42.4128, lng: 141.1066, keys: ['登別', '洞爺湖', 'noboribetsu', 'toya'] },
    { name: '日本沖繩', short: '沖繩', lat: 26.2124, lng: 127.6809, keys: ['沖繩', '沖縄', '那霸', '那覇', '國際通', '恩納', '北谷', '美國村', '名護', '石垣島', '宮古島', 'okinawa', 'naha'] },
    { name: '日本福岡', short: '福岡', lat: 33.5902, lng: 130.4017, keys: ['福岡', '博多', '天神', '中洲', '九州', 'fukuoka', 'hakata'] },
    { name: '日本熊本', short: '熊本', lat: 32.8031, lng: 130.7079, keys: ['熊本', '阿蘇', '黑川溫泉', 'kumamoto', 'aso'] },
    { name: '日本由布院', short: '由布院', lat: 33.2660, lng: 131.3550, keys: ['由布院', '湯布院', '別府', '大分', 'yufuin', 'beppu'] },
    { name: '日本長崎', short: '長崎', lat: 32.7503, lng: 129.8777, keys: ['長崎', '豪斯登堡', '佐世保', 'nagasaki'] },
    { name: '日本鹿兒島', short: '鹿兒島', lat: 31.5966, lng: 130.5571, keys: ['鹿兒島', '鹿児島', '櫻島', '指宿', '霧島', 'kagoshima'] },
    { name: '日本名古屋', short: '名古屋', lat: 35.1815, lng: 136.9066, keys: ['名古屋', '中部', '愛知', '栄', 'nagoya'] },
    { name: '日本橫濱', short: '橫濱', lat: 35.4437, lng: 139.6380, keys: ['橫濱', '横浜', '鎌倉', '江之島', '神奈川', 'yokohama', 'kamakura'] },
    { name: '日本神戶', short: '神戶', lat: 34.6901, lng: 135.1955, keys: ['神戶', '神戸', '有馬溫泉', '姬路', '兵庫', 'kobe'] },
    { name: '日本奈良', short: '奈良', lat: 34.6851, lng: 135.8048, keys: ['奈良', 'nara'] },
    { name: '日本箱根', short: '箱根', lat: 35.2324, lng: 139.1069, keys: ['箱根', '伊豆', '熱海', '強羅', '小田原', 'hakone', 'atami'] },
    { name: '日本河口湖', short: '河口湖', lat: 35.5171, lng: 138.7518, keys: ['河口湖', '富士山', '富士河口湖', '山梨', 'kawaguchiko'] },
    { name: '日本輕井澤', short: '輕井澤', lat: 36.3489, lng: 138.5970, keys: ['輕井澤', '軽井沢', '長野', '松本', '白馬', 'karuizawa', 'nagano'] },
    { name: '日本日光', short: '日光', lat: 36.7198, lng: 139.6982, keys: ['日光', '鬼怒川', '栃木', '那須', 'nikko'] },
    { name: '日本金澤', short: '金澤', lat: 36.5613, lng: 136.6562, keys: ['金澤', '金沢', '石川', '北陸', '加賀', 'kanazawa'] },
    { name: '日本高山', short: '高山', lat: 36.1461, lng: 137.2522, keys: ['高山', '白川鄉', '白川郷', '合掌村', '飛驒', '下呂', '岐阜', 'takayama'] },
    { name: '日本富山', short: '富山', lat: 36.6959, lng: 137.2137, keys: ['富山', '立山黑部', '黑部立山', 'toyama'] },
    { name: '日本廣島', short: '廣島', lat: 34.3853, lng: 132.4553, keys: ['廣島', '広島', '宮島', '尾道', 'hiroshima'] },
    { name: '日本岡山', short: '岡山', lat: 34.6551, lng: 133.9195, keys: ['岡山', '倉敷', 'okayama'] },
    { name: '日本高松', short: '高松', lat: 34.3428, lng: 134.0466, keys: ['高松', '四國', '香川', '小豆島', 'takamatsu'] },
    { name: '日本松山', short: '松山', lat: 33.8392, lng: 132.7657, keys: ['松山', '道後溫泉', '愛媛', 'matsuyama'] },

    // 🇰🇷 韓國與 🇭🇰🇲🇴🇸🇬🇹🇭🇻🇳🇲🇾🇮🇩🇵🇭 亞洲熱門
    { name: '韓國首爾', short: '首爾', lat: 37.5665, lng: 126.9780, keys: ['首爾', '明洞', '弘大', '江南', '東大門', '梨泰院', 'seoul', 'myeongdong', 'hongdae', 'gangnam'] },
    { name: '韓國釜山', short: '釜山', lat: 35.1796, lng: 129.0756, keys: ['釜山', '海雲台', '西面', '廣安里', 'busan', 'haeundae'] },
    { name: '韓國濟州島', short: '濟州島', lat: 33.4996, lng: 126.5312, keys: ['濟州島', '濟州', '西歸浦', 'jeju'] },
    { name: '韓國大邱', short: '大邱', lat: 35.8714, lng: 128.6014, keys: ['大邱', 'daegu'] },
    { name: '香港', short: '香港', lat: 22.3193, lng: 114.1694, keys: ['香港', '尖沙咀', '中環', '銅鑼灣', '旺角', '九龍', 'hong kong'] },
    { name: '澳門', short: '澳門', lat: 22.1987, lng: 113.5439, keys: ['澳門', '氹仔', '路氹', 'macau'] },
    { name: '新加坡', short: '新加坡', lat: 1.3521, lng: 103.8198, keys: ['新加坡', '聖淘沙', 'singapore'] },
    { name: '泰國曼谷', short: '曼谷', lat: 13.7563, lng: 100.5018, keys: ['曼谷', '泰國', 'bangkok'] },
    { name: '泰國清邁', short: '清邁', lat: 18.7883, lng: 98.9853, keys: ['清邁', 'chiang mai'] },
    { name: '泰國普吉島', short: '普吉島', lat: 7.8804, lng: 98.3923, keys: ['普吉島', '普吉', 'phuket'] },
    { name: '越南河內', short: '河內', lat: 21.0285, lng: 105.8542, keys: ['河內', '下龍灣', 'hanoi'] },
    { name: '越南胡志明市', short: '胡志明', lat: 10.8231, lng: 106.6297, keys: ['胡志明', '西貢', 'ho chi minh'] },
    { name: '越南峴港', short: '峴港', lat: 16.0544, lng: 108.2022, keys: ['峴港', '會安', 'da nang', 'hoi an'] },
    { name: '越南富國島', short: '富國島', lat: 10.2899, lng: 103.9840, keys: ['富國島', 'phu quoc'] },
    { name: '馬來西亞吉隆坡', short: '吉隆坡', lat: 3.1390, lng: 101.6869, keys: ['吉隆坡', '馬來西亞', 'kuala lumpur'] },
    { name: '馬來西亞檳城', short: '檳城', lat: 5.4141, lng: 100.3288, keys: ['檳城', 'penang'] },
    { name: '馬來西亞沙巴', short: '沙巴', lat: 5.9804, lng: 116.0735, keys: ['亞庇', '沙巴', 'sabah', 'kota kinabalu'] },
    { name: '印尼峇里島', short: '峇里島', lat: -8.4095, lng: 115.1889, keys: ['峇里島', '巴厘島', '庫塔', '烏布', '水明漾', 'bali', 'ubud'] },
    { name: '菲律賓宿霧', short: '宿霧', lat: 10.3157, lng: 123.8854, keys: ['宿霧', 'cebu'] },
    { name: '菲律賓長灘島', short: '長灘島', lat: 11.9674, lng: 121.9248, keys: ['長灘島', 'boracay'] },

    // 🌍 歐美紐澳熱門
    { name: '澳洲雪梨', short: '雪梨', lat: -33.8688, lng: 151.2093, keys: ['雪梨', '悉尼', 'sydney'] },
    { name: '澳洲墨爾本', short: '墨爾本', lat: -37.8136, lng: 144.9631, keys: ['墨爾本', 'melbourne'] },
    { name: '紐西蘭奧克蘭', short: '奧克蘭', lat: -36.8485, lng: 174.7633, keys: ['奧克蘭', '紐西蘭', 'auckland'] },
    { name: '紐西蘭皇后鎮', short: '皇后鎮', lat: -45.0312, lng: 168.6626, keys: ['皇后鎮', 'queenstown'] },
    { name: '英國倫敦', short: '倫敦', lat: 51.5074, lng: -0.1278, keys: ['倫敦', '英國', 'london'] },
    { name: '法國巴黎', short: '巴黎', lat: 48.8566, lng: 2.3522, keys: ['巴黎', '法國', 'paris'] },
    { name: '義大利羅馬', short: '羅馬', lat: 41.9028, lng: 12.4964, keys: ['羅馬', '義大利', 'rome', 'roma'] },
    { name: '義大利米蘭', short: '米蘭', lat: 45.4642, lng: 9.1900, keys: ['米蘭', 'milan', 'milano'] },
    { name: '義大利威尼斯', short: '威尼斯', lat: 45.4408, lng: 12.3155, keys: ['威尼斯', 'venice', 'venezia'] },
    { name: '瑞士蘇黎世', short: '蘇黎世', lat: 47.3769, lng: 8.5417, keys: ['蘇黎世', '瑞士', 'zurich', 'zürich'] },
    { name: '瑞士因特拉肯', short: '因特拉肯', lat: 46.6863, lng: 7.8632, keys: ['因特拉肯', '少女峰', '格林德瓦', 'interlaken', 'grindelwald'] },
    { name: '瑞士策馬特', short: '策馬特', lat: 46.0207, lng: 7.7491, keys: ['策馬特', '馬特洪峰', 'zermatt'] },
    { name: '德國慕尼黑', short: '慕尼黑', lat: 48.1351, lng: 11.5820, keys: ['慕尼黑', '德國', 'munich', 'münchen'] },
    { name: '奧地利維也納', short: '維也納', lat: 48.2082, lng: 16.3738, keys: ['維也納', '奧地利', 'vienna', 'wien'] },
    { name: '捷克布拉格', short: '布拉格', lat: 50.0755, lng: 14.4378, keys: ['布拉格', '捷克', 'prague', 'praha'] },
    { name: '西班牙巴塞隆納', short: '巴塞隆納', lat: 41.3874, lng: 2.1686, keys: ['巴塞隆納', '西班牙', 'barcelona'] },
    { name: '荷蘭阿姆斯特丹', short: '阿姆斯特丹', lat: 52.3676, lng: 4.9041, keys: ['阿姆斯特丹', '荷蘭', 'amsterdam'] },
    { name: '冰島雷克雅維克', short: '雷克雅維克', lat: 64.1466, lng: -21.9426, keys: ['雷克雅維克', '冰島', 'reykjavik'] },
    { name: '美國紐約', short: '紐約', lat: 40.7128, lng: -74.0060, keys: ['紐約', 'new york'] },
    { name: '美國洛杉磯', short: '洛杉磯', lat: 34.0522, lng: -118.2437, keys: ['洛杉磯', 'los angeles'] },
    { name: '美國舊金山', short: '舊金山', lat: 37.7749, lng: -122.4194, keys: ['舊金山', 'san francisco'] },
    { name: '美國夏威夷', short: '夏威夷', lat: 21.3069, lng: -157.8583, keys: ['夏威夷', '檀香山', 'hawaii', 'honolulu'] },
    { name: '加拿大溫哥華', short: '溫哥華', lat: 49.2827, lng: -123.1207, keys: ['溫哥華', 'vancouver'] },
    { name: '土耳其伊斯坦堡', short: '伊斯坦堡', lat: 41.0082, lng: 28.9784, keys: ['伊斯坦堡', '土耳其', 'istanbul'] },
    { name: '杜拜', short: '杜拜', lat: 25.2048, lng: 55.2708, keys: ['杜拜', 'dubai'] }
  ];

  /**
   * 將「日本・東京」「台灣台北」「北海道札幌」等複合地名清洗成乾淨的單一城市名
   */
  function toSingleCityName(rawStr) {
    let s = String(rawStr || '').trim();
    if (!s) return '目的地';
    if (s.includes('・')) {
      s = s.split('・').pop().trim();
    }
    if (/[、,，／]/.test(s)) {
      s = s.split(/[、,，／]/)[0].trim();
    }
    const countryPrefixes = [
      '台灣', '臺灣', '日本', '北海道', '韓國', '泰國', '越南', '馬來西亞',
      '印尼', '菲律賓', '澳洲', '紐西蘭', '英國', '法國', '義大利', '瑞士',
      '德國', '奧地利', '捷克', '西班牙', '荷蘭', '冰島', '美國', '加拿大', '土耳其'
    ];
    for (const pre of countryPrefixes) {
      if (s.startsWith(pre) && s.length > pre.length) {
        s = s.slice(pre.length).trim();
        break;
      }
    }
    return s || String(rawStr || '').trim();
  }

  function matchPresetLocation(rawStr) {
    const q = String(rawStr || '').trim().toLowerCase();
    if (!q) return null;
    let best = null;
    let bestLen = 0;
    for (const loc of PRESET_LOCATIONS) {
      for (const kw of loc.keys) {
        const kLow = kw.toLowerCase();
        if (q.includes(kLow) && kLow.length > bestLen) {
          best = loc;
          bestLen = kLow.length;
        }
      }
    }
    return best;
  }

  // ==========================================================================
  // 3. 氣象解讀、穿搭分析、時區計算與排版工具函式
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
   * 依 WMO 氣象代碼與日夜狀態轉換為圖示、中文說明與天空主題
   */
  function getWmoInfo(code, isDay = 1) {
    const c = Number(code);
    const night = isDay === 0;
    if (c === 0) {
      return { icon: night ? '🌙' : '☀️', desc: night ? '晴朗夜空' : '晴朗無雲', theme: night ? 'night' : 'sunny' };
    }
    if (c === 1) {
      return { icon: night ? '🌙' : '🌤️', desc: night ? '微雲晴夜' : '晴時多雲', theme: night ? 'night' : 'sunny' };
    }
    if (c === 2) {
      return { icon: night ? '☁️' : '⛅', desc: '局部多雲', theme: night ? 'night' : 'cloudy' };
    }
    if (c === 3) {
      return { icon: '☁️', desc: '陰天多雲', theme: night ? 'night' : 'cloudy' };
    }
    if (c === 45 || c === 48) {
      return { icon: '🌫️', desc: '有霧能見度低', theme: 'cloudy' };
    }
    if ([51, 53, 55, 56, 57].includes(c)) {
      return { icon: '🌦️', desc: '毛毛細雨', theme: 'rain' };
    }
    if ([61, 63, 65, 66, 67, 80, 81, 82].includes(c)) {
      return { icon: '🌧️', desc: c >= 65 || c >= 81 ? '陣雨偏大' : '陰有陣雨', theme: 'rain' };
    }
    if ([71, 73, 75, 77, 85, 86].includes(c)) {
      return { icon: c >= 75 || c === 86 ? '❄️' : '🌨️', desc: c >= 75 || c === 86 ? '降雪紛飛' : '短暫陣雪', theme: 'snow' };
    }
    if ([95, 96, 99].includes(c)) {
      return { icon: '⛈️', desc: '雷陣雨', theme: 'rain' };
    }
    return { icon: night ? '☁️' : '⛅', desc: '多雲', theme: night ? 'night' : 'cloudy' };
  }

  /**
   * 依高／低溫回傳 Apple Weather 風格漸層彩條
   */
  function getTempGradient(min, max) {
    const stopColor = (t) => {
      if (t <= -3) return '#93c5fd'; // 冰藍
      if (t <= 4) return '#38bdf8';  // 天藍
      if (t <= 10) return '#34d399'; // 清綠
      if (t <= 18) return '#facc15'; // 暖黃
      if (t <= 24) return '#fb923c'; // 暖橘
      return '#f43f5e';              // 炎紅
    };
    return `linear-gradient(90deg, ${stopColor(min)}, ${stopColor(max)})`;
  }

  function getUvMeta(uvRaw) {
    const val = Math.round(Number(uvRaw) || 0);
    let label = '低量';
    if (val >= 11) label = '危險';
    else if (val >= 8) label = '過量';
    else if (val >= 6) label = '高量';
    else if (val >= 3) label = '中量';
    const pct = Math.min(100, Math.max(8, Math.round((val / 11) * 100)));
    return { val, label, pct };
  }

  function getHumidityNote(h) {
    const n = Number(h) || 0;
    if (n <= 40) return '空氣偏乾，記得補水與護唇';
    if (n <= 65) return '乾爽舒適，體感怡人';
    if (n <= 80) return '濕度稍高，微帶濕氣';
    return '空氣潮濕，注意防潮防雨';
  }

  function getWindNote(w) {
    const n = Number(w) || 0;
    if (n < 10) return '微風輕拂，幾乎無風感';
    if (n < 20) return '和風吹拂，體感略涼';
    if (n < 32) return '陣風偏強，留意防風保暖';
    return '強風明顯，撐傘與戶外留意安全';
  }

  /**
   * 智慧穿搭與出門裝備建議分析引擎
   */
  function buildOutfitTips({ temp, feelsLike, high, low, maxPop, uv, wind, weatherCode }) {
    const tips = [];
    const diff = high - low;
    const isSnow = [71, 73, 75, 77, 85, 86].includes(Number(weatherCode));

    if (isSnow || feelsLike <= 2) {
      tips.push('🧤 體感寒冷，務必穿防風羽絨衣、戴毛帽與手套');
    } else if (feelsLike <= 10) {
      tips.push('🧥 氣溫偏冷，建議保暖外套配毛衣或發熱衣');
    } else if (feelsLike <= 17) {
      tips.push('🧶 涼爽宜人，建議長袖搭配薄風衣或針織外套');
    } else if (feelsLike <= 25) {
      tips.push('👕 氣候舒適，短袖配薄襯衫或防曬小外套剛剛好');
    } else {
      tips.push('🩳 天氣偏熱，建議透氣輕便衣物並隨時補充水分');
    }

    if (diff >= 8) {
      tips.push(`🌡️ 日夜溫差達 ${diff}°C，採洋蔥式穿法最實用`);
    }
    if (isSnow) {
      tips.push('🥾 路面可能濕滑結冰，建議穿防水防滑鞋');
    } else if (maxPop >= 50) {
      tips.push(`☂️ 降雨機率 ${maxPop}%，記得攜帶折疊傘或防潑水外套`);
    } else if (maxPop >= 30) {
      tips.push(`🌦️ 降雨機率 ${maxPop}%，包包可放把輕便雨傘備用`);
    }
    if (uv >= 6) {
      tips.push(`🕶️ 紫外線強 (UV ${Math.round(uv)})，記得擦防曬與戴墨鏡`);
    } else if (wind >= 25) {
      tips.push('💨 風勢偏大，體感會比實際溫度更低');
    }
    if (tips.length < 2 && maxPop < 30 && !isSnow) {
      tips.push('✨ 今日降雨機率低，很適合安排戶外散步行程');
    }
    return tips.slice(0, 3);
  }

  /**
   * 格式化當地即時時間與台灣 (UTC+8) 時差
   */
  function formatLocalTimeInfo(timezone, utcOffsetSec) {
    try {
      const now = new Date();
      let timeStr = '';
      if (timezone) {
        timeStr = new Intl.DateTimeFormat('zh-TW', {
          timeZone: timezone,
          hour: '2-digit',
          minute: '2-digit',
          hour12: false
        }).format(now);
      } else if (typeof utcOffsetSec === 'number') {
        const localMs = now.getTime() + now.getTimezoneOffset() * 60000 + utcOffsetSec * 1000;
        const d = new Date(localMs);
        timeStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      }
      if (!timeStr) return '';

      if (typeof utcOffsetSec === 'number') {
        const diffHours = (utcOffsetSec - 28800) / 3600;
        if (Math.abs(diffHours) < 0.01) {
          return `當地 ${timeStr}（與台灣同步）`;
        }
        const absH = Number.isInteger(Math.abs(diffHours))
          ? String(Math.abs(diffHours))
          : Math.abs(diffHours).toFixed(1);
        return diffHours > 0
          ? `當地 ${timeStr}（快台灣 ${absH} 小時）`
          : `當地 ${timeStr}（慢台灣 ${absH} 小時）`;
      }
      return `當地時間 ${timeStr}`;
    } catch (e) {
      return '';
    }
  }

  /**
   * 檢查 14 天預報的日期是否剛好落在目前行程天數內 -> 產生 Day 1 ~ Day N 徽章
   */
  function getTripDayBadge(isoDate) {
    const startStr = state.vm?.tripData?.startDate;
    const totalDays = Array.isArray(state.vm?.tripData?.itinerary) ? state.vm.tripData.itinerary.length : 0;
    if (!startStr || !isoDate || totalDays <= 0) return '';

    const sParts = String(startStr).split(/[-/]/).map(Number);
    const tParts = String(isoDate).split(/[-/]/).map(Number);
    if (sParts.length < 3 || tParts.length < 3) return '';

    const startMs = new Date(sParts[0], sParts[1] - 1, sParts[2]).getTime();
    const targetMs = new Date(tParts[0], tParts[1] - 1, tParts[2]).getTime();
    const diff = Math.round((targetMs - startMs) / 86400000) + 1;

    if (diff >= 1 && diff <= totalDays) {
      return `Day ${diff}`;
    }
    return '';
  }

  function extractHHMM(isoStr) {
    if (!isoStr) return '--:--';
    const parts = String(isoStr).split('T');
    return parts[1] ? parts[1].slice(0, 5) : '--:--';
  }

  function calcSunProgress(curIso, riseIso, setIso) {
    const toMin = (s) => {
      const hm = extractHHMM(s);
      const [h, m] = hm.split(':').map(Number);
      return (isNaN(h) || isNaN(m)) ? null : h * 60 + m;
    };
    const cur = toMin(curIso);
    const rise = toMin(riseIso);
    const set = toMin(setIso);
    if (cur === null || rise === null || set === null || set <= rise) return 0.5;
    if (cur <= rise) return 0.04;
    if (cur >= set) return 0.96;
    return Math.min(0.96, Math.max(0.04, (cur - rise) / (set - rise)));
  }

  // ==========================================================================
  // 4. Open-Meteo 免費地理搜尋與 14 天氣象預報 API（完全免 API Key）
  // ==========================================================================
  async function geocodeSearch(query, count = 5) {
    const q = String(query || '').trim();
    if (!q) return [];
    try {
      const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=${count}&language=zh&format=json`;
      const res = await fetch(url);
      if (!res.ok) return [];
      const data = await res.json();
      const list = Array.isArray(data?.results) ? data.results : [];
      return list.map(r => ({
        name: r.name || q,
        admin: [r.admin1, r.country].filter(Boolean).join(' · '),
        lat: r.latitude,
        lng: r.longitude
      }));
    } catch (e) {
      return [];
    }
  }

  async function fetchCityWeather(city, forceRefresh = false) {
    if (!city || typeof city.lat !== 'number' || typeof city.lng !== 'number') {
      throw new Error('缺少有效經緯度座標');
    }
    const cacheKey = `${Number(city.lat).toFixed(3)},${Number(city.lng).toFixed(3)}`;
    if (!forceRefresh && state.weatherCache.has(cacheKey)) {
      const entry = state.weatherCache.get(cacheKey);
      if (Date.now() - entry.ts < CACHE_TTL_MS) {
        return entry.data;
      }
    }

    const params = new URLSearchParams({
      latitude: String(city.lat),
      longitude: String(city.lng),
      current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m',
      hourly: 'temperature_2m,precipitation_probability,weather_code,is_day,uv_index',
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max,wind_speed_10m_max',
      timezone: 'auto',
      forecast_days: '14'
    });

    const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`);
    if (!res.ok) throw new Error('氣象 API 回應異常');
    const json = await res.json();

    const cur = json.current || {};
    const hourlyRaw = json.hourly || {};
    const dailyRaw = json.daily || {};

    const curIsDay = cur.is_day !== undefined ? cur.is_day : 1;
    const curWmo = getWmoInfo(cur.weather_code, curIsDay);
    const temp = Math.round(cur.temperature_2m ?? 0);
    const feelsLike = Math.round(cur.apparent_temperature ?? temp);
    const humidity = Math.round(cur.relative_humidity_2m ?? 60);
    const wind = Math.round(cur.wind_speed_10m ?? 0);

    // 解析未來 24 小時逐時預報
    const hTimes = Array.isArray(hourlyRaw.time) ? hourlyRaw.time : [];
    const curHourPrefix = String(cur.time || '').slice(0, 13); // "YYYY-MM-DDTHH"
    let startHourIdx = hTimes.findIndex(t => String(t).startsWith(curHourPrefix));
    if (startHourIdx < 0) startHourIdx = 0;

    const hourly = [];
    for (let i = 0; i < 24 && (startHourIdx + i) < hTimes.length; i++) {
      const idx = startHourIdx + i;
      const tStr = String(hTimes[idx] || '');
      const hh = tStr.split('T')[1]?.slice(0, 2) || '00';
      const hIsDay = hourlyRaw.is_day ? hourlyRaw.is_day[idx] : 1;
      const hWmo = getWmoInfo(hourlyRaw.weather_code?.[idx], hIsDay);
      hourly.push({
        label: i === 0 ? '現在' : `${hh}時`,
        icon: hWmo.icon,
        pop: Math.round(hourlyRaw.precipitation_probability?.[idx] ?? 0),
        temp: Math.round(hourlyRaw.temperature_2m?.[idx] ?? temp)
      });
    }

    const curUv = Math.round(hourlyRaw.uv_index?.[startHourIdx] ?? dailyRaw.uv_index_max?.[0] ?? 0);

    // 解析 14 天每日預報
    const dTimes = Array.isArray(dailyRaw.time) ? dailyRaw.time : [];
    const wkNames = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];
    const daily = dTimes.map((iso, i) => {
      const parts = String(iso).split('-').map(Number);
      const dObj = new Date(parts[0], parts[1] - 1, parts[2]);
      const mm = String(parts[1]).padStart(2, '0');
      const dd = String(parts[2]).padStart(2, '0');
      const dWmo = getWmoInfo(dailyRaw.weather_code?.[i], 1);
      return {
        iso,
        dateStr: `${mm}/${dd}`,
        wk: i === 0 ? '今天' : wkNames[dObj.getDay()],
        icon: dWmo.icon,
        desc: dWmo.desc,
        pop: Math.round(dailyRaw.precipitation_probability_max?.[i] ?? 0),
        min: Math.round(dailyRaw.temperature_2m_min?.[i] ?? temp),
        max: Math.round(dailyRaw.temperature_2m_max?.[i] ?? temp),
        wind: Math.round(dailyRaw.wind_speed_10m_max?.[i] ?? 0),
        uv: Math.round(dailyRaw.uv_index_max?.[i] ?? 0),
        sunrise: extractHHMM(dailyRaw.sunrise?.[i]),
        sunset: extractHHMM(dailyRaw.sunset?.[i])
      };
    });

    const today = daily[0] || {
      max: temp,
      min: temp,
      pop: 0,
      sunrise: '06:00',
      sunset: '18:00'
    };

    const parsed = {
      temp,
      feelsLike,
      high: today.max,
      low: today.min,
      humidity,
      wind,
      uv: curUv,
      icon: curWmo.icon,
      condition: curWmo.desc,
      theme: curWmo.theme,
      timezone: json.timezone || '',
      utcOffsetSec: typeof json.utc_offset_seconds === 'number' ? json.utc_offset_seconds : null,
      sunrise: today.sunrise,
      sunset: today.sunset,
      sunProgress: calcSunProgress(cur.time, dailyRaw.sunrise?.[0], dailyRaw.sunset?.[0]),
      tips: buildOutfitTips({
        temp,
        feelsLike,
        high: today.max,
        low: today.min,
        maxPop: today.pop,
        uv: Math.max(curUv, dailyRaw.uv_index_max?.[0] ?? 0),
        wind,
        weatherCode: cur.weather_code
      }),
      hourly,
      daily
    };

    state.weatherCache.set(cacheKey, { ts: Date.now(), data: parsed });
    return parsed;
  }

  // ==========================================================================
  // 5. 多城市清單存取（依每趟行程獨立保存於 localStorage，並與行程設定多目的地聯動）
  // ==========================================================================
  function getTripStorageId() {
    return state.vm?.currentTripId || state.vm?.tripData?.tripName || 'default_trip';
  }

  function getHotelSignature() {
    const hotels = Array.isArray(state.vm?.tripData?.accommodations) ? state.vm.tripData.accommodations : [];
    const startDate = String(state.vm?.tripData?.startDate || '');
    const hSig = hotels
      .map(h => `${h?.dateRange || ''}|${h?.address || ''}|${h?.name || ''}|${h?.nameEn || ''}`)
      .join(';');
    return `${startDate}#${hSig}`;
  }

  function getTripDestSignature() {
    const destStr = String(state.vm?.tripData?.destination || '').trim();
    const list = Array.isArray(state.vm?.tripData?.destinations) ? state.vm.tripData.destinations : [];
    const listSig = list.map(d => `${d.countryCode || ''}:${d.name || ''}:${d.lat ?? ''},${d.lng ?? ''}`).join('|');
    return `${getTripStorageId()}|${destStr}|${listSig}|${getHotelSignature()}`;
  }

  function formatDateISO(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function parseHotelDateRange(rangeStr) {
    if (!rangeStr) return null;
    const parts = String(rangeStr).split(/\s*(?:至|~|～|to)\s*/i).map(s => s.trim()).filter(Boolean);
    const parseOne = (str) => {
      const m = String(str || '').match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
      if (!m) return null;
      const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
      return isNaN(d.getTime()) ? null : d;
    };
    const start = parseOne(parts[0]);
    if (!start) return null;
    const end = parseOne(parts[1]) || start;
    return { start, end };
  }

  /**
   * 依飯店地址與中英文名稱辨識所屬單一城市（優先比對行程已設定的目的地，再查內建字典）
   */
  function resolveHotelCity(hotel) {
    if (!hotel) return null;
    const combined = `${hotel.address || ''} ${hotel.name || ''} ${hotel.nameEn || ''}`.trim();
    if (!combined) return null;
    const low = combined.toLowerCase();

    // 1. 優先比對行程已經建立好的城市（確保座標與名稱完全一致）
    for (const c of state.cities) {
      const shortLow = String(c.short || c.name || '').trim().toLowerCase();
      if (shortLow.length >= 2 && low.includes(shortLow)) {
        return {
          id: c.id,
          name: toSingleCityName(c.name),
          short: toSingleCityName(c.short || c.name),
          lat: c.lat,
          lng: c.lng
        };
      }
    }

    // 2. 比對內建 80+ 城市與飯店商圈字典
    const preset = matchPresetLocation(combined);
    if (preset) {
      const existing = state.cities.find(c => Math.abs(c.lat - preset.lat) < 0.06 && Math.abs(c.lng - preset.lng) < 0.06);
      if (existing) {
        return {
          id: existing.id,
          name: toSingleCityName(existing.name),
          short: toSingleCityName(existing.short || existing.name),
          lat: existing.lat,
          lng: existing.lng
        };
      }
      return {
        id: `hotel_city_${preset.short}`,
        name: preset.short,
        short: preset.short,
        lat: preset.lat,
        lng: preset.lng
      };
    }
    return null;
  }

  /**
   * 建立「方案 B：隨住宿自動切換」排程表
   * - 每一晚依入住飯店決定城市
   * - 最後退房日（當天沒有新入住）自動沿用退房城市
   * - 若旅程進行中，算出「今晚所在城市」供頂部膠囊與主視覺即時切換
   */
  function buildHotelSchedule() {
    const hotels = Array.isArray(state.vm?.tripData?.accommodations) ? state.vm.tripData.accommodations : [];
    const primaryFallback = state.cities[0] || null;
    const dateCityMap = new Map(); // "YYYY-MM-DD" -> { city, hotelName, isCheckoutDay }
    const checkoutCandidates = [];
    const uniqueCityMap = new Map();

    const registerUnique = (city) => {
      if (!city) return;
      const key = `${Number(city.lat).toFixed(2)},${Number(city.lng).toFixed(2)}`;
      if (!uniqueCityMap.has(key)) uniqueCityMap.set(key, city);
    };

    hotels.forEach(h => {
      const range = parseHotelDateRange(h?.dateRange);
      if (!range) return;
      const resolved = resolveHotelCity(h) || primaryFallback;
      if (!resolved) return;

      const hotelTitle = String(h.name || h.nameEn || '').trim();
      registerUnique(resolved);

      const startMs = range.start.getTime();
      const endMs = range.end.getTime();
      const nights = Math.max(0, Math.round((endMs - startMs) / 86400000));

      if (nights === 0) {
        const iso = formatDateISO(range.start);
        dateCityMap.set(iso, { city: resolved, hotelName: hotelTitle, isCheckoutDay: false });
      } else {
        // 入住當晚至退房前一晚
        for (let i = 0; i < nights && i < 60; i++) {
          const d = new Date(startMs + i * 86400000);
          dateCityMap.set(formatDateISO(d), { city: resolved, hotelName: hotelTitle, isCheckoutDay: false });
        }
        // 紀錄退房日（若退房日當晚無其他飯店入住，就沿用此城市）
        checkoutCandidates.push({
          iso: formatDateISO(range.end),
          city: resolved,
          hotelName: hotelTitle
        });
      }
    });

    checkoutCandidates.forEach(item => {
      if (!dateCityMap.has(item.iso)) {
        dateCityMap.set(item.iso, { city: item.city, hotelName: item.hotelName, isCheckoutDay: true });
      }
    });

    const todayIso = formatDateISO(new Date());
    const todayEntry = dateCityMap.get(todayIso) || null;

    // 找出依日期排序的第一晚住宿
    const sortedDates = Array.from(dateCityMap.keys()).sort();
    const firstEntry = sortedDates.length > 0 ? dateCityMap.get(sortedDates[0]) : null;

    const uniqueCities = Array.from(uniqueCityMap.values());
    // 只要住宿涵蓋 2 個以上不同城市，或任一住宿城市與主目的地不同，即開啟「🏨 隨住宿」模式
    const hasDiffFromPrimary = primaryFallback && uniqueCities.some(
      c => Math.abs(c.lat - primaryFallback.lat) > 0.08 || Math.abs(c.lng - primaryFallback.lng) > 0.08
    );
    const hasMultiHotelMode = uniqueCities.length >= 2 || Boolean(hasDiffFromPrimary);

    return {
      hasMultiHotelMode,
      dateCityMap,
      todayEntry,
      firstEntry,
      uniqueCities
    };
  }

  function loadSavedExtraCities() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const map = JSON.parse(raw);
      const list = map[getTripStorageId()];
      return Array.isArray(list) ? list.filter(c => c && c.name && typeof c.lat === 'number' && typeof c.lng === 'number') : [];
    } catch (e) {
      return [];
    }
  }

  function saveExtraCities() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const map = raw ? JSON.parse(raw) : {};
      map[getTripStorageId()] = state.cities
        .filter(c => !c.isDefault && !c.isTripDest)
        .map(c => ({ id: c.id, name: c.name, short: c.short, lat: c.lat, lng: c.lng }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    } catch (e) {}
  }

  /**
   * 依行程設定的多目的地（或舊版單一目的地）初始化城市清單，並同步更新頂部天氣膠囊
   */
  async function syncDefaultCityForTrip(autoFillHeader = true, forceUpdateHeader = false) {
    const dest = String(state.vm?.tripData?.destination || '').trim();
    const structuredDests = Array.isArray(state.vm?.tripData?.destinations)
      ? state.vm.tripData.destinations.filter(d => d && d.name)
      : [];
    const extraCities = loadSavedExtraCities();
    const tripCities = [];

    // 1. 優先讀取 destination-plugin.js 儲存的多目的地清單
    if (structuredDests.length > 0) {
      for (let i = 0; i < structuredDests.length; i++) {
        const d = structuredDests[i];
        let lat = typeof d.lat === 'number' ? d.lat : null;
        let lng = typeof d.lng === 'number' ? d.lng : null;

        if (lat === null || lng === null) {
          const preset = matchPresetLocation(d.name);
          if (preset) {
            lat = preset.lat;
            lng = preset.lng;
          } else {
            const found = await geocodeSearch(`${d.countryName || ''} ${d.name}`.trim(), 1);
            if (found.length > 0) {
              lat = found[0].lat;
              lng = found[0].lng;
            }
          }
        }

        if (lat !== null && lng !== null) {
          const dup = tripCities.some(tc => Math.abs(tc.lat - lat) < 0.04 && Math.abs(tc.lng - lng) < 0.04);
          if (!dup) {
            const singleName = toSingleCityName(d.name);
            tripCities.push({
              id: `trip_dest_${i}_${singleName}`,
              name: singleName,
              short: singleName.length > 5 ? singleName.slice(0, 4) : singleName,
              lat,
              lng,
              isDefault: tripCities.length === 0,
              isTripDest: true
            });
          }
        }
      }
    }

    // 2. 若為舊行程（無 destinations 陣列），解析單一文字目的地（亦支援「日本・東京、仙台」寫法）
    if (tripCities.length === 0 && dest) {
      const segments = dest
        .split(/[、,，／]+/)
        .map(s => s.replace(/^[^・]+・/, '').trim())
        .filter(Boolean);
      const candidates = segments.length > 1 ? segments : [dest];

      for (let i = 0; i < candidates.length; i++) {
        const q = candidates[i];
        const preset = matchPresetLocation(q);
        if (preset) {
          const dup = tripCities.some(tc => Math.abs(tc.lat - preset.lat) < 0.04 && Math.abs(tc.lng - preset.lng) < 0.04);
          if (!dup) {
            tripCities.push({
              id: i === 0 ? 'default_dest' : `trip_dest_${i}_${preset.short}`,
              name: preset.short,
              short: preset.short,
              lat: preset.lat,
              lng: preset.lng,
              isDefault: tripCities.length === 0,
              isTripDest: true
            });
          }
        } else {
          const found = await geocodeSearch(q, 1);
          if (found.length > 0) {
            const top = found[0];
            const dup = tripCities.some(tc => Math.abs(tc.lat - top.lat) < 0.04 && Math.abs(tc.lng - top.lng) < 0.04);
            if (!dup) {
              const singleName = toSingleCityName(top.name);
              tripCities.push({
                id: i === 0 ? 'default_dest' : `trip_dest_${i}_${singleName}`,
                name: singleName,
                short: singleName.length > 5 ? singleName.slice(0, 4) : singleName,
                lat: top.lat,
                lng: top.lng,
                isDefault: tripCities.length === 0,
                isTripDest: true
              });
            }
          }
        }
      }
    }

    // 3. 若行程沒寫目的地或完全查不到，預設帶入台北並允許使用者在視窗內隨時搜尋
    if (tripCities.length === 0) {
      const fallbackSingle = dest ? toSingleCityName(dest) : '台北';
      tripCities.push({
        id: 'default_dest',
        name: fallbackSingle,
        short: fallbackSingle.length > 5 ? fallbackSingle.slice(0, 4) : fallbackSingle,
        lat: 25.0330,
        lng: 121.5654,
        isDefault: true,
        isTripDest: true
      });
    }

    // 合併使用者另外於天氣視窗搜尋暫存的城市（清洗為單一城市名並自動去重）
    const dedupExtras = extraCities
      .map(ex => {
        const cleanName = toSingleCityName(ex.name);
        return { ...ex, name: cleanName, short: cleanName.length > 5 ? cleanName.slice(0, 4) : cleanName };
      })
      .filter(ex => !tripCities.some(tc => Math.abs(tc.lat - ex.lat) < 0.05 && Math.abs(tc.lng - ex.lng) < 0.05));

    state.cities = [...tripCities, ...dedupExtras];

    // 建立「隨住宿自動切換」排程表
    state.hotelSchedule = buildHotelSchedule();

    const validIds = new Set(state.cities.map(c => c.id));
    if (state.hotelSchedule.hasMultiHotelMode) validIds.add(AUTO_HOTEL_ID);

    if (!state.activeCityId || !validIds.has(state.activeCityId)) {
      state.activeCityId = state.hotelSchedule.hasMultiHotelMode ? AUTO_HOTEL_ID : state.cities[0].id;
    }
    state.lastDestSynced = getTripDestSignature();

    // 同步頂部天氣小膠囊：旅程進行中優先同步「今晚飯店城市」，否則同步第一目的地
    if (autoFillHeader && state.vm && state.vm.appState === 'TRIP') {
      try {
        const headerCity = state.hotelSchedule?.todayEntry?.city || state.cities[0];
        const w = await fetchCityWeather(headerCity, false);
        const hasTodayHotel = Boolean(state.hotelSchedule?.todayEntry?.city);
        if (w && state.vm && (forceUpdateHeader || hasTodayHotel || !state.vm.currentWeather)) {
          state.vm.currentWeather = { temp: w.temp, icon: w.icon };
        }
      } catch (e) {}
    }
  }

  // ==========================================================================
  // 6. 獨立樣式注入（Apple Weather 精品風格，與 #app 零衝突）
  // ==========================================================================
  function injectStyles() {
    if (document.getElementById('swp-plugin-styles')) return;
    const style = document.createElement('style');
    style.id = 'swp-plugin-styles';
    style.textContent = `
      #swp-overlay-root, #swp-overlay-root * {
        box-sizing: border-box;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang TC", "Microsoft JhengHei", sans-serif;
        -webkit-tap-highlight-color: transparent;
      }

      .swp-tnum { font-variant-numeric: tabular-nums; }
      .swp-no-scroll::-webkit-scrollbar { display: none; }
      .swp-no-scroll { -ms-overflow-style: none; scrollbar-width: none; }

      /* 全螢幕遮罩（z-index: 740，低於大圖放大鏡 z-[800]） */
      .swp-backdrop {
        position: fixed;
        inset: 0;
        z-index: 740;
        background: rgba(15, 23, 42, 0.72);
        backdrop-filter: blur(7px);
        -webkit-backdrop-filter: blur(7px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 10px;
        overscroll-behavior: contain;
        touch-action: none;
      }

      @keyframes swpPop {
        from { opacity: 0; transform: translateY(14px) scale(0.96); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }

      /* 動態天空主視窗 */
      .swp-modal {
        position: relative;
        width: 100%;
        max-width: 450px;
        max-height: 90vh;
        border-radius: 30px;
        overflow: hidden;
        color: #ffffff;
        border: 1px solid rgba(255, 255, 255, 0.25);
        box-shadow: 0 26px 64px rgba(15, 23, 42, 0.45);
        display: flex;
        flex-direction: column;
        animation: swpPop 0.24s cubic-bezier(0.22, 1, 0.36, 1) forwards;
      }
      @media (min-width: 640px) {
        .swp-modal { max-width: 480px; }
      }

      .swp-sky-sunny {
        background: linear-gradient(165deg, #1d4ed8 0%, #2563eb 32%, #38bdf8 78%, #7dd3fc 100%);
      }
      .swp-sky-cloudy {
        background: linear-gradient(165deg, #334155 0%, #475569 38%, #64748b 78%, #94a3b8 100%);
      }
      .swp-sky-rain {
        background: linear-gradient(165deg, #1e293b 0%, #334155 40%, #475569 80%, #3b556e 100%);
      }
      .swp-sky-snow {
        background: linear-gradient(165deg, #334155 0%, #4e6b8a 42%, #7ea0be 80%, #cbd5e1 100%);
      }
      .swp-sky-night {
        background: linear-gradient(165deg, #090d1f 0%, #172042 42%, #1e2f5c 80%, #2c4175 100%);
      }

      /* 動態天氣粒子層 */
      .swp-particles {
        position: absolute;
        inset: 0;
        overflow: hidden;
        pointer-events: none;
        z-index: 0;
      }
      .swp-sun-glow {
        position: absolute;
        top: -65px;
        right: -45px;
        width: 240px;
        height: 240px;
        border-radius: 999px;
        background: radial-gradient(circle, rgba(254, 240, 138, 0.46) 0%, rgba(253, 224, 71, 0.12) 45%, rgba(255, 255, 255, 0) 72%);
        animation: swpPulse 6s ease-in-out infinite;
      }
      @keyframes swpPulse {
        0%, 100% { transform: scale(1); opacity: 0.85; }
        50% { transform: scale(1.12); opacity: 1; }
      }
      .swp-rain-drop {
        position: absolute;
        top: -28px;
        width: 1.5px;
        height: 18px;
        background: linear-gradient(to bottom, rgba(255, 255, 255, 0), rgba(186, 230, 253, 0.65));
        border-radius: 999px;
        opacity: 0;
        will-change: transform, opacity;
        animation: swpFallRain linear infinite;
      }
      @keyframes swpFallRain {
        0% { transform: translateY(0) rotate(12deg); opacity: 0; }
        12% { opacity: 0.9; }
        88% { opacity: 0.9; }
        100% { transform: translateY(860px) rotate(12deg); opacity: 0; }
      }
      .swp-snow-flake {
        position: absolute;
        top: -20px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.86);
        box-shadow: 0 0 6px rgba(255, 255, 255, 0.55);
        opacity: 0;
        will-change: transform, opacity;
        animation: swpFallSnow linear infinite;
      }
      @keyframes swpFallSnow {
        0% { transform: translate(0, 0); opacity: 0; }
        12% { opacity: 0.92; }
        50% { transform: translate(16px, 400px); opacity: 0.88; }
        100% { transform: translate(-12px, 860px); opacity: 0; }
      }
      .swp-star {
        position: absolute;
        border-radius: 999px;
        background: #ffffff;
        opacity: 0.25;
        animation: swpTwinkle ease-in-out infinite;
      }
      @keyframes swpTwinkle {
        0%, 100% { opacity: 0.25; transform: scale(0.9); }
        50% { opacity: 0.95; transform: scale(1.25); }
      }

      /* 頂部固定操作與搜尋區（獨立於捲動區之外，絕不被壓縮） */
      .swp-fixed-head {
        position: relative;
        z-index: 3;
        flex-shrink: 0;
        padding: 14px 15px 10px;
        display: flex;
        flex-direction: column;
        gap: 9px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.16);
        background: rgba(15, 23, 42, 0.14);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
      }
      @media (min-width: 520px) {
        .swp-fixed-head { padding: 16px 18px 12px; gap: 10px; }
      }

      /* 內容捲動層（所有子區塊鎖定 flex-shrink: 0 防止任何擠壓變形） */
      .swp-scroll {
        position: relative;
        z-index: 2;
        flex: 1;
        min-height: 0;
        padding: 12px 15px 20px;
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
        overscroll-behavior: contain;
        touch-action: pan-y;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .swp-scroll > * {
        flex-shrink: 0;
      }
      @media (min-width: 520px) {
        .swp-scroll { padding: 14px 18px 22px; gap: 14px; }
      }

      /* 毛玻璃卡片與按鈕 */
      .swp-glass {
        background: rgba(255, 255, 255, 0.14);
        backdrop-filter: blur(18px);
        -webkit-backdrop-filter: blur(18px);
        border: 1px solid rgba(255, 255, 255, 0.22);
        border-radius: 20px;
        box-shadow: 0 8px 28px rgba(15, 23, 42, 0.12);
      }
      .swp-icon-circle {
        width: 32px;
        height: 32px;
        border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.28);
        background: rgba(255, 255, 255, 0.18);
        color: #ffffff;
        font-size: 14px;
        font-weight: 900;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        transition: background 0.15s ease, transform 0.12s ease;
        flex-shrink: 0;
      }
      .swp-icon-circle:hover { background: rgba(255, 255, 255, 0.32); }
      .swp-icon-circle:active { transform: scale(0.94); }

      /* 頂部控制與多城市快切列 */
      .swp-top-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-shrink: 0;
      }
      .swp-status-dot {
        width: 8px;
        height: 8px;
        border-radius: 999px;
        background: #6ee7b7;
        box-shadow: 0 0 8px #6ee7b7;
        flex-shrink: 0;
      }
      .swp-top-lbl {
        font-size: 11.5px;
        font-weight: 800;
        color: rgba(255, 255, 255, 0.92);
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .swp-top-btns {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }

      /* 搜尋城市區塊 */
      .swp-search-box {
        display: flex;
        flex-direction: column;
        gap: 7px;
        flex-shrink: 0;
        width: 100%;
      }
      .swp-search-form {
        display: flex;
        align-items: center;
        gap: 6px;
        min-height: 42px;
        background: rgba(255, 255, 255, 0.2);
        border: 1px solid rgba(255, 255, 255, 0.38);
        border-radius: 15px;
        padding: 4px 5px 4px 8px;
        flex-shrink: 0;
      }
      .swp-search-input {
        flex: 1;
        min-width: 0;
        width: 100%;
        background: transparent;
        border: none;
        outline: none;
        color: #ffffff;
        font-size: 13px;
        font-weight: 800;
        line-height: 1.4;
        padding: 6px 4px;
      }
      .swp-search-input::placeholder { color: rgba(255, 255, 255, 0.72); }
      .swp-search-submit {
        border: none;
        background: #ffffff;
        color: #0f172a;
        border-radius: 11px;
        padding: 7px 13px;
        font-size: 12px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .swp-search-submit:hover { background: #f0f9ff; }
      .swp-search-results {
        display: flex;
        flex-direction: column;
        gap: 5px;
        max-height: 185px;
        overflow-y: auto;
        background: rgba(15, 23, 42, 0.52);
        border: 1px solid rgba(255, 255, 255, 0.24);
        border-radius: 14px;
        padding: 7px;
        flex-shrink: 0;
      }
      .swp-search-hit {
        border: none;
        background: rgba(255, 255, 255, 0.12);
        color: #ffffff;
        border-radius: 10px;
        padding: 7px 10px;
        text-align: left;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 12.5px;
        font-weight: 800;
      }
      .swp-search-hit:hover { background: rgba(255, 255, 255, 0.24); }

      /* 多城市快切膠囊 */
      .swp-city-strip {
        display: flex;
        align-items: center;
        gap: 6px;
        overflow-x: auto;
        padding-bottom: 2px;
        flex-shrink: 0;
        touch-action: pan-x pan-y;
      }
      .swp-city-pill {
        border: 1px solid rgba(255, 255, 255, 0.28);
        background: rgba(255, 255, 255, 0.16);
        color: #ffffff;
        border-radius: 999px;
        padding: 5px 11px;
        font-size: 12px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        transition: all 0.15s ease;
      }
      .swp-city-pill:hover { background: rgba(255, 255, 255, 0.28); }
      .swp-city-pill.swp-active {
        background: rgba(255, 255, 255, 0.96);
        color: #0f172a;
        border-color: #ffffff;
        box-shadow: 0 4px 12px rgba(15, 23, 42, 0.2);
      }
      .swp-city-del {
        margin-left: 2px;
        width: 16px;
        height: 16px;
        border-radius: 999px;
        background: rgba(15, 23, 42, 0.16);
        color: inherit;
        font-size: 10px;
        font-weight: 900;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .swp-city-del:hover { background: #ef4444; color: #ffffff; }

      /* 主視覺溫度區 */
      .swp-hero {
        text-align: center;
        padding: 4px 0 2px;
      }
      .swp-local-time {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        background: rgba(0, 0, 0, 0.22);
        border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 999px;
        padding: 3px 10px;
        font-size: 10.5px;
        font-weight: 800;
        color: rgba(255, 255, 255, 0.92);
        margin-bottom: 7px;
      }
      .swp-city-title-row {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 7px;
        flex-wrap: wrap;
      }
      .swp-city-name {
        margin: 0;
        font-size: 24px;
        font-weight: 900;
        letter-spacing: -0.3px;
        text-shadow: 0 2px 10px rgba(0, 0, 0, 0.22);
      }
      .swp-def-tag {
        font-size: 10px;
        font-weight: 900;
        background: rgba(255, 255, 255, 0.24);
        border: 1px solid rgba(255, 255, 255, 0.34);
        padding: 2px 7px;
        border-radius: 999px;
      }
      .swp-temp-row {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
        margin-top: 4px;
      }
      .swp-hero-icon {
        font-size: 52px;
        line-height: 1;
        filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.2));
      }
      .swp-hero-temp {
        font-size: 64px;
        font-weight: 800;
        line-height: 1;
        letter-spacing: -2px;
        text-shadow: 0 3px 14px rgba(0, 0, 0, 0.2);
      }
      .swp-hero-cond {
        font-size: 15.5px;
        font-weight: 900;
        margin-top: 4px;
      }
      .swp-hero-sub {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
        font-size: 12.5px;
        font-weight: 800;
        color: rgba(255, 255, 255, 0.92);
        margin-top: 5px;
      }

      /* 穿搭建議卡片 */
      .swp-card-pad { padding: 12px 13px; }
      .swp-card-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 9px;
      }
      .swp-card-title {
        font-size: 11px;
        font-weight: 900;
        color: rgba(255, 255, 255, 0.84);
        letter-spacing: 0.3px;
        display: flex;
        align-items: center;
        gap: 5px;
      }
      .swp-tips-wrap {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .swp-tip-pill {
        background: rgba(255, 255, 255, 0.16);
        border: 1px solid rgba(255, 255, 255, 0.22);
        border-radius: 12px;
        padding: 5px 10px;
        font-size: 11.5px;
        font-weight: 800;
        line-height: 1.35;
      }

      /* 24 小時逐時預報 */
      .swp-hourly-row {
        display: flex;
        gap: 7px;
        overflow-x: auto;
        padding-bottom: 2px;
        touch-action: pan-x pan-y;
      }
      .swp-hour-cell {
        flex-shrink: 0;
        width: 56px;
        border-radius: 16px;
        padding: 9px 4px;
        background: rgba(255, 255, 255, 0.09);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: space-between;
        gap: 5px;
      }
      .swp-hour-cell.swp-now {
        background: rgba(255, 255, 255, 0.26);
        border: 1px solid rgba(255, 255, 255, 0.36);
      }

      /* 14 天預報彩條 */
      .swp-daily-list {
        display: flex;
        flex-direction: column;
      }
      .swp-day-wrap {
        border-top: 1px solid rgba(255, 255, 255, 0.14);
        padding: 5px 0;
      }
      .swp-day-wrap:first-child { border-top: none; padding-top: 0; }
      .swp-day-btn {
        width: 100%;
        border: none;
        background: transparent;
        color: #ffffff;
        padding: 5px 4px;
        border-radius: 12px;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        text-align: left;
        transition: background 0.14s ease;
      }
      .swp-day-btn:hover { background: rgba(255, 255, 255, 0.11); }
      .swp-day-left {
        width: 112px;
        flex-shrink: 0;
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .swp-day-tags {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 2px;
        min-width: 0;
      }
      .swp-day-badge {
        background: #fde047;
        color: #0f172a;
        font-size: 9.5px;
        font-weight: 900;
        padding: 1.5px 5px;
        border-radius: 6px;
        white-space: nowrap;
        flex-shrink: 0;
        line-height: 1.2;
      }
      .swp-day-city {
        background: rgba(255, 255, 255, 0.22);
        border: 1px solid rgba(255, 255, 255, 0.3);
        color: #ffffff;
        font-size: 9px;
        font-weight: 900;
        padding: 1px 5px;
        border-radius: 6px;
        white-space: nowrap;
        max-width: 58px;
        overflow: hidden;
        text-overflow: ellipsis;
        line-height: 1.25;
      }
      .swp-hotel-pill {
        border-color: rgba(253, 224, 71, 0.55);
        background: rgba(250, 204, 21, 0.2);
      }
      .swp-day-mid {
        width: 42px;
        flex-shrink: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1px;
      }
      .swp-day-bar-wrap {
        flex: 1;
        min-width: 0;
        display: flex;
        align-items: center;
        gap: 7px;
      }
      .swp-bar-track {
        flex: 1;
        height: 6px;
        border-radius: 999px;
        background: rgba(0, 0, 0, 0.24);
        position: relative;
        overflow: hidden;
      }
      .swp-bar-fill {
        position: absolute;
        top: 0;
        bottom: 0;
        border-radius: 999px;
      }
      .swp-day-detail {
        margin: 5px 4px 3px;
        padding: 8px 10px;
        border-radius: 12px;
        background: rgba(0, 0, 0, 0.22);
        border: 1px solid rgba(255, 255, 255, 0.15);
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 6px 10px;
        font-size: 11px;
        font-weight: 800;
        color: rgba(255, 255, 255, 0.92);
      }

      /* 四宮格實戰氣象指標 */
      .swp-metric-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
      }
      .swp-metric-card {
        padding: 12px;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 6px;
      }
      .swp-metric-val {
        font-size: 24px;
        font-weight: 900;
        line-height: 1.1;
      }
      .swp-metric-note {
        font-size: 10.5px;
        font-weight: 800;
        color: rgba(255, 255, 255, 0.82);
        line-height: 1.35;
      }

      /* 載入中與錯誤狀態 */
      .swp-state-box {
        padding: 42px 16px;
        text-align: center;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 10px;
      }
      .swp-retry-btn {
        border: none;
        background: #ffffff;
        color: #0f172a;
        border-radius: 12px;
        padding: 8px 16px;
        font-size: 12.5px;
        font-weight: 900;
        cursor: pointer;
      }

      /* 底部提示條 */
      .swp-toast {
        position: fixed;
        left: 50%;
        bottom: 72px;
        transform: translateX(-50%) translateY(16px);
        z-index: 950;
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
      .swp-toast.swp-show {
        opacity: 1;
        transform: translateX(-50%) translateY(0);
      }

      @media print {
        #swp-overlay-root { display: none !important; }
      }
    `;
    document.head.appendChild(style);
  }

  // ==========================================================================
  // 7. 建立獨立浮層容器（Toast 與氣象視窗，完全位於 #app 外部）
  // ==========================================================================
  function ensureOverlayDom() {
    if (document.getElementById('swp-overlay-root')) return;
    overlayRootEl = document.createElement('div');
    overlayRootEl.id = 'swp-overlay-root';

    toastEl = document.createElement('div');
    toastEl.className = 'swp-toast';

    modalHostEl = document.createElement('div');
    modalHostEl.id = 'swp-modal-host';

    overlayRootEl.appendChild(toastEl);
    overlayRootEl.appendChild(modalHostEl);
    document.body.appendChild(overlayRootEl);

    modalHostEl.addEventListener('click', handleModalClick);
    modalHostEl.addEventListener('input', handleModalInput);
    modalHostEl.addEventListener('submit', handleModalSubmit);
  }

  function showToast(msg) {
    if (!toastEl) return;
    if (state.toastTimer) clearTimeout(state.toastTimer);
    toastEl.textContent = msg;
    toastEl.classList.add('swp-show');
    state.toastTimer = setTimeout(() => {
      toastEl.classList.remove('swp-show');
    }, 2400);
  }

  function lockScroll() {
    state.bodyPrevOverflow = document.body.style.overflow;
    state.htmlPrevOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
  }

  function unlockScroll() {
    document.body.style.overflow = state.bodyPrevOverflow || '';
    document.documentElement.style.overflow = state.htmlPrevOverflow || '';
  }

  // ==========================================================================
  // 8. 動態天氣粒子產生器（負數延遲讓粒子一開窗即自然分佈，不卡在頂端）
  // ==========================================================================
  function buildParticlesHtml(theme) {
    if (theme === 'sunny') {
      return '<div class="swp-sun-glow"></div>';
    }
    if (theme === 'rain') {
      let html = '';
      for (let i = 0; i < 20; i++) {
        const left = ((i * 5.1 + (i % 3) * 1.4) % 98).toFixed(1);
        const dur = (0.95 + (i % 5) * 0.16).toFixed(2);
        const negDelay = (-((i * 0.27) % Number(dur))).toFixed(2);
        html += `<div class="swp-rain-drop" style="left:${left}%;animation-duration:${dur}s;animation-delay:${negDelay}s;"></div>`;
      }
      return html;
    }
    if (theme === 'snow') {
      let html = '';
      for (let i = 0; i < 24; i++) {
        const size = (3 + (i % 4) * 1.1).toFixed(1);
        const left = ((i * 4.2 + (i % 5) * 1.2) % 98).toFixed(1);
        const dur = (4.5 + (i % 6) * 0.75).toFixed(2);
        const negDelay = (-((i * 0.63) % Number(dur))).toFixed(2);
        html += `<div class="swp-snow-flake" style="width:${size}px;height:${size}px;left:${left}%;animation-duration:${dur}s;animation-delay:${negDelay}s;"></div>`;
      }
      return html;
    }
    if (theme === 'night') {
      let html = '';
      for (let i = 0; i < 24; i++) {
        const size = (1.6 + (i % 3) * 0.8).toFixed(1);
        const left = ((i * 4.3 + (i % 4) * 2.1) % 96).toFixed(1);
        const top = ((i * 7.3) % 44 + 2).toFixed(1);
        const dur = (2.2 + (i % 4) * 0.7).toFixed(2);
        const negDelay = (-((i * 0.41) % Number(dur))).toFixed(2);
        html += `<div class="swp-star" style="width:${size}px;height:${size}px;left:${left}%;top:${top}%;animation-duration:${dur}s;animation-delay:${negDelay}s;"></div>`;
      }
      return html;
    }
    return '';
  }

  // ==========================================================================
  // 9. 開啟 / 關閉 / 渲染 Apple Weather 精品氣象視窗（局部更新不跳回頂部）
  // ==========================================================================
  function getAutoHotelHeroInfo() {
    const sched = state.hotelSchedule;
    if (sched?.todayEntry?.city) {
      return {
        city: sched.todayEntry.city,
        tag: sched.todayEntry.isCheckoutDay ? '🏨 今日退房城市' : '🏨 今晚住宿',
        hotelName: sched.todayEntry.hotelName || ''
      };
    }
    if (sched?.firstEntry?.city) {
      return {
        city: sched.firstEntry.city,
        tag: '🏨 隨住宿切換',
        hotelName: sched.firstEntry.hotelName || ''
      };
    }
    return {
      city: state.cities[0] || null,
      tag: '🏨 隨住宿切換',
      hotelName: ''
    };
  }

  async function openWeatherModal() {
    if (!state.vm || state.vm.appState !== 'TRIP') return;
    if (!state.isOpen) {
      lockScroll();
      state.isOpen = true;
      state.renderedTheme = '';
    }
    state.searchOpen = false;
    state.searchResults = [];
    state.searchError = '';
    state.expandedDayIdx = null;
    state.errorMsg = '';

    // 確保城市清單與住宿排程已依目前行程初始化
    const currentSig = getTripDestSignature();
    if (state.cities.length === 0 || state.lastDestSynced !== currentSig) {
      state.loadingCityId = 'init';
      renderWeatherModal({ resetScroll: true });
      await syncDefaultCityForTrip(false, false);
    }

    await loadActiveCityWeather(false, true);
  }

  function closeWeatherModal() {
    if (!state.isOpen) return;
    state.isOpen = false;
    state.searchOpen = false;
    state.searchResults = [];
    state.renderedTheme = '';
    if (modalHostEl) modalHostEl.innerHTML = '';
    unlockScroll();
  }

  async function loadActiveCityWeather(forceRefresh = false, resetScroll = false) {
    const isAutoHotel = state.activeCityId === AUTO_HOTEL_ID && state.hotelSchedule?.hasMultiHotelMode;

    // 方案 B：「🏨 隨住宿切換」模式 -> 並行抓取主視覺城市與所有住宿城市氣象
    if (isAutoHotel) {
      const heroInfo = getAutoHotelHeroInfo();
      const primaryCity = heroInfo.city || state.cities[0];
      if (!primaryCity) return;

      const citiesToFetch = [];
      const seenKeys = new Set();
      const pushCity = (c) => {
        if (!c || typeof c.lat !== 'number' || typeof c.lng !== 'number') return;
        const k = `${Number(c.lat).toFixed(3)},${Number(c.lng).toFixed(3)}`;
        if (!seenKeys.has(k)) {
          seenKeys.add(k);
          citiesToFetch.push(c);
        }
      };
      pushCity(primaryCity);
      if (state.cities[0]) pushCity(state.cities[0]);
      (state.hotelSchedule?.uniqueCities || []).forEach(pushCity);

      const needFetch = forceRefresh || citiesToFetch.some(c => {
        const ck = `${Number(c.lat).toFixed(3)},${Number(c.lng).toFixed(3)}`;
        return !state.weatherCache.has(ck) || (Date.now() - state.weatherCache.get(ck).ts) >= CACHE_TTL_MS;
      });

      state.errorMsg = '';
      if (needFetch) {
        state.loadingCityId = AUTO_HOTEL_ID;
        renderWeatherModal({ resetScroll });
      }

      try {
        await Promise.all(citiesToFetch.map(c => fetchCityWeather(c, forceRefresh).catch(() => null)));
        state.loadingCityId = '';
        const pk = `${Number(primaryCity.lat).toFixed(3)},${Number(primaryCity.lng).toFixed(3)}`;
        const pw = state.weatherCache.get(pk)?.data;
        if (!pw) {
          state.errorMsg = '目前無法取得最新氣象資料，請檢查網路連線後重試。';
        } else if (state.vm) {
          state.vm.currentWeather = { temp: pw.temp, icon: pw.icon };
          if (forceRefresh) showToast('🔄 已更新所有住宿城市最新氣象');
        }
      } catch (e) {
        state.loadingCityId = '';
        state.errorMsg = '目前無法取得最新氣象資料，請檢查網路連線後重試。';
      }
      renderWeatherModal({ resetScroll });
      return;
    }

    // 單一城市模式
    const city = state.cities.find(c => c.id === state.activeCityId) || state.cities[0];
    if (!city) return;
    state.activeCityId = city.id;
    state.errorMsg = '';

    const cacheKey = `${Number(city.lat).toFixed(3)},${Number(city.lng).toFixed(3)}`;
    const hasFreshCache = !forceRefresh && state.weatherCache.has(cacheKey) &&
      (Date.now() - state.weatherCache.get(cacheKey).ts) < CACHE_TTL_MS;

    if (!hasFreshCache) {
      state.loadingCityId = city.id;
      renderWeatherModal({ resetScroll });
    }

    try {
      const data = await fetchCityWeather(city, forceRefresh);
      state.loadingCityId = '';
      if (city.isDefault && data && state.vm && !state.hotelSchedule?.todayEntry?.city) {
        state.vm.currentWeather = { temp: data.temp, icon: data.icon };
      }
      if (forceRefresh) showToast(`🔄 已更新「${city.name}」即時氣象`);
    } catch (e) {
      state.loadingCityId = '';
      state.errorMsg = '目前無法取得最新氣象資料，請檢查網路連線後重試。';
    }
    renderWeatherModal({ resetScroll });
  }

  function renderWeatherModal(options = {}) {
    if (!modalHostEl || !state.isOpen) return;
    const { resetScroll = false, scrollToDayIdx = null } = options;

    const isAutoHotel = state.activeCityId === AUTO_HOTEL_ID && Boolean(state.hotelSchedule?.hasMultiHotelMode);
    const autoHero = isAutoHotel ? getAutoHotelHeroInfo() : null;
    const city = isAutoHotel
      ? (autoHero?.city || state.cities[0])
      : (state.cities.find(c => c.id === state.activeCityId) || state.cities[0]);

    const cacheKey = city ? `${Number(city.lat).toFixed(3)},${Number(city.lng).toFixed(3)}` : '';
    const w = cacheKey ? state.weatherCache.get(cacheKey)?.data : null;
    const isLoading = Boolean(state.loadingCityId);
    const theme = w?.theme || 'sunny';

    // 方案 B：「🏨 隨住宿」專屬膠囊（住宿涵蓋多城市時自動浮現在最前面）
    const autoHotelPillHtml = state.hotelSchedule?.hasMultiHotelMode
      ? `
        <button type="button" class="swp-city-pill swp-hotel-pill ${isAutoHotel ? 'swp-active' : ''}" data-act="select-city" data-cid="${AUTO_HOTEL_ID}" title="依每晚住宿飯店自動切換城市天氣">
          <span>🏨</span>
          <span>隨住宿</span>
        </button>
      `
      : '';

    // 多城市快切膠囊（一律呈現乾淨的單一城市名）
    const cityPillsHtml = autoHotelPillHtml + state.cities.map(c => {
      const ck = `${Number(c.lat).toFixed(3)},${Number(c.lng).toFixed(3)}`;
      const cw = state.weatherCache.get(ck)?.data;
      const active = !isAutoHotel && c.id === state.activeCityId;
      return `
        <button type="button" class="swp-city-pill ${active ? 'swp-active' : ''}" data-act="select-city" data-cid="${esc(c.id)}">
          <span>${cw ? cw.icon : '📍'}</span>
          <span>${esc(c.short)}</span>
          ${cw ? `<span class="swp-tnum" style="opacity:0.78;">${cw.temp}°</span>` : ''}
          ${(!c.isDefault && !c.isTripDest) ? `<span class="swp-city-del" data-act="remove-city" data-cid="${esc(c.id)}" title="移除此城市">✕</span>` : ''}
        </button>
      `;
    }).join('');

    // 可展開的搜尋新增城市面板
    let searchSectionHtml = '';
    if (state.searchOpen) {
      let resultsHtml = '';
      if (state.searchLoading) {
        resultsHtml = `<div style="font-size:11.5px;font-weight:800;opacity:0.85;padding:4px 6px;">⏳ 正在搜尋全球城市座標...</div>`;
      } else if (state.searchError) {
        resultsHtml = `<div style="font-size:11.5px;font-weight:800;color:#fde68a;padding:4px 6px;">⚠️ ${esc(state.searchError)}</div>`;
      } else if (state.searchResults.length > 0) {
        resultsHtml = `
          <div class="swp-search-results">
            ${state.searchResults.map((r, i) => `
              <button type="button" class="swp-search-hit" data-act="pick-search-hit" data-hit-idx="${i}">
                <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">📍 ${esc(r.name)} <span style="font-size:11px;opacity:0.72;font-weight:700;">${esc(r.admin)}</span></span>
                <span style="font-size:11px;background:rgba(255,255,255,0.2);padding:2px 7px;border-radius:999px;flex-shrink:0;">＋ 加入</span>
              </button>
            `).join('')}
          </div>
        `;
      }

      searchSectionHtml = `
        <div class="swp-search-box">
          <form class="swp-search-form" id="swp-search-form">
            <input type="text" id="swp-search-input" class="swp-search-input"
                   value="${esc(state.searchQuery)}"
                   placeholder="輸入城市 (如：函館、銀山溫泉、大阪、恆春...)" />
            <button type="submit" class="swp-search-submit">搜尋</button>
          </form>
          ${resultsHtml}
        </div>
      `;
    }

    // 主內容：載入中 / 錯誤 / 完整氣象視圖
    let mainBodyHtml = '';
    if (isLoading && !w) {
      mainBodyHtml = `
        <div class="swp-state-box">
          <div style="font-size:44px;">🌤️</div>
          <div style="font-size:15px;font-weight:900;">正在讀取「${esc(city?.name || '目的地')}」最新氣象...</div>
          <div style="font-size:11.5px;opacity:0.8;font-weight:700;">${isAutoHotel ? '正在同步各晚住宿城市的 14 天預報' : '同步取得即時體感、24 小時逐時與 14 天預報'}</div>
        </div>
      `;
    } else if (state.errorMsg && !w) {
      mainBodyHtml = `
        <div class="swp-state-box">
          <div style="font-size:40px;">📡</div>
          <div style="font-size:14px;font-weight:900;">${esc(state.errorMsg)}</div>
          <button type="button" class="swp-retry-btn" data-act="refresh-weather">🔄 重新讀取</button>
        </div>
      `;
    } else if (w) {
      const localTimeStr = formatLocalTimeInfo(w.timezone, w.utcOffsetSec);
      const uvMeta = getUvMeta(w.uv);

      // 太陽軌跡 SVG 點位
      const t = w.sunProgress;
      const p0 = { x: 8, y: 36 }, p1 = { x: 60, y: -6 }, p2 = { x: 112, y: 36 };
      const sx = ((1 - t) * (1 - t) * p0.x + 2 * (1 - t) * t * p1.x + t * t * p2.x).toFixed(1);
      const sy = ((1 - t) * (1 - t) * p0.y + 2 * (1 - t) * t * p1.y + t * t * p2.y).toFixed(1);
      const cx = (p0.x + (p1.x - p0.x) * t).toFixed(1);
      const cy = (p0.y + (p1.y - p0.y) * t).toFixed(1);

      // 24 小時逐時預報列
      const hourlyHtml = w.hourly.map((h, i) => `
        <div class="swp-hour-cell ${i === 0 ? 'swp-now' : ''}">
          <span style="font-size:11px;font-weight:800;opacity:${i === 0 ? '1' : '0.82'};">${esc(h.label)}</span>
          <span style="font-size:20px;line-height:1;">${h.icon}</span>
          <span class="swp-tnum" style="font-size:10px;font-weight:900;color:${h.pop >= 30 ? '#bae6fd' : 'rgba(255,255,255,0.45)'};">${h.pop > 0 ? `${h.pop}%` : '—'}</span>
          <span class="swp-tnum" style="font-size:14px;font-weight:900;">${h.temp}°</span>
        </div>
      `).join('');

      // 14 天預報資料：在「🏨 隨住宿」模式下，逐日拼接當晚入住飯店所在城市的天氣
      const composedDaily = w.daily.map((baseDay) => {
        if (!isAutoHotel || !state.hotelSchedule?.dateCityMap) {
          return { ...baseDay, cityTag: '', hotelName: '', isCheckoutDay: false };
        }
        const entry = state.hotelSchedule.dateCityMap.get(baseDay.iso);
        if (!entry || !entry.city) {
          return { ...baseDay, cityTag: '', hotelName: '', isCheckoutDay: false };
        }
        const ck = `${Number(entry.city.lat).toFixed(3)},${Number(entry.city.lng).toFixed(3)}`;
        const cw = state.weatherCache.get(ck)?.data;
        const matchedDay = cw?.daily?.find(item => item.iso === baseDay.iso);
        return {
          ...(matchedDay || baseDay),
          cityTag: entry.city.short || entry.city.name,
          hotelName: entry.hotelName || '',
          isCheckoutDay: Boolean(entry.isCheckoutDay)
        };
      });

      const gMin = Math.min(...composedDaily.map(d => d.min));
      const gMax = Math.max(...composedDaily.map(d => d.max));
      const span = Math.max(1, gMax - gMin);

      const dailyHtml = composedDaily.map((d, idx) => {
        const dayBadge = getTripDayBadge(d.iso);
        const leftPct = (((d.min - gMin) / span) * 100).toFixed(1);
        const widthPct = Math.max(10, ((d.max - d.min) / span) * 100).toFixed(1);
        const grad = getTempGradient(d.min, d.max);
        const isExp = state.expandedDayIdx === idx;

        return `
          <div class="swp-day-wrap">
            <button type="button" class="swp-day-btn" data-act="toggle-day" data-day-idx="${idx}">
              <div class="swp-day-left">
                <div style="display:flex;flex-direction:column;line-height:1.2;flex-shrink:0;">
                  <span class="swp-tnum" style="font-size:12px;font-weight:900;">${esc(d.wk === '今天' ? '今天' : d.dateStr)}</span>
                  <span style="font-size:10px;font-weight:700;opacity:0.74;">${esc(d.wk === '今天' ? d.dateStr : d.wk)}</span>
                </div>
                ${(dayBadge || d.cityTag) ? `
                  <div class="swp-day-tags">
                    ${dayBadge ? `<span class="swp-day-badge">${esc(dayBadge)}</span>` : ''}
                    ${d.cityTag ? `<span class="swp-day-city">${esc(d.cityTag)}</span>` : ''}
                  </div>
                ` : ''}
              </div>

              <div class="swp-day-mid">
                <span style="font-size:18px;line-height:1;">${d.icon}</span>
                <span class="swp-tnum" style="font-size:9.5px;font-weight:900;color:${d.pop >= 30 ? '#bae6fd' : 'rgba(255,255,255,0.48)'};">${d.pop >= 15 ? `${d.pop}%` : ''}</span>
              </div>

              <div class="swp-day-bar-wrap">
                <span class="swp-tnum" style="width:28px;text-align:right;font-size:12px;font-weight:700;opacity:0.78;flex-shrink:0;">${d.min}°</span>
                <div class="swp-bar-track">
                  <div class="swp-bar-fill" style="left:${leftPct}%;width:${widthPct}%;background:${grad};"></div>
                </div>
                <span class="swp-tnum" style="width:28px;text-align:left;font-size:12.5px;font-weight:900;flex-shrink:0;">${d.max}°</span>
              </div>
            </button>

            ${isExp ? `
              <div class="swp-day-detail">
                ${d.cityTag ? `<span style="width:100%;color:#fef08a;">🏨 ${d.isCheckoutDay ? '退房出發城市' : '當晚住宿城市'}：${esc(d.cityTag)}${d.hotelName ? `（${esc(d.hotelName)}）` : ''}</span>` : ''}
                <span>✨ ${esc(d.desc)}</span>
                <span>💧 降雨 ${d.pop}%</span>
                <span>💨 風速 ${d.wind} km/h</span>
                <span>🕶️ UV ${d.uv}</span>
                <span>🌅 ${esc(d.sunrise)} / 🌇 ${esc(d.sunset)}</span>
              </div>
            ` : ''}
          </div>
        `;
      }).join('');

      const heroDisplayTitle = toSingleCityName(city?.name || '目的地');
      const heroBadgeHtml = isAutoHotel
        ? `<span class="swp-def-tag">${esc(autoHero?.tag || '🏨 隨住宿切換')}</span>`
        : '';

      mainBodyHtml = `
        <!-- 主視覺（極簡單一城市名） -->
        <div class="swp-hero">
          ${localTimeStr ? `<div class="swp-local-time">🕒 ${esc(localTimeStr)}</div>` : ''}
          <div class="swp-city-title-row">
            <h2 class="swp-city-name">${esc(heroDisplayTitle)}</h2>
            ${heroBadgeHtml}
          </div>
          <div class="swp-temp-row">
            <span class="swp-hero-icon">${w.icon}</span>
            <div class="swp-hero-temp swp-tnum">${w.temp}°</div>
          </div>
          <div class="swp-hero-cond">${esc(w.condition)}</div>
          <div class="swp-hero-sub swp-tnum">
            <span>最高 ${w.high}°</span>
            <span style="opacity:0.45;">|</span>
            <span>最低 ${w.low}°</span>
            <span style="opacity:0.45;">|</span>
            <span>體感 ${w.feelsLike}°</span>
          </div>
        </div>

        <!-- 智慧穿搭與出門裝備 -->
        <div class="swp-glass swp-card-pad">
          <div class="swp-card-head" style="margin-bottom:7px;">
            <span class="swp-card-title">🧥 今日穿搭 ＆ 出門裝備建議</span>
          </div>
          <div class="swp-tips-wrap">
            ${w.tips.map(tip => `<span class="swp-tip-pill">${esc(tip)}</span>`).join('')}
          </div>
        </div>

        <!-- 未來 24 小時逐時預報 -->
        <div class="swp-glass swp-card-pad">
          <div class="swp-card-head">
            <span class="swp-card-title">🕒 未來 24 小時逐時預報</span>
            <span style="font-size:10px;font-weight:700;opacity:0.65;">左右滑動 ▸</span>
          </div>
          <div id="swp-hourly-row" class="swp-hourly-row swp-no-scroll">
            ${hourlyHtml}
          </div>
        </div>

        <!-- 14 天預報 -->
        <div class="swp-glass swp-card-pad">
          <div class="swp-card-head">
            <span class="swp-card-title">${isAutoHotel ? '📅 14 天預報（依住宿自動換城）' : '📅 14 天完整預報'}</span>
            <span style="font-size:10px;font-weight:800;color:#fef08a;background:rgba(245,158,11,0.28);border:1px solid rgba(253,224,71,0.35);padding:2px 8px;border-radius:999px;">點列看詳情</span>
          </div>
          <div class="swp-daily-list">
            ${dailyHtml}
          </div>
        </div>

        <!-- 四宮格旅遊氣象指標 -->
        <div class="swp-metric-grid">
          <div class="swp-glass swp-metric-card">
            <span class="swp-card-title">🌅 日出 / 日落</span>
            <svg viewBox="0 0 120 42" style="width:100%;height:38px;overflow:visible;" aria-hidden="true">
              <path d="M 8 36 Q 60 -6 112 36" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="2" stroke-dasharray="3 3"/>
              <path d="M 8 36 Q ${cx} ${cy} ${sx} ${sy}" fill="none" stroke="#fde047" stroke-width="2.5" stroke-linecap="round"/>
              <line x1="2" y1="36" x2="118" y2="36" stroke="rgba(255,255,255,0.35)" stroke-width="1"/>
              <circle cx="${sx}" cy="${sy}" r="5" fill="#fef08a" stroke="#ffffff" stroke-width="1.5"/>
            </svg>
            <div class="swp-tnum" style="display:flex;justify-content:space-between;font-size:11px;font-weight:800;">
              <span>日出 ${esc(w.sunrise)}</span>
              <span>日落 ${esc(w.sunset)}</span>
            </div>
          </div>

          <div class="swp-glass swp-metric-card">
            <span class="swp-card-title">💧 空氣濕度</span>
            <div class="swp-metric-val swp-tnum">${w.humidity}%</div>
            <div class="swp-metric-note">${esc(getHumidityNote(w.humidity))}</div>
          </div>

          <div class="swp-glass swp-metric-card">
            <span class="swp-card-title">💨 地面風速</span>
            <div class="swp-metric-val swp-tnum">${w.wind} <span style="font-size:12px;opacity:0.82;">km/h</span></div>
            <div class="swp-metric-note">${esc(getWindNote(w.wind))}</div>
          </div>

          <div class="swp-glass swp-metric-card">
            <span class="swp-card-title">🕶️ 紫外線指數</span>
            <div class="swp-metric-val swp-tnum">${uvMeta.val} <span style="font-size:12px;opacity:0.85;">${esc(uvMeta.label)}</span></div>
            <div style="width:100%;height:6px;border-radius:999px;background:rgba(255,255,255,0.22);overflow:hidden;">
              <div style="height:100%;width:${uvMeta.pct}%;border-radius:999px;background:linear-gradient(90deg,#4ade80,#facc15,#fb923c,#ef4444);"></div>
            </div>
          </div>
        </div>

        <div style="text-align:center;font-size:10px;font-weight:700;opacity:0.65;padding-top:2px;">
          氣象資料來源：Open-Meteo 即時預報
        </div>
      `;
    }

    const fixedHeadHtml = `
      <!-- 頂部控制列 -->
      <div class="swp-top-row">
        <div class="swp-top-lbl">
          <span class="swp-status-dot"></span>
          <span>即時旅遊氣象・14 天預報</span>
        </div>
        <div class="swp-top-btns">
          <button type="button" class="swp-icon-circle" data-act="toggle-search" title="搜尋並新增其他城市">🔍</button>
          <button type="button" class="swp-icon-circle" data-act="refresh-weather" title="重新整理即時氣象">🔄</button>
          <button type="button" class="swp-icon-circle" data-act="close-modal" title="關閉">✕</button>
        </div>
      </div>

      ${searchSectionHtml}

      <!-- 多城市快切膠囊列 -->
      <div id="swp-city-strip" class="swp-city-strip swp-no-scroll">
        ${cityPillsHtml}
        <button type="button" class="swp-city-pill" data-act="toggle-search" style="border-style:dashed;">
          <span>＋</span><span>新增城市</span>
        </button>
      </div>
    `;

    // 若外殼已存在，採用局部更新以保留捲動位置、避免重播動畫與粒子閃動
    let modalCard = document.getElementById('swp-modal-card');
    if (!modalCard) {
      modalHostEl.innerHTML = `
        <div class="swp-backdrop" data-act="close-backdrop">
          <div id="swp-modal-card" class="swp-modal swp-sky-${theme}">
            <div id="swp-particles-layer" class="swp-particles">${buildParticlesHtml(theme)}</div>
            <div id="swp-fixed-head" class="swp-fixed-head">${fixedHeadHtml}</div>
            <div id="swp-scroll-body" class="swp-scroll swp-no-scroll">${mainBodyHtml}</div>
          </div>
        </div>
      `;
      state.renderedTheme = theme;
    } else {
      const headEl = document.getElementById('swp-fixed-head');
      const scrollEl = document.getElementById('swp-scroll-body');
      const particlesEl = document.getElementById('swp-particles-layer');
      const prevCityStrip = document.getElementById('swp-city-strip');
      const prevHourlyRow = document.getElementById('swp-hourly-row');

      // 記住目前捲動位置（垂直主內容、城市列、逐時列）
      const prevScrollTop = scrollEl ? scrollEl.scrollTop : 0;
      const prevCityLeft = prevCityStrip ? prevCityStrip.scrollLeft : 0;
      const prevHourlyLeft = prevHourlyRow ? prevHourlyRow.scrollLeft : 0;

      // 僅在天氣主題真正變化時才切換漸層背景與粒子層
      if (state.renderedTheme !== theme) {
        modalCard.className = `swp-modal swp-sky-${theme}`;
        if (particlesEl) particlesEl.innerHTML = buildParticlesHtml(theme);
        state.renderedTheme = theme;
      }

      if (headEl) headEl.innerHTML = fixedHeadHtml;
      if (scrollEl) scrollEl.innerHTML = mainBodyHtml;

      const newCityStrip = document.getElementById('swp-city-strip');
      if (newCityStrip) newCityStrip.scrollLeft = prevCityLeft;

      if (scrollEl) {
        scrollEl.scrollTop = resetScroll ? 0 : prevScrollTop;
      }
      if (!resetScroll) {
        const newHourlyRow = document.getElementById('swp-hourly-row');
        if (newHourlyRow) newHourlyRow.scrollLeft = prevHourlyLeft;
      }

      // 若是點擊展開 14 天預報的某一天，若詳情區塊超出可視底部則微微露出，絕不跳回頂部
      if (scrollToDayIdx !== null && scrollEl) {
        const dayBtn = scrollEl.querySelector(`[data-day-idx="${scrollToDayIdx}"]`);
        const dayWrap = dayBtn ? dayBtn.closest('.swp-day-wrap') : null;
        if (dayWrap) {
          const wrapRect = dayWrap.getBoundingClientRect();
          const scrollRect = scrollEl.getBoundingClientRect();
          if (wrapRect.bottom > scrollRect.bottom - 10) {
            scrollEl.scrollTop += (wrapRect.bottom - scrollRect.bottom + 14);
          } else if (wrapRect.top < scrollRect.top + 6) {
            scrollEl.scrollTop -= (scrollRect.top - wrapRect.top + 10);
          }
        }
      }
    }

    if (state.searchOpen) {
      const inp = document.getElementById('swp-search-input');
      if (inp && document.activeElement !== inp) {
        try {
          inp.focus();
          inp.setSelectionRange(inp.value.length, inp.value.length);
        } catch (e) {}
      }
    }
  }

  // ==========================================================================
  // 10. 彈窗內事件委派（搜尋城市、切換城市、移除城市、展開單日詳情、強制更新）
  // ==========================================================================
  function handleModalInput(e) {
    if (e.target && e.target.id === 'swp-search-input') {
      state.searchQuery = e.target.value;
    }
  }

  async function handleModalSubmit(e) {
    if (!e.target || e.target.id !== 'swp-search-form') return;
    e.preventDefault();
    const q = state.searchQuery.trim();
    if (!q) return;

    state.searchLoading = true;
    state.searchError = '';
    state.searchResults = [];
    renderWeatherModal();

    const preset = matchPresetLocation(q);
    const apiHits = await geocodeSearch(q, 5);

    const combined = [];
    if (preset) {
      combined.push({
        name: q.length <= 8 ? q : preset.name,
        admin: '常用旅遊座標直達',
        lat: preset.lat,
        lng: preset.lng
      });
    }
    apiHits.forEach(h => {
      const dup = combined.some(c => Math.abs(c.lat - h.lat) < 0.05 && Math.abs(c.lng - h.lng) < 0.05);
      if (!dup) combined.push(h);
    });

    state.searchLoading = false;
    if (combined.length === 0) {
      state.searchError = `找不到「${q}」的天氣座標，試試輸入城市或縣市名（例：仙台、函館、高雄）`;
      renderWeatherModal();
      return;
    }

    // 若剛好只有 1 筆最精準結果，直接加入並切換過去
    if (combined.length === 1) {
      await addCityAndSwitch(combined[0]);
      return;
    }

    state.searchResults = combined.slice(0, 5);
    renderWeatherModal();
  }

  async function addCityAndSwitch(loc) {
    const existing = state.cities.find(c => Math.abs(c.lat - loc.lat) < 0.05 && Math.abs(c.lng - loc.lng) < 0.05);
    if (existing) {
      state.activeCityId = existing.id;
      state.searchOpen = false;
      state.searchQuery = '';
      state.searchResults = [];
      state.expandedDayIdx = null;
      await loadActiveCityWeather(false, true);
      showToast(`📍 已切換至「${existing.name}」`);
      return;
    }

    const singleName = toSingleCityName(loc.name);
    const shortName = singleName.length > 5 ? singleName.slice(0, 4) : singleName;
    const newCity = {
      id: 'city_' + Math.random().toString(36).slice(2, 9),
      name: singleName,
      short: shortName,
      lat: loc.lat,
      lng: loc.lng,
      isDefault: false,
      isTripDest: false
    };

    state.cities.push(newCity);
    saveExtraCities();
    state.activeCityId = newCity.id;
    state.searchOpen = false;
    state.searchQuery = '';
    state.searchResults = [];
    state.expandedDayIdx = null;
    showToast(`✅ 已加入「${newCity.name}」至快切列`);
    await loadActiveCityWeather(false, true);
  }

  function handleModalClick(e) {
    if (e.target && e.target.getAttribute && e.target.getAttribute('data-act') === 'close-backdrop') {
      closeWeatherModal();
      return;
    }

    const el = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!el) return;
    const act = el.getAttribute('data-act');
    if (act === 'close-backdrop') return;

    if (act === 'close-modal') {
      closeWeatherModal();
    } else if (act === 'toggle-search') {
      state.searchOpen = !state.searchOpen;
      state.searchResults = [];
      state.searchError = '';
      renderWeatherModal();
    } else if (act === 'refresh-weather') {
      loadActiveCityWeather(true, false);
    } else if (act === 'remove-city') {
      e.stopPropagation();
      const cid = el.getAttribute('data-cid');
      const idx = state.cities.findIndex(c => c.id === cid && !c.isDefault && !c.isTripDest);
      if (idx !== -1) {
        const removed = state.cities.splice(idx, 1)[0];
        saveExtraCities();
        if (state.activeCityId === cid) {
          state.activeCityId = state.cities[0]?.id || '';
          state.expandedDayIdx = null;
          loadActiveCityWeather(false, true);
        } else {
          renderWeatherModal();
        }
        showToast(`🗑️ 已移除「${removed.name}」`);
      }
    } else if (act === 'select-city') {
      const cid = el.getAttribute('data-cid');
      if (cid && cid !== state.activeCityId) {
        state.activeCityId = cid;
        state.expandedDayIdx = null;
        loadActiveCityWeather(false, true);
      }
    } else if (act === 'pick-search-hit') {
      const idx = Number(el.getAttribute('data-hit-idx'));
      const hit = state.searchResults[idx];
      if (hit) addCityAndSwitch(hit);
    } else if (act === 'toggle-day') {
      const idx = Number(el.getAttribute('data-day-idx'));
      const willOpen = state.expandedDayIdx !== idx;
      state.expandedDayIdx = willOpen ? idx : null;
      renderWeatherModal({ resetScroll: false, scrollToDayIdx: willOpen ? idx : null });
    }
  }

  // ==========================================================================
  // 11. 安全啟動器：無縫攔截原生天氣入口並與 destination-plugin.js 聯動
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
      if (p && 'tripData' in p && 'appState' in p && 'showWeatherModal' in p) return p;
    }
    return null;
  }

  function attachToVue(vm) {
    state.vm = vm;
    injectStyles();
    ensureOverlayDom();

    // 1. 鍵盤 ESC 關閉天氣視窗
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.isOpen) {
        closeWeatherModal();
      }
    });

    // 2. 捕獲階段攔截主程式頂部「點擊查看一周天氣」小膠囊，瞬間開啟新版視窗（零閃爍）
    document.addEventListener('click', (e) => {
      if (!state.vm || state.vm.appState !== 'TRIP') return;
      const trigger = e.target && e.target.closest ? e.target.closest('[title="點擊查看一周天氣"]') : null;
      if (!trigger) return;
      e.preventDefault();
      e.stopPropagation();
      openWeatherModal();
    }, true);

    // 3. 同步監聽 vm.showWeatherModal，若從任何其他管道開啟也會零閃爍轉交給新版視窗
    if (typeof vm.$watch === 'function') {
      vm.$watch(() => vm.showWeatherModal, (val) => {
        if (val) {
          vm.showWeatherModal = false;
          openWeatherModal();
        }
      }, { flush: 'sync' });

      // 切換旅程、修改目的地或更新住宿日期／地址時，自動同步多城市清單與隨住宿排程
      vm.$watch(
        () => `${vm.appState}|${getTripDestSignature()}`,
        () => {
          if (vm.appState !== 'TRIP') {
            closeWeatherModal();
            return;
          }
          setTimeout(() => {
            if (vm.appState === 'TRIP') {
              const hasStructured = Array.isArray(vm.tripData?.destinations) && vm.tripData.destinations.length > 0;
              syncDefaultCityForTrip(true, hasStructured);
            }
          }, 500);
        },
        { immediate: true }
      );
    }

    // 4. 監聽 destination-plugin.js 儲存目的地後的即時聯動事件
    window.addEventListener('smarttravel:destinations-updated', () => {
      if (!state.vm || state.vm.appState !== 'TRIP') return;
      state.activeCityId = '';
      syncDefaultCityForTrip(true, true).then(() => {
        if (state.isOpen) loadActiveCityWeather(false, true);
      });
    });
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
