// =========================================================================
// 03 Non Combat Theater Bundle.js — L2 非战与角色演出合集包 (v1.1.0 · 5轴原子化契约 · 全契约校准)
// 包含 4 套纯演出模块:
//   - character : MVU_CHARACTER_PARSER + CHARACTER_MODULE (角色登场/变化)
//   - check     : MVU_NONCOMBAT_PARSER + CHECK_MODULE     (非战检定/探索/社交)
//   - loot/lvup : MVU_NONCOMBAT_PARSER + LOOT_MODULE      (战利品/升级/v8.1.0结算)
//   - vignette  : MVU_NONCOMBAT_PARSER + VIGNETTE_MODULE  (危机/休整/任务/切景过场条)
// 前置依赖 (L1): 00 Shared Atomic Kernel (1).js (MONO_KERNEL, ATOMIC_UTILS, WORLD_ADAPTERS, MVU_ASSET_BRIDGE)
// 可选依赖 (L1.5): 02 Paint Engine Bundle.js (软接入 CQPixelEngine + __MVU_SPRITE_BANK__，缺省自动降级 portrait20)
// =========================================================================
/* ===== MODULE: 08-l2a-character-parser.js ===== */
/* ==================== L2a · 02_CHARACTER ATOMIC PARSER (v2.0.0-cq21) ==================== */
/* 纯函数原子解析器：Zero DOM，严格输出五轴纯原子 stageData = { context, roster, timeline, delta, control } */

const MVU_CHARACTER_PARSER = ((K, U, WA) => {
  'use strict';

  const PARSER_VER = '4.0.0-pure-universal-dna';

  function parsePanelMetrics(panelStr) {
    const s = String(panelStr || '');
    const hpM = s.match(/(?:MaxHP|HP|生命值?)\s*[:：=]?\s*(\d+)/i);
    const acM = s.match(/(?:AC|护甲|防御)\s*[:：=]?\s*(\d+)/i);
    const dcM = s.match(/(?:DC|难度|威压)\s*[:：=]?\s*(\d+)/i);
    const hp = hpM ? U.safeInt(hpM[1], 0) : 0;
    const ac = acM ? U.safeInt(acM[1], 0) : 0;
    const dc = dcM ? U.safeInt(dcM[1], 0) : 0;
    const isCivilian = (/平民|非战|无武装|普通人/.test(s) && hp === 0) || (hp === 0 && ac === 0 && dc === 0);
    let threat = 18;
    if (!isCivilian) {
      threat = K.clamp(Math.round(hp * 0.62 + ac * 1.45 + dc * 1.25), 22, 100);
      if (hp >= 80) threat = Math.max(threat, 88);
    }
    const statPills = [];
    if (hp > 0) statPills.push(`HP ${hp}`);
    if (ac > 0) statPills.push(`AC ${ac}`);
    if (dc > 0) statPills.push(`DC ${dc}`);
    return { hp, ac, dc, isCivilian, threat, statPills };
  }

  function extractTraits(details) {
    const out = { personality: '', speechStyle: '', quote: '', appearance: '', relation: '', status: '' };
    if (!Array.isArray(details)) return out;
    for (const d of details) {
      const k = String(d?.k || '').trim();
      const v = String(d?.v || '').trim();
      if (!k || !v) continue;
      if (/性格底色|性格|气质/.test(k)) out.personality = v;
      else if (/语言风格|口吻|语态/.test(k)) out.speechStyle = v;
      else if (/典型台词|台词|语录|口头禅/.test(k)) out.quote = v;
      else if (/外观|武装|外貌|装束|特征/.test(k)) out.appearance = out.appearance ? `${out.appearance} ${v}` : v;
      else if (/关系|态度|好感|阵营变化/.test(k)) out.relation = v;
      else if (/状态|伤势|阶段/.test(k)) out.status = v;
    }
    return out;
  }

  function decodeSpriteDna(profile, metrics, traits, envEnvelope, seed) {
    const full = [
      profile.target, profile.camp, profile.role, profile.panel,
      (profile.keywords || []).join(' '),
      (profile.details || []).map(d => `${d.k} ${d.v}`).join(' ')
    ].join(' ');
    const arch = U.classifyArchetype(full, /载具|装甲|机甲/.test(full));
    const headBase = /男|少年|大叔|硬汉/.test(full) ? 'male' : (/中性|学者|未知/.test(full) ? 'universal' : 'female');
    const faceSlot = /目镜|护目|赛博|扫光/.test(full) ? 'visor_scan'
      : (/眼罩|独眼|战损/.test(full) ? 'scarred'
      : (/觉醒|亮瞳|发光/.test(full) ? 'glow'
      : (/冷峻|冷酷|漠然/.test(full) ? 'cold'
      : (headBase === 'male' || /坚毅|严肃/.test(full) ? 'determined' : 'smile'))));
    const poseState = /浮空|漂浮|悬浮/.test(full) ? 'float' : (/倒地|重伤|昏迷/.test(full) ? 'downed' : 'stand');

    return {
      bodyRig: 'human', headBase, hairSlot: 'none', headSlot: 'none', faceSlot, garbSlot: 'neutral', handSlot: 'none', backSlot: 'none',
      blushMode: headBase === 'male' ? 'none' : 'auto', colorTheme: 'NEUTRAL', auraSlot: 'none', poseState,
      iconKey: K.classifyWeaponIcon(profile.role, full, ''), arch
    };
  }

  function resolveToneKey(profile, metrics, envEnvelope, changeDiff) {
    const full = `${profile.camp} ${profile.role} ${(profile.keywords || []).join(' ')}`;
    const hasFantasy = Boolean(envEnvelope?.hasFantasy);
    if (changeDiff && changeDiff.mode === 'change') {
      const pk = changeDiff.primaryKind;
      if (pk === 'camp_flip') return profile.isEnemy ? 'RED' : 'CYAN';
      if (pk === 'role_evolve') return hasFantasy ? 'GOLD' : 'CYAN';
      if (pk === 'relation_shift') return 'GREEN';
      if (pk === 'status_shift') return changeDiff.isRecovery ? 'GREEN' : 'RED';
    }
    if (profile.isEnemy) {
      if (hasFantasy && /暗影|亡灵|深渊|诅咒|幽影|灵体/.test(full) && !/红|血|火|炎|魔王/.test(full)) return 'VIOLET';
      return 'RED';
    }
    if (/友方|同伴|盟友/.test(profile.camp)) {
      if (/光明|圣焰|太阳|金/.test(full)) return 'GOLD';
      if (/自然|药|医|游侠|森|治愈/.test(full)) return 'GREEN';
      if (/骑士|剑|圣|先锋|卫|铁壁|翼装/.test(full)) return 'CYAN';
      return 'GOLD';
    }
    if (hasFantasy && /秘|占|灵|影/.test(full)) return 'VIOLET';
    if (/绯|红|双刃/.test(full)) return 'RED';
    if (/医|药|商|森/.test(full)) return 'GREEN';
    return 'GOLD';
  }

  function resolveStageVariant(profile, metrics, changeDiff) {
    if (changeDiff && changeDiff.mode === 'change') {
      if (changeDiff.primaryKind === 'camp_flip') return 'boss_rift';
      if (changeDiff.primaryKind === 'role_evolve') return 'heroic_cut';
      if (changeDiff.primaryKind === 'status_shift') return 'crisis_shift';
      return 'dossier';
    }
    if (metrics.threat >= 82 || /首领|BOSS|魔王|领主|统帅|霸主/i.test(`${profile.role} ${profile.target}`)) return 'boss_rift';
    if (metrics.isCivilian || /掌柜|侦探|学者|医师|商人|平民/.test(`${profile.role} ${profile.panel}`)) return 'dossier';
    if (profile.isEnemy || /骑士|剑士|战士|先锋|猎手|刺客|游侠|翼装/.test(profile.role)) return 'heroic_cut';
    return 'dossier';
  }

  function resolveWaveform(stageVariant, metrics, changeDiff) {
    if (changeDiff && changeDiff.mode === 'change') {
      if (changeDiff.primaryKind === 'camp_flip') return 'MANIC_SPIKE';
      if (changeDiff.primaryKind === 'role_evolve') return 'RESONANT_SINE';
      if (changeDiff.primaryKind === 'status_shift') return changeDiff.isRecovery ? 'RESONANT_SINE' : 'GLITCH_NOISE';
      if (changeDiff.primaryKind === 'relation_shift') return 'RESONANT_SINE';
    }
    if (stageVariant === 'boss_rift' || metrics.threat >= 80) return 'MANIC_SPIKE';
    if (stageVariant === 'heroic_cut') return 'SQUARE_DATA';
    return 'HEARTBEAT';
  }

  function computeCharacterDiff(curProfile, curMetrics, curTraits, opts = {}) {
    const isBaselineLost = Boolean(opts.isBaselineLost);
    const modeOverride = opts.modeOverride || 'auto';
    if (isBaselineLost || modeOverride === 'debut') {
      return { mode: 'debut', isBaselineLost, primaryKind: null, isRecovery: false, changeKinds: [], changes: [], prevProfile: null };
    }

    let prevProfile = null;
    if (K.isObj(opts.prevParsed)) {
      prevProfile = U.normalizeCharacterProfile(opts.prevParsed, opts.scene || {});
    } else if (K.isObj(opts.prevStat?.['角色']) && curProfile.coreName) {
      const prevEntry = opts.prevStat['角色'][curProfile.target] ?? opts.prevStat['角色'][curProfile.coreName];
      if (prevEntry !== undefined && prevEntry !== null) {
        const s = String(prevEntry);
        const segs = s.split(/[|｜]/).map(x => x.trim()).filter(Boolean);
        prevProfile = U.normalizeCharacterProfile({
          target: curProfile.target, coreName: curProfile.coreName,
          camp: /敌方|敌对/.test(s) ? '敌方' : (/友方|盟友|同伴/.test(s) ? '友方' : '中立'),
          role: segs[0] || curProfile.role,
          panel: segs.find(x => /HP|AC|DC/i.test(x)) || '',
          keywords: segs.slice(1, 4),
          details: [{ k: '档案快照', v: s }]
        }, {});
      }
    }

    if (!prevProfile) {
      return { mode: 'debut', isBaselineLost: false, primaryKind: null, isRecovery: false, changeKinds: [], changes: [], prevProfile: null };
    }

    const prevMetrics = parsePanelMetrics(prevProfile.panel);
    const prevTraits = extractTraits(prevProfile.details);
    const changes = [];
    const kinds = new Set();
    let isRecovery = false;

    if (prevProfile.camp && curProfile.camp && prevProfile.camp !== curProfile.camp) {
      kinds.add('camp_flip');
      changes.push({ field: '阵营', prev: prevProfile.camp, cur: curProfile.camp, toneKey: curProfile.isEnemy ? 'RED' : 'CYAN' });
    }
    if (prevProfile.role && curProfile.role && prevProfile.role !== curProfile.role) {
      kinds.add('role_evolve');
      changes.push({ field: '职阶', prev: prevProfile.role, cur: curProfile.role, toneKey: 'GOLD' });
    }
    if (prevMetrics.hp !== curMetrics.hp || prevMetrics.ac !== curMetrics.ac || prevMetrics.dc !== curMetrics.dc) {
      const hpDrop = prevMetrics.hp > 0 && curMetrics.hp < prevMetrics.hp;
      if (hpDrop && curMetrics.hp <= Math.max(4, Math.round(prevMetrics.hp * 0.35))) kinds.add('status_shift');
      else kinds.add('panel_upgrade');
      changes.push({ field: '面板', prev: prevProfile.panel || '平民', cur: curProfile.panel || '平民', toneKey: hpDrop ? 'RED' : 'GOLD' });
    }
    if (prevTraits.relation !== curTraits.relation && (prevTraits.relation || curTraits.relation)) {
      kinds.add('relation_shift');
      changes.push({ field: '关系', prev: prevTraits.relation || '初识', cur: curTraits.relation || '变化', toneKey: 'GREEN' });
    }
    if (prevTraits.status !== curTraits.status && (prevTraits.status || curTraits.status)) {
      kinds.add('status_shift');
      isRecovery = /恢复|痊愈|振作|站起|苏醒/.test(curTraits.status) && !/重伤|濒死|倒地/.test(curTraits.status);
      changes.push({ field: '状态', prev: prevTraits.status || '正常', cur: curTraits.status || '变化', toneKey: isRecovery ? 'GREEN' : 'RED' });
    }

    if (opts.forceChangeKind && opts.forceChangeKind !== 'auto') {
      kinds.add(opts.forceChangeKind);
      if (!changes.length) changes.push({ field: '状态', prev: '旧态', cur: '新态', toneKey: 'GOLD' });
    }

    const changeKinds = Array.from(kinds);
    if (!changeKinds.length && modeOverride !== 'change') {
      return { mode: 'debut', isBaselineLost: false, primaryKind: null, isRecovery: false, changeKinds: [], changes: [], prevProfile: null };
    }

    const priority = ['camp_flip', 'role_evolve', 'status_shift', 'relation_shift', 'panel_upgrade'];
    const primaryKind = (opts.forceChangeKind && opts.forceChangeKind !== 'auto')
      ? opts.forceChangeKind
      : (priority.find(k => kinds.has(k)) || changeKinds[0] || 'role_evolve');

    return { mode: 'change', isBaselineLost: false, primaryKind, isRecovery, changeKinds, changes: changes.slice(0, 3), prevProfile, prevMetrics, prevTraits };
  }

  function normalizeCharacterScene({ parsed, scene = {}, floorCtx = {}, statData = null, prevStat = null, prevParsed = null, controlOverrides = {} } = {}) {
    const profile = U.normalizeCharacterProfile(parsed, scene);
    const metrics = parsePanelMetrics(profile.panel);
    const traits = extractTraits(profile.details);

    const activePacks = Array.isArray(controlOverrides.worldPacks) && controlOverrides.worldPacks.length
      ? controlOverrides.worldPacks
      : WA.getEnabledPackIds();
    const envEnvelope = WA.composeEnvelope(activePacks);
    const worldDomain = envEnvelope.hasFantasy ? 'arcane' : 'grounded';

    const timebar = U.parseTimebarText(floorCtx.timebarText || '');
    const envStat = K.isObj(statData?.['环境']) ? statData['环境'] : {};
    const loc = String(envStat['地点'] || timebar.loc || scene.loc || '旧城区石街').trim();
    const locSummary = String(envStat['地点简记'] || envStat['场景简记'] || '').trim();
    const time = String(envStat['时间'] || timebar.time || '').trim();
    const bio = U.inferBiomeAndAtmo(loc, locSummary, time, scene);
    const seed = typeof scene.seed === 'number' ? (scene.seed >>> 0) : K.hash32(`${profile.target}|${profile.camp}|${profile.role}|${loc}`);
    const geneSeed = typeof controlOverrides.geneSeed === 'number' ? (controlOverrides.geneSeed >>> 0) : seed;

    const characterDiff = computeCharacterDiff(profile, metrics, traits, {
      prevParsed, prevStat, scene,
      isBaselineLost: Boolean(floorCtx.isBaselineLost),
      modeOverride: controlOverrides.modeOverride || 'auto',
      forceChangeKind: controlOverrides.changeKindOverride || 'auto'
    });

    const rawDna = decodeSpriteDna(profile, metrics, traits, envEnvelope, geneSeed);
    const dnaLock = K.isObj(controlOverrides.dnaLock) ? controlOverrides.dnaLock : {};
    const spriteDna = {
      bodyRig: (dnaLock.bodyRig && dnaLock.bodyRig !== 'auto') ? dnaLock.bodyRig : rawDna.bodyRig,
      headBase: (dnaLock.headBase && dnaLock.headBase !== 'auto') ? dnaLock.headBase : (rawDna.headBase || 'female'),
      hairSlot: (dnaLock.hairSlot && dnaLock.hairSlot !== 'auto') ? dnaLock.hairSlot : (rawDna.hairSlot || 'none'),
      headSlot: (dnaLock.headSlot && dnaLock.headSlot !== 'auto') ? dnaLock.headSlot : rawDna.headSlot,
      faceSlot: (dnaLock.faceSlot && dnaLock.faceSlot !== 'auto') ? dnaLock.faceSlot : rawDna.faceSlot,
      garbSlot: (dnaLock.garbSlot && dnaLock.garbSlot !== 'auto') ? dnaLock.garbSlot : rawDna.garbSlot,
      handSlot: (dnaLock.handSlot && dnaLock.handSlot !== 'auto') ? dnaLock.handSlot : rawDna.handSlot,
      auraSlot: (dnaLock.auraSlot && dnaLock.auraSlot !== 'auto') ? dnaLock.auraSlot : rawDna.auraSlot,
      poseState: (dnaLock.poseState && dnaLock.poseState !== 'auto') ? dnaLock.poseState : rawDna.poseState,
      legsSlot: (dnaLock.legsSlot && dnaLock.legsSlot !== 'auto') ? dnaLock.legsSlot : 'auto',
      backSlot: (dnaLock.backSlot && dnaLock.backSlot !== 'auto') ? dnaLock.backSlot : (rawDna.backSlot || 'none'),
      blushMode: (dnaLock.blushMode && dnaLock.blushMode !== 'auto') ? dnaLock.blushMode : (rawDna.blushMode || 'auto'),
      colorTheme: (dnaLock.colorTheme && dnaLock.colorTheme !== 'auto') ? dnaLock.colorTheme : (rawDna.colorTheme || 'NEUTRAL'),
      iconKey: rawDna.iconKey,
      arch: rawDna.arch
    };

    let prevSpriteDna = null;
    let prevToneKey = null;
    if (characterDiff.mode === 'change' && characterDiff.prevProfile) {
      prevSpriteDna = decodeSpriteDna(characterDiff.prevProfile, characterDiff.prevMetrics, characterDiff.prevTraits, envEnvelope, geneSeed ^ 0x51a3);
      prevToneKey = resolveToneKey(characterDiff.prevProfile, characterDiff.prevMetrics, envEnvelope, null);
    }

    const toneKey = resolveToneKey(profile, metrics, envEnvelope, characterDiff);
    const stageVariant = (controlOverrides.layoutLock && controlOverrides.layoutLock !== 'auto')
      ? controlOverrides.layoutLock
      : resolveStageVariant(profile, metrics, characterDiff);
    const waveform = (controlOverrides.waveLock && controlOverrides.waveLock !== 'auto')
      ? controlOverrides.waveLock
      : resolveWaveform(stageVariant, metrics, characterDiff);

    const frameBreakEligible = Boolean(
      (characterDiff.mode === 'debut' && (stageVariant === 'boss_rift' || metrics.threat >= 82)) ||
      (characterDiff.mode === 'change' && (characterDiff.primaryKind === 'camp_flip' || characterDiff.primaryKind === 'role_evolve'))
    );

    const sealMap = {
      debut: profile.isEnemy ? (metrics.threat >= 82 ? 'BOSS' : 'HOSTILE') : (/友方|同伴|盟友/.test(profile.camp) ? 'ALLY' : 'RECORD'),
      camp_flip: profile.isEnemy ? 'BETRAY' : 'ALLIED',
      role_evolve: 'EVOLVE',
      status_shift: characterDiff.isRecovery ? 'RECOVER' : (spriteDna.poseState === 'downed' ? 'DOWN' : 'WOUND'),
      relation_shift: 'BOND',
      panel_upgrade: 'UPGRADE'
    };
    const sealText = characterDiff.mode === 'change' ? (sealMap[characterDiff.primaryKind] || 'SHIFT') : sealMap.debut;
    const isPresetRig = false;
    const badgeText = characterDiff.mode === 'change'
      ? `CHAR // ${String(characterDiff.primaryKind || 'SHIFT').toUpperCase()}`
      : `CHAR // ${isPresetRig ? 'CQ2.1 RIG' : (stageVariant === 'boss_rift' ? 'MENACE' : (profile.isEnemy ? 'HOSTILE' : 'ENTRY'))}`;

    const isChange = characterDiff.mode === 'change';
    const timelineEvents = isChange
      ? [
          { phase: 'prev_hold', startMs: 0, endMs: 420, label: '旧态站场' },
          { phase: 'shift_peak', startMs: 420, endMs: 740, label: '形态/阵营蜕变', hitStopMs: frameBreakEligible ? 68 : 42, frameBreak: frameBreakEligible },
          { phase: 'settled', startMs: 740, endMs: 1850, label: '新态定格落章', sealAtMs: 880 }
        ]
      : [
          { phase: 'entry_drop', startMs: 0, endMs: 340, label: '骨骼跃入落地' },
          { phase: 'pose_strike', startMs: 340, endMs: 620, label: '亮武定格', hitStopMs: frameBreakEligible ? 72 : 32, frameBreak: frameBreakEligible },
          { phase: 'settled', startMs: 620, endMs: 1650, label: '厚牌展开落章', sealAtMs: 720 }
        ];

    return {
      context: {
        floorId: typeof floorCtx.floorId === 'number' ? floorCtx.floorId : -1,
        kind: 'character', seed, geneSeed,
        activeWorldPacks: envEnvelope.packIds,
        worldPackLabels: envEnvelope.labels,
        worldDomain, worldDomainLabel: envEnvelope.labelText,
        biome: bio.biome === 'auto' ? 'town' : bio.biome,
        indoor: bio.indoor,
        atmo: bio.atmo === 'auto' ? (profile.isEnemy && metrics.threat >= 80 ? 'war' : 'night') : bio.atmo,
        weather: bio.weather === 'auto' ? (profile.isEnemy && metrics.threat >= 80 ? 'embers' : 'dust') : bio.weather,
        loc, locSummary, time
      },
      roster: {
        character: { ...profile, metrics, traits, spriteDna, toneKey, stageVariant, waveform, sealText, badgeText }
      },
      timeline: { mode: characterDiff.mode, beatMs: isChange ? 620 : 550, durationMs: isChange ? 1850 : 1650, events: timelineEvents },
      delta: {
        characterDiff: {
          mode: characterDiff.mode, isBaselineLost: characterDiff.isBaselineLost,
          primaryKind: characterDiff.primaryKind, isRecovery: characterDiff.isRecovery,
          changeKinds: characterDiff.changeKinds, changes: characterDiff.changes,
          prevSpriteDna, prevToneKey,
          prevCamp: characterDiff.prevProfile?.camp || '',
          prevRole: characterDiff.prevProfile?.role || ''
        }
      },
      control: {
        parserVersion: PARSER_VER,
        engineVersion: typeof CQPixelEngine !== 'undefined' ? CQPixelEngine.VERSION : '2.8.1',
        paletteId: K.prefs.paletteId,
        perfTier: K.prefs.perfTier,
        playbackSpeed: K.prefs.playbackSpeed,
        enableFrameBreak: K.prefs.enableFrameBreak,
        cqColorMode: controlOverrides.cqColorMode || 'cq_orig',
        outlineMode: controlOverrides.outlineMode || 'auto',
        outlineRatio: typeof controlOverrides.outlineRatio === 'number' ? K.clamp(controlOverrides.outlineRatio, 0.1, 0.4) : 0.20,
        animPreset: controlOverrides.animPreset || 'theater',
        plaquePreview: Boolean(controlOverrides.plaquePreview),
        customRig: controlOverrides.customRig || null,
        dnaLock,
        layoutLock: controlOverrides.layoutLock || 'auto',
        waveLock: controlOverrides.waveLock || 'auto'
      }
    };
  }

  return { PARSER_VER, parsePanelMetrics, decodeSpriteDna, normalizeCharacterScene };
})(MONO_KERNEL, ATOMIC_UTILS, WORLD_ADAPTERS);

