/**
 * ============================================================================
 * 智慧旅遊計畫 - 行程設定「全球國家 ＋ 多目的地」獨立外掛 (destination-plugin.js)
 * 架構：IIFE + Vue 3 Instance Safe Hooking + Non-Invasive Isolated DOM
 * 特點：完全不修改 index.html，打開【行程設定】時自動接管目的地欄位並支援雲端儲存
 * 內含核心特色：
 *   1. 🌍 內建全球 195+ 國家與地區（繁中／英文／國碼即時搜尋，亞洲與東南亞熱門置頂）
 *   2. 🏙️ 選完國家立刻出現該國熱門城市膠囊 ＋ 內建免費 Open-Meteo 該國城市即時搜尋
 *   3. ➕ 自由新增多個目的地（支援同國多城與跨國多城），點擊即可切換「★主目的地」
 *   4. 📝 自動格式化為「日本・東京、仙台」（跨國為「法國・巴黎 ／ 瑞士・蘇黎世」）同步回主程式
 *   5. 🌤️ 儲存後自動觸發 weather-plugin.js 更新多城市天氣快切列與頂部天氣小膠囊
 *   6. 🔄 完全相容舊行程：自動辨識舊版單一目的地文字並帶入對應國家與城市
 * ============================================================================
 */
(() => {
  'use strict';

  // 防止重複載入
  if (window.__SMART_DESTINATION_PLUGIN_LOADED__) return;
  window.__SMART_DESTINATION_PLUGIN_LOADED__ = true;

  // ==========================================================================
  // 1. 全球 195+ 國家與地區完整字典（亞洲與東南亞熱門置頂）
  // 格式：[ISO國碼, 國旗, 繁體中文名, 英文名, 分區代碼]
  // ==========================================================================
  const REGION_META = [
    { key: 'ASIA_HOT', label: '🔥 亞洲與東南亞熱門' },
    { key: 'ASIA_PAC', label: '🌏 紐澳、中南亞、中東與太平洋' },
    { key: 'EUROPE',   label: '🌍 歐洲' },
    { key: 'AMERICAS', label: '🌎 美洲' },
    { key: 'AFRICA',   label: '🌍 非洲' }
  ];

  const RAW_COUNTRIES = [
    // 🔥 亞洲與東南亞熱門（置頂排序）
    ['TW', '🇹🇼', '台灣', 'Taiwan', 'ASIA_HOT'],
    ['JP', '🇯🇵', '日本', 'Japan', 'ASIA_HOT'],
    ['KR', '🇰🇷', '韓國', 'South Korea', 'ASIA_HOT'],
    ['TH', '🇹🇭', '泰國', 'Thailand', 'ASIA_HOT'],
    ['VN', '🇻🇳', '越南', 'Vietnam', 'ASIA_HOT'],
    ['HK', '🇭🇰', '香港', 'Hong Kong', 'ASIA_HOT'],
    ['MO', '🇲🇴', '澳門', 'Macau', 'ASIA_HOT'],
    ['SG', '🇸🇬', '新加坡', 'Singapore', 'ASIA_HOT'],
    ['MY', '🇲🇾', '馬來西亞', 'Malaysia', 'ASIA_HOT'],
    ['ID', '🇮🇩', '印尼', 'Indonesia', 'ASIA_HOT'],
    ['PH', '🇵🇭', '菲律賓', 'Philippines', 'ASIA_HOT'],
    ['CN', '🇨🇳', '中國大陸', 'China', 'ASIA_HOT'],
    ['KH', '🇰🇭', '柬埔寨', 'Cambodia', 'ASIA_HOT'],
    ['LA', '🇱🇦', '寮國', 'Laos', 'ASIA_HOT'],
    ['MM', '🇲🇲', '緬甸', 'Myanmar', 'ASIA_HOT'],
    ['BN', '🇧🇳', '汶萊', 'Brunei', 'ASIA_HOT'],
    ['MV', '🇲🇻', '馬爾地夫', 'Maldives', 'ASIA_HOT'],

    // 🌏 紐澳、中南亞、中東與太平洋
    ['AU', '🇦🇺', '澳洲', 'Australia', 'ASIA_PAC'],
    ['NZ', '🇳🇿', '紐西蘭', 'New Zealand', 'ASIA_PAC'],
    ['PW', '🇵🇼', '帛琉', 'Palau', 'ASIA_PAC'],
    ['GU', '🇬🇺', '關島', 'Guam', 'ASIA_PAC'],
    ['TR', '🇹🇷', '土耳其', 'Turkey', 'ASIA_PAC'],
    ['AE', '🇦🇪', '阿拉伯聯合大公國', 'UAE Dubai', 'ASIA_PAC'],
    ['IN', '🇮🇳', '印度', 'India', 'ASIA_PAC'],
    ['NP', '🇳🇵', '尼泊爾', 'Nepal', 'ASIA_PAC'],
    ['LK', '🇱🇰', '斯里蘭卡', 'Sri Lanka', 'ASIA_PAC'],
    ['BT', '🇧🇹', '不丹', 'Bhutan', 'ASIA_PAC'],
    ['MN', '🇲🇳', '蒙古', 'Mongolia', 'ASIA_PAC'],
    ['FJ', '🇫🇯', '斐濟', 'Fiji', 'ASIA_PAC'],
    ['PF', '🇵🇫', '大溪地 / 法屬玻里尼西亞', 'French Polynesia Tahiti', 'ASIA_PAC'],
    ['QA', '🇶🇦', '卡達', 'Qatar', 'ASIA_PAC'],
    ['JO', '🇯🇴', '約旦', 'Jordan', 'ASIA_PAC'],
    ['SA', '🇸🇦', '沙烏地阿拉伯', 'Saudi Arabia', 'ASIA_PAC'],
    ['OM', '🇴🇲', '阿曼', 'Oman', 'ASIA_PAC'],
    ['IL', '🇮🇱', '以色列', 'Israel', 'ASIA_PAC'],
    ['BH', '🇧🇭', '巴林', 'Bahrain', 'ASIA_PAC'],
    ['KW', '🇰🇼', '科威特', 'Kuwait', 'ASIA_PAC'],
    ['LB', '🇱🇧', '黎巴嫩', 'Lebanon', 'ASIA_PAC'],
    ['CY', '🇨🇾', '賽普勒斯', 'Cyprus', 'ASIA_PAC'],
    ['GE', '🇬🇪', '喬治亞', 'Georgia', 'ASIA_PAC'],
    ['AM', '🇦🇲', '亞美尼亞', 'Armenia', 'ASIA_PAC'],
    ['AZ', '🇦🇿', '亞塞拜然', 'Azerbaijan', 'ASIA_PAC'],
    ['KZ', '🇰🇿', '哈薩克', 'Kazakhstan', 'ASIA_PAC'],
    ['UZ', '🇺🇿', '烏茲別克', 'Uzbekistan', 'ASIA_PAC'],
    ['KG', '🇰🇬', '吉爾吉斯', 'Kyrgyzstan', 'ASIA_PAC'],
    ['TJ', '🇹🇯', '塔吉克', 'Tajikistan', 'ASIA_PAC'],
    ['TM', '🇹🇲', '土庫曼', 'Turkmenistan', 'ASIA_PAC'],
    ['PK', '🇵🇰', '巴基斯坦', 'Pakistan', 'ASIA_PAC'],
    ['BD', '🇧🇩', '孟加拉', 'Bangladesh', 'ASIA_PAC'],
    ['IR', '🇮🇷', '伊朗', 'Iran', 'ASIA_PAC'],
    ['IQ', '🇮🇶', '伊拉克', 'Iraq', 'ASIA_PAC'],
    ['SY', '🇸🇾', '敘利亞', 'Syria', 'ASIA_PAC'],
    ['YE', '🇾🇪', '葉門', 'Yemen', 'ASIA_PAC'],
    ['AF', '🇦🇫', '阿富汗', 'Afghanistan', 'ASIA_PAC'],
    ['PS', '🇵🇸', '巴勒斯坦', 'Palestine', 'ASIA_PAC'],
    ['TL', '🇹🇱', '東帝汶', 'Timor-Leste', 'ASIA_PAC'],
    ['KP', '🇰🇵', '北韓', 'North Korea', 'ASIA_PAC'],
    ['PG', '🇵🇬', '巴布亞紐幾內亞', 'Papua New Guinea', 'ASIA_PAC'],
    ['NC', '🇳🇨', '新喀里多尼亞', 'New Caledonia', 'ASIA_PAC'],
    ['WS', '🇼🇸', '薩摩亞', 'Samoa', 'ASIA_PAC'],
    ['TO', '🇹🇴', '東加', 'Tonga', 'ASIA_PAC'],
    ['VU', '🇻🇺', '萬那杜', 'Vanuatu', 'ASIA_PAC'],
    ['SB', '🇸🇧', '索羅門群島', 'Solomon Islands', 'ASIA_PAC'],
    ['FM', '🇫🇲', '密克羅尼西亞', 'Micronesia', 'ASIA_PAC'],
    ['MH', '🇲🇭', '馬紹爾群島', 'Marshall Islands', 'ASIA_PAC'],
    ['NR', '🇳🇷', '諾魯', 'Nauru', 'ASIA_PAC'],
    ['KI', '🇰🇮', '吉里巴斯', 'Kiribati', 'ASIA_PAC'],
    ['TV', '🇹🇻', '吐瓦魯', 'Tuvalu', 'ASIA_PAC'],

    // 🌍 歐洲
    ['GB', '🇬🇧', '英國', 'United Kingdom UK', 'EUROPE'],
    ['FR', '🇫🇷', '法國', 'France', 'EUROPE'],
    ['IT', '🇮🇹', '義大利', 'Italy', 'EUROPE'],
    ['CH', '🇨🇭', '瑞士', 'Switzerland', 'EUROPE'],
    ['DE', '🇩🇪', '德國', 'Germany', 'EUROPE'],
    ['AT', '🇦🇹', '奧地利', 'Austria', 'EUROPE'],
    ['CZ', '🇨🇿', '捷克', 'Czechia Czech Republic', 'EUROPE'],
    ['ES', '🇪🇸', '西班牙', 'Spain', 'EUROPE'],
    ['PT', '🇵🇹', '葡萄牙', 'Portugal', 'EUROPE'],
    ['NL', '🇳🇱', '荷蘭', 'Netherlands', 'EUROPE'],
    ['BE', '🇧🇪', '比利時', 'Belgium', 'EUROPE'],
    ['IS', '🇮🇸', '冰島', 'Iceland', 'EUROPE'],
    ['NO', '🇳🇴', '挪威', 'Norway', 'EUROPE'],
    ['SE', '🇸🇪', '瑞典', 'Sweden', 'EUROPE'],
    ['FI', '🇫🇮', '芬蘭', 'Finland', 'EUROPE'],
    ['DK', '🇩🇰', '丹麥', 'Denmark', 'EUROPE'],
    ['GR', '🇬🇷', '希臘', 'Greece', 'EUROPE'],
    ['HU', '🇭🇺', '匈牙利', 'Hungary', 'EUROPE'],
    ['PL', '🇵🇱', '波蘭', 'Poland', 'EUROPE'],
    ['HR', '🇭🇷', '克羅埃西亞', 'Croatia', 'EUROPE'],
    ['SI', '🇸🇮', '斯洛維尼亞', 'Slovenia', 'EUROPE'],
    ['IE', '🇮🇪', '愛爾蘭', 'Ireland', 'EUROPE'],
    ['LU', '🇱🇺', '盧森堡', 'Luxembourg', 'EUROPE'],
    ['MC', '🇲🇨', '摩納哥', 'Monaco', 'EUROPE'],
    ['VA', '🇻🇦', '梵蒂岡', 'Vatican City', 'EUROPE'],
    ['SM', '🇸🇲', '聖馬利諾', 'San Marino', 'EUROPE'],
    ['AD', '🇦🇩', '安道爾', 'Andorra', 'EUROPE'],
    ['LI', '🇱🇮', '列支敦斯登', 'Liechtenstein', 'EUROPE'],
    ['MT', '🇲🇹', '馬爾他', 'Malta', 'EUROPE'],
    ['SK', '🇸🇰', '斯洛伐克', 'Slovakia', 'EUROPE'],
    ['RO', '🇷🇴', '羅馬尼亞', 'Romania', 'EUROPE'],
    ['BG', '🇧🇬', '保加利亞', 'Bulgaria', 'EUROPE'],
    ['RS', '🇷🇸', '塞爾維亞', 'Serbia', 'EUROPE'],
    ['BA', '🇧🇦', '波士尼亞與赫塞哥維納', 'Bosnia and Herzegovina', 'EUROPE'],
    ['ME', '🇲🇪', '蒙特內哥羅', 'Montenegro', 'EUROPE'],
    ['AL', '🇦🇱', '阿爾巴尼亞', 'Albania', 'EUROPE'],
    ['MK', '🇲🇰', '北馬其頓', 'North Macedonia', 'EUROPE'],
    ['XK', '🇽🇰', '科索沃', 'Kosovo', 'EUROPE'],
    ['EE', '🇪🇪', '愛沙尼亞', 'Estonia', 'EUROPE'],
    ['LV', '🇱🇻', '拉脫維亞', 'Latvia', 'EUROPE'],
    ['LT', '🇱🇹', '立陶宛', 'Lithuania', 'EUROPE'],
    ['UA', '🇺🇦', '烏克蘭', 'Ukraine', 'EUROPE'],
    ['BY', '🇧🇾', '白俄羅斯', 'Belarus', 'EUROPE'],
    ['MD', '🇲🇩', '摩爾多瓦', 'Moldova', 'EUROPE'],
    ['RU', '🇷🇺', '俄羅斯', 'Russia', 'EUROPE'],

    // 🌎 美洲
    ['US', '🇺🇸', '美國', 'United States USA', 'AMERICAS'],
    ['CA', '🇨🇦', '加拿大', 'Canada', 'AMERICAS'],
    ['MX', '🇲🇽', '墨西哥', 'Mexico', 'AMERICAS'],
    ['PE', '🇵🇪', '秘魯', 'Peru', 'AMERICAS'],
    ['BR', '🇧🇷', '巴西', 'Brazil', 'AMERICAS'],
    ['AR', '🇦🇷', '阿根廷', 'Argentina', 'AMERICAS'],
    ['CL', '🇨🇱', '智利', 'Chile', 'AMERICAS'],
    ['CO', '🇨🇴', '哥倫比亞', 'Colombia', 'AMERICAS'],
    ['CU', '🇨🇺', '古巴', 'Cuba', 'AMERICAS'],
    ['CR', '🇨🇷', '哥斯大黎加', 'Costa Rica', 'AMERICAS'],
    ['PA', '🇵🇦', '巴拿馬', 'Panama', 'AMERICAS'],
    ['EC', '🇪🇨', '厄瓜多', 'Ecuador', 'AMERICAS'],
    ['BO', '🇧🇴', '玻利維亞', 'Bolivia', 'AMERICAS'],
    ['UY', '🇺🇾', '烏拉圭', 'Uruguay', 'AMERICAS'],
    ['PY', '🇵🇾', '巴拉圭', 'Paraguay', 'AMERICAS'],
    ['VE', '🇻🇪', '委內瑞拉', 'Venezuela', 'AMERICAS'],
    ['GT', '🇬🇹', '瓜地馬拉', 'Guatemala', 'AMERICAS'],
    ['HN', '🇭🇳', '宏都拉斯', 'Honduras', 'AMERICAS'],
    ['SV', '🇸🇻', '薩爾瓦多', 'El Salvador', 'AMERICAS'],
    ['NI', '🇳🇮', '尼加拉瓜', 'Nicaragua', 'AMERICAS'],
    ['BZ', '🇧🇿', '貝里斯', 'Belize', 'AMERICAS'],
    ['DO', '🇩🇴', '多明尼加', 'Dominican Republic', 'AMERICAS'],
    ['JM', '🇯🇲', '牙買加', 'Jamaica', 'AMERICAS'],
    ['BS', '🇧🇸', '巴哈馬', 'Bahamas', 'AMERICAS'],
    ['PR', '🇵🇷', '波多黎各', 'Puerto Rico', 'AMERICAS'],
    ['HT', '🇭🇹', '海地', 'Haiti', 'AMERICAS'],
    ['TT', '🇹🇹', '千里達及托巴哥', 'Trinidad and Tobago', 'AMERICAS'],
    ['BB', '🇧🇧', '巴貝多', 'Barbados', 'AMERICAS'],
    ['LC', '🇱🇨', '聖露西亞', 'Saint Lucia', 'AMERICAS'],
    ['VC', '🇻🇨', '聖文森及格瑞那丁', 'Saint Vincent', 'AMERICAS'],
    ['GD', '🇬🇩', '格瑞那達', 'Grenada', 'AMERICAS'],
    ['AG', '🇦🇬', '安地卡及巴布達', 'Antigua and Barbuda', 'AMERICAS'],
    ['KN', '🇰🇳', '聖克里斯多福及尼維斯', 'Saint Kitts and Nevis', 'AMERICAS'],
    ['DM', '🇩🇲', '多米尼克', 'Dominica', 'AMERICAS'],
    ['GY', '🇬🇾', '蓋亞那', 'Guyana', 'AMERICAS'],
    ['SR', '🇸🇷', '蘇利南', 'Suriname', 'AMERICAS'],

    // 🌍 非洲
    ['EG', '🇪🇬', '埃及', 'Egypt', 'AFRICA'],
    ['MA', '🇲🇦', '摩洛哥', 'Morocco', 'AFRICA'],
    ['ZA', '🇿🇦', '南非', 'South Africa', 'AFRICA'],
    ['KE', '🇰🇪', '肯亞', 'Kenya', 'AFRICA'],
    ['TZ', '🇹🇿', '坦尚尼亞', 'Tanzania', 'AFRICA'],
    ['MU', '🇲🇺', '模里西斯', 'Mauritius', 'AFRICA'],
    ['SC', '🇸🇨', '塞席爾', 'Seychelles', 'AFRICA'],
    ['TN', '🇹🇳', '突尼西亞', 'Tunisia', 'AFRICA'],
    ['NA', '🇳🇦', '納米比亞', 'Namibia', 'AFRICA'],
    ['BW', '🇧🇼', '波札那', 'Botswana', 'AFRICA'],
    ['MG', '🇲🇬', '馬達加斯加', 'Madagascar', 'AFRICA'],
    ['ET', '🇪🇹', '衣索比亞', 'Ethiopia', 'AFRICA'],
    ['RW', '🇷🇼', '盧安達', 'Rwanda', 'AFRICA'],
    ['UG', '🇺🇬', '烏干達', 'Uganda', 'AFRICA'],
    ['ZM', '🇿🇲', '尚比亞', 'Zambia', 'AFRICA'],
    ['ZW', '🇿🇼', '辛巴威', 'Zimbabwe', 'AFRICA'],
    ['NG', '🇳🇬', '奈及利亞', 'Nigeria', 'AFRICA'],
    ['GH', '🇬🇭', '迦納', 'Ghana', 'AFRICA'],
    ['SN', '🇸🇳', '塞內加爾', 'Senegal', 'AFRICA'],
    ['DZ', '🇩🇿', '阿爾及利亞', 'Algeria', 'AFRICA'],
    ['LY', '🇱🇾', '利比亞', 'Libya', 'AFRICA'],
    ['SD', '🇸🇩', '蘇丹', 'Sudan', 'AFRICA'],
    ['SS', '🇸🇸', '南蘇丹', 'South Sudan', 'AFRICA'],
    ['AO', '🇦🇴', '安哥拉', 'Angola', 'AFRICA'],
    ['MZ', '🇲🇿', '莫三比克', 'Mozambique', 'AFRICA'],
    ['CM', '🇨🇲', '喀麥隆', 'Cameroon', 'AFRICA'],
    ['CI', '🇨🇮', '象牙海岸', 'Ivory Coast', 'AFRICA'],
    ['CD', '🇨🇩', '剛果民主共和國', 'DR Congo', 'AFRICA'],
    ['CG', '🇨🇬', '剛果共和國', 'Republic of the Congo', 'AFRICA'],
    ['GA', '🇬🇦', '加彭', 'Gabon', 'AFRICA'],
    ['GQ', '🇬🇶', '赤道幾內亞', 'Equatorial Guinea', 'AFRICA'],
    ['GN', '🇬🇳', '幾內亞', 'Guinea', 'AFRICA'],
    ['GW', '🇬🇼', '幾內亞比索', 'Guinea-Bissau', 'AFRICA'],
    ['SL', '🇸🇱', '獅子山', 'Sierra Leone', 'AFRICA'],
    ['LR', '🇱🇷', '賴比瑞亞', 'Liberia', 'AFRICA'],
    ['ML', '🇲🇱', '馬利', 'Mali', 'AFRICA'],
    ['NE', '🇳🇪', '尼日', 'Niger', 'AFRICA'],
    ['TD', '🇹🇩', '查德', 'Chad', 'AFRICA'],
    ['BF', '🇧🇫', '布吉納法索', 'Burkina Faso', 'AFRICA'],
    ['BJ', '🇧🇯', '貝南', 'Benin', 'AFRICA'],
    ['TG', '🇹🇬', '多哥', 'Togo', 'AFRICA'],
    ['MR', '🇲🇷', '茅利塔尼亞', 'Mauritania', 'AFRICA'],
    ['GM', '🇬🇲', '甘比亞', 'Gambia', 'AFRICA'],
    ['CV', '🇨🇻', '維德角', 'Cabo Verde', 'AFRICA'],
    ['ST', '🇸🇹', '聖多美普林西比', 'Sao Tome and Principe', 'AFRICA'],
    ['CF', '🇨🇫', '中非共和國', 'Central African Republic', 'AFRICA'],
    ['BI', '🇧🇮', '蒲隆地', 'Burundi', 'AFRICA'],
    ['MW', '🇲🇼', '馬拉威', 'Malawi', 'AFRICA'],
    ['LS', '🇱🇸', '賴索托', 'Lesotho', 'AFRICA'],
    ['SZ', '🇸🇿', '史瓦帝尼', 'Eswatini', 'AFRICA'],
    ['ER', '🇪🇷', '厄利垂亞', 'Eritrea', 'AFRICA'],
    ['DJ', '🇩🇯', '吉布地', 'Djibouti', 'AFRICA'],
    ['SO', '🇸🇴', '索馬利亞', 'Somalia', 'AFRICA'],
    ['KM', '🇰🇲', '葛摩', 'Comoros', 'AFRICA']
  ];

  const COUNTRIES = RAW_COUNTRIES.map(([code, flag, name, en, group]) => ({
    code, flag, name, en, group,
    searchStr: `${code} ${name} ${en}`.toLowerCase()
  }));

  const COUNTRY_MAP = new Map(COUNTRIES.map(c => [c.code, c]));

  // 頂部一鍵快選常用國家
  const QUICK_COUNTRY_CODES = ['TW', 'JP', 'KR', 'TH', 'VN', 'HK', 'SG', 'MY'];

  // ==========================================================================
  // 2. 各國熱門城市 ＆ 精準氣象座標字典（冷門城鎮另由 Open-Meteo 即時搜尋補齊）
  // ==========================================================================
  const COUNTRY_CITIES = {
    TW: [
      { name: '台北', lat: 25.0330, lng: 121.5654, alias: ['臺北', '淡水', '北投', '陽明山', '九份'] },
      { name: '新北', lat: 25.0120, lng: 121.4657, alias: ['板橋', '烏來', '瑞芳'] },
      { name: '基隆', lat: 25.1276, lng: 121.7392 },
      { name: '桃園', lat: 24.9936, lng: 121.3010, alias: ['中壢', '大溪'] },
      { name: '新竹', lat: 24.8138, lng: 120.9675 },
      { name: '苗栗', lat: 24.5602, lng: 120.8214, alias: ['南庄', '三義'] },
      { name: '台中', lat: 24.1477, lng: 120.6736, alias: ['臺中', '谷關'] },
      { name: '南投', lat: 23.8601, lng: 120.9163, alias: ['日月潭', '清境', '溪頭', '埔里', '合歡山'] },
      { name: '彰化', lat: 24.0518, lng: 120.5161, alias: ['鹿港'] },
      { name: '雲林', lat: 23.7092, lng: 120.4313 },
      { name: '嘉義', lat: 23.4801, lng: 120.4491, alias: ['阿里山'] },
      { name: '台南', lat: 22.9999, lng: 120.2269, alias: ['臺南', '安平'] },
      { name: '高雄', lat: 22.6273, lng: 120.3014, alias: ['旗津', '左營'] },
      { name: '屏東', lat: 22.6714, lng: 120.4881, alias: ['東港', '小琉球'] },
      { name: '墾丁', lat: 21.9465, lng: 120.7975, alias: ['恆春'] },
      { name: '宜蘭', lat: 24.7570, lng: 121.7530, alias: ['礁溪', '羅東', '太平山'] },
      { name: '花蓮', lat: 23.9872, lng: 121.6015, alias: ['花東', '太魯閣'] },
      { name: '台東', lat: 22.7583, lng: 121.1444, alias: ['臺東', '池上', '知本', '綠島', '蘭嶼'] },
      { name: '澎湖', lat: 23.5712, lng: 119.5793, alias: ['馬公'] },
      { name: '金門', lat: 24.4367, lng: 118.3186 },
      { name: '馬祖', lat: 26.1506, lng: 119.9289 }
    ],
    JP: [
      { name: '東京', lat: 35.6762, lng: 139.6503, alias: ['關東', '新宿', '淺草', '澀谷', '銀座', '迪士尼'] },
      { name: '大阪', lat: 34.6937, lng: 135.5023, alias: ['關西', '京阪神', '環球影城'] },
      { name: '京都', lat: 35.0116, lng: 135.7681, alias: ['嵐山', '宇治'] },
      { name: '仙台', lat: 38.2682, lng: 140.8694, alias: ['東北', '日本東北', '宮城', '松島'] },
      { name: '札幌', lat: 43.0618, lng: 141.3545, alias: ['北海道'] },
      { name: '沖繩', lat: 26.2124, lng: 127.6809, alias: ['那霸', '石垣島', '宮古島'] },
      { name: '福岡', lat: 33.5902, lng: 130.4017, alias: ['博多', '九州'] },
      { name: '名古屋', lat: 35.1815, lng: 136.9066, alias: ['中部', '愛知'] },
      { name: '橫濱', lat: 35.4437, lng: 139.6380, alias: ['鎌倉', '江之島'] },
      { name: '神戶', lat: 34.6901, lng: 135.1955, alias: ['有馬溫泉', '姬路'] },
      { name: '奈良', lat: 34.6851, lng: 135.8048 },
      { name: '青森', lat: 40.8222, lng: 140.7474, alias: ['奧入瀨', '弘前'] },
      { name: '山形', lat: 38.2554, lng: 140.3396, alias: ['銀山溫泉', '藏王'] },
      { name: '盛岡', lat: 39.7020, lng: 141.1545, alias: ['岩手', '花卷'] },
      { name: '秋田', lat: 39.7200, lng: 140.1025, alias: ['角館', '田澤湖'] },
      { name: '福島', lat: 37.7608, lng: 140.4747, alias: ['會津若松', '大內宿'] },
      { name: '函館', lat: 41.7687, lng: 140.7288 },
      { name: '小樽', lat: 43.1907, lng: 140.9947 },
      { name: '旭川', lat: 43.7706, lng: 142.3650, alias: ['富良野', '美瑛'] },
      { name: '登別', lat: 42.4128, lng: 141.1066, alias: ['洞爺湖'] },
      { name: '箱根', lat: 35.2324, lng: 139.1069, alias: ['伊豆', '熱海'] },
      { name: '河口湖', lat: 35.5171, lng: 138.7518, alias: ['富士山'] },
      { name: '輕井澤', lat: 36.3489, lng: 138.5970, alias: ['長野'] },
      { name: '日光', lat: 36.7198, lng: 139.6982, alias: ['鬼怒川'] },
      { name: '金澤', lat: 36.5613, lng: 136.6562, alias: ['北陸'] },
      { name: '高山', lat: 36.1461, lng: 137.2522, alias: ['白川鄉', '合掌村', '飛驒'] },
      { name: '富山', lat: 36.6959, lng: 137.2137, alias: ['立山黑部', '黑部立山'] },
      { name: '廣島', lat: 34.3853, lng: 132.4553, alias: ['宮島', '尾道'] },
      { name: '岡山', lat: 34.6551, lng: 133.9195, alias: ['倉敷'] },
      { name: '高松', lat: 34.3428, lng: 134.0466, alias: ['四國', '香川', '小豆島'] },
      { name: '松山', lat: 33.8392, lng: 132.7657, alias: ['道後溫泉', '愛媛'] },
      { name: '熊本', lat: 32.8031, lng: 130.7079, alias: ['阿蘇'] },
      { name: '由布院', lat: 33.2660, lng: 131.3550, alias: ['湯布院', '別府', '大分'] },
      { name: '長崎', lat: 32.7503, lng: 129.8777, alias: ['豪斯登堡', '佐世保'] },
      { name: '鹿兒島', lat: 31.5966, lng: 130.5571, alias: ['櫻島', '指宿'] }
    ],
    KR: [
      { name: '首爾', lat: 37.5665, lng: 126.9780, alias: ['明洞', '弘大', '江南'] },
      { name: '釜山', lat: 35.1796, lng: 129.0756, alias: ['海雲台'] },
      { name: '濟州島', lat: 33.4996, lng: 126.5312, alias: ['濟州'] },
      { name: '大邱', lat: 35.8714, lng: 128.6014 },
      { name: '仁川', lat: 37.4563, lng: 126.7052 },
      { name: '慶州', lat: 35.8562, lng: 129.2247 },
      { name: '全州', lat: 35.8242, lng: 127.1480 },
      { name: '江陵', lat: 37.7519, lng: 128.8761 },
      { name: '春川', lat: 37.8813, lng: 127.7298 }
    ],
    TH: [
      { name: '曼谷', lat: 13.7563, lng: 100.5018 },
      { name: '清邁', lat: 18.7883, lng: 98.9853 },
      { name: '普吉島', lat: 7.8804, lng: 98.3923, alias: ['普吉'] },
      { name: '芭達雅', lat: 12.9236, lng: 100.8825 },
      { name: '蘇美島', lat: 9.5120, lng: 100.0136 },
      { name: '華欣', lat: 12.5684, lng: 99.9577 },
      { name: '喀比', lat: 8.0863, lng: 98.9063 },
      { name: '清萊', lat: 19.9105, lng: 99.8406 },
      { name: '大城', lat: 14.3532, lng: 100.5689 }
    ],
    VN: [
      { name: '河內', lat: 21.0285, lng: 105.8542 },
      { name: '胡志明市', lat: 10.8231, lng: 106.6297, alias: ['胡志明', '西貢'] },
      { name: '峴港', lat: 16.0544, lng: 108.2022 },
      { name: '會安', lat: 15.8801, lng: 108.3380 },
      { name: '富國島', lat: 10.2899, lng: 103.9840 },
      { name: '下龍灣', lat: 20.9599, lng: 107.0425 },
      { name: '芽莊', lat: 12.2388, lng: 109.1967 },
      { name: '沙壩', lat: 22.3364, lng: 103.8438 },
      { name: '大叻', lat: 11.9404, lng: 108.4583 }
    ],
    HK: [
      { name: '香港', lat: 22.3193, lng: 114.1694, alias: ['中環', '尖沙咀', '九龍', '香港島'] },
      { name: '大嶼山', lat: 22.2628, lng: 113.9461, alias: ['迪士尼', '昂坪'] }
    ],
    MO: [
      { name: '澳門', lat: 22.1987, lng: 113.5439, alias: ['氹仔', '路氹'] }
    ],
    SG: [
      { name: '新加坡', lat: 1.3521, lng: 103.8198 },
      { name: '聖淘沙', lat: 1.2494, lng: 103.8303 }
    ],
    MY: [
      { name: '吉隆坡', lat: 3.1390, lng: 101.6869 },
      { name: '檳城', lat: 5.4141, lng: 100.3288 },
      { name: '亞庇', lat: 5.9804, lng: 116.0735, alias: ['沙巴'] },
      { name: '馬六甲', lat: 2.1896, lng: 102.2501 },
      { name: '蘭卡威', lat: 6.3500, lng: 99.8000 },
      { name: '新山', lat: 1.4927, lng: 103.7414 }
    ],
    ID: [
      { name: '峇里島', lat: -8.4095, lng: 115.1889, alias: ['巴厘島'] },
      { name: '雅加達', lat: -6.2088, lng: 106.8456 },
      { name: '日惹', lat: -7.7956, lng: 110.3695 },
      { name: '泗水', lat: -7.2575, lng: 112.7521 }
    ],
    PH: [
      { name: '馬尼拉', lat: 14.5995, lng: 120.9842 },
      { name: '宿霧', lat: 10.3157, lng: 123.8854 },
      { name: '長灘島', lat: 11.9674, lng: 121.9248 },
      { name: '巴拉望', lat: 9.8349, lng: 118.7384 },
      { name: '薄荷島', lat: 9.8500, lng: 124.1435 }
    ],
    CN: [
      { name: '上海', lat: 31.2304, lng: 121.4737 },
      { name: '北京', lat: 39.9042, lng: 116.4074 },
      { name: '成都', lat: 30.5728, lng: 104.0668 },
      { name: '重慶', lat: 29.5630, lng: 106.5516 },
      { name: '杭州', lat: 30.2741, lng: 120.1551 },
      { name: '蘇州', lat: 31.2990, lng: 120.5853 },
      { name: '廣州', lat: 23.1291, lng: 113.2644 },
      { name: '深圳', lat: 22.5431, lng: 114.0579 },
      { name: '西安', lat: 34.3416, lng: 108.9398 },
      { name: '廈門', lat: 24.4798, lng: 118.0894 },
      { name: '麗江', lat: 26.8721, lng: 100.2299 },
      { name: '張家界', lat: 29.1171, lng: 110.4792 }
    ],
    KH: [
      { name: '暹粒', lat: 13.3633, lng: 103.8564, alias: ['吳哥窟'] },
      { name: '金邊', lat: 11.5564, lng: 104.9282 }
    ],
    LA: [
      { name: '永珍', lat: 17.9757, lng: 102.6331 },
      { name: '龍坡邦', lat: 19.8833, lng: 102.1347 }
    ],
    MV: [
      { name: '馬列', lat: 4.1755, lng: 73.5093, alias: ['馬爾地夫'] }
    ],
    AU: [
      { name: '雪梨', lat: -33.8688, lng: 151.2093, alias: ['悉尼'] },
      { name: '墨爾本', lat: -37.8136, lng: 144.9631 },
      { name: '布里斯本', lat: -27.4705, lng: 153.0260 },
      { name: '黃金海岸', lat: -28.0167, lng: 153.4000 },
      { name: '凱恩斯', lat: -16.9186, lng: 145.7781 },
      { name: '伯斯', lat: -31.9505, lng: 115.8605 },
      { name: '荷巴特', lat: -42.8821, lng: 147.3272, alias: ['塔斯馬尼亞'] }
    ],
    NZ: [
      { name: '奧克蘭', lat: -36.8485, lng: 174.7633 },
      { name: '皇后鎮', lat: -45.0312, lng: 168.6626 },
      { name: '基督城', lat: -43.5321, lng: 172.6362 },
      { name: '威靈頓', lat: -41.2865, lng: 174.7762 },
      { name: '羅托魯瓦', lat: -38.1368, lng: 176.2497 },
      { name: '蒂卡波湖', lat: -44.0047, lng: 170.4771 }
    ],
    PW: [{ name: '科羅', lat: 7.3419, lng: 134.4793, alias: ['帛琉'] }],
    GU: [{ name: '關島', lat: 13.4443, lng: 144.7937, alias: ['杜夢灣'] }],
    TR: [
      { name: '伊斯坦堡', lat: 41.0082, lng: 28.9784 },
      { name: '卡帕多奇亞', lat: 38.6431, lng: 34.8289 },
      { name: '安塔利亞', lat: 36.8969, lng: 30.7133 },
      { name: '棉堡', lat: 37.9137, lng: 29.1187 }
    ],
    AE: [
      { name: '杜拜', lat: 25.2048, lng: 55.2708 },
      { name: '阿布達比', lat: 24.4539, lng: 54.3773 }
    ],
    IN: [
      { name: '新德里', lat: 28.6139, lng: 77.2090 },
      { name: '孟買', lat: 19.0760, lng: 72.8777 },
      { name: '齋浦爾', lat: 26.9124, lng: 75.7873 },
      { name: '阿格拉', lat: 27.1767, lng: 78.0081 }
    ],
    GB: [
      { name: '倫敦', lat: 51.5074, lng: -0.1278 },
      { name: '愛丁堡', lat: 55.9533, lng: -3.1883 },
      { name: '曼徹斯特', lat: 53.4808, lng: -2.2426 },
      { name: '牛津', lat: 51.7520, lng: -1.2577 },
      { name: '劍橋', lat: 52.2053, lng: 0.1218 },
      { name: '約克', lat: 53.9591, lng: -1.0815 },
      { name: '巴斯', lat: 51.3758, lng: -2.3599 }
    ],
    FR: [
      { name: '巴黎', lat: 48.8566, lng: 2.3522 },
      { name: '尼斯', lat: 43.7102, lng: 7.2620 },
      { name: '里昂', lat: 45.7640, lng: 4.8357 },
      { name: '馬賽', lat: 43.2965, lng: 5.3698 },
      { name: '史特拉斯堡', lat: 48.5734, lng: 7.7521 },
      { name: '霞慕尼', lat: 45.9237, lng: 6.8694 },
      { name: '波爾多', lat: 44.8378, lng: -0.5792 }
    ],
    IT: [
      { name: '羅馬', lat: 41.9028, lng: 12.4964 },
      { name: '米蘭', lat: 45.4642, lng: 9.1900 },
      { name: '威尼斯', lat: 45.4408, lng: 12.3155 },
      { name: '佛羅倫斯', lat: 43.7696, lng: 11.2558 },
      { name: '拿坡里', lat: 40.8518, lng: 14.2681 },
      { name: '維洛納', lat: 45.4384, lng: 10.9916 }
    ],
    CH: [
      { name: '蘇黎世', lat: 47.3769, lng: 8.5417 },
      { name: '琉森', lat: 47.0502, lng: 8.3093 },
      { name: '因特拉肯', lat: 46.6863, lng: 7.8632, alias: ['少女峰'] },
      { name: '策馬特', lat: 46.0207, lng: 7.7491, alias: ['馬特洪峰'] },
      { name: '格林德瓦', lat: 46.6242, lng: 8.0414 },
      { name: '日內瓦', lat: 46.2044, lng: 6.1432 },
      { name: '伯恩', lat: 46.9480, lng: 7.4474 }
    ],
    DE: [
      { name: '慕尼黑', lat: 48.1351, lng: 11.5820 },
      { name: '柏林', lat: 52.5200, lng: 13.4050 },
      { name: '法蘭克福', lat: 50.1109, lng: 8.6821 },
      { name: '漢堡', lat: 53.5511, lng: 9.9937 },
      { name: '科隆', lat: 50.9375, lng: 6.9603 },
      { name: '海德堡', lat: 49.3988, lng: 8.6724 },
      { name: '紐倫堡', lat: 49.4521, lng: 11.0767 },
      { name: '富森', lat: 47.5696, lng: 10.7004, alias: ['新天鵝堡'] }
    ],
    AT: [
      { name: '維也納', lat: 48.2082, lng: 16.3738 },
      { name: '薩爾斯堡', lat: 47.8095, lng: 13.0550 },
      { name: '哈修塔特', lat: 47.5622, lng: 13.6493 },
      { name: '因斯布魯克', lat: 47.2692, lng: 11.4041 }
    ],
    CZ: [
      { name: '布拉格', lat: 50.0755, lng: 14.4378 },
      { name: '庫倫洛夫', lat: 48.8127, lng: 14.3175, alias: ['CK小鎮'] },
      { name: '卡羅維瓦利', lat: 50.2319, lng: 12.8712 }
    ],
    ES: [
      { name: '巴塞隆納', lat: 41.3874, lng: 2.1686 },
      { name: '馬德里', lat: 40.4168, lng: -3.7038 },
      { name: '塞維亞', lat: 37.3891, lng: -5.9845 },
      { name: '格拉納達', lat: 37.1773, lng: -3.5986 },
      { name: '瓦倫西亞', lat: 39.4699, lng: -0.3763 }
    ],
    PT: [
      { name: '里斯本', lat: 38.7223, lng: -9.1393 },
      { name: '波多', lat: 41.1579, lng: -8.6291 },
      { name: '辛特拉', lat: 38.7979, lng: -9.3906 }
    ],
    NL: [
      { name: '阿姆斯特丹', lat: 52.3676, lng: 4.9041 },
      { name: '鹿特丹', lat: 51.9244, lng: 4.4777 },
      { name: '烏特勒支', lat: 52.0907, lng: 5.1214 },
      { name: '羊角村', lat: 52.7401, lng: 6.0780 }
    ],
    BE: [
      { name: '布魯塞爾', lat: 50.8503, lng: 4.3517 },
      { name: '布魯日', lat: 51.2093, lng: 3.2247 },
      { name: '根特', lat: 51.0543, lng: 3.7174 }
    ],
    IS: [
      { name: '雷克雅維克', lat: 64.1466, lng: -21.9426 },
      { name: '阿克雷里', lat: 65.6885, lng: -18.1262 },
      { name: '維克', lat: 63.4186, lng: -19.0060 }
    ],
    NO: [
      { name: '奧斯陸', lat: 59.9139, lng: 10.7522 },
      { name: '卑爾根', lat: 60.3913, lng: 5.3221 },
      { name: '特羅姆瑟', lat: 69.6492, lng: 18.9553 }
    ],
    SE: [
      { name: '斯德哥爾摩', lat: 59.3293, lng: 18.0686 },
      { name: '哥德堡', lat: 57.7089, lng: 11.9746 },
      { name: '基律納', lat: 67.8558, lng: 20.2253 }
    ],
    FI: [
      { name: '赫爾辛基', lat: 60.1699, lng: 24.9384 },
      { name: '羅瓦涅米', lat: 66.5039, lng: 25.7294, alias: ['聖誕老人村'] }
    ],
    DK: [{ name: '哥本哈根', lat: 55.6761, lng: 12.5683 }],
    GR: [
      { name: '雅典', lat: 37.9838, lng: 23.7275 },
      { name: '聖托里尼', lat: 36.3932, lng: 25.4615 },
      { name: '米克諾斯', lat: 37.4467, lng: 25.3289 }
    ],
    HU: [{ name: '布達佩斯', lat: 47.4979, lng: 19.0402 }],
    PL: [
      { name: '華沙', lat: 52.2297, lng: 21.0122 },
      { name: '克拉科夫', lat: 50.0647, lng: 19.9450 }
    ],
    HR: [
      { name: '杜布羅夫尼克', lat: 42.6507, lng: 18.0944 },
      { name: '札格雷布', lat: 45.8150, lng: 15.9819 },
      { name: '斯普利特', lat: 43.5081, lng: 16.4402 }
    ],
    US: [
      { name: '紐約', lat: 40.7128, lng: -74.0060 },
      { name: '洛杉磯', lat: 34.0522, lng: -118.2437 },
      { name: '舊金山', lat: 37.7749, lng: -122.4194 },
      { name: '拉斯維加斯', lat: 36.1699, lng: -115.1398 },
      { name: '西雅圖', lat: 47.6062, lng: -122.3321 },
      { name: '芝加哥', lat: 41.8781, lng: -87.6298 },
      { name: '波士頓', lat: 42.3601, lng: -71.0589 },
      { name: '奧蘭多', lat: 28.5383, lng: -81.3792 },
      { name: '夏威夷檀香山', lat: 21.3069, lng: -157.8583, alias: ['夏威夷', '歐胡島'] }
    ],
    CA: [
      { name: '溫哥華', lat: 49.2827, lng: -123.1207 },
      { name: '多倫多', lat: 43.6532, lng: -79.3832 },
      { name: '班夫', lat: 51.1784, lng: -115.5708 },
      { name: '蒙特婁', lat: 45.5017, lng: -73.5673 },
      { name: '魁北克市', lat: 46.8139, lng: -71.2080 },
      { name: '黃刀鎮', lat: 62.4540, lng: -114.3718 }
    ],
    MX: [
      { name: '墨西哥城', lat: 19.4326, lng: -99.1332 },
      { name: '坎昆', lat: 21.1619, lng: -86.8515 }
    ],
    PE: [
      { name: '利馬', lat: -12.0464, lng: -77.0428 },
      { name: '庫斯科', lat: -13.5319, lng: -71.9675, alias: ['馬丘比丘'] }
    ],
    EG: [
      { name: '開羅', lat: 30.0444, lng: 31.2357 },
      { name: '路克索', lat: 25.6872, lng: 32.6396 },
      { name: '亞斯文', lat: 24.0889, lng: 32.8998 }
    ],
    MA: [
      { name: '馬拉喀什', lat: 31.6295, lng: -7.9811 },
      { name: '卡薩布蘭卡', lat: 33.5731, lng: -7.5898 },
      { name: '舍夫沙萬', lat: 35.1688, lng: -5.2636 }
    ],
    ZA: [
      { name: '開普敦', lat: -33.9249, lng: 18.4241 },
      { name: '約翰尼斯堡', lat: -26.2041, lng: 28.0473 }
    ]
  };

  // ==========================================================================
  // 3. 外掛獨立狀態管理
  // ==========================================================================
  const state = {
    vm: null,
    mounted: false,
    nativeDestRowEl: null,
    widgetEl: null,
    selectedCountryCode: 'JP',
    countryDropdownOpen: false,
    countryQuery: '',
    cityQuery: '',
    citySearching: false,
    citySearchResults: [],
    citySearchError: '',
    draftDestinations: [], // [{ id, countryCode, countryName, flag, name, lat, lng }]
    touched: false,        // 使用者在這次開啟設定時是否曾修改過目的地
    savingFromSetup: false,
    saveResetTimer: null
  };

  // ==========================================================================
  // 4. 工具函式：格式 A 組合、舊資料智慧解析與 Open-Meteo 國家限定搜尋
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
    return 'dst_' + Math.random().toString(36).slice(2, 9);
  }

  function cloneList(arr) {
    try {
      return JSON.parse(JSON.stringify(arr || []));
    } catch (e) {
      return [];
    }
  }

  /**
   * 採「A 格式」組合行程目的地標題文字：
   * 同國單城：日本・東京
   * 同國多城：日本・東京、仙台
   * 跨國多城：法國・巴黎 ／ 瑞士・蘇黎世、策馬特
   */
  function formatDestinationsText(list) {
    if (!Array.isArray(list) || list.length === 0) return '';
    const groups = [];
    const byCountry = new Map();

    list.forEach(item => {
      if (!item || !item.name) return;
      const cName = String(item.countryName || '').trim();
      const cKey = item.countryCode || cName || '__OTHER__';
      if (!byCountry.has(cKey)) {
        const g = { countryName: cName, cities: [] };
        byCountry.set(cKey, g);
        groups.push(g);
      }
      const g = byCountry.get(cKey);
      if (!g.cities.includes(item.name)) {
        g.cities.push(item.name);
      }
    });

    return groups.map(g => {
      const cityStr = g.cities.join('、');
      if (!g.countryName) return cityStr;
      // 若唯一城市名已與國名相同（如香港、澳門、新加坡、關島），避免重複成「新加坡・新加坡」
      if (g.cities.length === 1 && g.cities[0] === g.countryName) {
        return g.countryName;
      }
      return `${g.countryName}・${cityStr}`;
    }).join(' ／ ');
  }

  /**
   * 舊行程相容解析器：將舊的純文字目的地（如「日本東北」「日本・東京、仙台」「墾丁」）
   * 自動解析為國家代碼與多目的地陣列
   */
  function parseLegacyDestination(rawStr) {
    const raw = String(rawStr || '').trim();
    if (!raw) return { countryCode: 'JP', destinations: [] };

    const found = [];
    let detectedCountryCode = '';

    // 1. 先偵測是否明確提到國名
    const rawLow = raw.toLowerCase();
    for (const c of COUNTRIES) {
      if (raw.includes(c.name) || (c.code === 'TW' && raw.includes('臺灣'))) {
        detectedCountryCode = c.code;
        break;
      }
    }

    // 2. 掃描內建各國城市與別名（優先掃描已偵測到的國家，再掃描全部國家）
    const scanOrder = detectedCountryCode
      ? [detectedCountryCode, ...Object.keys(COUNTRY_CITIES).filter(k => k !== detectedCountryCode)]
      : Object.keys(COUNTRY_CITIES);

    const addMatch = (code, cityObj) => {
      if (found.some(f => f.countryCode === code && f.name === cityObj.name)) return;
      const c = COUNTRY_MAP.get(code);
      if (!c) return;
      found.push({
        id: genId(),
        countryCode: c.code,
        countryName: c.name,
        flag: c.flag,
        name: cityObj.name,
        lat: cityObj.lat,
        lng: cityObj.lng
      });
    };

    // 按原始文字出現順序收集命中的城市，維持主目的地順序
    const hitRecords = [];
    for (const code of scanOrder) {
      const cities = COUNTRY_CITIES[code] || [];
      for (const city of cities) {
        const keywords = [city.name, ...(city.alias || [])];
        for (const kw of keywords) {
          const pos = rawLow.indexOf(kw.toLowerCase());
          if (pos !== -1) {
            hitRecords.push({ pos, len: kw.length, code, city });
            break;
          }
        }
      }
    }

    hitRecords.sort((a, b) => a.pos - b.pos || b.len - a.len);
    for (const h of hitRecords) {
      addMatch(h.code, h.city);
    }

    if (found.length > 0) {
      return {
        countryCode: found[0].countryCode,
        destinations: found
      };
    }

    // 3. 若命中了國家但沒有命中已知城市，若字串有「國名・地名」則拆出地名保留
    if (detectedCountryCode) {
      const c = COUNTRY_MAP.get(detectedCountryCode);
      const stripped = raw
        .replace(c.name, '')
        .replace(/^[\s・·\/／\-—–、,，]+/, '')
        .trim();
      if (stripped) {
        const parts = stripped.split(/[、,，\/／+＋]+/).map(s => s.trim()).filter(Boolean);
        const list = parts.map(p => ({
          id: genId(),
          countryCode: c.code,
          countryName: c.name,
          flag: c.flag,
          name: p,
          lat: null,
          lng: null
        }));
        return { countryCode: c.code, destinations: list };
      }
      return { countryCode: c.code, destinations: [] };
    }

    return { countryCode: 'TW', destinations: [] };
  }

  /**
   * 串接免費 Open-Meteo Geocoding API，限定於目前選擇的國家內搜尋城市
   */
  async function searchCitiesInCountry(query, countryCode) {
    const q = String(query || '').trim();
    if (!q) return [];
    const targetCode = String(countryCode || '').toUpperCase();
    const hits = [];

    // 1. 先比對該國內建城市字典（即時精準）
    const localList = COUNTRY_CITIES[targetCode] || [];
    const qLow = q.toLowerCase();
    localList.forEach(c => {
      const kws = [c.name, ...(c.alias || [])];
      if (kws.some(k => k.toLowerCase().includes(qLow) || qLow.includes(k.toLowerCase()))) {
        hits.push({
          name: c.name,
          admin: '熱門旅遊推薦座標',
          lat: c.lat,
          lng: c.lng
        });
      }
    });

    // 2. 再查詢免費 Open-Meteo 全球地理 API，優先篩選該國國碼
    try {
      const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=15&language=zh&format=json`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        const results = Array.isArray(data?.results) ? data.results : [];
        const matchedCountry = results.filter(r => String(r.country_code || '').toUpperCase() === targetCode);
        const pool = matchedCountry.length > 0 ? matchedCountry : results.slice(0, 5);

        pool.forEach(r => {
          const isDup = hits.some(h => Math.abs(h.lat - r.latitude) < 0.05 && Math.abs(h.lng - r.longitude) < 0.05);
          if (!isDup) {
            hits.push({
              name: r.name || q,
              admin: [r.admin1, r.country].filter(Boolean).join(' · '),
              lat: r.latitude,
              lng: r.longitude,
              matchedCode: String(r.country_code || '').toUpperCase()
            });
          }
        });
      }
    } catch (e) {}

    return hits.slice(0, 8);
  }

  // ==========================================================================
  // 5. 獨立樣式注入（#sdp-setup-widget 專屬命名空間）
  // ==========================================================================
  function injectStyles() {
    if (document.getElementById('sdp-plugin-styles')) return;
    const style = document.createElement('style');
    style.id = 'sdp-plugin-styles';
    style.textContent = `
      [data-sdp-hidden="1"] {
        display: none !important;
      }

      #sdp-setup-widget, #sdp-setup-widget * {
        box-sizing: border-box;
      }

      #sdp-setup-widget {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }

      .sdp-box {
        background: #f8fafc;
        border: 1.5px solid #e2e8f0;
        border-radius: 14px;
        padding: 12px;
        display: flex;
        flex-direction: column;
        gap: 9px;
      }

      .sdp-label {
        font-size: 13px;
        font-weight: 800;
        color: #1e293b;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
      }
      .sdp-label-hint {
        font-size: 11px;
        font-weight: 700;
        color: #64748b;
      }

      /* 已選目的地膠囊區 */
      .sdp-selected-card {
        background: linear-gradient(135deg, #fff1f2 0%, #f8fafc 100%);
        border: 1.5px solid #fecdd3;
        border-radius: 14px;
        padding: 11px 12px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .sdp-selected-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .sdp-sel-chip {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        background: #ffffff;
        border: 1.5px solid #cbd5e1;
        color: #0f172a;
        border-radius: 999px;
        padding: 4px 8px 4px 10px;
        font-size: 12.5px;
        font-weight: 800;
        box-shadow: 0 2px 6px rgba(15, 23, 42, 0.05);
      }
      .sdp-sel-chip.sdp-primary {
        border-color: var(--theme-color, #e91e63);
        background: #ffffff;
      }
      .sdp-primary-tag {
        background: var(--theme-color, #e91e63);
        color: #ffffff;
        font-size: 10px;
        font-weight: 900;
        padding: 1px 6px;
        border-radius: 999px;
      }
      .sdp-chip-star-btn {
        border: none;
        background: #f1f5f9;
        color: #64748b;
        border-radius: 999px;
        padding: 1px 6px;
        font-size: 10px;
        font-weight: 800;
        cursor: pointer;
      }
      .sdp-chip-star-btn:hover {
        background: #fef3c7;
        color: #b45309;
      }
      .sdp-chip-del {
        border: none;
        background: #f1f5f9;
        color: #64748b;
        width: 19px;
        height: 19px;
        border-radius: 999px;
        font-size: 10px;
        font-weight: 900;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .sdp-chip-del:hover {
        background: #ef4444;
        color: #ffffff;
      }
      .sdp-preview-line {
        font-size: 12px;
        font-weight: 800;
        color: #334155;
        background: rgba(255, 255, 255, 0.86);
        border: 1px dashed #cbd5e1;
        border-radius: 10px;
        padding: 6px 10px;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
      }

      /* 國家選擇與搜尋列 */
      .sdp-country-bar {
        position: relative;
      }
      .sdp-country-input-wrap {
        display: flex;
        align-items: center;
        gap: 6px;
        background: #ffffff;
        border: 1.5px solid #cbd5e1;
        border-radius: 11px;
        padding: 4px 6px 4px 10px;
        transition: border-color 0.15s ease;
      }
      .sdp-country-input-wrap:focus-within {
        border-color: var(--theme-color, #e91e63);
      }
      .sdp-cur-country-pill {
        background: #f1f5f9;
        color: #0f172a;
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        padding: 3px 8px;
        font-size: 12px;
        font-weight: 900;
        white-space: nowrap;
        flex-shrink: 0;
        cursor: pointer;
      }
      .sdp-input {
        flex: 1;
        min-width: 0;
        border: none;
        outline: none;
        background: transparent;
        font-size: 13px;
        font-weight: 700;
        color: #0f172a;
        padding: 5px 4px;
      }
      .sdp-input::placeholder {
        color: #94a3b8;
        font-weight: 600;
      }
      .sdp-dropdown-toggle {
        border: none;
        background: #f1f5f9;
        color: #475569;
        border-radius: 8px;
        padding: 5px 9px;
        font-size: 11.5px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .sdp-dropdown-toggle:hover { background: #e2e8f0; }

      /* 國家快選膠囊 */
      .sdp-quick-row {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
      }
      .sdp-quick-pill {
        border: 1px solid #cbd5e1;
        background: #ffffff;
        color: #334155;
        border-radius: 999px;
        padding: 3px 9px;
        font-size: 11.5px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
        transition: all 0.14s ease;
      }
      .sdp-quick-pill:hover {
        background: #f1f5f9;
      }
      .sdp-quick-pill.sdp-active {
        background: var(--theme-color, #e91e63);
        border-color: var(--theme-color, #e91e63);
        color: #ffffff;
      }

      /* 全球國家可捲動下拉選單 */
      .sdp-country-dropdown {
        margin-top: 6px;
        max-height: 220px;
        overflow-y: auto;
        background: #ffffff;
        border: 1.5px solid #cbd5e1;
        border-radius: 12px;
        padding: 6px;
        box-shadow: 0 10px 26px rgba(15, 23, 42, 0.12);
      }
      .sdp-region-title {
        font-size: 11px;
        font-weight: 900;
        color: #64748b;
        background: #f8fafc;
        padding: 4px 8px;
        border-radius: 7px;
        margin: 4px 0;
      }
      .sdp-region-title:first-child { margin-top: 0; }
      .sdp-country-opt {
        width: 100%;
        border: none;
        background: transparent;
        text-align: left;
        padding: 7px 9px;
        border-radius: 8px;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 13px;
        font-weight: 800;
        color: #0f172a;
      }
      .sdp-country-opt:hover { background: #f1f5f9; }
      .sdp-country-opt.sdp-selected {
        background: #eff6ff;
        color: #1d4ed8;
      }
      .sdp-country-en {
        font-size: 11px;
        font-weight: 600;
        color: #94a3b8;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      /* 城市快選與搜尋區 */
      .sdp-city-grid {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        max-height: 152px;
        overflow-y: auto;
        padding: 2px 0;
      }
      .sdp-city-chip {
        border: 1.5px solid #e2e8f0;
        background: #ffffff;
        color: #334155;
        border-radius: 10px;
        padding: 5px 10px;
        font-size: 12px;
        font-weight: 800;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        transition: all 0.14s ease;
      }
      .sdp-city-chip:hover {
        border-color: #94a3b8;
        background: #f8fafc;
      }
      .sdp-city-chip.sdp-picked {
        background: var(--theme-color, #e91e63);
        border-color: var(--theme-color, #e91e63);
        color: #ffffff;
        box-shadow: 0 3px 10px rgba(0, 0, 0, 0.12);
      }

      .sdp-city-search-row {
        display: flex;
        align-items: center;
        gap: 6px;
        background: #ffffff;
        border: 1.5px solid #cbd5e1;
        border-radius: 11px;
        padding: 4px 5px 4px 10px;
      }
      .sdp-city-search-row:focus-within {
        border-color: var(--theme-color, #e91e63);
      }
      .sdp-search-btn {
        border: none;
        background: #0f172a;
        color: #ffffff;
        border-radius: 8px;
        padding: 6px 12px;
        font-size: 12px;
        font-weight: 900;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .sdp-search-btn:hover { background: #1e293b; }

      .sdp-city-results {
        display: flex;
        flex-direction: column;
        gap: 5px;
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 11px;
        padding: 6px;
      }
      .sdp-city-hit {
        width: 100%;
        border: none;
        background: #f8fafc;
        border-radius: 8px;
        padding: 7px 10px;
        text-align: left;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 12.5px;
        font-weight: 800;
        color: #0f172a;
      }
      .sdp-city-hit:hover { background: #eff6ff; color: #1d4ed8; }
      .sdp-add-pill {
        background: var(--theme-color, #e91e63);
        color: #ffffff;
        border-radius: 999px;
        padding: 2px 8px;
        font-size: 11px;
        font-weight: 900;
        flex-shrink: 0;
      }
    `;
    document.head.appendChild(style);
  }

  // ==========================================================================
  // 6. 同步草稿至 setupData，以及儲存時寫入 tripData.destinations
  // ==========================================================================
  function syncDraftToSetupData() {
    if (!state.vm || !state.vm.setupData) return;
    const formatted = formatDestinationsText(state.draftDestinations);
    if (state.draftDestinations.length > 0) {
      state.vm.setupData.destination = formatted;
    } else if (state.touched) {
      state.vm.setupData.destination = '';
    }
  }

  function isCityAlreadySelected(countryCode, cityName) {
    return state.draftDestinations.some(
      d => d.countryCode === countryCode && d.name === cityName
    );
  }

  function togglePresetCity(countryCode, cityObj) {
    const c = COUNTRY_MAP.get(countryCode);
    if (!c || !cityObj) return;
    state.touched = true;
    const idx = state.draftDestinations.findIndex(
      d => d.countryCode === countryCode && d.name === cityObj.name
    );
    if (idx !== -1) {
      state.draftDestinations.splice(idx, 1);
    } else {
      state.draftDestinations.push({
        id: genId(),
        countryCode: c.code,
        countryName: c.name,
        flag: c.flag,
        name: cityObj.name,
        lat: cityObj.lat,
        lng: cityObj.lng
      });
    }
    syncDraftToSetupData();
    renderWidget();
  }

  function addSearchedCity(hit) {
    const c = COUNTRY_MAP.get(state.selectedCountryCode);
    if (!c || !hit || !hit.name) return;
    state.touched = true;
    const exists = state.draftDestinations.some(
      d => d.countryCode === c.code && d.name === hit.name
    );
    if (!exists) {
      state.draftDestinations.push({
        id: genId(),
        countryCode: c.code,
        countryName: c.name,
        flag: c.flag,
        name: hit.name,
        lat: typeof hit.lat === 'number' ? hit.lat : null,
        lng: typeof hit.lng === 'number' ? hit.lng : null
      });
    }
    state.cityQuery = '';
    state.citySearchResults = [];
    state.citySearchError = '';
    syncDraftToSetupData();
    renderWidget();
  }

  function commitDestinationsToTripData() {
    const vm = state.vm;
    if (!vm || !vm.tripData) return;
    const finalList = cloneList(state.draftDestinations);
    vm.tripData.destinations = finalList;
    if (finalList.length > 0) {
      vm.tripData.destination = formatDestinationsText(finalList);
    }
    // 通知氣象外掛立即更新多城市快切列與頂部天氣小膠囊
    try {
      window.dispatchEvent(new CustomEvent('smarttravel:destinations-updated', {
        detail: { destinations: finalList, destination: vm.tripData.destination }
      }));
    } catch (e) {}
  }

  // ==========================================================================
  // 7. 渲染國家下拉選單、城市搜尋結果與整個目的地選擇器
  // ==========================================================================
  function buildCountryDropdownHtml() {
    if (!state.countryDropdownOpen) return '';
    const q = state.countryQuery.trim().toLowerCase();
    const matched = q
      ? COUNTRIES.filter(c => c.searchStr.includes(q))
      : COUNTRIES;

    if (matched.length === 0) {
      return `
        <div class="sdp-country-dropdown">
          <div style="padding:10px;text-align:center;font-size:12px;font-weight:700;color:#94a3b8;">
            找不到符合「${esc(state.countryQuery)}」的國家，試試輸入中文或英文國名
          </div>
        </div>
      `;
    }

    let html = '<div class="sdp-country-dropdown">';
    REGION_META.forEach(reg => {
      const items = matched.filter(c => c.group === reg.key);
      if (items.length === 0) return;
      html += `<div class="sdp-region-title">${esc(reg.label)} (${items.length})</div>`;
      items.forEach(c => {
        const isSel = c.code === state.selectedCountryCode;
        html += `
          <button type="button" class="sdp-country-opt ${isSel ? 'sdp-selected' : ''}" data-act="pick-country" data-code="${esc(c.code)}">
            <span>${c.flag} ${esc(c.name)}</span>
            <span class="sdp-country-en">${esc(c.en)} (${esc(c.code)})</span>
          </button>
        `;
      });
    });
    html += '</div>';
    return html;
  }

  function buildCityResultsHtml() {
    const curCountry = COUNTRY_MAP.get(state.selectedCountryCode) || COUNTRIES[0];
    if (state.citySearching) {
      return `<div class="sdp-city-results"><div style="padding:6px 8px;font-size:12px;font-weight:700;color:#64748b;">⏳ 正在搜尋「${esc(curCountry.name)}」的城市座標...</div></div>`;
    }
    const q = state.cityQuery.trim();
    if (!state.citySearchError && state.citySearchResults.length === 0) return '';

    let inner = '';
    if (state.citySearchError) {
      inner += `<div style="padding:5px 8px;font-size:11.5px;font-weight:700;color:#b45309;">⚠️ ${esc(state.citySearchError)}</div>`;
    }
    state.citySearchResults.forEach((hit, i) => {
      const picked = isCityAlreadySelected(curCountry.code, hit.name);
      inner += `
        <button type="button" class="sdp-city-hit" data-act="pick-city-hit" data-hit-idx="${i}">
          <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
            📍 ${esc(hit.name)} <span style="font-size:11px;font-weight:600;color:#64748b;">${esc(hit.admin || '')}</span>
          </span>
          <span class="sdp-add-pill" style="${picked ? 'background:#10b981;' : ''}">${picked ? '✓ 已選' : '＋ 加入'}</span>
        </button>
      `;
    });
    if (q) {
      inner += `
        <button type="button" class="sdp-city-hit" data-act="add-custom-city" style="background:#fffbeb;color:#92400e;">
          <span>✍️ 直接以「${esc(q)}」加入（${esc(curCountry.name)}）</span>
          <span class="sdp-add-pill" style="background:#d97706;">＋ 加入</span>
        </button>
      `;
    }
    return `<div class="sdp-city-results">${inner}</div>`;
  }

  function renderWidget() {
    if (!state.widgetEl) return;
    const curCountry = COUNTRY_MAP.get(state.selectedCountryCode) || COUNTRIES[0];
    const presetCities = COUNTRY_CITIES[curCountry.code] || [];
    const formattedText = formatDestinationsText(state.draftDestinations);

    // 已選目的地預覽區
    const selectedHtml = state.draftDestinations.length > 0
      ? `
        <div class="sdp-selected-card">
          <div class="sdp-label">
            <span>📍 已選目的地 (${state.draftDestinations.length})</span>
            <span class="sdp-label-hint">🌤️ 將自動同步至氣象多城市快切列</span>
          </div>
          <div class="sdp-selected-chips">
            ${state.draftDestinations.map((d, idx) => `
              <span class="sdp-sel-chip ${idx === 0 ? 'sdp-primary' : ''}">
                <span>${esc(d.flag || '📍')}</span>
                <span>${esc(d.name)}</span>
                ${idx === 0
                  ? `<span class="sdp-primary-tag">★主站</span>`
                  : `<button type="button" class="sdp-chip-star-btn" data-act="set-primary" data-idx="${idx}" title="設為主要目的地（頂部優先顯示此城天氣）">設為主站</button>`
                }
                <button type="button" class="sdp-chip-del" data-act="remove-dest" data-idx="${idx}" title="移除此目的地">✕</button>
              </span>
            `).join('')}
          </div>
          <div class="sdp-preview-line">
            <span>行程顯示：<strong style="color:#0f172a;">${esc(formattedText)}</strong></span>
          </div>
        </div>
      `
      : '';

    // 該國熱門城市膠囊
    const cityChipsHtml = presetCities.length > 0
      ? `
        <div class="sdp-city-grid">
          ${presetCities.map((c, idx) => {
            const picked = isCityAlreadySelected(curCountry.code, c.name);
            return `
              <button type="button" class="sdp-city-chip ${picked ? 'sdp-picked' : ''}" data-act="toggle-preset-city" data-city-idx="${idx}">
                <span>${picked ? '✓' : '＋'}</span><span>${esc(c.name)}</span>
              </button>
            `;
          }).join('')}
        </div>
      `
      : `<div style="font-size:11.5px;font-weight:700;color:#64748b;">可在下方直接輸入「${esc(curCountry.name)}」的城市或景點名稱搜尋加入（支援中／英文）</div>`;

    state.widgetEl.innerHTML = `
      ${selectedHtml}

      <!-- 步驟 1：選擇國家（全球 195+ 國家即時搜尋） -->
      <div class="sdp-box">
        <div class="sdp-label">
          <span><span class="theme-text mr-1">*</span>🌍 選擇國家（支援跨國複選）</span>
          <span class="sdp-label-hint">全球 ${COUNTRIES.length} 國</span>
        </div>

        <div class="sdp-quick-row">
          ${QUICK_COUNTRY_CODES.map(code => {
            const c = COUNTRY_MAP.get(code);
            if (!c) return '';
            const active = c.code === curCountry.code;
            return `
              <button type="button" class="sdp-quick-pill ${active ? 'sdp-active' : ''}" data-act="pick-country" data-code="${esc(c.code)}">
                ${c.flag} ${esc(c.name)}
              </button>
            `;
          }).join('')}
        </div>

        <div class="sdp-country-bar">
          <div class="sdp-country-input-wrap">
            <button type="button" class="sdp-cur-country-pill" data-act="toggle-country-dd" title="展開全球國家清單">
              ${curCountry.flag} ${esc(curCountry.name)}
            </button>
            <input type="text" id="sdp-country-search" class="sdp-input"
                   value="${esc(state.countryQuery)}"
                   placeholder="打字搜尋全球國家 (如：瑞士、泰國、JP...)" autocomplete="off" />
            <button type="button" class="sdp-dropdown-toggle" data-act="toggle-country-dd">
              ${state.countryDropdownOpen ? '收合 ▲' : '全部國家 ▼'}
            </button>
          </div>
          <div id="sdp-country-dd-host">${buildCountryDropdownHtml()}</div>
        </div>
      </div>

      <!-- 步驟 2：選擇該國城市 / 自由搜尋新增多個目的地 -->
      <div class="sdp-box">
        <div class="sdp-label">
          <span>🏙️ 選擇「${curCountry.flag} ${esc(curCountry.name)}」目的地（可複選多個）</span>
          <span class="sdp-label-hint">點一下即加入／取消</span>
        </div>

        ${cityChipsHtml}

        <div class="sdp-city-search-row">
          <input type="text" id="sdp-city-search" class="sdp-input"
                 value="${esc(state.cityQuery)}"
                 placeholder="找不到城鎮？輸入「${esc(curCountry.name)}」其他城市或景點按搜尋..." autocomplete="off" />
          <button type="button" class="sdp-search-btn" data-act="run-city-search">🔍 搜尋</button>
        </div>

        <div id="sdp-city-results-host">${buildCityResultsHtml()}</div>
      </div>
    `;
  }

  // ==========================================================================
  // 8. 互動事件委派（不破壞中文輸入法組字）
  // ==========================================================================
  async function executeCitySearch() {
    const q = state.cityQuery.trim();
    if (!q) return;
    state.citySearching = true;
    state.citySearchError = '';
    state.citySearchResults = [];
    const host = document.getElementById('sdp-city-results-host');
    if (host) host.innerHTML = buildCityResultsHtml();

    const hits = await searchCitiesInCountry(q, state.selectedCountryCode);
    state.citySearching = false;
    if (hits.length === 0) {
      state.citySearchError = `找不到「${q}」的標準地理座標，可直接點下方以文字加入`;
    } else {
      state.citySearchResults = hits;
    }
    const hostAfter = document.getElementById('sdp-city-results-host');
    if (hostAfter) hostAfter.innerHTML = buildCityResultsHtml();
  }

  function handleWidgetInput(e) {
    const target = e.target;
    if (!target) return;

    if (target.id === 'sdp-country-search') {
      state.countryQuery = target.value;
      state.countryDropdownOpen = true;
      const ddHost = document.getElementById('sdp-country-dd-host');
      if (ddHost) ddHost.innerHTML = buildCountryDropdownHtml();
    } else if (target.id === 'sdp-city-search') {
      state.cityQuery = target.value;
    }
  }

  function handleWidgetFocusIn(e) {
    if (e.target && e.target.id === 'sdp-country-search' && !state.countryDropdownOpen) {
      state.countryDropdownOpen = true;
      const ddHost = document.getElementById('sdp-country-dd-host');
      if (ddHost) ddHost.innerHTML = buildCountryDropdownHtml();
    }
  }

  function handleWidgetKeydown(e) {
    if (e.key === 'Enter' && !e.isComposing) {
      if (e.target && e.target.id === 'sdp-city-search') {
        e.preventDefault();
        executeCitySearch();
      } else if (e.target && e.target.id === 'sdp-country-search') {
        e.preventDefault();
        const q = state.countryQuery.trim().toLowerCase();
        const firstHit = COUNTRIES.find(c => c.searchStr.includes(q));
        if (firstHit) {
          state.selectedCountryCode = firstHit.code;
          state.countryQuery = '';
          state.countryDropdownOpen = false;
          state.citySearchResults = [];
          state.citySearchError = '';
          renderWidget();
        }
      }
    }
  }

  function handleWidgetClick(e) {
    const el = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
    if (!el) return;
    const act = el.getAttribute('data-act');

    if (act === 'toggle-country-dd') {
      state.countryDropdownOpen = !state.countryDropdownOpen;
      const ddHost = document.getElementById('sdp-country-dd-host');
      if (ddHost) ddHost.innerHTML = buildCountryDropdownHtml();
      const toggleBtn = state.widgetEl?.querySelector('.sdp-dropdown-toggle');
      if (toggleBtn) toggleBtn.textContent = state.countryDropdownOpen ? '收合 ▲' : '全部國家 ▼';
    } else if (act === 'pick-country') {
      const code = el.getAttribute('data-code');
      if (code && COUNTRY_MAP.has(code)) {
        state.selectedCountryCode = code;
        state.countryQuery = '';
        state.countryDropdownOpen = false;
        state.cityQuery = '';
        state.citySearchResults = [];
        state.citySearchError = '';
        renderWidget();
      }
    } else if (act === 'toggle-preset-city') {
      const idx = Number(el.getAttribute('data-city-idx'));
      const list = COUNTRY_CITIES[state.selectedCountryCode] || [];
      if (list[idx]) togglePresetCity(state.selectedCountryCode, list[idx]);
    } else if (act === 'run-city-search') {
      executeCitySearch();
    } else if (act === 'pick-city-hit') {
      const idx = Number(el.getAttribute('data-hit-idx'));
      const hit = state.citySearchResults[idx];
      if (hit) addSearchedCity(hit);
    } else if (act === 'add-custom-city') {
      const q = state.cityQuery.trim();
      if (q) addSearchedCity({ name: q, lat: null, lng: null });
    } else if (act === 'remove-dest') {
      const idx = Number(el.getAttribute('data-idx'));
      if (!isNaN(idx) && state.draftDestinations[idx]) {
        state.touched = true;
        state.draftDestinations.splice(idx, 1);
        syncDraftToSetupData();
        renderWidget();
      }
    } else if (act === 'set-primary') {
      const idx = Number(el.getAttribute('data-idx'));
      if (!isNaN(idx) && idx > 0 && state.draftDestinations[idx]) {
        state.touched = true;
        const picked = state.draftDestinations.splice(idx, 1)[0];
        state.draftDestinations.unshift(picked);
        syncDraftToSetupData();
        renderWidget();
      }
    }
  }

  // ==========================================================================
  // 9. 掛載與卸載至原生【行程設定】視窗（零閃爍、不改動 index.html）
  // ==========================================================================
  function initDraftFromCurrentTrip() {
    const vm = state.vm;
    state.touched = false;
    state.countryDropdownOpen = false;
    state.countryQuery = '';
    state.cityQuery = '';
    state.citySearching = false;
    state.citySearchResults = [];
    state.citySearchError = '';

    const savedList = vm?.tripData?.destinations;
    if (Array.isArray(savedList) && savedList.length > 0) {
      state.draftDestinations = cloneList(savedList);
      state.selectedCountryCode = savedList[0]?.countryCode || 'JP';
      return;
    }

    // 向下相容舊行程：自動從 setupData.destination 解析國家與城市
    const rawDest = String(vm?.setupData?.destination || vm?.tripData?.destination || '').trim();
    if (rawDest) {
      const parsed = parseLegacyDestination(rawDest);
      state.selectedCountryCode = parsed.countryCode || 'JP';
      state.draftDestinations = parsed.destinations;
    } else {
      state.selectedCountryCode = 'JP';
      state.draftDestinations = [];
    }
  }

  function mountSetupWidget(retryCount = 0) {
    const vm = state.vm;
    if (!vm || !vm.isSetup || !vm.isEditor) {
      unmountSetupWidget();
      return;
    }

    const destInput = document.querySelector('#app input[placeholder="如：日本東京"]');
    const destRowEl = destInput ? destInput.parentElement : null;
    if (!destRowEl || !destRowEl.parentElement) {
      if (retryCount < 15) {
        requestAnimationFrame(() => mountSetupWidget(retryCount + 1));
      }
      return;
    }

    // 隱藏原生單格目的地輸入框
    state.nativeDestRowEl = destRowEl;
    destRowEl.setAttribute('data-sdp-hidden', '1');

    let widget = document.getElementById('sdp-setup-widget');
    if (!widget) {
      widget = document.createElement('div');
      widget.id = 'sdp-setup-widget';
      widget.addEventListener('click', handleWidgetClick);
      widget.addEventListener('input', handleWidgetInput);
      widget.addEventListener('focusin', handleWidgetFocusIn);
      widget.addEventListener('keydown', handleWidgetKeydown);
      destRowEl.parentElement.insertBefore(widget, destRowEl);
    }
    state.widgetEl = widget;
    state.mounted = true;
    renderWidget();
  }

  function unmountSetupWidget() {
    if (state.nativeDestRowEl && state.nativeDestRowEl.isConnected) {
      try { state.nativeDestRowEl.removeAttribute('data-sdp-hidden'); } catch (e) {}
    }
    state.nativeDestRowEl = null;
    const old = document.getElementById('sdp-setup-widget');
    if (old) old.remove();
    state.widgetEl = null;
    state.mounted = false;
  }

  // ==========================================================================
  // 10. 安全啟動器：掛載 Vue 3 監聽與「儲存設定」攔截器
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
      if (p && 'tripData' in p && 'setupData' in p && 'isSetup' in p) return p;
    }
    return null;
  }

  function attachToVue(vm) {
    state.vm = vm;
    injectStyles();

    // 捕獲階段監聽「儲存設定」按鈕點擊，標記本次關閉屬於正式儲存
    document.addEventListener('click', (e) => {
      if (!state.vm || !state.vm.isSetup || !state.vm.isEditor) return;
      const btn = e.target && e.target.closest ? e.target.closest('#app button') : null;
      if (!btn) return;
      if ((btn.textContent || '').trim() === '儲存設定') {
        syncDraftToSetupData();
        state.savingFromSetup = true;
        if (state.saveResetTimer) clearTimeout(state.saveResetTimer);
        state.saveResetTimer = setTimeout(() => {
          // 若因未填名稱或日期被驗證擋下而未關閉，自動清除標記
          if (state.vm && state.vm.isSetup) {
            state.savingFromSetup = false;
          }
        }, 200);
      }
    }, true);

    if (typeof vm.$watch === 'function') {
      vm.$watch(
        () => Boolean(vm.isSetup && vm.isEditor),
        (open, prevOpen) => {
          if (open) {
            state.savingFromSetup = false;
            initDraftFromCurrentTrip();
            mountSetupWidget(0);
          } else {
            if (prevOpen && state.savingFromSetup) {
              state.savingFromSetup = false;
              commitDestinationsToTripData();
            }
            unmountSetupWidget();
          }
        },
        { immediate: true, flush: 'post' }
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
