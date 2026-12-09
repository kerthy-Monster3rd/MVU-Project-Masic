import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const CORE_SCRIPT_PATH = path.join(
  REPO_ROOT,
  'tavern-suite/scripts/src/script-MVU核心状态引擎-v7.8.44-core.js'
);
const CORE_SCRIPT_SRC = fs.readFileSync(CORE_SCRIPT_PATH, 'utf8');

function toPlain(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function createMemoryStorage(initial = {}) {
  const store = new Map();
  for (const [k, v] of Object.entries(initial)) {
    store.set(k, typeof v === 'string' ? v : JSON.stringify(v));
  }
  return {
    get length() {
      return store.size;
    },
    key(index) {
      return [...store.keys()][index] ?? null;
    },
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(String(key), String(value));
    },
    removeItem(key) {
      store.delete(String(key));
    },
    clear() {
      store.clear();
    }
  };
}

class MockClassList {
  constructor(el) {
    this._el = el;
  }
  _set() {
    return new Set(String(this._el.className || '').split(/\s+/).filter(Boolean));
  }
  _write(set) {
    this._el.className = [...set].join(' ');
  }
  add(...names) {
    const s = this._set();
    for (const n of names) if (n) s.add(n);
    this._write(s);
  }
  remove(...names) {
    const s = this._set();
    for (const n of names) s.delete(n);
    this._write(s);
  }
  toggle(name, force) {
    const s = this._set();
    const shouldAdd = force === undefined ? !s.has(name) : Boolean(force);
    if (shouldAdd) s.add(name);
    else s.delete(name);
    this._write(s);
    return shouldAdd;
  }
  contains(name) {
    return this._set().has(name);
  }
}

class MockElement {
  constructor(tagName, ownerDoc) {
    this.tagName = String(tagName || 'div').toUpperCase();
    this.ownerDocument = ownerDoc;
    this.children = [];
    this.parentNode = null;
    this.attributes = new Map();
    this.listeners = new Map();
    this.style = { cssText: '' };
    this.className = '';
    this.classList = new MockClassList(this);
    this.id = '';
    this.type = '';
    this.title = '';
    this.disabled = false;
    this.open = false;
    this.selected = false;
    this.scrollTop = 0;
    this._textContent = '';
    this._innerHTML = '';
    this._value = '';
    this.shadowRoot = null;
  }
  get isConnected() {
    let cur = this;
    while (cur) {
      if (cur === this.ownerDocument.body || cur === this.ownerDocument.documentElement) return true;
      cur = cur.parentNode || cur.host || null;
    }
    return false;
  }
  get textContent() {
    if (this.children.length === 0) return this._textContent;
    return this._textContent + this.children.map((c) => c.textContent).join('');
  }
  set textContent(val) {
    this.children = [];
    this._textContent = String(val ?? '');
  }
  get innerHTML() {
    return this._innerHTML;
  }
  set innerHTML(val) {
    this._innerHTML = String(val ?? '');
    this.children = [];
    this._textContent = '';
    const m = this._innerHTML.match(/<([a-z0-9-]+)\s+class="([^"]+)"[^>]*>/i);
    if (m) {
      const child = new MockElement(m[1], this.ownerDocument);
      child.className = m[2];
      this.appendChild(child);
    }
  }
  get value() {
    return this._value;
  }
  set value(val) {
    this._value = String(val ?? '');
  }
  setAttribute(k, v) {
    const key = String(k);
    const val = String(v);
    this.attributes.set(key, val);
    if (key === 'id') this.id = val;
    if (key === 'class') this.className = val;
  }
  getAttribute(k) {
    return this.attributes.has(k) ? this.attributes.get(k) : null;
  }
  appendChild(child) {
    if (!child) return child;
    if (child.parentNode && Array.isArray(child.parentNode.children)) {
      const idx = child.parentNode.children.indexOf(child);
      if (idx >= 0) child.parentNode.children.splice(idx, 1);
    }
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  append(...nodes) {
    for (const n of nodes) {
      if (typeof n === 'string') {
        this._textContent += n;
      } else if (n) {
        this.appendChild(n);
      }
    }
  }
  replaceChildren(...nodes) {
    for (const c of this.children) c.parentNode = null;
    this.children = [];
    this._textContent = '';
    this.append(...nodes);
  }
  remove() {
    if (this.parentNode && Array.isArray(this.parentNode.children)) {
      const idx = this.parentNode.children.indexOf(this);
      if (idx >= 0) this.parentNode.children.splice(idx, 1);
    }
    this.parentNode = null;
  }
  attachShadow() {
    const sr = new MockElement('#shadow-root', this.ownerDocument);
    sr.host = this;
    this.shadowRoot = sr;
    return sr;
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
  }
  removeEventListener(type, fn) {
    this.listeners.get(type)?.delete(fn);
  }
  dispatchEvent(ev) {
    const set = this.listeners.get(ev.type);
    if (set) {
      for (const fn of [...set]) {
        fn({ target: this, currentTarget: this, preventDefault() {}, stopPropagation() {}, ...ev });
      }
    }
    return true;
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 48, height: 48, right: 48, bottom: 48 };
  }
  querySelectorAll(selector) {
    const out = [];
    const match = (el) => {
      if (selector.startsWith('.')) {
        return el.classList.contains(selector.slice(1));
      }
      if (selector.startsWith('#')) {
        return el.id === selector.slice(1);
      }
      const attrMatch = selector.match(/^([a-z0-9_-]*)\[([a-z0-9_-]+)="([^"]+)"\]$/i);
      if (attrMatch) {
        const [, tag, attr, val] = attrMatch;
        if (tag && el.tagName !== tag.toUpperCase()) return false;
        return el.getAttribute(attr) === val;
      }
      return el.tagName === selector.toUpperCase();
    };
    const walk = (node) => {
      for (const c of node.children) {
        if (match(c)) out.push(c);
        walk(c);
      }
    };
    walk(this);
    return out;
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
}

