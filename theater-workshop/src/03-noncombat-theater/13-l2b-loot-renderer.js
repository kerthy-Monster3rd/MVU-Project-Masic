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
