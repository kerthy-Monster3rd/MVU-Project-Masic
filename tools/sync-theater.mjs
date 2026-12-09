#!/usr/bin/env node
/**
 * Theater Workshop Bundle Unpack / Pack / Verify Tool
 *
 * Usage:
 *   node tools/sync-theater.mjs unpack [bundle...]   # bundle -> src/<bundle>/*.js + _manifest.json
 *   node tools/sync-theater.mjs pack   [bundle...]   # src/<bundle>/*.js + _manifest.json -> bundle
 *   node tools/sync-theater.mjs verify [bundle...]   # Read-only verify syntax, markers & byte-level sha256
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const BUNDLES = [
  {
    id: '01-combat',
    bundleFile: 'theater-workshop/01-combat-bundle.js',
    srcDir: 'theater-workshop/src/01-combat',
  },
  {
    id: '02-paint-engine',
    bundleFile: 'theater-workshop/02-paint-engine-bundle.js',
    srcDir: 'theater-workshop/src/02-paint-engine',
  },
  {
    id: '03-noncombat-theater',
    bundleFile: 'theater-workshop/03-noncombat-theater-bundle.js',
    srcDir: 'theater-workshop/src/03-noncombat-theater',
  },
  {
    id: '04-paint-frontend',
    bundleFile: 'theater-workshop/04-paint-frontend-bundle.js',
    srcDir: 'theater-workshop/src/04-paint-frontend',
  },
];

const MANIFEST_FILENAME = '_manifest.json';
const MODULE_MARKER_LINE_RE = /^\/\* ===== MODULE: ([^\r\n]+?) ===== \*\/$/gm;

function sha256(input) {
  return crypto.createHash('sha256').update(input).digest('hex');
}

function formatMarker(name) {
  return `/* ===== MODULE: ${name} ===== */`;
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

function assertSafeModuleName(name, context) {
  if (typeof name !== 'string' || !name.trim()) {
    throw new Error(`Invalid empty module name in ${context}`);
  }
  if (
    name === '.' ||
    name.includes('/') ||
    name.includes('\\') ||
    name.includes('..') ||
    path.isAbsolute(name)
  ) {
    throw new Error(`Unsafe module name "${name}" in ${context}`);
  }
}

function verifyMarkersIntegrity(bundleText, expectedModules, filename) {
  const markers = findModuleMarkers(bundleText);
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

function detectEol(text) {
  return text.includes('\r\n') ? '\r\n' : '\n';
}

function unpackBundle(entry, repoRoot = REPO_ROOT) {
  const bundlePath = path.join(repoRoot, entry.bundleFile);
  const srcDirPath = path.join(repoRoot, entry.srcDir);

  if (!fs.existsSync(bundlePath)) {
    throw new Error(`Bundle file not found: ${entry.bundleFile}`);
  }

  const rawBuf = fs.readFileSync(bundlePath);
  const rawText = rawBuf.toString('utf8');
  const eol = detectEol(rawText);
  const markers = findModuleMarkers(rawText);

  if (markers.length === 0) {
    throw new Error(`No MODULE markers found in ${entry.bundleFile}`);
  }

  const seenNames = new Set();
  for (const m of markers) {
    assertSafeModuleName(m.name, entry.bundleFile);
    if (seenNames.has(m.name)) {
      throw new Error(`Duplicate MODULE marker "${m.name}" in ${entry.bundleFile}`);
    }
    seenNames.add(m.name);
  }

  const rawHeaderRegion = rawText.slice(0, markers[0].index);
  const headerText = rawHeaderRegion.replace(/(?:\r?\n)+$/, '');
  const headerSeparator = rawHeaderRegion.slice(headerText.length);
  const headerLines = headerText.length > 0 ? headerText.split(eol) : [];

  const rawSegments = [];
  const interSeparators = [];

  for (let i = 0; i < markers.length; i++) {
    const marker = markers[i];
    const afterMarker = rawText.slice(marker.end, marker.end + eol.length);
    if (afterMarker !== eol) {
      throw new Error(
        `Expected EOL immediately after marker "${marker.name}" in ${entry.bundleFile}`
      );
    }
    const bodyStart = marker.end + eol.length;
    if (i < markers.length - 1) {
      const segment = rawText.slice(bodyStart, markers[i + 1].index);
      const sepMatch = segment.match(/(?:\r?\n)+$/);
      if (!sepMatch) {
        throw new Error(
          `Expected newline separator before marker "${markers[i + 1].name}" in ${entry.bundleFile}`
        );
      }
      interSeparators.push(sepMatch[0]);
      rawSegments.push(segment.slice(0, segment.length - sepMatch[0].length));
    } else {
      const tail = rawText.slice(bodyStart);
      const trailingNewline = tail.endsWith(eol);
      rawSegments.push(trailingNewline ? tail.slice(0, -eol.length) : tail);
    }
  }

  const trailingNewline = rawText.endsWith(eol);
  const moduleSeparator = interSeparators.length > 0 ? interSeparators[0] : `${eol}${eol}`;
  for (let i = 1; i < interSeparators.length; i++) {
    if (interSeparators[i] !== moduleSeparator) {
      throw new Error(
        `Inconsistent module separator before "${markers[i + 1].name}" in ${entry.bundleFile}`
      );
    }
  }

  const moduleNames = markers.map((m) => m.name);

  for (let i = 0; i < moduleNames.length; i++) {
    const modName = moduleNames[i];
    const body = rawSegments[i];
    if (findModuleMarkers(body).length > 0) {
      throw new Error(`Extracted module body "${modName}" unexpectedly contains a MODULE marker`);
    }
    validateJsSyntax(body, `${entry.srcDir}/${modName}`);
  }

  const manifest = {
    bundleFile: entry.bundleFile,
    header: headerLines,
    modules: moduleNames,
    eol,
    headerSeparator,
    moduleSeparator,
    trailingNewline,
  };

  // Pre-write lossless round-trip assertion
  const checkAssembled = assembleFromParts(manifest, rawSegments);
  if (sha256(Buffer.from(checkAssembled, 'utf8')) !== sha256(rawBuf)) {
    throw new Error(`Lossless round-trip check failed during unpack for ${entry.bundleFile}`);
  }

  fs.mkdirSync(srcDirPath, { recursive: true });

  for (let i = 0; i < moduleNames.length; i++) {
    const modPath = path.join(srcDirPath, moduleNames[i]);
    fs.writeFileSync(modPath, rawSegments[i] + eol, 'utf8');
  }

  const manifestPath = path.join(srcDirPath, MANIFEST_FILENAME);
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  console.log(`  OK  ${entry.bundleFile} -> ${entry.srcDir}/ (${moduleNames.length} modules)`);
  for (let i = 0; i < moduleNames.length; i++) {
    console.log(`      - ${moduleNames[i]} (${rawSegments[i].length} chars)`);
  }
}

function readManifest(entry, repoRoot = REPO_ROOT) {
  const manifestPath = path.join(repoRoot, entry.srcDir, MANIFEST_FILENAME);
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Manifest not found: ${entry.srcDir}/${MANIFEST_FILENAME}. Run "unpack" first.`);
  }
  const manifest = parseJsonStrict(fs.readFileSync(manifestPath, 'utf8'), manifestPath);

  if (!Array.isArray(manifest.modules) || manifest.modules.length === 0) {
    throw new Error(`Invalid or empty "modules" list in ${entry.srcDir}/${MANIFEST_FILENAME}`);
  }
  if (typeof manifest.eol !== 'string' || !manifest.eol) {
    throw new Error(`Invalid "eol" in ${entry.srcDir}/${MANIFEST_FILENAME}`);
  }
  if (typeof manifest.headerSeparator !== 'string') {
    throw new Error(`Invalid "headerSeparator" in ${entry.srcDir}/${MANIFEST_FILENAME}`);
  }
  if (typeof manifest.moduleSeparator !== 'string') {
    throw new Error(`Invalid "moduleSeparator" in ${entry.srcDir}/${MANIFEST_FILENAME}`);
  }
  if (typeof manifest.trailingNewline !== 'boolean') {
    throw new Error(`Invalid "trailingNewline" in ${entry.srcDir}/${MANIFEST_FILENAME}`);
  }
  if (typeof manifest.header !== 'string' && !Array.isArray(manifest.header)) {
    throw new Error(`Invalid "header" in ${entry.srcDir}/${MANIFEST_FILENAME}`);
  }

  return manifest;
}