/* ===== MODULE: 09-l2b-character-renderer.js ===== */
/* ==================== L2b · 02_CHARACTER CQPixelEngine v2.1 RENDERER (v2.2.0-pure-cq21) ==================== */
/* 纯渲染层：Zero DOM / Zero Regex，100% 纯净基于 CQPixelEngine v2.1 骨骼逆仿射光栅引擎（已彻底移除粗糙 MVU 粗墨引擎） */

const CHARACTER_MODULE = ((K, P) => {
  'use strict';

  const RENDERER_VER = '3.1.0-pure-cq-lazy';
  const resolveHostWin = () => {
    if (typeof ATOMIC_UTILS !== 'undefined' && typeof ATOMIC_UTILS.resolveHostWin === 'function') return ATOMIC_UTILS.resolveHostWin();
    try { if (typeof window !== 'undefined' && window && window.top && window.top.localStorage) return window.top; } catch (_) {}
    try { if (typeof globalThis !== 'undefined' && globalThis && globalThis.top && globalThis.top.localStorage) return globalThis.top; } catch (_) {}
    if (typeof window !== 'undefined' && window) return window;
    return typeof globalThis !== 'undefined' ? globalThis : {};
  };
  const getEngine = () => {
    if (typeof CQPixelEngine !== 'undefined') return CQPixelEngine;
    const hw = resolveHostWin();
    return (hw && hw.CQPixelEngine) || (typeof globalThis !== 'undefined' ? globalThis.CQPixelEngine || null : null);
  };
  const getRigLib = () => {
    if (typeof MVU_CHARACTER_RIG_LIB !== 'undefined') return MVU_CHARACTER_RIG_LIB;
    const hw = resolveHostWin();
    return (hw && hw.MVU_CHARACTER_RIG_LIB) || (typeof globalThis !== 'undefined' ? globalThis.MVU_CHARACTER_RIG_LIB || null : null);
  };
  let _cqRenderer = null;
  const getCqRenderer = () => {
    const E = getEngine();
    if (!E || typeof E.createRenderer !== 'function') return null;
    if (!_cqRenderer) _cqRenderer = E.createRenderer();
    return _cqRenderer;
  };
  let spriteCv = null;
  let spriteImgData = null;
  let spriteImgW = 0;
  let spriteImgH = 0;
  let shatterCv = null;

  function ensureSpriteCanvas(w, h) {
    if (!spriteCv) spriteCv = K.createOffscreen(w, h);
    if (spriteCv && (spriteCv.width !== w || spriteCv.height !== h)) {
      spriteCv.width = w;
      spriteCv.height = h;
    }
    return spriteCv;
  }

  function releaseSpriteCache() {
    K.releaseCanvas(spriteCv);
    K.releaseCanvas(shatterCv);
    spriteCv = null;
    spriteImgData = null;
    spriteImgW = 0;
    spriteImgH = 0;
    shatterCv = null;
    if (_cqRenderer && typeof _cqRenderer.clearCache === 'function') {
      try { _cqRenderer.clearCache(); } catch (_) {}
    }
  }

  // --- 纯净 CQPixelEngine v2.1 高精骨骼光栅绘制（舞台 / 战斗木牌 / __MVU_SPRITE_BANK__ 共享） ---
  function drawRigOnMainCtx(ctx, dna, centerX, groundY, pal, tone, toneKey, frameState, opts = {}) {
    const Engine = getEngine(), RigLib = getRigLib(), cqRenderer = getCqRenderer();
    if (!Engine || !RigLib || !cqRenderer) {
      if (ctx && typeof K.drawPortrait20 === 'function') {
        const h = (Number(dna?.seed) || 1) >>> 0;
        const pGenes = { shoulder: h % 8, head: (h >>> 3) % 12, glint: (h >>> 7) % 7, prop: (h >>> 10) % 6 };
        K.drawPortrait20(ctx, pGenes, Math.round((centerX ?? 64) - 10), Math.round((groundY ?? 64) - 22), Boolean(opts.flipX), pal, tone, {}, dna?.archetype || dna?.arch || 'human');
      }
      return { rig: null, outlineMode: 'none', width: 20, height: 20, bbox: null, hasPixels: true, fallback: 'portrait20' };
    }
    const { rig, paletteOverride } = RigLib.resolveRigAndPalette(dna, pal, tone, toneKey, {
      cqColorMode: opts.cqColorMode || 'cq_orig',
      customRig: opts.customRig || null,
      blinking: Boolean(frameState.blinking),
      scanStep: frameState.scanStep || 0
    });

    const posedRig = RigLib.sampleTheaterRigPose(rig, frameState, dna);
    const perfTier = opts.perfTier || K.prefs.perfTier;
    const renderP = opts.renderP || (perfTier === 'eco' ? 2 : 4);

    let outlineMode = opts.outlineMode && opts.outlineMode !== 'auto'
      ? opts.outlineMode
      : (rig.outlineMode || 'none');
    let outlineColor = opts.outlineColor || null;
    if (opts.rimHex && outlineMode !== 'rim') {
      outlineMode = 'rim';
      outlineColor = opts.rimHex;
    }
    const outlineRatio = typeof opts.outlineRatio === 'number'
      ? opts.outlineRatio
      : (rig.defaultOutlineRatio || rig.outlineRatio || 0.20);

    let finalOverride = paletteOverride;
    if (opts.hitFlash) {
      finalOverride = {};
      for (const k of Object.keys(posedRig.palette || {})) finalOverride[k] = pal.K3;
    }

    const res = cqRenderer.renderToBuffer(posedRig, {
      pixelScale: renderP,
      paletteOverride: finalOverride,
      outlineMode,
      outlineRatio,
      outlineColor
    });

    const hasPixels = Boolean(res.bbox && res.bbox.maxY >= res.bbox.minY);
    const cv = ensureSpriteCanvas(res.width, res.height);
    if (!cv || !ctx) {
      return { rig: posedRig, outlineMode, width: res.width, height: res.height, bbox: res.bbox, hasPixels };
    }

    const sCtx = cv.getContext('2d');
    if (!spriteImgData || spriteImgW !== res.width || spriteImgH !== res.height) {
      spriteImgData = sCtx.createImageData(res.width, res.height);
      spriteImgW = res.width;
      spriteImgH = res.height;
    }
    spriteImgData.data.set(res.data);
    sCtx.putImageData(spriteImgData, 0, 0);

    const maxBoxH = opts.maxDrawH || 74;
    const maxBoxW = opts.maxDrawW || 86;
    const rawScale = Math.min(maxBoxH / (posedRig.stageH || 32), maxBoxW / (posedRig.stageW || 32));
    const minCell = (maxBoxH <= 44 || maxBoxW <= 44) ? 1.0 : 1.5;
    let cellPx;
    if (opts.integerSnap !== false && rawScale >= 1.0) {
      const intFloor = Math.min(3, Math.floor(rawScale));
      cellPx = (intFloor >= 2 && (intFloor / rawScale) >= 0.72)
        ? intFloor
        : Math.max(minCell, Math.min(2.6, Math.round(rawScale * 2) / 2));
    } else {
      cellPx = Math.max(minCell, Math.min(2.6, Math.round(rawScale * 2) / 2));
    }
    const drawW = Math.round((res.width / renderP) * cellPx);
    const drawH = Math.round((res.height / renderP) * cellPx);

    const bottomRatio = hasPixels ? ((res.bbox.maxY + 1) / res.height) : 0.92;
    const centerRatio = hasPixels ? (((res.bbox.minX + res.bbox.maxX) * 0.5) / res.width) : 0.5;
    let dx = Math.round(centerX - drawW * centerRatio);
    let dy = Math.round(groundY - drawH * bottomRatio);
    if (opts.safeRect && K.isObj(opts.safeRect)) {
      const sr = opts.safeRect;
      const sx0 = Number.isFinite(Number(sr.x0)) ? Number(sr.x0) : 0;
      const sy0 = Number.isFinite(Number(sr.y0)) ? Number(sr.y0) : 0;
      const sx1 = Number.isFinite(Number(sr.x1)) ? Number(sr.x1) : (sx0 + drawW);
      const sy1 = Number.isFinite(Number(sr.y1)) ? Number(sr.y1) : (sy0 + drawH);
      dx = (sx1 - sx0) >= drawW ? K.clamp(dx, sx0, sx1 - drawW) : Math.round((sx0 + sx1 - drawW) * 0.5);
      dy = (sy1 - sy0) >= drawH ? K.clamp(dy, sy0, sy1 - drawH) : Math.round((sy0 + sy1 - drawH) * 0.5);
    }

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (opts.flipX) {
      ctx.translate(dx + drawW, dy);
      ctx.scale(-1, 1);
      ctx.drawImage(cv, 0, 0, res.width, res.height, 0, 0, drawW, drawH);
    } else {
      ctx.drawImage(cv, 0, 0, res.width, res.height, dx, dy, drawW, drawH);
    }
    ctx.restore();

    return { rig: posedRig, outlineMode, width: drawW, height: drawH, dx, dy, bbox: res.bbox, hasPixels };
  }

  // --- 零耦合 2.5D 战斗木牌化渲染器 ---
  function drawPlaqueBaseOnVirtual(vCtx, cx, groundY, pal, tone, isDowned, opts = {}) {
    const maxW = Number.isFinite(Number(opts.maxW)) ? Number(opts.maxW) : 42;
    const maxH = Number.isFinite(Number(opts.maxH)) ? Number(opts.maxH) : 46;
    const pw = K.clamp(Math.round(maxW), 28, 42);
    const ph = K.clamp(Math.round(maxH), 32, 46);
    const slipX = isDowned ? (pw < 36 ? 2 : 3) : 0;
    const slipY = isDowned ? 2 : 0;
    const vwLim = (vCtx && vCtx.canvas && vCtx.canvas.width) ? vCtx.canvas.width : 240;
    const px = K.clamp(Math.round(cx - pw / 2) + slipX, 2, Math.max(2, vwLim - pw - 2));
    const py = Math.max(2, Math.round(groundY - ph) + slipY);

    K.drawBeveledCard(vCtx, px, py, pw, ph, pal, tone, { active: Boolean(opts.active), hatch: true });
    vCtx.fillStyle = tone.mid;
    vCtx.fillRect(px + 2, py + 2, pw - 4, 2);

    const hpPct = typeof opts.hpPct === 'number' ? opts.hpPct : (isDowned ? 0.14 : 0.88);
    K.drawSegmentedBar(vCtx, px + 3, py + ph - 6, pw - 6, 4, hpPct, pal, { segs: 6, hiCol: tone.hi, midCol: tone.mid });

    if (isDowned) {
      K.drawJaggedLine(vCtx, px + 5, py + 7, px + pw - 5, py + ph - 9, 4, 2, 77, pal.RED.mid, 1);
    }
    return { px, py, pw, ph };
  }

  function renderBattlePlaque(ctx, vCtx, ox, oy, dna, vCx, vGroundY, pal, tone, toneKey, frameState, opts = {}) {
    const isDowned = dna?.poseState === 'downed';
    const box = drawPlaqueBaseOnVirtual(vCtx, vCx, vGroundY, pal, tone, isDowned, opts);
    return {
      paintSpriteOnMain: () => {
        const mainCx = ox + (box.px + box.pw * 0.5) * 2;
        const mainGroundY = oy + (box.py + box.ph - 8) * 2;
        return drawRigOnMainCtx(ctx, dna, mainCx, mainGroundY, pal, tone, toneKey, frameState, {
          ...opts,
          maxDrawW: (box.pw - 6) * 2,
          maxDrawH: (box.ph - 12) * 2
        });
      }
    };
  }

  // --- 零耦合跨模块精灵银行 (__MVU_SPRITE_BANK__ V2) ---
  function getSpriteBank() {
    const root = resolveHostWin();
    if (!root.__MVU_SPRITE_BANK__) root.__MVU_SPRITE_BANK__ = new Map();
    return root.__MVU_SPRITE_BANK__;
  }

  function registerToSpriteBank(name, dna, meta = {}, customRig = null) {
    const key = (typeof ATOMIC_UTILS !== 'undefined' && ATOMIC_UTILS.stripCampSuffix) ? ATOMIC_UTILS.stripCampSuffix(name) : String(name || '').trim();
    if (!key) return false;
    const pal = K.getPal();
    const tone = K.getTone(pal, meta.toneKey || 'GOLD');
    const Engine = getEngine(), RigLib = getRigLib();
    if (!Engine || !RigLib) return null;
    const resolved = RigLib.resolveRigAndPalette(dna, pal, tone, meta.toneKey || 'GOLD', {
      cqColorMode: meta.cqColorMode || 'cq_orig',
      customRig
    });
    if (typeof MVU_ASSET_BRIDGE !== 'undefined' && typeof MVU_ASSET_BRIDGE.saveSpriteToken === 'function') {
      MVU_ASSET_BRIDGE.saveSpriteToken(key, {
        scopeId: meta.scopeId || '',
        aliases: meta.aliases || [],
        rig: Engine.clone(resolved.rig),
        dna: { ...dna },
        meta: { ...meta }
      });
      return true;
    }
    const bank = getSpriteBank();

    bank.set(key, {
      schema: 'MVU_CHAR_TOKEN_V2',
      engineVersion: Engine.VERSION,
      name: key,
      dna: { ...dna },
      rig: Engine.clone(resolved.rig),
      meta: { ...meta },
      drawSprite: (mainCtx, centerX, groundY, palIn, toneIn, frameState, opts = {}) =>
        drawRigOnMainCtx(mainCtx, dna, centerX, groundY, palIn || pal, toneIn || tone, meta.toneKey || 'GOLD', frameState || {}, {
          customRig: customRig || resolved.rig,
          ...opts
        }),
      drawPlaque: (mainCtx, vCtx, ox, oy, vCx, vGroundY, palIn, toneIn, frameState, opts = {}) =>
        renderBattlePlaque(mainCtx, vCtx, ox, oy, dna, vCx, vGroundY, palIn || pal, toneIn || tone, meta.toneKey || 'GOLD', frameState || {}, {
          customRig: customRig || resolved.rig,
          ...opts
        })
    });
    return true;
  }

  function removeFromSpriteBank(name, scopeId = '') {
    if (typeof MVU_ASSET_BRIDGE !== 'undefined' && typeof MVU_ASSET_BRIDGE.removeSpriteToken === 'function') {
      return MVU_ASSET_BRIDGE.removeSpriteToken(name, scopeId);
    }
    const bank = getSpriteBank();
    const key = String(name || '').trim();
    if (!key) return false;
    const scoped = scopeId ? `${String(scopeId).trim()}::${key}` : '';
    return (scoped && bank.delete(scoped)) || bank.delete(key);
  }

  function listSpriteBank(scopeIdFilter) {
    if (typeof MVU_ASSET_BRIDGE !== 'undefined' && typeof MVU_ASSET_BRIDGE.listSpriteTokens === 'function') {
      return MVU_ASSET_BRIDGE.listSpriteTokens(scopeIdFilter);
    }
    return Array.from(getSpriteBank().values()).map(item => ({
      name: item.name,
      scopeId: item.scopeId || 'global',
      schema: item.schema,
      engineVersion: item.engineVersion,
      role: item.meta?.role || '',
      camp: item.meta?.camp || ''
    }));
  }

  function drawMoodHorizonOsc(vCtx, vw, vh, horizonY, mode, tSec, pixStep, focusX, pal, tone, intensity = 0.85) {
    K.fillBayer(vCtx, 0, horizonY - 8, vw, 8, 3, tone.dark);
    K.fillBayer(vCtx, 0, horizonY, vw, 9, 4, tone.dark);
    K.fillBayer(vCtx, Math.max(0, focusX - 24), horizonY - 10, 48, 20, 6, tone.dark);

    const maxAmp = Math.max(3, Math.round(7 * K.clamp(intensity, 0.35, 1.35)));
    let prevX = 2, prevY = horizonY;
    for (let x = 5; x < vw - 2; x += 3) {
      let dy = 0, isPeak = false;
      const dist = Math.abs(x - focusX);
      const focusBoost = dist < 24 ? (1 + (1 - dist / 24) * 0.55) : 0.72;
      if (mode === 'MANIC_SPIKE') {
        const ph = (x + pixStep * 6) % 15;
        if (ph === 0) { dy = -maxAmp * focusBoost; isPeak = true; }
        else if (ph === 3) { dy = maxAmp * 0.85 * focusBoost; isPeak = true; }
        else dy = Math.sin(x * 0.65 + tSec * 20) * (maxAmp * 0.45);
      } else if (mode === 'SQUARE_DATA') {
        const b = Math.floor((x + pixStep * 4) / 9) % 4;
        dy = (b === 0 ? -0.85 : (b === 2 ? 0.7 : 0)) * maxAmp * focusBoost;
        isPeak = b === 0;
      } else if (mode === 'RESONANT_SINE') {
        const s = Math.sin(x * 0.22 - tSec * 7.5) * 0.65 + Math.cos(x * 0.44 + tSec * 11) * 0.35;
        dy = s * maxAmp * focusBoost;
        isPeak = Math.abs(s) > 0.72;
      } else if (mode === 'GLITCH_NOISE') {
        const hv = ((x * 19 + pixStep * 23) % 15) - 7;
        dy = (hv / 7) * maxAmp * focusBoost;
        isPeak = Math.abs(hv) > 5;
      } else {
        const ph = (x + pixStep * 3) % 24;
        if (ph === 0) { dy = -maxAmp * focusBoost; isPeak = true; }
        else if (ph === 3) { dy = maxAmp * 0.68 * focusBoost; isPeak = true; }
        else dy = Math.sin(x * 0.3 + tSec * 8) * (maxAmp * 0.24);
      }
      const ny = K.clamp(Math.round(horizonY + dy), 6, vh - 6);
      K.drawPxLine(vCtx, prevX, prevY + 1, x, ny + 1, tone.dark, 1);
      K.drawPxLine(vCtx, prevX, prevY, x, ny, isPeak ? pal.K3 : tone.hi, 1);
      prevX = x; prevY = ny;
    }
  }

  function drawClassicMonoShatter(vCtx, vw, vh, cx, cy, prog, seed, pal, scaleHint = 1) {
    if (prog <= 0 || prog >= 1) return;
    const rng = K.makeRng(seed ^ 0x7719aa);
    const sc = K.clamp(Number(scaleHint) || 1, 0.56, 1.0);
    const safeCx = K.clamp(Math.round(cx), Math.min(18, Math.round(vw * 0.2)), Math.max(18, vw - 18));
    const safeCy = K.clamp(Math.round(cy), Math.min(14, Math.round(vh * 0.28)), Math.max(14, vh - 14));
    const shards = 13;
    const holeR = K.clamp(Math.round(Math.min(vw * 0.12, vh * 0.28)), 9, 17);
    const maxR = Math.hypot(vw, vh);
    for (let i = 0; i < shards; i++) {
      const fadeAt = 0.55 + (i % 4) * 0.11;
      if (prog > fadeAt) continue;
      const a0 = (i / shards) * Math.PI * 2 + (rng() - 0.5) * 0.14;
      const a1 = ((i + 1) / shards) * Math.PI * 2 + (rng() - 0.5) * 0.10;
      const rIn = holeR + (i % 3) * 2;
      const p0x = K.clamp(Math.round(safeCx + Math.cos(a0) * rIn), 2, vw - 2);
      const p0y = K.clamp(Math.round(safeCy + Math.sin(a0) * rIn), 2, vh - 2);
      const p1x = K.clamp(Math.round(safeCx + Math.cos(a1) * rIn), 2, vw - 2);
      const p1y = K.clamp(Math.round(safeCy + Math.sin(a1) * rIn), 2, vh - 2);
      const o0x = Math.round(safeCx + Math.cos(a0) * maxR), o0y = Math.round(safeCy + Math.sin(a0) * maxR);
      const o1x = Math.round(safeCx + Math.cos(a1) * maxR), o1y = Math.round(safeCy + Math.sin(a1) * maxR);
      vCtx.save();
      vCtx.beginPath();
      vCtx.moveTo(p0x, p0y); vCtx.lineTo(o0x, o0y); vCtx.lineTo(o1x, o1y); vCtx.lineTo(p1x, p1y);
      vCtx.closePath();
      vCtx.fillStyle = (i % 3 === 0) ? pal.K1 : pal.K0;
      vCtx.fill();
      vCtx.restore();
      K.drawPxLine(vCtx, p0x, p0y, o0x, o0y, (i % 2 === 0) ? pal.K3 : pal.K2, 1);
      K.drawPxLine(vCtx, p0x, p0y, p1x, p1y, pal.K3, 1);
    }
    const flyP = K.easeOutExpo(Math.min(1, prog * 1.4));
    for (let k = 0; k < 14; k++) {
      const ang = (k / 14) * Math.PI * 2 + 0.25;
      const dist = (8 + flyP * (20 + (k % 4) * 9)) * sc;
      const sx = K.clamp(Math.round(safeCx + Math.cos(ang) * dist), 2, vw - 4);
      const sy = K.clamp(Math.round(safeCy + Math.sin(ang) * dist * 0.72), 2, vh - 4);
      vCtx.fillStyle = pal.K0; vCtx.fillRect(sx - 1, sy - 1, 4, 3);
      vCtx.fillStyle = (k % 2 === 0) ? pal.K3 : pal.K2; vCtx.fillRect(sx, sy, 2, 1);
    }
  }

  function drawSolidDustClods(vCtx, cx, groundY, prog, pal) {
    if (prog <= 0 || prog >= 1) return;
    const p = K.easeOutCubic(prog);
    const dirs = [-1, -0.5, 0.5, 1];
    for (let i = 0; i < dirs.length; i++) {
      const dx = Math.round(dirs[i] * (4 + p * 14));
      const dy = Math.round(-Math.sin(prog * Math.PI) * (3 + (i % 2) * 3));
      const x = cx + dx, y = groundY + dy;
      vCtx.fillStyle = pal.K0; vCtx.fillRect(x - 1, y - 1, 4, 4);
      vCtx.fillStyle = (i % 2 === 0) ? pal.K3 : pal.K2; vCtx.fillRect(x, y, 2, 2);
    }
  }

  function drawSpriteAura(vCtx, cx, cy, auraSlot, tSec, pal, tone) {
    if (!auraSlot || auraSlot === 'none') return;
    if (auraSlot === 'holy_motes' || auraSlot === 'arcane_ring') {
      for (let i = 0; i < 4; i++) {
        const ang = tSec * 2.2 + (i / 4) * Math.PI * 2;
        const px = Math.round(cx + Math.cos(ang) * 18);
        const py = Math.round(cy + Math.sin(ang) * 12);
        K.drawSolidDiamond(vCtx, px, py, i % 2 === 0 ? 2 : 1, pal, pal.K3, tone.hi, tone.mid);
      }
    } else if (auraSlot === 'dark_sparks') {
      for (let i = 0; i < 4; i++) {
        const px = Math.round(cx - 14 + ((i * 9 + Math.round(Math.sin(tSec * 4 + i) * 3)) % 28));
        const py = Math.round(cy + 14 - ((tSec * 18 + i * 9) % 30));
        vCtx.fillStyle = pal.K0; vCtx.fillRect(px - 1, py - 1, 4, 4);
        vCtx.fillStyle = i % 2 === 0 ? tone.mid : pal.K2; vCtx.fillRect(px, py, 2, 2);
      }
    } else if (auraSlot === 'dust_gust') {
      for (let i = 0; i < 3; i++) {
        const px = Math.round(cx - 16 + ((tSec * 24 + i * 11) % 32));
        const py = Math.round(cy + 14 - (i % 2) * 3);
        vCtx.fillStyle = pal.K0; vCtx.fillRect(px - 1, py - 1, 4, 3);
        vCtx.fillStyle = pal.K2; vCtx.fillRect(px, py, 2, 1);
      }
    }
  }

  function normalizeData(kind, parsed, scene, floorCtx) {
    return P.normalizeCharacterScene({
      parsed, scene, floorCtx,
      statData: floorCtx?.statData || floorCtx?.rawStat || scene?.statData || null,
      prevStat: floorCtx?.prevStat || floorCtx?.prevStatData || scene?.prevStat || null,
      prevParsed: scene?.prevParsed || floorCtx?.prevParsed || null,
      controlOverrides: scene?.controlOverrides || {}
    });
  }
  function getDurationMs(stageData) { return stageData?.timeline?.durationMs || 1650; }
  function getPreviewMs(stageData, durMs) {
    const isChange = stageData?.delta?.characterDiff?.mode === 'change';
    return Math.min(durMs - 80, isChange ? 1020 : 840);
  }
  function getTriggers(stageData) {
    const out = [];
    const evs = stageData?.timeline?.events || [];
    for (let i = 0; i < evs.length; i++) {
      if (evs[i].hitStopMs > 0) out.push({ id: `ch_stop_${i}`, atMs: evs[i].startMs, stopMs: evs[i].hitStopMs, invMs: 0 });
    }
    return out;
  }

  function WA_SAFE_PAL(basePal) {
    return typeof WORLD_ADAPTERS !== 'undefined' ? WORLD_ADAPTERS.getEffectivePalette(basePal) : basePal;
  }

  function renderFrame(ctx, vCanvas, rect, simMs, durMs, stageData, fxState) {
    const { w, h } = rect;
    const pal = WA_SAFE_PAL(fxState?.pal || K.getPal());
    const ch = stageData.roster.character;
    const diff = stageData.delta.characterDiff;
    const ctxData = stageData.context;
    const ctrlCfg = stageData.control;
    const isChange = diff.mode === 'change';

    const vw = vCanvas.width, vh = vCanvas.height;
    const vCtx = vCanvas.getContext('2d', { alpha: false });
    vCtx.imageSmoothingEnabled = false;
    const metrics = fxState?.metrics || (typeof K.computeStageMetrics === 'function'
      ? K.computeStageMetrics(w, h, vw, vh)
      : { w, h, vw, vh, scale: K.clamp(vw / 240, 0.56, 1), isNarrow: w < 430, isCompact: w < 340, safeBox: { x0: 8, x1: vw - 8, y0: 4, y1: vh - 4, w: vw - 16, h: vh - 8 } });
    const safeBox = metrics.safeBox;

    const tSec = simMs * 0.001;
    const pixStep = Math.floor(simMs / 90);
    const switchMs = 420;
    const showingPrev = isChange && simMs < switchMs && Boolean(diff.prevSpriteDna);
    const activeDna = showingPrev ? diff.prevSpriteDna : ch.spriteDna;
    const activeToneKey = showingPrev ? (diff.prevToneKey || ch.toneKey) : ch.toneKey;
    const tone = K.getTone(pal, activeToneKey);

    const bgCv = K.getBakedBg(vw, vh, ctxData.biome, ctxData.atmo, ctxData.indoor, ctxData.seed, pal, fxState?.paletteId || K.prefs.paletteId);
    if (bgCv) vCtx.drawImage(bgCv, 0, 0);
    else { vCtx.fillStyle = pal.K0; vCtx.fillRect(0, 0, vw, vh); }

    const horizonY = Math.round(vh * 0.44);
    const spriteAnchorX = Math.max(safeBox.x0 + 14, Math.round(vw * (metrics.isCompact ? 0.21 : 0.23)));
    const groundY = Math.min(vh - 5, safeBox.y1);

    drawMoodHorizonOsc(vCtx, vw, vh, horizonY, ch.waveform, tSec, pixStep, spriteAnchorX, pal, tone, (isChange && simMs >= 380 && simMs <= 760) ? 1.25 : 0.88);

    let shakeX = 0, shakeY = 0;
    let vSpriteCx = spriteAnchorX;
    let vSpriteGroundY = groundY;
    let strikeKick = 0, landSquash = 0, rimHex = null, hitFlash = false;

    if (!isChange) {
      const dropP = K.clamp(simMs / 280, 0, 1);
      const easeDrop = K.easeOutCubic(dropP);
      const dropSpanX = Math.min(Math.round(22 * metrics.scale), Math.max(5, spriteAnchorX - safeBox.x0 - 4));
      const dropArcY = Math.round(10 * metrics.scale);
      vSpriteCx = K.clamp(Math.round(spriteAnchorX - (1 - easeDrop) * dropSpanX), safeBox.x0 + 6, safeBox.x1 - 6);
      vSpriteGroundY = Math.max(safeBox.y0 + 12, Math.round(groundY - Math.sin(dropP * Math.PI) * dropArcY));
      if (simMs >= 260 && simMs <= 370) {
        landSquash = Math.sin(((simMs - 260) / 110) * Math.PI);
        drawSolidDustClods(vCtx, spriteAnchorX, groundY, (simMs - 260) / 260, pal);
      } else if (simMs > 370 && simMs < 540) {
        drawSolidDustClods(vCtx, spriteAnchorX, groundY, (simMs - 260) / 280, pal);
      }
      if (simMs >= 340 && simMs <= 760) {
        const sp = (simMs - 340) / 420;
        strikeKick = Math.sin(Math.min(1, sp) * Math.PI);
        if (ch.stageVariant === 'boss_rift' || ch.metrics.threat >= 78) rimHex = tone.hi;
      }
      if (simMs >= 340 && simMs <= 490 && ch.stageVariant === 'boss_rift') {
        const dec = 1 - (simMs - 340) / 150;
        shakeX = Math.round(Math.sin(simMs * 0.55) * 2.2 * metrics.scale * dec);
        shakeY = Math.round(1.2 * metrics.scale * dec);
      }
    } else {
      if (simMs >= 320 && simMs < switchMs) {
        shakeX = (pixStep % 2 === 0) ? -1 : 1;
        const pPre = (simMs - 320) / (switchMs - 320);
        for (let i = 0; i < 4; i++) {
          const ang = (i / 4) * Math.PI * 2 + pPre * 2.2;
          const r = Math.round(18 * metrics.scale * (1 - pPre));
          K.drawSolidDiamond(vCtx, spriteAnchorX + Math.cos(ang) * r, groundY - 16 + Math.sin(ang) * r * 0.7, 2, pal, pal.K3, tone.hi, tone.mid);
        }
      } else if (simMs >= switchMs && simMs <= 780) {
        const sp = (simMs - switchMs) / 360;
        hitFlash = simMs < switchMs + 55;
        rimHex = tone.hi;
        strikeKick = (diff.primaryKind === 'status_shift' && !diff.isRecovery) ? 0 : Math.sin(Math.min(1, sp) * Math.PI);
        K.drawShockRing(vCtx, spriteAnchorX, groundY - 15, Math.round(20 * metrics.scale), Math.round(9 * metrics.scale), sp, pal, tone);
        if (diff.primaryKind === 'camp_flip' || diff.primaryKind === 'role_evolve') {
          shakeX = Math.round(Math.sin(simMs * 0.6) * 2.2 * metrics.scale * (1 - sp));
        }
      } else if (simMs > 780 && (diff.primaryKind === 'role_evolve' || diff.primaryKind === 'camp_flip')) {
        rimHex = tone.mid;
      }
    }

    const frameState = {
      tSec,
      breath: Math.floor(simMs / 460) % 2 === 1,
      scanStep: Math.floor(simMs / 110),
      blinking: (simMs % 3200) > 3060,
      strikeKick,
      landSquash,
      animPreset: ctrlCfg.animPreset || 'theater'
    };

    vCtx.fillStyle = pal.K0;
    vCtx.fillRect(Math.max(1, vSpriteCx - 12), groundY - 1, 24, 3);
    vCtx.fillStyle = pal.K1;
    vCtx.fillRect(Math.max(2, vSpriteCx - 9), groundY, 18, 1);
    drawSpriteAura(vCtx, vSpriteCx, vSpriteGroundY - 16, activeDna.auraSlot, tSec, pal, tone);

    const dw = vw * 2, dh = vh * 2;
    const ox = Math.floor((w - dw) / 2), oy = Math.floor((h - dh) / 2);
    const mainSafeRect = { x0: ox + 2, y0: oy + 2, x1: ox + dw - 2, y1: oy + dh - 2 };

    const spriteOpts = {
      cqColorMode: ctrlCfg.cqColorMode,
      outlineMode: ctrlCfg.outlineMode,
      outlineRatio: ctrlCfg.outlineRatio,
      customRig: showingPrev ? null : ctrlCfg.customRig,
      rimHex,
      hitFlash,
      perfTier: ctrlCfg.perfTier,
      integerSnap: true,
      safeRect: mainSafeRect
    };

    let plaqueHandle = null;
    if (ctrlCfg.plaquePreview) {
      plaqueHandle = renderBattlePlaque(ctx, vCtx, ox, oy, activeDna, vSpriteCx, groundY, pal, tone, activeToneKey, frameState, {
        ...spriteOpts,
        maxW: Math.min(42, Math.round(vw * 0.28)),
        maxH: Math.min(46, vh - 6),
        active: !showingPrev,
        hpPct: ch.metrics.isCivilian ? 1 : K.clamp(ch.metrics.hp / Math.max(20, ch.metrics.hp), 0.15, 1)
      });
    }

    const cardX = Math.max(spriteAnchorX + (metrics.isCompact ? 18 : 22), Math.round(vw * (metrics.isCompact ? 0.42 : 0.45)));
    const cardW = Math.max(52, vw - cardX - 4);
    const cardY = 4, cardH = Math.max(36, vh - 8);
    const cardSlideP = K.easeOutCubic(K.clamp((simMs - 100) / 240, 0, 1));
    const slideSpan = Math.min(18, Math.round(cardW * 0.24));
    const cxDraw = Math.round(cardX + (1 - cardSlideP) * slideSpan);
    const headBarH = cardH < 44 ? 8 : 10;
    const footH = cardH < 44 ? 7 : 8;
    const footY = cardY + cardH - footH - 2;
    const barY = Math.min(footY - 6, cardY + headBarH + Math.max(10, Math.round((footY - (cardY + headBarH)) * 0.56)));
    const showIcon = cardW >= 82 && cardH >= 46;
    K.drawBeveledCard(vCtx, cxDraw, cardY, cardW, cardH, pal, tone, { active: (isChange && simMs >= switchMs) || ch.stageVariant === 'boss_rift', hatch: true });
    vCtx.fillStyle = tone.mid; vCtx.fillRect(cxDraw + 2, cardY + 2, cardW - 4, headBarH);
    vCtx.fillStyle = tone.hi; vCtx.fillRect(cxDraw + 2, cardY + 2 + headBarH, cardW - 4, 1);

    if (showIcon) K.drawMatrix16(vCtx, ch.spriteDna.iconKey, cxDraw + cardW - 18, cardY + headBarH + 4, pal, tone, 1);

    const barW = Math.max(24, cardW - (showIcon ? 24 : 10));
    const barPct = ch.metrics.isCivilian ? 0.35 : K.clamp(ch.metrics.threat / 100, 0.2, 1);
    K.drawSegmentedBar(vCtx, cxDraw + 4, barY, barW, 5, barPct * cardSlideP, pal, { segs: metrics.isCompact ? 6 : 8, hiCol: tone.hi, midCol: tone.mid });

    vCtx.fillStyle = pal.K0; vCtx.fillRect(cxDraw + 3, footY, cardW - 6, footH);
    vCtx.fillStyle = tone.dark; vCtx.fillRect(cxDraw + 3, footY, cardW - 6, 1);

    const sealEv = (stageData.timeline.events || []).find(e => e.sealAtMs);
    if (sealEv && simMs >= sealEv.sealAtMs) {
      const sealX = K.clamp(cxDraw + cardW - 18, cxDraw + 16, vw - 14);
      const sealY = Math.min(footY - 6, cardY + headBarH + 10);
      K.drawPixelSeal(vCtx, ch.sealText, sealX, sealY, K.clamp((simMs - sealEv.sealAtMs) / 220, 0, 1), pal, tone);
    }

    K.drawWeather(vCtx, vw, vh, ctxData.weather, tSec, ctxData.seed, pal, ctrlCfg.perfTier);

    ctx.save();
    ctx.fillStyle = pal.K0; ctx.fillRect(0, 0, w, h);
    ctx.translate(shakeX * 2, shakeY * 2);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(vCanvas, 0, 0, vw, vh, ox, oy, dw, dh);

    let renderMeta = null;
    if (plaqueHandle) {
      renderMeta = plaqueHandle.paintSpriteOnMain();
    } else {
      const leftZoneMaxW = Math.max(36, Math.round((cardX - 4) * 2));
      renderMeta = drawRigOnMainCtx(ctx, activeDna, ox + vSpriteCx * 2, oy + vSpriteGroundY * 2, pal, tone, activeToneKey, frameState, {
        ...spriteOpts,
        maxDrawH: Math.round(h * 0.76),
        maxDrawW: Math.min(Math.round(w * 0.36), leftZoneMaxW)
      });
    }

    const breakEv = (stageData.timeline.events || []).find(e => e.frameBreak);
    if (breakEv && ctrlCfg.enableFrameBreak && simMs >= breakEv.startMs && simMs <= breakEv.startMs + 340) {
      if (!shatterCv) shatterCv = K.createOffscreen(vw, vh);
      if (shatterCv) {
        if (shatterCv.width !== vw || shatterCv.height !== vh) { shatterCv.width = vw; shatterCv.height = vh; }
        const shCtx = shatterCv.getContext('2d');
        shCtx.clearRect(0, 0, vw, vh);
        shCtx.imageSmoothingEnabled = false;
        drawClassicMonoShatter(shCtx, vw, vh, spriteAnchorX, groundY - 14, (simMs - breakEv.startMs) / 340, ctxData.seed, pal, metrics.scale);
        ctx.drawImage(shatterCv, 0, 0, vw, vh, ox, oy, dw, dh);
      }
    }
    ctx.restore();

    ctx.save();
    ctx.translate(shakeX, shakeY);
    const badgeMaxW = Math.max(76, Math.floor(w * (metrics.isCompact ? 0.44 : 0.52)));
    K.drawCornerBadge(ctx, ctrlCfg.plaquePreview ? 'TOKEN // CQ2.1' : ch.badgeText, pal, tone, badgeMaxW);

    if (cardSlideP > 0.35) {
      const tx = ox + (cxDraw + 4) * 2, tw = Math.max(44, (cardW - 8) * 2);
      const nameTxt = ch.coreName || ch.target;
      const roleTxt = showingPrev ? (diff.prevRole || ch.role) : ch.role;
      const headMidY = oy + (cardY + 2 + headBarH * 0.5) * 2;
      const subMidY = oy + (cardY + headBarH + Math.max(6, Math.round((barY - (cardY + headBarH)) * 0.52))) * 2;
      ctx.fillStyle = pal.K0;
      ctx.font = (metrics.isCompact ? '900 10.5px' : '900 12px') + ' "JetBrains Mono","PingFang SC",monospace';
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(nameTxt.slice(0, 8), tx, headMidY, Math.max(44, tw * 0.56));
      ctx.font = (metrics.isCompact ? '800 8px' : '800 9px') + ' "JetBrains Mono","PingFang SC",monospace';
      ctx.textAlign = 'right';
      ctx.fillText(roleTxt.slice(0, 8), tx + tw, headMidY + 0.5, Math.max(36, tw * 0.42));

      const subLine = ch.metrics.statPills.length > 0
        ? `[${showingPrev ? diff.prevCamp : ch.camp}] ${ch.metrics.statPills.join(' · ')}`
        : `[${showingPrev ? diff.prevCamp : ch.camp}] ${ch.traits.personality || ch.panel || '档案记录'}`;
      K.drawComicText(ctx, subLine, tx, subMidY, pal.K3, pal.K0, 'left', (metrics.isCompact ? '800 8px' : '800 9px') + ' "JetBrains Mono","PingFang SC",monospace', 1.8, Math.max(36, tw - (showIcon ? 32 : 8)));

      let footText = '';
      if (isChange && simMs >= switchMs && diff.changes.length > 0) {
        const c0 = diff.changes[0];
        footText = `${c0.field}: ${c0.prev} → ${c0.cur}`;
      } else if (ch.traits.quote) {
        footText = `“${ch.traits.quote}”`;
      } else {
        footText = (ch.keywords || []).slice(0, 3).join(' · ') || ctxData.loc;
      }
      K.drawComicText(ctx, footText, tx + 1, oy + (footY + footH * 0.5) * 2, tone.hi, pal.K0, 'left', (metrics.isCompact ? '800 8px' : '800 8.5px') + ' "JetBrains Mono","PingFang SC",monospace', 1.6, Math.max(36, tw - 4));
    }
    ctx.restore();

    return {
      simMs, durMs,
      phase: showingPrev ? 'prev_hold' : (isChange ? 'changed' : 'debut'),
      activeToneKey,
      dna: activeDna,
      outlineMode: renderMeta?.outlineMode || ctrlCfg.outlineMode
    };
  }

  return {
    RENDERER_VER,
    get ENGINE_VER() { const E = getEngine(); return (E && E.VERSION) ? E.VERSION : 'fallback-portrait20'; },
    normalizeData, getDurationMs, getPreviewMs, getTriggers, renderFrame,
    drawRigOnMainCtx, renderBattlePlaque,
    registerToSpriteBank, removeFromSpriteBank, listSpriteBank,
    releaseSpriteCache,
    clearCache: releaseSpriteCache
  };
})(MONO_KERNEL, MVU_CHARACTER_PARSER);

