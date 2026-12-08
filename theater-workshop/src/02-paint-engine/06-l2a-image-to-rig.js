/* ==================== L2a+ · MVU_IMAGE_TO_RIG (v2.3.0-img2rig) ==================== */
/* 纯上层手机图片转 CQPixelEngine v2.1 骨骼 Rig 适配器：核心量化/去背/拆层算法 100% Zero DOM，仅输出标准 2.1 Rig */

const MVU_IMAGE_TO_RIG = ((Engine) => {
  'use strict';

  const CONVERTER_VER = '2.6.0-semantic-6slot';
  const KEY_POOL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function rgbToHex(r, g, b) {
    const h = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
    return `#${h(r)}${h(g)}${h(b)}`;
  }
  function colorDistSq(r1, g1, b1, r2, g2, b2) {
    const dr = r1 - r2, dg = g1 - g2, db = b1 - b2;
    return 0.30 * dr * dr + 0.59 * dg * dg + 0.11 * db * db;
  }

  // 1) 自动边沿泛洪去背（仅移除外圈连通底色，保护主体内部浅色如眼白/衬衣）
  function computeAlphaMask(rgba, w, h, bgMode, tolerance) {
    const n = w * h;
    const mask = new Uint8Array(n);
    let transparentCount = 0;
    for (let i = 0; i < n; i++) {
      if (rgba[i * 4 + 3] >= 128) mask[i] = 1;
      else transparentCount++;
    }
    if (bgMode === 'none') {
      mask.fill(1);
      return mask;
    }
    if (bgMode === 'alpha' || (bgMode === 'auto' && transparentCount > n * 0.05)) {
      return mask;
    }

    // 采样四角外圈颜色作为背景参考色
    const corners = [0, w - 1, (h - 1) * w, (h - 1) * w + (w - 1)];
    const seeds = corners.map(idx => [rgba[idx * 4], rgba[idx * 4 + 1], rgba[idx * 4 + 2]]);
    const tolSq = tolerance * tolerance * 0.9;
    const visited = new Uint8Array(n);
    const queue = new Int32Array(n);
    let head = 0, tail = 0;

    const matchBg = (idx) => {
      const r = rgba[idx * 4], g = rgba[idx * 4 + 1], b = rgba[idx * 4 + 2];
      for (let s = 0; s < seeds.length; s++) {
        if (colorDistSq(r, g, b, seeds[s][0], seeds[s][1], seeds[s][2]) <= tolSq) return true;
      }
      return false;
    };

    const tryEnqueue = (x, y) => {
      const idx = y * w + x;
      if (visited[idx] || !mask[idx]) return;
      if (matchBg(idx)) {
        visited[idx] = 1;
        mask[idx] = 0;
        queue[tail++] = idx;
      }
    };

    for (let x = 0; x < w; x++) { tryEnqueue(x, 0); tryEnqueue(x, h - 1); }
    for (let y = 1; y < h - 1; y++) { tryEnqueue(0, y); tryEnqueue(w - 1, y); }

    while (head < tail) {
      const cur = queue[head++];
      const cx = cur % w, cy = (cur - cx) / w;
      if (cx > 0) tryEnqueue(cx - 1, cy);
      if (cx + 1 < w) tryEnqueue(cx + 1, cy);
      if (cy > 0) tryEnqueue(cx, cy - 1);
      if (cy + 1 < h) tryEnqueue(cx, cy + 1);
    }
    return mask;
  }

  // 2) 确定性颜色聚类量化（无随机抖动，保证同一张图每次转换 100% 一致）
  function quantizeColors(pixels, maxColors) {
    if (!pixels.length) return [];
    const kMax = clamp(Math.round(maxColors || 16), 4, KEY_POOL.length);

    // 先做轻度 4-bit 桶直方图合并，提速并抑制 JPEG 噪点
    const buckets = new Map();
    for (let i = 0; i < pixels.length; i++) {
      const p = pixels[i];
      const key = ((p[0] >> 3) << 10) | ((p[1] >> 3) << 5) | (p[2] >> 3);
      let entry = buckets.get(key);
      if (!entry) { entry = { r: 0, g: 0, b: 0, count: 0 }; buckets.set(key, entry); }
      entry.r += p[0]; entry.g += p[1]; entry.b += p[2]; entry.count++;
    }

    const samples = Array.from(buckets.values()).map(e => [
      e.r / e.count, e.g / e.count, e.b / e.count, e.count
    ]);
    samples.sort((a, b) => b[3] - a[3]);

    if (samples.length <= kMax) {
      return samples.map(s => [Math.round(s[0]), Math.round(s[1]), Math.round(s[2])]);
    }

    // 确定性最远点初始化 (K-Means++ deterministic)
    const centers = [[samples[0][0], samples[0][1], samples[0][2]]];
    while (centers.length < kMax) {
      let bestIdx = -1, bestScore = -1;
      for (let i = 0; i < samples.length; i++) {
        const s = samples[i];
        let minD = Infinity;
        for (let c = 0; c < centers.length; c++) {
          const d = colorDistSq(s[0], s[1], s[2], centers[c][0], centers[c][1], centers[c][2]);
          if (d < minD) minD = d;
        }
        const score = minD * Math.sqrt(s[3]);
        if (score > bestScore) { bestScore = score; bestIdx = i; }
      }
      if (bestIdx < 0) break;
      centers.push([samples[bestIdx][0], samples[bestIdx][1], samples[bestIdx][2]]);
    }

    // 6 轮加权 K-Means 收敛
    for (let iter = 0; iter < 6; iter++) {
      const sums = centers.map(() => [0, 0, 0, 0]);
      for (let i = 0; i < samples.length; i++) {
        const s = samples[i];
        let bestC = 0, minD = Infinity;
        for (let c = 0; c < centers.length; c++) {
          const d = colorDistSq(s[0], s[1], s[2], centers[c][0], centers[c][1], centers[c][2]);
          if (d < minD) { minD = d; bestC = c; }
        }
        sums[bestC][0] += s[0] * s[3];
        sums[bestC][1] += s[1] * s[3];
        sums[bestC][2] += s[2] * s[3];
        sums[bestC][3] += s[3];
      }
      for (let c = 0; c < centers.length; c++) {
        if (sums[c][3] > 0) {
          centers[c][0] = sums[c][0] / sums[c][3];
          centers[c][1] = sums[c][1] / sums[c][3];
          centers[c][2] = sums[c][2] / sums[c][3];
        }
      }
    }

    return centers.map(c => [Math.round(c[0]), Math.round(c[1]), Math.round(c[2])]);
  }

  // 生成配套 MVU 版画套色映射
  function buildMvuPaletteFromColors(palette) {
    const out = {};
    for (const [k, info] of Object.entries(palette)) {
      const [r, g, b] = Engine.hexToRGBA(info.hex);
      const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      if (sat > 0.36) {
        if (r > g + 40 && r > b + 40) out[k] = lum > 0.45 ? '#d93848' : '#7a1c28';
        else if (b > r + 35) out[k] = lum > 0.50 ? '#3ab4d6' : '#174e66';
        else out[k] = lum > 0.55 ? '#e0aa45' : '#734c18';
      } else {
        const v = clamp(Math.round(lum * 225 + 16), 16, 238);
        out[k] = rgbToHex(v, v, clamp(v + 4, 0, 245));
      }
    }
    return out;
  }

  // 裁剪局部子网格到紧致非空包围盒，返回 { grid, offX, offY }
  function cropSubGrid(fullRows, yStart, yEnd) {
    let minX = Infinity, maxX = -1, minY = Infinity, maxY = -1;
    for (let y = yStart; y < yEnd; y++) {
      const row = fullRows[y];
      if (!row) continue;
      for (let x = 0; x < row.length; x++) {
        if (row[x] !== '.') {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) return null;
    const sub = [];
    for (let y = minY; y <= maxY; y++) {
      sub.push(fullRows[y].slice(minX, maxX + 1));
    }
    return { grid: sub, worldX: minX, worldY: minY };
  }

  // 2.5) 2x/3x/4x/5x/6x/8x 整数像素网格自动探测（纯函数 Zero DOM）
  function detectPixelGridScale(rgba, mask, srcW, srcH, minX, maxX, minY, maxY, opts = {}) {
    const cropW = maxX - minX + 1;
    const cropH = maxY - minY + 1;
    const candidates = Array.isArray(opts.scales) && opts.scales.length ? opts.scales : [2, 3, 4, 5, 6, 8];
    const minScore = typeof opts.minScore === 'number' ? opts.minScore : 0.93;
    const tolSq = 18 * 18;
    let best = null;

    for (let ci = 0; ci < candidates.length; ci++) {
      const k = candidates[ci];
      if (cropW < k * 8 || cropH < k * 8) continue;
      const logW = Math.ceil(cropW / k);
      const logH = Math.ceil(cropH / k);
      if (logW > 96 || logH > 96) continue;

      let bestPhase = { px: 0, py: 0, score: -1 };
      for (let py = 0; py < k; py++) {
        for (let px = 0; px < k; px++) {
          let totalPx = 0, matchedPx = 0;
          const startY = minY - py;
          const startX = minX - px;
          for (let by = startY; by <= maxY; by += k) {
            for (let bx = startX; bx <= maxX; bx += k) {
              // 仅统计至少包含 1 个不透明像素的块，防止大片背景抬高得分
              let hasOpaque = false;
              for (let dy = 0; dy < k && !hasOpaque; dy++) {
                const sy = by + dy;
                if (sy < minY || sy > maxY) continue;
                const rOff = sy * srcW;
                for (let dx = 0; dx < k; dx++) {
                  const sx = bx + dx;
                  if (sx >= minX && sx <= maxX && mask[rOff + sx]) { hasOpaque = true; break; }
                }
              }
              if (!hasOpaque) continue;

              // 采样块中心代表像素（透明或 RGB）并计算块内一致率
              const cy = clamp(by + (k >> 1), minY, maxY);
              const cx = clamp(bx + (k >> 1), minX, maxX);
              const cIdx = cy * srcW + cx;
              const cOp = mask[cIdx] ? 1 : 0;
              const cr = rgba[cIdx * 4], cg = rgba[cIdx * 4 + 1], cb = rgba[cIdx * 4 + 2];
              for (let dy = 0; dy < k; dy++) {
                const sy = by + dy;
                if (sy < 0 || sy >= srcH) continue;
                const rOff = sy * srcW;
                for (let dx = 0; dx < k; dx++) {
                  const sx = bx + dx;
                  if (sx < 0 || sx >= srcW) continue;
                  totalPx++;
                  const idx = rOff + sx;
                  const op = mask[idx] ? 1 : 0;
                  if (op !== cOp) continue;
                  if (!cOp || colorDistSq(rgba[idx * 4], rgba[idx * 4 + 1], rgba[idx * 4 + 2], cr, cg, cb) <= tolSq) {
                    matchedPx++;
                  }
                }
              }
            }
          }
          const score = totalPx > 0 ? (matchedPx / totalPx) : 0;
          if (score > bestPhase.score) bestPhase = { px, py, score };
        }
      }

      if (bestPhase.score >= minScore) {
        // 满足高一致率时取最大整数倍率（如 4x 图在 2x 与 4x 下均达 100%，应选 4x）
        if (!best || k > best.scale) {
          best = {
            scale: k,
            phaseX: bestPhase.px,
            phaseY: bestPhase.py,
            score: Number(bestPhase.score.toFixed(4)),
            logicalW: Math.ceil((cropW + bestPhase.px) / k),
            logicalH: Math.ceil((cropH + bestPhase.py) / k)
          };
        }
      }
    }
    return best;
  }

  // 核心纯函数入口（Zero DOM，可在 Node 直接单测）
  function quantizeAndSplitRgba(rgba, srcW, srcH, opts = {}) {
    if (!rgba || srcW <= 0 || srcH <= 0) throw new Error('无效的图像像素数据');
    const isAutoGrid = opts.gridSize === 'auto' || opts.gridSize === undefined || opts.gridSize === null;
    const isAutoColors = opts.maxColors === 'auto' || opts.maxColors === undefined || opts.maxColors === null;
    const requestedGrid = isAutoGrid ? 32 : clamp(Math.round(Number(opts.gridSize) || 32), 16, 96);
    const requestedColors = isAutoColors ? 48 : clamp(Math.round(Number(opts.maxColors) || 16), 4, KEY_POOL.length);
    const bgMode = opts.bgMode || 'auto'; // 'auto' | 'alpha' | 'none'
    const bgTolerance = clamp(Math.round(opts.bgTolerance || 34), 8, 80);
    const splitMode = opts.splitMode || 'semantic_cq'; // 'semantic_cq' | 'skeletal_3' | 'single'
    const outlineMode = opts.outlineMode || 'none';
    const name = String(opts.name || '手机转图角色').trim();

    const mask = computeAlphaMask(rgba, srcW, srcH, bgMode, bgTolerance);

    // 紧致裁切主体包围盒
    let minX = srcW, maxX = -1, minY = srcH, maxY = -1;
    for (let y = 0; y < srcH; y++) {
      const rowOff = y * srcW;
      for (let x = 0; x < srcW; x++) {
        if (mask[rowOff + x]) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) {
      throw new Error('去背后主体为空，请调低去背容差或切换为「保留底色」');
    }

    const cropW = maxX - minX + 1;
    const cropH = maxY - minY + 1;
    const detectedGrid = opts.pixelSnap !== false
      ? detectPixelGridScale(rgba, mask, srcW, srcH, minX, maxX, minY, maxY)
      : null;

    let gridSize, dstW, dstH, offX, offY, samplingMode;
    let cellRgb, activePixels;

    if (detectedGrid && isAutoGrid) {
      // 整数像素网格众数降采样（零插值混色，1:1 还原像素集群）
      samplingMode = `integer_${detectedGrid.scale}x_mode`;
      const k = detectedGrid.scale;
      const originX = minX - detectedGrid.phaseX;
      const originY = minY - detectedGrid.phaseY;
      dstW = detectedGrid.logicalW;
      dstH = detectedGrid.logicalH;
      gridSize = Math.max(32, Math.min(96, Math.max(dstW + 4, dstH + 3)));
      offX = Math.floor((gridSize - dstW) / 2);
      offY = Math.max(1, gridSize - dstH - 1);
      cellRgb = new Array(gridSize * gridSize).fill(null);
      activePixels = [];

      for (let dy = 0; dy < dstH; dy++) {
        const sy0 = originY + dy * k;
        for (let dx = 0; dx < dstW; dx++) {
          const sx0 = originX + dx * k;
          const counts = new Map();
          let opaqueCnt = 0, totalCnt = 0;
          let bestKey = -1, bestCnt = 0, bestRgb = null;
          for (let ry = 0; ry < k; ry++) {
            const sy = sy0 + ry;
            if (sy < 0 || sy >= srcH) continue;
            const rOff = sy * srcW;
            for (let rx = 0; rx < k; rx++) {
              const sx = sx0 + rx;
              if (sx < 0 || sx >= srcW) continue;
              totalCnt++;
              if (!mask[rOff + sx]) continue;
              opaqueCnt++;
              const pIdx = (rOff + sx) * 4;
              const r = rgba[pIdx], g = rgba[pIdx + 1], b = rgba[pIdx + 2];
              const cKey = (r << 16) | (g << 8) | b;
              const nextCnt = (counts.get(cKey) || 0) + 1;
              counts.set(cKey, nextCnt);
              if (nextCnt > bestCnt) { bestCnt = nextCnt; bestKey = cKey; bestRgb = [r, g, b]; }
            }
          }
          if (opaqueCnt > 0 && opaqueCnt >= totalCnt * 0.5 && bestRgb) {
            cellRgb[(offY + dy) * gridSize + (offX + dx)] = bestRgb;
            activePixels.push(bestRgb);
          }
        }
      }
    } else {
      // 常规非像素图或强制固定尺寸时的面积均值下采样
      samplingMode = 'area_average';
      gridSize = requestedGrid;
      const pad = 2;
      const avail = gridSize - pad * 2;
      const scale = Math.min(avail / cropW, avail / cropH);
      dstW = Math.max(4, Math.round(cropW * scale));
      dstH = Math.max(4, Math.round(cropH * scale));
      offX = Math.floor((gridSize - dstW) / 2);
      offY = Math.max(1, gridSize - dstH - 1);
      cellRgb = new Array(gridSize * gridSize).fill(null);
      activePixels = [];
      for (let dy = 0; dy < dstH; dy++) {
        const sy0 = minY + Math.floor((dy * cropH) / dstH);
        const sy1 = Math.max(sy0 + 1, minY + Math.floor(((dy + 1) * cropH) / dstH));
        for (let dx = 0; dx < dstW; dx++) {
          const sx0 = minX + Math.floor((dx * cropW) / dstW);
          const sx1 = Math.max(sx0 + 1, minX + Math.floor(((dx + 1) * cropW) / dstW));
          let sr = 0, sg = 0, sb = 0, cnt = 0, total = 0;
          for (let sy = sy0; sy < sy1 && sy <= maxY; sy++) {
            const rOff = sy * srcW;
            for (let sx = sx0; sx < sx1 && sx <= maxX; sx++) {
              total++;
              if (mask[rOff + sx]) {
                const pIdx = (rOff + sx) * 4;
                sr += rgba[pIdx]; sg += rgba[pIdx + 1]; sb += rgba[pIdx + 2];
                cnt++;
              }
            }
          }
          if (cnt > 0 && cnt >= total * 0.35) {
            const rgb = [Math.round(sr / cnt), Math.round(sg / cnt), Math.round(sb / cnt)];
            cellRgb[(offY + dy) * gridSize + (offX + dx)] = rgb;
            activePixels.push(rgb);
          }
        }
      }
    }

    if (!activePixels.length) throw new Error('下采样后未检测到有效像素');

    // 颜色量化或无损原色保留
    let centers = null;
    const exactColorMap = new Map();
    for (let i = 0; i < activePixels.length; i++) {
      const p = activePixels[i];
      const ck = (p[0] << 16) | (p[1] << 8) | p[2];
      if (!exactColorMap.has(ck)) exactColorMap.set(ck, p);
    }
    if (detectedGrid && isAutoColors && exactColorMap.size <= KEY_POOL.length) {
      centers = Array.from(exactColorMap.values());
    } else {
      centers = quantizeColors(activePixels, requestedColors);
    }
    const palette = {};
    for (let i = 0; i < centers.length; i++) {
      const key = KEY_POOL[i];
      const hex = rgbToHex(centers[i][0], centers[i][1], centers[i][2]);
      palette[key] = { hex, name: `量化色 ${hex}`, group: '手机转图色阶' };
    }

    // 映射成全图字符矩阵
    const fullRows = [];
    for (let y = 0; y < gridSize; y++) {
      let rowStr = '';
      for (let x = 0; x < gridSize; x++) {
        const rgb = cellRgb[y * gridSize + x];
        if (!rgb) { rowStr += '.'; continue; }
        let bestC = 0, minD = Infinity;
        for (let c = 0; c < centers.length; c++) {
          const d = colorDistSq(rgb[0], rgb[1], rgb[2], centers[c][0], centers[c][1], centers[c][2]);
          if (d < minD) { minD = d; bestC = c; }
        }
        rowStr += KEY_POOL[bestC];
      }
      fullRows.push(rowStr);
    }

    // 3) 语义 6 槽自动拆层（head_base / hair_back / hair_front / headwear / torso / acc_back，零硬耦合软读 Codec）
    function splitSemanticCqSlots(rows, palObj, gSize) {
      const codec = opts.codec || (typeof globalThis !== 'undefined' ? globalThis.MVU_SEMANTIC_CODEC : null);
      if (!codec || typeof codec.analyzeRigSpatialSemantics !== 'function') return null;

      const tempRig = Engine.normalizeRig({
        id: 'tmp_sem', stageW: gSize, stageH: gSize, palette: palObj,
        layers: [{ id: 'full', x: 0, y: 0, grid: rows }]
      });
      const sem = codec.analyzeRigSpatialSemantics(tempRig);
      if (!sem || !sem.faceBox) return null;

      // 精炼裸脸核心框（优先以 blush / lip / eye + 皮肤密集区收敛，避免浅金发把 faceBox 拉大）
      const anchorPts = [];
      for (let y = 0; y < gSize; y++) {
        const row = rows[y];
        for (let x = 0; x < gSize; x++) {
          const ch = row[x]; if (ch === '.') continue;
          const hx = palObj[ch]?.hex; if (!hx) continue;
          const info = sem.assigned.get(hx.toLowerCase());
          if (!info) continue;
          if (info.channel === 'blush' || info.channel === 'lip' || info.channel === 'eye') anchorPts.push([x, y]);
        }
      }
      let fMinX = sem.faceBox.minX, fMaxX = sem.faceBox.maxX, fMinY = sem.faceBox.minY, fMaxY = sem.faceBox.maxY;
      if (anchorPts.length >= 2) {
        const ax = anchorPts.map(p => p[0]).sort((a, b) => a - b);
        const ay = anchorPts.map(p => p[1]).sort((a, b) => a - b);
        const cx = ax[Math.floor(ax.length * 0.5)], cy = ay[Math.floor(ay.length * 0.5)];
        fMinX = Math.max(fMinX, cx - 5);
        fMaxX = Math.min(fMaxX, cx + 5);
        fMinY = Math.max(fMinY, cy - 4);
        fMaxY = Math.min(fMaxY, cy + 3);
      }
      // 确保脸框宽度/高度落在 CQ 合理范围
      if (fMaxY - fMinY > 9) fMinY = fMaxY - 8;
      const faceW = Math.max(6, fMaxX - fMinX + 1);
      const faceH = Math.max(5, fMaxY - fMinY + 1);
      const neckY = clamp(Math.round(fMaxY) + 1, offY + 6, offY + dstH - 3);
      const bodyL = Math.round(fMinX) - 2;
      const bodyR = Math.round(fMaxX) + 2;

      const slotGrid = Array.from({ length: gSize }, () => new Array(gSize).fill(''));
      const nonCoreMask = Array.from({ length: gSize }, () => new Uint8Array(gSize));

      const getInfo = (x, y) => {
        const tok = rows[y]?.[x];
        if (!tok || tok === '.') return null;
        const hx = palObj[tok]?.hex;
        return hx ? sem.assigned.get(hx.toLowerCase()) || null : null;
      };

      // 第一遍：先锁死 head_base（含紧邻眼瞳的眼白高光）与核心躯干，再从脸周种子做色相连通生长锁定真正头发，杜绝帽徽/背饰串槽
      const dirs4Init = [[1,0],[-1,0],[0,1],[0,-1]];
      const dirs8 = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
      const hueDistLocal = (h1, h2) => { const d = Math.abs(h1 - h2) % 360; return d > 180 ? 360 - d : d; };
      const hairBaseHex = sem.colors && sem.colors.hair ? sem.colors.hair : '#774444';
      const [hbr, hbg, hbb] = Engine.hexToRGBA(hairBaseHex);
      const [hairRefH, hairRefS, hairRefL] = Engine.rgbToHsl(hbr, hbg, hbb);

      // 1a) 锁定 head_base（脸框内的肤色/腮红/唇/眼，以及紧邻眼瞳的眼白）
      for (let y = 0; y < gSize; y++) {
        for (let x = 0; x < gSize; x++) {
          const info = getInfo(x, y);
          if (!info) continue;
          const ch = info.channel;
          const inFace = x >= fMinX - 1 && x <= fMaxX + 1 && y >= fMinY - 1 && y <= fMaxY;
          if (inFace && (ch === 'skin' || ch === 'blush' || ch === 'lip' || ch === 'eye')) {
            slotGrid[y][x] = 'head_base';
          }
        }
      }
      // 紧邻脸框内眼部/肤色的白/灰眼白归入 head_base
      for (let y = Math.max(0, Math.floor(fMinY) - 1); y <= Math.min(gSize - 1, Math.ceil(fMaxY)); y++) {
        for (let x = Math.max(0, Math.floor(fMinX) - 1); x <= Math.min(gSize - 1, Math.ceil(fMaxX) + 1); x++) {
          if (slotGrid[y][x]) continue;
          const info = getInfo(x, y);
          if (!info) continue;
          if ((info.channel === 'highlight' || (info.channel === 'metal' && info.l >= 0.72)) && y >= fMinY && y <= fMaxY - 1) {
            let touchFace = 0;
            for (const [dx, dy] of dirs4Init) {
              const nx = x + dx, ny = y + dy;
              if (nx >= 0 && nx < gSize && ny >= 0 && ny < gSize && slotGrid[ny][nx] === 'head_base') touchFace++;
            }
            if (touchFace >= 1) slotGrid[y][x] = 'head_base';
          }
        }
      }

      // 1b) 从紧贴脸框周边的发色种子做 4-邻域连通生长（保护金发阴影不被拆进 acc_back，同时阻断帽内棕色徽章串进 hair_front）
      const hairVis = Array.from({ length: gSize }, () => new Uint8Array(gSize));
      const hairQueue = [];
      const isHairCandidate = (x, y) => {
        if (x < 0 || x >= gSize || y < 0 || y >= gSize || slotGrid[y][x]) return false;
        const info = getInfo(x, y);
        if (!info) return false;
        if (info.channel === 'hair') return true;
        // 仅在脸周/肩侧允许与发色主色相接近的暖阴影（如金发暗部 #cc8855）被吸入头发连通域
        if ((info.channel === 'trim' || info.channel === 'accent') && info.s >= 0.16 && info.l >= 0.20 && info.l <= 0.90) {
          const inHairZone = x >= fMinX - 5 && x <= fMaxX + 5 && y >= fMinY - 7 && y <= neckY + 9;
          if (inHairZone && hairRefS >= 0.12 && hueDistLocal(info.h, hairRefH) <= 34) return true;
        }
        return false;
      };
      for (let y = Math.max(0, Math.floor(fMinY) - 3); y <= Math.min(gSize - 1, Math.ceil(fMaxY) + 2); y++) {
        for (let x = Math.max(0, Math.floor(fMinX) - 3); x <= Math.min(gSize - 1, Math.ceil(fMaxX) + 3); x++) {
          if (!hairVis[y][x] && isHairCandidate(x, y)) {
            hairVis[y][x] = 1;
            hairQueue.push([x, y]);
          }
        }
      }
      while (hairQueue.length) {
        const [cx, cy] = hairQueue.pop();
        slotGrid[cy][cx] = (cy <= fMaxY + 1) ? 'hair_front' : 'hair_back';
        for (const [dx, dy] of dirs4Init) {
          const nx = cx + dx, ny = cy + dy;
          if (nx < 0 || nx >= gSize || ny < 0 || ny >= gSize || hairVis[ny][nx]) continue;
          if (nx < fMinX - 8 || nx > fMaxX + 8 || ny < fMinY - 8) continue;
          if (isHairCandidate(nx, ny)) {
            hairVis[ny][nx] = 1;
            hairQueue.push([nx, ny]);
          }
        }
      }

      // 1c) 分配 torso / __outline__ 与待判定的 headwear/acc_back 候选区
      for (let y = 0; y < gSize; y++) {
        for (let x = 0; x < gSize; x++) {
          if (slotGrid[y][x]) continue;
          const info = getInfo(x, y);
          if (!info) continue;
          const ch = info.channel;
          if (ch === 'outline') {
            slotGrid[y][x] = '__outline__';
          } else if (y >= neckY && x >= bodyL && x <= bodyR) {
            slotGrid[y][x] = 'torso';
          } else {
            nonCoreMask[y][x] = 1;
          }
        }
      }

      // 第二遍：对非核心区域做 8-邻域连通域聚类，精准区分 headwear（紧凑头饰/帽/耳机）与 acc_back（大破形背饰/战旗）
      const vis = Array.from({ length: gSize }, () => new Uint8Array(gSize));
      for (let y = 0; y < gSize; y++) {
        for (let x = 0; x < gSize; x++) {
          if (!nonCoreMask[y][x] || vis[y][x]) continue;
          const comp = [];
          const q = [[x, y]];
          vis[y][x] = 1;
          let cMinX = x, cMaxX = x, cMinY = y, cMaxY = y;
          let belowNeckCnt = 0, farOutCnt = 0;
          while (q.length) {
            const [cx, cy] = q.pop();
            comp.push([cx, cy]);
            if (cx < cMinX) cMinX = cx; if (cx > cMaxX) cMaxX = cx;
            if (cy < cMinY) cMinY = cy; if (cy > cMaxY) cMaxY = cy;
            if (cy >= neckY + 2) belowNeckCnt++;
            if (cx < fMinX - 8 || cx > fMaxX + 8) farOutCnt++;
            for (const [dx, dy] of dirs8) {
              const nx = cx + dx, ny = cy + dy;
              if (nx >= 0 && nx < gSize && ny >= 0 && ny < gSize && nonCoreMask[ny][nx] && !vis[ny][nx]) {
                vis[ny][nx] = 1;
                q.push([nx, ny]);
              }
            }
          }
          const cw = cMaxX - cMinX + 1, chH = cMaxY - cMinY + 1;
          const staysAboveNeck = (cMaxY <= neckY + 1) && (chH <= faceH * 2.2);
          const isHugeOrBanner = (!staysAboveNeck && (cw > faceW * 2.1 || farOutCnt >= 6)) || (chH > faceH * 2.3) || (belowNeckCnt >= 4 && cMinY >= neckY - 2);
          const isBackOnly = (cMinY >= neckY) && (cMaxX < bodyL || cMinX > bodyR);
          const targetSlot = (isHugeOrBanner || isBackOnly) ? 'acc_back' : 'headwear';
          for (const [cx, cy] of comp) slotGrid[cy][cx] = targetSlot;
        }
      }

      // 第二半遍：吞并被异槽包围的微小碎点（<=4px，如帽徽深棕像素漏入 hair_front），避免跨槽杂点
      const dirs4 = [[1,0],[-1,0],[0,1],[0,-1]];
      {
        const speckVis = Array.from({ length: gSize }, () => new Uint8Array(gSize));
        for (let y = 0; y < gSize; y++) {
          for (let x = 0; x < gSize; x++) {
            const curS = slotGrid[y][x];
            if (!curS || curS === '__outline__' || curS === 'head_base' || speckVis[y][x]) continue;
            const comp = [];
            const q = [[x, y]];
            speckVis[y][x] = 1;
            while (q.length) {
              const [cx, cy] = q.pop();
              comp.push([cx, cy]);
              for (const [dx, dy] of dirs8) {
                const nx = cx + dx, ny = cy + dy;
                if (nx >= 0 && nx < gSize && ny >= 0 && ny < gSize && slotGrid[ny][nx] === curS && !speckVis[ny][nx]) {
                  speckVis[ny][nx] = 1;
                  q.push([nx, ny]);
                }
              }
            }
            if (comp.length <= 4) {
              const nbrVotes = Object.create(null);
              let bestN = '', bestC = 0;
              for (const [cx, cy] of comp) {
                for (const [dx, dy] of dirs4) {
                  const nx = cx + dx, ny = cy + dy;
                  if (nx < 0 || nx >= gSize || ny < 0 || ny >= gSize) continue;
                  const ns = slotGrid[ny][nx];
                  if (ns && ns !== curS && ns !== '__outline__') {
                    nbrVotes[ns] = (nbrVotes[ns] || 0) + 1;
                    if (nbrVotes[ns] > bestC) { bestC = nbrVotes[ns]; bestN = ns; }
                  }
                }
              }
              if (bestN && bestC >= 2) {
                for (const [cx, cy] of comp) slotGrid[cy][cx] = bestN;
              }
            }
          }
        }
      }

      // 第三遍：outline 像素 4-邻域多数投票吸附到紧邻语义槽（脚底区靴子黑边优先归属 torso）
      for (let pass = 0; pass < 4; pass++) {
        let changed = 0;
        const updates = [];
        for (let y = 0; y < gSize; y++) {
          for (let x = 0; x < gSize; x++) {
            if (slotGrid[y][x] !== '__outline__') continue;
            const inBootZone = (y >= neckY + 4) && (x >= bodyL && x <= bodyR);
            const votes = Object.create(null);
            let bestSlot = '', bestCnt = 0;
            for (const [dx, dy] of dirs4) {
              const nx = x + dx, ny = y + dy;
              if (nx < 0 || nx >= gSize || ny < 0 || ny >= gSize) continue;
              const ns = slotGrid[ny][nx];
              if (!ns || ns === '__outline__') continue;
              const w = (inBootZone && ns === 'torso') ? 3 : 1;
              votes[ns] = (votes[ns] || 0) + w;
              if (votes[ns] > bestCnt) { bestCnt = votes[ns]; bestSlot = ns; }
            }
            if (bestSlot) { updates.push([x, y, bestSlot]); changed++; }
          }
        }
        for (const [x, y, s] of updates) slotGrid[y][x] = s;
        if (!changed) break;
      }
      // 兜底任何未吸附的孤立轮廓点
      for (let y = 0; y < gSize; y++) {
        for (let x = 0; x < gSize; x++) {
          if (slotGrid[y][x] === '__outline__') {
            slotGrid[y][x] = y >= neckY ? (x >= bodyL && x <= bodyR ? 'torso' : 'acc_back') : 'headwear';
          }
        }
      }

      // 裁切各语义槽并按 6 层刚体头部骨骼关系装配（0 像素位移）
      const extractSlot = (slotName) => {
        let minX = gSize, maxX = -1, minY = gSize, maxY = -1;
        for (let y = 0; y < gSize; y++) {
          for (let x = 0; x < gSize; x++) {
            if (slotGrid[y][x] === slotName) {
              if (x < minX) minX = x; if (x > maxX) maxX = x;
              if (y < minY) minY = y; if (y > maxY) maxY = y;
            }
          }
        }
        if (maxX < minX || maxY < minY) return null;
        const grid = [];
        for (let y = minY; y <= maxY; y++) {
          let line = '';
          for (let x = minX; x <= maxX; x++) line += (slotGrid[y][x] === slotName ? rows[y][x] : '.');
          grid.push(line);
        }
        return { grid, worldX: minX, worldY: minY };
      };

      const sTorso = extractSlot('torso');
      const sHead  = extractSlot('head_base');
      const sHairB = extractSlot('hair_back');
      const sHairF = extractSlot('hair_front');
      const sHw    = extractSlot('headwear');
      const sBack  = extractSlot('acc_back');
      if (!sTorso || !sHead) return null;

      const out = [];
      out.push({
        id: 'torso', name: '躯干服饰·语义拆层', boneRole: 'body', parentId: null, zIndex: 20,
        x: sTorso.worldX, y: sTorso.worldY, angle: 0, scaleX: 1, scaleY: 1, pivotX: 0.5, pivotY: 0.9,
        flipX: false, flipY: false, opacity: 1, visible: true, locked: false, grid: sTorso.grid
      });
      if (sBack) {
        out.push({
          id: 'acc_back', name: '大破形背饰·语义拆层', boneRole: 'cape', parentId: 'torso', zIndex: 10,
          x: sBack.worldX - sTorso.worldX, y: sBack.worldY - sTorso.worldY, angle: 0, scaleX: 1, scaleY: 1, pivotX: 0.5, pivotY: 0.5,
          flipX: false, flipY: false, opacity: 1, visible: true, locked: false, grid: sBack.grid
        });
      }
      out.push({
        id: 'head_base', name: '裸脸素体·语义拆层', boneRole: 'head', parentId: 'torso', zIndex: 30,
        x: sHead.worldX - sTorso.worldX, y: sHead.worldY - sTorso.worldY, angle: 0, scaleX: 1, scaleY: 1, pivotX: 0.5, pivotY: 0.85,
        flipX: false, flipY: false, opacity: 1, visible: true, locked: false, grid: sHead.grid
      });
      if (sHairB) {
        out.push({
          id: 'hair_back', name: '独立后发·语义拆层', boneRole: 'hair', parentId: 'head_base', zIndex: 15,
          x: sHairB.worldX - sHead.worldX, y: sHairB.worldY - sHead.worldY, angle: 0, scaleX: 1, scaleY: 1, pivotX: 0.5, pivotY: 0.5,
          flipX: false, flipY: false, opacity: 1, visible: true, locked: false, grid: sHairB.grid
        });
      }
      if (sHairF) {
        out.push({
          id: 'hair_front', name: '独立前发·语义拆层', boneRole: 'hair', parentId: 'head_base', zIndex: 40,
          x: sHairF.worldX - sHead.worldX, y: sHairF.worldY - sHead.worldY, angle: 0, scaleX: 1, scaleY: 1, pivotX: 0.5, pivotY: 0.5,
          flipX: false, flipY: false, opacity: 1, visible: true, locked: false, grid: sHairF.grid
        });
      }
      if (sHw) {
        out.push({
          id: 'headwear', name: '独立发饰·语义拆层', boneRole: 'accessory', parentId: 'head_base', zIndex: 45,
          x: sHw.worldX - sHead.worldX, y: sHw.worldY - sHead.worldY, angle: 0, scaleX: 1, scaleY: 1, pivotX: 0.5, pivotY: 0.5,
          flipX: false, flipY: false, opacity: 1, visible: true, locked: false, grid: sHw.grid
        });
      }
      out.sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
      return out;
    }

    // 构建骨骼图层（支持 semantic_cq 6 槽语义拆层 + skeletal_3 兼容回退）
    const layers = [];
    if (splitMode === 'semantic_cq' && dstH >= 14) {
      const semLayers = splitSemanticCqSlots(fullRows, palette, gridSize);
      if (semLayers && semLayers.length >= 2) {
        for (const sl of semLayers) layers.push(sl);
      }
    }
    if (!layers.length && (splitMode === 'skeletal_3' || splitMode === 'semantic_cq') && dstH >= 12) {
      // 1) 利用引擎连通域拆离独立外挂件（浮空光环/脱离主体的武器/翅膀），防止被水平切碎
      const islands = (Engine && typeof Engine.splitByComponents === 'function')
        ? Engine.splitByComponents({ id: 'root', x: 0, y: 0, grid: fullRows }, { connectivity: 8, minPixels: 2 })
        : [];
      let mainRows = fullRows;
      const detachedAcc = [];
      if (islands.length > 1) {
        // 最大像素面积连通域作为主体，其余外挂岛屿保留为独立装饰/挂件层
        const countPx = (g) => { let c = 0; for (const row of g) for (let i = 0; i < row.length; i++) if (row[i] !== '.') c++; return c; };
        islands.sort((a, b) => countPx(b.grid) - countPx(a.grid));
        const mainIsland = islands[0];
        const blank = Array.from({ length: gridSize }, () => new Array(gridSize).fill('.'));
        for (let r = 0; r < mainIsland.grid.length; r++) {
          for (let c = 0; c < mainIsland.grid[r].length; c++) {
            if (mainIsland.grid[r][c] !== '.') blank[mainIsland.y + r][mainIsland.x + c] = mainIsland.grid[r][c];
          }
        }
        mainRows = blank.map(r => r.join(''));
        for (let i = 1; i < islands.length; i++) detachedAcc.push(islands[i]);
      }

      // 2) 计算主体中下段（40%..88%）水平质心 centerX，避免高帽/侧举武器拉偏主轴
      let sumX = 0, cntX = 0;
      const midStart = offY + Math.round(dstH * 0.40);
      const midEnd = Math.min(gridSize - 1, offY + Math.round(dstH * 0.88));
      for (let y = midStart; y <= midEnd; y++) {
        const row = mainRows[y];
        for (let x = 0; x < gridSize; x++) if (row[x] !== '.') { sumX += x; cntX++; }
      }
      const centerX = cntX > 0 ? Math.round(sumX / cntX) : Math.floor(gridSize / 2);

      // 3) 沿主轴 centerX±2 统计中心连续实体跨度，精准定位颈部收腰线（不被侧方披风/武器干扰）
      let neckY = offY + Math.round(dstH * 0.48);
      let minCoreSpan = Infinity;
      const nStart = offY + Math.round(dstH * 0.34);
      const nEnd = offY + Math.round(dstH * 0.62);
      for (let y = nStart; y <= nEnd && y < gridSize; y++) {
        const row = mainRows[y];
        let seed = -1;
        for (let d = 0; d <= 2; d++) {
          if (centerX + d < gridSize && row[centerX + d] !== '.') { seed = centerX + d; break; }
          if (centerX - d >= 0 && row[centerX - d] !== '.') { seed = centerX - d; break; }
        }
        if (seed < 0) continue;
        let l = seed, r = seed;
        while (l > 0 && row[l - 1] !== '.') l--;
        while (r < gridSize - 1 && row[r + 1] !== '.') r++;
        const coreSpan = r - l + 1;
        if (coreSpan < minCoreSpan) { minCoreSpan = coreSpan; neckY = y; }
      }
      const legY = clamp(offY + Math.round(dstH * 0.78), neckY + 3, offY + dstH - 2);

      // 4) 仅在颈部/腰部核心列做 1px 关节压边（不把整行肩膀抄进 head）
      const cropWithCoreOverlap = (rows, yStart, yEnd, overlapY, coreHalfW) => {
        const base = cropSubGrid(rows, yStart, yEnd);
        if (!base) return null;
        if (overlapY >= 0 && overlapY < gridSize && coreHalfW > 0) {
          const ovRow = rows[overlapY];
          const extra = [];
          let hasAny = false;
          for (let x = base.worldX; x < base.worldX + base.grid[0].length; x++) {
            const ch = (Math.abs(x - centerX) <= coreHalfW && ovRow[x] !== '.') ? ovRow[x] : '.';
            if (ch !== '.') hasAny = true;
            extra.push(ch);
          }
          if (hasAny) base.grid.push(extra.join(''));
        }
        return base;
      };

      const neckCoreHalf = clamp(Math.ceil((Number.isFinite(minCoreSpan) ? minCoreSpan : 4) * 0.45), 1, 3);
      const legsCrop = cropSubGrid(mainRows, legY, gridSize);
      const torsoCrop = cropWithCoreOverlap(mainRows, neckY, legY, legY, neckCoreHalf + 1);
      const headCrop = cropWithCoreOverlap(mainRows, 0, neckY, neckY, neckCoreHalf);

      if (legsCrop && torsoCrop && headCrop) {
        layers.push({
          id: 'legs', name: '下肢·自动拆分', boneRole: 'leg', parentId: null,
          x: legsCrop.worldX, y: legsCrop.worldY,
          angle: 0, scaleX: 1, scaleY: 1, pivotX: 0.5, pivotY: 0.9,
          flipX: false, flipY: false, opacity: 1, visible: true, locked: false,
          grid: legsCrop.grid
        });
        layers.push({
          id: 'torso', name: '躯干·自动拆分', boneRole: 'body', parentId: 'legs',
          x: torsoCrop.worldX - legsCrop.worldX, y: torsoCrop.worldY - legsCrop.worldY,
          angle: 0, scaleX: 1, scaleY: 1, pivotX: 0.5, pivotY: 0.9,
          flipX: false, flipY: false, opacity: 1, visible: true, locked: false,
          grid: torsoCrop.grid
        });
        layers.push({
          id: 'head', name: '头部·自动拆分', boneRole: 'head', parentId: 'torso',
          x: headCrop.worldX - torsoCrop.worldX, y: headCrop.worldY - torsoCrop.worldY,
          angle: 0, scaleX: 1, scaleY: 1, pivotX: 0.5, pivotY: 0.85,
          flipX: false, flipY: false, opacity: 1, visible: true, locked: false,
          grid: headCrop.grid
        });
        // 挂回自动拆离的外挂饰品/武器层（根据高度自动挂到 head 或 torso，保持 0 像素位移）
        detachedAcc.forEach((acc, idx) => {
          const accMidY = acc.y + acc.grid.length * 0.5;
          const attachToHead = accMidY < neckY;
          const pCrop = attachToHead ? headCrop : torsoCrop;
          layers.push({
            id: `acc_${idx + 1}`, name: `挂件 #${idx + 1}·自动拆离`, boneRole: 'accessory',
            parentId: attachToHead ? 'head' : 'torso',
            x: acc.x - pCrop.worldX, y: acc.y - pCrop.worldY,
            angle: 0, scaleX: 1, scaleY: 1, pivotX: 0.5, pivotY: 0.5,
            flipX: false, flipY: false, opacity: 1, visible: true, locked: false,
            grid: acc.grid
          });
        });
      }
    }

    if (!layers.length) {
      const fullCrop = cropSubGrid(fullRows, 0, gridSize);
      layers.push({
        id: 'full_sprite', name: '整图·像素层', parentId: null,
        x: fullCrop ? fullCrop.worldX : 0, y: fullCrop ? fullCrop.worldY : 0,
        angle: 0, scaleX: 1, scaleY: 1, pivotX: 0.5, pivotY: 0.85,
        flipX: false, flipY: false, opacity: 1, visible: true, locked: false,
        grid: fullCrop ? fullCrop.grid : fullRows
      });
    }

    const rig = Engine.normalizeRig({
      id: 'img2rig_' + Date.now(),
      name,
      stageW: gridSize,
      stageH: gridSize,
      outlineMode,
      outlineRatio: 0.20,
      palette,
      layers
    });
    rig.mvuPalette = buildMvuPaletteFromColors(rig.palette);

    return {
      rig,
      stats: {
        srcW, srcH, gridSize,
        logicalW: dstW, logicalH: dstH,
        detectedScale: detectedGrid ? detectedGrid.scale : 1,
        gridScore: detectedGrid ? detectedGrid.score : 0,
        samplingMode,
        exactPalettePreserved: Boolean(detectedGrid && isAutoColors && exactColorMap.size <= KEY_POOL.length),
        colorCount: Object.keys(rig.palette).length,
        layerCount: rig.layers.length,
        splitMode: rig.layers.some(l => l.id === 'head_base') ? 'semantic_cq' : (rig.layers.length >= 3 ? 'skeletal_3' : 'single')
      }
    };
  }

  // 浏览器端辅助：将手机 File/Blob 读入离屏 Canvas（自动限制最大边 384px 保障移动端秒转）
  function convertImageFile(file, opts = {}) {
    return new Promise((resolve, reject) => {
      if (!file) { reject(new Error('未选择图片文件')); return; }
      if (typeof FileReader !== 'function' || typeof Image !== 'function' || typeof document === 'undefined') {
        reject(new Error('当前非浏览器环境，请直接调用 quantizeAndSplitRgba'));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('图片读取失败'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('图片解码失败，请确认是 PNG/JPG/WebP 格式'));
        img.onload = () => {
          try {
            const maxDim = 320;
            const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
            const cw = Math.max(1, Math.round(img.width * scale));
            const ch = Math.max(1, Math.round(img.height * scale));
            const cv = document.createElement('canvas');
            cv.width = cw; cv.height = ch;
            const c = cv.getContext('2d');
            c.clearRect(0, 0, cw, ch);
            c.drawImage(img, 0, 0, cw, ch);
            const data = c.getImageData(0, 0, cw, ch).data;
            cv.width = 0; cv.height = 0;
            const cleanName = String(opts.name || file.name || '手机转图').replace(/\.[^.]+$/, '').slice(0, 14);
            resolve(quantizeAndSplitRgba(data, cw, ch, { ...opts, name: cleanName }));
          } catch (err) {
            reject(err);
          }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function translateImageFileToText(file, opts = {}) {
    const res = await convertImageFile(file, opts);
    const codec = opts.codec || (typeof globalThis !== 'undefined' ? globalThis.MVU_SEMANTIC_CODEC : null);
    if (!codec || typeof codec.translateRigToIsolatedText !== 'function') {
      return { ...res, semanticBundle: null, isolatedText: '' };
    }
    const tr = codec.translateRigToIsolatedText(res.rig, opts.ruleProfile || null, opts);
    return { ...res, semanticBundle: tr.bundle, isolatedText: tr.isolatedText };
  }

  return {
    CONVERTER_VER,
    detectPixelGridScale,
    quantizeAndSplitRgba,
    convertImageFile,
    translateImageFileToText
  };
})(CQPixelEngine);
