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

function createStandardInitialStat() {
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
      '金钱': 50,
      '经验值': 0,
      '当前武器': '无(徒手1d4钝击|力或敏)',
      '当前防具': '无(基础AC10+敏调)'
    },
    '属性': {
      '力量STR': 10,
      '敏捷DEX': 12,
      '体质CON': 12,
      '智力INT': 10,
      '感知WIS': 10,
      '魅力CHA': 10
    },
    '状态Buff': {},
    '战斗': {},
    '技能': {},
    '道具': {},
    '任务': {},
    '角色': {}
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
  it('mounts __MVU_CORE__ v7.8.44-core with minimal host stubs and cleans up tracked timers', () => {
    const env = createCoreSandbox();
    try {
      assert.ok(env.core);
      assert.equal(env.core.version, '7.8.44-core');
      assert.equal(typeof env.hostWin.__SIMPLE_MVU_V5_CLEANUP__, 'function');
      assert.ok(env.dispatchedEvents.some((ev) => ev.type === 'mvu:core-ready'));
    } finally {
      env.dispose();
    }
    assert.equal(env.activeTimers.size, 0);
  });
});

describe('core.js allowed methods & validateUpdateScript', () => {
  it('exposes the 12 built-in allowed methods and validates legal vs malformed scripts', () => {
    const env = createCoreSandbox();
    try {
      const methods = toPlain(env.core.getAllowedMethods());
      const expectedBuiltins = [
        'set', 'add', 'sub', 'unset', 'del', 'delete',
        'remove', 'clear', 'dmg', 'heal', 'rest', 'lore'
      ];
      for (const m of expectedBuiltins) {
        assert.ok(methods.includes(m), `expected method ${m}`);
      }
      assert.equal(methods.length, 12);

      const okRes = toPlain(
        env.core.validateUpdateScript(
          "_.set('主角.金钱', 80); _.add('主角.经验值', 100); _.dmg(5); _.heal(3); _.lore('艾琳娜', '同行');"
        )
      );
      assert.deepEqual(okRes, { ok: true, callCount: 5 });

      // Disallowed method
      const badMethod = toPlain(env.core.validateUpdateScript("_.eval('1+1');"));
      assert.equal(badMethod.ok, false);
      assert.match(badMethod.reason, /Disallowed method/);

      // Malformed syntax / non-statement text
      const missingParen = toPlain(env.core.validateUpdateScript("_.set('主角.金钱', 10"));
      assert.equal(missingParen.ok, false);
      const badToken = toPlain(env.core.validateUpdateScript("_.set('主角.金钱', @invalid)"));
      assert.equal(badToken.ok, false);

      // Unclosed Chinese quote fails strict validation
      const unclosedCnQuote = toPlain(env.core.validateUpdateScript('_.set("环境.地点", “未闭合)'));
      assert.equal(unclosedCnQuote.ok, false);

      // Paired Chinese quotes are tolerated by core.js fault-tolerant parser
      const pairedCnQuote = toPlain(env.core.validateUpdateScript('_.set(“环境.地点”, “王都”)'));
      assert.equal(pairedCnQuote.ok, true);
      assert.equal(pairedCnQuote.callCount, 1);

      // Raw XML/tag tokens outside string literals fail validation
      const rawTagRes = toPlain(
        env.core.validateUpdateScript("<UpdateVariable>_.set('主角.金钱', 1)</UpdateVariable>")
      );
      assert.equal(rawTagRes.ok, false);
    } finally {
      env.dispose();
    }
  });
});

