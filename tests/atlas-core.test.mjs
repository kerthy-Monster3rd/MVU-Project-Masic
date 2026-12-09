import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const ATLAS_SCRIPT_PATH = path.join(
  REPO_ROOT,
  'tavern-suite/scripts/src/script-MVU-HD2D地图与面板扩展-v7.8.36-atlas.js'
);
const ATLAS_SCRIPT_SRC = fs.readFileSync(ATLAS_SCRIPT_PATH, 'utf8');
const ATLAS_PREFIX = 'SIMPLE_MVU_V5_ATLAS_';
const ROSTER_PREFIX = 'SIMPLE_MVU_V5_ROSTER_';
const ATLAS_UI_PREFS_KEY = 'MVU_ATLAS_V1_UI_PREFS';
const toPlain = (v) => structuredClone(v);

function matchesSelector(el, sel) {
  const s = String(sel || '').trim();
  if (!s || !el || el.nodeType !== 1) return false;
  if (s.includes(',')) return s.split(',').some(p => matchesSelector(el, p));
  for (const am of s.matchAll(/\[([^=\]]+)(?:=["']?([^"'\]]*)["']?)?\]/g)) {
    const val = el.getAttribute(am[1]);
    if (am[2] === undefined ? val === null : val !== am[2]) return false;
  }
  let rest = s.replace(/\[[^\]]+\]/g, '');
  const idM = rest.match(/#([A-Za-z0-9_-]+)/);
  if (idM && el.id !== idM[1]) return false;
  rest = rest.replace(/#[A-Za-z0-9_-]+/g, '');
  for (const cm of rest.matchAll(/\.([A-Za-z0-9_-]+)/g)) {
    if (!el.classList.contains(cm[1])) return false;
  }
  rest = rest.replace(/\.[A-Za-z0-9_-]+/g, '');
  return !rest || el.tagName === rest.toUpperCase();
}

function createMockCanvasCtx() {
  return {
    fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, font: '', textAlign: 'left',
    setTransform() {}, fillRect() {}, save() {}, restore() {},
    beginPath() {}, moveTo() {}, lineTo() {}, arc() {}, stroke() {}, fill() {}, fillText() {}
  };
}

function createMockElement(tagName, ownerDoc) {
  const attrs = new Map();
  const children = [];
  const classes = new Set();
  const styleProps = new Map();
  const listeners = new Map();
  const attach = (child, idx = -1) => {
    if (!child) return child;
    child.parentNode = el;
    child.parentElement = el;
    child.isConnected = true;
    if (idx >= 0) children.splice(idx, 0, child);
    else children.push(child);
    if (child.id) ownerDoc._byId.set(child.id, child);
    return child;
  };
  const el = {
    tagName: String(tagName || 'div').toUpperCase(),
    nodeType: 1, id: '', textContent: '', innerHTML: '', value: '', type: '', title: '',
    disabled: false, width: 300, height: 220, scrollTop: 0,
    dataset: {}, parentNode: null, parentElement: null, shadowRoot: null, host: null,
    isConnected: false, offsetWidth: 108, offsetHeight: 32, children, childNodes: children,
    get firstChild() { return children[0] || null; },
    get className() { return [...classes].join(' '); },
    set className(v) { classes.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach(c => classes.add(c)); },
    style: {
      cssText: '', display: '', left: '', top: '', right: '', width: '', height: '', color: '',
      setProperty: (k, v) => styleProps.set(k, v),
      getPropertyValue: k => styleProps.get(k) || ''
    },
    classList: {
      add: (...cs) => cs.forEach(c => classes.add(c)),
      remove: (...cs) => cs.forEach(c => classes.delete(c)),
      toggle: (c, f) => { if (f === undefined) classes.has(c) ? classes.delete(c) : classes.add(c); else f ? classes.add(c) : classes.delete(c); },
      contains: c => classes.has(c)
    },
    setAttribute(k, v) {
      attrs.set(k, String(v));
      if (k === 'id') { el.id = String(v); if (el.isConnected) ownerDoc._byId.set(el.id, el); }
      if (k === 'class') el.className = String(v);
    },
    getAttribute: k => (attrs.has(k) ? attrs.get(k) : null),
    appendChild: child => attach(child),
    append: (...nodes) => nodes.forEach(n => { if (n && typeof n === 'object') attach(n); }),
    replaceChildren: (...nodes) => { children.length = 0; el.append(...nodes); },
    remove() {
      if (el.id && ownerDoc._byId.get(el.id) === el) ownerDoc._byId.delete(el.id);
      const sibs = el.parentNode?.children;
      if (Array.isArray(sibs)) { const idx = sibs.indexOf(el); if (idx >= 0) sibs.splice(idx, 1); }
      el.parentNode = null; el.parentElement = null; el.isConnected = false;
    },
    attachShadow() { const sr = createMockElement('shadow-root', ownerDoc); sr.host = el; el.shadowRoot = sr; return sr; },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
    getContext: () => createMockCanvasCtx(),
    getBoundingClientRect: () => ({ left: 0, top: 0, right: 300, bottom: 220, width: 300, height: 220 }),
    querySelectorAll(sel) {
      const res = [];
      const walk = (n) => {
        for (const ch of (n.children || [])) {
          if (ch.nodeType === 1) { if (matchesSelector(ch, sel)) res.push(ch); walk(ch); }
        }
      };
      walk(el);
      return res;
    },
    querySelector(sel) { return el.querySelectorAll(sel)[0] || null; },
    closest(sel) {
      let cur = el;
      while (cur && cur.nodeType === 1) { if (matchesSelector(cur, sel)) return cur; cur = cur.parentNode; }
      return null;
    }
  };
  return el;
}

function createMockCore() {
  const handlers = new Map();
  const emitted = [];
  const terminalActions = new Map();
  const rosterProviders = [];
  const backupKeys = new Map();
  const chatVarPatches = [];
  return {
    emitted,
    terminalActions,
    rosterProviders,
    backupKeys,
    chatVarPatches,
    on(event, fn) {
      if (!handlers.has(event)) handlers.set(event, new Set());
      handlers.get(event).add(fn);
      return () => handlers.get(event)?.delete(fn);
    },
    emit(event, payload) {
      emitted.push({ event, payload });
      const list = [...(handlers.get(event) || [])];
      return list.map(fn => fn(payload));
    },
    async emitAsync(event, payload) {
      emitted.push({ event, payload });
      const list = [...(handlers.get(event) || [])];
      const out = [];
      for (const fn of list) out.push(await fn(payload));
      return out;
    },
    listenerCount(event) { return handlers.get(event)?.size || 0; },
    registerTerminalAction(id, cfg) {
      terminalActions.set(id, cfg);
      return () => terminalActions.delete(id);
    },
    registerRosterProvider(p) {
      rosterProviders.push(p);
      return () => {
        const idx = rosterProviders.indexOf(p);
        if (idx >= 0) rosterProviders.splice(idx, 1);
      };
    },
    registerBackupKey(k, cfg) {
      backupKeys.set(k, cfg);
      return () => backupKeys.delete(k);
    },
    patchChatVars(patch) { chatVarPatches.push(patch); }
  };
}

function createMockWorldbookHost({ initialBook = '', books = {}, useReplaceFallback = false } = {}) {
  let boundBook = initialBook;
  const store = new Map(Object.entries(books).map(([k, v]) => [k, structuredClone(v)]));
  const calls = { getOrCreate: 0, update: 0, replace: 0, rebind: 0 };

  const host = {
    get boundBook() { return boundBook; },
    set boundBook(v) { boundBook = v; },
    store,
    calls,
    getChatWorldbookName: () => boundBook,
    getOrCreateChatWorldbook: (_scope, name) => {
      calls.getOrCreate++;
      if (!boundBook) boundBook = name;
      if (!store.has(boundBook)) store.set(boundBook, []);
      return boundBook;
    },
    createWorldbook: (name, entries = []) => {
      if (!store.has(name)) store.set(name, structuredClone(entries));
    },
    rebindChatWorldbook: (_scope, name) => {
      calls.rebind++;
      boundBook = name;
    },
    getWorldbook: (name) => structuredClone(store.get(name) || []),
    replaceWorldbook: (name, entries) => {
      calls.replace++;
      store.set(name, structuredClone(entries));
    }
  };
  if (!useReplaceFallback) {
    host.updateWorldbookWith = (name, updater) => {
      calls.update++;
      const cur = structuredClone(store.get(name) || []);
      const next = updater(cur);
      store.set(name, structuredClone(next));
      return next;
    };
  }
  return host;
}

function createAtlasEnv({
  storage = new Map(),
  chatId = 'chat_alpha',
  chat = [{ mes: 'L0' }, { mes: 'L1' }, { mes: 'L2' }, { mes: 'L3' }],
  chatMetadata = {},
  core = null,
  wbHost = null,
  extraGlobals = {}
} = {}) {
  let nextTimerId = 1;
  const timers = new Map();
  const fakeSetTimeout = (fn) => { const id = nextTimerId++; timers.set(id, fn); return id; };
  const fakeClearTimeout = (id) => { timers.delete(id); };

  const winListeners = new Map();
  const hostDoc = {
    readyState: 'complete',
    _byId: new Map(),
    createElement: tag => createMockElement(tag, hostDoc),
    getElementById: id => hostDoc._byId.get(id) || null,
    querySelector: sel => hostDoc.body.querySelector(sel),
    querySelectorAll: sel => hostDoc.body.querySelectorAll(sel),
    addEventListener() {},
    removeEventListener() {}
  };
  hostDoc.documentElement = createMockElement('html', hostDoc);
  hostDoc.head = createMockElement('head', hostDoc);
  hostDoc.body = createMockElement('body', hostDoc);

  class MockCustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.detail = init.detail;
    }
  }

  const state = { chatId, chat, chatMetadata };
  const localStorage = {
    get length() { return storage.size; },
    key: (i) => [...storage.keys()][i] ?? null,
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => { storage.set(String(k), String(v)); },
    removeItem: (k) => { storage.delete(String(k)); }
  };

  const hostWin = {
    document: hostDoc,
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio: 1,
    CustomEvent: MockCustomEvent,
    localStorage,
    SillyTavern: { getContext: () => ({ chatId: state.chatId, chat: state.chat, chatMetadata: state.chatMetadata }) },
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) { winListeners.get(type)?.delete(fn); },
    dispatchEvent(ev) {
      const list = [...(winListeners.get(ev.type) || [])];
      for (const fn of list) fn(ev);
      return true;
    },
    requestAnimationFrame: fakeSetTimeout,
    cancelAnimationFrame: fakeClearTimeout
  };
  hostWin.window = hostWin;
  hostWin.top = hostWin;
  hostWin.parent = hostWin;
  if (core) hostWin.__MVU_CORE__ = core;

  const sandbox = {
    window: hostWin,
    document: hostDoc,
    CustomEvent: MockCustomEvent,
    setTimeout: fakeSetTimeout,
    clearTimeout: fakeClearTimeout,
    setInterval: fakeSetTimeout,
    clearInterval: fakeClearTimeout,
    console: { log() {}, warn() {}, error() {} },
    ...extraGlobals
  };
  if (wbHost) {
    sandbox.getChatWorldbookName = wbHost.getChatWorldbookName;
    sandbox.getOrCreateChatWorldbook = wbHost.getOrCreateChatWorldbook;
    sandbox.createWorldbook = wbHost.createWorldbook;
    sandbox.rebindChatWorldbook = wbHost.rebindChatWorldbook;
    sandbox.getWorldbook = wbHost.getWorldbook;
    sandbox.replaceWorldbook = wbHost.replaceWorldbook;
    if (wbHost.updateWorldbookWith) sandbox.updateWorldbookWith = wbHost.updateWorldbookWith;
  }

  vm.createContext(sandbox);
  vm.runInContext(ATLAS_SCRIPT_SRC, sandbox, { filename: ATLAS_SCRIPT_PATH });

  const readAtlas = (scope = state.chatId) => {
    const raw = storage.get(ATLAS_PREFIX + scope);
    return raw ? JSON.parse(raw) : null;
  };
  const readRoster = (scope = state.chatId) => {
    const raw = storage.get(ROSTER_PREFIX + scope);
    return raw ? JSON.parse(raw) : null;
  };

  return {
    get api() { return hostWin.__MVU_MAP_ATLAS__; },
    hostWin,
    hostDoc,
    sandbox,
    storage,
    state,
    winListeners,
    readAtlas,
    readRoster,
    reload() {
      vm.runInContext(ATLAS_SCRIPT_SRC, sandbox, { filename: ATLAS_SCRIPT_PATH });
    },
    async settleBoot() {
      await Promise.resolve();
      await Promise.resolve();
    },
    flushTimers(maxSteps = 30) {
      let steps = 0;
      while (timers.size > 0 && steps < maxSteps) {
        const batch = [...timers.entries()];
        timers.clear();
        for (const [, fn] of batch) fn();
        steps++;
      }
    },
    cleanup() {
      if (typeof hostWin.__MVU_MAP_ATLAS_CLEANUP__ === 'function') {
        hostWin.__MVU_MAP_ATLAS_CLEANUP__();
      }
      timers.clear();
    }
  };
}

