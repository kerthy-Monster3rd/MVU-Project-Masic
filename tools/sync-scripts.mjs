#!/usr/bin/env node
/**
 * SillyTavern Tavern Helper Script Unpack / Pack / Verify Tool
 *
 * Usage:
 *   node tools/sync-scripts.mjs unpack   # dist/script-*.json -> src/*.js + meta/*.meta.json
 *   node tools/sync-scripts.mjs pack     # src/*.js + meta/*.meta.json -> dist/script-*.json
 *   node tools/sync-scripts.mjs verify   # Verify 100% lossless round-trip, JSON validity & JS syntax
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const SCRIPTS_ROOT = path.join(REPO_ROOT, 'tavern-suite', 'scripts');
const DIST_DIR = path.join(SCRIPTS_ROOT, 'dist');
const SRC_DIR = path.join(SCRIPTS_ROOT, 'src');
const META_DIR = path.join(SCRIPTS_ROOT, 'meta');

function sha256(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function detectIndent(rawJson) {
  const match = rawJson.match(/\n([ \t]+)"/);
  return match ? match[1] : '  ';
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

function cmdUnpack() {
  fs.mkdirSync(SRC_DIR, { recursive: true });
  fs.mkdirSync(META_DIR, { recursive: true });

  const distFiles = fs
    .readdirSync(DIST_DIR)
    .filter((f) => f.startsWith('script-') && f.endsWith('.json'))
    .sort();

  if (distFiles.length === 0) {
    throw new Error(`No script-*.json files found in ${DIST_DIR}`);
  }

  console.log(`[unpack] Found ${distFiles.length} script(s) in tavern-suite/scripts/dist/`);

  for (const distFile of distFiles) {
    const distPath = path.join(DIST_DIR, distFile);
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
    const srcPath = path.join(SRC_DIR, srcFile);
    const metaPath = path.join(META_DIR, metaFile);

    validateJsSyntax(obj.content, srcFile);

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
    console.log(`      -> src/${srcFile} (${obj.content.length} chars)`);
    console.log(`      -> meta/${metaFile} (id=${obj.id})`);
  }

  console.log('[unpack] Done.');
}

function cmdPack() {
  fs.mkdirSync(DIST_DIR, { recursive: true });

  const metaFiles = fs
    .readdirSync(META_DIR)
    .filter((f) => f.endsWith('.meta.json'))
    .sort();

  if (metaFiles.length === 0) {
    throw new Error(`No *.meta.json files found in ${META_DIR}. Run "unpack" first.`);
  }

  console.log(`[pack] Packing ${metaFiles.length} script(s) from src/ + meta/ -> dist/`);

  for (const metaFile of metaFiles) {
    const baseName = metaFile.slice(0, -'.meta.json'.length);
    const metaPath = path.join(META_DIR, metaFile);
    const srcFile = `${baseName}.js`;
    const srcPath = path.join(SRC_DIR, srcFile);

    if (!fs.existsSync(srcPath)) {
      throw new Error(`Missing source file ${srcPath} for metadata ${metaFile}`);
    }

    const metaObj = parseJsonStrict(fs.readFileSync(metaPath, 'utf8'), metaPath);
    const code = fs.readFileSync(srcPath, 'utf8');

    validateJsSyntax(code, srcFile);

    const distFile = metaObj._syncMeta?.distFile || `${baseName}.json`;
    const distPath = path.join(DIST_DIR, distFile);

    const serialized = buildDistPayload(metaObj, code, metaPath, distPath);
    fs.writeFileSync(distPath, serialized, 'utf8');

    console.log(`  OK  ${distFile} (id=${metaObj.id}, sha256=${sha256(serialized).slice(0, 12)})`);
  }

  console.log('[pack] Done. All JSON & JS syntax checks passed.');
}

function cmdVerify() {
  const distFiles = fs
    .readdirSync(DIST_DIR)
    .filter((f) => f.startsWith('script-') && f.endsWith('.json'))
    .sort();

  if (distFiles.length === 0) {
    throw new Error(`No script-*.json files found in ${DIST_DIR}`);
  }

  console.log(`[verify] Verifying ${distFiles.length} script(s)...`);

  for (const distFile of distFiles) {
    const baseName = distFile.slice(0, -'.json'.length);
    const distPath = path.join(DIST_DIR, distFile);
    const srcPath = path.join(SRC_DIR, `${baseName}.js`);
    const metaPath = path.join(META_DIR, `${baseName}.meta.json`);

    if (!fs.existsSync(srcPath) || !fs.existsSync(metaPath)) {
      throw new Error(`Missing unpacked files for ${distFile}`);
    }

    const distRaw = fs.readFileSync(distPath, 'utf8');
    const distObj = parseJsonStrict(distRaw, distPath);
    const metaObj = parseJsonStrict(fs.readFileSync(metaPath, 'utf8'), metaPath);
    const srcCode = fs.readFileSync(srcPath, 'utf8');

    validateJsSyntax(srcCode, `${baseName}.js`);
    validateJsSyntax(distObj.content, distFile);

    const rebuilt = buildDistPayload(metaObj, srcCode, metaPath, distPath);
    if (rebuilt !== distRaw) {
      throw new Error(
        `Byte-for-byte mismatch for ${distFile}: dist/ is out of sync with src/ + meta/. Run "node tools/sync-scripts.mjs pack".`
      );
    }

    console.log(`  PASS ${distFile} (id=${distObj.id}, byte-identical sha256=${sha256(distRaw).slice(0, 12)})`);
  }

  console.log('[verify] All scripts verified 100% lossless and valid.');
}

const cmd = process.argv[2];
try {
  if (cmd === 'unpack') {
    cmdUnpack();
  } else if (cmd === 'pack') {
    cmdPack();
  } else if (cmd === 'verify') {
    cmdVerify();
  } else {
    console.error('Usage: node tools/sync-scripts.mjs <unpack|pack|verify>');
    process.exit(1);
  }
} catch (err) {
  console.error(`[sync-scripts] ERROR: ${err.message}`);
  process.exit(1);
}
