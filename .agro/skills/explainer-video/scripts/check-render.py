#!/usr/bin/env python3
import argparse
import json
import os
import re
import struct
import subprocess
import sys


PNG_MAGIC = b"\x89PNG\r\n\x1a\n"


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Verify rendered explainer MP4 streams, frame-to-frame stability, and audio headroom."
    )
    parser.add_argument("video", help="Path to the MP4 file to verify.")
    parser.add_argument("--width", type=int, default=None, help="Expected video width in pixels.")
    parser.add_argument("--height", type=int, default=None, help="Expected video height in pixels.")
    parser.add_argument("--fps", type=float, default=30.0, help="Expected video frame rate.")
    parser.add_argument("--min-duration", type=float, default=1.0, help="Minimum container duration in seconds.")
    parser.add_argument("--max-duration", type=float, default=600.0, help="Maximum container duration in seconds.")
    parser.add_argument("--max-sync-drift", type=float, default=0.15, help="Maximum video/audio duration drift in seconds.")
    parser.add_argument("--max-frame-diff", type=float, default=8.0, help="Maximum allowed mean grayscale pixel diff between adjacent frames (0-255).")
    parser.add_argument("--max-peak-db", type=float, default=-0.5, help="Maximum allowed peak volume in dB.")
    parser.add_argument("--min-mean-db", type=float, default=-35.0, help="Minimum allowed mean volume in dB.")
    parser.add_argument("--max-mean-db", type=float, default=-10.0, help="Maximum allowed mean volume in dB.")
    parser.add_argument("--sample-width", type=int, default=None, help="Downscaled grayscale width for pixel-diff scan (default: 160 landscape, 90 portrait).")
    parser.add_argument("--sample-height", type=int, default=None, help="Downscaled grayscale height for pixel-diff scan (default: 90 landscape, 160 portrait).")
    parser.add_argument("--thumbnail", action="append", default=[], help="Repeatable PNG thumbnail path to verify for format, size, and dimensions.")
    parser.add_argument("--thumb-width", type=int, default=None, help="Expected thumbnail width in pixels (default: 1280 landscape, 1080 portrait).")
    parser.add_argument("--thumb-height", type=int, default=None, help="Expected thumbnail height in pixels (default: 720 landscape, 1920 portrait).")
    parser.add_argument("--min-thumb-bytes", type=int, default=1024, help="Minimum byte size for each PNG thumbnail.")
    parser.add_argument("--json", action="store_true", help="Print JSON summary.")
    return parser.parse_args()


def parse_rate(rate_str: str) -> float:
    if "/" in rate_str:
        num, den = rate_str.split("/", 1)
        den_val = float(den)
        return float(num) / den_val if den_val != 0 else 0.0
    return float(rate_str)


def probe_video(video_path: str) -> dict:
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-show_format",
        "-show_streams",
        "-of",
        "json",
        video_path,
    ]
    result = subprocess.run(cmd, capture_output=True, text=True, check=True)
    return json.loads(result.stdout)


def measure_frame_diffs(video_path: str, width: int, height: int, threshold: float) -> dict:
    frame_size = width * height
    cmd = [
        "ffmpeg",
        "-v",
        "error",
        "-i",
        video_path,
        "-vf",
        f"scale={width}:{height},format=gray",
        "-f",
        "rawvideo",
        "pipe:1",
    ]
    proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    assert proc.stdout is not None
    prev: bytes | None = None
    frame_count = 0
    diff_sum = 0.0
    max_diff = 0.0
    max_frame = 0
    spikes: list[dict[str, float | int]] = []

    while True:
        buf = proc.stdout.read(frame_size)
        if len(buf) < frame_size:
            break
        if prev is not None:
            diff = sum(abs(a - b) for a, b in zip(buf, prev)) / frame_size
            diff_sum += diff
            if diff > max_diff:
                max_diff = diff
                max_frame = frame_count
            if diff > threshold:
                spikes.append({"frame": frame_count, "diff": round(diff, 3)})
        prev = buf
        frame_count += 1

    stderr_text = proc.stderr.read().decode("utf-8", errors="replace") if proc.stderr else ""
    exit_code = proc.wait()
    if exit_code != 0:
        raise RuntimeError(f"ffmpeg frame scan failed: {stderr_text.strip()}")

    pair_count = max(1, frame_count - 1)
    return {
        "frames": frame_count,
        "avg_diff": round(diff_sum / pair_count, 3),
        "max_diff": round(max_diff, 3),
        "max_frame": max_frame,
        "spike_count": len(spikes),
        "spikes": spikes[:10],
    }


