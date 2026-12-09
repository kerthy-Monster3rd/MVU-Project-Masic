/* ===== MODULE: 01-bootstrap-and-storage.js ===== */
(function () {
  'use strict';

  const EXT_VER = '7.8.36-atlas';
  const EXT_ID = `mvuatlas7836_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const ATLAS_UI_PREFS_KEY = 'MVU_ATLAS_V1_UI_PREFS';
  const ATLAS_FAB_POS_KEY = 'MVU_ATLAS_V1_FAB_POS';
  const ATLAS_PREFIX = 'SIMPLE_MVU_V5_ATLAS_';
  const ROSTER_PREFIX = 'SIMPLE_MVU_V5_ROSTER_';
  const EXT_ROOT_ID = 'mvu-hd2d-atlas-ext-root';

  const hostWin = (() => {
    try { if (window.top && window.top.document) return window.top; } catch (_) {}
    try { if (window.parent && window.parent.document) return window.parent; } catch (_) {}
    return window;
  })();
  const hostDoc = hostWin.document;

  try {
    if (typeof hostWin.__MVU_MAP_ATLAS_CLEANUP__ === 'function') hostWin.__MVU_MAP_ATLAS_CLEANUP__();
    hostDoc.getElementById(EXT_ROOT_ID)?.remove();
  } catch (_) {}
  hostWin.__MVU_MAP_ATLAS_OWNER__ = EXT_ID;
  const isOwner = () => hostWin.__MVU_MAP_ATLAS_OWNER__ === EXT_ID;

  const isPlainObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  function shortHash(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36).padStart(6, '0').slice(0, 6);
  }
  function loadAtlasUiPrefs() {
    try {
      const raw = hostWin.localStorage.getItem(ATLAS_UI_PREFS_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return { showFloatingDock: false, ...(isPlainObj(parsed) ? parsed : {}) };
    } catch (_) { return { showFloatingDock: false }; }
  }
  function saveAtlasUiPrefs(obj) {
    try { hostWin.localStorage.setItem(ATLAS_UI_PREFS_KEY, JSON.stringify(obj)); } catch (_) {}
  }
  const atlasUiPrefs = loadAtlasUiPrefs();
  let lastConfigImportTs = 0;
  function reloadAtlasUiPrefsFromStorage(importTs = 0) {
    if (importTs && importTs === lastConfigImportTs) return;
    if (importTs) lastConfigImportTs = importTs;
    const fresh = loadAtlasUiPrefs();
    for (const k of Object.keys(atlasUiPrefs)) delete atlasUiPrefs[k];
    Object.assign(atlasUiPrefs, fresh);
    if (atlasUiPrefs.showFloatingDock) ensureAtlasHostMounted();
    syncAtlasDockVisibility();
    if (extOpen && extMode === 'atlas') openModal('atlas');
  }

  function showAtlasToast(level, msg) {
    if (!extShadow) return false;
    let stack = extShadow.querySelector('.mvu-atlas-toast-stack');
    if (!stack) {
      stack = hostDoc.createElement('div');
      stack.className = 'mvu-atlas-toast-stack';
      extShadow.appendChild(stack);
    }
    const safeLevel = ['success', 'warn', 'error', 'info'].includes(level) ? level : 'info';
    const icon = safeLevel === 'success' ? '✓' : (safeLevel === 'error' ? '✕' : (safeLevel === 'warn' ? '⚠' : '◈'));
    const item = hostDoc.createElement('div');
    item.className = `mvu-atlas-toast mvu-atlas-toast-${safeLevel}`;
    item.textContent = `${icon} ${msg}`;
    item.addEventListener('click', () => item.remove());
    stack.appendChild(item);
    while (stack.children.length > 3) stack.firstChild.remove();
    setTimeout(() => {
      if (!item.isConnected) return;
      item.classList.add('out');
      setTimeout(() => item.remove(), 180);
    }, safeLevel === 'error' ? 3600 : 2400);
    return true;
  }

  function notify(level, msg) {
    console.log(`[MVU-Map ${level}]`, msg);
    if (extOpen && showAtlasToast(level, msg)) return;
    const t = typeof toastr !== 'undefined' ? toastr : hostWin.toastr;
    if (t && typeof t[level] === 'function') { t[level](`地图与角色志: ${msg}`); return; }
    showAtlasToast(level, msg);
  }
  function getSTContext() {
    try { if (typeof SillyTavern !== 'undefined' && typeof SillyTavern.getContext === 'function') return SillyTavern.getContext(); } catch (_) {}
    try { if (typeof hostWin.SillyTavern?.getContext === 'function') return hostWin.SillyTavern.getContext(); } catch (_) {}
    return null;
  }
  function getChatScopeKey() {
    const ctx = getSTContext();
    if (ctx?.chatId) {
      const rawId = String(ctx.chatId);
      const clean = rawId.replace(/[^a-zA-Z0-9_\-\u4e00-\u9fa5]/g, '_');
      return clean.length > 56 ? `${clean.slice(0, 56)}_${shortHash(rawId)}` : clean;
    }
    if (ctx) {
      const cid = ctx.characterId ?? ctx.groupId ?? 'char';
      const firstTs = ctx.chat?.[0]?.send_date || '0';
      return `${cid}_${String(firstTs).replace(/[^a-zA-Z0-9]/g, '').slice(0, 24)}`;
    }
    return 'default_chat';
  }
  async function getLatestFloorId() {
    try { if (typeof getLastMessageId === 'function') { const id = await Promise.resolve(getLastMessageId()); if (typeof id === 'number' && id >= 0) return id; } } catch (_) {}
    const ctx = getSTContext();
    return Array.isArray(ctx?.chat) && ctx.chat.length > 0 ? ctx.chat.length - 1 : -1;
  }
  function parseKeyMeta(key) {
    const raw = String(key || '').trim();
    const qualMatch = raw.match(/^(?:【([^】]+)】|\[([^\]]+)\])\s*/);
    const quality = qualMatch ? (qualMatch[1] || qualMatch[2] || '').trim() : '';
    const withoutQual = qualMatch ? raw.slice(qualMatch[0].length) : raw;
    const core = withoutQual.replace(/(?:\s*(?:[（(][^）)]*[）)]|[\[【][^\]】]*[\]】]))+\s*$/g, '').trim();
    return { raw, quality, core: core || withoutQual.trim() };
  }

  let wbSyncChain = Promise.resolve();
  function enqueueWbSync(fn) {
    const next = wbSyncChain.then(fn, fn);
    wbSyncChain = next.catch(() => {});
    return next;
  }

  const GENERIC_CHAR_BLACKLIST = new Set(['守卫','护卫','队长','老板','少年','少女','男子','女子','男人','女人','老人','小孩','黑衣','黑衣人','神秘','神秘人','路人','士兵','商人','店主','冒险者','佣兵','刺客','法师','战士','骑士','卫兵','首领','头目','反派','友方','敌方','中立','平民','未知','同伴','队友','敌人','怪物','目标']);
  const GENERIC_LOC_BLACKLIST = new Set(['森林','树林','大厅','大堂','走廊','通道','广场','房间','卧室','客厅','街道','小巷','地下','地上','入口','出口','大门','据点','营地','废墟','酒馆','旅馆','客栈','港口','码头','山洞','洞穴','基地','站台','车站','二楼','一楼','三楼','屋顶','天台','花园','庭院','荒野','山区','海边','河边','村庄','城镇','城市','遗迹','神殿','教堂','商店','集市','市场','未知','区域','地点','附近','深处','内部','外部','中心','边缘','北侧','南侧','东侧','西侧']);

  const BIOME_META = {
    metro:    { label: '地下/轨道', stroke: '#38f2ff', fill: '#081b24', sym: '地' },
    castle:   { label: '要塞/城邦', stroke: '#f59e0b', fill: '#211608', sym: '城' },
    forest:   { label: '林野/荒原', stroke: '#22c55e', fill: '#0b2113', sym: '林' },
    port:     { label: '港湾/水岸', stroke: '#60a5fa', fill: '#0a1829', sym: '港' },
    ruin:     { label: '遗迹/神殿', stroke: '#c084fc', fill: '#1b1026', sym: '遗' },
    mountain: { label: '山岳/高地', stroke: '#94a3b8', fill: '#141a21', sym: '山' },
    town:     { label: '聚落/街区', stroke: '#00ff66', fill: '#0c1d13', sym: '镇' },
    landmark: { label: '地标',      stroke: '#34d399', fill: '#0c1d13', sym: '◈' }
  };

  const createEmptyAtlas = (scope = '') => ({
    version: 5, ownerScope: scope, currentLoc: '', lastFloorId: -1,
    nodes: {}, edges: [], lastWbBookName: '', lastWbStatus: '未同步', updatedAt: 0
  });
  const createEmptyRoster = (scope = '') => ({
    version: 5, ownerScope: scope, chars: {}, pendingLore: {}, updatedAt: 0
  });

  const CHAT_VAR_ATLAS_KEY = '__mvu_atlas_v7';
  const CHAT_VAR_ROSTER_KEY = '__mvu_roster_v7';

  let atlasState = createEmptyAtlas();
  let rosterState = createEmptyRoster();
  let loadedScopeKey = '';
  const GRID_STEP_X = 145;
  const GRID_STEP_Y = 86;
  let extRoot = null, extShadow = null, extBackdrop = null, extDock = null, extOpen = false, extMode = 'atlas', extOpenedAt = 0;
  let activeDockDragCleanup = null;
  let activeAtlasUI = null;
  const mapView = { camX: 0, camY: 0, zoom: 1.0, rafId: null, selectedLoc: '', hasUserPanned: false };
  const unsubs = [];
  let localSaveTimer = null;
  let localSaveDirty = false;
  let localSaveDirtyScope = '';
  let chatBackupTimer = null;
  let chatBackupChain = Promise.resolve();
  let hydrationReady = false;
  let startedFromEmptyCache = false;
  let pendingChatBackup = false;
  let hydratingScope = '';
  let hydrationPromise = null;
  let quotaWarned = false;
  let wbStructuralDirty = false;
  let lastSyncedPayloadSig = '';
  let lastSyncedBookName = '';
  let branchWarnedBook = '';

  function pruneOldLocalStorageCaches(keepScope) {
    try {
      const entries = [];
      for (let i = 0; i < hostWin.localStorage.length; i++) {
        const k = hostWin.localStorage.key(i);
        if (!k || (!k.startsWith(ATLAS_PREFIX) && !k.startsWith(ROSTER_PREFIX))) continue;
        if (k === ATLAS_PREFIX + keepScope || k === ROSTER_PREFIX + keepScope) continue;
        let ts = 0;
        try {
          const obj = JSON.parse(hostWin.localStorage.getItem(k) || 'null');
          ts = Number(obj?.updatedAt) || 0;
        } catch (_) {}
        entries.push({ key: k, ts });
      }
      entries.sort((a, b) => a.ts - b.ts);
      const removeCount = Math.max(2, Math.ceil(entries.length * 0.35));
      for (let i = 0; i < Math.min(removeCount, entries.length); i++) {
        hostWin.localStorage.removeItem(entries[i].key);
      }
      return entries.length > 0;
    } catch (_) {
      return false;
    }
  }

  function safeLocalSet(key, payloadStr, scope) {
    try {
      hostWin.localStorage.setItem(key, payloadStr);
      return true;
    } catch (_) {
      if (pruneOldLocalStorageCaches(scope)) {
        try {
          hostWin.localStorage.setItem(key, payloadStr);
          return true;
        } catch (_) {}
      }
      if (!quotaWarned) {
        quotaWarned = true;
        notify('warn', '浏览器本地缓存已满，已自动切换为聊天存档变量双保险存储');
      }
      return false;
    }
  }

  function readChatVarsSync() {
    try {
      const ctx = getSTContext();
      return isPlainObj(ctx?.chatMetadata?.variables) ? ctx.chatMetadata.variables : null;
    } catch (_) { return null; }
  }

  function pickNewerState(lsObj, cvObj, validField) {
    const lsOk = isPlainObj(lsObj?.[validField]);
    const cvOk = isPlainObj(cvObj?.[validField]);
    if (lsOk && cvOk) {
      const lsTs = Number(lsObj.updatedAt) || 0;
      const cvTs = Number(cvObj.updatedAt) || 0;
      const lsCnt = Object.keys(lsObj[validField]).length;
      const cvCnt = Object.keys(cvObj[validField]).length;
      if (cvTs > lsTs || (cvTs === lsTs && cvCnt > lsCnt)) return cvObj;
      return lsObj;
    }
    return cvOk ? cvObj : (lsOk ? lsObj : null);
  }

  function compactForChatBackup(atlasSrc, rosterSrc) {
    const trimRevs = (revs) => (Array.isArray(revs) && revs.length > 2) ? [revs[0], revs[revs.length - 1]] : revs;
    const atlasSnap = JSON.parse(JSON.stringify(atlasSrc));
    const rosterSnap = JSON.parse(JSON.stringify(rosterSrc));
    if (isPlainObj(atlasSnap?.nodes)) {
      for (const nd of Object.values(atlasSnap.nodes)) {
        if (Array.isArray(nd?.revisions) && nd.revisions.length > 2) nd.revisions = trimRevs(nd.revisions);
      }
    }
    if (isPlainObj(rosterSnap?.chars)) {
      for (const ch of Object.values(rosterSnap.chars)) {
        if (Array.isArray(ch?.revisions) && ch.revisions.length > 2) ch.revisions = trimRevs(ch.revisions);
      }
    }
    return { atlasSnap, rosterSnap };
  }

  function scheduleChatVarBackup() {
    if (!hydrationReady) {
      pendingChatBackup = true;
      return;
    }
    pendingChatBackup = false;
    clearTimeout(chatBackupTimer);
    const snapScope = loadedScopeKey;
    chatBackupTimer = setTimeout(() => {
      if (!isOwner() || !hydrationReady || getChatScopeKey() !== snapScope || loadedScopeKey !== snapScope) return;
      // A-B: 写入聊天变量双保险时裁剪历史修订至初版+最新版，本机 localStorage 仍保留完整 6 份修订
      const { atlasSnap, rosterSnap } = compactForChatBackup(atlasState, rosterState);
      const corePatch = hostWin.__MVU_CORE__?.patchChatVars;
      if (typeof corePatch === 'function') {
        corePatch({ [CHAT_VAR_ATLAS_KEY]: atlasSnap, [CHAT_VAR_ROSTER_KEY]: rosterSnap });
        return;
      }
      chatBackupChain = chatBackupChain.then(async () => {
        if (!isOwner() || getChatScopeKey() !== snapScope) return;
        try {
          if (typeof updateVariablesWith === 'function') {
            await Promise.resolve(updateVariablesWith((vars) => {
              const next = isPlainObj(vars) ? { ...vars } : {};
              next[CHAT_VAR_ATLAS_KEY] = atlasSnap;
              next[CHAT_VAR_ROSTER_KEY] = rosterSnap;
              return next;
            }, { type: 'chat' }));
          } else if (typeof getVariables === 'function' && typeof replaceVariables === 'function') {
            const chatVars = (await getVariables({ type: 'chat' })) || {};
            await replaceVariables({
              ...chatVars,
              [CHAT_VAR_ATLAS_KEY]: atlasSnap,
              [CHAT_VAR_ROSTER_KEY]: rosterSnap
            }, { type: 'chat' });
          }
        } catch (_) {}
      }).catch(() => {});
    }, 1200);
  }

  function hasFutureFloorData(maxFloor) {
    if (typeof maxFloor !== 'number' || maxFloor < 0) return false;
    if (typeof atlasState.lastFloorId === 'number' && atlasState.lastFloorId > maxFloor) return true;
    for (const n of Object.values(atlasState.nodes || {})) {
      if ((typeof n?.bornFloor === 'number' && n.bornFloor > maxFloor) ||
          (typeof n?.lastFloor === 'number' && n.lastFloor > maxFloor) ||
          (typeof n?.wbLockedFloor === 'number' && n.wbLockedFloor > maxFloor)) return true;
      if (Array.isArray(n?.revisions) && n.revisions.some(r => typeof r?.floorId === 'number' && r.floorId > maxFloor)) return true;
    }
    if (Array.isArray(atlasState.edges) && atlasState.edges.some(e => typeof e?.bornFloor === 'number' && e.bornFloor > maxFloor)) return true;
    for (const ch of Object.values(rosterState.chars || {})) {
      if ((typeof ch?.bornFloor === 'number' && ch.bornFloor > maxFloor) ||
          (typeof ch?.wbLockedFloor === 'number' && ch.wbLockedFloor > maxFloor)) return true;
      if (Array.isArray(ch?.revisions) && ch.revisions.some(r => typeof r?.floorId === 'number' && r.floorId > maxFloor)) return true;
      if (Array.isArray(ch?.chronicle) && ch.chronicle.some(ev => typeof ev?.floorId === 'number' && ev.floorId > maxFloor)) return true;
    }
    if (isPlainObj(rosterState.pendingLore)) {
      for (const list of Object.values(rosterState.pendingLore)) {
        if (Array.isArray(list) && list.some(ev => typeof ev?.floorId === 'number' && ev.floorId > maxFloor)) return true;
      }
    }
    return false;
  }

  function applyLoadedSnapshots(scope, lsAtlas, lsRoster, cvAtlas, cvRoster) {
    const pickedAtlas = pickNewerState(lsAtlas, cvAtlas, 'nodes');
    const pickedRoster = pickNewerState(lsRoster, cvRoster, 'chars');
    const inheritedForeignScope = Boolean(
      (pickedAtlas?.ownerScope && pickedAtlas.ownerScope !== scope) ||
      (pickedRoster?.ownerScope && pickedRoster.ownerScope !== scope)
    );
    atlasState = pickedAtlas
      ? { ...createEmptyAtlas(scope), ...pickedAtlas, ownerScope: scope }
      : createEmptyAtlas(scope);
    rosterState = pickedRoster
      ? {
          ...createEmptyRoster(scope),
          ...pickedRoster,
          pendingLore: isPlainObj(pickedRoster?.pendingLore) ? pickedRoster.pendingLore : {},
          ownerScope: scope
        }
      : createEmptyRoster(scope);
    const expectedBook = `MVU_Atlas_${scope.slice(0, 16)}_${shortHash(scope)}`;
    if (atlasState.lastWbBookName && atlasState.lastWbBookName.startsWith('MVU_Atlas_') && atlasState.lastWbBookName !== expectedBook) {
      atlasState.lastWbBookName = '';
      wbStructuralDirty = true;
      lastSyncedPayloadSig = '';
      lastSyncedBookName = '';
    }
    if (!atlasState.lastWbBookName && (Object.keys(atlasState.nodes).length > 0 || Object.keys(rosterState.chars).length > 0)) {
      wbStructuralDirty = true;
    }
    return {
      pickedFromChat: (pickedAtlas === cvAtlas && cvAtlas !== null) || (pickedRoster === cvRoster && cvRoster !== null),
      inheritedForeignScope
    };
  }

  function mergeAtlasIntoBase(baseAtlas, memAtlas, scope) {
    const merged = {
      ...createEmptyAtlas(scope),
      ...baseAtlas,
      nodes: isPlainObj(baseAtlas?.nodes) ? { ...baseAtlas.nodes } : {},
      edges: Array.isArray(baseAtlas?.edges) ? baseAtlas.edges.slice() : [],
      ownerScope: scope
    };
    if (isPlainObj(memAtlas?.nodes)) {
      for (const [k, nd] of Object.entries(memAtlas.nodes)) {
        const cur = merged.nodes[k];
        if (!cur) {
          const hasCollision = Object.values(merged.nodes).some(
            ex => Math.round(ex.x) === Math.round(nd.x) && Math.round(ex.y) === Math.round(nd.y)
          );
          if (hasCollision) {
            const anchor = (merged.currentLoc && merged.nodes[merged.currentLoc]) ? merged.nodes[merged.currentLoc] : null;
            const c = findFreeCoord(anchor, k, merged.nodes);
            merged.nodes[k] = { ...nd, x: c.x, y: c.y };
          } else {
            merged.nodes[k] = nd;
          }
        } else if (typeof nd?.lastFloor === 'number' && (typeof cur.lastFloor !== 'number' || nd.lastFloor > cur.lastFloor)) {
          const nextWbLocked = Boolean(cur.wbLocked || nd.wbLocked);
          const nextWbLockedFloor = (typeof cur.wbLockedFloor === 'number' && typeof nd.wbLockedFloor === 'number')
            ? Math.max(cur.wbLockedFloor, nd.wbLockedFloor)
            : (typeof cur.wbLockedFloor === 'number' ? cur.wbLockedFloor : (typeof nd.wbLockedFloor === 'number' ? nd.wbLockedFloor : null));
          merged.nodes[k] = {
            ...cur,
            ...nd,
            x: cur.x,
            y: cur.y,
            firstTime: cur.firstTime || nd.firstTime || '未知',
            wbLocked: nextWbLocked,
            wbLockedFloor: nextWbLockedFloor,
            bornFloor: (typeof cur.bornFloor === 'number' && typeof nd.bornFloor === 'number')
              ? Math.min(cur.bornFloor, nd.bornFloor)
              : (cur.bornFloor ?? nd.bornFloor),
            revisions: Array.isArray(cur.revisions) && cur.revisions.length > 0
              ? upsertRevision(cur.revisions, { floorId: nd.lastFloor, summary: nd.summary || '', danger: nd.danger || 'normal', time: nd.lastTime || '未知' })
              : nd.revisions
          };
        }
      }
    }
    if (Array.isArray(memAtlas?.edges)) {
      for (const e of memAtlas.edges) {
        if (!e || !merged.nodes[e.from] || !merged.nodes[e.to]) continue;
        const exists = merged.edges.some(x => (x.from === e.from && x.to === e.to) || (x.from === e.to && x.to === e.from));
        if (!exists) merged.edges.push(e);
      }
    }
    const baseLast = typeof merged.lastFloorId === 'number' ? merged.lastFloorId : -1;
    const memLast = typeof memAtlas?.lastFloorId === 'number' ? memAtlas.lastFloorId : -1;
    if (memLast > baseLast && memAtlas?.currentLoc && merged.nodes[memAtlas.currentLoc]) {
      merged.lastFloorId = memLast;
      merged.currentLoc = memAtlas.currentLoc;
    } else if (!merged.currentLoc && memAtlas?.currentLoc && merged.nodes[memAtlas.currentLoc]) {
      merged.currentLoc = memAtlas.currentLoc;
    }
    const expectedBook = `MVU_Atlas_${scope.slice(0, 16)}_${shortHash(scope)}`;
    if (merged.lastWbBookName && merged.lastWbBookName.startsWith('MVU_Atlas_') && merged.lastWbBookName !== expectedBook) {
      merged.lastWbBookName = '';
      wbStructuralDirty = true;
      lastSyncedPayloadSig = '';
      lastSyncedBookName = '';
    }
    return merged;
  }

  function mergeRosterIntoBase(baseRoster, memRoster, scope) {
    const merged = {
      ...createEmptyRoster(scope),
      ...baseRoster,
      chars: isPlainObj(baseRoster?.chars) ? { ...baseRoster.chars } : {},
      pendingLore: isPlainObj(baseRoster?.pendingLore) ? { ...baseRoster.pendingLore } : {},
      ownerScope: scope
    };
    if (isPlainObj(memRoster?.chars)) {
      for (const [k, ch] of Object.entries(memRoster.chars)) {
        const cur = merged.chars[k];
        if (!cur) {
          merged.chars[k] = ch;
        } else {
          const nextChronicle = mergeChronicleEntries(cur.chronicle, ch?.chronicle);
          let nextRevs = Array.isArray(cur.revisions) ? cur.revisions.slice() : [];
          if (nextRevs.length === 0 && typeof cur.bornFloor === 'number' && cur.dossier) {
            nextRevs.push({ floorId: cur.bornFloor, dossier: cur.dossier, keywords: Array.isArray(cur.keywords) ? cur.keywords.slice() : [] });
          }
          const memRevs = Array.isArray(ch?.revisions) && ch.revisions.length > 0
            ? ch.revisions
            : ((typeof ch?.bornFloor === 'number' && ch?.dossier)
              ? [{ floorId: ch.bornFloor, dossier: ch.dossier, keywords: Array.isArray(ch.keywords) ? ch.keywords.slice() : [] }]
              : []);
          for (const rev of memRevs) nextRevs = upsertRevision(nextRevs, rev);
          const latestRev = nextRevs.length > 0 ? nextRevs[nextRevs.length - 1] : null;
          const memNewer = (Number(ch?.updatedAt) || 0) > (Number(cur.updatedAt) || 0);
          const nextDossier = latestRev?.dossier || (memNewer ? (ch?.dossier || cur.dossier) : cur.dossier) || '';
          const nextKeywords = (latestRev && Array.isArray(latestRev.keywords) && latestRev.keywords.length > 0)
            ? latestRev.keywords.slice()
            : (memNewer && Array.isArray(ch?.keywords) && ch.keywords.length > 0 ? ch.keywords.slice() : (cur.keywords || []));
          const nextBornFloor = (typeof cur.bornFloor === 'number' && typeof ch?.bornFloor === 'number')
            ? Math.min(cur.bornFloor, ch.bornFloor)
            : (cur.bornFloor ?? ch?.bornFloor ?? null);
          const nextWbLocked = Boolean(cur.wbLocked || ch?.wbLocked);
          const nextWbLockedFloor = (typeof cur.wbLockedFloor === 'number' && typeof ch?.wbLockedFloor === 'number')
            ? Math.max(cur.wbLockedFloor, ch.wbLockedFloor)
            : (typeof cur.wbLockedFloor === 'number' ? cur.wbLockedFloor : (typeof ch?.wbLockedFloor === 'number' ? ch.wbLockedFloor : null));
          const changed = nextDossier !== cur.dossier
            || JSON.stringify(nextChronicle) !== JSON.stringify(cur.chronicle || [])
            || nextRevs.length !== (cur.revisions?.length || 0)
            || nextWbLocked !== Boolean(cur.wbLocked);
          merged.chars[k] = {
            ...cur,
            dossier: nextDossier,
            keywords: nextKeywords,
            chronicle: nextChronicle,
            revisions: nextRevs,
            bornFloor: nextBornFloor,
            wbLocked: nextWbLocked,
            wbLockedFloor: nextWbLockedFloor,
            updatedAt: Math.max(Number(cur.updatedAt) || 0, Number(ch?.updatedAt) || 0),
            syncedToWb: changed ? false : Boolean(cur.syncedToWb)
          };
        }
      }
    }
    if (isPlainObj(memRoster?.pendingLore)) {
      for (const [pk, list] of Object.entries(memRoster.pendingLore)) {
        merged.pendingLore[pk] = mergeChronicleEntries(merged.pendingLore[pk], list);
      }
    }
    // 若冷启动期间暂存的 pendingLore 命中云端恢复的老角色，立刻折叠并入其近期经历
    if (isPlainObj(merged.pendingLore) && Object.keys(merged.chars).length > 0) {
      for (const pk of Object.keys(merged.pendingLore)) {
        const targetKey = Object.keys(merged.chars).find(ck => ck === pk || parseKeyMeta(ck).core === pk);
        if (targetKey && Array.isArray(merged.pendingLore[pk])) {
          const cur = merged.chars[targetKey];
          const nextChr = mergeChronicleEntries(cur.chronicle, merged.pendingLore[pk]);
          if (JSON.stringify(nextChr) !== JSON.stringify(cur.chronicle || [])) {
            merged.chars[targetKey] = { ...cur, chronicle: nextChr, syncedToWb: false };
          }
          delete merged.pendingLore[pk];
        }
      }
    }
    return merged;
  }

  function loadState(force = false) {
    const scope = getChatScopeKey();
    if (!force && loadedScopeKey === scope) return;
    flushLocalSave();
    loadedScopeKey = scope;
    hydratingScope = '';
    hydrationPromise = null;
    pendingChatBackup = false;
    clearTimeout(localSaveTimer);
    localSaveTimer = null;
    localSaveDirty = false;
    localSaveDirtyScope = '';
    mapView.hasUserPanned = false;
    wbStructuralDirty = false;
    lastSyncedPayloadSig = '';
    lastSyncedBookName = '';
    branchWarnedBook = '';
    let lsAtlas = null, lsRoster = null;
    try { lsAtlas = JSON.parse(hostWin.localStorage.getItem(ATLAS_PREFIX + scope) || 'null'); } catch (_) {}
    try { lsRoster = JSON.parse(hostWin.localStorage.getItem(ROSTER_PREFIX + scope) || 'null'); } catch (_) {}
    const cv = readChatVarsSync();
    const cvAtlas = isPlainObj(cv?.[CHAT_VAR_ATLAS_KEY]) ? cv[CHAT_VAR_ATLAS_KEY] : null;
    const cvRoster = isPlainObj(cv?.[CHAT_VAR_ROSTER_KEY]) ? cv[CHAT_VAR_ROSTER_KEY] : null;
    const hasMeaningfulSyncData = Boolean(
      (isPlainObj(lsAtlas?.nodes) && Object.keys(lsAtlas.nodes).length > 0) ||
      (isPlainObj(lsRoster?.chars) && Object.keys(lsRoster.chars).length > 0) ||
      (isPlainObj(cvAtlas?.nodes) && Object.keys(cvAtlas.nodes).length > 0) ||
      (isPlainObj(cvRoster?.chars) && Object.keys(cvRoster.chars).length > 0)
    );
    startedFromEmptyCache = !hasMeaningfulSyncData;
    hydrationReady = hasMeaningfulSyncData || typeof getVariables !== 'function';
    const { pickedFromChat, inheritedForeignScope } = applyLoadedSnapshots(scope, lsAtlas, lsRoster, cvAtlas, cvRoster);
    const ctxNow = getSTContext();
    const syncLatest = (Array.isArray(ctxNow?.chat) && ctxNow.chat.length > 0) ? (ctxNow.chat.length - 1) : -1;
    let prunedFuture = false;
    if (syncLatest >= 0 && (inheritedForeignScope || hasFutureFloorData(syncLatest))) {
      prunedFuture = pruneGhost(syncLatest, false, 'all', inheritedForeignScope);
    }
    if (pickedFromChat || prunedFuture) {
      safeLocalSet(ATLAS_PREFIX + scope, JSON.stringify(atlasState), scope);
      safeLocalSet(ROSTER_PREFIX + scope, JSON.stringify(rosterState), scope);
    }
    if (!hydrationReady) hydrateFromChatVarsAsync();
  }

  function hydrateFromChatVarsAsync() {
    const scope = ensureScopeLoaded();
    if (hydratingScope === scope && hydrationPromise) return hydrationPromise;
    if (typeof getVariables !== 'function') {
      if (getChatScopeKey() === scope && loadedScopeKey === scope) {
        hydrationReady = true;
        if (localSaveDirty) flushLocalSave();
        if (pendingChatBackup) scheduleChatVarBackup();
      }
      return Promise.resolve(false);
    }
    hydratingScope = scope;
    let task = null;
    task = Promise.resolve().then(async () => {
      try {
        const cv = await getVariables({ type: 'chat' });
        if (!isOwner() || getChatScopeKey() !== scope || loadedScopeKey !== scope) return false;
        const cvAtlas = isPlainObj(cv?.[CHAT_VAR_ATLAS_KEY]) ? cv[CHAT_VAR_ATLAS_KEY] : null;
        const cvRoster = isPlainObj(cv?.[CHAT_VAR_ROSTER_KEY]) ? cv[CHAT_VAR_ROSTER_KEY] : null;
        const cvHasAtlas = isPlainObj(cvAtlas?.nodes) && Object.keys(cvAtlas.nodes).length > 0;
        const cvHasRoster = (isPlainObj(cvRoster?.chars) && Object.keys(cvRoster.chars).length > 0)
          || (isPlainObj(cvRoster?.pendingLore) && Object.keys(cvRoster.pendingLore).length > 0);
        let hydrated = false;
        let inheritedForeignScope = false;
        if (startedFromEmptyCache && (cvHasAtlas || cvHasRoster)) {
          // A-D: 空缓存跨端/清缓存冷启动优先采信云端聊天备份并合入期间新记录，杜绝 L0 时间戳反杀百层备份
          if ((cvAtlas?.ownerScope && cvAtlas.ownerScope !== scope) || (cvRoster?.ownerScope && cvRoster.ownerScope !== scope)) {
            inheritedForeignScope = true;
          }
          if (cvHasAtlas) atlasState = mergeAtlasIntoBase(cvAtlas, atlasState, scope);
          if (cvHasRoster) rosterState = mergeRosterIntoBase(cvRoster, rosterState, scope);
          if (!atlasState.lastWbBookName && (Object.keys(atlasState.nodes).length > 0 || Object.keys(rosterState.chars).length > 0)) {
            wbStructuralDirty = true;
          }
          hydrated = true;
        } else if (cvAtlas || cvRoster) {
          const prevA = atlasState.updatedAt || 0;
          const prevR = rosterState.updatedAt || 0;
          const { pickedFromChat, inheritedForeignScope: snapForeign } = applyLoadedSnapshots(scope, atlasState, rosterState, cvAtlas, cvRoster);
          if (snapForeign) inheritedForeignScope = true;
          if (pickedFromChat && ((atlasState.updatedAt || 0) !== prevA || (rosterState.updatedAt || 0) !== prevR)) {
            hydrated = true;
          }
        }
        const hasAnyLoadedData = Object.keys(atlasState.nodes || {}).length > 0
          || Object.keys(rosterState.chars || {}).length > 0
          || (isPlainObj(rosterState.pendingLore) && Object.keys(rosterState.pendingLore).length > 0);
        const realLatest = hasAnyLoadedData ? await getLatestFloorId() : -1;
        if (!isOwner() || getChatScopeKey() !== scope || loadedScopeKey !== scope) return false;
        startedFromEmptyCache = false;
        hydrationReady = true;
        if (realLatest >= 0 && (inheritedForeignScope || hasFutureFloorData(realLatest))) {
          if (pruneGhost(realLatest, false, 'all', inheritedForeignScope)) {
            hydrated = true;
            pendingChatBackup = true;
          }
        }
        if (hydrated) {
          clearTimeout(localSaveTimer);
          localSaveTimer = null;
          localSaveDirty = false;
          localSaveDirtyScope = '';
          safeLocalSet(ATLAS_PREFIX + scope, JSON.stringify(atlasState), scope);
          safeLocalSet(ROSTER_PREFIX + scope, JSON.stringify(rosterState), scope);
          if (!mapView.hasUserPanned) centerOnCurrentLoc();
          emitRosterChanged();
          if (extOpen) refreshModalOnDataChange();
        } else if (localSaveDirty) {
          flushLocalSave();
        }
        if (pendingChatBackup) scheduleChatVarBackup();
        return hydrated;
      } catch (_) {
        if (getChatScopeKey() === scope && loadedScopeKey === scope) {
          hydrationReady = true;
          if (localSaveDirty) flushLocalSave();
          if (pendingChatBackup) scheduleChatVarBackup();
        }
        return false;
      } finally {
        if (hydrationPromise === task) {
          hydratingScope = '';
          hydrationPromise = null;
        }
      }
    });
    hydrationPromise = task;
    return task;
  }

  function ensureScopeLoaded() {
    const scope = getChatScopeKey();
    if (loadedScopeKey !== scope) loadState(true);
    return scope;
  }

  function flushLocalSave() {
    clearTimeout(localSaveTimer);
    localSaveTimer = null;
    if (!hydrationReady) return;
    if (!localSaveDirty || !localSaveDirtyScope || loadedScopeKey !== localSaveDirtyScope) {
      localSaveDirty = false;
      localSaveDirtyScope = '';
      return;
    }
    const scope = localSaveDirtyScope;
    localSaveDirty = false;
    localSaveDirtyScope = '';
    safeLocalSet(ATLAS_PREFIX + scope, JSON.stringify(atlasState), scope);
    safeLocalSet(ROSTER_PREFIX + scope, JSON.stringify(rosterState), scope);
  }

  function saveState(skipChatBackup = false, immediateLocal = false) {
    const scope = ensureScopeLoaded();
    atlasState.ownerScope = scope;
    rosterState.ownerScope = scope;
    atlasState.updatedAt = Date.now();
    rosterState.updatedAt = Date.now();
    localSaveDirty = true;
    localSaveDirtyScope = scope;
    if (immediateLocal) {
      flushLocalSave();
    } else {
      clearTimeout(localSaveTimer);
      localSaveTimer = setTimeout(() => {
        if (isOwner()) flushLocalSave();
      }, 120);
    }
    if (!skipChatBackup) scheduleChatVarBackup();
  }

  function emitRosterChanged() {
    try {
      hostWin.__MVU_CORE__?.emit?.('roster_changed', { names: Object.keys(rosterState.chars || {}), ts: Date.now() });
    } catch (_) {}
  }

/* ===== MODULE: 02-atlas-engine-and-worldbook.js ===== */
  function inferBiome(locName) {
    const s = String(locName || '');
    if (/地铁|地下|隧道|轨道|下水道|矿洞|地牢|密道|地窟/.test(s)) return 'metro';
    if (/城堡|要塞|堡垒|王宫|皇宫|高塔|哨塔|城墙|关隘|军营/.test(s)) return 'castle';
    if (/森林|树林|密林|荒野|草原|山谷|沼泽|丛林|原野|林地/.test(s)) return 'forest';
    if (/港口|码头|海湾|海岸|船|渡口|河畔|湖畔|群岛|大桥/.test(s)) return 'port';
    if (/遗迹|神殿|废墟|古庙|祭坛|墓地|圣所|教堂|古代/.test(s)) return 'ruin';
    if (/雪山|山脉|山峰|悬崖|高原|火山|冰原|峡谷/.test(s)) return 'mountain';
    if (/据点|营地|集市|酒馆|旅馆|城镇|村|街|商业|广场|驿站|基地|学院/.test(s)) return 'town';
    return 'landmark';
  }

  function findFreeCoord(origin, locName = '', nodesMap = atlasState.nodes) {
    const ox = origin ? Math.round(origin.x) : 0, oy = origin ? Math.round(origin.y) : 0;
    const occ = new Set(Object.values(nodesMap || {}).map(n => `${Math.round(n.x)},${Math.round(n.y)}`));
    if (!origin && !occ.has('0,0')) return { x: 0, y: 0 };
    const baseDirs = [[1,0],[0,-1],[-1,0],[0,1],[1,-1],[-1,-1],[1,1],[-1,1]];
    const dirOffset = locName ? (parseInt(shortHash(locName), 36) % baseDirs.length) : 0;
    const dirs = dirOffset > 0 ? baseDirs.slice(dirOffset).concat(baseDirs.slice(0, dirOffset)) : baseDirs;
    for (const [dx, dy] of dirs) {
      const cx = ox + dx, cy = oy + dy;
      if (!occ.has(`${cx},${cy}`)) return { x: cx, y: cy };
    }
    for (let r = 2; r <= 64; r++) {
      // 优先检查当前环的八方向主轴，再扫描整圈边界，兼顾小图规整性与百层超长局永不重叠
      for (const [dx, dy] of dirs) {
        const cx = ox + dx * r, cy = oy + dy * r;
        if (!occ.has(`${cx},${cy}`)) return { x: cx, y: cy };
      }
      for (let d = -r + 1; d <= r - 1; d++) {
        if (d === 0) continue;
        const ringPts = [[ox + r, oy + d], [ox - r, oy + d], [ox + d, oy - r], [ox + d, oy + r]];
        for (const [cx, cy] of ringPts) {
          if (!occ.has(`${cx},${cy}`)) return { x: cx, y: cy };
        }
      }
    }
    return { x: ox + 65, y: oy };
  }

  function extractLocationKeywords(locName) {
    const raw = String(locName || '').trim();
    if (!raw) return [];
    const set = new Set();
    const tierParts = raw.split(/[·•]+/).map(s => s.trim()).filter(Boolean);
    const targetScope = tierParts.length >= 2 ? tierParts.slice(1).join('·') : raw;
    // A-E: 拦截纯黑名单单层泛词（如漏写大区域只写「大厅」「森林」），防止成为全剧高频误触发绿灯词
    if (tierParts.length >= 2 || (raw.length >= 2 && !GENERIC_LOC_BLACKLIST.has(raw))) {
      set.add(raw);
    }
    for (const pt of targetScope.split(/[·•\-\/\\|\s、，,：:]+/).map(s => s.trim()).filter(Boolean)) {
      if (pt.length >= 2 && !GENERIC_LOC_BLACKLIST.has(pt)) set.add(pt);
    }
    if (set.size === 0 && (raw.length >= 3 || tierParts.length >= 2)) {
      set.add(raw);
    }
    return [...set];
  }

  function cleanCharKeywords(rawList, charName) {
    const out = [], seen = new Set();
    const core = parseKeyMeta(charName).core;
    const push = (t, force = false) => {
      const c = String(t || '').replace(/\*\*|__/g, '').replace(/[「」『』"'`]/g, '').trim();
      if (!c) return;
      if (!force && (c.length < 2 || GENERIC_CHAR_BLACKLIST.has(c))) return;
      if (!seen.has(c)) { seen.add(c); out.push(c); }
    };
    // A-C: 单字角色名仅在无任何 ≥2 字专有触发词时兜底入库，防绿灯高频误触发污染上下文
    if (core && core.length >= 2) push(core, true);
    const arr = Array.isArray(rawList) ? rawList : String(rawList || '').split(/[,，、\/|;；\n]+/);
    for (const it of arr) push(it, false);
    if (out.length === 0 && core) push(core, true);
    return out.slice(0, 8);
  }

  function mergeChronicleEntries(existingList, incomingList) {
    const merged = Array.isArray(existingList) ? existingList.slice() : [];
    for (const ev of (Array.isArray(incomingList) ? incomingList : [])) {
      if (!ev || !ev.text) continue;
      if (!merged.some(x => x.floorId === ev.floorId && x.text === ev.text)) {
        merged.push({ time: ev.time || '近期', text: ev.text, floorId: ev.floorId });
      }
    }
    return merged.length > 6 ? merged.slice(-6) : merged;
  }

  function upsertRevision(list, entry, maxKeep = 6) {
    const arr = Array.isArray(list) ? list.slice() : [];
    if (!entry || typeof entry.floorId !== 'number') return arr;
    const idx = arr.findIndex(r => r && r.floorId === entry.floorId);
    if (idx >= 0) arr[idx] = entry;
    else arr.push(entry);
    arr.sort((a, b) => (a.floorId ?? 0) - (b.floorId ?? 0));
    if (arr.length > maxKeep) {
      // 始终保留最早初版快照 + 最新 (maxKeep - 1) 个修订版，兼顾回滚完整性与体积控制
      return [arr[0], ...arr.slice(-(maxKeep - 1))];
    }
    return arr;
  }

  function pruneGhost(maxFloor, inclusive = false, scope = 'all', forceDropLocked = false) {
    ensureScopeLoaded();
    const stale = (bf) => typeof bf === 'number' && (inclusive ? bf >= maxFloor : bf > maxFloor);
    const pruneMap = scope !== 'roster_only';
    const pruneRoster = scope !== 'map_only';
    let chg = false;
    let rosterChg = false;

    let wbImpact = false;
    let anyLastFloorRolledBack = false;
    const nextLastFloor = typeof maxFloor === 'number'
      ? (inclusive ? Math.max(-1, maxFloor - 1) : maxFloor)
      : null;

    if (pruneMap) {
    for (const [k, n] of Object.entries(atlasState.nodes)) {
      if (stale(n.bornFloor) && (forceDropLocked || !n.wbLocked)) {
        if (n.syncedToWb) wbImpact = true;
        delete atlasState.nodes[k];
        chg = true;
        continue;
      }
      // wbLocked 仅豁免节点本体不被删除，不阻断 revisions 按楼层回滚
      if (Array.isArray(n.revisions) && n.revisions.length > 0) {
        const nextRevs = n.revisions.filter(r => !stale(r.floorId));
        if (nextRevs.length !== n.revisions.length) {
          n.revisions = nextRevs;
          const latestRev = nextRevs[nextRevs.length - 1];
          if (latestRev) {
            n.summary = latestRev.summary || '';
            n.danger = latestRev.danger || 'normal';
            if (latestRev.time) n.lastTime = latestRev.time;
            n.lastFloor = latestRev.floorId;
          }
          n.syncedToWb = false;
          wbImpact = true;
          anyLastFloorRolledBack = true;
          chg = true;
        }
      }
      // A-1: 即使未改 revisions，回退时也须同步回退幸存节点的 lastFloor，防重写该楼时被误判为旧层拒更简记
      if (stale(n.lastFloor)) {
        const latestSurvivingRev = Array.isArray(n.revisions) && n.revisions.length > 0
          ? n.revisions[n.revisions.length - 1]
          : null;
        const fallbackFloor = latestSurvivingRev && typeof latestSurvivingRev.floorId === 'number'
          ? latestSurvivingRev.floorId
          : (typeof n.bornFloor === 'number' ? n.bornFloor : -1);
        n.lastFloor = nextLastFloor !== null ? Math.min(nextLastFloor, fallbackFloor) : fallbackFloor;
        anyLastFloorRolledBack = true;
        chg = true;
      }
      // A-2: 锁定节点随删楼/Swipe 回退时同步钳制 bornFloor 与 wbLockedFloor，杜绝重载误判未来幽灵及解锁蒸发
      if (typeof n.bornFloor === 'number' && stale(n.bornFloor) && nextLastFloor !== null) {
        n.bornFloor = Math.max(0, nextLastFloor);
        chg = true;
      }
      if (typeof n.wbLockedFloor === 'number' && stale(n.wbLockedFloor) && nextLastFloor !== null) {
        n.wbLockedFloor = nextLastFloor;
        n.syncedToWb = false;
        wbImpact = true;
        chg = true;
      }
    }
    const prevEdgeLen = atlasState.edges.length;
    atlasState.edges = atlasState.edges.filter(e => atlasState.nodes[e.from] && atlasState.nodes[e.to] && !stale(e.bornFloor));
    if (atlasState.edges.length !== prevEdgeLen) chg = true;
    if ((atlasState.currentLoc && !atlasState.nodes[atlasState.currentLoc]) || (anyLastFloorRolledBack && nextLastFloor !== null)) {
      // A-1: 删除当前点或重访旧点回退时，按剩余节点最大 lastFloor 退回最近有效位置
      const nextLoc = pickFallbackCurrentLoc();
      if (nextLoc !== atlasState.currentLoc) {
        atlasState.currentLoc = nextLoc;
        chg = true;
      }
    }
    if (mapView.selectedLoc && !atlasState.nodes[mapView.selectedLoc]) {
      mapView.selectedLoc = atlasState.currentLoc || '';
    }

    // 删楼/回退时同步回退 lastFloorId，杜绝 bornFloor < lastFloorId 误判导致幽灵节点提前同步世界书
    if (nextLastFloor !== null && atlasState.lastFloorId > nextLastFloor) {
      atlasState.lastFloorId = nextLastFloor;
      chg = true;
    }
    }

    // 同步清理已删/重写楼层对应的幽灵角色、蜕变档案修订与角色经历
    if (pruneRoster) {
    for (const [ck, ch] of Object.entries(rosterState.chars)) {
      if ((forceDropLocked || !ch.wbLocked) && stale(ch.bornFloor)) {
        // 删楼回退导致角色本体移除前，将尚未过期的早期经历退回 pendingLore，避免数据蒸发
        if (Array.isArray(ch.chronicle) && ch.chronicle.length > 0) {
          const survivingLore = ch.chronicle.filter(ev => ev && ev.text && !stale(ev.floorId));
          if (survivingLore.length > 0) {
            const coreName = parseKeyMeta(ch.name || ck).core || ck;
            if (!isPlainObj(rosterState.pendingLore)) rosterState.pendingLore = {};
            rosterState.pendingLore[coreName] = mergeChronicleEntries(rosterState.pendingLore[coreName], survivingLore);
          }
        }
        if (ch.syncedToWb) wbImpact = true;
        delete rosterState.chars[ck];
        chg = true;
        rosterChg = true;
        continue;
      }
      // wbLocked 仅豁免角色本体不被删，不阻断未来楼层的 revisions 蜕变回滚
      if (Array.isArray(ch.revisions) && ch.revisions.length > 0) {
        const nextRevs = ch.revisions.filter(r => !stale(r.floorId));
        if (nextRevs.length !== ch.revisions.length) {
          ch.revisions = nextRevs;
          const latestRev = nextRevs[nextRevs.length - 1];
          if (latestRev) {
            ch.dossier = latestRev.dossier || '';
            ch.keywords = Array.isArray(latestRev.keywords) ? latestRev.keywords.slice() : ch.keywords;
          }
          ch.syncedToWb = false;
          wbImpact = true;
          chg = true;
          rosterChg = true;
        }
      }
      if (Array.isArray(ch.chronicle)) {
        const nextChr = ch.chronicle.filter(ev => !stale(ev.floorId));
        if (nextChr.length !== ch.chronicle.length) {
          ch.chronicle = nextChr;
          ch.syncedToWb = false;
          wbImpact = true;
          chg = true;
        }
      }
      // A-2: 锁定角色随删楼/Swipe 回退时同步钳制 bornFloor 与 wbLockedFloor，杜绝重载误判未来幽灵及解锁蒸发
      if (typeof ch.bornFloor === 'number' && stale(ch.bornFloor) && nextLastFloor !== null) {
        ch.bornFloor = Math.max(0, nextLastFloor);
        chg = true;
      }
      if (typeof ch.wbLockedFloor === 'number' && stale(ch.wbLockedFloor) && nextLastFloor !== null) {
        ch.wbLockedFloor = nextLastFloor;
        ch.syncedToWb = false;
        wbImpact = true;
        chg = true;
      }
    }

    if (isPlainObj(rosterState.pendingLore)) {
      for (const [pk, list] of Object.entries(rosterState.pendingLore)) {
        if (!Array.isArray(list)) { delete rosterState.pendingLore[pk]; chg = true; continue; }
        const nextList = list.filter(ev => !stale(ev.floorId));
        if (nextList.length !== list.length) {
          if (nextList.length > 0) rosterState.pendingLore[pk] = nextList;
          else delete rosterState.pendingLore[pk];
          chg = true;
        }
      }
    }
    }

    if (wbImpact) {
      wbStructuralDirty = true;
      lastSyncedPayloadSig = '';
    }
    if (chg) saveState();
    if (rosterChg) emitRosterChanged();
    return chg;
  }

  // A-1: 配套核心 floor_shifted 事件，优先采用核心透传的精确删除起点 delStart，防跳过用户楼漏删被删 AI 楼幽灵
  function shiftFloors(fromOldFloor, delta, explicitDelStart = null) {
    ensureScopeLoaded();
    if (typeof fromOldFloor !== 'number' || typeof delta !== 'number' || delta <= 0) return false;
    const delStart = (typeof explicitDelStart === 'number' && explicitDelStart >= 0 && explicitDelStart < fromOldFloor)
      ? explicitDelStart
      : Math.max(0, fromOldFloor - delta);
    const inDel = (fid) => typeof fid === 'number' && fid >= delStart && fid < fromOldFloor;
    const shiftVal = (fid) => (typeof fid === 'number' && fid >= fromOldFloor) ? (fid - delta) : fid;
    const clampFloor = (fid, minVal = -1) => inDel(fid) ? Math.max(minVal, delStart - 1) : shiftVal(fid);
    let chg = false;
    let rosterChg = false;
    let wbImpact = false;

    for (const [k, n] of Object.entries(atlasState.nodes)) {
      if (!n.wbLocked && inDel(n.bornFloor)) {
        if (n.syncedToWb) wbImpact = true;
        delete atlasState.nodes[k];
        chg = true;
        continue;
      }
      if (typeof n.bornFloor === 'number') {
        const nb = clampFloor(n.bornFloor, 0);
        if (nb !== n.bornFloor) { n.bornFloor = nb; chg = true; }
      }
      if (typeof n.lastFloor === 'number') {
        const nl = clampFloor(n.lastFloor, -1);
        if (nl !== n.lastFloor) { n.lastFloor = nl; chg = true; }
      }
      if (typeof n.wbLockedFloor === 'number') {
        const nw = clampFloor(n.wbLockedFloor, -1);
        if (nw !== n.wbLockedFloor) { n.wbLockedFloor = nw; chg = true; }
      }
      if (Array.isArray(n.revisions) && n.revisions.length > 0) {
        let revTouched = false;
        const nextRevs = [];
        for (const r of n.revisions) {
          if (!r) continue;
          if (inDel(r.floorId)) { revTouched = true; continue; }
          const nf = shiftVal(r.floorId);
          if (nf !== r.floorId) { nextRevs.push({ ...r, floorId: nf }); chg = true; }
          else nextRevs.push(r);
        }
        if (revTouched || nextRevs.length !== n.revisions.length) {
          n.revisions = nextRevs;
          const latestRev = nextRevs[nextRevs.length - 1];
          if (latestRev) {
            n.summary = latestRev.summary || '';
            n.danger = latestRev.danger || 'normal';
            if (latestRev.time) n.lastTime = latestRev.time;
            n.lastFloor = latestRev.floorId;
          }
          n.syncedToWb = false;
          wbImpact = true;
          chg = true;
        } else {
          n.revisions = nextRevs;
        }
      }
    }

    const nextEdges = [];
    for (const e of atlasState.edges) {
      if (!atlasState.nodes[e.from] || !atlasState.nodes[e.to] || inDel(e.bornFloor)) { chg = true; continue; }
      const nf = shiftVal(e.bornFloor);
      if (nf !== e.bornFloor) { nextEdges.push({ ...e, bornFloor: nf }); chg = true; }
      else nextEdges.push(e);
    }
    atlasState.edges = nextEdges;

    if (atlasState.currentLoc && !atlasState.nodes[atlasState.currentLoc]) {
      const remNodes = Object.values(atlasState.nodes);
      if (remNodes.length > 0) {
        remNodes.sort((a, b) => {
          const la = typeof a.lastFloor === 'number' ? a.lastFloor : (typeof a.bornFloor === 'number' ? a.bornFloor : -1);
          const lb = typeof b.lastFloor === 'number' ? b.lastFloor : (typeof b.bornFloor === 'number' ? b.bornFloor : -1);
          return lb !== la ? (lb - la) : ((b.bornFloor ?? -1) - (a.bornFloor ?? -1));
        });
        atlasState.currentLoc = remNodes[0].name;
      } else {
        atlasState.currentLoc = '';
      }
      chg = true;
    }
    if (mapView.selectedLoc && !atlasState.nodes[mapView.selectedLoc]) {
      mapView.selectedLoc = atlasState.currentLoc || '';
    }
    if (typeof atlasState.lastFloorId === 'number') {
      const nLast = clampFloor(atlasState.lastFloorId, -1);
      if (nLast !== atlasState.lastFloorId) { atlasState.lastFloorId = nLast; chg = true; }
    }

    for (const [ck, ch] of Object.entries(rosterState.chars)) {
      if (!ch.wbLocked && inDel(ch.bornFloor)) {
        if (Array.isArray(ch.chronicle) && ch.chronicle.length > 0) {
          const survivingLore = ch.chronicle
            .filter(ev => ev && ev.text && !inDel(ev.floorId))
            .map(ev => ({ ...ev, floorId: shiftVal(ev.floorId) }));
          if (survivingLore.length > 0) {
            const coreName = parseKeyMeta(ch.name || ck).core || ck;
            if (!isPlainObj(rosterState.pendingLore)) rosterState.pendingLore = {};
            rosterState.pendingLore[coreName] = mergeChronicleEntries(rosterState.pendingLore[coreName], survivingLore);
          }
        }
        if (ch.syncedToWb) wbImpact = true;
        delete rosterState.chars[ck];
        chg = true;
        rosterChg = true;
        continue;
      }
      if (typeof ch.bornFloor === 'number') {
        const nb = clampFloor(ch.bornFloor, 0);
        if (nb !== ch.bornFloor) { ch.bornFloor = nb; chg = true; }
      }
      if (typeof ch.wbLockedFloor === 'number') {
        const nw = clampFloor(ch.wbLockedFloor, -1);
        if (nw !== ch.wbLockedFloor) { ch.wbLockedFloor = nw; chg = true; }
      }
      if (Array.isArray(ch.revisions) && ch.revisions.length > 0) {
        let revTouched = false;
        const nextRevs = [];
        for (const r of ch.revisions) {
          if (!r) continue;
          if (inDel(r.floorId)) { revTouched = true; continue; }
          const nf = shiftVal(r.floorId);
          if (nf !== r.floorId) { nextRevs.push({ ...r, floorId: nf }); chg = true; }
          else nextRevs.push(r);
        }
        if (revTouched || nextRevs.length !== ch.revisions.length) {
          ch.revisions = nextRevs;
          const latestRev = nextRevs[nextRevs.length - 1];
          if (latestRev) {
            ch.dossier = latestRev.dossier || '';
            ch.keywords = Array.isArray(latestRev.keywords) ? latestRev.keywords.slice() : ch.keywords;
          }
          ch.syncedToWb = false;
          wbImpact = true;
          chg = true;
          rosterChg = true;
        } else {
          ch.revisions = nextRevs;
        }
      }
      if (Array.isArray(ch.chronicle)) {
        let chrTouched = false;
        const nextChr = [];
        for (const ev of ch.chronicle) {
          if (!ev) continue;
          if (inDel(ev.floorId)) { chrTouched = true; continue; }
          const nf = shiftVal(ev.floorId);
          if (nf !== ev.floorId) { nextChr.push({ ...ev, floorId: nf }); chg = true; }
          else nextChr.push(ev);
        }
        if (chrTouched) { ch.syncedToWb = false; wbImpact = true; chg = true; }
        ch.chronicle = nextChr;
      }
    }

    if (isPlainObj(rosterState.pendingLore)) {
      for (const [pk, list] of Object.entries(rosterState.pendingLore)) {
        if (!Array.isArray(list)) { delete rosterState.pendingLore[pk]; chg = true; continue; }
        const nextList = [];
        for (const ev of list) {
          if (!ev || inDel(ev.floorId)) { chg = true; continue; }
          const nf = shiftVal(ev.floorId);
          if (nf !== ev.floorId) { nextList.push({ ...ev, floorId: nf }); chg = true; }
          else nextList.push(ev);
        }
        if (nextList.length > 0) rosterState.pendingLore[pk] = nextList;
        else delete rosterState.pendingLore[pk];
      }
    }

    if (wbImpact) {
      wbStructuralDirty = true;
      lastSyncedPayloadSig = '';
    }
    if (chg) saveState();
    if (rosterChg) emitRosterChanged();
    return chg;
  }

  function recordStat(statData, floorId, isFrontier = true, prevLoc = null, batchMode = false) {
    ensureScopeLoaded();
    if (!isPlainObj(statData?.['环境'])) return;
    const loc = String(statData['环境']['地点'] || '').trim();
    if (!loc || loc === '无' || loc === '未知') return;
    const time = String(statData['环境']['时间'] || '').trim();
    const summary = String(statData['环境']['地点简记'] || statData['环境']['场景简记'] || '').trim();
    const inWar = isPlainObj(statData['战斗']) && Object.keys(statData['战斗']).length > 0;
    const isStaleHistoryCall = typeof floorId === 'number' && atlasState.lastFloorId >= 0 && floorId < atlasState.lastFloorId && !batchMode;
    const effectiveFrontier = Boolean(isFrontier) && !isStaleHistoryCall;
    // 仅在有效前沿层或显式传入 prevLoc（含级联重算中间层）时确定上游地标，防止旧层回放误连到当前前沿层
    const prev = (prevLoc && atlasState.nodes[prevLoc])
      ? prevLoc
      : ((effectiveFrontier && atlasState.currentLoc && atlasState.nodes[atlasState.currentLoc]) ? atlasState.currentLoc : null);

    let changed = false;
    if (!atlasState.nodes[loc]) {
      const c = findFreeCoord(prev && atlasState.nodes[prev] ? atlasState.nodes[prev] : null, loc);
      const initDanger = inWar ? 'danger' : 'normal';
      const initRevs = typeof floorId === 'number'
        ? [{ floorId, summary, danger: initDanger, time: time || '未知' }]
        : [];
      atlasState.nodes[loc] = {
        name: loc, x: c.x, y: c.y, biome: inferBiome(loc),
        bornFloor: floorId, lastFloor: floorId, firstTime: time || '未知', lastTime: time || '未知',
        summary, danger: initDanger, revisions: initRevs, syncedToWb: false, wbLocked: false
      };
      changed = true;
    } else {
      const nd = atlasState.nodes[loc];
      const isNewerOrSameFloor = typeof floorId !== 'number' || floorId >= (typeof nd.lastFloor === 'number' ? nd.lastFloor : -1);
      if (typeof floorId === 'number') {
        const nextLast = Math.max(typeof nd.lastFloor === 'number' ? nd.lastFloor : floorId, floorId);
        if (nextLast !== nd.lastFloor) { nd.lastFloor = nextLast; changed = true; }
      }
      let revChanged = false;
      if (isNewerOrSameFloor) {
        if (time && nd.lastTime !== time) { nd.lastTime = time; changed = true; }
        if (summary && nd.summary !== summary) { nd.summary = summary; nd.syncedToWb = false; revChanged = true; changed = true; }
        if (inWar && nd.danger !== 'danger') { nd.danger = 'danger'; nd.syncedToWb = false; revChanged = true; changed = true; }
      }
      if (typeof floorId === 'number' && (revChanged || !Array.isArray(nd.revisions) || nd.revisions.length === 0)) {
        nd.revisions = upsertRevision(nd.revisions, {
          floorId,
          summary: (isNewerOrSameFloor ? nd.summary : summary) || nd.summary || '',
          danger: (inWar || (isNewerOrSameFloor && nd.danger === 'danger')) ? 'danger' : 'normal',
          time: time || nd.lastTime || '未知'
        });
        changed = true;
      }
    }

    if (prev && prev !== loc && atlasState.nodes[prev]) {
      const exists = atlasState.edges.some(e => (e.from === prev && e.to === loc) || (e.from === loc && e.to === prev));
      if (!exists) { atlasState.edges.push({ from: prev, to: loc, bornFloor: floorId }); changed = true; }
    }
    if (effectiveFrontier || (batchMode && typeof floorId === 'number' && floorId >= atlasState.lastFloorId)) {
      if (atlasState.currentLoc !== loc) { atlasState.currentLoc = loc; changed = true; }
      if (typeof floorId === 'number') {
        const nextAtlasLast = Math.max(atlasState.lastFloorId, floorId);
        if (nextAtlasLast !== atlasState.lastFloorId) { atlasState.lastFloorId = nextAtlasLast; changed = true; }
      }
    }
    if (changed) saveState(false, false);
  }

  function findRosterCharKey(charName, allowSubstr = true) {
    const raw = String(charName || '').trim();
    const reqCore = parseKeyMeta(raw).core;
    if (!reqCore) return null;
    const keys = Object.keys(rosterState.chars || {});
    if (Object.prototype.hasOwnProperty.call(rosterState.chars, raw)) return raw;
    const exact = keys.find(k => parseKeyMeta(k).core === reqCore);
    if (exact) return exact;
    if (allowSubstr && reqCore.length >= 2) {
      const fuzzy = keys.filter(k => {
        const kc = parseKeyMeta(k).core;
        return kc.length >= 2 && (kc.includes(reqCore) || reqCore.includes(kc));
      });
      if (fuzzy.length === 1) return fuzzy[0];
    }
    return null;
  }

  function appendLore(charName, eventText, timeStr, floorId) {
    ensureScopeLoaded();
    const cleanText = String(eventText || '').trim();
    const reqCore = parseKeyMeta(charName).core;
    if (!reqCore || !cleanText) return false;
    const key = findRosterCharKey(charName, true);
    if (key) {
      const ch = rosterState.chars[key];
      ch.chronicle = Array.isArray(ch.chronicle) ? ch.chronicle : [];
      if (!ch.chronicle.some(x => x.floorId === floorId && x.text === cleanText)) {
        ch.chronicle.push({ time: timeStr || '近期', text: cleanText, floorId });
        if (ch.chronicle.length > 6) ch.chronicle = ch.chronicle.slice(-6);
        ch.syncedToWb = false;
        saveState();
      }
      return true;
    }
    // 未入库角色先入 pendingLore 待合并队列，待 <character> 入库时自动合并，杜绝静默丢数据
    if (!isPlainObj(rosterState.pendingLore)) rosterState.pendingLore = {};
    const queue = Array.isArray(rosterState.pendingLore[reqCore]) ? rosterState.pendingLore[reqCore] : [];
    if (!queue.some(x => x.floorId === floorId && x.text === cleanText)) {
      queue.push({ time: timeStr || '近期', text: cleanText, floorId });
      rosterState.pendingLore[reqCore] = queue.length > 6 ? queue.slice(-6) : queue;
      saveState();
    }
    return false;
  }

  async function ensureAtlasBook(createIfMissing = true) {
    const scope = getChatScopeKey();
    // 命名规则须与 core 引擎 installInitVarToWorldbook 保持一致
    const expectedBook = `MVU_Atlas_${scope.slice(0, 16)}_${shortHash(scope)}`;
    let currentBook = '';
    try {
      if (typeof getChatWorldbookName === 'function') {
        currentBook = await Promise.resolve(getChatWorldbookName('current')) || '';
      }
    } catch (_) {}
    // A-A: 识别 ST 建分支拷贝的父聊天图志世界书，无论当前分支是否已有新数据，均强制克隆非托管条目并重绑本分支专属世界书，杜绝双分支串台覆写
    if (currentBook && currentBook.startsWith('MVU_Atlas_') && currentBook !== expectedBook) {
      if (typeof rebindChatWorldbook === 'function') {
        try {
          let inheritedEntries = [];
          if (typeof getWorldbook === 'function') {
            const oldEntries = await Promise.resolve(getWorldbook(currentBook));
            if (Array.isArray(oldEntries)) {
              inheritedEntries = oldEntries.filter(e => {
                const nm = String(e?.name || '').trim();
                return nm !== '[MVU_ATLAS_MAP]' && !nm.startsWith('[MVU_LOC_') && !nm.startsWith('[MVU_CHAR_');
              });
            }
          }
          if (!isOwner() || getChatScopeKey() !== scope) return null;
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
          wbStructuralDirty = true;
          lastSyncedPayloadSig = '';
          lastSyncedBookName = '';
          return expectedBook;
        } catch (err) {
          console.warn('[MVU-Map] 分支拆书重绑失败:', err);
        }
      }
      if (branchWarnedBook !== currentBook) {
        branchWarnedBook = currentBook;
        notify('warn', `检测到分支沿用原聊天世界书 [${currentBook}]，已拦截覆写以保护原分支（请升级酒馆助手或手动新建本分支聊天世界书）`);
      }
      return null;
    }
    if (currentBook) return currentBook;
    if (!createIfMissing) {
      const cached = atlasState.lastWbBookName || '';
      if (cached && cached.startsWith('MVU_Atlas_') && cached !== expectedBook) return null;
      return cached || null;
    }
    try { if (typeof getOrCreateChatWorldbook === 'function') { const b = await Promise.resolve(getOrCreateChatWorldbook('current', expectedBook)); if (b) return b; } } catch (_) {}
    return null;
  }

  function syncWorldbookDetailed(forceAll = false, silent = false, opts = null) {
    const skipSave = Boolean(opts && opts.skipSave);
    const noCreateBook = Boolean(opts && opts.noCreateBook);
    return enqueueWbSync(async () => {
      const snapScope = ensureScopeLoaded();
      // A1: 冷启动/跨端清缓存时须等待聊天备份水合完成，杜绝拿空态覆写清空既有世界书条目
      if (!hydrationReady) await hydrateFromChatVarsAsync();
      if (!isOwner() || getChatScopeKey() !== snapScope) return { written: false, syncedOk: false };
      // A-2: 以真实最新楼层号为准，避免本地缓存残留偏大 lastFloorId 导致最新层被误判提前剧透
      const realLatest = await getLatestFloorId();
      if (!isOwner() || getChatScopeKey() !== snapScope) return { written: false, syncedOk: false };
      const latestFloor = realLatest >= 0 ? realLatest : atlasState.lastFloorId;
      const isFloorSettledFor = (fid, item) => {
        if (forceAll) return true;
        if (typeof fid !== 'number') return true;
        if (fid < latestFloor) return true;
        if (item?.wbLocked) {
          return typeof item.wbLockedFloor === 'number' ? fid <= item.wbLockedFloor : true;
        }
        return false;
      };
      const isSettled = (item) => forceAll || item.wbLocked || (typeof item.bornFloor === 'number' && item.bornFloor < latestFloor);
      const nodes = Object.values(atlasState.nodes).filter(isSettled);
      // 角色与地标统一延迟同步保护（不仅过滤 bornFloor，更按 floorId < latestFloor 裁剪最新层修订与经历），彻底堵死老角色更新时的 Swipe 异步剧透
      const chars = Object.values(rosterState.chars).filter(isSettled);

      // A-3b: 实时检测当前是否仍绑定着父聊天的 MVU_Atlas_ 世界书，放行所有早退以立即完成空分支自动拆书
      const expectedBookNow = `MVU_Atlas_${snapScope.slice(0, 16)}_${shortHash(snapScope)}`;
      let liveBoundBook = '';
      try {
        if (typeof getChatWorldbookName === 'function') {
          liveBoundBook = await Promise.resolve(getChatWorldbookName('current')) || '';
        }
      } catch (_) {}
      if (!isOwner() || getChatScopeKey() !== snapScope) return { written: false, syncedOk: false };
      const isForeignBoundBook = Boolean(
        liveBoundBook && liveBoundBook.startsWith('MVU_Atlas_') && liveBoundBook !== expectedBookNow
      );

      // A-3: 脏检查快返（配合核心 MESSAGE_SENT 即时定稿：无待同步定稿项且无删除/解锁/异书结构变更时零 I/O 直返）
      const hasUnsyncedSettled = nodes.some(n => !n.syncedToWb && !n.wbSkippedGeneric) || chars.some(c => !c.syncedToWb);
      if (!forceAll && !wbStructuralDirty && !hasUnsyncedSettled && !isForeignBoundBook) {
        return { written: false, syncedOk: Boolean(atlasState.lastWbBookName) };
      }

      // 若地标与角色均为空，仅在之前同步过世界书（需清理旧托管条目）、存在异书拆书需求或显式强同步时继续执行
      const hasAnyData = nodes.length > 0 || chars.length > 0;
      if (!hasAnyData && !atlasState.lastWbBookName && !wbStructuralDirty && !isForeignBoundBook && !forceAll) {
        wbStructuralDirty = false;
        return { written: false, syncedOk: false };
      }

      // 精简绿灯条目：移除冗余蓝灯 [MVU_ATLAS_MAP] 与无剧情意义的画布坐标 (x,y)，零 Token 浪费
      const entries = [];
      const fullySyncedNodes = new Set();
      const fullySyncedChars = new Set();

      for (const n of nodes) {
        let exportSummary = n.summary || '';
        let exportDanger = n.danger || 'normal';
        let hasUnsettledRev = false;
        if (!forceAll && Array.isArray(n.revisions) && n.revisions.length > 0) {
          const settledRevs = n.revisions.filter(r => isFloorSettledFor(r?.floorId, n));
          hasUnsettledRev = settledRevs.length < n.revisions.length;
          if (settledRevs.length > 0) {
            const latestRev = settledRevs[settledRevs.length - 1];
            exportSummary = latestRev.summary || '';
            exportDanger = latestRev.danger || 'normal';
          }
        }
        const locKeys = extractLocationKeywords(n.name);
        if (locKeys.length === 0) {
          n.wbSkippedGeneric = true;
          n.syncedToWb = false;
          continue;
        }
        delete n.wbSkippedGeneric;
        if (!hasUnsettledRev) fullySyncedNodes.add(n);
        const desc = exportSummary ? ` ${exportSummary}` : ' 已探索地标';
        const dangerTag = exportDanger === 'danger' ? ' [曾发生交锋]' : '';
        entries.push({
          name: `[MVU_LOC_${n.name}]`, enabled: true,
          strategy: { type: 'selective', keys: locKeys, keys_secondary: { logic: 'and_any', keys: [] }, scan_depth: 'same_as_global' },
          position: { type: 'at_depth', role: 'system', depth: 3, order: 100 },
          content: `[LOC_DOSSIER // ${n.name}]${desc}${dangerTag}`,
          probability: 100, recursion: { prevent_incoming: false, prevent_outgoing: true, delay_until: null }
        });
      }
      for (const c of chars) {
        let exportDossier = c.dossier || '';
        let exportKeywords = Array.isArray(c.keywords) ? c.keywords : [];
        let hasUnsettled = false;
        if (!forceAll && Array.isArray(c.revisions) && c.revisions.length > 0) {
          const settledRevs = c.revisions.filter(r => isFloorSettledFor(r?.floorId, c));
          if (settledRevs.length < c.revisions.length) hasUnsettled = true;
          if (settledRevs.length > 0) {
            const latestRev = settledRevs[settledRevs.length - 1];
            exportDossier = latestRev.dossier || '';
            if (Array.isArray(latestRev.keywords) && latestRev.keywords.length > 0) exportKeywords = latestRev.keywords;
          }
        }
        const rawChronicle = Array.isArray(c.chronicle) ? c.chronicle : [];
        const exportChronicle = forceAll
          ? rawChronicle
          : rawChronicle.filter(ev => isFloorSettledFor(ev?.floorId, c));
        if (exportChronicle.length < rawChronicle.length) hasUnsettled = true;
        if (!hasUnsettled) fullySyncedChars.add(c);

        const chronicleLines = exportChronicle.length > 0
          ? `\n【近期经历】\n${exportChronicle.map(ev => `- [${ev.time || '近期'}] ${ev.text}`).join('\n')}`
          : '';
        entries.push({
          name: `[MVU_CHAR_${c.name}]`, enabled: true,
          strategy: { type: 'selective', keys: cleanCharKeywords(exportKeywords, c.name), keys_secondary: { logic: 'and_any', keys: [] }, scan_depth: 'same_as_global' },
          position: { type: 'at_depth', role: 'system', depth: 3, order: 102 },
          content: `[CHAR_DOSSIER // ${c.name}]\n${exportDossier}${chronicleLines}`,
          probability: 100, recursion: { prevent_incoming: false, prevent_outgoing: true, delay_until: null }
        });
      }

      // A-3/A-4: 若当前仅因最新层存在未定稿修订导致 hasUnsyncedSettled 为真，但导出载荷与上次写入完全一致，跳过无谓世界书 I/O（保持 syncedToWb=false 待下一轮定稿）
      const payloadRaw = JSON.stringify(entries);
      const payloadSig = `${shortHash(payloadRaw)}_${payloadRaw.length}`;
      if (!forceAll && !wbStructuralDirty && !isForeignBoundBook && atlasState.lastWbBookName && lastSyncedBookName === atlasState.lastWbBookName && payloadSig === lastSyncedPayloadSig) {
        for (const n of nodes) n.syncedToWb = fullySyncedNodes.has(n);
        for (const c of chars) c.syncedToWb = fullySyncedChars.has(c);
        return { written: false, syncedOk: true };
      }

      const book = await ensureAtlasBook(!noCreateBook && (hasAnyData || isForeignBoundBook || wbStructuralDirty));
      if (!book || !isOwner() || getChatScopeKey() !== snapScope) {
        if (!silent && isOwner() && getChatScopeKey() === snapScope) {
          notify('info', hasAnyData ? '未能获取聊天世界书，请确认已开启酒馆助手' : '当前还没有已探索的地点或角色可存入世界书');
        }
        return { written: false, syncedOk: false };
      }

      // 保留对旧版 [MVU_ATLAS_MAP] 的托管识别，并按条目 name 原地更新，保留原 uid 及用户手动调整的 enabled/order/probability
      const isManaged = (e) => {
        const nm = String(e?.name || '').trim();
        return nm === '[MVU_ATLAS_MAP]' || nm.startsWith('[MVU_LOC_') || nm.startsWith('[MVU_CHAR_');
      };
      const merge = (list) => {
        const srcList = Array.isArray(list) ? list : [];
        const desiredByName = new Map(entries.map(d => [d.name, d]));
        const matchedNames = new Set();
        const arr = [];
        let maxUid = srcList.reduce((m, e) => Math.max(m, Number(e?.uid) || 0), 0);

        for (const e of srcList) {
          if (!isManaged(e)) {
            arr.push(e);
            continue;
          }
          const nm = String(e?.name || '').trim();
          const desired = desiredByName.get(nm);
          if (!desired || matchedNames.has(nm)) continue; // 清理已过期/重复/旧版 [MVU_ATLAS_MAP] 托管条目
          matchedNames.add(nm);
          const mergedStrategy = isPlainObj(e.strategy)
            ? { ...e.strategy, keys: desired.strategy.keys }
            : desired.strategy;
          arr.push({
            ...e,
            name: desired.name,
            content: desired.content,
            strategy: mergedStrategy
          });
        }

        for (const d of entries) {
          if (matchedNames.has(d.name)) continue;
          maxUid += 1;
          arr.push({ uid: maxUid, ...d });
        }
        return arr;
      };
      if (typeof updateWorldbookWith === 'function') {
        await Promise.resolve(updateWorldbookWith(book, merge));
      } else if (typeof getWorldbook === 'function' && typeof replaceWorldbook === 'function') {
        const cur = await Promise.resolve(getWorldbook(book));
        if (!isOwner() || getChatScopeKey() !== snapScope) return { written: false, syncedOk: false };
        await Promise.resolve(replaceWorldbook(book, merge(cur)));
      }
      if (!isOwner() || getChatScopeKey() !== snapScope) return { written: false, syncedOk: false };
      for (const n of nodes) n.syncedToWb = fullySyncedNodes.has(n);
      for (const c of chars) c.syncedToWb = fullySyncedChars.has(c);
      wbStructuralDirty = false;
      lastSyncedPayloadSig = payloadSig;
      lastSyncedBookName = book;
      atlasState.lastWbBookName = book;
      const syncedLocCount = nodes.filter(n => !n.wbSkippedGeneric).length;
      atlasState.lastWbStatus = `已存入 ${syncedLocCount} 处地点 + ${chars.length} 位角色`;
      if (!skipSave) saveState();
      if (!silent) notify('success', atlasState.lastWbStatus);
      return { written: true, syncedOk: true };
    });
  }

  function syncWorldbook(forceAll = false, silent = false) {
    return syncWorldbookDetailed(forceAll, silent).then(res => Boolean(res?.written));
  }

  async function clearCurrentScope({ syncWb = true } = {}) {
    const scope = ensureScopeLoaded();
    if (hydrationPromise) {
      try { await hydrationPromise; } catch (_) {}
    }
    if (!isOwner() || getChatScopeKey() !== scope) return false;
    const resetTimers = () => {
      clearTimeout(localSaveTimer);
      localSaveTimer = null;
      localSaveDirty = false;
      localSaveDirtyScope = '';
      clearTimeout(chatBackupTimer);
      chatBackupTimer = null;
      pendingChatBackup = false;
    };
    resetTimers();
    hydrationReady = true;
    startedFromEmptyCache = false;
    const prevBookName = atlasState.lastWbBookName || '';
    atlasState = createEmptyAtlas(scope);
    rosterState = createEmptyRoster(scope);
    if (prevBookName) atlasState.lastWbBookName = prevBookName;
    mapView.selectedLoc = '';
    mapView.hasUserPanned = false;
    wbStructuralDirty = true;
    lastSyncedPayloadSig = '';
    lastSyncedBookName = '';
    branchWarnedBook = '';
    if (syncWb) {
      try { await syncWorldbookDetailed(false, true, { skipSave: true, noCreateBook: true }); } catch (_) {}
    }
    if (!isOwner() || getChatScopeKey() !== scope) return false;
    resetTimers();
    atlasState = createEmptyAtlas(scope);
    rosterState = createEmptyRoster(scope);
    wbStructuralDirty = false;
    lastSyncedPayloadSig = '';
    lastSyncedBookName = '';
    try {
      hostWin.localStorage.removeItem(ATLAS_PREFIX + scope);
      hostWin.localStorage.removeItem(ROSTER_PREFIX + scope);
    } catch (_) {}
    centerOnCurrentLoc();
    emitRosterChanged();
    if (extOpen) refreshModalOnDataChange();
    return true;
  }