describe('atlas core: lifecycle, cleanup & hot-reload ownership', () => {
  it('invokes previous cleanup callback and transfers __MVU_MAP_ATLAS_OWNER__ on hot reload', () => {
    const core = createMockCore();
    const env = createAtlasEnv({ core });
    try {
      const firstOwner = env.hostWin.__MVU_MAP_ATLAS_OWNER__;
      assert.equal(typeof firstOwner, 'string');
      assert.ok(firstOwner.startsWith('mvuatlas7836_'));
      assert.equal(env.api.version, '7.8.36-atlas');
      assert.equal(core.listenerCount('floor_stat_recorded'), 1);

      let prevCleanupCalls = 0;
      const origCleanup = env.hostWin.__MVU_MAP_ATLAS_CLEANUP__;
      env.hostWin.__MVU_MAP_ATLAS_CLEANUP__ = () => {
        prevCleanupCalls++;
        origCleanup();
      };

      env.reload();
      const secondOwner = env.hostWin.__MVU_MAP_ATLAS_OWNER__;
      assert.equal(prevCleanupCalls, 1);
      assert.notEqual(secondOwner, firstOwner);
      assert.equal(core.listenerCount('floor_stat_recorded'), 1);
      assert.equal(env.winListeners.get('mvu:suite-config-imported')?.size, 1);
    } finally {
      env.cleanup();
    }
    assert.equal(core.listenerCount('floor_stat_recorded'), 0);
    assert.equal(env.winListeners.get('mvu:suite-config-imported')?.size, 0);
  });
});

