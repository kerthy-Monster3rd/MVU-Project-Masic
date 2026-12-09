import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  cmdPack,
  cmdUnpack,
  cmdVerify,
  discoverSubmoduleManifests,
} from '../tools/sync-scripts.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SYNC_SCRIPT_CLI = path.resolve(__dirname, '..', 'tools', 'sync-scripts.mjs');

function createTempScriptsRoot(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mvu-sync-scripts-'));
  fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
  fs.mkdirSync(path.join(root, 'src'), { recursive: true });
  fs.mkdirSync(path.join(root, 'meta'), { recursive: true });
  t.after(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });
  return root;
}

function writeJson(filePath, obj, { indent = 2, trailingNewline = true } = {}) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const raw = JSON.stringify(obj, null, indent) + (trailingNewline ? '\n' : '');
  fs.writeFileSync(filePath, raw, 'utf8');
  return raw;
}

function setupSubmoduleFixture(root, { trailingNewline = false, id = 'id-sub-001' } = {}) {
  const baseName = 'script-demo-core';
  const subDir = path.join(root, 'src', 'demo-core');
  fs.mkdirSync(subDir, { recursive: true });

  const modules = ['01-head.js', '02-body.js', '03-tail.js'];
  writeJson(path.join(subDir, '_manifest.json'), {
    scriptBase: baseName,
    modules,
    trailingNewline,
  });

  // Deliberately split a single IIFE across 3 files (each alone is invalid JS syntax)
  const modContents = {
    '01-head.js': "(function () {\n  'use strict';\n  const BASE = 40;\n",
    '02-body.js': '  function add(x) {\n    return BASE + x;\n  }\n',
    '03-tail.js': '  globalThis.__DEMO_RES__ = add(2);\n})();\n',
  };
  for (const [name, content] of Object.entries(modContents)) {
    fs.writeFileSync(path.join(subDir, name), content, 'utf8');
  }

  writeJson(path.join(root, 'meta', `${baseName}.meta.json`), {
    id,
    name: 'Demo Core',
    enabled: true,
    _syncMeta: {
      distFile: `${baseName}.json`,
      originalId: id,
      keyOrder: ['id', 'name', 'content', 'enabled'],
      indent: '  ',
      trailingNewline: true,
    },
  });

  return { baseName, subDir, modules, modContents, id };
}

test('1. single-file mode full round-trip (unpack -> verify -> edit -> pack -> verify)', (t) => {
  const root = createTempScriptsRoot(t);
  const baseName = 'script-single';
  const distPath = path.join(root, 'dist', `${baseName}.json`);
  const srcPath = path.join(root, 'src', `${baseName}.js`);
  const metaPath = path.join(root, 'meta', `${baseName}.meta.json`);

  const originalRaw = writeJson(distPath, {
    id: 'id-single-001',
    name: 'Single Script',
    content: '(function () {\n  const x = 1;\n  return x;\n})();',
    enabled: true,
  });

  cmdUnpack({ scriptsRoot: root });
  assert.equal(fs.existsSync(srcPath), true);
  assert.equal(fs.existsSync(metaPath), true);
  cmdVerify({ scriptsRoot: root });

  // Edit single-file source and pack back
  const updatedCode = '(function () {\n  const x = 42;\n  return x;\n})();';
  fs.writeFileSync(srcPath, updatedCode, 'utf8');
  cmdPack({ scriptsRoot: root });
  cmdVerify({ scriptsRoot: root });

  const repackedObj = JSON.parse(fs.readFileSync(distPath, 'utf8'));
  assert.equal(repackedObj.id, 'id-single-001');
  assert.equal(repackedObj.content, updatedCode);
  assert.notEqual(fs.readFileSync(distPath, 'utf8'), originalRaw);

  // CLI --root compatibility check
  const cliOut = execFileSync(process.execPath, [SYNC_SCRIPT_CLI, 'verify', '--root', root], {
    encoding: 'utf8',
  });
  assert.match(cliOut, /PASS script-single\.json/);
});

