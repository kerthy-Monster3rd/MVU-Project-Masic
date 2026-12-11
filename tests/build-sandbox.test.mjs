import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { REPO_MODULES } from './_helpers/mock-st-host.mjs';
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
