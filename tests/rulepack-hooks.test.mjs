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

function createStandardD20InitialStat() {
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
    '角色': {}
  };
}

function createCocInitialStat() {
  return {
    '环境': {
      '时间': '1926年10月14日 21:00',
      '地点': '阿卡姆旧图书馆',
      '当前目标': '追查失踪教授的笔记',
      '地点简记': '雨夜微光中的古籍阅览室'
    },
    '主角': {
      '姓名': '林默',
      '职业与等级': '1级 调查员',
      '生命值': 12,
      '最大生命值': 12,
      '精力或法力': 10,
      '最大精力或法力': 10,
      '理智(底线)': 10,
      '最大理智': 10,
      '护甲等级AC': 0,
      '异常DC': 10,
      '金钱': 100,
      '经验值': 0
    },
    '属性': {
      '敏捷': 60,
      '意志': 55,
      '教育': 70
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

function createCoreSandbox({
  initialStorage = {},
  chat = [],
  chatMetadata = null,
  chatId = 'rulepack-test-chat',
  worldbooks = null,
  chatWorldbookName = ''
} = {}) {
  const activeTimers = new Set();
  const dispatchedEvents = [];
  const consoleWarns = [];
  const localStorage = createMemoryStorage(initialStorage);
  const session = {
    chat,
    chatMeta: chatMetadata || { variables: {} },
    chatId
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

  const getChatWorldbookName = async () => chatWorldbookName || '';
  const getWorldbook = async (name) => {
    if (worldbooks && Object.prototype.hasOwnProperty.call(worldbooks, name)) {
      return worldbooks[name];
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
    localStorage,
    consoleWarns,
    dispatchedEvents,
    get chat() {
      return session.chat;
    },
    dispose
  };
}

function buildCocRulePack(tracker = null) {
  return {
    id: 'coc_investigator',
    label: 'CoC 现代调查员规则包',
    version: '1.0.0',
    description: '非奇幻现代克苏鲁调查规则包',
    config: {
      defaultRoleTitle: '调查员',
      autoSyncPB: false,
      autoDefaultEquipFill: false,
      autoEnemyZeroPrune: false,
      autoCalcAC: true,
      autoCalcDC: true,
      autoLevelUp: true,
      autoBaselineCollapse: true,
      autoRestFormula: true
    },
    expCurve: [
      { lvl: 1, exp: 0, pb: 0 },
      { lvl: 2, exp: 50, pb: 1 },
      { lvl: 3, exp: 120, pb: 2 }
    ],
    hooks: {
      computeAC(ctx) {
        if (tracker) tracker.calls.push('computeAC');
        const dex = Number(ctx.attrs?.['敏捷']) || 50;
        const vestBonus = ctx.stat?.['道具']?.['防弹衣'] ? 3 : 0;
        return Math.floor(dex / 20) + vestBonus;
      },
      computeDC(ctx) {
        if (tracker) tracker.calls.push('computeDC');
        const pow = Number(ctx.attrs?.['意志']) || 50;
        const edu = Number(ctx.attrs?.['教育']) || 50;
        return Math.floor((pow + edu) / 10);
      },
      onLevelUp(ctx) {
        if (tracker) tracker.calls.push(`onLevelUp:${ctx.fromLvl}->${ctx.toLvl}`);
        const title = ctx.config.defaultRoleTitle || '调查员';
        ctx.protagonist['职业与等级'] = `${ctx.toLvl}级 ${title}(资历+${ctx.targetRow.pb})`;
        ctx.protagonist['最大理智'] = (Number(ctx.protagonist['最大理智']) || 10) + 2 * ctx.gained;
        if (!ctx.isDownedThisTurn) {
          ctx.protagonist['理智(底线)'] = ctx.protagonist['最大理智'];
        }
        if (ctx.stat['道具']) {
          ctx.stat['道具']['线索档案'] = (Number(ctx.stat['道具']['线索档案']) || 0) + ctx.gained;
        }
        if (ctx.outMeta) {
          ctx.outMeta.levelUp = {
            fromLvl: ctx.fromLvl,
            toLvl: ctx.toLvl,
            pb: ctx.targetRow.pb,
            hpGain: 0,
            mpGain: 0,
            grantedItems: [{ name: '线索档案', delta: ctx.gained }]
          };
        }
        return true;
      },
      applyRest(ctx) {
        if (tracker) tracker.calls.push(`applyRest:${ctx.mode}`);
        if (String(ctx.mode).toLowerCase() === 'long' || ctx.mode === '长休') {
          ctx.protagonist['生命值'] = ctx.protagonist['最大生命值'];
          ctx.protagonist['理智(底线)'] = Math.min(
            ctx.protagonist['最大理智'],
            (Number(ctx.protagonist['理智(底线)']) || 0) + 5
          );
          if (ctx.stat['状态Buff']) delete ctx.stat['状态Buff']['临时疯狂'];
          return { mode: 'long', customCoc: true, sanGain: 5 };
        }
        ctx.protagonist['生命值'] = Math.min(
          ctx.protagonist['最大生命值'],
          (Number(ctx.protagonist['生命值']) || 0) + 3
        );
        ctx.protagonist['理智(底线)'] = Math.min(
          ctx.protagonist['最大理智'],
          (Number(ctx.protagonist['理智(底线)']) || 0) + 2
        );
        return { mode: 'short', customCoc: true, hpHeal: 3, sanGain: 2 };
      },
      onBaselineCollapse(ctx) {
        if (tracker) tracker.calls.push(`onBaselineCollapse:${ctx.meter.displayName}:${ctx.isCrashed}`);
        const key = '不定性疯狂';
        if (ctx.isCrashed) {
          if (ctx.stat['状态Buff']) {
            ctx.stat['状态Buff'][key] = '理智崩溃·不定性疯狂(负面)';
          }
          return true;
        }
        if (ctx.stat['状态Buff'] && key in ctx.stat['状态Buff']) {
          delete ctx.stat['状态Buff'][key];
        }
        return true;
      },
      onSanitize(stat, ctx) {
        if (tracker) tracker.calls.push('pack:onSanitize');
        if (stat['环境']) {
          stat['环境']['调查标记'] = `CoC:${ctx.config.defaultRoleTitle || '调查员'}`;
        }
      },
      // 非白名单键与非函数应被 normalizeRulePackHooks 过滤
      unknownHook() {
        if (tracker) tracker.calls.push('SHOULD_NOT_RUN');
      }
    }
  };
}

describe('M6-2 RulePack hooks end-to-end & whitelist filtering', () => {
  it('filters hooks by whitelist and runs full non-fantasy CoC multi-floor lifecycle then falls back cleanly to D20', async () => {
    const tracker = { calls: [] };
    const cocInit = createCocInitialStat();
    const chat = [
      { is_user: false, message: '序幕：雨夜阿卡姆', swipe_id: 0, variables: [{ stat_data: structuredClone(cocInit) }] },
      {
        is_user: false,
        message: [
          '线索推进与防具拾取',
          '<UpdateVariable>',
          "_.set('道具.防弹衣', 1);",
          "_.add('主角.经验值', 55);",
          "_.set('主角.理智(底线)', 0);",
          '</UpdateVariable>'
        ].join('\n'),
        swipe_id: 0,
        variables: []
      },
      {
        is_user: false,
        message: [
          '休整恢复理智与生命',
          '<UpdateVariable>',
          "_.dmg(4);",
          "_.rest('short');",
          '</UpdateVariable>'
        ].join('\n'),
        swipe_id: 0,
        variables: []
      }
    ];

    const env = createCoreSandbox({ chat });
    const packEvents = [];
    try {
      env.core.on('rule_pack_changed', (ev) => packEvents.push(toPlain(ev)));

      const packDef = buildCocRulePack(tracker);
      packDef.hooks.notAFunction = 'bad';
      assert.equal(env.core.registerRulePack(packDef), true);

      const snapshot = env.core.listRulePacks().find((p) => p.id === 'coc_investigator');
      assert.ok(snapshot);
      assert.equal('notAFunction' in snapshot.hooks, false);
      for (const hk of ['applyRest', 'computeAC', 'computeDC', 'onBaselineCollapse', 'onLevelUp', 'onSanitize']) {
        assert.equal(typeof snapshot.hooks[hk], 'function');
      }

      assert.equal(env.core.setActiveRulePack('coc_investigator'), true);
      assert.equal(env.core.getActiveRulePack().id, 'coc_investigator');
      assert.equal(packEvents.length, 1);
      assert.equal(packEvents[0].prevId, 'd20_fantasy');
      assert.equal(packEvents[0].packId, 'coc_investigator');

      // Floor 1: AC (无当前防具仍由 computeAC 算出 3+3=6)、DC (floor((55+70)/10)=12)、
      // 理智归零触发 onBaselineCollapse (挂不定性疯狂且 isDownedThisTurn=true，升级时不回满理智)、
      // 升级触发 onLevelUp (55 >= 50 -> 2级 调查员(资历+1), 最大理智+2=12, 线索档案+1)、
      // onSanitize 写入 环境.调查标记
      await env.core.processBatchFloor(1);
      const stat1 = toPlain(await env.core.getStat(1));
      assert.equal(stat1['主角']['护甲等级AC'], 6);
      assert.equal(stat1['主角']['异常DC'], 12);
      assert.equal(stat1['主角']['职业与等级'], '2级 调查员(资历+1)');
      assert.equal(stat1['主角']['最大理智'], 12);
      assert.equal(stat1['主角']['理智(底线)'], 0, 'isDownedThisTurn 应保持为 true，升级不回满理智');
      assert.equal(stat1['道具']['线索档案'], 1);
      assert.equal(stat1['状态Buff']['不定性疯狂'], '理智崩溃·不定性疯狂(负面)');
      assert.equal('理智归零' in stat1['状态Buff'], false);
      assert.equal(stat1['环境']['调查标记'], 'CoC:调查员');

      // Floor 2: 受伤 -4 (12->8) 后短休 -> applyRest 接管 (+3 HP -> 11, +2 理智 -> 2)
      // 理智回升 > 0 -> onBaselineCollapse 解除 不定性疯狂
      await env.core.processBatchFloor(2);
      const stat2 = toPlain(await env.core.getStat(2));
      assert.equal(stat2['主角']['生命值'], 11);
      assert.equal(stat2['主角']['理智(底线)'], 2);
      assert.equal('不定性疯狂' in stat2['状态Buff'], false);
      assert.equal(tracker.calls.includes('SHOULD_NOT_RUN'), false);

      // 卸载当前激活包应自动回退 d20_fantasy 并触发 rule_pack_changed
      assert.equal(env.core.unregisterRulePack('coc_investigator'), true);
      assert.equal(env.core.getActiveRulePack().id, 'd20_fantasy');
      assert.equal(packEvents.length, 2);
      assert.equal(packEvents[1].prevId, 'coc_investigator');
      assert.equal(packEvents[1].packId, 'd20_fantasy');
    } finally {
      env.dispose();
    }
  });

  it('produces identical D20 replay results after switching back from a custom RulePack to d20_fantasy', async () => {
    const scriptMsg1 = [
      '战斗与升级',
      '<UpdateVariable>',
      "_.set('主角.当前防具', '链甲衫(AC13+敏调上限2)');",
      "_.add('主角.经验值', 320);",
      "_.dmg(6);",
      "_.rest('short', 4);",
      '</UpdateVariable>'
    ].join('\n');
    const scriptMsg2 = [
      '底线崩溃测试',
      '<UpdateVariable>',
      "_.set('主角.理智(底线)', 0);",
      '</UpdateVariable>'
    ].join('\n');

    const makeChat = () => [
      { is_user: false, message: '开场', swipe_id: 0, variables: [{ stat_data: createStandardD20InitialStat() }] },
      { is_user: false, message: scriptMsg1, swipe_id: 0, variables: [] },
      { is_user: false, message: scriptMsg2, swipe_id: 0, variables: [] }
    ];

    const baselineEnv = createCoreSandbox({ chat: makeChat(), chatId: 'd20-baseline' });
    const switchedEnv = createCoreSandbox({ chat: makeChat(), chatId: 'd20-switched' });
    try {
      // switchedEnv 先注册并激活 CoC，再切回 d20_fantasy
      switchedEnv.core.registerRulePack(buildCocRulePack());
      switchedEnv.core.setActiveRulePack('coc_investigator');
      switchedEnv.core.setActiveRulePack('d20_fantasy');

      await baselineEnv.core.processBatchFloor(1);
      await baselineEnv.core.processBatchFloor(2);
      await switchedEnv.core.processBatchFloor(1);
      await switchedEnv.core.processBatchFloor(2);

      assert.deepEqual(toPlain(await switchedEnv.core.getStat(1)), toPlain(await baselineEnv.core.getStat(1)));
      assert.deepEqual(toPlain(await switchedEnv.core.getStat(2)), toPlain(await baselineEnv.core.getStat(2)));
    } finally {
      baselineEnv.dispose();
      switchedEnv.dispose();
    }
  });
});

describe('M6-2 compatibility & precedence with existing 8 register* hooks', () => {
  it('preserves all 8 register* APIs and enforces precedence rules', async () => {
    const order = [];
    const cocInit = createCocInitialStat();
    const chat = [
      { is_user: false, message: '序幕', swipe_id: 0, variables: [{ stat_data: structuredClone(cocInit) }] },
      {
        is_user: false,
        message: [
          '第一轮：自定义指令 + 经验达 30（由 registerExpCurve 提前升 2 级）+ registerLevelUpHandler 优先接管',
          '<UpdateVariable>',
          "_.clue('旧报纸');",
          "_.add('主角.经验值', 30);",
          '</UpdateVariable>'
        ].join('\n'),
        swipe_id: 0,
        variables: []
      },
      {
        is_user: false,
        message: [
          '第二轮：撤销 registerLevelUpHandler 与 registerExpCurve，经验达 120 应由 pack.expCurve 与 pack.hooks.onLevelUp 接管',
          '<UpdateVariable>',
          "_.add('主角.经验值', 90);",
          '</UpdateVariable>'
        ].join('\n'),
        swipe_id: 0,
        variables: []
      }
    ];

    const env = createCoreSandbox({ chat });
    try {
      // 1-4: 验证其余 register* 接口可用且返回反注册函数
      const unregBackup = env.core.registerBackupKey('TEST_CUSTOM_BACKUP_V1', { label: '测试备份' });
      const unregAction = env.core.registerTerminalAction('test_act', '测试动作', () => 'ok');
      const unregRoster = env.core.registerRosterProvider({
        getRosterNames: () => ['NPC甲'],
        saveChar: () => ({ ok: true })
      });
      const unregTpl = env.core.registerInitTemplate('coc_tpl', 'CoC 模板', cocInit);
      assert.equal(typeof unregBackup, 'function');
      assert.equal(typeof unregAction, 'function');
      assert.equal(typeof unregRoster, 'function');
      assert.equal(typeof unregTpl, 'function');
      assert.deepEqual(toPlain(env.core.getRosterNames()), ['NPC甲']);

      // 5: registerCommand 共存
      const unregCmd = env.core.registerCommand('clue', ({ stat }, clueName) => {
        order.push(`cmd:clue:${clueName}`);
        stat['道具'][`线索:${clueName}`] = 1;
      });
      assert.ok(env.core.getAllowedMethods().includes('clue'));

      // 注册并激活 CoC 规则包
      const pack = buildCocRulePack({ calls: order });
      env.core.registerRulePack(pack);
      env.core.setActiveRulePack('coc_investigator');

      // 6: registerSanitizer 必须晚于 pack.hooks.onSanitize 执行
      const unregSan = env.core.registerSanitizer('ext_san', (stat) => {
        order.push('custom:sanitizer');
        stat['环境']['二次清洗'] = stat['环境']['调查标记'] + '|done';
      });

      // 7: registerExpCurve 必须优于 pack.expCurve (pack 2级需50，这里改为30)
      assert.equal(env.core.registerExpCurve([
        { lvl: 1, exp: 0, pb: 0 },
        { lvl: 2, exp: 30, pb: 1 }
      ]), true);

      // 8: registerLevelUpHandler 必须优于 pack.hooks.onLevelUp
      const unregLv = env.core.registerLevelUpHandler((ctx) => {
        order.push(`custom:levelUp:${ctx.fromLvl}->${ctx.toLvl}`);
        ctx.protagonist['职业与等级'] = `${ctx.toLvl}级 自定义接管`;
        return true;
      });

      await env.core.processBatchFloor(1);
      const stat1 = toPlain(await env.core.getStat(1));
      assert.equal(stat1['道具']['线索:旧报纸'], 1);
      assert.equal(stat1['主角']['职业与等级'], '2级 自定义接管');
      assert.equal(stat1['环境']['二次清洗'], 'CoC:调查员|done');

      const packSanIdx = order.indexOf('pack:onSanitize');
      const customSanIdx = order.indexOf('custom:sanitizer');
      assert.ok(packSanIdx >= 0 && customSanIdx > packSanIdx, 'pack.hooks.onSanitize 必须早于 registerSanitizer 执行');
      assert.ok(order.includes('custom:levelUp:1->2'));
      assert.equal(order.some((x) => x.startsWith('onLevelUp:')), false, 'registerLevelUpHandler 接管后不应调用 pack.hooks.onLevelUp');

      // 撤销自定义升级与自定义经验曲线，回落到 pack.expCurve & pack.hooks.onLevelUp
      unregLv();
      env.core.registerExpCurve([]);
      await env.core.processBatchFloor(2);
      const stat2 = toPlain(await env.core.getStat(2));
      assert.equal(stat2['主角']['职业与等级'], '3级 调查员(资历+2)');
      assert.ok(order.includes('onLevelUp:2->3'));

      unregCmd();
      unregSan();
      unregBackup();
      unregAction();
      unregRoster();
      unregTpl();
    } finally {
      env.dispose();
    }
  });
});

describe('M6-2 throwing hooks safe fallback to built-in D20 logic', () => {
  it('catches errors from all 6 hooks, logs warnings, and falls back to built-in D20 behavior', async () => {
    const initStat = createStandardD20InitialStat();
    const chat = [
      { is_user: false, message: '开场', swipe_id: 0, variables: [{ stat_data: structuredClone(initStat) }] },
      {
        is_user: false,
        message: [
          '全钩子抛错回退测试',
          '<UpdateVariable>',
          "_.set('主角.当前防具', '链甲衫(AC13+敏调上限2)');",
          "_.add('主角.经验值', 320);",
          "_.dmg(6);",
          "_.rest('short', 4);",
          "_.set('主角.理智(底线)', 0);",
          '</UpdateVariable>'
        ].join('\n'),
        swipe_id: 0,
        variables: []
      }
    ];

    const brokenEnv = createCoreSandbox({ chat: structuredClone(chat), chatId: 'broken-pack-chat' });
    const d20Env = createCoreSandbox({ chat: structuredClone(chat), chatId: 'd20-ref-chat' });
    try {
      brokenEnv.core.registerRulePack({
        id: 'broken_pack',
        label: '故障规则包',
        hooks: {
          computeAC() { throw new Error('boom AC'); },
          computeDC() { throw new Error('boom DC'); },
          onLevelUp() { throw new Error('boom LevelUp'); },
          applyRest() { throw new Error('boom Rest'); },
          onBaselineCollapse() { throw new Error('boom Baseline'); },
          onSanitize() { throw new Error('boom Sanitize'); }
        }
      });
      brokenEnv.core.setActiveRulePack('broken_pack');

      await brokenEnv.core.processBatchFloor(1);
      await d20Env.core.processBatchFloor(1);

      const brokenStat = toPlain(await brokenEnv.core.getStat(1));
      const d20Stat = toPlain(await d20Env.core.getStat(1));

      assert.deepEqual(brokenStat, d20Stat, '全部钩子抛错后应完整回退为内置 D20 结果');
      const warnJoined = brokenEnv.consoleWarns.join('\n');
      for (const hookName of ['computeAC', 'computeDC', 'onLevelUp', 'applyRest', 'onBaselineCollapse', 'onSanitize']) {
        assert.ok(warnJoined.includes(hookName), `应输出 ${hookName} 异常告警`);
      }
    } finally {
      brokenEnv.dispose();
      d20Env.dispose();
    }
  });
});

describe('M6-2 importSuiteConfig rule pack recompute & chat override preservation', () => {
  it('recomputes activeRulePack, userRuleOverrides, expCurve, emits rule_pack_changed, falls back unknown pack, and preserves [InitVar] chat lock', async () => {
    const initStat = createCocInitialStat();
    const wbInitVar = {
      ...structuredClone(initStat),
      __mvu_config: {
        autoCalcAC: false
      }
    };
    const worldbooks = {
      'TestBook': [
        { name: '[InitVar]', enabled: true, content: JSON.stringify(wbInitVar) }
      ]
    };

    const chat = [
      { is_user: false, message: '开场', swipe_id: 0, variables: [{}] },
      {
        is_user: false,
        message: [
          '导入后结算验证：经验 55 应按 coc_investigator 升级，defaultRoleTitle 被 userRuleOverrides 覆写，autoCalcAC 被单聊锁定为 false',
          '<UpdateVariable>',
          "_.set('道具.防弹衣', 1);",
          "_.add('主角.经验值', 55);",
          '</UpdateVariable>'
        ].join('\n'),
        swipe_id: 0,
        variables: []
      },
      {
        is_user: false,
        message: [
          '导入未注册包回退 d20_fantasy 后验证：经验再 +10（共 65）在 D20 下不升级，单聊 autoCalcAC 仍锁定 false',
          '<UpdateVariable>',
          "_.add('主角.经验值', 10);",
          '</UpdateVariable>'
        ].join('\n'),
        swipe_id: 0,
        variables: []
      }
    ];

    const env = createCoreSandbox({
      chat,
      worldbooks,
      chatWorldbookName: 'TestBook'
    });
    const packEvents = [];
    try {
      env.core.on('rule_pack_changed', (ev) => packEvents.push(toPlain(ev)));

      // 先处理第 0 楼触发世界书 [InitVar] 读取，建立单聊 __mvu_config 锁定 (autoCalcAC: false)
      await env.core.processBatchFloor(0);
      env.core.registerRulePack(buildCocRulePack());
      assert.equal(env.core.getActiveRulePack().id, 'd20_fantasy');

      // 导入包含 activeRulePackId: coc_investigator 与 userRuleOverrides 的套件配置备份
      const bundle1 = {
        schema: 'MVU_SUITE_CONFIG_V1',
        storage: {
          SIMPLE_MVU_V5_PREFS: {
            prefsVer: 80,
            activeRulePackId: 'coc_investigator',
            autoCalcAC: true,
            userRuleOverrides: {
              defaultRoleTitle: '私家侦探',
              autoCalcAC: true
            }
          }
        }
      };
      const res1 = env.core.importSuiteConfig(JSON.stringify(bundle1));
      assert.equal(res1.ok, true);
      assert.equal(env.core.getActiveRulePack().id, 'coc_investigator');
      assert.equal(packEvents.length, 1);
      assert.equal(packEvents[0].prevId, 'd20_fantasy');
      assert.equal(packEvents[0].packId, 'coc_investigator');

      await env.core.processBatchFloor(1);
      const stat1 = toPlain(await env.core.getStat(1));
      // 1) 经验曲线已按 coc_investigator 重算 (55 >= 50 -> 2级)，且 userRuleOverrides.defaultRoleTitle='私家侦探' 生效
      assert.equal(stat1['主角']['职业与等级'], '2级 私家侦探(资历+1)');
      // 2) 单聊 [InitVar] 锁定的 autoCalcAC: false 未被导入覆写破坏，AC 保持初始 0 而非 computeAC 算出的 6
      assert.equal(stat1['主角']['护甲等级AC'], 0, '单聊 [InitVar] 锁定的 autoCalcAC:false 应保持生效');

      // 导入指向未注册规则包的备份 -> 静默回退 d20_fantasy 并触发 rule_pack_changed
      const bundle2 = {
        schema: 'MVU_SUITE_CONFIG_V1',
        storage: {
          SIMPLE_MVU_V5_PREFS: {
            prefsVer: 80,
            activeRulePackId: 'nonexistent_future_pack',
            autoCalcAC: true
          }
        }
      };
      const res2 = env.core.importSuiteConfig(JSON.stringify(bundle2));
      assert.equal(res2.ok, true);
      assert.equal(env.core.getActiveRulePack().id, 'd20_fantasy');
      assert.equal(packEvents.length, 2);
      assert.equal(packEvents[1].prevId, 'coc_investigator');
      assert.equal(packEvents[1].packId, 'd20_fantasy');

      await env.core.processBatchFloor(2);
      const stat2 = toPlain(await env.core.getStat(2));
      // 回退 d20_fantasy 后不再走 CoC 钩子，且单聊 autoCalcAC:false 锁依然保持
      assert.equal(stat2['主角']['护甲等级AC'], 0);
      assert.equal(stat2['主角']['职业与等级'], '2级 私家侦探(资历+1)');
    } finally {
      env.dispose();
    }
  });
});
