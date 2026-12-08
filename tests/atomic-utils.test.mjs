import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadTheaterModules, toPlain } from './_helpers/load-theater.mjs';

const { MONO_KERNEL, ATOMIC_UTILS } = loadTheaterModules();

describe('ATOMIC_UTILS.ORTHO_AXES (CONTRACTS.md §5.1)', () => {
  it('exposes exact closed three-axis enums', () => {
    assert.deepEqual(toPlain(ATOMIC_UTILS.ORTHO_AXES.form), [
      '斩击', '穿刺', '钝击', '射击', '弹幕', '护盾', '治疗', '召唤', '控制', '异变'
    ]);
    assert.deepEqual(toPlain(ATOMIC_UTILS.ORTHO_AXES.elem), [
      '无', '火', '冰', '雷', '毒', '光', '暗', '精神'
    ]);
    assert.deepEqual(toPlain(ATOMIC_UTILS.ORTHO_AXES.mech), [
      '单体', 'AOE', '连击', 'DOT', '穿盾真伤'
    ]);
  });
});

describe('ATOMIC_UTILS.extractOrthoTags', () => {
  it('parses standard, multi-axis, full-width and synonym tags', () => {
    const r1 = ATOMIC_UTILS.extractOrthoTags('炽焰斩[火/斩击]');
    assert.equal(r1.form, '斩击');
    assert.equal(r1.elem, '火');
    assert.equal(r1.mech, null);
    assert.equal(r1.explicit, true);
    assert.equal(r1.rawTag, '[火/斩击]');

    const r2 = ATOMIC_UTILS.extractOrthoTags('极寒风暴【冰/控制/AOE】');
    assert.equal(r2.form, '控制');
    assert.equal(r2.elem, '冰');
    assert.equal(r2.mech, 'AOE');
    assert.equal(r2.explicit, true);

    const r3 = ATOMIC_UTILS.extractOrthoTags('裂魂[暗/异变/穿盾真伤]');
    assert.equal(r3.form, '异变');
    assert.equal(r3.elem, '暗');
    assert.equal(r3.mech, '穿盾真伤');

    const r4 = ATOMIC_UTILS.extractOrthoTags('烈焰连劈[焰/劈砍/范围]');
    assert.equal(r4.form, '斩击');
    assert.equal(r4.elem, '火');
    assert.equal(r4.mech, 'AOE');
  });

  it('handles empty, nullish and non-ortho text without throwing', () => {
    for (const input of ['', null, undefined, '普通攻击', '[非词表内容]']) {
      const res = ATOMIC_UTILS.extractOrthoTags(input);
      assert.equal(res.form, null);
      assert.equal(res.elem, null);
      assert.equal(res.mech, null);
      assert.equal(res.explicit, false);
      assert.equal(res.rawTag, '');
    }
  });
});

describe('ATOMIC_UTILS.parseRollFormula', () => {
  it('parses d20 hit, crit, fumble, advantage/disadvantage and auto rolls', () => {
    const hit = ATOMIC_UTILS.parseRollFormula('d20(15)+4=19 vs AC16', '命中');
    assert.equal(hit.system, 'd20');
    assert.equal(hit.naturalRoll, 15);
    assert.equal(hit.total, 19);
    assert.equal(hit.vsType, 'AC');
    assert.equal(hit.targetVal, 16);
    assert.equal(hit.margin, 3);
    assert.equal(hit.outcome, 'hit');

    const crit = ATOMIC_UTILS.parseRollFormula('d20(20)+3=23 vs AC18', '暴击');
    assert.equal(crit.isNat20, true);
    assert.equal(crit.outcome, 'crit');

    const fumble = ATOMIC_UTILS.parseRollFormula('d20(1)+2=3 vs DC14', '大失败');
    assert.equal(fumble.isNat1, true);
    assert.equal(fumble.vsType, 'DC');
    assert.equal(fumble.targetVal, 14);
    assert.equal(fumble.outcome, 'fumble');

    const adv = ATOMIC_UTILS.parseRollFormula('d20(14)+优势3=17 vs AC15', '命中');
    assert.equal(adv.advantageDelta, 3);

    const dis = ATOMIC_UTILS.parseRollFormula('d20(10)-劣势3=7 vs AC15', '未命中');
    assert.equal(dis.advantageDelta, -3);
    assert.equal(dis.outcome, 'miss');

    const auto = ATOMIC_UTILS.parseRollFormula('免掷骰', '自动生效');
    assert.equal(auto.isAuto, true);
    assert.equal(auto.outcome, 'auto');
  });

  it('handles empty and malformed inputs without throwing', () => {
    for (const [f, r] of [['', ''], [null, undefined], ['???', '###']]) {
      const res = ATOMIC_UTILS.parseRollFormula(f, r);
      assert.equal(typeof res.outcome, 'string');
      assert.equal(res.system, 'd20');
    }
  });
});

