#!/usr/bin/env node
/**
 * Offline Single-File HTML Sandbox Builder for MVU-Project-Masic
 *
 * Reuses tests/_helpers/mock-st-host.mjs (REPO_MODULES + pure-JS ST virtual host)
 * and packs all repository modules into a zero-external-link, pure-IIFE HTML page
 * suitable for offline mobile & desktop browser inspection.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPO_MODULES } from '../tests/_helpers/mock-st-host.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_REPO_ROOT = path.resolve(__dirname, '..');
const DEFAULT_MODULES = Object.freeze(['core', 'render', 'atlas', 'subapi']);

// Dependency-safe load order (GEMINI.md §2: tavern 4-pack, then 00 -> 02 -> 01 -> 03 -> 04 -> 05)
const PREFERRED_LOAD_ORDER = Object.freeze([
  'core',
  'render',
  'atlas',
  'subapi',
  '00',
  '02',
  '01',
  '03',
  '04',
  '05'
]);

/**
 * Escape inline <script> payload so HTML parsers never close the script block
 * or enter script-data-escaped state on `<!--`.
 */
export function escapeInlineScript(source) {
  return String(source ?? '')
    .replace(/<\/(script)/gi, '<\\/$1')
    .replace(/<!--/g, '<\\!--');
}

function getOrderedModuleIds(manifest = REPO_MODULES) {
  const keys = Object.keys(manifest);
  const rank = new Map(PREFERRED_LOAD_ORDER.map((id, idx) => [id, idx]));
  return keys.sort((a, b) => {
    const ra = rank.has(a) ? rank.get(a) : 999;
    const rb = rank.has(b) ? rank.get(b) : 999;
    if (ra !== rb) return ra - rb;
    return a.localeCompare(b);
  });
}

function buildInlineMockStHostIife(repoRoot) {
  const hostPath = path.join(repoRoot, 'tests', '_helpers', 'mock-st-host.mjs');
  const raw = fs.readFileSync(hostPath, 'utf8');

  // Slice off the Node.js VM Loader Layer so the browser bundle has zero node:* imports.
  const cutPatterns = [
    /^\/\/\s*={4,}\r?\n\/\/\s*Node\.js VM Loader Layer/m,
    /^(?:export\s+)?async\s+function\s+importNodeBuiltins\b/m,
    /^export\s+async\s+function\s+createNodeWindowHost\b/m
  ];
  let cutIdx = raw.length;
  for (const re of cutPatterns) {
    const m = re.exec(raw);
    if (m && m.index < cutIdx) cutIdx = m.index;
  }

  let pureJs = raw.slice(0, cutIdx);
  // Strip ESM export keywords while keeping all declarations intact.
  pureJs = pureJs
    .replace(/^export\s+(?=(?:const|let|var|function|async\s+function|class)\b)/gm, '')
    .replace(/^export\s*\{[^}]*\}\s*;?\s*$/gm, '');

  const wrapped = [
    '(function (globalObj) {',
    '  "use strict";',
    pureJs,
    '  globalObj.__MVU_SBX_HOST_LIB__ = Object.freeze({',
    '    TAVERN_EVENTS: TAVERN_EVENTS,',
    '    REPO_MODULES: REPO_MODULES,',
    '    createMemoryStorage: createMemoryStorage,',
    '    createMockStHost: createMockStHost',
    '  });',
    '})(window);'
  ].join('\n');

  return escapeInlineScript(wrapped);
}

function buildModuleFactoriesScript(repoRoot, orderedIds) {
  const entries = [];
  for (const id of orderedIds) {
    const meta = REPO_MODULES[id];
    const absPath = path.join(repoRoot, meta.bundlePath);
    const rawCode = fs.readFileSync(absPath, 'utf8');
    const mirrorLines = (meta.globals || []).map((sym) => {
      const symJson = JSON.stringify(sym);
      return `    try { if (typeof ${sym} !== "undefined" && __sbxHost[${symJson}] === undefined) { __sbxHost[${symJson}] = ${sym}; } } catch (_) {}`;
    });

    const factoryEntry = [
      `  ${JSON.stringify(id)}: function (__sbxHost) {`,
      rawCode,
      '',
      ...mirrorLines,
      '  }'
    ].join('\n');
    entries.push(factoryEntry);
  }

  const code = [
    '(function (globalObj) {',
    '  globalObj.__MVU_SBX_MODULE_ORDER__ = ' + JSON.stringify(orderedIds) + ';',
    '  globalObj.__MVU_SBX_MODULE_FACTORIES__ = {',
    entries.join(',\n'),
    '  };',
    '})(window);'
  ].join('\n');

  return escapeInlineScript(code);
}

