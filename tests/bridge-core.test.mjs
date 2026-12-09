import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const KERNEL_PATH = path.join(REPO_ROOT, 'theater-workshop/00-shared-atomic-kernel.js');
const KERNEL_SRC = fs.readFileSync(KERNEL_PATH, 'utf8');
const toPlain = (v) => structuredClone(v);

function createMockStorage(initial = {}) {
  const map = new Map(Object.entries(initial).map(([k, v]) => [String(k), String(v)]));
  return {
    map,
    get length() { return map.size; },
    key(i) { return [...map.keys()][i] ?? null; },
    getItem(k) { return map.has(String(k)) ? map.get(String(k)) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(String(k)); },
    clear() { map.clear(); }
  };
}

function createMockOffscreenCanvas(w = 16, h = 16) {
  const ctx = {
    imageSmoothingEnabled: false,
    putCalls: [],
    createImageData(iw, ih) {
      return { width: iw, height: ih, data: new Uint8ClampedArray(iw * ih * 4) };
    },
    putImageData(imgData, x, y) {
      ctx.putCalls.push({ width: imgData.width, height: imgData.height, x, y });
    }
  };
  return {
    width: w,
    height: h,
    getContext(type) { return type === '2d' ? ctx : null; },
    _ctx: ctx
  };
}

function createBridgeEnv({ initialStorage = {}, withCore = true, withEngine = false } = {}) {
  const storage = createMockStorage(initialStorage);
  const winListeners = new Map();
  const dispatchedEvents = [];
  const backupKeys = [];
  let coreRef = withCore
    ? {
        registerBackupKey(k) { backupKeys.push(k); }
      }
    : null;

  class MockCustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.detail = init.detail;
    }
  }

  const hostDoc = {
    createElement(tag) {
      if (String(tag).toLowerCase() === 'canvas') return createMockOffscreenCanvas();
      return { tagName: String(tag).toUpperCase(), style: {} };
    }
  };

  const hostWin = {
    document: hostDoc,
    localStorage: storage,
    CustomEvent: MockCustomEvent,
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      winListeners.get(type)?.delete(fn);
    },
    dispatchEvent(ev) {
      dispatchedEvents.push(ev);
      const list = [...(winListeners.get(ev.type) || [])];
      for (const fn of list) fn(ev);
      return true;
    }
  };
  hostWin.window = hostWin;
  hostWin.top = hostWin;
  hostWin.parent = hostWin;
  if (coreRef) hostWin.__MVU_CORE__ = coreRef;

  const engineStats = {
    renderCalls: [],
    clearCacheCalls: 0,
    disposeCalls: 0,
    sampleAnimationCalls: [],
    samplePoseCalls: []
  };

  if (withEngine) {
    hostWin.CQPixelEngine = {
      createRenderer() {
        return {
          renderToBuffer(posed, opts) {
            engineStats.renderCalls.push({ posed, opts });
            const w = 16;
            const h = 16;
            return {
              width: w,
              height: h,
              data: new Uint8ClampedArray(w * h * 4).fill(200),
              bbox: { minX: 2, maxX: 13, minY: 1, maxY: 14 }
            };
          },
          clearCache() { engineStats.clearCacheCalls++; },
          dispose() { engineStats.disposeCalls++; }
        };
      },
      sampleAnimation(rig, phase, prog) {
        engineStats.sampleAnimationCalls.push({ phase, prog });
        return rig;
      },
      samplePose(rig, tSec, mode) {
        engineStats.samplePoseCalls.push({ tSec, mode });
        return rig;
      },
      computeFrameCacheKey(_posed, opts) {
        return `p${opts.pixelScale}_${opts.outlineMode}_${opts.paletteOverride ? 'ov' : 'base'}`;
      }
    };
  }

  const sandbox = {
    window: hostWin,
    document: hostDoc,
    CustomEvent: MockCustomEvent,
    console: { log() {}, warn() {}, error() {} },
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval
  };
  vm.createContext(sandbox);
  const exportsObj = vm.runInContext(
    `${KERNEL_SRC}\n;({ MONO_KERNEL, ATOMIC_UTILS, WORLD_ADAPTERS, MVU_ASSET_BRIDGE });`,
    sandbox,
    { filename: KERNEL_PATH }
  );

  return {
    ...exportsObj,
    bridge: exportsObj.MVU_ASSET_BRIDGE,
    adapters: exportsObj.WORLD_ADAPTERS,
    kernel: exportsObj.MONO_KERNEL,
    hostWin,
    storage,
    winListeners,
    dispatchedEvents,
    backupKeys,
    engineStats,
    listenerCount(type) { return winListeners.get(type)?.size || 0; }
  };
}