describe('atlas core: map & floor timeline (recordStat, pruneGhost, shiftFloors, clearCurrentScope)', () => {
  it('records floor locations, edges, biome/danger revisions and persists per chat scope', () => {
    const env = createAtlasEnv({ chatId: 'scope_map_1' });
    try {
      // Invalid or placeholder locations are ignored
      env.api.recordStat(null, 0);
      env.api.recordStat({ 环境: { 地点: '未知' } }, 0);
      env.api.recordStat({ 环境: { 地点: '无' } }, 0);
      env.flushTimers();
      assert.equal(env.readAtlas('scope_map_1'), null);

      // Floor 0 -> Floor 1 -> Floor 2
      env.api.recordStat({
        环境: { 地点: '白银港·旧码头', 时间: '第1天 08:00', 地点简记: '雾气弥漫的木质栈桥' }
      }, 0);
      env.api.recordStat({
        环境: { 地点: '黑松森林·深谷', 时间: '第1天 12:00', 地点简记: '遇到伏击' },
        战斗: { 敌方: '影狼' }
      }, 1);
      // Stale history replay (floor 0 < lastFloorId 1, batchMode=false) must NOT overwrite currentLoc or create false edge
      env.api.recordStat({
        环境: { 地点: '旧城酒馆', 时间: '第1天 07:00', 地点简记: '历史补录' }
      }, 0, true, null, false);

      env.flushTimers();
      const snap = env.readAtlas('scope_map_1');
      assert.equal(snap.ownerScope, 'scope_map_1');
      assert.equal(snap.currentLoc, '黑松森林·深谷');
      assert.equal(snap.lastFloorId, 1);
      assert.equal(snap.nodes['白银港·旧码头'].biome, 'port');
      assert.equal(snap.nodes['白银港·旧码头'].danger, 'normal');
      assert.equal(snap.nodes['黑松森林·深谷'].biome, 'forest');
      assert.equal(snap.nodes['黑松森林·深谷'].danger, 'danger');
      assert.equal(snap.edges.length, 1);
      assert.deepEqual(
        { from: snap.edges[0].from, to: snap.edges[0].to, bornFloor: snap.edges[0].bornFloor },
        { from: '白银港·旧码头', to: '黑松森林·深谷', bornFloor: 1 }
      );
      // Stale replay node exists but was NOT linked to frontier currentLoc
      assert.ok(snap.nodes['旧城酒馆']);
      assert.equal(snap.edges.some(e => e.from === '旧城酒馆' || e.to === '旧城酒馆'), false);
    } finally {
      env.cleanup();
    }
  });

  it('prunes ghost floors, rolls back revisions/currentLoc, preserves surviving lore & respects wbLocked', async () => {
    const env = createAtlasEnv({ chatId: 'scope_prune' });
    try {
      env.api.recordStat({ 环境: { 地点: '王都城堡·北门', 时间: 'D1', 地点简记: '初次抵达' } }, 0);
      env.api.recordStat({ 环境: { 地点: '古代神殿遗迹', 时间: 'D2', 地点简记: '发现石碑' } }, 2);
      env.api.recordStat({ 环境: { 地点: '王都城堡·北门', 时间: 'D3', 地点简记: '城门戒严' }, 战斗: { 敌: 1 } }, 3);

      // Character born on floor 3, with an early lore on floor 1 and future lore on floor 3
      env.api.appendLore('琳娜', '在酒馆听到关于她的传闻', 'D1', 1);
      await env.api.saveChar('目标：琳娜 [友方]\n触发词：琳娜、银发剑士\n职业：游侠', { skipWbSync: true, floorId: 3 });
      env.api.appendLore('琳娜', '在城门并肩作战', 'D3', 3);

      // Locked manual character on floor 3
      await env.api.saveChar('目标：导师卡恩 [友方]\n职业：大法师', { skipWbSync: true, floorId: 3, manual: true });

      // Prune floors > 1 (non-inclusive)
      const changed = env.api.pruneGhost(1, false, 'all');
      assert.equal(changed, true);
      env.flushTimers();

      const atlas = env.readAtlas('scope_prune');
      const roster = env.readRoster('scope_prune');
      assert.equal(atlas.lastFloorId, 1);
      assert.equal(atlas.currentLoc, '王都城堡·北门');
      assert.equal(atlas.nodes['古代神殿遗迹'], undefined);
      assert.equal(atlas.edges.length, 0);
      // North Gate revision from floor 3 rolled back to floor 0
      assert.equal(atlas.nodes['王都城堡·北门'].summary, '初次抵达');
      assert.equal(atlas.nodes['王都城堡·北门'].danger, 'normal');
      assert.equal(atlas.nodes['王都城堡·北门'].lastFloor, 0);

      // Unlocked char born at floor 3 is dropped, but its surviving floor-1 lore returns to pendingLore
      assert.equal(roster.chars['琳娜'], undefined);
      assert.equal(roster.pendingLore['琳娜'].length, 1);
      assert.equal(roster.pendingLore['琳娜'][0].floorId, 1);

      // Locked char survives with bornFloor & wbLockedFloor clamped to maxFloor=1
      assert.ok(roster.chars['导师卡恩']);
      assert.equal(roster.chars['导师卡恩'].bornFloor, 1);
      assert.equal(roster.chars['导师卡恩'].wbLockedFloor, 1);

      // Force dropping locked items with inclusive=true at floor 1
      assert.equal(env.api.pruneGhost(1, true, 'roster_only', true), true);
      env.flushTimers();
      assert.equal(env.readRoster('scope_prune').chars['导师卡恩'], undefined);
    } finally {
      env.cleanup();
    }
  });

  it('shifts floor indices cleanly on middle-floor deletion via shiftFloors', async () => {
    const env = createAtlasEnv({ chatId: 'scope_shift' });
    try {
      env.api.recordStat({ 环境: { 地点: '星港·一号厅', 时间: 'T0', 地点简记: '起点' } }, 0);
      env.api.recordStat({ 环境: { 地点: '废弃矿洞·二层', 时间: 'T2', 地点简记: '被删楼层地点' } }, 2);
      env.api.recordStat({ 环境: { 地点: '雪山观测站', 时间: 'T5', 地点简记: '后续主线地点' } }, 5);

      await env.api.saveChar('目标：艾莉丝\n职业：学者', { skipWbSync: true, floorId: 5 });
      env.api.appendLore('艾莉丝', '在观测站破译星图', 'T5', 5);
      env.api.appendLore('艾莉丝', '误入矿洞', 'T2', 2);

      // Invalid args return false
      assert.equal(env.api.shiftFloors(4, 0), false);
      assert.equal(env.api.shiftFloors('bad', 2), false);

      // Delete floors [2, 4) -> delta = 2, fromOldFloor = 4
      const shifted = env.api.shiftFloors(4, 2, 2);
      assert.equal(shifted, true);
      env.flushTimers();

      const atlas = env.readAtlas('scope_shift');
      const roster = env.readRoster('scope_shift');
      assert.equal(atlas.nodes['废弃矿洞·二层'], undefined);
      assert.equal(atlas.nodes['星港·一号厅'].bornFloor, 0);
      assert.equal(atlas.nodes['雪山观测站'].bornFloor, 3);
      assert.equal(atlas.nodes['雪山观测站'].lastFloor, 3);
      assert.equal(atlas.nodes['雪山观测站'].revisions[0].floorId, 3);
      assert.equal(atlas.lastFloorId, 3);

      assert.equal(roster.chars['艾莉丝'].bornFloor, 3);
      assert.equal(roster.chars['艾莉丝'].revisions[0].floorId, 3);
      assert.equal(roster.chars['艾莉丝'].chronicle.length, 1);
      assert.equal(roster.chars['艾莉丝'].chronicle[0].floorId, 3);
    } finally {
      env.cleanup();
    }
  });

  it('clearCurrentScope clears only active chat scope without affecting other scopes', async () => {
    const sharedStorage = new Map();
    const otherAtlasKey = ATLAS_PREFIX + 'chat_other';
    const otherRosterKey = ROSTER_PREFIX + 'chat_other';
    sharedStorage.set(otherAtlasKey, JSON.stringify({ version: 5, ownerScope: 'chat_other', nodes: { 异界灯塔: { name: '异界灯塔' } } }));
    sharedStorage.set(otherRosterKey, JSON.stringify({ version: 5, ownerScope: 'chat_other', chars: { 索菲亚: { name: '索菲亚' } } }));

    const core = createMockCore();
    const env = createAtlasEnv({ storage: sharedStorage, chatId: 'chat_active', core });
    try {
      env.api.recordStat({ 环境: { 地点: '翡翠广场', 时间: 'D1', 地点简记: '起点' } }, 0);
      await env.api.saveChar('目标：莱恩\n职业：骑士', { skipWbSync: true, floorId: 0 });
      env.flushTimers();
      assert.ok(sharedStorage.has(ATLAS_PREFIX + 'chat_active'));
      assert.ok(sharedStorage.has(ROSTER_PREFIX + 'chat_active'));

      const ok = await env.api.clearCurrentScope({ syncWb: false });
      assert.equal(ok, true);
      assert.equal(sharedStorage.has(ATLAS_PREFIX + 'chat_active'), false);
      assert.equal(sharedStorage.has(ROSTER_PREFIX + 'chat_active'), false);
      assert.deepEqual(toPlain(env.api.getRosterNames()), []);

      // Other chat scope remains completely untouched
      assert.equal(sharedStorage.has(otherAtlasKey), true);
      assert.equal(sharedStorage.has(otherRosterKey), true);
      assert.equal(JSON.parse(sharedStorage.get(otherRosterKey)).chars['索菲亚'].name, '索菲亚');
      assert.ok(core.emitted.some(e => e.event === 'roster_changed'));
    } finally {
      env.cleanup();
    }
  });
});

