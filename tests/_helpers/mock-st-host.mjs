/**
 * Shared SillyTavern Virtual Host & Module Loader
 *
 * Layered design:
 *   1. Pure JS / zero-Node-API layer:
 *      - TAVERN_EVENTS (10 SillyTavern events)
 *      - createMemoryStorage
 *      - createMockStHost(opts) (all 15 ST host APIs + chat lifecycle + listener counters)
 *      - REPO_MODULES (declarative manifest for core/render/atlas/subapi & 00~05)
 *      Directly importable in browsers (e.g. standalone HTML sandboxes) with zero Node dependencies.
 *   2. Node VM loader layer (lazy dynamic import of node:fs / node:path / node:vm / node:url):
 *      - createNodeWindowHost(opts)
 *      - loadModulesIntoHost(hostBundle, moduleIds, opts)
 */

export const TAVERN_EVENTS = Object.freeze({
  CHAT_CHANGED: 'chat_id_changed',
  MESSAGE_SENT: 'message_sent',
  GENERATION_STARTED: 'generation_started',
  GENERATION_STOPPED: 'generation_stopped',
  GENERATION_ENDED: 'generation_ended',
  MESSAGE_RECEIVED: 'message_received',
  MESSAGE_EDITED: 'message_edited',
  MESSAGE_SWIPED: 'message_swiped',
  MESSAGE_DELETED: 'message_deleted',
  CHARACTER_MESSAGE_RENDERED: 'character_message_rendered'
});

export const REPO_MODULES = Object.freeze({
  core: Object.freeze({
    id: 'core',
    layer: 'tavern',
    bundlePath: 'tavern-suite/scripts/src/script-MVU核心状态引擎-v7.8.44-core.js',
    srcDir: 'tavern-suite/scripts/src/core',
    globals: Object.freeze(['__MVU_CORE__']),
    cleanupKey: '__SIMPLE_MVU_V5_CLEANUP__',
    ownerKey: null
  }),
  render: Object.freeze({
    id: 'render',
    layer: 'tavern',
    bundlePath: 'tavern-suite/scripts/src/script-MVU独立像素渲染引擎-v7.8.40-render.js',
    srcDir: 'tavern-suite/scripts/src/render',
    globals: Object.freeze(['__MVU_RENDER__']),
    cleanupKey: '__MVU_RENDER_CLEANUP__',
    ownerKey: '__MVU_RENDER_OWNER__'
  }),
  atlas: Object.freeze({
    id: 'atlas',
    layer: 'tavern',
    bundlePath: 'tavern-suite/scripts/src/script-MVU-HD2D地图与面板扩展-v7.8.36-atlas.js',
    srcDir: 'tavern-suite/scripts/src/atlas',
    globals: Object.freeze(['__MVU_MAP_ATLAS__']),
    cleanupKey: '__MVU_MAP_ATLAS_CLEANUP__',
    ownerKey: '__MVU_MAP_ATLAS_OWNER__'
  }),
  subapi: Object.freeze({
    id: 'subapi',
    layer: 'tavern',
    bundlePath: 'tavern-suite/scripts/src/script-MVU副API变量编译扩展-v8.1.0-subapi.js',
    srcDir: 'tavern-suite/scripts/src/subapi',
    globals: Object.freeze(['__MVU_SUBAPI__']),
    cleanupKey: '__MVU_SUBAPI_CLEANUP__',
    ownerKey: '__MVU_SUBAPI_OWNER__'
  }),
  '00': Object.freeze({
    id: '00',
    layer: 'theater-L1',
    bundlePath: 'theater-workshop/00-shared-atomic-kernel.js',
    srcDir: null,
    globals: Object.freeze([
      'MONO_KERNEL',
      'ATOMIC_UTILS',
      'WORLD_ADAPTERS',
      'MVU_ASSET_BRIDGE',
      '__MVU_SPRITE_BANK__'
    ]),
    cleanupKey: null,
    ownerKey: null
  }),
  '01': Object.freeze({
    id: '01',
    layer: 'theater-L2',
    bundlePath: 'theater-workshop/01-combat-bundle.js',
    srcDir: 'theater-workshop/src/01-combat',
    globals: Object.freeze(['COMBAT_VFX_EXT', 'MVU_COMBAT_PARSER', 'COMBAT_MODULE']),
    cleanupKey: null,
    ownerKey: null
  }),
  '02': Object.freeze({
    id: '02',
    layer: 'theater-L1.5',
    bundlePath: 'theater-workshop/02-paint-engine-bundle.js',
    srcDir: 'theater-workshop/src/02-paint-engine',
    globals: Object.freeze([
      'CQPixelEngine',
      'MVU_SEMANTIC_CODEC',
      'MVU_PART_LIB',
      'MVU_CHARACTER_RIG_LIB',
      'MVU_CHAR_COMPILER'
    ]),
    cleanupKey: null,
    ownerKey: null
  }),
  '03': Object.freeze({
    id: '03',
    layer: 'theater-L2',
    bundlePath: 'theater-workshop/03-noncombat-theater-bundle.js',
    srcDir: 'theater-workshop/src/03-noncombat-theater',
    globals: Object.freeze(['NONCOMBAT_THEATER_PACK']),
    cleanupKey: null,
    ownerKey: null
  }),
  '04': Object.freeze({
    id: '04',
    layer: 'theater-UI',
    bundlePath: 'theater-workshop/04-paint-frontend-bundle.js',
    srcDir: 'theater-workshop/src/04-paint-frontend',
    globals: Object.freeze([
      'MVU_WORKSHOP_TEMPLATE',
      'MVU_DIALOG',
      'CQ_FREE_DRAW_STUDIO',
      'MVU_WORKSHOP_FRONTEND'
    ]),
    cleanupKey: null,
    ownerKey: null
  }),
  '05': Object.freeze({
    id: '05',
    layer: 'theater-L3',
    bundlePath: 'theater-workshop/05-assembly-wire.js',
    srcDir: null,
    globals: Object.freeze(['MVU_THEATER_ASSEMBLY', '__MVU_MONO_THEATER__']),
    cleanupKey: '__MVU_THEATER_ASSEMBLY_CLEANUP__',
    ownerKey: '__MVU_THEATER_ASSEMBLY_OWNER__'
  })
});

