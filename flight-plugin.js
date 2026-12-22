// ... existing code ...
 *   3. 📊 頂部 Flighty 風格全航程飛行總覽儀表板（彈性開關、預設隱藏以保持版面清爽）
 *   4. 🔐 獨立「機票訂單編號」隱私收納匣（僅主編者可見、彈性開關預設隱藏、自動合併與遮蔽）
// ... existing code ...
  // ==========================================================================
  // 1. 外掛獨立狀態管理（偏好設定獨立存放於 localStorage，不更動雲端資料庫結構）
  // ==========================================================================
  const PREF_KEY = 'smarttravel_flight_prefs_v1';

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(PREF_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          showOverview: Boolean(parsed.showOverview),
          showOrderVault: Boolean(parsed.showOrderVault),
          maskOrderNo: Boolean(parsed.maskOrderNo)
        };
      }
    } catch (e) {}
    return {
      showOverview: false,   // 航程總覽預設關閉，保持清爽
      showOrderVault: false, // 訂單編號收納匣預設關閉，彈性展開
      maskOrderNo: false     // 訂單編號隱私遮蔽開關
    };
  }

  function savePrefs() {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify({
        showOverview: state.showOverview,
        showOrderVault: state.showOrderVault,
        maskOrderNo: state.maskOrderNo
      }));
    } catch (e) {}
  }

  const savedPrefs = loadPrefs();

  const state = {
    vm: null,
    proMode: true,                     // 編輯模式下的暫時檢視切換（預覽/分享一律強制為 true）
    showOverview: savedPrefs.showOverview,
    showOrderVault: savedPrefs.showOrderVault,
    maskOrderNo: savedPrefs.maskOrderNo,
    settingsOpen: false,               // 編輯模式右上角「⚙️ 顯示設定」展開狀態
    modalFlightIdx: null,              // 全螢幕登機證檢視索引 (null 表示關閉)
    renderTimer: null,
    toastTimer: null,
    bodyPrevOverflow: '',
    htmlPrevOverflow: '',
    nativeViewEl: null
  };

  let overlayRootEl = null;
