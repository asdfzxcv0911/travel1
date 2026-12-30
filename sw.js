/**
 * ============================================================================
 * 智慧旅遊計畫 - PWA 離線快取引擎 (sw.js)
 * 放置位置：請直接放在專案最外層根目錄（與 index.html、manifest.json 同一層）
 * 核心策略：
 *   1. 📄 頁面與所有外掛 JS（Network-First 網路優先 ＋ 4.5 秒逾時保護）：
 *      有網路時永遠抓 GitHub 最新版（絕不卡舊版）；飛航模式或斷網時自動秒切離線快取！
 *   2. 📚 外部框架與字型 CDN（Vue / Tailwind / Firebase SDK / PDF.js / 字型）：
 *      採 Stale-While-Revalidate，開啟瞬間秒載並在背景靜默更新，斷網不白屏。
 *   3. 🖼️ 景點照片 / 票夾 QR / 4K 路線圖（ImgBB 等跨網域圖片）：
 *      看過自動存進離線圖庫（自動控管上限 120 張不佔爆手機空間），離線依然清晰可放大！
 *   4. ☁️ 雲端資料庫與上傳 API（Firebase Firestore / Auth / ImgBB 上傳 / 天氣匯率）：
 *      全程直連不干擾，確保雲端同步與即時共編 100% 正常不卡住。
 * ============================================================================
 */

const CACHE_VERSION = 'v1';
const SHELL_CACHE = `smart-travel-shell-${CACHE_VERSION}`;
const MEDIA_CACHE = `smart-travel-media-${CACHE_VERSION}`;
const MAX_MEDIA_ENTRIES = 120;
const NETWORK_TIMEOUT_MS = 4500;

// 基礎預先快取清單（皆採相對路徑，100% 相容 GitHub Pages 子目錄網址）
const CORE_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json'
];

// 必須全程直連、絕不攔截快取的即時 API 與雲端資料庫網域
const BYPASS_HOST_PATTERNS = [
  'firestore.googleapis.com',
  'firebase.googleapis.com',
  'firebaseio.com',
  'firebasedatabase.app',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'api.imgbb.com',
  'api.open-meteo.com',
  'geocoding-api.open-meteo.com',
  'open.er-api.com',
  'exchangerate'
];

// 允許離線快取的靜態前端 CDN（框架、樣式、Firebase 靜態 SDK、PDF.js、字型）
const STATIC_CDN_HOSTS = [
  'cdn.tailwindcss.com',
  'unpkg.com',
  'cdn.jsdelivr.net',
  'cdnjs.cloudflare.com',
  'www.gstatic.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com'
];

// ============================================================================
// 1. 安裝階段：安全預存核心檔案（單檔失敗不影響整體啟用）
// ============================================================================
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) =>
      Promise.allSettled(
        CORE_SHELL_ASSETS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => null)
        )
      )
    ).then(() => self.skipWaiting())
  );
});

// ============================================================================
// 2. 啟用階段：自動清理過期舊快取並立即接管所有開啟中的分頁
// ============================================================================
self.addEventListener('activate', (event) => {
  const validCaches = new Set([SHELL_CACHE, MEDIA_CACHE]);
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => (validCaches.has(key) ? null : caches.delete(key)))
        )
      )
      .then(() => self.clients.claim())
  );
});