describe('ATOMIC_UTILS.parseDamageBreakdown', () => {
  it('parses multi-part damage, healing plus sign and self-reflect markers', () => {
    const dmg = ATOMIC_UTILS.parseDamageBreakdown('12物理+4火');
    assert.equal(dmg.total, 16);
    assert.equal(dmg.isPlusSign, false);
    assert.equal(dmg.isSelfReflect, false);
    assert.deepEqual(toPlain(dmg.parts), [
      { val: 12, tag: '物理' },
      { val: 4, tag: '火' }
    ]);

    const heal = ATOMIC_UTILS.parseDamageBreakdown('+8恢复');
    assert.equal(heal.total, 8);
    assert.equal(heal.isPlusSign, true);

    const reflect = ATOMIC_UTILS.parseDamageBreakdown('敌自伤6');
    assert.equal(reflect.total, 6);
    assert.equal(reflect.isSelfReflect, true);
  });

  it('handles empty and non-numeric values safely', () => {
    for (const input of ['', null, undefined, '无伤害']) {
      const res = ATOMIC_UTILS.parseDamageBreakdown(input);
      assert.equal(res.total, 0);
      assert.deepEqual(toPlain(res.parts), []);
    }
  });
});

describe('ATOMIC_UTILS.parseQualityTier', () => {
  it('classifies all 5 quality tiers and falls back to 普通', () => {
    assert.deepEqual(toPlain(ATOMIC_UTILS.parseQualityTier('传说·星陨剑')), { tier: 4, label: '传说' });
    assert.deepEqual(toPlain(ATOMIC_UTILS.parseQualityTier('史诗特装步枪')), { tier: 3, label: '史诗' });
    assert.deepEqual(toPlain(ATOMIC_UTILS.parseQualityTier('稀有精铸长弓')), { tier: 2, label: '稀有' });
    assert.deepEqual(toPlain(ATOMIC_UTILS.parseQualityTier('精良战术匕首')), { tier: 1, label: '精良' });
    assert.deepEqual(toPlain(ATOMIC_UTILS.parseQualityTier('普通铁剑')), { tier: 0, label: '普通' });
    assert.deepEqual(toPlain(ATOMIC_UTILS.parseQualityTier('')), { tier: 0, label: '普通' });
    assert.deepEqual(toPlain(ATOMIC_UTILS.parseQualityTier(null)), { tier: 0, label: '普通' });
  });
});