/* ===== MODULE: 10-l2-noncombat-actor-helper.js ===== */
/* ==================== L2 · MVU_NONCOMBAT_ACTOR_HELPER (v1.0.0 · 软接入骨架与木牌银行) ==================== */
const MVU_NONCOMBAT_ACTOR_HELPER = ((K, A, WA, CharMod) => {
  'use strict';
  const resolveHostWin = () => {
    if (A && typeof A.resolveHostWin === 'function') return A.resolveHostWin();
    try { if (typeof window !== 'undefined' && window && window.top && window.top.localStorage) return window.top; } catch (_) {}
    try { if (typeof globalThis !== 'undefined' && globalThis && globalThis.top && globalThis.top.localStorage) return globalThis.top; } catch (_) {}
    if (typeof window !== 'undefined' && window) return window;
    return typeof globalThis !== 'undefined' ? globalThis : {};
  };
  const getBridge = () => {
    if (typeof MVU_ASSET_BRIDGE !== 'undefined') return MVU_ASSET_BRIDGE;
    const hw = resolveHostWin();
    return (hw && hw.MVU_ASSET_BRIDGE) || (typeof globalThis !== 'undefined' ? globalThis.MVU_ASSET_BRIDGE || null : null);
  };
  const getEngine = () => {
    if (typeof CQPixelEngine !== 'undefined') return CQPixelEngine;
    const hw = resolveHostWin();
    return (hw && hw.CQPixelEngine) || (typeof globalThis !== 'undefined' ? globalThis.CQPixelEngine || null : null);
  };
  const getRigLib = () => {
    if (typeof MVU_CHARACTER_RIG_LIB !== 'undefined') return MVU_CHARACTER_RIG_LIB;
    const hw = resolveHostWin();
    return (hw && hw.MVU_CHARACTER_RIG_LIB) || (typeof globalThis !== 'undefined' ? globalThis.MVU_CHARACTER_RIG_LIB || null : null);
  };

  function resolveActiveScopeId() {
    const Bridge = getBridge();
    try {
      if (Bridge && typeof Bridge.listWorldPacks === 'function') {
        const custom = Bridge.listWorldPacks().find(p => p && p.enabled && p.packId);
        if (custom) return String(custom.packId);
      }
    } catch (_) {}
    try {
      if (WA && typeof WA.getEnabledPacks === 'function') {
        const customWa = WA.getEnabledPacks().find(p => p && typeof p === 'object' && p.isCustomAssetPack && p.id);
        if (customWa) return String(customWa.id);
      }
      if (WA && typeof WA.getEnabledPackIds === 'function') {
        const ids = WA.getEnabledPackIds();
        if (Array.isArray(ids) && ids.length > 0 && ids[0]) return String(ids[0]);
      }
    } catch (_) {}
    return '';
  }

  function resolveBankEntry(name, scopeId) {
    try {
      const hw = resolveHostWin();
      const bank = (hw && hw.__MVU_SPRITE_BANK__)
        || (typeof globalThis !== 'undefined' && globalThis.__MVU_SPRITE_BANK__)
        || (typeof window !== 'undefined' && window.__MVU_SPRITE_BANK__);
      if (!bank) return null;
      const rawName = String(name || '').trim();
      const cleanName = A && typeof A.stripCampSuffix === 'function' ? A.stripCampSuffix(rawName) : rawName;
      if (!rawName && !cleanName) return null;
      const activeScope = scopeId || resolveActiveScopeId();
      if (typeof bank.resolve === 'function') {
        return bank.resolve(cleanName || rawName, { scopeId: activeScope }) || null;
      }
      if (typeof bank.get !== 'function') return null;
      const aliases = (bank.__aliases && typeof bank.__aliases.get === 'function') ? bank.__aliases : null;
      const lookupDirect = (k) => {
        if (!k) return null;
        const direct = bank.get(k);
        if (direct) return direct;
        if (aliases) {
          const canon = aliases.get(k);
          if (canon) return bank.get(canon) || null;
        }
        return null;
      };
      const names = cleanName && cleanName !== rawName ? [cleanName, rawName] : [cleanName || rawName];
      if (activeScope) {
        for (const n of names) {
          const hit = lookupDirect(`${activeScope}::${n}`);
          if (hit) return hit;
        }
      }
      for (const n of names) {
        const hit = lookupDirect(n);
        if (hit) return hit;
      }
      return null;
    } catch (_) {
      return null;
    }
  }

  function drawActorToken(ctx, opts = {}) {
    if (!ctx) return { used: 'none' };
    const name = String(opts.name || 'Hero').trim();
    const cx = Math.round(opts.cx ?? 48);
    const cy = Math.round(opts.cy ?? 60);
    const scale = Math.max(1, Number(opts.scale || 1));
    const facing = opts.facing === -1 ? -1 : 1;
    const pose = String(opts.pose || 'idle');
    const tSec = Number(opts.tSec || 0);
    const pal = opts.pal || K.getPal();
    const toneKey = opts.toneKey || 'GOLD';
    const tone = K.getTone(pal, toneKey);
    const archetype = String(opts.archetype || 'human');
    const seed = Number(opts.seed || K.hash32(name));
    const scopeId = opts.scopeId || resolveActiveScopeId();

    const maxDrawW = Math.round((opts.maxDrawW || 30) * scale);
    const maxDrawH = Math.round((opts.maxDrawH || 32) * scale);
    const isHdMain = Boolean(opts.hdMain) || maxDrawH >= 44;
    const renderP = Math.max(1, Math.round(opts.renderP || (isHdMain ? 4 : 2)));
    const integerSnap = opts.integerSnap !== undefined ? Boolean(opts.integerSnap) : isHdMain;
    const safeRect = opts.safeRect || null;
    const bobAmp = isHdMain ? 2 : 1;
    const bob = pose === 'victory' ? -Math.round(Math.abs(Math.sin(tSec * 7.5)) * 3 * bobAmp)
      : (pose === 'walk' ? -Math.round(Math.abs(Math.sin(tSec * 9.0)) * 1.5 * bobAmp) : 0);
    const jitter = pose === 'hurt' ? Math.round(Math.sin(tSec * 18) * 2 * bobAmp) : 0;
    const phaseMap = { idle: 'idle', walk: 'idle', cast: 'attack', victory: 'float', hurt: 'hit' };
    const mappedPhase = phaseMap[pose] || 'idle';

    // 1) 优先命中 __MVU_SPRITE_BANK__ V2 作用域木牌（严格对齐 drawSprite(ctx, centerX, groundY, pal, tone, frameState, opts) 签名）
    const bankHit = resolveBankEntry(name, scopeId);
    if (bankHit && typeof bankHit.drawSprite === 'function') {
      try {
        ctx.save();
        bankHit.drawSprite(ctx, cx + jitter, cy + bob, pal, tone, {
          tSec,
          phase: mappedPhase,
          progress: pose === 'hurt' ? 0.28 : (pose === 'cast' ? 0.45 : 0),
          breath: Math.sin(tSec * 4.2) > 0 ? 1 : 0,
          strikeKick: pose === 'cast' ? 0.65 : 0
        }, {
          maxDrawW,
          maxDrawH,
          renderP,
          integerSnap,
          safeRect,
          flipX: facing === -1,
          hitFlash: pose === 'hurt' && Math.sin(tSec * 24) > 0.4
        });
        ctx.restore();
        return { used: 'sprite_bank_fn', scopeId };
      } catch (_) {}
    }

    // 2) 若加载了 02 Paint Engine，驱动 CQPixelEngine 真实骨骼姿态（优先复用木牌 rig，否则程序化中性剪影）
    const Engine = getEngine(), RigLib = getRigLib();
    if (CharMod && typeof CharMod.drawRigOnMainCtx === 'function' && Engine && RigLib) {
      try {
        const dna = {
          seed,
          archetype,
          arch: archetype,
          role: opts.role || '',
          camp: opts.camp || 'ally',
          poseState: pose === 'victory' ? 'float' : 'stand'
        };
        const frameState = {
          tSec,
          phase: mappedPhase,
          breath: Math.sin(tSec * 4.2) > 0,
          strikeKick: pose === 'cast' ? 0.65 : 0,
          landSquash: 0,
          animPreset: pose === 'victory' ? 'float' : 'idle'
        };
        CharMod.drawRigOnMainCtx(ctx, dna, cx + jitter, cy + bob, pal, tone, toneKey, frameState, {
          customRig: bankHit && bankHit.rig ? bankHit.rig : null,
          maxDrawW,
          maxDrawH,
          renderP,
          integerSnap,
          safeRect,
          flipX: facing === -1,
          outlineMode: 'cq02',
          cqColorMode: opts.cqColorMode || (isHdMain ? 'cq_orig' : 'mvu')
        });
        return { used: bankHit ? 'sprite_bank_rig' : 'cq_proc_rig', scopeId };
      } catch (_) {}
    }

    // 3) 零硬依赖降级：使用 00 内核 20x20 木刻像素头像 + 2.5D 底座（高清主画布自动 2x 整数缩放）
    const pxMul = isHdMain ? Math.max(1, Math.min(3, Math.floor(Math.min(maxDrawW, maxDrawH) / 26) || 2)) : 1;
    const size = 20;
    const cardW = (size + 6) * pxMul, cardH = (size + 8) * pxMul;
    let drawCx = cx + jitter;
    let drawCy = cy + bob;
    if (safeRect && K.isObj(safeRect)) {
      const sx0 = Number.isFinite(Number(safeRect.x0)) ? Number(safeRect.x0) : 0;
      const sy0 = Number.isFinite(Number(safeRect.y0)) ? Number(safeRect.y0) : 0;
      const sx1 = Number.isFinite(Number(safeRect.x1)) ? Number(safeRect.x1) : (sx0 + cardW);
      const sy1 = Number.isFinite(Number(safeRect.y1)) ? Number(safeRect.y1) : (sy0 + cardH);
      drawCx = K.clamp(drawCx, sx0 + Math.ceil(cardW * 0.5), Math.max(sx0 + Math.ceil(cardW * 0.5), sx1 - Math.ceil(cardW * 0.5)));
      drawCy = K.clamp(drawCy, sy0 + Math.ceil(cardH * 0.85), Math.max(sy0 + Math.ceil(cardH * 0.85), sy1));
    }
    const ox = Math.round(drawCx / pxMul - size / 2);
    const oy = Math.round(drawCy / pxMul - size * 0.82);
    const h = (Number(seed) || 1) >>> 0;
    const pGenes = { shoulder: h % 8, head: (h >>> 3) % 12, glint: (h >>> 7) % 7, prop: (h >>> 10) % 6 };

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (pxMul !== 1) ctx.scale(pxMul, pxMul);
    K.drawBeveledCard(ctx, ox - 3, oy - 3, size + 6, size + 8, pal, tone, { active: pose === 'victory' });
    if (typeof K.drawPortrait20 === 'function') {
      K.drawPortrait20(ctx, pGenes, ox, oy, facing === -1, pal, tone, { breath: Math.sin(tSec * 4.2) > 0 }, archetype);
    }
    ctx.restore();
    return { used: 'portrait20_fallback', scopeId };
  }

  return { resolveActiveScopeId, resolveBankEntry, drawActorToken };
})(
  MONO_KERNEL,
  ATOMIC_UTILS,
  WORLD_ADAPTERS,
  typeof CHARACTER_MODULE !== 'undefined' ? CHARACTER_MODULE : null
);

