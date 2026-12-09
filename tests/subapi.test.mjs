import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const SUBAPI_SCRIPT_PATH = path.join(
  REPO_ROOT,
  'tavern-suite/scripts/src/script-MVU副API变量编译扩展-v8.1.0-subapi.js'
);
const SUBAPI_SCRIPT_SRC = fs.readFileSync(SUBAPI_SCRIPT_PATH, 'utf8');

const CONFIG_KEY = 'MVU_SUBAPI_V1_CONFIG';
const REGEX_ID_D2 = 'a7300004-6d76-4575-8004-000000000004';
const REGEX_ID_D0 = 'a7300013-6d76-4575-8013-000000000013';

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

function shortHash(str) {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36).padStart(6, '0').slice(0, 6);
}

function computeExpectedSrcSig(rawMsg) {
  const cleanText = String(rawMsg || '');
  const matches = [...cleanText.matchAll(/<UpdateVariable[^>]*>((?:(?!<UpdateVariable\b)[\s\S])*?)<\/UpdateVariable\s*>/gi)];
  let payload = 'NONE';
  if (matches.length > 0) {
    payload = `C:${String(matches[matches.length - 1][1] || '').trim()}`;
  }
  return `${shortHash(payload)}_${payload.length}`;
}

function createSubApiSandbox({
  initialConfig = null,
  initialStorage = {},
  chat = [],
  chatMetadata = null,
  chatId = 'subapi-unit-chat',
  extensionSettings = {},
  coreStub = null,
  worldbooks = null,
  onGetWorldbook = null,
  chatWorldbookName = null,
  charWorldbookNames = null,
  globalWorldbookNames = null,
  tavernRegexes = undefined,
  generateRaw = null,
  provideSetChatMessages = true,
  onSetChatMessages = null,
  onEventEmit = null,
  fetchImpl = null
} = {}) {
  const activeTimers = new Set();
  const activeTimerMeta = new Map();
  const winListeners = new Map();
  const tavernListeners = new Map();
  const emittedEvents = [];
  const setChatMessagesCalls = [];
  const generateRawCalls = [];

  const storageInit = { ...initialStorage };
  if (initialConfig !== null) {
    storageInit[CONFIG_KEY] = initialConfig;
  }
  const localStorage = createMemoryStorage(storageInit);

  const session = {
    chat,
    chatMeta: chatMetadata || { variables: {} },
    chatId
  };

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

  const eventEmit = async (evName, ...args) => {
    emittedEvents.push({ evName, args });
    if (typeof onEventEmit === 'function') {
      await onEventEmit(evName, ...args);
    }
  };

  const hostWin = {
    document: {},
    localStorage,
    fetch: fetchImpl || (async () => { throw new Error('unexpected fetch'); }),
    addEventListener(type, fn) {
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
      const handlers = [...(winListeners.get(ev?.type) || [])];
      for (const fn of handlers) fn(ev);
      return true;
    },
    SillyTavern: {
      getContext() {
        return {
          chat: session.chat,
          chatMetadata: session.chatMeta,
          chatId: session.chatId,
          extensionSettings
        };
      }
    }
  };
  hostWin.window = hostWin;
  hostWin.top = hostWin;
  hostWin.parent = hostWin;
  if (coreStub) hostWin.__MVU_CORE__ = coreStub;

  const trackedSetTimeout = (fn, ms, ...args) => {
    const handle = setTimeout(() => {
      activeTimers.delete(handle);
      activeTimerMeta.delete(handle);
      fn(...args);
    }, ms);
    activeTimers.add(handle);
    activeTimerMeta.set(handle, { ms: Number(ms) || 0 });
    return handle;
  };

  const trackedClearTimeout = (handle) => {
    activeTimers.delete(handle);
    activeTimerMeta.delete(handle);
    clearTimeout(handle);
  };

  const getChatMessages = async (msgId) => {
    const msg = session.chat[msgId];
    if (!msg) return [];
    const text = msg.message !== undefined ? msg.message : (msg.mes || '');
    return [{ role: msg.is_user ? 'user' : 'assistant', message: text }];
  };

  const setChatMessages = async (updates, opts) => {
    setChatMessagesCalls.push({ updates, opts });
    for (const u of updates) {
      const target = session.chat[u.message_id];
      if (target) {
        if ('message' in target) target.message = u.message;
        if ('mes' in target) target.mes = u.message;
        if (!('message' in target) && !('mes' in target)) target.message = u.message;
      }
    }
    if (typeof onSetChatMessages === 'function') {
      await onSetChatMessages(updates, opts);
    }
  };

  const getVariables = async ({ type, message_id } = {}) => {
    if (type === 'chat') return session.chatMeta.variables || {};
    if (type === 'message') {
      const msg = session.chat[message_id];
      if (!msg) return {};
      const sw = typeof msg.swipe_id === 'number' ? msg.swipe_id : 0;
      return (Array.isArray(msg.variables) && msg.variables[sw]) || {};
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
      const sw = typeof msg.swipe_id === 'number' ? msg.swipe_id : 0;
      if (!Array.isArray(msg.variables)) msg.variables = [];
      msg.variables[sw] = nextVars;
    }
  };

  const updateVariablesWith = async (updater, opts = {}) => {
    const cur = await getVariables(opts);
    const next = updater(cur);
    await replaceVariables(next, opts);
  };

  const silentConsole = { log() {}, warn() {}, error() {} };

  const sandbox = {
    window: hostWin,
    globalThis: hostWin,
    document: hostWin.document,
    localStorage,
    SillyTavern: hostWin.SillyTavern,
    tavern_events: TAVERN_EVENTS,
    eventOn,
    eventRemoveListener,
    eventEmit,
    getChatMessages,
    getVariables,
    replaceVariables,
    updateVariablesWith,
    setTimeout: trackedSetTimeout,
    clearTimeout: trackedClearTimeout,
    AbortController,
    console: silentConsole
  };

  if (provideSetChatMessages) {
    sandbox.setChatMessages = setChatMessages;
  }

  if (typeof generateRaw === 'function') {
    sandbox.generateRaw = async (opts) => {
      generateRawCalls.push(opts);
      return generateRaw(opts);
    };
  }

  if (worldbooks) {
    sandbox.getWorldbook = async (name) => {
      if (typeof onGetWorldbook === 'function') onGetWorldbook(name);
      return worldbooks[name] || null;
    };
    if (chatWorldbookName !== null) {
      sandbox.getChatWorldbookName = async () => chatWorldbookName;
    }
    if (charWorldbookNames !== null) {
      sandbox.getCharWorldbookNames = async () => charWorldbookNames;
    }
    if (globalWorldbookNames !== null) {
      sandbox.getGlobalWorldbookNames = async () => globalWorldbookNames;
    }
  }

  if (tavernRegexes !== undefined) {
    sandbox.getTavernRegexes = async () => tavernRegexes;
  }

  const context = vm.createContext(sandbox);
  const runScript = () => vm.runInContext(SUBAPI_SCRIPT_SRC, context, { filename: SUBAPI_SCRIPT_PATH });
  runScript();

  const countListeners = (map) => {
    let total = 0;
    for (const set of map.values()) total += set.size;
    return total;
  };

  const dispose = () => {
    if (typeof hostWin.__MVU_SUBAPI_CLEANUP__ === 'function') {
      hostWin.__MVU_SUBAPI_CLEANUP__();
    }
    for (const handle of activeTimers) {
      clearTimeout(handle);
    }
    activeTimers.clear();
    activeTimerMeta.clear();
  };

  return {
    get subapi() {
      return hostWin.__MVU_SUBAPI__;
    },
    hostWin,
    localStorage,
    session,
    winListeners,
    tavernListeners,
    emittedEvents,
    setChatMessagesCalls,
    generateRawCalls,
    activeTimers,
    activeTimerMeta,
    countWinListeners: () => countListeners(winListeners),
    countTavernListeners: () => countListeners(tavernListeners),
    runScript,
    dispose
  };
}

