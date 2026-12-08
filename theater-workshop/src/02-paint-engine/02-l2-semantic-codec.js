/**
 * MVU_SEMANTIC_CODEC v3.5.1 — Strictly Decoupled Zero-DOM Pixel Semantic Ruleset, Forward Translator & Reverse Decompiler
 * - Zero dependency on DOM, UI, or CQ_FREE_DRAW_STUDIO; depends ONLY on L1.5 CQPixelEngine (+ optional soft-read of RigLib).
 * - Aligned with Studio v6.2 6-layer Universal Kit (head_base Z30, hair_back Z15, hair_front Z40, headwear Z45, torso Z20, acc_back Z10, origin70 socket).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    let _eng = null;
    try { _eng = require('./01-l15-cq-pixel-engine.js'); } catch (_) { _eng = require('./cq-pixel-engine-v2.8.1.js'); }
    module.exports = factory(_eng);
  } else {
    root.MVU_SEMANTIC_CODEC = factory(root.CQPixelEngine);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Engine) {
  'use strict';

  const CODEC_VER = '3.5.1-cq-unified32-single';
  const RE_THINK = /<(think|thinking|thought|reasoning|analysis)[^>]*>[\s\S]*?<\/\1\s*>/gi;

  // v3.5 统一 32×32 全局共享坐标系（精确对齐 head_base 70坐标 32..43, 34..41）
  const UNIFIED_32_ORIGIN = Object.freeze({ ox: 22, oy: 20, w: 32, h: 32 });

  // v3.1 纯几何方位锚点表（零具象物品绑定，仅定义人体相对方位，可配合 alignX/alignY 与 dx/dy 自由调节）
  const SEMANTIC_ANCHORS = Object.freeze({
    head_top:    { x: 38, y: 29, alignX: 'center', alignY: 'bottom', desc: '头顶最高点（默认底边对齐）' },
    head_upper:  { x: 38, y: 35, alignX: 'center', alignY: 'bottom', desc: '帽檐额线基准（底边紧贴额头覆盖发际线，不悬浮）' },
    head_brow:   { x: 38, y: 33, alignX: 'center', alignY: 'top',    desc: '眉额/护目镜横带基准（默认顶边对齐）' },
    head_center: { x: 38, y: 36, alignX: 'center', alignY: 'center', desc: '头部几何中心' },
    head_full:   { x: 38, y: 42, alignX: 'center', alignY: 'bottom', desc: '全覆头盔/骑士面甲基准（底边对齐下巴，完整包裹头与脸）' },
    face_mask:   { x: 38, y: 42, alignX: 'center', alignY: 'bottom', desc: '面具/呼吸阀/下半脸面罩基准（底边对齐下巴，自动豁免挖眼）' },
    hair_crown:  { x: 38, y: 27, alignX: 'center', alignY: 'top',    desc: '头部前上覆层起点（顺颊包裹）' },
    hair_nape:   { x: 38, y: 28, alignX: 'center', alignY: 'top',    desc: '头部后下覆层起点' },
    neck_top:    { x: 38, y: 42, alignX: 'center', alignY: 'top',    desc: '颈部衔接点（躯干起点）' },
    back_center: { x: 36, y: 38, alignX: 'center', alignY: 'center', desc: '背部居中基准' },
    back_diag:   { x: 15, y: 14, alignX: 'left',   alignY: 'top',    desc: '背部斜向起点（左上方）' },
    hand_left:   { x: 25, y: 45, alignX: 'center', alignY: 'center', desc: '躯干左侧前景点' },
    hand_right:  { x: 49, y: 45, alignX: 'center', alignY: 'center', desc: '躯干右侧前景点' },
    side_left:   { x: 14, y: 31, alignX: 'center', alignY: 'center', desc: '左侧独立空间点' },
    side_right:  { x: 58, y: 31, alignX: 'center', alignY: 'center', desc: '右侧独立空间点' }
  });

  // 仅保留纯方位别名 + 旧版向后兼容映射
  const ANCHOR_ALIASES = Object.freeze({
    hat_brim: 'head_upper', upper: 'head_upper',
    helmet: 'head_full', full_helmet: 'head_full', full_head: 'head_full',
    mask: 'face_mask', visor: 'head_brow', goggles: 'head_brow', lower_face: 'face_mask',
    top: 'head_top', head: 'head_center', brow: 'head_brow', forehead: 'head_brow',
    hair: 'hair_crown', front_hair: 'hair_crown', back_hair: 'hair_nape',
    neck: 'neck_top', torso: 'neck_top', body: 'neck_top',
    back: 'back_center', diag: 'back_diag', diagonal: 'back_diag',
    left_hand: 'hand_left', right_hand: 'hand_right', hand: 'hand_right',
    left: 'side_left', right: 'side_right'
  });

  const SLOT_DEFAULT_ANCHOR = Object.freeze({
    headwear:   'head_upper',
    face_mask:  'face_mask',
    hair_front: 'hair_crown',
    hair_back:  'hair_nape',
    torso:      'neck_top',
    acc_back:   'back_center',
    prop_front: 'hand_right',
    companion:  'side_right',
    accessory:  'head_center',
    legs:       'neck_top'
  });

  function stripJsonCommentsSafe(str) {
    let out = '', inStr = false, esc = false;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i], nxt = str[i + 1];
      if (inStr) {
        out += ch;
        if (esc) esc = false;
        else if (ch === '\\') esc = true;
        else if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') { inStr = true; out += ch; continue; }
      if (ch === '/' && nxt === '/') {
        while (i < str.length && str[i] !== '\n') i++;
        out += '\n';
        continue;
      }
      if (ch === '/' && nxt === '*') {
        i += 2;
        while (i < str.length && !(str[i] === '*' && str[i + 1] === '/')) i++;
        i++;
        continue;
      }
      out += ch;
    }
    return out;
  }

  function parseLlmJsonSafe(rawText) {
    const clean = String(rawText || '').replace(RE_THINK, '').replace(/^```(?:json|javascript|js|text)?\s*/i, '').replace(/\s*```$/i, '').trim();
    const a = clean.indexOf('{'), b = clean.lastIndexOf('}');
    if (a < 0 || b <= a) throw new Error('返回内容中未检测到有效 JSON 对象');
    const slice = stripJsonCommentsSafe(clean.slice(a, b + 1)).replace(/,\s*([}\]])/g, '$1');
    return JSON.parse(slice);
  }

  function extractSlotRows(spec) {
    if (!spec || typeof spec !== 'object') return [];
    const cand = spec.yRows ?? spec.rows ?? spec.lines ?? spec.grid ?? spec.pixels;
    if (Array.isArray(cand)) return cand.map(r => String(r ?? ''));
    if (typeof cand === 'string' && cand.trim()) return cand.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    return [];
  }

  function resolveAnchorOrigin(slotKey, spec, gw, gh, slotCfg, grid = null, emptyChar = '.') {
    const hasExplicitCoord = spec && (spec.ox !== undefined || spec.oy !== undefined || spec.x !== undefined || spec.y !== undefined);
    const rawAnc = spec && typeof spec.anchor === 'string' ? spec.anchor.trim().toLowerCase() : '';
    const mappedAnc = SEMANTIC_ANCHORS[rawAnc] ? rawAnc : (ANCHOR_ALIASES[rawAnc] || '');
    const useAnchorKey = mappedAnc || (!hasExplicitCoord ? (SLOT_DEFAULT_ANCHOR[slotKey] || '') : '');

    if (useAnchorKey && SEMANTIC_ANCHORS[useAnchorKey]) {
      const a = SEMANTIC_ANCHORS[useAnchorKey];
      const ax = (spec && spec.alignX) || a.alignX;
      const ay = (spec && spec.alignY) || a.alignY;
      const dx = Number(spec && spec.dx) || 0;
      const dy = Number(spec && spec.dy) || 0;

      let centerOffsetX = gw / 2;
      if (ax === 'center' && (useAnchorKey === 'head_upper' || useAnchorKey === 'head_top') && Array.isArray(grid) && grid.length >= 2) {
        let bMin = gw, bMax = -1;
        const rStart = Math.max(0, grid.length - 3);
        for (let r = rStart; r < grid.length; r++) {
          const row = grid[r];
          for (let c = 0; c < row.length; c++) {
            if (row[c] && row[c] !== emptyChar && row[c] !== ' ') {
              if (c < bMin) bMin = c;
              if (c > bMax) bMax = c;
            }
          }
        }
        if (bMax >= bMin) centerOffsetX = (bMin + bMax + 1) * 0.5;
      }

      const oxVal = Math.round(ax === 'left' ? a.x : (ax === 'right' ? (a.x - gw) : (a.x - centerOffsetX))) + dx;
      const oyVal = Math.round(ay === 'top' ? a.y : (ay === 'bottom' ? (a.y - gh) : (a.y - gh / 2))) + dy;
      return { oxVal, oyVal, anchorUsed: useAnchorKey };
    }
    return {
      oxVal: Number(spec?.ox ?? spec?.x ?? slotCfg?.ox ?? 0),
      oyVal: Number(spec?.oy ?? spec?.y ?? slotCfg?.oy ?? 0),
      anchorUsed: null
    };
  }

  function inferAnchorForSlot(slot, width, height, relX, relY) {
    if (slot === 'acc_back') {
      if ((width >= 10 && height >= 14 && relX < -6) || (height > width * 1.4)) return 'back_diag';
      return 'back_center';
    }
    if (slot === 'headwear' && height <= 6 && relY >= -3) return 'head_brow';
    return SLOT_DEFAULT_ANCHOR[slot] || 'head_center';
  }

  function formatIsolatedRefForPrompt(isolatedText) {
    const raw = String(isolatedText || '').trim();
    if (!raw) return '';
    return raw.split(/\r?\n/).map((line) => {
      const t = line.trim();
      if (!t.startsWith('=== [SLOT:')) return line;
      const inner = t.replace(/^===\s*\[/, '').replace(/\]\s*===$/, '');
      const getF = (k) => { const m = inner.match(new RegExp(k + ':\\s*([^|\\]]+)')); return m ? m[1].trim() : ''; };
      const slot = getF('SLOT') || 'accessory';
      const size = getF('size');
      const anchor = getF('anchor') || SLOT_DEFAULT_ANCHOR[slot] || 'head_center';
      const desc = getF('desc');
      const keep = [`SLOT: ${slot}`];
      if (size) keep.push(`size: ${size}`);
      keep.push(`anchor: ${anchor}`);
      if (desc) keep.push(`desc: ${desc}`);
      return `=== [${keep.join(' | ')}] ===`;
    }).join('\n');
  }

  const DEFAULT_RULE_PROFILE = Object.freeze({
    schema: 'MVU_SEMANTIC_RULE_V1',
    id: 'cq_master_1d_v35',
    label: '《克鲁塞德战记》(CQ) 1D/Unified32 语义像素规范 v3.5',
    facing: 'right',
    alphabet: {
      empty: '.',
      highlight: 'W',
      eyeWhite: 'Y',
      ivory: 'I',
      ink: 'K',
      hair:   ['H', 'h', 'd', 'u'],
      garb:   ['G', 'g', 'c', 'b'],
      trim:   ['T', 't', 'r', 'x'],
      metal:  ['S', 'M', 'D', 'O'],
      accent: ['A', 'a', 'v', 'z'],
      skin:   ['F', 'f', 's', 'k'],
      blush:  ['P'],
      lip:    ['L', 'l'],
      eye:    ['e', 'q', 'E']
    },
    slots: {
      head_base:  { label: '基础面容底模',   socket: 'torso.origin70',     zIndex: 30, mode: 'frozen_chassis',       maxW: 12, maxH: 8,  ox: 32, oy: 34, defaultAnchor: 'head_center' },
      hair_back:  { label: '头部后层',       socket: 'head_base.origin70', zIndex: 15, mode: 'semantic_grid',        maxW: 28, maxH: 25, ox: 20, oy: 26, defaultAnchor: 'hair_nape' },
      hair_front: { label: '头部前层',       socket: 'head_base.origin70', zIndex: 40, mode: 'semantic_grid',        maxW: 22, maxH: 16, ox: 28, oy: 27, defaultAnchor: 'hair_crown' },
      face_mask:  { label: '面罩/护目层',    socket: 'head_base.origin70', zIndex: 44, mode: 'semantic_grid',        maxW: 16, maxH: 10, ox: 30, oy: 34, defaultAnchor: 'face_mask' },
      headwear:   { label: '头部外覆层',     socket: 'head_base.origin70', zIndex: 45, mode: 'semantic_grid',        maxW: 28, maxH: 22, ox: 23, oy: 22, defaultAnchor: 'head_upper' },
      torso:      { label: '躯干主体层',     socket: 'root',               zIndex: 20, mode: 'semantic_grid',        maxW: 20, maxH: 13, ox: 30, oy: 42, defaultAnchor: 'neck_top' },
      acc_back:   { label: '后景附属层',     socket: 'torso.origin70',     zIndex: 10, mode: 'primitives_preferred', maxW: 36, maxH: 44, ox: 20, oy: 12, defaultAnchor: 'back_center' },
      prop_front: { label: '前景手持层',     socket: 'torso.origin70',     zIndex: 43, mode: 'semantic_grid',        maxW: 24, maxH: 28, ox: 42, oy: 30, defaultAnchor: 'hand_right' },
      companion:  { label: '侧向独立层',     socket: 'torso.origin70',     zIndex: 42, mode: 'semantic_grid',        maxW: 20, maxH: 22, ox: 50, oy: 24, defaultAnchor: 'side_right' },
      legs:       { label: '下肢层',         socket: 'root',               zIndex: 20, mode: 'semantic_grid',        maxW: 16, maxH: 8,  ox: 30, oy: 46, defaultAnchor: 'neck_top' },
      accessory:  { label: '附加饰物层',     socket: 'torso.origin70',     zIndex: 42, mode: 'semantic_grid',        maxW: 16, maxH: 16, ox: 28, oy: 28, defaultAnchor: 'head_center' }
    },
    aesthetics: [
      'CQ 二头身灵魂与 3/4 非对称张力：底模为 3/4 朝右视角，头发/帽冠可向左侧后方饱满鼓起，帽檐/刘海/领口中心略向右偏，严禁画成扁平死板的正面左右对称方块。',
      '色块聚类（Cluster）与去锯齿（Anti-Jaggy）：用干净、成片的像素色块塑造饱满体积，杜绝孤立 1px 噪点与呆板阶梯锯齿；凡中空、环形、框架或分叉必须用 "." 保留清晰负空间。',
      '按材质区分描边（rimStyle）与顶光通透：头发与服饰优先 "cq_selout"（顶光亮沿通透不勒黑圈、暗底收深柔边），硬盔/重甲用 "hard"，白旗/羽翼/云雾/光效用 "none" 保留轻盈破边空气感。',
      '色相偏移 4 阶明暗与零死黑：禁用 #000000；主色/辅色/点缀色拉开明度与冷暖色相差，善用顶光弧高光带与跨层接触阴影（帽檐压额发、下颌压领口）顶出立体厚度。'
    ]
  });

  function clone(v) { return JSON.parse(JSON.stringify(v)); }

  function createRuleProfile(overrides) {
    const base = clone(DEFAULT_RULE_PROFILE);
    if (!overrides || typeof overrides !== 'object') return base;
    if (overrides.id) base.id = String(overrides.id);
    if (overrides.label) base.label = String(overrides.label);
    if (overrides.facing) base.facing = String(overrides.facing);
    if (overrides.alphabet && typeof overrides.alphabet === 'object') {
      base.alphabet = Object.assign({}, base.alphabet, clone(overrides.alphabet));
    }
    if (overrides.slots && typeof overrides.slots === 'object') {
      for (const [k, v] of Object.entries(overrides.slots)) {
        if (v && typeof v === 'object') base.slots[k] = Object.assign({}, base.slots[k] || {}, clone(v));
      }
    }
    if (Array.isArray(overrides.aesthetics) && overrides.aesthetics.length) {
      base.aesthetics = overrides.aesthetics.map(x => String(x));
    }
    return base;
  }

  function exportVisibleRulesText(ruleProfile, opts = {}) {
    const rp = createRuleProfile(ruleProfile);
    const includeAesthetics = opts.includeAesthetics !== false;
    const lines = [
      `# ${rp.label} (${rp.id} · ${rp.schema})`,
      `朝向: ${rp.facing} | 定位模式: 语义锚点自动对齐（无需手算绝对坐标，仅按需提供微调 dx/dy ∈ -3..+3；眼区避让与行宽对齐均由编译器自动兜底）`,
      '## 语义通道字母表 (高光 -> 主色 -> 暗部 -> 柔边)',
      `- 结构: 透明='${rp.alphabet.empty}', 高光='${rp.alphabet.highlight}', 亮白='${rp.alphabet.ivory}', 深折痕='${rp.alphabet.ink}'`,
      `- hair(通道1)=${rp.alphabet.hair.join('/')} | garb(通道2)=${rp.alphabet.garb.join('/')} | trim(通道3)=${rp.alphabet.trim.join('/')}`,
      `- metal(通道4/冷调反光)=${rp.alphabet.metal.join('/')} | accent(通道5/高亮强调)=${rp.alphabet.accent.join('/')}`,
      `- skin=${rp.alphabet.skin.join('/')} | blush=${rp.alphabet.blush.join('/')} | lip=${rp.alphabet.lip.join('/')} | eye=${rp.alphabet.eye.join('/')}`,
      '## 相对方位锚点 (填在各部件的 "anchor" 字段，可配合 alignX/alignY 与 dx/dy 微调)',
      '- head_top(头顶最高点) | head_upper(帽檐紧贴额线) | head_brow(眉额/护目镜) | head_full(全覆头盔包至下巴) | face_mask(下半脸面罩/呼吸阀) | head_center(头部中心)',
      '- hair_crown(头部前上层) | hair_nape(头部后下层) | neck_top(颈部躯干起点)',
      '- back_center(背部居中) | back_diag(背部左上斜向起点)',
      '- hand_left / hand_right(躯干左/右前景点) | side_left / side_right(左/右独立空间点)',
      '## 隔离槽位与默认锚点'
    ];
    for (const [k, s] of Object.entries(rp.slots)) {
      const defAnc = s.defaultAnchor || SLOT_DEFAULT_ANCHOR[k] || 'head_center';
      lines.push(`- ${k} (${s.label}): z=${s.zIndex}, 默认anchor="${defAnc}", 建议规模约 ${s.maxW}×${s.maxH} 以内`);
    }
    if (includeAesthetics) {
      lines.push('## 美学硬约束');
      rp.aesthetics.forEach((a, i) => lines.push(`${i + 1}. ${a}`));
    }
    return lines.join('\n');
  }

  function inferSemanticSlot(layer) {
    const id = String((layer && layer.id) || '').toLowerCase();
    const nm = String((layer && layer.name) || '').toLowerCase();
    const role = String((layer && layer.boneRole) || '').toLowerCase();
    if (id === 'hair_back') return 'hair_back';
    if (id === 'hair_front') return 'hair_front';
    if (id === 'headwear') return 'headwear';
    if (id === 'face_mask') return 'face_mask';
    if (id === 'head_base') return 'head_base';
    if (id === 'acc_back') return 'acc_back';
    if (id === 'companion') return 'companion';
    if (id === 'torso') return 'torso';
    if (id === 'legs') return 'legs';
    const s = `${id} ${nm} ${role}`;
    if (/hair_back|后发/.test(s)) return 'hair_back';
    if (/hair_front|前发/.test(s)) return 'hair_front';
    if (role === 'cape' || /\b(acc_back|cloak|cape|back|wing|tail|banner|bubble|flame)\b|背饰|披风|翼|旗/.test(s)) return 'acc_back';
    if (/\b(headwear|headgear|hat|crown|cap)\b|帽|冠|发饰/.test(s)) return 'headwear';
    if (role === 'head' || /\bhead\b|头/.test(s)) return 'head_base';
    if (role === 'leg' || /\b(leg|boot)\b|下肢|腿|靴/.test(s)) return 'legs';
    if (role === 'body' || /\b(torso|body|garb)\b|躯干|身体|服饰/.test(s)) return 'torso';
    return 'accessory';
  }

  function resolveHexFromRig(tok, palette) {
    if (!tok || tok === '.' || tok === ' ') return null;
    if (typeof tok === 'string' && tok.startsWith('#')) return tok;
    const e = palette && palette[tok];
    return typeof e === 'string' ? e : (e && e.hex ? e.hex : null);
  }

  function mapChannelStepToToken(info, rp) {
    const ab = rp.alphabet;
    if (!info) return ab.empty;
    const ch = info.channel;
    const step = Math.max(0, Math.min(3, Number(info.step) || 0));
    if (ch === 'highlight') return ab.highlight || 'W';
    if (ch === 'outline') return info.s > 0.22 ? (ab.garb[3] || 'b') : (ab.ink || 'K');
    if (ch === 'blush') return (ab.blush && ab.blush[0]) || 'P';
    if (ch === 'lip') return (ab.lip && ab.lip[Math.min(ab.lip.length - 1, step)]) || 'L';
    if (ch === 'skin') return (ab.skin && ab.skin[Math.min(ab.skin.length - 1, step)]) || 'F';
    if (ch === 'eye') return (ab.eye && ab.eye[Math.min(ab.eye.length - 1, step)]) || 'e';
    if (ch === 'hair') return (ab.hair && ab.hair[Math.min(ab.hair.length - 1, step)]) || 'h';
    if (ch === 'metal') return (ab.metal && ab.metal[Math.min(ab.metal.length - 1, step)]) || 'M';
    if (ch === 'trim') return (ab.trim && ab.trim[Math.min(ab.trim.length - 1, step)]) || 't';
    if (ch === 'accent') return (ab.accent && ab.accent[Math.min(ab.accent.length - 1, step)]) || 'a';
    if (ch === 'garb' && info.s > 0.35 && info.h >= 32 && info.h <= 62 && info.l >= 0.32) {
      return (ab.trim && ab.trim[Math.min(ab.trim.length - 1, step)]) || 't';
    }
    return (ab.garb && ab.garb[Math.min(ab.garb.length - 1, step)]) || 'g';
  }

  function hueDist(h1, h2) {
    const d = Math.abs(h1 - h2) % 360;
    return d > 180 ? 360 - d : d;
  }

  function isWarmSkinRgb(r, g, b) {
    return r >= 210 && g >= 152 && b >= Math.round(r * 0.54) && (r - b) >= 24 && (r - g) <= 72 && (g - b) <= 58;
  }

  function isSkinShadeRgb(r, g, b) {
    const isPeachShade = r >= 220 && g >= 145 && g <= 190 && b >= 100 && b <= 155 && (r - g) <= 95 && (g - b) <= 62;
    const isWarmDarkShade = r >= 188 && g >= 100 && g <= 165 && b >= 95 && b <= 165 && Math.abs(g - b) <= 24 && (r - g) >= 48;
    return isPeachShade || isWarmDarkShade;
  }

  function isBlushRgb(r, g, b) {
    return r >= 215 && g >= 105 && g <= 165 && b >= 120 && b <= 185 && (r - g) >= 70 && b > g;
  }

  function isLipRgb(r, g, b) {
    return r >= 175 && g <= 105 && b <= 110 && (r - g) >= 85;
  }

  /**
   * 空间 + 色相感知语义通道分类器 (v1.2.0, Zero-DOM):
   * 解决 3 层转图把绿军帽/白战旗/耳机混进 head 槽导致的 hair 通道串色问题。
   */
  function analyzeRigSpatialSemantics(normRig) {
    const wm = Engine.resolveWorldTransforms(normRig);
    const colorStats = new Map();
    const skinCoords = [];
    const layerEntries = [];

    for (let li = 0; li < normRig.layers.length; li++) {
      const L = normRig.layers[li];
      if (!L || L.visible === false || !Array.isArray(L.grid) || !L.grid.length) continue;
      const slot = inferSemanticSlot(L);
      const wt = wm.get(L.id);
      const tx = wt ? wt.mat[4] : (Number(L.x) || 0);
      const ty = wt ? wt.mat[5] : (Number(L.y) || 0);
      layerEntries.push({ layer: L, slot, tx, ty });

      for (let r = 0; r < L.grid.length; r++) {
        const row = L.grid[r];
        for (let c = 0; c < row.length; c++) {
          const hx = resolveHexFromRig(row[c], normRig.palette);
          if (!hx) continue;
          const key = hx.toLowerCase();
          const wx = tx + c, wy = ty + r;
          let st = colorStats.get(key);
          if (!st) {
            const [rr, gg, bb] = Engine.hexToRGBA(hx);
            const [h, s, l] = Engine.rgbToHsl(rr, gg, bb);
            const lum = (0.299 * rr + 0.587 * gg + 0.114 * bb) / 255;
            st = {
              hex: hx, key, r: rr, g: gg, b: bb, h, s, l, lum,
              total: 0, headCnt: 0, torsoCnt: 0, backCnt: 0, nearFaceCnt: 0, inFaceCnt: 0, crownCnt: 0,
              coords: []
            };
            colorStats.set(key, st);
          }
          st.total++;
          if (slot === 'head_base' || slot === 'hair_front' || slot === 'hair_back' || slot === 'headwear') st.headCnt++;
          else if (slot === 'acc_back') st.backCnt++;
          else st.torsoCnt++;
          st.coords.push([wx, wy]);
          if (isWarmSkinRgb(st.r, st.g, st.b)) skinCoords.push([wx, wy]);
        }
      }
    }

    // 1) 定位裸脸锚点包围盒（用中位数抑制离群浅黄像素干扰）
    let faceBox = null;
    if (skinCoords.length >= 6) {
      const xs = skinCoords.map(p => p[0]).sort((a, b) => a - b);
      const ys = skinCoords.map(p => p[1]).sort((a, b) => a - b);
      const medX = xs[Math.floor(xs.length * 0.5)];
      const medY = ys[Math.floor(ys.length * 0.5)];
      const core = skinCoords.filter(p => Math.abs(p[0] - medX) <= 7 && Math.abs(p[1] - medY) <= 6);
      const use = core.length >= 4 ? core : skinCoords;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const p of use) {
        if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
        if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
      }
      faceBox = { minX, maxX, minY, maxY, cx: (minX + maxX) * 0.5, cy: (minY + maxY) * 0.5 };
      for (const st of colorStats.values()) {
        for (const [wx, wy] of st.coords) {
          if (wx >= minX - 1 && wx <= maxX + 1 && wy >= minY - 1 && wy <= maxY + 1) st.inFaceCnt++;
          if (wx >= minX - 4 && wx <= maxX + 4 && wy >= minY - 5 && wy <= maxY + 4) st.nearFaceCnt++;
          if (wx >= minX - 5 && wx <= maxX + 5 && wy >= minY - 9 && wy <= maxY + 1) st.crownCnt++;
        }
      }
    }

    // 2) 先剥离确定性基础通道：highlight / ivory / ink / skin / blush / lip / metal（纯无彩色不进 hair）
    const assigned = new Map();
    const chromaticPool = [];

    for (const st of colorStats.values()) {
      const inFaceRatio = st.total > 0 ? (st.inFaceCnt / st.total) : 0;
      const crownRatio = st.total > 0 ? (st.crownCnt / st.total) : 0;
      const isNeutral = st.s < 0.12;
      const isPaleCrownHair = faceBox && crownRatio >= 0.52 && st.crownCnt >= 6 && st.l >= 0.72 && st.l < 0.97 && st.s < 0.36;
      if (isPaleCrownHair) {
        // 空间优先锁头顶：银白/冰白发色直接归入 hair，不被误判为 metal 或 garb
        assigned.set(st.key, { ...st, channel: 'hair', step: 0 });
      } else if (st.l >= 0.96 && st.s < 0.15) {
        assigned.set(st.key, { ...st, channel: 'highlight', step: 0 });
      } else if (st.l <= 0.18 && st.s < 0.28) {
        assigned.set(st.key, { ...st, channel: 'outline', step: 3 });
      } else if (isNeutral) {
        // 中性灰/银白（如白战旗、金属耳机、钢甲）归入 metal，绝不污染 hair
        assigned.set(st.key, { ...st, channel: 'metal', step: 1 });
      } else if (faceBox && inFaceRatio >= 0.55 && isBlushRgb(st.r, st.g, st.b)) {
        assigned.set(st.key, { ...st, channel: 'blush', step: 0 });
      } else if (faceBox && inFaceRatio >= 0.55 && isLipRgb(st.r, st.g, st.b)) {
        assigned.set(st.key, { ...st, channel: 'lip', step: 0 });
      } else if (
        (isWarmSkinRgb(st.r, st.g, st.b) && (!faceBox || inFaceRatio >= 0.25 || st.nearFaceCnt >= 3)) ||
        (faceBox && (inFaceRatio >= 0.30 || (st.nearFaceCnt >= 2 && st.torsoCnt > 0 && st.backCnt === 0)) && isSkinShadeRgb(st.r, st.g, st.b))
      ) {
        assigned.set(st.key, { ...st, channel: 'skin', step: 1 });
      } else if (faceBox && inFaceRatio >= 0.65 && st.total <= 10 && st.l <= 0.62) {
        assigned.set(st.key, { ...st, channel: 'eye', step: 1 });
      } else {
        chromaticPool.push(st);
      }
    }

    // 3) 对彩色像素按 24° 色相桶做加权聚类，拆出 hair / garb / trim / accent 四大独立色相族
    const buckets = new Array(15).fill(null).map((_, idx) => ({
      idx, centerHue: idx * 24 + 12, items: [], total: 0, nearFace: 0, crown: 0, torso: 0, hueSin: 0, hueCos: 0
    }));
    for (const st of chromaticPool) {
      const bi = Math.min(14, Math.floor((st.h % 360) / 24));
      const b = buckets[bi];
      b.items.push(st);
      b.total += st.total;
      b.nearFace += st.nearFaceCnt;
      b.crown += st.crownCnt;
      b.torso += st.torsoCnt;
      const rad = (st.h * Math.PI) / 180;
      b.hueSin += Math.sin(rad) * st.total;
      b.hueCos += Math.cos(rad) * st.total;
    }
    const activeBuckets = buckets.filter(b => b.total > 0).map(b => ({
      ...b,
      meanHue: ((Math.atan2(b.hueSin, b.hueCos) * 180) / Math.PI + 360) % 360
    }));

    // 3a) 锁定 hair 主色相：优先头顶/脸周紧密区，防止左侧大道具色相抢占 hair
    let hairHue = null;
    if (activeBuckets.length) {
      const byHair = activeBuckets.slice().sort((a, b) => (b.crown * 3.0 + b.nearFace * 1.5 + b.total * 0.2) - (a.crown * 3.0 + a.nearFace * 1.5 + a.total * 0.2));
      hairHue = byHair[0].meanHue;
    }

    // 3b) 锁定 garb 主色相：与 hairHue 色相差 >= 36° 且在躯干/总面积占比最高（军官自动锁定军绿，星旗锁定圣蓝）
    let garbHue = null;
    const nonHair = activeBuckets.filter(b => hairHue === null || hueDist(b.meanHue, hairHue) >= 36);
    if (nonHair.length) {
      const byGarb = nonHair.slice().sort((a, b) => (b.torso * 2.0 + b.total) - (a.torso * 2.0 + a.total));
      garbHue = byGarb[0].meanHue;
    }

    // 3c) 锁定 trim 主色相：与 hairHue & garbHue 均有明显区隔，优先金/暖黄或剩余最大面积簇（军官锁金徽，星旗锁酒红旗杆）
    let trimHue = null;
    const remForTrim = nonHair.filter(b => garbHue === null || hueDist(b.meanHue, garbHue) >= 34);
    if (remForTrim.length) {
      const goldPref = remForTrim.filter(b => b.meanHue >= 22 && b.meanHue <= 66);
      const pickPool = goldPref.length ? goldPref : remForTrim;
      pickPool.sort((a, b) => b.total - a.total);
      trimHue = pickPool[0].meanHue;
    }

    // 3d) 将每个彩色像素分配给最近的已锁定语义通道，其余归 accent（脸周暖色头发阴影优先归 hair 防被吞进背饰）
    for (const st of chromaticPool) {
      const dHair = hairHue !== null ? hueDist(st.h, hairHue) : 999;
      const dGarb = garbHue !== null ? hueDist(st.h, garbHue) : 999;
      const dTrim = trimHue !== null ? hueDist(st.h, trimHue) : 999;
      const nearFaceRatio = st.total > 0 ? (st.nearFaceCnt / st.total) : 0;
      let ch = 'accent';
      if (faceBox && dHair <= 34 && nearFaceRatio >= 0.42 && st.backCnt < st.nearFaceCnt) {
        ch = 'hair';
      } else {
        const minD = Math.min(dHair, dGarb, dTrim);
        if (minD <= 38) {
          if (minD === dHair) ch = 'hair';
          else if (minD === dGarb) ch = 'garb';
          else ch = 'trim';
        } else if (dHair <= 50 && st.nearFaceCnt > st.torsoCnt) {
          ch = 'hair';
        }
      }
      assigned.set(st.key, { ...st, channel: ch, step: 1 });
    }

    // 4) 在每个通道内部按亮度分配精确的 4 阶明暗 rank (0=hi, 1=mid, 2=dark, 3=selout)
    const byChannel = Object.create(null);
    for (const info of assigned.values()) {
      if (!byChannel[info.channel]) byChannel[info.channel] = [];
      byChannel[info.channel].push(info);
    }
    for (const [ch, list] of Object.entries(byChannel)) {
      list.sort((a, b) => b.l - a.l);
      const n = list.length;
      const maxL = list[0].l, minL = list[n - 1].l;
      const span = Math.max(0.08, maxL - minL);
      for (let i = 0; i < n; i++) {
        if (ch === 'metal') {
          const l = list[i].l;
          list[i].step = l >= 0.78 ? 0 : (l >= 0.52 ? 1 : (l >= 0.34 ? 2 : 3));
        } else if (n === 1) {
          list[i].step = list[i].l >= 0.70 ? 0 : (list[i].l <= 0.28 ? 2 : 1);
        } else {
          const rel = (maxL - list[i].l) / span;
          list[i].step = Math.min(3, Math.round(rel * 3));
        }
      }
    }

    // 5) 提取各通道代表主色（按像素频次加权选取中亮主色，避免被极暗描边或极亮高光拉偏）
    const pickChannelHex = (ch, fb) => {
      const list = byChannel[ch];
      if (!list || !list.length) return fb;
      const midCands = list.filter(x => x.step === 1 || x.step === 2);
      const pool = midCands.length ? midCands : list;
      pool.sort((a, b) => b.total - a.total);
      return pool[0].hex;
    };

    const colors = {
      hair:   pickChannelHex('hair', '#885555'),
      eye:    pickChannelHex('eye', '#4e78e0'),
      skin:   (byChannel.skin && byChannel.skin.length ? byChannel.skin[0].hex : '#ffddbb'),
      garb:   pickChannelHex('garb', '#4e7248'),
      trim:   pickChannelHex('trim', '#f2b830'),
      accent: pickChannelHex('accent', '#dd4444'),
      metal:  pickChannelHex('metal', '#94a3b8')
    };

    return { assigned, byChannel, colors, faceBox, layerEntries };
  }

  function buildPaletteFromColors(colors, rp, opts = {}) {
    const lib = opts.rigLib || (typeof globalThis !== 'undefined' ? globalThis.MVU_CHARACTER_RIG_LIB : null);
    const c = colors || {};
    const patchNeutralMetal = (palObj) => {
      if (!palObj || !c.metal) return palObj;
      const [mr, mg, mb] = Engine.hexToRGBA(c.metal);
      const [, ms, ml] = Engine.rgbToHsl(mr, mg, mb);
      if (ms < 0.12 && ml >= 0.45) {
        // 银白/浅灰宽动态金属与战旗色阶：保留白旗亮部与灰阶层次
        palObj.S = { ...(palObj.S || {}), hex: '#e2e4e8' };
        palObj.M = { ...(palObj.M || {}), hex: '#a8acb4' };
        palObj.D = { ...(palObj.D || {}), hex: '#6e727a' };
        palObj.O = { ...(palObj.O || {}), hex: '#40444c' };
      }
      return palObj;
    };
    if (lib && typeof lib.buildProceduralPalettes === 'function') {
      const { cqPalette, mvuPalette } = lib.buildProceduralPalettes(null, null, 'NEUTRAL', false, {
        hair: c.hair, eye: c.eye, skin: c.skin, blush: c.blush,
        garbMain: c.garb || c.garbMain, garbTrim: c.trim || c.garbTrim, accent: c.accent, metal: c.metal
      });
      return { palette: patchNeutralMetal(cqPalette), mvuPalette };
    }
    const mkRamp = (hex, fb) => Engine.deriveCQRamp(hex || fb);
    const hr = mkRamp(c.hair, '#885555'), gr = mkRamp(c.garb || c.garbMain, '#4e7248');
    const tr = mkRamp(c.trim || c.garbTrim, '#f2b830'), mr = mkRamp(c.metal, '#94a3b8');
    const ar = mkRamp(c.accent, '#dd4444'), er = mkRamp(c.eye, '#4e78e0');
    const skin = c.skin || '#ffddbb', skinR = mkRamp(skin, '#ffddbb');
    const pal = patchNeutralMetal({
      K: { hex: '#332233' }, W: { hex: '#f8faf8' }, Y: { hex: '#ccccbb' }, I: { hex: '#f8f6ee' },
      H: { hex: hr.hi }, h: { hex: hr.mid }, d: { hex: hr.dark }, u: { hex: hr.selout },
      G: { hex: gr.hi }, g: { hex: gr.mid }, c: { hex: gr.dark }, b: { hex: gr.selout },
      T: { hex: tr.hi }, t: { hex: tr.mid }, r: { hex: tr.dark }, x: { hex: tr.selout },
      S: { hex: mr.hi }, M: { hex: mr.mid }, D: { hex: mr.dark }, O: { hex: mr.selout },
      A: { hex: ar.hi }, a: { hex: ar.mid }, v: { hex: ar.dark }, z: { hex: ar.selout },
      F: { hex: skin }, f: { hex: skinR.dark }, s: { hex: skinR.selout }, k: { hex: '#775566' },
      P: { hex: c.blush === 'none' ? skin : (c.blush || '#ff8899') },
      L: { hex: '#ee4444' }, l: { hex: '#aa3355' }, E: { hex: '#554444' }, e: { hex: er.mid }, q: { hex: er.dark }
    });
    return { palette: pal, mvuPalette: null };
  }

  function translateRigToIsolatedText(rig, ruleProfile, opts = {}) {
    if (!rig || !Array.isArray(rig.layers)) throw new Error('无效的 Rig 对象，无法转译');
    const rp = createRuleProfile(ruleProfile);
    const norm = Engine.normalizeRig(rig);
    const slotOrder = ['head_base', 'headwear', 'hair_front', 'hair_back', 'torso', 'legs', 'acc_back', 'accessory'];

    const spatial = analyzeRigSpatialSemantics(norm);
    const parts = [];
    let totalOpaque = 0;

    for (let li = 0; li < norm.layers.length; li++) {
      const L = norm.layers[li];
      if (!L || L.visible === false || !Array.isArray(L.grid) || !L.grid.length) continue;
      const slot = inferSemanticSlot(L);

      const semGridRaw = [];
      let opaque = 0;
      const usedTokens = new Set();
      for (let r = 0; r < L.grid.length; r++) {
        const row = L.grid[r];
        let line = '';
        for (let c = 0; c < row.length; c++) {
          const hx = resolveHexFromRig(row[c], norm.palette);
          if (!hx) { line += rp.alphabet.empty; continue; }
          const info = spatial.assigned.get(hx.toLowerCase());
          const tok = mapChannelStepToToken(info, rp);
          line += tok;
          if (tok !== rp.alphabet.empty) { opaque++; usedTokens.add(tok); }
        }
        semGridRaw.push(line);
      }
      if (opaque === 0) continue;
      totalOpaque += opaque;

      const tr = Engine.trimGrid(semGridRaw);
      const grid = tr.empty ? semGridRaw : tr.grid;
      const gh = grid.length, gw = grid[0] ? grid[0].length : 0;
      const slotCfg = rp.slots[slot] || rp.slots.accessory;
      const overRedline = gw > (slotCfg.maxW || 24) || gh > (slotCfg.maxH || 24);

      parts.push({
        slot, id: L.id, name: L.name || slotCfg.label || L.id,
        parentId: L.parentId || null,
        attachSocket: L.attachSocket || (slotCfg.socket && slotCfg.socket !== 'root' ? slotCfg.socket : null),
        x: Number(((Number(L.x) || 0) + (tr.empty ? 0 : tr.offsetX)).toFixed(2)),
        y: Number(((Number(L.y) || 0) + (tr.empty ? 0 : tr.offsetY)).toFixed(2)),
        pivot: [Number((L.pivotX ?? 0.5).toFixed(3)), Number((L.pivotY ?? 0.5).toFixed(3))],
        zIndex: typeof L.zIndex === 'number' ? L.zIndex : (slotCfg.zIndex || li * 10),
        width: gw, height: gh, opaquePixels: opaque,
        usedTokens: Array.from(usedTokens),
        recommendPrimitives: Boolean(overRedline || slotCfg.mode === 'primitives_preferred'),
        grid
      });
    }

    parts.sort((a, b) => {
      const ia = slotOrder.indexOf(a.slot), ib = slotOrder.indexOf(b.slot);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });

    const colors = spatial.colors;

    const bundle = {
      schema: 'MVU_ISOLATED_REF_V1',
      ruleId: rp.id,
      name: norm.name || '未命名参考图',
      stageW: norm.stageW, stageH: norm.stageH,
      colors, parts,
      stats: { partCount: parts.length, totalOpaque }
    };

    const lines = [
      `@MVU_ISOLATED_REF_V1 | rule: ${rp.id} | name: ${bundle.name} | stage: ${bundle.stageW}x${bundle.stageH}`,
      `@COLORS hair:${colors.hair} eye:${colors.eye} skin:${colors.skin} garb:${colors.garb} trim:${colors.trim} accent:${colors.accent} metal:${colors.metal}`,
      ''
    ];
    const wmForRef = Engine.resolveWorldTransforms(norm);
    const dx70 = spatial.faceBox ? Math.round(32 - spatial.faceBox.minX) : null;
    const dy70 = spatial.faceBox ? Math.round(34 - spatial.faceBox.minY) : null;
    const slotNotes = (opts && opts.slotNotes && typeof opts.slotNotes === 'object') ? opts.slotNotes : {};
    for (const pt of parts) {
      const sockTxt = pt.attachSocket || 'root';
      const parentTxt = pt.parentId || 'null';
      const hintTxt = pt.recommendPrimitives ? ' | hint: primitives_preferred' : '';
      const rawDesc = String(slotNotes[pt.id] ?? slotNotes[pt.slot] ?? '').replace(/[|\r\n\[\]]+/g, ' ').trim();
      const descTxt = rawDesc ? ` | desc: ${rawDesc}` : '';
      let ref70Txt = '';
      if (dx70 !== null && dy70 !== null) {
        const wt = wmForRef.get(pt.id);
        const baseL = norm.layers.find(l => l.id === pt.id);
        const trimDx = pt.x - (Number(baseL && baseL.x) || 0);
        const trimDy = pt.y - (Number(baseL && baseL.y) || 0);
        const wx = (wt ? wt.mat[4] : pt.x) + trimDx;
        const wy = (wt ? wt.mat[5] : pt.y) + trimDy;
        ref70Txt = ` | ref70: (${Math.round(wx + dx70)},${Math.round(wy + dy70)})`;
      }
      const ancName = inferAnchorForSlot(pt.slot, pt.width, pt.height, pt.x, pt.y);
      const fmt = (opts && opts.format) ? opts.format : 'y_delta';
      if (fmt === 'y_delta') {
        const yRows = encodeGridToYDelta(pt.grid, { emptyChar: rp.alphabet.empty, keyframeInterval: 6 });
        lines.push(`=== [SLOT: ${pt.slot} | id: ${pt.id} | size: ${pt.width}x${pt.height} | anchor: ${ancName} | format: y_delta | socket: ${sockTxt} | parent: ${parentTxt} | pos: (${pt.x},${pt.y})${ref70Txt} | pivot: (${pt.pivot[0]},${pt.pivot[1]}) | z: ${pt.zIndex}${descTxt}${hintTxt}] ===`);
        for (const row of yRows) lines.push(row);
      } else {
        lines.push(`=== [SLOT: ${pt.slot} | id: ${pt.id} | size: ${pt.width}x${pt.height} | anchor: ${ancName} | socket: ${sockTxt} | parent: ${parentTxt} | pos: (${pt.x},${pt.y})${ref70Txt} | pivot: (${pt.pivot[0]},${pt.pivot[1]}) | z: ${pt.zIndex}${descTxt}${hintTxt}] ===`);
        for (const row of pt.grid) lines.push(row);
      }
      lines.push(`=== [/SLOT: ${pt.slot}] ===`);
      lines.push('');
    }
    return { bundle, isolatedText: lines.join('\n').trim(), stats: bundle.stats };
  }

  /* ==================== Y-DELTA 1D CANVAS v2.1 (唯一标准 1D 语法 · 5 条正交规则 · 100% 像素级无损) ==================== */
  function compressRowRle(row) {
    const s = String(row || '');
    if (!s) return '';
    let out = '', i = 0;
    while (i < s.length) {
      const ch = s[i];
      let j = i + 1;
      while (j < s.length && s[j] === ch) j++;
      const run = j - i;
      out += (run >= 4) ? (ch + run) : s.slice(i, j);
      i = j;
    }
    return out;
  }

  function expandRowRle(row) {
    const s = String(row || '');
    if (!/[0-9]/.test(s)) return s;
    return s.replace(/([^0-9])(\d+)/g, (_, ch, n) => {
      const cnt = Number(n);
      if (!Number.isFinite(cnt) || cnt <= 0) return '';
      return ch.repeat(Math.min(128, Math.floor(cnt)));
    });
  }

  function expandMirrorIFrame(rawBody) {
    const s = String(rawBody || '').trim();
    if (s.startsWith('||')) {
      const half = expandRowRle(s.slice(2));
      if (!half) return '';
      return half + half.slice(0, -1).split('').reverse().join('');
    }
    if (s.startsWith('|')) {
      const half = expandRowRle(s.slice(1));
      if (!half) return '';
      return half + half.split('').reverse().join('');
    }
    return expandRowRle(s);
  }

  function applyYDeltaRow(prevArr, expr, emptyChar = '.') {
    let row = prevArr.slice();
    const ops = String(expr || '').replace(/^~+/, '').trim().split(/\s+/).filter(Boolean);
    const findBounds = (arr) => {
      let l = -1, r = -1;
      for (let i = 0; i < arr.length; i++) {
        if (arr[i] !== emptyChar) { if (l < 0) l = i; r = i; }
      }
      return { l, r };
    };
    const ensureIndex = (idx) => {
      if (idx < 0) {
        const pad = -idx;
        row = new Array(pad).fill(emptyChar).concat(row);
        return { shift: pad, idx: 0 };
      }
      if (idx >= row.length) {
        while (row.length <= idx) row.push(emptyChar);
      }
      return { shift: 0, idx };
    };
    let shiftAcc = 0;
    let freshWelded = false;

    for (const op of ops) {
      if (op === '=') continue;
      // 相对左缘/右缘续接新段 ~@L[±k]:str / ~@R[±k]:str（支持同行双岛并焊）
      const contM = op.match(/^@([LR])([+-]\d+)?:(.+)$/);
      if (contM) {
        const side = contM[1];
        const delta = contM[2] ? (Number(contM[2]) || 0) : 0;
        const { l, r } = findBounds(prevArr);
        const chars = expandRowRle(contM[3]).split('');
        if (!freshWelded) {
          row = new Array(prevArr.length).fill(emptyChar);
          freshWelded = true;
        }
        let start;
        if (side === 'L') {
          const baseL = l < 0 ? 0 : l;
          start = baseL + delta + shiftAcc;
        } else {
          const baseR = r < 0 ? (prevArr.length - 1) : r;
          start = baseR + delta + shiftAcc - Math.max(0, chars.length - 1);
        }
        if (start < 0) {
          const pad = -start;
          row = new Array(pad).fill(emptyChar).concat(row);
          shiftAcc += pad;
          start = 0;
        }
        ensureIndex(start + chars.length - 1);
        for (let i = 0; i < chars.length; i++) row[start + i] = chars[i];
        continue;
      }
      // 垂直斜移 <N / >N
      const shM = op.match(/^([<>])(\d*)$/);
      if (shM) {
        const n = Math.max(1, Number(shM[2]) || 1);
        if (shM[1] === '>') {
          row = new Array(n).fill(emptyChar).concat(row);
          let trimR = 0;
          while (trimR < n && row.length > 1 && row[row.length - 1] === emptyChar) { row.pop(); trimR++; }
        } else {
          let cut = 0;
          while (cut < n && row.length > 1 && row[0] === emptyChar) { row.shift(); cut++; }
          if (cut < n) shiftAcc += (n - cut);
          for (let i = 0; i < cut; i++) row.push(emptyChar);
        }
        continue;
      }
      // 边缘外扩 +L(str) / +R(str)
      const addM = op.match(/^\+([LR])\(([^)]+)\)$/);
      if (addM) {
        const chars = expandRowRle(addM[2]).split('');
        const { l, r } = findBounds(row);
        if (l < 0) { row = chars.slice(); continue; }
        if (addM[1] === 'L') {
          let start = l - chars.length;
          if (start < 0) {
            const pad = -start;
            row = new Array(pad).fill(emptyChar).concat(row);
            shiftAcc += pad;
            start = 0;
          }
          for (let i = 0; i < chars.length; i++) row[start + i] = chars[i];
        } else {
          const start = r + 1;
          ensureIndex(start + chars.length - 1);
          for (let i = 0; i < chars.length; i++) row[start + i] = chars[i];
        }
        continue;
      }
      // 边缘内收 -L<N> / -R<N>
      const subM = op.match(/^-([LR])(\d*)$/);
      if (subM) {
        const n = Math.max(1, Number(subM[2]) || 1);
        const { l, r } = findBounds(row);
        if (l < 0) continue;
        if (subM[1] === 'L') {
          for (let i = 0; i < n && l + i <= r; i++) row[l + i] = emptyChar;
        } else {
          for (let i = 0; i < n && r - i >= l; i++) row[r - i] = emptyChar;
        }
        continue;
      }
      // 相对/绝对局部覆写 L[±k]:str | R[±k]:str | C[±k]:str | @col:str
      const ovM = op.match(/^(L(?:[+-]\d+)?|R(?:[+-]\d+)?|C[+-]?\d*|@\d+):(.+)$/);
      if (ovM) {
        const anchorSpec = ovM[1];
        const chars = expandRowRle(ovM[2]).split('');
        const { l, r } = findBounds(row);
        let pos = 0;
        if (anchorSpec.startsWith('L')) {
          const delta = anchorSpec.length > 1 ? (Number(anchorSpec.slice(1)) || 0) : 0;
          pos = (l < 0 ? 0 : l) + delta;
        } else if (anchorSpec.startsWith('R')) {
          const delta = anchorSpec.length > 1 ? (Number(anchorSpec.slice(1)) || 0) : 0;
          pos = (r < 0 ? 0 : r) + delta - (chars.length - 1);
        } else if (anchorSpec.startsWith('C')) {
          const delta = Number(anchorSpec.slice(1)) || 0;
          const mid = (l < 0 ? Math.floor(row.length / 2) : Math.floor((l + r) / 2)) + delta;
          pos = mid - Math.floor(chars.length / 2);
        } else {
          pos = (Number(anchorSpec.slice(1)) || 0) + shiftAcc;
        }
        if (pos < 0) {
          const pad = -pos;
          row = new Array(pad).fill(emptyChar).concat(row);
          shiftAcc += pad;
          pos = 0;
        }
        ensureIndex(pos + chars.length - 1);
        for (let i = 0; i < chars.length; i++) row[pos + i] = chars[i];
      }
    }
    return { row, leftPad: shiftAcc };
  }

  function compileYDeltaSlot(yRows, emptyChar = '.', minWidth = 0) {
    if (!Array.isArray(yRows) || !yRows.length) return [];
    // 锁定基准中轴宽度 axisW，防止后续 ~>N 局部扩宽导致 ^ / | / || 居中轴右偏
    let axisW = Math.max(0, Number(minWidth) || 0);
    for (const rawItem of yRows) {
      const s = String(rawItem || '').trim();
      if (!s || s.startsWith('~')) continue;
      const body = s.startsWith('^') ? s.slice(1) : s;
      const len = expandMirrorIFrame(body).length;
      if (len > axisW) axisW = len;
    }
    if (axisW < 1) axisW = 1;

    const built = [];
    let maxW = axisW;
    let axisLeftOffset = 0;

    // 统一左补空并同步扩张 maxW，彻底杜绝 ~<N / +L / 左偏扩宽时右侧像素被截断
    const prependLeftPad = (padN) => {
      if (padN <= 0) return;
      axisLeftOffset += padN;
      const pad = new Array(padN).fill(emptyChar);
      for (let j = 0; j < built.length; j++) {
        built[j] = pad.concat(built[j]);
        if (built[j].length > maxW) maxW = built[j].length;
      }
      if (axisLeftOffset + axisW > maxW) maxW = axisLeftOffset + axisW;
    };

    for (let i = 0; i < yRows.length; i++) {
      const raw = String(yRows[i] || '').trim();
      if (!raw) continue;

      // 批量重复上一行 ~=N 或 ~repeat(N) (1..32)
      const repM = raw.match(/^~(?:=\s*|repeat\(\s*)(\d+)\s*\)?$/i);
      if (repM && built.length > 0) {
        const cnt = Math.min(32, Math.max(1, Number(repM[1]) || 1));
        const prev = built[built.length - 1];
        for (let k = 0; k < cnt; k++) built.push(prev.slice());
        continue;
      }

      // v2.5 批量斜移重复上一行：~>1*12 / ~<1*10 / ~>2*6（1..32 次，消灭手数空格）
      const stepShiftM = raw.match(/^~([<>])(\d*)\*(\d+)$/);
      if (stepShiftM && built.length > 0) {
        const dir = stepShiftM[1];
        const step = Math.max(1, Number(stepShiftM[2]) || 1);
        const cnt = Math.min(32, Math.max(1, Number(stepShiftM[3]) || 1));
        const singleOp = `~${dir}${step}`;
        for (let k = 0; k < cnt; k++) {
          const prev = built[built.length - 1];
          const res = applyYDeltaRow(prev, singleOp, emptyChar);
          if (res.leftPad > 0) prependLeftPad(res.leftPad);
          built.push(res.row);
          if (res.row.length > maxW) maxW = res.row.length;
        }
        continue;
      }

      // v2.5 通用斜线步进宏：~step(count, dx, pattern)（如 ~step(18, +1, rx)）
      const stepMacroM = raw.match(/^~step\(\s*(\d+)\s*,\s*([+-]?\d+)\s*(?:,\s*['"]?([^'")]+?)['"]?\s*)?\)$/i);
      if (stepMacroM) {
        const cnt = Math.min(32, Math.max(1, Number(stepMacroM[1]) || 1));
        const dx = Math.max(-4, Math.min(4, Number(stepMacroM[2]) || 0));
        const patRaw = (stepMacroM[3] || '').trim();
        if (!patRaw && built.length > 0) {
          const singleOp = dx === 0 ? '~=' : (dx > 0 ? `~>${dx}` : `~<${-dx}`);
          for (let k = 0; k < cnt; k++) {
            const prev = built[built.length - 1];
            const res = applyYDeltaRow(prev, singleOp, emptyChar);
            if (res.leftPad > 0) prependLeftPad(res.leftPad);
            built.push(res.row);
            if (res.row.length > maxW) maxW = res.row.length;
          }
          continue;
        }
        if (patRaw) {
          const chars = expandRowRle(patRaw).split('');
          let baseCol = axisLeftOffset;
          if (built.length > 0) {
            const prev = built[built.length - 1];
            const firstNonEmpty = prev.findIndex(ch => ch !== emptyChar);
            if (firstNonEmpty >= 0) baseCol = firstNonEmpty;
          }
          for (let k = 1; k <= cnt; k++) {
            let start = baseCol + dx * k;
            if (start < 0) {
              const padN = -start;
              prependLeftPad(padN);
              baseCol += padN;
              start = 0;
            }
            const rowLen = Math.max(maxW, start + chars.length);
            const arr = new Array(rowLen).fill(emptyChar);
            for (let ci = 0; ci < chars.length; ci++) arr[start + ci] = chars[ci];
            built.push(arr);
            if (arr.length > maxW) maxW = arr.length;
          }
          continue;
        }
      }

      // 垂直倒序镜像 ~mirrorY | ~mirrorY(k) | ~mirrorY-1 | ~mirrorY(k,-1)
      const mirM = raw.match(/^~mirrorY(?:\(\s*(\d+)?\s*(?:,\s*(-1|odd))?\s*\)|(-1))?$/i);
      if (mirM && built.length > 0) {
        const skipLast = Boolean(mirM[2] || mirM[3]);
        const endIdx = skipLast ? (built.length - 2) : (built.length - 1);
        const reqK = mirM[1] ? Math.min(64, Math.max(1, Number(mirM[1]) || 1)) : (endIdx + 1);
        const startIdx = Math.max(0, endIdx - reqK + 1);
        const toAdd = [];
        for (let r = endIdx; r >= startIdx; r--) toAdd.push(built[r].slice());
        for (const rArr of toAdd) built.push(rArr);
        continue;
      }

      if (raw.startsWith('~')) {
        if (built.length === 0) continue; // 防护：首行误写差分指令时不把 '~' 画入网格
        const prev = built[built.length - 1];
        const res = applyYDeltaRow(prev, raw, emptyChar);
        if (res.leftPad > 0) prependLeftPad(res.leftPad);
        built.push(res.row);
        if (res.row.length > maxW) maxW = res.row.length;
      } else if (raw.startsWith('^') || raw.startsWith('|')) {
        const body = raw.startsWith('^') ? raw.slice(1) : raw;
        const exp = expandMirrorIFrame(body);
        // 严格按锁定中轴 (axisLeftOffset + axisW/2) 居中，不受 ~>N 扩宽影响
        let padL = axisLeftOffset + Math.floor((axisW - exp.length) / 2);
        if (padL < 0) {
          prependLeftPad(-padL);
          padL = 0;
        }
        const totalW = Math.max(maxW, padL + exp.length);
        const padR = totalW - padL - exp.length;
        const arr = (emptyChar.repeat(padL) + exp + emptyChar.repeat(padR)).split('');
        built.push(arr);
        if (arr.length > maxW) maxW = arr.length;
      } else {
        const exp = expandMirrorIFrame(raw);
        const arr = (emptyChar.repeat(axisLeftOffset) + exp).split('');
        built.push(arr);
        if (arr.length > maxW) maxW = arr.length;
      }
    }
    const finalW = built.reduce((w, a) => (a.length > w ? a.length : w), maxW);
    return built.map(arr => {
      const s = arr.join('');
      return s.length >= finalW ? s.slice(0, finalW) : s + emptyChar.repeat(finalW - s.length);
    });
  }

  function encodeGridToYDelta(rawGrid, opts = {}) {
    const emptyChar = opts.emptyChar || '.';
    const keyframeInterval = Math.max(2, Number(opts.keyframeInterval) || 6);
    const grid = normalizeGridRows(rawGrid, emptyChar);
    if (!grid.length) return [];
    const gw = grid[0].length;
    const rawOut = [];

    const encodeIFrame = (s) => {
      let l = 0, r = s.length - 1;
      while (l <= r && s[l] === emptyChar) l++;
      while (r >= l && s[r] === emptyChar) r--;
      const rawRle = compressRowRle(s);
      if (l > r) return rawRle;
      const padL = l, padR = s.length - 1 - r;
      const core = s.slice(l, r + 1);
      let best = rawRle;
      if ((padL + padR) >= 2 && padL === Math.floor((gw - core.length) / 2)) {
        const centered = '^' + compressRowRle(core);
        if (centered.length < best.length) best = centered;
        // 检测严格左右对称，输出 |half 或 ||half
        const rev = core.split('').reverse().join('');
        if (core === rev && core.length >= 4) {
          const mir = (core.length % 2 === 0)
            ? ('|' + compressRowRle(core.slice(0, core.length / 2)))
            : ('||' + compressRowRle(core.slice(0, (core.length + 1) / 2)));
          if (mir.length < best.length) best = mir;
        }
      }
      return best;
    };

    const shiftStr = (s, dx) => {
      if (dx === 0) return s;
      if (dx > 0) return emptyChar.repeat(dx) + s.slice(0, Math.max(0, s.length - dx));
      const n = -dx;
      return s.slice(Math.min(s.length, n)) + emptyChar.repeat(Math.min(s.length, n));
    };

    const findBoundsStr = (s) => {
      let l = -1, r = -1;
      for (let i = 0; i < s.length; i++) if (s[i] !== emptyChar) { if (l < 0) l = i; r = i; }
      return { l, r };
    };

    const tryEdgeDelta = (prev, cur) => {
      const pb = findBoundsStr(prev), cb = findBoundsStr(cur);
      if (pb.l < 0 || cb.l < 0) return null;
      const ovL = Math.max(pb.l, cb.l), ovR = Math.min(pb.r, cb.r);
      if (ovL > ovR) return null;
      // 仅允许内芯一致（允许左右外沿 1px 柔边随扩缩更新为内部填充色）
      if (ovR - ovL >= 2 && prev.slice(ovL + 1, ovR) !== cur.slice(ovL + 1, ovR)) return null;
      if (ovR - ovL < 2 && prev.slice(ovL, ovR + 1) !== cur.slice(ovL, ovR + 1)) return null;
      const ops = [];
      if (cb.l < pb.l) ops.push('+L(' + compressRowRle(cur.slice(cb.l, pb.l)) + ')');
      else if (cb.l > pb.l) ops.push('-L' + (cb.l - pb.l));
      if (cb.r > pb.r) ops.push('+R(' + compressRowRle(cur.slice(pb.r + 1, cb.r + 1)) + ')');
      else if (cb.r < pb.r) ops.push('-R' + (pb.r - cb.r));
      if (!ops.length) return prev === cur ? '~=' : null;
      // 若原边界像素发生 1px 柔边->主色变化，顺带补齐局部覆写（严格保真）
      if (prev[ovL] !== cur[ovL]) ops.push('L+' + (ovL - cb.l) + ':' + cur[ovL]);
      if (ovR !== ovL && prev[ovR] !== cur[ovR]) ops.push('R-' + (cb.r - ovR) + ':' + cur[ovR]);
      return '~' + ops.join(' ');
    };

    for (let r = 0; r < grid.length; r++) {
      const cur = grid[r];
      const iFrame = encodeIFrame(cur);
      if (r === 0 || (r % keyframeInterval === 0)) {
        rawOut.push(iFrame);
        continue;
      }
      const prev = grid[r - 1];
      let bestP = null;

      // 优先检测纯净边缘扩缩 (+L / +R / -L / -R)
      const edgeCand = tryEdgeDelta(prev, cur);
      if (edgeCand && (!bestP || edgeCand.length < bestP.length)) bestP = edgeCand;

      for (const dx of [0, 1, -1]) {
        if (dx > 0 && prev.slice(gw - dx).replaceAll(emptyChar, '').length > 0) continue;
        if (dx < 0 && prev.slice(0, -dx).replaceAll(emptyChar, '').length > 0) continue;
        const base = shiftStr(prev, dx);
        const edits = [];
        let c = 0;
        let simArr = base.split('');
        while (c < gw) {
          if (base[c] === cur[c]) { c++; continue; }
          let j = c;
          while (j < gw && base[j] !== cur[j]) j++;
          const seg = cur.slice(c, j);
          const segRle = compressRowRle(seg);
          const sb = findBoundsStr(simArr.join(''));
          if (sb.l >= 0 && c >= sb.l) {
            const fromL = `L+${c - sb.l}:${segRle}`;
            const fromR = (j - 1 <= sb.r) ? `R-${sb.r - (j - 1)}:${segRle}` : null;
            edits.push((fromR && fromR.length < fromL.length) ? fromR : fromL);
          } else {
            edits.push(`@${c}:${segRle}`);
          }
          for (let k = c; k < j; k++) simArr[k] = cur[k];
          c = j;
        }
        if (edits.length > 3) continue;
        const head = dx === 0 ? (edits.length ? '' : '=') : (dx > 0 ? `>${dx}` : `<${-dx}`);
        const expr = '~' + [head, ...edits].filter(Boolean).join(' ');
        if (!bestP || expr.length < bestP.length) bestP = expr;
      }
      rawOut.push((bestP && bestP.length < iFrame.length) ? bestP : iFrame);
    }

    // 合并连续的 ~= 为 ~=N
    const folded = [];
    for (let i = 0; i < rawOut.length; i++) {
      if (rawOut[i] === '~=') {
        let j = i + 1;
        while (j < rawOut.length && rawOut[j] === '~=' && (j - i) < 32) j++;
        const run = j - i;
        folded.push(run > 1 ? ('~=' + run) : '~=');
        i = j - 1;
      } else {
        folded.push(rawOut[i]);
      }
    }
    return folded;
  }

  function parseIsolatedText(rawText) {
    const txt = String(rawText || '').replace(RE_THINK, '').trim();
    if (!txt) throw new Error('隔离文本为空');
    const lines = txt.split(/\r?\n/);
    let ruleId = 'cq_semantic_v1', name = '反编译角色', stageW = 32, stageH = 32;
    const colors = {}, parts = [];
    let cur = null;

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      if (line.startsWith('@MVU_ISOLATED_REF_V1')) {
        const rm = line.match(/rule:\s*([^\s|]+)/); if (rm) ruleId = rm[1];
        const nm = line.match(/name:\s*([^|]+)/); if (nm) name = nm[1].trim();
        const sm = line.match(/stage:\s*(\d+)x(\d+)/i); if (sm) { stageW = Number(sm[1]) || 32; stageH = Number(sm[2]) || 32; }
        continue;
      }
      if (line.startsWith('@COLORS')) {
        const kvRe = /([a-zA-Z_]+)\s*:\s*(#[0-9a-fA-F]{3,8}|none)/g;
        let m;
        while ((m = kvRe.exec(line)) !== null) colors[m[1]] = m[2];
        continue;
      }
      if (line.startsWith('=== [SLOT:')) {
        const inner = line.replace(/^===\s*\[/, '').replace(/\]\s*===$/, '');
        const getField = (k) => { const m = inner.match(new RegExp(k + ':\\s*([^|\\]]+)')); return m ? m[1].trim() : null; };
        const posM = (getField('pos') || '').match(/\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)/);
        const pivM = (getField('pivot') || '').match(/\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)/);
        const parentRaw = getField('parent'), sockRaw = getField('socket');
        const sizeM = (getField('size') || '').match(/(\d+)x(\d+)/i);
        cur = {
          slot: getField('SLOT') || 'accessory',
          id: getField('id') || ('slot_' + parts.length),
          desc: getField('desc') || '',
          width: sizeM ? Number(sizeM[1]) : 0,
          parentId: (!parentRaw || parentRaw === 'null') ? null : parentRaw,
          attachSocket: (!sockRaw || sockRaw === 'root' || sockRaw === 'null') ? null : sockRaw,
          x: posM ? Number(posM[1]) : 0, y: posM ? Number(posM[2]) : 0,
          pivot: pivM ? [Number(pivM[1]), Number(pivM[2])] : [0.5, 0.5],
          zIndex: Number(getField('z')) || parts.length * 10,
          yRows: [],
          grid: []
        };
        continue;
      }
      if (line.startsWith('=== [/SLOT:')) {
        if (cur && cur.yRows.length) {
          cur.grid = compileYDeltaSlot(cur.yRows, '.', cur.width || 0);
          parts.push(cur);
        }
        cur = null;
        continue;
      }
      if (cur) cur.yRows.push(line);
    }
    if (!parts.length) throw new Error('隔离文本中未解析到任何有效 [SLOT] 像素块');
    return { schema: 'MVU_ISOLATED_REF_V1', ruleId, name, stageW, stageH, colors, parts };
  }

  function normalizeGridRows(rows, emptyChar = '.') {
    if (!Array.isArray(rows) || !rows.length) return [];
    const maxW = Math.max(1, ...rows.map(r => String(r || '').length));
    return rows.map(r => {
      const s = String(r || '');
      return s.length >= maxW ? s.slice(0, maxW) : s + emptyChar.repeat(maxW - s.length);
    });
  }

  /* ==================== v3.2 纯通用 CQ 质感管线（Zero-DOM / Zero-Preset） ==================== */
  const SHADE_CHANNELS = [
    { hi: 'H', mid: 'h', dark: 'd', rim: 'u' },
    { hi: 'G', mid: 'g', dark: 'c', rim: 'b' },
    { hi: 'T', mid: 't', dark: 'r', rim: 'x' },
    { hi: 'S', mid: 'M', dark: 'D', rim: 'O' },
    { hi: 'A', mid: 'a', dark: 'v', rim: 'z' }
  ];

  const TOKEN_TO_RIM = Object.freeze({
    H: 'u', h: 'u', d: 'u', u: 'u',
    G: 'b', g: 'b', c: 'b', b: 'b',
    T: 'x', t: 'x', r: 'x', x: 'x',
    S: 'O', M: 'O', D: 'O', O: 'O',
    A: 'z', a: 'z', v: 'z', z: 'z',
    F: 's', f: 's', s: 'k', k: 'k',
    W: 'M', I: 'M', Y: 'D', K: 'K', P: 's', L: 'l', l: 'k'
  });

  const TOKEN_TO_TOP_SOFT_RIM = Object.freeze({
    H: 'd', G: 'c', T: 'r', S: 'M', A: 'v', W: 'Y', I: 'Y'
  });

  const AO_STEP_DOWN = Object.freeze({
    H: 'h', h: 'd', d: 'u',
    G: 'g', g: 'c', c: 'b',
    T: 't', t: 'r', r: 'x',
    S: 'M', M: 'D', D: 'O',
    A: 'a', a: 'v', v: 'z',
    F: 'f', f: 's',
    W: 'I', I: 'Y', P: 'f'
  });

  /** 归一化常见顺手写法（如小写 m -> 金属主色 M，空格 -> 透明符） */
  function normalizeSemanticGridChars(grid, emptyChar = '.') {
    if (!Array.isArray(grid)) return [];
    return grid.map(row => String(row || '').replace(/m/g, 'M').replace(/ /g, emptyChar));
  }

  const SEMANTIC_WORD_TO_TOKEN = Object.freeze({
    empty: '.', none: '.', transparent: '.', erase: '.', clear: '.',
    hair: 'h', hair_hi: 'H', hair_dark: 'd', hair_rim: 'u',
    garb: 'g', cloth: 'g', coat: 'g', garb_hi: 'G', garb_dark: 'c', garb_rim: 'b',
    trim: 't', gold: 't', brass: 't', trim_hi: 'T', trim_dark: 'r',
    metal: 'M', steel: 'M', silver: 'S', iron: 'D',
    accent: 'a', glow: 'A', gem: 'a',
    skin: 'F', blush: 'P', lip: 'L', eye: 'e',
    white: 'W', highlight: 'W', ivory: 'I', black: 'K', ink: 'K', dark: 'K'
  });

  function sanitizePrimitiveToken(rawTok, palette = null, fallback = 'g') {
    const s = String(rawTok ?? '').trim();
    if (!s || s === '.' || s === ' ') return '.';
    if (s.length === 1) return s === 'm' ? 'M' : s;
    const low = s.toLowerCase();
    if (SEMANTIC_WORD_TO_TOKEN[low]) return SEMANTIC_WORD_TO_TOKEN[low];
    if (s.startsWith('#') && palette && typeof palette === 'object' && typeof Engine.hexToRGBA === 'function') {
      const [r1, g1, b1] = Engine.hexToRGBA(s);
      let bestK = fallback, bestD = Infinity;
      for (const [k, v] of Object.entries(palette)) {
        if (k.length !== 1 || k === '.') continue;
        const hx = typeof v === 'string' ? v : (v && v.hex);
        if (!hx) continue;
        const [r2, g2, b2] = Engine.hexToRGBA(hx);
        const d = 0.30 * (r1 - r2) ** 2 + 0.59 * (g1 - g2) ** 2 + 0.11 * (b1 - b2) ** 2;
        if (d < bestD) { bestD = d; bestK = k; }
      }
      return bestK;
    }
    return fallback;
  }

  function sanitizePrimitivesList(primitives, palette, slotKey) {
    if (!Array.isArray(primitives)) return [];
    const slotFallback = (slotKey === 'hair_front' || slotKey === 'hair_back') ? 'h'
      : (slotKey === 'face_mask' || slotKey === 'prop_front' ? 'M' : (slotKey === 'companion' ? 'a' : 'g'));
    return primitives.map((p) => {
      if (!p || typeof p !== 'object') return p;
      const opLow = String(p.op || '').toLowerCase();
      if (p.erase === true || opLow === 'cut' || opLow === 'carve') return p;
      const raw = p.color != null ? p.color : p.token;
      if (raw == null) return p;
      const clean = sanitizePrimitiveToken(raw, palette, slotFallback);
      return clean === raw ? p : Object.assign({}, p, { color: clean });
    });
  }

  /**
   * 通用槽位栅格合成器（带原点偏移保留，防 subShapes 负 dx/dy 漂移）
   */
  function compileSlotGridWithOrigin(spec, slotCfg, emptyChar = '.', opts = {}) {
    const defW = Number(opts.defaultW) || slotCfg.maxW || 24;
    const defH = Number(opts.defaultH) || slotCfg.maxH || 24;
    const pal = opts.palette || null;
    const slotKey = opts.slotKey || '';

    const overlayGrids = (items, emp) => {
      const valid = items.filter(it => it.grid && it.grid.length && it.grid[0] && it.grid[0].length);
      if (!valid.length) return { grid: [], offX: 0, offY: 0 };
      if (valid.length === 1) return { grid: valid[0].grid, offX: valid[0].dx || 0, offY: valid[0].dy || 0 };
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const it of valid) {
        const gh = it.grid.length, gw = it.grid[0].length;
        if (it.dx < minX) minX = it.dx;
        if (it.dy < minY) minY = it.dy;
        if (it.dx + gw > maxX) maxX = it.dx + gw;
        if (it.dy + gh > maxY) maxY = it.dy + gh;
      }
      const outW = Math.max(1, maxX - minX), outH = Math.max(1, maxY - minY);
      const mat = Array.from({ length: outH }, () => new Array(outW).fill(emp));
      for (const it of valid) {
        for (let r = 0; r < it.grid.length; r++) {
          const row = it.grid[r];
          for (let c = 0; c < row.length; c++) {
            const ch = row[c];
            if (ch && ch !== emp && ch !== ' ') mat[r + it.dy - minY][c + it.dx - minX] = ch;
          }
        }
      }
      return { grid: mat.map(r => r.join('')), offX: minX, offY: minY };
    };

    const rasterOne = (sub) => {
      if (!sub || typeof sub !== 'object') return { grid: [], offX: 0, offY: 0 };
      let baseG = [];
      if (Array.isArray(sub.primitives) && sub.primitives.length && typeof Engine.rasterizePrimitivesToGrid === 'function') {
        const pw = Number(sub.w) || Number(spec.w) || defW;
        const ph = Number(sub.h) || Number(spec.h) || defH;
        const safePrims = sanitizePrimitivesList(sub.primitives, pal, slotKey);
        baseG = Engine.rasterizePrimitivesToGrid(pw, ph, safePrims, { matrix: false, mirrorX: Boolean(sub.mirrorX) });
        const hasCutout = safePrims.some(pr => pr && (pr.color === '.' || pr.erase === true || pr.op === 'cut' || pr.op === 'carve'));
        const hasBulkShape = safePrims.some(pr => pr && /^(poly|polygon|rotellipse|rotated_ellipse|ellipse|circle)$/i.test(String(pr.op || '')));
        const isAiry = (spec.rimStyle === 'none' || spec.blendMode === 'add');
        if (typeof Engine.cleanupVectorGrid === 'function' && sub.cleanup !== false) {
          baseG = Engine.cleanupVectorGrid(baseG, {
            fillPinholes: !hasCutout,
            removeOrphans: !isAiry,
            pruneSpurs: hasBulkShape && !hasCutout && !isAiry
          });
        }
      }
      const rawY = extractSlotRows(sub);
      const yG = rawY.length ? compileYDeltaSlot(rawY, emptyChar, Number(sub.w) || 0) : [];
      if (baseG.length && yG.length) {
        return overlayGrids([{ grid: baseG, dx: 0, dy: 0 }, { grid: yG, dx: Math.round(Number(sub.yDx) || 0), dy: Math.round(Number(sub.yDy) || 0) }], emptyChar);
      }
      return { grid: baseG.length ? baseG : yG, offX: 0, offY: 0 };
    };

    if (Array.isArray(spec.subShapes) && spec.subShapes.length) {
      const layers = [];
      const selfRes = rasterOne(spec);
      if (selfRes.grid.length) layers.push({ grid: selfRes.grid, dx: selfRes.offX, dy: selfRes.offY });
      for (const sub of spec.subShapes) {
        const res = rasterOne(sub);
        if (res.grid.length) layers.push({ grid: res.grid, dx: Math.round(Number(sub.dx) || 0) + res.offX, dy: Math.round(Number(sub.dy) || 0) + res.offY });
      }
      const merged = overlayGrids(layers, emptyChar);
      return { grid: normalizeSemanticGridChars(merged.grid, emptyChar), offX: merged.offX, offY: merged.offY };
    }
    const one = rasterOne(spec);
    return { grid: normalizeSemanticGridChars(one.grid, emptyChar), offX: one.offX, offY: one.offY };
  }

  function compileSlotGridComposite(spec, slotCfg, emptyChar = '.', opts = {}) {
    return compileSlotGridWithOrigin(spec, slotCfg, emptyChar, opts).grid;
  }

  /**
   * 通用 CQ 方向光自动 4 阶着色器（纯几何拓扑，零题材绑定）
   * - 仅对未手写明暗阶的平涂材质通道自动注入顶部迎光高光(hi)与底部/左侧背光暗面(dark)
   * - 100% 保留画师手动点绘的 H/G/T/S/A/W/K 高光与纹饰
   */
  function applyDirectionalAutoShade(grid, opts = {}) {
    if (!Array.isArray(grid) || !grid.length) return grid;
    const emp = opts.emptyChar || '.';
    const mode = opts.mode; // true | false | 'auto'
    if (mode === false) return grid;

    const gh = grid.length, gw = grid[0] ? grid[0].length : 0;
    if (gw < 2 || gh < 2) return grid;

    const chanStats = new Map();
    for (const chCfg of SHADE_CHANNELS) {
      let midCnt = 0, detailCnt = 0, minR = gh, maxR = -1;
      for (let r = 0; r < gh; r++) {
        for (let c = 0; c < gw; c++) {
          const ch = grid[r][c];
          if (ch === chCfg.mid) {
            midCnt++;
            if (r < minR) minR = r;
            if (r > maxR) maxR = r;
          } else if (ch === chCfg.hi || ch === chCfg.dark) {
            detailCnt++;
            if (r < minR) minR = r;
            if (r > maxR) maxR = r;
          }
        }
      }
      const shouldShade = (mode === 'force' && midCnt >= 4) || (midCnt >= 4 && detailCnt <= 1);
      if (shouldShade) {
        chanStats.set(chCfg.mid, { cfg: chCfg, minR, maxR, spanR: Math.max(1, maxR - minR + 1) });
      }
    }
    if (!chanStats.size) return grid;

    const out = grid.map(r => r.split(''));
    const get = (r, c) => (r >= 0 && r < gh && c >= 0 && c < gw) ? grid[r][c] : emp;

    for (let r = 0; r < gh; r++) {
      for (let c = 0; c < gw; c++) {
        const ch = grid[r][c];
        const st = chanStats.get(ch);
        if (!st) continue;
        const { cfg, minR, spanR } = st;
        const relY = (r - minR) / spanR;
        const isSame = (tok) => tok === cfg.mid || tok === cfg.hi || tok === cfg.dark;

        const upEmpty = !isSame(get(r - 1, c));
        const downEmpty = !isSame(get(r + 1, c));
        const leftEmpty = !isSame(get(r, c - 1));
        const rightSame = isSame(get(r, c + 1));
        const downSame = isSame(get(r + 1, c));

        // 1) 顶部迎光弧（CQ 招牌顶光：偏右上照亮，避开最左背光角）
        if (relY <= 0.42 && downSame && (upEmpty || (!isSame(get(r - 2, c)) && rightSame)) && !(leftEmpty && !rightSame)) {
          out[r][c] = cfg.hi;
        }
        // 2) 底部厚度阴影 & 左侧 3/4 背光转折面
        else if ((downEmpty && relY >= 0.45) || (leftEmpty && relY >= 0.30 && !upEmpty)) {
          out[r][c] = cfg.dark;
        }
      }
    }
    return out.map(r => r.join(''));
  }

  /**
   * CQ 智能描边器（支持 rimStyle: 'cq_selout' | 'hard' | 'none'，100% 兼容旧 autoRim）
   * - cq_selout: 4 邻域材质感知柔边；顶部迎光亮沿自动降暗为柔和过渡色，绝不勒死金发/亮冠高光
   */
  function applySmartCqRim(grid, slotKey, spec, emptyChar = '.') {
    if (!Array.isArray(grid) || !grid.length) return { grid, padShift: 0, style: 'none' };
    const rawStyle = spec && spec.rimStyle ? String(spec.rimStyle).trim().toLowerCase() : '';
    const legacyRim = spec && spec.autoRim;

    let style = rawStyle;
    if (!style) {
      if (legacyRim === true) style = 'cq_selout';
      else if (typeof legacyRim === 'string' && legacyRim.length === 1 && legacyRim !== emptyChar) style = 'fixed:' + legacyRim;
      else return { grid, padShift: 0, style: 'none' };
    }
    if (style === 'none' || style === 'off') return { grid, padShift: 0, style: 'none' };

    const gh0 = grid.length, gw0 = grid[0] ? grid[0].length : 0;
    const padH = gh0 + 2, padW = gw0 + 2;
    const mat = Array.from({ length: padH }, () => new Array(padW).fill(emptyChar));
    for (let r = 0; r < gh0; r++) {
      for (let c = 0; c < gw0; c++) mat[r + 1][c + 1] = grid[r][c] || emptyChar;
    }

    const fixedCh = style.startsWith('fixed:') ? style.slice(6) : (style === 'hard' ? 'K' : null);
    const rimOps = [];
    const isLightAirySlot = (slotKey === 'hair_front' || slotKey === 'hair_back' || slotKey === 'headwear');

    for (let r = 0; r < padH; r++) {
      for (let c = 0; c < padW; c++) {
        if (mat[r][c] !== emptyChar) continue;
        const down = (r + 1 < padH) ? mat[r + 1][c] : emptyChar;
        const up = (r - 1 >= 0) ? mat[r - 1][c] : emptyChar;
        const left = (c - 1 >= 0) ? mat[r][c - 1] : emptyChar;
        const right = (c + 1 < padW) ? mat[r][c + 1] : emptyChar;
        const nbrs = [down, up, left, right].filter(ch => ch !== emptyChar);
        if (!nbrs.length) continue;

        if (fixedCh) {
          rimOps.push([r, c, fixedCh]);
          continue;
        }
        const refCh = (down !== emptyChar) ? down : (up !== emptyChar ? up : nbrs[0]);
        const isPureTopEdge = (down !== emptyChar && up === emptyChar && left === emptyChar && right === emptyChar);
        const isPureBotEdge = (up !== emptyChar && down === emptyChar && left === emptyChar && right === emptyChar);
        const relY = r / Math.max(1, padH - 1);

        if (isPureTopEdge && relY <= 0.30 && isLightAirySlot && TOKEN_TO_TOP_SOFT_RIM[refCh]) {
          rimOps.push([r, c, TOKEN_TO_TOP_SOFT_RIM[refCh]]);
        } else if (slotKey === 'hair_front' && isPureBotEdge && relY >= 0.42 && relY <= 0.85 && (up === 'h' || up === 'H' || up === 'd')) {
          rimOps.push([r, c, 'd']);
        } else {
          rimOps.push([r, c, TOKEN_TO_RIM[refCh] || 'K']);
        }
      }
    }
    for (const [r, c, ch] of rimOps) mat[r][c] = ch;
    return { grid: mat.map(row => row.join('')), padShift: 1, style };
  }

  /**
   * 跨层接触阴影（Cross-Layer AO · 100% 几何物理通用，零题材耦合）
   * 1) headwear 下缘 -> 投射 1px 暗影至 hair_front 与 head_base（严格避开眼区）
   * 2) head_base 下颌 -> 投射 1px 暗影至 torso 领口顶部
   */
  /**
   * v3.5 确定性零 Token 装配兜底器（单轮直出护航）：
   * 1) 非全盔 headwear 防悬空吸附（严格锁死不超过额线 hy0+2，绝不压眼）
   * 2) 露脸防秃鬓角兜底（脸颊两侧全空时自动补齐 3/4 柔和鬓角）
   */
  function autoFixCqAssembly(rig, emptyChar = '.') {
    if (!rig || !Array.isArray(rig.layers)) return [];
    const fixes = [];
    const wm = Engine.resolveWorldTransforms(rig);
    const byId = new Map(rig.layers.filter(l => l && l.visible !== false).map(l => [l.id, l]));
    const headL = byId.get('head_base');
    if (!headL) return fixes;
    const wHead = wm.get(headL.id);
    if (!wHead) return fixes;
    const hx0 = Math.round(wHead.mat[4]), hy0 = Math.round(wHead.mat[5]);

    const hwL = byId.get('headwear');
    const hfL = byId.get('hair_front');
    if (hwL && !hwL.coverFace && Array.isArray(hwL.grid) && hwL.grid.length) {
      const wHw = wm.get(hwL.id);
      if (wHw) {
        const hwY0 = Math.round(wHw.mat[5]);
        let hwMaxY = -Infinity;
        for (let r = hwL.grid.length - 1; r >= 0; r--) {
          if (String(hwL.grid[r] || '').replaceAll(emptyChar, '').trim().length > 0) {
            hwMaxY = hwY0 + r;
            break;
          }
        }
        let crownTopY = hy0;
        if (hfL && Array.isArray(hfL.grid) && hfL.grid.length) {
          const wHf = wm.get(hfL.id);
          if (wHf) crownTopY = Math.min(crownTopY, Math.round(wHf.mat[5]));
        }
        const gap = crownTopY - hwMaxY;
        const maxSafeDrop = Math.max(0, (hy0 + 2) - hwMaxY);
        const dropPx = Math.min(gap - 1, maxSafeDrop);
        if (Number.isFinite(gap) && gap > 1 && gap <= 6 && dropPx > 0) {
          hwL.y = (Number(hwL.y) || 0) + dropPx;
          fixes.push(`headwear 自动下拉 ${dropPx}px 贴合头顶`);
        }
      }
    }

    const hasMask = Boolean(byId.get('face_mask'));
    const hasFullHelm = Boolean(hwL && hwL.coverFace);
    if (!hasMask && !hasFullHelm) {
      const wm2 = Engine.resolveWorldTransforms(rig);
      const countZone = (wxMin, wxMax, wyMin, wyMax) => {
        let cnt = 0;
        for (const lid of ['hair_front', 'hair_back', 'headwear']) {
          const L = byId.get(lid);
          if (!L || !Array.isArray(L.grid) || !L.grid.length) continue;
          const wt = wm2.get(L.id); if (!wt) continue;
          const lx0 = Math.round(wt.mat[4]), ly0 = Math.round(wt.mat[5]);
          for (let r = 0; r < L.grid.length; r++) {
            const wy = ly0 + r;
            if (wy < wyMin || wy > wyMax) continue;
            const row = L.grid[r];
            for (let c = 0; c < row.length; c++) {
              const wx = lx0 + c;
              if (wx >= wxMin && wx <= wxMax && row[c] && row[c] !== emptyChar && row[c] !== ' ') cnt++;
            }
          }
        }
        return cnt;
      };
      const leftPx = countZone(hx0 - 1, hx0, hy0 + 1, hy0 + 5);
      const rightPx = countZone(hx0 + 11, hx0 + 12, hy0 + 1, hy0 + 4);
      if (leftPx === 0 && rightPx === 0) {
        const sideburnPts = [
          [31, 34, 'h'], [32, 34, 'h'],
          [31, 35, 'h'], [32, 35, 'd'],
          [31, 36, 'd'], [32, 36, 'd'],
          [31, 37, 'd'], [32, 37, 'u'],
          [31, 38, 'u'],
          [43, 34, 'h'], [44, 34, 'h'],
          [43, 35, 'h'], [44, 35, 'd'],
          [43, 36, 'd'], [44, 36, 'u'],
          [43, 37, 'u']
        ];
        const canMergeIntoHf = Boolean(hfL && hfL.attachSocket === 'origin70' && (Number(hfL.pivotX) || 0) === 0 && (Number(hfL.pivotY) || 0) === 0);
        if (!canMergeIntoHf) {
          const g = Array.from({ length: 6 }, () => new Array(14).fill(emptyChar));
          for (const [x70, y70, ch] of sideburnPts) {
            const r = y70 - 34, c = x70 - 31;
            if (r >= 0 && r < 6 && c >= 0 && c < 14) g[r][c] = ch;
          }
          rig.layers.push({
            id: hfL ? 'hair_sideburns' : 'hair_front', name: '头部前层·自动鬓角', boneRole: 'hair',
            parentId: 'head_base', attachSocket: 'origin70', x: 31, y: 34,
            angle: 0, scaleX: 1, scaleY: 1, pivotX: 0, pivotY: 0, zIndex: 40,
            blendMode: 'normal', skipOutline: false, rimStyle: 'cq_selout',
            flipX: false, flipY: false, opacity: 1, visible: true, locked: false,
            grid: g.map(row => row.join(''))
          });
        } else {
          const ox = Math.round(Number(hfL.x) || 0), oy = Math.round(Number(hfL.y) || 0);
          const gw = hfL.grid[0]?.length || 0, gh = hfL.grid.length;
          const minX = Math.min(ox, 31), minY = Math.min(oy, 34);
          const maxX = Math.max(ox + gw - 1, 44), maxY = Math.max(oy + gh - 1, 39);
          const mat = Array.from({ length: maxY - minY + 1 }, () => new Array(maxX - minX + 1).fill(emptyChar));
          for (let r = 0; r < gh; r++) {
            for (let c = 0; c < gw; c++) {
              const ch = hfL.grid[r][c];
              if (ch && ch !== emptyChar) mat[oy - minY + r][ox - minX + c] = ch;
            }
          }
          for (const [x70, y70, ch] of sideburnPts) {
            const rr = y70 - minY, cc = x70 - minX;
            if (mat[rr] && mat[rr][cc] === emptyChar) mat[rr][cc] = ch;
          }
          hfL.x = minX; hfL.y = minY;
          hfL.grid = mat.map(row => row.join(''));
        }
        fixes.push('露脸角色脸颊两侧无发丝，已自动补齐 3/4 鬓角包裹');
      }
    }
    return fixes;
  }

  function applyCrossLayerAO(rig, emptyChar = '.') {
    if (!rig || !Array.isArray(rig.layers)) return 0;
    const wm = Engine.resolveWorldTransforms(rig);
    const byId = new Map(rig.layers.filter(l => l && l.visible !== false).map(l => [l.id, l]));

    const headL = byId.get('head_base');
    const wHead = headL ? wm.get(headL.id) : null;
    const hx0 = wHead ? Math.round(wHead.mat[4]) : 32;
    const hy0 = wHead ? Math.round(wHead.mat[5]) : 34;
    const isEyeWorld = (wx, wy) => (wy >= hy0 + 2 && wy <= hy0 + 4) && ((wx >= hx0 + 1 && wx <= hx0 + 3) || (wx >= hx0 + 9 && wx <= hx0 + 10));

    let shadedCount = 0;
    const castDownwardShadow = (casterId, receiverIds) => {
      const caster = byId.get(casterId);
      if (!caster || !Array.isArray(caster.grid) || !caster.grid.length) return;
      const wCast = wm.get(caster.id);
      if (!wCast) return;
      const cx0 = Math.round(wCast.mat[4]), cy0 = Math.round(wCast.mat[5]);

      const shadowPts = [];
      for (let r = 0; r < caster.grid.length; r++) {
        const row = caster.grid[r];
        for (let c = 0; c < row.length; c++) {
          const ch = row[c];
          if (!ch || ch === emptyChar || ch === ' ') continue;
          const belowSame = (r + 1 < caster.grid.length) && caster.grid[r + 1][c] && caster.grid[r + 1][c] !== emptyChar;
          if (!belowSame) shadowPts.push([cx0 + c, cy0 + r + 1]);
        }
      }
      if (!shadowPts.length) return;

      for (const rid of receiverIds) {
        const recv = byId.get(rid);
        if (!recv || !Array.isArray(recv.grid) || !recv.grid.length) continue;
        const wRecv = wm.get(recv.id);
        if (!wRecv) continue;
        const rx0 = Math.round(wRecv.mat[4]), ry0 = Math.round(wRecv.mat[5]);
        const isMat = Array.isArray(recv.grid[0]);
        const mat = recv.grid.map(s => (typeof s === 'string' ? s.split('') : s.slice()));
        let touched = false;
        for (const [wx, wy] of shadowPts) {
          if (rid === 'head_base' && isEyeWorld(wx, wy)) continue;
          const rr = wy - ry0, rc = wx - rx0;
          if (rr < 0 || rr >= mat.length || rc < 0 || rc >= mat[rr].length) continue;
          const cur = mat[rr][rc];
          const next = AO_STEP_DOWN[cur];
          if (next && next !== cur) {
            mat[rr][rc] = next;
            touched = true;
            shadedCount++;
          }
        }
        if (touched) recv.grid = mat.map(row => (isMat ? row : row.join('')));
      }
    };

    if (!byId.get('headwear')?.coverFace) castDownwardShadow('headwear', ['hair_front', 'head_base']);
    castDownwardShadow('head_base', ['torso']);
    return shadedCount;
  }

  function decompileIsolatedTextToRig(input, ruleProfile, opts = {}) {
    const rp = createRuleProfile(ruleProfile);
    const warnings = [];
    let parsed = null;

    if (typeof input === 'string') {
      const clean = input.replace(RE_THINK, '').replace(/^```(?:json|javascript|js|text)?\s*/i, '').replace(/\s*```$/i, '').trim();
      if (clean.includes('{') && !clean.startsWith('@MVU_ISOLATED_REF_V1') && !clean.startsWith('=== [SLOT:')) {
        parsed = parseLlmJsonSafe(clean);
      } else {
        parsed = parseIsolatedText(clean);
      }
    } else if (input && typeof input === 'object') {
      parsed = input;
    } else {
      throw new Error('不支持的反编译输入类型');
    }

    // Branch A: MVU_ISOLATED_REF_V1 (round-trip from forward translator)
    if (parsed.schema === 'MVU_ISOLATED_REF_V1' || Array.isArray(parsed.parts)) {
      const { palette, mvuPalette } = buildPaletteFromColors(parsed.colors || {}, rp, opts);
      const idSet = new Set(parsed.parts.map(p => p.id));
      const roleMap = { head_base: 'head', headwear: 'accessory', hair_front: 'hair', hair_back: 'hair', torso: 'body', legs: 'leg', acc_back: 'cape', accessory: 'accessory' };
      const layers = parsed.parts.map((pt, idx) => {
        const slotCfg = rp.slots[pt.slot] || rp.slots.accessory;
        const grid = (Array.isArray(pt.yRows) && pt.yRows.length)
          ? compileYDeltaSlot(pt.yRows, rp.alphabet.empty, pt.width || 0)
          : compileYDeltaSlot(pt.grid || [], rp.alphabet.empty, pt.width || 0);
        const validParent = (pt.parentId && idSet.has(pt.parentId)) ? pt.parentId : null;
        const layerObj = {
          id: pt.id || `${pt.slot}_${idx}`,
          name: pt.name || `${slotCfg.label}·反编译`,
          boneRole: roleMap[pt.slot] || 'accessory',
          parentId: validParent,
          x: Number(pt.x) || 0, y: Number(pt.y) || 0,
          angle: 0, scaleX: 1, scaleY: 1,
          pivotX: Array.isArray(pt.pivot) ? Number(pt.pivot[0]) : 0.5,
          pivotY: Array.isArray(pt.pivot) ? Number(pt.pivot[1]) : 0.5,
          zIndex: typeof pt.zIndex === 'number' ? pt.zIndex : (slotCfg.zIndex || idx * 10),
          flipX: Boolean(pt.flipX), flipY: Boolean(pt.flipY), opacity: 1, visible: true, locked: false,
          grid
        };
        if (validParent && pt.attachSocket && pt.attachSocket !== 'root' && !String(pt.attachSocket).includes('.')) {
          layerObj.attachSocket = pt.attachSocket;
        }
        return layerObj;
      });
      const draft = {
        id: 'dec_' + Date.now().toString(36),
        name: parsed.name || '反编译角色',
        stageW: Number(parsed.stageW) || 32, stageH: Number(parsed.stageH) || 32,
        outlineMode: 'none', outlineRatio: 0.20,
        palette, mvuPalette: mvuPalette || undefined, layers
      };
      const bounds = Engine.computeRigBounds(draft);
      const outOfBounds = !bounds.empty && (bounds.minX < 0 || bounds.minY < 0 || bounds.maxX > draft.stageW || bounds.maxY > draft.stageH);
      const finalDraft = (opts.autoFit === true || outOfBounds)
        ? Engine.autoFitRigStage(draft, { minW: draft.stageW, minH: draft.stageH, padX: 2, padTop: 2, padBottom: 1 })
        : draft;
      const rig = Engine.normalizeRig(finalDraft);
      return { rig, schema: 'MVU_ISOLATED_REF_V1', warnings, stats: { layerCount: rig.layers.length, stageW: rig.stageW, stageH: rig.stageH } };
    }

    // Branch B: Pure Universal 1D Blueprint (仅基于中性裸脸底模装配 customParts，零预设服装/发型污染)
    if (parsed.schema === 'MVU_CHAR_BLUEPRINT_V6_HYBRID' || parsed.schema === 'MVU_UNIVERSAL_1D_V3' || parsed.customParts || parsed.slots) {
      const lib = opts.rigLib || (typeof globalThis !== 'undefined' ? globalThis.MVU_CHARACTER_RIG_LIB : null);
      if (!lib || typeof lib.buildHumanRig !== 'function') throw new Error('编译 1D 蓝图需要 MVU_CHARACTER_RIG_LIB');
      const sl = parsed.slots || {};
      const col = parsed.colors || {};
      const baseRig = lib.buildHumanRig({
        headBase: sl.headBase || 'female',
        faceSlot: sl.face || 'smile',
        garbSlot: sl.body || sl.garb || 'neutral',
        hairSlot: 'none',
        headSlot: sl.headwear && String(sl.headwear).startsWith('cpart:') ? sl.headwear : 'none',
        backSlot: sl.back && String(sl.back).startsWith('cpart:') ? sl.back : 'none',
        handSlot: 'none',
        poseState: sl.pose || 'stand',
        blushMode: col.blush === 'none' ? 'none' : 'auto'
      }, null, null, 'NEUTRAL', {
        fallbackSilhouette: false,
        customColors: {
          hair: col.hair, eye: col.eye, skin: col.skin, blush: col.blush,
          garbMain: col.garb || col.garbMain, garbTrim: col.trim || col.garbTrim, accent: col.accent, metal: col.metal
        }
      });

      const BLOCKED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
      const rootUnified32 = String(parsed.coordSpace || '').toLowerCase() === 'unified32';
      const customParts = (parsed.customParts && typeof parsed.customParts === 'object') ? parsed.customParts : {};
      for (const [slotKey, spec] of Object.entries(customParts)) {
        if (!slotKey || slotKey.startsWith('_') || BLOCKED_KEYS.has(slotKey) || !spec || typeof spec !== 'object') continue;
        const slotCfg = rp.slots[slotKey] || rp.slots.accessory;

        const hasPrimitives = Boolean(
          (Array.isArray(spec.primitives) && spec.primitives.length) ||
          (Array.isArray(spec.subShapes) && spec.subShapes.some(s => Array.isArray(s?.primitives) && s.primitives.length))
        );
        const hasRows = extractSlotRows(spec).length > 0 || Boolean(Array.isArray(spec.subShapes) && spec.subShapes.some(s => extractSlotRows(s).length > 0));
        if (!hasPrimitives && !hasRows) continue;

        const rawRows = extractSlotRows(spec);
        const isFullCanvasYRows = !spec.anchor && !hasPrimitives && rawRows.length >= 20;
        const useUnified32 = (String(spec.coordSpace || '').toLowerCase() === 'unified32') || (rootUnified32 && (hasPrimitives || isFullCanvasYRows));
        const comp = compileSlotGridWithOrigin(spec, slotCfg, rp.alphabet.empty, {
          defaultW: useUnified32 ? UNIFIED_32_ORIGIN.w : undefined,
          defaultH: useUnified32 ? UNIFIED_32_ORIGIN.h : undefined,
          palette: baseRig.palette,
          slotKey
        });
        let grid = comp.grid;
        if (!grid.length) { warnings.push(`槽位 ${slotKey} 像素为空，已跳过`); continue; }

        let trimOffX = 0, trimOffY = 0;
        const hasExplicitCoord = (spec.ox !== undefined || spec.oy !== undefined || spec.x !== undefined || spec.y !== undefined);
        if ((useUnified32 || !hasExplicitCoord) && typeof Engine.trimGrid === 'function') {
          const tr0 = Engine.trimGrid(grid);
          if (tr0.empty) continue;
          if (tr0.grid && tr0.grid.length) {
            grid = tr0.grid;
            trimOffX = tr0.offsetX;
            trimOffY = tr0.offsetY;
          }
        }

        grid = applyDirectionalAutoShade(grid, {
          emptyChar: rp.alphabet.empty,
          mode: spec.autoShade === false ? false : (spec.autoShade === 'force' ? 'force' : 'auto')
        });

        const roleMap = { headwear: 'accessory', face_mask: 'accessory', hair_front: 'hair', hair_back: 'hair', acc_back: 'cape', prop_front: 'weapon', companion: 'prop', accessory: 'accessory', torso: 'body', legs: 'leg' };
        const gridW = grid[0] ? grid[0].length : 0;
        const gridH = grid.length;

        let oxVal, oyVal, anchorUsed = null;
        if (useUnified32 && !hasExplicitCoord) {
          oxVal = UNIFIED_32_ORIGIN.ox + comp.offX + trimOffX + (Number(spec.dx) || 0);
          oyVal = UNIFIED_32_ORIGIN.oy + comp.offY + trimOffY + (Number(spec.dy) || 0);
          anchorUsed = String(spec.anchor || '').trim().toLowerCase() || 'unified32';
        } else {
          const resolvedPos = resolveAnchorOrigin(slotKey, spec, gridW, gridH, slotCfg, grid, rp.alphabet.empty);
          oxVal = resolvedPos.oxVal;
          oyVal = resolvedPos.oyVal;
          anchorUsed = resolvedPos.anchorUsed;
        }

        const isCoverFace = Boolean(
          spec.coverFace === true ||
          spec.eyeSafe === false ||
          slotKey === 'face_mask' ||
          anchorUsed === 'head_full' ||
          anchorUsed === 'face_mask'
        );

        // v3.2 智能描边（支持 rimStyle: 'cq_selout'|'hard'|'none'，兼容旧 autoRim，自动补偿 -1,-1 坐标零漂移）
        const rimRes = applySmartCqRim(grid, slotKey, spec, rp.alphabet.empty);
        if (rimRes.padShift > 0) {
          grid = rimRes.grid;
          oxVal -= rimRes.padShift;
          oyVal -= rimRes.padShift;
        }

        // v3.3 眼区保护：仅对非蒙面/非全盔的 hair_front 与 headwear 保护真实眼瞳区 (y=37..38)，允许帽檐紧贴眉线 y=35..36
        if (!isCoverFace && (slotKey === 'hair_front' || slotKey === 'headwear')) {
          grid = grid.map((rowStr, r) => {
            const wy = oyVal + r;
            if (wy < 37 || wy > 38) return rowStr;
            const arr = rowStr.split('');
            for (let c = 0; c < arr.length; c++) {
              const wx = oxVal + c;
              if ((wx >= 33 && wx <= 35) || (wx >= 41 && wx <= 42)) arr[c] = rp.alphabet.empty;
            }
            return arr.join('');
          });
        }

        if (slotKey === 'torso') {
          const oldTorso = baseRig.layers.find(l => l.id === 'torso');
          const torsoSocks = {
            origin70: { x: -oxVal, y: -oyVal },
            neck: { x: 38 - oxVal, y: 42 - oyVal },
            back: { x: 38 - oxVal, y: 46 - oyVal }
          };
          if (oldTorso) {
            oldTorso.name = spec.name || (slotCfg.label + '·1D');
            oldTorso.grid = grid;
            oldTorso.sockets = torsoSocks;
            if (spec.blendMode) oldTorso.blendMode = spec.blendMode;
            if (spec.skipOutline !== undefined) oldTorso.skipOutline = Boolean(spec.skipOutline);
            if (spec.rimStyle) oldTorso.rimStyle = String(spec.rimStyle);
          } else {
            baseRig.layers.push({
              id: 'torso', name: spec.name || (slotCfg.label + '·1D'), boneRole: 'body',
              parentId: null, x: 0, y: 0, angle: 0, scaleX: 1, scaleY: 1, pivotX: 0, pivotY: 0,
              zIndex: typeof spec.zIndex === 'number' ? spec.zIndex : (slotCfg.zIndex || 20),
              sockets: torsoSocks,
              blendMode: spec.blendMode || 'normal', skipOutline: Boolean(spec.skipOutline),
              rimStyle: spec.rimStyle ? String(spec.rimStyle) : undefined,
              flipX: false, flipY: false, opacity: 1, visible: true, locked: false, grid
            });
          }
          continue;
        }

        const replaceableSlots = new Set(['headwear', 'face_mask', 'acc_back', 'prop_front', 'companion', 'accessory', 'hair_front', 'hair_back', 'head_base', 'legs']);
        if (replaceableSlots.has(slotKey)) {
          baseRig.layers = baseRig.layers.filter(l => l.id !== slotKey);
        }

        const socketSpec = String(spec.socket || slotCfg.socket || 'torso.origin70');
        const [parentId, sockName] = socketSpec.includes('.') ? socketSpec.split('.') : ['torso', socketSpec];
        const hasParent = parentId !== 'root' && baseRig.layers.some(l => l.id === parentId);

        const layerObj = {
          id: spec.id || slotKey,
          name: spec.name || (slotCfg.label + '·1D编译'),
          boneRole: roleMap[slotKey] || 'accessory',
          parentId: hasParent ? parentId : null,
          x: oxVal,
          y: oyVal,
          angle: Number(spec.angle) || 0,
          scaleX: 1, scaleY: 1, pivotX: 0, pivotY: 0,
          zIndex: typeof spec.zIndex === 'number' ? spec.zIndex : (slotCfg.zIndex || 45),
          blendMode: spec.blendMode || 'normal',
          skipOutline: Boolean(spec.skipOutline || rimRes.style === 'none'),
          rimStyle: rimRes.style,
          coverFace: isCoverFace,
          flipX: Boolean(spec.flipX), flipY: Boolean(spec.flipY), opacity: 1, visible: true, locked: false,
          grid
        };
        if (hasParent && sockName && sockName !== 'root') layerObj.attachSocket = sockName;
        if (slotKey === 'head_base') {
          layerObj.sockets = { origin70: { x: -oxVal, y: -oyVal } };
        }

        // v2.4 全独立单槽调色板覆写：任意槽位可独立声明 colors / colorsOverride，零跨槽撞色
        const slotCols = (spec.colors && typeof spec.colors === 'object')
          ? spec.colors
          : ((spec.colorsOverride && typeof spec.colorsOverride === 'object') ? spec.colorsOverride : null);
        if (slotCols) {
          const ov = {};
          const mapChan = (hex, keys) => {
            if (!hex || typeof hex !== 'string' || !hex.startsWith('#')) return;
            const r = Engine.deriveCQRamp(hex, { hueShiftHi: 10, hueShiftLo: 15 });
            ov[keys[0]] = r.hi; ov[keys[1]] = r.mid; ov[keys[2]] = r.dark; ov[keys[3]] = r.selout;
          };
          mapChan(slotCols.hair,   ['H', 'h', 'd', 'u']);
          mapChan(slotCols.garb || slotCols.garbMain, ['G', 'g', 'c', 'b']);
          mapChan(slotCols.trim || slotCols.garbTrim, ['T', 't', 'r', 'x']);
          mapChan(slotCols.metal,  ['S', 'M', 'D', 'O']);
          mapChan(slotCols.accent, ['A', 'a', 'v', 'z']);
          if (slotCols.eye && typeof slotCols.eye === 'string' && slotCols.eye.startsWith('#')) {
            const er = Engine.deriveCQRamp(slotCols.eye);
            ov.e = er.mid; ov.q = er.dark;
          }
          if (Object.keys(ov).length > 0) layerObj.paletteOverride = ov;
        }

        baseRig.layers.push(layerObj);
      }

      baseRig.name = parsed.name || baseRig.name;
      baseRig.id = 'v6h_' + Date.now().toString(36);
      baseRig.layers.sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
      autoFixCqAssembly(baseRig, rp.alphabet.empty);
      baseRig.layers.sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
      if (parsed.enableAO !== false) applyCrossLayerAO(baseRig, rp.alphabet.empty);
      const rig = Engine.normalizeRig(Engine.autoFitRigStage(baseRig, { minW: 32, minH: 32, padX: 2, padTop: 2, padBottom: 2 }));
      return { rig, schema: 'MVU_CHAR_BLUEPRINT_V6_HYBRID', warnings, stats: { layerCount: rig.layers.length, stageW: rig.stageW, stageH: rig.stageH } };
    }

    throw new Error('未识别的反编译格式：需为 MVU_ISOLATED_REF_V1 或 MVU_CHAR_BLUEPRINT_V6_HYBRID');
  }

  /**
   * 纯函数 CQ 美学 Linter & 可选确定性自动修复器 (Zero-DOM):
   * 检测 1) 死黑 #000000 2) 孤立 1x1 噪点 3) headwear 遮挡眼区 4) 槽位尺寸红线/空层
   */
  function lintCqRig(rig, opts = {}) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const autoFix = o.autoFix !== false;
    const rp = createRuleProfile(o.ruleProfile);
    const errors = [], warnings = [], fixes = [];
    if (!rig || !Array.isArray(rig.layers)) {
      return { ok: false, score: 0, errors: ['无效的 Rig 对象'], warnings, fixes, summary: '校验失败' };
    }

    const isNearPureBlack = (hex) => {
      if (typeof hex !== 'string' || !hex.startsWith('#')) return false;
      const [r, g, b] = Engine.hexToRGBA(hex);
      return r <= 12 && g <= 12 && b <= 12;
    };

    // 1) 死黑拦截（全局 palette + 单层 paletteOverride）
    if (rig.palette && typeof rig.palette === 'object') {
      for (const [k, v] of Object.entries(rig.palette)) {
        const hx = typeof v === 'string' ? v : (v && v.hex);
        if (isNearPureBlack(hx)) {
          if (autoFix) {
            if (typeof v === 'string') rig.palette[k] = '#332233';
            else v.hex = '#332233';
            fixes.push(`色板 [${k}] 死黑 ${hx} 已自动替换为 CQ 暖深墨 #332233`);
          } else {
            warnings.push(`色板 [${k}] 使用了禁用的死黑 ${hx}`);
          }
        }
      }
    }
    for (const L of rig.layers) {
      if (!L || !L.paletteOverride || typeof L.paletteOverride !== 'object') continue;
      for (const [k, hx] of Object.entries(L.paletteOverride)) {
        if (isNearPureBlack(hx)) {
          if (autoFix) {
            L.paletteOverride[k] = '#332233';
            fixes.push(`图层 ${L.id} 覆写色 [${k}] 死黑 ${hx} 已替换为 CQ 暖深墨 #332233`);
          } else {
            warnings.push(`图层 ${L.id} 覆写色 [${k}] 使用了禁用的死黑 ${hx}`);
          }
        }
      }
    }

    // 2) 逐层检查：空层、尺寸红线、孤立 1x1 噪点
    const protectNoiseSlots = new Set(['head_base', 'head']);
    for (const L of rig.layers) {
      if (!L || L.visible === false || !Array.isArray(L.grid) || !L.grid.length) {
        warnings.push(`图层 ${L ? L.id : '?'} 为空`);
        continue;
      }
      const slot = inferSemanticSlot(L);
      const slotCfg = rp.slots[slot];
      const gh = L.grid.length, gw = L.grid[0] ? L.grid[0].length : 0;
      if (slotCfg && (gw > slotCfg.maxW + 6 || gh > slotCfg.maxH + 6)) {
        warnings.push(`槽位 ${slot} (${gw}×${gh}) 超出协议建议红线 (${slotCfg.maxW}×${slotCfg.maxH})`);
      }

      // 8-邻域孤立 1x1 噪点检测（跳过裸脸与水泡类刻意浮空光点）
      const skipNoise = protectNoiseSlots.has(L.id) || L.blendMode === 'add' || L.rimStyle === 'none' || /bubble|spark|halo|mote|star|banner|flag|wing|星|旗|光|焰/i.test(String(L.name || L.id || ''));
      if (!skipNoise && gw >= 3 && gh >= 3) {
        const matrixMode = Array.isArray(L.grid[0]);
        const isOpaque = (r, c) => {
          if (r < 0 || r >= gh || c < 0 || c >= gw) return false;
          const v = L.grid[r][c];
          return Boolean(v && v !== '.' && v !== ' ');
        };
        let removed = 0;
        const dirs8 = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
        const toClear = [];
        for (let r = 0; r < gh; r++) {
          for (let c = 0; c < gw; c++) {
            if (!isOpaque(r, c)) continue;
            let nbrs = 0;
            for (const [dx, dy] of dirs8) if (isOpaque(r + dy, c + dx)) { nbrs++; break; }
            if (nbrs === 0) toClear.push([r, c]);
          }
        }
        if (toClear.length > 0 && toClear.length <= 6) {
          if (autoFix) {
            for (const [r, c] of toClear) {
              if (matrixMode) L.grid[r][c] = '.';
              else L.grid[r] = L.grid[r].slice(0, c) + '.' + L.grid[r].slice(c + 1);
              removed++;
            }
            fixes.push(`图层 ${L.id} 自动清理 ${removed} 个孤立 1×1 噪点`);
          } else {
            warnings.push(`图层 ${L.id} 存在 ${toClear.length} 个孤立 1×1 噪点`);
          }
        }
      }
    }

    // 3) headwear 遮挡眼区检测 + autoFix 自动上移避让（对照 head_base 的 CQ 3/4 左右眼像素）
    const headLayer = rig.layers.find(l => l && l.id === 'head_base' && l.visible !== false);
    const hwLayer = rig.layers.find(l => l && l.id === 'headwear' && l.visible !== false);
    if (headLayer && hwLayer && !hwLayer.coverFace && Array.isArray(hwLayer.grid) && hwLayer.grid.length) {
      const countEyeOcclusion = () => {
        const wm = Engine.resolveWorldTransforms(rig);
        const wHead = wm.get(headLayer.id), wHw = wm.get(hwLayer.id);
        if (!wHead || !wHw) return 0;
        const hx0 = Math.round(wHead.mat[4]), hy0 = Math.round(wHead.mat[5]);
        const eyeWorldSet = new Set();
        for (let r = 3; r <= 4; r++) {
          for (const c of [1, 2, 3, 9, 10]) eyeWorldSet.add(`${hx0 + c},${hy0 + r}`);
        }
        const hwx0 = Math.round(wHw.mat[4]), hwy0 = Math.round(wHw.mat[5]);
        let occ = 0;
        for (let r = 0; r < hwLayer.grid.length; r++) {
          const row = hwLayer.grid[r];
          for (let c = 0; c < row.length; c++) {
            if (row[c] && row[c] !== '.' && eyeWorldSet.has(`${hwx0 + c},${hwy0 + r}`)) occ++;
          }
        }
        return occ;
      };
      let occluded = countEyeOcclusion();
      if (occluded >= 2 && autoFix) {
        const origY = Number(hwLayer.y) || 0;
        let nudged = 0;
        for (let step = 1; step <= 4; step++) {
          hwLayer.y = origY - step;
          const nextOcc = countEyeOcclusion();
          if (nextOcc < occluded) {
            occluded = nextOcc;
            nudged = step;
            if (occluded < 2) break;
          } else {
            hwLayer.y = origY - nudged;
            break;
          }
        }
        if (nudged > 0) fixes.push(`headwear 遮挡眼区，已自动上移 ${nudged}px 避让`);
      }
      if (occluded >= 2) {
        warnings.push(`headwear 仍遮挡 ${occluded} 个眼部像素（建议削薄帽檐或调小高度）`);
      }
    }
    const hfLayer = rig.layers.find(l => l && l.id === 'hair_front' && l.visible !== false);
    if (headLayer && hfLayer && Array.isArray(hfLayer.grid) && hfLayer.grid.length) {
      const wmHf = Engine.resolveWorldTransforms(rig);
      const wHead = wmHf.get(headLayer.id), wHf = wmHf.get(hfLayer.id);
      if (wHead && wHf) {
        const hx0 = Math.round(wHead.mat[4]), hy0 = Math.round(wHead.mat[5]);
        const eyePts = new Set();
        for (let r = 3; r <= 4; r++) for (const c of [2, 3, 9]) eyePts.add(`${hx0 + c},${hy0 + r}`);
        const hfx0 = Math.round(wHf.mat[4]), hfy0 = Math.round(wHf.mat[5]);
        let hfOcc = 0;
        for (let r = 0; r < hfLayer.grid.length; r++) {
          const row = hfLayer.grid[r];
          for (let c = 0; c < row.length; c++) if (row[c] && row[c] !== '.' && eyePts.has(`${hfx0 + c},${hfy0 + r}`)) hfOcc++;
        }
        if (hfOcc >= 2) warnings.push(`槽位 hair_front 刘海遮挡 ${hfOcc} 个眼瞳像素`);
      }
    }

    // 4) 主色对比度护栏：检查发色(h)与服饰主色(g)是否过于接近导致糊成一团
    if (rig.palette && rig.palette.h && rig.palette.g) {
      const hh = typeof rig.palette.h === 'string' ? rig.palette.h : rig.palette.h.hex;
      const gh = typeof rig.palette.g === 'string' ? rig.palette.g : rig.palette.g.hex;
      if (hh && gh) {
        const [r1, g1, b1] = Engine.hexToRGBA(hh);
        const [r2, g2, b2] = Engine.hexToRGBA(gh);
        const dist = Math.sqrt(0.30 * (r1 - r2) ** 2 + 0.59 * (g1 - g2) ** 2 + 0.11 * (b1 - b2) ** 2);
        if (dist < 28) {
          if (autoFix && typeof Engine.rgbToHsl === 'function' && typeof Engine.deriveCQRamp === 'function') {
            const [, , lh] = Engine.rgbToHsl(r1, g1, b1);
            const [hg, sg, lg] = Engine.rgbToHsl(r2, g2, b2);
            const nextL = lh <= 0.45 ? Math.min(0.82, Math.max(lg + 0.22, 0.56)) : Math.max(0.18, Math.min(lg - 0.22, 0.34));
            const [nr, ng, nb] = Engine.hslToRgb(hg, Math.min(0.85, sg + 0.06), nextL);
            const nextHex = Engine.rgbaToHex(nr, ng, nb, 255);
            const ramp = Engine.deriveCQRamp(nextHex, { hueShiftHi: 10, hueShiftLo: 14 });
            const setPalHex = (k, hx) => {
              if (!rig.palette[k]) return;
              if (typeof rig.palette[k] === 'string') rig.palette[k] = hx;
              else rig.palette[k].hex = hx;
            };
            setPalHex('G', ramp.hi); setPalHex('g', ramp.mid); setPalHex('c', ramp.dark); setPalHex('b', ramp.selout);
            fixes.push(`发色与服饰色距过近，已自动拉开服饰明度至 ${nextHex}`);
          } else {
            warnings.push(`发色(${hh})与服饰主色(${gh})对比度偏低，轮廓易黏连`);
          }
        }
      }
    }

    // 5) 拓扑与比例护栏
    const countLayerPx = (L) => {
      if (!L || !Array.isArray(L.grid)) return 0;
      let c = 0;
      for (const row of L.grid) for (let i = 0; i < row.length; i++) if (row[i] && row[i] !== '.' && row[i] !== ' ') c++;
      return c;
    };
    const layerBounds = (L, wm) => {
      const wt = wm.get(L.id);
      if (!wt || !Array.isArray(L.grid) || !L.grid.length) return null;
      const x0 = Math.round(wt.mat[4]), y0 = Math.round(wt.mat[5]);
      return { minX: x0, maxX: x0 + (L.grid[0]?.length || 0) - 1, minY: y0, maxY: y0 + L.grid.length - 1 };
    };
    const wmTopo = Engine.resolveWorldTransforms(rig);
    const lHead = rig.layers.find(l => l && l.id === 'head_base' && l.visible !== false);
    const lHairF = rig.layers.find(l => l && l.id === 'hair_front' && l.visible !== false);
    const lHairB = rig.layers.find(l => l && l.id === 'hair_back' && l.visible !== false);
    const lTorso = rig.layers.find(l => l && l.id === 'torso' && l.visible !== false);
    const lHw = rig.layers.find(l => l && l.id === 'headwear' && l.visible !== false);
    if (lHead) {
      const hb = layerBounds(lHead, wmTopo);
      if (countLayerPx(lHead) < 20) warnings.push('槽位 head_base 有效像素过少，裸脸不完整');
      if (lHairF) {
        const hfb = layerBounds(lHairF, wmTopo);
        if (countLayerPx(lHairF) < 16) warnings.push('槽位 hair_front 像素过少，疑似贴头皮或串槽');
        if (hb && hfb && (hfb.maxY < hb.minY - 1 || hfb.minY > hb.maxY)) warnings.push('槽位 hair_front 与 head_base 脱节悬空');
      }
      if (lHairB && countLayerPx(lHairB) > 0 && countLayerPx(lHairB) < 10) warnings.push('槽位 hair_back 仅剩微小残片，疑似被其他槽位吞并');
      if (lHw && hb) {
        const hwb = layerBounds(lHw, wmTopo);
        const topAnchor = lHairF ? Math.min(hb.minY, layerBounds(lHairF, wmTopo)?.minY ?? hb.minY) : hb.minY;
        if (hwb && hwb.maxY < topAnchor - 3) warnings.push('槽位 headwear 悬空脱离头顶');
      }
      if (lTorso && hb) {
        const tb = layerBounds(lTorso, wmTopo);
        if (tb && Math.abs(tb.minY - (hb.maxY + 1)) > 3) warnings.push('槽位 torso 与 head_base 颈部衔接错位');
      }
    }

    // 6) v2.4 跨层遮挡可见率与中轴平衡校验（闭合构图盲区）
    {
      const visLayers = rig.layers
        .map((L, idx) => ({ L, z: typeof L.zIndex === 'number' ? L.zIndex : idx * 10 }))
        .filter(x => x.L && x.L.visible !== false && Array.isArray(x.L.grid) && x.L.grid.length);
      const getOpaqueWorldSet = (L) => {
        const wt = wmTopo.get(L.id);
        const set = new Set();
        if (!wt) return set;
        const x0 = Math.round(wt.mat[4]), y0 = Math.round(wt.mat[5]);
        for (let r = 0; r < L.grid.length; r++) {
          const row = L.grid[r];
          for (let c = 0; c < row.length; c++) {
            if (row[c] && row[c] !== '.' && row[c] !== ' ') set.add(`${x0 + c},${y0 + r}`);
          }
        }
        return set;
      };
      const worldSets = new Map(visLayers.map(x => [x.L.id, getOpaqueWorldSet(x.L)]));
      const checkVisibility = (slotId, minRatio) => {
        const entry = visLayers.find(x => x.L.id === slotId);
        if (!entry) return;
        const mySet = worldSets.get(slotId);
        if (!mySet || mySet.size < 16) return;
        let visibleCnt = 0;
        for (const key of mySet) {
          let covered = false;
          for (const other of visLayers) {
            if (other.z > entry.z && worldSets.get(other.L.id).has(key)) { covered = true; break; }
          }
          if (!covered) visibleCnt++;
        }
        const ratio = visibleCnt / mySet.size;
        if (ratio < minRatio) {
          warnings.push(`槽位 ${slotId} 被上层遮挡过多（可见率 ${Math.round(ratio * 100)}%），建议调整位置或拆分至 companion 槽`);
        }
      };
      checkVisibility('acc_back', 0.35);

      const compSet = worldSets.get('companion');
      if (compSet && compSet.size >= 8) {
        const headSet = worldSets.get('head_base') || new Set();
        const hwSet = worldSets.get('headwear') || new Set();
        let ov = 0;
        for (const k of compSet) if (headSet.has(k) || hwSet.has(k)) ov++;
        if (ov / compSet.size > 0.35) {
          warnings.push(`槽位 companion 与头部/头饰重叠过多（重叠率 ${Math.round((ov / compSet.size) * 100)}%），建议向侧边挪开`);
        }
      }

      if (lHead && lHw) {
        const hb = layerBounds(lHead, wmTopo), hwb = layerBounds(lHw, wmTopo);
        if (hb && hwb) {
          const headCx = (hb.minX + hb.maxX) * 0.5;
          const hwCx = (hwb.minX + hwb.maxX) * 0.5;
          if (Math.abs(hwCx - headCx) > 7) {
            warnings.push(`槽位 headwear 质心偏离角色中轴 ${Math.round(Math.abs(hwCx - headCx))}px，建议微调 dx 贴合 3/4 头顶重心`);
          }
        }
      }
    }

    const failedSlots = [];
    for (const w of warnings) {
      const sm = w.match(/槽位\s+([a-z_]+)/) || w.match(/^(headwear|face_mask|hair_front|hair_back|torso|acc_back|prop_front|companion|accessory)/);
      if (sm && !failedSlots.includes(sm[1])) failedSlots.push(sm[1]);
      if (w.includes('对比度偏低') && !failedSlots.includes('colors')) failedSlots.push('colors');
    }
    const vRes = Engine.validateRig(rig);
    if (!vRes.ok) errors.push(...vRes.errors);
    if (vRes.warnings.length) warnings.push(...vRes.warnings);

    const score = Math.max(0, 100 - errors.length * 40 - warnings.length * 10);
    const summary = errors.length
      ? `错误 ${errors.length} · 告警 ${warnings.length}`
      : (warnings.length ? `评分 ${score} · 告警 ${warnings.length} · 自动修复 ${fixes.length}` : `评分 ${score} · 美学校验通过${fixes.length ? ' (自动修复 ' + fixes.length + ')' : ''}`);
    return { ok: errors.length === 0, score, errors, warnings, fixes, failedSlots, summary };
  }

  /**
   * 构造语义反编译与创作 Prompt（默认 mode='full_slot' 全槽隔离自绘，仅冻结 12x8 裸脸坐标锚点）
   */
  function buildHybridDecompilePrompt(userPrompt, opts = {}) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const rp = createRuleProfile(o.ruleProfile);
    const aestheticBlock = String(o.aestheticRuleText || '').trim() || rp.aesthetics.map((a, i) => `${i + 1}. ${a}`).join('\n');
    const refText = String(o.isolatedRefText || '').trim();
    const extraBlock = String(o.extraPrompt || '').trim();

    const sys = [
      '你是《克鲁塞德战记》(Crusaders Quest) 资深主美级像素画师，在「统一 32×32 矢量转像素单轮直出引擎 v3.5」上工作（无任何预设模板，所有造型均由你一次原创完成）。',
      '【全局统一坐标系 coordSpace: "unified32"（0..31 × 0..31，3/4 朝右视角）】',
      '- 所有槽位共享同一张 32×32 画布，直接按像素坐标绘图，绝不脱节、绝不歪帽：',
      '  · 裸脸底模 head_base（已冻结自动渲染）：x=10..21, y=14..21（中心 x=15.5）',
      '  · 眼睛位置：左眼 x=11..13, y=16..18；右眼 x=19..20, y=16..18（非全盔自动保护）',
      '  · 发顶与帽饰空间：x=5..26, y=1..15（帽檐底边紧贴 y=14..15，帽冠向左后略鼓出 3/4 立体感）',
      '  · 脸颊鬓角区：左侧 x=8..10, y=14..20；右侧 x=21..23, y=14..19（露脸角色必须在 hair_front 画出刘海与左右鬓角）',
      '  · 颈肩与躯干双足：x=9..23, y=22..31（领口中心 x=16, y=22；双靴底 y=30..31）',
      '  · 背饰/武器/伴生区：后景 acc_back 可用 x=1..30, y=2..30；手持 prop_front 用 x=18..31 或 x=0..12, y=14..30',
      '【Mini-SVG 矢量原语（全部槽位优先使用 primitives[]）】',
      '- {"op":"poly","pts":[[x,y],...],"color":"g"} 实心多边形（帽冠/头盔/斗篷/裙摆/刀刃）',
      '- {"op":"rotEllipse","cx":15,"cy":10,"rx":8,"ry":4,"angle":-14,"color":"g"} 倾角椭圆（3/4 帽顶/护肩/护目镜）',
      '- {"op":"curve","x0":...,"y0":...,"cx":...,"cy":...,"x1":...,"y1":...,"width":2,"color":"h"} 二次贝塞尔曲线（飘发/羽饰/长角/战旗）',
      '- {"op":"line","x0":...,"y0":...,"x1":...,"y1":...,"width":1..3,"color":"M"} 直线/粗斜杆；以及 rect / ellipse / diamond / arc / pixel',
      '- 布尔镂空（CSG 减法）：任意原语填 "color":"."（或 "op":"cut"）直接挖出头盔眼缝、刘海缺口或中空环',
      '【语义单字母材质表（高光/主色/暗部/柔边）】',
      '- 透明="." | 高光="W" | 象牙白="I" | 深墨/靴="K"',
      '- 发色: H/h/d/u | 主衣帽: G/g/c/b | 金边/滚边: T/t/r/x | 金属/白布: S/M/D/O | 强调/光效: A/a/v/z',
      '- 填主色 h/g/t/M/a 时，引擎自动补 4 阶顶光（"autoShade":"auto"）；若你手动点绘了高光 H/G/T/S/A 或暗部 d/c/r/D/v，引擎 100% 保留不覆盖！',
      '- 描边 rimStyle："cq_selout"（发/衣推荐，顶光通透）| "hard"（金属盔甲/武器）| "none"（白旗/羽翼/光效无暗框）',
      '- 全覆头盔请给 headwear 加 "coverFace": true（自动允许覆盖 y=14..21 并用 color:"." 挖护目镜缝）；下半脸面罩/呼吸阀请用 face_mask 槽（建议 y=19..22，避免硬描边上扩压到眼瞳 y=16..18）。',
      '【美学硬约束】',
      aestheticBlock.slice(0, 800),
      '',
      '严禁输出解释或 Markdown 围栏，严格只输出唯一一个合法 JSON 对象：',
      '{',
      '  "schema": "MVU_UNIVERSAL_1D_V3",',
      '  "coordSpace": "unified32",',
      '  "name": "短名(2-6字)",',
      '  "colors": { "hair": "#RRGGBB", "eye": "#RRGGBB", "skin": "#f8d8ba", "blush": "auto|none", "garb": "#RRGGBB", "trim": "#RRGGBB", "accent": "#RRGGBB", "metal": "#RRGGBB" },',
      '  "slots": { "headBase": "female|universal|male", "face": "smile|determined|cold|glow|scarred|visor_scan", "pose": "stand|float|downed" },',
      '  "customParts": {',
      '    "torso": { "_plan": "3/4身躯与领口滚边", "autoShade": "auto", "rimStyle": "cq_selout", "primitives": [ {"op":"poly","pts":[[11,22],[21,22],[22,29],[10,29]],"color":"g"}, {"op":"rect","x":14,"y":22,"w":4,"h":2,"color":"I"}, {"op":"line","x0":16,"y0":24,"x1":16,"y1":28,"width":2,"color":"t"}, {"op":"rect","x":12,"y":30,"w":2,"h":2,"color":"K"}, {"op":"rect","x":18,"y":30,"w":2,"h":2,"color":"K"} ] },',
      '    "hair_back": { "_plan": "可选：后发垂落体积", "autoShade": "auto", "rimStyle": "cq_selout", "primitives": [] },',
      '    "hair_front": { "_plan": "露脸必画：3/4发冠+刘海与左右护颊鬓角", "autoShade": "auto", "rimStyle": "cq_selout", "primitives": [ {"op":"rotEllipse","cx":15,"cy":13,"rx":7,"ry":4,"angle":-8,"color":"h"}, {"op":"poly","pts":[[8,13],[11,13],[10,20],[8,19]],"color":"h"}, {"op":"poly","pts":[[20,13],[23,14],[22,19],[21,18]],"color":"h"}, {"op":"rect","x":11,"y":15,"w":10,"h":4,"color":"."}, {"op":"line","x0":12,"y0":11,"x1":18,"y1":11,"width":1,"color":"H"} ] },',
      '    "face_mask": { "_plan": "可选：下半脸面罩/呼吸阀(y=19..22护眼)或全眼护目镜", "autoShade": "auto", "rimStyle": "cq_selout", "primitives": [] },',
      '    "headwear": { "_plan": "可选：斜顶帽/皇冠/全覆骑士盔(全盔设coverFace:true)", "coverFace": false, "autoShade": "auto", "rimStyle": "cq_selout", "primitives": [] },',
      '    "acc_back": { "_plan": "可选：披风/斜背大剑/羽翼/战旗", "autoShade": "auto", "rimStyle": "none", "primitives": [] },',
      '    "prop_front": { "_plan": "可选：前景手持武器/法器", "autoShade": "auto", "rimStyle": "hard", "primitives": [] },',
      '    "companion": { "_plan": "可选：侧向独立悬浮物/小兽", "colors": { "accent": "#独立色" }, "rimStyle": "cq_selout", "primitives": [] }',
      '  }',
      '}'
    ].join('\n');

    const userParts = [];
    if (refText) {
      userParts.push('【参考图风格与配色线索（仅参考比例层次与色阶密度）】\n' + formatIsolatedRefForPrompt(refText).slice(0, 4200));
    }
    userParts.push('【本次角色创作需求】\n' + (String(userPrompt || '').trim() || '创作一位具有鲜明发型、服饰层次与辨识度配饰的二头身像素角色。'));
    if (extraBlock) userParts.push('【额外画风/配色补充】\n' + extraBlock);
    userParts.push('请在 unified32 坐标系内一次性输出完整的单个合法 MVU_UNIVERSAL_1D_V3 JSON 对象。');

    return [
      { role: 'system', content: sys },
      { role: 'user', content: userParts.join('\n\n') }
    ];
  }

  function humanizeLintIssue(rawMsg) {
    const s = String(rawMsg || '');
    if (s.includes('遮挡') && (s.includes('眼') || s.includes('瞳'))) return '头饰或前发底部略偏低，请将底部减薄 1~2 行或将 dy 调小（上移），让眼睛完全清晰露出';
    if (s.includes('质心偏离')) return '头饰整体偏移过远，请改用 "anchor": "head_upper" 或 "head_top" 且将 dx 保持在 -3..+3 内（可保留 3/4 非对称斜顶张力，不必强行左右对称）';
    if (s.includes('悬空脱离头顶')) return '头饰位置偏高显得悬空，请使用 "anchor": "head_top"（dy=0）让底边自然贴合发顶';
    if (s.includes('颈部衔接错位')) return '躯干位置偏离颈部，请改用 "anchor": "neck_top"（dy=0）自动贴合下巴';
    if (s.includes('脱节悬空')) return '前发位置偏离头部，请改用 "anchor": "hair_crown"（dy=0）自然覆于额头与脸颊';
    if (s.includes('对比度偏低')) return '发色与服饰主色明度/色相过于接近，请拉大两者明度或冷暖色相差';
    if (s.includes('超出协议建议红线')) return '该部件整体尺寸偏大，请适当缩减总行数或每行宽度';
    if (s.includes('被上层遮挡过多')) return '背饰主体被身体或头发遮住太多，请向外扩展轮廓，或把侧边小物件独立拆分到 companion 槽（anchor:"side_left"）';
    if (s.includes('与头部/头饰重叠过多')) return '伴生体与头部重叠过多，请使用 "anchor": "side_left" 并适当向左微调 dx';
    if (s.includes('像素过少')) return '该部件像素过于单薄，请补充发量或装饰轮廓厚度';
    return s;
  }

  /**
   * 按槽局部回炉修复 Prompt：定性化翻译校验报告，绝不向模型丢裸像素差，仅重绘未通过的 1~2 个槽位
   */
  function buildSlotRepairPrompt(failedSlots, lintReport, prevJsonText) {
    const slots = (Array.isArray(failedSlots) && failedSlots.length) ? failedSlots : ['headwear'];
    const rawIssues = [].concat(lintReport?.errors || [], lintReport?.warnings || []);
    const issues = Array.from(new Set(rawIssues.map(humanizeLintIssue))).join('；') || '局部比例或配色未达标';
    return [
      {
        role: 'system',
        content: [
          '你是《克鲁塞德战记》(Crusaders Quest) 资深像素精修主美，不容许作品残留任何僵硬、粗糙或穿帮。只需重写需要精修的槽位，绝不改动其他已通过的槽位。',
          '请调动像素画 Cluster 色块、SVG 2D 构图与 CQ 柔边直觉，仅输出一个合法 JSON 补丁：{ "colors": { 可选 }, "customParts": { "<槽位>": { "_plan": "3/4精修思路 | 材质与高光 | rimStyle", "anchor": "head_upper|head_top|head_brow|head_full|face_mask|hair_crown|hair_nape|neck_top|back_center|back_diag|hand_left|hand_right|side_left|side_right", "coverFace": false, "dx": 0, "dy": 0, "autoShade": true, "rimStyle": "cq_selout|hard|none", "primitives": [可选poly/rotEllipse/curve/line/rect/cut], "yRows": ["..."] } } }。',
          '行宽对齐、眼区保护(eyeSafe)与跨层阴影(AO)由引擎自动兜底；严禁拒答或输出任何解释文字。'
        ].join('\n')
      },
      {
        role: 'user',
        content: `【需要微调的槽位】${slots.join(', ')}\n【视觉调整建议】${issues}\n【上一版 JSON】\n${String(prevJsonText || '').slice(0, 2800)}\n请仅输出需要替换的 colors / customParts 补丁 JSON。`
      }
    ];
  }

  function mergeSlotRepair(prevJsonText, repairRawText) {
    const parseObj = (t) => parseLlmJsonSafe(t);
    const base = typeof prevJsonText === 'string' ? parseObj(prevJsonText) : clone(prevJsonText);
    const patch = typeof repairRawText === 'string' ? parseObj(repairRawText) : clone(repairRawText);
    if (patch.colors && typeof patch.colors === 'object') {
      base.colors = Object.assign({}, base.colors || {}, patch.colors);
    }
    if (patch.customParts && typeof patch.customParts === 'object') {
      base.customParts = Object.assign({}, base.customParts || {}, patch.customParts);
    }
    return JSON.stringify(base);
  }

  /**
   * 纯文本 2D 总装字符透视图渲染器（Zero-DOM · 供无图片接口的多模态模型“亲眼”审视总装成果）
   */
  function renderRigToAsciiViewport(rig, opts = {}) {
    if (!rig || !Array.isArray(rig.layers)) return { text: '', width: 0, height: 0, layerStats: [] };
    const wm = Engine.resolveWorldTransforms(rig);
    const ordered = rig.layers
      .map((L, idx) => ({ L, z: typeof L?.zIndex === 'number' ? L.zIndex : idx * 10, idx }))
      .filter(x => x.L && x.L.visible !== false && Array.isArray(x.L.grid) && x.L.grid.length)
      .sort((a, b) => (a.z !== b.z ? a.z - b.z : a.idx - b.idx));

    const cellMap = new Map();
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const layerStats = [];

    for (const { L } of ordered) {
      const wt = wm.get(L.id);
      const x0 = Math.round(wt ? wt.mat[4] : (Number(L.x) || 0));
      const y0 = Math.round(wt ? wt.mat[5] : (Number(L.y) || 0));
      let lMinX = Infinity, lMaxX = -Infinity, lMinY = Infinity, lMaxY = -Infinity, pxCnt = 0;
      for (let r = 0; r < L.grid.length; r++) {
        const row = L.grid[r];
        if (!row) continue;
        for (let c = 0; c < row.length; c++) {
          const tok = row[c];
          if (!tok || tok === '.' || tok === ' ') continue;
          const wx = x0 + c, wy = y0 + r;
          const ch = (typeof tok === 'string' && tok.length === 1) ? tok : '#';
          cellMap.set(`${wx},${wy}`, ch);
          pxCnt++;
          if (wx < minX) minX = wx; if (wx > maxX) maxX = wx;
          if (wy < minY) minY = wy; if (wy > maxY) maxY = wy;
          if (wx < lMinX) lMinX = wx; if (wx > lMaxX) lMaxX = wx;
          if (wy < lMinY) lMinY = wy; if (wy > lMaxY) lMaxY = wy;
        }
      }
      if (pxCnt > 0) {
        layerStats.push({ id: L.id, minX: lMinX, maxX: lMaxX, minY: lMinY, maxY: lMaxY, cx: Math.round((lMinX + lMaxX) * 0.5), pxCnt });
      }
    }

    if (!Number.isFinite(minX) || !Number.isFinite(minY)) return { text: '(空画布)', width: 0, height: 0, layerStats };

    const xLo = minX - 1, xHi = maxX + 1, yLo = minY - 1, yHi = maxY + 1;
    const vw = xHi - xLo + 1, vh = yHi - yLo + 1;

    let ruler = '    ';
    for (let c = 0; c < vw; c++) {
      if (c % 5 === 0) {
        const lbl = String(c);
        ruler += lbl;
        c += lbl.length - 1;
      } else {
        ruler += ' ';
      }
    }
    const lines = [ruler];
    for (let r = 0; r < vh; r++) {
      let rowStr = String(r).padStart(2, '0') + ' |';
      for (let c = 0; c < vw; c++) {
        rowStr += cellMap.get(`${xLo + c},${yLo + r}`) || '.';
      }
      lines.push(rowStr);
    }

    const headSt = layerStats.find(s => s.id === 'head_base');
    const summaryParts = layerStats.map(s => {
      const rx0 = s.minX - xLo, rx1 = s.maxX - xLo, ry0 = s.minY - yLo, ry1 = s.maxY - yLo;
      const dxHead = headSt ? (s.cx - headSt.cx) : 0;
      const dxTxt = (headSt && s.id !== 'head_base') ? `, 相对脸中轴dx=${dxHead >= 0 ? '+' : ''}${dxHead}` : '';
      return `${s.id}[x:${rx0}..${rx1}, y:${ry0}..${ry1}${dxTxt}]`;
    });

    return {
      text: lines.join('\n') + '\n[层位透视摘要] ' + summaryParts.join(' | '),
      width: vw,
      height: vh,
      layerStats
    };
  }

  /**
   * 离线演练用全槽自绘样本生成器（零内置套装依赖，直接演示全 5 槽隔离反编译）
   */
  function buildMockHybridResponse(userPrompt, isolatedRefText = '') {
    const raw = String(userPrompt || '').trim();
    let refColors = {};
    if (isolatedRefText) {
      try { refColors = parseIsolatedText(isolatedRefText).colors || {}; } catch (_) {}
    }
    const isMale = /男|少年|大叔|硬汉/.test(raw);
    const name = raw.replace(/[^\u4e00-\u9fa5A-Za-z0-9]/g, '').slice(0, 6) || '中性素体';

    return JSON.stringify({
      schema: 'MVU_UNIVERSAL_1D_V3',
      coordSpace: 'unified32',
      name,
      colors: {
        hair: refColors.hair || '#94a3b8',
        eye: refColors.eye || '#5c7cfa',
        skin: refColors.skin || '#f8d8ba',
        blush: isMale ? 'none' : 'auto',
        garb: refColors.garb || '#526072',
        trim: refColors.trim || '#d4a246',
        accent: refColors.accent || '#4dabf7',
        metal: refColors.metal || '#cbd5e1'
      },
      slots: {
        headBase: isMale ? 'male' : 'female',
        face: isMale ? 'determined' : 'smile',
        pose: 'stand'
      },
      customParts: {
        torso: {
          _plan: 'unified32 3/4身躯与领口滚边 | 主衣+象牙领 | cq_selout',
          autoShade: 'auto', rimStyle: 'cq_selout',
          primitives: [
            { op: 'poly', pts: [[11, 22], [21, 22], [22, 29], [10, 29]], color: 'g' },
            { op: 'rect', x: 14, y: 22, w: 4, h: 2, color: 'I' },
            { op: 'line', x0: 16, y0: 24, x1: 16, y1: 28, width: 2, color: 't' },
            { op: 'rect', x: 12, y: 29, w: 2, h: 1, color: 'F' },
            { op: 'rect', x: 18, y: 29, w: 2, h: 1, color: 'F' },
            { op: 'rect', x: 12, y: 30, w: 2, h: 2, color: 'K' },
            { op: 'rect', x: 18, y: 30, w: 2, h: 2, color: 'K' }
          ]
        },
        hair_back: {
          _plan: 'unified32 3/4后发饱满体积 | 发色暗块 | cq_selout',
          autoShade: 'auto', rimStyle: 'cq_selout',
          primitives: [
            { op: 'rotEllipse', cx: 14, cy: 17, rx: 8, ry: 6, angle: -6, color: 'h' }
          ]
        },
        hair_front: {
          _plan: 'unified32 3/4发冠+偏分刘海+护颊鬓角 | 顶光弧H手点 | cq_selout',
          autoShade: 'auto', rimStyle: 'cq_selout',
          primitives: [
            { op: 'rotEllipse', cx: 15, cy: 13, rx: 7, ry: 4, angle: -10, color: 'h' },
            { op: 'poly', pts: [[8, 13], [11, 13], [10, 20], [8, 19]], color: 'h' },
            { op: 'poly', pts: [[20, 13], [23, 14], [22, 19], [21, 18]], color: 'h' },
            { op: 'rect', x: 11, y: 15, w: 10, h: 4, color: '.' },
            { op: 'curve', x0: 11, y0: 11, cx: 15, cy: 10, x1: 19, y1: 12, width: 1, color: 'H' }
          ]
        }
      }
    });
  }

  return {
    CODEC_VER,
    UNIFIED_32_ORIGIN,
    SEMANTIC_ANCHORS,
    SLOT_DEFAULT_ANCHOR,
    ANCHOR_ALIASES,
    resolveAnchorOrigin,
    inferAnchorForSlot,
    formatIsolatedRefForPrompt,
    parseLlmJsonSafe,
    humanizeLintIssue,
    DEFAULT_RULE_PROFILE,
    createRuleProfile,
    exportVisibleRulesText,
    compressRowRle,
    expandRowRle,
    applyYDeltaRow,
    compileYDeltaSlot,
    encodeGridToYDelta,
    analyzeRigSpatialSemantics,
    translateRigToIsolatedText,
    parseIsolatedText,
    compileSlotGridWithOrigin,
    compileSlotGridComposite,
    applyDirectionalAutoShade,
    applySmartCqRim,
    autoFixCqAssembly,
    applyCrossLayerAO,
    decompileIsolatedTextToRig,
    lintCqRig,
    buildHybridDecompilePrompt,
    renderRigToAsciiViewport,
    buildSlotRepairPrompt,
    mergeSlotRepair,
    buildMockHybridResponse
  };
}));
