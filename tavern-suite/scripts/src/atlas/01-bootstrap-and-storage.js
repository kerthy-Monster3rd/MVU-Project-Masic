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

