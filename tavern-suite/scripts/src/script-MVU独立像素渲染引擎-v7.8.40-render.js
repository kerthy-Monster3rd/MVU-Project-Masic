/* ===== MODULE: 01-bootstrap-config-bridge-and-parsers.js ===== */
/**
 * MVU 独立像素渲染引擎 v7.8.40-render
 * 架构红线：纯视觉只读渲染层，零 iframe、全 Shadow DOM、不修改 stat_data。
 * 核心升级：
 * 1) 流式防抖：GENERATION 期间跳过全量/最新层挂载与正则，生成完毕后一次性无闪烁渲染；
 * 2) 极致省电：adoptedStyleSheets 跨卡片共享样式表（带降级兼容）+ HUD 切页签局部刷新 + 百层原文正则缓存与单层定向刷新；
 * 3) 可组合 HD-2D 立体像素剧场：内置文本驱动判别式场景解析器 + 分层渲染管线（背景/角色/特效/景深光效），
 *    默认提供 8fps 有限帧数自动休眠（点击重播）的轻量 HD-2D 像素演出，并开放 registerTheaterLayer /
 *    registerSpritePack / setPixelTheater 三级热插拔扩展接口。
 */
(function () {
  'use strict';

  const RENDER_VER = '7.8.40-render';
  const INSTANCE_ID = `mvure7840_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const PREFS_KEY = 'MVU_RENDER_V1_PREFS';
  const CUSTOM_RULES_KEY = 'MVU_RENDER_V1_CUSTOM_RULES';
  const FAB_POS_KEY = 'MVU_RENDER_V1_FAB_POS';
  const CONSOLE_ROOT_ID = 'mvu-render-console-root';
  const GLOBAL_STYLE_ID = 'mvu-render-global-hide';

  const hostWin = (() => {
    try { if (window.top && window.top.document) return window.top; } catch (_) {}
    try { if (window.parent && window.parent.document) return window.parent; } catch (_) {}
    return window;
  })();
  const hostDoc = hostWin.document;

  try {
    if (typeof hostWin.__MVU_RENDER_CLEANUP__ === 'function') hostWin.__MVU_RENDER_CLEANUP__();
  } catch (_) {}
  hostWin.__MVU_RENDER_OWNER__ = INSTANCE_ID;
  const isOwner = () => hostWin.__MVU_RENDER_OWNER__ === INSTANCE_ID;

  /* ==================== 1. 持久化配置与皮肤表 ==================== */
  const DEFAULT_PREFS = {
    theme: 'hd2d',
    enableHud: true,
    enableFight: true,
    enableLoot: true,
    enableCharacter: true,
    enablePixelTheater: true,
    theaterAutoPlay: false,
    enableCustomRegex: true,
    hudMaxDepth: 1,
    panelMaxDepth: 5,
    charMaxDepth: 8,
    customRegexMaxDepth: 15,
    showConsoleBtn: false
  };

  const THEMES = {
    hd2d: {
      name: 'HD-2D 翡翠金',
      palette: { bgTop: '#06150c', bgBot: '#0f291a', floor: '#0a1f13', grid: 'rgba(255,204,0,0.16)', accent: '#00ff66', gold: '#ffcc00', cyan: '#38f2ff', foe: '#ff2e55', txt: '#f4fce8' },
      vars: '--bg:#050d08;--panel:#08150d;--card:#0c1d13;--inset:#030805;--accent:#00ff66;--gold:#ffcc00;--gold-hi:#ffe97d;--cyan:#38f2ff;--violet:#c084fc;--crimson:#ff2e55;--txt:#f4fce8;--mid:#9ec4ac;--lo:#4d735b;',
      hostVars: '--dramatron-gold:#ffcc00;--dramatron-panel-alpha:rgba(8,21,13,0.72);--dramatron-txt:#e6f4ea;--dramatron-cyan:#38f2ff;--dramatron-cyan-dim:rgba(56,242,255,0.45);--dramatron-world-alpha:rgba(5,13,20,0.68);--mvu-bg:#050d08;--mvu-card:#0c1d13;--mvu-inset:#030805;--mvu-accent:#00ff66;--mvu-gold:#ffcc00;--mvu-gold-hi:#ffe97d;--mvu-panel-alpha:rgba(8,21,13,0.72);--mvu-txt:#e6f4ea;--mvu-mid:#9ec4ac;--mvu-crimson:#ff2e55;--mvu-border:rgba(0,255,102,0.35);--mvu-toast-bg:rgba(5,14,9,0.96);--mvu-cyan:#38f2ff;--mvu-cyan-dim:rgba(56,242,255,0.45);--mvu-world-alpha:rgba(5,13,20,0.68);'
    },
    cyber: {
      name: '暗夜霓虹',
      palette: { bgTop: '#050814', bgBot: '#111b3a', floor: '#091026', grid: 'rgba(56,242,255,0.18)', accent: '#38f2ff', gold: '#f472b6', cyan: '#60a5fa', foe: '#fb7185', txt: '#eef6ff' },
      vars: '--bg:#050814;--panel:#0a1024;--card:#0f1833;--inset:#03050c;--accent:#38f2ff;--gold:#f472b6;--gold-hi:#fbcfe8;--cyan:#60a5fa;--violet:#c084fc;--crimson:#fb7185;--txt:#eef6ff;--mid:#94a3b8;--lo:#475569;',
      hostVars: '--dramatron-gold:#f472b6;--dramatron-panel-alpha:rgba(10,16,36,0.78);--dramatron-txt:#eef6ff;--dramatron-cyan:#38f2ff;--dramatron-cyan-dim:rgba(56,242,255,0.45);--dramatron-world-alpha:rgba(8,14,32,0.75);--mvu-bg:#050814;--mvu-card:#0f1833;--mvu-inset:#03050c;--mvu-accent:#38f2ff;--mvu-gold:#f472b6;--mvu-gold-hi:#fbcfe8;--mvu-panel-alpha:rgba(10,16,36,0.78);--mvu-txt:#eef6ff;--mvu-mid:#94a3b8;--mvu-crimson:#fb7185;--mvu-border:rgba(56,242,255,0.35);--mvu-toast-bg:rgba(6,10,24,0.96);--mvu-cyan:#38f2ff;--mvu-cyan-dim:rgba(56,242,255,0.45);--mvu-world-alpha:rgba(8,14,32,0.75);'
    },
    parchment: {
      name: '羊皮纸暗金',
      palette: { bgTop: '#16110b', bgBot: '#292015', floor: '#1d160e', grid: 'rgba(234,179,8,0.18)', accent: '#d97706', gold: '#eab308', cyan: '#38bdf8', foe: '#ef4444', txt: '#f5efe6' },
      vars: '--bg:#14100b;--panel:#1c160f;--card:#241c13;--inset:#0d0a07;--accent:#d97706;--gold:#eab308;--gold-hi:#fef08a;--cyan:#38bdf8;--violet:#c084fc;--crimson:#ef4444;--txt:#f5efe6;--mid:#c2b29f;--lo:#786857;',
      hostVars: '--dramatron-gold:#eab308;--dramatron-panel-alpha:rgba(28,22,15,0.82);--dramatron-txt:#f5efe6;--dramatron-cyan:#d97706;--dramatron-cyan-dim:rgba(217,119,6,0.45);--dramatron-world-alpha:rgba(22,17,11,0.78);--mvu-bg:#14100b;--mvu-card:#241c13;--mvu-inset:#0d0a07;--mvu-accent:#d97706;--mvu-gold:#eab308;--mvu-gold-hi:#fef08a;--mvu-panel-alpha:rgba(28,22,15,0.82);--mvu-txt:#f5efe6;--mvu-mid:#c2b29f;--mvu-crimson:#ef4444;--mvu-border:rgba(217,119,6,0.38);--mvu-toast-bg:rgba(20,16,11,0.96);--mvu-cyan:#d97706;--mvu-cyan-dim:rgba(217,119,6,0.45);--mvu-world-alpha:rgba(22,17,11,0.78);'
    }
  };

  function loadJson(key, fallback) {
    try { const raw = hostWin.localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
    catch (_) { return fallback; }
  }
  function saveJson(key, obj) {
    try { hostWin.localStorage.setItem(key, JSON.stringify(obj)); } catch (_) {}
  }

  const PREFS = { ...DEFAULT_PREFS, ...loadJson(PREFS_KEY, {}) };
  let CUSTOM_RULES = Array.isArray(loadJson(CUSTOM_RULES_KEY, [])) ? loadJson(CUSTOM_RULES_KEY, []) : [];
  let lastConfigImportTs = 0;

  function reloadConfigFromStorage(importTs = 0) {
    if (importTs && importTs === lastConfigImportTs) return;
    if (importTs) lastConfigImportTs = importTs;
    const rawPrefs = loadJson(PREFS_KEY, {});
    const mergedPrefs = { ...DEFAULT_PREFS, ...(rawPrefs && typeof rawPrefs === 'object' && !Array.isArray(rawPrefs) ? rawPrefs : {}) };
    if (!THEMES[mergedPrefs.theme]) mergedPrefs.theme = DEFAULT_PREFS.theme;
    for (const k of Object.keys(DEFAULT_PREFS)) PREFS[k] = mergedPrefs[k];
    const rawRules = loadJson(CUSTOM_RULES_KEY, []);
    CUSTOM_RULES = Array.isArray(rawRules) ? rawRules : [];
    injectGlobalHideCSS();
    syncCardSkins(false);
    syncConsoleFabVisibility();
    clampFabPosition();
    if (consoleOpen) renderConsoleUI();
    invalidateRawBlockCache();
    bumpFloorVer(null, true);
    bumpTextVer(null);
    scheduleScanAll(20, true);
  }

  /* ==================== 2. 工具函数与核心引擎单源桥接 ==================== */
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const RE_TAG_BASELINE = /[（(]\s*底线\s*[）)]/;
  const RE_ROLE_LVL_KEY = /等级|位阶|境界|职阶/;
  const RE_LEVEL = /(?:(\d+)(\s*(?:级|阶|层|段|星))|((?:LV|LVL|Tier|Rank)\.?\s*)(\d+))/i;
  const STANDARD_ROOTS = new Set(['环境', '主角', '属性', '状态Buff', '战斗', '技能', '道具', '任务', '角色']);
  const CORE_VITAL_EXCLUDES = new Set([
    '生命值', '最大生命值', 'HP', '精力或法力', '最大精力或法力', '精力', '法力', 'MP', 'SP',
    '护甲等级AC', 'AC', '异常DC', '金钱', '经验值', '熟练加值'
  ]);

  function fnv1a(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36);
  }
  function el(tag, cls, text, kids) {
    const n = hostDoc.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = String(text);
    if (Array.isArray(kids)) kids.forEach(k => k && n.appendChild(k));
    return n;
  }
  function pct(cur, max) {
    const a = Number(cur) || 0, b = Number(max) || 0;
    return b <= 0 ? 0 : Math.max(0, Math.min(100, Math.round((a / b) * 100)));
  }
  function stripBrackets(s) {
    return String(s || '').replace(/\s*[\[【（(][^\]】）)]*[\]】）)]\s*/g, '').trim();
  }
  function findRoleLevelKey(p) {
    if (!isObj(p)) return null;
    if ('职业与等级' in p) return '职业与等级';
    if ('身份与等级' in p) return '身份与等级';
    for (const [k, v] of Object.entries(p)) {
      if (RE_ROLE_LVL_KEY.test(k) && typeof v === 'string' && RE_LEVEL.test(v)) return k;
    }
    return null;
  }
  function getCustomRoots(data) {
    if (!isObj(data)) return [];
    return Object.keys(data).filter(k => !STANDARD_ROOTS.has(k) && isObj(data[k]));
  }
  function inferFeatures(data) {
    const d = isObj(data) ? data : {};
    const p = isObj(d['主角']) ? d['主角'] : {};
    return {
      hasHp: typeof p['生命值'] === 'number' || typeof p['最大生命值'] === 'number',
      hasMp: typeof p['精力或法力'] === 'number' || typeof p['最大精力或法力'] === 'number',
      hasAc: '护甲等级AC' in p || 'AC' in p,
      hasDc: '异常DC' in p,
      hasExp: typeof p['经验值'] === 'number',
      hasGold: typeof p['金钱'] === 'number',
      hasAttrs: isObj(d['属性']) && Object.keys(d['属性']).length > 0,
      hasCombat: '战斗' in d,
      hasSkills: '技能' in d,
      hasBag: '道具' in d,
      hasBuffs: '状态Buff' in d,
      hasQuests: '任务' in d,
      hasRoles: '角色' in d,
      hasEquip: '当前武器' in p || '当前防具' in p,
      hasCustomRoots: getCustomRoots(d).length > 0
    };
  }
  function inferExtraMeters(p) {
    if (!isObj(p)) return [];
    const out = [];
    for (const [pk, pv] of Object.entries(p)) {
      if (CORE_VITAL_EXCLUDES.has(pk) || typeof pv !== 'number' || Number.isNaN(pv)) continue;
      const baseName = pk.replace(RE_TAG_BASELINE, '').trim();
      const pMax = p[`最大${pk}`] ?? p[`${pk}上限`] ?? p[`Max${pk}`] ?? p[`max${pk}`] ?? p[`max_${pk}`]
        ?? (baseName !== pk
          ? (p[`最大${baseName}`] ?? p[`${baseName}上限`] ?? p[`Max${baseName}`] ?? p[`max${baseName}`] ?? p[`max_${baseName}`])
          : undefined);
      if (typeof pMax === 'number' && !Number.isNaN(pMax) && pMax > 0) {
        out.push({ name: pk, displayName: baseName || pk, cur: pv, max: pMax, isBaseline: RE_TAG_BASELINE.test(pk) });
      }
    }
    return out;
  }
  function isRosterMatched(coreName, rosterNames) {
    const req = stripBrackets(coreName);
    if (!req || !Array.isArray(rosterNames) || rosterNames.length === 0) return false;
    for (const n of rosterNames) {
      if (n === coreName || n === req || stripBrackets(n) === req) return true;
    }
    if (req.length >= 2) {
      const fuzzy = rosterNames.filter(n => {
        const nc = stripBrackets(n);
        return nc.length >= 2 && (nc.includes(req) || req.includes(nc));
      });
      if (fuzzy.length === 1) return true;
    }
    return false;
  }

  function fallbackViewModel(data, turnDelta = null) {
    if (!isObj(data)) return null;
    const p = isObj(data['主角']) ? data['主角'] : {};
    const env = isObj(data['环境']) ? data['环境'] : {};
    const combat = isObj(data['战斗']) ? data['战斗'] : {};
    const roleKey = findRoleLevelKey(p);
    const lvlM = roleKey ? String(p[roleKey] || '').match(RE_LEVEL) : null;
    const lvl = lvlM ? Math.max(1, Number(lvlM[1] || lvlM[4])) : 1;
    const inWar = Object.keys(combat).length > 0;
    return {
      raw: data,
      inWar,
      atmosphere: { id: inWar ? 'war' : 'day', icon: inWar ? '⚔' : '☀', label: inWar ? 'COMBAT ALERT' : 'CLEAR' },
      lvl,
      pb: Number(p['熟练加值']) || 2,
      ac: Number(p['护甲等级AC'] ?? p['AC']) || 10,
      dc: Number(p['异常DC']) || 10,
      mods: { STR: 0, DEX: 0, CON: 0, INT: 0, WIS: 0, CHA: 0 },
      exp: Number(p['经验值']) || 0,
      nextExp: 300,
      expPct: 0,
      shield: null,
      hasDebuff: false,
      extraMeters: inferExtraMeters(p),
      alliesCount: 0,
      time: String(env['时间'] || ''),
      loc: String(env['地点'] || '未知区域'),
      locSummary: String(env['地点简记'] || env['场景简记'] || ''),
      objective: String(env['当前目标'] || ''),
      customRoots: getCustomRoots(data),
      features: inferFeatures(data),
      turnDelta: isObj(turnDelta) ? turnDelta : null
    };
  }

  const CoreBridge = {
    isConnected() { return Boolean(hostWin.__MVU_CORE__); },
    async getTurnDelta(floorId) {
      if (hostWin.__MVU_CORE__?.getTurnDelta) return await hostWin.__MVU_CORE__.getTurnDelta(floorId);
      if (hostWin.__MVU_CORE__?.getViewModel) {
        const vm = await hostWin.__MVU_CORE__.getViewModel(floorId);
        return isObj(vm?.turnDelta) ? vm.turnDelta : null;
      }
      try {
        if (typeof getVariables === 'function' && floorId >= 0) {
          const v = await getVariables({ type: 'message', message_id: floorId });
          return (v && isObj(v.__mvu_turn_delta)) ? v.__mvu_turn_delta : null;
        }
      } catch (_) {}
      return null;
    },
    async getViewModel(floorId) {
      if (hostWin.__MVU_CORE__?.getViewModel) return await hostWin.__MVU_CORE__.getViewModel(floorId);
      if (hostWin.__MVU_CORE__?.getStat) return fallbackViewModel(await hostWin.__MVU_CORE__.getStat(floorId));
      try {
        if (typeof getVariables === 'function') {
          const v = await getVariables(floorId >= 0 ? { type: 'message', message_id: floorId } : { type: 'message' });
          if (v && isObj(v.stat_data)) return fallbackViewModel(v.stat_data, v.__mvu_turn_delta);
        }
      } catch (_) {}
      return null;
    },
    getRosterNames() {
      return hostWin.__MVU_CORE__?.getRosterNames ? hostWin.__MVU_CORE__.getRosterNames() : [];
    },
    async saveChar(rawText, options = {}) {
      if (hostWin.__MVU_CORE__?.saveChar) return await hostWin.__MVU_CORE__.saveChar(rawText, options);
      return { name: '角色', synced: false };
    }
  };

  /* ==================== 3. 标准化面板解析器 ==================== */
  const stripMdKeyPrefix = (s) => String(s || '')
    .replace(/^(?:[-*+]\s+|[•▪▸▶]\s*)+/, '')
    .replace(/^(\*\*|__|[*_`])\s*([^:*：`|\n]{1,12}?)\s*\1\s*([:：])/, '$2$3')
    .replace(/^(\*\*|__|[*_`])\s*([^:*：`|\n]{1,12}?)\s*([:：])\s*\1/, '$2$3')
    .replace(/^([^\s:*：`|\n]{1,12})\s+([:：])/, '$1$2')
    .trim();
  const stripWrapBold = (s) => String(s || '').trim().replace(/^(\*\*|__|`)([\s\S]+?)\1$/, '$2').trim();
  const parseSegs = (line) => {
    const src = String(line || '');
    const out = [];
    let buf = '', depth = 0;
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (ch === '(' || ch === '（' || ch === '[' || ch === '【') { depth++; buf += ch; }
      else if (ch === ')' || ch === '）' || ch === ']' || ch === '】') { depth = Math.max(0, depth - 1); buf += ch; }
      else if ((ch === '|' || ch === '｜') && depth === 0) {
        const seg = stripMdKeyPrefix(buf.trim());
        if (seg) out.push(seg);
        buf = '';
      } else { buf += ch; }
    }
    const tail = stripMdKeyPrefix(buf.trim());
    if (tail) out.push(tail);
    return out;
  };
  const RE_ACTION_LINE = /^(?:我方动作|我方行动|己方动作|己方行动|友方动作|友方行动|队友动作|队友行动|主角动作|主角行动|敌方反击|敌方动作|敌方行动)[:：]/;
  const RE_STATUS_LINE = /^(?:我方状态|己方状态|友方状态|队友状态|主角状态|敌方状态)[:：]/;

  function parseFightData(raw) {
    const lines = String(raw || '').replace(/\r\n/g, '\n').split('\n').map(s => stripMdKeyPrefix(s.trim())).filter(Boolean);
    const out = {
      isCheck: false, isSettlement: false, round: '', init: '', topic: '',
      actions: [], statuses: [], checks: [], changes: [], rules: [],
      baseline: '', settlement: '', formula: '', result: '', effect: '', rawLines: lines
    };
    let curCheck = null;
    const ensureCheck = (startNew = false) => {
      if (!curCheck || startNew) {
        curCheck = { topic: '', formula: '', result: '', effect: '' };
        out.checks.push(curCheck);
      }
      return curCheck;
    };
    for (const line of lines) {
      if (/^类型[:：]/.test(line)) {
        let lineIsCheck = false, lineIsSettlement = false, lineTopic = '';
        for (const sg of parseSegs(line)) {
          let m;
          if ((m = sg.match(/^类型[:：]\s*(.+)$/))) {
            const tVal = stripWrapBold(m[1]);
            if (/结算/.test(tVal)) { out.isSettlement = true; lineIsSettlement = true; }
            else if (/检定|探索|事件|非战/.test(tVal)) { out.isCheck = true; lineIsCheck = true; }
          }
          else if ((m = sg.match(/^回合[:：]\s*(.+)$/))) out.round = stripWrapBold(m[1]);
          else if ((m = sg.match(/^先攻[:：]\s*(.+)$/))) out.init = stripWrapBold(m[1]);
          else if ((m = sg.match(/^项目[:：]\s*(.+)$/))) { lineTopic = stripWrapBold(m[1]); if (!out.topic) out.topic = lineTopic; }
        }
        if ((lineIsCheck || (lineTopic && !lineIsSettlement && !out.isSettlement))) {
          const ck = ensureCheck(Boolean(curCheck && (curCheck.formula || curCheck.result || curCheck.effect || curCheck.topic)));
          if (lineTopic) ck.topic = lineTopic;
        }
      } else if (/^项目[:：]/.test(line)) {
        const t = stripWrapBold(line.replace(/^项目[:：]\s*/, ''));
        if (!out.topic) out.topic = t;
        if (!out.isSettlement) {
          out.isCheck = true;
          const ck = ensureCheck(Boolean(curCheck && (curCheck.formula || curCheck.result || curCheck.effect || curCheck.topic)));
          ck.topic = t;
        }
      } else if (/^变动[:：]/.test(line)) {
        const val = stripWrapBold(line.replace(/^变动[:：]\s*/, ''));
        if (val) out.changes.push(val);
        if (!out.isCheck && out.actions.length === 0 && !out.round) out.isSettlement = true;
      } else if (/^规则[:：]/.test(line)) {
        const val = stripWrapBold(line.replace(/^规则[:：]\s*/, ''));
        if (val) out.rules.push(val);
      } else if (/^基线[:：]/.test(line)) {
        const val = stripWrapBold(line.replace(/^基线[:：]\s*/, ''));
        if (val) out.baseline = out.baseline ? `${out.baseline}；${val}` : val;
      } else if (/^结算[:：]/.test(line)) {
        const val = stripWrapBold(line.replace(/^结算[:：]\s*/, ''));
        if (val) out.settlement = out.settlement ? `${out.settlement} | ${val}` : val;
      } else if (RE_ACTION_LINE.test(line)) {
        const isFoe = /^敌方/.test(line);
        const isAlly = /^(?:友方|队友)/.test(line);
        const act = { side: isFoe ? 'foe' : 'ally', isCompanion: isAlly, move: '', roll: '', result: '', dmg: '' };
        for (const sg of parseSegs(line)) {
          let m;
          if ((m = sg.match(/^(?:我方动作|我方行动|己方动作|己方行动|友方动作|友方行动|队友动作|队友行动|主角动作|主角行动|敌方反击|敌方动作|敌方行动)[:：]\s*(.+)$/))) act.move = stripWrapBold(m[1]);
          else if ((m = sg.match(/^检定[:：]\s*(.+)$/))) act.roll = stripWrapBold(m[1]);
          else if ((m = sg.match(/^结果[:：]\s*(.+)$/))) act.result = stripWrapBold(m[1]);
          else if ((m = sg.match(/^伤害[:：]\s*(.+)$/))) act.dmg = stripWrapBold(m[1]);
        }
        if (act.move || act.roll || act.result || act.dmg) out.actions.push(act);
      } else if (RE_STATUS_LINE.test(line)) {
        const side = /^敌方/.test(line) ? 'foe' : 'ally';
        const body = line.replace(RE_STATUS_LINE, '').trim();
        const segs = parseSegs(body);
        // R-5: 护盾/载具/精力等附属条不拆分为独立参战单位，杜绝凭空画出重盾队友
        const RE_RESOURCE_SEG = /^(?:(?:剩余|当前)?(?:能量护盾|护盾|载具|屏障|精力或法力|精力|法力|理智|耐力)|MP|SP|AC|DC)(?:[:：\s\d\/（(\[]|$)/i;
        const RE_INLINE_RESOURCE = /(?:剩余|当前)?(?:能量护盾|护盾|载具|屏障|精力或法力|精力|法力|理智|耐力|MP|SP|AC|DC)\s*[:：]?\s*-?\d+(?:\s*\/\s*\d+)?/gi;
        const isUnitSeg = (s) => {
          const c = s.replace(/\*\*|__|`/g, '').trim();
          if (!c || RE_RESOURCE_SEG.test(c)) return false;
          return /HP[:：]?\s*-?\d+\s*\/\s*\d+/i.test(c) || /[^\s|｜\[\]]+\s*\[[^\]]+\]/.test(c);
        };
        const grouped = [];
        for (const sg of segs) {
          if (grouped.length > 0 && !isUnitSeg(sg)) grouped[grouped.length - 1] += ` | ${sg}`;
          else grouped.push(sg);
        }
        const chunks = (grouped.length > 1 && grouped.every(isUnitSeg)) ? grouped : [body];
        for (const chunk of chunks) {
          const cleanChunk = chunk.replace(/\*\*|__|`/g, '').trim();
          const hpM = cleanChunk.match(/HP[:：]?\s*(-?\d+)\s*\/\s*(\d+)/i);
          const tagM = cleanChunk.match(/\[([^\]]+)\]/);
          const nameParts = cleanChunk
            .replace(/HP[:：]?\s*-?\d+\s*\/\s*\d+/i, '')
            .replace(/\[[^\]]+\]/g, '')
            .split(/[|｜]+/)
            .map(s => s.replace(/\s+/g, ' ').trim())
            .filter(Boolean);
          const name = nameParts.join(' · ') || (side === 'foe' ? '敌方' : '主角');
          const rawActorName = nameParts.find(pt => !RE_RESOURCE_SEG.test(pt)) || nameParts[0] || '';
          const actorName = rawActorName.replace(RE_INLINE_RESOURCE, '').replace(/\s+/g, ' ').trim() || (side === 'foe' ? '敌方' : '主角');
          out.statuses.push({ side, name, actorName, hp: hpM ? Number(hpM[1]) : null, maxHp: hpM ? Number(hpM[2]) : null, tag: tagM ? tagM[1].trim() : '' });
        }
      } else if (/^公式[:：]/.test(line)) {
        out.isCheck = true;
        const ck = ensureCheck(Boolean(curCheck && (curCheck.formula || curCheck.result)));
        for (const sg of parseSegs(line)) {
          let m;
          if ((m = sg.match(/^公式[:：]\s*(.+)$/))) { ck.formula = stripWrapBold(m[1]); out.formula = ck.formula; }
          else if ((m = sg.match(/^结果[:：]\s*(.+)$/))) { ck.result = stripWrapBold(m[1]); out.result = ck.result; }
          else if ((m = sg.match(/^项目[:：]\s*(.+)$/))) { ck.topic = stripWrapBold(m[1]); if (!out.topic) out.topic = ck.topic; }
        }
      } else if (/^效果[:：]/.test(line)) {
        const eff = stripWrapBold(line.replace(/^效果[:：]\s*/, ''));
        out.effect = eff;
        if (out.isCheck || curCheck) {
          const ck = ensureCheck(false);
          ck.effect = ck.effect ? `${ck.effect}；${eff}` : eff;
        }
      }
    }
    out.checks = out.checks.filter(c => c.formula || c.result || c.effect);
    return out;
  }

  function parseCharData(raw) {
    const lines = String(raw || '').replace(/\r\n/g, '\n').split('\n').map(s => stripMdKeyPrefix(s.trim())).filter(Boolean);
    const out = { target: '未知角色', coreName: '未知角色', camp: '中立', role: '', panel: '', keywords: [], details: [] };
    for (const line of lines) {
      let m;
      if ((m = line.match(/^目标[:：]\s*(.+)$/))) {
        out.target = m[1].replace(/\*\*|__|`/g, '').trim();
        const brackets = [...out.target.matchAll(/[\[【（(]([^\]】）)]+)[\]】）)]/g)]
          .map(x => x[1].trim())
          .filter(Boolean);
        const stripped = stripBrackets(out.target);
        if (stripped) {
          out.coreName = stripped;
        } else {
          const nonCamp = brackets.filter(t => !/^(?:友方|敌方|敌对|中立|阵营|NPC|平民)$/i.test(t));
          out.coreName = nonCamp[0] || out.target.replace(/[\[【（(\]】）)]/g, '').trim() || out.target;
        }
        const campTag = brackets.find(t => /友方|敌方|敌对|中立|首领|反派|BOSS/i.test(t))
          || (brackets.length > 0 ? brackets[brackets.length - 1] : '');
        if (campTag) out.camp = campTag;
      } else if ((m = line.match(/^职业[:：]\s*(.+)$/))) out.role = stripWrapBold(m[1]);
      else if ((m = line.match(/^面板[:：]\s*(.+)$/))) out.panel = stripWrapBold(m[1]);
      else if ((m = line.match(/^触发词[:：]\s*(.+)$/))) out.keywords = m[1].replace(/\*\*|__|`/g, '').split(/[,，、\/|;；]+/).map(s => s.trim()).filter(Boolean);
      else if ((m = line.match(/^([^:：]{2,8})[:：]\s*(.+)$/))) out.details.push({ k: m[1].trim(), v: stripWrapBold(m[2]) });
      else out.details.push({ k: '档案', v: line });
    }
    return out;
  }

/* ===== MODULE: 02-shared-styles-and-shadow-host.js ===== */
  /* ==================== 4. 共享样式表 (adoptedStyleSheets 零冗余) ==================== */
  function getSharedCardCSS(themeKey = PREFS.theme) {
    const themeVars = (THEMES[themeKey] || THEMES.hd2d).vars;
    return `
      :host { all: initial; display: block; margin: 6px 0; ${themeVars}
        font-family: "JetBrains Mono", "PingFang SC", "Microsoft YaHei", monospace;
        font-variant-numeric: tabular-nums; color: var(--txt); font-size: 12px; line-height: 1.42;
      }
      *, *::before, *::after { box-sizing: border-box; }
      .hud-stack { display: flex; flex-direction: column; gap: 6px; }
      .frame { padding: 1.5px; border-radius: 3px; background: linear-gradient(135deg, var(--accent) 0%, var(--gold) 52%, var(--inset) 100%); box-shadow: 0 2px 12px rgba(0,0,0,0.45); }
      .frame.atmo-dusk { background: linear-gradient(135deg, #f59e0b 0%, var(--gold) 52%, #3b1d06 100%); }
      .frame.atmo-night { background: linear-gradient(135deg, var(--cyan) 0%, #6366f1 55%, #070b1a 100%); }
      .frame.war, .frame.atmo-war { background: linear-gradient(135deg, var(--crimson) 0%, var(--gold) 52%, #3a0812 100%); }
      .frame.lvup { background: linear-gradient(135deg, var(--violet) 0%, var(--gold) 52%, #2e1065 100%); }
      .shell { background: var(--bg); border-radius: 2px; overflow: hidden; }
      .head { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 6px 10px; background: var(--panel); border-bottom: 1px dashed rgba(255,204,0,0.28); flex-wrap: wrap; }
      .title { font-size: 11.5px; font-weight: 800; color: var(--gold-hi); display: inline-flex; align-items: center; gap: 6px; }
      .gem { width: 6px; height: 6px; background: var(--accent); transform: rotate(45deg); flex-shrink: 0; }
      .frame.atmo-dusk .gem { background: #f59e0b; }
      .frame.atmo-night .gem { background: var(--cyan); }
      .frame.war .gem, .frame.atmo-war .gem { background: var(--crimson); }
      .frame.lvup .gem { background: var(--violet); }
      .body { padding: 8px 10px; display: flex; flex-direction: column; gap: 6px; }
      .pills { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
      .pill { display: inline-flex; align-items: center; padding: 1px 6px; background: var(--inset); border: 1px solid rgba(255,255,255,0.14); font-size: 10px; font-weight: 700; color: var(--mid); white-space: nowrap; }
      .pill.g { border-color: var(--accent); color: var(--accent); }
      .pill.r { border-color: var(--crimson); color: #ff859d; }
      .pill.y { border-color: var(--gold); color: var(--gold-hi); }
      .pill.c { border-color: var(--cyan); color: var(--cyan); }
      .pill.v { border-color: var(--violet); color: var(--violet); }
      .row { padding: 5px 8px; background: var(--card); border-left: 3px solid var(--accent); display: flex; flex-direction: column; gap: 2px; }
      .row.foe { border-left-color: var(--crimson); }
      .row.gold { border-left-color: var(--gold); }
      .row.muted { border-left-color: var(--lo); opacity: 0.85; }
      .row-top { display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap; font-weight: 700; }
      .sub { font-size: 10.5px; color: var(--mid); word-break: break-word; }
      .track { height: 6px; background: var(--inset); border: 1px solid rgba(255,204,0,0.22); overflow: hidden; margin-top: 2px; }
      .fill { height: 100%; background: var(--accent); transition: width 0.2s ease; }
      .fill.mid { background: var(--gold); }
      .fill.low, .fill.foe { background: var(--crimson); }
      .fill.mp { background: var(--cyan); }
      .btn { appearance: none; display: inline-flex; align-items: center; justify-content: center; min-height: 32px; background: var(--inset); border: 1px solid var(--gold); color: var(--gold-hi); font-family: inherit; font-size: 11px; font-weight: 800; padding: 5px 10px; cursor: pointer; touch-action: manipulation; }
      .btn.ok { border-color: var(--accent); color: var(--accent); }
      .btn:disabled { opacity: 0.55; cursor: default; }
      .folded { display: flex; align-items: center; justify-content: space-between; min-height: 36px; padding: 6px 10px; background: var(--panel); border: 1px dashed rgba(255,204,0,0.28); color: var(--mid); font-size: 11px; cursor: pointer; touch-action: manipulation; }
      .cmd-rail { display: flex; flex-wrap: wrap; background: var(--inset); border-top: 1px solid rgba(255,255,255,0.08); }
      .cmd-btn { flex: 1 1 64px; appearance: none; border: none; border-right: 1px solid rgba(255,255,255,0.06); border-bottom: 1px solid rgba(255,255,255,0.06); background: transparent; color: var(--mid); font-family: inherit; font-size: 11px; font-weight: 700; min-height: 36px; padding: 0 4px; cursor: pointer; touch-action: manipulation; }
      .cmd-btn.active { background: var(--gold); color: #050d08; font-weight: 800; }
      .pixel-stage-slot { position: relative; height: 96px; background: var(--inset); border: 1px solid rgba(255,204,0,0.26); overflow: hidden; cursor: pointer; user-select: none; touch-action: manipulation; }
      .pixel-stage-canvas { width: 100%; height: 100%; display: block; image-rendering: pixelated; }
      .pixel-stage-badge { position: absolute; right: 5px; bottom: 4px; padding: 1px 5px; background: rgba(3,8,5,0.78); border: 1px solid rgba(255,204,0,0.35); color: var(--gold-hi); font-size: 9px; font-weight: 700; pointer-events: none; }
    `;
  }

  const themeSheetCache = new Map();
  const baseSheetSet = new WeakSet();
  const managedSkinSheetSet = new WeakSet();
  const skinSheetCache = new Map();
  const CARD_SKIN_REGISTRY = new Map();
  const SHADOW_MOUNT_LISTENERS = new Set();
  let canAdoptSheets = null;

  function getSharedStyleSheet(themeKey = PREFS.theme) {
    const key = THEMES[themeKey] ? themeKey : 'hd2d';
    if (canAdoptSheets === false) return null;
    if (themeSheetCache.has(key)) return themeSheetCache.get(key);
    try {
      const SheetCtor = hostWin.CSSStyleSheet || CSSStyleSheet;
      if (typeof SheetCtor !== 'function') { canAdoptSheets = false; return null; }
      const sheet = new SheetCtor();
      if (typeof sheet.replaceSync !== 'function') { canAdoptSheets = false; return null; }
      sheet.replaceSync(getSharedCardCSS(key));
      canAdoptSheets = true;
      baseSheetSet.add(sheet);
      themeSheetCache.set(key, sheet);
      return sheet;
    } catch (_) {
      canAdoptSheets = false;
      return null;
    }
  }

  function getSortedActiveCardSkins() {
    const list = [];
    for (const skin of CARD_SKIN_REGISTRY.values()) {
      let enabled = true;
      if (typeof skin.isEnabled === 'function') {
        try { enabled = Boolean(skin.isEnabled()); } catch (_) { enabled = false; }
      }
      if (enabled) list.push(skin);
    }
    list.sort((a, b) => (a.order ?? 50) - (b.order ?? 50) || String(a.id).localeCompare(String(b.id)));
    return list;
  }

  function resolveSkinSheetAndCss(skin) {
    let sheet = null;
    let css = '';
    if (typeof skin.getSheet === 'function' && canAdoptSheets !== false) {
      try { sheet = skin.getSheet() || null; } catch (_) { sheet = null; }
    }
    if (typeof skin.getCss === 'function') {
      try { css = String(skin.getCss() || ''); } catch (_) { css = ''; }
    }
    if (!sheet && css && canAdoptSheets !== false) {
      const sig = fnv1a(css);
      const cached = skinSheetCache.get(skin.id);
      if (cached && cached.sig === sig && cached.sheet) {
        sheet = cached.sheet;
      } else {
        try {
          const SheetCtor = hostWin.CSSStyleSheet || CSSStyleSheet;
          if (typeof SheetCtor === 'function') {
            const s = (cached && cached.sheet) ? cached.sheet : new SheetCtor();
            if (typeof s.replaceSync === 'function') {
              s.replaceSync(css);
              sheet = s;
              skinSheetCache.set(skin.id, { sig, sheet: s });
            }
          }
        } catch (_) {
          sheet = null;
        }
      }
    }
    if (sheet) managedSkinSheetSet.add(sheet);
    return { id: skin.id, sheet, css };
  }

  function getActiveExternalCardSkinInfo() {
    const active = getSortedActiveCardSkins();
    if (active.length > 0) {
      const top = active[active.length - 1];
      return {
        id: top.id,
        label: top.label || top.id,
        onOpenSettings: typeof top.onOpenSettings === 'function' ? top.onOpenSettings : null
      };
    }
    try {
      const mono = hostWin.__MVU_MONO_THEATER__;
      if (mono && typeof mono.getPrefs === 'function' && mono.getPrefs()?.enableCardSkin) {
        return {
          id: 'mono_theater',
          label: '黑白木刻像素剧场 · 全卡融合皮肤',
          onOpenSettings: typeof mono.openStudio === 'function' ? () => mono.openStudio() : null
        };
      }
    } catch (_) {}
    return null;
  }

  // 非破坏式同步样式：保留第三方未注册样式表，并按注册顺序无闪烁同步官方皮肤层
  function applyStylesToShadow(shadow, themeKey = PREFS.theme, isFreshMount = false) {
    if (!shadow) return false;
    const baseSheet = getSharedStyleSheet(themeKey);
    const activeSkins = getSortedActiveCardSkins();
    const resolvedSkins = activeSkins.map(resolveSkinSheetAndCss);

    if (baseSheet && 'adoptedStyleSheets' in shadow) {
      try {
        const curSheets = Array.isArray(shadow.adoptedStyleSheets)
          ? shadow.adoptedStyleSheets
          : [...shadow.adoptedStyleSheets];
        const otherExternal = curSheets.filter(s => s && !baseSheetSet.has(s) && !managedSkinSheetSet.has(s));
        const skinSheets = resolvedSkins.map(r => r.sheet).filter(Boolean);
        const nextSheets = [baseSheet, ...otherExternal, ...skinSheets];
        const sameLen = curSheets.length === nextSheets.length;
        const sameAll = sameLen && curSheets.every((s, idx) => s === nextSheets[idx]);
        if (!sameAll) shadow.adoptedStyleSheets = nextSheets;

        // 清理可能残留的降级 <style>
        if (!isFreshMount) {
          shadow.querySelectorAll('style[data-mvu-base-style], style[data-mvu-skin-id]').forEach(n => n.remove());
        }
        // 若存在仅提供 css 且无法构造 CSSStyleSheet 的特殊皮肤，补插降级 <style>
        for (const r of resolvedSkins) {
          if (!r.sheet && r.css) {
            let st = shadow.querySelector(`style[data-mvu-skin-id="${r.id}"]`);
            if (!st) {
              st = el('style', null, r.css);
              st.setAttribute('data-mvu-skin-id', r.id);
              shadow.appendChild(st);
            } else if (st.textContent !== r.css) {
              st.textContent = r.css;
            }
          }
        }
        return true;
      } catch (_) {
        canAdoptSheets = false;
      }
    }

    // 降级 <style> 通道（兼容不支持 adoptedStyleSheets 的旧 WebView）
    const baseCss = getSharedCardCSS(themeKey);
    let baseSt = shadow.querySelector('style[data-mvu-base-style="1"]');
    if (!baseSt) {
      baseSt = el('style', null, baseCss);
      baseSt.setAttribute('data-mvu-base-style', '1');
      shadow.insertBefore(baseSt, shadow.firstChild);
    } else if (baseSt.textContent !== baseCss) {
      baseSt.textContent = baseCss;
    }

    const activeSkinIds = new Set();
    for (const r of resolvedSkins) {
      if (!r.css) continue;
      activeSkinIds.add(r.id);
      let st = shadow.querySelector(`style[data-mvu-skin-id="${r.id}"]`);
      if (!st) {
        st = el('style', null, r.css);
        st.setAttribute('data-mvu-skin-id', r.id);
        shadow.appendChild(st);
      } else if (st.textContent !== r.css) {
        st.textContent = r.css;
      }
    }
    shadow.querySelectorAll('style[data-mvu-skin-id]').forEach(st => {
      if (!activeSkinIds.has(st.getAttribute('data-mvu-skin-id'))) st.remove();
    });
    return false;
  }

  function syncCardSkins(refreshConsole = false) {
    const hosts = hostDoc.querySelectorAll('#chat .mvu-re-host');
    for (const h of hosts) {
      if (!h.shadowRoot) continue;
      if (h.shadowRoot.childNodes.length === 0) continue;
      applyStylesToShadow(h.shadowRoot, PREFS.theme, false);
    }
    if (refreshConsole && consoleOpen) renderConsoleUI();
  }

  function registerCardSkin(id, spec) {
    const sid = String(id || '').trim();
    if (!sid || !isObj(spec)) return () => {};
    const entry = {
      id: sid,
      label: String(spec.label || sid),
      order: Number.isFinite(Number(spec.order)) ? Number(spec.order) : 50,
      isEnabled: typeof spec.isEnabled === 'function' ? spec.isEnabled : null,
      getSheet: typeof spec.getSheet === 'function' ? spec.getSheet : null,
      getCss: typeof spec.getCss === 'function' ? spec.getCss : null,
      onOpenSettings: typeof spec.onOpenSettings === 'function' ? spec.onOpenSettings : null
    };
    CARD_SKIN_REGISTRY.set(sid, entry);
    syncCardSkins(true);
    return () => {
      if (CARD_SKIN_REGISTRY.get(sid) === entry) {
        CARD_SKIN_REGISTRY.delete(sid);
        skinSheetCache.delete(sid);
        syncCardSkins(true);
      }
    };
  }

  function onShadowMounted(cb) {
    if (typeof cb !== 'function') return () => {};
    SHADOW_MOUNT_LISTENERS.add(cb);
    return () => SHADOW_MOUNT_LISTENERS.delete(cb);
  }

  function destroyStagesIn(root) {
    if (!root || typeof root.querySelectorAll !== 'function') return;
    const stages = root.querySelectorAll('.pixel-stage-slot');
    for (const stEl of stages) {
      const customCtrl = customStageByEl.get(stEl);
      if (customCtrl) {
        try { customCtrl.destroy(); } catch (_) {}
      }
    }
    const canvases = root.querySelectorAll('canvas.pixel-stage-canvas');
    for (const cv of canvases) {
      const ctrl = stageByCanvas.get(cv);
      if (ctrl) {
        try { ctrl.destroy(); } catch (_) {}
        stageByCanvas.delete(cv);
      }
    }
  }

  function clearShadowSafe(shadow) {
    if (!shadow) return;
    destroyStagesIn(shadow);
    shadow.replaceChildren();
  }

  function sweepDetachedStages() {
    for (const ctrl of [...activeStageControllers]) {
      if (!ctrl.canvas || !ctrl.canvas.isConnected) {
        try { ctrl.destroy(); } catch (_) {}
      }
    }
    for (const customCtrl of [...activeCustomStages]) {
      if (!customCtrl.stage || !customCtrl.stage.isConnected) {
        try { customCtrl.destroy(); } catch (_) {}
      }
    }
  }

  function activateStagesIn(root) {
    if (!root || typeof root.querySelectorAll !== 'function') return;
    for (const cv of root.querySelectorAll('canvas.pixel-stage-canvas')) {
      const ctrl = stageByCanvas.get(cv);
      if (ctrl && typeof ctrl.onMounted === 'function') {
        try { ctrl.onMounted(); } catch (_) {}
      }
    }
  }

  function mountShadowContent(shadow, ...nodes) {
    destroyStagesIn(shadow);
    // 兼容未升级至 registerCardSkin 的旧版内联 <style> 皮肤，在降级通道下防止被 replaceChildren 误删
    const legacyExternalStyles = [];
    for (const st of shadow.querySelectorAll('style')) {
      if (!st.hasAttribute('data-mvu-base-style') && !st.hasAttribute('data-mvu-skin-id')) {
        legacyExternalStyles.push(st);
      }
    }
    shadow.replaceChildren(...nodes.filter(Boolean), ...legacyExternalStyles);
    applyStylesToShadow(shadow, PREFS.theme, true);
    activateStagesIn(shadow);
    if (SHADOW_MOUNT_LISTENERS.size > 0) {
      const meta = { host: shadow.host || null, ruleId: shadow.host?.dataset?.ruleId || '' };
      for (const cb of [...SHADOW_MOUNT_LISTENERS]) {
        try { cb(shadow, meta); } catch (_) {}
      }
    }
  }

/* ===== MODULE: 03-theater-scene-and-sprites.js ===== */
  /* ==================== 5. 文本驱动可组合 HD-2D 立体像素剧场架构 ==================== */
  // 判别式意图提取（零穷举，支持任意题材动作文本动态组合）
  function classifyMoveIntent(text) {
    const s = String(text || '');
    if (/治|愈|疗|恢复|回复|回血|回蓝|回春|复苏|药水|药剂|草药|丹药|止血|绷带|急救|包扎|休整|补血|补蓝/.test(s)) return 'heal';
    if (/防御|防守|防备|守备|坚守|守护|护盾|护体|护身|保护|庇护|盾|格挡|抵挡|挡|招架|铁壁|冰壁|光壁|壁垒|屏障/.test(s)) return 'shield';
    if (/法|术|火|冰|雷|毒|光|暗|精神|异变|召唤|控制|咒|魔|灵|阵|气|波|爆|灼|电/.test(s)) return 'cast';
    if (/刺|枪|箭|射|狙|穿|突|弹幕|弩|镖/.test(s)) return 'pierce';
    if (/斩|砍|劈|剑|刀|挥|扫|刃|割/.test(s)) return 'slash';
    if (/潜|隐|撬|偷|藏|匿|开锁|撬锁/.test(s)) return 'stealth';
    if (/察|侦|看|查|寻|听|感|看破|识破|破译|破解|识|找/.test(s)) return 'observe';
    if (/说|劝|魅|骗|交|谈|威|唬/.test(s)) return 'social';
    return 'strike';
  }

  function classifyOutcome(text, rollStr = '') {
    const s = `${text || ''} ${rollStr || ''}`;
    if (/大成功|暴击|CRIT|自然20|d20\(20\)/i.test(s)) return 'crit';
    if (/大失败|FUMBLE|自然1|d20\(1\)/i.test(s)) return 'fumble';
    if (/失败|未通过|闪避|未命中|未破防|格挡|MISS|FAIL/i.test(s)) return 'miss';
    return 'hit';
  }

  function inferPropStyle(text) {
    const s = String(text || '');
    if (/森林|树|林|草|荒野|沼泽|花|山谷|丛林|原野/.test(s)) return 'forest';
    if (/遗迹|神殿|祭坛|废墟|古|庙|教堂|墓|符文|法阵/.test(s)) return 'ruin';
    if (/(?:Site|Area|Sector|Zone|Lab|Wing|Facility)[-\s]?\w+|地铁|地下|隧道|霓虹|赛博|街道|都市|城区|街区|车站|站台|站点|翼区|收容|实验|设施|机房|机甲|科技|枪|下水道/i.test(s)) return 'metro';
    if (/城堡|王宫|皇宫|要塞|城墙|高塔|塔|酒馆|书店|屋|室|殿/.test(s)) return 'castle';
    return 'pillars';
  }

  // 判别式角色原型提取（供外部 SpritePack 按题材自动换装，内置零冗余回退）
  function inferActorArchetype(text) {
    const s = String(text || '');
    if (/机甲|义体|装甲车|无人机|机械|机器|机兵|构造体|泰坦|赛博|傀儡|伺服|自动机|炮台/.test(s)) return 'mech';
    if (/首领|BOSS|魔王|领主|古龙|巨兽|统帅|霸主|灾难/i.test(s)) return 'boss';
    if (/法|术|咒|魔|灵|巫|牧|祭司|圣光|元素|炼金|符文|道士|修真/.test(s)) return 'mage';
    if (/弓|箭|枪|狙|弩|射|游侠|刺客|暗杀|斥候|猎人|火器/.test(s)) return 'ranger';
    if (/盾|重甲|骑士|圣骑|卫士|护卫|堡垒|铁壁|守护/.test(s)) return 'tank';
    if (/兽|狼|虎|熊|虫|蛛|蛇|畸变|异形|魔物|史莱姆|丧尸|亡灵|骷髅|触手|血肉|异常体/.test(s)) return 'beast';
    return 'default';
  }

  function hashToInt(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  function detectAtmoFromTimeText(timeStr) {
    const t = String(timeStr || '');
    if (!t) return '';
    const hm = t.match(/(\d{1,2})\s*[:：]\s*\d{2}/);
    const hour = hm ? Number(hm[1]) : -1;
    if (/夜|凌晨|午夜|深夜|子时|亥时|丑时/.test(t) || (hour >= 20 || (hour >= 0 && hour < 5))) return 'night';
    if (/黄昏|傍晚|夕阳|日落|暮|酉时/.test(t) || (hour >= 17 && hour < 20)) return 'dusk';
    return 'day';
  }

  function detectFloorEnvSync(floorId, mesEl = null) {
    let atmo = '';
    let loc = '';
    let heroRole = '';
    let hasStat = false;
    try {
      const ctx = hostWin.SillyTavern?.getContext?.() || (typeof SillyTavern !== 'undefined' ? SillyTavern.getContext?.() : null);
      const msg = (typeof floorId === 'number' && floorId >= 0) ? ctx?.chat?.[floorId] : null;
      if (msg && Array.isArray(msg.variables)) {
        const sw = typeof msg.swipe_id === 'number' ? msg.swipe_id : 0;
        const st = msg.variables[sw]?.stat_data;
        if (isObj(st)) hasStat = true;
        if (isObj(st?.['环境'])) {
          if (st['环境']['时间']) atmo = detectAtmoFromTimeText(st['环境']['时间']) || '';
          const rawLoc = String(st['环境']['地点'] || '').trim();
          if (rawLoc && rawLoc !== '无' && rawLoc !== '未知' && rawLoc !== '未知区域') loc = rawLoc;
        }
        if (isObj(st?.['主角'])) {
          const rk = findRoleLevelKey(st['主角']);
          heroRole = `${rk ? String(st['主角'][rk] || '') : ''} ${String(st['主角']['姓名'] || st['主角']['名称'] || '')}`.trim();
        }
      }
    } catch (_) {}
    if (!atmo || !loc) {
      try {
        const tBar = mesEl?.querySelector?.('.dramatron-time-bar, .custom-dramatron-time-bar');
        const txt = String(tBar?.textContent || '').replace(/^\s*⏱\s*/, '').trim();
        if (txt) {
          const segs = txt.split(/[|｜]/).map(s => s.trim());
          if (!atmo) atmo = detectAtmoFromTimeText(segs[0] || txt) || '';
          if (!loc && segs[1] && segs[1] !== '地点' && segs[1] !== '无' && segs[1] !== '未知') loc = segs[1];
        }
      } catch (_) {}
    }
    return { atmo: atmo || 'day', loc, heroRole, hasStat };
  }

  function detectFloorHasDeltaSync(floorId) {
    if (typeof floorId !== 'number' || floorId <= 0) return false;
    try {
      const ctx = hostWin.SillyTavern?.getContext?.() || (typeof SillyTavern !== 'undefined' ? SillyTavern.getContext?.() : null);
      const msg = ctx?.chat?.[floorId];
      if (!msg || !Array.isArray(msg.variables)) return false;
      const sw = typeof msg.swipe_id === 'number' ? msg.swipe_id : 0;
      return isObj(msg.variables[sw]?.__mvu_turn_delta);
    } catch (_) {
      return false;
    }
  }

  function detectFloorHasStatSync(floorId) {
    if (typeof floorId !== 'number' || floorId < 0) return false;
    try {
      const ctx = hostWin.SillyTavern?.getContext?.() || (typeof SillyTavern !== 'undefined' ? SillyTavern.getContext?.() : null);
      const msg = ctx?.chat?.[floorId];
      if (!msg || !Array.isArray(msg.variables)) return false;
      const sw = typeof msg.swipe_id === 'number' ? msg.swipe_id : 0;
      return isObj(msg.variables[sw]?.stat_data);
    } catch (_) {
      return false;
    }
  }

  function buildTheaterScene(kind, parsed, extra = {}) {
    const themeKey = THEMES[PREFS.theme] ? PREFS.theme : 'hd2d';
    const pal = (THEMES[themeKey] || THEMES.hd2d).palette;
    const floorEnv = (extra.atmo && extra.loc !== undefined && extra.heroRole !== undefined)
      ? { atmo: extra.atmo, loc: String(extra.loc || '').trim(), heroRole: String(extra.heroRole || '').trim() }
      : detectFloorEnvSync(extra.floorId, extra.mesEl);
    const resolvedAtmo = extra.atmo || floorEnv.atmo || 'day';
    const resolvedLoc = String(extra.loc || floorEnv.loc || '').trim();
    const resolvedHeroRole = String(extra.heroRole || floorEnv.heroRole || '').trim();
    // R-D: 接入楼层真实地标文本，优先按真实地点决定 HD-2D 远景风格并参与哈希组合，告别千篇一律石柱
    const seedSrc = `${kind}|${extra.floorId ?? ''}|${resolvedLoc}|${parsed?.round || ''}|${parsed?.topic || ''}|${parsed?.coreName || ''}|${parsed?.title || ''}|${(parsed?.rawLines || []).join(' ')}|${(parsed?.details || []).map(d => d.v).join(' ')}`;
    const locPropStyle = resolvedLoc ? inferPropStyle(resolvedLoc) : 'pillars';
    const resolvedPropStyle = locPropStyle !== 'pillars' ? locPropStyle : inferPropStyle(seedSrc);
    const scene = {
      kind,
      theme: themeKey,
      palette: pal,
      seed: hashToInt(seedSrc),
      propStyle: resolvedPropStyle,
      atmo: kind === 'combat' ? (resolvedAtmo === 'night' || resolvedAtmo === 'dusk' ? resolvedAtmo : 'war') : resolvedAtmo,
      loc: resolvedLoc,
      actors: [],
      beats: [],
      meta: {}
    };

    if (kind === 'combat' && isObj(parsed)) {
      const allyStatuses = (parsed.statuses || []).filter(s => s.side === 'ally');
      const allyStatus = allyStatuses[0];
      const foeStatuses = (parsed.statuses || []).filter(s => s.side === 'foe');
      const allyMoves = (parsed.actions || []).filter(a => a.isCompanion).map(a => a.move).join(' ');
      const compStatuses = allyStatuses.slice(1, 3);
      const heroName = String(allyStatus?.actorName || allyStatus?.name || '主角').trim();
      scene.actors.push({
        id: 'hero', side: 'ally', name: heroName, sprite: 'hero',
        archetype: inferActorArchetype(`${resolvedHeroRole} ${heroName}`),
        hpPct: allyStatus && allyStatus.maxHp ? pct(allyStatus.hp, allyStatus.maxHp) : 100,
        tag: allyStatus?.tag || ''
      });
      // 对称 3 友方槽位（主角 + 至多 2 名伴随/异质造物），透传真实单位名与集群标记供下游剧场精确匹配攻防
      const compList = compStatuses.length > 0 ? compStatuses : (allyMoves ? [null] : []);
      compList.forEach((compSt, cIdx) => {
        const compName = compSt ? String(compSt.actorName || compSt.name || `同伴${cIdx + 1}`).trim() : `同伴${cIdx + 1}`;
        const isAllySwarm = Boolean(compSt && (/群|集群|围攻|崩溃/.test(`${compSt.name} ${compSt.tag}`)));
        scene.actors.push({
          id: cIdx === 0 ? 'ally' : `ally_${cIdx}`,
          side: 'ally',
          name: compName,
          sprite: isAllySwarm ? 'swarm' : 'ally',
          archetype: isAllySwarm ? 'default' : inferActorArchetype(compName),
          hpPct: compSt && compSt.maxHp ? pct(compSt.hp, compSt.maxHp) : 100,
          tag: compSt?.tag || ''
        });
      });
      const foeList = foeStatuses.length > 0 ? foeStatuses.slice(0, 3) : [null];
      foeList.forEach((foeItem, fIdx) => {
        const isSwarm = Boolean(foeItem && (/群|集群|围攻|崩溃/.test(`${foeItem.name} ${foeItem.tag}`)));
        const archSrc = foeItem ? String(foeItem.actorName || foeItem.name || '') : '';
        scene.actors.push({
          id: fIdx === 0 ? 'foe' : `foe_${fIdx}`,
          side: 'foe',
          name: archSrc || `敌方${fIdx + 1}`,
          sprite: isSwarm ? 'swarm' : 'foe',
          archetype: isSwarm ? 'default' : inferActorArchetype(archSrc),
          hpPct: foeItem && foeItem.maxHp ? pct(foeItem.hp, foeItem.maxHp) : 100,
          tag: foeItem?.tag || ''
        });
      });
      for (const a of (parsed.actions || [])) {
        const dmgM = String(a.dmg || '').match(/-?\d+/);
        scene.beats.push({
          side: a.side,
          isCompanion: Boolean(a.isCompanion),
          move: a.move || '交锋',
          intent: classifyMoveIntent(a.move),
          outcome: classifyOutcome(a.result, a.roll),
          dmgNum: dmgM ? Math.abs(Number(dmgM[0])) : 0
        });
      }
      if (scene.beats.length === 0) {
        scene.beats.push({ side: 'ally', move: '对峙', intent: 'strike', outcome: 'hit', dmgNum: 0 });
      }
    } else if (kind === 'check' && isObj(parsed)) {
      const ck = (parsed.checks && parsed.checks[0]) || { topic: parsed.topic, formula: parsed.formula, result: parsed.result, effect: parsed.effect };
      scene.actors.push({ id: 'hero', side: 'ally', sprite: 'hero', archetype: inferActorArchetype(resolvedHeroRole), hpPct: 100, tag: '' });
      scene.beats.push({
        side: 'ally',
        move: ck.topic || '检定',
        intent: classifyMoveIntent(`${ck.topic || ''} ${ck.effect || ''}`),
        outcome: classifyOutcome(ck.result, ck.formula),
        dmgNum: 0
      });
    } else if (kind === 'loot' || kind === 'lvup') {
      scene.actors.push({ id: 'hero', side: 'ally', sprite: 'hero', archetype: inferActorArchetype(resolvedHeroRole), hpPct: 100, tag: '' });
      scene.meta = {
        isLvUp: kind === 'lvup' || Boolean(parsed?.levelUp),
        isSettlement: Boolean(parsed?.isSettlement),
        topic: String(parsed?.topic || ''),
        expDelta: Number(parsed?.expDelta) || 0,
        goldDelta: Number(parsed?.goldDelta) || 0,
        itemCount: Array.isArray(parsed?.itemsGained) ? parsed.itemsGained.length : (Array.isArray(parsed?.changes) ? parsed.changes.length : 0),
        toLvl: parsed?.levelUp?.toLvl || parsed?.lvl || 1
      };
      scene.beats.push({ side: 'ally', move: scene.meta.isLvUp ? 'LEVEL UP' : (scene.meta.isSettlement ? (scene.meta.topic || 'SETTLEMENT') : 'LOOT'), intent: scene.meta.isLvUp ? 'cast' : 'observe', outcome: 'crit', dmgNum: 0 });
    } else if (kind === 'character' && isObj(parsed)) {
      const isEnemy = /敌方|敌对|首领|反派|BOSS/i.test(parsed.camp || '');
      const charText = `${parsed.target || ''} ${parsed.role || ''} ${(parsed.details || []).map(d => d.v).join(' ')}`;
      scene.actors.push({
        id: 'target', side: isEnemy ? 'foe' : 'ally',
        sprite: isEnemy ? 'foe' : 'ally',
        archetype: inferActorArchetype(charText),
        hpPct: 100, tag: parsed.camp || ''
      });
      scene.meta = { name: parsed.coreName || '角色', role: parsed.role || '登场', camp: parsed.camp || '中立', isEnemy };
      scene.beats.push({ side: isEnemy ? 'foe' : 'ally', move: `${parsed.coreName || '角色'} · ${parsed.role || '登场'}`, intent: 'observe', outcome: isEnemy ? 'fumble' : 'crit', dmgNum: 0 });
    }
    return scene;
  }

  // 内置 12x12 HD-2D 高清像素矩阵库（支持 6 大判别式原型与阵营主色 P；外部可通过 registerSpritePack 替换任意尺寸矩阵）
  const DEFAULT_SPRITES = {
    hero: [
      '....YYYY....',
      '...YCCCCY...',
      '..YCTTTTTY..',
      '...TTTTTT...',
      '..DGGGGGGD..',
      '.DGGYYYYGGD.',
      '.GGKGGGGKGG.',
      '.W.GGGGGG.S.',
      '...GG..GG...',
      '...GG..GG...',
      '..DD....DD..',
      '..YY....YY..'
    ],
    ally: [
      '....PPPP....',
      '...PTTTTPP..',
      '..PTTTTTTP..',
      '...TTTTTT...',
      '..DPPPPPP...',
      '.PPYYYYPP...',
      '.PKPPPPKPW..',
      '...PPPPPPW..',
      '...PP..PP...',
      '...PP..PP...',
      '..DD....DD..',
      '..PP....PP..'
    ],
    foe: [
      '..RR....RR..',
      '.RRRR..RRRR.',
      '..RRRRRRRR..',
      '.RRYRRRRYRR.',
      '.RRRRRRRRRR.',
      '..KRRRRRRK..',
      '.RRKRRRRKRR.',
      'RRR.RRRR.RRR',
      '...RR..RR...',
      '..RR....RR..',
      '..KK....KK..',
      '.RR......RR.'
    ],
    swarm: [
      '.RR..RR.....',
      'RYRRRYRR....',
      '.RRRRRR..RR.',
      '..R..R..RYRR',
      '.....RR..RR.',
      '..RR.RYR....',
      '.RYR.RRRR...',
      '..RR..RR.RR.',
      '.R..R...RYRR',
      '....RR...RR.',
      '...RYR..R..R',
      '....RR......'
    ],
    chest_closed: [
      '............',
      '............',
      '..YYYYYYYY..',
      '.YBBBBBBBBY.',
      '.YBBOOOOBBY.',
      '.YBBYYYYBBY.',
      '.YYYYYYYYYY.',
      '.YBBYKKYBBY.',
      '.YBBBBBBBBY.',
      '.YBBOOOOBBY.',
      '.YBBBBBBBBY.',
      '..YYYYYYYY..'
    ],
    chest_open: [
      '..YYYYYYYY..',
      '.YGGGGGGGGY.',
      '.YG......GY.',
      '.Y..YYYY..Y.',
      '.YYYYYYYYYY.',
      '.YBBBBBBBBY.',
      '.YBBYYYYBBY.',
      '.YBBYKKYBBY.',
      '.YBBBBBBBBY.',
      '.YBBOOOOBBY.',
      '.YBBBBBBBBY.',
      '..YYYYYYYY..'
    ],
    mage: [
      '.....VV.....',
      '....VVVV....',
      '...VVVVVV...',
      '..VVVVVVVV.C',
      '...TTTTTT.CY',
      '..DPPVVPPD.B',
      '.DPPPPPPPD.B',
      '.VPPPPPPPV.B',
      '..PPPPPPPP.B',
      '...PP..PP..B',
      '...VV..VV...',
      '..KK....KK..'
    ],
    ranger: [
      '...PPPPPP...',
      '..PPTTTTPP..',
      '..PTTTTTTP.W',
      '...TTTTTT.W.',
      '..DPPPPPPDW.',
      '.PPPYPPYPPW.',
      '.P.PPPPPP.W.',
      '...PPPPPPW..',
      '...PP..PP...',
      '..PP....PP..',
      '..BB....BB..',
      '..KK....KK..'
    ],
    tank: [
      '...WWWWWW...',
      '..WWYYYYWW..',
      '..WTTTTTTW..',
      '.WWKTTTTKWW.',
      'WWPPPPPPPPWW',
      'WWYPPPPPPYWW',
      'WWPPPPPPPPWW',
      'WWKPPPPPPKWW',
      '..WWPPPPWW..',
      '...WW..WW...',
      '..WW....WW..',
      '..KK....KK..'
    ],
    beast: [
      '............',
      '..PP....PP..',
      '.PPPK..KPPP.',
      '.PPYPPPPYPP.',
      '.PPPPPPPPPP.',
      'PPPKPPPPKPPP',
      'PPPPPPPPPPPP',
      '.PP.PPPP.PP.',
      '.P..PPPP..P.',
      '.P..P..P..P.',
      'KK..K..K..KK',
      '............'
    ],
    boss: [
      'Y..Y....Y..Y',
      '.YY.YYYY.YY.',
      '.YYYYYYYYYY.',
      'PPRRRRRRRRPP',
      'PPRRYRRYRRPP',
      '.PRRRRRRRRP.',
      'PPRRYYYYRRPP',
      'PP.RRRRRR.PP',
      'P..RRRRRR..P',
      '...RR..RR...',
      '..KK....KK..',
      '.YY......YY.'
    ],
    mech: [
      '..WWWWWWWW..',
      '.WWCCCCCCWW.',
      '.WWCYYYYCWW.',
      '..WWPPPPWW..',
      'WWWPPPPPPWWW',
      'WWPPCCCCPPWW',
      'WWPPPPPPPPWW',
      '.WW.WWWW.WW.',
      '...WW..WW...',
      '..WW....WW..',
      '..WW....WW..',
      '.KKK....KKK.'
    ]
  };

  const SPRITE_PACKS = new Map([['builtin', DEFAULT_SPRITES]]);
  const pendingSpriteImages = new WeakSet();
  function isDrawableImage(src) {
    if (!src || typeof src !== 'object') return false;
    const tag = String(src.tagName || '').toUpperCase();
    return tag === 'IMG' || tag === 'CANVAS'
      || Object.prototype.toString.call(src) === '[object ImageBitmap]'
      || (typeof ImageBitmap !== 'undefined' && src instanceof ImageBitmap);
  }
  function isValidSpriteEntry(item) {
    return Array.isArray(item) ||
      typeof item === 'function' ||
      isDrawableImage(item) ||
      (isObj(item) && (Array.isArray(item.matrix) || typeof item.matrix === 'function' || isDrawableImage(item.image)));
  }
  function resolveSprite(name, archetype = '') {
    const arch = archetype && archetype !== 'default' ? String(archetype) : '';
    const candidates = arch ? [`${name}_${arch}`, arch, name] : [name];
    // R-1: 外部扩展包（逆序后注册优先）逐包匹配 name_arch -> arch -> name，全未命中再回退 builtin，杜绝内置 12x12 原型反向劫持高清外挂素材
    const orderedPacks = [];
    let builtinPack = null;
    for (const [id, pack] of SPRITE_PACKS.entries()) {
      if (id === 'builtin') builtinPack = pack;
      else orderedPacks.push(pack);
    }
    orderedPacks.reverse();
    if (builtinPack) orderedPacks.push(builtinPack);
    for (const pack of orderedPacks) {
      for (const key of candidates) {
        const item = pack?.[key];
        if (isValidSpriteEntry(item)) return item;
      }
    }
    return DEFAULT_SPRITES[name] || DEFAULT_SPRITES.hero;
  }

  function drawPixelSprite(ctx, spriteOrMatrix, x, y, targetBoxPx, colorMap, flipX = false, animCtx = null) {
    if (typeof spriteOrMatrix === 'function') {
      try { spriteOrMatrix = spriteOrMatrix(animCtx || {}); } catch (_) { return; }
    }
    const imgSrc = isDrawableImage(spriteOrMatrix)
      ? spriteOrMatrix
      : (isObj(spriteOrMatrix) && isDrawableImage(spriteOrMatrix.image) ? spriteOrMatrix.image : null);
    if (imgSrc) {
      // R-2: 外挂 IMG 贴图尚未加载完时监听一次性 load 事件，加载完毕自动补画暂停态首帧，杜绝常态暂停画空白板
      if (String(imgSrc.tagName || '').toUpperCase() === 'IMG' && !imgSrc.complete) {
        if (!pendingSpriteImages.has(imgSrc)) {
          pendingSpriteImages.add(imgSrc);
          const onImgReady = () => {
            pendingSpriteImages.delete(imgSrc);
            if (!isOwner()) return;
            for (const ctrl of [...activeStageControllers]) {
              if (!ctrl.canvas?.isConnected) continue;
              if (ctrl.visible) {
                if (!ctrl.timer) ctrl.drawFrame();
              } else {
                ctrl.hasPainted = false;
              }
            }
          };
          imgSrc.addEventListener('load', onImgReady, { once: true });
          imgSrc.addEventListener('error', () => pendingSpriteImages.delete(imgSrc), { once: true });
        }
      } else {
        const iw = Number(imgSrc.naturalWidth || imgSrc.width) || 0;
        const ih = Number(imgSrc.naturalHeight || imgSrc.height) || 0;
        if (iw > 0 && ih > 0) {
          const scale = Math.min(targetBoxPx / iw, targetBoxPx / ih);
          const drawW = Math.max(1, Math.round(iw * scale));
          const drawH = Math.max(1, Math.round(ih * scale));
          const ox = Math.round(x + (targetBoxPx - drawW) / 2);
          const oy = Math.round(y + (targetBoxPx - drawH));
          ctx.save();
          ctx.imageSmoothingEnabled = false;
          if (flipX) {
            ctx.translate(ox + drawW, oy);
            ctx.scale(-1, 1);
            ctx.drawImage(imgSrc, 0, 0, drawW, drawH);
          } else {
            ctx.drawImage(imgSrc, ox, oy, drawW, drawH);
          }
          ctx.restore();
          return;
        }
      }
      if (isObj(spriteOrMatrix) && (Array.isArray(spriteOrMatrix.matrix) || typeof spriteOrMatrix.matrix === 'function')) {
        // 保留外挂对象自带的像素矩阵回退
      } else if (animCtx?.fallbackMatrix) {
        spriteOrMatrix = animCtx.fallbackMatrix;
      } else {
        return;
      }
    }
    const isRich = isObj(spriteOrMatrix) && (Array.isArray(spriteOrMatrix.matrix) || typeof spriteOrMatrix.matrix === 'function');
    let matrix = isRich ? spriteOrMatrix.matrix : spriteOrMatrix;
    if (typeof matrix === 'function') {
      try { matrix = matrix(animCtx || {}); } catch (_) { return; }
    }
    if (!Array.isArray(matrix) || matrix.length === 0) return;
    const rows = matrix.length;
    const cols = matrix[0]?.length || 0;
    if (!cols) return;
    const effectiveColors = (isRich && isObj(spriteOrMatrix.palette))
      ? { ...colorMap, ...spriteOrMatrix.palette }
      : colorMap;
    // R-3: 严格向下取整整数倍缩放（防 24x24 外挂素材放大至 48px 顶穿舞台），底部对齐地面阴影
    const unit = Math.max(1, Math.floor(targetBoxPx / Math.max(rows, cols)));
    const drawW = cols * unit;
    const drawH = rows * unit;
    const ox = Math.round(x + (targetBoxPx - drawW) / 2);
    const oy = Math.round(y + (targetBoxPx - drawH));
    for (let r = 0; r < rows; r++) {
      const line = matrix[r];
      if (!line) continue;
      const lineLen = Math.min(cols, line.length);
      for (let c = 0; c < lineLen; c++) {
        const ch = line[c];
        if (ch === '.' || ch === ' ') continue;
        const col = effectiveColors[ch];
        if (!col) continue;
        const dc = flipX ? (cols - 1 - c) : c;
        ctx.fillStyle = col;
        ctx.fillRect(ox + dc * unit, oy + r * unit, unit, unit);
      }
    }
  }

/* ===== MODULE: 04-theater-layers-and-stage-runtime.js ===== */
  // 分层可组合渲染管线（外部插件可通过 registerTheaterLayer 插入任意 zIndex 图层）
  const THEATER_LAYERS = new Map();
  const PixelTheaterHook = { hasCustom: false, version: 0, mount: null };

  function registerTheaterLayer(layerDef) {
    if (!layerDef || !layerDef.id || typeof layerDef.render !== 'function') return () => {};
    THEATER_LAYERS.set(layerDef.id, { zIndex: 50, ...layerDef });
    PixelTheaterHook.version += 1;
    scheduleScanAll(20);
    return () => {
      THEATER_LAYERS.delete(layerDef.id);
      PixelTheaterHook.version += 1;
      scheduleScanAll(20);
    };
  }

  function registerSpritePack(packId, spriteMap) {
    if (!packId || !isObj(spriteMap)) return () => {};
    SPRITE_PACKS.set(String(packId), spriteMap);
    PixelTheaterHook.version += 1;
    scheduleScanAll(20);
    return () => {
      SPRITE_PACKS.delete(String(packId));
      PixelTheaterHook.version += 1;
      scheduleScanAll(20);
    };
  }

  // 内置图层 1：HD-2D 2.5D 透视地板与氛围光背景
  THEATER_LAYERS.set('builtin_bg_hd2d', {
    id: 'builtin_bg_hd2d',
    zIndex: 10,
    render(ctx, st, scene) {
      const { w, h, frame } = st;
      const p = scene.palette;
      const atmo = scene.atmo || 'day';
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      if (atmo === 'dusk') {
        grad.addColorStop(0, '#1e1020');
        grad.addColorStop(0.54, '#5a2914');
        grad.addColorStop(1, '#1a120c');
      } else if (atmo === 'night') {
        grad.addColorStop(0, '#040716');
        grad.addColorStop(0.56, '#0d1a38');
        grad.addColorStop(1, '#050a14');
      } else if (atmo === 'war') {
        grad.addColorStop(0, '#1a060b');
        grad.addColorStop(0.56, p.bgBot);
        grad.addColorStop(1, p.floor);
      } else {
        grad.addColorStop(0, p.bgTop);
        grad.addColorStop(0.58, p.bgBot);
        grad.addColorStop(1, p.floor);
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // 夜空星辰 / 黄昏落日体积光点
      const sdSky = scene.seed || 1;
      if (atmo === 'night') {
        for (let i = 0; i < 8; i++) {
          const sx = (i * 41 + (sdSky % 59)) % w;
          const sy = 5 + ((i * 17 + (sdSky >> 2)) % Math.max(12, Math.round(h * 0.42)));
          ctx.fillStyle = ((frame + i) % 3 === 0) ? 'rgba(226,232,240,0.85)' : 'rgba(56,242,255,0.45)';
          ctx.fillRect(sx, sy, 2, 2);
        }
      } else if (atmo === 'dusk') {
        const sunX = Math.round(w * 0.78);
        const sunY = Math.round(h * 0.34);
        ctx.fillStyle = 'rgba(251,146,60,0.38)';
        ctx.beginPath(); ctx.arc(sunX, sunY, 12, 0, Math.PI * 2); ctx.fill();
      }

      // HD-2D 2.5D 透视地平线与景深网格
      const horizon = Math.round(h * 0.56);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(0, horizon, w, h - horizon);
      ctx.strokeStyle = p.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, horizon); ctx.lineTo(w, horizon);
      for (let i = 1; i <= 3; i++) {
        const y = horizon + Math.round((h - horizon) * (i * i) / 9);
        ctx.moveTo(0, y); ctx.lineTo(w, y);
      }
      const cx = w / 2;
      for (let k = -4; k <= 4; k++) {
        ctx.moveTo(cx + k * 24, horizon);
        ctx.lineTo(cx + k * 68, h);
      }
      ctx.stroke();

      // 文本驱动 HD-2D 远景剪影道具（按 propStyle + seed 动态排布，拒绝千篇一律）
      const sd = scene.seed || 1;
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      const propCount = 3 + (sd % 3);
      for (let i = 0; i < propCount; i++) {
        const pxPos = Math.round(((i + 0.5) / propCount) * w + (((sd >> (i * 3)) % 21) - 10));
        const ph = 16 + ((sd >> (i * 2)) % 14);
        if (scene.propStyle === 'forest') {
          ctx.fillRect(pxPos - 2, horizon - 8, 4, 8);
          ctx.fillRect(pxPos - 9, horizon - ph, 18, Math.max(6, ph - 8));
          ctx.fillRect(pxPos - 5, horizon - ph - 5, 10, 6);
        } else if (scene.propStyle === 'metro') {
          ctx.fillRect(pxPos - 10, horizon - ph - 4, 20, ph + 4);
          ctx.fillStyle = p.cyan;
          ctx.fillRect(pxPos - 6, horizon - ph, 3, 3);
          ctx.fillRect(pxPos + 2, horizon - ph + 6, 3, 3);
          ctx.fillStyle = 'rgba(0,0,0,0.34)';
        } else if (scene.propStyle === 'ruin') {
          ctx.fillRect(pxPos - 5, horizon - ph, 10, ph);
          ctx.fillRect(pxPos - 8, horizon - ph - 3, 16, 3);
        } else if (scene.propStyle === 'castle') {
          // R-3: 城垛塔楼与暖光窗格远景，接通 inferPropStyle('castle') 分支
          ctx.fillRect(pxPos - 9, horizon - ph, 18, ph);
          ctx.fillRect(pxPos - 10, horizon - ph - 4, 4, 4);
          ctx.fillRect(pxPos - 2, horizon - ph - 4, 4, 4);
          ctx.fillRect(pxPos + 6, horizon - ph - 4, 4, 4);
          ctx.fillStyle = p.gold;
          ctx.fillRect(pxPos - 3, horizon - Math.max(8, Math.round(ph * 0.62)), 2, 3);
          if (((sd >> i) & 1) === 1) ctx.fillRect(pxPos + 2, horizon - Math.max(6, Math.round(ph * 0.42)), 2, 3);
          ctx.fillStyle = 'rgba(0,0,0,0.34)';
        } else {
          ctx.fillRect(pxPos - 4, horizon - ph, 8, ph);
          ctx.fillRect(pxPos - 7, horizon - 3, 14, 3);
        }
      }

      // 呼吸光晕（模拟 HD-2D 体积光源，按场景类型变色）
      const pulse = 0.13 + 0.05 * Math.sin(frame * 0.65 + (sd % 7));
      const glowX = cx + ((sd % 29) - 14);
      const glow = ctx.createRadialGradient(glowX, horizon - 6, 4, glowX, horizon - 6, w * 0.44);
      const glowCol = scene.kind === 'combat'
        ? `rgba(255,46,85,${pulse})`
        : (scene.kind === 'character'
          ? (scene.meta?.isEnemy ? `rgba(255,46,85,${pulse + 0.04})` : `rgba(56,242,255,${pulse + 0.04})`)
          : (scene.kind === 'lvup'
            ? `rgba(192,132,252,${pulse + 0.05})`
            : (atmo === 'night'
              ? `rgba(96,165,250,${pulse + 0.03})`
              : (atmo === 'dusk' ? `rgba(245,158,11,${pulse + 0.05})` : `rgba(255,204,0,${pulse})`))));
      glow.addColorStop(0, glowCol);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
    }
  });

  // 共用多敌站位与目标解析（图层 2 角色与图层 3 特效同源，确保 2~3 敌坐标与受击震动精准对齐）
  function computeFoeLayout(foeActors, beatIdx, frame, w, baseY, sprH) {
    const count = foeActors.length;
    const foeBaseX = Math.round(w * (count > 1 ? 0.64 : 0.70));
    const foeStep = Math.round(sprH * 0.52);
    const offsets = count <= 1
      ? [[0, 0]]
      : (count === 2 ? [[0, -5], [foeStep, 4]] : [[-4, -6], [foeStep, 0], [Math.round(foeStep * 0.42), 7]]);
    const rawIdx = count > 0 ? (beatIdx % count) : 0;
    const isDefeatedAt = (i) => Boolean(foeActors[i] && foeActors[i].hpPct <= 0 && frame >= 4);
    let activeIdx = rawIdx;
    if (count > 0 && isDefeatedAt(activeIdx)) {
      const aliveIdx = foeActors.findIndex((_, i) => !isDefeatedAt(i));
      if (aliveIdx >= 0) activeIdx = aliveIdx;
    }
    const items = foeActors.map((actor, idx) => {
      const [ox, oy] = offsets[idx] || [0, 0];
      const baseX = Math.min(w - sprH - 4, foeBaseX + ox);
      const y = baseY + oy;
      return { actor, idx, ox, oy, baseX, y, isDefeated: isDefeatedAt(idx) };
    });
    const active = items[activeIdx] || { baseX: Math.min(w - sprH - 4, foeBaseX), y: baseY, oy: 0 };
    return { foeBaseX, activeIdx, items, active };
  }

  // 对称 3 友方站位与双向攻防解析（主角 + 至多 2 名伴随/造物，图层 2 与图层 3 同源）
  function computeAllyLayout(compActors, beat, beatIdx, frame, w, baseY, sprH) {
    const count = compActors.length;
    const heroBaseX = Math.round(w * (count >= 2 ? 0.27 : (count === 1 ? 0.23 : 0.20)));
    const step = Math.round(sprH * 0.72);
    const offsets = count <= 1
      ? [[-Math.round(sprH * 0.85), -4]]
      : [[-step, -6], [-Math.round(step * 1.65), 4]];
    const probe = String(beat?.move || '');
    const isDefeatedAt = (i) => Boolean(compActors[i] && compActors[i].hpPct <= 0 && frame >= 4);
    let activeCompIdx = 0;
    if (count > 1) {
      const matched = compActors.findIndex(a => a?.name && a.name.length >= 2 && probe.includes(a.name));
      activeCompIdx = matched >= 0 ? matched : (beatIdx % count);
      if (isDefeatedAt(activeCompIdx)) {
        const aliveIdx = compActors.findIndex((_, i) => !isDefeatedAt(i));
        if (aliveIdx >= 0) activeCompIdx = aliveIdx;
      }
    }
    let defenderCompIdx = -1;
    if (beat?.side === 'foe' && count > 0) {
      defenderCompIdx = compActors.findIndex(a => a?.name && a.name.length >= 2 && probe.includes(a.name));
    }
    const compItems = compActors.map((actor, idx) => {
      const [ox, oy] = offsets[idx] || [-step, 0];
      const baseX = Math.max(4, heroBaseX + ox);
      const y = baseY + oy;
      return { actor, idx, baseX, y, isDefeated: isDefeatedAt(idx) };
    });
    const activeComp = compItems[activeCompIdx] || { baseX: Math.max(4, heroBaseX - Math.round(sprH * 0.85)), y: baseY - 4 };
    const defenderX = (defenderCompIdx >= 0 && compItems[defenderCompIdx]) ? compItems[defenderCompIdx].baseX : heroBaseX;
    return { heroBaseX, compItems, activeCompIdx, activeComp, defenderCompIdx, defenderX };
  }

  // 内置图层 2：像素角色与道具立绘（根据文本 beat 动态位移与受击震动，严格每节拍 6 帧零相移）
  THEATER_LAYERS.set('builtin_mid_actors', {
    id: 'builtin_mid_actors',
    zIndex: 20,
    render(ctx, st, scene) {
      const { w, h, frame } = st;
      const p = scene.palette;
      const sprH = w < 290 ? 36 : 48;
      const halfSpr = Math.round(sprH / 2);
      const baseY = Math.round(h * 0.82) - sprH;
      const bob = (frame % 2 === 0) ? 0 : -2;
      // R-4: 文本哈希驱动非主角单位的 6 组协调 HD-2D 配色变体（主角锁定主题主色保持高辨识度）
      const sdAct = scene.seed || 1;
      const ALLY_TINTS = [p.cyan, '#60a5fa', '#34d399', '#a78bfa', '#38bdf8', '#2dd4bf'];
      const FOE_TINTS = [p.foe, '#f97316', '#e11d48', '#c026d3', '#ef4444', '#fb7185'];
      const TRIM_TINTS = [p.gold, '#f8fafc', '#fbbf24', '#38f2ff', '#c084fc', '#fb923c'];
      const mkCmap = (primaryCol, seedOffset = 0) => ({
        Y: TRIM_TINTS[(sdAct + seedOffset) % TRIM_TINTS.length],
        C: p.cyan, G: p.accent, R: primaryCol, P: primaryCol,
        W: '#e2e8f0', S: '#94a3b8', V: '#c084fc', T: '#f5e6d3',
        B: '#6b4226', O: '#d97706', D: '#1f2937', K: '#0b1116'
      });
      const cmapHero = { ...mkCmap(p.accent, 0), Y: p.gold, R: p.foe };
      const cmapAlly = mkCmap(ALLY_TINTS[sdAct % ALLY_TINTS.length], 1);
      const cmapFoeFor = (idx = 0) => mkCmap(FOE_TINTS[(sdAct + idx * 2) % FOE_TINTS.length], 2 + idx);
      const cmapFoe = cmapFoeFor(0);

      const beatSpan = 6;
      const activeBeatCount = Math.max(1, Math.min(6, scene.beats.length));
      const rawBeatIdx = Math.floor(frame / beatSpan);
      const inActiveBeat = rawBeatIdx < activeBeatCount;
      const beatIdx = Math.min(activeBeatCount - 1, rawBeatIdx);
      const beat = scene.beats[beatIdx] || scene.beats[0];
      const localPhase = frame % beatSpan;
      const isStrikeFrame = inActiveBeat && localPhase >= 1 && localPhase <= 3;

      const drawShadow = (cx, sy) => {
        ctx.fillStyle = 'rgba(0,0,0,0.48)';
        ctx.beginPath();
        ctx.ellipse(cx, sy + sprH + 2, Math.round(sprH * 0.52), 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
      };

      const makeAnimCtx = (actor, fallbackKey = 'hero') => ({
        frame,
        totalFrames: st.totalFrames || 12,
        isPaused: Boolean(st.isPaused),
        beat,
        actor,
        scene,
        fallbackMatrix: DEFAULT_SPRITES[actor?.sprite || fallbackKey] || DEFAULT_SPRITES[fallbackKey] || DEFAULT_SPRITES.hero
      });

      if (scene.kind === 'combat') {
        const heroActor = scene.actors.find(a => a.id === 'hero');
        const compActors = scene.actors.filter(a => a.side === 'ally' && a.id !== 'hero').slice(0, 2);
        const foeActors = scene.actors.filter(a => a.side === 'foe').slice(0, 3);
        const allyLayout = computeAllyLayout(compActors, beat, beatIdx, frame, w, baseY, sprH);
        const heroBaseX = allyLayout.heroBaseX;
        const isCompBeat = beat.side === 'ally' && Boolean(beat.isCompanion) && compActors.length > 0;
        // R-2: 补齐 fumble（大失败）物理演出：仅第 1 帧前冲、第 2 帧受挫后退、第 3 帧回稳，杜绝二次前冲抽搐
        const isImpactFrame = inActiveBeat && localPhase === 2;
        const isMissLike = beat.outcome === 'miss' || beat.outcome === 'fumble';
        const isFumble = beat.outcome === 'fumble';
        const isSelfSupport = beat.intent === 'heal' || (beat.intent === 'shield' && beat.dmgNum === 0);
        const isLungeFrame = isStrikeFrame && (!isFumble || localPhase === 1);
        const heroLunge = (!isSelfSupport && beat.side === 'ally' && !isCompBeat && isLungeFrame) ? (isFumble ? 10 : 16) : 0;
        const allyLunge = (!isSelfSupport && isCompBeat && isLungeFrame) ? (isFumble ? 12 : 20) : 0;
        const foeLunge = (!isSelfSupport && beat.side === 'foe' && isLungeFrame) ? (isFumble ? -10 : -16) : 0;
        const heroRecoil = (!isSelfSupport && beat.side === 'ally' && !isCompBeat && isFumble && isImpactFrame) ? -6 : 0;
        const allyRecoil = (!isSelfSupport && isCompBeat && isFumble && isImpactFrame) ? -6 : 0;
        const foeRecoil = (!isSelfSupport && beat.side === 'foe' && isFumble && isImpactFrame) ? 6 : 0;
        const foeShake = (!isSelfSupport && beat.side === 'ally' && !isMissLike && isImpactFrame) ? 5 : 0;
        const allyHitShake = (!isSelfSupport && beat.side === 'foe' && !isMissLike && isImpactFrame) ? -5 : 0;
        const foeDodge = (!isSelfSupport && beat.side === 'ally' && beat.outcome === 'miss' && isImpactFrame) ? 10 : 0;
        const allyHitDodge = (!isSelfSupport && beat.side === 'foe' && beat.outcome === 'miss' && isImpactFrame) ? -10 : 0;
        const heroIsDef = allyLayout.defenderCompIdx < 0;

        allyLayout.compItems.forEach(({ actor: cActor, idx: cIdx, baseX: cBaseX, y: cy, isDefeated }) => {
          const isActComp = !isDefeated && isCompBeat && cIdx === allyLayout.activeCompIdx;
          const isDefComp = !isDefeated && allyLayout.defenderCompIdx === cIdx;
          const ax = cBaseX + (isActComp ? (allyLunge + allyRecoil) : 0) + (isDefComp ? (allyHitShake + allyHitDodge) : 0);
          const cBob = isDefeated ? 0 : (((frame + cIdx) % 2 === 0) ? 0 : -2);
          const cmapComp = mkCmap(ALLY_TINTS[(sdAct + cIdx * 2) % ALLY_TINTS.length], 1 + cIdx);
          ctx.save();
          if (isDefeated) ctx.globalAlpha = 0.38;
          drawShadow(ax + halfSpr, cy);
          drawPixelSprite(ctx, resolveSprite(cActor.sprite || 'ally', cActor.archetype), ax, cy + cBob, sprH, cmapComp, false, makeAnimCtx(cActor, 'ally'));
          ctx.restore();
        });

        const hx = heroBaseX + heroLunge + heroRecoil + (heroIsDef ? (allyHitShake + allyHitDodge) : 0);
        drawShadow(hx + halfSpr, baseY);
        drawPixelSprite(ctx, resolveSprite(heroActor?.sprite || 'hero', heroActor?.archetype), hx, baseY + bob, sprH, cmapHero, false, makeAnimCtx(heroActor, 'hero'));

        const foeLayout = computeFoeLayout(foeActors, beatIdx, frame, w, baseY, sprH);
        foeLayout.items.forEach(({ actor: foeActor, idx: fIdx, ox, y: fy, isDefeated }) => {
          const isActFoe = !isDefeated && fIdx === foeLayout.activeIdx;
          const moveX = isDefeated ? 0 : (isActFoe ? (foeLunge + foeRecoil + foeShake + foeDodge) : 0);
          const fx = Math.min(w - sprH - 4, foeLayout.foeBaseX + ox + moveX);
          const foeBob = isDefeated ? 0 : (((frame + fIdx) % 2 === 0) ? -2 : 0);
          ctx.save();
          if (isDefeated) ctx.globalAlpha = 0.38;
          drawShadow(fx + halfSpr, fy);
          drawPixelSprite(ctx, resolveSprite(foeActor.sprite || 'foe', foeActor.archetype), fx, fy + foeBob, sprH, cmapFoeFor(fIdx), true, makeAnimCtx(foeActor, 'foe'));
          ctx.restore();
        });
      } else if (scene.kind === 'loot' || scene.kind === 'lvup') {
        const hx = Math.round(w * 0.30);
        const cx = Math.round(w * 0.62);
        const heroActor = scene.actors[0];
        drawShadow(hx + halfSpr, baseY);
        drawPixelSprite(ctx, resolveSprite(heroActor?.sprite || 'hero', heroActor?.archetype), hx, baseY + bob, sprH, cmapHero, false, makeAnimCtx(heroActor, 'hero'));
        const opened = frame >= 4;
        const shake = (!opened && frame % 2 === 1) ? 2 : 0;
        drawShadow(cx + halfSpr, baseY);
        const chestKey = opened ? 'chest_open' : 'chest_closed';
        drawPixelSprite(ctx, resolveSprite(chestKey), cx + shake, baseY, sprH, cmapHero, false, makeAnimCtx({ id: 'chest', sprite: chestKey }, chestKey));
      } else if (scene.kind === 'character') {
        const targetX = Math.round(w * 0.5) - halfSpr;
        const slideOffset = frame > 0 && frame < 5 ? Math.round((5 - frame) * 7) * (scene.meta?.isEnemy ? 1 : -1) : 0;
        const hx = targetX + slideOffset;
        drawShadow(hx + halfSpr, baseY);
        const act = scene.actors[0];
        const cmapTgt = scene.meta?.isEnemy ? cmapFoe : cmapAlly;
        const fallbackCharKey = scene.meta?.isEnemy ? 'foe' : 'ally';
        drawPixelSprite(ctx, resolveSprite(act?.sprite || fallbackCharKey, act?.archetype), hx, baseY + bob, sprH, cmapTgt, Boolean(scene.meta?.isEnemy), makeAnimCtx(act, fallbackCharKey));
      } else {
        // R-4: 非战检定按意图微位移/施法浮空，告别原地站桩
        const p4 = frame % 4;
        const checkDx = beat.intent === 'stealth'
          ? (p4 === 1 || p4 === 2 ? 3 : -2)
          : ((beat.intent === 'slash' || beat.intent === 'pierce' || beat.intent === 'strike')
            ? (p4 === 1 || p4 === 2 ? 5 : 0)
            : (beat.intent === 'observe' || beat.intent === 'social' ? (p4 === 2 ? 2 : 0) : 0));
        const checkDy = (beat.intent === 'cast' || beat.intent === 'heal') ? (p4 === 1 || p4 === 2 ? -3 : 0) : 0;
        const hx = Math.round(w * 0.5) - halfSpr + checkDx;
        drawShadow(hx + halfSpr, baseY);
        const act = scene.actors[0];
        drawPixelSprite(ctx, resolveSprite(act?.sprite || 'hero', act?.archetype), hx, baseY + bob + checkDy, sprH, act?.side === 'foe' ? cmapFoe : cmapHero, act?.side === 'foe', makeAnimCtx(act, 'hero'));
      }
    }
  });

  // 内置图层 3：文本驱动动态特效（斩击弧/突刺线/法阵/护盾/暴击数字/检定印记）
  THEATER_LAYERS.set('builtin_fx_vfx', {
    id: 'builtin_fx_vfx',
    zIndex: 30,
    render(ctx, st, scene) {
      const { w, h, frame } = st;
      const p = scene.palette;
      const beatSpan = 6;
      const activeBeatCount = Math.max(1, Math.min(6, scene.beats.length));
      const rawBeatIdx = Math.floor(frame / beatSpan);
      const inActiveBeat = rawBeatIdx < activeBeatCount;
      const beatIdx = Math.min(activeBeatCount - 1, rawBeatIdx);
      const beat = scene.beats[beatIdx] || scene.beats[0];
      const localPhase = frame % beatSpan;
      const midY = Math.round(h * 0.48);

      if (scene.kind === 'combat' && inActiveBeat && localPhase >= 1 && localPhase <= 3) {
        const sprH = w < 290 ? 36 : 48;
        const halfSpr = Math.round(sprH / 2);
        const baseY = Math.round(h * 0.82) - sprH;
        const compActors = scene.actors.filter(a => a.side === 'ally' && a.id !== 'hero').slice(0, 2);
        const foeActors = scene.actors.filter(a => a.side === 'foe').slice(0, 3);
        const allyLayout = computeAllyLayout(compActors, beat, beatIdx, frame, w, baseY, sprH);
        const foeLayout = computeFoeLayout(foeActors, beatIdx, frame, w, baseY, sprH);
        const heroCenterX = allyLayout.heroBaseX + halfSpr;
        const compCenterX = allyLayout.activeComp.baseX + halfSpr;
        const allyDefCenterX = allyLayout.defenderX + halfSpr;
        const foeCenterX = foeLayout.active.baseX + halfSpr;
        const targetX = beat.side === 'ally' ? foeCenterX : allyDefCenterX;
        const fromX = beat.side === 'ally' ? ((beat.isCompanion && compActors.length > 0) ? compCenterX : heroCenterX) : foeCenterX;
        const fxCol = beat.outcome === 'crit' ? p.gold : (beat.isCompanion ? p.cyan : (beat.side === 'ally' ? p.accent : p.foe));

        ctx.save();
        ctx.strokeStyle = fxCol;
        ctx.fillStyle = fxCol;
        ctx.lineWidth = 2;

        if (beat.intent === 'slash') {
          ctx.beginPath();
          ctx.arc(targetX, midY, 16 + localPhase * 2, -0.9, 1.1);
          ctx.stroke();
        } else if (beat.intent === 'pierce') {
          ctx.beginPath();
          ctx.moveTo(fromX, midY);
          ctx.lineTo(targetX, midY);
          ctx.stroke();
          ctx.fillRect(targetX - 3, midY - 3, 6, 6);
        } else if (beat.intent === 'cast') {
          ctx.strokeStyle = p.cyan;
          const r = 10 + localPhase * 3;
          ctx.beginPath();
          ctx.moveTo(targetX, midY - r); ctx.lineTo(targetX + r, midY);
          ctx.lineTo(targetX, midY + r); ctx.lineTo(targetX - r, midY);
          ctx.closePath(); ctx.stroke();
        } else if (beat.intent === 'shield' || beat.intent === 'heal') {
          ctx.strokeStyle = p.cyan;
          ctx.strokeRect(fromX - 10, midY - 14, 20, 28);
        } else if (beat.intent === 'stealth') {
          ctx.strokeStyle = p.cyan;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.arc(targetX, midY, 10 + localPhase * 3, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (beat.intent === 'observe') {
          const br = 8 + localPhase * 2;
          ctx.strokeStyle = p.gold;
          ctx.beginPath();
          ctx.moveTo(targetX - br, midY - br + 4); ctx.lineTo(targetX - br, midY - br); ctx.lineTo(targetX - br + 4, midY - br);
          ctx.moveTo(targetX + br - 4, midY - br); ctx.lineTo(targetX + br, midY - br); ctx.lineTo(targetX + br, midY - br + 4);
          ctx.moveTo(targetX - br, midY + br - 4); ctx.lineTo(targetX - br, midY + br); ctx.lineTo(targetX - br + 4, midY + br);
          ctx.moveTo(targetX + br - 4, midY + br); ctx.lineTo(targetX + br, midY + br); ctx.lineTo(targetX + br, midY + br - 4);
          ctx.stroke();
        } else if (beat.intent === 'social') {
          const dir = beat.side === 'ally' ? 1 : -1;
          ctx.strokeStyle = p.gold;
          for (let wv = 0; wv < 2; wv++) {
            const rr = 8 + (localPhase + wv * 2) * 3;
            ctx.beginPath();
            ctx.arc(fromX + dir * 8, midY - 4, rr, dir > 0 ? -0.75 : Math.PI - 0.75, dir > 0 ? 0.75 : Math.PI + 0.75);
            ctx.stroke();
          }
        } else {
          ctx.fillRect(targetX - 4, midY - 4, 8, 8);
        }

        // 浮空数值 / 结果提示
        ctx.font = '800 10px monospace';
        ctx.textAlign = 'center';
        const popY = midY - 14 - localPhase * 3;
        if (beat.outcome === 'fumble') {
          ctx.fillStyle = p.foe;
          ctx.fillText('✕ FUMBLE', fromX, popY);
        } else if (beat.outcome === 'miss') {
          ctx.fillStyle = '#9ec4ac';
          ctx.fillText('MISS', targetX, popY);
        } else if (beat.intent === 'heal') {
          ctx.fillStyle = p.accent;
          ctx.fillText(beat.dmgNum > 0 ? `+${beat.dmgNum}` : '✚ HEAL', fromX, popY);
        } else if (beat.intent === 'shield' && beat.dmgNum === 0) {
          ctx.fillStyle = p.cyan;
          ctx.fillText('🛡 GUARD', fromX, popY);
        } else if (beat.dmgNum > 0) {
          ctx.fillStyle = beat.outcome === 'crit' ? p.gold : fxCol;
          ctx.fillText(`${beat.outcome === 'crit' ? '✦' : ''}-${beat.dmgNum}`, targetX, popY);
        } else {
          ctx.fillStyle = fxCol;
          ctx.fillText(beat.outcome === 'crit' ? 'CRIT!' : 'HIT', targetX, popY);
        }
        ctx.restore();
      } else if (scene.kind === 'check') {
        const cx = Math.round(w * 0.5);
        const ok = beat.outcome !== 'miss' && beat.outcome !== 'fumble';
        const mainCol = beat.outcome === 'crit' ? p.gold : (ok ? p.accent : p.foe);
        const phase4 = frame % 4;
        const sdChk = scene.seed || 1;
        ctx.save();
        ctx.strokeStyle = mainCol;
        ctx.fillStyle = mainCol;
        ctx.lineWidth = 2;

        // R-3: 非战检定按 beat.intent + seed 动态组合差异化 HD-2D 像素印记
        if (beat.intent === 'stealth') {
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.arc(cx, midY, 10 + phase4 * 3, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          for (let i = 0; i < 4; i++) {
            const dx = cx - 22 + ((i * 12 + frame * 4 + (sdChk % 7)) % 44);
            ctx.fillRect(dx, midY + 12 + ((i % 2) * 2), 4, 2);
          }
        } else if (beat.intent === 'observe') {
          const br = 12 + phase4 * 2;
          ctx.beginPath();
          ctx.moveTo(cx - br, midY - br + 5); ctx.lineTo(cx - br, midY - br); ctx.lineTo(cx - br + 5, midY - br);
          ctx.moveTo(cx + br - 5, midY - br); ctx.lineTo(cx + br, midY - br); ctx.lineTo(cx + br, midY - br + 5);
          ctx.moveTo(cx - br, midY + br - 5); ctx.lineTo(cx - br, midY + br); ctx.lineTo(cx - br + 5, midY + br);
          ctx.moveTo(cx + br - 5, midY + br); ctx.lineTo(cx + br, midY + br); ctx.lineTo(cx + br, midY + br - 5);
          ctx.stroke();
          const scanY = midY - br + 4 + ((frame * 4 + (sdChk % 5)) % Math.max(6, br * 2 - 6));
          ctx.fillStyle = p.cyan;
          ctx.fillRect(cx - br + 3, scanY, br * 2 - 6, 2);
        } else if (beat.intent === 'social') {
          for (let wv = 0; wv < 2; wv++) {
            const rr = 10 + ((phase4 + wv * 2) % 6) * 3;
            ctx.beginPath();
            ctx.arc(cx - 10, midY, rr, -0.8, 0.8);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(cx + 10, midY, rr, Math.PI - 0.8, Math.PI + 0.8);
            ctx.stroke();
          }
          ctx.fillStyle = p.gold;
          ctx.fillRect(cx - 2, midY - 12 - phase4, 4, 4);
        } else if (beat.intent === 'cast') {
          const r = 12 + phase4 * 2;
          ctx.beginPath();
          ctx.moveTo(cx, midY - r); ctx.lineTo(cx + r, midY);
          ctx.lineTo(cx, midY + r); ctx.lineTo(cx - r, midY);
          ctx.closePath(); ctx.stroke();
          const r2 = Math.max(5, r - 6);
          ctx.strokeStyle = p.cyan;
          ctx.strokeRect(cx - r2, midY - r2, r2 * 2, r2 * 2);
        } else if (beat.intent === 'slash' || beat.intent === 'pierce') {
          if (beat.intent === 'slash') {
            ctx.beginPath();
            ctx.arc(cx, midY, 14 + phase4 * 2, -1.1, 1.0);
            ctx.stroke();
          } else {
            ctx.beginPath();
            ctx.moveTo(cx - 20, midY); ctx.lineTo(cx + 16 + phase4 * 2, midY);
            ctx.stroke();
            ctx.fillRect(cx + 14 + phase4 * 2, midY - 3, 6, 6);
          }
        } else if (beat.intent === 'shield' || beat.intent === 'heal') {
          ctx.strokeStyle = p.cyan;
          ctx.strokeRect(cx - 12, midY - 14, 24, 28);
          ctx.fillStyle = mainCol;
          ctx.fillRect(cx - 2, midY - 6 - phase4, 4, 12);
          ctx.fillRect(cx - 6, midY - 2 - phase4, 12, 4);
        } else {
          const r = 11 + phase4 * 2;
          ctx.strokeRect(cx - r, midY - r, r * 2, r * 2);
          if ((sdChk & 1) === 1) {
            ctx.fillRect(cx - 3, midY - 3, 6, 6);
          }
        }

        ctx.font = '800 10px monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = mainCol;
        ctx.fillText(beat.outcome === 'crit' ? '✦ CRIT SUCCESS' : (beat.outcome === 'fumble' ? '✕ FUMBLE' : (ok ? '✓ SUCCESS' : '✕ FAILED')), cx, 18);
        ctx.restore();
      } else if (scene.kind === 'loot' || scene.kind === 'lvup') {
        if (frame >= 4) {
          const sprH = w < 290 ? 36 : 48;
          const halfSpr = Math.round(sprH / 2);
          const cx = Math.round(w * 0.62) + halfSpr;
          ctx.save();
          const beam = ctx.createLinearGradient(cx, 0, cx, h);
          beam.addColorStop(0, 'rgba(255,204,0,0.0)');
          beam.addColorStop(0.5, scene.meta.isLvUp ? 'rgba(192,132,252,0.45)' : 'rgba(255,204,0,0.42)');
          beam.addColorStop(1, 'rgba(255,204,0,0.0)');
          ctx.fillStyle = beam;
          ctx.fillRect(cx - halfSpr, 0, sprH, h);
          ctx.font = '800 10px monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = p.gold;
          ctx.fillText(scene.meta.isLvUp ? `✦ LV.${scene.meta.toLvl} UP!` : '✦ REWARD!', cx, 18);
          ctx.restore();
        }
      } else if (scene.kind === 'character') {
        const cx = Math.round(w * 0.5);
        const isEnemy = Boolean(scene.meta?.isEnemy);
        const auraCol = isEnemy ? p.foe : p.cyan;
        ctx.save();
        // HD-2D 角色登场聚光灯柱
        const beam = ctx.createLinearGradient(cx, 0, cx, h);
        beam.addColorStop(0, isEnemy ? 'rgba(255,46,85,0.34)' : 'rgba(56,242,255,0.32)');
        beam.addColorStop(0.75, isEnemy ? 'rgba(255,46,85,0.08)' : 'rgba(56,242,255,0.08)');
        beam.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(cx - 14, 0); ctx.lineTo(cx + 14, 0);
        ctx.lineTo(cx + 32, h); ctx.lineTo(cx - 32, h);
        ctx.closePath();
        ctx.fill();

        // 脚底扩散光环
        const ringR = 16 + (frame % 6) * 2;
        ctx.strokeStyle = auraCol;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(cx, Math.round(h * 0.82), ringR, 4.5, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.font = '800 10px monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = isEnemy ? p.foe : p.gold;
        ctx.fillText(isEnemy ? `⚠ ${String(scene.meta?.name || '敌影').slice(0, 10)}` : `✦ ${String(scene.meta?.name || '登场').slice(0, 10)}`, cx, 18);
        ctx.restore();
      }
    }
  });

  // 内置图层 4：HD-2D 景深暗角与漂浮像素光尘
  THEATER_LAYERS.set('builtin_post_hd2d', {
    id: 'builtin_post_hd2d',
    zIndex: 40,
    render(ctx, st, scene) {
      const { w, h, frame } = st;
      const p = scene.palette;
      ctx.fillStyle = 'rgba(255,233,125,0.65)';
      const sd = scene.seed || 1;
      for (let i = 0; i < 6; i++) {
        const mx = (i * 53 + (sd % 37) + frame * (3 + (i % 3))) % w;
        const my = (h - ((i * 19 + ((sd >> 3) % 23) + frame * 3) % h));
        ctx.fillRect(mx, my, 2, 2);
      }
      // 顶部与底部 HD-2D 移轴柔化暗边
      const topVig = ctx.createLinearGradient(0, 0, 0, 14);
      topVig.addColorStop(0, 'rgba(0,0,0,0.55)');
      topVig.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = topVig;
      ctx.fillRect(0, 0, w, 14);

      const botVig = ctx.createLinearGradient(0, h - 14, 0, h);
      botVig.addColorStop(0, 'rgba(0,0,0,0)');
      botVig.addColorStop(1, 'rgba(0,0,0,0.62)');
      ctx.fillStyle = botVig;
      ctx.fillRect(0, h - 14, w, 14);

      // 左侧行动摘要标签（严格按每节拍 6 帧与动作同步切换）
      const postBeatIdx = Math.min(Math.max(0, Math.min(6, scene.beats.length) - 1), Math.floor(frame / 6));
      const curMove = (scene.beats[postBeatIdx] || scene.beats[0])?.move;
      if (curMove) {
        ctx.font = '700 9.5px monospace';
        ctx.fillStyle = p.txt;
        ctx.textAlign = 'left';
        ctx.fillText(`▸ ${String(curMove).slice(0, 14)}`, 6, 13);
      }
    }
  });

  // 视口可见性管理 + 常态暂停/点击播放 + 8fps 有限帧自动休眠（零泄漏·零耗电）
  const activeStageControllers = new Set();
  const stageByCanvas = new WeakMap();
  const activeCustomStages = new Set();
  const customStageByEl = new WeakMap();
  let stageIO = null;
  function ensureStageObserver() {
    if (stageIO || typeof hostWin.IntersectionObserver !== 'function') return stageIO;
    stageIO = new hostWin.IntersectionObserver((entries) => {
      for (const entry of entries) {
        const ctrl = stageByCanvas.get(entry.target);
        if (!ctrl) continue;
        ctrl.visible = entry.isIntersecting;
        if (!ctrl.visible) {
          ctrl.pause();
        } else {
          if (!ctrl.hasPainted || ctrl.needsRealMeasure) ctrl.drawFrame(Boolean(ctrl.needsRealMeasure));
          if (ctrl.wantPlay && !ctrl.finished) ctrl.start();
        }
      }
    }, { threshold: 0.05 });
    return stageIO;
  }

  function mountBuiltInTheater(stage, kind, parsed, extra = {}) {
    const scene = buildTheaterScene(kind, parsed, extra);
    const cv = el('canvas', 'pixel-stage-canvas');
    const autoPlay = Boolean(PREFS.theaterAutoPlay);
    const badge = el('span', 'pixel-stage-badge', autoPlay ? 'HD-2D ▶' : 'HD-2D ▶ 播放动画');
    stage.append(cv, badge);

    // 严格每节拍 6 帧（最多 6 节拍 = 36 帧），彻底消除多行动相移
    const activeBeats = Math.max(1, Math.min(6, scene.beats.length));
    const totalFrames = Math.max(12, activeBeats * 6);
    // 常态暂停停在高光关键帧（命中/闪避/开箱光柱/角色聚光灯定格），点击后从第 0 帧完整播放
    const previewFrame = (kind === 'loot' || kind === 'lvup' || kind === 'character') ? 5 : 2;
    const io = ensureStageObserver();

    const ctrl = {
      canvas: cv,
      frame: autoPlay ? 0 : Math.min(previewFrame, totalFrames - 1),
      totalFrames,
      timer: null,
      visible: !io,
      mounted: false,
      hasPainted: false,
      needsRealMeasure: false,
      wantPlay: autoPlay,
      finished: !autoPlay,
      cachedW: 0,
      cachedH: 0,
      cachedDpr: 0,
      cachedLayers: null,
      cachedLayersVer: -1,
      invalidateLayout() {
        ctrl.cachedW = 0;
        ctrl.cachedH = 0;
        ctrl.cachedDpr = 0;
        ctrl.needsRealMeasure = true;
      },
      drawFrame(forceMeasure = false) {
        if (!cv.isConnected) { ctrl.destroy(); return; }
        const ctx = cv.getContext('2d', { alpha: false });
        if (!ctx) return;
        // R-2/R-3: 缓存真实画布尺寸与排序后图层；零宽兜底绘帧不锁死 hasPainted，待进入真实视口后自动重测防发虚
        let w = ctrl.cachedW, h = ctrl.cachedH, dpr = ctrl.cachedDpr;
        let measuredReal = Boolean(w && h && dpr);
        if (forceMeasure || !w || !h || !dpr) {
          const rect = cv.getBoundingClientRect();
          dpr = Math.min(hostWin.devicePixelRatio || 1, 2);
          if (rect.width > 0 && rect.height > 0) {
            w = Math.max(180, Math.round(rect.width));
            h = Math.max(88, Math.round(rect.height));
            ctrl.cachedW = w;
            ctrl.cachedH = h;
            ctrl.cachedDpr = dpr;
            ctrl.needsRealMeasure = false;
            measuredReal = true;
          } else {
            w = 280;
            h = 96;
            ctrl.needsRealMeasure = true;
            measuredReal = false;
          }
        }
        const targetBufW = Math.round(w * dpr);
        const targetBufH = Math.round(h * dpr);
        if (cv.width !== targetBufW || cv.height !== targetBufH) {
          cv.width = targetBufW;
          cv.height = targetBufH;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.imageSmoothingEnabled = false;

        if (!ctrl.cachedLayers || ctrl.cachedLayersVer !== PixelTheaterHook.version) {
          ctrl.cachedLayers = [...THEATER_LAYERS.values()]
            .filter(l => (!l.kinds || l.kinds.includes(kind)) && (!l.match || l.match(scene)))
            .sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
          ctrl.cachedLayersVer = PixelTheaterHook.version;
        }
        const st = { w, h, frame: ctrl.frame, totalFrames: ctrl.totalFrames, isPaused: !ctrl.timer };
        for (const layer of ctrl.cachedLayers) {
          try { layer.render(ctx, st, scene); } catch (_) {}
        }
        ctrl.hasPainted = measuredReal;
      },
      start() {
        if (ctrl.timer || !cv.isConnected || !ctrl.visible) return;
        ctrl.wantPlay = true;
        ctrl.finished = false;
        badge.textContent = 'HD-2D ⏸ 播放中';
        ctrl.drawFrame();
        ctrl.timer = setInterval(() => {
          if (!cv.isConnected) { ctrl.destroy(); return; }
          if (!ctrl.visible) { ctrl.pause(); return; }
          ctrl.frame += 1;
          if (ctrl.frame >= ctrl.totalFrames) {
            ctrl.frame = ctrl.totalFrames - 1;
            ctrl.drawFrame();
            ctrl.finished = true;
            ctrl.wantPlay = false;
            badge.textContent = 'HD-2D ↻ 重播';
            ctrl.pause();
            return;
          }
          ctrl.drawFrame();
        }, 125); // 8 FPS 复古像素帧率，省电且流畅
      },
      pause() {
        if (ctrl.timer) { clearInterval(ctrl.timer); ctrl.timer = null; }
        if (!ctrl.finished && badge.isConnected) badge.textContent = 'HD-2D ▶ 继续';
      },
      replay() {
        if (ctrl.timer) {
          ctrl.wantPlay = false;
          ctrl.pause();
          return;
        }
        if (!ctrl.finished && ctrl.frame > 0) {
          ctrl.visible = true;
          ctrl.start();
          return;
        }
        ctrl.frame = 0;
        ctrl.finished = false;
        ctrl.visible = true;
        ctrl.start();
      },
      onMounted() {
        if (ctrl.mounted || !cv.isConnected) return;
        ctrl.mounted = true;
        if (io) io.observe(cv);
        if (ctrl.hasPainted) return;
        if (!io) {
          if (autoPlay) ctrl.start();
          else ctrl.drawFrame();
          return;
        }
        const r = cv.getBoundingClientRect();
        const vh = hostWin.innerHeight || 800;
        if (r.height > 0 && r.bottom >= -40 && r.top <= vh + 40) {
          ctrl.visible = true;
          if (autoPlay) ctrl.start();
          else ctrl.drawFrame();
        } else if (r.height > 0 && !autoPlay) {
          ctrl.drawFrame();
        }
      },
      destroy() {
        if (ctrl.timer) { clearInterval(ctrl.timer); ctrl.timer = null; }
        activeStageControllers.delete(ctrl);
        try { stageIO?.unobserve(cv); } catch (_) {}
        stageByCanvas.delete(cv);
        // 主动释放移动端 WebView Canvas 显存缓冲，防百层长局白屏
        try { cv.width = 0; cv.height = 0; } catch (_) {}
      }
    };

    stageByCanvas.set(cv, ctrl);
    activeStageControllers.add(ctrl);
    stage.addEventListener('click', () => ctrl.replay());
    // rAF 兜底：若外层容器未使用 mountShadowContent，仍确保挂载后自动激活首帧与视口观察
    hostWin.requestAnimationFrame(() => {
      if (!cv.isConnected) { ctrl.destroy(); return; }
      ctrl.onMounted();
    });
  }

  function maybeCreateStage(kind, parsed, extra = {}) {
    if (!PREFS.enablePixelTheater) return null;
    if (PixelTheaterHook.hasCustom && typeof PixelTheaterHook.mount === 'function') {
      const stage = el('div', 'pixel-stage-slot');
      let ret = null;
      try { ret = PixelTheaterHook.mount(stage, kind, parsed, buildTheaterScene(kind, parsed, extra)); } catch (_) {}
      const cleanupFn = typeof ret === 'function'
        ? ret
        : (ret && typeof ret.destroy === 'function' ? () => ret.destroy() : null);
      const customCtrl = {
        stage,
        destroy() {
          activeCustomStages.delete(customCtrl);
          customStageByEl.delete(stage);
          if (cleanupFn) { try { cleanupFn(); } catch (_) {} }
          // 兜底释放外挂剧场内所有 canvas 显存缓冲，杜绝移动端长局白屏
          for (const cv of stage.querySelectorAll('canvas')) {
            try { cv.width = 0; cv.height = 0; } catch (_) {}
          }
        }
      };
      customStageByEl.set(stage, customCtrl);
      activeCustomStages.add(customCtrl);
      return stage;
    }
    const stage = el('div', 'pixel-stage-slot');
    mountBuiltInTheater(stage, kind, parsed, extra);
    return stage;
  }

/* ===== MODULE: 05-slot-card-renderers.js ===== */
  /* ==================== 6. 3 大内置槽位渲染器（轻量Delta + 局部刷新HUD） ==================== */
  function renderFoldedBar(shadow, label, onExpand) {
    const bar = el('div', 'folded', null, [
      el('span', null, `▸ ${label}（已收起 · 点击展开）`),
      el('span', 'pill y', '展开')
    ]);
    bar.addEventListener('click', onExpand);
    mountShadowContent(shadow, bar);
  }

  function buildTurnDeltaEl(td, floorId = null, extraStage = null) {
    if (!PREFS.enableLoot || !isObj(td)) return null;
    const isLvUp = td.mode === 'lvup' || Boolean(td.levelUp);
    const title = td.title || (isLvUp ? '升级晋升' : '收益结算');
    const body = el('div', 'body');
    const stage = maybeCreateStage(isLvUp ? 'lvup' : (td.mode || 'loot'), td, { floorId, ...(isObj(extraStage) ? extraStage : {}) });
    if (stage) body.appendChild(stage);

    if (isObj(td.levelUp)) {
      const lu = td.levelUp;
      const gainBits = [];
      if (lu.pb) gainBits.push(`PB+${lu.pb}`);
      if (lu.hpGain > 0) gainBits.push(`MaxHP+${lu.hpGain}`);
      if (lu.mpGain > 0) gainBits.push(`MaxMP+${lu.mpGain}`);
      body.appendChild(el('div', 'row gold', null, [
        el('div', 'row-top', null, [
          el('span', null, `✦ LV.${lu.fromLvl} → LV.${lu.toLvl}`),
          gainBits.length ? el('span', 'pill v', gainBits.join(' · ')) : null
        ])
      ]));
    }

    const pills = [];
    if (typeof td.expDelta === 'number' && td.expDelta > 0) pills.push(el('span', 'pill v', `EXP +${td.expDelta}`));
    if (typeof td.goldDelta === 'number' && td.goldDelta !== 0) {
      pills.push(el('span', td.goldDelta > 0 ? 'pill y' : 'pill r', `GOLD ${td.goldDelta > 0 ? '+' : ''}${td.goldDelta}`));
    }
    if (pills.length) body.appendChild(el('div', 'pills', null, pills));

    if (Array.isArray(td.itemsGained)) {
      td.itemsGained.forEach(it => body.appendChild(el('div', 'row gold', null, [el('div', 'sub', `+ ${it.name}${it.delta > 1 ? ` ×${it.delta}` : ''}`)])));
    }
    if (Array.isArray(td.itemsLost)) {
      td.itemsLost.forEach(it => body.appendChild(el('div', 'row muted', null, [el('div', 'sub', `- ${it.name}${it.delta > 1 ? ` ×${it.delta}` : ''}`)])));
    }

    const shell = el('div', 'shell', null, [
      el('div', 'head', null, [
        el('span', 'title', null, [el('span', 'gem'), hostDoc.createTextNode(`✦ ${title}`)]),
        el('span', isLvUp ? 'pill v' : 'pill y', isLvUp ? 'LEVEL UP' : 'SETTLEMENT')
      ]),
      body
    ]);
    return el('div', isLvUp ? 'frame lvup' : 'frame', null, [shell]);
  }

  function buildFoldedDeltaEl(td, onExpand) {
    const isLvUp = td.mode === 'lvup' || Boolean(td.levelUp);
    const title = td.title || (isLvUp ? '升级晋升' : '收益结算');
    const bar = el('div', 'folded', null, [
      el('span', null, `▸ ✦ ${title}（已收起 · 点击展开）`),
      el('span', isLvUp ? 'pill v' : 'pill y', '展开')
    ]);
    bar.addEventListener('click', onExpand);
    return bar;
  }

  async function renderHudCard(shadow, ctx) {
    const reqId = (shadow._mvuReqId || 0) + 1;
    shadow._mvuReqId = reqId;
    const showHud = PREFS.enableHud && ctx.depth <= PREFS.hudMaxDepth;
    const wantDelta = PREFS.enableLoot && (!ctx.isFallback || ctx.floorId > 0);

    if (!showHud && !wantDelta) {
      shadow._mvuDataHash = '';
      shadow._mvuRenderSig = '';
      if (shadow.childNodes.length > 0) clearShadowSafe(shadow);
      return;
    }

    const deltaFoldBit = (ctx.depth > PREFS.panelMaxDepth && !shadow._mvuDeltaExpanded) ? 1 : 0;
    const theaterBit = PREFS.enablePixelTheater ? (PREFS.theaterAutoPlay ? 2 : 1) : 0;
    const preRenderSig = `${ctx.floorId}|${ctx.raw}|${globalStatVer}|${floorStatVer.get(ctx.floorId) || 0}|${PREFS.theme}|${showHud ? 1 : 0}|${wantDelta ? 1 : 0}|${deltaFoldBit}|${theaterBit}|${PixelTheaterHook.version}`;
    if (shadow._mvuRenderSig === preRenderSig) return;

    // 轻量快速路径：历史楼层不需要渲染 HUD，仅查询轻量 turnDelta；已确认无结算的历史层直接命中空缓存防百层重扫风暴
    if (!showHud && wantDelta) {
      if (knownEmptyDeltaFloors.has(ctx.floorId)) {
        shadow._mvuRenderSig = preRenderSig;
        shadow._mvuDataHash = '';
        if (shadow.childNodes.length > 0) clearShadowSafe(shadow);
        return;
      }
      const td = await CoreBridge.getTurnDelta(ctx.floorId);
      if (shadow._mvuReqId !== reqId) return;
      shadow._mvuRenderSig = preRenderSig;
      if (!isObj(td)) {
        if (ctx.depth >= 2) knownEmptyDeltaFloors.add(ctx.floorId);
        shadow._mvuDataHash = '';
        if (shadow.childNodes.length > 0) clearShadowSafe(shadow);
        return;
      }
      knownEmptyDeltaFloors.delete(ctx.floorId);
      const dataHash = fnv1a(`${PREFS.theme}|0|1|${deltaFoldBit}|${theaterBit}|${ctx.depth}|${PREFS.panelMaxDepth}|${PixelTheaterHook.version}|${JSON.stringify(td)}`);
      if (shadow._mvuDataHash === dataHash) return;
      shadow._mvuDataHash = dataHash;

      const drawDeltaOnly = () => {
        const node = (ctx.depth > PREFS.panelMaxDepth && !shadow._mvuDeltaExpanded)
          ? buildFoldedDeltaEl(td, () => {
              shadow._mvuDeltaExpanded = true;
              shadow._mvuDataHash = '';
              shadow._mvuRenderSig = '';
              drawDeltaOnly();
            })
          : buildTurnDeltaEl(td, ctx.floorId, { mesEl: ctx.mesEl });
        if (node) mountShadowContent(shadow, node);
        else clearShadowSafe(shadow);
      };
      drawDeltaOnly();
      return;
    }

    const vm = await CoreBridge.getViewModel(ctx.floorId);
    if (shadow._mvuReqId !== reqId) return;
    if (!vm) {
      shadow._mvuDataHash = '';
      shadow._mvuRenderSig = '';
      if (!showHud || ctx.isFallback || (isGenerating && ctx.depth === 0)) {
        clearShadowSafe(shadow);
        return;
      }
      // 直连核心引擎时，生成结束 1.5s 静默等待 stat_updated 回调，彻底消除灰条跳动闪烁
      if (CoreBridge.isConnected() && ctx.depth === 0 && (Date.now() - lastGenEndTs) < 1500) {
        clearShadowSafe(shadow);
        scheduleWaitFallbackScan(Math.max(100, 1550 - (Date.now() - lastGenEndTs)));
        return;
      }
      const wait = el('div', 'folded', null, [
        el('span', null, `⏳ 第 ${ctx.floorId} 楼状态更新中…`),
        el('span', 'pill y', '刷新')
      ]);
      wait.addEventListener('click', () => { shadow._mvuRenderSig = ''; renderHudCard(shadow, ctx); });
      mountShadowContent(shadow, wait);
      return;
    }

    const hasDelta = wantDelta && isObj(vm.turnDelta);
    shadow._mvuRenderSig = preRenderSig;

    const deltaShouldFold = hasDelta && ctx.depth > PREFS.panelMaxDepth && !shadow._mvuDeltaExpanded;
    const hashPayload = JSON.stringify(vm);
    const dataHash = fnv1a(`${PREFS.theme}|1|${hasDelta ? 1 : 0}|${deltaShouldFold ? 1 : 0}|${theaterBit}|${ctx.depth}|${PREFS.hudMaxDepth}|${PREFS.panelMaxDepth}|${PixelTheaterHook.version}|${hashPayload}`);
    if (shadow._mvuDataHash === dataHash) return;
    shadow._mvuDataHash = dataHash;

    const data = isObj(vm.raw) ? vm.raw : {};
    const f = isObj(vm.features) ? vm.features : inferFeatures(data);
    const customRoots = Array.isArray(vm.customRoots) ? vm.customRoots : getCustomRoots(data);
    let activeTab = shadow._mvuHudTab || null;

    const p = isObj(data['主角']) ? data['主角'] : {};
    const combat = isObj(data['战斗']) ? data['战斗'] : {};
    const roleKey = findRoleLevelKey(p);
    const hasRoleLvl = Boolean(roleKey && p[roleKey]);

    const headPills = [];
    const timeLabel = `${vm.atmosphere?.icon || ''} ${vm.time || ''}`.trim();
    if (timeLabel) headPills.push(el('span', 'pill', timeLabel));
    if (f.hasGold) headPills.push(el('span', 'pill y', `G ${p['金钱'] ?? 0}`));

    const head = el('div', 'head', null, [
      el('span', 'title', null, [el('span', 'gem'), hostDoc.createTextNode(vm.loc || '未知区域')]),
      headPills.length ? el('div', 'pills', null, headPills) : null
    ]);

    const meterPills = [];
    if (vm.inWar) meterPills.push(el('span', 'pill r', '⚔ 交锋'));
    if (f.hasHp) {
      const hp = Number(p['生命值'] ?? 0);
      const maxHp = Math.max(1, Number(p['最大生命值'] ?? hp) || 1);
      const hpPct = pct(hp, maxHp);
      meterPills.push(el('span', `pill ${hpPct <= 30 ? 'r' : (hpPct <= 60 ? 'y' : 'g')}`, `HP ${hp}/${maxHp}`));
    }
    if (f.hasMp) {
      const mp = Number(p['精力或法力'] ?? 0);
      const maxMp = Math.max(1, Number(p['最大精力或法力'] ?? mp) || 1);
      meterPills.push(el('span', 'pill c', `MP ${mp}/${maxMp}`));
    }
    if (vm.shield !== null && vm.shield !== undefined) meterPills.push(el('span', 'pill c', `🛡${vm.shield}`));
    if (f.hasAc) meterPills.push(el('span', 'pill y', `AC ${vm.ac}`));
    if (Array.isArray(vm.extraMeters)) {
      vm.extraMeters.forEach(em => {
        const lowBase = em.isBaseline && pct(em.cur, em.max) <= 30;
        meterPills.push(el('span', `pill ${lowBase ? 'r' : 'v'}`, `${em.displayName || em.name} ${em.cur}/${em.max}`));
      });
    }

    const nameText = `${hasRoleLvl ? `LV.${vm.lvl} ` : ''}${p['姓名'] || p['名称'] || '主角'}`;
    const vitals = el('div', 'body', null, [
      el('div', 'row-top', null, [
        el('span', null, nameText),
        meterPills.length ? el('div', 'pills', null, meterPills) : null
      ])
    ]);

    // 万用底座补齐：收集「主角」容器内未被顶栏/装备/血蓝/成对进度条展示的其他标量字段（如职业/身份/信用点/声望等）
    const handledProtagKeys = new Set([
      '姓名', '名称', '生命值', '最大生命值', 'HP', '精力或法力', '最大精力或法力', '精力', '法力', 'MP', 'SP',
      '护甲等级AC', 'AC', '异常DC', '熟练加值', '金钱', '经验值', '当前武器', '当前防具'
    ]);
    if (Array.isArray(vm.extraMeters)) {
      vm.extraMeters.forEach(em => {
        if (!em || !em.name) return;
        handledProtagKeys.add(em.name);
        const bases = em.displayName && em.displayName !== em.name ? [em.name, em.displayName] : [em.name];
        bases.forEach(base => {
          handledProtagKeys.add(`最大${base}`);
          handledProtagKeys.add(`${base}上限`);
          handledProtagKeys.add(`Max${base}`);
          handledProtagKeys.add(`max${base}`);
          handledProtagKeys.add(`max_${base}`);
        });
      });
    }
    const extraProtagFields = [];
    for (const [pk, pv] of Object.entries(p)) {
      if (handledProtagKeys.has(pk) || pv === null || pv === undefined) continue;
      const txt = isObj(pv) ? JSON.stringify(pv) : String(pv).trim();
      if (txt) extraProtagFields.push([pk, txt]);
    }

    const tabs = [];
    if (vm.inWar || f.hasQuests || vm.objective) tabs.push(['world', vm.inWar ? '⚔战局' : '🗺局势']);
    if (f.hasExp || f.hasAttrs || f.hasBuffs || f.hasDc || extraProtagFields.length > 0) tabs.push(['unit', vm.hasDebuff ? '◈属性!' : '◈属性']);
    if (f.hasBag || f.hasEquip) tabs.push(['bag', `🎒行囊(${Object.keys(data['道具'] || {}).length})`]);
    if (f.hasSkills) tabs.push(['skill', `❖技能(${Object.keys(data['技能'] || {}).length})`]);
    if (f.hasRoles) tabs.push(['npc', `♟档案(${Object.keys(data['角色'] || {}).length})`]);
    customRoots.forEach(crKey => {
      tabs.push([`custom:${crKey}`, `✦${crKey}(${Object.keys(data[crKey] || {}).length})`]);
    });

    if (activeTab && !tabs.some(([k]) => k === activeTab)) {
      activeTab = null;
      shadow._mvuHudTab = null;
    }

    // 局部刷新抽屉：切页签时仅更新 drawer 与按钮 active 类，不销毁整棵 HUD DOM
    const drawer = el('div', 'body');
    drawer.style.display = activeTab ? 'flex' : 'none';
    const railBtns = new Map();

    const updateDrawerOnly = () => {
      for (const [k, btn] of railBtns.entries()) {
        btn.classList.toggle('active', activeTab === k);
      }
      if (!activeTab) {
        drawer.style.display = 'none';
        drawer.replaceChildren();
        return;
      }
      drawer.style.display = 'flex';
      // R-E: 抽屉条目直接按分组推入数组，杜绝同名 Buff（如力量/敏捷/DC）或同名道具覆盖基础属性显示
      const flatEntries = [];
      const pushEntries = (obj, labelPrefix = '', rowClsFn = null) => {
        if (!isObj(obj)) return;
        for (const [ek, ev] of Object.entries(obj)) {
          if (isObj(ev)) {
            for (const [sk, sv] of Object.entries(ev)) {
              const txt = isObj(sv) ? JSON.stringify(sv) : String(sv);
              flatEntries.push([`${labelPrefix}${ek} · ${sk}`, txt, rowClsFn ? rowClsFn(sk, txt) : '']);
            }
          } else {
            const txt = String(ev);
            flatEntries.push([`${labelPrefix}${ek}`, txt, rowClsFn ? rowClsFn(ek, txt) : '']);
          }
        }
      };

      if (activeTab === 'world') {
        if (vm.inWar) {
          pushEntries(combat);
        } else {
          if (vm.objective) flatEntries.push(['当前目标', vm.objective, 'gold']);
          pushEntries(data['任务']);
        }
      } else if (activeTab === 'unit') {
        if (f.hasExp) flatEntries.push(['EXP', `${vm.exp}/${vm.nextExp} (${vm.expPct}%)`, 'gold']);
        if ('熟练加值' in p) flatEntries.push(['PB', `+${vm.pb}`, '']);
        if (f.hasDc) flatEntries.push(['DC', String(vm.dc), '']);
        extraProtagFields.forEach(([pk, pv]) => flatEntries.push([pk, pv, '']));
        if (f.hasAttrs) pushEntries(data['属性']);
        if (f.hasBuffs) pushEntries(data['状态Buff'], '✦ ', (_k, v) => (/[（(]\s*负面\s*[）)]/.test(v) ? 'foe' : 'gold'));
      } else if (activeTab === 'bag') {
        if ('当前武器' in p) flatEntries.push(['武器', String(p['当前武器']), 'gold']);
        if ('当前防具' in p) flatEntries.push(['防具', String(p['当前防具']), 'gold']);
        pushEntries(data['道具']);
      } else if (activeTab === 'skill') {
        pushEntries(data['技能']);
      } else if (activeTab === 'npc') {
        pushEntries(data['角色']);
      } else if (activeTab.startsWith('custom:')) {
        pushEntries(data[activeTab.slice(7)]);
      }

      const frag = hostDoc.createDocumentFragment();
      if (!flatEntries.length) frag.appendChild(el('div', 'sub', '（暂无记录）'));
      else flatEntries.forEach(([ek, evText, rowCls]) => {
        frag.appendChild(el('div', rowCls ? `row ${rowCls}` : 'row', null, [
          el('div', 'row-top', null, [el('span', null, ek)]),
          el('div', 'sub', evText)
        ]));
      });
      drawer.replaceChildren(frag);
    };

    let rail = null;
    if (tabs.length > 0) {
      rail = el('div', 'cmd-rail');
      tabs.forEach(([k, lbl]) => {
        const b = el('button', `cmd-btn${activeTab === k ? ' active' : ''}`, lbl);
        b.type = 'button';
        b.addEventListener('click', () => {
          activeTab = activeTab === k ? null : k;
          shadow._mvuHudTab = activeTab;
          updateDrawerOnly();
        });
        railBtns.set(k, b);
        rail.appendChild(b);
      });
    }
    if (activeTab) updateDrawerOnly();

    const atmoId = vm.atmosphere?.id || (vm.inWar ? 'war' : 'day');
    const shell = el('div', 'shell', null, [head, vitals, rail, drawer]);
    const hudFrame = el('div', `frame atmo-${atmoId}${vm.inWar ? ' war' : ''}`, null, [shell]);

    let deltaSlot = null;
    if (hasDelta) {
      deltaSlot = el('div');
      const mountDelta = () => {
        const node = (ctx.depth > PREFS.panelMaxDepth && !shadow._mvuDeltaExpanded)
          ? buildFoldedDeltaEl(vm.turnDelta, () => {
              shadow._mvuDeltaExpanded = true;
              shadow._mvuDataHash = '';
              shadow._mvuRenderSig = '';
              mountDelta();
            })
          : buildTurnDeltaEl(vm.turnDelta, ctx.floorId, { atmo: atmoId, loc: vm.loc, mesEl: ctx.mesEl });
        destroyStagesIn(deltaSlot);
        if (node) { deltaSlot.replaceChildren(node); activateStagesIn(deltaSlot); }
      };
      mountDelta();
    }

    const wrap = deltaSlot ? el('div', 'hud-stack', null, [deltaSlot, hudFrame]) : hudFrame;
    mountShadowContent(shadow, wrap);
  }

  function renderFightCard(shadow, ctx) {
    if (!PREFS.enableFight) { clearShadowSafe(shadow); return; }
    const d = parseFightData(ctx.raw);
    const isSettle = Boolean(d.isSettlement && !d.isCheck && d.actions.length === 0);
    const shortTitle = isSettle
      ? `结算 · ${d.topic || '重要变动'}`
      : (d.isCheck ? `检定 · ${d.topic || '技能判定'}` : `战斗 · ${d.round || '交锋'}`);
    if (ctx.depth > PREFS.panelMaxDepth && !shadow._mvuFightExpanded) {
      return renderFoldedBar(shadow, `${isSettle ? '✦' : '⚔'} ${shortTitle}`, () => {
        shadow._mvuFightExpanded = true;
        if (shadow.host) shadow.host.dataset.mvuHash = '';
        renderFightCard(shadow, ctx);
      });
    }

    const body = el('div', 'body');
    const stageKind = isSettle ? 'loot' : (d.isCheck ? 'check' : 'combat');
    const stage = maybeCreateStage(stageKind, d, { floorId: ctx.floorId, mesEl: ctx.mesEl, atmo: ctx.env?.atmo, loc: ctx.env?.loc, heroRole: ctx.env?.heroRole });
    if (stage) body.appendChild(stage);

    let hasRenderedRows = false;
    if (isSettle) {
      d.changes.forEach(ch => {
        body.appendChild(el('div', 'row gold', null, [
          el('div', 'row-top', null, [el('span', null, '▸ 变动')]),
          el('div', 'sub', ch)
        ]));
        hasRenderedRows = true;
      });
      d.rules.forEach(rl => {
        body.appendChild(el('div', 'row', null, [
          el('div', 'row-top', null, [el('span', null, '▸ 规则')]),
          el('div', 'sub', rl)
        ]));
        hasRenderedRows = true;
      });
      if (d.effect) {
        body.appendChild(el('div', 'row gold', null, [el('div', 'sub', d.effect)]));
        hasRenderedRows = true;
      }
      if (d.settlement) {
        body.appendChild(el('div', 'row gold', null, [
          el('div', 'row-top', null, [el('span', null, '▸ 结算')]),
          el('div', 'sub', d.settlement)
        ]));
        hasRenderedRows = true;
      }
    } else if (d.isCheck && d.actions.length === 0) {
      const checkList = (Array.isArray(d.checks) && d.checks.length > 0)
        ? d.checks
        : ((d.formula || d.result || d.effect) ? [{ topic: d.topic, formula: d.formula, result: d.result, effect: d.effect }] : []);
      checkList.forEach((ck, cIdx) => {
        if (ck.formula || ck.result) {
          const ckOutcome = classifyOutcome(ck.result, ck.formula);
          const ckPillCls = ckOutcome === 'crit' ? 'y' : ((ckOutcome === 'miss' || ckOutcome === 'fumble') ? 'r' : 'g');
          body.appendChild(el('div', 'row', null, [
            el('div', 'row-top', null, [
              el('span', null, ck.topic || (checkList.length > 1 ? `检定 #${cIdx + 1}` : (d.topic || '检定算式'))),
              el('span', `pill ${ckPillCls}`, ck.result || '结算')
            ]),
            ck.formula ? el('div', 'sub', ck.formula) : null
          ]));
          hasRenderedRows = true;
        }
        if (ck.effect) {
          body.appendChild(el('div', 'row gold', null, [el('div', 'sub', ck.effect)]));
          hasRenderedRows = true;
        }
      });
      d.rules.forEach(rl => {
        body.appendChild(el('div', 'row', null, [
          el('div', 'row-top', null, [el('span', null, '▸ 规则')]),
          el('div', 'sub', rl)
        ]));
        hasRenderedRows = true;
      });
    } else {
      d.actions.forEach(a => {
        body.appendChild(el('div', `row${a.side === 'foe' ? ' foe' : ''}`, null, [
          el('div', 'row-top', null, [
            el('span', null, `${a.side === 'foe' ? '▪ 敌: ' : (a.isCompanion ? '▸ 友: ' : '▸ 我: ')}${a.move || '行动'}`),
            (a.result || a.dmg) ? el('span', `pill ${a.side === 'foe' ? 'r' : 'g'}`, `${a.result}${a.dmg ? ' ' + a.dmg : ''}`.trim()) : null
          ]),
          a.roll ? el('div', 'sub', a.roll) : null
        ]));
        hasRenderedRows = true;
      });
      d.statuses.forEach(st => {
        const pVal = (st.hp !== null && st.maxHp !== null) ? pct(st.hp, st.maxHp) : 100;
        const fill = el('div', `fill ${st.side === 'foe' ? 'foe' : (pVal <= 30 ? 'low' : (pVal <= 60 ? 'mid' : ''))}`);
        fill.style.width = `${pVal}%`;
        body.appendChild(el('div', `row${st.side === 'foe' ? ' foe' : ''}`, null, [
          el('div', 'row-top', null, [
            el('span', null, st.name),
            el('span', `pill ${st.side === 'foe' ? 'r' : 'g'}`, `${st.hp !== null ? `HP ${st.hp}/${st.maxHp}` : ''}${st.tag ? ` [${st.tag}]` : ''}`.trim() || '状态')
          ]),
          st.hp !== null ? el('div', 'track', null, [fill]) : null
        ]));
        hasRenderedRows = true;
      });
      if (d.effect) {
        body.appendChild(el('div', 'row gold', null, [el('div', 'sub', d.effect)]));
        hasRenderedRows = true;
      }
      if (d.settlement) {
        body.appendChild(el('div', 'row gold', null, [
          el('div', 'row-top', null, [el('span', null, '▸ 结算')]),
          el('div', 'sub', d.settlement)
        ]));
        hasRenderedRows = true;
      }
      if (d.baseline) {
        body.appendChild(el('div', 'row muted', null, [
          el('div', 'row-top', null, [el('span', null, '▸ 基线')]),
          el('div', 'sub', d.baseline)
        ]));
        hasRenderedRows = true;
      }
    }

    if (!hasRenderedRows && d.rawLines.length > 0) {
      d.rawLines.forEach(line => body.appendChild(el('div', 'row', null, [el('div', 'sub', line)])));
    }

    const headPill = isSettle
      ? el('span', 'pill y', 'SETTLEMENT')
      : (d.init ? el('span', 'pill y', d.init) : el('span', `pill ${d.isCheck ? 'g' : 'r'}`, d.isCheck ? 'CHECK' : 'COMBAT'));
    const shell = el('div', 'shell', null, [
      el('div', 'head', null, [
        el('span', 'title', null, [el('span', 'gem'), hostDoc.createTextNode(shortTitle)]),
        headPill
      ]),
      body
    ]);
    mountShadowContent(shadow, el('div', `frame${(d.isCheck || isSettle) ? '' : ' war'}`, null, [shell]));
  }

  function renderCharCard(shadow, ctx) {
    shadow._mvuSyncRosterBtn = null;
    if (!PREFS.enableCharacter) { clearShadowSafe(shadow); return; }
    const d = parseCharData(ctx.raw);
    if (ctx.depth > PREFS.charMaxDepth && !shadow._mvuCharExpanded) {
      return renderFoldedBar(shadow, `◈ 角色卡：${d.coreName}`, () => {
        shadow._mvuCharExpanded = true;
        if (shadow.host) shadow.host.dataset.mvuHash = '';
        renderCharCard(shadow, ctx);
      });
    }

    const isSaved = isRosterMatched(d.coreName, CoreBridge.getRosterNames());
    const saveBtn = el('button', `btn${isSaved ? ' ok' : ''}`, isSaved ? '↻ 更新并锁定' : '＋ 存入并锁定');
    saveBtn.type = 'button';
    saveBtn.title = '立即存入专属世界书并开启永久保留（删楼回档不移除）';
    const applyRosterBtnState = (rosterNames) => {
      if (!saveBtn.isConnected || saveBtn.disabled) return;
      const savedNow = isRosterMatched(d.coreName, rosterNames);
      if (!savedNow) {
        delete saveBtn.dataset.mvuManualSaved;
        saveBtn.className = 'btn';
        saveBtn.textContent = '＋ 存入并锁定';
        return;
      }
      saveBtn.className = 'btn ok';
      saveBtn.textContent = saveBtn.dataset.mvuManualSaved === '1' ? '✓ 已存并锁定' : '↻ 更新并锁定';
    };
    shadow._mvuSyncRosterBtn = applyRosterBtnState;
    saveBtn.addEventListener('click', async () => {
      if (saveBtn.disabled) return;
      saveBtn.disabled = true;
      saveBtn.textContent = '写入中…';
      try {
        const res = await CoreBridge.saveChar(ctx.raw, { floorId: ctx.floorId, manual: true });
        if (!saveBtn.isConnected) return;
        if (res && res.synced) {
          saveBtn.dataset.mvuManualSaved = '1';
          saveBtn.className = 'btn ok';
          saveBtn.textContent = '✓ 已存并锁定';
        } else {
          delete saveBtn.dataset.mvuManualSaved;
          saveBtn.className = 'btn';
          saveBtn.textContent = CoreBridge.isConnected() ? '⚠ 已暂存待同步' : '⚠ 未启用核心引擎';
        }
      } catch (_) {
        if (!saveBtn.isConnected) return;
        delete saveBtn.dataset.mvuManualSaved;
        saveBtn.className = 'btn';
        saveBtn.textContent = '✕ 写入失败';
      } finally {
        if (saveBtn.isConnected) saveBtn.disabled = false;
      }
    });

    const body = el('div', 'body');
    const stage = maybeCreateStage('character', d, { floorId: ctx.floorId, mesEl: ctx.mesEl, atmo: ctx.env?.atmo, loc: ctx.env?.loc });
    if (stage) body.appendChild(stage);
    if (d.role || d.panel) {
      body.appendChild(el('div', 'pills', null, [
        d.role ? el('span', 'pill y', d.role) : null,
        d.panel ? el('span', 'pill c', d.panel) : null
      ]));
    }
    d.details.forEach(it => body.appendChild(el('div', 'row', null, [
      el('div', 'row-top', null, [el('span', null, `▸ ${it.k}`)]),
      el('div', 'sub', it.v)
    ])));

    const isEnemy = /敌方|敌对|首领|反派|BOSS/i.test(d.camp);
    const shell = el('div', 'shell', null, [
      el('div', 'head', null, [
        el('span', 'title', null, [el('span', 'gem'), hostDoc.createTextNode(`◈ ${d.target}`)]),
        saveBtn
      ]),
      body
    ]);
    mountShadowContent(shadow, el('div', `frame${isEnemy ? ' war' : ''}`, null, [shell]));
  }

/* ===== MODULE: 06-rules-scanner-and-console-ui.js ===== */
  /* ==================== 7. 插件注册表 + 可逆安全纯文本正则（带深度保护） ==================== */
  const RULE_REGISTRY = new Map();
  RULE_REGISTRY.set('builtin_hud', { id: 'builtin_hud', mode: 'slot', slotClass: 'mvu-tag-hud', render: renderHudCard });
  RULE_REGISTRY.set('builtin_fight', { id: 'builtin_fight', mode: 'slot', slotClass: 'mvu-tag-fight', render: renderFightCard });
  RULE_REGISTRY.set('builtin_char', { id: 'builtin_char', mode: 'slot', slotClass: 'mvu-tag-character', render: renderCharCard });
  function registerRule(rule) {
    if (!rule || !rule.id) return () => {};
    const id = String(rule.id);
    RULE_REGISTRY.set(id, rule);
    scheduleScanAll(20, true);
    return () => {
      if (RULE_REGISTRY.get(id) === rule) {
        RULE_REGISTRY.delete(id);
        hostDoc.querySelectorAll('#chat .mvu-re-host').forEach(h => {
          if (h.dataset.ruleId === id) {
            if (h.shadowRoot) destroyStagesIn(h.shadowRoot);
            h.remove();
          }
        });
        scheduleScanAll(20, true);
      }
    };
  }

  function syncReversibleTextRegexes(mesText, crSig, depth, floorId = -1) {
    const maxCrDepth = Number(PREFS.customRegexMaxDepth) || 0;
    const outOfRange = maxCrDepth > 0 && depth >= maxCrDepth;
    const hasConfiguredRules = PREFS.enableCustomRegex && CUSTOM_RULES.some(r => r && r.enabled && r.pattern);
    // R-B: 无启用自定义正则或超深度且未挂载过替换节点时直接早退，免去百层 .textContent 拼接与 DOM 查询
    if ((outOfRange || !hasConfiguredRules) && mesText.dataset.mvuCrActive !== '1' && !mesText.dataset.mvuCrSig) {
      return;
    }
    const fVer = `${globalTextVer}_${(typeof floorId === 'number' && floorId >= 0) ? (floorTextVer.get(floorId) || 0) : 0}`;
    const effSig = outOfRange ? `SKIP_DEEP|${fVer}` : `${crSig}|${fVer}`;
    const curTextLen = String(mesText.textContent.length);
    const hasStamp = Boolean(mesText.querySelector('.mvu-cr-stamp'));
    // R-1: 校验楼层版本号、落盘文本长度与内部 DOM 印记，防酒馆局部重绘清空内层节点后漏重跑
    if (hasStamp && mesText.dataset.mvuCrSig === effSig && mesText.dataset.mvuCrPostLen === curTextLen) return;

    const oldNodes = mesText.querySelectorAll('.mvu-cr-node[data-orig-text]');
    if (oldNodes.length > 0) {
      oldNodes.forEach(sp => sp.replaceWith(hostDoc.createTextNode(sp.dataset.origText)));
      mesText.normalize();
    }
    if (outOfRange || !hasConfiguredRules) {
      mesText.querySelectorAll('.mvu-cr-stamp').forEach(el => el.remove());
      delete mesText.dataset.mvuCrActive;
      delete mesText.dataset.mvuCrSig;
      delete mesText.dataset.mvuCrPostLen;
      return;
    }
    const ensureCrStamp = () => {
      if (!mesText.querySelector('.mvu-cr-stamp')) {
        const st = hostDoc.createElement('span');
        st.className = 'mvu-cr-stamp';
        st.hidden = true;
        mesText.appendChild(st);
      }
    };

    // R-F: 自定义正则防卡死熔断阀（防灾难回溯/空串死循环锁死移动端浏览器）
    const nowMs = () => (typeof performance !== 'undefined' && typeof performance.now === 'function') ? performance.now() : Date.now();
    const tripRule = (rule, reason) => {
      if (!rule || !rule.enabled) return;
      rule.enabled = false;
      saveJson(CUSTOM_RULES_KEY, CUSTOM_RULES);
      const label = rule.name || String(rule.pattern || '').slice(0, 20) || '未命名规则';
      const msg = `自定义正则「${label}」触发防卡死熔断（${reason}），已自动关闭`;
      console.warn('[MVU-Render]', msg);
      const t = typeof toastr !== 'undefined' ? toastr : hostWin.toastr;
      if (t && typeof t.warning === 'function') t.warning(`MVU-Render: ${msg}`);
      if (consoleOpen) renderConsoleUI();
    };

    const activeRegexes = [];
    for (const rule of CUSTOM_RULES) {
      if (!rule.enabled || !rule.pattern) continue;
      if (String(rule.pattern).length > 500) {
        tripRule(rule, '表达式过长');
        continue;
      }
      try {
        const rawFlags = String(rule.flags || 'g');
        const safeFlags = rawFlags.includes('g') ? rawFlags : `${rawFlags}g`;
        activeRegexes.push({ rule, re: new RegExp(rule.pattern, safeFlags), rep: rule.replace || '', totalMs: 0, tripped: false });
      } catch (_) {}
    }
    if (activeRegexes.length === 0) {
      ensureCrStamp();
      delete mesText.dataset.mvuCrActive;
      mesText.dataset.mvuCrSig = effSig;
      mesText.dataset.mvuCrPostLen = String(mesText.textContent.length);
      return;
    }

    const walker = hostDoc.createTreeWalker(mesText, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const p = node.parentElement;
        if (!p || p.closest('.mvu-slot, .custom-mvu-slot, .mvu-re-host, .mvu-cr-node, .mvu-cr-stamp, code, pre, script, style')) return NodeFilter.FILTER_REJECT;
        return node.nodeValue && node.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      }
    });
    const targets = [];
    let cur;
    while ((cur = walker.nextNode())) targets.push(cur);
    let replacedAny = false;
    let trippedAny = false;
    for (const textNode of targets) {
      const orig = textNode.nodeValue;
      let nextStr = orig, changed = false;
      for (const item of activeRegexes) {
        if (item.tripped) continue;
        const t0 = nowMs();
        item.re.lastIndex = 0;
        const matched = item.re.test(nextStr);
        let candidate = nextStr;
        if (matched) {
          item.re.lastIndex = 0;
          candidate = nextStr.replace(item.re, item.rep);
        }
        const dt = nowMs() - t0;
        item.totalMs += dt;
        const maxSafeLen = Math.max(nextStr.length * 4, nextStr.length + 1024);
        if (dt > 50 || item.totalMs > 120) {
          item.tripped = true;
          trippedAny = true;
          tripRule(item.rule, `耗时 ${Math.round(Math.max(dt, item.totalMs))}ms 超限`);
          continue;
        }
        if (matched && candidate.length > maxSafeLen) {
          item.tripped = true;
          trippedAny = true;
          tripRule(item.rule, '替换结果异常膨胀');
          continue;
        }
        if (matched && candidate !== nextStr) {
          nextStr = candidate;
          changed = true;
        }
      }
      if (!changed) continue;
      replacedAny = true;
      const span = hostDoc.createElement('span');
      span.className = 'mvu-cr-node';
      span.dataset.origText = orig;
      span.textContent = nextStr;
      textNode.parentNode?.replaceChild(span, textNode);
    }
    if (trippedAny) {
      delete mesText.dataset.mvuCrSig;
      scheduleScanAll(80, true);
    }
    if (replacedAny) mesText.dataset.mvuCrActive = '1';
    else delete mesText.dataset.mvuCrActive;
    if (!trippedAny) {
      ensureCrStamp();
      mesText.dataset.mvuCrSig = effSig;
      mesText.dataset.mvuCrPostLen = String(mesText.textContent.length);
    }
  }

  /* ==================== 8. 幂等扫描调度器（流式零闪烁保护 + 百层原文正则缓存） ==================== */
  // 按开关动态隐藏槽位：关闭战报或角色卡渲染时立即恢复原生降级 <pre>，杜绝正文内容蒸发
  function injectGlobalHideCSS() {
    const themeKey = THEMES[PREFS.theme] ? PREFS.theme : 'hd2d';
    const hostVars = (THEMES[themeKey] || THEMES.hd2d).hostVars || '';
    const hideSig = `${themeKey}|${PREFS.enableFight ? 1 : 0}|${PREFS.enableCharacter ? 1 : 0}`;
    let st = hostDoc.getElementById(GLOBAL_STYLE_ID);
    if (st && st.dataset.mvuHideSig === hideSig) return;
    if (!st) {
      st = hostDoc.createElement('style');
      st.id = GLOBAL_STYLE_ID;
      hostDoc.head.appendChild(st);
    }
    st.dataset.mvuHideSig = hideSig;
    const hiddenSelectors = ['.mvu-slot.mvu-tag-hud', '.custom-mvu-slot.custom-mvu-tag-hud'];
    if (PREFS.enableFight) hiddenSelectors.push('.mvu-slot.mvu-tag-fight', '.custom-mvu-slot.custom-mvu-tag-fight');
    if (PREFS.enableCharacter) hiddenSelectors.push('.mvu-slot.mvu-tag-character', '.custom-mvu-slot.custom-mvu-tag-character');
    st.textContent = `${hiddenSelectors.join(', ')} { display: none !important; }\n:root { ${hostVars} }`;
  }

  function getRuleEnableFlag(ruleId) {
    if (ruleId === 'builtin_fight') return PREFS.enableFight ? 1 : 0;
    if (ruleId === 'builtin_char') return PREFS.enableCharacter ? 1 : 0;
    return 1;
  }

  // 通用思考/平行折叠容器过滤（兼容 Dramatron、酒馆原生推理块与主流第三方预设思考折叠）
  const FOLD_IGNORE_SELECTOR = '.dramatron-director-fold, .custom-dramatron-director-fold, .dramatron-world-fold, .custom-dramatron-world-fold, .mes_reasoning, .cot, .thought, .thinking, details[class*="think"], details[class*="reason"], details[class*="thought"], details[class*="cot"], details[class*="note"], details[class*="monologue"], details[class*="scratch"]';
  const RE_RAW_STRIP_THINK = /<(think|thinking|thought|director_notes|cot|analysis|reasoning|scratchpad|plan|memo|ooc|monologue|notes)[^>]*>(?:(?:(?!<\1\b)[\s\S])*?<\/\1\s*>|[\s\S]*?(?=\r?\n\s*\r?\n|\r?\n<\/?[a-zA-Z][\w-]*\b|$))/gi;
  const RE_RAW_STRIP_WORLD = /<world[^>]*>(?:(?:(?!<world\b)[\s\S])*?<\/world\s*>|[\s\S]*?(?=\r?\n<\/?[a-zA-Z][\w-]*\b|$))/gi;
  const RE_RAW_FIGHT = /<fight[^>]*>(?:((?:(?!<fight\b)[\s\S])*?)<\/fight\s*>|([\s\S]*?)(?=\r?\n\s*\r?\n|\r?\n<\/?[a-zA-Z][\w-]*\b|$))/gi;
  const RE_RAW_CHAR = /<character[^>]*>(?:((?:(?!<character\b)[\s\S])*?)<\/character\s*>|([\s\S]*?)(?=\r?\n\s*\r?\n|\r?\n<\/?[a-zA-Z][\w-]*\b|$))/gi;
  const rawBlockCacheByFloor = new Map();

  function invalidateRawBlockCache(floorId = null) {
    if (typeof floorId === 'number' && floorId >= 0) {
      rawBlockCacheByFloor.delete(floorId);
    } else {
      rawBlockCacheByFloor.clear();
    }
  }

  function getRawBlocksFromChat(floorId, tagName) {
    try {
      const ctx = hostWin.SillyTavern?.getContext?.() || (typeof SillyTavern !== 'undefined' ? SillyTavern.getContext?.() : null);
      const rawMes = ctx?.chat?.[floorId]?.mes;
      if (typeof rawMes !== 'string' || !rawMes) return null;

      // R-A: 百层防正则风暴——优先 O(1) 字符串引用快返跳过全串哈希，失配时再以 FNV-1a 指纹兜底
      let entry = rawBlockCacheByFloor.get(floorId);
      if (!entry || entry.rawRef !== rawMes) {
        const mesSig = `${rawMes.length}|${fnv1a(rawMes)}`;
        if (entry && entry.sig === mesSig) {
          entry.rawRef = rawMes;
        } else {
          entry = { rawRef: rawMes, sig: mesSig, clean: null, tags: Object.create(null) };
          if (rawBlockCacheByFloor.size > 260) {
            const oldestKey = rawBlockCacheByFloor.keys().next().value;
            if (oldestKey !== undefined) rawBlockCacheByFloor.delete(oldestKey);
          }
          rawBlockCacheByFloor.set(floorId, entry);
        }
      }
      if (tagName in entry.tags) return entry.tags[tagName];

      if (entry.clean === null) {
        entry.clean = rawMes.replace(RE_RAW_STRIP_THINK, '').replace(RE_RAW_STRIP_WORLD, '');
      }
      const re = tagName === 'fight'
        ? RE_RAW_FIGHT
        : (tagName === 'character'
          ? RE_RAW_CHAR
          : new RegExp(`<${tagName}[^>]*>(?:((?:(?!<${tagName}\\b)[\\s\\S])*?)<\\/${tagName}\\s*>|([\\s\\S]*?)(?=\\r?\\n\\s*\\r?\\n|\\r?\\n<\\/?[a-zA-Z][\\w-]*\\b|$))`, 'gi'));
      re.lastIndex = 0;
      const out = [];
      for (const m of entry.clean.matchAll(re)) {
        out.push(String(m[1] ?? m[2] ?? '').trim());
      }
      const res = out.length > 0 ? out : null;
      entry.tags[tagName] = res;
      return res;
    } catch (_) {
      return null;
    }
  }

  function processMessageNode(mesEl, depth, rosterNames, crSig) {
    if (!mesEl || mesEl.getAttribute('is_user') === 'true') return;
    const mesText = mesEl.querySelector('.mes_text');
    if (!mesText) return;
    const floorId = Number(mesEl.getAttribute('mesid'));
    const theaterBit = PREFS.enablePixelTheater ? (PREFS.theaterAutoPlay ? 2 : 1) : 0;
    const needStageEnv = PREFS.enablePixelTheater && (depth <= PREFS.panelMaxDepth || depth <= PREFS.charMaxDepth);
    const floorEnv = needStageEnv ? detectFloorEnvSync(floorId, mesEl) : null;
    const envHashBit = floorEnv ? `${floorEnv.atmo}|${floorEnv.loc}|${floorEnv.heroRole || ''}` : '';
    let hasHudSlot = false;

    for (const rule of RULE_REGISTRY.values()) {
      if (rule.mode !== 'slot') continue;
      const enabledBit = getRuleEnableFlag(rule.id);
      const rawTagName = rule.id === 'builtin_fight' ? 'fight' : (rule.id === 'builtin_char' ? 'character' : '');
      // 过滤掉误落在导演手记/平行世界折叠区内的槽位，杜绝正文战报与原文数组下标错位
      const rawSlots = [...mesText.querySelectorAll(`.mvu-slot.${rule.slotClass}, .custom-mvu-slot.custom-${rule.slotClass}`)];
      const validSlots = [];
      for (const slotEl of rawSlots) {
        if (slotEl.closest(FOLD_IGNORE_SELECTOR)) {
          const strayHost = slotEl.nextElementSibling;
          if (strayHost && strayHost.classList.contains('mvu-re-host') && strayHost.dataset.ruleId === rule.id) {
            if (strayHost.shadowRoot) destroyStagesIn(strayHost.shadowRoot);
            strayHost.remove();
          }
          continue;
        }
        validSlots.push(slotEl);
      }
      if (rule.id === 'builtin_hud') hasHudSlot = validSlots.length > 0;
      if (validSlots.length === 0) continue;

      const rawBlocks = rawTagName ? getRawBlocksFromChat(floorId, rawTagName) : null;
      // 仅当原文提取块数与有效正文槽位数 100% 相等时按位映射；否则安全回退读取当前 DOM 槽位，杜绝未知第三方思考块引发错位
      const rawAligned = Array.isArray(rawBlocks) && rawBlocks.length === validSlots.length;
      validSlots.forEach((slotEl, idx) => {
        const rawFromChat = rawAligned ? rawBlocks[idx] : '';
        const raw = (rawFromChat || slotEl.textContent || '').trim();
        let host = slotEl.nextElementSibling;
        if (!host || !host.classList.contains('mvu-re-host') || host.dataset.ruleId !== rule.id) {
          host = hostDoc.createElement('div');
          host.className = 'mvu-re-host';
          host.dataset.ruleId = rule.id;
          slotEl.insertAdjacentElement('afterend', host);
        }
        const shadow = host.shadowRoot || host.attachShadow({ mode: 'open' });
        if (rule.id === 'builtin_hud') {
          rule.render(shadow, { raw, floorId, depth, index: idx, mesEl });
          return;
        }
        // R-6: 直连核心且最新层尚未落盘 stat_data 时，短暂静默等待 stat_updated 一次成图，杜绝首帧竞态重绘闪烁
        if (CoreBridge.isConnected() && depth === 0 && !host.dataset.mvuHash && floorEnv && !floorEnv.hasStat && (Date.now() - lastGenEndTs) < 550) {
          scheduleWaitFallbackScan(Math.max(80, 580 - (Date.now() - lastGenEndTs)));
          return;
        }
        const foldOrDepthKey = rule.id === 'builtin_fight'
          ? ((depth > PREFS.panelMaxDepth && !shadow._mvuFightExpanded) ? 1 : 0)
          : (rule.id === 'builtin_char'
            ? ((depth > PREFS.charMaxDepth && !shadow._mvuCharExpanded) ? 1 : 0)
            : depth);
        const hash = fnv1a(`${PREFS.theme}|${foldOrDepthKey}|${rule.id}|${enabledBit}|${theaterBit}|${envHashBit}|${raw}|${PixelTheaterHook.version}`);
        if (host.dataset.mvuHash === hash) {
          if (rule.id === 'builtin_char' && typeof shadow._mvuSyncRosterBtn === 'function') {
            shadow._mvuSyncRosterBtn(rosterNames);
          }
          return;
        }
        host.dataset.mvuHash = hash;
        rule.render(shadow, { raw, floorId, depth, index: idx, mesEl, env: floorEnv });
      });
    }

    const oldFallback = mesText.querySelector('.mvu-re-host[data-mvu-fallback]');
    // 兼容副 API 批量补漏（refresh:'none'）导致近楼 HUD 与中间历史收益楼尚无 .mvu-tag-hud 槽位的回显场景
    const hasRecentHudFallback = !hasHudSlot && PREFS.enableHud && depth > 0 && depth <= PREFS.hudMaxDepth && detectFloorHasStatSync(floorId);
    const hasHistoricalDeltaFallback = !hasHudSlot && PREFS.enableLoot && floorId > 0 && !knownEmptyDeltaFloors.has(floorId) && detectFloorHasDeltaSync(floorId);
    const needFallback = !hasHudSlot && (floorId === 0 || depth === 0 || hasRecentHudFallback || hasHistoricalDeltaFallback);
    if (needFallback) {
      const fbKind = floorId === 0 ? 'l0' : (depth === 0 ? 'latest' : (hasRecentHudFallback ? 'recent' : 'delta'));
      let fbHost = oldFallback;
      if (!fbHost) {
        fbHost = hostDoc.createElement('div');
        fbHost.className = 'mvu-re-host';
        fbHost.dataset.ruleId = 'builtin_hud';
        fbHost.dataset.mvuFallback = fbKind;
        mesText.appendChild(fbHost);
      } else {
        fbHost.dataset.mvuFallback = fbKind;
      }
      const shadow = fbHost.shadowRoot || fbHost.attachShadow({ mode: 'open' });
      renderHudCard(shadow, { raw: '', floorId, depth, index: 0, mesEl, isFallback: true });
    } else if (oldFallback) {
      if (oldFallback.shadowRoot) destroyStagesIn(oldFallback.shadowRoot);
      oldFallback.remove();
    }

    syncReversibleTextRegexes(mesText, crSig, depth, floorId);
  }

  let scanTimer = null;
  let lastKnownAiCount = -1;
  let pendingTargetFloor = null;

  function scheduleScanAll(delay = 70, force = false, targetFloorId = null) {
    // 若已有全量扫描排队（pendingTargetFloor === null），则维持全量；否则合批单层定向扫描
    if (scanTimer) {
      if (targetFloorId === null || (pendingTargetFloor !== null && pendingTargetFloor !== targetFloorId)) {
        pendingTargetFloor = null;
      }
      clearTimeout(scanTimer);
    } else {
      pendingTargetFloor = (typeof targetFloorId === 'number' && targetFloorId >= 0) ? targetFloorId : null;
    }

    scanTimer = setTimeout(() => {
      const targetFid = pendingTargetFloor;
      scanTimer = null;
      pendingTargetFloor = null;
      if (!isOwner()) return;
      // 流式输出期间跳过扫描与挂载，彻底消除手机端卡片闪烁与滚动条抖动
      if (isGenerating && !force) return;
      injectGlobalHideCSS();
      const aiNodes = [...hostDoc.querySelectorAll('#chat .mes[mesid]:not([is_user="true"])')]
        .map(elNode => ({ el: elNode, id: Number(elNode.getAttribute('mesid')) }))
        .filter(x => !Number.isNaN(x.id))
        .sort((a, b) => a.id - b.id);
      const aiTotal = aiNodes.length;
      const rosterNames = CoreBridge.getRosterNames();
      const crSig = fnv1a(`${PREFS.enableCustomRegex}|${PREFS.customRegexMaxDepth}|${JSON.stringify(CUSTOM_RULES)}`);

      // 若楼层总数未变且指定了单层 floorId，仅定向刷新该单层，避免百层历史 DOM 重复遍历
      if (targetFid !== null && aiTotal === lastKnownAiCount) {
        const idx = aiNodes.findIndex(item => item.id === targetFid);
        if (idx >= 0) {
          const depth = Math.max(0, aiTotal - 1 - idx);
          processMessageNode(aiNodes[idx].el, depth, rosterNames, crSig);
          sweepDetachedStages();
          return;
        }
      }

      lastKnownAiCount = aiTotal;
      aiNodes.forEach((item, idx) => {
        const depth = Math.max(0, aiTotal - 1 - idx);
        processMessageNode(item.el, depth, rosterNames, crSig);
      });
      sweepDetachedStages();
    }, delay);
  }

  /* ==================== 9. 独立可视化操作台 ==================== */
  let consoleHost = null, consoleShadow = null, consoleFab = null, consoleMask = null, consoleOpen = false, consoleOpenedAt = 0, advFoldOpen = false;
  let activeDragCleanup = null;

  function syncConsoleViewport() {
    if (!consoleMask) return;
    const vv = hostWin.visualViewport;
    if (vv && vv.width > 0 && vv.height > 0) {
      consoleMask.style.top = `${Math.round(vv.offsetTop)}px`;
      consoleMask.style.left = `${Math.round(vv.offsetLeft)}px`;
      consoleMask.style.width = `${Math.round(vv.width)}px`;
      consoleMask.style.height = `${Math.round(vv.height)}px`;
    } else {
      consoleMask.style.top = '0px';
      consoleMask.style.left = '0px';
      consoleMask.style.width = '100vw';
      consoleMask.style.height = '100dvh';
    }
  }

  function clampFabPosition() {
    if (!consoleShadow) return;
    const fab = consoleShadow.querySelector('.fab');
    if (!fab || fab.style.display === 'none') return;
    const w = hostWin.visualViewport?.width || hostWin.innerWidth || 360;
    const h = hostWin.visualViewport?.height || hostWin.innerHeight || 640;
    const fw = fab.offsetWidth || 72, fh = fab.offsetHeight || 30;
    const savedPos = loadJson(FAB_POS_KEY, null);
    if (savedPos && typeof savedPos.yRatio === 'number' && Number.isFinite(savedPos.yRatio)) {
      const side = savedPos.side === 'left' ? 'left' : 'right';
      const yRatio = Math.max(0.06, Math.min(0.92, savedPos.yRatio));
      const left = side === 'left' ? 6 : Math.max(6, Math.round(w - fw - 6));
      const top = Math.max(12, Math.min(Math.round(h - fh - 16), Math.round(h * yRatio)));
      fab.style.left = `${left}px`;
      fab.style.top = `${top}px`;
      fab.style.right = 'auto';
      return;
    }
    const hasInlineLeft = Boolean(fab.style.left && fab.style.left !== 'auto');
    const hasSavedLeft = Boolean(savedPos && typeof savedPos.left === 'number' && typeof savedPos.top === 'number');
    if (!hasInlineLeft && !hasSavedLeft) return;
    const rawLeft = hasInlineLeft ? parseFloat(fab.style.left) : savedPos.left;
    const rawTop = hasInlineLeft ? parseFloat(fab.style.top) : savedPos.top;
    const side = (Number.isFinite(rawLeft) ? rawLeft : w) + fw / 2 < w / 2 ? 'left' : 'right';
    const left = side === 'left' ? 6 : Math.max(6, Math.round(w - fw - 6));
    const top = Math.min(Math.max(12, Number.isFinite(rawTop) ? Math.round(rawTop) : Math.round(h * 0.62)), Math.max(12, Math.round(h - fh - 16)));
    fab.style.left = `${left}px`;
    fab.style.top = `${top}px`;
    fab.style.right = 'auto';
  }

  function bindFabDrag(fab) {
    let dragging = false, moved = false, isTouchDrag = false, lastTouchTs = 0, sx = 0, sy = 0, ol = 0, ot = 0;
    const detach = () => {
      hostWin.removeEventListener('mousemove', onMM);
      hostWin.removeEventListener('mouseup', onEnd);
      hostWin.removeEventListener('touchmove', onTM);
      hostWin.removeEventListener('touchend', onEnd);
      hostWin.removeEventListener('touchcancel', onEnd);
      activeDragCleanup = null;
    };
    const start = (x, y, isTouch) => {
      if (!isTouch && Date.now() - lastTouchTs < 500) return;
      const r = fab.getBoundingClientRect();
      dragging = true; moved = false; isTouchDrag = Boolean(isTouch); sx = x; sy = y; ol = r.left; ot = r.top;
      if (isTouch) {
        hostWin.addEventListener('touchmove', onTM, { passive: false });
        hostWin.addEventListener('touchend', onEnd);
        hostWin.addEventListener('touchcancel', onEnd);
      } else {
        hostWin.addEventListener('mousemove', onMM);
        hostWin.addEventListener('mouseup', onEnd);
      }
      activeDragCleanup = detach;
    };
    const move = (x, y, ev) => {
      if (!dragging) return;
      const dx = x - sx, dy = y - sy;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) moved = true;
      if (!moved) return;
      if (ev?.cancelable) ev.preventDefault();
      const w = hostWin.visualViewport?.width || hostWin.innerWidth || 360;
      const h = hostWin.visualViewport?.height || hostWin.innerHeight || 640;
      fab.style.left = `${Math.min(Math.max(6, ol + dx), Math.max(6, w - fab.offsetWidth - 6))}px`;
      fab.style.top = `${Math.min(Math.max(12, ot + dy), Math.max(12, h - fab.offsetHeight - 16))}px`;
      fab.style.right = 'auto';
    };
    const onMM = (e) => move(e.clientX, e.clientY, e);
    const onTM = (e) => e.touches[0] && move(e.touches[0].clientX, e.touches[0].clientY, e);
    const onEnd = (ev) => {
      if (!dragging) return;
      dragging = false;
      detach();
      if (isTouchDrag) {
        lastTouchTs = Date.now();
        if (!moved && ev?.cancelable) ev.preventDefault();
      }
      if (moved) {
        const w = hostWin.visualViewport?.width || hostWin.innerWidth || 360;
        const h = hostWin.visualViewport?.height || hostWin.innerHeight || 640;
        const r = fab.getBoundingClientRect();
        const side = (r.left + r.width / 2 < w / 2) ? 'left' : 'right';
        const yRatio = Math.max(0.06, Math.min(0.92, r.top / Math.max(1, h)));
        saveJson(FAB_POS_KEY, { side, yRatio });
        clampFabPosition();
      } else {
        consoleOpen = true;
        consoleOpenedAt = Date.now();
        renderConsoleUI();
      }
    };
    fab.addEventListener('touchstart', e => e.touches[0] && start(e.touches[0].clientX, e.touches[0].clientY, true), { passive: true });
    fab.addEventListener('mousedown', e => start(e.clientX, e.clientY, false));
  }

  function buildConsoleCSS() {
    const savedPos = loadJson(FAB_POS_KEY, null);
    const vw = hostWin.visualViewport?.width || hostWin.innerWidth || 360;
    const vh = hostWin.visualViewport?.height || hostWin.innerHeight || 640;
    let fabStyle = 'right:8px;top:62vh;top:62dvh;';
    if (savedPos && typeof savedPos.yRatio === 'number' && Number.isFinite(savedPos.yRatio)) {
      const side = savedPos.side === 'left' ? 'left' : 'right';
      const yRatio = Math.max(0.06, Math.min(0.92, savedPos.yRatio));
      const left = side === 'left' ? 6 : Math.max(6, Math.round(vw - 78));
      const top = Math.max(12, Math.min(Math.round(vh - 40), Math.round(vh * yRatio)));
      fabStyle = `left:${left}px;top:${top}px;right:auto;`;
    } else if (savedPos && typeof savedPos.left === 'number' && typeof savedPos.top === 'number') {
      fabStyle = `left:${Math.min(Math.max(6, savedPos.left), Math.max(6, vw - 76))}px;top:${Math.min(Math.max(12, savedPos.top), Math.max(12, vh - 40))}px;right:auto;`;
    }
    return `
      :host { all: initial; font-family: "JetBrains Mono", "PingFang SC", monospace; color: var(--mvu-txt, #f4fce8); font-size: 12px; }
      * { box-sizing: border-box; }
      .fab { appearance: none; -webkit-appearance: none; margin: 0; position: fixed; ${fabStyle} z-index: 2147483000; display: inline-flex; align-items: center; gap: 4px; padding: 6px 9px; background: var(--mvu-bg, #08150d); color: var(--mvu-cyan, #38f2ff); border: 1.5px solid var(--mvu-cyan, #38f2ff); border-radius: 3px; font-family: inherit; font-size: 11px; font-weight: 800; line-height: 1; white-space: nowrap; cursor: pointer; opacity: 0.65; pointer-events: auto; touch-action: none; user-select: none; }
      .fab:active { opacity: 1; }
      .mask { position: fixed; top: 0; left: 0; width: 100vw; height: 100vh; height: 100dvh; z-index: 2147483020; background: rgba(2,7,4,0.82); display: none; align-items: center; justify-content: center; padding: calc(8px + env(safe-area-inset-top, 0px)) calc(8px + env(safe-area-inset-right, 0px)) calc(8px + env(safe-area-inset-bottom, 0px)) calc(8px + env(safe-area-inset-left, 0px)); pointer-events: auto; overscroll-behavior: contain; }
      .mask.open { display: flex; }
      .box { width: min(calc(100% - 4px), 480px); max-width: 100%; max-height: calc(100% - 4px); overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; background: var(--mvu-bg, #050d08); border: 1.5px solid var(--mvu-cyan, #38f2ff); border-radius: 4px; padding: 12px; display: flex; flex-direction: column; gap: 10px; }
      .hdr { display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap; border-bottom: 1px dashed var(--mvu-cyan-dim, rgba(56,242,255,0.35)); padding-bottom: 6px; font-weight: 800; color: var(--mvu-cyan, #38f2ff); }
      .sec { background: var(--mvu-panel-alpha, #08150d); border-left: 3px solid var(--mvu-gold, #ffcc00); padding: 8px; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
      .sec.skin-banner { border-left-color: var(--mvu-cyan, #38f2ff); background: rgba(56,242,255,0.08); border: 1px solid rgba(56,242,255,0.35); border-left-width: 3px; }
      .row { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 11.5px; flex-wrap: wrap; min-width: 0; }
      .btn { appearance: none; min-height: 32px; display: inline-flex; align-items: center; justify-content: center; background: var(--mvu-card, #0c1d13); color: var(--mvu-gold-hi, #ffe97d); border: 1px solid var(--mvu-gold, #ffcc00); padding: 6px 10px; font-family: inherit; font-size: 11px; font-weight: 700; line-height: 1.25; cursor: pointer; touch-action: manipulation; flex-shrink: 0; transition: transform 0.08s ease, filter 0.08s ease; }
      .btn:active { transform: scale(0.95); filter: brightness(1.22); }
      .btn.on { background: var(--mvu-accent, #00ff66); color: #050d08; border-color: var(--mvu-accent, #00ff66); }
      .btn.cyan { border-color: var(--mvu-cyan, #38f2ff); color: var(--mvu-cyan, #38f2ff); background: rgba(56,242,255,0.12); }
      .btn.del { border-color: var(--mvu-crimson, #ff2e55); color: #ff859d; }
      .sec-title { font-weight: 800; color: var(--mvu-gold-hi, #ffe97d); font-size: 11.5px; margin-bottom: 2px; }
      .sec-sub { font-size: 10.5px; color: var(--mvu-mid, #9ec4ac); line-height: 1.45; }
      .adv-fold { background: var(--mvu-panel-alpha, #08150d); border-left: 3px solid var(--mvu-cyan, #38f2ff); padding: 8px; }
      .adv-fold summary { cursor: pointer; font-weight: 800; color: var(--mvu-cyan, #38f2ff); font-size: 11.5px; user-select: none; }
      .adv-fold-body { margin-top: 8px; display: flex; flex-direction: column; gap: 6px; }
      .r-toast-stack { position: fixed; top: calc(54px + env(safe-area-inset-top, 0px)); left: 50vw; transform: translateX(-50%); z-index: 2147483035; display: flex; flex-direction: column; gap: 6px; width: min(90vw, 360px); pointer-events: none; }
      .r-toast { pointer-events: auto; background: var(--mvu-toast-bg, rgba(5,14,9,0.96)); border: 1.5px solid var(--mvu-accent, #00ff66); border-left-width: 4px; color: var(--mvu-txt, #f4fce8); padding: 8px 11px; font-size: 11.5px; font-weight: 700; box-shadow: 0 4px 16px rgba(0,0,0,0.65); }
      .r-toast.warn { border-color: var(--mvu-gold, #ffcc00); color: var(--mvu-gold-hi, #ffe97d); }
      .r-toast-out { opacity: 0; transition: opacity 0.16s ease; }
      input, select { background: var(--mvu-inset, #030805); color: var(--mvu-txt, #f4fce8); border: 1px solid var(--mvu-border, var(--mvu-cyan-dim, rgba(0,255,102,0.35))); padding: 6px 8px; font-family: inherit; font-size: 16px; line-height: 1.35; min-width: 0; max-width: 100%; touch-action: manipulation; }
    `;
  }

  let standaloneFabFallback = false;
  let coreProbeTimer = null;
  function showRenderToast(msg, isWarn = false) {
    if (!consoleShadow) return;
    let stack = consoleShadow.querySelector('.r-toast-stack');
    if (!stack) {
      stack = el('div', 'r-toast-stack');
      consoleShadow.appendChild(stack);
    }
    const item = el('div', isWarn ? 'r-toast warn' : 'r-toast', `${isWarn ? '⚠' : '✓'} ${msg}`);
    item.addEventListener('click', () => item.remove());
    stack.appendChild(item);
    while (stack.children.length > 3) stack.firstChild.remove();
    setTimeout(() => {
      if (!item.isConnected) return;
      item.classList.add('r-toast-out');
      setTimeout(() => item.remove(), 180);
    }, isWarn ? 3200 : 2000);
  }

  function syncConsoleFabVisibility() {
    if (!consoleFab) return;
    const show = Boolean(PREFS.showConsoleBtn || (standaloneFabFallback && !CoreBridge.isConnected()));
    consoleFab.style.display = show ? 'inline-flex' : 'none';
  }

  function renderConsoleUI() {
    if (!consoleShadow || !consoleMask) return;
    syncConsoleFabVisibility();
    if (consoleOpen) syncConsoleViewport();
    consoleMask.classList.toggle('open', Boolean(consoleOpen));
    if (!consoleOpen) return;

    const prevBox = consoleMask.querySelector('.box');
    const prevScrollTop = prevBox ? prevBox.scrollTop : 0;

    const backBtn = typeof hostWin.__MVU_CORE__?.openTerminal === 'function' ? el('button', 'btn', '← 返回中枢') : null;
    if (backBtn) {
      backBtn.type = 'button';
      backBtn.addEventListener('click', () => {
        consoleOpen = false;
        renderConsoleUI();
        hostWin.__MVU_CORE__?.openTerminal?.('back');
      });
    }
    const closeBtn = el('button', 'btn del', '✕ 关闭');
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', () => { consoleOpen = false; renderConsoleUI(); });

    const rescanBtn = el('button', 'btn', '↻ 刷新画面');
    rescanBtn.type = 'button';
    rescanBtn.addEventListener('click', () => {
      setGeneratingState(false); invalidateRawBlockCache(); bumpFloorVer(null, true); bumpTextVer(null); scheduleScanAll(10, true);
      showRenderToast('已刷新页面全部卡片与像素画');
    });

    const s1 = el('div', 'sec', null, [
      el('div', 'sec-title', '🎨 主题与显示开关'),
      el('div', 'row', null, [
        el('span', null, `状态系统连接：${CoreBridge.isConnected() ? '● 正常同步' : '○ 独立运行'}`),
        rescanBtn
      ])
    ]);

    const activeExtSkin = getActiveExternalCardSkinInfo();
    let skinBanner = null;
    if (activeExtSkin) {
      const jumpBtn = activeExtSkin.onOpenSettings ? el('button', 'btn cyan', '🎬 打开剧场皮肤设置') : null;
      if (jumpBtn) {
        jumpBtn.type = 'button';
        jumpBtn.addEventListener('click', () => {
          consoleOpen = false;
          renderConsoleUI();
          try { activeExtSkin.onOpenSettings(); } catch (_) {}
        });
      }
      skinBanner = el('div', 'sec skin-banner', null, [
        el('div', 'sec-title', `🎭 当前卡片外观由「${activeExtSkin.label}」接管中`),
        el('div', 'sec-sub', '外部融合皮肤开启时会覆盖下方内置卡片主题色；如需切回翡翠金/暗夜霓虹/羊皮纸，请在剧场设置中关闭「全卡片黑白像素融合皮肤」。'),
        jumpBtn ? el('div', 'row', null, [jumpBtn]) : null
      ]);
    }

    const themeSel = el('select');
    Object.entries(THEMES).forEach(([k, v]) => {
      const o = el('option', null, v.name); o.value = k; if (PREFS.theme === k) o.selected = true; themeSel.appendChild(o);
    });
    themeSel.addEventListener('change', () => {
      PREFS.theme = themeSel.value; saveJson(PREFS_KEY, PREFS); injectGlobalHideCSS(); syncCardSkins(); scheduleScanAll(10, true);
      const extNow = getActiveExternalCardSkinInfo();
      if (extNow) {
        showRenderToast(`已保存内置皮肤「${THEMES[PREFS.theme]?.name || PREFS.theme}」（当前由「${extNow.label}」接管显示）`, true);
      } else {
        showRenderToast(`已切换皮肤：${THEMES[PREFS.theme]?.name || PREFS.theme}`);
      }
    });
    s1.appendChild(el('div', 'row', null, [el('span', null, '界面主题皮肤'), themeSel]));

    [
      ['enableHud', '显示角色状态栏'],
      ['enableFight', '美化战斗与掷骰卡片'],
      ['enableLoot', '显示奖励与升级卡片'],
      ['enableCharacter', '美化登场角色档案卡'],
      ['enablePixelTheater', '启用 HD-2D 像素剧场'],
      ['theaterAutoPlay', '像素剧场自动播放（关=点击播放）'],
      ['showConsoleBtn', '屏幕显示「🎨 皮肤」独立浮标']
    ].forEach(([k, lbl]) => {
      const b = el('button', `btn${PREFS[k] ? ' on' : ''}`, PREFS[k] ? '● 开启' : '○ 关闭');
      b.type = 'button';
      b.addEventListener('click', () => {
        PREFS[k] = !PREFS[k]; saveJson(PREFS_KEY, PREFS); injectGlobalHideCSS(); renderConsoleUI(); scheduleScanAll(10, true);
        showRenderToast(`${lbl}：已${PREFS[k] ? '开启' : '关闭'}`);
      });
      s1.appendChild(el('div', 'row', null, [el('span', null, lbl), b]));
    });

    const s2 = el('div', 'sec', null, [
      el('div', 'sec-title', '⚡ 历史画面自动收起（纯本地省电 · 不删数据）'),
      el('div', 'sec-sub', '仅控制屏幕前端展开最近几楼的完整卡片，更早楼层折为轻量横条（点击随时展开），不删数据且不影响 AI 记忆。')
    ]);
    [
      ['hudMaxDepth', '状态栏展开最近几楼（默认 2）'],
      ['panelMaxDepth', '战报与奖励展开最近几楼（默认 6）'],
      ['charMaxDepth', '角色档案卡展开最近几楼（默认 9）']
    ].forEach(([k, lbl]) => {
      const inp = el('input'); inp.type = 'number'; inp.min = '1'; inp.max = '99'; inp.style.width = '76px';
      inp.value = String(Math.max(1, (Number(PREFS[k]) || 0) + 1));
      inp.addEventListener('change', () => {
        const displayFloors = Math.max(1, Math.min(99, Math.floor(Number(inp.value) || 1)));
        inp.value = String(displayFloors);
        PREFS[k] = displayFloors - 1;
        saveJson(PREFS_KEY, PREFS); scheduleScanAll(10, true);
        showRenderToast(`已保存：展开最近 ${displayFloors} 楼`);
      });
      s2.appendChild(el('div', 'row', null, [el('span', null, lbl), inp]));
    });

    const advDetails = el('details', 'adv-fold');
    if (advFoldOpen) advDetails.open = true;
    advDetails.addEventListener('toggle', () => { advFoldOpen = advDetails.open; });
    const advSummary = el('summary', null, `🛠️ 进阶：前端自定义文字替换（${CUSTOM_RULES.length}条 · 仅改画面显示）`);
    const s3 = el('div', 'adv-fold-body');
    const crToggle = el('button', `btn${PREFS.enableCustomRegex ? ' on' : ''}`, PREFS.enableCustomRegex ? '● 开启' : '○ 关闭');
    crToggle.type = 'button';
    crToggle.addEventListener('click', () => {
      PREFS.enableCustomRegex = !PREFS.enableCustomRegex; saveJson(PREFS_KEY, PREFS); renderConsoleUI(); scheduleScanAll(10, true);
      showRenderToast(`自定义文字替换：已${PREFS.enableCustomRegex ? '开启' : '关闭'}`);
    });
    s3.appendChild(el('div', 'row', null, [el('span', null, '启用文字替换规则'), crToggle]));
    const crDepthInp = el('input'); crDepthInp.type = 'number'; crDepthInp.min = '0'; crDepthInp.max = '99'; crDepthInp.style.width = '76px'; crDepthInp.value = String(PREFS.customRegexMaxDepth);
    crDepthInp.addEventListener('change', () => {
      const v = Math.max(0, Math.min(99, Math.floor(Number(crDepthInp.value) || 0)));
      crDepthInp.value = String(v);
      PREFS.customRegexMaxDepth = v;
      saveJson(PREFS_KEY, PREFS); scheduleScanAll(10, true);
      showRenderToast(v === 0 ? '文字替换范围：全部楼层' : `文字替换范围：最近 ${v} 楼`);
    });
    s3.appendChild(el('div', 'row', null, [el('span', null, '生效最近几楼（0=全部楼层）'), crDepthInp]));
    s3.appendChild(el('div', 'row', null, [
      el('span', null, `规则列表 (${CUSTOM_RULES.length}条)`),
      (() => {
        const addB = el('button', 'btn', '+ 新增规则');
        addB.type = 'button';
        addB.addEventListener('click', () => {
          CUSTOM_RULES.push({ id: `r_${Date.now()}`, name: '新规则', pattern: '', flags: 'g', replace: '', enabled: true });
          saveJson(CUSTOM_RULES_KEY, CUSTOM_RULES);
          renderConsoleUI();
          showRenderToast('已新增 1 条替换规则');
        });
        return addB;
      })()
    ]));

    CUSTOM_RULES.forEach((cr, idx) => {
      const nInp = el('input'); nInp.placeholder = '规则名'; nInp.value = cr.name || ''; nInp.style.width = '92px';
      const pInp = el('input'); pInp.placeholder = '查找词/正则'; pInp.value = cr.pattern || ''; pInp.style.flex = '1';
      const rInp = el('input'); rInp.placeholder = '替换为文字'; rInp.value = cr.replace || ''; rInp.style.width = '100%';
      const saveCr = () => {
        cr.name = nInp.value; cr.pattern = pInp.value; cr.replace = rInp.value;
        saveJson(CUSTOM_RULES_KEY, CUSTOM_RULES);
        if (cr.pattern) {
          try {
            const rawFlags = String(cr.flags || 'g');
            new RegExp(cr.pattern, rawFlags.includes('g') ? rawFlags : `${rawFlags}g`);
          } catch (e) {
            showRenderToast(`正则语法无效（未生效）：${e.message}`, true);
            return;
          }
        }
        scheduleScanAll(40, true);
        showRenderToast('规则已保存');
      };
      nInp.addEventListener('change', saveCr); pInp.addEventListener('change', saveCr); rInp.addEventListener('change', saveCr);
      const togB = el('button', `btn${cr.enabled ? ' on' : ''}`, cr.enabled ? '开' : '关');
      togB.type = 'button';
      togB.addEventListener('click', () => { cr.enabled = !cr.enabled; saveJson(CUSTOM_RULES_KEY, CUSTOM_RULES); renderConsoleUI(); scheduleScanAll(20, true); showRenderToast(`规则已${cr.enabled ? '开启' : '关闭'}`); });
      const delB = el('button', 'btn del', '删');
      delB.type = 'button';
      let delArmed = false, delTimer = null;
      delB.addEventListener('click', () => {
        if (!delArmed) {
          delArmed = true; delB.textContent = '确认?';
          clearTimeout(delTimer);
          delTimer = setTimeout(() => { delArmed = false; if (delB.isConnected) delB.textContent = '删'; }, 2600);
          return;
        }
        clearTimeout(delTimer);
        CUSTOM_RULES.splice(idx, 1); saveJson(CUSTOM_RULES_KEY, CUSTOM_RULES); renderConsoleUI(); scheduleScanAll(20, true); showRenderToast('已删除规则');
      });
      s3.appendChild(el('div', 'row', null, [nInp, pInp, togB, delB]));
      s3.appendChild(rInp);
    });
    advDetails.append(advSummary, s3);

    const guideBtn = typeof hostWin.__MVU_CORE__?.openTerminal === 'function' ? el('button', 'btn', '⚙️ 总控') : null;
    if (guideBtn) {
      guideBtn.type = 'button';
      guideBtn.addEventListener('click', () => {
        consoleOpen = false;
        renderConsoleUI();
        hostWin.__MVU_CORE__?.openTerminal?.('console');
      });
    }
    const hdrLeft = el('div', 'row', null, [backBtn, el('span', null, '🎨 视觉与皮肤')]);
    const hdrRight = el('div', 'row', null, [guideBtn, closeBtn]);
    const box = el('div', 'box', null, [
      el('div', 'hdr', null, [hdrLeft, hdrRight]),
      skinBanner, s1, s2, advDetails
    ]);
    consoleMask.replaceChildren(box);
    if (prevScrollTop > 0) box.scrollTop = prevScrollTop;
  }

  function mountConsole() {
    if (!hostDoc.body) return;
    if (activeDragCleanup) activeDragCleanup();
    hostDoc.getElementById(CONSOLE_ROOT_ID)?.remove();
    consoleHost = hostDoc.createElement('div');
    consoleHost.id = CONSOLE_ROOT_ID;
    consoleHost.style.cssText = 'position:absolute;top:0;left:0;width:0;height:0;pointer-events:none;';
    consoleShadow = consoleHost.attachShadow({ mode: 'open' });
    consoleFab = el('button', 'fab', '🎨 皮肤');
    consoleFab.type = 'button';
    syncConsoleFabVisibility();
    bindFabDrag(consoleFab);
    consoleMask = el('div', 'mask');
    consoleMask.addEventListener('click', (e) => {
      if (Date.now() - consoleOpenedAt < 350) return;
      if (e.target === consoleMask) { consoleOpen = false; renderConsoleUI(); }
    });
    consoleShadow.append(el('style', null, buildConsoleCSS()), consoleFab, consoleMask);
    hostDoc.body.appendChild(consoleHost);
    syncConsoleViewport();
    clampFabPosition();
    renderConsoleUI();
  }