describe('subapi.js cold boot, zero-leak cleanup & hot reload', () => {
  it('mounts __MVU_SUBAPI__ without DOM, releases OWNER & cancels bootUI/coreProbe timers on single cleanup', async () => {
    let wbScans = 0;
    const env = createSubApiSandbox({
      worldbooks: { main: [] },
      chatWorldbookName: 'main',
      onGetWorldbook: () => { wbScans += 1; }
    });
    try {
      assert.ok(env.subapi);
      assert.equal(env.subapi.version, '8.1.0-subapi');
      assert.equal(typeof env.hostWin.__MVU_SUBAPI_OWNER__, 'string');
      assert.equal(typeof env.hostWin.__MVU_SUBAPI_CLEANUP__, 'function');
      assert.ok(env.activeTimers.size >= 1, 'bootUI 350ms timer should be scheduled');
      assert.ok(env.countTavernListeners() > 0);
      assert.ok(env.countWinListeners() > 0);

      env.hostWin.__MVU_SUBAPI_CLEANUP__();

      assert.equal(env.hostWin.__MVU_SUBAPI_OWNER__, null, 'OWNER should be released on standalone cleanup');
      assert.equal(env.activeTimers.size, 0, 'bootUI timer must be cleared immediately');
      assert.equal(env.countTavernListeners(), 0, 'all tavern listeners must be removed');
      assert.equal(env.countWinListeners(), 0, 'all window listeners must be removed');

      // Wait past 350ms to guarantee bootUI and 1500ms coreProbeTimer are never triggered
      await new Promise((r) => setTimeout(r, 420));
      assert.equal(env.activeTimers.size, 0, 'no delayed coreProbeTimer should spawn after cleanup');
      assert.equal(wbScans, 0, 'bootUI should not trigger scanWorldbooksReadOnly after cleanup');
    } finally {
      env.dispose();
    }
  });

  it('hot-reloads cleanly without leaking old tavern/window listeners or timers', () => {
    const env = createSubApiSandbox();
    try {
      const firstOwner = env.hostWin.__MVU_SUBAPI_OWNER__;
      const firstTavernCount = env.countTavernListeners();
      const firstWinCount = env.countWinListeners();
      assert.ok(firstTavernCount > 0);
      assert.ok(firstWinCount > 0);

      env.runScript();

      const secondOwner = env.hostWin.__MVU_SUBAPI_OWNER__;
      assert.notEqual(secondOwner, firstOwner);
      assert.equal(env.countTavernListeners(), firstTavernCount, 'no duplicate tavern listeners after hot reload');
      assert.equal(env.countWinListeners(), firstWinCount, 'no duplicate window listeners after hot reload');
      assert.equal(env.activeTimers.size, 1, 'only new bootUI timer should remain');
    } finally {
      env.dispose();
    }
    assert.equal(env.activeTimers.size, 0);
  });
});