function deepCloneSafe(val) {
  if (val === undefined || val === null) return val;
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(val);
    } catch (_) {
      // Fallback for non-cloneable values
    }
  }
  return JSON.parse(JSON.stringify(val));
}

export function createMemoryStorage(initial = {}) {
  const store = new Map();
  for (const [k, v] of Object.entries(initial)) {
    store.set(String(k), typeof v === 'string' ? v : JSON.stringify(v));
  }
  return {
    get length() {
      return store.size;
    },
    key(index) {
      return [...store.keys()][index] ?? null;
    },
    getItem(key) {
      const k = String(key);
      return store.has(k) ? store.get(k) : null;
    },
    setItem(key, value) {
      store.set(String(key), String(value));
    },
    removeItem(key) {
      store.delete(String(key));
    },
    clear() {
      store.clear();
    },
    _dump() {
      return Object.fromEntries(store.entries());
    }
  };
}

class MockCustomEvent {
  constructor(type, init = {}) {
    this.type = String(type);
    this.detail = init && 'detail' in init ? init.detail : null;
    this.bubbles = Boolean(init && init.bubbles);
    this.cancelable = Boolean(init && init.cancelable);
    this.defaultPrevented = false;
  }
  preventDefault() {
    this.defaultPrevented = true;
  }
  stopPropagation() {}
}

function createMockCanvas2dContext() {
  const noop = () => {};
  return {
    canvas: null,
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    imageSmoothingEnabled: false,
    font: '10px monospace',
    textAlign: 'left',
    textBaseline: 'top',
    save: noop,
    restore: noop,
    scale: noop,
    translate: noop,
    rotate: noop,
    transform: noop,
    setTransform: noop,
    resetTransform: noop,
    clearRect: noop,
    fillRect: noop,
    strokeRect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    ellipse: noop,
    rect: noop,
    clip: noop,
    fill: noop,
    stroke: noop,
    drawImage: noop,
    fillText: noop,
    strokeText: noop,
    setLineDash: noop,
    measureText: (t) => ({ width: String(t || '').length * 6 }),
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    createImageData: (w, h) => ({ width: w || 1, height: h || 1, data: new Uint8ClampedArray((w || 1) * (h || 1) * 4) }),
    getImageData: (x, y, w, h) => ({ width: w || 1, height: h || 1, data: new Uint8ClampedArray((w || 1) * (h || 1) * 4) }),
    putImageData: noop
  };
}