test('2. cross-submodule single-IIFE round-trip with trailingNewline=false and trailingNewline=true', (t) => {
  for (const trailingNewline of [false, true]) {
    const root = createTempScriptsRoot(t);
    const { baseName, subDir, modules, modContents } = setupSubmoduleFixture(root, {
      trailingNewline,
      id: `id-sub-${trailingNewline}`,
    });

    const srcPath = path.join(root, 'src', `${baseName}.js`);
    const distPath = path.join(root, 'dist', `${baseName}.json`);

    cmdPack({ scriptsRoot: root });
    const assembled = fs.readFileSync(srcPath, 'utf8');
    assert.equal(assembled.endsWith('\n'), trailingNewline);
    assert.match(assembled, /^\/\* ===== MODULE: 01-head\.js ===== \*\/\n/);
    assert.match(assembled, /\n\/\* ===== MODULE: 02-body\.js ===== \*\/\n/);
    assert.match(assembled, /\n\/\* ===== MODULE: 03-tail\.js ===== \*\/\n/);

    // verify must be strictly read-only and pass
    const mtimeBefore = fs.statSync(srcPath).mtimeMs;
    cmdVerify({ scriptsRoot: root });
    assert.equal(fs.statSync(srcPath).mtimeMs, mtimeBefore);

    // Delete submodule JS files and unpack from dist -> must restore byte-identically
    for (const m of modules) {
      fs.unlinkSync(path.join(subDir, m));
    }
    cmdUnpack({ scriptsRoot: root });
    for (const m of modules) {
      assert.equal(fs.readFileSync(path.join(subDir, m), 'utf8'), modContents[m]);
    }
    cmdVerify({ scriptsRoot: root });

    // Unpack must refuse to overwrite submodules when dist.content lacks MODULE markers
    const distObj = JSON.parse(fs.readFileSync(distPath, 'utf8'));
    distObj.content = '(function () { return 1; })();';
    writeJson(distPath, distObj);
    assert.throws(
      () => cmdUnpack({ scriptsRoot: root }),
      /contains no ".*MODULE:.*" markers/i
    );
  }
});

test('3. manual edit to generated src/<base>.js triggers verify failure', (t) => {
  const root = createTempScriptsRoot(t);
  const { baseName } = setupSubmoduleFixture(root, { trailingNewline: false });
  const srcPath = path.join(root, 'src', `${baseName}.js`);

  cmdPack({ scriptsRoot: root });
  cmdVerify({ scriptsRoot: root });

  const tampered = fs.readFileSync(srcPath, 'utf8').replace('add(2)', 'add(99)');
  fs.writeFileSync(srcPath, tampered, 'utf8');

  assert.throws(
    () => cmdVerify({ scriptsRoot: root }),
    /Byte-for-byte mismatch for src\/script-demo-core\.js/
  );
});

test('4. mutating script id triggers lock error', (t) => {
  const root = createTempScriptsRoot(t);
  const { baseName } = setupSubmoduleFixture(root, { id: 'id-locked-001' });
  const metaPath = path.join(root, 'meta', `${baseName}.meta.json`);

  cmdPack({ scriptsRoot: root });

  // Case A: meta.id differs from _syncMeta.originalId
  const metaObj = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  metaObj.id = 'id-tampered-999';
  writeJson(metaPath, metaObj);

  assert.throws(() => cmdPack({ scriptsRoot: root }), /Script ID mutation blocked/);
  assert.throws(() => cmdVerify({ scriptsRoot: root }), /Script ID mutation blocked/);

  // Case B: both meta.id and originalId mutated, but existing dist.id catches it
  metaObj._syncMeta.originalId = 'id-tampered-999';
  writeJson(metaPath, metaObj);

  assert.throws(() => cmdPack({ scriptsRoot: root }), /Script ID mismatch against existing dist file/);
});

test('5. syntax error in assembled submodules triggers interception', (t) => {
  const root = createTempScriptsRoot(t);
  const { subDir } = setupSubmoduleFixture(root);

  // Inject syntax error into middle module
  fs.writeFileSync(
    path.join(subDir, '02-body.js'),
    '  function add(x) {\n    return BASE + ;\n  }\n',
    'utf8'
  );

  assert.throws(() => cmdPack({ scriptsRoot: root }), /JS syntax check failed/);
});