/* ===== MODULE: 11-l2a-noncombat-parser.js ===== */
/* ==================== L2a · MVU_NONCOMBAT_PARSER (v1.0.0-atomic · 零DOM纯解析) ==================== */
const MVU_NONCOMBAT_PARSER = ((K, A, WA) => {
  'use strict';
  const PARSER_VER = '1.0.0-noncombat-atomic';

  function buildBaseContext(kind, parsed, scene, floorCtx) {
    const stat = K.isObj(floorCtx?.statData) ? floorCtx.statData : (K.isObj(floorCtx?.rawStat) ? floorCtx.rawStat : (K.isObj(scene?.statData) ? scene.statData : {}));
    const env = K.isObj(stat['环境']) ? stat['环境'] : {};
    const loc = String(env['地点'] || floorCtx?.loc || scene?.loc || '').trim();
    const locSummary = String(env['地点简记'] || env['场景简记'] || floorCtx?.locSummary || '').trim();
    const time = String(env['时间'] || floorCtx?.time || '').trim();
    const inferred = A.inferBiomeAndAtmo(loc, locSummary, time, scene || {});
    const resolvedBiome = inferred.biome === 'auto' ? 'town' : inferred.biome;
    const resolvedAtmo = inferred.atmo === 'auto' ? 'day' : inferred.atmo;
    const rawWeather = String(scene?.weather || floorCtx?.weather || inferred.weather || 'dust').trim();
    const weather = (!rawWeather || rawWeather === 'auto') ? 'dust' : rawWeather;
    const seed = Number.isFinite(Number(scene?.seed)) ? (Number(scene.seed) >>> 0) : K.hash32(`${kind}|${loc}|${parsed?.topic || parsed?.title || ''}`);
    const defaultDomain = (WA && typeof WA.composeEnvelope === 'function' && WA.composeEnvelope().hasFantasy) ? 'arcane' : 'grounded';
    const worldDomain = A.normalizeWorldDomain(scene?.worldDomain || defaultDomain);
    return {
      floorId: Number.isFinite(Number(floorCtx?.floorId)) ? Number(floorCtx.floorId) : -1,
      kind,
      seed,
      geneSeed: Number.isFinite(Number(scene?.geneSeed)) ? (Number(scene.geneSeed) >>> 0) : seed,
      worldDomain,
      loc: loc || '未知区域',
      locSummary,
      time,
      weather,
      biome: resolvedBiome,
      indoor: Boolean(inferred.indoor),
      atmo: resolvedAtmo,
      round: { num: 1, tag: 'R01' },
      initiativeSide: 'neutral'
    };
  }

  function extractHeroUnit(stat, scene) {
    const hero = K.isObj(stat?.['主角']) ? stat['主角'] : {};
    const name = String(hero['姓名'] || hero['名称'] || scene?.heroName || '主角').trim() || '主角';
    const role = String(hero['职业与等级'] || hero['职业'] || scene?.heroRole || '').trim();
    const weapon = String(hero['当前武器'] || '').trim();
    const archetype = A.classifyArchetype(`${name} ${role} ${weapon}`, false);
    return {
      id: 'hero', name, side: 'ally', isHero: true,
      archetype, roleText: role, weaponText: weapon, seed: K.hash32(`hero|${name}`)
    };
  }

  function classifyCheckCategory(text) {
    const s = String(text || '');
    if (/潜行|匿踪|隐蔽|偷窃|开锁|渗透|暗杀|窃听/.test(s)) return { cat: 'stealth', pose: 'walk', toneKey: 'VIOLET', badge: 'STEALTH' };
    if (/交涉|说服|威吓|欺骗|魅惑|谈判|议价|演讲|安抚/.test(s)) return { cat: 'social', pose: 'cast', toneKey: 'GOLD', badge: 'SOCIAL' };
    if (/奥术|魔法|仪式|祈祷|解析|符文|感知|灵视|通灵/.test(s)) return { cat: 'arcane', pose: 'cast', toneKey: 'CYAN', badge: 'ARCANA' };
    if (/锻造|炼金|修理|拆弹|医疗|包扎|骇入|破解|工程/.test(s)) return { cat: 'craft', pose: 'cast', toneKey: 'GREEN', badge: 'CRAFT' };
    if (/察觉|侦查|搜索|追踪|调查|观察|鉴定|聆听/.test(s)) return { cat: 'observe', pose: 'idle', toneKey: 'CYAN', badge: 'INVESTIGATE' };
    return { cat: 'athletic', pose: 'walk', toneKey: 'GOLD', badge: 'CHECK' };
  }

  function normalizeCheckScene(kind, parsed = {}, scene = {}, floorCtx = {}) {
    const context = buildBaseContext('check', parsed, scene, floorCtx);
    const stat = K.isObj(floorCtx?.statData) ? floorCtx.statData : (K.isObj(floorCtx?.rawStat) ? floorCtx.rawStat : (K.isObj(scene?.statData) ? scene.statData : {}));
    const hero = extractHeroUnit(stat, scene);

    const rawChecks = Array.isArray(parsed?.checks) && parsed.checks.length > 0
      ? parsed.checks
      : [{
          topic: parsed?.topic || scene?.meta?.topic || '行动检定',
          formula: parsed?.formula || '',
          result: parsed?.result || '',
          effect: parsed?.effect || ''
        }];

    const events = rawChecks.slice(0, 6).map((ck, idx) => {
      const topic = String(ck?.topic || parsed?.topic || '行动检定').trim();
      const formula = String(ck?.formula || '').trim();
      const result = String(ck?.result || '').trim();
      const effect = String(ck?.effect || '').trim();
      const roll = A.parseRollFormula(formula, result);
      const catInfo = classifyCheckCategory(`${topic} ${effect}`);
      const isPass = roll.outcome === 'crit' || roll.outcome === 'hit' || roll.outcome === 'auto';
      const toneKey = roll.outcome === 'crit' ? 'GOLD'
        : (roll.outcome === 'fumble' ? 'RED' : (isPass ? 'GREEN' : 'RED'));
      const stamp = roll.outcome === 'crit' ? 'CRIT // PASS'
        : (roll.outcome === 'fumble' ? 'FUMBLE // FAIL' : (isPass ? 'CHECK // PASS' : 'CHECK // FAIL'));
      const endPose = roll.outcome === 'crit' || isPass ? 'victory' : 'hurt';
      return {
        bIdx: idx, topic, formula, result, effect, roll,
        category: catInfo.cat, catBadge: catInfo.badge,
        actPose: catInfo.pose, endPose, isPass, toneKey, stamp
      };
    });

    const beatMs = 1550;
    return {
      context,
      roster: { allies: [hero], foes: [], character: null },
      timeline: { events, beatMs, durationMs: Math.max(1650, events.length * beatMs + 250) },
      delta: { isSettlement: false, hasTurnDelta: false },
      control: { isStudio: Boolean(floorCtx?.isStudio) }
    };
  }

  function normalizeLootScene(kind, parsed = {}, scene = {}, floorCtx = {}) {
    const stat = K.isObj(floorCtx?.statData) ? floorCtx.statData : (K.isObj(floorCtx?.rawStat) ? floorCtx.rawStat : (K.isObj(scene?.statData) ? scene.statData : {}));
    const hero = extractHeroUnit(stat, scene);

    const hostWin = floorCtx?.hostWin || (() => {
      if (A && typeof A.resolveHostWin === 'function') return A.resolveHostWin();
      try { if (typeof window !== 'undefined' && window && window.top && window.top.localStorage) return window.top; } catch (_) {}
      try { if (typeof globalThis !== 'undefined' && globalThis && globalThis.top && globalThis.top.localStorage) return globalThis.top; } catch (_) {}
      return typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null);
    })();
    const floorId = Number.isFinite(Number(floorCtx?.floorId)) ? Number(floorCtx.floorId) : -1;
    const settleDetect = A.detectSettlement(parsed, hostWin, floorId);
    const isSettlement = Boolean(
      parsed?.isSettlement ||
      scene?.meta?.isSettlement ||
      settleDetect?.isSettlement ||
      (Array.isArray(parsed?.changes) && parsed.changes.length > 0 && !parsed?.expDelta && !parsed?.goldDelta && !parsed?.levelUp)
    );

    const floorVars = (hostWin && floorId >= 0) ? A.readFloorVarsSync(hostWin, floorId) : null;
    const hasTurnDelta = Boolean(floorVars?.__mvu_turn_delta || settleDetect?.hasTurnDelta);

    const td = A.normalizeTurnDelta(parsed, floorVars);
    const isLvUp = Boolean(kind === 'lvup' || td.mode === 'lvup' || td.levelUp || scene?.meta?.isLvUp);
    const visualMode = isLvUp ? 'lvup' : (isSettlement ? 'settlement' : 'loot');

    const context = buildBaseContext(isLvUp ? 'lvup' : 'loot', parsed, scene, floorCtx);
    const activeWpItems = (WA && typeof WA.getActiveItems === 'function') ? (WA.getActiveItems() || []) : [];
    const itemsGained = (td.itemsGained || []).map(it => {
      const name = String(it?.name || it || '').trim();
      const q = A.parseQualityTier(name);
      const wpHit = activeWpItems.find(w => w && w.rig && ((w.re && w.re.test(name)) || (w.name && name.includes(w.name)) || (w.label && name.includes(w.label))));
      return {
        name: A.stripItemName(name) || name,
        rawName: name,
        delta: Number(it?.delta || 1),
        qualityTier: q.tier,
        qualityLabel: q.label,
        iconKey: K.classifyWeaponIcon(name),
        customIconId: wpHit ? wpHit.id : null,
        customIconRig: wpHit ? wpHit.rig : null
      };
    });
    const itemsLost = (td.itemsLost || []).map(it => ({
      name: A.stripItemName(String(it?.name || it || '')) || String(it?.name || it || ''),
      delta: Number(it?.delta || -1)
    }));

    const settleRows = [];
    if (isSettlement) {
      (Array.isArray(parsed?.changes) ? parsed.changes : []).forEach(v => settleRows.push({ k: 'CHANGE', v: String(v) }));
      (Array.isArray(parsed?.rules) ? parsed.rules : []).forEach(v => settleRows.push({ k: 'RULE', v: String(v) }));
      if (parsed?.settlement) settleRows.push({ k: 'SETTLE', v: String(parsed.settlement) });
      if (settleRows.length === 0 && Array.isArray(settleDetect?.rows)) {
        settleDetect.rows.forEach(r => settleRows.push({ k: String(r.k || 'INFO'), v: String(r.v || '') }));
      }
    }

    const levelUp = td.levelUp ? {
      fromLvl: A.safeInt(td.levelUp.fromLvl, 1),
      toLvl: A.safeInt(td.levelUp.toLvl, 2),
      pb: A.safeInt(td.levelUp.pb, 2),
      hpGain: A.safeInt(td.levelUp.hpGain, 0),
      mpGain: A.safeInt(td.levelUp.mpGain, 0),
      isMilestone: [5, 9, 13, 17].includes(A.safeInt(td.levelUp.toLvl, 0)),
      grantedItems: Array.isArray(td.levelUp.grantedItems) ? td.levelUp.grantedItems.slice(0, 4) : []
    } : null;

    return {
      context,
      roster: { allies: [hero], foes: [], character: null },
      timeline: { events: [], durationMs: isLvUp ? 2200 : (isSettlement ? 1500 : 1850) },
      delta: {
        mode: visualMode, isSettlement, hasTurnDelta,
        topic: String(parsed?.topic || scene?.meta?.topic || td.title || (isLvUp ? 'LEVEL UP' : (isSettlement ? 'SETTLEMENT' : 'LOOT'))).trim(),
        rows: settleRows.slice(0, 4),
        expDelta: A.safeInt(td.expDelta, 0),
        goldDelta: A.safeInt(td.goldDelta, 0),
        itemsGained: itemsGained.slice(0, 6),
        itemsLost: itemsLost.slice(0, 4),
        levelUp
      },
      control: { isStudio: Boolean(floorCtx?.isStudio) }
    };
  }

  function normalizeVignetteScene(kind, parsed = {}, scene = {}, floorCtx = {}) {
    const stat = K.isObj(floorCtx?.statData) ? floorCtx.statData : (K.isObj(floorCtx?.rawStat) ? floorCtx.rawStat : (K.isObj(scene?.statData) ? scene.statData : {}));
    const prevStat = K.isObj(floorCtx?.prevStat) ? floorCtx.prevStat : (K.isObj(floorCtx?.prevStatData) ? floorCtx.prevStatData : (K.isObj(scene?.prevStat) ? scene.prevStat : null));
    const hero = extractHeroUnit(stat, scene);

    let vType = String(parsed?.vignetteType || scene?.vignetteType || '').trim();
    let vData = parsed?.vignetteData || scene?.vignetteData || null;
    if (!vType && stat && prevStat && !floorCtx?.isBaselineLost) {
      const diff = A.detectVignetteDiff(stat, prevStat, {
        isBaselineLost: Boolean(floorCtx?.isBaselineLost),
        hasMainTheater: Boolean(floorCtx?.hasMainTheater)
      });
      if (diff && diff.kind) {
        vType = diff.kind;
        vData = diff.crisisDiff || diff.restDiff || diff.questDiff || diff.locDiff || null;
      }
    }
    if (!['crisis', 'rest', 'quest', 'location'].includes(vType)) vType = 'location';

    const context = buildBaseContext('vignette', parsed, scene, floorCtx);
    const allies = [hero];
    if (vType === 'rest' && Array.isArray(vData?.allies)) {
      vData.allies.slice(0, 2).forEach((nm, i) => {
        const clean = String(nm || '').trim();
        if (clean && clean !== hero.name) {
          allies.push({
            id: `ally_${i}`, name: clean, side: 'ally', isHero: false,
            archetype: A.classifyArchetype(clean, false), seed: K.hash32(`ally|${clean}`)
          });
        }
      });
    }

    const titleMap = {
      crisis: String(vData?.base || parsed?.title || 'BASELINE ALERT'),
      rest: String(parsed?.title || 'CAMP // REST'),
      quest: String(vData?.title || parsed?.title || 'QUEST UPDATE'),
      location: String(vData?.curLoc || context.loc || 'NEW AREA')
    };
    const subMap = {
      crisis: `${A.safeInt(vData?.cur, 2)} / ${A.safeInt(vData?.max, 10)}`,
      rest: [
        vData?.hpUp > 0 ? `HP+${vData.hpUp}` : '',
        vData?.mpUp > 0 ? `MP+${vData.mpUp}` : '',
        vData?.clearedDebuff ? 'CLEANSED' : ''
      ].filter(Boolean).join(' · ') || 'RECOVERED',
      quest: String(vData?.sub || vData?.stamp || 'MILESTONE'),
      location: String(vData?.locSummary || context.locSummary || (vData?.prevLoc ? `FROM ${vData.prevLoc}` : ''))
    };

    const curVal = A.safeInt(vData?.cur, 2);
    const maxVal = Math.max(1, A.safeInt(vData?.max, 10));

    return {
      context,
      roster: { allies, foes: [], character: null },
      timeline: { events: [], durationMs: 1650 },
      delta: {
        vignetteType: vType,
        title: titleMap[vType],
        subtitle: subMap[vType],
        stamp: String(vData?.stamp || (vType === 'crisis' ? 'WARNING' : (vType === 'quest' ? 'RECORDED' : (vType === 'rest' ? 'RESTED' : 'ARRIVED')))),
        curVal, maxVal, pct: K.clamp(Math.round((curVal / maxVal) * 100), 0, 100),
        prevVal: A.safeInt(vData?.prev, 0),
        hpUp: A.safeInt(vData?.hpUp, 0),
        mpUp: A.safeInt(vData?.mpUp, 0),
        prevLoc: String(vData?.prevLoc || '')
      },
      control: { isStudio: Boolean(floorCtx?.isStudio) }
    };
  }

  return { PARSER_VER, normalizeCheckScene, normalizeLootScene, normalizeVignetteScene };
})(MONO_KERNEL, ATOMIC_UTILS, WORLD_ADAPTERS);

