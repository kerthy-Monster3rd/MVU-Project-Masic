  /* ==================== 10. 握手监听、插件出口与生命周期 ==================== */
  const unsubs = [];
  let globalStatVer = 0;
  const floorStatVer = new Map();
  let globalTextVer = 0;
  const floorTextVer = new Map();
  const knownEmptyDeltaFloors = new Set();
  let isGenerating = false;
  let genWatchdogTimer = null;
  let genIdleTimer = null;
  let waitFallbackTimer = null;
  let waitFallbackDueTs = 0;
  let resizeStageTimer = null;
  let lastGenEndTs = 0;
  let lastWatchdogBumpTs = 0;
  const GEN_HARD_TIMEOUT_MS = 180000; // 3 分钟硬上限，兼容深度思考模型长时间静默推理
  const GEN_STREAM_IDLE_MS = 18000;   // 已开始吐字后若连续 18 秒无变动则兜底解锁
  function clearWaitFallbackScan() {
    clearTimeout(waitFallbackTimer);
    waitFallbackTimer = null;
    waitFallbackDueTs = 0;
  }
  function scheduleWaitFallbackScan(delay = 1550) {
    const safeDelay = Math.max(40, Number(delay) || 1550);
    const dueTs = Date.now() + safeDelay;
    if (waitFallbackTimer && waitFallbackDueTs > 0 && waitFallbackDueTs <= dueTs) return;
    clearTimeout(waitFallbackTimer);
    waitFallbackDueTs = dueTs;
    waitFallbackTimer = setTimeout(() => {
      waitFallbackTimer = null;
      waitFallbackDueTs = 0;
      if (isOwner() && !isGenerating) scheduleScanAll(30);
    }, safeDelay);
  }
  function resetGenWatchdogs(sawStreamActivity = false) {
    clearTimeout(genWatchdogTimer);
    genWatchdogTimer = setTimeout(() => {
      if (!isOwner() || !isGenerating) return;
      setGeneratingState(false);
      scheduleScanAll(80);
    }, GEN_HARD_TIMEOUT_MS);
    if (sawStreamActivity) {
      clearTimeout(genIdleTimer);
      genIdleTimer = setTimeout(() => {
        if (!isOwner() || !isGenerating) return;
        setGeneratingState(false);
        scheduleScanAll(80);
      }, GEN_STREAM_IDLE_MS);
    }
  }
  function setGeneratingState(flag) {
    const nextFlag = Boolean(flag);
    if (isGenerating && !nextFlag) lastGenEndTs = Date.now();
    isGenerating = nextFlag;
    lastWatchdogBumpTs = 0;
    clearTimeout(genWatchdogTimer);
    clearTimeout(genIdleTimer);
    if (isGenerating) {
      clearWaitFallbackScan();
      resetGenWatchdogs(false);
    }
  }
  function bumpFloorVer(floorId = null, clearEmptyCache = false) {
    if (typeof floorId === 'number' && floorId >= 0) {
      floorStatVer.set(floorId, (floorStatVer.get(floorId) || 0) + 1);
      knownEmptyDeltaFloors.delete(floorId);
    } else {
      globalStatVer += 1;
      floorStatVer.clear();
      if (clearEmptyCache) knownEmptyDeltaFloors.clear();
    }
  }
  function bumpTextVer(floorId = null) {
    if (typeof floorId === 'number' && floorId >= 0) {
      floorTextVer.set(floorId, (floorTextVer.get(floorId) || 0) + 1);
    } else {
      globalTextVer += 1;
      floorTextVer.clear();
    }
  }
  let hookedCoreRef = null;
  const coreUnsubs = [];
  let chatObserver = null;

  function clearCoreHooks() {
    while (coreUnsubs.length) { try { coreUnsubs.pop()(); } catch (_) {} }
    hookedCoreRef = null;
  }

  function tryHookCore() {
    const core = hostWin.__MVU_CORE__;
    if (!core?.on) return;
    if (hookedCoreRef === core) return;
    clearCoreHooks();
    hookedCoreRef = core;
    coreUnsubs.push(core.on('stat_updated', (payload) => {
      clearWaitFallbackScan();
      setGeneratingState(false);
      const fid = (typeof payload?.floorId === 'number' && payload.floorId >= 0) ? payload.floorId : null;
      // 级联全量重算广播 fid===null 时同步清空 knownEmptyDeltaFloors，杜绝历史层新爆战利品/升级卡被旧空缓存锁死
      bumpFloorVer(fid, fid === null);
      scheduleScanAll(40, false, fid);
    }));
    coreUnsubs.push(core.on('roster_changed', () => scheduleScanAll(40)));
    if (typeof core.registerTerminalAction === 'function') {
      coreUnsubs.push(core.registerTerminalAction('render', {
        label: '🎨 外观', slot: 'rail', order: 25,
        onClick: () => { consoleOpen = true; consoleOpenedAt = Date.now(); renderConsoleUI(); }
      }));
    }
    if (typeof core.registerBackupKey === 'function') {
      coreUnsubs.push(core.registerBackupKey(PREFS_KEY, {
        label: '视觉与皮肤偏好 (Render)',
        onImport: (_val, meta) => reloadConfigFromStorage(meta?.ts || 0)
      }));
      coreUnsubs.push(core.registerBackupKey(CUSTOM_RULES_KEY, {
        label: '自定义文字替换规则 (Render)',
        onImport: (_val, meta) => reloadConfigFromStorage(meta?.ts || 0)
      }));
    }
    clearTimeout(coreProbeTimer);
    coreProbeTimer = null;
    standaloneFabFallback = false;
    syncConsoleFabVisibility();
    bumpFloorVer(null, true);
    if (consoleOpen) renderConsoleUI();
  }

  function onCoreReady() { if (!isOwner()) return; tryHookCore(); scheduleScanAll(40); }
  function onSuiteConfigImported(ev) {
    if (!isOwner()) return;
    const keys = ev?.detail?.keys;
    if (!Array.isArray(keys) || keys.includes(PREFS_KEY) || keys.includes(CUSTOM_RULES_KEY)) {
      reloadConfigFromStorage(ev?.detail?.ts || 0);
    }
  }
  function onVisualViewportChange() {
    if (!isOwner()) return;
    syncConsoleViewport();
    clampFabPosition();
  }
  function onViewportResize() {
    if (!isOwner()) return;
    syncConsoleViewport();
    clampFabPosition();
    // R-3: 横竖屏/视口尺寸变更后合批刷新可见像素舞台缓存；仅在真实尺寸或 DPR 变化时重绘，防手机地址栏升降闪屏
    clearTimeout(resizeStageTimer);
    resizeStageTimer = setTimeout(() => {
      resizeStageTimer = null;
      if (!isOwner()) return;
      const dpr = Math.min(hostWin.devicePixelRatio || 1, 2);
      for (const ctrl of [...activeStageControllers]) {
        if (!ctrl.canvas || !ctrl.canvas.isConnected) {
          try { ctrl.destroy(); } catch (_) {}
          continue;
        }
        if (!ctrl.visible) {
          ctrl.invalidateLayout?.();
          continue;
        }
        const rect = ctrl.canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) continue;
        const nextW = Math.max(180, Math.round(rect.width));
        const nextH = Math.max(88, Math.round(rect.height));
        if (nextW === ctrl.cachedW && nextH === ctrl.cachedH && dpr === ctrl.cachedDpr && !ctrl.needsRealMeasure) {
          continue;
        }
        ctrl.invalidateLayout?.();
        if (ctrl.hasPainted || ctrl.needsRealMeasure) ctrl.drawFrame(true);
      }
    }, 100);
  }

  function boot() {
    if (!isOwner()) return;
    injectGlobalHideCSS();
    mountConsole();
    tryHookCore();
    // R-1: 单装脱离核心引擎时 1.5s 自动显现独立浮球，避免手机端找不到皮肤/开关控制台
    clearTimeout(coreProbeTimer);
    if (!CoreBridge.isConnected()) {
      coreProbeTimer = setTimeout(() => {
        coreProbeTimer = null;
        if (!isOwner() || CoreBridge.isConnected()) return;
        standaloneFabFallback = true;
        syncConsoleFabVisibility();
      }, 1500);
    }
    hostWin.addEventListener('mvu:core-ready', onCoreReady);
    hostWin.addEventListener('mvu:suite-config-imported', onSuiteConfigImported);
    hostWin.addEventListener('resize', onViewportResize);
    hostWin.addEventListener('orientationchange', onViewportResize);
    if (hostWin.visualViewport) {
      hostWin.visualViewport.addEventListener('resize', onVisualViewportChange);
      hostWin.visualViewport.addEventListener('scroll', onVisualViewportChange);
    }
    scheduleScanAll(150);

    // R-3: 优先走 STREAM_TOKEN_RECEIVED 续期流式看门狗，免除全聊天树 characterData 监听开销
    let hasStreamTokenEvent = false;
    if (typeof eventOn === 'function' && typeof tavern_events !== 'undefined') {
      if (tavern_events.STREAM_TOKEN_RECEIVED) {
        hasStreamTokenEvent = true;
        const streamEv = tavern_events.STREAM_TOKEN_RECEIVED;
        const onStreamToken = () => {
          if (!isOwner() || !isGenerating) return;
          const now = Date.now();
          if (now - lastWatchdogBumpTs < 1000) return;
          lastWatchdogBumpTs = now;
          resetGenWatchdogs(true);
        };
        const maybeStreamUnsub = eventOn(streamEv, onStreamToken);
        unsubs.push(() => {
          try {
            if (typeof maybeStreamUnsub === 'function') maybeStreamUnsub();
            else if (typeof eventRemoveListener === 'function') eventRemoveListener(streamEv, onStreamToken);
          } catch (_) {}
        });
      }
      ['GENERATION_STARTED', 'GENERATION_STOPPED', 'GENERATION_ENDED', 'MESSAGE_RECEIVED', 'CHARACTER_MESSAGE_RENDERED', 'MESSAGE_UPDATED', 'MESSAGE_EDITED', 'MESSAGE_SWIPED', 'CHAT_CHANGED', 'MESSAGE_DELETED'].forEach(ev => {
        const evName = tavern_events[ev];
        if (!evName) return;
        const handler = (arg0, _arg1, dryRun) => {
          if (!isOwner()) return;
          if (ev === 'GENERATION_STARTED') {
            if (!dryRun && arg0 !== 'quiet' && arg0 !== 'impersonate') setGeneratingState(true);
            return;
          }
          if (ev === 'GENERATION_ENDED' || ev === 'GENERATION_STOPPED' || ev === 'MESSAGE_RECEIVED' || ev === 'CHAT_CHANGED') {
            if (ev !== 'CHAT_CHANGED') lastGenEndTs = Date.now();
            setGeneratingState(false);
          }
          const hasValidId = arg0 !== null && arg0 !== undefined && arg0 !== '' && Number.isInteger(Number(arg0)) && Number(arg0) >= 0;
          if (ev === 'MESSAGE_EDITED' || ev === 'MESSAGE_SWIPED') {
            if (hasValidId) {
              const targetId = Number(arg0);
              invalidateRawBlockCache(targetId);
              bumpFloorVer(targetId);
              bumpTextVer(targetId);
              scheduleScanAll(70, false, targetId);
              return;
            }
            invalidateRawBlockCache();
            bumpFloorVer(null);
            bumpTextVer(null);
          } else if (ev === 'MESSAGE_UPDATED' || ev === 'CHARACTER_MESSAGE_RENDERED') {
            if (hasValidId) {
              const targetId = Number(arg0);
              if (ev === 'MESSAGE_UPDATED') invalidateRawBlockCache(targetId);
              bumpTextVer(targetId);
              scheduleScanAll(70, false, targetId);
              return;
            }
          } else if (ev === 'CHAT_CHANGED') {
            lastKnownAiCount = -1;
            invalidateRawBlockCache();
            bumpFloorVer(null, true);
            bumpTextVer(null);
          } else if (ev === 'MESSAGE_DELETED') {
            lastKnownAiCount = -1;
            invalidateRawBlockCache();
            bumpFloorVer(null, true);
            bumpTextVer(null);
          }
          scheduleScanAll(70);
        };
        const maybeUnsub = eventOn(evName, handler);
        unsubs.push(() => {
          try {
            if (typeof maybeUnsub === 'function') maybeUnsub();
            else if (typeof eventRemoveListener === 'function') eventRemoveListener(evName, handler);
          } catch (_) {}
        });
      });
    }

    const chatEl = hostDoc.getElementById('chat');
    if (chatEl && typeof MutationObserver !== 'undefined') {
      chatObserver = new MutationObserver((mutations) => {
        if (!isOwner()) return;
        if (isGenerating) {
          // R-2: 流式吐字期 1000ms 节流续期看门狗，杜绝逐字重建定时器导致手机发热掉帧
          const now = Date.now();
          if (now - lastWatchdogBumpTs < 1000) return;
          for (const m of mutations) {
            const tgt = m.target && m.target.nodeType === 1 ? m.target : m.target?.parentElement;
            if (tgt && tgt.closest('.mvu-re-host, .mvu-cr-node')) continue;
            lastWatchdogBumpTs = now;
            resetGenWatchdogs(true);
            break;
          }
          return;
        }
        let shouldScan = false;
        for (const m of mutations) {
          if (m.target === chatEl) { shouldScan = true; break; }
          const tgt = m.target && m.target.nodeType === 1 ? m.target : m.target?.parentElement;
          if (!tgt || tgt.closest('.mvu-re-host, .mvu-cr-node')) continue;
          if (m.addedNodes && m.addedNodes.length > 0) {
            for (const n of m.addedNodes) {
              if (n.nodeType !== 1) continue;
              if (n.classList?.contains('mvu-re-host') || n.classList?.contains('mvu-cr-node')) continue;
              if (n.classList?.contains('mvu-slot') || n.classList?.contains('custom-mvu-slot') || n.querySelector?.('.mvu-slot, .custom-mvu-slot')) {
                shouldScan = true;
                break;
              }
            }
          }
          if (shouldScan) break;
        }
        if (shouldScan) scheduleScanAll(140);
      });
      chatObserver.observe(chatEl, hasStreamTokenEvent ? { childList: true, subtree: true } : { childList: true, subtree: true, characterData: true });
    }
  }

  hostWin.__MVU_RENDER__ = {
    version: RENDER_VER,
    registerRule,
    registerCardSkin,
    syncCardSkins: () => syncCardSkins(true),
    onShadowMounted,
    getActiveCardSkin: getActiveExternalCardSkinInfo,
    registerTheaterLayer,
    unregisterTheaterLayer(id) {
      if (THEATER_LAYERS.delete(id)) {
        PixelTheaterHook.version += 1;
        scheduleScanAll(20, true);
      }
    },
    registerSpritePack,
    inferActorArchetype,
    resolveSprite,
    buildTheaterScene,
    setPixelTheater(fn) {
      PixelTheaterHook.mount = typeof fn === 'function' ? fn : null;
      PixelTheaterHook.hasCustom = typeof fn === 'function';
      PixelTheaterHook.version += 1;
      scheduleScanAll(10, true);
    },
    getThemes: () => Object.entries(THEMES).map(([key, t]) => ({ key, name: t.name })),
    getPrefs: () => ({ ...PREFS, customRuleCount: CUSTOM_RULES.length }),
    setPref: (key, val) => {
      const ALLOWED_BOOL = new Set(['enableHud', 'enableFight', 'enableLoot', 'enableCharacter', 'enablePixelTheater', 'theaterAutoPlay', 'showConsoleBtn', 'enableCustomRegex']);
      const ALLOWED_DEPTH = new Set(['hudMaxDepth', 'panelMaxDepth', 'charMaxDepth']);
      if (key === 'theme') {
        if (!THEMES[val]) return false;
        PREFS.theme = val;
      } else if (ALLOWED_BOOL.has(key)) {
        PREFS[key] = Boolean(val);
      } else if (ALLOWED_DEPTH.has(key)) {
        const n = Math.floor(Number(val));
        if (!Number.isFinite(n)) return false;
        PREFS[key] = Math.max(0, Math.min(98, n));
      } else if (key === 'customRegexMaxDepth') {
        const n = Math.floor(Number(val));
        if (!Number.isFinite(n)) return false;
        PREFS.customRegexMaxDepth = Math.max(0, Math.min(99, n));
      } else {
        return false;
      }
      saveJson(PREFS_KEY, PREFS);
      injectGlobalHideCSS();
      syncCardSkins();
      if (consoleOpen) renderConsoleUI();
      scheduleScanAll(10, true);
      return true;
    },
    refresh: () => { setGeneratingState(false); lastKnownAiCount = -1; invalidateRawBlockCache(); bumpFloorVer(null, true); bumpTextVer(null); scheduleScanAll(10, true); },
    openConsole: () => { consoleOpen = true; consoleOpenedAt = Date.now(); renderConsoleUI(); }
  };
  try { hostWin.dispatchEvent(new CustomEvent('mvu:render-ready', { detail: { version: RENDER_VER } })); } catch (_) {}

  hostWin.__MVU_RENDER_CLEANUP__ = () => {
    clearTimeout(coreProbeTimer);
    coreProbeTimer = null;
    standaloneFabFallback = false;
    clearTimeout(scanTimer);
    clearTimeout(genWatchdogTimer);
    clearTimeout(genIdleTimer);
    clearWaitFallbackScan();
    clearTimeout(resizeStageTimer);
    isGenerating = false;
    lastKnownAiCount = -1;
    rawBlockCacheByFloor.clear();
    floorTextVer.clear();
    for (const ctrl of [...activeStageControllers]) { try { ctrl.destroy(); } catch (_) {} }
    activeStageControllers.clear();
    for (const customCtrl of [...activeCustomStages]) { try { customCtrl.destroy(); } catch (_) {} }
    activeCustomStages.clear();
    if (stageIO) { try { stageIO.disconnect(); } catch (_) {} stageIO = null; }
    if (activeDragCleanup) activeDragCleanup();
    CARD_SKIN_REGISTRY.clear();
    SHADOW_MOUNT_LISTENERS.clear();
    skinSheetCache.clear();
    try { hostDoc.removeEventListener('DOMContentLoaded', boot); } catch (_) {}
    hostWin.removeEventListener('mvu:core-ready', onCoreReady);
    hostWin.removeEventListener('mvu:suite-config-imported', onSuiteConfigImported);
    hostWin.removeEventListener('resize', onViewportResize);
    hostWin.removeEventListener('orientationchange', onViewportResize);
    if (hostWin.visualViewport) {
      hostWin.visualViewport.removeEventListener('resize', onVisualViewportChange);
      hostWin.visualViewport.removeEventListener('scroll', onVisualViewportChange);
    }
    if (chatObserver) chatObserver.disconnect();
    clearCoreHooks();
    while (unsubs.length) { try { unsubs.pop()(); } catch (_) {} }
    hostDoc.getElementById(GLOBAL_STYLE_ID)?.remove();
    hostDoc.querySelectorAll('#chat .mvu-re-host').forEach(elNode => {
      if (elNode.shadowRoot) destroyStagesIn(elNode.shadowRoot);
      elNode.remove();
    });
    hostDoc.querySelectorAll('#chat .mes_text').forEach(mt => {
      const crNodes = mt.querySelectorAll('.mvu-cr-node[data-orig-text]');
      if (crNodes.length > 0) {
        crNodes.forEach(sp => sp.replaceWith(hostDoc.createTextNode(sp.dataset.origText)));
        mt.normalize();
      }
      mt.querySelectorAll('.mvu-cr-stamp').forEach(el => el.remove());
      delete mt.dataset.mvuCrActive;
      delete mt.dataset.mvuCrSig;
      delete mt.dataset.mvuCrPostLen;
    });
    consoleHost?.remove();
    consoleHost = null; consoleShadow = null; consoleFab = null; consoleMask = null; advFoldOpen = false;
  };

  if (hostDoc.readyState === 'loading') hostDoc.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
