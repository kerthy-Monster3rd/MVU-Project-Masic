import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

function listJsFilesInDir(relDir) {
  const absDir = path.join(REPO_ROOT, relDir);
  if (!fs.existsSync(absDir)) return [];
  return fs
    .readdirSync(absDir, { withFileTypes: true })
    .filter((d) => d.isFile() && d.name.endsWith('.js'))
    .map((d) => path.posix.join(relDir, d.name))
    .sort();
}

const SOURCE_GROUPS = Object.freeze({
  core: listJsFilesInDir('tavern-suite/scripts/src/core'),
  render: listJsFilesInDir('tavern-suite/scripts/src/render'),
  atlas: listJsFilesInDir('tavern-suite/scripts/src/atlas'),
  subapi: listJsFilesInDir('tavern-suite/scripts/src/subapi'),
  '00': ['theater-workshop/00-shared-atomic-kernel.js'],
  '01': listJsFilesInDir('theater-workshop/src/01-combat'),
  '02': listJsFilesInDir('theater-workshop/src/02-paint-engine'),
  '03': listJsFilesInDir('theater-workshop/src/03-noncombat-theater'),
  '04': listJsFilesInDir('theater-workshop/src/04-paint-frontend'),
  '05': ['theater-workshop/05-assembly-wire.js']
});

const ALL_REAL_SOURCE_FILES = Object.freeze(
  Object.values(SOURCE_GROUPS).flat()
);

const REGEX_PREV_KEYWORDS = new Set([
  'return', 'case', 'throw', 'in', 'of', 'typeof', 'void', 'delete',
  'else', 'do', 'new', 'yield', 'await'
]);

function canPrecedeRegex(prevToken) {
  if (!prevToken) return true;
  if (REGEX_PREV_KEYWORDS.has(prevToken)) return true;
  const lastChar = prevToken[prevToken.length - 1];
  return '([{:;,!&|?+-*%~^<>='.includes(lastChar);
}

/**
 * Strip JS single-line & multi-line comments while preserving newlines,
 * string literals, template literals, and regex literals.
 */
function stripJsComments(src) {
  const out = [];
  const len = src.length;
  let i = 0;
  let prevToken = '';
  const tplBraceStack = [];

  const isIdentChar = (c) => /[A-Za-z0-9_$]/.test(c);

  while (i < len) {
    const ch = src[i];
    const next = src[i + 1];

    // Single-line comment
    if (ch === '/' && next === '/') {
      out.push(' ', ' ');
      i += 2;
      while (i < len && src[i] !== '\n') {
        out.push(' ');
        i++;
      }
      continue;
    }

    // Multi-line comment
    if (ch === '/' && next === '*') {
      out.push(' ', ' ');
      i += 2;
      while (i < len && !(src[i] === '*' && src[i + 1] === '/')) {
        out.push(src[i] === '\n' ? '\n' : ' ');
        i++;
      }
      if (i < len) {
        out.push(' ', ' ');
        i += 2;
      }
      continue;
    }

    // String literals
    if (ch === '\'' || ch === '"') {
      const quote = ch;
      out.push(ch);
      i++;
      while (i < len) {
        const c = src[i];
        out.push(c);
        i++;
        if (c === '\\' && i < len) {
          out.push(src[i]);
          i++;
          continue;
        }
        if (c === quote) break;
      }
      prevToken = 'STR';
      continue;
    }

    // Template literal start
    if (ch === '`') {
      out.push(ch);
      i++;
      while (i < len) {
        const c = src[i];
        if (c === '\\' && i + 1 < len) {
          out.push(c, src[i + 1]);
          i += 2;
          continue;
        }
        if (c === '$' && src[i + 1] === '{') {
          out.push('$', '{');
          i += 2;
          tplBraceStack.push(0);
          prevToken = '{';
          break;
        }
        out.push(c);
        i++;
        if (c === '`') {
          prevToken = 'TPL';
          break;
        }
      }
      continue;
    }

    // Closing brace that may resume a template literal
    if (ch === '}' && tplBraceStack.length > 0) {
      const depth = tplBraceStack[tplBraceStack.length - 1];
      if (depth === 0) {
        tplBraceStack.pop();
        out.push('}');
        i++;
        while (i < len) {
          const c = src[i];
          if (c === '\\' && i + 1 < len) {
            out.push(c, src[i + 1]);
            i += 2;
            continue;
          }
          if (c === '$' && src[i + 1] === '{') {
            out.push('$', '{');
            i += 2;
            tplBraceStack.push(0);
            prevToken = '{';
            break;
          }
          out.push(c);
          i++;
          if (c === '`') {
            prevToken = 'TPL';
            break;
          }
        }
        continue;
      } else {
        tplBraceStack[tplBraceStack.length - 1] = depth - 1;
      }
    } else if (ch === '{' && tplBraceStack.length > 0) {
      tplBraceStack[tplBraceStack.length - 1]++;
    }

    // Regex literal
    if (ch === '/' && next !== '/' && next !== '*' && canPrecedeRegex(prevToken)) {
      out.push(ch);
      i++;
      let inClass = false;
      while (i < len) {
        const c = src[i];
        out.push(c);
        i++;
        if (c === '\\' && i < len) {
          out.push(src[i]);
          i++;
          continue;
        }
        if (c === '[') inClass = true;
        else if (c === ']') inClass = false;
        else if (c === '/' && !inClass) break;
        else if (c === '\n') break;
      }
      while (i < len && /[a-z]/i.test(src[i])) {
        out.push(src[i]);
        i++;
      }
      prevToken = 'REGEX';
      continue;
    }

    // Identifier / keyword
    if (isIdentChar(ch)) {
      const start = i;
      while (i < len && isIdentChar(src[i])) {
        out.push(src[i]);
        i++;
      }
      prevToken = src.slice(start, i);
      continue;
    }

    out.push(ch);
    if (!/\s/.test(ch)) {
      prevToken = ch;
    }
    i++;
  }

  return out.join('');
}