describe('ATOMIC_UTILS.parseUnitStatusString', () => {
  it('parses swarm state, DOT, CC, buff and element tones', () => {
    const s1 = ATOMIC_UTILS.parseUnitStatusString('围攻·灼烧-3HP/轮·眩晕');
    assert.equal(s1.swarmState, 'siege');
    assert.equal(s1.tags.length, 3);
    assert.equal(s1.tags[0].kind, 'buff');
    assert.equal(s1.tags[1].kind, 'dot');
    assert.equal(s1.tags[1].dotDmg, 3);
    assert.equal(s1.tags[1].element, '火');
    assert.equal(s1.tags[2].kind, 'cc');

    const s2 = ATOMIC_UTILS.parseUnitStatusString('崩溃，中毒-2/轮');
    assert.equal(s2.swarmState, 'collapsed');
    assert.equal(s2.tags[1].kind, 'dot');
    assert.equal(s2.tags[1].element, '毒');
    assert.equal(s2.tags[1].toneKey, 'GREEN');
  });

  it('handles empty and nullish status strings safely', () => {
    for (const input of ['', null, undefined]) {
      assert.deepEqual(toPlain(ATOMIC_UTILS.parseUnitStatusString(input)), { swarmState: 'none', tags: [] });
    }
  });
});

describe('ATOMIC_UTILS.parseTimebarText', () => {
  it('splits time, location and weatherHint on half/full-width pipes', () => {
    const r1 = ATOMIC_UTILS.parseTimebarText('第3日 黄昏 | 灰烬哨站 | 细雨微风');
    assert.equal(r1.time, '第3日 黄昏');
    assert.equal(r1.loc, '灰烬哨站');
    assert.equal(r1.weatherHint, '细雨微风');

    const r2 = ATOMIC_UTILS.parseTimebarText('午夜｜旧城区石街');
    assert.equal(r2.time, '午夜');
    assert.equal(r2.loc, '旧城区石街');
    assert.equal(r2.weatherHint, '');
  });

  it('handles empty and nullish inputs safely', () => {
    for (const input of ['', null, undefined]) {
      assert.deepEqual(toPlain(ATOMIC_UTILS.parseTimebarText(input)), {
        time: '', loc: '', weatherHint: '', raw: ''
      });
    }
  });
});

describe('ATOMIC_UTILS.stripCampSuffix', () => {
  it('strips explicit camp suffixes while preserving form/class suffixes', () => {
    assert.equal(ATOMIC_UTILS.stripCampSuffix('艾琳娜 (友方)'), '艾琳娜');
    assert.equal(ATOMIC_UTILS.stripCampSuffix('黑骑士（敌方）'), '黑骑士');
    assert.equal(ATOMIC_UTILS.stripCampSuffix('巡逻卫兵 (ally)'), '巡逻卫兵');
    assert.equal(ATOMIC_UTILS.stripCampSuffix('艾琳娜 (黑化)'), '艾琳娜 (黑化)');
    assert.equal(ATOMIC_UTILS.stripCampSuffix('哥布林 (弓手)'), '哥布林 (弓手)');
    assert.equal(ATOMIC_UTILS.stripCampSuffix(''), '');
    assert.equal(ATOMIC_UTILS.stripCampSuffix(null), '');
  });
});

describe('MONO_KERNEL.getPal (CONTRACTS.md §2.1)', () => {
  it('provides full-color HD-2D presets and falls back to octopath_hd2d on unknown/missing id', () => {
    const defPal = MONO_KERNEL.getPal();
    assert.equal(defPal, MONO_KERNEL.PALETTES.octopath_hd2d);
    assert.equal(defPal.mode, 'hd2d_fullcolor');

    for (const id of ['octopath_hd2d', 'octopath_cinematic', 'octopath_dawn']) {
      const pal = MONO_KERNEL.getPal(id);
      assert.equal(pal, MONO_KERNEL.PALETTES[id]);
      assert.equal(pal.mode, 'hd2d_fullcolor');
      for (const key of ['K0', 'K1', 'K2', 'K3', 'RED', 'GOLD', 'CYAN', 'GREEN', 'VIOLET', 'OUTLINE', 'ELEM_RAMPS', 'STAND_MATS', 'DIORAMA']) {
        assert.ok(pal[key], `palette ${id} missing key ${key}`);
      }
    }

    for (const badId of [undefined, null, '', 'unknown_palette', 'mono_ink', 'bw_legacy']) {
      assert.equal(MONO_KERNEL.getPal(badId), MONO_KERNEL.PALETTES.octopath_hd2d);
    }
  });
});
