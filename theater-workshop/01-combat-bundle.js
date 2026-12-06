// =========================================================================
// MVU 01_combat 独立模块化战斗整合包（不含 L1 共享核）
// 版本: v10.2.0-combat-bundle (对齐 L1 v10.2.0 + CQPixelEngine v2.2 + MVU_ASSET_BRIDGE 逆向软读取)
// 前置依赖 (L1 顶层共享核): MONO_KERNEL, ATOMIC_UTILS, WORLD_ADAPTERS
// 可选软桥接: globalThis.__MVU_SPRITE_BANK__ (MVU_CHAR_TOKEN_V2, 无则回退 20x20 头像)
// 导出符号: COMBAT_VFX_EXT, MVU_COMBAT_PARSER, COMBAT_MODULE
// 支持 pack_theater.js split 无损拆回 3 个子模块，或与 00-shared-atomic-kernel.js 直接 merge
// =========================================================================

/* ===== MODULE: 01-combat-vfx-ext.js ===== */
/* ==================== L1-EXT · COMBAT_VFX_EXT (v10.0.0-combat-vfx) ==================== */
/* 战斗专属像素武器与特效扩展库（66 变体实体武器原语 + 氛围灯示波器 + 冰晶/火焰/毒晶/护盾）；仅 01_combat 依赖 */

const COMBAT_VFX_EXT = ((K) => {
  const {
    BAYER_4X4, clamp, lerp, easeInQuad, easeOutQuad, easeOutCubic, easeOutExpo,
    makeRng, fillBayer, fillBayerBand, drawPxLine, drawCenteredPxLine, drawJaggedLine,
    drawPixelSpark, drawSolidDiamond, drawDitheredCloud, drawShockRing, drawWith1pxRim
  } = K;

function drawMaterializedBow(vCtx, cx, cy, dir, drawAmt, recoil, pal, tone, variantId = '') {
  const bVar = variantId || 'bow_recurve';
  const isShort = bVar === 'bow_short', isComp = bVar === 'bow_compound';
  const bx = Math.round(cx + dir * ((isShort ? 9 : 10) - recoil * 2)), by = Math.round(cy);
  const pull = Math.round(clamp(drawAmt, 0, 1) * (isShort ? 4 : 5));
  const pts = isShort
    ? [[-1, -6], [1, -4], [2, -2], [3, 0], [2, 2], [1, 4], [-1, 6]]
    : (isComp
      ? [[-2, -10], [0, -8], [2, -5], [4, -2], [4, 0], [4, 2], [2, 5], [0, 8], [-2, 10]]
      : [[-2, -9], [0, -7], [2, -4], [3, -1], [3, 0], [3, 1], [2, 4], [0, 7], [-2, 9]]);
  for (const [ox, oy] of pts) {
    const px = bx + dir * ox, py = by + oy;
    vCtx.fillStyle = pal.K0; vCtx.fillRect(px - 1, py - 1, 4, 3);
  }
  for (let i = 0; i < pts.length; i++) {
    const [ox, oy] = pts[i], px = bx + dir * ox, py = by + oy;
    const isTip = (i === 0 || i === pts.length - 1), isGrip = Math.abs(oy) <= 1;
    vCtx.fillStyle = isTip ? pal.K3 : (isGrip ? tone.mid : (isComp ? pal.K2 : pal.GOLD.dark));
    vCtx.fillRect(px, py, 2, 1);
    if (!isTip && !isGrip) { vCtx.fillStyle = isComp ? pal.K3 : pal.GOLD.hi; vCtx.fillRect(px + (dir > 0 ? 1 : 0), py, 1, 1); }
  }
  if (isComp) {
    // 重型复合大弓：上下金属滑轮凸轮
    for (const sy of [-10, 10]) {
      const wx = bx - dir * 2, wy = by + sy;
      vCtx.fillStyle = pal.K0; vCtx.fillRect(wx - 2, wy - 2, 5, 5);
      vCtx.fillStyle = pal.GOLD.mid; vCtx.fillRect(wx - 1, wy - 1, 3, 3);
      vCtx.fillStyle = pal.K3; vCtx.fillRect(wx, wy, 1, 1);
    }
  }
  const topY = pts[0][1], tipX = bx + dir * pts[0][0], strX = tipX - dir * pull;
  drawPxLine(vCtx, tipX, by + topY + 1, strX, by, pal.K3, 1);
  drawPxLine(vCtx, tipX, by - topY - 1, strX, by, pal.K3, 1);
  if (drawAmt > 0.08) {
    const aHead = bx + dir * ((isShort ? 6 : 7) - Math.round(pull * 0.5));
    drawCenteredPxLine(vCtx, strX, by, aHead, by, pal.K0, 3);
    drawCenteredPxLine(vCtx, strX, by, aHead, by, pal.K3, 1);
    vCtx.fillStyle = bVar === 'volley_fire' ? pal.RED.mid : tone.hi; vCtx.fillRect(aHead - dir, by - 1, 2, 3);
    vCtx.fillStyle = pal.K3; vCtx.fillRect(aHead, by, 2, 1);
  }
}
function drawMaterializedCrossbow(vCtx, cx, cy, dir, loaded, recoil, pal, tone, variantId = '') {
  const xVar = variantId || 'xbow_heavy';
  const isHand = xVar === 'xbow_hand', isRep = xVar === 'xbow_repeater';
  const rx = Math.round(cx + dir * ((isHand ? 6 : 7) - recoil * 3)), ry = Math.round(cy);
  const stockW = isHand ? 10 : 14;
  const xStart = dir > 0 ? (rx - (isHand ? 2 : 4)) : (rx - stockW + (isHand ? 2 : 4));
  vCtx.fillStyle = pal.K0;
  vCtx.fillRect(xStart - 1, ry - 3, stockW + 2, 6);
  vCtx.fillRect((dir > 0 ? xStart : xStart + stockW - 4) - 1, ry + 2, 6, 5);
  vCtx.fillStyle = pal.GOLD.dark; vCtx.fillRect(xStart, ry - 1, stockW, 3);
  vCtx.fillStyle = pal.GOLD.mid; vCtx.fillRect(dir > 0 ? xStart : xStart + stockW - 4, ry + 2, 4, 4);
  vCtx.fillStyle = pal.K2; vCtx.fillRect(xStart + 2, ry - 2, stockW - 3, 2);
  vCtx.fillStyle = pal.K3; vCtx.fillRect(xStart + 3, ry - 2, stockW - 4, 1);
  if (isRep) {
    // 连发诸葛弩：顶部方形木铁弹匣箭盒
    const bx0 = dir > 0 ? (xStart + 3) : (xStart + 4);
    vCtx.fillStyle = pal.K0; vCtx.fillRect(bx0 - 1, ry - 7, 9, 6);
    vCtx.fillStyle = pal.GOLD.mid; vCtx.fillRect(bx0, ry - 6, 7, 4);
    vCtx.fillStyle = pal.K3; vCtx.fillRect(bx0 + 1, ry - 6, 5, 1);
  }
  const prodX = rx + dir * (isHand ? 5 : 6), prodH = isHand ? 5 : 8;
  vCtx.fillStyle = pal.K0;
  vCtx.fillRect(prodX - 2, ry - prodH, 5, prodH * 2 + 1);
  vCtx.fillRect(prodX - dir * 2 - 1, ry - prodH - 1, 4, 4);
  vCtx.fillRect(prodX - dir * 2 - 1, ry + prodH - 2, 4, 4);
  vCtx.fillStyle = pal.K2; vCtx.fillRect(prodX - 1, ry - prodH + 1, 3, prodH * 2 - 1);
  vCtx.fillStyle = pal.K3; vCtx.fillRect(prodX + (dir > 0 ? 0 : -1), ry - prodH + 1, 1, prodH * 2 - 1);
  vCtx.fillStyle = tone.hi; vCtx.fillRect(prodX - dir * 2, ry - prodH, 2, 2); vCtx.fillRect(prodX - dir * 2, ry + prodH - 1, 2, 2);
  const latchX = rx + dir * (loaded ? 0 : 4);
  drawPxLine(vCtx, prodX - dir, ry - prodH + 1, latchX, ry - 1, pal.K3, 1);
  drawPxLine(vCtx, prodX - dir, ry + prodH - 1, latchX, ry - 1, pal.K3, 1);
  if (loaded) {
    const tipX = prodX + dir * (isHand ? 4 : 5);
    vCtx.fillStyle = pal.K0; vCtx.fillRect(Math.min(latchX, tipX) - 1, ry - 3, Math.abs(tipX - latchX) + 3, 4);
    vCtx.fillStyle = pal.K3; vCtx.fillRect(Math.min(latchX, tipX), ry - 2, Math.abs(tipX - latchX) + 1, 2);
    vCtx.fillStyle = tone.hi; vCtx.fillRect(tipX - dir, ry - 2, 2, 2);
  }
}
function drawMaterializedFirearm(vCtx, cx, cy, dir, recoil, pal, tone, variantId = '') {
  const gVar = variantId || 'gun_revolver';
  const isRifle = gVar === 'gun_rifle', isShotgun = gVar === 'gun_shotgun' || gVar === 'gunfire_buckshot';
  const isSmg = gVar === 'gunfire_smg', isMg = gVar === 'gunfire_mg';
  const rx = Math.round(cx + dir * (7 - recoil * 3));
  const ry = Math.round(cy - recoil * 2);
  const bLen = (isRifle || isMg) ? 17 : (isShotgun ? 14 : 13);
  const bThick = (isShotgun || isMg) ? 5 : 4;
  const b0 = dir > 0 ? rx : (rx - bLen);
  const gripX = dir > 0 ? (rx - 3) : (rx - 2);
  // 1) 枪管 + 机匣 + 握把/枪托
  vCtx.fillStyle = pal.K0;
  vCtx.fillRect(b0 - 1, ry - 4, bLen + 2, bThick + 2);
  vCtx.fillRect(gripX - 1, ry + 1, 6, 7);
  if (isRifle || isMg) {
    // 步枪/重机枪后托
    const stX = dir > 0 ? (b0 - 6) : (b0 + bLen);
    vCtx.fillStyle = pal.K0; vCtx.fillRect(stX - 1, ry - 2, 8, 6);
    vCtx.fillStyle = pal.GOLD.dark; vCtx.fillRect(stX, ry - 1, 6, 4);
    vCtx.fillStyle = pal.GOLD.mid; vCtx.fillRect(stX, ry - 1, 6, 1);
  }
  // 2) 枪管冷钢质感
  vCtx.fillStyle = pal.K1; vCtx.fillRect(b0, ry - 3, bLen, bThick);
  vCtx.fillStyle = pal.K2; vCtx.fillRect(b0, ry - 3, bLen, 2);
  vCtx.fillStyle = pal.K3; vCtx.fillRect(b0 + 1, ry - 3, bLen - 2, 1);
  if (isShotgun) {
    // 双管霰弹枪粗口分缝
    vCtx.fillStyle = pal.K0; vCtx.fillRect(b0 + 1, ry - 1, bLen - 2, 1);
    vCtx.fillStyle = pal.GOLD.mid; vCtx.fillRect(dir > 0 ? (b0 + 2) : (b0 + bLen - 7), ry, 5, 2);
  } else if (isSmg) {
    // 冲锋枪竖直弹匣
    const magX = dir > 0 ? (b0 + 5) : (b0 + bLen - 8);
    vCtx.fillStyle = pal.K0; vCtx.fillRect(magX - 1, ry + 1, 5, 7);
    vCtx.fillStyle = pal.K2; vCtx.fillRect(magX, ry + 1, 3, 5);
    vCtx.fillStyle = tone.hi; vCtx.fillRect(magX + 1, ry + 2, 1, 3);
  } else if (isMg) {
    // 重机枪弹链箱 + 散热孔
    const boxX = dir > 0 ? (b0 + 4) : (b0 + bLen - 10);
    vCtx.fillStyle = pal.K0; vCtx.fillRect(boxX - 1, ry + 1, 8, 6);
    vCtx.fillStyle = pal.GOLD.dark; vCtx.fillRect(boxX, ry + 2, 6, 4);
    vCtx.fillStyle = pal.GOLD.hi; vCtx.fillRect(boxX + 1, ry + 2, 4, 1);
  } else {
    // 左轮鼓形弹巢 / 步枪机匣
    const recX = dir > 0 ? (b0 + 1) : (b0 + bLen - 6);
    vCtx.fillStyle = tone.mid; vCtx.fillRect(recX, ry - 1, 5, 2);
  }
  vCtx.fillStyle = pal.K3; vCtx.fillRect(dir > 0 ? (b0 + bLen - 1) : b0, ry - 4, 1, 1);
  vCtx.fillStyle = pal.GOLD.dark; vCtx.fillRect(gripX, ry + 1, 4, 5);
  vCtx.fillStyle = pal.GOLD.mid; vCtx.fillRect(gripX + (dir > 0 ? 1 : 2), ry + 2, 1, 3);
}
function drawMaterializedStaff(vCtx, cx, cy, dir, charge, pal, tone, variantId = '') {
  const stVar = variantId || 'staff_crescent';
  if (stVar === 'staff_tome') {
    // 悬浮法典：翻开的双页像素魔导书 + 发光符文行 + 悬浮星点（彻底区分于长杖）
    const tx = Math.round(cx + dir * 12), ty = Math.round(cy - 3 - Math.round(charge * 2));
    // 封面暗底 + 书脊
    vCtx.fillStyle = pal.K0; vCtx.fillRect(tx - 8, ty - 5, 17, 11);
    vCtx.fillStyle = tone.dark; vCtx.fillRect(tx - 7, ty - 4, 15, 9);
    // 左右翻开亮白书页（带微弧书口）
    vCtx.fillStyle = pal.K3;
    vCtx.fillRect(tx - 6, ty - 4, 5, 7); vCtx.fillRect(tx + 2, ty - 4, 5, 7);
    vCtx.fillStyle = pal.K2; vCtx.fillRect(tx - 6, ty + 2, 5, 1); vCtx.fillRect(tx + 2, ty + 2, 5, 1);
    // 书脊金线
    vCtx.fillStyle = pal.GOLD.hi; vCtx.fillRect(tx, ty - 4, 1, 8);
    // 书页发光符文行
    vCtx.fillStyle = tone.mid;
    vCtx.fillRect(tx - 5, ty - 3, 3, 1); vCtx.fillRect(tx - 5, ty - 1, 3, 1);
    vCtx.fillRect(tx + 3, ty - 3, 3, 1); vCtx.fillRect(tx + 3, ty - 1, 3, 1);
    if (charge > 0.25) drawPixelSpark(vCtx, tx, ty - 7, 2, tone.hi, pal.K0);
    return;
  }
  if (stVar === 'staff_scepter') {
    // 棱晶权杖：紧凑鎏金短柄 + 顶部巨型八角棱面魔晶冠
    const bx = Math.round(cx + dir * 7), by = Math.round(cy + 7);
    const tx = Math.round(cx + dir * 13), ty = Math.round(cy - 6);
    drawCenteredPxLine(vCtx, bx, by, tx, ty, pal.K0, 4);
    drawCenteredPxLine(vCtx, bx, by, tx, ty, pal.GOLD.mid, 2);
    drawCenteredPxLine(vCtx, bx + dir, by, tx + dir, ty, pal.GOLD.hi, 1);
    // 权杖十字金座
    vCtx.fillStyle = pal.K0; vCtx.fillRect(tx - 5, ty - 1, 11, 4);
    vCtx.fillStyle = pal.GOLD.hi; vCtx.fillRect(tx - 4, ty, 9, 2);
    // 大号棱面菱形宝石冠
    drawSolidDiamond(vCtx, tx, ty - 4, 4, pal, tone.hi, tone.mid, pal.K3);
    return;
  }
  // 基准型 staff_crescent：皇家弯月翼饰法杖
  const bx = Math.round(cx + dir * 6), by = Math.round(cy + 11);
  const tx = Math.round(cx + dir * 13), ty = Math.round(cy - 10);
  drawCenteredPxLine(vCtx, bx, by, tx, ty, pal.K0, 4);
  drawCenteredPxLine(vCtx, bx, by, tx, ty, pal.GOLD.dark, 2);
  drawCenteredPxLine(vCtx, bx + dir, by, tx + dir, ty, pal.GOLD.hi, 1);
  vCtx.fillStyle = pal.K0; vCtx.fillRect(bx - 2, by - 1, 5, 4);
  vCtx.fillStyle = tone.hi; vCtx.fillRect(bx - 1, by, 3, 2);
  const colX = Math.round(lerp(bx, tx, 0.78)), colY = Math.round(lerp(by, ty, 0.78));
  vCtx.fillStyle = pal.K0; vCtx.fillRect(colX - 3, colY - 1, 7, 4);
  vCtx.fillStyle = pal.K3; vCtx.fillRect(colX - 2, colY, 5, 2);
  vCtx.fillStyle = pal.K0; vCtx.fillRect(colX - dir * 5, colY + 1, 5, 4);
  vCtx.fillStyle = tone.mid; vCtx.fillRect(colX - dir * 4, colY + 2, 3, 2);
  vCtx.fillStyle = tone.hi; vCtx.fillRect(colX - dir * 5, colY + 3, 2, 1);
  const hx = tx + dir, hy = ty - 3;
  vCtx.fillStyle = pal.K0;
  vCtx.fillRect(hx - 5, hy - 4, 3, 7); vCtx.fillRect(hx + 3, hy - 4, 3, 7);
  vCtx.fillRect(hx - 4, hy + 2, 9, 3);
  vCtx.fillStyle = pal.GOLD.mid;
  vCtx.fillRect(hx - 4, hy - 3, 2, 5); vCtx.fillRect(hx + 3, hy - 3, 2, 5);
  vCtx.fillRect(hx - 3, hy + 2, 7, 2);
  vCtx.fillStyle = pal.GOLD.hi;
  vCtx.fillRect(hx - 4, hy - 3, 1, 3); vCtx.fillRect(hx + 4, hy - 3, 1, 3);
  vCtx.fillStyle = pal.K3; vCtx.fillRect(hx - 4, hy - 3, 1, 1); vCtx.fillRect(hx + 4, hy - 3, 1, 1);
  const gy = hy - 2 - (charge > 0.5 ? 1 : 0);
  for (let dy = -3; dy <= 3; dy++) {
    const sp = 3 - Math.abs(dy);
    vCtx.fillStyle = pal.K0; vCtx.fillRect(hx - sp - 1, gy + dy, sp * 2 + 3, 1);
    vCtx.fillStyle = dy > 0 ? tone.dark : tone.mid; vCtx.fillRect(hx - sp, gy + dy, sp * 2 + 1, 1);
    if (sp >= 1 && dy <= 0) { vCtx.fillStyle = tone.hi; vCtx.fillRect(hx - sp, gy + dy, sp + 1, 1); }
  }
  vCtx.fillStyle = pal.K3; vCtx.fillRect(hx - 1, gy - 1, 2, 2);
}

// 1) 弓箭：支持 6 变体（反曲长弓/猎人短弓/重型复合大弓 | 羽箭齐射/火箭齐射/穿甲钢矢雨）
function drawArrowProjectile(vCtx, fromX, fromY, targetX, targetY, dir, prog, sc, pal, tone, yOff = 0, arcLift = 6, showWeapon = true, variantId = '') {
  if (prog <= 0 || prog >= 1) return;
  const isFire = variantId === 'volley_fire', isPierce = variantId === 'volley_pierce' || variantId === 'bow_compound';
  const isShort = variantId === 'bow_short';
  const sx = Math.round(fromX + dir * 12), sy = Math.round(fromY - 2 + yOff);
  const ex = Math.round(targetX - dir * 3), ey = Math.round(targetY + yOff);
  if (showWeapon && prog < 0.62) {
    const recoil = prog < 0.16 ? (1 - prog / 0.16) : 0;
    drawMaterializedBow(vCtx, fromX, fromY - 2, dir, 0, recoil, pal, tone, variantId);
  }
  const flightP = clamp(prog / 0.62, 0, 1);
  const p = easeOutQuad(flightP);
  const headX = Math.round(lerp(sx, ex, p));
  const headY = Math.round(lerp(sy, ey, p) - Math.sin(flightP * Math.PI) * arcLift);
  const len = Math.max(8, Math.round((isShort ? 10 : (isPierce ? 14 : 13)) * sc));
  const tailX = headX - dir * len;
  const quiver = flightP >= 1 ? Math.round(Math.sin(prog * 70) * (1 - prog) * 2) : 0;
  const tailY = headY + quiver;
  drawCenteredPxLine(vCtx, tailX, tailY, headX, headY, pal.K0, isPierce ? 4 : 3);
  drawCenteredPxLine(vCtx, tailX, tailY, headX, headY, isPierce ? pal.K2 : pal.K3, isPierce ? 2 : 1);
  if (isPierce) drawCenteredPxLine(vCtx, tailX, tailY - 1, headX, headY - 1, pal.K3, 1);
  vCtx.fillStyle = pal.K0; vCtx.fillRect(tailX - dir, tailY - 2, 4, 5);
  vCtx.fillStyle = isPierce ? pal.GOLD.hi : (isFire ? pal.RED.hi : pal.K3);
  vCtx.fillRect(tailX, tailY - 2, 2, 1); vCtx.fillRect(tailX + dir, tailY - 1, 2, 1);
  vCtx.fillRect(tailX, tailY + 2, 2, 1); vCtx.fillRect(tailX + dir, tailY + 1, 2, 1);
  if (isFire) {
    // 火箭齐射：炽红燃焰箭头 + 2 枚伴随火星
    vCtx.fillStyle = pal.K0; vCtx.fillRect(headX - dir * 3, headY - 3, 6, 7);
    vCtx.fillStyle = pal.RED.mid; vCtx.fillRect(headX - dir * 2, headY - 2, 4, 5);
    vCtx.fillStyle = pal.GOLD.hi; vCtx.fillRect(headX - dir, headY - 1, 3, 3);
    vCtx.fillStyle = pal.K3; vCtx.fillRect(headX, headY, 2, 1);
    if (flightP < 0.92) {
      vCtx.fillStyle = pal.RED.mid; vCtx.fillRect(headX - dir * 5, headY - 2, 2, 2);
      vCtx.fillStyle = pal.GOLD.hi; vCtx.fillRect(headX - dir * 8, headY + 1, 2, 1);
    }
  } else {
    vCtx.fillStyle = pal.K0; vCtx.fillRect(headX - dir * 2, headY - 2, 4, 5);
    vCtx.fillStyle = isPierce ? pal.K3 : tone.hi; vCtx.fillRect(headX - dir * 2, headY - 1, 2, 3);
    vCtx.fillStyle = pal.K3; vCtx.fillRect(headX - dir, headY, 3, 1);
  }
  if (flightP >= 0.92 && prog < 0.85) {
    drawPixelSpark(vCtx, ex, ey, Math.max(2, Math.round(3.5 * sc)), isFire ? pal.GOLD.hi : tone.hi, pal.K0);
  }
}

// 2) 重弩：支持 3 变体（重钢机械弩 / 单手袖弩 / 连发诸葛弩）
function drawCrossbowBolt(vCtx, fromX, fromY, targetX, targetY, dir, prog, sc, pal, tone, yOff = 0, variantId = '') {
  if (prog <= 0 || prog >= 1) return;
  const xVar = variantId || 'xbow_heavy';
  const isHand = xVar === 'xbow_hand', isRep = xVar === 'xbow_repeater';
  const sx = Math.round(fromX + dir * (isHand ? 12 : 15)), sy = Math.round(fromY - 2 + yOff);
  const ex = Math.round(targetX - dir * 2), ey = Math.round(targetY + yOff);
  if (prog < 0.72) {
    const recoil = prog < 0.22 ? easeOutExpo(1 - prog / 0.22) : 0;
    drawMaterializedCrossbow(vCtx, fromX, fromY - 1, dir, false, recoil, pal, tone, xVar);
  }
  if (prog < 0.16) {
    drawPixelSpark(vCtx, sx - dir * 2, sy, 3, pal.GOLD.hi, pal.K0);
  }
  const bolts = isRep ? [{ d: 0.00, dy: -3 }, { d: 0.16, dy: 3 }] : [{ d: 0.00, dy: 0 }];
  for (const bt of bolts) {
    const subP = clamp((prog - bt.d) / (1 - bt.d), 0, 1);
    if (subP <= 0) continue;
    const flightP = clamp(subP / 0.48, 0, 1);
    const p = easeOutExpo(flightP);
    const headX = Math.round(lerp(sx, ex, p)), y = Math.round(lerp(sy + bt.dy, ey + bt.dy, p));
    const len = Math.max(7, Math.round((isHand ? 8 : (isRep ? 9 : 11)) * sc)), tailX = headX - dir * len;
    const quiver = flightP >= 1 ? Math.round(Math.sin(subP * 90) * (1 - subP) * 1.5) : 0;
    const ty = y + quiver;
    if (!isHand && flightP > 0.12 && flightP < 0.92) {
      for (const off of (isRep ? [4] : [4, 11])) {
        const cx0 = tailX - dir * off;
        if ((dir > 0 && cx0 <= sx) || (dir < 0 && cx0 >= sx)) continue;
        vCtx.fillStyle = pal.K0; vCtx.fillRect(cx0 - dir * 2, y - 3, 4, 7);
        vCtx.fillStyle = off === 4 ? pal.K3 : tone.hi;
        vCtx.fillRect(cx0, y - 2, 1, 1); vCtx.fillRect(cx0 + dir, y - 1, 1, 3); vCtx.fillRect(cx0, y + 2, 1, 1);
      }
    }
    const bx0 = Math.min(tailX, headX), bw = Math.abs(headX - tailX) + 1;
    vCtx.fillStyle = pal.K0; vCtx.fillRect(bx0 - 1, ty - 2, bw + 2, 5);
    vCtx.fillStyle = pal.K1; vCtx.fillRect(bx0, ty, bw, 2);
    vCtx.fillStyle = pal.K3; vCtx.fillRect(bx0, ty - 1, bw, 1);
    vCtx.fillStyle = pal.K0; vCtx.fillRect(tailX - dir, ty - 3, 4, 7);
    vCtx.fillStyle = pal.GOLD.mid; vCtx.fillRect(tailX, ty - 2, 2, 1); vCtx.fillRect(tailX, ty + 2, 2, 1);
    vCtx.fillStyle = pal.K0; vCtx.fillRect(headX - dir * 4, ty - 3, 6, 7);
    vCtx.fillStyle = pal.K2; vCtx.fillRect(headX - dir * 3, ty - 2, 3, 5);
    vCtx.fillStyle = tone.hi; vCtx.fillRect(headX - dir * 2, ty - 1, 3, 3);
    vCtx.fillStyle = pal.K3; vCtx.fillRect(headX - dir, ty, 3, 1);
    if (flightP >= 0.82 && subP < 0.84) {
      const impP = clamp((subP - 0.39) / 0.45, 0, 1);
      drawShockRing(vCtx, ex, ey + 14, Math.round(14 * sc), 4, impP, pal, tone);
      if (impP < 0.45) drawPixelSpark(vCtx, ex, ey + bt.dy, Math.max(3, Math.round(5 * sc)), pal.K3, pal.K0);
    }
  }
}

// 3) 克鲁赛德战记(CQ)风格元素魔弹（侧立魔法阵 + 立体脉冲核 + 丝带拖尾 + 同心爆裂环）
function drawCqMagicCircle(vCtx, cx, cy, dir, prog, pal, tone) {
  if (prog <= 0 || prog >= 1) return;
  const p = easeOutCubic(Math.min(1, prog * 2.4));
  const fade = prog > 0.68 ? (1 - (prog - 0.68) / 0.32) : 1;
  if (fade <= 0.12) return;
  const icx = Math.round(cx), icy = Math.round(cy);
  const rx = Math.max(3, Math.round(4 * p)), ry = Math.max(6, Math.round(11 * p));
  // 实心闭合 K0 墨边侧立符文环 + 4 枚实心红/金/色标晶石节点
  for (let dy = -ry; dy <= ry; dy++) {
    const ny = dy / ry, dx = Math.round(Math.sqrt(Math.max(0, 1 - ny * ny)) * rx);
    const py = icy + dy;
    vCtx.fillStyle = pal.K0;
    vCtx.fillRect(icx - dx - 1, py, 3, 1); vCtx.fillRect(icx + dx - 1, py, 3, 1);
    vCtx.fillStyle = Math.abs(dy) < ry * 0.45 ? tone.hi : tone.mid;
    vCtx.fillRect(icx - dx, py, 1, 1); vCtx.fillRect(icx + dx, py, 1, 1);
  }
  // 4 枚实心描边符文方晶 + 实心白炽中心轴
  for (const [ox, oy] of [[0, -ry], [0, ry], [-rx, 0], [rx, 0]]) {
    vCtx.fillStyle = pal.K0; vCtx.fillRect(icx + ox - 2, icy + oy - 2, 5, 5);
    vCtx.fillStyle = tone.hi; vCtx.fillRect(icx + ox - 1, icy + oy - 1, 3, 3);
    vCtx.fillStyle = pal.K3; vCtx.fillRect(icx + ox, icy + oy, 1, 1);
  }
  vCtx.fillStyle = pal.K0; vCtx.fillRect(icx - 2, icy - 2, 5, 5);
  vCtx.fillStyle = pal.K3; vCtx.fillRect(icx - 1, icy - 1, 3, 3);
}
function drawCqBubble(vCtx, cx, cy, r, pal, tone) {
  // 实心棱面毒晶/魔晶（复用 drawSolidDiamond，保留原函数名兼容拓展包）
  const rad = Math.max(2, Math.round(r)), ix = Math.round(cx), iy = Math.round(cy);
  drawSolidDiamond(vCtx, ix, iy, rad, pal, tone.hi, tone.dark);
  vCtx.fillStyle = pal.K3; vCtx.fillRect(ix - Math.max(0, rad - 2), iy - Math.max(0, rad - 1), 1, 1);
}
function drawCqToxicSplash(vCtx, cx, groundY, prog, sc, seed, pal) {
  if (prog <= 0 || prog >= 1) return;
  const icx = Math.round(cx), gy = Math.round(groundY), midY = gy - 18;
  const fade = prog > 0.68 ? (1 - (prog - 0.68) / 0.32) : 1;
  if (fade <= 0.08) return;
  // CQ 蚀骨毒晶溅射（闭合墨边尖棱酸液滴 + 蚀刻十字星，彻底淘汰廉价绿雾/肥皂泡）
  const drawAcidFang = (x, y, h, w) => {
    for (let r = 0; r < h; r++) {
      const t = r / Math.max(1, h - 1);
      const span = Math.max(0, Math.round(w * (t < 0.35 ? (t / 0.35) : (1 - (t - 0.35) / 0.65))));
      const py = y - r;
      vCtx.fillStyle = pal.K0; vCtx.fillRect(x - span - 1, py, span * 2 + 3, 1);
      vCtx.fillStyle = pal.GREEN.dark; vCtx.fillRect(x - span, py, span * 2 + 1, 1);
      if (span >= 1) { vCtx.fillStyle = pal.GREEN.mid; vCtx.fillRect(x - span, py, span + 1, 1); }
      vCtx.fillStyle = t > 0.55 ? pal.K3 : pal.GREEN.hi; vCtx.fillRect(x - Math.max(0, span - 1), py, 1, 1);
    }
  };
  const fangs = [
    { ox: -9, dy: 0,  h: 7, w: 2, d: 0.06, vx: -5 },
    { ox: 0,  dy: -4, h: 9, w: 3, d: 0.00, vx: 0  },
    { ox: 9,  dy: 1,  h: 7, w: 2, d: 0.10, vx: 5  }
  ];
  for (const fg of fangs) {
    const fp = clamp((prog - fg.d) / 0.72, 0, 1);
    if (fp <= 0.02 || fp >= 0.96) continue;
    const arc = Math.sin(fp * Math.PI) * 10 * sc;
    const fx0 = Math.round(icx + fg.ox + fg.vx * fp);
    const fy0 = Math.round(midY + fg.dy + 6 - arc);
    drawAcidFang(fx0, fy0, Math.max(4, Math.round(fg.h * sc * (0.65 + 0.35 * fade))), fg.w);
  }
  // 蚀刻受击星芒（克制 1 枚核心 + 1 圈地面细环）
  if (prog < 0.52) drawPixelSpark(vCtx, icx, midY, Math.round(4 * sc), pal.GREEN.hi, pal.K0);
  drawShockRing(vCtx, icx, gy - 2, Math.round(14 * sc), 4, prog, pal, pal.GREEN);
}
function drawArcaneBolt(vCtx, fromX, fromY, targetX, targetY, dir, prog, sc, seed, pal, tone, mat = 'thermal_flame') {
  if (prog <= 0 || prog >= 1) return;
  const sx = Math.round(fromX + dir * 12), sy = Math.round(fromY - 4);
  const ex = Math.round(targetX), ey = Math.round(targetY - 2);
  const flightP = clamp(prog / 0.62, 0, 1);
  const posAt = (t) => ({
    x: Math.round(lerp(sx, ex, easeOutCubic(t))),
    y: Math.round(lerp(sy, ey, easeOutCubic(t)) - Math.sin(t * Math.PI) * 5)
  });

  // 1) CQ 标志性侧立像素魔法阵
  if (prog < 0.42) drawCqMagicCircle(vCtx, sx - dir * 2, sy, dir, prog / 0.42, pal, tone);

  // 2) 高对比双色流光丝带拖尾 + 跳跃星点
  if (flightP < 0.96) {
    for (let t = 7; t >= 1; t--) {
      const tp = clamp(flightP - t * 0.055, 0, 1);
      if (tp <= 0.02) continue;
      const pt = posAt(tp);
      const w = t <= 2 ? 3 : (t <= 4 ? 2 : 1);
      const wy = pt.y + Math.round(Math.sin(tp * 22 + t) * 1.5);
      vCtx.fillStyle = pal.K0; vCtx.fillRect(pt.x - 1, wy - (w >> 1) - 1, w + 2, w + 2);
      vCtx.fillStyle = t <= 2 ? pal.K3 : (t <= 4 ? tone.hi : tone.mid);
      vCtx.fillRect(pt.x, wy - (w >> 1), w, w);
    }
  }

  // 3) CQ 饱满像素法球/棱枪/毒泡/圣箭本体
  if (flightP < 0.96) {
    const cur = posAt(flightP), cx = cur.x, cy = cur.y;
    if (mat === 'cryo_shard') {
      // CQ 极冰棱枪（大号尖锐冰晶矛 + 侧晶翼 + 纯白中心脊）
      for (let i = -7; i <= 7; i++) {
        const px = cx + dir * i;
        const hh = i < 0 ? Math.max(0, Math.floor((7 + i) * 0.55)) : Math.max(0, Math.floor((7 - i) * 0.65));
        vCtx.fillStyle = pal.K0; vCtx.fillRect(px, cy - hh - 1, 1, hh * 2 + 3);
        vCtx.fillStyle = tone.mid; vCtx.fillRect(px, cy - hh, 1, hh * 2 + 1);
        vCtx.fillStyle = tone.hi; vCtx.fillRect(px, cy - hh, 1, Math.max(1, hh));
        if (Math.abs(i) <= 4) { vCtx.fillStyle = pal.K3; vCtx.fillRect(px, cy, 1, 1); }
      }
      drawPixelSpark(vCtx, cx - dir * 3, cy - 4, 2, pal.K3, pal.K0);
    } else if (mat === 'caustic_mist') {
      // CQ 晶亮剧毒球弹（主毒泡 + 2 颗绕转小毒珠）
      drawCqBubble(vCtx, cx, cy, 4.5 * sc, pal, pal.GREEN);
      drawCqBubble(vCtx, cx - dir * 5, cy - 3, 2, pal, pal.GREEN);
      drawCqBubble(vCtx, cx - dir * 4, cy + 4, 2, pal, pal.GREEN);
    } else if (mat === 'shadow_void') {
      // CQ 暗影月轮魔球（双层旋转黑紫弯月 + 白炽魔眼）
      vCtx.fillStyle = pal.K0; vCtx.fillRect(cx - 6, cy - 5, 13, 11); vCtx.fillRect(cx - 5, cy - 6, 11, 13);
      vCtx.fillStyle = tone.hi; vCtx.fillRect(cx - 5, cy - 4, 11, 9); vCtx.fillRect(cx - 4, cy - 5, 9, 11);
      vCtx.fillStyle = tone.dark; vCtx.fillRect(cx - 4, cy - 3, 9, 7);
      vCtx.fillStyle = pal.K0; vCtx.fillRect(cx - 2, cy - 2, 5, 5);
      vCtx.fillStyle = pal.K3; vCtx.fillRect(cx + dir, cy - 1, 2, 3);
    } else if (mat === 'holy_light') {
      // CQ 圣光羽翼裁决箭（金色羽翼尾 + 亮白圣枪尖）
      drawCenteredPxLine(vCtx, cx - dir * 8, cy, cx + dir * 7, cy, pal.K0, 5);
      drawCenteredPxLine(vCtx, cx - dir * 7, cy, cx + dir * 6, cy, pal.GOLD.mid, 3);
      drawCenteredPxLine(vCtx, cx - dir * 6, cy, cx + dir * 7, cy, pal.K3, 1);
      // 羽翼
      vCtx.fillStyle = pal.K0; vCtx.fillRect(cx - dir * 6 - 1, cy - 5, 5, 11);
      vCtx.fillStyle = pal.GOLD.hi; vCtx.fillRect(cx - dir * 6, cy - 4, 3, 9);
      vCtx.fillStyle = pal.K3; vCtx.fillRect(cx - dir * 5, cy - 3, 1, 7);
    } else {
      // CQ 招牌烈焰火球（饱满炽金白核 + 跃动火焰冠 + 火星绕转）
      const r = Math.max(4, Math.round(5 * sc));
      vCtx.fillStyle = pal.K0;
      vCtx.fillRect(cx - r - 1, cy - r, r * 2 + 3, r * 2 + 1);
      vCtx.fillRect(cx - r, cy - r - 1, r * 2 + 1, r * 2 + 3);
      vCtx.fillStyle = tone.mid;
      vCtx.fillRect(cx - r, cy - r, r * 2 + 1, r * 2 + 1);
      vCtx.fillStyle = pal.GOLD.mid;
      vCtx.fillRect(cx - r + 1, cy - r + 1, r * 2 - 1, r * 2 - 1);
      vCtx.fillStyle = pal.GOLD.hi;
      vCtx.fillRect(cx - 2, cy - 2, 5, 5);
      vCtx.fillStyle = pal.K3;
      vCtx.fillRect(cx - 1 + dir, cy - 1, 3, 3);
      // 后拉火焰双舌
      vCtx.fillStyle = pal.K0; vCtx.fillRect(cx - dir * (r + 5), cy - 3, 5, 2); vCtx.fillRect(cx - dir * (r + 4), cy + 2, 5, 2);
      vCtx.fillStyle = tone.hi; vCtx.fillRect(cx - dir * (r + 4), cy - 3, 4, 1); vCtx.fillRect(cx - dir * (r + 3), cy + 2, 4, 1);
    }
  } else {
    // CQ 命中双层同心能量爆环
    const bp = clamp((prog - 0.58) / 0.42, 0, 1);
    drawShockRing(vCtx, ex, ey + 2, Math.round(18 * sc), 6, bp, pal, tone);
    if (bp < 0.52) {
      drawPixelSpark(vCtx, ex, ey, Math.round(6 * sc), pal.K3, pal.K0);
      drawShockRing(vCtx, ex, ey + 2, Math.round(11 * sc), 4, bp / 0.52, pal, pal.GOLD);
    }
  }
}

// 4) 精致木刻穿刺（支持 6 变体：柳叶红缨枪/骑士骑枪/方天长戟 | 碗手细剑/双持匕首/三棱破甲刺）
function drawThrustCone(vCtx, fromX, fromY, targetX, targetY, prog, dir, sc, pal, tone, isLightRapier = false, variantId = '') {
  if (prog <= 0 || prog >= 1) return;
  const advance = prog < 0.42 ? easeOutExpo(prog / 0.42) : (prog < 0.74 ? 1 : (1 - easeInQuad((prog - 0.74) / 0.26)));
  const fade = prog > 0.80 ? (1 - (prog - 0.80) / 0.20) : 1;
  if (fade <= 0.08) return;

  const startX = Math.round(fromX + dir * 8), startY = Math.round(fromY + 1);
  const reachX = Math.round(targetX + dir * Math.round((isLightRapier ? 6 : 8) * sc));
  const reachY = Math.round(targetY - 1);
  const tipX = Math.round(lerp(startX + dir * 8, reachX, advance));
  const tipY = Math.round(lerp(startY, reachY, advance));

  if (isLightRapier) {
    const rVar = variantId || 'rapier_cup';
    if (rVar === 'rapier_dagger') {
      // 双持匕首：一高一低双短宽刃交错猛刺（带短横护手与血槽反光）
      const daggers = [
        { dy: -5, d: 0.00, len: 13 },
        { dy: 4,  d: 0.16, len: 14 }
      ];
      for (const dg of daggers) {
        const tp = clamp((prog - dg.d) / 0.62, 0, 1);
        if (tp <= 0 || tp >= 1) continue;
        const ext = tp < 0.42 ? easeOutExpo(tp / 0.42) : (1 - easeInQuad((tp - 0.42) / 0.58));
        const tx = Math.round(lerp(startX + dir * 8, reachX + dir * 2, ext));
        const ty = reachY + dg.dy;
        const hx = tx - dir * Math.round(dg.len * sc);
        const x0 = Math.min(hx, tx), bw = Math.abs(tx - hx);
        // 宽短匕首刃（根部3px厚收尖）
        vCtx.fillStyle = pal.K0; vCtx.fillRect(x0 - 1, ty - 2, bw + 3, 5);
        vCtx.fillStyle = pal.K2; vCtx.fillRect(x0, ty, bw, 2);
        vCtx.fillStyle = pal.K3; vCtx.fillRect(x0, ty - 1, bw, 1);
        vCtx.fillStyle = tone.hi; vCtx.fillRect(tx - dir * 3, ty, 3, 1);
        // 短柄 + 窄横格
        vCtx.fillStyle = pal.K0; vCtx.fillRect(hx - 1, ty - 3, 3, 7); vCtx.fillRect(hx - dir * 4, ty - 1, 5, 3);
        vCtx.fillStyle = pal.GOLD.mid; vCtx.fillRect(hx, ty - 2, 1, 5);
        vCtx.fillStyle = pal.K1; vCtx.fillRect(hx - dir * 3, ty, 3, 1);
        if (tp > 0.18 && tp < 0.70) drawPixelSpark(vCtx, tx + dir, ty, tp < 0.40 ? 3 : 2, pal.K3, pal.K0);
      }
      return;
    }
    if (rVar === 'rapier_estoc') {
      // 三棱破甲刺：单次贯通重刺 + 棱脊加粗剑身 + 破风双环 + 宽翼十字护手
      const hx = tipX - dir * Math.round(28 * sc);
      const x0 = Math.min(hx, tipX), bw = Math.abs(tipX - hx);
      if (prog >= 0.14 && prog < 0.74) {
        const rp = clamp((prog - 0.14) / 0.60, 0, 1);
        const rx = tipX - dir * Math.round(6 + rp * 6), ry = Math.max(3, Math.round((3 + rp * 7) * sc));
        for (let a = 0; a < 12; a++) {
          const ang = (a / 12) * Math.PI * 2;
          vCtx.fillStyle = Math.cos(ang) * dir > 0 ? tone.hi : pal.K2;
          vCtx.fillRect(Math.round(rx + Math.cos(ang) * 2), Math.round(tipY + Math.sin(ang) * ry), 1, 1);
        }
      }
      vCtx.fillStyle = pal.K0; vCtx.fillRect(x0 - 1, tipY - 2, bw + 3, 5);
      vCtx.fillStyle = pal.K1; vCtx.fillRect(x0, tipY + 1, bw, 1);
      vCtx.fillStyle = pal.K2; vCtx.fillRect(x0, tipY, bw, 1);
      vCtx.fillStyle = pal.K3; vCtx.fillRect(x0, tipY - 1, bw, 1);
      vCtx.fillStyle = tone.hi; vCtx.fillRect(tipX - dir * 4, tipY, 5, 1);
      // 菱形宽翼护手 + 重配重球
      vCtx.fillStyle = pal.K0; vCtx.fillRect(hx - 2, tipY - 5, 5, 11);
      vCtx.fillStyle = pal.GOLD.mid; vCtx.fillRect(hx - 1, tipY - 4, 3, 9);
      vCtx.fillStyle = pal.GOLD.hi; vCtx.fillRect(hx, tipY - 4, 1, 9);
      vCtx.fillStyle = pal.K0; vCtx.fillRect(hx - dir * 5, tipY - 2, 5, 5);
      vCtx.fillStyle = pal.K3; vCtx.fillRect(hx - dir * 4, tipY - 1, 3, 3);
      if (prog > 0.18 && prog < 0.72) drawPixelSpark(vCtx, tipX + dir * 2, tipY, 4, pal.K3, pal.K0);
      return;
    }
    // 基准型 rapier_cup：碗手细剑（Z 字三段极速点刺残影 + 镂空碗形护手）
    const thrusts = [
      { dy: -5, d: 0.00, len: 20 },
      { dy: 4,  d: 0.14, len: 22 },
      { dy: -1, d: 0.28, len: 25 }
    ];
    for (const th of thrusts) {
      const tp = clamp((prog - th.d) / 0.56, 0, 1);
      if (tp <= 0 || tp >= 1) continue;
      const ext = tp < 0.45 ? easeOutExpo(tp / 0.45) : (1 - easeInQuad((tp - 0.45) / 0.55));
      const tx = Math.round(lerp(startX + dir * 6, reachX, ext));
      const ty = reachY + th.dy;
      const hx = tx - dir * Math.round(th.len * sc);
      drawCenteredPxLine(vCtx, hx, ty, tx, ty, pal.K0, 3);
      drawCenteredPxLine(vCtx, hx, ty, tx, ty, pal.K3, 1);
      vCtx.fillStyle = tone.hi; vCtx.fillRect(tx - dir * 3, ty, 4, 1);
      vCtx.fillStyle = pal.K0; vCtx.fillRect(hx - 2, ty - 3, 4, 7);
      vCtx.fillStyle = pal.GOLD.hi; vCtx.fillRect(hx - 1, ty - 2, 2, 5);
      vCtx.fillStyle = pal.K0; vCtx.fillRect(hx - dir, ty - 1, 1, 3);
      vCtx.fillStyle = pal.K3; vCtx.fillRect(hx - dir * 3, ty, 2, 1);
      if (tp > 0.20 && tp < 0.72) drawPixelSpark(vCtx, tx + dir, ty, tp < 0.42 ? 3 : 2, pal.K3, pal.K0);
    }
    return;
  }

  // 长矛系 3 变体：spear_willow（柳叶红缨枪） / spear_lance（骑士骑枪） / spear_halberd（方天长戟）
  const sVar = variantId || 'spear_willow';
  const spearLen = Math.max(26, Math.round((sVar === 'spear_lance' ? 38 : 36) * sc));
  const buttX = tipX - dir * spearLen;

  // 1) 空心椭圆破风气圈
  if (prog >= 0.14 && prog < 0.78) {
    const rp = clamp((prog - 0.14) / 0.64, 0, 1);
    const ringList = sVar === 'spear_lance'
      ? [{ off: 6, rMax: 11, col: pal.K3 }, { off: 15, rMax: 8, col: tone.hi }, { off: 24, rMax: 5, col: pal.GOLD.hi }]
      : [{ off: 7, rMax: 9, col: pal.K3 }, { off: 16, rMax: 6, col: tone.hi }];
    for (const ring of ringList) {
      const rx = tipX - dir * Math.round(ring.off + rp * 5);
      const ry = Math.max(3, Math.round((3 + rp * ring.rMax) * sc));
      for (let a = 0; a < 14; a++) {
        const ang = (a / 14) * Math.PI * 2;
        const px = Math.round(rx + Math.cos(ang) * 2), py = Math.round(tipY + Math.sin(ang) * ry);
        if (rp > 0.6 && ((a & 1) === 1)) continue;
        vCtx.fillStyle = pal.K0; vCtx.fillRect(px, py + 1, 1, 1);
        vCtx.fillStyle = Math.cos(ang) * dir > 0 ? ring.col : pal.K2; vCtx.fillRect(px, py, 1, 1);
      }
    }
  }

  if (sVar === 'spear_lance') {
    // 骑士骑枪：锥形螺旋粗重枪体 + 大号漏斗护手盘 + 骑枪小旗
    const guardX = buttX + dir * 8;
    const coneLen = Math.max(16, Math.abs(tipX - guardX));
    // 后段握柄
    drawCenteredPxLine(vCtx, buttX, tipY, guardX, tipY, pal.K0, 4);
    drawCenteredPxLine(vCtx, buttX, tipY, guardX, tipY, pal.GOLD.dark, 2);
    // 锥形螺旋重钢骑枪身
    for (let i = 0; i <= coneLen; i++) {
      const t = i / coneLen;
      const hh = Math.max(0, Math.round((1 - t) * 4));
      const px = guardX + dir * i;
      vCtx.fillStyle = pal.K0; vCtx.fillRect(px, tipY - hh - 1, 1, hh * 2 + 3);
      vCtx.fillStyle = ((i >> 1) % 3 === 0) ? tone.mid : pal.K2; vCtx.fillRect(px, tipY - hh, 1, hh * 2 + 1);
      vCtx.fillStyle = pal.K3; vCtx.fillRect(px, tipY - hh, 1, Math.max(1, hh));
    }
    // 大号骑士漏斗护盘
    vCtx.fillStyle = pal.K0; vCtx.fillRect(guardX - 2, tipY - 6, 5, 13);
    vCtx.fillStyle = pal.GOLD.mid; vCtx.fillRect(guardX - 1, tipY - 5, 3, 11);
    vCtx.fillStyle = pal.GOLD.hi; vCtx.fillRect(guardX + (dir > 0 ? 1 : -1), tipY - 5, 1, 11);
    if (prog >= 0.18 && prog < 0.72) drawPixelSpark(vCtx, tipX + dir * 2, tipY, Math.max(3, Math.round(5 * sc)), pal.K3, pal.K0);
    return;
  }

  const neckX = tipX - dir * 10;
  // 2) 修长杆身（单层黑墨描边 + 上缘亮木高光 + 金属箍节）
  drawCenteredPxLine(vCtx, buttX, tipY, neckX, tipY, pal.K0, 3);
  vCtx.fillStyle = pal.GOLD.dark; vCtx.fillRect(Math.min(buttX, neckX), tipY, Math.abs(neckX - buttX), 1);
  vCtx.fillStyle = pal.K3; vCtx.fillRect(Math.min(buttX, neckX), tipY - 1, Math.abs(neckX - buttX), 1);
  vCtx.fillStyle = pal.GOLD.hi; vCtx.fillRect(neckX - dir, tipY - 1, 2, 3);

  if (sVar === 'spear_halberd') {
    // 方天长戟：细长中刺尖 + 上下双月牙侧戟刃（极高辨识度）
    const cX = neckX + dir * 2;
    // 上下双月牙侧刃
    for (const sy of [-1, 1]) {
      vCtx.fillStyle = pal.K0;
      vCtx.fillRect(cX - dir * 3, tipY + sy * 2 - (sy < 0 ? 5 : 0), 7, 6);
      vCtx.fillStyle = pal.K2;
      vCtx.fillRect(cX - dir * 2, tipY + sy * 2 - (sy < 0 ? 3 : 0), 4, 4);
      vCtx.fillStyle = pal.K3;
      vCtx.fillRect(cX + dir, tipY + sy * 3 - (sy < 0 ? 3 : 0), 2, 4);
      vCtx.fillStyle = tone.hi;
      vCtx.fillRect(cX + dir * 2, tipY + sy * 5, 1, 2);
    }
    // 中央修长枪尖
    const hProf = [1, 1, 2, 2, 1, 1, 1, 1, 0, 0];
    for (let i = 0; i < hProf.length; i++) {
      const px = neckX + dir * (i + 1), hh = hProf[i];
      vCtx.fillStyle = pal.K0; vCtx.fillRect(px, tipY - hh - 1, 1, hh * 2 + 3);
      vCtx.fillStyle = pal.K2; vCtx.fillRect(px, tipY, 1, hh + 1);
      vCtx.fillStyle = pal.K3; vCtx.fillRect(px, tipY - hh, 1, hh + 1);
    }
    if (prog >= 0.18 && prog < 0.72) drawPixelSpark(vCtx, tipX + dir * 2, tipY, Math.max(2, Math.round(4 * sc)), pal.K3, pal.K0);
    return;
  }

  // 基准型 spear_willow：柳叶红缨枪（飘动双段红/金枪缨 + 柳叶钢枪头）
  const sway = Math.round(Math.sin(prog * 18) * 1.2);
  const tx0 = neckX - dir * 2;
  vCtx.fillStyle = pal.K0; vCtx.fillRect(tx0 - dir * 4, tipY + 1, 6, 3);
  vCtx.fillStyle = tone.mid; vCtx.fillRect(tx0 - dir * 3, tipY + 1, 4, 2);
  vCtx.fillStyle = tone.hi; vCtx.fillRect(tx0 - dir * 5, tipY + 2 + sway, 3, 1);
  const profile = [1, 2, 2, 3, 2, 2, 1, 1, 1, 0];
  for (let i = 0; i < profile.length; i++) {
    const px = neckX + dir * (i + 1), hh = profile[i];
    vCtx.fillStyle = pal.K0; vCtx.fillRect(px, tipY - hh - 1, 1, hh * 2 + 3);
  }
  for (let i = 0; i < profile.length; i++) {
    const px = neckX + dir * (i + 1), hh = profile[i];
    vCtx.fillStyle = pal.K2; vCtx.fillRect(px, tipY, 1, hh + 1);
    vCtx.fillStyle = pal.K3; vCtx.fillRect(px, tipY - hh, 1, hh + 1);
    if (i >= 7) { vCtx.fillStyle = tone.hi; vCtx.fillRect(px, tipY, 1, 1); }
  }
  if (prog >= 0.18 && prog < 0.72) {
    drawPixelSpark(vCtx, tipX + dir * 2, tipY, Math.max(2, Math.round((prog < 0.40 ? 4 : 2) * sc)), pal.K3, pal.K0);
  }
}

// 5) 实体像素近身重压（支持 3 变体：重钢拳套 / 利爪拳刃 / 缠布武僧拳）
function drawKineticBurst(vCtx, cx, cy, dir, prog, sc, pal, tone, variantId = '') {
  if (prog <= 0 || prog >= 1) return;
  const fVar = variantId || 'fist_gauntlet';
  const icx = Math.round(cx), icy = Math.round(cy);
  const punchP = prog < 0.42 ? easeOutExpo(prog / 0.42) : (prog < 0.65 ? 1 : (1 - easeInQuad((prog - 0.65) / 0.35)));
  const fx = Math.round(icx - dir * Math.round((1 - punchP) * 16 + 4));
  const fy = icy;

  // 1) 压缩空气圆弧波纹（武僧拳升级为双层外扩气掌波纹）
  if (prog >= 0.14) {
    const wp = clamp((prog - 0.14) / 0.86, 0, 1);
    const fade = 1 - wp;
    const layers = fVar === 'fist_monk'
      ? [{ d: 0, rx: 5, ry: 13, col: pal.K3 }, { d: 5, rx: 4, ry: 10, col: pal.GOLD.hi }, { d: 10, rx: 3, ry: 7, col: tone.hi }]
      : [{ d: 0, rx: 4, ry: 11, col: pal.K3 }, { d: 5, rx: 3, ry: 8, col: tone.hi }];
    for (const layer of layers) {
      const rx = Math.max(2, Math.round((layer.rx + wp * 6) * sc));
      const ry = Math.max(4, Math.round((layer.ry + wp * 9) * sc));
      const ox = icx + dir * Math.round(layer.d + wp * 5);
      for (let a = -6; a <= 6; a++) {
        const ang = (dir > 0 ? 0 : Math.PI) + a * 0.22;
        const px = Math.round(ox + Math.cos(ang) * rx), py = Math.round(icy + Math.sin(ang) * ry);
        if (fade < 0.55 && ((a & 1) === 0)) continue;
        vCtx.fillStyle = pal.K0; vCtx.fillRect(px - 1, py - 1, 3, 3);
        vCtx.fillStyle = fade > 0.45 ? layer.col : pal.K2; vCtx.fillRect(px, py, 1, 1);
      }
    }
  }
  // 2) 实体拳/爪/掌本体
  if (prog < 0.82) {
    if (fVar === 'fist_monk') {
      // 缠布武僧拳：修长竖掌推击 + 交叉白绷带缠腕 + 掌心金气核
      const fw = 7, fh = 9;
      const x0 = fx - (fw >> 1), y0 = fy - (fh >> 1);
      const cuffX = dir > 0 ? (x0 - 5) : (x0 + fw);
      vCtx.fillStyle = pal.K0; vCtx.fillRect(cuffX - 1, y0 + 1, 7, fh - 2);
      vCtx.fillStyle = pal.K3; vCtx.fillRect(cuffX, y0 + 2, 5, fh - 4);
      vCtx.fillStyle = pal.K2; vCtx.fillRect(cuffX + 1, y0 + 2, 1, fh - 4); vCtx.fillRect(cuffX + 3, y0 + 2, 1, fh - 4);
      // 竖掌外框 + 掌心炽金气劲
      vCtx.fillStyle = pal.K0; vCtx.fillRect(x0 - 1, y0, fw + 2, fh); vCtx.fillRect(x0, y0 - 1, fw, fh + 2);
      vCtx.fillStyle = pal.GOLD.hi; vCtx.fillRect(x0, y0, fw, fh);
      vCtx.fillStyle = pal.K3; vCtx.fillRect(dir > 0 ? (x0 + fw - 2) : x0, y0 + 1, 2, fh - 2);
      vCtx.fillStyle = tone.mid; vCtx.fillRect(x0 + 2, y0 + 3, 3, 3);
    } else {
      const fw = 9, fh = 7;
      const x0 = fx - (fw >> 1), y0 = fy - (fh >> 1);
      const cuffX = dir > 0 ? (x0 - 4) : (x0 + fw);
      vCtx.fillStyle = pal.K0; vCtx.fillRect(cuffX - 1, y0, 6, fh);
      vCtx.fillStyle = tone.dark; vCtx.fillRect(cuffX, y0 + 1, 4, fh - 2);
      vCtx.fillStyle = tone.hi; vCtx.fillRect(cuffX + (dir > 0 ? 2 : 1), y0 + 1, 1, fh - 2);
      vCtx.fillStyle = pal.K0;
      vCtx.fillRect(x0 - 1, y0, fw + 2, fh); vCtx.fillRect(x0, y0 - 1, fw, fh + 2);
      vCtx.fillStyle = fVar === 'fist_claw' ? pal.K1 : pal.K2; vCtx.fillRect(x0, y0, fw, fh);
      vCtx.fillStyle = pal.K3; vCtx.fillRect(x0 + 1, y0, fw - 2, 2);
      const knX = dir > 0 ? (x0 + fw - 2) : (x0 + 1);
      vCtx.fillStyle = pal.K0; vCtx.fillRect(knX, y0 + 2, 1, 1); vCtx.fillRect(knX, y0 + 4, 1, 1);
      vCtx.fillStyle = pal.K3; vCtx.fillRect(dir > 0 ? (x0 + fw - 1) : x0, y0 + 1, 1, fh - 2);
      if (fVar === 'fist_claw') {
        // 利爪拳刃：前伸三道寒光钢爪尖（上/中/下错长收尖）
        const baseEdge = dir > 0 ? (x0 + fw) : (x0 - 1);
        for (const [cyOff, cLen] of [[-2, 6], [0, 8], [2, 6]]) {
          const tx = baseEdge + dir * cLen;
          drawCenteredPxLine(vCtx, baseEdge, fy + cyOff, tx, fy + cyOff, pal.K0, 3);
          drawCenteredPxLine(vCtx, baseEdge, fy + cyOff, tx, fy + cyOff, pal.K3, 1);
          vCtx.fillStyle = tone.hi; vCtx.fillRect(tx - dir, fy + cyOff, 2, 1);
        }
      }
    }
  }
  // 3) 击中瞬间白炽气爆核心
  if (prog < 0.48) {
    drawPixelSpark(vCtx, icx + dir * 2, icy, Math.max(3, Math.round(5 * sc)), pal.K3, pal.K0);
  }
}

// 6) 实体枪械与写实枪火（支持 6 变体：左轮/长管步枪/锯短霰弹枪 | 冲锋枪点射/重机枪压制/霰弹扇面）
function drawMuzzleScatter(vCtx, fromX, fromY, targetX, targetY, dir, prog, sc, seed, pal, tone, pellets = 3, variantId = '') {
  if (prog <= 0 || prog >= 1) return;
  const gVar = variantId || 'gun_revolver';
  const isRifle = gVar === 'gun_rifle', isShotgun = gVar === 'gun_shotgun' || gVar === 'gunfire_buckshot';
  const isMg = gVar === 'gunfire_mg', isSmg = gVar === 'gunfire_smg';
  const rng = makeRng(seed ^ 0x901a);
  const recoil = prog < 0.22 ? easeOutExpo(1 - prog / 0.22) : 0;
  if (prog < 0.78) {
    drawWith1pxRim(vCtx, pal.K3, (wCtx) => drawMaterializedFirearm(wCtx, fromX, fromY, dir, recoil, pal, tone, gVar));
  }
  const barrelOff = (isRifle || isMg) ? 24 : 20;
  const muzX = Math.round(fromX + dir * (barrelOff - recoil * 3)), muzY = Math.round(fromY - 2 - recoil * 2);
  if (prog < (isShotgun ? 0.28 : 0.24)) {
    const mf = 1 - prog / (isShotgun ? 0.28 : 0.24);
    const r = Math.max(3, Math.round(((isShotgun ? 5.5 : 4) + 3 * mf) * sc));
    for (let dy = -r; dy <= r; dy++) {
      const sp = Math.max(0, r - Math.abs(dy));
      const len = sp + Math.round(sp * (isShotgun ? 1.1 : 0.8));
      const x0 = dir > 0 ? muzX : (muzX - len);
      vCtx.fillStyle = pal.K0; vCtx.fillRect(x0 - 1, muzY + dy, len + 3, 1);
      vCtx.fillStyle = Math.abs(dy) <= 1 ? pal.K3 : (Math.abs(dy) <= Math.ceil(r * 0.5) ? pal.GOLD.hi : tone.mid);
      vCtx.fillRect(x0, muzY + dy, len + 1, 1);
    }
  }
  if (prog >= 0.08 && prog < 0.46) {
    const smP = (prog - 0.08) / 0.38;
    drawDitheredCloud(vCtx, muzX + dir * (2 + smP * 4), muzY - 2 - smP * 5, 2 + smP * 2.5, (1 - smP) * 0.62, pal.K2, pal.K1);
  }
  const laneOffsets = isMg ? [-7, 5, -2, 3]
    : (isShotgun ? (gVar === 'gunfire_buckshot' ? [-9, -3, 3, 9] : [-7, 0, 7])
    : (isRifle ? [-1, 2] : (isSmg ? [-4, 3, -1] : (pellets >= 4 ? [-6, 5, -1] : [-4, 5]))));
  const cnt = laneOffsets.length;
  const stepGap = isShotgun ? 0.04 : (isMg ? 0.14 : (isSmg ? 0.16 : 0.21));
  const flyDur = isRifle ? 0.18 : 0.22;
  for (let i = 0; i < cnt; i++) {
    const dy = laneOffsets[i];
    const hitX = Math.round(targetX - dir * 4 + (i % 2 === 1 ? -2 : 2)), hitY = Math.round(targetY + dy);
    const shotStart = i * stepGap;
    const flyP = (prog - shotStart) / flyDur;
    if (flyP >= 0 && flyP < 1) {
      const ep = easeOutQuad(flyP);
      const bx = Math.round(lerp(muzX + dir * 2, hitX, ep));
      const by = Math.round(lerp(muzY + Math.round(dy * (isShotgun ? 0.15 : 0.3)), hitY, ep));
      drawWith1pxRim(vCtx, pal.K3, (wCtx) => {
        const bw = isRifle ? 6 : (isShotgun ? 4 : 5);
        const x0 = dir > 0 ? (bx - bw + 1) : (bx - 1);
        wCtx.fillStyle = pal.K0;
        wCtx.fillRect(x0 - 1, by - 2, bw + 2, 5);
        wCtx.fillRect(dir > 0 ? (x0 + bw) : (x0 - 2), by - 1, 2, 3);
        wCtx.fillStyle = pal.GOLD.mid; wCtx.fillRect(x0, by - 1, bw, 3);
        wCtx.fillStyle = pal.GOLD.hi; wCtx.fillRect(x0, by - 1, bw, 1);
        wCtx.fillStyle = pal.K3; wCtx.fillRect(dir > 0 ? (x0 + bw - 1) : (x0 - 1), by - 1, 2, 3);
        wCtx.fillStyle = pal.RED.mid; wCtx.fillRect(dir > 0 ? x0 : (x0 + bw - 1), by - 1, 1, 3);
      });
    }
    const impP = clamp((prog - (shotStart + flyDur * 0.85)) / 0.26, 0, 1);
    if (impP > 0 && impP < 1) {
      if (impP < 0.38) {
        drawPixelSpark(vCtx, hitX, hitY, Math.max(2, Math.round(4.5 * sc)), pal.K3, pal.K0);
      } else {
        const spDist = Math.round(3 + impP * 10 * sc);
        const ang1 = (dir > 0 ? Math.PI : 0) + (i % 2 === 0 ? -0.65 : 0.65) + (rng() - 0.5) * 0.35;
        const sx1 = Math.round(hitX + Math.cos(ang1) * spDist), sy1 = Math.round(hitY + Math.sin(ang1) * spDist + impP * impP * 6);
        vCtx.fillStyle = pal.K0; vCtx.fillRect(sx1 - 1, sy1 - 1, 3, 3);
        vCtx.fillStyle = (i % 2 === 0) ? tone.hi : pal.GOLD.hi; vCtx.fillRect(sx1, sy1, 1, 1);
      }
    }
  }
  const groundY = fromY + 20;
  const shellCnt = isMg ? 3 : Math.min(2, cnt);
  for (let c = 0; c < shellCnt; c++) {
    const cp = clamp((prog - c * 0.08) / 0.85, 0, 1); if (cp <= 0) continue;
    const sx = Math.round(fromX + dir * 4 - dir * (cp * (14 + c * 5)));
    let sy = muzY - 3 - Math.sin(Math.min(1, cp * 1.45) * Math.PI) * 8 + cp * cp * 22;
    if (sy > groundY) sy = groundY - Math.abs(sy - groundY) * 0.35;
    vCtx.fillStyle = pal.K0; vCtx.fillRect(sx - 1, Math.round(sy) - 1, 4, 3);
    vCtx.fillStyle = pal.GOLD.hi; vCtx.fillRect(sx, Math.round(sy), 2, 1);
  }
}

function drawSmokeBlast(vCtx, cx, groundY, baseHalfW, prog, seed, pal) {
  if (prog <= 0 || prog >= 1) return;
  const icx = Math.round(cx), gy = Math.round(groundY), midY = gy - 16, fade = prog > 0.55 ? (1 - (prog - 0.55) / 0.45) : 1, rng = makeRng(seed ^ 0x6701);
  if (prog < 0.22) { const fp = 1 - prog / 0.22; drawDitheredCloud(vCtx, icx, midY, Math.max(4, Math.round((baseHalfW + 5) * (0.5 + 0.6 * fp))), 0.95, pal.K3, pal.GOLD.hi); drawPixelSpark(vCtx, icx, midY, Math.round(6 * fp + 2), pal.K3, pal.K0); }
  drawShockRing(vCtx, icx, gy - 2, Math.round(baseHalfW * 2.5), Math.round(baseHalfW * 0.62), prog, pal, pal.GOLD);
  fillBayer(vCtx, icx - baseHalfW - 4, gy - 2, (baseHalfW + 4) * 2, 3, Math.round(fade * 12), pal.K0);
  const smokeP = easeOutCubic(prog);
  for (const pf of [{ ox: 0, oy: -6 - smokeP * 18, r: 5 + smokeP * 7, c1: pal.K1, c2: pal.K0 }, { ox: -7, oy: -4 - smokeP * 13, r: 4 + smokeP * 5, c1: pal.K2, c2: pal.K1 }, { ox: 7, oy: -5 - smokeP * 14, r: 4 + smokeP * 5, c1: pal.K1, c2: pal.K0 }]) drawDitheredCloud(vCtx, icx + pf.ox, gy + pf.oy, pf.r, fade * 0.88, pf.c1, pf.c2);
  for (let i = 0; i < 10; i++) {
    const ang = -Math.PI * 0.15 - rng() * Math.PI * 0.70, spd = 16 + rng() * 24, ex = Math.round(icx + Math.cos(ang) * spd * prog), ey = Math.round(midY + Math.sin(ang) * spd * prog + 24 * prog * prog);
    if (ey <= gy + 1) { vCtx.fillStyle = pal.K0; vCtx.fillRect(ex - 1, ey - 1, 3, 3); vCtx.fillStyle = (i % 3 === 0) ? pal.GOLD.hi : pal.RED.mid; vCtx.fillRect(ex, ey, i % 3 === 0 ? 2 : 1, 1); }
  }
}
function drawFlamePillar(vCtx, cx, groundY, maxH, baseHalfW, prog, seed, pal, tone, coreTone) {
  if (prog <= 0 || prog >= 1) return;
  // 经典实心像素燃烧火焰（3 簇闭合墨/色相边实心火苗 + 4 帧跳跃火尖 + 白金火心）
  const icx = Math.round(cx), gy = Math.round(groundY);
  const env = prog < 0.22 ? easeOutExpo(prog / 0.22) : (prog > 0.68 ? (1 - (prog - 0.68) / 0.32) : 1);
  if (env <= 0.14) return;
  const frame = Math.floor(prog * 12 + (seed & 7)) % 4;
  const isHd = Boolean(pal && (pal.isFullColor || pal.mode === 'hd2d'));
  const rimCol = isHd ? (tone.rim || tone.dark || pal.K0) : pal.K0;
  const coreCol = isHd ? (tone.core || (coreTone && coreTone.core) || pal.K3) : pal.K3;
  const cHi = (coreTone || pal.GOLD).hi, cMid = (coreTone || pal.GOLD).mid;

  const drawClassicFlame = (fx, fBaseY, fh, fw, tipShift) => {
    const h = Math.max(5, Math.round(fh)), w = Math.max(2, Math.round(fw));
    for (let r = 0; r < h; r++) {
      const t = r / Math.max(1, h - 1);
      // 底部圆润鼓腹，中上部收尖成经典像素火焰轮廓
      const profile = t < 0.28 ? (0.72 + (t / 0.28) * 0.28) : Math.pow(1 - (t - 0.28) / 0.72, 0.82);
      const hw = Math.max(0, Math.round(w * profile));
      const ox = Math.round(fx + (t > 0.45 ? tipShift * ((t - 0.45) / 0.55) : 0));
      const py = fBaseY - r;
      vCtx.fillStyle = rimCol; vCtx.fillRect(ox - hw - 1, py, hw * 2 + 3, 1);
      vCtx.fillStyle = isHd && t > 0.78 ? tone.dark : tone.mid; vCtx.fillRect(ox - hw, py, hw * 2 + 1, 1);
      const midW = Math.max(0, Math.round(hw * 0.68));
      if (t < 0.74 && midW >= 1) {
        vCtx.fillStyle = isHd ? tone.hi : cMid; vCtx.fillRect(ox - midW, py, midW * 2 + 1, 1);
      }
      const hiW = Math.max(0, Math.round(hw * 0.42));
      if (t < 0.50 && hiW >= 1) {
        vCtx.fillStyle = t < 0.26 ? coreCol : cHi; vCtx.fillRect(ox - hiW, py, hiW * 2 + 1, 1);
      }
    }
    // 底部封底边
    vCtx.fillStyle = rimCol; vCtx.fillRect(fx - w, fBaseY + 1, w * 2 + 1, 1);
  };

  const baseH = Math.min(24, Math.max(11, Math.round(maxH * 0.76 * env)));
  const baseW = Math.min(8, Math.max(4, Math.round(baseHalfW * 0.88 * env)));
  const tL = frame % 2 === 0 ? -2 : -1, tC = (frame === 1 ? 1 : (frame === 3 ? -1 : 0)), tR = frame % 2 === 0 ? 1 : 2;
  // 左右副火苗 + 中央主火苗实心叠层
  drawClassicFlame(icx - baseW - 1, gy - 1, baseH * 0.68, baseW * 0.70, tL);
  drawClassicFlame(icx + baseW + 1, gy - 1, baseH * 0.74, baseW * 0.72, tR);
  drawClassicFlame(icx, gy, baseH, baseW, tC);
  // 脱离火尖升腾的实心火星
  if (env > 0.32) {
    for (const [k, ox] of [[0, -5], [1, 5], [2, 0]]) {
      if (!isHd && k === 2) continue;
      const ep = (prog * 1.9 + k * 0.34) % 1;
      const ex = icx + ox + (k === 0 ? tL : (k === 1 ? tR : tC)), ey = Math.round(gy - baseH - 2 - ep * 10);
      vCtx.fillStyle = rimCol; vCtx.fillRect(ex - 1, ey - 1, 4, 4);
      vCtx.fillStyle = k === 0 ? cHi : coreCol; vCtx.fillRect(ex, ey, 2, 2);
    }
  }
}
// drawShockRing 已提升至 00-shared-atomic-kernel.js (K.drawShockRing)
function drawWrapShield(vCtx, style, cx, groundY, dir, prog, rippleP, pal, tone, opts = {}) {
  if (prog <= 0) return;
  const icx = Math.round(cx), gy = Math.round(groundY), midY = gy - 20;
  const slam = easeOutExpo(Math.min(1, prog * 3.0));
  const fade = opts.fade !== undefined ? opts.fade : (prog > 0.78 ? (1 - (prog - 0.78) / 0.22) : 1);
  if (fade <= 0.12) return;
  const shieldX = icx + dir * (13 + Math.round((1 - slam) * 5));
  const sheenRow = Math.round(lerp(0, 18, clamp(rippleP, 0, 1)));
  const sVar = opts.variantId || (style === 'dome' ? 'ward_rhombus' : 'shield_kite');

  if (sVar === 'ward_hex') {
    // 六角奥术盾：六边形青白符文晶格盾 + 6 枚角点魔晶
    const shH = 21, topY = midY - 10;
    drawWith1pxRim(vCtx, tone.hi, (wCtx) => {
      for (let row = 0; row < shH; row++) {
        const py = topY + row;
        const distEnd = Math.min(row, shH - 1 - row);
        const hw = distEnd < 5 ? (2 + distEnd) : 7;
        const x0 = shieldX - hw, w = hw * 2 + 1;
        wCtx.fillStyle = pal.K0; wCtx.fillRect(x0 - 1, py, w + 2, 1);
        wCtx.fillStyle = tone.mid; wCtx.fillRect(x0, py, w, 1);
        if (w > 4) { wCtx.fillStyle = pal.K0; wCtx.fillRect(x0 + 2, py, w - 4, 1); }
        // 内部六角符文横条
        if (row === 5 || row === 10 || row === 15) { wCtx.fillStyle = tone.hi; wCtx.fillRect(x0 + 2, py, w - 4, 1); }
        if (Math.abs(row - sheenRow) <= 0) { wCtx.fillStyle = pal.K3; wCtx.fillRect(x0 + 1, py, w - 2, 1); }
      }
      drawSolidDiamond(wCtx, shieldX, midY, 2, pal, pal.K3, tone.hi);
    });
  } else if (sVar === 'ward_wings') {
    // 圣光翼盾：中央鎏金盾核 + 两侧舒展像素圣光羽翼
    drawWith1pxRim(vCtx, pal.GOLD.hi, (wCtx) => {
      // 左右羽翼（三阶层叠上扬）
      for (const sx of [-1, 1]) {
        for (let f = 0; f < 3; f++) {
          const wx = shieldX + sx * (4 + f * 2), wy = midY - 4 - f * 2;
          wCtx.fillStyle = pal.K0; wCtx.fillRect(wx - 1, wy - 1, 4, 9 - f);
          wCtx.fillStyle = f === 2 ? pal.K3 : pal.GOLD.hi; wCtx.fillRect(wx, wy, 2, 7 - f);
          wCtx.fillStyle = pal.GOLD.mid; wCtx.fillRect(wx, wy + 4 - f, 2, 3);
        }
      }
      // 中央圣盾菱核
      for (let dy = -6; dy <= 6; dy++) {
        const sp = Math.max(1, 4 - Math.floor(Math.abs(dy) * 0.65));
        wCtx.fillStyle = pal.K0; wCtx.fillRect(shieldX - sp - 1, midY + dy, sp * 2 + 3, 1);
        wCtx.fillStyle = pal.GOLD.dark; wCtx.fillRect(shieldX - sp, midY + dy, sp * 2 + 1, 1);
        wCtx.fillStyle = Math.abs(dy) <= 2 ? pal.K3 : pal.GOLD.hi; wCtx.fillRect(shieldX - Math.max(0, sp - 1), midY + dy, Math.max(1, sp * 2 - 1), 1);
      }
    });
  } else if (sVar === 'shield_tower_rect') {
    // 巨型方塔盾：高大直筒重钢矩形盾 + 顶部狭长观察窗 + 铆钉铁框
    const shH = 23, topY = midY - 11, hw = 6;
    drawWith1pxRim(vCtx, tone.hi, (wCtx) => {
      const x0 = shieldX - hw, w = hw * 2 + 1;
      wCtx.fillStyle = pal.K0; wCtx.fillRect(x0 - 1, topY - 1, w + 2, shH + 2);
      wCtx.fillStyle = pal.K2; wCtx.fillRect(x0, topY, w, shH);
      wCtx.fillStyle = pal.K1; wCtx.fillRect(x0 + 2, topY + 2, w - 4, shH - 4);
      // 顶部防爆观察窗
      wCtx.fillStyle = pal.K0; wCtx.fillRect(shieldX - 4, topY + 4, 9, 3);
      wCtx.fillStyle = pal.CYAN.hi; wCtx.fillRect(shieldX - 3, topY + 5, 7, 1);
      // 四角铆钉 + 中段重钢加强筋
      wCtx.fillStyle = pal.K3;
      wCtx.fillRect(x0 + 1, topY + 1, 1, 1); wCtx.fillRect(x0 + w - 2, topY + 1, 1, 1);
      wCtx.fillRect(x0 + 1, topY + shH - 2, 1, 1); wCtx.fillRect(x0 + w - 2, topY + shH - 2, 1, 1);
      wCtx.fillStyle = tone.mid; wCtx.fillRect(x0 + 1, midY + 1, w - 2, 3);
      wCtx.fillStyle = pal.K3; wCtx.fillRect(x0 + 1, topY + Math.min(shH - 2, sheenRow), w - 2, 1);
    });
  } else if (sVar === 'shield_buckler') {
    // 铆钉圆盾：紧凑圆铁环框 + 木钢辐条 + 中央凸起钢盾脐
    const r = 7;
    drawWith1pxRim(vCtx, tone.hi, (wCtx) => {
      for (let dy = -r; dy <= r; dy++) {
        const hw = Math.round(Math.sqrt(Math.max(0, r * r - dy * dy)));
        const py = midY + dy, x0 = shieldX - hw, w = hw * 2 + 1;
        wCtx.fillStyle = pal.K0; wCtx.fillRect(x0 - 1, py, w + 2, 1);
        wCtx.fillStyle = pal.K2; wCtx.fillRect(x0, py, w, 1);
        if (w > 4) { wCtx.fillStyle = pal.GOLD.dark; wCtx.fillRect(x0 + 2, py, w - 4, 1); }
        if (Math.abs(dy) <= 1) { wCtx.fillStyle = tone.mid; wCtx.fillRect(x0 + 1, py, w - 2, 1); }
      }
      // 中央立体盾脐
      wCtx.fillStyle = pal.K0; wCtx.fillRect(shieldX - 3, midY - 3, 7, 7);
      wCtx.fillStyle = pal.K2; wCtx.fillRect(shieldX - 2, midY - 2, 5, 5);
      wCtx.fillStyle = pal.K3; wCtx.fillRect(shieldX - 1, midY - 2, 3, 2);
    });
  } else if (style === 'dome' || sVar === 'ward_rhombus') {
    // 基准型 ward_rhombus：雕纹秘银菱盾
    const shH = 21, topY = midY - 10;
    drawWith1pxRim(vCtx, pal.K3, (wCtx) => {
      for (let row = 0; row < shH; row++) {
        const py = topY + row;
        const taper = row < 3 ? (3 - row) : (row > 13 ? Math.floor((row - 13) * 0.82) : 0);
        const hw = Math.max(1, 6 - taper);
        const x0 = shieldX - hw, w = hw * 2 + 1;
        wCtx.fillStyle = pal.K0; wCtx.fillRect(x0 - 1, py, w + 2, 1);
        wCtx.fillStyle = pal.GOLD.mid; wCtx.fillRect(x0, py, w, 1);
        if (w > 4) { wCtx.fillStyle = pal.K1; wCtx.fillRect(x0 + 2, py, w - 4, 1); }
        wCtx.fillStyle = pal.GOLD.hi; wCtx.fillRect(dir > 0 ? (x0 + w - 2) : (x0 + 1), py, 1, 1);
        if (row === 2 || Math.abs(row - sheenRow) <= 0) { wCtx.fillStyle = pal.K3; wCtx.fillRect(x0 + 1, py, Math.max(1, w - 2), 1); }
      }
      for (let dy = -3; dy <= 3; dy++) {
        const sp = 3 - Math.abs(dy);
        wCtx.fillStyle = pal.K0; wCtx.fillRect(shieldX - sp - 1, midY + dy, sp * 2 + 3, 1);
        wCtx.fillStyle = Math.abs(dy) <= 1 ? pal.K3 : pal.GOLD.hi;
        wCtx.fillRect(shieldX - sp, midY + dy, sp * 2 + 1, 1);
      }
      wCtx.fillStyle = pal.K0; wCtx.fillRect(shieldX - 3, topY - 1, 7, 1); wCtx.fillRect(shieldX - 1, topY + shH, 3, 1);
    });
  } else {
    // 基准型 shield_kite：纹章重钢鸢盾
    const shH = 19, topY = midY - 9;
    drawWith1pxRim(vCtx, tone.hi, (wCtx) => {
      for (let row = 0; row < shH; row++) {
        const py = topY + row;
        const taper = row > 12 ? Math.floor((row - 12) * 0.85) : (row === 0 ? 1 : 0);
        const hw = Math.max(1, 6 - taper);
        const x0 = shieldX - hw, w = hw * 2 + 1;
        wCtx.fillStyle = pal.K0; wCtx.fillRect(x0 - 1, py, w + 2, 1);
        wCtx.fillStyle = pal.K2; wCtx.fillRect(x0, py, w, 1);
        if (w > 4) { wCtx.fillStyle = pal.K1; wCtx.fillRect(x0 + 2, py, w - 4, 1); }
        wCtx.fillStyle = tone.mid; wCtx.fillRect(shieldX, py, 1, 1);
        if (row === 7 || row === 8) { wCtx.fillStyle = tone.hi; wCtx.fillRect(x0 + 1, py, w - 2, 1); }
        if (row === 1 || Math.abs(row - sheenRow) <= 0) { wCtx.fillStyle = pal.K3; wCtx.fillRect(x0 + 1, py, Math.max(1, w - 2), 1); }
      }
      wCtx.fillStyle = pal.K0; wCtx.fillRect(shieldX - 6, topY - 1, 13, 1); wCtx.fillRect(shieldX - 1, topY + shH, 3, 1);
    });
  }
  if (opts.cracking) { drawJaggedLine(vCtx, shieldX - 5, midY - 8, shieldX + 5, midY + 8, 4, 2, 0x7a11, pal.K0, 2); drawJaggedLine(vCtx, shieldX - 5, midY - 8, shieldX + 5, midY + 8, 4, 2, 0x7a11, pal.K3, 1); }
}
function drawCrescentSmear(vCtx, cx, cy, rx, ry, dir, prog, pal, tone, isCrit = false) {
  const icx = Math.round(cx), icy = Math.round(cy), irx = Math.max(7, Math.round(rx)), iry = Math.max(8, Math.round(ry));
  const isHd = Boolean(pal && (pal.isFullColor || pal.mode === 'hd2d'));
  if (isHd) {
    // CQ 爽脆高速 Smear 弧刃：修长锋利新月，三阶饱和色带 + 1~2px 白炽前锋 + 尾端平滑削薄（绝不成块/无洞洞斑）
    const minX = dir > 0 ? Math.max(-irx - 4, -Math.round(irx * 0.22)) : (-irx - 4);
    const maxX = dir < 0 ? Math.min(irx + 4, Math.round(irx * 0.22)) : (irx + 4);
    const tailCut = prog > 0.48 ? clamp((prog - 0.48) / 0.52, 0, 1) : 0;
    const bandThick = isCrit ? 4.4 : 3.2;
    const outerShift = dir * (isCrit ? 2.6 : 1.8);
    const innerShift = outerShift - dir * (bandThick * (1 - tailCut * 0.65));
    const invRx = 1 / irx, invRy = 1 / iry;
    const invInRx = 1 / (irx * 0.88);
    const invInRy = 1 / (iry * 0.94);
    const rimCol = tone.rim || tone.dark || pal.K0;
    const coreCol = tone.core || pal.K3;
    for (let dy = -iry - 2; dy <= iry + 2; dy++) {
      const ny = dy * invRy;
      if (Math.abs(ny) > 1.02) continue;
      // 随播放推进从尾端向斩击末梢收短（自上而下高速划过收尾）
      const sweepY = (ny + 1) * 0.5;
      if (tailCut > 0 && sweepY < tailCut * 0.85) continue;
      const ny2 = ny * ny, nyIn2 = (dy * invInRy) * (dy * invInRy), py = icy + dy;
      for (let dx = minX; dx <= maxX; dx++) {
        const nxOut = (dx - outerShift) * invRx, dOut = nxOut * nxOut + ny2;
        if (dOut <= 1.0) {
          const nxIn = (dx - innerShift) * invInRx, dIn = nxIn * nxIn + nyIn2;
          if (dIn >= 0.94) {
            // 沿锋面法向由外到内：领锋白炽 -> 高光亮带 -> 饱和主色 -> 尾缘深色相收边
            const leadFactor = clamp((dIn - 0.94) / Math.max(0.18, 1.0 - dOut + 0.25), 0, 1);
            let col;
            if (dOut > 0.90) col = coreCol;
            else if (dOut > 0.76 || leadFactor > 0.72) col = tone.hi;
            else if (dIn < 1.01) col = rimCol;
            else if (dIn < 1.08) col = tone.dark;
            else col = tone.mid;
            vCtx.fillStyle = col;
            vCtx.fillRect(icx + dx, py, 1, 1);
          }
        }
      }
    }
    // 刀锋切点飞溅的 3~5 枚锐利带边火星
    if (prog > 0.05 && prog < 0.74) {
      const spCnt = isCrit ? 5 : 3;
      const spP = easeOutCubic(clamp(prog / 0.74, 0, 1));
      for (let s = 0; s < spCnt; s++) {
        const ang = (dir > 0 ? 0 : Math.PI) + ((s / Math.max(1, spCnt - 1)) - 0.5) * 1.45;
        const dist = (irx * 0.88) + spP * (isCrit ? 11 : 7);
        const sx = Math.round(icx + Math.cos(ang) * dist);
        const sy = Math.round(icy + Math.sin(ang) * (iry * 0.85));
        const sz = (s % 2 === 0 && prog < 0.42) ? 2 : 1;
        vCtx.fillStyle = rimCol; vCtx.fillRect(sx - 1, sy - 1, sz + 2, sz + 2);
        vCtx.fillStyle = s % 2 === 0 ? coreCol : tone.hi; vCtx.fillRect(sx, sy, sz, sz);
      }
    }
    return;
  }
  const minX = dir > 0 ? Math.max(-irx - 4, -Math.round(irx * 0.35)) : (-irx - 4), maxX = dir < 0 ? Math.min(irx + 4, Math.round(irx * 0.35)) : (irx + 4);
  const dissolve = prog > 0.55 ? (prog - 0.55) / 0.45 : 0, outerShift = dir * (isCrit ? 3.5 : 2.5), innerShift = dir * (isCrit ? -4.3 : -3.1);
  const invRx = 1 / irx, invRy = 1 / iry, invInRx = 1 / (irx * 0.78), invInRy = 1 / (iry * 0.88);
  for (let dy = -iry - 2; dy <= iry + 2; dy++) {
    const ny = dy * invRy; if (Math.abs(ny) > 1.05) continue;
    const ny2 = ny * ny, nyIn2 = (dy * invInRy) * (dy * invInRy), py = icy + dy, bRow = BAYER_4X4[((py % 4) + 4) % 4];
    for (let dx = minX; dx <= maxX; dx++) {
      const nxOut = (dx - outerShift) * invRx, dOut = nxOut * nxOut + ny2;
      if (dOut <= 1.0) {
        const nxIn = (dx - innerShift) * invInRx, dIn = nxIn * nxIn + nyIn2;
        if (dIn >= 0.82) {
          const bv = bRow[((icx + dx) % 4 + 4) % 4] * 0.0625;
          if (dissolve > 0 && bv < dissolve * 1.25) continue;
          vCtx.fillStyle = dOut > 0.76 ? (isCrit ? tone.mid : (bv > 0.30 ? tone.mid : tone.dark)) : (dIn < 1.04 ? tone.dark : (dOut > 0.52 ? tone.hi : pal.K3));
          vCtx.fillRect(icx + dx, py, 1, 1);
        }
      }
    }
  }
}
// drawCenteredPxLine 已提升至 00-shared-atomic-kernel.js (K.drawCenteredPxLine)
function drawAngularLightning(vCtx, x0, y0, x1, y1, seed, pal, tone, isHeavy = false, prog = 0.45, opts = {}) {
  const p = clamp(prog, 0, 1);
  if (p <= 0.01 || p >= 0.99) return;
  const dx = x1 - x0, dy = y1 - y0, dist = Math.hypot(dx, dy);
  if (dist < 2) return;
  const isHd = Boolean(pal && (pal.isFullColor || pal.mode === 'hd2d'));
  const rimCol = isHd ? (tone.rim || pal.VIOLET.rim || pal.K0) : pal.K0;
  const coreCol = isHd ? (tone.core || pal.K3) : pal.K3;
  const nx = -dy / dist, ny = dx / dist, ux = dx / dist, uy = dy / dist;
  const rng = makeRng(seed ^ 0x91e7);
  const segs = opts.segs || clamp(Math.round(dist / 10), 4, 8);
  const amp = (opts.amp || clamp(dist * 0.14, 3.5, 9.5)) * (isHeavy ? 1.18 : 1.0);

  // 沿垂直法线交替折角生成锐利高压主弧（支持水平/斜向/竖直任意方向）
  const pts = [{ x: Math.round(x0), y: Math.round(y0) }];
  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    const env = Math.sin(t * Math.PI);
    const sign = (i % 2 === 1 ? 1 : -1) * (rng() < 0.18 ? -1 : 1);
    const off = sign * (0.45 + rng() * 0.65) * amp * (0.45 + 0.55 * env);
    const slip = (rng() - 0.5) * (dist / segs) * 0.28;
    pts.push({
      x: Math.round(x0 + dx * t + nx * off + ux * slip),
      y: Math.round(y0 + dy * t + ny * off + uy * slip)
    });
  }
  pts.push({ x: Math.round(x1), y: Math.round(y1) });

  // 三段式时序：0~0.22 穿刺导通 / 0.22~0.64 高压爆闪 / 0.64~1.0 余电断续消散
  const strikeP = p < 0.22 ? easeOutExpo(p / 0.22) : 1;
  const fadeP = p > 0.64 ? clamp((p - 0.64) / 0.36, 0, 1) : 0;
  const drawSegs = Math.max(1, Math.ceil((pts.length - 1) * strikeP));
  const isPeak = p >= 0.16 && p <= 0.58;
  const inkW = fadeP > 0.45 ? 1 : (isHeavy && isPeak ? 4 : 3);
  const midW = fadeP > 0.35 ? 1 : (isHeavy && isPeak ? 3 : 2);

  // 预生成分叉电须（仅在导通后与消散前显现）
  const branches = [];
  const maxBranches = opts.branches !== undefined ? opts.branches : (isHeavy ? 3 : 2);
  if (maxBranches > 0 && strikeP > 0.45 && fadeP < 0.72) {
    for (let b = 0; b < maxBranches; b++) {
      const vi = 1 + Math.floor(((b + 0.5) / maxBranches) * Math.max(1, pts.length - 2));
      if (vi >= drawSegs || vi >= pts.length - 1) continue;
      const base = pts[vi];
      const bSide = ((b + (seed & 1)) % 2 === 0) ? 1 : -1;
      const bLen = (6 + rng() * 8) * (isHeavy ? 1.2 : 0.95) * (1 - fadeP * 0.45);
      const midPt = {
        x: Math.round(base.x + (ux * 0.55 + nx * bSide * 0.85) * (bLen * 0.52)),
        y: Math.round(base.y + (uy * 0.55 + ny * bSide * 0.85) * (bLen * 0.52))
      };
      const tipPt = {
        x: Math.round(midPt.x + (ux * 0.82 + nx * bSide * 0.55) * (bLen * 0.58) + (rng() - 0.5) * 3),
        y: Math.round(midPt.y + (uy * 0.82 + ny * bSide * 0.55) * (bLen * 0.58) + (rng() - 0.5) * 3)
      };
      branches.push([base, midPt, tipPt]);
    }
  }

  // 判断余电断续消散阶段是否跳过某段
  const segAlive = (idx) => fadeP <= 0.15 || (((seed + idx * 13) % 7) / 7) >= fadeP * 0.85;

  // Pass 1：色相深收边（全彩深雷紫/深靛，黑白保持原墨边）
  for (let i = 0; i < drawSegs; i++) {
    if (!segAlive(i)) continue;
    const a = pts[i], b = pts[i + 1];
    drawCenteredPxLine(vCtx, a.x, a.y, b.x, b.y, rimCol, inkW);
  }
  for (const br of branches) {
    drawCenteredPxLine(vCtx, br[0].x, br[0].y, br[1].x, br[1].y, rimCol, 3);
    drawCenteredPxLine(vCtx, br[1].x, br[1].y, br[2].x, br[2].y, rimCol, 2);
  }

  // Pass 2：套色等离子外弧（tone.mid / tone.hi）
  const bodyCol = isPeak ? tone.hi : tone.mid;
  for (let i = 0; i < drawSegs; i++) {
    if (!segAlive(i)) continue;
    const a = pts[i], b = pts[i + 1];
    drawCenteredPxLine(vCtx, a.x, a.y, b.x, b.y, bodyCol, midW);
  }
  for (const br of branches) {
    drawCenteredPxLine(vCtx, br[0].x, br[0].y, br[1].x, br[1].y, tone.mid, 1);
    drawCenteredPxLine(vCtx, br[1].x, br[1].y, br[2].x, br[2].y, tone.hi, 1);
  }

  // Pass 3：1px 炽白电芯 + 锐利微星芒
  for (let i = 0; i < drawSegs; i++) {
    if (!segAlive(i)) continue;
    const a = pts[i], b = pts[i + 1];
    if (fadeP < 0.65) drawCenteredPxLine(vCtx, a.x, a.y, b.x, b.y, coreCol, 1);
    if (i > 0 && isPeak && (i % 2 === 1)) {
      vCtx.fillStyle = coreCol;
      vCtx.fillRect(a.x, a.y, 1, 1);
      if (isHeavy) {
        vCtx.fillStyle = tone.hi;
        vCtx.fillRect(a.x - 1, a.y, 1, 1); vCtx.fillRect(a.x + 1, a.y, 1, 1);
        vCtx.fillRect(a.x, a.y - 1, 1, 1); vCtx.fillRect(a.x, a.y + 1, 1, 1);
      }
    }
  }

  // 导通前端火花 / 落点瞬时放电星芒 / 余电跳点
  if (p < 0.22) {
    const head = pts[drawSegs];
    drawPixelSpark(vCtx, head.x, head.y, isHeavy ? 4 : 3, coreCol, rimCol);
  } else if (isPeak && !opts.noEndSpark) {
    const tail = pts[pts.length - 1];
    drawPixelSpark(vCtx, tail.x, tail.y, isHeavy ? 4 : 2, p < 0.40 ? coreCol : tone.hi, rimCol);
  }
  if (fadeP > 0.15) {
    for (let s = 0; s < (isHeavy ? 5 : 3); s++) {
      const pt = pts[1 + Math.floor(rng() * Math.max(1, pts.length - 2))];
      const sx = pt.x + Math.round((rng() - 0.5) * 10);
      const sy = pt.y + Math.round((rng() - 0.5) * 10);
      vCtx.fillStyle = rimCol; vCtx.fillRect(sx - 1, sy - 1, 3, 3);
      vCtx.fillStyle = (s % 2 === 0) ? coreCol : tone.hi; vCtx.fillRect(sx, sy, 1, 1);
    }
  }
}
function drawTetherLash(vCtx, fromX, fromY, targetX, targetY, dir, prog, pal, tone, variantId = '') {
  if (prog <= 0 || prog >= 1) return;
  const tVar = variantId || 'tether_flail';
  const swingP = clamp(prog / 0.72, 0, 1);
  const ext = easeOutExpo(Math.sin(swingP * Math.PI * 0.85));
  const rootX = Math.round(fromX + dir * 4), rootY = Math.round(fromY - 18);
  const tipX = Math.round(lerp(rootX + dir * 8, targetX, ext));
  const tipY = Math.round(lerp(rootY - 14, targetY - 16, ext));
  const ctrlX = Math.round((rootX + tipX) * 0.5 - dir * 4), ctrlY = Math.round(Math.min(rootY, tipY) - 18 * (1 - ext * 0.35));
  if (prog < 0.78) {
    for (let t = 1; t <= 4; t++) {
      const tp = clamp(ext - t * 0.08, 0, 1);
      const tx = Math.round(lerp(rootX + dir * 8, targetX, tp));
      const ty = Math.round(lerp(rootY - 14, targetY - 16, tp) - Math.sin(tp * Math.PI) * 8);
      const sz = Math.max(1, 3 - Math.floor(t * 0.6));
      vCtx.fillStyle = t === 1 ? tone.hi : tone.mid;
      vCtx.fillRect(tx - sz, ty - sz, sz * 2 + 1, sz * 2 + 1);
    }
  }
  const links = 10;
  for (let s = 0; s < links; s++) {
    const u = s / links, inv = 1 - u;
    const px = Math.round(inv * inv * rootX + 2 * inv * u * ctrlX + u * u * tipX);
    const py = Math.round(inv * inv * rootY + 2 * inv * u * ctrlY + u * u * tipY);
    const horiz = s % 2 === 0;
    const lw = horiz ? 4 : 2, lh = horiz ? 2 : 4;
    vCtx.fillStyle = pal.K0; vCtx.fillRect(px - (lw >> 1) - 1, py - (lh >> 1) - 1, lw + 2, lh + 2);
    vCtx.fillStyle = s > 6 ? tone.hi : pal.K2; vCtx.fillRect(px - (lw >> 1), py - (lh >> 1), lw, lh);
    vCtx.fillStyle = pal.K0; vCtx.fillRect(px, py, 1, 1);
  }
  if (tVar === 'tether_kusarigama') {
    // 倒钩锁镰：链端寒光弯月镰钩刃 + 短柄
    drawCenteredPxLine(vCtx, tipX - dir * 2, tipY + 4, tipX + dir * 2, tipY - 5, pal.K0, 3);
    drawCenteredPxLine(vCtx, tipX - dir * 2, tipY + 4, tipX + dir * 2, tipY - 5, pal.GOLD.dark, 1);
    const hx = tipX + dir * 2, hy = tipY - 5;
    drawCenteredPxLine(vCtx, hx, hy, hx - dir * 7, hy - 2, pal.K0, 4);
    drawCenteredPxLine(vCtx, hx - dir * 7, hy - 2, hx - dir * 9, hy + 3, pal.K0, 3);
    drawCenteredPxLine(vCtx, hx, hy, hx - dir * 7, hy - 2, pal.K3, 2);
    drawCenteredPxLine(vCtx, hx - dir * 7, hy - 2, hx - dir * 9, hy + 3, tone.hi, 1);
  } else if (tVar === 'tether_net') {
    // 捕兽铁网索：展开的菱形网格铁网 + 四角铅坠
    const nr = Math.round(5 + ext * 7);
    for (let k = -nr; k <= nr; k += 4) {
      drawPxLine(vCtx, tipX - nr, tipY + k, tipX + nr, tipY + k, pal.K0, 2);
      drawPxLine(vCtx, tipX + k, tipY - nr, tipX + k, tipY + nr, pal.K0, 2);
      drawPxLine(vCtx, tipX - nr, tipY + k, tipX + nr, tipY + k, pal.K2, 1);
      drawPxLine(vCtx, tipX + k, tipY - nr, tipX + k, tipY + nr, pal.K3, 1);
    }
    for (const [ox, oy] of [[-nr, -nr], [nr, -nr], [-nr, nr], [nr, nr]]) {
      vCtx.fillStyle = pal.K0; vCtx.fillRect(tipX + ox - 2, tipY + oy - 2, 5, 5);
      vCtx.fillStyle = pal.GOLD.hi; vCtx.fillRect(tipX + ox - 1, tipY + oy - 1, 3, 3);
    }
  } else {
    // 基准型 tether_flail：尖刺流星锤
    vCtx.fillStyle = pal.K0;
    vCtx.fillRect(tipX - 4, tipY - 3, 9, 7); vCtx.fillRect(tipX - 3, tipY - 4, 7, 9);
    vCtx.fillStyle = pal.K2;
    vCtx.fillRect(tipX - 3, tipY - 2, 7, 5); vCtx.fillRect(tipX - 2, tipY - 3, 5, 7);
    vCtx.fillStyle = pal.K3; vCtx.fillRect(tipX - 2, tipY - 3, 3, 2);
    vCtx.fillStyle = tone.hi;
    vCtx.fillRect(tipX - 4, tipY - 4, 2, 2); vCtx.fillRect(tipX + 3, tipY - 4, 2, 2);
    vCtx.fillRect(tipX - 4, tipY + 3, 2, 2); vCtx.fillRect(tipX + 3, tipY + 3, 2, 2);
  }
  if (ext > 0.72) drawPixelSpark(vCtx, tipX, tipY, 4, pal.K3, pal.K0);
}
function drawArcLobProjectile(vCtx, fromX, fromY, targetX, targetY, dir, prog, pal, tone, variantId = '') {
  if (prog <= 0 || prog >= 0.98) return;
  const tVar = variantId || 'thrown_grenade';
  const sx = Math.round(fromX + dir * 6), sy = Math.round(fromY - 22), ex = Math.round(targetX), ey = Math.round(targetY - 8);
  const arcH = 26;
  const posAt = (t) => ({ x: Math.round(lerp(sx, ex, t)), y: Math.round(lerp(sy, ey, t) - Math.sin(t * Math.PI) * arcH) });
  for (let t = 6; t >= 1; t--) {
    const tp = Math.max(0, prog - t * 0.045);
    const pt = posAt(tp);
    const w = Math.max(1, 3 - Math.floor(t * 0.45));
    vCtx.fillStyle = pal.K0; vCtx.fillRect(pt.x - w - 1, pt.y - w - 1, w * 2 + 2, w * 2 + 2);
    vCtx.fillStyle = t <= 2 ? (tVar === 'thrown_flask' ? pal.GREEN.hi : (tVar === 'thrown_molotov' ? pal.GOLD.hi : tone.hi)) : (t <= 4 ? tone.mid : pal.K2);
    vCtx.fillRect(pt.x - w, pt.y - w, w * 2, w * 2);
  }
  const cur = posAt(prog);
  if (tVar === 'thrown_molotov') {
    // 燃烧油瓶：细长玻璃瓶颈 + 琥珀火油瓶身 + 顶部跳跃红金布条火苗
    vCtx.fillStyle = pal.K0;
    vCtx.fillRect(cur.x - 3, cur.y - 2, 7, 8); vCtx.fillRect(cur.x - 2, cur.y - 6, 5, 5);
    vCtx.fillStyle = pal.GOLD.dark; vCtx.fillRect(cur.x - 2, cur.y - 1, 5, 6);
    vCtx.fillStyle = pal.RED.mid; vCtx.fillRect(cur.x - 2, cur.y + 1, 5, 4);
    vCtx.fillStyle = pal.K3; vCtx.fillRect(cur.x - 1, cur.y - 5, 3, 4);
    const flY = cur.y - 8 - (Math.floor(prog * 18) % 2);
    vCtx.fillStyle = pal.K0; vCtx.fillRect(cur.x - 2, flY - 1, 5, 4);
    vCtx.fillStyle = pal.RED.mid; vCtx.fillRect(cur.x - 1, flY, 3, 2);
    vCtx.fillStyle = pal.GOLD.hi; vCtx.fillRect(cur.x, flY, 1, 2);
  } else if (tVar === 'thrown_flask') {
    // 炼金毒瓶：圆肚翡翠玻璃瓶 + 木塞瓶口 + 高光酸液反光
    vCtx.fillStyle = pal.K0;
    vCtx.fillRect(cur.x - 4, cur.y - 2, 9, 7); vCtx.fillRect(cur.x - 3, cur.y - 3, 7, 9);
    vCtx.fillRect(cur.x - 2, cur.y - 6, 5, 4);
    vCtx.fillStyle = pal.GREEN.dark; vCtx.fillRect(cur.x - 3, cur.y - 1, 7, 5);
    vCtx.fillStyle = pal.GREEN.mid; vCtx.fillRect(cur.x - 2, cur.y, 5, 4);
    vCtx.fillStyle = pal.GREEN.hi; vCtx.fillRect(cur.x - 2, cur.y - 1, 2, 3);
    vCtx.fillStyle = pal.GOLD.mid; vCtx.fillRect(cur.x - 1, cur.y - 5, 3, 2);
    vCtx.fillStyle = pal.K3; vCtx.fillRect(cur.x - 2, cur.y - 1, 1, 1);
  } else {
    // 基准型 thrown_grenade：黑火药手雷
    vCtx.fillStyle = pal.K0;
    vCtx.fillRect(cur.x - 4, cur.y - 3, 9, 7); vCtx.fillRect(cur.x - 3, cur.y - 4, 7, 9);
    vCtx.fillStyle = pal.K1;
    vCtx.fillRect(cur.x - 3, cur.y - 2, 7, 5); vCtx.fillRect(cur.x - 2, cur.y - 3, 5, 7);
    vCtx.fillStyle = tone.mid; vCtx.fillRect(cur.x - 2, cur.y - 1, 5, 3);
    vCtx.fillStyle = pal.K3; vCtx.fillRect(cur.x - 2, cur.y - 3, 3, 1);
    const sparkY = cur.y - 5 - (Math.floor(prog * 18) % 2);
    vCtx.fillStyle = pal.GOLD.hi; vCtx.fillRect(cur.x, sparkY, 2, 2);
  }
}
// 7) 精致木刻近战武器挥掠（规格表驱动，覆盖剑/刀/斧 3大类 × 3变体 = 9种剪影）
function drawMeleeWeaponSweep(vCtx, cx, cy, dir, prog, sc, weaponKey, pal, tone, isHeavy = false, variantId = '') {
  if (prog <= 0.01 || prog >= 0.78) return;
  const p = easeOutExpo(clamp(prog / 0.54, 0, 1));
  const isAxe = weaponKey === 'blade_axe';
  const isSaber = weaponKey === 'blade_saber';
  const isGreat = variantId === 'sword_greatsword';
  const isScythe = variantId === 'axe_scythe';
  const isKatana = variantId === 'saber_katana';
  const isTangdao = variantId === 'saber_tangdao';

  const pivotX = Math.round(cx - dir * Math.round((isAxe || isGreat ? 17 : 13) * sc));
  const pivotY = Math.round(cy + Math.round((isAxe ? 2 : 1) * sc));
  const baseRad = isScythe ? 27 : (isAxe ? 25 : (isGreat ? 28 : (isKatana || isTangdao ? 24 : (isSaber ? 21 : 23))));
  const rad = Math.round(baseRad * sc);
  const aStart = dir > 0 ? -Math.PI * 0.80 : -Math.PI * 0.20;
  const aEnd = dir > 0 ? Math.PI * 0.26 : Math.PI * 0.74;
  const ang = lerp(aStart, aEnd, p);
  const ux = Math.cos(ang), uy = Math.sin(ang);
  const nx = -uy * dir, ny = ux * dir;

  const hiltX = Math.round(pivotX + ux * Math.round(3 * sc));
  const hiltY = Math.round(pivotY + uy * Math.round(3 * sc));
  const tipX = Math.round(pivotX + ux * rad);
  const tipY = Math.round(pivotY + uy * rad);

  if (isAxe) {
    const aVar = variantId || 'axe_crescent';
    // 修长暗木/铁木长柄
    drawCenteredPxLine(vCtx, hiltX, hiltY, tipX, tipY, pal.K0, 3);
    drawCenteredPxLine(vCtx, hiltX, hiltY, tipX, tipY, aVar === 'axe_scythe' ? pal.K2 : pal.GOLD.dark, 1);
    const hX = Math.round(pivotX + ux * (rad - 4)), hY = Math.round(pivotY + uy * (rad - 4));

    if (aVar === 'axe_scythe') {
      // 长柄战镰：90°大跨度弯月钩镰刃（从柄顶沿法向弯钩延伸 13px）
      const sMidX = Math.round(hX + nx * 7 - ux * 1), sMidY = Math.round(hY + ny * 7 - uy * 1);
      const sTipX = Math.round(hX + nx * 12 - ux * 6), sTipY = Math.round(hY + ny * 12 - uy * 6);
      drawCenteredPxLine(vCtx, hX, hY, sMidX, sMidY, pal.K0, 5);
      drawCenteredPxLine(vCtx, sMidX, sMidY, sTipX, sTipY, pal.K0, 3);
      drawCenteredPxLine(vCtx, hX, hY, sMidX, sMidY, pal.K2, 3);
      drawCenteredPxLine(vCtx, sMidX, sMidY, sTipX, sTipY, pal.K2, 1);
      drawCenteredPxLine(vCtx, Math.round(hX - ux), Math.round(hY - uy), Math.round(sMidX - ux), Math.round(sMidY - uy), pal.K3, 1);
      drawCenteredPxLine(vCtx, Math.round(sMidX - ux), Math.round(sMidY - uy), sTipX, sTipY, tone.hi, 1);
      // 柄顶短尾刺
      vCtx.fillStyle = pal.K0; vCtx.fillRect(tipX - 1, tipY - 1, 3, 3);
      vCtx.fillStyle = pal.GOLD.hi; vCtx.fillRect(tipX, tipY, 1, 1);
      return;
    }

    if (aVar === 'axe_double') {
      // 双刃巨斧：前后对称宽阔双翼弧刃（两面皆开 K3 寒光锋口）
      for (const sideSign of [-1, 1]) {
        for (let s = -4; s <= 4; s++) {
          const reach = (Math.abs(s) >= 3 ? 7 : 5) + (isHeavy ? 1 : 0);
          const root = Math.abs(s) >= 3 ? 2 : 0;
          const ax = Math.round(hX + ux * (s * 0.72) + nx * root * sideSign), ay = Math.round(hY + uy * (s * 0.72) + ny * root * sideSign);
          const bx = Math.round(hX + ux * (s * 0.96) + nx * reach * sideSign), by = Math.round(hY + uy * (s * 0.96) + ny * reach * sideSign);
          drawCenteredPxLine(vCtx, ax, ay, bx, by, pal.K0, 3);
        }
        for (let s = -4; s <= 4; s++) {
          const reach = (Math.abs(s) >= 3 ? 6 : 4) + (isHeavy ? 1 : 0);
          const root = Math.abs(s) >= 3 ? 2 : 0;
          const ax = Math.round(hX + ux * (s * 0.72) + nx * root * sideSign), ay = Math.round(hY + uy * (s * 0.72) + ny * root * sideSign);
          const bx = Math.round(hX + ux * (s * 0.96) + nx * reach * sideSign), by = Math.round(hY + uy * (s * 0.96) + ny * reach * sideSign);
          drawCenteredPxLine(vCtx, ax, ay, bx, by, pal.K2, 1);
          vCtx.fillStyle = Math.abs(s) <= 2 ? pal.K3 : tone.hi;
          vCtx.fillRect(bx, by, 1, 1);
        }
      }
      vCtx.fillStyle = pal.GOLD.hi; vCtx.fillRect(hX, hY, 2, 2);
      return;
    }

    // 基准型 axe_crescent：新月战斧（单侧新月宽刃 + 斧背尖刺）
    drawCenteredPxLine(vCtx, hX, hY, Math.round(hX - nx * 4), Math.round(hY - ny * 4), pal.K0, 3);
    drawCenteredPxLine(vCtx, hX, hY, Math.round(hX - nx * 4), Math.round(hY - ny * 4), pal.K3, 1);
    for (let s = -4; s <= 4; s++) {
      const reach = (Math.abs(s) >= 3 ? 8 : 6) + (isHeavy ? 1 : 0);
      const root = Math.abs(s) >= 3 ? 2 : 0;
      const ax = Math.round(hX + ux * (s * 0.7) + nx * root), ay = Math.round(hY + uy * (s * 0.7) + ny * root);
      const bx = Math.round(hX + ux * (s * 0.95) + nx * reach), by = Math.round(hY + uy * (s * 0.95) + ny * reach);
      drawCenteredPxLine(vCtx, ax, ay, bx, by, pal.K0, 3);
    }
    for (let s = -4; s <= 4; s++) {
      const reach = (Math.abs(s) >= 3 ? 7 : 5) + (isHeavy ? 1 : 0);
      const root = Math.abs(s) >= 3 ? 2 : 0;
      const ax = Math.round(hX + ux * (s * 0.7) + nx * root), ay = Math.round(hY + uy * (s * 0.7) + ny * root);
      const bx = Math.round(hX + ux * (s * 0.95) + nx * reach), by = Math.round(hY + uy * (s * 0.95) + ny * reach);
      drawCenteredPxLine(vCtx, ax, ay, bx, by, pal.K2, 1);
      vCtx.fillStyle = Math.abs(s) <= 2 ? pal.K3 : tone.hi;
      vCtx.fillRect(bx, by, 1, 1);
      vCtx.fillRect(Math.round(bx + nx * 0.6), Math.round(by + ny * 0.6), 1, 1);
    }
    return;
  }

  if (isSaber) {
    const sbVar = variantId || 'saber_scimitar';
    if (sbVar === 'saber_tangdao') {
      // 唐刀·直刀：笔直修长窄刃 + 切刃斜尖 + 鎏金方正吞口护格 + 长直双持柄
      const handleBackX = Math.round(hiltX - ux * 5), handleBackY = Math.round(hiltY - uy * 5);
      drawCenteredPxLine(vCtx, handleBackX, handleBackY, hiltX, hiltY, pal.K0, 3);
      drawCenteredPxLine(vCtx, handleBackX, handleBackY, hiltX, hiltY, pal.RED.dark, 1);
      // 笔直刀背 + 1px 纯白单侧锋刃
      drawCenteredPxLine(vCtx, hiltX, hiltY, tipX, tipY, pal.K0, 4);
      drawCenteredPxLine(vCtx, hiltX, hiltY, tipX, tipY, pal.K2, 2);
      drawCenteredPxLine(vCtx, Math.round(hiltX + nx * 0.9), Math.round(hiltY + ny * 0.9), tipX, tipY, pal.K3, 1);
      // 鎏金方正吞口 + 窄方格
      const gx0 = Math.round(hiltX - nx * 2), gy0 = Math.round(hiltY - ny * 2);
      const gx1 = Math.round(hiltX + nx * 2), gy1 = Math.round(hiltY + ny * 2);
      drawCenteredPxLine(vCtx, gx0, gy0, gx1, gy1, pal.K0, 3);
      drawCenteredPxLine(vCtx, gx0, gy0, gx1, gy1, pal.GOLD.hi, 1);
      const collarX = Math.round(hiltX + ux * 2), collarY = Math.round(hiltY + uy * 2);
      vCtx.fillStyle = pal.GOLD.mid; vCtx.fillRect(collarX - 1, collarY - 1, 2, 2);
      return;
    }
    if (sbVar === 'saber_katana') {
      // 武士刀·太刀：修长微弧单刃 + 极细寒光刃口 + 精巧圆形金镡 + 菱纹长柄
      const handleBackX = Math.round(hiltX - ux * 6), handleBackY = Math.round(hiltY - uy * 6);
      drawCenteredPxLine(vCtx, handleBackX, handleBackY, hiltX, hiltY, pal.K0, 3);
      drawCenteredPxLine(vCtx, handleBackX, handleBackY, hiltX, hiltY, pal.K1, 1);
      vCtx.fillStyle = pal.K3; vCtx.fillRect(Math.round((handleBackX + hiltX) * 0.5), Math.round((handleBackY + hiltY) * 0.5), 1, 1);
      const midX = Math.round((hiltX + tipX) * 0.5 + nx * 1.5);
      const midY = Math.round((hiltY + tipY) * 0.5 + ny * 1.5);
      drawCenteredPxLine(vCtx, hiltX, hiltY, midX, midY, pal.K0, 3);
      drawCenteredPxLine(vCtx, midX, midY, tipX, tipY, pal.K0, 3);
      drawCenteredPxLine(vCtx, hiltX, hiltY, midX, midY, pal.K2, 1);
      drawCenteredPxLine(vCtx, Math.round(hiltX + nx * 0.8), Math.round(hiltY + ny * 0.8), Math.round(midX + nx * 0.8), Math.round(midY + ny * 0.8), pal.K3, 1);
      drawCenteredPxLine(vCtx, midX, midY, tipX, tipY, pal.K3, 1);
      // 精致圆金镡（3×3）
      vCtx.fillStyle = pal.K0; vCtx.fillRect(hiltX - 2, hiltY - 2, 5, 5);
      vCtx.fillStyle = pal.GOLD.hi; vCtx.fillRect(hiltX - 1, hiltY - 1, 3, 3);
      vCtx.fillStyle = pal.GOLD.dark; vCtx.fillRect(hiltX, hiltY, 1, 1);
      return;
    }
    // 基准型 saber_scimitar：弯刀·雁翎（大弧度反曲宽前刃 + 新月护手）
    const midX = Math.round((hiltX + tipX) * 0.5 + nx * 3.4);
    const midY = Math.round((hiltY + tipY) * 0.5 + ny * 3.4);
    drawCenteredPxLine(vCtx, hiltX, hiltY, midX, midY, pal.K0, 4);
    drawCenteredPxLine(vCtx, midX, midY, tipX, tipY, pal.K0, 4);
    drawCenteredPxLine(vCtx, hiltX, hiltY, midX, midY, pal.K2, 2);
    drawCenteredPxLine(vCtx, midX, midY, tipX, tipY, pal.K2, 2);
    drawCenteredPxLine(vCtx, Math.round(hiltX + nx), Math.round(hiltY + ny), Math.round(midX + nx), Math.round(midY + ny), pal.K3, 1);
    drawCenteredPxLine(vCtx, Math.round(midX + nx), Math.round(midY + ny), tipX, tipY, pal.K3, 1);
    const gx0 = Math.round(hiltX - nx * 3.0), gy0 = Math.round(hiltY - ny * 3.0);
    const gx1 = Math.round(hiltX + nx * 3.0), gy1 = Math.round(hiltY + ny * 3.0);
    drawCenteredPxLine(vCtx, gx0, gy0, gx1, gy1, pal.K0, 3);
    drawCenteredPxLine(vCtx, gx0, gy0, gx1, gy1, pal.GOLD.hi, 1);
    return;
  }

  // 剑系 3 变体：sword_knight（骑士长剑） / sword_greatsword（双手巨剑） / sword_broadsword（宽刃阔剑）
  const swVar = variantId || 'sword_knight';
  const bladeInk = swVar === 'sword_greatsword' ? 6 : (swVar === 'sword_broadsword' ? 5 : (isHeavy ? 5 : 4));
  const bladeMid = swVar === 'sword_greatsword' ? 4 : (swVar === 'sword_broadsword' ? 3 : (isHeavy ? 3 : 2));
  const taperFrac = swVar === 'sword_broadsword' ? 0.80 : (swVar === 'sword_greatsword' ? 0.76 : 0.68);
  const midX = Math.round(lerp(hiltX, tipX, taperFrac)), midY = Math.round(lerp(hiltY, tipY, taperFrac));

  drawCenteredPxLine(vCtx, hiltX, hiltY, midX, midY, pal.K0, bladeInk);
  drawCenteredPxLine(vCtx, midX, midY, tipX, tipY, pal.K0, 3);
  drawCenteredPxLine(vCtx, hiltX, hiltY, midX, midY, pal.K2, bladeMid);
  // 双手巨剑带中央血槽暗线 + 亮刃双边
  if (swVar === 'sword_greatsword') {
    drawCenteredPxLine(vCtx, Math.round(hiltX + nx), Math.round(hiltY + ny), Math.round(midX + nx), Math.round(midY + ny), pal.K3, 1);
    drawCenteredPxLine(vCtx, Math.round(hiltX - nx), Math.round(hiltY - ny), Math.round(midX - nx), Math.round(midY - ny), pal.K3, 1);
    drawCenteredPxLine(vCtx, hiltX, hiltY, midX, midY, pal.K1, 1);
  } else {
    drawCenteredPxLine(vCtx, hiltX, hiltY, tipX, tipY, pal.K3, 1);
  }
  // 护手与长柄配重球
  const guardLen = swVar === 'sword_greatsword' ? 7 : (swVar === 'sword_broadsword' ? 5 : (isHeavy ? 6 : 4));
  const gx0 = Math.round(hiltX - nx * guardLen), gy0 = Math.round(hiltY - ny * guardLen);
  const gx1 = Math.round(hiltX + nx * guardLen), gy1 = Math.round(hiltY + ny * guardLen);
  drawCenteredPxLine(vCtx, gx0, gy0, gx1, gy1, pal.K0, 3);
  drawCenteredPxLine(vCtx, gx0, gy0, gx1, gy1, swVar === 'sword_broadsword' ? pal.K3 : pal.GOLD.hi, 1);
  const pomDist = swVar === 'sword_greatsword' ? 6 : 3;
  const pomX = Math.round(hiltX - ux * pomDist), pomY = Math.round(hiltY - uy * pomDist);
  if (swVar === 'sword_greatsword') {
    drawCenteredPxLine(vCtx, pomX, pomY, hiltX, hiltY, pal.K0, 3);
    drawCenteredPxLine(vCtx, pomX, pomY, hiltX, hiltY, pal.GOLD.dark, 1);
  }
  vCtx.fillStyle = pal.K0; vCtx.fillRect(pomX - 1, pomY - 1, 3, 3);
  vCtx.fillStyle = pal.GOLD.mid; vCtx.fillRect(pomX, pomY, 1, 1);
}

// 7b) 精铸战锤挥砸（从 L2b 抽离至 L1，支持 3 变体：八角重钢锤 / 钉头狼牙棒 / 雕纹圣锤）
function drawHammerWeapon(vCtx, targetX, targetY, dir, actP, sc, pal, mTone, intensityTier = 1, isHighDrop = false, isLowSweep = false, variantId = '') {
  const hVar = variantId || 'hammer_maul';
  const swingP = clamp(actP / 0.56, 0, 1);
  const easeSw = easeOutExpo(swingP);
  const pivotX = Math.round(targetX - dir * (isHighDrop ? 16 : 22) * sc);
  const pivotY = Math.round(targetY - (isHighDrop ? 26 : (isLowSweep ? 8 : 14)) * sc);
  const rad = Math.round((isHighDrop ? 28 : 25) * sc);
  const aStart = isLowSweep
    ? (dir > 0 ? Math.PI * 0.32 : Math.PI * 0.68)
    : (dir > 0 ? -Math.PI * (isHighDrop ? 0.96 : 0.86) : -Math.PI * (isHighDrop ? 0.04 : 0.14));
  const aEnd = isLowSweep
    ? (dir > 0 ? -Math.PI * 0.22 : Math.PI * 1.22)
    : (dir > 0 ? 0.14 : Math.PI - 0.14);
  const curAng = lerp(aStart, aEnd, easeSw);
  const headX = Math.round(pivotX + Math.cos(curAng) * rad);
  const headY = Math.round(pivotY + Math.sin(curAng) * rad);

  // 1) 弧形重击残影
  if (actP < 0.72) {
    const fadeA = actP > 0.44 ? 1 - (actP - 0.44) / 0.28 : 1;
    const trailSteps = 12;
    for (let s = 0; s <= trailSteps; s++) {
      const u = s / trailSteps;
      const ang = lerp(aStart, curAng, u);
      const px = Math.round(pivotX + Math.cos(ang) * rad);
      const py = Math.round(pivotY + Math.sin(ang) * rad);
      const w = Math.max(1, Math.round((1.5 + u * 4.2) * sc * fadeA));
      vCtx.fillStyle = pal.K0; vCtx.fillRect(px - w - 1, py - w - 1, w * 2 + 2, w * 2 + 2);
      vCtx.fillStyle = u > 0.72 ? pal.K3 : (u > 0.38 ? mTone.hi : mTone.mid);
      vCtx.fillRect(px - w, py - w, w * 2, w * 2);
    }
  }
  // 2) 规整像素网格三态战锤/狼牙棒/圣锤本体
  if (actP < 0.80) {
    const ux = Math.cos(curAng), uy = Math.sin(curAng);
    const isVerticalHead = Math.abs(ux) >= Math.abs(uy) * 0.85;
    drawWith1pxRim(vCtx, hVar === 'hammer_holy' ? pal.GOLD.hi : mTone.hi, (wCtx) => {
      drawCenteredPxLine(wCtx, pivotX, pivotY, headX, headY, pal.K0, 3);
      drawCenteredPxLine(wCtx, pivotX, pivotY, headX, headY, hVar === 'hammer_holy' ? pal.GOLD.mid : pal.GOLD.dark, 1);
      wCtx.fillStyle = pal.K0; wCtx.fillRect(pivotX - 2, pivotY - 2, 5, 5);
      wCtx.fillStyle = pal.GOLD.hi; wCtx.fillRect(pivotX - 1, pivotY - 1, 3, 3);

      if (hVar === 'hammer_mace') {
        // 钉头狼牙棒：八角铁球 + 8 方向尖锐钢刺
        const r = Math.max(4, Math.round(4.8 * sc));
        wCtx.fillStyle = pal.K0;
        wCtx.fillRect(headX - r - 1, headY - r + 1, r * 2 + 3, r * 2 - 1);
        wCtx.fillRect(headX - r + 1, headY - r - 1, r * 2 - 1, r * 2 + 3);
        wCtx.fillStyle = pal.K1; wCtx.fillRect(headX - r, headY - r + 1, r * 2 + 1, r * 2 - 1);
        wCtx.fillStyle = pal.K2; wCtx.fillRect(headX - r + 1, headY - r, r * 2 - 1, r);
        wCtx.fillStyle = pal.K3; wCtx.fillRect(headX - 1, headY - r + 1, 3, 2);
        const spDist = r + 2;
        for (const [sx, sy] of [[0, -spDist], [0, spDist], [-spDist, 0], [spDist, 0], [-r, -r], [r, -r], [-r, r], [r, r]]) {
          wCtx.fillStyle = pal.K0; wCtx.fillRect(headX + sx - 1, headY + sy - 1, 3, 3);
          wCtx.fillStyle = (sx === 0 || sy === 0) ? pal.K3 : mTone.hi; wCtx.fillRect(headX + sx, headY + sy, 1, 1);
        }
      } else if (hVar === 'hammer_holy') {
        // 雕纹圣锤：鎏金宽翼圣徽锤头 + 圣光十字刻面
        const hw = isVerticalHead ? Math.round(5.2 * sc) : Math.round(7.2 * sc);
        const hh = isVerticalHead ? Math.round(7.2 * sc) : Math.round(5.2 * sc);
        wCtx.fillStyle = pal.K0;
        wCtx.fillRect(headX - hw - 1, headY - hh, hw * 2 + 3, hh * 2 + 1);
        wCtx.fillRect(headX - hw, headY - hh - 1, hw * 2 + 1, hh * 2 + 3);
        wCtx.fillStyle = pal.GOLD.dark; wCtx.fillRect(headX - hw, headY - hh, hw * 2 + 1, hh * 2 + 1);
        wCtx.fillStyle = pal.GOLD.mid; wCtx.fillRect(headX - hw + 1, headY - hh + 1, hw * 2 - 1, hh * 2 - 1);
        wCtx.fillStyle = pal.GOLD.hi; wCtx.fillRect(headX - hw + 1, headY - hh, hw * 2 - 1, 2);
        // 中央亮白圣十字浮雕
        wCtx.fillStyle = pal.K3;
        wCtx.fillRect(headX - 1, headY - Math.min(4, hh - 1), 3, Math.min(9, hh * 2 - 1));
        wCtx.fillRect(headX - Math.min(4, hw - 1), headY - 1, Math.min(9, hw * 2 - 1), 3);
      } else {
        // 基准型 hammer_maul：八角重钢锤
        const hw = isVerticalHead ? Math.round(4.5 * sc) : Math.round(6.5 * sc);
        const hh = isVerticalHead ? Math.round(6.5 * sc) : Math.round(4.5 * sc);
        wCtx.fillStyle = pal.K0;
        wCtx.fillRect(headX - hw - 1, headY - hh, hw * 2 + 3, hh * 2 + 1);
        wCtx.fillRect(headX - hw, headY - hh - 1, hw * 2 + 1, hh * 2 + 3);
        wCtx.fillStyle = pal.K1; wCtx.fillRect(headX - hw, headY - hh, hw * 2 + 1, hh * 2 + 1);
        wCtx.fillStyle = pal.K2; wCtx.fillRect(headX - hw + 1, headY - hh + 1, hw * 2 - 1, hh);
        if (isVerticalHead) {
          wCtx.fillStyle = pal.K3;
          wCtx.fillRect(headX - hw + 1, headY - hh, hw * 2 - 1, 1);
          wCtx.fillRect(headX - hw + 1, headY + hh, hw * 2 - 1, 1);
          wCtx.fillStyle = pal.GOLD.mid; wCtx.fillRect(headX - hw, headY - 1, hw * 2 + 1, 3);
          wCtx.fillStyle = mTone.hi; wCtx.fillRect(headX - hw + 1, headY, hw * 2 - 1, 1);
        } else {
          wCtx.fillStyle = pal.K3;
          wCtx.fillRect(headX - hw, headY - hh + 1, 1, hh * 2 - 1);
          wCtx.fillRect(headX + hw, headY - hh + 1, 1, hh * 2 - 1);
          wCtx.fillStyle = pal.GOLD.mid; wCtx.fillRect(headX - 1, headY - hh, 3, hh * 2 + 1);
          wCtx.fillStyle = mTone.hi; wCtx.fillRect(headX, headY - hh + 1, 1, hh * 2 - 1);
        }
      }
    });
  }
  // 3) 砸落冲击波环
  if (actP > 0.26) {
    const impP = clamp((actP - 0.26) / 0.74, 0, 1);
    drawShockRing(vCtx, targetX, targetY - 2, Math.round((24 + intensityTier * 5) * sc), Math.round(6 * sc), impP, pal, mTone);
    if (impP < 0.45) {
      drawPixelSpark(vCtx, targetX, targetY - 8, Math.round((6 + intensityTier) * sc), pal.K3, pal.K0);
    }
  }
}

// 8) 实体像素高空落物（按材质正交切换：陨石岩块 / 烈焰陨火球 / 巨型冰锥 / 圣光·暗影巨剑 / 天雷）
function drawSkyDropWeapon(vCtx, targetX, targetY, dir, prog, sc, mat, seed, pal, tone, isHeavy = false) {
  if (prog <= 0 || prog >= 1) return;
  const fallP = clamp(prog / 0.44, 0, 1);
  const easeF = easeInQuad(fallP);
  const sx = Math.round(targetX - dir * 8), sy = -10;
  const ex = Math.round(targetX), ey = Math.round(targetY - 6);
  const curX = Math.round(lerp(sx, ex, easeF));
  const curY = Math.round(lerp(sy, ey, easeF));

  // 雷系：直接调用高压电弧从天顶劈下，杜绝直线
  if (mat === 'voltaic_arc') {
    const jSeed = (seed + Math.floor(prog * 10) * 23) >>> 0;
    drawAngularLightning(vCtx, targetX + dir * 2, 0, targetX, targetY - 2, jSeed, pal, tone, true, prog, { segs: 6, amp: 6, branches: 3 });
    if (prog > 0.22 && prog < 0.85) drawShockRing(vCtx, targetX, targetY - 2, Math.round(24 * sc), 6, clamp((prog - 0.22) / 0.63, 0, 1), pal, tone);
    return;
  }

  // 光/暗系：高空垂直贯落的实体像素巨剑（十字护手+双刃宽剑身）
  if (mat === 'holy_light' || mat === 'shadow_void') {
    const bladeH = Math.min(Math.round((isHeavy ? 26 : 22) * sc), Math.max(12, Math.round(targetY - 6)));
    const tipY = Math.round(lerp(Math.min(6, targetY - 12), targetY - 2, easeOutExpo(clamp(prog / 0.36, 0, 1))));
    const hiltY = Math.max(4, tipY - bladeH);
    const fade = prog > 0.68 ? (1 - (prog - 0.68) / 0.32) : 1;
    if (fade > 0.15) {
      // 精致巨剑剪影（外层 1px 亮边由 drawWith1pxRim 自动贴合）
      vCtx.fillStyle = pal.K0;
      vCtx.fillRect(ex - 4, hiltY + 4, 9, bladeH - 7);
      vCtx.fillRect(ex - 3, tipY - 4, 7, 3); vCtx.fillRect(ex - 2, tipY - 1, 5, 2);
      vCtx.fillStyle = tone.mid; vCtx.fillRect(ex - 3, hiltY + 5, 7, bladeH - 9);
      vCtx.fillStyle = tone.hi; vCtx.fillRect(ex - 2, hiltY + 5, 5, bladeH - 8);
      vCtx.fillStyle = pal.K3; vCtx.fillRect(ex - 1, hiltY + 5, 2, bladeH - 4);
      vCtx.fillStyle = pal.K0; vCtx.fillRect(ex - 8, hiltY + 2, 17, 5); vCtx.fillRect(ex - 2, hiltY - 4, 5, 7);
      vCtx.fillStyle = mat === 'holy_light' ? pal.GOLD.mid : tone.dark; vCtx.fillRect(ex - 7, hiltY + 3, 15, 3);
      vCtx.fillStyle = pal.K3; vCtx.fillRect(ex - 6, hiltY + 3, 13, 1); vCtx.fillRect(ex - 1, hiltY - 3, 2, 5);
    }
    if (prog >= 0.28) {
      const impP = clamp((prog - 0.28) / 0.72, 0, 1);
      drawShockRing(vCtx, ex, targetY - 2, Math.round(24 * sc), 6, impP, pal, tone);
      if (impP < 0.45) drawPixelSpark(vCtx, ex, targetY - 5, Math.round(6 * sc), pal.K3, pal.K0);
    }
    return;
  }

  // 冰系：倒挂巨型棱面冰锥垂直钉入
  if (mat === 'cryo_shard') {
    const tipY = Math.round(lerp(4, targetY - 1, easeOutExpo(clamp(prog / 0.40, 0, 1))));
    const h = Math.round(20 * sc), maxW = Math.round(5 * sc);
    if (prog < 0.78) {
      for (let r = 0; r < h; r++) {
        const span = Math.max(0, Math.round((r / h) * maxW));
        const py = tipY - r;
        vCtx.fillStyle = pal.K0; vCtx.fillRect(ex - span - 1, py, span * 2 + 3, 1);
        vCtx.fillStyle = tone.mid; vCtx.fillRect(ex - span, py, span * 2 + 1, 1);
        if (span > 0) { vCtx.fillStyle = tone.hi; vCtx.fillRect(ex - span, py, span, 1); }
        vCtx.fillStyle = pal.K3; vCtx.fillRect(ex - Math.floor(span * 0.5), py, 1, 1);
      }
    }
    if (prog >= 0.34) {
      const impP = clamp((prog - 0.34) / 0.66, 0, 1);
      drawShockRing(vCtx, ex, targetY - 2, Math.round(22 * sc), 5, impP, pal, pal.CYAN);
    }
    return;
  }

  // 随下落逐渐放大的地面实心落点投影（强化垂直坠落空间感）
  if (prog < 0.50) {
    const shW = Math.round(lerp(5, 14, easeF) * sc);
    vCtx.fillStyle = pal.K0; vCtx.fillRect(ex - shW, targetY - 2, shW * 2, 3);
  }
  if (mat === 'caustic_mist') {
    // 毒系：倒坠巨型炼金毒瓶，触地爆裂为尖棱毒晶
    if (prog < 0.48) {
      vCtx.fillStyle = pal.K0;
      vCtx.fillRect(curX - 4, curY - 6, 9, 10); vCtx.fillRect(curX - 2, curY - 9, 5, 4);
      vCtx.fillStyle = pal.GREEN.dark; vCtx.fillRect(curX - 3, curY - 5, 7, 8);
      vCtx.fillStyle = pal.GREEN.mid; vCtx.fillRect(curX - 2, curY - 3, 5, 6);
      vCtx.fillStyle = pal.GREEN.hi; vCtx.fillRect(curX - 2, curY - 4, 2, 5);
      vCtx.fillStyle = pal.GOLD.mid; vCtx.fillRect(curX - 1, curY - 8, 3, 2);
      vCtx.fillStyle = pal.K3; vCtx.fillRect(curX - 2, curY - 3, 1, 2);
    }
    if (prog >= 0.38) drawCqToxicSplash(vCtx, ex, targetY, clamp((prog - 0.38) / 0.62, 0, 1), sc * 1.1, seed ^ 0x451, pal);
    return;
  }
  if (mat === 'thermal_flame' || mat === 'thermal_smoke') {
    // 火系/火药：实体八角尾翼炮弹 / 熔岩裂纹陨石（实心刻面 + 炽金裂纹）
    if (prog < 0.52) {
      // 顶部灼热双尾翼
      vCtx.fillStyle = pal.K0; vCtx.fillRect(curX - 5, curY - 10, 11, 5);
      vCtx.fillStyle = pal.RED.mid; vCtx.fillRect(curX - 4, curY - 9, 3, 3); vCtx.fillRect(curX + 2, curY - 9, 3, 3);
      // 八角重壳弹体
      const r = Math.max(5, Math.round((isHeavy ? 7 : 6) * sc));
      vCtx.fillStyle = pal.K0;
      vCtx.fillRect(curX - r - 1, curY - r + 2, r * 2 + 3, r * 2 - 3);
      vCtx.fillRect(curX - r + 2, curY - r - 1, r * 2 - 3, r * 2 + 3);
      vCtx.fillStyle = pal.K1;
      vCtx.fillRect(curX - r, curY - r + 2, r * 2 + 1, r * 2 - 3);
      vCtx.fillRect(curX - r + 2, curY - r, r * 2 - 3, r * 2 + 1);
      // 熔岩裂纹与白炽鼻锥
      vCtx.fillStyle = pal.RED.mid; vCtx.fillRect(curX - r + 2, curY - 1, r * 2 - 3, 2); vCtx.fillRect(curX - 1, curY - r + 2, 2, r * 2 - 3);
      vCtx.fillStyle = pal.GOLD.hi; vCtx.fillRect(curX - 2, curY - 2, 5, 5);
      vCtx.fillStyle = pal.K3; vCtx.fillRect(curX - 1, curY + r - 3, 3, 2);
    }
  } else {
    // 写实冷铁/动能：实体垂直坠落攻城重战锤（长铁柄 + 厚重切角双面钢锤头）
    if (prog < 0.56) {
      const hw = Math.round((isHeavy ? 9 : 8) * sc), hh = Math.round(5 * sc);
      // 竖直战锤长柄
      vCtx.fillStyle = pal.K0; vCtx.fillRect(curX - 2, curY - hh - 13, 5, 14);
      vCtx.fillStyle = pal.GOLD.dark; vCtx.fillRect(curX - 1, curY - hh - 12, 3, 12);
      vCtx.fillStyle = pal.GOLD.hi; vCtx.fillRect(curX - 1, curY - hh - 12, 1, 12);
      // 切角实心重钢锤头（K0 墨边 + 暗铁腹 + 冷灰受光面 + 底部冲击钢棱）
      vCtx.fillStyle = pal.K0;
      vCtx.fillRect(curX - hw - 1, curY - hh, hw * 2 + 3, hh * 2 + 1);
      vCtx.fillRect(curX - hw, curY - hh - 1, hw * 2 + 1, hh * 2 + 3);
      vCtx.fillStyle = pal.K1; vCtx.fillRect(curX - hw, curY - hh, hw * 2 + 1, hh * 2 + 1);
      vCtx.fillStyle = pal.K2; vCtx.fillRect(curX - hw + 1, curY - hh, hw * 2 - 1, hh);
      vCtx.fillStyle = pal.K3; vCtx.fillRect(curX - hw + 1, curY - hh, hw * 2 - 1, 1);
      vCtx.fillStyle = tone.hi; vCtx.fillRect(curX - 2, curY - hh + 1, 5, hh * 2 - 1);
      vCtx.fillStyle = pal.K3; vCtx.fillRect(curX - hw + 2, curY + hh - 1, hw * 2 - 3, 1);
    }
  }
  if (prog >= 0.38) {
    const impP = clamp((prog - 0.38) / 0.62, 0, 1);
    drawShockRing(vCtx, ex, targetY - 2, Math.round(25 * sc), 6, impP, pal, tone);
    if (impP < 0.42) drawPixelSpark(vCtx, ex, targetY - 6, Math.round(6 * sc), pal.K3, pal.K0);
  }
}

// 9) 克鲁赛德战记(CQ)风格法术弹幕（支持 3 变体：月牙光波 / 追踪星弹 / 棱面冰刃雨）
function drawSpellBarrage(vCtx, fromX, fromY, targetX, targetY, dir, prog, sc, mat, seed, pal, tone, count = 3, variantId = '') {
  if (prog <= 0 || prog >= 1) return;
  const spVar = variantId || 'spell_crescent';
  const cnt = clamp(count, 3, 4);
  const sx = Math.round(fromX + dir * 11), sy = Math.round(fromY - 4);
  const ex = Math.round(targetX), ey = Math.round(targetY - 2);
  const arcCap = clamp((Math.min(sy, ey) - 4) / 22, 0.45, 1.0);
  const cvH = (vCtx && vCtx.canvas && vCtx.canvas.height) ? vCtx.canvas.height : 56;

  if (prog < 0.48) drawCqMagicCircle(vCtx, sx - dir * 2, sy, dir, prog / 0.48, pal, tone);

  const lanes = [
    { syOff: Math.round(-9 * arcCap), eyOff: Math.round(-6 * arcCap), arc: Math.round(15 * arcCap),  d: 0.00 },
    { syOff: Math.round(6 * arcCap),  eyOff: Math.round(4 * arcCap),  arc: Math.round(-10 * arcCap), d: 0.09 },
    { syOff: -2,                      eyOff: 0,                       arc: Math.round(5 * arcCap),   d: 0.17 },
    { syOff: Math.round(-11 * arcCap),eyOff: 2,                       arc: Math.round(19 * arcCap),  d: 0.25 }
  ];
  for (let i = 0; i < cnt; i++) {
    const ln = lanes[i];
    const sp = clamp((prog - ln.d) / 0.58, 0, 1);
    if (sp <= 0 || sp >= 1) continue;
    const flightP = clamp(sp / 0.72, 0, 1);
    const posAt = (t) => {
      const ep = easeOutCubic(t);
      return {
        x: Math.round(lerp(sx, ex, ep)),
        y: clamp(Math.round(lerp(sy + ln.syOff, ey + ln.eyOff, ep) - Math.sin(t * Math.PI) * ln.arc), 3, cvH - 4)
      };
    };

    for (let t = 5; t >= 1; t--) {
      const tp = clamp(flightP - t * 0.06, 0, 1);
      if (tp <= 0.02) continue;
      const pt = posAt(tp);
      vCtx.fillStyle = t <= 2 ? pal.K3 : (t <= 4 ? tone.hi : tone.dark);
      vCtx.fillRect(pt.x, pt.y, t <= 2 ? 2 : 1, 1);
    }

    if (flightP < 0.96) {
      const cur = posAt(flightP);
      const prev = posAt(Math.max(0, flightP - 0.08));
      const ddx = cur.x - prev.x, ddy = cur.y - prev.y, dlen = Math.hypot(ddx, ddy) || 1;
      const ux = ddx / dlen, uy = ddy / dlen, nx = -uy, ny = ux;
      if (mat === 'caustic_mist') {
        drawCqBubble(vCtx, cur.x, cur.y, 3, pal, pal.GREEN);
      } else if (spVar === 'spell_star') {
        // 追踪星弹：实心菱形核 + 四芒锐光十字星
        drawSolidDiamond(vCtx, cur.x, cur.y, 3, pal, tone.hi, tone.mid, pal.K3);
        drawPixelSpark(vCtx, cur.x, cur.y, 4, pal.K3, pal.K0);
      } else if (spVar === 'spell_icicle') {
        // 棱面冰刃雨：修长尖锐棱晶矛针（10px 长 + 1px 纯白上脊）
        const tailX = Math.round(cur.x - ux * 6), tailY = Math.round(cur.y - uy * 6);
        const tipX = Math.round(cur.x + ux * 5), tipY = Math.round(cur.y + uy * 5);
        drawCenteredPxLine(vCtx, tailX, tailY, tipX, tipY, pal.K0, 5);
        drawCenteredPxLine(vCtx, tailX, tailY, tipX, tipY, tone.mid, 3);
        drawCenteredPxLine(vCtx, Math.round(tailX + nx), Math.round(tailY + ny), tipX, tipY, tone.hi, 1);
        drawCenteredPxLine(vCtx, cur.x, cur.y, tipX, tipY, pal.K3, 1);
      } else {
        // 基准型 spell_crescent：月牙光波
        const tipX = Math.round(cur.x + ux * 4), tipY = Math.round(cur.y + uy * 4);
        const w1x = Math.round(cur.x - ux * 4 + nx * 4), w1y = Math.round(cur.y - uy * 4 + ny * 4);
        const w2x = Math.round(cur.x - ux * 4 - nx * 4), w2y = Math.round(cur.y - uy * 4 - ny * 4);
        drawCenteredPxLine(vCtx, w1x, w1y, tipX, tipY, pal.K0, 4);
        drawCenteredPxLine(vCtx, w2x, w2y, tipX, tipY, pal.K0, 4);
        drawCenteredPxLine(vCtx, w1x, w1y, tipX, tipY, tone.mid, 2);
        drawCenteredPxLine(vCtx, w2x, w2y, tipX, tipY, tone.mid, 2);
        drawCenteredPxLine(vCtx, Math.round((w1x + tipX) * 0.5), Math.round((w1y + tipY) * 0.5), tipX, tipY, pal.K3, 1);
        drawCenteredPxLine(vCtx, Math.round((w2x + tipX) * 0.5), Math.round((w2y + tipY) * 0.5), tipX, tipY, pal.K3, 1);
        vCtx.fillStyle = pal.K3; vCtx.fillRect(tipX, tipY, 2, 2);
      }
    } else {
      const hp = clamp((sp - 0.72) / 0.28, 0, 1);
      drawPixelSpark(vCtx, ex, ey + ln.eyOff, Math.max(2, Math.round((4 - hp * 2) * sc)), pal.K3, pal.K0);
    }
  }
}


// 纯写实 + 原生西幻 16×16 标志武器与道具点阵库

function drawFrostSpike(vCtx, baseX, groundY, h, halfW, tilt, pal, tone) {
  if (h < 3) return;
  const isHd = Boolean(pal && (pal.isFullColor || pal.mode === 'hd2d'));
  const rimCol = isHd ? (tone.rim || pal.CYAN.rim || pal.K0) : pal.K0;
  const coreCol = isHd ? (tone.core || pal.K3) : pal.K3;
  const drawSingleCrystal = (bx, gy, ch, cw, ct) => {
    if (ch < 3) return;
    for (let r = 0; r < ch; r++) {
      const t = r / ch, span = Math.max(0, Math.round(cw * (1 - t))), cx = Math.round(bx + ct * t), py = Math.round(gy - r);
      vCtx.fillStyle = rimCol; vCtx.fillRect(cx - span - 1, py, 1, 1); vCtx.fillRect(cx + span + 1, py, 1, 1);
      for (let dx = -span; dx <= span; dx++) {
        vCtx.fillStyle = (dx === -span && r > 2 && r < ch - 2) ? coreCol : (dx < 0 ? tone.hi : (dx === 0 ? tone.mid : tone.dark));
        vCtx.fillRect(cx + dx, py, 1, 1);
      }
    }
    const tipX = Math.round(bx + ct), tipY = Math.round(gy - ch);
    vCtx.fillStyle = rimCol; vCtx.fillRect(tipX - 1, tipY - 1, 3, 2);
    vCtx.fillStyle = coreCol; vCtx.fillRect(tipX, tipY, 1, 1);
  };
  // CQ 三联棱面冰晶簇：左右侧晶 + 中心主棱柱 + 地面霜盘
  fillBayer(vCtx, Math.round(baseX - 10), Math.round(groundY - 2), 20, 3, 9, tone.dark);
  drawSingleCrystal(baseX - 6, groundY, Math.round(h * 0.62), Math.max(2, halfW - 1), -3);
  drawSingleCrystal(baseX + 6, groundY, Math.round(h * 0.56), Math.max(2, halfW - 1), 4);
  drawSingleCrystal(baseX, groundY, h, halfW, tilt);
  if (h >= 10) drawPixelSpark(vCtx, Math.round(baseX + tilt * 0.7), Math.round(groundY - h * 0.72), 2, coreCol, rimCol);
}

function drawHorizonOscilloscope(vCtx, vw, horizonY, tSec, oscCfg, pal) {
  const cfg = oscCfg || {};
  const tone = cfg.tone || pal.GOLD;
  const mode = cfg.mode || 'idle'; // idle | windup | impact | gentle | control | true_dmg | shield | danger
  const intensity = clamp(cfg.intensity ?? 0.35, 0.12, 1.6);
  const focusX = typeof cfg.focusX === 'number' ? cfg.focusX : vw * 0.5;
  const impAge = typeof cfg.impAge === 'number' ? cfg.impAge : -1;
  const hasImp = impAge >= 0 && impAge <= 0.65;
  const impDecay = hasImp ? Math.pow(1 - impAge / 0.65, 1.35) : 0;
  const waveDist = hasImp ? impAge * 170 : 0;

  // 1) 万用氛围灯晕：沿地平线向天空与地面投射 Bayer 阶梯氛围光带（随前摇蓄势/命中爆发/治疗/穿盾自动呼应）
  const breath = 0.72 + 0.28 * Math.sin(tSec * (mode === 'danger' ? 5.2 : 2.6));
  const glowUp = Math.round((mode === 'impact' ? (8 + intensity * 10) : (mode === 'windup' ? 9 : (mode === 'gentle' ? 10 : 6))) * (hasImp ? (0.55 + 0.65 * impDecay) : breath));
  const glowDn = Math.round(glowUp * 0.55);
  const topLv = Math.min(11, Math.max(2, Math.round((hasImp ? (4 + 6 * impDecay * Math.min(1.2, intensity)) : (2.5 + 3.2 * intensity * breath)))));
  fillBayerBand(vCtx, 0, Math.max(2, horizonY - glowUp), vw, glowUp, 0, topLv, tone.dark, 4);
  fillBayerBand(vCtx, 0, horizonY + 1, vw, glowDn, Math.max(1, topLv - 1), 0, tone.dark, 3);
  // 局部聚光呼吸斑（前摇聚于行动者，命中聚于受击者）
  const spotHalfW = Math.round(cfg.wide ? vw * 0.45 : (22 + intensity * 18));
  const spotLv = Math.min(10, Math.max(2, Math.round((hasImp ? 8 * impDecay : 4.5 * breath) * Math.min(1.2, intensity))));
  if (spotLv >= 2) {
    fillBayerBand(vCtx, clamp(focusX - spotHalfW, 0, vw), Math.max(4, horizonY - Math.round(glowUp * 0.65)), Math.min(vw, spotHalfW * 2), Math.round(glowUp * 0.65), 0, spotLv, tone.mid, 3);
  }

  // 2) 响应式双层像素波形（残影副波 + 清晰主波，按战斗语境切换波形形态）
  let prevX = 0, prevY = horizonY, prevGhostY = horizonY;
  for (let x = 2; x < vw; x += 2) {
    let dy = 0, ghostDy = 0, isHot = false;
    const dx = Math.abs(x - focusX);

    if (mode === 'gentle') {
      // 治疗/支援：温润舒缓正弦呼吸波
      dy = Math.round(Math.sin(x * 0.11 - tSec * 3.4) * 2.2);
      ghostDy = Math.round(Math.sin(x * 0.11 - tSec * 3.4 - 0.9) * 1.4);
    } else if (mode === 'shield') {
      // 护盾/格挡：稳健方波阶梯共振
      const sq = Math.sin(x * 0.18 - tSec * 4.5) >= 0 ? 1.5 : -1.5;
      dy = Math.round(sq * (1 + (dx < 36 ? 0.6 : 0)));
      ghostDy = -Math.round(sq * 0.6);
    } else if (mode === 'control') {
      // 控场锁定：低频压制锯齿心跳停滞线
      const m = ((x + Math.floor(tSec * 14)) % 32);
      dy = m < 3 ? -2 : (m < 5 ? 2 : 0);
      ghostDy = 0;
    } else if (mode === 'windup') {
      // 前摇蓄势：能量向行动者 focusX 汇聚鼓起蓄能波峰
      const env = Math.exp(-dx * 0.048) * (0.45 + 0.55 * (cfg.windP || 0.5));
      dy = Math.round(Math.sin(x * 0.42 - tSec * 18) * 3.8 * env + Math.sin(x * 0.09 + tSec * 3) * 0.9);
      ghostDy = Math.round(dy * 0.5);
      if (env > 0.42) isHot = true;
    } else {
      // 常态/危急心跳心电基线
      const spd = mode === 'danger' ? 42 : 26;
      const m = (x + Math.floor(tSec * spd)) % 40;
      dy = m === 0 ? (mode === 'danger' ? -3 : -2) : (m === 2 ? (mode === 'danger' ? 3 : 2) : 0);
      ghostDy = m === 4 ? -1 : 0;
    }

    // 命中/穿盾/重创/斩杀传导爆波
    if (hasImp && impDecay > 0.04) {
      const env = Math.max(
        Math.exp(-dx * (cfg.wide ? 0.028 : 0.055)),
        Math.exp(-Math.abs(dx - waveDist) * 0.13) * 0.92
      ) * impDecay * intensity;
      if (env > 0.07) {
        const freq = mode === 'true_dmg' ? 2.1 : 1.45;
        const amp = mode === 'true_dmg' ? 5.6 : 6.8;
        const wv = (Math.sin(x * freq - tSec * 68) + Math.cos(x * (freq * 1.75) + tSec * 46) * 0.55) * amp * env;
        dy += Math.round(wv);
        ghostDy += Math.round(wv * 0.55);
        if (env > 0.30) isHot = true;
      }
    }

    const ny = clamp(horizonY + dy, 4, horizonY + 13);
    const gy = clamp(horizonY + ghostDy + 1, 5, horizonY + 14);
    // 残影副波（暗套色烘托氛围灯厚度）
    if (Math.abs(gy - ny) >= 1) {
      drawPxLine(vCtx, prevX, prevGhostY, x, gy, tone.dark, 1);
    }
    // 主示波光线（高光峰值白炽 + 常规氛围套色）
    const lineCol = isHot
      ? (Math.abs(dy) >= 4 ? pal.K3 : tone.hi)
      : (hasImp || mode === 'windup' || mode === 'gentle' || mode === 'shield' || mode === 'true_dmg' || mode === 'danger' ? tone.mid : pal.K2);
    drawPxLine(vCtx, prevX, prevY, x, ny, lineCol, 1);
    prevX = x; prevY = ny; prevGhostY = gy;
  }
}


  return {
    drawMaterializedBow, drawMaterializedCrossbow, drawMaterializedFirearm, drawMaterializedStaff,
    drawArrowProjectile, drawCrossbowBolt, drawArcaneBolt,
    drawThrustCone, drawKineticBurst, drawMuzzleScatter,
    drawSmokeBlast, drawFlamePillar, drawWrapShield,
    drawCrescentSmear, drawAngularLightning, drawTetherLash, drawArcLobProjectile,
    drawCqMagicCircle, drawCqBubble, drawCqToxicSplash,
    drawMeleeWeaponSweep, drawHammerWeapon, drawSkyDropWeapon, drawSpellBarrage,
    drawFrostSpike, drawHorizonOscilloscope
  };
})(MONO_KERNEL);

/* ===== MODULE: 02-l2a-combat-parser.js ===== */
/* ==================== L2a · MVU_COMBAT_PARSER (v8.0.0-atomic-aligned) ==================== */
/* 纯函数零 DOM 战斗解析器：复用 ATOMIC_UTILS，输出对齐 5 轴原子规范 + 22×3=66 变体 */

const MVU_COMBAT_PARSER = ((K, A, WA) => {
  const PARSER_VER = '8.1.0-atomic-aligned';
  const { safeInt, stripItemName, parseQualityTier, classifyWeaponWeight, ORTHO_AXES, extractOrthoTags, parseRollFormula, parseDamageBreakdown, parseBuffPool, parseUnitStatusString, classifyArchetype, inferBiomeAndAtmo } = A;
  const ITEM_MODE_LABELS = { self_apply: '自用补给', field_deploy: '场地部署', thrown_attack: '投掷辅助' };
  const STACK_STYLE_LABELS = { ordered: '整齐队列', scattered: '散乱群聚' };

  // === 2. 精细化二元世界域检测（清洗特定题材硬编码，聚焦 纯写实 vs 原生西幻） ===
  const DOMAIN_LABELS = { realistic: '纯写实', fantasy: '原生西幻' };
  const SUBTONE_LABELS = {
    cold_steel: '冷兵写实', modern_tactical: '现代战术', wilderness: '荒野搏杀',
    high_fantasy: '剑与魔法', dark_fantasy: '暗黑西幻'
  };

  const FANTASY_SIGNALS = [
    { w: 3, sub: 'high_fantasy', tag: '魔法体系', re: /魔法|法术|奥术|魔力|秘术|咏唱|魔导|法杖|魔杖|法球|魔晶|符文|结界/i },
    { w: 3, sub: 'high_fantasy', tag: '圣光神术', re: /圣光|圣辉|神术|圣骑士|牧师|圣愈|审判之光|神圣|圣殿/i },
    { w: 3, sub: 'high_fantasy', tag: '西幻生灵', re: /哥布林|史莱姆|兽人|巨龙|飞龙|狮鹫|精灵|矮人|食人魔|魔像|魔物|魔王|地牢/i },
    { w: 3, sub: 'dark_fantasy', tag: '暗黑亡灵', re: /亡灵|骷髅|死灵|幽影|幽灵|巫妖|吸血鬼|恶魔|诅咒|暗影|深渊/i },
    { w: 2, sub: 'high_fantasy', tag: '元素法术', re: /火球|烈焰术|冰霜|寒冰箭|冰锥|雷电术|天雷|连锁闪电|冰封/i },
    { w: 2, sub: 'dark_fantasy', tag: '正交奇幻素', re: /\[(?:[^\]\/]*\/)*(?:冰|雷|光|暗|精神|异变)(?:\/[^\]]*)*\]/ }
  ];
  const REALISTIC_SIGNALS = [
    { w: 3, sub: 'modern_tactical', tag: '现代枪械', re: /霰弹枪|步枪|手枪|左轮|冲锋枪|狙击枪|机枪|实弹|子弹|弹匣|口径|防爆盾|战术/i },
    { w: 3, sub: 'modern_tactical', tag: '写实爆破', re: /手雷|烟雾弹|闪光弹|绊雷|地雷|燃烧瓶|急救包|绷带|医护兵|警卫/i },
    { w: 2, sub: 'cold_steel',      tag: '冷兵战阵', re: /民兵|佣兵|匪首|强盗|暴徒|骑兵|长矛|重弩|战斧|铁剑|钢刀|盾牌|锁甲|板甲/i },
    { w: 2, sub: 'wilderness',      tag: '写实野兽', re: /野狼|灰狼|棕熊|猎犬|野猪|猛虎|荒原|林间|山道|营地/i }
  ];

  function detectWorldDomain(probeText, explicitDomain) {
    const s = String(probeText || '');
    let fanScore = 0, realScore = 0;
    const signals = [];
    const subVotes = { cold_steel: 0, modern_tactical: 0, wilderness: 0, high_fantasy: 0, dark_fantasy: 0 };

    for (const sig of FANTASY_SIGNALS) {
      if (sig.re.test(s)) { fanScore += sig.w; subVotes[sig.sub] += sig.w; signals.push(`+${sig.w}:${sig.tag}`); }
    }
    for (const sig of REALISTIC_SIGNALS) {
      if (sig.re.test(s)) { realScore += sig.w; subVotes[sig.sub] += sig.w; signals.push(`+${sig.w}:${sig.tag}`); }
    }

    let worldDomain = 'realistic';
    if (explicitDomain === 'realistic' || explicitDomain === 'fantasy') {
      worldDomain = explicitDomain;
    } else {
      worldDomain = fanScore > realScore ? 'fantasy' : 'realistic';
    }

    let domainSubTone = worldDomain === 'fantasy'
      ? (subVotes.dark_fantasy > subVotes.high_fantasy ? 'dark_fantasy' : 'high_fantasy')
      : (subVotes.modern_tactical >= subVotes.cold_steel && subVotes.modern_tactical >= subVotes.wilderness && subVotes.modern_tactical > 0
        ? 'modern_tactical'
        : (subVotes.wilderness > subVotes.cold_steel ? 'wilderness' : 'cold_steel'));

    const totalScore = fanScore + realScore;
    const confidence = totalScore === 0 ? 0.5 : K.clamp(Math.abs(fanScore - realScore) / Math.max(1, totalScore), 0.5, 1);
    return {
      worldDomain,
      worldDomainLabel: DOMAIN_LABELS[worldDomain],
      domainSubTone,
      domainSubToneLabel: SUBTONE_LABELS[domainSubTone],
      fanScore, realScore,
      confidence: Number(confidence.toFixed(2)),
      signals: signals.slice(0, 5)
    };
  }

  // === 3. 攻击类型代表 → 标志武器原型映射表 ===
  const WEAPON_ARCHETYPES = {
    blade_sword:    { label: '剑·弧斩', form: '斩击', trajectory: 'close_slash',       material: 'steel',         cadence: 'standard',     toneKey: 'RED',  iconKey: 'sword' },
    blade_saber:    { label: '刀·快斩', form: '斩击', trajectory: 'cross_slash',       material: 'steel',         cadence: 'snap',         toneKey: 'RED',  iconKey: 'sword' },
    blade_axe:      { label: '斧·重劈', form: '斩击', trajectory: 'close_slash',       material: 'steel',         cadence: 'heavy_charge', toneKey: 'RED',  iconKey: 'axe' },
    pierce_spear:   { label: '矛·直刺', form: '穿刺', trajectory: 'linear_thrust',     material: 'steel',         cadence: 'snap',         toneKey: 'GOLD', iconKey: 'spear' },
    pierce_rapier:  { label: '细剑·迅刺', form: '穿刺', trajectory: 'rapier_thrust',   material: 'steel',         cadence: 'snap',         toneKey: 'GOLD', iconKey: 'sword' },
    blunt_hammer:   { label: '锤·重砸', form: '钝击', trajectory: 'hammer_smash',      material: 'kinetic_shock', cadence: 'heavy_charge', toneKey: 'GOLD', iconKey: 'hammer' },
    blunt_fist:     { label: '拳·气爆', form: '钝击', trajectory: 'point_burst',       material: 'kinetic_shock', cadence: 'snap',         toneKey: 'RED',  iconKey: 'relic' },
    shot_bow:       { label: '弓·羽箭', form: '射击', trajectory: 'arrow_shot',        material: 'steel',         cadence: 'standard',     toneKey: 'GOLD', iconKey: 'bow' },
    shot_crossbow:  { label: '弩·重矢', form: '射击', trajectory: 'crossbow_bolt',     material: 'steel',         cadence: 'snap',         toneKey: 'GOLD', iconKey: 'crossbow' },
    shot_firearm:   { label: '枪·实弹', form: '射击', trajectory: 'ballistic_scatter', material: 'steel',         cadence: 'snap',         toneKey: 'GOLD', iconKey: 'gun' },
    shot_staff:     { label: '杖·魔弹', form: '射击', trajectory: 'arcane_bolt',       material: 'thermal_flame', cadence: 'standard',     toneKey: 'RED',  iconKey: 'staff' },
    barrage_arrows: { label: '箭雨齐射', form: '弹幕', trajectory: 'arrow_volley',     material: 'steel',         cadence: 'standard',     toneKey: 'GOLD', iconKey: 'bow' },
    barrage_thrown: { label: '投掷抛射', form: '弹幕', trajectory: 'arc_lob',          material: 'thermal_smoke', cadence: 'delayed_burst',toneKey: 'RED',  iconKey: 'grenade' },
    barrage_gunfire:{ label: '枪火扫射', form: '弹幕', trajectory: 'ballistic_scatter',material: 'steel',         cadence: 'snap',         toneKey: 'GOLD', iconKey: 'gun' },
    barrage_spell:  { label: '法术齐射', form: '弹幕', trajectory: 'multi_beam',       material: 'holy_light',    cadence: 'standard',     toneKey: 'GOLD', iconKey: 'staff' },
    shield_tower:   { label: '盾·铁壁', form: '护盾', trajectory: 'wrap_shield',       material: 'steel',         cadence: 'snap',         toneKey: 'CYAN', iconKey: 'shield' },
    shield_ward:    { label: '法·穹盾', form: '护盾', trajectory: 'wrap_shield',       material: 'holy_light',    cadence: 'snap',         toneKey: 'CYAN', iconKey: 'staff' },
    heal_bandage:   { label: '药·急救', form: '治疗', trajectory: 'support_beam',      material: 'kinetic_shock', cadence: 'standard',     toneKey: 'GREEN',iconKey: 'flask' },
    heal_holy:      { label: '光·圣愈', form: '治疗', trajectory: 'support_beam',      material: 'holy_light',    cadence: 'standard',     toneKey: 'GREEN',iconKey: 'staff' },
    ctrl_tether:    { label: '链锤·弧甩', form: '控制', trajectory: 'tether_lash',       material: 'kinetic_shock', cadence: 'snap',         toneKey: 'GOLD', iconKey: 'trap' },
    ctrl_rune:      { label: '印·定格', form: '控制', trajectory: 'status_seal',       material: 'cryo_shard',    cadence: 'snap',         toneKey: 'CYAN', iconKey: 'staff' },
    warp_rift:      { label: '暗·异变', form: '异变', trajectory: 'shadow_rend',       material: 'shadow_void',   cadence: 'snap',         toneKey: 'VIOLET',iconKey: 'relic' }
  };

  // 批次 1：冷兵近战 7 大类 × 3 变体 = 21 变体注册表（后续批次直接按同结构追加远程与功能大类）
  const WEAPON_VARIANTS = {
    blade_sword: [
      { id: 'sword_knight',     label: '骑士长剑',   isDefault: true,  re: /骑士剑|长剑|直剑|银剑|圣剑/ },
      { id: 'sword_greatsword', label: '双手巨剑',   isDefault: false, re: /巨剑|双手剑|大剑|重剑|斩龙剑|阔大剑/ },
      { id: 'sword_broadsword', label: '宽刃阔剑',   isDefault: false, re: /阔剑|宽剑|斩铁剑|短重剑|军刀剑/ }
    ],
    blade_saber: [
      { id: 'saber_scimitar',   label: '弯刀·雁翎',  isDefault: true,  re: /弯刀|马刀|雁翎刀|大刀|斩马刀|柳叶刀|环首刀/ },
      { id: 'saber_katana',     label: '武士刀·太刀',isDefault: false, re: /武士刀|太刀|打刀|野太刀|居合|浪人刀|忍刀|胁差/ },
      { id: 'saber_tangdao',    label: '唐刀·直刀',  isDefault: false, re: /唐刀|横刀|陌刀|直刀|仪刀|障刀|苗刀/ }
    ],
    blade_axe: [
      { id: 'axe_crescent',     label: '新月战斧',   isDefault: true,  re: /战斧|手斧|板斧|钩斧|单刃斧/ },
      { id: 'axe_double',       label: '双刃巨斧',   isDefault: false, re: /双刃斧|双头斧|巨斧|狂战斧|双面斧|重斧/ },
      { id: 'axe_scythe',       label: '长柄战镰',   isDefault: false, re: /战镰|死神镰|巨镰|镰刀|钩镰|长镰|镰/ }
    ],
    pierce_spear: [
      { id: 'spear_willow',     label: '柳叶红缨枪', isDefault: true,  re: /红缨枪|长矛|战矛|短枪|铁枪|银枪|标枪/ },
      { id: 'spear_lance',      label: '骑士骑枪',   isDefault: false, re: /骑枪|长骑枪|冲锋枪|马枪|重枪|龙枪|长枪/ },
      { id: 'spear_halberd',    label: '方天长戟',   isDefault: false, re: /长戟|方天画戟|画戟|战戟|钩戟|重戟|戟/ }
    ],
    pierce_rapier: [
      { id: 'rapier_cup',       label: '碗手细剑',   isDefault: true,  re: /细剑|刺剑|西洋剑|决斗剑/ },
      { id: 'rapier_dagger',    label: '双持匕首',   isDefault: false, re: /匕首|短刃|双匕|苦无|袖剑|暗刃|短刺/ },
      { id: 'rapier_estoc',     label: '三棱破甲刺', isDefault: false, re: /破甲刺|三棱刺|重刺剑|穿甲剑|锥剑/ }
    ],
    blunt_hammer: [
      { id: 'hammer_maul',      label: '八角重钢锤', isDefault: true,  re: /重锤|战锤|大锤|铁锤|攻城锤/ },
      { id: 'hammer_mace',      label: '钉头狼牙棒', isDefault: false, re: /狼牙棒|钉头锤|晨星锤|骨朵|铁棒|重棍|长棍/ },
      { id: 'hammer_holy',      label: '雕纹圣锤',   isDefault: false, re: /圣锤|战槌|审判锤|金锤|骑士锤|神锤|裁决锤/ }
    ],
    blunt_fist: [
      { id: 'fist_gauntlet',    label: '重钢拳套',   isDefault: true,  re: /铁拳|拳套|重拳|直拳|勾拳|钢拳/ },
      { id: 'fist_claw',        label: '利爪拳刃',   isDefault: false, re: /拳刃|指虎|爪套|钢爪|利爪|猫爪|狼爪|钩爪/ },
      { id: 'fist_monk',        label: '缠布武僧拳', isDefault: false, re: /武僧|绷带|缠布|掌风|铁掌|八卦掌|劈掌|气功|寸劲/ }
    ],
    // 批次 2：远程射击与弹幕 8 大类 × 3 变体 = 24 变体
    shot_bow: [
      { id: 'bow_recurve',      label: '反曲长弓',   isDefault: true,  re: /反曲弓|长弓|木弓|精灵弓|弓箭/ },
      { id: 'bow_short',        label: '猎人短弓',   isDefault: false, re: /短弓|猎弓|游侠弓|轻弓|角弓/ },
      { id: 'bow_compound',     label: '重型复合大弓',isDefault: false, re: /复合弓|大弓|重弓|战弓|滑轮弓|铁胎弓/ }
    ],
    shot_crossbow: [
      { id: 'xbow_heavy',       label: '重钢机械弩', isDefault: true,  re: /重弩|机械弩|攻城弩|钢弩|破甲弩/ },
      { id: 'xbow_hand',        label: '单手袖弩',   isDefault: false, re: /袖弩|手弩|轻弩|短弩|暗弩|腕弩/ },
      { id: 'xbow_repeater',    label: '连发诸葛弩', isDefault: false, re: /连弩|诸葛弩|连发弩|盒弩|机关弩/ }
    ],
    shot_firearm: [
      { id: 'gun_revolver',     label: '战术左轮',   isDefault: true,  re: /左轮|手枪|火铳|转轮/ },
      { id: 'gun_rifle',        label: '长管步枪',   isDefault: false, re: /步枪|狙击枪|栓动|卡宾枪|火绳枪|滑膛枪|燧发枪/ },
      { id: 'gun_shotgun',      label: '锯短霰弹枪', isDefault: false, re: /霰弹枪|散弹枪|双管枪|喷子|短管枪/ }
    ],
    shot_staff: [
      { id: 'staff_crescent',   label: '弯月法杖',   isDefault: true,  re: /法杖|弯月杖|长杖|橡木杖|星纹杖/ },
      { id: 'staff_tome',       label: '悬浮法典',   isDefault: false, re: /法典|魔导书|法书|魔法书|圣典|典籍|卷轴/ },
      { id: 'staff_scepter',    label: '棱晶权杖',   isDefault: false, re: /权杖|魔杖|短杖|圣杖|宝石杖|水晶杖/ }
    ],
    barrage_arrows: [
      { id: 'volley_feathered', label: '羽箭齐射',   isDefault: true,  re: /羽箭|箭雨|箭矢齐射|万箭/ },
      { id: 'volley_fire',      label: '火箭齐射',   isDefault: false, re: /火箭|火矢|燃箭|焰箭|流火箭雨/ },
      { id: 'volley_pierce',    label: '穿甲钢矢雨', isDefault: false, re: /钢矢|破甲箭|重箭雨|铁箭|穿甲矢/ }
    ],
    barrage_thrown: [
      { id: 'thrown_grenade',   label: '黑火药手雷', isDefault: true,  re: /手雷|炸弹|爆弹|震爆弹|手榴弹|炮弹/ },
      { id: 'thrown_molotov',   label: '燃烧油瓶',   isDefault: false, re: /燃烧瓶|燃烧油瓶|火油瓶|油瓶|火焰瓶|燃瓶|火酒瓶/ },
      { id: 'thrown_flask',     label: '炼金毒瓶',   isDefault: false, re: /毒瓶|酸液瓶|炼金瓶|炼金弹|腐蚀瓶|毒气弹/ }
    ],
    barrage_gunfire: [
      { id: 'gunfire_smg',      label: '冲锋枪点射', isDefault: true,  re: /冲锋枪|点射|连射|速射|自动步枪/ },
      { id: 'gunfire_mg',       label: '重机枪压制', isDefault: false, re: /重机枪|机枪|加特林|火力压制|压制扫射/ },
      { id: 'gunfire_buckshot', label: '霰弹扇面',   isDefault: false, re: /霰弹扇面|霰弹扫射|散弹轰击|鹿弹|霰弹齐射/ }
    ],
    barrage_spell: [
      { id: 'spell_crescent',   label: '月牙光波',   isDefault: true,  re: /月牙|光波|能量波|法术齐射|魔导齐射/ },
      { id: 'spell_star',       label: '追踪星弹',   isDefault: false, re: /星弹|星辰|星芒|奥术飞弹|魔法飞弹|光弹/ },
      { id: 'spell_icicle',     label: '棱面冰刃雨', isDefault: false, re: /冰刃|冰锥雨|晶刃|冰风暴|霜刃|光剑雨/ }
    ],
    // 批次 3：防御、治疗、控制与异变 7 大类 × 3 变体 = 21 变体（累计 22×3=66 变体完备）
    shield_tower: [
      { id: 'shield_kite',       label: '纹章鸢盾',   isDefault: true,  re: /鸢盾|骑士盾|纹章盾|铁壁|架盾|盾牌/ },
      { id: 'shield_tower_rect', label: '巨型方塔盾', isDefault: false, re: /塔盾|方盾|重盾|防爆盾|壁垒盾|巨盾/ },
      { id: 'shield_buckler',    label: '铆钉圆盾',   isDefault: false, re: /圆盾|小圆盾|手盾|木圆盾|维京盾|圆铁盾/ }
    ],
    shield_ward: [
      { id: 'ward_rhombus',      label: '秘银菱盾',   isDefault: true,  re: /秘银盾|菱盾|穹盾|法盾|护罩|结界/ },
      { id: 'ward_hex',          label: '六角奥术盾', isDefault: false, re: /奥术盾|六角盾|符文盾|魔导屏障|法阵盾|魔力屏障/ },
      { id: 'ward_wings',        label: '圣光翼盾',   isDefault: false, re: /圣光盾|翼盾|圣盾|天使盾|神圣屏障|羽翼盾/ }
    ],
    heal_bandage: [
      { id: 'heal_pack',         label: '战地绷带',   isDefault: true,  re: /绷带|包扎|急救|止血|医疗包|战地救护/ },
      { id: 'heal_potion',       label: '急救药剂瓶', isDefault: false, re: /药剂|药水|生命药|红药|治疗药|饮用/ },
      { id: 'heal_syringe',      label: '肾上腺注射器',isDefault: false, re: /注射|针剂|强心针|肾上腺|兴奋剂|血清/ }
    ],
    heal_holy: [
      { id: 'holy_cross',        label: '圣光大十字', isDefault: true,  re: /圣愈|圣光愈合|圣疗|治疗术|圣光治疗|愈合/ },
      { id: 'holy_chalice',      label: '圣水洗礼杯', isDefault: false, re: /圣水|圣杯|洗礼|甘露|祝福之杯/ },
      { id: 'holy_hymn',         label: '颂歌光环',   isDefault: false, re: /颂歌|赞美诗|圣歌|神恩|光环治疗|福音/ }
    ],
    ctrl_tether: [
      { id: 'tether_flail',      label: '尖刺流星锤', isDefault: true,  re: /流星锤|链锤|铁链重锤|链球|锁链锤/ },
      { id: 'tether_kusarigama', label: '倒钩锁镰',   isDefault: false, re: /锁镰|钩链|链镰|飞镰|钩索|锁钩/ },
      { id: 'tether_net',        label: '捕兽铁网索', isDefault: false, re: /捕网|铁网|渔网|束缚网|绳网|套索|网索/ }
    ],
    ctrl_rune: [
      { id: 'rune_lock',         label: '八角铁锁扣', isDefault: true,  re: /锁扣|定格|封锁|禁锢|封印|符文定身/ },
      { id: 'rune_ice_cage',     label: '极冰晶牢',   isDefault: false, re: /冰封|冰牢|冻结|寒冰定身|冰晶牢|霜冻/ },
      { id: 'rune_vines',        label: '荆棘藤蔓缚', isDefault: false, re: /藤蔓|荆棘|缠绕|根须|树藤|自然束缚|木缚/ }
    ],
    warp_rift: [
      { id: 'warp_claws',        label: '虚空三裂爪', isDefault: true,  re: /裂爪|幽影爪|暗影爪|虚空爪|撕裂/ },
      { id: 'warp_eye',          label: '猩红魔眼裂隙',isDefault: false, re: /魔眼|邪眼|诅咒|深渊凝视|暗影弹反|因果|凝视/ },
      { id: 'warp_fracture',     label: '空间错位斩', isDefault: false, re: /空间斩|错位|次元斩|裂隙斩|改写|虚空斩/ }
    ]
  };

  const VARIANT_INDEX = new Map();
  for (const [wKey, list] of Object.entries(WEAPON_VARIANTS)) {
    for (const item of list) VARIANT_INDEX.set(item.id, { weaponKey: wKey, ...item });
  }

  function findWeaponVariantOwner(variantId) {
    const vid = String(variantId || '');
    if (vid && typeof WA.findActiveWeaponVariant === 'function') {
      const custom = WA.findActiveWeaponVariant(vid);
      if (custom) return { weaponKey: custom.parentWeaponKey || 'blade_sword', id: custom.id, label: custom.label, isCustom: true, customVariant: custom };
    }
    return VARIANT_INDEX.get(vid) || null;
  }

  function resolveWeaponVariant(weaponKey, probeText, worldDomain, beatSeed = 0) {
    const s = String(probeText || '');
    if (typeof WA.getActiveWeaponVariants === 'function') {
      const customList = WA.getActiveWeaponVariants(weaponKey);
      for (const cv of customList) {
        if (cv && cv.re && cv.re.test(s)) {
          return { id: cv.id, label: cv.label, explicit: true, isCustom: true, customVariant: cv };
        }
      }
    }
    const list = WEAPON_VARIANTS[weaponKey];
    if (!Array.isArray(list) || !list.length) return { id: '', label: '', explicit: false };
    // 先匹配非默认特征变体，再匹配基准变体
    for (const item of list) {
      if (!item.isDefault && item.re && item.re.test(s)) return { id: item.id, label: item.label, explicit: true };
    }
    for (const item of list) {
      if (item.isDefault && item.re && item.re.test(s)) return { id: item.id, label: item.label, explicit: true };
    }
    // 未显式指名时按默认型兜底（explicit=false 允许无放回牌库同场防重轮换）
    const def = list.find(x => x.isDefault) || list[0];
    if (worldDomain === 'fantasy' && weaponKey === 'blunt_hammer' && /圣|光|骑士/.test(s)) {
      const holy = list.find(x => x.id === 'hammer_holy');
      if (holy) return { id: holy.id, label: holy.label, explicit: true };
    }
    return { id: def.id, label: def.label, explicit: false };
  }

  const RE_POLEARM_GUN = /(?:长|战|标|骑|铁|钢|短|投|刺|银|红缨|龙|马|重)枪/;
  const RE_FIREARM_CTX = /霰弹|步枪|手枪|左轮|冲锋枪|机枪|狙击|火枪|枪管|枪械|弹匣|弹药|口径|实弹|点射|扫射|连射|枪击|火器|火铳/;

  function resolveWeaponArchetype(form, probeText, worldDomain) {
    const s = String(probeText || '');
    const isFantasy = worldDomain === 'fantasy';
    const isFirearm = RE_FIREARM_CTX.test(s) && !RE_POLEARM_GUN.test(s);
    const isCrossbow = /弩|连弩|重弩|手弩/.test(s);
    const isBow = /弓|箭|箭矢|箭雨|火矢|钢矢|穿甲矢/.test(s) && !isCrossbow;
    const isStaff = isFantasy && /法杖|魔杖|权杖|法典|魔导书|法书|圣典|典籍|卷轴|法术|魔法|火球|寒冰箭|奥术|圣光|咏唱|魔导/.test(s);
    const isAxe = /斧|镰/.test(s);
    const isSaber = /刀|匕首|弯刀|短刃|爪|咬|抓/.test(s);
    const isSword = /剑|大剑|长剑|重剑/.test(s);
    const isRapier = /细剑|刺剑|短刺|匕首|双匕|苦无|袖剑|破甲刺|三棱刺|穿甲剑|锥剑/.test(s);
    const isSpear = RE_POLEARM_GUN.test(s) || /矛|戟|标枪/.test(s);
    const isHammer = /锤|槌|棒|棍|砸|碾|崩|踏/.test(s);
    const isFlail = /链锤|流星锤|铁链|锁链|鞭索/.test(s);
    const isFist = /拳|掌|肘|膝|踢|摔|盾击|搏|指虎|爪套|钢爪|寸劲/.test(s);
    const isThrown = /手雷|炸弹|爆弹|手榴弹|燃烧瓶|燃烧油瓶|火油瓶|油瓶|火焰瓶|烟雾弹|飞刀|投斧|毒瓶|酸液瓶|炼金瓶|腐蚀瓶|毒气弹|投掷|抛投|抛射|陷阱|绊雷/.test(s);
    const isTether = /锁链|铁链|长鞭|甩鞭|绳索|捕网|铁网|渔网|束缚网|套索|网索|锁镰|钩链|链镰|飞镰|钩索|锁钩/.test(s);

    if (form === '射击') {
      if (isCrossbow) return 'shot_crossbow';
      if (isStaff && !/弓/.test(s)) return 'shot_staff';
      if (isBow) return 'shot_bow';
      if (isFirearm) return 'shot_firearm';
      if (isStaff) return 'shot_staff';
      return isFantasy ? 'shot_bow' : 'shot_firearm';
    }
    if (form === '弹幕') {
      if (isBow || isCrossbow) return 'barrage_arrows';
      if (isThrown) return 'barrage_thrown';
      if (isFirearm) return 'barrage_gunfire';
      if (isFantasy) return 'barrage_spell';
      return 'barrage_arrows';
    }
    if (form === '斩击') {
      if (isAxe) return 'blade_axe';
      if (isSaber && !isSword) return 'blade_saber';
      return 'blade_sword';
    }
    if (form === '穿刺') {
      if (isRapier && !isSpear) return 'pierce_rapier';
      return 'pierce_spear';
    }
    if (form === '钝击') {
      if (isFlail) return 'ctrl_tether';
      if (isFist && !isHammer) return 'blunt_fist';
      return 'blunt_hammer';
    }
    if (form === '护盾') return (isFantasy && (/秘银盾|菱盾|穹盾|法盾|护罩|结界|奥术盾|六角盾|符文盾|魔导屏障|圣光盾|翼盾|圣盾|天使盾|神圣屏障/.test(s) || !/铁壁|塔盾|方盾|重盾|防爆盾|圆盾|鸢盾|盾牌/.test(s))) ? 'shield_ward' : 'shield_tower';
    if (form === '治疗') return (isFantasy && !/绷带|急救|包扎|药剂|药水|生命药|红药|治疗药|止血|注射|针剂|强心针|肾上腺|血清|医疗包/.test(s)) ? 'heal_holy' : 'heal_bandage';
    if (form === '召唤') return isFantasy ? 'barrage_spell' : 'barrage_arrows';
    if (form === '控制') return (isFlail || isTether) ? 'ctrl_tether' : ((isFantasy || /冰封|冰牢|冻结|藤蔓|荆棘|缠绕|封印|锁扣|定格|禁锢/.test(s)) ? 'ctrl_rune' : 'ctrl_tether');
    if (form === '异变') return isFantasy ? 'warp_rift' : 'pierce_rapier';

    // 未显式指定 form 时按武器词根直推（链锤优先于普通重锤）
    if (isCrossbow) return 'shot_crossbow';
    if (isBow) return 'shot_bow';
    if (isFirearm) return 'shot_firearm';
    if (isThrown) return 'barrage_thrown';
    if (isStaff) return 'shot_staff';
    if (isFlail || isTether) return 'ctrl_tether';
    if (isSpear) return 'pierce_spear';
    if (isAxe) return 'blade_axe';
    if (isSaber) return 'blade_saber';
    if (isSword) return 'blade_sword';
    if (isHammer) return 'blunt_hammer';
    if (isFist) return 'blunt_fist';
    return null;
  }

  const UNIVERSAL_SEMANTIC_RULES = [
    { id: 'heal',      form: '治疗', elem: '无', topology: 'support',        re: /治疗|治愈|愈合|回血|止血|急救|包扎|绷带|药剂|药水|注射|解毒|恢复|再生|圣愈/i },
    { id: 'shield',    form: '护盾', elem: '无', topology: 'support',        re: /护盾|护罩|屏障|结界|铁壁|格挡姿态|架盾|防爆盾|防御姿态|援护|塔盾/i },
    { id: 'control',   form: '控制', elem: '无', topology: 'status_control', re: /眩晕|束缚|缴械|嘲讽|震慑|威慑|压制射击|破甲标记|驱散|定身|禁锢|封锁|冰封/i },
    { id: 'warp',      form: '异变', elem: '暗', topology: 'attack',         re: /弹反|因果|改写|诅咒|暗影侵蚀|裂隙/i },
    { id: 'shot',      form: '射击', elem: '无', topology: 'attack',         re: /霰弹|散射|枪火|点射|扫射|连射|左轮|步枪|手枪|机枪|火枪|子弹|射击|枪击|狙击|拉弓|射箭|箭射|弩射|重弩|连弩|手弩|长弓|短弓|火球|寒冰箭/i },
    { id: 'barrage',   form: '弹幕', elem: '无', topology: 'attack',         re: /箭雨|齐射|弹幕|飞刀|飞斧|投掷|标枪|手雷|炸弹|燃烧瓶|烟雾弹|毒气弹|爆破|炮击/i },
    { id: 'pierce',    form: '穿刺', elem: '无', topology: 'attack',         re: /突刺|穿刺|贯通|刺击|枪刺|矛刺|剑刺|刺刀|穿心|戳/i },
    { id: 'blunt',     form: '钝击', elem: '无', topology: 'attack',         re: /直拳|勾拳|肘击|膝撞|扫堂腿|拳压|掌风|铁拳|盾击|猛击|搏击|摔投|裂地|震击|重砸|猛砸|粉碎|碾压|重锤|战锤|撞击|践踏|钝击|俯冲/i },
    { id: 'slash',     form: '斩击', elem: '无', topology: 'attack',         re: /重斩|劈砍|挥砍|斩击|横扫|拔刀|居合|连斩|裂爪|撕咬|猛扑|利爪|匕首|战斧|巨斧|镰|斩/i }
  ];

  const ELEM_LEXEMES = [
    { elem: '火', re: /烈焰|炽炎|火焰|火球|爆燃|焚烧|灼烧|燃爆|燃烧瓶|火药|手雷|炸弹|爆破/i },
    { elem: '冰', re: /寒冰|冰霜|冰刺|冰锥|冻结|极寒|冰封|霜冻/i },
    { elem: '雷', re: /雷霆|天雷|落雷|电弧|闪电|雷电|高压电|雷击/i },
    { elem: '毒', re: /剧毒|毒液|毒雾|毒气|腐蚀|酸液|毒针|毒镖|瘟疫|瘴气/i },
    { elem: '光', re: /圣光|圣辉|审判|神圣|耀斑|净世|圣愈/i },
    { elem: '暗', re: /暗影|幽影|死灵|亡灵|诅咒|虚空|深渊|噬魂/i },
    { elem: '精神', re: /精神|心灵|恐惧|噩梦|震慑|威慑|理智/i }
  ];

  const ELEM_TO_MATERIAL = {
    '无':  { realistic: 'steel',         fantasy: 'steel',         toneKey: null },
    '火':  { realistic: 'thermal_smoke', fantasy: 'thermal_flame', toneKey: 'RED' },
    '冰':  { realistic: 'steel',         fantasy: 'cryo_shard',    toneKey: 'CYAN' },
    '雷':  { realistic: 'kinetic_shock', fantasy: 'voltaic_arc',   toneKey: 'CYAN' },
    '毒':  { realistic: 'caustic_mist',  fantasy: 'caustic_mist',  toneKey: 'GREEN' },
    '光':  { realistic: 'steel',         fantasy: 'holy_light',    toneKey: 'GOLD' },
    '暗':  { realistic: 'kinetic_shock', fantasy: 'shadow_void',   toneKey: 'VIOLET' },
    '精神':{ realistic: 'kinetic_shock', fantasy: 'shadow_void',   toneKey: 'VIOLET' }
  };

  const INTENSITY_PROFILES = [
    { tier: 0, key: 'graze',     label: '刮擦', scale: 0.72, debris: 4,  knock: 3,  lift: 0, shake: 1, stopMs: 18,  invMs: 0,  oscPow: 0.45, scar: false, speedLines: false },
    { tier: 1, key: 'normal',    label: '常规', scale: 0.96, debris: 7,  knock: 7,  lift: 1, shake: 2, stopMs: 45,  invMs: 0,  oscPow: 0.88, scar: false, speedLines: false },
    { tier: 2, key: 'heavy',     label: '重创', scale: 1.18, debris: 11, knock: 11, lift: 2, shake: 4, stopMs: 80,  invMs: 0,  oscPow: 1.28, scar: true,  speedLines: true  },
    { tier: 3, key: 'devastate', label: '斩杀', scale: 1.30, debris: 15, knock: 14, lift: 3, shake: 5, stopMs: 130, invMs: 65, oscPow: 1.55, scar: true,  speedLines: true  }
  ];

  function parseRoundHeader(roundRaw, initRaw) {
    const rText = String(roundRaw || '').trim(), iText = String(initRaw || '').trim(), merged = `${rText} ${iText}`.trim();
    const rMatch = rText.match(/R\s*0*(\d+)|第\s*(\d+)\s*回合/i), roundNum = rMatch ? safeInt(rMatch[1] || rMatch[2], 1) : 1;
    let initiativeSide = 'neutral';
    if (/我方先攻|主角先攻|友方先攻|先手/.test(merged)) initiativeSide = 'ally';
    else if (/敌方先攻|敌人先攻|后手|敌先攻/.test(merged)) initiativeSide = 'foe';
    const tag = `R${String(roundNum).padStart(2, '0')}`; return { num: roundNum, tag, roundNum, roundTag: tag, initiativeSide, initiativeLabel: initiativeSide === 'ally' ? '我方先攻' : (initiativeSide === 'foe' ? '敌方先攻' : '') };
  }

  function parseItemProfile(actorObj, statData, moveText, isHero = false) {
    const stat = K.isObj(statData) ? statData : {};
    const codex = K.isObj(stat['器物志']) ? stat['器物志'] : {}, bag = K.isObj(stat['道具']) ? stat['道具'] : {};
    const skills = K.isObj(stat['技能']) ? stat['技能'] : {}, buffs = K.isObj(stat['状态Buff']) ? stat['状态Buff'] : {};
    const move = String(moveText || '').trim();
    let rawItem = '', pureName = '', descParts = [], stockQty = null;

    const moveSplit = /[·•]/.test(move) ? move.split(/[·•]/)[0].trim() : '';
    const matchMoveKey = (pk) => Boolean(pk && move && (move.includes(pk) || pk.includes(move) || (moveSplit && (moveSplit.includes(pk) || pk.includes(moveSplit)))));

    if (isHero) {
      // 完整链条检索：器物志 -> 技能 -> 道具 -> 状态Buff（支持 奇物名·招式 拆分）
      for (const [ck, cv] of Object.entries(codex)) {
        const pk = stripItemName(ck);
        if (matchMoveKey(pk)) { rawItem = ck; pureName = pk; descParts.push(String(cv)); break; }
      }
      if (!pureName) {
        for (const [sk, sv] of Object.entries(skills)) {
          const pk = stripItemName(sk);
          if (matchMoveKey(pk)) { rawItem = sk; pureName = pk; descParts.push(String(sv)); break; }
        }
      }
      for (const [bk, qty] of Object.entries(bag)) {
        const pk = stripItemName(bk);
        if ((pureName && pk === pureName) || (!pureName && matchMoveKey(pk))) {
          if (!pureName) { rawItem = bk; pureName = pk; }
          else if (!/【/.test(rawItem) && /【/.test(bk)) rawItem = bk;
          stockQty = Number.isFinite(Number(qty)) ? Number(qty) : null;
          const noteM = bk.match(/[（(]([^）)]+)[）)]/);
          if (noteM && noteM[1] && !/详见/.test(noteM[1])) descParts.push(noteM[1].trim());
          break;
        }
      }
      if (pureName) {
        if (codex[pureName] && !descParts.includes(String(codex[pureName]))) descParts.push(String(codex[pureName]));
        if (skills[pureName] && !descParts.includes(String(skills[pureName]))) descParts.push(String(skills[pureName]));
        if (buffs[pureName]) descParts.push(String(buffs[pureName]));
      }
      if (!pureName && K.isObj(actorObj)) {
        let rawWeapon = String(actorObj['当前武器'] || '').trim();
        if (/^无(?:\(|（|$)/.test(rawWeapon)) rawWeapon = '';
        const wp = stripItemName(rawWeapon);
        if (wp) {
          pureName = wp; rawItem = rawWeapon;
          for (const bk of Object.keys(bag)) {
            if (stripItemName(bk) === wp) {
              const noteM = bk.match(/[（(]([^）)]+)[）)]/);
              if (noteM && noteM[1] && !/详见/.test(noteM[1])) descParts.push(noteM[1].trim());
              break;
            }
          }
          if (codex[wp]) descParts.push(String(codex[wp]));
        }
      }
    }
    if (!pureName && /【[^】]+】|手雷|燃烧瓶|烟雾弹|闪光弹|毒气弹|炸弹|地雷|绊雷|陷阱|捕兽夹|药剂|药水|急救|解毒剂|绷带|注射|飞刀|投斧|标枪/.test(move)) {
      rawItem = move;
      const clean = move.replace(/^(?:投掷|抛投|扔出|饮用|注射|激活|布设|部署|引爆|使用|甩出)/, '').trim();
      pureName = stripItemName(clean || move);
    }
    if (!pureName && WA && typeof WA.getActiveItems === 'function') {
      const wpItems = WA.getActiveItems() || [];
      for (const it of wpItems) {
        if (it && it.re && it.re.test(move)) {
          rawItem = it.name || it.label || move;
          pureName = stripItemName(rawItem);
          break;
        }
      }
    }
    if (!pureName) return null;

    const desc = descParts.join(' | '), combined = `${rawItem} ${desc} ${move}`;
    const quality = parseQualityTier(combined);
    const isConsumable = /消耗品|投掷|手雷|炸弹|燃烧瓶|烟雾弹|闪光弹|毒气弹|地雷|绊雷|陷阱|药剂|药水|急救|解毒剂|绷带|注射|饮用|引爆|布设/.test(combined);

    let mode = 'thrown_attack';
    if (/饮用|注射|包扎|绷带|药剂|药水|急救|解毒|治疗|恢复|自用|护盾|补给/.test(combined)) mode = 'self_apply';
    else if (/烟雾弹|烟幕|燃烧瓶|火海|毒气弹|毒雾|地雷|绊雷|陷阱|捕兽|布设|部署/.test(combined)) mode = 'field_deploy';

    let fieldHazard = null;
    if (mode === 'field_deploy') {
      if (/烟雾|烟幕/.test(combined)) fieldHazard = { kind: 'smoke', label: '浓烟遮蔽', toneKey: 'GOLD' };
      else if (/地雷|绊雷|陷阱|捕兽|地刺/.test(combined)) fieldHazard = { kind: 'trap', label: '地面陷阱', toneKey: 'RED' };
      else if (/毒气|毒雾|酸液|腐蚀/.test(combined)) fieldHazard = { kind: 'toxic_zone', label: '毒雾蚀区', toneKey: 'GREEN' };
      else fieldHazard = { kind: 'fire_zone', label: '灼烧火区', toneKey: 'RED' };
    }

    let charges = '';
    const chM = combined.match(/(?:充能|耐久|弹药|弹匣)\s*[:：]?\s*(\d+\s*\/\s*\d+)/);
    if (chM) charges = chM[1].replace(/\s+/g, '');
    else if (isConsumable && stockQty !== null) charges = `-1 (余${Math.max(0, stockQty - 1)})`;
    else if (isConsumable) charges = '消耗x1';

    let subEntities = null;
    if (/触手|触须/.test(combined)) subEntities = { count: 3, form: 'tentacle' };
    else if (/浮游炮|无人机|浮游翼/.test(combined)) subEntities = { count: 3, form: 'funnel' };
    else if (/飞剑|剑阵|御剑/.test(combined)) subEntities = { count: 3, form: 'flying_sword' };
    else if (/浮游球|光球|星核|法球群/.test(combined)) subEntities = { count: 3, form: 'orb' };
    const channels = [];
    if (desc) {
      for (const seg of desc.split(/[|｜;；]/).map(x => x.trim()).filter(Boolean).slice(0, 4)) {
        const chTone = /火|燃/.test(seg) ? 'RED' : (/冰|雷|盾/.test(seg) ? 'CYAN' : (/毒|疗/.test(seg) ? 'GREEN' : (/暗|诅/.test(seg) ? 'VIOLET' : 'GOLD')));
        channels.push({ id: `ch_${channels.length}`, label: seg.slice(0, 14), toneKey: chTone, effectKind: /盾/.test(seg) ? 'shield' : (/疗|回血/.test(seg) ? 'heal' : 'attack') });
      }
    }

    let profile = {
      rawName: rawItem, name: pureName, isConsumable, stockQty,
      mode, modeLabel: ITEM_MODE_LABELS[mode] || '投掷辅助',
      fieldHazard, qualityTier: quality.tier, qualityLabel: quality.label,
      iconKey: K.classifyWeaponIcon(pureName, combined, mode),
      charges, weaponWeight: classifyWeaponWeight(`${pureName} ${desc}`), desc,
      subEntities, channels
    };
    const patched = WA.invoke('resolveItemAction', profile, combined);
    if (patched && K.isObj(patched)) profile = { ...profile, ...patched };
    return profile;
  }

  function gateMaterialByDomainAndAdapter(mat, worldDomain, envOverride) {
    let out = mat;
    // 核心物理域门控：纯写实域严禁漏出西幻元素材质
    if (worldDomain === 'realistic') {
      if (out === 'thermal_flame') out = 'thermal_smoke';
      else if (out === 'cryo_shard' || out === 'holy_light') out = 'steel';
      else if (out === 'voltaic_arc' || out === 'shadow_void') out = 'kinetic_shock';
    }
    const allowedMats = Array.isArray(envOverride?.material) ? envOverride.material : WA.getActive()?.allowedMaterials;
    if (Array.isArray(allowedMats) && allowedMats.length > 0) {
      if (!allowedMats.includes(out)) out = allowedMats[0];
    }
    return out;
  }

  // === 4. V7.0 + V7.2 融合路由漏斗（T0适配器 -> T0.5正交标签 -> T1标志武器与招式 -> T2器物/管道 -> T3域兜底） ===
  function resolveSemantics(moveText, resultText, seedKey, worldDomain, artifact, unitPipeHint, envOverride) {
    const probe = `${moveText || ''} ${resultText || ''} ${unitPipeHint || ''}`.trim();
    const artProbe = artifact ? `${artifact.rawName || ''} ${artifact.name || ''} ${artifact.desc || ''}`.trim() : '';
    const fullProbe = `${probe} ${artProbe}`.trim();
    const ad = envOverride || WA.getActive();
    const adLabel = ad?.labelText || ad?.label || '扩展包';

    // T0: 外部声明式适配器优先词素
    if (ad && Array.isArray(ad.semanticRules)) {
      for (const rule of ad.semanticRules) {
        if (rule && rule.re && rule.re.test(fullProbe)) {
          return {
            form: rule.form || '斩击', elem: rule.elem || '无', mech: rule.mech || null,
            topology: rule.topology || 'attack',
            weaponKey: rule.weaponKey || 'blade_sword',
            weaponVariant: rule.weaponVariant || null,
            customVfxId: rule.customVfxId || null,
            trajectory: rule.trajectory || 'close_slash',
            material: gateMaterialByDomainAndAdapter(rule.material || 'steel', worldDomain, envOverride),
            cadence: rule.cadence || 'standard',
            toneKey: rule.toneKey || 'GOLD',
            explicitOrtho: false,
            routeTier: `T0·${adLabel}`
          };
        }
      }
    }

    // T0.5: Ruleset v8.1.0 显式三轴正交标签 [形态/属性/机制]
    const ortho = extractOrthoTags(probe);

    // 推断 elem（先正交标签，再词素）
    let elem = ortho.elem;
    if (!elem) {
      for (const er of ELEM_LEXEMES) { if (er.re.test(probe)) { elem = er.elem; break; } }
    }
    if (!elem && artProbe) {
      for (const er of ELEM_LEXEMES) { if (er.re.test(artProbe)) { elem = er.elem; break; } }
    }
    elem = elem || '无';

    // 推断 form 与 topology
    let form = ortho.form;
    let topology = 'attack';
    let routeTier = ortho.explicit ? `T0.5·正交[${[ortho.form, ortho.elem, ortho.mech].filter(Boolean).join('/')}]` : '';

    if (!form && artifact && artifact.mode === 'self_apply') {
      form = /护盾|护罩|屏障|铁壁|防爆/.test(fullProbe) ? '护盾' : '治疗';
      topology = 'support';
      routeTier = 'T1·自用补给';
    }
    if (!form) {
      for (const rule of UNIVERSAL_SEMANTIC_RULES) {
        if (rule.re.test(probe)) {
          form = rule.form; topology = rule.topology;
          if (!routeTier) routeTier = 'T1·招式语义';
          break;
        }
      }
    }

    // 由攻击类型代表延伸对应标志武器原型（先查招式本体，再查器物/管道）
    let weaponKey = resolveWeaponArchetype(form, probe, worldDomain) || resolveWeaponArchetype(form, fullProbe, worldDomain);
    if (!form && weaponKey && WEAPON_ARCHETYPES[weaponKey]) {
      form = WEAPON_ARCHETYPES[weaponKey].form;
      if (!routeTier) routeTier = `T2·武器(${WEAPON_ARCHETYPES[weaponKey].label})`;
    }
    if (!form) {
      // T3: 确定性物理/西幻域兜底
      const fallbackWeapons = worldDomain === 'fantasy'
        ? ['blade_sword', 'pierce_spear', 'shot_bow', 'shot_staff', 'blunt_hammer']
        : ['blade_sword', 'pierce_spear', 'shot_bow', 'shot_firearm', 'blunt_fist'];
      weaponKey = fallbackWeapons[K.hash32(seedKey || probe || 'x') % fallbackWeapons.length];
      form = WEAPON_ARCHETYPES[weaponKey].form;
      routeTier = 'T3·域兜底';
    }
    if (!weaponKey) weaponKey = resolveWeaponArchetype(form, fullProbe, worldDomain) || 'blade_sword';

    const wa = WEAPON_ARCHETYPES[weaponKey] || WEAPON_ARCHETYPES.blade_sword;
    if (form === '护盾' || form === '治疗') topology = 'support';
    else if (form === '控制') topology = 'status_control';

    // 材质由属性 × 世界域决定（无属性则继承武器基底材质）
    const elemMap = ELEM_TO_MATERIAL[elem] || ELEM_TO_MATERIAL['无'];
    let rawMat = elem !== '无' ? elemMap[worldDomain] : wa.material;
    let trajectory = wa.trajectory;
    let toneKey = (elem !== '无' && elemMap.toneKey) ? elemMap.toneKey : wa.toneKey;
    // 写实域下若属性为冰/雷/光/暗/精神且被门控回冷铁/动能，色调同步回归冷铁/金/红，彻底杜绝写实域荧光泄漏
    if (worldDomain === 'realistic' && (elem === '冰' || elem === '雷' || elem === '光' || elem === '暗' || elem === '精神')) {
      toneKey = wa.toneKey;
    }
    // 收编 sky_drop 与 chain_zigzag 孤儿轨迹，确保 20 条轨迹皆有自然语义入口
    if (topology === 'attack') {
      if (/高空|俯砸|跃砸|天坠|陨落|陨石|炮击|轰炸|天降/.test(probe)) {
        trajectory = 'sky_drop';
      } else if (worldDomain === 'fantasy' && elem === '雷' && (weaponKey === 'shot_staff' || weaponKey === 'barrage_spell' || /雷|闪电|电弧/.test(probe))) {
        trajectory = 'chain_zigzag';
      } else if (worldDomain === 'fantasy' && elem === '火' && form === '弹幕' && weaponKey === 'barrage_spell') {
        trajectory = 'sky_drop';
      }
    }

    return {
      form, elem, mech: ortho.mech, explicitOrtho: ortho.explicit,
      topology, weaponKey, weaponLabel: wa.label,
      trajectory,
      material: gateMaterialByDomainAndAdapter(rawMat, worldDomain, envOverride),
      cadence: wa.cadence,
      toneKey,
      routeTier: routeTier || `T1·${wa.label}`
    };
  }

  function classifySizeAndAltitude(archetype, text, opts = {}) {
    const full = String(text || '');
    let sizeClass = opts.sizeClass || 'standard';
    if (!opts.sizeClass) {
      if (archetype === 'boss' || /巨型|重型|首领|统帅|巨龙|巨兽|霸主|巨像|BOSS/i.test(full)) sizeClass = 'colossal';
      else if (/小型|微型|斥候|侦察犬|幼/.test(full)) sizeClass = 'compact';
    }
    let altitude = opts.altitude || 'ground';
    if (!opts.altitude && /空中|飞行|浮空|悬浮|飞龙|狮鹫|鹰|翼|幽灵/.test(full)) altitude = 'airborne';
    return { sizeClass, altitude };
  }

  function classifyStackStyle(archetype, isSentient, text, explicitStyle) {
    if (explicitStyle === 'ordered' || explicitStyle === 'scattered') return explicitStyle;
    if (archetype === 'beast' || /兽潮|兽群|虫群|狼群|犬群|暴徒|帮派|杂兵|匪群|散兵|哥布林群/.test(text)) return 'scattered';
    if (/小队|民兵|亲卫|骑兵|突击队|警卫|卫队|联队|方阵|军阵|步兵|列阵|骑士团/.test(text)) return 'ordered';
    return isSentient ? 'ordered' : 'scattered';
  }

  function parseCombatUnitPipe(name, pipeStr, side, opts = {}) {
    const s = String(pipeStr || '').trim(), isHero = Boolean(opts.isHero), roleEntry = String(opts.roleEntry || '');
    const cntM = s.match(/数量\s*[:：]\s*(\d+)\s*\/\s*(\d+)/);
    const countCur = cntM ? safeInt(cntM[1], 1) : (opts.countCur || 1);
    const countMax = cntM ? safeInt(cntM[2], 1) : (opts.countMax || 1);
    const isSwarm = Boolean(opts.isSwarm) || countMax >= 3 || /群|集群|编队|小队|亲卫|民兵|潮|方阵|骑士团/.test(name);
    const hpM = s.match(/HP\s*[:：]\s*(-?\d+)\s*\/\s*(\d+)/i);
    const maxHp = hpM ? Math.max(1, safeInt(hpM[2], 40)) : Math.max(1, safeInt(opts.fallbackMaxHp, 40));
    const hp = hpM ? K.clamp(safeInt(hpM[1], maxHp), 0, maxHp) : K.clamp(safeInt(opts.fallbackHp, maxHp), 0, maxHp);
    const acM = s.match(/AC\s*[:：]?\s*(\d+)/i) || roleEntry.match(/AC\s*[:：]?\s*(\d+)/i);
    const dcM = s.match(/(?:异常\s*)?DC\s*[:：]?\s*(\d+)/i) || roleEntry.match(/DC\s*[:：]?\s*(\d+)/i);
    const stM = s.match(/状态\s*[:：]\s*([^|｜]+)/);
    const actM = s.match(/动作\s*[:：]\s*([^|｜]+)/);
    const actionPipe = actM ? actM[1].trim() : '';
    const statusParsed = parseUnitStatusString(stM ? stM[1] : (opts.fallbackTag || ''));
    const shM = s.match(/护盾\s*[:：]?\s*(\d+)/), vhM = s.match(/(?:载具|外甲|耐久)\s*[:：]?\s*(\d+)/);
    const shield = isHero ? safeInt(opts.heroShield, 0) : (shM ? safeInt(shM[1], 0) : safeInt(opts.fallbackShield, 0));
    const vehicle = isHero ? safeInt(opts.heroVehicle, 0) : (vhM ? safeInt(vhM[1], 0) : safeInt(opts.fallbackVehicle, 0));

    const fullIdent = `${name} ${s}`;
    const hasExplicitDowned = /倒地|濒死/.test(fullIdent), inRoles = Boolean(roleEntry);
    const isConstructOrFeral = /造物|召唤|蒸汽|发条|齿轮|炮台|机关|器械|魔像|骷髅|史莱姆|兽群|狼群|犬群|虫群|哥布林/.test(fullIdent);
    const isAllySquad = side === 'ally' && isSwarm && !isConstructOrFeral && /小队|民兵|亲卫|骑兵|突击队|警卫|佣兵|联队|卫队|方阵|骑士团/.test(fullIdent);
    const isSentient = isHero || (side === 'ally' && (inRoles || hasExplicitDowned || isAllySquad)) || (side === 'ally' && !opts.hasRolesRoot && !isConstructOrFeral && !isSwarm && opts.isSentient !== false);

    const descAll = `${name} ${s} ${roleEntry} ${opts.weaponText || ''} ${opts.armorText || ''}`;
    const archetype = classifyArchetype(descAll, vehicle > 0);
    const { sizeClass, altitude } = classifySizeAndAltitude(archetype, descAll, opts);
    const stackStyle = isSwarm ? classifyStackStyle(archetype, isSentient, descAll, opts.stackStyle || opts.swarmProfile) : null;
    const quality = parseQualityTier(descAll);
    let ac = acM ? safeInt(acM[1], 12) : safeInt(opts.fallbackAc, 0);
    if (!ac) ac = (archetype === 'armored' || archetype === 'mech' || archetype === 'boss') ? 16 : 13;
    const dc = dcM ? safeInt(dcM[1], 11) : safeInt(opts.fallbackDc, 11);

    let unitObj = {
      id: opts.id || `${side}_${name}`, name, side, isHero, isSentient,
      zeroHpBehavior: isSentient ? 'downed' : 'disintegrate',
      isSwarm, stackStyle, stackStyleLabel: stackStyle ? STACK_STYLE_LABELS[stackStyle] : '',
      countCur, countMax: isSwarm ? K.clamp(Math.max(3, countMax), 3, 5) : countMax, swarmState: statusParsed.swarmState,
      hp, maxHp, hpPct: Math.round((hp / maxHp) * 100), shield, vehicle, ac, dc,
      archetype, sizeClass: isSwarm ? 'standard' : sizeClass, altitude,
      qualityTier: quality.tier, statuses: statusParsed.tags, actionPipe, weaponText: opts.weaponText || '', armorText: opts.armorText || '', roleText: roleEntry,
      hasDebuff: Boolean(opts.hasDebuff) || statusParsed.tags.some(t => t.kind === 'dot' || t.kind === 'cc' || t.kind === 'debuff'),
      baselineLow: Boolean(opts.baselineLow) || (hp > 0 && (hp / maxHp) <= 0.30),
      seed: K.hash32(`${opts.seedSalt || 1}|${side}|${name}`)
    };
    const customUnit = WA.invoke('resolveUnitVisual', unitObj, descAll);
    if (customUnit && K.isObj(customUnit)) unitObj = { ...unitObj, ...customUnit };
    return unitObj;
  }

  function parseRawFightBlock(rawText) {
    const text = String(rawText || '').replace(/<\/?fight>/gi, '').trim();
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const parsed = { type: 'combat', round: 'R01', init: '', actions: [], statuses: [], rawLines: lines };
    const parseStatusLine = (valStr, side) => {
      const segs = valStr.split(/[|｜]/).map(s => s.trim()).filter(Boolean);
      for (const seg of segs) {
        const m = seg.match(/^(.+?)\s+HP\s*[:：]?\s*(-?\d+)\s*\/\s*(\d+)(?:\s*[\[【(（]([^\]】)）]+)[\]】)）])?/i);
        if (m) parsed.statuses.push({ side, actorName: m[1].trim(), hp: safeInt(m[2], 0), maxHp: Math.max(1, safeInt(m[3], 1)), tag: (m[4] || '').trim() });
      }
    };
    for (const line of lines) {
      const stLineM = line.match(/^(我方状态|敌方状态)\s*[:：]\s*(.+)$/);
      if (stLineM) { parseStatusLine(stLineM[2].trim(), stLineM[1] === '我方状态' ? 'ally' : 'foe'); continue; }
      const parts = line.split(/[|｜]/).map(s => s.trim()).filter(Boolean), kv = {};
      for (const p of parts) { const idx = p.search(/[:：]/); if (idx > 0) kv[p.slice(0, idx).trim()] = p.slice(idx + 1).trim(); }
      if (kv['类型']) { parsed.type = /战斗/.test(kv['类型']) ? 'combat' : 'check'; if (kv['回合']) parsed.round = kv['回合']; if (kv['先攻']) parsed.init = kv['先攻']; continue; }
      const actionKey = Object.keys(kv).find(k => /我方动作|主角动作|友方动作|敌方反击|敌方动作|状态结算|持续结算|场地触发|行动/.test(k));
      if (actionKey) {
        const isFoe = /敌方/.test(actionKey), isCompanion = /友方/.test(actionKey), isDotLine = /状态结算|持续结算/.test(actionKey);
        const moveRaw = kv[actionKey];
        parsed.actions.push({ side: isFoe ? 'foe' : 'ally', isCompanion, isDotTick: isDotLine, actorName: '', move: moveRaw, roll: kv['检定'] || kv['公式'] || (isDotLine ? '持续结算' : ''), result: kv['结果'] || (isDotLine ? '持续结算' : ''), dmg: kv['伤害'] || kv['效果'] || kv['恢复'] || '0' });
      }
    }
    return parsed;
  }

  function calcLiveSwarmCount(unit, hp) {
    if (!unit || !unit.isSwarm) return hp > 0 ? 1 : 0;
    if (hp <= 0) return 0;
    return Math.max(1, Math.ceil((hp / Math.max(1, unit.maxHp)) * Math.max(3, unit.countMax)));
  }

  function normalizeCombatScene(input = {}) {
    const rawParsed = input.rawFightText ? parseRawFightBlock(input.rawFightText) : (input.parsed || {});
    const scene = input.scene || {}, stat = K.isObj(input.statData) ? input.statData : {};
    const envObj = K.isObj(stat['环境']) ? stat['环境'] : {}, heroObj = K.isObj(stat['主角']) ? stat['主角'] : {};
    const buffObj = K.isObj(stat['状态Buff']) ? stat['状态Buff'] : {}, combatObj = K.isObj(stat['战斗']) ? stat['战斗'] : {};
    const roleMap = K.isObj(stat['角色']) ? stat['角色'] : {}, skillMap = K.isObj(stat['技能']) ? stat['技能'] : {};
    const prevRoleMap = K.isObj(input.prevStat?.['角色']) ? input.prevStat['角色'] : {};

    const activeAdapter = WA.getActive();
    const rawActions = Array.isArray(rawParsed.actions) ? rawParsed.actions : [];
    const rawSceneBeats = Array.isArray(scene.beats) ? scene.beats : [];
    const domainProbe = [
      envObj['地点'] || scene.loc || '',
      heroObj['职业与等级'] || '', heroObj['当前武器'] || '', heroObj['当前防具'] || '',
      Object.keys(buffObj).join(' '), Object.keys(skillMap).join(' '),
      Object.keys(combatObj['敌方'] || {}).join(' '), Object.keys(combatObj['友方'] || {}).join(' '),
      input.rawFightText || '',
      rawActions.map(a => `${a.move || ''} ${a.result || ''}`).join(' '),
      rawSceneBeats.map(b => b.move || '').join(' '),
      (scene.actors || []).map(a => `${a.name || ''} ${a.tag || ''}`).join(' ')
    ].join(' ');
    const explicitPackIds = Array.isArray(scene.activeWorldPacks) && scene.activeWorldPacks.length
      ? scene.activeWorldPacks
      : (scene.worldDomain && scene.worldDomain !== 'auto' ? [scene.worldDomain] : WA.getEnabledPackIds());
    const composedEnv = WA.composeEnvelope(explicitPackIds);
    const hintInfo = detectWorldDomain(domainProbe);
    const worldDomain = composedEnv.hasFantasy ? 'fantasy' : 'realistic';
    const domainInfo = {
      ...hintInfo,
      worldDomain,
      worldDomainLabel: composedEnv.labelText,
      domainSubTone: composedEnv.packIds.length > 1 ? 'multi_pack' : hintInfo.domainSubTone,
      domainSubToneLabel: composedEnv.packIds.length > 1 ? '多世界拼装' : hintInfo.domainSubToneLabel,
      activeWorldPacks: composedEnv.packIds,
      worldPackLabels: composedEnv.labels
    };

    const roundInfo = parseRoundHeader(rawParsed.round || combatObj['回合'] || scene.round || 'R01', rawParsed.init || rawParsed.initiativeRaw || combatObj['回合'] || '');
    const curBuffs = parseBuffPool(buffObj);
    const loc = String(envObj['地点'] || scene.loc || '').trim();
    const seed = (scene.seed >>> 0) || K.hash32(`${roundInfo.roundTag}|${loc}|${rawActions.length || 1}`);
    const geneSeed = (scene.geneSeed >>> 0) || seed, recipeSalt = (scene.recipeSalt >>> 0) || 0;
    const chaosMix = Boolean(scene.chaosMix), recipeLock = K.isObj(scene.recipeLock) ? scene.recipeLock : {};

    const parsedStatuses = Array.isArray(rawParsed.statuses) ? rawParsed.statuses : [];
    const allyStatuses = parsedStatuses.filter(s => s.side === 'ally'), foeStatuses = parsedStatuses.filter(s => s.side === 'foe');
    const sceneActors = Array.isArray(scene.actors) ? scene.actors : [];
    const allies = [], foes = [], addedAlly = new Set(), addedFoe = new Set();
    const prevStat = K.isObj(input.prevStat) ? input.prevStat : null;
    const hasLiveStat = Object.keys(heroObj).length > 0 || (K.isObj(combatObj['敌方']) && Object.keys(combatObj['敌方']).length > 0) || (K.isObj(combatObj['友方']) && Object.keys(combatObj['友方']).length > 0);

    if (sceneActors.length > 0 && !input.rawFightText && !hasLiveStat) {
      for (const sa of sceneActors) {
        const stHit = (sa.side === 'ally' ? allyStatuses : foeStatuses).find(st => sa.name && (st.actorName || st.name) === sa.name) || (sa.id === 'hero' ? allyStatuses[0] : null);
        const u = parseCombatUnitPipe(sa.name || stHit?.actorName || stHit?.name || (sa.side === 'ally' ? '主角' : '敌影'), '', sa.side, {
          id: sa.id, isHero: sa.id === 'hero', isSwarm: sa.isSwarm || sa.sprite === 'swarm', swarmProfile: sa.swarmProfile, isSentient: sa.isSentient,
          sizeClass: sa.sizeClass, altitude: sa.altitude, countCur: sa.countCur, countMax: sa.countMax,
          fallbackHp: sa.hp ?? stHit?.hp ?? Math.round((sa.maxHp || stHit?.maxHp || 40) * ((sa.hpPct ?? 100) / 100)),
          fallbackMaxHp: sa.maxHp || stHit?.maxHp || 40, fallbackAc: sa.ac, fallbackTag: sa.tag || stHit?.tag || '',
          heroShield: sa.shield || 0, fallbackShield: sa.shield || 0, heroVehicle: sa.vehicle || 0, fallbackVehicle: sa.vehicle || 0,
          weaponText: sa.id === 'hero' ? (input.heroWeapon || sa.weapon || '') : (sa.weapon || ''), seedSalt: geneSeed
        });
        if (sa.side === 'ally' && allies.length < 3) allies.push(u);
        else if (sa.side === 'foe' && foes.length < 3) foes.push(u);
      }
    } else {
      const heroName = String(heroObj['姓名'] || allyStatuses[0]?.actorName || allyStatuses[0]?.name || '主角').trim();
      addedAlly.add(heroName); addedAlly.add('主角');
      const heroBaselineLow = Object.entries(heroObj).some(([k, v]) => {
        if (!/底线/.test(k)) return false;
        const m = String(v ?? '').match(/(-?\d+)\s*\/\s*(\d+)/);
        return m ? (safeInt(m[1], 1) / Math.max(1, safeInt(m[2], 1))) <= 0.30 : false;
      });
      const heroBuffStatusStr = curBuffs.debuffs.map(d => d.dotPerTurn > 0 ? `${d.name}-${d.dotPerTurn}/轮` : d.name).join('·');
      const heroMergedTag = [allyStatuses[0]?.tag || '', heroBuffStatusStr].filter(Boolean).join('·');
      allies.push(parseCombatUnitPipe(heroName, '', 'ally', {
        id: 'hero', isHero: true, fallbackHp: heroObj['生命值'] ?? allyStatuses[0]?.hp ?? 24, fallbackMaxHp: heroObj['最大生命值'] ?? allyStatuses[0]?.maxHp ?? 24,
        fallbackAc: safeInt(heroObj['护甲等级AC'], 13) + curBuffs.acBonus, fallbackDc: safeInt(heroObj['异常DC'], 12) + curBuffs.dcBonus,
        fallbackTag: heroMergedTag, heroShield: curBuffs.shieldPoints, heroVehicle: curBuffs.vehiclePoints,
        weaponText: String(heroObj['当前武器'] || ''), armorText: String(heroObj['当前防具'] || ''),
        roleEntry: String(heroObj['职业与等级'] || ''),
        hasDebuff: curBuffs.debuffs.length > 0, baselineLow: heroBaselineLow, seedSalt: geneSeed
      }));
      for (const [nm, pipe] of (K.isObj(combatObj['友方']) ? Object.entries(combatObj['友方']) : [])) {
        if (allies.length >= 3 || addedAlly.has(nm)) continue;
        addedAlly.add(nm);
        allies.push(parseCombatUnitPipe(nm, pipe, 'ally', { id: `ally_${allies.length}`, roleEntry: roleMap[nm] || prevRoleMap[nm] || '', hasRolesRoot: (Object.keys(roleMap).length + Object.keys(prevRoleMap).length) > 0, seedSalt: geneSeed }));
      }
      for (const st of allyStatuses.slice(1)) {
      const stName = st.actorName || st.name || '';
      if (!stName || allies.length >= 3 || addedAlly.has(stName)) continue;
      addedAlly.add(stName);
      allies.push(parseCombatUnitPipe(stName, '', 'ally', { id: `ally_${allies.length}`, fallbackHp: st.hp, fallbackMaxHp: st.maxHp, fallbackTag: st.tag, roleEntry: roleMap[stName] || prevRoleMap[stName] || '', seedSalt: geneSeed }));
    }
      for (const [nm, pipe] of (K.isObj(combatObj['敌方']) ? Object.entries(combatObj['敌方']) : [])) {
        if (foes.length >= 3 || addedFoe.has(nm)) continue;
        addedFoe.add(nm);
        foes.push(parseCombatUnitPipe(nm, pipe, 'foe', { id: `foe_${foes.length}`, roleEntry: roleMap[nm] || '', seedSalt: geneSeed }));
      }
      for (const st of foeStatuses) {
      const stName = st.actorName || st.name || '';
      if (!stName || foes.length >= 3 || addedFoe.has(stName)) continue;
      addedFoe.add(stName);
      foes.push(parseCombatUnitPipe(stName, '', 'foe', { id: `foe_${foes.length}`, fallbackHp: st.hp, fallbackMaxHp: st.maxHp, fallbackTag: st.tag, roleEntry: roleMap[stName] || '', seedSalt: geneSeed }));
    }
    }
    if (!allies.length) allies.push(parseCombatUnitPipe('主角', '', 'ally', { id: 'hero', isHero: true, seedSalt: geneSeed }));
    if (!foes.length) foes.push(parseCombatUnitPipe('敌影', '', 'foe', { id: 'foe_0', seedSalt: geneSeed }));

    // 遵循 5 轴原子规范移动端时长上限（<=6 Beats，Studio 可通过 scene.allowUnboundedBeats 解除）
    const rawBeatLen = Math.max(rawActions.length, rawSceneBeats.length, 1);
    const beatLen = scene.allowUnboundedBeats ? rawBeatLen : Math.min(6, rawBeatLen);
    const matchNameIdx = (list, probe, excludeIdx = -1) => {
      for (let i = 0; i < list.length; i++) {
        if (i === excludeIdx) continue;
        const nm = list[i].name;
        if (nm && nm.length >= 2 && probe.includes(nm)) return i;
      }
      return -1;
    };

    const simAllyHp = allies.map(u => u.hp), simAllySh = allies.map(u => u.shield), simAllyVh = allies.map(u => u.vehicle);
    const simFoeHp = foes.map(u => u.hp), simFoeSh = foes.map(u => u.shield), simFoeVh = foes.map(u => u.vehicle);
    const allyFromPrev = allies.map(() => false), foeFromPrev = foes.map(() => false);

    if (prevStat && !input.rawFightText) {
      const prevHero = K.isObj(prevStat['主角']) ? prevStat['主角'] : {}, prevBuffs = parseBuffPool(prevStat['状态Buff']);
      const prevCombat = K.isObj(prevStat['战斗']) ? prevStat['战斗'] : {};
      const prevAlliesMap = K.isObj(prevCombat['友方']) ? prevCombat['友方'] : {}, prevFoesMap = K.isObj(prevCombat['敌方']) ? prevCombat['敌方'] : {};
      allies.forEach((u, idx) => {
        if (u.isHero && typeof prevHero['生命值'] === 'number') {
          simAllyHp[idx] = K.clamp(safeInt(prevHero['生命值'], u.hp), 0, u.maxHp);
          simAllySh[idx] = prevBuffs.shieldPoints; simAllyVh[idx] = prevBuffs.vehiclePoints; allyFromPrev[idx] = true;
        } else if (prevAlliesMap[u.name]) {
          const pu = parseCombatUnitPipe(u.name, prevAlliesMap[u.name], 'ally', { fallbackHp: u.hp, fallbackMaxHp: u.maxHp });
          simAllyHp[idx] = pu.hp; simAllySh[idx] = pu.shield; simAllyVh[idx] = pu.vehicle; allyFromPrev[idx] = true;
        }
      });
      foes.forEach((u, idx) => {
        if (prevFoesMap[u.name]) {
          const pu = parseCombatUnitPipe(u.name, prevFoesMap[u.name], 'foe', { fallbackHp: u.hp, fallbackMaxHp: u.maxHp });
          simFoeHp[idx] = pu.hp; simFoeSh[idx] = pu.shield; simFoeVh[idx] = pu.vehicle; foeFromPrev[idx] = true;
        }
      });
    }

    const shouldBacktrack = Boolean(input.rawFightText || hasLiveStat || parsedStatuses.length > 0);
    if (shouldBacktrack && rawActions.length > 0) {
      // 逆序回溯：精确还原含 DOT 持续结算、单回合先伤后疗/先疗后伤的初始 HP 快照
      for (let i = beatLen - 1; i >= 0; i--) {
        const act = rawActions[i] || {}, roll = parseRollFormula(act.roll || act.formula, act.result);
        const dmgInfo = parseDamageBreakdown(act.dmg ?? act.dmgRaw);
        if (dmgInfo.total <= 0) continue;
        let btMove = String(act.move || '').trim(), btActor = String(act.actorName || '').trim();
        if (!btActor && /[·•]/.test(btMove)) {
          const sp = btMove.split(/[·•]/);
          const btPrefix = sp[0].trim();
          const btPool = act.side === 'foe' ? foes : allies;
          const btHitsRoster = matchNameIdx(btPool, btPrefix) >= 0;
          if (btHitsRoster || act.isCompanion || (act.side === 'foe' && foes.length > 1)) {
            btActor = btPrefix;
            btMove = sp.slice(1).join('·').trim() || btMove;
          }
        }
        const btProbe = `${btActor} ${btMove} ${act.result || ''}`;
        const isDotBt = Boolean(act.isDotTick || /持续结算|DOT结算|灼烧结算|中毒结算|流血结算|\[[^\]]*DOT[^\]]*\]/i.test(btProbe));
        const isShieldBt = /护盾|护罩|屏障|结界|铁壁|架盾|援护/.test(btProbe);
        const isHealBt = !isDotBt && !isShieldBt && (dmgInfo.isPlusSign || /治疗|包扎|急救|圣愈|恢复/.test(btProbe));
        const isAoe = !isDotBt && !isHealBt && /全体|群体|范围|横扫|震荡波|齐射|箭雨|手雷|燃烧瓶|爆破|AOE/i.test(btProbe);

        if (isDotBt) {
          const dotProbe = btActor || btProbe;
          const hitAllyDot = matchNameIdx(allies, dotProbe), hitFoeDot = matchNameIdx(foes, dotProbe);
          if (hitAllyDot >= 0 && hitFoeDot < 0) {
            if (!allyFromPrev[hitAllyDot]) simAllyHp[hitAllyDot] = Math.min(allies[hitAllyDot].maxHp, simAllyHp[hitAllyDot] + dmgInfo.total);
          } else if (hitFoeDot >= 0 && hitAllyDot < 0) {
            if (!foeFromPrev[hitFoeDot]) simFoeHp[hitFoeDot] = Math.min(foes[hitFoeDot].maxHp, simFoeHp[hitFoeDot] + dmgInfo.total);
          } else if (act.side === 'foe') {
            if (!allyFromPrev[0]) simAllyHp[0] = Math.min(allies[0].maxHp, simAllyHp[0] + dmgInfo.total);
          } else {
            if (!foeFromPrev[0]) simFoeHp[0] = Math.min(foes[0].maxHp, simFoeHp[0] + dmgInfo.total);
          }
        } else if (isHealBt) {
          const isFoeSide = act.side === 'foe';
          const list = isFoeSide ? foes : allies, fromPrev = isFoeSide ? foeFromPrev : allyFromPrev, hpArr = isFoeSide ? simFoeHp : simAllyHp;
          const atkI = Math.max(0, matchNameIdx(list, btActor || btProbe));
          const assistI = matchNameIdx(list, `${btMove} ${act.result || ''}`, atkI);
          const di = assistI >= 0 ? assistI : atkI;
          if (!fromPrev[di] && hpArr[di] > 0) hpArr[di] = Math.max(1, hpArr[di] - dmgInfo.total);
        } else if (roll.outcome !== 'miss' && roll.outcome !== 'fumble' && !dmgInfo.isPlusSign) {
          const btDmgStr = String(act.dmg ?? act.dmgRaw ?? '');
          const btExpFoeSelf = /敌方?自伤|敌反伤|敌受反噬/.test(btDmgStr);
          const btExpAllySelf = /(?:我方?|主角)自伤/.test(btDmgStr);
          const hitFoe = btExpFoeSelf ? true : (btExpAllySelf ? false : ((act.side === 'ally' && !dmgInfo.isSelfReflect) || (act.side === 'foe' && dmgInfo.isSelfReflect)));
          if (hitFoe) {
            if (isAoe) foes.forEach((f, idx) => { if (!foeFromPrev[idx]) simFoeHp[idx] = Math.min(f.maxHp, simFoeHp[idx] + dmgInfo.total); });
            else { const di = Math.max(0, matchNameIdx(foes, btProbe)); if (!foeFromPrev[di]) simFoeHp[di] = Math.min(foes[di].maxHp, simFoeHp[di] + dmgInfo.total); }
          } else {
            if (isAoe) allies.forEach((a, idx) => { if (!allyFromPrev[idx]) simAllyHp[idx] = Math.min(a.maxHp, simAllyHp[idx] + dmgInfo.total); });
            else { const di = Math.max(0, matchNameIdx(allies, btProbe)); if (!allyFromPrev[di]) simAllyHp[di] = Math.min(allies[di].maxHp, simAllyHp[di] + dmgInfo.total); }
          }
        }
      }
    }

    const beats = [];
    const activeHazards = [];

    for (let bIdx = 0; bIdx < beatLen; bIdx++) {
      const act = rawActions[bIdx] || {}, sb = rawSceneBeats[bIdx] || {};
      const side = (act.side === 'foe' || sb.side === 'foe') ? 'foe' : 'ally', isCompanion = Boolean(act.isCompanion || sb.isCompanion);
      let rawMoveStr = String(act.move || sb.move || '攻击').trim(), actActorName = String(act.actorName || '').trim();
      if (!actActorName && /[·•]/.test(rawMoveStr)) {
        const sp = rawMoveStr.split(/[·•]/);
        const prefix = sp[0].trim();
        const restMove = sp.slice(1).join('·').trim();
        const atkPool = side === 'ally' ? allies : foes;
        const hitsRoster = matchNameIdx(atkPool, prefix) >= 0;
        const codexMap = K.isObj(stat['器物志']) ? stat['器物志'] : {};
        const bagMap = K.isObj(stat['道具']) ? stat['道具'] : {};
        const hitsArtifact = !hitsRoster && (
          Object.keys(codexMap).some(k => k && (k === prefix || stripItemName(k) === prefix || prefix.includes(stripItemName(k)))) ||
          Object.keys(bagMap).some(k => k && (k === prefix || stripItemName(k) === prefix || prefix.includes(stripItemName(k))))
        );
        const shouldExtractActor = hitsRoster || (!hitsArtifact && (isCompanion || (side === 'foe' && foes.length > 1)));
        if (shouldExtractActor) {
          actActorName = prefix;
          rawMoveStr = restMove || rawMoveStr;
        }
      }
      const move = rawMoveStr, actFormula = act.roll || act.formula || '', actDmgRaw = act.dmg ?? act.dmgRaw;
      const probe = `${actActorName} ${move} ${act.result || ''} ${actDmgRaw || ''}`;
      const atkList = side === 'ally' ? allies : foes, foeList = side === 'ally' ? foes : allies;

      let atkIdx = typeof sb.atkIdx === 'number' ? K.clamp(sb.atkIdx, 0, atkList.length - 1) : 0;
      if (input.rawFightText || typeof sb.atkIdx !== 'number') {
        const hitA = matchNameIdx(atkList, actActorName || probe);
        if (hitA >= 0) atkIdx = hitA;
        else if (side === 'ally' && isCompanion && allies.length > 1) atkIdx = 1 + (bIdx % (allies.length - 1));
        else if (side === 'foe') atkIdx = bIdx % foes.length;
      }

      const atkUnit = atkList[atkIdx];
      const roll = parseRollFormula(actFormula, act.result);
      const dmgInfo = parseDamageBreakdown(actDmgRaw ?? sb.dmgNum);
      const artifact = sb.artifact || parseItemProfile(atkUnit.isHero ? heroObj : null, stat, move, Boolean(side === 'ally' && atkUnit.isHero));
      const matchedSkillStr = K.isObj(skillMap) ? (Object.entries(skillMap).find(([sk]) => sk && (move.includes(sk) || sk.includes(move)))?.[1] || '') : '';
      const unitPipeHint = [matchedSkillStr, atkUnit.actionPipe || '', atkUnit.weaponText || ''].filter(Boolean).join(' ');
      const sem = resolveSemantics(move, act.result || '', `${move}|${atkUnit.name}`, worldDomain, artifact, unitPipeHint, composedEnv);

      const isDotTick = Boolean(sb.isDotTick || act.isDotTick || sem.mech === 'DOT' || /持续结算|DOT结算|灼烧结算|中毒结算|流血结算/.test(probe));
      const isSupportIntent = sem.topology === 'support' || dmgInfo.isPlusSign || /治疗|包扎|急救|圣愈|护盾|援护|恢复/.test(probe);
      const isAoe = !isSupportIntent && !isDotTick && Boolean(sb.isAoe || sem.mech === 'AOE' || /全体|群体|范围|横扫|震荡波|齐射|箭雨|手雷|燃烧瓶|爆破|AOE/i.test(probe));
      const isMultiHit = !isSupportIntent && !isDotTick && !isAoe && Boolean(sb.isMultiHit || sem.mech === '连击' || /连斩|连击|连射|三连|双连|乱舞|多段|速射/.test(probe));

      let targetSide = side === 'ally' ? 'foe' : 'ally';
      let defList = foeList;
      let defIdx = typeof sb.defIdx === 'number' ? K.clamp(sb.defIdx, 0, defList.length - 1) : -1;
      let actionTopology = 'foe_single';

      if (isDotTick) {
        const dotProbe = actActorName || probe;
        const hitAllyDot = matchNameIdx(allies, dotProbe);
        const hitFoeDot = matchNameIdx(foes, dotProbe);
        if (hitAllyDot >= 0 && hitFoeDot < 0) { targetSide = 'ally'; defList = allies; defIdx = hitAllyDot; }
        else if (hitFoeDot >= 0 && hitAllyDot < 0) { targetSide = 'foe'; defList = foes; defIdx = hitFoeDot; }
        else {
          targetSide = side === 'ally' ? 'foe' : 'ally';
          defList = targetSide === 'foe' ? foes : allies;
          if (defIdx < 0) defIdx = 0;
        }
        actionTopology = 'foe_single';
      } else if (isSupportIntent) {
        targetSide = side;
        defList = atkList;
        const assistIdx = typeof sb.assistIdx === 'number' ? K.clamp(sb.assistIdx, 0, atkList.length - 1) : matchNameIdx(atkList, `${move} ${act.result || ''}`, atkIdx);
        if (assistIdx >= 0 && assistIdx !== atkIdx) { defIdx = assistIdx; actionTopology = 'ally_assist'; }
        else { defIdx = atkIdx; actionTopology = 'self'; }
      } else if (dmgInfo.isSelfReflect) {
        // 兼容 v8.1.0 敌自伤/弹反：显式「敌自伤」固定命中敌方，显式「我自伤」固定命中我方，泛自伤归属行动方自身
        const rawDmgStr = String(actDmgRaw ?? '');
        const expFoeSelf = /敌方?自伤|敌反伤|敌受反噬/.test(rawDmgStr);
        const expAllySelf = /(?:我方?|主角)自伤/.test(rawDmgStr);
        targetSide = expFoeSelf ? 'foe' : (expAllySelf ? 'ally' : side);
        defList = targetSide === 'foe' ? foes : allies;
        if (targetSide === side) {
          defIdx = atkIdx;
        } else {
          if (defIdx < 0) defIdx = matchNameIdx(defList, probe);
          if (defIdx < 0) {
            const liveIdx = defList.findIndex((_, idx) => (targetSide === 'foe' ? simFoeHp[idx] : simAllyHp[idx]) > 0);
            defIdx = liveIdx >= 0 ? liveIdx : 0;
          }
        }
        actionTopology = 'foe_single';
      } else {
        if (defIdx < 0) defIdx = matchNameIdx(defList, probe);
        if (defIdx < 0 && roll.vsType === 'AC' && roll.targetVal !== null) { const acHit = defList.findIndex((u, idx) => u.ac === roll.targetVal && (targetSide === 'foe' ? simFoeHp[idx] : simAllyHp[idx]) > 0); if (acHit >= 0) defIdx = acHit; }
        if (defIdx < 0) {
          const liveIdx = defList.findIndex((_, idx) => (targetSide === 'foe' ? simFoeHp[idx] : simAllyHp[idx]) > 0);
          defIdx = liveIdx >= 0 ? liveIdx : 0;
        }
        if (sb.actionTopology === 'status_control') actionTopology = 'status_control';
        else if (artifact?.fieldHazard) actionTopology = 'field_deploy';
        else if ((sem.topology === 'status_control' && dmgInfo.total === 0) || (/眩晕|束缚|缴械|破甲|嘲讽|威慑|定身|封锁/.test(`${move} ${act.result || ''}`) && dmgInfo.total === 0)) actionTopology = 'status_control';
        else if (isAoe) actionTopology = 'foe_aoe';
        else actionTopology = 'foe_single';
      }

      const defUnit = defList[defIdx];
      const effectiveAc = (roll.vsType === 'AC' && roll.targetVal !== null) ? roll.targetVal : defUnit.ac;
      const outcome = (actFormula || act.result) ? roll.outcome : (sb.outcome || 'hit');
      const isSelf = actionTopology === 'self';
      const isAssist = actionTopology === 'ally_assist';
      const isControl = actionTopology === 'status_control';
      const controlLabel = isControl ? ((`${move} ${act.result || ''}`.match(/眩晕|束缚|缴械|破甲|嘲讽|威慑|定身|压制|封锁|驱散/)?.[0]) || '控制') : '';

      const dmg = typeof sb.dmgNum === 'number' ? Math.max(0, sb.dmgNum) : dmgInfo.total;
      const trueDmg = Boolean(sb.trueDmg || sem.mech === '穿盾真伤' || /穿盾真伤|穿盾|真伤|无视护盾/.test(probe));
      const hitCount = isMultiHit ? (sb.hitCount || 3) : 1;
      const targetIdxs = (actionTopology === 'foe_aoe') ? defList.map((_, idx) => idx).filter(idx => (targetSide === 'foe' ? simFoeHp[idx] : simAllyHp[idx]) > 0 || idx === defIdx) : [defIdx];

      const pre = { allyHp: [...simAllyHp], allySh: [...simAllySh], allyVh: [...simAllyVh], foeHp: [...simFoeHp], foeSh: [...simFoeSh], foeVh: [...simFoeVh] };
      const tHp = targetSide === 'foe' ? simFoeHp : simAllyHp, tSh = targetSide === 'foe' ? simFoeSh : simAllySh, tVh = targetSide === 'foe' ? simFoeVh : simAllyVh;
      const preDefSwarmCnt = calcLiveSwarmCount(defUnit, tHp[defIdx]);

      // 严格只读放映（REDLINE-1）：仅忠实记录本轮部署的场地视觉标记
      const hazardsBefore = activeHazards.map(h => ({ ...h }));
      let spawnedHazard = null;
      if (artifact?.fieldHazard && outcome !== 'fumble') {
        spawnedHazard = { ...artifact.fieldHazard, targetSide, targetIdx: defIdx, bornBeat: bIdx };
        activeHazards.push(spawnedHazard);
      }
      const hazardsAfter = activeHazards.map(h => ({ ...h }));

      let missKind = null, defenseEvent = 'normal', shieldAbsorb = 0, shieldBroken = false, vehicleAbsorb = 0, vehicleBroken = false, hpDmg = 0, killed = false;
      const killedIdxs = [];

      if (isSelf || isAssist) {
        const isShieldOp = sem.form === '护盾' || /护盾|护罩|屏障|结界|铁壁|架盾|援护/.test(probe);
        defenseEvent = isShieldOp ? 'support_shield' : 'support_heal';
        if (isShieldOp) tSh[defIdx] = Math.min(36, tSh[defIdx] + Math.max(4, dmg));
        else tHp[defIdx] = Math.min(defUnit.maxHp, tHp[defIdx] + Math.max(2, dmg));
      } else if (outcome === 'miss' || outcome === 'fumble') {
        if (sb.missKind) { missKind = sb.missKind; defenseEvent = sb.missKind; }
        else if (outcome === 'fumble') { missKind = 'fumble'; defenseEvent = 'fumble'; }
        else if (roll.vsType === 'DC') { missKind = 'resist'; defenseEvent = 'resist'; }
        else if (/格挡|招架|弹开|抵挡|偏斜|BLOCK|DEFLECT|PARRY/i.test(act.result || '')) { missKind = 'deflect'; defenseEvent = 'deflect'; }
        else if (/闪避|躲避|躲开|DODGE|EVADE/i.test(act.result || '')) { missKind = 'dodge'; defenseEvent = 'dodge'; }
        else if (effectiveAc >= 15 || (roll.margin !== null && roll.margin >= -3)) { missKind = 'deflect'; defenseEvent = 'deflect'; }
        else { missKind = 'dodge'; defenseEvent = 'dodge'; }
      } else if (isControl) {
        defenseEvent = 'status_apply';
      } else if (sem.form === '异变' && dmg === 0) {
        defenseEvent = 'warp_apply';
      } else {
        for (const ti of targetIdxs) {
          let rem = dmg;
          if (trueDmg || isDotTick) { if (ti === defIdx && trueDmg) defenseEvent = 'true_dmg'; }
          else {
            if (tSh[ti] > 0 && rem > 0) { const ab = Math.min(tSh[ti], rem); tSh[ti] -= ab; rem -= ab; if (ti === defIdx) { shieldAbsorb = ab; if (tSh[ti] === 0) shieldBroken = true; } }
            if (tVh[ti] > 0 && rem > 0) { const ab = Math.min(tVh[ti], rem); tVh[ti] -= ab; rem -= ab; if (ti === defIdx) { vehicleAbsorb = ab; if (tVh[ti] === 0) vehicleBroken = true; } }
          }
          const prevHp = tHp[ti];
          const minFloor = (!sb.lethal && (hasLiveStat || parsedStatuses.length > 0) && defList[ti] && defList[ti].hp > 0) ? 1 : 0;
          const nextHp = (sb.lethal && ti === defIdx) ? 0 : Math.max(minFloor, prevHp - rem);
          const dealt = Math.max(0, prevHp - nextHp);
          tHp[ti] = nextHp;
          if (ti === defIdx) hpDmg = dealt;
          if (prevHp > 0 && tHp[ti] === 0) { killed = true; killedIdxs.push(ti); }
        }
        if (!trueDmg && !isDotTick) {
          if (shieldAbsorb > 0 && vehicleAbsorb === 0 && hpDmg === 0 && !shieldBroken) defenseEvent = 'shield_absorb';
          else if (vehicleBroken) defenseEvent = 'vehicle_break';
          else if (shieldBroken) defenseEvent = 'shield_break';
          else if (vehicleAbsorb > 0 && hpDmg === 0) defenseEvent = 'vehicle_absorb';
        } else if (isDotTick) defenseEvent = 'dot_tick';
      }

      const postDefSwarmCnt = calcLiveSwarmCount(defUnit, tHp[defIdx]);
      const swarmLoss = (defUnit.isSwarm && !isSelf && !isAssist && !isControl && outcome !== 'miss' && outcome !== 'fumble') ? Math.max(0, preDefSwarmCnt - postDefSwarmCnt) : 0;
      const post = { allyHp: [...simAllyHp], allySh: [...simAllySh], allyVh: [...simAllyVh], foeHp: [...simFoeHp], foeSh: [...simFoeSh], foeVh: [...simFoeVh] };

      const multiParts = [];
      if (isMultiHit && dmg > 0) {
        const base = Math.max(1, Math.floor(dmg / hitCount)); let rem = dmg;
        for (let k = 0; k < hitCount; k++) { const v = (k === hitCount - 1) ? Math.max(1, rem) : base; rem -= v; multiParts.push(v); }
      }

      const refMaxHp = Math.max(1, defUnit.maxHp), dmgRatio = K.clamp(dmg / refMaxHp, 0, 1.5);
      let intensityTier = typeof sb.intensityOverride === 'number' ? sb.intensityOverride : 1;
      if (typeof sb.intensityOverride !== 'number') {
        if (outcome === 'miss' || outcome === 'fumble') intensityTier = 0;
        else if (isDotTick || isControl || defenseEvent === 'warp_apply') intensityTier = 1;
        else if (isSelf || isAssist) intensityTier = dmgRatio >= 0.30 ? 2 : 1;
        else if (killed || dmgRatio >= 0.55) intensityTier = 3;
        else if (outcome === 'crit' || dmgRatio >= 0.30 || shieldBroken || vehicleBroken || swarmLoss >= 2) intensityTier = 2;
        else if (dmgRatio >= 0.12) intensityTier = 1;
        else intensityTier = 0;
      }

      const resolvedMech = sem.mech || (trueDmg ? '穿盾真伤' : (isDotTick ? 'DOT' : (isAoe ? 'AOE' : (isMultiHit ? '连击' : '单体'))));
      const orthoTags = {
        form: sem.form, elem: sem.elem, mech: resolvedMech,
        explicit: sem.explicitOrtho,
        rawTag: `[${sem.form}/${sem.elem}/${resolvedMech}]`
      };

      const mpM = move.match(/(?:MP|魔力|精力)\s*[-－]\s*(\d+)|耗蓝\s*(\d+)/i);
      const mpCost = mpM ? safeInt(mpM[1] || mpM[2], 0) : 0;
      const matchedSkillKey = Object.keys(skillMap).find(sk => sk && move.includes(stripItemName(sk)));
      const isActiveSkill = mpCost > 0 || Boolean(matchedSkillKey) || /主动技|奥义|战技|法术/.test(move);
      const beatSeedVal = (seed ^ Math.imul(bIdx + 1, 2654435761) ^ Math.imul(recipeSalt, 2246822519)) >>> 0;
      const artVariantProbe = artifact ? `${artifact.rawName || ''} ${artifact.name || ''} ${artifact.desc || ''}` : '';
      const varProbe = `${move} ${act.result || ''} ${unitPipeHint} ${artVariantProbe}`;
      const explicitVarId = sb.weaponVariant || sem.weaponVariant || '';
      const explicitVarMeta = explicitVarId ? findWeaponVariantOwner(explicitVarId) : null;
      const varInfo = explicitVarMeta
        ? { id: explicitVarMeta.id, label: explicitVarMeta.label, explicit: true, isCustom: Boolean(explicitVarMeta.isCustom), customVariant: explicitVarMeta.customVariant || null }
        : resolveWeaponVariant(sem.weaponKey, varProbe, worldDomain, beatSeedVal);
      beats.push({
        bIdx, side, targetSide, atkIdx, defIdx, targetIdxs, killedIdxs,
        actionTopology, isSelf, isAssist, isControl, controlLabel,
        mpCost, isActiveSkill,
        isCompanion, actorName: actActorName || atkUnit.name, atkName: actActorName || atkUnit.name, defName: defUnit.name, move, roll, rollTotal: roll.total, outcome, missKind, defenseEvent,
        orthoTags, routeTier: sem.routeTier,
        weaponKey: explicitVarMeta ? explicitVarMeta.weaponKey : sem.weaponKey,
        weaponLabel: sem.weaponLabel,
        weaponVariant: varInfo.id,
        weaponVariantLabel: varInfo.label,
        weaponVariantExplicit: varInfo.explicit,
        customWeaponVariant: varInfo.customVariant || null,
        vfxType: sb.trajectory || sem.trajectory, baseTrajectory: sb.trajectory || sem.trajectory,
        baseMaterial: sb.material || sem.material,
        baseCadence: sb.cadence || sem.cadence,
        toneKey: sb.toneOverride || sb.toneKey || sem.toneKey,
        isAoe: actionTopology === 'foe_aoe', isMultiHit, hitCount, multiParts, isSubEntityVolley: Boolean(artifact?.subEntities), isDotTick, artifact,
        swarmLoss, spawnedHazard, hazardsBefore, hazardsAfter,
        dmg, dmgParts: dmgInfo.parts, dmgRatio, hpDmg, shieldAbsorb, shieldBroken, vehicleAbsorb, vehicleBroken,
        fullAbsorb: defenseEvent === 'shield_absorb' || defenseEvent === 'vehicle_absorb',
        trueDmg, killed, zeroHpBehavior: killed ? defUnit.zeroHpBehavior : null,
        targetAc: effectiveAc, intensityTier, intensity: INTENSITY_PROFILES[intensityTier],
        pre, post, beatSeed: beatSeedVal
      });
    }

    const locFinal = String(envObj['地点'] || scene.loc || '').trim();
    const locSummary = String(envObj['地点简记'] || envObj['场景简记'] || scene.locSummary || '').trim();
    const time = String(envObj['时间'] || scene.time || '').trim();
    const envInferred = inferBiomeAndAtmo(locFinal, locSummary, time, scene);

    return {
      context: {
        floorId: typeof input.floorId === 'number' ? input.floorId : -1,
        kind: 'combat',
        seed, geneSeed,
        loc: locFinal, locSummary, time, indoor: envInferred.indoor,
        activeWorldPacks: domainInfo.activeWorldPacks, worldPackLabels: domainInfo.worldPackLabels, worldDomain, worldDomainLabel: domainInfo.worldDomainLabel,
        domainSubTone: domainInfo.domainSubTone, domainSubToneLabel: domainInfo.domainSubToneLabel,
        domainConfidence: domainInfo.confidence,
        domainInfo,
        adapterId: composedEnv.packIds.join('+'), adapterLabel: composedEnv.labelText,
        propStyle: envInferred.propStyle,
        biome: envInferred.biome,
        weather: envInferred.weather,
        atmo: envInferred.atmo,
        round: roundInfo,
        initiativeSide: roundInfo.initiativeSide
      },
      roster: { allies, foes },
      timeline: {
        events: beats,
        beatMs: beats.length === 1 ? 1560 : 1480
      },
      delta: {
        beatCount: beats.length,
        totalAllyDmg: beats.filter(b => b.side === 'ally' && !b.isSelf && !b.isAssist).reduce((s, b) => s + b.dmg, 0),
        totalFoeDmg: beats.filter(b => b.side === 'foe' && !b.isSelf && !b.isAssist).reduce((s, b) => s + b.dmg, 0),
        kills: beats.filter(b => b.killed).map(b => `${b.defName}(B${b.bIdx + 1})`),
        breaks: beats.filter(b => b.shieldBroken || b.vehicleBroken).map(b => `${b.defName}:${b.vehicleBroken ? '爆甲' : '破盾'}`),
        hazardsDeployed: beats.filter(b => b.spawnedHazard).map(b => `${b.spawnedHazard.label}(B${b.bIdx + 1})`)
      },
      control: {
        parserVersion: PARSER_VER,
        seed, geneSeed, recipeSalt, chaosMix, recipeLock
      }
    };
  }

  return {
    PARSER_VER, ORTHO_AXES, DOMAIN_LABELS, SUBTONE_LABELS, WEAPON_ARCHETYPES, WEAPON_VARIANTS,
    INTENSITY_PROFILES, ITEM_MODE_LABELS, STACK_STYLE_LABELS,
    extractOrthoTags, detectWorldDomain, resolveWeaponArchetype, resolveWeaponVariant, findWeaponVariantOwner,
    parseRollFormula, parseDamageBreakdown, parseItemProfile, resolveSemantics,
    normalizeCombatScene, parseRawFightBlock, calcLiveSwarmCount
  };
})(MONO_KERNEL, ATOMIC_UTILS, WORLD_ADAPTERS);

/* ===== MODULE: 03-l2b-combat-renderer.js ===== */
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
    if (typeof CQPixelEngine !== 'undefined' && CQPixelEngine) return CQPixelEngine;
    const hw = resolveHostWin();
    return (hw && hw.CQPixelEngine)
      || (typeof globalThis !== 'undefined' && globalThis.CQPixelEngine)
      || (typeof window !== 'undefined' && window.CQPixelEngine) || null;
  }
  function getRigLib() {
    if (typeof MVU_CHARACTER_RIG_LIB !== 'undefined' && MVU_CHARACTER_RIG_LIB) return MVU_CHARACTER_RIG_LIB;
    const hw = resolveHostWin();
    return (hw && hw.MVU_CHARACTER_RIG_LIB)
      || (typeof globalThis !== 'undefined' && globalThis.MVU_CHARACTER_RIG_LIB)
      || (typeof window !== 'undefined' && window.MVU_CHARACTER_RIG_LIB) || null;
  }
  function isHd2dPal(pal, paletteId) {
    if (typeof K.isFullColorPal === 'function') return K.isFullColorPal(pal, paletteId);
    return Boolean(pal && (pal.isFullColor || pal.mode === 'hd2d' || pal.hd2d));
  }
  const _procRigCache = new Map();
  const MAX_PROC_RIG_CACHE = 32;

  function isHumanoidArchetype(arch) {
    const a = String(arch || 'human');
    return a === 'human' || a === 'armored' || a === 'boss' || a === 'mage' || a === 'ranger' || a === 'cleric';
  }

  function classifyCqHeroProfile(unit) {
    const isFoe = unit.side === 'foe';
    const seed = (Number(unit.seed) || 1) >>> 0;
    const text = `${unit.name || ''} ${unit.roleText || ''} ${unit.weaponLabel || ''} ${unit.archetype || ''}`.toLowerCase();
    const isBoss = unit.archetype === 'boss' || unit.sizeClass === 'colossal' || /领主|魔王|霸主|首领|boss|lord|king|帝|皇/.test(text);
    const isMage = unit.archetype === 'mage' || /法|魔导|术士|巫|杖|秘法|贤者|魔女|莉|艾琳|露娜|mage|wizard|witch|staff|wand/.test(text);
    const isCleric = unit.archetype === 'cleric' || /牧|圣女|祭司|修女|神官|治疗|圣光|cleric|priest|healer/.test(text);
    const isRanger = unit.archetype === 'ranger' || /弓|游侠|猎|刺客|盗|匕|枪手|狙|ranger|archer|rogue|assassin|bow|dagger/.test(text);
    const isKnight = unit.archetype === 'armored' || /骑|剑|战|盾|枪|枪兵|锤|斧|勇者|亚瑟|knight|paladin|warrior|sword|blade|lance/.test(text);

    let roleClass = 'knight';
    if (isFoe) {
      if (isBoss) roleClass = 'boss_lord';
      else if (isMage) roleClass = 'dark_mage';
      else if (isRanger) roleClass = 'ranger';
      else roleClass = 'dark_knight';
    } else {
      if (isMage) roleClass = 'mage';
      else if (isCleric) roleClass = 'cleric';
      else if (isRanger) roleClass = 'ranger';
      else if (isKnight || unit.isHero) roleClass = 'knight';
      else roleClass = ['knight', 'mage', 'ranger', 'cleric'][seed % 4];
    }

    let weaponStyle = 'sword';
    if (/杖|魔杖|法杖|staff|wand/.test(text) || roleClass === 'mage' || roleClass === 'dark_mage') weaponStyle = 'staff';
    else if (/圣|锤|权杖|scepter|mace|hammer/.test(text) || roleClass === 'cleric') weaponStyle = (/锤|hammer/.test(text) ? 'hammer' : 'scepter');
    else if (/枪|矛|戟|lance|spear|halberd/.test(text)) weaponStyle = 'spear';
    else if (/弓|弩|bow/.test(text) || roleClass === 'ranger') weaponStyle = 'bow';
    else if (roleClass === 'boss_lord') weaponStyle = 'dark_greatsword';
    else if (roleClass === 'dark_knight') weaponStyle = 'dark_blade';
    else weaponStyle = 'greatsword';

    const isFem = /女|姬|妹|姐|魔女|圣女|修女|法师|弓手|精灵|莉|艾|琳|菲|露|雅|希|薇|娜/.test(text)
      || roleClass === 'mage' || roleClass === 'cleric'
      || (!isFoe && !unit.isHero && (seed & 1) === 1);

    return { roleClass, weaponStyle, isFem, isFoe, isBoss };
  }

  function buildUnitProcDna(unit, isDowned) {
    const prof = classifyCqHeroProfile(unit);
    const seed = (Number(unit.seed) || 1) >>> 0;
    const headBase = prof.isFem ? 'female' : 'male';
    const faceSlot = isDowned ? 'downed' : (prof.isFoe ? (prof.isBoss ? 'glow' : 'cold') : (unit.isHero ? 'determined' : 'smile'));
    const colorTheme = prof.isFoe
      ? (prof.roleClass === 'boss_lord' || prof.roleClass === 'dark_mage' ? 'VIOLET' : 'RED')
      : (prof.roleClass === 'mage' ? 'CYAN' : (prof.roleClass === 'cleric' ? 'GREEN' : (unit.isHero ? 'GOLD' : (unit.toneKey || 'CYAN'))));
    return {
      seed,
      arch: unit.archetype || 'human',
      archetype: unit.archetype || 'human',
      headBase,
      faceSlot,
      blushMode: prof.isFem && !prof.isFoe ? 'auto' : 'none',
      poseState: isDowned ? 'downed' : (unit.altitude === 'airborne' ? 'float' : 'stand'),
      colorTheme,
      roleClass: prof.roleClass,
      weaponStyle: prof.weaponStyle
    };
  }

  // 真实《克鲁赛德战记 (CQ)》风格英雄装配器：在不改动 02 内核的前提下，注入高辨识职业头饰/鲜活 4 阶色盘/披风肩甲/挥动大武器
  function enhanceCqHeroRig(baseRig, dna, unit, Engine, isDowned) {
    if (!baseRig || !Engine || !Array.isArray(baseRig.layers)) return baseRig;
    const roleClass = dna.roleClass || 'knight';
    const weaponStyle = dna.weaponStyle || 'greatsword';
    const seed = (Number(unit.seed) || 1) >>> 0;

    // 1) 真实 CQ 清亮高饱和 4 阶色相偏移色盘（告别素灰村民感）
    const CQ_PROFILES = {
      knight:      { hair: '#f2c14e', eye: '#3b82f6', skin: '#fce0c4', garb: '#2e63b8', trim: '#f0b840', accent: '#e04848', metal: '#dce5f2' },
      mage:        { hair: '#73b3f0', eye: '#7c5cff', skin: '#fde5ce', garb: '#394ba8', trim: '#f2c44d', accent: '#ff5e78', metal: '#e6d8a8' },
      ranger:      { hair: '#d97236', eye: '#34c77b', skin: '#f8dac0', garb: '#2e7d52', trim: '#e0a943', accent: '#f26b4e', metal: '#cfd9e3' },
      cleric:      { hair: '#f5d27a', eye: '#38bdf8', skin: '#fee6d2', garb: '#e8e4f0', trim: '#eab338', accent: '#36c98e', metal: '#f5dc82' },
      dark_knight: { hair: '#4a3d59', eye: '#ff3b52', skin: '#ebd0c4', garb: '#3b2e4a', trim: '#d9384a', accent: '#ff5266', metal: '#8892ab' },
      dark_mage:   { hair: '#9a6be0', eye: '#ff4d88', skin: '#edd8dc', garb: '#382357', trim: '#c768ff', accent: '#ff5e8c', metal: '#b8a8d9' },
      boss_lord:   { hair: '#d6c8eb', eye: '#ff3b5c', skin: '#e8ccd2', garb: '#2f1e47', trim: '#ebad38', accent: '#ff4265', metal: '#c4b8db' }
    };
    const pSpec = CQ_PROFILES[roleClass] || CQ_PROFILES.knight;
    const dim = (hex) => (isDowned ? K.mixHex(hex, '#181422', 0.45) : hex);
    const makeR = (hex, hiS, loS) => Engine.deriveCQRamp(hex, { hueShiftHi: hiS || 12, hueShiftLo: loS || 16 });
    // 同职业不同角色微微色相偏移，避免撞衫
    const altHair = (seed % 3 === 1 && !unit.isHero && roleClass === 'knight') ? '#d95b43'
      : ((seed % 3 === 2 && roleClass === 'mage') ? '#c47cf0' : pSpec.hair);
    const hairR = makeR(altHair, 12, 16);
    const garbR = makeR(pSpec.garb, 10, 16);
    const trimR = makeR(pSpec.trim, 10, 14);
    const accR  = makeR(pSpec.accent, 10, 16);
    const metR  = makeR(pSpec.metal, 6, 14);
    const eyeR  = makeR(pSpec.eye, 8, 14);

    const rig = {
      ...baseRig,
      outlineMode: 'cq02',
      outlineRatio: 0.22,
      palette: Object.assign({}, baseRig.palette || {}, {
        K: { hex: '#261b2e' },
        W: { hex: dim('#fffdf5') },
        S: { hex: dim(metR.hi) }, M: { hex: dim(metR.mid) }, D: { hex: dim(metR.dark) }, O: { hex: dim(metR.selout) },
        H: { hex: dim(hairR.hi) }, h: { hex: dim(hairR.mid) }, d: { hex: dim(hairR.dark) }, u: { hex: dim(hairR.selout) },
        G: { hex: dim(garbR.hi) }, g: { hex: dim(garbR.mid) }, c: { hex: dim(garbR.dark) }, b: { hex: dim(garbR.selout) },
        T: { hex: dim(trimR.hi) }, t: { hex: dim(trimR.mid) }, r: { hex: dim(trimR.dark) }, x: { hex: dim(trimR.selout) },
        A: { hex: dim(accR.hi) },  a: { hex: dim(accR.mid) },  v: { hex: dim(accR.dark) },  z: { hex: dim(accR.selout) },
        e: { hex: dim(eyeR.mid) }, q: { hex: dim(eyeR.dark) }
      }),
      layers: baseRig.layers.map(L => Object.assign({}, L))
    };

    // 2) 按职业升级躯干铠甲/法袍/圣衣层次（含金属肩甲、胸徽与腰带金扣）
    const TORSO_BY_CLASS = {
      knight: [
        '.OSGTTWWTTGSO.',
        'OSMGGgIIgGGMSO',
        '.bGGgTWWtGGGb.',
        '.bggGTWWtGggb.',
        '.bgccTWWtccgb.',
        '.bxTTTTTTTTxb.',
        '.bGgccTTccgGb.',
        '..bGcggggcGb..',
        '...bSS..SSb...',
        '...OD....DO...',
        '...KK....KK...'
      ],
      mage: [
        '.xTTGGWWGGTTx.',
        'xTGGgAAAAgGGTx',
        '.bGggTTttggGb.',
        '.bggcTAatccgb.',
        '.bgccTTTTccgb.',
        'bGGccgTTgccGGb',
        'bGcccgTTgcccGb',
        'bTccggTTggccTb',
        '..bxT....Txb..',
        '...KK....KK...',
        '...KK....KK...'
      ],
      ranger: [
        '..zAAATTAAAz..',
        '.zAaaGTTgaaAz.',
        '.bGGggTTggGGb.',
        '.bggcTTTTcggb.',
        '.bgccGTTgccgb.',
        '.bGgcTTTTcgGb.',
        '..bGccccccGb..',
        '..bGcc..ccGb..',
        '...cc....cc...',
        '...KK....KK...',
        '...KK....KK...'
      ],
      cleric: [
        '.xTTIWWWWITT x'.replace(' ', ''),
        'xTIIgTAatgIITx',
        '.bIIgTTTTgIIb.',
        '.bIIcTAatcIIb.',
        '.bIccTTTTccIb.',
        'bGAccTTTTccAGb',
        'bGAccTTTTccAGb',
        '.bTccTTTTccTb.',
        '..bII....IIb..',
        '...KK....KK...',
        '...KK....KK...'
      ],
      dark_knight: [
        '.ODMGTTTTGMDO.',
        'ODDMgaAAagMDDO',
        '.ODggTAAtggDO.',
        '.bggcAAAAcggb.',
        '.bMccTTTTccMb.',
        '.bDMcTTTTcMDb.',
        '.bGgccTTccgGb.',
        '..bDMc..cMDb..',
        '...OD....DO...',
        '...KK....KK...',
        '...KK....KK...'
      ],
      dark_mage: [
        '.xTTgAAAAgTTx.',
        'xTGGcAaaAcGGTx',
        '.bGggTTTTggGb.',
        '.bggcAaaAcggb.',
        'bGGccTTTTccGGb',
        'bGcccgTTgcccGb',
        'bTcccgAAgcccTb',
        '.bxcc....ccxb.',
        '...KK....KK...',
        '...KK....KK...',
        '...KK....KK...'
      ],
      boss_lord: [
        'OTSMgAAAAgMSTO',
        'ODDMgTWWtGMDD0'.replace('0', 'O'),
        '.bMGgTAAtGGMb.',
        '.bggcTTTTcggb.',
        'bGGccTAAtccGGb',
        'bTcccTTTTcccTb',
        'bTccgTTTTgccTb',
        '.bxccTTTTccxb.',
        '...OD....DO...',
        '...KK....KK...',
        '...KK....KK...'
      ]
    };
    const torsoLayer = rig.layers.find(L => L.id === 'torso');
    if (torsoLayer && TORSO_BY_CLASS[roleClass]) {
      torsoLayer.grid = TORSO_BY_CLASS[roleClass];
      if (isDowned) {
        torsoLayer.grid = torsoLayer.grid.slice(0, 9).concat(['...KKK..KKK...', '...KKK..KKK...']);
      }
    }

    // 3) 披风/大围巾（统一挂在 torso 后方 Z12，随呼吸与冲刺飞扬）
    const CAPE_GRIDS = {
      knight: [
        '.....zAAaz',
        '....zaAAav',
        '...zaaAavv',
        '..zaaaavvz',
        '.zaaavvvz.',
        'zaavvvvvz.',
        'zavvvvvz..',
        '.zvvvvz...',
        '..zzzz....'
      ],
      boss_lord: [
        '....xTTAAz',
        '...xTAAAav',
        '..xTAAaavv',
        '.xTAAaavvz',
        'xTAAavvvvz',
        'xTAavvvvvz',
        'xTavvvvvz.',
        '.xTvvvvz..',
        '..xzzzz...'
      ],
      dark_knight: [
        '.....zAAaz',
        '....zaAAvz',
        '...zavvvvz',
        '..zavvvvz.',
        '.zavvvvz..',
        'zav.vvz...',
        'zv..vz....',
        '....z.....',
        '..........'
      ],
      ranger: [
        '....zAAAAz',
        '...zaAAavz',
        '..zaaavvz.',
        '.zaavvz...',
        'zavvz.....',
        '.zzz......'
      ]
    };
    const capeGrid = CAPE_GRIDS[roleClass];
    if (capeGrid) {
      const existingCape = rig.layers.find(L => L.id === 'acc_back');
      if (existingCape) {
        existingCape.grid = capeGrid;
        existingCape.x = 33;
        existingCape.y = 43;
        existingCape.pivotX = 0.85;
        existingCape.pivotY = 0.15;
      } else {
        rig.layers.push({
          id: 'acc_back', name: 'CQ披风', boneRole: 'cape', parentId: 'torso', attachSocket: 'origin70', zIndex: 12,
          x: 33, y: 43, angle: 0, scaleX: 1, scaleY: 1, pivotX: 0.85, pivotY: 0.15,
          blendMode: 'normal', skipOutline: false, flipX: false, flipY: false, opacity: 1, visible: true, locked: false,
          grid: capeGrid
        });
      }
    }

    // 4) CQ 标志性大特征头饰（pivotX:0.5, pivotY:1.0 贴紧前额 y=35 / 面甲 y=39，绝不悬空！）
    const HEADWEAR_SPECS = {
      knight: {
        // 银金飞翼骑士战盔额冠 + 红羽缨（贴紧额线 y=36，露脸保眼区 y=36..38）
        x: 38, y: 36,
        grid: [
          '.....zAAaz......',
          '....zaAAavz.....',
          '...xTSSSSSTx....',
          '..OSTMTTTMSO....',
          '.WSOMTTTTMOWS...',
          '.WSSOMTTTMMSSW..',
          '..OSMTTTTMSO....',
          '...OMDTTDMO.....',
          '....O....O......'
        ]
      },
      mage: {
        // CQ 经典宽檐翘尖魔法帽 + 金带宝石星扣（帽檐紧贴眉线 y=35，帽尖帅气破框！）
        x: 38, y: 35,
        grid: [
          '......bGGb........',
          '.....bGGGgb.......',
          '....bGGgggb.......',
          '....bGGggcgb......',
          '...bGGggccgb......',
          '..bGGggcccggb.....',
          '..xTTTAAATTTx.....',
          '.bGGTTTTTTTTGb....',
          'bGGGgccccccgGGb...',
          '.bbb........bbb...'
        ]
      },
      dark_mage: {
        x: 38, y: 35,
        grid: [
          '.....bAAb.........',
          '....bGGGgb........',
          '...bGGggcgb.......',
          '...bGGggccgb......',
          '..bGGggcccggb.....',
          '..xTTTAAATTTx.....',
          '.bGGTTTTTTTTGb....',
          'bGGGgccccccgGGb...',
          '.bbb........bbb...'
        ]
      },
      ranger: {
        // 游侠尖羽猎帽
        x: 38, y: 35,
        grid: [
          '..zAAz..........',
          '...zAaz.........',
          '...bGGGGGbb.....',
          '..bGGgggggGb....',
          '.bGGggTTTTgGb...',
          'bGGggccccccgGb..',
          '.bbb.......bbb..'
        ]
      },
      cleric: {
        // 圣职双翼金冠 + 悬浮圣环
        x: 38, y: 35,
        grid: [
          '...xTTTTTTTx....',
          '..xTWWWWWWWTx...',
          '................',
          '.WW.xTAAaTx.WW..',
          'WWxTTATTTATTxWW.',
          '.WWxTttttttTxWW.',
          '....xxxxxxxx....'
        ]
      },
      dark_knight: {
        // 暗黑双角重铁战盔 + 猩红羽缨 + 发光红眼缝（面甲恰好覆于眼区 y=36..38）
        x: 38, y: 39,
        grid: [
          '..S.........S...',
          '.OSM..zAz..MSO..',
          '.ODMOzAAAzOMDO..',
          '..ODMMTTTMDO....',
          '..ODDMTTMDDO....',
          '..ODDDTTDDDO....',
          '..ODKAAAAKDO....',
          '..ODDDTTDDDO....',
          '...OODDDDDO.....'
        ]
      },
      boss_lord: {
        // 魔王领主三尖暗金皇冠 + 悬浮紫红宝石
        x: 38, y: 35,
        grid: [
          '..T...W...T.....',
          '.xTx.xAx.xTx....',
          '.xTTxTAAxTTx....',
          '..xTTTTTTTTx....',
          '.ODxTTAAaTTxDO..',
          '.ODMxTTTTTTxMDO.',
          '..ODMMTTTTMMDO..',
          '...OD......DO...'
        ]
      }
    };
    const hwSpec = HEADWEAR_SPECS[roleClass];
    if (hwSpec) {
      rig.layers.push({
        id: 'cq_headwear', name: 'CQ头饰·' + roleClass, boneRole: 'accessory', parentId: 'head_base', attachSocket: 'origin70', zIndex: 45,
        x: hwSpec.x, y: hwSpec.y, angle: 0, scaleX: 1, scaleY: 1, pivotX: 0.5, pivotY: 1.0,
        blendMode: 'normal', skipOutline: false, flipX: false, flipY: false, opacity: 1, visible: true, locked: false,
        grid: hwSpec.grid
      });
    }

    // 5) CQ 标志性夸张手持大件武器（剑柄/杖柄 pivot 牢牢握在右手 x=43, y=46，随攻击真实挥砍！）
    const WEAPON_SPECS = {
      greatsword: {
        x: 43, y: 46, pivotX: 0.45, pivotY: 0.85,
        grid: [
          '...W..',
          '..WS..',
          '..WSM.',
          '.WSSM.',
          '.WSMD.',
          '.WSMD.',
          '.WSMD.',
          '.WSMD.',
          '.WSMD.',
          '.WSMD.',
          '.WSMD.',
          '.WSMD.',
          'xTTTTx',
          '.xTtx.',
          '..rK..',
          '..rK..',
          '..TT..'
        ]
      },
      staff: {
        x: 43, y: 46, pivotX: 0.45, pivotY: 0.85,
        grid: [
          '..TT..',
          '.TAAT.',
          'TAWWAT',
          'TAaaAT',
          '.TAAT.',
          '..TT..',
          '..xT..',
          '..rr..',
          '..rr..',
          '..rr..',
          '..rr..',
          '..rr..',
          '..rr..',
          '..rr..',
          '..rr..',
          '..TT..'
        ]
      },
      scepter: {
        x: 43, y: 46, pivotX: 0.45, pivotY: 0.85,
        grid: [
          '..W...',
          'W.T.W.',
          'WTTTW.',
          '.TAT..',
          '..T...',
          '..r...',
          '..r...',
          '..r...',
          '..r...',
          '..r...',
          '..r...',
          '..r...',
          '..T...'
        ]
      },
      spear: {
        x: 43, y: 46, pivotX: 0.45, pivotY: 0.82,
        grid: [
          '..W...',
          '.WSM..',
          '.WSM..',
          'WSSMD.',
          '.TAA..',
          '..rr..',
          '..rr..',
          '..rr..',
          '..rr..',
          '..rr..',
          '..rr..',
          '..rr..',
          '..rr..',
          '..rr..',
          '..rr..',
          '..rr..',
          '..SS..'
        ]
      },
      hammer: {
        x: 43, y: 46, pivotX: 0.45, pivotY: 0.85,
        grid: [
          'OSSTTSO',
          'WSMTTMD',
          'WSMTTMD',
          'ODDTDD0'.replace('0', 'O'),
          '...r...',
          '...r...',
          '...r...',
          '...r...',
          '...r...',
          '...r...',
          '...r...',
          '...T...'
        ]
      },
      bow: {
        x: 43, y: 45, pivotX: 0.35, pivotY: 0.55,
        grid: [
          'TT....',
          '.rT...',
          '..rT..',
          '..Wr..',
          '..WrT.',
          '..WrT.',
          '..Wr..',
          '..rT..',
          '.rT...',
          'TT....'
        ]
      },
      dark_blade: {
        x: 43, y: 46, pivotX: 0.45, pivotY: 0.85,
        grid: [
          '...A..',
          '..AD..',
          '.AAD..',
          '.AMDO.',
          '.AMDO.',
          '.AMDO.',
          '.AMDO.',
          '.AMDO.',
          '.AMDO.',
          '.AMDO.',
          '.AMDO.',
          'xTAAtx',
          '.xTtx.',
          '..KK..',
          '..KK..',
          '..AA..'
        ]
      },
      dark_greatsword: {
        x: 43, y: 46, pivotX: 0.45, pivotY: 0.85,
        grid: [
          '...W..',
          '..WA..',
          '.WAAO.',
          '.WAMO.',
          'WAAAMO',
          '.WAMO.',
          '.WAMO.',
          '.WAMO.',
          '.WAMO.',
          '.WAMO.',
          '.WAMO.',
          '.WAMO.',
          'xTAAtx',
          'xTTTtx',
          '..KK..',
          '..KK..',
          '..TT..'
        ]
      }
    };
    const wpSpec = WEAPON_SPECS[weaponStyle] || WEAPON_SPECS.greatsword;
    if (wpSpec && !isDowned) {
      rig.layers.push({
        id: 'cq_weapon', name: 'CQ武器·' + weaponStyle, boneRole: 'weapon', parentId: 'torso', attachSocket: 'origin70', zIndex: 50,
        x: wpSpec.x, y: wpSpec.y, angle: 0, scaleX: 1, scaleY: 1,
        pivotX: wpSpec.pivotX, pivotY: wpSpec.pivotY,
        blendMode: 'normal', skipOutline: false, flipX: false, flipY: false, opacity: 1, visible: true, locked: false,
        grid: wpSpec.grid
      });
    }

    rig.layers.sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
    const fitted = Engine.autoFitRigStage(rig, { minW: 32, minH: 34, padX: 2, padTop: 2, padBottom: 1 });
    for (const L of fitted.layers) {
      L.x = Math.round(Number(L.x) || 0);
      L.y = Math.round(Number(L.y) || 0);
    }
    const norm = Engine.normalizeRig(fitted);
    // 记录躯干在规范化画布中的水平中心，供立牌槽位精准对中（大武器向外自然破框不偏心）
    const normTorso = norm.layers.find(L => L.id === 'torso');
    const torsoW = normTorso && Array.isArray(normTorso.grid) && normTorso.grid[0] ? normTorso.grid[0].length : 14;
    norm._torsoCenterX = normTorso ? ((Number(normTorso.x) || 0) + torsoW * 0.5) : ((norm.stageW || 32) * 0.5);
    return norm;
  }

  function drawProcCqRigOverlay(ctx, ox, oy, ov, pal, mainSafeRect) {
    const Engine = getCqEngine(), RigLib = getRigLib();
    if (!Engine || !RigLib || !ctx || !ov || !ov.unit) return false;
    if (!_cqAssetRenderer && typeof Engine.createRenderer === 'function') _cqAssetRenderer = Engine.createRenderer();
    if (!_cqAssetRenderer || typeof _cqAssetRenderer.renderToBuffer !== 'function') return false;

    const u = ov.unit;
    const dna = buildUnitProcDna(u, Boolean(ov.downed));
    const cacheKey = `${u.id || u.name}|${u.seed}|${ov.downed ? 1 : 0}|${dna.roleClass}|${dna.weaponStyle}|${dna.colorTheme}`;
    let cached = _procRigCache.get(cacheKey);
    if (!cached) {
      if (_procRigCache.size >= MAX_PROC_RIG_CACHE) {
        const firstKey = _procRigCache.keys().next().value;
        _procRigCache.delete(firstKey);
      }
      const baseRes = RigLib.resolveRigAndPalette(dna, pal, ov.tone, dna.colorTheme, {
        cqColorMode: 'cq_orig',
        seed: u.seed
      });
      if (baseRes && baseRes.rig) {
        const enhanced = enhanceCqHeroRig(baseRes.rig, dna, u, Engine, Boolean(ov.downed));
        cached = { rig: enhanced, paletteOverride: null };
      } else {
        cached = baseRes;
      }
      _procRigCache.set(cacheKey, cached);
    }
    if (!cached || !cached.rig) return false;

    const frameState = {
      tSec: ov.tSec || 0,
      breath: ov.breath || 0,
      strikeKick: ov.strikeKick || 0,
      animPreset: u.altitude === 'airborne' ? 'float' : 'theater'
    };
    const posedRig = typeof RigLib.sampleTheaterRigPose === 'function'
      ? RigLib.sampleTheaterRigPose(cached.rig, frameState, dna)
      : cached.rig;

    // 强化 CQ 武器前摇高举 + 挥砍大力前劈 & 披风猎猎飞扬
    if (posedRig && Array.isArray(posedRig.layers)) {
      const windP = ov.windP || 0;
      const kick = ov.strikeKick || 0;
      for (const L of posedRig.layers) {
        if (L.boneRole === 'weapon') {
          if (kick > 0.04) {
            L.angle = Math.round(K.lerp(-36, 56, K.easeOutExpo(kick)));
            L.x = Math.round((Number(L.x) || 0) + kick * 2);
          } else if (windP > 0.05) {
            L.angle = Math.round(-36 * K.easeOutCubic(windP));
            L.y = Math.round((Number(L.y) || 0) - windP * 1.5);
          } else {
            L.angle = Math.round(Math.sin((ov.tSec || 0) * 3.2 + (u.seed & 7)) * 4);
          }
        } else if (L.boneRole === 'cape') {
          L.angle = Math.round(Math.sin((ov.tSec || 0) * 4.6 + (u.seed & 7)) * 5 - kick * 12);
        }
      }
    }

    // 受击闪白利落 1 帧白闪（hitFlashStage === 1），第 2 帧回归清晰全彩小人避免糊成白/黄块
    let finalOverride = cached.paletteOverride || null;
    if (ov.hitFlash && (ov.hitFlashStage || 1) === 1) {
      const flashCol = pal.K3 || '#fff8eb';
      finalOverride = {};
      for (const k of Object.keys(posedRig.palette || {})) finalOverride[k] = flashCol;
    }

    const renderP = 2;
    const res = _cqAssetRenderer.renderToBuffer(posedRig, {
      pixelScale: renderP,
      paletteOverride: finalOverride,
      outlineMode: posedRig.outlineMode || 'cq02',
      outlineRatio: posedRig.outlineRatio || 0.22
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

    // 按躯干中心精准对齐立牌内槽，允许 CQ 大头饰/大武器自然向上/向前破框且严守 mainSafeRect
    const sx = ox + ov.slotX * 2, sy = oy + ov.slotY * 2;
    const cellPx = ov.isCompactStage ? 1.5 : 2;
    const logicalW = res.width / renderP;
    const logicalH = res.height / renderP;
    const drawW = Math.round(logicalW * cellPx);
    const drawH = Math.round(logicalH * cellPx);
    const torsoRelX = (typeof cached.rig._torsoCenterX === 'number') ? (cached.rig._torsoCenterX / Math.max(1, logicalW)) : 0.5;
    const anchorX = sx + Math.round((ov.slotInnerW || 18) * 1.0);
    const anchorY = sy + Math.round((ov.slotInnerH || 18) * 2.0) + 1;
    const effRelX = ov.isFoe ? (1 - torsoRelX) : torsoRelX;
    let dx = Math.round(anchorX - drawW * effRelX);
    let dy = Math.round(anchorY - drawH + (ov.downed ? 6 : 1));
    if (mainSafeRect) {
      dx = K.clamp(dx, mainSafeRect.x0, Math.max(mainSafeRect.x0, mainSafeRect.x1 - drawW));
      dy = K.clamp(dy, mainSafeRect.y0, Math.max(mainSafeRect.y0, mainSafeRect.y1 - drawH));
    }
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (ov.isFoe) {
      ctx.translate(Math.round(dx + drawW * 0.5), Math.round(dy + drawH * 0.5));
      ctx.scale(-1, 1);
      ctx.drawImage(_cqScratchCv, 0, 0, res.width, res.height, Math.round(-drawW * 0.5), Math.round(-drawH * 0.5), drawW, drawH);
    } else {
      ctx.drawImage(_cqScratchCv, 0, 0, res.width, res.height, dx, dy, drawW, drawH);
    }
    ctx.restore();
    return true;
  }

  // Tier 3：全彩 CQ 风格非人形怪物 / 无 02 引擎兜底像素小人（4阶色相偏移、高辨识怪兽细节、零纯黑死描边）
  function drawHd2dFallbackUnit(vCtx, unit, ox, oy, flipX, pal, tone, opts = {}) {
    const g = K.acquireGrid(20, 20);
    const put = (x, y, v) => { const ix = Math.round(x), iy = Math.round(y); if (ix >= 1 && ix <= 18 && iy >= 1 && iy <= 18) g[iy * 20 + ix] = v; };
    const fill = (x, y, w, h, v) => { for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) put(x + dx, y + dy, v); };
    const arch = unit.archetype || 'human';
    const b = opts.breath ? 1 : 0;
    const isFoe = unit.side === 'foe';
    const rimCol = (pal.hd2d && pal.hd2d.outline) || pal.K0;
    const flashCol = pal.K3 || '#fff8eb';
    const onlyFirstFlash = Boolean(opts.hitFlash) && (opts.hitFlashStage || 1) === 1;
    const skinHi = '#ffe8cf', skinMid = '#f4cca8', skinShd = '#cc8a78';
    const hairHi = isFoe ? '#ff7a8a' : (unit.isHero ? '#ffe38a' : '#85c4e0');
    const hairMid = isFoe ? '#b8324a' : (unit.isHero ? '#d49030' : '#4a7da3');
    const hairDark = isFoe ? '#4d1a2e' : (unit.isHero ? '#6e421e' : '#294366');
    const lut = [
      null,
      pal.K3,                                   // 1: 极亮暖白高光
      tone.hi || pal.GOLD.hi,                   // 2: 主色高光
      tone.mid || pal.GOLD.mid,                 // 3: 主色中调
      tone.dark || pal.GOLD.dark,               // 4: 主色暗影
      tone.rim || rimCol,                       // 5: 色相深收边
      skinHi, skinMid, skinShd,                 // 6,7,8: 亮肤/固有肤/暖腮影
      hairHi, hairMid, hairDark,                // 9,10,11: 发色/装甲3阶
      '#4a2c3a',                                // 12: 瞳孔暖深棕
      '#ff8e9e'                                 // 13: 柔和暖粉腮红
    ];
    if (arch === 'slime') {
      // 果冻史莱姆（晶莹反光泡泡 + 小王冠水滴）
      fill(3, 13 + b, 14, 5 - b, 4); fill(4, 9 + b, 12, 8 - b, 3); fill(5, 7 + b, 10, 5, 2);
      fill(7, 5 + b, 6, 3, 2); fill(6, 7 + b, 3, 2, 1); put(9, 7 + b, 1); put(13, 10 + b, 1);
      fill(8, 12 + b, 1, 2, 12); fill(13, 12 + b, 1, 2, 12);
      put(8, 12 + b, 1); put(13, 12 + b, 1);
      put(7, 14 + b, 13); put(14, 14 + b, 13);
    } else if (arch === 'spirit') {
      // 幽灵巫师（尖兜帽 + 发光邪眼 + 飘浮鬼火）
      const fl = opts.breath ? -1 : 0;
      fill(7, 2 + fl, 6, 3, 2); fill(5, 4 + fl, 10, 8, 3); fill(4, 11 + fl, 12, 4, 4);
      fill(5, 14, 2, 4, 3); fill(9, 14, 2, 5, 2); fill(13, 14, 2, 4, 3);
      fill(7, 6 + fl, 7, 4, 5); fill(9, 7 + fl, 1, 2, 9); fill(12, 7 + fl, 1, 2, 9);
      put(9, 7 + fl, 1); put(12, 7 + fl, 1);
      put(3, 7 - fl, 2); put(16, 9 + fl, 1);
    } else if (arch === 'beast') {
      // 3/4 朝右幽影魔狼（尖耳 + 竖立背鬃 + 发光红瞳 + 利爪）
      fill(3, 10 + b, 11, 6, 4); fill(4, 8 + b, 10, 5, 3); fill(5, 8 + b, 6, 2, 2);
      // 颈部尖刺鬃毛
      put(7, 6 + b, 2); put(9, 7 + b, 2);
      fill(11, 5 + b, 6, 7, 3); fill(12, 5 + b, 4, 3, 2);
      put(11, 3 + b, 2); put(12, 4 + b, 3); put(15, 4 + b, 4);
      fill(15, 9 + b, 3, 2, 1); put(16, 11 + b, 1);
      fill(13, 7 + b, 2, 1, 9); put(14, 7 + b, 1);
      fill(5, 15, 2, 3, 4); fill(11, 15, 2, 3, 3); fill(2, 8 + b, 3, 3, 2);
    } else if (arch === 'mech') {
      // 符文魔像/铁甲构装（厚重铆钉肩甲 + 发光符文核心）
      fill(5, 3 + b, 10, 7, 10); fill(6, 3 + b, 8, 2, 9); fill(5, 8 + b, 10, 2, 11);
      fill(7, 5 + b, 7, 3, 5); fill(9, 6 + b, 4, 1, 2); put(12, 6 + b, 1);
      // 宽大肩甲
      fill(2, 9 + b, 4, 5, 10); fill(2, 9 + b, 3, 2, 9);
      fill(14, 9 + b, 4, 5, 10); fill(15, 9 + b, 3, 2, 9);
      fill(5, 10 + b, 10, 7, 4); fill(6, 10 + b, 8, 6, 3);
      fill(8, 11 + b, 4, 4, 2); fill(9, 12 + b, 2, 2, 1);
      fill(5, 17, 3, 2, 11); fill(12, 17, 3, 2, 11);
    } else {
      // 3/4 朝右二头身 CQ 人形小人兜底（无 02 引擎时依然精致全彩带头冠/披风）
      fill(2, 11 + b, 4, 6, 4); fill(3, 10 + b, 3, 5, 3);
      fill(4, 2 + b, 11, 6, 10); fill(3, 4 + b, 4, 7, 11); fill(5, 2 + b, 7, 2, 9); put(7, 3 + b, 1);
      fill(6, 6 + b, 9, 6, 7); fill(7, 6 + b, 7, 2, 6); fill(6, 11 + b, 8, 1, 8);
      fill(6, 5 + b, 9, 2, 10); fill(7, 5 + b, 4, 1, 9); put(14, 6 + b, 11);
      fill(9, 8 + b, 1, 2, 12); fill(13, 8 + b, 1, 2, 12);
      put(9, 8 + b, 1); put(13, 8 + b, 1);
      put(8, 10 + b, 13); put(14, 10 + b, 13);
      put(11, 10 + b, 8);
      fill(5, 12 + b, 10, 5, 3); fill(6, 12 + b, 6, 2, 2); fill(9, 12 + b, 2, 5, 1);
      fill(6, 17, 3, 2, 11); fill(11, 17, 3, 2, 11);
    }
    const renderPal = { ...pal, K0: rimCol, K3: flashCol };
    K.renderGridRLE(vCtx, g, 20, 20, ox, oy, flipX, lut, renderPal, {
      ditherLv: opts.ditherLv ?? 16,
      hitFlash: onlyFirstFlash,
      outline: true
    });
  }

  // Layer 6：八方旅人电影感径向暗角聚光（彻底去除上下黑边，冷靛紫柔和压边、中心完全通透不糊脸）
  function drawHd2dImpactSpotlight(ctx, w, h, focusX, focusY, strength, accentHex, pal) {
    if (!ctx || strength <= 0.01) return;
    const rInner = Math.max(28, Math.min(w, h) * 0.24);
    const rOuter = Math.max(w, h) * 0.78;
    ctx.save();
    const grad = ctx.createRadialGradient(focusX, focusY, rInner, focusX, focusY, rOuter);
    grad.addColorStop(0, 'rgba(18,16,36,0)');
    grad.addColorStop(0.56, `rgba(18,16,36,${(strength * 0.44).toFixed(3)})`);
    grad.addColorStop(1, `rgba(18,16,36,${Math.min(0.68, strength * 1.12).toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Layer 5/6：全彩晶化破屏 + 斜向裂空斩痕（彻底取代上下黑边，继承原版破屏爆发张力且零灰底污脏）
  function drawHd2dShatterSlash(fxCtx, vw, vh, epicX, epicY, ep, isExecute, isBreak, snapDir, beatSeed, pal, eTone, moveScale) {
    const rimCol = (pal.hd2d && pal.hd2d.outline) || pal.K0;
    const coreCol = eTone.core || pal.K3 || '#fff8eb';
    const hiCol = eTone.hi || pal.GOLD.hi;
    const midCol = eTone.mid || pal.GOLD.mid;
    const rng = K.makeRng((beatSeed ^ 0x9e3779b9) >>> 0);
    const fade = ep > 0.62 ? K.clamp(1 - (ep - 0.62) / 0.38, 0, 1) : 1;
    if (fade <= 0.06) return;

    // 1) 轻透棱镜高光晶面（极低透明度冷白/暖金折射三角，绝不糊前景）
    const grow = K.easeOutExpo(K.clamp(ep / 0.22, 0, 1));
    const rayCount = isExecute ? 10 : (isBreak ? 8 : 6);
    const rays = [];
    for (let i = 0; i < rayCount; i++) {
      const baseAng = (i / rayCount) * Math.PI * 2 + (rng() - 0.5) * 0.28;
      const dist = (isExecute ? 54 : (isBreak ? 42 : 30)) * (0.72 + rng() * 0.55) * moveScale * grow;
      const ex = K.clamp(Math.round(epicX + Math.cos(baseAng) * dist), 1, vw - 2);
      const ey = K.clamp(Math.round(epicY + Math.sin(baseAng) * dist * 0.68), 1, vh - 2);
      rays.push({ ang: baseAng, ex, ey, len: dist });
    }
    fxCtx.save();
    for (let i = 0; i < rayCount; i += 2) {
      const a = rays[i], b = rays[(i + 1) % rayCount];
      fxCtx.fillStyle = (i % 4 === 0) ? coreCol : hiCol;
      fxCtx.globalAlpha = (isExecute ? 0.16 : 0.12) * fade;
      fxCtx.beginPath();
      fxCtx.moveTo(epicX, epicY);
      fxCtx.lineTo(a.ex, a.ey);
      fxCtx.lineTo(b.ex, b.ey);
      fxCtx.closePath();
      fxCtx.fill();
    }
    fxCtx.restore();

    // 2) 放射状锯齿全彩晶裂纹（暗彩极细 anchor + 属性高光 + 冷白利芯）
    for (let i = 0; i < rayCount; i++) {
      const r = rays[i];
      const segs = isExecute ? 4 : 3;
      const jit = isExecute ? 3 : 2;
      K.drawJaggedLine(fxCtx, epicX, epicY, r.ex, r.ey, segs, jit, (beatSeed + i * 97) >>> 0, rimCol, 2);
      K.drawJaggedLine(fxCtx, epicX, epicY, r.ex, r.ey, segs, jit, (beatSeed + i * 97) >>> 0, ep < 0.34 ? coreCol : hiCol, 1);
      // 末梢晶刺分支
      if (isExecute && i % 2 === 0 && fade > 0.35) {
        const mx = Math.round(K.lerp(epicX, r.ex, 0.58)), my = Math.round(K.lerp(epicY, r.ey, 0.58));
        const bAng = r.ang + (i % 4 === 0 ? 0.55 : -0.55);
        const bx = K.clamp(Math.round(mx + Math.cos(bAng) * 11 * moveScale), 1, vw - 2);
        const by = K.clamp(Math.round(my + Math.sin(bAng) * 8 * moveScale), 1, vh - 2);
        K.drawPxLine(fxCtx, mx, my, bx, by, hiCol, 1);
      }
    }

    // 3) 斩杀（Execute / KO）独享：贯穿舞台的斜向高反差「裂空终结斩痕」（破盾大暴击为锋锐细刃，真斩杀 KO 拉满宽幅裂屏！）
    if (isExecute) {
      const slashAng = snapDir > 0 ? -0.34 : 0.34;
      const halfSpan = Math.round(Math.max(vw * 0.56, 78) * K.easeOutExpo(K.clamp(ep / 0.18, 0, 1)));
      const sx0 = Math.round(epicX - Math.cos(slashAng) * halfSpan);
      const sy0 = Math.round(epicY - Math.sin(slashAng) * halfSpan);
      const sx1 = Math.round(epicX + Math.cos(slashAng) * halfSpan);
      const sy1 = Math.round(epicY + Math.sin(slashAng) * halfSpan);
      const isFullKo = isExecute === 2;
      const bandW = isFullKo
        ? (ep < 0.22 ? 5 : (ep < 0.48 ? 3 : 1))
        : (ep < 0.20 ? 3 : (ep < 0.42 ? 2 : 1));
      K.drawCenteredPxLine(fxCtx, sx0, sy0, sx1, sy1, rimCol, bandW + 2);
      K.drawCenteredPxLine(fxCtx, sx0, sy0, sx1, sy1, midCol, bandW);
      if (bandW >= 3) K.drawCenteredPxLine(fxCtx, sx0, sy0, sx1, sy1, hiCol, Math.max(1, bandW - 1));
      K.drawPxLine(fxCtx, sx0, sy0, sx1, sy1, coreCol, 1);
      // 斩痕沿线迸发十字星芒与错位电火
      if (ep < 0.55) {
        for (let k = -2; k <= 2; k++) {
          const t = 0.5 + k * 0.17;
          const kx = Math.round(K.lerp(sx0, sx1, t));
          const ky = Math.round(K.lerp(sy0, sy1, t));
          if (kx > 2 && kx < vw - 3 && ky > 2 && ky < vh - 3) {
            K.drawPixelSpark(fxCtx, kx, ky, k === 0 ? 5 : 2, coreCol, rimCol);
          }
        }
      }
    }

    // 4) 高速飞溅棱晶碎片 + 细锐晶针
    const sprayP = K.easeOutExpo(K.clamp(ep / 0.72, 0, 1));
    const spCount = isExecute ? 18 : (isBreak ? 14 : 10);
    for (let s = 0; s < spCount; s++) {
      const ang = (snapDir > 0 ? 0 : Math.PI) + (rng() - 0.5) * 1.95;
      const spd = ((isExecute ? 30 : 22) + rng() * 50) * moveScale;
      const px = Math.round(epicX + Math.cos(ang) * spd * sprayP);
      const py = Math.round(epicY + Math.sin(ang) * spd * 0.62 * sprayP + ep * ep * 12 * moveScale);
      if (px < 2 || px > vw - 3 || py < 2 || py > vh - 3) continue;
      if (s % 3 === 0) {
        const len = isExecute ? 4 : 3;
        const tx = K.clamp(Math.round(px + Math.cos(ang) * len), 1, vw - 2);
        const ty = K.clamp(Math.round(py + Math.sin(ang) * len), 1, vh - 2);
        K.drawPxLine(fxCtx, px, py + 1, tx, ty + 1, rimCol, 1);
        K.drawPxLine(fxCtx, px, py, tx, ty, s % 2 === 0 ? coreCol : hiCol, 1);
      } else {
        K.drawSolidDiamond(fxCtx, px, py, (isExecute && s % 4 === 1) ? 2 : 1, pal, s % 2 === 0 ? coreCol : hiCol, midCol);
      }
    }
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
    standard:      { key: 'standard',      windEnd: 0.38, hitCut: 0.40, actDur: 0.42, label: '标准' },
    heavy_charge:  { key: 'heavy_charge',  windEnd: 0.56, hitCut: 0.58, actDur: 0.34, label: '蓄力' },
    delayed_burst: { key: 'delayed_burst', windEnd: 0.30, hitCut: 0.52, actDur: 0.38, label: '延迟' }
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
    const resolveEmphasisFlash = () => ({ invMs: 0, invKind: 'none' });
    evs.forEach((b, i) => {
      if (b.isSelf || b.isAssist || b.isDotTick) return;
      const hc = b.recipe.cadence.hitCut;
      if (b.isMultiHit && b.outcome !== 'miss' && b.outcome !== 'fumble' && !b.fullAbsorb) {
        const marks = [hc - 0.10, hc + 0.06, hc + 0.22].map(v => K.clamp(v, 0.16, 0.78));
        const fl = resolveEmphasisFlash(b);
        marks.forEach((m, k) => {
          const isLast = k === marks.length - 1;
          list.push({
            ...baseMeta, id: `mh_${i}_${k}`, atMs: i * bMs + Math.round(bMs * m),
            stopMs: isLast ? Math.max(85, b.intensity.stopMs) : 20,
            invMs: isLast ? fl.invMs : 0, invKind: fl.invKind,
            evType: isLast && b.outcome === 'crit' ? 'crit' : 'strike', beat: b
          });
        });
        return;
      }
      const atMs = i * bMs + Math.round(bMs * hc);
      if (b.outcome === 'miss') { list.push({ ...baseMeta, id: `def_${i}`, atMs, stopMs: b.missKind === 'deflect' ? 22 : 0, invMs: 0, invKind: 'invert', evType: 'miss', beat: b }); return; }
      if (b.outcome === 'fumble') { list.push({ ...baseMeta, id: `fmb_${i}`, atMs, stopMs: 65, invMs: 0, invKind: 'none', evType: 'fumble', beat: b }); return; }
      if (b.fullAbsorb) { list.push({ ...baseMeta, id: `abs_${i}`, atMs, stopMs: 32, invMs: 0, invKind: 'invert', evType: 'strike', beat: b }); return; }
      const fl = resolveEmphasisFlash(b);
      let stopMs = b.intensity.stopMs;
      if (b.killed || b.intensityTier >= 3) stopMs = Math.max(135, stopMs);
      else if (b.shieldBroken || b.vehicleBroken || b.outcome === 'crit') stopMs = Math.max(105, stopMs);
      else if (b.trueDmg) stopMs = Math.max(72, stopMs);
      list.push({ ...baseMeta, id: `hit_${i}`, atMs, stopMs, invMs: fl.invMs, invKind: fl.invKind, evType: b.outcome === 'crit' ? 'crit' : 'strike', beat: b });
    });
    return list;
  }

  function resolveStandeeMat(unit, pal) {
    const st = (pal && pal.hd2d && pal.hd2d.standee) || (K.PALETTES && K.PALETTES.octopath_hd2d && K.PALETTES.octopath_hd2d.hd2d.standee);
    if (!st) return null;
    if (unit.side === 'foe') return st.foeObsidian;
    if (unit.isHero || unit.toneKey === 'GOLD') return st.heroWood;
    return st.allySilver;
  }

  function drawHeavyCarvedToken(vCtx, unit, cx, groundY, curHp, curShield, curVehicle, pal, opts) {
    const narrow = Boolean(opts && opts.compact);
    const isHd = isHd2dPal(pal, opts && opts.paletteId);
    const sm = isHd ? resolveStandeeMat(unit, pal) : null;
    const isColossal = !unit.isSwarm && unit.sizeClass === 'colossal';
    const isCompact = !unit.isSwarm && unit.sizeClass === 'compact';
    const tw = isHd
      ? (narrow ? (isColossal ? 28 : (isCompact ? 22 : 24)) : (isColossal ? 32 : (isCompact ? 24 : 26)))
      : (narrow ? (isColossal ? 30 : (isCompact ? 24 : 26)) : (isColossal ? 36 : (isCompact ? 26 : 30)));
    const th = isHd
      ? (narrow ? (isColossal ? 38 : (isCompact ? 32 : 34)) : (isColossal ? 42 : (isCompact ? 33 : 36)))
      : (narrow ? (isColossal ? 40 : (isCompact ? 34 : 36)) : (isColossal ? 46 : (isCompact ? 34 : 40)));
    const baseThick = isHd
      ? (narrow ? (isColossal ? 3 : 2) : (isColossal ? 4 : 3))
      : (narrow ? (isColossal ? 4 : 3) : (isColossal ? 5 : 4));
    const sideThick = isHd
      ? (isColossal ? 3 : 2)
      : (narrow ? 2 : (isColossal ? 4 : 3));
    const hitFlash = Boolean(opts.hitFlash), isActive = Boolean(opts.isActive);
    const hitFlashStage = opts.hitFlashStage || (hitFlash ? 1 : 0);
    const hitFlashTint = opts.hitFlashTint || pal.K3;
    const isDowned = Boolean(opts.isDowned) || (curHp <= 0 && unit.zeroHpBehavior === 'downed');
    let ditherLv = typeof opts.ditherLv === 'number' ? opts.ditherLv : 16;
    if (curHp <= 0 && ditherLv >= 16) ditherLv = isDowned ? 9 : 13;
    if (ditherLv <= 0) return;
    const airOffset = (unit.altitude === 'airborne' && curHp > 0 && !isDowned) ? (-9 + Math.round(Math.sin((opts.tSec || 0) * 4.5 + (unit.seed & 7)) * 2)) : 0;
    const liftY = Math.round((opts.liftY || 0) + airOffset), breath = Math.round(opts.breath || 0);
    const tone = K.getTone(pal, unit.toneKey), hpPct = K.clamp(curHp / Math.max(1, unit.maxHp), 0, 1), f = unit.frame, isFoe = unit.side === 'foe';
    const rimCol = isHd && sm ? sm.rim : pal.K0;
    const shdCol = isHd && pal.hd2d ? pal.hd2d.shadowCool : pal.K0;

    // 地面接触投影（全彩 HD-2D 采用双层柔和冷紫接触影，把立牌稳稳“钉”在地上）
    const shrink = Math.min(8, Math.abs(liftY));
    const sx = Math.round(cx - tw / 2 - (isFoe ? 1 : sideThick + 1) + shrink * 0.5), sw = Math.max(10, tw + sideThick + 2 - shrink);
    if (ditherLv >= 8) {
      if (isHd) {
        const outerLv = liftY < -4 ? 4 : 7;
        const innerLv = liftY < -4 ? 7 : 13;
        K.fillBayer(vCtx, sx - 2, Math.round(groundY) - 2, sw + 4, 5, outerLv, shdCol);
        K.fillBayer(vCtx, sx + 1, Math.round(groundY) - 1, Math.max(6, sw - 2), 3, innerLv, rimCol);
      } else {
        K.fillBayer(vCtx, sx, Math.round(groundY) - 1, sw, 4, liftY < -4 ? 5 : 12, pal.K0);
      }
    }

    const x = Math.round(cx - tw / 2), y = Math.round(groundY - th - baseThick + liftY + (isDowned ? 3 : 0));
    const slotW = isHd ? Math.max(18, tw - 4) : 22;
    const slotH = isHd ? (narrow ? 20 : 21) : 22;
    const slotX = Math.round(cx - slotW / 2), slotY = y + (narrow ? (isColossal ? 3 : 2) : (isColossal ? 4 : 3));

    const drawUnitInsideSlot = (tx, ty, downedFlag) => {
      const _bk = lookupSpriteBankEntry(unit.name, opts.scopeId);
      if (_bk && Array.isArray(opts.bankOverlays)) {
        opts.bankOverlays.push({
          entry: _bk, slotX: tx, slotY: ty, isFoe, hitFlash: hitFlash && hitFlashStage === 1, hitFlashTint,
          downed: downedFlag, breath: downedFlag ? 0 : breath, isActive,
          strikeKick: downedFlag ? 0 : (opts.strikeKick || 0), tone, isHd
        });
        return;
      }
      if (isHd) {
        // Tier 2：默认人形优先软接入 02 引擎（CQPixelEngine + MVU_CHARACTER_RIG_LIB + CQ 职业头饰/武器增强）
        if (isHumanoidArchetype(unit.archetype) && Array.isArray(opts.procOverlays) && getCqEngine() && getRigLib()) {
          opts.procOverlays.push({
            unit, slotX: tx, slotY: ty, slotInnerW: slotW - 2, slotInnerH: slotH - 2,
            isFoe, hitFlash, hitFlashStage, hitFlashTint,
            downed: downedFlag, breath: downedFlag ? 0 : breath, isActive,
            strikeKick: downedFlag ? 0 : (opts.strikeKick || 0),
            windP: downedFlag ? 0 : (opts.windP || 0),
            tone, toneKey: unit.toneKey, tSec: opts.tSec || 0,
            isCompactStage: narrow
          });
          return;
        }
        // Tier 3：非人形怪物或无 02 引擎时，由 01 内置全彩 CQ 像素渲染器兜底
        const fbX = Math.round(slotX + (slotW - 20) * 0.5);
        const fbY = Math.round(slotY + (slotH - 20) * 0.5 + (unit.archetype === 'slime' ? 0 : (downedFlag ? 4 : breath)));
        drawHd2dFallbackUnit(vCtx, unit, fbX, fbY, isFoe, pal, tone, {
          ditherLv: downedFlag ? 7 : 16, hitFlash, hitFlashStage, hitFlashTint, breath: downedFlag ? 0 : breath
        });
        return;
      }
      K.drawPortrait20(vCtx, unit.portrait, tx, ty, isFoe, pal, tone, {
        ditherLv: downedFlag ? 5 : 16, hitFlash, glintPulse: downedFlag ? false : opts.glintPulse, breath: downedFlag ? 0 : breath
      }, unit.archetype);
    };

    if (ditherLv < 16) {
      if (isDowned) {
        // 清晰断裂倒伏立牌：明显错位裂开 + 缺角碎石 + 暗化残像 + DOWN 铭牌
        const shiftX = narrow ? (isFoe ? 2 : -2) : (isFoe ? 4 : -4);
        const baseBot = Math.round(groundY);
        const splitY = y + Math.round(th * 0.54);
        const bodyDark = isHd && sm ? sm.side : pal.K1;
        const bodyHi = isHd && sm ? sm.sideHi : pal.K2;
        const lowH = Math.max(8, baseBot - splitY);
        vCtx.fillStyle = rimCol; vCtx.fillRect(x - 1, splitY, tw + 2, lowH + 1);
        vCtx.fillStyle = bodyDark; vCtx.fillRect(x, splitY + 1, tw, lowH - 1);
        K.fillHatch(vCtx, x + 1, splitY + 2, tw - 2, Math.max(2, lowH - 3), 3, rimCol, isFoe);
        vCtx.fillStyle = bodyHi; vCtx.fillRect(x + 1, splitY + 1, tw - 2, 1);
        const ux = x + shiftX, uy = y + 6, upH = Math.max(10, (splitY - 3) - uy);
        vCtx.fillStyle = rimCol; vCtx.fillRect(ux - 1, uy - 1, tw + 2, upH + 2);
        vCtx.fillStyle = bodyDark; vCtx.fillRect(ux, uy, tw, upH);
        K.fillHatch(vCtx, ux + 1, uy + 1, tw - 2, Math.max(2, upH - 2), 3, rimCol, !isFoe);
        vCtx.fillStyle = rimCol; vCtx.fillRect(ux, uy, 4, 3); vCtx.fillRect(ux + tw - 3, uy, 3, 2);
        vCtx.fillStyle = bodyHi; vCtx.fillRect(ux + 4, uy, tw - 7, 1);
        drawUnitInsideSlot(slotX + 1 + shiftX, slotY + 5, true);
        K.drawJaggedLine(vCtx, ux - 1, splitY - 2, ux + tw, splitY - 5, 5, 2, unit.seed ^ 0xdead, rimCol, 3);
        K.drawJaggedLine(vCtx, ux, splitY - 3, ux + tw - 1, splitY - 6, 5, 2, unit.seed ^ 0xdead, pal.RED.mid, 1);
        for (const [ox, oy] of [[-12, -2], [11, -1], [-5, 0], [8, -2]]) {
          vCtx.fillStyle = rimCol; vCtx.fillRect(Math.round(cx) + ox - 1, baseBot + oy - 1, 4, 3);
          vCtx.fillStyle = bodyHi; vCtx.fillRect(Math.round(cx) + ox, baseBot + oy, 2, 1);
        }
        const tagW = 24, tagX = Math.round(cx - tagW / 2), tagY = baseBot - 9;
        vCtx.fillStyle = rimCol; vCtx.fillRect(tagX - 1, tagY - 1, tagW + 2, 9);
        vCtx.fillStyle = pal.RED.dark; vCtx.fillRect(tagX, tagY, tagW, 7);
        vCtx.fillStyle = pal.RED.mid; vCtx.fillRect(tagX, tagY, tagW, 1); vCtx.fillRect(tagX, tagY + 6, tagW, 1);
        K.drawPixelText(vCtx, 'DOWN', cx, tagY + 3.5, pal.K3, pal.RED.hi, rimCol, 1, 'center');
        return;
      }
      // 非智慧造物/怪物击破：自上而下崩解碎石 + 飘散像素灰烬
      const frac = ditherLv / 16;
      const remH = Math.max(2, Math.round((th + baseThick) * frac));
      const topCut = (y + th + baseThick) - remH;
      K.fillBayer(vCtx, x, topCut, tw, remH, ditherLv, isHd && sm ? sm.side : pal.K1);
      K.fillBayer(vCtx, x + 1, topCut, tw - 2, Math.min(3, remH), Math.min(14, ditherLv + 3), isHd && sm ? sm.frameMid : pal.K2);
      const rng = K.makeRng((unit.seed ^ 0x4f1a) >>> 0);
      for (let c = 0; c < 8; c++) {
        const rise = (1 - frac) * (10 + rng() * 14);
        const px = Math.round(x + 2 + rng() * (tw - 4) + (rng() - 0.5) * (1 - frac) * 14);
        const py = Math.round(topCut - rise + (c % 2 === 0 ? 4 : -2));
        vCtx.fillStyle = rimCol; vCtx.fillRect(px - 1, py - 1, 3, 3);
        vCtx.fillStyle = c % 3 === 0 ? tone.hi : (isHd && sm ? sm.frameHi : pal.K2); vCtx.fillRect(px, py, c % 2 === 0 ? 2 : 1, 1);
      }
      return;
    }

    if (unit.isSwarm && curHp > 0) {
      const liveCount = Math.max(1, Math.ceil(hpPct * Math.max(3, unit.countMax)));
      const stackLayers = liveCount >= 4 ? 3 : (liveCount === 3 ? 2 : (liveCount === 2 ? 1 : 0));
      const sDir = isFoe ? 1 : -1, isOrdered = unit.stackStyle === 'ordered', isCollapsed = unit.swarmState === 'collapsed' || hpPct <= 0.35;
      const spreadX = narrow ? (isCollapsed ? 3 : 2) : (isCollapsed ? 5 : (isOrdered ? 3 : 4)), spreadY = isOrdered ? 2 : 1;

      if (opts.casualtyAnimP > 0 && opts.casualtyAnimP < 1 && (opts.casualtyCount || 0) > 0) {
        const cp = opts.casualtyAnimP, dropX = Math.round(x + sDir * ((stackLayers + 1) * spreadX + 3 + cp * 10)), dropY = Math.round(y - 2 + cp * cp * 14);
        const dLv = Math.max(1, Math.round((1 - cp) * 14));
        K.fillBayer(vCtx, dropX, dropY, tw - 2, th - 2, dLv, isHd && sm ? sm.side : pal.K1);
        K.fillBayer(vCtx, dropX + 1, dropY + 1, tw - 4, 2, dLv, tone.mid);
      }
      if (!hitFlash) {
        for (let l = stackLayers; l >= 1; l--) {
          const jx = isOrdered ? 0 : (((unit.seed + l * 17) % 3) - 1), jy = isOrdered ? 0 : (l % 2 === 0 ? 2 : -1);
          const ox = x + sDir * (l * spreadX + 1) + jx, oy = y - l * spreadY + jy + (isCollapsed && l >= 2 ? 2 : 0);
          vCtx.fillStyle = rimCol; vCtx.fillRect(ox - 1, oy - 1, tw + 2, th + 2);
          vCtx.fillStyle = isHd && sm ? sm.side : pal.K1; vCtx.fillRect(ox, oy, tw, th);
          K.fillHatch(vCtx, ox + 1, oy + 1, tw - 2, th - 2, 3, rimCol, isFoe);
          vCtx.fillStyle = isOrdered ? (isFoe ? tone.mid : tone.hi) : (isHd && sm ? sm.frameMid : pal.K2);
          vCtx.fillRect(ox, oy, tw, 1); vCtx.fillRect(isFoe ? (ox + tw - 1) : ox, oy, 1, th);
        }
        if (isOrdered && !isCollapsed) {
          const fx = isFoe ? (x + tw + 1) : (x - 4), fy = y - 8;
          vCtx.fillStyle = rimCol; vCtx.fillRect(fx, fy, 2, 10); vCtx.fillStyle = pal.K3; vCtx.fillRect(fx, fy + 1, 1, 8);
          vCtx.fillStyle = tone.mid; vCtx.fillRect(isFoe ? fx - 5 : fx + 2, fy + 1, 5, 4);
        }
      }
    }

    // 实体雕花立牌侧面厚度与底部底座
    const monoSolidFlash = hitFlash && !(isHd && sm);
    const sideX = isFoe ? (x + tw) : (x - sideThick);
    vCtx.fillStyle = rimCol; vCtx.fillRect(Math.min(x, sideX) - 1, y - 1, tw + sideThick + 2, th + baseThick + 2);
    if (!monoSolidFlash) {
      vCtx.fillStyle = isHd && sm ? sm.side : pal.K1; vCtx.fillRect(sideX, y + 1, sideThick, th + baseThick - 1);
      if (isHd && sm) {
        vCtx.fillStyle = hitFlash ? hitFlashTint : sm.frameDark; vCtx.fillRect(sideX + (isFoe ? 0 : sideThick - 1), y + 2, 1, th + baseThick - 2);
      } else {
        K.fillHatch(vCtx, sideX, y + 2, sideThick, th + baseThick - 2, 2, pal.K0, !isFoe);
      }
      vCtx.fillStyle = hitFlash ? hitFlashTint : (isHd && sm ? sm.sideHi : pal.K2); vCtx.fillRect(sideX, y + 1, sideThick, 1);
    }
    const baseY = y + th;
    vCtx.fillStyle = monoSolidFlash ? hitFlashTint : (isHd && sm ? sm.base : pal.K1); vCtx.fillRect(x, baseY, tw, baseThick);
    if (!monoSolidFlash) {
      vCtx.fillStyle = hitFlash ? hitFlashTint : (isHd && sm ? sm.baseHi : pal.K2); vCtx.fillRect(x, baseY, tw, 1);
      for (let bx = 0; bx < tw; bx++) {
        vCtx.fillStyle = (bx % 3 === 0) ? rimCol : (isHd && sm ? sm.sideHi : pal.K2);
        vCtx.fillRect(x + bx, baseY + 1, 1, Math.max(1, baseThick - 2));
      }
    }

    // 立牌主面板与受光工艺边框（全彩：胡桃木暖铜 / 象牙秘银 / 暗曜古铁红纹；黑白：原木刻）
    const hiEdge = hitFlash ? hitFlashTint : (isHd && sm ? (isActive ? tone.hi : sm.frameHi) : (isActive ? tone.hi : pal.K3));
    const midEdge = hitFlash ? hitFlashTint : (isHd && sm ? (isActive ? tone.mid : sm.frameMid) : (isActive ? tone.mid : pal.K2));
    const faceFill = monoSolidFlash ? hitFlashTint : (isHd && sm ? sm.frameDark : pal.K1);
    vCtx.fillStyle = faceFill; vCtx.fillRect(x, y, tw, th);
    if (!monoSolidFlash) {
      if (isHd && sm) {
        // 细腻工艺木/石底纹（非生硬黑白网点）
        vCtx.fillStyle = sm.side; vCtx.fillRect(x + 1, y + 2, tw - 2, th - 3);
        K.fillBayer(vCtx, x + 2, y + 2, tw - 4, Math.round(th * 0.45), 4, hitFlash ? hitFlashTint : sm.sideHi);
      } else {
        K.fillHatch(vCtx, x + 1, y + 1, tw - 2, th - 2, 4, pal.K0, isFoe);
      }
      if (f.chamfer === 1) {
        vCtx.fillStyle = rimCol; vCtx.fillRect(x, y, 2, 2); vCtx.fillRect(x + tw - 2, y, 2, 2);
        vCtx.fillStyle = hiEdge; vCtx.fillRect(x + 2, y, tw - 4, 1); vCtx.fillRect(x, y + 2, 1, th - 2);
        vCtx.fillStyle = midEdge; vCtx.fillRect(x + 2, y + 1, tw - 4, 1); vCtx.fillRect(x + tw - 1, y + 2, 1, th - 2); vCtx.fillRect(x, y + th - 1, tw, 1);
      } else if (f.chamfer === 2) {
        vCtx.fillStyle = rimCol; vCtx.fillRect(x + 5, y - 2, tw - 10, 2);
        vCtx.fillStyle = midEdge; vCtx.fillRect(x + 6, y - 1, tw - 12, 1);
        vCtx.fillStyle = hiEdge; vCtx.fillRect(x, y, tw, 1); vCtx.fillRect(x, y, 1, th);
        vCtx.fillStyle = midEdge; vCtx.fillRect(x + 1, y + 1, tw - 2, 1); vCtx.fillRect(x + tw - 1, y, 1, th); vCtx.fillRect(x, y + th - 1, tw, 1);
      } else if (f.chamfer === 3) {
        vCtx.fillStyle = hiEdge; vCtx.fillRect(x, y, tw, 1); vCtx.fillRect(x, y, 1, th - 3);
        vCtx.fillStyle = midEdge; vCtx.fillRect(x + tw - 1, y, 1, th - 3); vCtx.fillRect(x + 2, y + th - 1, tw - 4, 1);
        vCtx.fillStyle = rimCol; vCtx.fillRect(x, y + th - 2, 2, 2); vCtx.fillRect(x + tw - 2, y + th - 2, 2, 2);
      } else if (f.chamfer === 4) {
        vCtx.fillStyle = hiEdge; vCtx.fillRect(x + 3, y, tw - 6, 1); vCtx.fillRect(x, y + 3, 1, th - 6);
        vCtx.fillStyle = midEdge; vCtx.fillRect(x + tw - 1, y + 3, 1, th - 6); vCtx.fillRect(x + 3, y + th - 1, tw - 6, 1);
        for (let sy = y + 7; sy < y + 22; sy += 4) { vCtx.fillStyle = rimCol; vCtx.fillRect(x + 1, sy, 2, 1); vCtx.fillRect(x + tw - 3, sy, 2, 1); }
      } else {
        vCtx.fillStyle = hiEdge; vCtx.fillRect(x, y, tw, 1); vCtx.fillRect(x, y, 1, th);
        vCtx.fillStyle = midEdge; vCtx.fillRect(x + 1, y + 1, tw - 2, 1); vCtx.fillRect(x + tw - 1, y, 1, th); vCtx.fillRect(x, y + th - 1, tw, 1);
      }
      // 四角精致雕花金属包角与铆钉
      vCtx.fillStyle = rimCol; vCtx.fillRect(x + 1, y + 1, 2, 2); vCtx.fillRect(x + tw - 3, y + 1, 2, 2);
      const rivetC = hitFlash ? hitFlashTint : (isHd && sm ? sm.rivet : hiEdge);
      vCtx.fillStyle = rivetC; vCtx.fillRect(x + 1, y + 1, 1, 1); vCtx.fillRect(x + tw - 3, y + 1, 1, 1);
      if (isHd && sm) {
        // 下端两角精工包角金点，凸显桌游收藏木牌质感
        vCtx.fillStyle = rivetC;
        vCtx.fillRect(x + 1, y + th - 2, 1, 1); vCtx.fillRect(x + tw - 2, y + th - 2, 1, 1);
      }
      if (f.crown === 2) {
        vCtx.fillStyle = rimCol; vCtx.fillRect(x + 6, y - 4, tw - 12, 4);
        vCtx.fillStyle = tone.mid; vCtx.fillRect(x + 7, y - 2, tw - 14, 2);
        vCtx.fillStyle = tone.hi; vCtx.fillRect(Math.round(cx) - 1, y - 4, 2, 3);
      }
    }

    // 牌槽背板（全彩采用深邃冷暖渐变内凹槽，让 CQ 角色 0.2s 清晰跳脱）
    if (!monoSolidFlash) {
      if (isHd && sm) {
        vCtx.fillStyle = hitFlash ? hitFlashTint : rimCol; vCtx.fillRect(slotX, slotY, slotW, slotH);
        vCtx.fillStyle = sm.slotTop; vCtx.fillRect(slotX + 1, slotY + 1, slotW - 2, Math.round(slotH * 0.52));
        vCtx.fillStyle = sm.slotBot; vCtx.fillRect(slotX + 1, slotY + 1 + Math.round(slotH * 0.52), slotW - 2, slotH - 2 - Math.round(slotH * 0.52));
        K.fillBayer(vCtx, slotX + 1, slotY + Math.round(slotH * 0.42), slotW - 2, 4, 6, sm.slotBot);
        vCtx.fillStyle = hitFlash ? hitFlashTint : sm.frameMid; vCtx.fillRect(slotX + 1, slotY + slotH - 1, slotW - 2, 1);
      } else {
        vCtx.fillStyle = pal.K0; vCtx.fillRect(slotX, slotY, slotW, slotH);
        K.fillHatch(vCtx, slotX + 2, slotY + 2, slotW - 3, slotH - 3, 3, pal.K1, f.hatch % 2 === 1);
        vCtx.fillStyle = pal.K2; vCtx.fillRect(slotX + 1, slotY + slotH - 1, slotW - 1, 1);
      }
    }
    drawUnitInsideSlot(slotX + 1, slotY + 1 + (unit.archetype === 'slime' ? 0 : breath), false);

    if (!monoSolidFlash && typeof opts.healSweepP === 'number' && opts.healSweepP >= 0 && opts.healSweepP <= 1) {
      const sweepTone = opts.healTone || pal.GREEN;
      const sy = Math.round(K.lerp(slotY + slotH - 4, slotY + 1, K.easeOutCubic(opts.healSweepP)));
      vCtx.fillStyle = rimCol; vCtx.fillRect(slotX + 1, sy + 4, slotW - 2, 1);
      vCtx.fillStyle = sweepTone.mid; vCtx.fillRect(slotX + 1, sy + 2, slotW - 2, 2);
      vCtx.fillStyle = sweepTone.hi; vCtx.fillRect(slotX + 1, sy + 1, slotW - 2, 1);
      vCtx.fillStyle = pal.K3; vCtx.fillRect(slotX + 1, sy, slotW - 2, 1);
    }

    const beamY = slotY + slotH + 1;
    if (!monoSolidFlash && beamY + 6 < y + th) {
      vCtx.fillStyle = rimCol; vCtx.fillRect(x + 2, beamY, tw - 4, 2);
      vCtx.fillStyle = isHd && sm ? sm.frameMid : pal.K2; vCtx.fillRect(x + 3, beamY, tw - 6, 1);
      const barX = x + 3, barY = beamY + 3, barW = tw - 6, barH = 4;
      vCtx.fillStyle = rimCol; vCtx.fillRect(barX, barY, barW, barH);
      const segStride = (isHd && barW <= 20) ? 3 : 4;
      const segW = segStride - 1;
      const maxFitSegs = Math.max(3, Math.floor((barW - 1) / segStride));
      const segs = Math.min(maxFitSegs, isColossal ? 7 : (isCompact ? 5 : 6));
      const lit = Math.ceil(hpPct * segs);
      const barPad = Math.max(1, Math.floor((barW - (segs * segStride - 1)) * 0.5));
      const hpHi = isFoe
        ? pal.RED.hi
        : (hpPct <= 0.35 ? pal.RED.hi : (hpPct <= 0.65 ? pal.GOLD.hi : (isHd ? pal.GREEN.hi : pal.K3)));
      const hpMid = isFoe
        ? pal.RED.mid
        : (hpPct <= 0.35 ? pal.RED.mid : (hpPct <= 0.65 ? pal.GOLD.mid : (isHd ? pal.GREEN.mid : pal.K2)));
      const emptySeg = isHd && sm ? sm.slotBot : pal.K1;
      for (let s = 0; s < segs; s++) {
        const sx0 = barX + barPad + s * segStride;
        if (sx0 + segW <= barX + barW) {
          vCtx.fillStyle = s < lit ? hpHi : emptySeg; vCtx.fillRect(sx0, barY + 1, segW, 1);
          vCtx.fillStyle = s < lit ? hpMid : emptySeg; vCtx.fillRect(sx0, barY + 2, segW, 2);
        }
      }
      if (curShield > 0) { const shLit = Math.min(segs, Math.ceil(curShield / 5)); for (let s = 0; s < shLit; s++) { vCtx.fillStyle = pal.CYAN.hi; vCtx.fillRect(barX + barPad + s * segStride, barY, segW, 1); } }
      if (curVehicle > 0) { const vhLit = Math.min(segs, Math.ceil(curVehicle / 6)); for (let s = 0; s < vhLit; s++) { vCtx.fillStyle = pal.GOLD.hi; vCtx.fillRect(barX + barPad + s * segStride, barY + 2, segW, 1); } }
      if (curHp > 0 && hpPct <= 0.55) { K.drawJaggedLine(vCtx, x + 3, y + 4, x + 16, y + 19, 4, 2, unit.seed ^ 0x311, rimCol, 1); K.drawJaggedLine(vCtx, x + 4, y + 4, x + 17, y + 19, 4, 2, unit.seed ^ 0x311, pal.K3, 1); }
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
            vCtx.fillStyle = rimCol; vCtx.fillRect(px - 1, py - 1, 3, 3);
            vCtx.fillStyle = phase < 0.45 ? dTone.hi : dTone.mid; vCtx.fillRect(px, py, 1, 1);
          }
        }
        if (ccSt) {
          const cTone = K.getTone(pal, ccSt.toneKey || 'GOLD');
          const cx0 = Math.round(cx), cy0 = y - 5 + pulse;
          vCtx.fillStyle = rimCol; vCtx.fillRect(cx0 - 4, cy0 - 1, 9, 3); vCtx.fillRect(cx0 - 1, cy0 - 3, 3, 7);
          vCtx.fillStyle = cTone.hi; vCtx.fillRect(cx0 - 3, cy0, 7, 1); vCtx.fillRect(cx0, cy0 - 2, 1, 5);
          vCtx.fillStyle = pal.K3; vCtx.fillRect(cx0, cy0, 1, 1);
        } else if (unit.hasDebuff) {
          const dx0 = x + tw - 6, dy0 = y + 2 + pulse;
          vCtx.fillStyle = rimCol; vCtx.fillRect(dx0 - 1, dy0 - 1, 7, 5);
          vCtx.fillStyle = pal.VIOLET.hi; vCtx.fillRect(dx0, dy0, 5, 1); vCtx.fillRect(dx0 + 1, dy0 + 1, 3, 1); vCtx.fillRect(dx0 + 2, dy0 + 2, 1, 1);
        }
        if (buffSt && !unit.baselineLow) {
          const bx0 = x + 1, by0 = y + 2 - pulse;
          vCtx.fillStyle = rimCol; vCtx.fillRect(bx0 - 1, by0 - 1, 7, 5);
          vCtx.fillStyle = pal.GOLD.hi; vCtx.fillRect(bx0 + 2, by0, 1, 1); vCtx.fillRect(bx0 + 1, by0 + 1, 3, 1); vCtx.fillRect(bx0, by0 + 2, 5, 1);
        }
      }
      if (curHp > 0 && (unit.baselineLow || hpPct <= 0.30)) {
        const blink = Math.floor((opts.tSec || 0) * 6) % 2 === 0;
        vCtx.fillStyle = rimCol; vCtx.fillRect(x - 1, y - 1, 6, 7);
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

  function resolveMaterialTone(mat, pal, fallbackTone) {
    const cm = WA.getCustomMaterial(mat); if (cm) return K.getTone(pal, cm.toneKey);
    if (mat === 'thermal_smoke' || mat === 'thermal_flame') return pal.RED;
    if (mat === 'cryo_shard' || mat === 'voltaic_arc') return pal.CYAN;
    if (mat === 'caustic_mist') return pal.GREEN;
    if (mat === 'holy_light') return pal.GOLD;
    if (mat === 'shadow_void') return pal.VIOLET;
    return fallbackTone || pal.GOLD;
  }

  // 轴 1：前摇
  function renderWindup(vCtx, vw, kind, windP, beat, fx, pal, tone, sc) {
    if (windP <= 0.03 || windP >= 1) return;
    const isHd = isHd2dPal(pal);
    const rimCol = isHd && pal.hd2d ? pal.hd2d.outline : pal.K0;
    const anchorX = beat.isSelf ? fx.fromX : fx.targetX, anchorY = beat.isSelf ? fx.fromY : fx.targetY, atkMidY = fx.fromY - 22, tgtMidY = anchorY - 22;
    if (kind === 'converge') {
      // CQ 六芒聚能晶环 + 脚下魔法阵微光：放慢旋速 + 6 枚实心菱形晶粒向中心实心核收束
      if (isHd) {
        const mr = Math.round(K.lerp(15, 11, windP) * sc);
        K.fillBayer(vCtx, fx.fromX - mr, fx.fromY - 3, mr * 2, 3, Math.round(5 + windP * 7), tone.mid);
        vCtx.fillStyle = tone.hi; vCtx.fillRect(fx.fromX - mr + 2, fx.fromY - 2, Math.max(4, (mr - 2) * 2), 1);
      }
      const r = Math.round(K.lerp(22, 5, K.easeOutCubic(windP)) * sc);
      const ang0 = windP * Math.PI * 0.85;
      for (let k = 0; k < 6; k++) {
        const a = ang0 + k * (Math.PI / 3);
        const ox = Math.round(fx.fromX + Math.cos(a) * r), oy = Math.round(atkMidY + Math.sin(a) * r * 0.78);
        vCtx.fillStyle = rimCol; vCtx.fillRect(ox - 2, oy - 1, 5, 3); vCtx.fillRect(ox - 1, oy - 2, 3, 5);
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
      vCtx.fillStyle = rimCol; vCtx.fillRect(anchorX - br - 1, anchorY - 3, br * 2 + 3, 3);
      vCtx.fillStyle = windP > 0.65 ? pal.K3 : tone.hi;
      vCtx.fillRect(anchorX - br, anchorY - 2, 4, 1); vCtx.fillRect(anchorX + br - 3, anchorY - 2, 4, 1);
      vCtx.fillStyle = tone.mid; vCtx.fillRect(anchorX - 1, anchorY - 3, 3, 3);
    } else if (kind === 'reticle_lock') {
      const r = Math.round(K.lerp(18, 8, K.easeOutCubic(windP))), col = windP > 0.72 ? pal.K3 : tone.hi;
      vCtx.fillStyle = rimCol;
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
      // 沉身蓄架：脚下实心描边压迫踏座 + 踏步尘烟 + 武器亮芒星闪
      vCtx.fillStyle = rimCol; vCtx.fillRect(fx.fromX - bw - 1, fx.fromY - 3, bw * 2 + 3, 4);
      vCtx.fillStyle = tone.dark; vCtx.fillRect(fx.fromX - bw, fx.fromY - 2, bw * 2 + 1, 2);
      vCtx.fillStyle = windP > 0.65 ? pal.K3 : tone.hi; vCtx.fillRect(fx.fromX - bw + 2, fx.fromY - 2, Math.max(2, bw * 2 - 3), 1);
      if (isHd) {
        // 踏步起尘粒子（增强 CQ 冲锋发力感）
        for (let d = 0; d < 3; d++) {
          const dp = K.clamp((windP - d * 0.14) / 0.72, 0, 1);
          if (dp <= 0 || dp >= 1) continue;
          const dx = Math.round(fx.fromX - dir * (6 + dp * (8 + d * 4)));
          const dy = Math.round(fx.fromY - 2 - Math.sin(dp * Math.PI) * (3 + d));
          vCtx.fillStyle = rimCol; vCtx.fillRect(dx - 1, dy - 1, 4, 3);
          vCtx.fillStyle = d === 0 ? pal.K3 : pal.K2; vCtx.fillRect(dx, dy, 2, 1);
        }
      }
      // 逐渐收束的薄侧菱形环（高窄侧视透视，描边 + 亮色单像素环）
      const gx = Math.round(fx.fromX + dir * 11), gy = atkMidY - 1;
      const shrink = K.easeOutCubic(windP);
      const rx = Math.max(2, Math.round(K.lerp(9, 2, shrink)));
      const ry = Math.max(3, Math.round(K.lerp(15, 3, shrink)));
      const pts = [[gx, gy - ry], [gx + rx, gy], [gx, gy + ry], [gx - rx, gy]];
      for (let i = 0; i < 4; i++) {
        const a = pts[i], b = pts[(i + 1) % 4];
        K.drawCenteredPxLine(vCtx, a[0], a[1], b[0], b[1], rimCol, 3);
      }
      const ringCol = windP > 0.72 ? pal.K3 : tone.hi;
      for (let i = 0; i < 4; i++) {
        const a = pts[i], b = pts[(i + 1) % 4];
        K.drawPxLine(vCtx, a[0], a[1], b[0], b[1], i < 2 ? ringCol : tone.mid, 1);
      }
      if (windP > 0.68) K.drawPixelSpark(vCtx, gx, gy, windP > 0.85 ? 4 : 3, pal.K3, rimCol);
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
    const isNarrowW = w < 430;
    const endT = isNarrowW ? 0.58 : 0.76;
    const outStart = isNarrowW ? 0.46 : 0.62;
    if (!inActive || beatT >= endT) return;
    const isFoeTurn = beat.side === 'foe' && !beat.isDotTick;
    const inP = beatT < 0.13 ? K.easeOutCubic(K.clamp(beatT / 0.13, 0, 1)) : 1;
    const outP = beatT > outStart ? (1 - K.easeInQuad(K.clamp((beatT - outStart) / Math.max(0.08, endT - outStart), 0, 1))) : 1;
    const openAmt = Math.min(inP, outP); if (openAmt <= 0.03) return;
    ctx.save();
    const isCompactW = w < 340;
    const slimW = isNarrowW;
    const arrow = beat.isDotTick ? '*' : (beat.isAssist ? '+' : (isFoeTurn ? '<' : '>'));
    const actorTxt = slimW ? actorShort.slice(0, 4) : actorShort;
    const moveCap = Math.max(66, Math.min(138, Math.round(w * (isCompactW ? 0.36 : (isNarrowW ? 0.38 : 0.42)))));
    ctx.font = (slimW ? '700 8px' : '700 8.5px') + ' "JetBrains Mono","PingFang SC",monospace'; const actorW = actorTxt ? Math.ceil(ctx.measureText(actorTxt).width) + 7 : 0;
    ctx.font = (slimW ? '900 8.5px' : '900 9.5px') + ' "JetBrains Mono","PingFang SC",monospace'; const moveW = Math.min(moveCap, Math.ceil(ctx.measureText(moveShort).width));
    ctx.font = '900 7.5px "JetBrains Mono",monospace'; const pillW = pillTxt ? (Math.ceil(ctx.measureText(pillTxt).width) + 11) : 0;
    const showPips = !slimW && totalBeats > 1 && totalBeats <= 8;
    const pipsW = showPips ? (totalBeats * 5 + 6) : 0, contentW = 12 + actorW + moveW + pillW + pipsW;
    const fullW = K.clamp(contentW + 14, Math.min(110, w - 12), Math.max(110, w - 12)), barH = slimW ? 16 : 20, curW = Math.max(22, Math.round(K.lerp(22, fullW, openAmt)));
    const cx = Math.round(w * 0.5), bx = cx - Math.round(curW / 2), barY = Math.round(K.lerp(2, slimW ? 14 : 18, openAmt));
    const accent = isFoeTurn ? pal.RED : (beat.isAssist ? pal.GREEN : tone);
    const isHd = isHd2dPal(pal);
    ctx.globalAlpha = K.clamp(openAmt * 1.4, 0, 1);
    if (isHd) {
      const hw = pal.hd2d && pal.hd2d.standee && pal.hd2d.standee.heroWood;
      const goldMid = (hw && hw.frameMid) || pal.GOLD.mid;
      const goldHi = (hw && hw.rivet) || pal.GOLD.hi;
      ctx.fillStyle = 'rgba(12,10,24,0.52)'; ctx.fillRect(bx + 2, barY + 2, curW, barH);
      ctx.fillStyle = 'rgba(18,16,34,0.90)'; ctx.fillRect(bx, barY, curW, barH);
      ctx.fillStyle = goldMid; ctx.fillRect(bx, barY, curW, 1); ctx.fillRect(bx, barY + barH - 1, curW, 1);
      ctx.fillStyle = accent.mid; ctx.fillRect(bx, barY + 1, 2, barH - 2); ctx.fillRect(bx + curW - 2, barY + 1, 2, barH - 2);
      ctx.fillStyle = goldHi;
      ctx.fillRect(bx, barY, 1, 1); ctx.fillRect(bx + curW - 1, barY, 1, 1);
      ctx.fillRect(bx, barY + barH - 1, 1, 1); ctx.fillRect(bx + curW - 1, barY + barH - 1, 1, 1);
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.62)'; ctx.fillRect(bx + 2, barY + 2, curW, barH);
      ctx.fillStyle = pal.K0; ctx.fillRect(bx - 1, barY - 1, curW + 2, barH + 2);
      ctx.fillStyle = pal.K1; ctx.fillRect(bx + 1, barY + 1, curW - 2, barH - 2);
      ctx.fillStyle = pal.K0; ctx.fillRect(bx + 2, barY + 2, curW - 4, barH - 4);
      ctx.fillStyle = accent.mid; ctx.fillRect(bx, barY, curW, 1); ctx.fillRect(bx, barY + barH - 1, curW, 1);
      ctx.fillRect(bx, barY + 1, 3, barH - 2); ctx.fillRect(bx + curW - 3, barY + 1, 3, barH - 2);
    }
    const progW = Math.max(2, Math.round(Math.max(0, curW - 8) * K.clamp(beatT / endT, 0, 1)));
    ctx.fillStyle = pal.K1; ctx.fillRect(bx + 4, barY + barH - 3, Math.max(0, curW - 8), 1);
    ctx.fillStyle = accent.hi; ctx.fillRect(bx + 4, barY + barH - 3, progW, 1);
    if (curW > 42) {
      ctx.save(); ctx.beginPath(); ctx.rect(bx + 4, barY + 1, curW - 8, barH - 4); ctx.clip();
      const textY = barY + Math.round((barH - 2) * 0.5); let cursorX = bx + Math.max(6, Math.round((curW - contentW) * 0.5));
      ctx.font = '900 8.5px "JetBrains Mono","PingFang SC",monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillStyle = accent.hi; ctx.fillText(arrow, cursorX, textY); cursorX += 10;
      if (actorTxt) { ctx.font = (slimW ? '700 8px' : '700 8.5px') + ' "JetBrains Mono","PingFang SC",monospace'; ctx.fillStyle = pal.K2; ctx.fillText(actorTxt, cursorX, textY); cursorX += Math.ceil(ctx.measureText(actorTxt).width) + 6; }
      ctx.font = (slimW ? '900 8.5px' : '900 9.5px') + ' "JetBrains Mono","PingFang SC",monospace'; ctx.fillStyle = pal.K3; ctx.fillText(moveShort, cursorX, textY, moveCap); cursorX += moveW + 5;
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

  let _fxLayerCv = null;

  function computePositions(vw, vh, allies, foes, metrics, isHd = false) {
    const narrow = Boolean(metrics && metrics.isCompact) || vw < 170;
    const isMobile = Boolean(metrics && metrics.isNarrow) || vw < 215;
    const safeBox = (metrics && metrics.safeBox) ? metrics.safeBox : { x0: 8, x1: vw - 8, y0: 4, y1: vh - 4 };
    const horizonY = Math.round(vh * (isHd ? 0.43 : 0.40));
    const botPad = isHd ? (narrow ? 6 : (isMobile ? 7 : 9)) : (narrow ? 8 : 11);
    const frontY = Math.min(vh - botPad, safeBox.y1);
    const backHighY = Math.max(horizonY + 6, frontY - (narrow ? 5 : (isHd ? 8 : 6)));
    const backMidY = Math.round((frontY + backHighY) * 0.5);
    const mapSide = (list, isFoe) => {
      const count = list.length;
      const outerMargin = Math.max(16, ...list.map(u => getUnitHalfWidth(u, narrow)));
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
    const palId = fxState?.paletteId || K.prefs.paletteId;
    const pal = WA.getEffectivePalette(fxState?.pal || K.getPal(palId));
    const isHd = isHd2dPal(pal, palId);
    const vw = vCanvas.width, vh = vCanvas.height, vCtx = vCanvas.getContext('2d', { alpha: false });
    if (!vCtx) return null;
    vCtx.imageSmoothingEnabled = false;

    // 独立透明前景像素层（保证 Layer 5 刀光/元素特效与 Layer 7 像素飘字严格绘于 02 骨骼 CQ 角色前方，且零 Mixels）
    if (!_fxLayerCv || _fxLayerCv.width !== vw || _fxLayerCv.height !== vh) {
      K.releaseCanvas(_fxLayerCv);
      _fxLayerCv = K.createOffscreen(vw, vh);
    }
    const fxCtx = _fxLayerCv ? _fxLayerCv.getContext('2d') : vCtx;
    if (fxCtx && fxCtx !== vCtx) {
      fxCtx.clearRect(0, 0, vw, vh);
      fxCtx.imageSmoothingEnabled = false;
    }

    const metrics = fxState?.metrics || (typeof K.computeStageMetrics === 'function'
      ? K.computeStageMetrics(rect.w, rect.h, vw, vh)
      : { w: rect.w, h: rect.h, vw, vh, scale: K.clamp(vw / 240, 0.56, 1), scaleX: K.clamp(vw / 240, 0.56, 1), scaleY: K.clamp(vh / 56, 0.76, 1), isNarrow: rect.w < 430, isCompact: rect.w < 340, safeBox: { x0: 8, x1: vw - 8, y0: 4, y1: vh - 4, w: vw - 16, h: vh - 8 } });
    const safeBox = metrics.safeBox;
    const isCompactStage = metrics.isCompact || vw < 170;
    const isNarrowStage = Boolean(metrics.isNarrow) || rect.w < 430;
    const moveScale = metrics.scale;

    const ctx5 = data.context, ros5 = data.roster, tl5 = data.timeline, ctl5 = data.control;
    const bankOverlays = [];
    const procOverlays = [];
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

    const { horizonY, allyPos, foePos } = computePositions(vw, vh, ros5.allies, ros5.foes, metrics, isHd);
    const isFumble = beat.outcome === 'fumble', isMiss = beat.outcome === 'miss', isNoHit = isMiss || isFumble, isCrit = beat.outcome === 'crit';
    const atkPos = beat.side === 'ally' ? allyPos[beat.atkIdx] : foePos[beat.atkIdx];
    const defPosList = beat.targetSide === 'foe' ? foePos : allyPos;
    const defPos = defPosList[beat.defIdx] || defPosList[0];
    const targetPositions = beat.targetIdxs.map((ti, k) => ({ ...(defPosList[ti] || defPos), ti, delay: k * 0.055 }));

    // 震屏上限按 ART_DIRECTION.md §5.2 手机/桌面分档夹紧（vCanvas 2× 缩放后，最终画面偏移 <= 手机 3~4px / 桌面 5~6px）
    let shakeX = 0, shakeY = 0;
    if (inActive && !beat.isSelf && !beat.isAssist && !beat.isDotTick && beatT >= hitCut && beatT <= hitCut + 0.24) {
      const dec = 1 - (beatT - hitCut) / 0.24;
      let amp = I.shake;
      if (isNoHit) amp = (isMiss && beat.missKind === 'deflect') ? 1 : 0; else if (beat.fullAbsorb) amp = 1;
      else if (beat.shieldBroken || beat.vehicleBroken || isCrit) amp = Math.max(amp, 4);
      if (amp > 0) {
        const isExec = beat.killed || I.tier >= 3;
        const maxPx = isNarrowStage ? (isExec ? 4 : 3) : (isExec ? 6 : 5);
        const maxVirtX = Math.max(1, Math.round(maxPx * 0.5));
        const maxVirtY = Math.max(1, Math.round(maxPx * 0.35));
        shakeX = K.clamp(Math.round(Math.sin(simMs * 0.46) * (amp * 0.65) * dec), -maxVirtX, maxVirtX);
        shakeY = amp >= 3 ? K.clamp(Math.round(-Math.min(2, amp * 0.42) * dec), -maxVirtY, maxVirtY) : 0;
      }
    }

    // === Layer 1：HD-2D 四层烘焙背景（或经典黑白木刻背景） ===
    const bgCv = K.getBakedBg(vw, vh, ctx5.biome, ctx5.atmo, ctx5.indoor, ctl5.seed, pal, palId);
    if (bgCv) vCtx.drawImage(bgCv, 0, 0);
    else { vCtx.fillStyle = pal.K0; vCtx.fillRect(0, 0, vw, vh); }

    // === Layer 2：地面交互层（焦痕 + 后景危险区 + 施法地面光环） ===
    drawGroundScars(vCtx, data, rawIdx, beatT, allyPos, foePos, pal);
    drawFieldHazards(vCtx, activeHazards, allyPos, foePos, tSec, pal, 'back');

    const matOscTone = resolveMaterialTone(rec.material, pal, tone);
    const isExplicitOscMat = ['thermal_flame', 'thermal_smoke', 'cryo_shard', 'voltaic_arc', 'caustic_mist', 'holy_light', 'shadow_void'].includes(rec.material);
    if (isHd && inActive && beatT < hitCut && !beat.isDotTick) {
      // 全彩模式蓄力/施法地面像素光环（替代地平线示波器，凸显施法张力）
      const wp = K.clamp(beatT / Math.max(0.05, hitCut), 0, 1);
      const auraTone = beat.isAssist ? pal.GREEN : (isExplicitOscMat ? matOscTone : (beat.side === 'foe' ? pal.RED : tone));
      const rX = Math.round(12 + wp * 8), rY = Math.round(3 + wp * 2);
      K.drawShockRing(vCtx, atkPos.x, atkPos.y - 1, rX, rY, wp * 0.85, pal, auraTone);
    }

    // === Layer 3：后景氛围层（双轨路由：全彩隐藏示波器改绘 HD-2D 薄雾与丁达尔光束；黑白保留原示波器） ===
    if (isHd) {
      if (typeof K.drawHd2dAtmosphere === 'function') {
        K.drawHd2dAtmosphere(vCtx, vw, vh, horizonY, ctx5.biome, ctx5.atmo, ctx5.indoor, tSec, ctl5.seed, pal, { paletteId: palId, perfTier: ctl5.perfTier });
      }
    } else {
      const allyLowNow = ros5.allies.some((u, idx) => snap.allyHp[idx] > 0 && (snap.allyHp[idx] / Math.max(1, u.maxHp)) <= 0.30);
      let oscCfg = {
        tone: allyLowNow ? pal.RED : pal.GOLD,
        mode: allyLowNow ? 'danger' : 'idle',
        intensity: allyLowNow ? 0.65 : 0.30,
        focusX: vw * 0.5,
        impAge: -1,
        wide: false
      };
      if (inActive) {
        if (beat.isSelf || beat.isAssist) {
          const isSh = beat.defenseEvent === 'support_shield';
          oscCfg = {
            tone: isSh ? pal.CYAN : (rec.material === 'holy_light' ? pal.GOLD : pal.GREEN),
            mode: isSh ? 'shield' : 'gentle',
            intensity: 0.72,
            focusX: defPos.x,
            impAge: beatT >= hitCut ? (beatT - hitCut) * 0.9 : -1,
            wide: false
          };
        } else if (beatT < hitCut) {
          const wp = K.clamp(beatT / Math.max(0.05, hitCut), 0, 1);
          oscCfg = {
            tone: beat.trueDmg ? pal.VIOLET : (isExplicitOscMat ? matOscTone : (beat.side === 'foe' ? pal.RED : tone)),
            mode: 'windup',
            windP: wp,
            intensity: 0.45 + wp * 0.45 + (I.tier >= 2 ? 0.25 : 0),
            focusX: atkPos.x,
            impAge: -1,
            wide: beat.isAoe
          };
        } else if (isNoHit) {
          const isDefl = isMiss && (beat.missKind === 'deflect' || beat.missKind === 'resist');
          oscCfg = {
            tone: isFumble ? pal.RED : (beat.missKind === 'resist' ? pal.CYAN : (isDefl ? pal.GOLD : pal.K2)),
            mode: isDefl ? 'shield' : 'idle',
            intensity: isDefl ? 0.55 : (isFumble ? 0.35 : 0.20),
            focusX: isFumble ? atkPos.x : defPos.x,
            impAge: isDefl ? (beatT - hitCut) * 1.2 : -1,
            wide: false
          };
        } else if (beat.isControl) {
          oscCfg = {
            tone: isExplicitOscMat ? matOscTone : pal.GOLD,
            mode: 'control',
            intensity: 0.75,
            focusX: defPos.x,
            impAge: (beatT - hitCut) * 1.0,
            wide: beat.isAoe
          };
        } else {
          const impTone = beat.vehicleBroken ? pal.GOLD
            : (beat.shieldBroken || beat.fullAbsorb ? pal.CYAN
            : (beat.trueDmg ? pal.VIOLET
            : (isExplicitOscMat ? matOscTone : (beat.side === 'foe' ? pal.RED : (isCrit || I.tier >= 2 ? pal.GOLD : tone)))));
          oscCfg = {
            tone: impTone,
            mode: beat.trueDmg ? 'true_dmg' : (beat.fullAbsorb ? 'shield' : 'impact'),
            intensity: beat.fullAbsorb ? 0.65 : Math.max(0.75, I.oscPow + (beat.killed || beat.shieldBroken ? 0.35 : 0)),
            focusX: defPos.x,
            impAge: (beatT - hitCut) * 1.0,
            wide: beat.isAoe || I.tier >= 2 || beat.killed
          };
        }
      }
      V.drawHorizonOscilloscope(vCtx, vw, horizonY, tSec, oscCfg, pal);
    }

    const getPose = (side, idx, unit) => {
      const isLow = unit.baselineLow; const p = { dx: 0, liftY: isLow ? 1 : 0, hitFlash: false, hitFlashStage: 0, hitFlashTint: pal.K3, isActive: false, afterDx: null, breath: Math.floor(tSec * (isLow ? 4.2 : 2.2) + idx) % 2 === 0 ? 0 : 1, glintPulse: Math.floor(tSec * 3.4 + (unit.seed & 7)) % 5 === 0, healSweepP: -1 };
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
          const flashDur = (isCrit || beat.shieldBroken || beat.vehicleBroken || I.tier >= 2) ? 0.10 : (I.tier >= 1 || beat.trueDmg ? 0.07 : 0.045);
          const flashAge = beatT - hitCut;
          p.hitFlash = flashAge >= 0 && flashAge <= flashDur;
          if (p.hitFlash) {
            p.hitFlashStage = (isHd && flashAge > flashDur * 0.42) ? 2 : 1;
            if (isHd && p.hitFlashStage === 2) {
              p.hitFlashTint = beat.shieldBroken ? pal.CYAN.hi : (beat.trueDmg ? pal.VIOLET.hi : ((isCrit || I.tier >= 2) ? pal.GOLD.hi : pal.K3));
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

    const drawQueue = [];
    ros5.allies.forEach((u, i) => drawQueue.push({ u, idx: i, pos: allyPos[i], hp: snap.allyHp[i], sh: snap.allySh[i], vh: snap.allyVh[i], killedHere: beat.targetSide === 'ally' && beat.killedIdxs.includes(i), pose: getPose('ally', i, u) }));
    ros5.foes.forEach((u, i) => drawQueue.push({ u, idx: i, pos: foePos[i], hp: snap.foeHp[i], sh: snap.foeSh[i], vh: snap.foeVh[i], killedHere: beat.targetSide === 'foe' && beat.killedIdxs.includes(i), pose: getPose('foe', i, u) }));
    drawQueue.sort((a, b) => a.pos.y - b.pos.y);

    // === Layer 4：雕花立牌与 CQ 角色主体层（按 y 纵深排序） ===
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
        drawHeavyCarvedToken(vCtx, item.u, afterX, item.pos.y, item.hp, item.sh, item.vh, pal, { ditherLv: 6, liftY: item.pose.liftY, tSec, compact: isCompactStage, paletteId: palId });
      }
      const _atkKick = (item.pose.isActive && inActive && beatT >= cad.windEnd && beatT <= hitCut + 0.28) ? Math.sin(K.clamp((beatT - cad.windEnd) / Math.max(0.1, hitCut + 0.28 - cad.windEnd), 0, 1) * Math.PI) : 0;
      const _atkWindP = (item.pose.isActive && inActive && beatT < cad.windEnd) ? K.clamp(beatT / Math.max(0.05, cad.windEnd), 0, 1) : 0;
      drawHeavyCarvedToken(vCtx, item.u, drawX, item.pos.y, item.hp, item.sh, item.vh, pal, {
        bankOverlays, procOverlays, paletteId: palId, strikeKick: _atkKick, windP: _atkWindP, compact: isCompactStage,
        ditherLv, isDowned, tSec, hitFlash: item.pose.hitFlash, hitFlashStage: item.pose.hitFlashStage, hitFlashTint: item.pose.hitFlashTint, isActive: item.pose.isActive,
        liftY: item.pose.liftY, breath: item.pose.breath, glintPulse: item.pose.glintPulse,
        healSweepP: item.pose.healSweepP, healTone: tone, casualtyAnimP, casualtyCount: beat.swarmLoss
      });
      if (item.pose.isActive && ditherLv >= 16 && !isDowned) {
        // CQ 当前行动单位头顶跳动像素指针对（▼）+ 脚下高亮踏盘
        const bob = Math.floor(tSec * 7) % 2;
        const ptrH = isHd ? (isCompactStage ? 46 : 51) : (isCompactStage ? 44 : 49);
        const ax = drawX, ay = Math.max(11, Math.round(item.pos.y - ptrH + item.pose.liftY + bob));
        const aCol = item.u.side === 'foe' ? pal.RED : tone;
        const rimCol = isHd && pal.hd2d ? pal.hd2d.outline : pal.K0;
        fxCtx.fillStyle = rimCol; fxCtx.fillRect(ax - 3, ay - 1, 7, 3); fxCtx.fillRect(ax - 2, ay + 2, 5, 2); fxCtx.fillRect(ax - 1, ay + 4, 3, 1);
        fxCtx.fillStyle = aCol.hi; fxCtx.fillRect(ax - 2, ay, 5, 1); fxCtx.fillRect(ax - 1, ay + 1, 3, 1);
        fxCtx.fillStyle = pal.K3; fxCtx.fillRect(ax, ay + 2, 1, 1);
        K.fillBayer(vCtx, Math.max(2, ax - 13), Math.round(item.pos.y) - 1, 26, 2, 11, aCol.hi);
      }
      if (ditherLv >= 16) WA.invoke('drawUnitOverlay', fxCtx, { unit: item.u, cx: drawX, groundY: item.pos.y + item.pose.liftY, hp: item.hp, isActive: item.pose.isActive, tSec, pal, K });
    }

    // === Layer 5：前景危险区 + CQ 武器与招式特效层（绘于独立透明前景像素层 fxCtx，严格覆盖于角色前方） ===
    drawFieldHazards(fxCtx, activeHazards, allyPos, foePos, tSec, pal, 'front');

    let hd2dSpotCfg = null;
    if (inActive) {
      const fxCoord = { fromX: atkPos.x, fromY: atkPos.y, targetX: defPos.x, targetY: defPos.y };
      const customHandled = WA.invoke('drawCustomFx', fxCtx, { vw, vh, beat, beatT, fx: fxCoord, pal, tone, tSec, K }) === true;
      if (!customHandled) {
        const wMul = beat.artifact?.weaponWeight === 'heavy' ? 1.12 : (beat.artifact?.weaponWeight === 'light' ? 0.90 : 1.0);
        const stageFxScale = K.clamp(0.72 + 0.28 * moveScale, 0.72, 1.0);
        const sc = ((isNoHit || beat.fullAbsorb) ? 0.80 : I.scale) * wMul * stageFxScale;
        const isHeavy = !isNoHit && !beat.fullAbsorb && I.tier >= 2;
        const windP = beatT < cad.windEnd ? K.clamp(beatT / Math.max(0.05, cad.windEnd), 0, 1) : -1;
        const preP = beatT < hitCut ? K.clamp((beatT - 0.08) / Math.max(0.08, hitCut - 0.08), 0, 1) : 1;

        // 全屏强调：全彩模式走《八方旅人》暗角聚光 + 全彩晶化破屏/斜向裂空斩痕（彻底无上下黑边）；黑白皮肤保留经典单色破屏玻璃
        const isExecuteEmph = beat.killed || I.tier >= 3;
        const isTrueEmph = beat.trueDmg;
        const isBreakEmph = beat.shieldBroken || beat.vehicleBroken;
        const isHeavyEmph = I.tier >= 2 || isCrit;
        const isStdEmph = I.tier === 1 && !isNoHit && !beat.fullAbsorb && !beat.isSelf && !beat.isAssist;
        const enableFrameBreak = ctl5.enableFrameBreak !== undefined ? ctl5.enableFrameBreak : K.prefs.enableFrameBreak;
        const hasFullEmphasis = enableFrameBreak && !isNoHit && !beat.fullAbsorb && !beat.isSelf && !beat.isAssist && (isExecuteEmph || isTrueEmph || isBreakEmph || isHeavyEmph || (isHd && isStdEmph));
        const emphDur = isExecuteEmph ? 0.44 : (isTrueEmph ? 0.34 : (isBreakEmph ? 0.32 : (isHeavyEmph ? 0.28 : 0.20)));
        if (hasFullEmphasis && beatT >= hitCut && beatT < hitCut + emphDur) {
          const ep = K.clamp((beatT - hitCut) / emphDur, 0, 1);
          const fp = 1 - ep;
          const isExplicitElemMat = ['thermal_flame', 'thermal_smoke', 'cryo_shard', 'voltaic_arc', 'caustic_mist', 'holy_light', 'shadow_void'].includes(rec.material);
          const matTone = resolveMaterialTone(rec.material, pal, tone);
          const eTone = beat.vehicleBroken
            ? pal.GOLD
            : (beat.shieldBroken
              ? pal.CYAN
              : (isTrueEmph
                ? pal.VIOLET
                : (isExplicitElemMat
                  ? matTone
                  : (beat.side === 'foe' ? pal.RED : ((isCrit || isExecuteEmph) ? pal.GOLD : tone)))));
          const subTone = (isTrueEmph && isExplicitElemMat) ? matTone : eTone;
          const cy = defPos.y - 20;

          if (isHd) {
            // 全彩 HD-2D 暗角聚光（彻底无上下黑边，中心通透不糊脸）
            const env = ep < 0.22 ? K.easeOutExpo(ep / 0.22) : K.clamp(1 - (ep - 0.22) / 0.78, 0, 1);
            const peakStrength = isExecuteEmph ? 0.44 : ((isBreakEmph || isCrit || isTrueEmph) ? 0.34 : ((isHeavyEmph || beat.isAoe) ? 0.22 : 0.12));
            hd2dSpotCfg = {
              vx: defPos.x,
              vy: cy,
              strength: peakStrength * env,
              accentHex: eTone.hi
            };
            // 暴击 / 破盾 / 斩杀：全彩晶化破屏 + 斜向裂空斩痕 + 双层扩张冲击环（超越原版破屏爆发张力且零灰底污脏）
            if (isExecuteEmph || isBreakEmph || isCrit) {
              const snapDir = defPos.x >= atkPos.x ? 1 : -1;
              const execTier = beat.killed ? 2 : (isExecuteEmph ? 1 : 0);
              drawHd2dShatterSlash(fxCtx, vw, vh, defPos.x, cy, ep, execTier, isBreakEmph, snapDir, beat.beatSeed, pal, eTone, moveScale);
              K.drawShockRing(fxCtx, defPos.x, defPos.y - 2, Math.round((isExecuteEmph ? 32 : 24) * sc), Math.round(7 * sc), ep, pal, eTone);
              if (ep < 0.55) {
                K.drawShockRing(fxCtx, defPos.x, defPos.y - 2, Math.round((isExecuteEmph ? 19 : 14) * sc), Math.round(4 * sc), ep / 0.55, pal, pal.GOLD);
              }
              if (ep < 0.32) {
                K.drawPixelSpark(fxCtx, defPos.x, cy, Math.round((isExecuteEmph ? 10 : 7) * sc * (1 - ep / 0.32) + 2), pal.K3, eTone.rim || pal.K0);
              }
            }
          } else if (isExecuteEmph || isBreakEmph) {
            // 黑白木刻皮肤完整保留原有经典单色破屏玻璃微雕
            const snapDir = defPos.x >= atkPos.x ? 1 : -1;
            const isFullBreak = isExecuteEmph;
            const holeRx = K.clamp(Math.round(vw * (isFullBreak ? 0.11 : 0.13)), 11, isFullBreak ? 20 : 24);
            const holeRy = K.clamp(Math.round(vh * (isFullBreak ? 0.28 : 0.32)), 10, isFullBreak ? 18 : 21);
            const epicClamp = typeof K.clampToSafeBox === 'function'
              ? K.clampToSafeBox(defPos.x, cy, Math.round(holeRx * 0.9), Math.round(holeRy * 0.8), safeBox)
              : { x: K.clamp(Math.round(defPos.x), Math.min(28, holeRx + 6), Math.max(28, vw - holeRx - 6)), y: K.clamp(Math.round(cy), Math.min(18, holeRy + 4), Math.max(18, vh - holeRy - 4)) };
            const epicX = Math.round(epicClamp.x);
            const epicY = Math.round(epicClamp.y);
            const frameFade = ep > 0.68 ? (1 - (ep - 0.68) / 0.32) : 1;
            const snapKick = ep < 0.10 ? Math.round((1 - ep / 0.10) * Math.max(1, Math.round(2 * moveScale))) : 0;

            const fillPixelTri = (x0, y0, x1, y1, x2, y2, fillCol, ditherLv = 16) => {
              const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
              const maxY = Math.min(vh - 1, Math.ceil(Math.max(y0, y1, y2)));
              const edges = [[x0, y0, x1, y1], [x1, y1, x2, y2], [x2, y2, x0, y0]];
              for (let y = minY; y <= maxY; y++) {
                let xl = 9999, xr = -9999;
                for (const [ax, ay, bx, by] of edges) {
                  if ((ay <= y && by > y) || (by <= y && ay > y)) {
                    const x = ax + ((y - ay) / (by - ay)) * (bx - ax);
                    if (x < xl) xl = x;
                    if (x > xr) xr = x;
                  }
                }
                if (xl <= xr) {
                  const ix0 = Math.max(0, Math.floor(xl)), ix1 = Math.min(vw - 1, Math.ceil(xr));
                  if (ditherLv >= 16) { fxCtx.fillStyle = fillCol; fxCtx.fillRect(ix0, y, ix1 - ix0 + 1, 1); }
                  else K.fillBayer(fxCtx, ix0, y, ix1 - ix0 + 1, 1, ditherLv, fillCol);
                }
              }
            };

            if (frameFade > 0.10) {
              const outerPts = [
                [0, 0], [Math.round(vw * 0.19), 0], [Math.round(vw * 0.44), 0], [Math.round(vw * 0.76), 0], [vw, 0],
                [vw, Math.round(vh * 0.28)], [vw, Math.round(vh * 0.66)], [vw, vh],
                [Math.round(vw * 0.72), vh], [Math.round(vw * 0.48), vh], [Math.round(vw * 0.18), vh], [0, vh],
                [0, Math.round(vh * 0.56)]
              ];
              const toothProfile = [0.74, 1.18, 0.70, 1.24, 0.78, 1.14, 0.72, 1.22, 0.76, 1.16, 0.70, 1.20, 0.82];
              const innerPts = outerPts.map(([ox, oy], idx) => {
                const ang = Math.atan2(oy - epicY, ox - epicX);
                const j = (((beat.beatSeed + idx * 31) % 5) - 2) * 0.035;
                const rMul = toothProfile[idx % toothProfile.length] + j;
                const ix = Math.round(epicX + Math.cos(ang) * (holeRx * rMul + snapKick));
                const iy = Math.round(epicY + Math.sin(ang) * (holeRy * rMul + snapKick));
                return [K.clamp(ix, 2, vw - 2), K.clamp(iy, 2, vh - 2)];
              });
              const n = outerPts.length;
              const midRingPts = outerPts.map(([ox, oy], idx) => {
                const t = (idx % 2 === 0) ? 0.34 : 0.46;
                return [Math.round(K.lerp(innerPts[idx][0], ox, t)), Math.round(K.lerp(innerPts[idx][1], oy, t))];
              });

              for (let i = 0; i < n; i++) {
                const ni = (i + 1) % n;
                const stagger = ((i * 7 + (beat.beatSeed & 3)) % 5) * 0.045;
                const pFade = ep > (0.60 + stagger) ? K.clamp(1 - (ep - (0.60 + stagger)) / 0.32, 0, 1) : 1;
                if (pFade <= 0.08) continue;
                const o0 = outerPts[i], o1 = outerPts[ni], in0 = innerPts[i], in1 = innerPts[ni];
                const isLitPane = (i === 1 || i === 5 || i === 9 || i === 11);
                const paneCol = isLitPane ? pal.K2 : ((i % 2 === 0) ? pal.K1 : pal.K0);
                const baseLv = isLitPane ? (isFullBreak ? 5 : 4) : (isFullBreak ? 10 : 8);
                const paneLv = Math.max(2, Math.round(pFade * baseLv));
                fillPixelTri(o0[0], o0[1], o1[0], o1[1], in1[0], in1[1], paneCol, paneLv);
                fillPixelTri(o0[0], o0[1], in1[0], in1[1], in0[0], in0[1], paneCol, paneLv);
                if (isLitPane && pFade > 0.45) {
                  const s0x = Math.round(K.lerp(in0[0], o0[0], 0.25)), s0y = Math.round(K.lerp(in0[1], o0[1], 0.25));
                  const s1x = Math.round(K.lerp(in1[0], o1[0], 0.55)), s1y = Math.round(K.lerp(in1[1], o1[1], 0.55));
                  K.drawPxLine(fxCtx, s0x, s0y, s1x, s1y, pal.K3, 1);
                }
                K.drawPxLine(fxCtx, in0[0], in0[1], o0[0], o0[1], pal.K0, 1);
                if (pFade > 0.35 && (i % 2 === 0)) {
                  const gx = o0[0] >= epicX ? -1 : 1, gy = o0[1] >= epicY ? -1 : 1;
                  K.drawPxLine(fxCtx, in0[0] + gx, in0[1] + gy, Math.round(K.lerp(in0[0], o0[0], 0.72)) + gx, Math.round(K.lerp(in0[1], o0[1], 0.72)) + gy, ep < 0.30 ? pal.K3 : pal.K2, 1);
                }
                if (isFullBreak && pFade > 0.38 && (i % 3 !== 1)) {
                  const m0 = midRingPts[i], m1 = midRingPts[ni];
                  K.drawPxLine(fxCtx, m0[0], m0[1], m1[0], m1[1], pal.K0, 1);
                  if (i % 2 === 0) K.drawPxLine(fxCtx, m0[0], m0[1] - 1, m1[0], m1[1] - 1, pal.K2, 1);
                }
              }

              for (let i = 0; i < n; i++) {
                const ni = (i + 1) % n;
                const a = innerPts[i], b = innerPts[ni];
                K.drawPxLine(fxCtx, a[0], a[1], b[0], b[1], pal.K0, 2);
                K.drawPxLine(fxCtx, a[0], a[1], b[0], b[1], ep < 0.42 ? pal.K3 : pal.K2, 1);
                if (toothProfile[i % toothProfile.length] < 0.85) {
                  fxCtx.fillStyle = pal.K3; fxCtx.fillRect(a[0], a[1], 1, 1);
                  if (ep < 0.28 && i % 4 === 0) K.drawPixelSpark(fxCtx, a[0], a[1], 2, pal.K3, pal.K0);
                }
              }
            }

            const sprayP = K.easeOutExpo(K.clamp(ep / 0.72, 0, 1));
            const gravP = ep * ep;
            const spRng = K.makeRng((beat.beatSeed ^ 0x5f3759df) >>> 0);
            const spCount = isFullBreak ? 20 : 14;
            for (let s = 0; s < spCount; s++) {
              const cone = (spRng() - 0.5) * 1.50;
              const ang = (snapDir > 0 ? 0 : Math.PI) + cone;
              const spd = ((isFullBreak ? 34 : 24) + spRng() * 54) * moveScale;
              const startX = epicX + snapDir * (2 + Math.floor(spRng() * 5));
              const startY = epicY + Math.round((spRng() - 0.5) * 14 * moveScale);
              const px = Math.round(startX + Math.cos(ang) * spd * sprayP);
              const py = Math.round(startY + Math.sin(ang) * spd * 0.56 * sprayP + gravP * 14 * moveScale);
              if (px < 1 || px > vw - 2 || py < 1 || py > vh - 2) continue;
              const isNeedle = (s % 3 !== 0);
              if (isNeedle) {
                const len = (s % 2 === 0) ? 4 : 3;
                const tx = K.clamp(Math.round(px + Math.cos(ang) * len), 1, vw - 2);
                const ty = K.clamp(Math.round(py + Math.sin(ang) * len), 1, vh - 2);
                K.drawPxLine(fxCtx, px, py + 1, tx, ty + 1, pal.K0, 1);
                K.drawPxLine(fxCtx, px, py, tx, ty, (s % 2 === 0) ? pal.K3 : pal.K2, 1);
              } else {
                fxCtx.fillStyle = pal.K0; fxCtx.fillRect(px - 1, py - 1, 4, 3);
                fxCtx.fillStyle = pal.K2; fxCtx.fillRect(px, py, 2, 1);
                fxCtx.fillStyle = pal.K3; fxCtx.fillRect(px + (snapDir > 0 ? 1 : 0), py, 1, 1);
              }
            }
          } else {
            const vBand = Math.max(3, Math.round((isTrueEmph ? 9 : 7) * (metrics.scaleY || moveScale)));
            const hBand = Math.max(4, Math.round(10 * (metrics.scaleX || moveScale)));
            const dLv = Math.max(2, Math.round(fp * 9));
            K.fillBayer(fxCtx, 0, 0, vw, vBand, dLv, eTone.dark);
            K.fillBayer(fxCtx, 0, vh - vBand, vw, vBand, dLv, eTone.dark);
            K.fillBayer(fxCtx, 0, vBand, hBand, vh - vBand * 2, dLv, eTone.dark);
            K.fillBayer(fxCtx, vw - hBand, vBand, hBand, vh - vBand * 2, dLv, eTone.dark);

            const barH = Math.max(2, Math.round((isTrueEmph ? 6 : 5) * (metrics.scaleY || 1) * K.easeOutCubic(Math.min(1, fp * 1.8))));
            if (isTrueEmph || isHeavyEmph) {
              fxCtx.fillStyle = pal.K0;
              fxCtx.fillRect(0, 0, vw, barH);
              fxCtx.fillRect(0, vh - barH, vw, barH);
              fxCtx.fillStyle = ep < 0.35 ? pal.K3 : subTone.mid;
              fxCtx.fillRect(0, barH, vw, 1);
              fxCtx.fillRect(0, vh - barH - 1, vw, 1);
            }
            if (isTrueEmph) {
              const sweepShift = Math.round(ep * 28);
              K.fillBayer(fxCtx, (sweepShift % 16) - 8, barH + 2, vw + 8, 2, Math.max(3, Math.round(fp * 10)), eTone.mid);
              K.fillBayer(fxCtx, -(sweepShift % 16), vh - barH - 4, vw + 16, 2, Math.max(3, Math.round(fp * 10)), eTone.mid);
            }
            if (ep < 0.48) {
              const rimCol = ep < 0.22 ? pal.K3 : eTone.hi;
              fxCtx.fillStyle = rimCol;
              fxCtx.fillRect(0, 0, vw, 1); fxCtx.fillRect(0, vh - 1, vw, 1);
              fxCtx.fillRect(0, 0, 2, vh); fxCtx.fillRect(vw - 2, 0, 2, vh);
            }
          }

          if (!isHd || isExecuteEmph || isBreakEmph || isCrit) {
            const maxBr = Math.min(Math.round(vw * 0.14), Math.round(vh * 0.32), 22);
            const br = Math.min(maxBr, Math.round((13 + ep * (isExecuteEmph ? 10 : 7)) * moveScale));
            const bLen = isCompactStage ? 4 : (isExecuteEmph ? 6 : 5);
            const brRim = isHd ? (eTone.rim || pal.K0) : pal.K0;
            const drawCornerBracket = (rawBx, rawBy, sx, sy) => {
              const bx = K.clamp(Math.round(rawBx), bLen + 1, vw - bLen - 2);
              const by = K.clamp(Math.round(rawBy), bLen + 1, vh - bLen - 2);
              fxCtx.fillStyle = brRim;
              fxCtx.fillRect(bx - (sx > 0 ? 1 : bLen), by - 1, bLen + 2, 3);
              fxCtx.fillRect(bx - 1, by - (sy > 0 ? 1 : bLen), 3, bLen + 2);
              fxCtx.fillStyle = isHd ? (ep < 0.35 ? pal.K3 : eTone.hi) : ((isExecuteEmph || isBreakEmph) ? (ep < 0.35 ? pal.K3 : pal.K2) : (ep < 0.30 ? pal.K3 : eTone.hi));
              fxCtx.fillRect(bx - (sx > 0 ? 0 : bLen - 1), by, bLen, 1);
              fxCtx.fillRect(bx, by - (sy > 0 ? 0 : bLen - 1), 1, bLen);
            };
            drawCornerBracket(defPos.x - br, cy - br, 1, 1);
            drawCornerBracket(defPos.x + br, cy - br, -1, 1);
            drawCornerBracket(defPos.x - br, cy + br, 1, -1);
            drawCornerBracket(defPos.x + br, cy + br, -1, -1);
          }
        }
        renderWindup(fxCtx, vw, rec.windup, windP, beat, fxCoord, pal, tone, sc);
        if (beat.isActiveSkill && windP > 0.05 && windP < 1) {
          evalConvergeMotes(fxCtx, fxCoord.fromX, fxCoord.fromY - 22, windP, 10, beat.beatSeed ^ 0x51a, pal, ctx5.worldDomain === 'fantasy' ? tone : pal.GOLD, Math.round(14 * sc));
        }

        if (beat.isMultiHit && !isNoHit && !beat.fullAbsorb && !beat.isSelf && !beat.isAssist) {
          const marks = [hitCut - 0.08, hitCut + 0.08, hitCut + 0.24].map(v => K.clamp(v, 0.16, 0.78));
          marks.forEach((m, k) => {
            const mp = (beatT >= m && beatT <= m + 0.24) ? K.clamp((beatT - m) / 0.24, 0, 1) : -1;
            if (mp >= 0) {
              const subFx = { fromX: fxCoord.fromX, fromY: fxCoord.fromY, targetX: fxCoord.targetX + (k - 1) * 5, targetY: fxCoord.targetY + (k % 2 === 0 ? -3 : 4) };
              renderTrajectoryWithMaterial(fxCtx, vw, rec.trajectory, rec.material, mp, 1, beat, subFx, pal, tone, sc * (k === marks.length - 1 ? 1.04 : 0.78), k === marks.length - 1 && (isHeavy || isCrit), false, vfxOverlays);
              renderImpact(fxCtx, rec.impact, rec.material, mp, beat, subFx, pal, tone, sc * (k === marks.length - 1 ? 1.0 : 0.82), k === marks.length - 1 && (isHeavy || isCrit));
            }
          });
          renderAftermath(fxCtx, rec.aftermath, beatT >= hitCut ? (beatT - hitCut) * 1.05 : -1, beat, fxCoord, pal, tone, I.debris);
        } else {
          const targets = (beat.isAoe && targetPositions.length > 1) ? targetPositions : [{ x: fxCoord.targetX, y: fxCoord.targetY, delay: 0 }];
          targets.forEach((tp, idx) => {
            const tShift = beatT - (tp.delay || 0);
            const actP = (tShift >= hitCut - 0.02 && tShift <= hitCut + cad.actDur) ? K.clamp((tShift - (hitCut - 0.02)) / cad.actDur, 0, 1) : -1;
            const impAge = tShift >= hitCut ? (tShift - hitCut) * 1.05 : -1;
            const subFx = { fromX: fxCoord.fromX, fromY: fxCoord.fromY, targetX: tp.x, targetY: tp.y };
            renderTrajectoryWithMaterial(fxCtx, vw, rec.trajectory, rec.material, actP, preP, beat, subFx, pal, tone, targets.length > 1 ? sc * 0.88 : sc, isHeavy || isCrit, isNoHit, vfxOverlays);
            if (!isNoHit && !beat.fullAbsorb && !beat.isSelf && !beat.isAssist) {
              renderImpact(fxCtx, rec.impact, rec.material, actP, beat, subFx, pal, tone, targets.length > 1 ? sc * 0.88 : sc, (isHeavy || isCrit) && idx === 0);
            }
            renderAftermath(fxCtx, rec.aftermath, impAge, beat, subFx, pal, tone, (isNoHit || beat.fullAbsorb || beat.isSelf || beat.isAssist || beat.isControl) ? 0 : Math.floor(I.debris / targets.length));
          });
        }
        drawDefenseOverlayVfx(fxCtx, beat, beatT, hitCut, fxCoord, pal);
      }
    }
    K.drawWeather(fxCtx, vw, vh, ctx5.weather, tSec, ctl5.seed, pal, ctl5.perfTier);

    // 原生像素层 HUD（集群 XN 角标 + 像素点阵数值/5x5徽记 + 像素封缄印，全部安全区夹紧）
    const hudRim = isHd && pal.hd2d ? pal.hd2d.outline : pal.K0;
    for (const item of drawQueue) {
      if (!item.u.isSwarm || item.hp <= 0) continue;
      const liveCnt = Math.max(1, Math.ceil((item.hp / Math.max(1, item.u.maxHp)) * Math.max(3, item.u.countMax)));
      const isCol = item.u.swarmState === 'collapsed' || (item.hp / Math.max(1, item.u.maxHp)) <= 0.35;
      const tag = `X${liveCnt}`;
      const tw = K.measurePixelText(tag, 1) + 4;
      const uHalfW = item.pos.halfW || getUnitHalfWidth(item.u, isCompactStage);
      const drawX = clampUnitX(item.pos.x + item.pose.dx, uHalfW);
      const bx = K.clamp(Math.round(drawX + (item.u.side === 'foe' ? 6 : -14)), 2, vw - tw - 2);
      const by = Math.max(10, Math.round(item.pos.y - (isCompactStage ? 42 : 47) + item.pose.liftY));
      fxCtx.fillStyle = hudRim; fxCtx.fillRect(bx - 1, by - 1, tw + 2, 9);
      fxCtx.fillStyle = isCol ? pal.RED.mid : pal.GOLD.mid; fxCtx.fillRect(bx, by, tw, 1); fxCtx.fillRect(bx, by + 6, tw, 1);
      fxCtx.fillStyle = hudRim; fxCtx.fillRect(bx, by + 1, tw, 5);
      K.drawPixelText(fxCtx, tag, bx + tw / 2, by + 3.5, isCol ? pal.RED.hi : pal.GOLD.hi, isCol ? pal.RED.mid : pal.K3, hudRim, 1, 'center');
    }

    if (inActive && beatT >= hitCut && beatT <= 0.94) {
      const popT = K.clamp((beatT - hitCut) / 0.48, 0, 1);
      const lift = Math.round(popT < 0.24 ? K.easeOutExpo(popT / 0.24) * 8 : (8 - K.easeInQuad((popT - 0.24) / 0.76) * 2));
      const px = K.clamp(Math.round(defPos.x), Math.max(20, safeBox.x0 + 14), Math.min(vw - 20, safeBox.x1 - 14));
      const minDmgY = isNarrowStage ? 21 : 19;
      const py = K.clamp(Math.round(defPos.y - (isNarrowStage ? 39 : 46) - lift), minDmgY, vh - 14);

      if (beat.isMultiHit && !isNoHit && !beat.fullAbsorb && !beat.isSelf && !beat.isAssist && beat.multiParts.length > 1) {
        const marks = [hitCut - 0.08, hitCut + 0.08, hitCut + 0.24].map(v => K.clamp(v, 0.16, 0.78));
        marks.forEach((mk, k) => {
          if (beatT < mk || beatT > mk + 0.34) return;
          const pt = K.clamp((beatT - mk) / 0.34, 0, 1);
          const isLastHit = k === marks.length - 1;
          const mx = K.clamp(Math.round(defPos.x + (k - 1) * Math.round(10 * moveScale)), 18, vw - 18);
          const my = K.clamp(Math.round(defPos.y - 38 - k * 4 - Math.sin(pt * Math.PI) * 5), minDmgY, vh - 12);
          K.drawPixelText(fxCtx, `-${beat.multiParts[k]}`, mx, my, pal.K3, isLastHit ? pal.GOLD.hi : tone.mid, hudRim, isLastHit && !isCompactStage ? 2 : 1, 'center');
        });
      } else if (beat.spawnedHazard && beat.dmg === 0) {
        K.drawPixelSeal(fxCtx, 'FIELD', px, py, popT, pal, pal.GOLD);
      } else if (beat.isControl) {
        K.drawPixelIcon5(fxCtx, 'cc', px - 13, py - 2, pal.K3, pal.GOLD.hi, hudRim);
        K.drawPixelText(fxCtx, 'LOCK', px + 4, py, pal.K3, pal.GOLD.hi, hudRim, 1, 'center');
      } else if (beat.defenseEvent === 'warp_apply') {
        K.drawPixelIcon5(fxCtx, 'warp', px - 13, py - 2, pal.K3, pal.VIOLET.hi, hudRim);
        K.drawPixelText(fxCtx, 'WARP', px + 4, py, pal.K3, pal.VIOLET.hi, hudRim, 1, 'center');
      } else if (beat.defenseEvent === 'support_shield') {
        K.drawPixelIcon5(fxCtx, 'shield', px - 13, py - 2, pal.K3, pal.CYAN.hi, hudRim);
        K.drawPixelText(fxCtx, `+${beat.dmg}`, px + 4, py, pal.K3, pal.CYAN.hi, hudRim, 1, 'center');
      } else if (beat.defenseEvent === 'support_heal') {
        K.drawPixelIcon5(fxCtx, 'heal', px - 13, py - 2, pal.K3, pal.GREEN.hi, hudRim);
        K.drawPixelText(fxCtx, `+${beat.dmg}`, px + 4, py, pal.K3, pal.GREEN.hi, hudRim, 1, 'center');
      } else if (isMiss) {
        const mLbl = beat.missKind === 'deflect' ? 'GUARD' : (beat.missKind === 'resist' ? 'RESIST' : 'MISS');
        const mCol = beat.missKind === 'deflect' ? pal.GOLD.hi : (beat.missKind === 'resist' ? pal.CYAN.hi : pal.K2);
        K.drawPixelText(fxCtx, mLbl, px, py, pal.K3, mCol, hudRim, 1, 'center');
      } else if (beat.outcome === 'fumble') {
        K.drawPixelText(fxCtx, 'FAIL', px, py, pal.K3, pal.RED.mid, hudRim, 1, 'center');
      } else if (beat.fullAbsorb) {
        K.drawPixelIcon5(fxCtx, 'shield', px - 13, py - 2, pal.K3, pal.CYAN.hi, hudRim);
        K.drawPixelText(fxCtx, `-${beat.shieldAbsorb || beat.vehicleAbsorb}`, px + 4, py, pal.CYAN.hi, pal.CYAN.mid, hudRim, 1, 'center');
      } else if (beat.dmg > 0) {
        const numStr = `-${beat.dmg}`;
        const bigScale = (!isCompactStage && (isCrit || I.tier >= 3 || beat.shieldBroken)) ? 2 : 1;
        if (isCrit && popT < 0.45) {
          K.drawPixelSpark(fxCtx, px, py, Math.round(9 * moveScale * (1 - popT)), pal.GOLD.hi, hudRim);
        }
        if (beat.trueDmg) K.drawPixelIcon5(fxCtx, 'true_d', px - Math.round(K.measurePixelText(numStr, bigScale) / 2) - 8, py - 2, pal.K3, pal.VIOLET.hi, hudRim);
        else if (isCrit) K.drawPixelIcon5(fxCtx, 'crit', px - Math.round(K.measurePixelText(numStr, bigScale) / 2) - 8, py - 2, pal.K3, pal.GOLD.hi, hudRim);
        K.drawPixelText(fxCtx, numStr, px, py, pal.K3, beat.trueDmg ? pal.VIOLET.hi : ((isCrit || I.tier >= 2) ? pal.GOLD.hi : tone.hi), hudRim, bigScale, 'center');
      } else {
        K.drawPixelText(fxCtx, 'FX', px, py, pal.K3, tone.hi, hudRim, 1, 'center');
      }

      if (beatT >= hitCut + 0.16) {
        const sp = K.clamp((beatT - (hitCut + 0.16)) / 0.24, 0, 1);
        const sealY = Math.round(vh * 0.48);
        if (beat.killed) K.drawPixelSeal(fxCtx, beat.zeroHpBehavior === 'downed' ? 'DOWN' : 'KO', vw * 0.5, sealY, sp, pal, tone);
        else if (beat.vehicleBroken) K.drawPixelSeal(fxCtx, 'ARMOR', vw * 0.5, sealY, sp, pal, pal.GOLD);
        else if (beat.shieldBroken) K.drawPixelSeal(fxCtx, 'BREAK', vw * 0.5, sealY, sp, pal, pal.CYAN);
        else if (beat.trueDmg) K.drawPixelSeal(fxCtx, isCrit ? 'TRUE CRIT' : 'TRUE', vw * 0.5, sealY, sp, pal, pal.VIOLET);
        else if (isCrit) K.drawPixelSeal(fxCtx, 'CRIT', vw * 0.5, sealY, sp, pal, pal.GOLD);
      }
    }

    // === 主画布 7 层合批：背景/立牌 -> 02 骨骼/木牌 CQ 角色 -> 前景刀光/元素特效/像素飘字 -> 八方暗角聚光 -> 清晰 HUD ===
    const { w, h } = rect, dw = vw * 2, dh = vh * 2, ox = Math.floor((w - dw) / 2), oy = Math.floor((h - dh) / 2);
    const mainSafeRect = { x0: ox + 2, y0: oy + 16, x1: ox + dw - 2, y1: oy + dh - 2 };
    ctx.fillStyle = pal.K0; ctx.fillRect(0, 0, w, h);
    ctx.save(); ctx.translate(shakeX * 2, shakeY * 2); ctx.imageSmoothingEnabled = false;
    ctx.drawImage(vCanvas, 0, 0, vw, vh, ox, oy, dw, dh);
    if (bankOverlays.length > 0) {
      for (const ov of bankOverlays) {
        try {
          const sx = ox + ov.slotX * 2, sy = oy + ov.slotY * 2;
          // 全彩 HD-2D 模式下默认允许工坊角色大件在安全区内自然“破框”溢出立牌顶沿
          const allowOverflow = Boolean(ov.entry.meta?.overflow) || Boolean(ov.isHd);
          ctx.save();
          if (!allowOverflow) {
            ctx.beginPath();
            ctx.rect(sx, sy, 40, 40);
            ctx.clip();
          }
          const _sprPhase = ov.downed ? 'downed' : (ov.hitFlash ? 'hit' : (ov.strikeKick > 0.05 ? 'attack' : 'idle'));
          const _sprProg = ov.downed ? 1 : (ov.hitFlash ? 0.25 : K.clamp(ov.strikeKick || 0, 0, 1));
          const maxBox = allowOverflow ? (isCompactStage ? 46 : 56) : 38;
          ov.entry.drawSprite(ctx, sx + 20, sy + 39, pal, ov.tone, {
            tSec, phase: _sprPhase, progress: _sprProg,
            breath: ov.breath || 0, strikeKick: ov.strikeKick || 0
          }, { maxDrawW: maxBox, maxDrawH: maxBox, hitFlash: ov.hitFlash, flipX: ov.isFoe, integerSnap: true, safeRect: allowOverflow ? mainSafeRect : null });
          ctx.restore();
        } catch (_) {}
      }
    }
    if (procOverlays.length > 0) {
      for (const ov of procOverlays) {
        try {
          drawProcCqRigOverlay(ctx, ox, oy, ov, pal, mainSafeRect);
        } catch (_) {}
      }
    }
    if (_fxLayerCv && fxCtx !== vCtx) {
      ctx.drawImage(_fxLayerCv, 0, 0, vw, vh, ox, oy, dw, dh);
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

    // === Layer 6：八方旅人式电影暗角聚光（聚焦受击点，中心透明绝不糊脸，彻底无上下黑边） ===
    if (isHd && hd2dSpotCfg && hd2dSpotCfg.strength > 0.01) {
      drawHd2dImpactSpotlight(
        ctx, w, h,
        ox + hd2dSpotCfg.vx * 2 + shakeX * 2,
        oy + hd2dSpotCfg.vy * 2 + shakeY * 2,
        hd2dSpotCfg.strength,
        hd2dSpotCfg.accentHex,
        pal
      );
    }

    // === Layer 7：高可读战况 HUD 层 ===
    ctx.save(); ctx.translate(shakeX, shakeY);
    const initTag = ctx5.round.initiativeLabel ? ` · ${ctx5.round.initiativeLabel}` : '';
    const cornerTxt = isNarrowStage
      ? `${ctx5.round.roundTag} // ${ros5.allies.length}V${ros5.foes.length}${initTag}`
      : `${ctx5.round.roundTag} // ${ros5.allies.length}V${ros5.foes.length} · ${ctx5.worldDomainLabel}${initTag}`;
    const leftBadgeMaxW = Math.max(84, Math.floor(w * (isNarrowStage ? 0.52 : 0.62)));
    const rightMetaMaxW = Math.max(54, Math.floor(w * (isNarrowStage ? 0.40 : 0.34)));
    K.drawCornerBadge(ctx, cornerTxt, pal, tone, leftBadgeMaxW);
    K.drawComicText(ctx, `${ctx5.biomeLabel}·${ctx5.indoor ? '室内' : ctx5.atmoLabel}·${ctx5.weatherLabel}`, w - 6, 10, isHd ? pal.K3 : pal.K2, pal.K0, 'right', (isNarrowStage ? '700 8px' : '700 8.5px') + ' "JetBrains Mono","PingFang SC",monospace', 2.2, rightMetaMaxW);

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

    return {
      adapterLabel: ctx5.adapterLabel,
      worldDomainLabel: ctx5.worldDomainLabel,
      beatIdx, beatNum: beatIdx + 1, beatTotal: totalBeats, inActive, postImpact, snap, activeHazards,
      move: beat.move, weaponLabel: rec.weaponVariantLabel || beat.weaponVariantLabel || beat.weaponLabel, toneKey: beat.toneKey, actionTopology: beat.actionTopology,
      statusTag: beat.spawnedHazard ? beat.spawnedHazard.label : (beat.isControl ? beat.controlLabel : (beat.isAssist ? '友方支援' : I.label)),
      recipeLabels: rec.labels, routeTier: beat.routeTier || ''
    };
  }

  const clearCache = () => {
    K.clearBackdropCache();
    _procRigCache.clear();
    K.releaseCanvas(_fxLayerCv); _fxLayerCv = null;
    K.releaseCanvas(_cqScratchCv); _cqScratchCv = null;
    _cqScratchImgData = null; _cqScratchW = 0; _cqScratchH = 0;
    if (_cqAssetRenderer) { try { if (typeof _cqAssetRenderer.dispose === 'function') _cqAssetRenderer.dispose(); } catch (_) {} _cqAssetRenderer = null; }
  };
  return { BIOME_KEYS, LABELS, CADENCE_PROFILES, createNonRepeatingDeck, normalizeData, getDurationMs, getPreviewMs, getTriggers, renderFrame, clearCache };
})(MONO_KERNEL, COMBAT_VFX_EXT, MVU_COMBAT_PARSER, WORLD_ADAPTERS, typeof ATOMIC_UTILS !== 'undefined' ? ATOMIC_UTILS : null);