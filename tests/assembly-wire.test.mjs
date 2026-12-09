import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const ASSEMBLY_PATH = path.join(REPO_ROOT, 'theater-workshop/05-assembly-wire.js');
const ASSEMBLY_SRC = fs.readFileSync(ASSEMBLY_PATH, 'utf8');
const toPlain = (v) => structuredClone(v);

function createMockElement(tagName, ownerDoc) {
  const children = [];
  const listeners = new Map();
  const el = {
    tagName: String(tagName || 'div').toUpperCase(),
    _id: '',
    get id() { return el._id; },
    set id(v) {
      if (el._id && ownerDoc._byId.get(el._id) === el) ownerDoc._byId.delete(el._id);
      el._id = String(v || '');
      if (el._id && el.isConnected) ownerDoc._byId.set(el._id, el);
    },
    type: '',
    textContent: '',
    style: { cssText: '', display: '', height: '' },
    clientWidth: 0,
    parentNode: null,
    parentElement: null,
    ownerDocument: ownerDoc,
    isConnected: false,
    children,
    childNodes: children,
    appendChild(child) {
      if (!child) return child;
      child.parentNode = el;
      child.parentElement = el;
      const markConnected = (node, connected) => {
        node.isConnected = connected;
        if (node._id) {
          if (connected) ownerDoc._byId.set(node._id, node);
          else if (ownerDoc._byId.get(node._id) === node) ownerDoc._byId.delete(node._id);
        }
        for (const ch of (node.children || [])) markConnected(ch, connected);
      };
      children.push(child);
      if (el.isConnected) markConnected(child, true);
      return child;
    },
    removeChild(child) {
      const idx = children.indexOf(child);
      if (idx >= 0) children.splice(idx, 1);
      const clearConnected = (node) => {
        node.isConnected = false;
        if (node._id && ownerDoc._byId.get(node._id) === node) ownerDoc._byId.delete(node._id);
        for (const ch of (node.children || [])) clearConnected(ch);
      };
      if (child) {
        child.parentNode = null;
        child.parentElement = null;
        clearConnected(child);
      }
      return child;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent(ev) {
      const list = [...(listeners.get(ev.type) || [])];
      for (const fn of list) fn(ev);
      return true;
    },
    getBoundingClientRect() {
      return { width: el.clientWidth, height: 0, left: 0, top: 0, right: el.clientWidth, bottom: 0 };
    },
    _listeners: listeners
  };
  return el;
}

function createMockDoc(defaultView) {
  const docListeners = new Map();
  const doc = {
    defaultView,
    _byId: new Map(),
    createElement(tag) { return createMockElement(tag, doc); },
    getElementById(id) { return doc._byId.get(String(id)) || null; },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      docListeners.get(type)?.delete(fn);
    },
    dispatchEvent(ev) {
      const list = [...(docListeners.get(ev.type) || [])];
      for (const fn of list) fn(ev);
      return true;
    },
    _listeners: docListeners
  };
  doc.body = createMockElement('body', doc);
  doc.body.isConnected = true;
  return doc;
}

function createMockStorage(initial = {}) {
  const map = new Map(Object.entries(initial).map(([k, v]) => [String(k), String(v)]));
  return {
    map,
    getItem(k) { return map.has(String(k)) ? map.get(String(k)) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(String(k)); }
  };
}

function createFakeTimers() {
  let nextId = 1;
  const timeouts = new Map();
  const intervals = new Map();
  return {
    timeouts,
    intervals,
    setTimeout(fn, ms) {
      const id = nextId++;
      timeouts.set(id, { fn, ms });
      return id;
    },
    clearTimeout(id) { timeouts.delete(id); },
    setInterval(fn, ms) {
      const id = nextId++;
      intervals.set(id, { fn, ms });
      return id;
    },
    clearInterval(id) { intervals.delete(id); },
    flushTimeouts() {
      const entries = [...timeouts.entries()];
      timeouts.clear();
      for (const [, t] of entries) t.fn();
    },
    tickIntervals(count = 1) {
      for (let i = 0; i < count; i++) {
        for (const [id, entry] of [...intervals.entries()]) {
          if (intervals.has(id)) entry.fn();
        }
      }
    }
  };
}