function loadAndValidateModuleBodies(entry, manifest, repoRoot = REPO_ROOT) {
  const srcDirPath = path.join(repoRoot, entry.srcDir);
  const eol = manifest.eol;
  const bodies = [];
  const seenNames = new Set();

  for (const modName of manifest.modules) {
    assertSafeModuleName(modName, `${entry.srcDir}/${MANIFEST_FILENAME}`);
    if (seenNames.has(modName)) {
      throw new Error(`Duplicate module "${modName}" in ${entry.srcDir}/${MANIFEST_FILENAME}`);
    }
    seenNames.add(modName);

    const modPath = path.join(srcDirPath, modName);
    if (!fs.existsSync(modPath)) {
      throw new Error(`Missing module file: ${entry.srcDir}/${modName}`);
    }

    const fileContent = fs.readFileSync(modPath, 'utf8');
    if (findModuleMarkers(fileContent).length > 0) {
      throw new Error(
        `Sub-module ${entry.srcDir}/${modName} must not contain "/* ===== MODULE: ... ===== */" markers`
      );
    }

    validateJsSyntax(fileContent, `${entry.srcDir}/${modName}`);

    const body = fileContent.endsWith(eol)
      ? fileContent.slice(0, -eol.length)
      : fileContent;
    bodies.push(body);
  }

  return bodies;
}