describe('subapi.js getConfig security & apiSource enum normalization', () => {
  it('masks non-empty apiKey, leaves empty apiKey blank, and deep-copies customPrompts', () => {
    const envWithKey = createSubApiSandbox({
      initialConfig: {
        apiKey: 'sk-secret-123456',
        customPrompts: [{ id: 'cp1', name: 'Rule 1', enabled: true, role: 'system', slot: 'slot2_after_dsl', content: 'original' }]
      }
    });
    const envEmptyKey = createSubApiSandbox({
      initialConfig: { apiKey: '' }
    });
    try {
      const cfg1 = envWithKey.subapi.getConfig();
      assert.equal(cfg1.apiKey, '***');
      assert.equal(envEmptyKey.subapi.getConfig().apiKey, '');

      // Attempt in-place mutation of returned customPrompts
      cfg1.customPrompts[0].content = 'tampered';
      cfg1.customPrompts.push({ id: 'cp2', content: 'injected' });

      const cfg2 = envWithKey.subapi.getConfig();
      assert.equal(cfg2.customPrompts.length, 1);
      assert.equal(cfg2.customPrompts[0].content, 'original');
    } finally {
      envWithKey.dispose();
      envEmptyKey.dispose();
    }
  });

  it('preserves the 4 valid apiSource values and falls back invalid/empty values (including gemini) to openai', () => {
    for (const valid of ['openai', 'claude', 'makersuite', 'custom']) {
      const env = createSubApiSandbox({ initialConfig: { apiSource: valid } });
      try {
        assert.equal(env.subapi.getConfig().apiSource, valid);
      } finally {
        env.dispose();
      }
    }

    for (const invalid of ['gemini', '', '   ', 'anthropic', null]) {
      const env = createSubApiSandbox({ initialConfig: { apiSource: invalid } });
      try {
        assert.equal(env.subapi.getConfig().apiSource, 'openai');
      } finally {
        env.dispose();
      }
    }

    // Also verify reload via mvu:suite-config-imported normalizes invalid apiSource
    const envReload = createSubApiSandbox({ initialConfig: { apiSource: 'claude' } });
    try {
      assert.equal(envReload.subapi.getConfig().apiSource, 'claude');
      envReload.localStorage.setItem(CONFIG_KEY, JSON.stringify({ apiSource: 'gemini', apiKey: 'k' }));
      envReload.hostWin.dispatchEvent({
        type: 'mvu:suite-config-imported',
        detail: { keys: [CONFIG_KEY], ts: Date.now() }
      });
      assert.equal(envReload.subapi.getConfig().apiSource, 'openai');
      assert.equal(envReload.subapi.getConfig().apiKey, '***');
    } finally {
      envReload.dispose();
    }
  });
});