/* ===== MODULE: 12-l2b-check-renderer.js ===== */
/* ==================== L2b · CHECK_MODULE (v1.0.0) ==================== */
const CHECK_MODULE = ((K, P, WA, Helper) => {
  'use strict';
  const MODULE_VER = '1.0.0-check-atomic';

  function normalizeData(kind, parsed, scene, floorCtx) { return P.normalizeCheckScene(kind, parsed, scene, floorCtx); }
  function getDurationMs(stageData) { return stageData?.timeline?.durationMs || 1650; }
  function getPreviewMs(stageData, durMs) { return Math.round((durMs || getDurationMs(stageData)) * 0.72); }
  function getTriggers(stageData) {
    const evs = stageData?.timeline?.events || [];
    const beatMs = stageData?.timeline?.beatMs || 1550;
    return evs.map((ev, i) => ({
      id: `chk_${i}`,
      atMs: Math.round(i * beatMs + beatMs * 0.56),
      stopMs: ev.roll?.outcome === 'crit' ? 56 : (ev.roll?.outcome === 'fumble' ? 48 : 28),
      invMs: 0,
      type: ev.isPass ? 'check_pass' : 'check_fail',
      outcome: ev.roll?.outcome || 'hit'
    }));
  }

  function renderFrame(ctx, vCanvas, rect, simMs, durMs, stageData, fxState) {
    const pal = WA.getEffectivePalette(fxState?.pal || K.getPal());
    const palId = fxState?.paletteId || K.prefs?.paletteId || 'octopath_hd2d';
    const perfTier = fxState?.perfTier || K.prefs?.perfTier || 'high';
    const vw = vCanvas.width || 160, vh = vCanvas.height || 48;
    const vCtx = vCanvas.getContext('2d');
    const c = stageData?.context || {};
    const evs = stageData?.timeline?.events || [];
    const beatMs = stageData?.timeline?.beatMs || 1550;
    const hero = stageData?.roster?.allies?.[0] || { name: 'Hero', archetype: 'human', seed: 1 };
    const metrics = fxState?.metrics || (typeof K.computeStageMetrics === 'function'
      ? K.computeStageMetrics(rect.w, rect.h, vw, vh)
      : { w: rect.w, h: rect.h, vw, vh, scale: K.clamp(vw / 240, 0.56, 1), isCompact: rect.w < 340, safeBox: { x0: 8, x1: vw - 8, y0: 4, y1: vh - 4 } });
    const safeBox = metrics.safeBox;

    const bIdx = evs.length > 0 ? K.clamp(Math.floor(simMs / beatMs), 0, evs.length - 1) : 0;
    const ev = evs[bIdx] || { topic: 'CHECK', roll: { dieSides: 20, naturalRoll: 12, total: 14, targetVal: 12, vsType: 'DC', advantageDelta: 0 }, isPass: true, toneKey: 'GOLD', stamp: 'CHECK // PASS', catBadge: 'CHECK', actPose: 'idle', endPose: 'victory' };
    const localMs = simMs - bIdx * beatMs;
    const p = K.clamp(localMs / beatMs, 0, 1);
    const landed = p >= 0.55;
    const tSec = simMs / 1000;
    const tone = K.getTone(pal, landed ? ev.toneKey : 'GOLD');
    const cyanTone = K.getTone(pal, 'CYAN');

    const footerH = 14;
    const bodyTop = 4;
    const bodyBot = Math.max(bodyTop + 20, vh - footerH - 2);
    const bodyH = bodyBot - bodyTop;

    vCtx.clearRect(0, 0, vw, vh);
    const bg = K.getBakedBg ? K.getBakedBg(vw, vh, c.biome || 'town', c.atmo || 'day', c.indoor || false, c.seed || 1, pal, palId) : null;
    if (bg) vCtx.drawImage(bg, 0, 0);
    else { vCtx.fillStyle = pal.K0; vCtx.fillRect(0, 0, vw, vh); }
    if (typeof K.drawWeather === 'function') K.drawWeather(vCtx, vw, vh, c.weather || 'dust', tSec, c.seed || 1, pal, perfTier);
    K.fillBayer(vCtx, 0, 0, vw, vh, 4, pal.K0);

    // 三区按比例安全排布：左角色锚点 / 中像素骰 / 右 DC 与结果面板（全面消除 vh=88 假设）
    const heroVx = Math.max(safeBox.x0 + 10, Math.round(vw * 0.16));
    const heroVy = bodyBot;
    vCtx.fillStyle = pal.K0; vCtx.fillRect(Math.max(2, heroVx - 10), heroVy - 1, 20, 2);

    const dieR = bodyH < 36 ? 8 : 10;
    const dieX = Math.max(heroVx + 22, Math.round(vw * 0.44));
    const dieY = Math.round(bodyTop + bodyH * (ev.roll?.advantageDelta ? 0.58 : 0.52));
    const roll = ev.roll || {};
    const sides = roll.dieSides || 20;
    const displayVal = landed
      ? (roll.naturalRoll !== null && roll.naturalRoll !== undefined ? roll.naturalRoll : (roll.total ?? 10))
      : ((Math.floor(simMs / 48) * 7 + bIdx * 3) % sides) + 1;
    const dieShake = landed && p < 0.68 ? Math.round(Math.sin((p - 0.55) * 90) * 2) : 0;
    if (landed && p < 0.80) {
      K.drawShockRing(vCtx, dieX, dieY, Math.round(24 * metrics.scale), Math.round(14 * metrics.scale), K.clamp((p - 0.55) / 0.25, 0, 1), pal, tone);
    }
    K.drawPixelDie(vCtx, dieX + dieShake, dieY, sides, displayVal, pal, tone, { rolling: !landed, radius: dieR });

    if (roll.advantageDelta) {
      const advTone = K.getTone(pal, roll.advantageDelta > 0 ? 'GREEN' : 'RED');
      const advTxt = roll.advantageDelta > 0 ? `ADV+${roll.advantageDelta}` : `DIS${roll.advantageDelta}`;
      K.drawPixelText(vCtx, advTxt, dieX, Math.max(bodyTop + 3, dieY - dieR - 5), advTone.hi, advTone.mid, pal.K0, 1, 'center');
    }

    const panelX = Math.max(dieX + dieR + 6, Math.round(vw * 0.59));
    const panelW = Math.max(38, vw - panelX - 4);
    const panelH = K.clamp(bodyH - 2, 24, 38);
    const panelY = Math.round(bodyTop + (bodyH - panelH) * 0.5);
    K.drawBeveledCard(vCtx, panelX, panelY, panelW, panelH, pal, landed ? tone : cyanTone, {});
    const panelMidX = panelX + Math.round(panelW * 0.5);
    const vsLabel = roll.targetVal !== null && roll.targetVal !== undefined ? `${roll.vsType || 'DC'} ${roll.targetVal}` : ev.catBadge;
    const totalTxt = landed && roll.total !== null && roll.total !== undefined ? `TOT ${roll.total}` : 'ROLL';
    const compactStamp = roll.outcome === 'crit' ? 'CRIT' : (roll.outcome === 'fumble' ? 'FUMBLE' : (ev.isPass ? 'PASS' : 'FAIL'));
    const stampLabel = (K.measurePixelText(ev.stamp, 1) <= panelW - 6) ? ev.stamp : compactStamp;
    if (panelH >= 30) {
      K.drawPixelText(vCtx, vsLabel, panelMidX, panelY + Math.round(panelH * 0.22), pal.K2, pal.K1, pal.K0, 1, 'center');
      K.drawPixelText(vCtx, totalTxt, panelMidX, panelY + Math.round(panelH * 0.52), tone.hi, tone.mid, pal.K0, 1, 'center');
      if (landed) K.drawPixelText(vCtx, stampLabel, panelMidX, panelY + Math.round(panelH * 0.80), tone.hi, tone.mid, pal.K0, 1, 'center');
    } else {
      K.drawPixelText(vCtx, landed ? stampLabel : vsLabel, panelMidX, panelY + Math.round(panelH * 0.32), tone.hi, tone.mid, pal.K0, 1, 'center');
      K.drawPixelText(vCtx, totalTxt, panelMidX, panelY + Math.round(panelH * 0.72), pal.K3, tone.mid, pal.K0, 1, 'center');
    }

    vCtx.fillStyle = pal.K0;
    vCtx.fillRect(0, vh - footerH, vw, footerH);
    vCtx.fillStyle = tone.mid;
    vCtx.fillRect(0, vh - footerH, vw, 1);

    const sx = rect.w / vw, sy = rect.h / vh;
    const mainBodyH = Math.round(bodyBot * sy);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, rect.w, rect.h);
    ctx.drawImage(vCanvas, 0, 0, rect.w, rect.h);

    // 高清主画布叠加角色（整数像素对齐 + 安全区夹紧，告别低分 vCtx 压糊）
    Helper.drawActorToken(ctx, {
      name: hero.name, archetype: hero.archetype, seed: hero.seed, role: hero.roleText,
      cx: Math.round(heroVx * sx), cy: Math.round(heroVy * sy),
      maxDrawW: Math.min(Math.round(rect.w * 0.24), Math.max(40, Math.round((dieX - dieR - 6) * sx))),
      maxDrawH: Math.max(44, Math.round(mainBodyH * 0.86)),
      hdMain: true, integerSnap: true,
      safeRect: { x0: 4, y0: 4, x1: Math.max(48, Math.round((dieX - dieR - 4) * sx)), y1: mainBodyH },
      facing: 1, pose: landed ? ev.endPose : ev.actPose, tSec, pal, toneKey: landed ? ev.toneKey : 'CYAN'
    });

    K.drawCornerBadge(ctx, ev.catBadge || 'CHECK', pal, cyanTone, Math.floor(rect.w * 0.42));
    ctx.fillStyle = pal.K3;
    ctx.font = (metrics.isCompact ? 'bold 10px' : 'bold 11px') + ' "JetBrains Mono", "PingFang SC", sans-serif';
    ctx.textBaseline = 'middle';
    const footerTxt = landed && ev.effect ? `${ev.topic} · ${ev.effect}` : ev.topic;
    ctx.fillText(String(footerTxt || ''), 8, rect.h - Math.round((footerH * sy) * 0.48), Math.max(60, rect.w - 16));
    ctx.restore();

    return { active: simMs < (durMs || getDurationMs(stageData)), beatIdx: bIdx, landed };
  }

  function clearCache() {}

  return { MODULE_VER, normalizeData, getDurationMs, getPreviewMs, getTriggers, renderFrame, clearCache };
})(MONO_KERNEL, MVU_NONCOMBAT_PARSER, WORLD_ADAPTERS, MVU_NONCOMBAT_ACTOR_HELPER);

