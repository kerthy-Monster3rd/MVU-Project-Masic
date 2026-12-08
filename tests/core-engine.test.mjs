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

function createCoreSandbox({ initialStorage = {}, chat = [], chatMetadata = null, chatId = 'unit-test-chat' } = {}) {
  const activeTimers = new Set();
  const dispatchedEvents = [];
  const localStorage = createMemoryStorage(initialStorage);
  const chatMeta = chatMetadata || { variables: {} };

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
        return { chat, chatMetadata: chatMeta, chatId };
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
    const msg = chat[msgId];
    if (!msg) return [];
    return [{ role: msg.is_user ? 'user' : 'assistant', message: msg.message || '' }];
  };

  const getVariables = async ({ type, message_id } = {}) => {
    if (type === 'chat') return chatMeta.variables || {};
    if (type === 'message') {
      const msg = chat[message_id];
      if (!msg) return {};
      const swipeIdx = typeof msg.swipe_id === 'number' ? msg.swipe_id : 0;
      return (Array.isArray(msg.variables) && msg.variables[swipeIdx]) || {};
    }
    return {};
  };

  const replaceVariables = async (nextVars, { type, message_id } = {}) => {
    if (type === 'chat') {
      chatMeta.variables = nextVars;
      return;
    }
    if (type === 'message') {
      const msg = chat[message_id];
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

  const dispose = () => {
    if (typeof hostWin.__SIMPLE_MVU_V5_CLEANUP__ === 'function') {
      hostWin.__SIMPLE_MVU_V5_CLEANUP__(true);
    }
    for (const handle of activeTimers) {
      clearTimeout(handle);
    }
    activeTimers.clear();
  };

  return {
    core: hostWin.__MVU_CORE__,
    hostWin,
    localStorage,
    chat,
    chatMeta,
    dispatchedEvents,
    activeTimers,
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
