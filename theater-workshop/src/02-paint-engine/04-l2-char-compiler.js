/**
 * MVU_CHAR_COMPILER v3.0.0 — 纯通用中性底模 + 1D/自定件蓝图编译器（零预设服装/发型）
 */
(function (root, factory) {
  root.MVU_CHAR_COMPILER = factory(root.CQPixelEngine, root.MVU_CHARACTER_RIG_LIB);
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Engine, RigLib) {
  'use strict';

  const COMPILER_VER = '3.0.0-pure-chassis-compiler';
  const RE_THINK = /<(think|thinking|thought|reasoning|analysis)[^>]*>[\s\S]*?<\/\1\s*>/gi;

  const VALID_HEAD_BASES = ['female', 'universal', 'male'];
  const VALID_FACES      = ['smile', 'determined', 'cold', 'glow', 'scarred', 'visor_scan'];
  const VALID_GARBS      = ['neutral'];
  const VALID_HAIRS      = ['none'];
  const VALID_HEADWEARS  = ['none'];
  const VALID_HEADS      = ['none'];
  const VALID_BACKS      = ['none'];
  const VALID_HANDS      = ['none'];

  function fnv1a(str) {
    let h = 2166136261 >>> 0;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h.toString(36);
  }

  function extractStoryAppearance(charName, storyText, charMeta) {
    const meta = (charMeta && typeof charMeta === 'object') ? charMeta : {};
    const chunks = [];
    if (meta.role) chunks.push('职阶:' + meta.role);
    if (meta.camp) chunks.push('阵营:' + meta.camp);
    if (Array.isArray(meta.keywords) && meta.keywords.length) chunks.push('关键词:' + meta.keywords.slice(0, 5).join('/'));
    const raw = String(storyText || '').replace(/\r\n/g, '\n').trim();
    if (raw) chunks.push('描述:' + raw.slice(0, 220));
    return chunks.join(' | ').slice(0, 320);
  }

  function validateBlueprintSemantics(bp, roleContext = '') {
    const out = Engine.clone(bp);
    const probe = String(out.name + ' ' + roleContext + ' ' + (out.archetype || '')).toLowerCase();
    const isGrim = /反派|魔王|暗夜|刺客|硬汉|冷峻|冷酷|villain|boss/.test(probe);
    const isMale = /男|少年|大叔|铁拳|male/.test(probe);
    out.slots.hand = 'none';
    if (isMale && !bp.slots.headBase) out.slots.headBase = 'male';
    if ((isGrim || out.slots.headBase === 'male') && out.colors && !out.colors.blush) out.colors.blush = 'none';
    return out;
  }

  function formatBibleAppendText(bibleText) {
    const trimmed = String(bibleText || '').trim();
    if (!trimmed) return '';
    return '\n\n【用户美学规范附加约束】\n' + trimmed.slice(0, 1200);
  }

  function getDefaultSubSystemPrompt() {
    return `你是《克鲁塞德战记》(Crusaders Quest) 资深像素角色配色与造型主美（无固定题材或预设服装限制）。
你热爱精益求精、明快且富有层次感的像素色彩搭配，绝不容许发色与服装糊成一团或使用死黑 #000000。
请调动你对经典像素画色相偏移（Hue-Shifting）与 CQ 角色高反差配色的专业直觉，根据角色描述输出唯一一个合法 JSON：
{
  "name": "角色短名(2-6字)",
  "slots": {
    "headBase": "female | universal | male",
    "face": "smile | determined | cold | glow | scarred | visor_scan",
    "pose": "stand | float | downed"
  },
  "colors": {
    "hair": "#RRGGBB", "eye": "#RRGGBB", "skin": "#f8d8ba", "blush": "auto 或 none",
    "garbMain": "#RRGGBB", "garbTrim": "#RRGGBB", "accent": "#RRGGBB", "metal": "#RRGGBB"
  }
}`;
  }

  function buildSubApiBlueprintPrompt(charName, storyContext, _manifest, usedSignatures, opts = {}) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const customSys = (typeof o.systemPromptOverride === 'string' && o.systemPromptOverride.trim())
      ? o.systemPromptOverride.trim()
      : getDefaultSubSystemPrompt();
    const bibleBlock = o.injectBible !== false ? formatBibleAppendText(o.aestheticBibleText) : '';
    const sys = customSys + bibleBlock;
    const avoidNote = (Array.isArray(usedSignatures) && usedSignatures.length)
      ? '\n已占用组合指纹：' + usedSignatures.slice(-6).join(', ')
      : '';
    const usr = '角色：' + (charName || '新角色') + '\n描述：' + (storyContext || '自定义角色') + avoidNote + '\n请严格只输出一个合法 JSON 对象。';
    return [{ role: 'system', content: sys }, { role: 'user', content: usr }];
  }

  function normalizeBlueprint(raw) {
    const src = (raw && typeof raw === 'object') ? raw : {};
    const sl = (src.slots && typeof src.slots === 'object') ? src.slots : ((src.parts && typeof src.parts === 'object') ? src.parts : {});
    const colors = (src.colors && typeof src.colors === 'object') ? src.colors : {};
    const pickValid = (v, list, fb) => (list.includes(v) || String(v || '').startsWith('cpart:')) ? v : fb;
    const rawHw = sl.headwear !== undefined ? sl.headwear : sl.head;
    const rawBody = sl.body || sl.garb || sl.torso;
    return {
      schema: 'MVU_CHAR_BLUEPRINT_V7_PURE',
      name: String(src.name || '未命名角色').trim(),
      archetype: String(src.archetype || '').trim(),
      slots: {
        headBase: pickValid(sl.headBase, VALID_HEAD_BASES, 'female'),
        face: pickValid(sl.face, VALID_FACES, 'smile'),
        body: pickValid(rawBody, VALID_GARBS, 'neutral'),
        garb: pickValid(rawBody, VALID_GARBS, 'neutral'),
        hair: pickValid(sl.hair, VALID_HAIRS, 'none'),
        headwear: pickValid(rawHw, VALID_HEADWEARS, 'none'),
        head: pickValid(rawHw, VALID_HEADWEARS, 'none'),
        back: pickValid(sl.back, VALID_BACKS, 'none'),
        hand: 'none',
        pose: ['stand', 'float', 'downed'].includes(sl.pose) ? sl.pose : 'stand'
      },
      colors: {
        hair: colors.hair || null, eye: colors.eye || null, skin: colors.skin || null, blush: colors.blush || null,
        garbMain: colors.garbMain || colors.garb || null, garbTrim: colors.garbTrim || colors.trim || null,
        accent: colors.accent || null, metal: colors.metal || null
      },
      customParts: (src.customParts && typeof src.customParts === 'object') ? src.customParts : null
    };
  }

  function computeBlueprintSignature(bp) {
    const n = normalizeBlueprint(bp);
    return 'bp_' + fnv1a([n.slots.headBase, n.slots.face, n.slots.body, n.slots.headwear, n.slots.back, n.colors.hair || '', n.colors.garbMain || ''].join('|'));
  }

  function compileBlueprint(rawBlueprint, _unused, opts = {}) {
    const bp = validateBlueprintSemantics(normalizeBlueprint(rawBlueprint), opts.roleContext || '');
    const lib = opts.rigLib || RigLib || (typeof globalThis !== 'undefined' ? globalThis.MVU_CHARACTER_RIG_LIB : null);
    if (bp.customParts && Object.keys(bp.customParts).length && typeof globalThis !== 'undefined' && globalThis.MVU_SEMANTIC_CODEC?.decompileIsolatedTextToRig) {
      const dec = globalThis.MVU_SEMANTIC_CODEC.decompileIsolatedTextToRig(bp, null, { rigLib: lib });
      return { rig: dec.rig, blueprint: bp, signature: computeBlueprintSignature(bp), recolorStats: { customParts: Object.keys(bp.customParts).length } };
    }
    if (!lib || typeof lib.buildHumanRig !== 'function') throw new Error('MVU_CHAR_COMPILER requires MVU_CHARACTER_RIG_LIB');
    const pal = (typeof MONO_KERNEL !== 'undefined') ? MONO_KERNEL.getPal() : { K0: '#08090c', K1: '#1e222a', K2: '#6b7280', K3: '#ecefe9', GOLD: { hi: '#fff3c4', mid: '#d9a441', dark: '#734c18' } };
    const rig = lib.buildHumanRig({
      headBase: bp.slots.headBase, hairSlot: 'none', headSlot: bp.slots.headwear,
      faceSlot: bp.slots.face, garbSlot: bp.slots.body, handSlot: 'none', backSlot: bp.slots.back,
      poseState: bp.slots.pose, blushMode: bp.colors.blush === 'none' ? 'none' : 'auto'
    }, pal, pal.GOLD, 'NEUTRAL', { customColors: bp.colors });
    rig.name = bp.name;
    rig.id = 'bp_' + fnv1a(bp.name + '_' + computeBlueprintSignature(bp));
    return { rig, blueprint: bp, signature: computeBlueprintSignature(bp), recolorStats: { procedural: Object.values(bp.colors).filter(Boolean).length } };
  }

  return {
    COMPILER_VER, VALID_HEAD_BASES, VALID_FACES, VALID_GARBS, VALID_HAIRS, VALID_HEADWEARS, VALID_HEADS, VALID_BACKS, VALID_HANDS,
    extractStoryAppearance, validateBlueprintSemantics, getDefaultSubSystemPrompt, buildSubApiBlueprintPrompt,
    normalizeBlueprint, computeBlueprintSignature, compileBlueprint
  };
}));