/**
 * Strip comments AND mask string/template text (keeping `${...}` code) so
 * code-only checks (like bare `window.top.` / `localStorage.` outside `try`)
 * do not trigger on documentation/prompt text inside strings.
 */
function maskNonCodeLiterals(src) {
  const code = stripJsComments(src);
  const out = [];
  const len = code.length;
  let i = 0;
  let prevToken = '';
  const tplBraceStack = [];
  const isIdentChar = (c) => /[A-Za-z0-9_$]/.test(c);

  while (i < len) {
    const ch = code[i];

    if (ch === '\'' || ch === '"') {
      const quote = ch;
      out.push(quote);
      i++;
      while (i < len) {
        const c = code[i];
        i++;
        if (c === '\\' && i < len) {
          out.push(' ', code[i] === '\n' ? '\n' : ' ');
          i++;
          continue;
        }
        if (c === quote) {
          out.push(quote);
          break;
        }
        out.push(c === '\n' ? '\n' : ' ');
      }
      prevToken = 'STR';
      continue;
    }

    if (ch === '`') {
      out.push('`');
      i++;
      while (i < len) {
        const c = code[i];
        if (c === '\\' && i + 1 < len) {
          out.push(' ', code[i + 1] === '\n' ? '\n' : ' ');
          i += 2;
          continue;
        }
        if (c === '$' && code[i + 1] === '{') {
          out.push('$', '{');
          i += 2;
          tplBraceStack.push(0);
          prevToken = '{';
          break;
        }
        i++;
        if (c === '`') {
          out.push('`');
          prevToken = 'TPL';
          break;
        }
        out.push(c === '\n' ? '\n' : ' ');
      }
      continue;
    }

    if (ch === '}' && tplBraceStack.length > 0) {
      const depth = tplBraceStack[tplBraceStack.length - 1];
      if (depth === 0) {
        tplBraceStack.pop();
        out.push('}');
        i++;
        while (i < len) {
          const c = code[i];
          if (c === '\\' && i + 1 < len) {
            out.push(' ', code[i + 1] === '\n' ? '\n' : ' ');
            i += 2;
            continue;
          }
          if (c === '$' && code[i + 1] === '{') {
            out.push('$', '{');
            i += 2;
            tplBraceStack.push(0);
            prevToken = '{';
            break;
          }
          i++;
          if (c === '`') {
            out.push('`');
            prevToken = 'TPL';
            break;
          }
          out.push(c === '\n' ? '\n' : ' ');
        }
        continue;
      } else {
        tplBraceStack[tplBraceStack.length - 1] = depth - 1;
      }
    } else if (ch === '{' && tplBraceStack.length > 0) {
      tplBraceStack[tplBraceStack.length - 1]++;
    }

    if (ch === '/' && canPrecedeRegex(prevToken)) {
      out.push('/');
      i++;
      let inClass = false;
      while (i < len) {
        const c = code[i];
        i++;
        if (c === '\\' && i < len) {
          out.push(' ', code[i] === '\n' ? '\n' : ' ');
          i++;
          continue;
        }
        if (c === '[') inClass = true;
        else if (c === ']') inClass = false;
        else if (c === '/' && !inClass) {
          out.push('/');
          break;
        } else if (c === '\n') {
          out.push('\n');
          break;
        }
        out.push(' ');
      }
      while (i < len && /[a-z]/i.test(code[i])) {
        out.push(code[i]);
        i++;
      }
      prevToken = 'REGEX';
      continue;
    }

    if (isIdentChar(ch)) {
      const start = i;
      while (i < len && isIdentChar(code[i])) {
        out.push(code[i]);
        i++;
      }
      prevToken = code.slice(start, i);
      continue;
    }

    out.push(ch);
    if (!/\s/.test(ch)) prevToken = ch;
    i++;
  }

  return out.join('');
}