function createMockElement(tagName, ownerDocument) {
  const tag = String(tagName || 'div').toUpperCase();
  const attrs = new Map();
  const listeners = new Map();
  const children = [];
  const classSet = new Set();

  const el = {
    tagName: tag,
    nodeName: tag,
    nodeType: 1,
    ownerDocument,
    parentNode: null,
    parentElement: null,
    children,
    childNodes: children,
    dataset: {},
    style: {
      setProperty(k, v) {
        this[k] = String(v);
      },
      removeProperty(k) {
        delete this[k];
      },
      getPropertyValue(k) {
        return this[k] || '';
      }
    },
    _innerHTML: '',
    _textContent: '',
    get id() {
      return attrs.get('id') || '';
    },
    set id(v) {
      const s = String(v || '');
      if (s) attrs.set('id', s);
      else attrs.delete('id');
    },
    get className() {
      return [...classSet].join(' ');
    },
    set className(v) {
      classSet.clear();
      for (const token of String(v || '').split(/\s+/).filter(Boolean)) {
        classSet.add(token);
      }
    },
    classList: {
      add(...tokens) {
        for (const t of tokens) if (t) classSet.add(String(t));
      },
      remove(...tokens) {
        for (const t of tokens) classSet.delete(String(t));
      },
      toggle(token, force) {
        const t = String(token);
        const has = classSet.has(t);
        const next = force !== undefined ? Boolean(force) : !has;
        if (next) classSet.add(t);
        else classSet.delete(t);
        return next;
      },
      contains(token) {
        return classSet.has(String(token));
      }
    },
    get innerHTML() {
      return this._innerHTML;
    },
    set innerHTML(v) {
      this._innerHTML = String(v ?? '');
      if (this._innerHTML === '') children.length = 0;
    },
    get textContent() {
      return this._textContent;
    },
    set textContent(v) {
      this._textContent = String(v ?? '');
    },
    get innerText() {
      return this._textContent;
    },
    set innerText(v) {
      this._textContent = String(v ?? '');
    },
    setAttribute(name, value) {
      const k = String(name);
      const v = String(value);
      attrs.set(k, v);
      if (k === 'class') this.className = v;
      if (k.startsWith('data-')) {
        const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        this.dataset[camel] = v;
      }
    },
    getAttribute(name) {
      const k = String(name);
      return attrs.has(k) ? attrs.get(k) : null;
    },
    removeAttribute(name) {
      attrs.delete(String(name));
    },
    hasAttribute(name) {
      return attrs.has(String(name));
    },
    appendChild(child) {
      if (!child) return child;
      if (child.parentNode && child.parentNode !== el && Array.isArray(child.parentNode.children)) {
        const idx = child.parentNode.children.indexOf(child);
        if (idx >= 0) child.parentNode.children.splice(idx, 1);
      }
      child.parentNode = el;
      child.parentElement = el;
      children.push(child);
      return child;
    },
    append(...nodes) {
      for (const n of nodes) {
        if (typeof n === 'string') {
          el.appendChild(ownerDocument.createTextNode(n));
        } else if (n) {
          el.appendChild(n);
        }
      }
    },
    prepend(...nodes) {
      for (let i = nodes.length - 1; i >= 0; i--) {
        const n = nodes[i];
        const node = typeof n === 'string' ? ownerDocument.createTextNode(n) : n;
        if (!node) continue;
        node.parentNode = el;
        node.parentElement = el;
        children.unshift(node);
      }
    },
    insertBefore(newNode, refNode) {
      if (!newNode) return newNode;
      if (!refNode) return el.appendChild(newNode);
      const idx = children.indexOf(refNode);
      newNode.parentNode = el;
      newNode.parentElement = el;
      if (idx >= 0) children.splice(idx, 0, newNode);
      else children.push(newNode);
      return newNode;
    },
    replaceChildren(...nodes) {
      for (const ch of children) {
        ch.parentNode = null;
        ch.parentElement = null;
      }
      children.length = 0;
      el.append(...nodes);
    },
    cloneNode() {
      return createMockElement(tag, ownerDocument);
    },
    removeChild(child) {
      const idx = children.indexOf(child);
      if (idx >= 0) {
        children.splice(idx, 1);
        child.parentNode = null;
        child.parentElement = null;
      }
      return child;
    },
    remove() {
      if (el.parentNode && typeof el.parentNode.removeChild === 'function') {
        el.parentNode.removeChild(el);
      }
    },
    contains(target) {
      if (target === el) return true;
      for (const ch of children) {
        if (typeof ch.contains === 'function' && ch.contains(target)) return true;
      }
      return false;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      const set = listeners.get(type);
      if (set) {
        set.delete(fn);
        if (set.size === 0) listeners.delete(type);
      }
    },
    dispatchEvent(ev) {
      const handlers = [...(listeners.get(ev?.type) || [])];
      for (const fn of handlers) fn.call(el, ev);
      return true;
    },
    querySelector(selector) {
      return el.querySelectorAll(selector)[0] || null;
    },
    querySelectorAll(selector) {
      const results = [];
      const sel = String(selector || '').trim();
      const walk = (node) => {
        for (const ch of node.children || []) {
          if (matchesSimpleSelector(ch, sel)) results.push(ch);
          walk(ch);
        }
      };
      walk(el);
      return results;
    },
    closest() {
      return null;
    },
    focus() {},
    blur() {},
    click() {
      el.dispatchEvent(new MockCustomEvent('click'));
    },
    getBoundingClientRect() {
      return { left: 0, top: 0, right: 320, bottom: 180, width: 320, height: 180, x: 0, y: 0 };
    },
    attachShadow() {
      const shadow = createMockElement('shadow-root', ownerDocument);
      shadow.host = el;
      el.shadowRoot = shadow;
      return shadow;
    }
  };

  if (tag === 'CANVAS') {
    el.width = 300;
    el.height = 150;
    const ctx2d = createMockCanvas2dContext();
    ctx2d.canvas = el;
    el.getContext = (type) => (type === '2d' ? ctx2d : null);
    el.toDataURL = () => 'data:image/png;base64,';
  }

  return el;
}