function createMockDocument() {
  const doc = {
    body: null,
    documentElement: null,
    createElement(tag) {
      return new MockElement(tag, doc);
    },
    getElementById(id) {
      return doc.body?.querySelector(`#${id}`) || null;
    }
  };
  doc.documentElement = new MockElement('html', doc);
  doc.body = new MockElement('body', doc);
  doc.documentElement.appendChild(doc.body);
  return doc;
}

function createInitialStat(extra = {}) {
  return {
    '环境': {
      '时间': '第1天 08:00',
      '地点': '起始营地',
      '当前目标': '巡逻营地',
      '地点简记': '整装待发的营地'
    },
    '主角': {
      '姓名': '艾伦',
      '职业与等级': '1级 冒险者(PB+2)',
      '熟练加值': 2,
      '生命值': 20,
      '最大生命值': 20,
      '精力或法力': 10,
      '最大精力或法力': 10,
      '护甲等级AC': 11,
      '异常DC': 11,
      '理智(底线)': 10,
      '最大理智': 10,
      '金钱': 50,
      '经验值': 0,
      '当前武器': '无(徒手1d4钝击|力或敏)',
      '当前防具': '无(基础AC10+敏调)'
    },
    '属性': {
      '力量STR': 10,
      '敏捷DEX': 12,
      '体质CON': 14,
      '智力INT': 10,
      '感知WIS': 12,
      '魅力CHA': 10
    },
    '状态Buff': {},
    '战斗': {},
    '技能': {},
    '道具': {},
    '任务': {},
    '角色': {},
    ...extra
  };
}

function buildTestRulePack(id = 'coc_investigator', tracker = null) {
  return {
    id,
    label: 'CoC 现代调查员规则包',
    version: '1.2.0',
    description: '现代调查规则包',
    config: {
      defaultRoleTitle: '调查员',
      autoSyncPB: false,
      autoDefaultEquipFill: false,
      autoCalcAC: true,
      autoCalcDC: true,
      autoLevelUp: false
    },
    expCurve: [
      { lvl: 1, exp: 0, pb: 0 },
      { lvl: 2, exp: 50, pb: 1 },
      { lvl: 3, exp: 120, pb: 2 }
    ],
    hooks: {
      computeAC(ctx) {
        if (tracker) tracker.acCalls += 1;
        return 7;
      },
      computeDC(ctx) {
        if (tracker) tracker.dcCalls += 1;
        return 14;
      }
    }
  };
}

