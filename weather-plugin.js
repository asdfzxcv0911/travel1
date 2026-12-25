/**
 * ============================================================================
 * 智慧旅遊計畫 - Apple Weather 風格旅遊氣象獨立外掛 (weather-plugin.js)
 * 架構：IIFE + Vue 3 Instance Safe Hooking + Non-Invasive Isolated DOM
 * 特點：完全不修改 index.html 與其他外掛，免 API Key（串接免費 Open-Meteo API）
 * 內含 6 大實戰升級：
 *   1. 🎨 動態天空主視覺 ＋ 細微天氣粒子（晴光 / 多雲 / 雨絲 / 飄雪 / 星空夜晚自動切換）
 *   2. 🧥 智慧穿搭 ＆ 出門裝備提醒（依即時溫差、體感、降雨機率、紫外線與風速自動分析）
 *   3. 🕒 未來 24 小時逐時預報橫向滑動列（含逐時降雨機率 % 與溫度）
 *   4. 📅 14 天完整預報 ＋ Apple Weather 溫度彩條 ＋ 自動對齊行程 Day 1 ~ Day N（點列展開詳情）
 *   5. 🏙️ 多城市快切膠囊 ＋ 全球城市搜尋新增（依每趟行程獨立記憶，跨縣市旅遊超方便）
 *   6. 📍 內建 80+ 台灣與各國熱門旅遊區防呆字典，解決廣域目的地抓不到天氣的痛點
 * ============================================================================
 */
