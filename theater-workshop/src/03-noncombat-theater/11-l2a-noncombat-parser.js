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
