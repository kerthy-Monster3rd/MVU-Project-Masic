  // 分层可组合渲染管线（外部插件可通过 registerTheaterLayer 插入任意 zIndex 图层）
  const THEATER_LAYERS = new Map();
  const PixelTheaterHook = { hasCustom: false, version: 0, mount: null };

  function registerTheaterLayer(layerDef) {
    if (!layerDef || !layerDef.id || typeof layerDef.render !== 'function') return () => {};
    THEATER_LAYERS.set(layerDef.id, { zIndex: 50, ...layerDef });
    PixelTheaterHook.version += 1;
    scheduleScanAll(20);
    return () => {
      THEATER_LAYERS.delete(layerDef.id);
      PixelTheaterHook.version += 1;
      scheduleScanAll(20);
    };
  }

  function registerSpritePack(packId, spriteMap) {
    if (!packId || !isObj(spriteMap)) return () => {};
    SPRITE_PACKS.set(String(packId), spriteMap);
    PixelTheaterHook.version += 1;
    scheduleScanAll(20);
    return () => {
      SPRITE_PACKS.delete(String(packId));
      PixelTheaterHook.version += 1;
      scheduleScanAll(20);
    };
  }

  // 内置图层 1：HD-2D 2.5D 透视地板与氛围光背景
  THEATER_LAYERS.set('builtin_bg_hd2d', {
    id: 'builtin_bg_hd2d',
    zIndex: 10,
    render(ctx, st, scene) {
      const { w, h, frame } = st;
      const p = scene.palette;
      const atmo = scene.atmo || 'day';
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      if (atmo === 'dusk') {
        grad.addColorStop(0, '#1e1020');
        grad.addColorStop(0.54, '#5a2914');
        grad.addColorStop(1, '#1a120c');
      } else if (atmo === 'night') {
        grad.addColorStop(0, '#040716');
        grad.addColorStop(0.56, '#0d1a38');
        grad.addColorStop(1, '#050a14');
      } else if (atmo === 'war') {
        grad.addColorStop(0, '#1a060b');
        grad.addColorStop(0.56, p.bgBot);
        grad.addColorStop(1, p.floor);
      } else {
        grad.addColorStop(0, p.bgTop);
        grad.addColorStop(0.58, p.bgBot);
        grad.addColorStop(1, p.floor);
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // 夜空星辰 / 黄昏落日体积光点
      const sdSky = scene.seed || 1;
      if (atmo === 'night') {
        for (let i = 0; i < 8; i++) {
          const sx = (i * 41 + (sdSky % 59)) % w;
          const sy = 5 + ((i * 17 + (sdSky >> 2)) % Math.max(12, Math.round(h * 0.42)));
          ctx.fillStyle = ((frame + i) % 3 === 0) ? 'rgba(226,232,240,0.85)' : 'rgba(56,242,255,0.45)';
          ctx.fillRect(sx, sy, 2, 2);
        }
      } else if (atmo === 'dusk') {
        const sunX = Math.round(w * 0.78);
        const sunY = Math.round(h * 0.34);
        ctx.fillStyle = 'rgba(251,146,60,0.38)';
        ctx.beginPath(); ctx.arc(sunX, sunY, 12, 0, Math.PI * 2); ctx.fill();
      }

      // HD-2D 2.5D 透视地平线与景深网格
      const horizon = Math.round(h * 0.56);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(0, horizon, w, h - horizon);
      ctx.strokeStyle = p.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, horizon); ctx.lineTo(w, horizon);
      for (let i = 1; i <= 3; i++) {
        const y = horizon + Math.round((h - horizon) * (i * i) / 9);
        ctx.moveTo(0, y); ctx.lineTo(w, y);
      }
      const cx = w / 2;
      for (let k = -4; k <= 4; k++) {
        ctx.moveTo(cx + k * 24, horizon);
        ctx.lineTo(cx + k * 68, h);
      }
      ctx.stroke();

      // 文本驱动 HD-2D 远景剪影道具（按 propStyle + seed 动态排布，拒绝千篇一律）
      const sd = scene.seed || 1;
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      const propCount = 3 + (sd % 3);
      for (let i = 0; i < propCount; i++) {
        const pxPos = Math.round(((i + 0.5) / propCount) * w + (((sd >> (i * 3)) % 21) - 10));
        const ph = 16 + ((sd >> (i * 2)) % 14);
        if (scene.propStyle === 'forest') {
          ctx.fillRect(pxPos - 2, horizon - 8, 4, 8);
          ctx.fillRect(pxPos - 9, horizon - ph, 18, Math.max(6, ph - 8));
          ctx.fillRect(pxPos - 5, horizon - ph - 5, 10, 6);
        } else if (scene.propStyle === 'metro') {
          ctx.fillRect(pxPos - 10, horizon - ph - 4, 20, ph + 4);
          ctx.fillStyle = p.cyan;
          ctx.fillRect(pxPos - 6, horizon - ph, 3, 3);
          ctx.fillRect(pxPos + 2, horizon - ph + 6, 3, 3);
          ctx.fillStyle = 'rgba(0,0,0,0.34)';
        } else if (scene.propStyle === 'ruin') {
          ctx.fillRect(pxPos - 5, horizon - ph, 10, ph);
          ctx.fillRect(pxPos - 8, horizon - ph - 3, 16, 3);
        } else if (scene.propStyle === 'castle') {
          // R-3: 城垛塔楼与暖光窗格远景，接通 inferPropStyle('castle') 分支
          ctx.fillRect(pxPos - 9, horizon - ph, 18, ph);
          ctx.fillRect(pxPos - 10, horizon - ph - 4, 4, 4);
          ctx.fillRect(pxPos - 2, horizon - ph - 4, 4, 4);
          ctx.fillRect(pxPos + 6, horizon - ph - 4, 4, 4);
          ctx.fillStyle = p.gold;
          ctx.fillRect(pxPos - 3, horizon - Math.max(8, Math.round(ph * 0.62)), 2, 3);
          if (((sd >> i) & 1) === 1) ctx.fillRect(pxPos + 2, horizon - Math.max(6, Math.round(ph * 0.42)), 2, 3);
          ctx.fillStyle = 'rgba(0,0,0,0.34)';
        } else {
          ctx.fillRect(pxPos - 4, horizon - ph, 8, ph);
          ctx.fillRect(pxPos - 7, horizon - 3, 14, 3);
        }
      }

      // 呼吸光晕（模拟 HD-2D 体积光源，按场景类型变色）
      const pulse = 0.13 + 0.05 * Math.sin(frame * 0.65 + (sd % 7));
      const glowX = cx + ((sd % 29) - 14);
      const glow = ctx.createRadialGradient(glowX, horizon - 6, 4, glowX, horizon - 6, w * 0.44);
      const glowCol = scene.kind === 'combat'
        ? `rgba(255,46,85,${pulse})`
        : (scene.kind === 'character'
          ? (scene.meta?.isEnemy ? `rgba(255,46,85,${pulse + 0.04})` : `rgba(56,242,255,${pulse + 0.04})`)
          : (scene.kind === 'lvup'
            ? `rgba(192,132,252,${pulse + 0.05})`
            : (atmo === 'night'
              ? `rgba(96,165,250,${pulse + 0.03})`
              : (atmo === 'dusk' ? `rgba(245,158,11,${pulse + 0.05})` : `rgba(255,204,0,${pulse})`))));
      glow.addColorStop(0, glowCol);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
    }
  });

  // 共用多敌站位与目标解析（图层 2 角色与图层 3 特效同源，确保 2~3 敌坐标与受击震动精准对齐）
  function computeFoeLayout(foeActors, beatIdx, frame, w, baseY, sprH) {
    const count = foeActors.length;
    const foeBaseX = Math.round(w * (count > 1 ? 0.64 : 0.70));
    const foeStep = Math.round(sprH * 0.52);
    const offsets = count <= 1
      ? [[0, 0]]
      : (count === 2 ? [[0, -5], [foeStep, 4]] : [[-4, -6], [foeStep, 0], [Math.round(foeStep * 0.42), 7]]);
    const rawIdx = count > 0 ? (beatIdx % count) : 0;
    const isDefeatedAt = (i) => Boolean(foeActors[i] && foeActors[i].hpPct <= 0 && frame >= 4);
    let activeIdx = rawIdx;
    if (count > 0 && isDefeatedAt(activeIdx)) {
      const aliveIdx = foeActors.findIndex((_, i) => !isDefeatedAt(i));
      if (aliveIdx >= 0) activeIdx = aliveIdx;
    }
    const items = foeActors.map((actor, idx) => {
      const [ox, oy] = offsets[idx] || [0, 0];
      const baseX = Math.min(w - sprH - 4, foeBaseX + ox);
      const y = baseY + oy;
      return { actor, idx, ox, oy, baseX, y, isDefeated: isDefeatedAt(idx) };
    });
    const active = items[activeIdx] || { baseX: Math.min(w - sprH - 4, foeBaseX), y: baseY, oy: 0 };
    return { foeBaseX, activeIdx, items, active };
  }

  // 对称 3 友方站位与双向攻防解析（主角 + 至多 2 名伴随/造物，图层 2 与图层 3 同源）
  function computeAllyLayout(compActors, beat, beatIdx, frame, w, baseY, sprH) {
    const count = compActors.length;
    const heroBaseX = Math.round(w * (count >= 2 ? 0.27 : (count === 1 ? 0.23 : 0.20)));
    const step = Math.round(sprH * 0.72);
    const offsets = count <= 1
      ? [[-Math.round(sprH * 0.85), -4]]
      : [[-step, -6], [-Math.round(step * 1.65), 4]];
    const probe = String(beat?.move || '');
    const isDefeatedAt = (i) => Boolean(compActors[i] && compActors[i].hpPct <= 0 && frame >= 4);
    let activeCompIdx = 0;
    if (count > 1) {
      const matched = compActors.findIndex(a => a?.name && a.name.length >= 2 && probe.includes(a.name));
      activeCompIdx = matched >= 0 ? matched : (beatIdx % count);
      if (isDefeatedAt(activeCompIdx)) {
        const aliveIdx = compActors.findIndex((_, i) => !isDefeatedAt(i));
        if (aliveIdx >= 0) activeCompIdx = aliveIdx;
      }
    }
    let defenderCompIdx = -1;
    if (beat?.side === 'foe' && count > 0) {
      defenderCompIdx = compActors.findIndex(a => a?.name && a.name.length >= 2 && probe.includes(a.name));
    }
    const compItems = compActors.map((actor, idx) => {
      const [ox, oy] = offsets[idx] || [-step, 0];
      const baseX = Math.max(4, heroBaseX + ox);
      const y = baseY + oy;
      return { actor, idx, baseX, y, isDefeated: isDefeatedAt(idx) };
    });
    const activeComp = compItems[activeCompIdx] || { baseX: Math.max(4, heroBaseX - Math.round(sprH * 0.85)), y: baseY - 4 };
    const defenderX = (defenderCompIdx >= 0 && compItems[defenderCompIdx]) ? compItems[defenderCompIdx].baseX : heroBaseX;
    return { heroBaseX, compItems, activeCompIdx, activeComp, defenderCompIdx, defenderX };
  }

  // 内置图层 2：像素角色与道具立绘（根据文本 beat 动态位移与受击震动，严格每节拍 6 帧零相移）
  THEATER_LAYERS.set('builtin_mid_actors', {
    id: 'builtin_mid_actors',
    zIndex: 20,
    render(ctx, st, scene) {
      const { w, h, frame } = st;
      const p = scene.palette;
      const sprH = w < 290 ? 36 : 48;
      const halfSpr = Math.round(sprH / 2);
      const baseY = Math.round(h * 0.82) - sprH;
      const bob = (frame % 2 === 0) ? 0 : -2;
      // R-4: 文本哈希驱动非主角单位的 6 组协调 HD-2D 配色变体（主角锁定主题主色保持高辨识度）
      const sdAct = scene.seed || 1;
      const ALLY_TINTS = [p.cyan, '#60a5fa', '#34d399', '#a78bfa', '#38bdf8', '#2dd4bf'];
      const FOE_TINTS = [p.foe, '#f97316', '#e11d48', '#c026d3', '#ef4444', '#fb7185'];
      const TRIM_TINTS = [p.gold, '#f8fafc', '#fbbf24', '#38f2ff', '#c084fc', '#fb923c'];
      const mkCmap = (primaryCol, seedOffset = 0) => ({
        Y: TRIM_TINTS[(sdAct + seedOffset) % TRIM_TINTS.length],
        C: p.cyan, G: p.accent, R: primaryCol, P: primaryCol,
        W: '#e2e8f0', S: '#94a3b8', V: '#c084fc', T: '#f5e6d3',
        B: '#6b4226', O: '#d97706', D: '#1f2937', K: '#0b1116'
      });
      const cmapHero = { ...mkCmap(p.accent, 0), Y: p.gold, R: p.foe };
      const cmapAlly = mkCmap(ALLY_TINTS[sdAct % ALLY_TINTS.length], 1);
      const cmapFoeFor = (idx = 0) => mkCmap(FOE_TINTS[(sdAct + idx * 2) % FOE_TINTS.length], 2 + idx);
      const cmapFoe = cmapFoeFor(0);

      const beatSpan = 6;
      const activeBeatCount = Math.max(1, Math.min(6, scene.beats.length));
      const rawBeatIdx = Math.floor(frame / beatSpan);
      const inActiveBeat = rawBeatIdx < activeBeatCount;
      const beatIdx = Math.min(activeBeatCount - 1, rawBeatIdx);
      const beat = scene.beats[beatIdx] || scene.beats[0];
      const localPhase = frame % beatSpan;
      const isStrikeFrame = inActiveBeat && localPhase >= 1 && localPhase <= 3;

      const drawShadow = (cx, sy) => {
        ctx.fillStyle = 'rgba(0,0,0,0.48)';
        ctx.beginPath();
        ctx.ellipse(cx, sy + sprH + 2, Math.round(sprH * 0.52), 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
      };

      const makeAnimCtx = (actor, fallbackKey = 'hero') => ({
        frame,
        totalFrames: st.totalFrames || 12,
        isPaused: Boolean(st.isPaused),
        beat,
        actor,
        scene,
        fallbackMatrix: DEFAULT_SPRITES[actor?.sprite || fallbackKey] || DEFAULT_SPRITES[fallbackKey] || DEFAULT_SPRITES.hero
      });

      if (scene.kind === 'combat') {
        const heroActor = scene.actors.find(a => a.id === 'hero');
        const compActors = scene.actors.filter(a => a.side === 'ally' && a.id !== 'hero').slice(0, 2);
        const foeActors = scene.actors.filter(a => a.side === 'foe').slice(0, 3);
        const allyLayout = computeAllyLayout(compActors, beat, beatIdx, frame, w, baseY, sprH);
        const heroBaseX = allyLayout.heroBaseX;
        const isCompBeat = beat.side === 'ally' && Boolean(beat.isCompanion) && compActors.length > 0;
        // R-2: 补齐 fumble（大失败）物理演出：仅第 1 帧前冲、第 2 帧受挫后退、第 3 帧回稳，杜绝二次前冲抽搐
        const isImpactFrame = inActiveBeat && localPhase === 2;
        const isMissLike = beat.outcome === 'miss' || beat.outcome === 'fumble';
        const isFumble = beat.outcome === 'fumble';
        const isSelfSupport = beat.intent === 'heal' || (beat.intent === 'shield' && beat.dmgNum === 0);
        const isLungeFrame = isStrikeFrame && (!isFumble || localPhase === 1);
        const heroLunge = (!isSelfSupport && beat.side === 'ally' && !isCompBeat && isLungeFrame) ? (isFumble ? 10 : 16) : 0;
        const allyLunge = (!isSelfSupport && isCompBeat && isLungeFrame) ? (isFumble ? 12 : 20) : 0;
        const foeLunge = (!isSelfSupport && beat.side === 'foe' && isLungeFrame) ? (isFumble ? -10 : -16) : 0;
        const heroRecoil = (!isSelfSupport && beat.side === 'ally' && !isCompBeat && isFumble && isImpactFrame) ? -6 : 0;
        const allyRecoil = (!isSelfSupport && isCompBeat && isFumble && isImpactFrame) ? -6 : 0;
        const foeRecoil = (!isSelfSupport && beat.side === 'foe' && isFumble && isImpactFrame) ? 6 : 0;
        const foeShake = (!isSelfSupport && beat.side === 'ally' && !isMissLike && isImpactFrame) ? 5 : 0;
        const allyHitShake = (!isSelfSupport && beat.side === 'foe' && !isMissLike && isImpactFrame) ? -5 : 0;
        const foeDodge = (!isSelfSupport && beat.side === 'ally' && beat.outcome === 'miss' && isImpactFrame) ? 10 : 0;
        const allyHitDodge = (!isSelfSupport && beat.side === 'foe' && beat.outcome === 'miss' && isImpactFrame) ? -10 : 0;
        const heroIsDef = allyLayout.defenderCompIdx < 0;

        allyLayout.compItems.forEach(({ actor: cActor, idx: cIdx, baseX: cBaseX, y: cy, isDefeated }) => {
          const isActComp = !isDefeated && isCompBeat && cIdx === allyLayout.activeCompIdx;
          const isDefComp = !isDefeated && allyLayout.defenderCompIdx === cIdx;
          const ax = cBaseX + (isActComp ? (allyLunge + allyRecoil) : 0) + (isDefComp ? (allyHitShake + allyHitDodge) : 0);
          const cBob = isDefeated ? 0 : (((frame + cIdx) % 2 === 0) ? 0 : -2);
          const cmapComp = mkCmap(ALLY_TINTS[(sdAct + cIdx * 2) % ALLY_TINTS.length], 1 + cIdx);
          ctx.save();
          if (isDefeated) ctx.globalAlpha = 0.38;
          drawShadow(ax + halfSpr, cy);
          drawPixelSprite(ctx, resolveSprite(cActor.sprite || 'ally', cActor.archetype), ax, cy + cBob, sprH, cmapComp, false, makeAnimCtx(cActor, 'ally'));
          ctx.restore();
        });

        const hx = heroBaseX + heroLunge + heroRecoil + (heroIsDef ? (allyHitShake + allyHitDodge) : 0);
        drawShadow(hx + halfSpr, baseY);
        drawPixelSprite(ctx, resolveSprite(heroActor?.sprite || 'hero', heroActor?.archetype), hx, baseY + bob, sprH, cmapHero, false, makeAnimCtx(heroActor, 'hero'));

        const foeLayout = computeFoeLayout(foeActors, beatIdx, frame, w, baseY, sprH);
        foeLayout.items.forEach(({ actor: foeActor, idx: fIdx, ox, y: fy, isDefeated }) => {
          const isActFoe = !isDefeated && fIdx === foeLayout.activeIdx;
          const moveX = isDefeated ? 0 : (isActFoe ? (foeLunge + foeRecoil + foeShake + foeDodge) : 0);
          const fx = Math.min(w - sprH - 4, foeLayout.foeBaseX + ox + moveX);
          const foeBob = isDefeated ? 0 : (((frame + fIdx) % 2 === 0) ? -2 : 0);
          ctx.save();
          if (isDefeated) ctx.globalAlpha = 0.38;
          drawShadow(fx + halfSpr, fy);
          drawPixelSprite(ctx, resolveSprite(foeActor.sprite || 'foe', foeActor.archetype), fx, fy + foeBob, sprH, cmapFoeFor(fIdx), true, makeAnimCtx(foeActor, 'foe'));
          ctx.restore();
        });
      } else if (scene.kind === 'loot' || scene.kind === 'lvup') {
        const hx = Math.round(w * 0.30);
        const cx = Math.round(w * 0.62);
        const heroActor = scene.actors[0];
        drawShadow(hx + halfSpr, baseY);
        drawPixelSprite(ctx, resolveSprite(heroActor?.sprite || 'hero', heroActor?.archetype), hx, baseY + bob, sprH, cmapHero, false, makeAnimCtx(heroActor, 'hero'));
        const opened = frame >= 4;
        const shake = (!opened && frame % 2 === 1) ? 2 : 0;
        drawShadow(cx + halfSpr, baseY);
        const chestKey = opened ? 'chest_open' : 'chest_closed';
        drawPixelSprite(ctx, resolveSprite(chestKey), cx + shake, baseY, sprH, cmapHero, false, makeAnimCtx({ id: 'chest', sprite: chestKey }, chestKey));
      } else if (scene.kind === 'character') {
        const targetX = Math.round(w * 0.5) - halfSpr;
        const slideOffset = frame > 0 && frame < 5 ? Math.round((5 - frame) * 7) * (scene.meta?.isEnemy ? 1 : -1) : 0;
        const hx = targetX + slideOffset;
        drawShadow(hx + halfSpr, baseY);
        const act = scene.actors[0];
        const cmapTgt = scene.meta?.isEnemy ? cmapFoe : cmapAlly;
        const fallbackCharKey = scene.meta?.isEnemy ? 'foe' : 'ally';
        drawPixelSprite(ctx, resolveSprite(act?.sprite || fallbackCharKey, act?.archetype), hx, baseY + bob, sprH, cmapTgt, Boolean(scene.meta?.isEnemy), makeAnimCtx(act, fallbackCharKey));
      } else {
        // R-4: 非战检定按意图微位移/施法浮空，告别原地站桩
        const p4 = frame % 4;
        const checkDx = beat.intent === 'stealth'
          ? (p4 === 1 || p4 === 2 ? 3 : -2)
          : ((beat.intent === 'slash' || beat.intent === 'pierce' || beat.intent === 'strike')
            ? (p4 === 1 || p4 === 2 ? 5 : 0)
            : (beat.intent === 'observe' || beat.intent === 'social' ? (p4 === 2 ? 2 : 0) : 0));
        const checkDy = (beat.intent === 'cast' || beat.intent === 'heal') ? (p4 === 1 || p4 === 2 ? -3 : 0) : 0;
        const hx = Math.round(w * 0.5) - halfSpr + checkDx;
        drawShadow(hx + halfSpr, baseY);
        const act = scene.actors[0];
        drawPixelSprite(ctx, resolveSprite(act?.sprite || 'hero', act?.archetype), hx, baseY + bob + checkDy, sprH, act?.side === 'foe' ? cmapFoe : cmapHero, act?.side === 'foe', makeAnimCtx(act, 'hero'));
      }
    }
  });

  // 内置图层 3：文本驱动动态特效（斩击弧/突刺线/法阵/护盾/暴击数字/检定印记）
  THEATER_LAYERS.set('builtin_fx_vfx', {
    id: 'builtin_fx_vfx',
    zIndex: 30,
    render(ctx, st, scene) {
      const { w, h, frame } = st;
      const p = scene.palette;
      const beatSpan = 6;
      const activeBeatCount = Math.max(1, Math.min(6, scene.beats.length));
      const rawBeatIdx = Math.floor(frame / beatSpan);
      const inActiveBeat = rawBeatIdx < activeBeatCount;
      const beatIdx = Math.min(activeBeatCount - 1, rawBeatIdx);
      const beat = scene.beats[beatIdx] || scene.beats[0];
      const localPhase = frame % beatSpan;
      const midY = Math.round(h * 0.48);

      if (scene.kind === 'combat' && inActiveBeat && localPhase >= 1 && localPhase <= 3) {
        const sprH = w < 290 ? 36 : 48;
        const halfSpr = Math.round(sprH / 2);
        const baseY = Math.round(h * 0.82) - sprH;
        const compActors = scene.actors.filter(a => a.side === 'ally' && a.id !== 'hero').slice(0, 2);
        const foeActors = scene.actors.filter(a => a.side === 'foe').slice(0, 3);
        const allyLayout = computeAllyLayout(compActors, beat, beatIdx, frame, w, baseY, sprH);
        const foeLayout = computeFoeLayout(foeActors, beatIdx, frame, w, baseY, sprH);
        const heroCenterX = allyLayout.heroBaseX + halfSpr;
        const compCenterX = allyLayout.activeComp.baseX + halfSpr;
        const allyDefCenterX = allyLayout.defenderX + halfSpr;
        const foeCenterX = foeLayout.active.baseX + halfSpr;
        const targetX = beat.side === 'ally' ? foeCenterX : allyDefCenterX;
        const fromX = beat.side === 'ally' ? ((beat.isCompanion && compActors.length > 0) ? compCenterX : heroCenterX) : foeCenterX;
        const fxCol = beat.outcome === 'crit' ? p.gold : (beat.isCompanion ? p.cyan : (beat.side === 'ally' ? p.accent : p.foe));

        ctx.save();
        ctx.strokeStyle = fxCol;
        ctx.fillStyle = fxCol;
        ctx.lineWidth = 2;

        if (beat.intent === 'slash') {
          ctx.beginPath();
          ctx.arc(targetX, midY, 16 + localPhase * 2, -0.9, 1.1);
          ctx.stroke();
        } else if (beat.intent === 'pierce') {
          ctx.beginPath();
          ctx.moveTo(fromX, midY);
          ctx.lineTo(targetX, midY);
          ctx.stroke();
          ctx.fillRect(targetX - 3, midY - 3, 6, 6);
        } else if (beat.intent === 'cast') {
          ctx.strokeStyle = p.cyan;
          const r = 10 + localPhase * 3;
          ctx.beginPath();
          ctx.moveTo(targetX, midY - r); ctx.lineTo(targetX + r, midY);
          ctx.lineTo(targetX, midY + r); ctx.lineTo(targetX - r, midY);
          ctx.closePath(); ctx.stroke();
        } else if (beat.intent === 'shield' || beat.intent === 'heal') {
          ctx.strokeStyle = p.cyan;
          ctx.strokeRect(fromX - 10, midY - 14, 20, 28);
        } else if (beat.intent === 'stealth') {
          ctx.strokeStyle = p.cyan;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.arc(targetX, midY, 10 + localPhase * 3, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (beat.intent === 'observe') {
          const br = 8 + localPhase * 2;
          ctx.strokeStyle = p.gold;
          ctx.beginPath();
          ctx.moveTo(targetX - br, midY - br + 4); ctx.lineTo(targetX - br, midY - br); ctx.lineTo(targetX - br + 4, midY - br);
          ctx.moveTo(targetX + br - 4, midY - br); ctx.lineTo(targetX + br, midY - br); ctx.lineTo(targetX + br, midY - br + 4);
          ctx.moveTo(targetX - br, midY + br - 4); ctx.lineTo(targetX - br, midY + br); ctx.lineTo(targetX - br + 4, midY + br);
          ctx.moveTo(targetX + br - 4, midY + br); ctx.lineTo(targetX + br, midY + br); ctx.lineTo(targetX + br, midY + br - 4);
          ctx.stroke();
        } else if (beat.intent === 'social') {
          const dir = beat.side === 'ally' ? 1 : -1;
          ctx.strokeStyle = p.gold;
          for (let wv = 0; wv < 2; wv++) {
            const rr = 8 + (localPhase + wv * 2) * 3;
            ctx.beginPath();
            ctx.arc(fromX + dir * 8, midY - 4, rr, dir > 0 ? -0.75 : Math.PI - 0.75, dir > 0 ? 0.75 : Math.PI + 0.75);
            ctx.stroke();
          }
        } else {
          ctx.fillRect(targetX - 4, midY - 4, 8, 8);
        }

        // 浮空数值 / 结果提示
        ctx.font = '800 10px monospace';
        ctx.textAlign = 'center';
        const popY = midY - 14 - localPhase * 3;
        if (beat.outcome === 'fumble') {
          ctx.fillStyle = p.foe;
          ctx.fillText('✕ FUMBLE', fromX, popY);
        } else if (beat.outcome === 'miss') {
          ctx.fillStyle = '#9ec4ac';
          ctx.fillText('MISS', targetX, popY);
        } else if (beat.intent === 'heal') {
          ctx.fillStyle = p.accent;
          ctx.fillText(beat.dmgNum > 0 ? `+${beat.dmgNum}` : '✚ HEAL', fromX, popY);
        } else if (beat.intent === 'shield' && beat.dmgNum === 0) {
          ctx.fillStyle = p.cyan;
          ctx.fillText('🛡 GUARD', fromX, popY);
        } else if (beat.dmgNum > 0) {
          ctx.fillStyle = beat.outcome === 'crit' ? p.gold : fxCol;
          ctx.fillText(`${beat.outcome === 'crit' ? '✦' : ''}-${beat.dmgNum}`, targetX, popY);
        } else {
          ctx.fillStyle = fxCol;
          ctx.fillText(beat.outcome === 'crit' ? 'CRIT!' : 'HIT', targetX, popY);
        }
        ctx.restore();
      } else if (scene.kind === 'check') {
        const cx = Math.round(w * 0.5);
        const ok = beat.outcome !== 'miss' && beat.outcome !== 'fumble';
        const mainCol = beat.outcome === 'crit' ? p.gold : (ok ? p.accent : p.foe);
        const phase4 = frame % 4;
        const sdChk = scene.seed || 1;
        ctx.save();
        ctx.strokeStyle = mainCol;
        ctx.fillStyle = mainCol;
        ctx.lineWidth = 2;

        // R-3: 非战检定按 beat.intent + seed 动态组合差异化 HD-2D 像素印记
        if (beat.intent === 'stealth') {
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.arc(cx, midY, 10 + phase4 * 3, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          for (let i = 0; i < 4; i++) {
            const dx = cx - 22 + ((i * 12 + frame * 4 + (sdChk % 7)) % 44);
            ctx.fillRect(dx, midY + 12 + ((i % 2) * 2), 4, 2);
          }
        } else if (beat.intent === 'observe') {
          const br = 12 + phase4 * 2;
          ctx.beginPath();
          ctx.moveTo(cx - br, midY - br + 5); ctx.lineTo(cx - br, midY - br); ctx.lineTo(cx - br + 5, midY - br);
          ctx.moveTo(cx + br - 5, midY - br); ctx.lineTo(cx + br, midY - br); ctx.lineTo(cx + br, midY - br + 5);
          ctx.moveTo(cx - br, midY + br - 5); ctx.lineTo(cx - br, midY + br); ctx.lineTo(cx - br + 5, midY + br);
          ctx.moveTo(cx + br - 5, midY + br); ctx.lineTo(cx + br, midY + br); ctx.lineTo(cx + br, midY + br - 5);
          ctx.stroke();
          const scanY = midY - br + 4 + ((frame * 4 + (sdChk % 5)) % Math.max(6, br * 2 - 6));
          ctx.fillStyle = p.cyan;
          ctx.fillRect(cx - br + 3, scanY, br * 2 - 6, 2);
        } else if (beat.intent === 'social') {
          for (let wv = 0; wv < 2; wv++) {
            const rr = 10 + ((phase4 + wv * 2) % 6) * 3;
            ctx.beginPath();
            ctx.arc(cx - 10, midY, rr, -0.8, 0.8);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(cx + 10, midY, rr, Math.PI - 0.8, Math.PI + 0.8);
            ctx.stroke();
          }
          ctx.fillStyle = p.gold;
          ctx.fillRect(cx - 2, midY - 12 - phase4, 4, 4);
        } else if (beat.intent === 'cast') {
          const r = 12 + phase4 * 2;
          ctx.beginPath();
          ctx.moveTo(cx, midY - r); ctx.lineTo(cx + r, midY);
          ctx.lineTo(cx, midY + r); ctx.lineTo(cx - r, midY);
          ctx.closePath(); ctx.stroke();
          const r2 = Math.max(5, r - 6);
          ctx.strokeStyle = p.cyan;
          ctx.strokeRect(cx - r2, midY - r2, r2 * 2, r2 * 2);
        } else if (beat.intent === 'slash' || beat.intent === 'pierce') {
          if (beat.intent === 'slash') {
            ctx.beginPath();
            ctx.arc(cx, midY, 14 + phase4 * 2, -1.1, 1.0);
            ctx.stroke();
          } else {
            ctx.beginPath();
            ctx.moveTo(cx - 20, midY); ctx.lineTo(cx + 16 + phase4 * 2, midY);
            ctx.stroke();
            ctx.fillRect(cx + 14 + phase4 * 2, midY - 3, 6, 6);
          }
        } else if (beat.intent === 'shield' || beat.intent === 'heal') {
          ctx.strokeStyle = p.cyan;
          ctx.strokeRect(cx - 12, midY - 14, 24, 28);
          ctx.fillStyle = mainCol;
          ctx.fillRect(cx - 2, midY - 6 - phase4, 4, 12);
          ctx.fillRect(cx - 6, midY - 2 - phase4, 12, 4);
        } else {
          const r = 11 + phase4 * 2;
          ctx.strokeRect(cx - r, midY - r, r * 2, r * 2);
          if ((sdChk & 1) === 1) {
            ctx.fillRect(cx - 3, midY - 3, 6, 6);
          }
        }

        ctx.font = '800 10px monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = mainCol;
        ctx.fillText(beat.outcome === 'crit' ? '✦ CRIT SUCCESS' : (beat.outcome === 'fumble' ? '✕ FUMBLE' : (ok ? '✓ SUCCESS' : '✕ FAILED')), cx, 18);
        ctx.restore();
      } else if (scene.kind === 'loot' || scene.kind === 'lvup') {
        if (frame >= 4) {
          const sprH = w < 290 ? 36 : 48;
          const halfSpr = Math.round(sprH / 2);
          const cx = Math.round(w * 0.62) + halfSpr;
          ctx.save();
          const beam = ctx.createLinearGradient(cx, 0, cx, h);
          beam.addColorStop(0, 'rgba(255,204,0,0.0)');
          beam.addColorStop(0.5, scene.meta.isLvUp ? 'rgba(192,132,252,0.45)' : 'rgba(255,204,0,0.42)');
          beam.addColorStop(1, 'rgba(255,204,0,0.0)');
          ctx.fillStyle = beam;
          ctx.fillRect(cx - halfSpr, 0, sprH, h);
          ctx.font = '800 10px monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = p.gold;
          ctx.fillText(scene.meta.isLvUp ? `✦ LV.${scene.meta.toLvl} UP!` : '✦ REWARD!', cx, 18);
          ctx.restore();
        }
      } else if (scene.kind === 'character') {
        const cx = Math.round(w * 0.5);
        const isEnemy = Boolean(scene.meta?.isEnemy);
        const auraCol = isEnemy ? p.foe : p.cyan;
        ctx.save();
        // HD-2D 角色登场聚光灯柱
        const beam = ctx.createLinearGradient(cx, 0, cx, h);
        beam.addColorStop(0, isEnemy ? 'rgba(255,46,85,0.34)' : 'rgba(56,242,255,0.32)');
        beam.addColorStop(0.75, isEnemy ? 'rgba(255,46,85,0.08)' : 'rgba(56,242,255,0.08)');
        beam.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(cx - 14, 0); ctx.lineTo(cx + 14, 0);
        ctx.lineTo(cx + 32, h); ctx.lineTo(cx - 32, h);
        ctx.closePath();
        ctx.fill();

        // 脚底扩散光环
        const ringR = 16 + (frame % 6) * 2;
        ctx.strokeStyle = auraCol;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(cx, Math.round(h * 0.82), ringR, 4.5, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.font = '800 10px monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = isEnemy ? p.foe : p.gold;
        ctx.fillText(isEnemy ? `⚠ ${String(scene.meta?.name || '敌影').slice(0, 10)}` : `✦ ${String(scene.meta?.name || '登场').slice(0, 10)}`, cx, 18);
        ctx.restore();
      }
    }
  });

  // 内置图层 4：HD-2D 景深暗角与漂浮像素光尘
  THEATER_LAYERS.set('builtin_post_hd2d', {
    id: 'builtin_post_hd2d',
    zIndex: 40,
    render(ctx, st, scene) {
      const { w, h, frame } = st;
      const p = scene.palette;
      ctx.fillStyle = 'rgba(255,233,125,0.65)';
      const sd = scene.seed || 1;
      for (let i = 0; i < 6; i++) {
        const mx = (i * 53 + (sd % 37) + frame * (3 + (i % 3))) % w;
        const my = (h - ((i * 19 + ((sd >> 3) % 23) + frame * 3) % h));
        ctx.fillRect(mx, my, 2, 2);
      }
      // 顶部与底部 HD-2D 移轴柔化暗边
      const topVig = ctx.createLinearGradient(0, 0, 0, 14);
      topVig.addColorStop(0, 'rgba(0,0,0,0.55)');
      topVig.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = topVig;
      ctx.fillRect(0, 0, w, 14);

      const botVig = ctx.createLinearGradient(0, h - 14, 0, h);
      botVig.addColorStop(0, 'rgba(0,0,0,0)');
      botVig.addColorStop(1, 'rgba(0,0,0,0.62)');
      ctx.fillStyle = botVig;
      ctx.fillRect(0, h - 14, w, 14);

      // 左侧行动摘要标签（严格按每节拍 6 帧与动作同步切换）
      const postBeatIdx = Math.min(Math.max(0, Math.min(6, scene.beats.length) - 1), Math.floor(frame / 6));
      const curMove = (scene.beats[postBeatIdx] || scene.beats[0])?.move;
      if (curMove) {
        ctx.font = '700 9.5px monospace';
        ctx.fillStyle = p.txt;
        ctx.textAlign = 'left';
        ctx.fillText(`▸ ${String(curMove).slice(0, 14)}`, 6, 13);
      }
    }
  });

  // 视口可见性管理 + 常态暂停/点击播放 + 8fps 有限帧自动休眠（零泄漏·零耗电）
  const activeStageControllers = new Set();
  const stageByCanvas = new WeakMap();
  const activeCustomStages = new Set();
  const customStageByEl = new WeakMap();
  let stageIO = null;
  function ensureStageObserver() {
    if (stageIO || typeof hostWin.IntersectionObserver !== 'function') return stageIO;
    stageIO = new hostWin.IntersectionObserver((entries) => {
      for (const entry of entries) {
        const ctrl = stageByCanvas.get(entry.target);
        if (!ctrl) continue;
        ctrl.visible = entry.isIntersecting;
        if (!ctrl.visible) {
          ctrl.pause();
        } else {
          if (!ctrl.hasPainted || ctrl.needsRealMeasure) ctrl.drawFrame(Boolean(ctrl.needsRealMeasure));
          if (ctrl.wantPlay && !ctrl.finished) ctrl.start();
        }
      }
    }, { threshold: 0.05 });
    return stageIO;
  }

  function mountBuiltInTheater(stage, kind, parsed, extra = {}) {
    const scene = buildTheaterScene(kind, parsed, extra);
    const cv = el('canvas', 'pixel-stage-canvas');
    const autoPlay = Boolean(PREFS.theaterAutoPlay);
    const badge = el('span', 'pixel-stage-badge', autoPlay ? 'HD-2D ▶' : 'HD-2D ▶ 播放动画');
    stage.append(cv, badge);

    // 严格每节拍 6 帧（最多 6 节拍 = 36 帧），彻底消除多行动相移
    const activeBeats = Math.max(1, Math.min(6, scene.beats.length));
    const totalFrames = Math.max(12, activeBeats * 6);
    // 常态暂停停在高光关键帧（命中/闪避/开箱光柱/角色聚光灯定格），点击后从第 0 帧完整播放
    const previewFrame = (kind === 'loot' || kind === 'lvup' || kind === 'character') ? 5 : 2;
    const io = ensureStageObserver();

    const ctrl = {
      canvas: cv,
      frame: autoPlay ? 0 : Math.min(previewFrame, totalFrames - 1),
      totalFrames,
      timer: null,
      visible: !io,
      mounted: false,
      hasPainted: false,
      needsRealMeasure: false,
      wantPlay: autoPlay,
      finished: !autoPlay,
      cachedW: 0,
      cachedH: 0,
      cachedDpr: 0,
      cachedLayers: null,
      cachedLayersVer: -1,
      invalidateLayout() {
        ctrl.cachedW = 0;
        ctrl.cachedH = 0;
        ctrl.cachedDpr = 0;
        ctrl.needsRealMeasure = true;
      },
      drawFrame(forceMeasure = false) {
        if (!cv.isConnected) { ctrl.destroy(); return; }
        const ctx = cv.getContext('2d', { alpha: false });
        if (!ctx) return;
        // R-2/R-3: 缓存真实画布尺寸与排序后图层；零宽兜底绘帧不锁死 hasPainted，待进入真实视口后自动重测防发虚
        let w = ctrl.cachedW, h = ctrl.cachedH, dpr = ctrl.cachedDpr;
        let measuredReal = Boolean(w && h && dpr);
        if (forceMeasure || !w || !h || !dpr) {
          const rect = cv.getBoundingClientRect();
          dpr = Math.min(hostWin.devicePixelRatio || 1, 2);
          if (rect.width > 0 && rect.height > 0) {
            w = Math.max(180, Math.round(rect.width));
            h = Math.max(88, Math.round(rect.height));
            ctrl.cachedW = w;
            ctrl.cachedH = h;
            ctrl.cachedDpr = dpr;
            ctrl.needsRealMeasure = false;
            measuredReal = true;
          } else {
            w = 280;
            h = 96;
            ctrl.needsRealMeasure = true;
            measuredReal = false;
          }
        }
        const targetBufW = Math.round(w * dpr);
        const targetBufH = Math.round(h * dpr);
        if (cv.width !== targetBufW || cv.height !== targetBufH) {
          cv.width = targetBufW;
          cv.height = targetBufH;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.imageSmoothingEnabled = false;

        if (!ctrl.cachedLayers || ctrl.cachedLayersVer !== PixelTheaterHook.version) {
          ctrl.cachedLayers = [...THEATER_LAYERS.values()]
            .filter(l => (!l.kinds || l.kinds.includes(kind)) && (!l.match || l.match(scene)))
            .sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
          ctrl.cachedLayersVer = PixelTheaterHook.version;
        }
        const st = { w, h, frame: ctrl.frame, totalFrames: ctrl.totalFrames, isPaused: !ctrl.timer };
        for (const layer of ctrl.cachedLayers) {
          try { layer.render(ctx, st, scene); } catch (_) {}
        }
        ctrl.hasPainted = measuredReal;
      },
      start() {
        if (ctrl.timer || !cv.isConnected || !ctrl.visible) return;
        ctrl.wantPlay = true;
        ctrl.finished = false;
        badge.textContent = 'HD-2D ⏸ 播放中';
        ctrl.drawFrame();
        ctrl.timer = setInterval(() => {
          if (!cv.isConnected) { ctrl.destroy(); return; }
          if (!ctrl.visible) { ctrl.pause(); return; }
          ctrl.frame += 1;
          if (ctrl.frame >= ctrl.totalFrames) {
            ctrl.frame = ctrl.totalFrames - 1;
            ctrl.drawFrame();
            ctrl.finished = true;
            ctrl.wantPlay = false;
            badge.textContent = 'HD-2D ↻ 重播';
            ctrl.pause();
            return;
          }
          ctrl.drawFrame();
        }, 125); // 8 FPS 复古像素帧率，省电且流畅
      },
      pause() {
        if (ctrl.timer) { clearInterval(ctrl.timer); ctrl.timer = null; }
        if (!ctrl.finished && badge.isConnected) badge.textContent = 'HD-2D ▶ 继续';
      },
      replay() {
        if (ctrl.timer) {
          ctrl.wantPlay = false;
          ctrl.pause();
          return;
        }
        if (!ctrl.finished && ctrl.frame > 0) {
          ctrl.visible = true;
          ctrl.start();
          return;
        }
        ctrl.frame = 0;
        ctrl.finished = false;
        ctrl.visible = true;
        ctrl.start();
      },
      onMounted() {
        if (ctrl.mounted || !cv.isConnected) return;
        ctrl.mounted = true;
        if (io) io.observe(cv);
        if (ctrl.hasPainted) return;
        if (!io) {
          if (autoPlay) ctrl.start();
          else ctrl.drawFrame();
          return;
        }
        const r = cv.getBoundingClientRect();
        const vh = hostWin.innerHeight || 800;
        if (r.height > 0 && r.bottom >= -40 && r.top <= vh + 40) {
          ctrl.visible = true;
          if (autoPlay) ctrl.start();
          else ctrl.drawFrame();
        } else if (r.height > 0 && !autoPlay) {
          ctrl.drawFrame();
        }
      },
      destroy() {
        if (ctrl.timer) { clearInterval(ctrl.timer); ctrl.timer = null; }
        activeStageControllers.delete(ctrl);
        try { stageIO?.unobserve(cv); } catch (_) {}
        stageByCanvas.delete(cv);
        // 主动释放移动端 WebView Canvas 显存缓冲，防百层长局白屏
        try { cv.width = 0; cv.height = 0; } catch (_) {}
      }
    };

    stageByCanvas.set(cv, ctrl);
    activeStageControllers.add(ctrl);
    stage.addEventListener('click', () => ctrl.replay());
    // rAF 兜底：若外层容器未使用 mountShadowContent，仍确保挂载后自动激活首帧与视口观察
    hostWin.requestAnimationFrame(() => {
      if (!cv.isConnected) { ctrl.destroy(); return; }
      ctrl.onMounted();
    });
  }

  function maybeCreateStage(kind, parsed, extra = {}) {
    if (!PREFS.enablePixelTheater) return null;
    if (PixelTheaterHook.hasCustom && typeof PixelTheaterHook.mount === 'function') {
      const stage = el('div', 'pixel-stage-slot');
      let ret = null;
      try { ret = PixelTheaterHook.mount(stage, kind, parsed, buildTheaterScene(kind, parsed, extra)); } catch (_) {}
      const cleanupFn = typeof ret === 'function'
        ? ret
        : (ret && typeof ret.destroy === 'function' ? () => ret.destroy() : null);
      const customCtrl = {
        stage,
        destroy() {
          activeCustomStages.delete(customCtrl);
          customStageByEl.delete(stage);
          if (cleanupFn) { try { cleanupFn(); } catch (_) {} }
          // 兜底释放外挂剧场内所有 canvas 显存缓冲，杜绝移动端长局白屏
          for (const cv of stage.querySelectorAll('canvas')) {
            try { cv.width = 0; cv.height = 0; } catch (_) {}
          }
        }
      };
      customStageByEl.set(stage, customCtrl);
      activeCustomStages.add(customCtrl);
      return stage;
    }
    const stage = el('div', 'pixel-stage-slot');
    mountBuiltInTheater(stage, kind, parsed, extra);
    return stage;
  }