// ============================================================================
// 3. 輔助工具：網路逾時保護、圖片判斷與離線圖庫容量控管
// ============================================================================
function fetchWithTimeout(request, timeoutMs = NETWORK_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => {
      if (controller) {
        try { controller.abort(); } catch (e) {}
      }
      reject(new Error('SW_FETCH_TIMEOUT'));
    }, timeoutMs);

    const opts = controller ? { signal: controller.signal } : undefined;
    fetch(request, opts)
      .then((response) => {
        clearTimeout(timer);
        resolve(response);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

function shouldBypass(url) {
  const host = url.hostname.toLowerCase();
  return BYPASS_HOST_PATTERNS.some((pattern) => host.includes(pattern));
}

function isStaticCdn(url) {
  const host = url.hostname.toLowerCase();
  if (host === 'www.gstatic.com') {
    // 僅快取 Firebase 靜態 JS SDK，不攔截其他動態資源
    return url.pathname.includes('/firebasejs/');
  }
  return STATIC_CDN_HOSTS.some((h) => host === h || host.endsWith('.' + h));
}

function isImageRequest(request, url) {
  if (request.destination === 'image') return true;
  if (url.hostname.toLowerCase().includes('ibb.co')) return true;
  return /\.(png|jpe?g|webp|gif|svg|ico|avif)(\?|$)/i.test(url.pathname);
}

function isCacheableResponse(response, allowOpaque = false) {
  if (!response) return false;
  if (response.type === 'opaque') return Boolean(allowOpaque);
  return response.ok && response.status === 200;
}

async function trimMediaCache() {
  try {
    const cache = await caches.open(MEDIA_CACHE);
    const keys = await cache.keys();
    if (keys.length <= MAX_MEDIA_ENTRIES) return;
    const removeCount = keys.length - MAX_MEDIA_ENTRIES;
    for (let i = 0; i < removeCount; i++) {
      await cache.delete(keys[i]);
    }
  } catch (e) {}
}

// ============================================================================
// 4. 快取策略實作
// ============================================================================

/**
 * 策略 A：頁面導覽（HTML，含 ?trip=xxx 分享網址）
 * 網路優先 ➔ 逾時或斷網時回傳快取頁面，最後保底回傳 ./index.html
 */
async function handleNavigationRequest(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const networkRes = await fetchWithTimeout(request, NETWORK_TIMEOUT_MS);
    if (isCacheableResponse(networkRes, false)) {
      cache.put(request, networkRes.clone()).catch(() => null);
      cache.put('./index.html', networkRes.clone()).catch(() => null);
    }
    return networkRes;
  } catch (err) {
    const exactMatch = await cache.match(request);
    if (exactMatch) return exactMatch;
    const indexMatch = await cache.match('./index.html');
    if (indexMatch) return indexMatch;
    const rootMatch = await cache.match('./');
    if (rootMatch) return rootMatch;
    throw err;
  }
}

/**
 * 策略 B：同網域外掛 JS / CSS / Manifest
 * 網路優先 ➔ 斷網時自動容錯比對（含 ignoreSearch 防版本尾碼 ?v= 差異）
 */
async function handleSameOriginAsset(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const networkRes = await fetchWithTimeout(request, NETWORK_TIMEOUT_MS);
    if (isCacheableResponse(networkRes, false)) {
      cache.put(request, networkRes.clone()).catch(() => null);
    }
    return networkRes;
  } catch (err) {
    const exact = await cache.match(request);
    if (exact) return exact;
    const fallback = await cache.match(request, { ignoreSearch: true });
    if (fallback) return fallback;
    throw err;
  }
}

/**
 * 策略 C：外部前端 CDN（Vue / Tailwind / Firebase SDK / PDF.js / Google Fonts）
 * 快取秒開 ＋ 背景靜默更新
 */
async function handleStaticCdnRequest(request) {
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match(request);

  const networkPromise = fetch(request)
    .then((res) => {
      if (isCacheableResponse(res, true)) {
        cache.put(request, res.clone()).catch(() => null);
      }
      return res;
    })
    .catch(() => null);

  if (cached) return cached;
  const fresh = await networkPromise;
  if (fresh) return fresh;
  return new Response('', { status: 504, statusText: 'Offline CDN Unavailable' });
}

/**
 * 策略 D：圖片資源（ImgBB 票夾 QR / 4K 路線圖 / 景點照片 / 桌面圖示）
 * 快取優先（支援跨網域 opaque 回應），看過一次即可飛航模式離線檢視
 */
async function handleImageRequest(request) {
  const cache = await caches.open(MEDIA_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;

  try {
    const networkRes = await fetch(request);
    if (isCacheableResponse(networkRes, true)) {
      await cache.put(request, networkRes.clone());
      trimMediaCache();
    }
    return networkRes;
  } catch (err) {
    return new Response('', { status: 504, statusText: 'Offline Image Unavailable' });
  }
}

// ============================================================================
// 5. 核心請求攔截分流器
// ============================================================================
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (!request || request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch (e) {
    return;
  }

  // 只處理 http / https，略過 chrome-extension / data / blob 等協定
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // 雲端資料庫與即時 API 全程直連放行
  if (shouldBypass(url)) return;

  // 1. 網頁主頁與分享網址導覽
  if (request.mode === 'navigate') {
    event.respondWith(handleNavigationRequest(request));
    return;
  }

  // 2. 圖片（ImgBB 路線圖 / QR / 景點照 / App 圖示）
  if (isImageRequest(request, url)) {
    event.respondWith(handleImageRequest(request));
    return;
  }

  // 3. 同網域外掛 JS、JSON、CSS
  if (url.origin === self.location.origin) {
    event.respondWith(handleSameOriginAsset(request));
    return;
  }

  // 4. 外部靜態框架與字型 CDN
  if (isStaticCdn(url)) {
    event.respondWith(handleStaticCdnRequest(request));
  }
});

// ============================================================================
// 6. 支援頁面主動通知更新或預存圖片清單
// ============================================================================
self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (data.type === 'PRECACHE_IMAGES' && Array.isArray(data.urls)) {
    event.waitUntil(
      caches.open(MEDIA_CACHE).then(async (cache) => {
        for (const imgUrl of data.urls) {
          if (!imgUrl || typeof imgUrl !== 'string') continue;
          try {
            const exists = await cache.match(imgUrl);
            if (!exists) {
              const res = await fetch(imgUrl, { mode: 'no-cors' });
              if (isCacheableResponse(res, true)) {
                await cache.put(imgUrl, res);
              }
            }
          } catch (e) {}
        }
        await trimMediaCache();
      })
    );
  }
});