function lineNumberAt(text, index) {
  let line = 1;
  for (let i = 0; i < index; i++) {
    if (text[i] === '\n') line++;
  }
  return line;
}

/**
 * Find occurrences of `window.top.` or `localStorage.` in masked JS code
 * that are NOT lexically enclosed inside any `try { ... }` block.
 */
function findUntriedHostAccesses(maskedCode) {
  const violations = [];
  const braceStack = []; // each entry: 'try' | 'other'
  let tryDepth = 0;
  let pendingTry = false;

  const len = maskedCode.length;
  let i = 0;
  const isIdentChar = (c) => /[A-Za-z0-9_$]/.test(c);

  while (i < len) {
    const ch = maskedCode[i];

    if (ch === '{') {
      if (pendingTry) {
        braceStack.push('try');
        tryDepth++;
        pendingTry = false;
      } else {
        braceStack.push('other');
      }
      i++;
      continue;
    }

    if (ch === '}') {
      const top = braceStack.pop();
      if (top === 'try') tryDepth--;
      pendingTry = false;
      i++;
      continue;
    }

    if (isIdentChar(ch)) {
      const start = i;
      while (i < len && isIdentChar(maskedCode[i])) i++;
      const ident = maskedCode.slice(start, i);

      if (ident === 'try') {
        // Check next non-whitespace char is '{'
        let j = i;
        while (j < len && /\s/.test(maskedCode[j])) j++;
        if (maskedCode[j] === '{') {
          pendingTry = true;
        }
        continue;
      }

      pendingTry = false;

      if (tryDepth === 0) {
        if (ident === 'window') {
          const rest = maskedCode.slice(i);
          if (/^\s*\.\s*top\s*\./.test(rest)) {
            violations.push({
              token: 'window.top.',
              line: lineNumberAt(maskedCode, start)
            });
          }
        } else if (ident === 'localStorage') {
          // Ensure it's not a property access like `foo.localStorage.` unless it's `window.localStorage.`
          let k = start - 1;
          while (k >= 0 && /\s/.test(maskedCode[k])) k--;
          const isPropAccess = k >= 0 && maskedCode[k] === '.';
          const rest = maskedCode.slice(i);
          if (!isPropAccess && /^\s*\./.test(rest)) {
            violations.push({
              token: 'localStorage.',
              line: lineNumberAt(maskedCode, start)
            });
          }
        }
      }
      continue;
    }

    if (!/\s/.test(ch)) {
      pendingTry = false;
    }
    i++;
  }

  return violations;
}

function readRealSource(relPath) {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
}