(() => {
  'use strict';

  // 防止重複載入
  if (window.__SMART_WEATHER_PLUGIN_LOADED__) return;
  window.__SMART_WEATHER_PLUGIN_LOADED__ = true;

  // ==========================================================================
  // 1. 外掛獨立狀態與快取管理
  // ==========================================================================
  const STORAGE_KEY = 'smarttravel_weather_cities_v1';
  const CACHE_TTL_MS = 10 * 60 * 1000; // 10 分鐘記憶體快取，切換城市更流暢

  const state = {
    vm: null,
    isOpen: false,
    searchOpen: false,
    searchQuery: '',
    searchLoading: false,
    searchResults: [],
    searchError: '',
    cities: [],              // [{ id, name, short, lat, lng, isDefault }]
    activeCityId: '',
    expandedDayIdx: null,
    weatherCache: new Map(), // key: "lat,lng" -> { ts, data }
    loadingCityId: '',
    errorMsg: '',
    lastDestSynced: '',
    renderedTheme: '',
    toastTimer: null,
    bodyPrevOverflow: '',
    htmlPrevOverflow: ''
  };

  let overlayRootEl = null;
  let modalHostEl = null;
  let toastEl = null;

  // ==========================================================================
  // 2. 台灣 ＆ 全球熱門旅遊地座標直達字典（支援廣域地名與溫泉/風景區）
  // ==========================================================================
  const PRESET_LOCATIONS = [
    // 🇹🇼 台灣各地與離島
    { keywords: ['台北', '臺北', 'taipei', '淡水', '北投', '陽明山', '九份'], name: '台北', lat: 25.0330, lng: 121.5654 },
    { keywords: ['新北', '板橋', '烏來'], name: '新北', lat: 25.0120, lng: 121.4657 },
    { keywords: ['基隆', 'keelung'], name: '基隆', lat: 25.1276, lng: 121.7392 },
    { keywords: ['桃園', 'taoyuan', '中壢', '大溪'], name: '桃園', lat: 24.9936, lng: 121.3010 },
    { keywords: ['新竹', 'hsinchu'], name: '新竹', lat: 24.8138, lng: 120.9675 },
    { keywords: ['苗栗', 'miaoli', '南庄', '三義'], name: '苗栗', lat: 24.5602, lng: 120.8214 },
    { keywords: ['台中', '臺中', 'taichung', '谷關', '逢甲'], name: '台中', lat: 24.1477, lng: 120.6736 },
    { keywords: ['南投', '日月潭', '清境', '溪頭', '埔里', '合歡山'], name: '南投', lat: 23.8601, lng: 120.9163 },
    { keywords: ['彰化', '鹿港', 'changhua'], name: '彰化', lat: 24.0518, lng: 120.5161 },
    { keywords: ['嘉義', '阿里山', 'chiayi'], name: '嘉義', lat: 23.4801, lng: 120.4491 },
    { keywords: ['台南', '臺南', 'tainan', '安平'], name: '台南', lat: 22.9999, lng: 120.2269 },
    { keywords: ['高雄', 'kaohsiung', '左營', '旗津'], name: '高雄', lat: 22.6273, lng: 120.3014 },
    { keywords: ['墾丁', '恆春', 'kenting', 'hengchun'], name: '墾丁', lat: 21.9465, lng: 120.7975 },
    { keywords: ['屏東', 'pingtung', '小琉球', '東港'], name: '屏東', lat: 22.6714, lng: 120.4881 },
    { keywords: ['宜蘭', 'yilan', '礁溪', '羅東', '太平山'], name: '宜蘭', lat: 24.7570, lng: 121.7530 },
    { keywords: ['花蓮', 'hualien', '花東', '太魯閣'], name: '花蓮', lat: 23.9872, lng: 121.6015 },
    { keywords: ['台東', '臺東', 'taitung', '知本', '池上', '鹿野', '綠島', '蘭嶼'], name: '台東', lat: 22.7583, lng: 121.1444 },
    { keywords: ['澎湖', 'penghu', '馬公'], name: '澎湖', lat: 23.5712, lng: 119.5793 },
    { keywords: ['金門', 'kinmen'], name: '金門', lat: 24.4367, lng: 118.3186 },
    { keywords: ['馬祖', 'matsu', '南竿'], name: '馬祖', lat: 26.1506, lng: 119.9289 },

    // 🇯🇵 日本各大區與熱門城市/溫泉
    { keywords: ['仙台', 'sendai', '日本東北', '東北', '宮城', '松島'], name: '仙台', lat: 38.2682, lng: 140.8694 },
    { keywords: ['青森', 'aomori', '奧入瀨', '弘前'], name: '青森', lat: 40.8222, lng: 140.7474 },
    { keywords: ['銀山溫泉', '銀山', '山形', '藏王', 'yamagata'], name: '山形', lat: 38.2554, lng: 140.3396 },
    { keywords: ['盛岡', '岩手', '花卷', 'morioka'], name: '盛岡', lat: 39.7020, lng: 141.1545 },
    { keywords: ['秋田', '角館', '田澤湖', 'akita'], name: '秋田', lat: 39.7200, lng: 140.1025 },
    { keywords: ['福島', '會津若松', '大內宿', 'fukushima'], name: '福島', lat: 37.7608, lng: 140.4747 },
    { keywords: ['札幌', 'sapporo', '北海道', 'hokkaido'], name: '札幌', lat: 43.0618, lng: 141.3545 },
    { keywords: ['函館', 'hakodate'], name: '函館', lat: 41.7687, lng: 140.7288 },
    { keywords: ['小樽', 'otaru'], name: '小樽', lat: 43.1907, lng: 140.9947 },
    { keywords: ['旭川', '富良野', '美瑛', 'asahikawa'], name: '旭川', lat: 43.7706, lng: 142.3650 },
    { keywords: ['洞爺湖', '登別', 'noboribetsu'], name: '登別', lat: 42.4128, lng: 141.1066 },
    { keywords: ['東京', 'tokyo', '關東', '淺草', '新宿', '澀谷', '銀座', '迪士尼'], name: '東京', lat: 35.6762, lng: 139.6503 },
    { keywords: ['橫濱', 'yokohama', '鎌倉', '江之島'], name: '橫濱', lat: 35.4437, lng: 139.6380 },
    { keywords: ['箱根', 'hakone', '伊豆', '熱海'], name: '箱根', lat: 35.2324, lng: 139.1069 },
    { keywords: ['河口湖', '富士山', '富士', 'kawaguchiko'], name: '河口湖', lat: 35.5171, lng: 138.7518 },
    { keywords: ['輕井澤', 'karuizawa', '長野'], name: '輕井澤', lat: 36.3489, lng: 138.5970 },
    { keywords: ['日光', '鬼怒川', 'nikko'], name: '日光', lat: 36.7198, lng: 139.6982 },
    { keywords: ['名古屋', 'nagoya', '中部', '愛知'], name: '名古屋', lat: 35.1815, lng: 136.9066 },
    { keywords: ['金澤', '北陸', 'kanazawa', '能登'], name: '金澤', lat: 36.5613, lng: 136.6562 },
    { keywords: ['高山', '白川鄉', '合掌村', '飛驒', 'takayama'], name: '高山', lat: 36.1461, lng: 137.2522 },
    { keywords: ['富山', '立山黑部', '黑部立山', 'toyama'], name: '富山', lat: 36.6959, lng: 137.2137 },
    { keywords: ['大阪', 'osaka', '關西', '京阪神', '環球影城'], name: '大阪', lat: 34.6937, lng: 135.5023 },
    { keywords: ['京都', 'kyoto', '嵐山', '宇治'], name: '京都', lat: 35.0116, lng: 135.7681 },
    { keywords: ['神戶', 'kobe', '有馬溫泉', '姬路'], name: '神戶', lat: 34.6901, lng: 135.1955 },
    { keywords: ['奈良', 'nara'], name: '奈良', lat: 34.6851, lng: 135.8048 },
    { keywords: ['廣島', 'hiroshima', '宮島', '尾道'], name: '廣島', lat: 34.3853, lng: 132.4553 },
    { keywords: ['岡山', '倉敷', 'okayama'], name: '岡山', lat: 34.6551, lng: 133.9195 },
    { keywords: ['高松', '四國', '香川', '小豆島', 'takamatsu'], name: '高松', lat: 34.3428, lng: 134.0466 },
    { keywords: ['松山', '道後溫泉', '愛媛', 'matsuyama'], name: '松山', lat: 33.8392, lng: 132.7657 },
    { keywords: ['福岡', '博多', 'fukuoka', '九州', '北九州'], name: '福岡', lat: 33.5902, lng: 130.4017 },
    { keywords: ['熊本', '阿蘇', 'kumamoto'], name: '熊本', lat: 32.8031, lng: 130.7079 },
    { keywords: ['由布院', '湯布院', '別府', '大分', 'yufuin', 'beppu'], name: '由布院', lat: 33.2660, lng: 131.3550 },
    { keywords: ['長崎', '佐世保', '豪斯登堡', 'nagasaki'], name: '長崎', lat: 32.7503, lng: 129.8777 },
    { keywords: ['鹿兒島', '櫻島', '指宿', 'kagoshima'], name: '鹿兒島', lat: 31.5966, lng: 130.5571 },
    { keywords: ['沖繩', '那霸', 'okinawa', 'naha', '石垣島', '宮古島'], name: '沖繩', lat: 26.2124, lng: 127.6809 },

    // 🇰🇷 韓國
    { keywords: ['首爾', 'seoul', '韓國', '明洞', '弘大'], name: '首爾', lat: 37.5665, lng: 126.9780 },
    { keywords: ['釜山', 'busan', '海雲台'], name: '釜山', lat: 35.1796, lng: 129.0756 },
    { keywords: ['濟州', 'jeju'], name: '濟州島', lat: 33.4996, lng: 126.5312 },
    { keywords: ['大邱', 'daegu'], name: '大邱', lat: 35.8714, lng: 128.6014 },

    // 🌏 亞洲與東南亞
    { keywords: ['香港', 'hong kong'], name: '香港', lat: 22.3193, lng: 114.1694 },
    { keywords: ['澳門', 'macau'], name: '澳門', lat: 22.1987, lng: 113.5439 },
    { keywords: ['曼谷', 'bangkok', '泰國'], name: '曼谷', lat: 13.7563, lng: 100.5018 },
    { keywords: ['清邁', 'chiang mai'], name: '清邁', lat: 18.7883, lng: 98.9853 },
    { keywords: ['普吉', 'phuket'], name: '普吉島', lat: 7.8804, lng: 98.3923 },
    { keywords: ['河內', 'hanoi', '下龍灣'], name: '河內', lat: 21.0285, lng: 105.8542 },
    { keywords: ['胡志明', '西貢', 'ho chi minh'], name: '胡志明市', lat: 10.8231, lng: 106.6297 },
    { keywords: ['峴港', '會安', 'da nang'], name: '峴港', lat: 16.0544, lng: 108.2022 },
    { keywords: ['富國島', 'phu quoc'], name: '富國島', lat: 10.2899, lng: 103.9840 },
    { keywords: ['新加坡', 'singapore'], name: '新加坡', lat: 1.3521, lng: 103.8198 },
    { keywords: ['吉隆坡', 'kuala lumpur', '馬來西亞'], name: '吉隆坡', lat: 3.1390, lng: 101.6869 },
    { keywords: ['峇里島', '巴厘島', 'bali'], name: '峇里島', lat: -8.4095, lng: 115.1889 },
    { keywords: ['宿霧', 'cebu', '長灘島'], name: '宿霧', lat: 10.3157, lng: 123.8854 },
    { keywords: ['上海', 'shanghai'], name: '上海', lat: 31.2304, lng: 121.4737 },
    { keywords: ['北京', 'beijing'], name: '北京', lat: 39.9042, lng: 116.4074 },

    // 🌍 歐美與紐澳
    { keywords: ['倫敦', 'london', '英國'], name: '倫敦', lat: 51.5074, lng: -0.1278 },
    { keywords: ['巴黎', 'paris', '法國'], name: '巴黎', lat: 48.8566, lng: 2.3522 },
    { keywords: ['羅馬', 'rome', '義大利'], name: '羅馬', lat: 41.9028, lng: 12.4964 },
    { keywords: ['米蘭', 'milan'], name: '米蘭', lat: 45.4642, lng: 9.1900 },
    { keywords: ['威尼斯', 'venice'], name: '威尼斯', lat: 45.4408, lng: 12.3155 },
    { keywords: ['蘇黎世', '瑞士', 'zurich', '少女峰'], name: '蘇黎世', lat: 47.3769, lng: 8.5417 },
    { keywords: ['慕尼黑', 'munich', '德國'], name: '慕尼黑', lat: 48.1351, lng: 11.5820 },
    { keywords: ['維也納', 'vienna', '奧地利'], name: '維也納', lat: 48.2082, lng: 16.3738 },
    { keywords: ['布拉格', 'prague', '捷克'], name: '布拉格', lat: 50.0755, lng: 14.4378 },
    { keywords: ['阿姆斯特丹', 'amsterdam', '荷蘭'], name: '阿姆斯特丹', lat: 52.3676, lng: 4.9041 },
    { keywords: ['巴塞隆納', 'barcelona', '西班牙'], name: '巴塞隆納', lat: 41.3874, lng: 2.1686 },
    { keywords: ['紐約', 'new york'], name: '紐約', lat: 40.7128, lng: -74.0060 },
    { keywords: ['洛杉磯', 'los angeles'], name: '洛杉磯', lat: 34.0522, lng: -118.2437 },
    { keywords: ['舊金山', 'san francisco'], name: '舊金山', lat: 37.7749, lng: -122.4194 },
    { keywords: ['溫哥華', 'vancouver', '加拿大'], name: '溫哥華', lat: 49.2827, lng: -123.1207 },
    { keywords: ['雪梨', '悉尼', 'sydney', '澳洲'], name: '雪梨', lat: -33.8688, lng: 151.2093 },
    { keywords: ['墨爾本', 'melbourne'], name: '墨爾本', lat: -37.8136, lng: 144.9631 },
    { keywords: ['奧克蘭', 'auckland', '紐西蘭'], name: '奧克蘭', lat: -36.8485, lng: 174.7633 }
  ];

  // ==========================================================================
  // 3. 天氣代碼解讀、穿搭智慧引擎與日期工具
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

  function decodeWeather(code, isDay = 1) {
    const c = Number(code);
    const night = isDay === 0;
    if (c === 0) {
      return { icon: night ? '🌙' : '☀️', text: night ? '晴朗夜空' : '晴朗無雲', theme: night ? 'night' : 'sunny' };
    }
    if (c === 1) {
      return { icon: night ? '🌙' : '🌤️', text: night ? '大致晴朗' : '晴時少雲', theme: night ? 'night' : 'sunny' };
    }
    if (c === 2) {
      return { icon: night ? '☁️' : '⛅', text: '多雲時晴', theme: night ? 'night' : 'cloudy' };
    }
    if (c === 3) {
      return { icon: '☁️', text: '陰天多雲', theme: night ? 'night' : 'cloudy' };
    }
    if (c === 45 || c === 48) {
      return { icon: '🌫️', text: '起霧微濛', theme: 'cloudy' };
    }
    if ([51, 53, 55, 56, 57].includes(c)) {
      return { icon: '🌦️', text: '細雨毛毛', theme: 'rain' };
    }
    if ([61, 63, 65, 66, 67, 80, 81, 82].includes(c)) {
      return { icon: '🌧️', text: c >= 65 || c >= 81 ? '陣雨偏大' : '陰有陣雨', theme: 'rain' };
    }
    if ([71, 73, 75, 77, 85, 86].includes(c)) {
      return { icon: c === 75 || c === 86 ? '❄️' : '🌨️', text: c === 75 || c === 86 ? '明顯降雪' : '細雪陣雪', theme: 'snow' };
    }
    if ([95, 96, 99].includes(c)) {
      return { icon: '⛈️', text: '雷陣雨', theme: 'rain' };
    }
    return { icon: '🌥️', text: '多雲', theme: night ? 'night' : 'cloudy' };
  }

  function getTempGradient(min, max) {
    const stopColor = (t) => {
      if (t <= -3) return '#93c5fd';
      if (t <= 4) return '#38bdf8';
      if (t <= 10) return '#34d399';
      if (t <= 18) return '#facc15';
      if (t <= 24) return '#fb923c';
      return '#f43f5e';
    };
    return `linear-gradient(90deg, ${stopColor(min)}, ${stopColor(max)})`;
  }

  function getUvMeta(uv) {
    const v = Math.round(Number(uv) || 0);
    if (v <= 0) return { val: 0, label: '極低', pct: 6 };
    if (v <= 2) return { val: v, label: '低量級', pct: Math.max(14, v * 9) };
    if (v <= 5) return { val: v, label: '中量級', pct: v * 10 };
    if (v <= 7) return { val: v, label: '高量級', pct: v * 10 };
    if (v <= 10) return { val: v, label: '過量級', pct: Math.min(95, v * 9.5) };
    return { val: v, label: '危險級', pct: 100 };
  }

  function getHumidityNote(h) {
    if (h >= 82) return '空氣偏濕，留意防潮防滑';
    if (h >= 65) return '濕度適中，體感舒服';
    if (h >= 45) return '乾爽宜人，適合戶外活動';
    return '空氣偏乾，記得補水與保濕';
  }

  function getWindNote(w) {
    if (w >= 32) return '陣風明顯偏強，注意防風';
    if (w >= 20) return '風勢較大，建議穿防風外套';
    if (w >= 10) return '微風吹拂，體感舒爽';
    return '微風平緩，幾乎無風';
  }

  /**
   * 依據當日實測與預報自動生成 3 條實戰穿搭／出門裝備建議
   */
  function buildOutfitTips(curTemp, feelsLike, high, low, maxPop, maxUv, wind, weatherCode) {
    const tips = [];
    const diff = Math.round(high - low);
    const code = Number(weatherCode);
    const isSnow = [71, 73, 75, 77, 85, 86].includes(code);

    if (isSnow || curTemp <= 1) {
      tips.push('🧤 氣溫寒冷，建議羽絨衣＋防風手套與保暖鞋');
    } else if (curTemp <= 10) {
      tips.push(`🧥 氣溫偏涼（體感 ${Math.round(feelsLike)}°C），建議保暖外套＋圍巾`);
    } else if (curTemp <= 17) {
      tips.push('🧥 涼爽舒適，長袖搭配輕薄防風外套剛剛好');
    } else if (curTemp <= 25) {
      tips.push('👕 氣候宜人，短袖或薄長袖配輕便薄外套');
    } else {
      tips.push('🥵 天氣偏熱，建議透氣短袖並隨時補充水分');
    }

    if (diff >= 8) {
      tips.push(`🌡️ 日夜溫差達 ${diff}°C，建議採洋蔥式穿法`);
    }

    if (isSnow) {
      tips.push('🥾 留意路面濕滑或結冰，行走與自駕請放慢速度');
    } else if (maxPop >= 50) {
      tips.push(`☂️ 今日降雨機率 ${maxPop}%，出門必備折疊傘或防潑水外套`);
    } else if (maxPop >= 30) {
      tips.push(`🌂 有局部短暫雨機會（${maxPop}%），可備輕便雨具`);
    } else {
      tips.push('☀️ 降雨機率低，非常適合安排戶外景點');
    }

    if (maxUv >= 6 && tips.length < 4) {
      tips.push(`🕶️ 紫外線偏強 (UV ${Math.round(maxUv)})，記得防曬與墨鏡`);
    } else if (wind >= 22 && tips.length < 4) {
      tips.push('💨 風勢偏大，體感會比實際溫度更涼一些');
    }

    return tips.slice(0, 3);
  }

  /**
   * 格式化目的地當地時間與和台灣的時差（UTC+8）
   */
  function formatLocalTimeInfo(timezone, utcOffsetSec) {
    try {
      const now = new Date();
      const timeStr = new Intl.DateTimeFormat('zh-TW', {
        timeZone: timezone || 'Asia/Taipei',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).format(now);

      const twOffsetSec = 8 * 3600;
      if (typeof utcOffsetSec === 'number' && !isNaN(utcOffsetSec)) {
        const diffHours = (utcOffsetSec - twOffsetSec) / 3600;
        if (Math.abs(diffHours) < 0.1) {
          return `當地 ${timeStr}（與台灣同步）`;
        }
        const absStr = Number.isInteger(Math.abs(diffHours)) ? Math.abs(diffHours) : Math.abs(diffHours).toFixed(1);
        return diffHours > 0
          ? `當地 ${timeStr}（快台灣 ${absStr} 小時）`
          : `當地 ${timeStr}（慢台灣 ${absStr} 小時）`;
      }
      return `當地 ${timeStr}`;
    } catch (e) {
      return '';
    }
  }

  function extractTimeHHMM(isoStr) {
    if (!isoStr) return '--:--';
    const m = String(isoStr).match(/T(\d{2}:\d{2})/);
    return m ? m[1] : '--:--';
  }

  function calcSunProgress(sunriseIso, sunsetIso, timezone) {
    try {
      const sr = extractTimeHHMM(sunriseIso);
      const ss = extractTimeHHMM(sunsetIso);
      if (sr === '--:--' || ss === '--:--') return 0.5;
      const toMin = (hhmm) => {
        const [h, m] = hhmm.split(':').map(Number);
        return h * 60 + m;
      };
      const nowStr = new Intl.DateTimeFormat('en-GB', {
        timeZone: timezone || 'Asia/Taipei',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).format(new Date());
      const curM = toMin(nowStr);
      const srM = toMin(sr);
      const ssM = toMin(ss);
      if (curM <= srM) return 0.04;
      if (curM >= ssM) return 0.96;
      return Math.min(0.96, Math.max(0.04, (curM - srM) / Math.max(1, ssM - srM)));
    } catch (e) {
      return 0.5;
    }
  }

  /**
   * 判斷某個預報日期（YYYY-MM-DD）是否落在行程內，回傳 "Day X"
   */
  function getTripDayBadge(isoDateStr) {
    const startStr = state.vm?.tripData?.startDate;
    const totalDays = Array.isArray(state.vm?.tripData?.itinerary) ? state.vm.tripData.itinerary.length : 0;
    if (!startStr || !isoDateStr || totalDays <= 0) return '';
    const parseLocal = (s) => {
      const m = String(s).match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
      if (!m) return null;
      return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
    };
    const tStart = parseLocal(startStr);
    const tCur = parseLocal(isoDateStr);
    if (tStart === null || tCur === null) return '';
    const diff = Math.round((tCur - tStart) / 86400000) + 1;
    if (diff >= 1 && diff <= totalDays) return `Day ${diff}`;
    return '';
  }

  // ==========================================================================
  // 4. 地理座標解析 ＋ Open-Meteo 免費氣象 API 串接
  // ==========================================================================
  function matchPresetLocation(query) {
    const raw = String(query || '').trim().toLowerCase();
    if (!raw) return null;
    for (const loc of PRESET_LOCATIONS) {
      if (loc.keywords.some(kw => raw.includes(kw.toLowerCase()))) {
        return {
          name: loc.name,
          short: loc.name.length > 4 ? loc.name.slice(0, 4) : loc.name,
          lat: loc.lat,
          lng: loc.lng
        };
      }
    }
    return null;
  }

  async function geocodeSearch(query, count = 5) {
    const raw = String(query || '').trim();
    if (!raw) return [];

    // 建立候選查詢詞（處理像「日本東北・仙台」「日本東京自由行」等複合寫法）
    const cleaned = raw
      .replace(/(自由行|旅遊|之旅|行程|自駕|\d+日|\d+天)/g, ' ')
      .trim();
    const tokens = cleaned
      .split(/[\s\/／、,，・·\-—–+＋|｜]+/)
      .map(s => s.trim())
      .filter(Boolean);

    const tryNames = [raw];
    if (cleaned && cleaned !== raw) tryNames.push(cleaned);
    // 從後半段往往是更精準的城市名（如「日本 仙台」➔「仙台」）
    for (let i = tokens.length - 1; i >= 0; i--) {
      if (!tryNames.includes(tokens[i])) tryNames.push(tokens[i]);
    }
    // 嘗試剝除常見國名前綴（如「日本東京」➔「東京」）
    const stripped = cleaned.replace(/^(日本|韓國|台灣|臺灣|泰國|越南|美國|英國|法國|德國|義大利|瑞士|澳洲|紐西蘭)/, '').trim();
    if (stripped.length >= 2 && !tryNames.includes(stripped)) {
      tryNames.push(stripped);
    }

    for (const q of tryNames) {
      try {
        const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=${count}&language=zh&format=json`);
        if (!res.ok) continue;
        const data = await res.json();
        if (Array.isArray(data?.results) && data.results.length > 0) {
          return data.results.map(r => ({
            name: r.name || q,
            admin: [r.country, r.admin1].filter(Boolean).join(' · '),
            lat: r.latitude,
            lng: r.longitude
          }));
        }
      } catch (e) {}
    }
    return [];
  }

  /**
   * 抓取指定座標的完整即時＋24小時＋14天氣象資料（含 10 分鐘快取）
   */
  async function fetchCityWeather(city, forceRefresh = false) {
    if (!city || city.lat === undefined || city.lng === undefined) return null;
    const cacheKey = `${Number(city.lat).toFixed(3)},${Number(city.lng).toFixed(3)}`;
    const cached = state.weatherCache.get(cacheKey);
    if (!forceRefresh && cached && (Date.now() - cached.ts) < CACHE_TTL_MS) {
      return cached.data;
    }

    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(city.lat)}&longitude=${encodeURIComponent(city.lng)}` +
      `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m` +
      `&hourly=temperature_2m,precipitation_probability,weather_code,is_day` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max,wind_speed_10m_max` +
      `&timezone=auto&forecast_days=14`;

    const res = await fetch(url);
    if (!res.ok) throw new Error('氣象伺服器暫時無法連線');
    const raw = await res.json();
    if (!raw || !raw.current || !raw.daily) throw new Error('氣象資料格式不完整');

    const cur = raw.current;
    const decodedCur = decodeWeather(cur.weather_code, cur.is_day);
    const todayMax = Math.round(raw.daily.temperature_2m_max?.[0] ?? cur.temperature_2m);
    const todayMin = Math.round(raw.daily.temperature_2m_min?.[0] ?? cur.temperature_2m);
    const todayPop = Math.round(raw.daily.precipitation_probability_max?.[0] ?? 0);
    const todayUv = raw.daily.uv_index_max?.[0] ?? 0;
    const sunriseIso = raw.daily.sunrise?.[0] || '';
    const sunsetIso = raw.daily.sunset?.[0] || '';

    // 整理未來 24 小時逐時資料（從目的地當地「現在這個小時」起算）
    const hourly = [];
    const hTimes = raw.hourly?.time || [];
    const curHourPrefix = String(cur.time || '').slice(0, 13); // "YYYY-MM-DDTHH"
    let startIdx = hTimes.findIndex(t => String(t).startsWith(curHourPrefix));
    if (startIdx < 0) startIdx = 0;

    for (let i = startIdx; i < Math.min(hTimes.length, startIdx + 24); i++) {
      const tStr = hTimes[i];
      const hh = tStr ? tStr.slice(11, 13) : '--';
      const w = decodeWeather(raw.hourly.weather_code?.[i], raw.hourly.is_day?.[i] ?? 1);
      hourly.push({
        label: i === startIdx ? '現在' : `${hh}時`,
        icon: w.icon,
        pop: Math.round(raw.hourly.precipitation_probability?.[i] ?? 0),
        temp: Math.round(raw.hourly.temperature_2m?.[i] ?? cur.temperature_2m)
      });
    }

    // 整理 14 天每日預報
    const weekdays = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];
    const daily = [];
    const dTimes = raw.daily.time || [];
    for (let i = 0; i < dTimes.length; i++) {
      const iso = dTimes[i];
      const parts = iso.split('-').map(Number);
      const dObj = new Date(parts[0], parts[1] - 1, parts[2]);
      const dw = decodeWeather(raw.daily.weather_code?.[i], 1);
      daily.push({
        iso,
        dateStr: `${String(parts[1]).padStart(2, '0')}/${String(parts[2]).padStart(2, '0')}`,
        wk: i === 0 ? '今天' : (i === 1 ? '明天' : weekdays[dObj.getDay()]),
        icon: dw.icon,
        desc: dw.text,
        pop: Math.round(raw.daily.precipitation_probability_max?.[i] ?? 0),
        min: Math.round(raw.daily.temperature_2m_min?.[i] ?? 0),
        max: Math.round(raw.daily.temperature_2m_max?.[i] ?? 0),
        wind: Math.round(raw.daily.wind_speed_10m_max?.[i] ?? 0),
        uv: Math.round(raw.daily.uv_index_max?.[i] ?? 0),
        sunrise: extractTimeHHMM(raw.daily.sunrise?.[i]),
        sunset: extractTimeHHMM(raw.daily.sunset?.[i])
      });
    }

    const parsed = {
      timezone: raw.timezone || 'Asia/Taipei',
      utcOffsetSec: raw.utc_offset_seconds,
      theme: decodedCur.theme,
      icon: decodedCur.icon,
      condition: decodedCur.text,
      temp: Math.round(cur.temperature_2m),
      feelsLike: Math.round(cur.apparent_temperature ?? cur.temperature_2m),
      high: todayMax,
      low: todayMin,
      humidity: Math.round(cur.relative_humidity_2m ?? 0),
      wind: Math.round(cur.wind_speed_10m ?? 0),
      uv: todayUv,
      sunrise: extractTimeHHMM(sunriseIso),
      sunset: extractTimeHHMM(sunsetIso),
      sunProgress: calcSunProgress(sunriseIso, sunsetIso, raw.timezone),
      tips: buildOutfitTips(cur.temperature_2m, cur.apparent_temperature ?? cur.temperature_2m, todayMax, todayMin, todayPop, todayUv, cur.wind_speed_10m ?? 0, cur.weather_code),
      hourly,
      daily
    };

    state.weatherCache.set(cacheKey, { ts: Date.now(), data: parsed });
    return parsed;
  }

  // ==========================================================================
  // 5. 多城市清單存取（依每趟行程獨立保存於 localStorage）
  // ==========================================================================
  function getTripStorageId() {
    return state.vm?.currentTripId || state.vm?.tripData?.tripName || 'default_trip';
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
        .filter(c => !c.isDefault)
        .map(c => ({ id: c.id, name: c.name, short: c.short, lat: c.lat, lng: c.lng }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    } catch (e) {}
  }

  /**
   * 依行程目的地初始化預設城市，並順便補齊主程式抓不到的頂部天氣膠囊
   */
  async function syncDefaultCityForTrip(autoFillHeader = true) {
    const dest = String(state.vm?.tripData?.destination || '').trim();
    const extraCities = loadSavedExtraCities();
    let defaultCity = null;

    if (dest) {
      const preset = matchPresetLocation(dest);
      if (preset) {
        defaultCity = {
          id: 'default_dest',
          name: dest.length <= 12 ? dest : preset.name,
          short: preset.short,
          lat: preset.lat,
          lng: preset.lng,
          isDefault: true
        };
      } else {
        const found = await geocodeSearch(dest, 1);
        if (found.length > 0) {
          const top = found[0];
          defaultCity = {
            id: 'default_dest',
            name: dest.length <= 12 ? dest : top.name,
            short: top.name.length > 4 ? top.name.slice(0, 4) : top.name,
            lat: top.lat,
            lng: top.lng,
            isDefault: true
          };
        }
      }
    }

    // 若行程沒寫目的地或完全查不到，預設帶入台北並允許使用者在視窗內隨時搜尋
    if (!defaultCity) {
      defaultCity = {
        id: 'default_dest',
        name: dest || '台北',
        short: '台北',
        lat: 25.0330,
        lng: 121.5654,
        isDefault: true
      };
    }

    state.cities = [defaultCity, ...extraCities];
    if (!state.cities.some(c => c.id === state.activeCityId)) {
      state.activeCityId = defaultCity.id;
    }

    // 若主程式因為廣域地名（如「日本東北」）抓不到天氣，幫它自動補上頂部小膠囊！
    if (autoFillHeader && state.vm && state.vm.appState === 'TRIP') {
      try {
        const w = await fetchCityWeather(defaultCity, false);
        if (w && state.vm && !state.vm.currentWeather) {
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
        width: 106px;
        flex-shrink: 0;
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .swp-day-badge {
        background: #fde047;
        color: #0f172a;
        font-size: 9.5px;
        font-weight: 900;
        padding: 2px 5px;
        border-radius: 6px;
        white-space: nowrap;
        flex-shrink: 0;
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

    // 確保城市清單已依目前行程初始化
    const currentDest = String(state.vm.tripData?.destination || '').trim();
    if (state.cities.length === 0 || state.lastDestSynced !== `${getTripStorageId()}|${currentDest}`) {
      state.loadingCityId = 'init';
      renderWeatherModal({ resetScroll: true });
      await syncDefaultCityForTrip(false);
      state.lastDestSynced = `${getTripStorageId()}|${currentDest}`;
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
      // 若為預設目的地，同步最新溫度與圖示回主程式頂部小膠囊
      if (city.isDefault && data && state.vm) {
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

    const city = state.cities.find(c => c.id === state.activeCityId) || state.cities[0];
    const cacheKey = city ? `${Number(city.lat).toFixed(3)},${Number(city.lng).toFixed(3)}` : '';
    const w = cacheKey ? state.weatherCache.get(cacheKey)?.data : null;
    const isLoading = Boolean(state.loadingCityId);
    const theme = w?.theme || 'sunny';

    // 多城市快切膠囊
    const cityPillsHtml = state.cities.map(c => {
      const ck = `${Number(c.lat).toFixed(3)},${Number(c.lng).toFixed(3)}`;
      const cw = state.weatherCache.get(ck)?.data;
      const active = c.id === state.activeCityId;
      return `
        <button type="button" class="swp-city-pill ${active ? 'swp-active' : ''}" data-act="select-city" data-cid="${esc(c.id)}">
          <span>${cw ? cw.icon : '📍'}</span>
          <span>${esc(c.short)}</span>
          ${cw ? `<span class="swp-tnum" style="opacity:0.78;">${cw.temp}°</span>` : ''}
          ${!c.isDefault ? `<span class="swp-city-del" data-act="remove-city" data-cid="${esc(c.id)}" title="移除此城市">✕</span>` : ''}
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
          <div style="font-size:11.5px;opacity:0.8;font-weight:700;">同步取得即時體感、24 小時逐時與 14 天預報</div>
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

      // 14 天預報彩條（含自動對齊行程 Day 1 ~ Day N）
      const gMin = Math.min(...w.daily.map(d => d.min));
      const gMax = Math.max(...w.daily.map(d => d.max));
      const span = Math.max(1, gMax - gMin);

      const dailyHtml = w.daily.map((d, idx) => {
        const dayBadge = getTripDayBadge(d.iso);
        const leftPct = (((d.min - gMin) / span) * 100).toFixed(1);
        const widthPct = Math.max(10, ((d.max - d.min) / span) * 100).toFixed(1);
        const grad = getTempGradient(d.min, d.max);
        const isExp = state.expandedDayIdx === idx;

        return `
          <div class="swp-day-wrap">
            <button type="button" class="swp-day-btn" data-act="toggle-day" data-day-idx="${idx}">
              <div class="swp-day-left">
                <div style="display:flex;flex-direction:column;line-height:1.2;">
                  <span class="swp-tnum" style="font-size:12px;font-weight:900;">${esc(d.wk === '今天' ? '今天' : d.dateStr)}</span>
                  <span style="font-size:10px;font-weight:700;opacity:0.74;">${esc(d.wk === '今天' ? d.dateStr : d.wk)}</span>
                </div>
                ${dayBadge ? `<span class="swp-day-badge">${esc(dayBadge)}</span>` : ''}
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

      mainBodyHtml = `
        <!-- 主視覺 -->
        <div class="swp-hero">
          ${localTimeStr ? `<div class="swp-local-time">🕒 ${esc(localTimeStr)}</div>` : ''}
          <div class="swp-city-title-row">
            <h2 class="swp-city-name">${esc(city?.name || '目的地')}</h2>
            ${city?.isDefault ? `<span class="swp-def-tag">行程目的地</span>` : ''}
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
            <span class="swp-card-title">📅 14 天完整預報</span>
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
  // 10. 彈窗內事件委派（搜尋城市、切換城市、展開單日詳情、強制更新）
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

    // 1. 若命中防呆常用字典且為單一精準景點（如銀山溫泉、墾丁），先列出選項並同時查全球 API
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

    // 若剛好只有 1 筆最精準結果，直接加入並切換過去！
    if (combined.length === 1) {
      await addCityAndSwitch(combined[0]);
      return;
    }

    state.searchResults = combined.slice(0, 5);
    renderWeatherModal();
  }

  async function addCityAndSwitch(loc) {
    // 檢查是否已有相同座標城市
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

    const shortName = loc.name.length > 5 ? loc.name.slice(0, 4) : loc.name;
    const newCity = {
      id: 'city_' + Math.random().toString(36).slice(2, 9),
      name: loc.name,
      short: shortName,
      lat: loc.lat,
      lng: loc.lng,
      isDefault: false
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
      loadActiveCityWeather(true);
    } else if (act === 'remove-city') {
      e.stopPropagation();
      const cid = el.getAttribute('data-cid');
      const idx = state.cities.findIndex(c => c.id === cid && !c.isDefault);
      if (idx !== -1) {
        const removed = state.cities.splice(idx, 1)[0];
        saveExtraCities();
        if (state.activeCityId === cid) {
          state.activeCityId = state.cities[0]?.id || '';
          state.expandedDayIdx = null;
          loadActiveCityWeather(false);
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
  // 11. 安全啟動器：無縫攔截原生天氣入口並接管視窗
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

      // 切換旅程或修改目的地時，自動同步預設城市並在主程式查不到時補上天氣膠囊
      vm.$watch(
        () => `${vm.appState}|${vm.currentTripId || ''}|${vm.tripData?.destination || ''}`,
        () => {
          if (vm.appState !== 'TRIP') {
            closeWeatherModal();
            return;
          }
          // 稍候主程式完成原生查詢；若抓不到（例如廣域地名「日本東北」），由外掛接手補齊
          setTimeout(() => {
            if (vm.appState === 'TRIP') {
              syncDefaultCityForTrip(true);
            }
          }, 900);
        },
        { immediate: true }
      );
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
