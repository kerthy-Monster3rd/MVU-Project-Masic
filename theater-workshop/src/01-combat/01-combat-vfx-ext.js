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
  const icx = Math.round(cx), gy = Math.round(groundY);
  const env = prog < 0.22 ? easeOutExpo(prog / 0.22) : (prog > 0.68 ? (1 - (prog - 0.68) / 0.32) : 1);
  if (env <= 0.14) return;
  const frame = Math.floor(prog * 12 + (seed & 7)) % 4;
  const fireRamp = (pal.ELEM_RAMPS && pal.ELEM_RAMPS.fire) || { core: pal.K3, hi: (coreTone || pal.GOLD).hi, mid: tone.mid, dark: tone.dark, outline: pal.K0 };
  const outCol = fireRamp.outline || (pal.OUTLINE && pal.OUTLINE.warm) || pal.K0;

  const drawClassicFlame = (fx, fBaseY, fh, fw, tipShift) => {
    const h = Math.max(5, Math.round(fh)), w = Math.max(2, Math.round(fw));
    for (let r = 0; r < h; r++) {
      const t = r / Math.max(1, h - 1);
      const profile = t < 0.28 ? (0.72 + (t / 0.28) * 0.28) : Math.pow(1 - (t - 0.28) / 0.72, 0.82);
      const hw = Math.max(0, Math.round(w * profile));
      const ox = Math.round(fx + (t > 0.45 ? tipShift * ((t - 0.45) / 0.55) : 0));
      const py = fBaseY - r;
      vCtx.fillStyle = outCol; vCtx.fillRect(ox - hw - 1, py, hw * 2 + 3, 1);
      vCtx.fillStyle = t > 0.72 ? fireRamp.dark : fireRamp.mid; vCtx.fillRect(ox - hw, py, hw * 2 + 1, 1);
      const midW = Math.max(0, Math.round(hw * 0.68));
      if (t < 0.74 && midW >= 1) {
        vCtx.fillStyle = fireRamp.hi; vCtx.fillRect(ox - midW, py, midW * 2 + 1, 1);
      }
      const hiW = Math.max(0, Math.round(hw * 0.38));
      if (t < 0.46 && hiW >= 1) {
        vCtx.fillStyle = fireRamp.core; vCtx.fillRect(ox - hiW, py, hiW * 2 + 1, 1);
      }
    }
    vCtx.fillStyle = outCol; vCtx.fillRect(fx - w, fBaseY + 1, w * 2 + 1, 1);
  };

  const baseH = Math.min(20, Math.max(11, Math.round(maxH * 0.72 * env)));
  const baseW = Math.min(7, Math.max(4, Math.round(baseHalfW * 0.85 * env)));
  const tL = frame % 2 === 0 ? -2 : -1, tC = (frame === 1 ? 1 : (frame === 3 ? -1 : 0)), tR = frame % 2 === 0 ? 1 : 2;
  drawClassicFlame(icx - baseW - 1, gy - 1, baseH * 0.68, baseW * 0.70, tL);
  drawClassicFlame(icx + baseW + 1, gy - 1, baseH * 0.74, baseW * 0.72, tR);
  drawClassicFlame(icx, gy, baseH, baseW, tC);
  if (env > 0.35) {
    for (const [k, ox] of [[0, -4], [1, 4]]) {
      const ep = (prog * 1.8 + k * 0.45) % 1;
      const ex = icx + ox + (k === 0 ? tL : tR), ey = Math.round(gy - baseH - 2 - ep * 8);
      vCtx.fillStyle = outCol; vCtx.fillRect(ex - 1, ey - 1, 4, 4);
      vCtx.fillStyle = k === 0 ? fireRamp.hi : fireRamp.core; vCtx.fillRect(ex, ey, 2, 2);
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
  const minX = dir > 0 ? Math.max(-irx - 4, -Math.round(irx * 0.38)) : (-irx - 4), maxX = dir < 0 ? Math.min(irx + 4, Math.round(irx * 0.38)) : (irx + 4);
  const dissolve = prog > 0.56 ? (prog - 0.56) / 0.44 : 0;
  const outerShift = dir * (isCrit ? 3.8 : 2.7), innerShift = dir * (isCrit ? -4.5 : -3.3);
  const invRx = 1 / irx, invRy = 1 / iry, invInRx = 1 / (irx * 0.76), invInRy = 1 / (iry * 0.86);
  const coreCol = tone.core || pal.K3;
  const outCol = tone.outline || (pal.OUTLINE && pal.OUTLINE.ink) || pal.K0;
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
          // 4 阶 CQ Smear：领锋白核(core) -> 高光带(hi) -> 固有色带(mid) -> 冷暗拖尾(dark/outline)
          if (dOut > 0.84) vCtx.fillStyle = isCrit ? coreCol : (bv > 0.25 ? tone.hi : tone.mid);
          else if (dIn < 0.96) vCtx.fillStyle = bv > 0.42 ? tone.dark : outCol;
          else if (dOut > 0.62) vCtx.fillStyle = coreCol;
          else if (dOut > 0.42) vCtx.fillStyle = tone.hi;
          else vCtx.fillStyle = tone.mid;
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

  // Pass 1：居中黑墨描边（木刻高反差轮廓）
  for (let i = 0; i < drawSegs; i++) {
    if (!segAlive(i)) continue;
    const a = pts[i], b = pts[i + 1];
    drawCenteredPxLine(vCtx, a.x, a.y, b.x, b.y, pal.K0, inkW);
  }
  for (const br of branches) {
    drawCenteredPxLine(vCtx, br[0].x, br[0].y, br[1].x, br[1].y, pal.K0, 3);
    drawCenteredPxLine(vCtx, br[1].x, br[1].y, br[2].x, br[2].y, pal.K0, 2);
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

  // Pass 3：1px 炽白电芯 + 锐利微星芒（告别僵硬 5×5 大方块）
  for (let i = 0; i < drawSegs; i++) {
    if (!segAlive(i)) continue;
    const a = pts[i], b = pts[i + 1];
    if (fadeP < 0.65) drawCenteredPxLine(vCtx, a.x, a.y, b.x, b.y, pal.K3, 1);
    // 仅在折角处点缀轻盈 1px 亮尖或 2px 十字电星
    if (i > 0 && isPeak && (i % 2 === 1)) {
      vCtx.fillStyle = pal.K3;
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
    drawPixelSpark(vCtx, head.x, head.y, isHeavy ? 4 : 3, pal.K3, pal.K0);
  } else if (isPeak && !opts.noEndSpark) {
    const tail = pts[pts.length - 1];
    drawPixelSpark(vCtx, tail.x, tail.y, isHeavy ? 4 : 2, p < 0.40 ? pal.K3 : tone.hi, pal.K0);
  }
  if (fadeP > 0.15) {
    for (let s = 0; s < (isHeavy ? 5 : 3); s++) {
      const pt = pts[1 + Math.floor(rng() * Math.max(1, pts.length - 2))];
      const sx = pt.x + Math.round((rng() - 0.5) * 10);
      const sy = pt.y + Math.round((rng() - 0.5) * 10);
      vCtx.fillStyle = pal.K0; vCtx.fillRect(sx - 1, sy - 1, 3, 3);
      vCtx.fillStyle = (s % 2 === 0) ? pal.K3 : tone.hi; vCtx.fillRect(sx, sy, 1, 1);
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
  const iceRamp = (pal.ELEM_RAMPS && pal.ELEM_RAMPS.ice) || { core: pal.K3, hi: tone.hi, mid: tone.mid, dark: tone.dark, outline: pal.K0 };
  const outCol = iceRamp.outline || (pal.OUTLINE && pal.OUTLINE.cool) || pal.K0;
  const drawSingleCrystal = (bx, gy, ch, cw, ct) => {
    if (ch < 3) return;
    for (let r = 0; r < ch; r++) {
      const t = r / ch, span = Math.max(0, Math.round(cw * (1 - t))), cx = Math.round(bx + ct * t), py = Math.round(gy - r);
      vCtx.fillStyle = outCol; vCtx.fillRect(cx - span - 1, py, 1, 1); vCtx.fillRect(cx + span + 1, py, 1, 1);
      for (let dx = -span; dx <= span; dx++) {
        vCtx.fillStyle = (dx === -span && r > 2 && r < ch - 2) ? iceRamp.core : (dx < 0 ? iceRamp.hi : (dx === 0 ? iceRamp.mid : iceRamp.dark));
        vCtx.fillRect(cx + dx, py, 1, 1);
      }
    }
    const tipX = Math.round(bx + ct), tipY = Math.round(gy - ch);
    vCtx.fillStyle = outCol; vCtx.fillRect(tipX - 1, tipY - 1, 3, 2);
    vCtx.fillStyle = iceRamp.core; vCtx.fillRect(tipX, tipY, 1, 1);
  };
  fillBayer(vCtx, Math.round(baseX - 10), Math.round(groundY - 2), 20, 3, 9, iceRamp.dark);
  drawSingleCrystal(baseX - 6, groundY, Math.round(h * 0.62), Math.max(2, halfW - 1), -3);
  drawSingleCrystal(baseX + 6, groundY, Math.round(h * 0.56), Math.max(2, halfW - 1), 4);
  drawSingleCrystal(baseX, groundY, h, halfW, tilt);
  if (h >= 10) drawPixelSpark(vCtx, Math.round(baseX + tilt * 0.7), Math.round(groundY - h * 0.72), 2, iceRamp.core, outCol);
}

function vfxHexToRgba(hex, alpha) {
  const s = String(hex || '#181425').replace('#', '');
  const r = parseInt(s.slice(0, 2), 16) || 24;
  const g = parseInt(s.slice(2, 4), 16) || 20;
  const b = parseInt(s.slice(4, 6), 16) || 37;
  return `rgba(${r},${g},${b},${clamp(alpha, 0, 1).toFixed(3)})`;
}

// Layer 3 · HD-2D 自然氛围光与地平过渡光（含蓄力/施法局部光环，彻底替代旧示波器）
function drawHd2dAtmosphere(vCtx, vw, vh, horizonY, ctx5, tSec, pal, focusCfg) {
  const atmoKey = ctx5 && ctx5.atmo ? ctx5.atmo : 'night';
  const dio = pal && pal.DIORAMA && pal.DIORAMA.atmo ? (pal.DIORAMA.atmo[atmoKey] || pal.DIORAMA.atmo.night) : null;
  const hazeHex = (dio && dio.haze) || pal.K2;
  const breath = 0.78 + 0.22 * Math.sin(tSec * 2.1);

  vCtx.save();
  // 1) 地平线自然呼吸薄雾带（极低透明度，柔和分离远景与中前景立牌）
  vCtx.fillStyle = vfxHexToRgba(hazeHex, 0.11 * breath);
  vCtx.fillRect(0, Math.max(2, horizonY - 4), vw, 4);
  vCtx.fillStyle = vfxHexToRgba(hazeHex, 0.08 * breath);
  vCtx.fillRect(0, horizonY, vw, 4);

  // 2) 局部战斗情绪过渡光（前摇蓄力/治疗/护盾/命中时，在焦点脚下与身后投射柔和椭圆自然光，绝不画横向波浪线）
  const cfg = focusCfg || null;
  if (cfg && cfg.active && typeof cfg.focusX === 'number') {
    const fx = Math.round(cfg.focusX);
    const fy = Math.round(cfg.focusY || (horizonY + 12));
    const colHex = (cfg.ramp && cfg.ramp.hi) || (cfg.tone && cfg.tone.hi) || pal.GOLD.hi;
    const midHex = (cfg.ramp && cfg.ramp.mid) || (cfg.tone && cfg.tone.mid) || pal.GOLD.mid;
    const pow = clamp(cfg.intensity || 0.5, 0.15, 1.0);
    // 地面自然受光椭圆
    const rx = Math.round(15 + pow * 14);
    const ry = 4;
    const al = 0.16 * pow * (0.85 + 0.15 * Math.sin(tSec * 7.5));
    vCtx.fillStyle = vfxHexToRgba(midHex, al);
    for (let dy = -ry; dy <= ry; dy++) {
      const span = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / ((ry + 0.4) * (ry + 0.4)))));
      if (span > 0) vCtx.fillRect(fx - span, fy - 2 + dy, span * 2, 1);
    }
    // 蓄力/支援施法局部像素光环（紧贴脚底与身后）
    if (cfg.mode === 'windup' || cfg.mode === 'support') {
      const ringR = Math.round(11 + (cfg.windP || 0.5) * 9);
      const ringY = fy - 1;
      vCtx.fillStyle = vfxHexToRgba(colHex, 0.45 * pow);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + tSec * 2.4;
        const px = Math.round(fx + Math.cos(a) * ringR);
        const py = Math.round(ringY + Math.sin(a) * 3);
        vCtx.fillRect(px, py, 2, 1);
      }
    }
  }
  vCtx.restore();
}

// Layer 6a · 暴击/破盾/斩杀 4 阶属性碎晶与双层爆环（虚拟像素层，彻底替代旧单色碎屏玻璃）
function drawElementalShatterShards(vCtx, vw, vh, epicX, epicY, dir, ep, seed, moveScale, ramp, isExecute) {
  const r = ramp || { core: '#fffdf2', hi: '#ffe57f', mid: '#e0a238', dark: '#8a5223', outline: '#1e162b' };
  const outCol = r.outline || '#1e162b';
  const ringP = easeOutExpo(clamp(ep / 0.55, 0, 1));
  if (ep < 0.58) {
    const r1 = Math.round((8 + ringP * (isExecute ? 24 : 18)) * moveScale);
    drawShockRing(vCtx, epicX, epicY, r1, r.hi, r.mid, 2);
    if (isExecute && ep > 0.08) {
      const r2 = Math.round((4 + ringP * 14) * moveScale);
      drawShockRing(vCtx, epicX, epicY, r2, r.core, r.hi, 1);
    }
  }
  if (ep < 0.30) {
    drawPixelSpark(vCtx, epicX, epicY, Math.round((isExecute ? 10 : 7) * moveScale * (1 - ep / 0.30)), r.core, outCol);
  }
  // 向冲击方向迸射的 4 阶菱形属性碎晶
  const sprayP = easeOutExpo(clamp(ep / 0.78, 0, 1));
  const gravP = ep * ep;
  const spRng = makeRng((seed ^ 0x5f3759df) >>> 0);
  const count = isExecute ? 18 : 12;
  for (let s = 0; s < count; s++) {
    const cone = (spRng() - 0.5) * 1.85;
    const ang = (dir > 0 ? 0 : Math.PI) + cone;
    const spd = ((isExecute ? 28 : 20) + spRng() * 42) * moveScale;
    const px = Math.round(epicX + Math.cos(ang) * spd * sprayP);
    const py = Math.round(epicY + Math.sin(ang) * spd * 0.62 * sprayP + gravP * 12 * moveScale);
    if (px < 2 || px > vw - 3 || py < 2 || py > vh - 3) continue;
    const isBig = (s % 3 === 0);
    vCtx.fillStyle = outCol;
    vCtx.fillRect(px - 1, py - 1, isBig ? 4 : 3, isBig ? 4 : 3);
    vCtx.fillStyle = s % 2 === 0 ? r.mid : r.dark;
    vCtx.fillRect(px, py, isBig ? 2 : 1, isBig ? 2 : 1);
    vCtx.fillStyle = s % 3 === 0 ? r.core : r.hi;
    vCtx.fillRect(px, py, 1, 1);
  }
}

// Layer 6b · 八方旅人式电影暗角聚光 + 克制高潮上下遮幅（主画布层，360x152 窄屏绝不裁切立牌顶冠与血条）
function drawHd2dImpactVignette(ctx, w, h, focusX, focusY, cfg, pal) {
  if (!cfg || cfg.vigAlpha <= 0.01) return;
  const dio = pal && pal.DIORAMA && pal.DIORAMA.atmo ? pal.DIORAMA.atmo.night : null;
  const vigHex = (dio && dio.vigTint) || '#101426';
  const alpha = clamp(cfg.vigAlpha, 0, 0.52);

  ctx.save();
  // 1) 柔和冷暗角聚光（聚焦受击点，中心通透不糊脸）
  const fx = clamp(Math.round(focusX), Math.round(w * 0.15), Math.round(w * 0.85));
  const fy = clamp(Math.round(focusY), Math.round(h * 0.25), Math.round(h * 0.80));
  const innerR = Math.max(24, Math.round(Math.min(w, h) * 0.30));
  const outerR = Math.max(innerR + 24, Math.round(Math.hypot(w, h) * 0.62));
  const grad = ctx.createRadialGradient(fx, fy, innerR, fx, fy, outerR);
  grad.addColorStop(0, vfxHexToRgba(vigHex, 0));
  grad.addColorStop(0.55, vfxHexToRgba(vigHex, alpha * 0.45));
  grad.addColorStop(1, vfxHexToRgba(vigHex, alpha));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // 2) 克制电影上下遮幅（仅暴击/破盾/斩杀高潮触发；360×152px 窄屏限制 <= 6px 绝不挡顶冠与血条）
  if (cfg.letterboxAmt > 0.05) {
    const maxBar = h <= 160 ? 6 : 10;
    const barH = Math.max(2, Math.round(maxBar * clamp(cfg.letterboxAmt, 0, 1)));
    ctx.fillStyle = vfxHexToRgba(vigHex, 0.88);
    ctx.fillRect(0, 0, w, barH);
    ctx.fillRect(0, h - barH, w, barH);
    const rimHex = (cfg.ramp && cfg.ramp.hi) || pal.GOLD.hi;
    ctx.fillStyle = vfxHexToRgba(rimHex, 0.55 * clamp(cfg.letterboxAmt, 0, 1));
    ctx.fillRect(0, barH, w, 1);
    ctx.fillRect(0, h - barH - 1, w, 1);
  }
  ctx.restore();
}


  return {
    drawMaterializedBow, drawMaterializedCrossbow, drawMaterializedFirearm, drawMaterializedStaff,
    drawArrowProjectile, drawCrossbowBolt, drawArcaneBolt,
    drawThrustCone, drawKineticBurst, drawMuzzleScatter,
    drawSmokeBlast, drawFlamePillar, drawWrapShield,
    drawCrescentSmear, drawAngularLightning, drawTetherLash, drawArcLobProjectile,
    drawCqMagicCircle, drawCqBubble, drawCqToxicSplash,
    drawMeleeWeaponSweep, drawHammerWeapon, drawSkyDropWeapon, drawSpellBarrage,
    drawFrostSpike, drawHd2dAtmosphere, drawElementalShatterShards, drawHd2dImpactVignette
  };
})(MONO_KERNEL);