test('6. missing submodule, orphan .js file, fake marker, and duplicate scriptBase trigger interception', (t) => {
  // 6a. Missing submodule file
  {
    const root = createTempScriptsRoot(t);
    const { subDir } = setupSubmoduleFixture(root);
    fs.unlinkSync(path.join(subDir, '02-body.js'));
    assert.throws(() => cmdPack({ scriptsRoot: root }), /Missing submodule file "02-body\.js"/);
  }

  // 6b. Unregistered orphan .js file
  {
    const root = createTempScriptsRoot(t);
    const { subDir } = setupSubmoduleFixture(root);
    fs.writeFileSync(path.join(subDir, '99-orphan.js'), '// stray\n', 'utf8');
    assert.throws(() => cmdPack({ scriptsRoot: root }), /Unregistered orphan JS file "99-orphan\.js"/);
  }

  // 6c. Fake MODULE marker inside submodule body
  {
    const root = createTempScriptsRoot(t);
    const { subDir } = setupSubmoduleFixture(root);
    fs.writeFileSync(
      path.join(subDir, '02-body.js'),
      '/* ===== MODULE: fake.js ===== */\n  function add(x) { return BASE + x; }\n',
      'utf8'
    );
    assert.throws(() => cmdPack({ scriptsRoot: root }), /must not contain .*MODULE:/);
  }

  // 6d. Duplicate scriptBase across two manifest directories
  {
    const root = createTempScriptsRoot(t);
    const { baseName } = setupSubmoduleFixture(root);
    const dupDir = path.join(root, 'src', 'demo-core-dup');
    fs.mkdirSync(dupDir, { recursive: true });
    writeJson(path.join(dupDir, '_manifest.json'), {
      scriptBase: baseName,
      modules: ['01-only.js'],
      trailingNewline: false,
    });
    fs.writeFileSync(path.join(dupDir, '01-only.js'), 'const a = 1;\n', 'utf8');

    assert.throws(
      () => discoverSubmoduleManifests(path.join(root, 'src')),
      /Duplicate scriptBase "script-demo-core"/
    );
    assert.throws(() => cmdPack({ scriptsRoot: root }), /Duplicate scriptBase "script-demo-core"/);
  }
});

test('7. unpack logs actual dist path for custom --root instead of hardcoded default', (t) => {
  const root = createTempScriptsRoot(t);
  const distDir = path.join(root, 'dist');
  const distPath = path.join(distDir, 'script-custom-root.json');

  writeJson(distPath, {
    id: 'id-custom-root-001',
    name: 'Custom Root Script',
    content: '(function () {\n  return 1;\n})();',
    enabled: true,
  });

  const cliOut = execFileSync(process.execPath, [SYNC_SCRIPT_CLI, 'unpack', '--root', root], {
    encoding: 'utf8',
  });

  assert.ok(
    cliOut.includes(`[unpack] Found 1 script(s) in ${distDir}`),
    `Expected stdout to include actual distDir "${distDir}", got:\n${cliOut}`
  );
  assert.equal(cliOut.includes('tavern-suite/scripts/dist/'), false);
});

test('8. failed pack due to script id mutation does not overwrite existing generated src/<base>.js', (t) => {
  const root = createTempScriptsRoot(t);
  const { baseName, subDir } = setupSubmoduleFixture(root, { id: 'id-atomic-001' });
  const srcPath = path.join(root, 'src', `${baseName}.js`);
  const metaPath = path.join(root, 'meta', `${baseName}.meta.json`);

  cmdPack({ scriptsRoot: root });
  const originalSrc = fs.readFileSync(srcPath, 'utf8');

  // Modify a submodule file so re-assembly produces different content
  fs.writeFileSync(
    path.join(subDir, '02-body.js'),
    '  function add(x) {\n    return BASE + x + 100;\n  }\n',
    'utf8'
  );

  // Case A: meta.id differs from _syncMeta.originalId
  const metaObj = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  metaObj.id = 'id-tampered-atomic-999';
  writeJson(metaPath, metaObj);

  assert.throws(() => cmdPack({ scriptsRoot: root }), /Script ID mutation blocked/);
  assert.equal(fs.readFileSync(srcPath, 'utf8'), originalSrc);

  // Case B: both meta.id and originalId mutated, caught by existing dist.id
  metaObj._syncMeta.originalId = 'id-tampered-atomic-999';
  writeJson(metaPath, metaObj);

  assert.throws(() => cmdPack({ scriptsRoot: root }), /Script ID mismatch against existing dist file/);
  assert.equal(fs.readFileSync(srcPath, 'utf8'), originalSrc);
});