def measure_volume(video_path: str) -> dict:
    cmd = [
        "ffmpeg",
        "-v",
        "info",
        "-i",
        video_path,
        "-af",
        "volumedetect",
        "-f",
        "null",
        "-",
    ]
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        raise RuntimeError(f"ffmpeg volumedetect failed: {result.stderr.strip()}")
    mean_match = re.search(r"mean_volume:\s*(-?\d+(?:\.\d+)?)\s*dB", result.stderr)
    max_match = re.search(r"max_volume:\s*(-?\d+(?:\.\d+)?)\s*dB", result.stderr)
    if not mean_match or not max_match:
        raise RuntimeError("volumedetect output missing mean_volume or max_volume")
    return {
        "mean_volume_db": float(mean_match.group(1)),
        "max_volume_db": float(max_match.group(1)),
    }


def check_thumbnail(
    path: str,
    expected_width: int | None,
    expected_height: int | None,
    min_bytes: int,
) -> tuple[dict[str, object], list[str]]:
    errors: list[str] = []
    if not os.path.isfile(path):
        errors.append(f"thumbnail not found: {path}")
        return {"path": path, "exists": False}, errors
    size = os.path.getsize(path)
    if size < min_bytes:
        errors.append(f"thumbnail {os.path.basename(path)} size {size} bytes below minimum {min_bytes}")
    with open(path, "rb") as handle:
        header = handle.read(24)
    if len(header) < 24 or header[:8] != PNG_MAGIC or header[12:16] != b"IHDR":
        errors.append(f"thumbnail {os.path.basename(path)} is not a valid PNG file")
        return {"path": path, "bytes": size, "valid_png": False}, errors
    width, height = struct.unpack(">II", header[16:24])
    if expected_width is not None and width != expected_width:
        errors.append(f"thumbnail {os.path.basename(path)} width is {width}, expected {expected_width}")
    if expected_height is not None and height != expected_height:
        errors.append(f"thumbnail {os.path.basename(path)} height is {height}, expected {expected_height}")
    return {"path": path, "bytes": size, "width": width, "height": height, "valid_png": True}, errors


