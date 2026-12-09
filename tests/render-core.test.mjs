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
const toPlain = (v) => structuredClone(v);

function matchesSelector(el, sel) {
  const s = sel.trim();
  if (!s || !el || el.nodeType !== 1) return false;
  if (s.includes(',')) return s.split(',').some(p => matchesSelector(el, p));
  if (s.includes(' ')) {
    const parts = s.split(/\s+/).filter(Boolean);
    if (!matchesSelector(el, parts[parts.length - 1])) return false;
    let cur = el.parentNode;
    for (let i = parts.length - 2; i >= 0; i--) {
      while (cur && !matchesSelector(cur, parts[i])) cur = cur.parentNode;
      if (!cur) return false;
      cur = cur.parentNode;
    }
    return true;
  }
  for (const nm of s.matchAll(/:not\(([^)]+)\)/g)) {
    if (matchesSelector(el, nm[1])) return false;
  }
  let rest = s.replace(/:not\([^)]+\)/g, '');
  for (const am of rest.matchAll(/\[([^=\]]+)(?:=["']?([^"'\]]*)["']?)?\]/g)) {
    const val = el.getAttribute(am[1]);
    if (am[2] === undefined ? val === null : val !== am[2]) return false;
  }
  rest = rest.replace(/\[[^\]]+\]/g, '');
  const idM = rest.match(/#([A-Za-z0-9_-]+)/);
  if (idM && el.id !== idM[1]) return false;
  rest = rest.replace(/#[A-Za-z0-9_-]+/g, '');
  for (const cm of rest.matchAll(/\.([A-Za-z0-9_-]+)/g)) {
    if (!el.classList.contains(cm[1])) return false;
  }
  rest = rest.replace(/\.[A-Za-z0-9_-]+/g, '');
  return !rest || el.tagName === rest.toUpperCase();
}

function createMockElement(tagName, ownerDoc) {
  const attrs = new Map();
  const children = [];
  const classes = new Set();
  const styleProps = new Map();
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
    nodeType: 1, id: '', textContent: '', innerHTML: '', value: '', type: '', title: '', disabled: false,
    dataset: {}, parentNode: null, parentElement: null, shadowRoot: null, host: null,
    isConnected: false, offsetWidth: 64, offsetHeight: 32, children, childNodes: children,
    get firstChild() { return children[0] || null; },
    get nextElementSibling() {
      const sibs = el.parentNode?.children;
      const idx = Array.isArray(sibs) ? sibs.indexOf(el) : -1;
      return idx >= 0 ? (sibs[idx + 1] || null) : null;
    },
    get className() { return [...classes].join(' '); },
    set className(v) { classes.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach(c => classes.add(c)); },
    style: { cssText: '', display: '', setProperty: (k, v) => styleProps.set(k, v), getPropertyValue: k => styleProps.get(k) || '' },
    classList: {
      add: (...cs) => cs.forEach(c => classes.add(c)),
      remove: (...cs) => cs.forEach(c => classes.delete(c)),
      toggle: (c, f) => { if (f === undefined) classes.has(c) ? classes.delete(c) : classes.add(c); else f ? classes.add(c) : classes.delete(c); },
      contains: c => classes.has(c)
    },
    setAttribute(k, v) { attrs.set(k, String(v)); if (k === 'id') el.id = String(v); if (k === 'class') el.className = String(v); },
    getAttribute: k => (attrs.has(k) ? attrs.get(k) : null),
    appendChild: child => attach(child),
    insertBefore: (child, ref) => attach(child, ref ? children.indexOf(ref) : -1),
    insertAdjacentElement(pos, node) {
      if (pos === 'afterend' && el.parentNode && Array.isArray(el.parentNode.children)) {
        const idx = el.parentNode.children.indexOf(el);
        node.parentNode = el.parentNode; node.parentElement = el.parentNode; node.isConnected = true;
        el.parentNode.children.splice(idx + 1, 0, node);
        if (node.id) ownerDoc._byId.set(node.id, node);
      }
      return node;
    },
    append: (...nodes) => nodes.forEach(n => { if (n && typeof n === 'object') attach(n); }),
    replaceChildren: (...nodes) => { children.length = 0; el.append(...nodes); },
    remove() {
      if (el.id && ownerDoc._byId.get(el.id) === el) ownerDoc._byId.delete(el.id);
      const sibs = el.parentNode?.children;
      if (Array.isArray(sibs)) { const idx = sibs.indexOf(el); if (idx >= 0) sibs.splice(idx, 1); }
      el.parentNode = null; el.parentElement = null; el.isConnected = false;
    },
    attachShadow() { const sr = createMockElement('shadow-root', ownerDoc); sr.host = el; el.shadowRoot = sr; return sr; },
    addEventListener() {}, removeEventListener() {}, normalize() {},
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
    },
    getBoundingClientRect: () => ({ left: 0, top: 0, right: 64, bottom: 32, width: 64, height: 32 })
  };
  return el;
}