function matchesSimpleSelector(node, selector) {
  if (!node || !selector) return false;
  if (selector.startsWith('#')) {
    return node.id === selector.slice(1);
  }
  if (selector.startsWith('.')) {
    return node.classList && node.classList.contains(selector.slice(1));
  }
  const attrMatch = selector.match(/^\[([^=\]]+)(?:=["']?([^"'\]]+)["']?)?\]$/);
  if (attrMatch) {
    const val = node.getAttribute ? node.getAttribute(attrMatch[1]) : null;
    if (attrMatch[2] === undefined) return val !== null;
    return val === attrMatch[2];
  }
  return String(node.tagName || '').toLowerCase() === selector.toLowerCase();
}

function createMockDocument(docListeners) {
  const doc = {
    nodeType: 9,
    readyState: 'complete',
    visibilityState: 'visible',
    hidden: false,
    documentElement: null,
    head: null,
    body: null,
    createElement(tag) {
      return createMockElement(tag, doc);
    },
    createTextNode(text) {
      return { nodeType: 3, textContent: String(text ?? ''), parentNode: null, remove() {} };
    },
    createDocumentFragment() {
      return createMockElement('#fragment', doc);
    },
    getElementById(id) {
      const target = String(id || '');
      const roots = [doc.head, doc.body, doc.documentElement].filter(Boolean);
      const seen = new Set();
      const walk = (node) => {
        if (!node || seen.has(node)) return null;
        seen.add(node);
        if (node.id === target) return node;
        for (const ch of node.children || []) {
          const found = walk(ch);
          if (found) return found;
        }
        return null;
      };
      for (const r of roots) {
        const found = walk(r);
        if (found) return found;
      }
      return null;
    },
    querySelector(selector) {
      return doc.querySelectorAll(selector)[0] || null;
    },
    querySelectorAll(selector) {
      const out = [];
      const seen = new Set();
      const roots = [doc.head, doc.body].filter(Boolean);
      for (const r of roots) {
        for (const match of r.querySelectorAll(selector)) {
          if (!seen.has(match)) {
            seen.add(match);
            out.push(match);
          }
        }
      }
      return out;
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      const set = docListeners.get(type);
      if (set) {
        set.delete(fn);
        if (set.size === 0) docListeners.delete(type);
      }
    },
    dispatchEvent(ev) {
      const handlers = [...(docListeners.get(ev?.type) || [])];
      for (const fn of handlers) fn.call(doc, ev);
      return true;
    }
  };
  doc.documentElement = createMockElement('html', doc);
  doc.head = createMockElement('head', doc);
  doc.body = createMockElement('body', doc);
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);
  return doc;
}

function countMapListeners(map, key) {
  if (key !== undefined) {
    const set = map.get(key);
    return set ? set.size : 0;
  }
  let total = 0;
  for (const set of map.values()) total += set.size;
  return total;
}

/**
 * Pure JS (zero Node API) SillyTavern Virtual Host Factory.
 * Suitable for both Node vm sandboxes and standalone browser HTML sandboxes.
 */