const TAVERN_EVENTS = Object.freeze({
  CHAT_CHANGED: 'chat_id_changed',
  MESSAGE_SENT: 'message_sent',
  GENERATION_STARTED: 'generation_started',
  GENERATION_STOPPED: 'generation_stopped',
  GENERATION_ENDED: 'generation_ended',
  MESSAGE_RECEIVED: 'message_received',
  MESSAGE_EDITED: 'message_edited',
  MESSAGE_SWIPED: 'message_swiped',
  MESSAGE_DELETED: 'message_deleted'
});

function createCoreSandbox({
  initialStorage = {},
  chat = [],
  chatMetadata = null,
  chatId = 'chat-rp-1',
  worldbooks = {},
  chatWorldbookName = '',
  withDom = false
} = {}) {
  const activeTimers = new Set();
  const dispatchedEvents = [];
  const consoleWarns = [];
  const toastrCalls = [];
  const localStorage = createMemoryStorage(initialStorage);
  const session = {
    chat,
    chatMeta: chatMetadata || { variables: {} },
    chatId,
    chatWorldbookName,
    worldbooks: { ...worldbooks }
  };

  const tavernListeners = new Map();
  const eventOn = (evName, handler) => {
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
  const emitTavernEvent = (evName, ...args) => {
    const set = tavernListeners.get(evName);
    if (!set) return;
    for (const fn of [...set]) fn(...args);
  };

  class MockCustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.detail = init.detail;
    }
  }

  const mockDoc = withDom ? createMockDocument() : {};

  const hostWin = {
    document: mockDoc,
    localStorage,
    innerWidth: 1024,
    innerHeight: 768,
    devicePixelRatio: 1,
    isSecureContext: true,
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent(ev) {
      dispatchedEvents.push(ev);
      return true;
    },
    toastr: {
      info(msg) { toastrCalls.push({ type: 'info', msg }); },
      success(msg) { toastrCalls.push({ type: 'success', msg }); },
      warning(msg) { toastrCalls.push({ type: 'warn', msg }); },
      error(msg) { toastrCalls.push({ type: 'error', msg }); }
    },
    SillyTavern: {
      getContext() {
        return { chat: session.chat, chatMetadata: session.chatMeta, chatId: session.chatId };
      }
    }
  };
  hostWin.window = hostWin;
  hostWin.top = hostWin;
  hostWin.parent = hostWin;

  const trackedSetTimeout = (fn, ms, ...args) => {
    const handle = setTimeout(() => {
      activeTimers.delete(handle);
      fn(...args);
    }, ms);
    if (typeof handle.unref === 'function') handle.unref();
    activeTimers.add(handle);
    return handle;
  };
  const trackedClearTimeout = (handle) => {
    activeTimers.delete(handle);
    clearTimeout(handle);
  };

  const getChatMessages = async (msgId) => {
    const msg = session.chat[msgId];
    if (!msg) return [];
    return [{ role: msg.is_user ? 'user' : 'assistant', message: msg.message || '' }];
  };

  const getVariables = async ({ type, message_id } = {}) => {
    if (type === 'chat') return session.chatMeta.variables || {};
    if (type === 'message') {
      const msg = session.chat[message_id];
      if (!msg) return {};
      const swipeIdx = typeof msg.swipe_id === 'number' ? msg.swipe_id : 0;
      return (Array.isArray(msg.variables) && msg.variables[swipeIdx]) || {};
    }
    return {};
  };

  const replaceVariables = async (nextVars, { type, message_id } = {}) => {
    if (type === 'chat') {
      session.chatMeta.variables = nextVars;
      return;
    }
    if (type === 'message') {
      const msg = session.chat[message_id];
      if (!msg) return;
      const swipeIdx = typeof msg.swipe_id === 'number' ? msg.swipe_id : 0;
      if (!Array.isArray(msg.variables)) msg.variables = [];
      msg.variables[swipeIdx] = nextVars;
    }
  };

  const getChatWorldbookName = async () => session.chatWorldbookName || '';
  const getWorldbook = async (name) => {
    if (session.worldbooks && Object.prototype.hasOwnProperty.call(session.worldbooks, name)) {
      return session.worldbooks[name];
    }
    return [];
  };

  const sandboxConsole = {
    log() {},
    warn(...args) {
      consoleWarns.push(args.map((a) => String(a)).join(' '));
    },
    error() {}
  };

  const sandbox = {
    window: hostWin,
    globalThis: hostWin,
    document: hostWin.document,
    localStorage,
    CustomEvent: MockCustomEvent,
    SillyTavern: hostWin.SillyTavern,
    toastr: hostWin.toastr,
    tavern_events: TAVERN_EVENTS,
    eventOn,
    eventRemoveListener,
    getChatMessages,
    getVariables,
    replaceVariables,
    getChatWorldbookName,
    getWorldbook,
    setTimeout: trackedSetTimeout,
    clearTimeout: trackedClearTimeout,
    console: sandboxConsole,
    structuredClone
  };

  const context = vm.createContext(sandbox);
  vm.runInContext(CORE_SCRIPT_SRC, context, { filename: CORE_SCRIPT_PATH });

  const dispose = () => {
    if (typeof hostWin.__SIMPLE_MVU_V5_CLEANUP__ === 'function') {
      hostWin.__SIMPLE_MVU_V5_CLEANUP__(true);
    }
    for (const handle of activeTimers) clearTimeout(handle);
    activeTimers.clear();
  };

  return {
    core: hostWin.__MVU_CORE__,
    hostWin,
    mockDoc,
    localStorage,
    consoleWarns,
    toastrCalls,
    dispatchedEvents,
    session,
    emitTavernEvent,
    dispose
  };
}

