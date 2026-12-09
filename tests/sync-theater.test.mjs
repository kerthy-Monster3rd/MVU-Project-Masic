import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  BUNDLES,
  MANIFEST_FILENAME,
  assertSafeModuleName,
  cmdPack,
  cmdUnpack,
  cmdVerify,
  findModuleMarkers,
  packBundle,
  selectBundles,
  sha256,
  unpackBundle,
  verifyBundle,
  verifyMarkersIntegrity,
} from '../tools/sync-theater.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SYNC_THEATER_PATH = path.resolve(__dirname, '..', 'tools', 'sync-theater.mjs');

function createTempRepoRoot(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mvu-sync-theater-'));
  t.after(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });
  return root;
}

function makeFixtureEntry(id = '01-combat') {
  return {
    id,
    bundleFile: `theater-workshop/${id}-bundle.js`,
    srcDir: `theater-workshop/src/${id}`,
  };
}

function writeTextFile(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, 'utf8');
}

function buildSampleBundle({ eol = '\n', trailingNewline = true, moduleSeparator = null } = {}) {
  const sep = moduleSeparator ?? `${eol}${eol}`;
  const header = ['// Sample Theater Bundle Header', '// Auto-generated fixture'].join(eol);
  const mod1 = [
    '/* ===== MODULE: 01-alpha.js ===== */',
    'const ALPHA = (function () {',
    '  return { value: 1 };',
    '})();',
  ].join(eol);
  const mod2 = [
    '/* ===== MODULE: 02-beta.js ===== */',
    'const BETA = (function () {',
    '  return { value: ALPHA.value + 1 };',
    '})();',
  ].join(eol);
  return `${header}${eol}${eol}${mod1}${sep}${mod2}${trailingNewline ? eol : ''}`;
}

test('1. importing sync-theater.mjs does not trigger CLI main() side effects', () => {
  const moduleUrl = pathToFileURL(SYNC_THEATER_PATH).href;
  const stdout = execFileSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `import * as mod from ${JSON.stringify(moduleUrl)};` +
        `if (typeof mod.unpackBundle !== 'function' || typeof mod.packBundle !== 'function' || typeof mod.verifyBundle !== 'function') { process.exit(2); }`,
    ],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
  );

  assert.equal(stdout, '');
  assert.equal(typeof unpackBundle, 'function');
  assert.equal(typeof packBundle, 'function');
  assert.equal(typeof verifyBundle, 'function');
  assert.equal(typeof cmdUnpack, 'function');
  assert.equal(typeof cmdPack, 'function');
  assert.equal(typeof cmdVerify, 'function');
});

test('2. lossless unpack -> verify -> edit -> pack -> verify round-trip (LF and CRLF)', (t) => {
  for (const [label, opts] of [
    ['LF with trailing newline', { eol: '\n', trailingNewline: true }],
    ['LF without trailing newline', { eol: '\n', trailingNewline: false }],
    ['CRLF with trailing newline', { eol: '\r\n', trailingNewline: true }],
  ]) {
    const repoRoot = createTempRepoRoot(t);
    const entry = makeFixtureEntry('01-combat');
    const bundlePath = path.join(repoRoot, entry.bundleFile);
    const srcDirPath = path.join(repoRoot, entry.srcDir);
    const originalBundle = buildSampleBundle(opts);
    const originalHash = sha256(Buffer.from(originalBundle, 'utf8'));

    writeTextFile(bundlePath, originalBundle);

    // Unpack into isolated tmp repoRoot
    cmdUnpack([entry], repoRoot);

    const manifestPath = path.join(srcDirPath, MANIFEST_FILENAME);
    assert.equal(fs.existsSync(manifestPath), true, `${label}: manifest created`);
    assert.equal(fs.existsSync(path.join(srcDirPath, '01-alpha.js')), true);
    assert.equal(fs.existsSync(path.join(srcDirPath, '02-beta.js')), true);

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    assert.deepEqual(manifest.modules, ['01-alpha.js', '02-beta.js']);
    assert.equal(manifest.eol, opts.eol);
    assert.equal(manifest.trailingNewline, opts.trailingNewline);

    // Verify must be strictly read-only and pass byte-identically
    cmdVerify([entry], repoRoot);
    assert.equal(sha256(fs.readFileSync(bundlePath)), originalHash);

    // Remove bundle and rebuild via pack -> must match original byte-for-byte
    fs.unlinkSync(bundlePath);
    cmdPack([entry], repoRoot);
    assert.equal(sha256(fs.readFileSync(bundlePath)), originalHash);
    cmdVerify([entry], repoRoot);

    // Edit a submodule -> verify detects drift, pack reconciles, verify passes
    const mod2Path = path.join(srcDirPath, '02-beta.js');
    const updatedMod2 = fs.readFileSync(mod2Path, 'utf8').replace('ALPHA.value + 1', 'ALPHA.value + 99');
    fs.writeFileSync(mod2Path, updatedMod2, 'utf8');

    assert.throws(() => verifyBundle(entry, repoRoot), /Byte-level sha256 mismatch/);
    packBundle(entry, repoRoot);
    assert.match(fs.readFileSync(bundlePath, 'utf8'), /ALPHA\.value \+ 99/);
    verifyBundle(entry, repoRoot);
  }
});