describe('atlas core: roster archival & chronicle (saveChar, getRosterNames, appendLore)', () => {
  it('parses character cards, supports overwrite/skipWbSync/floorId, merges pendingLore and enforces lore dedup/cap', async () => {
    const core = createMockCore();
    const env = createAtlasEnv({ chatId: 'scope_roster', core });
    try {
      // Empty inputs return false
      assert.equal(env.api.appendLore('', '无效经历', 'D1', 0), false);
      assert.equal(env.api.appendLore('卡琳', '   ', 'D1', 0), false);

      // Append lore before character exists -> queued in pendingLore and returns false
      assert.equal(env.api.appendLore('卡琳', '在古塔留下暗号', 'D1', 0), false);
      // Duplicate (same floorId + text) is ignored
      assert.equal(env.api.appendLore('卡琳', '在古塔留下暗号', 'D1', 0), false);

      const cardV1 = [
        '- **目标**：卡琳娜 [敌方首领]',
        '- **触发词**：卡琳娜、猩红魔女, 法师, 神秘人, 血月',
        '- **职业**：猩红大法师'
      ].join('\n');
      const res1 = toPlain(await env.api.saveChar(cardV1, { skipWbSync: true, floorId: 1 }));
      assert.equal(res1.name, '卡琳娜');
      assert.equal(res1.deferred, true);
      assert.equal(res1.synced, false);
      // Generic blacklist terms ('法师', '神秘人') are filtered out
      assert.deepEqual(res1.keywords, ['卡琳娜', '猩红魔女', '血月']);
      assert.deepEqual(toPlain(env.api.getRosterNames()), ['卡琳娜']);

      // Identical card with skipWbSync=true hits unchanged fast path
      const resDup = toPlain(await env.api.saveChar(cardV1, { skipWbSync: true, floorId: 1 }));
      assert.equal(resDup.unchanged, true);

      // Overwrite with newer floor revision
      const cardV2 = [
        '目标：卡琳娜 [中立]',
        '触发词：卡琳娜、血月学者',
        '职业：隐居学者'
      ].join('\n');
      const res2 = toPlain(await env.api.saveChar(cardV2, { skipWbSync: true, floorId: 2 }));
      assert.equal(res2.unchanged, undefined);

      // Pending lore ('卡琳' unique substring of '卡琳娜') was folded into chronicle on saveChar
      // Now append 6 more distinct events -> cap at 6 (oldest evicted), duplicate ignored
      for (let i = 1; i <= 6; i++) {
        assert.equal(env.api.appendLore('卡琳娜', `事件_${i}`, `D${i + 1}`, i + 1), true);
      }
      assert.equal(env.api.appendLore('卡琳娜', '事件_6', 'D7', 7), true); // dedup

      env.flushTimers();
      const roster = env.readRoster('scope_roster');
      const ch = roster.chars['卡琳娜'];
      assert.equal(ch.bornFloor, 1);
      assert.equal(ch.revisions.length, 2);
      assert.match(ch.dossier, /隐居学者/);
      assert.equal(roster.pendingLore['卡琳'], undefined);
      assert.equal(ch.chronicle.length, 6);
      assert.equal(ch.chronicle[0].text, '事件_1');
      assert.equal(ch.chronicle[5].text, '事件_6');
    } finally {
      env.cleanup();
    }
  });
});