def main() -> int:
    args = parse_args()
    if not os.path.isfile(args.video):
        print(f"Video file not found: {args.video}", file=sys.stderr)
        return 2

    if args.sample_width is not None and args.sample_width <= 0:
        print(f"Invalid --sample-width: {args.sample_width} (must be > 0)", file=sys.stderr)
        return 2
    if args.sample_height is not None and args.sample_height <= 0:
        print(f"Invalid --sample-height: {args.sample_height} (must be > 0)", file=sys.stderr)
        return 2
    if args.thumb_width is not None and args.thumb_width <= 0:
        print(f"Invalid --thumb-width: {args.thumb_width} (must be > 0)", file=sys.stderr)
        return 2
    if args.thumb_height is not None and args.thumb_height <= 0:
        print(f"Invalid --thumb-height: {args.thumb_height} (must be > 0)", file=sys.stderr)
        return 2
    if args.min_thumb_bytes <= 0:
        print(f"Invalid --min-thumb-bytes: {args.min_thumb_bytes} (must be > 0)", file=sys.stderr)
        return 2

    failures: list[str] = []
    probe: dict = {}
    probe_ok = True
    try:
        probe = probe_video(args.video)
    except (subprocess.CalledProcessError, json.JSONDecodeError) as exc:
        detail = exc.stderr.strip() if isinstance(exc, subprocess.CalledProcessError) and exc.stderr else str(exc)
        failures.append(f"ffprobe failed: {detail}")
        probe_ok = False

    streams = probe.get("streams", [])
    fmt = probe.get("format", {})

    video_stream = next((s for s in streams if s.get("codec_type") == "video"), None)
    audio_stream = next((s for s in streams if s.get("codec_type") == "audio"), None)

    if probe_ok:
        if not video_stream:
            failures.append("missing video stream")
        if not audio_stream:
            failures.append("missing audio stream")

    duration = float(fmt.get("duration", 0.0))
    if probe_ok and (duration < args.min_duration or duration > args.max_duration):
        failures.append(f"container duration {duration:.3f}s outside [{args.min_duration}, {args.max_duration}]")

    video_info: dict[str, object] = {}
    if video_stream:
        codec = video_stream.get("codec_name")
        pix_fmt = video_stream.get("pix_fmt")
        width = int(video_stream.get("width", 0))
        height = int(video_stream.get("height", 0))
        avg_fps = parse_rate(video_stream.get("avg_frame_rate", "0/1"))
        v_dur = float(video_stream.get("duration", duration))
        video_info = {
            "codec": codec,
            "pix_fmt": pix_fmt,
            "width": width,
            "height": height,
            "fps": round(avg_fps, 3),
            "duration": round(v_dur, 3),
        }
        if codec != "h264":
            failures.append(f"video codec is {codec}, expected h264")
        if pix_fmt != "yuv420p":
            failures.append(f"video pix_fmt is {pix_fmt}, expected yuv420p")
        if args.width is not None and width != args.width:
            failures.append(f"video width is {width}, expected {args.width}")
        if args.height is not None and height != args.height:
            failures.append(f"video height is {height}, expected {args.height}")
        if abs(avg_fps - args.fps) > 0.05:
            failures.append(f"video fps is {avg_fps:.3f}, expected {args.fps:.3f}")

    audio_info: dict[str, object] = {}
    if audio_stream:
        a_codec = audio_stream.get("codec_name")
        sample_rate = int(audio_stream.get("sample_rate", 0))
        channels = int(audio_stream.get("channels", 0))
        a_dur = float(audio_stream.get("duration", duration))
        audio_info = {
            "codec": a_codec,
            "sample_rate": sample_rate,
            "channels": channels,
            "duration": round(a_dur, 3),
        }
        if a_codec != "aac":
            failures.append(f"audio codec is {a_codec}, expected aac")
        if sample_rate != 48000:
            failures.append(f"audio sample_rate is {sample_rate}, expected 48000")
        if channels != 2:
            failures.append(f"audio channels is {channels}, expected 2")

    if video_stream and audio_stream:
        drift = abs(float(video_stream.get("duration", duration)) - float(audio_stream.get("duration", duration)))
        if drift > args.max_sync_drift:
            failures.append(f"video/audio duration drift {drift:.3f}s exceeds {args.max_sync_drift:.3f}s")

    diff_stats: dict[str, object] = {
        "frames": 0,
        "avg_diff": None,
        "max_diff": None,
        "max_frame": 0,
        "spike_count": 0,
        "spikes": [],
    }
    if video_stream:
        is_portrait = int(video_info.get("height", 0)) > int(video_info.get("width", 0))
        sample_width = args.sample_width if args.sample_width is not None else (90 if is_portrait else 160)
        sample_height = args.sample_height if args.sample_height is not None else (160 if is_portrait else 90)
        try:
            diff_stats = measure_frame_diffs(args.video, sample_width, sample_height, args.max_frame_diff)
            if diff_stats["frames"] < 2:
                failures.append(f"decoded frame count too low: {diff_stats['frames']}")
            if diff_stats["spike_count"] > 0:
                failures.append(
                    f"detected {diff_stats['spike_count']} frame-diff spikes above {args.max_frame_diff} (max={diff_stats['max_diff']} at frame {diff_stats['max_frame']})"
                )
        except RuntimeError as exc:
            failures.append(str(exc))

    vol_stats: dict[str, object] = {
        "mean_volume_db": None,
        "max_volume_db": None,
    }
    if audio_stream:
        try:
            vol_stats = measure_volume(args.video)
            if vol_stats["max_volume_db"] > args.max_peak_db:
                failures.append(f"max_volume {vol_stats['max_volume_db']} dB exceeds headroom cap {args.max_peak_db} dB")
            if vol_stats["mean_volume_db"] < args.min_mean_db or vol_stats["mean_volume_db"] > args.max_mean_db:
                failures.append(
                    f"mean_volume {vol_stats['mean_volume_db']} dB outside [{args.min_mean_db}, {args.max_mean_db}] dB"
                )
        except RuntimeError as exc:
            failures.append(str(exc))

    thumb_reports: list[dict[str, object]] = []
    if args.thumbnail:
        is_portrait_video = bool(video_stream) and int(video_info.get("height", 0)) > int(video_info.get("width", 0))
        exp_tw = args.thumb_width if args.thumb_width is not None else (1080 if is_portrait_video else 1280)
        exp_th = args.thumb_height if args.thumb_height is not None else (1920 if is_portrait_video else 720)
        for thumb_path in args.thumbnail:
            t_info, t_errs = check_thumbnail(thumb_path, exp_tw, exp_th, args.min_thumb_bytes)
            thumb_reports.append(t_info)
            failures.extend(t_errs)

    report = {
        "video": args.video,
        "status": "PASS" if not failures else "FAIL",
        "duration": round(duration, 3),
        "video_stream": video_info,
        "audio_stream": audio_info,
        "frame_diff": diff_stats,
        "volume": vol_stats,
        "thumbnails": thumb_reports,
        "failures": failures,
    }

    if args.json:
        print(json.dumps(report, indent=2))
    else:
        thumb_suffix = f" | thumbs={len(thumb_reports)}" if thumb_reports else ""
        print(
            f"[{report['status']}] {os.path.basename(args.video)} | "
            f"{video_info.get('width')}x{video_info.get('height')}@{video_info.get('fps')}fps {video_info.get('codec')}/{video_info.get('pix_fmt')} | "
            f"{audio_info.get('codec')} {audio_info.get('sample_rate')}Hz {audio_info.get('channels')}ch | "
            f"dur={report['duration']}s | "
            f"frames={diff_stats['frames']} avg_diff={diff_stats['avg_diff']} max_diff={diff_stats['max_diff']} spikes={diff_stats['spike_count']} | "
            f"mean={vol_stats['mean_volume_db']}dB peak={vol_stats['max_volume_db']}dB{thumb_suffix}"
        )
        for item in failures:
            print(f"  FAIL: {item}", file=sys.stderr)

    return 0 if not failures else 1


if __name__ == "__main__":
    raise SystemExit(main())