function buildSandboxCss() {
  return [
    ':root {',
    '  --mvu-sbx-bg: #11151d;',
    '  --mvu-sbx-surface: #1a2130;',
    '  --mvu-sbx-surface-2: #232d40;',
    '  --mvu-sbx-border: #33415c;',
    '  --mvu-sbx-text: #eef3fb;',
    '  --mvu-sbx-muted: #9fb0cc;',
    '  --mvu-sbx-accent: #4ea1ff;',
    '  --mvu-sbx-accent-2: #2f7ae5;',
    '  --mvu-sbx-ok: #38c172;',
    '  --mvu-sbx-warn: #f5b942;',
    '  --mvu-sbx-err: #f25c54;',
    '  --mvu-sbx-radius: 10px;',
    '  --mvu-sbx-font: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;',
    '  --mvu-sbx-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;',
    '}',
    '.mvu-sbx-page {',
    '  margin: 0;',
    '  padding: 0;',
    '  background: var(--mvu-sbx-bg);',
    '  color: var(--mvu-sbx-text);',
    '  font-family: var(--mvu-sbx-font);',
    '  font-size: 14px;',
    '  line-height: 1.45;',
    '  -webkit-text-size-adjust: 100%;',
    '}',
    '.mvu-sbx-shell, .mvu-sbx-shell [class^="mvu-sbx-"], .mvu-sbx-shell [class*=" mvu-sbx-"] {',
    '  box-sizing: border-box;',
    '}',
    '.mvu-sbx-shell {',
    '  display: flex;',
    '  flex-direction: column;',
    '  min-height: 100vh;',
    '  min-height: 100dvh;',
    '  width: 100%;',
    '  max-width: 100%;',
    '  overflow-x: hidden;',
    '  padding-bottom: calc(76px + env(safe-area-inset-bottom, 0px));',
    '}',
    '.mvu-sbx-header {',
    '  position: sticky;',
    '  top: 0;',
    '  z-index: 20;',
    '  display: flex;',
    '  flex-wrap: wrap;',
    '  align-items: center;',
    '  justify-content: space-between;',
    '  gap: 8px;',
    '  padding: 10px 12px;',
    '  background: var(--mvu-sbx-surface);',
    '  border-bottom: 1px solid var(--mvu-sbx-border);',
    '}',
    '.mvu-sbx-title-group {',
    '  display: flex;',
    '  flex-direction: column;',
    '  gap: 2px;',
    '  min-width: 0;',
    '}',
    '.mvu-sbx-title {',
    '  margin: 0;',
    '  font-size: 15px;',
    '  font-weight: 700;',
    '  color: var(--mvu-sbx-text);',
    '}',
    '.mvu-sbx-subtitle {',
    '  margin: 0;',
    '  font-size: 12px;',
    '  color: var(--mvu-sbx-muted);',
    '}',
    '.mvu-sbx-header-actions {',
    '  display: flex;',
    '  flex-wrap: wrap;',
    '  gap: 8px;',
    '}',
    '.mvu-sbx-btn {',
    '  display: inline-flex;',
    '  align-items: center;',
    '  justify-content: center;',
    '  gap: 6px;',
    '  min-width: 44px;',
    '  min-height: 44px;',
    '  padding: 8px 12px;',
    '  border: 1px solid var(--mvu-sbx-border);',
    '  border-radius: var(--mvu-sbx-radius);',
    '  background: var(--mvu-sbx-surface-2);',
    '  color: var(--mvu-sbx-text);',
    '  font-family: var(--mvu-sbx-font);',
    '  font-size: 13px;',
    '  font-weight: 600;',
    '  cursor: pointer;',
    '  touch-action: manipulation;',
    '  user-select: none;',
    '}',
    '.mvu-sbx-btn:active {',
    '  transform: translateY(1px);',
    '  background: var(--mvu-sbx-border);',
    '}',
    '.mvu-sbx-btn-primary {',
    '  background: var(--mvu-sbx-accent-2);',
    '  border-color: var(--mvu-sbx-accent);',
    '  color: #ffffff;',
    '}',
    '.mvu-sbx-btn-active {',
    '  border-color: var(--mvu-sbx-accent);',
    '  box-shadow: 0 0 0 1px var(--mvu-sbx-accent);',
    '}',
    '.mvu-sbx-main {',
    '  display: flex;',
    '  flex-direction: column;',
    '  gap: 12px;',
    '  width: 100%;',
    '  max-width: 100%;',
    '  padding: 12px;',
    '}',
    '.mvu-sbx-card {',
    '  background: var(--mvu-sbx-surface);',
    '  border: 1px solid var(--mvu-sbx-border);',
    '  border-radius: var(--mvu-sbx-radius);',
    '  padding: 10px 12px;',
    '  min-width: 0;',
    '  max-width: 100%;',
    '}',
    '.mvu-sbx-card-head {',
    '  display: flex;',
    '  flex-wrap: wrap;',
    '  align-items: center;',
    '  justify-content: space-between;',
    '  gap: 8px;',
    '  margin-bottom: 8px;',
    '}',
    '.mvu-sbx-card-title {',
    '  margin: 0;',
    '  font-size: 13px;',
    '  font-weight: 700;',
    '  color: var(--mvu-sbx-muted);',
    '  text-transform: uppercase;',
    '  letter-spacing: 0.04em;',
    '}',
    '.mvu-sbx-module-grid {',
    '  display: grid;',
    '  grid-template-columns: repeat(auto-fill, minmax(145px, 1fr));',
    '  gap: 8px;',
    '}',
    '.mvu-sbx-mod-item {',
    '  display: flex;',
    '  align-items: center;',
    '  gap: 8px;',
    '  min-height: 44px;',
    '  padding: 6px 10px;',
    '  border: 1px solid var(--mvu-sbx-border);',
    '  border-radius: 8px;',
    '  background: var(--mvu-sbx-surface-2);',
    '  cursor: pointer;',
    '  user-select: none;',
    '}',
    '.mvu-sbx-mod-checkbox {',
    '  width: 20px;',
    '  height: 20px;',
    '  margin: 0;',
    '  flex: 0 0 auto;',
    '  accent-color: var(--mvu-sbx-accent);',
    '}',
    '.mvu-sbx-mod-meta {',
    '  display: flex;',
    '  flex-direction: column;',
    '  min-width: 0;',
    '}',
    '.mvu-sbx-mod-id {',
    '  font-size: 13px;',
    '  font-weight: 700;',
    '  color: var(--mvu-sbx-text);',
    '}',
    '.mvu-sbx-mod-layer {',
    '  font-size: 11px;',
    '  color: var(--mvu-sbx-muted);',
    '}',
    '.mvu-sbx-preset-row {',
    '  display: flex;',
    '  flex-wrap: wrap;',
    '  gap: 8px;',
    '}',
    '.mvu-sbx-stage-outer {',
    '  width: 100%;',
    '  max-width: 100%;',
    '  overflow-x: hidden;',
    '  display: flex;',
    '  justify-content: center;',
    '}',
    '.mvu-sbx-stage-frame {',
    '  width: 100%;',
    '  max-width: 100%;',
    '  background: #0d1118;',
    '  border: 1px solid var(--mvu-sbx-border);',
    '  border-radius: var(--mvu-sbx-radius);',
    '  padding: 10px;',
    '  min-height: 220px;',
    '  max-height: 62vh;',
    '  max-height: 62dvh;',
    '  overflow-y: auto;',
    '  overflow-x: hidden;',
    '  overscroll-behavior: contain;',
    '}',
    '.mvu-sbx-stage-frame.mvu-sbx-viewport-360 {',
    '  width: 360px;',
    '  max-width: 100%;',
    '  border-color: var(--mvu-sbx-accent);',
    '}',
    '.mvu-sbx-chat-list {',
    '  display: flex;',
    '  flex-direction: column;',
    '  gap: 10px;',
    '  width: 100%;',
    '  max-width: 100%;',
    '}',
    '.mvu-sbx-mes {',
    '  background: #171d29;',
    '  border: 1px solid #2b3548;',
    '  border-radius: 8px;',
    '  padding: 10px;',
    '  min-width: 0;',
    '  max-width: 100%;',
    '  overflow-wrap: anywhere;',
    '}',
    '.mvu-sbx-mes-user {',
    '  background: #1a2638;',
    '  border-color: #355075;',
    '}',
    '.mvu-sbx-mes-head {',
    '  display: flex;',
    '  justify-content: space-between;',
    '  gap: 8px;',
    '  margin-bottom: 6px;',
    '  font-size: 12px;',
    '  color: var(--mvu-sbx-muted);',
    '}',
    '.mvu-sbx-mes-body {',
    '  white-space: pre-wrap;',
    '  word-break: break-word;',
    '  font-size: 13px;',
    '  color: var(--mvu-sbx-text);',
    '}',
    '.mvu-sbx-slot-pre {',
    '  margin: 6px 0 0 0;',
    '  padding: 6px 8px;',
    '  border-radius: 6px;',
    '  background: #101520;',
    '  border: 1px dashed #33415c;',
    '  font-family: var(--mvu-sbx-mono);',
    '  font-size: 11px;',
    '  white-space: pre-wrap;',
    '  word-break: break-word;',
    '}',
    '.mvu-sbx-tabs {',
    '  display: flex;',
    '  flex-wrap: wrap;',
    '  gap: 6px;',
    '  margin-bottom: 8px;',
    '}',
    '.mvu-sbx-inspector-body {',
    '  max-height: 44vh;',
    '  max-height: 44dvh;',
    '  overflow-y: auto;',
    '  overflow-x: hidden;',
    '  overscroll-behavior: contain;',
    '  background: #0d1118;',
    '  border: 1px solid var(--mvu-sbx-border);',
    '  border-radius: 8px;',
    '  padding: 10px;',
    '  font-family: var(--mvu-sbx-mono);',
    '  font-size: 12px;',
    '  white-space: pre-wrap;',
    '  word-break: break-word;',
    '}',
    '.mvu-sbx-log-row {',
    '  padding: 4px 0;',
    '  border-bottom: 1px solid #1e2738;',
    '}',
    '.mvu-sbx-log-err {',
    '  color: var(--mvu-sbx-err);',
    '}',
    '.mvu-sbx-log-ok {',
    '  color: var(--mvu-sbx-ok);',
    '}',
    '.mvu-sbx-log-warn {',
    '  color: var(--mvu-sbx-warn);',
    '}',
    '.mvu-sbx-bottom-bar {',
    '  position: fixed;',
    '  left: 0;',
    '  right: 0;',
    '  bottom: 0;',
    '  z-index: 25;',
    '  display: flex;',
    '  align-items: center;',
    '  justify-content: space-between;',
    '  gap: 8px;',
    '  padding: 8px 12px calc(10px + env(safe-area-inset-bottom, 0px));',
    '  background: var(--mvu-sbx-surface);',
    '  border-top: 1px solid var(--mvu-sbx-border);',
    '}',
    '.mvu-sbx-status-pill {',
    '  font-size: 12px;',
    '  color: var(--mvu-sbx-muted);',
    '  min-width: 0;',
    '  overflow: hidden;',
    '  text-overflow: ellipsis;',
    '  white-space: nowrap;',
    '}',
    '.mvu-sbx-modal-backdrop {',
    '  position: fixed;',
    '  inset: 0;',
    '  z-index: 40;',
    '  background: rgba(8, 11, 17, 0.78);',
    '  display: none;',
    '  align-items: flex-end;',
    '  justify-content: center;',
    '  padding: 12px;',
    '}',
    '.mvu-sbx-modal-backdrop.mvu-sbx-open {',
    '  display: flex;',
    '}',
    '.mvu-sbx-modal-sheet {',
    '  width: 100%;',
    '  max-width: 560px;',
    '  max-height: 85vh;',
    '  max-height: 85dvh;',
    '  overflow-y: auto;',
    '  overscroll-behavior: contain;',
    '  background: var(--mvu-sbx-surface);',
    '  border: 1px solid var(--mvu-sbx-border);',
    '  border-radius: 12px;',
    '  padding: 12px;',
    '  padding-bottom: calc(14px + env(safe-area-inset-bottom, 0px));',
    '}'
  ].join('\n');
}