/* ===== MODULE: 07-lifecycle-and-host-bridge.js ===== */
  /* ==================== 10. 握手监听、插件出口与生命周期 ==================== */
  const unsubs = [];
  let globalStatVer = 0;
  const floorStatVer = new Map();
  let globalTextVer = 0;
  const floorTextVer = new Map();
  const knownEmptyDeltaFloors = new Set();
  let isGenerating = false;
  let genWatchdogTimer = null;
  let genIdleTimer = null;
  let waitFallbackTimer = null;
  let waitFallbackDueTs = 0;
  let resizeStageTimer = null;
  let lastGenEndTs = 0;
  let lastWatchdogBumpTs = 0;
  const GEN_HARD_TIMEOUT_MS = 180000; // 3 分钟硬上限，兼容深度思考模型长时间静默推理
  const GEN_STREAM_IDLE_MS = 18000;   // 已开始吐字后若连续 18 秒无变动则兜底解锁
  function clearWaitFallbackScan() {
    clearTimeout(waitFallbackTimer);
    waitFallbackTimer = null;
    waitFallbackDueTs = 0;
  }
  function scheduleWaitFallbackScan(delay = 1550) {
    const safeDelay = Math.max(40, Number(delay) || 1550);
    const dueTs = Date.now() + safeDelay;
    if (waitFallbackTimer && waitFallbackDueTs > 0 && waitFallbackDueTs <= dueTs) return;
    clearTimeout(waitFallbackTimer);
    waitFallbackDueTs = dueTs;
    waitFallbackTimer = setTimeout(() => {
      waitFallbackTimer = null;
      waitFallbackDueTs = 0;
      if (isOwner() && !isGenerating) scheduleScanAll(30);
    }, safeDelay);
  }
  function resetGenWatchdogs(sawStreamActivity = false) {
    clearTimeout(genWatchdogTimer);
    genWatchdogTimer = setTimeout(() => {
      if (!isOwner() || !isGenerating) return;
      setGeneratingState(false);
      scheduleScanAll(80);
    }, GEN_HARD_TIMEOUT_MS);
    if (sawStreamActivity) {
      clearTimeout(genIdleTimer);
      genIdleTimer = setTimeout(() => {
        if (!isOwner() || !isGenerating) return;
        setGeneratingState(false);
        scheduleScanAll(80);
      }, GEN_STREAM_IDLE_MS);
    }
  }
  function setGeneratingState(flag) {
    const nextFlag = Boolean(flag);
    if (isGenerating && !nextFlag) lastGenEndTs = Date.now();
    isGenerating = nextFlag;
    lastWatchdogBumpTs = 0;
    clearTimeout(genWatchdogTimer);
    clearTimeout(genIdleTimer);
    if (isGenerating) {
      clearWaitFallbackScan();
      resetGenWatchdogs(false);
    }
  }
  function bumpFloorVer(floorId = null, clearEmptyCache = false) {
    if (typeof floorId === 'number' && floorId >= 0) {
      floorStatVer.set(floorId, (floorStatVer.get(floorId) || 0) + 1);
      knownEmptyDeltaFloors.delete(floorId);
    } else {
      globalStatVer += 1;
      floorStatVer.clear();
      if (clearEmptyCache) knownEmptyDeltaFloors.clear();
    }
  }
  function bumpTextVer(floorId = null) {
    if (typeof floorId === 'number' && floorId >= 0) {
      floorTextVer.set(floorId, (floorTextVer.get(floorId) || 0) + 1);
    } else {
      globalTextVer += 1;
      floorTextVer.clear();
    }
  }
  let hookedCoreRef = null;
  const coreUnsubs = [];
  let chatObserver = null;

  function clearCoreHooks() {
    while (coreUnsubs.length) { try { coreUnsubs.pop()(); } catch (_) {} }
    hookedCoreRef = null;
  }

  function tryHookCore() {
    const core = hostWin.__MVU_CORE__;
    if (!core?.on) return;
    if (hookedCoreRef === core) return;
    clearCoreHooks();
    hookedCoreRef = core;
    coreUnsubs.push(core.on('stat_updated', (payload) => {
      clearWaitFallbackScan();
      setGeneratingState(false);
      const fid = (typeof payload?.floorId === 'number' && payload.floorId >= 0) ? payload.floorId : null;
      // 级联全量重算广播 fid===null 时同步清空 knownEmptyDeltaFloors，杜绝历史层新爆战利品/升级卡被旧空缓存锁死
      bumpFloorVer(fid, fid === null);
      scheduleScanAll(40, false, fid);
    }));
    coreUnsubs.push(core.on('roster_changed', () => scheduleScanAll(40)));
    if (typeof core.registerTerminalAction === 'function') {
      coreUnsubs.push(core.registerTerminalAction('render', {
        label: '🎨 外观', slot: 'rail', order: 25,
        onClick: () => { consoleOpen = true; consoleOpenedAt = Date.now(); renderConsoleUI(); }
      }));
    }
    if (typeof core.registerBackupKey === 'function') {
      coreUnsubs.push(core.registerBackupKey(PREFS_KEY, {
        label: '视觉与皮肤偏好 (Render)',
        onImport: (_val, meta) => reloadConfigFromStorage(meta?.ts || 0)
      }));
      coreUnsubs.push(core.registerBackupKey(CUSTOM_RULES_KEY, {
        label: '自定义文字替换规则 (Render)',
        onImport: (_val, meta) => reloadConfigFromStorage(meta?.ts || 0)
      }));
    }
    clearTimeout(coreProbeTimer);
    coreProbeTimer = null;
    standaloneFabFallback = false;
    syncConsoleFabVisibility();
    bumpFloorVer(null, true);
    if (consoleOpen) renderConsoleUI();
  }

  function onCoreReady() { if (!isOwner()) return; tryHookCore(); scheduleScanAll(40); }
  function onSuiteConfigImported(ev) {
    if (!isOwner()) return;
    const keys = ev?.detail?.keys;
    if (!Array.isArray(keys) || keys.includes(PREFS_KEY) || keys.includes(CUSTOM_RULES_KEY)) {
      reloadConfigFromStorage(ev?.detail?.ts || 0);
    }
  }
  function onVisualViewportChange() {
    if (!isOwner()) return;
    syncConsoleViewport();
    clampFabPosition();
  }
  function onViewportResize() {
    if (!isOwner()) return;
    syncConsoleViewport();
    clampFabPosition();
    // R-3: 横竖屏/视口尺寸变更后合批刷新可见像素舞台缓存；仅在真实尺寸或 DPR 变化时重绘，防手机地址栏升降闪屏
    clearTimeout(resizeStageTimer);
    resizeStageTimer = setTimeout(() => {
      resizeStageTimer = null;
      if (!isOwner()) return;
      const dpr = Math.min(hostWin.devicePixelRatio || 1, 2);
      for (const ctrl of [...activeStageControllers]) {
        if (!ctrl.canvas || !ctrl.canvas.isConnected) {
          try { ctrl.destroy(); } catch (_) {}
          continue;
        }
        if (!ctrl.visible) {
          ctrl.invalidateLayout?.();
          continue;
        }
        const rect = ctrl.canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) continue;
        const nextW = Math.max(180, Math.round(rect.width));
        const nextH = Math.max(88, Math.round(rect.height));
        if (nextW === ctrl.cachedW && nextH === ctrl.cachedH && dpr === ctrl.cachedDpr && !ctrl.needsRealMeasure) {
          continue;
        }
        ctrl.invalidateLayout?.();
        if (ctrl.hasPainted || ctrl.needsRealMeasure) ctrl.drawFrame(true);
      }
    }, 100);
  }

  function boot() {
    if (!isOwner()) return;
    injectGlobalHideCSS();
    mountConsole();
    tryHookCore();
    // R-1: 单装脱离核心引擎时 1.5s 自动显现独立浮球，避免手机端找不到皮肤/开关控制台
    clearTimeout(coreProbeTimer);
    if (!CoreBridge.isConnected()) {
      coreProbeTimer = setTimeout(() => {
        coreProbeTimer = null;
        if (!isOwner() || CoreBridge.isConnected()) return;
        standaloneFabFallback = true;
        syncConsoleFabVisibility();
      }, 1500);
    }
    hostWin.addEventListener('mvu:core-ready', onCoreReady);
    hostWin.addEventListener('mvu:suite-config-imported', onSuiteConfigImported);
    hostWin.addEventListener('resize', onViewportResize);
    hostWin.addEventListener('orientationchange', onViewportResize);
    if (hostWin.visualViewport) {
      hostWin.visualViewport.addEventListener('resize', onVisualViewportChange);
      hostWin.visualViewport.addEventListener('scroll', onVisualViewportChange);
    }
    scheduleScanAll(150);

    // R-3: 优先走 STREAM_TOKEN_RECEIVED 续期流式看门狗，免除全聊天树 characterData 监听开销
    let hasStreamTokenEvent = false;
    if (typeof eventOn === 'function' && typeof tavern_events !== 'undefined') {
      if (tavern_events.STREAM_TOKEN_RECEIVED) {
        hasStreamTokenEvent = true;
        const streamEv = tavern_events.STREAM_TOKEN_RECEIVED;
        const onStreamToken = () => {
          if (!isOwner() || !isGenerating) return;
          const now = Date.now();
          if (now - lastWatchdogBumpTs < 1000) return;
          lastWatchdogBumpTs = now;
          resetGenWatchdogs(true);
        };
        const maybeStreamUnsub = eventOn(streamEv, onStreamToken);
        unsubs.push(() => {
          try {
            if (typeof maybeStreamUnsub === 'function') maybeStreamUnsub();
            else if (typeof eventRemoveListener === 'function') eventRemoveListener(streamEv, onStreamToken);
          } catch (_) {}
        });
      }
      ['GENERATION_STARTED', 'GENERATION_STOPPED', 'GENERATION_ENDED', 'MESSAGE_RECEIVED', 'CHARACTER_MESSAGE_RENDERED', 'MESSAGE_UPDATED', 'MESSAGE_EDITED', 'MESSAGE_SWIPED', 'CHAT_CHANGED', 'MESSAGE_DELETED'].forEach(ev => {
        const evName = tavern_events[ev];
        if (!evName) return;
        const handler = (arg0, _arg1, dryRun) => {
          if (!isOwner()) return;
          if (ev === 'GENERATION_STARTED') {
            if (!dryRun && arg0 !== 'quiet' && arg0 !== 'impersonate') setGeneratingState(true);
            return;
          }
          if (ev === 'GENERATION_ENDED' || ev === 'GENERATION_STOPPED' || ev === 'MESSAGE_RECEIVED' || ev === 'CHAT_CHANGED') {
            if (ev !== 'CHAT_CHANGED') lastGenEndTs = Date.now();
            setGeneratingState(false);
          }
          const hasValidId = arg0 !== null && arg0 !== undefined && arg0 !== '' && Number.isInteger(Number(arg0)) && Number(arg0) >= 0;
          if (ev === 'MESSAGE_EDITED' || ev === 'MESSAGE_SWIPED') {
            if (hasValidId) {
              const targetId = Number(arg0);
              invalidateRawBlockCache(targetId);
              bumpFloorVer(targetId);
              bumpTextVer(targetId);
              scheduleScanAll(70, false, targetId);
              return;
            }
            invalidateRawBlockCache();
            bumpFloorVer(null);
            bumpTextVer(null);
          } else if (ev === 'MESSAGE_UPDATED' || ev === 'CHARACTER_MESSAGE_RENDERED') {
            if (hasValidId) {
              const targetId = Number(arg0);
              if (ev === 'MESSAGE_UPDATED') invalidateRawBlockCache(targetId);
              bumpTextVer(targetId);
              scheduleScanAll(70, false, targetId);
              return;
            }
          } else if (ev === 'CHAT_CHANGED') {
            lastKnownAiCount = -1;
            invalidateRawBlockCache();
            bumpFloorVer(null, true);
            bumpTextVer(null);
          } else if (ev === 'MESSAGE_DELETED') {
            lastKnownAiCount = -1;
            invalidateRawBlockCache();
            bumpFloorVer(null, true);
            bumpTextVer(null);
          }
          scheduleScanAll(70);
        };
        const maybeUnsub = eventOn(evName, handler);
        unsubs.push(() => {
          try {
            if (typeof maybeUnsub === 'function') maybeUnsub();
            else if (typeof eventRemoveListener === 'function') eventRemoveListener(evName, handler);
          } catch (_) {}
        });
      });
    }

    const chatEl = hostDoc.getElementById('chat');
    if (chatEl && typeof MutationObserver !== 'undefined') {
      chatObserver = new MutationObserver((mutations) => {
        if (!isOwner()) return;
        if (isGenerating) {
          // R-2: 流式吐字期 1000ms 节流续期看门狗，杜绝逐字重建定时器导致手机发热掉帧
          const now = Date.now();
          if (now - lastWatchdogBumpTs < 1000) return;
          for (const m of mutations) {
            const tgt = m.target && m.target.nodeType === 1 ? m.target : m.target?.parentElement;
            if (tgt && tgt.closest('.mvu-re-host, .mvu-cr-node')) continue;
            lastWatchdogBumpTs = now;
            resetGenWatchdogs(true);
            break;
          }
          return;
        }
        let shouldScan = false;
        for (const m of mutations) {
          if (m.target === chatEl) { shouldScan = true; break; }
          const tgt = m.target && m.target.nodeType === 1 ? m.target : m.target?.parentElement;
          if (!tgt || tgt.closest('.mvu-re-host, .mvu-cr-node')) continue;
          if (m.addedNodes && m.addedNodes.length > 0) {
            for (const n of m.addedNodes) {
              if (n.nodeType !== 1) continue;
              if (n.classList?.contains('mvu-re-host') || n.classList?.contains('mvu-cr-node')) continue;
              if (n.classList?.contains('mvu-slot') || n.classList?.contains('custom-mvu-slot') || n.querySelector?.('.mvu-slot, .custom-mvu-slot')) {
                shouldScan = true;
                break;
              }
            }
          }
          if (shouldScan) break;
        }
        if (shouldScan) scheduleScanAll(140);
      });
      chatObserver.observe(chatEl, hasStreamTokenEvent ? { childList: true, subtree: true } : { childList: true, subtree: true, characterData: true });
    }
  }

  hostWin.__MVU_RENDER__ = {
    version: RENDER_VER,
    registerRule,
    registerCardSkin,
    syncCardSkins: () => syncCardSkins(true),
    onShadowMounted,
    getActiveCardSkin: getActiveExternalCardSkinInfo,
    registerTheaterLayer,
    unregisterTheaterLayer(id) {
      if (THEATER_LAYERS.delete(id)) {
        PixelTheaterHook.version += 1;
        scheduleScanAll(20, true);
      }
    },
    registerSpritePack,
    inferActorArchetype,
    resolveSprite,
    buildTheaterScene,
    setPixelTheater(fn) {
      PixelTheaterHook.mount = typeof fn === 'function' ? fn : null;
      PixelTheaterHook.hasCustom = typeof fn === 'function';
      PixelTheaterHook.version += 1;
      scheduleScanAll(10, true);
    },
    getThemes: () => Object.entries(THEMES).map(([key, t]) => ({ key, name: t.name })),
    getPrefs: () => ({ ...PREFS, customRuleCount: CUSTOM_RULES.length }),
    setPref: (key, val) => {
      const ALLOWED_BOOL = new Set(['enableHud', 'enableFight', 'enableLoot', 'enableCharacter', 'enablePixelTheater', 'theaterAutoPlay', 'showConsoleBtn', 'enableCustomRegex']);
      const ALLOWED_DEPTH = new Set(['hudMaxDepth', 'panelMaxDepth', 'charMaxDepth']);
      if (key === 'theme') {
        if (!THEMES[val]) return false;
        PREFS.theme = val;
      } else if (ALLOWED_BOOL.has(key)) {
        PREFS[key] = Boolean(val);
      } else if (ALLOWED_DEPTH.has(key)) {
        const n = Math.floor(Number(val));
        if (!Number.isFinite(n)) return false;
        PREFS[key] = Math.max(0, Math.min(98, n));
      } else if (key === 'customRegexMaxDepth') {
        const n = Math.floor(Number(val));
        if (!Number.isFinite(n)) return false;
        PREFS.customRegexMaxDepth = Math.max(0, Math.min(99, n));
      } else {
        return false;
      }
      saveJson(PREFS_KEY, PREFS);
      injectGlobalHideCSS();
      syncCardSkins();
      if (consoleOpen) renderConsoleUI();
      scheduleScanAll(10, true);
      return true;
    },
    refresh: () => { setGeneratingState(false); lastKnownAiCount = -1; invalidateRawBlockCache(); bumpFloorVer(null, true); bumpTextVer(null); scheduleScanAll(10, true); },
    openConsole: () => { consoleOpen = true; consoleOpenedAt = Date.now(); renderConsoleUI(); }
  };
  try { hostWin.dispatchEvent(new CustomEvent('mvu:render-ready', { detail: { version: RENDER_VER } })); } catch (_) {}

  hostWin.__MVU_RENDER_CLEANUP__ = () => {
    clearTimeout(coreProbeTimer);
    coreProbeTimer = null;
    standaloneFabFallback = false;
    clearTimeout(scanTimer);
    clearTimeout(genWatchdogTimer);
    clearTimeout(genIdleTimer);
    clearWaitFallbackScan();
    clearTimeout(resizeStageTimer);
    isGenerating = false;
    lastKnownAiCount = -1;
    rawBlockCacheByFloor.clear();
    floorTextVer.clear();
    for (const ctrl of [...activeStageControllers]) { try { ctrl.destroy(); } catch (_) {} }
    activeStageControllers.clear();
    for (const customCtrl of [...activeCustomStages]) { try { customCtrl.destroy(); } catch (_) {} }
    activeCustomStages.clear();
    if (stageIO) { try { stageIO.disconnect(); } catch (_) {} stageIO = null; }
    if (activeDragCleanup) activeDragCleanup();
    CARD_SKIN_REGISTRY.clear();
    SHADOW_MOUNT_LISTENERS.clear();
    skinSheetCache.clear();
    try { hostDoc.removeEventListener('DOMContentLoaded', boot); } catch (_) {}
    hostWin.removeEventListener('mvu:core-ready', onCoreReady);
    hostWin.removeEventListener('mvu:suite-config-imported', onSuiteConfigImported);
    hostWin.removeEventListener('resize', onViewportResize);
    hostWin.removeEventListener('orientationchange', onViewportResize);
    if (hostWin.visualViewport) {
      hostWin.visualViewport.removeEventListener('resize', onVisualViewportChange);
      hostWin.visualViewport.removeEventListener('scroll', onVisualViewportChange);
    }
    if (chatObserver) chatObserver.disconnect();
    clearCoreHooks();
    while (unsubs.length) { try { unsubs.pop()(); } catch (_) {} }
    hostDoc.getElementById(GLOBAL_STYLE_ID)?.remove();
    hostDoc.querySelectorAll('#chat .mvu-re-host').forEach(elNode => {
      if (elNode.shadowRoot) destroyStagesIn(elNode.shadowRoot);
      elNode.remove();
    });
    hostDoc.querySelectorAll('#chat .mes_text').forEach(mt => {
      const crNodes = mt.querySelectorAll('.mvu-cr-node[data-orig-text]');
      if (crNodes.length > 0) {
        crNodes.forEach(sp => sp.replaceWith(hostDoc.createTextNode(sp.dataset.origText)));
        mt.normalize();
      }
      mt.querySelectorAll('.mvu-cr-stamp').forEach(el => el.remove());
      delete mt.dataset.mvuCrActive;
      delete mt.dataset.mvuCrSig;
      delete mt.dataset.mvuCrPostLen;
    });
    consoleHost?.remove();
    consoleHost = null; consoleShadow = null; consoleFab = null; consoleMask = null; advFoldOpen = false;
  };

  if (hostDoc.readyState === 'loading') hostDoc.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();