function findPatternViolations(relPaths, rules, { maskStrings = false } = {}) {
  const hits = [];
  for (const relPath of relPaths) {
    const raw = readRealSource(relPath);
    const scanned = maskStrings ? maskNonCodeLiterals(raw) : stripJsComments(raw);
    for (const { label, regex } of rules) {
      const re = new RegExp(regex.source, regex.flags.includes('g') ? regex.flags : `${regex.flags}g`);
      let m;
      while ((m = re.exec(scanned)) !== null) {
        hits.push(`${relPath}:${lineNumberAt(scanned, m.index)} [${label}] -> "${m[0]}"`);
      }
    }
  }
  return hits;
}

// ============================================================================
// Suite 1: Theater Unidirectional Dependency Redline
// ============================================================================
describe('arch-guard: theater unidirectional dependency', () => {
  const SYMBOLS_01 = ['COMBAT_VFX_EXT', 'MVU_COMBAT_PARSER', 'COMBAT_MODULE'];
  const SYMBOLS_03 = [
    'NONCOMBAT_THEATER_PACK',
    'CHARACTER_MODULE',
    'CHECK_MODULE',
    'LOOT_MODULE',
    'VIGNETTE_MODULE',
    'MVU_CHARACTER_PARSER',
    'MVU_NONCOMBAT_PARSER',
    'MVU_NONCOMBAT_ACTOR_HELPER'
  ];
  const SYMBOLS_04 = [
    'MVU_WORKSHOP_TEMPLATE',
    'MVU_DIALOG',
    'CQ_FREE_DRAW_STUDIO',
    'MVU_WORKSHOP_FRONTEND'
  ];
  const SYMBOLS_05 = ['MVU_THEATER_ASSEMBLY', '__MVU_MONO_THEATER__'];

  const makeSymbolRules = (symbols) =>
    symbols.map((sym) => ({
      label: `forbidden upward ref ${sym}`,
      regex: new RegExp(`\\b${sym}\\b`)
    }));

  it('00-shared-atomic-kernel must not reference 01 / 03 / 04 / 05', () => {
    assert.ok(SOURCE_GROUPS['00'].length > 0);
    const hits = findPatternViolations(
      SOURCE_GROUPS['00'],
      makeSymbolRules([...SYMBOLS_01, ...SYMBOLS_03, ...SYMBOLS_04, ...SYMBOLS_05]),
      { maskStrings: true }
    );
    assert.deepEqual(hits, [], `00 upward dependency violation:\n${hits.join('\n')}`);
  });

  it('02-paint-engine must not reference 01 / 03 / 04 / 05', () => {
    assert.ok(SOURCE_GROUPS['02'].length > 0);
    const hits = findPatternViolations(
      SOURCE_GROUPS['02'],
      makeSymbolRules([...SYMBOLS_01, ...SYMBOLS_03, ...SYMBOLS_04, ...SYMBOLS_05]),
      { maskStrings: true }
    );
    assert.deepEqual(hits, [], `02 upward dependency violation:\n${hits.join('\n')}`);
  });

  it('01-combat and 03-noncombat-theater must not reference 04 / 05', () => {
    const files = [...SOURCE_GROUPS['01'], ...SOURCE_GROUPS['03']];
    assert.ok(files.length > 0);
    const hits = findPatternViolations(
      files,
      makeSymbolRules([...SYMBOLS_04, ...SYMBOLS_05]),
      { maskStrings: true }
    );
    assert.deepEqual(hits, [], `01/03 upward dependency violation:\n${hits.join('\n')}`);
  });
});

// ============================================================================
// Suite 2: 00 / 01 / 02 / 03 Zero Frontend UI/DOM Coupling Redline
// ============================================================================
describe('arch-guard: 00/01/02/03 zero frontend UI/DOM coupling', () => {
  const zeroUiFiles = [
    ...SOURCE_GROUPS['00'],
    ...SOURCE_GROUPS['01'],
    ...SOURCE_GROUPS['02'],
    ...SOURCE_GROUPS['03']
  ];

  it('forbids innerHTML/outerHTML/insertAdjacentHTML/querySelector/getElementById/shadowRoot/<style in 00/01/02/03 (offscreen canvas allowed)', () => {
    assert.ok(zeroUiFiles.length > 0);
    const codeRules = [
      { label: 'innerHTML', regex: /\binnerHTML\b/ },
      { label: 'outerHTML', regex: /\bouterHTML\b/ },
      { label: 'insertAdjacentHTML', regex: /\binsertAdjacentHTML\b/ },
      { label: 'querySelector', regex: /\bquerySelector(?:All)?\b/ },
      { label: 'getElementById', regex: /\bgetElementById\b/ },
      { label: 'shadowRoot', regex: /\bshadowRoot\b/ }
    ];
    const stringAwareRules = [
      { label: '<style', regex: /<style\b/i }
    ];

    const hits = [
      ...findPatternViolations(zeroUiFiles, codeRules, { maskStrings: true }),
      ...findPatternViolations(zeroUiFiles, stringAwareRules, { maskStrings: false })
    ];
    assert.deepEqual(hits, [], `00/01/02/03 UI/DOM coupling violation:\n${hits.join('\n')}`);
  });
});

