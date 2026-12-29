---
name: explainer-video
description: |
  Produce deterministic 16:9 landscape (1920x1080) and 9:16 Reels/Shorts
  (1080x1920) explainer videos with neural narration, burned-in captions,
  per-format thumbnail selections, RAM-safe batched rendering, and automated
  quality verification. TRIGGER when: asked to create, render, update, or verify
  a 16:9 or 9:16 explainer video, product architecture video, motion-graphics
  canvas video, per-format video thumbnails, or dual-format video player. Do NOT
  trigger for browser screen recordings of live apps (use /agent-browser),
  static HTML specs (use /spec), or general ffmpeg one-liners.
allowed-tools: Read, Write, Edit, Bash
disable-model-invocation: true
---

# Explainer Video

Produce synchronized 16:9 and 9:16 explainer videos on an isolated node. Every
frame renders deterministically from a pure HTML5 Canvas function `drawScene(t)`
without CSS animations or wall-clock timers.

## Bundled resources

Load or run each bundled file at the stage that uses it:

- [`references/audio-and-pronunciation.md`](references/audio-and-pronunciation.md):
  Load in Stage 1 and Stage 2 for pacing targets, phonetic tests, tail splicing,
  and audio stream reuse. Load it again to replace the voice of an approved
  video.
- [`references/brand-and-layout.md`](references/brand-and-layout.md):
  Load in Stage 3 for 16:9 and 9:16 geometry, caption pills, typography floors,
  local `.woff2` caching, and smooth transition rules.
- [`scripts/render-canvas.py`](scripts/render-canvas.py):
  Run in Stage 4 to render frames in 50-frame batches, mux atomically, and
  delete temporary frames.
- [`scripts/render-thumbnails.py`](scripts/render-thumbnails.py):
  Run in Stage 5 to render 3 distinct high-contrast PNG thumbnail options per
  format with local `.woff2` font preload and atomic file writes.
- [`scripts/check-render.py`](scripts/check-render.py):
  Run in Stage 6 on every output MP4 and thumbnail set to verify streams,
  frame-diff stability, audio headroom, and PNG thumbnail dimensions.

## Prerequisites

Run the explainer-video workflow on an isolated node with `ffmpeg`, `ffprobe`,
`python3`, Playwright Chromium, and `edge-tts` installed. Create an isolated
virtual environment under `/tmp/<slug>/venv` before rendering:

```bash
python3 -m venv "/tmp/${SLUG}/venv"
VENV_PYTHON="/tmp/${SLUG}/venv/bin/python"
"${VENV_PYTHON}" -m pip install --quiet playwright edge-tts
```

On a fresh node without a local Chromium binary, run
`"/tmp/${SLUG}/venv/bin/playwright" install chromium` or pass `--chrome-path` /
`CHROME_PATH`.

Store intermediate scripts, cached fonts, and temporary frames under
`/tmp/<slug>/`. Keep the Git repository free of temporary frame folders and
scratch audio.

## Stage 1: Ground and script

1. Read the source repository or product specification before drafting copy.
   Verify every product name, domain, port, and architectural flow against
   tracked code.
2. Load [`references/audio-and-pronunciation.md`](references/audio-and-pronunciation.md).
3. Write a concise narration script in friend-style spoken prose at `2.6` to `2.9`
   words per second. For a 33-second video, target `75` to `92` spoken words.
4. Split the script into 3 acts with explicit time windows. Keep one visual
   concept per beat.
5. Prepare two parallel text forms: a phonetic TTS script for neural synthesis
   and a display caption array with exact brand spelling.

## Stage 2: Neural TTS and pronunciation gate

1. Synthesize a short phonetic test clip for every brand name, acronym, and
   domain in the script:

```bash
"/tmp/${SLUG}/venv/bin/edge-tts" --voice en-US-AndrewMultilingualNeural --rate=+14% --text "${PHONETIC_TEST}" --write-media "/tmp/${SLUG}/pron_test.mp3"
```
2. Inspect the test clip directly with `read_file` audio playback before
   generating the full narration. Never skip this listening check. If the
   session cannot play audio, ask the operator to listen and choose.
3. If any term sounds wrong, adjust the phonetic spelling in the TTS script and
   repeat steps 1 and 2 until the clip sounds clear.
4. Generate the full narration track with word and sentence timing JSON using
   `edge-tts`.
5. Pad or splice the narration track to the exact target duration with `20 ms`
   fades and a `-1 dB` limiter. Export `48000 Hz` stereo AAC `.m4a`.
6. When creating a 9:16 variant after an approved 16:9 master, extract the exact
   approved audio stream instead of re-synthesizing:

```bash
ffmpeg -y -i "${MASTER_16X9}" -vn -c:a copy "${APPROVED_M4A}"
```

## Stage 3: Deterministic canvas 16:9 and 9:16

1. Load [`references/brand-and-layout.md`](references/brand-and-layout.md).
2. Download every required font weight to `/tmp/<slug>/fonts/` as local `.woff2`
   files with a local `fonts.css` using `file://` URLs. When naming partner
   harnesses or tools (for example, Claude Code, Codex, Pi, Antigravity, or
   T3 Code), copy their official icon assets (for example, from
   `website/public/brand/agents/`) into `/tmp/<slug>/assets/` and preload them
   in `window.loadAllAssets()` before `drawScene(0)` instead of drawing plain
   text pills. Never depend on live network fetches during headless rendering.
3. Author `scene_16x9.html` (`1920x1080`) and `scene_9x16.html` (`1080x1920`)
   as standalone HTML5 Canvas documents.
4. Expose three globals on `window` in each scene file:
   - `window.loadAllFonts()`: awaits `document.fonts.load(...)` for every face,
     checks every face with `document.fonts.check(...)`, calls `drawScene(0)`,
     and returns the loaded face count.
   - `drawScene(t)`: renders the exact frame at timestamp `t` in seconds using
     pure math (`easeOut`, `easeInOut`, `lerpColor`).
   - `window.renderFrame(t)`: calls `drawScene(t)` and returns base64 JPEG data
     without the data-URL prefix.
5. Forbid CSS animations, `setInterval`, `setTimeout`, `requestAnimationFrame`,
   and binary color or opacity snaps. Every state change transitions over at
   least `0.18 s`.
6. Keep 9:16 geometry strictly symmetric (`SL=70`, `SR=1010`, `SW=940`,
   `CX=540`) and keep captions plus footer above the `340 px` bottom social-UI
   safe margin.

## Stage 4: RAM-safe 50-frame batched render and atomic mux

1. Render each scene with [`scripts/render-canvas.py`](scripts/render-canvas.py)
   using the default `50`-frame batch size:

```bash
"${VENV_PYTHON}" .agro/skills/explainer-video/scripts/render-canvas.py \
  --scene "/tmp/${SLUG}/scene_16x9.html" \
  --audio "/tmp/${SLUG}/narration_approved.m4a" \
  --output "${OUT_DIR}/${SLUG}-16x9.mp4" \
  --width 1920 --height 1080 --fps 30 --duration 33.0 \
  --batch-size 50 --frames-dir "/tmp/${SLUG}/frames_16x9"
```

2. Run the same command for the 9:16 scene with `--width 1080 --height 1920`
   and `--frames-dir "/tmp/${SLUG}/frames_9x16"`.
3. Confirm that the script closes Chromium and runs `gc.collect()` after every
   50-frame batch, resumes any existing non-empty frames after interruption,
   writes to a temporary `.tmp.mp4` before atomic `os.replace`, and deletes the
   temporary frames directory immediately after muxing.

## Stage 5: Per-format thumbnails and dual-format player

1. Author standalone thumbnail canvas files `thumbs_16x9.html` (`1280x720`) and
   `thumbs_9x16.html` (`1080x1920`) linked to `/tmp/<slug>/fonts/fonts.css`.
   Design 3 distinct high-contrast options per format with bold mobile-readable
   copy (`<= 5` to `7` words). On 9:16 thumbnails, keep the headline and focal
   visual inside the centered `1080x1080` square (`y=420..1500`) so Instagram
   and Reels profile-grid crops stay clean.
2. Expose `window.loadAllFonts()` and `window.renderThumbnail(index)` (returning
   base64 PNG data without the data-URL prefix) in both thumbnail scenes.
3. Render both thumbnail sets with
   [`scripts/render-thumbnails.py`](scripts/render-thumbnails.py):

```bash
"${VENV_PYTHON}" .agro/skills/explainer-video/scripts/render-thumbnails.py \
  --scene "/tmp/${SLUG}/thumbs_16x9.html" \
  --out-dir "${OUT_DIR}" --prefix "${SLUG}-thumb-16x9" \
  --count 3 --width 1280 --height 720

"${VENV_PYTHON}" .agro/skills/explainer-video/scripts/render-thumbnails.py \
  --scene "/tmp/${SLUG}/thumbs_9x16.html" \
  --out-dir "${OUT_DIR}" --prefix "${SLUG}-thumb-9x16" \
  --count 3 --width 1080 --height 1920
```

