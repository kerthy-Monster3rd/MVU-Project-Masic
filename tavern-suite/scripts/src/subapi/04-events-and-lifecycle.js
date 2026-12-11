  /* ==================== 10. 零冲突事件握手与生命周期 ==================== */

  const unsubs = [];
  const coreUnsubs = [];
  let hookedCoreRef = null;
  let coreActionUnsub = null;

  function clearCoreHooks() {
    if (typeof coreActionUnsub === 'function') { try { coreActionUnsub(); } catch (_) {} coreActionUnsub = null; }
    while (coreUnsubs.length) { try { coreUnsubs.pop()(); } catch (_) {} }
    hookedCoreRef = null;
  }

  function syncCoreTerminalAction() {
    const core = hostWin.__MVU_CORE__;
    if (!core || typeof core.registerTerminalAction !== 'function') return;
    if (typeof coreActionUnsub === 'function') { try { coreActionUnsub(); } catch (_) {} coreActionUnsub = null; }
    const lbl = CFG.enabled ? (CFG.paused ? '⏸ 副API:暂停' : '⚡ 副API:开') : '⚡ 副API';
    const cls = CFG.enabled ? (CFG.paused ? '' : 'cyan') : '';
    coreActionUnsub = core.registerTerminalAction('subapi', {
      label: lbl,
      btnClass: cls,
      slot: 'ops',
      order: 15,
      onClick: () => openModal('main')
    });
  }

  function tryHookCore() {
    const core = hostWin.__MVU_CORE__;
    if (!core || hookedCoreRef === core) return;
    clearCoreHooks();
    hookedCoreRef = core;
    syncCoreTerminalAction();
    if (typeof core.registerBackupKey === 'function') {
      coreUnsubs.push(core.registerBackupKey(CONFIG_KEY, {
        label: '副 API 配置与提示词 (SubAPI)',
        sanitizeExport: (cloned, { stripApiKey }) => {
          if (stripApiKey && isPlainObj(cloned) && typeof cloned.apiKey === 'string' && cloned.apiKey) {
            cloned.apiKey = '';
          }
          return cloned;
        },
        beforeImport: (incoming, cur) => {
          if (isPlainObj(incoming) && !incoming.apiKey && isPlainObj(cur) && typeof cur.apiKey === 'string' && cur.apiKey) {
            incoming.apiKey = cur.apiKey;
          }
          return incoming;
        },
        onImport: (_val, meta) => reloadConfigFromStorage(meta?.ts || 0)
      }));
    }
    clearTimeout(coreProbeTimer);
    coreProbeTimer = null;
    standaloneFabFallback = false;
    syncFabVisibility();
  }

  function onCoreReady() { if (isOwner()) tryHookCore(); }
  function onSuiteConfigImported(ev) {
    if (!isOwner()) return;
    const keys = ev?.detail?.keys;
    if (!Array.isArray(keys) || keys.includes(CONFIG_KEY)) {
      reloadConfigFromStorage(ev?.detail?.ts || 0);
    }
  }
  function onViewportChange() {
    if (!isOwner()) return;
    syncBackdropViewport();
    applyFabPosition();
  }

  function bindTavernEvent(evName, fn) {
    if (!evName || typeof eventOn !== 'function') return;
    const maybeUnsub = eventOn(evName, fn);
    unsubs.push(() => {
      try {
        if (typeof maybeUnsub === 'function') maybeUnsub();
        else if (typeof eventRemoveListener === 'function') eventRemoveListener(evName, fn);
      } catch (_) {}
    });
  }

  if (typeof tavern_events !== 'undefined') {
    bindTavernEvent(tavern_events.CHAT_CHANGED, () => {
      if (!isOwner()) return;
      abortInFlight('chat_changed');
      if (modalOpen) closeModal();
      lastWbScan = null;
      lastRegexScan = null;
      warnedUninitForSession = false;
      lastAiFloorMetaList = [];
      uiSelectedFloor = -1;
      uiRangeStart = -1;
      scanWorldbooksReadOnly().catch(() => {});
    });

    bindTavernEvent(tavern_events.MESSAGE_DELETED, () => {
      if (!isOwner()) return;
      abortInFlight('message_deleted');
    });

    bindTavernEvent(tavern_events.GENERATION_STARTED, (type, _opts, dryRun) => {
      if (!isOwner() || dryRun || selfGenCount > 0 || type === 'quiet' || type === 'impersonate') return;
      clearTimeout(continueCheckTimer);
      continueCheckTimer = null;

      if (type === 'swipe' || type === 'regenerate') {
        abortInFlight(type);
        return;
      }

      if (type === 'continue') {
        const ctx = getSTContext();
        const lastIdx = Array.isArray(ctx?.chat) ? ctx.chat.length - 1 : -1;
        if (lastIdx >= 1 && !ctx.chat[lastIdx]?.is_user) {
          pendingContinueSnap = {
            token: sessionToken,
            floorId: lastIdx,
            preHash: computeCleanBodyHash(ctx.chat[lastIdx]?.mes || '')
          };
        }
        return;
      }

      if (CFG.enabled && !CFG.paused && inFlightCount > 0) {
        notify('warn', '上一楼副 API 记账尚未完成，新消息可能仍基于旧账本；稍后可点「🔍 一键补漏」同步');
      }
    });

    const handleContinueEnded = () => {
      if (!isOwner() || selfGenCount > 0 || !pendingContinueSnap) return;
      if (!CFG.enabled || CFG.paused) { pendingContinueSnap = null; return; }
      const snap = pendingContinueSnap;
      clearTimeout(continueCheckTimer);
      continueCheckTimer = setTimeout(() => {
        continueCheckTimer = null;
        if (!isSessionAlive(snap.token) || pendingContinueSnap !== snap) return;
        pendingContinueSnap = null;
        enqueueCompile(async () => {
          if (!isSessionAlive(snap.token)) return;
          try {
            const m = await getChatMessages(snap.floorId);
            const raw = m?.[0]?.message || '';
            if (!raw || computeCleanBodyHash(raw) === snap.preHash) return;
            await compileFloorCore(snap.floorId, {
              token: snap.token,
              manual: false,
              forceOverwrite: true
            });
          } catch (_) {}
        });
      }, 600);
    };

    if (tavern_events.GENERATION_ENDED) bindTavernEvent(tavern_events.GENERATION_ENDED, handleContinueEnded);
    if (tavern_events.GENERATION_STOPPED) bindTavernEvent(tavern_events.GENERATION_STOPPED, handleContinueEnded);

    bindTavernEvent(tavern_events.MESSAGE_RECEIVED, (msgId) => {
      if (!isOwner() || selfGenCount > 0) return;
      if (!CFG.enabled || CFG.paused) return;
      const fid = Number(msgId);
      if (!Number.isInteger(fid) || fid <= 0) return;
      const myToken = sessionToken;
      enqueueCompile(() => compileFloorCore(fid, { token: myToken, manual: false, forceOverwrite: false }));
    });
  }

  hostWin.addEventListener('mvu:core-ready', onCoreReady);
  hostWin.addEventListener('mvu:suite-config-imported', onSuiteConfigImported);
  hostWin.addEventListener('resize', onViewportChange);
  hostWin.addEventListener('orientationchange', onViewportChange);
  if (hostWin.visualViewport) {
    hostWin.visualViewport.addEventListener('resize', onViewportChange);
    hostWin.visualViewport.addEventListener('scroll', onViewportChange);
  }

  hostWin.__MVU_SUBAPI__ = {
    version: EXT_VER,
    openModal,
    closeModal,
    scanWorldbooks: scanWorldbooksReadOnly,
    scanRegexes: scanRegexStatusReadOnly,
    compileFloor: (floorId, opts = {}) => enqueueCompile(() => compileFloorCore(Number(floorId), { manual: true, forceOverwrite: true, ...opts, token: sessionToken })),
    backfillMissing: backfillMissingFloors,
    withdrawFloorVariables,
    stripBodyTagsAll,
    purgeChatMvuState,
    validateScript: (rawText) => sanitizeAndValidateOutput(rawText, false),
    getConfig: () => ({
      ...CFG,
      apiSource: normalizeApiSource(CFG.apiSource),
      apiKey: CFG.apiKey ? '***' : '',
      customPrompts: Array.isArray(CFG.customPrompts) ? JSON.parse(JSON.stringify(CFG.customPrompts)) : []
    })
  };

  let bootUiTimer = null;

  hostWin.__MVU_SUBAPI_CLEANUP__ = () => {
    saveConfig(true);
    if (hostWin.__MVU_SUBAPI_OWNER__ === EXT_ID) hostWin.__MVU_SUBAPI_OWNER__ = null;
    abortInFlight('cleanup');
    clearTimeout(bootUiTimer);
    bootUiTimer = null;
    clearTimeout(coreProbeTimer);
    coreProbeTimer = null;
    if (activeDragCleanup) activeDragCleanup();
    closeModal();
    hideStatusPill();
    clearCoreHooks();
    while (unsubs.length) { try { unsubs.pop()(); } catch (_) {} }
    hostWin.removeEventListener('mvu:core-ready', onCoreReady);
    hostWin.removeEventListener('mvu:suite-config-imported', onSuiteConfigImported);
    hostWin.removeEventListener('resize', onViewportChange);
    hostWin.removeEventListener('orientationchange', onViewportChange);
    if (hostWin.visualViewport) {
      hostWin.visualViewport.removeEventListener('resize', onViewportChange);
      hostWin.visualViewport.removeEventListener('scroll', onViewportChange);
    }
    extRoot?.remove();
    extRoot = null; extShadow = null; extBackdrop = null; extFab = null; statusPill = null; pauseChip = null;
  };

  tryHookCore();
  const bootUI = () => {
    bootUiTimer = null;
    if (!isOwner()) return;
    ensureMounted();
    scanWorldbooksReadOnly().catch(() => {});
    if (!hostWin.__MVU_CORE__) {
      clearTimeout(coreProbeTimer);
      coreProbeTimer = setTimeout(() => {
        coreProbeTimer = null;
        if (!isOwner() || hostWin.__MVU_CORE__) return;
        standaloneFabFallback = true;
        syncFabVisibility();
      }, 1500);
    }
  };
  if (hostDoc.readyState === 'loading') hostDoc.addEventListener('DOMContentLoaded', bootUI, { once: true });
  else bootUiTimer = setTimeout(bootUI, 350);
})();
