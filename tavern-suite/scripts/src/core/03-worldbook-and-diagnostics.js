  /* ==================== 2. [InitVar] 读取与一键写入 ==================== */

  async function loadInitVar(forceCheck = false, silent = false) {
    if (await isChatPurgedAsync()) return null;
    if (initVarMissingForChat && !forceCheck) return null;
    const myToken = chatSessionToken;
    const bookNames = new Set();
    try {
      if (typeof getChatWorldbookName === 'function') {
        const chatBook = await Promise.resolve(getChatWorldbookName('current'));
        if (chatBook) bookNames.add(chatBook);
      }
    } catch (_) {}
    try {
      if (typeof getCharWorldbookNames === 'function') {
        const charBooks = await Promise.resolve(getCharWorldbookNames('current'));
        if (charBooks?.primary) bookNames.add(charBooks.primary);
        if (Array.isArray(charBooks?.additional)) charBooks.additional.forEach(b => bookNames.add(b));
      }
    } catch (_) {}
    try {
      if (typeof getGlobalWorldbookNames === 'function') {
        const globals = await Promise.resolve(getGlobalWorldbookNames());
        if (Array.isArray(globals)) globals.forEach(b => bookNames.add(b));
      }
    } catch (_) {}

    if (bookNames.size === 0) { lastInitVarSource = ''; return null; }

    if (typeof getWorldbook === 'function') {
      for (const name of bookNames) {
        let entries;
        try {
          entries = await getWorldbook(name);
        } catch (err) {
          console.warn('[SimpleMVU7.8.44-Core] 读取世界书失败，跳过:', name, err);
          continue;
        }
        if (!isSessionAlive(myToken)) return null;
        const target = entries?.find(isInitVarEntry);
        if (target?.content) {
          try {
            const raw = target.content.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
            const parsed = JSON.parse(raw);
            let cfgOverride = null;
            if (isPlainObj(parsed) && isPlainObj(parsed.__mvu_config)) {
              cfgOverride = deepClone(parsed.__mvu_config);
              delete parsed.__mvu_config;
            }
            applyChatConfigOverrides(cfgOverride);
            lastInitVarSource = name;
            initVarMissingForChat = false;
            cachedInitVar = deepClone(parsed);
            patchChatVars({ __mvu_init_var_v7: deepClone(parsed) }, myToken);
            return parsed;
          } catch (err) {
            notify('error', `[${name}] 的 [InitVar] JSON 格式错误: ${err.message}`);
            return null;
          }
        }
      }
    }

    if (!isSessionAlive(myToken)) return null;
    applyChatConfigOverrides(null);
    lastInitVarSource = '';
    initVarMissingForChat = true;
    if (!silent && !warnedMissing) {
      warnedMissing = true;
      console.log('[SimpleMVU7.8.44-Core] 当前对话未检测到 [InitVar]（纯叙事卡将保持静默待机）');
      if (!CONFIG.silentOnNonMvu) {
        notify('info', '本对话尚未开启状态面板，点「◈ 菜单 → ⚙️ 总控」可一键启用');
      }
    }
    return null;
  }

  const RE_WB_GM_CORE = /^\[MVU_GM_CORE\]/i;
  const RE_WB_LIVE_STATE = /^\[MVU_LIVE_STATE\]/i;
  const RE_WB_DSL_CORE = /^\[MVU_DSL_CORE\]/i;
  const RE_WB_TAIL_SINGLE = /^\[MVU_TAIL_SINGLE\]/i;
  const SUITE_BACKUP_KEYS = [
    { key: PREFS_KEY, label: '核心引擎偏好 (Core)' },
    { key: 'MVU_RENDER_V1_PREFS', label: '视觉与皮肤偏好 (Render)' },
    { key: 'MVU_RENDER_V1_CUSTOM_RULES', label: '自定义文字替换规则 (Render)' },
    { key: 'MVU_MONO_THEATER_V4_PREFS', label: '黑白木刻剧场偏好 (MonoTheater)' },
    { key: 'MVU_ATLAS_V1_UI_PREFS', label: '地图与角色志偏好 (Atlas)' },
    { key: 'MVU_SUBAPI_V1_CONFIG', label: '副 API 配置与提示词 (SubAPI)' }
  ];
  let lastRulesetScan = null;
  let rulesetScanSeq = 0;

  function isWbEntryEnabled(e) {
    if (!e || typeof e !== 'object') return false;
    if (typeof e.enabled === 'boolean') return e.enabled;
    if (typeof e.disable === 'boolean') return !e.disable;
    return true;
  }

  async function scanRulesetWbReadOnly() {
    const myToken = chatSessionToken;
    const seq = ++rulesetScanSeq;
    const hasWbApi = typeof getWorldbook === 'function';
    if (!hasWbApi) {
      const res = {
        ts: Date.now(), hasWbApi: false, mode: 'no_api',
        hasGmCore: false, gmCoreEnabled: false,
        hasLiveState: false, liveStateEnabled: false,
        dslCoreEnabled: false, tailSingleEnabled: false,
        sourceBook: '', inGlobalBook: false
      };
      if (isSessionAlive(myToken) && seq === rulesetScanSeq) lastRulesetScan = res;
      return res;
    }

    const bookSources = new Map();
    const addBook = (name, srcType) => {
      if (name && !bookSources.has(name)) bookSources.set(name, srcType);
    };
    try {
      if (typeof getChatWorldbookName === 'function') {
        addBook(await Promise.resolve(getChatWorldbookName('current')), 'chat');
      }
    } catch (_) {}
    try {
      if (typeof getCharWorldbookNames === 'function') {
        const cb = await Promise.resolve(getCharWorldbookNames('current'));
        if (cb?.primary) addBook(cb.primary, 'char');
        if (Array.isArray(cb?.additional)) cb.additional.forEach(b => addBook(b, 'char'));
      }
    } catch (_) {}
    try {
      if (typeof getGlobalWorldbookNames === 'function') {
        const globals = await Promise.resolve(getGlobalWorldbookNames());
        if (Array.isArray(globals)) globals.forEach(b => addBook(b, 'global'));
      }
    } catch (_) {}

    let hasGmCore = false, gmCoreEnabled = false;
    let hasLiveState = false, liveStateEnabled = false;
    let dslCoreEnabled = false, tailSingleEnabled = false;
    let sourceBook = '', inGlobalBook = false;

    for (const [bName, srcType] of bookSources.entries()) {
      let entries;
      try { entries = await Promise.resolve(getWorldbook(bName)); } catch (_) { continue; }
      if (!isSessionAlive(myToken) || seq !== rulesetScanSeq) return lastRulesetScan;
      if (!Array.isArray(entries)) continue;
      for (const e of entries) {
        const title = String(e?.name || e?.comment || '').trim();
        if (!title) continue;
        const on = isWbEntryEnabled(e);
        if (RE_WB_GM_CORE.test(title)) {
          hasGmCore = true;
          if (on) gmCoreEnabled = true;
          if (!sourceBook) { sourceBook = bName; inGlobalBook = srcType === 'global'; }
        } else if (RE_WB_LIVE_STATE.test(title)) {
          hasLiveState = true;
          if (on) liveStateEnabled = true;
          if (!sourceBook) { sourceBook = bName; inGlobalBook = srcType === 'global'; }
        } else if (RE_WB_DSL_CORE.test(title)) {
          if (on) dslCoreEnabled = true;
        } else if (RE_WB_TAIL_SINGLE.test(title)) {
          if (on) tailSingleEnabled = true;
        }
      }
    }

    let mode = 'missing';
    if (!hasGmCore && !hasLiveState) mode = 'missing';
    else if (!gmCoreEnabled || !liveStateEnabled) mode = 'partial';
    else if (!dslCoreEnabled && !tailSingleEnabled) mode = 'dual_ready';
    else if (dslCoreEnabled && tailSingleEnabled) mode = 'single_ready';
    else mode = 'mixed';

    const res = {
      ts: Date.now(), hasWbApi: true, mode,
      hasGmCore, gmCoreEnabled, hasLiveState, liveStateEnabled,
      dslCoreEnabled, tailSingleEnabled, sourceBook, inGlobalBook
    };
    if (isSessionAlive(myToken) && seq === rulesetScanSeq) lastRulesetScan = res;
    return res;
  }

  async function buildDiagnosticReport() {
    const rs = await scanRulesetWbReadOnly().catch(() => lastRulesetScan);
    let rx = null;
    try {
      if (typeof hostWin.__MVU_SUBAPI__?.scanRegexes === 'function') {
        rx = await hostWin.__MVU_SUBAPI__.scanRegexes();
      }
    } catch (_) {}
    const ctx = getSTContext();
    const totalFloors = Array.isArray(ctx?.chat) ? ctx.chat.length : 0;
    const aiFloors = Array.isArray(ctx?.chat)
      ? ctx.chat.reduce((acc, m, idx) => acc + ((idx === 0 || !m?.is_user) ? 1 : 0), 0)
      : 0;
    const fast = await findLatestStatFast().catch(() => null);
    const vv = hostWin.visualViewport;
    const subCfg = typeof hostWin.__MVU_SUBAPI__?.getConfig === 'function' ? hostWin.__MVU_SUBAPI__.getConfig() : null;
    const renPrefs = typeof hostWin.__MVU_RENDER__?.getPrefs === 'function' ? hostWin.__MVU_RENDER__.getPrefs() : null;
    const monoPrefs = typeof hostWin.__MVU_MONO_THEATER__?.getPrefs === 'function' ? hostWin.__MVU_MONO_THEATER__.getPrefs() : null;

    return {
      schema: 'MVU_DIAGNOSTIC_V1',
      generatedAt: new Date().toISOString(),
      versions: {
        core: ENGINE_VER,
        render: hostWin.__MVU_RENDER__?.version || null,
        monoTheater: hostWin.__MVU_MONO_THEATER__?.version || null,
        atlas: hostWin.__MVU_MAP_ATLAS__?.version || null,
        subapi: hostWin.__MVU_SUBAPI__?.version || null
      },
      ruleset: rs ? {
        mode: rs.mode,
        inGlobalBook: Boolean(rs.inGlobalBook),
        gmCoreEnabled: Boolean(rs.gmCoreEnabled),
        liveStateEnabled: Boolean(rs.liveStateEnabled),
        dslCoreEnabled: Boolean(rs.dslCoreEnabled),
        tailSingleEnabled: Boolean(rs.tailSingleEnabled),
        hasSourceBook: Boolean(rs.sourceBook)
      } : null,
      regex: rx ? {
        readable: Boolean(rx.readable),
        d2Enabled: rx.d2Enabled,
        d0Enabled: rx.d0Enabled,
        dualAligned: rx.dualAligned
      } : null,
      chat: {
        totalFloors,
        aiFloors,
        hasActiveStat: Boolean(fast?.statData || lastInitVarSource),
        latestStatFloor: typeof fast?.floorId === 'number' ? fast.floorId : -1,
        keepRecentFloors: CONFIG.keepRecentFloors,
        autoWorldbookSync: CONFIG.autoWorldbookSync,
        lockedOverrideCount: activeChatOverrideKeys.size
      },
      runtime: {
        innerW: hostWin.innerWidth || 0,
        innerH: hostWin.innerHeight || 0,
        vvW: vv ? Math.round(vv.width) : 0,
        vvH: vv ? Math.round(vv.height) : 0,
        dpr: Number(hostWin.devicePixelRatio || 1),
        isSecureContext: Boolean(hostWin.isSecureContext),
        lsUsedKB: (() => {
          try {
            let chars = 0;
            for (let i = 0; i < hostWin.localStorage.length; i++) {
              const lk = hostWin.localStorage.key(i) || '';
              const lv = hostWin.localStorage.getItem(lk) || '';
              chars += lk.length + lv.length;
            }
            return Number(((chars * 2) / 1024).toFixed(1));
          } catch (_) { return null; }
        })(),
        subapiEnabled: Boolean(subCfg?.enabled),
        subapiChannel: subCfg?.channelMode || null,
        renderTheme: renPrefs?.theme || null,
        monoSkinEnabled: Boolean(monoPrefs?.enableCardSkin),
        monoPerfTier: monoPrefs?.perfTier || null
      }
    };
  }

  function getEffectiveBackupEntries() {
    const map = new Map();
    for (const item of SUITE_BACKUP_KEYS) {
      map.set(item.key, { key: item.key, label: item.label, sanitizeExport: null, beforeImport: null, onImport: null });
    }
    for (const [k, entry] of customBackupKeys.entries()) {
      map.set(k, entry);
    }
    return [...map.values()];
  }

  function exportSuiteConfigBundle({ stripApiKey = true } = {}) {
    const storage = {};
    let count = 0;
    for (const item of getEffectiveBackupEntries()) {
      const val = loadJsonStorage(item.key, null);
      if (val === null || val === undefined) continue;
      let cloned = deepClone(val);
      if (typeof item.sanitizeExport === 'function') {
        try {
          const out = item.sanitizeExport(cloned, { stripApiKey: Boolean(stripApiKey) });
          if (out !== undefined) cloned = out;
        } catch (_) {}
      } else if (stripApiKey && item.key === 'MVU_SUBAPI_V1_CONFIG' && isPlainObj(cloned) && typeof cloned.apiKey === 'string' && cloned.apiKey) {
        cloned.apiKey = '';
      }
      storage[item.key] = cloned;
      count++;
    }
    return {
      schema: 'MVU_SUITE_CONFIG_V1',
      version: ENGINE_VER,
      exportedAt: new Date().toISOString(),
      apiKeyStripped: Boolean(stripApiKey),
      count,
      storage
    };
  }

  function importSuiteConfigBundle(rawJsonText) {
    let parsed;
    try {
      parsed = JSON.parse(String(rawJsonText || '').trim());
    } catch (e) {
      return { ok: false, message: `JSON 格式错误: ${e.message}` };
    }
    if (!isPlainObj(parsed) || parsed.schema !== 'MVU_SUITE_CONFIG_V1' || !isPlainObj(parsed.storage)) {
      return { ok: false, message: '备份格式校验失败（需为 MVU_SUITE_CONFIG_V1 导出的配置 JSON）' };
    }
    const entryMap = new Map(getEffectiveBackupEntries().map(x => [x.key, x]));
    const restored = [];
    for (const [k, v] of Object.entries(parsed.storage)) {
      const entry = entryMap.get(k);
      if (!entry || v === null || typeof v !== 'object') continue;
      let toSave = deepClone(v);
      if (typeof entry.beforeImport === 'function') {
        try {
          const out = entry.beforeImport(toSave, loadJsonStorage(k, null));
          if (out !== undefined) toSave = out;
        } catch (_) {}
      } else if (k === 'MVU_SUBAPI_V1_CONFIG' && isPlainObj(toSave) && !toSave.apiKey) {
        const curSub = loadJsonStorage(k, null);
        if (isPlainObj(curSub) && typeof curSub.apiKey === 'string' && curSub.apiKey) {
          toSave.apiKey = curSub.apiKey;
        }
      }
      saveJsonStorage(k, toSave);
      restored.push(k);
    }
    if (restored.length === 0) {
      return { ok: false, message: '备份中未包含任何可恢复的有效配置项' };
    }
    const importTs = Date.now();
    if (restored.includes(PREFS_KEY)) {
      const reloaded = { ...DEFAULT_CONFIG, ...loadPrefs() };
      for (const k of Object.keys(DEFAULT_CONFIG)) {
        userGlobalPrefs[k] = reloaded[k];
        if (!activeChatOverrideKeys.has(k)) CONFIG[k] = reloaded[k];
      }
      updateFabBadge();
    }
    for (const k of restored) {
      const entry = entryMap.get(k);
      if (typeof entry?.onImport === 'function') {
        try { entry.onImport(loadJsonStorage(k, null), { key: k, ts: importTs }); } catch (_) {}
      }
    }
    try {
      hostWin.dispatchEvent(new CustomEvent('mvu:suite-config-imported', { detail: { keys: restored.slice(), ts: importTs } }));
    } catch (_) {}
    try { hostWin.__MVU_RENDER__?.refresh?.(); } catch (_) {}
    return {
      ok: true,
      restored,
      message: `已恢复 ${restored.length} 项本地配置并触发热重载（如搭配旧版扩展，刷新页面即可全部生效）`
    };
  }

  async function installInitVarToWorldbook(overwrite = true, templateObj = STANDARD_INIT_TEMPLATE) {
    const myToken = chatSessionToken;
    try {
      const scope = getChatScopeKey();
      // 命名规则须与 atlas 扩展 ensureAtlasBook 保持一致
      const expectedBook = `MVU_Atlas_${scope.slice(0, 16)}_${shortHash(scope)}`;
      let bookName = '';
      if (typeof getChatWorldbookName === 'function') {
        bookName = await Promise.resolve(getChatWorldbookName('current')) || '';
      }
      // C-C: 检测 ST 建分支拷贝的父聊天图志世界书，防止一键写模板误覆写原分支
      if (bookName && bookName.startsWith('MVU_Atlas_') && bookName !== expectedBook) {
        if (typeof rebindChatWorldbook === 'function') {
          let inheritedEntries = [];
          try {
            if (typeof getWorldbook === 'function') {
              const oldEntries = await Promise.resolve(getWorldbook(bookName));
              if (Array.isArray(oldEntries)) {
                inheritedEntries = oldEntries.filter(e => {
                  const nm = String(e?.name || '').trim();
                  return nm !== '[MVU_ATLAS_MAP]' && !nm.startsWith('[MVU_LOC_') && !nm.startsWith('[MVU_CHAR_');
                });
              }
            }
          } catch (_) {}
          if (typeof createWorldbook === 'function') {
            try { await Promise.resolve(createWorldbook(expectedBook, inheritedEntries)); } catch (_) {}
          }
          await Promise.resolve(rebindChatWorldbook('current', expectedBook));
          if (inheritedEntries.length > 0 && typeof getWorldbook === 'function' && typeof replaceWorldbook === 'function') {
            try {
              const curNew = await Promise.resolve(getWorldbook(expectedBook));
              if (!Array.isArray(curNew) || curNew.length === 0) {
                await Promise.resolve(replaceWorldbook(expectedBook, inheritedEntries));
              }
            } catch (_) {}
          }
          bookName = expectedBook;
        } else {
          return { status: 'error', message: `检测到分支沿用原聊天世界书 [${bookName}]，请先新建并绑定本分支专属聊天世界书后再写入模板` };
        }
      }
      // 严禁写入角色主世界书，确保每个独立聊天使用专属聊天世界书，绝不污染通用规则底座
      if (!bookName && typeof getOrCreateChatWorldbook === 'function') {
        bookName = await Promise.resolve(getOrCreateChatWorldbook('current', expectedBook)) || '';
      }
      if (!bookName) {
        return { status: 'error', message: '未找到可写世界书，请确认已安装酒馆助手并打开有效对话' };
      }

      const contentStr = JSON.stringify(templateObj || STANDARD_INIT_TEMPLATE, null, 2);
      let actionStatus = 'created';
      const upsert = (list) => {
        const arr = Array.isArray(list) ? list.slice() : [];
        const idx = arr.findIndex(isInitVarEntry);
        if (idx >= 0) {
          if (!overwrite) { actionStatus = 'exists'; return arr; }
          actionStatus = 'overwritten';
          arr[idx] = { ...arr[idx], name: '[InitVar]', enabled: false, content: contentStr };
          return arr;
        }
        const maxUid = arr.reduce((m, e) => Math.max(m, Number(e?.uid) || 0), 0);
        arr.push({
          uid: maxUid + 1,
          name: '[InitVar]',
          enabled: false,
          strategy: { type: 'selective', keys: ['[InitVar]'], keys_secondary: { logic: 'and_any', keys: [] }, scan_depth: 'same_as_global' },
          position: { type: 'before_character_definition', role: 'system', depth: 0, order: 0 },
          content: contentStr,
          probability: 100,
          recursion: { prevent_incoming: true, prevent_outgoing: true, delay_until: null }
        });
        return arr;
      };

      if (!isSessionAlive(myToken)) {
        return { status: 'error', message: '对话已切换，已取消写入模板' };
      }
      if (typeof updateWorldbookWith === 'function') {
        await Promise.resolve(updateWorldbookWith(bookName, upsert));
      } else if (typeof getWorldbook === 'function' && typeof replaceWorldbook === 'function') {
        const cur = await Promise.resolve(getWorldbook(bookName));
        await Promise.resolve(replaceWorldbook(bookName, upsert(cur)));
      } else {
        return { status: 'error', message: '当前酒馆助手未提供世界书写入接口' };
      }

      let cascaded = 0;
      let initResetOk = false;
      let finalStat = null;
      let finalFloorId = 0;
      const effectiveTpl = templateObj || STANDARD_INIT_TEMPLATE;
      await enqueueEngineTask(async () => {
        if (!isSessionAlive(myToken)) return;
        chatPurgedForSession = false;
        try {
          const ctxClear = getSTContext();
          if (isPlainObj(ctxClear?.chatMetadata?.variables)) delete ctxClear.chatMetadata.variables.__mvu_purged_v7;
        } catch (_) {}
        initVarMissingForChat = false;
        warnedMissing = false;
        warnedTagWithoutInit = false;
        const latestAi = await getLatestAiFloorId();
        if (!isSessionAlive(myToken)) return;
        if (latestAi > 0) dispatchPruneGhost(0, true);
        const l0Stat = await ensureInitData(true, myToken, effectiveTpl, bookName, latestAi > 0);
        if (!l0Stat || !isSessionAlive(myToken)) return;
        initResetOk = true;
        finalStat = deepClone(l0Stat);
        finalFloorId = 0;
        if (latestAi > 0) {
          const recalcOut = { lastStat: null, lastFloorId: 0 };
          cascaded = await recalcSubsequentAiFloors(0, myToken, l0Stat, recalcOut);
          if (cascaded > 0 && isPlainObj(recalcOut.lastStat)) {
            finalStat = deepClone(recalcOut.lastStat);
            finalFloorId = recalcOut.lastFloorId;
          } else if (cascaded === 0 && isSessionAlive(myToken)) {
            syncChatStatMemoryFast(null, l0Stat);
            await syncLatestStatToChatVar(l0Stat, null, myToken);
            if (CONFIG.autoWorldbookSync && isSessionAlive(myToken)) await dispatchWbSync(false, true);
            broadcastHudUpdate(null);
            updateFabBadge();
          }
        } else {
          broadcastHudUpdate(null);
          updateFabBadge();
        }
      });
      if (!initResetOk) {
        return { status: 'error', message: `模板已写入 ${bookName}，但重置当前对话开场状态失败（请确认存在开场消息后重试）` };
      }
      return {
        status: actionStatus,
        bookName,
        cascaded,
        finalFloorId,
        finalStat,
        message: `${actionStatus === 'overwritten' ? '已覆写' : '已写入'} [InitVar] → ${bookName}${cascaded > 0 ? `（已同步重算后续 ${cascaded} 楼）` : ''}`
      };
    } catch (err) {
      return { status: 'error', message: `写入失败: ${err.message}` };
    }
  }

