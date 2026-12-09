import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const RENDER_SCRIPT_PATH = path.join(
  REPO_ROOT,
  'tavern-suite/scripts/src/script-MVU独立像素渲染引擎-v7.8.40-render.js'
);
const RENDER_SCRIPT_SRC = fs.readFileSync(RENDER_SCRIPT_PATH, 'utf8');

function createMockElement(tagName, ownerDoc) {
  const attrs = new Map();
  const children = [];
  const classes = new Set();
  const styleProps = new Map();
  const el = {
    tagName: String(tagName || 'div').toUpperCase(),
    nodeType: 1,
    id: '',
    textContent: '',
    innerHTML: '',
    value: '',
    type: '',
    dataset: {},
    parentNode: null,
    parentElement: null,
    shadowRoot: null,
    isConnected: false,
    offsetWidth: 48,
    offsetHeight: 32,
    children,
    style: {
      cssText: '',
      display: '',
      left: '',
      top: '',
      right: '',
      setProperty(k, v) { styleProps.set(k, v); },
      getPropertyValue(k) { return styleProps.get(k) || ''; }
    },
    classList: {
      add(...cs) { cs.forEach(c => classes.add(c)); },
      remove(...cs) { cs.forEach(c => classes.delete(c)); },
      toggle(c, force) {
        if (force === undefined) {
          if (classes.has(c)) classes.delete(c);
          else classes.add(c);
        } else if (force) classes.add(c);
        else classes.delete(c);
      },
      contains(c) { return classes.has(c); }
    },
    setAttribute(k, v) {
      attrs.set(k, String(v));
      if (k === 'id') el.id = String(v);
    },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    appendChild(child) {
      if (!child) return child;
      child.parentNode = el;
      child.parentElement = el;
      child.isConnected = true;
      children.push(child);
      if (child.id) ownerDoc._byId.set(child.id, child);
      return child;
    },
    append(...nodes) {
      for (const n of nodes) {
        if (n && typeof n === 'object') el.appendChild(n);
      }
    },
    replaceChildren(...nodes) {
      children.length = 0;
      el.append(...nodes);
    },
    remove() {
      if (el.id && ownerDoc._byId.get(el.id) === el) {
        ownerDoc._byId.delete(el.id);
      }
      if (el.parentNode && Array.isArray(el.parentNode.children)) {
        const idx = el.parentNode.children.indexOf(el);
        if (idx >= 0) el.parentNode.children.splice(idx, 1);
      }
      el.parentNode = null;
      el.parentElement = null;
      el.isConnected = false;
    },
    attachShadow() {
      const sr = createMockElement('shadow-root', ownerDoc);
      sr.adoptedStyleSheets = [];
      el.shadowRoot = sr;
      return sr;
    },
    addEventListener() {},
    removeEventListener() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
    closest() { return null; },
    getBoundingClientRect() {
      return { left: 0, top: 0, right: 48, bottom: 32, width: 48, height: 32 };
    }
  };
  return el;
}

function createRenderSandbox() {
  const docListeners = new Map();
  const winListeners = new Map();
  const vvListeners = new Map();
  const tavernListeners = new Map();
  const mutationObservers = [];

  const addTracked = (map, type, fn, opts) => {
    if (!map.has(type)) map.set(type, []);
    const list = map.get(type);
    if (!list.some(item => item.fn === fn)) {
      list.push({ fn, opts });
    }
  };
  const removeTracked = (map, type, fn) => {
    const list = map.get(type);
    if (!list) return;
    const idx = list.findIndex(item => item.fn === fn);
    if (idx >= 0) list.splice(idx, 1);
  };
  const dispatchTracked = (map, type, eventObj = {}) => {
    const list = [...(map.get(type) || [])];
    for (const item of list) {
      if (item.opts && item.opts.once) {
        removeTracked(map, type, item.fn);
      }
      item.fn(eventObj);
    }
  };

  const hostDoc = {
    readyState: 'loading',
    _byId: new Map(),
    createElement(tag) { return createMockElement(tag, hostDoc); },
    createTextNode(txt) { return { nodeType: 3, textContent: String(txt) }; },
    getElementById(id) { return hostDoc._byId.get(id) || null; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    addEventListener(type, fn, opts) { addTracked(docListeners, type, fn, opts); },
    removeEventListener(type, fn) { removeTracked(docListeners, type, fn); }
  };

  hostDoc.documentElement = createMockElement('html', hostDoc);
  hostDoc.head = createMockElement('head', hostDoc);
  hostDoc.body = createMockElement('body', hostDoc);
  const chatEl = createMockElement('div', hostDoc);
  chatEl.id = 'chat';
  hostDoc.body.appendChild(chatEl);

  const storage = new Map();
  const visualViewport = {
    width: 1280,
    height: 720,
    addEventListener(type, fn, opts) { addTracked(vvListeners, type, fn, opts); },
    removeEventListener(type, fn) { removeTracked(vvListeners, type, fn); }
  };

  class MockMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.observed = [];
      this.disconnected = false;
      mutationObservers.push(this);
    }
    observe(target, opts) {
      this.observed.push({ target, opts });
    }
    disconnect() {
      this.disconnected = true;
    }
  }

  class MockCustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.detail = init.detail;
    }
  }

  const hostWin = {
    document: hostDoc,
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio: 1,
    visualViewport,
    CustomEvent: MockCustomEvent,
    MutationObserver: MockMutationObserver,
    localStorage: {
      getItem: k => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => { storage.set(String(k), String(v)); },
      removeItem: k => { storage.delete(String(k)); }
    },
    addEventListener(type, fn, opts) { addTracked(winListeners, type, fn, opts); },
    removeEventListener(type, fn) { removeTracked(winListeners, type, fn); },
    dispatchEvent() { return true; },
    requestAnimationFrame(cb) { return setTimeout(cb, 0); },
    cancelAnimationFrame(id) { clearTimeout(id); }
  };
  hostWin.window = hostWin;
  hostWin.top = hostWin;
  hostWin.parent = hostWin;

  const tavernEvents = {
    GENERATION_STARTED: 'generation_started',
    GENERATION_STOPPED: 'generation_stopped',
    GENERATION_ENDED: 'generation_ended',
    MESSAGE_RECEIVED: 'message_received',
    CHARACTER_MESSAGE_RENDERED: 'character_message_rendered',
    MESSAGE_UPDATED: 'message_updated',
    MESSAGE_EDITED: 'message_edited',
    MESSAGE_SWIPED: 'message_swiped',
    CHAT_CHANGED: 'chat_changed',
    MESSAGE_DELETED: 'message_deleted'
  };

  const sandbox = {
    window: hostWin,
    document: hostDoc,
    CustomEvent: MockCustomEvent,
    MutationObserver: MockMutationObserver,
    tavern_events: tavernEvents,
    eventOn(ev, fn) {
      addTracked(tavernListeners, ev, fn);
      return () => removeTracked(tavernListeners, ev, fn);
    },
    eventRemoveListener(ev, fn) {
      removeTracked(tavernListeners, ev, fn);
    },
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    console
  };
  vm.createContext(sandbox);

  return {
    sandbox,
    hostWin,
    hostDoc,
    docListeners,
    winListeners,
    vvListeners,
    tavernListeners,
    mutationObservers,
    loadRenderScript() {
      vm.runInContext(RENDER_SCRIPT_SRC, sandbox, { filename: RENDER_SCRIPT_PATH });
    },
    dispatchDOMContentLoaded() {
      hostDoc.readyState = 'complete';
      dispatchTracked(docListeners, 'DOMContentLoaded', { type: 'DOMContentLoaded' });
    }
  };
}

