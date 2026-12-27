#!/usr/bin/env python3
import argparse
import base64
import gc
import glob
import os
import sys
from pathlib import Path


PNG_MAGIC = b"\x89PNG\r\n\x1a\n"


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Render deterministic per-format PNG thumbnail options from an HTML5 Canvas scene."
    )
    parser.add_argument("--scene", required=True, help="Path or file:// URL to the thumbnail HTML scene file.")
    parser.add_argument("--out-dir", required=True, help="Destination directory for rendered PNG thumbnails.")
    parser.add_argument("--prefix", required=True, help="Output filename prefix (writes <prefix>-1.png .. <prefix>-N.png).")
    parser.add_argument("--count", type=int, default=3, help="Number of thumbnail options to render.")
    parser.add_argument("--width", type=int, default=1280, help="Canvas viewport width in pixels.")
    parser.add_argument("--height", type=int, default=720, help="Canvas viewport height in pixels.")
    parser.add_argument("--chrome-path", default=None, help="Optional Chromium binary path.")
    return parser.parse_args()


def resolve_scene_url(scene: str) -> str:
    if scene.startswith(("file://", "http://", "https://")):
        return scene
    return Path(scene).resolve().as_uri()


def resolve_chrome_path(explicit: str | None) -> str | None:
    if explicit:
        return explicit
    env_path = os.environ.get("CHROME_PATH")
    if env_path and os.path.isfile(env_path):
        return env_path
    patterns = [
        os.path.expanduser("~/.agent-browser/browsers/chrome-*/chrome"),
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser",
        "/usr/bin/google-chrome",
    ]
    for pattern in patterns:
        matches = sorted(glob.glob(pattern))
        if matches:
            return matches[-1]
    return None


def render_thumbnails(
    scene_url: str,
    out_dir: str,
    prefix: str,
    count: int,
    width: int,
    height: int,
    chrome_path: str | None,
) -> list[str]:
    from playwright.sync_api import sync_playwright

    os.makedirs(out_dir, exist_ok=True)
    launch_kwargs: dict[str, object] = {
        "headless": True,
        "args": ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
    }
    if chrome_path:
        launch_kwargs["executable_path"] = chrome_path

    written: list[str] = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(**launch_kwargs)
        try:
            page = browser.new_page(viewport={"width": width, "height": height})
            if scene_url.startswith("file://"):
                page.route(
                    "**/*",
                    lambda route: route.abort()
                    if route.request.url.startswith(("http://", "https://"))
                    else route.continue_(),
                )
            page.goto(scene_url, wait_until="load")
            loaded_fonts = page.evaluate("() => window.loadAllFonts()")
            if isinstance(loaded_fonts, bool) or not isinstance(loaded_fonts, (int, float)) or loaded_fonts <= 0:
                raise RuntimeError("window.loadAllFonts() returned no loaded font faces")
            for idx in range(count):
                encoded = page.evaluate(f"window.renderThumbnail({idx})")
                raw = base64.b64decode(encoded)
                if not raw.startswith(PNG_MAGIC):
                    raise RuntimeError(f"Thumbnail index {idx} did not return valid PNG data")
                dest = os.path.join(out_dir, f"{prefix}-{idx + 1}.png")
                tmp_dest = f"{dest}.tmp"
                with open(tmp_dest, "wb") as handle:
                    handle.write(raw)
                os.replace(tmp_dest, dest)
                written.append(dest)
                print(f"Wrote {dest} ({len(raw)} bytes)", flush=True)
        finally:
            browser.close()
    gc.collect()
    return written


def main() -> int:
    args = parse_args()
    if args.width <= 0 or args.height <= 0 or args.count <= 0:
        print("Invalid positive integer argument.", file=sys.stderr)
        return 2
    if not args.scene.startswith(("file://", "http://", "https://")) and not os.path.isfile(args.scene):
        print(f"Scene file not found: {args.scene}", file=sys.stderr)
        return 2

    scene_url = resolve_scene_url(args.scene)
    chrome_path = resolve_chrome_path(args.chrome_path)
    render_thumbnails(
        scene_url=scene_url,
        out_dir=args.out_dir,
        prefix=args.prefix,
        count=args.count,
        width=args.width,
        height=args.height,
        chrome_path=chrome_path,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
