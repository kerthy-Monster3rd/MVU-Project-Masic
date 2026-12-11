/* ===== MODULE: 01-bootstrap-and-host-io.js ===== */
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

/* ===== MODULE: 02-dsl-parser.js ===== */
  /* ==================== 1. 零 eval 安全递归下降指令解析器 ==================== */

  function parseUpdateCalls(scriptText, opts = null) {
    const strict = Boolean(opts && opts.strict);
    const src = String(scriptText || '')
      .replace(/^\s*```(?:[a-z][a-z0-9+-]*)?\s*/i, '')
      .replace(/\s*```\s*$/i, '');
    const len = src.length;
    let pos = 0;
    const calls = [];
    let skippedCount = 0;

    function skipWS() {
      while (pos < len) {
        const ch = src[pos];
        if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') { pos++; continue; }
        if (ch === '/' && src[pos + 1] === '/') {
          pos += 2;
          while (pos < len && src[pos] !== '\n') pos++;
          continue;
        }
        if (ch === '/' && src[pos + 1] === '*') {
          pos += 2;
          while (pos + 1 < len && !(src[pos] === '*' && src[pos + 1] === '/')) pos++;
          pos = Math.min(len, pos + 2);
          continue;
        }
        break;
      }
    }

    function parseString() {
      const quote = src[pos];
      const closeQuote = quote === '“' ? '”' : (quote === '‘' ? '’' : quote);
      if (quote !== "'" && quote !== '"' && quote !== '`' && quote !== '“' && quote !== '‘') throw new Error('Expected string');
      pos++;
      let out = '';
      while (pos < len) {
        const ch = src[pos];
        if (ch === '\\') {
          if (pos + 1 >= len) throw new Error('Truncated escape');
          const nxt = src[pos + 1];
          pos += 2;
          if (nxt === 'n') out += '\n';
          else if (nxt === 'r') out += '\r';
          else if (nxt === 't') out += '\t';
          else if (nxt === 'b') out += '\b';
          else if (nxt === 'f') out += '\f';
          else if (nxt === 'u' && pos + 4 <= len) {
            const hex = src.slice(pos, pos + 4);
            if (/^[0-9a-fA-F]{4}$/.test(hex)) { out += String.fromCharCode(parseInt(hex, 16)); pos += 4; }
            else out += 'u';
          } else out += nxt;
          continue;
        }
        if (ch === closeQuote) {
          if (quote === "'") {
            let look = pos + 1;
            while (look < len && (src[look] === ' ' || src[look] === '\t' || src[look] === '\n' || src[look] === '\r')) look++;
            const nxt = look < len ? src[look] : '';
            if (!(look >= len || ',，)]）}:：;；/'.includes(nxt))) {
              out += ch; pos++; continue;
            }
          }
          pos++;
          return out;
        }
        out += ch;
        pos++;
      }
      throw new Error('Unterminated string');
    }

    function parseNumberToken() {
      let sign = '';
      if (src[pos] === '+' || src[pos] === '-') {
        sign = src[pos++];
        while (pos < len && (src[pos] === ' ' || src[pos] === '\t')) pos++;
      }
      const numStart = pos;
      let hasDigit = false;
      while (pos < len && src[pos] >= '0' && src[pos] <= '9') { pos++; hasDigit = true; }
      if (pos < len && src[pos] === '.') {
        pos++;
        while (pos < len && src[pos] >= '0' && src[pos] <= '9') { pos++; hasDigit = true; }
      }
      if (!hasDigit) throw new Error('Invalid number');
      if (pos < len && (src[pos] === 'e' || src[pos] === 'E')) {
        pos++;
        if (src[pos] === '+' || src[pos] === '-') pos++;
        while (pos < len && src[pos] >= '0' && src[pos] <= '9') pos++;
      }
      const num = Number(sign + src.slice(numStart, pos));
      if (Number.isNaN(num)) throw new Error('NaN number');
      return num;
    }

    function parsePrimary(depth) {
      if (depth > 20) throw new Error('Max nesting depth exceeded');
      skipWS();
      if (pos >= len) throw new Error('Unexpected EOF');
      const ch = src[pos];
      if (ch === '(') {
        pos++;
        const inner = parseValue(depth + 1);
        skipWS();
        if (src[pos] !== ')') throw new Error('Expected ")" in expression');
        pos++;
        return inner;
      }
      if (ch === "'" || ch === '"' || ch === '`' || ch === '“' || ch === '‘') return parseString();
      if (ch === '{') return parseObject(depth + 1);
      if (ch === '[') return parseArray(depth + 1);
      if ((ch >= '0' && ch <= '9') || ch === '-' || ch === '+' || ch === '.') return parseNumberToken();
      if (src.startsWith('true', pos) && !/[a-zA-Z0-9_$]/.test(src[pos + 4] || '')) { pos += 4; return true; }
      if (src.startsWith('false', pos) && !/[a-zA-Z0-9_$]/.test(src[pos + 5] || '')) { pos += 5; return false; }
      if (src.startsWith('null', pos) && !/[a-zA-Z0-9_$]/.test(src[pos + 4] || '')) { pos += 4; return null; }
      if (src.startsWith('undefined', pos) && !/[a-zA-Z0-9_$]/.test(src[pos + 9] || '')) { pos += 9; return undefined; }
      throw new Error(`Unexpected token '${ch}' at ${pos}`);
    }

    function parseUnary(depth) {
      if (depth > 20) throw new Error('Max nesting depth exceeded');
      skipWS();
      if (pos < len && (src[pos] === '+' || src[pos] === '-')) {
        const save = pos;
        const op = src[pos++];
        skipWS();
        if (pos < len && src[pos] === '(') {
          const inner = parsePrimary(depth + 1);
          if (typeof inner !== 'number') throw new Error('Expected number after unary sign');
          return op === '-' ? -inner : inner;
        }
        pos = save;
      }
      return parsePrimary(depth);
    }

    function parseTerm(depth) {
      let val = parseUnary(depth);
      if (typeof val === 'number') {
        while (true) {
          const save = pos;
          skipWS();
          if (pos < len && (src[pos] === '*' || src[pos] === '/')) {
            const op = src[pos++];
            skipWS();
            const rhs = parseUnary(depth);
            if (typeof rhs !== 'number') throw new Error('Expected number in arithmetic');
            if (op === '/') {
              if (rhs === 0) throw new Error('Division by zero');
              val = val / rhs;
            } else {
              val = val * rhs;
            }
            if (!Number.isFinite(val)) throw new Error('Non-finite arithmetic result');
          } else {
            pos = save;
            break;
          }
        }
      }
      return val;
    }

    function parseValue(depth) {
      let val = parseTerm(depth);
      if (typeof val === 'number') {
        while (true) {
          const save = pos;
          skipWS();
          if (pos < len && (src[pos] === '+' || src[pos] === '-')) {
            const op = src[pos++];
            skipWS();
            const rhs = parseTerm(depth);
            if (typeof rhs !== 'number') throw new Error('Expected number in arithmetic');
            val = op === '+' ? (val + rhs) : (val - rhs);
          } else {
            pos = save;
            break;
          }
        }
      }
      return val;
    }

    function parseArray(depth) {
      pos++;
      const arr = [];
      skipWS();
      while (pos < len && src[pos] !== ']') {
        arr.push(parseValue(depth));
        skipWS();
        if (src[pos] === ',' || src[pos] === '，') { pos++; skipWS(); }
        else break;
      }
      if (src[pos] !== ']') throw new Error('Unterminated array');
      pos++;
      return arr;
    }

    function parseObject(depth) {
      pos++;
      const obj = {};
      skipWS();
      while (pos < len && src[pos] !== '}') {
        let key;
        if (src[pos] === '"' || src[pos] === "'" || src[pos] === '`' || src[pos] === '“' || src[pos] === '‘') {
          key = parseString();
        } else {
          const kStart = pos;
          while (pos < len && !/[:：\s,}\]]/.test(src[pos])) pos++;
          key = src.slice(kStart, pos).trim();
          if (!key) throw new Error('Invalid object key');
        }
        skipWS();
        if (src[pos] !== ':' && src[pos] !== '：') throw new Error('Expected ":" in object');
        pos++;
        const val = parseValue(depth);
        if (!FORBIDDEN_KEYS.has(key)) obj[key] = val;
        skipWS();
        if (src[pos] === ',' || src[pos] === '，') { pos++; skipWS(); }
        else break;
      }
      if (src[pos] !== '}') throw new Error('Unterminated object');
      pos++;
      return obj;
    }

    function seekNextCall(fromPos) {
      const m = /_\s*\.\s*([a-zA-Z][a-zA-Z0-9_]*)\s*[\(（]/.exec(src.slice(fromPos));
      return m ? (fromPos + m.index) : len;
    }

    while (pos < len) {
      skipWS();
      while (pos < len && (src[pos] === ';' || src[pos] === '；')) { pos++; skipWS(); }
      if (pos >= len) break;

      const stmtStart = pos;
      try {
        if (src[pos] !== '_') throw new Error('Statement must start with _.');
        pos++; skipWS();
        if (src[pos] !== '.') throw new Error('Expected "." after "_"');
        pos++; skipWS();
        const mStart = pos;
        while (pos < len && (pos === mStart ? /[a-zA-Z]/.test(src[pos]) : /[a-zA-Z0-9_]/.test(src[pos]))) pos++;
        const method = src.slice(mStart, pos);
        if (!ALLOWED_METHODS.has(method) && !customCommands.has(method)) throw new Error(`Disallowed method: ${method}`);
        skipWS();
        if (src[pos] !== '(' && src[pos] !== '（') throw new Error('Expected "("');
        pos++; skipWS();

        const args = [];
        while (pos < len && src[pos] !== ')' && src[pos] !== '）') {
          args.push(parseValue(0));
          skipWS();
          if (src[pos] === ',' || src[pos] === '，') { pos++; skipWS(); }
          else break;
        }
        if (src[pos] !== ')' && src[pos] !== '）') throw new Error('Expected ")"');
        pos++;
        calls.push({ method, args });
      } catch (err) {
        const snippet = src.slice(stmtStart, Math.min(len, stmtStart + 60));
        if (strict) {
          return { calls, skippedCount: skippedCount + 1, error: `${err.message} (片段: ${snippet})` };
        }
        skippedCount++;
        console.warn('[SimpleMVU7.8.44-Core] 跳过异常/非指令片段:', snippet, err.message);
        pos = seekNextCall(stmtStart + 1);
      }
    }
    return { calls, skippedCount, error: null };
  }