function buildSandboxShellScript(defaultModules) {
  const code = `(function (win, doc) {
  "use strict";

  var hostLib = win.__MVU_SBX_HOST_LIB__;
  var factories = win.__MVU_SBX_MODULE_FACTORIES__ || {};
  var orderedIds = win.__MVU_SBX_MODULE_ORDER__ || Object.keys(hostLib.REPO_MODULES);
  var REPO_MODULES = hostLib.REPO_MODULES;
  var TAVERN_EVENTS = hostLib.TAVERN_EVENTS;
  var createMockStHost = hostLib.createMockStHost;

  var DEFAULT_ENABLED = ${JSON.stringify(defaultModules)};
  var selectedSet = new Set(DEFAULT_ENABLED);
  var loadedIds = [];
  var activeHost = null;
  var activeTab = 'stat';
  var viewportMode = '360';
  var chatSeq = 1;
  var eventLog = [];
  var errorLog = [];
  var MAX_LOGS = 200;

  var initialBodyNodes = new Set();
  var initialHeadNodes = new Set();

  var els = {
    root: null,
    subtitle: null,
    moduleGrid: null,
    stageFrame: null,
    chatEl: null,
    inspectorBody: null,
    statusPill: null,
    btnVp360: null,
    btnVpFull: null,
    tabButtons: {},
    modalBackdrop: null,
    modalBody: null
  };

  function nowTag() {
    var d = new Date();
    var p = function (n) { return String(n).padStart(2, '0'); };
    return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }

  function pushEvent(kind, detail) {
    eventLog.unshift({ ts: nowTag(), kind: String(kind), detail: String(detail || '') });
    if (eventLog.length > MAX_LOGS) eventLog.length = MAX_LOGS;
    if (activeTab === 'events') renderInspector();
  }

  function pushError(source, err) {
    var msg = err && err.stack ? String(err.stack) : String(err && err.message ? err.message : err);
    errorLog.unshift({ ts: nowTag(), source: String(source), message: msg });
    if (errorLog.length > MAX_LOGS) errorLog.length = MAX_LOGS;
    updateTabLabels();
    if (activeTab === 'errors') renderInspector();
  }

  function setStatus(text) {
    if (els.statusPill) els.statusPill.textContent = String(text || '');
  }

  function safeStringify(val) {
    try {
      return JSON.stringify(val, null, 2);
    } catch (e) {
      return '[Unserializable: ' + String(e && e.message ? e.message : e) + ']';
    }
  }

  function el(tag, className, text) {
    var node = doc.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function buildInitialLayout() {
    var shell = el('div', 'mvu-sbx-shell');
    els.root = shell;

    // Header
    var header = el('header', 'mvu-sbx-header');
    var titleGroup = el('div', 'mvu-sbx-title-group');
    var title = el('h1', 'mvu-sbx-title', 'MVU Offline Sandbox');
    var subtitle = el('p', 'mvu-sbx-subtitle', 'Pure IIFE / Zero-Network / Mock ST Host');
    els.subtitle = subtitle;
    titleGroup.appendChild(title);
    titleGroup.appendChild(subtitle);

    var headerActions = el('div', 'mvu-sbx-header-actions');
    var btnVp360 = el('button', 'mvu-sbx-btn mvu-sbx-btn-active', '360px 窄屏');
    btnVp360.type = 'button';
    btnVp360.addEventListener('click', function () { setViewportMode('360'); });
    els.btnVp360 = btnVp360;

    var btnVpFull = el('button', 'mvu-sbx-btn', '100% 宽屏');
    btnVpFull.type = 'button';
    btnVpFull.addEventListener('click', function () { setViewportMode('full'); });
    els.btnVpFull = btnVpFull;

    var btnModSheet = el('button', 'mvu-sbx-btn', '模块开关');
    btnModSheet.type = 'button';
    btnModSheet.addEventListener('click', function () { openModuleModal(); });

    headerActions.appendChild(btnVp360);
    headerActions.appendChild(btnVpFull);
    headerActions.appendChild(btnModSheet);
    header.appendChild(titleGroup);
    header.appendChild(headerActions);
    shell.appendChild(header);

    // Main content
    var main = el('main', 'mvu-sbx-main');

    // Preset card
    var presetCard = el('section', 'mvu-sbx-card');
    var presetHead = el('div', 'mvu-sbx-card-head');
    presetHead.appendChild(el('h2', 'mvu-sbx-card-title', '预设剧本与离线假副 API'));
    presetCard.appendChild(presetHead);

    var presetRow = el('div', 'mvu-sbx-preset-row');
    var btnS1 = el('button', 'mvu-sbx-btn mvu-sbx-btn-primary', '① 正常回合 + 假副API');
    btnS1.type = 'button';
    btnS1.addEventListener('click', function () { runScenarioNormalTurn(); });

    var btnS2 = el('button', 'mvu-sbx-btn', '② Swipe / 删楼回溯');
    btnS2.type = 'button';
    btnS2.addEventListener('click', function () { runScenarioSwipeAndDelete(); });

    var btnS3 = el('button', 'mvu-sbx-btn', '③ 切聊天 CHAT_CHANGED');
    btnS3.type = 'button';
    btnS3.addEventListener('click', function () { runScenarioSwitchChat(); });

    var btnReset = el('button', 'mvu-sbx-btn', '重载沙盒');
    btnReset.type = 'button';
    btnReset.addEventListener('click', function () { reloadSandbox(); });

    presetRow.appendChild(btnS1);
    presetRow.appendChild(btnS2);
    presetRow.appendChild(btnS3);
    presetRow.appendChild(btnReset);
    presetCard.appendChild(presetRow);
    main.appendChild(presetCard);

    // Stage card (#chat container)
    var stageCard = el('section', 'mvu-sbx-card');
    var stageHead = el('div', 'mvu-sbx-card-head');
    stageHead.appendChild(el('h2', 'mvu-sbx-card-title', '模拟酒馆舞台 (#chat)'));
    stageCard.appendChild(stageHead);

    var stageOuter = el('div', 'mvu-sbx-stage-outer');
    var stageFrame = el('div', 'mvu-sbx-stage-frame mvu-sbx-viewport-360');
    els.stageFrame = stageFrame;

    var chatEl = el('div', 'mvu-sbx-chat-list');
    chatEl.id = 'chat';
    els.chatEl = chatEl;
    stageFrame.appendChild(chatEl);
    stageOuter.appendChild(stageFrame);
    stageCard.appendChild(stageOuter);
    main.appendChild(stageCard);

    // Inspector card
    var inspCard = el('section', 'mvu-sbx-card');
    var inspHead = el('div', 'mvu-sbx-card-head');
    inspHead.appendChild(el('h2', 'mvu-sbx-card-title', '内置状态 / 事件 / 报错查看区'));
    var btnRefreshInsp = el('button', 'mvu-sbx-btn', '刷新视图');
    btnRefreshInsp.type = 'button';
    btnRefreshInsp.addEventListener('click', function () { renderInspector(); });
    inspHead.appendChild(btnRefreshInsp);
    inspCard.appendChild(inspHead);

    var tabs = el('div', 'mvu-sbx-tabs');
    var tabDefs = [
      { id: 'stat', label: '状态 Stat' },
      { id: 'events', label: '事件 Events' },
      { id: 'errors', label: '报错 Errors (0)' },
      { id: 'modules', label: '模块 Modules' }
    ];
    for (var i = 0; i < tabDefs.length; i++) {
      (function (td) {
        var tb = el('button', 'mvu-sbx-btn' + (td.id === activeTab ? ' mvu-sbx-btn-active' : ''), td.label);
        tb.type = 'button';
        tb.addEventListener('click', function () {
          activeTab = td.id;
          updateTabLabels();
          renderInspector();
        });
        els.tabButtons[td.id] = tb;
        tabs.appendChild(tb);
      })(tabDefs[i]);
    }
    inspCard.appendChild(tabs);

    var inspBody = el('div', 'mvu-sbx-inspector-body');
    els.inspectorBody = inspBody;
    inspCard.appendChild(inspBody);
    main.appendChild(inspCard);
    shell.appendChild(main);

    // Bottom safe-area bar
    var bottomBar = el('footer', 'mvu-sbx-bottom-bar');
    var statusPill = el('div', 'mvu-sbx-status-pill', '就绪');
    els.statusPill = statusPill;
    var btnQuickMods = el('button', 'mvu-sbx-btn', '模块 (' + selectedSet.size + ')');
    btnQuickMods.type = 'button';
    btnQuickMods.addEventListener('click', function () { openModuleModal(); });
    els.btnQuickMods = btnQuickMods;
    bottomBar.appendChild(statusPill);
    bottomBar.appendChild(btnQuickMods);
    shell.appendChild(bottomBar);

    // Module switch bottom-sheet modal
    var backdrop = el('div', 'mvu-sbx-modal-backdrop');
    backdrop.addEventListener('click', function (ev) {
      if (ev.target === backdrop) closeModuleModal();
    });
    var sheet = el('div', 'mvu-sbx-modal-sheet');
    var sheetHead = el('div', 'mvu-sbx-card-head');
    sheetHead.appendChild(el('h2', 'mvu-sbx-card-title', '模块开关面板 (REPO_MODULES)'));
    var btnCloseSheet = el('button', 'mvu-sbx-btn', '关闭');
    btnCloseSheet.type = 'button';
    btnCloseSheet.addEventListener('click', function () { closeModuleModal(); });
    sheetHead.appendChild(btnCloseSheet);
    sheet.appendChild(sheetHead);

    var modGrid = el('div', 'mvu-sbx-module-grid');
    els.moduleGrid = modGrid;
    sheet.appendChild(modGrid);

    var sheetFoot = el('div', 'mvu-sbx-preset-row');
    sheetFoot.style.marginTop = '12px';
    var btnApplyMods = el('button', 'mvu-sbx-btn mvu-sbx-btn-primary', '应用并一键重载');
    btnApplyMods.type = 'button';
    btnApplyMods.addEventListener('click', function () {
      closeModuleModal();
      reloadSandbox();
    });
    var btnSelectTavern = el('button', 'mvu-sbx-btn', '仅酒馆4件套');
    btnSelectTavern.type = 'button';
    btnSelectTavern.addEventListener('click', function () {
      selectedSet = new Set(DEFAULT_ENABLED);
      renderModuleCheckboxes();
    });
    var btnSelectAll = el('button', 'mvu-sbx-btn', '全选');
    btnSelectAll.type = 'button';
    btnSelectAll.addEventListener('click', function () {
      selectedSet = new Set(orderedIds);
      renderModuleCheckboxes();
    });
    sheetFoot.appendChild(btnApplyMods);
    sheetFoot.appendChild(btnSelectTavern);
    sheetFoot.appendChild(btnSelectAll);
    sheet.appendChild(sheetFoot);

    backdrop.appendChild(sheet);
    els.modalBackdrop = backdrop;
    shell.appendChild(backdrop);

    doc.body.appendChild(shell);
    renderModuleCheckboxes();

    // Snapshot initial DOM children so module reload can clean up injected overlays/styles cleanly
    for (var b = 0; b < doc.body.children.length; b++) initialBodyNodes.add(doc.body.children[b]);
    for (var h = 0; h < doc.head.children.length; h++) initialHeadNodes.add(doc.head.children[h]);
  }

  function openModuleModal() {
    renderModuleCheckboxes();
    if (els.modalBackdrop) els.modalBackdrop.classList.add('mvu-sbx-open');
  }

  function closeModuleModal() {
    if (els.modalBackdrop) els.modalBackdrop.classList.remove('mvu-sbx-open');
  }

  function renderModuleCheckboxes() {
    if (!els.moduleGrid) return;
    els.moduleGrid.replaceChildren();
    for (var i = 0; i < orderedIds.length; i++) {
      (function (id) {
        var meta = REPO_MODULES[id];
        if (!meta) return;
        var label = el('label', 'mvu-sbx-mod-item');
        var cb = doc.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'mvu-sbx-mod-checkbox';
        cb.checked = selectedSet.has(id);
        cb.addEventListener('change', function () {
          if (cb.checked) selectedSet.add(id);
          else selectedSet.delete(id);
          if (els.btnQuickMods) els.btnQuickMods.textContent = '模块 (' + selectedSet.size + ')';
        });

        var metaBox = el('span', 'mvu-sbx-mod-meta');
        metaBox.appendChild(el('span', 'mvu-sbx-mod-id', id));
        metaBox.appendChild(el('span', 'mvu-sbx-mod-layer', meta.layer + ' · ' + meta.globals.length + 'g'));

        label.appendChild(cb);
        label.appendChild(metaBox);
        els.moduleGrid.appendChild(label);
      })(orderedIds[i]);
    }
    if (els.btnQuickMods) els.btnQuickMods.textContent = '模块 (' + selectedSet.size + ')';
  }

  function setViewportMode(mode) {
    viewportMode = mode === 'full' ? 'full' : '360';
    if (els.stageFrame) {
      els.stageFrame.classList.toggle('mvu-sbx-viewport-360', viewportMode === '360');
    }
    if (els.btnVp360) els.btnVp360.classList.toggle('mvu-sbx-btn-active', viewportMode === '360');
    if (els.btnVpFull) els.btnVpFull.classList.toggle('mvu-sbx-btn-active', viewportMode === 'full');
    pushEvent('viewport', 'switched to ' + (viewportMode === '360' ? '360px' : '100%'));
  }

  function updateTabLabels() {
    var ids = Object.keys(els.tabButtons);
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i];
      var btn = els.tabButtons[id];
      if (!btn) continue;
      btn.classList.toggle('mvu-sbx-btn-active', id === activeTab);
      if (id === 'errors') btn.textContent = '报错 Errors (' + errorLog.length + ')';
    }
  }

  function cleanupLoadedModules() {
    for (var i = loadedIds.length - 1; i >= 0; i--) {
      var id = loadedIds[i];
      var meta = REPO_MODULES[id];
      if (!meta) continue;
      if (meta.cleanupKey && typeof win[meta.cleanupKey] === 'function') {
        try {
          if (id === 'core') win[meta.cleanupKey](true);
          else win[meta.cleanupKey]();
        } catch (err) {
          pushError('cleanup:' + id, err);
        }
      }
    }
    if (win.MVU_ASSET_BRIDGE && typeof win.MVU_ASSET_BRIDGE.destroy === 'function') {
      try { win.MVU_ASSET_BRIDGE.destroy(); } catch (err) { pushError('cleanup:assetBridge', err); }
    }
    if (activeHost && typeof activeHost.dispose === 'function') {
      try { activeHost.dispose(); } catch (err) { pushError('dispose:host', err); }
    }
    for (var j = loadedIds.length - 1; j >= 0; j--) {
      var m = REPO_MODULES[loadedIds[j]];
      if (!m) continue;
      for (var g = 0; g < m.globals.length; g++) {
        try { delete win[m.globals[g]]; } catch (_) { win[m.globals[g]] = undefined; }
      }
      if (m.cleanupKey) {
        try { delete win[m.cleanupKey]; } catch (_) { win[m.cleanupKey] = undefined; }
      }
      if (m.ownerKey) {
        try { delete win[m.ownerKey]; } catch (_) { win[m.ownerKey] = undefined; }
      }
    }
    loadedIds = [];

    // Remove DOM nodes injected by unloaded modules outside our sandbox shell
    var bodyChildren = Array.prototype.slice.call(doc.body.children);
    for (var b = 0; b < bodyChildren.length; b++) {
      if (!initialBodyNodes.has(bodyChildren[b])) {
        bodyChildren[b].remove();
      }
    }
    var headChildren = Array.prototype.slice.call(doc.head.children);
    for (var h = 0; h < headChildren.length; h++) {
      if (!initialHeadNodes.has(headChildren[h])) {
        headChildren[h].remove();
      }
    }
    if (els.chatEl) els.chatEl.replaceChildren();
  }

  function bindHostToWindow(host) {
    win.SillyTavern = host.SillyTavern;
    win.tavern_events = host.tavernEvents;
    win.eventOn = host.eventOn;
    win.eventEmit = host.eventEmit;
    win.eventRemoveListener = host.eventRemoveListener;
    win.getChatMessages = host.getChatMessages;
    win.setChatMessages = host.setChatMessages;
    win.getVariables = host.getVariables;
    win.replaceVariables = host.replaceVariables;
    win.updateVariablesWith = host.updateVariablesWith;
    win.getCharWorldbookNames = host.getCharWorldbookNames;
    win.getChatWorldbookName = host.getChatWorldbookName;
    win.getGlobalWorldbookNames = host.getGlobalWorldbookNames;
    win.getWorldbook = host.getWorldbook;
    win.replaceWorldbook = host.replaceWorldbook;
    win.createWorldbook = host.createWorldbook;
    win.getTavernRegexes = host.getTavernRegexes;
    win.generateRaw = host.generateRaw;
    win.toastr = {
      info: function (m) { pushEvent('toastr:info', m); },
      success: function (m) { pushEvent('toastr:success', m); },
      warning: function (m) { pushEvent('toastr:warn', m); },
      error: function (m) { pushEvent('toastr:error', m); }
    };
  }

  var SANDBOX_WORLDBOOK_NAME = 'MVU_Sandbox_Worldbook';
  var SANDBOX_INIT_VAR_JSON = '{"环境":{"时间":"第1日 08:00","地点":"灰岩哨站·广场","当前目标":"守卫灰岩哨站北门","地点简记":"边境石墙哨站，晨雾未散"},"主角":{"姓名":"冒险者","职业与等级":"1级 冒险者(PB+2)","熟练加值":2,"生命值":24,"最大生命值":24,"精力或法力":10,"最大精力或法力":10,"护甲等级AC":14,"异常DC":12,"金钱":50,"经验值":0,"当前武器":"铁剑(1d8斩击|力)","当前防具":"皮甲(基础AC12+敏调)"},"属性":{"力量STR":14,"敏捷DEX":12,"体质CON":14,"智力INT":10,"感知WIS":10,"魅力CHA":10},"状态Buff":{},"战斗":{},"技能":{},"道具":{"铁剑":1,"治疗药水":1},"任务":{"守卫北门":"进行中(0/1)"},"角色":{}}';
  var storageFallbackInstalled = false;

  function ensureSafeLocalStorage() {
    var usable = false;
    try {
      var probeKey = '__mvu_sbx_ls_probe__';
      win.localStorage.setItem(probeKey, '1');
      usable = win.localStorage.getItem(probeKey) === '1';
      win.localStorage.removeItem(probeKey);
    } catch (_) {
      usable = false;
    }
    if (usable) return;
    var memStore = hostLib.createMemoryStorage();
    try {
      Object.defineProperty(win, 'localStorage', {
        configurable: true,
        enumerable: true,
        get: function () { return memStore; }
      });
    } catch (_) {
      try { win.localStorage = memStore; } catch (__) {}
    }
    if (!storageFallbackInstalled) {
      storageFallbackInstalled = true;
      pushEvent('storage', 'localStorage unavailable (e.g. content://), mounted createMemoryStorage fallback');
    }
  }

  function buildSandboxWorldbooks() {
    var books = {};
    books[SANDBOX_WORLDBOOK_NAME] = [
      {
        uid: 1,
        name: '[InitVar]',
        enabled: false,
        content: SANDBOX_INIT_VAR_JSON,
        strategy: {
          type: 'selective',
          keys: ['[InitVar]'],
          keys_secondary: { logic: 'and_any', keys: [] },
          scan_depth: 'same_as_global'
        }
      }
    ];
    return books;
  }

  function waitForFloorSettled(floorId, predicate, timeoutMs) {
    return new Promise(function (resolve) {
      var deadline = Date.now() + (timeoutMs || 2500);
      function tick() {
        if (!activeHost) { resolve(false); return; }
        Promise.resolve(activeHost.getVariables({ type: 'message', message_id: floorId }))
          .then(function (v) {
            if (v && v.stat_data && (!predicate || predicate(v))) {
              resolve(true);
              return;
            }
            if (Date.now() >= deadline) { resolve(false); return; }
            setTimeout(tick, 30);
          })
          .catch(function () {
            if (Date.now() >= deadline) { resolve(false); return; }
            setTimeout(tick, 30);
          });
      }
      tick();
    });
  }

  function configureOfflineSubApiStorage() {
    ensureSafeLocalStorage();
    var cfg = {
      configVer: 810,
      enabled: true,
      paused: false,
      channelMode: 'tavern_profile',
      apiSource: 'openai',
      apiUrl: '',
      apiKey: '',
      model: 'offline-mock-subapi',
      temperature: 0,
      maxTokens: 512,
      timeoutSec: 15,
      autoLoadWbDsl: false,
      includeGlobalWb: false,
      useFallbackDsl: true,
      enableAnomalyPatch: false,
      lookbackTurns: 0,
      enablePrefill: false,
      dryRunConfirm: false,
      silentOnNonMvu: false,
      showFloatingBall: false
    };
    try {
      win.localStorage.setItem('MVU_SUBAPI_V1_CONFIG', JSON.stringify(cfg));
    } catch (_) {}
  }

  function buildOfflineGenerateRawHandler() {
    return async function (genOpts) {
      var promptLen = Array.isArray(genOpts && genOpts.ordered_prompts)
        ? genOpts.ordered_prompts.length
        : (genOpts && genOpts.prompt ? String(genOpts.prompt).length : 0);
      pushEvent('generateRaw', 'offline fake sub-API hit (payload=' + promptLen + ')');
      return [
        '<UpdateVariable>',
        '_.dmg(6);',
        "_.add('主角.经验值', 45);",
        "_.add('道具.治疗药水', 1);",
        "_.set('环境.地点', '灰岩哨站·北门');",
        "_.lore('艾琳', '在灰岩哨站北门击退哥布林斥候');",
        '</UpdateVariable>'
      ].join('\\n');
    };
  }

  function syncChatDomFromHost() {
    if (!els.chatEl || !activeHost) return;
    els.chatEl.replaceChildren();
    var chat = activeHost.chat || [];
    for (var i = 0; i < chat.length; i++) {
      var msg = chat[i];
      if (!msg) continue;
      var mes = el('div', 'mes mvu-sbx-mes' + (msg.is_user ? ' mvu-sbx-mes-user' : ''));
      mes.setAttribute('mesid', String(i));
      mes.setAttribute('is_user', msg.is_user ? 'true' : 'false');

      var head = el('div', 'mvu-sbx-mes-head');
      head.appendChild(el('span', '', (msg.is_user ? 'User' : (msg.name || 'Assistant')) + ' #' + i));
      var swInfo = Array.isArray(msg.swipes) ? ('swipe ' + ((msg.swipe_id || 0) + 1) + '/' + msg.swipes.length) : '';
      head.appendChild(el('span', '', swInfo));
      mes.appendChild(head);

      var mesText = el('div', 'mes_text mvu-sbx-mes-body');
      var rawText = String(msg.message !== undefined ? msg.message : (msg.mes || ''));

      // Render narrative body + structured MVU slot <pre> tags using pure DOM & textContent
      var fightMatch = rawText.match(/<fight[^>]*>([\\s\\S]*?)<\\/fight\\s*>/i);
      var charMatch = rawText.match(/<character[^>]*>([\\s\\S]*?)<\\/character\\s*>/i);
      var plainNarrative = rawText
        .replace(/<UpdateVariable[^>]*>[\\s\\S]*?<\\/UpdateVariable\\s*>/gi, '')
        .replace(/<fight[^>]*>[\\s\\S]*?<\\/fight\\s*>/gi, '')
        .replace(/<character[^>]*>[\\s\\S]*?<\\/character\\s*>/gi, '')
        .trim();

      if (plainNarrative) {
        mesText.appendChild(el('div', '', plainNarrative));
      }
      if (!msg.is_user && i > 0) {
        var hudSlot = el('pre', 'mvu-slot mvu-tag-hud mvu-sbx-slot-pre', 'HUD_SLOT #' + i);
        mesText.appendChild(hudSlot);
      }
      if (fightMatch) {
        var fightSlot = el('pre', 'mvu-slot mvu-tag-fight mvu-sbx-slot-pre', fightMatch[1].trim());
        mesText.appendChild(fightSlot);
      }
      if (charMatch) {
        var charSlot = el('pre', 'mvu-slot mvu-tag-character mvu-sbx-slot-pre', charMatch[1].trim());
        mesText.appendChild(charSlot);
      }

      mes.appendChild(mesText);
      els.chatEl.appendChild(mes);
    }
  }

  function refreshRenderIfLoaded() {
    if (win.__MVU_RENDER__ && typeof win.__MVU_RENDER__.refresh === 'function') {
      try { win.__MVU_RENDER__.refresh(); } catch (err) { pushError('render.refresh', err); }
    }
  }

  function reloadSandbox() {
    cleanupLoadedModules();
    ensureSafeLocalStorage();
    configureOfflineSubApiStorage();

    activeHost = createMockStHost({
      document: doc,
      chatId: 'mock-st-chat-' + chatSeq,
      name1: '冒险者',
      name2: '旁白GM',
      worldbooks: buildSandboxWorldbooks(),
      charWorldbookNames: { primary: SANDBOX_WORLDBOOK_NAME, additional: [] },
      onGenerateRaw: buildOfflineGenerateRawHandler(),
      onEventEmit: function (evName, arg0) {
        pushEvent('ST:' + evName, arg0 !== undefined ? String(arg0) : '');
      },
      onSetChatMessages: function (updates) {
        var count = Array.isArray(updates) ? updates.length : 0;
        pushEvent('setChatMessages', 'updated ' + count + ' floor(s)');
      }
    });
    bindHostToWindow(activeHost);

    var toLoad = [];
    for (var i = 0; i < orderedIds.length; i++) {
      if (selectedSet.has(orderedIds[i])) toLoad.push(orderedIds[i]);
    }

    for (var k = 0; k < toLoad.length; k++) {
      var id = toLoad[k];
      var fn = factories[id];
      if (typeof fn !== 'function') {
        pushError('loader:' + id, new Error('Missing factory for module ' + id));
        continue;
      }
      try {
        fn(win);
        loadedIds.push(id);
      } catch (err) {
        pushError('load:' + id, err);
      }
    }

    pushEvent('sandbox', 'loaded [' + loadedIds.join(', ') + ']');
    setStatus('已载入 ' + loadedIds.length + ' 模块 · ' + activeHost.chatId);
    if (els.subtitle) {
      els.subtitle.textContent = '已启用: ' + (loadedIds.join(', ') || '无') + ' | Chat: ' + activeHost.chatId;
    }
    renderInspector();
  }

  async function runScenarioNormalTurn() {
    if (!activeHost) reloadSandbox();
    try {
      setStatus('运行剧本 ①...');
      // Ensure scenario 1 always starts from a clean empty session so InitVar=#0, User=#1, AI=#2
      if (activeHost.chat.length > 0) {
        chatSeq += 1;
        var cleanChatId = 'mock-st-chat-' + chatSeq;
        await activeHost.switchChat({
          chatId: cleanChatId,
          chat: [],
          chatMetadata: { variables: {} },
          emit: true
        });
        if (els.chatEl) els.chatEl.replaceChildren();
        if (els.subtitle) {
          els.subtitle.textContent = '已启用: ' + (loadedIds.join(', ') || '无') + ' | Chat: ' + activeHost.chatId;
        }
      }

      var initMsg = [
        '【灰岩哨站】晨雾渐散，冒险者整备行囊踏入边境哨站。',
        '[InitVar]',
        SANDBOX_INIT_VAR_JSON,
        '[/InitVar]'
      ].join('\\n');

      var f0 = await activeHost.pushMessage({ is_user: false, name: '旁白GM', message: initMsg }, { emit: false });
      await activeHost.eventEmit(TAVERN_EVENTS.MESSAGE_RECEIVED, f0);
      if (win.__MVU_CORE__) {
        await waitForFloorSettled(f0, null, 2000);
      }

      await activeHost.pushMessage({ is_user: true, name: '冒险者', message: '我拔出铁剑迎击北门的哥布林斥候，并救下同伴艾琳。' }, { emit: true });

      var aiTurn = [
        '剑锋斩断斥候的短矛，你虽被流矢擦伤手臂，却成功夺下补给袋并稳住北门防线。',
        '<fight>',
        '类型: 战斗 | 回合: R01 | 先攻: 我方先攻(d20(16)+2=18)',
        '我方动作: 铁剑横斩[斩击] | 检定: d20(15)+4=19 vs AC13 | 结果: 命中 | 伤害: 12斩击',
        '敌方反击: 哥布林斥候·流矢[射击] | 检定: d20(14)+2=16 vs AC14 | 结果: 命中 | 伤害: 6穿刺',
        '我方状态: 冒险者 HP 18/24 | 艾琳 HP 22/22',
        '敌方状态: 哥布林斥候 HP 0/12 (倒地)',
        '基线: 冒险者 1d8+2；艾琳 1d6+2；哥布林斥候 1d6+1',
        '结算: 经验+45 | 掉落: 治疗药水+1',
        '</fight>',
        '<character>',
        '目标: 艾琳 [友方]',
        '职业: 斥候游侠',
        '面板: MaxHP:22 | AC:14 | DC:12',
        '触发词: 灰岩哨站, 斥候, 银灰短发',
        '外观气质: 银灰短发利落束起，身披沾满灰岩尘土的暗绿披风，目光警觉冷静',
        '性格底色: ISTJ 务实谨慎，重视防线与同伴安危',
        '语言风格: 简短干练，习惯先报敌情再给方案',
        '典型台词: 北门高地我来盯紧，你专心突破正面。',
        '人物背景: 出身边境猎户，在灰岩哨站服役三年的资深斥候。',
        '专长人脉: 熟悉周边林道与哨站补给官，擅长追踪与短弓伏击。',
        '</character>'
      ].join('\\n');

      var f2 = await activeHost.pushMessage({ is_user: false, name: '旁白GM', message: aiTurn }, { emit: true });

      if (win.__MVU_SUBAPI__ && typeof win.__MVU_SUBAPI__.compileFloor === 'function') {
        var compRes = await win.__MVU_SUBAPI__.compileFloor(f2, { forceOverwrite: false, silentPill: true });
        if (compRes && compRes.ok === false && compRes.reason) {
          pushEvent('subapi:compileFloor', 'returned ok=false (' + compRes.reason + ')');
        }
      } else {
        var fakeReply = await activeHost.generateRaw({ prompt: aiTurn });
        await activeHost.setChatMessages([{ message_id: f2, message: aiTurn + '\\n' + fakeReply }]);
        await activeHost.eventEmit(TAVERN_EVENTS.MESSAGE_EDITED, f2);
      }

      if (win.__MVU_CORE__) {
        await waitForFloorSettled(f2, function (v) {
          return Boolean(v && v.stat_data && v.__mvu_turn_delta);
        }, 2500);
      }

      syncChatDomFromHost();
      await activeHost.eventEmit(TAVERN_EVENTS.CHARACTER_MESSAGE_RENDERED, f2);
      refreshRenderIfLoaded();

      setStatus('剧本 ① 完成 · 楼层 ' + activeHost.chat.length + ' · generateRaw=' + activeHost.generateRawCalls.length);
      renderInspector();
    } catch (err) {
      pushError('scenario:normalTurn', err);
      setStatus('剧本 ① 异常（见报错区）');
    }
  }

  async function runScenarioSwipeAndDelete() {
    if (!activeHost) reloadSandbox();
    try {
      setStatus('运行剧本 ②...');
      if (activeHost.chat.length < 3) {
        await runScenarioNormalTurn();
      }
      var targetFloor = activeHost.chat.length - 1;
      var altSwipe = [
        '（Swipe 分支）你侧身避开流矢，毫发无伤地迫退哥布林斥候并缴获两瓶药水。',
        '<UpdateVariable>',
        "_.add('主角.经验值', 60);",
        "_.add('道具.治疗药水', 2);",
        "_.set('环境.地点', '灰岩哨站·瞭望塔');",
        '</UpdateVariable>'
      ].join('\\n');

      await activeHost.swipeMessage(targetFloor, altSwipe, { emit: true });
      syncChatDomFromHost();
      await activeHost.eventEmit(TAVERN_EVENTS.CHARACTER_MESSAGE_RENDERED, targetFloor);
      refreshRenderIfLoaded();
      pushEvent('scenario:swipe', 'floor #' + targetFloor + ' swiped to branch 2');

      var tempFloor = await activeHost.pushMessage({
        is_user: false,
        name: '旁白GM',
        message: '（临时幽灵楼层）即将被删楼回溯。<UpdateVariable>_.dmg(12);</UpdateVariable>'
      }, { emit: true });
      await activeHost.deleteMessage(tempFloor, { emit: true });

      syncChatDomFromHost();
      refreshRenderIfLoaded();
      pushEvent('scenario:delete', 'deleted temp floor #' + tempFloor + ' and rolled back');
      setStatus('剧本 ② 完成 · Swipe + 删楼回溯已触发');
      renderInspector();
    } catch (err) {
      pushError('scenario:swipeDelete', err);
      setStatus('剧本 ② 异常（见报错区）');
    }
  }

  async function runScenarioSwitchChat() {
    if (!activeHost) reloadSandbox();
    try {
      setStatus('运行剧本 ③...');
      chatSeq += 1;
      var nextChatId = 'mock-st-chat-' + chatSeq;
      var freshGreeting = {
        is_user: false,
        name: '旁白GM',
        message: '【新会话 ' + nextChatId + '】已触发 CHAT_CHANGED 清栈重载，旧状态已隔离。',
        mes: '【新会话 ' + nextChatId + '】已触发 CHAT_CHANGED 清栈重载，旧状态已隔离。',
        swipes: ['【新会话 ' + nextChatId + '】已触发 CHAT_CHANGED 清栈重载，旧状态已隔离。'],
        swipe_id: 0,
        variables: [{}]
      };

      await activeHost.switchChat({
        chatId: nextChatId,
        chat: [freshGreeting],
        chatMetadata: { variables: {} },
        emit: true
      });
      syncChatDomFromHost();
      await activeHost.eventEmit(TAVERN_EVENTS.CHARACTER_MESSAGE_RENDERED, 0);
      refreshRenderIfLoaded();

      if (els.subtitle) {
        els.subtitle.textContent = '已启用: ' + (loadedIds.join(', ') || '无') + ' | Chat: ' + activeHost.chatId;
      }
      setStatus('剧本 ③ 完成 · 已切换至 ' + nextChatId);
      renderInspector();
    } catch (err) {
      pushError('scenario:switchChat', err);
      setStatus('剧本 ③ 异常（见报错区）');
    }
  }

  var inspectorRenderSeq = 0;

  function renderInspector() {
    if (!els.inspectorBody) return;
    inspectorRenderSeq += 1;
    var mySeq = inspectorRenderSeq;
    els.inspectorBody.replaceChildren();

    if (activeTab === 'stat') {
      var buildSnapshot = function (resolvedStat) {
        return {
          chatId: activeHost ? activeHost.chatId : null,
          floors: activeHost ? activeHost.chat.length : 0,
          generateRawCalls: activeHost ? activeHost.generateRawCalls.length : 0,
          setChatMessagesCalls: activeHost ? activeHost.setChatMessagesCalls.length : 0,
          coreStat: resolvedStat,
          chatMetaVariables: activeHost ? activeHost.chatMeta.variables : null
        };
      };
      if (win.__MVU_CORE__ && typeof win.__MVU_CORE__.getStat === 'function') {
        try {
          var statMaybe = win.__MVU_CORE__.getStat();
          if (statMaybe && typeof statMaybe.then === 'function') {
            els.inspectorBody.textContent = safeStringify(buildSnapshot('(loading...)'));
            statMaybe.then(function (resolved) {
              if (mySeq !== inspectorRenderSeq || activeTab !== 'stat' || !els.inspectorBody) return;
              els.inspectorBody.textContent = safeStringify(buildSnapshot(resolved || null));
            }, function (err) {
              pushError('core.getStat', err);
              if (mySeq !== inspectorRenderSeq || activeTab !== 'stat' || !els.inspectorBody) return;
              els.inspectorBody.textContent = safeStringify(buildSnapshot(null));
            });
            return;
          }
          els.inspectorBody.textContent = safeStringify(buildSnapshot(statMaybe || null));
          return;
        } catch (err) {
          pushError('core.getStat', err);
        }
      }
      els.inspectorBody.textContent = safeStringify(buildSnapshot(null));
      return;
    }

    if (activeTab === 'events') {
      if (eventLog.length === 0) {
        els.inspectorBody.textContent = '(暂无事件日志)';
        return;
      }
      for (var i = 0; i < eventLog.length; i++) {
        var ev = eventLog[i];
        var row = el('div', 'mvu-sbx-log-row', '[' + ev.ts + '] ' + ev.kind + (ev.detail ? ' — ' + ev.detail : ''));
        els.inspectorBody.appendChild(row);
      }
      return;
    }

    if (activeTab === 'errors') {
      if (errorLog.length === 0) {
        els.inspectorBody.appendChild(el('div', 'mvu-sbx-log-ok', '零报错 (0 errors)'));
        return;
      }
      for (var e = 0; e < errorLog.length; e++) {
        var er = errorLog[e];
        var erRow = el('div', 'mvu-sbx-log-row mvu-sbx-log-err', '[' + er.ts + '] ' + er.source + ': ' + er.message);
        els.inspectorBody.appendChild(erRow);
      }
      return;
    }

    if (activeTab === 'modules') {
      var lines = [];
      for (var m = 0; m < orderedIds.length; m++) {
        var id = orderedIds[m];
        var meta = REPO_MODULES[id];
        var isLoaded = loadedIds.indexOf(id) >= 0;
        var globalStates = (meta.globals || []).map(function (g) {
          return g + ':' + (win[g] !== undefined ? 'OK' : 'MISSING');
        });
        lines.push((isLoaded ? '[ON]  ' : '[OFF] ') + id + ' (' + meta.layer + ') -> ' + globalStates.join(', '));
      }
      if (activeHost) {
        lines.push('');
        lines.push('Tavern listeners: ' + activeHost.getTavernListenerCount());
        lines.push('Window listeners (mock): ' + activeHost.getWindowListenerCount());
      }
      els.inspectorBody.textContent = lines.join('\\n');
    }
  }

  // Global error & MVU custom event listeners
  win.addEventListener('error', function (ev) {
    pushError('window.error', ev && ev.error ? ev.error : (ev && ev.message ? ev.message : 'Unknown error'));
  });
  win.addEventListener('unhandledrejection', function (ev) {
    pushError('unhandledrejection', ev && ev.reason ? ev.reason : 'Unknown rejection');
  });

  var mvuEvents = [
    'mvu:core-ready',
    'mvu:render-ready',
    'mvu:suite-config-imported',
    'mvu:world-pack-changed',
    'mvu:sprite-bank-changed'
  ];
  for (var eIdx = 0; eIdx < mvuEvents.length; eIdx++) {
    (function (evName) {
      win.addEventListener(evName, function (ev) {
        var detail = ev && ev.detail ? safeStringify(ev.detail) : '';
        pushEvent('DOM:' + evName, detail.slice(0, 120));
      });
    })(mvuEvents[eIdx]);
  }

  function boot() {
    buildInitialLayout();
    reloadSandbox();
  }

  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window, document);`;

  return escapeInlineScript(code);
}

