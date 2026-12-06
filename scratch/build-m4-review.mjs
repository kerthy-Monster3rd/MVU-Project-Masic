#!/usr/bin/env node
/**
 * 单向派生脚本：从当前分支真实引擎源码派生只读审片页 scratch/m4-hd2d-review.html
 * 来源（只读）：
 *   - theater-workshop/00-shared-atomic-kernel.js
 *   - theater-workshop/01-combat-bundle.js
 * 严禁在生成的 HTML 中手改引擎逻辑；修改审片页外壳请编辑本脚本后重新执行：
 *   node scratch/build-m4-review.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const SRC_00 = path.join(REPO_ROOT, 'theater-workshop', '00-shared-atomic-kernel.js');
const SRC_01 = path.join(REPO_ROOT, 'theater-workshop', '01-combat-bundle.js');
const OUT_HTML = path.join(REPO_ROOT, 'scratch', 'm4-hd2d-review.html');

function escapeInlineScript(code) {
  return String(code).replace(/<\/(script)/gi, '<\\/$1');
}

function buildSandboxShimScript() {
  return `(function () {
  'use strict';
  const errors = [];
  globalThis.__M4_REVIEW_ERRORS__ = errors;
  globalThis.__M4_STORAGE_FALLBACK__ = false;

  function formatErrorLine(type, msg, line, col) {
    const loc = (typeof line === 'number' && line > 0)
      ? (' (line ' + line + (typeof col === 'number' && col > 0 ? (':' + col) : '') + ')')
      : '';
    return 'ERR [' + (type || 'Error') + ']: ' + (msg || 'Unknown error') + loc;
  }

  function renderErrorToBar(text) {
    const el = (typeof document !== 'undefined' && document.getElementById)
      ? document.getElementById('status-line')
      : null;
    if (el) {
      el.className = 'status-line is-error';
      el.textContent = text;
    }
  }

  function reportReviewError(type, msg, line, col) {
    const lineText = formatErrorLine(type, msg, line, col);
    errors.push(lineText);
    renderErrorToBar(errors.join('\\n'));
  }

  globalThis.__M4_REPORT_ERROR__ = reportReviewError;

  if (typeof window !== 'undefined') {
    window.onerror = function (message, _source, lineno, colno, error) {
      const errType = (error && error.name) ? error.name : 'Error';
      const errMsg = (error && error.message) ? error.message : String(message || 'Script error');
      reportReviewError(errType, errMsg, lineno, colno);
      return false;
    };
    if (typeof window.addEventListener === 'function') {
      window.addEventListener('unhandledrejection', function (ev) {
        const reason = ev && ev.reason;
        const errType = (reason && reason.name) ? reason.name : 'UnhandledRejection';
        const errMsg = (reason && reason.message) ? reason.message : String(reason || 'Promise rejected');
        reportReviewError(errType, errMsg, 0, 0);
      });
    }
  }

  function createMemoryStorage() {
    const map = new Map();
    return {
      get length() { return map.size; },
      key(i) {
        const idx = Number(i);
        if (!Number.isInteger(idx) || idx < 0 || idx >= map.size) return null;
        return Array.from(map.keys())[idx] ?? null;
      },
      getItem(k) {
        const key = String(k);
        return map.has(key) ? map.get(key) : null;
      },
      setItem(k, v) {
        map.set(String(k), String(v));
      },
      removeItem(k) {
        map.delete(String(k));
      },
      clear() {
        map.clear();
      }
    };
  }

  function guardStorage(propName) {
    let ok = false;
    try {
      const target = (typeof window !== 'undefined' && window) ? window : globalThis;
      const st = target[propName];
      if (st && typeof st.getItem === 'function') {
        st.getItem('__m4_review_readonly_probe__');
        ok = true;
      }
    } catch (_) {
      ok = false;
    }
    if (ok) return;

    const mem = createMemoryStorage();
    globalThis.__M4_STORAGE_FALLBACK__ = true;
    const targets = [];
    if (typeof globalThis !== 'undefined' && globalThis) targets.push(globalThis);
    if (typeof window !== 'undefined' && window && window !== globalThis) targets.push(window);
    for (const t of targets) {
      try {
        Object.defineProperty(t, propName, {
          configurable: true,
          enumerable: true,
          get() { return mem; }
        });
      } catch (_) {}
    }
  }

  guardStorage('localStorage');
  guardStorage('sessionStorage');
})();`;
}

function buildControllerScript() {
  return `(function () {
  'use strict';
  const reportErr = typeof globalThis.__M4_REPORT_ERROR__ === 'function'
    ? globalThis.__M4_REPORT_ERROR__
    : function (type, msg, line, col) {
        const el = document.getElementById('status-line');
        if (el) {
          el.className = 'status-line is-error';
          el.textContent = 'ERR [' + type + ']: ' + msg + (line ? ' (line ' + line + (col ? ':' + col : '') + ')' : '');
        }
      };

  const K = (typeof MONO_KERNEL !== 'undefined' ? MONO_KERNEL : globalThis.MONO_KERNEL);
  const C = (typeof COMBAT_MODULE !== 'undefined' ? COMBAT_MODULE : globalThis.COMBAT_MODULE);
  if (!K || !C) {
    const missing = [];
    if (!K) missing.push('MONO_KERNEL');
    if (!C) missing.push('COMBAT_MODULE');
    const prior = Array.isArray(globalThis.__M4_REVIEW_ERRORS__) && globalThis.__M4_REVIEW_ERRORS__.length
      ? (' | 前置异常: ' + globalThis.__M4_REVIEW_ERRORS__.join(' ; '))
      : '';
    reportErr('LoadError', missing.join(' / ') + ' 未就绪' + prior, 0, 0);
    return;
  }

  try {
    const BIOMES = [
      { id: 'ruins',    label: '古遗迹' },
      { id: 'forest',   label: '迷雾林' },
      { id: 'town',     label: '石砌镇' },
      { id: 'mountain', label: '雪山脊' },
      { id: 'castle',   label: '黑曜堡' }
    ];
    const ATMOS = [
      { id: 'day',   label: '昼' },
      { id: 'dusk',  label: '暮' },
      { id: 'night', label: '夜' },
      { id: 'war',   label: '烽' }
    ];
    const PALETTE_LIST = [
      { id: 'octopath_hd2d',      label: 'HD-2D 全彩' },
      { id: 'octopath_cinematic', label: 'HD-2D 深影' },
      { id: 'octopath_dawn',      label: 'HD-2D 晨光' }
    ];

    // 8 组实战场景预设：覆盖 4 阶 CQ 特效、360px 左右暴击飘字、顿帧、破盾、电影遮幅与暗角聚光、连击、护盾/治疗
    const SCENARIOS = [
      {
        id: 't1_light',
        label: 'T1 轻击·迅刺',
        badge: 'Tier 1 · 轻击微滞',
        rawFightText: [
          '<fight>',
          '类型: 战斗 | 回合: R01 | 先攻: 我方先手',
          '我方状态: 洛兰 HP 110/110 [轻骑游侠] | 莉娜 HP 88/88 [旅法师]',
          '敌方状态: 林地斥候 HP 95/95 [潜行] | 沼泽史莱姆 HP 60/60 [史莱姆]',
          '我方动作: 洛兰 -> 林地斥候 疾风迅刺 [穿刺] | 检定: 1d20+5=17 | 结果: 命中 | 伤害: -18',
          '</fight>'
        ].join('\\n')
      },
      {
        id: 't2_elem',
        label: 'T2 标准·烈焰斩',
        badge: 'Tier 2 · 4阶火弧 + 轻暗角',
        rawFightText: [
          '<fight>',
          '类型: 战斗 | 回合: R02 | 先攻: 我方先手',
          '我方状态: 亚瑟 HP 120/120 [圣殿骑士 护盾:25] | 莉娜 HP 90/90 [星辉法师]',
          '敌方状态: 霜狼骑兵 HP 110/110 [野兽] | 幽影术士 HP 80/80 [幽灵]',
          '我方动作: 亚瑟 -> 霜狼骑兵 炽焰裂空斩 [火/斩击] | 检定: 1d20+6=21 | 结果: 命中 | 伤害: -46',
          '</fight>'
        ].join('\\n')
      },
      {
        id: 't3_aoe',
        label: 'T3 重击·雷霆AOE',
        badge: 'Tier 3 · 重蓄力 + 冲击环 + 中暗角',
        rawFightText: [
          '<fight>',
          '类型: 战斗 | 回合: R03 | 先攻: 我方先手',
          '我方状态: 莉娜 HP 92/92 [星辉法师] | 亚瑟 HP 120/120 [骑士]',
          '敌方状态: 铁甲卫兵 HP 130/130 [重甲 护盾:20] | 荒野狼群 HP 90/90 [集群x4]',
          '我方动作: 莉娜 -> 敌方全体 苍穹落雷审判 [雷/弹幕/AOE] | 检定: 1d20+7=23 | 结果: 重击 | 伤害: -68',
          '</fight>'
        ].join('\\n')
      },
      {
        id: 't4_crit_right',
        label: 'T4 暴击·破盾右飘字',
        badge: 'Tier 4 · 360px 右侧暴击大字 + 110ms顿帧 + 电影遮幅',
        rawFightText: [
          '<fight>',
          '类型: 战斗 | 回合: R04 | 先攻: 我方先手',
          '我方状态: 亚瑟 HP 120/120 [圣殿骑士 护盾:35] | 莉娜 HP 92/92 [星辉法师]',
          '敌方状态: 黑曜统领 HP 180/180 [Boss 护盾:30] | 机甲哨兵 HP 110/110 [机甲]',
          '我方动作: 亚瑟 -> 黑曜统领 圣焰破晓裁决 [火/斩击] | 检定: 1d20+8=28 | 结果: 暴击 破盾 | 伤害: -148',
          '</fight>'
        ].join('\\n')
      },
      {
        id: 't4_crit_left',
        label: 'T4 暴击·左友边界测试',
        badge: 'Tier 4 · 360px 左侧 crit 图标 + 2x 大字防裁切实测',
        rawFightText: [
          '<fight>',
          '类型: 战斗 | 回合: R04 | 先攻: 敌方突袭',
          '我方状态: 莉娜 HP 160/160 [星辉法师 护盾:20] | 亚瑟 HP 140/140 [骑士]',
          '敌方状态: 暗影龙骑 HP 190/190 [Boss] | 霜魔导士 HP 100/100 [幽灵]',
          '敌方动作: 暗影龙骑 -> 莉娜 绝望冰枪贯杀 [冰/穿刺] | 检定: 1d20+9=29 | 结果: 暴击 破盾 | 伤害: -136',
          '</fight>'
        ].join('\\n')
      },
      {
        id: 't4_execute',
        label: 'T4 斩杀·穿盾真伤KO',
        badge: 'Execute · 145ms强顿帧 + 强暗角聚光 + 电影遮幅',
        rawFightText: [
          '<fight>',
          '类型: 战斗 | 回合: R05 | 先攻: 我方决胜',
          '我方状态: 维克托 HP 135/135 [龙枪圣卫] | 赛琳 HP 98/98 [圣光牧师]',
          '敌方状态: 黑曜暴君 HP 85/240 [Boss 护盾:40]',
          '我方动作: 维克托 -> 黑曜暴君 终焉星辉贯灭 [光/穿刺/穿盾真伤] | 检定: 1d20+10=30 | 结果: 暴击 击杀 | 伤害: -215',
          '</fight>'
        ].join('\\n')
      },
      {
        id: 'combo_multi',
        label: '连击·三段节奏阶梯',
        badge: '连击 · 前轻快后重滞 + 尾击放大',
        rawFightText: [
          '<fight>',
          '类型: 战斗 | 回合: R02 | 先攻: 我方先手',
          '我方状态: 影刃 HP 105/105 [暗影游侠] | 赛琳 HP 95/95 [牧师]',
          '敌方状态: 腐化巨熊 HP 165/165 [野兽]',
          '我方动作: 影刃 -> 腐化巨熊 翠毒三连乱舞 [毒/斩击/连击] | 检定: 1d20+7=24 | 结果: 暴击 | 伤害: -96',
          '</fight>'
        ].join('\\n')
      },
      {
        id: 'support_aura',
        label: '护盾/圣愈·情绪光',
        badge: '辅助 · 局部自然情绪光（HD-2D 纯净氛围验证）',
        rawFightText: [
          '<fight>',
          '类型: 战斗 | 回合: R03 | 先攻: 我方支援',
          '我方状态: 赛琳 HP 82/100 [圣光牧师] | 亚瑟 HP 75/120 [骑士]',
          '敌方状态: 幽影卫士 HP 110/110 [幽灵]',
          '我方动作: 赛琳 -> 亚瑟 圣穹守护屏障 [光/护盾] | 检定: 自动 | 结果: 护盾 | 效果: +45',
          '我方动作: 赛琳 -> 亚瑟 晨曦圣光愈合 [光/治疗] | 检定: 自动 | 结果: 治疗 | 恢复: +38',
          '</fight>'
        ].join('\\n')
      }
    ];

    // 14 枚全彩 20x20 头像总览（4 非人原型 + 10 人形职业/头饰搭配，全部直调 MONO_KERNEL.drawPortrait20）
    const PORTRAITS_14 = [
      { name: '晶核史莱姆', tag: 'slime',    archetype: 'slime',  tone: 'GREEN',  isFoe: true,  genes: { shoulder: 0, head: 0, glint: 0, prop: 0 } },
      { name: '虚空幽灵',   tag: 'spirit',   archetype: 'spirit', tone: 'VIOLET', isFoe: true,  genes: { shoulder: 1, head: 1, glint: 1, prop: 1 } },
      { name: '赤鬃炎狼',   tag: 'beast',    archetype: 'beast',  tone: 'RED',    isFoe: true,  genes: { shoulder: 2, head: 2, glint: 2, prop: 2 } },
      { name: '秘银机甲',   tag: 'mech',     archetype: 'mech',   tone: 'CYAN',   isFoe: true,  genes: { shoulder: 3, head: 3, glint: 3, prop: 3 } },
      { name: '重装骑士',   tag: 'human·0',  archetype: 'human',  tone: 'GOLD',   isFoe: false, genes: { shoulder: 0, head: 0, glint: 0, prop: 0 } },
      { name: '旅法师',     tag: 'human·1',  archetype: 'human',  tone: 'CYAN',   isFoe: false, genes: { shoulder: 1, head: 1, glint: 2, prop: 2 } },
      { name: '暗影游侠',   tag: 'human·2',  archetype: 'human',  tone: 'GREEN',  isFoe: false, genes: { shoulder: 2, head: 2, glint: 1, prop: 1 } },
      { name: '圣殿骑士',   tag: 'human·3',  archetype: 'human',  tone: 'GOLD',   isFoe: false, genes: { shoulder: 3, head: 3, glint: 0, prop: 3 } },
      { name: '战盔卫士',   tag: 'human·4',  archetype: 'human',  tone: 'CYAN',   isFoe: false, genes: { shoulder: 4, head: 4, glint: 4, prop: 4 } },
      { name: '晨曦女武神', tag: 'human·5',  archetype: 'human',  tone: 'GOLD',   isFoe: false, genes: { shoulder: 5, head: 5, glint: 5, prop: 0 } },
      { name: '精灵弓手',   tag: 'human·6',  archetype: 'human',  tone: 'GREEN',  isFoe: false, genes: { shoulder: 6, head: 6, glint: 6, prop: 1 } },
      { name: '绯红狂战',   tag: 'human·7',  archetype: 'human',  tone: 'RED',    isFoe: false, genes: { shoulder: 0, head: 7, glint: 3, prop: 4 } },
      { name: '圣光牧师',   tag: 'human·10', archetype: 'human',  tone: 'GOLD',   isFoe: false, genes: { shoulder: 1, head: 10, glint: 2, prop: 2 } },
      { name: '黑曜领主',   tag: 'human·11', archetype: 'human',  tone: 'VIOLET', isFoe: true,  genes: { shoulder: 5, head: 11, glint: 4, prop: 5 } }
    ];

    const state = {
      viewportMode: '360',   // '360' | '640' | 'auto'
      paletteId: 'octopath_hd2d',
      biome: 'forest',
      atmo: 'night',
      scenarioId: 't4_crit_right',
      speed: 1.0,
      portraitFlip: false,
      portraitFlash: false,
      portraitBreath: false,
      stageData: null,
      ctrl: null,
      lastInfo: null
    };

    const els = {
      frame: document.getElementById('stage-frame'),
      stage: document.getElementById('combat-stage'),
      telemetry: document.getElementById('telemetry-bar'),
      statusLine: document.getElementById('status-line'),
      scrub: document.getElementById('timeline-scrub'),
      scrubReadout: document.getElementById('scrub-readout'),
      btnPlayToggle: document.getElementById('btn-play-toggle'),
      portraitGrid: document.getElementById('portrait-grid')
    };

    function resolveStageHeight(w) {
      return w < 430 ? 152 : 180;
    }

    function applyViewportMode() {
      const m = state.viewportMode;
      if (m === '360') {
        els.frame.style.width = '360px';
        els.frame.style.maxWidth = '100%';
      } else if (m === '640') {
        els.frame.style.width = '640px';
        els.frame.style.maxWidth = '100%';
      } else {
        els.frame.style.width = '100%';
        els.frame.style.maxWidth = '100%';
      }
      const rectW = Math.round(els.frame.getBoundingClientRect().width || (m === '360' ? 360 : 640));
      els.stage.style.height = resolveStageHeight(rectW) + 'px';
      if (state.ctrl) {
        state.ctrl.drawFrame(true);
      }
      updateTelemetry();
    }

    function buildStageData() {
      const sc = SCENARIOS.find(s => s.id === state.scenarioId) || SCENARIOS[0];
      const seed = K.hash32(sc.id + '|' + state.biome + '|' + state.atmo);
      state.stageData = C.normalizeData('combat', null, {
        rawFightText: sc.rawFightText,
        biome: state.biome,
        atmo: state.atmo,
        seed
      }, {});
      return state.stageData;
    }

    function updateTelemetry() {
      const ctrl = state.ctrl;
      const data = state.stageData;
      const durMs = data ? C.getDurationMs(data) : 1000;
      const m = ctrl && ctrl.lastMetrics;
      const ovX = document.documentElement.scrollWidth > window.innerWidth;
      const sb = m && m.safeBox ? ('[' + m.safeBox.x0 + ',' + m.safeBox.y0 + '→' + m.safeBox.x1 + ',' + m.safeBox.y1 + ']') : '-';
      const sim = ctrl ? Math.round(ctrl.simMs) : 0;
      const hs = ctrl ? Math.round(ctrl.hitStopMs) : 0;
      const info = state.lastInfo;
      const stMode = globalThis.__M4_STORAGE_FALLBACK__ ? ' | 存储:内存沙箱' : '';
      els.telemetry.textContent =
        '视口 ' + (m ? (m.w + '×' + m.h + ' (v:' + m.vw + '×' + m.vh + ')') : '-') +
        ' | safeBox ' + sb +
        ' | ovX=' + ovX +
        ' | 顿帧=' + hs + 'ms' +
        stMode +
        (info ? (' | 招式:' + info.move + ' [' + info.statusTag + ']') : '');
      const pct = durMs > 0 ? Math.min(1000, Math.max(0, Math.round((sim / durMs) * 1000))) : 0;
      els.scrub.value = String(pct);
      els.scrubReadout.textContent = sim + ' / ' + Math.round(durMs) + 'ms';
    }

    function mountStage(autoPlay = true) {
      K.prefs.paletteId = state.paletteId;
      K.prefs.playbackSpeed = state.speed;
      K.clearBackdropCache();
      buildStageData();
      if (state.ctrl && typeof state.ctrl.destroy === 'function') {
        state.ctrl.destroy();
      }
      const initW = Math.round(els.frame.getBoundingClientRect().width || 360);
      const initH = resolveStageHeight(initW);
      els.stage.style.height = initH + 'px';
      state.ctrl = K.createStageController(
        els.stage,
        initH,
        C,
        () => state.stageData,
        (info) => {
          state.lastInfo = info;
          updateTelemetry();
        },
        (st) => {
          els.btnPlayToggle.textContent = st === 'play' ? '⏸ 暂停' : '▶ 继续';
        },
        {
          autoPlay,
          isStudio: true,
          resolveHeightPx: resolveStageHeight
        }
      );
      if (state.ctrl) {
        state.ctrl.simMs = 0;
        state.ctrl.triggered.clear();
        state.ctrl.drawFrame(false);
        if (autoPlay) state.ctrl.start();
      }
      const sc = SCENARIOS.find(s => s.id === state.scenarioId);
      els.statusLine.className = 'status-line';
      els.statusLine.textContent = (sc ? sc.badge : '') + ' · 场景:' + state.biome + ' × 时段:' + state.atmo + ' · 调色:' + state.paletteId;
      updateTelemetry();
    }

    function jumpToPhase(phase) {
      if (!state.ctrl || !state.stageData) return;
      const tl = state.stageData.timeline;
      const beat = tl.events[0];
      const beatMs = tl.beatMs || 1500;
      const hitCut = (beat && beat.recipe && beat.recipe.cadence && beat.recipe.cadence.hitCut) || 0.42;
      let frac = 0.2;
      if (phase === 'windup') frac = Math.max(0.08, hitCut * 0.48);
      else if (phase === 'smear') frac = Math.max(0.15, hitCut - 0.04);
      else if (phase === 'hitstop') frac = hitCut + 0.015;
      else if (phase === 'critpop') frac = Math.min(0.90, hitCut + 0.20);
      state.ctrl.pause();
      state.ctrl.simMs = Math.round(beatMs * frac);
      state.ctrl.hitStopMs = phase === 'hitstop' ? 110 : 0;
      state.ctrl.drawFrame(true);
      updateTelemetry();
    }

    function renderPortraits() {
      K.prefs.paletteId = state.paletteId;
      const pal = K.getPal();
      els.portraitGrid.replaceChildren();
      for (const item of PORTRAITS_14) {
        const card = document.createElement('div');
        card.className = 'p-card';
        const cv = document.createElement('canvas');
        cv.width = 20;
        cv.height = 20;
        cv.className = 'p-canvas';
        const ctx = cv.getContext('2d', { alpha: false });
        ctx.imageSmoothingEnabled = false;
        ctx.fillStyle = pal.K1;
        ctx.fillRect(0, 0, 20, 20);
        const tone = K.getTone(pal, item.tone);
        K.drawPortrait20(
          ctx,
          item.genes,
          0,
          0,
          state.portraitFlip ? !item.isFoe : item.isFoe,
          pal,
          tone,
          {
            ditherLv: 16,
            hitFlash: state.portraitFlash,
            glintPulse: true,
            breath: state.portraitBreath ? 1 : 0,
            isFoe: item.isFoe
          },
          item.archetype
        );
        const lbl = document.createElement('div');
        lbl.className = 'p-name';
        lbl.textContent = item.name;
        const sub = document.createElement('div');
        sub.className = 'p-tag';
        sub.textContent = item.tag;
        card.append(cv, lbl, sub);
        els.portraitGrid.appendChild(card);
      }
    }

    function renderChips(containerId, items, activeId, onPick) {
      const box = document.getElementById(containerId);
      box.replaceChildren();
      for (const it of items) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip' + (it.id === activeId ? ' is-active' : '');
        btn.textContent = it.label;
        btn.addEventListener('click', () => onPick(it.id));
        box.appendChild(btn);
      }
    }

    function refreshAllControls() {
      renderChips('chips-viewport', [
        { id: '360',  label: '360px 窄屏' },
        { id: '640',  label: '640px 常规屏' },
        { id: 'auto', label: '自适应全宽' }
      ], state.viewportMode, (id) => {
        state.viewportMode = id;
        applyViewportMode();
        refreshAllControls();
      });

      renderChips('chips-palette', PALETTE_LIST, state.paletteId, (id) => {
        state.paletteId = id;
        mountStage(true);
        renderPortraits();
        refreshAllControls();
      });

      renderChips('chips-biome', BIOMES, state.biome, (id) => {
        state.biome = id;
        mountStage(true);
        refreshAllControls();
      });

      renderChips('chips-atmo', ATMOS, state.atmo, (id) => {
        state.atmo = id;
        mountStage(true);
        refreshAllControls();
      });

      renderChips('chips-scenario', SCENARIOS, state.scenarioId, (id) => {
        state.scenarioId = id;
        mountStage(true);
        refreshAllControls();
      });

      renderChips('chips-speed', [
        { id: '0.25', label: '0.25× 逐帧慢放' },
        { id: '0.5',  label: '0.5× 慢动作' },
        { id: '1',    label: '1.0× 正常' }
      ], String(state.speed), (id) => {
        state.speed = Number(id);
        K.prefs.playbackSpeed = state.speed;
        refreshAllControls();
      });
    }

    document.getElementById('btn-bench-a').addEventListener('click', () => {
      state.paletteId = 'octopath_cinematic';
      state.biome = 'forest';
      state.atmo = 'night';
      state.scenarioId = 't4_crit_right';
      mountStage(true);
      renderPortraits();
      refreshAllControls();
    });
    document.getElementById('btn-bench-b').addEventListener('click', () => {
      state.paletteId = 'octopath_dawn';
      state.biome = 'town';
      state.atmo = 'day';
      state.scenarioId = 't2_elem';
      mountStage(true);
      renderPortraits();
      refreshAllControls();
    });
    document.getElementById('btn-replay').addEventListener('click', () => {
      if (!state.ctrl) return;
      state.ctrl.pause();
      state.ctrl.simMs = 0;
      state.ctrl.hitStopMs = 0;
      state.ctrl.triggered.clear();
      state.ctrl.start();
    });
    els.btnPlayToggle.addEventListener('click', () => {
      if (!state.ctrl) return;
      if (state.ctrl.rafId) state.ctrl.pause();
      else state.ctrl.start();
    });

    document.querySelectorAll('[data-phase]').forEach((btn) => {
      btn.addEventListener('click', () => jumpToPhase(btn.getAttribute('data-phase')));
    });

    els.scrub.addEventListener('input', () => {
      if (!state.ctrl || !state.stageData) return;
      const durMs = C.getDurationMs(state.stageData);
      state.ctrl.pause();
      state.ctrl.simMs = Math.round((Number(els.scrub.value) / 1000) * durMs);
      state.ctrl.hitStopMs = 0;
      state.ctrl.drawFrame(true);
      updateTelemetry();
    });

    document.getElementById('btn-p-flip').addEventListener('click', (e) => {
      state.portraitFlip = !state.portraitFlip;
      e.currentTarget.classList.toggle('is-active', state.portraitFlip);
      renderPortraits();
    });
    document.getElementById('btn-p-flash').addEventListener('click', (e) => {
      state.portraitFlash = !state.portraitFlash;
      e.currentTarget.classList.toggle('is-active', state.portraitFlash);
      renderPortraits();
    });
    document.getElementById('btn-p-breath').addEventListener('click', (e) => {
      state.portraitBreath = !state.portraitBreath;
      e.currentTarget.classList.toggle('is-active', state.portraitBreath);
      renderPortraits();
    });

    window.addEventListener('resize', () => {
      applyViewportMode();
    });

    refreshAllControls();
    applyViewportMode();
    mountStage(true);
    renderPortraits();
  } catch (err) {
    const errType = (err && err.name) ? err.name : 'InitError';
    const errMsg = (err && err.message) ? err.message : String(err);
    reportErr(errType, errMsg, 0, 0);
    throw err;
  }
})();`;
}

function buildHtml(src00, src01) {
  const safe00 = escapeInlineScript(src00);
  const safe01 = escapeInlineScript(src01);
  const shimJs = escapeInlineScript(buildSandboxShimScript());
  const ctrlJs = escapeInlineScript(buildControllerScript());

  return `<!DOCTYPE html>
<!-- 由脚本单向派生，只读勿手改 | 生成器: scratch/build-m4-review.mjs | 源码: theater-workshop/00-shared-atomic-kernel.js + theater-workshop/01-combat-bundle.js -->
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
  <title>M4 · HD-2D × CQ 战斗剧场全彩动态交互审片台</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      overflow-x: hidden;
      background: #141122;
      color: #f5ecd9;
      font-family: "JetBrains Mono", "PingFang SC", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-size: 13px;
      line-height: 1.45;
    }
    .app-wrap {
      width: 100%;
      max-width: 820px;
      margin: 0 auto;
      padding: 10px 8px 28px;
    }
    .hdr {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 10px;
      background: #1e1930;
      border: 1px solid #3a3254;
      border-radius: 6px;
      margin-bottom: 10px;
    }
    .hdr-title {
      font-size: 14px;
      font-weight: 800;
      color: #ffd066;
      letter-spacing: 0.3px;
    }
    .hdr-sub {
      font-size: 11px;
      color: #a69ec0;
    }
    .stage-shell {
      display: flex;
      flex-direction: column;
      align-items: center;
      margin-bottom: 10px;
    }
    .stage-frame {
      width: 360px;
      max-width: 100%;
      background: #191529;
      border: 2px solid #493f6b;
      border-radius: 6px;
      overflow: hidden;
    }
    .combat-stage {
      position: relative;
      width: 100%;
      height: 152px;
      background: #141122;
      overflow: hidden;
    }
    .pixel-stage-canvas {
      display: block;
      width: 100%;
      height: 100%;
      image-rendering: pixelated;
      image-rendering: crisp-edges;
    }
    .pixel-stage-badge {
      display: none;
    }
    .telemetry {
      width: 100%;
      margin-top: 6px;
      padding: 6px 8px;
      background: #1b162b;
      border: 1px solid #352d4f;
      border-radius: 4px;
      font-size: 11px;
      color: #c5bddb;
      word-break: break-word;
    }
    .status-line {
      width: 100%;
      margin-top: 4px;
      font-size: 11px;
      color: #ffd066;
      text-align: center;
      word-break: break-word;
    }
    .status-line.is-error {
      color: #ffb4b4;
      background: #2f1422;
      border: 1px solid #a83c54;
      border-radius: 4px;
      padding: 6px 8px;
      text-align: left;
      white-space: pre-wrap;
    }
    .panel {
      background: #1e1930;
      border: 1px solid #383052;
      border-radius: 6px;
      padding: 8px 10px;
      margin-bottom: 10px;
    }
    .panel-title {
      font-size: 12px;
      font-weight: 700;
      color: #ffd066;
      margin: 0 0 8px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-bottom: 8px;
    }
    .row:last-child { margin-bottom: 0; }
    .row-lbl {
      font-size: 11px;
      color: #9e95ba;
      width: 100%;
      margin-bottom: 4px;
    }
    .chip {
      appearance: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 44px;
      min-height: 44px;
      max-width: 100%;
      border: 1px solid #493f6b;
      background: #26203d;
      color: #ede4d1;
      padding: 8px 12px;
      border-radius: 5px;
      font-size: 12px;
      font-family: inherit;
      cursor: pointer;
      touch-action: manipulation;
      -webkit-tap-highlight-color: transparent;
      white-space: nowrap;
    }
    .chip:active {
      background: #362e57;
      border-color: #9687c7;
    }
    .chip.is-active {
      background: #4e3b24;
      border-color: #ffd066;
      color: #fff3c4;
      font-weight: 700;
    }
    .chip.accent {
      background: #2f254a;
      border-color: #7f6bc2;
      color: #e6dcff;
    }
    .scrub-bar {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      margin-top: 4px;
    }
    .scrub-bar input[type="range"] {
      flex: 1;
      min-width: 0;
      min-height: 44px;
      accent-color: #ffd066;
    }
    .scrub-val {
      font-size: 11px;
      color: #c5bddb;
      min-width: 82px;
      text-align: right;
    }
    .portrait-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(74px, 1fr));
      gap: 6px;
    }
    .p-card {
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 6px 4px;
      background: #171326;
      border: 1px solid #352d4f;
      border-radius: 5px;
    }
    .p-canvas {
      width: 60px;
      height: 60px;
      image-rendering: pixelated;
      image-rendering: crisp-edges;
      border: 1px solid #493f6b;
      border-radius: 3px;
      margin-bottom: 4px;
    }
    .p-name {
      font-size: 11px;
      font-weight: 700;
      color: #f5ecd9;
      text-align: center;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 100%;
    }
    .p-tag {
      font-size: 10px;
      color: #9e95ba;
    }
  </style>
</head>
<body>
  <div class="app-wrap">
    <header class="hdr">
      <div>
        <div class="hdr-title">M4 · HD-2D × CQ 战斗剧场全彩动态审片台</div>
        <div class="hdr-sub">脚本单向派生只读单文件 · 直载 feat/combat-hd2d-fullcolor 真实 00 + 01 引擎</div>
      </div>
      <div class="row" style="margin:0;">
        <button type="button" class="chip accent" id="btn-bench-a">标杆A · 暗夜冷暖</button>
        <button type="button" class="chip accent" id="btn-bench-b">标杆B · 晨光清透</button>
      </div>
    </header>

    <section class="stage-shell">
      <div class="stage-frame" id="stage-frame">
        <div class="combat-stage" id="combat-stage"></div>
      </div>
      <div class="status-line" id="status-line">初始化中...</div>
      <div class="telemetry" id="telemetry-bar">-</div>
    </section>

    <section class="panel">
      <div class="panel-title">
        <span>播放控制 &amp; 关键帧直达</span>
        <div class="row" style="margin:0;">
          <button type="button" class="chip" id="btn-replay">↻ 重播</button>
          <button type="button" class="chip" id="btn-play-toggle">⏸ 暂停</button>
        </div>
      </div>
      <div class="row">
        <button type="button" class="chip accent" data-phase="windup">① 起手蓄力</button>
        <button type="button" class="chip accent" data-phase="smear">② 挥砍残影</button>
        <button type="button" class="chip accent" data-phase="hitstop">③ 命中顿帧</button>
        <button type="button" class="chip accent" data-phase="critpop">④ 暴击飘字峰值</button>
      </div>
      <div class="row" id="chips-speed"></div>
      <div class="scrub-bar">
        <input type="range" id="timeline-scrub" min="0" max="1000" value="0" />
        <span class="scrub-val" id="scrub-readout">0 / 0ms</span>
      </div>
    </section>

    <section class="panel">
      <div class="panel-title">4 阶 CQ 技能特效 / 暴击飘字 / 顿帧 / 电影遮幅与暗角聚光</div>
      <div class="row" id="chips-scenario"></div>
    </section>

    <section class="panel">
      <div class="panel-title">视口 · 调色盘 · 场景 × 时段</div>
      <div class="row-lbl">视口宽度（验收 360px 窄屏 ovX=false 与暴击飘字零碰边）</div>
      <div class="row" id="chips-viewport"></div>
      <div class="row-lbl">HD-2D 全彩调色盘</div>
      <div class="row" id="chips-palette"></div>
      <div class="row-lbl">生态场景 (BIOME_KEYS)</div>
      <div class="row" id="chips-biome"></div>
      <div class="row-lbl">时段光照 (ATMO_KEYS)</div>
      <div class="row" id="chips-atmo"></div>
    </section>

    <section class="panel">
      <div class="panel-title">
        <span>14 枚全彩 20×20 头像总览（drawPortrait20 实渲染 · 3× 像素放大）</span>
        <div class="row" style="margin:0;">
          <button type="button" class="chip" id="btn-p-flip">镜像翻转</button>
          <button type="button" class="chip" id="btn-p-flash">受击闪白</button>
          <button type="button" class="chip" id="btn-p-breath">呼吸偏移</button>
        </div>
      </div>
      <div class="portrait-grid" id="portrait-grid"></div>
    </section>
  </div>

  <!-- 1. 只读沙箱与错误显影前置层（拦截 content:// SecurityError + window.onerror/unhandledrejection） -->
  <script>
${shimJs}
  </script>

  <!-- 2. 真实引擎源码（只读单向拼接）：theater-workshop/00-shared-atomic-kernel.js -->
  <script>
${safe00}
  </script>

  <!-- 3. 真实引擎源码（只读单向拼接）：theater-workshop/01-combat-bundle.js -->
  <script>
${safe01}
  </script>

  <!-- 4. M4 交互审片控制器（兼容顶层词法 const MONO_KERNEL / COMBAT_MODULE） -->
  <script>
${ctrlJs}
  </script>
</body>
</html>
`;
}

function main() {
  const src00 = fs.readFileSync(SRC_00, 'utf8');
  const src01 = fs.readFileSync(SRC_01, 'utf8');
  const html = buildHtml(src00, src01);
  fs.writeFileSync(OUT_HTML, html, 'utf8');
  console.log(
    `[build-m4-review] generated ${path.relative(REPO_ROOT, OUT_HTML)} (${Buffer.byteLength(html, 'utf8')} bytes)`
  );
  console.log(
    `[build-m4-review] sources: 00=${Buffer.byteLength(src00, 'utf8')}B, 01=${Buffer.byteLength(src01, 'utf8')}B`
  );
}

main();