function createMockHostWin({ initialStorage = {}, innerWidth = 360 } = {}) {
  const storage = createMockStorage(initialStorage);
  const timers = createFakeTimers();
  const winListeners = new Map();

  class MockCustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.detail = init.detail;
    }
  }

  const hostWin = {
    innerWidth,
    localStorage: storage,
    CustomEvent: MockCustomEvent,
    setTimeout: timers.setTimeout,
    clearTimeout: timers.clearTimeout,
    setInterval: timers.setInterval,
    clearInterval: timers.clearInterval,
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      winListeners.get(type)?.delete(fn);
    },
    dispatchEvent(ev) {
      const list = [...(winListeners.get(ev.type) || [])];
      for (const fn of list) fn(ev);
      return true;
    }
  };
  hostWin.window = hostWin;
  hostWin.top = hostWin;
  hostWin.parent = hostWin;
  hostWin.document = createMockDoc(hostWin);

  return {
    hostWin,
    hostDoc: hostWin.document,
    storage,
    timers,
    winListeners,
    listenerCount(type) { return winListeners.get(type)?.size || 0; },
    totalListenerCount() {
      let n = 0;
      for (const set of winListeners.values()) n += set.size;
      return n;
    }
  };
}

function createMockTheaterDeps({ withFrontend = true, autoPlay = true } = {}) {
  const calls = {
    setHostWindow: [],
    repaintAllActiveStages: 0,
    createStageController: [],
    ctrlDestroyed: 0,
    ctrlStarted: 0,
    ctrlDrawn: 0,
    combatClearCache: 0,
    noncombatClearAllCaches: 0,
    bridgeHydrate: [],
    renderSetPixelTheater: [],
    renderRefresh: 0,
    terminalActionRegistered: [],
    terminalActionUnsubbed: 0,
    frontendMount: [],
    frontendUnmount: 0
  };

  const makeModule = (name, onClear = null) => ({
    name,
    normalizeData(kind, parsed, scene, floorCtx) {
      return { module: name, kind, parsed, scene, floorCtx };
    },
    renderFrame() {},
    clearCache() { if (onClear) onClear(); }
  });

  const kernel = {
    prefs: {
      paletteId: 'octopath_hd2d',
      perfTier: 'retro',
      playbackSpeed: 1.0,
      enableFrameBreak: true,
      enableInvertFlash: false,
      tickerStyle: 'tactical'
    },
    PALETTES: { octopath_hd2d: {}, amber_crt: {} },
    normalizePaletteId(id) {
      return id === 'amber_crt' ? 'amber_crt' : 'octopath_hd2d';
    },
    setHostWindow(w) { calls.setHostWindow.push(w); },
    repaintAllActiveStages() { calls.repaintAllActiveStages++; },
    createStageController(stageEl, heightPx, mod, getData, _a, _b, opts) {
      const ctrl = {
        stageEl,
        heightPx,
        mod,
        data: getData(),
        opts,
        visible: true,
        hasPainted: false,
        drawFrame() { ctrl.hasPainted = true; calls.ctrlDrawn++; },
        start() { calls.ctrlStarted++; },
        destroy() { calls.ctrlDestroyed++; }
      };
      calls.createStageController.push(ctrl);
      return ctrl;
    }
  };

  const combatMod = makeModule('combat', () => { calls.combatClearCache++; });
  const noncombatPack = {
    CHARACTER_MODULE: makeModule('character'),
    CHECK_MODULE: makeModule('check'),
    LOOT_MODULE: makeModule('loot'),
    VIGNETTE_MODULE: makeModule('vignette'),
    clearAllCaches() { calls.noncombatClearAllCaches++; }
  };

  const bridge = {
    hydrate(hw) { calls.bridgeHydrate.push(hw); }
  };

  let currentMountFn = null;
  const render = {
    get mountFn() { return currentMountFn; },
    setPixelTheater(fn) {
      currentMountFn = fn;
      calls.renderSetPixelTheater.push(fn);
    },
    refresh() { calls.renderRefresh++; },
    getPrefs() { return { theaterAutoPlay: autoPlay }; }
  };

  const core = {
    getStat(floorId) {
      return floorId === undefined ? { floor: 'latest' } : { floor: floorId };
    },
    registerTerminalAction(id, cfg) {
      calls.terminalActionRegistered.push({ id, cfg });
      return () => { calls.terminalActionUnsubbed++; };
    }
  };

  const frontend = withFrontend
    ? {
        mount(host, opts) { calls.frontendMount.push({ host, opts }); },
        unmount() { calls.frontendUnmount++; }
      }
    : null;

  return { calls, kernel, combatMod, noncombatPack, bridge, render, core, frontend };
}

