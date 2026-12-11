import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  REPO_MODULES,
  TAVERN_EVENTS,
  createNodeWindowHost,
  loadModulesIntoHost
} from './_helpers/mock-st-host.mjs';
import {
  escapeInlineScript,
  buildSandboxHtml,
  writeSandboxFile
} from '../tools/build-sandbox.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const BUILDER_CLI = path.join(REPO_ROOT, 'tools', 'build-sandbox.mjs');

function extractScriptBlocks(html) {
  const blocks = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const attrs = m[1] || '';
    const roleMatch = attrs.match(/data-sbx-role=["']([^"']+)["']/i);
    blocks.push({
      attrs,
      role: roleMatch ? roleMatch[1] : 'unknown',
      body: m[2]
    });
  }
  return blocks;
}

function extractStyleBlock(html) {
  const m = html.match(/<style\b[^>]*data-sbx-role=["']sandbox-css["'][^>]*>([\s\S]*?)<\/style>/i);
  return m ? m[1] : '';
}

test('escapeInlineScript intercepts mixed-case </ScRiPt> and <!--', () => {
  const input = 'const a = "</ScRiPt><script>x</SCRIPT><!-- comment -->";';
  const escaped = escapeInlineScript(input);

  assert.doesNotMatch(escaped, /<\/script/i, 'must not contain unescaped </script in any case');
  assert.doesNotMatch(escaped, /<!--/, 'must not contain unescaped <!--');
  assert.match(escaped, /<\\\/ScRiPt>/, 'mixed-case closing tag should be escaped');
  assert.match(escaped, /<\\\/SCRIPT>/, 'uppercase closing tag should be escaped');
  assert.match(escaped, /<\\!-- comment -->/, 'HTML comment opener should be escaped');
});

test('buildSandboxHtml produces zero-external-link pure IIFE HTML with strict security guards', () => {
  const html = buildSandboxHtml({ repoRoot: REPO_ROOT });

  assert.match(html, /^<!DOCTYPE html>/i);
  // Zero external resources or iframe srcdoc or ESM script tags
  assert.doesNotMatch(html, /<script\b[^>]*\bsrc\s*=/i, 'must not load external scripts');
  assert.doesNotMatch(html, /<link\b[^>]*\bhref\s*=/i, 'must not load external stylesheets/links');
  assert.doesNotMatch(html, /\bsrcdoc\s*=/i, 'must not use srcdoc');
  assert.doesNotMatch(html, /<script\b[^>]*\btype\s*=\s*["']module["']/i, 'must not use ESM <script type="module">');

  const scripts = extractScriptBlocks(html);
  assert.equal(scripts.length, 3, 'expected 3 inline script blocks (mock-st-host, module-factories, sandbox-shell)');

  const byRole = new Map(scripts.map((s) => [s.role, s.body]));
  const hostBody = byRole.get('mock-st-host');
  const factoriesBody = byRole.get('module-factories');
  const shellBody = byRole.get('sandbox-shell');

  assert.ok(hostBody && hostBody.length > 0, 'mock-st-host script block must exist');
  assert.ok(factoriesBody && factoriesBody.length > 0, 'module-factories script block must exist');
  assert.ok(shellBody && shellBody.length > 0, 'sandbox-shell script block must exist');

  // Every inline script block must have zero unescaped </script or <!--
  for (const s of scripts) {
    assert.doesNotMatch(s.body, /<\/script/i, `script[${s.role}] contains unescaped </script`);
    assert.doesNotMatch(s.body, /<!--/, `script[${s.role}] contains unescaped <!--`);
  }

  // Host IIFE and sandbox shell must contain zero ESM import/export, eval, new Function, srcdoc
  for (const [role, body] of [['mock-st-host', hostBody], ['sandbox-shell', shellBody]]) {
    assert.doesNotMatch(body, /^\s*(?:import|export)\b/m, `${role} must not contain ESM import/export`);
    assert.doesNotMatch(body, /\bimport\s*\(/, `${role} must not contain dynamic import()`);
    assert.doesNotMatch(body, /\beval\s*\(/, `${role} must not call eval()`);
    assert.doesNotMatch(body, /\bnew\s+Function\b/, `${role} must not call new Function`);
    assert.doesNotMatch(body, /\bsrcdoc\b/i, `${role} must not reference srcdoc`);
  }

  // Sandbox shell UI must strictly forbid innerHTML/outerHTML/insertAdjacentHTML and fetch
  assert.doesNotMatch(shellBody, /\binnerHTML\b/, 'sandbox-shell must not use innerHTML');
  assert.doesNotMatch(shellBody, /\bouterHTML\b/, 'sandbox-shell must not use outerHTML');
  assert.doesNotMatch(shellBody, /\binsertAdjacentHTML\b/, 'sandbox-shell must not use insertAdjacentHTML');
  assert.doesNotMatch(shellBody, /\bfetch\s*\(/, 'sandbox-shell must not call fetch()');

  // CSS mobile & prefix isolation checks
  const css = extractStyleBlock(html);
  assert.ok(css.includes('--mvu-sbx-'), 'CSS must use --mvu-sbx-* custom properties');
  assert.ok(css.includes('.mvu-sbx-'), 'CSS must use .mvu-sbx-* class prefix');
  assert.ok(css.includes('100dvh') && css.includes('100vh'), 'CSS must provide vh fallback before dvh');
  assert.ok(css.includes('env(safe-area-inset-bottom'), 'CSS must reserve safe-area-inset-bottom');
  assert.ok(css.includes('overscroll-behavior: contain'), 'CSS must apply overscroll-behavior: contain');
  assert.ok(css.includes('min-height: 44px'), 'CSS must enforce >= 44px touch targets');
  assert.doesNotMatch(css, /backdrop-filter/i, 'CSS must not use backdrop-filter');
});

test('buildSandboxHtml covers all REPO_MODULES and all extracted inline scripts compile with vm.Script', () => {
  const html = buildSandboxHtml({ repoRoot: REPO_ROOT });
  const scripts = extractScriptBlocks(html);
  assert.equal(scripts.length, 3);

  const factoriesBody = scripts.find((s) => s.role === 'module-factories')?.body || '';
  for (const id of Object.keys(REPO_MODULES)) {
    assert.ok(
      factoriesBody.includes(`${JSON.stringify(id)}: function (__sbxHost)`),
      `module-factories must include REPO_MODULES entry "${id}"`
    );
  }

  // Compile every extracted inline <script> with vm.Script to guarantee zero syntax errors
  for (const s of scripts) {
    assert.doesNotThrow(
      () => new vm.Script(s.body, { filename: `mvu-sandbox:${s.role}.js` }),
      `inline script "${s.role}" must compile cleanly with vm.Script`
    );
  }
});

test('sandbox-shell scenario fixtures conform to CONTRACTS fight, character, and core InitVar formats', () => {
  const html = buildSandboxHtml({ repoRoot: REPO_ROOT });
  const shellBody = extractScriptBlocks(html).find((s) => s.role === 'sandbox-shell')?.body || '';

  assert.match(shellBody, /类型:\s*战斗\s*\|\s*回合:\s*R01\s*\|\s*先攻:/, 'fight fixture must include standard header line');
  assert.match(shellBody, /我方动作:.*\[斩击\]/, 'fight fixture must include valid ortho-tagged 我方动作');
  assert.match(shellBody, /敌方反击:/, 'fight fixture must include 敌方反击');
  assert.match(shellBody, /我方状态:/, 'fight fixture must include 我方状态');
  assert.match(shellBody, /敌方状态:/, 'fight fixture must include 敌方状态');
  assert.match(shellBody, /基线:/, 'fight fixture must include 基线');
  assert.match(shellBody, /结算:/, 'fight fixture must include 结算');

  assert.match(shellBody, /目标:\s*艾琳\s*\[友方\]/, 'character fixture must include standard 目标: 姓名 [阵营]');
  assert.match(shellBody, /职业:/, 'character fixture must include 职业');
  assert.match(shellBody, /面板:/, 'character fixture must include 面板');
  assert.match(shellBody, /触发词:/, 'character fixture must include 触发词');
  assert.match(shellBody, /外观气质:/, 'character fixture must include 外观气质');
  assert.match(shellBody, /性格底色:/, 'character fixture must include 性格底色');
  assert.match(shellBody, /语言风格:/, 'character fixture must include 语言风格');
  assert.match(shellBody, /典型台词:/, 'character fixture must include 典型台词');
  assert.match(shellBody, /人物背景:/, 'character fixture must include 人物背景');
  assert.match(shellBody, /专长人脉:/, 'character fixture must include 专长人脉');

  assert.ok(shellBody.includes('"生命值"') && shellBody.includes('"最大生命值"'), 'InitVar must use core HP keys');
  assert.ok(shellBody.includes("_.add('主角.经验值'"), 'UpdateVariable must target 主角.经验值');
});

test('writeSandboxFile and CLI --out write standalone sandbox HTML to target path', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mvu-sandbox-test-'));
  try {
    const apiOut = path.join(tmpDir, 'api-out.html');
    const res = writeSandboxFile(apiOut, { repoRoot: REPO_ROOT });
    assert.equal(res.outPath, apiOut);
    assert.ok(res.bytes > 10000, 'generated HTML should include bundled modules');
    assert.deepEqual(
      [...res.moduleIds].sort(),
      Object.keys(REPO_MODULES).sort(),
      'written moduleIds must match REPO_MODULES'
    );
    assert.equal(fs.existsSync(apiOut), true);

    const cliOut = path.join(tmpDir, 'nested', 'cli-out.html');
    const stdout = execFileSync(process.execPath, [BUILDER_CLI, '--out', cliOut], {
      encoding: 'utf8',
      cwd: REPO_ROOT
    });
    assert.match(stdout, /\[build-sandbox\] OK/);
    assert.equal(fs.existsSync(cliOut), true);
    const cliHtml = fs.readFileSync(cliOut, 'utf8');
    assert.match(cliHtml, /^<!DOCTYPE html>/i);
    assert.equal(extractScriptBlocks(cliHtml).length, 3);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('sandbox-shell includes content:// localStorage fallback, worldbook InitVar seeding, and clean reset before scenario 1', () => {
  const html = buildSandboxHtml({ repoRoot: REPO_ROOT });
  const shellBody = extractScriptBlocks(html).find((s) => s.role === 'sandbox-shell')?.body || '';

  assert.match(shellBody, /function\s+ensureSafeLocalStorage\s*\(/, 'must probe localStorage before loading modules');
  assert.match(shellBody, /hostLib\.createMemoryStorage\s*\(/, 'must mount createMemoryStorage fallback when localStorage throws');
  assert.match(shellBody, /worldbooks:\s*buildSandboxWorldbooks\s*\(/, 'must seed worldbooks with [InitVar] entry');
  assert.match(shellBody, /charWorldbookNames:\s*\{\s*primary:\s*SANDBOX_WORLDBOOK_NAME/, 'must bind charWorldbookNames.primary');
  assert.match(shellBody, /if\s*\(\s*activeHost\.chat\.length\s*>\s*0\s*\)[\s\S]*?activeHost\.switchChat\s*\(/, 'scenario 1 must reset stale chat to clean empty session');
});

test('E2E runtime: sandbox scenario 1 activates core ledger, triggers offline subapi generateRaw, and updates stat', async () => {
  const initVarObj = {
    环境: {
      时间: '第1日 08:00',
      地点: '灰岩哨站·广场',
      当前目标: '守卫灰岩哨站北门',
      地点简记: '边境石墙哨站，晨雾未散'
    },
    主角: {
      姓名: '冒险者',
      职业与等级: '1级 冒险者(PB+2)',
      熟练加值: 2,
      生命值: 24,
      最大生命值: 24,
      精力或法力: 10,
      最大精力或法力: 10,
      护甲等级AC: 14,
      异常DC: 12,
      金钱: 50,
      经验值: 0,
      当前武器: '铁剑(1d8斩击|力)',
      当前防具: '皮甲(基础AC12+敏调)'
    },
    属性: { 力量STR: 14, 敏捷DEX: 12, 体质CON: 14, 智力INT: 10, 感知WIS: 10, 魅力CHA: 10 },
    状态Buff: {},
    战斗: {},
    技能: {},
    道具: { 铁剑: 1, 治疗药水: 1 },
    任务: { 守卫北门: '进行中(0/1)' },
    角色: {}
  };
  const initVarJson = JSON.stringify(initVarObj);

  const subApiCfg = {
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

  const notifications = [];
  const consoleLogs = [];
  const captureConsole = {
    log: (...a) => consoleLogs.push(a.join(' ')),
    info: (...a) => consoleLogs.push(a.join(' ')),
    warn: (...a) => consoleLogs.push(a.join(' ')),
    error: (...a) => consoleLogs.push(a.join(' ')),
    debug: () => {}
  };

  const host = await createNodeWindowHost({
    chatId: 'e2e-sandbox-chat-1',
    name1: '冒险者',
    name2: '旁白GM',
    initialStorage: {
      MVU_SUBAPI_V1_CONFIG: JSON.stringify(subApiCfg)
    },
    worldbooks: {
      MVU_Sandbox_Worldbook: [
        {
          uid: 1,
          name: '[InitVar]',
          enabled: false,
          content: initVarJson,
          strategy: {
            type: 'selective',
            keys: ['[InitVar]'],
            keys_secondary: { logic: 'and_any', keys: [] },
            scan_depth: 'same_as_global'
          }
        }
      ]
    },
    charWorldbookNames: { primary: 'MVU_Sandbox_Worldbook', additional: [] },
    console: captureConsole,
    onGenerateRaw: async () => [
      '<UpdateVariable>',
      '_.dmg(6);',
      "_.add('主角.经验值', 45);",
      "_.add('道具.治疗药水', 1);",
      "_.set('环境.地点', '灰岩哨站·北门');",
      "_.lore('艾琳', '在灰岩哨站北门击退哥布林斥候');",
      '</UpdateVariable>'
    ].join('\n')
  });

  host.hostWin.toastr = {
    info: (m) => notifications.push(`info:${String(m)}`),
    success: (m) => notifications.push(`success:${String(m)}`),
    warning: (m) => notifications.push(`warning:${String(m)}`),
    error: (m) => notifications.push(`error:${String(m)}`)
  };

  async function waitForFloorStat(floorId, predicate, timeoutMs = 3000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const v = await host.getVariables({ type: 'message', message_id: floorId });
      if (v && v.stat_data && (!predicate || predicate(v))) return v;
      await new Promise((r) => setTimeout(r, 25));
    }
    return null;
  }

  const keepAlive = setInterval(() => {}, 50);
  try {
    await loadModulesIntoHost(host, ['core', 'subapi'], { repoRoot: REPO_ROOT });
    assert.ok(host.hostWin.__MVU_CORE__, '__MVU_CORE__ must be mounted');
    assert.ok(host.hostWin.__MVU_SUBAPI__, '__MVU_SUBAPI__ must be mounted');

    const initMsg = `【灰岩哨站】晨雾渐散，冒险者整备行囊踏入边境哨站。\n[InitVar]\n${initVarJson}\n[/InitVar]`;
    const f0 = await host.pushMessage({ is_user: false, name: '旁白GM', message: initMsg }, { emit: false });
    assert.equal(f0, 0, 'InitVar greeting must land on floor #0');
    await host.eventEmit(TAVERN_EVENTS.MESSAGE_RECEIVED, f0);

    const vars0 = await waitForFloorStat(f0);
    assert.ok(vars0?.stat_data, 'floor #0 stat_data must be initialized by core');
    assert.equal(vars0.stat_data['主角']['生命值'], 24, 'initial HP should be 24');

    const f1 = await host.pushMessage({
      is_user: true,
      name: '冒险者',
      message: '我拔出铁剑迎击北门的哥布林斥候，并救下同伴艾琳。'
    }, { emit: true });
    assert.equal(f1, 1, 'User turn must land on floor #1');

    const aiTurn = [
      '剑锋斩断斥候的短矛，你虽被流矢擦伤手臂，却成功夺下补给袋并稳住北门防线。',
      '<fight>',
      '类型: 战斗 | 回合: R01 | 先攻: 我方先攻(d20(16)+2=18)',
      '我方动作: 铁剑横斩[斩击] | 检定: d20(15)+4=19 vs AC13 | 结果: 命中 | 伤害: 12斩击',
      '敌方反击: 哥布林斥候·流矢[射击] | 检定: d20(14)+2=16 vs AC14 | 结果: 命中 | 伤害: 6穿刺',
      '我方状态: 冒险者 HP 18/24 | 艾琳 HP 22/22',
      '敌方状态: 哥布林斥候 HP 0/12 (倒地)',
      '基线: 冒险者 1d8+2；艾琳 1d6+2；哥布林斥候 1d6+1',
      '结算: 经验+45 | 掉落: 治疗药水+1',
      '</fight>'
    ].join('\n');
    const f2 = await host.pushMessage({ is_user: false, name: '旁白GM', message: aiTurn }, { emit: true });
    assert.equal(f2, 2, 'AI turn must land on floor #2');

    await host.hostWin.__MVU_SUBAPI__.compileFloor(f2, { forceOverwrite: false, silentPill: true });

    const vars2 = await waitForFloorStat(f2, (v) => Boolean(v.__mvu_turn_delta));
    assert.ok(vars2?.stat_data, 'floor #2 stat_data must be settled after subapi write-back');

    // Assertion 1: zero "尚未启用状态账本" warnings
    const allMessages = [...notifications, ...consoleLogs];
    const uninitAlerts = allMessages.filter((m) => m.includes('尚未启用状态账本'));
    assert.deepEqual(uninitAlerts, [], 'must emit zero "尚未启用状态账本" warnings');

    // Assertion 2: offline fake sub-API triggered at least once
    assert.ok(host.generateRawCalls.length >= 1, `expected generateRawCalls.length >= 1, got ${host.generateRawCalls.length}`);

    // Assertion 3: __MVU_CORE__.getStat() reflects real state transitions
    const stat = await host.hostWin.__MVU_CORE__.getStat();
    assert.ok(stat, '__MVU_CORE__.getStat() must return active stat object');
    assert.equal(stat['主角']['生命值'], 18, 'HP must transition from 24 to 18');
    assert.equal(stat['主角']['经验值'], 45, 'EXP must transition from 0 to 45');
    assert.equal(stat['环境']['地点'], '灰岩哨站·北门', 'Location must update to 灰岩哨站·北门');
  } finally {
    clearInterval(keepAlive);
    host.dispose();
  }
});

