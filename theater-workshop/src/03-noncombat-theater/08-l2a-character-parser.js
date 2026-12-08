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