function loadAssemblyInstance(env, deps = {}, { noAutoInit = true } = {}) {
  const sandbox = {
    window: env.hostWin,
    document: env.hostDoc,
    CustomEvent: env.hostWin.CustomEvent,
    setTimeout: env.timers.setTimeout,
    clearTimeout: env.timers.clearTimeout,
    setInterval: env.timers.setInterval,
    clearInterval: env.timers.clearInterval,
    console: { log() {}, warn() {}, error() {} },
    __MVU_ASSEMBLY_NO_AUTO_INIT__: noAutoInit
  };
  if (deps.kernel) sandbox.MONO_KERNEL = deps.kernel;
  if (deps.bridge) sandbox.MVU_ASSET_BRIDGE = deps.bridge;
  if (deps.combatMod) sandbox.COMBAT_MODULE = deps.combatMod;
  if (deps.noncombatPack) sandbox.NONCOMBAT_THEATER_PACK = deps.noncombatPack;
  if (deps.frontend) sandbox.MVU_WORKSHOP_FRONTEND = deps.frontend;

  vm.createContext(sandbox);
  vm.runInContext(ASSEMBLY_SRC, sandbox, { filename: ASSEMBLY_PATH });
  return { api: sandbox.MVU_THEATER_ASSEMBLY, sandbox };
}

