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