export function createMockStHost(opts = {}) {
  const {
    initialStorage = {},
    chat = [],
    chatMetadata = null,
    chatId = 'mock-st-chat-1',
    extensionSettings = {},
    name1 = 'User',
    name2 = 'Assistant',
    characterId = 0,
    characters = [{ name: 'Assistant', avatar: 'assistant.png' }],
    worldbooks = {},
    charWorldbookNames = { primary: null, additional: [] },
    chatWorldbookName = null,
    globalWorldbookNames = [],
    tavernRegexes = [],
    onGenerateRaw = null,
    onEventEmit = null,
    onSetChatMessages = null,
    onGetVariables = null,
    onGetChatMessages = null,
    fetchImpl = null,
    document: customDocument = null
  } = opts;

  const localStorage = createMemoryStorage(initialStorage);
  const winListeners = new Map();
  const docListeners = new Map();
  const tavernListeners = new Map();
  const activeTimers = new Set();
  const activeIntervals = new Set();

  const dispatchedEvents = [];
  const emittedEvents = [];
  const setChatMessagesCalls = [];
  const generateRawCalls = [];
  const worldbookOps = [];

  const wbStore = new Map();
  for (const [wbName, entries] of Object.entries(worldbooks || {})) {
    wbStore.set(String(wbName), deepCloneSafe(entries));
  }

  let currentCharWbNames = deepCloneSafe(charWorldbookNames);
  let currentChatWbName = chatWorldbookName;
  let currentGlobalWbNames = deepCloneSafe(globalWorldbookNames);
  let generateRawHandler = typeof onGenerateRaw === 'function' ? onGenerateRaw : null;

  const session = {
    chat: Array.isArray(chat) ? chat : [],
    chatMeta: chatMetadata || { variables: {} },
    chatId: String(chatId),
    extensionSettings,
    name1,
    name2,
    characterId,
    characters
  };

  const mockDocument = customDocument || createMockDocument(docListeners);

  // 1. SillyTavern.getContext
  const SillyTavern = {
    getContext() {
      return {
        chat: session.chat,
        chatMetadata: session.chatMeta,
        chatId: session.chatId,
        extensionSettings: session.extensionSettings,
        name1: session.name1,
        name2: session.name2,
        characterId: session.characterId,
        characters: session.characters
      };
    }
  };

  // 2-4. eventOn / eventEmit / eventRemoveListener
  const eventOn = (evName, handler) => {
    if (typeof handler !== 'function') return;
    if (!tavernListeners.has(evName)) tavernListeners.set(evName, new Set());
    tavernListeners.get(evName).add(handler);
  };

  const eventRemoveListener = (evName, handler) => {
    const set = tavernListeners.get(evName);
    if (set) {
      set.delete(handler);
      if (set.size === 0) tavernListeners.delete(evName);
    }
  };

  const eventEmit = async (evName, ...args) => {
    emittedEvents.push({ evName, args });
    if (typeof onEventEmit === 'function') {
      await onEventEmit(evName, ...args);
    }
    const handlers = [...(tavernListeners.get(evName) || [])];
    const results = [];
    for (const fn of handlers) {
      results.push(await fn(...args));
    }
    return results;
  };

  // 5. getChatMessages
  const getChatMessages = async (msgId) => {
    if (typeof onGetChatMessages === 'function') {
      await onGetChatMessages({ msgId, chatId: session.chatId });
    }
    if (typeof msgId === 'string' && msgId.includes('-')) {
      const [startStr, endStr] = msgId.split('-');
      const start = Math.max(0, Number(startStr) || 0);
      const end = endStr === '' ? session.chat.length - 1 : Math.min(session.chat.length - 1, Number(endStr));
      const list = [];
      for (let i = start; i <= end; i++) {
        const m = session.chat[i];
        if (!m) continue;
        const text = m.message !== undefined ? m.message : (m.mes || '');
        list.push({
          message_id: i,
          role: m.is_user ? 'user' : 'assistant',
          name: m.name || (m.is_user ? session.name1 : session.name2),
          message: text
        });
      }
      return list;
    }
    const idx = Number(msgId);
    const msg = session.chat[idx];
    if (!msg) return [];
    const text = msg.message !== undefined ? msg.message : (msg.mes || '');
    return [
      {
        message_id: idx,
        role: msg.is_user ? 'user' : 'assistant',
        name: msg.name || (msg.is_user ? session.name1 : session.name2),
        message: text
      }
    ];
  };

  // 6. setChatMessages
  const setChatMessages = async (updates, updateOpts) => {
    setChatMessagesCalls.push({ updates: deepCloneSafe(updates), opts: updateOpts });
    for (const u of updates || []) {
      const target = session.chat[u.message_id];
      if (!target) continue;
      if ('message' in target) target.message = u.message;
      if ('mes' in target) target.mes = u.message;
      if (!('message' in target) && !('mes' in target)) target.message = u.message;
      if (Array.isArray(target.swipes)) {
        const sw = typeof target.swipe_id === 'number' ? target.swipe_id : 0;
        target.swipes[sw] = u.message;
      }
    }
    if (typeof onSetChatMessages === 'function') {
      await onSetChatMessages(updates, updateOpts);
    }
  };

  // 7. getVariables
  const getVariables = async ({ type, message_id } = {}) => {
    if (typeof onGetVariables === 'function') {
      await onGetVariables({ type, message_id, chatId: session.chatId });
    }
    if (type === 'chat') {
      return session.chatMeta.variables || {};
    }
    if (type === 'message') {
      const msg = session.chat[message_id];
      if (!msg) return {};
      const sw = typeof msg.swipe_id === 'number' ? msg.swipe_id : 0;
      return (Array.isArray(msg.variables) && msg.variables[sw]) || {};
    }
    return {};
  };

  // 8. replaceVariables
  const replaceVariables = async (nextVars, { type, message_id } = {}) => {
    if (type === 'chat') {
      session.chatMeta.variables = nextVars;
      return;
    }
    if (type === 'message') {
      const msg = session.chat[message_id];
      if (!msg) return;
      const sw = typeof msg.swipe_id === 'number' ? msg.swipe_id : 0;
      if (!Array.isArray(msg.variables)) msg.variables = [];
      msg.variables[sw] = nextVars;
    }
  };

  // 9. updateVariablesWith
  const updateVariablesWith = async (updater, varOpts = {}) => {
    const cur = await getVariables(varOpts);
    const next = typeof updater === 'function' ? updater(cur) : cur;
    await replaceVariables(next, varOpts);
    return next;
  };

  // 10-13. Worldbook APIs
  const getCharWorldbookNames = async () => deepCloneSafe(currentCharWbNames);
  const getChatWorldbookName = async () => currentChatWbName;
  const getGlobalWorldbookNames = async () => deepCloneSafe(currentGlobalWbNames);

  const getWorldbook = async (name) => {
    const key = String(name || '');
    worldbookOps.push({ op: 'get', name: key });
    if (!wbStore.has(key)) return null;
    return deepCloneSafe(wbStore.get(key));
  };

  const replaceWorldbook = async (name, entries) => {
    const key = String(name || '');
    const cloned = deepCloneSafe(Array.isArray(entries) ? entries : []);
    wbStore.set(key, cloned);
    worldbookOps.push({ op: 'replace', name: key, count: cloned.length });
    return true;
  };

  const createWorldbook = async (name, entries = []) => {
    const key = String(name || '');
    const cloned = deepCloneSafe(Array.isArray(entries) ? entries : []);
    wbStore.set(key, cloned);
    worldbookOps.push({ op: 'create', name: key, count: cloned.length });
    return true;
  };

  const getTavernRegexes = async () => deepCloneSafe(tavernRegexes);

  // 14. generateRaw (offline fake sub-API callback control)
  const generateRaw = async (genOpts = {}) => {
    generateRawCalls.push(deepCloneSafe(genOpts));
    if (typeof generateRawHandler === 'function') {
      return await generateRawHandler(genOpts);
    }
    return '';
  };

  // Tracked timers so tests never leak open handles
  const trackedSetTimeout = (fn, ms, ...args) => {
    const handle = setTimeout(() => {
      activeTimers.delete(handle);
      fn(...args);
    }, ms);
    if (handle && typeof handle.unref === 'function') handle.unref();
    activeTimers.add(handle);
    return handle;
  };

  const trackedClearTimeout = (handle) => {
    activeTimers.delete(handle);
    clearTimeout(handle);
  };

  const trackedSetInterval = (fn, ms, ...args) => {
    const handle = setInterval(fn, ms, ...args);
    if (handle && typeof handle.unref === 'function') handle.unref();
    activeIntervals.add(handle);
    return handle;
  };

  const trackedClearInterval = (handle) => {
    activeIntervals.delete(handle);
    clearInterval(handle);
  };

  class MockMutationObserver {
    constructor(cb) {
      this._cb = cb;
      this._connected = false;
    }
    observe() {
      this._connected = true;
    }
    disconnect() {
      this._connected = false;
    }
    takeRecords() {
      return [];
    }
  }

  class MockResizeObserver {
    constructor(cb) {
      this._cb = cb;
      this._connected = false;
    }
    observe() {
      this._connected = true;
    }
    unobserve() {}
    disconnect() {
      this._connected = false;
    }
  }

  const hostWin = {
    document: mockDocument,
    localStorage,
    CustomEvent: MockCustomEvent,
    Event: MockCustomEvent,
    MutationObserver: MockMutationObserver,
    ResizeObserver: MockResizeObserver,
    SillyTavern,
    tavern_events: TAVERN_EVENTS,
    eventOn,
    eventEmit,
    eventRemoveListener,
    getChatMessages,
    setChatMessages,
    getVariables,
    replaceVariables,
    updateVariablesWith,
    getCharWorldbookNames,
    getChatWorldbookName,
    getGlobalWorldbookNames,
    getWorldbook,
    replaceWorldbook,
    createWorldbook,
    getTavernRegexes,
    generateRaw,
    innerWidth: 1280,
    innerHeight: 800,
    devicePixelRatio: 1,
    matchMedia: () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {}
    }),
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    requestAnimationFrame: (cb) => trackedSetTimeout(() => cb(Date.now()), 16),
    cancelAnimationFrame: (id) => trackedClearTimeout(id),
    setTimeout: trackedSetTimeout,
    clearTimeout: trackedClearTimeout,
    setInterval: trackedSetInterval,
    clearInterval: trackedClearInterval,
    fetch: fetchImpl || (async () => {
      throw new Error('offline mock host: unexpected fetch call');
    }),
    addEventListener(type, fn) {
      if (typeof fn !== 'function') return;
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      const set = winListeners.get(type);
      if (set) {
        set.delete(fn);
        if (set.size === 0) winListeners.delete(type);
      }
    },
    dispatchEvent(ev) {
      dispatchedEvents.push(ev);
      const handlers = [...(winListeners.get(ev?.type) || [])];
      for (const fn of handlers) fn.call(hostWin, ev);
      return true;
    }
  };
  hostWin.window = hostWin;
  hostWin.self = hostWin;
  hostWin.top = hostWin;
  hostWin.parent = hostWin;

  // High-level chat lifecycle helpers
  const pushMessage = async (msgSpec = {}, { emit = false } = {}) => {
    const text = msgSpec.message !== undefined ? String(msgSpec.message) : String(msgSpec.mes || '');
    const isUser = Boolean(msgSpec.is_user);
    const swipes = Array.isArray(msgSpec.swipes) ? [...msgSpec.swipes] : [text];
    const swipeId = typeof msgSpec.swipe_id === 'number' ? msgSpec.swipe_id : 0;
    const entry = {
      is_user: isUser,
      name: msgSpec.name || (isUser ? session.name1 : session.name2),
      message: swipes[swipeId] ?? text,
      mes: swipes[swipeId] ?? text,
      swipes,
      swipe_id: swipeId,
      variables: Array.isArray(msgSpec.variables) ? msgSpec.variables : [{}]
    };
    session.chat.push(entry);
    const floorId = session.chat.length - 1;
    if (emit) {
      await eventEmit(isUser ? TAVERN_EVENTS.MESSAGE_SENT : TAVERN_EVENTS.MESSAGE_RECEIVED, floorId);
    }
    return floorId;
  };

  const editMessage = async (floorId, nextText, { emit = true } = {}) => {
    const msg = session.chat[floorId];
    if (!msg) throw new Error(`editMessage: floor ${floorId} not found`);
    const text = String(nextText);
    msg.message = text;
    msg.mes = text;
    if (Array.isArray(msg.swipes)) {
      const sw = typeof msg.swipe_id === 'number' ? msg.swipe_id : 0;
      msg.swipes[sw] = text;
    }
    if (emit) {
      await eventEmit(TAVERN_EVENTS.MESSAGE_EDITED, floorId);
    }
    return msg;
  };

  const swipeMessage = async (floorId, nextTextOrIdx, { emit = true } = {}) => {
    const msg = session.chat[floorId];
    if (!msg) throw new Error(`swipeMessage: floor ${floorId} not found`);
    if (!Array.isArray(msg.swipes)) {
      msg.swipes = [msg.message !== undefined ? msg.message : (msg.mes || '')];
    }
    if (!Array.isArray(msg.variables)) {
      msg.variables = [{}];
    }
    let nextIdx;
    if (typeof nextTextOrIdx === 'number') {
      nextIdx = nextTextOrIdx;
    } else {
      msg.swipes.push(String(nextTextOrIdx));
      nextIdx = msg.swipes.length - 1;
      if (!msg.variables[nextIdx]) msg.variables[nextIdx] = {};
    }
    msg.swipe_id = nextIdx;
    const nextText = msg.swipes[nextIdx] ?? '';
    msg.message = nextText;
    msg.mes = nextText;
    if (emit) {
      await eventEmit(TAVERN_EVENTS.MESSAGE_SWIPED, floorId);
    }
    return { floorId, swipeId: nextIdx, message: nextText };
  };

  const deleteMessage = async (floorId, { emit = true } = {}) => {
    if (floorId < 0 || floorId >= session.chat.length) {
      throw new Error(`deleteMessage: floor ${floorId} out of bounds`);
    }
    const [removed] = session.chat.splice(floorId, 1);
    if (emit) {
      await eventEmit(TAVERN_EVENTS.MESSAGE_DELETED, floorId);
    }
    return removed;
  };

  const switchChat = async ({
    chatId: nextId,
    chat: nextChat = [],
    chatMetadata: nextMeta = null,
    emit = true
  } = {}) => {
    session.chatId = String(nextId || `chat-${Date.now()}`);
    session.chat = Array.isArray(nextChat) ? nextChat : [];
    session.chatMeta = nextMeta || { variables: {} };
    if (emit) {
      await eventEmit(TAVERN_EVENTS.CHAT_CHANGED, session.chatId);
    }
  };

  const setGenerateRawHandler = (fn) => {
    generateRawHandler = typeof fn === 'function' ? fn : null;
  };

  const cleanupAllKnownModules = () => {
    if (typeof hostWin.__MVU_THEATER_ASSEMBLY_CLEANUP__ === 'function') {
      hostWin.__MVU_THEATER_ASSEMBLY_CLEANUP__();
    }
    if (typeof hostWin.__MVU_SUBAPI_CLEANUP__ === 'function') {
      hostWin.__MVU_SUBAPI_CLEANUP__();
    }
    if (typeof hostWin.__MVU_MAP_ATLAS_CLEANUP__ === 'function') {
      hostWin.__MVU_MAP_ATLAS_CLEANUP__();
    }
    if (typeof hostWin.__MVU_RENDER_CLEANUP__ === 'function') {
      hostWin.__MVU_RENDER_CLEANUP__();
    }
    if (typeof hostWin.__SIMPLE_MVU_V5_CLEANUP__ === 'function') {
      hostWin.__SIMPLE_MVU_V5_CLEANUP__(true);
    }
    if (hostWin.MVU_ASSET_BRIDGE && typeof hostWin.MVU_ASSET_BRIDGE.destroy === 'function') {
      hostWin.MVU_ASSET_BRIDGE.destroy();
    }
  };

  const dispose = () => {
    cleanupAllKnownModules();
    for (const h of activeTimers) clearTimeout(h);
    activeTimers.clear();
    for (const h of activeIntervals) clearInterval(h);
    activeIntervals.clear();
  };

  return {
    hostWin,
    document: mockDocument,
    localStorage,
    tavernEvents: TAVERN_EVENTS,
    get chat() {
      return session.chat;
    },
    get chatMeta() {
      return session.chatMeta;
    },
    get chatId() {
      return session.chatId;
    },
    // Host APIs exposed directly for convenience
    SillyTavern,
    eventOn,
    eventEmit,
    eventRemoveListener,
    emitTavernEvent: eventEmit,
    getChatMessages,
    setChatMessages,
    getVariables,
    replaceVariables,
    updateVariablesWith,
    getCharWorldbookNames,
    getChatWorldbookName,
    getGlobalWorldbookNames,
    getWorldbook,
    replaceWorldbook,
    createWorldbook,
    getTavernRegexes,
    generateRaw,
    // Lifecycle & offline controls
    pushMessage,
    editMessage,
    swipeMessage,
    deleteMessage,
    switchChat,
    setGenerateRawHandler,
    setCharWorldbookNames(val) {
      currentCharWbNames = deepCloneSafe(val);
    },
    setChatWorldbookName(val) {
      currentChatWbName = val;
    },
    setGlobalWorldbookNames(val) {
      currentGlobalWbNames = deepCloneSafe(val);
    },
    // Observability & cleanup
    dispatchedEvents,
    emittedEvents,
    setChatMessagesCalls,
    generateRawCalls,
    worldbookOps,
    worldbookStore: wbStore,
    winListeners,
    docListeners,
    tavernListeners,
    activeTimers,
    activeIntervals,
    getTavernListenerCount: (evName) => countMapListeners(tavernListeners, evName),
    getWindowListenerCount: (type) => countMapListeners(winListeners, type),
    getDocumentListenerCount: (type) => countMapListeners(docListeners, type),
    cleanupAllKnownModules,
    dispose
  };
}