function createRenderEnv({ storage = new Map(), chat = [] } = {}) {
  let nextTimerId = 1;
  const timers = new Map();
  const fakeSetTimeout = (fn) => { const id = nextTimerId++; timers.set(id, fn); return id; };
  const fakeClearTimeout = (id) => { timers.delete(id); };

  const hostDoc = {
    readyState: 'complete', _byId: new Map(),
    createElement: tag => createMockElement(tag, hostDoc),
    createTextNode: txt => ({ nodeType: 3, textContent: String(txt) }),
    getElementById: id => hostDoc._byId.get(id) || null,
    querySelector: sel => hostDoc.body.querySelector(sel),
    querySelectorAll: sel => hostDoc.body.querySelectorAll(sel),
    addEventListener() {}, removeEventListener() {}
  };
  hostDoc.documentElement = createMockElement('html', hostDoc);
  hostDoc.head = createMockElement('head', hostDoc);
  hostDoc.body = createMockElement('body', hostDoc);
  const chatEl = createMockElement('div', hostDoc);
  chatEl.id = 'chat';
  hostDoc.body.appendChild(chatEl);

  class MockMutationObserver { observe() {} disconnect() {} }
  class MockCustomEvent { constructor(type, init = {}) { this.type = type; this.detail = init.detail; } }

  const hostWin = {
    document: hostDoc, innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1,
    CustomEvent: MockCustomEvent, MutationObserver: MockMutationObserver,
    SillyTavern: { getContext: () => ({ chat }) },
    localStorage: {
      getItem: k => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => { storage.set(String(k), String(v)); },
      removeItem: k => { storage.delete(String(k)); }
    },
    addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true,
    requestAnimationFrame: fakeSetTimeout, cancelAnimationFrame: fakeClearTimeout
  };
  hostWin.window = hostWin; hostWin.top = hostWin; hostWin.parent = hostWin;

  const sandbox = {
    window: hostWin, document: hostDoc, CustomEvent: MockCustomEvent, MutationObserver: MockMutationObserver,
    setTimeout: fakeSetTimeout, clearTimeout: fakeClearTimeout,
    setInterval: fakeSetTimeout, clearInterval: fakeClearTimeout, console
  };
  vm.createContext(sandbox);
  vm.runInContext(RENDER_SCRIPT_SRC, sandbox, { filename: RENDER_SCRIPT_PATH });

  return {
    api: hostWin.__MVU_RENDER__, hostWin, hostDoc, chatEl, storage,
    flushTimers(maxSteps = 20) {
      let steps = 0;
      while (timers.size > 0 && steps < maxSteps) {
        const batch = [...timers.entries()];
        timers.clear();
        for (const [, fn] of batch) fn();
        steps++;
      }
    },
    cleanup() {
      if (typeof hostWin.__MVU_RENDER_CLEANUP__ === 'function') hostWin.__MVU_RENDER_CLEANUP__();
      timers.clear();
    }
  };
}

