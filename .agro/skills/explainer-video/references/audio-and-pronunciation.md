# Audio, Pacing, and Pronunciation Reference

## Contents

1. [Friend-style script pacing](#friend-style-script-pacing)
2. [Mandatory phonetic pronunciation gate](#mandatory-phonetic-pronunciation-gate)
3. [Neural TTS synthesis and timing export](#neural-tts-synthesis-and-timing-export)
4. [Silent-gap tail splicing and mastering](#silent-gap-tail-splicing-and-mastering)
5. [Exact audio stream reuse across formats](#exact-audio-stream-reuse-across-formats)

## Friend-style script pacing

Write narration as clear, conversational sentences that explain one idea at a
time. Avoid dense marketing slogans and nested clauses.

- Target `2.6` to `2.9` spoken words per second at `rate="+14%"` with
  `en-US-AndrewMultilingualNeural`.
- For a `33.0 s` video with a `0.20 s` leading pad and `0.8 s` to `1.5 s`
  closing breath, keep the spoken script between `75` and `92` words.
- Leave short natural pauses between acts by ending each act with a period or
  question mark.
- Keep each spoken beat aligned to one on-screen headline and one or two caption
  pills.

## Mandatory phonetic pronunciation gate

Neural voices mispronounce brand names, acronyms, and domains. Test every tricky
term in isolation before synthesizing the full narration.

1. List every product name, brand name, acronym, and domain in the script (for
   example, `Mifune`, `mifune.app`, `SSH`, `TLS`, `MVP`).
2. Generate a short candidate clip containing two or three phonetic respellings
   (for example, `Meh-foon`, `Mee-foon`, `Muh-foon`) separated by commas.
3. Inspect the candidate clip with `read_file` audio playback to hear the exact
   output. Do not judge pronunciation from text alone.
4. Select the phonetic spelling that sounds clearest in the target voice. Keep
   the phonetic spelling in the TTS input string and keep the real spelling in
   the on-screen `CAPTIONS` array (for example, TTS speaks `Meh-foon` and
   `meh-foon dot app` while captions display `Mifune` and `mifune.app`).
5. Whenever you change the voice, speech rate, or product terminology, re-run
   the listening check.

## Neural TTS synthesis and timing export

Synthesize the full narration with `edge-tts` and save both the audio file and
every `WordBoundary` and `SentenceBoundary` event to JSON:

```python
import asyncio
import json
import edge_tts

async def synthesize(text: str, mp3_path: str, json_path: str) -> None:
    events = []
    for attempt in range(1, 5):
        try:
            communicate = edge_tts.Communicate(
                text, "en-US-AndrewMultilingualNeural", rate="+14%"
            )
            events = []
            with open(mp3_path, "wb") as audio_out:
                async for chunk in communicate.stream():
                    if chunk["type"] == "audio":
                        audio_out.write(chunk["data"])
                    elif chunk["type"] in ("WordBoundary", "SentenceBoundary"):
                        events.append({
                            "type": chunk["type"],
                            "text": chunk["text"],
                            "offset_s": round(chunk["offset"] / 1e7, 4),
                            "duration_s": round(chunk["duration"] / 1e7, 4),
                        })
            break
        except Exception:
            if attempt == 4:
                raise
            await asyncio.sleep(2)
    with open(json_path, "w") as meta_out:
        json.dump(events, meta_out, indent=2)

asyncio.run(synthesize(TEXT, RAW_MP3, TIMING_JSON))
```

- Retry transient network errors up to 4 times with a `2 s` delay.
- Convert each event offset and duration from 100-nanosecond ticks (`offset / 1e7`)
  to seconds rounded to 4 decimals.
- Use the exported timing JSON to anchor act transitions, headline windows, and
  caption `s`/`e` timestamps to exact spoken words.

## Silent-gap tail splicing and mastering

For the initial full-track master, apply a `200 ms` leading pad, pad the tail
to `${TARGET_DUR}`, apply the `-1 dB` peak limiter, resample to `48000 Hz`
stereo, and encode AAC at `192k`:

```bash
ffmpeg -y -i "${RAW_MP3}" \
  -af "adelay=200|200,apad=whole_dur=${TARGET_DUR},alimiter=limit=0.891:attack=5:release=50,aformat=sample_rates=48000:channel_layouts=stereo" \
  -c:a aac -b:a 192k -t "${TARGET_DUR}" "${APPROVED_M4A}"
```

When one sentence or closing phrase needs a pronunciation fix or pacing
adjustment after you approve the main narration, splice only the replacement
segment at a verified silent gap instead of re-rolling the entire track.

1. Inspect the timing JSON and waveform silence around the splice point with
   `ffmpeg -af silencedetect=noise=-35dB:d=0.08`.
2. Cut the approved prefix at the midpoint of the silent gap.
3. Apply `20 ms` fade-out on the prefix tail and `20 ms` fade-in on the
   replacement segment so zero click or pop occurs at the join.
4. Normalize and protect headroom with a `-1 dB` peak limiter, resample to
   `48000 Hz` stereo, and pad to the exact target duration (`33.00 s` baseline):

```bash
FADE_OUT_S=$(awk "BEGIN {printf \"%.3f\", ${CUT_S} - 0.020}")
ffmpeg -y -i "${PREFIX_M4A}" -i "${TAIL_MP3}" \
  -filter_complex "\
[0:a]atrim=0:${CUT_S},asetpts=PTS-STARTPTS,afade=t=out:st=${FADE_OUT_S}:d=0.020[a0];\
[1:a]asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.020[a1];\
[a0][a1]concat=n=2:v=0:a=1,apad=whole_dur=${TARGET_DUR},\
alimiter=limit=0.891:attack=5:release=50,\
aformat=sample_rates=48000:channel_layouts=stereo[out]" \
  -map "[out]" -c:a aac -b:a 192k -t "${TARGET_DUR}" "${APPROVED_M4A}"
```

5. Check the mastered file with `read_file` audio playback and `ffmpeg -af
   volumedetect`. Confirm `max_volume` stays at or below `-0.5 dB` (baseline
   achieves `-6.9 dB` peak and `-24.6 dB` mean) with zero audible seam.

## Exact audio stream reuse across formats

Never run `edge-tts` a second time for the 9:16 Reels/Shorts render. A fresh TTS
synthesis shifts word timings by `50 ms` to `300 ms` and breaks caption sync.

1. After the 16:9 master passes verification, extract its exact AAC stream:

```bash
ffmpeg -y -i "${MASTER_16X9}" -vn -c:a copy "${APPROVED_M4A}"
```

2. Pass `${APPROVED_M4A}` to `scripts/render-canvas.py --audio` for the 9:16
   render. Because `render-canvas.py` muxes with `-c:a copy`, both MP4 files
   share byte-identical audio packets, identical `volumedetect` values, and
   frame-accurate caption alignment.