/* ===== MODULE: 13-l2b-loot-renderer.js ===== */
/* ==================== L2b · LOOT_MODULE (v1.0.0) ==================== */
const LOOT_MODULE = ((K, P, WA, Helper) => {
  'use strict';
  const MODULE_VER = '1.1.0-loot-worldpack';
  let _lootRigRenderer = null, _lootScratchCv = null, _lootImgData = null, _lootW = 0, _lootH = 0;
  function resolveHostWin() {
    if (typeof ATOMIC_UTILS !== 'undefined' && typeof ATOMIC_UTILS.resolveHostWin === 'function') return ATOMIC_UTILS.resolveHostWin();
    try { if (typeof window !== 'undefined' && window && window.top && window.top.localStorage) return window.top; } catch (_) {}
    try { if (typeof globalThis !== 'undefined' && globalThis && globalThis.top && globalThis.top.localStorage) return globalThis.top; } catch (_) {}
    if (typeof window !== 'undefined' && window) return window;
    return typeof globalThis !== 'undefined' ? globalThis : {};
  }
  function drawCustomItemRig(ctx, rig, x, y, boxSize) {
    const hw = resolveHostWin();
    const Engine = (typeof CQPixelEngine !== 'undefined' ? CQPixelEngine : ((hw && hw.CQPixelEngine) || (typeof globalThis !== 'undefined' ? globalThis.CQPixelEngine || null : null)));
    if (!Engine || !rig || !ctx) return false;
    if (!_lootRigRenderer) _lootRigRenderer = Engine.createRenderer();
    const res = _lootRigRenderer.renderToBuffer(rig, { pixelScale: 2, outlineMode: rig.outlineMode || 'cq02', outlineRatio: rig.outlineRatio || 0.2 });
    if (!res || !res.width || !res.height) return false;
    if (!_lootScratchCv) _lootScratchCv = K.createOffscreen(res.width, res.height);
    if (!_lootScratchCv) return false;
    if (_lootScratchCv.width !== res.width || _lootScratchCv.height !== res.height) { _lootScratchCv.width = res.width; _lootScratchCv.height = res.height; }
    const sCtx = _lootScratchCv.getContext('2d'); if (!sCtx) return false;
    if (!_lootImgData || _lootW !== res.width || _lootH !== res.height) { _lootImgData = sCtx.createImageData(res.width, res.height); _lootW = res.width; _lootH = res.height; }
    _lootImgData.data.set(res.data);
    sCtx.putImageData(_lootImgData, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(_lootScratchCv, 0, 0, res.width, res.height, Math.round(x), Math.round(y), Math.round(boxSize), Math.round(boxSize));
    ctx.restore();
    return true;
  }

  function normalizeData(kind, parsed, scene, floorCtx) { return P.normalizeLootScene(kind, parsed, scene, floorCtx); }
  function getDurationMs(stageData) { return stageData?.timeline?.durationMs || 1850; }
  function getPreviewMs(stageData, durMs) { return Math.round((durMs || getDurationMs(stageData)) * 0.78); }
  function getTriggers(stageData) {
    const d = stageData?.delta || {};
    return [{
      id: 'loot_0',
      atMs: 520,
      stopMs: d.mode === 'lvup' ? 54 : 24,
      invMs: 0,
      type: d.mode === 'lvup' ? 'level_up' : (d.isSettlement ? 'settlement' : 'loot_reveal')
    }];
  }

  function renderFrame(ctx, vCanvas, rect, simMs, durMs, stageData, fxState) {
    const pal = WA.getEffectivePalette(fxState?.pal || K.getPal());
    const palId = fxState?.paletteId || K.prefs?.paletteId || 'octopath_hd2d';
    const vw = vCanvas.width || 160, vh = vCanvas.height || 48;
    const vCtx = vCanvas.getContext('2d');
    const c = stageData?.context || {};
    const d = stageData?.delta || {};
    const hero = stageData?.roster?.allies?.[0] || { name: 'Hero', archetype: 'human', seed: 1 };
    const p = K.clamp(simMs / (durMs || getDurationMs(stageData)), 0, 1);
    const tSec = simMs / 1000;
    const metrics = fxState?.metrics || (typeof K.computeStageMetrics === 'function'
      ? K.computeStageMetrics(rect.w, rect.h, vw, vh)
      : { w: rect.w, h: rect.h, vw, vh, scale: K.clamp(vw / 240, 0.56, 1), isCompact: rect.w < 340, safeBox: { x0: 8, x1: vw - 8, y0: 4, y1: vh - 4 } });
    const safeBox = metrics.safeBox;

    const footerH = 14;
    const bodyTop = 4;
    const bodyBot = Math.max(bodyTop + 20, vh - footerH - 2);
    const bodyH = bodyBot - bodyTop;

    vCtx.clearRect(0, 0, vw, vh);
    const bg = K.getBakedBg ? K.getBakedBg(vw, vh, c.biome || 'town', c.atmo || 'day', c.indoor || false, c.seed || 1, pal, palId) : null;
    if (bg) vCtx.drawImage(bg, 0, 0);
    else { vCtx.fillStyle = pal.K0; vCtx.fillRect(0, 0, vw, vh); }

    const mode = d.mode || 'loot';
    const primaryToneKey = mode === 'lvup' ? 'VIOLET' : (mode === 'settlement' ? 'GREEN' : 'GOLD');
    const tone = K.getTone(pal, primaryToneKey);
    const goldTone = K.getTone(pal, 'GOLD');
    const cyanTone = K.getTone(pal, 'CYAN');
    K.fillBayer(vCtx, 0, 0, vw, vh, 5, pal.K0);

    let mainActorJob = null;

    if (mode === 'lvup') {
      const beamX = Math.max(safeBox.x0 + 12, Math.round(vw * 0.18));
      const beamW = Math.round((24 + Math.sin(tSec * 6) * 3) * metrics.scale);
      K.fillBayer(vCtx, Math.max(0, beamX - Math.round(beamW / 2)), 0, beamW, vh, 7, tone.mid);
      vCtx.fillStyle = tone.hi;
      vCtx.fillRect(beamX - 2, 0, 4, vh);
      if (d.levelUp?.isMilestone) {
        K.drawShockRing(vCtx, beamX, Math.round(bodyTop + bodyH * 0.6), Math.round(28 * metrics.scale), Math.round(14 * metrics.scale), p, pal, goldTone);
      }
      const cardX = Math.max(beamX + 18, Math.round(vw * 0.35));
      const cardW = Math.max(58, vw - cardX - 4);
      const cardH = K.clamp(bodyH - 2, 22, 38);
      const cardY = Math.round(bodyTop + (bodyH - cardH) * 0.5);
      const lv = d.levelUp || { fromLvl: 1, toLvl: 2, pb: 2, hpGain: 4, mpGain: 2 };
      K.drawBeveledCard(vCtx, cardX, cardY, cardW, cardH, pal, goldTone, {});
      const cardMidX = cardX + Math.round(cardW * 0.5);
      const titleTxt = `LV.${lv.fromLvl} -> LV.${lv.toLvl}`;
      const fullSub = `PB+${lv.pb} HP+${lv.hpGain} MP+${lv.mpGain}`;
      const subTxt = (K.measurePixelText(fullSub, 1) <= cardW - 6) ? fullSub : `HP+${lv.hpGain} MP+${lv.mpGain}`;
      K.drawPixelText(vCtx, titleTxt, cardMidX, cardY + Math.round(cardH * 0.32), goldTone.hi, goldTone.mid, pal.K0, 1, 'center');
      K.drawPixelText(vCtx, subTxt, cardMidX, cardY + Math.round(cardH * 0.72), pal.K3, pal.K2, pal.K0, 1, 'center');
      mainActorJob = { vx: beamX, vy: bodyBot, maxVxRight: cardX - 4, pose: 'victory', toneKey: 'GOLD' };
    } else if (mode === 'settlement') {
      for (let y = 0; y < vh; y += 4) {
        vCtx.fillStyle = y % 8 === 0 ? pal.K1 : pal.K0;
        vCtx.fillRect(0, y, vw, 1);
      }
      const cardH = Math.max(18, bodyH - 2);
      K.drawBeveledCard(vCtx, 6, bodyTop + 1, vw - 12, cardH, pal, tone, {});
      K.drawPixelSeal(vCtx, 'OK', vw - 22, bodyTop + Math.round(cardH * 0.52), Math.min(1, p * 1.6), pal, goldTone);
    } else {
      const heroVx = Math.max(safeBox.x0 + 10, Math.round(vw * 0.16));
      const areaX = Math.max(heroVx + 18, Math.round(vw * 0.32));
      const areaW = Math.max(52, vw - areaX - 4);
      const ease = K.easeOutCubic(Math.min(1, p * 1.4));
      const headerY = bodyTop + 4;
      let bx = areaX;
      const expTxtLong = d.expDelta ? `EXP+${Math.round(d.expDelta * ease)}` : '';
      const goldTxtLong = d.goldDelta ? `GOLD${d.goldDelta > 0 ? '+' : ''}${Math.round(d.goldDelta * ease)}` : '';
      const needCompactHdr = (expTxtLong && goldTxtLong) && (K.measurePixelText(expTxtLong, 1) + K.measurePixelText(goldTxtLong, 1) + 8 > areaW);
      const expTxt = needCompactHdr ? (d.expDelta ? `XP+${Math.round(d.expDelta * ease)}` : '') : expTxtLong;
      const goldTxt = needCompactHdr ? (d.goldDelta ? `G${d.goldDelta > 0 ? '+' : ''}${Math.round(d.goldDelta * ease)}` : '') : goldTxtLong;
      if (expTxt) {
        K.drawPixelText(vCtx, expTxt, bx, headerY, cyanTone.hi, cyanTone.mid, pal.K0, 1, 'left');
        bx += K.measurePixelText(expTxt, 1) + (needCompactHdr ? 6 : 10);
      }
      if (goldTxt && bx + 16 < vw - 2) {
        K.drawPixelText(vCtx, goldTxt, bx, headerY, goldTone.hi, goldTone.mid, pal.K0, 1, 'left');
      }
      const items = d.itemsGained || [];
      const _customItemOverlays = [];
      const slotTop = (expTxt || goldTxt) ? (bodyTop + 10) : (bodyTop + 3);
      const availH = Math.max(16, bodyBot - slotTop);
      const maxSlots = items.length ? Math.min(items.length, areaW < 72 ? 2 : (areaW < 104 ? 3 : 4)) : 0;
      const gap = metrics.isCompact ? 3 : 5;
      const slotS = maxSlots > 0
        ? K.clamp(Math.min(availH, Math.floor((areaW - gap * (maxSlots - 1)) / maxSlots)), 16, 28)
        : 20;
      const slotY = Math.round(slotTop + Math.max(0, (availH - slotS) * 0.5));
      items.slice(0, maxSlots).forEach((it, idx) => {
        const ix = areaX + idx * (slotS + gap);
        if (ix + slotS > vw - 2) return;
        const qTone = K.getTone(pal, it.qualityTier >= 3 ? 'VIOLET' : (it.qualityTier === 2 ? 'GOLD' : 'CYAN'));
        K.drawBeveledCard(vCtx, ix, slotY, slotS, slotS, pal, qTone, {});
        if (it.customIconRig) {
          _customItemOverlays.push({ rig: it.customIconRig, ix, iy: slotY, slotS, iconKey: it.iconKey || 'sword', qTone });
        } else if (typeof K.drawMatrix16 === 'function') {
          const pad = Math.floor((slotS - 16) * 0.5);
          K.drawMatrix16(vCtx, it.iconKey || 'sword', ix + Math.max(0, pad), slotY + Math.max(0, pad), pal, qTone, 1);
        }
      });
      vCtx.__customItemOverlays = _customItemOverlays;
      mainActorJob = { vx: heroVx, vy: bodyBot, maxVxRight: areaX - 4, pose: p > 0.35 ? 'victory' : 'idle', toneKey: 'GOLD' };
    }

    vCtx.fillStyle = pal.K0;
    vCtx.fillRect(0, vh - footerH, vw, footerH);
    vCtx.fillStyle = tone.mid;
    vCtx.fillRect(0, vh - footerH, vw, 1);

    const sx = rect.w / vw, sy = rect.h / vh;
    const mainBodyH = Math.round(bodyBot * sy);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, rect.w, rect.h);
    ctx.drawImage(vCanvas, 0, 0, rect.w, rect.h);

    if (mainActorJob) {
      Helper.drawActorToken(ctx, {
        name: hero.name, archetype: hero.archetype, seed: hero.seed, role: hero.roleText,
        cx: Math.round(mainActorJob.vx * sx), cy: Math.round(mainActorJob.vy * sy),
        maxDrawW: Math.min(Math.round(rect.w * 0.26), Math.max(40, Math.round(mainActorJob.maxVxRight * sx))),
        maxDrawH: Math.max(44, Math.round(mainBodyH * 0.86)),
        hdMain: true, integerSnap: true,
        safeRect: { x0: 4, y0: 4, x1: Math.max(48, Math.round(mainActorJob.maxVxRight * sx)), y1: mainBodyH },
        facing: 1, pose: mainActorJob.pose, tSec, pal, toneKey: mainActorJob.toneKey
      });
    }

    if (mode === 'loot' && Array.isArray(vCtx.__customItemOverlays) && vCtx.__customItemOverlays.length) {
      for (const ov of vCtx.__customItemOverlays) {
        const innerS = Math.max(16, (ov.slotS || 24) - 4);
        const ok = drawCustomItemRig(ctx, ov.rig, (ov.ix + 2) * sx, (ov.iy + 2) * sy, Math.min(innerS * sx, innerS * sy));
        if (!ok && typeof K.drawMatrix16 === 'function') K.drawMatrix16(ctx, ov.iconKey, (ov.ix + 4) * sx, (ov.iy + 4) * sy, pal, ov.qTone, Math.max(1, Math.round(sx)));
      }
      vCtx.__customItemOverlays = null;
    }
    const badgeMaxW = Math.floor(rect.w * 0.48);
    if (mode === 'lvup' && d.levelUp?.isMilestone) K.drawCornerBadge(ctx, 'MILESTONE', pal, tone, badgeMaxW);
    else if (mode === 'settlement') K.drawCornerBadge(ctx, 'SETTLE // RECORD', pal, tone, badgeMaxW);
    else if (mode === 'loot') K.drawCornerBadge(ctx, 'LOOT // DROP', pal, goldTone, badgeMaxW);

    ctx.fillStyle = pal.K3;
    ctx.font = (metrics.isCompact ? 'bold 10px' : 'bold 11px') + ' "JetBrains Mono", "PingFang SC", sans-serif';
    ctx.textBaseline = 'middle';
    const footMidY = rect.h - Math.round((footerH * sy) * 0.48);
    if (mode === 'settlement') {
      const rowTxt = (d.rows || []).map(r => r.v).filter(Boolean).slice(0, 2).join(' | ');
      ctx.fillText(String(d.topic || 'SETTLEMENT'), 18, Math.round((bodyTop + bodyH * 0.54) * sy), Math.max(60, rect.w - 64));
      ctx.fillStyle = tone.hi;
      ctx.font = (metrics.isCompact ? '9.5px' : '10px') + ' "JetBrains Mono", "PingFang SC", sans-serif';
      ctx.fillText(String(rowTxt || ''), 8, footMidY, Math.max(60, rect.w - 16));
    } else {
      const itemNames = (d.itemsGained || []).map(it => `${it.name}×${it.delta}`).join(' · ');
      ctx.fillText(String(itemNames || d.topic || 'REWARD'), 8, footMidY, Math.max(60, rect.w - 16));
    }
    ctx.restore();

    return { active: simMs < (durMs || getDurationMs(stageData)), mode };
  }

  function clearCache() {
    K.releaseCanvas(_lootScratchCv);
    _lootScratchCv = null; _lootImgData = null; _lootW = 0; _lootH = 0;
    if (_lootRigRenderer) { try { if (typeof _lootRigRenderer.dispose === 'function') _lootRigRenderer.dispose(); } catch (_) {} _lootRigRenderer = null; }
  }

  return { MODULE_VER, normalizeData, getDurationMs, getPreviewMs, getTriggers, renderFrame, clearCache };
})(MONO_KERNEL, MVU_NONCOMBAT_PARSER, WORLD_ADAPTERS, MVU_NONCOMBAT_ACTOR_HELPER);