/**
 * Build the complete offline single-file HTML sandbox string.
 */
export function buildSandboxHtml(opts = {}) {
  const repoRoot = opts.repoRoot ? path.resolve(opts.repoRoot) : DEFAULT_REPO_ROOT;
  const defaultModules = Array.isArray(opts.defaultModules) && opts.defaultModules.length > 0
    ? opts.defaultModules.filter((id) => Boolean(REPO_MODULES[id]))
    : [...DEFAULT_MODULES];

  const orderedIds = getOrderedModuleIds(REPO_MODULES);
  const hostIife = buildInlineMockStHostIife(repoRoot);
  const factoriesScript = buildModuleFactoriesScript(repoRoot, orderedIds);
  const shellScript = buildSandboxShellScript(defaultModules);
  const css = buildSandboxCss();

  return [
    '<!DOCTYPE html>',
    '<html lang="zh-CN">',
    '<head>',
    '  <meta charset="utf-8">',
    '  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
    '  <title>MVU Offline Sandbox</title>',
    '  <style data-sbx-role="sandbox-css">',
    css,
    '  </style>',
    '</head>',
    '<body class="mvu-sbx-page">',
    '  <script data-sbx-role="mock-st-host">',
    hostIife,
    '  </script>',
    '  <script data-sbx-role="module-factories">',
    factoriesScript,
    '  </script>',
    '  <script data-sbx-role="sandbox-shell">',
    shellScript,
    '  </script>',
    '</body>',
    '</html>',
    ''
  ].join('\n');
}