function appendAiMessage(env, floorId, slots = [], timeBarText = '') {
  const mes = env.hostDoc.createElement('div');
  mes.className = 'mes';
  mes.setAttribute('mesid', String(floorId));
  mes.setAttribute('is_user', 'false');
  const mesText = env.hostDoc.createElement('div');
  mesText.className = 'mes_text';
  if (timeBarText) {
    const tBar = env.hostDoc.createElement('div');
    tBar.className = 'dramatron-time-bar';
    tBar.textContent = timeBarText;
    mesText.appendChild(tBar);
  }
  for (const s of slots) {
    const slotEl = env.hostDoc.createElement('div');
    slotEl.className = `mvu-slot ${s.slotClass}`;
    slotEl.textContent = s.raw;
    mesText.appendChild(slotEl);
  }
  mes.appendChild(mesText);
  env.chatEl.appendChild(mes);
  return mes;
}

describe('render core: buildTheaterScene', () => {
  it('builds combat scene with multi-ally/multi-foe cap, swarm flags, intent/outcome and propStyle', () => {
    const env = createRenderEnv();
    try {
      const parsed = {
        round: '第2回合',
        statuses: [
          { side: 'ally', name: '林恩', actorName: '林恩', hp: 75, maxHp: 100, tag: '' },
          { side: 'ally', name: '机甲无人机', actorName: '机甲无人机', hp: 40, maxHp: 80, tag: '' },
          { side: 'ally', name: '召唤蜂群', actorName: '召唤蜂群', hp: 20, maxHp: 40, tag: '集群' },
          { side: 'ally', name: '被截断第四友军', actorName: '被截断第四友军', hp: 10, maxHp: 10, tag: '' },
          { side: 'foe', name: '暗影领主', actorName: '暗影领主', hp: 120, maxHp: 200, tag: '首领' },
          { side: 'foe', name: '丧尸群', actorName: '丧尸群', hp: 30, maxHp: 100, tag: '围攻' },
          { side: 'foe', name: '重甲骑士', actorName: '重甲骑士', hp: 50, maxHp: 100, tag: '' },
          { side: 'foe', name: '超限敌兵', actorName: '超限敌兵', hp: 10, maxHp: 10, tag: '' }
        ],
        actions: [
          { side: 'ally', isCompanion: false, move: '炽炎火球术', roll: 'd20(20)', result: '大成功', dmg: '-42' },
          { side: 'ally', isCompanion: true, move: '治愈药水', roll: '', result: '命中', dmg: '' },
          { side: 'foe', isCompanion: false, move: '长剑劈斩', roll: 'd20(1)', result: '大失败', dmg: '0' }
        ]
      };
      const scene = toPlain(env.api.buildTheaterScene('combat', parsed, { atmo: 'day', loc: 'Site-19 收容翼区', heroRole: '大法师' }));
      assert.equal(scene.kind, 'combat');
      assert.equal(scene.atmo, 'war');
      assert.equal(scene.propStyle, 'metro');
      assert.deepEqual(scene.actors.map(a => a.id), ['hero', 'ally', 'ally_1', 'foe', 'foe_1', 'foe_2']);
      assert.equal(scene.actors[0].archetype, 'mage');
      assert.equal(scene.actors[0].hpPct, 75);
      assert.equal(scene.actors[1].archetype, 'mech');
      assert.equal(scene.actors[2].sprite, 'swarm');
      assert.equal(scene.actors[3].archetype, 'boss');
      assert.equal(scene.actors[4].sprite, 'swarm');
      assert.equal(scene.actors[5].archetype, 'tank');
      assert.deepEqual(scene.beats[0], { side: 'ally', isCompanion: false, move: '炽炎火球术', intent: 'cast', outcome: 'crit', dmgNum: 42 });
      assert.equal(scene.beats[1].intent, 'heal');
      assert.equal(scene.beats[1].isCompanion, true);
      assert.equal(scene.beats[2].intent, 'slash');
      assert.equal(scene.beats[2].outcome, 'fumble');

      const fallback = toPlain(env.api.buildTheaterScene('combat', {}, { atmo: 'night', loc: '幽暗森林', heroRole: '' }));
      assert.equal(fallback.atmo, 'night');
      assert.equal(fallback.propStyle, 'forest');
      assert.deepEqual(fallback.actors.map(a => a.id), ['hero', 'foe']);
      assert.equal(fallback.beats[0].move, '对峙');
    } finally {
      env.cleanup();
    }
  });

  it('builds check, loot/lvup, character scenes and infers atmosphere from floor time text', () => {
    const chat = [
      { swipe_id: 0, variables: [{ stat_data: { 环境: { 时间: '第3天 22:15', 地点: '古老神殿遗迹' }, 主角: { 姓名: '艾琳', 职业与等级: '暗影游侠 4级' } } }] },
      { swipe_id: 0, variables: [{ stat_data: { 环境: { 时间: '黄昏 18:30', 地点: '王都城堡' }, 主角: { 姓名: '艾琳' } } }] }
    ];
    const env = createRenderEnv({ chat });
    try {
      const checkScene = toPlain(env.api.buildTheaterScene('check', {
        checks: [{ topic: '潜行撬锁', formula: 'd20(14)+4', result: '失败', effect: '触发警报' }]
      }, { floorId: 0 }));
      assert.equal(checkScene.atmo, 'night');
      assert.equal(checkScene.propStyle, 'ruin');
      assert.equal(checkScene.actors[0].archetype, 'ranger');
      assert.equal(checkScene.beats[0].intent, 'stealth');
      assert.equal(checkScene.beats[0].outcome, 'miss');

      const lvScene = toPlain(env.api.buildTheaterScene('lvup', {
        expDelta: 120, goldDelta: 50, itemsGained: ['古铜钥匙', '魔晶'], levelUp: { toLvl: 5 }
      }, { floorId: 1 }));
      assert.equal(lvScene.atmo, 'dusk');
      assert.equal(lvScene.propStyle, 'castle');
      assert.equal(lvScene.meta.isLvUp, true);
      assert.equal(lvScene.meta.itemCount, 2);
      assert.equal(lvScene.meta.toLvl, 5);
      assert.equal(lvScene.beats[0].move, 'LEVEL UP');

      const enemyChar = toPlain(env.api.buildTheaterScene('character', {
        coreName: '黑龙巴哈', camp: '敌方首领', role: '古龙', details: []
      }, { atmo: 'day', loc: '', heroRole: '' }));
      assert.equal(enemyChar.meta.isEnemy, true);
      assert.equal(enemyChar.actors[0].side, 'foe');
      assert.equal(enemyChar.actors[0].archetype, 'boss');
      assert.equal(enemyChar.beats[0].outcome, 'fumble');

      const safeNull = toPlain(env.api.buildTheaterScene('combat', null));
      assert.equal(safeNull.kind, 'combat');
      assert.equal(Array.isArray(safeNull.actors), true);
      assert.equal(typeof safeNull.seed, 'number');
    } finally {
      env.cleanup();
    }
  });
});

