#!/usr/bin/env python3
"""
M2 Combat Theater Local Visual Harness (Zero-Network)

Loads real repository artifacts in strict unidirectional dependency order:
  1. theater-workshop/00-shared-atomic-kernel.js
  2. theater-workshop/02-paint-engine-bundle.js
  3. theater-workshop/01-combat-bundle.js

Renders a deterministic 2 x 2 x 4 matrix (16 frames) aligned with ART_DIRECTION.md
(§3.2 / §6 / §7.2) using local google-chrome + Playwright + Pillow, and stitches
a crisp 1:1 contact sheet at scratch/combat-visual/combat-contact-sheet.png.
"""

from __future__ import annotations

import base64
import io
import json
import os
import shutil
import sys
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageFont, ImageStat
from playwright.sync_api import sync_playwright

REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = REPO_ROOT / "scratch" / "combat-visual"
CONTACT_SHEET_PATH = OUT_DIR / "combat-contact-sheet.png"

ENGINE_SCRIPTS = [
    REPO_ROOT / "theater-workshop" / "00-shared-atomic-kernel.js",
    REPO_ROOT / "theater-workshop" / "02-paint-engine-bundle.js",
    REPO_ROOT / "theater-workshop" / "01-combat-bundle.js",
]

# Combat sample aligned with tests/combat-parser.test.mjs
SAMPLE_COMBAT_FIGHT = """<fight>
类型: 战斗 | 回合: R01 | 先攻: 我方先攻(d20(16)+2=18)
我方动作: 炽焰斩[火/斩击] | 检定: d20(15)+4=19 vs AC14 | 结果: 命中 | 伤害: 10斩击+4火
友方动作: 艾琳娜·寒冰箭[冰/射击] | 检定: d20(20)+3=23 vs AC14 | 结果: 暴击 | 伤害: 12冰
敌方反击: 哥布林队长·重劈[钝击] | 检定: d20(4)+2=6 vs AC15 | 结果: 闪避 | 伤害: 0
我方状态: 主角 HP 22/24 | 艾琳娜 HP 18/18
敌方状态: 哥布林队长 HP 14/40 [灼烧-2/轮]
基线: 主角 1d8+3；艾琳娜 1d6+2
结算: 消耗魔力2
</fight>"""

BENCHMARKS = [
    {
        "id": "benchA_night_castle",
        "title": "Bench A: Night Warm/Cool (castle x night | octopath_cinematic)",
        "biome": "castle",
        "atmo": "night",
        "paletteId": "octopath_cinematic",
        "loc": "黑曜古堡",
        "time": "深夜",
        "seed": 1337,
    },
    {
        "id": "benchB_day_town",
        "title": "Bench B: Dawn Crisp Adventure (town x day | octopath_dawn)",
        "biome": "town",
        "atmo": "day",
        "paletteId": "octopath_dawn",
        "loc": "石砌城镇",
        "time": "清晨",
        "seed": 2026,
    },
]

VIEWPORTS = [
    {
        "id": "mobile_360x152",
        "label": "Mobile 360x152 (<430px)",
        "width": 360,
        "height": 152,
    },
    {
        "id": "desktop_640x180",
        "label": "Desktop 640x180 (>=430px)",
        "width": 640,
        "height": 180,
    },
]

KEYFRAME_SPECS = [
    ("01_windup", "01 Windup / Charge"),
    ("02_smear", "02 Slash / Smear"),
    ("03_hitstop", "03 Impact / Hitstop"),
    ("04_burst", "04 Burst / Aftermath"),
]

HARNESS_HTML = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>M2 Combat Visual Harness</title>
<style>
  html, body {
    margin: 0;
    padding: 0;
    background: #101018;
    overflow: hidden;
  }
  canvas {
    display: block;
    image-rendering: pixelated;
    image-rendering: crisp-edges;
  }
</style>
</head>
<body>
  <canvas id="stage"></canvas>
