import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, '..', '..');

const KERNEL_REL_PATH = 'theater-workshop/00-shared-atomic-kernel.js';

/**
 * 在隔离 vm 上下文中按序加载 00-shared-atomic-kernel.js 及指定拆包源码，
 * 并显式提取顶层 const 符号（零 DOM、零定时器、无全局污染）。
 *
 * @param {string[]} relPaths 相对于仓库根目录的 JS 源码路径列表
 * @param {string[]} exportNames 需要提取的顶层符号名列表
 * @returns {Record<string, any>}
 */
export function loadTheaterModules(relPaths = [], exportNames = []) {
  const orderedPaths = [KERNEL_REL_PATH];
  for (const rel of relPaths) {
    if (rel && !orderedPaths.includes(rel)) orderedPaths.push(rel);
  }

  const context = vm.createContext({
    console
  });

  for (const rel of orderedPaths) {
    const absPath = path.resolve(REPO_ROOT, rel);
    const code = fs.readFileSync(absPath, 'utf8');
    vm.runInContext(code, context, { filename: absPath });
  }

  const names = Array.from(new Set([
    'MONO_KERNEL',
    'ATOMIC_UTILS',
    'WORLD_ADAPTERS',
    ...exportNames
  ]));

  const extractor = `({ ${names.map((n) => `${n}: (typeof ${n} !== 'undefined' ? ${n} : undefined)`).join(', ')} })`;
  return vm.runInContext(extractor, context);
}

/**
 * 将 vm 隔离域内产生的纯对象/数组克隆到宿主 realm，便于 node:assert/strict 的 deepEqual 比较。
 */
export function toPlain(value) {
  return structuredClone(value);
}
