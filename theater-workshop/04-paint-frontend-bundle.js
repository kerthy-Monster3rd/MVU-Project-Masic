// =========================================================================
// MVU 04_paint_frontend 独立模块化绘画与全剧场演出控制前端包（纯通用 1D 工作台 + 世界观道具/特效 + 5态过场与演出更换）
// 版本: v10.0.0-unified-frontend
// 前置依赖 (L1): MONO_KERNEL, ATOMIC_UTILS, WORLD_ADAPTERS, MVU_ASSET_BRIDGE
// 前置依赖 (L1.5): 02-paint-engine-bundle.js (CQPixelEngine, MVU_CHARACTER_RIG_LIB 等)
// 可选软接入 (L2): 01-combat-bundle.js (COMBAT_MODULE) + 03-noncombat-theater-bundle.js (CHARACTER_MODULE, CHECK_MODULE, LOOT_MODULE, VIGNETTE_MODULE)
// 导出符号: MVU_WORKSHOP_TEMPLATE, MVU_DIALOG, CQ_FREE_DRAW_STUDIO, MVU_WORKSHOP_FRONTEND
// 使用方式: 依次加载 00-shared-atomic-kernel.js -> (01-combat-bundle.js 可选) -> 02-paint-engine-bundle.js -> (03-noncombat-theater-bundle.js 可选) -> 04-paint-frontend-bundle.js，调用 MVU_WORKSHOP_FRONTEND.mount()
// 支持 pack_theater.js split 无损拆回 3 个前端子模块
// =========================================================================
/* ===== MODULE: 01-ui-workshop-template.js ===== */
/* ==================== UI TEMPLATE · 纯通用像素工坊视图模板 ==================== */
const MVU_WORKSHOP_TEMPLATE = Object.freeze({
  STYLE_ID: 'mvu-workshop-frontend-style',
  ROOT_ID: 'mvu-workshop-frontend-root',
  CSS: `#mvu-workshop-frontend-root {
      --k0:#0a080a;--k1:#181418;--k2:#6b5434;--k3:#f3ebd8;--panel:#141114;--panel-2:#1d181a;--sub:#a99982;
      --red-hi:#ffe0dc;--red-mid:#c44545;--gold-hi:#fff3c8;--gold-mid:#d2a34c;--gold-dark:#6e4f1c;
      --cyan-hi:#d6f2f6;--cyan-mid:#449eb0;--green-hi:#d8fae2;--green-mid:#449e68;--violet-mid:#9668cc;
      --font-serif:"Noto Serif SC","Songti SC","STSong","PMingLiU",Georgia,serif;
      --font-sans:"PingFang SC","Microsoft YaHei","Hiragino Sans GB",sans-serif;
      --font-mono:"JetBrains Mono",ui-monospace,Menlo,Consolas,monospace;
      --octo-frame:inset 0 0 0 1px #070507, inset 0 0 0 2px #7c6137, inset 0 0 0 4px #100d0f, 0 4px 0 #070507;
      --px-bevel:inset 2px 2px 0 rgba(255,244,210,0.14), inset -2px -2px 0 rgba(0,0,0,0.68);
      --px-shadow:0 3px 0 #070507;
      position:relative;width:100%;min-height:100%;color:var(--k3);
      font-family:var(--font-sans);overflow-x:clip;line-height:1.45;
      background:
        radial-gradient(ellipse 90% 38% at 50% 0%, rgba(210,163,76,0.14), transparent 64%),
        repeating-linear-gradient(0deg, rgba(255,244,214,0.012) 0px, rgba(255,244,214,0.012) 2px, transparent 2px, transparent 4px),
        #0b090b;
    }
    #mvu-workshop-frontend-root.mvu-ws-embedded { background:transparent; }
    #mvu-workshop-frontend-root, #mvu-workshop-frontend-root * { box-sizing:border-box;-webkit-tap-highlight-color:transparent;border-radius:0 !important; }
    #mvu-workshop-frontend-root *::-webkit-scrollbar { width:6px;height:6px; }
    #mvu-workshop-frontend-root *::-webkit-scrollbar-track { background:#0b090b; }
    #mvu-workshop-frontend-root *::-webkit-scrollbar-thumb { background:#4c3b24;border:1px solid #0b090b; }
    #mvu-workshop-frontend-root *::-webkit-scrollbar-thumb:hover { background:#7c6137; }
    #mvu-workshop-frontend-root .shell {
      position:relative;width:100%;max-width:520px;margin:0 auto;min-height:100dvh;
      background:#100d10;min-width:0;
      border-left:2px solid #3c2f1f;border-right:2px solid #3c2f1f;
      box-shadow:inset 1px 0 0 rgba(255,242,204,0.06), inset -1px 0 0 rgba(0,0,0,0.6), 0 0 44px rgba(0,0,0,0.88);
      padding-bottom:max(32px,env(safe-area-inset-bottom,0px));
    }
    #mvu-workshop-frontend-root.mvu-ws-embedded .shell {
      min-height:100%;
      box-shadow:inset 1px 0 0 rgba(255,242,204,0.06), inset -1px 0 0 rgba(0,0,0,0.6), 0 0 28px rgba(0,0,0,0.72);
    }
    #mvu-workshop-frontend-root .topbar {
      position:sticky;top:0;z-index:50;
      background:linear-gradient(180deg, #1d1719 0%, #120e10 100%);
      border-bottom:2px solid #7c6137;
      box-shadow:inset 0 -1px 0 #070507, 0 5px 16px rgba(0,0,0,0.72);
      padding:max(8px,env(safe-area-inset-top,0px)) 10px 8px;
      display:flex;flex-direction:column;gap:7px;
    }
    #mvu-workshop-frontend-root .topbar-head { display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0;flex-wrap:nowrap; }
    #mvu-workshop-frontend-root .topbar-actions { display:flex;align-items:center;gap:6px;flex-shrink:0; }
    #mvu-workshop-frontend-root .brand-wrap { display:flex;align-items:center;gap:7px;min-width:0;flex:1; }
    #mvu-workshop-frontend-root .brand-diamond {
      width:10px;height:10px;flex-shrink:0;
      background:var(--gold-mid);border:2px solid #090608;
      box-shadow:inset 2px 2px 0 var(--gold-hi), inset -2px -2px 0 var(--gold-dark);
    }
    #mvu-workshop-frontend-root .title {
      font-family:var(--font-serif);font-size:14px;font-weight:900;letter-spacing:0.05em;
      color:var(--gold-hi);text-shadow:2px 2px 0 #070507;
      white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;
    }
    #mvu-workshop-frontend-root .ws-close-btn {
      min-height:28px;padding:3px 9px;font-size:11px;flex-shrink:0;
    }
    #mvu-workshop-frontend-root .page-switch {
      display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;
      background:#090709;padding:4px;border:2px solid #4d3c25;
      box-shadow:inset 2px 2px 0 rgba(0,0,0,0.8);
    }
    #mvu-workshop-frontend-root .page-btn {
      min-height:33px;min-width:0;padding:4px 3px;font-size:11px;font-weight:800;
      border:2px solid #261e16;background:#171214;
      color:var(--sub);cursor:pointer;font-family:var(--font-serif);letter-spacing:0.02em;
      white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
      box-shadow:inset 1px 1px 0 rgba(255,242,204,0.08), inset -1px -1px 0 rgba(0,0,0,0.6);
      transition:transform .07s, background .12s, color .12s;
    }
    #mvu-workshop-frontend-root .page-btn:hover:not(.active) { color:var(--gold-hi);background:#241c18;border-color:#7c6137; }
    #mvu-workshop-frontend-root .page-btn.active {
      background:linear-gradient(180deg, #e5ba62 0%, #b5802a 100%);
      color:#160e06;border-color:#fff2c2;
      box-shadow:inset 2px 2px 0 #fff7dc, inset -2px -2px 0 #6b4812;
    }
    #mvu-workshop-frontend-root .tab-bar {
      display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;
      background:#090709;padding:4px;border:2px solid #4d3c25;
    }
    #mvu-workshop-frontend-root .tab-btn {
      min-height:33px;min-width:0;padding:4px 3px;font-size:11.5px;font-weight:800;border:2px solid #221b15;
      background:#151113;color:var(--sub);cursor:pointer;
      font-family:var(--font-serif);letter-spacing:0.03em;
      white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
    }
    #mvu-workshop-frontend-root .tab-btn.active {
      background:#28201b;color:var(--gold-hi);border-color:var(--gold-mid);
      box-shadow:inset 2px 2px 0 rgba(255,242,204,0.18), inset -2px -2px 0 rgba(0,0,0,0.65);
    }
    #mvu-workshop-frontend-root .tab-panel { display:flex;flex-direction:column;gap:12px;min-width:0; }
    #mvu-workshop-frontend-root .row { display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0; }
    #mvu-workshop-frontend-root .row-between { display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;min-width:0; }
    #mvu-workshop-frontend-root .mvu-wrap-row { display:flex;align-items:center;gap:6px;flex-wrap:nowrap;min-width:0; }
    #mvu-workshop-frontend-root .action-grid-2 { display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;min-width:0; }
    #mvu-workshop-frontend-root .action-grid-3 { display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;min-width:0; }
    #mvu-workshop-frontend-root .action-grid-4 { display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;min-width:0; }
    #mvu-workshop-frontend-root .action-grid-5 { display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px;min-width:0; }
    #mvu-workshop-frontend-root .action-grid-6 { display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:5px;min-width:0; }
    #mvu-workshop-frontend-root .mvu-img2rig-grid { display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;min-width:0; }
    #mvu-workshop-frontend-root .action-grid-2 > *, #mvu-workshop-frontend-root .action-grid-3 > *, #mvu-workshop-frontend-root .action-grid-4 > *, #mvu-workshop-frontend-root .action-grid-5 > *, #mvu-workshop-frontend-root .action-grid-6 > *, #mvu-workshop-frontend-root .mvu-img2rig-grid > * { min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis; }
    #mvu-workshop-frontend-root .section-div { border-top:2px dashed rgba(210,163,76,0.28);padding-top:10px;margin-top:2px;display:flex;flex-direction:column;gap:8px;min-width:0; }
    #mvu-workshop-frontend-root .sub-label { font-size:11px;font-weight:800;color:var(--sub);letter-spacing:0.02em; }
    #mvu-workshop-frontend-root .part-thumb { width:28px;height:28px;border:2px solid #5c482e;background:#0a080a;image-rendering:pixelated;flex-shrink:0; }
    #mvu-workshop-frontend-root .badge {
      font-size:10px;font-weight:800;padding:2px 7px;font-family:var(--font-mono);
      border:1px solid #3c8699;color:var(--cyan-hi);background:#10242a;flex-shrink:0;
      box-shadow:inset 1px 1px 0 rgba(255,255,255,0.14);
    }
    #mvu-workshop-frontend-root .badge.gold { border-color:#9e7736;color:var(--gold-hi);background:#281e0d; }
    #mvu-workshop-frontend-root .badge.green { border-color:#3a8a59;color:var(--green-hi);background:#11281b; }
    #mvu-workshop-frontend-root .btn {
      appearance:none;min-height:35px;padding:6px 10px;max-width:100%;
      background:linear-gradient(180deg, #29211b 0%, #191412 100%);
      color:var(--k3);border:2px solid #59462f;
      font-family:inherit;font-size:11.5px;font-weight:800;cursor:pointer;
      display:inline-flex;align-items:center;justify-content:center;gap:5px;white-space:nowrap;
      box-shadow:var(--px-bevel), 0 2px 0 #070507;
      text-shadow:1px 1px 0 #070507;
      transition:transform .07s, box-shadow .07s, border-color .12s;
    }
    #mvu-workshop-frontend-root .btn:hover:not(:disabled) { border-color:var(--gold-mid);color:var(--gold-hi); }
    #mvu-workshop-frontend-root .btn:active:not(:disabled) { transform:translateY(2px);box-shadow:inset 2px 2px 0 rgba(0,0,0,0.5), 0 0 0 #070507; }
    #mvu-workshop-frontend-root .btn.sm { min-height:29px;padding:4px 8px;font-size:11px; }
    #mvu-workshop-frontend-root .btn.lg { min-height:41px;padding:8px 12px;font-size:12.5px;font-weight:900;font-family:var(--font-serif);letter-spacing:0.05em; }
    #mvu-workshop-frontend-root .btn:disabled { opacity:0.35;cursor:not-allowed;box-shadow:none; }
    #mvu-workshop-frontend-root .btn.active {
      background:linear-gradient(180deg, #f3e6cb 0%, #cfc09f 100%);
      color:#140d06;border-color:#fff8e6;text-shadow:none;
      box-shadow:inset 2px 2px 0 #ffffff, inset -2px -2px 0 #8a7856, 0 2px 0 #070507;
    }
    #mvu-workshop-frontend-root .btn.gold {
      background:linear-gradient(180deg, #e8bc63 0%, #b88229 100%);
      color:#160e05;border-color:#fff0bc;text-shadow:0 1px 0 rgba(255,255,255,0.35);
      box-shadow:inset 2px 2px 0 #fff7d8, inset -2px -2px 0 #6e4a12, 0 2px 0 #070507;
    }
    #mvu-workshop-frontend-root .btn.cyan {
      border-color:#5ebbd4;color:var(--cyan-hi);
      background:linear-gradient(180deg, #255362 0%, #15313a 100%);
      box-shadow:inset 2px 2px 0 rgba(186,242,255,0.22), inset -2px -2px 0 #0b1c22, 0 2px 0 #070507;
    }
    #mvu-workshop-frontend-root .btn.green {
      border-color:#5ec484;color:var(--green-hi);
      background:linear-gradient(180deg, #26603e 0%, #153823 100%);
      box-shadow:inset 2px 2px 0 rgba(200,255,224,0.22), inset -2px -2px 0 #0a2114, 0 2px 0 #070507;
    }
    #mvu-workshop-frontend-root .btn.danger {
      border-color:#dc6666;color:var(--red-hi);
      background:linear-gradient(180deg, #682323 0%, #401313 100%);
      box-shadow:inset 2px 2px 0 rgba(255,208,208,0.2), inset -2px -2px 0 #240909, 0 2px 0 #070507;
    }
    #mvu-workshop-frontend-root .main { padding:12px;display:flex;flex-direction:column;gap:12px;min-width:0; }
    #mvu-workshop-frontend-root .page-view { display:flex;flex-direction:column;gap:12px;min-width:0;animation:mvuFadeIn .15s steps(4); }
    @keyframes mvuFadeIn { from { opacity:.65;transform:translateY(2px); } to { opacity:1;transform:translateY(0); } }
    #mvu-workshop-frontend-root .guide-banner {
      background:linear-gradient(180deg, #241b17 0%, #171211 100%);
      border:1px solid #96733b;padding:12px;min-width:0;
      display:flex;flex-direction:column;gap:8px;
      box-shadow:var(--octo-frame);
    }
    #mvu-workshop-frontend-root .guide-title {
      font-family:var(--font-serif);font-size:13px;font-weight:900;letter-spacing:0.04em;
      color:var(--gold-hi);display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;
      text-shadow:1px 1px 0 #070507;
    }
    #mvu-workshop-frontend-root .guide-steps { display:flex;flex-direction:column;gap:5px;font-size:11.5px;color:#eadec8;line-height:1.5; }
    #mvu-workshop-frontend-root .guide-steps b { color:var(--gold-hi); }
    #mvu-workshop-frontend-root .step-card, #mvu-workshop-frontend-root .panel-box {
      background:linear-gradient(180deg, #1a1516 0%, #120e10 100%);
      border:1px solid #6b5332;padding:12px;min-width:0;max-width:100%;
      display:flex;flex-direction:column;gap:10px;
      box-shadow:var(--octo-frame);
    }
    #mvu-workshop-frontend-root .step-head, #mvu-workshop-frontend-root .panel-title {
      font-family:var(--font-serif);font-size:12.5px;font-weight:900;letter-spacing:0.04em;
      color:var(--gold-hi);display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;min-width:0;
      text-shadow:1px 1px 0 #070507;
    }
    #mvu-workshop-frontend-root .step-head-l { display:flex;align-items:center;gap:8px;min-width:0; }
    #mvu-workshop-frontend-root .step-num {
      display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;
      flex-shrink:0;background:var(--gold-mid);border:2px solid #fff2c2;
      box-shadow:inset -2px -2px 0 #6e4a12, 2px 2px 0 #070507;
    }
    #mvu-workshop-frontend-root .step-num > i { font-style:normal;color:#170f05;font-size:10.5px;font-weight:900;font-family:var(--font-mono); }
    #mvu-workshop-frontend-root .panel-sub { font-size:11px;color:var(--sub);margin-top:-4px;line-height:1.5; }
    #mvu-workshop-frontend-root .chip-row { display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px; }
    #mvu-workshop-frontend-root .idea-chip {
      display:flex;align-items:center;gap:7px;min-width:0;
      background:linear-gradient(180deg, #241c18 0%, #181210 100%);
      border:2px solid #4d3b27;color:#f3e7d0;padding:6px 8px;
      font-size:11.5px;font-weight:700;font-family:var(--font-serif);cursor:pointer;
      text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
      box-shadow:inset 1px 1px 0 rgba(255,242,204,0.12), inset -1px -1px 0 rgba(0,0,0,0.6), 0 2px 0 #070507;
      transition:border-color .1s, background .1s;
    }
    #mvu-workshop-frontend-root .idea-chip:hover { border-color:var(--gold-hi);color:#fff9e6;background:linear-gradient(180deg, #43311b 0%, #2b1f11 100%); }
    #mvu-workshop-frontend-root .idea-chip:active { transform:translateY(2px);box-shadow:none; }
    #mvu-workshop-frontend-root .job-badge {
      display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;flex-shrink:0;
      font-size:10px;font-weight:900;font-family:var(--font-serif);color:#140e06;
      background:var(--gold-mid);border:1px solid var(--gold-hi);box-shadow:inset -1px -1px 0 #6b4a16;
    }
    #mvu-workshop-frontend-root .job-badge.c-red { background:#d45b55;border-color:#ffd0cc;color:#1f0707; }
    #mvu-workshop-frontend-root .job-badge.c-cyan { background:#59b8cf;border-color:#d6f5ff;color:#071b22; }
    #mvu-workshop-frontend-root .job-badge.c-green { background:#59b87a;border-color:#d6ffe4;color:#071f10; }
    #mvu-workshop-frontend-root .job-badge.c-violet { background:#9b70d4;border-color:#edd9ff;color:#180b26; }
    #mvu-workshop-frontend-root .ref-pill {
      display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;flex-wrap:wrap;min-width:0;
      background:#12252b;border:2px solid #3c9cb5;font-size:11px;color:var(--cyan-hi);
      box-shadow:inset 2px 2px 0 rgba(255,255,255,0.1);
    }
    #mvu-workshop-frontend-root .ref-pill.empty { background:#0e0b0d;border-color:#3a2f24;color:var(--sub); }
    #mvu-workshop-frontend-root .ref-gallery { display:flex;flex-direction:column;gap:6px;max-height:176px;overflow-y:auto; }
    #mvu-workshop-frontend-root .ref-card {
      display:flex;align-items:center;gap:8px;padding:7px 9px;background:#0e0b0d;min-width:0;
      border:2px solid #3a2f24;transition:border-color .12s;
    }
    #mvu-workshop-frontend-root .ref-card.active { border-color:var(--gold-mid);background:#251c13; }
    #mvu-workshop-frontend-root .ref-thumb { width:38px;height:38px;border:2px solid #5c482e;background:#14100f;image-rendering:pixelated;flex-shrink:0; }
    #mvu-workshop-frontend-root .part-anno-list { display:flex;flex-direction:column;gap:7px;max-height:240px;overflow-y:auto;padding-right:2px; }
    #mvu-workshop-frontend-root .part-anno-row { display:flex;align-items:center;gap:8px;padding:7px 8px;background:var(--k0);border:2px solid #3a2f24;min-width:0; }
    #mvu-workshop-frontend-root .part-anno-row.off { opacity:0.45; }
    #mvu-workshop-frontend-root .part-anno-thumb { width:36px;height:36px;border:2px solid #5c482e;background:#14100f;image-rendering:pixelated;flex-shrink:0; }
    #mvu-workshop-frontend-root .preview-showcase {
      display:flex;align-items:center;gap:12px;min-width:0;
      background:radial-gradient(circle at 22% 50%, rgba(210,163,76,0.12), transparent 56%), #0c090b;
      border:2px solid #59462f;padding:10px;
      box-shadow:inset 2px 2px 0 rgba(0,0,0,0.75);
    }
    #mvu-workshop-frontend-root .preview-well {
      position:relative;width:108px;height:108px;border:2px solid var(--gold-mid);
      display:flex;align-items:center;justify-content:center;flex-shrink:0;
      background:
        radial-gradient(ellipse 68% 22% at 50% 88%, rgba(0,0,0,0.75), transparent 70%),
        radial-gradient(circle at 50% 42%, rgba(255,216,138,0.18), rgba(14,11,13,0.95) 75%),
        #110d10;
      box-shadow:inset 0 0 14px rgba(0,0,0,0.8), 0 0 0 2px #070507;
      overflow:hidden;
    }
    #mvu-workshop-frontend-root .swatch-row { display:flex;align-items:center;gap:4px;margin-top:6px;flex-wrap:wrap; }
    #mvu-workshop-frontend-root .swatch-dot { width:11px;height:11px;border:1px solid rgba(255,243,201,0.65);display:inline-block; }
    #mvu-workshop-frontend-root .frame {
      position:relative;padding:3px;min-width:0;max-width:100%;
      background:linear-gradient(180deg, #d2a34c 0%, #6e4f1c 100%);
      border:2px solid #070507;
      box-shadow:0 5px 0 #070507, 0 10px 26px rgba(0,0,0,0.75);
      overflow:hidden;
    }
    #mvu-workshop-frontend-root .frame.change { background:linear-gradient(180deg, #fff1c0 0%, #b57f24 100%); }
    #mvu-workshop-frontend-root .frame-inner { background:var(--k0);overflow:hidden;border:2px solid #2b2117;min-width:0; }
    #mvu-workshop-frontend-root .frame-head {
      background:linear-gradient(180deg, #231b18 0%, #151011 100%);
      border-bottom:2px solid #4d3c25;padding:7px 10px;min-width:0;
      display:flex;align-items:center;justify-content:space-between;gap:8px;
    }
    #mvu-workshop-frontend-root .gem {
      width:10px;height:10px;background:var(--gold-mid);border:2px solid #090608;
      box-shadow:inset 1px 1px 0 var(--gold-hi);flex-shrink:0;
    }
    #mvu-workshop-frontend-root .gem.red{background:var(--red-mid);}#mvu-workshop-frontend-root .gem.cyan{background:var(--cyan-mid);}#mvu-workshop-frontend-root .gem.green{background:var(--green-mid);}#mvu-workshop-frontend-root .gem.violet{background:var(--violet-mid);}
    #mvu-workshop-frontend-root .stage-slot {
      position:relative;width:100%;height:128px;background:var(--k0);
      border-bottom:2px solid #4d3c25;overflow:hidden;cursor:pointer;
    }
    #mvu-workshop-frontend-root .stage-slot::before {
      content:'';position:absolute;inset:0;z-index:2;pointer-events:none;
      background:
        radial-gradient(ellipse 75% 45% at 50% 0%, rgba(255,214,132,0.12), transparent 65%),
        radial-gradient(ellipse 100% 100% at 50% 50%, transparent 60%, rgba(8,5,7,0.45) 100%);
    }
    #mvu-workshop-frontend-root .pixel-stage-canvas { display:block;width:100%;height:100%;image-rendering:pixelated; }
    #mvu-workshop-frontend-root .pixel-stage-badge {
      position:absolute;right:8px;bottom:6px;z-index:3;padding:2px 8px;
      background:#120d10;border:2px solid var(--gold-mid);
      color:var(--gold-hi);font-family:var(--font-mono);font-size:10px;font-weight:800;pointer-events:none;
    }
    #mvu-workshop-frontend-root .tele-bar {
      padding:7px 10px;background:#171213;min-width:0;
      font-size:11px;line-height:1.45;color:var(--gold-hi);
      border-bottom:2px solid #3c2f1f;
      display:flex;align-items:center;justify-content:space-between;gap:8px;
    }
    #mvu-workshop-frontend-root .tele-bar span { color:var(--sub); }
    #mvu-workshop-frontend-root .quick-rail { padding:8px 10px;background:#0f0c0e;display:flex;flex-direction:column;gap:6px;min-width:0; }
    #mvu-workshop-frontend-root .item-list { display:flex;flex-direction:column;gap:6px;max-height:260px;overflow-y:auto;padding-right:2px;min-width:0; }
    #mvu-workshop-frontend-root .item-row {
      display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;min-width:0;
      background:#0e0b0d;border:2px solid #3a2f24;cursor:pointer;transition:border-color .12s;
    }
    #mvu-workshop-frontend-root .item-row:hover { border-color:#7c6137; }
    #mvu-workshop-frontend-root .item-row.selected { border-color:var(--gold-mid);background:#241c15;box-shadow:inset 4px 0 0 var(--gold-mid); }
    #mvu-workshop-frontend-root .item-main { min-width:0;flex:1; }
    #mvu-workshop-frontend-root .item-name { font-size:12px;font-weight:800;color:var(--k3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis; }
    #mvu-workshop-frontend-root .item-sub { font-size:10.5px;color:var(--sub);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis; }
    #mvu-workshop-frontend-root .tag { display:inline-block;font-size:9.5px;font-weight:800;padding:1px 5px;border:1px solid var(--k2);color:var(--k3);margin-right:5px; }
    #mvu-workshop-frontend-root .tag.gold{border-color:var(--gold-mid);color:var(--gold-hi);background:#2a1f0b;}#mvu-workshop-frontend-root .tag.cyan{border-color:var(--cyan-mid);color:var(--cyan-hi);background:#12272e;}#mvu-workshop-frontend-root .tag.green{border-color:var(--green-mid);color:var(--green-hi);background:#132a1c;}#mvu-workshop-frontend-root .tag.violet{border-color:var(--violet-mid);color:#edd9ff;background:#231733;}#mvu-workshop-frontend-root .tag.red{border-color:var(--red-mid);color:var(--red-hi);background:#2e1313;}
    #mvu-workshop-frontend-root .empty-hint {
      font-size:11.5px;color:var(--sub);padding:16px 12px;text-align:center;
      border:2px dashed #4a3a27;line-height:1.6;background:#0e0b0d;
    }
    #mvu-workshop-frontend-root .dna-grid { display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;min-width:0; }
    #mvu-workshop-frontend-root .tf-grid { display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;min-width:0; }
    #mvu-workshop-frontend-root .field { display:flex;flex-direction:column;gap:4px;min-width:0;max-width:100%; }
    #mvu-workshop-frontend-root .label { font-size:11px;font-weight:800;color:var(--sub); }
    #mvu-workshop-frontend-root .inp, #mvu-workshop-frontend-root .sel, #mvu-workshop-frontend-root textarea {
      width:100%;min-width:0;max-width:100%;font-size:14px;line-height:1.4;padding:6px 9px;min-height:34px;
      background:#0c090b;color:var(--k3);border:2px solid #4d3c25;
      font-family:inherit;outline:none;box-shadow:inset 2px 2px 0 rgba(0,0,0,0.65);
    }
    #mvu-workshop-frontend-root .sel {
      appearance:none;-webkit-appearance:none;padding-right:26px;cursor:pointer;
      text-overflow:ellipsis;
      background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' shape-rendering='crispEdges'%3E%3Cpath fill='%23d2a34c' d='M2 4h8v2H2zM4 6h4v2H4zM5 8h2v1H5z'/%3E%3C/svg%3E");
      background-repeat:no-repeat;background-position:right 7px center;background-size:12px 12px;
    }
    #mvu-workshop-frontend-root .inp:focus, #mvu-workshop-frontend-root .sel:focus, #mvu-workshop-frontend-root textarea:focus { border-color:var(--gold-hi); }
    #mvu-workshop-frontend-root .slider-row { display:grid;grid-template-columns:60px minmax(0,1fr) 36px;gap:8px;align-items:center;font-size:11px;color:var(--sub);min-width:0; }
    #mvu-workshop-frontend-root .slider-row input[type="range"] { width:100%;min-width:0;accent-color:var(--gold-mid); }
    #mvu-workshop-frontend-root .code-box {
      background:#0a080a;border:2px solid #3a2f24;padding:9px;max-width:100%;
      font-family:var(--font-mono);font-size:10.5px;line-height:1.45;color:var(--green-hi);
      max-height:200px;overflow:auto;white-space:pre-wrap;word-break:break-all;
    }
    #mvu-workshop-frontend-root .msg {
      font-size:11.5px;font-weight:700;padding:8px 12px;
      background:#122b1c;border:2px solid var(--green-mid);color:var(--green-hi);
      display:none;line-height:1.45;box-shadow:var(--px-shadow);word-break:break-word;
    }
    #mvu-workshop-frontend-root .msg.show{display:block;}#mvu-workshop-frontend-root .msg.err{background:#301313;border-color:var(--red-mid);color:var(--red-hi);}
    #mvu-workshop-frontend-root .board-wrap {
      border:2px solid #59462f;min-height:240px;max-height:48vh;width:100%;max-width:100%;
      overflow:auto;display:flex;align-items:flex-start;justify-content:flex-start;padding:10px;background:#fff;
      box-shadow:inset 2px 2px 0 rgba(0,0,0,0.45);-webkit-overflow-scrolling:touch;
    }
    #mvu-workshop-frontend-root .board-wrap.bg-checker {
      background-color:#171315;
      background-image:linear-gradient(45deg,#211c1e 25%,transparent 25%),linear-gradient(-45deg,#211c1e 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#211c1e 75%),linear-gradient(-45deg,transparent 75%,#211c1e 75%);
      background-size:16px 16px;background-position:0 0,0 8px,8px -8px,-8px 0;
    }
    #mvu-workshop-frontend-root canvas#fd-canvas { display:block;margin:auto;flex-shrink:0;max-width:none;image-rendering:pixelated;cursor:crosshair;touch-action:none; }
    #mvu-workshop-frontend-root .pal-grid { display:flex;flex-wrap:wrap;gap:5px;max-height:112px;overflow-y:auto; }
    #mvu-workshop-frontend-root .pal-chip {
      display:inline-flex;align-items:center;gap:5px;padding:3px 7px;background:#0e0b0d;
      border:2px solid #3a2f24;color:var(--k3);cursor:pointer;font-family:var(--font-mono);font-size:10.5px;font-weight:800;min-height:28px;
    }
    #mvu-workshop-frontend-root .pal-chip.active { border-color:var(--gold-hi);background:#282015; }
    #mvu-workshop-frontend-root .dot { width:12px;height:12px;border:1px solid rgba(255,243,201,0.55);display:inline-block; }
    #mvu-workshop-frontend-root .modal-mask { position:fixed;inset:0;background:rgba(7,5,7,0.86);z-index:2147483025;display:none;align-items:center;justify-content:center;padding:14px; }
    #mvu-workshop-frontend-root .modal-mask.open { display:flex; }
    #mvu-workshop-frontend-root .modal {
      width:100%;max-width:440px;max-height:92dvh;overflow-y:auto;overflow-x:hidden;
      background:#161214;border:2px solid var(--gold-mid);padding:14px;min-width:0;
      display:flex;flex-direction:column;gap:10px;
      box-shadow:var(--octo-frame), 0 18px 40px rgba(0,0,0,0.85);
    }
    #mvu-workshop-frontend-root .dialog-mask { position:fixed;inset:0;background:rgba(5,3,5,0.88);z-index:2147483099;display:none;align-items:center;justify-content:center;padding:14px; }
    #mvu-workshop-frontend-root .dialog-mask.open { display:flex; }
    #mvu-workshop-frontend-root .dialog-box {
      width:100%;max-width:360px;background:#1b1617;min-width:0;
      border:2px solid var(--gold-mid);padding:14px;
      display:flex;flex-direction:column;gap:12px;
      box-shadow:var(--octo-frame);
    }
    #mvu-workshop-frontend-root .dialog-box.danger { border-color:var(--red-mid); }
    #mvu-workshop-frontend-root .dialog-title { font-family:var(--font-serif);font-size:14px;font-weight:900;color:var(--gold-hi);letter-spacing:0.04em; }
    #mvu-workshop-frontend-root .dialog-box.danger .dialog-title { color:var(--red-hi); }
    #mvu-workshop-frontend-root .dialog-body {
      font-size:12px;color:var(--k3);line-height:1.6;white-space:pre-line;word-break:break-word;
      background:#0e0b0d;border:2px solid #3a2f24;padding:10px 12px;max-height:46vh;overflow-y:auto;
    }
    #mvu-workshop-frontend-root .dialog-actions { display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap; }
    #mvu-workshop-frontend-root details.fold-card {
      background:#141113;border:1px solid #59462f;padding:10px 12px;min-width:0;
      box-shadow:var(--octo-frame);
    }
    #mvu-workshop-frontend-root details.fold-card > summary {
      cursor:pointer;font-family:var(--font-serif);font-size:12px;font-weight:900;letter-spacing:0.03em;
      color:var(--gold-hi);list-style:none;display:flex;align-items:center;justify-content:space-between;gap:6px;
    }
    #mvu-workshop-frontend-root details.fold-card > summary::-webkit-details-marker { display:none; }
    #mvu-workshop-frontend-root details.fold-card > summary::after { content:'[展开 ▾]';font-size:10.5px;color:var(--sub);font-weight:700;font-family:var(--font-mono);flex-shrink:0; }
    #mvu-workshop-frontend-root details.fold-card[open] > summary::after { content:'[收起 ▴]'; }
    #mvu-workshop-frontend-root details.fold-card .fold-body { margin-top:10px;padding-top:10px;border-top:2px dashed rgba(210,163,76,0.25);display:flex;flex-direction:column;gap:9px;min-width:0; }
    @media (max-width: 480px) {
      #mvu-workshop-frontend-root .shell { max-width:100%;border-left:0;border-right:0;box-shadow:none; }
      #mvu-workshop-frontend-root .topbar { padding:max(6px,env(safe-area-inset-top,0px)) 8px 7px;gap:6px; }
      #mvu-workshop-frontend-root .title { font-size:13px;letter-spacing:0.02em; }
      #mvu-workshop-frontend-root.mvu-ws-embedded .ws-brand-badge { display:none; }
      #mvu-workshop-frontend-root .page-btn { min-height:31px;font-size:10.5px;padding:4px 2px;letter-spacing:0; }
      #mvu-workshop-frontend-root .main { padding:8px;gap:9px; }
      #mvu-workshop-frontend-root .page-view { gap:9px; }
      #mvu-workshop-frontend-root .step-card, #mvu-workshop-frontend-root .panel-box, #mvu-workshop-frontend-root .guide-banner { padding:9px;gap:8px; }
      #mvu-workshop-frontend-root .stage-slot { height:116px; }
      #mvu-workshop-frontend-root .preview-showcase { gap:8px;padding:8px; }
      #mvu-workshop-frontend-root .preview-well { width:88px;height:88px; }
      #mvu-workshop-frontend-root .preview-well canvas { max-width:82px !important;max-height:82px !important; }
      #mvu-workshop-frontend-root .tf-grid { grid-template-columns:repeat(2,minmax(0,1fr)); }
      #mvu-workshop-frontend-root .mvu-img2rig-grid { grid-template-columns:repeat(2,minmax(0,1fr)); }
      #mvu-workshop-frontend-root .board-wrap { min-height:210px;max-height:44vh;padding:8px; }
      #mvu-workshop-frontend-root .btn { padding:5px 8px;font-size:11px;min-height:32px; }
      #mvu-workshop-frontend-root .btn.sm { padding:3px 6px;font-size:10.5px;min-height:28px; }
      #mvu-workshop-frontend-root .btn.lg { min-height:37px;padding:6px 8px;font-size:11.5px; }
      #mvu-workshop-frontend-root .sel, #mvu-workshop-frontend-root .inp { font-size:13.5px;padding:5px 7px;min-height:32px; }
      #mvu-workshop-frontend-root .sel { padding-right:22px; }
      #mvu-workshop-frontend-root .modal-mask { align-items:flex-end;padding:0; }
      #mvu-workshop-frontend-root .modal { max-width:100%;max-height:88dvh;border-left:0;border-right:0;border-bottom:0;padding:12px 10px max(14px,env(safe-area-inset-bottom,0px)); }
    }
    @media (max-width: 390px) {
      #mvu-workshop-frontend-root .action-grid-4 { grid-template-columns:repeat(2,minmax(0,1fr)); }
      #mvu-workshop-frontend-root .action-grid-6 { grid-template-columns:repeat(3,minmax(0,1fr)); }
      #mvu-workshop-frontend-root .action-grid-5 { grid-template-columns:repeat(3,minmax(0,1fr)); }
      #mvu-workshop-frontend-root .mvu-wrap-row { flex-wrap:wrap; }
      #mvu-workshop-frontend-root .mvu-img2rig-grid { grid-template-columns:1fr; }
      #mvu-workshop-frontend-root .ref-card { flex-wrap:wrap; }
      #mvu-workshop-frontend-root .page-btn { font-size:10px; }
      #mvu-workshop-frontend-root .tab-btn { font-size:10.5px; }
      #mvu-workshop-frontend-root .preview-well { width:78px;height:78px; }
      #mvu-workshop-frontend-root .preview-well canvas { max-width:72px !important;max-height:72px !important; }
      #mvu-workshop-frontend-root .board-wrap { min-height:190px;padding:6px; }
    }
    @media (max-width: 330px) {
      #mvu-workshop-frontend-root .dna-grid { grid-template-columns:1fr; }
      #mvu-workshop-frontend-root .preview-showcase { flex-direction:column;align-items:flex-start; }
      #mvu-workshop-frontend-root .action-grid-3 { grid-template-columns:repeat(2,minmax(0,1fr)); }
      #mvu-workshop-frontend-root .title { font-size:12px; }
      #mvu-workshop-frontend-root .ws-close-btn { padding:3px 7px;font-size:10.5px; }
    }`,
  HTML: `<div class="shell">
    <header class="topbar">
      <div class="topbar-head">
        <div class="brand-wrap">
          <span class="brand-diamond"></span>
          <div id="mvu-ws-title" class="title">MVU 像素工坊 · 通用 1D 创作台</div>
        </div>
        <div class="topbar-actions">
          <span class="badge gold ws-brand-badge">UNIVERSAL 1D</span>
          <button id="mvu-ws-close-btn" type="button" class="btn sm danger ws-close-btn" style="display:none;" title="关闭工坊">✕ 关闭</button>
        </div>
      </div>
      <div class="page-switch">
        <button type="button" class="page-btn active" data-page-btn="bible">✦ 自由创作</button>
        <button type="button" class="page-btn" data-page-btn="theater">◆ 演出舞台</button>
        <button type="button" class="page-btn" data-page-btn="freedraw">✎ 像素画板</button>
        <button type="button" class="page-btn" data-page-btn="worldpack">❖ 资产图鉴</button>
      </div>
    </header>

    <main class="main">
      <div id="status-msg" class="msg"></div>

      <!-- PAGE 1: ✦ 自由创作 -->
      <div id="page-bible" class="page-view">
        <section class="guide-banner">
          <div class="guide-title">
            <span>✦ CQ 统一 32×32 矢量引擎（单轮直出 · 零 Token 本地纠偏）</span>
            <span class="badge green">v3.5 单轮直出</span>
          </div>
          <div class="guide-steps">
            <div><b>1. 自由描述需求：</b>直接输入任意题材的角色外貌、配色或构图设定，或上传参考图自动拆解。</div>
            <div><b>2. AI 原创 1D 生成：</b>配置 API 后点「AI 绘像生成」，由模型按解剖锚点从零原创绘制（无预设服装干扰）；点「中性素体预览」可验算底层管线。</div>
            <div><b>3. 舞台预览与精修：</b>满意后点「存入舞台与立绘库」，或进入「像素画板」逐格编辑。</div>
          </div>
        </section>

        <div class="step-card">
          <div class="step-head">
            <span class="step-head-l"><span class="step-num"><i>1</i></span><span>自由设定与参考图</span></span>
            <button id="btn-wizard-img2rig" type="button" class="btn sm gold">+ 传参考图</button>
          </div>
          <div id="wizard-ref-pill" class="ref-pill empty">
            <span id="wizard-ref-text">当前未附带参考图（将按纯中性 1D 比例标尺原创生成）</span>
            <button id="btn-clear-ref" type="button" class="btn sm" style="display:none;">取消选用</button>
          </div>
          <div id="ref-gallery-wrap" style="display:none;flex-direction:column;gap:6px;">
            <div class="row-between">
              <span class="sub-label">已收录参考图（点击选用或修改部位标注）</span>
              <span id="ref-gallery-count" class="badge cyan">0 张</span>
            </div>
            <div id="ref-gallery-list" class="ref-gallery"></div>
          </div>
          <textarea id="subapi-prompt" style="height:76px;" placeholder="自由描述任意题材的角色、服饰、配色或器物设定..."></textarea>
          <div class="dna-grid">
            <label class="field">
              <span class="label">创作目标</span>
              <select id="subapi-creation-mode" class="sel">
                <option value="character_token">角色立绘</option>
                <option value="world_pack_asset">世界包道具 / 武器 / 特效</option>
              </select>
            </label>
            <label class="field">
              <span class="label">生成方式</span>
              <select id="subapi-sub-mode" class="sel"></select>
            </label>
          </div>
          <div id="subapi-pack-row" class="mvu-wrap-row" style="display:none;">
            <span class="label" style="flex-shrink:0;">存入资产包：</span>
            <select id="subapi-target-pack" class="sel" style="flex:1;min-width:0;"></select>
          </div>
        </div>

        <div class="step-card">
          <div class="step-head">
            <span class="step-head-l"><span class="step-num"><i>2</i></span><span>绘像预览与入库</span></span>
            <span id="api-status-badge" class="badge gold">待配置接口</span>
          </div>
          <div class="action-grid-2">
            <button id="btn-subapi-mock" type="button" class="btn cyan lg">▸ 中性素体预览</button>
            <button id="btn-subapi-run" type="button" class="btn gold lg">✦ AI 绘像生成</button>
          </div>
          <div class="row-between" style="padding:2px 2px 0;">
            <span style="font-size:11px;color:var(--cyan-hi);font-weight:700;">⚡ 单轮直出模式 · 本地自动防歪帽/补鬓角/拉对比度</span>
            <button id="btn-subapi-view-ascii" type="button" class="btn sm" disabled>透视图</button>
          </div>
          <div class="preview-showcase">
            <div class="preview-well">
              <canvas id="subapi-preview" style="image-rendering:pixelated;max-width:102px;max-height:102px;position:relative;z-index:1;"></canvas>
            </div>
            <div id="subapi-stats" style="font-size:11.5px;color:var(--sub);line-height:1.55;flex:1;min-width:0;">输入任意角色描述后点击「AI 绘像生成」原创绘制；或点「中性素体预览」验算纯通用 1D 编译管线。</div>
          </div>
          <div class="action-grid-2">
            <button id="btn-subapi-apply" type="button" class="btn gold lg" disabled>◆ 存入舞台与立绘库</button>
            <button id="btn-subapi-draw" type="button" class="btn cyan lg" disabled>✎ 去画板精修</button>
          </div>
        </div>

        <details class="fold-card" id="fold-api-cfg">
          <summary>◆ AI 绘图接口配置（密钥仅存本机）</summary>
          <div class="fold-body">
            <div class="row-between">
              <span style="font-size:11px;color:var(--sub);">支持 OpenAI 兼容接口或酒馆内置转发</span>
              <div class="row">
                <button id="btn-subapi-sync" type="button" class="btn sm cyan">同步酒馆配置</button>
                <button id="btn-subapi-reset" type="button" class="btn sm">重置需求</button>
              </div>
            </div>
            <select id="subapi-chan" class="sel">
              <option value="direct_fetch">浏览器直连 OpenAI 兼容接口</option>
              <option value="tavern_proxy">酒馆后端转发</option>
              <option value="tavern_profile">复用酒馆当前预设</option>
            </select>
            <label class="field">
              <span class="label">接口协议类型</span>
              <select id="subapi-source" class="sel">
                <option value="openai">OpenAI 兼容</option>
                <option value="claude">Claude</option>
                <option value="makersuite">Google AI Studio / Gemini</option>
                <option value="custom">Custom</option>
              </select>
            </label>
            <input id="subapi-url" class="inp" type="text" placeholder="接口地址，例：https://api.openai.com/v1" />
            <input id="subapi-key" class="inp" type="password" placeholder="API Key（仅保存在本机浏览器）" />
            <input id="subapi-model" class="inp" type="text" placeholder="模型名称，例：gemini-2.5-flash" />
            <label class="field">
              <span class="label">额外画风或配色要求（可选）</span>
              <textarea id="subapi-extra-prompt" style="height:48px;color:var(--gold-hi);" placeholder="例：冷峻气场、暗紫主色调、不要腮红..."></textarea>
            </label>
          </div>
        </details>

        <details class="fold-card" id="fold-rules-cfg">
          <summary>◆ 高级美学规范与 1D 编译规则</summary>
          <div class="fold-body">
            <div class="panel-sub">以下规则已按新版 1D 语义规范自动填好，AI 生成时会自动带上；你可以直接修改或恢复默认。</div>
            <div class="action-grid-3">
              <button id="btn-subapi-preview-prompt" type="button" class="btn sm cyan">预览完整指令</button>
              <button id="btn-bible-copy" type="button" class="btn sm green">复制规则</button>
              <button id="btn-rules-restore-default" type="button" class="btn sm">恢复默认规则</button>
            </div>
            <pre id="subapi-prompt-box" class="code-box" style="display:none;"></pre>

            <label class="field">
              <span class="label">色彩字母表与部件编译规则（已默认填入）</span>
              <textarea id="subapi-slot-syntax" spellcheck="false" style="height:110px;font-family:var(--font-mono);font-size:11px;color:var(--cyan-hi);"></textarea>
            </label>
            <label class="field">
              <span class="label">像素画美学硬约束（已默认填入）</span>
              <textarea id="subapi-slot-aesthetic" spellcheck="false" style="height:96px;font-size:11.5px;color:var(--gold-hi);"></textarea>
            </label>
            <label class="field">
              <span class="label">参考图像素结构文本（上传参考图后自动填入）</span>
              <textarea id="subapi-slot-ref" spellcheck="false" style="height:86px;font-family:var(--font-mono);font-size:10.5px;color:var(--green-hi);" placeholder="点顶部「+ 传参考图」后会自动填入，也可手动粘贴..."></textarea>
            </label>
            <details style="margin-top:2px;">
              <summary style="cursor:pointer;font-size:11px;color:var(--sub);">高级：查看与导出完整像素美学手册 (.md)</summary>
              <div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;">
                <textarea id="bible-editor" spellcheck="false" style="height:130px;font-family:var(--font-mono);font-size:11px;"></textarea>
                <button id="btn-bible-export" type="button" class="btn sm cyan">导出美学手册 .md</button>
              </div>
            </details>
          </div>
        </details>
      </div>

      <!-- PAGE 2: ◆ 演出舞台（角色登场 / 战斗演出 / 检定过场 / 战利品结算 / 微过场动画） -->
      <div id="page-theater" class="page-view" style="display:none;">
        <div class="action-grid-5" id="theater-mode-bar" style="background:#090709;padding:4px;border:2px solid #4d3c25;">
          <button type="button" class="btn sm active" data-theater-mode="character">角色登场</button>
          <button type="button" class="btn sm" data-theater-mode="combat">战斗演出</button>
          <button type="button" class="btn sm" data-theater-mode="check">检定过场</button>
          <button type="button" class="btn sm" data-theater-mode="loot">战利结算</button>
          <button type="button" class="btn sm" data-theater-mode="vignette">微过场</button>
        </div>

        <div id="theater-ext-panel" style="display:none;flex-direction:column;gap:10px;">
          <section class="frame">
            <div class="frame-inner">
              <div class="frame-head">
                <div class="row" style="min-width:0;flex:1;flex-wrap:nowrap;">
                  <span id="ext-stage-gem" class="gem cyan"></span>
                  <span id="ext-stage-title" class="title">演出预览舞台</span>
                </div>
                <span id="ext-stage-tag" class="badge cyan">READY</span>
              </div>
              <div id="theater-ext-stage" class="stage-slot"></div>
              <div class="tele-bar">
                <div id="ext-tele-text" style="flex:1;min-width:0;word-break:break-all;">选择下方演出参数即可实时预览并更换演出效果</div>
              </div>
              <div class="quick-rail">
                <div class="action-grid-3">
                  <button id="btn-ext-replay" type="button" class="btn sm gold">↻ 重播演出</button>
                  <button id="btn-ext-preview" type="button" class="btn sm">⏸ 定格预览</button>
                  <button id="btn-ext-random" type="button" class="btn sm cyan">🎲 随机试演</button>
                </div>
              </div>
            </div>
          </section>

          <div id="ext-ctrl-combat" class="panel-box" style="display:none;">
            <div class="panel-title"><span>⚔ 战斗演出更换与世界包试演</span><span class="badge gold">COMBAT</span></div>
            <label class="field">
              <span class="label">招式文本（可填入自定义世界包武器/道具关键词）</span>
              <input id="ext-cbt-move" class="inp" type="text" value="骑士长剑重斩 [斩击/火/单体]" />
            </label>
            <div class="dna-grid">
              <label class="field"><span class="label">轨迹覆盖</span><select id="ext-cbt-traj" class="sel"><option value="">自动路由</option></select></label>
              <label class="field"><span class="label">材质覆盖</span><select id="ext-cbt-mat" class="sel"><option value="">自动材质</option></select></label>
              <label class="field"><span class="label">武器变体</span><select id="ext-cbt-var" class="sel"><option value="">自动变体</option></select></label>
              <label class="field"><span class="label">命中结果</span><select id="ext-cbt-out" class="sel"><option value="hit">常规命中</option><option value="crit">暴击重创</option><option value="miss">闪避/格挡</option><option value="fumble">大失败</option></select></label>
              <label class="field"><span class="label">节拍节奏</span><select id="ext-cbt-cad" class="sel"><option value="">自动节拍</option><option value="snap">瞬发</option><option value="standard">标准</option><option value="heavy_charge">蓄力</option><option value="delayed_burst">延迟爆发</option></select></label>
              <label class="field"><span class="label">信息条样式</span><select id="ext-cbt-ticker" class="sel"><option value="tactical">顶部战术条</option><option value="float">浮空招式牌</option><option value="minimal">底部极简条</option></select></label>
            </div>
          </div>

          <div id="ext-ctrl-check" class="panel-box" style="display:none;">
            <div class="panel-title"><span>🎲 非战检定过场控制</span><span class="badge cyan">CHECK</span></div>
            <label class="field"><span class="label">检定项目</span><input id="ext-chk-topic" class="inp" type="text" value="潜行渗透古堡密道" /></label>
            <div class="dna-grid">
              <label class="field"><span class="label">检定规则</span><select id="ext-chk-sys" class="sel"><option value="d20">d20 (DND/通用)</option><option value="d100">d100 (COC百分比)</option><option value="2d6">2d6 (PbtA)</option></select></label>
              <label class="field"><span class="label">检定结果</span><select id="ext-chk-out" class="sel"><option value="hit">成功通过</option><option value="crit">大成功/暴击</option><option value="miss">检定失败</option><option value="fumble">大失败</option></select></label>
              <label class="field"><span class="label">场景分类</span><select id="ext-chk-cat" class="sel"><option value="潜行渗透">潜行</option><option value="外交交涉">交涉</option><option value="奥术解析">奥术</option><option value="锻造修理">锻造</option><option value="侦查搜寻">察觉</option><option value="攀爬翻越">运动</option></select></label>
              <label class="field"><span class="label">优劣势修正</span><select id="ext-chk-adv" class="sel"><option value="0">无修正</option><option value="2">优势 +2</option><option value="-2">劣势 -2</option></select></label>
            </div>
          </div>

          <div id="ext-ctrl-loot" class="panel-box" style="display:none;">
            <div class="panel-title"><span>🎁 战利品 / 升级 / 结算过场</span><span class="badge gold">LOOT / LVUP</span></div>
            <div class="action-grid-3">
              <button type="button" class="btn sm active" data-ext-loot-mode="loot">战利品掉落</button>
              <button type="button" class="btn sm" data-ext-loot-mode="lvup">等级提升</button>
              <button type="button" class="btn sm" data-ext-loot-mode="settlement">v8.1.0 结算</button>
            </div>
            <label class="field"><span class="label">结算/战利品标题</span><input id="ext-loot-title" class="inp" type="text" value="黑曜堡宝箱开启" /></label>
          </div>

          <div id="ext-ctrl-vignette" class="panel-box" style="display:none;">
            <div class="panel-title"><span>🎞 微过场动画控制</span><span class="badge green">VIGNETTE</span></div>
            <div class="action-grid-4">
              <button type="button" class="btn sm active" data-ext-vig-type="location">切景</button>
              <button type="button" class="btn sm" data-ext-vig-type="rest">休整</button>
              <button type="button" class="btn sm" data-ext-vig-type="quest">任务</button>
              <button type="button" class="btn sm" data-ext-vig-type="crisis">危机</button>
            </div>
            <div class="dna-grid">
              <label class="field"><span class="label">过场标题/地点</span><input id="ext-vig-title" class="inp" type="text" value="黑曜堡中庭" /></label>
              <label class="field"><span class="label">环境天气</span><select id="ext-vig-weather" class="sel"><option value="dust">浮尘</option><option value="rain">细雨</option><option value="snow">飞雪</option><option value="embers">余烬</option><option value="fog">薄雾</option></select></label>
            </div>
          </div>
        </div>

        <div id="theater-char-wrap" style="display:flex;flex-direction:column;gap:12px;">
        <section id="stage-frame" class="frame">
          <div class="frame-inner">
            <div class="frame-head">
              <div class="row" style="min-width:0;flex:1;flex-wrap:nowrap;">
                <span id="stage-gem" class="gem"></span>
                <span id="stage-title" class="title">舞台暂无角色</span>
              </div>
              <span id="stage-mode-tag" class="badge gold">空舞台</span>
            </div>
            <div id="char-stage" class="stage-slot"></div>
            <div class="tele-bar">
              <div id="tele-text" style="flex:1;min-width:0;word-break:break-all;">点下方「✦ AI 创作」「+ 传参考图」或「+ 素体起步」添加第一位角色</div>
              <div class="row" style="flex-wrap:nowrap;">
                <button id="btn-prev-preset" type="button" class="btn sm" style="min-width:30px;">‹</button>
                <button id="btn-next-preset" type="button" class="btn sm" style="min-width:30px;">›</button>
              </div>
            </div>
            <div class="quick-rail">
              <div class="action-grid-3">
                <button id="btn-replay" type="button" class="btn sm gold">↻ 重播登场</button>
                <button id="btn-preview" type="button" class="btn sm">⏸ 静止定格</button>
                <button id="btn-edit-in-draw" type="button" class="btn sm cyan">✎ 画板精修</button>
              </div>
              <div class="action-grid-4">
                <button id="btn-cq-color" type="button" class="btn sm gold">原彩模式</button>
                <button id="btn-plaque" type="button" class="btn sm cyan">立绘框:关</button>
                <button id="btn-break" type="button" class="btn sm active">特效:开</button>
                <button id="btn-auto-subapi" type="button" class="btn sm green">AI开关:开</button>
              </div>
              <div class="mvu-wrap-row">
                <span class="sub-label" style="flex-shrink:0;">角色演出：</span>
                <select id="char-cutscene-mode" class="sel" style="flex:1;min-width:0;min-height:30px;padding:3px 24px 3px 8px;">
                  <option value="debut">登场亮相 (Debut)</option>
                  <option value="camp_flip">阵营蜕变 (Change · 倒戈/结盟)</option>
                  <option value="role_evolve">职阶进化 (Change · 升阶觉醒)</option>
                  <option value="status_shift">战损转变 (Change · 危机/恢复)</option>
                </select>
              </div>
            </div>
          </div>
        </section>

        <nav class="tab-bar">
          <button type="button" class="tab-btn active" data-tab-btn="roster">角色名录</button>
          <button type="button" class="tab-btn" data-tab-btn="dna">底模与自定件</button>
          <button type="button" class="tab-btn" data-tab-btn="shader">描边与色调</button>
        </nav>

        <section class="tab-panel" data-tab-panel="roster">
          <div class="panel-box">
            <div class="panel-title">
              <span>◆ 舞台角色名录</span>
              <span class="badge gold"><span id="roster-count">0</span> 位</span>
            </div>
            <div class="action-grid-4">
              <button id="btn-open-subapi" type="button" class="btn sm green">✦ AI 创作</button>
              <button id="btn-open-img2rig" type="button" class="btn sm gold">+ 传参考图</button>
              <button id="btn-open-import" type="button" class="btn sm cyan">导入角色</button>
              <button id="btn-new-template-char" type="button" class="btn sm">+ 素体起步</button>
            </div>
            <div id="roster-list" class="item-list"></div>
          </div>
          <div class="panel-box">
            <div class="panel-title">
              <span>封存为战斗立绘</span>
              <button id="btn-export-token" type="button" class="btn sm green">封存当前角色</button>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <select id="bank-scope-mode" class="btn sm" style="flex:0 0 auto;text-align:left;" title="按世界观隔离，防止同名角色串台">
                <option value="auto" selected>生效范围：当前世界观</option>
                <option value="global">生效范围：全局通用</option>
              </select>
              <input id="bank-aliases-input" type="text" class="inp" style="flex:1 1 130px;min-height:30px;font-size:16px;" placeholder="可选别名（逗号分隔，如：艾琳娜,圣女）" />
            </div>
            <div id="bank-list" class="item-list"></div>
          </div>
        </section>

        <section class="tab-panel" data-tab-panel="dna" style="display:none;">
          <div class="panel-box">
            <div class="panel-title">
              <span>中性底模与自定义部件装配</span>
              <div class="row">
                <button id="btn-random-dna" type="button" class="btn sm gold">随机神态/自定件</button>
                <button id="btn-reset-locks" type="button" class="btn sm">重置</button>
              </div>
            </div>
            <div class="panel-sub">底层已清除所有固定服装/发型预设；此处仅调节中性基础脸模与姿态，并挂载你在画板或参考图中拆出的自定义部件。</div>
            <div class="dna-grid">
              <label class="field"><span class="label">中性脸型</span><select id="lock-headbase" class="sel"><option value="auto">自动</option><option value="female">柔和脸（带腮红）</option><option value="universal">中性脸（淡腮红）</option><option value="male">冷峻/无腮红</option></select></label>
              <label class="field"><span class="label">神态表情</span><select id="lock-face" class="sel"><option value="auto">自动</option><option value="smile">微笑</option><option value="determined">坚毅</option><option value="cold">冷峻</option><option value="glow">亮瞳</option><option value="scarred">眼罩</option><option value="visor_scan">目镜扫光</option></select></label>
              <label class="field"><span class="label">站立姿态</span><select id="lock-pose" class="sel"><option value="auto">自动</option><option value="stand">标准站立</option><option value="float">轻盈浮空</option><option value="downed">倒地</option></select></label>
              <label class="field"><span class="label">自定义躯干槽</span><select id="lock-garb" class="sel"><option value="auto">中性素体</option></select></label>
              <label class="field"><span class="label">自定义头部槽</span><select id="lock-head" class="sel"><option value="auto">中性脸模</option><option value="none">无</option></select></label>
              <label class="field"><span class="label">自定义背饰槽</span><select id="lock-back" class="sel"><option value="auto">无</option><option value="none">无</option></select></label>
              <label class="field" style="display:none;"><select id="lock-hair" class="sel"><option value="auto">无</option></select></label>
              <label class="field" style="display:none;"><select id="lock-theme" class="sel"><option value="auto">中性</option></select></label>
              <label class="field" style="display:none;"><select id="lock-hand" class="sel"><option value="none">无</option></select></label>
              <label class="field" style="display:none;"><select id="lock-rig" class="sel"><option value="auto">自动</option><option value="human">人形</option></select></label>
              <label class="field" style="display:none;"><select id="lock-legs" class="sel"><option value="auto">默认</option></select></label>
            </div>
          </div>
          <div class="panel-box">
            <div class="panel-title">
              <span>◆ 自定义部件库</span>
              <span class="badge"><span id="partlib-count">0</span> 件</span>
            </div>
            <div class="panel-sub">可以把当前角色、画板图层或参考图自动拆成独立部件，随时混搭到其他角色身上。</div>
            <div class="action-grid-3">
              <button id="btn-import-cur-to-partlib" type="button" class="btn sm cyan">+ 拆当前角色</button>
              <button id="btn-toggle-builtin-lib" type="button" class="btn sm">仅用自定件</button>
              <button id="btn-reset-partlib" type="button" class="btn sm">清空自定件</button>
            </div>
            <div id="partlib-list" class="item-list"></div>
          </div>
        </section>

        <section class="tab-panel" data-tab-panel="shader" style="display:none;">
          <div class="panel-box">
            <div class="panel-title">
              <span>◆ 画面描边与舞台色调</span>
              <button id="btn-reset-shader" type="button" class="btn sm">恢复默认</button>
            </div>
            <label class="field">
              <span class="label">舞台动作</span>
              <select id="anim-preset" class="sel">
                <option value="theater">剧场节拍动作</option>
                <option value="idle">轻柔呼吸</option>
                <option value="float">浮空漂浮</option>
                <option value="none">静止不动</option>
              </select>
            </label>
            <div class="field">
              <span class="sub-label">外轮廓描边</span>
              <div class="action-grid-3">
                <button type="button" class="btn sm active" data-outline="auto">自动</button>
                <button type="button" class="btn sm" data-outline="none">无描边</button>
                <button type="button" class="btn sm" data-outline="cq02">细柔边</button>
                <button type="button" class="btn sm" data-outline="selout">色相柔边</button>
                <button type="button" class="btn sm" data-outline="px1">粗黑边</button>
                <button type="button" class="btn sm" data-outline="rim">暗底亮框</button>
              </div>
            </div>
            <div class="slider-row">
              <span>描边粗细</span>
              <input id="outline-ratio" type="range" min="0.10" max="0.40" step="0.02" value="0.20" />
              <span id="outline-ratio-val" style="text-align:right;color:var(--k3);">0.20</span>
            </div>
            <div class="section-div">
              <span class="sub-label">舞台背景色调</span>
              <div class="action-grid-2">
                <button type="button" class="btn sm active" data-pal="octopath_hd2d">✦ 暖金暗底</button>
                <button type="button" class="btn sm" data-pal="warm_ink">暖纸暗墨</button>
                <button type="button" class="btn sm" data-pal="classic_mono">黑白版画</button>
                <button type="button" class="btn sm" data-pal="gb_slate">冷灰掌机</button>
              </div>
            </div>
            <div class="section-div">
              <span class="sub-label">全局演出倍速与性能档位</span>
              <div class="dna-grid">
                <label class="field"><span class="label">播放倍速</span><select id="global-speed" class="sel"><option value="0.5">0.5× 慢放细看</option><option value="1" selected>1.0× 标准</option><option value="1.5">1.5× 轻快</option><option value="2">2.0× 极速</option></select></label>
                <label class="field"><span class="label">性能档位</span><select id="global-perf" class="sel"><option value="high">高帧 (30fps)</option><option value="retro" selected>复古 (15fps)</option><option value="eco">省电 (8fps)</option></select></label>
              </div>
            </div>
            <div class="section-div">
              <span class="sub-label">世界观氛围包（含自定义资产包）</span>
              <div id="shader-world-packs" class="action-grid-2">
                <button type="button" class="btn sm active" data-pack="realistic">写实</button>
                <button type="button" class="btn sm active" data-pack="fantasy">西幻</button>
              </div>
            </div>
          </div>
        </section>
      </div>

        </div>

      <!-- PAGE 3: ✎ 像素画板 -->
      <div id="page-freedraw" class="page-view" style="display:none;">
        <div class="panel-box">
          <div class="panel-title">
            <span id="fd-rig-title">✎ 像素画板</span>
            <div class="row">
              <button id="fd-revert-orig" type="button" class="btn sm">↺ 还原</button>
              <button id="fd-del-drawing" type="button" class="btn sm danger">删除</button>
            </div>
          </div>
          <div class="action-grid-3">
            <button id="fd-open-subapi" type="button" class="btn sm green">✦ AI 创作</button>
            <button id="fd-open-img2rig" type="button" class="btn sm gold">+ 传参考图</button>
            <button id="fd-new-blank" type="button" class="btn sm cyan">+ 空白画布</button>
          </div>
          <div class="action-grid-6">
            <button type="button" class="btn sm active" data-fd-tool="pencil">画笔</button>
            <button type="button" class="btn sm" data-fd-tool="eraser">橡皮</button>
            <button type="button" class="btn sm" data-fd-tool="line">直线</button>
            <button type="button" class="btn sm" data-fd-tool="fill">填充</button>
            <button type="button" class="btn sm" data-fd-tool="picker">吸管</button>
            <button type="button" class="btn sm" data-fd-tool="move">移动</button>
          </div>
          <div class="row-between">
            <div class="row">
              <button id="fd-mirror" type="button" class="btn sm">镜像:关</button>
              <button id="fd-grid" type="button" class="btn sm active">网格</button>
              <button id="fd-iso" type="button" class="btn sm cyan">单层编辑</button>
            </div>
            <div class="row">
              <button type="button" class="btn sm active" data-fd-zoom="fit">适配</button>
              <button type="button" class="btn sm" data-fd-zoom="6">6x</button>
              <button type="button" class="btn sm" data-fd-zoom="10">10x</button>
              <button type="button" class="btn sm" data-fd-zoom="14">14x</button>
              <button id="fd-undo" type="button" class="btn sm">撤销</button>
              <button id="fd-redo" type="button" class="btn sm">重做</button>
            </div>
          </div>
          <div id="fd-board-wrap" class="board-wrap bg-checker"><canvas id="fd-canvas"></canvas></div>
          <div class="row-between" style="font-size:10px;color:var(--sub);">
            <span id="fd-probe">点击画布开始绘制</span>
            <div class="row">
              <button type="button" class="btn sm active" data-fd-bg="checker">透明</button>
              <button type="button" class="btn sm" data-fd-bg="#ffffff">纯白</button>
              <button type="button" class="btn sm" data-fd-bg="#0d0a07">暗底</button>
            </div>
          </div>
          <div class="section-div">
            <div class="action-grid-3">
              <button id="fd-save-char" type="button" class="btn sm gold">存为立绘</button>
              <button id="fd-save-world" type="button" class="btn sm green">存世界包</button>
              <button id="fd-save-bone-part" type="button" class="btn sm cyan">存部件库</button>
            </div>
          </div>
        </div>

        <div class="panel-box">
          <div class="panel-title">
            <span>调色板与描边预览</span>
            <div class="row"><input id="fd-new-hex" type="color" value="#d2a34c" style="width:28px;height:26px;border:2px solid #59462f;background:transparent;padding:0;" /><button id="fd-add-color" type="button" class="btn sm cyan">+ 加色</button></div>
          </div>
          <div id="fd-pal-grid" class="pal-grid"></div>
          <div class="section-div">
            <span class="sub-label">画布描边预览</span>
            <div class="action-grid-5">
              <button type="button" class="btn sm" data-fd-outline="none">无边</button>
              <button type="button" class="btn sm active" data-fd-outline="cq02">细柔边</button>
              <button type="button" class="btn sm" data-fd-outline="selout">色相边</button>
              <button type="button" class="btn sm" data-fd-outline="px1">黑边</button>
              <button type="button" class="btn sm" data-fd-outline="rim">亮框</button>
            </div>
          </div>
        </div>

        <div class="panel-box">
          <div class="panel-title">
            <span>◆ 图层管理 · <span id="fd-tf-name" style="color:var(--cyan-hi);">-</span></span>
            <button id="fd-add-layer" type="button" class="btn sm cyan">+ 新建图层</button>
          </div>
          <div class="row-between">
            <select id="fd-blend" class="sel" style="flex:1 1 120px;min-width:0;min-height:32px;padding:3px 24px 3px 8px;"><option value="normal">混合：普通</option><option value="add">混合：发光</option><option value="screen">混合：滤色</option></select>
            <button id="fd-flipx" type="button" class="btn sm">⇄ 水平翻转</button>
            <button id="fd-reset-tf" type="button" class="btn sm">↺ 重置位置</button>
          </div>
          <div class="tf-grid">
            <label class="field"><span class="label">横移 X</span><input id="fd-x" class="inp" type="number" step="0.5" /></label>
            <label class="field"><span class="label">纵移 Y</span><input id="fd-y" class="inp" type="number" step="0.5" /></label>
            <label class="field"><span class="label">旋转°</span><input id="fd-a" class="inp" type="number" step="1" /></label>
            <label class="field"><span class="label">缩放</span><input id="fd-s" class="inp" type="number" step="0.1" /></label>
          </div>
          <div class="section-div">
            <div class="row-between">
              <span class="sub-label">特效/道具帧动效 · <span id="fd-frame-indicator" style="color:var(--gold-hi);">F1/1</span></span>
              <div class="row" style="flex-wrap:nowrap;">
                <button id="fd-frame-prev" type="button" class="btn sm">‹</button>
                <button id="fd-frame-next" type="button" class="btn sm">›</button>
                <button id="fd-frame-add" type="button" class="btn sm cyan">+帧</button>
                <button id="fd-frame-play" type="button" class="btn sm gold">▶ 播</button>
              </div>
            </div>
            <div class="mvu-wrap-row">
              <select id="fd-autoanim" class="sel" style="flex:1 1 140px;min-width:0;min-height:32px;padding:3px 24px 3px 8px;">
                <option value="none">自动动效：无（单帧）</option>
                <option value="sheen_sweep">流光扫过 (sheen_sweep)</option>
                <option value="flicker">焰影跃动 (flicker)</option>
                <option value="pulse_expand">中心脉冲 (pulse_expand)</option>
                <option value="jitter_arc">电弧抖动 (jitter_arc)</option>
                <option value="spin_slash">旋转斩环 (spin_slash)</option>
              </select>
              <button id="fd-autoanim-apply" type="button" class="btn sm green" style="flex-shrink:0;">一键合成帧</button>
            </div>
          </div>
          <div id="fd-layer-list" class="item-list"></div>
        </div>
      </div>

      <!-- PAGE 4: ❖ 资产图鉴 -->
      <div id="page-worldpack" class="page-view" style="display:none;">
        <div class="panel-box">
          <div class="panel-title">
            <span>◆ 已封存的战斗立绘 (<span id="vault-sprite-count">0</span>)</span>
            <span class="badge gold">自动同步到剧场</span>
          </div>
          <div class="panel-sub">你在舞台或画板中保存的角色立绘会统一收录在这里，可随时去画板微调或移除。</div>
          <div id="vault-sprite-list" class="item-list"></div>
        </div>

        <div class="panel-box">
          <div class="panel-title">
            <span>❖ 世界观资产包管理</span>
            <span class="badge cyan">导入 / 导出备份</span>
          </div>
          <div class="mvu-wrap-row">
            <select id="wp-select" class="sel" style="flex:1 1 140px;min-width:0;"></select>
            <button id="wp-new-pack" type="button" class="btn sm gold" style="flex-shrink:0;">+ 新建资产包</button>
          </div>
          <div class="action-grid-2">
            <button id="wp-toggle-enable" type="button" class="btn sm">✓ 已启用</button>
            <button id="wp-delete-pack" type="button" class="btn sm danger">删除资产包</button>
            <button id="wp-export-pack" type="button" class="btn sm cyan">导出备份文件</button>
            <span class="btn sm cyan" style="position:relative;overflow:hidden;cursor:pointer;">导入合并备份<input id="wp-import-file" type="file" accept=".json" style="position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer;" /></span>
          </div>
          <div id="wp-wa-tele" class="tele-bar" style="border:2px solid #4d3c25;"></div>
        </div>
        <div id="wp-assets-wrap" style="display:flex;flex-direction:column;gap:9px;"></div>
      </div>
    </main>
  </div>

  <div id="commit-wp-modal" class="modal-mask">
    <div class="modal">
      <div class="row-between"><strong style="font-family:var(--font-serif);font-size:13px;color:var(--gold-hi);">❖ 存入世界观秘宝包</strong><button id="btn-commit-wp-close" type="button" class="btn sm">关闭</button></div>
      <input id="commit-wp-entry-id" type="hidden" />
      <label class="field"><span class="label">目标秘宝包</span><select id="commit-wp-pack" class="sel"></select></label>
      <div class="dna-grid">
        <label class="field"><span class="label">素材类型</span><select id="commit-wp-slot" class="sel"><option value="weaponVariants">武器外观</option><option value="items">道具 / 奇物</option><option value="vfx">专属特效</option></select></label>
        <label class="field"><span class="label">素材名称</span><input id="commit-wp-label" class="inp" type="text" /></label>
      </div>
      <label class="field"><span class="label">触发关键词（用 | 分隔）</span><input id="commit-wp-regex" class="inp" type="text" placeholder="例：热能刀|高频刃" /></label>
      <div class="dna-grid">
        <label class="field"><span class="label">主题色调</span><select id="commit-wp-tone" class="sel"><option value="GOLD">鎏金 (GOLD)</option><option value="RED">绯红 (RED)</option><option value="CYAN">苍青 (CYAN)</option><option value="GREEN">翠绿 (GREEN)</option><option value="VIOLET">暮紫 (VIOLET)</option></select></label>
        <label class="field" id="commit-wp-autoroute-wrap"><span class="label">自动匹配路由</span><select id="commit-wp-autoroute" class="sel"><option value="1">开启（命中关键词自动替换）</option><option value="0">仅手动锁选</option></select></label>
      </div>
      <div id="commit-wp-wep-fields" class="dna-grid">
        <label class="field"><span class="label">对应武器大类</span><select id="commit-wp-parent" class="sel"><option value="blade_sword">剑</option><option value="blade_saber">刀</option><option value="blade_axe">斧 / 镰</option><option value="pierce_spear">矛 / 戟</option><option value="pierce_rapier">细剑 / 匕首</option><option value="blunt_hammer">锤 / 棒</option><option value="shot_bow">弓</option><option value="shot_crossbow">弩</option><option value="shot_firearm">枪械</option><option value="shot_staff">法杖 / 法典</option><option value="barrage_thrown">投掷物</option><option value="shield_tower">盾牌</option></select></label>
        <label class="field"><span class="label">动作模板</span><select id="commit-wp-motion" class="sel"><option value="melee_sweep">挥砍</option><option value="thrust">突刺</option><option value="projectile">抛射</option><option value="beam_cast">举杖施法</option><option value="shield_guard">举盾</option><option value="sky_drop">高空俯砸</option></select></label>
      </div>
      <div id="commit-wp-item-fields" class="dna-grid" style="display:none;">
        <label class="field"><span class="label">道具行为模式</span><select id="commit-wp-item-mode" class="sel"><option value="thrown_attack">投掷辅助 (thrown_attack)</option><option value="self_apply">自用补给 (self_apply)</option><option value="field_deploy">场地部署 (field_deploy)</option></select></label>
      </div>
      <div id="commit-wp-vfx-fields" class="dna-grid" style="display:none;">
        <label class="field"><span class="label">特效角色</span><select id="commit-wp-vfx-role" class="sel"><option value="trajectory">主轨迹 (trajectory)</option><option value="impact">命中爆点 (impact)</option><option value="material_overlay">材质叠加 (material_overlay)</option></select></label>
        <label class="field"><span class="label">特效锚点</span><select id="commit-wp-vfx-anchor" class="sel"><option value="target">目标中心 (target)</option><option value="attacker">行动者 (attacker)</option><option value="projectile">飞行弹道 (projectile)</option><option value="fullscreen">全屏覆盖 (fullscreen)</option></select></label>
        <label class="field"><span class="label">形态标签</span><select id="commit-wp-vfx-form" class="sel"><option value="斩击">斩击</option><option value="穿刺">穿刺</option><option value="钝击">钝击</option><option value="射击">射击</option><option value="弹幕">弹幕</option><option value="护盾">护盾</option><option value="治疗">治疗</option><option value="控制">控制</option><option value="异变">异变</option></select></label>
        <label class="field"><span class="label">属性标签</span><select id="commit-wp-vfx-elem" class="sel"><option value="无">无</option><option value="火">火</option><option value="冰">冰</option><option value="雷">雷</option><option value="毒">毒</option><option value="光">光</option><option value="暗">暗</option><option value="精神">精神</option></select></label>
      </div>
      <button id="btn-commit-wp-save" type="button" class="btn gold">✓ 保存并立即生效</button>
    </div>
  </div>

  <div id="import-modal" class="modal-mask">
    <div class="modal">
      <div class="row-between"><strong style="font-family:var(--font-serif);font-size:13px;color:var(--gold-hi);">◆ 导入角色卡或像素数据</strong><button id="btn-import-close" type="button" class="btn sm">关闭</button></div>
      <textarea id="import-text" style="height:150px;" placeholder="粘贴酒馆角色卡 JSON、角色档案文本，或本工坊导出的像素 JSON"></textarea>
      <button id="btn-import-apply" type="button" class="btn gold">解析并放入舞台</button>
    </div>
  </div>

  <div id="img2rig-modal" class="modal-mask">
    <div class="modal">
      <div class="row-between">
        <strong id="img2rig-modal-title" style="font-family:var(--font-serif);font-size:13px;color:var(--gold-hi);">◆ 上传参考图 · 拆层标注与保存</strong>
        <button id="btn-img2rig-close" type="button" class="btn sm">关闭</button>
      </div>
      <div id="img2rig-upload-wrap" style="display:flex;flex-direction:column;gap:8px;">
        <input id="img2rig-file" type="file" accept="image/*" class="inp" />
        <div class="mvu-img2rig-grid">
          <label class="field"><span class="label">像素网格</span><select id="img2rig-grid-size" class="sel"><option value="auto" selected>自动识别倍率</option><option value="32">32×32</option><option value="48">48×48</option><option value="64">64×64</option></select></label>
          <label class="field"><span class="label">色彩策略</span><select id="img2rig-max-colors" class="sel"><option value="auto" selected>原色保真</option><option value="16">精简 16 色</option><option value="32">32 色</option><option value="48">48 色</option></select></label>
          <label class="field"><span class="label">拆层方式</span><select id="img2rig-split-mode" class="sel"><option value="semantic_cq" selected>自动分部位</option><option value="skeletal_3">头/身/腿三层</option><option value="single">单层整图</option></select></label>
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:10px;background:var(--k0);border:2px solid #4d3c25;padding:8px;">
        <canvas id="img2rig-preview" style="width:72px;height:72px;image-rendering:pixelated;border:2px solid #59462f;background:#14100f;flex-shrink:0;"></canvas>
        <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:5px;">
          <input id="img2rig-ref-name" class="inp" type="text" style="min-height:28px;font-size:16px;padding:3px 7px;" placeholder="给这张参考图起个名字（如：自定义参考图）" />
          <span id="img2rig-stats" style="font-size:10.5px;color:var(--sub);line-height:1.4;">选好图片后会自动拆出各部位，你可以给每个部位写一句短介绍，帮 AI 读懂造型。</span>
        </div>
      </div>
      <div id="img2rig-parts-box" style="display:none;flex-direction:column;gap:6px;">
        <div class="row-between">
          <span class="sub-label">拆出的各部位（可填短介绍，取消勾选则不喂给 AI）</span>
          <button id="btn-img2rig-roundtrip" type="button" class="btn sm green" disabled>还原校验</button>
        </div>
        <div id="img2rig-part-anno-list" class="part-anno-list"></div>
      </div>
      <details class="panel-box" style="padding:7px 9px;">
        <summary style="cursor:pointer;font-size:11px;font-weight:700;color:var(--cyan-hi);">查看生成的参考文本 / 高级规则</summary>
        <div style="display:flex;flex-direction:column;gap:6px;margin-top:6px;">
          <textarea id="img2rig-isolated-text" readonly style="height:104px;font-family:var(--font-mono);font-size:10px;line-height:1.35;color:var(--green-hi);" placeholder="选择图片后自动生成参考文本..."></textarea>
          <div class="action-grid-3">
            <button id="btn-img2rig-copy-text" type="button" class="btn sm cyan" disabled>复制文本</button>
            <button id="btn-img2rig-show-rule" type="button" class="btn sm">查看规则</button>
            <button id="btn-img2rig-retranslate" type="button" class="btn sm" disabled>重新提取</button>
          </div>
          <textarea id="img2rig-rule-json" style="height:52px;font-family:var(--font-mono);font-size:10px;" placeholder='可选：粘贴自定义提取规则 JSON'></textarea>
        </div>
      </details>
      <div class="action-grid-2">
        <button id="btn-img2rig-send-subapi" type="button" class="btn green lg" disabled>确认存入参考图区并选用</button>
        <button id="btn-img2rig-apply" type="button" class="btn gold lg" disabled>◆ 直接放舞台</button>
      </div>
      <button id="btn-img2rig-partlib" type="button" class="btn sm cyan" disabled>将拆出的部位收入自定义部件库</button>
    </div>
  </div>

  <div id="mvu-dialog-mask" class="dialog-mask" role="dialog" aria-modal="true">
    <div id="mvu-dialog-box" class="dialog-box">
      <div id="mvu-dialog-title" class="dialog-title">操作确认</div>
      <div id="mvu-dialog-body" class="dialog-body"></div>
      <select id="mvu-dialog-select" class="sel" style="display:none;"></select>
      <input id="mvu-dialog-input" class="inp" type="text" style="display:none;" />
      <div class="dialog-actions">
        <button id="mvu-dialog-cancel" type="button" class="btn sm">取消</button>
        <button id="mvu-dialog-ok" type="button" class="btn sm gold">确定</button>
      </div>
    </div>
  </div>`
});