4. Inspect every generated thumbnail PNG directly with `read_file` to confirm
   mobile legibility, font rendering, high contrast, and clean 9:16 square-crop
   centering.
5. Create a self-contained `index.html` player beside the two MP4 outputs and
   six thumbnail PNGs.
6. Provide a `16:9 Landscape` and `9:16 Reels / Shorts` toggle button pair. On
   toggle, swap `video.src`, swap `video.poster` to the active format's default
   thumbnail, swap the Thumbnail Selections gallery to the 3 matching options,
   update the resolution metadata badge and download link, call `video.load()`,
   and restore `currentTime` and play/pause state inside a `{ once: true }`
   `loadedmetadata` listener.
7. Include a format-aware Thumbnail Selections gallery under the player. Clicking
   any thumbnail card applies that PNG live as `<video poster>`, and each card
   provides a 1-click `Download PNG` link.
8. Keep the page to the player, thumbnails, and publish captions. Put review
   notes, check results, and disclosures in the PR body.
9. Constrain the vertical frame with `aspect-ratio: 9 / 16` and `max-width:
   420px` so desktop reviewers see the full vertical frame without scrolling.

## Stage 6: Mandatory verification gate

1. Run [`scripts/check-render.py`](scripts/check-render.py) against both the
   16:9 MP4 and the 9:16 MP4 with their 3 per-format thumbnail PNGs:

```bash
python3 .agro/skills/explainer-video/scripts/check-render.py \
  --width 1920 --height 1080 --fps 30 \
  --thumb-width 1280 --thumb-height 720 \
  --thumbnail "${OUT_DIR}/${SLUG}-thumb-16x9-1.png" \
  --thumbnail "${OUT_DIR}/${SLUG}-thumb-16x9-2.png" \
  --thumbnail "${OUT_DIR}/${SLUG}-thumb-16x9-3.png" \
  "${OUT_DIR}/${SLUG}-16x9.mp4"

python3 .agro/skills/explainer-video/scripts/check-render.py \
  --width 1080 --height 1920 --fps 30 \
  --thumb-width 1080 --thumb-height 1920 \
  --thumbnail "${OUT_DIR}/${SLUG}-thumb-9x16-1.png" \
  --thumbnail "${OUT_DIR}/${SLUG}-thumb-9x16-2.png" \
  --thumbnail "${OUT_DIR}/${SLUG}-thumb-9x16-3.png" \
  "${OUT_DIR}/${SLUG}-9x16.mp4"
```

2. Require exit code `0` on both files. Exit `0` proves valid H.264 `yuv420p`
   video at exact dimensions and fps, valid `48000 Hz` stereo AAC audio, zero
   frame-to-frame pixel-diff spikes, clean peak headroom without clipping, and
   non-empty PNG thumbnails at exact per-format dimensions.
3. Extract representative still frames across all 3 acts into
   `/tmp/<slug>/verify/` and inspect them with `read_file` to confirm caption
   alignment, contrast, font rendering, and zero element overlap. The values
   `5.0`, `17.0`, and `28.0` are example act midpoints for a 33-second video.
   Replace `5.0`, `17.0`, and `28.0` with one timestamp inside each act of your
   video:

```bash
mkdir -p "/tmp/${SLUG}/verify"
for ts in 5.0 17.0 28.0; do
  ffmpeg -y -v error -ss "${ts}" -i "${OUT_DIR}/${SLUG}-16x9.mp4" \
    -frames:v 1 "/tmp/${SLUG}/verify/16x9_${ts}.png"
  ffmpeg -y -v error -ss "${ts}" -i "${OUT_DIR}/${SLUG}-9x16.mp4" \
    -frames:v 1 "/tmp/${SLUG}/verify/9x16_${ts}.png"
done
```
4. Optional visual-craft benchmark: capture reference screenshots of a target
   product site (for example, `https://t3.codes`) into `/tmp/<slug>/benchmark/`
   with `/agent-browser` and grade extracted keyframes against those
   screenshots in `/grade`.
5. Remove every temporary PNG inspection frame and benchmark capture.
6. Confirm zero scratch artifacts remain in the Git working tree.

## Guardrails

- Never ship a video or thumbnail set before `scripts/check-render.py` exits
  `0` on every format.
- Never ship thumbnails before inspecting every generated PNG with `read_file`.
- Never render from remote font URLs; always cache local `.woff2` files first.
- Never render more than `50` frames per Chromium browser instance on a sandbox
  node.
- When an approved 16:9 audio track exists, never re-synthesize TTS for the
  9:16 variant.
- Never commit `/tmp/` scratch files, raw JPEG frame dumps, or unverified MP4
  files into the harness repository.