describe('render core: inferActorArchetype, resolveSprite & sprite packs', () => {
  it('classifies all archetypes and handles empty or malformed inputs', () => {
    const env = createRenderEnv();
    try {
      assert.equal(env.api.inferActorArchetype('自律机甲炮台'), 'mech');
      assert.equal(env.api.inferActorArchetype('深渊BOSS领主'), 'boss');
      assert.equal(env.api.inferActorArchetype('圣光大祭司'), 'mage');
      assert.equal(env.api.inferActorArchetype('狙击游侠'), 'ranger');
      assert.equal(env.api.inferActorArchetype('重甲圣骑士'), 'tank');
      assert.equal(env.api.inferActorArchetype('血肉异形丧尸'), 'beast');
      assert.equal(env.api.inferActorArchetype('普通路人'), 'default');
      assert.equal(env.api.inferActorArchetype(null), 'default');
      assert.equal(env.api.inferActorArchetype(undefined), 'default');
    } finally {
      env.cleanup();
    }
  });

  it('resolves builtin fallback and prioritizes later sprite packs with name_arch > arch > name', () => {
    const env = createRenderEnv();
    try {
      const builtinHero = env.api.resolveSprite('hero');
      assert.equal(Array.isArray(builtinHero), true);
      assert.equal(env.api.resolveSprite('nonexistent_unit'), builtinHero);

      const packAMage = ['AA'];
      const packBHeroMage = ['BB'];
      const unregA = env.api.registerSpritePack('pack_a', { mage: packAMage, hero: 'invalid_str' });
      assert.equal(env.api.resolveSprite('hero', 'mage'), packAMage);
      assert.equal(env.api.resolveSprite('hero'), builtinHero);

      const unregB = env.api.registerSpritePack('pack_b', { hero_mage: packBHeroMage });
      assert.equal(env.api.resolveSprite('hero', 'mage'), packBHeroMage);

      unregB();
      assert.equal(env.api.resolveSprite('hero', 'mage'), packAMage);
      unregA();
      assert.notEqual(env.api.resolveSprite('hero', 'mage'), packAMage);
      assert.doesNotThrow(() => env.api.registerSpritePack('', null)());
    } finally {
      env.cleanup();
    }
  });
});