/* ===== MODULE: 14-l2b-vignette-renderer.js ===== */
/* ==================== L2b · VIGNETTE_MODULE (v1.0.0) ==================== */
const VIGNETTE_MODULE = ((K, P, WA, Helper) => {
  'use strict';
  const MODULE_VER = '1.0.0-vignette-atomic';

  function normalizeData(kind, parsed, scene, floorCtx) { return P.normalizeVignetteScene(kind, parsed, scene, floorCtx); }
  function getDurationMs(stageData) { return stageData?.timeline?.durationMs || 1650; }
  function getPreviewMs(stageData, durMs) { return Math.round((durMs || getDurationMs(stageData)) * 0.72); }
  function getTriggers(stageData) {
    const vt = stageData?.delta?.vignetteType || 'location';
    return [{ id: `vig_${vt}`, atMs: 420, stopMs: vt === 'crisis' ? 48 : 0, invMs: 0, type: `vignette_${vt}` }];
  }

  function renderFrame(ctx, vCanvas, rect, simMs, durMs, stageData, fxState) {
    const pal = WA.getEffectivePalette(fxState?.pal || K.getPal());
    const palId = fxState?.paletteId || K.prefs?.paletteId || 'octopath_hd2d';
    const perfTier = fxState?.perfTier || K.prefs?.perfTier || 'high';
    const vw = vCanvas.width || 160, vh = vCanvas.height || 48;
    const vCtx = vCanvas.getContext('2d');
    const c = stageData?.context || {};
    const d = stageData?.delta || {};
    const allies = stageData?.roster?.allies || [{ name: 'Hero', archetype: 'human', seed: 1 }];
    const vType = d.vignetteType || 'location';
    const p = K.clamp(simMs / (durMs || getDurationMs(stageData)), 0, 1);
    const tSec = simMs / 1000;
    const metrics = fxState?.metrics || (typeof K.computeStageMetrics === 'function'
      ? K.computeStageMetrics(rect.w, rect.h, vw, vh)
      : { w: rect.w, h: rect.h, vw, vh, scale: K.clamp(vw / 240, 0.56, 1), isCompact: rect.w < 340, safeBox: { x0: 8, x1: vw - 8, y0: 4, y1: vh - 4 } });
    const safeBox = metrics.safeBox;

    const footerH = 14;
    const bodyTop = 4;
    const bodyBot = Math.max(bodyTop + 20, vh - footerH - 2);
    const bodyH = bodyBot - bodyTop;

    const toneKey = vType === 'crisis' ? 'RED' : (vType === 'rest' ? 'GOLD' : (vType === 'quest' ? 'VIOLET' : 'CYAN'));
    const tone = K.getTone(pal, toneKey);
    const goldTone = K.getTone(pal, 'GOLD');

    vCtx.clearRect(0, 0, vw, vh);
    const bg = K.getBakedBg ? K.getBakedBg(vw, vh, c.biome || 'town', vType === 'rest' ? 'night' : (c.atmo || 'day'), c.indoor || false, c.seed || 1, pal, palId) : null;
    if (bg) vCtx.drawImage(bg, 0, 0);
    else { vCtx.fillStyle = pal.K0; vCtx.fillRect(0, 0, vw, vh); }

    K.fillBayer(vCtx, 0, 0, vw, vh, vType === 'crisis' ? 7 : 5, pal.K0);

    const actorJobs = [];

    if (vType === 'crisis') {
      const pulse = Math.sin(tSec * 12) > 0 ? tone.hi : tone.mid;
      vCtx.fillStyle = pulse;
      vCtx.fillRect(0, 0, vw, 3);
      vCtx.fillRect(0, vh - footerH - 2, vw, 2);
      const heroVx = Math.max(safeBox.x0 + 10, Math.round(vw * 0.17));
      const barX = Math.max(heroVx + 18, Math.round(vw * 0.36));
      const barW = Math.max(36, vw - barX - 8);
      const barY = Math.round(bodyTop + bodyH * 0.56);
      const pctVal = K.clamp((d.pct ?? 20) / 100, 0, 1);
      K.drawPixelText(vCtx, `${Math.round(pctVal * 100)}%`, barX + Math.round(barW * 0.5), Math.max(bodyTop + 5, barY - 6), tone.hi, tone.mid, pal.K0, 1, 'center');
      K.drawSegmentedBar(vCtx, barX, barY, barW, 8, pctVal, pal, { segs: metrics.isCompact ? 8 : 10, hiCol: tone.hi, midCol: tone.mid });
      actorJobs.push({ unit: allies[0], vx: heroVx, vy: bodyBot, facing: 1, pose: 'hurt', toneKey: 'RED', maxVxRight: barX - 4 });
    } else if (vType === 'rest') {
      const fireX = Math.round(vw * 0.50), fireY = bodyBot;
      K.drawSolidDiamond(vCtx, fireX, fireY - 4, 5 + Math.round(Math.sin(tSec * 10)), pal, tone.hi, tone.mid, pal.K3);
      for (let i = 0; i < 4; i++) {
        const ey = fireY - 8 - ((simMs * 0.02 + i * 9) % Math.max(14, bodyH - 6));
        const ex = fireX + Math.round(Math.sin(tSec * 4 + i * 2) * 5);
        vCtx.fillStyle = tone.hi;
        vCtx.fillRect(ex, Math.round(ey), 2, 2);
      }
      const leftVx = Math.max(safeBox.x0 + 10, Math.round(vw * 0.22));
      actorJobs.push({ unit: allies[0], vx: leftVx, vy: bodyBot, facing: 1, pose: 'idle', toneKey: 'GOLD', maxVxRight: fireX - 8 });
      if (allies[1]) {
        const rightVx = Math.min(safeBox.x1 - 10, Math.round(vw * 0.78));
        actorJobs.push({ unit: allies[1], vx: rightVx, vy: bodyBot, facing: -1, pose: 'idle', toneKey: 'GREEN', minVxLeft: fireX + 8 });
      }
    } else if (vType === 'quest') {
      const cardH = Math.max(18, bodyH - 2);
      K.drawBeveledCard(vCtx, 8, bodyTop + 1, vw - 16, cardH, pal, tone, {});
      K.drawPixelSeal(vCtx, 'Q', vw - 22, bodyTop + Math.round(cardH * 0.52), Math.min(1, p * 1.6), pal, goldTone);
    } else {
      if (typeof K.drawWeather === 'function') K.drawWeather(vCtx, vw, vh, c.weather || 'dust', tSec, c.seed || 1, pal, perfTier);
      const walkStart = Math.max(safeBox.x0 + 12, Math.round(vw * 0.16));
      const walkSpan = Math.min(40, Math.max(16, Math.round(vw * 0.26)));
      const walkX = Math.round(walkStart + K.easeOutQuad(p) * walkSpan);
      actorJobs.push({ unit: allies[0], vx: walkX, vy: bodyBot, facing: 1, pose: 'walk', toneKey: 'CYAN' });
    }

    vCtx.fillStyle = pal.K0;
    vCtx.fillRect(0, vh - footerH, vw, footerH);
    vCtx.fillStyle = tone.mid;
    vCtx.fillRect(0, vh - footerH, vw, 1);

    const sx = rect.w / vw, sy = rect.h / vh;
    const mainBodyH = Math.round(bodyBot * sy);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, rect.w, rect.h);
    ctx.drawImage(vCanvas, 0, 0, rect.w, rect.h);

    for (const job of actorJobs) {
      const srX0 = job.minVxLeft !== undefined ? Math.round(job.minVxLeft * sx) : 4;
      const srX1 = job.maxVxRight !== undefined ? Math.max(srX0 + 40, Math.round(job.maxVxRight * sx)) : (rect.w - 4);
      Helper.drawActorToken(ctx, {
        name: job.unit.name, archetype: job.unit.archetype, seed: job.unit.seed, role: job.unit.roleText,
        cx: Math.round(job.vx * sx), cy: Math.round(job.vy * sy),
        maxDrawW: Math.min(Math.round(rect.w * 0.26), Math.max(40, srX1 - srX0)),
        maxDrawH: Math.max(44, Math.round(mainBodyH * 0.86)),
        hdMain: true, integerSnap: true,
        safeRect: { x0: srX0, y0: 4, x1: srX1, y1: mainBodyH },
        facing: job.facing, pose: job.pose, tSec, pal, toneKey: job.toneKey
      });
    }

    K.drawCornerBadge(ctx, d.stamp || (vType === 'crisis' ? 'WARNING' : (vType === 'rest' ? 'RESTED' : (vType === 'quest' ? 'QUEST' : 'ARRIVED'))), pal, vType === 'rest' ? K.getTone(pal, 'GREEN') : tone, Math.floor(rect.w * 0.48));
    ctx.fillStyle = pal.K3;
    ctx.font = (metrics.isCompact ? 'bold 10px' : 'bold 11px') + ' "JetBrains Mono", "PingFang SC", sans-serif';
    ctx.textBaseline = 'middle';
    const line = d.subtitle ? `${d.title} · ${d.subtitle}` : d.title;
    ctx.fillText(String(line || ''), 8, rect.h - Math.round((footerH * sy) * 0.48), Math.max(60, rect.w - 16));
    ctx.restore();

    return { active: simMs < (durMs || getDurationMs(stageData)), vignetteType: vType };
  }

  function clearCache() {}

  return { MODULE_VER, normalizeData, getDurationMs, getPreviewMs, getTriggers, renderFrame, clearCache };
})(MONO_KERNEL, MVU_NONCOMBAT_PARSER, WORLD_ADAPTERS, MVU_NONCOMBAT_ACTOR_HELPER);

/* ===== MODULE: 15-noncombat-pack-export.js ===== */
const NONCOMBAT_THEATER_PACK = Object.freeze({
  PACK_VER: '1.1.0-noncombat-pack',
  CHARACTER_MODULE,
  CHECK_MODULE,
  LOOT_MODULE,
  VIGNETTE_MODULE,
  MVU_CHARACTER_PARSER,
  MVU_NONCOMBAT_PARSER,
  MVU_NONCOMBAT_ACTOR_HELPER,
  clearAllCaches() {
    [CHARACTER_MODULE, CHECK_MODULE, LOOT_MODULE, VIGNETTE_MODULE].forEach(m => {
      try { if (m && typeof m.clearCache === 'function') m.clearCache(); } catch (_) {}
    });
  }
});