test('3. bad markers and corrupted delimiters are intercepted', (t) => {
  // 3a. Bundle with no MODULE markers
  {
    const repoRoot = createTempRepoRoot(t);
    const entry = makeFixtureEntry('01-combat');
    writeTextFile(path.join(repoRoot, entry.bundleFile), 'const x = 1;\n');
    assert.throws(() => unpackBundle(entry, repoRoot), /No MODULE markers found/);
  }

  // 3b. Duplicate MODULE marker in bundle
  {
    const repoRoot = createTempRepoRoot(t);
    const entry = makeFixtureEntry('01-combat');
    const dupBundle = [
      '/* ===== MODULE: 01-dup.js ===== */',
      'const a = 1;',
      '',
      '/* ===== MODULE: 01-dup.js ===== */',
      'const b = 2;',
      '',
    ].join('\n');
    writeTextFile(path.join(repoRoot, entry.bundleFile), dupBundle);
    assert.throws(() => unpackBundle(entry, repoRoot), /Duplicate MODULE marker "01-dup\.js"/);
  }

  // 3c. Inconsistent module separator between markers
  {
    const repoRoot = createTempRepoRoot(t);
    const entry = makeFixtureEntry('01-combat');
    const inconsistentBundle = [
      '/* ===== MODULE: 01-a.js ===== */',
      'const a = 1;',
      '',
      '/* ===== MODULE: 02-b.js ===== */',
      'const b = 2;',
      '',
      '',
      '/* ===== MODULE: 03-c.js ===== */',
      'const c = 3;',
      '',
    ].join('\n');
    writeTextFile(path.join(repoRoot, entry.bundleFile), inconsistentBundle);
    assert.throws(() => unpackBundle(entry, repoRoot), /Inconsistent module separator/);
  }

  // 3d. Embedded MODULE marker inside a sub-module file
  {
    const repoRoot = createTempRepoRoot(t);
    const entry = makeFixtureEntry('01-combat');
    writeTextFile(path.join(repoRoot, entry.bundleFile), buildSampleBundle());
    unpackBundle(entry, repoRoot);

    const mod1Path = path.join(repoRoot, entry.srcDir, '01-alpha.js');
    fs.writeFileSync(
      mod1Path,
      '/* ===== MODULE: injected.js ===== */\nconst ALPHA = 1;\n',
      'utf8'
    );
    assert.throws(
      () => packBundle(entry, repoRoot),
      /must not contain ".*MODULE:.*" markers/
    );
    assert.throws(
      () => verifyBundle(entry, repoRoot),
      /must not contain ".*MODULE:.*" markers/
    );
  }

  // 3e. Corrupted marker count / order caught by verifyMarkersIntegrity
  {
    const sample = buildSampleBundle();
    assert.equal(findModuleMarkers(sample).length, 2);
    assert.throws(
      () => verifyMarkersIntegrity(sample, ['01-alpha.js'], 'sample.js'),
      /Marker count mismatch/
    );
    assert.throws(
      () => verifyMarkersIntegrity(sample, ['02-beta.js', '01-alpha.js'], 'sample.js'),
      /Marker order\/name mismatch/
    );
  }

  // 3f. Syntax error inside sub-module intercepted during pack
  {
    const repoRoot = createTempRepoRoot(t);
    const entry = makeFixtureEntry('01-combat');
    writeTextFile(path.join(repoRoot, entry.bundleFile), buildSampleBundle());
    unpackBundle(entry, repoRoot);

    fs.writeFileSync(
      path.join(repoRoot, entry.srcDir, '02-beta.js'),
      'const BETA = (function () { return 1 + ; })();\n',
      'utf8'
    );
    assert.throws(() => packBundle(entry, repoRoot), /JS syntax check failed/);
  }
});