/* ===== MODULE: 03-worldbook-and-diagnostics.js ===== */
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
      reloadPrefsFromStorage();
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

  async function installInitVarToWorldbook(overwrite = true, templateObj = {}) {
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

      const effectiveTpl = isPlainObj(templateObj) ? templateObj : {};
      const contentStr = JSON.stringify(effectiveTpl, null, 2);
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

/* ===== MODULE: 04-rules-and-execution.js ===== */
  /* ==================== 3. 通用路径解析、中性清洗与指令执行器 ==================== */

  function parsePath(path) {
    if (Array.isArray(path)) {
      const arr = path.map(s => String(s ?? '').trim());
      if (arr.length === 0 || arr.length > 3 || arr.some(k => !k || FORBIDDEN_KEYS.has(k))) return [];
      return arr;
    }
    const str = String(path || '').trim();
    if (!str) return [];

    const keys = [];
    let buf = '';
    let depth = 0;
    let expectSegment = true;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (depth === 0 && ch === '[' && (str[i + 1] === '"' || str[i + 1] === "'")) {
        if (buf.trim()) {
          keys.push(buf.trim());
          buf = '';
        }
        const quote = str[i + 1];
        i += 2;
        let quoted = '';
        let closed = false;
        while (i < str.length) {
          if (str[i] === quote) { closed = true; break; }
          if (str[i] === '\\' && i + 1 < str.length) { quoted += str[i + 1]; i += 2; }
          else { quoted += str[i]; i++; }
        }
        if (!closed) return [];
        const qTrim = quoted.trim();
        if (!qTrim) return [];
        keys.push(qTrim);
        while (i < str.length && str[i] !== ']') i++;
        if (str[i] !== ']') return [];
        expectSegment = false;
        if (str[i + 1] === '.') { i++; expectSegment = true; }
        continue;
      }
      if (ch === '(' || ch === '（' || ch === '[' || ch === '【') { depth++; buf += ch; expectSegment = false; }
      else if (ch === ')' || ch === '）' || ch === ']' || ch === '】') { depth = Math.max(0, depth - 1); buf += ch; }
      else if (ch === '.' && depth === 0) {
        if (i > 0 && /\d/.test(str[i - 1]) && i + 1 < str.length && /\d/.test(str[i + 1])) {
          buf += ch;
        } else {
          const seg = buf.trim();
          if (!seg) return [];
          keys.push(seg);
          buf = '';
          expectSegment = true;
        }
      } else {
        buf += ch;
        if (!/\s/.test(ch)) expectSegment = false;
      }
    }
    if (expectSegment) return [];
    if (buf.trim()) keys.push(buf.trim());
    if (keys.length === 0 || keys.length > 3 || keys.some(k => !k || FORBIDDEN_KEYS.has(k))) return [];
    return keys;
  }

  function stripForbiddenKeys(node) {
    if (!isPlainObj(node)) return;
    for (const k of Object.keys(node)) {
      if (FORBIDDEN_KEYS.has(k)) {
        delete node[k];
      } else if (isPlainObj(node[k])) {
        stripForbiddenKeys(node[k]);
      }
    }
  }

  function sanitizeData(data, touchedPaths = null, prevData = null, outMeta = null, isManualSave = false) {
    if (!isPlainObj(data)) return data;
    stripForbiddenKeys(data);
    if (customSanitizers.size > 0) {
      const hookCtx = {
        touchedPaths: touchedPaths || new Set(),
        prevData,
        outMeta,
        config: { ...CONFIG },
        isManualSave: Boolean(isManualSave),
        notify
      };
      for (const [sid, sfn] of customSanitizers.entries()) {
        try { sfn(data, hookCtx); } catch (err) { console.warn('[SimpleMVU7.8.44-Core] 自定义 Sanitizer 异常:', sid, err); }
      }
      stripForbiddenKeys(data);
    }
    return data;
  }

  const RE_CHAR_TARGET_LINE = /(?:^|[\n|｜])\s*(?:[-*+]\s+|[•▪▸▶]\s*)*(?:\*\*|__|[*_`])?\s*目标\s*(?:\*\*|__|[*_`])?\s*[:：]/;

  function extractTimeTag(text) {
    const cleanText = String(text || '').replace(RE_THINK_TAG, '').replace(RE_WORLD_TAG, '');
    RE_TIME_TAG.lastIndex = 0;
    const matches = [...cleanText.matchAll(RE_TIME_TAG)];
    if (matches.length === 0) return null;
    const lastMatch = matches[matches.length - 1];
    const rawInner = String(lastMatch[1] ?? lastMatch[2] ?? '').replace(/\s+/g, ' ').trim();
    if (!rawInner) return null;
    const parts = rawInner.split(/[|｜]/).map(s => s.replace(/\*\*|__|`/g, '').trim());
    const badTokens = new Set(['', '纪年与时间', '地点', '当前地点', '环境氛围', '无', '未知', '待定']);
    const time = parts[0] && !badTokens.has(parts[0]) ? parts[0] : '';
    const loc = parts[1] && !badTokens.has(parts[1]) ? parts[1] : '';
    return (!time && !loc) ? null : { time, loc };
  }

  function extractCharCards(text) {
    const cleanText = String(text || '').replace(RE_THINK_TAG, '').replace(RE_WORLD_TAG, '');
    RE_CHAR_TAG.lastIndex = 0;
    const cards = [];
    for (const m of cleanText.matchAll(RE_CHAR_TAG)) {
      const inner = String(m[1] ?? m[2] ?? '').trim();
      if (inner && RE_CHAR_TARGET_LINE.test(inner)) cards.push(inner);
    }
    return cards;
  }

  function extractUpdateScript(text) {
    const cleanText = String(text || '').replace(RE_THINK_TAG, '').replace(RE_WORLD_TAG, '');
    RE_UPDATE_CLOSED.lastIndex = 0;
    const matches = [...cleanText.matchAll(RE_UPDATE_CLOSED)];
    if (matches.length > 0) return { script: matches[matches.length - 1][1], truncated: false };
    RE_UPDATE_OPEN.lastIndex = 0;
    const openMatches = [...cleanText.matchAll(RE_UPDATE_OPEN)];
    if (openMatches.length > 0) {
      const lastOpen = openMatches[openMatches.length - 1];
      const tail = cleanText.slice(lastOpen.index + lastOpen[0].length);
      if (tail.trim()) return { script: tail, truncated: true };
    }
    return null;
  }

  function extractLoreEventsFromMessage(rawMessage) {
    const ext = extractUpdateScript(rawMessage);
    if (!ext || !ext.script) return [];
    const { calls } = parseUpdateCalls(ext.script);
    const out = [];
    for (const c of calls) {
      if (c.method === 'lore') {
        const cn = String(c.args[0] || '').trim();
        const et = String(c.args[1] || '').trim();
        if (cn && et) out.push({ name: cn, text: et });
      }
    }
    return out;
  }

  function computeUpdateScriptSig(rawMessage) {
    const ext = extractUpdateScript(rawMessage);
    const payload = ext ? `${ext.truncated ? 'T:' : 'C:'}${String(ext.script || '').trim()}` : 'NONE';
    return `${shortHash(payload)}_${payload.length}`;
  }

  function computeTimeTagSig(rawMessage) {
    const ts = extractTimeTag(rawMessage);
    const payload = ts ? `${ts.time}|${ts.loc}` : 'NONE';
    return `${shortHash(payload)}_${payload.length}`;
  }

  function computeCharCardsSig(rawMessage) {
    const cards = extractCharCards(rawMessage);
    const payload = cards.length > 0 ? cards.join('\n---\n') : 'NONE';
    return `${shortHash(payload)}_${payload.length}`;
  }

  function computeStatSig(statObj) {
    if (!isPlainObj(statObj)) return 'NONE';
    const payload = JSON.stringify(statObj);
    return `${shortHash(payload)}_${payload.length}`;
  }

  function computeTurnDelta(baseData, nextData) {
    if (!isPlainObj(baseData) || !isPlainObj(nextData)) return null;
    const numericDeltas = [];
    const added = [];
    const removed = [];
    const changed = [];

    const walk = (prevNode, nextNode, prefix) => {
      const keys = new Set([...Object.keys(prevNode || {}), ...Object.keys(nextNode || {})]);
      for (const k of keys) {
        if (FORBIDDEN_KEYS.has(k)) continue;
        const p = prefix ? `${prefix}.${k}` : k;
        const hasP = isPlainObj(prevNode) && Object.prototype.hasOwnProperty.call(prevNode, k);
        const hasN = isPlainObj(nextNode) && Object.prototype.hasOwnProperty.call(nextNode, k);
        const pv = hasP ? prevNode[k] : undefined;
        const nv = hasN ? nextNode[k] : undefined;
        if (isPlainObj(pv) && isPlainObj(nv)) {
          walk(pv, nv, p);
          continue;
        }
        if (!hasP && hasN) {
          added.push(p);
          if (typeof nv === 'number' && Number.isFinite(nv)) {
            numericDeltas.push({ path: p, from: 0, to: nv, delta: nv });
          }
          continue;
        }
        if (hasP && !hasN) {
          removed.push(p);
          if (typeof pv === 'number' && Number.isFinite(pv)) {
            numericDeltas.push({ path: p, from: pv, to: 0, delta: -pv });
          }
          continue;
        }
        if (typeof pv === 'number' && typeof nv === 'number' && Number.isFinite(pv) && Number.isFinite(nv)) {
          if (nv !== pv) numericDeltas.push({ path: p, from: pv, to: nv, delta: nv - pv });
          continue;
        }
        if (JSON.stringify(pv) !== JSON.stringify(nv)) {
          changed.push({ path: p, from: pv, to: nv });
        }
      }
    };
    walk(baseData, nextData, '');

    const changeCount = numericDeltas.length + added.length + removed.length + changed.length;
    if (changeCount === 0) return null;
    return { mode: 'delta', numericDeltas, added, removed, changed, changeCount };
  }

  function applyUpdateScript(baseData, scriptText, _seedKey = '', outMeta = null, timeSync = null) {
    const clone = deepClone(isPlainObj(baseData) ? baseData : {});
    const touchedPaths = new Set();
    const loreEvents = [];

    if (timeSync) {
      const envRoot = isPlainObj(clone['环境']) ? '环境' : (isPlainObj(clone['世界']) ? '世界' : null);
      if (envRoot) {
        if (timeSync.time && '时间' in clone[envRoot]) {
          clone[envRoot]['时间'] = timeSync.time;
          touchedPaths.add(`${envRoot}.时间`);
        }
        if (timeSync.loc && '地点' in clone[envRoot]) {
          clone[envRoot]['地点'] = timeSync.loc;
          touchedPaths.add(`${envRoot}.地点`);
        }
      }
    }

    const getByPath = (obj, keys) => {
      let cur = obj;
      for (const k of keys) {
        if (cur == null || typeof cur !== 'object') return undefined;
        cur = cur[k];
      }
      return cur;
    };

    const setByPath = (obj, keys, val) => {
      if (!keys.length || keys.length > 3 || keys.some(k => !k || FORBIDDEN_KEYS.has(k))) return;
      let cur = obj;
      for (let i = 0; i < keys.length - 1; i++) {
        const k = keys[i];
        if (cur[k] === undefined || cur[k] === null) cur[k] = {};
        else if (!isPlainObj(cur[k])) return;
        cur = cur[k];
      }
      const lastKey = keys[keys.length - 1];
      const target = cur[lastKey];
      if (typeof val === 'string' && /^[+-]?\d+(?:\.\d+)?$/.test(val.trim()) && typeof target === 'number') {
        val = Number(val.trim());
      }
      if (isPlainObj(target) && !isPlainObj(val)) {
        if (keys.length >= 2 && (val === null || val === undefined)) {
          touchedPaths.add(keys.join('.'));
          delete cur[lastKey];
          return;
        }
        notify('warn', `拦截覆盖对象结构的危险操作: ${keys.join('.')}`);
        return;
      }
      touchedPaths.add(keys.join('.'));
      cur[lastKey] = val;
    };

    const unsetByPath = (obj, keys) => {
      if (!keys.length || keys.length > 3 || keys.some(k => !k || FORBIDDEN_KEYS.has(k))) return;
      if (keys.length === 1) {
        if (Object.prototype.hasOwnProperty.call(obj, keys[0])) {
          touchedPaths.add(keys[0]);
          delete obj[keys[0]];
        }
        return;
      }
      let cur = obj;
      for (let i = 0; i < keys.length - 1; i++) {
        if (!isPlainObj(cur)) return;
        cur = cur[keys[i]];
      }
      if (!isPlainObj(cur)) return;
      const leafKey = keys[keys.length - 1];
      if (Object.prototype.hasOwnProperty.call(cur, leafKey)) {
        touchedPaths.add(keys.join('.'));
        delete cur[leafKey];
      }
    };

    const adjustNumber = (path, delta, sign) => {
      const keys = parsePath(path);
      const numDelta = Number(delta);
      if (!keys.length || keys.length > 3 || !Number.isFinite(numDelta)) return;
      const curVal = getByPath(clone, keys);
      if (isPlainObj(curVal)) {
        notify('warn', `拦截对对象执行数值增减: ${keys.join('.')}`);
        return;
      }
      if (curVal !== undefined && curVal !== null && Number.isNaN(Number(curVal))) return;
      setByPath(clone, keys, (Number(curVal) || 0) + sign * numDelta);
    };

    const api = {
      set: (path, val) => setByPath(clone, parsePath(path), val),
      add: (path, delta) => adjustNumber(path, delta, 1),
      sub: (path, delta) => adjustNumber(path, delta, -1),
      unset: (path) => unsetByPath(clone, parsePath(path)),
      del: (path) => unsetByPath(clone, parsePath(path)),
      delete: (path) => unsetByPath(clone, parsePath(path)),
      remove: (path) => unsetByPath(clone, parsePath(path)),
      clear: (path) => {
        const keys = parsePath(path);
        if (!keys.length) return;
        const curVal = getByPath(clone, keys);
        if (Array.isArray(curVal)) setByPath(clone, keys, []);
        else if (isPlainObj(curVal)) setByPath(clone, keys, {});
      },
      lore: (charName, eventText) => {
        const cn = String(charName || '').trim(), et = String(eventText || '').trim();
        if (cn && et) loreEvents.push({ name: cn, text: et });
      }
    };

    const { calls, skippedCount } = parseUpdateCalls(scriptText);
    for (const c of calls) {
      try {
        if (Object.prototype.hasOwnProperty.call(api, c.method)) api[c.method](...c.args);
        else if (customCommands.has(c.method)) {
          customCommands.get(c.method)({
            stat: clone, baseData, touchedPaths,
            setByPath: (path, val) => setByPath(clone, parsePath(path), val),
            getByPath: (path) => getByPath(clone, parsePath(path)),
            parsePath, notify, api
          }, ...c.args);
        }
      } catch (err) {
        console.warn('[SimpleMVU7.8.44-Core] 执行指令异常:', c.method, err);
      }
    }
    if (skippedCount > 0) notify('warn', `有 ${skippedCount} 条变量指令格式异常或非白名单语句已安全跳过`);
    if (outMeta && typeof outMeta === 'object') outMeta.loreEvents = loreEvents;
    return sanitizeData(clone, touchedPaths, baseData, outMeta);
  }

/* ===== MODULE: 05-floor-pipeline.js ===== */
  /* ==================== 4. 楼层串行处理、级联重算与旧层清理 ==================== */

  async function ensureInitData(forceReset = false, expectedToken = chatSessionToken, explicitInitData = null, explicitSourceName = '', batchMode = false) {
    try {
      if (!isSessionAlive(expectedToken)) return null;
      if (!isPlainObj(explicitInitData) && (await isChatPurgedAsync())) return null;
      const msgs0 = await getChatMessages(0);
      if (!isSessionAlive(expectedToken) || !msgs0 || msgs0.length === 0) return null;
      const vars0 = (await getVariables({ type: 'message', message_id: 0 })) || {};
      if (!isSessionAlive(expectedToken)) return null;
      if (vars0.stat_data && !forceReset) {
        if (!cachedInitVar && !initVarMissingForChat) {
          await loadInitVar(false, true).catch(() => {});
          if (!isSessionAlive(expectedToken)) return null;
        }
        const isL0Frontier = (await getLatestAiFloorId()) <= 0;
        if (!isSessionAlive(expectedToken)) return null;
        if (isL0Frontier) syncChatStatMemoryFast(null, vars0.stat_data);
        return vars0.stat_data;
      }
      let initData = null;
      if (isPlainObj(explicitInitData)) {
        initData = deepClone(explicitInitData);
        let cfgOverride = null;
        if (isPlainObj(initData.__mvu_config)) {
          cfgOverride = deepClone(initData.__mvu_config);
          delete initData.__mvu_config;
        }
        applyChatConfigOverrides(cfgOverride);
        if (explicitSourceName) lastInitVarSource = explicitSourceName;
        chatPurgedForSession = false;
        initVarMissingForChat = false;
        cachedInitVar = deepClone(initData);
        patchChatVars({ __mvu_init_var_v7: deepClone(initData), __mvu_purged_v7: undefined }, expectedToken);
      } else {
        initData = await loadInitVar(forceReset);
      }
      if (!isSessionAlive(expectedToken)) return null;
      if (initData) {
        const extracted0 = extractUpdateScript(msgs0[0].message);
        const time0 = extractTimeTag(msgs0[0].message);
        const charCards0 = extractCharCards(msgs0[0].message);
        const meta0 = { loreEvents: [] };
        const final0 = (extracted0 !== null || time0 !== null)
          ? applyUpdateScript(initData, extracted0?.script || '', 'L0', meta0, time0)
          : sanitizeData(deepClone(initData));
        if (!isSessionAlive(expectedToken)) return null;
        // C-3: 写入 L0 源码/场记/角色卡指纹，防止百层长局修开场白错别字触发全量级联重算
        const nextVars0 = {
          ...vars0,
          stat_data: final0,
          __mvu_floor_id: 0,
          __mvu_src_sig: computeUpdateScriptSig(msgs0[0].message),
          __mvu_time_sig: computeTimeTagSig(msgs0[0].message),
          __mvu_char_sig: computeCharCardsSig(msgs0[0].message)
        };
        delete nextVars0.__mvu_turn_delta;
        delete nextVars0.__mvu_pruned;
        await replaceVariables(nextVars0, { type: 'message', message_id: 0 });
        if (!isSessionAlive(expectedToken)) return null;
        const isL0Frontier = !batchMode && (await getLatestAiFloorId()) <= 0;
        if (!isSessionAlive(expectedToken)) return null;
        if (!batchMode) {
          if (isL0Frontier) {
            syncChatStatMemoryFast(null, final0);
            await syncLatestStatToChatVar(final0, null, expectedToken);
          } else {
            await syncLatestStatToChatVar(null, null, expectedToken);
          }
          if (!isSessionAlive(expectedToken)) return null;
        }
        if (forceReset && isL0Frontier) dispatchPruneGhost(0, true);
        dispatchRecordStat(final0, 0, isL0Frontier, null, batchMode);
        const hasChar0 = charCards0.length > 0;
        const hasLore0 = meta0.loreEvents.length > 0;
        if (hasChar0) {
          await dispatchSaveCharCards(charCards0, 0, true);
        }
        if (hasLore0 && isSessionAlive(expectedToken)) {
          const curTime0 = String(final0?.['环境']?.['时间'] ?? final0?.['世界']?.['时间'] ?? '').trim();
          dispatchLoreEvents(meta0.loreEvents, curTime0, 0);
        }
        if ((hasChar0 || hasLore0) && !batchMode && CONFIG.autoWorldbookSync && isL0Frontier && isSessionAlive(expectedToken)) {
          await dispatchWbSync(false, true);
        }
        if (!batchMode) {
          broadcastHudUpdate(0);
          updateFabBadge();
        }
        return final0;
      }
    } catch (err) {
      notify('error', `初始化失败: ${err.message}`);
    }
    return null;
  }

  async function resetChatSession({ removeChatInitVar = true, markPurged = true } = {}) {
    const myToken = chatSessionToken;
    return enqueueEngineTask(async () => {
      if (!isSessionAlive(myToken)) return false;
      clearTimeout(tailRecoverTimer);
      tailRecoverTimer = null;
      pendingTailRollback = null;
      clearTimeout(continueRecoverTimer);
      continueRecoverTimer = null;
      pendingContinueFloor = null;
      batchMinFloor = -1;
      batchLastFloor = -1;
      batchPrunedFrom = -1;
      batchProcessedFloors.clear();
      cachedInitVar = null;
      lastInitVarSource = '';
      initVarMissingForChat = true;
      warnedMissing = true;
      warnedTagWithoutInit = false;
      lastPrunedFloor = 0;
      chatPurgedForSession = Boolean(markPurged);
      applyChatConfigOverrides(null);
      uiState.originalData = null;
      uiState.draftData = null;
      uiState.pendingFloorSwitch = null;

      await patchChatVars({
        stat_data: undefined,
        mvu_stat_json: undefined,
        __mvu_init_var_v7: undefined,
        __mvu_purged_v7: markPurged ? true : undefined
      }, myToken);

      try {
        const ctx = getSTContext();
        if (isPlainObj(ctx?.chatMetadata?.variables)) {
          delete ctx.chatMetadata.variables.stat_data;
          delete ctx.chatMetadata.variables.mvu_stat_json;
          delete ctx.chatMetadata.variables.__mvu_init_var_v7;
          if (markPurged) ctx.chatMetadata.variables.__mvu_purged_v7 = true;
          else delete ctx.chatMetadata.variables.__mvu_purged_v7;
        }
      } catch (_) {}

      if (removeChatInitVar) {
        try {
          let chatBook = '';
          if (typeof getChatWorldbookName === 'function') {
            chatBook = await Promise.resolve(getChatWorldbookName('current')) || '';
          }
          // REDLINE-6: 仅清理本对话专属 MVU_Atlas_* 聊天世界书中的 [InitVar]，严禁改写角色主世界书
          if (chatBook && chatBook.startsWith('MVU_Atlas_')) {
            const dropInit = (list) => Array.isArray(list) ? list.filter(e => !isInitVarEntry(e)) : list;
            if (typeof updateWorldbookWith === 'function') {
              await Promise.resolve(updateWorldbookWith(chatBook, dropInit));
            } else if (typeof getWorldbook === 'function' && typeof replaceWorldbook === 'function') {
              const cur = await Promise.resolve(getWorldbook(chatBook));
              if (Array.isArray(cur) && cur.some(isInitVarEntry)) {
                await Promise.resolve(replaceWorldbook(chatBook, dropInit(cur)));
              }
            }
          }
        } catch (_) {}
      }

      if (isSessionAlive(myToken)) {
        broadcastHudUpdate(null);
        updateFabBadge();
        if (uiState.open) renderModal();
      }
      return true;
    });
  }

  async function pruneOldVariables(currentMsgId, expectedToken = chatSessionToken) {
    const rawKeep = Math.floor(Number(CONFIG.keepRecentFloors) || 0);
    const keep = rawKeep > 0 ? Math.max(6, rawKeep) : 0;
    if (keep <= 0 || currentMsgId <= keep || !isSessionAlive(expectedToken)) return 0;
    const cutoff = currentMsgId - keep;
    if (lastPrunedFloor > cutoff) lastPrunedFloor = 0;
    const start = Math.max(1, lastPrunedFloor + 1);
    if (start > cutoff) return 0;
    let cleaned = 0;
    const ctx = getSTContext();
    const hasHeavyKeys = (v) => Boolean(v && ('stat_data' in v || '__mvu_turn_delta' in v || '__mvu_src_sig' in v || '__mvu_time_sig' in v || '__mvu_char_sig' in v || '__mvu_parent_sig' in v));
    for (let i = start; i <= cutoff; i++) {
      if (!isSessionAlive(expectedToken)) return cleaned;
      if (ctx && Array.isArray(ctx.chat) && i > 0 && ctx.chat[i]?.is_user) continue;
      try {
        const fastV = readFloorVarsSync(i);
        if (fastV && !hasHeavyKeys(fastV)) continue;
        const vars = fastV || await getVariables({ type: 'message', message_id: i });
        if (!isSessionAlive(expectedToken)) return cleaned;
        // 保留轻量数字字段 __mvu_floor_id 以维持删中间楼层位移检测，仅清理重型变量与签名
        if (hasHeavyKeys(vars)) {
          const nextVars = { ...vars };
          delete nextVars.stat_data; delete nextVars.__mvu_turn_delta;
          delete nextVars.__mvu_src_sig; delete nextVars.__mvu_time_sig; delete nextVars.__mvu_char_sig; delete nextVars.__mvu_parent_sig;
          nextVars.__mvu_pruned = true;
          await replaceVariables(nextVars, { type: 'message', message_id: i });
          cleaned++;
        }
      } catch (_) {}
    }
    if (isSessionAlive(expectedToken)) lastPrunedFloor = cutoff;
    return cleaned;
  }

  async function processMessageCore(msgId, allowPrune = false, pruneSameFloor = true, batchMode = false, expectedToken = chatSessionToken, explicitBaseData = null, outResult = null) {
    try {
      if (!isSessionAlive(expectedToken) || msgId == null || msgId < 0) return false;
      if (msgId === 0) {
        const l0 = await ensureInitData(true, expectedToken, null, '', batchMode);
        if (outResult && isPlainObj(l0)) outResult.statData = l0;
        return Boolean(l0);
      }

      const msgs = await getChatMessages(msgId);
      if (!isSessionAlive(expectedToken)) return false;
      const msgObj = msgs?.[0];
      if (!msgObj || msgObj.role === 'user') return false;

      const extracted = extractUpdateScript(msgObj.message);
      let baseData = isPlainObj(explicitBaseData) ? explicitBaseData : null;
      if (!baseData) {
        const prevFast = await findLatestStatFast(msgId - 1);
        if (!isSessionAlive(expectedToken)) return false;
        if (prevFast?.prunedHit) {
          notify('error', `第 ${prevFast.floorId} 楼的旧存档已被清理释放，无法从此处重算第 ${msgId} 楼`);
          return false;
        }
        baseData = isPlainObj(prevFast?.statData) ? prevFast.statData : null;
      }
      if (!baseData) {
        const wakeByTag = initVarMissingForChat && extracted !== null;
        baseData = await ensureInitData(wakeByTag, expectedToken);
      }
      if (!isSessionAlive(expectedToken)) return false;
      if (!baseData) {
        if (extracted !== null && !batchMode && !warnedTagWithoutInit && !(await isChatPurgedAsync())) {
          warnedTagWithoutInit = true;
          notify('info', '检测到变量指令但尚未启用状态账本，请点边缘「◈ 菜单」初始化或绑定 [InitVar]');
        }
        return false;
      }

      const timeSync = extractTimeTag(msgObj.message);
      const charCards = extractCharCards(msgObj.message);
      if (extracted?.truncated) notify('warn', `第 ${msgId} 层 <UpdateVariable> 未闭合，已启用截断抢救模式`);
      const updateMeta = { loreEvents: [] };
      const nextData = (extracted !== null || timeSync !== null)
        ? applyUpdateScript(baseData, extracted?.script || '', `L${msgId}_${msgObj.message.length}`, updateMeta, timeSync)
        : deepClone(baseData);

      const turnDelta = computeTurnDelta(baseData, nextData);
      const curVars = (await getVariables({ type: 'message', message_id: msgId })) || {};
      if (!isSessionAlive(expectedToken)) return false;
      const nextVars = {
        ...curVars,
        stat_data: nextData,
        __mvu_floor_id: msgId,
        __mvu_parent_sig: computeStatSig(baseData),
        __mvu_src_sig: computeUpdateScriptSig(msgObj.message),
        __mvu_time_sig: computeTimeTagSig(msgObj.message),
        __mvu_char_sig: computeCharCardsSig(msgObj.message)
      };
      delete nextVars.__mvu_pruned;
      if (turnDelta) nextVars.__mvu_turn_delta = turnDelta;
      else delete nextVars.__mvu_turn_delta;
      await replaceVariables(nextVars, { type: 'message', message_id: msgId });
      if (!isSessionAlive(expectedToken)) return false;

      const actualLatestAi = await getLatestAiFloorId();
      if (!isSessionAlive(expectedToken)) return false;
      const isFrontier = actualLatestAi < 0 || msgId >= actualLatestAi;
      if (isFrontier && !batchMode) {
        syncChatStatMemoryFast(null, nextData);
      }
      // 变量落盘后立即广播 HUD 刷新，彻底消除世界书同步 I/O 导致的手机端灰条闪烁与延迟
      if (!batchMode) {
        broadcastHudUpdate(msgId);
        ensureMountedUI();
        updateFabBadge();
      }
      if (isFrontier && !batchMode) {
        await syncLatestStatToChatVar(nextData, null, expectedToken);
        if (!isSessionAlive(expectedToken)) return false;
        if (pruneSameFloor) dispatchPruneGhost(msgId, true);
      }
      const prevFloorLoc = String(baseData?.['环境']?.['地点'] ?? baseData?.['世界']?.['地点'] ?? '').trim() || null;
      dispatchRecordStat(nextData, msgId, isFrontier, prevFloorLoc, batchMode);

      // 自动解析并归档本层 <character> 卡片（传入 floorId 防删楼幽灵，先入库再追加 _.lore 经历）
      const hasNewCharArchived = await dispatchSaveCharCards(charCards, msgId, true);
      if (!isSessionAlive(expectedToken)) return false;
      if (updateMeta.loreEvents.length > 0) {
        const curTime = String(nextData?.['环境']?.['时间'] ?? nextData?.['世界']?.['时间'] ?? '').trim();
        dispatchLoreEvents(updateMeta.loreEvents, curTime, msgId);
      }
      if (outResult && typeof outResult === 'object') outResult.statData = nextData;
      if (!batchMode) {
        if (CONFIG.autoWorldbookSync && (isFrontier || hasNewCharArchived || updateMeta.loreEvents.length > 0)) {
          await dispatchWbSync(false, true);
        }
        if (allowPrune) await pruneOldVariables(msgId, expectedToken);
        if (isSessionAlive(expectedToken)) dispatchFloorSettled(msgId, nextData);
      }
      return true;
    } catch (err) {
      notify('error', `更新第 ${msgId} 层失败: ${err.message}`);
      return false;
    }
  }

  // 历史楼层编辑/手动保存/删中间层后，批量向后级联重算所有后续 AI 楼层（末尾一次性同步世界书与 HUD，防 I/O 风暴）
  async function recalcSubsequentAiFloors(afterFloorId, expectedToken = chatSessionToken, seedBaseData = null, outSummary = null) {
    if (!isSessionAlive(expectedToken)) return 0;
    const latestId = await getLatestFloorId();
    if (!isSessionAlive(expectedToken) || latestId <= afterFloorId) return 0;
    if (lastPrunedFloor > afterFloorId) lastPrunedFloor = Math.max(0, afterFloorId);
    const ctx = getSTContext();
    dispatchPruneGhost(afterFloorId, false);
    let count = 0;
    let runningBase = isPlainObj(seedBaseData) ? seedBaseData : null;
    let lastAiFloor = afterFloorId;
    const prevSuppressWarn = suppressBatchWarn;
    suppressBatchWarn = true;
    try {
      for (let i = afterFloorId + 1; i <= latestId; i++) {
        if (!isSessionAlive(expectedToken)) return count;
        if (ctx && Array.isArray(ctx.chat) && ctx.chat[i]?.is_user) continue;
        const stepOut = { statData: null };
        const ok = await processMessageCore(i, false, false, true, expectedToken, runningBase, stepOut);
        if (ok) {
          count++;
          lastAiFloor = i;
          if (isPlainObj(stepOut.statData)) runningBase = stepOut.statData;
        }
      }
    } finally {
      suppressBatchWarn = prevSuppressWarn;
    }
    if (outSummary && typeof outSummary === 'object') {
      outSummary.lastStat = runningBase;
      outSummary.lastFloorId = lastAiFloor;
    }
    if (count > 0 && isSessionAlive(expectedToken)) {
      if (isPlainObj(runningBase)) {
        syncChatStatMemoryFast(null, runningBase);
        await syncLatestStatToChatVar(runningBase, null, expectedToken);
      } else {
        syncChatStatMemoryFast();
        await syncLatestStatToChatVar(null, null, expectedToken);
      }
      if (CONFIG.autoWorldbookSync && isSessionAlive(expectedToken)) await dispatchWbSync(false, true);
      if (isSessionAlive(expectedToken)) {
        broadcastHudUpdate(null);
        ensureMountedUI();
        updateFabBadge();
        dispatchFloorSettled(lastAiFloor, runningBase);
      }
    }
    return count;
  }

  function processMessage(msgId, allowPrune = false, pruneSameFloor = true) {
    const myToken = chatSessionToken;
    return enqueueEngineTask(() => processMessageCore(msgId, allowPrune, pruneSameFloor, false, myToken));
  }

/* ===== MODULE: 06-ui-styles-and-editor.js ===== */
  /* ==================== 5. 核心终端 UI & 可拖拽悬浮球 ==================== */

  const uiState = {
    open: false,
    mainMode: 'editor',
    selectedFloorId: -1,
    floorList: [],
    originalData: null,
    draftData: null,
    activeTab: '',
    pendingFloorSwitch: null,
    _lastRenderKey: ''
  };
  let rootHostEl = null, shadowRoot = null, fabEl = null, backdropEl = null, modalOpenedAt = 0;
  let cachedFabPos = loadJsonStorage(FAB_POS_KEY, null);
  let lastFabClampW = 0, lastFabClampH = 0;
  let activeDragCleanup = null;
  let cleanupListeners = [];

  function computeDiffs(orig, draft, prefix = [], out = []) {
    if (orig === undefined && draft === undefined) return out;
    if (isPlainObj(orig) && isPlainObj(draft)) {
      for (const k of new Set([...Object.keys(orig), ...Object.keys(draft)])) {
        const hasO = Object.prototype.hasOwnProperty.call(orig, k);
        const hasD = Object.prototype.hasOwnProperty.call(draft, k);
        if (hasO && !hasD) out.push({ type: 'del', path: [...prefix, k] });
        else if (!hasO && hasD) out.push({ type: 'add', path: [...prefix, k] });
        else computeDiffs(orig[k], draft[k], [...prefix, k], out);
      }
      return out;
    }
    if (JSON.stringify(orig) !== JSON.stringify(draft)) out.push({ type: 'mod', path: prefix });
    return out;
  }

  function buildCoreCSS() {
    const savedPos = cachedFabPos;
    const vw = hostWin.visualViewport?.width || hostWin.innerWidth || 360;
    const vh = hostWin.visualViewport?.height || hostWin.innerHeight || 640;
    let fabPosCss = 'right:8px;top:44vh;top:44dvh;';
    if (savedPos && typeof savedPos.yRatio === 'number' && Number.isFinite(savedPos.yRatio)) {
      const side = savedPos.side === 'left' ? 'left' : 'right';
      const yRatio = Math.max(0.06, Math.min(0.92, savedPos.yRatio));
      const left = side === 'left' ? 6 : Math.max(6, Math.round(vw - 88));
      const top = Math.max(12, Math.min(Math.round(vh - 40), Math.round(vh * yRatio)));
      fabPosCss = `left:${left}px;top:${top}px;right:auto;`;
    } else if (savedPos && typeof savedPos.left === 'number' && typeof savedPos.top === 'number') {
      fabPosCss = `left:${Math.min(Math.max(6, savedPos.left), Math.max(6, vw - 86))}px;top:${Math.min(Math.max(12, savedPos.top), Math.max(12, vh - 40))}px;right:auto;`;
    }
    return `
      :host { all: initial; --bg:var(--mvu-bg,#050d08); --panel:var(--mvu-panel-alpha,#08150d); --card:var(--mvu-card,#0c1d13); --inset:var(--mvu-inset,#030805); --gold:var(--mvu-gold,#ffcc00); --gold-hi:var(--mvu-gold-hi,var(--mvu-gold,#ffe97d)); --green:var(--mvu-accent,#00ff66); --cyan:var(--mvu-cyan,#38f2ff); --crimson:var(--mvu-crimson,#ff2e55); --txt:var(--mvu-txt,#f4fce8); --mid:var(--mvu-mid,#9ec4ac); --border:var(--mvu-border,rgba(0,255,102,0.35)); --toast-bg:var(--mvu-toast-bg,rgba(5,14,9,0.96)); font-family:"JetBrains Mono","PingFang SC",monospace; color:var(--txt); font-size:12px; }
      * { box-sizing:border-box; }
      .fab { appearance:none; -webkit-appearance:none; margin:0; position:fixed; ${fabPosCss} z-index:2147483001; display:inline-flex; align-items:center; gap:5px; padding:6px 10px; background:var(--bg); color:var(--gold-hi); border:1.5px solid var(--gold); border-radius:3px; font-family:inherit; font-size:11.5px; font-weight:800; line-height:1; white-space:nowrap; cursor:pointer; touch-action:none; pointer-events:auto; user-select:none; }
      .fab-ico, .fab-lbl, .fab .badge { display:inline-flex; align-items:center; line-height:1; }
      .fab-ico { font-size:11px; }
      .fab .badge { padding-left:5px; border-left:1px solid rgba(255,204,0,0.35); color:var(--txt); font-weight:700; }
      .fab.standby { opacity:0.25; }
      .backdrop { position:fixed; top:0; left:0; width:100vw; height:100vh; height:100dvh; z-index:2147483010; background:rgba(2,7,4,0.84); display:none; align-items:center; justify-content:center; pointer-events:auto; padding:calc(8px + env(safe-area-inset-top, 0px)) calc(8px + env(safe-area-inset-right, 0px)) calc(8px + env(safe-area-inset-bottom, 0px)) calc(8px + env(safe-area-inset-left, 0px)); overscroll-behavior:contain; }
      .backdrop.open { display:flex; }
      .dialog { width:min(calc(100% - 4px),820px); max-width:100%; height:min(calc(100% - 4px),88dvh); max-height:calc(100% - 4px); background:var(--bg); border:1.5px solid var(--gold); display:flex; flex-direction:column; overflow:hidden; }
      .hdr { flex-shrink:0; display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; padding:8px 10px; background:var(--panel); border-bottom:1px solid rgba(255,204,0,0.3); font-weight:800; color:var(--gold-hi); }
      .rail { flex-shrink:0; display:flex; flex-wrap:wrap; background:var(--inset); border-bottom:1px solid rgba(255,204,0,0.2); }
      .fab:active { transform:scale(0.95); filter:brightness(1.2); opacity:1; }
      .rbtn { flex:1 1 56px; min-height:36px; border:none; background:transparent; color:var(--mid); padding:8px 3px; font-family:inherit; font-size:11.5px; font-weight:700; white-space:nowrap; cursor:pointer; touch-action:manipulation; transition:transform 0.08s ease,filter 0.08s ease; }
      .rbtn:active { transform:scale(0.95); filter:brightness(1.25); }
      .rbtn.active { background:var(--gold); color:#050d08; font-weight:800; }
      .body { flex:1; min-height:0; overflow-y:auto; overflow-x:hidden; overscroll-behavior:contain; -webkit-overflow-scrolling:touch; padding:10px; display:flex; flex-direction:column; gap:8px; }
      .card { background:var(--card); border-left:3px solid var(--green); padding:8px; display:flex; flex-direction:column; gap:6px; min-width:0; }
      .card.subgrp { border-left-color:var(--cyan); }
      .card.addbox { border-left-color:var(--gold); background:var(--panel); }
      .btn { appearance:none; min-height:32px; display:inline-flex; align-items:center; justify-content:center; background:var(--panel); color:var(--txt); border:1px solid var(--border); padding:6px 10px; font-family:inherit; font-size:11.5px; font-weight:700; line-height:1.25; cursor:pointer; touch-action:manipulation; transition:transform 0.08s ease,filter 0.08s ease; }
      .btn:active:not(:disabled) { transform:scale(0.95); filter:brightness(1.22); }
      .btn:disabled { opacity:0.55; cursor:default; }
      .btn.gold { background:var(--gold); color:#050d08; border-color:var(--gold); font-weight:800; }
      .btn.on { background:var(--green); color:#050d08; border-color:var(--green); font-weight:800; }
      .btn.cyan { background:rgba(56,242,255,0.12); color:var(--cyan); border-color:var(--cyan); }
      .btn.red { background:rgba(255,46,85,0.2); color:#ff9eb0; border-color:var(--crimson); }
      .adv-fold { background:var(--card); border-left:3px solid var(--cyan); padding:8px; }
      .adv-fold summary { cursor:pointer; font-weight:800; color:var(--cyan); font-size:11.5px; user-select:none; }
      .adv-fold-body { margin-top:8px; display:flex; flex-direction:column; gap:8px; }
      .inp, .ta, .sel { width:100%; max-width:100%; min-width:0; background:var(--inset); color:var(--txt); border:1px solid var(--border); padding:6px 8px; font-family:inherit; font-size:16px; line-height:1.35; touch-action:manipulation; }
      .sel.compact { width:auto; max-width:100%; padding:4px 8px; font-size:16px; border-color:var(--gold); color:var(--gold-hi); }
      .row { display:flex; gap:6px; align-items:center; flex-wrap:wrap; min-width:0; }
      .act-zone { display:flex; flex-direction:column; gap:6px; }
      .act-zone.mode-zone { margin-top:2px; padding-top:7px; border-top:1px dashed rgba(255,204,0,0.22); }
      .act-zone-lbl { font-size:10.5px; font-weight:800; color:var(--mid); letter-spacing:0.3px; }
      .chk-lbl { display:inline-flex; align-items:center; gap:6px; font-size:11px; color:var(--txt); cursor:pointer; }
      .chk-lbl input { width:16px; height:16px; margin:0; flex-shrink:0; }
      .foot { flex-shrink:0; display:flex; justify-content:space-between; align-items:center; gap:8px; padding:8px 10px; background:var(--panel); border-top:1px solid rgba(255,204,0,0.3); flex-wrap:wrap; }
      .mvu-toast-stack { position:fixed; top:calc(54px + env(safe-area-inset-top, 0px)); left:50vw; transform:translateX(-50%); z-index:2147483035; display:flex; flex-direction:column; gap:6px; width:min(92vw,380px); pointer-events:none; }
      .mvu-toast { pointer-events:auto; background:var(--toast-bg); border:1.5px solid var(--gold); border-left-width:4px; padding:8px 11px; font-size:11.5px; font-weight:700; box-shadow:0 4px 16px rgba(0,0,0,0.65); }
      .mvu-toast-success { border-color:var(--green); color:var(--txt); }
      .mvu-toast-warn { border-color:var(--gold); color:var(--gold-hi); }
      .mvu-toast-error { border-color:var(--crimson); color:#ffb3c1; }
      .mvu-toast-info { border-color:var(--cyan); color:var(--txt); }
      .mvu-toast-out { opacity:0; transition:opacity 0.16s ease; }
      .sub-note { font-size:10.5px; color:var(--mid); line-height:1.48; }
      .opt-row { display:flex; justify-content:space-between; align-items:center; gap:8px; padding:5px 0; border-bottom:1px dashed rgba(255,255,255,0.06); }
      .opt-row:last-child { border-bottom:none; }
      .opt-info { display:flex; flex-direction:column; gap:2px; flex:1; min-width:0; }
      .opt-lbl { color:var(--txt); font-weight:700; font-size:11.5px; }
      .opt-sub { color:var(--mid); font-size:10.5px; line-height:1.42; }
      .diag-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(160px,1fr)); gap:6px; }
      .diag-item { background:var(--inset); border:1px solid rgba(255,255,255,0.1); padding:6px 8px; display:flex; flex-direction:column; gap:3px; }
      .diag-item.ok { border-color:rgba(0,255,102,0.38); }
      .diag-item.warn { border-color:rgba(255,204,0,0.42); }
      .diag-top { display:flex; justify-content:space-between; align-items:center; font-weight:800; font-size:11px; }
      .diag-ok { color:var(--green); }
      .diag-warn { color:var(--gold-hi); }
      .btn.unsaved { box-shadow:0 0 0 1px var(--green), 0 0 10px rgba(0,255,102,0.28); }
      .guide-hero { background:var(--panel); border:1px solid rgba(255,204,0,0.34); border-left:3px solid var(--gold); padding:10px 11px; display:flex; flex-direction:column; gap:6px; }
      .guide-hero-title { color:var(--gold-hi); font-size:12.5px; font-weight:800; letter-spacing:0.4px; }
      .guide-hero-sub { color:var(--mid); font-size:11px; line-height:1.58; }
      .hub-nav-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(138px,1fr)); gap:5px; margin-top:2px; }
      .hub-nav-item { appearance:none; text-align:left; background:var(--inset); border:1px solid rgba(255,255,255,0.1); padding:6px 8px; display:flex; flex-direction:column; gap:2px; cursor:pointer; font-family:inherit; touch-action:manipulation; transition:border-color 0.12s ease, transform 0.08s ease; }
      .hub-nav-item:active { transform:scale(0.97); }
      .hub-nav-item.here { border-color:rgba(255,204,0,0.52); background:rgba(255,204,0,0.06); cursor:default; }
      .hub-nav-k { color:var(--gold-hi); font-size:11px; font-weight:800; }
      .hub-nav-v { color:var(--mid); font-size:10px; line-height:1.38; }
      .hub-mod { background:var(--card); border:1px solid rgba(255,255,255,0.08); border-left:3px solid var(--gold); padding:8px 9px; display:flex; flex-direction:column; gap:6px; }
      .hub-mod-head { display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; }
      .hub-mod-title { color:var(--gold-hi); font-size:12px; font-weight:800; letter-spacing:0.25px; }
      .hub-pills { display:flex; align-items:center; gap:4px; flex-wrap:wrap; }
      .hub-pill { display:inline-flex; align-items:center; padding:1px 6px; background:var(--inset); border:1px solid rgba(255,255,255,0.14); font-size:10px; font-weight:700; color:var(--mid); white-space:nowrap; }
      .hub-pill.ok { border-color:rgba(0,255,102,0.45); color:var(--green); }
      .hub-pill.cyan { border-color:rgba(56,242,255,0.45); color:var(--cyan); }
      .hub-pill.warn { border-color:rgba(255,204,0,0.48); color:var(--gold-hi); }
      .hub-fold { background:var(--inset); border:1px solid rgba(255,255,255,0.07); border-left:2px solid var(--gold); padding:6px 8px; }
      .hub-fold[open] { border-left-color:var(--green); }
      .hub-fold.ctrl { background:var(--panel); border-color:rgba(56,242,255,0.22); border-left:2px solid var(--cyan); }
      .hub-fold.ctrl[open] { border-left-color:var(--cyan); }
      .hub-fold summary { cursor:pointer; font-weight:800; font-size:11px; color:var(--txt); user-select:none; list-style:none; display:flex; justify-content:space-between; align-items:center; gap:6px; }
      .hub-fold.ctrl summary { color:var(--cyan); }
      .hub-fold summary::-webkit-details-marker { display:none; }
      .hub-fold summary::after { content:'▸ 展开'; font-size:10px; color:var(--mid); font-weight:700; flex-shrink:0; }
      .hub-fold.ctrl summary::after { content:'▸ 调节'; color:var(--cyan); }
      .hub-fold[open] summary::after { content:'▾ 收起'; color:var(--green); }
      .guide-body { margin-top:7px; padding-top:7px; border-top:1px dashed rgba(255,204,0,0.2); display:flex; flex-direction:column; gap:7px; font-size:11.5px; line-height:1.64; color:var(--txt); }
      .ctrl-body { margin-top:7px; padding-top:7px; border-top:1px dashed rgba(56,242,255,0.22); display:flex; flex-direction:column; gap:6px; }
      .guide-p { margin:0; }
      .guide-list { margin:0; padding-left:16px; display:flex; flex-direction:column; gap:5px; }
      .guide-list li { line-height:1.58; }
      .guide-box { background:var(--bg); border-left:2px solid var(--cyan); padding:7px 9px; font-size:11px; line-height:1.56; color:var(--txt); }
      .guide-box.warn { border-left-color:var(--gold); color:var(--gold-hi); }
      .guide-box.danger { border-left-color:var(--crimson); color:#ffb3c1; }
      .guide-kv { display:grid; grid-template-columns:86px 1fr; gap:5px 8px; background:var(--bg); padding:7px 9px; font-size:11px; line-height:1.52; }
      .guide-k { color:var(--gold-hi); font-weight:800; }
      .guide-v { color:var(--txt); }
      .guide-hl { color:var(--cyan); font-weight:800; }
      .guide-em { color:var(--gold-hi); font-weight:800; }
      .ctrl-sec-note { font-size:10.5px; color:var(--mid); line-height:1.46; }
    `;
  }

  function syncBackdropViewport() {
    if (!uiState.open || !backdropEl) return;
    const vv = hostWin.visualViewport;
    if (vv && vv.width > 0 && vv.height > 0) {
      backdropEl.style.top = `${Math.round(vv.offsetTop)}px`;
      backdropEl.style.left = `${Math.round(vv.offsetLeft)}px`;
      backdropEl.style.width = `${Math.round(vv.width)}px`;
      backdropEl.style.height = `${Math.round(vv.height)}px`;
    } else {
      backdropEl.style.top = '0px';
      backdropEl.style.left = '0px';
      backdropEl.style.width = '100vw';
      backdropEl.style.height = '100dvh';
    }
  }

  function clampFabPosition(force = false) {
    if (!fabEl || !fabEl.isConnected || fabEl.style.display === 'none') return;
    const w = Math.round(hostWin.visualViewport?.width || hostWin.innerWidth || 360);
    const h = Math.round(hostWin.visualViewport?.height || hostWin.innerHeight || 640);
    if (!force && w === lastFabClampW && h === lastFabClampH) return;
    lastFabClampW = w;
    lastFabClampH = h;
    const fw = fabEl.offsetWidth || 86, fh = fabEl.offsetHeight || 30;
    const savedPos = cachedFabPos;
    if (savedPos && typeof savedPos.yRatio === 'number' && Number.isFinite(savedPos.yRatio)) {
      const side = savedPos.side === 'left' ? 'left' : 'right';
      const yRatio = Math.max(0.06, Math.min(0.92, savedPos.yRatio));
      const left = side === 'left' ? 6 : Math.max(6, Math.round(w - fw - 6));
      const top = Math.max(12, Math.min(Math.round(h - fh - 16), Math.round(h * yRatio)));
      fabEl.style.left = `${left}px`;
      fabEl.style.top = `${top}px`;
      fabEl.style.right = 'auto';
      return;
    }
    const hasInlineLeft = Boolean(fabEl.style.left && fabEl.style.left !== 'auto');
    const hasSavedLeft = Boolean(savedPos && typeof savedPos.left === 'number' && typeof savedPos.top === 'number');
    if (!hasInlineLeft && !hasSavedLeft) return;
    const rawLeft = hasInlineLeft ? parseFloat(fabEl.style.left) : savedPos.left;
    const rawTop = hasInlineLeft ? parseFloat(fabEl.style.top) : savedPos.top;
    const side = (Number.isFinite(rawLeft) ? rawLeft : w) + fw / 2 < w / 2 ? 'left' : 'right';
    const left = side === 'left' ? 6 : Math.max(6, Math.round(w - fw - 6));
    const top = Math.min(Math.max(12, Number.isFinite(rawTop) ? Math.round(rawTop) : Math.round(h * 0.44)), Math.max(12, Math.round(h - fh - 16)));
    fabEl.style.left = `${left}px`;
    fabEl.style.top = `${top}px`;
    fabEl.style.right = 'auto';
  }

  function bindFabDrag(fab) {
    let dragging = false, moved = false, isTouchDrag = false, lastTouchTs = 0, sx = 0, sy = 0, ol = 0, ot = 0;
    const detach = () => {
      hostWin.removeEventListener('mousemove', onMM);
      hostWin.removeEventListener('mouseup', onEnd);
      hostWin.removeEventListener('touchmove', onTM);
      hostWin.removeEventListener('touchend', onEnd);
      hostWin.removeEventListener('touchcancel', onEnd);
      activeDragCleanup = null;
    };
    const start = (x, y, isTouch) => {
      if (!isTouch && Date.now() - lastTouchTs < 500) return;
      const r = fab.getBoundingClientRect();
      dragging = true; moved = false; isTouchDrag = Boolean(isTouch); sx = x; sy = y; ol = r.left; ot = r.top;
      if (isTouch) {
        hostWin.addEventListener('touchmove', onTM, { passive: false });
        hostWin.addEventListener('touchend', onEnd);
        hostWin.addEventListener('touchcancel', onEnd);
      } else {
        hostWin.addEventListener('mousemove', onMM);
        hostWin.addEventListener('mouseup', onEnd);
      }
      activeDragCleanup = detach;
    };
    const move = (x, y, ev) => {
      if (!dragging) return;
      const dx = x - sx, dy = y - sy;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) moved = true;
      if (!moved) return;
      if (ev?.cancelable) ev.preventDefault();
      const w = hostWin.visualViewport?.width || hostWin.innerWidth || 360;
      const h = hostWin.visualViewport?.height || hostWin.innerHeight || 640;
      fab.style.left = `${Math.min(Math.max(6, ol + dx), Math.max(6, w - fab.offsetWidth - 6))}px`;
      fab.style.top = `${Math.min(Math.max(12, ot + dy), Math.max(12, h - fab.offsetHeight - 16))}px`;
      fab.style.right = 'auto';
    };
    const onMM = (e) => move(e.clientX, e.clientY, e);
    const onTM = (e) => e.touches[0] && move(e.touches[0].clientX, e.touches[0].clientY, e);
    const onEnd = (ev) => {
      if (!dragging) return;
      dragging = false;
      detach();
      if (isTouchDrag) {
        lastTouchTs = Date.now();
        if (!moved && ev?.cancelable) ev.preventDefault();
      }
      if (moved) {
        const w = hostWin.visualViewport?.width || hostWin.innerWidth || 360;
        const h = hostWin.visualViewport?.height || hostWin.innerHeight || 640;
        const r = fab.getBoundingClientRect();
        const side = (r.left + r.width / 2 < w / 2) ? 'left' : 'right';
        const yRatio = Math.max(0.06, Math.min(0.92, r.top / Math.max(1, h)));
        cachedFabPos = { side, yRatio };
        saveJsonStorage(FAB_POS_KEY, cachedFabPos);
        clampFabPosition(true);
      } else {
        openModal('editor');
      }
    };
    fab.addEventListener('touchstart', e => e.touches[0] && start(e.touches[0].clientX, e.touches[0].clientY, true), { passive: true });
    fab.addEventListener('mousedown', e => start(e.clientX, e.clientY, false));
  }

  function ensureMountedUI() {
    if (!hostDoc.body) return false;
    if (rootHostEl && rootHostEl.isConnected) return true;
    hostDoc.getElementById(ROOT_ID)?.remove();
    rootHostEl = hostDoc.createElement('div');
    rootHostEl.id = ROOT_ID;
    rootHostEl.style.cssText = 'position:absolute;top:0;left:0;width:0;height:0;pointer-events:none;';
    shadowRoot = rootHostEl.attachShadow({ mode: 'open' });
    const st = hostDoc.createElement('style');
    st.textContent = buildCoreCSS();
    fabEl = hostDoc.createElement('button');
    fabEl.className = 'fab';
    fabEl.type = 'button';
    fabEl.style.display = CONFIG.showFloatingBall ? 'inline-flex' : 'none';
    fabEl.innerHTML = '<span class="fab-ico">◈</span><span class="fab-lbl">菜单</span><span class="badge">待机</span>';
    bindFabDrag(fabEl);
    backdropEl = hostDoc.createElement('div');
    backdropEl.className = 'backdrop';
    backdropEl.innerHTML = '<div class="dialog"></div>';
    backdropEl.addEventListener('click', (e) => {
      if (Date.now() - modalOpenedAt < 350) return;
      if (e.target === backdropEl) { uiState.open = false; backdropEl.classList.remove('open'); }
    });
    shadowRoot.append(st, fabEl, backdropEl);
    hostDoc.body.appendChild(rootHostEl);
    syncBackdropViewport();
    clampFabPosition(true);
    return true;
  }

  async function updateFabBadge() {
    if (!fabEl || !fabEl.isConnected) return;
    const myToken = chatSessionToken;
    fabEl.style.display = CONFIG.showFloatingBall ? 'inline-flex' : 'none';
    const b = fabEl.querySelector('.badge');
    if (!b) return;
    const { floorId, statData } = await findLatestStatFast();
    if (!isSessionAlive(myToken) || !fabEl || !fabEl.isConnected || !b.isConnected) return;
    const ok = Boolean(statData || lastInitVarSource);
    b.textContent = ok ? (floorId === 0 ? '开场' : (floorId > 0 ? `${floorId}楼` : '就绪')) : '待机';
    fabEl.classList.toggle('standby', Boolean(CONFIG.silentOnNonMvu && !ok));
    clampFabPosition(true);
  }

  async function saveDraftToFloor(floorId) {
    if (!isPlainObj(uiState.draftData) || floorId == null || floorId < 0) return notify('warn', '暂无可保存变量');
    const myToken = chatSessionToken;
    const draftSnap = deepClone(uiState.draftData);
    const origSnap = deepClone(uiState.originalData || {});

    return enqueueEngineTask(async () => {
      if (!isSessionAlive(myToken)) return;
      const diffs = computeDiffs(origSnap, draftSnap);
      const touched = new Set(diffs.map(d => d.path.join('.')));
      const nextStat = sanitizeData(deepClone(draftSnap), touched, origSnap, null, true);
      const curVars = (await getVariables({ type: 'message', message_id: floorId })) || {};
      if (!isSessionAlive(myToken)) return;

      let prevFloorStat = null;
      let prevFloorLoc = null;
      if (floorId > 0) {
        const prevFast = await findLatestStatFast(floorId - 1);
        if (!isSessionAlive(myToken)) return;
        prevFloorStat = isPlainObj(prevFast?.statData) ? prevFast.statData : null;
        prevFloorLoc = String(prevFloorStat?.['环境']?.['地点'] ?? prevFloorStat?.['世界']?.['地点'] ?? '').trim() || null;
      }

      const nextTurnDelta = (floorId > 0 && prevFloorStat)
        ? computeTurnDelta(prevFloorStat, nextStat)
        : null;

      const nextVars = { ...curVars, stat_data: nextStat, __mvu_floor_id: floorId };
      if (prevFloorStat) nextVars.__mvu_parent_sig = computeStatSig(prevFloorStat);
      if (nextTurnDelta) nextVars.__mvu_turn_delta = nextTurnDelta;
      else delete nextVars.__mvu_turn_delta;
      await replaceVariables(nextVars, { type: 'message', message_id: floorId });
      if (!isSessionAlive(myToken)) return;

      const actualLatestAi = await getLatestAiFloorId();
      if (!isSessionAlive(myToken)) return;
      const isFrontier = actualLatestAi < 0 || floorId >= actualLatestAi;
      if (isFrontier) {
        syncChatStatMemoryFast(null, nextStat);
        // 仅清理本层地图幽灵点（scope='map_only'），防止手动微调变量时误删本层角色侦测卡与经历
        dispatchPruneGhost(floorId, true, 'map_only');
      } else {
        // C-2: 历史层手动保存先清理后续楼层状态及本层旧地图修订，确保新地标/简记可被 recordStat 正常写入
        dispatchPruneGhost(floorId, false);
        dispatchPruneGhost(floorId, true, 'map_only');
      }
      dispatchRecordStat(nextStat, floorId, isFrontier, prevFloorLoc, !isFrontier);
      if (isFrontier && !hasCoreListeners('floor_pruned')) {
        // 仅在挂载无总线的旧版扩展（不支持 map_only）时，幂等回填本层角色卡与经历以防丢失
        try {
          const msgs = await getChatMessages(floorId);
          const rawMsg = msgs?.[0]?.message || '';
          if (rawMsg) {
            const charCards = extractCharCards(rawMsg);
            if (charCards.length > 0) await dispatchSaveCharCards(charCards, floorId, true);
            const loreEvents = extractLoreEventsFromMessage(rawMsg);
            if (loreEvents.length > 0) {
              const curTime = String(nextStat?.['环境']?.['时间'] || '').trim();
              dispatchLoreEvents(loreEvents, curTime, floorId);
            }
          }
        } catch (_) {}
      }
      let cascaded = 0;
      if (!isSessionAlive(myToken)) return;
      if (!isFrontier) {
        cascaded = await recalcSubsequentAiFloors(floorId, myToken, nextStat);
        if (cascaded === 0 && isSessionAlive(myToken)) {
          syncChatStatMemoryFast(null, nextStat);
          await syncLatestStatToChatVar(nextStat, null, myToken);
          if (CONFIG.autoWorldbookSync && isSessionAlive(myToken)) await dispatchWbSync(false, true);
          if (isSessionAlive(myToken)) dispatchFloorSettled(floorId, nextStat);
        }
      } else {
        await syncLatestStatToChatVar(nextStat, null, myToken);
        if (CONFIG.autoWorldbookSync && isSessionAlive(myToken)) await dispatchWbSync(false, true);
        if (isSessionAlive(myToken)) dispatchFloorSettled(floorId, nextStat);
      }
      if (!isSessionAlive(myToken)) return;
      broadcastHudUpdate(floorId);
      updateFabBadge();
      notify('success', cascaded > 0 ? `已保存第 ${floorId} 楼，并同步更新了后续 ${cascaded} 楼状态` : `已保存第 ${floorId} 楼状态`);
      if (uiState.open && uiState.selectedFloorId === floorId) {
        await loadFloorIntoEditor(floorId);
      }
    });
  }

  function hasPendingJsonEdit() {
    if (uiState.mainMode !== 'editor' || uiState.activeTab !== '__JSON__' || !backdropEl) return false;
    const ta = backdropEl.querySelector('.mvu-json-ta');
    if (!ta || !isPlainObj(uiState.draftData)) return false;
    return ta.value !== JSON.stringify(uiState.draftData, null, 2);
  }

  function commitPendingJsonDraft(silent = false) {
    if (uiState.mainMode !== 'editor' || uiState.activeTab !== '__JSON__' || !backdropEl) return true;
    const ta = backdropEl.querySelector('.mvu-json-ta');
    if (!ta) return true;
    try {
      const parsed = JSON.parse(ta.value);
      if (!isPlainObj(parsed)) {
        if (!silent) notify('error', '高级源码根节点须为 JSON 对象');
        return false;
      }
      uiState.draftData = parsed;
      return true;
    } catch (e) {
      if (!silent) notify('error', `高级源码 JSON 格式错误: ${e.message}`);
      return false;
    }
  }

  function isDraftDirty() {
    if (!isPlainObj(uiState.draftData)) return false;
    if (hasPendingJsonEdit()) {
      const ta = backdropEl?.querySelector('.mvu-json-ta');
      try {
        const parsed = JSON.parse(ta.value);
        if (!isPlainObj(parsed)) return true;
        return computeDiffs(uiState.originalData || {}, parsed).length > 0;
      } catch (_) {
        return true;
      }
    }
    return computeDiffs(uiState.originalData || {}, uiState.draftData).length > 0;
  }

  let editorLoadSeq = 0;

  async function loadFloorIntoEditor(floorId, opts = {}) {
    const myToken = chatSessionToken;
    const seq = ++editorLoadSeq;
    const prevHasActive = Boolean(isPlainObj(uiState.originalData) || lastInitVarSource);
    const floorList = await getAiFloorList(60);
    if (!isSessionAlive(myToken) || seq !== editorLoadSeq) return;
    if (!floorList.includes(floorId) && floorId >= 0) floorList.unshift(floorId);
    let stat = isPlainObj(opts?.explicitStat) ? deepClone(opts.explicitStat) : null;
    if (!stat) {
      try {
        const v = await getVariables({ type: 'message', message_id: floorId });
        if (!isSessionAlive(myToken) || seq !== editorLoadSeq) return;
        if (v && isPlainObj(v.stat_data)) stat = deepClone(v.stat_data);
      } catch (_) {}
    }
    if (!isSessionAlive(myToken) || seq !== editorLoadSeq) return;
    uiState.pendingFloorSwitch = null;
    uiState.selectedFloorId = floorId;
    uiState.floorList = floorList;
    uiState.originalData = stat ? deepClone(stat) : null;
    uiState.draftData = stat ? deepClone(stat) : null;
    const keys = Object.keys(uiState.draftData || {});
    if (uiState.activeTab !== '__JSON__' && !keys.includes(uiState.activeTab)) uiState.activeTab = keys[0] || '__JSON__';
    const nextHasActive = Boolean(isPlainObj(uiState.originalData) || lastInitVarSource);
    if (opts?.silentInConsole && uiState.mainMode === 'console' && prevHasActive === nextHasActive) return;
    renderModal();
  }

  function syncUnsavedSaveBtn() {
    if (!backdropEl) return;
    const sv = backdropEl.querySelector('.mvu-save-btn');
    if (!sv || sv.disabled) return;
    const dirty = isDraftDirty();
    if (!dirty && uiState.pendingFloorSwitch !== null) uiState.pendingFloorSwitch = null;
    sv.textContent = dirty ? '💾 保存修改 · 有未保存改动' : '💾 保存修改';
    sv.classList.toggle('unsaved', dirty);
  }

  function bindTwoStepAction(btn, normalText, confirmText, actionFn, needConfirmFn = () => true, timeoutMs = 3200) {
    let armed = false;
    let timer = null;
    const reset = () => {
      armed = false;
      clearTimeout(timer);
      timer = null;
      if (btn.isConnected && !btn.disabled) {
        btn.textContent = normalText;
        btn.classList.remove('red');
      }
    };
    btn.addEventListener('click', async () => {
      if (btn.disabled) return;
      if (!needConfirmFn()) {
        await actionFn();
        return;
      }
      if (!armed) {
        armed = true;
        btn.textContent = confirmText;
        btn.classList.add('red');
        clearTimeout(timer);
        timer = setTimeout(reset, timeoutMs);
        return;
      }
      reset();
      await actionFn();
    });
  }

  function appendFieldEditorCard(container, parentObj, fieldKey, displayLabel = null, extraClass = '', allowDelete = true) {
    const v = parentObj[fieldKey];
    const c = hostDoc.createElement('div');
    c.className = `card${extraClass ? ' ' + extraClass : ''}`;
    const top = hostDoc.createElement('div');
    top.className = 'row';
    top.style.justifyContent = 'space-between';
    const lbl = hostDoc.createElement('b');
    lbl.textContent = displayLabel || fieldKey;
    top.appendChild(lbl);
    if (allowDelete) {
      const del = hostDoc.createElement('button');
      del.className = 'btn red';
      del.type = 'button';
      del.textContent = '✕';
      bindTwoStepAction(del, '✕', '确认删除?', () => {
        delete parentObj[fieldKey];
        renderModal();
        notify('info', `已从草稿移除「${fieldKey}」，请点底部保存生效`);
      }, () => true, 2600);
      top.appendChild(del);
    }
    c.appendChild(top);
    if (typeof v === 'number') {
      const row = hostDoc.createElement('div'); row.className = 'row';
      const m1 = hostDoc.createElement('button'); m1.className = 'btn'; m1.type = 'button'; m1.textContent = '-1';
      const inp = hostDoc.createElement('input'); inp.type = 'number'; inp.className = 'inp'; inp.style.width = '90px'; inp.value = String(v);
      const p1 = hostDoc.createElement('button'); p1.className = 'btn'; p1.type = 'button'; p1.textContent = '+1';
      // 局部更新数值与输入框，不重绘整棵弹窗，彻底消除手机端微调跳回顶部问题
      m1.addEventListener('click', () => {
        const cur = Number(parentObj[fieldKey]);
        const next = (Number.isNaN(cur) ? 0 : cur) - 1;
        parentObj[fieldKey] = next;
        inp.value = String(next);
        syncUnsavedSaveBtn();
      });
      p1.addEventListener('click', () => {
        const cur = Number(parentObj[fieldKey]);
        const next = (Number.isNaN(cur) ? 0 : cur) + 1;
        parentObj[fieldKey] = next;
        inp.value = String(next);
        syncUnsavedSaveBtn();
      });
      inp.addEventListener('input', () => {
        const rawVal = inp.value.trim();
        if (rawVal === '') return;
        const n = Number(rawVal);
        if (Number.isFinite(n)) { parentObj[fieldKey] = n; syncUnsavedSaveBtn(); }
      });
      inp.addEventListener('blur', () => {
        const rawVal = inp.value.trim();
        if (rawVal === '' || !Number.isFinite(Number(rawVal))) {
          inp.value = String(parentObj[fieldKey] ?? 0);
        }
      });
      row.append(m1, inp, p1); c.appendChild(row);
    } else {
      const inp = hostDoc.createElement('input'); inp.className = 'inp'; inp.value = String(v ?? '');
      inp.addEventListener('input', () => { parentObj[fieldKey] = inp.value; syncUnsavedSaveBtn(); });
      c.appendChild(inp);
    }
    container.appendChild(c);
  }

  function appendAddFieldCard(container, tabName, sectionObj) {
    if (!isPlainObj(sectionObj)) return;
    const box = hostDoc.createElement('div');
    box.className = 'card addbox';
    const title = hostDoc.createElement('b');
    title.style.color = 'var(--gold-hi)';
    title.textContent = `＋ 新增「${tabName}」条目`;
    box.appendChild(title);

    const row1 = hostDoc.createElement('div');
    row1.className = 'row';

    const keyInp = hostDoc.createElement('input');
    keyInp.className = 'inp';
    keyInp.style.flex = '1';
    keyInp.placeholder = '条目名称（勿含英文 . [ ] 引号）';
    row1.appendChild(keyInp);

    const typeSel = hostDoc.createElement('select');
    typeSel.className = 'sel compact';
    [['str', '文本'], ['num', '数字']].forEach(([v, lbl]) => {
      const o = hostDoc.createElement('option');
      o.value = v; o.textContent = lbl;
      typeSel.appendChild(o);
    });
    row1.appendChild(typeSel);
    box.appendChild(row1);

    const row2 = hostDoc.createElement('div');
    row2.className = 'row';
    const valInp = hostDoc.createElement('input');
    valInp.className = 'inp';
    valInp.style.flex = '1';
    valInp.placeholder = '条目内容';
    typeSel.addEventListener('change', () => {
      valInp.type = typeSel.value === 'num' ? 'number' : 'text';
      if (typeSel.value === 'num' && !valInp.value) valInp.value = '0';
    });

    const addBtn = hostDoc.createElement('button');
    addBtn.className = 'btn gold';
    addBtn.type = 'button';
    addBtn.textContent = '＋ 添加';
    addBtn.addEventListener('click', () => {
      const k = keyInp.value.trim();
      if (!k || FORBIDDEN_KEYS.has(k) || /[.\[\]'"\\]/.test(k)) {
        notify('warn', '名称不能为空，且不可包含英文 . [ ] 引号或反斜杠');
        return;
      }
      if (typeSel.value === 'num') {
        const n = Number(valInp.value);
        if (Number.isNaN(n)) { notify('warn', '请输入有效数字'); return; }
        sectionObj[k] = n;
      } else {
        sectionObj[k] = valInp.value.trim();
      }
      renderModal();
    });
    row2.append(valInp, addBtn);
    box.appendChild(row2);
    container.appendChild(box);
  }

  async function resolveBestEditorFloorId() {
    const fast = await findLatestStatFast();
    if (fast?.statData && fast.floorId >= 0) return fast.floorId;
    return Math.max(0, await getLatestAiFloorId());
  }

  function normalizeMainMode(mode) {
    return (mode === 'console' || mode === 'ops' || mode === 'guide') ? 'console' : 'editor';
  }

/* ===== MODULE: 07-ui-console-and-modal.js ===== */
  function renderUniversalConsole(body, helpers = {}) {
    const { runModeInstall, closeCoreModal, invokeTerminalAction } = helpers;
    const hasActiveState = Boolean(isPlainObj(uiState.originalData) || lastInitVarSource);
    const hasRender = Boolean(hostWin.__MVU_RENDER__);
    const hasAtlas = Boolean(hostWin.__MVU_MAP_ATLAS__);
    const hasWbApi = typeof getChatWorldbookName === 'function' || typeof getWorldbook === 'function';

    /* ---- 0. 中枢总览（精简首屏，五列职责索引折叠收纳于自检卡下方免占小屏高度） ---- */
    const hero = hostDoc.createElement('div');
    hero.className = 'guide-hero';
    const heroTitle = hostDoc.createElement('div');
    heroTitle.className = 'guide-hero-title';
    heroTitle.textContent = '◈ 剧场中枢 · 万用控制台';
    const heroSub = hostDoc.createElement('div');
    heroSub.className = 'guide-hero-sub';
    heroSub.textContent = '顶部五列可随时切换各功能页；本页集成底座自检、开局模板与「机制说明 + 快捷调节」双折叠总控。';
    hero.append(heroTitle, heroSub);
    body.appendChild(hero);

    const rs = lastRulesetScan;
    const hasSubApi = Boolean(hostWin.__MVU_SUBAPI__);
    const wbStepOk = Boolean(rs && (rs.mode === 'single_ready' || (rs.mode === 'dual_ready' && hasSubApi)) && !rs.inGlobalBook);
    const needQuickGuide = !hasActiveState || (Boolean(rs) && !wbStepOk);
    if (needQuickGuide) {
      const qCard = hostDoc.createElement('div');
      qCard.className = 'guide-hero';
      qCard.style.borderLeftColor = 'var(--cyan)';
      const qTitle = hostDoc.createElement('div');
      qTitle.className = 'guide-hero-title';
      qTitle.style.color = 'var(--cyan)';
      qTitle.textContent = '🧭 新手 3 步开局向导（全绿后自动收起）';
      const qList = hostDoc.createElement('div');
      qList.className = 'diag-grid';
      const mkStep = (stepNo, title, ok, desc) => {
        const it = hostDoc.createElement('div');
        it.className = `diag-item ${ok ? 'ok' : 'warn'}`;
        it.innerHTML = `<div class="diag-top"><span>${stepNo} ${escapeHtml(title)}</span><span class="${ok ? 'diag-ok' : 'diag-warn'}">${ok ? '✓ 完成' : '○ 待办'}</span></div><div class="sub-note">${escapeHtml(desc)}</div>`;
        qList.appendChild(it);
      };
      const wbDesc = !rs
        ? '正在检测当前角色卡绑定的规则世界书…'
        : (wbStepOk
          ? (rs.mode === 'dual_ready' ? '已对齐双模规则书' : '已绑定角色卡单模规则书')
          : (rs.inGlobalBook
            ? '规则书误挂在全局书，请改绑当前角色卡'
            : (rs.mode === 'partial'
              ? '已载入规则书，但通用裁决或实时档案条目未全开'
              : (rs.mode === 'mixed'
                ? 'DSL 与单模尾锚开关不齐，请核对单/双模配置'
                : (rs.mode === 'dual_ready' && !hasSubApi
                  ? 'DSL 已关灯但未启用副API脚本，请启用副API或恢复单模'
                  : '请将 MVU 规则世界书绑定至当前角色卡')))));
      mkStep('①', '绑定规则世界书', wbStepOk, wbDesc);
      mkStep('②', '启用状态账本', hasActiveState, hasActiveState ? '状态账本运行中' : '在下方点「📦 初始化空账本」或在世界书配置 [InitVar]');
      mkStep('③', '可选双模/外观', hasRender, hasRender ? (hasSubApi ? '渲染与副API已就绪，按需在「⚡ 副API」切双模' : '像素渲染已就绪，直接发消息即可使用') : '未装像素渲染脚本（核心状态引擎仍可正常运行）');
      qCard.append(qTitle, qList);
      body.appendChild(qCard);
    }

    /* ---- 1. 底座运行自检 + 高频即时操作（常驻直达，老手零折叠负担） ---- */
    const statusCard = hostDoc.createElement('div');
    statusCard.className = 'card';
    const stHead = hostDoc.createElement('div');
    stHead.className = 'row';
    stHead.style.justifyContent = 'space-between';
    stHead.innerHTML = `<b>🩺 底座自检与即时操作</b><span class="hub-pill cyan">Core v${escapeHtml(ENGINE_VER)}</span>`;
    statusCard.appendChild(stHead);

    const diagGrid = hostDoc.createElement('div');
    diagGrid.className = 'diag-grid';
    const addDiag = (name, ok, okTxt, warnTxt, subTxt) => {
      const it = hostDoc.createElement('div');
      it.className = `diag-item ${ok ? 'ok' : 'warn'}`;
      it.innerHTML = `<div class="diag-top"><span>${escapeHtml(name)}</span><span class="${ok ? 'diag-ok' : 'diag-warn'}">${escapeHtml(ok ? okTxt : warnTxt)}</span></div><div class="sub-note">${escapeHtml(subTxt)}</div>`;
      diagGrid.appendChild(it);
    };
    addDiag('实时状态账本', hasActiveState, '● 运行中', '○ 待启用', hasActiveState ? (lastInitVarSource ? `来源：${lastInitVarSource}` : '已读取当前对话状态') : '请绑定 [InitVar] 或点击下方初始化');
    if (!rs) {
      addDiag('规则世界书', false, '● 就绪', '○ 检测中', '正在只读检测当前对话绑定的 MVU 规则世界书…');
    } else if (rs.mode === 'no_api') {
      addDiag('规则世界书', false, '● 就绪', '○ 受限', '当前酒馆助手未提供世界书读取接口');
    } else if (rs.mode === 'missing') {
      addDiag('规则世界书', false, '● 就绪', '⚠ 未绑定', '未检测到 [MVU_GM_CORE]/[MVU_LIVE_STATE]，请绑定规则世界书至角色卡');
    } else if (rs.mode === 'partial') {
      addDiag('规则世界书', false, '● 就绪', '⚠ 条目未全开', `已载入《${rs.sourceBook}》，但通用裁决或实时档案条目处于关闭状态`);
    } else if (rs.mode === 'dual_ready') {
      addDiag('规则世界书', hasSubApi, '● 双模就绪', '⚠ 缺副API脚本', hasSubApi
        ? `《${rs.sourceBook}》主AI代码法典已关灯，已对接副API`
        : `《${rs.sourceBook}》DSL已关灯但未启用副API脚本，请启用副API或恢复单模`);
    } else if (rs.mode === 'single_ready') {
      addDiag('规则世界书', !rs.inGlobalBook, '● 单模就绪', '⚠ 挂在全局书', rs.inGlobalBook
        ? `《${rs.sourceBook}》当前挂在全局世界书，建议改绑角色卡防串题材`
        : `《${rs.sourceBook}》裁决法典与实时账本均已启用`);
    } else {
      addDiag('规则世界书', false, '● 就绪', '⚠ 开关不齐', `《${rs.sourceBook}》DSL 与单模尾锚开关不一致，请核对单/双模配置`);
    }
    addDiag('像素渲染引擎', hasRender, '● 已连接', '○ 未启用', hasRender ? 'HD-2D 皮肤、剧场与状态栏就绪' : '纯视觉层，未启用不影响状态引擎');
    addDiag('地图与角色志', hasAtlas, '● 已连接', '○ 未启用', hasAtlas ? '探索地图与世界书归档就绪' : '启用后自动绘地图与归档人物');
    addDiag('酒馆助手接口', hasWbApi, '● 正常', '○ 受限', hasWbApi ? '支持读写对话专属世界书' : '未检测到世界书读写接口');
    statusCard.appendChild(diagGrid);

    const toolsZone = hostDoc.createElement('div');
    toolsZone.className = 'act-zone';
    const toolsLbl = hostDoc.createElement('div');
    toolsLbl.className = 'act-zone-lbl';
    toolsLbl.textContent = '⚡ 日常快捷工具与扩展入口';
    toolsZone.appendChild(toolsLbl);

    const toolsRow = hostDoc.createElement('div');
    toolsRow.className = 'row';
    const bRecalc = hostDoc.createElement('button');
    bRecalc.className = 'btn gold';
    bRecalc.type = 'button';
    bRecalc.textContent = '🔄 刷新最新楼层';
    bRecalc.addEventListener('click', async () => {
      const myToken = chatSessionToken;
      bRecalc.disabled = true; bRecalc.textContent = '刷新中…';
      try {
        const id = await getLatestAiFloorId();
        if (!isSessionAlive(myToken)) return;
        if (id >= 0) {
          const ok = await processMessage(id, false, true);
          if (!isSessionAlive(myToken)) return;
          if (ok) {
            await loadFloorIntoEditor(id, { silentInConsole: true });
            if (isSessionAlive(myToken)) notify('success', `已刷新第 ${id} 楼状态`);
          } else if (initVarMissingForChat && !lastInitVarSource) {
            notify('warn', '本对话尚未启用状态账本，请先在下方初始化空账本或绑定 [InitVar]');
          }
        } else {
          notify('warn', '当前对话暂无可刷新的楼层');
        }
      } finally {
        if (bRecalc.isConnected) { bRecalc.disabled = false; bRecalc.textContent = '🔄 刷新最新楼层'; }
      }
    });
    toolsRow.appendChild(bRecalc);

    const opsActions = [];
    for (const act of customTerminalActions.values()) {
      if (act.slot === 'ops') opsActions.push(act);
    }
    opsActions.sort((a, b) => (a.order ?? 50) - (b.order ?? 50) || String(a.id || '').localeCompare(String(b.id || '')));
    for (const act of opsActions) {
      const ba = hostDoc.createElement('button');
      ba.className = `btn${act.btnClass ? ' ' + act.btnClass : ''}`;
      ba.type = 'button';
      ba.textContent = act.label;
      ba.addEventListener('click', () => invokeTerminalAction(act));
      toolsRow.appendChild(ba);
    }
    const bRecheckWb = hostDoc.createElement('button');
    bRecheckWb.className = 'btn';
    bRecheckWb.type = 'button';
    bRecheckWb.textContent = '🩺 重新自检';
    bRecheckWb.addEventListener('click', async () => {
      bRecheckWb.disabled = true; bRecheckWb.textContent = '检测中…';
      try {
        await scanRulesetWbReadOnly();
        if (uiState.open && uiState.mainMode === 'console') renderModal();
        notify('info', '已完成底座与规则世界书自检');
      } finally {
        if (bRecheckWb.isConnected) { bRecheckWb.disabled = false; bRecheckWb.textContent = '🩺 重新自检'; }
      }
    });
    toolsRow.appendChild(bRecheckWb);
    const diagFallbackWrap = hostDoc.createElement('div');
    diagFallbackWrap.style.display = 'none';
    const diagFallbackTa = hostDoc.createElement('textarea');
    diagFallbackTa.className = 'ta';
    diagFallbackTa.style.minHeight = '92px';
    diagFallbackTa.readOnly = true;
    diagFallbackWrap.appendChild(diagFallbackTa);

    const bDiagCopy = hostDoc.createElement('button');
    bDiagCopy.className = 'btn cyan';
    bDiagCopy.type = 'button';
    bDiagCopy.textContent = '📋 复制诊断包';
    bDiagCopy.addEventListener('click', async () => {
      bDiagCopy.disabled = true; bDiagCopy.textContent = '生成中…';
      try {
        const rep = await buildDiagnosticReport();
        const txt = JSON.stringify(rep, null, 2);
        const copied = await copyTextWithFallback(txt);
        if (copied) {
          diagFallbackWrap.style.display = 'none';
          notify('success', '已复制脱敏环境诊断包到剪贴板（不含正文与 API Key）');
        } else {
          diagFallbackTa.value = txt;
          diagFallbackWrap.style.display = 'block';
          diagFallbackTa.focus();
          diagFallbackTa.select();
          notify('warn', '当前非 HTTPS 环境不支持自动复制，已在下方展开并全选请手动复制');
        }
      } finally {
        if (bDiagCopy.isConnected) { bDiagCopy.disabled = false; bDiagCopy.textContent = '📋 复制诊断包'; }
      }
    });
    toolsRow.appendChild(bDiagCopy);
    toolsZone.append(toolsRow, diagFallbackWrap);
    statusCard.appendChild(toolsZone);

    const modeZone = hostDoc.createElement('div');
    modeZone.className = 'act-zone mode-zone';
    const modeLbl = hostDoc.createElement('div');
    modeLbl.className = 'act-zone-lbl';
    modeLbl.textContent = hasActiveState ? '📦 初始档案重置（低频 · 覆写需二次确认）' : '📦 初始化空白状态账本';
    const actNote = hostDoc.createElement('div');
    actNote.className = 'sub-note';
    actNote.textContent = hasActiveState
      ? '写入空白 [InitVar] 将覆写本对话初始档案并重算后续楼层（需二次确认）。'
      : '本对话尚未启用状态账本，可写入空白 [InitVar] 启用通用状态记录，或由角色卡世界书提供自定义 [InitVar]。';
    const modeRow = hostDoc.createElement('div');
    modeRow.className = 'row';

    const bInitEmpty = hostDoc.createElement('button');
    bInitEmpty.className = 'btn';
    bInitEmpty.type = 'button';
    bInitEmpty.textContent = '📦 初始化空账本';
    bindTwoStepAction(bInitEmpty, '📦 初始化空账本', '⚠ 确认覆写为空账本？', () => runModeInstall(bInitEmpty, {}, '空状态账本'), () => hasActiveState);
    modeRow.appendChild(bInitEmpty);
    modeZone.append(modeLbl, actNote, modeRow);
    statusCard.appendChild(modeZone);

    if (activeChatOverrideKeys.size > 0) {
      const ovNote = hostDoc.createElement('div');
      ovNote.style.cssText = 'font-size:11px;color:var(--cyan);';
      ovNote.textContent = `🔒 当前对话已通过 [InitVar] 锁定 ${activeChatOverrideKeys.size} 项专属配置（仅本对话生效）`;
      statusCard.appendChild(ovNote);
    }
    const ctxLenCheck = getSTContext();
    const aiFloorCnt = Array.isArray(ctxLenCheck?.chat)
      ? ctxLenCheck.chat.reduce((acc, m, idx) => acc + ((idx === 0 || !m?.is_user) ? 1 : 0), 0)
      : 0;
    if (aiFloorCnt >= 150 && CONFIG.keepRecentFloors === 0) {
      const longWarn = hostDoc.createElement('div');
      longWarn.className = 'guide-box warn';
      longWarn.style.display = 'flex';
      longWarn.style.flexDirection = 'column';
      longWarn.style.gap = '6px';
      const lwTxt = hostDoc.createElement('div');
      lwTxt.textContent = `⚠ 当前对话已达 ${aiFloorCnt} 栋 AI 楼且保留全部历史快照；手机端超长局建议开启存档瘦身（保留近 40 楼）以防读写变慢。`;
      const lwBtn = hostDoc.createElement('button');
      lwBtn.className = 'btn gold';
      lwBtn.type = 'button';
      lwBtn.textContent = '⚡ 一键设为保留近 40 楼';
      lwBtn.addEventListener('click', () => {
        if (setUserPref('keepRecentFloors', 40)) {
          notify('success', '已开启历史快照瘦身：仅保留最近 40 楼（下轮自动生效）');
          renderModal();
        }
      });
      longWarn.append(lwTxt, lwBtn);
      statusCard.appendChild(longWarn);
    }
    body.appendChild(statusCard);

    /* ---- 1.5 顶栏五列功能速查（默认收起，保留小白指引与快捷跳转） ---- */
    const navFold = hostDoc.createElement('details');
    navFold.className = 'hub-fold';
    const navSum = hostDoc.createElement('summary');
    navSum.textContent = '🧭 顶栏五列功能说明（地图 / 角色 / 外观 / 状态 / 总控）';
    const navGrid = hostDoc.createElement('div');
    navGrid.className = 'hub-nav-grid';
    navGrid.style.marginTop = '7px';
    const navItems = [
      {
        k: '🗺️ 地图', v: '探索轨迹、地形节点与地标清理',
        onClick: () => {
          const act = customTerminalActions.get('atlas');
          if (act) invokeTerminalAction(act);
          else if (hostWin.__MVU_MAP_ATLAS__?.openModal) { closeCoreModal(); hostWin.__MVU_MAP_ATLAS__.openModal('atlas'); }
          else notify('warn', '未启用「地图与角色志」扩展脚本');
        }
      },
      {
        k: '♟ 角色', v: '登场人物志、经历归档与永久锁定',
        onClick: () => {
          const act = customTerminalActions.get('roster');
          if (act) invokeTerminalAction(act);
          else if (hostWin.__MVU_MAP_ATLAS__?.openModal) { closeCoreModal(); hostWin.__MVU_MAP_ATLAS__.openModal('roster'); }
          else notify('warn', '未启用「地图与角色志」扩展脚本');
        }
      },
      {
        k: '🎨 外观', v: '主题皮肤、像素剧场、收起楼数与文字替换',
        onClick: () => {
          const act = customTerminalActions.get('render');
          if (act) invokeTerminalAction(act);
          else if (hostWin.__MVU_RENDER__?.openConsole) { closeCoreModal(); hostWin.__MVU_RENDER__.openConsole(); }
          else notify('warn', '未启用「像素渲染引擎」扩展脚本');
        }
      },
      {
        k: '📋 状态', v: '实时状态账本、历史楼层修订与源码编辑',
        onClick: () => { uiState.mainMode = 'editor'; renderModal(); }
      },
      {
        k: '⚙️ 总控（当前）', v: '部件自检、通用配置与机制百科',
        here: true
      }
    ];
    navItems.forEach((ni) => {
      const btn = hostDoc.createElement('button');
      btn.type = 'button';
      btn.className = `hub-nav-item${ni.here ? ' here' : ''}`;
      const spK = hostDoc.createElement('span'); spK.className = 'hub-nav-k'; spK.textContent = ni.k;
      const spV = hostDoc.createElement('span'); spV.className = 'hub-nav-v'; spV.textContent = ni.v;
      btn.append(spK, spV);
      if (typeof ni.onClick === 'function') btn.addEventListener('click', ni.onClick);
      navGrid.appendChild(btn);
    });
    navFold.append(navSum, navGrid);
    body.appendChild(navFold);

    /* ---- 通用原地微控构建器（零整屏重绘、零折叠跳动、实时同步状态胶囊） ---- */
    const appendCoreToggle = (box, key, lbl, sub, onChanged = null) => {
      const locked = activeChatOverrideKeys.has(key);
      const row = hostDoc.createElement('div'); row.className = 'opt-row';
      const info = hostDoc.createElement('div'); info.className = 'opt-info';
      const sp = hostDoc.createElement('span'); sp.className = 'opt-lbl'; sp.textContent = locked ? `${lbl} 🔒本卡锁定` : lbl;
      const sb = hostDoc.createElement('span'); sb.className = 'opt-sub'; sb.textContent = sub;
      info.append(sp, sb);
      const tb = hostDoc.createElement('button'); tb.className = `btn${CONFIG[key] ? ' on' : ''}`; tb.type = 'button';
      tb.style.flexShrink = '0';
      tb.textContent = CONFIG[key] ? '● 开启' : '○ 关闭';
      if (locked) {
        tb.disabled = true;
        tb.title = '由当前对话专属设定锁定';
      } else {
        tb.addEventListener('click', () => {
          const nextVal = !CONFIG[key];
          if (setUserPref(key, nextVal)) {
            tb.className = `btn${nextVal ? ' on' : ''}`;
            tb.textContent = nextVal ? '● 开启' : '○ 关闭';
            updateFabBadge();
            if (typeof onChanged === 'function') onChanged(nextVal);
            notify('info', `${lbl}：已${nextVal ? '开启' : '关闭'}`);
          }
        });
      }
      row.append(info, tb);
      box.appendChild(row);
    };

    const appendCoreNum = (box, key, lbl, sub, minVal, maxVal, onChanged = null, normalizeFn = null) => {
      const locked = activeChatOverrideKeys.has(key);
      const row = hostDoc.createElement('div'); row.className = 'opt-row';
      const info = hostDoc.createElement('div'); info.className = 'opt-info';
      const sp = hostDoc.createElement('span'); sp.className = 'opt-lbl'; sp.textContent = locked ? `${lbl} 🔒本卡锁定` : lbl;
      const sb = hostDoc.createElement('span'); sb.className = 'opt-sub'; sb.textContent = sub;
      info.append(sp, sb);
      const inp = hostDoc.createElement('input'); inp.type = 'number'; inp.className = 'inp';
      inp.style.width = '78px'; inp.style.flexShrink = '0'; inp.min = String(minVal); inp.max = String(maxVal);
      inp.value = String(CONFIG[key] ?? 0);
      if (locked) {
        inp.disabled = true;
        inp.style.opacity = '0.58';
        inp.title = '由当前对话专属设定锁定';
      } else {
        inp.addEventListener('change', () => {
          let v = Math.max(minVal, Math.min(maxVal, Math.floor(Number(inp.value) || 0)));
          if (typeof normalizeFn === 'function') v = normalizeFn(v);
          if (setUserPref(key, v)) {
            inp.value = String(v);
            if (typeof onChanged === 'function') onChanged(v);
            notify('success', `${lbl}已设为 ${v}`);
          }
        });
      }
      row.append(info, inp);
      box.appendChild(row);
    };

    const appendHubModule = ({ title, pillsBuilder, guideSummary, guideHtml, guideOpen = false, ctrlSummary, ctrlOpen = false, buildCtrl }) => {
      const mod = hostDoc.createElement('div');
      mod.className = 'hub-mod';
      const head = hostDoc.createElement('div');
      head.className = 'hub-mod-head';
      const tEl = hostDoc.createElement('span');
      tEl.className = 'hub-mod-title';
      tEl.textContent = title;
      const pillsWrap = hostDoc.createElement('div');
      pillsWrap.className = 'hub-pills';
      const refreshPills = () => {
        pillsWrap.replaceChildren();
        const items = typeof pillsBuilder === 'function' ? pillsBuilder() : [];
        items.forEach(({ text, cls }) => {
          const sp = hostDoc.createElement('span');
          sp.className = `hub-pill${cls ? ' ' + cls : ''}`;
          sp.textContent = text;
          pillsWrap.appendChild(sp);
        });
      };
      refreshPills();
      head.append(tEl, pillsWrap);
      mod.appendChild(head);

      const gDet = hostDoc.createElement('details');
      gDet.className = 'hub-fold';
      if (guideOpen) gDet.open = true;
      const gSum = hostDoc.createElement('summary');
      gSum.textContent = guideSummary || '📖 原理与机制说明';
      const gBody = hostDoc.createElement('div');
      gBody.className = 'guide-body';
      gBody.innerHTML = guideHtml;
      gDet.append(gSum, gBody);
      mod.appendChild(gDet);

      if (typeof buildCtrl === 'function') {
        const cDet = hostDoc.createElement('details');
        cDet.className = 'hub-fold ctrl';
        if (ctrlOpen) cDet.open = true;
        const cSum = hostDoc.createElement('summary');
        cSum.textContent = ctrlSummary || '🎛️ 微折叠控制台';
        const cBody = hostDoc.createElement('div');
        cBody.className = 'ctrl-body';
        buildCtrl(cBody, refreshPills);
        cDet.append(cSum, cBody);
        mod.appendChild(cDet);
      }

      body.appendChild(mod);
    };

    /* ---- 模块 01：通用状态底座与缓存机制 ---- */
    appendHubModule({
      title: '01 · 运行架构与通用账本机制',
      pillsBuilder: () => [
        { text: CONFIG.silentOnNonMvu ? '静默待机:开' : '静默待机:关', cls: CONFIG.silentOnNonMvu ? 'ok' : '' },
        { text: CONFIG.debugToast ? '纠错提示:开' : '纠错提示:静默', cls: CONFIG.debugToast ? 'warn' : '' }
      ],
      guideSummary: '📖 机制说明 · 记账分离、组件分工与前缀缓存',
      guideHtml: `
        <p class="guide-p"><b>① 上下文边界与记账分离</b><br>大模型每次响应仅能读取有限字数的<span class="guide-hl">上下文（Token）</span>。长篇对话后，早期状态易滑出视野。MVU 将叙事与记账解耦：AI 在文末输出极简变量指令，由核心引擎落盘，并在下轮请求前将最新状态 JSON 锚定至模型视野最前沿。</p>
        <div class="guide-kv">
          <span class="guide-k">预设 Preset</span><span class="guide-v">定义导演视角、分镜语法与叙事审美观。</span>
          <span class="guide-k">角色卡 Card</span><span class="guide-v">承载舞台背景、核心人设与开场切入点。</span>
          <span class="guide-k">世界书 Lore</span><span class="guide-v">规则法典与按需召回的辞典；静态规则前置，动态档案按词触发。</span>
          <span class="guide-k">正则 Regex</span><span class="guide-v">兼顾前端槽位美化与上下文去噪，屏蔽历史冗余代码。</span>
          <span class="guide-k">四件脚本</span><span class="guide-v"><b>核心引擎</b>司职通用状态存档与时间线回溯，<b>像素渲染</b>司职只读视觉，<b>地图角色志</b>司职地标与人物归档，可选 <b>副 API 编译</b> 实现双模后台记账。</span>
        </div>
        <div class="guide-box"><b>② 提示词缓存与通用账本：</b><br>核心引擎不绑定任何特定题材字段，支持任意 1~2 层键值结构（<code>组.键</code> / <code>组.项.字段</code>）读写与扩展命令注册。</div>
      `,
      ctrlSummary: '🎛️ 快捷调节 · 非状态卡隐身待机与调试提示',
      buildCtrl(box, refreshPills) {
        appendCoreToggle(box, 'silentOnNonMvu', '非 MVU 对话自动隐身待机', '进入未开启状态账本的纯叙事对话时，悬浮球自动半透明退居边缘', refreshPills);
        appendCoreToggle(box, 'debugToast', '显示底层指令拦截提示（调试）', '开启后将弹出引擎拦截 AI 格式异常的细节通知，日常游玩建议保持关闭', refreshPills);
        const row = hostDoc.createElement('div'); row.className = 'row';
        const bEd = hostDoc.createElement('button'); bEd.className = 'btn'; bEd.type = 'button'; bEd.textContent = '📋 前往实时状态编辑器';
        bEd.addEventListener('click', () => { uiState.mainMode = 'editor'; renderModal(); });
        row.appendChild(bEd);
        box.appendChild(row);
      }
    });

    /* ---- 模块 03：三类深度、正则边界与视觉控制 ---- */
    appendHubModule({
      title: '03 · 视觉外观快捷项、深度概念与正则红线',
      pillsBuilder: () => {
        const ren = hostWin.__MVU_RENDER__;
        if (typeof ren?.getPrefs === 'function') {
          const rp = ren.getPrefs();
          const tList = typeof ren.getThemes === 'function' ? ren.getThemes() : [];
          const tName = tList.find(t => t.key === rp.theme)?.name || rp.theme;
          const extSkinPill = typeof ren.getActiveCardSkin === 'function' ? ren.getActiveCardSkin() : null;
          return [
            { text: extSkinPill ? '皮肤:外部融合接管' : `皮肤:${tName}`, cls: 'cyan' },
            { text: rp.enablePixelTheater ? '像素剧场:开' : '像素剧场:关', cls: rp.enablePixelTheater ? 'ok' : '' }
          ];
        }
        return [{ text: hasRender ? '渲染已连接' : '未启用渲染', cls: hasRender ? 'ok' : 'warn' }];
      },
      guideSummary: '📖 机制说明 · 发言身份层级、三类「深度」辨析与 13 条正则红线',
      guideHtml: `
        <p class="guide-p"><b>① 三种发言身份（权威层级）</b></p>
        <div class="guide-kv">
          <span class="guide-k">System 系统</span><span class="guide-v">最高权威法则。规则书、实时账本与世界书档案均以此身份注入，约束力最强。</span>
          <span class="guide-k">User 用户</span><span class="guide-v">舞台行动申报，经现实处境与资源校验后进入叙事裁决。</span>
          <span class="guide-k">Assistant 助手</span><span class="guide-v">既定演出历史，模型沿此文风与事实续写。</span>
        </div>
        <p class="guide-p"><b>② 三种彼此独立的「深度」</b></p>
        <ul class="guide-list">
          <li><span class="guide-em">世界书插入深度</span>：决定内容位于上下文的相对位置。最新一句为 <b>深度 0</b>（锚定实时账本与骰池）；<b>深度 3</b> 用于地标与人物辞典；<b>角色定义后</b> 存放静态规则以吃满缓存。</li>
          <li><span class="guide-em">酒馆正则去噪深度（D2+ / D4+）</span>：仅作用于发给 AI 的幕后提示词，屏幕显示不受影响。<b>D2+</b> 抽离 2 楼以前的旧变量指令与旧导演手记；<b>D4+</b> 抽离 4 楼以前的旧战报与旧角色卡，防止长局 Token 膨胀与注意力漂移。</li>
          <li><span class="guide-em">画面展开楼数（外观收起）</span>：纯本地前端省电设置。将较早楼层的面板折成轻量横条，点击即可展开，<b>不删除任何数据，也不影响 AI 记忆</b>。</li>
        </ul>
        <div class="guide-box danger"><b>③ 酒馆原生正则 · 绝对不可关闭的 6 条显示/哑占位红线：</b><br>MVU 的 <b>&lt;UpdateVariable&gt; / &lt;fight&gt; / &lt;character&gt; 哑占位</b> 与 Dramatron 的 <b>&lt;director_notes&gt; / &lt;time&gt; / &lt;world&gt; 美化</b> 属于「仅影响显示」正则，必须保持开启；一旦误关，战报与角色卡将失去挂载槽位，末尾变量指令会直接裸露在正文中。</div>
        <div class="guide-box warn"><b>④ 酒馆原生正则 · 提示词去噪联动与长局可选清单：</b><br>• <b>默认常开（单模）</b>：导演手记 (D2+)、历史变量 (D2+)、旧战报 &lt;fight&gt; (D4+)。<br>• <b>双 API 卸载切换</b>：启用「⚡ 副API」双模时，请在酒馆正则面板<b>关闭</b>历史变量 (D2+)、<b>开启</b>双模剥离全部变量 (D0+)，避免主 AI 偷看历史代码。<br>• <b>图志联动注意</b>：<b>旧角色卡 &lt;character&gt; (D4+)</b> 依赖「地图与角色志」自动将角色归档入世界书；若你<b>未启用地图与角色志脚本</b>，请在酒馆原生正则面板关闭该条，以免 4 楼后 AI 遗忘角色设定。<br>• <b>百层长局可选（默认关闭）</b>：超过百楼可在酒馆正则面板按需开启 <b>旧场记板 &lt;time&gt; (D10+)</b>；仅当在预设中开启「平行世界」并跑长局时，再开启 <b>旧平行蒙太奇 &lt;world&gt; (D6+)</b>。</div>
        <div class="guide-box"><b>⑤ 职责划界：酒馆原生正则 vs 渲染内置「自定义文字替换」</b><br>为保证跨版本兼容，上述 13 条酒馆原生正则统一在酒馆「正则」面板管理，脚本不越权修改；而「🎨 外观」中的 <b>自定义文字替换</b> 仅对屏幕正文普通文字做完全可逆的显示替换（自动跳过代码与系统槽位，内置防卡死熔断），<b>丝毫不影响发给 AI 的内容</b>，请勿将提示词去噪规则填入其中。</div>
      `,
      ctrlSummary: '🎛️ 快捷调节 · 常用皮肤、像素剧场与展开楼数（完整项见「🎨 外观」）',
      buildCtrl(box, refreshPills) {
        const ren = hostWin.__MVU_RENDER__;
        if (ren && typeof ren.getPrefs === 'function' && typeof ren.setPref === 'function') {
          const prefs = ren.getPrefs();
          const themes = typeof ren.getThemes === 'function' ? ren.getThemes() : [];
          const activeExtSkin = typeof ren.getActiveCardSkin === 'function' ? ren.getActiveCardSkin() : null;
          if (activeExtSkin) {
            const skinHint = hostDoc.createElement('div');
            skinHint.className = 'guide-box';
            skinHint.style.cssText = 'display:flex;flex-direction:column;gap:5px;';
            const shTxt = hostDoc.createElement('div');
            shTxt.textContent = `🎭 卡片外观当前由「${activeExtSkin.label || activeExtSkin.id}」接管；下方主题仅影响底座与未接管界面，切回内置色盘请在剧场设置关闭融合皮肤。`;
            skinHint.appendChild(shTxt);
            if (typeof activeExtSkin.onOpenSettings === 'function') {
              const shRow = hostDoc.createElement('div'); shRow.className = 'row';
              const shBtn = hostDoc.createElement('button');
              shBtn.className = 'btn cyan'; shBtn.type = 'button'; shBtn.textContent = '🎬 打开剧场皮肤设置';
              shBtn.addEventListener('click', () => {
                closeCoreModal();
                try { activeExtSkin.onOpenSettings(); } catch (_) {}
              });
              shRow.appendChild(shBtn);
              skinHint.appendChild(shRow);
            }
            box.appendChild(skinHint);
          }
          if (themes.length > 0) {
            const row = hostDoc.createElement('div'); row.className = 'opt-row';
            const info = hostDoc.createElement('div'); info.className = 'opt-info';
            info.innerHTML = '<span class="opt-lbl">全局主题皮肤</span><span class="opt-sub">三件套界面与像素剧场一键同步换肤</span>';
            const sel = hostDoc.createElement('select'); sel.className = 'sel compact';
            themes.forEach(t => {
              const o = hostDoc.createElement('option'); o.value = t.key; o.textContent = t.name;
              if (prefs.theme === t.key) o.selected = true;
              sel.appendChild(o);
            });
            sel.addEventListener('change', () => {
              if (ren.setPref('theme', sel.value)) {
                refreshPills();
                const tName = themes.find(t => t.key === sel.value)?.name || sel.value;
                const extNow = typeof ren.getActiveCardSkin === 'function' ? ren.getActiveCardSkin() : null;
                if (extNow) {
                  notify('warn', `已保存底座主题「${tName}」（当前卡片由「${extNow.label || extNow.id}」接管显示）`);
                } else {
                  notify('success', `已切换主题：${tName}`);
                }
              }
            });
            row.append(info, sel);
            box.appendChild(row);
          }

          const addRenToggle = (rk, lbl, sub) => {
            const row = hostDoc.createElement('div'); row.className = 'opt-row';
            const info = hostDoc.createElement('div'); info.className = 'opt-info';
            const sp = hostDoc.createElement('span'); sp.className = 'opt-lbl'; sp.textContent = lbl;
            const sb = hostDoc.createElement('span'); sb.className = 'opt-sub'; sb.textContent = sub;
            info.append(sp, sb);
            let cur = Boolean(ren.getPrefs()?.[rk]);
            const tb = hostDoc.createElement('button'); tb.className = `btn${cur ? ' on' : ''}`; tb.type = 'button';
            tb.style.flexShrink = '0';
            tb.textContent = cur ? '● 开启' : '○ 关闭';
            tb.addEventListener('click', () => {
              const nextVal = !Boolean(ren.getPrefs()?.[rk]);
              if (ren.setPref(rk, nextVal)) {
                tb.className = `btn${nextVal ? ' on' : ''}`;
                tb.textContent = nextVal ? '● 开启' : '○ 关闭';
                refreshPills();
                notify('info', `${lbl}：已${nextVal ? '开启' : '关闭'}`);
              }
            });
            row.append(info, tb);
            box.appendChild(row);
          };

          addRenToggle('enableHud', '渲染角色状态栏 (HUD)', '在楼层底部展示可切换页签的状态栏');
          addRenToggle('enablePixelTheater', '启用 HD-2D 像素剧场', '战斗、检定、收益与角色登场卡片内置动态像素演出');
          addRenToggle('theaterAutoPlay', '像素剧场自动播放', '关闭时常态定格在高光关键帧，点击播放（推荐省电）');

          const addRenDepth = (rk, lbl, sub) => {
            const row = hostDoc.createElement('div'); row.className = 'opt-row';
            const info = hostDoc.createElement('div'); info.className = 'opt-info';
            const sp = hostDoc.createElement('span'); sp.className = 'opt-lbl'; sp.textContent = lbl;
            const sb = hostDoc.createElement('span'); sb.className = 'opt-sub'; sb.textContent = sub;
            info.append(sp, sb);
            const inp = hostDoc.createElement('input'); inp.type = 'number'; inp.className = 'inp';
            inp.style.width = '68px'; inp.style.flexShrink = '0'; inp.min = '1'; inp.max = '99';
            inp.value = String(Math.max(1, (Number(ren.getPrefs()?.[rk]) || 0) + 1));
            inp.addEventListener('change', () => {
              const displayFloors = Math.max(1, Math.min(99, Math.floor(Number(inp.value) || 1)));
              inp.value = String(displayFloors);
              if (ren.setPref(rk, displayFloors - 1)) notify('success', `${lbl}：已设为展开最近 ${displayFloors} 楼`);
            });
            row.append(info, inp);
            box.appendChild(row);
          };
          addRenDepth('hudMaxDepth', '状态栏展开最近几楼', '纯本地省电折叠，更早楼层不渲染完整状态栏（默认 2）');
          addRenDepth('panelMaxDepth', '战报与奖励展开最近几楼', '更早楼层自动折成横条，点击随时展开（默认 6）');
          addRenDepth('charMaxDepth', '角色档案卡展开最近几楼', '更早楼层自动折成横条，点击随时展开（默认 9）');
        } else {
          const note = hostDoc.createElement('div');
          note.className = 'ctrl-sec-note';
          note.textContent = hasRender
            ? '检测到旧版渲染引擎，请点下方按钮打开外观面板进行调整。'
            : '当前未启用「像素渲染引擎」脚本，仅使用酒馆原生降级卡片显示。';
          box.appendChild(note);
        }

        const actR = hostDoc.createElement('div'); actR.className = 'row';
        if (hasRender) {
          const bRef = hostDoc.createElement('button'); bRef.className = 'btn'; bRef.type = 'button'; bRef.textContent = '↻ 刷新页面渲染';
          bRef.addEventListener('click', () => {
            hostWin.__MVU_RENDER__?.refresh?.();
            notify('success', '已触发全页视觉卡片重绘');
          });
          const bFull = hostDoc.createElement('button'); bFull.className = 'btn cyan'; bFull.type = 'button'; bFull.textContent = '🎨 完整外观与文字替换';
          bFull.addEventListener('click', () => {
            closeCoreModal();
            hostWin.__MVU_RENDER__?.openConsole?.();
          });
          actR.append(bRef, bFull);
          box.appendChild(actR);
        }
      }
    });

    /* ---- 模块 04：世界书蓝绿灯、防重抽与分支隔离 ---- */
    appendHubModule({
      title: '04 · 专属世界书、防重抽污染与分支隔离',
      pillsBuilder: () => [
        { text: CONFIG.autoWorldbookSync ? '自动同步:开' : '自动同步:关', cls: CONFIG.autoWorldbookSync ? 'ok' : 'warn' },
        { text: hasAtlas ? '图志已连接' : '图志未启用', cls: hasAtlas ? 'cyan' : '' }
      ],
      guideSummary: '📖 机制说明 · 蓝绿灯条目分工、延迟定稿防重抽与多分支防串台',
      guideHtml: `
        <div class="guide-kv">
          <span class="guide-k">蓝灯 · 常驻</span><span class="guide-v">每轮必发给 AI 的铁律（通用规则书、实时账本与骰池）。保持精简即可压低每轮 Token 成本。</span>
          <span class="guide-k">绿灯 · 索引</span><span class="guide-v">仅当近期对话命中关键词（地名、人名）时按需召回。地图地标与登场角色均自动存为绿灯，平时零开销，提及旧地故人时精准唤起记忆。</span>
        </div>
        <div class="guide-box"><b>防重抽（Swipe）延迟定稿：</b>新出现的地标与角色在当前最新楼暂缓写入世界书，避免反复重抽废弃草稿污染辞典；一旦你发送下一条消息，引擎立即定稿入库，消除滞后。如需锁定某位重要角色使其在回档删楼时也不移除，在角色志中开启 <b>「📌 永久保留」</b> 即可。</div>
        <div class="guide-box"><b>多分支（Branch）零串台保障：</b>每段独立对话均绑定专属聊天世界书。从剧情中途创建平行分支时，引擎会自动识别父聊天世界书并克隆独立副本，各世界线完全隔离、绝不污染通用规则底座。</div>
      `,
      ctrlSummary: '🎛️ 快捷调节 · 世界书自动同步、手动强同步与图志入口',
      buildCtrl(box, refreshPills) {
        appendCoreToggle(box, 'autoWorldbookSync', '地标与角色自动同步至专属世界书', '每轮定稿后自动更新本对话专属绿灯世界书条目', refreshPills);
        const row = hostDoc.createElement('div'); row.className = 'row';
        const bSyncNow = hostDoc.createElement('button'); bSyncNow.className = 'btn cyan'; bSyncNow.type = 'button'; bSyncNow.textContent = '💾 立即强制同步世界书';
        bSyncNow.addEventListener('click', async () => {
          if (!hasAtlas && !hasCoreListeners('wb_sync_requested')) {
            notify('warn', '未启用「地图与角色志」扩展脚本');
            return;
          }
          bSyncNow.disabled = true; bSyncNow.textContent = '同步中…';
          try {
            await dispatchWbSync(true, false);
          } finally {
            if (bSyncNow.isConnected) { bSyncNow.disabled = false; bSyncNow.textContent = '💾 立即强制同步世界书'; }
          }
        });
        const bMap = hostDoc.createElement('button'); bMap.className = 'btn'; bMap.type = 'button'; bMap.textContent = '🗺️ 探索地图';
        bMap.addEventListener('click', () => {
          if (hostWin.__MVU_MAP_ATLAS__?.openModal) { closeCoreModal(); hostWin.__MVU_MAP_ATLAS__.openModal('atlas'); }
          else notify('warn', '未启用「地图与角色志」扩展脚本');
        });
        const bRos = hostDoc.createElement('button'); bRos.className = 'btn'; bRos.type = 'button'; bRos.textContent = '♟ 角色志';
        bRos.addEventListener('click', () => {
          if (hostWin.__MVU_MAP_ATLAS__?.openModal) { closeCoreModal(); hostWin.__MVU_MAP_ATLAS__.openModal('roster'); }
          else notify('warn', '未启用「地图与角色志」扩展脚本');
        });
        row.append(bSyncNow, bMap, bRos);
        box.appendChild(row);
      }
    });

    /* ---- 模块 05：历史快照瘦身、回档保障与排障急救 ---- */
    appendHubModule({
      title: '05 · 回档维护、存档瘦身与排障指南',
      pillsBuilder: () => [
        { text: CONFIG.keepRecentFloors > 0 ? `保留近 ${CONFIG.keepRecentFloors} 楼` : '快照:全部保留', cls: CONFIG.keepRecentFloors > 0 ? 'warn' : 'ok' }
      ],
      guideSummary: '📖 机制说明 · 重抽/改楼/删楼维护、旧楼清理权衡与常见排障',
      guideHtml: `
        <p class="guide-p"><b>① 重抽、编辑与删楼的自动维护</b></p>
        <ul class="guide-list">
          <li><span class="guide-em">重抽（Swipe）或重新生成</span>：自动回退至上一楼账本重算，并清理废弃草稿产生的幽灵地标与角色。</li>
          <li><span class="guide-em">编辑历史楼层</span>：仅修正正文错别字时，源码与标签指纹未变，直接跳过零开销；若修改变量指令或在「📋 状态」中手动修订旧楼，引擎将自动顺延重算后续全部楼层。</li>
          <li><span class="guide-em">删除楼层</span>：尾删走 O(1) 极速路径；删除中间楼层时自动检测位移并顺延重算状态与地图坐标。</li>
        </ul>
        <div class="guide-box warn"><b>② 「清理历史变量」的意义与代价：</b>引擎默认在每一楼保存完整状态快照以支持任意回档。仅当超长剧目（超过 200 楼）导致移动端加载迟滞时，再考虑将保留楼数设为 <b>30～50</b> 释放存档体积。代价是已被清理的早期楼层<b>不可再编辑重算或回档退回</b>（当前最新状态、地图与世界书均不受影响）。日常建议保持 <b>0（全部保留）</b>。</div>
        <p class="guide-p"><b>③ 常见排障速查</b></p>
        <ul class="guide-list">
          <li><b>新对话未显示状态栏</b>：于顶部即时操作区点击「📦 初始化空账本」或绑定带 <code>[InitVar]</code> 的世界书。</li>
          <li><b>卡片未更新或停留在“更新中”</b>：点击下方「🔄 刷新最新楼层状态」；若仅视觉未刷新，点击「↻ 刷新页面渲染」。</li>
        </ul>
      `,
      ctrlSummary: '🎛️ 快捷调节 · 历史快照保留楼数与状态急救刷新',
      buildCtrl(box, refreshPills) {
        appendCoreNum(
          box,
          'keepRecentFloors',
          '历史变量保留楼数（存档瘦身）',
          '0 = 全部保留（默认推荐）；非零最低 6 楼以保障重抽与续写。超 200 楼移动端承压时可设为 30～50；已清理旧楼不可回档重算。',
          0, 500, refreshPills,
          (v) => (v > 0 ? Math.max(6, v) : 0)
        );
        const row = hostDoc.createElement('div'); row.className = 'row';
        const bFix = hostDoc.createElement('button'); bFix.className = 'btn gold'; bFix.type = 'button'; bFix.textContent = '🔄 刷新最新楼层状态';
        bFix.addEventListener('click', async () => {
          const myToken = chatSessionToken;
          bFix.disabled = true; bFix.textContent = '刷新中…';
          try {
            const id = await getLatestAiFloorId();
            if (!isSessionAlive(myToken)) return;
            if (id >= 0) {
              const ok = await processMessage(id, false, true);
              if (!isSessionAlive(myToken)) return;
              if (ok) {
                await loadFloorIntoEditor(id, { silentInConsole: true });
                if (isSessionAlive(myToken)) notify('success', `已刷新第 ${id} 楼状态`);
              } else if (initVarMissingForChat && !lastInitVarSource) {
                notify('warn', '本对话尚未启用状态账本，请先于顶部初始化空账本或绑定 [InitVar]');
              }
            } else {
              notify('warn', '当前对话暂无可刷新的楼层');
            }
          } finally {
            if (bFix.isConnected) { bFix.disabled = false; bFix.textContent = '🔄 刷新最新楼层状态'; }
          }
        });
        row.appendChild(bFix);
        if (hasRender) {
          const bRenRef = hostDoc.createElement('button'); bRenRef.className = 'btn'; bRenRef.type = 'button'; bRenRef.textContent = '↻ 刷新页面渲染';
          bRenRef.addEventListener('click', () => {
            hostWin.__MVU_RENDER__?.refresh?.();
            notify('success', '已触发全页视觉卡片重绘');
          });
          row.appendChild(bRenRef);
        }
        box.appendChild(row);

        const bkFold = hostDoc.createElement('details');
        bkFold.className = 'hub-fold';
        bkFold.style.marginTop = '4px';
        const bkSum = hostDoc.createElement('summary');
        bkSum.textContent = '📦 全家桶本地配置备份 / 恢复（防手机清缓存丢失）';
        const bkBody = hostDoc.createElement('div');
        bkBody.className = 'ctrl-body';
        const bkNote = hostDoc.createElement('div');
        bkNote.className = 'ctrl-sec-note';
        bkNote.textContent = '一键打包本机保存的 Core / 渲染外观 / 自定义正则 / 黑白剧场 / 图志 / 副API 偏好；恢复脱敏备份时不会覆盖本机已填 API Key。';
        const stripLbl = hostDoc.createElement('label');
        stripLbl.className = 'chk-lbl';
        const stripChk = hostDoc.createElement('input');
        stripChk.type = 'checkbox';
        stripChk.checked = true;
        const stripTxt = hostDoc.createElement('span');
        stripTxt.textContent = '导出时脱敏移除副 API Key（推荐，防误分享泄露）';
        stripLbl.append(stripChk, stripTxt);

        const bkTa = hostDoc.createElement('textarea');
        bkTa.className = 'ta';
        bkTa.style.minHeight = '108px';
        bkTa.placeholder = '点击「导出配置」生成备份 JSON，或在此粘贴备份 JSON 后点「导入恢复」…';

        const bkRow = hostDoc.createElement('div');
        bkRow.className = 'row';
        const bGenBk = hostDoc.createElement('button');
        bGenBk.className = 'btn cyan'; bGenBk.type = 'button'; bGenBk.textContent = '📤 生成配置备份';
        bGenBk.addEventListener('click', () => {
          const bundle = exportSuiteConfigBundle({ stripApiKey: stripChk.checked });
          bkTa.value = JSON.stringify(bundle, null, 2);
          notify('success', `已生成 ${bundle.count} 项配置备份${bundle.apiKeyStripped ? '（已脱敏）' : ''}`);
        });
        const bCopyBk = hostDoc.createElement('button');
        bCopyBk.className = 'btn'; bCopyBk.type = 'button'; bCopyBk.textContent = '📋 复制备份';
        bCopyBk.addEventListener('click', async () => {
          if (!bkTa.value.trim()) {
            const bundle = exportSuiteConfigBundle({ stripApiKey: stripChk.checked });
            bkTa.value = JSON.stringify(bundle, null, 2);
          }
          const copied = await copyTextWithFallback(bkTa.value);
          if (copied) {
            notify('success', '已复制配置备份 JSON 到剪贴板');
          } else {
            bkTa.focus(); bkTa.select();
            notify('warn', '当前浏览器不支持一键复制，已全选文本框请手动复制');
          }
        });
        const bImpBk = hostDoc.createElement('button');
        bImpBk.className = 'btn gold'; bImpBk.type = 'button'; bImpBk.textContent = '📥 导入恢复';
        bindTwoStepAction(bImpBk, '📥 导入恢复', '⚠ 确认覆盖本地配置?', () => {
          const res = importSuiteConfigBundle(bkTa.value);
          notify(res.ok ? 'success' : 'error', res.message);
          if (res.ok && uiState.open && uiState.mainMode === 'console') renderModal();
        });
        bkRow.append(bGenBk, bCopyBk, bImpBk);
        bkBody.append(bkNote, stripLbl, bkRow, bkTa);
        bkFold.append(bkSum, bkBody);
        box.appendChild(bkFold);
      }
    });
  }

  function renderModal() {
    if (!backdropEl || !uiState.open) return;
    uiState.mainMode = normalizeMainMode(uiState.mainMode);
    const dlg = backdropEl.querySelector('.dialog');
    const renderKey = `${uiState.mainMode}|${uiState.activeTab}|${uiState.selectedFloorId}`;
    const prevBody = dlg.querySelector('.body');
    const prevScrollTop = (prevBody && uiState._lastRenderKey === renderKey) ? prevBody.scrollTop : 0;
    uiState._lastRenderKey = renderKey;

    dlg.innerHTML = '';
    const hdr = hostDoc.createElement('div'); hdr.className = 'hdr';
    const hdrLeft = hostDoc.createElement('div'); hdrLeft.className = 'row';
    const titleSpan = hostDoc.createElement('span');
    titleSpan.textContent = '◈ 状态中枢';
    hdrLeft.appendChild(titleSpan);

    // 楼层切换下拉框（仅状态编辑页展示）
    if (uiState.mainMode === 'editor' && Array.isArray(uiState.floorList) && uiState.floorList.length > 0) {
      const fSel = hostDoc.createElement('select');
      fSel.className = 'sel compact';
      uiState.floorList.forEach((fid, idx) => {
        const o = hostDoc.createElement('option');
        o.value = String(fid);
        o.textContent = idx === 0 && fid > 0 ? `第${fid}楼 (最新)` : (fid === 0 ? '开场白' : `第${fid}楼`);
        if (fid === uiState.selectedFloorId) o.selected = true;
        fSel.appendChild(o);
      });
      fSel.addEventListener('change', () => {
        const nextFid = Number(fSel.value);
        if (nextFid === uiState.selectedFloorId) return;
        if (hasPendingJsonEdit() && !commitPendingJsonDraft(false)) {
          fSel.value = String(uiState.selectedFloorId);
          return;
        }
        if (isDraftDirty()) {
          uiState.pendingFloorSwitch = nextFid;
          fSel.value = String(uiState.selectedFloorId);
          renderModal();
          return;
        }
        loadFloorIntoEditor(nextFid);
      });
      hdrLeft.appendChild(fSel);
    }

    const cls = hostDoc.createElement('button'); cls.className = 'btn red'; cls.type = 'button'; cls.textContent = '✕ 关闭';
    cls.addEventListener('click', () => { uiState.open = false; backdropEl.classList.remove('open'); });
    hdr.append(hdrLeft, cls); dlg.appendChild(hdr);

    const closeCoreModal = () => { uiState.open = false; backdropEl?.classList.remove('open'); };
    const invokeTerminalAction = (act) => {
      if (!act || typeof act.onClick !== 'function') return;
      if (!act.keepOpen) closeCoreModal();
      try { act.onClick({ close: closeCoreModal, notify, openModal }); }
      catch (err) { console.warn('[SimpleMVU7.8.44-Core] 终端扩展入口异常:', act.id, err); }
    };

    const railItems = [];
    for (const act of customTerminalActions.values()) {
      if (act.slot === 'rail') railItems.push(act);
    }
    if (!customTerminalActions.has('atlas')) {
      railItems.push({
        id: 'atlas', label: '🗺️ 地图', slot: 'rail', order: 10, keepOpen: true,
        onClick: () => {
          if (hostWin.__MVU_MAP_ATLAS__?.openModal) { closeCoreModal(); hostWin.__MVU_MAP_ATLAS__.openModal('atlas'); }
          else notify('warn', '未启用「地图与角色志」扩展脚本');
        }
      });
    }
    if (!customTerminalActions.has('roster')) {
      railItems.push({
        id: 'roster', label: '♟ 角色', slot: 'rail', order: 20, keepOpen: true,
        onClick: () => {
          if (hostWin.__MVU_MAP_ATLAS__?.openModal) { closeCoreModal(); hostWin.__MVU_MAP_ATLAS__.openModal('roster'); }
          else notify('warn', '未启用「地图与角色志」扩展脚本');
        }
      });
    }
    if (!customTerminalActions.has('render')) {
      railItems.push({
        id: 'render', label: '🎨 外观', slot: 'rail', order: 25, keepOpen: true,
        onClick: () => {
          if (hostWin.__MVU_RENDER__?.openConsole) { closeCoreModal(); hostWin.__MVU_RENDER__.openConsole(); }
          else notify('warn', '未启用「像素渲染引擎」扩展脚本');
        }
      });
    }
    railItems.push(
      { id: 'editor', label: '📋 状态', slot: 'rail', order: 30, builtinMode: true },
      { id: 'console', label: '⚙️ 总控', slot: 'rail', order: 40, builtinMode: true }
    );
    railItems.sort((a, b) => (a.order ?? 50) - (b.order ?? 50) || String(a.id || '').localeCompare(String(b.id || '')));

    const rail = hostDoc.createElement('div'); rail.className = 'rail';
    railItems.forEach((item) => {
      const b = hostDoc.createElement('button');
      b.type = 'button';
      b.className = `rbtn${item.builtinMode && uiState.mainMode === item.id ? ' active' : ''}`;
      b.textContent = item.label;
      b.addEventListener('click', () => {
        if (item.builtinMode) {
          if (uiState.mainMode === item.id) return;
          if (uiState.mainMode === 'editor' && hasPendingJsonEdit() && !commitPendingJsonDraft(false)) return;
          uiState.mainMode = item.id;
          renderModal();
          if (item.id === 'console') {
            const prevMode = lastRulesetScan?.mode || '';
            const prevBook = lastRulesetScan?.sourceBook || '';
            scanRulesetWbReadOnly().then((nextRes) => {
              if (uiState.open && uiState.mainMode === 'console' && nextRes && (nextRes.mode !== prevMode || nextRes.sourceBook !== prevBook || !prevMode)) {
                renderModal();
              }
            }).catch(() => {});
          }
        } else {
          invokeTerminalAction(item);
        }
      });
      rail.appendChild(b);
    });
    dlg.appendChild(rail);

    const body = hostDoc.createElement('div'); body.className = 'body';
    const runModeInstall = async (btnEl, tplObj, label) => {
      const prevTxt = btnEl.textContent;
      btnEl.disabled = true;
      btnEl.textContent = '启用中…';
      try {
        const r = await installInitVarToWorldbook(true, tplObj);
        notify(r.status === 'error' ? 'error' : 'success', r.status === 'error' ? r.message : `已启用「${label}」${r.cascaded > 0 ? `，已同步重算后续 ${r.cascaded} 楼` : '，状态账本已就绪'}`);
        if (r.status !== 'error') {
          uiState.mainMode = 'editor';
          const targetFid = (typeof r.finalFloorId === 'number' && r.finalFloorId >= 0)
            ? r.finalFloorId
            : await resolveBestEditorFloorId();
          await loadFloorIntoEditor(targetFid, isPlainObj(r.finalStat) ? { explicitStat: r.finalStat } : {});
        }
      } finally {
        if (btnEl.isConnected) { btnEl.disabled = false; btnEl.textContent = prevTxt; }
      }
    };

    if (uiState.mainMode === 'console') {
      renderUniversalConsole(body, { runModeInstall, closeCoreModal, invokeTerminalAction });
      dlg.appendChild(body);
      if (prevScrollTop > 0) body.scrollTop = prevScrollTop;
      return;
    }

    if (!isPlainObj(uiState.draftData)) {
      const em = hostDoc.createElement('div'); em.className = 'guide-hero';
      const emTitle = hostDoc.createElement('div'); emTitle.className = 'guide-hero-title';
      emTitle.textContent = '◈ 本对话尚未启用实时状态账本';
      const emTxt = hostDoc.createElement('div');
      emTxt.className = 'guide-hero-sub';
      emTxt.textContent = '启用后，引擎将在每轮自动维护通用键值状态与楼层快照，并在上下文前沿锚定实时 JSON。';
      const emRow = hostDoc.createElement('div'); emRow.className = 'row'; emRow.style.marginTop = '4px';
      const qInit = hostDoc.createElement('button'); qInit.className = 'btn gold'; qInit.type = 'button'; qInit.textContent = '📦 初始化空状态账本';
      qInit.addEventListener('click', () => runModeInstall(qInit, {}, '空状态账本'));
      const qConsole = hostDoc.createElement('button'); qConsole.className = 'btn'; qConsole.type = 'button'; qConsole.textContent = '⚙️ 进入总控与机制说明';
      qConsole.addEventListener('click', () => {
        uiState.mainMode = 'console';
        renderModal();
        const prevMode = lastRulesetScan?.mode || '';
        const prevBook = lastRulesetScan?.sourceBook || '';
        scanRulesetWbReadOnly().then((nextRes) => {
          if (uiState.open && uiState.mainMode === 'console' && nextRes && (nextRes.mode !== prevMode || nextRes.sourceBook !== prevBook || !prevMode)) {
            renderModal();
          }
        }).catch(() => {});
      });
      emRow.append(qInit, qConsole);
      em.append(emTitle, emTxt, emRow);
      body.appendChild(em);
    } else {
      if (uiState.pendingFloorSwitch !== null && isDraftDirty()) {
        const targetFid = uiState.pendingFloorSwitch;
        const curLbl = uiState.selectedFloorId === 0 ? '开场白' : `第 ${uiState.selectedFloorId} 楼`;
        const tgtLbl = targetFid === 0 ? '开场白' : `第 ${targetFid} 楼`;
        const warnBox = hostDoc.createElement('div');
        warnBox.className = 'guide-hero';
        const wTxt = hostDoc.createElement('div');
        wTxt.className = 'guide-hero-sub';
        wTxt.style.color = 'var(--gold-hi)';
        wTxt.textContent = `⚠ ${curLbl} 存在未保存改动，直接切至「${tgtLbl}」将放弃当前草稿：`;
        const wRow = hostDoc.createElement('div');
        wRow.className = 'row';
        const bSaveGo = hostDoc.createElement('button');
        bSaveGo.className = 'btn gold'; bSaveGo.type = 'button'; bSaveGo.textContent = '💾 保存后切换';
        bSaveGo.addEventListener('click', async () => {
          if (!commitPendingJsonDraft(false)) return;
          const curFid = uiState.selectedFloorId;
          const myTok = chatSessionToken;
          bSaveGo.disabled = true; bSaveGo.textContent = '保存中…';
          uiState.pendingFloorSwitch = null;
          await saveDraftToFloor(curFid);
          if (isSessionAlive(myTok) && uiState.open) await loadFloorIntoEditor(targetFid);
        });
        const bDropGo = hostDoc.createElement('button');
        bDropGo.className = 'btn red'; bDropGo.type = 'button'; bDropGo.textContent = `放弃改动并切至${tgtLbl}`;
        bDropGo.addEventListener('click', () => {
          uiState.pendingFloorSwitch = null;
          loadFloorIntoEditor(targetFid);
        });
        const bCancel = hostDoc.createElement('button');
        bCancel.className = 'btn'; bCancel.type = 'button'; bCancel.textContent = '继续编辑';
        bCancel.addEventListener('click', () => {
          uiState.pendingFloorSwitch = null;
          renderModal();
        });
        wRow.append(bSaveGo, bDropGo, bCancel);
        warnBox.append(wTxt, wRow);
        body.appendChild(warnBox);
      }
      const tabRow = hostDoc.createElement('div'); tabRow.className = 'row';
      Object.keys(uiState.draftData).forEach(rk => {
        const b = hostDoc.createElement('button');
        b.type = 'button';
        b.className = `btn${uiState.activeTab === rk ? ' gold' : ''}`;
        b.textContent = rk;
        b.addEventListener('click', () => {
          if (hasPendingJsonEdit() && !commitPendingJsonDraft(false)) return;
          uiState.activeTab = rk;
          renderModal();
        });
        tabRow.appendChild(b);
      });
      const jTab = hostDoc.createElement('button'); jTab.type = 'button'; jTab.className = `btn${uiState.activeTab === '__JSON__' ? ' gold' : ''}`; jTab.textContent = '高级源码';
      jTab.addEventListener('click', () => { uiState.activeTab = '__JSON__'; renderModal(); });
      tabRow.appendChild(jTab);
      body.appendChild(tabRow);

      if (uiState.activeTab === '__JSON__') {
        const ta = hostDoc.createElement('textarea'); ta.className = 'ta mvu-json-ta'; ta.style.minHeight = '220px';
        ta.value = JSON.stringify(uiState.draftData, null, 2);
        ta.addEventListener('input', syncUnsavedSaveBtn);
        const ap = hostDoc.createElement('button'); ap.className = 'btn'; ap.type = 'button'; ap.textContent = '✓ 校验并格式化源码（亦可直接点底部保存）';
        ap.addEventListener('click', () => {
          if (commitPendingJsonDraft(false)) {
            renderModal();
            notify('success', '源码校验通过并已写入草稿，请点底部「💾 保存修改」落盘');
          }
        });
        body.append(ta, ap);
      } else {
        const sec = uiState.draftData[uiState.activeTab];
        const allowDel = true;
        if (isPlainObj(sec)) {
          const keys = Object.keys(sec);
          if (!keys.length) {
            const em = hostDoc.createElement('div'); em.className = 'card'; em.textContent = '（当前分类为空）';
            body.appendChild(em);
          }
          keys.forEach(k => {
            const v = sec[k];
            if (isPlainObj(v)) {
              const subKeys = Object.keys(v);
              if (!subKeys.length) {
                const em = hostDoc.createElement('div'); em.className = 'card subgrp';
                em.textContent = `${k}：（空）`;
                body.appendChild(em);
                return;
              }
              subKeys.forEach(sk => {
                if (typeof v[sk] === 'object' && v[sk] !== null) return;
                appendFieldEditorCard(body, v, sk, `${k} · ${sk}`, 'subgrp', allowDel);
              });
              return;
            }
            if (typeof v === 'object' && v !== null) return;
            appendFieldEditorCard(body, sec, k, null, '', allowDel);
          });
          appendAddFieldCard(body, uiState.activeTab, sec);
        }
      }
    }
    dlg.appendChild(body);
    if (prevScrollTop > 0) body.scrollTop = prevScrollTop;

    if (!isPlainObj(uiState.draftData)) return;
    const foot = hostDoc.createElement('div'); foot.className = 'foot';
    const sv = hostDoc.createElement('button'); sv.className = 'btn gold mvu-save-btn'; sv.type = 'button';
    const initDirty = computeDiffs(uiState.originalData || {}, uiState.draftData).length > 0;
    sv.textContent = initDirty ? '💾 保存修改 · 有未保存改动' : '💾 保存修改';
    if (initDirty) sv.classList.add('unsaved');
    sv.addEventListener('click', async () => {
      if (!commitPendingJsonDraft(false)) return;
      sv.disabled = true; sv.textContent = '保存中…'; sv.classList.remove('unsaved');
      try { await saveDraftToFloor(uiState.selectedFloorId); }
      finally { if (sv.isConnected) { sv.disabled = false; syncUnsavedSaveBtn(); } }
    });
    const rc = hostDoc.createElement('button'); rc.className = 'btn'; rc.type = 'button'; rc.textContent = '↻ 刷新此楼状态';
    rc.addEventListener('click', async () => {
      const target = uiState.selectedFloorId;
      if (target < 0) return;
      rc.disabled = true; rc.textContent = '刷新中…';
      try {
        const myToken = chatSessionToken;
        const cnt = await enqueueEngineTask(async () => {
          if (!isSessionAlive(myToken)) return -1;
          const latestAi = await getLatestAiFloorId();
          if (!isSessionAlive(myToken)) return -1;
          const hasFollowing = latestAi > target;
          dispatchPruneGhost(target, true);
          const stepOut = { statData: null };
          const ok = await processMessageCore(target, false, false, hasFollowing, myToken, null, stepOut);
          if (!ok || !isSessionAlive(myToken)) return -1;
          if (hasFollowing) {
            const c = await recalcSubsequentAiFloors(target, myToken, stepOut.statData);
            if (c === 0 && isSessionAlive(myToken)) {
              if (isPlainObj(stepOut.statData)) syncChatStatMemoryFast(null, stepOut.statData);
              await syncLatestStatToChatVar(stepOut.statData, null, myToken);
              if (CONFIG.autoWorldbookSync && isSessionAlive(myToken)) await dispatchWbSync(false, true);
              broadcastHudUpdate(target);
              updateFabBadge();
            }
            return c;
          }
          return 0;
        });
        if (cnt < 0) return;
        notify('success', cnt > 0 ? `已刷新第 ${target} 楼及后续 ${cnt} 楼状态` : `已刷新第 ${target} 楼状态`);
        await loadFloorIntoEditor(target);
      } finally {
        if (rc.isConnected) { rc.disabled = false; rc.textContent = '↻ 刷新此楼状态'; }
      }
    });
    foot.append(sv, rc); dlg.appendChild(foot);
  }

  async function openModal(mode = 'editor') {
    if (!ensureMountedUI()) return;
    uiState.open = true;
    uiState.mainMode = normalizeMainMode(mode);
    modalOpenedAt = Date.now();
    syncBackdropViewport();
    backdropEl.classList.add('open');
    renderModal();
    if (uiState.mainMode === 'console') {
      const prevMode = lastRulesetScan?.mode || '';
      const prevBook = lastRulesetScan?.sourceBook || '';
      scanRulesetWbReadOnly().then((nextRes) => {
        if (uiState.open && uiState.mainMode === 'console' && nextRes && (nextRes.mode !== prevMode || nextRes.sourceBook !== prevBook || !prevMode)) {
          renderModal();
        }
      }).catch(() => {});
    }
    try {
      await loadFloorIntoEditor(await resolveBestEditorFloorId(), { silentInConsole: true });
    } catch (_) {
      if (uiState.mainMode !== 'console') renderModal();
    }
  }

  function onViewportResize() {
    if (!isOwner()) return;
    syncBackdropViewport();
    clampFabPosition();
  }

  function cleanupUI(force = false) {
    if (!force && hostWin.__SIMPLE_MVU_V5_OWNER__ !== INSTANCE_ID) return;
    clearTimeout(tailRecoverTimer);
    tailRecoverTimer = null;
    pendingTailRollback = null;
    clearTimeout(continueRecoverTimer);
    continueRecoverTimer = null;
    pendingContinueFloor = null;
    batchMinFloor = -1; batchLastFloor = -1; batchPrunedFrom = -1; batchProcessedFloors.clear();
    lastRulesetScan = null;
    if (activeDragCleanup) activeDragCleanup();
    hostWin.removeEventListener('resize', onViewportResize);
    hostWin.removeEventListener('orientationchange', onViewportResize);
    if (hostWin.visualViewport) {
      hostWin.visualViewport.removeEventListener('resize', onViewportResize);
      hostWin.visualViewport.removeEventListener('scroll', onViewportResize);
    }
    while (cleanupListeners.length) { try { cleanupListeners.pop()(); } catch (_) {} }
    try { rootHostEl?.remove(); } catch (_) {}
    coreListeners.clear(); customCommands.clear(); customSanitizers.clear(); customTerminalActions.clear(); customBackupKeys.clear();
    customRosterProvider = null;
    lastFabClampW = 0; lastFabClampH = 0;
    rootHostEl = null; shadowRoot = null; fabEl = null; backdropEl = null;
  }
  hostWin.__SIMPLE_MVU_V5_CLEANUP__ = cleanupUI;

/* ===== MODULE: 08-tavern-events-and-api.js ===== */
  function bindTavernEvent(evName, handler) {
    if (!evName || typeof eventOn !== 'function') return;
    const maybeUnsub = eventOn(evName, handler);
    cleanupListeners.push(() => {
      try {
        if (typeof maybeUnsub === 'function') maybeUnsub();
        else if (typeof eventRemoveListener === 'function') eventRemoveListener(evName, handler);
      } catch (_) {}
    });
  }

  hostWin.addEventListener('resize', onViewportResize);
  hostWin.addEventListener('orientationchange', onViewportResize);
  if (hostWin.visualViewport) {
    hostWin.visualViewport.addEventListener('resize', onViewportResize);
    hostWin.visualViewport.addEventListener('scroll', onViewportResize);
  }

  if (typeof tavern_events !== 'undefined') {
    bindTavernEvent(tavern_events.CHAT_CHANGED, () => {
      if (!isOwner()) return;
      chatSessionToken += 1;
      clearTimeout(tailRecoverTimer);
      tailRecoverTimer = null;
      pendingTailRollback = null;
      clearTimeout(continueRecoverTimer);
      continueRecoverTimer = null;
      pendingContinueFloor = null;
      batchMinFloor = -1; batchLastFloor = -1; batchPrunedFrom = -1; batchProcessedFloors.clear();
      uiState.open = false;
      backdropEl?.classList.remove('open');
      uiState.selectedFloorId = -1;
      uiState.pendingFloorSwitch = null;
      uiState.floorList = [];
      uiState.originalData = null;
      uiState.draftData = null;
      applyChatConfigOverrides(null);
      warnedMissing = false; warnedTagWithoutInit = false; initVarMissingForChat = false; chatPurgedForSession = false; lastInitVarSource = ''; cachedInitVar = null; lastPrunedFloor = 0; lastRulesetScan = null;
      const myToken = chatSessionToken;
      ensureMountedUI();
      enqueueEngineTask(async () => {
        if (!isSessionAlive(myToken)) return;
        await ensureInitData(false, myToken);
        await syncLatestStatToChatVar(null, null, myToken);
        if (isSessionAlive(myToken)) updateFabBadge();
      });
    });
    if (tavern_events.MESSAGE_SENT) {
      bindTavernEvent(tavern_events.MESSAGE_SENT, () => {
        if (!isOwner() || !CONFIG.autoWorldbookSync) return;
        if (initVarMissingForChat && !lastInitVarSource) return;
        const myToken = chatSessionToken;
        // 玩家发出新消息瞬间即定稿上一 AI 楼的世界书条目（地标/角色/蜕变/经历），消除 1 轮滞后
        return enqueueEngineTask(async () => {
          if (!isSessionAlive(myToken)) return;
          await dispatchWbSync(false, true);
        });
      });
    }
    bindTavernEvent(tavern_events.GENERATION_STARTED, (type, _opts, dryRun) => {
      if (!isOwner() || dryRun || type === 'quiet' || type === 'impersonate') return;
      const myToken = chatSessionToken;
      const isSwipe = type === 'swipe';
      const isRegen = type === 'regenerate';
      const isContinue = type === 'continue';
      clearTimeout(tailRecoverTimer);
      tailRecoverTimer = null;
      clearTimeout(continueRecoverTimer);
      continueRecoverTimer = null;
      let contAi = -1;
      let isTailAiContinue = false;
      if (isContinue) {
        const ctxNow = getSTContext();
        const lastIdx = Array.isArray(ctxNow?.chat) ? ctxNow.chat.length - 1 : -1;
        if (lastIdx >= 0 && !ctxNow.chat[lastIdx]?.is_user) {
          contAi = lastIdx;
          isTailAiContinue = true;
        }
        pendingContinueFloor = isTailAiContinue ? { token: myToken, floorId: contAi, rolledBack: true, ts: Date.now() } : null;
      } else {
        pendingContinueFloor = null;
      }
      // 精准区分 swipe 与 regenerate：regenerate 时酒馆可能已先弹出末位 AI 楼，严禁多回退一层误伤前楼
      const detectTailPlan = () => {
        const ctx = getSTContext();
        const latestIdx = Array.isArray(ctx?.chat) ? ctx.chat.length - 1 : -1;
        if (latestIdx < 0) return { mode: 'init', baseFloor: -1, pruneFloor: 0, inclusive: true };
        if (isSwipe) {
          return latestIdx === 0
            ? { mode: 'init', baseFloor: -1, pruneFloor: 0, inclusive: true }
            : { mode: 'rollback', baseFloor: latestIdx - 1, pruneFloor: latestIdx, inclusive: true };
        }
        if (isRegen) {
          const lastMsg = ctx.chat[latestIdx];
          const alreadyPopped = Boolean(lastMsg?.is_user) || (Date.now() - lastDeletedTs < 150);
          if (alreadyPopped) {
            return { mode: 'keep_latest', baseFloor: latestIdx, pruneFloor: latestIdx, inclusive: false };
          }
          return latestIdx === 0
            ? { mode: 'init', baseFloor: -1, pruneFloor: 0, inclusive: true }
            : { mode: 'rollback', baseFloor: latestIdx - 1, pruneFloor: latestIdx, inclusive: true };
        }
        return { mode: 'normal', baseFloor: null, pruneFloor: null, inclusive: false };
      };

      const plan = detectTailPlan();
      const contBaseFloor = isTailAiContinue ? (contAi > 0 ? (contAi - 1) : -1) : null;
      if (isSwipe || isRegen) {
        pendingTailRollback = { token: myToken, mode: plan.mode, pruneFloor: plan.pruneFloor, ts: Date.now() };
        syncChatStatMemoryFast(plan.baseFloor);
        dispatchPruneGhost(plan.pruneFloor, plan.inclusive);
      } else if (isTailAiContinue) {
        pendingTailRollback = null;
        // Continue 续写末位 AI 楼时将注入账本临时回退至续写前状态，防止截断半成品指令导致模型双扣
        syncChatStatMemoryFast(contBaseFloor);
      } else {
        pendingTailRollback = null;
        syncChatStatMemoryFast();
      }
      return enqueueEngineTask(async () => {
        if (!isSessionAlive(myToken)) return;
        await ensureInitData(false, myToken);
        if (!isSessionAlive(myToken)) return;
        if (isSwipe || isRegen) {
          if (plan.mode === 'init') {
            const freshInit = await loadInitVar(true);
            if (freshInit && isSessionAlive(myToken)) await syncLatestStatToChatVar(sanitizeData(deepClone(freshInit)), null, myToken);
            if (isSessionAlive(myToken)) dispatchPruneGhost(0, true);
          } else {
            await syncLatestStatToChatVar(null, plan.baseFloor, myToken);
            if (isSessionAlive(myToken)) dispatchPruneGhost(plan.pruneFloor, plan.inclusive);
          }
          if (CONFIG.autoWorldbookSync && isSessionAlive(myToken)) {
            await dispatchWbSync(false, true);
          }
        } else if (isTailAiContinue) {
          if (contAi === 0) {
            const freshInit = await loadInitVar(false, true);
            if (freshInit && isSessionAlive(myToken)) {
              await syncLatestStatToChatVar(sanitizeData(deepClone(freshInit)), null, myToken);
            }
          } else {
            await syncLatestStatToChatVar(null, contAi - 1, myToken);
          }
        } else {
          await syncLatestStatToChatVar(null, null, myToken);
          if (CONFIG.autoWorldbookSync && isSessionAlive(myToken)) {
            await dispatchWbSync(false, true);
          }
        }
      });
    });
    const scheduleTailRollbackRecovery = () => {
      if (!isOwner()) return;
      if (pendingContinueFloor) {
        const contSnap = pendingContinueFloor;
        const contTok = contSnap.token;
        clearTimeout(continueRecoverTimer);
        continueRecoverTimer = setTimeout(() => {
          continueRecoverTimer = null;
          if (!isSessionAlive(contTok) || pendingContinueFloor !== contSnap) return;
          pendingContinueFloor = null;
          enqueueEngineTask(async () => {
            if (!isSessionAlive(contTok)) return;
            try {
              const msgs = await getChatMessages(contSnap.floorId);
              if (!isSessionAlive(contTok)) return;
              const rawMsg = msgs?.[0]?.message || '';
              if (!rawMsg) return;
              const vars = await getVariables({ type: 'message', message_id: contSnap.floorId }).catch(() => null);
              if (!isSessionAlive(contTok)) return;
              const unchanged = isPlainObj(vars?.stat_data)
                && typeof vars.__mvu_src_sig === 'string' && computeUpdateScriptSig(rawMsg) === vars.__mvu_src_sig
                && typeof vars.__mvu_time_sig === 'string' && computeTimeTagSig(rawMsg) === vars.__mvu_time_sig
                && typeof vars.__mvu_char_sig === 'string' && computeCharCardsSig(rawMsg) === vars.__mvu_char_sig;
              if (!unchanged) {
                await processMessageCore(contSnap.floorId, true, true, false, contTok);
              } else if (contSnap.rolledBack && isPlainObj(vars?.stat_data)) {
                // Continue 被取消或仅追加纯正文未改动标签：恢复末楼原账本至 mvu_stat_json
                syncChatStatMemoryFast(null, vars.stat_data);
                await syncLatestStatToChatVar(vars.stat_data, null, contTok);
              }
            } catch (_) {}
          });
        }, 450);
      }
      if (!pendingTailRollback) return;
      const snap = pendingTailRollback;
      const myToken = snap.token;
      clearTimeout(tailRecoverTimer);
      // 延迟 450ms 防移动端慢写盘导致 STOPPED/ENDED 与 MESSAGE_RECEIVED 竞态：若未收到新楼，再自动回补末楼状态与图志
      tailRecoverTimer = setTimeout(() => {
        tailRecoverTimer = null;
        if (!isSessionAlive(myToken) || pendingTailRollback !== snap) return;
        pendingTailRollback = null;
        enqueueEngineTask(async () => {
          if (!isSessionAlive(myToken)) return;
          const latestAi = await getLatestAiFloorId();
          if (!isSessionAlive(myToken) || latestAi < 0) return;
          const vars = await getVariables({ type: 'message', message_id: latestAi }).catch(() => null);
          if (!isSessionAlive(myToken)) return;
          if (vars && isPlainObj(vars.stat_data)) {
            syncChatStatMemoryFast(null, vars.stat_data);
            await syncLatestStatToChatVar(vars.stat_data, null, myToken);
            let prevFloorLoc = null;
            if (latestAi > 0) {
              const prevFast = await findLatestStatFast(latestAi - 1);
              prevFloorLoc = String(prevFast?.statData?.['环境']?.['地点'] || '').trim() || null;
            }
            if (!isSessionAlive(myToken)) return;
            dispatchRecordStat(vars.stat_data, latestAi, true, prevFloorLoc, false);
            try {
              const msgs = await getChatMessages(latestAi);
              const rawMsg = msgs?.[0]?.message || '';
              if (rawMsg && isSessionAlive(myToken)) {
                const charCards = extractCharCards(rawMsg);
                if (charCards.length > 0) await dispatchSaveCharCards(charCards, latestAi, true);
                const loreEvents = extractLoreEventsFromMessage(rawMsg);
                if (loreEvents.length > 0) {
                  const curTime = String(vars.stat_data?.['环境']?.['时间'] || '').trim();
                  dispatchLoreEvents(loreEvents, curTime, latestAi);
                }
              }
            } catch (_) {}
            if (CONFIG.autoWorldbookSync && isSessionAlive(myToken)) await dispatchWbSync(false, true);
            if (isSessionAlive(myToken)) {
              broadcastHudUpdate(latestAi);
              updateFabBadge();
              dispatchFloorSettled(latestAi, vars.stat_data);
            }
          } else {
            await syncLatestStatToChatVar(null, latestAi, myToken);
            if (isSessionAlive(myToken)) {
              broadcastHudUpdate(null);
              updateFabBadge();
            }
          }
        });
      }, 450);
    };
    if (tavern_events.GENERATION_STOPPED) bindTavernEvent(tavern_events.GENERATION_STOPPED, scheduleTailRollbackRecovery);
    if (tavern_events.GENERATION_ENDED) bindTavernEvent(tavern_events.GENERATION_ENDED, scheduleTailRollbackRecovery);
    bindTavernEvent(tavern_events.MESSAGE_RECEIVED, (msgId) => {
      if (!isOwner()) return;
      clearTimeout(tailRecoverTimer);
      tailRecoverTimer = null;
      pendingTailRollback = null;
      clearTimeout(continueRecoverTimer);
      continueRecoverTimer = null;
      pendingContinueFloor = null;
      processMessage(msgId, true, true);
    });
    bindTavernEvent(tavern_events.MESSAGE_EDITED, (msgId) => {
      if (!isOwner()) return;
      const myToken = chatSessionToken;
      enqueueEngineTask(async () => {
        if (!isSessionAlive(myToken)) return;
        try {
          const msgs = await getChatMessages(msgId);
          if (!isSessionAlive(myToken)) return;
          const msgObj = msgs?.[0];
          if (!msgObj || msgObj.role === 'user') return;
          const vars = await getVariables({ type: 'message', message_id: msgId });
          if (!isSessionAlive(myToken)) return;
          if (isPlainObj(vars?.stat_data) && typeof vars.__mvu_src_sig === 'string') {
            if (computeUpdateScriptSig(msgObj.message) === vars.__mvu_src_sig) {
              const curTimeSig = computeTimeTagSig(msgObj.message);
              const curCharSig = computeCharCardsSig(msgObj.message);
              if (
                typeof vars.__mvu_time_sig === 'string' && curTimeSig === vars.__mvu_time_sig &&
                typeof vars.__mvu_char_sig === 'string' && curCharSig === vars.__mvu_char_sig
              ) return;
            }
          }
        } catch (_) {}
        if (!isSessionAlive(myToken)) return;
        const actualLatestAi = await getLatestAiFloorId();
        if (!isSessionAlive(myToken)) return;
        const hasFollowing = actualLatestAi > msgId;
        dispatchPruneGhost(msgId, true);
        const stepOut = { statData: null };
        const ok = await processMessageCore(msgId, false, false, hasFollowing, myToken, null, stepOut);
        if (ok && isSessionAlive(myToken)) {
          const cascaded = hasFollowing ? await recalcSubsequentAiFloors(msgId, myToken, stepOut.statData) : 0;
          if (hasFollowing && cascaded === 0 && isSessionAlive(myToken)) {
            if (isPlainObj(stepOut.statData)) syncChatStatMemoryFast(null, stepOut.statData);
            await syncLatestStatToChatVar(stepOut.statData, null, myToken);
            if (CONFIG.autoWorldbookSync && isSessionAlive(myToken)) await dispatchWbSync(false, true);
            broadcastHudUpdate(msgId);
            updateFabBadge();
          }
          if (cascaded > 0 && isSessionAlive(myToken)) notify('info', `已修改第 ${msgId} 楼，并自动顺延重算后续 ${cascaded} 楼状态`);
        }
      });
    });
    bindTavernEvent(tavern_events.MESSAGE_SWIPED, (msgId) => {
      if (!isOwner()) return;
      clearTimeout(tailRecoverTimer);
      tailRecoverTimer = null;
      pendingTailRollback = null;
      clearTimeout(continueRecoverTimer);
      continueRecoverTimer = null;
      pendingContinueFloor = null;
      const myToken = chatSessionToken;
      enqueueEngineTask(async () => {
        if (!isSessionAlive(myToken)) return;
        const actualLatestAi = await getLatestAiFloorId();
        if (!isSessionAlive(myToken)) return;
        const isFrontier = actualLatestAi < 0 || msgId >= actualLatestAi;
        const hasFollowing = !isFrontier && actualLatestAi > msgId;
        try {
          const vars = await getVariables({ type: 'message', message_id: msgId });
          if (!isSessionAlive(myToken)) return;
          if (vars && isPlainObj(vars.stat_data)) {
            // 校验上游状态指纹：若前楼曾被手动编辑或改分支，拒绝复用脏 Swipe 缓存，转入重算
            let parentMatched = true;
            let prevFloorLoc = null;
            if (msgId > 0) {
              const prevFast = await findLatestStatFast(msgId - 1);
              if (!isSessionAlive(myToken)) return;
              prevFloorLoc = String(prevFast?.statData?.['环境']?.['地点'] || '').trim() || null;
              if (typeof vars.__mvu_parent_sig === 'string' && prevFast?.statData) {
                parentMatched = computeStatSig(prevFast.statData) === vars.__mvu_parent_sig;
              }
            }
            if (parentMatched) {
              dispatchPruneGhost(msgId, true);
              if (isFrontier) {
                syncChatStatMemoryFast(null, vars.stat_data);
                await syncLatestStatToChatVar(vars.stat_data, null, myToken);
              }
              if (!isSessionAlive(myToken)) return;
              dispatchRecordStat(vars.stat_data, msgId, isFrontier, prevFloorLoc, hasFollowing);
              try {
                const msgs = await getChatMessages(msgId);
                const rawMsg = msgs?.[0]?.message || '';
                if (rawMsg && isSessionAlive(myToken)) {
                  const charCards = extractCharCards(rawMsg);
                  if (charCards.length > 0) await dispatchSaveCharCards(charCards, msgId, true);
                  const loreEvents = extractLoreEventsFromMessage(rawMsg);
                  if (loreEvents.length > 0) {
                    const curTime = String(vars.stat_data?.['环境']?.['时间'] || '').trim();
                    dispatchLoreEvents(loreEvents, curTime, msgId);
                  }
                }
              } catch (_) {}
              if (!isSessionAlive(myToken)) return;
              if (hasFollowing) {
                const cascaded = await recalcSubsequentAiFloors(msgId, myToken, vars.stat_data);
                if (cascaded === 0 && isSessionAlive(myToken)) {
                  syncChatStatMemoryFast(null, vars.stat_data);
                  await syncLatestStatToChatVar(vars.stat_data, null, myToken);
                  if (CONFIG.autoWorldbookSync && isSessionAlive(myToken)) await dispatchWbSync(false, true);
                  broadcastHudUpdate(msgId);
                  updateFabBadge();
                }
              } else {
                if (CONFIG.autoWorldbookSync && isSessionAlive(myToken)) await dispatchWbSync(false, true);
                if (isSessionAlive(myToken)) {
                  broadcastHudUpdate(msgId);
                  updateFabBadge();
                  dispatchFloorSettled(msgId, vars.stat_data);
                }
              }
              return;
            }
          }
        } catch (_) {}
        if (!isSessionAlive(myToken)) return;
        dispatchPruneGhost(msgId, true);
        const stepOut = { statData: null };
        const ok = await processMessageCore(msgId, false, false, hasFollowing, myToken, null, stepOut);
        if (ok && hasFollowing && isSessionAlive(myToken)) {
          const cascaded = await recalcSubsequentAiFloors(msgId, myToken, stepOut.statData);
          if (cascaded === 0 && isSessionAlive(myToken)) {
            if (isPlainObj(stepOut.statData)) syncChatStatMemoryFast(null, stepOut.statData);
            await syncLatestStatToChatVar(stepOut.statData, null, myToken);
            if (CONFIG.autoWorldbookSync && isSessionAlive(myToken)) await dispatchWbSync(false, true);
            broadcastHudUpdate(msgId);
            updateFabBadge();
          }
        }
      });
    });
    if (tavern_events.MESSAGE_DELETED) {
      bindTavernEvent(tavern_events.MESSAGE_DELETED, () => {
        if (!isOwner()) return;
        lastDeletedTs = Date.now();
        // 非 MVU 纯叙事卡直接早退，杜绝百层异步遍历卡顿
        if (initVarMissingForChat && !lastInitVarSource) return;
        const myToken = chatSessionToken;
        enqueueEngineTask(async () => {
          if (!isSessionAlive(myToken)) return;
          const latest = await getLatestFloorId();
          if (!isSessionAlive(myToken)) return;
          if (latest < 0) {
            dispatchPruneGhost(0, true);
            if (CONFIG.autoWorldbookSync) await dispatchWbSync(false, true);
            broadcastHudUpdate(null);
            updateFabBadge();
            return;
          }

          // C-1: 检测删除中间楼层并锚定最后完好 AI 楼；防止跳过用户楼导致被删 AI 楼的地标/角色成永久幽灵
          let firstShiftedFloor = -1;
          let firstShiftOldFloor = -1;
          let shiftDelta = 0;
          let realignedPrunedCount = 0;
          let lastIntactAiFloor = 0;
          const ctx = getSTContext();
          const realignRangeFloorIds = async (fromIdx) => {
            let aligned = 0;
            for (let j = fromIdx; j <= latest; j++) {
              if (!isSessionAlive(myToken)) return aligned;
              if (ctx && Array.isArray(ctx.chat) && ctx.chat[j]?.is_user) continue;
              const fv = readFloorVarsSync(j);
              const v = fv || await getVariables({ type: 'message', message_id: j }).catch(() => null);
              if (!isSessionAlive(myToken)) return aligned;
              if (v && typeof v.__mvu_floor_id === 'number' && v.__mvu_floor_id !== j) {
                await replaceVariables({ ...v, __mvu_floor_id: j }, { type: 'message', message_id: j }).catch(() => {});
                aligned++;
              }
            }
            return aligned;
          };

          // C-E: 尾删 O(1) 短路——仅检验最新 AI 楼编号未前移即确认无中间删楼，免除百层长局全量遍历
          const tailAi = await getLatestAiFloorId();
          if (!isSessionAlive(myToken)) return;
          let skipShiftScan = tailAi <= 0;
          let tailV = null;
          if (!skipShiftScan) {
            tailV = readFloorVarsSync(tailAi) || await getVariables({ type: 'message', message_id: tailAi }).catch(() => null);
            if (!isSessionAlive(myToken)) return;
            if (tailV && typeof tailV.__mvu_floor_id === 'number' && tailV.__mvu_floor_id === tailAi) {
              skipShiftScan = true;
            }
          }

          for (let i = 1; !skipShiftScan && i <= latest; i++) {
            if (!isSessionAlive(myToken)) return;
            if (ctx && Array.isArray(ctx.chat) && ctx.chat[i]?.is_user) continue;
            const fastV = readFloorVarsSync(i);
            const vars = fastV || await getVariables({ type: 'message', message_id: i }).catch(() => null);
            if (!isSessionAlive(myToken)) return;
            if (vars && typeof vars.__mvu_floor_id === 'number') {
              if (vars.__mvu_floor_id === i) {
                if (firstShiftOldFloor < 0) lastIntactAiFloor = i;
                continue;
              }
              if (firstShiftOldFloor < 0 && vars.__mvu_floor_id > i) {
                firstShiftOldFloor = vars.__mvu_floor_id;
                shiftDelta = vars.__mvu_floor_id - i;
              }
              if (vars.__mvu_pruned) {
                await replaceVariables({ ...vars, __mvu_floor_id: i }, { type: 'message', message_id: i }).catch(() => {});
                realignedPrunedCount++;
                continue;
              }
              firstShiftedFloor = i;
              break;
            } else if (firstShiftOldFloor < 0 && (isPlainObj(vars?.stat_data) || vars?.__mvu_pruned)) {
              lastIntactAiFloor = i;
            }
          }

          if (!isSessionAlive(myToken)) return;
          if (firstShiftedFloor >= 1) {
            const preCheck = await findLatestStatFast(firstShiftedFloor - 1);
            if (!isSessionAlive(myToken)) return;
            if (preCheck?.prunedHit) {
              // 前驱已被旧层清理：不可跨清理区重算历史，原地对齐剩余楼层编号并同步通知图志按精确删除区间平移
              const alignedActive = await realignRangeFloorIds(firstShiftedFloor);
              if (!isSessionAlive(myToken)) return;
              if (firstShiftOldFloor >= 1 && shiftDelta > 0) {
                lastPrunedFloor = Math.max(0, lastPrunedFloor - shiftDelta);
                const delStartFloor = Math.min(firstShiftOldFloor - shiftDelta, lastIntactAiFloor + 1);
                dispatchFloorShifted(firstShiftOldFloor, shiftDelta, delStartFloor);
              }
              if (realignedPrunedCount > 0 || alignedActive > 0) {
                notify('warn', `检测到删除已清理的早期楼层，已自动对齐后续楼层编号与地图坐标（已清理区无法重算历史）`);
              }
            } else {
              const actualLatestAi = await getLatestAiFloorId();
              if (!isSessionAlive(myToken)) return;
              const hasFollowing = actualLatestAi > firstShiftedFloor;
              // 清理最后完好 AI 楼之后的全部旧图志与角色卡（覆盖已被删掉的中间 AI 楼）
              dispatchPruneGhost(lastIntactAiFloor, false);
              const stepOut = { statData: null };
              const ok = await processMessageCore(firstShiftedFloor, false, false, hasFollowing, myToken, null, stepOut);
              let cascaded = 0;
              if (ok && hasFollowing && isSessionAlive(myToken)) {
                cascaded = await recalcSubsequentAiFloors(firstShiftedFloor, myToken, stepOut.statData);
              } else if (!ok && isSessionAlive(myToken)) {
                await realignRangeFloorIds(firstShiftedFloor);
              }
              if ((!ok || !hasFollowing || cascaded === 0) && isSessionAlive(myToken)) {
                if (ok && isPlainObj(stepOut.statData)) syncChatStatMemoryFast(null, stepOut.statData);
                await syncLatestStatToChatVar(ok ? stepOut.statData : null, null, myToken);
                if (CONFIG.autoWorldbookSync && isSessionAlive(myToken)) await dispatchWbSync(false, true);
                broadcastHudUpdate(null);
                updateFabBadge();
              }
              if (ok && isSessionAlive(myToken)) {
                notify('info', `检测到删除中间楼层，已自动顺延重算第 ${firstShiftedFloor} 楼及后续 ${cascaded} 楼状态`);
              }
              return;
            }
          } else if (realignedPrunedCount > 0 && firstShiftOldFloor >= 1 && shiftDelta > 0) {
            lastPrunedFloor = Math.max(0, lastPrunedFloor - shiftDelta);
            const delStartFloor = Math.min(firstShiftOldFloor - shiftDelta, lastIntactAiFloor + 1);
            dispatchFloorShifted(firstShiftOldFloor, shiftDelta, delStartFloor);
          }

          dispatchPruneGhost(Math.max(0, tailAi), tailAi < 0);
          let tailStat = isPlainObj(tailV?.stat_data) ? tailV.stat_data : null;
          let tailStatFloor = tailStat ? tailAi : -1;
          if (!tailStat && tailAi >= 0) {
            const tailFast = await findLatestStatFast(tailAi);
            if (!isSessionAlive(myToken)) return;
            if (isPlainObj(tailFast?.statData)) {
              tailStat = tailFast.statData;
              tailStatFloor = tailFast.floorId;
            }
          }
          if (tailStatFloor >= 0 && isPlainObj(tailStat)) {
            let prevLoc = null;
            if (tailStatFloor > 0) {
              const prevFast = await findLatestStatFast(tailStatFloor - 1);
              if (!isSessionAlive(myToken)) return;
              prevLoc = String(prevFast?.statData?.['环境']?.['地点'] || '').trim() || null;
            }
            dispatchRecordStat(tailStat, tailStatFloor, true, prevLoc, false);
            syncChatStatMemoryFast(null, tailStat);
          }
          await syncLatestStatToChatVar(tailStat, null, myToken);
          if (CONFIG.autoWorldbookSync && isSessionAlive(myToken)) {
            await dispatchWbSync(false, true);
          }
          if (isSessionAlive(myToken)) {
            broadcastHudUpdate(null);
            updateFabBadge();
          }
        });
      });
    }
  }

  /* ==================== 6. 单源 ViewModel & 外部总线 (__MVU_CORE__) ==================== */

  function detectAtmosphereCore(timeStr, inWar) {
    if (inWar) return { id: 'war', icon: '⚔', label: 'COMBAT ALERT' };
    const t = String(timeStr || '');
    const hm = t.match(/(\d{1,2})\s*[:：]\s*\d{2}/);
    const hour = hm ? Number(hm[1]) : -1;
    if (/夜|凌晨|午夜|深夜|子时|亥时|丑时/.test(t) || (hour >= 20 || (hour >= 0 && hour < 5))) {
      return { id: 'night', icon: '☾', label: 'NIGHTFALL' };
    }
    if (/黄昏|傍晚|夕阳|日落|暮|酉时/.test(t) || (hour >= 17 && hour < 20)) {
      return { id: 'dusk', icon: '🌇', label: 'TWILIGHT' };
    }
    return { id: 'day', icon: '☀', label: 'CLEAR' };
  }

  function buildViewModel(statData, turnDelta = null) {
    if (!isPlainObj(statData)) return null;
    const env = isPlainObj(statData['环境']) ? statData['环境'] : (isPlainObj(statData['世界']) ? statData['世界'] : {});
    const time = String(env['时间'] || '');
    const loc = String(env['地点'] || '');
    const locSummary = String(env['地点简记'] || env['场景简记'] || '');
    const objective = String(env['当前目标'] || '');
    const roots = Object.keys(statData).filter(k => isPlainObj(statData[k]));

    return {
      raw: statData,
      roots,
      atmosphere: detectAtmosphereCore(time, false),
      time,
      loc,
      locSummary,
      objective,
      turnDelta: isPlainObj(turnDelta) ? deepClone(turnDelta) : null
    };
  }

  hostWin.__MVU_CORE__ = {
    version: ENGINE_VER,
    getRulesetStatus(forceRefresh = false) {
      return (forceRefresh || !lastRulesetScan) ? scanRulesetWbReadOnly() : Promise.resolve(lastRulesetScan);
    },
    getDiagnosticReport() {
      return buildDiagnosticReport();
    },
    exportSuiteConfig(opts = {}) {
      return exportSuiteConfigBundle(opts);
    },
    importSuiteConfig(rawJsonText) {
      return importSuiteConfigBundle(rawJsonText);
    },
    registerBackupKey(storageKey, spec = {}) {
      const k = String(storageKey || '').trim();
      if (!k || FORBIDDEN_KEYS.has(k)) return () => {};
      const entry = {
        key: k,
        label: String(spec?.label || k),
        sanitizeExport: typeof spec?.sanitizeExport === 'function' ? spec.sanitizeExport : null,
        beforeImport: typeof spec?.beforeImport === 'function' ? spec.beforeImport : null,
        onImport: typeof spec?.onImport === 'function' ? spec.onImport : null
      };
      customBackupKeys.set(k, entry);
      return () => {
        if (customBackupKeys.get(k) === entry) customBackupKeys.delete(k);
      };
    },
    resetChatSession(opts = {}) {
      return resetChatSession(opts);
    },
    patchChatVars(patchObj) {
      if (!isPlainObj(patchObj)) return Promise.resolve();
      return patchChatVars(patchObj);
    },
    async getStat(floorId = null) {
      if (floorId !== null && floorId !== undefined && Number(floorId) >= 0) {
        const fastVars = readFloorVarsSync(Number(floorId));
        if (fastVars && isPlainObj(fastVars.stat_data)) return deepClone(fastVars.stat_data);
        try {
          const v = await getVariables({ type: 'message', message_id: Number(floorId) });
          return (v && isPlainObj(v.stat_data)) ? deepClone(v.stat_data) : null;
        } catch (_) { return null; }
      }
      const fast = await findLatestStatFast();
      return fast.statData ? deepClone(fast.statData) : null;
    },
    async getTurnDelta(floorId) {
      const fid = Number(floorId);
      if (!Number.isInteger(fid) || fid < 0) return null;
      const fastVars = readFloorVarsSync(fid);
      if (fastVars) return isPlainObj(fastVars.__mvu_turn_delta) ? deepClone(fastVars.__mvu_turn_delta) : null;
      try {
        const v = await getVariables({ type: 'message', message_id: fid });
        return (v && isPlainObj(v.__mvu_turn_delta)) ? deepClone(v.__mvu_turn_delta) : null;
      } catch (_) { return null; }
    },
    async getViewModel(floorId = null) {
      let stat = null, delta = null;
      if (floorId !== null && floorId !== undefined && Number(floorId) >= 0) {
        const fid = Number(floorId);
        const fastVars = readFloorVarsSync(fid);
        if (fastVars && isPlainObj(fastVars.stat_data)) {
          stat = deepClone(fastVars.stat_data);
          delta = isPlainObj(fastVars.__mvu_turn_delta) ? deepClone(fastVars.__mvu_turn_delta) : null;
        } else {
          try {
            const v = await getVariables({ type: 'message', message_id: fid });
            if (v && isPlainObj(v.stat_data)) {
              stat = deepClone(v.stat_data);
              delta = isPlainObj(v.__mvu_turn_delta) ? deepClone(v.__mvu_turn_delta) : null;
            }
          } catch (_) { return null; }
        }
      } else {
        const fast = await findLatestStatFast();
        if (fast.statData) {
          stat = deepClone(fast.statData);
          if (fast.floorId >= 0) {
            const fastVars = readFloorVarsSync(fast.floorId);
            if (fastVars && isPlainObj(fastVars.__mvu_turn_delta)) {
              delta = deepClone(fastVars.__mvu_turn_delta);
            } else {
              try {
                const v = await getVariables({ type: 'message', message_id: fast.floorId });
                if (v && isPlainObj(v.__mvu_turn_delta)) delta = deepClone(v.__mvu_turn_delta);
              } catch (_) {}
            }
          }
        }
      }
      return buildViewModel(stat, delta);
    },
    getRosterNames() {
      if (typeof customRosterProvider?.getRosterNames === 'function') return customRosterProvider.getRosterNames();
      return hostWin.__MVU_MAP_ATLAS__?.getRosterNames ? hostWin.__MVU_MAP_ATLAS__.getRosterNames() : [];
    },
    async saveChar(rawText, options = {}) {
      const saveFn = typeof customRosterProvider?.saveChar === 'function'
        ? customRosterProvider.saveChar
        : hostWin.__MVU_MAP_ATLAS__?.saveChar;
      if (typeof saveFn === 'function') {
        const res = await saveFn(rawText, { manual: true, ...options });
        emitCoreEvent('roster_changed', { names: this.getRosterNames(), ts: Date.now() });
        return res;
      }
      return { name: '角色', synced: false };
    },
    openTerminal(mode = 'editor') {
      if (mode === 'back') {
        openModal(normalizeMainMode(uiState.mainMode));
        return;
      }
      const act = customTerminalActions.get(String(mode || ''));
      if (act && typeof act.onClick === 'function') {
        act.onClick({ close: () => { uiState.open = false; backdropEl?.classList.remove('open'); }, notify, openModal });
      } else if ((mode === 'atlas' || mode === 'roster') && hostWin.__MVU_MAP_ATLAS__?.openModal) {
        hostWin.__MVU_MAP_ATLAS__.openModal(mode);
      } else {
        openModal(normalizeMainMode(mode));
      }
    },
    registerTerminalAction(id, cfgOrLabel, fn = null, opts = {}) {
      const aid = String(id || '').trim();
      if (!aid) return () => {};
      const cfg = isPlainObj(cfgOrLabel)
        ? { id: aid, slot: 'ops', order: 50, btnClass: '', keepOpen: false, ...cfgOrLabel }
        : { id: aid, label: String(cfgOrLabel || aid), onClick: fn, slot: 'ops', order: 50, btnClass: '', keepOpen: false, ...(isPlainObj(opts) ? opts : {}) };
      if (!cfg.label || typeof cfg.onClick !== 'function') return () => {};
      cfg.slot = cfg.slot === 'rail' ? 'rail' : 'ops';
      customTerminalActions.set(aid, cfg);
      if (uiState.open) renderModal();
      return () => {
        if (customTerminalActions.get(aid) === cfg) {
          customTerminalActions.delete(aid);
          if (uiState.open) renderModal();
        }
      };
    },
    registerRosterProvider(provider) {
      if (!isPlainObj(provider)) return () => {};
      customRosterProvider = provider;
      return () => { if (customRosterProvider === provider) customRosterProvider = null; };
    },
    emit(evt, payload) { emitCoreEvent(evt, payload); },
    registerCommand(name, fn) {
      const cmd = String(name || '').trim();
      if (!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(cmd) || ALLOWED_METHODS.has(cmd) || typeof fn !== 'function') {
        console.warn('[SimpleMVU7.8.44-Core] registerCommand 拒绝非法或保留指令名:', name);
        return () => {};
      }
      customCommands.set(cmd, fn);
      return () => customCommands.delete(cmd);
    },
    registerSanitizer(id, fn) {
      const sid = String(id || '').trim();
      if (!sid || typeof fn !== 'function') return () => {};
      customSanitizers.set(sid, fn);
      return () => customSanitizers.delete(sid);
    },
    getAllowedMethods() {
      return [...ALLOWED_METHODS, ...customCommands.keys()];
    },
    validateUpdateScript(scriptText) {
      const res = parseUpdateCalls(scriptText, { strict: true });
      if (res.error || res.skippedCount > 0) {
        return { ok: false, reason: res.error || '包含无法解析的语法片段', callCount: res.calls.length };
      }
      return { ok: true, callCount: res.calls.length };
    },
    processBatchFloor(floorId) {
      const fid = Math.floor(Number(floorId));
      if (!Number.isInteger(fid) || fid < 0) return Promise.resolve(false);
      const myToken = chatSessionToken;
      return enqueueEngineTask(async () => {
        if (!isSessionAlive(myToken)) return false;
        // P1: 批次首次触及最小起始楼层时先清理该楼及之后的图志/角色志幽灵，防区间重编后旧地标与旧经历残留
        if (batchPrunedFrom < 0 || fid < batchPrunedFrom) {
          dispatchPruneGhost(fid, true);
          batchPrunedFrom = fid;
        }
        const ok = await processMessageCore(fid, false, false, true, myToken);
        if (ok && isSessionAlive(myToken)) {
          batchMinFloor = batchMinFloor < 0 ? fid : Math.min(batchMinFloor, fid);
          batchLastFloor = Math.max(batchLastFloor, fid);
          batchProcessedFloors.add(fid);
        }
        return ok;
      });
    },
    finalizeBatchSync() {
      const myToken = chatSessionToken;
      return enqueueEngineTask(async () => {
        if (!isSessionAlive(myToken)) return false;
        const minTouched = batchMinFloor;
        const lastTouched = batchLastFloor;
        const prunedFrom = batchPrunedFrom;
        const processedSet = new Set(batchProcessedFloors);
        batchMinFloor = -1;
        batchLastFloor = -1;
        batchPrunedFrom = -1;
        batchProcessedFloors.clear();
        const effectiveMin = (minTouched >= 0 && prunedFrom >= 0)
          ? Math.min(minTouched, prunedFrom)
          : (minTouched >= 0 ? minTouched : prunedFrom);
        if (effectiveMin < 0) return false;
        const latestAi = await getLatestAiFloorId();
        if (!isSessionAlive(myToken)) return false;
        let firstUncoveredAi = -1;
        const ctx = getSTContext();
        if (ctx && Array.isArray(ctx.chat)) {
          for (let i = Math.max(1, effectiveMin); i <= latestAi; i++) {
            if (ctx.chat[i]?.is_user) continue;
            if (!processedSet.has(i)) { firstUncoveredAi = i; break; }
          }
        } else if (minTouched < 0 && prunedFrom >= 0 && latestAi >= prunedFrom) {
          firstUncoveredAi = prunedFrom;
        } else if (latestAi > lastTouched) {
          firstUncoveredAi = lastTouched + 1;
        }
        if (firstUncoveredAi > 0) {
          const cascaded = await recalcSubsequentAiFloors(firstUncoveredAi - 1, myToken);
          if (cascaded > 0) return true;
        }
        const fast = await findLatestStatFast();
        if (!isSessionAlive(myToken)) return false;
        if (isPlainObj(fast?.statData)) {
          syncChatStatMemoryFast(null, fast.statData);
          await syncLatestStatToChatVar(fast.statData, null, myToken);
        } else {
          syncChatStatMemoryFast();
          await syncLatestStatToChatVar(null, null, myToken);
        }
        if (CONFIG.autoWorldbookSync && isSessionAlive(myToken)) {
          await dispatchWbSync(false, true);
        }
        if (isSessionAlive(myToken)) {
          broadcastHudUpdate(null);
          ensureMountedUI();
          updateFabBadge();
          dispatchFloorSettled(fast?.floorId ?? latestAi, fast?.statData || null);
        }
        return true;
      });
    },
    on(evt, fn) {
      if (!coreListeners.has(evt)) coreListeners.set(evt, new Set());
      coreListeners.get(evt).add(fn);
      return () => coreListeners.get(evt)?.delete(fn);
    }
  };
  try { hostWin.dispatchEvent(new CustomEvent('mvu:core-ready', { detail: { version: ENGINE_VER } })); } catch (_) {}

  setTimeout(() => {
    if (isOwner() && ensureMountedUI()) updateFabBadge();
  }, 600);
  const bootToken = chatSessionToken;
  enqueueEngineTask(async () => {
    if (!isSessionAlive(bootToken)) return;
    await ensureInitData(false, bootToken);
    await syncLatestStatToChatVar(null, null, bootToken);
    if (isSessionAlive(bootToken)) updateFabBadge();
  });
})();