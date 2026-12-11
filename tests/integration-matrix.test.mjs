import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createNodeWindowHost,
  loadModulesIntoHost,
  REPO_MODULES
} from './_helpers/mock-st-host.mjs';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createInitialStat({
  name = '艾伦',
  location = '起始营地',
  gold = 50,
  hp = 20
} = {}) {
  return {
    '环境': {
      '时间': '第1天 08:00',
      '地点': location,
      '当前目标': '探索前方',
      '地点简记': '整装待发'
    },
    '主角': {
      '姓名': name,
      '职业与等级': '1级 冒险者(PB+2)',
      '熟练加值': 2,
      '生命值': hp,
      '最大生命值': hp,
      '精力或法力': 10,
      '最大精力或法力': 10,
      '护甲等级AC': 11,
      '异常DC': 11,
      '金钱': gold,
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

function createInitMessage(statObj) {
  return {
    is_user: false,
    name: 'Assistant',
    message: `[InitVar]\n${JSON.stringify(statObj)}`,
    mes: `[InitVar]\n${JSON.stringify(statObj)}`,
    swipes: [`[InitVar]\n${JSON.stringify(statObj)}`],
    swipe_id: 0,
    variables: [{ stat_data: structuredClone(statObj) }]
  };
}

// ============================================================================
// Suite 1: Standalone Boot & Graceful Degradation
// ============================================================================
describe('integration-matrix: standalone boot & graceful degradation', () => {
  it('boots core standalone without render/atlas/subapi/theater', async () => {
    const host = await createNodeWindowHost({ chatId: 'standalone-core' });
    try {
      await loadModulesIntoHost(host, ['core']);
      const core = host.hostWin.__MVU_CORE__;
      assert.ok(core, '__MVU_CORE__ should mount');
      assert.equal(core.version, '7.8.44-core');
      assert.equal(typeof core.getStat, 'function');
      assert.equal(typeof core.getDiagnosticReport, 'function');
      assert.ok(Array.isArray(core.getAllowedMethods()));
      assert.ok(host.dispatchedEvents.some((e) => e.type === 'mvu:core-ready'));
      const report = await core.getDiagnosticReport();
      assert.equal(typeof report, 'object');
      assert.ok(JSON.stringify(report).includes('MVU_DIAGNOSTIC_V1'));
      assert.equal(report.rulePack?.activeId, 'd20_fantasy');
    } finally {
      host.dispose();
    }
  });

  it('boots render standalone without core/theater and emits mvu:render-ready', async () => {
    const host = await createNodeWindowHost({ chatId: 'standalone-render' });
    try {
      await loadModulesIntoHost(host, ['render']);
      const render = host.hostWin.__MVU_RENDER__;
      assert.ok(render, '__MVU_RENDER__ should mount');
      assert.equal(render.version, '7.8.40-render');
      assert.equal(typeof render.setPixelTheater, 'function');
      assert.equal(typeof render.getPrefs, 'function');
      assert.equal(typeof render.getThemes, 'function');
      assert.ok(host.dispatchedEvents.some((e) => e.type === 'mvu:render-ready'));
    } finally {
      host.dispose();
    }
  });

  it('boots atlas standalone without core', async () => {
    const host = await createNodeWindowHost({ chatId: 'standalone-atlas' });
    try {
      await loadModulesIntoHost(host, ['atlas']);
      const atlas = host.hostWin.__MVU_MAP_ATLAS__;
      assert.ok(atlas, '__MVU_MAP_ATLAS__ should mount');
      assert.equal(atlas.version, '7.8.36-atlas');
      assert.equal(typeof atlas.saveChar, 'function');
      assert.equal(typeof atlas.getRosterNames, 'function');
      assert.equal(typeof atlas.syncWorldbook, 'function');
      assert.deepEqual(Array.from(atlas.getRosterNames()), []);
    } finally {
      host.dispose();
    }
  });

  it('boots subapi standalone without core and masks apiKey in getConfig()', async () => {
    const host = await createNodeWindowHost({
      chatId: 'standalone-subapi',
      initialStorage: {
        MVU_SUBAPI_V1_CONFIG: { apiKey: 'sk-secret-value', apiSource: 'openai', model: 'gpt-4o-mini' }
      }
    });
    try {
      await loadModulesIntoHost(host, ['subapi']);
      const subapi = host.hostWin.__MVU_SUBAPI__;
      assert.ok(subapi, '__MVU_SUBAPI__ should mount');
      assert.equal(subapi.version, '8.1.0-subapi');
      assert.equal(typeof subapi.compileFloor, 'function');
      assert.equal(typeof subapi.validateScript, 'function');
      const cfg = subapi.getConfig();
      assert.notEqual(cfg.apiKey, 'sk-secret-value');
    } finally {
      host.dispose();
    }
  });

  it('boots 00+05 standalone without core/render/01/03/04 and degrades gracefully', async () => {
    const host = await createNodeWindowHost({ chatId: 'standalone-00-05' });
    try {
      await loadModulesIntoHost(host, ['00', '05']);
      assert.ok(host.hostWin.MONO_KERNEL, 'MONO_KERNEL should mount');
      assert.ok(host.hostWin.ATOMIC_UTILS, 'ATOMIC_UTILS should mount');
      assert.ok(host.hostWin.WORLD_ADAPTERS, 'WORLD_ADAPTERS should mount');
      assert.ok(host.hostWin.MVU_ASSET_BRIDGE, 'MVU_ASSET_BRIDGE should mount');
      host.hostWin.MVU_ASSET_BRIDGE.hydrate();
      assert.deepEqual(Array.from(host.hostWin.MVU_ASSET_BRIDGE.listSpriteTokens()), []);
      assert.ok(host.hostWin.MVU_THEATER_ASSEMBLY, 'MVU_THEATER_ASSEMBLY should mount');
      assert.ok(host.hostWin.__MVU_MONO_THEATER__, '__MVU_MONO_THEATER__ should mount');

      const status = host.hostWin.MVU_THEATER_ASSEMBLY.getStatus();
      assert.equal(typeof status, 'object');
      assert.equal(host.hostWin.MVU_THEATER_ASSEMBLY.resolveModuleForKind('combat'), null);
    } finally {
      host.dispose();
    }
  });
});

// ============================================================================
// Suite 2: Forward vs Reverse / Shuffled Load Order Convergence
// ============================================================================
describe('integration-matrix: forward vs reverse/shuffled load order convergence', () => {
  function attachSetPixelTheaterSpy(host) {
    const calls = [];
    const wrapRender = () => {
      const render = host.hostWin.__MVU_RENDER__;
      if (!render || render.__spyWrapped) return;
      const orig = render.setPixelTheater.bind(render);
      render.setPixelTheater = (fn) => {
        calls.push(fn);
        return orig(fn);
      };
      render.__spyWrapped = true;
    };
    host.hostWin.addEventListener('mvu:render-ready', wrapRender);
    return { calls, wrapRender };
  }

  async function assertFullStackConverged(host, spyCalls) {
    const w = host.hostWin;
    assert.ok(w.__MVU_CORE__, '__MVU_CORE__ mounted');
    assert.ok(w.__MVU_RENDER__, '__MVU_RENDER__ mounted');
    assert.ok(w.__MVU_MAP_ATLAS__, '__MVU_MAP_ATLAS__ mounted');
    assert.ok(w.__MVU_SUBAPI__, '__MVU_SUBAPI__ mounted');
    assert.ok(w.MONO_KERNEL, 'MONO_KERNEL mounted');
    assert.ok(w.COMBAT_MODULE, 'COMBAT_MODULE mounted');
    assert.ok(w.NONCOMBAT_THEATER_PACK, 'NONCOMBAT_THEATER_PACK mounted');
    assert.ok(w.MVU_THEATER_ASSEMBLY, 'MVU_THEATER_ASSEMBLY mounted');
    assert.ok(w.__MVU_MONO_THEATER__, '__MVU_MONO_THEATER__ mounted');

    // Verify 05 resolved combat & noncombat routes and wired into render via setPixelTheater(mountFn)
    assert.ok(w.MVU_THEATER_ASSEMBLY.resolveModuleForKind('combat'));
    assert.ok(w.MVU_THEATER_ASSEMBLY.resolveModuleForKind('character'));
    assert.ok(w.MVU_THEATER_ASSEMBLY.resolveModuleForKind('check'));
    assert.ok(w.MVU_THEATER_ASSEMBLY.resolveModuleForKind('loot'));
    assert.ok(w.MVU_THEATER_ASSEMBLY.resolveModuleForKind('vignette'));
    assert.ok(
      spyCalls.some((fn) => typeof fn === 'function'),
      '05 should wire into __MVU_RENDER__.setPixelTheater(mountFn)'
    );

    // Verify core diagnostic report sees the wired stack
    const report = await w.__MVU_CORE__.getDiagnosticReport();
    assert.ok(JSON.stringify(report).includes('MVU_DIAGNOSTIC_V1'));

    // Verify core <-> atlas roster bridge works
    const saveRes = await w.__MVU_MAP_ATLAS__.saveChar(
      '目标: 塞拉斯 [友方]\n职业: 学者\n面板: 平民\n触发词: 塞拉斯\n外观气质: 灰袍老者\n性格底色: 温和\n语言风格: 书卷气\n典型台词: 「典籍不会说谎。」\n人物背景: 图书馆管理员。\n专长人脉: 古文字破译。',
      { skipWbSync: true }
    );
    assert.ok(saveRes);
    assert.ok(Array.from(w.__MVU_CORE__.getRosterNames()).includes('塞拉斯'));

    // Verify destroy() detaches pixel theater with setPixelTheater(null)
    w.MVU_THEATER_ASSEMBLY.destroy();
    assert.equal(spyCalls[spyCalls.length - 1], null, '05 destroy() should call setPixelTheater(null)');
  }

  it('converges cleanly in forward load order (core -> render -> atlas -> subapi -> 00 -> 01 -> 03 -> 05)', async () => {
    const host = await createNodeWindowHost({ chatId: 'order-forward' });
    try {
      const spy = attachSetPixelTheaterSpy(host);
      await loadModulesIntoHost(host, ['core', 'render', 'atlas', 'subapi', '00', '01', '03', '05']);
      await sleep(30);
      await assertFullStackConverged(host, spy.calls);
    } finally {
      host.dispose();
    }
  });

  it('converges cleanly in reverse/shuffled load order via mvu:core-ready and mvu:render-ready', async () => {
    const host = await createNodeWindowHost({ chatId: 'order-reverse' });
    try {
      const spy = attachSetPixelTheaterSpy(host);
      // Load 05 & theater modules and auxiliary scripts BEFORE render and core
      await loadModulesIntoHost(host, ['05', '00', '03', '01', 'subapi', 'atlas', 'render', 'core']);
      await sleep(30);
      await assertFullStackConverged(host, spy.calls);
    } finally {
      host.dispose();
    }
  });
});

// ============================================================================
// Suite 3: Repeated Load (Hot-Reload) Zero Duplicate Listener Residue
// ============================================================================
describe('integration-matrix: hot-reload zero duplicate listener residue', () => {
  it('reloading core/render/atlas/subapi/05 updates OWNER/CLEANUP without accumulating listeners', async () => {
    const host = await createNodeWindowHost({ chatId: 'hot-reload-test' });
    try {
      const reloadableIds = ['core', 'render', 'atlas', 'subapi', '05'];
      await loadModulesIntoHost(host, ['00', '01', '03', ...reloadableIds]);
      await sleep(30);

      const snapshotOwners = () => ({
        render: host.hostWin[REPO_MODULES.render.ownerKey],
        atlas: host.hostWin[REPO_MODULES.atlas.ownerKey],
        subapi: host.hostWin[REPO_MODULES.subapi.ownerKey],
        assembly: host.hostWin[REPO_MODULES['05'].ownerKey]
      });

      const snapshotCounts = () => ({
        tavern: host.getTavernListenerCount(),
        win: host.getWindowListenerCount(),
        doc: host.getDocumentListenerCount()
      });

      const owners1 = snapshotOwners();
      for (const [name, token] of Object.entries(owners1)) {
        assert.ok(token, `${name} OWNER token should be set on first load`);
      }
      for (const id of reloadableIds) {
        const ck = REPO_MODULES[id].cleanupKey;
        assert.equal(typeof host.hostWin[ck], 'function', `${ck} should be a function`);
      }

      const counts1 = snapshotCounts();
      assert.ok(counts1.tavern > 0, 'should register tavern event listeners');
      assert.ok(counts1.win > 0, 'should register window event listeners');

      // Reload 2nd time
      await loadModulesIntoHost(host, reloadableIds);
      await sleep(30);

      const owners2 = snapshotOwners();
      const counts2 = snapshotCounts();
      for (const name of Object.keys(owners1)) {
        assert.notEqual(owners2[name], owners1[name], `${name} OWNER token should rotate on reload`);
      }
      assert.equal(counts2.tavern, counts1.tavern, 'tavern listener count must not accumulate after reload #2');
      assert.equal(counts2.win, counts1.win, 'window listener count must not accumulate after reload #2');
      assert.equal(counts2.doc, counts1.doc, 'document listener count must not accumulate after reload #2');

      // Reload 3rd time
      await loadModulesIntoHost(host, reloadableIds);
      await sleep(30);

      const counts3 = snapshotCounts();
      assert.equal(counts3.tavern, counts1.tavern, 'tavern listener count must not accumulate after reload #3');
      assert.equal(counts3.win, counts1.win, 'window listener count must not accumulate after reload #3');
      assert.equal(counts3.doc, counts1.doc, 'document listener count must not accumulate after reload #3');

      // Full cleanup should release all registered listeners
      host.cleanupAllKnownModules();
      assert.equal(host.getTavernListenerCount(), 0, 'all tavern listeners should be removed after cleanup');
      assert.equal(host.getWindowListenerCount(), 0, 'all window listeners should be removed after cleanup');
      assert.equal(host.getDocumentListenerCount(), 0, 'all document listeners should be removed after cleanup');
    } finally {
      host.dispose();
    }
  });
});

// ============================================================================
// Suite 4: Cross-Script Temporal & Chat-Isolation Regression
// ============================================================================
describe('integration-matrix: cross-script temporal regression & chat isolation', () => {
  it('handles <UpdateVariable>+<character> -> MESSAGE_SWIPED -> MESSAGE_DELETED -> CHAT_CHANGED with zero leakage', async () => {
    const statA = createInitialStat({ name: '艾伦', location: '起始营地', gold: 50, hp: 20 });
    const host = await createNodeWindowHost({
      chatId: 'chat-A',
      chat: [createInitMessage(statA)]
    });

    try {
      await loadModulesIntoHost(host, ['core', 'atlas', 'render', 'subapi']);
      const core = host.hostWin.__MVU_CORE__;
      const atlas = host.hostWin.__MVU_MAP_ATLAS__;

      // Floor 1: Write <UpdateVariable> + <character>
      const floor1TextA = [
        '你们推开木门，走进热闹的翡翠酒馆。',
        '<character>',
        '目标: 莉娅 [友方]',
        '职业: 游侠',
        '面板: MaxHP:18 | AC:13 | DC:12',
        '触发词: 莉娅, 翡翠弓手',
        '外观气质: 披着墨绿斗篷的银发少女',
        '性格底色: 冷静克制',
        '语言风格: 简短干脆',
        '典型台词: 「别走神，林子里有动静。」',
        '人物背景: 翡翠酒馆的常驻向导。',
        '专长人脉: 熟悉迷雾森林的隐秘小径。',
        '</character>',
        '<UpdateVariable>',
        "_.set('环境.地点', '翡翠酒馆');",
        "_.add('主角.金钱', 30);",
        '</UpdateVariable>'
      ].join('\n');

      const f1 = await host.pushMessage({ is_user: false, message: floor1TextA }, { emit: true });
      assert.equal(f1, 1);
      await core.processBatchFloor(1);
      await core.finalizeBatchSync();
      await sleep(40);

      const statAfterF1 = await core.getStat(1);
      assert.equal(statAfterF1['环境']['地点'], '翡翠酒馆');
      assert.equal(statAfterF1['主角']['金钱'], 80);
      assert.ok(Array.from(atlas.getRosterNames()).includes('莉娅'), 'atlas should record 莉娅 from <character>');
      assert.ok(Array.from(core.getRosterNames()).includes('莉娅'), 'core.getRosterNames() should expose 莉娅');
      assert.ok(
        typeof host.chatMeta.variables?.mvu_stat_json === 'string' &&
          host.chatMeta.variables.mvu_stat_json.includes('翡翠酒馆'),
        'mvu_stat_json chat macro variable should be updated'
      );

      // MESSAGE_SWIPED on Floor 1: switch to alternate outcome
      const floor1TextB = [
        '你们绕道前往雾港码头。',
        '<UpdateVariable>',
        "_.set('环境.地点', '雾港码头');",
        "_.add('主角.金钱', 5);",
        '</UpdateVariable>'
      ].join('\n');

      await host.swipeMessage(1, floor1TextB, { emit: true });
      await sleep(120);
      await core.finalizeBatchSync();

      const statAfterSwipe = await core.getStat(1);
      assert.equal(statAfterSwipe['环境']['地点'], '雾港码头');
      assert.equal(statAfterSwipe['主角']['金钱'], 55);

      // Push Floor 2, settle, then MESSAGE_DELETED -> verify rollback to Floor 1
      const floor2Text = [
        '在码头拾获一袋金币。',
        '<UpdateVariable>',
        "_.add('主角.金钱', 100);",
        '</UpdateVariable>'
      ].join('\n');

      const f2 = await host.pushMessage({ is_user: false, message: floor2Text }, { emit: true });
      assert.equal(f2, 2);
      await core.processBatchFloor(2);
      await core.finalizeBatchSync();
      await sleep(40);
      assert.equal((await core.getStat(2))['主角']['金钱'], 155);

      await host.deleteMessage(2, { emit: true });
      await sleep(120);
      await core.finalizeBatchSync();

      const statAfterDelete = await core.getStat();
      assert.equal(statAfterDelete['环境']['地点'], '雾港码头');
      assert.equal(statAfterDelete['主角']['金钱'], 55);

      // CHAT_CHANGED: switch to Chat B with completely different protagonist/state -> zero leakage
      const statB = createInitialStat({ name: '凯尔', location: '雪原哨站', gold: 10, hp: 30 });
      await host.switchChat({
        chatId: 'chat-B',
        chat: [createInitMessage(statB)],
        chatMetadata: { variables: {} },
        emit: true
      });
      await sleep(120);
      await core.finalizeBatchSync();

      const statInChatB = await core.getStat();
      assert.equal(statInChatB['主角']['姓名'], '凯尔');
      assert.equal(statInChatB['环境']['地点'], '雪原哨站');
      assert.equal(statInChatB['主角']['金钱'], 10);
      assert.equal(Array.from(atlas.getRosterNames()).includes('莉娅'), false, 'Chat B roster must not leak Chat A NPCs');
      assert.equal(Array.from(core.getRosterNames()).includes('莉娅'), false, 'core roster must not leak Chat A NPCs');
    } finally {
      host.dispose();
    }
  });
});
