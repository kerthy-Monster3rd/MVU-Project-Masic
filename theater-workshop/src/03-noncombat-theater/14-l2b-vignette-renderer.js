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