/* ===== MODULE: 02-ui-free-draw.js ===== */
/* ==================== 站内统一二次确认 & 提醒弹窗 (MVU_DIALOG) ==================== */
const MVU_ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
function escHtml(v) { return String(v ?? '').replace(/[&<>"']/g, ch => MVU_ESC_MAP[ch]); }
function safeCssHex(v, fb = '#888888') { const s = String(v || '').trim(); return /^#[0-9a-fA-F]{3,8}$/.test(s) ? s : fb; }

const MVU_DIALOG = (() => {
  let _resolver = null;
  let _doc = null;
  const getDoc = () => _doc || (typeof document !== 'undefined' ? document : null);
  function setDocument(d) { _doc = d || null; }
  function show({ title = '提示', message = '', confirmText = '确定', cancelText = '取消', danger = false, alertOnly = false, promptMode = false, defaultValue = '', placeholder = '', selectOptions = null }) {
    return new Promise((resolve) => {
      const doc = getDoc();
      if (!doc) { resolve(promptMode ? defaultValue : true); return; }
      const mask = doc.getElementById('mvu-dialog-mask');
      const box = doc.getElementById('mvu-dialog-box');
      const elTitle = doc.getElementById('mvu-dialog-title');
      const elBody = doc.getElementById('mvu-dialog-body');
      const elInput = doc.getElementById('mvu-dialog-input');
      const elSelect = doc.getElementById('mvu-dialog-select');
      const btnCancel = doc.getElementById('mvu-dialog-cancel');
      const btnOk = doc.getElementById('mvu-dialog-ok');
      if (!mask || !box || !btnOk) { resolve(promptMode ? defaultValue : true); return; }
      _resolver = resolve;
      box.classList.toggle('danger', Boolean(danger));
      elTitle.textContent = title;
      elBody.textContent = message;
      elBody.style.display = message ? 'block' : 'none';
      if (elInput) {
        elInput.style.display = promptMode ? 'block' : 'none';
        elInput.value = defaultValue || '';
        elInput.placeholder = placeholder || '';
      }
      if (elSelect) {
        if (Array.isArray(selectOptions) && selectOptions.length) {
          elSelect.innerHTML = selectOptions.map(o => '<option value="' + escHtml(o.value) + '">' + escHtml(o.label) + '</option>').join('');
          elSelect.style.display = 'block';
        } else {
          elSelect.style.display = 'none';
        }
      }
      btnOk.textContent = confirmText;
      btnOk.className = 'btn sm ' + (danger ? 'danger' : 'gold');
      btnCancel.textContent = cancelText;
      btnCancel.style.display = alertOnly ? 'none' : 'inline-flex';
      const close = (val) => {
        mask.classList.remove('open');
        btnOk.onclick = null; btnCancel.onclick = null; mask.onclick = null;
        const r = _resolver; _resolver = null;
        if (r) r(val);
      };
      btnOk.onclick = () => {
        if (Array.isArray(selectOptions) && selectOptions.length && promptMode) {
          close({ slot: elSelect.value, text: elInput.value.trim() });
        } else if (promptMode) {
          close(elInput.value.trim());
        } else {
          close(true);
        }
      };
      btnCancel.onclick = () => close(promptMode ? null : false);
      mask.onclick = (e) => { if (e.target === mask) close(alertOnly ? true : (promptMode ? null : false)); };
      mask.classList.add('open');
      if (promptMode && elInput) setTimeout(() => elInput.focus(), 40);
    });
  }
  return {
    setDocument,
    confirm: (opts) => show({ ...opts, alertOnly: false }),
    alert: (opts) => show({ ...opts, confirmText: opts.confirmText || '知道了', alertOnly: true }),
    prompt: (opts) => show({ ...opts, promptMode: true, alertOnly: false })
  };
})();

/* ==================== UI MODULE A: CQ_FREE_DRAW_STUDIO (v2.2 · 多帧/发光混合/双向保存) ==================== */
/* 仅依赖 CQPixelEngine v2.2+，零耦合于战斗或角色解析器，支持单帧/多帧特效与角色骨骼自由精修 */

const CQ_FREE_DRAW_STUDIO = ((Engine) => {
  'use strict';

  let _renderer = null; let _pointerUpHandler = null; let _doc = null; let _win = null;
  const resolveHostWin = (preferredWin) => {
    if (typeof ATOMIC_UTILS !== 'undefined' && typeof ATOMIC_UTILS.resolveHostWin === 'function') {
      return ATOMIC_UTILS.resolveHostWin(preferredWin);
    }
    if (preferredWin && typeof preferredWin === 'object') {
      try { if (preferredWin.top && preferredWin.top.localStorage) return preferredWin.top; } catch (_) {}
      return preferredWin;
    }
    try { if (typeof window !== 'undefined' && window && window.top && window.top.localStorage) return window.top; } catch (_) {}
    try { if (typeof globalThis !== 'undefined' && globalThis && globalThis.top && globalThis.top.localStorage) return globalThis.top; } catch (_) {}
    if (typeof window !== 'undefined' && window) return window;
    return typeof globalThis !== 'undefined' ? globalThis : {};
  };
  const getDoc = () => _doc || (typeof document !== 'undefined' ? document : null);
  const getWin = () => _win || (_doc && _doc.defaultView) || resolveHostWin();
  const getEngine = () => {
    if (!Engine) {
      const hw = resolveHostWin();
      Engine = (hw && hw.CQPixelEngine) || (typeof globalThis !== 'undefined' && globalThis.CQPixelEngine) || null;
    }
    if (!Engine) throw new Error('[CQ_FREE_DRAW_STUDIO] 缺少 CQPixelEngine');
    return Engine;
  };
  const getRenderer = () => {
    if (!_renderer) {
      _renderer = getEngine().createRenderer({
        createCanvas: (w, h) => {
          const d = getDoc();
          if (!d || typeof d.createElement !== 'function') return null;
          const c = d.createElement('canvas'); c.width = w; c.height = h; return c;
        }
      });
    }
    return _renderer;
  };
  let callbacks = { onCommitCharacter: null, onCommitWorldAsset: null, onSaveAsBonePart: null, onDeleteDrawing: null, onToast: null };

  const st = {
    rig: null,
    meta: { uid: null, label: '自由绘图', targetKind: 'character', packId: null, slotType: null, entryId: null, matchRegex: '', parentWeaponKey: 'blade_sword', motionPreset: 'melee_sweep', role: 'trajectory', anchor: 'target', mode: 'thrown_attack' },
    selectedLayerId: null,
    activeFrameIdx: 0,
    playingAnim: false,
    playTimer: null,
    tool: 'pencil',
    activeKey: 'W',
    mirrorX: false,
    showGrid: true,
    viewMode: 'assembled',
    zoomMode: 'fit',
    zoom: 10,
    bgMode: 'checker',
    outlineMode: 'cq02',
    outlineRatio: 0.20,
    renderP: 20,
    initialRigSnapshot: null,
    initialLayerTfs: {},
    history: [],
    redo: [],
    isDown: false,
    dirty: false,
    dragStart: null,
    lineStart: null
  };
  let elCanvas, ctx, elWrap, elLayerList, elPalGrid, elProbe, elMetaTitle;
  let _wrapResizeObs = null;
  let _wrapResizeHandler = null;
  let _wrapResizeTimer = null;

  function computeEffectiveZoom(gridW, gridH) {
    if (st.zoomMode !== 'fit') return Math.max(4, Math.min(18, Number(st.zoom) || 10));
    const gw = Math.max(8, Number(gridW) || 24);
    const gh = Math.max(8, Number(gridH) || 24);
    const winObj = getWin();
    const wrapW = (elWrap && elWrap.clientWidth > 60)
      ? Math.max(120, elWrap.clientWidth - 24)
      : Math.max(160, Math.min(460, ((winObj && winObj.innerWidth) || 375) - 56));
    const maxWZoom = Math.floor(wrapW / gw);
    const wrapH = (elWrap && elWrap.clientHeight > 120)
      ? Math.max(140, elWrap.clientHeight - 24)
      : 320;
    const maxHZoom = Math.floor(wrapH / gh);
    const fit = Math.min(maxWZoom, maxHZoom);
    return Math.max(4, Math.min(12, fit || 6));
  }

  function toast(msg, isErr = false) {
    if (typeof callbacks.onToast === 'function') callbacks.onToast(msg, isErr);
  }

  function makeBlankRig(name = '自由创作 24×24', size = 24) {
    return getEngine().normalizeRig({
      id: 'free_' + Date.now(), name, stageW: size, stageH: size, outlineMode: 'cq02', outlineRatio: 0.20,
      palette: {
        W: { hex: '#fff8e6', name: '古卷象牙白', group: '基础' },
        L: { hex: '#d9cbb4', name: '暖羊皮灰', group: '基础' },
        G: { hex: '#86735c', name: '青铜褐灰', group: '基础' },
        K: { hex: '#281f1a', name: '暖深墨', group: '基础' },
        F: { hex: '#ffe4c4', name: '暖肤亮部', group: '基础' },
        R: { hex: '#d44448', name: '蜡封绯红', group: '基础' },
        O: { hex: '#e69b3a', name: '烛火琥珀', group: '基础' },
        Y: { hex: '#f5d466', name: '鎏金高光', group: '基础' },
        V: { hex: '#44a86e', name: '药草翠绿', group: '基础' },
        C: { hex: '#44a8c4', name: '秘术苍青', group: '基础' },
        P: { hex: '#986cd6', name: '星象暮紫', group: '基础' }
      },
      layers: [{
        id: 'main_layer', name: '主图层', parentId: null, x: 2, y: 2, angle: 0, scaleX: 1, scaleY: 1, pivotX: 0.5, pivotY: 0.5,
        blendMode: 'normal', skipOutline: false,
        grid: Array.from({ length: Math.max(8, size - 4) }, () => '.'.repeat(Math.max(8, size - 4)))
      }]
    });
  }

  function getSelLayer() {
    if (!st.rig || !st.rig.layers.length) return null;
    return st.rig.layers.find(l => l.id === st.selectedLayerId) || st.rig.layers[st.rig.layers.length - 1];
  }

  function getFrameCount(layer) {
    return (layer && Array.isArray(layer.frames) && layer.frames.length > 0) ? layer.frames.length : 1;
  }

  function stopPlay() {
    if (st.playTimer) { clearInterval(st.playTimer); st.playTimer = null; }
    st.playingAnim = false;
  }

  function pushHist() {
    if (!st.rig) return;
    st.history.push(getEngine().clone({ rig: st.rig, selectedLayerId: st.selectedLayerId, activeFrameIdx: st.activeFrameIdx }));
    if (st.history.length > 35) st.history.shift();
    st.redo = [];
    syncUndoBtns();
  }

  function syncUndoBtns() {
    const u = getDoc().getElementById('fd-undo'), r = getDoc().getElementById('fd-redo');
    if (u) u.disabled = st.history.length === 0;
    if (r) r.disabled = st.redo.length === 0;
  }

  function render() {
    if (!st.rig || !elCanvas || !ctx) return;
    const sel = getSelLayer();
    const isoGrid = (st.viewMode === 'isolated' && sel)
      ? getEngine().resolveLayerGrid(sel, { frameIndex: st.activeFrameIdx })
      : null;
    const gridW = (isoGrid && isoGrid[0] && isoGrid[0].length) || st.rig.stageW || 24;
    const gridH = (isoGrid && isoGrid.length) || st.rig.stageH || 24;
    const effZoom = computeEffectiveZoom(gridW, gridH);
    const dpr = Math.min(2, Math.max(1, getWin().devicePixelRatio || 1));
    const P = Math.max(12, Math.round(effZoom * dpr));
    st.renderP = P;
    const comp = getRenderer().renderToCanvas(st.rig, {
      pixelScale: P,
      isolatedLayer: st.viewMode === 'isolated' ? sel : null,
      outlineMode: st.outlineMode,
      outlineRatio: st.outlineRatio,
      frameIndex: st.activeFrameIdx
    });
    if (!comp) return;
    elCanvas.width = comp.width;
    elCanvas.height = comp.height;
    elCanvas.style.width = Math.round(comp.width * (effZoom / P)) + 'px';
    elCanvas.style.height = Math.round(comp.height * (effZoom / P)) + 'px';
    ctx.clearRect(0, 0, elCanvas.width, elCanvas.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(comp, 0, 0);

    if (st.showGrid && P >= 8) {
      ctx.save();
      ctx.strokeStyle = st.bgMode === '#ffffff' ? 'rgba(0,0,0,0.14)' : 'rgba(255,240,200,0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= elCanvas.width; x += P) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, elCanvas.height); }
      for (let y = 0; y <= elCanvas.height; y += P) { ctx.moveTo(0, y + 0.5); ctx.lineTo(elCanvas.width, y + 0.5); }
      ctx.stroke();
      ctx.restore();
    }
  }

  function syncFrameUI() {
    const sel = getSelLayer();
    const fCnt = getFrameCount(sel);
    if (st.activeFrameIdx >= fCnt) st.activeFrameIdx = Math.max(0, fCnt - 1);
    const ind = getDoc()?.getElementById('fd-frame-indicator');
    if (ind) ind.textContent = `F${st.activeFrameIdx + 1}/${fCnt}`;
    const playBtn = getDoc()?.getElementById('fd-frame-play');
    if (playBtn) {
      playBtn.textContent = st.playingAnim ? '⏹ 停' : '▶ 播';
      playBtn.classList.toggle('danger', st.playingAnim);
      playBtn.classList.toggle('gold', !st.playingAnim);
    }
    const aaSel = getDoc()?.getElementById('fd-autoanim');
    if (aaSel && sel) aaSel.value = sel.autoAnim || 'none';
  }

  function syncLayerUI() {
    if (!st.rig || !elLayerList) return;
    elLayerList.innerHTML = '';
    for (let i = st.rig.layers.length - 1; i >= 0; i--) {
      const L = st.rig.layers[i];
      const gw = L.grid[0] ? L.grid[0].length : 0, gh = L.grid.length;
      const fCnt = getFrameCount(L);
      const blendTag = L.blendMode && L.blendMode !== 'normal' ? ` · ${L.blendMode.toUpperCase()}` : '';
      const row = getDoc().createElement('div');
      row.className = 'item-row' + (L.id === st.selectedLayerId ? ' selected' : '');
      row.innerHTML = `
        <div class="item-main">
          <div class="item-name">${escHtml(L.name)}${fCnt > 1 ? ' <span class="tag cyan">' + fCnt + '帧</span>' : ''}</div>
          <div class="item-sub">${gw}×${gh} · ${Number(L.angle || 0).toFixed(1)}°${escHtml(blendTag)}${L.parentId ? ' · 挂:' + escHtml(L.parentId) : ''}</div>
        </div>
        <div class="row" style="flex-wrap:nowrap;">
          <button type="button" class="btn sm" data-act="vis">${L.visible ? '👁' : '✕'}</button>
          <button type="button" class="btn sm danger" data-act="del" ${st.rig.layers.length <= 1 ? 'disabled' : ''}>🗑</button>
        </div>
      `;
      row.addEventListener('click', (e) => {
        const b = e.target.closest('[data-act]');
        if (b) {
          e.stopPropagation();
          if (b.dataset.act === 'vis') { pushHist(); L.visible = !L.visible; syncLayerUI(); render(); }
          if (b.dataset.act === 'del' && st.rig.layers.length > 1) {
            pushHist(); st.rig.layers.splice(i, 1);
            if (st.selectedLayerId === L.id) st.selectedLayerId = st.rig.layers[Math.min(i, st.rig.layers.length - 1)].id;
            syncAllUI(); render(); toast(`已删除图层「${L.name}」`);
          }
          return;
        }
        st.selectedLayerId = L.id;
        st.activeFrameIdx = 0;
        syncLayerUI(); syncTfUI(); syncFrameUI(); render();
      });
      elLayerList.appendChild(row);
    }
  }

  function syncTfUI() {
    const sel = getSelLayer();
    if (!sel) return;
    getDoc().getElementById('fd-tf-name').textContent = sel.name;
    getDoc().getElementById('fd-x').value = Number(sel.x || 0).toFixed(1);
    getDoc().getElementById('fd-y').value = Number(sel.y || 0).toFixed(1);
    getDoc().getElementById('fd-a').value = Number(sel.angle || 0).toFixed(1);
    getDoc().getElementById('fd-s').value = Number(sel.scaleX || 1).toFixed(2);
    getDoc().getElementById('fd-flipx').classList.toggle('active', !!sel.flipX);
    const blendSel = getDoc().getElementById('fd-blend');
    if (blendSel) blendSel.value = sel.blendMode || 'normal';
    const isoBtn = getDoc().getElementById('fd-iso');
    isoBtn.textContent = st.viewMode === 'isolated' ? '返回总装' : '单部件平铺';
    isoBtn.classList.toggle('gold', st.viewMode === 'isolated');
  }

  function syncPalUI() {
    if (!st.rig || !elPalGrid) return;
    elPalGrid.innerHTML = '';
    for (const [k, v] of Object.entries(st.rig.palette || {})) {
      const hex = typeof v === 'string' ? v : v.hex;
      const btn = getDoc().createElement('button');
      btn.type = 'button';
      btn.className = 'pal-chip' + (k === st.activeKey ? ' active' : '');
      btn.title = `${k}: ${typeof v === 'string' ? hex : v.name}`;
      btn.innerHTML = `<span class="dot" style="background:${safeCssHex(hex)}"></span>${escHtml(k)}`;
      btn.addEventListener('click', () => {
        st.activeKey = k;
        if (st.tool === 'eraser' || st.tool === 'move') setTool('pencil');
        syncPalUI();
      });
      elPalGrid.appendChild(btn);
    }
  }

  function setTool(t) {
    st.tool = t;
    getDoc().querySelectorAll('[data-fd-tool]').forEach(b => b.classList.toggle('active', b.dataset.fdTool === t));
  }

  function syncBg() {
    elWrap.classList.remove('bg-checker');
    elWrap.style.background = '';
    if (st.bgMode === 'checker') elWrap.classList.add('bg-checker');
    else elWrap.style.background = st.bgMode;
    getDoc().querySelectorAll('[data-fd-bg]').forEach(b => b.classList.toggle('active', b.dataset.fdBg === st.bgMode));
  }

  function syncAllUI() {
    if (elMetaTitle && st.rig) {
      const tag = st.meta.targetKind === 'world_asset' ? '[世界资产] ' : '[角色画布] ';
      elMetaTitle.textContent = `${tag}${st.meta.label || st.rig.name} (${st.rig.stageW}×${st.rig.stageH})`;
    }
    getDoc().querySelectorAll('[data-fd-outline]').forEach(b => b.classList.toggle('active', b.dataset.fdOutline === st.outlineMode));
    syncLayerUI(); syncTfUI(); syncFrameUI(); syncPalUI(); syncUndoBtns(); syncBg(); setTool(st.tool);
  }

  function getXY(ev) {
    const rect = elCanvas.getBoundingClientRect();
    return { mx: (ev.clientX - rect.left) * (elCanvas.width / rect.width), my: (ev.clientY - rect.top) * (elCanvas.height / rect.height) };
  }

  function paintCell(sel, c, r, key) {
    const E = getEngine();
    const fIdx = Array.isArray(sel.frames) ? st.activeFrameIdx : undefined;
    let chg = E.setPixel(sel, c, r, key, fIdx);
    if (st.mirrorX) {
      const g = E.resolveLayerGrid(sel, { frameIndex: st.activeFrameIdx });
      const gw = g[0] ? g[0].length : 0;
      if (E.setPixel(sel, gw - 1 - c, r, key, fIdx)) chg = true;
    }
    return chg;
  }

  function applyTool(mx, my, isFirst) {
    const E = getEngine();
    const sel = getSelLayer();
    if (!sel) return;
    const fOpts = { frameIndex: st.activeFrameIdx };
    if (st.tool === 'picker') {
      const hit = E.hitTest(st.rig, mx, my, st.renderP, { isolatedLayer: st.viewMode === 'isolated' ? sel : null, ...fOpts });
      if (hit && hit.ch !== '.' && st.rig.palette[hit.ch]) {
        st.activeKey = hit.ch; st.selectedLayerId = hit.layer.id;
        syncAllUI(); toast(`已吸取色阶 [${hit.ch}]`);
      }
      return;
    }
    if (st.tool === 'move' || st.tool === 'line') return;
    const cell = E.mapToCell(sel, mx, my, st.renderP, st.viewMode === 'isolated', st.rig, fOpts);
    if (!cell) return;
    const fIdx = Array.isArray(sel.frames) ? st.activeFrameIdx : undefined;
    if (st.tool === 'pencil') {
      if (isFirst && !st.dirty) { pushHist(); st.dirty = true; }
      if (paintCell(sel, cell.c, cell.r, st.activeKey)) render();
    } else if (st.tool === 'eraser') {
      if (isFirst && !st.dirty) { pushHist(); st.dirty = true; }
      if (paintCell(sel, cell.c, cell.r, '.')) render();
    } else if (st.tool === 'fill' && isFirst) {
      pushHist();
      if (E.floodFill(sel, cell.c, cell.r, st.activeKey, fIdx)) render();
    }
  }

  function loadRig(rigObj, meta = {}) {
    const E = getEngine();
    stopPlay();
    st.rig = E.normalizeRig(rigObj || makeBlankRig());
    st.initialRigSnapshot = E.clone(st.rig);
    st.initialLayerTfs = {};
    for (const L of st.rig.layers) st.initialLayerTfs[L.id] = { x: L.x, y: L.y, angle: L.angle, scaleX: L.scaleX, scaleY: L.scaleY, flipX: L.flipX, blendMode: L.blendMode || 'normal' };
    st.meta = {
      uid: meta.uid || null, label: meta.label || st.rig.name || '自由绘图',
      targetKind: meta.targetKind || 'character',
      packId: meta.packId || null, slotType: meta.slotType || null, entryId: meta.entryId || null,
      matchRegex: meta.matchRegex || '', parentWeaponKey: meta.parentWeaponKey || 'blade_sword',
      motionPreset: meta.motionPreset || 'melee_sweep', role: meta.role || 'trajectory',
      anchor: meta.anchor || 'target', mode: meta.mode || 'thrown_attack', toneKey: meta.toneKey || 'GOLD'
    };
    st.selectedLayerId = st.rig.layers.length ? st.rig.layers[st.rig.layers.length - 1].id : null;
    st.activeFrameIdx = 0;
    st.activeKey = Object.keys(st.rig.palette || {})[0] || 'W';
    st.outlineMode = st.rig.outlineMode || 'cq02';
    st.outlineRatio = st.rig.outlineRatio || 0.20;
    st.viewMode = 'assembled';
    st.history = []; st.redo = [];
    syncAllUI(); render();
  }

  function init(opts = {}) {
    const E = getEngine();
    dispose();
    _doc = (opts && opts.document) || (typeof document !== 'undefined' ? document : null);
    _win = (_doc && _doc.defaultView) || resolveHostWin();
    callbacks = { ...callbacks, ...opts };
    elCanvas = getDoc().getElementById('fd-canvas');
    ctx = elCanvas.getContext('2d');
    elWrap = getDoc().getElementById('fd-board-wrap');
    elLayerList = getDoc().getElementById('fd-layer-list');
    elPalGrid = getDoc().getElementById('fd-pal-grid');
    elProbe = getDoc().getElementById('fd-probe');
    elMetaTitle = getDoc().getElementById('fd-rig-title');

    elCanvas.addEventListener('pointerdown', (ev) => {
      stopPlay();
      elCanvas.setPointerCapture(ev.pointerId);
      const { mx, my } = getXY(ev);
      st.isDown = true; st.dirty = false;
      const sel = getSelLayer();
      if (st.tool === 'move' && st.viewMode === 'assembled' && sel) {
        pushHist(); st.dragStart = { mx, my, origX: sel.x, origY: sel.y };
      } else if (st.tool === 'line' && sel) {
        st.lineStart = E.mapToCell(sel, mx, my, st.renderP, st.viewMode === 'isolated', st.rig, { frameIndex: st.activeFrameIdx });
      } else { applyTool(mx, my, true); }
    });

    elCanvas.addEventListener('pointermove', (ev) => {
      const { mx, my } = getXY(ev);
      const sel = getSelLayer();
      const cell = sel ? E.mapToCell(sel, mx, my, st.renderP, st.viewMode === 'isolated', st.rig, { frameIndex: st.activeFrameIdx }) : null;
      if (elProbe) elProbe.textContent = cell ? `[${sel.name} F${st.activeFrameIdx + 1}] (${cell.c}, ${cell.r})` : `舞台 (${(mx / st.renderP).toFixed(1)}, ${(my / st.renderP).toFixed(1)})`;
      if (!st.isDown) return;
      if (st.tool === 'move' && st.dragStart && sel && st.viewMode === 'assembled') {
        sel.x = Number((st.dragStart.origX + (mx - st.dragStart.mx) / st.renderP).toFixed(2));
        sel.y = Number((st.dragStart.origY + (my - st.dragStart.my) / st.renderP).toFixed(2));
        syncTfUI(); render();
      } else { applyTool(mx, my, false); }
    });

    _pointerUpHandler = (ev) => {
      if (st.isDown && st.tool === 'line' && st.lineStart) {
        const sel = getSelLayer();
        const { mx, my } = getXY(ev);
        const end = sel ? E.mapToCell(sel, mx, my, st.renderP, st.viewMode === 'isolated', st.rig, { frameIndex: st.activeFrameIdx }) : null;
        if (sel && end) {
          pushHist();
          const fIdx = Array.isArray(sel.frames) ? st.activeFrameIdx : undefined;
          E.drawLine(sel, st.lineStart.c, st.lineStart.r, end.c, end.r, st.activeKey, fIdx);
          if (st.mirrorX) {
            const g = E.resolveLayerGrid(sel, { frameIndex: st.activeFrameIdx });
            const gw = g[0] ? g[0].length : 0;
            E.drawLine(sel, gw - 1 - st.lineStart.c, st.lineStart.r, gw - 1 - end.c, end.r, st.activeKey, fIdx);
          }
          render();
        }
      }
      st.isDown = false; st.dragStart = null; st.lineStart = null; st.dirty = false;
    };
    getWin().addEventListener('pointerup', _pointerUpHandler);

    getDoc().querySelectorAll('[data-fd-tool]').forEach(b => b.addEventListener('click', () => setTool(b.dataset.fdTool)));
    getDoc().querySelectorAll('[data-fd-bg]').forEach(b => b.addEventListener('click', () => { st.bgMode = b.dataset.fdBg; syncBg(); render(); }));
    getDoc().querySelectorAll('[data-fd-outline]').forEach(b => b.addEventListener('click', () => {
      st.outlineMode = b.dataset.fdOutline;
      if (st.rig) st.rig.outlineMode = st.outlineMode;
      syncAllUI(); render();
    }));

    getDoc().getElementById('fd-mirror').addEventListener('click', (e) => {
      st.mirrorX = !st.mirrorX; e.currentTarget.classList.toggle('active', st.mirrorX);
      e.currentTarget.textContent = st.mirrorX ? '镜像:开' : '镜像:关';
    });
    getDoc().getElementById('fd-grid').addEventListener('click', (e) => {
      st.showGrid = !st.showGrid; e.currentTarget.classList.toggle('active', st.showGrid); render();
    });
    getDoc().getElementById('fd-iso').addEventListener('click', () => {
      st.viewMode = st.viewMode === 'assembled' ? 'isolated' : 'assembled'; syncTfUI(); render();
    });
    getDoc().getElementById('fd-undo').addEventListener('click', () => {
      if (!st.history.length) return;
      st.redo.push(E.clone({ rig: st.rig, selectedLayerId: st.selectedLayerId, activeFrameIdx: st.activeFrameIdx }));
      const prev = st.history.pop();
      st.rig = prev.rig; st.selectedLayerId = prev.selectedLayerId; st.activeFrameIdx = prev.activeFrameIdx || 0;
      syncAllUI(); render();
    });
    getDoc().getElementById('fd-redo').addEventListener('click', () => {
      if (!st.redo.length) return;
      st.history.push(E.clone({ rig: st.rig, selectedLayerId: st.selectedLayerId, activeFrameIdx: st.activeFrameIdx }));
      const nxt = st.redo.pop();
      st.rig = nxt.rig; st.selectedLayerId = nxt.selectedLayerId; st.activeFrameIdx = nxt.activeFrameIdx || 0;
      syncAllUI(); render();
    });

    const bindNum = (id, fn) => {
      getDoc().getElementById(id).addEventListener('change', (e) => {
        const sel = getSelLayer(); const v = Number(e.target.value);
        if (!sel || Number.isNaN(v)) return;
        pushHist(); fn(sel, v); syncLayerUI(); render();
      });
    };
    bindNum('fd-x', (s, v) => { s.x = v; });
    bindNum('fd-y', (s, v) => { s.y = v; });
    bindNum('fd-a', (s, v) => { s.angle = v; });
    bindNum('fd-s', (s, v) => { s.scaleX = v; s.scaleY = v; });
    getDoc().getElementById('fd-flipx').addEventListener('click', () => {
      const sel = getSelLayer(); if (!sel) return;
      pushHist(); sel.flipX = !sel.flipX; syncTfUI(); render();
    });
    getDoc().getElementById('fd-blend').addEventListener('change', (e) => {
      const sel = getSelLayer(); if (!sel) return;
      pushHist();
      sel.blendMode = e.target.value;
      sel.skipOutline = sel.blendMode === 'add';
      syncLayerUI(); render();
      toast(`图层混合模式已切换为 ${sel.blendMode.toUpperCase()}`);
    });

    getDoc().getElementById('fd-add-layer').addEventListener('click', () => {
      if (!st.rig) return;
      pushHist();
      const id = 'part_' + Date.now();
      st.rig.layers.push({
        id, name: '新部件 ' + (st.rig.layers.length + 1), parentId: null, x: 4, y: 4, angle: 0, scaleX: 1, scaleY: 1, pivotX: 0.5, pivotY: 0.5,
        blendMode: 'normal', skipOutline: false, flipX: false, flipY: false, opacity: 1, visible: true, locked: false,
        grid: Array.from({ length: 16 }, () => '.'.repeat(16))
      });
      st.selectedLayerId = id; st.activeFrameIdx = 0;
      syncAllUI(); render(); toast('已新建 16×16 图层');
    });

    getDoc().getElementById('fd-add-color').addEventListener('click', () => {
      if (!st.rig) return;
      const hex = getDoc().getElementById('fd-new-hex').value;
      const pool = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
      let key = null;
      for (const ch of pool) if (!st.rig.palette[ch] && ch !== '.') { key = ch; break; }
      if (!key) { toast('色板键位已满', true); return; }
      pushHist();
      st.rig.palette[key] = { hex, name: '自定义 ' + hex, group: '自定义' };
      st.activeKey = key; syncPalUI(); toast(`已新增色阶 [${key}] ${hex}`);
    });

    getDoc().getElementById('fd-new-blank').addEventListener('click', () => {
      loadRig(makeBlankRig('自由创作 ' + new Date().toTimeString().slice(0, 5), 24), { uid: null, label: '新建自由画布' });
      toast('已新建 24×24 空白画布');
    });
    getDoc().getElementById('fd-del-drawing').addEventListener('click', () => {
      if (typeof callbacks.onDeleteDrawing === 'function') callbacks.onDeleteDrawing(st.meta);
    });
    getDoc().getElementById('fd-save-char').addEventListener('click', () => {
      if (!st.rig) return;
      if (typeof callbacks.onCommitCharacter === 'function') callbacks.onCommitCharacter(E.clone(st.rig), st.meta);
    });

    getDoc().getElementById('fd-reset-tf').addEventListener('click', () => {
      const sel = getSelLayer(); if (!sel) return;
      pushHist();
      const orig = st.initialLayerTfs[sel.id] || { x: 0, y: 0, angle: 0, scaleX: 1, scaleY: 1, flipX: false, blendMode: 'normal' };
      Object.assign(sel, orig, { skipOutline: orig.blendMode === 'add' });
      syncTfUI(); syncLayerUI(); render();
      toast('↺ 已重置当前图层变换与混合模式');
    });
    getDoc().getElementById('fd-revert-orig').addEventListener('click', async () => {
      if (!st.initialRigSnapshot) return;
      const ok = await MVU_DIALOG.confirm({
        title: '↺ 确认还原初始原图',
        message: '将丢弃当前画布中未保存的全部像素修改，退回打开时的初始状态。确定继续吗？',
        confirmText: '确认还原',
        danger: true
      });
      if (!ok) return;
      stopPlay(); pushHist();
      st.rig = E.clone(st.initialRigSnapshot);
      st.selectedLayerId = st.rig.layers.length ? st.rig.layers[st.rig.layers.length - 1].id : null;
      st.activeFrameIdx = 0;
      syncAllUI(); render();
      toast('↺ 已还原整个画布至打开前的初始原图');
    });
    getDoc().getElementById('fd-save-bone-part').addEventListener('click', () => {
      const sel = getSelLayer(); if (!sel || !st.rig) return;
      if (typeof callbacks.onSaveAsBonePart === 'function') callbacks.onSaveAsBonePart(E.clone(sel), E.clone(st.rig.palette || {}));
    });
    getDoc().getElementById('fd-save-world').addEventListener('click', () => {
      if (!st.rig) return;
      if (typeof callbacks.onCommitWorldAsset === 'function') callbacks.onCommitWorldAsset(E.clone(st.rig), st.meta);
    });

    getDoc().getElementById('fd-frame-prev')?.addEventListener('click', () => {
      const sel = getSelLayer(); const cnt = getFrameCount(sel); if (cnt <= 1) return;
      stopPlay(); st.activeFrameIdx = (st.activeFrameIdx - 1 + cnt) % cnt; syncFrameUI(); render();
    });
    getDoc().getElementById('fd-frame-next')?.addEventListener('click', () => {
      const sel = getSelLayer(); const cnt = getFrameCount(sel); if (cnt <= 1) return;
      stopPlay(); st.activeFrameIdx = (st.activeFrameIdx + 1) % cnt; syncFrameUI(); render();
    });
    getDoc().getElementById('fd-frame-add')?.addEventListener('click', () => {
      const sel = getSelLayer(); if (!sel) return;
      stopPlay(); pushHist();
      if (!Array.isArray(sel.frames) || !sel.frames.length) sel.frames = [E.clone(sel.grid)];
      const curGrid = sel.frames[st.activeFrameIdx] || sel.grid;
      sel.frames.splice(st.activeFrameIdx + 1, 0, E.clone(curGrid));
      sel.fps = sel.fps || 8;
      st.activeFrameIdx += 1;
      syncAllUI(); render(); toast(`已新增第 ${st.activeFrameIdx + 1} 帧`);
    });
    getDoc().getElementById('fd-frame-play')?.addEventListener('click', () => {
      const sel = getSelLayer(); const cnt = getFrameCount(sel);
      if (cnt <= 1) { toast('当前图层仅 1 帧，可点「+帧」或「一键合成帧」', true); return; }
      if (st.playingAnim) { stopPlay(); syncFrameUI(); return; }
      st.playingAnim = true; syncFrameUI();
      const interval = Math.max(60, Math.round(1000 / Math.max(1, Number(sel.fps) || 8)));
      st.playTimer = setInterval(() => {
        const s2 = getSelLayer(); const c2 = getFrameCount(s2);
        if (c2 <= 1) { stopPlay(); syncFrameUI(); return; }
        st.activeFrameIdx = (st.activeFrameIdx + 1) % c2;
        syncFrameUI(); render();
      }, interval);
    });
    getDoc().getElementById('fd-autoanim-apply')?.addEventListener('click', () => {
      const sel = getSelLayer(); if (!sel || !st.rig) return;
      const preset = getDoc().getElementById('fd-autoanim')?.value || 'none';
      stopPlay(); pushHist();
      if (preset === 'none') {
        E.restoreBaseGrid(sel);
        st.activeFrameIdx = 0;
        syncAllUI(); render(); toast('已还原为单帧静态图层');
        return;
      }
      if (!sel.baseGrid) sel.baseGrid = E.clone(sel.grid);
      const frames = E.synthesizeFrames(sel, preset, { frameCount: 4, palette: st.rig.palette });
      if (frames && frames.length) {
        sel.autoAnim = preset;
        sel.frames = frames;
        sel.fps = sel.fps || 8;
        st.activeFrameIdx = 0;
        syncAllUI(); render(); toast(`✓ 已按「${preset}」合成 ${frames.length} 帧动效`);
      }
    });

    getDoc().querySelectorAll('[data-fd-zoom]').forEach(b => b.addEventListener('click', () => {
      const zVal = String(b.dataset.fdZoom || '').trim().toLowerCase();
      if (zVal === 'fit') {
        st.zoomMode = 'fit';
      } else {
        st.zoomMode = 'fixed';
        st.zoom = Number(zVal) || 10;
      }
      getDoc().querySelectorAll('[data-fd-zoom]').forEach(x => x.classList.toggle('active', x === b));
      render();
    }));

    const scheduleFitRender = () => {
      if (st.zoomMode !== 'fit') return;
      if (_wrapResizeTimer) clearTimeout(_wrapResizeTimer);
      _wrapResizeTimer = setTimeout(() => { _wrapResizeTimer = null; if (st.zoomMode === 'fit') render(); }, 100);
    };
    const wObj = getWin();
    if (elWrap && wObj && typeof wObj.ResizeObserver === 'function') {
      try {
        _wrapResizeObs = new wObj.ResizeObserver(scheduleFitRender);
        _wrapResizeObs.observe(elWrap);
      } catch (_) { _wrapResizeObs = null; }
    } else if (wObj && typeof wObj.addEventListener === 'function') {
      _wrapResizeHandler = scheduleFitRender;
      try { wObj.addEventListener('resize', _wrapResizeHandler); } catch (_) {}
    }
    loadRig(makeBlankRig('自由创作 24×24', 24));
  }

  function dispose() {
    stopPlay();
    if (_wrapResizeTimer) { try { clearTimeout(_wrapResizeTimer); } catch (_) {} _wrapResizeTimer = null; }
    if (_wrapResizeObs) { try { _wrapResizeObs.disconnect(); } catch (_) {} _wrapResizeObs = null; }
    if (_wrapResizeHandler) { try { getWin().removeEventListener('resize', _wrapResizeHandler); } catch (_) {} _wrapResizeHandler = null; }
    if (_pointerUpHandler) { try { getWin().removeEventListener('pointerup', _pointerUpHandler); } catch (_) {} _pointerUpHandler = null; }
    if (_renderer) { try { if (typeof _renderer.dispose === 'function') _renderer.dispose(); } catch (_) {} _renderer = null; }
  }

  return { init, loadRig, render, stopPlay, dispose, makeBlankRig, getRig: () => (st.rig ? getEngine().clone(st.rig) : null), getMeta: () => ({ ...st.meta }) };
})(typeof CQPixelEngine !== 'undefined' ? CQPixelEngine : null);

/* ===== MODULE: 03-ui-workshop-shell.js ===== */
/* ==================== UI FRONTEND SHELL · 纯通用 1D 可挂载前端控制器 ==================== */
const MVU_WORKSHOP_FRONTEND = (() => {
  'use strict';
  const FRONTEND_VER = '10.0.0-unified-frontend';
  let _mounted = false;
  let _rootEl = null;
  let _styleEl = null;
  let _shellCleanup = null;

  function resolveHostWin(preferredWin) {
    if (typeof ATOMIC_UTILS !== 'undefined' && typeof ATOMIC_UTILS.resolveHostWin === 'function') {
      return ATOMIC_UTILS.resolveHostWin(preferredWin);
    }
    if (preferredWin && typeof preferredWin === 'object') {
      try { if (preferredWin.top && preferredWin.top.localStorage) return preferredWin.top; } catch (_) {}
      return preferredWin;
    }
    try { if (typeof window !== 'undefined' && window && window.top && window.top.localStorage) return window.top; } catch (_) {}
    try { if (typeof globalThis !== 'undefined' && globalThis && globalThis.top && globalThis.top.localStorage) return globalThis.top; } catch (_) {}
    if (typeof window !== 'undefined' && window) return window;
    return typeof globalThis !== 'undefined' ? globalThis : {};
  }

  function assertDependencies() {
    const missing = [];
    if (typeof MONO_KERNEL === 'undefined') missing.push('MONO_KERNEL (L1)');
    if (typeof WORLD_ADAPTERS === 'undefined') missing.push('WORLD_ADAPTERS (L1)');
    if (typeof MVU_ASSET_BRIDGE === 'undefined') missing.push('MVU_ASSET_BRIDGE (L1)');
    if (typeof CQPixelEngine === 'undefined') missing.push('CQPixelEngine (02-paint-engine-bundle.js)');
    if (typeof MVU_CHARACTER_RIG_LIB === 'undefined') missing.push('MVU_CHARACTER_RIG_LIB (02-paint-engine-bundle.js)');
    if (typeof MVU_CARD_ADAPTER === 'undefined') missing.push('MVU_CARD_ADAPTER (02-paint-engine-bundle.js)');
    if (typeof MVU_SUBAPI_PAINTER === 'undefined') missing.push('MVU_SUBAPI_PAINTER (02-paint-engine-bundle.js)');
    if (typeof MVU_SEMANTIC_CODEC === 'undefined') missing.push('MVU_SEMANTIC_CODEC (02-paint-engine-bundle.js)');
    if (typeof MVU_PART_LIB === 'undefined') missing.push('MVU_PART_LIB (02-paint-engine-bundle.js)');
    if (typeof MVU_CHAR_COMPILER === 'undefined') missing.push('MVU_CHAR_COMPILER (02-paint-engine-bundle.js)');
    if (typeof MVU_IMAGE_TO_RIG === 'undefined') missing.push('MVU_IMAGE_TO_RIG (02-paint-engine-bundle.js)');
    if (missing.length > 0) {
      throw new Error('[MVU_WORKSHOP_FRONTEND] 缺少前置依赖，请先加载 00-shared-atomic-kernel.js 与 02-paint-engine-bundle.js: ' + missing.join(', '));
    }
  }

  function unmount() {
    if (typeof _shellCleanup === 'function') { try { _shellCleanup(); } catch (_) {} _shellCleanup = null; }
    try { if (typeof MVU_DIALOG !== 'undefined' && typeof MVU_DIALOG.setDocument === 'function') MVU_DIALOG.setDocument(null); } catch (_) {}
    try { if (typeof CQ_FREE_DRAW_STUDIO !== 'undefined' && typeof CQ_FREE_DRAW_STUDIO.dispose === 'function') CQ_FREE_DRAW_STUDIO.dispose(); } catch (_) {}
    try { if (typeof CHARACTER_MODULE !== 'undefined' && typeof CHARACTER_MODULE.clearCache === 'function') CHARACTER_MODULE.clearCache(); } catch (_) {}
    try { if (_rootEl && _rootEl.parentNode) _rootEl.parentNode.removeChild(_rootEl); } catch (_) {}
    try { if (_styleEl && _styleEl.parentNode) _styleEl.parentNode.removeChild(_styleEl); } catch (_) {}
    _rootEl = null;
    _styleEl = null;
    _mounted = false;
  }

  function bootWorkshopShell(docIn) {
    const doc = docIn || (typeof document !== 'undefined' ? document : null);
    const win = resolveHostWin((doc && doc.defaultView) || null);
    const K = MONO_KERNEL, WA = WORLD_ADAPTERS, Bridge = MVU_ASSET_BRIDGE;
    const RigLib = MVU_CHARACTER_RIG_LIB, CardAdapter = MVU_CARD_ADAPTER;
    const P = typeof MVU_CHARACTER_PARSER !== 'undefined' ? MVU_CHARACTER_PARSER : null;
    const M = typeof CHARACTER_MODULE !== 'undefined' ? CHARACTER_MODULE : null;
    const CbtMod = typeof COMBAT_MODULE !== 'undefined' ? COMBAT_MODULE : null;
    const CbtParser = typeof MVU_COMBAT_PARSER !== 'undefined' ? MVU_COMBAT_PARSER : null;
    const ChkMod = typeof CHECK_MODULE !== 'undefined' ? CHECK_MODULE : null;
    const LootMod = typeof LOOT_MODULE !== 'undefined' ? LOOT_MODULE : null;
    const VigMod = typeof VIGNETTE_MODULE !== 'undefined' ? VIGNETTE_MODULE : null;
    const FreeDraw = CQ_FREE_DRAW_STUDIO, SubPainter = MVU_SUBAPI_PAINTER;
    const Codec = MVU_SEMANTIC_CODEC;

    // 注册高对比暖金暗底默认舞台色板
    if (typeof K.registerPalette === 'function') {
      K.registerPalette('octopath_hd2d', {
        name: '暖金暗底',
        K0: '#0e0b08', K1: '#261d15', K2: '#846f56', K3: '#f4ead6',
        RED:    { hi: '#ffdcd6', mid: '#cc4444', dark: '#631d1d' },
        GOLD:   { hi: '#fff3c8', mid: '#d4a246', dark: '#6e4e18' },
        CYAN:   { hi: '#d6f2f6', mid: '#449eb0', dark: '#1a4954' },
        GREEN:  { hi: '#daf5de', mid: '#489e68', dark: '#1d4d2f' },
        VIOLET: { hi: '#eddaf7', mid: '#966cc9', dark: '#452869' }
      });
      K.prefs.paletteId = 'octopath_hd2d';
      K.clearPatternCache();
      K.clearBackdropCache();
    }

    Bridge.hydrate(win);

    const PREFS_KEY = 'MVU_STUDIO_PREFS_V7';
    const STORAGE_BIBLE_KEY = 'MVU_CQ_MASTER_BIBLE_V95';
    const STORAGE_SYNTAX_KEY = 'MVU_CQ_MASTER_SYNTAX_V95';
    const STORAGE_AESTH_KEY = 'MVU_CQ_MASTER_AESTH_V95';

    const DEFAULT_BIBLE_MD = `# 《克鲁塞德战记》(Crusaders Quest) 主美级 1D/Unified32 像素公理（v3.5）
> 底层零预设，统一 32×32 矢量转像素 + CSG 布尔镂空 + 自动 4 阶顶光着色（autoShade）+ 材质感知柔边（rimStyle）+ 跨层接触阴影（AO）。
1. **3/4 朝右非对称张力**：底模面朝右，发型、帽冠可向左后方饱满鼓起，帽檐/刘海/领口中心略向右偏，杜绝死板扁平的正面左右对称方块。
2. **色块聚类（Cluster）与去锯齿**：用干净成片的色块构建二头身大头饱满体积，拒绝孤立 1px 噪点与生硬阶梯锯齿；中空、环形或分叉结构以 \`.\` 留足负空间。
3. **按材质切换描边（rimStyle）**：头发/服饰用 \`cq_selout\`（亮顶通透不勒黑圈、暗底收深），硬盔/重甲用 \`hard\`，白旗/羽翼/云雾/光效用 \`none\` 保留飘逸破边空气感。
4. **色相偏移 4 阶与零死黑**：禁用 \`#000000\`；拉开主色/辅色/点缀色明度与冷暖差，善用顶光弧高光带与引擎自动跨层 AO 压出层次厚度。`;

    const DEFAULT_SYNTAX_RULE = Codec.exportVisibleRulesText(null, { includeAesthetics: false });
    const DEFAULT_AESTHETIC_RULE = [
    '1. CQ 二头身灵魂与 3/4 非对称张力：底模为 3/4 朝右视角，头发/帽冠可向左侧后方饱满鼓起，帽檐/刘海/领口中心略向右偏，严禁画成扁平死板的正面左右对称积木。',
    '2. 色块聚类（Cluster）与去锯齿（Anti-Jaggy）：用干净成片的像素色块塑造饱满体积，杜绝孤立 1px 噪点与阶梯锯齿；中空、环形、框架或分叉必须用 "." 保留清晰负空间。',
    '3. 按材质区分描边（rimStyle）与顶光通透：头发与服饰优先 "cq_selout"（顶光亮沿通透不勒黑圈、暗底收深柔边），硬盔/重甲用 "hard"，白旗/羽翼/云雾/光效用 "none" 保留轻盈破边空气感。',
    '4. 色相偏移 4 阶明暗与零死黑：禁用 #000000；主色/辅色/点缀色拉开明度与冷暖色相差，善用顶光弧高光带与跨层接触阴影（帽檐压额发、下颌压领口）顶出立体厚度。'
  ].join('\n');

    function loadLs(key, fallback) {
      try { const v = win.localStorage && win.localStorage.getItem(key); if (v !== null && v !== '') return v; } catch (_) {}
      return fallback;
    }
    function saveLs(key, val) {
      try { if (win.localStorage) win.localStorage.setItem(key, val); } catch (_) {}
    }

    const studioPrefs = (() => {
      const def = { autoSubApiPaint: true };
      try { const raw = loadLs(PREFS_KEY, ''); if (raw) Object.assign(def, JSON.parse(raw) || {}); } catch (_) {}
      delete def.asciiCritique;
      win.__MVU_STUDIO_PREFS__ = def;
      return def;
    })();
    function saveStudioPrefs() {
      win.__MVU_STUDIO_PREFS__ = { ...studioPrefs };
      saveLs(PREFS_KEY, JSON.stringify(studioPrefs));
    }

    const bibleState = {
      text: loadLs(STORAGE_BIBLE_KEY, DEFAULT_BIBLE_MD)
    };
    const initSyntax = loadLs(STORAGE_SYNTAX_KEY, DEFAULT_SYNTAX_RULE);
    const initAesthetic = loadLs(STORAGE_AESTH_KEY, DEFAULT_AESTHETIC_RULE);
    SubPainter.setReservedSlots({ syntaxRuleSlot: initSyntax, aestheticRuleSlot: initAesthetic, isolatedRefSlot: '' });

    function loadSavedEntriesFromBank() {
      const out = [];
      const tokens = Bridge.listSpriteTokens();
      const bank = win.__MVU_SPRITE_BANK__;
      for (const tk of tokens) {
        const rec = bank && (bank.resolve ? bank.resolve(tk.name, { scopeId: tk.scopeId === 'global' ? '' : tk.scopeId }) : bank.get(tk.name));
        if (!rec || !rec.rig) continue;
        out.push({
          uid: 'saved_' + tk.name + '_' + (tk.updatedAt || Date.now()),
          scopeId: tk.scopeId === 'global' ? '' : tk.scopeId,
          kindTag: '已封存',
          label: tk.name,
          sub: `${tk.camp || '友方'} · ${tk.role || '自定义立绘'}`,
          loc: '像素工坊',
          customRig: CQPixelEngine.clone(rec.rig),
          parsed: { target: tk.name, coreName: tk.name, camp: tk.camp || '友方', role: tk.role || '角色', panel: 'HP:68 | AC:16', keywords: [], details: [] }
        });
      }
      return out;
    }

    function makeStarterTemplateEntry() {
      const uid = 'starter_' + Date.now().toString(36);
      let starterRig = null;
      try {
        const dec = Codec.decompileIsolatedTextToRig(Codec.buildMockHybridResponse('中性素体'), null, { rigLib: RigLib });
        if (dec && dec.rig) { starterRig = dec.rig; starterRig.name = '中性素体'; }
      } catch (_) {}
      return {
        uid, kindTag: '中性素体', label: '中性素体', sub: '纯通用 1D 解剖素体，可进画板精修或装配自定件', loc: '像素工坊', customRig: starterRig,
        parsed: { target: '中性素体', coreName: '中性素体', camp: '中立', role: '素体', panel: 'HP:60 | AC:14', keywords: [], details: [] }
      };
    }

    const initEntries = loadSavedEntriesFromBank();
    const store = {
      activePage: 'bible',
      entries: initEntries,
      activeUid: initEntries.length ? initEntries[0].uid : null,
      activePackId: null,
      cqColorMode: 'cq_orig', outlineMode: 'auto', outlineRatio: 0.20, animPreset: 'theater', plaquePreview: false, charCutsceneMode: 'debut',
      dnaLocks: { bodyRig: 'auto', headBase: 'auto', hairSlot: 'auto', headSlot: 'auto', faceSlot: 'auto', garbSlot: 'auto', handSlot: 'none', poseState: 'auto', legsSlot: 'auto', backSlot: 'auto', colorTheme: 'auto' },
      stageData: null
    };

    const getActiveEntry = () => store.entries.find(e => e.uid === store.activeUid) || store.entries[0] || null;
    const elStatusMsg = doc.getElementById('status-msg');
    let msgTimer = null;
    function showStatus(text, isErr = false) {
      elStatusMsg.textContent = text;
      elStatusMsg.className = 'msg show' + (isErr ? ' err' : '');
      clearTimeout(msgTimer);
      msgTimer = setTimeout(() => elStatusMsg.classList.remove('show'), 3600);
    }

    async function copyTextSafe(text, okMsg) {
      const str = String(text || '');
      let copied = false;
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(str);
          copied = true;
        }
      } catch (_) {}
      if (!copied) {
        try {
          const ta = doc.createElement('textarea');
          ta.value = str; ta.setAttribute('readonly', '');
          ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
          doc.body.appendChild(ta); ta.focus(); ta.select();
          copied = doc.execCommand('copy');
          doc.body.removeChild(ta);
        } catch (_) {}
      }
      showStatus(copied ? okMsg : '已选中内容，请手动按 Ctrl+C 复制');
    }

    function syncCssPal() {
      const p = K.getPal();
      const targetEl = _rootEl || doc.getElementById(MVU_WORKSHOP_TEMPLATE.ROOT_ID) || doc.documentElement;
      const s = targetEl && targetEl.style;
      if (!s || typeof s.setProperty !== 'function') return;
      s.setProperty('--k0', p.K0); s.setProperty('--k1', p.K1); s.setProperty('--k2', p.K2); s.setProperty('--k3', p.K3);
      s.setProperty('--red-mid', p.RED.mid); s.setProperty('--gold-mid', p.GOLD.mid);
      s.setProperty('--cyan-mid', p.CYAN.mid); s.setProperty('--green-mid', p.GREEN.mid); s.setProperty('--violet-mid', p.VIOLET.mid);
    }

    function resetLocks() {
      Object.keys(store.dnaLocks).forEach(k => { store.dnaLocks[k] = k === 'handSlot' ? 'none' : 'auto'; });
      ['rig', 'headbase', 'hair', 'head', 'face', 'garb', 'hand', 'pose', 'legs', 'back', 'theme'].forEach(id => {
        const el = doc.getElementById('lock-' + id);
        if (el) el.value = id === 'hand' ? 'none' : 'auto';
      });
    }

    function rebuildStageData() {
      const entry = getActiveEntry();
      const elTitle = doc.getElementById('stage-title'), elModeTag = doc.getElementById('stage-mode-tag'), elTele = doc.getElementById('tele-text');
      if (!P || !M) {
        store.stageData = null;
        elTitle.textContent = entry ? entry.label : '未加载 03 非战演出包';
        elModeTag.textContent = '仅绘图模式';
        elTele.textContent = '未检测到 03-noncombat-theater-bundle.js，角色舞台预览已静默降级；自由创作、画板与资产包可正常使用。';
        return;
      }
      if (!entry) {
        store.stageData = null;
        elTitle.textContent = '舞台暂无角色';
        elModeTag.textContent = '空舞台';
        elTele.textContent = '点下方「✦ 启程创作」「📱 传参考图」或「+ 素体起步」添加第一位角色';
        return;
      }
      const cmode = store.charCutsceneMode || 'debut';
      const synthPrevParsed = (cmode !== 'debut' && !entry.prevParsed)
        ? {
            ...entry.parsed,
            camp: cmode === 'camp_flip' ? (entry.parsed.camp === '敌方' ? '友方' : '敌方') : entry.parsed.camp,
            role: cmode === 'role_evolve' ? '见习旅人' : entry.parsed.role,
            details: cmode === 'status_shift' ? [{ k: '状态', v: '重伤濒危' }] : (entry.parsed.details || [])
          }
        : (entry.prevParsed || null);
      store.stageData = P.normalizeCharacterScene({
        parsed: entry.parsed, prevParsed: synthPrevParsed, scene: { loc: entry.loc || '像素工坊' },
        controlOverrides: {
          dnaLock: { ...store.dnaLocks }, cqColorMode: store.cqColorMode, outlineMode: store.outlineMode,
          outlineRatio: store.outlineRatio, animPreset: store.animPreset, plaquePreview: store.plaquePreview, customRig: entry.customRig || null,
          modeOverride: cmode === 'debut' ? 'debut' : 'change',
          changeKindOverride: cmode === 'debut' ? 'auto' : cmode
        }
      });
      const ch = store.stageData.roster.character;
      doc.getElementById('stage-gem').className = 'gem ' + ch.toneKey.toLowerCase();
      elTitle.textContent = ch.coreName;
      elModeTag.textContent = store.plaquePreview ? '立绘框预览' : (entry.customRig ? '1D作品' : entry.kindTag);
      elTele.innerHTML = entry.customRig
        ? `<span>图层：</span>${Number(entry.customRig.layers.length) || 0} 层 · <span>画布：</span>${Number(entry.customRig.stageW) || 0}×${Number(entry.customRig.stageH) || 0}`
        : `<span>当前穿搭：</span>${escHtml(ch.spriteDna.garbSlot)} · <span>描边：</span>${escHtml(store.outlineMode)}`;
    }

    const ctrl = M ? K.createStageController(doc.getElementById('char-stage'), 128, M, () => store.stageData, null, null, { autoPlay: true, isStudio: true }) : { pause() {}, replay() {}, showPreview() {}, destroy() {} };

    function switchPage(pageId, syncCurrentToDraw = false) {
      store.activePage = pageId;
      doc.getElementById('page-bible').style.display = pageId === 'bible' ? 'flex' : 'none';
      doc.getElementById('page-theater').style.display = pageId === 'theater' ? 'flex' : 'none';
      doc.getElementById('page-freedraw').style.display = pageId === 'freedraw' ? 'flex' : 'none';
      doc.getElementById('page-worldpack').style.display = pageId === 'worldpack' ? 'flex' : 'none';
      doc.querySelectorAll('[data-page-btn]').forEach(b => b.classList.toggle('active', b.dataset.pageBtn === pageId));
      if (pageId === 'freedraw') { ctrl.pause(); if (extState.ctrl) extState.ctrl.pause(); if (syncCurrentToDraw) loadCurrentEntryIntoFreeDraw(); else FreeDraw.render(); }
      else if (pageId === 'worldpack') { ctrl.pause(); if (extState.ctrl) extState.ctrl.pause(); FreeDraw.stopPlay(); renderAssetVaultPage(); }
      else if (pageId === 'bible') { ctrl.pause(); if (extState.ctrl) extState.ctrl.pause(); FreeDraw.stopPlay(); syncApiStatusBadge(); }
      else {
        FreeDraw.stopPlay();
        if (extState.mode !== 'character') { ctrl.pause(); if (extState.mode === 'combat') populateCombatSelectors(); rebuildExtStage(true); }
        else { rebuildStageData(); if (store.stageData) ctrl.replay(); }
      }
    }

    function loadCurrentEntryIntoFreeDraw() {
      const entry = getActiveEntry();
      if (!entry || !store.stageData) { FreeDraw.loadRig(FreeDraw.makeBlankRig('新建画布 24×24', 24), { uid: null, label: '新建画布', targetKind: 'character' }); return; }
      const ch = store.stageData.roster.character, pal = K.getPal();
      const resolved = RigLib.resolveRigAndPalette(ch.spriteDna, pal, K.getTone(pal, ch.toneKey), ch.toneKey, { cqColorMode: store.cqColorMode, customRig: entry.customRig });
      FreeDraw.loadRig(resolved.rig, { uid: entry.uid, label: entry.label, targetKind: 'character' });
    }

    function renderRosterUI() {
      const listEl = doc.getElementById('roster-list');
      doc.getElementById('roster-count').textContent = String(store.entries.length);
      listEl.innerHTML = '';
      if (!store.entries.length) {
        listEl.innerHTML = '<div class="empty-hint">舞台暂无角色。<br/>可前往「✦ 自由创作」AI 绘像或中性素体预览，也可点上方「+ 素体起步」。</div>';
        return;
      }
      for (const entry of store.entries) {
        const row = doc.createElement('div');
        row.className = 'item-row' + (entry.uid === store.activeUid ? ' selected' : '');
        row.innerHTML = `<div class="item-main"><div class="item-name"><span class="tag ${entry.customRig ? 'cyan' : 'gold'}">${escHtml(entry.kindTag)}</span>${escHtml(entry.label)}</div><div class="item-sub">${escHtml(entry.sub || '')}</div></div><div class="row" style="flex-wrap:nowrap;"><button type="button" class="btn sm cyan" data-edit="1">✎</button><button type="button" class="btn sm danger" data-del="1">✕</button></div>`;
        row.addEventListener('click', (e) => {
          if (e.target.closest('[data-del]')) { e.stopPropagation(); deleteEntryByUid(entry.uid); return; }
          if (e.target.closest('[data-edit]')) { e.stopPropagation(); selectEntry(entry.uid); switchPage('freedraw', true); return; }
          selectEntry(entry.uid);
        });
        listEl.appendChild(row);
      }
    }

    function selectEntry(uid) {
      if (!store.entries.some(e => e.uid === uid)) return;
      store.activeUid = uid; resetLocks(); renderRosterUI(); rebuildStageData();
      if (store.activePage === 'theater' && store.stageData) ctrl.replay();
    }

    function deleteEntryByUid(uid) {
      const idx = store.entries.findIndex(e => e.uid === uid);
      if (idx < 0) return;
      const removed = store.entries.splice(idx, 1)[0];
      if (removed?.parsed?.coreName) Bridge.removeSpriteToken(removed.parsed.coreName, removed.scopeId || '');
      if (store.activeUid === uid) {
        const next = store.entries[Math.min(idx, store.entries.length - 1)] || null;
        store.activeUid = next ? next.uid : null; resetLocks();
      }
      renderRosterUI(); renderVaultSprites(); rebuildStageData();
      if (store.activePage === 'theater' && store.stageData) ctrl.replay();
      showStatus(`已移除「${removed.label}」`);
    }

    const makeDocCanvas = (w, h) => { if (!doc || typeof doc.createElement !== 'function') return null; const c = doc.createElement('canvas'); c.width = w; c.height = h; return c; };
    const thumbRenderer = CQPixelEngine.createRenderer({ createCanvas: makeDocCanvas });

    function renderVaultSprites() {
      const list = Bridge.listSpriteTokens();
      for (const targetId of ['bank-list', 'vault-sprite-list']) {
        const el = doc.getElementById(targetId);
        if (!el) continue;
        el.innerHTML = '';
        if (!list.length) {
          el.innerHTML = '<div class="empty-hint">暂无已封存的战斗立绘。创作完成后点「存入舞台与立绘库」即可自动收录。</div>';
          continue;
        }
        for (const tk of list) {
          const row = doc.createElement('div'); row.className = 'item-row';
          const bankEntry = win.__MVU_SPRITE_BANK__ && (win.__MVU_SPRITE_BANK__.resolve ? win.__MVU_SPRITE_BANK__.resolve(tk.name, { scopeId: tk.scopeId === 'global' ? '' : tk.scopeId }) : win.__MVU_SPRITE_BANK__.get(tk.name));
          if (bankEntry && bankEntry.rig && targetId === 'vault-sprite-list') {
            const thumb = doc.createElement('canvas'); thumb.width = 36; thumb.height = 36;
            thumb.style.cssText = 'width:36px;height:36px;image-rendering:pixelated;border:1px solid rgba(210,161,72,0.45);background:#120e0a;flex-shrink:0;';
            try { thumbRenderer.renderToCanvas(bankEntry.rig, { canvas: thumb, pixelScale: 2, frameIndex: 0 }); } catch (_) {}
            row.appendChild(thumb);
          }
          const mainDiv = doc.createElement('div'); mainDiv.className = 'item-main';
          mainDiv.innerHTML = `<div class="item-name">${escHtml(tk.name)} <span class="tag gold">战斗立绘</span></div><div class="item-sub">${escHtml(tk.camp || '友方')} · ${escHtml(tk.role || '旅人')}${tk.scopeId && tk.scopeId !== 'global' ? ' · 范围:' + escHtml(tk.scopeId) : ''}</div>`;
          const actDiv = doc.createElement('div'); actDiv.className = 'row'; actDiv.style.flexWrap = 'nowrap';
          actDiv.innerHTML = '<button type="button" class="btn sm cyan" data-ed="1">✎</button><button type="button" class="btn sm danger" data-rm="1">✕ 移除</button>';
          actDiv.querySelector('[data-ed]').addEventListener('click', () => {
            if (bankEntry && bankEntry.rig) {
              FreeDraw.loadRig(bankEntry.rig, { targetKind: 'character', label: tk.name });
              switchPage('freedraw', false);
            }
          });
          actDiv.querySelector('[data-rm]').addEventListener('click', async () => {
            const ok = await MVU_DIALOG.confirm({ title: '确认移除战斗立绘', message: `确定要移除「${tk.name}」吗？`, confirmText: '确认移除', danger: true });
            if (!ok) return;
            Bridge.removeSpriteToken(tk.name, tk.scopeId === 'global' ? '' : tk.scopeId);
            renderVaultSprites(); showStatus(`✓ 已移除战斗立绘「${tk.name}」`);
          });
          row.appendChild(mainDiv); row.appendChild(actDiv);
          el.appendChild(row);
        }
      }
      const cntEl = doc.getElementById('vault-sprite-count');
      if (cntEl) cntEl.textContent = String(list.length);
    }

    function ensureActivePackId() {
      const packs = Bridge.listWorldPacks();
      if (!packs.length) { store.activePackId = null; return null; }
      if (!store.activePackId || !packs.some(p => p.packId === store.activePackId)) store.activePackId = packs[0].packId;
      return store.activePackId;
    }

    function syncPackSelectors() {
      const packs = Bridge.listWorldPacks(); ensureActivePackId();
      for (const sid of ['wp-select', 'subapi-target-pack', 'commit-wp-pack']) {
        const sel = doc.getElementById(sid); if (!sel) continue;
        sel.innerHTML = '';
        if (!packs.length) { const o = doc.createElement('option'); o.value = ''; o.textContent = '（暂无秘宝包，可点新建）'; sel.appendChild(o); }
        else {
          for (const p of packs) {
            const o = doc.createElement('option'); o.value = p.packId;
            o.textContent = `${p.label} (${p.counts.items}道 / ${p.counts.weaponVariants}武 / ${p.counts.vfx}效)`;
            if (p.packId === store.activePackId) o.selected = true;
            sel.appendChild(o);
          }
        }
      }
    }

    function renderAssetVaultPage() {
      renderVaultSprites();
      syncPackSelectors();
      const pack = store.activePackId ? Bridge.getWorldPack(store.activePackId) : null;
      const elEn = doc.getElementById('wp-toggle-enable'), elDel = doc.getElementById('wp-delete-pack'), elExp = doc.getElementById('wp-export-pack');
      const elWrap = doc.getElementById('wp-assets-wrap'), elTele = doc.getElementById('wp-wa-tele');

      elTele.innerHTML = `<span>当前已启用秘宝：</span>道具 ${WA.getActiveItems().length} · 武器 ${WA.getActiveWeaponVariants().length} · 特效 ${WA.getActiveVfx().length}`;
      elEn.disabled = !pack; elDel.disabled = !pack; elExp.disabled = !pack;

      if (!pack) {
        elEn.textContent = '暂无秘宝包';
        elWrap.innerHTML = '<div class="empty-hint">暂无自定义世界观秘宝包。点击「+ 新建秘宝包」后即可收藏专属武器、道具与特效。</div>';
        return;
      }
      elEn.textContent = pack.enabled ? '✓ 已启用' : '⏸ 已停用';
      elEn.classList.toggle('green', pack.enabled);
      elWrap.innerHTML = '';

      for (const sec of [
        { key: 'weaponVariants', title: '⚔ 武器外观', tagCls: 'gold' },
        { key: 'items', title: '🎒 道具与奇物', tagCls: 'cyan' },
        { key: 'vfx', title: '⚡ 专属特效', tagCls: '' }
      ]) {
        const entries = Object.values(pack[sec.key] || {});
        const box = doc.createElement('div'); box.className = 'panel-box';
        box.innerHTML = `<div class="panel-title"><span>${sec.title} (${entries.length})</span></div>`;
        if (!entries.length) {
          const h = doc.createElement('div'); h.className = 'empty-hint'; h.textContent = '暂无条目'; box.appendChild(h);
        } else {
          const list = doc.createElement('div'); list.className = 'item-list';
          for (const item of entries) {
            const row = doc.createElement('div'); row.className = 'item-row';
            const thumb = doc.createElement('canvas'); thumb.width = 36; thumb.height = 36;
            thumb.style.cssText = 'width:36px;height:36px;image-rendering:pixelated;border:1px solid rgba(210,161,72,0.45);background:#120e0a;flex-shrink:0;';
            if (item.rig) { try { thumbRenderer.renderToCanvas(item.rig, { canvas: thumb, pixelScale: 2, frameIndex: 0 }); } catch (_) {} }
            const mainDiv = doc.createElement('div'); mainDiv.className = 'item-main';
            mainDiv.innerHTML = `<div class="item-name"><span class="tag ${escHtml(sec.tagCls)}">${escHtml(item.label || item.name)}</span></div><div class="item-sub">关键词：${escHtml(item.matchRegex || '默认')}</div>`;
            const actDiv = doc.createElement('div'); actDiv.className = 'row'; actDiv.style.flexWrap = 'nowrap';
            actDiv.innerHTML = '<button type="button" class="btn sm cyan" data-ed="1">✎</button><button type="button" class="btn sm danger" data-rm="1">✕</button>';
            actDiv.querySelector('[data-ed]').addEventListener('click', () => {
              FreeDraw.loadRig(item.rig, { targetKind: 'world_asset', packId: pack.packId, slotType: sec.key, entryId: item.id, label: item.label || item.name, matchRegex: item.matchRegex || '', parentWeaponKey: item.parentWeaponKey, motionPreset: item.motionPreset, role: item.role, anchor: item.anchor, mode: item.mode, toneKey: item.toneKey });
              switchPage('freedraw', false);
            });
            actDiv.querySelector('[data-rm]').addEventListener('click', () => { Bridge.removePackEntry(pack.packId, sec.key, item.id); renderAssetVaultPage(); showStatus('已删除素材条目'); });
            row.appendChild(thumb); row.appendChild(mainDiv); row.appendChild(actDiv);
            list.appendChild(row);
          }
          box.appendChild(list);
        }
        elWrap.appendChild(box);
      }
    }

    doc.getElementById('btn-prev-preset').addEventListener('click', () => { if (!store.entries.length) return; const i = store.entries.findIndex(e => e.uid === store.activeUid); selectEntry(store.entries[(i - 1 + store.entries.length) % store.entries.length].uid); });
    doc.getElementById('btn-next-preset').addEventListener('click', () => { if (!store.entries.length) return; const i = store.entries.findIndex(e => e.uid === store.activeUid); selectEntry(store.entries[(i + 1) % store.entries.length].uid); });
    doc.getElementById('btn-replay').addEventListener('click', () => store.stageData && ctrl.replay());
    doc.getElementById('btn-preview').addEventListener('click', () => store.stageData && ctrl.showPreview());
    doc.getElementById('btn-edit-in-draw').addEventListener('click', () => switchPage('freedraw', true));
    doc.getElementById('btn-cq-color').addEventListener('click', (e) => {
      store.cqColorMode = store.cqColorMode === 'cq_orig' ? 'mvu' : 'cq_orig';
      e.currentTarget.textContent = store.cqColorMode === 'cq_orig' ? '原彩模式' : '版画套色';
      e.currentTarget.classList.toggle('gold', store.cqColorMode === 'cq_orig');
      rebuildStageData(); K.repaintAllActiveStages();
    });
    doc.getElementById('btn-plaque').addEventListener('click', (e) => {
      store.plaquePreview = !store.plaquePreview;
      e.currentTarget.textContent = store.plaquePreview ? '立绘框:开' : '立绘框:关';
      e.currentTarget.classList.toggle('active', store.plaquePreview);
      rebuildStageData(); K.repaintAllActiveStages();
    });
    doc.getElementById('btn-break').addEventListener('click', (e) => {
      K.prefs.enableFrameBreak = !K.prefs.enableFrameBreak;
      e.currentTarget.classList.toggle('active', K.prefs.enableFrameBreak);
      e.currentTarget.textContent = K.prefs.enableFrameBreak ? '特效:开' : '特效:关';
      rebuildStageData(); if (store.stageData) ctrl.replay();
    });
    const elAutoAiBtn = doc.getElementById('btn-auto-subapi');
    function syncAutoSubApiBtn() {
      if (!elAutoAiBtn) return;
      const on = Boolean(studioPrefs.autoSubApiPaint);
      elAutoAiBtn.textContent = on ? 'AI开关:开' : 'AI开关:关';
      elAutoAiBtn.className = 'btn sm ' + (on ? 'green' : 'danger');
    }
    syncAutoSubApiBtn();
    if (elAutoAiBtn) elAutoAiBtn.addEventListener('click', () => {
      studioPrefs.autoSubApiPaint = !studioPrefs.autoSubApiPaint;
      saveStudioPrefs(); syncAutoSubApiBtn();
      showStatus(studioPrefs.autoSubApiPaint ? '✓ 已开启 AI 绘图接口调用' : '⏸ 已暂停 AI 接口调用（仅本地运行）');
    });

    doc.getElementById('btn-new-template-char').addEventListener('click', () => {
      const starter = makeStarterTemplateEntry();
      store.entries.unshift(starter);
      store.activeUid = starter.uid;
      resetLocks(); renderRosterUI(); rebuildStageData();
      if (store.stageData) ctrl.replay();
      showStatus('✓ 已添加一个中性通用素体，可进画板编辑或挂载自定件');
    });

    function resolveActiveBankScopeId() {
      const scopeSel = doc.getElementById('bank-scope-mode')?.value || 'auto';
      if (scopeSel !== 'auto' || !WA) return '';
      if (typeof WA.getEnabledPacks === 'function') {
        const packs = WA.getEnabledPacks() || [];
        const custom = packs.find(p => p && typeof p === 'object' && p.isCustomAssetPack && p.id);
        if (custom) return String(custom.id).trim();
      }
      if (typeof WA.getEnabledPackIds === 'function') {
        const ids = WA.getEnabledPackIds() || [];
        const nonBuiltin = ids.find(id => id && id !== 'realistic' && id !== 'fantasy');
        if (nonBuiltin) return String(nonBuiltin).trim();
        if (ids[0]) return String(ids[0]).trim();
      }
      return '';
    }

    doc.getElementById('btn-export-token').addEventListener('click', () => {
      const entry = getActiveEntry(); if (!store.stageData || !entry) { showStatus('请先创建或选择一个角色', true); return; }
      const ch = store.stageData.roster.character, pal = K.getPal();
      const resolved = RigLib.resolveRigAndPalette(ch.spriteDna, pal, K.getTone(pal, ch.toneKey), ch.toneKey, { cqColorMode: store.cqColorMode, customRig: entry.customRig });
      const activePackId = resolveActiveBankScopeId();
      entry.scopeId = activePackId;
      const rawAliases = (doc.getElementById('bank-aliases-input')?.value || '').split(/[,，、;；]/).map(s => s.trim()).filter(Boolean);
      Bridge.saveSpriteToken(ch.coreName, {
        scopeId: activePackId, aliases: rawAliases, rig: resolved.rig, dna: ch.spriteDna,
        meta: { camp: ch.camp, role: ch.role, toneKey: ch.toneKey, cqColorMode: store.cqColorMode }
      });
      renderVaultSprites(); showStatus(`✓ 已封存「${ch.coreName}」到战斗立绘库`);
    });

    doc.querySelectorAll('[data-outline]').forEach(btn => btn.addEventListener('click', () => {
      store.outlineMode = btn.dataset.outline;
      doc.querySelectorAll('[data-outline]').forEach(b => b.classList.toggle('active', b === btn));
      rebuildStageData(); K.repaintAllActiveStages();
    }));
    let _ratioRaf = 0;
    doc.getElementById('outline-ratio').addEventListener('input', (e) => {
      store.outlineRatio = Number(e.target.value);
      doc.getElementById('outline-ratio-val').textContent = store.outlineRatio.toFixed(2);
      const _raf = win.requestAnimationFrame || requestAnimationFrame;
      if (!_ratioRaf) _ratioRaf = _raf(() => { _ratioRaf = 0; rebuildStageData(); K.repaintAllActiveStages(); });
    });
    doc.querySelectorAll('[data-pal]').forEach(btn => btn.addEventListener('click', () => {
      K.prefs.paletteId = btn.dataset.pal;
      doc.querySelectorAll('[data-pal]').forEach(b => b.classList.toggle('active', b === btn));
      K.clearPatternCache(); K.clearBackdropCache(); syncCssPal(); rebuildStageData(); K.repaintAllActiveStages();
    }));
    doc.querySelectorAll('[data-pack]').forEach(btn => btn.addEventListener('click', () => {
      WA.togglePack(btn.dataset.pack); const en = WA.getEnabledPackIds();
      doc.querySelectorAll('[data-pack]').forEach(b => b.classList.toggle('active', en.includes(b.dataset.pack)));
      rebuildStageData(); if (store.stageData) ctrl.replay();
    }));
    doc.getElementById('anim-preset').addEventListener('change', (e) => { store.animPreset = e.target.value; rebuildStageData(); if (store.stageData) ctrl.replay(); });

    const lockMap = { 'lock-rig': 'bodyRig', 'lock-headbase': 'headBase', 'lock-hair': 'hairSlot', 'lock-head': 'headSlot', 'lock-face': 'faceSlot', 'lock-garb': 'garbSlot', 'lock-hand': 'handSlot', 'lock-pose': 'poseState', 'lock-legs': 'legsSlot', 'lock-back': 'backSlot', 'lock-theme': 'colorTheme' };
    Object.entries(lockMap).forEach(([elId, key]) => {
      const el = doc.getElementById(elId);
      if (!el) return;
      el.addEventListener('change', (e) => {
        if (!store.entries.length) {
          const starter = makeStarterTemplateEntry();
          store.entries.unshift(starter); store.activeUid = starter.uid; renderRosterUI();
        }
        const entry = getActiveEntry();
        if (entry) entry.customRig = null;
        store.dnaLocks[key] = e.target.value;
        rebuildStageData(); if (store.stageData) ctrl.replay();
      });
    });
    doc.getElementById('btn-reset-locks').addEventListener('click', () => { resetLocks(); rebuildStageData(); if (store.stageData) ctrl.replay(); });
    doc.getElementById('btn-random-dna').addEventListener('click', () => {
      if (!store.entries.length) {
        const starter = makeStarterTemplateEntry();
        store.entries.unshift(starter); store.activeUid = starter.uid; renderRosterUI();
      }
      const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
      const entry = getActiveEntry(); if (entry) entry.customRig = null;
      const builtinOff = MVU_PART_LIB.isBuiltinDisabled();
      const customKeys = (slot) => MVU_PART_LIB.listParts(slot).map(p => 'cpart:' + p.id);
      if (builtinOff && MVU_PART_LIB.listParts().length === 0) {
        showStatus('当前仅用自定义部件模式且部件库为空，请先拆入自定义部件', true);
        return;
      }
      const pickSlot = (slot, builtins) => {
        const c = customKeys(slot);
        if (builtinOff) return c.length ? pick(c) : 'none';
        const pool = builtins.concat(c);
        return pool.length ? pick(pool) : 'auto';
      };
      const rnd = {
        bodyRig: 'human',
        headBase: pick(MVU_CHAR_COMPILER.VALID_HEAD_BASES),
        hairSlot: 'none',
        headSlot: pickSlot('head', ['none']),
        faceSlot: pick(MVU_CHAR_COMPILER.VALID_FACES),
        garbSlot: pickSlot('torso', ['neutral']),
        colorTheme: 'NEUTRAL',
        handSlot: 'none',
        legsSlot: pickSlot('legs', ['auto']),
        backSlot: pickSlot('back', ['none']),
        poseState: pick(['stand', 'float'])
      };
      Object.assign(store.dnaLocks, rnd);
      Object.entries(lockMap).forEach(([elId, key]) => { const el = doc.getElementById(elId); if (el && rnd[key] !== undefined) el.value = rnd[key]; });
      rebuildStageData(); if (store.stageData) ctrl.replay();
      showStatus('🎲 已随机切换中性神态与自定义部件');
    });

    doc.getElementById('wp-select').addEventListener('change', (e) => { store.activePackId = e.target.value || null; renderAssetVaultPage(); });
    doc.getElementById('wp-new-pack').addEventListener('click', async () => {
      const nm = await MVU_DIALOG.prompt({ title: '+ 新建世界观秘宝包', message: '输入秘宝包名称（如：自定义世界观资产包）', defaultValue: '自定义世界观资产包', confirmText: '创建' });
      if (!nm || !nm.trim()) return;
      const pid = 'pack_' + Date.now().toString(36);
      Bridge.createWorldPack(pid, { label: nm.trim(), description: '自定义秘宝包', enabled: true });
      store.activePackId = pid; renderAssetVaultPage(); showStatus(`✓ 已新建「${nm.trim()}」`);
    });
    doc.getElementById('wp-toggle-enable').addEventListener('click', () => {
      const p = store.activePackId ? Bridge.getWorldPack(store.activePackId) : null; if (!p) return;
      Bridge.setWorldPackEnabled(p.packId, !p.enabled); renderAssetVaultPage();
      showStatus(!p.enabled ? `✓ 已启用「${p.label}」` : `已停用「${p.label}」`);
    });
    doc.getElementById('wp-delete-pack').addEventListener('click', async () => {
      const p = store.activePackId ? Bridge.getWorldPack(store.activePackId) : null; if (!p) return;
      const ok = await MVU_DIALOG.confirm({ title: '确认删除秘宝包', message: `即将永久删除「${p.label}」及其全部素材，此操作不可撤销。`, confirmText: '确认删除', danger: true });
      if (!ok) return;
      Bridge.deleteWorldPack(p.packId); store.activePackId = null; renderAssetVaultPage();
      showStatus(`✓ 已删除「${p.label}」`);
    });
    doc.getElementById('wp-export-pack').addEventListener('click', () => {
      const p = store.activePackId ? Bridge.exportWorldPack(store.activePackId) : null; if (!p) return;
      const a = doc.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' }));
      a.download = `${p.packId}.worldpack.json`; a.click(); URL.revokeObjectURL(a.href);
    });
    doc.getElementById('wp-import-file').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      const r = new FileReader(); r.onload = () => {
        try { const res = Bridge.importWorldPack(JSON.parse(String(r.result || '')), { mergeMode: 'merge', autoEnable: true }); store.activePackId = res.packId; renderAssetVaultPage(); showStatus(`✓ 已导入合并「${res.label}」`); }
        catch (err) { showStatus('✕ ' + err.message, true); } e.target.value = '';
      }; r.readAsText(f);
    });

    const elCommitWpModal = doc.getElementById('commit-wp-modal'); let pendingFdRig = null;
    function openCommitWorldModal(rig, meta) {
      pendingFdRig = rig;
      if (!Bridge.listWorldPacks().length) { const pid = 'pack_' + Date.now().toString(36); Bridge.createWorldPack(pid, { label: '默认秘宝包', enabled: true }); store.activePackId = pid; }
      syncPackSelectors();
      if (meta.packId) doc.getElementById('commit-wp-pack').value = meta.packId;
      doc.getElementById('commit-wp-slot').value = meta.slotType || 'weaponVariants';
      doc.getElementById('commit-wp-label').value = meta.label || rig.name || '自定义素材';
      doc.getElementById('commit-wp-regex').value = meta.matchRegex || meta.label || rig.name || '';
      doc.getElementById('commit-wp-parent').value = meta.parentWeaponKey || 'blade_sword';
      doc.getElementById('commit-wp-motion').value = meta.motionPreset || 'melee_sweep';
      doc.getElementById('commit-wp-entry-id').value = meta.entryId || '';
      doc.getElementById('commit-wp-tone').value = meta.toneKey || 'GOLD';
      doc.getElementById('commit-wp-autoroute').value = meta.autoRoute === false ? '0' : '1';
      doc.getElementById('commit-wp-item-mode').value = meta.mode || 'thrown_attack';
      doc.getElementById('commit-wp-vfx-role').value = meta.role || 'trajectory';
      doc.getElementById('commit-wp-vfx-anchor').value = meta.anchor || 'target';
      doc.getElementById('commit-wp-vfx-form').value = meta.form || '斩击';
      doc.getElementById('commit-wp-vfx-elem').value = meta.elem || '无';
      const syncCommitFields = (stVal) => {
        doc.getElementById('commit-wp-wep-fields').style.display = stVal === 'weaponVariants' ? 'grid' : 'none';
        doc.getElementById('commit-wp-autoroute-wrap').style.display = stVal === 'weaponVariants' ? 'flex' : 'none';
        doc.getElementById('commit-wp-item-fields').style.display = stVal === 'items' ? 'grid' : 'none';
        doc.getElementById('commit-wp-vfx-fields').style.display = stVal === 'vfx' ? 'grid' : 'none';
      };
      syncCommitFields(doc.getElementById('commit-wp-slot').value);
      elCommitWpModal.classList.add('open');
    }
    doc.getElementById('commit-wp-slot').addEventListener('change', (e) => {
      const v = e.target.value;
      doc.getElementById('commit-wp-wep-fields').style.display = v === 'weaponVariants' ? 'grid' : 'none';
      doc.getElementById('commit-wp-autoroute-wrap').style.display = v === 'weaponVariants' ? 'flex' : 'none';
      doc.getElementById('commit-wp-item-fields').style.display = v === 'items' ? 'grid' : 'none';
      doc.getElementById('commit-wp-vfx-fields').style.display = v === 'vfx' ? 'grid' : 'none';
    });
    doc.getElementById('btn-commit-wp-close').addEventListener('click', () => elCommitWpModal.classList.remove('open'));
    doc.getElementById('btn-commit-wp-save').addEventListener('click', () => {
      if (!pendingFdRig) return;
      const packId = doc.getElementById('commit-wp-pack').value, slotType = doc.getElementById('commit-wp-slot').value;
      const label = doc.getElementById('commit-wp-label').value.trim() || '自定义素材';
      const matchRegex = doc.getElementById('commit-wp-regex').value.trim() || label;
      const existingId = doc.getElementById('commit-wp-entry-id').value.trim();
      const toneKey = doc.getElementById('commit-wp-tone').value || 'GOLD';
      const entry = { id: existingId || (slotType + '_' + Date.now().toString(36)), label, name: label, matchRegex, toneKey, rig: pendingFdRig };
      if (slotType === 'weaponVariants') {
        entry.parentWeaponKey = doc.getElementById('commit-wp-parent').value;
        entry.motionPreset = doc.getElementById('commit-wp-motion').value;
        entry.autoRoute = doc.getElementById('commit-wp-autoroute').value === '1';
      } else if (slotType === 'items') {
        entry.mode = doc.getElementById('commit-wp-item-mode').value || 'thrown_attack';
      } else {
        entry.role = doc.getElementById('commit-wp-vfx-role').value || 'trajectory';
        entry.anchor = doc.getElementById('commit-wp-vfx-anchor').value || 'target';
        entry.form = doc.getElementById('commit-wp-vfx-form').value || '斩击';
        entry.elem = doc.getElementById('commit-wp-vfx-elem').value || '无';
      }
      Bridge.upsertPackEntry(packId, slotType, entry); store.activePackId = packId; elCommitWpModal.classList.remove('open');
      switchPage('worldpack'); showStatus(`✓ 已保存「${label}」并启用`);
    });

    const subCfg = SubPainter.loadPainterConfig();
    const elSubCreation = doc.getElementById('subapi-creation-mode'), elSubSubMode = doc.getElementById('subapi-sub-mode');
    const elSubPrompt = doc.getElementById('subapi-prompt'), elSubExtra = doc.getElementById('subapi-extra-prompt');
    const elSubPromptBox = doc.getElementById('subapi-prompt-box'), elSubPrev = doc.getElementById('subapi-preview'), elSubStats = doc.getElementById('subapi-stats');
    const elSubBtnDraw = doc.getElementById('btn-subapi-draw'), elSubBtnApply = doc.getElementById('btn-subapi-apply'), elSubBtnAscii = doc.getElementById('btn-subapi-view-ascii');
    const elSlotSyntax = doc.getElementById('subapi-slot-syntax'), elSlotAesth = doc.getElementById('subapi-slot-aesthetic'), elSlotRef = doc.getElementById('subapi-slot-ref');
    const elRefPill = doc.getElementById('wizard-ref-pill'), elRefText = doc.getElementById('wizard-ref-text'), elBtnClearRef = doc.getElementById('btn-clear-ref');
    const elBibleEditor = doc.getElementById('bible-editor');
    const subPrevRenderer = CQPixelEngine.createRenderer({ createCanvas: makeDocCanvas });
    let pendingSubResult = null;

    if (elSlotSyntax) elSlotSyntax.value = initSyntax;
    if (elSlotAesth) elSlotAesth.value = initAesthetic;
    if (elBibleEditor) elBibleEditor.value = bibleState.text;

    if (elSubBtnAscii) {
      elSubBtnAscii.addEventListener('click', async () => {
        if (!pendingSubResult || !pendingSubResult.rig) return;
        const vp = Codec.renderRigToAsciiViewport(pendingSubResult.rig);
        await MVU_DIALOG.alert({
          title: `👁 2D 总装字符透视图 (${vp.width}×${vp.height})`,
          message: vp.text || '(空画布)',
          confirmText: '关闭'
        });
      });
    }

    function syncRefPill() {
      const txt = (SubPainter.getReservedSlots().isolatedRefSlot || '').trim();
      if (txt) {
        const m = txt.match(/name:\s*([^|\n]+)/);
        const nm = m ? m[1].trim() : '参考图';
        const slots = (txt.match(/=== \[SLOT:/g) || []).length;
        elRefPill.classList.remove('empty');
        elRefText.textContent = `✓ 已载入参考手稿「${nm}」（已拆 ${slots} 个部位，AI 将自动参考）`;
        elBtnClearRef.style.display = 'inline-flex';
      } else {
        elRefPill.classList.add('empty');
        elRefText.textContent = '当前未附带参考图（将按默认通用 1D 语义规范生成）';
        elBtnClearRef.style.display = 'none';
      }
    }
    syncRefPill();

    function syncApiStatusBadge() {
      const b = doc.getElementById('api-status-badge');
      if (!b) return;
      const ready = subCfg.channelMode === 'tavern_profile' || Boolean(subCfg.apiUrl && subCfg.model);
      b.textContent = ready ? `已就绪 · ${subCfg.model || '酒馆预设'}` : '待配置接口';
      b.className = 'badge ' + (ready ? 'green' : 'gold');
    }

    function syncSubModeUI() {
      const cm = elSubCreation.value; elSubSubMode.innerHTML = '';
      const opts = cm === 'world_pack_asset'
        ? [['weaponVariants', '⚔ 武器外观'], ['items', '🎒 道具 / 奇物'], ['vfx', '⚡ 专属特效']]
        : [['v6_full_slot', '全槽 1D 自由生成（默认·推荐）'], ['part_patch', '给当前角色 1D 增绘部件'], ['full_rig', '底层自由多图层 Rig 生成']];
      for (const [v, t] of opts) { const o = doc.createElement('option'); o.value = v; o.textContent = t; elSubSubMode.appendChild(o); }
      doc.getElementById('subapi-pack-row').style.display = cm === 'world_pack_asset' ? 'flex' : 'none';
      elSubBtnApply.textContent = cm === 'world_pack_asset' ? '🌍 存入秘宝包并启用' : '◆ 存入舞台与立绘库';
      syncPackSelectors();
    }

    function openAiPage(cm = 'character_token', sm = null) {
      elSubCreation.value = cm; syncSubModeUI(); if (sm) elSubSubMode.value = sm;
      switchPage('bible', false);
    }

    const VALID_API_SOURCES = new Set(['openai', 'claude', 'makersuite', 'custom']);
    const normApiSource = (v) => {
      const s = String(v || '').trim();
      return VALID_API_SOURCES.has(s) ? s : 'openai';
    };
    const elSubSource = doc.getElementById('subapi-source');

    function saveSubCfg() {
      subCfg.channelMode = doc.getElementById('subapi-chan').value;
      if (elSubSource) subCfg.apiSource = normApiSource(elSubSource.value);
      subCfg.apiUrl = doc.getElementById('subapi-url').value.trim();
      subCfg.apiKey = doc.getElementById('subapi-key').value.trim();
      subCfg.model = doc.getElementById('subapi-model').value.trim();
      subCfg.extraPrompt = elSubExtra.value;
      SubPainter.savePainterConfig(subCfg);
      syncApiStatusBadge();
    }
    doc.getElementById('subapi-chan').value = subCfg.channelMode || 'direct_fetch';
    subCfg.apiSource = normApiSource(subCfg.apiSource);
    if (elSubSource) elSubSource.value = subCfg.apiSource;
    doc.getElementById('subapi-url').value = subCfg.apiUrl || '';
    doc.getElementById('subapi-key').value = subCfg.apiKey || '';
    doc.getElementById('subapi-model').value = subCfg.model || '';
    elSubExtra.value = subCfg.extraPrompt || '';
    syncSubModeUI();
    syncApiStatusBadge();

    ['subapi-chan', 'subapi-source', 'subapi-url', 'subapi-key', 'subapi-model', 'subapi-extra-prompt'].forEach(id => doc.getElementById(id)?.addEventListener('change', saveSubCfg));
    elSubCreation.addEventListener('change', syncSubModeUI);

    doc.getElementById('char-cutscene-mode')?.addEventListener('change', (e) => {
      store.charCutsceneMode = e.target.value || 'debut';
      rebuildStageData();
      if (store.stageData) ctrl.replay();
    });

    let _ruleTimer = null;
    const saveRulesDebounced = () => {
      clearTimeout(_ruleTimer);
      _ruleTimer = setTimeout(() => {
        const refVal = (elSlotRef && elSlotRef.value || '').trim();
        SubPainter.setReservedSlots({
          syntaxRuleSlot: elSlotSyntax.value,
          aestheticRuleSlot: elSlotAesth.value,
          isolatedRefSlot: refVal
        });
        if (!refVal && typeof setActiveRefNone === 'function') setActiveRefNone();
        saveLs(STORAGE_SYNTAX_KEY, elSlotSyntax.value);
        saveLs(STORAGE_AESTH_KEY, elSlotAesth.value);
        syncRefPill();
      }, 250);
    };
    [elSlotSyntax, elSlotAesth, elSlotRef].forEach(el => el && el.addEventListener('input', saveRulesDebounced));

    elBibleEditor?.addEventListener('input', () => { bibleState.text = elBibleEditor.value; saveLs(STORAGE_BIBLE_KEY, bibleState.text); });

    doc.getElementById('btn-bible-copy')?.addEventListener('click', () => {
      const full = `【编译与字母表规则】\n${elSlotSyntax.value}\n\n【像素画美学硬约束】\n${elSlotAesth.value}`;
      copyTextSafe(full, '✓ 已复制当前美学与编译规则');
    });
    doc.getElementById('btn-rules-restore-default')?.addEventListener('click', () => {
      elSlotSyntax.value = DEFAULT_SYNTAX_RULE;
      elSlotAesth.value = DEFAULT_AESTHETIC_RULE;
      bibleState.text = DEFAULT_BIBLE_MD;
      if (elBibleEditor) elBibleEditor.value = DEFAULT_BIBLE_MD;
      saveLs(STORAGE_SYNTAX_KEY, DEFAULT_SYNTAX_RULE);
      saveLs(STORAGE_AESTH_KEY, DEFAULT_AESTHETIC_RULE);
      saveLs(STORAGE_BIBLE_KEY, DEFAULT_BIBLE_MD);
      SubPainter.setReservedSlots({ syntaxRuleSlot: DEFAULT_SYNTAX_RULE, aestheticRuleSlot: DEFAULT_AESTHETIC_RULE });
      showStatus('↺ 已恢复默认美学与编译规则');
    });
    doc.getElementById('btn-bible-export')?.addEventListener('click', () => {
      const a = doc.createElement('a');
      a.href = URL.createObjectURL(new Blob([elBibleEditor.value], { type: 'text/markdown;charset=utf-8' }));
      a.download = '通用像素美学规范.md'; a.click(); URL.revokeObjectURL(a.href);
    });
    doc.getElementById('btn-open-subapi').addEventListener('click', () => openAiPage('character_token', 'v6_full_slot'));
    doc.getElementById('fd-open-subapi').addEventListener('click', () => openAiPage(FreeDraw.getMeta().targetKind === 'world_asset' ? 'world_pack_asset' : 'character_token'));
    doc.getElementById('btn-subapi-sync').addEventListener('click', () => {
      const sh = SubPainter.readSharedSubApiConfig(); if (!sh) { showStatus('未检测到酒馆本地接口配置', true); return; }
      Object.assign(subCfg, sh);
      subCfg.apiSource = normApiSource(subCfg.apiSource);
      SubPainter.savePainterConfig(subCfg);
      doc.getElementById('subapi-chan').value = subCfg.channelMode;
      if (elSubSource) elSubSource.value = subCfg.apiSource;
      doc.getElementById('subapi-url').value = subCfg.apiUrl;
      doc.getElementById('subapi-key').value = subCfg.apiKey;
      doc.getElementById('subapi-model').value = subCfg.model;
      syncApiStatusBadge(); showStatus('✓ 已同步酒馆接口配置');
    });
    doc.getElementById('btn-subapi-reset').addEventListener('click', () => {
      elSubPrompt.value = ''; elSubExtra.value = ''; subCfg.extraPrompt = ''; SubPainter.savePainterConfig(subCfg);
      pendingSubResult = null; elSubBtnDraw.disabled = true; elSubBtnApply.disabled = true; if (elSubBtnAscii) elSubBtnAscii.disabled = true;
      elSubStats.textContent = '已重置当前输入（接口地址与密钥已保留）。';
    });

    function getBaseRigForPatch() {
      const entry = getActiveEntry(); if (!entry || !store.stageData) return FreeDraw.makeBlankRig('画布', 32);
      const ch = store.stageData.roster.character, pal = K.getPal();
      return RigLib.resolveRigAndPalette(ch.spriteDna, pal, K.getTone(pal, ch.toneKey), ch.toneKey, { cqColorMode: store.cqColorMode, customRig: entry.customRig }).rig;
    }

    function buildCurrentMessages() {
      const cm = elSubCreation.value, sm = elSubSubMode.value;
      if (cm === 'character_token' && sm === 'v6_full_slot') {
        const slots = SubPainter.getReservedSlots();
        return Codec.buildHybridDecompilePrompt(elSubPrompt.value || '参考默认规范，创作一位有独特发型、服饰与背饰的像素角色', {
          mode: 'full_slot',
          syntaxRuleText: slots.syntaxRuleSlot,
          aestheticRuleText: slots.aestheticRuleSlot,
          isolatedRefText: slots.isolatedRefSlot,
          extraPrompt: elSubExtra.value
        });
      }
      const pack = doc.getElementById('subapi-target-pack').value ? Bridge.getWorldPack(doc.getElementById('subapi-target-pack').value) : null;
      return SubPainter.buildPaintMessages({ creationMode: cm, subMode: sm, prompt: elSubPrompt.value || '演示需求', extraPrompt: elSubExtra.value, baseRig: getBaseRigForPatch(), worldPackMeta: pack });
    }

    doc.getElementById('btn-subapi-preview-prompt').addEventListener('click', () => {
      if (elSubPromptBox.style.display !== 'none') { elSubPromptBox.style.display = 'none'; return; }
      try {
        const msgs = buildCurrentMessages();
        elSubPromptBox.textContent = msgs.map(m => `[${m.role === 'system' ? '系统规则' : '本次需求'}]\n${m.content}`).join('\n\n');
        elSubPromptBox.style.display = 'block';
      } catch (e) { showStatus(e.message, true); }
    });

    function buildPaletteSwatchesHtml(rig) {
      if (!rig || !rig.palette) return '';
      const pickKeys = ['h', 'g', 't', 'a', 'e', 'M'];
      const hexes = [];
      for (const k of pickKeys) {
        const v = rig.palette[k];
        const hx = typeof v === 'string' ? v : (v && v.hex);
        if (hx && !hexes.includes(hx)) hexes.push(hx);
      }
      if (!hexes.length) {
        for (const v of Object.values(rig.palette).slice(0, 6)) {
          const hx = typeof v === 'string' ? v : (v && v.hex);
          if (hx && !hexes.includes(hx)) hexes.push(hx);
        }
      }
      if (!hexes.length) return '';
      return '<div class="swatch-row">' + hexes.map(hx => `<span class="swatch-dot" style="background:${safeCssHex(hx)}" title="${escHtml(hx)}"></span>`).join('') + '</div>';
    }

    function applySubRaw(rawText, srcTag) {
      const cm = elSubCreation.value, sm = elSubSubMode.value;
      const looksHybrid = /MVU_UNIVERSAL_1D_V3|MVU_CHAR_BLUEPRINT_V6_HYBRID|@MVU_ISOLATED_REF_V1|"coordSpace"\s*:\s*"unified32"|"customParts"\s*:/.test(String(rawText || ''));
      if (cm === 'character_token' && (sm === 'v6_full_slot' || looksHybrid)) {
        const dec = Codec.decompileIsolatedTextToRig(rawText, null, { rigLib: RigLib });
        const lint = Codec.lintCqRig(dec.rig, { autoFix: true });
        pendingSubResult = { creationMode: cm, mode: sm, rig: dec.rig, lint };
        subPrevRenderer.renderToCanvas(dec.rig, { canvas: elSubPrev, pixelScale: 3, outlineMode: dec.rig.outlineMode || 'none', outlineRatio: dec.rig.outlineRatio || 0.20, frameIndex: 0 });
        const warnHtml = lint.warnings.length ? `<br/><span style="color:var(--gold-hi);">⚠ 提示：${escHtml(lint.warnings[0])}</span>` : '';
        elSubStats.innerHTML = `<strong style="color:var(--gold-hi);font-family:var(--font-serif);">${escHtml(dec.rig.name)}</strong>（${escHtml(srcTag)}）<br/>画布 ${Number(dec.rig.stageW) || 0}×${Number(dec.rig.stageH) || 0} · ${Number(dec.rig.layers.length) || 0} 骨骼层 · ${escHtml(lint.summary)}${warnHtml}${buildPaletteSwatchesHtml(dec.rig)}`;
        elSubBtnDraw.disabled = false; elSubBtnApply.disabled = false; if (elSubBtnAscii) elSubBtnAscii.disabled = false;
        return lint;
      }
      const res = SubPainter.parseAndRepairLlmOutput(rawText, { creationMode: cm, subMode: sm, baseRig: sm === 'part_patch' ? getBaseRigForPatch() : null });
      pendingSubResult = res;
      subPrevRenderer.renderToCanvas(res.rig, { canvas: elSubPrev, pixelScale: 3, frameIndex: 0 });
      elSubStats.innerHTML = `<strong style="color:var(--gold-hi);font-family:var(--font-serif);">${escHtml(res.rig.name)}</strong>（${escHtml(srcTag)}）<br/>画布 ${Number(res.rig.stageW) || 0}×${Number(res.rig.stageH) || 0} · ${Number(res.rig.layers.length) || 0} 图层${buildPaletteSwatchesHtml(res.rig)}`;
      elSubBtnDraw.disabled = false; elSubBtnApply.disabled = false; if (elSubBtnAscii) elSubBtnAscii.disabled = false;
    }

    doc.getElementById('btn-subapi-mock').addEventListener('click', () => {
      try {
        const cm = elSubCreation.value, sm = elSubSubMode.value;
        const slots = SubPainter.getReservedSlots();
        const mockRaw = (cm === 'character_token' && sm === 'v6_full_slot')
          ? Codec.buildMockHybridResponse(elSubPrompt.value, slots.isolatedRefSlot)
          : SubPainter.buildMockLlmResponse(elSubPrompt.value, cm, sm);
        applySubRaw(mockRaw, '纯通用 1D 素体管线验算');
      } catch (e) { elSubStats.innerHTML = '<span style="color:var(--red-hi);">✕ ' + escHtml(e.message) + '</span>'; }
    });

    let isSubApiBusy = false;
    const elBtnSubRun = doc.getElementById('btn-subapi-run');
    elBtnSubRun.addEventListener('click', async () => {
      if (isSubApiBusy) return;
      if (!studioPrefs.autoSubApiPaint) { elSubStats.innerHTML = '<span style="color:var(--red-hi);">✕ AI 开关当前已关闭，请先在舞台开启</span>'; return; }
      saveSubCfg();
      isSubApiBusy = true;
      elBtnSubRun.disabled = true;
      try {
        const msgs = buildCurrentMessages();
        elSubStats.textContent = '正在单轮生成矢量像素画，请稍候...'; elSubBtnDraw.disabled = true; elSubBtnApply.disabled = true; if (elSubBtnAscii) elSubBtnAscii.disabled = true;
        const rawOut = await SubPainter.callSubApiTransport(msgs, subCfg);
        applySubRaw(rawOut, subCfg.model || 'AI 单轮直出');
      } catch (e) { elSubStats.innerHTML = '<span style="color:var(--red-hi);">✕ ' + escHtml(e.message) + '</span>'; }
      finally {
        isSubApiBusy = false;
        elBtnSubRun.disabled = false;
      }
    });

    function commitSubResult(goToDraw) {
      if (!pendingSubResult) return;
      if (pendingSubResult.creationMode === 'world_pack_asset') {
        let packId = doc.getElementById('subapi-target-pack').value;
        if (!packId) { packId = 'pack_' + Date.now().toString(36); Bridge.createWorldPack(packId, { label: '自定义资产包', enabled: true }); }
        store.activePackId = packId; const { assetType, entry, rig } = pendingSubResult;
        if (goToDraw) {
          FreeDraw.loadRig(rig, { targetKind: 'world_asset', packId, slotType: assetType, entryId: entry.id, label: entry.label, matchRegex: entry.matchRegex, parentWeaponKey: entry.parentWeaponKey, motionPreset: entry.motionPreset, role: entry.role, anchor: entry.anchor, mode: entry.mode, toneKey: entry.toneKey });
          switchPage('freedraw', false);
        } else {
          Bridge.upsertPackEntry(packId, assetType, entry); switchPage('worldpack'); showStatus(`✓ 已存入秘宝包「${entry.label}」`);
        }
        return;
      }
      const { rig, mode } = pendingSubResult;
      if (mode === 'part_patch') { const cur = getActiveEntry(); if (cur) { cur.customRig = rig; cur.kindTag = 'AI 增绘'; } }
      else {
        const uid = 'ai_' + Date.now() + '_' + Math.floor(Math.random() * 99);
        let name = (rig.name || '新角色').slice(0, 12);
        if (store.entries.some(e => e.label === name)) {
          name = (name.slice(0, 9) + '#' + (store.entries.length + 1));
        }
        const activeScope = resolveActiveBankScopeId();
        store.entries.unshift({ uid, scopeId: activeScope, kindTag: '1D创作', label: name, sub: `${rig.stageW}×${rig.stageH} · ${rig.layers.length} 骨骼层`, loc: '像素工坊', customRig: rig, parsed: { target: name, coreName: name, camp: '友方', role: '自定义角色', panel: 'HP:70 | AC:16', keywords: [], details: [] } });
        store.activeUid = uid; Bridge.saveSpriteToken(name, { scopeId: activeScope, rig, meta: { camp: '友方', role: '自定义角色' } });
      }
      renderRosterUI(); renderVaultSprites();
      if (goToDraw) { rebuildStageData(); switchPage('freedraw', true); } else { switchPage('theater'); showStatus('✓ 已存入角色舞台与战斗立绘库'); }
    }
    elSubBtnDraw.addEventListener('click', () => commitSubResult(true));
    elSubBtnApply.addEventListener('click', () => commitSubResult(false));

    const elImpModal = doc.getElementById('import-modal');
    doc.getElementById('btn-open-import').addEventListener('click', () => elImpModal.classList.add('open'));
    doc.getElementById('btn-import-close').addEventListener('click', () => elImpModal.classList.remove('open'));
    doc.getElementById('btn-import-apply').addEventListener('click', () => {
      try {
        const adapted = CardAdapter.parseImportedPayload(doc.getElementById('import-text').value);
        const uid = 'imp_' + Date.now();
        store.entries.unshift({ uid, kindTag: adapted.importKind === 'pixel_rig' ? '导入画作' : '导入角色', label: adapted.parsed.coreName, sub: adapted.parsed.role || '导入角色', loc: adapted.loc, parsed: adapted.parsed, customRig: adapted.customRig });
        store.activeUid = uid; elImpModal.classList.remove('open'); renderRosterUI(); switchPage('theater'); showStatus(`✓ 已导入「${adapted.parsed.coreName}」`);
      } catch (e) { showStatus('✕ ' + e.message, true); }
    });

    const STORAGE_REF_LIB_KEY = 'MVU_STUDIO_REF_LIBRARY_V1';
    const STORAGE_REF_SEEDED_KEY = 'MVU_STUDIO_REF_SEEDED_V1';
    const STORAGE_REF_ACTIVE_KEY = 'MVU_STUDIO_REF_ACTIVE_V1';
    const SLOT_CN_LABELS = {
      head_base: '基础脸部', headwear: '头盔 / 帽子', face_mask: '面具 / 面罩', hair_front: '前发 / 刘海',
      hair_back: '后发 / 披肩', torso: '身体服装', legs: '下肢 / 鞋靴',
      acc_back: '背部装饰 / 武器', accessory: '其他挂件'
    };
    const SLOT_PLACEHOLDERS = {
      head_base: '如：基础脸型与表情特征',
      headwear: '如：头部外覆部件的轮廓与材质简述',
      hair_front: '如：头部前层的造型走向与高光位置',
      hair_back: '如：头部后层的垂落或收束形态',
      torso: '如：躯干主体的轮廓、分层与色调简述',
      acc_back: '如：后景附属层的朝向与结构特征',
      legs: '如：下肢与足部形态',
      accessory: '如：附加部件简述'
    };

    let refLibrary = (() => {
      try {
        const raw = loadLs(STORAGE_REF_LIB_KEY, '');
        const arr = JSON.parse(raw || '[]');
        return Array.isArray(arr) ? arr.filter(r => r && r.id !== 'ref_default_officer') : [];
      } catch (_) { return []; }
    })();

    let activeRefId = (() => {
      const saved = loadLs(STORAGE_REF_ACTIVE_KEY, '');
      if (saved === '__none__') return null;
      if (saved && refLibrary.some(r => r.id === saved)) return saved;
      return null;
    })();

    function saveRefLibrary() {
      saveLs(STORAGE_REF_LIB_KEY, JSON.stringify(refLibrary));
      saveLs(STORAGE_REF_SEEDED_KEY, '1');
    }

    function setActiveRefNone() {
      activeRefId = null;
      saveLs(STORAGE_REF_ACTIVE_KEY, '__none__');
      renderRefGallery();
    }

    function applyActiveRefRecord(rec) {
      activeRefId = rec ? rec.id : null;
      saveLs(STORAGE_REF_ACTIVE_KEY, activeRefId || '__none__');
      const txt = rec ? (rec.isolatedText || '') : '';
      SubPainter.setReservedSlots({ isolatedRefSlot: txt });
      if (elSlotRef) elSlotRef.value = txt;
      syncRefPill();
      renderRefGallery();
    }

    function renderRefGallery() {
      const wrap = doc.getElementById('ref-gallery-wrap');
      const list = doc.getElementById('ref-gallery-list');
      const cnt = doc.getElementById('ref-gallery-count');
      if (!wrap || !list) return;
      if (!refLibrary.length) {
        wrap.style.display = 'none';
        return;
      }
      wrap.style.display = 'flex';
      if (cnt) cnt.textContent = refLibrary.length + ' 张';
      list.innerHTML = '';
      for (const rec of refLibrary) {
        const isAct = rec.id === activeRefId;
        const card = doc.createElement('div');
        card.className = 'ref-card' + (isAct ? ' active' : '');
        const thumb = doc.createElement('canvas');
        thumb.className = 'ref-thumb'; thumb.width = 38; thumb.height = 38;
        if (rec.rig) {
          try { thumbRenderer.renderToCanvas(rec.rig, { canvas: thumb, pixelScale: 2, frameIndex: 0 }); } catch (_) {}
        }
        const noteVals = Object.values(rec.slotNotes || {}).filter(Boolean);
        const summary = noteVals.length ? noteVals.slice(0, 2).join(' · ') : `${rec.partCount || (rec.rig?.layers?.length || 0)} 个部位（可点改标注补充介绍）`;
        const mainDiv = doc.createElement('div');
        mainDiv.className = 'item-main';
        mainDiv.innerHTML = `<div class="item-name">${isAct ? '<span class="tag gold">选用中</span>' : ''}${escHtml(rec.name || '参考图')}</div><div class="item-sub">${escHtml(summary)}</div>`;
        const actDiv = doc.createElement('div');
        actDiv.className = 'row'; actDiv.style.flexWrap = 'nowrap';
        actDiv.innerHTML = `<button type="button" class="btn sm ${isAct ? 'gold' : 'green'}" data-use="1">${isAct ? '已选' : '选用'}</button><button type="button" class="btn sm cyan" data-edit="1">✏️ 改标注</button><button type="button" class="btn sm danger" data-del="1">✕</button>`;
        actDiv.querySelector('[data-use]').addEventListener('click', () => {
          applyActiveRefRecord(rec);
          showStatus(`✓ 已选用参考手稿「${rec.name}」`);
        });
        actDiv.querySelector('[data-edit]').addEventListener('click', () => openRefRecordForEdit(rec));
        actDiv.querySelector('[data-del]').addEventListener('click', async () => {
          const ok = await MVU_DIALOG.confirm({ title: '删除参考图', message: `确定要删除参考图「${rec.name}」吗？`, confirmText: '删除', danger: true });
          if (!ok) return;
          refLibrary = refLibrary.filter(x => x.id !== rec.id);
          saveRefLibrary();
          if (activeRefId === rec.id) applyActiveRefRecord(null);
          else renderRefGallery();
          showStatus(`已删除参考图「${rec.name}」`);
        });
        card.appendChild(thumb); card.appendChild(mainDiv); card.appendChild(actDiv);
        list.appendChild(card);
      }
    }

    if (elBtnClearRef) {
      elBtnClearRef.onclick = () => {
        applyActiveRefRecord(null);
        showStatus('已取消选用当前参考图（参考图仍保留在下方列表）');
      };
    }

    const elImgModal = doc.getElementById('img2rig-modal');
    const elImgModalTitle = doc.getElementById('img2rig-modal-title');
    const elImgUploadWrap = doc.getElementById('img2rig-upload-wrap');
    const elImgRefName = doc.getElementById('img2rig-ref-name');
    const elImgPartsBox = doc.getElementById('img2rig-parts-box');
    const elImgPartAnnoList = doc.getElementById('img2rig-part-anno-list');
    const elImgTextOut = doc.getElementById('img2rig-isolated-text');
    const elImgRuleJson = doc.getElementById('img2rig-rule-json');
    const elBtnImgRetrans = doc.getElementById('btn-img2rig-retranslate');
    const elBtnImgCopy = doc.getElementById('btn-img2rig-copy-text');
    const elBtnImgRt = doc.getElementById('btn-img2rig-roundtrip');
    const elBtnImgSendSub = doc.getElementById('btn-img2rig-send-subapi');
    const elBtnImgPart = doc.getElementById('btn-img2rig-partlib');
    const elBtnImgApply = doc.getElementById('btn-img2rig-apply');

    let pendingImgRes = null, pendingImgFile = null, editingRefId = null;
    let pendingSlotNotes = {}, pendingEnabledLayerIds = new Set();

    function readCustomRuleProfile() {
      const raw = (elImgRuleJson && elImgRuleJson.value || '').trim();
      if (!raw) return null;
      try { return JSON.parse(raw); } catch (err) { throw new Error('自定义规则 JSON 语法错误: ' + err.message); }
    }

    function buildFilteredRigFromPending() {
      if (!pendingImgRes || !pendingImgRes.rig) return null;
      const copy = CQPixelEngine.clone(pendingImgRes.rig);
      copy.name = (elImgRefName && elImgRefName.value.trim()) || copy.name || '参考图';
      copy.layers = copy.layers.map(L => ({ ...L, visible: pendingEnabledLayerIds.has(L.id) }));
      return copy;
    }

    function refreshPendingIsolatedText() {
      const filtRig = buildFilteredRigFromPending();
      if (!filtRig) return;
      try {
        const tr = Codec.translateRigToIsolatedText(filtRig, readCustomRuleProfile(), { slotNotes: pendingSlotNotes });
        pendingImgRes.isolatedText = tr.isolatedText;
        pendingImgRes.semanticBundle = tr.bundle;
        if (elImgTextOut) elImgTextOut.value = tr.isolatedText || '';
      } catch (err) {
        showStatus('✕ 更新参考文本失败: ' + err.message, true);
      }
    }

    function renderPartAnnotationList() {
      if (!pendingImgRes || !pendingImgRes.rig || !elImgPartAnnoList) return;
      elImgPartsBox.style.display = 'flex';
      elImgPartAnnoList.innerHTML = '';
      const rig = pendingImgRes.rig;
      for (const L of rig.layers) {
        const enabled = pendingEnabledLayerIds.has(L.id);
        const row = doc.createElement('div');
        row.className = 'part-anno-row' + (enabled ? '' : ' off');
        const chk = doc.createElement('input');
        chk.type = 'checkbox'; chk.checked = enabled; chk.style.flexShrink = '0';
        chk.addEventListener('change', () => {
          if (chk.checked) pendingEnabledLayerIds.add(L.id);
          else pendingEnabledLayerIds.delete(L.id);
          row.classList.toggle('off', !chk.checked);
          refreshPendingIsolatedText();
        });
        const thumb = doc.createElement('canvas');
        thumb.className = 'part-anno-thumb'; thumb.width = 36; thumb.height = 36;
        try {
          subPrevRenderer.renderToCanvas(rig, { canvas: thumb, isolatedLayer: L, pixelScale: 2, outlineMode: 'none' });
        } catch (_) {}
        const gw = L.grid[0]?.length || 0, gh = L.grid.length;
        const cnName = SLOT_CN_LABELS[L.id] || L.name || L.id;
        const box = doc.createElement('div');
        box.style.cssText = 'flex:1;min-width:0;display:flex;flex-direction:column;gap:4px;';
        box.innerHTML = `<div class="row-between"><span style="font-size:11px;font-weight:700;color:var(--k3);">${escHtml(cnName)}</span><span style="font-size:10px;color:var(--sub);">${gw}×${gh}</span></div>`;
        const inp = doc.createElement('input');
        inp.type = 'text'; inp.className = 'inp';
        inp.style.cssText = 'min-height:28px;font-size:16px;padding:3px 7px;';
        inp.placeholder = SLOT_PLACEHOLDERS[L.id] || '填一句短介绍，帮 AI 看懂这个部位';
        inp.value = pendingSlotNotes[L.id] || '';
        inp.addEventListener('input', () => {
          pendingSlotNotes[L.id] = inp.value;
          refreshPendingIsolatedText();
        });
        box.appendChild(inp);
        row.appendChild(chk); row.appendChild(thumb); row.appendChild(box);
        elImgPartAnnoList.appendChild(row);
      }
    }

    function openNewRefModal() {
      editingRefId = null;
      if (elImgModalTitle) elImgModalTitle.textContent = '📱 上传参考图 · 拆层标注与保存';
      if (elImgUploadWrap) elImgUploadWrap.style.display = 'flex';
      if (elBtnImgSendSub) elBtnImgSendSub.textContent = '💾 确认存入参考图区并选用';
      elImgModal.classList.add('open');
    }

    function openRefRecordForEdit(rec) {
      editingRefId = rec.id;
      pendingImgFile = null;
      pendingImgRes = { rig: CQPixelEngine.clone(rec.rig), isolatedText: rec.isolatedText, stats: rec.stats || {} };
      pendingSlotNotes = Object.assign({}, rec.slotNotes || {});
      pendingEnabledLayerIds = new Set((rec.enabledLayerIds && rec.enabledLayerIds.length) ? rec.enabledLayerIds : rec.rig.layers.map(l => l.id));
      if (elImgModalTitle) elImgModalTitle.textContent = `✏️ 修改参考图标注 · ${rec.name}`;
      if (elImgUploadWrap) elImgUploadWrap.style.display = 'none';
      if (elImgRefName) elImgRefName.value = rec.name || '';
      subPrevRenderer.renderToCanvas(pendingImgRes.rig, { canvas: doc.getElementById('img2rig-preview'), pixelScale: 3 });
      doc.getElementById('img2rig-stats').textContent = `已载入参考图，可随时修改各部位短介绍或勾选状态，点下方保存即生效。`;
      renderPartAnnotationList();
      refreshPendingIsolatedText();
      [elBtnImgCopy, elBtnImgRt, elBtnImgSendSub, elBtnImgPart, elBtnImgApply].forEach(b => { if (b) b.disabled = false; });
      if (elBtnImgRetrans) elBtnImgRetrans.disabled = true;
      if (elBtnImgSendSub) elBtnImgSendSub.textContent = '💾 保存修改并选用';
      elImgModal.classList.add('open');
    }

    async function runImageTranslatePipeline(file) {
      if (!file) return;
      const rawGrid = doc.getElementById('img2rig-grid-size')?.value || 'auto';
      const rawColors = doc.getElementById('img2rig-max-colors')?.value || 'auto';
      const gridSize = rawGrid === 'auto' ? 'auto' : (Number(rawGrid) || 32);
      const maxColors = rawColors === 'auto' ? 'auto' : (Number(rawColors) || 16);
      const splitMode = doc.getElementById('img2rig-split-mode')?.value || 'semantic_cq';
      const ruleProfile = readCustomRuleProfile();
      pendingImgRes = await MVU_IMAGE_TO_RIG.translateImageFileToText(file, { gridSize, maxColors, splitMode, ruleProfile });
      pendingSlotNotes = {};
      pendingEnabledLayerIds = new Set(pendingImgRes.rig.layers.map(l => l.id));
      if (elImgRefName) elImgRefName.value = pendingImgRes.rig.name || '参考图';
      subPrevRenderer.renderToCanvas(pendingImgRes.rig, { canvas: doc.getElementById('img2rig-preview'), pixelScale: 3 });
      const partCnt = pendingImgRes.rig.layers.length;
      const scaleTag = pendingImgRes.stats.detectedScale > 1 ? `${pendingImgRes.stats.detectedScale}×无损还原 (${pendingImgRes.stats.logicalW}×${pendingImgRes.stats.logicalH})` : `缩放 (${pendingImgRes.stats.gridSize}×${pendingImgRes.stats.gridSize})`;
      doc.getElementById('img2rig-stats').textContent = `${scaleTag} · ${pendingImgRes.stats.colorCount} 色 · 已拆出 ${partCnt} 个部位，可在下方填写短介绍`;
      renderPartAnnotationList();
      refreshPendingIsolatedText();
      [elBtnImgRetrans, elBtnImgCopy, elBtnImgRt, elBtnImgSendSub, elBtnImgPart, elBtnImgApply].forEach(b => { if (b) b.disabled = false; });
    }

    ['btn-open-img2rig', 'fd-open-img2rig', 'btn-wizard-img2rig'].forEach(id => {
      doc.getElementById(id)?.addEventListener('click', openNewRefModal);
    });
    doc.getElementById('btn-img2rig-close').addEventListener('click', () => elImgModal.classList.remove('open'));
    elImgRefName?.addEventListener('input', refreshPendingIsolatedText);
    doc.getElementById('img2rig-file').addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      pendingImgFile = f; editingRefId = null;
      try { await runImageTranslatePipeline(f); } catch (err) { showStatus('✕ ' + err.message, true); }
    });
    ['img2rig-grid-size', 'img2rig-max-colors', 'img2rig-split-mode'].forEach(id => {
      doc.getElementById(id)?.addEventListener('change', async () => {
        if (!pendingImgFile) return;
        try { await runImageTranslatePipeline(pendingImgFile); } catch (err) { showStatus('✕ ' + err.message, true); }
      });
    });
    elBtnImgRetrans?.addEventListener('click', async () => {
      if (!pendingImgFile) return;
      try { await runImageTranslatePipeline(pendingImgFile); showStatus('✓ 已重新提取参考图结构'); } catch (err) { showStatus('✕ ' + err.message, true); }
    });
    doc.getElementById('btn-img2rig-show-rule')?.addEventListener('click', async () => {
      try {
        const txt = Codec.exportVisibleRulesText(readCustomRuleProfile());
        await MVU_DIALOG.alert({ title: '当前生效的提取规则', message: txt, confirmText: '关闭' });
      } catch (err) { showStatus('✕ ' + err.message, true); }
    });
    elBtnImgCopy?.addEventListener('click', () => {
      const txt = elImgTextOut ? elImgTextOut.value : '';
      if (txt) copyTextSafe(txt, '✓ 已复制参考图像素结构文本');
    });
    elBtnImgRt?.addEventListener('click', () => {
      const txt = elImgTextOut ? elImgTextOut.value : '';
      if (!txt) return;
      try {
        const dec = Codec.decompileIsolatedTextToRig(txt, readCustomRuleProfile(), { rigLib: RigLib });
        subPrevRenderer.renderToCanvas(dec.rig, { canvas: doc.getElementById('img2rig-preview'), pixelScale: 3 });
        doc.getElementById('img2rig-stats').textContent = `🔁 还原校验通过 · ${dec.stats.layerCount} 部位 · ${dec.stats.stageW}×${dec.stats.stageH}`;
        showStatus('✓ 还原预览校验通过');
      } catch (err) { showStatus('✕ 还原失败: ' + err.message, true); }
    });
    elBtnImgSendSub?.addEventListener('click', () => {
      refreshPendingIsolatedText();
      const txt = elImgTextOut ? elImgTextOut.value.trim() : '';
      if (!txt || !pendingImgRes?.rig) return;
      const refName = (elImgRefName && elImgRefName.value.trim()) || pendingImgRes.rig.name || '参考图';
      const rec = {
        id: editingRefId || ('ref_' + Date.now().toString(36)),
        name: refName,
        rig: CQPixelEngine.clone(pendingImgRes.rig),
        slotNotes: Object.assign({}, pendingSlotNotes),
        enabledLayerIds: Array.from(pendingEnabledLayerIds),
        partCount: pendingEnabledLayerIds.size,
        isolatedText: txt,
        stats: pendingImgRes.stats || {},
        updatedAt: Date.now()
      };
      const idx = refLibrary.findIndex(x => x.id === rec.id);
      if (idx >= 0) refLibrary[idx] = rec;
      else refLibrary.unshift(rec);
      saveRefLibrary();
      applyActiveRefRecord(rec);
      elImgModal.classList.remove('open');
      openAiPage('character_token', 'v6_full_slot');
      if (elSubPrompt && !elSubPrompt.value.trim()) {
        elSubPrompt.value = `参考「${refName}」的风格与配色层次，创作一位新角色`;
      }
      showStatus(`✓ 已保存「${refName}」到参考图区并设为当前选用`);
    });
    elBtnImgApply?.addEventListener('click', () => {
      if (!pendingImgRes) return;
      const rig = buildFilteredRigFromPending(), uid = 'photo_' + Date.now();
      store.entries.unshift({ uid, kindTag: '参考图', label: rig.name, sub: `${rig.stageW}×${rig.stageH} · ${rig.layers.length} 部位`, loc: '像素工坊', customRig: rig, parsed: { target: rig.name, coreName: rig.name, camp: '友方', role: '转图角色', panel: 'HP:66 | AC:16', keywords: [], details: [] } });
      store.activeUid = uid; elImgModal.classList.remove('open'); renderRosterUI(); switchPage('theater'); showStatus('✓ 已放入角色舞台');
    });

    const initActiveRec = activeRefId ? refLibrary.find(r => r.id === activeRefId) : null;
    applyActiveRefRecord(initActiveRec || null);

    doc.querySelectorAll('[data-page-btn]').forEach(btn => btn.addEventListener('click', () => switchPage(btn.dataset.pageBtn, btn.dataset.pageBtn === 'freedraw')));
    doc.querySelectorAll('[data-tab-btn]').forEach(btn => btn.addEventListener('click', () => {
      doc.querySelectorAll('[data-tab-btn]').forEach(b => b.classList.toggle('active', b === btn));
      doc.querySelectorAll('[data-tab-panel]').forEach(p => { p.style.display = p.dataset.tabPanel === btn.dataset.tabBtn ? 'flex' : 'none'; });
    }));

    FreeDraw.init({
      document: doc,
      onToast: showStatus,
      onCommitCharacter: (rig, meta) => {
        const activeScope = resolveActiveBankScopeId();
        const target = meta.uid ? store.entries.find(e => e.uid === meta.uid) : null;
        if (target) {
          target.customRig = rig; target.kindTag = '手绘作品'; target.scopeId = target.scopeId || activeScope;
          store.activeUid = target.uid;
          Bridge.saveSpriteToken(target.parsed.coreName, { scopeId: target.scopeId, rig, meta: { camp: target.parsed.camp, role: target.parsed.role } });
        } else {
          const uid = 'draw_' + Date.now(), nm = (rig.name || '手绘角色').slice(0, 12);
          store.entries.unshift({ uid, scopeId: activeScope, kindTag: '手绘作品', label: nm, sub: `${rig.stageW}×${rig.stageH} · ${rig.layers.length} 层`, loc: '像素工坊', customRig: rig, parsed: { target: nm, coreName: nm, camp: '友方', role: '手绘角色', panel: 'HP:68 | AC:16', keywords: [], details: [] } });
          store.activeUid = uid;
          Bridge.saveSpriteToken(nm, { scopeId: activeScope, rig, meta: { camp: '友方', role: '手绘角色' } });
        }
        renderRosterUI(); renderVaultSprites(); switchPage('theater'); showStatus('✓ 已保存为战斗立绘');
      },
      onCommitWorldAsset: (rig, meta) => openCommitWorldModal(rig, meta),
      onSaveAsBonePart: async (layer, palette) => {
        const ans = await MVU_DIALOG.prompt({
          title: '🧩 存入自定义部件库', message: '选择部位并命名：', defaultValue: layer.name || '自定义部件',
          selectOptions: [
            { value: 'head', label: '头部 / 发饰' }, { value: 'torso', label: '身体 / 服装' },
            { value: 'back', label: '背部装饰' }, { value: 'legs', label: '下肢 / 靴子' }, { value: 'hand', label: '手持物' }
          ], confirmText: '存入'
        });
        if (!ans || !ans.text) return;
        const res = MVU_PART_LIB.addPart({ slot: ans.slot, name: ans.text, layer, palette });
        if (!res) { await MVU_DIALOG.alert({ title: '无法存入', message: '当前图层为空白。' }); return; }
        if (res.duplicate) { await MVU_DIALOG.alert({ title: '已存在相同部件', message: '部件库里已有「' + res.existing.name + '」。' }); return; }
        syncPartLibUI(); showStatus('✓ 已存入部件库「' + ans.text + '」');
      },
      onDeleteDrawing: async (meta) => {
        const ok = await MVU_DIALOG.confirm({
          title: '确认删除', message: meta.targetKind === 'world_asset' ? '确定要从秘宝包删除该条目吗？' : (meta.uid ? '确定要删除当前角色吗？' : '确定要清空当前画布吗？'),
          confirmText: '确认删除', danger: true
        });
        if (!ok) return;
        if (meta.targetKind === 'world_asset' && meta.packId && meta.slotType && meta.entryId) { Bridge.removePackEntry(meta.packId, meta.slotType, meta.entryId); switchPage('worldpack'); showStatus('✓ 已删除素材'); }
        else if (meta.uid && store.entries.some(e => e.uid === meta.uid)) { deleteEntryByUid(meta.uid); switchPage('theater'); }
        else { FreeDraw.loadRig(FreeDraw.makeBlankRig('新建画布 24×24', 24), { uid: null, label: '新建画布' }); showStatus('已清空画布'); }
      }
    });

    const _unsubPack = Bridge.onPackChanged(() => { if (store.activePage === 'worldpack') renderAssetVaultPage(); else syncPackSelectors(); });
    const _unsubSprite = Bridge.onSpriteChanged(() => renderVaultSprites());

    function syncPartLibUI() {
      const builtinOff = MVU_PART_LIB.isBuiltinDisabled();
      const toggleBtn = doc.getElementById('btn-toggle-builtin-lib');
      if (toggleBtn) {
        toggleBtn.textContent = builtinOff ? '✅ 仅用自定件' : '🚫 仅用自定件';
        toggleBtn.classList.toggle('danger', builtinOff);
      }
      const slotToSel = { head: 'lock-head', torso: 'lock-garb', hand: 'lock-hand', legs: 'lock-legs', back: 'lock-back' };
      const slotToLockKey = { head: 'headSlot', torso: 'garbSlot', hand: 'handSlot', legs: 'legsSlot', back: 'backSlot' };
      for (const [slot, selId] of Object.entries(slotToSel)) {
        const sel = doc.getElementById(selId); if (!sel) continue;
        Array.from(sel.querySelectorAll('option[data-custom-part], option[data-empty-slot]')).forEach(o => o.remove());
        Array.from(sel.options).forEach(o => {
          if (o.value === 'auto') {
            if (!o.dataset.origLabel) o.dataset.origLabel = o.textContent;
            o.textContent = builtinOff ? '自动（仅自定）' : o.dataset.origLabel;
          } else { o.hidden = builtinOff; o.disabled = builtinOff; }
        });
        const parts = MVU_PART_LIB.listParts(slot);
        if (builtinOff) {
          const noneOpt = doc.createElement('option'); noneOpt.value = 'none';
          noneOpt.textContent = parts.length ? '不装配' : '（暂无自定件）';
          noneOpt.dataset.emptySlot = '1'; sel.appendChild(noneOpt);
        }
        for (const p of parts) {
          const opt = doc.createElement('option'); opt.value = 'cpart:' + p.id;
          opt.textContent = '★ 自定·' + p.name; opt.dataset.customPart = '1'; sel.appendChild(opt);
        }
        if (builtinOff) {
          const lk = slotToLockKey[slot], cur = store.dnaLocks[lk];
          if (cur && cur !== 'auto' && cur !== 'none' && !String(cur).startsWith('cpart:')) {
            const nextVal = parts.length ? ('cpart:' + parts[0].id) : 'none';
            store.dnaLocks[lk] = nextVal; sel.value = nextVal;
          }
        }
      }
      const listEl = doc.getElementById('partlib-list'), cntEl = doc.getElementById('partlib-count');
      const allParts = MVU_PART_LIB.listParts();
      if (cntEl) cntEl.textContent = String(allParts.length);
      if (!listEl) return;
      listEl.innerHTML = '';
      if (!allParts.length) {
        listEl.innerHTML = '<div class="empty-hint">暂无自定义部件。可从画板「🧩 存部件库」或参考图「🧩 拆入部件库」收集。</div>';
        return;
      }
      const slotTagCls = { head: 'gold', torso: 'cyan', legs: 'green', hand: 'red', back: 'violet' };
      for (const p of allParts) {
        const row = doc.createElement('div'); row.className = 'item-row';
        const gw = p.grid[0]?.length || 0, gh = p.grid.length;
        const thumb = doc.createElement('canvas'); thumb.className = 'part-thumb'; thumb.width = 28; thumb.height = 28;
        try {
          const tRig = { id: 'pt_' + p.id, stageW: Math.max(gw, gh, 8) + 2, stageH: Math.max(gw, gh, 8) + 2, outlineMode: 'cq02', outlineRatio: 0.2, palette: {}, layers: [{ id: 'p', x: Math.floor((Math.max(gw, gh, 8) + 2 - gw) / 2), y: Math.floor((Math.max(gw, gh, 8) + 2 - gh) / 2), visible: true, grid: p.grid }] };
          thumbRenderer.renderToCanvas(tRig, { canvas: thumb, pixelScale: 2, frameIndex: 0 });
        } catch (_) {}
        row.appendChild(thumb);
        const mainDiv = doc.createElement('div'); mainDiv.className = 'item-main';
        mainDiv.innerHTML = `<div class="item-name"><span class="tag ${escHtml(slotTagCls[p.slot] || 'cyan')}">${escHtml(MVU_PART_LIB.SLOT_LABELS[p.slot] || p.slot)}</span>${escHtml(p.name)}</div><div class="item-sub">${gw}×${gh} 像素</div>`;
        const actDiv = doc.createElement('div'); actDiv.className = 'row'; actDiv.style.flexWrap = 'nowrap';
        actDiv.innerHTML = '<button type="button" class="btn sm gold" data-use="1">装上</button><button type="button" class="btn sm danger" data-del="1">✕</button>';
        row.appendChild(mainDiv); row.appendChild(actDiv);
        row.querySelector('[data-use]').addEventListener('click', () => {
          if (!store.entries.length) { const starter = makeStarterTemplateEntry(); store.entries.unshift(starter); store.activeUid = starter.uid; renderRosterUI(); }
          const entry = getActiveEntry(); if (entry) entry.customRig = null;
          store.dnaLocks.bodyRig = 'human';
          const keyMap = { head: 'headSlot', torso: 'garbSlot', hand: 'handSlot', legs: 'legsSlot', back: 'backSlot' };
          store.dnaLocks[keyMap[p.slot]] = 'cpart:' + p.id;
          const selEl = doc.getElementById(slotToSel[p.slot]); if (selEl) selEl.value = 'cpart:' + p.id;
          rebuildStageData(); if (store.stageData) ctrl.replay();
          showStatus(`✓ 已装上「${p.name}」`);
        });
        row.querySelector('[data-del]').addEventListener('click', async () => {
          const ok = await MVU_DIALOG.confirm({ title: '确认删除部件', message: `确定删除「${p.name}」吗？`, confirmText: '删除', danger: true });
          if (!ok) return;
          MVU_PART_LIB.removePart(p.id);
          Object.keys(store.dnaLocks).forEach(k => { if (store.dnaLocks[k] === 'cpart:' + p.id) store.dnaLocks[k] = 'auto'; });
          syncPartLibUI(); rebuildStageData(); if (store.stageData) ctrl.replay();
          showStatus(`✓ 已删除部件「${p.name}」`);
        });
        listEl.appendChild(row);
      }
    }

    async function handleRigSplitToPartLib(rig, namePrefix, sourceLabel) {
      const report = MVU_PART_LIB.inspectSplittableRig(rig, namePrefix);
      if (!report.splittable) { await MVU_DIALOG.alert({ title: '无法拆分', message: report.reason }); return null; }
      const ok = await MVU_DIALOG.confirm({
        title: '确认拆入部件库',
        message: `将从「${sourceLabel}」拆出 ${report.newLayers.length} 个独立部件入库：\n` + report.newLayers.map(x => `· [${MVU_PART_LIB.SLOT_LABELS[x.slot]}] ${x.label}`).join('\n'),
        confirmText: `确认拆入 (${report.newLayers.length})`
      });
      if (!ok) return null;
      return MVU_PART_LIB.importRigLayersAsParts(rig, namePrefix);
    }

    doc.getElementById('btn-import-cur-to-partlib').addEventListener('click', async () => {
      const entry = getActiveEntry(); if (!entry || !store.stageData) { showStatus('舞台上还没有角色', true); return; }
      const ch = store.stageData.roster.character, pal = K.getPal();
      const resolved = RigLib.resolveRigAndPalette(ch.spriteDna, pal, K.getTone(pal, ch.toneKey), ch.toneKey, { cqColorMode: store.cqColorMode, customRig: entry.customRig });
      const added = await handleRigSplitToPartLib(resolved.rig, ch.coreName, ch.coreName);
      if (!added || !added.length) return;
      syncPartLibUI(); showStatus(`✓ 已拆入 ${added.length} 个新部件`);
    });

    doc.getElementById('btn-toggle-builtin-lib').addEventListener('click', async () => {
      const next = !MVU_PART_LIB.isBuiltinDisabled();
      if (next && MVU_PART_LIB.listParts().length === 0) {
        await MVU_DIALOG.alert({ title: '提示', message: '部件库目前为空，请先从画板或参考图拆入至少 1 个部件。' }); return;
      }
      MVU_PART_LIB.setBuiltinDisabled(next);
      syncPartLibUI(); rebuildStageData(); if (store.stageData) ctrl.replay();
      showStatus(next ? '已切换为仅使用自定义部件' : '已恢复显示内置基础部件');
    });

    doc.getElementById('btn-reset-partlib').addEventListener('click', async () => {
      const ok = await MVU_DIALOG.confirm({ title: '确认清空部件库', message: '将清空全部自定义部件并恢复内置基础部件。', confirmText: '确认清空', danger: true });
      if (!ok) return;
      MVU_PART_LIB.resetToDefault(); resetLocks(); syncPartLibUI(); rebuildStageData(); if (store.stageData) ctrl.replay();
      showStatus('↺ 已清空自定义部件');
    });

    elBtnImgPart?.addEventListener('click', async () => {
      if (!pendingImgRes || !pendingImgRes.rig) return;
      const added = await handleRigSplitToPartLib(pendingImgRes.rig, pendingImgRes.rig.name, pendingImgRes.rig.name || '参考图');
      if (!added || !added.length) return;
      elImgModal.classList.remove('open'); syncPartLibUI(); showStatus(`✓ 已拆分 ${added.length} 个部位入部件库`);
    });

    doc.getElementById('btn-reset-shader').addEventListener('click', () => {
      store.outlineMode = 'auto'; store.outlineRatio = 0.20; store.animPreset = 'theater';
      store.cqColorMode = 'cq_orig'; store.plaquePreview = false; store.charCutsceneMode = 'debut';
      K.prefs.paletteId = 'octopath_hd2d'; K.prefs.enableFrameBreak = true;
      K.prefs.playbackSpeed = 1.0; K.prefs.perfTier = 'retro'; K.prefs.tickerStyle = 'tactical';
      WA.setEnabledPacks(['realistic', 'fantasy']);
      doc.querySelectorAll('[data-outline]').forEach(b => b.classList.toggle('active', b.dataset.outline === 'auto'));
      doc.getElementById('outline-ratio').value = '0.20'; doc.getElementById('outline-ratio-val').textContent = '0.20';
      doc.getElementById('anim-preset').value = 'theater';
      const elSpd = doc.getElementById('global-speed'); if (elSpd) elSpd.value = '1';
      const elPf = doc.getElementById('global-perf'); if (elPf) elPf.value = 'retro';
      const elTk = doc.getElementById('ext-cbt-ticker'); if (elTk) elTk.value = 'tactical';
      const elCm = doc.getElementById('char-cutscene-mode'); if (elCm) elCm.value = 'debut';
      doc.querySelectorAll('[data-pal]').forEach(b => b.classList.toggle('active', b.dataset.pal === 'octopath_hd2d'));
      syncShaderWorldPackButtons(); populateCombatSelectors();
      doc.getElementById('btn-cq-color').textContent = '原彩模式'; doc.getElementById('btn-cq-color').classList.add('gold');
      doc.getElementById('btn-plaque').textContent = '立绘框:关'; doc.getElementById('btn-plaque').classList.remove('active');
      doc.getElementById('btn-break').textContent = '特效:开'; doc.getElementById('btn-break').classList.add('active');
      K.clearPatternCache(); K.clearBackdropCache(); syncCssPal();
      if (extState.mode !== 'character') rebuildExtStage(true);
      else { rebuildStageData(); if (store.stageData) ctrl.replay(); }
      showStatus('↺ 已恢复默认画面、倍速与世界包设置');
    });

    // ==================== 5-Mode 全剧场过场与演出更换控制器 ====================
    const extState = {
      mode: 'character', // character | combat | check | loot | vignette
      lootMode: 'loot',
      vigType: 'location',
      ctrl: null,
      data: null,
      seedSalt: 1
    };

    function populateCombatSelectors() {
      if (!CbtMod) return;
      const trajSel = doc.getElementById('ext-cbt-traj');
      const matSel = doc.getElementById('ext-cbt-mat');
      const varSel = doc.getElementById('ext-cbt-var');
      if (trajSel) {
        const prevT = trajSel.value;
        trajSel.innerHTML = '<option value="">自动路由</option>';
        const customTrajs = typeof WA.listCustomTrajectories === 'function' ? WA.listCustomTrajectories() : [];
        for (const ct of customTrajs) {
          const o = doc.createElement('option'); o.value = ct.id; o.textContent = '★ ' + (ct.label || ct.id); trajSel.appendChild(o);
        }
        if (CbtMod.LABELS?.trajectory) {
          for (const [k, v] of Object.entries(CbtMod.LABELS.trajectory)) {
            const o = doc.createElement('option'); o.value = k; o.textContent = v; trajSel.appendChild(o);
          }
        }
        if (prevT) trajSel.value = prevT;
      }
      if (matSel) {
        const prevM = matSel.value;
        matSel.innerHTML = '<option value="">自动材质</option>';
        const customMats = typeof WA.listCustomMaterials === 'function' ? WA.listCustomMaterials() : [];
        for (const cm of customMats) {
          const o = doc.createElement('option'); o.value = cm.id; o.textContent = '★ ' + (cm.label || cm.id); matSel.appendChild(o);
        }
        if (CbtMod.LABELS?.material) {
          for (const [k, v] of Object.entries(CbtMod.LABELS.material)) {
            const o = doc.createElement('option'); o.value = k; o.textContent = v; matSel.appendChild(o);
          }
        }
        if (prevM) matSel.value = prevM;
      }
      if (varSel) {
        const prev = varSel.value;
        varSel.innerHTML = '<option value="">自动变体</option>';
        const customVars = typeof WA.getActiveWeaponVariants === 'function' ? WA.getActiveWeaponVariants() : [];
        for (const cv of customVars) {
          const o = doc.createElement('option'); o.value = cv.id; o.textContent = '★ ' + (cv.label || cv.id); varSel.appendChild(o);
        }
        if (CbtParser?.WEAPON_VARIANTS) {
          for (const list of Object.values(CbtParser.WEAPON_VARIANTS)) {
            for (const it of list) {
              const o = doc.createElement('option'); o.value = it.id; o.textContent = it.label; varSel.appendChild(o);
            }
          }
        }
        if (prev) varSel.value = prev;
      }
    }

    function syncShaderWorldPackButtons() {
      const box = doc.getElementById('shader-world-packs');
      if (!box || typeof WA.list !== 'function') return;
      const list = WA.list();
      box.innerHTML = '';
      for (const pk of list) {
        const b = doc.createElement('button');
        b.type = 'button';
        b.className = 'btn sm' + (pk.enabled ? ' active' : '');
        b.textContent = (pk.isCustomAssetPack ? '❖ ' : '') + pk.label;
        b.addEventListener('click', () => {
          WA.togglePack(pk.id);
          syncShaderWorldPackButtons();
          populateCombatSelectors();
          rebuildStageData();
          if (extState.mode !== 'character') rebuildExtStage(true);
          else if (store.stageData) ctrl.replay();
        });
        box.appendChild(b);
      }
    }

    function destroyExtCtrl() {
      if (extState.ctrl) { try { extState.ctrl.destroy(); } catch (_) {} extState.ctrl = null; }
    }

    function getExtModuleAndData(mode) {
      const heroName = getActiveEntry()?.parsed?.coreName || Bridge.listSpriteTokens()[0]?.name || '主角';
      if (mode === 'combat') {
        if (!CbtMod) return { mod: null, err: '未加载 01-combat-bundle.js，无法预览战斗演出' };
        const moveTxt = doc.getElementById('ext-cbt-move')?.value.trim() || '骑士长剑重斩';
        const outcome = doc.getElementById('ext-cbt-out')?.value || 'hit';
        const rollStr = outcome === 'crit' ? '1d20(20)+4=24 vs AC 14' : (outcome === 'fumble' ? '1d20(1)+4=5 vs AC 14' : (outcome === 'miss' ? '1d20(5)+4=9 vs AC 14' : '1d20(15)+4=19 vs AC 14'));
        const resStr = outcome === 'crit' ? '暴击命中' : (outcome === 'fumble' ? '大失败失手' : (outcome === 'miss' ? '闪避' : '命中'));
        const dmgStr = outcome === 'crit' ? '26' : (outcome === 'miss' || outcome === 'fumble' ? '0' : '14');
        const recipeLock = {};
        const tr = doc.getElementById('ext-cbt-traj')?.value; if (tr) recipeLock.trajectory = tr;
        const mt = doc.getElementById('ext-cbt-mat')?.value; if (mt) recipeLock.material = mt;
        const wv = doc.getElementById('ext-cbt-var')?.value; if (wv) recipeLock.weaponVariant = wv;
        const cd = doc.getElementById('ext-cbt-cad')?.value; if (cd) recipeLock.cadence = cd;
        const data = CbtMod.normalizeData('combat', {
          round: 'R01',
          actions: [{ side: 'ally', actorName: heroName, move: moveTxt, roll: rollStr, result: resStr, dmg: dmgStr }]
        }, { recipeLock, recipeSalt: extState.seedSalt }, { rawStat: { '主角': { '姓名': heroName, '生命值': 32, '最大生命值': 32 }, '环境': { '地点': '黑曜堡演武场' } } });
        return { mod: CbtMod, data, title: `战斗演出 · ${moveTxt.slice(0, 14)}`, tag: 'COMBAT', tele: `武器/轨迹: ${data.timeline.events[0]?.recipe?.labels?.trajectory || '-'} · 材质: ${data.timeline.events[0]?.recipe?.labels?.material || '-'}` };
      }
      if (mode === 'check') {
        if (!ChkMod) return { mod: null, err: '未加载 03-noncombat-theater-bundle.js，无法预览检定过场' };
        const topic = doc.getElementById('ext-chk-topic')?.value.trim() || '行动检定';
        const sys = doc.getElementById('ext-chk-sys')?.value || 'd20';
        const out = doc.getElementById('ext-chk-out')?.value || 'hit';
        const cat = doc.getElementById('ext-chk-cat')?.value || '潜行渗透';
        const adv = Number(doc.getElementById('ext-chk-adv')?.value || 0);
        const advStr = adv > 0 ? ` +优${adv}` : (adv < 0 ? ` -劣${Math.abs(adv)}` : '');
        const formula = sys === 'd100'
          ? (out === 'crit' ? 'd100(3) <= 65' : (out === 'fumble' ? 'd100(98) <= 65' : (out === 'miss' ? 'd100(78) <= 65' : 'd100(38) <= 65')))
          : (sys === '2d6'
            ? (out === 'crit' ? '2d6(6,5)+2=13' : (out === 'miss' || out === 'fumble' ? '2d6(2,2)+1=5' : '2d6(4,4)+1=9'))
            : (out === 'crit' ? `1d20(20)+3=23 vs DC 14${advStr}` : (out === 'fumble' ? `1d20(1)+3=4 vs DC 14${advStr}` : (out === 'miss' ? `1d20(7)+3=10 vs DC 14${advStr}` : `1d20(14)+3=17 vs DC 14${advStr}`))));
        const resTxt = out === 'crit' ? '大成功' : (out === 'fumble' ? '大失败' : (out === 'miss' ? '失败' : '成功'));
        const data = ChkMod.normalizeData('check', { topic: `${cat} · ${topic}`, formula, result: resTxt, effect: out === 'miss' || out === 'fumble' ? '触发警觉' : '顺利达成目标' }, { seed: extState.seedSalt }, { statData: { '主角': { '姓名': heroName } } });
        return { mod: ChkMod, data, title: `检定过场 · ${sys.toUpperCase()}`, tag: resTxt, tele: `公式: ${formula}` };
      }
      if (mode === 'loot') {
        if (!LootMod) return { mod: null, err: '未加载 03-noncombat-theater-bundle.js，无法预览战利品/结算过场' };
        const lm = extState.lootMode;
        const title = doc.getElementById('ext-loot-title')?.value.trim() || '战利品结算';
        const parsed = lm === 'lvup'
          ? { mode: 'lvup', title, levelUp: { fromLvl: 4, toLvl: 5, pb: 3, hpGain: 8, mpGain: 4 } }
          : (lm === 'settlement'
            ? { isSettlement: true, topic: title, changes: ['金币 +120', '声望 +15'], rules: ['任务链推进'], settlement: '结算已归档' }
            : { mode: 'loot', title, expDelta: 180, goldDelta: 95, itemsGained: [{ name: '【稀有】星钢长剑', delta: 1 }, { name: '【精良】治疗药剂', delta: 2 }] });
        const data = LootMod.normalizeData(lm === 'lvup' ? 'lvup' : 'loot', parsed, { seed: extState.seedSalt }, { statData: { '主角': { '姓名': heroName } } });
        return { mod: LootMod, data, title: `${lm === 'lvup' ? '升级过场' : (lm === 'settlement' ? '事件结算' : '战利品掉落')} · ${title.slice(0, 12)}`, tag: lm.toUpperCase(), tele: `主角: ${heroName} · 模式: ${lm}` };
      }
      if (mode === 'vignette') {
        if (!VigMod) return { mod: null, err: '未加载 03-noncombat-theater-bundle.js，无法预览微过场动画' };
        const vt = extState.vigType;
        const title = doc.getElementById('ext-vig-title')?.value.trim() || '黑曜堡中庭';
        const weather = doc.getElementById('ext-vig-weather')?.value || 'dust';
        const vData = vt === 'crisis'
          ? { base: '生命值', cur: 4, max: 24, prev: 18, stamp: 'WARNING' }
          : (vt === 'rest'
            ? { hpUp: 16, mpUp: 8, clearedDebuff: 1, allies: [heroName, '同行伙伴'], stamp: 'RESTED' }
            : (vt === 'quest'
              ? { title, sub: '阶段目标已达成', stamp: 'DONE' }
              : { curLoc: title, prevLoc: '旧城区石街', locSummary: '风雪与火把交错的石砌回廊', stamp: 'ARRIVED' }));
        const data = VigMod.normalizeData('vignette', { vignetteType: vt, title, vignetteData: vData }, { loc: title, weather, seed: extState.seedSalt }, { statData: { '主角': { '姓名': heroName }, '环境': { '地点': title } } });
        return { mod: VigMod, data, title: `微过场 · ${vt.toUpperCase()}`, tag: vData.stamp, tele: `标题: ${title} · 天气: ${weather}` };
      }
      return { mod: null, err: '' };
    }

    function rebuildExtStage(autoReplay = true) {
      if (extState.mode === 'character') return;
      destroyExtCtrl();
      const stageEl = doc.getElementById('theater-ext-stage');
      const res = getExtModuleAndData(extState.mode);
      const elTitle = doc.getElementById('ext-stage-title');
      const elTag = doc.getElementById('ext-stage-tag');
      const elTele = doc.getElementById('ext-tele-text');
      if (!res.mod || !res.data) {
        if (elTitle) elTitle.textContent = '模块未加载';
        if (elTag) elTag.textContent = 'OFFLINE';
        if (elTele) elTele.textContent = res.err || '当前演出模块不可用';
        if (stageEl) stageEl.innerHTML = '';
        return;
      }
      extState.data = res.data;
      const elGem = doc.getElementById('ext-stage-gem');
      if (elGem) {
        const gemCls = extState.mode === 'combat' ? 'red' : (extState.mode === 'check' ? 'cyan' : (extState.mode === 'loot' ? '' : (extState.vigType === 'crisis' ? 'red' : 'green')));
        elGem.className = 'gem' + (gemCls ? ' ' + gemCls : '');
      }
      if (elTitle) elTitle.textContent = res.title;
      if (elTag) elTag.textContent = res.tag;
      if (elTele) elTele.textContent = res.tele;
      extState.ctrl = K.createStageController(stageEl, 128, res.mod, () => extState.data, null, null, { autoPlay: autoReplay, isStudio: true });
      if (autoReplay && extState.ctrl) extState.ctrl.replay();
    }

    function switchTheaterMode(mode) {
      extState.mode = mode;
      doc.querySelectorAll('[data-theater-mode]').forEach(b => b.classList.toggle('active', b.dataset.theaterMode === mode));
      const isChar = mode === 'character';
      const charWrap = doc.getElementById('theater-char-wrap');
      const extPanel = doc.getElementById('theater-ext-panel');
      if (charWrap) charWrap.style.display = isChar ? 'flex' : 'none';
      if (extPanel) extPanel.style.display = isChar ? 'none' : 'flex';
      ['combat', 'check', 'loot', 'vignette'].forEach(k => {
        const el = doc.getElementById('ext-ctrl-' + k);
        if (el) el.style.display = (k === mode) ? 'flex' : 'none';
      });
      if (isChar) {
        destroyExtCtrl();
        rebuildStageData();
        if (store.stageData) ctrl.replay();
      } else {
        ctrl.pause();
        if (mode === 'combat') populateCombatSelectors();
        rebuildExtStage(true);
      }
    }

    doc.querySelectorAll('[data-theater-mode]').forEach(b => b.addEventListener('click', () => switchTheaterMode(b.dataset.theaterMode)));
    doc.getElementById('btn-ext-replay')?.addEventListener('click', () => extState.ctrl && extState.ctrl.replay());
    doc.getElementById('btn-ext-preview')?.addEventListener('click', () => extState.ctrl && extState.ctrl.showPreview());
    doc.getElementById('btn-ext-random')?.addEventListener('click', () => { extState.seedSalt++; rebuildExtStage(true); });
    ['ext-cbt-move', 'ext-cbt-traj', 'ext-cbt-mat', 'ext-cbt-var', 'ext-cbt-out', 'ext-cbt-cad', 'ext-chk-topic', 'ext-chk-sys', 'ext-chk-out', 'ext-chk-cat', 'ext-chk-adv', 'ext-loot-title', 'ext-vig-title', 'ext-vig-weather'].forEach(id => {
      doc.getElementById(id)?.addEventListener('change', () => rebuildExtStage(true));
    });
    doc.getElementById('ext-cbt-ticker')?.addEventListener('change', (e) => { K.prefs.tickerStyle = e.target.value; rebuildExtStage(true); });
    doc.querySelectorAll('[data-ext-loot-mode]').forEach(b => b.addEventListener('click', () => {
      extState.lootMode = b.dataset.extLootMode;
      doc.querySelectorAll('[data-ext-loot-mode]').forEach(x => x.classList.toggle('active', x === b));
      rebuildExtStage(true);
    }));
    doc.querySelectorAll('[data-ext-vig-type]').forEach(b => b.addEventListener('click', () => {
      extState.vigType = b.dataset.extVigType;
      doc.querySelectorAll('[data-ext-vig-type]').forEach(x => x.classList.toggle('active', x === b));
      rebuildExtStage(true);
    }));

    doc.getElementById('global-speed')?.addEventListener('change', (e) => {
      K.prefs.playbackSpeed = Number(e.target.value) || 1.0;
      showStatus(`✓ 全局演出倍速已切换为 ${K.prefs.playbackSpeed}×`);
    });
    doc.getElementById('global-perf')?.addEventListener('change', (e) => {
      K.prefs.perfTier = e.target.value || 'retro';
      K.repaintAllActiveStages();
      showStatus(`✓ 性能档位已切换为 ${K.prefs.perfTier}`);
    });

    const _unsubPackForTheater = Bridge.onPackChanged(() => { syncShaderWorldPackButtons(); populateCombatSelectors(); });
    syncShaderWorldPackButtons();
    populateCombatSelectors();

    syncPartLibUI();
    syncCssPal(); renderRosterUI(); renderVaultSprites(); syncPackSelectors(); rebuildStageData();
    if (store.stageData) ctrl.replay();
    return () => {
      destroyExtCtrl();
      try { _unsubPackForTheater(); } catch (_) {}
      clearTimeout(msgTimer);
      clearTimeout(_ruleTimer);
      if (_ratioRaf) { try { (win.cancelAnimationFrame || cancelAnimationFrame)(_ratioRaf); } catch (_) {} _ratioRaf = 0; }
      try { if (ctrl && typeof ctrl.destroy === 'function') ctrl.destroy(); } catch (_) {}
      try { _unsubPack(); } catch (_) {}
      try { _unsubSprite(); } catch (_) {}
      try { if (thumbRenderer && typeof thumbRenderer.dispose === 'function') thumbRenderer.dispose(); } catch (_) {}
      try { if (subPrevRenderer && typeof subPrevRenderer.dispose === 'function') subPrevRenderer.dispose(); } catch (_) {}
    };
  }

  function mount(targetContainer = null, opts = {}) {
    assertDependencies();
    if (_mounted) unmount();
    const doc = (opts && opts.document) || (typeof document !== 'undefined' ? document : null);
    if (!doc) throw new Error('[MVU_WORKSHOP_FRONTEND] 当前环境无 DOM document，无法挂载绘画前端');

    if (!opts.skipStyleInject) {
      const existingStyle = doc.getElementById(MVU_WORKSHOP_TEMPLATE.STYLE_ID);
      if (existingStyle) existingStyle.remove();
      const st = doc.createElement('style');
      st.id = MVU_WORKSHOP_TEMPLATE.STYLE_ID;
      st.textContent = MVU_WORKSHOP_TEMPLATE.CSS;
      (doc.head || doc.documentElement).appendChild(st);
      _styleEl = st;
    }

    const host = targetContainer || doc.body;
    if (!host) throw new Error('[MVU_WORKSHOP_FRONTEND] 目标挂载容器不存在');
    const existingRoot = doc.getElementById(MVU_WORKSHOP_TEMPLATE.ROOT_ID);
    if (existingRoot) existingRoot.remove();
    const root = doc.createElement('div');
    root.id = MVU_WORKSHOP_TEMPLATE.ROOT_ID;
    if (opts && opts.embedded) {
      if (root.classList && typeof root.classList.add === 'function') root.classList.add('mvu-ws-embedded');
      else root.className = 'mvu-ws-embedded';
    }
    root.innerHTML = MVU_WORKSHOP_TEMPLATE.HTML;
    host.appendChild(root);
    _rootEl = root;
    _mounted = true;

    if (opts && typeof opts.title === 'string' && opts.title.trim()) {
      const titleEl = doc.getElementById('mvu-ws-title');
      if (titleEl) titleEl.textContent = opts.title.trim();
    }
    if (opts && typeof opts.onClose === 'function') {
      const closeBtn = doc.getElementById('mvu-ws-close-btn');
      if (closeBtn) {
        closeBtn.style.display = 'inline-flex';
        closeBtn.onclick = () => {
          try { opts.onClose(); } catch (_) {}
        };
      }
    }

    const win = resolveHostWin((doc && doc.defaultView) || null);
    if (typeof MONO_KERNEL.setHostWindow === 'function' && win) MONO_KERNEL.setHostWindow(win);
    MVU_DIALOG.setDocument(doc);
    _shellCleanup = bootWorkshopShell(doc);
    return { root, unmount };
  }

  return {
    FRONTEND_VER,
        mount,
    unmount,
    isMounted: () => _mounted
  };
})();