describe('render core: extension registries & preferences', () => {
  it('manages registerCardSkin priority/filtering, registerTheaterLayer, and registerRule lifecycle', () => {
    const env = createRenderEnv();
    try {
      assert.equal(env.api.getActiveCardSkin(), null);
      const unregLow = env.api.registerCardSkin('skin_low', { label: 'Low', order: 10, getCss: () => '.a{}' });
      const unregOff = env.api.registerCardSkin('skin_off', { label: 'Off', order: 99, isEnabled: () => false, getCss: () => '.b{}' });
      assert.equal(env.api.getActiveCardSkin()?.id, 'skin_low');

      const unregHigh = env.api.registerCardSkin('skin_hi', { label: 'Hi', order: 80, isEnabled: () => true, getCss: () => '.c{}' });
      assert.equal(env.api.getActiveCardSkin()?.id, 'skin_hi');
      unregHigh();
      assert.equal(env.api.getActiveCardSkin()?.id, 'skin_low');
      unregLow(); unregOff();
      assert.equal(env.api.getActiveCardSkin(), null);

      assert.doesNotThrow(() => env.api.registerCardSkin('', null)());
      assert.doesNotThrow(() => env.api.registerTheaterLayer(null)());
      const unregLayer = env.api.registerTheaterLayer({ id: 'custom_fx', zIndex: 99, render() {} });
      env.api.unregisterTheaterLayer('custom_fx');
      unregLayer();

      const rendered = [];
      const unregRule = env.api.registerRule({
        id: 'ext_badge', mode: 'slot', slotClass: 'mvu-tag-badge',
        render(shadow, ctx) { rendered.push(ctx.raw); }
      });
      appendAiMessage(env, 0, [{ slotClass: 'mvu-tag-badge', raw: 'HELLO_BADGE' }]);
      env.api.refresh();
      env.flushTimers();
      assert.deepEqual(rendered, ['HELLO_BADGE']);

      unregRule();
      const remaining = env.hostDoc.querySelectorAll('#chat .mvu-re-host').filter(n => n.dataset.ruleId === 'ext_badge');
      assert.equal(remaining.length, 0);
      assert.doesNotThrow(() => env.api.registerRule(null)());
    } finally {
      env.cleanup();
    }
  });

  it('validates getPrefs, setPref clamping, persistence and invalid input fallback', () => {
    const sharedStorage = new Map();
    const env = createRenderEnv({ storage: sharedStorage });
    try {
      const defaults = toPlain(env.api.getPrefs());
      assert.equal(defaults.theme, 'hd2d');
      assert.equal(defaults.enablePixelTheater, true);
      assert.equal(defaults.theaterAutoPlay, false);
      assert.equal(defaults.panelMaxDepth, 5);
      assert.deepEqual(toPlain(env.api.getThemes()).map(t => t.key), ['hd2d', 'cyber', 'parchment']);

      assert.equal(env.api.setPref('theme', 'cyber'), true);
      assert.equal(env.api.setPref('theaterAutoPlay', true), true);
      assert.equal(env.api.setPref('panelMaxDepth', 120), true);
      assert.equal(env.api.setPref('customRegexMaxDepth', -5), true);
      assert.equal(env.api.setPref('theme', 'unknown_theme'), false);
      assert.equal(env.api.setPref('unknownKey', true), false);
      assert.equal(env.api.setPref('hudMaxDepth', Number.NaN), false);

      const updated = toPlain(env.api.getPrefs());
      assert.equal(updated.theme, 'cyber');
      assert.equal(updated.theaterAutoPlay, true);
      assert.equal(updated.panelMaxDepth, 98);
      assert.equal(updated.customRegexMaxDepth, 0);
    } finally {
      env.cleanup();
    }

    const reloaded = createRenderEnv({ storage: sharedStorage });
    try {
      assert.equal(reloaded.api.getPrefs().theme, 'cyber');
      assert.equal(reloaded.api.getPrefs().panelMaxDepth, 98);
    } finally {
      reloaded.cleanup();
    }
  });
});