describe('subapi.js validateScript lexical guard & dynamic method whitelist', () => {
  it('strips <think> and code fences, extracts the last <UpdateVariable> or bare calls, and accepts empty block', () => {
    const env = createSubApiSandbox();
    try {
      const wrapped = [
        '<think>internal reasoning</think>',
        '```xml',
        "<UpdateVariable>_.add('主角.金钱', 5)</UpdateVariable>",
        '<UpdateVariable>',
        "_.add('主角.金钱', 10)",
        "_.set('环境.地点', '酒馆')",
        '</UpdateVariable>',
        '```'
      ].join('\n');
      const res1 = env.subapi.validateScript(wrapped);
      assert.equal(res1.ok, true);
      assert.equal(res1.callCount, 2);
      assert.match(res1.inner, /_\.add\('主角\.金钱', 10\)/);
      assert.doesNotMatch(res1.inner, /5/);

      const bare = env.subapi.validateScript("_.heal(8)\n_.lore('艾伦', '探索废墟')");
      assert.equal(bare.ok, true);
      assert.equal(bare.callCount, 2);
      assert.match(bare.block, /^<UpdateVariable>\n[\s\S]*\n<\/UpdateVariable>$/);

      const empty = env.subapi.validateScript('<UpdateVariable></UpdateVariable>');
      assert.equal(empty.ok, true);
      assert.equal(empty.callCount, 0);
      assert.equal(empty.block, '<UpdateVariable></UpdateVariable>');
    } finally {
      env.dispose();
    }
  });

  it('allows all 12 built-in methods + __MVU_CORE__.getAllowedMethods() and blocks illegal methods/angle brackets/args', () => {
    const env = createSubApiSandbox({
      coreStub: {
        getAllowedMethods: () => ['customRule'],
        validateUpdateScript: (script) => (script.includes('FORBIDDEN_BY_CORE') ? { ok: false, reason: 'core blocked' } : { ok: true })
      }
    });
    try {
      const allBuiltinAndExt = [
        "_.set('主角.姓名', '艾伦')",
        "_.add('主角.金钱', 15)",
        "_.sub('主角.金钱', 5)",
        "_.unset('道具.旧钥匙')",
        "_.del('状态Buff.流血')",
        "_.delete('任务.支线')",
        "_.remove('道具.木箭')",
        "_.clear('战斗')",
        '_.dmg(6, true)',
        '_.heal(4)',
        "_.rest('short', 3)",
        "_.lore('艾伦', '击败哥布林')",
        "_.customRule('参数1')"
      ].join('\n');
      const okRes = env.subapi.validateScript(`<UpdateVariable>\n${allBuiltinAndExt}\n</UpdateVariable>`);
      assert.equal(okRes.ok, true);
      assert.equal(okRes.callCount, 13);

      const badMethod = env.subapi.validateScript("<UpdateVariable>_.evil('a', 1)</UpdateVariable>");
      assert.equal(badMethod.ok, false);
      assert.match(badMethod.reason, /白名单/);

      const angleBracket = env.subapi.validateScript("<UpdateVariable>_.set('主角.备注', 'a<b>c')</UpdateVariable>");
      assert.equal(angleBracket.ok, false);
      assert.match(angleBracket.reason, /尖括号/);

      const badAddArg = env.subapi.validateScript("<UpdateVariable>_.add('主角.金钱', '10金币')</UpdateVariable>");
      assert.equal(badAddArg.ok, false);

      const badSetArity = env.subapi.validateScript("<UpdateVariable>_.set('主角.金钱')</UpdateVariable>");
      assert.equal(badSetArity.ok, false);

      const coreBlocked = env.subapi.validateScript("<UpdateVariable>_.set('主角.备注', 'FORBIDDEN_BY_CORE')</UpdateVariable>");
      assert.equal(coreBlocked.ok, false);
      assert.match(coreBlocked.reason, /core blocked/);
    } finally {
      env.dispose();
    }
  });
});