// ============================================================================
// Node.js VM Loader Layer (lazy node:* imports so browser ESM imports succeed)
// ============================================================================

async function importNodeBuiltins() {
  const [fs, path, vm, url] = await Promise.all([
    import('node:fs'),
    import('node:path'),
    import('node:vm'),
    import('node:url')
  ]);
  return { fs, path, vm, url };
}

export async function createNodeWindowHost(opts = {}) {
  const { vm } = await importNodeBuiltins();
  const host = createMockStHost(opts);
  const { hostWin } = host;

  const silentConsole = opts.console || {
    log() {},
    info() {},
    warn() {},
    error() {},
    debug() {}
  };

  // Build VM context where globalThis === window === hostWin
  hostWin.console = silentConsole;
  hostWin.structuredClone = typeof structuredClone === 'function' ? structuredClone : deepCloneSafe;
  hostWin.AbortController = typeof AbortController !== 'undefined' ? AbortController : undefined;
  hostWin.URL = typeof URL !== 'undefined' ? URL : undefined;
  hostWin.Blob = typeof Blob !== 'undefined' ? Blob : undefined;
  hostWin.TextEncoder = typeof TextEncoder !== 'undefined' ? TextEncoder : undefined;
  hostWin.TextDecoder = typeof TextDecoder !== 'undefined' ? TextDecoder : undefined;
  hostWin.performance = typeof performance !== 'undefined' ? performance : { now: () => Date.now() };
  hostWin.navigator = { userAgent: 'MockSTHost/1.0', clipboard: { writeText: async () => {} } };
  hostWin.atob = typeof atob === 'function' ? atob : (b64) => Buffer.from(b64, 'base64').toString('binary');
  hostWin.btoa = typeof btoa === 'function' ? btoa : (str) => Buffer.from(str, 'binary').toString('base64');

  const vmContext = vm.createContext(hostWin);
  host.vmContext = vmContext;
  return host;
}