describe('atlas core: worldbook sync & event bus integration', () => {
  it('syncWorldbook handles settled filtering, forceAll, no-change fast return, replaceWorldbook fallback and missing API degradation', async () => {
    // 1. Normal sync + forceAll + no-change fast return
    const wbHost = createMockWorldbookHost({
      initialBook: 'UserCustomBook',
      books: {
        UserCustomBook: [
          { uid: 10, name: 'CustomLore', content: 'Keep me untouched' },
          { uid: 11, name: '[MVU_ATLAS_MAP]', content: 'Legacy entry to remove' }
        ]
      }
    });
    const env = createAtlasEnv({
      chatId: 'scope_wb',
      chat: [{ mes: '0' }, { mes: '1' }, { mes: '2' }], // latestFloor = 2
      wbHost
    });
    try {
      await env.settleBoot();
      // Floor 0 settled node + Floor 2 frontier unsettled node + generic blacklisted node
      env.api.recordStat({ 环境: { 地点: '翡翠遗迹·外环', 时间: 'D1', 地点简记: '石柱林立' } }, 0);
      env.api.recordStat({ 环境: { 地点: '森林', 时间: 'D1', 地点简记: '泛词地名' } }, 0);
      env.api.recordStat({ 环境: { 地点: '赤焰火山·裂口', 时间: 'D2', 地点简记: '最新前沿层' } }, 2);
      await env.api.saveChar('目标：诺亚\n触发词：诺亚、机械师\n职业：工程师', { skipWbSync: true, floorId: 1 });
      await env.api.saveChar('目标：前沿草稿角色\n职业：未知', { skipWbSync: true, floorId: 2 });

      const written1 = await env.api.syncWorldbook(false, true);
      assert.equal(written1, true);
      assert.equal(wbHost.calls.update, 1);

      const entries1 = wbHost.store.get('UserCustomBook');
      const names1 = entries1.map(e => e.name);
      assert.ok(names1.includes('CustomLore'));
      assert.equal(names1.includes('[MVU_ATLAS_MAP]'), false);
      assert.ok(names1.includes('[MVU_LOC_翡翠遗迹·外环]'));
      assert.ok(names1.includes('[MVU_CHAR_诺亚]'));
      // Generic '森林' skipped; frontier floor-2 node & char deferred
      assert.equal(names1.includes('[MVU_LOC_森林]'), false);
      assert.equal(names1.includes('[MVU_LOC_赤焰火山·裂口]'), false);
      assert.equal(names1.includes('[MVU_CHAR_前沿草稿角色]'), false);

      // No changes -> fast return false with zero extra WB writes
      const writtenNoop = await env.api.syncWorldbook(false, true);
      assert.equal(writtenNoop, false);
      assert.equal(wbHost.calls.update, 1);

      // forceAll=true -> syncs frontier items too
      const writtenForce = await env.api.syncWorldbook(true, true);
      assert.equal(writtenForce, true);
      assert.equal(wbHost.calls.update, 2);
      const namesForce = wbHost.store.get('UserCustomBook').map(e => e.name);
      assert.ok(namesForce.includes('[MVU_LOC_赤焰火山·裂口]'));
      assert.ok(namesForce.includes('[MVU_CHAR_前沿草稿角色]'));
    } finally {
      env.cleanup();
    }

    // 2. Fallback to getWorldbook + replaceWorldbook when updateWorldbookWith is absent
    const wbFallback = createMockWorldbookHost({ useReplaceFallback: true });
    const envFb = createAtlasEnv({
      chatId: 'scope_wb_fb',
      chat: [{ mes: '0' }, { mes: '1' }],
      wbHost: wbFallback
    });
    try {
      await envFb.settleBoot();
      envFb.api.recordStat({ 环境: { 地点: '霜月港·灯塔', 时间: 'D1', 地点简记: '海风凛冽' } }, 0);
      const ok = await envFb.api.syncWorldbook(false, true);
      assert.equal(ok, true);
      assert.equal(wbFallback.calls.replace, 1);
      assert.ok(wbFallback.store.get(wbFallback.boundBook).some(e => e.name === '[MVU_LOC_霜月港·灯塔]'));
    } finally {
      envFb.cleanup();
    }

    // 3. Missing host worldbook APIs -> safe degradation without throwing
    const envNoWb = createAtlasEnv({
      chatId: 'scope_no_wb',
      chat: [{ mes: '0' }, { mes: '1' }],
      wbHost: null
    });
    try {
      await envNoWb.settleBoot();
      envNoWb.api.recordStat({ 环境: { 地点: '孤岛灯塔', 时间: 'D1', 地点简记: '无世界书宿主' } }, 0);
      const res = await envNoWb.api.syncWorldbook(true, true);
      assert.equal(res, false);
    } finally {
      envNoWb.cleanup();
    }
  });

  it('integrates with __MVU_CORE__ event bus and mvu:suite-config-imported window event', async () => {
    const core = createMockCore();
    const wbHost = createMockWorldbookHost();
    const env = createAtlasEnv({
      chatId: 'scope_bus',
      chat: [{ mes: '0' }, { mes: '1' }, { mes: '2' }, { mes: '3' }],
      core,
      wbHost
    });
    try {
      await env.settleBoot();
      // Registrations into core
      assert.equal(core.terminalActions.has('atlas'), true);
      assert.equal(core.terminalActions.has('roster'), true);
      assert.equal(core.rosterProviders.length, 1);
      assert.equal(core.backupKeys.has(ATLAS_UI_PREFS_KEY), true);

      // floor_stat_recorded
      core.emit('floor_stat_recorded', {
        statData: { 环境: { 地点: '星辉学院·图书馆', 时间: 'D1', 地点简记: '藏书丰富' } },
        floorId: 0
      });
      core.emit('floor_stat_recorded', {
        statData: { 环境: { 地点: '星辉学院·钟楼', 时间: 'D2', 地点简记: '高耸尖塔' } },
        floorId: 2
      });

      // char_cards_extracted
      const [extractRes] = await core.emitAsync('char_cards_extracted', {
        cards: ['目标：薇拉 [友方]\n触发词：薇拉、图书管理员\n职业：管理员'],
        floorId: 1,
        skipWbSync: true
      });
      assert.equal(extractRes.changed, true);
      assert.deepEqual(toPlain(env.api.getRosterNames()), ['薇拉']);

      // lore_emitted
      core.emit('lore_emitted', {
        events: [{ name: '薇拉', text: '借出了禁书目录' }],
        time: 'D1',
        floorId: 1
      });

      // wb_sync_requested
      const [syncRes] = await core.emitAsync('wb_sync_requested', { forceAll: false, silent: true });
      assert.equal(syncRes, true);
      assert.ok(wbHost.store.get(wbHost.boundBook).some(e => e.name === '[MVU_CHAR_薇拉]'));

      // floor_settled & direct onFloorSettled() both work safely with modal open
      env.api.openModal('atlas');
      assert.doesNotThrow(() => core.emit('floor_settled', { floorId: 2 }));
      assert.doesNotThrow(() => env.api.onFloorSettled());

      // floor_pruned & floor_shifted via bus
      core.emit('floor_pruned', { maxFloor: 1, inclusive: false, scope: 'all' });
      env.flushTimers();
      assert.equal(env.readAtlas('scope_bus').nodes['星辉学院·钟楼'], undefined);

      core.emit('floor_stat_recorded', {
        statData: { 环境: { 地点: '地下密室', 时间: 'D3', 地点简记: '密道尽头' } },
        floorId: 3
      });
      core.emit('floor_shifted', { fromOldFloor: 3, delta: 1, delStart: 2 });
      env.flushTimers();
      assert.equal(env.readAtlas('scope_bus').nodes['地下密室'].bornFloor, 2);

      // mvu:suite-config-imported reloads MVU_ATLAS_V1_UI_PREFS and shows floating dock
      env.storage.set(ATLAS_UI_PREFS_KEY, JSON.stringify({ showFloatingDock: true }));
      env.hostWin.dispatchEvent(new env.hostWin.CustomEvent('mvu:suite-config-imported', {
        detail: { keys: [ATLAS_UI_PREFS_KEY], ts: 12345 }
      }));
      const extRoot = env.hostDoc.getElementById('mvu-hd2d-atlas-ext-root');
      assert.ok(extRoot);
      const dock = extRoot.shadowRoot.querySelector('.atlas-dock');
      assert.equal(dock.style.display, 'flex');
    } finally {
      env.cleanup();
    }
  });
});