describe('subapi.js scanWorldbooks & scanRegexes dual-mode inspection', () => {
  it('identifies [MVU_DSL_CORE], active [MVU_GM_EXT_*] -> [MVU_DSL_EXT_*] sorted by order, and [MVU_TAIL_SINGLE] conflicts', async () => {
    const env = createSubApiSandbox({
      chatWorldbookName: 'chat_book',
      charWorldbookNames: { primary: 'char_book', additional: ['extra_book'] },
      globalWorldbookNames: ['global_book'],
      worldbooks: {
        chat_book: [
          { name: '[InitVar]', enabled: true, content: 'init' },
          { name: '[MVU_DSL_CORE]', enabled: true, order: 10, content: 'CORE_DSL' },
          { name: '[MVU_GM_EXT_修仙]', enabled: true, order: 20, content: 'GM_XIANXIA' },
          { name: '[MVU_GM_EXT_机甲]', enabled: false, order: 25, content: 'GM_MECHA_OFF' }
        ],
        char_book: [
          { name: '[MVU_DSL_EXT_修仙]', enabled: false, order: 50, content: 'DSL_XIANXIA' },
          { name: '[MVU_DSL_EXT_机甲]', enabled: false, order: 40, content: 'DSL_MECHA' },
          { name: '[MVU_TAIL_SINGLE]', enabled: true, order: 99, content: 'TAIL_SINGLE' }
        ],
        extra_book: [
          { name: '[MVU_GM_EXT_诡秘]', enabled: true, order: 30, content: 'GM_MYSTERY' },
          { name: '[MVU_DSL_EXT_诡秘]', enabled: false, order: 15, content: 'DSL_MYSTERY' }
        ],
        global_book: [
          { name: '[MVU_GM_EXT_全局]', enabled: true, order: 5, content: 'GM_GLOBAL' },
          { name: '[MVU_DSL_EXT_全局]', enabled: false, order: 5, content: 'DSL_GLOBAL' }
        ]
      }
    });
    try {
      const scan = await env.subapi.scanWorldbooks();
      assert.equal(scan.hasWbApi, true);
      assert.equal(scan.hasInitVar, true);
      assert.equal(scan.hasDslCore, true);
      assert.deepEqual([...scan.matchedDomains], ['CORE', '诡秘', '修仙']);
      assert.equal(scan.conflicts.length, 2, 'enabled [MVU_DSL_CORE] and [MVU_TAIL_SINGLE] should be flagged as conflicts');
      assert.ok(scan.dualManagedBooks.includes('chat_book'));
      assert.ok(scan.dualManagedBooks.includes('char_book'));
      assert.ok(!scan.bookNames.includes('global_book'), 'global book excluded by default');
    } finally {
      env.dispose();
    }
  });

  it('prefers getTavernRegexes and falls back to extensionSettings.regex for dualAligned check', async () => {
    const envPrimary = createSubApiSandbox({
      tavernRegexes: [
        { id: REGEX_ID_D2, scriptName: '剥离历史变量 (D2+)', disabled: true },
        { id: REGEX_ID_D0, scriptName: '双模剥离全部变量 (D0+)', disabled: false }
      ],
      extensionSettings: {
        regex: [
          { id: REGEX_ID_D2, disabled: false },
          { id: REGEX_ID_D0, disabled: true }
        ]
      }
    });
    const envFallback = createSubApiSandbox({
      tavernRegexes: undefined,
      extensionSettings: {
        regex: [
          { scriptName: '剥离历史变量 (D2+·单模开)', disabled: false },
          { scriptName: '双模提示词去噪 · 剥离全部变量 (D0+)', disabled: false }
        ]
      }
    });
    try {
      const r1 = await envPrimary.subapi.scanRegexes();
      assert.equal(r1.readable, true);
      assert.equal(r1.d2Enabled, false);
      assert.equal(r1.d0Enabled, true);
      assert.equal(r1.dualAligned, true);

      const r2 = await envFallback.subapi.scanRegexes();
      assert.equal(r2.readable, true);
      assert.equal(r2.d2Enabled, true);
      assert.equal(r2.d0Enabled, true);
      assert.equal(r2.dualAligned, false);
    } finally {
      envPrimary.dispose();
      envFallback.dispose();
    }
  });
});