/**
 * Build and write the standalone sandbox HTML file to disk.
 */
export function writeSandboxFile(outPath, opts = {}) {
  const repoRoot = opts.repoRoot ? path.resolve(opts.repoRoot) : DEFAULT_REPO_ROOT;
  const targetPath = outPath
    ? path.resolve(outPath)
    : path.join(repoRoot, 'scratch', 'mvu-sandbox.html');

  const html = buildSandboxHtml({ ...opts, repoRoot });
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.writeFileSync(targetPath, html, 'utf8');

  return {
    outPath: targetPath,
    bytes: Buffer.byteLength(html, 'utf8'),
    moduleIds: getOrderedModuleIds(REPO_MODULES)
  };
}

function parseCliOutArg(argv) {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--out' && argv[i + 1]) {
      return argv[i + 1];
    }
    if (arg.startsWith('--out=')) {
      return arg.slice('--out='.length);
    }
  }
  return null;
}

const isDirectCli = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectCli) {
  const outArg = parseCliOutArg(process.argv.slice(2));
  const result = writeSandboxFile(outArg || undefined);
  const relPath = path.relative(DEFAULT_REPO_ROOT, result.outPath) || result.outPath;
  const kb = (result.bytes / 1024).toFixed(1);
  console.log(`[build-sandbox] OK -> ${relPath} (${kb} KB, ${result.moduleIds.length} modules)`);
}
