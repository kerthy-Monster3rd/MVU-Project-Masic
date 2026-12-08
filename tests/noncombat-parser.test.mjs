import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadTheaterModules, toPlain } from './_helpers/load-theater.mjs';

const { MVU_CHARACTER_PARSER, MVU_NONCOMBAT_PARSER } = loadTheaterModules(
  [
    'theater-workshop/src/03-noncombat-theater/08-l2a-character-parser.js',
    'theater-workshop/src/03-noncombat-theater/11-l2a-noncombat-parser.js'
  ],
  ['MVU_CHARACTER_PARSER', 'MVU_NONCOMBAT_PARSER']
);

describe('MVU_CHARACTER_PARSER', () => {
  it('normalizes standard <character> micro-card fields and detects camp_flip diff', () => {
    const parsed = {
      target: '艾琳娜',
      camp: '友方',
      role: '圣殿骑士',
      panel: 'MaxHP:36 | AC:16 | DC:13',
      keywords: ['圣殿', '银剑', '誓约'],
      details: [
        { k: '外观气质', v: '银白短发，身披蓝金披风，神情坚毅' },
        { k: '性格底色', v: 'ISTJ 守序冷静' },
        { k: '语言风格', v: '简短克制' },
        { k: '典型台词', v: '防线绝不会在我身后崩溃。' }
      ]
    };

    const debut = MVU_CHARACTER_PARSER.normalizeCharacterScene({
      parsed,
      floorCtx: { floorId: 3, timebarText: '第2日 黄昏 | 圣殿广场 | 微风' }
    });

    assert.equal(debut.context.kind, 'character');
    assert.equal(debut.context.loc, '圣殿广场');
    assert.equal(debut.roster.character.target, '艾琳娜');
    assert.equal(debut.roster.character.coreName, '艾琳娜');
    assert.equal(debut.roster.character.metrics.hp, 36);
    assert.equal(debut.roster.character.metrics.ac, 16);
    assert.equal(debut.roster.character.metrics.dc, 13);
    assert.equal(debut.roster.character.metrics.isCivilian, false);
    assert.deepEqual(toPlain(debut.roster.character.metrics.statPills), ['HP 36', 'AC 16', 'DC 13']);
    assert.equal(debut.roster.character.traits.quote, '防线绝不会在我身后崩溃。');
    assert.equal(debut.roster.character.spriteDna.bodyRig, 'human');
    assert.equal(debut.roster.character.sealText, 'ALLY');
    assert.equal(debut.delta.characterDiff.mode, 'debut');

    const changed = MVU_CHARACTER_PARSER.normalizeCharacterScene({
      parsed,
      prevParsed: { ...parsed, camp: '敌方' }
    });
    assert.equal(changed.delta.characterDiff.mode, 'change');
    assert.equal(changed.delta.characterDiff.primaryKind, 'camp_flip');
    assert.equal(changed.roster.character.sealText, 'ALLIED');
  });

  it('handles civilian panel and empty/malformed inputs without throwing', () => {
    const civ = MVU_CHARACTER_PARSER.normalizeCharacterScene({
      parsed: { target: '老掌柜', camp: '中立', role: '酒馆掌柜', panel: '平民' }
    });
    assert.equal(civ.roster.character.metrics.isCivilian, true);
    assert.equal(civ.roster.character.stageVariant, 'dossier');

    const fallback = MVU_CHARACTER_PARSER.normalizeCharacterScene();
    assert.equal(fallback.context.kind, 'character');
    assert.equal(fallback.roster.character.target, '未知角色');
    assert.equal(fallback.delta.characterDiff.mode, 'debut');

    assert.equal(MVU_CHARACTER_PARSER.parsePanelMetrics(null).isCivilian, true);
  });
});

describe('MVU_NONCOMBAT_PARSER (check & settlement)', () => {
  it('parses standard <fight> check state (pass and fumble) and degrades safely', () => {
    const passScene = MVU_NONCOMBAT_PARSER.normalizeCheckScene('check', {
      topic: '潜行侦查(进度1/3|风险0/2)',
      formula: 'd20(16)+4=20 vs DC15',
      result: '成功',
      effect: '发现暗门并避开巡逻'
    }, {}, {
      statData: { '环境': { '地点': '暗影回廊', '时间': '午夜' }, '主角': { '姓名': '主角' } }
    });

    assert.equal(passScene.context.kind, 'check');
    assert.equal(passScene.timeline.events.length, 1);
    const ev = passScene.timeline.events[0];
    assert.equal(ev.category, 'stealth');
    assert.equal(ev.isPass, true);
    assert.equal(ev.roll.vsType, 'DC');
    assert.equal(ev.roll.targetVal, 15);
    assert.equal(ev.stamp, 'CHECK // PASS');

    const failScene = MVU_NONCOMBAT_PARSER.normalizeCheckScene('check', {
      topic: '强行撬锁',
      formula: 'd20(1)+2=3 vs DC14',
      result: '大失败',
      effect: '撬锁器断裂'
    });
    assert.equal(failScene.timeline.events[0].isPass, false);
    assert.equal(failScene.timeline.events[0].stamp, 'FUMBLE // FAIL');

    for (const [p, s, f] of [[undefined, undefined, undefined], [null, null, null], [{ checks: [] }, {}, {}]]) {
      const safe = MVU_NONCOMBAT_PARSER.normalizeCheckScene('check', p, s, f);
      assert.equal(safe.context.kind, 'check');
      assert.ok(safe.timeline.events.length >= 1);
    }
  });

  it('parses standard <fight> settlement state, loot/lvup and degrades safely', () => {
    const settlement = MVU_NONCOMBAT_PARSER.normalizeLootScene('loot', {
      isSettlement: true,
      topic: '锻造定制',
      rawLines: [
        '类型: 结算 | 项目: 锻造定制',
        '变动: 金币-50；获得 稀有·银纹短剑',
        '规则: 稀有 | 充能3/3 | [穿刺/光] 对亡灵额外伤害'
      ],
      changes: ['金币-50；获得 稀有·银纹短剑'],
      rules: ['稀有 | 充能3/3 | [穿刺/光] 对亡灵额外伤害']
    });

    assert.equal(settlement.delta.mode, 'settlement');
    assert.equal(settlement.delta.isSettlement, true);
    assert.equal(settlement.delta.topic, '锻造定制');
    assert.ok(settlement.delta.rows.length >= 2);

    const lvup = MVU_NONCOMBAT_PARSER.normalizeLootScene('lvup', {
      mode: 'lvup',
      expDelta: 120,
      goldDelta: 50,
      itemsGained: [{ name: '史诗·星辉徽章', delta: 1 }],
      levelUp: { fromLvl: 4, toLvl: 5, pb: 3, hpGain: 6, mpGain: 4 }
    });
    assert.equal(lvup.delta.mode, 'lvup');
    assert.equal(lvup.delta.levelUp.isMilestone, true);
    assert.equal(lvup.delta.itemsGained[0].qualityTier, 3);

    for (const [p, s, f] of [[undefined, undefined, undefined], [null, null, null], [{}, {}, {}]]) {
      const safe = MVU_NONCOMBAT_PARSER.normalizeLootScene('loot', p, s, f);
      assert.equal(typeof safe.delta.mode, 'string');
      assert.ok(Array.isArray(safe.delta.itemsGained));
    }
  });
});
