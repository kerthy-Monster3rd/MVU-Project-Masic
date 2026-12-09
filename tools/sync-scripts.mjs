#!/usr/bin/env node
/**
 * SillyTavern Tavern Helper Script Unpack / Pack / Verify Tool
 *
 * Usage:
 *   node tools/sync-scripts.mjs unpack [--root <scriptsDir>]   # dist/script-*.json -> src/*.js (+ submodules) + meta/*.meta.json
 *   node tools/sync-scripts.mjs pack   [--root <scriptsDir>]   # src/<dir>/_manifest.json + src/*.js + meta/*.meta.json -> dist/script-*.json
 *   node tools/sync-scripts.mjs verify [--root <scriptsDir>]   # Read-only verify 100% lossless round-trip, JSON validity & JS syntax
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const DEFAULT_SCRIPTS_ROOT = path.join(REPO_ROOT, 'tavern-suite', 'scripts');
const MANIFEST_FILENAME = '_manifest.json';
const MODULE_MARKER_LINE_RE = /^\/\* ===== MODULE: ([^\r\n]+?) ===== \*\/$/gm;

function resolveDirs(scriptsRoot = DEFAULT_SCRIPTS_ROOT) {
  const root = path.resolve(scriptsRoot);
  return {
    scriptsRoot: root,
    distDir: path.join(root, 'dist'),
    srcDir: path.join(root, 'src'),
    metaDir: path.join(root, 'meta'),
  };
}

function sha256(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function detectIndent(rawJson) {
  const match = rawJson.match(/\n([ \t]+)"/);
  return match ? match[1] : '  ';
}

function formatMarker(name) {
  return `/* ===== MODULE: ${name} ===== */`;
}

function findModuleMarkers(text) {
  const re = new RegExp(MODULE_MARKER_LINE_RE.source, 'gm');
  const markers = [];
  let match;
  while ((match = re.exec(text)) !== null) {
    markers.push({
      name: match[1],
      index: match.index,
      end: re.lastIndex,
      raw: match[0],
    });
  }
  return markers;
}

function assertSafeName(name, label, context) {
  if (typeof name !== 'string' || !name.trim() || name !== name.trim()) {
    throw new Error(`Invalid ${label} "${String(name)}" in ${context}`);
  }
  if (name.includes('/') || name.includes('\\') || name.includes('..')) {
    throw new Error(`Unsafe ${label} "${name}" in ${context}`);
  }
}

function validateJsSyntax(code, filename) {
  try {
    new vm.Script(code, { filename });
  } catch (err) {
    const detail = err && err.stack ? err.stack.split('\n').slice(0, 5).join('\n') : String(err);
    throw new Error(`JS syntax check failed for ${filename}:\n${detail}`);
  }
}

function parseJsonStrict(raw, filename) {
  try {
    return JSON.parse(raw);
  } catch (err) {
    throw new Error(`Invalid JSON in ${filename}: ${err.message}`);
  }
}

function verifyMarkersIntegrity(assembledText, expectedModules, filename) {
  const markers = findModuleMarkers(assembledText);
  if (markers.length !== expectedModules.length) {
    throw new Error(
      `Marker count mismatch in ${filename}: expected ${expectedModules.length}, found ${markers.length}`
    );
  }
  for (let i = 0; i < expectedModules.length; i++) {
    if (markers[i].name !== expectedModules[i]) {
      throw new Error(
        `Marker order/name mismatch at index ${i} in ${filename}: expected "${expectedModules[i]}", found "${markers[i].name}"`
      );
    }
  }
}

export function discoverSubmoduleManifests(srcDir) {
  const manifestsByBase = new Map();
  if (!fs.existsSync(srcDir)) {
    return manifestsByBase;
  }

  const entries = fs.readdirSync(srcDir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const dirPath = path.join(srcDir, entry.name);
    const manifestPath = path.join(dirPath, MANIFEST_FILENAME);
    if (!fs.existsSync(manifestPath)) continue;

    const raw = fs.readFileSync(manifestPath, 'utf8');
    const obj = parseJsonStrict(raw, manifestPath);
    if (typeof obj !== 'object' || obj === null || Array.isArray(obj)) {
      throw new Error(`Expected JSON object in ${manifestPath}`);
    }

    const scriptBase = obj.scriptBase;
    assertSafeName(scriptBase, 'scriptBase', manifestPath);

    if (manifestsByBase.has(scriptBase)) {
      const existing = manifestsByBase.get(scriptBase);
      throw new Error(
        `Duplicate scriptBase "${scriptBase}" in ${manifestPath} (already declared in ${existing.manifestPath})`
      );
    }

    if (!Array.isArray(obj.modules) || obj.modules.length === 0) {
      throw new Error(`Invalid or empty "modules" list in ${manifestPath}`);
    }

    const seenModules = new Set();
    for (const modName of obj.modules) {
      assertSafeName(modName, 'module name', manifestPath);
      if (modName === MANIFEST_FILENAME) {
        throw new Error(`Manifest file "${MANIFEST_FILENAME}" cannot be listed in "modules" (${manifestPath})`);
      }
      if (seenModules.has(modName)) {
        throw new Error(`Duplicate module "${modName}" in ${manifestPath}`);
      }
      seenModules.add(modName);
    }

    if (obj.trailingNewline !== undefined && typeof obj.trailingNewline !== 'boolean') {
      throw new Error(`Invalid "trailingNewline" (must be boolean) in ${manifestPath}`);
    }
    const trailingNewline = obj.trailingNewline === true;

    manifestsByBase.set(scriptBase, {
      dirName: entry.name,
      dirPath,
      manifestPath,
      scriptBase,
      modules: [...obj.modules],
      trailingNewline,
    });
  }

  return manifestsByBase;
}

function checkNoOrphanJsFiles(manifestEntry) {
  const registered = new Set(manifestEntry.modules);
  const dirEntries = fs.readdirSync(manifestEntry.dirPath, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name)
  );
  for (const item of dirEntries) {
    if (item.name.endsWith('.js') && !registered.has(item.name)) {
      throw new Error(
        `Unregistered orphan JS file "${item.name}" in ${manifestEntry.dirPath} (not listed in ${MANIFEST_FILENAME})`
      );
    }
  }
}

export function assembleSubmodules(manifestEntry, bodies) {
  const sections = manifestEntry.modules.map((modName, idx) => `${formatMarker(modName)}\n${bodies[idx]}`);
  return sections.join('\n') + (manifestEntry.trailingNewline ? '\n' : '');
}

function loadAndAssembleSubmodules(manifestEntry) {
  checkNoOrphanJsFiles(manifestEntry);

  const bodies = [];
  for (const modName of manifestEntry.modules) {
    const modPath = path.join(manifestEntry.dirPath, modName);
    if (!fs.existsSync(modPath) || !fs.statSync(modPath).isFile()) {
      throw new Error(
        `Missing submodule file "${modName}" declared in ${manifestEntry.manifestPath}`
      );
    }

    const raw = fs.readFileSync(modPath, 'utf8');
    const normalized = raw.replace(/\r\n/g, '\n');

    if (findModuleMarkers(normalized).length > 0) {
      throw new Error(
        `Submodule "${modPath}" must not contain "/* ===== MODULE: ... ===== */" marker lines`
      );
    }

    const body = normalized.endsWith('\n') ? normalized.slice(0, -1) : normalized;
    bodies.push(body);
  }

  const assembled = assembleSubmodules(manifestEntry, bodies);
  verifyMarkersIntegrity(assembled, manifestEntry.modules, `${manifestEntry.scriptBase}.js`);
  return assembled;
}

export function splitByMarkers(content, manifestEntry, contextName) {
  const markers = findModuleMarkers(content);
  if (markers.length === 0) {
    throw new Error(
      `Submodule manifest exists for "${manifestEntry.scriptBase}" (${manifestEntry.manifestPath}), ` +
        `but ${contextName} contains no "/* ===== MODULE: ... ===== */" markers. Refusing to overwrite submodules.`
    );
  }

  if (markers[0].index !== 0) {
    throw new Error(
      `Unexpected content before first MODULE marker in ${contextName} for "${manifestEntry.scriptBase}"`
    );
  }

  verifyMarkersIntegrity(content, manifestEntry.modules, contextName);

  const bodies = [];
  for (let i = 0; i < markers.length; i++) {
    const marker = markers[i];
    if (content[marker.end] !== '\n') {
      throw new Error(
        `Expected LF newline immediately after marker "${marker.name}" in ${contextName}`
      );
    }
    const bodyStart = marker.end + 1;
    if (i < markers.length - 1) {
      const segment = content.slice(bodyStart, markers[i + 1].index);
      if (!segment.endsWith('\n')) {
        throw new Error(
          `Expected LF separator before marker "${markers[i + 1].name}" in ${contextName}`
        );
      }
      bodies.push(segment.slice(0, -1));
    } else {
      const tail = content.slice(bodyStart);
      if (manifestEntry.trailingNewline) {
        if (!tail.endsWith('\n')) {
          throw new Error(
            `Manifest for "${manifestEntry.scriptBase}" requires trailingNewline=true, ` +
              `but ${contextName} does not end with LF`
          );
        }
        bodies.push(tail.slice(0, -1));
      } else {
        bodies.push(tail);
      }
    }
  }

  for (let i = 0; i < bodies.length; i++) {
    if (findModuleMarkers(bodies[i]).length > 0) {
      throw new Error(
        `Extracted body for module "${manifestEntry.modules[i]}" in ${contextName} contains nested MODULE markers`
      );
    }
  }

  const rebuilt = assembleSubmodules(manifestEntry, bodies);
  if (rebuilt !== content) {
    throw new Error(
      `Lossless round-trip check failed while splitting ${contextName} for "${manifestEntry.scriptBase}"`
    );
  }

  return bodies;
}

function buildDistPayload(metaObj, code, metaPath, distPath) {
  const syncMeta = metaObj._syncMeta || {};
  const id = metaObj.id;

  if (typeof id !== 'string' || !id.trim()) {
    throw new Error(`Missing or invalid "id" in ${metaPath}`);
  }

  if (syncMeta.originalId && id !== syncMeta.originalId) {
    throw new Error(
      `Script ID mutation blocked for ${metaPath}: expected "${syncMeta.originalId}", got "${id}". Original script ID must remain unchanged.`
    );
  }

  if (fs.existsSync(distPath)) {
    const existingRaw = fs.readFileSync(distPath, 'utf8');
    const existingObj = parseJsonStrict(existingRaw, distPath);
    if (existingObj.id && existingObj.id !== id) {
      throw new Error(
        `Script ID mismatch against existing dist file ${distPath}: dist has "${existingObj.id}", meta has "${id}". Original script ID must remain unchanged.`
      );
    }
  }

  const keyOrder = Array.isArray(syncMeta.keyOrder) && syncMeta.keyOrder.length > 0
    ? syncMeta.keyOrder
    : [...Object.keys(metaObj).filter((k) => k !== '_syncMeta'), 'content'];

  const assembled = {};
  const addedKeys = new Set();

  for (const key of keyOrder) {
    if (key === '_syncMeta') continue;
    if (key === 'content') {
      assembled.content = code;
      addedKeys.add('content');
    } else if (Object.prototype.hasOwnProperty.call(metaObj, key)) {
      assembled[key] = metaObj[key];
      addedKeys.add(key);
    }
  }

  // Include any newly added metadata keys not listed in original keyOrder
  for (const key of Object.keys(metaObj)) {
    if (key === '_syncMeta' || addedKeys.has(key)) continue;
    assembled[key] = metaObj[key];
  }
  if (!addedKeys.has('content')) {
    assembled.content = code;
  }

  const indent = typeof syncMeta.indent === 'string' ? syncMeta.indent : '  ';
  const trailingNewline = Boolean(syncMeta.trailingNewline);
  const serialized = JSON.stringify(assembled, null, indent) + (trailingNewline ? '\n' : '');

  // Double-check serialized JSON validity and integrity
  const reparsed = parseJsonStrict(serialized, distPath);
  if (reparsed.id !== id) {
    throw new Error(`Post-serialization ID verification failed for ${distPath}`);
  }
  if (reparsed.content !== code) {
    throw new Error(`Post-serialization content verification failed for ${distPath}`);
  }

  return serialized;
}

function formatDisplayDir(dirPath) {
  const rel = path.relative(REPO_ROOT, dirPath);
  if (rel && rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel)) {
    return `${rel.split(path.sep).join('/')}/`;
  }
  return dirPath;
}

export function cmdUnpack(options = {}) {
  const { distDir, srcDir, metaDir } = resolveDirs(options.scriptsRoot);
  fs.mkdirSync(srcDir, { recursive: true });
  fs.mkdirSync(metaDir, { recursive: true });

  const manifestsByBase = discoverSubmoduleManifests(srcDir);

  const distFiles = fs
    .readdirSync(distDir)
    .filter((f) => f.startsWith('script-') && f.endsWith('.json'))
    .sort();

  if (distFiles.length === 0) {
    throw new Error(`No script-*.json files found in ${distDir}`);
  }

  console.log(`[unpack] Found ${distFiles.length} script(s) in ${formatDisplayDir(distDir)}`);

  for (const distFile of distFiles) {
    const distPath = path.join(distDir, distFile);
    const raw = fs.readFileSync(distPath, 'utf8');
    const obj = parseJsonStrict(raw, distPath);

    if (typeof obj !== 'object' || obj === null || Array.isArray(obj)) {
      throw new Error(`Expected JSON object in ${distPath}`);
    }
    if (typeof obj.id !== 'string' || !obj.id.trim()) {
      throw new Error(`Missing "id" field in ${distPath}`);
    }
    if (typeof obj.content !== 'string') {
      throw new Error(`Missing string "content" field in ${distPath}`);
    }

    const baseName = distFile.slice(0, -'.json'.length);
    const srcFile = `${baseName}.js`;
    const metaFile = `${baseName}.meta.json`;
    const srcPath = path.join(srcDir, srcFile);
    const metaPath = path.join(metaDir, metaFile);

    validateJsSyntax(obj.content, srcFile);

    const manifestEntry = manifestsByBase.get(baseName);
    if (manifestEntry) {
      checkNoOrphanJsFiles(manifestEntry);
      const bodies = splitByMarkers(obj.content, manifestEntry, distFile);
      for (let i = 0; i < manifestEntry.modules.length; i++) {
        const modName = manifestEntry.modules[i];
        const modPath = path.join(manifestEntry.dirPath, modName);
        fs.writeFileSync(modPath, `${bodies[i]}\n`, 'utf8');
      }
    }

    const metaObj = {};
    for (const [k, v] of Object.entries(obj)) {
      if (k !== 'content') {
        metaObj[k] = v;
      }
    }
    metaObj._syncMeta = {
      distFile,
      originalId: obj.id,
      keyOrder: Object.keys(obj),
      indent: detectIndent(raw),
      trailingNewline: raw.endsWith('\n'),
    };

    fs.writeFileSync(srcPath, obj.content, 'utf8');
    fs.writeFileSync(metaPath, JSON.stringify(metaObj, null, 2) + '\n', 'utf8');

    console.log(`  OK  ${distFile}`);
    if (manifestEntry) {
      console.log(`      -> src/${manifestEntry.dirName}/ (${manifestEntry.modules.length} modules)`);
    }
    console.log(`      -> src/${srcFile} (${obj.content.length} chars)`);
    console.log(`      -> meta/${metaFile} (id=${obj.id})`);
  }

  console.log('[unpack] Done.');
}

export function cmdPack(options = {}) {
  const { distDir, srcDir, metaDir } = resolveDirs(options.scriptsRoot);
  fs.mkdirSync(distDir, { recursive: true });

  const manifestsByBase = discoverSubmoduleManifests(srcDir);

  const metaFiles = fs
    .readdirSync(metaDir)
    .filter((f) => f.endsWith('.meta.json'))
    .sort();

  if (metaFiles.length === 0) {
    throw new Error(`No *.meta.json files found in ${metaDir}. Run "unpack" first.`);
  }

  console.log(`[pack] Packing ${metaFiles.length} script(s) from src/ + meta/ -> dist/`);

  for (const metaFile of metaFiles) {
    const baseName = metaFile.slice(0, -'.meta.json'.length);
    const metaPath = path.join(metaDir, metaFile);
    const srcFile = `${baseName}.js`;
    const srcPath = path.join(srcDir, srcFile);

    const metaObj = parseJsonStrict(fs.readFileSync(metaPath, 'utf8'), metaPath);
    const manifestEntry = manifestsByBase.get(baseName);

    let code;
    if (manifestEntry) {
      code = loadAndAssembleSubmodules(manifestEntry);
      validateJsSyntax(code, srcFile);
    } else {
      if (!fs.existsSync(srcPath)) {
        throw new Error(`Missing source file ${srcPath} for metadata ${metaFile}`);
      }
      code = fs.readFileSync(srcPath, 'utf8');
      validateJsSyntax(code, srcFile);
    }

    const distFile = metaObj._syncMeta?.distFile || `${baseName}.json`;
    const distPath = path.join(distDir, distFile);

    const serialized = buildDistPayload(metaObj, code, metaPath, distPath);
    if (manifestEntry) {
      fs.writeFileSync(srcPath, code, 'utf8');
    }
    fs.writeFileSync(distPath, serialized, 'utf8');

    const modInfo = manifestEntry ? `, ${manifestEntry.modules.length} modules` : '';
    console.log(`  OK  ${distFile} (id=${metaObj.id}${modInfo}, sha256=${sha256(serialized).slice(0, 12)})`);
  }

  console.log('[pack] Done. All JSON & JS syntax checks passed.');
}

export function cmdVerify(options = {}) {
  const { distDir, srcDir, metaDir } = resolveDirs(options.scriptsRoot);
  const manifestsByBase = discoverSubmoduleManifests(srcDir);

  const distFiles = fs
    .readdirSync(distDir)
    .filter((f) => f.startsWith('script-') && f.endsWith('.json'))
    .sort();

  if (distFiles.length === 0) {
    throw new Error(`No script-*.json files found in ${distDir}`);
  }

  console.log(`[verify] Verifying ${distFiles.length} script(s)...`);

  for (const distFile of distFiles) {
    const baseName = distFile.slice(0, -'.json'.length);
    const distPath = path.join(distDir, distFile);
    const srcPath = path.join(srcDir, `${baseName}.js`);
    const metaPath = path.join(metaDir, `${baseName}.meta.json`);

    if (!fs.existsSync(srcPath) || !fs.existsSync(metaPath)) {
      throw new Error(`Missing unpacked files for ${distFile}`);
    }

    const distRaw = fs.readFileSync(distPath, 'utf8');
    const distObj = parseJsonStrict(distRaw, distPath);
    const metaObj = parseJsonStrict(fs.readFileSync(metaPath, 'utf8'), metaPath);
    const srcCode = fs.readFileSync(srcPath, 'utf8');

    const manifestEntry = manifestsByBase.get(baseName);
    if (manifestEntry) {
      const assembled = loadAndAssembleSubmodules(manifestEntry);
      validateJsSyntax(assembled, `${baseName}.js`);
      if (assembled !== srcCode) {
        throw new Error(
          `Byte-for-byte mismatch for src/${baseName}.js: generated source is out of sync with src/${manifestEntry.dirName}/. Run "node tools/sync-scripts.mjs pack".`
        );
      }
    }

    validateJsSyntax(srcCode, `${baseName}.js`);
    validateJsSyntax(distObj.content, distFile);

    const rebuilt = buildDistPayload(metaObj, srcCode, metaPath, distPath);
    if (rebuilt !== distRaw) {
      throw new Error(
        `Byte-for-byte mismatch for ${distFile}: dist/ is out of sync with src/ + meta/. Run "node tools/sync-scripts.mjs pack".`
      );
    }

    const modInfo = manifestEntry ? `, ${manifestEntry.modules.length} modules` : '';
    console.log(
      `  PASS ${distFile} (id=${distObj.id}${modInfo}, byte-identical sha256=${sha256(distRaw).slice(0, 12)})`
    );
  }

  console.log('[verify] All scripts verified 100% lossless and valid.');
}

function parseCliArgs(argv) {
  const positional = [];
  let scriptsRoot = DEFAULT_SCRIPTS_ROOT;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--root') {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error('Missing value for --root');
      }
      scriptsRoot = next;
      i += 1;
    } else if (arg.startsWith('--root=')) {
      const val = arg.slice('--root='.length);
      if (!val) {
        throw new Error('Missing value for --root=');
      }
      scriptsRoot = val;
    } else {
      positional.push(arg);
    }
  }

  return { cmd: positional[0], scriptsRoot };
}

export function runCli(argv = process.argv.slice(2)) {
  try {
    const { cmd, scriptsRoot } = parseCliArgs(argv);
    if (cmd === 'unpack') {
      cmdUnpack({ scriptsRoot });
    } else if (cmd === 'pack') {
      cmdPack({ scriptsRoot });
    } else if (cmd === 'verify') {
      cmdVerify({ scriptsRoot });
    } else {
      console.error('Usage: node tools/sync-scripts.mjs <unpack|pack|verify> [--root <scriptsDir>]');
      process.exit(1);
    }
  } catch (err) {
    console.error(`[sync-scripts] ERROR: ${err.message}`);
    process.exit(1);
  }
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMainModule) {
  runCli(process.argv.slice(2));
}