describe('MVU_THEATER_ASSEMBLY (05-assembly-wire.js)', () => {
  describe('No-auto-init guard & KIND_ROUTES routing', () => {
    it('does not auto-init when __MVU_ASSEMBLY_NO_AUTO_INIT__ is true and exposes frozen KIND_ROUTES', () => {
      const env = createMockHostWin();
      const deps = createMockTheaterDeps();
      const { api } = loadAssemblyInstance(env, deps, { noAutoInit: true });

      assert.equal(api.getStatus().active, false);
      assert.equal(env.hostWin.__MVU_MONO_THEATER__, undefined);
      assert.equal(env.totalListenerCount(), 0);
      assert.equal(env.timers.intervals.size, 0);

      // Verify complete KIND_ROUTES contract
      assert.deepEqual(toPlain(api.KIND_ROUTES.combat), { target: 'combat', heightPx: 152, wideHeightPx: 180, breakpointPx: 430 });
      assert.deepEqual(toPlain(api.KIND_ROUTES.character), { target: 'character', heightPx: 112 });
      assert.deepEqual(toPlain(api.KIND_ROUTES.check), { target: 'check', heightPx: 96 });
      for (const k of ['loot', 'lvup', 'settlement']) {
        assert.deepEqual(toPlain(api.KIND_ROUTES[k]), { target: 'loot', heightPx: 96 });
      }
      for (const k of ['vignette', 'arrival', 'rest', 'quest', 'crisis']) {
        assert.deepEqual(toPlain(api.KIND_ROUTES[k]), { target: 'vignette', heightPx: 96 });
      }

      // resolveModuleForKind maps all targets case-insensitively and returns null for unknown kinds
      assert.equal(api.resolveModuleForKind(' COMBAT '), deps.combatMod);
      assert.equal(api.resolveModuleForKind('character'), deps.noncombatPack.CHARACTER_MODULE);
      assert.equal(api.resolveModuleForKind('check'), deps.noncombatPack.CHECK_MODULE);
      assert.equal(api.resolveModuleForKind('lvup'), deps.noncombatPack.LOOT_MODULE);
      assert.equal(api.resolveModuleForKind('crisis'), deps.noncombatPack.VIGNETTE_MODULE);
      assert.equal(api.resolveModuleForKind('unknown_kind'), null);
    });
  });

  describe('Wiring, stage mounting, responsive heights & graceful degradation', () => {
    it('wires render/core immediately, mounts stages with responsive height and floor stat, and cleans up stage handles', () => {
      const env = createMockHostWin({ innerWidth: 500 });
      const deps = createMockTheaterDeps({ autoPlay: true });
      env.hostWin.__MVU_RENDER__ = deps.render;
      env.hostWin.__MVU_CORE__ = deps.core;

      const { api } = loadAssemblyInstance(env, deps);
      const status = api.init(env.hostWin);

      assert.equal(status.active, true);
      assert.equal(status.renderWired, true);
      assert.equal(status.coreWired, true);
      assert.equal(deps.calls.bridgeHydrate.length, 1);
      assert.equal(deps.calls.terminalActionRegistered.length, 1);
      assert.equal(deps.calls.terminalActionRegistered[0].id, 'workshop_studio');
      assert.equal(typeof deps.render.mountFn, 'function');
      assert.equal(env.timers.intervals.size, 0);

      // Wide combat stage (>=430px -> 180px)
      const wideStage = env.hostDoc.createElement('div');
      wideStage.clientWidth = 480;
      const h1 = deps.render.mountFn(wideStage, 'combat', { dmg: 42 }, { floorId: 7 });
      assert.equal(h1.degraded, false);
      assert.equal(h1.kind, 'combat');
      assert.equal(wideStage.style.height, '180px');
      assert.deepEqual(h1.controller.data.floorCtx.statData, { floor: 7 });
      assert.equal(deps.calls.ctrlDrawn, 1);
      assert.equal(deps.calls.ctrlStarted, 1);
      assert.equal(api.getStatus().activeStageCount, 1);

      // Narrow combat stage (<430px -> 152px)
      const narrowStage = env.hostDoc.createElement('div');
      narrowStage.clientWidth = 320;
      const h2 = deps.render.mountFn(narrowStage, 'combat', {}, { meta: { floorId: 3 } });
      assert.equal(narrowStage.style.height, '152px');
      assert.deepEqual(h2.controller.data.floorCtx.statData, { floor: 3 });
      assert.equal(api.getStatus().activeStageCount, 2);

      // Destroying handle is idempotent and decrements activeStageCount
      h1.destroy();
      h1.destroy();
      assert.equal(api.getStatus().activeStageCount, 1);
      assert.equal(deps.calls.ctrlDestroyed, 1);
      assert.equal(deps.calls.combatClearCache, 1);

      api.destroy();
      assert.equal(api.getStatus().activeStageCount, 0);
      assert.equal(deps.calls.ctrlDestroyed, 2);
    });

    it('supports deferred handshake via mvu:render-ready / mvu:core-ready and caps polling at 25 ticks', () => {
      const env = createMockHostWin();
      const deps = createMockTheaterDeps();
      const { api } = loadAssemblyInstance(env, deps);

      // Start without __MVU_RENDER__ or __MVU_CORE__
      const s0 = api.init(env.hostWin);
      assert.equal(s0.renderWired, false);
      assert.equal(s0.coreWired, false);
      assert.equal(env.timers.intervals.size, 1);

      // Core arrives via event
      env.hostWin.__MVU_CORE__ = deps.core;
      env.hostWin.dispatchEvent(new env.hostWin.CustomEvent('mvu:core-ready'));
      assert.equal(api.getStatus().coreWired, true);

      // Render arrives via event -> wires and stops polling
      env.hostWin.__MVU_RENDER__ = deps.render;
      env.hostWin.dispatchEvent(new env.hostWin.CustomEvent('mvu:render-ready'));
      assert.equal(api.getStatus().renderWired, true);
      assert.equal(env.timers.intervals.size, 0);
      api.destroy();

      // Polling auto-stops after MAX_POLL_TICKS (25) when render never arrives
      const env2 = createMockHostWin();
      const deps2 = createMockTheaterDeps();
      const { api: api2 } = loadAssemblyInstance(env2, deps2);
      api2.init(env2.hostWin);
      assert.equal(env2.timers.intervals.size, 1);
      env2.timers.tickIntervals(24);
      assert.equal(env2.timers.intervals.size, 1);
      env2.timers.tickIntervals(1);
      assert.equal(env2.timers.intervals.size, 0);
      api2.destroy();
    });

    it('degrades safely without throwing when module is missing, normalizeData fails, or createStageController fails', () => {
      const env = createMockHostWin();
      const deps = createMockTheaterDeps();
      // Remove noncombatPack so character/check/loot/vignette are missing while combat is present
      deps.noncombatPack = null;
      env.hostWin.__MVU_RENDER__ = deps.render;

      const { api } = loadAssemblyInstance(env, deps);
      api.init(env.hostWin);

      // 1) Missing B-side module for kind='check'
      const s1 = env.hostDoc.createElement('div');
      const h1 = deps.render.mountFn(s1, 'check', {}, {});
      assert.equal(h1.degraded, true);
      assert.equal(s1.style.display, 'none');
      h1.destroy();
      assert.equal(s1.style.display, '');

      // 2) normalizeData throws
      deps.combatMod.normalizeData = () => { throw new Error('boom'); };
      const s2 = env.hostDoc.createElement('div');
      const h2 = deps.render.mountFn(s2, 'combat', {}, {});
      assert.equal(h2.degraded, true);
      assert.equal(s2.style.display, 'none');
      h2.destroy();
      assert.equal(s2.style.display, '');

      // 3) createStageController returns null
      deps.combatMod.normalizeData = () => ({ ok: true });
      deps.kernel.createStageController = () => null;
      const s3 = env.hostDoc.createElement('div');
      const h3 = deps.render.mountFn(s3, 'combat', {}, {});
      assert.equal(h3.degraded, true);
      assert.equal(s3.style.display, 'none');
      h3.destroy();
      assert.equal(s3.style.display, '');

      // 4) Calling mountFn after assembly destroy is a safe no-op
      const savedMount = deps.render.mountFn;
      api.destroy();
      const noop = savedMount(env.hostDoc.createElement('div'), 'combat', {}, {});
      assert.equal(typeof noop.destroy, 'function');
      assert.doesNotThrow(() => noop.destroy());
    });
  });

  describe('Hot-reload ownership & zero-leak cleanup', () => {
    it('cleans up previous owner completely on hot reload and protects new owner from stale destroy()', () => {
      const env = createMockHostWin();
      const deps1 = createMockTheaterDeps();
      env.hostWin.__MVU_RENDER__ = deps1.render;
      env.hostWin.__MVU_CORE__ = deps1.core;

      const inst1 = loadAssemblyInstance(env, deps1);
      inst1.api.init(env.hostWin);
      const token1 = env.hostWin[inst1.api.OWNER_KEY];
      assert.ok(token1);
      assert.equal(env.hostWin.__MVU_MONO_THEATER__.__ownerToken, token1);
      assert.equal(env.listenerCount('mvu:render-ready'), 1);

      // Mount a stage on instance 1
      const st = env.hostDoc.createElement('div');
      deps1.render.mountFn(st, 'combat', {}, {});
      assert.equal(inst1.api.getStatus().activeStageCount, 1);

      // Hot-reload second instance onto the same hostWin
      const deps2 = createMockTheaterDeps();
      env.hostWin.__MVU_RENDER__ = deps2.render;
      env.hostWin.__MVU_CORE__ = deps2.core;
      const inst2 = loadAssemblyInstance(env, deps2);
      inst2.api.init(env.hostWin);

      const token2 = env.hostWin[inst2.api.OWNER_KEY];
      assert.ok(token2);
      assert.notEqual(token2, token1);
      assert.equal(env.hostWin.__MVU_MONO_THEATER__.__ownerToken, token2);

      // Instance 1 was fully torn down: stage destroyed, terminal action unsubbed, render unwired, caches cleared
      assert.equal(inst1.api.getStatus().active, false);
      assert.equal(deps1.calls.ctrlDestroyed, 1);
      assert.equal(deps1.calls.terminalActionUnsubbed, 1);
      assert.equal(deps1.calls.renderSetPixelTheater.at(-1), null);
      assert.equal(deps1.calls.combatClearCache >= 1, true);
      assert.equal(deps1.calls.noncombatClearAllCaches, 1);

      // Host listener count stays at 1 per event (zero duplicate leaks)
      assert.equal(env.listenerCount('mvu:render-ready'), 1);
      assert.equal(env.listenerCount('mvu:core-ready'), 1);
      assert.equal(env.listenerCount('mvu:suite-config-imported'), 1);
      assert.equal(env.listenerCount('mvu:sprite-bank-changed'), 1);
      assert.equal(env.listenerCount('mvu:world-pack-changed'), 1);

      // Calling stale inst1.api.destroy() must NOT clobber inst2's ownership globals
      inst1.api.destroy();
      assert.equal(env.hostWin[inst2.api.OWNER_KEY], token2);
      assert.equal(typeof env.hostWin[inst2.api.CLEANUP_KEY], 'function');
      assert.equal(env.hostWin.__MVU_MONO_THEATER__.__ownerToken, token2);

      // Destroying inst2 leaves zero listeners, zero globals, zero timers
      inst2.api.destroy();
      assert.equal(env.totalListenerCount(), 0);
      assert.equal(env.hostWin[inst2.api.OWNER_KEY], undefined);
      assert.equal(env.hostWin[inst2.api.CLEANUP_KEY], undefined);
      assert.equal(env.hostWin.__MVU_MONO_THEATER__, undefined);
      assert.equal(env.timers.timeouts.size, 0);
      assert.equal(env.timers.intervals.size, 0);
    });
  });

  describe('Prefs persistence, kernel sync & asset refresh debouncing', () => {
    it('loads/normalizes prefs, syncs kernel, toggles render wiring on enabled, and debounces refreshes', () => {
      const env = createMockHostWin({
        initialStorage: {
          MVU_MONO_THEATER_V4_PREFS: JSON.stringify({
            paletteId: 'invalid_pal',
            perfTier: 'high',
            enableCardSkin: true,
            unknownKey: 'ignored'
          })
        }
      });
      const deps = createMockTheaterDeps();
      env.hostWin.__MVU_RENDER__ = deps.render;
      env.hostWin.__MVU_CORE__ = deps.core;

      const { api } = loadAssemblyInstance(env, deps);
      api.init(env.hostWin);

      const prefs = api.getPrefs();
      assert.equal(prefs.paletteId, 'octopath_hd2d');
      assert.equal(prefs.perfTier, 'high');
      assert.equal(prefs.enableCardSkin, true);
      assert.equal('unknownKey' in prefs, false);
      assert.equal(deps.kernel.prefs.perfTier, 'high');
      assert.equal(env.hostWin.__MVU_MONO_THEATER__.enableCardSkin, true);

      // Unknown pref key rejected
      assert.equal(api.setPref('notARealPref', 123), false);

      // Valid pref persists and schedules debounced refresh
      assert.equal(api.setPref('paletteId', 'amber_crt'), true);
      assert.equal(deps.kernel.prefs.paletteId, 'amber_crt');
      const saved = JSON.parse(env.storage.getItem(api.PREFS_KEY));
      assert.equal(saved.paletteId, 'amber_crt');

      // Rapid asset change events coalesce into a single repaint + render.refresh
      env.hostWin.dispatchEvent(new env.hostWin.CustomEvent('mvu:sprite-bank-changed'));
      env.hostWin.dispatchEvent(new env.hostWin.CustomEvent('mvu:world-pack-changed'));
      assert.equal(env.timers.timeouts.size, 1);
      env.timers.flushTimeouts();
      assert.equal(deps.calls.repaintAllActiveStages, 1);
      assert.equal(deps.calls.renderRefresh, 1);

      // Toggling enabled=false unwires render; enabled=true rewires
      assert.equal(api.setPref('enabled', false), true);
      assert.equal(api.getStatus().renderWired, false);
      assert.equal(deps.render.mountFn, null);

      assert.equal(api.setPref('enabled', true), true);
      assert.equal(api.getStatus().renderWired, true);
      assert.equal(typeof deps.render.mountFn, 'function');

      // Suite config import with PREFS_KEY reloads prefs and unwires if enabled became false
      env.storage.setItem(api.PREFS_KEY, JSON.stringify({ enabled: false, enableCardSkin: false }));
      env.hostWin.dispatchEvent(
        new env.hostWin.CustomEvent('mvu:suite-config-imported', { detail: { keys: ['UNRELATED'] } })
      );
      assert.equal(api.getPrefs().enabled, true);

      env.hostWin.dispatchEvent(
        new env.hostWin.CustomEvent('mvu:suite-config-imported', { detail: { keys: [api.PREFS_KEY] } })
      );
      assert.equal(api.getPrefs().enabled, false);
      assert.equal(api.getStatus().renderWired, false);
      assert.equal(env.hostWin.__MVU_MONO_THEATER__.enableCardSkin, false);

      api.destroy();
    });
  });

  describe('Workshop studio overlay & single-topbar close fallback', () => {
    it('handles missing frontend/document and cleans up overlay when Frontend.mount throws', () => {
      const env = createMockHostWin();
      const deps = createMockTheaterDeps({ withFrontend: false });
      const { api } = loadAssemblyInstance(env, deps);
      api.init(env.hostWin);

      assert.deepEqual(toPlain(api.openStudio()), { ok: false, reason: 'missing_frontend' });
      api.destroy();

      const env2 = createMockHostWin();
      const deps2 = createMockTheaterDeps({ withFrontend: true });
      deps2.frontend.mount = () => { throw new Error('mount_boom'); };
      const { api: api2 } = loadAssemblyInstance(env2, deps2);
      api2.init(env2.hostWin);

      const failRes = api2.openStudio();
      assert.equal(failRes.ok, false);
      assert.equal(failRes.reason, 'mount_failed');
      assert.match(failRes.error, /mount_boom/);
      assert.equal(env2.hostDoc.getElementById('mvu-theater-assembly-studio-overlay'), null);
      assert.equal(deps2.calls.frontendUnmount, 2); // initial closeStudio + catch closeStudio
      api2.destroy();
    });

    it('omits fallback close button when #mvu-ws-close-btn is visible, adds fallback when absent/hidden, and closes cleanly on click/ESC', () => {
      const env = createMockHostWin();
      const deps = createMockTheaterDeps({ withFrontend: true });

      // Case 1: Frontend renders visible #mvu-ws-close-btn -> no fallback button added
      deps.frontend.mount = (host, opts) => {
        deps.calls.frontendMount.push({ host, opts });
        const btn = opts.document.createElement('button');
        btn.id = 'mvu-ws-close-btn';
        host.appendChild(btn);
      };
      const { api } = loadAssemblyInstance(env, deps);
      api.init(env.hostWin);

      let userOnCloseCalled = 0;
      const res1 = api.openStudio({ onClose: () => { userOnCloseCalled++; } });
      assert.equal(res1.ok, true);
      // Overlay only contains bodyHost (no fallback button)
      assert.equal(res1.overlay.children.length, 1);

      // Closing via mountOpts.onClose invokes user onClose and tears down overlay + keydown listener
      deps.calls.frontendMount.at(-1).opts.onClose();
      assert.equal(userOnCloseCalled, 1);
      assert.equal(env.hostDoc.getElementById('mvu-theater-assembly-studio-overlay'), null);
      assert.equal(env.hostDoc._listeners.get('keydown')?.size || 0, 0);

      // Case 2: Frontend does NOT render #mvu-ws-close-btn -> fallback button is appended and closes on click
      deps.frontend.mount = (host, opts) => {
        deps.calls.frontendMount.push({ host, opts });
      };
      const res2 = api.openStudio();
      assert.equal(res2.ok, true);
      assert.equal(res2.overlay.children.length, 2);
      const fbBtn = res2.overlay.children[1];
      assert.equal(fbBtn.tagName, 'BUTTON');
      assert.equal(fbBtn.textContent, '✕ 关闭工坊');

      fbBtn.dispatchEvent({ type: 'click', target: fbBtn });
      assert.equal(env.hostDoc.getElementById('mvu-theater-assembly-studio-overlay'), null);
      assert.equal(env.hostDoc._listeners.get('keydown')?.size || 0, 0);

      // Case 3: Hidden #mvu-ws-close-btn (display: none) also triggers fallback button; Escape closes studio
      deps.frontend.mount = (host, opts) => {
        const hiddenBtn = opts.document.createElement('button');
        hiddenBtn.id = 'mvu-ws-close-btn';
        hiddenBtn.style.display = 'none';
        host.appendChild(hiddenBtn);
      };
      const res3 = api.openStudio();
      assert.equal(res3.overlay.children.length, 2);
      env.hostDoc.dispatchEvent({ type: 'keydown', key: 'Escape' });
      assert.equal(env.hostDoc.getElementById('mvu-theater-assembly-studio-overlay'), null);
      assert.equal(env.hostDoc._listeners.get('keydown')?.size || 0, 0);

      api.destroy();
    });
  });
});
