#!/usr/bin/env python3
import argparse
import base64
import gc
import glob
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Render a deterministic HTML5 Canvas scene in RAM-safe batches and mux atomically to MP4."
    )
    parser.add_argument("--scene", required=True, help="Path or file:// URL to the HTML scene file.")
    parser.add_argument("--audio", required=True, help="Path to the approved AAC/M4A audio file.")
    parser.add_argument("--output", required=True, help="Destination MP4 file path.")
    parser.add_argument("--width", type=int, default=1920, help="Canvas viewport width in pixels.")
    parser.add_argument("--height", type=int, default=1080, help="Canvas viewport height in pixels.")
    parser.add_argument("--fps", type=int, default=30, help="Target frames per second.")
    parser.add_argument("--duration", type=float, default=33.0, help="Target duration in seconds.")
    parser.add_argument("--frames", type=int, default=None, help="Explicit total frame count (overrides duration * fps).")
    parser.add_argument("--batch-size", type=int, default=50, help="Frames rendered per Chromium instance.")
    parser.add_argument("--frames-dir", default=None, help="Temporary directory for rendered JPEG frames.")
    parser.add_argument("--chrome-path", default=None, help="Optional Chromium binary path.")
    parser.add_argument("--crf", type=int, default=17, help="x264 CRF quality factor.")
    parser.add_argument("--preset", default="medium", help="x264 encoding preset.")
    parser.add_argument("--attempts", type=int, default=4, help="Maximum retry attempts per batch.")
    parser.add_argument("--keep-frames", action="store_true", help="Keep temporary JPEG frames after muxing.")
    return parser.parse_args()


def resolve_scene_url(scene: str) -> str:
    if scene.startswith("file://") or scene.startswith("http://") or scene.startswith("https://"):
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


def frame_path(frames_dir: str, frame_index: int) -> str:
    return os.path.join(frames_dir, f"f_{frame_index:04d}.jpg")


def frame_ready(frames_dir: str, frame_index: int) -> bool:
    path = frame_path(frames_dir, frame_index)
    return os.path.exists(path) and os.path.getsize(path) > 0


def render_batches(
    scene_url: str,
    frames_dir: str,
    width: int,
    height: int,
    fps: int,
    total_frames: int,
    batch_size: int,
    chrome_path: str | None,
    attempts: int,
) -> None:
    from playwright.sync_api import sync_playwright

    os.makedirs(frames_dir, exist_ok=True)
    t0 = time.time()
    launch_kwargs: dict[str, object] = {
        "headless": True,
        "args": ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
    }
    if chrome_path:
        launch_kwargs["executable_path"] = chrome_path

    for start in range(0, total_frames, batch_size):
        end = min(start + batch_size, total_frames)
        for attempt in range(1, attempts + 1):
            missing = [fr for fr in range(start, end) if not frame_ready(frames_dir, fr)]
            if not missing:
                break
            try:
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
                        page.evaluate("() => drawScene(0)")
                        if start == 0 or attempt > 1:
                            print(
                                f"Batch {start}-{end}: loaded {loaded_fonts} font faces and ran drawScene(0)",
                                flush=True,
                            )
                        for frame in missing:
                            timestamp = frame / fps
                            encoded = page.evaluate(f"window.renderFrame({timestamp:.6f})")
                            dest = frame_path(frames_dir, frame)
                            tmp_frame = f"{dest}.tmp"
                            with open(tmp_frame, "wb") as handle:
                                handle.write(base64.b64decode(encoded))
                            os.replace(tmp_frame, dest)
                            if frame % batch_size == 0 or frame == missing[-1]:
                                elapsed = time.time() - t0
                                print(
                                    f"Rendered frame {frame + 1}/{total_frames} (t={timestamp:.2f}s) elapsed={elapsed:.1f}s",
                                    flush=True,
                                )
                    finally:
                        browser.close()
                gc.collect()
                break
            except Exception as exc:
                gc.collect()
                print(f"Batch {start}-{end} attempt {attempt}/{attempts} failed: {exc}", flush=True)
                if attempt == attempts:
                    raise
                time.sleep(1.5)


def mux_mp4(
    frames_dir: str,
    audio_path: str,
    output_path: str,
    fps: int,
    duration: float,
    crf: int,
    preset: str,
    keep_frames: bool,
) -> None:
    out = Path(output_path).resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    tmp_out = out.parent / f".{out.stem}.tmp{out.suffix}"
    cmd = [
        "ffmpeg",
        "-y",
        "-v",
        "warning",
        "-framerate",
        str(fps),
        "-i",
        os.path.join(frames_dir, "f_%04d.jpg"),
        "-i",
        audio_path,
        "-map",
        "0:v:0",
        "-map",
        "1:a:0",
        "-c:v",
        "libx264",
        "-preset",
        preset,
        "-crf",
        str(crf),
        "-pix_fmt",
        "yuv420p",
        "-r",
        str(fps),
        "-c:a",
        "copy",
        "-t",
        f"{duration:.3f}",
        "-movflags",
        "+faststart",
        str(tmp_out),
    ]
    try:
        subprocess.run(cmd, check=True)
        os.replace(tmp_out, out)
    except Exception:
        if tmp_out.exists():
            tmp_out.unlink()
        raise
    if not keep_frames:
        shutil.rmtree(frames_dir, ignore_errors=True)
    print(f"Wrote {out}", flush=True)


def main() -> int:
    args = parse_args()
    if args.width <= 0 or args.height <= 0 or args.fps <= 0 or args.batch_size <= 0 or args.attempts <= 0:
        print("Invalid positive integer argument.", file=sys.stderr)
        return 2
    if not os.path.isfile(args.audio):
        print(f"Audio file not found: {args.audio}", file=sys.stderr)
        return 2
    if not args.scene.startswith(("file://", "http://", "https://")) and not os.path.isfile(args.scene):
        print(f"Scene file not found: {args.scene}", file=sys.stderr)
        return 2

    total_frames = args.frames if args.frames is not None else int(round(args.duration * args.fps))
    if total_frames <= 0:
        print("Total frames must be positive.", file=sys.stderr)
        return 2

    out_path = Path(args.output).resolve()
    frames_dir = args.frames_dir or f"/tmp/explainer-frames-{out_path.stem}"
    scene_url = resolve_scene_url(args.scene)
    chrome_path = resolve_chrome_path(args.chrome_path)

    render_batches(
        scene_url=scene_url,
        frames_dir=frames_dir,
        width=args.width,
        height=args.height,
        fps=args.fps,
        total_frames=total_frames,
        batch_size=args.batch_size,
        chrome_path=chrome_path,
        attempts=args.attempts,
    )
    mux_duration = (total_frames / args.fps) if args.frames is not None else args.duration
    mux_mp4(
        frames_dir=frames_dir,
        audio_path=args.audio,
        output_path=str(out_path),
        fps=args.fps,
        duration=mux_duration,
        crf=args.crf,
        preset=args.preset,
        keep_frames=args.keep_frames,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
