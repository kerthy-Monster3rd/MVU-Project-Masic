/* ==================== L2b · COMBAT_MODULE (v10.0.0-combat-module) ==================== */
/* 独立可插拔战斗场景模块：严格遵循统一模块签名，零 DOM / 零正则 / 零外壳耦合 */

const COMBAT_MODULE = ((K, V, P, WA, A) => {
  let _cqAssetRenderer = null;
  let _cqScratchCv = null;
  let _cqScratchImgData = null;
  let _cqScratchW = 0;
  let _cqScratchH = 0;
  function resolveHostWin() {
    if (A && typeof A.resolveHostWin === 'function') return A.resolveHostWin();
    try { if (typeof window !== 'undefined' && window && window.top && window.top.localStorage) return window.top; } catch (_) {}
    try { if (typeof globalThis !== 'undefined' && globalThis && globalThis.top && globalThis.top.localStorage) return globalThis.top; } catch (_) {}
    if (typeof window !== 'undefined' && window) return window;
    return typeof globalThis !== 'undefined' ? globalThis : {};
  }
  function getCqEngine() {
    const hw = resolveHostWin();
    return (hw && hw.CQPixelEngine)
      || (typeof globalThis !== 'undefined' && globalThis.CQPixelEngine)
      || (typeof window !== 'undefined' && window.CQPixelEngine) || null;
  }
  function drawCqRigAssetOnMain(ctx, rig, cx, cy, maxW, maxH, opts = {}) {
    const Engine = getCqEngine();
    if (!Engine || !rig || !ctx) return false;
    if (!_cqAssetRenderer) _cqAssetRenderer = Engine.createRenderer();
    const animatedRig = (typeof opts.progress === 'number' && typeof Engine.sampleEffectTracks === 'function')
      ? Engine.sampleEffectTracks(rig, opts.progress)
      : rig;
    const renderP = opts.renderP || 2;
    const res = _cqAssetRenderer.renderToBuffer(animatedRig, {
      pixelScale: renderP,
      progress: opts.progress,
      timeSec: opts.tSec,
      outlineMode: opts.outlineMode != null ? opts.outlineMode : animatedRig.outlineMode,
      outlineRatio: animatedRig.outlineRatio || 0.2
    });
    if (!res || !res.width || !res.height) return false;
    if (!_cqScratchCv) _cqScratchCv = K.createOffscreen(res.width, res.height);
    if (!_cqScratchCv) return false;
    if (_cqScratchCv.width !== res.width || _cqScratchCv.height !== res.height) {
      _cqScratchCv.width = res.width; _cqScratchCv.height = res.height;
    }
    const sCtx = _cqScratchCv.getContext('2d');
    if (!sCtx) return false;
    if (!_cqScratchImgData || _cqScratchW !== res.width || _cqScratchH !== res.height) {
      _cqScratchImgData = sCtx.createImageData(res.width, res.height);
      _cqScratchW = res.width;
      _cqScratchH = res.height;
    }
    _cqScratchImgData.data.set(res.data);
    sCtx.putImageData(_cqScratchImgData, 0, 0);
    const scale = Math.min(maxW / (animatedRig.stageW || 24), maxH / (animatedRig.stageH || 24));
    const drawW = Math.max(4, Math.round((res.width / renderP) * scale));
    const drawH = Math.max(4, Math.round((res.height / renderP) * scale));
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(cx), Math.round(cy));
    if (opts.flipX) ctx.scale(-1, 1);
    if (opts.angleDeg) ctx.rotate((opts.angleDeg * Math.PI) / 180);
    if (typeof opts.alpha === 'number') ctx.globalAlpha = K.clamp(opts.alpha, 0, 1);
    ctx.drawImage(_cqScratchCv, 0, 0, res.width, res.height, Math.round(-drawW * (opts.pivotX ?? 0.5)), Math.round(-drawH * (opts.pivotY ?? 0.5)), drawW, drawH);
    ctx.restore();
    return true;
  }

  function drawCustomWeaponOverlay(ctx, ox, oy, ov) {
    const wv = ov.customWeaponVariant;
    if (!wv || !wv.rig) return;
    const p = K.clamp(ov.actP, 0, 1), dir = ov.dir || 1, fx = ov.fxCoord;
    const preset = wv.motionPreset || 'melee_sweep';
    let vx = fx.targetX, vy = fx.targetY - 20, angleDeg = 0, flipX = dir < 0;
    if (preset === 'melee_sweep') {
      const e = K.easeOutExpo(K.clamp(p / 0.65, 0, 1));
      vx = fx.targetX - dir * 8; vy = fx.targetY - 20;
      angleDeg = K.lerp(-78, 52, e);
    } else if (preset === 'thrust') {
      const e = p < 0.45 ? K.easeOutExpo(p / 0.45) : (1 - K.easeInQuad((p - 0.45) / 0.55));
      vx = K.lerp(fx.fromX + dir * 10, fx.targetX, e); vy = K.lerp(fx.fromY - 19, fx.targetY - 20, e);
      angleDeg = 0;
    } else if (preset === 'projectile') {
      const e = K.easeOutQuad(K.clamp(p / 0.72, 0, 1));
      vx = K.lerp(fx.fromX + dir * 12, fx.targetX, e); vy = K.lerp(fx.fromY - 20, fx.targetY - 20, e) - Math.sin(e * Math.PI) * 8;
      angleDeg = 0;
    } else if (preset === 'beam_cast') {
      vx = fx.fromX + dir * 13; vy = fx.fromY - 22;
      angleDeg = -18 + Math.sin(p * Math.PI) * 14;
    } else if (preset === 'shield_guard') {
      vx = fx.targetX + dir * 14; vy = fx.targetY - 20;
      angleDeg = 0;
    } else if (preset === 'sky_drop') {
      const e = K.easeInQuad(K.clamp(p / 0.5, 0, 1));
      vx = fx.targetX; vy = K.lerp(2, fx.targetY - 10, e);
      angleDeg = 90;
    }
    const alpha = p > 0.78 ? (1 - (p - 0.78) / 0.22) : 1;
    drawCqRigAssetOnMain(ctx, wv.rig, ox + vx * 2, oy + vy * 2, Math.round(44 * (ov.sc || 1)), Math.round(44 * (ov.sc || 1)), {
      progress: p, flipX, angleDeg, alpha, pivotX: 0.25, pivotY: 0.75
    });
  }

  function drawCustomVfxOverlay(ctx, ox, oy, dw, dh, ov) {
    const fx = ov.vfx;
    if (!fx || !fx.rig) return;
    const p = K.clamp(ov.actP, 0, 1), fc = ov.fxCoord, dir = fc.targetX >= fc.fromX ? 1 : -1;
    let cx = ox + fc.targetX * 2, cy = oy + (fc.targetY - 20) * 2;
    let maxW = Math.round(52 * (ov.sc || 1)), maxH = Math.round(52 * (ov.sc || 1));
    if (fx.anchor === 'attacker') { cx = ox + fc.fromX * 2; cy = oy + (fc.fromY - 20) * 2; }
    else if (fx.anchor === 'projectile') {
      const e = K.easeOutQuad(p);
      cx = ox + K.lerp(fc.fromX + dir * 10, fc.targetX, e) * 2;
      cy = oy + K.lerp(fc.fromY - 20, fc.targetY - 20, e) * 2;
    } else if (fx.anchor === 'fullscreen') {
      cx = ox + dw * 0.5; cy = oy + dh * 0.5; maxW = dw; maxH = dh;
    }
    drawCqRigAssetOnMain(ctx, fx.rig, cx, cy, maxW, maxH, { progress: p, flipX: dir < 0 && fx.anchor === 'projectile' });
  }

  function getActiveSpriteScope(explicitScopeId) {
    if (explicitScopeId) return String(explicitScopeId).trim();
    try {
      if (WA && typeof WA.getEnabledPacks === 'function') {
        const packs = WA.getEnabledPacks();
        if (Array.isArray(packs) && packs.length > 0) {
          const custom = packs.find(p => p && typeof p === 'object' && p.isCustomAssetPack && p.id);
          if (custom) return String(custom.id).trim();
        }
      }
      if (WA && typeof WA.getEnabledPackIds === 'function') {
        const ids = WA.getEnabledPackIds();
        if (Array.isArray(ids) && ids.length > 0) {
          const nonBuiltin = ids.find(id => id && id !== 'realistic' && id !== 'fantasy');
          if (nonBuiltin) return String(nonBuiltin).trim();
          if (ids[0]) return String(ids[0]).trim();
        }
      }
    } catch (_) {}
    return '';
  }

  function lookupSpriteBankEntry(unitName, scopeId) {
    try {
      const hw = resolveHostWin();
      const bank = (hw && hw.__MVU_SPRITE_BANK__)
        || (typeof globalThis !== 'undefined' && globalThis.__MVU_SPRITE_BANK__)
        || (typeof window !== 'undefined' && window.__MVU_SPRITE_BANK__);
      if (!bank || typeof bank.get !== 'function') return null;
      const raw = String(unitName || '').trim();
      if (!raw) return null;
      const activeScope = getActiveSpriteScope(scopeId);
      if (typeof bank.resolve === 'function') {
        return bank.resolve(raw, { scopeId: activeScope });
      }
      const clean = (A && typeof A.stripCampSuffix === 'function') ? A.stripCampSuffix(raw) : raw;
      const entry = (activeScope && (bank.get(`${activeScope}::${raw}`) || (clean && bank.get(`${activeScope}::${clean}`))))
        || bank.get(raw) || (clean && bank.get(clean)) || null;
      return (entry && entry.schema === 'MVU_CHAR_TOKEN_V2' && typeof entry.drawSprite === 'function') ? entry : null;
    } catch (_) {
      return null;
    }
  }
  // 清洗为纯写实 + 原生西幻通用生态与天气（纯写实与原生西幻）
  const BIOME_META = {
    ruins: { label: '古遗迹', weather: 'dust' },
    forest: { label: '迷雾林', weather: 'rain' },
    town: { label: '石砌镇', weather: 'dust' },
    mountain: { label: '雪山脊', weather: 'snow' },
    castle: { label: '黑曜堡', weather: 'embers' }
  };
  const BIOME_KEYS = ['ruins', 'forest', 'town', 'mountain', 'castle'];
  const WEATHER_LABEL = { rain: '细雨', snow: '飞雪', embers: '余烬', fog: '薄雾', dust: '浮尘' };
  const ATMO_META = { day: '昼', dusk: '暮', night: '夜', war: '烽' };
  const ATMO_KEYS = ['day', 'dusk', 'night', 'war'];

  // 6 条真·正交轴定义（吸收 V7.2 多轴拆分 + 标志武器轨迹）
  const LABELS = {
    windup: {
      converge: '蓄势凝力', sky_rift: '高空压制',
      reticle_lock: '准星锁定', stance_brace: '沉身蓄架', pulse_charge: '弦力/魔压', aura_ring: '踏盘护势'
    },
    trajectory: {
      close_slash: '剑/斧弧斩', cross_slash: '刀·交叉快斩', linear_thrust: '长矛直刺',
      rapier_thrust: '细剑迅刺', point_burst: '拳·近身气爆',
      arrow_shot: '弓·羽箭射击', crossbow_bolt: '弩·重矢穿射', ballistic_scatter: '枪·实弹散射',
      arcane_bolt: '杖·元素魔弹', arrow_volley: '箭雨齐射', multi_beam: '法术齐射',
      arc_lob: '抛物投射', hammer_smash: '重锤弧砸', sky_drop: '高空俯砸',
      chain_zigzag: '折线电弧', tether_lash: '链锤·弧甩', shadow_rend: '暗影裂爪',
      wrap_shield: '立体护盾', support_beam: '治愈光环', status_seal: '控场锁定'
    },
    material: {
      steel: '冷铁锐光', kinetic_shock: '纯动能气浪', thermal_smoke: '火药爆破黑烟',
      thermal_flame: '西幻烈焰火舌', cryo_shard: '西幻冰霜晶刺', voltaic_arc: '西幻雷霆电弧',
      caustic_mist: '剧毒蚀雾', holy_light: '西幻圣辉', shadow_void: '西幻暗影'
    },
    cadence: { snap: '瞬发(0.22)', standard: '标准(0.40)', heavy_charge: '蓄力(0.58)', delayed_burst: '延迟(0.52)' },
    impact: { cross_star: '十字爆点', shock_ring: '震荡冲击环', flame_spire: '热能爆燃', prism_shatter: '棱面碎裂', arc_web: '电弧火花', toxic_bloom: '翻涌毒雾', shadow_rift: '暗影裂口', none: '无爆点' },
    aftermath: { sparks_chips: '火星碎甲', dust_debris: '扬尘碎石', embers_smoke: '余烬浓烟', crystal_shards: '飞散晶屑', acid_drip: '腐蚀滴落', shock_motes: '气浪微尘' },
    modifier: { std: '标准正击', double_echo: '二段余震', low_sweep: '贴地掠击', high_drop: '压迫俯冲' }
  };

  const CADENCE_PROFILES = {
    snap:          { key: 'snap',          windEnd: 0.20, hitCut: 0.22, actDur: 0.36, label: '瞬发' },
    standard:      { key: 'standard',      windEnd: 0.30, hitCut: 0.34, actDur: 0.42, label: '标准' },
    heavy_charge:  { key: 'heavy_charge',  windEnd: 0.44, hitCut: 0.48, actDur: 0.36, label: '蓄力' },
    delayed_burst: { key: 'delayed_burst', windEnd: 0.34, hitCut: 0.50, actDur: 0.38, label: '延迟' }
  };


  // 按攻击形态分组的同族可轮换轨迹（供无放回牌库在不违背武器类别的前提下多样化抽签）
  // 严格锁定标志武器原型（绝不把重弩抽成弓箭、把拳击抽成重锤、把长刀抽成突刺；多样性由前摇/节奏/爆点/余韵/姿态五轴承担）
  const TRAJ_FAMILY = {
    close_slash:       ['close_slash'],
    cross_slash:       ['cross_slash'],
    linear_thrust:     ['linear_thrust'],
    rapier_thrust:     ['rapier_thrust'],
    point_burst:       ['point_burst'],
    hammer_smash:      ['hammer_smash'],
    arrow_shot:        ['arrow_shot'],
    crossbow_bolt:     ['crossbow_bolt'],
    ballistic_scatter: ['ballistic_scatter'],
    arcane_bolt:       ['arcane_bolt'],
    arrow_volley:      ['arrow_volley'],
    multi_beam:        ['multi_beam'],
    arc_lob:           ['arc_lob'],
    sky_drop:          ['sky_drop'],
    chain_zigzag:      ['chain_zigzag'],
    tether_lash:       ['tether_lash'],
    shadow_rend:       ['shadow_rend']
  };

  const OFFENSE_TRAJ = Object.keys(LABELS.trajectory).filter(k => !['wrap_shield', 'support_beam', 'status_seal'].includes(k));
  const ALL_MAT = Object.keys(LABELS.material);
  const ALL_WINDUP = Object.keys(LABELS.windup);
  const ALL_IMPACT = Object.keys(LABELS.impact).filter(k => k !== 'none');
  const ALL_AFTERMATH = Object.keys(LABELS.aftermath);
  const ALL_MOD = Object.keys(LABELS.modifier);
  const ALL_CADENCE = Object.keys(CADENCE_PROFILES);

  function filterAllowed(list, allowed, fallback) {
    if (!allowed || !allowed.length) return list;
    const kept = list.filter(x => allowed.includes(x));
    return kept.length ? kept : fallback;
  }

  // === V7.0 无放回正交洗牌牌库（升级适配 V7.2 的 6 轴拆分空间） ===
  function createNonRepeatingDeck(activePackIds, seed, externalUsedSet) {
    const composed = WA.composeEnvelope(activePackIds);
    const worldDomain = composed.hasFantasy ? 'fantasy' : 'realistic';
    const sceneUsedPrimary = new Set();
    const sceneUsedFull = new Set();
    const sceneUsedVariantByWeapon = new Map();
    const persistentUsed = externalUsedSet instanceof Set ? externalUsedSet : new Set();
    let lastSig = null;
    let deckCycles = 0;

    function shuffle(arr, rng) {
      const out = [...arr];
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = out[i]; out[i] = out[j]; out[j] = tmp;
      }
      return out;
    }

    function draw(beat, chaosMix, recipeLock) {
      const rng = K.makeRng((beat.beatSeed ^ seed ^ 0x9e3779b1) >>> 0);
      const lock = K.isObj(recipeLock) ? recipeLock : {};
      const env = chaosMix ? null : composed;
      const matAllowed = (env && Array.isArray(env.material) && env.material.length) ? env.material : ALL_MAT;

      let wPool, tPool, mPool, cPool, iPool, aPool, modPool;

      if (beat.isDotTick) {
        wPool = ['aura_ring', 'converge'];
        tPool = ['point_burst'];
        mPool = [beat.toneKey === 'GREEN' ? 'caustic_mist' : (worldDomain === 'fantasy' ? 'thermal_flame' : 'thermal_smoke')];
        cPool = ['snap'];
        iPool = [beat.toneKey === 'GREEN' ? 'toxic_bloom' : 'flame_spire'];
        aPool = [beat.toneKey === 'GREEN' ? 'acid_drip' : 'embers_smoke'];
        modPool = ['std', 'low_sweep'];
      } else if (beat.isSelf || beat.isAssist) {
        wPool = ['aura_ring', 'converge'];
        tPool = [beat.baseTrajectory];
        mPool = [beat.baseMaterial];
        cPool = [beat.baseCadence || 'standard'];
        iPool = ['none'];
        aPool = ['crystal_shards', 'shock_motes'];
        modPool = ['std'];
      } else if (beat.isControl) {
        wPool = ['reticle_lock', 'pulse_charge'];
        tPool = [beat.baseTrajectory === 'tether_lash' ? 'tether_lash' : 'status_seal'];
        mPool = [beat.baseMaterial];
        cPool = ['snap'];
        iPool = ['shock_ring'];
        aPool = ['shock_motes', 'sparks_chips'];
        modPool = ['std', 'low_sweep'];
      } else if (chaosMix) {
        wPool = [...ALL_WINDUP];
        tPool = [...OFFENSE_TRAJ];
        mPool = [...matAllowed];
        cPool = [...ALL_CADENCE];
        iPool = [...ALL_IMPACT];
        aPool = [...ALL_AFTERMATH];
        modPool = [...ALL_MOD];
      } else {
        const baseT = beat.baseTrajectory || 'close_slash';
        const baseM = matAllowed.includes(beat.baseMaterial) ? beat.baseMaterial : matAllowed[0];
        const wMap = {
          close_slash: ['stance_brace', 'converge'], cross_slash: ['stance_brace', 'pulse_charge'],
          linear_thrust: ['stance_brace', 'reticle_lock'], rapier_thrust: ['stance_brace', 'pulse_charge'],
          point_burst: ['stance_brace', 'converge'], arrow_shot: ['reticle_lock', 'pulse_charge'],
          crossbow_bolt: ['reticle_lock', 'converge'], ballistic_scatter: ['reticle_lock', 'stance_brace'],
          arcane_bolt: ['converge', 'aura_ring'], arrow_volley: ['sky_rift', 'reticle_lock'],
          multi_beam: ['converge', 'sky_rift'], arc_lob: ['converge', 'sky_rift'],
          hammer_smash: ['converge', 'stance_brace'], sky_drop: ['sky_rift', 'stance_brace'],
          chain_zigzag: ['pulse_charge', 'sky_rift'], tether_lash: ['stance_brace', 'pulse_charge'],
          shadow_rend: ['pulse_charge', 'stance_brace']
        };
        const iMap = {
          steel: ['cross_star', 'shock_ring'], kinetic_shock: ['shock_ring', 'cross_star'],
          thermal_smoke: ['flame_spire', 'shock_ring'], thermal_flame: ['flame_spire', 'cross_star'],
          cryo_shard: ['prism_shatter', 'cross_star'], voltaic_arc: ['arc_web', 'shock_ring'],
          caustic_mist: ['toxic_bloom', 'shock_ring'], holy_light: ['cross_star', 'prism_shatter'],
          shadow_void: ['shadow_rift', 'arc_web']
        };
        const aMap = {
          steel: ['sparks_chips', 'dust_debris'], kinetic_shock: ['dust_debris', 'shock_motes'],
          thermal_smoke: ['embers_smoke', 'dust_debris'], thermal_flame: ['embers_smoke', 'sparks_chips'],
          cryo_shard: ['crystal_shards', 'dust_debris'], voltaic_arc: ['sparks_chips', 'shock_motes'],
          caustic_mist: ['acid_drip', 'embers_smoke'], holy_light: ['crystal_shards', 'sparks_chips'],
          shadow_void: ['shock_motes', 'embers_smoke']
        };
        wPool = filterAllowed(wMap[baseT] || ALL_WINDUP, env?.windup, ['converge', 'stance_brace']);
        tPool = filterAllowed(TRAJ_FAMILY[baseT] || [baseT], env?.trajectory, [baseT]);
        mPool = [baseM];
        cPool = beat.baseCadence ? [beat.baseCadence, ...(beat.baseCadence === 'snap' ? ['standard'] : ['snap'])] : ['standard', 'snap'];
        iPool = filterAllowed(iMap[baseM] || ALL_IMPACT, env?.impact, ['cross_star', 'shock_ring']);
        aPool = filterAllowed(aMap[baseM] || ALL_AFTERMATH, env?.aftermath, ['sparks_chips', 'dust_debris']);
        modPool = beat.orthoTags?.mech === '连击' ? ['double_echo', 'std', 'low_sweep', 'high_drop'] : [...ALL_MOD];
      }

      const lockedVarMeta = lock.weaponVariant ? P.findWeaponVariantOwner(lock.weaponVariant) : null;
      if (lockedVarMeta && !lock.trajectory) {
        const ownerArch = P.WEAPON_ARCHETYPES[lockedVarMeta.weaponKey];
        if (ownerArch && LABELS.trajectory[ownerArch.trajectory]) tPool = [ownerArch.trajectory];
      }
      if (lock.windup && LABELS.windup[lock.windup]) wPool = [lock.windup];
      if (lock.trajectory && (LABELS.trajectory[lock.trajectory] || WA.getCustomTrajectory(lock.trajectory))) tPool = [lock.trajectory];
      if (lock.material && (LABELS.material[lock.material] || WA.getCustomMaterial(lock.material))) mPool = [lock.material];
      if (lock.cadence && CADENCE_PROFILES[lock.cadence]) cPool = [lock.cadence];
      if (lock.impact && LABELS.impact[lock.impact]) iPool = [lock.impact];
      if (lock.aftermath && LABELS.aftermath[lock.aftermath]) aPool = [lock.aftermath];
      if (lock.modifier && LABELS.modifier[lock.modifier]) modPool = [lock.modifier];

      // 主正交牌堆：(trajectory × material × cadence × impact × modifier)
      const primaryCombos = [];
      for (const t of tPool) for (const m of mPool) for (const c of cPool) for (const im of iPool) for (const md of modPool) {
        primaryCombos.push({ t, m, c, im, md, sig: `${t}|${m}|${c}|${im}|${md}` });
      }
      const deck = shuffle(primaryCombos, rng);

      let chosen = deck.find(x => !sceneUsedPrimary.has(x.sig) && !persistentUsed.has(x.sig) && x.sig !== lastSig);
      if (!chosen) chosen = deck.find(x => !sceneUsedPrimary.has(x.sig) && x.sig !== lastSig);
      if (!chosen) { deckCycles++; chosen = deck.find(x => x.sig !== lastSig) || deck[0]; }

      const shW = shuffle(wPool, rng), shA = shuffle(aPool, rng);
      let windup = shW[0], aftermath = shA[0];
      for (const w of shW) {
        let found = false;
        for (const a of shA) {
          const fSig = `${w}|${chosen.sig}|${a}`;
          if (!sceneUsedFull.has(fSig)) { windup = w; aftermath = a; found = true; break; }
        }
        if (found) break;
      }

      const isUniqueInScene = !sceneUsedPrimary.has(chosen.sig);
      sceneUsedPrimary.add(chosen.sig);
      sceneUsedFull.add(`${windup}|${chosen.sig}|${aftermath}`);
      persistentUsed.add(chosen.sig);
      lastSig = chosen.sig;

      const cadence = CADENCE_PROFILES[chosen.c] || CADENCE_PROFILES.standard;
      const shieldStyle = beat.weaponKey === 'shield_ward' || (worldDomain === 'fantasy' && (beat.beatSeed & 1) === 1) ? 'dome' : 'bulwark';
      const effWeaponKey = lockedVarMeta ? lockedVarMeta.weaponKey : beat.weaponKey;
      let resolvedVariantId = lockedVarMeta ? lockedVarMeta.id : (beat.weaponVariant || '');
      let resolvedVariantLabel = lockedVarMeta ? lockedVarMeta.label : (beat.weaponVariantLabel || '');
      if (!lockedVarMeta && !beat.weaponVariantExplicit && P.WEAPON_VARIANTS?.[effWeaponKey]?.length) {
        const vList = P.WEAPON_VARIANTS[effWeaponKey];
        let usedV = sceneUsedVariantByWeapon.get(effWeaponKey);
        if (!usedV) { usedV = new Set(); sceneUsedVariantByWeapon.set(effWeaponKey, usedV); }
        const shV = shuffle(vList, rng);
        const pickV = shV.find(v => !usedV.has(v.id)) || shV[0];
        if (pickV) { resolvedVariantId = pickV.id; resolvedVariantLabel = pickV.label; usedV.add(pickV.id); }
      } else if (resolvedVariantId && effWeaponKey) {
        let usedV = sceneUsedVariantByWeapon.get(effWeaponKey);
        if (!usedV) { usedV = new Set(); sceneUsedVariantByWeapon.set(effWeaponKey, usedV); }
        usedV.add(resolvedVariantId);
      }

      return {
        windup, trajectory: chosen.t, material: chosen.m, cadenceKey: chosen.c, cadence,
        impact: chosen.im, aftermath, modifier: chosen.md, shieldStyle,
        weaponKeyOverride: lockedVarMeta ? lockedVarMeta.weaponKey : '',
        weaponVariant: resolvedVariantId,
        weaponVariantLabel: resolvedVariantLabel,
        deckMeta: {
          primarySig: chosen.sig,
          uniqueInScene: isUniqueInScene,
          primaryPoolSize: deck.length,
          deckCycles
        },
        labels: {
          windup: LABELS.windup[windup] || windup,
          trajectory: LABELS.trajectory[chosen.t] || WA.getCustomTrajectory(chosen.t)?.label || chosen.t,
          material: LABELS.material[chosen.m] || WA.getCustomMaterial(chosen.m)?.label || chosen.m,
          cadence: cadence.label,
          impact: LABELS.impact[chosen.im] || chosen.im,
          aftermath: LABELS.aftermath[aftermath] || aftermath,
          modifier: LABELS.modifier[chosen.md] || chosen.md,
          weaponVariant: resolvedVariantLabel
        }
      };
    }

    return {
      draw,
      getSummary: () => ({
        sceneUniquePrimary: sceneUsedPrimary.size,
        sceneUniqueFull: sceneUsedFull.size,
        persistentDrawn: persistentUsed.size,
        deckCycles
      })
    };
  }

  function enrichVisualGenes(unit) {
    const h = unit.seed;
    let chamfer = h % 5;
    if (unit.archetype === 'mech') chamfer = 4; else if (unit.archetype === 'armored' || unit.archetype === 'boss') chamfer = 1;
    else if (unit.archetype === 'spirit') chamfer = 2;
    const hatch = (chamfer === 4) ? 4 : ((h >>> 6) % 5);
    const crown = unit.sizeClass === 'colossal' || unit.qualityTier >= 3 ? 2 : (unit.shield > 0 || unit.vehicle > 0 || unit.qualityTier >= 2 ? 1 : 0);
    const portrait = { shoulder: (h >>> 11) % 8, head: (h >>> 14) % 12, glint: (h >>> 18) % 7, prop: (h >>> 21) % 8 };
    const toneKey = unit.archetype === 'slime' ? 'GREEN'
      : (unit.archetype === 'spirit' ? 'VIOLET'
      : (unit.archetype === 'mech' ? 'CYAN'
      : (unit.side === 'foe' ? ((h & 3) === 0 ? 'GOLD' : 'RED') : (['CYAN', 'GOLD', 'GREEN'][(h >>> 24) % 3]))));
    return { ...unit, toneKey, frame: { chamfer, hatch, crown }, portrait };
  }

  function normalizeData(kind, parsed, scene, floorCtx) {
    const mergedScene = { ...(scene || {}), loc: floorCtx?.loc || scene?.loc || '', weather: scene?.weather || floorCtx?.weather || undefined };
    const atomic = P.normalizeCombatScene({
      parsed, scene: mergedScene,
      statData: floorCtx?.statData || floorCtx?.rawStat || scene?.statData,
      prevStat: floorCtx?.prevStat || floorCtx?.prevStatData || scene?.prevStat || null,
      heroWeapon: floorCtx?.heroWeapon || '',
      rawFightText: scene?.rawFightText,
      floorId: typeof floorCtx?.floorId === 'number' ? floorCtx.floorId : -1
    });
    const ctx = atomic.context, ctl = atomic.control;
    const biome = BIOME_META[ctx.propStyle] ? ctx.propStyle : (BIOME_META[ctx.biome] ? ctx.biome : BIOME_KEYS[ctl.seed % BIOME_KEYS.length]);
    let weather = (ctx.weather && WEATHER_LABEL[ctx.weather]) ? ctx.weather : BIOME_META[biome].weather;
    if (ctx.indoor && (weather === 'rain' || weather === 'snow')) weather = 'dust';
    const atmo = ATMO_META[ctx.atmo] ? ctx.atmo : ATMO_KEYS[(ctl.seed >>> 4) % ATMO_KEYS.length];

    const deck = createNonRepeatingDeck(
      ctx.activeWorldPacks,
      (ctl.seed ^ Math.imul(ctl.recipeSalt || 0, 2654435761)) >>> 0,
      scene?.deckHistory instanceof Set ? scene.deckHistory : null
    );
    const events = atomic.timeline.events.map(b => ({ ...b, recipe: deck.draw(b, ctl.chaosMix, ctl.recipeLock) }));
    const deckSummary = deck.getSummary();

    return {
      context: {
        ...ctx,
        biome, biomeLabel: BIOME_META[biome].label,
        weather, weatherLabel: WEATHER_LABEL[weather] || '浮尘',
        atmo, atmoLabel: ATMO_META[atmo]
      },
      roster: {
        allies: atomic.roster.allies.map(enrichVisualGenes),
        foes: atomic.roster.foes.map(enrichVisualGenes)
      },
      timeline: {
        events,
        beatMs: atomic.timeline.beatMs
      },
      delta: atomic.delta,
      control: {
        ...ctl,
        deckSummary,
        perfTier: K.prefs.perfTier,
        paletteId: K.prefs.paletteId,
        enableInvertFlash: K.prefs.enableInvertFlash,
        enableFrameBreak: K.prefs.enableFrameBreak
      }
    };
  }

  function getDurationMs(data) { return data.timeline.events.length * data.timeline.beatMs + 340; }
  function getPreviewMs(data, durMs) {
    const evs = data.timeline.events, bMs = data.timeline.beatMs;
    let idx = evs.findIndex(b => b.intensityTier >= 2 || b.killed || b.shieldBroken || b.isAssist);
    if (idx < 0) idx = 0;
    const hc = evs[idx]?.recipe?.cadence?.hitCut || 0.40;
    return Math.min(idx * bMs + Math.round(bMs * Math.min(0.85, hc + 0.12)), durMs - 40);
  }

  function getTriggers(data, isStudio = false) {
    const list = [], evs = data.timeline.events, bMs = data.timeline.beatMs;
    const baseMeta = { source: isStudio ? 'studio' : 'stage', kind: data.context.kind || 'combat', floorId: data.context.floorId ?? -1 };
    const resolveHitStopMs = (b) => {
      if (b.killed) return 145;
      if (b.outcome === 'crit' || b.shieldBroken || b.vehicleBroken) return 110;
      if (b.trueDmg || b.isAoe || (b.intensity && b.intensity.tier >= 2) || b.artifact?.weaponWeight === 'heavy') return 80;
      if ((b.intensity && b.intensity.tier >= 1) || b.isActiveSkill) return 45;
      return 18;
    };
    evs.forEach((b, i) => {
      if (b.isSelf || b.isAssist || b.isDotTick) return;
      const hc = b.recipe.cadence.hitCut;
      if (b.isMultiHit && b.outcome !== 'miss' && b.outcome !== 'fumble' && !b.fullAbsorb) {
        // 连击节奏阶梯：前几段轻快低顿帧(20ms)，尾段收尾重击拉升(90~145ms)
        const marks = [hc - 0.10, hc + 0.06, hc + 0.22].map(v => K.clamp(v, 0.16, 0.78));
        const finalStop = b.killed ? 145 : ((b.outcome === 'crit' || b.shieldBroken || b.vehicleBroken) ? 110 : 90);
        marks.forEach((m, k) => {
          const isLast = k === marks.length - 1;
          list.push({
            ...baseMeta, id: `mh_${i}_${k}`, atMs: i * bMs + Math.round(bMs * m),
            stopMs: isLast ? finalStop : 20,
            invMs: 0, invKind: 'none',
            evType: isLast && b.outcome === 'crit' ? 'crit' : 'strike', beat: b
          });
        });
        return;
      }
      const atMs = i * bMs + Math.round(bMs * hc);
      if (b.outcome === 'miss') { list.push({ ...baseMeta, id: `def_${i}`, atMs, stopMs: b.missKind === 'deflect' ? 20 : 0, invMs: 0, invKind: 'none', evType: 'miss', beat: b }); return; }
      if (b.outcome === 'fumble') { list.push({ ...baseMeta, id: `fmb_${i}`, atMs, stopMs: 55, invMs: 0, invKind: 'none', evType: 'fumble', beat: b }); return; }
      if (b.fullAbsorb) { list.push({ ...baseMeta, id: `abs_${i}`, atMs, stopMs: 25, invMs: 0, invKind: 'none', evType: 'strike', beat: b }); return; }
      list.push({ ...baseMeta, id: `hit_${i}`, atMs, stopMs: resolveHitStopMs(b), invMs: 0, invKind: 'none', evType: b.outcome === 'crit' ? 'crit' : 'strike', beat: b });
    });
    return list;
  }

  function resolveStandeeMat(unit, pal, opts) {
    const mats = (pal && pal.STAND_MATS) || {};
    const isFoe = unit && unit.side === 'foe';
    const isBoss = Boolean(unit && (unit.sizeClass === 'colossal' || unit.archetype === 'boss' || (unit.qualityTier || 0) >= 3));
    if (isFoe) {
      return (isBoss ? mats.boss_crimson : mats.foe_obsidian) || {
        body: isBoss ? '#36202c' : '#2e2b3d',
        shade: isBoss ? '#20131d' : '#1c1a29',
        bevel: isBoss ? '#5c3142' : '#4b4761',
        trim: isBoss ? '#b83d4b' : '#787b94',
        trimHi: isBoss ? '#ff969e' : '#b4bad4',
        slot: isBoss ? '#1a1019' : '#161421',
        outline: isBoss ? '#1f101a' : '#151221'
      };
    }
    const isHero = Boolean(unit && (unit.isHero || unit.isMain || unit.slotIdx === 0 || unit.role === 'hero' || (opts && opts.unitIdx === 0)));
    return (isHero ? mats.hero_walnut : mats.ally_ivory) || {
      body: isHero ? '#4a2e23' : '#5a5669',
      shade: isHero ? '#2f1c18' : '#393647',
      bevel: isHero ? '#7a4f38' : '#8b879e',
      trim: isHero ? '#c99342' : '#b8cde0',
      trimHi: isHero ? '#ffe599' : '#eff7ff',
      slot: isHero ? '#21151c' : '#242233',
      outline: isHero ? '#241418' : '#1e1b2e'
    };
  }

  function drawStandeeContactShadow(vCtx, cx, groundY, halfW, liftY, pal) {
    const shrink = Math.min(7, Math.abs(liftY || 0) * 0.55);
    const rx = Math.max(8, Math.round(halfW + 3 - shrink));
    const ry = liftY < -4 ? 2 : 3;
    const alMul = liftY < -4 ? 0.62 : 1.0;
    const icx = Math.round(cx), icy = Math.round(groundY) + 1;
    vCtx.save();
    // 外层柔和冷紫投影 + 内层压实接触影（把立牌稳稳“钉”在透视地面上）
    const bands = [
      [rx, ry, `rgba(20,14,34,${(0.28 * alMul).toFixed(2)})`],
      [Math.max(5, Math.round(rx * 0.72)), Math.max(1, ry - 1), `rgba(18,12,30,${(0.46 * alMul).toFixed(2)})`]
    ];
    for (const [brx, bry, col] of bands) {
      vCtx.fillStyle = col;
      for (let dy = -bry; dy <= bry; dy++) {
        const ny = dy / Math.max(1, bry + 0.35);
        const span = Math.round(brx * Math.sqrt(Math.max(0, 1 - ny * ny)));
        if (span > 0) vCtx.fillRect(icx - span, icy + dy, span * 2, 1);
      }
    }
    vCtx.restore();
  }

  function drawHeavyCarvedToken(vCtx, unit, cx, groundY, curHp, curShield, curVehicle, pal, opts) {
    const narrow = Boolean(opts && opts.compact);
    const isColossal = !unit.isSwarm && unit.sizeClass === 'colossal';
    const isCompact = !unit.isSwarm && unit.sizeClass === 'compact';
    const tw = narrow ? (isColossal ? 30 : (isCompact ? 24 : 26)) : (isColossal ? 36 : (isCompact ? 26 : 30));
    const th = narrow ? (isColossal ? 40 : (isCompact ? 34 : 36)) : (isColossal ? 46 : (isCompact ? 34 : 40));
    const baseThick = narrow ? (isColossal ? 4 : 3) : (isColossal ? 5 : 4), sideThick = narrow ? 2 : (isColossal ? 4 : 3);
    const hitFlash = Boolean(opts.hitFlash), isActive = Boolean(opts.isActive);
    const isDowned = Boolean(opts.isDowned) || (curHp <= 0 && unit.zeroHpBehavior === 'downed');
    let ditherLv = typeof opts.ditherLv === 'number' ? opts.ditherLv : 16;
    if (curHp <= 0 && ditherLv >= 16) ditherLv = isDowned ? 9 : 13;
    if (ditherLv <= 0) return;
    const airOffset = (unit.altitude === 'airborne' && curHp > 0 && !isDowned) ? (-9 + Math.round(Math.sin((opts.tSec || 0) * 4.5 + (unit.seed & 7)) * 2)) : 0;
    const liftY = Math.round((opts.liftY || 0) + airOffset), breath = Math.round(opts.breath || 0);
    const tone = K.getTone(pal, unit.toneKey), hpPct = K.clamp(curHp / Math.max(1, unit.maxHp), 0, 1), f = unit.frame, isFoe = unit.side === 'foe';
    const mat = resolveStandeeMat(unit, pal, opts);
    const outCol = mat.outline || (pal.OUTLINE && pal.OUTLINE.ink) || pal.K0;
    const flashCol = (opts && opts.flashHex) || pal.K3;

    // 柔和多层椭圆地面接触阴影
    if (ditherLv >= 8) {
      drawStandeeContactShadow(vCtx, cx + (isFoe ? 1 : -1), groundY, (tw + sideThick) * 0.5, liftY, pal);
    }

    const x = Math.round(cx - tw / 2), y = Math.round(groundY - th - baseThick + liftY + (isDowned ? 3 : 0));
    const slotW = 22, slotH = 22, slotX = Math.round(cx - slotW / 2), slotY = y + (narrow ? (isColossal ? 3 : 2) : (isColossal ? 5 : 3));

    if (ditherLv < 16) {
      if (isDowned) {
        // 清晰断裂倒伏工艺立牌：错位裂开 + 缺角碎石 + 暗化全彩残像 + 暖红血印 DOWN 铭牌
        const shiftX = narrow ? (isFoe ? 2 : -2) : (isFoe ? 4 : -4);
        const baseBot = Math.round(groundY);
        const splitY = y + Math.round(th * 0.54);
        // 1) 下半截残座
        const lowH = Math.max(8, baseBot - splitY);
        vCtx.fillStyle = outCol; vCtx.fillRect(x - 1, splitY, tw + 2, lowH + 1);
        vCtx.fillStyle = mat.shade; vCtx.fillRect(x, splitY + 1, tw, lowH - 1);
        vCtx.fillStyle = mat.body; vCtx.fillRect(x + 1, splitY + 2, tw - 2, Math.max(2, lowH - 4));
        vCtx.fillStyle = mat.bevel; vCtx.fillRect(x + 1, splitY + 1, tw - 2, 1);
        // 2) 上半截错位塌落
        const ux = x + shiftX, uy = y + 6, upH = Math.max(10, (splitY - 3) - uy);
        vCtx.fillStyle = outCol; vCtx.fillRect(ux - 1, uy - 1, tw + 2, upH + 2);
        vCtx.fillStyle = mat.body; vCtx.fillRect(ux, uy, tw, upH);
        vCtx.fillStyle = mat.shade; vCtx.fillRect(ux + 1, uy + 2, tw - 2, Math.max(2, upH - 3));
        vCtx.fillStyle = outCol; vCtx.fillRect(ux, uy, 4, 3); vCtx.fillRect(ux + tw - 3, uy, 3, 2);
        vCtx.fillStyle = mat.trim; vCtx.fillRect(ux + 4, uy, tw - 7, 1);
        vCtx.fillStyle = mat.slot; vCtx.fillRect(slotX + shiftX, slotY + 4, slotW, Math.max(6, Math.min(slotH, upH - 4)));
        const _bkDown = lookupSpriteBankEntry(unit.name, opts.scopeId);
        if (_bkDown && Array.isArray(opts.bankOverlays)) {
          opts.bankOverlays.push({ entry: _bkDown, slotX: slotX + 1 + shiftX, slotY: slotY + 5, isFoe, hitFlash: false, downed: true, breath: 0, strikeKick: 0, tone });
        } else {
          K.drawPortrait20(vCtx, unit.portrait, slotX + 1 + shiftX, slotY + 5, isFoe, pal, tone, { ditherLv: 7, hitFlash: false, glintPulse: false, isFoe }, unit.archetype);
        }
        // 3) 锯齿断口 + 散落碎石块
        K.drawJaggedLine(vCtx, ux - 1, splitY - 2, ux + tw, splitY - 5, 5, 2, unit.seed ^ 0xdead, outCol, 3);
        K.drawJaggedLine(vCtx, ux, splitY - 3, ux + tw - 1, splitY - 6, 5, 2, unit.seed ^ 0xdead, pal.RED.mid, 1);
        for (const [ox, oy] of [[-12, -2], [11, -1], [-5, 0], [8, -2]]) {
          vCtx.fillStyle = outCol; vCtx.fillRect(Math.round(cx) + ox - 1, baseBot + oy - 1, 4, 3);
          vCtx.fillStyle = mat.bevel; vCtx.fillRect(Math.round(cx) + ox, baseBot + oy, 2, 1);
        }
        // 4) 底部血印封条（DOWN 铭牌）
        const tagW = 24, tagX = Math.round(cx - tagW / 2), tagY = baseBot - 9;
        vCtx.fillStyle = outCol; vCtx.fillRect(tagX - 1, tagY - 1, tagW + 2, 9);
        vCtx.fillStyle = pal.RED.dark; vCtx.fillRect(tagX, tagY, tagW, 7);
        vCtx.fillStyle = pal.RED.mid; vCtx.fillRect(tagX, tagY, tagW, 1); vCtx.fillRect(tagX, tagY + 6, tagW, 1);
        K.drawPixelText(vCtx, 'DOWN', cx, tagY + 3.5, pal.K3, pal.RED.hi, outCol, 1, 'center');
        return;
      }
      // 非智慧造物/怪物击破：自上而下材质碎石崩解 + 飘散火星/晶屑
      const frac = ditherLv / 16;
      const remH = Math.max(2, Math.round((th + baseThick) * frac));
      const topCut = (y + th + baseThick) - remH;
      K.fillBayer(vCtx, x, topCut, tw, remH, ditherLv, mat.body);
      K.fillBayer(vCtx, x + 1, topCut, tw - 2, Math.min(3, remH), Math.min(14, ditherLv + 3), mat.trimHi);
      const rng = K.makeRng((unit.seed ^ 0x4f1a) >>> 0);
      for (let c = 0; c < 8; c++) {
        const rise = (1 - frac) * (10 + rng() * 14);
        const px = Math.round(x + 2 + rng() * (tw - 4) + (rng() - 0.5) * (1 - frac) * 14);
        const py = Math.round(topCut - rise + (c % 2 === 0 ? 4 : -2));
        vCtx.fillStyle = outCol; vCtx.fillRect(px - 1, py - 1, 3, 3);
        vCtx.fillStyle = c % 3 === 0 ? tone.hi : mat.bevel; vCtx.fillRect(px, py, c % 2 === 0 ? 2 : 1, 1);
      }
      return;
    }

    // 集群叠牌（isSwarm）采用同材质暗化工艺后排牌
    if (unit.isSwarm && curHp > 0) {
      const liveCount = Math.max(1, Math.ceil(hpPct * Math.max(3, unit.countMax)));
      const stackLayers = liveCount >= 4 ? 3 : (liveCount === 3 ? 2 : (liveCount === 2 ? 1 : 0));
      const sDir = isFoe ? 1 : -1, isOrdered = unit.stackStyle === 'ordered', isCollapsed = unit.swarmState === 'collapsed' || hpPct <= 0.35;
      const spreadX = narrow ? (isCollapsed ? 3 : 2) : (isCollapsed ? 5 : (isOrdered ? 3 : 4)), spreadY = isOrdered ? 2 : 1;

      if (opts.casualtyAnimP > 0 && opts.casualtyAnimP < 1 && (opts.casualtyCount || 0) > 0) {
        const cp = opts.casualtyAnimP, dropX = Math.round(x + sDir * ((stackLayers + 1) * spreadX + 3 + cp * 10)), dropY = Math.round(y - 2 + cp * cp * 14);
        const dLv = Math.max(1, Math.round((1 - cp) * 14));
        K.fillBayer(vCtx, dropX, dropY, tw - 2, th - 2, dLv, mat.body);
        K.fillBayer(vCtx, dropX + 1, dropY + 1, tw - 4, 2, dLv, tone.mid);
      }
      if (!hitFlash) {
        for (let l = stackLayers; l >= 1; l--) {
          const jx = isOrdered ? 0 : (((unit.seed + l * 17) % 3) - 1), jy = isOrdered ? 0 : (l % 2 === 0 ? 2 : -1);
          const ox = x + sDir * (l * spreadX + 1) + jx, oy = y - l * spreadY + jy + (isCollapsed && l >= 2 ? 2 : 0);
          vCtx.fillStyle = outCol; vCtx.fillRect(ox - 1, oy - 1, tw + 2, th + 2);
          vCtx.fillStyle = mat.shade; vCtx.fillRect(ox, oy, tw, th);
          vCtx.fillStyle = mat.body; vCtx.fillRect(ox + 1, oy + 1, tw - 2, Math.max(2, th - 3));
          vCtx.fillStyle = isOrdered ? (isFoe ? tone.mid : mat.trimHi) : mat.bevel;
          vCtx.fillRect(ox, oy, tw, 1); vCtx.fillRect(isFoe ? (ox + tw - 1) : ox, oy, 1, th);
        }
        if (isOrdered && !isCollapsed) {
          const fx = isFoe ? (x + tw + 1) : (x - 4), fy = y - 8;
          vCtx.fillStyle = outCol; vCtx.fillRect(fx, fy, 2, 10); vCtx.fillStyle = mat.trimHi; vCtx.fillRect(fx, fy + 1, 1, 8);
          vCtx.fillStyle = tone.mid; vCtx.fillRect(isFoe ? fx - 5 : fx + 2, fy + 1, 5, 4);
          vCtx.fillStyle = tone.hi; vCtx.fillRect(isFoe ? fx - 4 : fx + 2, fy + 1, 4, 1);
        }
      }
    }

    // 立牌立体侧厚度与厚重底座（胡桃木/象牙石/暗曜石工艺材质）
    const sideX = isFoe ? (x + tw) : (x - sideThick);
    vCtx.fillStyle = outCol; vCtx.fillRect(Math.min(x, sideX) - 1, y - 1, tw + sideThick + 2, th + baseThick + 2);
    if (!hitFlash) {
      vCtx.fillStyle = mat.shade; vCtx.fillRect(sideX, y + 1, sideThick, th + baseThick - 1);
      vCtx.fillStyle = mat.body; vCtx.fillRect(sideX + (isFoe ? 0 : 1), y + 2, Math.max(1, sideThick - 1), th - 2);
      vCtx.fillStyle = mat.bevel; vCtx.fillRect(sideX, y + 1, sideThick, 1);
    }
    const baseY = y + th;
    vCtx.fillStyle = hitFlash ? flashCol : mat.shade; vCtx.fillRect(x, baseY, tw, baseThick);
    if (!hitFlash) {
      vCtx.fillStyle = mat.bevel; vCtx.fillRect(x, baseY, tw, 1);
      if (baseThick >= 3) {
        vCtx.fillStyle = mat.body; vCtx.fillRect(x + 1, baseY + 1, tw - 2, baseThick - 2);
        for (let bx = 2; bx < tw - 2; bx += 4) {
          vCtx.fillStyle = mat.trim; vCtx.fillRect(x + bx, baseY + 1, 2, 1);
        }
      }
    }

    // 牌面主体与受光金属/雕花镶边
    const hiEdge = hitFlash ? flashCol : (isActive ? tone.hi : mat.trimHi);
    const midEdge = hitFlash ? flashCol : (isActive ? tone.mid : mat.trim);
    vCtx.fillStyle = hitFlash ? flashCol : mat.body; vCtx.fillRect(x, y, tw, th);
    if (!hitFlash) {
      // 柔和顶光→底暗层次，告别生硬黑灰斜线网格
      vCtx.fillStyle = mat.bevel; vCtx.fillRect(x + 1, y + 1, tw - 2, 2);
      vCtx.fillStyle = mat.shade; vCtx.fillRect(x + 1, y + th - 4, tw - 2, 3);
      vCtx.fillStyle = mat.shade; vCtx.fillRect(isFoe ? x + 1 : x + tw - 2, y + 2, 1, th - 4);
      if (f.chamfer === 1) {
        vCtx.fillStyle = outCol; vCtx.fillRect(x, y, 2, 2); vCtx.fillRect(x + tw - 2, y, 2, 2);
        vCtx.fillStyle = hiEdge; vCtx.fillRect(x + 2, y, tw - 4, 1); vCtx.fillRect(x, y + 2, 1, th - 2);
        vCtx.fillStyle = midEdge; vCtx.fillRect(x + 2, y + 1, tw - 4, 1); vCtx.fillRect(x + tw - 1, y + 2, 1, th - 2); vCtx.fillRect(x, y + th - 1, tw, 1);
      } else if (f.chamfer === 2) {
        vCtx.fillStyle = outCol; vCtx.fillRect(x + 5, y - 2, tw - 10, 2);
        vCtx.fillStyle = hiEdge; vCtx.fillRect(x + 6, y - 1, tw - 12, 1);
        vCtx.fillStyle = hiEdge; vCtx.fillRect(x, y, tw, 1); vCtx.fillRect(x, y, 1, th);
        vCtx.fillStyle = midEdge; vCtx.fillRect(x + 1, y + 1, tw - 2, 1); vCtx.fillRect(x + tw - 1, y, 1, th); vCtx.fillRect(x, y + th - 1, tw, 1);
      } else if (f.chamfer === 3) {
        vCtx.fillStyle = hiEdge; vCtx.fillRect(x, y, tw, 1); vCtx.fillRect(x, y, 1, th - 3);
        vCtx.fillStyle = midEdge; vCtx.fillRect(x + tw - 1, y, 1, th - 3); vCtx.fillRect(x + 2, y + th - 1, tw - 4, 1);
        vCtx.fillStyle = outCol; vCtx.fillRect(x, y + th - 2, 2, 2); vCtx.fillRect(x + tw - 2, y + th - 2, 2, 2);
      } else if (f.chamfer === 4) {
        vCtx.fillStyle = hiEdge; vCtx.fillRect(x + 3, y, tw - 6, 1); vCtx.fillRect(x, y + 3, 1, th - 6);
        vCtx.fillStyle = midEdge; vCtx.fillRect(x + tw - 1, y + 3, 1, th - 6); vCtx.fillRect(x + 3, y + th - 1, tw - 6, 1);
        for (let sy = y + 7; sy < y + 22; sy += 4) { vCtx.fillStyle = outCol; vCtx.fillRect(x + 1, sy, 2, 1); vCtx.fillRect(x + tw - 3, sy, 2, 1); }
      } else {
        vCtx.fillStyle = hiEdge; vCtx.fillRect(x, y, tw, 1); vCtx.fillRect(x, y, 1, th);
        vCtx.fillStyle = midEdge; vCtx.fillRect(x + 1, y + 1, tw - 2, 1); vCtx.fillRect(x + tw - 1, y, 1, th); vCtx.fillRect(x, y + th - 1, tw, 1);
      }
      // 四角工艺铆钉（亮芯 + 深窝）
      vCtx.fillStyle = outCol; vCtx.fillRect(x + 1, y + 1, 2, 2); vCtx.fillRect(x + tw - 3, y + 1, 2, 2);
      vCtx.fillStyle = hiEdge; vCtx.fillRect(x + 1, y + 1, 1, 1); vCtx.fillRect(x + tw - 3, y + 1, 1, 1);
      if (f.crown === 2) {
        vCtx.fillStyle = outCol; vCtx.fillRect(x + 7, y - 4, tw - 14, 4);
        vCtx.fillStyle = mat.trim; vCtx.fillRect(x + 8, y - 2, tw - 16, 2);
        vCtx.fillStyle = tone.hi; vCtx.fillRect(Math.round(cx) - 1, y - 4, 2, 3);
        vCtx.fillStyle = pal.K3; vCtx.fillRect(Math.round(cx) - 1, y - 4, 1, 1);
      }
    }

    // 立体暗绒牌槽凹框（衬托全彩 20×20 头像或破框 CQ 角色跳出）
    if (!hitFlash) {
      vCtx.fillStyle = outCol; vCtx.fillRect(slotX, slotY, slotW, slotH);
      vCtx.fillStyle = mat.slot; vCtx.fillRect(slotX + 1, slotY + 1, slotW - 2, slotH - 2);
      // 内凹顶影 + 内凹底沿柔光，拉出微缩槽深
      vCtx.fillStyle = outCol; vCtx.fillRect(slotX + 1, slotY + 1, slotW - 2, 1);
      vCtx.fillStyle = mat.bevel; vCtx.fillRect(slotX + 1, slotY + slotH - 1, slotW - 1, 1);
    }
    const _bkLive = lookupSpriteBankEntry(unit.name, opts.scopeId);
    if (_bkLive && Array.isArray(opts.bankOverlays)) {
      opts.bankOverlays.push({ entry: _bkLive, slotX: slotX + 1, slotY: slotY + 1 + (unit.archetype === 'slime' ? 0 : breath), isFoe, hitFlash, downed: false, breath, isActive, strikeKick: opts.strikeKick || 0, tone });
    } else {
      K.drawPortrait20(vCtx, unit.portrait, slotX + 1, slotY + 1 + (unit.archetype === 'slime' ? 0 : breath), isFoe, pal, tone, { ditherLv: 16, hitFlash, glintPulse: opts.glintPulse, breath, isFoe }, unit.archetype);
    }

    if (!hitFlash && typeof opts.healSweepP === 'number' && opts.healSweepP >= 0 && opts.healSweepP <= 1) {
      const sweepTone = opts.healTone || pal.GREEN;
      const sy = Math.round(K.lerp(slotY + slotH - 4, slotY + 1, K.easeOutCubic(opts.healSweepP)));
      vCtx.fillStyle = outCol; vCtx.fillRect(slotX + 1, sy + 4, slotW - 2, 1);
      vCtx.fillStyle = sweepTone.mid; vCtx.fillRect(slotX + 1, sy + 2, slotW - 2, 2);
      vCtx.fillStyle = sweepTone.hi; vCtx.fillRect(slotX + 1, sy + 1, slotW - 2, 1);
      vCtx.fillStyle = pal.K3; vCtx.fillRect(slotX + 1, sy, slotW - 2, 1);
    }

    // 底部全彩立体血条/护盾/载具槽
    const beamY = slotY + slotH + 1;
    if (!hitFlash && beamY + 6 < y + th) {
      vCtx.fillStyle = outCol; vCtx.fillRect(x + 2, beamY, tw - 4, 2);
      vCtx.fillStyle = mat.trim; vCtx.fillRect(x + 3, beamY, tw - 6, 1);
      const barX = x + 3, barY = beamY + 3, barW = tw - 6, barH = 4;
      vCtx.fillStyle = outCol; vCtx.fillRect(barX, barY, barW, barH);
      const segs = isColossal ? 7 : (isCompact ? 5 : 6), lit = Math.ceil(hpPct * segs);
      const hpHi = isFoe ? pal.RED.hi : (hpPct <= 0.35 ? pal.RED.hi : (hpPct <= 0.65 ? pal.GOLD.hi : pal.GREEN.hi));
      const hpMid = isFoe ? pal.RED.mid : (hpPct <= 0.35 ? pal.RED.mid : (hpPct <= 0.65 ? pal.GOLD.mid : pal.GREEN.mid));
      for (let s = 0; s < segs; s++) {
        const sx0 = barX + 1 + s * 4;
        if (sx0 + 3 <= barX + barW) {
          vCtx.fillStyle = s < lit ? hpHi : mat.shade; vCtx.fillRect(sx0, barY + 1, 3, 1);
          vCtx.fillStyle = s < lit ? hpMid : mat.shade; vCtx.fillRect(sx0, barY + 2, 3, 2);
        }
      }
      if (curShield > 0) { const shLit = Math.min(segs, Math.ceil(curShield / 5)); for (let s = 0; s < shLit; s++) { vCtx.fillStyle = pal.CYAN.hi; vCtx.fillRect(barX + 1 + s * 4, barY, 3, 1); } }
      if (curVehicle > 0) { const vhLit = Math.min(segs, Math.ceil(curVehicle / 6)); for (let s = 0; s < vhLit; s++) { vCtx.fillStyle = pal.GOLD.hi; vCtx.fillRect(barX + 1 + s * 4, barY + 2, 3, 1); } }
      if (curHp > 0 && hpPct <= 0.55) { K.drawJaggedLine(vCtx, x + 3, y + 4, x + 16, y + 19, 4, 2, unit.seed ^ 0x311, outCol, 1); K.drawJaggedLine(vCtx, x + 4, y + 4, x + 17, y + 19, 4, 2, unit.seed ^ 0x311, mat.trimHi, 1); }
      if (curHp > 0) {
        const stList = Array.isArray(unit.statuses) ? unit.statuses : [];
        const dotSt = stList.find(s => s.kind === 'dot');
        const ccSt = stList.find(s => s.kind === 'cc');
        const buffSt = stList.find(s => s.kind === 'buff');
        const pulse = Math.floor((opts.tSec || 0) * 5) % 2;
        if (dotSt) {
          const dTone = K.getTone(pal, dotSt.toneKey || 'RED');
          for (let k = 0; k < 2; k++) {
            const phase = ((opts.tSec || 0) * 1.8 + k * 0.5 + (unit.seed & 7) * 0.1) % 1;
            const px = x + (k === 0 ? 4 : tw - 6), py = Math.round(y + th - 10 - phase * 18);
            vCtx.fillStyle = outCol; vCtx.fillRect(px - 1, py - 1, 3, 3);
            vCtx.fillStyle = phase < 0.45 ? dTone.hi : dTone.mid; vCtx.fillRect(px, py, 1, 1);
          }
        }
        if (ccSt) {
          const cTone = K.getTone(pal, ccSt.toneKey || 'GOLD');
          const cx0 = Math.round(cx), cy0 = y - 5 + pulse;
          vCtx.fillStyle = outCol; vCtx.fillRect(cx0 - 4, cy0 - 1, 9, 3); vCtx.fillRect(cx0 - 1, cy0 - 3, 3, 7);
          vCtx.fillStyle = cTone.hi; vCtx.fillRect(cx0 - 3, cy0, 7, 1); vCtx.fillRect(cx0, cy0 - 2, 1, 5);
          vCtx.fillStyle = pal.K3; vCtx.fillRect(cx0, cy0, 1, 1);
        } else if (unit.hasDebuff) {
          const dx0 = x + tw - 6, dy0 = y + 2 + pulse;
          vCtx.fillStyle = outCol; vCtx.fillRect(dx0 - 1, dy0 - 1, 7, 5);
          vCtx.fillStyle = pal.VIOLET.hi; vCtx.fillRect(dx0, dy0, 5, 1); vCtx.fillRect(dx0 + 1, dy0 + 1, 3, 1); vCtx.fillRect(dx0 + 2, dy0 + 2, 1, 1);
        }
        if (buffSt && !unit.baselineLow) {
          const bx0 = x + 1, by0 = y + 2 - pulse;
          vCtx.fillStyle = outCol; vCtx.fillRect(bx0 - 1, by0 - 1, 7, 5);
          vCtx.fillStyle = pal.GOLD.hi; vCtx.fillRect(bx0 + 2, by0, 1, 1); vCtx.fillRect(bx0 + 1, by0 + 1, 3, 1); vCtx.fillRect(bx0, by0 + 2, 5, 1);
        }
      }
      if (curHp > 0 && (unit.baselineLow || hpPct <= 0.30)) {
        const blink = Math.floor((opts.tSec || 0) * 6) % 2 === 0;
        vCtx.fillStyle = outCol; vCtx.fillRect(x - 1, y - 1, 6, 7);
        vCtx.fillStyle = blink ? pal.RED.hi : pal.RED.dark; vCtx.fillRect(x, y, 4, 5);
        vCtx.fillStyle = pal.K3; vCtx.fillRect(x + 1, y + 1, 2, 2); vCtx.fillRect(x + 1, y + 4, 2, 1);
      }
    }
  }

  function drawGroundScars(vCtx, data, rawIdx, beatT, allyPos, foePos, pal) {
    const evs = data.timeline.events;
    for (let i = Math.max(0, rawIdx - 1); i <= Math.min(evs.length - 1, rawIdx); i++) {
      const b = evs[i];
      if (b.isSelf || b.isAssist || b.isDotTick || b.outcome === 'miss' || b.outcome === 'fumble' || b.fullAbsorb || !b.intensity.scar) continue;
      const hc = b.recipe.cadence.hitCut;
      if (i === rawIdx && beatT < hc) continue;
      const ageBeats = (rawIdx - i) + (i === rawIdx ? (beatT - hc) : beatT); if (ageBeats > 1.7) continue;
      const dither = Math.round(K.clamp(1 - ageBeats / 1.7, 0.15, 1) * 12), posList = b.targetSide === 'foe' ? foePos : allyPos;
      for (const ti of b.targetIdxs) { const p = posList[ti]; if (p) K.fillBayer(vCtx, p.x - 12, p.y - 2, 24, 4, dither, pal.K0); }
    }
  }

  function drawFieldHazards(vCtx, hazards, allyPos, foePos, tSec, pal, layer = 'back') {
    if (!hazards || !hazards.length) return;
    for (const hz of hazards) {
      const list = hz.targetSide === 'ally' ? allyPos : foePos, pos = list[hz.targetIdx] || list[0];
      if (!pos) continue;
      const cx = pos.x, gy = pos.y, ph = tSec * 4.5 + hz.bornBeat * 2.1;
      if (hz.kind === 'smoke' && layer === 'front') {
        for (let k = -1; k <= 1; k++) K.drawDitheredCloud(vCtx, cx + Math.round(k * 9 + Math.sin(ph + k) * 2.5), gy - 10 - Math.abs(k) * 3, 9 + (k === 0 ? 3 : 0), 0.72, pal.K2, pal.K1);
      } else if (hz.kind === 'fire_zone' && layer === 'back') {
        K.fillBayer(vCtx, cx - 18, gy - 2, 36, 4, 10, pal.RED.dark);
        for (let k = -2; k <= 2; k++) { const fx = cx + k * 7, fh = 4 + Math.floor((Math.sin(ph * 2.2 + k * 1.9) + 1) * 3.5); vCtx.fillStyle = pal.RED.mid; vCtx.fillRect(fx - 1, gy - fh, 3, fh); vCtx.fillStyle = pal.GOLD.hi; vCtx.fillRect(fx, gy - fh + 1, 1, Math.max(1, fh - 2)); }
      } else if (hz.kind === 'toxic_zone' && layer === 'back') {
        K.fillBayer(vCtx, cx - 17, gy - 2, 34, 4, 11, pal.GREEN.dark);
      } else if (hz.kind === 'trap' && layer === 'back') {
        const tx = cx + (hz.targetSide === 'foe' ? -10 : 10), ty = gy - 1;
        vCtx.fillStyle = pal.K0; vCtx.fillRect(tx - 6, ty - 2, 12, 4); vCtx.fillStyle = pal.K2; vCtx.fillRect(tx - 5, ty - 1, 10, 2);
        vCtx.fillStyle = Math.floor(tSec * 5) % 2 === 0 ? pal.RED.hi : pal.RED.dark; vCtx.fillRect(tx - 1, ty - 2, 2, 2);
      }
    }
  }

  function evalBallisticDebris(vCtx, ox, oy, groundY, age, count, seed, pal, tone, cfg = {}) {
    if (age <= 0 || count <= 0) return;
    // 实心厚重碎块原则：严控数量（<=16），每枚碎块均有闭合 K0 墨边与亮面，绝不撒 1px 散沙
    const cap = Math.min(16, count), rng = K.makeRng(seed), dir = cfg.dir || 1, speed = cfg.speed || 74, g = cfg.gravity ?? 175;
    for (let i = 0; i < cap; i++) {
      const maxLife = 0.32 + rng() * 0.22; if (age > maxLife) continue;
      const prog = age / maxLife, ang = cfg.cone ? (dir > 0 ? 0 : Math.PI) + (rng() - 0.5) * 1.1 : rng() * Math.PI * 2;
      const spd = (0.32 + rng() * 0.82) * speed, dt = age * (1 - 0.28 * prog);
      const px = Math.round(ox + (rng() - 0.5) * 8 + (Math.cos(ang) * spd + (cfg.biasX || 0)) * dt);
      let pyRaw = oy + (rng() - 0.5) * 10 + (Math.sin(ang) * spd + (cfg.biasY ?? -22)) * dt + 0.5 * g * age * age;
      if (pyRaw > groundY) pyRaw = groundY - (pyRaw - groundY) * 0.35;
      const py = Math.round(pyRaw);
      const w = (prog < 0.62 && i % 2 === 0) ? 3 : 2, h = (prog < 0.62 && i % 3 === 0) ? 2 : 2;
      vCtx.fillStyle = pal.K0; vCtx.fillRect(px - 1, py - 1, w + 2, h + 2);
      vCtx.fillStyle = (i % 3 === 0) ? tone.mid : pal.K2; vCtx.fillRect(px, py, w, h);
      vCtx.fillStyle = (i % 2 === 0) ? pal.K3 : tone.hi; vCtx.fillRect(px, py, Math.max(1, w - 1), 1);
    }
  }

  function evalConvergeMotes(vCtx, cx, cy, prog, count, seed, pal, tone, radius = 16) {
    if (prog <= 0 || prog >= 1) return;
    // 实心双星聚能徽块（取代 10 颗 1px 散沙）
    const p = K.easeInQuad(prog), r = Math.round(radius * (1 - p));
    for (let i = 0; i < 2; i++) {
      const ang = prog * Math.PI * 2.2 + i * Math.PI;
      const px = Math.round(cx + Math.cos(ang) * r), py = Math.round(cy + Math.sin(ang) * r * 0.72);
      vCtx.fillStyle = pal.K0; vCtx.fillRect(px - 2, py - 2, 5, 5);
      vCtx.fillStyle = tone.hi; vCtx.fillRect(px - 1, py - 1, 3, 3);
      vCtx.fillStyle = pal.K3; vCtx.fillRect(px, py, 1, 1);
    }
  }

  function resolveElemRamp(mat, pal, fallbackTone) {
    const ramps = (pal && pal.ELEM_RAMPS) || {};
    const cm = WA.getCustomMaterial(mat);
    if (cm) {
      const ct = K.getTone(pal, cm.toneKey);
      return { core: pal.K3, hi: ct.hi, mid: ct.mid, dark: ct.dark, outline: ct.outline || (pal.OUTLINE && pal.OUTLINE.ink) || pal.K0 };
    }
    if (mat === 'thermal_smoke' || mat === 'thermal_flame') return ramps.fire || { core: pal.K3, ...pal.RED };
    if (mat === 'cryo_shard') return ramps.ice || { core: pal.K3, ...pal.CYAN };
    if (mat === 'voltaic_arc') return ramps.lightning || { core: pal.K3, ...pal.CYAN };
    if (mat === 'caustic_mist') return ramps.poison || { core: pal.K3, ...pal.GREEN };
    if (mat === 'holy_light') return ramps.holy || { core: pal.K3, ...pal.GOLD };
    if (mat === 'shadow_void') return ramps.void || { core: pal.K3, ...pal.VIOLET };
    if (mat === 'steel' || mat === 'kinetic_shock') return ramps.steel || { core: pal.K3, ...(fallbackTone || pal.GOLD) };
    const fb = fallbackTone || pal.GOLD;
    return { core: pal.K3, hi: fb.hi, mid: fb.mid, dark: fb.dark, outline: fb.outline || (pal.OUTLINE && pal.OUTLINE.ink) || pal.K0 };
  }

  function resolveMaterialTone(mat, pal, fallbackTone) {
    return resolveElemRamp(mat, pal, fallbackTone);
  }

  // 轴 1：前摇
  function renderWindup(vCtx, vw, kind, windP, beat, fx, pal, tone, sc) {
    if (windP <= 0.03 || windP >= 1) return;
    const anchorX = beat.isSelf ? fx.fromX : fx.targetX, anchorY = beat.isSelf ? fx.fromY : fx.targetY, atkMidY = fx.fromY - 22, tgtMidY = anchorY - 22;
    if (kind === 'converge') {
      // CQ 六芒聚能晶环：放慢旋速 + 6 枚实心菱形晶粒向中心实心核收束
      const r = Math.round(K.lerp(22, 5, K.easeOutCubic(windP)) * sc);
      const ang0 = windP * Math.PI * 0.85;
      for (let k = 0; k < 6; k++) {
        const a = ang0 + k * (Math.PI / 3);
        const ox = Math.round(fx.fromX + Math.cos(a) * r), oy = Math.round(atkMidY + Math.sin(a) * r * 0.78);
        vCtx.fillStyle = pal.K0; vCtx.fillRect(ox - 2, oy - 1, 5, 3); vCtx.fillRect(ox - 1, oy - 2, 3, 5);
        vCtx.fillStyle = k % 2 === 0 ? tone.hi : tone.mid; vCtx.fillRect(ox - 1, oy - 1, 3, 3);
        vCtx.fillStyle = pal.K3; vCtx.fillRect(ox, oy, 1, 1);
      }
      K.drawSolidDiamond(vCtx, fx.fromX, atkMidY, Math.max(1, Math.round(1 + windP * 3.2)), pal, tone.hi, tone.mid, pal.K3);
    }
    else if (kind === 'sky_rift') {
      const tearW = Math.round((9 + windP * 20) * sc);
      K.fillBayer(vCtx, anchorX - tearW, 0, tearW * 2, 6, Math.round(4 + windP * 9), tone.dark);
      K.drawJaggedLine(vCtx, anchorX - tearW, 2, anchorX + tearW, 2, 6, 2, beat.beatSeed + Math.floor(windP * 16), tone.hi, 1);
      // CQ 地面落点预告菱形信标
      const br = Math.round(K.lerp(14, 6, K.easeOutCubic(windP)));
      vCtx.fillStyle = pal.K0; vCtx.fillRect(anchorX - br - 1, anchorY - 3, br * 2 + 3, 3);
      vCtx.fillStyle = windP > 0.65 ? pal.K3 : tone.hi;
      vCtx.fillRect(anchorX - br, anchorY - 2, 4, 1); vCtx.fillRect(anchorX + br - 3, anchorY - 2, 4, 1);
      vCtx.fillStyle = tone.mid; vCtx.fillRect(anchorX - 1, anchorY - 3, 3, 3);
    } else if (kind === 'reticle_lock') {
      const r = Math.round(K.lerp(18, 8, K.easeOutCubic(windP))), col = windP > 0.72 ? pal.K3 : tone.hi;
      vCtx.fillStyle = pal.K0;
      vCtx.fillRect(anchorX - r - 1, tgtMidY - r - 1, 6, 3); vCtx.fillRect(anchorX - r - 1, tgtMidY - r - 1, 3, 6);
      vCtx.fillRect(anchorX + r - 4, tgtMidY - r - 1, 6, 3); vCtx.fillRect(anchorX + r - 1, tgtMidY - r - 1, 3, 6);
      vCtx.fillRect(anchorX - r - 1, tgtMidY + r - 1, 6, 3); vCtx.fillRect(anchorX - r - 1, tgtMidY + r - 4, 3, 6);
      vCtx.fillRect(anchorX + r - 4, tgtMidY + r - 1, 6, 3); vCtx.fillRect(anchorX + r - 1, tgtMidY + r - 4, 3, 6);
      vCtx.fillStyle = col;
      vCtx.fillRect(anchorX - r, tgtMidY - r, 4, 1); vCtx.fillRect(anchorX - r, tgtMidY - r, 1, 4);
      vCtx.fillRect(anchorX + r - 3, tgtMidY - r, 4, 1); vCtx.fillRect(anchorX + r, tgtMidY - r, 1, 4);
      vCtx.fillRect(anchorX - r, tgtMidY + r, 4, 1); vCtx.fillRect(anchorX - r, tgtMidY + r - 3, 1, 4);
      vCtx.fillRect(anchorX + r - 3, tgtMidY + r, 4, 1); vCtx.fillRect(anchorX + r, tgtMidY + r - 3, 1, 4);
    } else if (kind === 'stance_brace') {
      const dir = beat.side === 'ally' ? 1 : -1;
      const bw = Math.round(K.lerp(16, 11, K.easeOutCubic(windP)));
      // 沉身蓄架：脚下实心 K0 描边压迫踏座 + 逐渐蓄力缩小的薄侧菱形环（◇）
      vCtx.fillStyle = pal.K0; vCtx.fillRect(fx.fromX - bw - 1, fx.fromY - 3, bw * 2 + 3, 4);
      vCtx.fillStyle = tone.dark; vCtx.fillRect(fx.fromX - bw, fx.fromY - 2, bw * 2 + 1, 2);
      vCtx.fillStyle = windP > 0.65 ? pal.K3 : tone.hi; vCtx.fillRect(fx.fromX - bw + 2, fx.fromY - 2, Math.max(2, bw * 2 - 3), 1);
      // 逐渐收束的薄侧菱形环（高窄侧视透视，K0 描边 + 亮色单像素环）
      const gx = Math.round(fx.fromX + dir * 11), gy = atkMidY - 1;
      const shrink = K.easeOutCubic(windP);
      const rx = Math.max(2, Math.round(K.lerp(9, 2, shrink)));
      const ry = Math.max(3, Math.round(K.lerp(15, 3, shrink)));
      const pts = [[gx, gy - ry], [gx + rx, gy], [gx, gy + ry], [gx - rx, gy]];
      for (let i = 0; i < 4; i++) {
        const a = pts[i], b = pts[(i + 1) % 4];
        K.drawCenteredPxLine(vCtx, a[0], a[1], b[0], b[1], pal.K0, 3);
      }
      const ringCol = windP > 0.72 ? pal.K3 : tone.hi;
      for (let i = 0; i < 4; i++) {
        const a = pts[i], b = pts[(i + 1) % 4];
        K.drawPxLine(vCtx, a[0], a[1], b[0], b[1], i < 2 ? ringCol : tone.mid, 1);
      }
      if (windP > 0.76) K.drawPixelSpark(vCtx, gx, gy, 3, pal.K3, pal.K0);
    } else if (kind === 'pulse_charge') {
      // 弦力/魔压：紧贴人物卡后侧竖立的木刻刻度蓄力导柱（自下而上顺滑充能，窄屏自动内收/夹紧防切边）
      const dir = beat.side === 'ally' ? 1 : -1;
      const rawBx = Math.round(fx.fromX - dir * 19);
      const bx = (rawBx < 6 || rawBx > vw - 6) ? K.clamp(Math.round(fx.fromX + dir * 17), 6, vw - 6) : rawBx;
      const botY = Math.round(fx.fromY - 7), barH = 24;
      const topY = botY - barH;
      const fillH = Math.max(2, Math.round(barH * K.easeOutCubic(windP)));
      const isFull = windP > 0.78;
      // 细长木刻铁框（5×26）+ 上下尖角端饰
      vCtx.fillStyle = pal.K0;
      vCtx.fillRect(bx - 3, topY - 2, 7, barH + 4);
      vCtx.fillRect(bx - 1, topY - 3, 3, barH + 6);
      vCtx.fillStyle = pal.K1; vCtx.fillRect(bx - 2, topY - 1, 5, barH + 2);
      vCtx.fillStyle = pal.K0; vCtx.fillRect(bx - 1, topY, 3, barH);
      // 自下而上实心充能液柱（dark -> mid -> hi -> 顶部 K3 液面高光）
      vCtx.fillStyle = tone.dark; vCtx.fillRect(bx - 1, botY - fillH, 3, fillH);
      vCtx.fillStyle = isFull ? tone.hi : tone.mid; vCtx.fillRect(bx - 1, botY - fillH, 2, fillH);
      vCtx.fillStyle = pal.K3; vCtx.fillRect(bx - 1, botY - fillH, 3, 2);
      // 3 道微刻槽线（区隔三阶蓄压，非电池格）
      for (const frac of [0.33, 0.66]) {
        const ty = Math.round(botY - barH * frac);
        vCtx.fillStyle = pal.K0; vCtx.fillRect(bx - 2, ty, 5, 1);
      }
      if (isFull) K.drawPixelSpark(vCtx, bx, topY - 2, 3, pal.K3, pal.K0);
    } else if (kind === 'aura_ring') {
      // CQ 贴地纹章法阵踏盘（纯平透视实心双环 + 四向旋转实心菱钉，彻底删除怪异竖柱）
      const icx = Math.round(fx.fromX), icy = Math.round(fx.fromY - 1);
      const rx = Math.round(K.lerp(20, 16, K.easeOutCubic(windP))), ry = 4;
      const steps = 28;
      for (let i = 0; i < steps; i++) {
        const ang = (i / steps) * Math.PI * 2;
        const px = Math.round(icx + Math.cos(ang) * rx), py = Math.round(icy + Math.sin(ang) * ry);
        vCtx.fillStyle = pal.K0; vCtx.fillRect(px - 1, py - 1, 3, 3);
      }
      for (let i = 0; i < steps; i++) {
        const ang = (i / steps) * Math.PI * 2;
        const px = Math.round(icx + Math.cos(ang) * rx), py = Math.round(icy + Math.sin(ang) * ry);
        const isFront = Math.sin(ang) > 0;
        vCtx.fillStyle = isFront ? (windP > 0.65 ? pal.K3 : tone.hi) : tone.mid;
        vCtx.fillRect(px, py, isFront ? 2 : 1, 1);
      }
      // 四枚贴地旋转实心菱钉（N/S/E/W）
      const rot = windP * Math.PI * 0.75;
      for (let k = 0; k < 4; k++) {
        const a = rot + k * (Math.PI * 0.5);
        const dx = Math.round(icx + Math.cos(a) * rx), dy = Math.round(icy + Math.sin(a) * ry);
        vCtx.fillStyle = pal.K0; vCtx.fillRect(dx - 2, dy - 1, 5, 3);
        vCtx.fillStyle = k % 2 === 0 ? pal.K3 : tone.hi; vCtx.fillRect(dx - 1, dy, 3, 1);
      }
    }
    // 前摇蓄势期同步具象化远程武器（拉弓 / 架弩 / 举枪 / 举杖）
    const dir = fx.targetX >= fx.fromX ? 1 : -1;
    const tr = beat.recipe?.trajectory;
    const wvId = beat.recipe?.weaponVariant || beat.weaponVariant || '';
    if (tr === 'arrow_shot' || tr === 'arrow_volley') {
      K.drawWith1pxRim(vCtx, pal.K3, (wCtx) => V.drawMaterializedBow(wCtx, fx.fromX, fx.fromY - 20, dir, windP, 0, pal, tone, wvId));
    } else if (tr === 'crossbow_bolt') {
      K.drawWith1pxRim(vCtx, pal.K3, (wCtx) => V.drawMaterializedCrossbow(wCtx, fx.fromX, fx.fromY - 19, dir, true, 0, pal, tone, wvId));
    } else if (tr === 'ballistic_scatter') {
      K.drawWith1pxRim(vCtx, pal.K3, (wCtx) => V.drawMaterializedFirearm(wCtx, fx.fromX, fx.fromY - 18, dir, 0, pal, tone, wvId));
    } else if (tr === 'arcane_bolt' || tr === 'multi_beam') {
      K.drawWith1pxRim(vCtx, tone.hi, (wCtx) => V.drawMaterializedStaff(wCtx, fx.fromX, fx.fromY - 18, dir, windP, pal, tone, wvId));
    }
  }

  // 轴 2 × 轴 3 × 轴 6：标志武器空间轨迹 × 材质着色 × 全局姿态
  function renderTrajectoryWithMaterial(vCtx, vw, traj, mat, actP, preP, beat, fx, pal, tone, sc, isHeavy, isMiss, vfxOverlays) {
    const baseDir = fx.targetX >= fx.fromX ? 1 : -1;
    const mod = beat.recipe.modifier || 'std';
    const isLowSweep = mod === 'low_sweep', isHighDrop = mod === 'high_drop';
    const atkMidY = fx.fromY - (isHighDrop ? 31 : (isLowSweep ? 9 : 18));
    const tgtMidY = fx.targetY - (isHighDrop ? 24 : (isLowSweep ? 10 : 20));
    const mTone = resolveMaterialTone(mat, pal, tone);

    // 支援/护盾/控场（支持批次 3 全部 15 个功能变体，全部落在受术立牌自身，零连线）
    if (traj === 'wrap_shield') {
      if (actP >= 0) V.drawWrapShield(vCtx, beat.recipe.shieldStyle, fx.targetX, fx.targetY, beat.targetSide === 'ally' ? 1 : -1, actP, actP, pal, pal.CYAN, { variantId: beat.recipe?.weaponVariant || beat.weaponVariant || '' });
      return;
    }
    if (traj === 'support_beam') {
      if (actP >= 0) {
        const hVar = beat.recipe?.weaponVariant || beat.weaponVariant || (mat === 'holy_light' ? 'holy_cross' : 'heal_pack');
        const hTone = (mat === 'holy_light' || hVar.startsWith('holy_')) ? pal.GOLD : pal.GREEN;
        const icx = Math.round(fx.targetX), gy = Math.round(fx.targetY - 2);
        const rise = K.easeOutCubic(actP);
        const fade = actP > 0.78 ? (1 - (actP - 0.78) / 0.22) : 1;
        // 1) 脚下实心 K0 描边祝福光环
        const rx = Math.round(K.lerp(11, 20, rise)), ry = 4;
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * Math.PI * 2;
          const px = Math.round(icx + Math.cos(a) * rx), py = Math.round(gy + Math.sin(a) * ry);
          vCtx.fillStyle = pal.K0; vCtx.fillRect(px - 1, py - 1, 3, 3);
        }
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * Math.PI * 2;
          const px = Math.round(icx + Math.cos(a) * rx), py = Math.round(gy + Math.sin(a) * ry);
          vCtx.fillStyle = Math.sin(a) > 0 ? (actP < 0.45 ? pal.K3 : hTone.hi) : hTone.mid;
          vCtx.fillRect(px, py, 2, 1);
        }
        if (fade > 0.15) {
          const cy = Math.round(fx.targetY - 17 - rise * 14);
          if (hVar === 'heal_potion') {
            // 急救药剂瓶：升腾实心玻璃药瓶 + 翡翠/红药液 + 伴升菱晶
            vCtx.fillStyle = pal.K0;
            vCtx.fillRect(icx - 4, cy - 2, 9, 8); vCtx.fillRect(icx - 3, cy - 3, 7, 10);
            vCtx.fillRect(icx - 2, cy - 7, 5, 5);
            vCtx.fillStyle = pal.GREEN.dark; vCtx.fillRect(icx - 3, cy - 1, 7, 6);
            vCtx.fillStyle = pal.GREEN.mid; vCtx.fillRect(icx - 2, cy, 5, 5);
            vCtx.fillStyle = pal.GREEN.hi; vCtx.fillRect(icx - 2, cy - 1, 2, 4);
            vCtx.fillStyle = pal.GOLD.mid; vCtx.fillRect(icx - 1, cy - 6, 3, 2);
            vCtx.fillStyle = pal.K3; vCtx.fillRect(icx - 2, cy - 2, 1, 2);
          } else if (hVar === 'heal_syringe') {
            // 肾上腺注射器：斜向精密金属针管 + 推杆 + 发光药液芯
            K.drawCenteredPxLine(vCtx, icx - 6, cy + 5, icx + 5, cy - 6, pal.K0, 5);
            K.drawCenteredPxLine(vCtx, icx - 5, cy + 4, icx + 3, cy - 4, pal.K2, 3);
            K.drawCenteredPxLine(vCtx, icx - 3, cy + 2, icx + 2, cy - 3, pal.GREEN.hi, 2);
            K.drawCenteredPxLine(vCtx, icx + 4, cy - 5, icx + 8, cy - 9, pal.K3, 1);
            vCtx.fillStyle = pal.K0; vCtx.fillRect(icx - 9, cy + 5, 5, 4);
            vCtx.fillStyle = pal.K3; vCtx.fillRect(icx - 8, cy + 6, 3, 2);
          } else if (hVar === 'holy_chalice') {
            // 圣水洗礼杯：悬浮鎏金圣杯 + 倾洒神圣光滴
            const chY = Math.round(fx.targetY - 28 - rise * 6);
            vCtx.fillStyle = pal.K0;
            vCtx.fillRect(icx - 5, chY - 4, 11, 6); vCtx.fillRect(icx - 2, chY + 2, 5, 4); vCtx.fillRect(icx - 4, chY + 5, 9, 3);
            vCtx.fillStyle = pal.GOLD.mid;
            vCtx.fillRect(icx - 4, chY - 3, 9, 4); vCtx.fillRect(icx - 1, chY + 1, 3, 5); vCtx.fillRect(icx - 3, chY + 6, 7, 1);
            vCtx.fillStyle = pal.K3; vCtx.fillRect(icx - 3, chY - 3, 7, 1);
            for (const [ox, dy0] of [[-4, 9], [0, 12], [4, 10]]) {
              K.drawSolidDiamond(vCtx, icx + ox, chY + dy0 + Math.round(rise * 4), 1, pal, pal.K3, pal.GOLD.hi);
            }
          } else if (hVar === 'holy_hymn') {
            // 颂歌光环：双层升腾金色圣环 + 四向环绕菱星
            for (const [ryOff, rSpan] of [[0, 13], [-7, 9]]) {
              const hy = cy + ryOff;
              for (let i = 0; i < 16; i++) {
                const a = (i / 16) * Math.PI * 2;
                const px = Math.round(icx + Math.cos(a) * rSpan), py = Math.round(hy + Math.sin(a) * 3);
                vCtx.fillStyle = pal.K0; vCtx.fillRect(px - 1, py - 1, 3, 3);
                vCtx.fillStyle = Math.sin(a) > 0 ? pal.K3 : pal.GOLD.hi; vCtx.fillRect(px, py, 1, 1);
              }
            }
            for (const [ox, oy] of [[-12, -2], [12, -4], [0, -10]]) {
              K.drawSolidDiamond(vCtx, icx + ox, cy + oy, 2, pal, pal.GOLD.hi, pal.GOLD.mid, pal.K3);
            }
          } else {
            // 基准型 heal_pack / holy_cross：7×7 纹章治愈大十字
            vCtx.fillStyle = pal.K0;
            vCtx.fillRect(icx - 5, cy - 2, 11, 5); vCtx.fillRect(icx - 2, cy - 5, 5, 11);
            vCtx.fillStyle = hTone.dark;
            vCtx.fillRect(icx - 4, cy - 1, 9, 3); vCtx.fillRect(icx - 1, cy - 4, 3, 9);
            vCtx.fillStyle = hTone.mid;
            vCtx.fillRect(icx - 4, cy - 1, 8, 2); vCtx.fillRect(icx - 1, cy - 4, 2, 8);
            vCtx.fillStyle = hTone.hi;
            vCtx.fillRect(icx - 4, cy - 1, 8, 1); vCtx.fillRect(icx - 1, cy - 4, 1, 8);
            vCtx.fillStyle = pal.K3; vCtx.fillRect(icx - 1, cy - 1, 3, 3);
            for (const [ox, dy0] of [[-11, 4], [11, -2]]) {
              const sy = Math.round(cy + dy0 - rise * 6);
              K.drawSolidDiamond(vCtx, icx + ox, sy, 2, pal, hTone.hi, hTone.mid, pal.K3);
            }
          }
        }
      }
      return;
    }
    if (traj === 'status_seal') {
      if (actP >= 0) {
        const cVar = beat.recipe?.weaponVariant || beat.weaponVariant || 'rune_lock';
        const snapP = K.easeOutExpo(Math.min(1, actP * 2.6));
        const fade = actP > 0.78 ? (1 - (actP - 0.78) / 0.22) : 1;
        if (fade <= 0.12) return;
        const icx = Math.round(fx.targetX), icy = Math.round(fx.targetY - 21);
        if (cVar === 'rune_ice_cage') {
          // 极冰晶牢：左右双排斜刺巨型冰晶柱从两侧夹击合拢 + 顶部霜晶封顶
          const off = Math.round(K.lerp(18, 9, snapP));
          const h = Math.round(22 * snapP);
          V.drawFrostSpike(vCtx, icx - off, fx.targetY, h, 3, 4, pal, pal.CYAN);
          V.drawFrostSpike(vCtx, icx + off, fx.targetY, h, 3, -4, pal, pal.CYAN);
          if (snapP > 0.55) K.drawSolidDiamond(vCtx, icx, icy - 2, 4, pal, pal.CYAN.hi, pal.CYAN.mid, pal.K3);
        } else if (cVar === 'rune_vines') {
          // 荆棘藤蔓缚：三道墨绿波浪藤蔓缠绕立牌 + 猩红尖刺
          const halfW = Math.round(14 * snapP);
          for (const [byOff, ph] of [[-8, 0], [0, 2], [8, 4]]) {
            const by = icy + byOff;
            for (let dx = -halfW; dx <= halfW; dx += 2) {
              const wy = by + Math.round(Math.sin(dx * 0.45 + ph) * 1.5);
              vCtx.fillStyle = pal.K0; vCtx.fillRect(icx + dx - 1, wy - 2, 4, 5);
              vCtx.fillStyle = pal.GREEN.dark; vCtx.fillRect(icx + dx, wy - 1, 2, 3);
              vCtx.fillStyle = pal.GREEN.mid; vCtx.fillRect(icx + dx, wy - 1, 2, 1);
              if ((dx & 3) === 0) {
                vCtx.fillStyle = pal.RED.hi; vCtx.fillRect(icx + dx, wy - 2, 1, 1);
              }
            }
          }
          if (actP < 0.42) K.drawPixelSpark(vCtx, icx, icy, 3, pal.GREEN.hi, pal.K0);
        } else {
          // 基准型 rune_lock：八角铁锁扣
          const gap = Math.round(K.lerp(13, 0, snapP));
          const drawClampBand = (by, halfW) => {
            const lx0 = icx - halfW - gap, rx0 = icx + gap;
            for (const x0 of [lx0, rx0]) {
              vCtx.fillStyle = pal.K0; vCtx.fillRect(x0 - 1, by - 2, halfW + 2, 6);
              vCtx.fillStyle = mTone.dark; vCtx.fillRect(x0, by - 1, halfW, 4);
              vCtx.fillStyle = mTone.mid; vCtx.fillRect(x0, by - 1, halfW, 3);
              vCtx.fillStyle = mTone.hi; vCtx.fillRect(x0, by - 1, halfW, 1);
              vCtx.fillStyle = pal.K3; vCtx.fillRect(x0 + 2, by, 1, 1); vCtx.fillRect(x0 + halfW - 3, by, 1, 1);
            }
          };
          drawClampBand(icy - 7, 13);
          drawClampBand(icy + 6, 13);
          if (snapP > 0.48) {
            const lp = K.easeOutExpo((snapP - 0.48) / 0.52);
            const ly = Math.round(icy - (1 - lp) * 6);
            vCtx.fillStyle = pal.K0; vCtx.fillRect(icx - 4, ly - 8, 9, 4);
            vCtx.fillStyle = pal.K2; vCtx.fillRect(icx - 3, ly - 7, 7, 3);
            vCtx.fillStyle = pal.K0; vCtx.fillRect(icx - 1, ly - 6, 3, 2);
            vCtx.fillStyle = pal.K0;
            vCtx.fillRect(icx - 6, ly - 4, 13, 9); vCtx.fillRect(icx - 5, ly - 5, 11, 11);
            vCtx.fillStyle = mTone.dark;
            vCtx.fillRect(icx - 5, ly - 3, 11, 7); vCtx.fillRect(icx - 4, ly - 4, 9, 9);
            vCtx.fillStyle = mTone.mid; vCtx.fillRect(icx - 4, ly - 3, 9, 6);
            vCtx.fillStyle = mTone.hi; vCtx.fillRect(icx - 4, ly - 4, 9, 2);
            vCtx.fillStyle = pal.K3; vCtx.fillRect(icx - 3, ly - 4, 5, 1);
            vCtx.fillStyle = pal.K0; vCtx.fillRect(icx - 1, ly - 1, 3, 2); vCtx.fillRect(icx, ly + 1, 1, 2);
            if (actP < 0.42) K.drawPixelSpark(vCtx, icx, ly, 4, pal.K3, pal.K0);
          }
        }
      }
      return;
    }

    if (traj === 'arc_lob') {
      if (preP > 0 && preP < 1) V.drawArcLobProjectile(vCtx, fx.fromX, fx.fromY, fx.targetX, fx.targetY, baseDir, preP, pal, mTone, beat.recipe?.weaponVariant || beat.weaponVariant || '');
      if (actP >= 0) {
        if (mat === 'thermal_smoke') V.drawSmokeBlast(vCtx, fx.targetX, fx.targetY, Math.round(10 * sc), actP, beat.beatSeed, pal);
        else if (mat === 'thermal_flame') V.drawFlamePillar(vCtx, fx.targetX, fx.targetY, Math.round(32 * sc), Math.round(9 * sc), actP, beat.beatSeed, pal, mTone, pal.GOLD);
        else if (mat === 'caustic_mist') V.drawCqToxicSplash(vCtx, fx.targetX, fx.targetY, actP, sc * 1.05, beat.beatSeed ^ 0x8a1, pal);
        else K.drawShockRing(vCtx, fx.targetX, fx.targetY - 2, Math.round(22 * sc), 6, actP, pal, mTone);
      }
      return;
    }

    if (actP < 0 || beat.isDotTick) return;

    const customTraj = WA.getCustomTrajectory(traj);
    if (customTraj) { try { customTraj.draw(vCtx, { vw, fx, actP, preP, beat, pal, tone: mTone, sc, isHeavy, isMiss, K, vfxOverlays }); } catch (_) {} }
    else if (beat.customWeaponVariant && beat.customWeaponVariant.rig && Array.isArray(vfxOverlays) && getCqEngine()) {
      V.drawCrescentSmear(vCtx, fx.targetX - baseDir * 2, tgtMidY, Math.round(16 * sc), Math.round(17 * sc), baseDir, actP, pal, mTone, isHeavy);
      vfxOverlays.push({ kind: 'weapon', customWeaponVariant: beat.customWeaponVariant, fxCoord: fx, actP, dir: baseDir, sc, beat });
    }
    else if (traj === 'close_slash') {
      const wKey = beat.recipe?.weaponKeyOverride || beat.weaponKey || 'blade_sword';
      const vId = beat.recipe?.weaponVariant || beat.weaponVariant || '';
      V.drawCrescentSmear(vCtx, fx.targetX - baseDir * 3, tgtMidY, Math.round((18 + actP * 4) * sc), Math.round((20 + actP * 4) * sc), baseDir, actP, pal, mTone, isHeavy);
      K.drawWith1pxRim(vCtx, mTone.hi, (wCtx) => V.drawMeleeWeaponSweep(wCtx, fx.targetX - baseDir * 2, tgtMidY, baseDir, actP, sc, wKey, pal, mTone, isHeavy, vId));
    } else if (traj === 'cross_slash') {
      const wKey = beat.recipe?.weaponKeyOverride || beat.weaponKey || 'blade_saber';
      const vId = beat.recipe?.weaponVariant || beat.weaponVariant || '';
      V.drawCrescentSmear(vCtx, fx.targetX - baseDir * 2, tgtMidY - 2, Math.round(16 * sc), Math.round(17 * sc), baseDir, actP, pal, mTone, isHeavy);
      K.drawWith1pxRim(vCtx, mTone.hi, (wCtx) => {
        V.drawMeleeWeaponSweep(wCtx, fx.targetX - baseDir * 2, tgtMidY - 2, baseDir, actP, sc * 0.92, wKey, pal, mTone, isHeavy, vId);
        if (actP > 0.14) V.drawMeleeWeaponSweep(wCtx, fx.targetX + baseDir * 2, tgtMidY + 3, -baseDir, K.clamp((actP - 0.14) / 0.86, 0, 1), sc * 0.85, wKey, pal, mTone, false, vId);
      });
      if (actP > 0.14) V.drawCrescentSmear(vCtx, fx.targetX + baseDir * 2, tgtMidY + 3, Math.round(14 * sc), Math.round(15 * sc), -baseDir, K.clamp((actP - 0.14) / 0.86, 0, 1), pal, mTone, false);
    } else if (traj === 'linear_thrust') {
      const vId = beat.recipe?.weaponVariant || beat.weaponVariant || '';
      K.drawWith1pxRim(vCtx, mTone.hi, (wCtx) => V.drawThrustCone(wCtx, fx.fromX, atkMidY, fx.targetX, tgtMidY, actP, baseDir, sc, pal, mTone, false, vId));
    } else if (traj === 'rapier_thrust') {
      const vId = beat.recipe?.weaponVariant || beat.weaponVariant || '';
      K.drawWith1pxRim(vCtx, mTone.hi, (wCtx) => V.drawThrustCone(wCtx, fx.fromX, atkMidY - 1, fx.targetX, tgtMidY - 1, actP, baseDir, sc * 0.94, pal, mTone, true, vId));
    } else if (traj === 'point_burst') {
      const vId = beat.recipe?.weaponVariant || beat.weaponVariant || '';
      K.drawWith1pxRim(vCtx, mTone.hi, (wCtx) => V.drawKineticBurst(wCtx, fx.targetX, tgtMidY, baseDir, actP, sc, pal, mTone, vId));
    } else if (traj === 'arrow_shot') {
      const vId = beat.recipe?.weaponVariant || beat.weaponVariant || '';
      K.drawWith1pxRim(vCtx, pal.K3, (wCtx) => V.drawArrowProjectile(wCtx, fx.fromX, atkMidY, fx.targetX, tgtMidY, baseDir, actP, sc, pal, mTone, 0, 6, true, vId));
    } else if (traj === 'crossbow_bolt') {
      const vId = beat.recipe?.weaponVariant || beat.weaponVariant || '';
      K.drawWith1pxRim(vCtx, pal.K3, (wCtx) => V.drawCrossbowBolt(wCtx, fx.fromX, atkMidY, fx.targetX, tgtMidY, baseDir, actP, sc, pal, mTone, 0, vId));
    } else if (traj === 'ballistic_scatter') {
      const vId = beat.recipe?.weaponVariant || beat.weaponVariant || '';
      V.drawMuzzleScatter(vCtx, fx.fromX, atkMidY, fx.targetX, tgtMidY, baseDir, actP, sc, beat.beatSeed, pal, mTone, 2 + beat.intensityTier, vId);
    } else if (traj === 'arcane_bolt') {
      const vId = beat.recipe?.weaponVariant || beat.weaponVariant || '';
      K.drawWith1pxRim(vCtx, pal.K3, (wCtx) => {
        if (actP < 0.60) V.drawMaterializedStaff(wCtx, fx.fromX, atkMidY, baseDir, 1 - actP, pal, mTone, vId);
        V.drawArcaneBolt(wCtx, fx.fromX, atkMidY, fx.targetX, tgtMidY, baseDir, actP, sc, beat.beatSeed, pal, mTone, mat);
      });
    } else if (traj === 'arrow_volley') {
      const vId = beat.recipe?.weaponVariant || beat.weaponVariant || '';
      const arrs = [{ dy: -6, d: 0.00, arc: 10 }, { dy: 0, d: 0.10, arc: 6 }, { dy: 5, d: 0.20, arc: 8 }];
      K.drawWith1pxRim(vCtx, pal.K3, (wCtx) => {
        if (actP < 0.65) V.drawMaterializedBow(wCtx, fx.fromX, atkMidY - 2, baseDir, 0, actP < 0.24 ? (1 - actP / 0.24) : 0, pal, mTone, vId);
        for (const a of arrs) {
          const sp = K.clamp((actP - a.d) / 0.72, 0, 1);
          if (sp > 0 && sp < 1) V.drawArrowProjectile(wCtx, fx.fromX, atkMidY, fx.targetX, tgtMidY, baseDir, sp, sc * 0.9, pal, mTone, a.dy, a.arc, false, vId);
        }
      });
    } else if (traj === 'multi_beam') {
      const vId = beat.recipe?.weaponVariant || beat.weaponVariant || '';
      K.drawWith1pxRim(vCtx, pal.K3, (wCtx) => {
        if (actP < 0.62) V.drawMaterializedStaff(wCtx, fx.fromX, atkMidY, baseDir, 1 - actP, pal, mTone, vId);
        V.drawSpellBarrage(wCtx, fx.fromX, atkMidY, fx.targetX, tgtMidY, baseDir, actP, sc, mat, beat.beatSeed, pal, mTone, Math.max(3, beat.intensityTier + 1), vId);
      });
    } else if (traj === 'hammer_smash') {
      const vId = beat.recipe?.weaponVariant || beat.weaponVariant || '';
      V.drawHammerWeapon(vCtx, fx.targetX, fx.targetY, baseDir, actP, sc, pal, mTone, beat.intensityTier, isHighDrop, isLowSweep, vId);
    } else if (traj === 'sky_drop') {
      K.drawWith1pxRim(vCtx, pal.K3, (wCtx) => V.drawSkyDropWeapon(wCtx, fx.targetX, fx.targetY, baseDir, actP, sc, mat, beat.beatSeed, pal, mTone, isHeavy));
    } else if (traj === 'chain_zigzag') {
      const stepIdx = Math.floor(actP * 10);
      const jSeed = (beat.beatSeed + stepIdx * 29) >>> 0;
      const sx = fx.fromX + baseDir * 8, sy = atkMidY - 2;
      if (actP < 0.42) {
        K.drawPixelSpark(vCtx, sx, sy, actP < 0.20 ? 4 : 2, pal.K3, pal.K0);
      }
      V.drawAngularLightning(vCtx, sx, sy, fx.targetX, tgtMidY, jSeed, pal, mTone, isHeavy, actP, { branches: isHeavy ? 3 : 2 });
      if (actP > 0.08 && actP < 0.78) {
        const subP = K.clamp((actP - 0.08) / 0.70, 0, 1);
        V.drawAngularLightning(vCtx, sx, sy + (isHeavy ? -5 : 4), fx.targetX, tgtMidY + (isHeavy ? 6 : -4), jSeed ^ 0x42, pal, pal.CYAN, false, subP, { branches: 1, amp: 6, noEndSpark: true });
      }
      if (actP >= 0.18 && actP < 0.80) {
        const groundP = K.clamp((actP - 0.18) / 0.62, 0, 1);
        if (groundP < 0.55) K.drawShockRing(vCtx, fx.targetX, fx.targetY - 2, Math.round(14 * sc), 4, groundP / 0.55, pal, pal.CYAN);
      }
    } else if (traj === 'tether_lash') {
      const vId = beat.recipe?.weaponVariant || beat.weaponVariant || '';
      K.drawWith1pxRim(vCtx, mTone.hi, (wCtx) => V.drawTetherLash(wCtx, fx.fromX, fx.fromY, fx.targetX, fx.targetY, baseDir, actP, pal, mTone, vId));
    } else if (traj === 'shadow_rend') {
      const wVar = beat.recipe?.weaponVariant || beat.weaponVariant || 'warp_claws';
      if (wVar === 'warp_eye') {
        // 猩红魔眼裂隙：竖向暗紫现实裂口张开 + 猩红炽白凝视竖瞳
        const openP = Math.sin(K.clamp(actP, 0, 1) * Math.PI);
        const icx = Math.round(fx.targetX), icy = Math.round(tgtMidY);
        const rw = Math.max(3, Math.round(13 * sc * openP)), rh = Math.max(2, Math.round(7 * sc * openP));
        for (let dx = -rw; dx <= rw; dx++) {
          const span = Math.max(0, Math.round(rh * Math.cos((dx / Math.max(1, rw)) * Math.PI * 0.5)));
          vCtx.fillStyle = pal.K0; vCtx.fillRect(icx + dx, icy - span - 2, 1, span * 2 + 5);
          vCtx.fillStyle = pal.VIOLET.mid; vCtx.fillRect(icx + dx, icy - span - 1, 1, span * 2 + 3);
          vCtx.fillStyle = pal.K0; vCtx.fillRect(icx + dx, icy - span, 1, span * 2 + 1);
        }
        if (openP > 0.35) {
          // 猩红虹膜 + 骨白竖瞳
          vCtx.fillStyle = pal.RED.mid; vCtx.fillRect(icx - 3, icy - 3, 7, 7);
          vCtx.fillStyle = pal.RED.hi; vCtx.fillRect(icx - 2, icy - 2, 5, 5);
          vCtx.fillStyle = pal.K0; vCtx.fillRect(icx, icy - 3, 1, 7);
          vCtx.fillStyle = pal.K3; vCtx.fillRect(icx - 1, icy - 1, 1, 2);
        }
      } else if (wVar === 'warp_fracture') {
        // 空间错位斩：三道横斜交错的暗白现实断层带（黑白反差极高）
        const icx = Math.round(fx.targetX), icy = Math.round(tgtMidY);
        const fade = actP > 0.65 ? (1 - (actP - 0.65) / 0.35) : 1;
        if (fade > 0.15) {
          const bands = [{ dy: -8, sh: 5 * baseDir, w: 18 }, { dy: 0, sh: -6 * baseDir, w: 22 }, { dy: 8, sh: 4 * baseDir, w: 16 }];
          for (const bd of bands) {
            const len = Math.round(bd.w * sc * K.easeOutExpo(Math.min(1, actP * 2.5)));
            const bx = icx + Math.round(bd.sh * fade), by = icy + bd.dy;
            vCtx.fillStyle = pal.K0; vCtx.fillRect(bx - len, by - 2, len * 2, 5);
            vCtx.fillStyle = pal.VIOLET.dark; vCtx.fillRect(bx - len + 1, by - 1, len * 2 - 2, 3);
            vCtx.fillStyle = pal.K3; vCtx.fillRect(bx - len + 2, by, len * 2 - 4, 1);
          }
          if (actP < 0.40) K.drawPixelSpark(vCtx, icx, icy, 5, pal.K3, pal.K0);
        }
      } else {
        // 基准型 warp_claws：虚空三裂爪
        const claws = [
          { off: -8, delay: 0.00, tilt: 0.92, thick: 2.2 },
          { off: 0,  delay: 0.07, tilt: 1.04, thick: 2.7 },
          { off: 8,  delay: 0.14, tilt: 0.95, thick: 2.2 }
        ];
        for (const cl of claws) {
          const cp = K.clamp((actP - cl.delay) / (1 - cl.delay), 0, 1);
          if (cp <= 0.02) continue;
          const openP = K.easeOutExpo(Math.min(1, cp * 2.4));
          const fadeP = cp > 0.62 ? 1 - (cp - 0.62) / 0.38 : 1;
          const steps = Math.max(6, Math.round(21 * openP * sc));
          for (let s = 0; s <= steps; s++) {
            const u = (s / steps) * 2 - 1;
            const curve = (1 - u * u) * 3.2 * baseDir;
            const px = Math.round(fx.targetX + u * 11.5 * sc * baseDir * cl.tilt + curve + cl.off * 0.55);
            const py = Math.round(tgtMidY + u * 13.5 * sc + cl.off * 0.40);
            const wt = Math.max(1, Math.round((1 - u * u) * cl.thick * fadeP));
            vCtx.fillStyle = (s % 2 === 0) ? mTone.hi : mTone.mid;
            vCtx.fillRect(px - wt - 1, py, wt * 2 + 2, 1);
            if (wt >= 2) { vCtx.fillStyle = pal.K0; vCtx.fillRect(px - wt + 1, py, wt * 2 - 1, 1); }
          }
        }
      }
    }

    // 材质叠加层（任意武器轨迹 × 任意元素材质皆可辨识）
    if (mat === 'voltaic_arc' && actP < 0.76) {
      const vp = K.clamp(actP / 0.76, 0, 1);
      const vSeed = (beat.beatSeed + Math.floor(vp * 8) * 19) >>> 0;
      V.drawAngularLightning(vCtx, fx.targetX - 13, tgtMidY - 11, fx.targetX + 13, tgtMidY + 11, vSeed, pal, pal.CYAN, false, vp, { segs: 4, amp: 4.5, branches: 1, noEndSpark: true });
      if (vp > 0.14 && vp < 0.82) {
        V.drawAngularLightning(vCtx, fx.targetX + 11, tgtMidY - 9, fx.targetX - 11, tgtMidY + 9, vSeed ^ 0x55, pal, pal.GOLD, false, K.clamp((vp - 0.14) / 0.68, 0, 1), { segs: 4, amp: 3.5, branches: 0, noEndSpark: true });
      }
    } else if (mat === 'cryo_shard' && actP < 0.70) {
      V.drawFrostSpike(vCtx, fx.targetX, fx.targetY, Math.round(18 * sc * Math.sin(actP * Math.PI)), 3, 2, pal, pal.CYAN);
    } else if (mat === 'caustic_mist' && traj !== 'arc_lob' && beat.recipe.impact !== 'toxic_bloom') {
      V.drawCqToxicSplash(vCtx, fx.targetX, fx.targetY, actP, sc * 0.9, beat.beatSeed ^ 0xc51, pal);
    } else if (mat === 'holy_light' && actP < 0.74) {
      const env = Math.sin(K.clamp(actP / 0.74, 0, 1) * Math.PI);
      const arm = Math.max(4, Math.round(15 * sc * env)), diag = Math.max(2, Math.round(arm * 0.48));
      const icx = Math.round(fx.targetX), icy = Math.round(tgtMidY);
      // CQ 圣光星芒十字（闭合墨边 + 渐细金芒 + 45度斜光针 + 纯白核心）
      vCtx.fillStyle = pal.K0;
      vCtx.fillRect(icx - 2, icy - arm - 1, 5, arm * 2 + 3);
      vCtx.fillRect(icx - arm - 1, icy - 2, arm * 2 + 3, 5);
      vCtx.fillStyle = pal.GOLD.mid;
      vCtx.fillRect(icx - 1, icy - arm, 3, arm * 2 + 1);
      vCtx.fillRect(icx - arm, icy - 1, arm * 2 + 1, 3);
      for (const [dx, dy] of [[-1,-1],[1,-1],[-1,1],[1,1]]) {
        K.drawPxLine(vCtx, icx + dx * 2, icy + dy * 2, icx + dx * diag, icy + dy * diag, pal.GOLD.hi, 1);
      }
      vCtx.fillStyle = pal.K3;
      vCtx.fillRect(icx, icy - arm, 1, arm * 2 + 1);
      vCtx.fillRect(icx - arm, icy, arm * 2 + 1, 1);
      vCtx.fillRect(icx - 1, icy - 1, 3, 3);
    } else if (mat === 'thermal_flame' && traj !== 'arc_lob' && actP < 0.65) {
      V.drawFlamePillar(vCtx, fx.targetX, fx.targetY, Math.round(22 * sc), Math.round(6 * sc), actP / 0.65, beat.beatSeed ^ 0x99, pal, pal.RED, pal.GOLD);
    } else if (mat === 'thermal_smoke' && traj !== 'arc_lob' && actP < 0.65) {
      K.drawDitheredCloud(vCtx, fx.targetX, tgtMidY - 4, Math.round(8 * sc), (1 - actP) * 0.85, pal.K2, pal.K0);
    }
    const cmOv = WA.getCustomMaterial(mat);
    if (cmOv && cmOv.overlay) { try { cmOv.overlay(vCtx, { fx, actP, beat, pal, tone: mTone, sc, K, vfxOverlays }); } catch (_) {} }
  }

  // 轴 5：爆点（受 modifier === 'double_echo' 全局二段余震加成）
  function renderSingleImpact(vCtx, kind, mat, p, beat, fx, pal, tone, sc, isHeavy) {
    if (kind === 'none' || p <= 0 || p >= 0.92) return;
    const tgtMidY = fx.targetY - 22, mTone = resolveMaterialTone(mat, pal, tone);
    if (kind === 'flame_spire') {
      if (mat === 'thermal_flame') V.drawFlamePillar(vCtx, fx.targetX, fx.targetY, Math.round(28 * sc), Math.round(7 * sc), p, beat.beatSeed ^ 0x411, pal, mTone, pal.GOLD);
      else V.drawSmokeBlast(vCtx, fx.targetX, fx.targetY, Math.round(8 * sc), p, beat.beatSeed ^ 0x411, pal);
    } else if (kind === 'shock_ring') {
      K.drawShockRing(vCtx, fx.targetX, fx.targetY - 2, Math.round((22 + beat.intensityTier * 5) * sc), Math.round(6 * sc), p, pal, mTone);
    } else if (kind === 'cross_star') {
      if (p < 0.74) {
        const hp = K.clamp(p / 0.74, 0, 1);
        const icx = Math.round(fx.targetX), icy = Math.round(tgtMidY);
        // 1) 前 40%：精致菱形受击爆闪核（实心白炽中心 + 套色菱角，彻底告别斜直线划屏）
        if (hp < 0.42) {
          const dp = K.easeOutExpo(hp / 0.42);
          const dr = Math.max(3, Math.round((isHeavy ? 8 : 6) * sc * (1 - hp * 0.55)));
          for (let dy = -dr; dy <= dr; dy++) {
            const sp = Math.max(0, dr - Math.abs(dy));
            vCtx.fillStyle = pal.K0; vCtx.fillRect(icx - sp - 1, icy + dy, sp * 2 + 3, 1);
            vCtx.fillStyle = Math.abs(dy) < dr * 0.45 ? pal.K3 : mTone.hi;
            vCtx.fillRect(icx - sp, icy + dy, sp * 2 + 1, 1);
          }
          if (dp > 0.3) K.drawPixelSpark(vCtx, icx, icy, dr + 2, pal.K3, pal.K0);
        }
        // 2) 中后期：断续木刻受击扩散环 + 6 枚错位短促火花碎点
        const r = Math.round((5 + K.easeOutCubic(hp) * (isHeavy ? 14 : 11)) * sc);
        const fade = 1 - hp;
        for (let k = 0; k < 6; k++) {
          const ang = (k / 6) * Math.PI * 2 + ((beat.beatSeed & 7) * 0.25);
          const px = Math.round(icx + Math.cos(ang) * r);
          const py = Math.round(icy + Math.sin(ang) * r * 0.85);
          const sz = (fade > 0.45 && k % 2 === 0) ? 2 : 1;
          vCtx.fillStyle = pal.K0; vCtx.fillRect(px - 1, py - 1, sz + 2, sz + 2);
          vCtx.fillStyle = k % 2 === 0 ? pal.K3 : mTone.hi; vCtx.fillRect(px, py, sz, sz);
        }
      }
    } else if (kind === 'prism_shatter') {
      if (p < 0.76) {
        const hp = K.clamp(p / 0.76, 0, 1);
        const icx = Math.round(fx.targetX), icy = Math.round(tgtMidY);
        if (hp < 0.34) K.drawPixelSpark(vCtx, icx, icy, Math.round(6 * sc), pal.K3, pal.K0);
        const r = Math.round((5 + K.easeOutCubic(hp) * 16) * sc);
        // CQ 6 枚棱面菱形晶屑（K0 闭合描边 + 双阶晶面 + 1px K3 折射高光）
        for (let k = 0; k < 6; k++) {
          const ang = (k / 6) * Math.PI * 2 + 0.35 + hp * 0.4;
          const px = Math.round(icx + Math.cos(ang) * r), py = Math.round(icy + Math.sin(ang) * r * 0.82);
          const dr = (hp < 0.65 && k % 2 === 0) ? 2 : 1;
          K.drawSolidDiamond(vCtx, px, py, dr, pal, mTone.hi, mTone.mid);
          vCtx.fillStyle = pal.K3; vCtx.fillRect(px, py - Math.min(1, dr), 1, 1);
        }
      }
    } else if (kind === 'arc_web') {
      if (p < 0.78) {
        const wp = K.clamp(p / 0.78, 0, 1);
        const j = (beat.beatSeed + Math.floor(wp * 9) * 17) >>> 0;
        if (wp < 0.36) K.drawPixelSpark(vCtx, fx.targetX, tgtMidY, isHeavy ? 6 : 4, pal.K3, pal.K0);
        V.drawAngularLightning(vCtx, fx.targetX - 15, tgtMidY - 12, fx.targetX + 15, tgtMidY + 12, j, pal, mTone, isHeavy, wp, { segs: 5, amp: 4.5, branches: 2, noEndSpark: true });
        V.drawAngularLightning(vCtx, fx.targetX + 14, tgtMidY - 11, fx.targetX - 14, tgtMidY + 11, j ^ 0x3b, pal, pal.CYAN, false, wp, { segs: 4, amp: 4.0, branches: 1, noEndSpark: true });
      }
    } else if (kind === 'toxic_bloom') {
      V.drawCqToxicSplash(vCtx, fx.targetX, fx.targetY, p, sc, beat.beatSeed ^ 0x7b1, pal);
    } else if (kind === 'shadow_rift') {
      if (p < 0.82) {
        const env = Math.sin(K.clamp(p / 0.82, 0, 1) * Math.PI);
        const halfH = Math.max(5, Math.round((12 + beat.intensityTier * 2.5) * sc * env));
        const maxW = Math.max(2, Math.round(halfH * 0.42));
        const icx = Math.round(fx.targetX), icy = Math.round(tgtMidY);
        // 强制锁定黑曜-深紫-猩红虚空专属配色（彻底与毒系亮绿物理隔离，绝不串色）
        for (let dy = -halfH; dy <= halfH; dy++) {
          const t = 1 - Math.abs(dy) / halfH;
          const w = Math.max(0, Math.round(maxW * t * t));
          const py = icy + dy;
          vCtx.fillStyle = pal.K0; vCtx.fillRect(icx - w - 3, py, w * 2 + 7, 1);
          vCtx.fillStyle = pal.VIOLET.dark; vCtx.fillRect(icx - w - 2, py, w * 2 + 5, 1);
          vCtx.fillStyle = Math.abs(dy) < halfH * 0.45 ? pal.RED.mid : pal.VIOLET.hi;
          vCtx.fillRect(icx - w - 1, py, w * 2 + 3, 1);
          if (w >= 1) { vCtx.fillStyle = pal.K0; vCtx.fillRect(icx - w + 1, py, Math.max(1, w * 2 - 1), 1); }
        }
        // 骨白竖瞳细芒 + 上下两枚剥离的实心黑紫虚空碎片
        vCtx.fillStyle = pal.K3; vCtx.fillRect(icx, icy - Math.max(1, Math.round(halfH * 0.38)), 1, Math.max(3, Math.round(halfH * 0.76)));
        const sep = Math.round(halfH + 2 + p * 4);
        for (const sy of [-sep, sep]) {
          vCtx.fillStyle = pal.K0; vCtx.fillRect(icx - 2, icy + sy - 1, 5, 3);
          vCtx.fillStyle = pal.VIOLET.hi; vCtx.fillRect(icx - 1, icy + sy, 3, 1);
        }
      }
    }
  }

  function renderImpact(vCtx, kind, mat, actP, beat, fx, pal, tone, sc, isHeavy) {
    renderSingleImpact(vCtx, kind, mat, actP, beat, fx, pal, tone, sc, isHeavy);
    if (beat.recipe.modifier === 'double_echo' && actP > 0.16) {
      renderSingleImpact(vCtx, kind, mat, (actP - 0.16) / 0.84, beat, { ...fx, targetX: fx.targetX + 3, targetY: fx.targetY - 2 }, pal, pal.GOLD, sc * 0.78, false);
    }
  }

  function renderAftermath(vCtx, kind, impAge, beat, fx, pal, tone, debrisCnt) {
    if (impAge <= 0 || debrisCnt <= 0) return;
    const dir = fx.targetX >= fx.fromX ? 1 : -1, anchorX = beat.isSelf ? fx.fromX : fx.targetX, anchorY = beat.isSelf ? fx.fromY : fx.targetY;
    if (kind === 'embers_smoke') evalBallisticDebris(vCtx, anchorX, anchorY - 20, anchorY, impAge, debrisCnt, beat.beatSeed ^ 0x303, pal, pal.GOLD, { speed: 65, biasY: -40, gravity: 110, withSmoke: true });
    else if (kind === 'sparks_chips') evalBallisticDebris(vCtx, anchorX, anchorY - 20, anchorY, impAge, debrisCnt, beat.beatSeed ^ 0x301, pal, tone, { speed: 75, biasX: dir * 12, gravity: 175 });
    else if (kind === 'crystal_shards') evalBallisticDebris(vCtx, anchorX, anchorY - 20, anchorY, impAge, Math.min(26, debrisCnt), beat.beatSeed ^ 0x304, pal, tone, { speed: 54, biasY: -32, gravity: 65 });
    else if (kind === 'acid_drip') evalBallisticDebris(vCtx, anchorX, anchorY - 16, anchorY, impAge, debrisCnt, beat.beatSeed ^ 0x306, pal, pal.GREEN, { speed: 38, biasY: 14, gravity: 160 });
    else evalBallisticDebris(vCtx, anchorX, anchorY - 6, anchorY, impAge, debrisCnt, beat.beatSeed ^ 0x308, pal, tone, { speed: 68, biasY: -44, gravity: 210, withSmoke: beat.intensityTier >= 2 });
  }

  function drawDefenseOverlayVfx(vCtx, beat, beatT, hitCut, fx, pal) {
    if (beatT < hitCut - 0.02 || beatT > hitCut + 0.50) return;
    const p = K.clamp((beatT - hitCut) / 0.44, 0, 1), defFaceDir = beat.targetSide === 'foe' ? -1 : 1, edgeX = fx.targetX + defFaceDir * 15, midY = fx.targetY - 22;
    if (beat.outcome === 'miss' && beat.missKind === 'deflect') {
      // CQ 单侧实体重钢护盾格挡 + 盾面飞溅火星（统一采用你认可的实心纹章钢盾质感）
      const arcP = K.clamp(p / 0.78, 0, 1);
      if (arcP < 1) {
        V.drawWrapShield(vCtx, 'bulwark', fx.targetX, fx.targetY, defFaceDir, 0.35 + arcP * 0.65, arcP, pal, pal.GOLD, { fade: arcP > 0.72 ? 1 - (arcP - 0.72) / 0.28 : 1 });
        const clashX = edgeX + defFaceDir * 5, clashY = midY - 1;
        if (arcP < 0.40) {
          K.drawPixelSpark(vCtx, clashX, clashY, Math.round(5 * (1 - arcP / 0.40) + 2), pal.K3, pal.K0);
        }
        const sparks = [[-0.95, 14], [0.85, 12], [-0.35, 16], [0.32, 13], [-0.65, 10]];
        for (let i = 0; i < sparks.length; i++) {
          const [ang, len] = sparks[i], dist = Math.round(len * K.easeOutCubic(arcP));
          const px = clashX + Math.round(Math.cos(ang) * dist * defFaceDir);
          const py = clashY + Math.round(Math.sin(ang) * dist + arcP * arcP * 7);
          vCtx.fillStyle = pal.K0; vCtx.fillRect(px - 1, py - 1, 4, 4);
          vCtx.fillStyle = i % 2 === 0 ? pal.K3 : pal.GOLD.hi; vCtx.fillRect(px, py, 2, 2);
        }
      }
      return;
    }
    if (beat.outcome === 'miss' && beat.missKind === 'resist') {
      K.drawShockRing(vCtx, fx.targetX, fx.targetY - 2, 18, 5, p, pal, pal.CYAN);
      if (p < 0.55) K.drawPixelSpark(vCtx, fx.targetX, midY, Math.max(2, Math.round(5 * (1 - p / 0.55))), pal.CYAN.hi, pal.K0);
      return;
    }
    if (beat.fullAbsorb) { V.drawWrapShield(vCtx, beat.recipe.shieldStyle, fx.targetX, fx.targetY, defFaceDir, 0.36 + p * 0.64, p, pal, beat.defenseEvent === 'vehicle_absorb' ? pal.GOLD : pal.CYAN, { fade: p > 0.68 ? 1 - (p - 0.68) / 0.32 : 1 }); return; }
    if (beat.shieldBroken || beat.vehicleBroken) {
      const brkTone = beat.vehicleBroken ? pal.GOLD : pal.CYAN;
      if (p < 0.36) V.drawWrapShield(vCtx, 'bulwark', fx.targetX, fx.targetY, defFaceDir, 0.5, p * 2, pal, brkTone, { fade: 1 - p / 0.36, cracking: true });
      evalBallisticDebris(vCtx, edgeX, midY, fx.targetY, p * 0.68, 9, beat.beatSeed ^ (beat.vehicleBroken ? 0xa709 : 0xb7ea), pal, brkTone, { speed: 95, biasY: -36, gravity: 145 });
    }
    if (beat.trueDmg && beat.outcome !== 'miss' && p < 0.86) {
      // 穿盾真伤重写：完好未碎青盾虚影 + 双重垂直相位穿盾光环（入盾环 → 穿心出盾环）+ 目标胸口四向内扣要害锁印（零线条/零横条/零晶刺）
      const tp = K.clamp(p / 0.86, 0, 1);
      const atkDir = -defFaceDir;
      const icx = Math.round(fx.targetX), icy = Math.round(midY);
      const matTone = resolveMaterialTone(beat.recipe?.material, pal, pal.VIOLET);
      const coreHi = ['steel', 'kinetic_shock'].includes(beat.recipe?.material) ? pal.VIOLET.hi : matTone.hi;

      // 1) 完好无损的青色护盾轮廓（仅短暂浮现并带暗纹波纹，证明护盾完整却被直接绕过）
      if (tp < 0.62) {
        const shFade = 1 - tp / 0.62;
        const sx = edgeX;
        const shLv = Math.max(3, Math.round(shFade * 9));
        for (let row = -8; row <= 8; row++) {
          const hw = row > 3 ? Math.max(1, 4 - (row - 3)) : 4;
          K.fillBayer(vCtx, sx - hw, icy + row, hw * 2 + 1, 1, shLv, pal.CYAN.dark);
          vCtx.fillStyle = pal.CYAN.hi;
          vCtx.fillRect(sx - hw, icy + row, 1, 1);
          vCtx.fillRect(sx + hw, icy + row, 1, 1);
        }
        vCtx.fillStyle = pal.CYAN.hi;
        vCtx.fillRect(sx - 4, icy - 9, 9, 1);
      }

      // 2) 双重垂直相位穿透环：环 A 在盾面(edgeX)定格穿入，环 B 沿攻击方向推进至目标躯干(icx)爆开穿出
      const drawVertPhaseRing = (rxCenter, ryCenter, rx, ry, ringFade, hiCol, midCol) => {
        if (ringFade <= 0.12) return;
        const steps = 22;
        for (let i = 0; i < steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          const px = Math.round(rxCenter + Math.cos(a) * rx);
          const py = Math.round(ryCenter + Math.sin(a) * ry);
          if (ringFade < 0.5 && (i & 1) === 1) continue;
          vCtx.fillStyle = pal.K0; vCtx.fillRect(px - 1, py - 1, 3, 3);
        }
        for (let i = 0; i < steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          const px = Math.round(rxCenter + Math.cos(a) * rx);
          const py = Math.round(ryCenter + Math.sin(a) * ry);
          if (ringFade < 0.5 && (i & 1) === 1) continue;
          vCtx.fillStyle = Math.cos(a) * atkDir > 0 ? hiCol : midCol;
          vCtx.fillRect(px, py, 1, 1);
        }
      };
      // 入盾相位环（盾面瞬开）
      if (tp < 0.58) {
        const p1 = K.easeOutExpo(Math.min(1, tp / 0.30));
        drawVertPhaseRing(edgeX, icy, Math.round(2 + p1 * 2), Math.round(5 + p1 * 7), 1 - tp / 0.58, pal.K3, pal.VIOLET.hi);
      }
      // 出盾直击环（穿透盾后直抵躯干中心扩散）
      if (tp >= 0.08 && tp < 0.84) {
        const p2 = K.clamp((tp - 0.08) / 0.76, 0, 1);
        const rExp = K.easeOutExpo(Math.min(1, p2 * 1.9));
        const ringX = Math.round(K.lerp(edgeX + atkDir * 4, icx + atkDir * 4, K.easeOutCubic(Math.min(1, p2 * 2.2))));
        drawVertPhaseRing(ringX, icy, Math.round(3 + rExp * 4), Math.round(7 + rExp * 9), 1 - p2, coreHi, pal.VIOLET.mid);
      }

      // 3) 目标胸口四向内扣要害真伤锁印（4 枚实心折角扣片瞬间向心脏合拢 + 中心反白要害爆点）
      if (tp < 0.76) {
        const snap = K.easeOutExpo(Math.min(1, tp * 3.4));
        const dist = Math.round(K.lerp(13, 4, snap));
        const cFade = tp > 0.52 ? (1 - (tp - 0.52) / 0.24) : 1;
        if (cFade > 0.15) {
          for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            const bx = icx + sx * dist, by = icy + sy * dist;
            // 实心 L 型 4×4 K0 描边内扣角标
            vCtx.fillStyle = pal.K0;
            vCtx.fillRect(bx - (sx > 0 ? 4 : 1), by - 1, 6, 3);
            vCtx.fillRect(bx - 1, by - (sy > 0 ? 4 : 1), 3, 6);
            vCtx.fillStyle = tp < 0.28 ? pal.K3 : coreHi;
            vCtx.fillRect(bx - (sx > 0 ? 3 : 0), by, 4, 1);
            vCtx.fillRect(bx, by - (sy > 0 ? 3 : 0), 1, 4);
          }
          if (tp < 0.40) {
            // 胸口实心要害核（K0 深核 + 炽白十字闪）
            vCtx.fillStyle = pal.K0; vCtx.fillRect(icx - 3, icy - 3, 7, 7);
            vCtx.fillStyle = pal.VIOLET.mid; vCtx.fillRect(icx - 2, icy - 2, 5, 5);
            K.drawPixelSpark(vCtx, icx, icy, 4, pal.K3, pal.K0);
          }
        }
      }
    }
  }

  function drawArtifactCutIn(ctx, beat, beatT, atkScreenX, atkScreenY, w, pal, minTopY = 18, h = 112) {
    const art = beat.artifact; if (!art || beatT < 0.03 || beatT > 0.58) return;
    const inP = beatT < 0.13 ? K.easeOutCubic((beatT - 0.03) / 0.10) : 1, outP = beatT > 0.48 ? (1 - (beatT - 0.48) / 0.10) : 1, alpha = K.clamp(inP * outP, 0, 1);
    if (alpha <= 0.05) return;
    const qTones = [pal.K2, pal.GREEN.mid, pal.CYAN.mid, pal.VIOLET.mid, pal.GOLD.mid];
    const qHi = [pal.K3, pal.GREEN.hi, pal.CYAN.hi, pal.VIOLET.hi, pal.GOLD.hi];
    const borderCol = qTones[art.qualityTier] || pal.K2, hiCol = qHi[art.qualityTier] || pal.K3, iconTone = K.getTone(pal, beat.toneKey);
    ctx.save(); ctx.globalAlpha = alpha;
    ctx.font = '900 8.5px "JetBrains Mono","PingFang SC",monospace';
    const shortName = art.name.length > 9 ? (art.name.slice(0, 9) + '…') : art.name;
    const label = `${shortName}${art.charges ? ` [${art.charges}]` : ''}`;
    const tw = Math.ceil(ctx.measureText(label).width);
    const subLine = art.fieldHazard ? `${art.modeLabel}·${art.fieldHazard.label}` : (beat.weaponLabel || art.modeLabel);
    const boxW = Math.min(Math.max(88, w - 12), 26 + Math.max(tw, Math.ceil(ctx.measureText(subLine).width)) + 10), boxH = 22;
    const bx = K.clamp(Math.round(atkScreenX - boxW / 2), 6, Math.max(6, w - boxW - 6));
    const maxTopY = Math.max(minTopY, h - boxH - 4);
    const by = K.clamp(Math.round(atkScreenY - 102 - (1 - inP) * 6), minTopY, maxTopY);
    const textMaxW = Math.max(32, boxW - 28);
    ctx.fillStyle = pal.K0; ctx.fillRect(bx, by, boxW, boxH);
    ctx.strokeStyle = borderCol; ctx.lineWidth = 1.5; ctx.strokeRect(bx + 0.5, by + 0.5, boxW - 1, boxH - 1);
    ctx.fillStyle = pal.K1; ctx.fillRect(bx + 2, by + 2, 18, 18);
    ctx.imageSmoothingEnabled = false; if (!(art.customIconRig && drawCqRigAssetOnMain(ctx, art.customIconRig, bx + 11, by + 11, 16, 16))) { K.drawMatrix16(ctx, art.iconKey, bx + 3, by + 3, pal, iconTone, 1); }
    ctx.fillStyle = hiCol; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(label, bx + 24, by + 7.5, textMaxW);
    ctx.font = '800 7.5px "JetBrains Mono","PingFang SC",monospace'; ctx.fillStyle = pal.K2; ctx.fillText(subLine, bx + 24, by + 16, textMaxW);
    ctx.restore();
  }

  function drawUpperPopoutSkillSlot(ctx, w, beat, beatIdx, totalBeats, beatT, inActive, pal, tone, actorShort, moveShort, pillTxt) {
    if (!inActive || beatT >= 0.78) return;
    const isFoeTurn = beat.side === 'foe' && !beat.isDotTick;
    const inP = beatT < 0.14 ? K.easeOutCubic(K.clamp(beatT / 0.14, 0, 1)) : 1;
    const outP = beatT > 0.64 ? (1 - K.easeInQuad(K.clamp((beatT - 0.64) / 0.14, 0, 1))) : 1;
    const openAmt = Math.min(inP, outP); if (openAmt <= 0.03) return;
    ctx.save();
    const isCompactW = w < 340;
    const arrow = beat.isDotTick ? '*' : (beat.isAssist ? '+' : (isFoeTurn ? '<' : '>'));
    const actorTxt = isCompactW ? actorShort.slice(0, 4) : actorShort;
    const moveCap = Math.max(66, Math.min(138, Math.round(w * (isCompactW ? 0.36 : 0.42))));
    ctx.font = (isCompactW ? '700 8px' : '700 8.5px') + ' "JetBrains Mono","PingFang SC",monospace'; const actorW = actorTxt ? Math.ceil(ctx.measureText(actorTxt).width) + 7 : 0;
    ctx.font = (isCompactW ? '900 8.5px' : '900 9.5px') + ' "JetBrains Mono","PingFang SC",monospace'; const moveW = Math.min(moveCap, Math.ceil(ctx.measureText(moveShort).width));
    ctx.font = '900 7.5px "JetBrains Mono",monospace'; const pillW = pillTxt ? (Math.ceil(ctx.measureText(pillTxt).width) + 11) : 0;
    const showPips = !isCompactW && totalBeats > 1 && totalBeats <= 8;
    const pipsW = showPips ? (totalBeats * 5 + 6) : 0, contentW = 12 + actorW + moveW + pillW + pipsW;
    const fullW = K.clamp(contentW + 14, Math.min(110, w - 12), Math.max(110, w - 12)), barH = isCompactW ? 18 : 20, curW = Math.max(22, Math.round(K.lerp(22, fullW, openAmt)));
    const cx = Math.round(w * 0.5), bx = cx - Math.round(curW / 2), barY = Math.round(K.lerp(3, isCompactW ? 17 : 18, openAmt));
    const accent = isFoeTurn ? pal.RED : (beat.isAssist ? pal.GREEN : tone);
    ctx.globalAlpha = K.clamp(openAmt * 1.4, 0, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.62)'; ctx.fillRect(bx + 2, barY + 2, curW, barH);
    ctx.fillStyle = pal.K0; ctx.fillRect(bx - 1, barY - 1, curW + 2, barH + 2);
    ctx.fillStyle = pal.K1; ctx.fillRect(bx + 1, barY + 1, curW - 2, barH - 2);
    ctx.fillStyle = pal.K0; ctx.fillRect(bx + 2, barY + 2, curW - 4, barH - 4);
    ctx.fillStyle = accent.mid; ctx.fillRect(bx, barY, curW, 1); ctx.fillRect(bx, barY + barH - 1, curW, 1);
    ctx.fillRect(bx, barY + 1, 3, barH - 2); ctx.fillRect(bx + curW - 3, barY + 1, 3, barH - 2);
    const progW = Math.max(2, Math.round(Math.max(0, curW - 8) * K.clamp(beatT / 0.78, 0, 1)));
    ctx.fillStyle = pal.K1; ctx.fillRect(bx + 4, barY + barH - 3, Math.max(0, curW - 8), 1);
    ctx.fillStyle = accent.mid; ctx.fillRect(bx + 4, barY + barH - 3, progW, 1);
    if (curW > 42) {
      ctx.save(); ctx.beginPath(); ctx.rect(bx + 4, barY + 1, curW - 8, barH - 4); ctx.clip();
      const textY = barY + Math.round((barH - 2) * 0.5); let cursorX = bx + Math.max(6, Math.round((curW - contentW) * 0.5));
      ctx.font = '900 8.5px "JetBrains Mono","PingFang SC",monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillStyle = accent.hi; ctx.fillText(arrow, cursorX, textY); cursorX += 10;
      if (actorTxt) { ctx.font = (isCompactW ? '700 8px' : '700 8.5px') + ' "JetBrains Mono","PingFang SC",monospace'; ctx.fillStyle = pal.K2; ctx.fillText(actorTxt, cursorX, textY); cursorX += Math.ceil(ctx.measureText(actorTxt).width) + 6; }
      ctx.font = (isCompactW ? '900 8.5px' : '900 9.5px') + ' "JetBrains Mono","PingFang SC",monospace'; ctx.fillStyle = pal.K3; ctx.fillText(moveShort, cursorX, textY, moveCap); cursorX += moveW + 5;
      if (pillTxt) { ctx.font = '900 7.5px "JetBrains Mono",monospace'; const pw = Math.ceil(ctx.measureText(pillTxt).width) + 7; ctx.fillStyle = pal.K1; ctx.fillRect(cursorX, barY + Math.round((barH - 10) * 0.5), pw, 10); ctx.strokeStyle = accent.mid; ctx.lineWidth = 1; ctx.strokeRect(cursorX + 0.5, barY + Math.round((barH - 10) * 0.5) + 0.5, pw - 1, 9); ctx.fillStyle = accent.hi; ctx.fillText(pillTxt, cursorX + 3.5, textY); cursorX += pw + 5; }
      if (showPips) { for (let bi = 0; bi < totalBeats; bi++) { ctx.fillStyle = bi === beatIdx ? accent.hi : (bi < beatIdx ? pal.K2 : pal.K1); ctx.fillRect(cursorX + bi * 5, barY + 7.5, 3, 3); } }
      ctx.restore();
    }
    ctx.restore();
  }

  function getUnitHalfWidth(unit, narrow) {
    const isColossal = !unit?.isSwarm && unit?.sizeClass === 'colossal';
    const isCompact = !unit?.isSwarm && unit?.sizeClass === 'compact';
    const tw = narrow ? (isColossal ? 30 : (isCompact ? 24 : 26)) : (isColossal ? 36 : (isCompact ? 26 : 30));
    const sideThick = narrow ? 2 : (isColossal ? 4 : 3);
    const swarmExtra = unit?.isSwarm ? (narrow ? 6 : 10) : 0;
    return Math.ceil(tw * 0.5) + sideThick + swarmExtra;
  }

  function computePositions(vw, vh, allies, foes, metrics) {
    const narrow = Boolean(metrics && metrics.isCompact) || vw < 170;
    const safeBox = (metrics && metrics.safeBox) ? metrics.safeBox : { x0: 8, x1: vw - 8, y0: 4, y1: vh - 4 };
    const horizonY = Math.round(vh * 0.44);
    const frontY = Math.min(vh - (narrow ? 6 : 8), safeBox.y1);
    const backHighY = Math.max(horizonY + 6, frontY - (narrow ? 6 : 7));
    const backMidY = Math.round((frontY + backHighY) * 0.5);
    const mapSide = (list, isFoe) => {
      const count = list.length;
      const outerMargin = Math.max(15, ...list.map(u => getUnitHalfWidth(u, narrow)));
      const outerEdge = isFoe ? Math.max(Math.round(vw * 0.58), safeBox.x1 - outerMargin) : Math.min(Math.round(vw * 0.42), safeBox.x0 + outerMargin);
      const innerEdge = isFoe ? Math.round(vw * (narrow ? 0.62 : 0.65)) : Math.round(vw * (narrow ? 0.38 : 0.35));
      return list.map((u, i) => {
        const halfW = getUnitHalfWidth(u, narrow);
        let x, y = frontY;
        if (count <= 1) {
          const rx = narrow ? 0.27 : 0.28;
          x = isFoe ? Math.round(vw * (1 - rx)) : Math.round(vw * rx);
        } else if (count === 2) {
          x = i === 0 ? innerEdge : outerEdge;
          y = i === 0 ? frontY : backHighY;
        } else {
          const t = i / Math.max(1, count - 1);
          x = Math.round(K.lerp(innerEdge, outerEdge, t));
          y = i === 0 ? frontY : (i === 1 ? backHighY : backMidY);
        }
        const lo = Math.min(safeBox.x0 + halfW, Math.round(vw * 0.44));
        const hi = Math.max(safeBox.x1 - halfW, Math.round(vw * 0.56));
        return { x: K.clamp(x, isFoe ? Math.round(vw * 0.54) : lo, isFoe ? hi : Math.round(vw * 0.46)), y, halfW };
      });
    };
    return { horizonY, allyPos: mapSide(allies, false), foePos: mapSide(foes, true) };
  }

  function renderFrame(ctx, vCanvas, rect, simMs, durMs, data, fxState) {
    const pal = WA.getEffectivePalette(fxState?.pal || K.getPal());
    const vw = vCanvas.width, vh = vCanvas.height, vCtx = vCanvas.getContext('2d', { alpha: false });
    if (!vCtx) return null;
    vCtx.imageSmoothingEnabled = false;

    const metrics = fxState?.metrics || (typeof K.computeStageMetrics === 'function'
      ? K.computeStageMetrics(rect.w, rect.h, vw, vh)
      : { w: rect.w, h: rect.h, vw, vh, scale: K.clamp(vw / 240, 0.56, 1), scaleX: K.clamp(vw / 240, 0.56, 1), scaleY: K.clamp(vh / 56, 0.76, 1), isNarrow: rect.w < 430, isCompact: rect.w < 340, safeBox: { x0: 8, x1: vw - 8, y0: 4, y1: vh - 4, w: vw - 16, h: vh - 8 } });
    const safeBox = metrics.safeBox;
    const isCompactStage = metrics.isCompact || vw < 170;
    const moveScale = metrics.scale;

    const ctx5 = data.context, ros5 = data.roster, tl5 = data.timeline, ctl5 = data.control;
    const bankOverlays = [];
    const vfxOverlays = [];
    const tSec = simMs * 0.001, totalBeats = tl5.events.length, rawIdx = Math.floor(simMs / tl5.beatMs), inActive = rawIdx < totalBeats;
    const beatIdx = Math.min(totalBeats - 1, rawIdx), beat = tl5.events[beatIdx];
    const beatT = inActive ? K.clamp((simMs - rawIdx * tl5.beatMs) / tl5.beatMs, 0, 1) : 1;
    const tone = K.getTone(pal, beat.toneKey), rec = beat.recipe, cad = rec.cadence;
    const hitCut = cad.hitCut;
    const postImpact = !inActive || beatT >= hitCut;
    const snap = postImpact ? beat.post : beat.pre;
    const activeHazards = postImpact ? beat.hazardsAfter : beat.hazardsBefore;
    const I = beat.intensity;

    const { horizonY, allyPos, foePos } = computePositions(vw, vh, ros5.allies, ros5.foes, metrics);
    const isFumble = beat.outcome === 'fumble', isMiss = beat.outcome === 'miss', isNoHit = isMiss || isFumble, isCrit = beat.outcome === 'crit';
    const atkPos = beat.side === 'ally' ? allyPos[beat.atkIdx] : foePos[beat.atkIdx];
    const defPosList = beat.targetSide === 'foe' ? foePos : allyPos;
    const defPos = defPosList[beat.defIdx] || defPosList[0];
    const targetPositions = beat.targetIdxs.map((ti, k) => ({ ...(defPosList[ti] || defPos), ti, delay: k * 0.055 }));

    // 镜头震屏上限（对齐 ART_DIRECTION.md §5.2：手机窄屏 1~4px，桌面宽屏 2~6px）
    let shakeX = 0, shakeY = 0;
    if (inActive && !beat.isSelf && !beat.isAssist && !beat.isDotTick && beatT >= hitCut && beatT <= hitCut + 0.24) {
      const dec = 1 - (beatT - hitCut) / 0.24;
      let amp = I.shake;
      if (isNoHit) amp = (isMiss && beat.missKind === 'deflect') ? 1 : 0; else if (beat.fullAbsorb) amp = 1;
      if (beat.killed) amp = Math.max(amp, 4);
      else if (isCrit || beat.shieldBroken || beat.vehicleBroken) amp = Math.max(amp, 3);
      if (amp > 0) {
        const isNarrowView = Boolean(metrics.isNarrow || isCompactStage);
        const maxShakeX = isNarrowView ? (beat.killed ? 4 : (isCrit || beat.shieldBroken ? 3 : 2)) : (beat.killed ? 6 : (isCrit || beat.shieldBroken ? 5 : 4));
        const maxShakeY = isNarrowView ? 1 : 2;
        shakeX = K.clamp(Math.round(Math.sin(simMs * 0.46) * amp * moveScale * dec), -maxShakeX, maxShakeX);
        shakeY = amp >= 3 ? K.clamp(Math.round(-Math.min(2, amp * 0.5) * moveScale * dec), -maxShakeY, maxShakeY) : 0;
      }
    }

    // === Layer 1 · HD-2D 四层背景 ===
    const bgCv = K.getBakedBg(vw, vh, ctx5.biome, ctx5.atmo, ctx5.indoor, ctl5.seed, pal, fxState?.paletteId || K.prefs.paletteId);
    if (bgCv) vCtx.drawImage(bgCv, 0, 0);
    else { vCtx.fillStyle = pal.K0; vCtx.fillRect(0, 0, vw, vh); }

    // === Layer 2 · 地面交互层（焦痕 / 后景危险区） ===
    drawGroundScars(vCtx, data, rawIdx, beatT, allyPos, foePos, pal);
    drawFieldHazards(vCtx, activeHazards, allyPos, foePos, tSec, pal, 'back');

    // === Layer 3 · 后景自然氛围层（地平薄雾 + 局部蓄力/施法自然光环，已彻底移除旧示波器） ===
    const matElemRamp = resolveElemRamp(rec.material, pal, tone);
    let atmoFocus = null;
    if (inActive) {
      if (beat.isSelf || beat.isAssist) {
        const isSh = beat.defenseEvent === 'support_shield';
        atmoFocus = { active: true, mode: 'support', focusX: defPos.x, focusY: defPos.y, windP: K.clamp(beatT / Math.max(0.1, hitCut), 0, 1), intensity: 0.65, ramp: isSh ? resolveElemRamp('cryo_shard', pal, pal.CYAN) : resolveElemRamp(rec.material === 'holy_light' ? 'holy_light' : 'caustic_mist', pal, pal.GREEN) };
      } else if (beatT < hitCut) {
        atmoFocus = { active: true, mode: 'windup', focusX: atkPos.x, focusY: atkPos.y, windP: K.clamp(beatT / Math.max(0.05, hitCut), 0, 1), intensity: 0.45 + (I.tier >= 2 ? 0.30 : 0.10), ramp: beat.trueDmg ? resolveElemRamp('shadow_void', pal, pal.VIOLET) : matElemRamp };
      } else if (!isNoHit && beatT < hitCut + 0.30) {
        atmoFocus = { active: true, mode: 'impact', focusX: defPos.x, focusY: defPos.y, intensity: 0.60 * (1 - (beatT - hitCut) / 0.30), ramp: matElemRamp };
      }
    }
    V.drawHd2dAtmosphere(vCtx, vw, vh, horizonY, ctx5, tSec, pal, atmoFocus);

    const getPose = (side, idx, unit) => {
      const isLow = unit.baselineLow; const p = { dx: 0, liftY: isLow ? 1 : 0, hitFlash: false, flashHex: null, isActive: false, afterDx: null, breath: Math.floor(tSec * (isLow ? 4.2 : 2.2) + idx) % 2 === 0 ? 0 : 1, glintPulse: Math.floor(tSec * 3.4 + (unit.seed & 7)) % 5 === 0, healSweepP: -1 };
      if (!inActive) return p;
      const atkPreHp = side === 'ally' ? beat.pre.allyHp[idx] : beat.pre.foeHp[idx];
      const isAtk = (!beat.isDotTick && beat.side === side && beat.atkIdx === idx && atkPreHp > 0);
      const isDef = (!beat.isSelf && beat.targetSide === side && beat.targetIdxs.includes(idx));
      const uDir = side === 'ally' ? 1 : -1;
      if (isAtk) {
        p.isActive = true; p.breath = 0;
        if (beat.isSelf && beat.defenseEvent === 'support_heal') { p.healSweepP = K.clamp((beatT - 0.16) / 0.60, 0, 1); return p; }
        const isMelee = ['close_slash', 'cross_slash', 'linear_thrust', 'rapier_thrust', 'point_burst', 'hammer_smash', 'shadow_rend'].includes(rec.trajectory);
        const isHighDrop = rec.modifier === 'high_drop', isLowSweep = rec.modifier === 'low_sweep';
        const rawLunge = (beat.isSelf || beat.isAssist) ? 3 : ((isMelee ? (unit.isSwarm ? 9 : 14) : 4) + (isLowSweep ? 4 : 0));
        const lunge = Math.max(2, Math.round(rawLunge * moveScale));
        const backStep = Math.max(1, Math.round(4 * moveScale));
        if (beatT < cad.windEnd) {
          const k = K.easeInQuad(beatT / Math.max(0.05, cad.windEnd));
          p.dx = -Math.round(k * backStep) * uDir;
          if (isHighDrop) p.liftY = -Math.round(k * 9 * moveScale);
          else if (isLowSweep) p.liftY = Math.round(k * 2);
        } else if (beatT < hitCut + 0.24) {
          const k = K.easeOutExpo(K.clamp((beatT - cad.windEnd) / 0.16, 0, 1));
          p.dx = Math.round(K.lerp(-backStep, lunge, k)) * uDir;
          p.liftY = isHighDrop ? -Math.round(K.lerp(11 * moveScale, 0, k)) : (isLowSweep ? 2 : -Math.round(Math.sin(k * Math.PI * 0.65) * 4 * moveScale));
          p.afterDx = Math.round(p.dx * 0.45);
        } else if (beatT < 0.88) {
          const k = K.easeOutCubic(K.clamp((beatT - (hitCut + 0.24)) / 0.20, 0, 1));
          p.dx = Math.round(K.lerp(lunge, 0, k)) * uDir;
        }
      }
      if (isDef && beat.isAssist && beatT >= hitCut) { p.healSweepP = K.clamp((beatT - hitCut) / 0.45, 0, 1); return p; }
      if (isDef && !beat.isAssist && beatT >= hitCut && beatT <= 0.90) {
        const hp = K.clamp((beatT - hitCut) / 0.44, 0, 1);
        if (isNoHit) {
          if (isFumble) p.dx = 0;
          else if (beat.missKind === 'deflect') p.dx = hp < 0.35 ? uDir : 0;
          else { const sl = Math.round(Math.max(4, 10 * moveScale) * Math.sin(hp * Math.PI)); p.dx = -sl * uDir; p.liftY = -2; p.afterDx = Math.round(-sl * 0.4 * uDir); }
        } else if (beat.fullAbsorb || beat.isControl) {
          p.dx = -Math.round(Math.max(2, 3 * moveScale) * Math.sin(hp * Math.PI)) * uDir;
        } else {
          const wKnock = beat.artifact?.weaponWeight === 'heavy' ? 2 : (beat.artifact?.weaponWeight === 'light' ? -1 : 0);
          const knock = Math.max(1, Math.round((I.knock + wKnock) * moveScale * K.easeOutCubic(Math.min(1, hp * 1.6)) * (1 - Math.max(0, (hp - 0.58) / 0.42))));
          p.dx = -knock * uDir; p.liftY = (I.lift > 0 && hp < 0.34) ? -Math.max(1, Math.round(I.lift * moveScale)) : 0;
          // 分档受击闪白（轻 0.04 / 标准 0.06 / 重击 0.08 / 暴击破盾斩杀 0.11 且支持白→金/青色相闪回）
          const flashAge = beatT - hitCut;
          const isBigFlash = beat.killed || isCrit || beat.shieldBroken || beat.vehicleBroken;
          const flashDur = isBigFlash ? 0.11 : (I.tier >= 2 || beat.trueDmg ? 0.08 : (I.tier >= 1 ? 0.06 : 0.04));
          if (flashAge >= 0 && flashAge <= flashDur) {
            p.hitFlash = true;
            if (isBigFlash && flashAge > 0.045) {
              p.flashHex = beat.shieldBroken ? pal.CYAN.hi : (beat.trueDmg ? pal.VIOLET.hi : pal.GOLD.hi);
            } else {
              p.flashHex = pal.K3;
            }
          }
        }
      }
      return p;
    };

    const clampUnitX = (rawX, halfW) => {
      if (typeof K.clampToSafeBox === 'function') {
        return Math.round(K.clampToSafeBox(rawX, safeBox.y1, halfW, 0, safeBox).x);
      }
      const lo = Math.min(safeBox.x0 + halfW, vw * 0.5);
      const hi = Math.max(safeBox.x1 - halfW, vw * 0.5);
      return K.clamp(Math.round(rawX), lo, hi);
    };

    // === Layer 4 · 立牌与角色主体层（按 y 纵深排序） ===
    const drawQueue = [];
    ros5.allies.forEach((u, i) => drawQueue.push({ u, idx: i, pos: allyPos[i], hp: snap.allyHp[i], sh: snap.allySh[i], vh: snap.allyVh[i], killedHere: beat.targetSide === 'ally' && beat.killedIdxs.includes(i), pose: getPose('ally', i, u) }));
    ros5.foes.forEach((u, i) => drawQueue.push({ u, idx: i, pos: foePos[i], hp: snap.foeHp[i], sh: snap.foeSh[i], vh: snap.foeVh[i], killedHere: beat.targetSide === 'foe' && beat.killedIdxs.includes(i), pose: getPose('foe', i, u) }));
    drawQueue.sort((a, b) => a.pos.y - b.pos.y);

    WA.invoke('drawStageBackdrop', vCtx, { vw, vh, horizonY, tSec, pal, K, data });
    for (const item of drawQueue) {
      let ditherLv = 16, isDowned = false;
      if (item.hp <= 0) {
        if (item.u.zeroHpBehavior === 'downed') { ditherLv = 9; isDowned = true; }
        else if (inActive && item.killedHere && beatT >= hitCut) { ditherLv = Math.round((1 - K.clamp((beatT - hitCut) / 0.36, 0, 1)) * 14); }
        else ditherLv = 0;
      }
      const uHalfW = item.pos.halfW || getUnitHalfWidth(item.u, isCompactStage);
      const drawX = clampUnitX(item.pos.x + item.pose.dx, uHalfW);
      const isDefSwarm = (item.u.isSwarm && !beat.isSelf && !beat.isAssist && beat.targetSide === item.u.side && beat.defIdx === item.idx);
      const casualtyAnimP = (inActive && isDefSwarm && beat.swarmLoss > 0 && beatT >= hitCut) ? K.clamp((beatT - hitCut) / 0.38, 0, 1) : 0;
      if (item.pose.afterDx !== null && ditherLv >= 16) {
        const afterX = clampUnitX(item.pos.x + item.pose.afterDx, uHalfW);
        drawHeavyCarvedToken(vCtx, item.u, afterX, item.pos.y, item.hp, item.sh, item.vh, pal, { ditherLv: 6, liftY: item.pose.liftY, tSec, compact: isCompactStage, unitIdx: item.idx });
      }
      const _atkKick = (item.pose.isActive && inActive && beatT >= cad.windEnd && beatT <= hitCut + 0.28) ? Math.sin(K.clamp((beatT - cad.windEnd) / Math.max(0.1, hitCut + 0.28 - cad.windEnd), 0, 1) * Math.PI) : 0;
      drawHeavyCarvedToken(vCtx, item.u, drawX, item.pos.y, item.hp, item.sh, item.vh, pal, {
        bankOverlays, strikeKick: _atkKick, compact: isCompactStage, unitIdx: item.idx,
        ditherLv, isDowned, tSec, hitFlash: item.pose.hitFlash, flashHex: item.pose.flashHex, isActive: item.pose.isActive,
        liftY: item.pose.liftY, breath: item.pose.breath, glintPulse: item.pose.glintPulse,
        healSweepP: item.pose.healSweepP, healTone: tone, casualtyAnimP, casualtyCount: beat.swarmLoss
      });
      if (item.pose.isActive && ditherLv >= 16 && !isDowned) {
        // CQ 当前行动单位头顶跳动像素指针对（▼）+ 脚下高亮踏盘
        const bob = Math.floor(tSec * 7) % 2;
        const ax = drawX, ay = Math.max(6, Math.round(item.pos.y - (isCompactStage ? 44 : 49) + item.pose.liftY + bob));
        const aCol = item.u.side === 'foe' ? pal.RED : tone;
        vCtx.fillStyle = pal.K0; vCtx.fillRect(ax - 3, ay - 1, 7, 3); vCtx.fillRect(ax - 2, ay + 2, 5, 2); vCtx.fillRect(ax - 1, ay + 4, 3, 1);
        vCtx.fillStyle = aCol.hi; vCtx.fillRect(ax - 2, ay, 5, 1); vCtx.fillRect(ax - 1, ay + 1, 3, 1);
        vCtx.fillStyle = pal.K3; vCtx.fillRect(ax, ay + 2, 1, 1);
        K.fillBayer(vCtx, Math.max(2, ax - 14), Math.round(item.pos.y) - 1, 28, 2, 10, aCol.mid);
      }
      if (ditherLv >= 16) WA.invoke('drawUnitOverlay', vCtx, { unit: item.u, cx: drawX, groundY: item.pos.y + item.pose.liftY, hp: item.hp, isActive: item.pose.isActive, tSec, pal, K });
    }

    drawFieldHazards(vCtx, activeHazards, allyPos, foePos, tSec, pal, 'front');

    // === Layer 5 · CQ 武器与招式特效层 & Layer 6a · 属性碎晶/冲击反馈数据 ===
    let impactVignetteCfg = null;
    if (inActive) {
      const fxCoord = { fromX: atkPos.x, fromY: atkPos.y, targetX: defPos.x, targetY: defPos.y };
      const customHandled = WA.invoke('drawCustomFx', vCtx, { vw, vh, beat, beatT, fx: fxCoord, pal, tone, tSec, K }) === true;
      if (!customHandled) {
        const wMul = beat.artifact?.weaponWeight === 'heavy' ? 1.12 : (beat.artifact?.weaponWeight === 'light' ? 0.90 : 1.0);
        const stageFxScale = K.clamp(0.72 + 0.28 * moveScale, 0.72, 1.0);
        const sc = ((isNoHit || beat.fullAbsorb) ? 0.80 : I.scale) * wMul * stageFxScale;
        const isHeavy = !isNoHit && !beat.fullAbsorb && I.tier >= 2;
        const windP = beatT < cad.windEnd ? K.clamp(beatT / Math.max(0.05, cad.windEnd), 0, 1) : -1;
        const preP = beatT < hitCut ? K.clamp((beatT - 0.08) / Math.max(0.08, hitCut - 0.08), 0, 1) : 1;

        renderWindup(vCtx, vw, rec.windup, windP, beat, fxCoord, pal, tone, sc);
        if (beat.isActiveSkill && windP > 0.05 && windP < 1) {
          evalConvergeMotes(vCtx, fxCoord.fromX, fxCoord.fromY - 22, windP, 10, beat.beatSeed ^ 0x51a, pal, ctx5.worldDomain === 'fantasy' ? matElemRamp : pal.GOLD, Math.round(14 * sc));
        }

        if (beat.isMultiHit && !isNoHit && !beat.fullAbsorb && !beat.isSelf && !beat.isAssist) {
          const marks = [hitCut - 0.08, hitCut + 0.08, hitCut + 0.24].map(v => K.clamp(v, 0.16, 0.78));
          marks.forEach((m, k) => {
            const mp = (beatT >= m && beatT <= m + 0.24) ? K.clamp((beatT - m) / 0.24, 0, 1) : -1;
            if (mp >= 0) {
              const subFx = { fromX: fxCoord.fromX, fromY: fxCoord.fromY, targetX: fxCoord.targetX + (k - 1) * 5, targetY: fxCoord.targetY + (k % 2 === 0 ? -3 : 4) };
              renderTrajectoryWithMaterial(vCtx, vw, rec.trajectory, rec.material, mp, 1, beat, subFx, pal, matElemRamp, sc * (k === marks.length - 1 ? 1.04 : 0.78), k === marks.length - 1 && isHeavy, false, vfxOverlays);
              renderImpact(vCtx, rec.impact, rec.material, mp, beat, subFx, pal, matElemRamp, sc * (k === marks.length - 1 ? 0.96 : 0.78), k === marks.length - 1 && isHeavy);
            }
          });
          renderAftermath(vCtx, rec.aftermath, beatT >= hitCut ? (beatT - hitCut) * 1.05 : -1, beat, fxCoord, pal, matElemRamp, I.debris);
        } else {
          const targets = (beat.isAoe && targetPositions.length > 1) ? targetPositions : [{ x: fxCoord.targetX, y: fxCoord.targetY, delay: 0 }];
          targets.forEach((tp, idx) => {
            const tShift = beatT - (tp.delay || 0);
            const actP = (tShift >= hitCut - 0.02 && tShift <= hitCut + cad.actDur) ? K.clamp((tShift - (hitCut - 0.02)) / cad.actDur, 0, 1) : -1;
            const impAge = tShift >= hitCut ? (tShift - hitCut) * 1.05 : -1;
            const subFx = { fromX: fxCoord.fromX, fromY: fxCoord.fromY, targetX: tp.x, targetY: tp.y };
            renderTrajectoryWithMaterial(vCtx, vw, rec.trajectory, rec.material, actP, preP, beat, subFx, pal, matElemRamp, targets.length > 1 ? sc * 0.88 : sc, isHeavy, isNoHit, vfxOverlays);
            if (!isNoHit && !beat.fullAbsorb && !beat.isSelf && !beat.isAssist) {
              renderImpact(vCtx, rec.impact, rec.material, actP, beat, subFx, pal, matElemRamp, targets.length > 1 ? sc * 0.88 : sc, isHeavy && idx === 0);
            }
            renderAftermath(vCtx, rec.aftermath, impAge, beat, subFx, pal, matElemRamp, (isNoHit || beat.fullAbsorb || beat.isSelf || beat.isAssist || beat.isControl) ? 0 : Math.floor(I.debris / targets.length));
          });
        }
        drawDefenseOverlayVfx(vCtx, beat, beatT, hitCut, fxCoord, pal);

        // === Layer 6a · 八方旅人式冲击反馈（属性碎晶/双层爆环 + 主画布电影暗角聚光与克制遮幅参数） ===
        const isExecuteEmph = beat.killed || I.tier >= 3;
        const isBreakEmph = beat.shieldBroken || beat.vehicleBroken;
        const isClimax = isExecuteEmph || isBreakEmph || isCrit;
        const isHeavyEmph = I.tier >= 2 || beat.isAoe || beat.trueDmg;
        const isStdEmph = I.tier >= 1;
        const enableFrameBreak = ctl5.enableFrameBreak !== undefined ? ctl5.enableFrameBreak : K.prefs.enableFrameBreak;
        if (enableFrameBreak && !isNoHit && !beat.fullAbsorb && !beat.isSelf && !beat.isAssist && (isClimax || isHeavyEmph || isStdEmph)) {
          const emphDur = isExecuteEmph ? 0.42 : (isClimax ? 0.34 : (isHeavyEmph ? 0.28 : 0.20));
          if (beatT >= hitCut && beatT < hitCut + emphDur) {
            const ep = K.clamp((beatT - hitCut) / emphDur, 0, 1);
            const fadeOut = ep > 0.60 ? (1 - (ep - 0.60) / 0.40) : 1;
            const ramp = beat.vehicleBroken
              ? resolveElemRamp('holy_light', pal, pal.GOLD)
              : (beat.shieldBroken
                ? resolveElemRamp('cryo_shard', pal, pal.CYAN)
                : (beat.trueDmg ? resolveElemRamp('shadow_void', pal, pal.VIOLET) : matElemRamp));
            const vigMax = isExecuteEmph ? 0.45 : ((isCrit || isBreakEmph) ? 0.36 : (isHeavyEmph ? 0.24 : 0.12));
            const letterboxAmt = (isExecuteEmph || isBreakEmph || isCrit)
              ? K.easeOutCubic(Math.min(1, ep * 3.5)) * fadeOut
              : 0;
            impactVignetteCfg = {
              vigAlpha: vigMax * fadeOut,
              letterboxAmt,
              focusVx: defPos.x,
              focusVy: defPos.y - 20,
              ramp
            };
            if (isClimax) {
              const snapDir = defPos.x >= atkPos.x ? 1 : -1;
              const epicClamp = typeof K.clampToSafeBox === 'function'
                ? K.clampToSafeBox(defPos.x, defPos.y - 20, 10, 10, safeBox)
                : { x: K.clamp(Math.round(defPos.x), 14, vw - 14), y: K.clamp(Math.round(defPos.y - 20), 14, vh - 14) };
              V.drawElementalShatterShards(vCtx, vw, vh, Math.round(epicClamp.x), Math.round(epicClamp.y), snapDir, ep, beat.beatSeed, moveScale, ramp, isExecuteEmph);
            }
          }
        }
      }
    }
    K.drawWeather(vCtx, vw, vh, ctx5.weather, tSec, ctl5.seed, pal, ctl5.perfTier);

    // 原生像素层 HUD（集群 XN 角标 + 像素点阵数值/5x5徽记 + 像素封缄印，0伤绝不画 -0）
    for (const item of drawQueue) {
      if (!item.u.isSwarm || item.hp <= 0) continue;
      const liveCnt = Math.max(1, Math.ceil((item.hp / Math.max(1, item.u.maxHp)) * Math.max(3, item.u.countMax)));
      const isCol = item.u.swarmState === 'collapsed' || (item.hp / Math.max(1, item.u.maxHp)) <= 0.35;
      const tag = `X${liveCnt}`;
      const tw = K.measurePixelText(tag, 1) + 4;
      const uHalfW = item.pos.halfW || getUnitHalfWidth(item.u, isCompactStage);
      const drawX = clampUnitX(item.pos.x + item.pose.dx, uHalfW);
      const bx = K.clamp(Math.round(drawX + (item.u.side === 'foe' ? 6 : -14)), 2, vw - tw - 2);
      const by = Math.max(6, Math.round(item.pos.y - (isCompactStage ? 42 : 47) + item.pose.liftY));
      vCtx.fillStyle = pal.K0; vCtx.fillRect(bx - 1, by - 1, tw + 2, 9);
      vCtx.fillStyle = isCol ? pal.RED.mid : pal.GOLD.mid; vCtx.fillRect(bx, by, tw, 1); vCtx.fillRect(bx, by + 6, tw, 1);
      vCtx.fillStyle = pal.K0; vCtx.fillRect(bx, by + 1, tw, 5);
      K.drawPixelText(vCtx, tag, bx + tw / 2, by + 3.5, isCol ? pal.RED.hi : pal.GOLD.hi, isCol ? pal.RED.mid : pal.K3, pal.K0, 1, 'center');
    }

    if (inActive && beatT >= hitCut && beatT <= 0.94) {
      const popT = K.clamp((beatT - hitCut) / 0.48, 0, 1);
      // CQ 弹性上冲滞空飘字曲线（速升、滞空易读、微回落，避免生硬抛物掉回立牌）
      const lift = Math.round(popT < 0.24 ? K.easeOutExpo(popT / 0.24) * 10 : (10 - K.easeInQuad((popT - 0.24) / 0.76) * 3));
      const px = K.clamp(Math.round(defPos.x), Math.min(22, safeBox.x0 + 12), Math.max(22, vw - 22));
      const py = K.clamp(Math.round(defPos.y - (isCompactStage ? 38 : 44) - lift), 12, vh - 14);

      if (beat.isMultiHit && !isNoHit && !beat.fullAbsorb && !beat.isSelf && !beat.isAssist && beat.multiParts.length > 1) {
        const marks = [hitCut - 0.08, hitCut + 0.08, hitCut + 0.24].map(v => K.clamp(v, 0.16, 0.78));
        marks.forEach((mk, k) => {
          if (beatT < mk || beatT > mk + 0.34) return;
          const pt = K.clamp((beatT - mk) / 0.34, 0, 1);
          const mx = K.clamp(Math.round(defPos.x + (k - 1) * Math.round(10 * moveScale)), 16, vw - 16);
          const my = K.clamp(Math.round(defPos.y - 36 - k * 4 - Math.sin(pt * Math.PI) * 5), 12, vh - 12);
          K.drawPixelText(vCtx, `-${beat.multiParts[k]}`, mx, my, pal.K3, k === marks.length - 1 ? tone.hi : tone.mid, pal.K0, 1, 'center');
        });
      } else if (beat.spawnedHazard && beat.dmg === 0) {
        K.drawPixelSeal(vCtx, 'FIELD', px, py, popT, pal, pal.GOLD);
      } else if (beat.isControl) {
        K.drawPixelIcon5(vCtx, 'cc', px - 13, py - 2, pal.K3, pal.GOLD.hi, pal.K0);
        K.drawPixelText(vCtx, 'LOCK', px + 4, py, pal.K3, pal.GOLD.hi, pal.K0, 1, 'center');
      } else if (beat.defenseEvent === 'warp_apply') {
        K.drawPixelIcon5(vCtx, 'warp', px - 13, py - 2, pal.K3, pal.VIOLET.hi, pal.K0);
        K.drawPixelText(vCtx, 'WARP', px + 4, py, pal.K3, pal.VIOLET.hi, pal.K0, 1, 'center');
      } else if (beat.defenseEvent === 'support_shield') {
        K.drawPixelIcon5(vCtx, 'shield', px - 13, py - 2, pal.K3, pal.CYAN.hi, pal.K0);
        K.drawPixelText(vCtx, `+${beat.dmg}`, px + 4, py, pal.K3, pal.CYAN.hi, pal.K0, 1, 'center');
      } else if (beat.defenseEvent === 'support_heal') {
        K.drawPixelIcon5(vCtx, 'heal', px - 13, py - 2, pal.K3, pal.GREEN.hi, pal.K0);
        K.drawPixelText(vCtx, `+${beat.dmg}`, px + 4, py, pal.K3, pal.GREEN.hi, pal.K0, 1, 'center');
      } else if (isMiss) {
        const mLbl = beat.missKind === 'deflect' ? 'GUARD' : (beat.missKind === 'resist' ? 'RESIST' : 'MISS');
        const mCol = beat.missKind === 'deflect' ? pal.GOLD.hi : (beat.missKind === 'resist' ? pal.CYAN.hi : pal.K2);
        K.drawPixelText(vCtx, mLbl, px, py, pal.K3, mCol, pal.K0, 1, 'center');
      } else if (beat.outcome === 'fumble') {
        K.drawPixelText(vCtx, 'FAIL', px, py, pal.K3, pal.RED.mid, pal.K0, 1, 'center');
      } else if (beat.fullAbsorb) {
        K.drawPixelIcon5(vCtx, 'shield', px - 13, py - 2, pal.K3, pal.CYAN.hi, pal.K0);
        K.drawPixelText(vCtx, `-${beat.shieldAbsorb || beat.vehicleAbsorb}`, px + 4, py, pal.CYAN.hi, pal.CYAN.mid, pal.K0, 1, 'center');
      } else if (beat.dmg > 0) {
        const numStr = `-${beat.dmg}`;
        const bigScale = (!isCompactStage && (isCrit || I.tier >= 3)) ? 2 : 1;
        const numW = K.measurePixelText(numStr, bigScale);
        const halfW = Math.ceil(numW / 2);
        const leftExt = halfW + ((beat.trueDmg || isCrit) ? 9 : 2);
        const rightExt = halfW + 2;
        const halfH = Math.ceil((5 * bigScale) / 2) + 2;
        const minNumX = safeBox.x0 + leftExt;
        const maxNumX = safeBox.x1 - rightExt;
        const numPx = minNumX <= maxNumX ? K.clamp(Math.round(defPos.x), minNumX, maxNumX) : Math.round((safeBox.x0 + safeBox.x1) * 0.5);
        const numPy = K.clamp(py, Math.max(12, safeBox.y0 + halfH), Math.max(12, safeBox.y1 - halfH));
        if (isCrit && popT < 0.45) {
          K.drawPixelSpark(vCtx, numPx, numPy, Math.round(9 * moveScale * (1 - popT)), pal.GOLD.hi, pal.K0);
        }
        if (beat.trueDmg) K.drawPixelIcon5(vCtx, 'true_d', numPx - halfW - 8, numPy - 2, pal.K3, pal.VIOLET.hi, pal.K0);
        else if (isCrit) K.drawPixelIcon5(vCtx, 'crit', numPx - halfW - 8, numPy - 2, pal.K3, tone.hi, pal.K0);
        K.drawPixelText(vCtx, numStr, numPx, numPy, pal.K3, beat.trueDmg ? pal.VIOLET.hi : ((isCrit || I.tier >= 2) ? tone.hi : tone.mid), pal.K0, bigScale, 'center');
      } else {
        K.drawPixelText(vCtx, 'FX', px, py, pal.K3, tone.hi, pal.K0, 1, 'center');
      }

      if (beatT >= hitCut + 0.16) {
        const sp = K.clamp((beatT - (hitCut + 0.16)) / 0.24, 0, 1);
        const sealY = Math.round(vh * 0.50);
        if (beat.killed) K.drawPixelSeal(vCtx, beat.zeroHpBehavior === 'downed' ? 'DOWN' : 'KO', vw * 0.5, sealY, sp, pal, tone);
        else if (beat.vehicleBroken) K.drawPixelSeal(vCtx, 'ARMOR', vw * 0.5, sealY, sp, pal, pal.GOLD);
        else if (beat.shieldBroken) K.drawPixelSeal(vCtx, 'BREAK', vw * 0.5, sealY, sp, pal, pal.CYAN);
        else if (beat.trueDmg) K.drawPixelSeal(vCtx, isCrit ? 'TRUE CRIT' : 'TRUE', vw * 0.5, sealY, sp, pal, pal.VIOLET);
        else if (isCrit) K.drawPixelSeal(vCtx, 'CRIT', vw * 0.5, sealY, sp, pal, tone);
      }
    }

    const { w, h } = rect, dw = vw * 2, dh = vh * 2, ox = Math.floor((w - dw) / 2), oy = Math.floor((h - dh) / 2);
    const mainSafeRect = { x0: ox + 2, y0: oy + 2, x1: ox + dw - 2, y1: oy + dh - 2 };
    ctx.fillStyle = pal.K0; ctx.fillRect(0, 0, w, h);
    ctx.save(); ctx.translate(shakeX * 2, shakeY * 2); ctx.imageSmoothingEnabled = false;
    ctx.drawImage(vCanvas, 0, 0, vw, vh, ox, oy, dw, dh);
    if (bankOverlays.length > 0) {
      for (const ov of bankOverlays) {
        try {
          const sx = ox + ov.slotX * 2, sy = oy + ov.slotY * 2;
          const allowOverflow = Boolean(ov.entry.meta?.overflow);
          ctx.save();
          if (!allowOverflow) {
            ctx.beginPath();
            ctx.rect(sx, sy, 40, 40);
            ctx.clip();
          }
          const _sprPhase = ov.downed ? 'downed' : (ov.hitFlash ? 'hit' : (ov.strikeKick > 0.05 ? 'attack' : 'idle'));
          const _sprProg = ov.downed ? 1 : (ov.hitFlash ? 0.25 : K.clamp(ov.strikeKick || 0, 0, 1));
          const maxBox = allowOverflow ? (isCompactStage ? 46 : 58) : 38;
          ov.entry.drawSprite(ctx, sx + 20, sy + 39, pal, ov.tone, {
            tSec, phase: _sprPhase, progress: _sprProg,
            breath: ov.breath || 0, strikeKick: ov.strikeKick || 0
          }, { maxDrawW: maxBox, maxDrawH: maxBox, hitFlash: ov.hitFlash, flipX: ov.isFoe, integerSnap: true, safeRect: allowOverflow ? mainSafeRect : null });
          ctx.restore();
        } catch (_) {}
      }
    }
    if (vfxOverlays.length > 0) {
      for (const ov of vfxOverlays) {
        try {
          if (ov.kind === 'weapon') drawCustomWeaponOverlay(ctx, ox, oy, ov);
          else if (ov.vfx) drawCustomVfxOverlay(ctx, ox, oy, dw, dh, ov);
        } catch (_) {}
      }
    }
    ctx.restore();

    // === Layer 6b · 主画布电影暗角聚光 + 克制高潮上下遮幅 ===
    if (impactVignetteCfg) {
      V.drawHd2dImpactVignette(ctx, w, h, ox + impactVignetteCfg.focusVx * 2, oy + impactVignetteCfg.focusVy * 2, impactVignetteCfg, pal);
    }

    // === Layer 7 · 清晰战况 HUD 层 ===
    ctx.save(); ctx.translate(shakeX, shakeY);
    const initTag = ctx5.round.initiativeLabel ? ` · ${ctx5.round.initiativeLabel}` : '';
    const cornerTxt = isCompactStage
      ? `${ctx5.round.roundTag} // ${ros5.allies.length}V${ros5.foes.length}${initTag}`
      : `${ctx5.round.roundTag} // ${ros5.allies.length}V${ros5.foes.length} · ${ctx5.worldDomainLabel}${initTag}`;
    const leftBadgeMaxW = Math.max(84, Math.floor(w * (isCompactStage ? 0.56 : 0.62)));
    const rightMetaMaxW = Math.max(54, Math.floor(w * (isCompactStage ? 0.36 : 0.34)));
    K.drawCornerBadge(ctx, cornerTxt, pal, tone, leftBadgeMaxW);
    K.drawComicText(ctx, `${ctx5.biomeLabel}·${ctx5.indoor ? '室内' : ctx5.atmoLabel}·${ctx5.weatherLabel}`, w - 6, 10, pal.K2, pal.K0, 'right', (isCompactStage ? '700 8px' : '700 8.5px') + ' "JetBrains Mono","PingFang SC",monospace', 2.0, rightMetaMaxW);

    const tickerStyle = fxState?.tickerStyle || 'tactical';
    if (inActive && beat.artifact) drawArtifactCutIn(ctx, beat, beatT, ox + atkPos.x * 2, oy + atkPos.y * 2, w, pal, tickerStyle === 'tactical' ? (isCompactStage ? 38 : 42) : 18, h);

    const actorShort = (beat.isDotTick ? beat.defName : beat.atkName || '').slice(0, 6);
    const moveShort = String(beat.move || '').slice(0, isCompactStage ? 10 : 12);
    let pillTxt = '';
    if (beat.killed) pillTxt = beat.zeroHpBehavior === 'downed' ? 'DOWN' : 'KO';
    else if (beat.isAssist) pillTxt = 'ASSIST';
    else if (beat.isControl) pillTxt = 'CC';
    else if (beat.defenseEvent === 'warp_apply') pillTxt = 'WARP';
    else if (beat.spawnedHazard) pillTxt = 'FIELD';
    else if (beat.outcome === 'crit') pillTxt = 'CRIT';
    else if (beat.outcome === 'miss') pillTxt = beat.missKind === 'deflect' ? 'GUARD' : (beat.missKind === 'resist' ? 'RESIST' : 'MISS');
    else if (beat.trueDmg) pillTxt = 'TRUE';
    else if (beat.isAoe) pillTxt = 'AOE';
    if (beat.roll?.advantageDelta > 0) pillTxt = pillTxt ? `ADV·${pillTxt}` : 'ADV+';
    else if (beat.roll?.advantageDelta < 0) pillTxt = pillTxt ? `DIS·${pillTxt}` : 'DIS-';

    if (tickerStyle === 'tactical') drawUpperPopoutSkillSlot(ctx, w, beat, beatIdx, totalBeats, beatT, inActive, pal, tone, actorShort, moveShort, pillTxt);
    else if (tickerStyle === 'float' && inActive && beatT >= 0.06 && beatT <= 0.78) {
      const floatW = Math.min(84, w - 12);
      const bx = K.clamp(Math.round(ox + atkPos.x * 2 - floatW * 0.5), 6, Math.max(6, w - floatW - 6)), by = Math.max(24, oy + atkPos.y * 2 - 96);
      ctx.fillStyle = pal.K0; ctx.fillRect(bx, by - 8, floatW, 15); ctx.strokeStyle = tone.mid; ctx.lineWidth = 1; ctx.strokeRect(bx + 0.5, by - 7.5, floatW - 1, 14);
      K.drawComicText(ctx, moveShort, bx + floatW * 0.5, by, tone.hi, pal.K0, 'center', '900 8.5px "JetBrains Mono","PingFang SC",monospace', 1.5, floatW - 6);
    } else {
      const progW = Math.max(2, Math.round((w - 28) * beatT));
      ctx.fillStyle = pal.K1; ctx.fillRect(0, h - 2, w - 26, 2); ctx.fillStyle = tone.mid; ctx.fillRect(0, h - 2, progW, 2);
    }
    ctx.restore();

    // 全屏闪光已移除，避免刺眼遮挡像素细节

    return {
      adapterLabel: ctx5.adapterLabel,
      worldDomainLabel: ctx5.worldDomainLabel,
      beatIdx, beatNum: beatIdx + 1, beatTotal: totalBeats, inActive, postImpact, snap, activeHazards,
      move: beat.move, weaponLabel: rec.weaponVariantLabel || beat.weaponVariantLabel || beat.weaponLabel, toneKey: beat.toneKey, actionTopology: beat.actionTopology,
      statusTag: beat.spawnedHazard ? beat.spawnedHazard.label : (beat.isControl ? beat.controlLabel : (beat.isAssist ? '友方支援' : I.label)),
      recipeLabels: rec.labels, routeTier: beat.routeTier || ''
    };
  }

  const clearCache = () => { K.clearBackdropCache(); K.releaseCanvas(_cqScratchCv); _cqScratchCv = null; _cqScratchImgData = null; _cqScratchW = 0; _cqScratchH = 0; if (_cqAssetRenderer) { try { if (typeof _cqAssetRenderer.dispose === 'function') _cqAssetRenderer.dispose(); } catch (_) {} _cqAssetRenderer = null; } };
  return { BIOME_KEYS, LABELS, CADENCE_PROFILES, createNonRepeatingDeck, normalizeData, getDurationMs, getPreviewMs, getTriggers, renderFrame, clearCache };
})(MONO_KERNEL, COMBAT_VFX_EXT, MVU_COMBAT_PARSER, WORLD_ADAPTERS, typeof ATOMIC_UTILS !== 'undefined' ? ATOMIC_UTILS : null);