export async function loadModulesIntoHost(hostBundle, moduleIds, opts = {}) {
  const { fs, path, vm, url } = await importNodeBuiltins();
  const repoRoot = opts.repoRoot || path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
  const vmContext = hostBundle.vmContext;
  if (!vmContext) {
    throw new Error('loadModulesIntoHost requires a host created by createNodeWindowHost()');
  }
  if (!hostBundle._loadedModuleIds) {
    hostBundle._loadedModuleIds = new Set();
  }

  const ids = Array.isArray(moduleIds) ? moduleIds : [moduleIds];
  const loaded = [];

  for (const id of ids) {
    const meta = REPO_MODULES[id];
    if (!meta) {
      throw new Error(`Unknown REPO_MODULES id: "${id}"`);
    }
    const absPath = path.join(repoRoot, meta.bundlePath);
    const rawCode = fs.readFileSync(absPath, 'utf8');
    const isReload = hostBundle._loadedModuleIds.has(id);
    const code = isReload && meta.layer.startsWith('theater')
      ? `;(function(){\n${rawCode}\n})();`
      : rawCode;

    vm.runInContext(code, vmContext, { filename: absPath });
    hostBundle._loadedModuleIds.add(id);

    // Mirror top-level lexical bindings (const/let) onto hostWin for uniform access
    for (const sym of meta.globals) {
      if (hostBundle.hostWin[sym] === undefined) {
        try {
          const val = vm.runInContext(`typeof ${sym} !== 'undefined' ? ${sym} : undefined`, vmContext);
          if (val !== undefined) {
            hostBundle.hostWin[sym] = val;
          }
        } catch (_) {
          // Ignore if symbol is not declared in this module
        }
      }
    }

    loaded.push({ id, path: absPath, globals: meta.globals, isReload });
  }

  return loaded;
}