function assembleFromParts(manifest, bodies) {
  const eol = manifest.eol;
  const headerText = Array.isArray(manifest.header)
    ? manifest.header.join(eol)
    : manifest.header;

  const sections = manifest.modules.map((modName, idx) => {
    return `${formatMarker(modName)}${eol}${bodies[idx]}`;
  });

  return (
    headerText +
    manifest.headerSeparator +
    sections.join(manifest.moduleSeparator) +
    (manifest.trailingNewline ? eol : '')
  );
}

function packBundle(entry, repoRoot = REPO_ROOT) {
  const manifest = readManifest(entry, repoRoot);
  const bodies = loadAndValidateModuleBodies(entry, manifest, repoRoot);
  const assembled = assembleFromParts(manifest, bodies);

  validateJsSyntax(assembled, entry.bundleFile);
  verifyMarkersIntegrity(assembled, manifest.modules, entry.bundleFile);

  const bundlePath = path.join(repoRoot, entry.bundleFile);
  const outBuf = Buffer.from(assembled, 'utf8');
  fs.writeFileSync(bundlePath, outBuf);

  console.log(
    `  OK  ${entry.bundleFile} (${manifest.modules.length} modules, ${outBuf.length} bytes, sha256=${sha256(outBuf)})`
  );
}

function verifyBundle(entry, repoRoot = REPO_ROOT) {
  const bundlePath = path.join(repoRoot, entry.bundleFile);
  if (!fs.existsSync(bundlePath)) {
    throw new Error(`Bundle file not found: ${entry.bundleFile}`);
  }

  const manifest = readManifest(entry, repoRoot);
  const bodies = loadAndValidateModuleBodies(entry, manifest, repoRoot);
  const assembled = assembleFromParts(manifest, bodies);

  validateJsSyntax(assembled, entry.bundleFile);
  verifyMarkersIntegrity(assembled, manifest.modules, entry.bundleFile);

  const expectedBuf = Buffer.from(assembled, 'utf8');
  const diskBuf = fs.readFileSync(bundlePath);
  const expectedHash = sha256(expectedBuf);
  const diskHash = sha256(diskBuf);

  if (expectedHash !== diskHash) {
    throw new Error(
      `Byte-level sha256 mismatch for ${entry.bundleFile}:\n` +
        `  assembled: ${expectedHash} (${expectedBuf.length} bytes)\n` +
        `  on-disk:   ${diskHash} (${diskBuf.length} bytes)\n` +
        `Run "node tools/sync-theater.mjs pack" to rebuild.`
    );
  }

  console.log(
    `  OK  ${entry.bundleFile} (${manifest.modules.length} modules, ${diskBuf.length} bytes, sha256=${diskHash})`
  );
}

