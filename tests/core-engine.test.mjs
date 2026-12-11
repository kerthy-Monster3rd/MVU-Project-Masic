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

function createNeutralInitialStat() {
  return {
    '世界': {
      '时间': '第1天 08:00',
      '地点': '起始营地',
      '当前目标': '巡查前沿',
      '地点简记': '整装待发的营地'
    },
    '账本': {
      '主控': {
        '名称': '艾伦',
        '体力': 20,
        '信用点': 50
      },
      '资源': {
        '补给包': 1
      }
    },
    '档案': {
      '记录': {}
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

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createCoreSandbox({
  initialStorage = {},
  chat = [],
  chatMetadata = null,
  chatId = 'unit-test-chat',
  onGetVariables = null,
  onGetChatMessages = null
} = {}) {
  const activeTimers = new Set();
  const activeTimerMeta = new Map();
  const dispatchedEvents = [];
  const localStorage = createMemoryStorage(initialStorage);
  const session = {
    chat,
    chatMeta: chatMetadata || { variables: {} },
    chatId
  };

  const tavernListeners = new Map();
  const eventOnLog = [];
  const eventRemoveLog = [];

  const eventOn = (evName, handler) => {
    if (!tavernListeners.has(evName)) tavernListeners.set(evName, new Set());
    tavernListeners.get(evName).add(handler);
    eventOnLog.push({ evName, handler });
  };

  const eventRemoveListener = (evName, handler) => {
    const set = tavernListeners.get(evName);
    if (set) {
      set.delete(handler);
      if (set.size === 0) tavernListeners.delete(evName);
    }
    eventRemoveLog.push({ evName, handler });
  };

  const emitTavernEvent = (evName, ...args) => {
    const handlers = [...(tavernListeners.get(evName) || [])];
    return handlers.map((fn) => fn(...args));
  };

  class MockCustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.detail = init.detail;
    }
  }

  const hostWin = {
    document: {},
    localStorage,
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent(ev) {
      dispatchedEvents.push(ev);
      return true;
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
      activeTimerMeta.delete(handle);
      fn(...args);
    }, ms);
    if (typeof handle.unref === 'function') handle.unref();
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
    if (typeof onGetChatMessages === 'function') {
      await onGetChatMessages({ msgId, chatId: session.chatId });
    }
    const msg = session.chat[msgId];
    if (!msg) return [];
    return [{ role: msg.is_user ? 'user' : 'assistant', message: msg.message || '' }];
  };

  const getVariables = async ({ type, message_id } = {}) => {
    if (typeof onGetVariables === 'function') {
      await onGetVariables({ type, message_id, chatId: session.chatId });
    }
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

  const silentConsole = {
    log() {},
    warn() {},
    error() {}
  };

  const sandbox = {
    window: hostWin,
    globalThis: hostWin,
    document: hostWin.document,
    localStorage,
    CustomEvent: MockCustomEvent,
    SillyTavern: hostWin.SillyTavern,
    tavern_events: TAVERN_EVENTS,
    eventOn,
    eventRemoveListener,
    getChatMessages,
    getVariables,
    replaceVariables,
    setTimeout: trackedSetTimeout,
    clearTimeout: trackedClearTimeout,
    console: silentConsole,
    structuredClone
  };

  const context = vm.createContext(sandbox);
  vm.runInContext(CORE_SCRIPT_SRC, context, { filename: CORE_SCRIPT_PATH });

  const switchChat = ({ chat: nextChat, chatMetadata: nextMeta = null, chatId: nextId }) => {
    session.chat = nextChat;
    session.chatMeta = nextMeta || { variables: {} };
    session.chatId = nextId;
  };

  const flushQueue = async () => {
    if (hostWin.__MVU_CORE__ && typeof hostWin.__MVU_CORE__.finalizeBatchSync === 'function') {
      await hostWin.__MVU_CORE__.finalizeBatchSync();
    }
  };

  const dispose = () => {
    if (typeof hostWin.__SIMPLE_MVU_V5_CLEANUP__ === 'function') {
      hostWin.__SIMPLE_MVU_V5_CLEANUP__(true);
    }
    for (const handle of activeTimers) {
      clearTimeout(handle);
    }
    activeTimers.clear();
    activeTimerMeta.clear();
  };

  return {
    core: hostWin.__MVU_CORE__,
    hostWin,
    localStorage,
    get chat() {
      return session.chat;
    },
    get chatMeta() {
      return session.chatMeta;
    },
    get chatId() {
      return session.chatId;
    },
    tavernEvents: TAVERN_EVENTS,
    tavernListeners,
    eventOnLog,
    eventRemoveLog,
    emitTavernEvent,
    switchChat,
    flushQueue,
    dispatchedEvents,
    activeTimers,
    activeTimerMeta,
    dispose
  };
}

describe('core.js sandbox boot & cleanup', () => {
  it('mounts __MVU_CORE__ v7.8.44-core with minimal host stubs, omits legacy RulePack APIs, and cleans up timers', () => {
    const env = createCoreSandbox();
    try {
      assert.ok(env.core);
      assert.equal(env.core.version, '7.8.44-core');
      assert.equal(typeof env.hostWin.__SIMPLE_MVU_V5_CLEANUP__, 'function');
      assert.ok(env.dispatchedEvents.some((ev) => ev.type === 'mvu:core-ready'));
      for (const removed of [
        'registerRulePack',
        'unregisterRulePack',
        'setActiveRulePack',
        'getActiveRulePack',
        'listRulePacks',
        'registerExpCurve',
        'registerLevelUpHandler',
        'registerInitTemplate'
      ]) {
        assert.equal(env.core[removed], undefined, `${removed} should be removed`);
      }
    } finally {
      env.dispose();
    }
    assert.equal(env.activeTimers.size, 0);
  });
});

describe('core.js allowed methods & validateUpdateScript', () => {
  it('exposes the 9 neutral built-in allowed methods and validates legal vs malformed scripts', () => {
    const env = createCoreSandbox();
    try {
      const methods = toPlain(env.core.getAllowedMethods());
      const expectedBuiltins = [
        'set', 'add', 'sub', 'unset', 'del', 'delete',
        'remove', 'clear', 'lore'
      ];
      for (const m of expectedBuiltins) {
        assert.ok(methods.includes(m), `expected method ${m}`);
      }
      assert.equal(methods.length, 9);
      for (const removed of ['dmg', 'heal', 'rest']) {
        assert.equal(methods.includes(removed), false, `legacy method ${removed} must be removed`);
      }

      const okRes = toPlain(
        env.core.validateUpdateScript(
          "_.set('账本.主控.信用点', 80); _.add('账本.主控.体力', 5); _.sub('账本.资源.补给包', 1); _.lore('艾琳娜', '同行');"
        )
      );
      assert.deepEqual(okRes, { ok: true, callCount: 4 });

      // Disallowed / removed method
      const badMethod = toPlain(env.core.validateUpdateScript("_.eval('1+1');"));
      assert.equal(badMethod.ok, false);
      assert.match(badMethod.reason, /Disallowed method/);
      const legacyDmg = toPlain(env.core.validateUpdateScript('_.dmg(5);'));
      assert.equal(legacyDmg.ok, false);

      // Malformed syntax / non-statement text
      const missingParen = toPlain(env.core.validateUpdateScript("_.set('账本.主控.信用点', 10"));
      assert.equal(missingParen.ok, false);
      const badToken = toPlain(env.core.validateUpdateScript("_.set('账本.主控.信用点', @invalid)"));
      assert.equal(badToken.ok, false);

      // Unclosed Chinese quote fails strict validation; paired Chinese quotes are tolerated
      const unclosedCnQuote = toPlain(env.core.validateUpdateScript('_.set("世界.地点", “未闭合)'));
      assert.equal(unclosedCnQuote.ok, false);
      const pairedCnQuote = toPlain(env.core.validateUpdateScript('_.set(“世界.地点”, “王都”)'));
      assert.equal(pairedCnQuote.ok, true);
      assert.equal(pairedCnQuote.callCount, 1);

      // Raw XML/tag tokens outside string literals fail validation
      const rawTagRes = toPlain(
        env.core.validateUpdateScript("<UpdateVariable>_.set('账本.主控.信用点', 1)</UpdateVariable>")
      );
      assert.equal(rawTagRes.ok, false);
    } finally {
      env.dispose();
    }
  });
});

describe('core.js neutral path execution, prototype guards, custom extensions & queries', () => {
  it('supports 1/2-level paths, guards prototype pollution & empty segments, and runs customCommands/customSanitizers', async () => {
    const chat = [
      {
        is_user: false,
        message: '开场白',
        swipe_id: 0,
        variables: [{ stat_data: createNeutralInitialStat() }]
      },
      {
        is_user: false,
        message: `<time>第2天 19:30 | 翡翠林地</time>
        <UpdateVariable>
          _.set('世界.当前目标', '探索古迹');
          _.add('账本.主控.信用点', 30);
          _.sub('账本.主控.体力', 4);
          _.set('账本.资源["Dr.陈的笔记"]', 1);
          _.set('账本.资源.__proto__', 9);
          _.set('账本..空段', 1);
          _.set('.前导空段', 1);
          _.set('尾随空段.', 1);
          _.set('档案.临时标记', '待删');
          _.unset('档案.临时标记');
          _.tagNote('巡查完成');
          _.lore('艾琳娜', '在翡翠林地完成测绘');
        </UpdateVariable>`,
        swipe_id: 0,
        variables: [{}]
      }
    ];

    const env = createCoreSandbox({ chat });
    const lorePayloads = [];
    try {
      const unsubLore = env.core.on('lore_emitted', (payload) => lorePayloads.push(toPlain(payload)));
      const unsubCmd = env.core.registerCommand('tagNote', (ctx, text) => {
        ctx.setByPath('档案.记录.备注', String(text));
      });
      const unsubSan = env.core.registerSanitizer('clamp_energy', (stat) => {
        if (stat?.['账本']?.['主控']?.['体力'] < 0) stat['账本']['主控']['体力'] = 0;
      });

      assert.equal(await env.core.processBatchFloor(1), true);
      assert.equal(await env.core.finalizeBatchSync(), true);
      unsubLore();
      unsubCmd();
      unsubSan();

      const stat = toPlain(await env.core.getStat(1));
      assert.deepEqual(stat, toPlain(await env.core.getStat()));
      assert.equal(stat['世界']['时间'], '第2天 19:30');
      assert.equal(stat['世界']['地点'], '翡翠林地');
      assert.equal(stat['世界']['当前目标'], '探索古迹');
      assert.equal(stat['账本']['主控']['信用点'], 80);
      assert.equal(stat['账本']['主控']['体力'], 16);
      assert.equal(stat['账本']['资源']['Dr.陈的笔记'], 1);
      assert.equal(stat['档案']['记录']['备注'], '巡查完成');
      assert.equal('临时标记' in stat['档案'], false);

      // Prototype pollution & empty segment guards
      assert.equal(Object.prototype.hasOwnProperty.call(stat['账本']['资源'], '__proto__'), false);
      assert.equal('' in stat['账本'], false);
      assert.equal('前导空段' in stat, false);
      assert.equal('尾随空段' in stat, false);

      // lore_emitted & mvu_stat_json
      assert.equal(lorePayloads.length, 1);
      assert.deepEqual(lorePayloads[0].events, [{ name: '艾琳娜', text: '在翡翠林地完成测绘' }]);
      assert.equal(lorePayloads[0].time, '第2天 19:30');
      assert.equal(lorePayloads[0].floorId, 1);

      const delta = toPlain(await env.core.getTurnDelta(1));
      assert.equal(delta.mode, 'delta');
      assert.ok(delta.changeCount >= 4);
      assert.ok(delta.numericDeltas.some((d) => d.path === '账本.主控.信用点' && d.delta === 30));

      const vmObj = toPlain(await env.core.getViewModel(1));
      assert.equal(vmObj.loc, '翡翠林地');
      assert.equal(vmObj.time, '第2天 19:30');
      assert.equal(vmObj.atmosphere.id, 'dusk');
      assert.deepEqual(vmObj.roots, ['世界', '账本', '档案']);
      assert.equal(typeof env.chatMeta.variables.mvu_stat_json, 'string');
      assert.deepEqual(toPlain(env.chatMeta.variables.stat_data), stat);
    } finally {
      env.dispose();
    }
  });
});

describe('core.js suite config export/import & apiKey protection', () => {
  it('strips apiKey on default export, preserves local apiKey on empty-key import, and rejects invalid schemas', () => {
    const env = createCoreSandbox({
      initialStorage: {
        SIMPLE_MVU_V5_PREFS: { prefsVer: 80, autoWorldbookSync: true, silentOnNonMvu: true },
        MVU_SUBAPI_V1_CONFIG: { enabled: true, channelMode: 'custom', apiKey: 'sk-local-secret-999' }
      }
    });

    try {
      const exported = toPlain(env.core.exportSuiteConfig());
      assert.equal(exported.schema, 'MVU_SUITE_CONFIG_V1');
      assert.equal(exported.version, '7.8.44-core');
      assert.equal(exported.apiKeyStripped, true);
      assert.ok(exported.count >= 2);
      assert.equal(exported.storage.MVU_SUBAPI_V1_CONFIG.apiKey, '');

      const incoming = {
        schema: 'MVU_SUITE_CONFIG_V1',
        storage: {
          SIMPLE_MVU_V5_PREFS: { prefsVer: 80, autoWorldbookSync: false, silentOnNonMvu: false },
          MVU_SUBAPI_V1_CONFIG: { enabled: false, channelMode: 'openai', apiKey: '' },
          UNLISTED_KEY: { ignored: true }
        }
      };
      const impRes = toPlain(env.core.importSuiteConfig(JSON.stringify(incoming)));
      assert.equal(impRes.ok, true);
      assert.ok(impRes.restored.includes('SIMPLE_MVU_V5_PREFS'));
      assert.ok(impRes.restored.includes('MVU_SUBAPI_V1_CONFIG'));
      assert.equal(impRes.restored.includes('UNLISTED_KEY'), false);

      const savedSub = JSON.parse(env.localStorage.getItem('MVU_SUBAPI_V1_CONFIG'));
      assert.equal(savedSub.enabled, false);
      assert.equal(savedSub.channelMode, 'openai');
      assert.equal(savedSub.apiKey, 'sk-local-secret-999');

      const savedPrefs = JSON.parse(env.localStorage.getItem('SIMPLE_MVU_V5_PREFS'));
      assert.equal(savedPrefs.autoWorldbookSync, false);
      assert.equal(savedPrefs.silentOnNonMvu, false);
      assert.ok(env.dispatchedEvents.some((ev) => ev.type === 'mvu:suite-config-imported'));

      // Reject malformed JSON, invalid schema, and empty valid keys
      assert.equal(env.core.importSuiteConfig('{bad json').ok, false);
      assert.equal(
        env.core.importSuiteConfig(JSON.stringify({ schema: 'INVALID_SCHEMA', storage: {} })).ok,
        false
      );
      assert.equal(
        env.core.importSuiteConfig(
          JSON.stringify({ schema: 'MVU_SUITE_CONFIG_V1', storage: { UNKNOWN_KEY: { a: 1 } } })
        ).ok,
        false
      );
    } finally {
      env.dispose();
    }
  });
});

describe('core.js SillyTavern timeline events & concurrency', () => {
  it('activates all 9 tavern_events bindings and isolates state across CHAT_CHANGED and resetChatSession', async () => {
    const statA = createNeutralInitialStat();
    statA['世界']['地点'] = '翡翠林地';
    const chatA = [
      { is_user: false, message: '会话A开场', swipe_id: 0, variables: [{ stat_data: statA }] },
      {
        is_user: false,
        message: "<UpdateVariable>_.add('账本.主控.信用点', 70);</UpdateVariable>",
        swipe_id: 0,
        variables: [{}]
      }
    ];
    const metaA = { variables: {} };

    const env = createCoreSandbox({ chat: chatA, chatMetadata: metaA, chatId: 'chat-a' });
    try {
      assert.equal(env.eventOnLog.length, 9);
      for (const evName of Object.values(env.tavernEvents)) {
        assert.equal(env.tavernListeners.get(evName)?.size, 1, `expected listener for ${evName}`);
      }

      env.emitTavernEvent(env.tavernEvents.MESSAGE_RECEIVED, 1);
      await env.flushQueue();
      assert.equal(toPlain(await env.core.getStat())['账本']['主控']['信用点'], 120);
      assert.equal(metaA.variables.stat_data['账本']['主控']['信用点'], 120);

      // Switch to Chat B and emit CHAT_CHANGED
      const statB = createNeutralInitialStat();
      statB['世界']['地点'] = '王都广场';
      statB['账本']['主控']['信用点'] = 15;
      const chatB = [
        { is_user: false, message: '会话B开场', swipe_id: 0, variables: [{ stat_data: statB }] }
      ];
      const metaB = { variables: {} };
      env.switchChat({ chat: chatB, chatMetadata: metaB, chatId: 'chat-b' });
      env.emitTavernEvent(env.tavernEvents.CHAT_CHANGED);
      await env.flushQueue();

      const curB = toPlain(await env.core.getStat());
      assert.equal(curB['世界']['地点'], '王都广场');
      assert.equal(curB['账本']['主控']['信用点'], 15);
      assert.equal(metaB.variables.stat_data['世界']['地点'], '王都广场');
      assert.equal(metaB.variables.stat_data['账本']['主控']['信用点'], 15);
      // Chat A metadata was not overwritten by Chat B
      assert.equal(metaA.variables.stat_data['账本']['主控']['信用点'], 120);

      // resetChatSession clears session state cleanly without throwing or leaking Chat A
      await env.core.resetChatSession();
      await env.flushQueue();
      assert.equal(metaB.variables.stat_data?.['世界']?.['地点'] !== '翡翠林地', true);
    } finally {
      env.dispose();
    }
  });

  it('handles MESSAGE_SWIPED rollback, floor_pruned emission, and cached swipe restoration', async () => {
    const chat = [
      { is_user: false, message: '开场白', swipe_id: 0, variables: [{ stat_data: createNeutralInitialStat() }] },
      {
        is_user: false,
        message: "<UpdateVariable>_.add('账本.主控.信用点', 30);</UpdateVariable>",
        swipe_id: 0,
        variables: [{}]
      }
    ];
    const env = createCoreSandbox({ chat });
    const prunedPayloads = [];
    try {
      const unsub = env.core.on('floor_pruned', (payload) => prunedPayloads.push(toPlain(payload)));

      env.emitTavernEvent(env.tavernEvents.MESSAGE_RECEIVED, 1);
      await env.flushQueue();
      assert.equal(toPlain(await env.core.getStat(1))['账本']['主控']['信用点'], 80);

      // Swipe floor 1 to new uncached branch (swipe_id = 1)
      chat[1].swipe_id = 1;
      chat[1].message = "<UpdateVariable>_.add('账本.主控.信用点', 10);</UpdateVariable>";
      chat[1].variables[1] = {};
      env.emitTavernEvent(env.tavernEvents.MESSAGE_SWIPED, 1);
      await env.flushQueue();

      assert.ok(prunedPayloads.length >= 1, 'expected floor_pruned on uncached swipe');
      assert.equal(toPlain(await env.core.getStat(1))['账本']['主控']['信用点'], 60);
      assert.equal(env.chatMeta.variables.stat_data['账本']['主控']['信用点'], 60);

      // Swipe back to cached branch (swipe_id = 0)
      const beforeCount = prunedPayloads.length;
      chat[1].swipe_id = 0;
      chat[1].message = "<UpdateVariable>_.add('账本.主控.信用点', 30);</UpdateVariable>";
      env.emitTavernEvent(env.tavernEvents.MESSAGE_SWIPED, 1);
      await env.flushQueue();

      assert.ok(prunedPayloads.length > beforeCount, 'expected floor_pruned on cached swipe');
      assert.equal(toPlain(await env.core.getStat(1))['账本']['主控']['信用点'], 80);
      assert.equal(env.chatMeta.variables.stat_data['账本']['主控']['信用点'], 80);
      unsub();
    } finally {
      env.dispose();
    }
  });

  it('handles MESSAGE_DELETED for tail delete, middle delete recalculation, and pruned-zone floor_shifted alignment', async () => {
    const chat = [
      { is_user: false, message: '开场白', swipe_id: 0, variables: [{ stat_data: createNeutralInitialStat() }] },
      {
        is_user: false,
        message: "<UpdateVariable>_.add('账本.主控.信用点', 30);</UpdateVariable>",
        swipe_id: 0,
        variables: [{}]
      },
      {
        is_user: false,
        message: "<UpdateVariable>_.add('账本.主控.信用点', 20);</UpdateVariable>",
        swipe_id: 0,
        variables: [{}]
      }
    ];
    const env = createCoreSandbox({ chat });
    const pruned = [];
    try {
      const unsubPruned = env.core.on('floor_pruned', (p) => pruned.push(toPlain(p)));

      env.emitTavernEvent(env.tavernEvents.MESSAGE_RECEIVED, 1);
      env.emitTavernEvent(env.tavernEvents.MESSAGE_RECEIVED, 2);
      await env.flushQueue();
      assert.equal(toPlain(await env.core.getStat(2))['账本']['主控']['信用点'], 100);

      // Tail delete: remove floor 2
      chat.pop();
      env.emitTavernEvent(env.tavernEvents.MESSAGE_DELETED);
      await env.flushQueue();
      assert.ok(pruned.length >= 1, 'expected floor_pruned on tail delete');
      assert.equal(env.chatMeta.variables.stat_data['账本']['主控']['信用点'], 80);

      // Re-add floor 2 and process, then middle-delete floor 1
      chat.push({
        is_user: false,
        message: "<UpdateVariable>_.add('账本.主控.信用点', 25);</UpdateVariable>",
        swipe_id: 0,
        variables: [{}]
      });
      env.emitTavernEvent(env.tavernEvents.MESSAGE_RECEIVED, 2);
      await env.flushQueue();
      assert.equal(toPlain(await env.core.getStat(2))['账本']['主控']['信用点'], 105);

      const prunedBeforeMid = pruned.length;
      chat.splice(1, 1);
      env.emitTavernEvent(env.tavernEvents.MESSAGE_DELETED);
      await env.flushQueue();

      assert.ok(pruned.length > prunedBeforeMid, 'expected floor_pruned on middle delete');
      assert.equal(toPlain(await env.core.getStat(1))['账本']['主控']['信用点'], 75);
      assert.equal(chat[1].variables[0].__mvu_floor_id, 1);
      assert.equal(env.chatMeta.variables.stat_data['账本']['主控']['信用点'], 75);
      unsubPruned();
    } finally {
      env.dispose();
    }

    // Middle delete inside __mvu_pruned history emits floor_shifted and realigns __mvu_floor_id
    const activeStat = createNeutralInitialStat();
    activeStat['账本']['主控']['信用点'] = 200;
    const prunedChat = [
      { is_user: false, message: '开场白', swipe_id: 0, variables: [{ stat_data: createNeutralInitialStat() }] },
      { is_user: false, message: '早期已清理楼', swipe_id: 0, variables: [{ __mvu_pruned: true, __mvu_floor_id: 2 }] },
      {
        is_user: false,
        message: "<UpdateVariable>_.add('账本.主控.信用点', 10);</UpdateVariable>",
        swipe_id: 0,
        variables: [{ stat_data: activeStat, __mvu_floor_id: 3 }]
      }
    ];
    const envPruned = createCoreSandbox({ chat: prunedChat });
    const shifted = [];
    try {
      const unsubShift = envPruned.core.on('floor_shifted', (p) => shifted.push(toPlain(p)));
      await envPruned.flushQueue();

      envPruned.emitTavernEvent(envPruned.tavernEvents.MESSAGE_DELETED);
      await envPruned.flushQueue();

      assert.equal(shifted.length, 1, 'expected floor_shifted when deleting inside pruned zone');
      assert.equal(prunedChat[1].variables[0].__mvu_pruned, true);
      assert.equal(prunedChat[1].variables[0].__mvu_floor_id, 1);
      assert.equal(prunedChat[2].variables[0].__mvu_floor_id, 2);
      unsubShift();
    } finally {
      envPruned.dispose();
    }
  });

  it('recalculates edited history floor and cascades subsequent floors with floor_pruned on MESSAGE_EDITED', async () => {
    const chat = [
      { is_user: false, message: '开场白', swipe_id: 0, variables: [{ stat_data: createNeutralInitialStat() }] },
      {
        is_user: false,
        message: "<UpdateVariable>_.add('账本.主控.信用点', 30);</UpdateVariable>",
        swipe_id: 0,
        variables: [{}]
      },
      {
        is_user: false,
        message: "<UpdateVariable>_.add('账本.主控.信用点', 20);</UpdateVariable>",
        swipe_id: 0,
        variables: [{}]
      }
    ];
    const env = createCoreSandbox({ chat });
    const pruned = [];
    try {
      const unsub = env.core.on('floor_pruned', (p) => pruned.push(toPlain(p)));

      env.emitTavernEvent(env.tavernEvents.MESSAGE_RECEIVED, 1);
      env.emitTavernEvent(env.tavernEvents.MESSAGE_RECEIVED, 2);
      await env.flushQueue();
      assert.equal(toPlain(await env.core.getStat(2))['账本']['主控']['信用点'], 100);

      // Edit floor 1 and emit MESSAGE_EDITED
      chat[1].message = "<UpdateVariable>_.add('账本.主控.信用点', 100);</UpdateVariable>";
      env.emitTavernEvent(env.tavernEvents.MESSAGE_EDITED, 1);
      await env.flushQueue();

      assert.ok(pruned.length >= 1, 'expected floor_pruned on MESSAGE_EDITED');
      assert.equal(toPlain(await env.core.getStat(1))['账本']['主控']['信用点'], 150);
      assert.equal(toPlain(await env.core.getStat(2))['账本']['主控']['信用点'], 170);
      assert.equal(env.chatMeta.variables.stat_data['账本']['主控']['信用点'], 170);
      unsub();
    } finally {
      env.dispose();
    }
  });

  it('serializes GENERATION_STARTED/STOPPED/ENDED + MESSAGE_RECEIVED and recovers cancelled tail rollback', async () => {
    let delayOnce = true;
    const chat = [
      { is_user: false, message: '开场白', swipe_id: 0, variables: [{ stat_data: createNeutralInitialStat() }] },
      {
        is_user: false,
        message: "<UpdateVariable>_.add('账本.主控.信用点', 30);</UpdateVariable>",
        swipe_id: 0,
        variables: [{}]
      },
      {
        is_user: false,
        message: "<UpdateVariable>_.add('账本.主控.信用点', 20);</UpdateVariable>",
        swipe_id: 0,
        variables: [{}]
      }
    ];
    const env = createCoreSandbox({
      chat,
      onGetChatMessages: async ({ msgId }) => {
        if (delayOnce && msgId === 1) {
          delayOnce = false;
          await sleep(30);
        }
      }
    });
    try {
      env.emitTavernEvent(env.tavernEvents.MESSAGE_RECEIVED, 1);
      env.emitTavernEvent(env.tavernEvents.MESSAGE_RECEIVED, 2);
      await env.flushQueue();
      assert.equal(toPlain(await env.core.getStat(1))['账本']['主控']['信用点'], 80);
      assert.equal(toPlain(await env.core.getStat(2))['账本']['主控']['信用点'], 100);

      env.emitTavernEvent(env.tavernEvents.GENERATION_STARTED, 'swipe', {}, false);
      await env.flushQueue();
      assert.equal(env.chatMeta.variables.stat_data['账本']['主控']['信用点'], 80);

      env.emitTavernEvent(env.tavernEvents.GENERATION_STOPPED);
      await sleep(520);
      await env.flushQueue();
      assert.equal(env.chatMeta.variables.stat_data['账本']['主控']['信用点'], 100);

      env.emitTavernEvent(env.tavernEvents.GENERATION_STARTED, 'swipe', {}, false);
      await env.flushQueue();
      assert.equal(env.chatMeta.variables.stat_data['账本']['主控']['信用点'], 80);
      env.emitTavernEvent(env.tavernEvents.GENERATION_ENDED);

      chat[2].swipe_id = 1;
      chat[2].message = "<UpdateVariable>_.add('账本.主控.信用点', 45);</UpdateVariable>";
      chat[2].variables[1] = {};
      env.emitTavernEvent(env.tavernEvents.MESSAGE_RECEIVED, 2);
      await env.flushQueue();
      assert.equal(toPlain(await env.core.getStat(2))['账本']['主控']['信用点'], 125);

      await sleep(500);
      await env.flushQueue();
      assert.equal(env.chatMeta.variables.stat_data['账本']['主控']['信用点'], 125);
    } finally {
      env.dispose();
    }
  });
});

describe('core.js boundary guards: cleanup zero-leak, cross-session race & dryRun/delete window', () => {
  it('removes all tavern_events via eventRemoveListener, clears recovery timers, and invalidates isOwner on cleanup', async () => {
    const chat = [
      { is_user: false, message: '开场白', swipe_id: 0, variables: [{ stat_data: createNeutralInitialStat() }] },
      {
        is_user: false,
        message: "<UpdateVariable>_.add('账本.主控.信用点', 30);</UpdateVariable>",
        swipe_id: 0,
        variables: [{}]
      }
    ];
    const env = createCoreSandbox({ chat });
    try {
      env.emitTavernEvent(env.tavernEvents.MESSAGE_RECEIVED, 1);
      await env.flushQueue();

      const capturedDeletedHandlers = [...(env.tavernListeners.get(env.tavernEvents.MESSAGE_DELETED) || [])];
      assert.equal(capturedDeletedHandlers.length, 1);

      env.emitTavernEvent(env.tavernEvents.GENERATION_STARTED, 'swipe', {}, false);
      env.emitTavernEvent(env.tavernEvents.GENERATION_STOPPED);
      const recoveryTimersBefore = [...env.activeTimerMeta.values()].filter((m) => m.ms === 450).length;
      assert.ok(recoveryTimersBefore >= 1, 'expected armed 450ms tailRecoverTimer before cleanup');

      env.hostWin.__SIMPLE_MVU_V5_CLEANUP__(true);
      assert.equal(env.eventRemoveLog.length, 9);
      assert.equal(env.tavernListeners.size, 0);
      assert.equal([...env.activeTimerMeta.values()].filter((m) => m.ms === 450).length, 0);

      const statBefore = toPlain(env.chatMeta.variables.stat_data);
      chat.pop();
      capturedDeletedHandlers[0]();
      await sleep(30);
      assert.deepEqual(toPlain(env.chatMeta.variables.stat_data), statBefore);
    } finally {
      env.dispose();
    }

    const contChat = [
      { is_user: false, message: '开场白', swipe_id: 0, variables: [{ stat_data: createNeutralInitialStat() }] },
      {
        is_user: false,
        message: "<UpdateVariable>_.add('账本.主控.信用点', 15);</UpdateVariable>",
        swipe_id: 0,
        variables: [{}]
      }
    ];
    const envCont = createCoreSandbox({ chat: contChat });
    try {
      envCont.emitTavernEvent(envCont.tavernEvents.MESSAGE_RECEIVED, 1);
      await envCont.flushQueue();
      envCont.emitTavernEvent(envCont.tavernEvents.GENERATION_STARTED, 'continue', {}, false);
      envCont.emitTavernEvent(envCont.tavernEvents.GENERATION_STOPPED);
      assert.equal([...envCont.activeTimerMeta.values()].filter((m) => m.ms === 450).length, 1);

      envCont.hostWin.__SIMPLE_MVU_V5_CLEANUP__(true);
      assert.equal(envCont.eventRemoveLog.length, 9);
      assert.equal(envCont.tavernListeners.size, 0);
      assert.equal([...envCont.activeTimerMeta.values()].filter((m) => m.ms === 450).length, 0);
    } finally {
      envCont.dispose();
    }
  });

  it('discards stale async tasks and pending 450ms recovery timers when CHAT_CHANGED fires mid-flight', async () => {
    let releaseStaleRead = null;
    let armGate = false;
    const chatA = [
      { is_user: false, message: '会话A开场', swipe_id: 0, variables: [{ stat_data: createNeutralInitialStat() }] },
      {
        is_user: false,
        message: "<UpdateVariable>_.add('账本.主控.信用点', 90);</UpdateVariable>",
        swipe_id: 0,
        variables: [{}]
      }
    ];
    const metaA = { variables: {} };

    const env = createCoreSandbox({
      chat: chatA,
      chatMetadata: metaA,
      chatId: 'race-chat-a',
      onGetChatMessages: async ({ msgId }) => {
        if (armGate && msgId === 1) {
          armGate = false;
          await new Promise((resolve) => {
            releaseStaleRead = resolve;
          });
        }
      }
    });

    const settledPayloads = [];
    try {
      const unsubSettled = env.core.on('floor_settled', (p) => settledPayloads.push(toPlain(p)));

      env.emitTavernEvent(env.tavernEvents.MESSAGE_RECEIVED, 1);
      await env.flushQueue();
      assert.equal(metaA.variables.stat_data['账本']['主控']['信用点'], 140);

      env.emitTavernEvent(env.tavernEvents.GENERATION_STARTED, 'swipe', {}, false);
      env.emitTavernEvent(env.tavernEvents.GENERATION_STOPPED);
      assert.ok([...env.activeTimerMeta.values()].some((m) => m.ms === 450));

      chatA[1].message = "<UpdateVariable>_.add('账本.主控.信用点', 500);</UpdateVariable>";
      armGate = true;
      env.emitTavernEvent(env.tavernEvents.MESSAGE_EDITED, 1);
      for (let i = 0; i < 20 && !releaseStaleRead; i++) await sleep(5);
      assert.equal(typeof releaseStaleRead, 'function', 'expected in-flight task to pause on gate');

      const statB = createNeutralInitialStat();
      statB['世界']['地点'] = '北境要塞';
      statB['账本']['主控']['信用点'] = 10;
      const chatB = [
        { is_user: false, message: '会话B开场', swipe_id: 0, variables: [{ stat_data: statB }] }
      ];
      const metaB = { variables: {} };
      const settledCountBeforeSwitch = settledPayloads.length;

      env.switchChat({ chat: chatB, chatMetadata: metaB, chatId: 'race-chat-b' });
      env.emitTavernEvent(env.tavernEvents.CHAT_CHANGED);
      assert.equal([...env.activeTimerMeta.values()].filter((m) => m.ms === 450).length, 0);

      releaseStaleRead();
      await env.flushQueue();
      await sleep(500);
      await env.flushQueue();

      assert.equal(metaB.variables.stat_data['世界']['地点'], '北境要塞');
      assert.equal(metaB.variables.stat_data['账本']['主控']['信用点'], 10);
      assert.equal(settledPayloads.length, settledCountBeforeSwitch, 'stale Chat A must not emit floor_settled into Chat B');
      unsubSettled();
    } finally {
      if (releaseStaleRead) releaseStaleRead();
      env.dispose();
    }
  });

  it('skips dryRun, deduplicates repeated recovery timers, and honors the 150ms lastDeletedTs regenerate window', async () => {
    const chat = [
      { is_user: false, message: '开场白', swipe_id: 0, variables: [{ stat_data: createNeutralInitialStat() }] },
      {
        is_user: false,
        message: "<UpdateVariable>_.add('账本.主控.信用点', 30);</UpdateVariable>",
        swipe_id: 0,
        variables: [{}]
      },
      {
        is_user: false,
        message: "<UpdateVariable>_.add('账本.主控.信用点', 20);</UpdateVariable>",
        swipe_id: 0,
        variables: [{}]
      }
    ];
    const env = createCoreSandbox({ chat });
    const pruned = [];
    try {
      const unsub = env.core.on('floor_pruned', (p) => pruned.push(toPlain(p)));

      env.emitTavernEvent(env.tavernEvents.MESSAGE_RECEIVED, 1);
      env.emitTavernEvent(env.tavernEvents.MESSAGE_RECEIVED, 2);
      await env.flushQueue();
      assert.equal(env.chatMeta.variables.stat_data['账本']['主控']['信用点'], 100);

      const prunedBeforeDry = pruned.length;
      env.emitTavernEvent(env.tavernEvents.GENERATION_STARTED, 'swipe', {}, true);
      await env.flushQueue();
      assert.equal(pruned.length, prunedBeforeDry);
      assert.equal(env.chatMeta.variables.stat_data['账本']['主控']['信用点'], 100);
      assert.equal([...env.activeTimerMeta.values()].filter((m) => m.ms === 450).length, 0);

      for (let i = 0; i < 3; i++) {
        env.emitTavernEvent(env.tavernEvents.GENERATION_STARTED, 'swipe', {}, false);
        env.emitTavernEvent(env.tavernEvents.GENERATION_STOPPED);
      }
      assert.equal([...env.activeTimerMeta.values()].filter((m) => m.ms === 450).length, 1);
      await sleep(520);
      await env.flushQueue();
      assert.equal(env.chatMeta.variables.stat_data['账本']['主控']['信用点'], 100);

      chat.pop();
      env.emitTavernEvent(env.tavernEvents.MESSAGE_DELETED);
      env.emitTavernEvent(env.tavernEvents.GENERATION_STARTED, 'regenerate', {}, false);
      await env.flushQueue();
      assert.equal(env.chatMeta.variables.stat_data['账本']['主控']['信用点'], 80);

      await sleep(180);
      env.emitTavernEvent(env.tavernEvents.GENERATION_STARTED, 'regenerate', {}, false);
      await env.flushQueue();
      assert.equal(env.chatMeta.variables.stat_data['账本']['主控']['信用点'], 50);
      unsub();
    } finally {
      env.dispose();
    }
  });
});


