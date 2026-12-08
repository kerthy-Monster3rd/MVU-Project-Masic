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
                <button type="button" class="btn sm active" data-pal="octopath_hd2d">✦ HD-2D 全彩</button>
                <button type="button" class="btn sm" data-pal="octopath_cinematic">HD-2D 深影</button>
                <button type="button" class="btn sm" data-pal="octopath_dawn">HD-2D 晨光</button>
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