function selectBundles(filters) {
  if (!filters || filters.length === 0) {
    return BUNDLES;
  }
  const selected = [];
  const seen = new Set();
  for (const rawFilter of filters) {
    const token = String(rawFilter).trim();
    const matches = BUNDLES.filter(
      (b) =>
        b.id === token ||
        b.id.startsWith(`${token}-`) ||
        b.bundleFile === token ||
        path.basename(b.bundleFile) === token
    );
    if (matches.length === 0) {
      const validIds = BUNDLES.map((b) => b.id).join(', ');
      throw new Error(`Unknown bundle filter "${token}". Valid bundle IDs: ${validIds}`);
    }
    for (const m of matches) {
      if (!seen.has(m.id)) {
        seen.add(m.id);
        selected.push(m);
      }
    }
  }
  return selected;
}

function cmdUnpack(targets, repoRoot = REPO_ROOT) {
  console.log(`[unpack] Unpacking ${targets.length} theater bundle(s)...`);
  for (const entry of targets) {
    unpackBundle(entry, repoRoot);
  }
  console.log('[unpack] Done.');
}

function cmdPack(targets, repoRoot = REPO_ROOT) {
  console.log(`[pack] Packing ${targets.length} theater bundle(s)...`);
  for (const entry of targets) {
    packBundle(entry, repoRoot);
  }
  console.log('[pack] Done. All module & bundle checks passed.');
}

function cmdVerify(targets, repoRoot = REPO_ROOT) {
  console.log(`[verify] Verifying ${targets.length} theater bundle(s) (read-only)...`);
  for (const entry of targets) {
    verifyBundle(entry, repoRoot);
  }
  console.log('[verify] All checks passed: 100% byte-identical lossless round-trip verified.');
}

function main(argv = process.argv.slice(2), repoRoot = REPO_ROOT) {
  const cmd = argv[0];
  const filters = argv.slice(1);
  try {
    if (cmd === 'unpack') {
      cmdUnpack(selectBundles(filters), repoRoot);
    } else if (cmd === 'pack') {
      cmdPack(selectBundles(filters), repoRoot);
    } else if (cmd === 'verify') {
      cmdVerify(selectBundles(filters), repoRoot);
    } else {
      console.error('Usage: node tools/sync-theater.mjs <unpack|pack|verify> [bundle...]');
      process.exit(1);
    }
  } catch (err) {
    console.error(`[error] ${err.message}`);
    process.exit(1);
  }
}

export {
  REPO_ROOT,
  BUNDLES,
  MANIFEST_FILENAME,
  MODULE_MARKER_LINE_RE,
  sha256,
  formatMarker,
  validateJsSyntax,
  parseJsonStrict,
  findModuleMarkers,
  assertSafeModuleName,
  verifyMarkersIntegrity,
  detectEol,
  assembleFromParts,
  readManifest,
  loadAndValidateModuleBodies,
  unpackBundle,
  packBundle,
  verifyBundle,
  selectBundles,
  cmdUnpack,
  cmdPack,
  cmdVerify,
  main,
};

const isDirectRun =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  main();
}