</body>
</html>
"""

RENDER_MATRIX_JS = r"""
({ fightText, benchmarks, viewports }) => {
  if (typeof MONO_KERNEL === 'undefined') throw new Error('MONO_KERNEL not loaded');
  if (typeof COMBAT_MODULE === 'undefined') throw new Error('COMBAT_MODULE not loaded');
  if (typeof MVU_COMBAT_PARSER === 'undefined') throw new Error('MVU_COMBAT_PARSER not loaded');

  const stage = document.getElementById('stage');
  const vCanvas = document.createElement('canvas');
  const results = [];

  for (const bench of benchmarks) {
    if (!MONO_KERNEL.PALETTES[bench.paletteId]) {
      throw new Error(`Palette not found in MONO_KERNEL.PALETTES: ${bench.paletteId}`);
    }
    if (!COMBAT_MODULE.BIOME_KEYS.includes(bench.biome)) {
      throw new Error(`Biome not found in COMBAT_MODULE.BIOME_KEYS: ${bench.biome}`);
    }

    MONO_KERNEL.prefs.paletteId = bench.paletteId;
    const pal = MONO_KERNEL.getPal(bench.paletteId);
    const parsed = MVU_COMBAT_PARSER.parseRawFightBlock(fightText);
    const statData = {
      '环境': { '地点': bench.loc, '时间': bench.time },
      '主角': { '姓名': '主角', '生命值': 22, '最大生命值': 24, '护甲等级AC': 15 }
    };

    const data = COMBAT_MODULE.normalizeData(
      'combat',
      parsed,
      {
        rawFightText: fightText,
        biome: bench.biome,
        propStyle: bench.biome,
        atmo: bench.atmo,
        loc: bench.loc,
        time: bench.time,
        statData
      },
      {
        loc: bench.loc,
        statData,
        floorId: 1
      }
    );

    // Ensure deterministic biome/atmo/palette alignment for the benchmark matrix
    data.context.biome = bench.biome;
    data.context.atmo = bench.atmo;
    data.control.paletteId = bench.paletteId;
    data.control.seed = bench.seed;

    const durMs = COMBAT_MODULE.getDurationMs(data);
    const previewMs = COMBAT_MODULE.getPreviewMs(data, durMs);
    const triggers = COMBAT_MODULE.getTriggers(data, false);
    const beatMs = data.timeline.beatMs;

    // Pick beat 0 (primary melee slash) and its corresponding hit trigger
    const beatIdx = 0;
    const beat = data.timeline.events[beatIdx];
    const cadKey = beat?.recipe?.cadence?.key || 'standard';
    const cad = (beat && beat.recipe && beat.recipe.cadence)
      || COMBAT_MODULE.CADENCE_PROFILES[cadKey]
      || COMBAT_MODULE.CADENCE_PROFILES.standard;
    const beatStart = beatIdx * beatMs;
    const primaryTrigger = triggers.find(t => t.atMs >= beatStart && t.atMs < beatStart + beatMs)
      || triggers[0]
      || { atMs: beatStart + Math.round(beatMs * cad.hitCut), stopMs: 45 };

    // Deterministic 4-keyframe schedule driven strictly by CADENCE_PROFILES / getTriggers / getDurationMs
    const tWindup = Math.max(0, beatStart + Math.round(beatMs * cad.windEnd * 0.65));
    const tSmear = Math.min(
      durMs - 60,
      Math.max(
        beatStart + Math.round(beatMs * (cad.windEnd + 0.02)),
        primaryTrigger.atMs + Math.round(beatMs * 0.015)
      )
    );
    const tHitstop = Math.min(
      durMs - 50,
      Math.max(
        tSmear + 10,
        primaryTrigger.atMs + Math.round(Math.min(primaryTrigger.stopMs || 45, beatMs * 0.055))
      )
    );
    const tBurst = Math.min(
      durMs - 40,
      Math.max(
        tHitstop + 40,
        primaryTrigger.atMs + Math.round(beatMs * Math.min(0.42, (cad.actDur || 0.42) * 0.65))
      )
    );

    const keyframes = [
      { key: '01_windup', label: '01 Windup / Charge', simMs: tWindup },
      { key: '02_smear',  label: '02 Slash / Smear',   simMs: tSmear },
      { key: '03_hitstop',label: '03 Impact / Hitstop',simMs: tHitstop },
      { key: '04_burst',  label: '04 Burst / Aftermath',simMs: tBurst },
    ];

    for (const vp of viewports) {
      COMBAT_MODULE.clearCache();

      const w = vp.width;
      const h = vp.height;
      const vw = Math.floor(w / 2);
      const vh = Math.floor(h / 2);

      stage.width = w;
      stage.height = h;
      stage.style.width = `${w}px`;
      stage.style.height = `${h}px`;
      vCanvas.width = vw;
      vCanvas.height = vh;

      const ctx = stage.getContext('2d', { alpha: false });
      const vCtx = vCanvas.getContext('2d', { alpha: false });
      ctx.imageSmoothingEnabled = false;
      vCtx.imageSmoothingEnabled = false;

      const metrics = MONO_KERNEL.computeStageMetrics(w, h, vw, vh);
      const fxState = {
        pal,
        paletteId: bench.paletteId,
        metrics,
        tickerStyle: 'tactical'
      };

      for (const kf of keyframes) {
        ctx.imageSmoothingEnabled = false;
        vCtx.imageSmoothingEnabled = false;
        const meta = COMBAT_MODULE.renderFrame(
          ctx,
          vCanvas,
          { w, h },
          kf.simMs,
          durMs,
          data,
          fxState
        );
        const dataUrl = stage.toDataURL('image/png');
        const beatT = Number(((kf.simMs - beatStart) / beatMs).toFixed(3));
        results.push({
          benchId: bench.id,
          benchTitle: bench.title,
          biome: data.context.biome,
          atmo: data.context.atmo,
          paletteId: bench.paletteId,
          viewportId: vp.id,
          viewportLabel: vp.label,
          width: w,
          height: h,
          vw,
          vh,
          isNarrow: metrics.isNarrow,
          keyframeKey: kf.key,
          keyframeLabel: kf.label,
          simMs: kf.simMs,
          durMs,
          previewMs,
          beatT,
          cadenceKey: cad.key,
          hitCut: cad.hitCut,
          triggerAtMs: primaryTrigger.atMs,
          triggerStopMs: primaryTrigger.stopMs || 0,
          move: meta?.move || '',
          pngBase64: dataUrl.split(',')[1]
        });
      }
    }
  }

  return results;
}
"""


def find_chrome_executable() -> str:
    for name in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser"):
        found = shutil.which(name)
        if found:
            return found
    raise RuntimeError("Local google-chrome/chromium executable not found in PATH")


def load_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf",
    ]
    for path in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except OSError:
                pass
    return ImageFont.load_default()


def check_non_blank(img: Image.Image) -> tuple[bool, dict[str, Any]]:
    rgb = img.convert("RGB")
    stat = ImageStat.Stat(rgb)
    mean_stddev = sum(stat.stddev) / 3.0
    extrema = rgb.getextrema()
    span = sum(hi - lo for lo, hi in extrema)
    colors = rgb.getcolors(maxcolors=4096)
    unique_colors = len(colors) if colors is not None else 4096
    ok = mean_stddev > 5.0 and span > 40 and unique_colors >= 16
    return ok, {
        "mean_stddev": round(mean_stddev, 2),
        "channel_span": span,
        "unique_colors_capped": unique_colors,
    }


def build_contact_sheet(frames: list[dict[str, Any]], out_path: Path) -> tuple[int, int]:
    # Group into 4 rows: (benchA, mobile), (benchA, desktop), (benchB, mobile), (benchB, desktop)
    rows: list[tuple[str, str, list[dict[str, Any]]]] = []
    for bench in BENCHMARKS:
        for vp in VIEWPORTS:
            row_frames = [
                f for f in frames
                if f["benchId"] == bench["id"] and f["viewportId"] == vp["id"]
            ]
            row_frames.sort(key=lambda item: item["keyframeKey"])
            rows.append((bench["title"], vp["label"], row_frames))

    cols = len(KEYFRAME_SPECS)
    cell_w = max(vp["width"] for vp in VIEWPORTS)  # 640px native 1:1 width
    cell_img_h = max(vp["height"] for vp in VIEWPORTS)  # 180px native 1:1 height
    cell_header_h = 34
    cell_pad = 12
    row_banner_h = 28
    top_title_h = 44
    outer_pad = 16

    sheet_w = outer_pad * 2 + cols * cell_w + (cols - 1) * cell_pad
    row_block_h = row_banner_h + cell_header_h + cell_img_h + 14
    sheet_h = outer_pad * 2 + top_title_h + len(rows) * row_block_h + (len(rows) - 1) * 10

    canvas = Image.new("RGB", (sheet_w, sheet_h), (18, 17, 28))
    draw = ImageDraw.Draw(canvas)

    font_title = load_font(18)
    font_row = load_font(13)
    font_cell = load_font(12)
    font_sub = load_font(11)

    draw.text(
        (outer_pad, outer_pad),
        "MVU Combat Theater M2 Visual Harness — 2x2x4 Contact Sheet (1:1 Nearest-Pixel Native Capture)",
        fill=(247, 241, 225),
        font=font_title,
    )
    draw.text(
        (outer_pad, outer_pad + 23),
        "Engine: 00-shared-atomic-kernel.js -> 02-paint-engine-bundle.js -> 01-combat-bundle.js | imageSmoothingEnabled=false",
        fill=(154, 148, 178),
        font=font_sub,
    )

    y_cursor = outer_pad + top_title_h
    for bench_title, vp_label, row_frames in rows:
        # Row banner
        draw.rectangle(
            [outer_pad, y_cursor, sheet_w - outer_pad, y_cursor + row_banner_h - 4],
            fill=(31, 28, 46),
            outline=(74, 68, 102),
            width=1,
        )
        draw.text(
            (outer_pad + 10, y_cursor + 5),
            f"{bench_title}   ||   Viewport: {vp_label}",
            fill=(255, 229, 153),
            font=font_row,
        )
        y_row_cells = y_cursor + row_banner_h

        for col_idx, frame in enumerate(row_frames):
            x0 = outer_pad + col_idx * (cell_w + cell_pad)
            y0 = y_row_cells
            x1 = x0 + cell_w
            y1 = y0 + cell_header_h + cell_img_h + 8

            draw.rectangle([x0, y0, x1, y1], fill=(24, 22, 36), outline=(62, 58, 86), width=1)
            line1 = f"{frame['keyframeLabel']}   [{frame['width']}x{frame['height']} | vw={frame['vw']} vh={frame['vh']}]"
            line2 = (
                f"simMs={frame['simMs']}/{frame['durMs']}ms  beatT={frame['beatT']:.3f}  "
                f"cad={frame['cadenceKey']} (hitCut={frame['hitCut']}, stop={frame['triggerStopMs']}ms)"
            )
            draw.text((x0 + 8, y0 + 3), line1, fill=(235, 232, 245), font=font_cell)
            draw.text((x0 + 8, y0 + 18), line2, fill=(156, 176, 206), font=font_sub)

            img: Image.Image = frame["image"]
            # Paste at 1:1 native pixel resolution (no blur scaling); center narrower mobile frames
            paste_x = x0 + (cell_w - img.width) // 2
            paste_y = y0 + cell_header_h + (cell_img_h - img.height) // 2 + 4
            draw.rectangle(
                [paste_x - 1, paste_y - 1, paste_x + img.width, paste_y + img.height],
                outline=(102, 96, 134),
                width=1,
            )
            canvas.paste(img, (paste_x, paste_y))

        y_cursor += row_block_h + 10

    canvas.save(out_path, format="PNG")
    return canvas.size


def main() -> int:
    for script in ENGINE_SCRIPTS:
        if not script.is_file():
            print(f"[ERROR] Missing engine script: {script}", file=sys.stderr)
            return 1

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    chrome_path = find_chrome_executable()

    console_errors: list[str] = []
    page_errors: list[str] = []

    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=chrome_path,
            headless=True,
            args=["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"],
        )
        try:
            context = browser.new_context(viewport={"width": 800, "height": 400}, device_scale_factor=1)
            page = context.new_page()

            page.on(
                "console",
                lambda msg: console_errors.append(f"[{msg.type}] {msg.text}")
                if msg.type == "error"
                else None,
            )
            page.on("pageerror", lambda err: page_errors.append(str(err)))

            # Block any accidental external network traffic
            page.route("**/*", lambda route: route.abort())

            page.set_content(HARNESS_HTML, wait_until="load")
            for script in ENGINE_SCRIPTS:
                page.add_script_tag(path=str(script))

            frames = page.evaluate(
                RENDER_MATRIX_JS,
                {
                    "fightText": SAMPLE_COMBAT_FIGHT,
                    "benchmarks": BENCHMARKS,
                    "viewports": VIEWPORTS,
                },
            )
        finally:
            browser.close()

    if len(frames) != 16:
        print(f"[ERROR] Expected 16 frames, got {len(frames)}", file=sys.stderr)
        return 1

    blank_failures: list[str] = []
    for frame in frames:
        raw_png = base64.b64decode(frame["pngBase64"])
        img = Image.open(io.BytesIO(raw_png)).convert("RGB")
        frame["image"] = img

        filename = f"{frame['benchId']}_{frame['viewportId']}_{frame['keyframeKey']}.png"
        frame_path = OUT_DIR / filename
        img.save(frame_path, format="PNG")

        ok, stats = check_non_blank(img)
        if not ok:
            blank_failures.append(f"{filename}: {json.dumps(stats)}")

    sheet_w, sheet_h = build_contact_sheet(frames, CONTACT_SHEET_PATH)

    print("=== Combat Visual Harness Summary ===")
    print(f"Chrome executable : {chrome_path}")
    print(f"Frames rendered   : {len(frames)} / 16 (2 benchmarks x 2 viewports x 4 keyframes)")
    print(f"Console errors    : {len(console_errors)}")
    print(f"Page errors       : {len(page_errors)}")
    print(f"Non-blank check   : {'PASS (16/16 non-blank)' if not blank_failures else f'FAIL ({len(blank_failures)} blank)'}")
    print(f"Contact sheet     : {CONTACT_SHEET_PATH.relative_to(REPO_ROOT)} ({sheet_w}x{sheet_h})")

    if console_errors:
        for err in console_errors:
            print(f"  console error: {err}", file=sys.stderr)
    if page_errors:
        for err in page_errors:
            print(f"  page error: {err}", file=sys.stderr)
    if blank_failures:
        for fail in blank_failures:
            print(f"  blank frame: {fail}", file=sys.stderr)

    if console_errors or page_errors or blank_failures:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