describe('render core: indirect parseFightData & parseCharData lock via setPixelTheater', () => {
  it('parses combat, check, settlement and character slots into structured parsed + scene payloads', () => {
    const env = createRenderEnv();
    try {
      const mounts = [];
      env.api.setPixelTheater((stage, kind, parsed, scene) => {
        mounts.push({ kind, parsed: toPlain(parsed), scene: toPlain(scene) });
      });

      const fightRaw = [
        '类型：战斗 | 回合：第3回合 | 先攻：我方先手',
        '我方动作：穿刺长枪 | 检定：d20(18)+5 | 结果：暴击 | 伤害：-35',
        '友方动作：护盾庇护 | 结果：成功',
        '敌方反击：毒液喷吐 | 结果：未命中',
        '我方状态：林恩 HP 80/100 | 能量护盾 20/20 | 琳娜 HP 60/60 [友方]',
        '敌方状态：腐蚀巨兽 HP 110/200 [首领]'
      ].join('\n');
      const checkRaw = '类型：检定 | 项目：侦察密室\n公式：d20(19)+3 | 结果：成功\n效果：发现密道机关';
      const settleRaw = '类型：结算 | 项目：副本通关\n变动：金币 +200\n规则：解锁营地补给\n基线：全员恢复满血';
      const charRaw = '目标：卡琳娜 [敌方首领]\n职业：猩红大法师\n面板：LV.12 / HP 300\n触发词：卡琳娜、猩红魔女, 血月\n性格：冷酷多疑';

      appendAiMessage(env, 0, [
        { slotClass: 'mvu-tag-fight', raw: fightRaw },
        { slotClass: 'mvu-tag-fight', raw: checkRaw },
        { slotClass: 'mvu-tag-fight', raw: settleRaw },
        { slotClass: 'mvu-tag-character', raw: charRaw }
      ], '⏱ 深夜 23:00 | 古代遗迹');

      env.api.refresh();
      env.flushTimers();

      assert.equal(mounts.length, 4);
      const [combatM, checkM, settleM, charM] = mounts;

      assert.equal(combatM.kind, 'combat');
      assert.equal(combatM.parsed.round, '第3回合');
      assert.equal(combatM.parsed.init, '我方先手');
      assert.equal(combatM.parsed.actions.length, 3);
      assert.equal(combatM.parsed.actions[1].isCompanion, true);
      assert.deepEqual(combatM.parsed.statuses.filter(s => s.side === 'ally').map(s => s.actorName), ['林恩', '琳娜']);
      assert.equal(combatM.scene.atmo, 'night');
      assert.equal(combatM.scene.propStyle, 'ruin');

      assert.equal(checkM.kind, 'check');
      assert.equal(checkM.parsed.isCheck, true);
      assert.equal(checkM.parsed.checks[0].formula, 'd20(19)+3');
      assert.equal(checkM.scene.beats[0].intent, 'observe');

      assert.equal(settleM.kind, 'loot');
      assert.equal(settleM.parsed.isSettlement, true);
      assert.deepEqual(settleM.parsed.changes, ['金币 +200']);
      assert.deepEqual(settleM.parsed.rules, ['解锁营地补给']);
      assert.equal(settleM.parsed.baseline, '全员恢复满血');

      assert.equal(charM.kind, 'character');
      assert.equal(charM.parsed.coreName, '卡琳娜');
      assert.equal(charM.parsed.camp, '敌方首领');
      assert.deepEqual(charM.parsed.keywords, ['卡琳娜', '猩红魔女', '血月']);
      assert.equal(charM.scene.meta.isEnemy, true);
      assert.equal(charM.scene.actors[0].archetype, 'boss');
    } finally {
      env.cleanup();
    }
  });
});
