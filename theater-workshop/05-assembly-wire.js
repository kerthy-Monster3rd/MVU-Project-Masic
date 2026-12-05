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

  const DEFAULT_PREFS = Object.freeze({
    enabled: true,
    paletteId: 'classic_mono',
    perfTier: 'retro',
    playbackSpeed: 1.0,
    enableFrameBreak: true,
    enableInvertFlash: false,
    tickerStyle: 'tactical',
    enableCardSkin: false
  });

  // A 区 kind -> B 区剧场模块路由表（契约基准）
  const KIND_ROUTES = Object.freeze({
    combat:     Object.freeze({ target: 'combat',    heightPx: 112 }),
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
      if (_prefs.paletteId && K.PALETTES && K.PALETTES[_prefs.paletteId]) K.prefs.paletteId = _prefs.paletteId;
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
    _prefs[key] = val;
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

    const heightPx = route ? route.heightPx : 96;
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
        isStudio: false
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

/* ===== MODULE: 02-l3-device-probe-temp.js ===== */
// 临时真机自动化巡检探针（仅用于 feat/mobile-viewport-breakout-clamp 真机实测，合并 main 前可直接整段移除）
const MVU_DEVICE_PROBE_TEMP = (() => {
  'use strict';

  const PROBE_VER = '1.0.0-temp-probe';
  const FAB_ID = 'mvu-device-probe-fab';
  const DOCK_ID = 'mvu-device-probe-stage-dock';
  const MODAL_ID = 'mvu-device-probe-result-overlay';
  const SENTINEL_ID = 'mvu-device-probe-host-sentinel';
  const CLEANUP_KEY = '__MVU_DEVICE_PROBE_CLEANUP__';
  const PROBE_HERO_NAME = '__MVU_PROBE_艾莉娅__';
  let _running = false;

  function resolveHostWin() {
    if (typeof ATOMIC_UTILS !== 'undefined' && typeof ATOMIC_UTILS.resolveHostWin === 'function') {
      return ATOMIC_UTILS.resolveHostWin();
    }
    try { if (typeof window !== 'undefined' && window && window.top && window.top.localStorage) return window.top; } catch (_) {}
    try { if (typeof globalThis !== 'undefined' && globalThis && globalThis.top && globalThis.top.localStorage) return globalThis.top; } catch (_) {}
    if (typeof window !== 'undefined' && window) return window;
    return typeof globalThis !== 'undefined' ? globalThis : {};
  }

  function pick(name, hw) {
    try { if (hw && hw[name] != null) return hw[name]; } catch (_) {}
    try { if (typeof globalThis !== 'undefined' && globalThis[name] != null) return globalThis[name]; } catch (_) {}
    return null;
  }

  function sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
  }

  function nextRaf(hw) {
    const raf = (hw && typeof hw.requestAnimationFrame === 'function')
      ? hw.requestAnimationFrame.bind(hw)
      : (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn => setTimeout(() => fn(Date.now()), 16)));
    return new Promise(r => raf(ts => r(ts)));
  }

  function probeRealStContainers(doc, hw) {
    const realSlots = [];
    const seen = new Set();
    const recordSlot = (el, src) => {
      if (!el || seen.has(el)) return;
      seen.add(el);
      try {
        const r = el.getBoundingClientRect();
        if (r && r.width > 0) {
          realSlots.push({
            src,
            w: Math.round(r.width),
            h: Math.round(r.height),
            scrollW: Math.round(el.scrollWidth || r.width),
            clientW: Math.round(el.clientWidth || r.width)
          });
        }
      } catch (_) {}
    };

    try {
      doc.querySelectorAll('.pixel-stage-slot').forEach(el => recordSlot(el, 'light_dom'));
    } catch (_) {}

    // 探测 A 区 render Shadow DOM 中的真实 .pixel-stage-slot
    try {
      const candidates = doc.querySelectorAll('.mes_text *, #chat *, [data-mvu-render-host], .mvu-render-host');
      for (const node of candidates) {
        if (node && node.shadowRoot && typeof node.shadowRoot.querySelectorAll === 'function') {
          node.shadowRoot.querySelectorAll('.pixel-stage-slot').forEach(el => recordSlot(el, 'shadow_dom'));
        }
      }
    } catch (_) {}

    // 探测 SillyTavern 真实消息正文宽度，用于构造 1:1 物理宽度的巡检舞台槽
    let measuredMesW = 0;
    let mesSelectorUsed = 'fallback';
    const mesSelectors = ['.mes_text', '#chat .mes .mes_block', '.st-mes-block', '#chat'];
    for (const sel of mesSelectors) {
      try {
        const els = doc.querySelectorAll(sel);
        for (let i = els.length - 1; i >= 0; i--) {
          const r = els[i].getBoundingClientRect();
          if (r && r.width >= 160) {
            measuredMesW = Math.round(r.width);
            mesSelectorUsed = sel;
            break;
          }
        }
        if (measuredMesW > 0) break;
      } catch (_) {}
    }

    const innerW = (hw && hw.innerWidth) || (doc.documentElement && doc.documentElement.clientWidth) || 375;
    const probeSlotW = realSlots.length > 0
      ? realSlots[realSlots.length - 1].w
      : (measuredMesW > 0 ? Math.max(180, measuredMesW - 14) : Math.max(180, Math.min(740, innerW - 64)));

    return {
      foundRealSlots: realSlots.slice(-4),
      measuredMesW,
      mesSelectorUsed,
      probeSlotW
    };
  }

  function showResultOverlay(doc, hw, report) {
    try {
      const old = doc.getElementById(MODAL_ID);
      if (old && old.parentNode) old.parentNode.removeChild(old);
    } catch (_) {}

    const compactJson = JSON.stringify(report);
    const ok = Boolean(report && report.allPass);
    const mask = doc.createElement('div');
    mask.id = MODAL_ID;
    mask.style.cssText = 'position:fixed;inset:0;z-index:2147483090;background:rgba(6,5,8,0.88);display:flex;align-items:center;justify-content:center;padding:10px;box-sizing:border-box;';

    const box = doc.createElement('div');
    box.style.cssText = 'width:100%;max-width:440px;max-height:84dvh;display:flex;flex-direction:column;gap:8px;background:#161214;border:2px solid ' + (ok ? '#5ec484' : '#dc6666') + ';padding:12px;box-sizing:border-box;color:#f3ebd8;font:12px/1.45 system-ui,-apple-system,"PingFang SC",sans-serif;box-shadow:0 12px 32px rgba(0,0,0,0.85);overflow:hidden;';

    const hdr = doc.createElement('div');
    hdr.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-shrink:0;';
    const title = doc.createElement('strong');
    title.style.cssText = 'font-size:13px;color:' + (ok ? '#d8fae2' : '#ffe0dc') + ';';
    title.textContent = (ok ? '✓ 真机探针自检通过' : '✕ 真机探针发现异常') + ` (${report.summary.passCount}/${report.summary.totalChecks})`;
    const badge = doc.createElement('span');
    badge.style.cssText = 'font:700 10px/1 monospace;padding:3px 6px;border:1px solid #d2a34c;background:#281e0d;color:#fff3c8;flex-shrink:0;';
    badge.textContent = `${report.env.innerW}×${report.env.innerH} · ${report.summary.avgFps}fps`;
    hdr.appendChild(title);
    hdr.appendChild(badge);

    const brief = doc.createElement('div');
    brief.style.cssText = 'font-size:11px;color:#c9bba4;background:#0e0b0d;border:1px solid #4d3c25;padding:6px 8px;flex-shrink:0;word-break:break-word;';
    brief.textContent =
      `vv:${report.env.vvW ?? '-'}×${report.env.vvH ?? '-'} | dpr:${report.env.dpr} | slotW:${report.env.probeSlotW}px | ` +
      `舞台:${report.summary.stagesPass}/${report.summary.stagesTotal} | 工坊:${report.summary.workshopPass ? 'OK' : 'FAIL'} | ` +
      `底栏遮挡:${report.summary.img2rigBottomSafe ? '无' : '异常'} | 泄漏:${report.summary.leaks}`;

    const ta = doc.createElement('textarea');
    ta.id = 'mvu-device-probe-json';
    ta.readOnly = true;
    ta.value = compactJson;
    ta.style.cssText = 'width:100%;min-height:150px;flex:1 1 auto;box-sizing:border-box;background:#0a080a;color:#d8fae2;border:1px solid #59462f;padding:8px;font:10.5px/1.35 ui-monospace,Menlo,Consolas,monospace;resize:none;outline:none;word-break:break-all;';

    const hint = doc.createElement('div');
    hint.style.cssText = 'font-size:10.5px;color:#a99982;flex-shrink:0;';
    hint.textContent = '点击下方「一键复制报告」后可直接粘贴回传。';

    const actions = doc.createElement('div');
    actions.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:8px;flex-shrink:0;';

    const btnCopy = doc.createElement('button');
    btnCopy.id = 'mvu-device-probe-copy-btn';
    btnCopy.type = 'button';
    btnCopy.textContent = '📋 一键复制报告';
    btnCopy.style.cssText = 'appearance:none;min-height:36px;padding:6px 10px;border:2px solid #fff0bc;background:linear-gradient(180deg,#e8bc63,#b88229);color:#160e05;font-size:12px;font-weight:800;cursor:pointer;';
    btnCopy.addEventListener('click', async () => {
      let copied = false;
      try {
        if (hw && hw.navigator && hw.navigator.clipboard && typeof hw.navigator.clipboard.writeText === 'function') {
          await hw.navigator.clipboard.writeText(compactJson);
          copied = true;
        }
      } catch (_) {}
      if (!copied) {
        try {
          ta.focus();
          ta.select();
          if (typeof ta.setSelectionRange === 'function') ta.setSelectionRange(0, compactJson.length);
          copied = Boolean(doc.execCommand && doc.execCommand('copy'));
        } catch (_) {}
      }
      if (copied) {
        btnCopy.textContent = '✓ 已复制报告';
        hint.textContent = '报告 JSON 已复制到剪贴板，可直接粘贴回传。';
        hint.style.color = '#d8fae2';
      } else {
        ta.focus();
        ta.select();
        btnCopy.textContent = '已全选（长按复制）';
        hint.textContent = '当前浏览器限制了自动剪贴板，文本已全选，请长按文本域点「复制」。';
        hint.style.color = '#fff3c8';
      }
    });

    const btnClose = doc.createElement('button');
    btnClose.id = 'mvu-device-probe-close-btn';
    btnClose.type = 'button';
    btnClose.textContent = '✕ 关闭浮层';
    btnClose.style.cssText = 'appearance:none;min-height:36px;padding:6px 10px;border:2px solid #dc6666;background:#401313;color:#ffe0dc;font-size:12px;font-weight:800;cursor:pointer;';
    btnClose.addEventListener('click', () => {
      try { if (mask.parentNode) mask.parentNode.removeChild(mask); } catch (_) {}
    });

    actions.appendChild(btnCopy);
    actions.appendChild(btnClose);
    box.appendChild(hdr);
    box.appendChild(brief);
    box.appendChild(ta);
    box.appendChild(hint);
    box.appendChild(actions);
    mask.appendChild(box);
    doc.body.appendChild(mask);
    return mask;
  }

  async function runProbe(opts = {}) {
    if (_running) return { ok: false, reason: 'already_running' };
    _running = true;

    const hw = resolveHostWin();
    const doc = (opts && opts.document) || (hw && hw.document) || (typeof document !== 'undefined' ? document : null);
    if (!doc || !doc.body) {
      _running = false;
      return { ok: false, reason: 'missing_document' };
    }

    const fab = doc.getElementById(FAB_ID);
    const setFabText = (txt) => { try { if (fab) fab.textContent = txt; } catch (_) {} };
    const origFabText = fab ? fab.textContent : '📱 探针自检';

    const K = (typeof MONO_KERNEL !== 'undefined' ? MONO_KERNEL : pick('MONO_KERNEL', hw));
    const Bridge = (typeof MVU_ASSET_BRIDGE !== 'undefined' ? MVU_ASSET_BRIDGE : pick('MVU_ASSET_BRIDGE', hw));
    const CbtMod = (typeof COMBAT_MODULE !== 'undefined' ? COMBAT_MODULE : pick('COMBAT_MODULE', hw));
    const NcPack = (typeof NONCOMBAT_THEATER_PACK !== 'undefined' ? NONCOMBAT_THEATER_PACK : pick('NONCOMBAT_THEATER_PACK', hw));
    const CharMod = (NcPack && NcPack.CHARACTER_MODULE) || (typeof CHARACTER_MODULE !== 'undefined' ? CHARACTER_MODULE : pick('CHARACTER_MODULE', hw));
    const ChkMod = (NcPack && NcPack.CHECK_MODULE) || (typeof CHECK_MODULE !== 'undefined' ? CHECK_MODULE : pick('CHECK_MODULE', hw));
    const LootMod = (NcPack && NcPack.LOOT_MODULE) || (typeof LOOT_MODULE !== 'undefined' ? LOOT_MODULE : pick('LOOT_MODULE', hw));
    const VigMod = (NcPack && NcPack.VIGNETTE_MODULE) || (typeof VIGNETTE_MODULE !== 'undefined' ? VIGNETTE_MODULE : pick('VIGNETTE_MODULE', hw));
    const Frontend = (typeof MVU_WORKSHOP_FRONTEND !== 'undefined' ? MVU_WORKSHOP_FRONTEND : pick('MVU_WORKSHOP_FRONTEND', hw));
    const FreeDraw = (typeof CQ_FREE_DRAW_STUDIO !== 'undefined' ? CQ_FREE_DRAW_STUDIO : pick('CQ_FREE_DRAW_STUDIO', hw));
    const Asm = (typeof MVU_THEATER_ASSEMBLY !== 'undefined' ? MVU_THEATER_ASSEMBLY : pick('MVU_THEATER_ASSEMBLY', hw));

    const vv = hw && hw.visualViewport;
    const containerInfo = probeRealStContainers(doc, hw);
    const report = {
      probeVer: PROBE_VER,
      ts: new Date().toISOString(),
      env: {
        innerW: Math.round((hw && hw.innerWidth) || doc.documentElement.clientWidth || 0),
        innerH: Math.round((hw && hw.innerHeight) || doc.documentElement.clientHeight || 0),
        vvW: vv ? Math.round(vv.width) : null,
        vvH: vv ? Math.round(vv.height) : null,
        vvOffsetTop: vv ? Math.round(vv.offsetTop || 0) : 0,
        vvScale: vv ? Number((vv.scale || 1).toFixed(2)) : 1,
        dpr: Number(((hw && hw.devicePixelRatio) || 1).toFixed(2)),
        ua: String((hw && hw.navigator && hw.navigator.userAgent) || '').slice(0, 180),
        probeSlotW: containerInfo.probeSlotW,
        mesSelector: containerInfo.mesSelectorUsed,
        measuredMesW: containerInfo.measuredMesW,
        realSlots: containerInfo.foundRealSlots
      },
      stages: {},
      workshop: {},
      failures: [],
      summary: { totalChecks: 0, passCount: 0, stagesPass: 0, stagesTotal: 0, avgFps: 0, workshopPass: false, img2rigBottomSafe: false, leaks: 0 },
      allPass: false
    };

    const check = (name, cond, detail) => {
      report.summary.totalChecks++;
      if (cond) {
        report.summary.passCount++;
      } else {
        report.failures.push(detail ? `${name}: ${detail}` : name);
      }
      return Boolean(cond);
    };

    // 临时插桩变量（finally 中必须 100% 还原）
    const C2D = hw && hw.CanvasRenderingContext2D ? hw.CanvasRenderingContext2D.prototype : (typeof CanvasRenderingContext2D !== 'undefined' ? CanvasRenderingContext2D.prototype : null);
    const origDrawImage = C2D ? C2D.drawImage : null;
    const origFillText = C2D ? C2D.fillText : null;
    const DocProto = hw && hw.Document ? hw.Document.prototype : (typeof Document !== 'undefined' ? Document.prototype : null);
    const origDocAdd = DocProto ? DocProto.addEventListener : null;
    const origDocRem = DocProto ? DocProto.removeEventListener : null;
    const OrigRO = hw && hw.ResizeObserver ? hw.ResizeObserver : null;

    let recordingCanvas = null;
    let curRec = null;
    let docKeydownDelta = 0;
    let roCreated = 0;
    let roDisconnected = 0;
    let dockEl = null;
    let sentinelEl = null;
    let probeSpriteRegistered = false;

    try {
      setFabText('📱 巡检: 舞台 0/10');

      // 1. 临时 Canvas 2D 插桩（仅采样本探针画布）
      if (C2D && origDrawImage && origFillText) {
        C2D.drawImage = function(img, ...args) {
          const c = this.canvas;
          if (c && recordingCanvas === c && curRec) {
            try {
              let dx = args[0], dy = args[1], dw = args[2] || (img && img.width) || 0, dh = args[3] || (img && img.height) || 0;
              if (args.length === 8) { dx = args[4]; dy = args[5]; dw = args[6]; dh = args[7]; }
              const m = typeof this.getTransform === 'function' ? this.getTransform() : { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
              const px1 = m.a * dx + m.c * dy + m.e;
              const py1 = m.b * dx + m.d * dy + m.f;
              const px2 = m.a * (dx + dw) + m.c * (dy + dh) + m.e;
              const py2 = m.b * (dx + dw) + m.d * (dy + dh) + m.f;
              const x = Math.min(px1, px2), y = Math.min(py1, py2);
              const w = Math.abs(px2 - px1), h = Math.abs(py2 - py1);
              const dpr = Math.min(2, Math.max(1, (hw && hw.devicePixelRatio) || 1));
              const isFullBlit = (Math.abs(w - c.width) <= 4 * dpr && Math.abs(h - c.height) <= 4 * dpr);
              if (isFullBlit) {
                curRec.blits.push({ x: x / dpr, y: y / dpr });
              } else {
                curRec.sprites.push({ x: x / dpr, y: y / dpr, w: w / dpr, h: h / dpr, stageW: c.width / dpr, stageH: c.height / dpr });
              }
            } catch (_) {}
          }
          return origDrawImage.apply(this, [img, ...args]);
        };
        C2D.fillText = function(txt, tx, ty, maxW) {
          const c = this.canvas;
          if (c && recordingCanvas === c && curRec) {
            try {
              const m = typeof this.getTransform === 'function' ? this.getTransform() : { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
              const x = m.a * tx + m.c * ty + m.e;
              const y = m.b * tx + m.d * ty + m.f;
              const dpr = Math.min(2, Math.max(1, (hw && hw.devicePixelRatio) || 1));
              curRec.texts.push({ txt: String(txt || '').slice(0, 18), x: x / dpr, y: y / dpr, stageW: c.width / dpr, stageH: c.height / dpr });
            } catch (_) {}
          }
          return origFillText.apply(this, arguments);
        };
      }

      // 2. 临时注册探针角色木牌（结束后移除，不污染用户正式角色库）
      const charParsed = {
        name: PROBE_HERO_NAME, title: '巡检守夜人', camp: '友方', role: '剑士',
        panel: 'LV12 | HP 82/100 | ATK 45 | DEF 30',
        quote: '真机巡检防溢出校验。', weapon: '破晓长剑', tone: 'GOLD'
      };
      if (CharMod && typeof CharMod.normalizeData === 'function' && typeof CharMod.registerToSpriteBank === 'function') {
        try {
          const cn = CharMod.normalizeData('character', charParsed, { loc: '废墟钟楼', breakout: true }, { floorId: -1 });
          const dna = (cn && cn.entities && cn.entities.character && cn.entities.character.dna) || {};
          CharMod.registerToSpriteBank(PROBE_HERO_NAME, dna, { toneKey: 'GOLD', role: '剑士', camp: '友方' });
          probeSpriteRegistered = true;
        } catch (_) {}
      }

      const statData = {
        '环境': { '地点': '废墟钟楼·真机窄屏长标题防溢出测试' },
        '主角': { '姓名': PROBE_HERO_NAME, '职业与等级': '守夜剑士 Lv.12', '当前武器': '破晓长剑', 'HP': '82/100' },
        '战斗': {
          '回合': 'R03',
          '友方': { [PROBE_HERO_NAME]: 'HP 82/100 | 剑士', '凯恩': 'HP 65/100 | 重盾', '莱拉': 'HP 90/100 | 法师' },
          '敌方': { '深渊领主·莫德雷德': 'HP 120/200 | BOSS | 巨剑', '影蚀骑士': 'HP 40/90 | 精英 | 暗刃', '腐化哨兵': 'HP 30/60 | 长矛' }
        }
      };

      // 创建与真实 ST 嵌套槽同宽的临时舞台停靠区（不修改聊天记录 DOM）
      dockEl = doc.createElement('div');
      dockEl.id = DOCK_ID;
      dockEl.style.cssText = 'position:fixed;top:max(6px,env(safe-area-inset-top,0px));left:50%;transform:translateX(-50%);z-index:2147483040;width:' + containerInfo.probeSlotW + 'px;max-width:calc(100vw - 12px);background:#120e10;border:2px solid #d2a34c;padding:4px;box-sizing:border-box;box-shadow:0 8px 24px rgba(0,0,0,0.82);pointer-events:none;';
      const dockHdr = doc.createElement('div');
      dockHdr.style.cssText = 'font:700 10px/1.3 monospace;color:#fff3c8;margin-bottom:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
      dockHdr.textContent = 'MVU 真机舞台巡检中...';
      const dockSlot = doc.createElement('div');
      dockSlot.className = 'pixel-stage-slot';
      dockSlot.style.cssText = 'position:relative;width:100%;overflow:hidden;background:#0a080a;';
      const dockStyle = doc.createElement('style');
      dockStyle.textContent = `#${DOCK_ID} .pixel-stage-canvas{display:block;width:100%;height:100%;image-rendering:pixelated;}`;
      dockEl.appendChild(dockStyle);
      dockEl.appendChild(dockHdr);
      dockEl.appendChild(dockSlot);
      doc.body.appendChild(dockEl);

      // ==================== PART A: 舞台层自动轮询（10 场景 + 真机 FPS） ====================
      const stageScenarios = [
        {
          id: 'combat_3v3_breakout', kind: 'combat', mod: CbtMod, h: 112, expectHd: true, frames: 12,
          parsed: {
            round: 'R03',
            actions: [
              { actor: PROBE_HERO_NAME, target: '深渊领主·莫德雷德', move: '破晓裁决斩 [斩击/光/单体]', result: '暴击 48 伤害 破盾', dmg: 48, crit: true, shieldBreak: true, heavy: true },
              { actor: '深渊领主·莫德雷德', target: '凯恩', move: '深渊巨剑压顶 [钝击/暗/单体]', result: '重击 35 伤害 击退', dmg: 35, knockback: true, heavy: true },
              { actor: '莱拉', target: '影蚀骑士', move: '星陨弹幕连轰 [弹幕/雷/连击]', result: '三连击 64 伤害 处决', dmg: 64, multiHit: 3, execute: true, breakout: true }
            ]
          },
          scene: { loc: '废墟钟楼·真机窄屏长标题防溢出测试', breakout: true, floorId: -1 }
        },
        { id: 'character_debut', kind: 'character', mod: CharMod, h: 112, expectHd: true, frames: 6, parsed: charParsed, scene: { loc: '废墟钟楼', breakout: true, floorId: -1 } },
        { id: 'check_crit', kind: 'check', mod: ChkMod, h: 96, expectHd: true, frames: 6, parsed: { actor: PROBE_HERO_NAME, topic: '秘法洞察·极深解析', formula: '1d20(20)+3=23 vs DC 15', result: '大成功', effect: '看破封印裂隙' }, scene: { loc: '废墟钟楼', floorId: -1 } },
        { id: 'loot_drop', kind: 'loot', mod: LootMod, h: 96, expectHd: true, frames: 6, parsed: { mode: 'loot', title: '黑曜堡秘宝开启', expDelta: 420, goldDelta: 185, itemsGained: [{ name: '【稀有】星辉残片', delta: 3 }, { name: '【史诗】深渊核心', delta: 1 }, { name: '【传说】旧日密钥', delta: 1 }, { name: '铁锭', delta: 5 }] }, scene: { loc: '废墟钟楼', floorId: -1 } },
        { id: 'lvup', kind: 'lvup', mod: LootMod, h: 96, expectHd: true, frames: 6, parsed: { mode: 'lvup', title: '守夜剑士晋升', levelUp: { fromLvl: 11, toLvl: 12, pb: 4, hpGain: 12, mpGain: 6 } }, scene: { loc: '废墟钟楼', floorId: -1 } },
        { id: 'settlement', kind: 'settlement', mod: LootMod, h: 96, expectHd: false, frames: 6, parsed: { isSettlement: true, topic: '钟楼防卫战结算', changes: ['金币 +320', '经验 +650'], rules: ['主线推进'], settlement: '无伤击破深渊防线' }, scene: { loc: '废墟钟楼', floorId: -1 } },
        { id: 'vignette_crisis', kind: 'crisis', mod: VigMod, h: 96, expectHd: true, frames: 6, parsed: { vignetteType: 'crisis', title: '深渊裂隙扩张', vignetteData: { base: '生命值', cur: 12, max: 100, prev: 82, stamp: 'WARNING' } }, scene: { loc: '废墟钟楼', floorId: -1 } },
        { id: 'vignette_rest', kind: 'rest', mod: VigMod, h: 96, expectHd: true, frames: 6, parsed: { vignetteType: 'rest', title: '篝火休整', vignetteData: { hpUp: 45, mpUp: 20, clearedDebuff: 1, allies: [PROBE_HERO_NAME, '凯恩'], stamp: 'RESTED' } }, scene: { loc: '灰烬营地', floorId: -1 } },
        { id: 'vignette_quest', kind: 'quest', mod: VigMod, h: 96, expectHd: false, frames: 6, parsed: { vignetteType: 'quest', title: '新委托：钟楼守望', vignetteData: { title: '调查午夜钟声', sub: '前往钟楼顶层', stamp: 'QUEST' } }, scene: { loc: '钟楼广场', floorId: -1 } },
        { id: 'vignette_arrival', kind: 'arrival', mod: VigMod, h: 96, expectHd: true, frames: 6, parsed: { vignetteType: 'location', title: '灰烬钟楼·顶层', vignetteData: { curLoc: '灰烬钟楼·顶层', prevLoc: '石阶回廊', locSummary: '寒风掠过断裂的齿轮与石像', stamp: 'ARRIVED' } }, scene: { loc: '灰烬钟楼·顶层', floorId: -1 } }
      ];

      const fpsSamples = [];
      let stIdx = 0;
      for (const sc of stageScenarios) {
        stIdx++;
        report.summary.stagesTotal++;
        setFabText(`📱 舞台 ${stIdx}/${stageScenarios.length}`);
        dockHdr.textContent = `舞台巡检 (${stIdx}/${stageScenarios.length}): ${sc.id}`;
        if (!K || typeof K.createStageController !== 'function' || !sc.mod) {
          check(`stage:${sc.id}`, false, 'module_missing');
          report.stages[sc.id] = { ok: false, reason: 'module_missing' };
          continue;
        }
        dockSlot.style.height = sc.h + 'px';
        const data = sc.mod.normalizeData(sc.kind, sc.parsed, sc.scene, { hostWin: hw, floorId: -1, statData, rawStat: statData, isStudio: false });
        const ctrl = K.createStageController(dockSlot, sc.h, sc.mod, () => data, null, null, { autoPlay: false, eagerPaint: true, isStudio: false });
        const canvas = dockSlot.querySelector('canvas');
        const durMs = (typeof ctrl.durMs === 'number' && ctrl.durMs > 0) ? ctrl.durMs : 4000;

        curRec = { sprites: [], blits: [], texts: [] };
        recordingCanvas = canvas;
        const t0 = await nextRaf(hw);
        let tLast = t0;
        for (let i = 0; i <= sc.frames; i++) {
          ctrl.simMs = Math.round((durMs * i) / sc.frames);
          ctrl.drawFrame(false);
          tLast = await nextRaf(hw);
        }
        recordingCanvas = null;

        const elapsedMs = Math.max(1, tLast - t0);
        const fps = Number((((sc.frames + 1) * 1000) / elapsedMs).toFixed(1));
        fpsSamples.push(fps);

        const slotOverflow = dockSlot.scrollWidth > dockSlot.clientWidth + 1;
        const pageOverflow = doc.documentElement.scrollWidth > doc.documentElement.clientWidth + 1;
        let nonInt = 0, oobSp = 0, oobTx = 0, maxShakeX = 0, maxShakeY = 0;
        let firstOob = null;
        for (const b of curRec.blits) {
          maxShakeX = Math.max(maxShakeX, Math.abs(b.x));
          maxShakeY = Math.max(maxShakeY, Math.abs(b.y));
        }
        for (const s of curRec.sprites) {
          if (Math.abs(s.x - Math.round(s.x)) > 1e-3 || Math.abs(s.y - Math.round(s.y)) > 1e-3) nonInt++;
          if (s.x < -1.5 || s.x + s.w > s.stageW + 1.5 || s.y < -2.5 || s.y + s.h > s.stageH + 2.5) {
            oobSp++;
            if (!firstOob) firstOob = { x: +s.x.toFixed(1), y: +s.y.toFixed(1), w: +s.w.toFixed(1), h: +s.h.toFixed(1), sw: Math.round(s.stageW), sh: Math.round(s.stageH) };
          }
        }
        for (const tx of curRec.texts) {
          if (tx.x < -2 || tx.x > tx.stageW + 2 || tx.y < -2 || tx.y > tx.stageH + 2) {
            oobTx++;
            if (!firstOob) firstOob = { txt: tx.txt, x: +tx.x.toFixed(1), y: +tx.y.toFixed(1), sw: Math.round(tx.stageW), sh: Math.round(tx.stageH) };
          }
        }
        const hdOk = sc.expectHd ? curRec.sprites.length > 0 : curRec.texts.length > 0;
        const shakeOk = maxShakeX <= 10 && maxShakeY <= 8;
        const stageOk = !slotOverflow && !pageOverflow && hdOk && nonInt === 0 && oobSp === 0 && oobTx === 0 && shakeOk;
        check(`stage:${sc.id}`, stageOk, stageOk ? '' : JSON.stringify({ slotOverflow, pageOverflow, hdOk, nonInt, oobSp, oobTx, maxShakeX, maxShakeY, firstOob }));
        if (stageOk) report.summary.stagesPass++;

        report.stages[sc.id] = {
          ok: stageOk,
          w: Math.round(dockSlot.getBoundingClientRect().width),
          h: sc.h,
          fps,
          sp: curRec.sprites.length,
          nonInt,
          oob: oobSp + oobTx,
          shake: `${Math.round(maxShakeX)}x${Math.round(maxShakeY)}`
        };
        if (firstOob) report.stages[sc.id].firstOob = firstOob;

        try { ctrl.destroy(); } catch (_) {}
      }

      report.summary.avgFps = fpsSamples.length
        ? Number((fpsSamples.reduce((a, b) => a + b, 0) / fpsSamples.length).toFixed(1))
        : 0;

      // 销毁临时舞台槽再进入工坊巡检
      if (dockEl && dockEl.parentNode) dockEl.parentNode.removeChild(dockEl);
      dockEl = null;

      // ==================== PART B: 工坊层自动巡检（04 + 05） ====================
      setFabText('📱 巡检: 工坊');
      const hostStyleBefore = doc.documentElement.style.cssText;

      // 注入宿主圆角哨兵验证 CSS 作用域零污染
      sentinelEl = doc.createElement('div');
      sentinelEl.id = SENTINEL_ID;
      sentinelEl.style.cssText = 'position:fixed;left:-9999px;top:0;width:24px;height:24px;border-radius:12px;pointer-events:none;';
      doc.body.appendChild(sentinelEl);

      // 临时挂接 keydown & ResizeObserver 泄漏计数
      if (DocProto && origDocAdd && origDocRem) {
        DocProto.addEventListener = function(type, fn, o) {
          if (type === 'keydown') docKeydownDelta++;
          return origDocAdd.call(this, type, fn, o);
        };
        DocProto.removeEventListener = function(type, fn, o) {
          if (type === 'keydown') docKeydownDelta--;
          return origDocRem.call(this, type, fn, o);
        };
      }
      if (hw && OrigRO) {
        hw.ResizeObserver = class extends OrigRO {
          constructor(cb) { super(cb); roCreated++; }
          disconnect() { roDisconnected++; return super.disconnect(); }
        };
      }

      if (Asm && typeof Asm.openStudio === 'function' && Frontend) {
        const openRes = Asm.openStudio({ document: doc });
        await sleep(100);
        const overlay = doc.getElementById('mvu-theater-assembly-studio-overlay');
        const rootEl = doc.getElementById('mvu-workshop-frontend-root');
        const shell = rootEl && rootEl.querySelector('.shell');
        const vpW = (hw && hw.innerWidth) || doc.documentElement.clientWidth || 375;
        const vvNow = hw && hw.visualViewport;
        const vvHNow = vvNow ? Math.round(vvNow.height) : Math.round((hw && hw.innerHeight) || 640);

        const openedOk = Boolean(openRes && openRes.ok && overlay && rootEl && shell);
        check('ws:open', openedOk, openedOk ? '' : 'openStudio_failed');

        if (openedOk) {
          const topbarCount = overlay.querySelectorAll('.topbar, header').length;
          const singleOverlayChild = overlay.children.length === 1;
          const embeddedCls = rootEl.classList.contains('mvu-ws-embedded');
          check('ws:single_topbar', topbarCount === 1 && singleOverlayChild && embeddedCls, `topbars=${topbarCount},children=${overlay.children.length},emb=${embeddedCls}`);

          const closeBtn = doc.getElementById('mvu-ws-close-btn');
          const cbR = closeBtn ? closeBtn.getBoundingClientRect() : null;
          const hitEl = cbR ? doc.elementFromPoint(cbR.left + cbR.width * 0.5, cbR.top + cbR.height * 0.5) : null;
          const closeBtnOk = Boolean(cbR && cbR.width >= 32 && cbR.height >= 22 && cbR.right <= vpW + 1 && cbR.top >= 0 && (hitEl === closeBtn || (closeBtn && closeBtn.contains(hitEl))));
          check('ws:close_btn', closeBtnOk, closeBtnOk ? '' : `rect=${cbR ? Math.round(cbR.width) + 'x' + Math.round(cbR.height) : 'null'}`);

          const sentinelRadius = hw && typeof hw.getComputedStyle === 'function' ? hw.getComputedStyle(sentinelEl).borderRadius : '12px';
          const hostStyleClean = doc.documentElement.style.cssText === hostStyleBefore;
          check('ws:host_css_isolated', hostStyleClean && sentinelRadius === '12px', `styleClean=${hostStyleClean},radius=${sentinelRadius}`);

          const auditShell = (tag) => {
            const docOvf = doc.documentElement.scrollWidth > doc.documentElement.clientWidth + 1;
            const shOvf = shell.scrollWidth > shell.clientWidth + 1;
            const badCtrls = [];
            shell.querySelectorAll('button, select, input, textarea').forEach(el => {
              const r = el.getBoundingClientRect();
              if (r.width === 0 || r.height === 0) return;
              if (r.left < -1.5 || r.right > vpW + 1.5) {
                badCtrls.push({ id: el.id || el.className, l: +r.left.toFixed(1), r: +r.right.toFixed(1) });
              }
            });
            const ok = !docOvf && !shOvf && badCtrls.length === 0;
            check(`ws:${tag}`, ok, ok ? '' : JSON.stringify({ docOvf, shOvf, shW: shell.clientWidth, shSW: shell.scrollWidth, badCtrls: badCtrls.slice(0, 2) }));
            return { ok, w: shell.clientWidth, sw: shell.scrollWidth, bad: badCtrls.length };
          };

          // 4 页签巡检
          report.workshop.pages = {};
          for (const pid of ['bible', 'theater', 'freedraw', 'worldpack']) {
            const b = rootEl.querySelector(`[data-page-btn="${pid}"]`);
            if (b) b.click();
            await sleep(70);
            report.workshop.pages[pid] = auditShell(`page_${pid}`);
          }

          // 5 剧场预览模式巡检
          const thBtn = rootEl.querySelector('[data-page-btn="theater"]');
          if (thBtn) thBtn.click();
          await sleep(70);
          const modeBar = doc.getElementById('theater-mode-bar');
          if (modeBar) check('ws:theater_mode_bar', modeBar.scrollWidth <= modeBar.clientWidth + 1, `${modeBar.scrollWidth}>${modeBar.clientWidth}`);
          report.workshop.theaterModes = {};
          for (const mode of ['character', 'combat', 'check', 'loot', 'vignette']) {
            const mb = rootEl.querySelector(`[data-theater-mode="${mode}"]`);
            if (mb) mb.click();
            await sleep(90);
            const info = auditShell(`theater_${mode}`);
            const scEl = doc.getElementById(mode === 'character' ? 'char-stage' : 'theater-ext-stage');
            const cv = scEl && scEl.querySelector('canvas');
            const cvOk = Boolean(cv && cv.width > 0 && cv.height > 0);
            check(`ws:theater_${mode}_cv`, cvOk, cvOk ? '' : 'empty_canvas');
            report.workshop.theaterModes[mode] = { ...info, cv: cv ? `${cv.width}x${cv.height}` : 'none' };
          }

          // 32x32 画板 Fit & 10x 滚动左右可达性巡检
          const fdPageBtn = rootEl.querySelector('[data-page-btn="freedraw"]');
          if (fdPageBtn) fdPageBtn.click();
          await sleep(80);
          if (FreeDraw && typeof FreeDraw.loadRig === 'function' && typeof FreeDraw.makeBlankRig === 'function') {
            FreeDraw.loadRig(FreeDraw.makeBlankRig('32x32探针', 32));
            await sleep(60);
          }
          const fdWrap = doc.getElementById('fd-board-wrap');
          const fdCanvas = doc.getElementById('fd-canvas');
          if (fdWrap && fdCanvas) {
            const wR = fdWrap.getBoundingClientRect();
            const fitR = fdCanvas.getBoundingClientRect();
            const fitSquare = Math.abs(fitR.width - fitR.height) <= 1.5;
            const fitInside = fitR.width <= wR.width + 1.5 && fitR.left >= wR.left - 1.5 && fitR.right <= wR.right + 1.5;
            check('ws:fd32_fit', fitSquare && fitInside, `fit=${Math.round(fitR.width)}x${Math.round(fitR.height)},wrap=${Math.round(wR.width)}`);

            const btn10 = rootEl.querySelector('[data-fd-zoom="10"]');
            if (btn10) btn10.click();
            await sleep(70);
            const z10R = fdCanvas.getBoundingClientRect();
            fdWrap.scrollLeft = 0;
            const leftR = fdCanvas.getBoundingClientRect();
            const leftOk = leftR.left >= wR.left - 1.5;
            const maxSc = Math.max(0, fdWrap.scrollWidth - fdWrap.clientWidth);
            fdWrap.scrollLeft = maxSc;
            const rightR = fdCanvas.getBoundingClientRect();
            const rightOk = rightR.right <= wR.right + 2.5;
            check('ws:fd32_10x_scroll', Math.round(z10R.width) === 320 && leftOk && rightOk, `z10=${Math.round(z10R.width)},maxSc=${maxSc},L=${leftOk},R=${rightOk}`);

            const btnFit = rootEl.querySelector('[data-fd-zoom="fit"]');
            if (btnFit) btnFit.click();
            report.workshop.freedraw32 = {
              wrapW: Math.round(wR.width),
              fit: `${Math.round(fitR.width)}x${Math.round(fitR.height)}`,
              z10: `${Math.round(z10R.width)}x${Math.round(z10R.height)}`,
              maxSc, leftOk, rightOk
            };
          }

          // img2rig 弹窗与 visualViewport 底部按钮防遮挡校验
          const bibleBtn = rootEl.querySelector('[data-page-btn="bible"]');
          if (bibleBtn) bibleBtn.click();
          await sleep(60);
          const openImgBtn = doc.getElementById('btn-wizard-img2rig');
          if (openImgBtn) openImgBtn.click();
          await sleep(80);
          const imgMask = doc.getElementById('img2rig-modal');
          const imgModal = imgMask && imgMask.querySelector('.modal');
          if (imgMask && imgModal) {
            const mR = imgModal.getBoundingClientRect();
            const vvCur = hw && hw.visualViewport;
            const vvH = vvCur ? Math.round(vvCur.height) : vvHNow;
            const vvTop = vvCur ? Math.round(vvCur.offsetTop || 0) : 0;
            const vvBot = vvTop + vvH;
            const sIds = ['img2rig-grid-size', 'img2rig-max-colors', 'img2rig-split-mode'];
            const selWs = sIds.map(id => { const el = doc.getElementById(id); return el ? Math.round(el.getBoundingClientRect().width) : 0; });
            const modalNoOvf = imgModal.scrollWidth <= imgModal.clientWidth + 1 && mR.right <= vpW + 1.5;

            // 先检初始视口位置，再滚动弹窗到底部检按钮是否完全落于 visualViewport.height 内部
            const btnSend = doc.getElementById('btn-img2rig-send-subapi');
            const btnApply = doc.getElementById('btn-img2rig-apply');
            const btnPart = doc.getElementById('btn-img2rig-partlib');
            const beforeBot = btnPart ? Math.round(btnPart.getBoundingClientRect().bottom) : Math.round(mR.bottom);
            imgModal.scrollTop = imgModal.scrollHeight;
            await sleep(40);
            const sendBot = btnSend ? Math.round(btnSend.getBoundingClientRect().bottom) : 0;
            const applyBot = btnApply ? Math.round(btnApply.getBoundingClientRect().bottom) : 0;
            const partBot = btnPart ? Math.round(btnPart.getBoundingClientRect().bottom) : 0;
            const maxBtnBot = Math.max(sendBot, applyBot, partBot);
            const inVV = maxBtnBot > 0 && maxBtnBot <= vvBot + 1 && Math.round(mR.bottom) <= vvBot + 1;
            report.summary.img2rigBottomSafe = inVV;
            check('ws:img2rig_modal_layout', modalNoOvf && selWs.every(w => w >= 56), `mW=${Math.round(mR.width)},mSW=${imgModal.scrollWidth},sels=${selWs.join(',')}`);
            check('ws:img2rig_bottom_in_vv', inVV, `maxBtnBot=${maxBtnBot},modalBot=${Math.round(mR.bottom)},vvBot=${vvBot},beforeScrollBot=${beforeBot}`);
            report.workshop.img2rig = {
              modalW: Math.round(mR.width), modalBot: Math.round(mR.bottom),
              vvH, vvBot, beforeBot, sendBot, applyBot, partBot, inVV, selWs
            };
            const closeImgBtn = doc.getElementById('btn-img2rig-close');
            if (closeImgBtn) closeImgBtn.click();
            await sleep(40);
          }

          // 关闭工坊并验证 DOM / 样式 / 监听器零残留
          if (closeBtn) closeBtn.click();
          else if (typeof Asm.closeStudio === 'function') Asm.closeStudio();
          await sleep(90);

          const ovGone = !doc.getElementById('mvu-theater-assembly-studio-overlay');
          const rtGone = !doc.getElementById('mvu-workshop-frontend-root');
          const stGone = !doc.getElementById('mvu-workshop-frontend-style');
          const unmounted = typeof Frontend.isMounted === 'function' ? !Frontend.isMounted() : true;
          const hostStyleAfterClose = doc.documentElement.style.cssText === hostStyleBefore;
          const roLeak = Math.max(0, roCreated - roDisconnected);
          const kdLeak = Math.max(0, docKeydownDelta);
          report.summary.leaks = roLeak + kdLeak;
          check('ws:teardown_dom', ovGone && rtGone && stGone && unmounted && hostStyleAfterClose, `ov=${ovGone},rt=${rtGone},st=${stGone},unm=${unmounted},host=${hostStyleAfterClose}`);
          check('ws:teardown_leaks', roLeak === 0 && kdLeak === 0, `roLeak=${roLeak},kdLeak=${kdLeak}`);
          report.workshop.teardown = {
            topbarCount, closeBtnBox: cbR ? `${Math.round(cbR.width)}x${Math.round(cbR.height)}` : 'none',
            sentinelRadius, ovGone, rtGone, stGone, unmounted, roLeak, kdLeak
          };
        }
        report.summary.workshopPass = !report.failures.some(f => f.startsWith('ws:'));
      } else {
        check('ws:available', false, 'missing_assembly_or_frontend');
      }
    } catch (err) {
      report.failures.push('exception: ' + String(err && err.message || err));
    } finally {
      recordingCanvas = null;
      curRec = null;
      // 100% 还原所有临时原型钩子与临时 DOM / 临时木牌
      try { if (C2D && origDrawImage) C2D.drawImage = origDrawImage; } catch (_) {}
      try { if (C2D && origFillText) C2D.fillText = origFillText; } catch (_) {}
      try { if (DocProto && origDocAdd) DocProto.addEventListener = origDocAdd; } catch (_) {}
      try { if (DocProto && origDocRem) DocProto.removeEventListener = origDocRem; } catch (_) {}
      try { if (hw && OrigRO) hw.ResizeObserver = OrigRO; } catch (_) {}
      try { if (dockEl && dockEl.parentNode) dockEl.parentNode.removeChild(dockEl); } catch (_) {}
      try { if (sentinelEl && sentinelEl.parentNode) sentinelEl.parentNode.removeChild(sentinelEl); } catch (_) {}
      if (probeSpriteRegistered) {
        try {
          if (CharMod && typeof CharMod.removeFromSpriteBank === 'function') CharMod.removeFromSpriteBank(PROBE_HERO_NAME);
          else if (Bridge && typeof Bridge.removeSpriteToken === 'function') Bridge.removeSpriteToken(PROBE_HERO_NAME);
        } catch (_) {}
      }
      setFabText(origFabText);
      _running = false;
    }

    report.allPass = report.failures.length === 0 && report.summary.totalChecks > 0;
    if (opts.showModal !== false) {
      try { showResultOverlay(doc, hw, report); } catch (_) {}
    }
    return report;
  }

  function mountFab(preferredWin = null) {
    const hw = preferredWin || resolveHostWin();
    const doc = (hw && hw.document) || (typeof document !== 'undefined' ? document : null);
    if (!doc || !doc.body) return null;

    try {
      if (typeof hw[CLEANUP_KEY] === 'function') hw[CLEANUP_KEY]();
    } catch (_) {}

    try {
      const old = doc.getElementById(FAB_ID);
      if (old && old.parentNode) old.parentNode.removeChild(old);
    } catch (_) {}

    const btn = doc.createElement('button');
    btn.id = FAB_ID;
    btn.type = 'button';
    btn.textContent = '📱 探针自检';
    btn.title = '一键执行 MVU 移动端真机全链路自动化巡检';
    btn.style.cssText = 'position:fixed;right:8px;bottom:max(64px,calc(env(safe-area-inset-bottom,0px) + 56px));z-index:2147483050;appearance:none;border:1.5px solid #d2a34c;background:rgba(20,16,18,0.92);color:#fff3c8;padding:5px 9px;font:700 11px/1.2 system-ui,-apple-system,"PingFang SC",sans-serif;cursor:pointer;box-shadow:0 3px 10px rgba(0,0,0,0.65);border-radius:4px;opacity:0.9;';
    btn.addEventListener('click', () => { runProbe({ document: doc, showModal: true }); });
    doc.body.appendChild(btn);

    const cleanup = () => {
      try { if (btn && btn.parentNode) btn.parentNode.removeChild(btn); } catch (_) {}
      try { const m = doc.getElementById(MODAL_ID); if (m && m.parentNode) m.parentNode.removeChild(m); } catch (_) {}
      try { const d = doc.getElementById(DOCK_ID); if (d && d.parentNode) d.parentNode.removeChild(d); } catch (_) {}
    };
    try { hw[CLEANUP_KEY] = cleanup; } catch (_) {}
    return btn;
  }

  function install() {
    const hw = resolveHostWin();
    try { hw.__MVU_RUN_DEVICE_PROBE__ = runProbe; } catch (_) {}
    try { if (typeof globalThis !== 'undefined') globalThis.__MVU_RUN_DEVICE_PROBE__ = runProbe; } catch (_) {}

    if (typeof globalThis !== 'undefined' && globalThis.__MVU_ASSEMBLY_NO_AUTO_INIT__) return;
    const doc = (hw && hw.document) || (typeof document !== 'undefined' ? document : null);
    if (!doc) return;
    if (doc.body) {
      mountFab(hw);
    } else if (typeof doc.addEventListener === 'function') {
      doc.addEventListener('DOMContentLoaded', () => mountFab(hw), { once: true });
    }
  }

  try { install(); } catch (_) {}

  return Object.freeze({ PROBE_VER, runProbe, mountFab });
})();

