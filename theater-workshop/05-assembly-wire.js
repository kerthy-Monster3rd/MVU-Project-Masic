// =========================================================================
// MVU 05_assembly_wire A区渲染引擎 ↔ B区像素剧场/工坊 总装接线层 (L3)
// 版本: v1.0.0-assembly-wire
// 层级拓扑: 00 (L1) -> 02 (L1.5) -> 01 / 03 (L2) -> 04 (UI 工坊前端) -> 05 (L3 A/B 总装接线层)
// 职责:
//   1. 软探测并握手 A 区 __MVU_RENDER__ / __MVU_CORE__（支持任意加载顺序、事件补接与有限轮询兜底）
//   2. 通过 Render.setPixelTheater() 将 combat/character/check/loot/lvup/settlement/vignette 路由至 B 区剧场模块
//   3. 桥接 __MVU_SPRITE_BANK__ / 世界观资产包变更事件 -> 自动触发剧场重绘与 A 区 Render.refresh()
//   4. 挂载 hostWin.__MVU_MONO_THEATER__ 运行时探针（对齐 core 诊断与 render 皮肤/工坊入口）
//   5. 防双实例热重载锁（__MVU_THEATER_ASSEMBLY_CLEANUP__ / __MVU_THEATER_ASSEMBLY_OWNER__）与完整显存回收
// 降级约定: 任一端缺失或发生异常时绝不抛出未捕获错误，A 区平滑回落内置 12x12 像素剧场
// =========================================================================
/* ===== MODULE: 01-l3-assembly-wire.js ===== */

