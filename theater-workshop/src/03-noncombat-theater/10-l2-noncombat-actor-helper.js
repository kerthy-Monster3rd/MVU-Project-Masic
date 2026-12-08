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