test('4. missing module, missing manifest, and missing bundle are intercepted', (t) => {
  // 4a. Missing bundle file on unpack / verify
  {
    const repoRoot = createTempRepoRoot(t);
    const entry = makeFixtureEntry('01-combat');
    assert.throws(() => unpackBundle(entry, repoRoot), /Bundle file not found/);
    assert.throws(() => verifyBundle(entry, repoRoot), /Bundle file not found/);
  }

  // 4b. Missing _manifest.json on pack
  {
    const repoRoot = createTempRepoRoot(t);
    const entry = makeFixtureEntry('01-combat');
    assert.throws(() => packBundle(entry, repoRoot), /Manifest not found/);
  }

  // 4c. Missing sub-module file referenced by manifest
  {
    const repoRoot = createTempRepoRoot(t);
    const entry = makeFixtureEntry('01-combat');
    writeTextFile(path.join(repoRoot, entry.bundleFile), buildSampleBundle());
    unpackBundle(entry, repoRoot);

    fs.unlinkSync(path.join(repoRoot, entry.srcDir, '02-beta.js'));
    assert.throws(() => packBundle(entry, repoRoot), /Missing module file: .*02-beta\.js/);
    assert.throws(() => verifyBundle(entry, repoRoot), /Missing module file: .*02-beta\.js/);
  }

  // 4d. Empty modules list or duplicate module entry in manifest
  {
    const repoRoot = createTempRepoRoot(t);
    const entry = makeFixtureEntry('01-combat');
    writeTextFile(path.join(repoRoot, entry.bundleFile), buildSampleBundle());
    unpackBundle(entry, repoRoot);

    const manifestPath = path.join(repoRoot, entry.srcDir, MANIFEST_FILENAME);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

    fs.writeFileSync(manifestPath, JSON.stringify({ ...manifest, modules: [] }, null, 2), 'utf8');
    assert.throws(() => packBundle(entry, repoRoot), /Invalid or empty "modules" list/);

    fs.writeFileSync(
      manifestPath,
      JSON.stringify({ ...manifest, modules: ['01-alpha.js', '01-alpha.js'] }, null, 2),
      'utf8'
    );
    assert.throws(() => packBundle(entry, repoRoot), /Duplicate module "01-alpha\.js"/);
  }
});

test('5. path traversal and out-of-bounds module names are intercepted', (t) => {
  // 5a. Unit checks on assertSafeModuleName
  for (const unsafeName of [
    '../escape.js',
    '..\\escape.js',
    'nested/file.js',
    'nested\\file.js',
    '/etc/passwd',
    '.',
    '..',
  ]) {
    assert.throws(() => assertSafeModuleName(unsafeName, 'test'), /Unsafe module name/);
  }
  for (const emptyName of ['', '   ', null, undefined]) {
    assert.throws(() => assertSafeModuleName(emptyName, 'test'), /Invalid empty module name/);
  }

  // 5b. Unpack rejects traversal marker and writes nothing outside srcDir
  {
    const repoRoot = createTempRepoRoot(t);
    const entry = makeFixtureEntry('01-combat');
    const evilBundle = [
      '/* ===== MODULE: ../escape.js ===== */',
      'const evil = true;',
      '',
    ].join('\n');
    writeTextFile(path.join(repoRoot, entry.bundleFile), evilBundle);

    assert.throws(() => unpackBundle(entry, repoRoot), /Unsafe module name "\.\.\/escape\.js"/);
    assert.equal(fs.existsSync(path.join(repoRoot, 'theater-workshop', 'src', 'escape.js')), false);
  }

  // 5c. Pack and verify reject traversal / nested / absolute / dot module names in manifest
  for (const badModule of ['../escape.js', 'nested/a.js', '/tmp/abs.js', '.']) {
    const repoRoot = createTempRepoRoot(t);
    const entry = makeFixtureEntry('01-combat');
    writeTextFile(path.join(repoRoot, entry.bundleFile), buildSampleBundle());
    unpackBundle(entry, repoRoot);

    const manifestPath = path.join(repoRoot, entry.srcDir, MANIFEST_FILENAME);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest.modules = [badModule];
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');

    assert.throws(() => packBundle(entry, repoRoot), /Unsafe module name/);
    assert.throws(() => verifyBundle(entry, repoRoot), /Unsafe module name/);
  }
});

test('6. selectBundles resolves filters and rejects unknown bundle IDs', () => {
  assert.equal(selectBundles([]).length, BUNDLES.length);
  assert.deepEqual(
    selectBundles(['01', '03-noncombat-theater']).map((b) => b.id),
    ['01-combat', '03-noncombat-theater']
  );
  assert.deepEqual(
    selectBundles(['02-paint-engine-bundle.js']).map((b) => b.id),
    ['02-paint-engine']
  );
  assert.throws(() => selectBundles(['99-unknown']), /Unknown bundle filter "99-unknown"/);
});