function makeRig(extra = {}) {
  return {
    stageW: 32,
    stageH: 32,
    palette: { body: '#48b8dc', trim: '#e6b245' },
    parts: [{ id: 'torso', pixels: [[0, 0, 'body']] }],
    ...extra
  };
}

describe('MVU_ASSET_BRIDGE (00-shared-atomic-kernel.js)', () => {
  describe('compileSafeRegex & storage helpers', () => {
    it('compiles valid regexes, falls back safely on ReDoS / syntax errors, and caps length', () => {
      const { bridge } = createBridgeEnv();

      assert.equal(bridge.compileSafeRegex(''), null);
      assert.equal(bridge.compileSafeRegex('   '), null);

      const isRegExp = (v) => Object.prototype.toString.call(v) === '[object RegExp]';
      const normal = bridge.compileSafeRegex('圣剑|Excalibur');
      assert.ok(isRegExp(normal));
      assert.equal(normal.test('手持圣剑'), true);
      assert.equal(normal.test('EXCALIBUR'), true);

      // ReDoS nested quantifier falls back to escaped literal matching
      const redos = bridge.compileSafeRegex('(a+)+$|foo');
      assert.ok(isRegExp(redos));
      assert.equal(redos.test('aaaaaaaaaaaaaaaaaaaaaaaaaa!'), false);
      assert.equal(redos.test('literal foo here'), true);

      // Broken regex syntax falls back to literal alternation
      const broken = bridge.compileSafeRegex('[unclosed|焰刃');
      assert.ok(isRegExp(broken));
      assert.equal(broken.test('装备[unclosed'), true);
      assert.equal(broken.test('挥舞焰刃'), true);

      // Length cap at 160 chars
      const longPattern = 'a'.repeat(200);
      const capped = bridge.compileSafeRegex(longPattern);
      assert.ok(isRegExp(capped));
      assert.equal(capped.source.length, 160);
    });

    it('reads/writes localStorage safely and tolerates throwing storage', () => {
      const { bridge, hostWin } = createBridgeEnv();
      assert.equal(bridge.readStorageItem('missing_key'), null);
      assert.equal(bridge.writeStorageItem('k1', 'v1'), true);
      assert.equal(bridge.readStorageItem('k1'), 'v1');

      hostWin.localStorage = {
        getItem() { throw new Error('denied'); },
        setItem() { throw new Error('quota'); }
      };
      assert.equal(bridge.readStorageItem('k1'), null);
      assert.equal(bridge.writeStorageItem('k1', 'v2'), false);
    });
  });

  describe('World Pack CRUD, compilation & WORLD_ADAPTERS mount', () => {
    it('normalizes array and dict slots and clones deeply', () => {
      const { bridge } = createBridgeEnv();
      const src = {
        id: 'cyber_pack',
        name: '赛博世界包',
        palettePatch: { GOLD: { mid: '#ffd700' } },
        items: [{ id: 'stim', name: '注射剂' }],
        weaponVariants: { mono_blade: { label: '单分子刃', parentWeaponKey: 'blade_sword' } },
        vfx: [{ id: 'arc_slash', label: '电弧斩', role: 'trajectory' }]
      };
      const norm = bridge.normalizeWorldPack(src);
      assert.equal(norm.schema, 'MVU_WORLD_PACK_V2');
      assert.equal(norm.packId, 'cyber_pack');
      assert.equal(norm.label, '赛博世界包');
      assert.equal(norm.enabled, true);
      assert.equal(norm.items.stim.name, '注射剂');
      assert.equal(norm.weaponVariants.mono_blade.id, 'mono_blade');
      assert.equal(norm.vfx.arc_slash.role, 'trajectory');

      // Mutating original does not affect normalized copy
      src.palettePatch.GOLD.mid = '#000000';
      assert.equal(norm.palettePatch.GOLD.mid, '#ffd700');
    });

    it('creates, upserts entries, compiles trajectories/materials/items, toggles enabled, and deletes with cascade', () => {
      const { bridge, adapters, storage, dispatchedEvents } = createBridgeEnv();
      const packEvents = [];
      const unsub = bridge.onPackChanged((d) => packEvents.push(d));

      const created = bridge.createWorldPack('wuxia_pack', {
        label: '武侠资产包',
        description: '测试自定义世界观',
        enabled: true
      });
      assert.equal(created.packId, 'wuxia_pack');
      assert.equal(packEvents.at(-1).action, 'upsert');
      assert.equal(dispatchedEvents.at(-1).type, bridge.EVENT_PACK_CHANGED);

      // Stored in localStorage
      const savedRaw = JSON.parse(storage.getItem(bridge.STORAGE_KEY_PACKS));
      assert.ok(savedRaw.wuxia_pack);

      // Invalid upserts return null
      assert.equal(bridge.upsertPackEntry('', 'items', { id: 'x' }), null);
      assert.equal(bridge.upsertPackEntry('wuxia_pack', 'invalid_slot', { id: 'x' }), null);
      assert.equal(bridge.upsertPackEntry('wuxia_pack', 'items', null), null);

      // Upsert item, weaponVariant (autoRoute), trajectory VFX, material_overlay VFX
      bridge.upsertPackEntry('wuxia_pack', 'items', {
        id: 'jade_pill',
        name: '九转还魂丹',
        mode: 'heal',
        matchRegex: '还魂丹|续命丸',
        rig: makeRig()
      });
      bridge.upsertPackEntry('wuxia_pack', 'weaponVariants', {
        id: 'qinggang',
        label: '青釭剑',
        parentWeaponKey: 'blade_sword',
        autoRoute: true,
        matchRegex: '青釭'
      });
      bridge.upsertPackEntry('wuxia_pack', 'vfx', {
        id: 'sword_qi',
        label: '剑气纵横',
        role: 'trajectory',
        matchRegex: '剑气'
      });
      bridge.upsertPackEntry('wuxia_pack', 'vfx', {
        id: 'ink_aura',
        label: '水墨余韵',
        role: 'material_overlay',
        matchRegex: '墨韵',
        toneKey: 'CYAN'
      });

      const list = bridge.listWorldPacks();
      assert.equal(list.length, 1);
      assert.deepEqual(toPlain(list[0].counts), { items: 1, weaponVariants: 1, vfx: 2 });

      // Compiled pack is mounted in WORLD_ADAPTERS
      const mounted = adapters.getEnabledPacks().find((p) => p.id === 'wuxia_pack');
      assert.ok(mounted);
      assert.equal(mounted.isCustomAssetPack, true);
      assert.deepEqual(toPlain(mounted.allowedTrajectories), ['vfx_sword_qi']);
      assert.deepEqual(toPlain(mounted.allowedMaterials), ['mat_ink_aura']);
      assert.equal(mounted.semanticRules.length, 3); // 2 vfx + 1 autoRoute weaponVariant

      // Item resolver matches compiled regex
      const itemAction = mounted.resolveItemAction({ mode: 'buff' }, '服下九转还魂丹');
      assert.equal(itemAction.customIconId, 'jade_pill');
      assert.equal(itemAction.customPackId, 'wuxia_pack');
      assert.equal(itemAction.mode, 'heal');
      assert.equal(mounted.resolveItemAction({ mode: 'buff' }, '普通药水'), undefined);

      // Custom trajectory & material are registered in WORLD_ADAPTERS
      const traj = adapters.getCustomTrajectory('vfx_sword_qi');
      assert.ok(traj);
      const overlayCtx = { vfxOverlays: [], fx: {}, actP: 0.5, preP: 0, beat: 1, pal: {}, tone: {}, sc: 1 };
      traj.draw(null, overlayCtx);
      assert.equal(overlayCtx.vfxOverlays.length, 1);
      assert.equal(overlayCtx.vfxOverlays[0].vfx.id, 'sword_qi');

      const mat = adapters.getCustomMaterial('mat_ink_aura');
      assert.ok(mat);
      assert.equal(mat.toneKey, 'CYAN');

      // Disable & re-enable pack
      assert.equal(bridge.setWorldPackEnabled('wuxia_pack', false), true);
      assert.equal(bridge.getWorldPack('wuxia_pack').enabled, false);
      assert.equal(adapters.getEnabledPackIds().includes('wuxia_pack'), false);
      assert.equal(bridge.setWorldPackEnabled('wuxia_pack', true), true);
      assert.equal(adapters.getEnabledPackIds().includes('wuxia_pack'), true);
      assert.equal(bridge.setWorldPackEnabled('nonexistent', true), false);

      // Remove entry
      assert.equal(bridge.removePackEntry('wuxia_pack', 'items', 'jade_pill'), true);
      assert.equal(bridge.removePackEntry('wuxia_pack', 'items', 'jade_pill'), false);
      assert.equal(bridge.getWorldPack('wuxia_pack').items.jade_pill, undefined);
      assert.equal(packEvents.at(-1).removed, true);

      // Delete pack cascades to WORLD_ADAPTERS (unregister + custom traj/mat cleanup)
      assert.equal(bridge.deleteWorldPack('wuxia_pack'), true);
      assert.equal(bridge.deleteWorldPack('wuxia_pack'), false);
      assert.equal(bridge.getWorldPack('wuxia_pack'), null);
      assert.equal(adapters.list().some((p) => p.id === 'wuxia_pack'), false);
      assert.equal(adapters.getCustomTrajectory('vfx_sword_qi'), null);
      assert.equal(adapters.getCustomMaterial('mat_ink_aura'), null);
      assert.equal(packEvents.at(-1).action, 'delete');

      unsub();
    });

    it('imports world packs with merge vs replace modes and autoEnable override', () => {
      const { bridge, adapters } = createBridgeEnv();
      bridge.createWorldPack('p1', { label: '原包', enabled: false });
      bridge.upsertPackEntry('p1', 'items', { id: 'old_item', name: '旧道具' });

      // Merge mode preserves existing items and adds new ones
      const merged = bridge.importWorldPack(
        { packId: 'p1', label: '合并包', items: [{ id: 'new_item', name: '新道具' }] },
        { mergeMode: 'merge', autoEnable: true }
      );
      assert.equal(merged.enabled, true);
      assert.ok(merged.items.old_item);
      assert.ok(merged.items.new_item);
      assert.equal(adapters.getEnabledPackIds().includes('p1'), true);

      // Replace mode discards old entries
      const replaced = bridge.importWorldPack(
        { packId: 'p1', label: '覆盖包', items: [{ id: 'only_item', name: '唯一道具' }] },
        { mergeMode: 'replace', autoEnable: false }
      );
      assert.equal(replaced.enabled, false);
      assert.equal(replaced.items.old_item, undefined);
      assert.equal(replaced.items.new_item, undefined);
      assert.ok(replaced.items.only_item);
      assert.equal(adapters.getEnabledPackIds().includes('p1'), false);

      // Export returns deep clone
      const exported = bridge.exportWorldPack('p1');
      exported.label = 'MUTATED';
      assert.equal(bridge.getWorldPack('p1').label, '覆盖包');
    });
  });

  describe('Sprite Token CRUD, scope isolation & alias resolution', () => {
    it('saves, resolves by scope/alias/camp-suffix, isolates scopes, and cleans up on remove', () => {
      const { bridge, hostWin, storage, dispatchedEvents } = createBridgeEnv();
      const spriteEvents = [];
      const unsub = bridge.onSpriteChanged((d) => spriteEvents.push(d));

      // Rejects invalid inputs
      assert.equal(bridge.saveSpriteToken('', { rig: makeRig() }), null);
      assert.equal(bridge.saveSpriteToken('无骨架', { rig: null }), null);

      // Global token with camp suffix in name and duplicate/suffixed aliases
      const globalRec = bridge.saveSpriteToken('艾琳 (友方)', {
        rig: makeRig({ tag: 'global_erin' }),
        aliases: ['艾琳', '白银骑士（友方）', '白银骑士', 'Erin'],
        meta: { role: 'knight', camp: 'ally' }
      });
      assert.equal(globalRec.name, '艾琳');
      assert.equal(globalRec.scopeId, 'global');
      assert.deepEqual(toPlain(globalRec.aliases), ['白银骑士', 'Erin']);
      assert.equal(spriteEvents.at(-1).action, 'upsert');
      assert.equal(dispatchedEvents.at(-1).type, bridge.EVENT_SPRITE_CHANGED);

      // Scoped token with same name in chat_alpha
      bridge.saveSpriteToken('艾琳', {
        scopeId: 'chat_alpha',
        rig: makeRig({ tag: 'alpha_erin' }),
        aliases: ['圣女艾琳'],
        meta: { role: 'saint', camp: 'ally' }
      });

      // Scoped-only token in chat_beta
      bridge.saveSpriteToken('卡洛斯', {
        scopeId: 'chat_beta',
        rig: makeRig({ tag: 'beta_carlos' }),
        aliases: ['黑刃']
      });

      // Scoped lookup prefers scoped entry over global
      const hitAlpha = bridge.resolveSpriteToken('艾琳 (敌方)', { scopeId: 'chat_alpha' });
      assert.equal(hitAlpha.scopeId, 'chat_alpha');
      assert.equal(hitAlpha.rig.tag, 'alpha_erin');

      // Exact alias in scope
      const hitAlphaAlias = bridge.resolveSpriteToken('圣女艾琳', { scopeId: 'chat_alpha' });
      assert.equal(hitAlphaAlias.rig.tag, 'alpha_erin');

      // Fallback to global when scope has no match
      const hitFallback = bridge.resolveSpriteToken('Erin', { scopeId: 'chat_beta' });
      assert.equal(hitFallback.scopeId, 'global');
      assert.equal(hitFallback.rig.tag, 'global_erin');

      // Disabling global fallback returns null
      assert.equal(
        bridge.resolveSpriteToken('Erin', { scopeId: 'chat_beta', allowGlobalFallback: false }),
        null
      );

      // Strict scope isolation: chat_alpha and global cannot see chat_beta's token or alias
      assert.equal(bridge.resolveSpriteToken('卡洛斯', { scopeId: 'chat_alpha' }), null);
      assert.equal(bridge.resolveSpriteToken('黑刃', { scopeId: 'chat_alpha' }), null);
      assert.equal(bridge.resolveSpriteToken('卡洛斯'), null);
      assert.equal(bridge.resolveSpriteToken('黑刃', { scopeId: 'chat_beta' }).rig.tag, 'beta_carlos');

      // bank.resolve delegates to resolveSpriteToken
      const bank = hostWin.__MVU_SPRITE_BANK__;
      assert.equal(typeof bank.resolve, 'function');
      assert.equal(bank.resolve('白银骑士').rig.tag, 'global_erin');

      // Corrupted bank entry is ignored safely
      bank.set('corrupt_char', { schema: 'OLD_V1', drawSprite: () => {} });
      assert.equal(bridge.resolveSpriteToken('corrupt_char'), null);

      // listSpriteTokens filtering
      assert.equal(bridge.listSpriteTokens().length, 3);
      assert.equal(bridge.listSpriteTokens('global').length, 1);
      assert.equal(bridge.listSpriteTokens('chat_alpha').length, 1);
      assert.equal(bridge.listSpriteTokens('chat_beta')[0].name, '卡洛斯');

      // Remove cleans store, bank, aliases, and storage
      assert.equal(bridge.removeSpriteToken('艾琳 (友方)', 'chat_alpha'), true);
      assert.equal(bridge.removeSpriteToken('艾琳', 'chat_alpha'), false);
      assert.equal(bridge.resolveSpriteToken('圣女艾琳', { scopeId: 'chat_alpha' }), null);
      // Now chat_alpha falls back to global 艾琳
      assert.equal(bridge.resolveSpriteToken('艾琳', { scopeId: 'chat_alpha' }).rig.tag, 'global_erin');

      const persisted = JSON.parse(storage.getItem(bridge.STORAGE_KEY_SPRITES));
      assert.equal(persisted['chat_alpha::艾琳'], undefined);
      assert.ok(persisted['艾琳']);
      assert.ok(persisted['chat_beta::卡洛斯']);

      unsub();
    });

    it('renders runtime sprite via CQPixelEngine and clears/disposes renderer cache on remove/destroy', () => {
      const { bridge, engineStats } = createBridgeEnv({ withEngine: true });
      bridge.saveSpriteToken('勇者', { rig: makeRig() });
      const entry = bridge.resolveSpriteToken('勇者');
      assert.ok(entry);

      const drawOps = [];
      const mainCtx = {
        imageSmoothingEnabled: true,
        save() { drawOps.push('save'); },
        restore() { drawOps.push('restore'); },
        translate(x, y) { drawOps.push(['translate', x, y]); },
        scale(sx, sy) { drawOps.push(['scale', sx, sy]); },
        drawImage(...args) { drawOps.push(['drawImage', args.length]); }
      };

      const info = entry.drawSprite(
        mainCtx,
        50,
        80,
        { K3: '#f7f1e1' },
        null,
        { phase: 'attack', progress: 0.5 },
        { flipX: true, hitFlash: true, safeRect: { x0: 0, y0: 0, x1: 120, y1: 100 } }
      );
      assert.ok(info);
      assert.equal(info.hasPixels, true);
      assert.equal(engineStats.sampleAnimationCalls.length, 1);
      assert.equal(engineStats.renderCalls.length, 1);
      assert.equal(engineStats.renderCalls[0].opts.paletteOverride.body, '#f7f1e1');
      assert.ok(drawOps.some((op) => Array.isArray(op) && op[0] === 'scale' && op[1] === -1));

      bridge.removeSpriteToken('勇者');
      assert.equal(engineStats.clearCacheCalls, 1);

      bridge.destroy();
      assert.equal(engineStats.disposeCalls, 1);
    });
  });

  describe('hydrate / destroy lifecycle, backup keys & cross-tab sync', () => {
    it('hydrates from localStorage, reconciles remote deletions via storage/suite events, and registers backup keys', () => {
      const seedPacks = {
        seed_pack: {
          schema: 'MVU_WORLD_PACK_V2',
          packId: 'seed_pack',
          label: '种子包',
          enabled: true,
          items: { potion: { id: 'potion', name: '药水' } }
        }
      };
      const seedSprites = {
        'chat_1::露娜': {
          schema: 'MVU_CHAR_TOKEN_V2',
          name: '露娜',
          scopeId: 'chat_1',
          aliases: ['月影'],
          rig: makeRig()
        }
      };

      const { bridge, adapters, hostWin, storage, backupKeys } = createBridgeEnv({
        initialStorage: {
          [ 'MVU_ASSET_WORLD_PACKS_V2' ]: JSON.stringify(seedPacks),
          [ 'MVU_ASSET_SPRITE_BANK_V2' ]: JSON.stringify(seedSprites)
        },
        withCore: false
      });

      const hydrated = bridge.hydrate(hostWin);
      assert.deepEqual(toPlain(hydrated), { packCount: 1, spriteCount: 1 });
      assert.equal(adapters.getEnabledPackIds().includes('seed_pack'), true);
      assert.ok(bridge.resolveSpriteToken('月影', { scopeId: 'chat_1' }));
      assert.equal(backupKeys.length, 0);

      // Late core ready triggers backup key registration once
      hostWin.__MVU_CORE__ = { registerBackupKey(k) { backupKeys.push(k); } };
      hostWin.dispatchEvent(new hostWin.CustomEvent('mvu:core-ready'));
      assert.deepEqual(backupKeys, [
        'MVU_ASSET_WORLD_PACKS_V2',
        'MVU_ASSET_SPRITE_BANK_V2',
        'MVU_CUSTOM_PROC_PARTS_V2'
      ]);
      // Re-firing core-ready on same core does not duplicate registrations
      hostWin.dispatchEvent(new hostWin.CustomEvent('mvu:core-ready'));
      assert.equal(backupKeys.length, 3);

      // Simulate another tab removing seed_pack and replacing sprite bank
      storage.setItem(bridge.STORAGE_KEY_PACKS, JSON.stringify({}));
      hostWin.dispatchEvent({ type: 'storage', key: bridge.STORAGE_KEY_PACKS });
      assert.equal(bridge.getWorldPack('seed_pack'), null);
      assert.equal(adapters.list().some((p) => p.id === 'seed_pack'), false);

      // Unrelated storage key does not trigger hydrate
      let hydrateCount = 0;
      const unsub = bridge.onSpriteChanged((d) => { if (d.action === 'hydrate') hydrateCount++; });
      hostWin.dispatchEvent({ type: 'storage', key: 'UNRELATED_KEY' });
      assert.equal(hydrateCount, 0);

      // Suite config import with unrelated keys is skipped; matching key re-hydrates
      hostWin.dispatchEvent(new hostWin.CustomEvent('mvu:suite-config-imported', { detail: { keys: ['OTHER'] } }));
      assert.equal(hydrateCount, 0);

      storage.setItem(bridge.STORAGE_KEY_SPRITES, JSON.stringify({}));
      hostWin.dispatchEvent(
        new hostWin.CustomEvent('mvu:suite-config-imported', { detail: { keys: [bridge.STORAGE_KEY_SPRITES] } })
      );
      assert.equal(hydrateCount, 1);
      assert.equal(bridge.resolveSpriteToken('露娜', { scopeId: 'chat_1' }), null);
      unsub();
    });

    it('leaves zero listeners, zero callbacks, and zero post-destroy reactions after destroy()', () => {
      const { bridge, hostWin, storage, listenerCount } = createBridgeEnv({ withCore: false });
      const received = [];
      bridge.onPackChanged((d) => received.push(['pack', d]));
      bridge.onSpriteChanged((d) => received.push(['sprite', d]));

      bridge.hydrate(hostWin);
      assert.equal(listenerCount('storage'), 1);
      assert.equal(listenerCount('mvu:suite-config-imported'), 1);
      assert.equal(listenerCount('mvu:core-ready'), 1);
      assert.equal(received.length, 2);

      bridge.destroy();

      assert.equal(listenerCount('storage'), 0);
      assert.equal(listenerCount('mvu:suite-config-imported'), 0);
      assert.equal(listenerCount('mvu:core-ready'), 0);

      // Post-destroy events and mutations must not invoke cleared listeners or late core registration
      const lateKeys = [];
      hostWin.__MVU_CORE__ = { registerBackupKey(k) { lateKeys.push(k); } };
      storage.setItem(bridge.STORAGE_KEY_PACKS, JSON.stringify({ ghost: { packId: 'ghost', label: '幽灵包' } }));
      hostWin.dispatchEvent({ type: 'storage', key: bridge.STORAGE_KEY_PACKS });
      hostWin.dispatchEvent(new hostWin.CustomEvent('mvu:suite-config-imported', { detail: {} }));
      hostWin.dispatchEvent(new hostWin.CustomEvent('mvu:core-ready'));

      assert.equal(lateKeys.length, 0);
      assert.equal(bridge.getWorldPack('ghost'), null);
      assert.equal(received.length, 2);
    });
  });
});