describe('core.js end-to-end floor ledger, container rules, combat & queries', () => {
  it('enforces fixed/flat container rules and prototype-pollution guards across processBatchFloor', async () => {
    const chat = [
      {
        is_user: false,
        message: '开场白',
        swipe_id: 0,
        variables: [{ stat_data: createStandardInitialStat() }]
      },
      {
        is_user: false,
        message: `<UpdateVariable>
          _.set('环境.当前目标', '探索古迹');
          _.add('主角.金钱', 30);
          _.set('属性.力量STR', 14);
          _.set('主角.未定义字段', 999);
          _.unset('主角.金钱');
          _.clear('环境');
          _.set('未定义顶层.键', '值');
          _.set('角色.非法对象', { a: 1 });
          _.set('战斗.友方.非法单位', { hp: 10 });
          _.set('道具.治疗药水', 2);
          _.add('道具.治疗药水', 1);
          _.set('道具.Dr.陈的笔记', 1);
          _.set('道具.非法数量', '不是数字');
          _.set('道具.__proto__', 9);
          _.set('道具.待消耗草药', 1);
          _.sub('道具.待消耗草药', 1);
          _.set('状态Buff.专注', '命中+1(战时)');
        </UpdateVariable>`,
        swipe_id: 0,
        variables: [{}]
      }
    ];

    const env = createCoreSandbox({ chat });
    try {
      const ok = await env.core.processBatchFloor(1);
      assert.equal(ok, true);
      const synced = await env.core.finalizeBatchSync();
      assert.equal(synced, true);

      const stat = toPlain(await env.core.getStat(1));
      assert.equal(stat['环境']['当前目标'], '探索古迹');
      assert.equal(stat['主角']['金钱'], 80);
      assert.equal(stat['属性']['力量STR'], 14);

      // Fixed container & root whitelist guards
      assert.equal('未定义字段' in stat['主角'], false);
      assert.equal('未定义顶层' in stat, false);
      assert.equal('非法对象' in stat['角色'], false);
      assert.equal(stat['战斗']['友方'], undefined);

      // Flat container rules: numeric items, <=0 auto-clean, dotted key kept flat, invalid values & forbidden keys blocked
      assert.equal(stat['道具']['治疗药水'], 3);
      assert.equal(stat['道具']['Dr.陈的笔记'], 1);
      assert.equal('非法数量' in stat['道具'], false);
      assert.equal(Object.prototype.hasOwnProperty.call(stat['道具'], '__proto__'), false);
      assert.equal('待消耗草药' in stat['道具'], false);
      assert.equal(stat['状态Buff']['专注'], '命中+1(战时)');
    } finally {
      env.dispose();
    }
  });

  it('resolves shield-first dmg, bypass-shield true dmg, and max-HP-clamped heal', async () => {
    const initStat = createStandardInitialStat();
    initStat['状态Buff']['圣光护盾'] = '剩余10点(护盾)';

    const chat = [
      {
        is_user: false,
        message: '开场白',
        swipe_id: 0,
        variables: [{ stat_data: initStat }]
      },
      {
        is_user: false,
        message: `<UpdateVariable>
          _.dmg(6);
        </UpdateVariable>`,
        swipe_id: 0,
        variables: [{}]
      },
      {
        is_user: false,
        message: `<UpdateVariable>
          _.dmg(10);
        </UpdateVariable>`,
        swipe_id: 0,
        variables: [{}]
      },
      {
        is_user: false,
        message: `<UpdateVariable>
          _.set('状态Buff.魔力护盾', '剩余15点(护盾)');
          _.dmg(5, true);
        </UpdateVariable>`,
        swipe_id: 0,
        variables: [{}]
      },
      {
        is_user: false,
        message: `<UpdateVariable>
          _.heal(999);
        </UpdateVariable>`,
        swipe_id: 0,
        variables: [{}]
      }
    ];

    const env = createCoreSandbox({ chat });
    try {
      for (const fid of [1, 2, 3, 4]) {
        assert.equal(await env.core.processBatchFloor(fid), true);
      }
      assert.equal(await env.core.finalizeBatchSync(), true);

      // Floor 1: 6 dmg absorbed by 10-point shield -> 4 left, HP stays 20
      const s1 = toPlain(await env.core.getStat(1));
      assert.equal(s1['主角']['生命值'], 20);
      assert.equal(s1['状态Buff']['圣光护盾'], '剩余4点(护盾)');

      // Floor 2: 10 dmg breaks remaining 4 shield -> 6 overflow to HP (20 -> 14)
      const s2 = toPlain(await env.core.getStat(2));
      assert.equal(s2['主角']['生命值'], 14);
      assert.equal('圣光护盾' in s2['状态Buff'], false);

      // Floor 3: 5 true dmg bypasses 15-point shield -> HP 14 -> 9, shield intact
      const s3 = toPlain(await env.core.getStat(3));
      assert.equal(s3['主角']['生命值'], 9);
      assert.equal(s3['状态Buff']['魔力护盾'], '剩余15点(护盾)');

      // Floor 4: heal(999) clamps at 最大生命值 (20)
      const s4 = toPlain(await env.core.getStat(4));
      assert.equal(s4['主角']['生命值'], 20);
    } finally {
      env.dispose();
    }
  });

  it('auto-closes combat on 0HP enemy wipe, clears war/shield buffs, writes back ally HP, and syncs lore/time/viewModel', async () => {
    const initStat = createStandardInitialStat();
    initStat['角色']['艾琳娜'] = '友方 | 游侠 | HP:20/20 | 状态:在场';
    initStat['战斗'] = {
      '回合': 'R01',
      '敌方': {
        '哥布林': 'HP:10/10 | AC:12 | 状态:戒备'
      },
      '友方': {
        '艾琳娜': 'HP:12/20 | AC:14 | 状态:警戒'
      }
    };
    initStat['状态Buff'] = {
      '战意护盾': '剩余8点(护盾)',
      '战吼': '攻击+2(战时)',
      '星辰赐福': '全检定+1(永久)'
    };

    const chat = [
      {
        is_user: false,
        message: '战斗开场',
        swipe_id: 0,
        variables: [{ stat_data: initStat }]
      },
      {
        is_user: false,
        message: `<time>第2天 19:30 | 翡翠林地</time>
        <UpdateVariable>
          _.set('战斗.敌方.哥布林', 'HP:0/10 | AC:12 | 状态:倒地');
          _.set('战斗.友方.艾琳娜', 'HP:9/20 | AC:14 | 状态:轻伤');
          _.add('主角.经验值', 300);
          _.add('主角.金钱', 40);
          _.lore('艾琳娜', '在翡翠林地击败了哥布林');
        </UpdateVariable>`,
        swipe_id: 0,
        variables: [{}]
      }
    ];

    const env = createCoreSandbox({ chat });
    const lorePayloads = [];
    try {
      const unsub = env.core.on('lore_emitted', (payload) => {
        lorePayloads.push(toPlain(payload));
      });

      assert.equal(await env.core.processBatchFloor(1), true);
      assert.equal(await env.core.finalizeBatchSync(), true);
      unsub();

      const stat = toPlain(await env.core.getStat(1));
      const latestStat = toPlain(await env.core.getStat());
      assert.deepEqual(stat, latestStat);

      // Combat closed on 0HP enemy wipe
      assert.deepEqual(stat['战斗'], {});
      assert.equal('战意护盾' in stat['状态Buff'], false);
      assert.equal('战吼' in stat['状态Buff'], false);
      assert.equal(stat['状态Buff']['星辰赐福'], '全检定+1(永久)');
      assert.match(stat['角色']['艾琳娜'], /HP:9\/20/);

      // <time> sync & auto level-up
      assert.equal(stat['环境']['时间'], '第2天 19:30');
      assert.equal(stat['环境']['地点'], '翡翠林地');
      assert.match(stat['主角']['职业与等级'], /2级/);

      // lore_emitted event
      assert.equal(lorePayloads.length, 1);
      assert.deepEqual(lorePayloads[0].events, [
        { name: '艾琳娜', text: '在翡翠林地击败了哥布林' }
      ]);
      assert.equal(lorePayloads[0].time, '第2天 19:30');
      assert.equal(lorePayloads[0].floorId, 1);

      // getTurnDelta & getViewModel consistency + chat var sync
      const delta = toPlain(await env.core.getTurnDelta(1));
      assert.equal(delta.mode, 'lvup');
      assert.equal(delta.expDelta, 300);
      assert.equal(delta.goldDelta, 40);
      assert.equal(delta.levelUp.fromLvl, 1);
      assert.equal(delta.levelUp.toLvl, 2);

      const vm = toPlain(await env.core.getViewModel(1));
      assert.equal(vm.inWar, false);
      assert.equal(vm.lvl, 2);
      assert.equal(vm.loc, '翡翠林地');
      assert.equal(vm.time, '第2天 19:30');
      assert.equal(vm.atmosphere.id, 'dusk');
      assert.equal(vm.turnDelta.mode, 'lvup');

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
        SIMPLE_MVU_V5_PREFS: { prefsVer: 80, autoCalcAC: true, silentOnNonMvu: true },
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

      // Import bundle with empty apiKey & updated prefs -> must keep local apiKey and update whitelisted prefs
      const incoming = {
        schema: 'MVU_SUITE_CONFIG_V1',
        storage: {
          SIMPLE_MVU_V5_PREFS: { prefsVer: 80, autoCalcAC: false, silentOnNonMvu: false },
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
      assert.equal(savedPrefs.autoCalcAC, false);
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
    const statA = createStandardInitialStat();
    statA['环境']['地点'] = '翡翠林地';
    const chatA = [
      { is_user: false, message: '会话A开场', swipe_id: 0, variables: [{ stat_data: statA }] },
      {
        is_user: false,
        message: "<UpdateVariable>_.add('主角.金钱', 70);</UpdateVariable>",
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
      assert.equal(toPlain(await env.core.getStat())['主角']['金钱'], 120);
      assert.equal(metaA.variables.stat_data['主角']['金钱'], 120);

      // Switch to Chat B and emit CHAT_CHANGED
      const statB = createStandardInitialStat();
      statB['环境']['地点'] = '王都广场';
      statB['主角']['金钱'] = 15;
      const chatB = [
        { is_user: false, message: '会话B开场', swipe_id: 0, variables: [{ stat_data: statB }] }
      ];
      const metaB = { variables: {} };
      env.switchChat({ chat: chatB, chatMetadata: metaB, chatId: 'chat-b' });
      env.emitTavernEvent(env.tavernEvents.CHAT_CHANGED);
      await env.flushQueue();

      const curB = toPlain(await env.core.getStat());
      assert.equal(curB['环境']['地点'], '王都广场');
      assert.equal(curB['主角']['金钱'], 15);
      assert.equal(metaB.variables.stat_data['环境']['地点'], '王都广场');
      assert.equal(metaB.variables.stat_data['主角']['金钱'], 15);
      // Chat A metadata was not overwritten by Chat B
      assert.equal(metaA.variables.stat_data['主角']['金钱'], 120);

      // resetChatSession clears session state cleanly without throwing or leaking Chat A
      await env.core.resetChatSession();
      await env.flushQueue();
      assert.equal(metaB.variables.stat_data?.['环境']?.['地点'] !== '翡翠林地', true);
    } finally {
      env.dispose();
    }
  });

  it('handles MESSAGE_SWIPED rollback, floor_pruned emission, and cached swipe restoration', async () => {
    const chat = [
      { is_user: false, message: '开场白', swipe_id: 0, variables: [{ stat_data: createStandardInitialStat() }] },
      {
        is_user: false,
        message: "<UpdateVariable>_.add('主角.金钱', 30);</UpdateVariable>",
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
      assert.equal(toPlain(await env.core.getStat(1))['主角']['金钱'], 80);

      // Swipe floor 1 to new uncached branch (swipe_id = 1)
      chat[1].swipe_id = 1;
      chat[1].message = "<UpdateVariable>_.add('主角.金钱', 10);</UpdateVariable>";
      chat[1].variables[1] = {};
      env.emitTavernEvent(env.tavernEvents.MESSAGE_SWIPED, 1);
      await env.flushQueue();

      assert.ok(prunedPayloads.length >= 1, 'expected floor_pruned on uncached swipe');
      assert.equal(toPlain(await env.core.getStat(1))['主角']['金钱'], 60);
      assert.equal(env.chatMeta.variables.stat_data['主角']['金钱'], 60);

      // Swipe back to cached branch (swipe_id = 0)
      const beforeCount = prunedPayloads.length;
      chat[1].swipe_id = 0;
      chat[1].message = "<UpdateVariable>_.add('主角.金钱', 30);</UpdateVariable>";
      env.emitTavernEvent(env.tavernEvents.MESSAGE_SWIPED, 1);
      await env.flushQueue();

      assert.ok(prunedPayloads.length > beforeCount, 'expected floor_pruned on cached swipe');
      assert.equal(toPlain(await env.core.getStat(1))['主角']['金钱'], 80);
      assert.equal(env.chatMeta.variables.stat_data['主角']['金钱'], 80);
      unsub();
    } finally {
      env.dispose();
    }
  });

  it('handles MESSAGE_DELETED for tail delete, middle delete recalculation, and pruned-zone floor_shifted alignment', async () => {
    // 1) Tail delete & middle delete
    const chat = [
      { is_user: false, message: '开场白', swipe_id: 0, variables: [{ stat_data: createStandardInitialStat() }] },
      {
        is_user: false,
        message: "<UpdateVariable>_.add('主角.金钱', 30);</UpdateVariable>",
        swipe_id: 0,
        variables: [{}]
      },
      {
        is_user: false,
        message: "<UpdateVariable>_.add('主角.金钱', 20);</UpdateVariable>",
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
      assert.equal(toPlain(await env.core.getStat(2))['主角']['金钱'], 100);

      // Tail delete: remove floor 2
      chat.pop();
      env.emitTavernEvent(env.tavernEvents.MESSAGE_DELETED);
      await env.flushQueue();
      assert.ok(pruned.length >= 1, 'expected floor_pruned on tail delete');
      assert.equal(env.chatMeta.variables.stat_data['主角']['金钱'], 80);

      // Re-add floor 2 and process, then middle-delete floor 1
      chat.push({
        is_user: false,
        message: "<UpdateVariable>_.add('主角.金钱', 25);</UpdateVariable>",
        swipe_id: 0,
        variables: [{}]
      });
      env.emitTavernEvent(env.tavernEvents.MESSAGE_RECEIVED, 2);
      await env.flushQueue();
      assert.equal(toPlain(await env.core.getStat(2))['主角']['金钱'], 105);

      const prunedBeforeMid = pruned.length;
      chat.splice(1, 1);
      env.emitTavernEvent(env.tavernEvents.MESSAGE_DELETED);
      await env.flushQueue();

      assert.ok(pruned.length > prunedBeforeMid, 'expected floor_pruned on middle delete');
      assert.equal(toPlain(await env.core.getStat(1))['主角']['金钱'], 75);
      assert.equal(chat[1].variables[0].__mvu_floor_id, 1);
      assert.equal(env.chatMeta.variables.stat_data['主角']['金钱'], 75);
      unsubPruned();
    } finally {
      env.dispose();
    }

    // 2) Middle delete inside __mvu_pruned history emits floor_shifted and realigns __mvu_floor_id
    const activeStat = createStandardInitialStat();
    activeStat['主角']['金钱'] = 200;
    const prunedChat = [
      { is_user: false, message: '开场白', swipe_id: 0, variables: [{ stat_data: createStandardInitialStat() }] },
      { is_user: false, message: '早期已清理楼', swipe_id: 0, variables: [{ __mvu_pruned: true, __mvu_floor_id: 2 }] },
      {
        is_user: false,
        message: "<UpdateVariable>_.add('主角.金钱', 10);</UpdateVariable>",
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
      { is_user: false, message: '开场白', swipe_id: 0, variables: [{ stat_data: createStandardInitialStat() }] },
      {
        is_user: false,
        message: "<UpdateVariable>_.add('主角.金钱', 30);</UpdateVariable>",
        swipe_id: 0,
        variables: [{}]
      },
      {
        is_user: false,
        message: "<UpdateVariable>_.add('主角.金钱', 20);</UpdateVariable>",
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
      assert.equal(toPlain(await env.core.getStat(2))['主角']['金钱'], 100);

      // Edit floor 1 and emit MESSAGE_EDITED
      chat[1].message = "<UpdateVariable>_.add('主角.金钱', 100);</UpdateVariable>";
      env.emitTavernEvent(env.tavernEvents.MESSAGE_EDITED, 1);
      await env.flushQueue();

      assert.ok(pruned.length >= 1, 'expected floor_pruned on MESSAGE_EDITED');
      assert.equal(toPlain(await env.core.getStat(1))['主角']['金钱'], 150);
      assert.equal(toPlain(await env.core.getStat(2))['主角']['金钱'], 170);
      assert.equal(env.chatMeta.variables.stat_data['主角']['金钱'], 170);
      unsub();
    } finally {
      env.dispose();
    }
  });

  it('serializes GENERATION_STARTED/STOPPED/ENDED + MESSAGE_RECEIVED and recovers cancelled tail rollback', async () => {
    let delayOnce = true;
    const chat = [
      { is_user: false, message: '开场白', swipe_id: 0, variables: [{ stat_data: createStandardInitialStat() }] },
      {
        is_user: false,
        message: "<UpdateVariable>_.add('主角.金钱', 30);</UpdateVariable>",
        swipe_id: 0,
        variables: [{}]
      },
      {
        is_user: false,
        message: "<UpdateVariable>_.add('主角.金钱', 20);</UpdateVariable>",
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
      // Back-to-back MESSAGE_RECEIVED must run serially via enqueueEngineTask so floor 2 sees floor 1
      env.emitTavernEvent(env.tavernEvents.MESSAGE_RECEIVED, 1);
      env.emitTavernEvent(env.tavernEvents.MESSAGE_RECEIVED, 2);
      await env.flushQueue();
      assert.equal(toPlain(await env.core.getStat(1))['主角']['金钱'], 80);
      assert.equal(toPlain(await env.core.getStat(2))['主角']['金钱'], 100);

      // Swipe generation rolls back chat var to floor 1 (80), then STOPPED triggers 450ms recovery back to floor 2 (100)
      env.emitTavernEvent(env.tavernEvents.GENERATION_STARTED, 'swipe', {}, false);
      await env.flushQueue();
      assert.equal(env.chatMeta.variables.stat_data['主角']['金钱'], 80);

      env.emitTavernEvent(env.tavernEvents.GENERATION_STOPPED);
      await sleep(520);
      await env.flushQueue();
      assert.equal(env.chatMeta.variables.stat_data['主角']['金钱'], 100);

      // Swipe generation + ENDED followed promptly by MESSAGE_RECEIVED cancels stale recovery timer
      env.emitTavernEvent(env.tavernEvents.GENERATION_STARTED, 'swipe', {}, false);
      await env.flushQueue();
      assert.equal(env.chatMeta.variables.stat_data['主角']['金钱'], 80);
      env.emitTavernEvent(env.tavernEvents.GENERATION_ENDED);

      chat[2].swipe_id = 1;
      chat[2].message = "<UpdateVariable>_.add('主角.金钱', 45);</UpdateVariable>";
      chat[2].variables[1] = {};
      env.emitTavernEvent(env.tavernEvents.MESSAGE_RECEIVED, 2);
      await env.flushQueue();
      assert.equal(toPlain(await env.core.getStat(2))['主角']['金钱'], 125);

      await sleep(500);
      await env.flushQueue();
      assert.equal(env.chatMeta.variables.stat_data['主角']['金钱'], 125);
    } finally {
      env.dispose();
    }
  });
});

describe('core.js boundary guards: cleanup zero-leak, cross-session race & dryRun/delete window', () => {
  it('removes all tavern_events via eventRemoveListener, clears recovery timers, and invalidates isOwner on cleanup', async () => {
    const chat = [
      { is_user: false, message: '开场白', swipe_id: 0, variables: [{ stat_data: createStandardInitialStat() }] },
      {
        is_user: false,
        message: "<UpdateVariable>_.add('主角.金钱', 30);</UpdateVariable>",
        swipe_id: 0,
        variables: [{}]
      }
    ];
    const env = createCoreSandbox({ chat });
    try {
      env.emitTavernEvent(env.tavernEvents.MESSAGE_RECEIVED, 1);
      await env.flushQueue();

      // Capture handler references before cleanup to verify isOwner() guard on stale callbacks
      const capturedDeletedHandlers = [...(env.tavernListeners.get(env.tavernEvents.MESSAGE_DELETED) || [])];
      assert.equal(capturedDeletedHandlers.length, 1);

      // Arm tailRecoverTimer (450ms) and continueRecoverTimer (450ms)
      env.emitTavernEvent(env.tavernEvents.GENERATION_STARTED, 'swipe', {}, false);
      env.emitTavernEvent(env.tavernEvents.GENERATION_STOPPED);
      const recoveryTimersBefore = [...env.activeTimerMeta.values()].filter((m) => m.ms === 450).length;
      assert.ok(recoveryTimersBefore >= 1, 'expected armed 450ms tailRecoverTimer before cleanup');

      // Invoke core cleanup directly (before sandbox fallback timer sweep)
      env.hostWin.__SIMPLE_MVU_V5_CLEANUP__(true);

      // 1) All 9 tavern_events listeners unregistered via eventRemoveListener
      assert.equal(env.eventRemoveLog.length, 9);
      assert.equal(env.tavernListeners.size, 0);

      // 2) tailRecoverTimer / continueRecoverTimer cleared by cleanup itself
      const recoveryTimersAfter = [...env.activeTimerMeta.values()].filter((m) => m.ms === 450).length;
      assert.equal(recoveryTimersAfter, 0, 'expected cleanup to clear tailRecoverTimer/continueRecoverTimer');

      // 3) Old instance isOwner() is now false: invoking stale handler directly does not mutate state
      const statBefore = toPlain(env.chatMeta.variables.stat_data);
      chat.pop();
      capturedDeletedHandlers[0]();
      await sleep(30);
      assert.deepEqual(toPlain(env.chatMeta.variables.stat_data), statBefore);
    } finally {
      env.dispose();
    }

    // 4) Also verify continueRecoverTimer (450ms) is cleared by __SIMPLE_MVU_V5_CLEANUP__(true)
    const contChat = [
      { is_user: false, message: '开场白', swipe_id: 0, variables: [{ stat_data: createStandardInitialStat() }] },
      {
        is_user: false,
        message: "<UpdateVariable>_.add('主角.金钱', 15);</UpdateVariable>",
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
      assert.equal(
        [...envCont.activeTimerMeta.values()].filter((m) => m.ms === 450).length,
        0,
        'expected cleanup to clear continueRecoverTimer'
      );
    } finally {
      envCont.dispose();
    }
  });

  it('discards stale async tasks and pending 450ms recovery timers when CHAT_CHANGED fires mid-flight', async () => {
    let releaseStaleRead = null;
    let armGate = false;
    const chatA = [
      { is_user: false, message: '会话A开场', swipe_id: 0, variables: [{ stat_data: createStandardInitialStat() }] },
      {
        is_user: false,
        message: "<UpdateVariable>_.add('主角.金钱', 90);</UpdateVariable>",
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

      // Process floor 1 in Chat A first
      env.emitTavernEvent(env.tavernEvents.MESSAGE_RECEIVED, 1);
      await env.flushQueue();
      assert.equal(metaA.variables.stat_data['主角']['金钱'], 140);

      // Arm 450ms tailRecoverTimer in Chat A AND start an in-flight MESSAGE_EDITED paused at getChatMessages
      env.emitTavernEvent(env.tavernEvents.GENERATION_STARTED, 'swipe', {}, false);
      env.emitTavernEvent(env.tavernEvents.GENERATION_STOPPED);
      assert.ok([...env.activeTimerMeta.values()].some((m) => m.ms === 450));

      chatA[1].message = "<UpdateVariable>_.add('主角.金钱', 500);</UpdateVariable>";
      armGate = true;
      env.emitTavernEvent(env.tavernEvents.MESSAGE_EDITED, 1);
      // Wait briefly until onGetChatMessages pauses inside Chat A's queued task
      for (let i = 0; i < 20 && !releaseStaleRead; i++) await sleep(5);
      assert.equal(typeof releaseStaleRead, 'function', 'expected in-flight task to pause on gate');

      // Switch to Chat B while both timer and async task are pending
      const statB = createStandardInitialStat();
      statB['环境']['地点'] = '北境要塞';
      statB['主角']['金钱'] = 10;
      const chatB = [
        { is_user: false, message: '会话B开场', swipe_id: 0, variables: [{ stat_data: statB }] }
      ];
      const metaB = { variables: {} };
      const settledCountBeforeSwitch = settledPayloads.length;

      env.switchChat({ chat: chatB, chatMetadata: metaB, chatId: 'race-chat-b' });
      env.emitTavernEvent(env.tavernEvents.CHAT_CHANGED);

      // 450ms recovery timer must be cleared immediately on CHAT_CHANGED
      assert.equal([...env.activeTimerMeta.values()].filter((m) => m.ms === 450).length, 0);

      // Release Chat A's stalled async read and wait past 450ms
      releaseStaleRead();
      await env.flushQueue();
      await sleep(500);
      await env.flushQueue();

      assert.equal(metaB.variables.stat_data['环境']['地点'], '北境要塞');
      assert.equal(metaB.variables.stat_data['主角']['金钱'], 10);
      assert.equal(settledPayloads.length, settledCountBeforeSwitch, 'stale Chat A must not emit floor_settled into Chat B');
      unsubSettled();
    } finally {
      if (releaseStaleRead) releaseStaleRead();
      env.dispose();
    }
  });

  it('skips dryRun, deduplicates repeated recovery timers, and honors the 150ms lastDeletedTs regenerate window', async () => {
    const chat = [
      { is_user: false, message: '开场白', swipe_id: 0, variables: [{ stat_data: createStandardInitialStat() }] },
      {
        is_user: false,
        message: "<UpdateVariable>_.add('主角.金钱', 30);</UpdateVariable>",
        swipe_id: 0,
        variables: [{}]
      },
      {
        is_user: false,
        message: "<UpdateVariable>_.add('主角.金钱', 20);</UpdateVariable>",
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
      assert.equal(env.chatMeta.variables.stat_data['主角']['金钱'], 100);

      // 1) dryRun=true must be skipped completely
      const prunedBeforeDry = pruned.length;
      env.emitTavernEvent(env.tavernEvents.GENERATION_STARTED, 'swipe', {}, true);
      await env.flushQueue();
      assert.equal(pruned.length, prunedBeforeDry);
      assert.equal(env.chatMeta.variables.stat_data['主角']['金钱'], 100);
      assert.equal([...env.activeTimerMeta.values()].filter((m) => m.ms === 450).length, 0);

      // 2) Repeated GENERATION_STARTED + GENERATION_STOPPED must not stack multiple 450ms timers
      for (let i = 0; i < 3; i++) {
        env.emitTavernEvent(env.tavernEvents.GENERATION_STARTED, 'swipe', {}, false);
        env.emitTavernEvent(env.tavernEvents.GENERATION_STOPPED);
      }
      assert.equal([...env.activeTimerMeta.values()].filter((m) => m.ms === 450).length, 1);
      // Wait for recovery to settle back to floor 2 (100)
      await sleep(520);
      await env.flushQueue();
      assert.equal(env.chatMeta.variables.stat_data['主角']['金钱'], 100);

      // 3) 150ms lastDeletedTs window: delete floor 2 then immediately fire regenerate -> keep_latest (floor 1 = 80, no double rollback)
      chat.pop();
      env.emitTavernEvent(env.tavernEvents.MESSAGE_DELETED);
      env.emitTavernEvent(env.tavernEvents.GENERATION_STARTED, 'regenerate', {}, false);
      await env.flushQueue();
      assert.equal(env.chatMeta.variables.stat_data['主角']['金钱'], 80);

      // Outside 150ms window: fire regenerate again with floor 1 still present -> rollback to floor 0 (50)
      await sleep(180);
      env.emitTavernEvent(env.tavernEvents.GENERATION_STARTED, 'regenerate', {}, false);
      await env.flushQueue();
      assert.equal(env.chatMeta.variables.stat_data['主角']['金钱'], 50);
      unsub();
    } finally {
      env.dispose();
    }
  });
});

describe('core.js RulePack registry & 6 rule toggles (M6-1)', () => {
  it('exposes read-only built-in d20_fantasy pack, rejects invalid/reserved ids, and returns isolated snapshots', () => {
    const env = createCoreSandbox();
    try {
      const active = env.core.getActiveRulePack();
      assert.equal(active.id, 'd20_fantasy');
      assert.equal(active.builtin, true);
      assert.equal(active.config.autoCalcAC, true);
      assert.equal(active.config.autoSyncPB, true);
      assert.equal(active.config.autoDefaultEquipFill, true);
      assert.equal(active.config.autoEnemyZeroPrune, true);
      assert.equal(active.config.autoProtagonistZeroDown, true);
      assert.equal(active.config.autoBaselineCollapse, true);
      assert.equal(active.config.autoRestFormula, true);
      assert.equal(active.config.defaultRoleTitle, '冒险者');
      assert.equal(active.strings.defaultRoleTitle, '冒险者');
      assert.equal(active.expCurve.length, 20);
      assert.equal(active.initTemplate['主角']['职业与等级'], '1级 冒险者(PB+2)');

      // Snapshot mutation must not corrupt internal registry
      active.config.autoLevelUp = false;
      active.expCurve.push({ lvl: 99, exp: 999999, pb: 9 });
      const fresh = env.core.getActiveRulePack();
      assert.equal(fresh.config.autoLevelUp, true);
      assert.equal(fresh.expCurve.length, 20);

      // Reject invalid IDs and built-in overwrite/unregister
      assert.equal(env.core.registerRulePack(null), false);
      assert.equal(env.core.registerRulePack({ id: '' }), false);
      assert.equal(env.core.registerRulePack({ id: 'bad id with spaces' }), false);
      assert.equal(env.core.registerRulePack({ id: '中文包' }), false);
      assert.equal(env.core.registerRulePack({ id: 'a'.repeat(65) }), false);
      assert.equal(env.core.registerRulePack({ id: 'd20_fantasy', label: 'hacked' }), false);
      assert.equal(env.core.unregisterRulePack('d20_fantasy'), false);
      assert.equal(env.core.unregisterRulePack('nonexistent'), false);
      assert.equal(env.core.setActiveRulePack('unknown_pack'), false);
      assert.equal(env.core.getActiveRulePack().id, 'd20_fantasy');

      // Register valid custom pack with hooks stored (reserved for next milestone)
      const dummyHook = () => {};
      assert.equal(
        env.core.registerRulePack({
          id: 'coc_1920',
          label: 'CoC 7e',
          version: '1.2.0',
          description: '克苏鲁呼唤规则包',
          config: { autoLevelUp: false, defaultRoleTitle: '调查员' },
          hooks: { onTurnEnd: dummyHook }
        }),
        true
      );
      const list = env.core.listRulePacks();
      assert.equal(list.length, 2);
      const coc = list.find((p) => p.id === 'coc_1920');
      assert.ok(coc);
      assert.equal(coc.builtin, false);
      assert.equal(coc.label, 'CoC 7e');
      assert.equal(coc.version, '1.2.0');
      assert.equal(coc.hooks.onTurnEnd, dummyHook);
    } finally {
      env.dispose();
    }
  });

  it('applies active rule pack config/expCurve/defaultRoleTitle without legacy prefs shadowing, honors registerExpCurve precedence, and falls back on unregister', async () => {
    // Legacy full-dump SIMPLE_MVU_V5_PREFS must NOT shadow custom rule pack config
    const legacyPrefs = {
      prefsVer: 80,
      autoCalcAC: true,
      autoLevelUp: true,
      autoDefaultEquipFill: true,
      defaultRoleTitle: '冒险者'
    };
    const initStat = createStandardInitialStat();
    initStat['主角']['职业与等级'] = '';
    const chat = [
      { is_user: false, message: '开场', swipe_id: 0, variables: [{ stat_data: initStat }] },
      {
        is_user: false,
        message: "<UpdateVariable>_.add('主角.经验值', 120); _.set('主角.当前武器', '无');</UpdateVariable>",
        swipe_id: 0,
        variables: [{}]
      }
    ];
    const env = createCoreSandbox({
      initialStorage: { SIMPLE_MVU_V5_PREFS: legacyPrefs },
      chat
    });
    const events = [];
    try {
      const unsub = env.core.on('rule_pack_changed', (p) => events.push(toPlain(p)));

      assert.equal(
        env.core.registerRulePack({
          id: 'cyber_punk',
          label: '赛博朋克',
          config: {
            autoLevelUp: true,
            autoDefaultEquipFill: true,
            defaultWeapon: '义体空手',
            defaultRoleTitle: '佣兵'
          },
          expCurve: [
            { lvl: 1, exp: 0, pb: 1 },
            { lvl: 2, exp: 100, pb: 2 }
          ]
        }),
        true
      );

      // Switch with persist: false must not overwrite stored activeRulePackId
      assert.equal(env.core.setActiveRulePack('cyber_punk', { persist: false }), true);
      const storedAfterNoPersist = JSON.parse(env.localStorage.getItem('SIMPLE_MVU_V5_PREFS'));
      assert.equal(storedAfterNoPersist.activeRulePackId, undefined);
      assert.equal(events.length, 1);
      assert.equal(events[0].prevId, 'd20_fantasy');
      assert.equal(events[0].packId, 'cyber_punk');
      assert.equal(events[0].pack.id, 'cyber_punk');

      // Process floor 1: exp 120 >= 100 triggers cyber_punk lvl 2, defaultRoleTitle='佣兵', defaultWeapon='义体空手'
      await env.core.processBatchFloor(1);
      await env.core.finalizeBatchSync();
      const s1 = toPlain(await env.core.getStat(1));
      assert.equal(s1['主角']['职业与等级'], '2级 佣兵(PB+2)');
      assert.equal(s1['主角']['当前武器'], '义体空手');

      // Explicit registerExpCurve takes precedence over rule pack expCurve
      assert.equal(
        env.core.registerExpCurve([
          { lvl: 1, exp: 0, pb: 2 },
          { lvl: 2, exp: 500, pb: 3 }
        ]),
        true
      );
      const vmOverride = toPlain(await env.core.getViewModel(0));
      assert.equal(vmOverride.nextExp, 500);
      // Clearing explicit curve restores active rule pack expCurve (100)
      assert.equal(env.core.registerExpCurve([]), true);
      const vmPackCurve = toPlain(await env.core.getViewModel(0));
      assert.equal(vmPackCurve.nextExp, 100);

      // Persist switch and verify unregistering active pack falls back to d20_fantasy + emits event
      assert.equal(env.core.setActiveRulePack('cyber_punk'), true);
      assert.equal(JSON.parse(env.localStorage.getItem('SIMPLE_MVU_V5_PREFS')).activeRulePackId, 'cyber_punk');

      assert.equal(env.core.unregisterRulePack('cyber_punk'), true);
      assert.equal(env.core.getActiveRulePack().id, 'd20_fantasy');
      assert.equal(JSON.parse(env.localStorage.getItem('SIMPLE_MVU_V5_PREFS')).activeRulePackId, 'd20_fantasy');
      const lastEv = events[events.length - 1];
      assert.equal(lastEv.prevId, 'cyber_punk');
      assert.equal(lastEv.packId, 'd20_fantasy');
      assert.equal(lastEv.pack.id, 'd20_fantasy');
      const vmFallback = toPlain(await env.core.getViewModel(0));
      assert.equal(vmFallback.nextExp, 300);

      unsub();
    } finally {
      env.dispose();
    }
  });

  it('silently falls back to d20_fantasy when persisted activeRulePackId is missing or unregistered', () => {
    const env = createCoreSandbox({
      initialStorage: {
        SIMPLE_MVU_V5_PREFS: { prefsVer: 80, activeRulePackId: 'missing_deleted_pack' }
      }
    });
    try {
      assert.equal(env.core.getActiveRulePack().id, 'd20_fantasy');
    } finally {
      env.dispose();
    }
  });

  it('precisely disables each of the 6 new managed rules when toggled to false via active rule pack', async () => {
    const baseStat = createStandardInitialStat();
    baseStat['主角']['理智值(底线)'] = 10;
    baseStat['主角']['最大理智值'] = 10;
    baseStat['主角']['生命值'] = 10;
    baseStat['主角']['精力或法力'] = 2;
    baseStat['主角']['当前武器'] = '短剑';
    baseStat['道具'] = { '短剑': 1 };
    baseStat['角色'] = { '艾琳娜': '友方 | HP:10/10 | 状态:正常' };
    baseStat['战斗'] = {
      '回合': 1,
      '敌方': { '哥布林': 'HP:10/10 | AC:12 | 状态:正常' },
      '友方': {
        '艾琳娜': 'HP:10/10 | AC:13 | 状态:正常',
        '魔偶': 'HP:8/8 | AC:11 | 状态:造物'
      }
    };
    baseStat['状态Buff'] = { '中毒': '每回合掉血(负面)' };

    const chat = [
      { is_user: false, message: '开场', swipe_id: 0, variables: [{ stat_data: baseStat }] },
      {
        is_user: false,
        message: `<UpdateVariable>
          _.set('主角.熟练加值', 5);
          _.sub('道具.短剑', 1);
          _.set('战斗.敌方.哥布林', 'HP:0/10 | AC:12 | 状态:重创');
          _.set('战斗.友方.艾琳娜', 'HP:0/10 | AC:13 | 状态:重创');
          _.set('战斗.友方.魔偶', 'HP:0/8 | AC:11 | 状态:造物');
          _.set('主角.生命值', 0);
          _.set('主角.理智值(底线)', 0);
          _.rest('long');
        </UpdateVariable>`,
        swipe_id: 0,
        variables: [{}]
      }
    ];

    const env = createCoreSandbox({ chat });
    try {
      assert.equal(
        env.core.registerRulePack({
          id: 'manual_sandbox',
          config: {
            autoSyncPB: false,
            autoDefaultEquipFill: false,
            autoEnemyZeroPrune: false,
            autoProtagonistZeroDown: false,
            autoBaselineCollapse: false,
            autoRestFormula: false
          }
        }),
        true
      );
      assert.equal(env.core.setActiveRulePack('manual_sandbox', { persist: false }), true);

      await env.core.processBatchFloor(1);
      await env.core.finalizeBatchSync();
      const s1 = toPlain(await env.core.getStat(1));

      // 1) autoSyncPB: false -> role string PB+2 NOT rewritten to PB+5
      assert.equal(s1['主角']['熟练加值'], 5);
      assert.equal(s1['主角']['职业与等级'], '1级 冒险者(PB+2)');

      // 2) autoDefaultEquipFill: false -> depleted weapon NOT backfilled to defaultWeapon
      assert.equal(s1['主角']['当前武器'], '短剑');

      // 3) autoEnemyZeroPrune: false -> 0HP enemy & construct retained, roster ally NOT stamped 倒地濒死
      assert.equal(s1['战斗']['敌方']['哥布林'], 'HP:0/10 | AC:12 | 状态:重创');
      assert.equal(s1['战斗']['友方']['魔偶'], 'HP:0/8 | AC:11 | 状态:造物');
      assert.equal(s1['战斗']['友方']['艾琳娜'], 'HP:0/10 | AC:13 | 状态:重创');

      // 4) autoProtagonistZeroDown: false -> no 重伤虚弱, combat stays open
      assert.equal(s1['主角']['生命值'], 0);
      assert.equal('重伤虚弱' in s1['状态Buff'], false);
      assert.ok(Object.keys(s1['战斗']).length > 0);

      // 5) autoBaselineCollapse: false -> no 理智值归零 Buff
      assert.equal(s1['主角']['理智值(底线)'], 0);
      assert.equal('理智值归零' in s1['状态Buff'], false);

      // 6) autoRestFormula: false -> _.rest('long') skipped safely (HP/MP not restored, debuff not cleared)
      assert.equal(s1['主角']['精力或法力'], 2);
      assert.equal(s1['状态Buff']['中毒'], '每回合掉血(负面)');

      // ViewModel with autoSyncPB=false: does not parse PB+N from role string when 熟练加值 absent
      const noPbStat = createStandardInitialStat();
      delete noPbStat['主角']['熟练加值'];
      noPbStat['主角']['职业与等级'] = '3级 调查员(PB+4)';
      chat[0].variables[0].stat_data = noPbStat;
      const vmNoPb = toPlain(await env.core.getViewModel(0));
      assert.equal(vmNoPb.pb, 0);
    } finally {
      env.dispose();
    }
  });
});