describe('subapi.js compileFloor & backfillMissing pipeline', () => {
  it('passes normalized apiSource to generateRaw, self-repairs malformed 1st reply, writes back & emits MESSAGE_EDITED', async () => {
    const statUpdatedListeners = new Set();
    let callIdx = 0;

    const chat = [
      { is_user: false, mes: '开场白', message: '开场白', variables: [{ stat_data: { '主角': { '金钱': 50 } } }] },
      { is_user: false, mes: '艾伦拾取了10枚金币。', message: '艾伦拾取了10枚金币。', variables: [{}] }
    ];

    const env = createSubApiSandbox({
      initialConfig: {
        enabled: true,
        channelMode: 'tavern_proxy',
        apiSource: 'gemini',
        apiUrl: 'https://proxy.example.com/v1',
        apiKey: 'sk-test-key',
        model: 'gpt-4o-mini'
      },
      chat,
      coreStub: {
        on(ev, fn) {
          if (ev === 'stat_updated') statUpdatedListeners.add(fn);
          return () => statUpdatedListeners.delete(fn);
        }
      },
      generateRaw: async () => {
        callIdx += 1;
        if (callIdx === 1) {
          return "<UpdateVariable>_.illegalOp('主角.金钱', 10)</UpdateVariable>";
        }
        return "<UpdateVariable>_.add('主角.金钱', 10)</UpdateVariable>";
      },
      onEventEmit: async (evName, floorId) => {
        if (evName === TAVERN_EVENTS.MESSAGE_EDITED && floorId === 1) {
          const updatedMsg = chat[1].message;
          chat[1].variables[0].__mvu_src_sig = computeExpectedSrcSig(updatedMsg);
          for (const fn of statUpdatedListeners) fn({ floorId });
        }
      }
    });

    try {
      const res = await env.subapi.compileFloor(1);
      assert.equal(res.ok, true);
      assert.equal(res.settled, true);
      assert.equal(res.calls, 1);

      assert.equal(env.generateRawCalls.length, 2, 'should retry once after lexical validation failure');
      assert.equal(env.generateRawCalls[0].custom_api.source, 'openai', 'invalid gemini apiSource must normalize to openai');
      const retryPrompts = env.generateRawCalls[1].ordered_prompts.map((p) => p.content).join('\n');
      assert.match(retryPrompts, /<syntax_repair_feedback>/);

      assert.equal(env.setChatMessagesCalls.length, 1);
      assert.match(chat[1].message, /<UpdateVariable>\n_\.add\('主角\.金钱', 10\)\n<\/UpdateVariable>/);
      assert.ok(
        env.emittedEvents.some((e) => e.evName === TAVERN_EVENTS.MESSAGE_EDITED && e.args[0] === 1),
        'should emit MESSAGE_EDITED for floor 1'
      );
    } finally {
      env.dispose();
    }
  });

  it('backfillMissing compiles missing AI floors chronologically and uses Core batch API when available', async () => {
    const batchProcessed = [];
    let finalized = 0;

    const chat = [
      { is_user: false, mes: 'L0', message: 'L0', variables: [{ stat_data: { '主角': { '金钱': 0 } } }] },
      { is_user: true, mes: '用户发言1', message: '用户发言1' },
      { is_user: false, mes: 'L2 无标签', message: 'L2 无标签', variables: [{}] },
      { is_user: false, mes: "L3 已有标签\n<UpdateVariable>_.add('主角.金钱', 1)</UpdateVariable>", message: "L3 已有标签\n<UpdateVariable>_.add('主角.金钱', 1)</UpdateVariable>", variables: [{ stat_data: { '主角': { '金钱': 1 } } }] },
      { is_user: false, mes: 'L4 无标签', message: 'L4 无标签', variables: [{}] }
    ];

    const env = createSubApiSandbox({
      initialConfig: {
        enabled: true,
        channelMode: 'tavern_profile'
      },
      chat,
      coreStub: {
        processBatchFloor: async (fid) => {
          batchProcessed.push(fid);
          chat[fid].variables = [{ stat_data: { '主角': { '金钱': fid } } }];
          return true;
        },
        finalizeBatchSync: async () => {
          finalized += 1;
        }
      },
      generateRaw: async () => "<UpdateVariable>_.add('主角.金钱', 5)</UpdateVariable>"
    });

    try {
      await env.subapi.backfillMissing(20);
      assert.equal(env.generateRawCalls.length, 2, 'only L2 and L4 should be compiled');
      assert.match(chat[2].message, /<UpdateVariable>\n_\.add\('主角\.金钱', 5\)\n<\/UpdateVariable>/);
      assert.match(chat[4].message, /<UpdateVariable>\n_\.add\('主角\.金钱', 5\)\n<\/UpdateVariable>/);
      assert.deepEqual(batchProcessed, [2, 3, 4], 'should process L2, gap L3, and L4 in order');
      assert.equal(finalized, 1, 'should call finalizeBatchSync once after batch');
    } finally {
      env.dispose();
    }
  });
});