/* ===== MODULE: 03-map-ui-and-events.js ===== */
  function pickFallbackCurrentLoc() {
    const remNodes = Object.values(atlasState.nodes);
    if (remNodes.length === 0) return '';
    remNodes.sort((a, b) => {
      const la = typeof a.lastFloor === 'number' ? a.lastFloor : (typeof a.bornFloor === 'number' ? a.bornFloor : -1);
      const lb = typeof b.lastFloor === 'number' ? b.lastFloor : (typeof b.bornFloor === 'number' ? b.bornFloor : -1);
      if (lb !== la) return lb - la;
      return (typeof b.bornFloor === 'number' ? b.bornFloor : -1) - (typeof a.bornFloor === 'number' ? a.bornFloor : -1);
    });
    return remNodes[0].name;
  }

  function centerOnCurrentLoc() {
    const cur = atlasState.nodes[atlasState.currentLoc];
    if (cur) { mapView.camX = cur.x * GRID_STEP_X; mapView.camY = cur.y * GRID_STEP_Y; mapView.selectedLoc = cur.name; }
    else { mapView.camX = 0; mapView.camY = 0; mapView.selectedLoc = ''; }
    mapView.zoom = 1.0;
    mapView.hasUserPanned = false;
  }

  // A-1: 动态读取 :root 皮肤变量，实现 Canvas 地图底色/连线/高亮与渲染引擎一键同肤
  function readAtlasThemeColors() {
    try {
      const cs = hostWin.getComputedStyle(hostDoc.documentElement);
      const pick = (k, fb) => (cs.getPropertyValue(k) || '').trim() || fb;
      return {
        bg: pick('--mvu-bg', '#050d08'),
        gold: pick('--mvu-gold', '#ffcc00'),
        goldHi: pick('--mvu-gold-hi', '#ffe97d'),
        cyan: pick('--mvu-cyan', '#38f2ff'),
        crimson: pick('--mvu-crimson', '#ff2e55'),
        txt: pick('--mvu-txt', '#f4fce8')
      };
    } catch (_) {
      return { bg: '#050d08', gold: '#ffcc00', goldHi: '#ffe97d', cyan: '#38f2ff', crimson: '#ff2e55', txt: '#f4fce8' };
    }
  }

  function formatMapNodeLabel(rawName, maxLen = 10) {
    const s = String(rawName || '').trim();
    if (s.length <= maxLen) return s;
    const parts = s.split(/[·•]+/).map(p => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      let picked = parts[parts.length - 1];
      for (let i = parts.length - 2; i >= 1; i--) {
        const cand = `${parts[i]}·${picked}`;
        if (cand.length <= maxLen) picked = cand;
        else break;
      }
      return picked.length > maxLen ? `${picked.slice(0, maxLen - 1)}…` : picked;
    }
    return `${s.slice(0, maxLen - 1)}…`;
  }

  function buildMapNodeLabels(nodeList) {
    const labelMap = new Map();
    const counts = new Map();
    for (const n of nodeList) {
      const base = formatMapNodeLabel(n.name, 10);
      labelMap.set(n.name, base);
      counts.set(base, (counts.get(base) || 0) + 1);
    }
    for (const n of nodeList) {
      const base = labelMap.get(n.name);
      if ((counts.get(base) || 0) <= 1) continue;
      const parts = String(n.name || '').trim().split(/[·•]+/).map(p => p.trim()).filter(Boolean);
      if (parts.length >= 2 && parts[0]) {
        const prefix = parts[0].slice(0, 2);
        const combined = `${prefix}·${base}`;
        labelMap.set(n.name, combined.length > 10 ? `${combined.slice(0, 9)}…` : combined);
      }
    }
    return labelMap;
  }

  function drawMap(canvas) {
    if (!extOpen || extMode !== 'atlas' || !canvas || !canvas.isConnected) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(120, Math.round(rect.width || 300)), h = Math.max(120, Math.round(rect.height || 220));
    const dpr = Math.min(hostWin.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const tc = readAtlasThemeColors();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = tc.bg;
    ctx.fillRect(0, 0, w, h);

    const cx = w / 2, cy = h / 2, z = mapView.zoom;
    const toScr = (gx, gy) => [cx + (gx * GRID_STEP_X - mapView.camX) * z, cy + (gy * GRID_STEP_Y - mapView.camY) * z];

    ctx.save();
    ctx.globalAlpha = 0.45;
    ctx.strokeStyle = tc.gold;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const e of atlasState.edges) {
      const a = atlasState.nodes[e.from], b = atlasState.nodes[e.to];
      if (!a || !b) continue;
      const [x1, y1] = toScr(a.x, a.y), [x2, y2] = toScr(b.x, b.y);
      ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    }
    ctx.stroke();
    ctx.restore();

    const nodeList = Object.values(atlasState.nodes);
    const nodeLabels = buildMapNodeLabels(nodeList);
    ctx.textAlign = 'center';
    for (const n of nodeList) {
      const [sx, sy] = toScr(n.x, n.y);
      if (sx < -90 || sx > w + 90 || sy < -40 || sy > h + 40) continue;
      const isCur = n.name === atlasState.currentLoc;
      const isSel = n.name === mapView.selectedLoc;
      const bm = BIOME_META[n.biome] || BIOME_META.landmark;

      if (isSel) {
        ctx.strokeStyle = tc.cyan;
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(sx, sy, 12.5, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = isCur ? tc.gold : (n.danger === 'danger' ? '#2c0b12' : bm.fill);
      ctx.strokeStyle = isCur ? tc.goldHi : (n.danger === 'danger' ? tc.crimson : bm.stroke);
      ctx.lineWidth = isCur ? 2.2 : 1.6;
      ctx.beginPath(); ctx.arc(sx, sy, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      ctx.font = '800 9px monospace';
      ctx.fillStyle = isCur ? tc.bg : (n.danger === 'danger' ? '#ff859d' : bm.stroke);
      ctx.fillText(bm.sym, sx, sy + 3);

      ctx.font = '700 11px monospace';
      ctx.fillStyle = isCur ? tc.gold : (isSel ? tc.cyan : tc.txt);
      const shortLbl = nodeLabels.get(n.name) || n.name;
      ctx.fillText(shortLbl, sx, sy + 22);
    }
  }

  // 事件驱动单帧合批重绘：拖拽/缩放时每帧至多画 1 次，静止后 0 帧空转，手机零耗电
  function requestMapDraw(canvas) {
    if (mapView.rafId || !extOpen || extMode !== 'atlas') return;
    mapView.rafId = hostWin.requestAnimationFrame(() => {
      mapView.rafId = null;
      drawMap(canvas);
    });
  }

  // A-3: 主动释放地图 Canvas 显存缓冲，防移动端高频开关图志弹窗泄漏显存
  function releaseAtlasCanvas() {
    if (!extBackdrop) return;
    for (const cv of extBackdrop.querySelectorAll('canvas')) {
      try { cv.width = 0; cv.height = 0; } catch (_) {}
    }
  }

  function refreshModalOnDataChange() {
    if (!extOpen) return;
    if (extMode === 'atlas' && activeAtlasUI && activeAtlasUI.canvas && activeAtlasUI.canvas.isConnected) {
      if (!mapView.selectedLoc || !atlasState.nodes[mapView.selectedLoc]) {
        mapView.selectedLoc = atlasState.currentLoc || Object.keys(atlasState.nodes)[0] || '';
      }
      activeAtlasUI.renderDetail();
      activeAtlasUI.updateInfo();
      if (activeAtlasUI.rosterTabBtn) {
        activeAtlasUI.rosterTabBtn.textContent = `♟ 角色(${Object.keys(rosterState.chars).length})`;
      }
      requestMapDraw(activeAtlasUI.canvas);
      return;
    }
    openModal(extMode);
  }

  function closeModal() {
    extOpen = false;
    activeAtlasUI = null;
    releaseAtlasCanvas();
    if (extBackdrop) extBackdrop.style.display = 'none';
    if (mapView.rafId) { hostWin.cancelAnimationFrame(mapView.rafId); mapView.rafId = null; }
  }

  function syncAtlasViewport() {
    if (!extBackdrop) return;
    const vv = hostWin.visualViewport;
    if (vv && vv.width > 0 && vv.height > 0) {
      extBackdrop.style.top = `${Math.round(vv.offsetTop)}px`;
      extBackdrop.style.left = `${Math.round(vv.offsetLeft)}px`;
      extBackdrop.style.width = `${Math.round(vv.width)}px`;
      extBackdrop.style.height = `${Math.round(vv.height)}px`;
    } else {
      extBackdrop.style.top = '0px';
      extBackdrop.style.left = '0px';
      extBackdrop.style.width = '100vw';
      extBackdrop.style.height = '100dvh';
    }
  }

  function buildAtlasShellCSS() {
    let savedPos = null;
    try { savedPos = JSON.parse(hostWin.localStorage.getItem(ATLAS_FAB_POS_KEY) || 'null'); } catch (_) {}
    const vw = hostWin.visualViewport?.width || hostWin.innerWidth || 360;
    const vh = hostWin.visualViewport?.height || hostWin.innerHeight || 640;
    let dockPos = 'right:8px;top:52vh;top:52dvh;';
    if (savedPos && typeof savedPos.yRatio === 'number' && Number.isFinite(savedPos.yRatio)) {
      const side = savedPos.side === 'left' ? 'left' : 'right';
      const yRatio = Math.max(0.06, Math.min(0.92, savedPos.yRatio));
      const left = side === 'left' ? 6 : Math.max(6, Math.round(vw - 114));
      const top = Math.max(12, Math.min(Math.round(vh - 40), Math.round(vh * yRatio)));
      dockPos = `left:${left}px;top:${top}px;right:auto;`;
    } else if (savedPos && typeof savedPos.left === 'number' && typeof savedPos.top === 'number') {
      dockPos = `left:${Math.min(Math.max(6, savedPos.left), Math.max(6, vw - 112))}px;top:${Math.min(Math.max(12, savedPos.top), Math.max(12, vh - 40))}px;right:auto;`;
    }
    return `
      :host { all:initial; font-family:"JetBrains Mono","PingFang SC",monospace; color:var(--mvu-txt,#f4fce8); font-size:12px; }
      * { box-sizing:border-box; }
      button { transition:transform 0.08s ease,filter 0.08s ease; }
      button:active:not(:disabled) { transform:scale(0.95); filter:brightness(1.22); }
      button:disabled { opacity:0.55; cursor:default; }
      .atlas-dock { position:fixed; ${dockPos} z-index:2147483001; display:flex; align-items:stretch; background:var(--mvu-bg,#050d08); border:1.5px solid var(--mvu-accent,#00ff66); border-radius:3px; overflow:hidden; opacity:0.78; pointer-events:auto; touch-action:none; user-select:none; box-shadow:0 2px 10px rgba(0,0,0,0.45); }
      .atlas-dock:active { opacity:1; }
      .atlas-dock-btn { appearance:none; -webkit-appearance:none; margin:0; min-height:32px; display:inline-flex; align-items:center; gap:3px; border:none; background:transparent; color:var(--mvu-txt,#f4fce8); padding:6px 9px; font-family:inherit; font-size:11px; font-weight:800; line-height:1; cursor:pointer; white-space:nowrap; touch-action:none; }
      .atlas-dock-btn + .atlas-dock-btn { border-left:1px solid rgba(0,255,102,0.35); color:var(--mvu-cyan,#38f2ff); }
      .mvu-atlas-toast-stack { position:fixed; top:calc(54px + env(safe-area-inset-top, 0px)); left:50vw; transform:translateX(-50%); z-index:2147483035; display:flex; flex-direction:column; gap:6px; width:min(90vw,360px); pointer-events:none; }
      .mvu-atlas-toast { pointer-events:auto; background:var(--mvu-toast-bg,rgba(5,14,9,0.96)); border:1.5px solid var(--mvu-gold,#ffcc00); border-left-width:4px; color:var(--mvu-txt,#f4fce8); padding:8px 11px; font-size:11.5px; font-weight:700; box-shadow:0 4px 16px rgba(0,0,0,0.65); }
      .mvu-atlas-toast-success { border-color:var(--mvu-accent,#00ff66); }
      .mvu-atlas-toast-warn { border-color:var(--mvu-gold,#ffcc00); color:var(--mvu-gold-hi,#ffe97d); }
      .mvu-atlas-toast-error { border-color:var(--mvu-crimson,#ff2e55); color:#ffb3c1; }
      .mvu-atlas-toast-info { border-color:var(--mvu-cyan,#38f2ff); }
      .mvu-atlas-toast.out { opacity:0; transition:opacity 0.16s ease; }
    `;
  }

  function clampDockPosition() {
    if (!extDock || !extDock.isConnected || extDock.style.display === 'none') return;
    const w = hostWin.visualViewport?.width || hostWin.innerWidth || 360;
    const h = hostWin.visualViewport?.height || hostWin.innerHeight || 640;
    const dw = extDock.offsetWidth || 108, dh = extDock.offsetHeight || 32;
    let savedPos = null;
    try { savedPos = JSON.parse(hostWin.localStorage.getItem(ATLAS_FAB_POS_KEY) || 'null'); } catch (_) {}
    if (savedPos && typeof savedPos.yRatio === 'number' && Number.isFinite(savedPos.yRatio)) {
      const side = savedPos.side === 'left' ? 'left' : 'right';
      const yRatio = Math.max(0.06, Math.min(0.92, savedPos.yRatio));
      const left = side === 'left' ? 6 : Math.max(6, Math.round(w - dw - 6));
      const top = Math.max(12, Math.min(Math.round(h - dh - 16), Math.round(h * yRatio)));
      extDock.style.left = `${left}px`;
      extDock.style.top = `${top}px`;
      extDock.style.right = 'auto';
      return;
    }
    const hasInlineLeft = Boolean(extDock.style.left && extDock.style.left !== 'auto');
    const hasSavedLeft = Boolean(savedPos && typeof savedPos.left === 'number' && typeof savedPos.top === 'number');
    if (!hasInlineLeft && !hasSavedLeft) return;
    const rawLeft = hasInlineLeft ? parseFloat(extDock.style.left) : savedPos.left;
    const rawTop = hasInlineLeft ? parseFloat(extDock.style.top) : savedPos.top;
    const side = (Number.isFinite(rawLeft) ? rawLeft : w) + dw / 2 < w / 2 ? 'left' : 'right';
    const left = side === 'left' ? 6 : Math.max(6, Math.round(w - dw - 6));
    const top = Math.min(Math.max(12, Number.isFinite(rawTop) ? Math.round(rawTop) : Math.round(h * 0.52)), Math.max(12, Math.round(h - dh - 16)));
    extDock.style.left = `${left}px`;
    extDock.style.top = `${top}px`;
    extDock.style.right = 'auto';
  }

  let standaloneDockFallback = false;
  let coreDockProbeTimer = null;
  function syncAtlasDockVisibility() {
    if (!extDock) return;
    const show = Boolean(atlasUiPrefs.showFloatingDock || (standaloneDockFallback && !hostWin.__MVU_CORE__));
    extDock.style.display = show ? 'flex' : 'none';
    if (show) clampDockPosition();
  }

  function bindDockDrag(dock) {
    let dragging = false, moved = false, isTouchDrag = false, lastTouchTs = 0, sx = 0, sy = 0, ol = 0, ot = 0, targetMode = 'atlas';
    const detach = () => {
      hostWin.removeEventListener('mousemove', onMM);
      hostWin.removeEventListener('mouseup', onEnd);
      hostWin.removeEventListener('touchmove', onTM);
      hostWin.removeEventListener('touchend', onEnd);
      hostWin.removeEventListener('touchcancel', onEnd);
      activeDockDragCleanup = null;
    };
    const start = (x, y, isTouch, ev) => {
      if (!isTouch && Date.now() - lastTouchTs < 500) return;
      const btn = ev?.target?.closest?.('[data-dock-mode]');
      targetMode = btn?.getAttribute('data-dock-mode') || 'atlas';
      const r = dock.getBoundingClientRect();
      dragging = true; moved = false; isTouchDrag = Boolean(isTouch); sx = x; sy = y; ol = r.left; ot = r.top;
      if (isTouch) {
        hostWin.addEventListener('touchmove', onTM, { passive: false });
        hostWin.addEventListener('touchend', onEnd);
        hostWin.addEventListener('touchcancel', onEnd);
      } else {
        hostWin.addEventListener('mousemove', onMM);
        hostWin.addEventListener('mouseup', onEnd);
      }
      activeDockDragCleanup = detach;
    };
    const move = (x, y, ev) => {
      if (!dragging) return;
      const dx = x - sx, dy = y - sy;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) moved = true;
      if (!moved) return;
      if (ev?.cancelable) ev.preventDefault();
      const w = hostWin.visualViewport?.width || hostWin.innerWidth || 360;
      const h = hostWin.visualViewport?.height || hostWin.innerHeight || 640;
      dock.style.left = `${Math.min(Math.max(6, ol + dx), Math.max(6, w - dock.offsetWidth - 6))}px`;
      dock.style.top = `${Math.min(Math.max(12, ot + dy), Math.max(12, h - dock.offsetHeight - 16))}px`;
      dock.style.right = 'auto';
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
        const r = dock.getBoundingClientRect();
        const side = (r.left + r.width / 2 < w / 2) ? 'left' : 'right';
        const yRatio = Math.max(0.06, Math.min(0.92, r.top / Math.max(1, h)));
        try { hostWin.localStorage.setItem(ATLAS_FAB_POS_KEY, JSON.stringify({ side, yRatio })); } catch (_) {}
        clampDockPosition();
      } else {
        openModal(targetMode);
      }
    };
    dock.addEventListener('touchstart', e => e.touches[0] && start(e.touches[0].clientX, e.touches[0].clientY, true, e), { passive: true });
    dock.addEventListener('mousedown', e => start(e.clientX, e.clientY, false, e));
  }

  function ensureAtlasHostMounted() {
    if (!hostDoc.body) return false;
    if (extRoot && extRoot.isConnected) { syncAtlasDockVisibility(); return true; }
    if (activeDockDragCleanup) activeDockDragCleanup();
    hostDoc.getElementById(EXT_ROOT_ID)?.remove();
    extRoot = hostDoc.createElement('div'); extRoot.id = EXT_ROOT_ID;
    extRoot.style.cssText = 'position:absolute;top:0;left:0;width:0;height:0;pointer-events:none;';
    extShadow = extRoot.attachShadow({ mode: 'open' });
    const st = hostDoc.createElement('style');
    st.textContent = buildAtlasShellCSS();
    extDock = hostDoc.createElement('div');
    extDock.className = 'atlas-dock';
    const dMap = hostDoc.createElement('button'); dMap.type = 'button'; dMap.className = 'atlas-dock-btn'; dMap.setAttribute('data-dock-mode', 'atlas'); dMap.textContent = '🗺️ 地图';
    const dRos = hostDoc.createElement('button'); dRos.type = 'button'; dRos.className = 'atlas-dock-btn'; dRos.setAttribute('data-dock-mode', 'roster'); dRos.textContent = '♟ 角色';
    extDock.append(dMap, dRos);
    syncAtlasDockVisibility();
    bindDockDrag(extDock);
    extBackdrop = hostDoc.createElement('div');
    extBackdrop.style.cssText = 'position:fixed;top:0;left:0;width:100vw;height:100vh;height:100dvh;box-sizing:border-box;z-index:2147483015;background:rgba(2,7,4,0.86);display:none;align-items:center;justify-content:center;pointer-events:auto;overscroll-behavior:contain;padding:calc(8px + env(safe-area-inset-top, 0px)) calc(8px + env(safe-area-inset-right, 0px)) calc(8px + env(safe-area-inset-bottom, 0px)) calc(8px + env(safe-area-inset-left, 0px));';
    extBackdrop.addEventListener('click', (e) => { if (Date.now() - extOpenedAt < 350) return; if (e.target === extBackdrop) closeModal(); });
    extShadow.append(st, extDock, extBackdrop);
    hostDoc.body.appendChild(extRoot);
    syncAtlasViewport();
    clampDockPosition();
    return true;
  }

  function openModal(mode = 'atlas') {
    ensureScopeLoaded();
    if (!hydrationReady) hydrateFromChatVarsAsync();
    if (!ensureAtlasHostMounted()) return;
    if (mapView.rafId) { hostWin.cancelAnimationFrame(mapView.rafId); mapView.rafId = null; }
    const prevBody = extBackdrop?.querySelector('[data-mvu-atlas-body]');
    const prevScrollTop = (extOpen && extMode === mode && prevBody) ? prevBody.scrollTop : 0;
    if (!extOpen) extOpenedAt = Date.now();
    extOpen = true; extMode = mode;
    syncAtlasViewport();
    extBackdrop.style.display = 'flex';
    const box = hostDoc.createElement('div');
    box.style.cssText = 'box-sizing:border-box;width:min(calc(100% - 4px),780px);max-width:100%;height:min(calc(100% - 4px),640px);max-height:calc(100% - 4px);overflow:hidden;background:var(--mvu-bg,#050d08);border:1.5px solid var(--mvu-gold,#ffcc00);color:var(--mvu-txt,#f4fce8);display:flex;flex-direction:column;font-family:monospace;font-size:12px;';

    const top = hostDoc.createElement('div');
    top.style.cssText = 'flex-shrink:0;display:flex;justify-content:space-between;align-items:center;gap:6px;padding:8px 10px;background:var(--mvu-panel-alpha,#08150d);border-bottom:1px solid var(--mvu-border,rgba(255,204,0,0.3));font-weight:800;color:var(--mvu-gold-hi,var(--mvu-gold,#ffe97d));';
    const topLeft = hostDoc.createElement('div');
    topLeft.style.cssText = 'display:flex;align-items:center;gap:8px;min-width:0;';
    if (typeof hostWin.__MVU_CORE__?.openTerminal === 'function') {
      const bBack = hostDoc.createElement('button');
      bBack.type = 'button';
      bBack.textContent = '← 返回中枢';
      bBack.style.cssText = 'appearance:none;min-height:32px;display:inline-flex;align-items:center;justify-content:center;background:var(--mvu-card,#0c1d13);color:var(--mvu-gold-hi,var(--mvu-gold,#ffe97d));border:1px solid var(--mvu-gold,#ffcc00);padding:6px 10px;cursor:pointer;font-family:inherit;font-size:11.5px;font-weight:800;flex-shrink:0;touch-action:manipulation;';
      bBack.addEventListener('click', () => { closeModal(); hostWin.__MVU_CORE__?.openTerminal?.('back'); });
      topLeft.appendChild(bBack);
    }
    const titleSp = hostDoc.createElement('span');
    titleSp.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
    titleSp.textContent = '🗺️ 地图与角色志';
    topLeft.appendChild(titleSp);
    const bCls = hostDoc.createElement('button');
    bCls.type = 'button';
    bCls.textContent = '✕ 关闭';
    bCls.style.cssText = 'appearance:none;min-height:32px;display:inline-flex;align-items:center;justify-content:center;background:rgba(255,46,85,0.2);color:#ff9eb0;border:1px solid var(--mvu-crimson,#ff2e55);padding:6px 10px;cursor:pointer;font-family:inherit;font-size:11.5px;font-weight:700;flex-shrink:0;touch-action:manipulation;';
    bCls.addEventListener('click', closeModal);
    const topRight = hostDoc.createElement('div');
    topRight.style.cssText = 'display:flex;align-items:center;gap:6px;flex-shrink:0;';
    if (typeof hostWin.__MVU_CORE__?.openTerminal === 'function') {
      const bGuide = hostDoc.createElement('button');
      bGuide.type = 'button';
      bGuide.textContent = '⚙️ 总控';
      bGuide.style.cssText = 'appearance:none;min-height:32px;display:inline-flex;align-items:center;justify-content:center;background:var(--mvu-card,#0c1d13);color:var(--mvu-cyan,#38f2ff);border:1px solid var(--mvu-cyan,#38f2ff);padding:6px 9px;cursor:pointer;font-family:inherit;font-size:11px;font-weight:700;flex-shrink:0;touch-action:manipulation;';
      bGuide.addEventListener('click', () => { closeModal(); hostWin.__MVU_CORE__?.openTerminal?.('guide'); });
      topRight.appendChild(bGuide);
    }
    topRight.appendChild(bCls);
    top.append(topLeft, topRight);
    box.appendChild(top);

    const tabRail = hostDoc.createElement('div');
    tabRail.style.cssText = 'display:flex;background:var(--mvu-inset,#030805);border-bottom:1px solid rgba(255,204,0,0.22);flex-shrink:0;';
    const bMap = hostDoc.createElement('button'); bMap.textContent = '🗺️ 探索地图';
    const bRos = hostDoc.createElement('button'); bRos.textContent = `♟ 角色(${Object.keys(rosterState.chars).length})`;
    const bSync = hostDoc.createElement('button'); bSync.textContent = '💾 同步世界书';
    const mkTabStyle = (active, accentCyan = false) => active
      ? 'flex:1;min-height:36px;border:none;background:var(--mvu-gold,#ffcc00);color:#050d08;padding:8px 4px;font-family:inherit;font-size:11.5px;font-weight:800;cursor:pointer;white-space:nowrap;touch-action:manipulation;'
      : `flex:1;min-height:36px;border:none;background:transparent;color:${accentCyan ? 'var(--mvu-cyan,#38f2ff)' : 'var(--mvu-mid,#9ec4ac)'};padding:8px 4px;font-family:inherit;font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap;touch-action:manipulation;`;
    bMap.type = 'button'; bMap.style.cssText = mkTabStyle(extMode === 'atlas');
    bRos.type = 'button'; bRos.style.cssText = mkTabStyle(extMode === 'roster');
    bSync.type = 'button'; bSync.style.cssText = mkTabStyle(false, true);
    bMap.addEventListener('click', () => { if (extMode !== 'atlas') openModal('atlas'); });
    bRos.addEventListener('click', () => { if (extMode !== 'roster') openModal('roster'); });
    bSync.addEventListener('click', async () => {
      bSync.disabled = true; bSync.textContent = '存入中…';
      try {
        await syncWorldbook(true, false);
        refreshModalOnDataChange();
      } finally {
        if (bSync.isConnected) { bSync.disabled = false; bSync.textContent = '💾 同步世界书'; }
      }
    });
    tabRail.append(bMap, bRos, bSync);
    box.appendChild(tabRail);

    const body = hostDoc.createElement('div');
    body.setAttribute('data-mvu-atlas-body', '1');
    body.style.cssText = 'flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:10px;display:flex;flex-direction:column;gap:8px;';

    if (extMode === 'atlas') {
      // A-2: 首次打开地图或尚未手动拖拽过视野时，自动聚焦当前所在地标
      if (!mapView.hasUserPanned && atlasState.currentLoc && atlasState.nodes[atlasState.currentLoc]) {
        centerOnCurrentLoc();
      }
      if (!mapView.selectedLoc || !atlasState.nodes[mapView.selectedLoc]) {
        mapView.selectedLoc = atlasState.currentLoc || Object.keys(atlasState.nodes)[0] || '';
      }
      const ctrl = hostDoc.createElement('div');
      ctrl.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;align-items:center;';
      const mkCtrlBtn = (lbl, fn) => {
        const b = hostDoc.createElement('button'); b.type = 'button'; b.textContent = lbl;
        b.style.cssText = 'appearance:none;min-height:32px;display:inline-flex;align-items:center;justify-content:center;background:var(--mvu-card,#0c1d13);color:var(--mvu-accent,#00ff66);border:1px solid var(--mvu-border,rgba(0,255,102,0.5));padding:5px 10px;cursor:pointer;font-family:inherit;font-size:11.5px;touch-action:manipulation;';
        b.addEventListener('click', fn);
        return b;
      };
      const cv = hostDoc.createElement('canvas');
      cv.style.cssText = 'width:100%;height:280px;flex-shrink:0;border:1px solid var(--mvu-border,rgba(0,255,102,0.25));cursor:grab;touch-action:none;user-select:none;';

      const detailCard = hostDoc.createElement('div');
      detailCard.style.cssText = 'background:var(--mvu-card,#0c1d13);border-left:3px solid var(--mvu-cyan,#38f2ff);padding:7px 9px;font-size:11.5px;line-height:1.45;color:var(--mvu-txt,#f4fce8);display:flex;flex-direction:column;gap:6px;';
      const detailText = hostDoc.createElement('div');
      detailText.style.cssText = 'white-space:pre-wrap;';
      const detailActRow = hostDoc.createElement('div');
      detailActRow.style.cssText = 'display:none;justify-content:flex-end;gap:6px;';
      const delLocBtn = hostDoc.createElement('button');
      delLocBtn.type = 'button';
      delLocBtn.textContent = '✕ 移除此地标';
      delLocBtn.style.cssText = 'appearance:none;min-height:32px;display:inline-flex;align-items:center;justify-content:center;background:rgba(255,46,85,0.16);color:#ff9eb0;border:1px solid var(--mvu-crimson,#ff2e55);padding:5px 10px;cursor:pointer;font-family:inherit;font-size:11px;touch-action:manipulation;';
      detailActRow.appendChild(delLocBtn);
      detailCard.append(detailText, detailActRow);

      const info = hostDoc.createElement('div');
      info.style.cssText = 'color:var(--mvu-mid,#9ec4ac);font-size:11px;line-height:1.45;';
      const updateInfoText = () => {
        info.textContent = `当前位置: ${atlasState.currentLoc || '尚未记录'} | 已探索地点: ${Object.keys(atlasState.nodes).length} | ${atlasState.lastWbStatus}`;
      };

      let delLocArmedTarget = '';
      let delLocTimer = null;
      const resetDelLocBtn = () => {
        delLocArmedTarget = '';
        clearTimeout(delLocTimer);
        delLocTimer = null;
        if (delLocBtn.isConnected && !delLocBtn.disabled) delLocBtn.textContent = '✕ 移除此地标';
      };

      const renderSelectedDetail = () => {
        if (delLocArmedTarget && delLocArmedTarget !== mapView.selectedLoc) resetDelLocBtn();
        const nd = atlasState.nodes[mapView.selectedLoc];
        if (!nd) {
          resetDelLocBtn();
          detailText.textContent = '点选地图节点查看地标详情（单指拖动 / 双指缩放）';
          detailActRow.style.display = 'none';
          return;
        }
        const bm = BIOME_META[nd.biome] || BIOME_META.landmark;
        const tags = [
          nd.name === atlasState.currentLoc ? '当前所在' : '',
          bm.label,
          nd.danger === 'danger' ? '⚠曾发生战斗' : '',
          nd.syncedToWb ? '已入世界书' : (nd.wbSkippedGeneric ? '通用地名(仅地图显示)' : '待下轮定稿')
        ].filter(Boolean).join(' · ');
        const desc = nd.summary ? `\n地点笔记：${nd.summary}` : '\n地点笔记：（暂无记录）';
        detailText.textContent = `◈ ${nd.name} [${tags}]\n记录时间：${nd.lastTime || nd.firstTime || '未知'}${desc}`;
        detailActRow.style.display = 'flex';
      };
      delLocBtn.addEventListener('click', async () => {
        if (delLocBtn.disabled) return;
        const targetName = mapView.selectedLoc;
        if (!targetName || !atlasState.nodes[targetName]) return;
        if (delLocArmedTarget !== targetName) {
          delLocArmedTarget = targetName;
          delLocBtn.textContent = '⚠ 再点一次确认移除';
          clearTimeout(delLocTimer);
          delLocTimer = setTimeout(resetDelLocBtn, 3000);
          return;
        }
        resetDelLocBtn();
        const snapScope = getChatScopeKey();
        delLocBtn.disabled = true;
        delLocBtn.textContent = '移除中…';
        try {
          delete atlasState.nodes[targetName];
          atlasState.edges = atlasState.edges.filter(e => e.from !== targetName && e.to !== targetName);
          if (atlasState.currentLoc === targetName) atlasState.currentLoc = pickFallbackCurrentLoc();
          mapView.selectedLoc = atlasState.currentLoc || Object.keys(atlasState.nodes)[0] || '';
          wbStructuralDirty = true;
          lastSyncedPayloadSig = '';
          saveState(false, true);
          renderSelectedDetail();
          updateInfoText();
          requestMapDraw(cv);
          await syncWorldbook(false, true);
          if (!isOwner() || getChatScopeKey() !== snapScope) return;
          if (activeAtlasUI && activeAtlasUI.canvas === cv && cv.isConnected) {
            renderSelectedDetail();
            updateInfoText();
          }
          notify('info', `已移除地标「${targetName}」`);
        } finally {
          if (delLocBtn.isConnected) {
            delLocBtn.disabled = false;
            if (!delLocArmedTarget) delLocBtn.textContent = '✕ 移除此地标';
          }
        }
      });

      const zoomBadge = hostDoc.createElement('span');
      zoomBadge.style.cssText = 'color:var(--mvu-mid,#9ec4ac);font-size:11px;font-weight:700;min-width:38px;text-align:center;';
      const syncZoomBadge = () => { zoomBadge.textContent = `${Math.round(mapView.zoom * 100)}%`; };
      syncZoomBadge();
      const dockToggleBtn = mkCtrlBtn(atlasUiPrefs.showFloatingDock ? '📌 独立浮标:开' : '📌 独立浮标:关', () => {
        atlasUiPrefs.showFloatingDock = !atlasUiPrefs.showFloatingDock;
        saveAtlasUiPrefs(atlasUiPrefs);
        syncAtlasDockVisibility();
        dockToggleBtn.textContent = atlasUiPrefs.showFloatingDock ? '📌 独立浮标:开' : '📌 独立浮标:关';
        notify('info', `地图/角色独立悬浮快捷钮：已${atlasUiPrefs.showFloatingDock ? '显示' : '隐藏'}`);
      });
      ctrl.append(
        mkCtrlBtn('＋ 放大', () => { mapView.zoom = Math.min(2.4, +(mapView.zoom * 1.2).toFixed(2)); syncZoomBadge(); requestMapDraw(cv); }),
        zoomBadge,
        mkCtrlBtn('－ 缩小', () => { mapView.zoom = Math.max(0.45, +(mapView.zoom / 1.2).toFixed(2)); syncZoomBadge(); requestMapDraw(cv); }),
        mkCtrlBtn('⌖ 回到当前', () => { centerOnCurrentLoc(); syncZoomBadge(); renderSelectedDetail(); requestMapDraw(cv); notify('info', atlasState.currentLoc ? `已定位：${atlasState.currentLoc}` : '暂无当前位置记录'); }),
        dockToggleBtn
      );

      const activePointers = new Map();
      let dragging = false, moved = false, pinched = false, activePtrId = null, sx0 = 0, sy0 = 0, lx = 0, ly = 0;
      let pinchStartDist = 0, pinchStartZoom = 1.0;
      const getPinchDist = () => {
        const pts = [...activePointers.values()];
        if (pts.length < 2) return 0;
        return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      };
      cv.addEventListener('pointerdown', (e) => {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        try { cv.setPointerCapture(e.pointerId); } catch (_) {}
        if (activePointers.size === 1) {
          dragging = true; moved = false; pinched = false; activePtrId = e.pointerId;
          sx0 = lx = e.clientX; sy0 = ly = e.clientY;
        } else if (activePointers.size === 2) {
          dragging = false; moved = true; pinched = true; activePtrId = null;
          pinchStartDist = Math.max(10, getPinchDist());
          pinchStartZoom = mapView.zoom;
        }
      });
      cv.addEventListener('pointermove', (e) => {
        if (!activePointers.has(e.pointerId)) return;
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (activePointers.size >= 2) {
          const dist = getPinchDist();
          if (pinchStartDist > 0 && dist > 0) {
            mapView.zoom = Math.min(2.4, Math.max(0.45, +(pinchStartZoom * (dist / pinchStartDist)).toFixed(2)));
            syncZoomBadge();
            requestMapDraw(cv);
          }
          return;
        }
        if (!dragging || e.pointerId !== activePtrId) return;
        if (!moved && (Math.abs(e.clientX - sx0) > 6 || Math.abs(e.clientY - sy0) > 6)) moved = true;
        if (!moved) return;
        mapView.hasUserPanned = true;
        mapView.camX -= (e.clientX - lx) / mapView.zoom;
        mapView.camY -= (e.clientY - ly) / mapView.zoom;
        lx = e.clientX; ly = e.clientY;
        requestMapDraw(cv);
      });
      const endDrag = (e) => {
        activePointers.delete(e.pointerId);
        try { cv.releasePointerCapture(e.pointerId); } catch (_) {}
        if (activePointers.size === 1) {
          const [[remainId, pt]] = activePointers.entries();
          dragging = true; moved = true; activePtrId = remainId;
          lx = pt.x; ly = pt.y;
          return;
        }
        const wasClick = !pinched && dragging && !moved && e.type === 'pointerup' && e.pointerId === activePtrId;
        dragging = false; activePtrId = null;
        if (activePointers.size === 0) pinched = false;
        if (wasClick) {
          const rect = cv.getBoundingClientRect();
          const px = e.clientX - rect.left;
          const py = e.clientY - rect.top;
          const cx = rect.width / 2, cy = rect.height / 2, z = mapView.zoom;
          let best = null, bestDist = 30;
          for (const n of Object.values(atlasState.nodes)) {
            const nx = cx + (n.x * GRID_STEP_X - mapView.camX) * z;
            const ny = cy + (n.y * GRID_STEP_Y - mapView.camY) * z;
            const dist = Math.hypot(px - nx, py - ny);
            if (dist < bestDist) { bestDist = dist; best = n; }
          }
          if (best) {
            mapView.selectedLoc = best.name;
            renderSelectedDetail();
            requestMapDraw(cv);
          }
        }
      };
      cv.addEventListener('pointerup', endDrag);
      cv.addEventListener('pointercancel', endDrag);
      cv.addEventListener('wheel', (e) => {
        e.preventDefault();
        mapView.zoom = Math.min(2.4, Math.max(0.45, +(mapView.zoom * (e.deltaY < 0 ? 1.1 : 0.9)).toFixed(2)));
        syncZoomBadge();
        requestMapDraw(cv);
      }, { passive: false });

      const legendBar = hostDoc.createElement('div');
      legendBar.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap;font-size:10.5px;color:var(--mvu-mid,#9ec4ac);padding:2px 2px 0;';
      legendBar.textContent = '图例：● 金点=当前位置  ● 红框=曾交锋  ○ 蓝圈=已选中  ·  单指拖动 / 双指缩放';
      updateInfoText();
      renderSelectedDetail();
      body.append(ctrl, cv, legendBar, detailCard, info);
      box.appendChild(body);
      releaseAtlasCanvas();
      extBackdrop.replaceChildren(box);
      activeAtlasUI = { canvas: cv, renderDetail: renderSelectedDetail, updateInfo: updateInfoText, rosterTabBtn: bRos };
      requestMapDraw(cv);
      return;
    } else {
      activeAtlasUI = null;
      const chars = Object.values(rosterState.chars);
      const pendingKeys = isPlainObj(rosterState.pendingLore) ? Object.keys(rosterState.pendingLore) : [];
      const rosterTip = hostDoc.createElement('div');
      rosterTip.style.cssText = 'background:var(--mvu-panel-alpha,#08150d);border-left:3px solid var(--mvu-gold,#ffcc00);padding:6px 9px;color:var(--mvu-mid,#9ec4ac);font-size:10.5px;line-height:1.5;';
      rosterTip.textContent = '新登场角色将于下轮发消息时定稿写入专属世界书（防止重抽草稿污染）；启用「📌 永久保留」可锁定档案，回档删楼亦不移除。';
      body.appendChild(rosterTip);
      if (!chars.length) {
        const empty = hostDoc.createElement('div');
        empty.style.cssText = 'color:var(--mvu-mid,#9ec4ac);padding:8px;';
        empty.textContent = '暂无已收录角色（当重要人物首次登场并弹出档案卡时会自动收入，也可点击卡片右上角手动存入）';
        body.appendChild(empty);
      }
      for (const c of chars) {
        const card = hostDoc.createElement('div');
        card.style.cssText = `background:var(--mvu-card,#0c1d13);border-left:3px solid ${c.wbLocked ? 'var(--mvu-gold,#ffcc00)' : 'var(--mvu-accent,#00ff66)'};padding:8px;display:flex;flex-direction:column;gap:5px;`;
        const head = hostDoc.createElement('div');
        head.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;';
        const title = hostDoc.createElement('b');
        title.style.color = 'var(--mvu-gold-hi,var(--mvu-gold,#ffe97d))';
        const lockBadge = c.wbLocked ? ' · 📌永久保留' : '';
        const syncBadge = c.syncedToWb ? ' · 已入世界书' : ' · 待下轮定稿';
        title.textContent = `【${c.name}】关键词: ${(c.keywords || []).join(', ')}${lockBadge}${syncBadge}`;
        const btnWrap = hostDoc.createElement('div');
        btnWrap.style.cssText = 'display:flex;gap:5px;flex-shrink:0;';
        const lockBtn = hostDoc.createElement('button');
        lockBtn.type = 'button';
        lockBtn.textContent = c.wbLocked ? '🔓 取消保留' : '📌 永久保留';
        lockBtn.style.cssText = 'appearance:none;min-height:32px;display:inline-flex;align-items:center;justify-content:center;background:var(--mvu-inset,#08150d);color:var(--mvu-cyan,#38f2ff);border:1px solid var(--mvu-cyan,#38f2ff);padding:5px 10px;cursor:pointer;font-family:inherit;font-size:11px;touch-action:manipulation;';
        lockBtn.addEventListener('click', async () => {
          if (lockBtn.disabled) return;
          const snapScope = getChatScopeKey();
          const willLock = !c.wbLocked;
          lockBtn.disabled = true;
          lockBtn.textContent = '同步中…';
          try {
            if (!willLock) {
              c.wbLocked = false;
              c.wbLockedFloor = null;
            } else {
              const realLatest = await getLatestFloorId();
              if (!isOwner() || getChatScopeKey() !== snapScope) return;
              c.wbLocked = true;
              c.wbLockedFloor = realLatest >= 0 ? realLatest : atlasState.lastFloorId;
            }
            c.syncedToWb = false;
            wbStructuralDirty = true;
            lastSyncedPayloadSig = '';
            saveState(false, true);
            await syncWorldbook(false, true);
            if (!isOwner() || getChatScopeKey() !== snapScope) return;
            if (extOpen && extMode === 'roster') openModal('roster');
            notify('success', willLock ? `已永久保留「${c.name}」并同步世界书` : `已取消「${c.name}」永久保留`);
          } finally {
            if (lockBtn.isConnected) {
              lockBtn.disabled = false;
              lockBtn.textContent = c.wbLocked ? '🔓 取消保留' : '📌 永久保留';
            }
          }
        });
        const delBtn = hostDoc.createElement('button');
        delBtn.type = 'button'; delBtn.textContent = '✕ 移除';
        delBtn.style.cssText = 'appearance:none;min-height:32px;display:inline-flex;align-items:center;justify-content:center;background:rgba(255,46,85,0.16);color:#ff9eb0;border:1px solid var(--mvu-crimson,#ff2e55);padding:5px 10px;cursor:pointer;font-family:inherit;font-size:11px;touch-action:manipulation;';
        let delCharArmed = false;
        let delCharTimer = null;
        delBtn.addEventListener('click', async () => {
          if (delBtn.disabled) return;
          if (!delCharArmed) {
            delCharArmed = true;
            delBtn.textContent = '⚠ 确认移除?';
            clearTimeout(delCharTimer);
            delCharTimer = setTimeout(() => { delCharArmed = false; if (delBtn.isConnected && !delBtn.disabled) delBtn.textContent = '✕ 移除'; }, 3000);
            return;
          }
          clearTimeout(delCharTimer);
          delCharArmed = false;
          const snapScope = getChatScopeKey();
          const removedName = c.name;
          delBtn.disabled = true;
          delBtn.textContent = '移除中…';
          try {
            delete rosterState.chars[removedName];
            wbStructuralDirty = true;
            lastSyncedPayloadSig = '';
            saveState(false, true);
            emitRosterChanged();
            await syncWorldbook(false, true);
            if (!isOwner() || getChatScopeKey() !== snapScope) return;
            if (extOpen && extMode === 'roster') openModal('roster');
            notify('info', `已移除角色「${removedName}」`);
          } finally {
            if (delBtn.isConnected) {
              delBtn.disabled = false;
              delBtn.textContent = '✕ 移除';
            }
          }
        });
        btnWrap.append(lockBtn, delBtn);
        head.append(title, btnWrap);
        const dossierEl = hostDoc.createElement('div');
        dossierEl.style.cssText = 'white-space:pre-wrap;color:var(--mvu-txt,#f4fce8);font-size:11.5px;line-height:1.45;';
        dossierEl.textContent = c.dossier || '';
        card.append(head, dossierEl);
        if (Array.isArray(c.chronicle) && c.chronicle.length > 0) {
          const chrEl = hostDoc.createElement('div');
          chrEl.style.cssText = 'border-top:1px dashed rgba(255,204,0,0.28);padding-top:5px;color:var(--mvu-cyan,#38f2ff);font-size:11px;white-space:pre-wrap;';
          chrEl.textContent = `【近期经历】\n${c.chronicle.map(ev => `- [${ev.time || '近期'}] ${ev.text}`).join('\n')}`;
          card.appendChild(chrEl);
        }
        body.appendChild(card);
      }
      if (pendingKeys.length > 0) {
        const pCard = hostDoc.createElement('div');
        pCard.style.cssText = 'background:var(--mvu-panel-alpha,#08150d);border-left:3px solid var(--mvu-cyan,#38f2ff);padding:8px;color:var(--mvu-mid,#9ec4ac);font-size:11px;white-space:pre-wrap;';
        pCard.textContent = `⏳ 暂存的角色经历（${pendingKeys.join('、')}）—— 待该角色正式建档后自动合并`;
        body.appendChild(pCard);
      }
    }
    box.appendChild(body);
    releaseAtlasCanvas();
    extBackdrop.replaceChildren(box);
    if (prevScrollTop > 0) body.scrollTop = prevScrollTop;
  }

  function stripMdKeyPrefix(s) {
    return String(s || '')
      .replace(/^(?:[-*+]\s+|[•▪▸▶]\s*)+/, '')
      .replace(/^(\*\*|__|[*_`])\s*([^:*：`|\n]{1,12}?)\s*\1\s*([:：])/, '$2$3')
      .replace(/^(\*\*|__|[*_`])\s*([^:*：`|\n]{1,12}?)\s*([:：])\s*\1/, '$2$3')
      .replace(/^([^\s:*：`|\n]{1,12})\s+([:：])/, '$1$2')
      .trim();
  }

  async function saveChar(rawText, options = {}) {
    const snapScope = ensureScopeLoaded();
    const lines = String(rawText || '').split(/\r?\n/).map(s => stripMdKeyPrefix(s.trim())).filter(Boolean);
    let name = '';
    let rawKeywords = '';
    for (const l of lines) {
      let m;
      if (!name && (m = l.match(/^目标[:：]\s*(.+)$/))) {
        const rawTarget = m[1].replace(/\*\*|__|`/g, '').trim();
        const stripped = rawTarget.replace(/\s*[\[【（(][^\]】）)]*[\]】）)]\s*/g, '').trim();
        if (stripped) {
          name = stripped;
        } else {
          const innerParts = [...rawTarget.matchAll(/[\[【（(]([^\]】）)]+)[\]】）)]/g)]
            .map(x => x[1].trim())
            .filter(t => t && !/^(?:友方|敌方|敌对|中立|阵营|NPC|平民)$/i.test(t));
          name = innerParts[0] || rawTarget.replace(/[\[【（(\]】）)]/g, '').trim();
        }
      } else if ((m = l.match(/^触发词[:：]\s*(.+)$/))) {
        rawKeywords = m[1].replace(/\*\*|__|`/g, '').trim();
      }
    }
    if (!name) name = `角色_${Date.now().toString(36).slice(-4)}`;
    const coreName = parseKeyMeta(name).core || name;
    const existingKey = findRosterCharKey(name, false);
    const targetKey = existingKey || coreName;
    const prev = rosterState.chars[targetKey];
    const keywords = cleanCharKeywords(rawKeywords || prev?.keywords || [], targetKey);
    const nextDossier = lines.join('\n');

    const incomingFloor = typeof options.floorId === 'number' ? options.floorId : null;
    const nextBornFloor = prev && typeof prev.bornFloor === 'number'
      ? (incomingFloor !== null ? Math.min(prev.bornFloor, incomingFloor) : prev.bornFloor)
      : incomingFloor;
    const nextWbLocked = Boolean(prev?.wbLocked || options.manual);
    let nextWbLockedFloor = typeof prev?.wbLockedFloor === 'number' ? prev.wbLockedFloor : null;
    if (options.manual) {
      const realLatest = await getLatestFloorId();
      if (!isOwner() || getChatScopeKey() !== snapScope) return { name: targetKey, keywords, synced: false };
      const fallbackCap = realLatest >= 0 ? realLatest : atlasState.lastFloorId;
      const lockCap = incomingFloor !== null ? incomingFloor : fallbackCap;
      nextWbLockedFloor = nextWbLockedFloor !== null ? Math.max(nextWbLockedFloor, lockCap) : lockCap;
    }

    // 自动提取并合并 pendingLore 中暂存的该角色经历（支持精确核心名与唯一简称合并）
    let pendingList = [];
    if (isPlainObj(rosterState.pendingLore)) {
      const otherCores = Object.keys(rosterState.chars)
        .filter(k => k !== targetKey)
        .map(k => parseKeyMeta(k).core);
      for (const pk of Object.keys(rosterState.pendingLore)) {
        const isExact = pk === coreName || pk === targetKey;
        const isUniqueSub = !isExact && coreName.length >= 2 && pk.length >= 2
          && (coreName.includes(pk) || pk.includes(coreName))
          && !otherCores.some(oc => oc && (oc === pk || oc.includes(pk) || pk.includes(oc)));
        if ((isExact || isUniqueSub) && Array.isArray(rosterState.pendingLore[pk])) {
          pendingList = mergeChronicleEntries(pendingList, rosterState.pendingLore[pk]);
          delete rosterState.pendingLore[pk];
        }
      }
    }
    const nextChronicle = mergeChronicleEntries(prev?.chronicle, pendingList);

    const unchanged = Boolean(
      prev &&
      prev.dossier === nextDossier &&
      JSON.stringify(prev.keywords || []) === JSON.stringify(keywords) &&
      prev.bornFloor === nextBornFloor &&
      Boolean(prev.wbLocked) === nextWbLocked &&
      pendingList.length === 0
    );
    if (unchanged && options.skipWbSync) {
      return { name: targetKey, keywords, synced: Boolean(prev.syncedToWb), unchanged: true };
    }

    let nextRevisions = Array.isArray(prev?.revisions) ? prev.revisions.slice() : [];
    if (prev && nextRevisions.length === 0 && typeof prev.bornFloor === 'number' && prev.dossier) {
      nextRevisions.push({ floorId: prev.bornFloor, dossier: prev.dossier, keywords: Array.isArray(prev.keywords) ? prev.keywords.slice() : [] });
    }
    if (incomingFloor !== null) {
      nextRevisions = upsertRevision(nextRevisions, { floorId: incomingFloor, dossier: nextDossier, keywords: keywords.slice() });
    }

    const latestRev = (incomingFloor !== null && nextRevisions.length > 0) ? nextRevisions[nextRevisions.length - 1] : null;
    const activeDossier = latestRev ? latestRev.dossier : nextDossier;
    const activeKeywords = (latestRev && Array.isArray(latestRev.keywords) && latestRev.keywords.length > 0) ? latestRev.keywords : keywords;

    rosterState.chars[targetKey] = {
      name: targetKey,
      keywords: activeKeywords,
      dossier: activeDossier,
      chronicle: nextChronicle,
      revisions: nextRevisions,
      bornFloor: nextBornFloor,
      wbLocked: nextWbLocked,
      wbLockedFloor: nextWbLockedFloor,
      updatedAt: Date.now(),
      syncedToWb: false
    };
    saveState(false, Boolean(options.manual));
    emitRosterChanged();
    if (options.skipWbSync) {
      return { name: targetKey, keywords, synced: false, deferred: true };
    }
    // 使用 forceAll=false：手动存入的角色已置 wbLocked=true 会立刻同步，同时不击穿当前前沿层其他未定稿地标/角色的防剧透保护
    const wbRes = await syncWorldbookDetailed(false, true);
    if (!isOwner() || getChatScopeKey() !== snapScope) return { name: targetKey, keywords, synced: false };
    const curChar = rosterState.chars[targetKey];
    const synced = Boolean(
      curChar?.syncedToWb ||
      (options.manual && curChar?.wbLocked && wbRes?.syncedOk)
    );
    return { name: targetKey, keywords, synced };
  }

  const getRosterNames = () => { ensureScopeLoaded(); return Object.keys(rosterState.chars || {}); };
  const onPageFlush = () => { if (isOwner()) flushLocalSave(); };
  hostWin.addEventListener('pagehide', onPageFlush);
  hostWin.addEventListener('beforeunload', onPageFlush);

  if (typeof eventOn === 'function' && typeof tavern_events !== 'undefined' && tavern_events.CHAT_CHANGED) {
    const evName = tavern_events.CHAT_CHANGED;
    const onChatChanged = () => {
      if (!isOwner()) return;
      flushLocalSave();
      clearTimeout(chatBackupTimer);
      if (extOpen) closeModal();
      loadState(true);
      const targetScope = loadedScopeKey;
      centerOnCurrentLoc();
      emitRosterChanged();
      hydrateFromChatVarsAsync().then(() => {
        if (isOwner() && getChatScopeKey() === targetScope) syncWorldbook(false, true);
      });
    };
    const maybeUnsub = eventOn(evName, onChatChanged);
    unsubs.push(() => {
      try {
        if (typeof maybeUnsub === 'function') maybeUnsub();
        else if (typeof eventRemoveListener === 'function') eventRemoveListener(evName, onChatChanged);
      } catch (_) {}
    });
  }

  let hookedCoreRef = null;
  const coreUnsubs = [];
  function clearCoreHooks() {
    while (coreUnsubs.length) { try { coreUnsubs.pop()(); } catch (_) {} }
    hookedCoreRef = null;
  }
  function tryHookCoreBus() {
    const core = hostWin.__MVU_CORE__;
    if (!core?.on || hookedCoreRef === core) return;
    clearCoreHooks();
    hookedCoreRef = core;
    coreUnsubs.push(core.on('floor_pruned', (p) => {
      if (!isOwner() || !p) return;
      pruneGhost(p.maxFloor, Boolean(p.inclusive), p.scope || 'all');
    }));
    coreUnsubs.push(core.on('floor_shifted', (p) => {
      if (!isOwner() || !p) return;
      shiftFloors(p.fromOldFloor, p.delta, p.delStart ?? null);
    }));
    coreUnsubs.push(core.on('floor_stat_recorded', (p) => {
      if (!isOwner() || !p) return;
      recordStat(p.statData, p.floorId, p.isFrontier !== false, p.prevLoc ?? null, Boolean(p.batchMode));
    }));
    coreUnsubs.push(core.on('char_cards_extracted', async (p) => {
      if (!isOwner() || !p || !Array.isArray(p.cards)) return { changed: false };
      let changed = false;
      for (const rawCard of p.cards) {
        const res = await saveChar(rawCard, { skipWbSync: p.skipWbSync !== false, floorId: p.floorId });
        if (res && !res.unchanged) changed = true;
      }
      return { changed };
    }));
    coreUnsubs.push(core.on('lore_emitted', (p) => {
      if (!isOwner() || !p || !Array.isArray(p.events)) return;
      for (const ev of p.events) appendLore(ev.name, ev.text, p.time, p.floorId);
    }));
    coreUnsubs.push(core.on('wb_sync_requested', async (p) => {
      if (!isOwner()) return false;
      return await syncWorldbook(Boolean(p?.forceAll), p?.silent !== false);
    }));
    coreUnsubs.push(core.on('floor_settled', () => {
      if (!isOwner()) return;
      if (extOpen) refreshModalOnDataChange();
    }));
    if (typeof core.registerTerminalAction === 'function') {
      coreUnsubs.push(core.registerTerminalAction('atlas', {
        label: '🗺️ 地图', slot: 'rail', order: 10,
        onClick: () => openModal('atlas')
      }));
      coreUnsubs.push(core.registerTerminalAction('roster', {
        label: '♟ 角色', slot: 'rail', order: 20,
        onClick: () => openModal('roster')
      }));
    }
    if (typeof core.registerRosterProvider === 'function') {
      coreUnsubs.push(core.registerRosterProvider({ getRosterNames, saveChar }));
    }
    if (typeof core.registerBackupKey === 'function') {
      coreUnsubs.push(core.registerBackupKey(ATLAS_UI_PREFS_KEY, {
        label: '地图与角色志偏好 (Atlas)',
        onImport: (_val, meta) => reloadAtlasUiPrefsFromStorage(meta?.ts || 0)
      }));
    }
    clearTimeout(coreDockProbeTimer);
    coreDockProbeTimer = null;
    standaloneDockFallback = false;
    syncAtlasDockVisibility();
    const snapScope = ensureScopeLoaded();
    Promise.resolve().then(async () => {
      if (!hydrationReady) await hydrateFromChatVarsAsync();
      if (!isOwner() || getChatScopeKey() !== snapScope) return;
      if (Object.keys(atlasState.nodes).length === 0 && (await getLatestFloorId()) === 0) {
        const l0Stat = await core.getStat?.(0);
        if (isOwner() && getChatScopeKey() === snapScope && isPlainObj(l0Stat)) {
          recordStat(l0Stat, 0, true);
        }
      }
    }).catch(() => {});
  }
  function onCoreReady() { if (isOwner()) tryHookCoreBus(); }
  function onSuiteConfigImported(ev) {
    if (!isOwner()) return;
    const keys = ev?.detail?.keys;
    if (!Array.isArray(keys) || keys.includes(ATLAS_UI_PREFS_KEY)) {
      reloadAtlasUiPrefsFromStorage(ev?.detail?.ts || 0);
    }
  }
  function onAtlasVisualViewportChange() {
    if (!isOwner()) return;
    syncAtlasViewport();
    clampDockPosition();
  }
  function onAtlasResize() {
    if (!isOwner()) return;
    syncAtlasViewport();
    clampDockPosition();
    if (extOpen && extMode === 'atlas' && activeAtlasUI?.canvas) {
      requestMapDraw(activeAtlasUI.canvas);
    }
  }
  hostWin.addEventListener('mvu:core-ready', onCoreReady);
  hostWin.addEventListener('mvu:suite-config-imported', onSuiteConfigImported);
  hostWin.addEventListener('resize', onAtlasResize);
  hostWin.addEventListener('orientationchange', onAtlasResize);
  if (hostWin.visualViewport) {
    hostWin.visualViewport.addEventListener('resize', onAtlasVisualViewportChange);
    hostWin.visualViewport.addEventListener('scroll', onAtlasVisualViewportChange);
  }

  hostWin.__MVU_MAP_ATLAS__ = {
    version: EXT_VER,
    recordStat,
    pruneGhost,
    shiftFloors,
    appendLore,
    syncWorldbook,
    clearCurrentScope,
    openModal,
    saveChar,
    getRosterNames,
    onFloorSettled: () => { if (extOpen) refreshModalOnDataChange(); }
  };

  hostWin.__MVU_MAP_ATLAS_CLEANUP__ = () => {
    flushLocalSave();
    clearTimeout(chatBackupTimer);
    clearTimeout(coreDockProbeTimer);
    coreDockProbeTimer = null;
    hydratingScope = '';
    hydrationPromise = null;
    standaloneDockFallback = false;
    if (activeDockDragCleanup) activeDockDragCleanup();
    closeModal();
    hostWin.removeEventListener('pagehide', onPageFlush);
    hostWin.removeEventListener('beforeunload', onPageFlush);
    hostWin.removeEventListener('mvu:core-ready', onCoreReady);
    hostWin.removeEventListener('mvu:suite-config-imported', onSuiteConfigImported);
    hostWin.removeEventListener('resize', onAtlasResize);
    hostWin.removeEventListener('orientationchange', onAtlasResize);
    if (hostWin.visualViewport) {
      hostWin.visualViewport.removeEventListener('resize', onAtlasVisualViewportChange);
      hostWin.visualViewport.removeEventListener('scroll', onAtlasVisualViewportChange);
    }
    clearCoreHooks();
    while (unsubs.length) { try { unsubs.pop()(); } catch (_) {} }
    extRoot?.remove();
    extRoot = null; extShadow = null; extBackdrop = null; extDock = null;
  };

  loadState(true);
  const bootScope = loadedScopeKey;
  hydrateFromChatVarsAsync().then(() => {
    if (isOwner() && getChatScopeKey() === bootScope) syncWorldbook(false, true);
  });
  tryHookCoreBus();
  const mountDockReady = () => {
    if (!isOwner()) return;
    ensureAtlasHostMounted();
    if (!hostWin.__MVU_CORE__) {
      clearTimeout(coreDockProbeTimer);
      coreDockProbeTimer = setTimeout(() => {
        coreDockProbeTimer = null;
        if (!isOwner() || hostWin.__MVU_CORE__) return;
        standaloneDockFallback = true;
        syncAtlasDockVisibility();
      }, 1500);
    }
  };
  if (hostDoc.readyState === 'loading') hostDoc.addEventListener('DOMContentLoaded', mountDockReady, { once: true });
  else setTimeout(mountDockReady, 400);
})();