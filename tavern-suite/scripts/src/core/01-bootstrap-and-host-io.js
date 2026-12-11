(function () {
  'use strict';
  const ENGINE_VER = '7.8.44-core';
  const INSTANCE_ID = `smvu7844c_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const PREFS_KEY = 'SIMPLE_MVU_V5_PREFS';
  const FAB_POS_KEY = 'SIMPLE_MVU_V5_FAB_POS';
  const ROOT_ID = 'simple-mvu-core-root';

  const hostWin = (() => {
    try { if (window.top && window.top.document) return window.top; } catch (_) {}
    try { if (window.parent && window.parent.document) return window.parent; } catch (_) {}
    return window;
  })();
  const hostDoc = hostWin.document;

  // 清理旧版实例，杜绝重影与事件泄漏
  try {
    if (typeof hostWin.__SIMPLE_MVU_V4_CLEANUP__ === 'function') hostWin.__SIMPLE_MVU_V4_CLEANUP__(true);
    if (typeof hostWin.__SIMPLE_MVU_V5_CLEANUP__ === 'function') hostWin.__SIMPLE_MVU_V5_CLEANUP__(true);
    ['simple-mvu-v4-fab', 'simple-mvu-v4-modal', 'simple-mvu-v4-style', 'simple-mvu-v4-root', ROOT_ID].forEach(id => {
      try { hostDoc.getElementById(id)?.remove(); } catch (_) {}
    });
  } catch (_) {}

  hostWin.__SIMPLE_MVU_V5_OWNER__ = INSTANCE_ID;
  const isOwner = () => hostWin.__SIMPLE_MVU_V5_OWNER__ === INSTANCE_ID;

  /* ==================== 0. 常量、判别式与工具函数 ==================== */

  const DEFAULT_CONFIG = {
    autoWorldbookSync: true,
    keepRecentFloors: 0,
    debugToast: false,
    showFloatingBall: true,
    silentOnNonMvu: true,
    prefsVer: 80
  };

  function loadJsonStorage(key, fallback) {
    try {
      const raw = hostWin.localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed !== null && typeof parsed === 'object' ? parsed : fallback;
    } catch (_) { return fallback; }
  }

  function saveJsonStorage(key, val) {
    try { hostWin.localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
  }

  function loadPrefs() {
    const parsed = loadJsonStorage(PREFS_KEY, {});
    if (Array.isArray(parsed)) return {};
    if (Number(parsed.prefsVer || 0) < 73) {
      parsed.keepRecentFloors = 0;
    }
    if (Number(parsed.prefsVer || 0) < 80) {
      parsed.debugToast = false;
      parsed.prefsVer = 80;
      saveJsonStorage(PREFS_KEY, parsed);
    }
    if (typeof parsed.keepRecentFloors === 'number' && parsed.keepRecentFloors > 0 && parsed.keepRecentFloors < 6) {
      parsed.keepRecentFloors = 6;
    }
    return parsed;
  }

  const CHAT_CONFIG_KEYS = new Set(['autoWorldbookSync']);
  let loadedPrefsRaw = loadPrefs();
  const userGlobalPrefs = { ...DEFAULT_CONFIG, ...loadedPrefsRaw };
  const CONFIG = { ...DEFAULT_CONFIG, ...userGlobalPrefs };
  const activeChatOverrideKeys = new Set();
  const activeChatOverrides = new Map();

  function recomputeEffectiveConfig() {
    for (const k of Object.keys(DEFAULT_CONFIG)) {
      const uv = userGlobalPrefs[k];
      CONFIG[k] = (typeof uv === typeof DEFAULT_CONFIG[k] && (typeof uv !== 'number' || Number.isFinite(uv)))
        ? uv
        : DEFAULT_CONFIG[k];
    }
    for (const [k, v] of activeChatOverrides.entries()) {
      if (!CHAT_CONFIG_KEYS.has(k)) continue;
      if (typeof v === typeof DEFAULT_CONFIG[k] && (typeof v !== 'number' || Number.isFinite(v))) {
        CONFIG[k] = v;
      }
    }
  }

  function savePrefs() {
    const payload = {
      prefsVer: 80,
      autoWorldbookSync: userGlobalPrefs.autoWorldbookSync,
      keepRecentFloors: userGlobalPrefs.keepRecentFloors,
      debugToast: userGlobalPrefs.debugToast,
      showFloatingBall: userGlobalPrefs.showFloatingBall,
      silentOnNonMvu: userGlobalPrefs.silentOnNonMvu
    };
    saveJsonStorage(PREFS_KEY, payload);
  }

  function setUserPref(key, val) {
    if (activeChatOverrideKeys.has(key)) {
      notify('warn', '该配置已由当前对话专属设定锁定，无法在此修改');
      return false;
    }
    userGlobalPrefs[key] = val;
    recomputeEffectiveConfig();
    savePrefs();
    return true;
  }

  function applyChatConfigOverrides(overridesObj = null) {
    activeChatOverrideKeys.clear();
    activeChatOverrides.clear();
    if (isPlainObj(overridesObj)) {
      for (const [k, v] of Object.entries(overridesObj)) {
        if (!CHAT_CONFIG_KEYS.has(k)) continue;
        if (typeof v === typeof DEFAULT_CONFIG[k]) {
          if (typeof v === 'number' && !Number.isFinite(v)) continue;
          activeChatOverrides.set(k, v);
          activeChatOverrideKeys.add(k);
        }
      }
    }
    recomputeEffectiveConfig();
  }

  function reloadPrefsFromStorage() {
    loadedPrefsRaw = loadPrefs();
    const reloaded = { ...DEFAULT_CONFIG, ...loadedPrefsRaw };
    for (const k of Object.keys(DEFAULT_CONFIG)) {
      userGlobalPrefs[k] = reloaded[k];
    }
    recomputeEffectiveConfig();
  }

  recomputeEffectiveConfig();

  const FORBIDDEN_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
  // 通用指令白名单：set / add / sub / unset / del / delete / remove / clear / lore
  const ALLOWED_METHODS = new Set([
    'set', 'add', 'sub', 'unset', 'del', 'delete', 'remove',
    'clear', 'lore'
  ]);
  const customCommands = new Map();
  const customSanitizers = new Map();
  const customTerminalActions = new Map();
  const customBackupKeys = new Map();
  let customRosterProvider = null;

  const RE_THINK_TAG = /<(think|thinking|thought|director_notes|cot|analysis|reasoning|scratchpad|plan|memo|ooc|monologue|notes)[^>]*>(?:(?:(?!<\1\b)[\s\S])*?<\/\1\s*>|[\s\S]*?(?=\r?\n\s*\r?\n|\r?\n<\/?[a-zA-Z][\w-]*\b|$))/gi;
  const RE_WORLD_TAG = /<world[^>]*>(?:(?:(?!<world\b)[\s\S])*?<\/world\s*>|[\s\S]*?(?=\r?\n<\/?[a-zA-Z][\w-]*\b|$))/gi;
  const RE_TIME_TAG = /<time[^>]*>(?:((?:(?!<time\b)[\s\S])*?)<\/time\s*>|([^\r\n]*))/gi;
  const RE_CHAR_TAG = /<character[^>]*>(?:((?:(?!<character\b)[\s\S])*?)<\/character\s*>|([\s\S]*?)(?=\r?\n\s*\r?\n|\r?\n<\/?[a-zA-Z][\w-]*\b|$))/gi;
  const RE_UPDATE_CLOSED = /<UpdateVariable[^>]*>((?:(?!<UpdateVariable\b)[\s\S])*?)<\/UpdateVariable\s*>/gi;
  const RE_UPDATE_OPEN = /<UpdateVariable[^>]*>/gi;

  const isPlainObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const isInitVarEntry = (e) => {
    const title = String(e?.name || e?.comment || '').trim();
    const keys = Array.isArray(e?.strategy?.keys) ? e.strategy.keys : (Array.isArray(e?.keys) ? e.keys : []);
    return title === '[InitVar]' || title === '【InitVar】' || keys.some(k => String(k).trim() === '[InitVar]');
  };

  function deepClone(v) {
    if (v === undefined || v === null || typeof v !== 'object') return v;
    if (typeof structuredClone === 'function') {
      try { return structuredClone(v); } catch (_) {}
    }
    return JSON.parse(JSON.stringify(v));
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  async function copyTextWithFallback(text) {
    const val = String(text ?? '');
    try {
      if (hostWin.navigator?.clipboard?.writeText) {
        await hostWin.navigator.clipboard.writeText(val);
        return true;
      }
    } catch (_) {}
    try {
      const ta = hostDoc.createElement('textarea');
      ta.value = val;
      ta.setAttribute('readonly', 'readonly');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;font-size:16px;opacity:0;';
      hostDoc.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, val.length);
      const copied = Boolean(hostDoc.execCommand && hostDoc.execCommand('copy'));
      ta.remove();
      if (copied) return true;
    } catch (_) {}
    return false;
  }

  function shortHash(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36).padStart(6, '0').slice(0, 6);
  }

  let warnedMissing = false;
  let warnedTagWithoutInit = false;
  let initVarMissingForChat = false;
  let chatPurgedForSession = false;
  let lastInitVarSource = '';
  let cachedInitVar = null;
  let lastPrunedFloor = 0;
  let suppressBatchWarn = false;
  let lastDeletedTs = 0;
  let chatSessionToken = 0;
  let pendingTailRollback = null;
  let tailRecoverTimer = null;
  let pendingContinueFloor = null;
  let continueRecoverTimer = null;
  let batchMinFloor = -1;
  let batchLastFloor = -1;
  let batchPrunedFrom = -1;
  const batchProcessedFloors = new Set();
  const isSessionAlive = (tok) => isOwner() && tok === chatSessionToken;

  let engineTaskChain = Promise.resolve();
  let chatVarWriteChain = Promise.resolve();

  function enqueueEngineTask(fn) {
    const next = engineTaskChain.then(fn, fn);
    engineTaskChain = next.catch(() => {});
    return next;
  }

  function enqueueChatVarWrite(fn) {
    const next = chatVarWriteChain.then(fn, fn);
    chatVarWriteChain = next.catch(() => {});
    return next;
  }

  function applyChatVarPatch(baseVars, patchObj) {
    const next = isPlainObj(baseVars) ? { ...baseVars } : {};
    if (isPlainObj(patchObj)) {
      for (const [pk, pv] of Object.entries(patchObj)) {
        if (pv === undefined) delete next[pk];
        else next[pk] = pv;
      }
    }
    return next;
  }

  function patchChatVars(patchObj, expectedToken = chatSessionToken) {
    return enqueueChatVarWrite(async () => {
      if (!isSessionAlive(expectedToken)) return;
      try {
        if (typeof updateVariablesWith === 'function') {
          await Promise.resolve(updateVariablesWith((vars) => {
            if (!isSessionAlive(expectedToken)) return vars;
            return applyChatVarPatch(vars, patchObj);
          }, { type: 'chat' }));
        } else if (typeof getVariables === 'function' && typeof replaceVariables === 'function') {
          const chatVars = (await getVariables({ type: 'chat' })) || {};
          if (!isSessionAlive(expectedToken)) return;
          await replaceVariables(applyChatVarPatch(chatVars, patchObj), { type: 'chat' });
        }
      } catch (_) {}
    });
  }

  const coreListeners = new Map();
  function hasCoreListeners(evt) {
    const set = coreListeners.get(evt);
    return Boolean(set && set.size > 0);
  }
  function emitCoreEvent(evt, payload) {
    const set = coreListeners.get(evt);
    if (!set) return;
    for (const fn of set) {
      try { fn(payload); } catch (e) { console.warn('[SimpleMVU7.8.44-Core] Bus listener error:', evt, e); }
    }
  }
  async function emitCoreEventAsync(evt, payload) {
    const set = coreListeners.get(evt);
    if (!set || set.size === 0) return [];
    const results = [];
    for (const fn of set) {
      try { results.push(await Promise.resolve(fn(payload))); }
      catch (e) { console.warn('[SimpleMVU7.8.44-Core] Async bus listener error:', evt, e); }
    }
    return results;
  }

  // 解耦生命周期派发器：优先走 __MVU_CORE__ 事件总线；未接入总线时平滑兼容旧版扩展对象
  function dispatchPruneGhost(maxFloor, inclusive = false, scope = 'all') {
    if (hasCoreListeners('floor_pruned')) {
      emitCoreEvent('floor_pruned', { maxFloor, inclusive, scope, ts: Date.now() });
    } else {
      hostWin.__MVU_MAP_ATLAS__?.pruneGhost?.(maxFloor, inclusive, scope);
    }
  }
  function dispatchFloorShifted(fromOldFloor, delta, delStart = null) {
    if (typeof fromOldFloor !== 'number' || typeof delta !== 'number' || delta <= 0) return;
    const resolvedDelStart = (typeof delStart === 'number' && delStart >= 0 && delStart < fromOldFloor)
      ? delStart
      : Math.max(0, fromOldFloor - delta);
    if (hasCoreListeners('floor_shifted')) {
      emitCoreEvent('floor_shifted', { fromOldFloor, delta, delStart: resolvedDelStart, ts: Date.now() });
    } else {
      hostWin.__MVU_MAP_ATLAS__?.shiftFloors?.(fromOldFloor, delta, resolvedDelStart);
    }
  }
  function dispatchRecordStat(statData, floorId, isFrontier = true, prevLoc = null, batchMode = false) {
    if (hasCoreListeners('floor_stat_recorded')) {
      emitCoreEvent('floor_stat_recorded', { statData, floorId, isFrontier, prevLoc, batchMode, ts: Date.now() });
    } else {
      hostWin.__MVU_MAP_ATLAS__?.recordStat?.(statData, floorId, isFrontier, prevLoc, batchMode);
    }
  }
  async function dispatchSaveCharCards(cards, floorId, skipWbSync = true) {
    if (!Array.isArray(cards) || cards.length === 0) return false;
    if (hasCoreListeners('char_cards_extracted')) {
      const resList = await emitCoreEventAsync('char_cards_extracted', { cards, floorId, skipWbSync, ts: Date.now() });
      return resList.some(r => r === true || (isPlainObj(r) && Boolean(r.changed)));
    }
    let changed = false;
    if (hostWin.__MVU_MAP_ATLAS__?.saveChar) {
      for (const rawCard of cards) {
        const res = await hostWin.__MVU_MAP_ATLAS__.saveChar(rawCard, { skipWbSync, floorId });
        if (res && !res.unchanged) changed = true;
      }
    }
    return changed;
  }
  function dispatchLoreEvents(events, time, floorId) {
    if (!Array.isArray(events) || events.length === 0) return;
    if (hasCoreListeners('lore_emitted')) {
      emitCoreEvent('lore_emitted', { events, time, floorId, ts: Date.now() });
    } else if (hostWin.__MVU_MAP_ATLAS__?.appendLore) {
      for (const ev of events) hostWin.__MVU_MAP_ATLAS__.appendLore(ev.name, ev.text, time, floorId);
    }
  }
  async function dispatchWbSync(forceAll = false, silent = true) {
    if (hasCoreListeners('wb_sync_requested')) {
      await emitCoreEventAsync('wb_sync_requested', { forceAll, silent, ts: Date.now() });
    } else if (hostWin.__MVU_MAP_ATLAS__?.syncWorldbook) {
      await hostWin.__MVU_MAP_ATLAS__.syncWorldbook(forceAll, silent);
    }
  }
  function dispatchFloorSettled(floorId, statData = null) {
    if (hasCoreListeners('floor_settled')) {
      emitCoreEvent('floor_settled', { floorId, statData, ts: Date.now() });
    } else {
      hostWin.__MVU_MAP_ATLAS__?.onFloorSettled?.(floorId, statData);
    }
  }

  function broadcastHudUpdate(floorId = null) {
    emitCoreEvent('stat_updated', { floorId, ts: Date.now() });
  }

  function showShadowToast(level, msg) {
    if (!shadowRoot) return false;
    let stack = shadowRoot.querySelector('.mvu-toast-stack');
    if (!stack) {
      stack = hostDoc.createElement('div');
      stack.className = 'mvu-toast-stack';
      shadowRoot.appendChild(stack);
    }
    const item = hostDoc.createElement('div');
    const safeLevel = ['success', 'warn', 'error', 'info'].includes(level) ? level : 'info';
    item.className = `mvu-toast mvu-toast-${safeLevel}`;
    const icon = safeLevel === 'success' ? '✓' : (safeLevel === 'error' ? '✕' : (safeLevel === 'warn' ? '⚠' : '◈'));
    item.innerHTML = `<span class="mvu-toast-ico">${icon}</span> <span class="mvu-toast-txt">${escapeHtml(msg)}</span>`;
    item.addEventListener('click', () => item.remove());
    stack.appendChild(item);
    while (stack.children.length > 3) stack.firstChild.remove();
    setTimeout(() => {
      if (!item.isConnected) return;
      item.classList.add('mvu-toast-out');
      setTimeout(() => item.remove(), 180);
    }, safeLevel === 'error' ? 3800 : 2600);
    return true;
  }

  function notify(level, msg) {
    if (level === 'error') console.error('[SimpleMVU7.8.44-Core]', msg);
    else if (level === 'warn') console.warn('[SimpleMVU7.8.44-Core]', msg);
    else console.log('[SimpleMVU7.8.44-Core]', msg);

    if (suppressBatchWarn && level !== 'error') return;
    if (level === 'warn' && !CONFIG.debugToast && !uiState.open) return;
    if (uiState.open && showShadowToast(level, msg)) return;

    const t = typeof toastr !== 'undefined' ? toastr : hostWin.toastr;
    if (t && typeof t[level] === 'function') {
      t[level](`MVU-Core: ${msg}`);
      return;
    }
    showShadowToast(level, msg);
  }

  function getSTContext() {
    try { if (typeof SillyTavern !== 'undefined' && typeof SillyTavern.getContext === 'function') return SillyTavern.getContext(); } catch (_) {}
    try { if (typeof hostWin.SillyTavern?.getContext === 'function') return hostWin.SillyTavern.getContext(); } catch (_) {}
    return null;
  }

  function getChatScopeKey() {
    const ctx = getSTContext();
    if (ctx) {
      if (ctx.chatId) {
        const rawId = String(ctx.chatId);
        const clean = rawId.replace(/[^a-zA-Z0-9_\-\u4e00-\u9fa5]/g, '_');
        return clean.length > 56 ? `${clean.slice(0, 56)}_${shortHash(rawId)}` : clean;
      }
      const cid = ctx.characterId ?? ctx.groupId ?? 'char';
      const firstTs = ctx.chat?.[0]?.send_date || '0';
      return `${cid}_${String(firstTs).replace(/[^a-zA-Z0-9]/g, '').slice(0, 24)}`;
    }
    return 'default_chat';
  }

  async function getLatestFloorId() {
    try {
      if (typeof getLastMessageId === 'function') {
        const id = await Promise.resolve(getLastMessageId());
        if (typeof id === 'number' && id >= 0) return id;
      }
    } catch (_) {}
    const ctx = getSTContext();
    if (ctx && Array.isArray(ctx.chat) && ctx.chat.length > 0) return ctx.chat.length - 1;
    return -1;
  }

  async function getLatestAiFloorId() {
    const ctx = getSTContext();
    if (ctx && Array.isArray(ctx.chat) && ctx.chat.length > 0) {
      for (let i = ctx.chat.length - 1; i >= 0; i--) {
        if (!ctx.chat[i]?.is_user) return i;
      }
      return -1;
    }
    const lastId = await getLatestFloorId();
    for (let i = lastId; i >= 0; i--) {
      try {
        const msgs = await getChatMessages(i);
        if (msgs?.[0] && msgs[0].role !== 'user') return i;
      } catch (_) {}
    }
    return lastId;
  }

  async function getAiFloorList(maxCount = 60) {
    const ctx = getSTContext();
    const out = [];
    if (ctx && Array.isArray(ctx.chat) && ctx.chat.length > 0) {
      for (let i = ctx.chat.length - 1; i >= 0 && out.length < maxCount; i--) {
        if (i === 0 || !ctx.chat[i]?.is_user) out.push(i);
      }
      return out;
    }
    const lastId = await getLatestFloorId();
    for (let i = lastId; i >= 0 && out.length < maxCount; i--) {
      if (i === 0) { out.push(0); break; }
      try {
        const msgs = await getChatMessages(i);
        if (msgs?.[0] && msgs[0].role !== 'user') out.push(i);
      } catch (_) {}
    }
    return out;
  }

  function readFloorVarsSync(floorId) {
    try {
      const ctx = getSTContext();
      if (!ctx || !Array.isArray(ctx.chat)) return null;
      const msg = ctx.chat[floorId];
      if (!msg) return null;
      const swipeIdx = typeof msg.swipe_id === 'number' ? msg.swipe_id : 0;
      return Array.isArray(msg.variables) ? (msg.variables[swipeIdx] || null) : null;
    } catch (_) { return null; }
  }

  async function findLatestStatFast(maxFloorId = null) {
    const ctx = getSTContext();
    let syncStartIdx = -1;
    if (ctx && Array.isArray(ctx.chat) && ctx.chat.length > 0) {
      syncStartIdx = (typeof maxFloorId === 'number' && maxFloorId >= 0)
        ? Math.min(ctx.chat.length - 1, maxFloorId)
        : (ctx.chat.length - 1);
      for (let i = syncStartIdx; i >= 0; i--) {
        if (i > 0 && ctx.chat[i]?.is_user) continue;
        const curVars = readFloorVarsSync(i);
        if (curVars && isPlainObj(curVars.stat_data)) {
          return { floorId: i, statData: curVars.stat_data, prunedHit: false };
        }
        if (curVars?.__mvu_pruned) {
          return { floorId: i, statData: null, prunedHit: true };
        }
      }
    }
    // 非 MVU 静默对话且内存全量扫无结果时，最多抽检末 2 楼与第 0 楼，避免百层无谓异步遍历
    if (typeof getVariables !== 'function') {
      return { floorId: syncStartIdx, statData: null, prunedHit: false };
    }
    const latest = syncStartIdx >= 0
      ? syncStartIdx
      : ((typeof maxFloorId === 'number' && maxFloorId >= 0) ? maxFloorId : await getLatestFloorId());
    if (latest < 0) return { floorId: -1, statData: null, prunedHit: false };
    const isLikelyNonMvu = initVarMissingForChat && !lastInitVarSource;
    let probed = 0;
    for (let i = latest; i >= 0; i--) {
      if (ctx && Array.isArray(ctx.chat) && i > 0 && ctx.chat[i]?.is_user) continue;
      if (isLikelyNonMvu && probed >= 2 && i > 0) { i = 1; continue; }
      probed++;
      try {
        const vars = await getVariables({ type: 'message', message_id: i });
        if (vars && isPlainObj(vars.stat_data)) return { floorId: i, statData: vars.stat_data, prunedHit: false };
        if (vars?.__mvu_pruned) return { floorId: i, statData: null, prunedHit: true };
      } catch (_) {}
    }
    return { floorId: latest, statData: null, prunedHit: false };
  }

  // C-4: 防备注/名称内意外出现 {{...}} 触发酒馆原生宏二次展开破坏 JSON（不影响原始 stat_data）
  function serializeStatForMacro(statObj) {
    return JSON.stringify(statObj).replace(/\{\{/g, '{ {').replace(/\}\}/g, '} }');
  }

  // 同步写入 stat_data 与原生宏可读的纯文本 mvu_stat_json（零 EJS 插件依赖）
  async function syncLatestStatToChatVar(explicitStat = null, maxFloorId = null, expectedToken = chatSessionToken) {
    if (!isSessionAlive(expectedToken)) return;
    let targetStat = isPlainObj(explicitStat) ? explicitStat : null;
    if (!targetStat) {
      const fast = await findLatestStatFast(maxFloorId);
      if (!isSessionAlive(expectedToken)) return;
      if (fast?.prunedHit) {
        notify('warn', `第 ${fast.floorId} 楼的旧存档已被清理释放，已阻止状态回滚至开场`);
        return;
      }
      targetStat = isPlainObj(fast?.statData) ? fast.statData : null;
    }
    if (!targetStat || !isSessionAlive(expectedToken)) return;
    const cloned = deepClone(targetStat);
    await patchChatVars({ stat_data: cloned, mvu_stat_json: serializeStatForMacro(cloned) }, expectedToken);
  }

  function isChatPurgedSync() {
    if (chatPurgedForSession) return true;
    try {
      const ctx = getSTContext();
      if (ctx?.chatMetadata?.variables?.__mvu_purged_v7 === true) {
        chatPurgedForSession = true;
        return true;
      }
    } catch (_) {}
    return false;
  }

  async function isChatPurgedAsync() {
    if (isChatPurgedSync()) return true;
    if (typeof getVariables === 'function') {
      try {
        const cv = await getVariables({ type: 'chat' });
        if (cv && cv.__mvu_purged_v7 === true) {
          chatPurgedForSession = true;
          return true;
        }
      } catch (_) {}
    }
    return false;
  }

  function syncChatStatMemoryFast(maxFloorId = null, explicitStat = null) {
    try {
      if (!isPlainObj(explicitStat) && isChatPurgedSync()) return false;
      const ctx = getSTContext();
      if (!ctx || !isPlainObj(ctx.chatMetadata)) return false;
      let targetStat = isPlainObj(explicitStat) ? explicitStat : null;
      let hitPruned = false;
      if (!targetStat && maxFloorId !== -1 && Array.isArray(ctx.chat) && ctx.chat.length > 0) {
        const startIdx = (typeof maxFloorId === 'number' && maxFloorId >= 0)
          ? Math.min(ctx.chat.length - 1, maxFloorId)
          : (ctx.chat.length - 1);
        for (let i = startIdx; i >= 0; i--) {
          if (i > 0 && ctx.chat[i]?.is_user) continue;
          const curVars = readFloorVarsSync(i);
          if (curVars && isPlainObj(curVars.stat_data)) {
            targetStat = curVars.stat_data;
            break;
          }
          if (curVars?.__mvu_pruned) {
            hitPruned = true;
            break;
          }
        }
      }
      if (hitPruned) return false;
      if (!targetStat) {
        const fallbackInit = cachedInitVar || (isPlainObj(ctx.chatMetadata.variables?.__mvu_init_var_v7) ? ctx.chatMetadata.variables.__mvu_init_var_v7 : null);
        if (isPlainObj(fallbackInit)) targetStat = sanitizeData(deepClone(fallbackInit));
      }
      if (!targetStat) return false;
      if (!isPlainObj(ctx.chatMetadata.variables)) ctx.chatMetadata.variables = {};
      const cloned = deepClone(targetStat);
      ctx.chatMetadata.variables.stat_data = cloned;
      ctx.chatMetadata.variables.mvu_stat_json = serializeStatForMacro(cloned);
      return true;
    } catch (_) { return false; }
  }

