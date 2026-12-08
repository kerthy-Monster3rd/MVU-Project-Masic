/* ==================== L2a · MVU_COMBAT_PARSER (v8.0.0-atomic-aligned) ==================== */
/* 纯函数零 DOM 战斗解析器：复用 ATOMIC_UTILS，输出对齐 5 轴原子规范 + 22×3=66 变体 */

const MVU_COMBAT_PARSER = ((K, A, WA) => {
  const PARSER_VER = '8.1.0-atomic-aligned';
  const { safeInt, stripItemName, parseQualityTier, classifyWeaponWeight, ORTHO_AXES, extractOrthoTags, parseRollFormula, parseDamageBreakdown, parseBuffPool, parseUnitStatusString, classifyArchetype, inferBiomeAndAtmo } = A;
  const ITEM_MODE_LABELS = { self_apply: '自用补给', field_deploy: '场地部署', thrown_attack: '投掷辅助' };
  const STACK_STYLE_LABELS = { ordered: '整齐队列', scattered: '散乱群聚' };

  // === 2. 精细化二元世界域检测（清洗特定题材硬编码，聚焦 纯写实 vs 原生西幻） ===
  const DOMAIN_LABELS = { realistic: '纯写实', fantasy: '原生西幻' };
  const SUBTONE_LABELS = {
    cold_steel: '冷兵写实', modern_tactical: '现代战术', wilderness: '荒野搏杀',
    high_fantasy: '剑与魔法', dark_fantasy: '暗黑西幻'
  };

  const FANTASY_SIGNALS = [
    { w: 3, sub: 'high_fantasy', tag: '魔法体系', re: /魔法|法术|奥术|魔力|秘术|咏唱|魔导|法杖|魔杖|法球|魔晶|符文|结界/i },
    { w: 3, sub: 'high_fantasy', tag: '圣光神术', re: /圣光|圣辉|神术|圣骑士|牧师|圣愈|审判之光|神圣|圣殿/i },
    { w: 3, sub: 'high_fantasy', tag: '西幻生灵', re: /哥布林|史莱姆|兽人|巨龙|飞龙|狮鹫|精灵|矮人|食人魔|魔像|魔物|魔王|地牢/i },
    { w: 3, sub: 'dark_fantasy', tag: '暗黑亡灵', re: /亡灵|骷髅|死灵|幽影|幽灵|巫妖|吸血鬼|恶魔|诅咒|暗影|深渊/i },
    { w: 2, sub: 'high_fantasy', tag: '元素法术', re: /火球|烈焰术|冰霜|寒冰箭|冰锥|雷电术|天雷|连锁闪电|冰封/i },
    { w: 2, sub: 'dark_fantasy', tag: '正交奇幻素', re: /\[(?:[^\]\/]*\/)*(?:冰|雷|光|暗|精神|异变)(?:\/[^\]]*)*\]/ }
  ];
  const REALISTIC_SIGNALS = [
    { w: 3, sub: 'modern_tactical', tag: '现代枪械', re: /霰弹枪|步枪|手枪|左轮|冲锋枪|狙击枪|机枪|实弹|子弹|弹匣|口径|防爆盾|战术/i },
    { w: 3, sub: 'modern_tactical', tag: '写实爆破', re: /手雷|烟雾弹|闪光弹|绊雷|地雷|燃烧瓶|急救包|绷带|医护兵|警卫/i },
    { w: 2, sub: 'cold_steel',      tag: '冷兵战阵', re: /民兵|佣兵|匪首|强盗|暴徒|骑兵|长矛|重弩|战斧|铁剑|钢刀|盾牌|锁甲|板甲/i },
    { w: 2, sub: 'wilderness',      tag: '写实野兽', re: /野狼|灰狼|棕熊|猎犬|野猪|猛虎|荒原|林间|山道|营地/i }
  ];

  function detectWorldDomain(probeText, explicitDomain) {
    const s = String(probeText || '');
    let fanScore = 0, realScore = 0;
    const signals = [];
    const subVotes = { cold_steel: 0, modern_tactical: 0, wilderness: 0, high_fantasy: 0, dark_fantasy: 0 };

    for (const sig of FANTASY_SIGNALS) {
      if (sig.re.test(s)) { fanScore += sig.w; subVotes[sig.sub] += sig.w; signals.push(`+${sig.w}:${sig.tag}`); }
    }
    for (const sig of REALISTIC_SIGNALS) {
      if (sig.re.test(s)) { realScore += sig.w; subVotes[sig.sub] += sig.w; signals.push(`+${sig.w}:${sig.tag}`); }
    }

    let worldDomain = 'realistic';
    if (explicitDomain === 'realistic' || explicitDomain === 'fantasy') {
      worldDomain = explicitDomain;
    } else {
      worldDomain = fanScore > realScore ? 'fantasy' : 'realistic';
    }

    let domainSubTone = worldDomain === 'fantasy'
      ? (subVotes.dark_fantasy > subVotes.high_fantasy ? 'dark_fantasy' : 'high_fantasy')
      : (subVotes.modern_tactical >= subVotes.cold_steel && subVotes.modern_tactical >= subVotes.wilderness && subVotes.modern_tactical > 0
        ? 'modern_tactical'
        : (subVotes.wilderness > subVotes.cold_steel ? 'wilderness' : 'cold_steel'));

    const totalScore = fanScore + realScore;
    const confidence = totalScore === 0 ? 0.5 : K.clamp(Math.abs(fanScore - realScore) / Math.max(1, totalScore), 0.5, 1);
    return {
      worldDomain,
      worldDomainLabel: DOMAIN_LABELS[worldDomain],
      domainSubTone,
      domainSubToneLabel: SUBTONE_LABELS[domainSubTone],
      fanScore, realScore,
      confidence: Number(confidence.toFixed(2)),
      signals: signals.slice(0, 5)
    };
  }

  // === 3. 攻击类型代表 → 标志武器原型映射表 ===
  const WEAPON_ARCHETYPES = {
    blade_sword:    { label: '剑·弧斩', form: '斩击', trajectory: 'close_slash',       material: 'steel',         cadence: 'standard',     toneKey: 'RED',  iconKey: 'sword' },
    blade_saber:    { label: '刀·快斩', form: '斩击', trajectory: 'cross_slash',       material: 'steel',         cadence: 'snap',         toneKey: 'RED',  iconKey: 'sword' },
    blade_axe:      { label: '斧·重劈', form: '斩击', trajectory: 'close_slash',       material: 'steel',         cadence: 'heavy_charge', toneKey: 'RED',  iconKey: 'axe' },
    pierce_spear:   { label: '矛·直刺', form: '穿刺', trajectory: 'linear_thrust',     material: 'steel',         cadence: 'snap',         toneKey: 'GOLD', iconKey: 'spear' },
    pierce_rapier:  { label: '细剑·迅刺', form: '穿刺', trajectory: 'rapier_thrust',   material: 'steel',         cadence: 'snap',         toneKey: 'GOLD', iconKey: 'sword' },
    blunt_hammer:   { label: '锤·重砸', form: '钝击', trajectory: 'hammer_smash',      material: 'kinetic_shock', cadence: 'heavy_charge', toneKey: 'GOLD', iconKey: 'hammer' },
    blunt_fist:     { label: '拳·气爆', form: '钝击', trajectory: 'point_burst',       material: 'kinetic_shock', cadence: 'snap',         toneKey: 'RED',  iconKey: 'relic' },
    shot_bow:       { label: '弓·羽箭', form: '射击', trajectory: 'arrow_shot',        material: 'steel',         cadence: 'standard',     toneKey: 'GOLD', iconKey: 'bow' },
    shot_crossbow:  { label: '弩·重矢', form: '射击', trajectory: 'crossbow_bolt',     material: 'steel',         cadence: 'snap',         toneKey: 'GOLD', iconKey: 'crossbow' },
    shot_firearm:   { label: '枪·实弹', form: '射击', trajectory: 'ballistic_scatter', material: 'steel',         cadence: 'snap',         toneKey: 'GOLD', iconKey: 'gun' },
    shot_staff:     { label: '杖·魔弹', form: '射击', trajectory: 'arcane_bolt',       material: 'thermal_flame', cadence: 'standard',     toneKey: 'RED',  iconKey: 'staff' },
    barrage_arrows: { label: '箭雨齐射', form: '弹幕', trajectory: 'arrow_volley',     material: 'steel',         cadence: 'standard',     toneKey: 'GOLD', iconKey: 'bow' },
    barrage_thrown: { label: '投掷抛射', form: '弹幕', trajectory: 'arc_lob',          material: 'thermal_smoke', cadence: 'delayed_burst',toneKey: 'RED',  iconKey: 'grenade' },
    barrage_gunfire:{ label: '枪火扫射', form: '弹幕', trajectory: 'ballistic_scatter',material: 'steel',         cadence: 'snap',         toneKey: 'GOLD', iconKey: 'gun' },
    barrage_spell:  { label: '法术齐射', form: '弹幕', trajectory: 'multi_beam',       material: 'holy_light',    cadence: 'standard',     toneKey: 'GOLD', iconKey: 'staff' },
    shield_tower:   { label: '盾·铁壁', form: '护盾', trajectory: 'wrap_shield',       material: 'steel',         cadence: 'snap',         toneKey: 'CYAN', iconKey: 'shield' },
    shield_ward:    { label: '法·穹盾', form: '护盾', trajectory: 'wrap_shield',       material: 'holy_light',    cadence: 'snap',         toneKey: 'CYAN', iconKey: 'staff' },
    heal_bandage:   { label: '药·急救', form: '治疗', trajectory: 'support_beam',      material: 'kinetic_shock', cadence: 'standard',     toneKey: 'GREEN',iconKey: 'flask' },
    heal_holy:      { label: '光·圣愈', form: '治疗', trajectory: 'support_beam',      material: 'holy_light',    cadence: 'standard',     toneKey: 'GREEN',iconKey: 'staff' },
    ctrl_tether:    { label: '链锤·弧甩', form: '控制', trajectory: 'tether_lash',       material: 'kinetic_shock', cadence: 'snap',         toneKey: 'GOLD', iconKey: 'trap' },
    ctrl_rune:      { label: '印·定格', form: '控制', trajectory: 'status_seal',       material: 'cryo_shard',    cadence: 'snap',         toneKey: 'CYAN', iconKey: 'staff' },
    warp_rift:      { label: '暗·异变', form: '异变', trajectory: 'shadow_rend',       material: 'shadow_void',   cadence: 'snap',         toneKey: 'VIOLET',iconKey: 'relic' }
  };

  // 批次 1：冷兵近战 7 大类 × 3 变体 = 21 变体注册表（后续批次直接按同结构追加远程与功能大类）
  const WEAPON_VARIANTS = {
    blade_sword: [
      { id: 'sword_knight',     label: '骑士长剑',   isDefault: true,  re: /骑士剑|长剑|直剑|银剑|圣剑/ },
      { id: 'sword_greatsword', label: '双手巨剑',   isDefault: false, re: /巨剑|双手剑|大剑|重剑|斩龙剑|阔大剑/ },
      { id: 'sword_broadsword', label: '宽刃阔剑',   isDefault: false, re: /阔剑|宽剑|斩铁剑|短重剑|军刀剑/ }
    ],
    blade_saber: [
      { id: 'saber_scimitar',   label: '弯刀·雁翎',  isDefault: true,  re: /弯刀|马刀|雁翎刀|大刀|斩马刀|柳叶刀|环首刀/ },
      { id: 'saber_katana',     label: '武士刀·太刀',isDefault: false, re: /武士刀|太刀|打刀|野太刀|居合|浪人刀|忍刀|胁差/ },
      { id: 'saber_tangdao',    label: '唐刀·直刀',  isDefault: false, re: /唐刀|横刀|陌刀|直刀|仪刀|障刀|苗刀/ }
    ],
    blade_axe: [
      { id: 'axe_crescent',     label: '新月战斧',   isDefault: true,  re: /战斧|手斧|板斧|钩斧|单刃斧/ },
      { id: 'axe_double',       label: '双刃巨斧',   isDefault: false, re: /双刃斧|双头斧|巨斧|狂战斧|双面斧|重斧/ },
      { id: 'axe_scythe',       label: '长柄战镰',   isDefault: false, re: /战镰|死神镰|巨镰|镰刀|钩镰|长镰|镰/ }
    ],
    pierce_spear: [
      { id: 'spear_willow',     label: '柳叶红缨枪', isDefault: true,  re: /红缨枪|长矛|战矛|短枪|铁枪|银枪|标枪/ },
      { id: 'spear_lance',      label: '骑士骑枪',   isDefault: false, re: /骑枪|长骑枪|冲锋枪|马枪|重枪|龙枪|长枪/ },
      { id: 'spear_halberd',    label: '方天长戟',   isDefault: false, re: /长戟|方天画戟|画戟|战戟|钩戟|重戟|戟/ }
    ],
    pierce_rapier: [
      { id: 'rapier_cup',       label: '碗手细剑',   isDefault: true,  re: /细剑|刺剑|西洋剑|决斗剑/ },
      { id: 'rapier_dagger',    label: '双持匕首',   isDefault: false, re: /匕首|短刃|双匕|苦无|袖剑|暗刃|短刺/ },
      { id: 'rapier_estoc',     label: '三棱破甲刺', isDefault: false, re: /破甲刺|三棱刺|重刺剑|穿甲剑|锥剑/ }
    ],
    blunt_hammer: [
      { id: 'hammer_maul',      label: '八角重钢锤', isDefault: true,  re: /重锤|战锤|大锤|铁锤|攻城锤/ },
      { id: 'hammer_mace',      label: '钉头狼牙棒', isDefault: false, re: /狼牙棒|钉头锤|晨星锤|骨朵|铁棒|重棍|长棍/ },
      { id: 'hammer_holy',      label: '雕纹圣锤',   isDefault: false, re: /圣锤|战槌|审判锤|金锤|骑士锤|神锤|裁决锤/ }
    ],
    blunt_fist: [
      { id: 'fist_gauntlet',    label: '重钢拳套',   isDefault: true,  re: /铁拳|拳套|重拳|直拳|勾拳|钢拳/ },
      { id: 'fist_claw',        label: '利爪拳刃',   isDefault: false, re: /拳刃|指虎|爪套|钢爪|利爪|猫爪|狼爪|钩爪/ },
      { id: 'fist_monk',        label: '缠布武僧拳', isDefault: false, re: /武僧|绷带|缠布|掌风|铁掌|八卦掌|劈掌|气功|寸劲/ }
    ],
    // 批次 2：远程射击与弹幕 8 大类 × 3 变体 = 24 变体
    shot_bow: [
      { id: 'bow_recurve',      label: '反曲长弓',   isDefault: true,  re: /反曲弓|长弓|木弓|精灵弓|弓箭/ },
      { id: 'bow_short',        label: '猎人短弓',   isDefault: false, re: /短弓|猎弓|游侠弓|轻弓|角弓/ },
      { id: 'bow_compound',     label: '重型复合大弓',isDefault: false, re: /复合弓|大弓|重弓|战弓|滑轮弓|铁胎弓/ }
    ],
    shot_crossbow: [
      { id: 'xbow_heavy',       label: '重钢机械弩', isDefault: true,  re: /重弩|机械弩|攻城弩|钢弩|破甲弩/ },
      { id: 'xbow_hand',        label: '单手袖弩',   isDefault: false, re: /袖弩|手弩|轻弩|短弩|暗弩|腕弩/ },
      { id: 'xbow_repeater',    label: '连发诸葛弩', isDefault: false, re: /连弩|诸葛弩|连发弩|盒弩|机关弩/ }
    ],
    shot_firearm: [
      { id: 'gun_revolver',     label: '战术左轮',   isDefault: true,  re: /左轮|手枪|火铳|转轮/ },
      { id: 'gun_rifle',        label: '长管步枪',   isDefault: false, re: /步枪|狙击枪|栓动|卡宾枪|火绳枪|滑膛枪|燧发枪/ },
      { id: 'gun_shotgun',      label: '锯短霰弹枪', isDefault: false, re: /霰弹枪|散弹枪|双管枪|喷子|短管枪/ }
    ],
    shot_staff: [
      { id: 'staff_crescent',   label: '弯月法杖',   isDefault: true,  re: /法杖|弯月杖|长杖|橡木杖|星纹杖/ },
      { id: 'staff_tome',       label: '悬浮法典',   isDefault: false, re: /法典|魔导书|法书|魔法书|圣典|典籍|卷轴/ },
      { id: 'staff_scepter',    label: '棱晶权杖',   isDefault: false, re: /权杖|魔杖|短杖|圣杖|宝石杖|水晶杖/ }
    ],
    barrage_arrows: [
      { id: 'volley_feathered', label: '羽箭齐射',   isDefault: true,  re: /羽箭|箭雨|箭矢齐射|万箭/ },
      { id: 'volley_fire',      label: '火箭齐射',   isDefault: false, re: /火箭|火矢|燃箭|焰箭|流火箭雨/ },
      { id: 'volley_pierce',    label: '穿甲钢矢雨', isDefault: false, re: /钢矢|破甲箭|重箭雨|铁箭|穿甲矢/ }
    ],
    barrage_thrown: [
      { id: 'thrown_grenade',   label: '黑火药手雷', isDefault: true,  re: /手雷|炸弹|爆弹|震爆弹|手榴弹|炮弹/ },
      { id: 'thrown_molotov',   label: '燃烧油瓶',   isDefault: false, re: /燃烧瓶|燃烧油瓶|火油瓶|油瓶|火焰瓶|燃瓶|火酒瓶/ },
      { id: 'thrown_flask',     label: '炼金毒瓶',   isDefault: false, re: /毒瓶|酸液瓶|炼金瓶|炼金弹|腐蚀瓶|毒气弹/ }
    ],
    barrage_gunfire: [
      { id: 'gunfire_smg',      label: '冲锋枪点射', isDefault: true,  re: /冲锋枪|点射|连射|速射|自动步枪/ },
      { id: 'gunfire_mg',       label: '重机枪压制', isDefault: false, re: /重机枪|机枪|加特林|火力压制|压制扫射/ },
      { id: 'gunfire_buckshot', label: '霰弹扇面',   isDefault: false, re: /霰弹扇面|霰弹扫射|散弹轰击|鹿弹|霰弹齐射/ }
    ],
    barrage_spell: [
      { id: 'spell_crescent',   label: '月牙光波',   isDefault: true,  re: /月牙|光波|能量波|法术齐射|魔导齐射/ },
      { id: 'spell_star',       label: '追踪星弹',   isDefault: false, re: /星弹|星辰|星芒|奥术飞弹|魔法飞弹|光弹/ },
      { id: 'spell_icicle',     label: '棱面冰刃雨', isDefault: false, re: /冰刃|冰锥雨|晶刃|冰风暴|霜刃|光剑雨/ }
    ],
    // 批次 3：防御、治疗、控制与异变 7 大类 × 3 变体 = 21 变体（累计 22×3=66 变体完备）
    shield_tower: [
      { id: 'shield_kite',       label: '纹章鸢盾',   isDefault: true,  re: /鸢盾|骑士盾|纹章盾|铁壁|架盾|盾牌/ },
      { id: 'shield_tower_rect', label: '巨型方塔盾', isDefault: false, re: /塔盾|方盾|重盾|防爆盾|壁垒盾|巨盾/ },
      { id: 'shield_buckler',    label: '铆钉圆盾',   isDefault: false, re: /圆盾|小圆盾|手盾|木圆盾|维京盾|圆铁盾/ }
    ],
    shield_ward: [
      { id: 'ward_rhombus',      label: '秘银菱盾',   isDefault: true,  re: /秘银盾|菱盾|穹盾|法盾|护罩|结界/ },
      { id: 'ward_hex',          label: '六角奥术盾', isDefault: false, re: /奥术盾|六角盾|符文盾|魔导屏障|法阵盾|魔力屏障/ },
      { id: 'ward_wings',        label: '圣光翼盾',   isDefault: false, re: /圣光盾|翼盾|圣盾|天使盾|神圣屏障|羽翼盾/ }
    ],
    heal_bandage: [
      { id: 'heal_pack',         label: '战地绷带',   isDefault: true,  re: /绷带|包扎|急救|止血|医疗包|战地救护/ },
      { id: 'heal_potion',       label: '急救药剂瓶', isDefault: false, re: /药剂|药水|生命药|红药|治疗药|饮用/ },
      { id: 'heal_syringe',      label: '肾上腺注射器',isDefault: false, re: /注射|针剂|强心针|肾上腺|兴奋剂|血清/ }
    ],
    heal_holy: [
      { id: 'holy_cross',        label: '圣光大十字', isDefault: true,  re: /圣愈|圣光愈合|圣疗|治疗术|圣光治疗|愈合/ },
      { id: 'holy_chalice',      label: '圣水洗礼杯', isDefault: false, re: /圣水|圣杯|洗礼|甘露|祝福之杯/ },
      { id: 'holy_hymn',         label: '颂歌光环',   isDefault: false, re: /颂歌|赞美诗|圣歌|神恩|光环治疗|福音/ }
    ],
    ctrl_tether: [
      { id: 'tether_flail',      label: '尖刺流星锤', isDefault: true,  re: /流星锤|链锤|铁链重锤|链球|锁链锤/ },
      { id: 'tether_kusarigama', label: '倒钩锁镰',   isDefault: false, re: /锁镰|钩链|链镰|飞镰|钩索|锁钩/ },
      { id: 'tether_net',        label: '捕兽铁网索', isDefault: false, re: /捕网|铁网|渔网|束缚网|绳网|套索|网索/ }
    ],
    ctrl_rune: [
      { id: 'rune_lock',         label: '八角铁锁扣', isDefault: true,  re: /锁扣|定格|封锁|禁锢|封印|符文定身/ },
      { id: 'rune_ice_cage',     label: '极冰晶牢',   isDefault: false, re: /冰封|冰牢|冻结|寒冰定身|冰晶牢|霜冻/ },
      { id: 'rune_vines',        label: '荆棘藤蔓缚', isDefault: false, re: /藤蔓|荆棘|缠绕|根须|树藤|自然束缚|木缚/ }
    ],
    warp_rift: [
      { id: 'warp_claws',        label: '虚空三裂爪', isDefault: true,  re: /裂爪|幽影爪|暗影爪|虚空爪|撕裂/ },
      { id: 'warp_eye',          label: '猩红魔眼裂隙',isDefault: false, re: /魔眼|邪眼|诅咒|深渊凝视|暗影弹反|因果|凝视/ },
      { id: 'warp_fracture',     label: '空间错位斩', isDefault: false, re: /空间斩|错位|次元斩|裂隙斩|改写|虚空斩/ }
    ]
  };

  const VARIANT_INDEX = new Map();
  for (const [wKey, list] of Object.entries(WEAPON_VARIANTS)) {
    for (const item of list) VARIANT_INDEX.set(item.id, { weaponKey: wKey, ...item });
  }

  function findWeaponVariantOwner(variantId) {
    const vid = String(variantId || '');
    if (vid && typeof WA.findActiveWeaponVariant === 'function') {
      const custom = WA.findActiveWeaponVariant(vid);
      if (custom) return { weaponKey: custom.parentWeaponKey || 'blade_sword', id: custom.id, label: custom.label, isCustom: true, customVariant: custom };
    }
    return VARIANT_INDEX.get(vid) || null;
  }

  function resolveWeaponVariant(weaponKey, probeText, worldDomain, beatSeed = 0) {
    const s = String(probeText || '');
    if (typeof WA.getActiveWeaponVariants === 'function') {
      const customList = WA.getActiveWeaponVariants(weaponKey);
      for (const cv of customList) {
        if (cv && cv.re && cv.re.test(s)) {
          return { id: cv.id, label: cv.label, explicit: true, isCustom: true, customVariant: cv };
        }
      }
    }
    const list = WEAPON_VARIANTS[weaponKey];
    if (!Array.isArray(list) || !list.length) return { id: '', label: '', explicit: false };
    // 先匹配非默认特征变体，再匹配基准变体
    for (const item of list) {
      if (!item.isDefault && item.re && item.re.test(s)) return { id: item.id, label: item.label, explicit: true };
    }
    for (const item of list) {
      if (item.isDefault && item.re && item.re.test(s)) return { id: item.id, label: item.label, explicit: true };
    }
    // 未显式指名时按默认型兜底（explicit=false 允许无放回牌库同场防重轮换）
    const def = list.find(x => x.isDefault) || list[0];
    if (worldDomain === 'fantasy' && weaponKey === 'blunt_hammer' && /圣|光|骑士/.test(s)) {
      const holy = list.find(x => x.id === 'hammer_holy');
      if (holy) return { id: holy.id, label: holy.label, explicit: true };
    }
    return { id: def.id, label: def.label, explicit: false };
  }

  const RE_POLEARM_GUN = /(?:长|战|标|骑|铁|钢|短|投|刺|银|红缨|龙|马|重)枪/;
  const RE_FIREARM_CTX = /霰弹|步枪|手枪|左轮|冲锋枪|机枪|狙击|火枪|枪管|枪械|弹匣|弹药|口径|实弹|点射|扫射|连射|枪击|火器|火铳/;

  function resolveWeaponArchetype(form, probeText, worldDomain) {
    const s = String(probeText || '');
    const isFantasy = worldDomain === 'fantasy';
    const isFirearm = RE_FIREARM_CTX.test(s) && !RE_POLEARM_GUN.test(s);
    const isCrossbow = /弩|连弩|重弩|手弩/.test(s);
    const isBow = /弓|箭|箭矢|箭雨|火矢|钢矢|穿甲矢/.test(s) && !isCrossbow;
    const isStaff = isFantasy && /法杖|魔杖|权杖|法典|魔导书|法书|圣典|典籍|卷轴|法术|魔法|火球|寒冰箭|奥术|圣光|咏唱|魔导/.test(s);
    const isAxe = /斧|镰/.test(s);
    const isSaber = /刀|匕首|弯刀|短刃|爪|咬|抓/.test(s);
    const isSword = /剑|大剑|长剑|重剑/.test(s);
    const isRapier = /细剑|刺剑|短刺|匕首|双匕|苦无|袖剑|破甲刺|三棱刺|穿甲剑|锥剑/.test(s);
    const isSpear = RE_POLEARM_GUN.test(s) || /矛|戟|标枪/.test(s);
    const isHammer = /锤|槌|棒|棍|砸|碾|崩|踏/.test(s);
    const isFlail = /链锤|流星锤|铁链|锁链|鞭索/.test(s);
    const isFist = /拳|掌|肘|膝|踢|摔|盾击|搏|指虎|爪套|钢爪|寸劲/.test(s);
    const isThrown = /手雷|炸弹|爆弹|手榴弹|燃烧瓶|燃烧油瓶|火油瓶|油瓶|火焰瓶|烟雾弹|飞刀|投斧|毒瓶|酸液瓶|炼金瓶|腐蚀瓶|毒气弹|投掷|抛投|抛射|陷阱|绊雷/.test(s);
    const isTether = /锁链|铁链|长鞭|甩鞭|绳索|捕网|铁网|渔网|束缚网|套索|网索|锁镰|钩链|链镰|飞镰|钩索|锁钩/.test(s);

    if (form === '射击') {
      if (isCrossbow) return 'shot_crossbow';
      if (isStaff && !/弓/.test(s)) return 'shot_staff';
      if (isBow) return 'shot_bow';
      if (isFirearm) return 'shot_firearm';
      if (isStaff) return 'shot_staff';
      return isFantasy ? 'shot_bow' : 'shot_firearm';
    }
    if (form === '弹幕') {
      if (isBow || isCrossbow) return 'barrage_arrows';
      if (isThrown) return 'barrage_thrown';
      if (isFirearm) return 'barrage_gunfire';
      if (isFantasy) return 'barrage_spell';
      return 'barrage_arrows';
    }
    if (form === '斩击') {
      if (isAxe) return 'blade_axe';
      if (isSaber && !isSword) return 'blade_saber';
      return 'blade_sword';
    }
    if (form === '穿刺') {
      if (isRapier && !isSpear) return 'pierce_rapier';
      return 'pierce_spear';
    }
    if (form === '钝击') {
      if (isFlail) return 'ctrl_tether';
      if (isFist && !isHammer) return 'blunt_fist';
      return 'blunt_hammer';
    }
    if (form === '护盾') return (isFantasy && (/秘银盾|菱盾|穹盾|法盾|护罩|结界|奥术盾|六角盾|符文盾|魔导屏障|圣光盾|翼盾|圣盾|天使盾|神圣屏障/.test(s) || !/铁壁|塔盾|方盾|重盾|防爆盾|圆盾|鸢盾|盾牌/.test(s))) ? 'shield_ward' : 'shield_tower';
    if (form === '治疗') return (isFantasy && !/绷带|急救|包扎|药剂|药水|生命药|红药|治疗药|止血|注射|针剂|强心针|肾上腺|血清|医疗包/.test(s)) ? 'heal_holy' : 'heal_bandage';
    if (form === '召唤') return isFantasy ? 'barrage_spell' : 'barrage_arrows';
    if (form === '控制') return (isFlail || isTether) ? 'ctrl_tether' : ((isFantasy || /冰封|冰牢|冻结|藤蔓|荆棘|缠绕|封印|锁扣|定格|禁锢/.test(s)) ? 'ctrl_rune' : 'ctrl_tether');
    if (form === '异变') return isFantasy ? 'warp_rift' : 'pierce_rapier';

    // 未显式指定 form 时按武器词根直推（链锤优先于普通重锤）
    if (isCrossbow) return 'shot_crossbow';
    if (isBow) return 'shot_bow';
    if (isFirearm) return 'shot_firearm';
    if (isThrown) return 'barrage_thrown';
    if (isStaff) return 'shot_staff';
    if (isFlail || isTether) return 'ctrl_tether';
    if (isSpear) return 'pierce_spear';
    if (isAxe) return 'blade_axe';
    if (isSaber) return 'blade_saber';
    if (isSword) return 'blade_sword';
    if (isHammer) return 'blunt_hammer';
    if (isFist) return 'blunt_fist';
    return null;
  }

  const UNIVERSAL_SEMANTIC_RULES = [
    { id: 'heal',      form: '治疗', elem: '无', topology: 'support',        re: /治疗|治愈|愈合|回血|止血|急救|包扎|绷带|药剂|药水|注射|解毒|恢复|再生|圣愈/i },
    { id: 'shield',    form: '护盾', elem: '无', topology: 'support',        re: /护盾|护罩|屏障|结界|铁壁|格挡姿态|架盾|防爆盾|防御姿态|援护|塔盾/i },
    { id: 'control',   form: '控制', elem: '无', topology: 'status_control', re: /眩晕|束缚|缴械|嘲讽|震慑|威慑|压制射击|破甲标记|驱散|定身|禁锢|封锁|冰封/i },
    { id: 'warp',      form: '异变', elem: '暗', topology: 'attack',         re: /弹反|因果|改写|诅咒|暗影侵蚀|裂隙/i },
    { id: 'shot',      form: '射击', elem: '无', topology: 'attack',         re: /霰弹|散射|枪火|点射|扫射|连射|左轮|步枪|手枪|机枪|火枪|子弹|射击|枪击|狙击|拉弓|射箭|箭射|弩射|重弩|连弩|手弩|长弓|短弓|火球|寒冰箭/i },
    { id: 'barrage',   form: '弹幕', elem: '无', topology: 'attack',         re: /箭雨|齐射|弹幕|飞刀|飞斧|投掷|标枪|手雷|炸弹|燃烧瓶|烟雾弹|毒气弹|爆破|炮击/i },
    { id: 'pierce',    form: '穿刺', elem: '无', topology: 'attack',         re: /突刺|穿刺|贯通|刺击|枪刺|矛刺|剑刺|刺刀|穿心|戳/i },
    { id: 'blunt',     form: '钝击', elem: '无', topology: 'attack',         re: /直拳|勾拳|肘击|膝撞|扫堂腿|拳压|掌风|铁拳|盾击|猛击|搏击|摔投|裂地|震击|重砸|猛砸|粉碎|碾压|重锤|战锤|撞击|践踏|钝击|俯冲/i },
    { id: 'slash',     form: '斩击', elem: '无', topology: 'attack',         re: /重斩|劈砍|挥砍|斩击|横扫|拔刀|居合|连斩|裂爪|撕咬|猛扑|利爪|匕首|战斧|巨斧|镰|斩/i }
  ];

  const ELEM_LEXEMES = [
    { elem: '火', re: /烈焰|炽炎|火焰|火球|爆燃|焚烧|灼烧|燃爆|燃烧瓶|火药|手雷|炸弹|爆破/i },
    { elem: '冰', re: /寒冰|冰霜|冰刺|冰锥|冻结|极寒|冰封|霜冻/i },
    { elem: '雷', re: /雷霆|天雷|落雷|电弧|闪电|雷电|高压电|雷击/i },
    { elem: '毒', re: /剧毒|毒液|毒雾|毒气|腐蚀|酸液|毒针|毒镖|瘟疫|瘴气/i },
    { elem: '光', re: /圣光|圣辉|审判|神圣|耀斑|净世|圣愈/i },
    { elem: '暗', re: /暗影|幽影|死灵|亡灵|诅咒|虚空|深渊|噬魂/i },
    { elem: '精神', re: /精神|心灵|恐惧|噩梦|震慑|威慑|理智/i }
  ];

  const ELEM_TO_MATERIAL = {
    '无':  { realistic: 'steel',         fantasy: 'steel',         toneKey: null },
    '火':  { realistic: 'thermal_smoke', fantasy: 'thermal_flame', toneKey: 'RED' },
    '冰':  { realistic: 'steel',         fantasy: 'cryo_shard',    toneKey: 'CYAN' },
    '雷':  { realistic: 'kinetic_shock', fantasy: 'voltaic_arc',   toneKey: 'CYAN' },
    '毒':  { realistic: 'caustic_mist',  fantasy: 'caustic_mist',  toneKey: 'GREEN' },
    '光':  { realistic: 'steel',         fantasy: 'holy_light',    toneKey: 'GOLD' },
    '暗':  { realistic: 'kinetic_shock', fantasy: 'shadow_void',   toneKey: 'VIOLET' },
    '精神':{ realistic: 'kinetic_shock', fantasy: 'shadow_void',   toneKey: 'VIOLET' }
  };

  const INTENSITY_PROFILES = [
    { tier: 0, key: 'graze',     label: '刮擦', scale: 0.70, debris: 4,  knock: 3,  lift: 0, shake: 0, stopMs: 0,  invMs: 0,  scar: false, speedLines: false },
    { tier: 1, key: 'normal',    label: '常规', scale: 0.96, debris: 7,  knock: 7,  lift: 1, shake: 2, stopMs: 38, invMs: 0,  scar: false, speedLines: false },
    { tier: 2, key: 'heavy',     label: '重创', scale: 1.18, debris: 11, knock: 11, lift: 2, shake: 4, stopMs: 68, invMs: 0,  scar: true,  speedLines: true  },
    { tier: 3, key: 'devastate', label: '斩杀', scale: 1.30, debris: 15, knock: 14, lift: 3, shake: 5, stopMs: 92, invMs: 65, scar: true,  speedLines: true  }
  ];

  function parseRoundHeader(roundRaw, initRaw) {
    const rText = String(roundRaw || '').trim(), iText = String(initRaw || '').trim(), merged = `${rText} ${iText}`.trim();
    const rMatch = rText.match(/R\s*0*(\d+)|第\s*(\d+)\s*回合/i), roundNum = rMatch ? safeInt(rMatch[1] || rMatch[2], 1) : 1;
    let initiativeSide = 'neutral';
    if (/我方先攻|主角先攻|友方先攻|先手/.test(merged)) initiativeSide = 'ally';
    else if (/敌方先攻|敌人先攻|后手|敌先攻/.test(merged)) initiativeSide = 'foe';
    const tag = `R${String(roundNum).padStart(2, '0')}`; return { num: roundNum, tag, roundNum, roundTag: tag, initiativeSide, initiativeLabel: initiativeSide === 'ally' ? '我方先攻' : (initiativeSide === 'foe' ? '敌方先攻' : '') };
  }

  function parseItemProfile(actorObj, statData, moveText, isHero = false) {
    const stat = K.isObj(statData) ? statData : {};
    const codex = K.isObj(stat['器物志']) ? stat['器物志'] : {}, bag = K.isObj(stat['道具']) ? stat['道具'] : {};
    const skills = K.isObj(stat['技能']) ? stat['技能'] : {}, buffs = K.isObj(stat['状态Buff']) ? stat['状态Buff'] : {};
    const move = String(moveText || '').trim();
    let rawItem = '', pureName = '', descParts = [], stockQty = null;

    const moveSplit = /[·•]/.test(move) ? move.split(/[·•]/)[0].trim() : '';
    const matchMoveKey = (pk) => Boolean(pk && move && (move.includes(pk) || pk.includes(move) || (moveSplit && (moveSplit.includes(pk) || pk.includes(moveSplit)))));

    if (isHero) {
      // 完整链条检索：器物志 -> 技能 -> 道具 -> 状态Buff（支持 奇物名·招式 拆分）
      for (const [ck, cv] of Object.entries(codex)) {
        const pk = stripItemName(ck);
        if (matchMoveKey(pk)) { rawItem = ck; pureName = pk; descParts.push(String(cv)); break; }
      }
      if (!pureName) {
        for (const [sk, sv] of Object.entries(skills)) {
          const pk = stripItemName(sk);
          if (matchMoveKey(pk)) { rawItem = sk; pureName = pk; descParts.push(String(sv)); break; }
        }
      }
      for (const [bk, qty] of Object.entries(bag)) {
        const pk = stripItemName(bk);
        if ((pureName && pk === pureName) || (!pureName && matchMoveKey(pk))) {
          if (!pureName) { rawItem = bk; pureName = pk; }
          else if (!/【/.test(rawItem) && /【/.test(bk)) rawItem = bk;
          stockQty = Number.isFinite(Number(qty)) ? Number(qty) : null;
          const noteM = bk.match(/[（(]([^）)]+)[）)]/);
          if (noteM && noteM[1] && !/详见/.test(noteM[1])) descParts.push(noteM[1].trim());
          break;
        }
      }
      if (pureName) {
        if (codex[pureName] && !descParts.includes(String(codex[pureName]))) descParts.push(String(codex[pureName]));
        if (skills[pureName] && !descParts.includes(String(skills[pureName]))) descParts.push(String(skills[pureName]));
        if (buffs[pureName]) descParts.push(String(buffs[pureName]));
      }
      if (!pureName && K.isObj(actorObj)) {
        let rawWeapon = String(actorObj['当前武器'] || '').trim();
        if (/^无(?:\(|（|$)/.test(rawWeapon)) rawWeapon = '';
        const wp = stripItemName(rawWeapon);
        if (wp) {
          pureName = wp; rawItem = rawWeapon;
          for (const bk of Object.keys(bag)) {
            if (stripItemName(bk) === wp) {
              const noteM = bk.match(/[（(]([^）)]+)[）)]/);
              if (noteM && noteM[1] && !/详见/.test(noteM[1])) descParts.push(noteM[1].trim());
              break;
            }
          }
          if (codex[wp]) descParts.push(String(codex[wp]));
        }
      }
    }
    if (!pureName && /【[^】]+】|手雷|燃烧瓶|烟雾弹|闪光弹|毒气弹|炸弹|地雷|绊雷|陷阱|捕兽夹|药剂|药水|急救|解毒剂|绷带|注射|飞刀|投斧|标枪/.test(move)) {
      rawItem = move;
      const clean = move.replace(/^(?:投掷|抛投|扔出|饮用|注射|激活|布设|部署|引爆|使用|甩出)/, '').trim();
      pureName = stripItemName(clean || move);
    }
    if (!pureName && WA && typeof WA.getActiveItems === 'function') {
      const wpItems = WA.getActiveItems() || [];
      for (const it of wpItems) {
        if (it && it.re && it.re.test(move)) {
          rawItem = it.name || it.label || move;
          pureName = stripItemName(rawItem);
          break;
        }
      }
    }
    if (!pureName) return null;

    const desc = descParts.join(' | '), combined = `${rawItem} ${desc} ${move}`;
    const quality = parseQualityTier(combined);
    const isConsumable = /消耗品|投掷|手雷|炸弹|燃烧瓶|烟雾弹|闪光弹|毒气弹|地雷|绊雷|陷阱|药剂|药水|急救|解毒剂|绷带|注射|饮用|引爆|布设/.test(combined);

    let mode = 'thrown_attack';
    if (/饮用|注射|包扎|绷带|药剂|药水|急救|解毒|治疗|恢复|自用|护盾|补给/.test(combined)) mode = 'self_apply';
    else if (/烟雾弹|烟幕|燃烧瓶|火海|毒气弹|毒雾|地雷|绊雷|陷阱|捕兽|布设|部署/.test(combined)) mode = 'field_deploy';

    let fieldHazard = null;
    if (mode === 'field_deploy') {
      if (/烟雾|烟幕/.test(combined)) fieldHazard = { kind: 'smoke', label: '浓烟遮蔽', toneKey: 'GOLD' };
      else if (/地雷|绊雷|陷阱|捕兽|地刺/.test(combined)) fieldHazard = { kind: 'trap', label: '地面陷阱', toneKey: 'RED' };
      else if (/毒气|毒雾|酸液|腐蚀/.test(combined)) fieldHazard = { kind: 'toxic_zone', label: '毒雾蚀区', toneKey: 'GREEN' };
      else fieldHazard = { kind: 'fire_zone', label: '灼烧火区', toneKey: 'RED' };
    }

    let charges = '';
    const chM = combined.match(/(?:充能|耐久|弹药|弹匣)\s*[:：]?\s*(\d+\s*\/\s*\d+)/);
    if (chM) charges = chM[1].replace(/\s+/g, '');
    else if (isConsumable && stockQty !== null) charges = `-1 (余${Math.max(0, stockQty - 1)})`;
    else if (isConsumable) charges = '消耗x1';

    let subEntities = null;
    if (/触手|触须/.test(combined)) subEntities = { count: 3, form: 'tentacle' };
    else if (/浮游炮|无人机|浮游翼/.test(combined)) subEntities = { count: 3, form: 'funnel' };
    else if (/飞剑|剑阵|御剑/.test(combined)) subEntities = { count: 3, form: 'flying_sword' };
    else if (/浮游球|光球|星核|法球群/.test(combined)) subEntities = { count: 3, form: 'orb' };
    const channels = [];
    if (desc) {
      for (const seg of desc.split(/[|｜;；]/).map(x => x.trim()).filter(Boolean).slice(0, 4)) {
        const chTone = /火|燃/.test(seg) ? 'RED' : (/冰|雷|盾/.test(seg) ? 'CYAN' : (/毒|疗/.test(seg) ? 'GREEN' : (/暗|诅/.test(seg) ? 'VIOLET' : 'GOLD')));
        channels.push({ id: `ch_${channels.length}`, label: seg.slice(0, 14), toneKey: chTone, effectKind: /盾/.test(seg) ? 'shield' : (/疗|回血/.test(seg) ? 'heal' : 'attack') });
      }
    }

    let profile = {
      rawName: rawItem, name: pureName, isConsumable, stockQty,
      mode, modeLabel: ITEM_MODE_LABELS[mode] || '投掷辅助',
      fieldHazard, qualityTier: quality.tier, qualityLabel: quality.label,
      iconKey: K.classifyWeaponIcon(pureName, combined, mode),
      charges, weaponWeight: classifyWeaponWeight(`${pureName} ${desc}`), desc,
      subEntities, channels
    };
    const patched = WA.invoke('resolveItemAction', profile, combined);
    if (patched && K.isObj(patched)) profile = { ...profile, ...patched };
    return profile;
  }

  function gateMaterialByDomainAndAdapter(mat, worldDomain, envOverride) {
    let out = mat;
    // 核心物理域门控：纯写实域严禁漏出西幻元素材质
    if (worldDomain === 'realistic') {
      if (out === 'thermal_flame') out = 'thermal_smoke';
      else if (out === 'cryo_shard' || out === 'holy_light') out = 'steel';
      else if (out === 'voltaic_arc' || out === 'shadow_void') out = 'kinetic_shock';
    }
    const allowedMats = Array.isArray(envOverride?.material) ? envOverride.material : WA.getActive()?.allowedMaterials;
    if (Array.isArray(allowedMats) && allowedMats.length > 0) {
      if (!allowedMats.includes(out)) out = allowedMats[0];
    }
    return out;
  }

  // === 4. V7.0 + V7.2 融合路由漏斗（T0适配器 -> T0.5正交标签 -> T1标志武器与招式 -> T2器物/管道 -> T3域兜底） ===
  function resolveSemantics(moveText, resultText, seedKey, worldDomain, artifact, unitPipeHint, envOverride) {
    const probe = `${moveText || ''} ${resultText || ''} ${unitPipeHint || ''}`.trim();
    const artProbe = artifact ? `${artifact.rawName || ''} ${artifact.name || ''} ${artifact.desc || ''}`.trim() : '';
    const fullProbe = `${probe} ${artProbe}`.trim();
    const ad = envOverride || WA.getActive();
    const adLabel = ad?.labelText || ad?.label || '扩展包';

    // T0: 外部声明式适配器优先词素
    if (ad && Array.isArray(ad.semanticRules)) {
      for (const rule of ad.semanticRules) {
        if (rule && rule.re && rule.re.test(fullProbe)) {
          return {
            form: rule.form || '斩击', elem: rule.elem || '无', mech: rule.mech || null,
            topology: rule.topology || 'attack',
            weaponKey: rule.weaponKey || 'blade_sword',
            weaponVariant: rule.weaponVariant || null,
            customVfxId: rule.customVfxId || null,
            trajectory: rule.trajectory || 'close_slash',
            material: gateMaterialByDomainAndAdapter(rule.material || 'steel', worldDomain, envOverride),
            cadence: rule.cadence || 'standard',
            toneKey: rule.toneKey || 'GOLD',
            explicitOrtho: false,
            routeTier: `T0·${adLabel}`
          };
        }
      }
    }

    // T0.5: Ruleset v8.1.0 显式三轴正交标签 [形态/属性/机制]
    const ortho = extractOrthoTags(probe);

    // 推断 elem（先正交标签，再词素）
    let elem = ortho.elem;
    if (!elem) {
      for (const er of ELEM_LEXEMES) { if (er.re.test(probe)) { elem = er.elem; break; } }
    }
    if (!elem && artProbe) {
      for (const er of ELEM_LEXEMES) { if (er.re.test(artProbe)) { elem = er.elem; break; } }
    }
    elem = elem || '无';

    // 推断 form 与 topology
    let form = ortho.form;
    let topology = 'attack';
    let routeTier = ortho.explicit ? `T0.5·正交[${[ortho.form, ortho.elem, ortho.mech].filter(Boolean).join('/')}]` : '';

    if (!form && artifact && artifact.mode === 'self_apply') {
      form = /护盾|护罩|屏障|铁壁|防爆/.test(fullProbe) ? '护盾' : '治疗';
      topology = 'support';
      routeTier = 'T1·自用补给';
    }
    if (!form) {
      for (const rule of UNIVERSAL_SEMANTIC_RULES) {
        if (rule.re.test(probe)) {
          form = rule.form; topology = rule.topology;
          if (!routeTier) routeTier = 'T1·招式语义';
          break;
        }
      }
    }

    // 由攻击类型代表延伸对应标志武器原型（先查招式本体，再查器物/管道）
    let weaponKey = resolveWeaponArchetype(form, probe, worldDomain) || resolveWeaponArchetype(form, fullProbe, worldDomain);
    if (!form && weaponKey && WEAPON_ARCHETYPES[weaponKey]) {
      form = WEAPON_ARCHETYPES[weaponKey].form;
      if (!routeTier) routeTier = `T2·武器(${WEAPON_ARCHETYPES[weaponKey].label})`;
    }
    if (!form) {
      // T3: 确定性物理/西幻域兜底
      const fallbackWeapons = worldDomain === 'fantasy'
        ? ['blade_sword', 'pierce_spear', 'shot_bow', 'shot_staff', 'blunt_hammer']
        : ['blade_sword', 'pierce_spear', 'shot_bow', 'shot_firearm', 'blunt_fist'];
      weaponKey = fallbackWeapons[K.hash32(seedKey || probe || 'x') % fallbackWeapons.length];
      form = WEAPON_ARCHETYPES[weaponKey].form;
      routeTier = 'T3·域兜底';
    }
    if (!weaponKey) weaponKey = resolveWeaponArchetype(form, fullProbe, worldDomain) || 'blade_sword';

    const wa = WEAPON_ARCHETYPES[weaponKey] || WEAPON_ARCHETYPES.blade_sword;
    if (form === '护盾' || form === '治疗') topology = 'support';
    else if (form === '控制') topology = 'status_control';

    // 材质由属性 × 世界域决定（无属性则继承武器基底材质）
    const elemMap = ELEM_TO_MATERIAL[elem] || ELEM_TO_MATERIAL['无'];
    let rawMat = elem !== '无' ? elemMap[worldDomain] : wa.material;
    let trajectory = wa.trajectory;
    let toneKey = (elem !== '无' && elemMap.toneKey) ? elemMap.toneKey : wa.toneKey;
    // 写实域下若属性为冰/雷/光/暗/精神且被门控回冷铁/动能，色调同步回归冷铁/金/红，彻底杜绝写实域荧光泄漏
    if (worldDomain === 'realistic' && (elem === '冰' || elem === '雷' || elem === '光' || elem === '暗' || elem === '精神')) {
      toneKey = wa.toneKey;
    }
    // 收编 sky_drop 与 chain_zigzag 孤儿轨迹，确保 20 条轨迹皆有自然语义入口
    if (topology === 'attack') {
      if (/高空|俯砸|跃砸|天坠|陨落|陨石|炮击|轰炸|天降/.test(probe)) {
        trajectory = 'sky_drop';
      } else if (worldDomain === 'fantasy' && elem === '雷' && (weaponKey === 'shot_staff' || weaponKey === 'barrage_spell' || /雷|闪电|电弧/.test(probe))) {
        trajectory = 'chain_zigzag';
      } else if (worldDomain === 'fantasy' && elem === '火' && form === '弹幕' && weaponKey === 'barrage_spell') {
        trajectory = 'sky_drop';
      }
    }

    return {
      form, elem, mech: ortho.mech, explicitOrtho: ortho.explicit,
      topology, weaponKey, weaponLabel: wa.label,
      trajectory,
      material: gateMaterialByDomainAndAdapter(rawMat, worldDomain, envOverride),
      cadence: wa.cadence,
      toneKey,
      routeTier: routeTier || `T1·${wa.label}`
    };
  }

  function classifySizeAndAltitude(archetype, text, opts = {}) {
    const full = String(text || '');
    let sizeClass = opts.sizeClass || 'standard';
    if (!opts.sizeClass) {
      if (archetype === 'boss' || /巨型|重型|首领|统帅|巨龙|巨兽|霸主|巨像|BOSS/i.test(full)) sizeClass = 'colossal';
      else if (/小型|微型|斥候|侦察犬|幼/.test(full)) sizeClass = 'compact';
    }
    let altitude = opts.altitude || 'ground';
    if (!opts.altitude && /空中|飞行|浮空|悬浮|飞龙|狮鹫|鹰|翼|幽灵/.test(full)) altitude = 'airborne';
    return { sizeClass, altitude };
  }

  function classifyStackStyle(archetype, isSentient, text, explicitStyle) {
    if (explicitStyle === 'ordered' || explicitStyle === 'scattered') return explicitStyle;
    if (archetype === 'beast' || /兽潮|兽群|虫群|狼群|犬群|暴徒|帮派|杂兵|匪群|散兵|哥布林群/.test(text)) return 'scattered';
    if (/小队|民兵|亲卫|骑兵|突击队|警卫|卫队|联队|方阵|军阵|步兵|列阵|骑士团/.test(text)) return 'ordered';
    return isSentient ? 'ordered' : 'scattered';
  }

  function parseCombatUnitPipe(name, pipeStr, side, opts = {}) {
    const s = String(pipeStr || '').trim(), isHero = Boolean(opts.isHero), roleEntry = String(opts.roleEntry || '');
    const cntM = s.match(/数量\s*[:：]\s*(\d+)\s*\/\s*(\d+)/);
    const countCur = cntM ? safeInt(cntM[1], 1) : (opts.countCur || 1);
    const countMax = cntM ? safeInt(cntM[2], 1) : (opts.countMax || 1);
    const isSwarm = Boolean(opts.isSwarm) || countMax >= 3 || /群|集群|编队|小队|亲卫|民兵|潮|方阵|骑士团/.test(name);
    const hpM = s.match(/HP\s*[:：]\s*(-?\d+)\s*\/\s*(\d+)/i);
    const maxHp = hpM ? Math.max(1, safeInt(hpM[2], 40)) : Math.max(1, safeInt(opts.fallbackMaxHp, 40));
    const hp = hpM ? K.clamp(safeInt(hpM[1], maxHp), 0, maxHp) : K.clamp(safeInt(opts.fallbackHp, maxHp), 0, maxHp);
    const acM = s.match(/AC\s*[:：]?\s*(\d+)/i) || roleEntry.match(/AC\s*[:：]?\s*(\d+)/i);
    const dcM = s.match(/(?:异常\s*)?DC\s*[:：]?\s*(\d+)/i) || roleEntry.match(/DC\s*[:：]?\s*(\d+)/i);
    const stM = s.match(/状态\s*[:：]\s*([^|｜]+)/);
    const actM = s.match(/动作\s*[:：]\s*([^|｜]+)/);
    const actionPipe = actM ? actM[1].trim() : '';
    const statusParsed = parseUnitStatusString(stM ? stM[1] : (opts.fallbackTag || ''));
    const shM = s.match(/护盾\s*[:：]?\s*(\d+)/), vhM = s.match(/(?:载具|外甲|耐久)\s*[:：]?\s*(\d+)/);
    const shield = isHero ? safeInt(opts.heroShield, 0) : (shM ? safeInt(shM[1], 0) : safeInt(opts.fallbackShield, 0));
    const vehicle = isHero ? safeInt(opts.heroVehicle, 0) : (vhM ? safeInt(vhM[1], 0) : safeInt(opts.fallbackVehicle, 0));

    const fullIdent = `${name} ${s}`;
    const hasExplicitDowned = /倒地|濒死/.test(fullIdent), inRoles = Boolean(roleEntry);
    const isConstructOrFeral = /造物|召唤|蒸汽|发条|齿轮|炮台|机关|器械|魔像|骷髅|史莱姆|兽群|狼群|犬群|虫群|哥布林/.test(fullIdent);
    const isAllySquad = side === 'ally' && isSwarm && !isConstructOrFeral && /小队|民兵|亲卫|骑兵|突击队|警卫|佣兵|联队|卫队|方阵|骑士团/.test(fullIdent);
    const isSentient = isHero || (side === 'ally' && (inRoles || hasExplicitDowned || isAllySquad)) || (side === 'ally' && !opts.hasRolesRoot && !isConstructOrFeral && !isSwarm && opts.isSentient !== false);

    const descAll = `${name} ${s} ${roleEntry} ${opts.weaponText || ''} ${opts.armorText || ''}`;
    const archetype = classifyArchetype(descAll, vehicle > 0);
    const { sizeClass, altitude } = classifySizeAndAltitude(archetype, descAll, opts);
    const stackStyle = isSwarm ? classifyStackStyle(archetype, isSentient, descAll, opts.stackStyle || opts.swarmProfile) : null;
    const quality = parseQualityTier(descAll);
    let ac = acM ? safeInt(acM[1], 12) : safeInt(opts.fallbackAc, 0);
    if (!ac) ac = (archetype === 'armored' || archetype === 'mech' || archetype === 'boss') ? 16 : 13;
    const dc = dcM ? safeInt(dcM[1], 11) : safeInt(opts.fallbackDc, 11);

    let unitObj = {
      id: opts.id || `${side}_${name}`, name, side, isHero, isSentient,
      zeroHpBehavior: isSentient ? 'downed' : 'disintegrate',
      isSwarm, stackStyle, stackStyleLabel: stackStyle ? STACK_STYLE_LABELS[stackStyle] : '',
      countCur, countMax: isSwarm ? K.clamp(Math.max(3, countMax), 3, 5) : countMax, swarmState: statusParsed.swarmState,
      hp, maxHp, hpPct: Math.round((hp / maxHp) * 100), shield, vehicle, ac, dc,
      archetype, sizeClass: isSwarm ? 'standard' : sizeClass, altitude,
      qualityTier: quality.tier, statuses: statusParsed.tags, actionPipe, weaponText: opts.weaponText || '', armorText: opts.armorText || '', roleText: roleEntry,
      hasDebuff: Boolean(opts.hasDebuff) || statusParsed.tags.some(t => t.kind === 'dot' || t.kind === 'cc' || t.kind === 'debuff'),
      baselineLow: Boolean(opts.baselineLow) || (hp > 0 && (hp / maxHp) <= 0.30),
      seed: K.hash32(`${opts.seedSalt || 1}|${side}|${name}`)
    };
    const customUnit = WA.invoke('resolveUnitVisual', unitObj, descAll);
    if (customUnit && K.isObj(customUnit)) unitObj = { ...unitObj, ...customUnit };
    return unitObj;
  }

  function parseRawFightBlock(rawText) {
    const text = String(rawText || '').replace(/<\/?fight>/gi, '').trim();
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const parsed = { type: 'combat', round: 'R01', init: '', actions: [], statuses: [], rawLines: lines };
    const parseStatusLine = (valStr, side) => {
      const segs = valStr.split(/[|｜]/).map(s => s.trim()).filter(Boolean);
      for (const seg of segs) {
        const m = seg.match(/^(.+?)\s+HP\s*[:：]?\s*(-?\d+)\s*\/\s*(\d+)(?:\s*[\[【(（]([^\]】)）]+)[\]】)）])?/i);
        if (m) parsed.statuses.push({ side, actorName: m[1].trim(), hp: safeInt(m[2], 0), maxHp: Math.max(1, safeInt(m[3], 1)), tag: (m[4] || '').trim() });
      }
    };
    for (const line of lines) {
      const stLineM = line.match(/^(我方状态|敌方状态)\s*[:：]\s*(.+)$/);
      if (stLineM) { parseStatusLine(stLineM[2].trim(), stLineM[1] === '我方状态' ? 'ally' : 'foe'); continue; }
      const parts = line.split(/[|｜]/).map(s => s.trim()).filter(Boolean), kv = {};
      for (const p of parts) { const idx = p.search(/[:：]/); if (idx > 0) kv[p.slice(0, idx).trim()] = p.slice(idx + 1).trim(); }
      if (kv['类型']) { parsed.type = /战斗/.test(kv['类型']) ? 'combat' : 'check'; if (kv['回合']) parsed.round = kv['回合']; if (kv['先攻']) parsed.init = kv['先攻']; continue; }
      const actionKey = Object.keys(kv).find(k => /我方动作|主角动作|友方动作|敌方反击|敌方动作|状态结算|持续结算|场地触发|行动/.test(k));
      if (actionKey) {
        const isFoe = /敌方/.test(actionKey), isCompanion = /友方/.test(actionKey), isDotLine = /状态结算|持续结算/.test(actionKey);
        const moveRaw = kv[actionKey];
        parsed.actions.push({ side: isFoe ? 'foe' : 'ally', isCompanion, isDotTick: isDotLine, actorName: '', move: moveRaw, roll: kv['检定'] || kv['公式'] || (isDotLine ? '持续结算' : ''), result: kv['结果'] || (isDotLine ? '持续结算' : ''), dmg: kv['伤害'] || kv['效果'] || kv['恢复'] || '0' });
      }
    }
    return parsed;
  }

  function calcLiveSwarmCount(unit, hp) {
    if (!unit || !unit.isSwarm) return hp > 0 ? 1 : 0;
    if (hp <= 0) return 0;
    return Math.max(1, Math.ceil((hp / Math.max(1, unit.maxHp)) * Math.max(3, unit.countMax)));
  }

  function normalizeCombatScene(input = {}) {
    const rawParsed = input.rawFightText ? parseRawFightBlock(input.rawFightText) : (input.parsed || {});
    const scene = input.scene || {}, stat = K.isObj(input.statData) ? input.statData : {};
    const envObj = K.isObj(stat['环境']) ? stat['环境'] : {}, heroObj = K.isObj(stat['主角']) ? stat['主角'] : {};
    const buffObj = K.isObj(stat['状态Buff']) ? stat['状态Buff'] : {}, combatObj = K.isObj(stat['战斗']) ? stat['战斗'] : {};
    const roleMap = K.isObj(stat['角色']) ? stat['角色'] : {}, skillMap = K.isObj(stat['技能']) ? stat['技能'] : {};
    const prevRoleMap = K.isObj(input.prevStat?.['角色']) ? input.prevStat['角色'] : {};

    const rawActions = Array.isArray(rawParsed.actions) ? rawParsed.actions : [];
    const rawSceneBeats = Array.isArray(scene.beats) ? scene.beats : [];
    const domainProbe = [
      envObj['地点'] || scene.loc || '',
      heroObj['职业与等级'] || '', heroObj['当前武器'] || '', heroObj['当前防具'] || '',
      Object.keys(buffObj).join(' '), Object.keys(skillMap).join(' '),
      Object.keys(combatObj['敌方'] || {}).join(' '), Object.keys(combatObj['友方'] || {}).join(' '),
      input.rawFightText || '',
      rawActions.map(a => `${a.move || ''} ${a.result || ''}`).join(' '),
      rawSceneBeats.map(b => b.move || '').join(' '),
      (scene.actors || []).map(a => `${a.name || ''} ${a.tag || ''}`).join(' ')
    ].join(' ');
    const explicitPackIds = Array.isArray(scene.activeWorldPacks) && scene.activeWorldPacks.length
      ? scene.activeWorldPacks
      : (scene.worldDomain && scene.worldDomain !== 'auto' ? [scene.worldDomain] : WA.getEnabledPackIds());
    const composedEnv = WA.composeEnvelope(explicitPackIds);
    const hintInfo = detectWorldDomain(domainProbe);
    const worldDomain = composedEnv.hasFantasy ? 'fantasy' : 'realistic';
    const domainInfo = {
      ...hintInfo,
      worldDomain,
      worldDomainLabel: composedEnv.labelText,
      domainSubTone: composedEnv.packIds.length > 1 ? 'multi_pack' : hintInfo.domainSubTone,
      domainSubToneLabel: composedEnv.packIds.length > 1 ? '多世界拼装' : hintInfo.domainSubToneLabel,
      activeWorldPacks: composedEnv.packIds,
      worldPackLabels: composedEnv.labels
    };

    const roundInfo = parseRoundHeader(rawParsed.round || combatObj['回合'] || scene.round || 'R01', rawParsed.init || rawParsed.initiativeRaw || combatObj['回合'] || '');
    const curBuffs = parseBuffPool(buffObj);
    const loc = String(envObj['地点'] || scene.loc || '').trim();
    const seed = (scene.seed >>> 0) || K.hash32(`${roundInfo.roundTag}|${loc}|${rawActions.length || 1}`);
    const geneSeed = (scene.geneSeed >>> 0) || seed, recipeSalt = (scene.recipeSalt >>> 0) || 0;
    const chaosMix = Boolean(scene.chaosMix), recipeLock = K.isObj(scene.recipeLock) ? scene.recipeLock : {};

    const parsedStatuses = Array.isArray(rawParsed.statuses) ? rawParsed.statuses : [];
    const allyStatuses = parsedStatuses.filter(s => s.side === 'ally'), foeStatuses = parsedStatuses.filter(s => s.side === 'foe');
    const sceneActors = Array.isArray(scene.actors) ? scene.actors : [];
    const allies = [], foes = [], addedAlly = new Set(), addedFoe = new Set();
    const prevStat = K.isObj(input.prevStat) ? input.prevStat : null;
    const hasLiveStat = Object.keys(heroObj).length > 0 || (K.isObj(combatObj['敌方']) && Object.keys(combatObj['敌方']).length > 0) || (K.isObj(combatObj['友方']) && Object.keys(combatObj['友方']).length > 0);

    if (sceneActors.length > 0 && !input.rawFightText && !hasLiveStat) {
      for (const sa of sceneActors) {
        const stHit = (sa.side === 'ally' ? allyStatuses : foeStatuses).find(st => sa.name && (st.actorName || st.name) === sa.name) || (sa.id === 'hero' ? allyStatuses[0] : null);
        const u = parseCombatUnitPipe(sa.name || stHit?.actorName || stHit?.name || (sa.side === 'ally' ? '主角' : '敌影'), '', sa.side, {
          id: sa.id, isHero: sa.id === 'hero', isSwarm: sa.isSwarm || sa.sprite === 'swarm', swarmProfile: sa.swarmProfile, isSentient: sa.isSentient,
          sizeClass: sa.sizeClass, altitude: sa.altitude, countCur: sa.countCur, countMax: sa.countMax,
          fallbackHp: sa.hp ?? stHit?.hp ?? Math.round((sa.maxHp || stHit?.maxHp || 40) * ((sa.hpPct ?? 100) / 100)),
          fallbackMaxHp: sa.maxHp || stHit?.maxHp || 40, fallbackAc: sa.ac, fallbackTag: sa.tag || stHit?.tag || '',
          heroShield: sa.shield || 0, fallbackShield: sa.shield || 0, heroVehicle: sa.vehicle || 0, fallbackVehicle: sa.vehicle || 0,
          weaponText: sa.id === 'hero' ? (input.heroWeapon || sa.weapon || '') : (sa.weapon || ''), seedSalt: geneSeed
        });
        if (sa.side === 'ally' && allies.length < 3) allies.push(u);
        else if (sa.side === 'foe' && foes.length < 3) foes.push(u);
      }
    } else {
      const heroName = String(heroObj['姓名'] || allyStatuses[0]?.actorName || allyStatuses[0]?.name || '主角').trim();
      addedAlly.add(heroName); addedAlly.add('主角');
      const heroBaselineLow = Object.entries(heroObj).some(([k, v]) => {
        if (!/底线/.test(k)) return false;
        const m = String(v ?? '').match(/(-?\d+)\s*\/\s*(\d+)/);
        return m ? (safeInt(m[1], 1) / Math.max(1, safeInt(m[2], 1))) <= 0.30 : false;
      });
      const heroBuffStatusStr = curBuffs.debuffs.map(d => d.dotPerTurn > 0 ? `${d.name}-${d.dotPerTurn}/轮` : d.name).join('·');
      const heroMergedTag = [allyStatuses[0]?.tag || '', heroBuffStatusStr].filter(Boolean).join('·');
      allies.push(parseCombatUnitPipe(heroName, '', 'ally', {
        id: 'hero', isHero: true, fallbackHp: heroObj['生命值'] ?? allyStatuses[0]?.hp ?? 24, fallbackMaxHp: heroObj['最大生命值'] ?? allyStatuses[0]?.maxHp ?? 24,
        fallbackAc: safeInt(heroObj['护甲等级AC'], 13) + curBuffs.acBonus, fallbackDc: safeInt(heroObj['异常DC'], 12) + curBuffs.dcBonus,
        fallbackTag: heroMergedTag, heroShield: curBuffs.shieldPoints, heroVehicle: curBuffs.vehiclePoints,
        weaponText: String(heroObj['当前武器'] || ''), armorText: String(heroObj['当前防具'] || ''),
        roleEntry: String(heroObj['职业与等级'] || ''),
        hasDebuff: curBuffs.debuffs.length > 0, baselineLow: heroBaselineLow, seedSalt: geneSeed
      }));
      for (const [nm, pipe] of (K.isObj(combatObj['友方']) ? Object.entries(combatObj['友方']) : [])) {
        if (allies.length >= 3 || addedAlly.has(nm)) continue;
        addedAlly.add(nm);
        allies.push(parseCombatUnitPipe(nm, pipe, 'ally', { id: `ally_${allies.length}`, roleEntry: roleMap[nm] || prevRoleMap[nm] || '', hasRolesRoot: (Object.keys(roleMap).length + Object.keys(prevRoleMap).length) > 0, seedSalt: geneSeed }));
      }
      for (const st of allyStatuses.slice(1)) {
      const stName = st.actorName || st.name || '';
      if (!stName || allies.length >= 3 || addedAlly.has(stName)) continue;
      addedAlly.add(stName);
      allies.push(parseCombatUnitPipe(stName, '', 'ally', { id: `ally_${allies.length}`, fallbackHp: st.hp, fallbackMaxHp: st.maxHp, fallbackTag: st.tag, roleEntry: roleMap[stName] || prevRoleMap[stName] || '', seedSalt: geneSeed }));
    }
      for (const [nm, pipe] of (K.isObj(combatObj['敌方']) ? Object.entries(combatObj['敌方']) : [])) {
        if (foes.length >= 3 || addedFoe.has(nm)) continue;
        addedFoe.add(nm);
        foes.push(parseCombatUnitPipe(nm, pipe, 'foe', { id: `foe_${foes.length}`, roleEntry: roleMap[nm] || '', seedSalt: geneSeed }));
      }
      for (const st of foeStatuses) {
      const stName = st.actorName || st.name || '';
      if (!stName || foes.length >= 3 || addedFoe.has(stName)) continue;
      addedFoe.add(stName);
      foes.push(parseCombatUnitPipe(stName, '', 'foe', { id: `foe_${foes.length}`, fallbackHp: st.hp, fallbackMaxHp: st.maxHp, fallbackTag: st.tag, roleEntry: roleMap[stName] || '', seedSalt: geneSeed }));
    }
    }
    if (!allies.length) allies.push(parseCombatUnitPipe('主角', '', 'ally', { id: 'hero', isHero: true, seedSalt: geneSeed }));
    if (!foes.length) foes.push(parseCombatUnitPipe('敌影', '', 'foe', { id: 'foe_0', seedSalt: geneSeed }));

    // 遵循 5 轴原子规范移动端时长上限（<=6 Beats，Studio 可通过 scene.allowUnboundedBeats 解除）
    const rawBeatLen = Math.max(rawActions.length, rawSceneBeats.length, 1);
    const beatLen = scene.allowUnboundedBeats ? rawBeatLen : Math.min(6, rawBeatLen);
    const matchNameIdx = (list, probe, excludeIdx = -1) => {
      for (let i = 0; i < list.length; i++) {
        if (i === excludeIdx) continue;
        const nm = list[i].name;
        if (nm && nm.length >= 2 && probe.includes(nm)) return i;
      }
      return -1;
    };

    const simAllyHp = allies.map(u => u.hp), simAllySh = allies.map(u => u.shield), simAllyVh = allies.map(u => u.vehicle);
    const simFoeHp = foes.map(u => u.hp), simFoeSh = foes.map(u => u.shield), simFoeVh = foes.map(u => u.vehicle);
    const allyFromPrev = allies.map(() => false), foeFromPrev = foes.map(() => false);

    if (prevStat && !input.rawFightText) {
      const prevHero = K.isObj(prevStat['主角']) ? prevStat['主角'] : {}, prevBuffs = parseBuffPool(prevStat['状态Buff']);
      const prevCombat = K.isObj(prevStat['战斗']) ? prevStat['战斗'] : {};
      const prevAlliesMap = K.isObj(prevCombat['友方']) ? prevCombat['友方'] : {}, prevFoesMap = K.isObj(prevCombat['敌方']) ? prevCombat['敌方'] : {};
      allies.forEach((u, idx) => {
        if (u.isHero && typeof prevHero['生命值'] === 'number') {
          simAllyHp[idx] = K.clamp(safeInt(prevHero['生命值'], u.hp), 0, u.maxHp);
          simAllySh[idx] = prevBuffs.shieldPoints; simAllyVh[idx] = prevBuffs.vehiclePoints; allyFromPrev[idx] = true;
        } else if (prevAlliesMap[u.name]) {
          const pu = parseCombatUnitPipe(u.name, prevAlliesMap[u.name], 'ally', { fallbackHp: u.hp, fallbackMaxHp: u.maxHp });
          simAllyHp[idx] = pu.hp; simAllySh[idx] = pu.shield; simAllyVh[idx] = pu.vehicle; allyFromPrev[idx] = true;
        }
      });
      foes.forEach((u, idx) => {
        if (prevFoesMap[u.name]) {
          const pu = parseCombatUnitPipe(u.name, prevFoesMap[u.name], 'foe', { fallbackHp: u.hp, fallbackMaxHp: u.maxHp });
          simFoeHp[idx] = pu.hp; simFoeSh[idx] = pu.shield; simFoeVh[idx] = pu.vehicle; foeFromPrev[idx] = true;
        }
      });
    }

    const shouldBacktrack = Boolean(input.rawFightText || hasLiveStat || parsedStatuses.length > 0);
    if (shouldBacktrack && rawActions.length > 0) {
      // 逆序回溯：精确还原含 DOT 持续结算、单回合先伤后疗/先疗后伤的初始 HP 快照
      for (let i = beatLen - 1; i >= 0; i--) {
        const act = rawActions[i] || {}, roll = parseRollFormula(act.roll || act.formula, act.result);
        const dmgInfo = parseDamageBreakdown(act.dmg ?? act.dmgRaw);
        if (dmgInfo.total <= 0) continue;
        let btMove = String(act.move || '').trim(), btActor = String(act.actorName || '').trim();
        if (!btActor && /[·•]/.test(btMove)) {
          const sp = btMove.split(/[·•]/);
          const btPrefix = sp[0].trim();
          const btPool = act.side === 'foe' ? foes : allies;
          const btHitsRoster = matchNameIdx(btPool, btPrefix) >= 0;
          if (btHitsRoster || act.isCompanion || (act.side === 'foe' && foes.length > 1)) {
            btActor = btPrefix;
            btMove = sp.slice(1).join('·').trim() || btMove;
          }
        }
        const btProbe = `${btActor} ${btMove} ${act.result || ''}`;
        const isDotBt = Boolean(act.isDotTick || /持续结算|DOT结算|灼烧结算|中毒结算|流血结算|\[[^\]]*DOT[^\]]*\]/i.test(btProbe));
        const isShieldBt = /护盾|护罩|屏障|结界|铁壁|架盾|援护/.test(btProbe);
        const isHealBt = !isDotBt && !isShieldBt && (dmgInfo.isPlusSign || /治疗|包扎|急救|圣愈|恢复/.test(btProbe));
        const isAoe = !isDotBt && !isHealBt && /全体|群体|范围|横扫|震荡波|齐射|箭雨|手雷|燃烧瓶|爆破|AOE/i.test(btProbe);

        if (isDotBt) {
          const dotProbe = btActor || btProbe;
          const hitAllyDot = matchNameIdx(allies, dotProbe), hitFoeDot = matchNameIdx(foes, dotProbe);
          if (hitAllyDot >= 0 && hitFoeDot < 0) {
            if (!allyFromPrev[hitAllyDot]) simAllyHp[hitAllyDot] = Math.min(allies[hitAllyDot].maxHp, simAllyHp[hitAllyDot] + dmgInfo.total);
          } else if (hitFoeDot >= 0 && hitAllyDot < 0) {
            if (!foeFromPrev[hitFoeDot]) simFoeHp[hitFoeDot] = Math.min(foes[hitFoeDot].maxHp, simFoeHp[hitFoeDot] + dmgInfo.total);
          } else if (act.side === 'foe') {
            if (!allyFromPrev[0]) simAllyHp[0] = Math.min(allies[0].maxHp, simAllyHp[0] + dmgInfo.total);
          } else {
            if (!foeFromPrev[0]) simFoeHp[0] = Math.min(foes[0].maxHp, simFoeHp[0] + dmgInfo.total);
          }
        } else if (isHealBt) {
          const isFoeSide = act.side === 'foe';
          const list = isFoeSide ? foes : allies, fromPrev = isFoeSide ? foeFromPrev : allyFromPrev, hpArr = isFoeSide ? simFoeHp : simAllyHp;
          const atkI = Math.max(0, matchNameIdx(list, btActor || btProbe));
          const assistI = matchNameIdx(list, `${btMove} ${act.result || ''}`, atkI);
          const di = assistI >= 0 ? assistI : atkI;
          if (!fromPrev[di] && hpArr[di] > 0) hpArr[di] = Math.max(1, hpArr[di] - dmgInfo.total);
        } else if (roll.outcome !== 'miss' && roll.outcome !== 'fumble' && !dmgInfo.isPlusSign) {
          const btDmgStr = String(act.dmg ?? act.dmgRaw ?? '');
          const btExpFoeSelf = /敌方?自伤|敌反伤|敌受反噬/.test(btDmgStr);
          const btExpAllySelf = /(?:我方?|主角)自伤/.test(btDmgStr);
          const hitFoe = btExpFoeSelf ? true : (btExpAllySelf ? false : ((act.side === 'ally' && !dmgInfo.isSelfReflect) || (act.side === 'foe' && dmgInfo.isSelfReflect)));
          if (hitFoe) {
            if (isAoe) foes.forEach((f, idx) => { if (!foeFromPrev[idx]) simFoeHp[idx] = Math.min(f.maxHp, simFoeHp[idx] + dmgInfo.total); });
            else { const di = Math.max(0, matchNameIdx(foes, btProbe)); if (!foeFromPrev[di]) simFoeHp[di] = Math.min(foes[di].maxHp, simFoeHp[di] + dmgInfo.total); }
          } else {
            if (isAoe) allies.forEach((a, idx) => { if (!allyFromPrev[idx]) simAllyHp[idx] = Math.min(a.maxHp, simAllyHp[idx] + dmgInfo.total); });
            else { const di = Math.max(0, matchNameIdx(allies, btProbe)); if (!allyFromPrev[di]) simAllyHp[di] = Math.min(allies[di].maxHp, simAllyHp[di] + dmgInfo.total); }
          }
        }
      }
    }

    const beats = [];
    const activeHazards = [];

    for (let bIdx = 0; bIdx < beatLen; bIdx++) {
      const act = rawActions[bIdx] || {}, sb = rawSceneBeats[bIdx] || {};
      const side = (act.side === 'foe' || sb.side === 'foe') ? 'foe' : 'ally', isCompanion = Boolean(act.isCompanion || sb.isCompanion);
      let rawMoveStr = String(act.move || sb.move || '攻击').trim(), actActorName = String(act.actorName || '').trim();
      if (!actActorName && /[·•]/.test(rawMoveStr)) {
        const sp = rawMoveStr.split(/[·•]/);
        const prefix = sp[0].trim();
        const restMove = sp.slice(1).join('·').trim();
        const atkPool = side === 'ally' ? allies : foes;
        const hitsRoster = matchNameIdx(atkPool, prefix) >= 0;
        const codexMap = K.isObj(stat['器物志']) ? stat['器物志'] : {};
        const bagMap = K.isObj(stat['道具']) ? stat['道具'] : {};
        const hitsArtifact = !hitsRoster && (
          Object.keys(codexMap).some(k => k && (k === prefix || stripItemName(k) === prefix || prefix.includes(stripItemName(k)))) ||
          Object.keys(bagMap).some(k => k && (k === prefix || stripItemName(k) === prefix || prefix.includes(stripItemName(k))))
        );
        const shouldExtractActor = hitsRoster || (!hitsArtifact && (isCompanion || (side === 'foe' && foes.length > 1)));
        if (shouldExtractActor) {
          actActorName = prefix;
          rawMoveStr = restMove || rawMoveStr;
        }
      }
      const move = rawMoveStr, actFormula = act.roll || act.formula || '', actDmgRaw = act.dmg ?? act.dmgRaw;
      const probe = `${actActorName} ${move} ${act.result || ''} ${actDmgRaw || ''}`;
      const atkList = side === 'ally' ? allies : foes, foeList = side === 'ally' ? foes : allies;

      let atkIdx = typeof sb.atkIdx === 'number' ? K.clamp(sb.atkIdx, 0, atkList.length - 1) : 0;
      if (input.rawFightText || typeof sb.atkIdx !== 'number') {
        const hitA = matchNameIdx(atkList, actActorName || probe);
        if (hitA >= 0) atkIdx = hitA;
        else if (side === 'ally' && isCompanion && allies.length > 1) atkIdx = 1 + (bIdx % (allies.length - 1));
        else if (side === 'foe') atkIdx = bIdx % foes.length;
      }

      const atkUnit = atkList[atkIdx];
      const roll = parseRollFormula(actFormula, act.result);
      const dmgInfo = parseDamageBreakdown(actDmgRaw ?? sb.dmgNum);
      const artifact = sb.artifact || parseItemProfile(atkUnit.isHero ? heroObj : null, stat, move, Boolean(side === 'ally' && atkUnit.isHero));
      const matchedSkillStr = K.isObj(skillMap) ? (Object.entries(skillMap).find(([sk]) => sk && (move.includes(sk) || sk.includes(move)))?.[1] || '') : '';
      const unitPipeHint = [matchedSkillStr, atkUnit.actionPipe || '', atkUnit.weaponText || ''].filter(Boolean).join(' ');
      const sem = resolveSemantics(move, act.result || '', `${move}|${atkUnit.name}`, worldDomain, artifact, unitPipeHint, composedEnv);

      const isDotTick = Boolean(sb.isDotTick || act.isDotTick || sem.mech === 'DOT' || /持续结算|DOT结算|灼烧结算|中毒结算|流血结算/.test(probe));
      const isSupportIntent = sem.topology === 'support' || dmgInfo.isPlusSign || /治疗|包扎|急救|圣愈|护盾|援护|恢复/.test(probe);
      const isAoe = !isSupportIntent && !isDotTick && Boolean(sb.isAoe || sem.mech === 'AOE' || /全体|群体|范围|横扫|震荡波|齐射|箭雨|手雷|燃烧瓶|爆破|AOE/i.test(probe));
      const isMultiHit = !isSupportIntent && !isDotTick && !isAoe && Boolean(sb.isMultiHit || sem.mech === '连击' || /连斩|连击|连射|三连|双连|乱舞|多段|速射/.test(probe));

      let targetSide = side === 'ally' ? 'foe' : 'ally';
      let defList = foeList;
      let defIdx = typeof sb.defIdx === 'number' ? K.clamp(sb.defIdx, 0, defList.length - 1) : -1;
      let actionTopology = 'foe_single';

      if (isDotTick) {
        const dotProbe = actActorName || probe;
        const hitAllyDot = matchNameIdx(allies, dotProbe);
        const hitFoeDot = matchNameIdx(foes, dotProbe);
        if (hitAllyDot >= 0 && hitFoeDot < 0) { targetSide = 'ally'; defList = allies; defIdx = hitAllyDot; }
        else if (hitFoeDot >= 0 && hitAllyDot < 0) { targetSide = 'foe'; defList = foes; defIdx = hitFoeDot; }
        else {
          targetSide = side === 'ally' ? 'foe' : 'ally';
          defList = targetSide === 'foe' ? foes : allies;
          if (defIdx < 0) defIdx = 0;
        }
        actionTopology = 'foe_single';
      } else if (isSupportIntent) {
        targetSide = side;
        defList = atkList;
        const assistIdx = typeof sb.assistIdx === 'number' ? K.clamp(sb.assistIdx, 0, atkList.length - 1) : matchNameIdx(atkList, `${move} ${act.result || ''}`, atkIdx);
        if (assistIdx >= 0 && assistIdx !== atkIdx) { defIdx = assistIdx; actionTopology = 'ally_assist'; }
        else { defIdx = atkIdx; actionTopology = 'self'; }
      } else if (dmgInfo.isSelfReflect) {
        // 兼容 v8.1.0 敌自伤/弹反：显式「敌自伤」固定命中敌方，显式「我自伤」固定命中我方，泛自伤归属行动方自身
        const rawDmgStr = String(actDmgRaw ?? '');
        const expFoeSelf = /敌方?自伤|敌反伤|敌受反噬/.test(rawDmgStr);
        const expAllySelf = /(?:我方?|主角)自伤/.test(rawDmgStr);
        targetSide = expFoeSelf ? 'foe' : (expAllySelf ? 'ally' : side);
        defList = targetSide === 'foe' ? foes : allies;
        if (targetSide === side) {
          defIdx = atkIdx;
        } else {
          if (defIdx < 0) defIdx = matchNameIdx(defList, probe);
          if (defIdx < 0) {
            const liveIdx = defList.findIndex((_, idx) => (targetSide === 'foe' ? simFoeHp[idx] : simAllyHp[idx]) > 0);
            defIdx = liveIdx >= 0 ? liveIdx : 0;
          }
        }
        actionTopology = 'foe_single';
      } else {
        if (defIdx < 0) defIdx = matchNameIdx(defList, probe);
        if (defIdx < 0 && roll.vsType === 'AC' && roll.targetVal !== null) { const acHit = defList.findIndex((u, idx) => u.ac === roll.targetVal && (targetSide === 'foe' ? simFoeHp[idx] : simAllyHp[idx]) > 0); if (acHit >= 0) defIdx = acHit; }
        if (defIdx < 0) {
          const liveIdx = defList.findIndex((_, idx) => (targetSide === 'foe' ? simFoeHp[idx] : simAllyHp[idx]) > 0);
          defIdx = liveIdx >= 0 ? liveIdx : 0;
        }
        if (sb.actionTopology === 'status_control') actionTopology = 'status_control';
        else if (artifact?.fieldHazard) actionTopology = 'field_deploy';
        else if ((sem.topology === 'status_control' && dmgInfo.total === 0) || (/眩晕|束缚|缴械|破甲|嘲讽|威慑|定身|封锁/.test(`${move} ${act.result || ''}`) && dmgInfo.total === 0)) actionTopology = 'status_control';
        else if (isAoe) actionTopology = 'foe_aoe';
        else actionTopology = 'foe_single';
      }

      const defUnit = defList[defIdx];
      const effectiveAc = (roll.vsType === 'AC' && roll.targetVal !== null) ? roll.targetVal : defUnit.ac;
      const outcome = (actFormula || act.result) ? roll.outcome : (sb.outcome || 'hit');
      const isSelf = actionTopology === 'self';
      const isAssist = actionTopology === 'ally_assist';
      const isControl = actionTopology === 'status_control';
      const controlLabel = isControl ? ((`${move} ${act.result || ''}`.match(/眩晕|束缚|缴械|破甲|嘲讽|威慑|定身|压制|封锁|驱散/)?.[0]) || '控制') : '';

      const dmg = typeof sb.dmgNum === 'number' ? Math.max(0, sb.dmgNum) : dmgInfo.total;
      const trueDmg = Boolean(sb.trueDmg || sem.mech === '穿盾真伤' || /穿盾真伤|穿盾|真伤|无视护盾/.test(probe));
      const hitCount = isMultiHit ? (sb.hitCount || 3) : 1;
      const targetIdxs = (actionTopology === 'foe_aoe') ? defList.map((_, idx) => idx).filter(idx => (targetSide === 'foe' ? simFoeHp[idx] : simAllyHp[idx]) > 0 || idx === defIdx) : [defIdx];

      const pre = { allyHp: [...simAllyHp], allySh: [...simAllySh], allyVh: [...simAllyVh], foeHp: [...simFoeHp], foeSh: [...simFoeSh], foeVh: [...simFoeVh] };
      const tHp = targetSide === 'foe' ? simFoeHp : simAllyHp, tSh = targetSide === 'foe' ? simFoeSh : simAllySh, tVh = targetSide === 'foe' ? simFoeVh : simAllyVh;
      const preDefSwarmCnt = calcLiveSwarmCount(defUnit, tHp[defIdx]);

      // 严格只读放映（REDLINE-1）：仅忠实记录本轮部署的场地视觉标记
      const hazardsBefore = activeHazards.map(h => ({ ...h }));
      let spawnedHazard = null;
      if (artifact?.fieldHazard && outcome !== 'fumble') {
        spawnedHazard = { ...artifact.fieldHazard, targetSide, targetIdx: defIdx, bornBeat: bIdx };
        activeHazards.push(spawnedHazard);
      }
      const hazardsAfter = activeHazards.map(h => ({ ...h }));

      let missKind = null, defenseEvent = 'normal', shieldAbsorb = 0, shieldBroken = false, vehicleAbsorb = 0, vehicleBroken = false, hpDmg = 0, killed = false;
      const killedIdxs = [];

      if (isSelf || isAssist) {
        const isShieldOp = sem.form === '护盾' || /护盾|护罩|屏障|结界|铁壁|架盾|援护/.test(probe);
        defenseEvent = isShieldOp ? 'support_shield' : 'support_heal';
        if (isShieldOp) tSh[defIdx] = Math.min(36, tSh[defIdx] + Math.max(4, dmg));
        else tHp[defIdx] = Math.min(defUnit.maxHp, tHp[defIdx] + Math.max(2, dmg));
      } else if (outcome === 'miss' || outcome === 'fumble') {
        if (sb.missKind) { missKind = sb.missKind; defenseEvent = sb.missKind; }
        else if (outcome === 'fumble') { missKind = 'fumble'; defenseEvent = 'fumble'; }
        else if (roll.vsType === 'DC') { missKind = 'resist'; defenseEvent = 'resist'; }
        else if (/格挡|招架|弹开|抵挡|偏斜|BLOCK|DEFLECT|PARRY/i.test(act.result || '')) { missKind = 'deflect'; defenseEvent = 'deflect'; }
        else if (/闪避|躲避|躲开|DODGE|EVADE/i.test(act.result || '')) { missKind = 'dodge'; defenseEvent = 'dodge'; }
        else if (effectiveAc >= 15 || (roll.margin !== null && roll.margin >= -3)) { missKind = 'deflect'; defenseEvent = 'deflect'; }
        else { missKind = 'dodge'; defenseEvent = 'dodge'; }
      } else if (isControl) {
        defenseEvent = 'status_apply';
      } else if (sem.form === '异变' && dmg === 0) {
        defenseEvent = 'warp_apply';
      } else {
        for (const ti of targetIdxs) {
          let rem = dmg;
          if (trueDmg || isDotTick) { if (ti === defIdx && trueDmg) defenseEvent = 'true_dmg'; }
          else {
            if (tSh[ti] > 0 && rem > 0) { const ab = Math.min(tSh[ti], rem); tSh[ti] -= ab; rem -= ab; if (ti === defIdx) { shieldAbsorb = ab; if (tSh[ti] === 0) shieldBroken = true; } }
            if (tVh[ti] > 0 && rem > 0) { const ab = Math.min(tVh[ti], rem); tVh[ti] -= ab; rem -= ab; if (ti === defIdx) { vehicleAbsorb = ab; if (tVh[ti] === 0) vehicleBroken = true; } }
          }
          const prevHp = tHp[ti];
          const minFloor = (!sb.lethal && (hasLiveStat || parsedStatuses.length > 0) && defList[ti] && defList[ti].hp > 0) ? 1 : 0;
          const nextHp = (sb.lethal && ti === defIdx) ? 0 : Math.max(minFloor, prevHp - rem);
          const dealt = Math.max(0, prevHp - nextHp);
          tHp[ti] = nextHp;
          if (ti === defIdx) hpDmg = dealt;
          if (prevHp > 0 && tHp[ti] === 0) { killed = true; killedIdxs.push(ti); }
        }
        if (!trueDmg && !isDotTick) {
          if (shieldAbsorb > 0 && vehicleAbsorb === 0 && hpDmg === 0 && !shieldBroken) defenseEvent = 'shield_absorb';
          else if (vehicleBroken) defenseEvent = 'vehicle_break';
          else if (shieldBroken) defenseEvent = 'shield_break';
          else if (vehicleAbsorb > 0 && hpDmg === 0) defenseEvent = 'vehicle_absorb';
        } else if (isDotTick) defenseEvent = 'dot_tick';
      }

      const postDefSwarmCnt = calcLiveSwarmCount(defUnit, tHp[defIdx]);
      const swarmLoss = (defUnit.isSwarm && !isSelf && !isAssist && !isControl && outcome !== 'miss' && outcome !== 'fumble') ? Math.max(0, preDefSwarmCnt - postDefSwarmCnt) : 0;
      const post = { allyHp: [...simAllyHp], allySh: [...simAllySh], allyVh: [...simAllyVh], foeHp: [...simFoeHp], foeSh: [...simFoeSh], foeVh: [...simFoeVh] };

      const multiParts = [];
      if (isMultiHit && dmg > 0) {
        const base = Math.max(1, Math.floor(dmg / hitCount)); let rem = dmg;
        for (let k = 0; k < hitCount; k++) { const v = (k === hitCount - 1) ? Math.max(1, rem) : base; rem -= v; multiParts.push(v); }
      }

      const refMaxHp = Math.max(1, defUnit.maxHp), dmgRatio = K.clamp(dmg / refMaxHp, 0, 1.5);
      let intensityTier = typeof sb.intensityOverride === 'number' ? sb.intensityOverride : 1;
      if (typeof sb.intensityOverride !== 'number') {
        if (outcome === 'miss' || outcome === 'fumble') intensityTier = 0;
        else if (isDotTick || isControl || defenseEvent === 'warp_apply') intensityTier = 1;
        else if (isSelf || isAssist) intensityTier = dmgRatio >= 0.30 ? 2 : 1;
        else if (killed || dmgRatio >= 0.55) intensityTier = 3;
        else if (outcome === 'crit' || dmgRatio >= 0.30 || shieldBroken || vehicleBroken || swarmLoss >= 2) intensityTier = 2;
        else if (dmgRatio >= 0.12) intensityTier = 1;
        else intensityTier = 0;
      }

      const resolvedMech = sem.mech || (trueDmg ? '穿盾真伤' : (isDotTick ? 'DOT' : (isAoe ? 'AOE' : (isMultiHit ? '连击' : '单体'))));
      const orthoTags = {
        form: sem.form, elem: sem.elem, mech: resolvedMech,
        explicit: sem.explicitOrtho,
        rawTag: `[${sem.form}/${sem.elem}/${resolvedMech}]`
      };

      const mpM = move.match(/(?:MP|魔力|精力)\s*[-－]\s*(\d+)|耗蓝\s*(\d+)/i);
      const mpCost = mpM ? safeInt(mpM[1] || mpM[2], 0) : 0;
      const matchedSkillKey = Object.keys(skillMap).find(sk => sk && move.includes(stripItemName(sk)));
      const isActiveSkill = mpCost > 0 || Boolean(matchedSkillKey) || /主动技|奥义|战技|法术/.test(move);
      const beatSeedVal = (seed ^ Math.imul(bIdx + 1, 2654435761) ^ Math.imul(recipeSalt, 2246822519)) >>> 0;
      const artVariantProbe = artifact ? `${artifact.rawName || ''} ${artifact.name || ''} ${artifact.desc || ''}` : '';
      const varProbe = `${move} ${act.result || ''} ${unitPipeHint} ${artVariantProbe}`;
      const explicitVarId = sb.weaponVariant || sem.weaponVariant || '';
      const explicitVarMeta = explicitVarId ? findWeaponVariantOwner(explicitVarId) : null;
      const varInfo = explicitVarMeta
        ? { id: explicitVarMeta.id, label: explicitVarMeta.label, explicit: true, isCustom: Boolean(explicitVarMeta.isCustom), customVariant: explicitVarMeta.customVariant || null }
        : resolveWeaponVariant(sem.weaponKey, varProbe, worldDomain, beatSeedVal);
      beats.push({
        bIdx, side, targetSide, atkIdx, defIdx, targetIdxs, killedIdxs,
        actionTopology, isSelf, isAssist, isControl, controlLabel,
        mpCost, isActiveSkill,
        isCompanion, actorName: actActorName || atkUnit.name, atkName: actActorName || atkUnit.name, defName: defUnit.name, move, roll, rollTotal: roll.total, outcome, missKind, defenseEvent,
        orthoTags, routeTier: sem.routeTier,
        weaponKey: explicitVarMeta ? explicitVarMeta.weaponKey : sem.weaponKey,
        weaponLabel: sem.weaponLabel,
        weaponVariant: varInfo.id,
        weaponVariantLabel: varInfo.label,
        weaponVariantExplicit: varInfo.explicit,
        customWeaponVariant: varInfo.customVariant || null,
        vfxType: sb.trajectory || sem.trajectory, baseTrajectory: sb.trajectory || sem.trajectory,
        baseMaterial: sb.material || sem.material,
        baseCadence: sb.cadence || sem.cadence,
        toneKey: sb.toneOverride || sb.toneKey || sem.toneKey,
        isAoe: actionTopology === 'foe_aoe', isMultiHit, hitCount, multiParts, isSubEntityVolley: Boolean(artifact?.subEntities), isDotTick, artifact,
        swarmLoss, spawnedHazard, hazardsBefore, hazardsAfter,
        dmg, dmgParts: dmgInfo.parts, dmgRatio, hpDmg, shieldAbsorb, shieldBroken, vehicleAbsorb, vehicleBroken,
        fullAbsorb: defenseEvent === 'shield_absorb' || defenseEvent === 'vehicle_absorb',
        trueDmg, killed, zeroHpBehavior: killed ? defUnit.zeroHpBehavior : null,
        targetAc: effectiveAc, intensityTier, intensity: INTENSITY_PROFILES[intensityTier],
        pre, post, beatSeed: beatSeedVal
      });
    }

    const locFinal = String(envObj['地点'] || scene.loc || '').trim();
    const locSummary = String(envObj['地点简记'] || envObj['场景简记'] || scene.locSummary || '').trim();
    const time = String(envObj['时间'] || scene.time || '').trim();
    const envInferred = inferBiomeAndAtmo(locFinal, locSummary, time, scene);

    return {
      context: {
        floorId: typeof input.floorId === 'number' ? input.floorId : -1,
        kind: 'combat',
        seed, geneSeed,
        loc: locFinal, locSummary, time, indoor: envInferred.indoor,
        activeWorldPacks: domainInfo.activeWorldPacks, worldPackLabels: domainInfo.worldPackLabels, worldDomain, worldDomainLabel: domainInfo.worldDomainLabel,
        domainSubTone: domainInfo.domainSubTone, domainSubToneLabel: domainInfo.domainSubToneLabel,
        domainConfidence: domainInfo.confidence,
        domainInfo,
        adapterId: composedEnv.packIds.join('+'), adapterLabel: composedEnv.labelText,
        propStyle: envInferred.propStyle,
        biome: envInferred.biome,
        weather: envInferred.weather,
        atmo: envInferred.atmo,
        round: roundInfo,
        initiativeSide: roundInfo.initiativeSide
      },
      roster: { allies, foes },
      timeline: {
        events: beats,
        beatMs: beats.length === 1 ? 1560 : 1480
      },
      delta: {
        beatCount: beats.length,
        totalAllyDmg: beats.filter(b => b.side === 'ally' && !b.isSelf && !b.isAssist).reduce((s, b) => s + b.dmg, 0),
        totalFoeDmg: beats.filter(b => b.side === 'foe' && !b.isSelf && !b.isAssist).reduce((s, b) => s + b.dmg, 0),
        kills: beats.filter(b => b.killed).map(b => `${b.defName}(B${b.bIdx + 1})`),
        breaks: beats.filter(b => b.shieldBroken || b.vehicleBroken).map(b => `${b.defName}:${b.vehicleBroken ? '爆甲' : '破盾'}`),
        hazardsDeployed: beats.filter(b => b.spawnedHazard).map(b => `${b.spawnedHazard.label}(B${b.bIdx + 1})`)
      },
      control: {
        parserVersion: PARSER_VER,
        seed, geneSeed, recipeSalt, chaosMix, recipeLock
      }
    };
  }

  return {
    PARSER_VER, ORTHO_AXES, DOMAIN_LABELS, SUBTONE_LABELS, WEAPON_ARCHETYPES, WEAPON_VARIANTS,
    INTENSITY_PROFILES, ITEM_MODE_LABELS, STACK_STYLE_LABELS,
    extractOrthoTags, detectWorldDomain, resolveWeaponArchetype, resolveWeaponVariant, findWeaponVariantOwner,
    parseRollFormula, parseDamageBreakdown, parseItemProfile, resolveSemantics,
    normalizeCombatScene, parseRawFightBlock, calcLiveSwarmCount
  };
})(MONO_KERNEL, ATOMIC_UTILS, WORLD_ADAPTERS);