// ============================================================================
// Suite 3: render Read-Only Redline
// ============================================================================
describe('arch-guard: render script read-only stat_data boundary', () => {
  it('render must never write stat_data or call patchChatVars', () => {
    assert.ok(SOURCE_GROUPS.render.length > 0);
    const rules = [
      { label: 'patchChatVars', regex: /\bpatchChatVars\b/ },
      { label: 'dot stat_data write', regex: /\.stat_data\s*=(?!=)/ },
      { label: 'bracket stat_data write', regex: /\[['"`]stat_data['"`]\]\s*=(?!=)/ },
      { label: 'delete stat_data', regex: /\bdelete\s+[^\n;]*\bstat_data\b/ },
      { label: 'replaceVariables call', regex: /\breplaceVariables\s*\(/ },
      { label: 'updateVariablesWith call', regex: /\bupdateVariablesWith\s*\(/ }
    ];
    const hits = findPatternViolations(SOURCE_GROUPS.render, rules, { maskStrings: true });
    assert.deepEqual(hits, [], `render read-only violation:\n${hits.join('\n')}`);
  });
});

// ============================================================================
// Suite 4: Repo-Wide Security & Mobile Static Redlines
// ============================================================================
describe('arch-guard: repo-wide security and mobile static redlines', () => {
  it('forbids eval(, new Function, srcdoc, javascript:, and backdrop-filter across all real sources', () => {
    assert.ok(ALL_REAL_SOURCE_FILES.length > 0);
    const codeOnlyRules = [
      { label: 'eval(', regex: /\beval\s*\(/ },
      { label: 'new Function', regex: /\bnew\s+Function\b/ }
    ];
    const templateAwareRules = [
      { label: 'srcdoc', regex: /\bsrcdoc\b/i },
      { label: 'javascript:', regex: /\bjavascript\s*:/i },
      { label: 'backdrop-filter', regex: /\bbackdrop-filter\b/i }
    ];
    const hits = [
      ...findPatternViolations(ALL_REAL_SOURCE_FILES, codeOnlyRules, { maskStrings: true }),
      ...findPatternViolations(ALL_REAL_SOURCE_FILES, templateAwareRules, { maskStrings: false })
    ];
    assert.deepEqual(hits, [], `security/mobile redline violation:\n${hits.join('\n')}`);
  });

  it('forbids bare window.top. or localStorage. accesses not enclosed in a try block', () => {
    const hits = [];
    for (const relPath of ALL_REAL_SOURCE_FILES) {
      const masked = maskNonCodeLiterals(readRealSource(relPath));
      const bad = findUntriedHostAccesses(masked);
      for (const item of bad) {
        hits.push(`${relPath}:${item.line} [untried ${item.token}]`);
      }
    }
    assert.deepEqual(hits, [], `untried host access violation:\n${hits.join('\n')}`);
  });

  it('requires every real source file using 100vh to also include 100dvh', () => {
    const hits = [];
    for (const relPath of ALL_REAL_SOURCE_FILES) {
      const stripped = stripJsComments(readRealSource(relPath));
      if (/\b100vh\b/i.test(stripped) && !/\b100dvh\b/i.test(stripped)) {
        hits.push(`${relPath} [100vh without 100dvh]`);
      }
    }
    assert.deepEqual(hits, [], `mobile viewport redline violation:\n${hits.join('\n')}`);
  });
});
