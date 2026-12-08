import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadTheaterModules, toPlain } from './_helpers/load-theater.mjs';

const { MVU_COMBAT_PARSER } = loadTheaterModules(
  ['theater-workshop/src/01-combat/02-l2a-combat-parser.js'],
  ['MVU_COMBAT_PARSER']
);

const SAMPLE_COMBAT_FIGHT = `<fight>
类型: 战斗 | 回合: R01 | 先攻: 我方先攻(d20(16)+2=18)
我方动作: 炽焰斩[火/斩击] | 检定: d20(15)+4=19 vs AC14 | 结果: 命中 | 伤害: 10斩击+4火
友方动作: 艾琳娜·寒冰箭[冰/射击] | 检定: d20(20)+3=23 vs AC14 | 结果: 暴击 | 伤害: 12冰
敌方反击: 哥布林队长·重劈[钝击] | 检定: d20(4)+2=6 vs AC15 | 结果: 闪避 | 伤害: 0
我方状态: 主角 HP 22/24 | 艾琳娜 HP 18/18
敌方状态: 哥布林队长 HP 14/40 [灼烧-2/轮]
基线: 主角 1d8+3；艾琳娜 1d6+2
结算: 消耗魔力2
</fight>`;

describe('MVU_COMBAT_PARSER.parseRawFightBlock', () => {
  it('parses standard <fight> combat block with actions, statuses, baseline and settlement lines', () => {
    const parsed = MVU_COMBAT_PARSER.parseRawFightBlock(SAMPLE_COMBAT_FIGHT);
    assert.equal(parsed.type, 'combat');
    assert.equal(parsed.round, 'R01');
    assert.match(parsed.init, /我方先攻/);
    assert.equal(parsed.actions.length, 3);
    assert.equal(parsed.statuses.length, 3);
    assert.ok(parsed.rawLines.some((l) => l.startsWith('基线:')));
    assert.ok(parsed.rawLines.some((l) => l.startsWith('结算:')));

    assert.equal(parsed.actions[0].side, 'ally');
    assert.equal(parsed.actions[0].isCompanion, false);
    assert.match(parsed.actions[0].move, /炽焰斩\[火\/斩击\]/);
    assert.equal(parsed.actions[0].dmg, '10斩击+4火');

    assert.equal(parsed.actions[1].side, 'ally');
    assert.equal(parsed.actions[1].isCompanion, true);

    assert.equal(parsed.actions[2].side, 'foe');
    assert.equal(parsed.actions[2].result, '闪避');

    const foeStatus = parsed.statuses.find((s) => s.side === 'foe');
    assert.equal(foeStatus.actorName, '哥布林队长');
    assert.equal(foeStatus.hp, 14);
    assert.equal(foeStatus.maxHp, 40);
    assert.equal(foeStatus.tag, '灼烧-2/轮');
  });

  it('degrades safely on empty, nullish or malformed text', () => {
    for (const input of ['', null, undefined, '纯乱码没有分隔符', '|||:::']) {
      const parsed = MVU_COMBAT_PARSER.parseRawFightBlock(input);
      assert.equal(parsed.type, 'combat');
      assert.equal(parsed.round, 'R01');
      assert.deepEqual(toPlain(parsed.actions), []);
      assert.deepEqual(toPlain(parsed.statuses), []);
    }
  });
});

describe('MVU_COMBAT_PARSER.normalizeCombatScene', () => {
  it('normalizes standard combat block into 5-axis stageData with ortho tags and outcomes', () => {
    const stageData = MVU_COMBAT_PARSER.normalizeCombatScene({
      rawFightText: SAMPLE_COMBAT_FIGHT,
      statData: {
        '环境': { '地点': '废弃遗迹', '时间': '黄昏' },
        '主角': { '姓名': '主角', '生命值': 22, '最大生命值': 24, '护甲等级AC': 15 }
      }
    });

    assert.equal(stageData.context.kind, 'combat');
    assert.equal(stageData.context.loc, '废弃遗迹');
    assert.equal(stageData.roster.allies.length, 2);
    assert.equal(stageData.roster.foes.length, 1);
    assert.equal(stageData.timeline.events.length, 3);
    assert.equal(stageData.delta.beatCount, 3);
    assert.equal(typeof stageData.control.parserVersion, 'string');

    const [b0, b1, b2] = stageData.timeline.events;
    assert.equal(b0.orthoTags.form, '斩击');
    assert.equal(b0.orthoTags.elem, '火');
    assert.equal(b0.orthoTags.explicit, true);
    assert.equal(b0.outcome, 'hit');
    assert.equal(b0.dmg, 14);

    assert.equal(b1.isCompanion, true);
    assert.equal(b1.orthoTags.form, '射击');
    assert.equal(b1.orthoTags.elem, '冰');
    assert.equal(b1.outcome, 'crit');
    assert.equal(b1.dmg, 12);

    assert.equal(b2.side, 'foe');
    assert.equal(b2.outcome, 'miss');
    assert.equal(b2.missKind, 'dodge');
    assert.equal(b2.dmg, 0);
  });

  it('degrades safely on empty or malformed combat scene inputs', () => {
    for (const input of [undefined, {}, { rawFightText: '' }, { rawFightText: '畸形文本###' }]) {
      const stageData = MVU_COMBAT_PARSER.normalizeCombatScene(input);
      assert.equal(stageData.context.kind, 'combat');
      assert.ok(stageData.roster.allies.length >= 1);
      assert.ok(stageData.roster.foes.length >= 1);
      assert.ok(stageData.timeline.events.length >= 1);
    }
  });
});

describe('MVU_COMBAT_PARSER.calcLiveSwarmCount', () => {
  it('computes live member counts for swarm and non-swarm units', () => {
    const solo = { isSwarm: false, maxHp: 20 };
    assert.equal(MVU_COMBAT_PARSER.calcLiveSwarmCount(solo, 10), 1);
    assert.equal(MVU_COMBAT_PARSER.calcLiveSwarmCount(solo, 0), 0);

    const swarm = { isSwarm: true, maxHp: 30, countMax: 5 };
    assert.equal(MVU_COMBAT_PARSER.calcLiveSwarmCount(swarm, 30), 5);
    assert.equal(MVU_COMBAT_PARSER.calcLiveSwarmCount(swarm, 15), 3);
    assert.equal(MVU_COMBAT_PARSER.calcLiveSwarmCount(swarm, 1), 1);
    assert.equal(MVU_COMBAT_PARSER.calcLiveSwarmCount(swarm, 0), 0);
    assert.equal(MVU_COMBAT_PARSER.calcLiveSwarmCount(swarm, -4), 0);

    assert.equal(MVU_COMBAT_PARSER.calcLiveSwarmCount(null, 5), 1);
    assert.equal(MVU_COMBAT_PARSER.calcLiveSwarmCount(undefined, 0), 0);
  });
});