// ... existing code ...
      .sfp-toast.sfp-show {
        opacity: 1;
        transform: translateX(-50%) translateY(0);
      }

      /* 頂部精巧響應式排版與彈性開關面板 */
      .sfp-desktop-only { display: none; }
      .sfp-mobile-only { display: inline; }
      @media (min-width: 520px) {
        .sfp-desktop-only { display: inline; }
        .sfp-mobile-only { display: none; }
      }
      .sfp-topbar {
        gap: 8px;
      }
      .sfp-title {
        font-size: 18px;
      }
      @media (min-width: 520px) {
        .sfp-title { font-size: 20px; }
      }
      .sfp-opt-btn {
        height: 32px;
        border: 1.5px solid #cbd5e1;
        background: #ffffff;
        color: #334155;
        border-radius: 11px;
        padding: 0 9px;
        font-size: 12px;
        font-weight: 800;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        white-space: nowrap;
        box-shadow: 0 2px 6px rgba(15, 23, 42, 0.05);
        transition: all 0.15s ease;
      }
      .sfp-opt-btn:hover { background: #f1f5f9; }
      .sfp-opt-btn.sfp-opt-on {
        background: #0f172a;
        border-color: #0f172a;
        color: #ffffff;
      }
      .sfp-add-btn {
        height: 32px;
        padding: 0 11px;
        font-size: 12px;
        border-radius: 11px;
      }

      /* 編輯者專屬彈性開關設定面板 */
      .sfp-settings-panel {
        background: #ffffff;
        border: 1.5px solid #e2e8f0;
        border-radius: 16px;
        padding: 12px 14px;
        margin-bottom: 14px;
        box-shadow: 0 6px 20px rgba(15, 23, 42, 0.06);
        display: flex;
        flex-direction: column;
        gap: 6px;
        animation: sfpPop 0.16s ease-out;
      }
      .sfp-settings-title {
        font-size: 11px;
        font-weight: 900;
        color: #64748b;
        letter-spacing: 0.4px;
        margin-bottom: 2px;
      }
      .sfp-switch-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 7px 6px;
        border-radius: 10px;
        cursor: pointer;
        user-select: none;
        transition: background 0.14s ease;
      }
      .sfp-switch-row:hover { background: #f8fafc; }
      .sfp-switch-label {
        font-size: 13px;
        font-weight: 800;
        color: #1e293b;
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
      }
      .sfp-switch-hint {
        font-size: 10.5px;
        font-weight: 700;
        color: #94a3b8;
        white-space: nowrap;
      }
      .sfp-switch-pill {
        width: 38px;
        height: 22px;
        border-radius: 999px;
        background: #cbd5e1;
        position: relative;
        flex-shrink: 0;
        transition: background 0.18s ease;
      }
      .sfp-switch-pill::after {
        content: "";
        position: absolute;
        top: 3px;
        left: 3px;
        width: 16px;
        height: 16px;
        border-radius: 999px;
        background: #ffffff;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
        transition: transform 0.18s ease;
      }
      .sfp-switch-pill.sfp-on {
        background: #2563eb;
      }
      .sfp-switch-pill.sfp-on::after {
        transform: translateX(16px);
      }
      .sfp-settings-foot {
        border-top: 1px dashed #e2e8f0;
        margin-top: 4px;
        padding-top: 8px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .sfp-settings-note {
        font-size: 10.5px;
        font-weight: 700;
        color: #94a3b8;
      }
      .sfp-raw-link {
        border: none;
        background: transparent;
        color: #64748b;
        font-size: 11px;
        font-weight: 800;
        cursor: pointer;
        padding: 3px 6px;
        border-radius: 7px;
        white-space: nowrap;
        text-decoration: underline;
      }
      .sfp-raw-link:hover { color: #0f172a; background: #f1f5f9; }
      .sfp-vault-head { cursor: default; }

      @media print {
        #sfp-inline-stage, #sfp-overlay-root { display: none !important; }
      }
    `;
// ... existing code ...
    const flights = Array.isArray(vm.tripData?.flights) ? vm.tripData.flights : [];
    const hasUnlocked = Boolean(vm.isEditor && flights.some(f => !f.isLocked));

    // 預覽模式與朋友分享連結：強制只顯示精美登機證，徹底隱藏原始版面
    const effectiveProMode = vm.isEditor ? state.proMode : true;

    // 狀態 A：僅限「編輯者」於編輯模式手動切換檢視原始卡片
    if (vm.isEditor && !effectiveProMode) {
      nativeViewEl.removeAttribute('data-sfp-hidden');
      stage.innerHTML = `
        <div class="sfp-mode-banner">
          <div class="sfp-mode-banner-text">
            📋 目前暫時顯示原始卡片版面（預覽與分享連結只會呈現精美登機證）
          </div>
          <button type="button" class="sfp-mode-banner-btn" data-act="mode-pro">✨ 返回登機證</button>
        </div>
      `;
      return;
    }

    // 狀態 B：有航班處於解鎖編輯中 -> 保留原生 Vue 表單 100% 正常運作，上方掛上快速返回條
    if (hasUnlocked) {
      nativeViewEl.removeAttribute('data-sfp-hidden');
      stage.innerHTML = `
        <div class="sfp-mode-banner">
          <div class="sfp-mode-banner-text">
            ✏️ 目前有航班正在編輯中，編輯完成後點擊卡片右上角 💾 即可回到登機證介面
          </div>
          <button type="button" class="sfp-mode-banner-btn" data-act="lock-all">💾 全部完成並看登機證</button>
        </div>
      `;
      return;
    }

    // 狀態 C：專業登機證視圖（隱藏原生重複列表）
    nativeViewEl.setAttribute('data-sfp-hidden', '1');

    const summary = computeFlightSummary(flights, vm.tripData?.startDate);
    const orderGroups = vm.isOwner ? collectOrderGroups(flights) : [];

    // 編輯者彈性顯示設定面板（控制航程總覽與訂單編號開關）
    const settingsPanelHtml = (vm.isEditor && state.settingsOpen)
      ? `
        <div class="sfp-settings-panel">
          <div class="sfp-settings-title">⚙️ 航班版面顯示開關（自動記住偏好）</div>
          <div class="sfp-switch-row" data-act="toggle-overview">
            <span class="sfp-switch-label">📊 顯示「航程總覽」看板</span>
            <span class="sfp-switch-pill ${state.showOverview ? 'sfp-on' : ''}"></span>
          </div>
          ${vm.isOwner ? `
            <div class="sfp-switch-row" data-act="toggle-vault-show">
              <span class="sfp-switch-label">
                <span>🔐 顯示「機票訂單編號」</span>
                ${orderGroups.length === 0 ? '<span class="sfp-switch-hint">(尚未填寫)</span>' : `<span class="sfp-switch-hint">(${orderGroups.length} 筆)</span>`}
              </span>
              <span class="sfp-switch-pill ${state.showOrderVault ? 'sfp-on' : ''}"></span>
            </div>
          ` : ''}
          <div class="sfp-settings-foot">
            <span class="sfp-settings-note">預覽與分享連結僅保留精美登機證</span>
            <button type="button" class="sfp-raw-link" data-act="mode-raw">檢視原始卡片</button>
          </div>
        </div>
      `
      : '';

    // 1. Flighty 全航程總覽儀表板（受彈性開關控制，預設隱藏）
    const dashHtml = (state.showOverview && flights.length > 0)
      ? `
        <div class="sfp-dash">
          <div class="sfp-dash-top">
            <span class="sfp-dash-label">FLIGHT OVERVIEW · 航程總覽</span>
            <span class="sfp-dash-count">共 ${flights.length} 航段</span>
          </div>
          ${summary.routeChain.length > 0 ? `
            <div class="sfp-chain-row">
              ${summary.routeChain.map((code, idx) => `
                <span class="sfp-chain-code">${esc(code)}</span>
                ${idx < summary.routeChain.length - 1 ? '<span class="sfp-chain-arrow">➔</span>' : ''}
              `).join('')}
            </div>
          ` : ''}
          <div class="sfp-countdown sfp-cd-${summary.countdown.type}">
            ${esc(summary.countdown.text)}
          </div>
        </div>
      `
      : '';

    // 2. 獨立「機票訂單編號」隱私收納匣（僅主編者可見、受彈性開關控制，預設隱藏）
    const orderVaultHtml = (vm.isOwner && state.showOrderVault && orderGroups.length > 0)
      ? `
        <div class="sfp-order-vault">
          <div class="sfp-vault-head">
            <div class="sfp-vault-title">
              <span>🔐 機票訂單編號</span>
              <span class="sfp-vault-badge">僅主編者可見 · ${orderGroups.length} 筆</span>
            </div>
            <div class="sfp-vault-controls">
              <button type="button" class="sfp-vault-mask-btn" data-act="toggle-mask">
                ${state.maskOrderNo ? '👁️ 顯示' : '🙈 遮蔽'}
              </button>
              <button type="button" class="sfp-vault-mask-btn" data-act="toggle-vault-show" title="隱藏訂單編號">
                ✕ 隱藏
              </button>
            </div>
          </div>
          <div class="sfp-vault-body">
            ${orderGroups.map(g => `
              <div class="sfp-order-row">
                <div class="sfp-order-info">
                  <div class="sfp-order-segs">${esc(g.segments.join(' ＋ '))}${g.airline ? ` · ${esc(g.airline)}` : ''}</div>
                  <div class="sfp-order-code">${esc(state.maskOrderNo ? maskCode(g.orderNo) : g.orderNo)}</div>
                </div>
                <button type="button" class="sfp-copy-mini" data-act="copy" data-text="${esc(g.orderNo)}" data-label="機票訂單編號">📋 複製</button>
              </div>
            `).join('')}
          </div>
        </div>
      `
      : '';

    // 3. 登機證列表或空狀態
    const cardsHtml = flights.length === 0
      ? `
        <div class="sfp-empty">
          <div style="font-size:38px;margin-bottom:8px;">✈️</div>
          <div style="font-size:14px;font-weight:800;color:#64748b;margin-bottom:14px;">尚未新增任何航班資訊</div>
          ${vm.isEditor ? `<button type="button" class="sfp-add-btn" data-act="add-flight">＋ 新增第一筆航班</button>` : ''}
        </div>
      `
      : `<div class="sfp-pass-list">${flights.map((f, idx) => renderBoardingPassCard(f, idx, false)).join('')}</div>`;

    // 頂部精簡按鈕（親友檢視時完全乾淨無任何多餘按鈕）
    const ownerVaultBtnHtml = (vm.isOwner && orderGroups.length > 0)
      ? `<button type="button" class="sfp-opt-btn ${state.showOrderVault ? 'sfp-opt-on' : ''}" data-act="toggle-vault-show" title="展開或隱藏機票訂單編號">
          <span>🔐</span><span class="sfp-desktop-only">${state.showOrderVault ? '隱藏訂單' : '訂單編號'}</span><span class="sfp-mobile-only">單號</span>
         </button>`
      : '';

    const editorSettingBtnHtml = vm.isEditor
      ? `<button type="button" class="sfp-opt-btn ${state.settingsOpen ? 'sfp-opt-on' : ''}" data-act="toggle-settings" title="版面顯示開關">
          <span>⚙️</span><span class="sfp-desktop-only">顯示</span>
         </button>`
      : '';

    const addFlightBtnHtml = vm.isEditor
      ? `<button type="button" class="sfp-add-btn" data-act="add-flight">
          <span>＋</span><span class="sfp-desktop-only">新增航班</span><span class="sfp-mobile-only">新增</span>
         </button>`
      : '';

    const topActionsHtml = (ownerVaultBtnHtml || editorSettingBtnHtml || addFlightBtnHtml)
      ? `<div class="sfp-top-actions">${ownerVaultBtnHtml}${editorSettingBtnHtml}${addFlightBtnHtml}</div>`
      : '';

    stage.innerHTML = `
      <div class="sfp-topbar">
        <h2 class="sfp-title">✈️ 航班登機證</h2>
        ${topActionsHtml}
      </div>
      ${settingsPanelHtml}
      ${dashHtml}
      ${orderVaultHtml}
      ${cardsHtml}
    `;
  }
// ... existing code ...
    if (act === 'mode-pro') {
      state.proMode = true;
      state.settingsOpen = false;
      renderFlightStageNow();
    } else if (act === 'mode-raw') {
      if (vm.isEditor) {
        state.proMode = false;
        state.settingsOpen = false;
        renderFlightStageNow();
      }
    } else if (act === 'toggle-settings') {
      state.settingsOpen = !state.settingsOpen;
      renderFlightStageNow();
    } else if (act === 'toggle-overview') {
      state.showOverview = !state.showOverview;
      savePrefs();
      renderFlightStageNow();
    } else if (act === 'toggle-vault-show') {
      e.stopPropagation();
      state.showOrderVault = !state.showOrderVault;
      savePrefs();
      renderFlightStageNow();
    } else if (act === 'add-flight') {
// ... existing code ...
    } else if (act === 'toggle-mask') {
      e.stopPropagation();
      state.maskOrderNo = !state.maskOrderNo;
      savePrefs();
      renderFlightStageNow();
    } else if (act === 'copy') {
// ... existing code ...
      vm.$watch(() => vm.isEditor, (editing) => {
        if (!editing) {
          state.proMode = true;
          state.settingsOpen = false;
        }
        scheduleRender();
      });
// ... existing code ...