const MVU_THEATER_ASSEMBLY = (() => {
  'use strict';

  const ASSEMBLY_VER = '1.0.0-assembly-wire';
  const PREFS_KEY = 'MVU_MONO_THEATER_V4_PREFS';
  const EVENT_RENDER_READY = 'mvu:render-ready';
  const EVENT_CORE_READY = 'mvu:core-ready';
  const EVENT_SUITE_IMPORTED = 'mvu:suite-config-imported';
  const EVENT_SPRITE_CHANGED = 'mvu:sprite-bank-changed';
  const EVENT_PACK_CHANGED = 'mvu:world-pack-changed';
  const CLEANUP_KEY = '__MVU_THEATER_ASSEMBLY_CLEANUP__';
  const OWNER_KEY = '__MVU_THEATER_ASSEMBLY_OWNER__';
  const MONO_GLOBAL_KEY = '__MVU_MONO_THEATER__';
  const STUDIO_OVERLAY_ID = 'mvu-theater-assembly-studio-overlay';
  const MAX_POLL_TICKS = 25;
  const POLL_INTERVAL_MS = 400;

  const LEGACY_MONO_PALETTE_IDS = new Set(['classic_mono', 'warm_ink', 'gb_slate']);

  const DEFAULT_PREFS = Object.freeze({
    enabled: true,
    paletteId: 'octopath_hd2d',
    perfTier: 'retro',
    playbackSpeed: 1.0,
    enableFrameBreak: true,
    enableInvertFlash: false,
    tickerStyle: 'tactical',
    enableCardSkin: false
  });

  // A 区 kind -> B 区剧场模块路由表（契约基准；combat 按 <430px / >=430px 响应式阶梯高度）
  const KIND_ROUTES = Object.freeze({
    combat:     Object.freeze({ target: 'combat',    heightPx: 152, wideHeightPx: 180, breakpointPx: 430 }),
    character:  Object.freeze({ target: 'character', heightPx: 112 }),
    check:      Object.freeze({ target: 'check',     heightPx: 96 }),
    loot:       Object.freeze({ target: 'loot',      heightPx: 96 }),
    lvup:       Object.freeze({ target: 'loot',      heightPx: 96 }),
    settlement: Object.freeze({ target: 'loot',      heightPx: 96 }),
    vignette:   Object.freeze({ target: 'vignette',  heightPx: 96 }),
    arrival:    Object.freeze({ target: 'vignette',  heightPx: 96 }),
    rest:       Object.freeze({ target: 'vignette',  heightPx: 96 }),
    quest:      Object.freeze({ target: 'vignette',  heightPx: 96 }),
    crisis:     Object.freeze({ target: 'vignette',  heightPx: 96 })
  });

  function resolveRouteHeightPx(route, stageEl) {
    if (!route) return 96;
    const baseH = Number(route.heightPx) || 96;
    const wideH = Number(route.wideHeightPx) || 0;
    const bp = Number(route.breakpointPx) || 430;
    if (!wideH || wideH === baseH) return baseH;
    let measuredW = 0;
    try {
      if (stageEl) {
        const rect = typeof stageEl.getBoundingClientRect === 'function' ? stageEl.getBoundingClientRect() : null;
        measuredW = Math.round((rect && rect.width) || stageEl.clientWidth || 0);
        if (!measuredW && stageEl.parentElement) {
          const pr = typeof stageEl.parentElement.getBoundingClientRect === 'function' ? stageEl.parentElement.getBoundingClientRect() : null;
          measuredW = Math.round((pr && pr.width) || stageEl.parentElement.clientWidth || 0);
        }
      }
      if (!measuredW && _hostWin) measuredW = Math.round(_hostWin.innerWidth || 0);
    } catch (_) {}
    if (!measuredW) return baseH;
    return measuredW >= bp ? wideH : baseH;
  }

  function resolveHostWin(preferredWin) {
    if (typeof ATOMIC_UTILS !== 'undefined' && typeof ATOMIC_UTILS.resolveHostWin === 'function') {
      return ATOMIC_UTILS.resolveHostWin(preferredWin);
    }
    if (preferredWin && typeof preferredWin === 'object') {
      try { if (preferredWin.top && preferredWin.top.localStorage) return preferredWin.top; } catch (_) {}
      return preferredWin;
    }
    try { if (typeof window !== 'undefined' && window && window.top && window.top.localStorage) return window.top; } catch (_) {}
    try { if (typeof globalThis !== 'undefined' && globalThis && globalThis.top && globalThis.top.localStorage) return globalThis.top; } catch (_) {}
    if (typeof window !== 'undefined' && window) return window;
    return typeof globalThis !== 'undefined' ? globalThis : {};
  }

  function pickSymbol(name, hw) {
    try {
      if (hw && typeof hw[name] !== 'undefined' && hw[name] !== null) return hw[name];
    } catch (_) {}
    try {
      if (typeof globalThis !== 'undefined' && typeof globalThis[name] !== 'undefined' && globalThis[name] !== null) return globalThis[name];
    } catch (_) {}
    return null;
  }

  function getKernel(hw) {
    if (typeof MONO_KERNEL !== 'undefined' && MONO_KERNEL) return MONO_KERNEL;
    return pickSymbol('MONO_KERNEL', hw);
  }

  function getAssetBridge(hw) {
    if (typeof MVU_ASSET_BRIDGE !== 'undefined' && MVU_ASSET_BRIDGE) return MVU_ASSET_BRIDGE;
    return pickSymbol('MVU_ASSET_BRIDGE', hw);
  }

  function getCombatModule(hw) {
    if (typeof COMBAT_MODULE !== 'undefined' && COMBAT_MODULE) return COMBAT_MODULE;
    return pickSymbol('COMBAT_MODULE', hw);
  }

  function getNoncombatPack(hw) {
    if (typeof NONCOMBAT_THEATER_PACK !== 'undefined' && NONCOMBAT_THEATER_PACK) return NONCOMBAT_THEATER_PACK;
    return pickSymbol('NONCOMBAT_THEATER_PACK', hw);
  }

  function getWorkshopFrontend(hw) {
    if (typeof MVU_WORKSHOP_FRONTEND !== 'undefined' && MVU_WORKSHOP_FRONTEND) return MVU_WORKSHOP_FRONTEND;
    return pickSymbol('MVU_WORKSHOP_FRONTEND', hw);
  }

  function resolveModuleForKind(kind, hw) {
    const normKind = String(kind || '').trim().toLowerCase();
    const route = KIND_ROUTES[normKind] || null;
    if (!route) return { normKind, route: null, mod: null };

    if (route.target === 'combat') {
      return { normKind, route, mod: getCombatModule(hw) };
    }
    const pack = getNoncombatPack(hw);
    if (route.target === 'character') {
      const mod = (pack && pack.CHARACTER_MODULE)
        || (typeof CHARACTER_MODULE !== 'undefined' ? CHARACTER_MODULE : pickSymbol('CHARACTER_MODULE', hw));
      return { normKind, route, mod: mod || null };
    }
    if (route.target === 'check') {
      const mod = (pack && pack.CHECK_MODULE)
        || (typeof CHECK_MODULE !== 'undefined' ? CHECK_MODULE : pickSymbol('CHECK_MODULE', hw));
      return { normKind, route, mod: mod || null };
    }
    if (route.target === 'loot') {
      const mod = (pack && pack.LOOT_MODULE)
        || (typeof LOOT_MODULE !== 'undefined' ? LOOT_MODULE : pickSymbol('LOOT_MODULE', hw));
      return { normKind, route, mod: mod || null };
    }
    if (route.target === 'vignette') {
      const mod = (pack && pack.VIGNETTE_MODULE)
        || (typeof VIGNETTE_MODULE !== 'undefined' ? VIGNETTE_MODULE : pickSymbol('VIGNETTE_MODULE', hw));
      return { normKind, route, mod: mod || null };
    }
    return { normKind, route, mod: null };
  }

  function hasAnyTheaterModule(hw) {
    if (!getKernel(hw) || typeof getKernel(hw).createStageController !== 'function') return false;
    return Boolean(
      resolveModuleForKind('combat', hw).mod ||
      resolveModuleForKind('character', hw).mod ||
      resolveModuleForKind('check', hw).mod ||
      resolveModuleForKind('loot', hw).mod ||
      resolveModuleForKind('vignette', hw).mod
    );
  }

  // 实例状态
  let _ownerToken = null;
  let _hostWin = null;
  let _hostDoc = null;
  let _prefs = { ...DEFAULT_PREFS };
  let _wiredRender = null;
  let _wiredCore = null;
  let _terminalActionUnsub = null;
  let _pollTimer = null;
  let _pollTicks = 0;
  let _refreshTimer = null;
  let _studioOverlayEl = null;
  let _studioEscHandler = null;
  let _active = false;
  const _activeStages = new Set();

  function isOwner() {
    if (!_active || !_hostWin || !_ownerToken) return false;
    try { return _hostWin[OWNER_KEY] === _ownerToken; } catch (_) { return false; }
  }

  function normalizePaletteId(id) {
    const raw = String(id || '').trim();
    if (!raw || LEGACY_MONO_PALETTE_IDS.has(raw)) return 'octopath_hd2d';
    const K = getKernel(_hostWin);
    if (K && typeof K.normalizePaletteId === 'function') return K.normalizePaletteId(raw);
    if (K && K.PALETTES && !K.PALETTES[raw]) return 'octopath_hd2d';
    return raw;
  }

  function loadPrefs() {
    const next = { ...DEFAULT_PREFS };
    try {
      const raw = _hostWin && _hostWin.localStorage ? _hostWin.localStorage.getItem(PREFS_KEY) : null;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          for (const k of Object.keys(DEFAULT_PREFS)) {
            if (k in parsed) next[k] = parsed[k];
          }
        }
      }
    } catch (_) {}
    next.paletteId = normalizePaletteId(next.paletteId);
    _prefs = next;
    applyPrefsToKernel();
    return { ..._prefs };
  }

  function savePrefs() {
    try {
      if (_hostWin && _hostWin.localStorage) {
        _hostWin.localStorage.setItem(PREFS_KEY, JSON.stringify(_prefs));
      }
    } catch (_) {}
  }

  function applyPrefsToKernel() {
    const K = getKernel(_hostWin);
    if (!K || !K.prefs) return;
    try {
      const nextPalId = normalizePaletteId(_prefs.paletteId);
      if (nextPalId) K.prefs.paletteId = nextPalId;
      if (_prefs.perfTier === 'high' || _prefs.perfTier === 'retro' || _prefs.perfTier === 'eco') K.prefs.perfTier = _prefs.perfTier;
      if (typeof _prefs.playbackSpeed === 'number' && Number.isFinite(_prefs.playbackSpeed)) K.prefs.playbackSpeed = _prefs.playbackSpeed;
      K.prefs.enableFrameBreak = Boolean(_prefs.enableFrameBreak);
      K.prefs.enableInvertFlash = Boolean(_prefs.enableInvertFlash);
      if (typeof _prefs.tickerStyle === 'string' && _prefs.tickerStyle) K.prefs.tickerStyle = _prefs.tickerStyle;
    } catch (_) {}
  }

  function setPref(key, val) {
    if (!(key in DEFAULT_PREFS)) return false;
    const prevEnabled = _prefs.enabled;
    _prefs[key] = key === 'paletteId' ? normalizePaletteId(val) : val;
    savePrefs();
    applyPrefsToKernel();
    if (key === 'enabled' && prevEnabled !== Boolean(val)) {
      if (_prefs.enabled) tryWireRender();
      else unwireRender();
    } else {
      scheduleTheaterRefresh();
    }
    return true;
  }

  function getPrefs() {
    return { ..._prefs };
  }

  function scheduleTheaterRefresh() {
    if (!isOwner()) return;
    if (_refreshTimer) {
      try { clearTimeout(_refreshTimer); } catch (_) {}
      _refreshTimer = null;
    }
    const setT = (_hostWin && typeof _hostWin.setTimeout === 'function') ? _hostWin.setTimeout.bind(_hostWin) : setTimeout;
    _refreshTimer = setT(() => {
      _refreshTimer = null;
      if (!isOwner()) return;
      try {
        const K = getKernel(_hostWin);
        if (K && typeof K.repaintAllActiveStages === 'function') K.repaintAllActiveStages();
      } catch (_) {}
      try {
        const Render = _hostWin && _hostWin.__MVU_RENDER__;
        if (Render && typeof Render.refresh === 'function') Render.refresh();
      } catch (_) {}
    }, 80);
  }

  function extractFloorStat(parsed, scene) {
    const floorIdRaw = (scene && scene.floorId !== undefined) ? scene.floorId
      : ((scene && scene.meta && scene.meta.floorId !== undefined) ? scene.meta.floorId
        : (parsed && parsed.floorId !== undefined ? parsed.floorId : null));
    const floorId = (floorIdRaw !== null && floorIdRaw !== '' && Number.isFinite(Number(floorIdRaw))) ? Number(floorIdRaw) : -1;
    let statData = null;
    try {
      const Core = _hostWin && _hostWin.__MVU_CORE__;
      if (Core && typeof Core.getStat === 'function') {
        statData = floorId >= 0 ? Core.getStat(floorId) : Core.getStat();
      }
    } catch (_) {}
    return { floorId, statData };
  }

  function mountTheaterStage(stageEl, kind, parsed, scene) {
    if (!isOwner() || !stageEl) return { destroy() {} };
    const K = getKernel(_hostWin);
    const { normKind, route, mod } = resolveModuleForKind(kind, _hostWin);

    if (!K || typeof K.createStageController !== 'function' || !mod || typeof mod.normalizeData !== 'function' || typeof mod.renderFrame !== 'function') {
      // 对应 B 区模块缺失时的安全降级：隐藏空槽位并输出静态句柄，不阻塞聊天渲染
      try { if (stageEl.style) stageEl.style.display = 'none'; } catch (_) {}
      return {
        degraded: true,
        kind: normKind,
        destroy() {
          try { if (stageEl.style) stageEl.style.display = ''; } catch (_) {}
        }
      };
    }

    try {
      const stageDoc = stageEl.ownerDocument || _hostDoc;
      if (typeof K.setHostWindow === 'function') {
        const stageWin = (stageDoc && stageDoc.defaultView) || _hostWin;
        if (stageWin) K.setHostWindow(stageWin);
      }
    } catch (_) {}

    const { floorId, statData } = extractFloorStat(parsed, scene);
    const floorCtx = {
      hostWin: _hostWin,
      floorId,
      statData: statData || {},
      rawStat: statData || {},
      isStudio: false
    };

    let stageData = null;
    try {
      stageData = mod.normalizeData(normKind || kind, parsed || {}, scene || {}, floorCtx);
    } catch (_) {
      stageData = null;
    }

    if (!stageData) {
      try { if (stageEl.style) stageEl.style.display = 'none'; } catch (_) {}
      return {
        degraded: true,
        kind: normKind,
        destroy() {
          try { if (stageEl.style) stageEl.style.display = ''; } catch (_) {}
        }
      };
    }

    const heightPx = resolveRouteHeightPx(route, stageEl);
    let autoPlay = true;
    try {
      const Render = _hostWin && _hostWin.__MVU_RENDER__;
      const rPrefs = Render && typeof Render.getPrefs === 'function' ? Render.getPrefs() : null;
      if (rPrefs && typeof rPrefs.theaterAutoPlay === 'boolean') autoPlay = rPrefs.theaterAutoPlay;
    } catch (_) {}

    try {
      if (stageEl.style) {
        stageEl.style.display = '';
        stageEl.style.height = heightPx + 'px';
      }
    } catch (_) {}

    let ctrl = null;
    try {
      ctrl = K.createStageController(stageEl, heightPx, mod, () => stageData, null, null, {
        autoPlay,
        eagerPaint: true,
        isStudio: false,
        resolveHeightPx: (route && route.wideHeightPx) ? ((wPx) => (wPx >= (route.breakpointPx || 430) ? route.wideHeightPx : route.heightPx)) : null
      });
    } catch (_) {
      ctrl = null;
    }

    if (!ctrl) {
      try { if (stageEl.style) stageEl.style.display = 'none'; } catch (_) {}
      return {
        degraded: true,
        kind: normKind,
        destroy() {
          try { if (stageEl.style) stageEl.style.display = ''; } catch (_) {}
        }
      };
    }

    if (autoPlay && ctrl.visible) {
      try {
        if (!ctrl.hasPainted && typeof ctrl.drawFrame === 'function') ctrl.drawFrame(false);
        if (typeof ctrl.start === 'function') ctrl.start();
      } catch (_) {}
    }

    let destroyed = false;
    const handle = {
      degraded: false,
      kind: normKind,
      controller: ctrl,
      module: mod,
      destroy() {
        if (destroyed) return;
        destroyed = true;
        _activeStages.delete(handle);
        try { if (ctrl && typeof ctrl.destroy === 'function') ctrl.destroy(); } catch (_) {}
        try { if (mod && typeof mod.clearCache === 'function') mod.clearCache(); } catch (_) {}
      }
    };
    _activeStages.add(handle);
    return handle;
  }

  function tryWireRender() {
    if (!isOwner()) return false;
    if (!_prefs.enabled) return false;
    if (!hasAnyTheaterModule(_hostWin)) return false;

    const Render = _hostWin && _hostWin.__MVU_RENDER__;
    if (!Render || typeof Render.setPixelTheater !== 'function') return false;
    if (_wiredRender === Render) return true;

    try {
      Render.setPixelTheater(mountTheaterStage);
      _wiredRender = Render;
      stopPolling();
      return true;
    } catch (_) {
      return false;
    }
  }

  function unwireRender() {
    if (_wiredRender && typeof _wiredRender.setPixelTheater === 'function') {
      try { _wiredRender.setPixelTheater(null); } catch (_) {}
    }
    _wiredRender = null;
  }

  function tryWireCore() {
    if (!isOwner()) return false;
    const Bridge = getAssetBridge(_hostWin);
    if (Bridge && typeof Bridge.hydrate === 'function') {
      try { Bridge.hydrate(_hostWin); } catch (_) {}
    }
    const Core = _hostWin && _hostWin.__MVU_CORE__;
    if (!Core) return false;
    if (_wiredCore === Core) return true;

    if (typeof _terminalActionUnsub === 'function') {
      try { _terminalActionUnsub(); } catch (_) {}
      _terminalActionUnsub = null;
    }
    if (typeof Core.registerTerminalAction === 'function' && getWorkshopFrontend(_hostWin)) {
      try {
        _terminalActionUnsub = Core.registerTerminalAction('workshop_studio', {
          label: '🎨 工坊',
          slot: 'rail',
          order: 30,
          onClick: () => openStudio()
        });
      } catch (_) {}
    }
    _wiredCore = Core;
    return true;
  }

  let _studioDoc = null;

  function closeStudio() {
    const Frontend = getWorkshopFrontend(_hostWin);
    if (Frontend && typeof Frontend.unmount === 'function') {
      try { Frontend.unmount(); } catch (_) {}
    }
    const escDoc = _studioDoc || _hostDoc;
    if (_studioEscHandler && escDoc && typeof escDoc.removeEventListener === 'function') {
      try { escDoc.removeEventListener('keydown', _studioEscHandler); } catch (_) {}
    }
    _studioEscHandler = null;
    _studioDoc = null;
    if (_studioOverlayEl) {
      try { if (_studioOverlayEl.parentNode) _studioOverlayEl.parentNode.removeChild(_studioOverlayEl); } catch (_) {}
    }
    _studioOverlayEl = null;
    return true;
  }

  function openStudio(opts = {}) {
    const Frontend = getWorkshopFrontend(_hostWin);
    if (!Frontend || typeof Frontend.mount !== 'function') {
      return { ok: false, reason: 'missing_frontend' };
    }
    const doc = (opts && opts.document) || _hostDoc || (_hostWin && _hostWin.document) || (typeof document !== 'undefined' ? document : null);
    if (!doc || !doc.body) {
      return { ok: false, reason: 'missing_document' };
    }

    closeStudio();
    try {
      const existing = doc.getElementById(STUDIO_OVERLAY_ID);
      if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
    } catch (_) {}

    const overlay = doc.createElement('div');
    overlay.id = STUDIO_OVERLAY_ID;
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483020;background:rgba(8,6,8,0.92);display:flex;flex-direction:column;overflow:hidden;';

    const bodyHost = doc.createElement('div');
    bodyHost.style.cssText = 'flex:1 1 auto;min-height:0;width:100%;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;position:relative;';
    overlay.appendChild(bodyHost);
    doc.body.appendChild(overlay);
    _studioOverlayEl = overlay;
    _studioDoc = doc;

    const mountOpts = {
      ...opts,
      document: doc,
      embedded: opts.embedded !== false,
      onClose: () => {
        if (typeof opts.onClose === 'function') {
          try { opts.onClose(); } catch (_) {}
        }
        closeStudio();
      }
    };

    try {
      Frontend.mount(bodyHost, mountOpts);
    } catch (err) {
      closeStudio();
      return { ok: false, reason: 'mount_failed', error: String(err && err.message || err) };
    }

    // 兼容旧版/自定义前端：仅当未检测到内嵌单顶栏关闭按钮时，自动补挂轻量悬浮关闭按钮
    try {
      const builtInClose = typeof doc.getElementById === 'function' ? doc.getElementById('mvu-ws-close-btn') : null;
      const hasBuiltInClose = Boolean(builtInClose && (!builtInClose.style || builtInClose.style.display !== 'none'));
      if (!hasBuiltInClose) {
        const fbCloseBtn = doc.createElement('button');
        fbCloseBtn.type = 'button';
        fbCloseBtn.textContent = '✕ 关闭工坊';
        fbCloseBtn.style.cssText = 'position:fixed;top:max(8px,env(safe-area-inset-top,0px));right:10px;z-index:2147483022;appearance:none;border:2px solid #dc6666;background:#401313;color:#ffe0dc;padding:4px 10px;cursor:pointer;font-size:11.5px;font-weight:800;';
        fbCloseBtn.addEventListener('click', () => closeStudio());
        overlay.appendChild(fbCloseBtn);
      }
    } catch (_) {}

    // 宽屏点击两侧遮罩空白区域也可快捷关闭，不影响工坊内部交互
    try {
      if (typeof overlay.addEventListener === 'function') {
        overlay.addEventListener('click', (ev) => {
          if (ev && (ev.target === overlay || ev.target === bodyHost)) closeStudio();
        });
      }
    } catch (_) {}

    _studioEscHandler = (ev) => {
      if (ev && ev.key === 'Escape') closeStudio();
    };
    try { if (typeof doc.addEventListener === 'function') doc.addEventListener('keydown', _studioEscHandler); } catch (_) {}
    return { ok: true, overlay, close: closeStudio };
  }

  function _onRenderReady() {
    if (!isOwner()) return;
    tryWireRender();
  }

  function _onCoreReady() {
    if (!isOwner()) return;
    tryWireCore();
  }

  function _onSuiteConfigImported(e) {
    if (!isOwner()) return;
    const keys = e && e.detail && Array.isArray(e.detail.keys) ? e.detail.keys : null;
    if (keys && keys.length > 0 && !keys.includes(PREFS_KEY)) return;
    const prevEnabled = _prefs.enabled;
    loadPrefs();
    if (prevEnabled !== _prefs.enabled) {
      if (_prefs.enabled) tryWireRender();
      else unwireRender();
    } else {
      scheduleTheaterRefresh();
    }
  }

  function _onAssetChanged() {
    if (!isOwner()) return;
    scheduleTheaterRefresh();
  }

  function stopPolling() {
    if (_pollTimer) {
      try { clearInterval(_pollTimer); } catch (_) {}
      _pollTimer = null;
    }
  }

  function startPolling() {
    stopPolling();
    _pollTicks = 0;
    const setI = (_hostWin && typeof _hostWin.setInterval === 'function') ? _hostWin.setInterval.bind(_hostWin) : setInterval;
    _pollTimer = setI(() => {
      if (!isOwner()) { stopPolling(); return; }
      _pollTicks++;
      tryWireCore();
      const wired = tryWireRender();
      if (wired || _pollTicks >= MAX_POLL_TICKS) stopPolling();
    }, POLL_INTERVAL_MS);
  }

  function bindHostEvents(hw) {
    if (!hw || typeof hw.addEventListener !== 'function') return;
    hw.addEventListener(EVENT_RENDER_READY, _onRenderReady);
    hw.addEventListener(EVENT_CORE_READY, _onCoreReady);
    hw.addEventListener(EVENT_SUITE_IMPORTED, _onSuiteConfigImported);
    hw.addEventListener(EVENT_SPRITE_CHANGED, _onAssetChanged);
    hw.addEventListener(EVENT_PACK_CHANGED, _onAssetChanged);
  }

  function unbindHostEvents(hw) {
    if (!hw || typeof hw.removeEventListener !== 'function') return;
    try { hw.removeEventListener(EVENT_RENDER_READY, _onRenderReady); } catch (_) {}
    try { hw.removeEventListener(EVENT_CORE_READY, _onCoreReady); } catch (_) {}
    try { hw.removeEventListener(EVENT_SUITE_IMPORTED, _onSuiteConfigImported); } catch (_) {}
    try { hw.removeEventListener(EVENT_SPRITE_CHANGED, _onAssetChanged); } catch (_) {}
    try { hw.removeEventListener(EVENT_PACK_CHANGED, _onAssetChanged); } catch (_) {}
  }

  function getStatus() {
    return {
      version: ASSEMBLY_VER,
      active: _active,
      renderWired: Boolean(_wiredRender),
      coreWired: Boolean(_wiredCore),
      activeStageCount: _activeStages.size,
      availableModules: {
        combat: Boolean(resolveModuleForKind('combat', _hostWin).mod),
        character: Boolean(resolveModuleForKind('character', _hostWin).mod),
        check: Boolean(resolveModuleForKind('check', _hostWin).mod),
        loot: Boolean(resolveModuleForKind('loot', _hostWin).mod),
        vignette: Boolean(resolveModuleForKind('vignette', _hostWin).mod),
        workshopFrontend: Boolean(getWorkshopFrontend(_hostWin))
      }
    };
  }

  function destroy() {
    if (!_active && !_hostWin) return;
    const hw = _hostWin;
    const wasOwner = isOwner();

    stopPolling();
    if (_refreshTimer) {
      try { clearTimeout(_refreshTimer); } catch (_) {}
      _refreshTimer = null;
    }

    if (typeof _terminalActionUnsub === 'function') {
      try { _terminalActionUnsub(); } catch (_) {}
      _terminalActionUnsub = null;
    }

    closeStudio();

    for (const h of Array.from(_activeStages)) {
      try { h.destroy(); } catch (_) {}
    }
    _activeStages.clear();

    unwireRender();
    unbindHostEvents(hw);

    try {
      const cbt = getCombatModule(hw);
      if (cbt && typeof cbt.clearCache === 'function') cbt.clearCache();
    } catch (_) {}
    try {
      const nc = getNoncombatPack(hw);
      if (nc && typeof nc.clearAllCaches === 'function') nc.clearAllCaches();
    } catch (_) {}

    if (wasOwner && hw) {
      try {
        if (hw[MONO_GLOBAL_KEY] && hw[MONO_GLOBAL_KEY].__ownerToken === _ownerToken) {
          delete hw[MONO_GLOBAL_KEY];
        }
      } catch (_) {}
      try { if (hw[CLEANUP_KEY] === destroy) delete hw[CLEANUP_KEY]; } catch (_) {}
      try { if (hw[OWNER_KEY] === _ownerToken) delete hw[OWNER_KEY]; } catch (_) {}
    }

    _active = false;
    _wiredCore = null;
    _ownerToken = null;
    _hostWin = null;
    _hostDoc = null;
  }

  function init(preferredWin = null, opts = {}) {
    const hw = resolveHostWin(preferredWin);
    if (!hw) return getStatus();

    // 防双实例热重载：清理旧实例（包括跨重载的旧版本）
    try {
      if (typeof hw[CLEANUP_KEY] === 'function') hw[CLEANUP_KEY]();
    } catch (_) {}
    if (_active) destroy();

    _ownerToken = 'mvu_asm_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
    _hostWin = hw;
    _hostDoc = (opts && opts.document) || (hw && hw.document) || (typeof document !== 'undefined' ? document : null);
    _active = true;

    try { hw[OWNER_KEY] = _ownerToken; } catch (_) {}
    try { hw[CLEANUP_KEY] = destroy; } catch (_) {}

    const K = getKernel(hw);
    if (K && typeof K.setHostWindow === 'function') {
      try { K.setHostWindow(hw); } catch (_) {}
    }

    loadPrefs();
    bindHostEvents(hw);

    // 挂载 A 区 core / render 软探测的 __MVU_MONO_THEATER__ 运行时探针
    const monoProbe = {
      __ownerToken: _ownerToken,
      version: ASSEMBLY_VER,
      getPrefs,
      setPref,
      openStudio,
      closeStudio,
      getStatus,
      get enableCardSkin() { return Boolean(_prefs.enableCardSkin); }
    };
    try { hw[MONO_GLOBAL_KEY] = monoProbe; } catch (_) {}

    // 立即尝试握手 A 区 core 与 render，未就绪则启动有限次轮询 + 事件监听等待
    tryWireCore();
    const wiredNow = tryWireRender();
    if (!wiredNow && opts.enablePoll !== false) {
      startPolling();
    }

    return getStatus();
  }

  const api = Object.freeze({
    ASSEMBLY_VER,
    PREFS_KEY,
    KIND_ROUTES,
    CLEANUP_KEY,
    OWNER_KEY,
    init,
    destroy,
    getStatus,
    getPrefs,
    setPref,
    openStudio,
    closeStudio,
    resolveModuleForKind: (kind) => resolveModuleForKind(kind, _hostWin || resolveHostWin()).mod
  });

  try {
    if (typeof globalThis !== 'undefined') globalThis.MVU_THEATER_ASSEMBLY = api;
  } catch (_) {}

  // 自动初始化接线（如在无副作用测试中需手动控制，可事先在 globalThis.__MVU_ASSEMBLY_NO_AUTO_INIT__ = true）
  try {
    if (!(typeof globalThis !== 'undefined' && globalThis.__MVU_ASSEMBLY_NO_AUTO_INIT__)) {
      init();
    }
  } catch (_) {}

  return api;
})();