function makeInitVarBook(initObj) {
  return [{
    name: '[InitVar]',
    enabled: false,
    content: JSON.stringify(initObj)
  }];
}

describe('M6-3: 单聊 [InitVar] 规则包绑定、诊断报告与终端选择器', () => {
  it('1. [InitVar] 指定已注册 rulePackId 时生效（含配置/经验曲线/钩子/锁定拦截）且不污染全局偏好', async () => {
    const tracker = { acCalls: 0, dcCalls: 0 };
    const initObj = createInitialStat({
      __mvu_config: {
        rulePackId: 'coc_investigator',
        autoCalcDC: true
      }
    });
    const env = createCoreSandbox({
      chat: [
        { is_user: false, message: '开场白' },
        {
          is_user: false,
          message: '测试楼层\n<UpdateVariable>\n_.add("主角.经验值", 60);\n</UpdateVariable>'
        }
      ],
      chatWorldbookName: 'WB_COC_CARD',
      worldbooks: {
        WB_COC_CARD: makeInitVarBook(initObj)
      }
    });

    try {
      const events = [];
      env.core.on('rule_pack_changed', (p) => events.push(toPlain(p)));

      assert.equal(env.core.registerRulePack(buildTestRulePack('coc_investigator', tracker)), true);
      // 尚未加载 [InitVar] 前，全局与有效包均为 d20_fantasy
      assert.equal(env.core.getActiveRulePack().id, 'd20_fantasy');

      // 处理 L1 会触发 ensureInitData -> loadInitVar -> applyChatConfigOverrides
      await env.core.processBatchFloor(1);
      await env.core.finalizeBatchSync();

      // 生效包应切为 coc_investigator，且触发 rule_pack_changed
      assert.equal(env.core.getActiveRulePack().id, 'coc_investigator');
      assert.equal(events.length, 1);
      assert.equal(events[0].prevId, 'd20_fantasy');
      assert.equal(events[0].packId, 'coc_investigator');

      // 钩子与配置生效：computeAC 返回 7，computeDC 返回 14，autoLevelUp 为 false 所以不升级
      const stat1 = await env.core.getStat(1);
      assert.equal(stat1['主角']['护甲等级AC'], 7);
      assert.equal(stat1['主角']['异常DC'], 14);
      assert.equal(stat1['主角']['经验值'], 60);
      assert.ok(tracker.acCalls >= 1);
      assert.ok(tracker.dcCalls >= 1);

      // 单聊锁定期间，setActiveRulePack 告警拦截并返回 false，不修改全局偏好
      const switched = env.core.setActiveRulePack('d20_fantasy');
      assert.equal(switched, false);
      assert.ok(env.consoleWarns.some((w) => w.includes('锁定规则包')));
      assert.equal(env.core.getActiveRulePack().id, 'coc_investigator');

      // 全局 SIMPLE_MVU_V5_PREFS 不被污染
      const rawPrefs = env.localStorage.getItem('SIMPLE_MVU_V5_PREFS');
      const parsedPrefs = rawPrefs ? JSON.parse(rawPrefs) : {};
      assert.notEqual(parsedPrefs.activeRulePackId, 'coc_investigator');
    } finally {
      env.dispose();
    }
  });

  it('2. [InitVar] 指定未注册 rulePackId 时静默回退，随后 registerRulePack 晚注册自动激活并派发事件', async () => {
    const initObj = createInitialStat({
      __mvu_config: {
        rulePackId: 'late_cyberpunk'
      }
    });
    const env = createCoreSandbox({
      chat: [{ is_user: false, message: '开场白' }],
      chatWorldbookName: 'WB_LATE',
      worldbooks: {
        WB_LATE: makeInitVarBook(initObj)
      }
    });

    try {
      const events = [];
      env.core.on('rule_pack_changed', (p) => events.push(toPlain(p)));

      await env.core.processBatchFloor(0);
      await env.core.finalizeBatchSync();

      // 未注册时静默回退 d20_fantasy
      assert.equal(env.core.getActiveRulePack().id, 'd20_fantasy');
      const diagBefore = await env.core.getDiagnosticReport();
      assert.equal(diagBefore.rulePack.activeId, 'd20_fantasy');
      assert.equal(diagBefore.rulePack.chatLocked, false);
      assert.equal(diagBefore.rulePack.chatRequestedId, 'late_cyberpunk');
      assert.equal(events.length, 0);

      // 晚注册后自动激活并派发 rule_pack_changed
      assert.equal(env.core.registerRulePack(buildTestRulePack('late_cyberpunk')), true);
      assert.equal(env.core.getActiveRulePack().id, 'late_cyberpunk');
      assert.equal(events.length, 1);
      assert.equal(events[0].prevId, 'd20_fantasy');
      assert.equal(events[0].packId, 'late_cyberpunk');

      const diagAfter = await env.core.getDiagnosticReport();
      assert.equal(diagAfter.rulePack.activeId, 'late_cyberpunk');
      assert.equal(diagAfter.rulePack.chatLocked, true);
      assert.equal(diagAfter.rulePack.chatRequestedId, 'late_cyberpunk');
    } finally {
      env.dispose();
    }
  });

  it('3. 切聊 / resetChatSession / 无 [InitVar] 后释放单聊锁定并恢复全局规则包', async () => {
    const initObj = createInitialStat({
      __mvu_config: { rulePackId: 'coc_investigator' }
    });
    const env = createCoreSandbox({
      chat: [{ is_user: false, message: '开场白' }],
      chatWorldbookName: 'WB_LOCK',
      worldbooks: {
        WB_LOCK: makeInitVarBook(initObj),
        WB_EMPTY: []
      }
    });

    try {
      env.core.registerRulePack(buildTestRulePack('coc_investigator'));
      env.core.registerRulePack({ id: 'wuxia_pack', label: '武侠规则包', version: '2.0.0', config: {} });
      assert.equal(env.core.setActiveRulePack('wuxia_pack'), true);

      await env.core.processBatchFloor(0);
      await env.core.finalizeBatchSync();
      assert.equal(env.core.getActiveRulePack().id, 'coc_investigator');

      // resetChatSession 应释放锁定，恢复全局 wuxia_pack
      await env.core.resetChatSession({ removeChatInitVar: false, markPurged: false });
      assert.equal(env.core.getActiveRulePack().id, 'wuxia_pack');
      assert.equal((await env.core.getDiagnosticReport()).rulePack.chatLocked, false);

      // 重新进入锁定态
      await env.core.processBatchFloor(0);
      await env.core.finalizeBatchSync();
      assert.equal(env.core.getActiveRulePack().id, 'coc_investigator');

      // 切换到无 [InitVar] 的对话（触发 CHAT_CHANGED）
      env.session.chatId = 'chat-rp-2';
      env.session.chatWorldbookName = 'WB_EMPTY';
      env.session.chat = [{ is_user: false, message: '纯叙事开场白' }];
      env.session.chatMeta = { variables: {} };
      env.emitTavernEvent(TAVERN_EVENTS.CHAT_CHANGED);

      assert.equal(env.core.getActiveRulePack().id, 'wuxia_pack');
      const diag = await env.core.getDiagnosticReport();
      assert.equal(diag.rulePack.activeId, 'wuxia_pack');
      assert.equal(diag.rulePack.globalId, 'wuxia_pack');
      assert.equal(diag.rulePack.chatLocked, false);
      assert.equal(diag.rulePack.chatRequestedId, null);
    } finally {
      env.dispose();
    }
  });

  it('4. importSuiteConfig 恢复备份时保留单聊规则包锁定', async () => {
    const initObj = createInitialStat({
      __mvu_config: { rulePackId: 'coc_investigator', autoCalcAC: false }
    });
    const env = createCoreSandbox({
      chat: [{ is_user: false, message: '开场白' }],
      chatWorldbookName: 'WB_IMPORT',
      worldbooks: {
        WB_IMPORT: makeInitVarBook(initObj)
      }
    });

    try {
      env.core.registerRulePack(buildTestRulePack('coc_investigator'));
      env.core.registerRulePack({ id: 'wuxia_pack', label: '武侠规则包', version: '2.0.0', config: {} });

      await env.core.processBatchFloor(0);
      await env.core.finalizeBatchSync();
      assert.equal(env.core.getActiveRulePack().id, 'coc_investigator');

      const payload = toPlain(env.core.exportSuiteConfig());
      payload.storage.SIMPLE_MVU_V5_PREFS = {
        ...(payload.storage.SIMPLE_MVU_V5_PREFS || {}),
        prefsVer: 80,
        activeRulePackId: 'wuxia_pack'
      };
      const importRes = env.core.importSuiteConfig(JSON.stringify(payload));
      assert.equal(importRes.ok, true);

      // 单聊锁定仍然保留 coc_investigator，同时全局 globalId 更新为 wuxia_pack
      assert.equal(env.core.getActiveRulePack().id, 'coc_investigator');
      const diag = toPlain(await env.core.getDiagnosticReport());
      assert.equal(diag.rulePack.activeId, 'coc_investigator');
      assert.equal(diag.rulePack.globalId, 'wuxia_pack');
      assert.equal(diag.rulePack.chatLocked, true);
      assert.deepEqual(diag.rulePack.chatOverrideKeys, ['autoCalcAC']);
    } finally {
      env.dispose();
    }
  });

  it('5. getDiagnosticReport().rulePack 在默认/切换/锁定/回退态下字段完整且可 JSON 序列化', async () => {
    const env = createCoreSandbox({
      chat: [{ is_user: false, message: '开场白' }],
      chatWorldbookName: 'WB_DIAG',
      worldbooks: {
        WB_DIAG: makeInitVarBook(createInitialStat({
          __mvu_config: { rulePackId: 'missing_pack', autoCalcDC: false }
        }))
      }
    });

    try {
      // 默认态
      const d0 = toPlain(await env.core.getDiagnosticReport());
      assert.equal(d0.schema, 'MVU_DIAGNOSTIC_V1');
      assert.doesNotThrow(() => JSON.stringify(d0));
      assert.equal(d0.rulePack.activeId, 'd20_fantasy');
      assert.equal(d0.rulePack.builtin, true);
      assert.equal(d0.rulePack.globalId, 'd20_fantasy');
      assert.equal(d0.rulePack.chatLocked, false);
      assert.equal(d0.rulePack.chatRequestedId, null);
      assert.deepEqual(d0.rulePack.registeredIds, ['d20_fantasy']);
      assert.deepEqual(d0.rulePack.activeHooks, []);
      assert.deepEqual(d0.rulePack.userOverrideKeys, []);
      assert.deepEqual(d0.rulePack.chatOverrideKeys, []);

      // 切换全局包
      env.core.registerRulePack(buildTestRulePack('coc_investigator'));
      env.core.setActiveRulePack('coc_investigator');
      const d1 = toPlain(await env.core.getDiagnosticReport());
      assert.equal(d1.rulePack.activeId, 'coc_investigator');
      assert.equal(d1.rulePack.activeLabel, 'CoC 现代调查员规则包');
      assert.equal(d1.rulePack.activeVersion, '1.2.0');
      assert.equal(d1.rulePack.builtin, false);
      assert.equal(d1.rulePack.globalId, 'coc_investigator');
      assert.deepEqual(d1.rulePack.activeHooks.sort(), ['computeAC', 'computeDC']);

      // 单聊未注册回退态
      await env.core.processBatchFloor(0);
      await env.core.finalizeBatchSync();
      const d2 = toPlain(await env.core.getDiagnosticReport());
      assert.equal(d2.rulePack.activeId, 'coc_investigator');
      assert.equal(d2.rulePack.chatLocked, false);
      assert.equal(d2.rulePack.chatRequestedId, 'missing_pack');
      assert.deepEqual(d2.rulePack.chatOverrideKeys, ['autoCalcDC']);

      // 补注后进入单聊锁定态
      env.core.registerRulePack({ id: 'missing_pack', label: '补注测试包', version: '0.9.0', config: {} });
      const d3 = toPlain(await env.core.getDiagnosticReport());
      assert.equal(d3.rulePack.activeId, 'missing_pack');
      assert.equal(d3.rulePack.globalId, 'coc_investigator');
      assert.equal(d3.rulePack.chatLocked, true);
      assert.equal(d3.rulePack.chatRequestedId, 'missing_pack');
      assert.ok(d3.rulePack.registeredIds.includes('missing_pack'));
      assert.doesNotThrow(() => JSON.stringify(d3));
    } finally {
      env.dispose();
    }
  });

  it('6. 终端控制台渲染规则包选择器、切换刷新界面开关、单聊锁定时禁用 <select>', async () => {
    const env = createCoreSandbox({
      chat: [{ is_user: false, message: '开场白' }],
      chatWorldbookName: 'WB_EMPTY',
      worldbooks: {
        WB_EMPTY: [],
        WB_UI_LOCK: makeInitVarBook(createInitialStat({
          __mvu_config: { rulePackId: 'coc_investigator' }
        }))
      },
      withDom: true
    });

    try {
      env.core.registerRulePack(buildTestRulePack('coc_investigator'));

      // 打开终端总控（未锁定态）
      env.core.openTerminal('console');
      await new Promise((r) => setTimeout(r, 20));
      const rootHost = env.mockDoc.getElementById('simple-mvu-core-root');
      assert.ok(rootHost && rootHost.shadowRoot, '应挂载 Shadow DOM 终端');

      const findSelect = () => rootHost.shadowRoot.querySelector('select[data-mvu-role="rulepack-select"]');
      const findAutoLevelUpBtn = () => {
        const rows = rootHost.shadowRoot.querySelectorAll('.opt-row');
        const row = rows.find((r) => r.textContent.includes('经验达标自动升级'));
        return row ? row.querySelector('button') : null;
      };

      const sel1 = findSelect();
      assert.ok(sel1, '应渲染规则包 <select>');
      assert.equal(sel1.disabled, false);
      assert.equal(sel1.value, 'd20_fantasy');
      assert.equal(sel1.children.length, 2);
      assert.equal(findAutoLevelUpBtn()?.textContent, '● 开启');

      // 切换选择器为 coc_investigator（该包 autoLevelUp: false）
      sel1.value = 'coc_investigator';
      sel1.dispatchEvent({ type: 'change' });

      assert.equal(env.core.getActiveRulePack().id, 'coc_investigator');
      assert.notEqual(findSelect(), sel1, '切换后应触发 renderModal 重绘');
      assert.equal(findSelect()?.value, 'coc_investigator');
      assert.equal(findAutoLevelUpBtn()?.textContent, '○ 关闭');

      // 切回 d20_fantasy 后切换至含 [InitVar] 规则包锁定的对话
      const sel2 = findSelect();
      sel2.value = 'd20_fantasy';
      sel2.dispatchEvent({ type: 'change' });
      assert.equal(env.core.getActiveRulePack().id, 'd20_fantasy');
      assert.equal(findAutoLevelUpBtn()?.textContent, '● 开启');

      env.session.chatId = 'chat-rp-locked';
      env.session.chatWorldbookName = 'WB_UI_LOCK';
      env.session.chat = [{ is_user: false, message: '开场白' }];
      env.session.chatMeta = { variables: {} };
      env.emitTavernEvent(TAVERN_EVENTS.CHAT_CHANGED);
      await env.core.processBatchFloor(0);
      await env.core.finalizeBatchSync();

      // 重新打开终端总控，验证锁定态 <select> 被禁用且顶部有锁定提示
      env.core.openTerminal('console');
      await new Promise((r) => setTimeout(r, 20));
      const selLocked = findSelect();
      assert.ok(selLocked);
      assert.equal(selLocked.disabled, true);
      assert.equal(selLocked.value, 'coc_investigator');
      assert.ok(rootHost.shadowRoot.textContent.includes('锁定规则包「CoC 现代调查员规则包」'));
    } finally {
      env.dispose();
    }
  });
});