describe('subapi.js withdrawFloorVariables, stripBodyTagsAll & purgeChatMvuState', () => {
  it('withdrawFloorVariables removes tags and emits MESSAGE_EDITED, then no-ops on clean floor', async () => {
    const chat = [
      { is_user: false, mes: 'L0', message: 'L0' },
      { is_user: false, mes: "剧情正文\n\n<UpdateVariable>\n_.add('主角.金钱', 10)\n</UpdateVariable>", message: "剧情正文\n\n<UpdateVariable>\n_.add('主角.金钱', 10)\n</UpdateVariable>" }
    ];
    const env = createSubApiSandbox({ chat });
    try {
      await env.subapi.withdrawFloorVariables(1);
      assert.equal(chat[1].message, '剧情正文');
      assert.equal(env.setChatMessagesCalls.length, 1);
      assert.ok(env.emittedEvents.some((e) => e.evName === TAVERN_EVENTS.MESSAGE_EDITED && e.args[0] === 1));

      await env.subapi.withdrawFloorVariables(1);
      assert.equal(env.setChatMessagesCalls.length, 1, 'second withdraw should be a no-op');
    } finally {
      env.dispose();
    }
  });

  it('stripBodyTagsAll returns 0 without setChatMessages, handles empty ctx.chat[i].mes fallback, and is idempotent', async () => {
    const envNoWrite = createSubApiSandbox({
      provideSetChatMessages: false,
      chat: [
        { is_user: false, mes: 'L0', message: 'L0' },
        { is_user: false, mes: "<UpdateVariable>_.add('主角.金钱', 1)</UpdateVariable>", message: "<UpdateVariable>_.add('主角.金钱', 1)</UpdateVariable>" }
      ]
    });
    const chatFallback = [
      { is_user: false, mes: '', message: '开场白' },
      { is_user: true, mes: '用户', message: '用户' },
      // ctx.chat[2].mes is empty string while getChatMessages reads message field containing <UpdateVariable>
      { is_user: false, mes: '', message: "战斗结束。\n\n<UpdateVariable>\n_.add('主角.经验值', 20)\n</UpdateVariable>" }
    ];
    const envFallback = createSubApiSandbox({ chat: chatFallback });

    try {
      const resNoWrite = await envNoWrite.subapi.stripBodyTagsAll(0);
      assert.strictEqual(resNoWrite, 0, 'missing setChatMessages must return numeric 0');

      const firstCount = await envFallback.subapi.stripBodyTagsAll(0);
      assert.strictEqual(firstCount, 1);
      assert.equal(chatFallback[2].message, '战斗结束。');

      const secondCount = await envFallback.subapi.stripBodyTagsAll(0);
      assert.strictEqual(secondCount, 0, 'second stripBodyTagsAll run must be idempotent');
    } finally {
      envNoWrite.dispose();
      envFallback.dispose();
    }
  });

  it('purgeChatMvuState clears MVU vars while preserving third-party vars and writes __mvu_purged_v7 tombstone', async () => {
    const chat = [
      {
        is_user: false,
        mes: 'L0',
        message: 'L0',
        variables: [{ stat_data: { '主角': { '金钱': 50 } }, __mvu_floor_id: 0, third_party_keep: 'ok' }]
      },
      {
        is_user: false,
        mes: "剧情\n<UpdateVariable>_.add('主角.金钱', 5)</UpdateVariable>",
        message: "剧情\n<UpdateVariable>_.add('主角.金钱', 5)</UpdateVariable>",
        variables: [{ stat_data: { '主角': { '金钱': 55 } }, __mvu_src_sig: 'abc_10', other_ext: 42 }]
      }
    ];
    const chatMeta = {
      variables: {
        stat_data: { '主角': { '金钱': 55 } },
        mvu_stat_json: '{}',
        __mvu_init_var_v7: true,
        keep_chat_key: 'yes'
      }
    };
    const env = createSubApiSandbox({ chat, chatMetadata: chatMeta });
    try {
      await env.subapi.purgeChatMvuState({ alsoStripTags: true });

      assert.equal('stat_data' in chat[0].variables[0], false);
      assert.equal('__mvu_floor_id' in chat[0].variables[0], false);
      assert.equal(chat[0].variables[0].third_party_keep, 'ok');

      assert.equal('stat_data' in chat[1].variables[0], false);
      assert.equal('__mvu_src_sig' in chat[1].variables[0], false);
      assert.equal(chat[1].variables[0].other_ext, 42);
      assert.equal(chat[1].message, '剧情');

      assert.equal('stat_data' in chatMeta.variables, false);
      assert.equal('mvu_stat_json' in chatMeta.variables, false);
      assert.equal('__mvu_init_var_v7' in chatMeta.variables, false);
      assert.equal(chatMeta.variables.keep_chat_key, 'yes');
      assert.strictEqual(chatMeta.variables.__mvu_purged_v7, true);
    } finally {
      env.dispose();
    }
  });
});
