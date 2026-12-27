# Brand, Layout, and Motion Reference

## Contents

1. [Palette and visual tokens](#palette-and-visual-tokens)
2. [16:9 landscape geometry (1920x1080)](#169-landscape-geometry-1920x1080)
3. [Symmetric 9:16 vertical geometry (1080x1920)](#symmetric-916-vertical-geometry-1080x1920)
4. [Burned-in caption pills and clearances](#burned-in-caption-pills-and-clearances)
5. [Typography floors](#typography-floors)
6. [Local .woff2 font caching](#local-woff2-font-caching)
7. [Deterministic transitions and motion rules](#deterministic-transitions-and-motion-rules)
8. [Per-format thumbnail selections](#per-format-thumbnail-selections)
9. [Partner icons and visual-craft benchmarking](#partner-icons-and-visual-craft-benchmarking)

## Palette and visual tokens

Use high-contrast dark surfaces so thin diagram lines and code labels stay crisp
after H.264 `yuv420p` chroma subsampling:

| Token | Hex / Value | Role |
| --- | --- | --- |
| Background | `#000000` | Base canvas with subtle radial dot grid (`36 px` pitch, max alpha `0.11`) |
| Raised surface | `#0a0a0a` | Cards, panels, and caption pill fill (`rgba(10, 10, 10, 0.92)` to `0.94`) |
| Border rule | `#262626` | Card strokes, caption pill border, inactive track lines (`2 px` to `2.5 px`) |
| Primary ink | `#f5f5f5` | Headlines, body text, captions, and vector icons |
| Muted ink | `#a3a3a3` | Secondary labels, inactive step labels, and domain tags |
| Accent | `#4ade80` | Active state, accent keywords, glowing pulses, and progress bar end |
| Accent deep | `#22c55e` | Completed indicators and progress bar start |

Pre-render the static dot grid once on an offscreen `gridCanvas` at startup.
Copy `gridCanvas` with `ctx.drawImage(gridCanvas, 0, 0)` at the start of every
`drawScene(t)` call.

## 16:9 landscape geometry (1920x1080)

Divide the `1920x1080` canvas into five non-overlapping vertical bands:

| Band | Vertical span (`y`) | Purpose |
| --- | --- | --- |
| Header | `36` to `96` | Brand lockup on the left (`x=72`), act pill on the right (`x=1848`) |
| Headline | `124` to `184` | Centered single-line kinetic headline (`cy=152`, `50 px` bold) |
| Diagram stage | `224` to `836` | Three-act architecture diagrams (`h=612`, side margins `72 px`) |
| Caption band | `888` to `962` | Burned-in translucent caption pill (`h=74`, `52 px` below stage) |
| Footer and bar | `1010` to `1080` | Three-act progress labels at `y=1028` and `4 px` bottom progress bar |

Keep every diagram node and connector strictly inside `y=224..836`. Maintaining
at least `52 px` between the stage bottom (`836`) and the caption pill top
(`888`) prevents any caption overlap during slide-in motion.

## Symmetric 9:16 vertical geometry (1080x1920)

Recompose the layout vertically for mobile Reels and Shorts. Never crop or
letterbox the 16:9 canvas. Anchor every horizontal coordinate to four constants:

```javascript
const SL = 70;
const SR = 1010;
const SW = SR - SL;
const CX = SL + SW / 2;
```

These constants guarantee equal `70 px` left and right margins, a `940 px` safe
content width, and an exact centerline at `x=540`. Divide the `1920 px` height
into seven non-overlapping bands that clear social-platform chrome:

| Band | Vertical span (`y`) | Purpose |
| --- | --- | --- |
| Top safe margin | `0` to `176` | Clear status bar and top Reels/Shorts overlays |
| Header | `186` to `248` | Brand lockup at `x=SL`, act pill aligned to `x=SR` |
| Headline | `264` to `374` | Two-line centered headline (`48 px` bold, `58 px` line height) |
| Diagram stage | `402` to `1326` | Vertical top-to-bottom architecture stack (`h=924`) |
| Caption band | `1368` to `1516` | Full-width `SW` two-line caption pill (`h=148`, `42 px` clearance) |
| Progress footer | `1544` to `1570` | Rounded `8 px` progress bar and domain label above `340 px` bottom margin |
| Bottom safe margin | `1580` to `1920` | Clear Reels, Shorts, and TikTok controls and descriptions |

## Burned-in caption pills and clearances

Render captions directly onto the canvas inside `drawCaptions(t)` using a
declarative `CAPTIONS` array with start (`s`) and end (`e`) timestamps in
seconds.

- Enter each caption with `easeOut(prog(t, cap.s, 0.18))` and an `8 px` upward
  slide.
- Exit each caption with `easeOut(prog(t, cap.e - 0.14, 0.14))`. Hold the final
  caption visible to `TOTAL_DUR`.
- Style the pill with fill `rgba(10, 10, 10, 0.92)` (16:9) or `0.94` (9:16),
  stroke `#262626` (`2 px` to `2.2 px`), border radius `20 px` (16:9) or
  `24 px` (9:16), and shadow `rgba(0, 0, 0, 0.75)` with `24 px` to `28 px` blur.
- In 16:9, size `pillW = Math.min(1760, totalW + 80)` and `pillH = 74`.
- In 9:16, span the full symmetric column `pillX = SL`, `pillW = SW`, and
  `pillH = 148` with `54 px` line height for two-line captions.
- Highlight key product terms in `#4ade80` bold (`700`) and render technical
  domains or commands in `JetBrains Mono` (`600`).

## Typography floors

Enforce minimum font sizes so text stays legible on phones and compressed
streams:

| Element | Font family | 16:9 minimum | 9:16 minimum |
| --- | --- | --- | --- |
| Kinetic headline | `Space Grotesk` (`700`) | `50 px` | `48 px` |
| Burned-in caption | `Montserrat` (`600` / `700`) | `32 px` | `41 px` |
| Caption inline code | `JetBrains Mono` (`600`) | `30 px` | `38 px` |
| Card title | `Space Grotesk` (`600` / `700`) | `24 px` | `24 px` |
| Card body and badges | `Montserrat` (`500`) | `18 px` | `20 px` |
| Monospace URLs and footer | `JetBrains Mono` (`500` / `600`) | `16 px` | `18 px` |

Never drop below `16 px` in 16:9 or `18 px` in 9:16 for any visible label.

## Local .woff2 font caching

Headless Chromium batches open fresh browser contexts on every 50 frames. Remote
Google Fonts requests fail intermittently or fall back to system fonts mid-run,
causing visible frame flashes.

1. Fetch Google Fonts CSS with a modern Chrome user agent, save every `.woff2`
   file into `/tmp/<slug>/fonts/f_XX.woff2`, and rewrite every `url(...)` entry
   in `fonts.css` to `file:///tmp/<slug>/fonts/f_XX.woff2`:

```bash
FONT_DIR="/tmp/${SLUG}/fonts"
mkdir -p "${FONT_DIR}"
python3 - "${FONT_DIR}" <<'PY'
import pathlib, re, sys, urllib.request

out = pathlib.Path(sys.argv[1])
ua = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36"}
css_url = (
    "https://fonts.googleapis.com/css2?"
    "family=JetBrains+Mono:wght@500;600&"
    "family=Montserrat:wght@500;600;700&"
    "family=Space+Grotesk:wght@600;700&display=swap"
)
css = urllib.request.urlopen(urllib.request.Request(css_url, headers=ua)).read().decode()
for idx, url in enumerate(sorted(set(re.findall(r"https://[^)]+\.woff2", css)))):
    dst = out / f"f_{idx:02d}.woff2"
    dst.write_bytes(urllib.request.urlopen(urllib.request.Request(url, headers=ua)).read())
    css = css.replace(url, dst.as_uri())
(out / "fonts.css").write_text(css)
PY
```

2. Link `<link href="file:///tmp/<slug>/fonts/fonts.css" rel="stylesheet" />`
   in both HTML scenes.
3. In `window.loadAllFonts()`, call `document.fonts.load(spec)` for every
   family-weight-size pair and await `document.fonts.ready`. If any
   `document.fonts.check(spec)` returns `false`, throw an `Error`. Run
   `drawScene(0)` once to warm up glyph rasterization before frame capture
   starts, and expose `window.renderFrame(t)` to return base64 JPEG data:

```javascript
window.loadAllFonts = async () => {
  const specs = [
    '600 24px "Space Grotesk"',
    '700 48px "Space Grotesk"',
    '500 18px "Montserrat"',
    '600 32px "Montserrat"',
    '700 32px "Montserrat"',
    '500 16px "JetBrains Mono"',
    '600 30px "JetBrains Mono"',
  ];
  await Promise.all(specs.map((s) => document.fonts.load(s)));
  await document.fonts.ready;
  for (const s of specs) {
    if (!document.fonts.check(s)) throw new Error(`Font failed to load: ${s}`);
  }
  drawScene(0);
  return specs.length;
};

window.renderFrame = (t) => {
  drawScene(t);
  return canvas.toDataURL("image/jpeg", 0.94).split(",")[1];
};
```

## Deterministic transitions and motion rules

Every frame must depend solely on the numeric timestamp `t = frame / fps`.

- Use `clamp`, `prog(t, start, duration)`, `easeOut`, `easeInOut`, and
  `easeOutBack` for all motion and opacity curves.
- Use `lerpColor(hexA, hexB, f)` to transition fills, borders, and highlights
  between states. Never flip colors or alphas on a single-frame boolean toggle.
- Crossfade between acts over `0.42 s` (`a1` fades out as `a2` fades in).
  Smooth eased transitions keep frame-to-frame grayscale pixel diffs below
  `3.0` on a `0` to `255` scale, while `scripts/check-render.py` enforces a
  default `--max-frame-diff 8.0` glitch-spike ceiling.
- Drive continuous effects (dashed line offsets, glowing packet pulses) from `t`
  modulo a fixed period, never from `Date.now()` or `performance.now()`.
- Never use CSS transitions, CSS `@keyframes`, or `requestAnimationFrame` in a
  rendered scene file.

## Per-format thumbnail selections

Generate 3 distinct high-contrast PNG thumbnail options for each target aspect
ratio so the operator chooses the strongest cover without re-rendering.

| Format | Target platform | Dimensions | Safe focal zone | Copy ceiling |
| --- | --- | --- | --- | --- |
| 16:9 landscape | YouTube, docs, web | `1280x720` PNG | Full canvas minus `56 px` outer margin and lower-right `160x64` duration badge | `<= 5` to `7` words |
| 9:16 vertical | Reels, Shorts, TikTok | `1080x1920` PNG | Centered `1080x1080` square (`y=420..1500`) inside `SL=70..SR=1010` | `<= 5` to `7` words |

Follow these thumbnail craft rules:

- Differentiate all 3 options per format by visual angle: option 1 highlights
  the hero architecture focal, option 2 highlights the contrast or workflow
  split, and option 3 highlights the final outcome or key proof point.
- Keep the headline and primary focal visual of every 9:16 thumbnail strictly
  inside `y=420..1500` so Instagram and Reels 1:1 profile-grid crops never clip
  text or icons.
- Size thumbnail headlines at `72 px` to `96 px` bold `Space Grotesk` (`700`)
  on high-contrast `#000000` / `#0a0a0a` surfaces with `#4ade80` accent
  keywords so mobile feed previews stay readable at small card widths.
- Size the brand lockup to at least `18%` to `24%` of thumbnail width and at
  least `48 px` to `64 px` height on both formats. On 9:16 thumbnails, place
  the brand lockup inside the centered `1080x1080` safe square (`y=420..1500`)
  so brand identity stays unmistakable in small mobile feeds.
- Use concrete developer-owned phrasing (for example, `"for your coding
  agents"`) instead of generic `"AI"` phrasing.
- Write `"zero"` instead of bare `"0"` on its own in headlines, captions, and
  thumbnails (for example, `"Zero public IPs"` instead of `"0 public IPs"`).
  Keep `"$0"` for currency.
- When writing social or publish captions with emojis, never mix emojis and `•`
  bullets inside the same list. Keep list markers uniform (all `•` or all `—`),
  and restrict tasteful emojis to standalone hooks, section headers, or closing
  CTA lines alongside clean typographic separators (`—`, `→`, `·`).
- Link `/tmp/<slug>/fonts/fonts.css` and expose `window.loadAllFonts()` plus
  `window.renderThumbnail(index)` returning `canvas.toDataURL("image/png").split(",")[1]`.
- Inspect every generated PNG with `read_file` before publishing.
- In the dual-format `index.html` player, render a format-aware Thumbnail
  Selections gallery that updates on `16:9` / `9:16` toggle, sets
  `video.poster` when a user clicks a thumbnail card, and offers a 1-click
  `Download PNG` link on each card.

## Partner icons and visual-craft benchmarking

### Official partner and harness brand icons

When a scene or thumbnail names partner or ecosystem harnesses or tools (for
example, Claude Code, Codex, Pi, Antigravity, or T3 Code), draw their real
official brand icon assets instead of plain text pills so viewers recognize
each tool immediately.

1. Copy official SVG or PNG icon files from the repository (for example,
   `website/public/brand/agents/`) into `/tmp/<slug>/assets/` so headless
   Chromium loads every icon from `file://` with zero network fetches.
2. Preload every icon inside `window.loadAllAssets()` (called from
   `window.loadAllFonts()` before `drawScene(0)`) using `Image` plus
   `await img.decode()`. Reject the promise if any icon fails to load.

### Optional visual-craft baseline benchmarking

When raising visual polish on a flagship explainer, benchmark rendered frames
directly against a high-craft product site (for example, `https://t3.codes`):

1. Capture reference desktop and mobile screenshots of the target site into
   `/tmp/<slug>/benchmark/` with `/agent-browser`.
2. Grade extracted keyframes from `/tmp/<slug>/verify/` and rendered thumbnails
   directly against those reference screenshots in `/grade` for typography
   hierarchy, spacing rhythm, icon crispness, and contrast.