describe('render script cold-boot hot-reload lifecycle', () => {
  it('removes stale DOMContentLoaded listener and blocks stale boot() on hot-reload during loading', () => {
    const env = createRenderSandbox();

    // 1. Load instance A while document is still loading
    env.loadRenderScript();
    const ownerA = env.hostWin.__MVU_RENDER_OWNER__;
    assert.ok(ownerA, 'instance A should claim __MVU_RENDER_OWNER__');

    const dclAfterA = env.docListeners.get('DOMContentLoaded') || [];
    assert.equal(dclAfterA.length, 1, 'instance A should register 1 DOMContentLoaded listener');
    assert.equal(dclAfterA[0].opts?.once, true, 'DOMContentLoaded listener should use { once: true }');
    const bootA = dclAfterA[0].fn;
    assert.equal(env.mutationObservers.length, 0, 'no MutationObserver before DOMContentLoaded');

    // 2. Hot-reload: load instance B while document is still loading
    env.loadRenderScript();
    const ownerB = env.hostWin.__MVU_RENDER_OWNER__;
    assert.ok(ownerB && ownerB !== ownerA, 'instance B should take over ownership');

    const dclAfterB = env.docListeners.get('DOMContentLoaded') || [];
    assert.equal(dclAfterB.length, 1, 'instance A DOMContentLoaded listener should be removed on cleanup');
    assert.notEqual(dclAfterB[0].fn, bootA, 'remaining DOMContentLoaded listener must belong to instance B');
    assert.equal(dclAfterB[0].opts?.once, true, 'instance B DOMContentLoaded listener should use { once: true }');

    // 3. Defense-in-depth: even if stale bootA is manually invoked after reload, isOwner() blocks it
    bootA();
    assert.equal(env.mutationObservers.length, 0, 'stale bootA must not create MutationObserver');
    assert.equal((env.winListeners.get('resize') || []).length, 0, 'stale bootA must not attach hostWin listeners');
    assert.equal((env.vvListeners.get('resize') || []).length, 0, 'stale bootA must not attach visualViewport listeners');

    // 4. Fire DOMContentLoaded: only instance B boots
    env.dispatchDOMContentLoaded();
    assert.equal((env.docListeners.get('DOMContentLoaded') || []).length, 0, 'once listener should be consumed');
    assert.equal((env.winListeners.get('mvu:core-ready') || []).length, 1, 'only instance B registers mvu:core-ready');
    assert.equal((env.winListeners.get('resize') || []).length, 1, 'only instance B registers resize');
    assert.equal((env.vvListeners.get('resize') || []).length, 1, 'only instance B registers visualViewport resize');
    assert.equal(env.mutationObservers.length, 1, 'exactly 1 MutationObserver mounted by instance B');
    assert.equal(env.mutationObservers[0].disconnected, false, 'instance B MutationObserver should be active');

    // 5. Cleanup instance B: all global listeners and observers are torn down cleanly
    env.hostWin.__MVU_RENDER_CLEANUP__();
    for (const [ev, list] of env.winListeners.entries()) {
      assert.equal(list.length, 0, `hostWin listener ${ev} should be removed on cleanup`);
    }
    for (const [ev, list] of env.vvListeners.entries()) {
      assert.equal(list.length, 0, `visualViewport listener ${ev} should be removed on cleanup`);
    }
    for (const [ev, list] of env.tavernListeners.entries()) {
      assert.equal(list.length, 0, `tavern listener ${ev} should be removed on cleanup`);
    }
    assert.equal(env.mutationObservers[0].disconnected, true, 'instance B MutationObserver should be disconnected');
  });
});
