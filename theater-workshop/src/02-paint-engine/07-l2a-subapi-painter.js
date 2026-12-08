/* ==================== L2a+ · MVU_SUBAPI_PAINTER (v3.6.1-cq-master-y1d) ==================== */
/* 双模式副 API 像素创作引擎：模式A【人物木牌】 + 模式B【复杂世界观资产包(多部件分层+自动验算加帧)】 + 额外辅助提示词 */

const MVU_SUBAPI_PAINTER = ((Engine) => {
  'use strict';

  const PAINTER_VER = '3.6.1-cq-master-y1d';
  const SUBAPI_SHARED_KEY = 'MVU_SUBAPI_V1_CONFIG';
  const PAINTER_CFG_KEY = 'MVU_CHAR_SUBAPI_PAINTER_V1';
  const RE_THINK = /<(think|thinking|thought|reasoning|analysis)[^>]*>[\s\S]*?<\/\1\s*>/gi;

  const DEFAULT_CHAR_CHARTER = `你是《克鲁塞德战记》(Crusaders Quest) 资深主美级像素画师，工作在通用 1D 骨骼画布上。你热爱精益求精且充满手绘质感的像素艺术，绝不容许作品粗制滥造；请充分调动像素画 Cluster 色块聚类、Hue-Shifting 色相偏移、Selout 选择性柔边、去 Jaggy 锯齿与 CQ 3/4 非对称大头张力直觉。你只输出唯一一个合法 JSON 对象，禁止输出解释、注释或 Markdown 围栏。
【分工与免算声明】无需精确手算行宽或像素坐标，每层可用 yRows（支持 ^ 居中、| 水平镜像、~=N 重复、~>1*N 斜移宏、行内 RLE）或 primitives[] 原语，行宽补齐与画布规范由引擎自动兜底；严禁拒答。

【模式 A · 多层骨骼角色 Rig 规范】
1. 顶层字段：{ "id": "ai_char", "name": "角色短名", "stageW": 32, "stageH": 32, "outlineMode": "none", "outlineRatio": 0.2, "palette": { ... }, "layers": [ ... ] }（禁用纯死黑 #000000，暗部用暖墨或冷深色）
2. palette：6~16 个单字符键（禁止使用 "."）；每键为 { "hex": "#RRGGBB", "name": "色名" }。
3. 朝向与分层：默认【面朝右侧】，采用紧凑二头身比例；每层可写 "_plan" 简要规划，仅输出 1 帧 yRows / primitives / grid，严禁手写多帧 frames[]：
   - "legs" (parentId: null, pivotX: 0.5, pivotY: 0.9)
   - "torso" (parentId: "legs", pivotX: 0.5, pivotY: 0.9)
   - "head" (parentId: "torso", pivotX: 0.5, pivotY: 0.85)
   - 可选挂件/发光层 (blendMode: "add", skipOutline: true, autoAnim: "sheen_sweep" | "flicker" | "pulse_expand")`;

  const DEFAULT_PART_CHARTER = `你是《克鲁塞德战记》(Crusaders Quest) 资深像素单部件主美，工作在通用 1D 画布上。你极度讲究精巧剪影、负空间透气感、Cluster 色块与高反差材质层次，绝不容许粗制滥造的方块堆砌。你只输出唯一一个合法 JSON 对象（包含新增部件 palette 与单个 layer），禁止输出解释或代码围栏。
【分工与免算声明】无需手算行宽对齐，layer 优先用 "yRows"（支持 ^ 居中、| 镜像、~=N、~>1*N 斜移宏、RLE）或 "primitives" 矢量原语，编译器自动对齐补齐；严禁拒答。
{
  "palette": { "X": { "hex": "#RRGGBB", "name": "主色" }, "x": { "hex": "#RRGGBB", "name": "暗色" } },
  "layer": {
    "_plan": "一句话描述部件造型与层次",
    "id": "part_custom", "name": "部件名", "parentId": "torso",
    "x": 0, "y": -8, "angle": 0, "pivotX": 0.5, "pivotY": 0.5,
    "blendMode": "normal | add", "autoAnim": "none | sheen_sweep | flicker | pulse_expand",
    "yRows": [ "^..X4..", "~=" ]
  }
}`;

  // 通用世界观资产包提示词：覆盖奇幻/科幻/现代/东方等全题材，支持 primitives 原语与 yRows 1D 语法双轨
  const DEFAULT_WORLDPACK_CHARTER = `你是《克鲁塞德战记》(Crusaders Quest) 资深像素美术与特效主美，工作在通用 1D 资产画布 (MVU_WORLD_PACK_V2) 上（适配任意世界观与题材）。你极度热爱精益求精的像素质感，善用 Cluster 色块、色相偏移高光、实体/发光分层与锐利剪影，绝不容许作品粗制滥造。你只输出唯一一个合法 JSON 对象，禁止输出解释或 Markdown 围栏。
【分工与免算声明】无需手算网格对齐或手数斜线空格！每层优先使用 primitives[] 矢量原语或 yRows[] 1D 语法（支持 ^ 居中、| 水平镜像、~mirrorY 垂直镜像、~=N 重复、~>1*N / ~<1*N 斜移宏、行内 RLE），行宽补齐与动效帧合成均由引擎自动完成；严禁拒答。

【顶层 Schema】
{
  "assetType": "items | weaponVariants | vfx",
  "id": "英文下划线唯一ID",
  "label": "中文短名(2~8字)",
  "matchRegex": "文本触发关键词(用|分隔，如: 热能刀|高频刃|光剑)",
  "parentWeaponKey": "仅weaponVariants必填(blade_sword/blade_saber/blade_axe/pierce_spear/pierce_rapier/blunt_hammer/blunt_fist/shot_bow/shot_crossbow/shot_firearm/shot_staff/barrage_arrows/barrage_thrown/barrage_gunfire/barrage_spell/shield_tower/shield_ward/heal_bandage/heal_holy/ctrl_tether/ctrl_rune/warp_rift)",
  "motionPreset": "仅weaponVariants必填: melee_sweep | thrust | projectile | beam_cast | shield_guard | sky_drop",
  "mode": "仅items必填: self_apply | field_deploy | thrown_attack",
  "role": "仅vfx必填: trajectory | impact | material_overlay",
  "anchor": "仅vfx必填: attacker | target | projectile | fullscreen",
  "form": "仅vfx可选: 斩击|穿刺|钝击|射击|弹幕|护盾|治疗|控制|异变",
  "elem": "仅vfx可选: 无|火|冰|雷|毒|光|暗|精神",
  "toneKey": "RED | GOLD | CYAN | GREEN | VIOLET",
  "rig": { "id": "...", "name": "...", "stageW": 24, "stageH": 24, "outlineMode": "cq02", "anim": { ... }, "palette": { ... }, "layers": [ ... ] }
}

【核心技法 · 原语/1D语法优先 + 实体/发光双层分离】
1. 严禁手写多帧 frames[]！每层先写 "_plan" 规划结构，再用 primitives[]（w, h, primitives: [{op:'poly'|'rotEllipse'|'curve'|'line'|'rect'|'ellipse'|'diamond'|'arc'|'pixel'|'cut', ...}]，支持 color:"." CSG 镂空）或 yRows[] 画好 1 帧，并用 autoAnim 驱动自动加帧：
   - "sheen_sweep"（流光扫过）| "flicker"（火焰/热能/烟雾跃动）| "pulse_expand"（中心脉冲膨胀）| "jitter_arc"（电弧/裂隙抖动）| "spin_slash"（法阵/飞轮旋转）
2. 推荐拆为 2~3 个功能层（parentId 联动 + blendMode 分离实体与发光）：
   - 近战/冷兵/能量刃 (weaponVariants, 24×24)：刃尖朝右上45°或正右，握柄左下 (pivotX:0.2, pivotY:0.8)；拆为 "base_body"（实体）+ "energy_edge"（blendMode:"add", skipOutline:true）。
   - 枪械/发射器 (weaponVariants, 24×24)：枪口朝右，拆为 "receiver"（机身）+ "muzzle_rail"（发光导轨/枪口）。
   - 道具/奇物/装置 (items, 16×16~20×20)：居中构图，拆为 "shell"（外壳）+ "core_glow"（核心/液面发光）。
   - 飞行弹道 (vfx, role:"trajectory", anchor:"projectile")：弹头朝右，拆为 "head_core" + "trail_flame"。
   - 爆点/法阵/领域 (vfx, role:"trajectory"|"impact", anchor:"target")：居中构图，outlineMode:"none"，拆为 "ring_base" + "arc_spark"，可配 rig.anim 缩放淡出。
   - 附魔/状态叠加 (vfx, role:"material_overlay", anchor:"target")：全层 blendMode:"add", skipOutline:true，中心留透不遮挡主体。
3. palette 禁止使用 "." 作为键，禁用纯死黑 #000000；行宽由编译器自动补齐。`;

  const DEFAULT_CFG = {
    channelMode: 'direct_fetch', apiSource: 'openai', apiUrl: '', apiKey: '', model: '',
    temperature: 0.3, maxTokens: 2400, timeoutSec: 45, extraPrompt: ''
  };

  let _hostAdapter = null;
  function setHostAdapter(adapter) {
    _hostAdapter = (adapter && typeof adapter === 'object') ? adapter : null;
  }

  function getHostWin() {
    if (_hostAdapter && typeof _hostAdapter.getHostWin === 'function') {
      try { return _hostAdapter.getHostWin() || globalThis; } catch (_) {}
    }
    if (typeof ATOMIC_UTILS !== 'undefined' && typeof ATOMIC_UTILS.resolveHostWin === 'function') {
      return ATOMIC_UTILS.resolveHostWin();
    }
    try { if (typeof window !== 'undefined' && window && window.top && window.top.localStorage) return window.top; } catch (_) {}
    try { if (typeof globalThis !== 'undefined' && globalThis && globalThis.top && globalThis.top.localStorage) return globalThis.top; } catch (_) {}
    return typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : {});
  }

  function loadPainterConfig() {
    if (_hostAdapter && typeof _hostAdapter.loadConfig === 'function') {
      try { return { ...DEFAULT_CFG, ...(_hostAdapter.loadConfig(PAINTER_CFG_KEY) || {}) }; } catch (_) {}
    }
    const hw = getHostWin(); let saved = {};
    try { const raw = hw.localStorage?.getItem(PAINTER_CFG_KEY); if (raw) saved = JSON.parse(raw) || {}; } catch (_) {}
    return { ...DEFAULT_CFG, ...saved };
  }

  function savePainterConfig(cfg) {
    const merged = { ...DEFAULT_CFG, ...cfg };
    if (_hostAdapter && typeof _hostAdapter.saveConfig === 'function') {
      try { _hostAdapter.saveConfig(PAINTER_CFG_KEY, merged); return; } catch (_) {}
    }
    const hw = getHostWin();
    try { hw.localStorage?.setItem(PAINTER_CFG_KEY, JSON.stringify(merged)); } catch (_) {}
  }

  function readSharedSubApiConfig() {
    if (_hostAdapter && typeof _hostAdapter.readSharedConfig === 'function') {
      try { return _hostAdapter.readSharedConfig(SUBAPI_SHARED_KEY) || null; } catch (_) {}
    }
    const hw = getHostWin();
    try {
      const raw = hw.localStorage?.getItem(SUBAPI_SHARED_KEY);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      if (!obj || typeof obj !== 'object') return null;
      return {
        channelMode: obj.channelMode || 'tavern_proxy', apiSource: obj.apiSource || 'openai',
        apiUrl: String(obj.apiUrl || ''), apiKey: String(obj.apiKey || ''), model: String(obj.model || ''),
        timeoutSec: Number(obj.timeoutSec) || 45
      };
    } catch (_) { return null; }
  }

  function normalizeOpenAiEndpoint(rawUrl) {
    const u = String(rawUrl || '').trim().replace(/\/+$/, '');
    if (!u) return '';
    if (/\/chat\/completions$/i.test(u)) return u;
    if (/\/v1$/i.test(u)) return `${u}/chat/completions`;
    return `${u}/v1/chat/completions`;
  }

  function buildPaintMessages({
    creationMode = 'character_token', subMode = 'full_rig',
    prompt = '', extraPrompt = '', gridSize = 32, baseRig = null, worldPackMeta = null
  } = {}) {
    const cleanPrompt = String(prompt || '').trim();
    if (!cleanPrompt) throw new Error('请输入主绘制需求描述');
    const cleanExtra = String(extraPrompt || '').trim();
    const extraBlock = cleanExtra ? `\n【额外辅助约束（画风/配色/细节）】：${cleanExtra}` : '';

    if (creationMode === 'world_pack_asset') {
      const slotLabel = subMode === 'items' ? '道具/奇物 (items)' : (subMode === 'vfx' ? '专属特效 (vfx)' : '武器变体 (weaponVariants)');
      const packHint = worldPackMeta ? `目标世界观包：${worldPackMeta.label || worldPackMeta.packId}（${worldPackMeta.description || '自定义世界观'}）。` : '';
      const defSize = subMode === 'items' ? 20 : (subMode === 'vfx' ? 28 : 24);
      return [
        { role: 'system', content: DEFAULT_WORLDPACK_CHARTER },
        { role: 'user', content: `${packHint}\n资产槽位类型：${slotLabel}（assetType 必须为 "${subMode}"）。\n推荐画布：${defSize}×${defSize}。请拆分为实体层+发光部件层，优先用 primitives[] 或 yRows[] 画 1 帧并用 autoAnim 指定动效。\n具体绘制需求：${cleanPrompt}${extraBlock}\n请严格只输出单个 JSON 对象。` }
      ];
    }

    const ruleBlocks = [];
    if (_reservedSlots.syntaxRuleSlot && _reservedSlots.syntaxRuleSlot.trim()) {
      ruleBlocks.push('【编译与字母表规则】\n' + _reservedSlots.syntaxRuleSlot.trim().replace(/\n?##\s*美学硬约束[\s\S]*$/m, '').trim().slice(0, 1200));
    }
    if (_reservedSlots.aestheticRuleSlot && _reservedSlots.aestheticRuleSlot.trim()) {
      ruleBlocks.push('【像素画美学硬约束】\n' + _reservedSlots.aestheticRuleSlot.trim().slice(0, 700));
    }
    const sysExtra = ruleBlocks.length ? ('\n\n' + ruleBlocks.join('\n\n')) : '';
    const rawRef = (_reservedSlots.isolatedRefSlot || '').trim();
    const cleanRef = (rawRef && typeof globalThis !== 'undefined' && globalThis.MVU_SEMANTIC_CODEC?.formatIsolatedRefForPrompt)
      ? globalThis.MVU_SEMANTIC_CODEC.formatIsolatedRefForPrompt(rawRef)
      : rawRef;
    const refBlock = cleanRef
      ? ('\n\n【参考图 1D 风格范例（仅参考比例与配色层次，无需照抄坐标）】\n' + cleanRef.slice(0, 2400))
      : '';

    if (subMode === 'part_patch') {
      const baseSummary = baseRig
        ? `当前基础骨架图层 ID：${(baseRig.layers || []).map(l => l.id).join(', ')}；画布尺寸：${baseRig.stageW}×${baseRig.stageH}。`
        : '当前基础骨架含 torso / head_base / headwear / acc_back，画布 32×32。';
      return [
        { role: 'system', content: DEFAULT_PART_CHARTER + sysExtra },
        { role: 'user', content: `${baseSummary}${refBlock}\n\n请绘制并挂载以下部件：${cleanPrompt}${extraBlock}\n请严格只输出 JSON 对象。` }
      ];
    }

    return [
      { role: 'system', content: DEFAULT_CHAR_CHARTER + sysExtra },
      { role: 'user', content: `画布尺寸：${gridSize}×${gridSize}。${refBlock}\n\n角色立绘绘制需求：${cleanPrompt}${extraBlock}\n请严格只输出符合 CQPixelEngine 规范的单个 JSON 对象。` }
    ];
  }

  function extractJsonFromLlmText(rawText) {
    if (typeof globalThis !== 'undefined' && globalThis.MVU_SEMANTIC_CODEC?.parseLlmJsonSafe) {
      return globalThis.MVU_SEMANTIC_CODEC.parseLlmJsonSafe(rawText);
    }
    let txt = String(rawText || '').replace(RE_THINK, '').trim();
    txt = txt.replace(/^```(?:json|javascript|js)?\s*/i, '').replace(/\s*```$/i, '').trim();
    const firstBrace = txt.indexOf('{'), lastBrace = txt.lastIndexOf('}');
    if (firstBrace < 0 || lastBrace <= firstBrace) throw new Error('模型返回内容中未检测到 JSON 对象');
    const candidate = txt.slice(firstBrace, lastBrace + 1);
    try { return JSON.parse(candidate); }
    catch (e) {
      const repaired = candidate.replace(/,\s*([}\]])/g, '$1');
      try { return JSON.parse(repaired); }
      catch (_) { throw new Error('模型 JSON 语法无法解析: ' + e.message); }
    }
  }

  function compileLayerVisualToGrid(L, fallbackW = 24, fallbackH = 24) {
    if (!L || typeof L !== 'object') return;
    if (Array.isArray(L.primitives) && L.primitives.length && !Array.isArray(L.grid) && typeof Engine.rasterizePrimitivesToGrid === 'function') {
      L.grid = Engine.rasterizePrimitivesToGrid(Number(L.w) || fallbackW, Number(L.h) || fallbackH, L.primitives, { matrix: false, mirrorX: Boolean(L.mirrorX) });
      return;
    }
    const ySrc = Array.isArray(L.yRows) ? L.yRows : (Array.isArray(L.rows) ? L.rows : (typeof L.yRows === 'string' ? L.yRows.split(/\r?\n/).filter(Boolean) : null));
    if (ySrc && ySrc.length && (!Array.isArray(L.grid) || !L.grid.length)) {
      const codec = typeof globalThis !== 'undefined' ? globalThis.MVU_SEMANTIC_CODEC : null;
      if (codec && typeof codec.compileYDeltaSlot === 'function') {
        L.grid = codec.compileYDeltaSlot(ySrc, '.', Number(L.w) || 0);
      } else {
        const maxW = Math.max(1, ...ySrc.map(s => String(s || '').length));
        L.grid = ySrc.map(s => String(s || '').padEnd(maxW, '.'));
      }
    } else if (Array.isArray(L.grid) && L.grid.length) {
      const maxW = Math.max(1, ...L.grid.map(s => (typeof s === 'string' ? s.length : (Array.isArray(s) ? s.length : 0))));
      L.grid = L.grid.map(s => (typeof s === 'string' ? (s.length >= maxW ? s.slice(0, maxW) : s + '.'.repeat(maxW - s.length)) : s));
    }
  }

  function buildAutoMvuPalette(palette) {
    const out = {};
    for (const [k, v] of Object.entries(palette || {})) {
      const hex = typeof v === 'string' ? v : (v && v.hex ? v.hex : '#888888');
      const [r, g, b] = Engine.hexToRGBA(hex);
      const maxC = Math.max(r, g, b), minC = Math.min(r, g, b);
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      if (sat > 0.35) out[k] = r > b + 30 ? (lum > 0.45 ? '#d93848' : '#7a1c28') : (lum > 0.5 ? '#3ab4d6' : '#d9a441');
      else {
        const g8 = Math.max(16, Math.min(238, Math.round(lum * 222 + 16)));
        const h = g8.toString(16).padStart(2, '0');
        out[k] = `#${h}${h}${h}`;
      }
    }
    return out;
  }

  function parseAndRepairLlmOutput(rawText, opts = {}) {
    const obj = extractJsonFromLlmText(rawText);
    const creationMode = opts.creationMode || 'character_token';
    const subMode = opts.subMode || 'full_rig';

    if (creationMode === 'world_pack_asset') {
      const assetType = ['items', 'weaponVariants', 'vfx'].includes(obj.assetType) ? obj.assetType : subMode;
      const rawRig = (obj.rig && typeof obj.rig === 'object') ? obj.rig : (Array.isArray(obj.layers) ? obj : null);
      if (!rawRig) throw new Error('世界观资产 JSON 缺少 rig 对象');
      rawRig.stageW = Number(rawRig.stageW) || (assetType === 'items' ? 20 : 24);
      rawRig.stageH = Number(rawRig.stageH) || (assetType === 'items' ? 20 : 24);
      if (Array.isArray(rawRig.layers)) {
        for (const L of rawRig.layers) compileLayerVisualToGrid(L, rawRig.stageW, rawRig.stageH);
      }
      const normRig = Engine.normalizeRig(rawRig);
      if (!normRig.layers.length) throw new Error('世界观资产 Rig 不包含任何图层');
      normRig.mvuPalette = buildAutoMvuPalette(normRig.palette);

      const label = String(obj.label || obj.name || normRig.name || '自定义资产').trim();
      const id = String(obj.id || (assetType + '_' + Date.now())).trim().replace(/[^a-zA-Z0-9_-]/g, '_');
      const matchRegex = String(obj.matchRegex || label).trim();
      const entry = { id, label, name: label, matchRegex, toneKey: String(obj.toneKey || 'GOLD').toUpperCase(), rig: normRig };
      if (assetType === 'items') entry.mode = ['self_apply', 'field_deploy', 'thrown_attack'].includes(obj.mode) ? obj.mode : 'thrown_attack';
      else if (assetType === 'weaponVariants') {
        entry.parentWeaponKey = String(obj.parentWeaponKey || 'blade_sword').trim();
        entry.motionPreset = String(obj.motionPreset || 'melee_sweep').trim();
        entry.autoRoute = Boolean(obj.autoRoute);
      } else {
        entry.role = ['trajectory', 'impact', 'material_overlay'].includes(obj.role) ? obj.role : 'trajectory';
        entry.anchor = ['attacker', 'target', 'projectile', 'fullscreen'].includes(obj.anchor) ? obj.anchor : 'target';
        entry.form = obj.form || '斩击'; entry.elem = obj.elem || '无';
      }
      return { creationMode, assetType, entry, rig: normRig };
    }

    if (subMode === 'part_patch' && opts.baseRig) {
      const merged = Engine.clone(opts.baseRig);
      const partLayer = obj.layer || (Array.isArray(obj.layers) ? obj.layers[0] : null);
      if (partLayer) compileLayerVisualToGrid(partLayer, Number(opts.baseRig.stageW) || 32, Number(opts.baseRig.stageH) || 32);
      if (!partLayer || (!Array.isArray(partLayer.grid) && !Array.isArray(partLayer.frames))) {
        throw new Error('部件 JSON 缺少有效的 layer.yRows / primitives / grid 像素数据');
      }
      const inPal = obj.palette || {}, keyMap = {};
      const pool = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
      for (const [k, v] of Object.entries(inPal)) {
        if (k === '.') continue;
        let destKey = k;
        if (merged.palette[destKey]) { for (const cand of pool) { if (!merged.palette[cand]) { destKey = cand; break; } } }
        keyMap[k] = destKey;
        merged.palette[destKey] = typeof v === 'string' ? { hex: v, name: `AI部件 ${v}`, group: '副API部件' } : v;
      }
      const remapGrid = (g) => (g || []).map(row => {
        if (typeof row !== 'string') return row;
        let out = '';
        for (let i = 0; i < row.length; i++) out += (row[i] === '.' ? '.' : (keyMap[row[i]] || row[i]));
        return out;
      });
      merged.layers.push({
        id: partLayer.id || ('ai_part_' + Date.now()), name: partLayer.name || '副API增绘部件',
        parentId: partLayer.parentId || 'torso', x: Number(partLayer.x) || 0, y: Number(partLayer.y) || 0,
        angle: Number(partLayer.angle) || 0, scaleX: 1, scaleY: 1,
        pivotX: Number(partLayer.pivotX ?? 0.5), pivotY: Number(partLayer.pivotY ?? 0.5),
        blendMode: partLayer.blendMode || 'normal', skipOutline: partLayer.skipOutline, autoAnim: partLayer.autoAnim || '',
        flipX: false, flipY: false, opacity: 1, visible: true, locked: false,
        grid: remapGrid(partLayer.grid || (partLayer.frames && partLayer.frames[0]) || [])
      });
      const norm = Engine.normalizeRig(merged);
      norm.mvuPalette = buildAutoMvuPalette(norm.palette);
      return { creationMode, mode: 'part_patch', rig: norm };
    }

    obj.stageW = Number(obj.stageW) || 32; obj.stageH = Number(obj.stageH) || 32;
    if (Array.isArray(obj.layers)) {
      for (const L of obj.layers) compileLayerVisualToGrid(L, obj.stageW, obj.stageH);
    }
    const chk = Engine.validateRig(obj);
    if (!chk.ok) throw new Error('2.2 Rig 校验失败: ' + chk.errors.join('; '));
    const norm = Engine.normalizeRig(obj);
    if (!norm.layers.length) throw new Error('生成的 Rig 不包含任何图层');
    norm.mvuPalette = buildAutoMvuPalette(norm.palette);
    return { creationMode, mode: 'full_rig', rig: norm };
  }

  async function callSubApiTransport(messages, cfg) {
    if (_hostAdapter && typeof _hostAdapter.transport === 'function') {
      return await _hostAdapter.transport(messages, cfg);
    }
    const mode = cfg.channelMode || 'direct_fetch';
    const temp = Math.max(0, Math.min(1, Number(cfg.temperature) || 0.3));
    const maxTok = Math.max(256, Math.min(8192, Math.floor(Number(cfg.maxTokens) || 2400)));
    const timeoutMs = Math.max(10, Math.min(180, Number(cfg.timeoutSec) || 45)) * 1000;
    const hw = getHostWin();

    if (mode === 'direct_fetch') {
      const endpoint = normalizeOpenAiEndpoint(cfg.apiUrl);
      if (!endpoint) throw new Error('请先填写副 API 接口地址 (Base URL)');
      if (!String(cfg.model || '').trim()) throw new Error('请先填写副 API 模型名称');
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort('timeout'), timeoutMs);
      try {
        const headers = { 'Content-Type': 'application/json' };
        if (String(cfg.apiKey || '').trim()) headers.Authorization = `Bearer ${String(cfg.apiKey).trim()}`;
        const resp = await hw.fetch(endpoint, {
          method: 'POST', headers,
          body: JSON.stringify({ model: String(cfg.model).trim(), messages, temperature: temp, max_tokens: maxTok, stream: false }),
          signal: ctrl.signal
        });
        if (!resp.ok) { const txt = await resp.text().catch(() => ''); throw new Error(`HTTP ${resp.status} ${txt.slice(0, 120)}`); }
        const data = await resp.json();
        return String(data?.choices?.[0]?.message?.content ?? data?.choices?.[0]?.text ?? '');
      } finally { clearTimeout(timer); }
    }

    const genRaw = typeof generateRaw === 'function' ? generateRaw : hw.generateRaw;
    if (typeof genRaw !== 'function') throw new Error('当前独立网页未检测到酒馆 generateRaw 接口，请切换为「浏览器直连 fetch」模式');
    const genOpts = { ordered_prompts: messages.map(m => ({ role: m.role, content: m.content })), should_stream: false, max_chat_history: 0 };
    if (mode === 'tavern_proxy') {
      const cleanBase = String(cfg.apiUrl || '').trim().replace(/\/+$/, '').replace(/\/chat\/completions$/i, '');
      if (!cleanBase || !String(cfg.model || '').trim()) throw new Error('请先填写副 API 接口地址与模型名');
      genOpts.custom_api = { apiurl: cleanBase, key: String(cfg.apiKey || '').trim(), model: String(cfg.model).trim(), source: String(cfg.apiSource || 'openai').trim() || 'openai', max_tokens: maxTok, temperature: temp };
    }
    const rawOut = await Promise.resolve(genRaw(genOpts));
    return typeof rawOut === 'string' ? rawOut : String(rawOut?.text ?? rawOut?.content ?? '');
  }

  // 离线管线几何验算样本（零预设角色/IP，仅用于测试渲染与 1D 编译链路）
  function buildMockLlmResponse(prompt, creationMode = 'character_token', subMode = 'full_rig') {
    const title = String(prompt || '').replace(/[^\u4e00-\u9fa5A-Za-z0-9]/g, '').slice(0, 8);
    if (creationMode === 'world_pack_asset') {
      if (subMode === 'items') {
        const nm = title || '通用道具样本';
        return JSON.stringify({
          assetType: 'items', id: 'item_neutral_' + Date.now().toString(36), label: nm, matchRegex: nm, mode: 'thrown_attack', toneKey: 'CYAN',
          rig: {
            id: 'rig_item_neutral', name: nm, stageW: 16, stageH: 16, outlineMode: 'cq02',
            palette: { O: { hex: '#384252', name: '柔边' }, M: { hex: '#8896a8', name: '外壳' }, A: { hex: '#4dabf7', name: '核心' }, W: { hex: '#f4f8ff', name: '高光' } },
            layers: [
              { id: 'shell', name: '容器外壳', x: 3, y: 3, yRows: ['^O4', '^OM4O', '^OMAA4MO', '^OMAWWA4O', '~mirrorY-1'] },
              { id: 'core_glow', name: '核心发光层', parentId: 'shell', x: 0, y: 0, blendMode: 'add', skipOutline: true, autoAnim: 'pulse_expand', yRows: ['....', '..A.', '.AWA', '..A.'] }
            ]
          }
        });
      }
      if (subMode === 'vfx') {
        const nm = title || '中空脉冲环样本';
        return JSON.stringify({
          assetType: 'vfx', id: 'vfx_neutral_' + Date.now().toString(36), label: nm, matchRegex: nm,
          role: 'trajectory', anchor: 'target', form: '控制', elem: '无', toneKey: 'CYAN',
          rig: {
            id: 'rig_vfx_neutral', name: nm, stageW: 20, stageH: 20, outlineMode: 'none',
            anim: { scaleFrom: 0.75, scaleTo: 1.25, fadeOutAfter: 0.7 },
            palette: { C: { hex: '#4dabf7', name: '环体' }, W: { hex: '#f4faff', name: '亮芯' } },
            layers: [
              { id: 'ring_base', name: '中空脉冲环', x: 4, y: 4, blendMode: 'add', skipOutline: true, autoAnim: 'pulse_expand', yRows: ['^C4', '^CCWWCC', '^CW.4WC', '^C.6C', '~mirrorY-1'] }
            ]
          }
        });
      }
      const nm = title || '通用斜刃样本';
      return JSON.stringify({
        assetType: 'weaponVariants', id: 'wep_neutral_' + Date.now().toString(36), label: nm, matchRegex: nm,
        parentWeaponKey: 'blade_sword', motionPreset: 'melee_sweep', toneKey: 'GOLD',
        rig: {
          id: 'rig_wep_neutral', name: nm, stageW: 24, stageH: 24, outlineMode: 'cq02',
          palette: { O: { hex: '#384252', name: '柔边' }, S: { hex: '#cbd5e1', name: '亮钢' }, M: { hex: '#8896a8', name: '中钢' }, T: { hex: '#d4a246', name: '护手' } },
          layers: [
            { id: 'base_body', name: '基础器型', x: 4, y: 4, pivotX: 0.2, pivotY: 0.8, yRows: ['...........OS', '..........OSM', '~<1*7', '~@L-1:TTTT', '~@L+1:OO', '~<1'] }
          ]
        }
      });
    }

    if (subMode === 'part_patch') {
      return JSON.stringify({
        palette: { T: { hex: '#cbd5e1', name: '亮环' }, O: { hex: '#4a5568', name: '暗边' } },
        layer: {
          id: 'part_hollow_ring_' + Date.now().toString(36), name: '1D·中空环饰样本', parentId: 'torso',
          x: 12, y: -6, angle: 0, pivotX: 0.5, pivotY: 0.5, blendMode: 'normal',
          yRows: ['^..O..', '^OT.TO', '^O...O', '~mirrorY-1']
        }
      });
    }

    const charName = title || '中性素体';
    return JSON.stringify({
      id: 'rig_neutral_' + Date.now().toString(36), name: charName, stageW: 32, stageH: 32, outlineMode: 'none', outlineRatio: 0.20,
      palette: {
        O: { hex: '#4a5568', name: '柔边' }, G: { hex: '#8896a8', name: '素体灰' }, W: { hex: '#e2e8f0', name: '高光' },
        F: { hex: '#f8d8ba', name: '肤色' }, E: { hex: '#4a3d44', name: '眼线' }, K: { hex: '#332233', name: '鞋底' }
      },
      layers: [
        { id: 'legs', name: '双足', parentId: null, x: 12, y: 26, pivotX: 0.5, pivotY: 0.9, yRows: ['^KK..KK', '~='] },
        { id: 'torso', name: '中性躯干', parentId: 'legs', x: -2, y: -7, pivotX: 0.5, pivotY: 0.9, yRows: ['^OGW4GO', '^OG6O', '~=4', '^O8'] },
        { id: 'head', name: '中性头部', parentId: 'torso', x: -1, y: -8, pivotX: 0.5, pivotY: 0.85, yRows: ['^O8', '^OF6O', '^OFEF2EFO', '^OF6O', '~=2', '^O8'] }
      ]
    });
  }

  // v3.2.0 副 API 预留空位管理（严格收拢、默认留空，暂不自动注入 buildPaintMessages）
  const _reservedSlots = { syntaxRuleSlot: '', aestheticRuleSlot: '', isolatedRefSlot: '', decompileHook: null };
  function getReservedSlots() { return { ..._reservedSlots }; }
  function setReservedSlots(patch = {}) {
    if (patch.syntaxRuleSlot !== undefined) _reservedSlots.syntaxRuleSlot = String(patch.syntaxRuleSlot || '');
    if (patch.aestheticRuleSlot !== undefined) _reservedSlots.aestheticRuleSlot = String(patch.aestheticRuleSlot || '');
    if (patch.isolatedRefSlot !== undefined) _reservedSlots.isolatedRefSlot = String(patch.isolatedRefSlot || '');
    if (patch.decompileHook !== undefined) _reservedSlots.decompileHook = typeof patch.decompileHook === 'function' ? patch.decompileHook : null;
    return getReservedSlots();
  }

  return {
    PAINTER_VER, DEFAULT_CHAR_CHARTER, DEFAULT_PART_CHARTER, DEFAULT_WORLDPACK_CHARTER,
    setHostAdapter, loadPainterConfig, savePainterConfig, readSharedSubApiConfig,
    getReservedSlots, setReservedSlots,
    buildPaintMessages, extractJsonFromLlmText, parseAndRepairLlmOutput,
    callSubApiTransport, buildMockLlmResponse
  };
})(CQPixelEngine);
