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
