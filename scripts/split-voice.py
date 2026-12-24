"""Cuts one long recording of product titles into a clip per title.

    pip install faster-whisper numpy
    npm run -s voice:titles -- 1 > block.txt
    python scripts/split-voice.py block.mp3 block.txt out/

The pauses between titles are too short to cut on silence alone, so the
recording is transcribed with word timings, matched against the lines it was
made from, and cut at the quietest moment between the last word of one title
and the first of the next. Every clip is then transcribed on its own; a poor
match is flagged with "<<<" and wants listening to.

Clips are named by position (001.mp3 …). scripts/voice-titles-add.ts files them.
"""
import difflib, os, re, subprocess, sys, unicodedata

import numpy as np
from faster_whisper import WhisperModel

SR = 16000
TARGET_LUFS = -20.7  # where the assistant's other clips sit

source, lines_file, out = sys.argv[1:4]
os.makedirs(out, exist_ok=True)
lines = [l.strip() for l in open(lines_file, encoding="utf8") if l.strip() and not l.startswith("#")]


def norm(text):
    text = unicodedata.normalize("NFD", text.lower())
    return re.sub(r"[^a-z0-9]", "", text)


def pcm(path):
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
        capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32)


audio = pcm(source)
model = WhisperModel("small", device="cpu", compute_type="int8")
words = [w for s in model.transcribe(audio, language="en", word_timestamps=True,
                                     condition_on_previous_text=False)[0] for w in s.words]

# Match the two texts letter by letter, remembering when each heard letter fell.
heard, times = "", []
for w in words:
    n = norm(w.word)
    for k in range(len(n)):
        times.append(w.start + (w.end - w.start) * (k + 0.5) / len(n))
    heard += n
script = "".join(map(norm, lines))
at = {}
for a, b, size in difflib.SequenceMatcher(None, script, heard, autojunk=False).get_matching_blocks():
    for k in range(size):
        at[a + k] = times[b + k]
known = sorted(at)

hop = SR // 100
level = np.array([np.sqrt(np.mean(audio[i:i + hop * 3] ** 2)) for i in range(0, len(audio) - hop * 3, hop)])


def quietest(t0, t1):
    """The quietest moment of the longest hush between two times, and its level.

    The longest hush rather than the lowest level: the closure before a final
    "t" is as silent as the pause after it, but much shorter, and cutting there
    hands the "t" to the next clip.
    """
    a, b = max(0, int(t0 * 100)), min(len(level), int(t1 * 100) + 1)
    quiet = np.append(level[a:b] < 10 ** (-42 / 20), False)
    best, run = None, None
    for k, q in enumerate(quiet):
        if q and run is None:
            run = k
        elif not q and run is not None:
            if best is None or k - run > best[1] - best[0]:
                best = (run, k)
            run = None
    if best:
        a, b = a + best[0], a + best[1]
    k = a + int(np.argmin(level[a:b]))
    return k / 100 + 0.015, 20 * np.log10(level[k] + 1e-6)


cuts, pos = [(0.0, -99.0)], 0
for line in lines[:-1]:
    pos += len(norm(line))
    before = at[max(k for k in known if k < pos)]
    after = at[min(k for k in known if k >= pos)]
    # Word timings run early, so the pause may start after the next word "has".
    cuts.append(quietest(before, after + 0.25))
cuts.append((len(audio) / SR, -99.0))

report = subprocess.run(["ffmpeg", "-hide_banner", "-i", source, "-af", "ebur128", "-f", "null", "-"],
                        capture_output=True, text=True).stderr
gain = TARGET_LUFS - float(re.findall(r"I:\s+(-[\d.]+) LUFS", report)[-1])

bad = 0
for i, line in enumerate(lines):
    (a, db_a), (b, db_b) = cuts[i], cuts[i + 1]
    # Trim to the speech, leaving a breath either side.
    loud = np.where(level[int(a * 100):int(b * 100)] > 0.012)[0]
    start, end = max(a, a + loud[0] / 100 - 0.05), min(b, a + loud[-1] / 100 + 0.12)
    clip, dur = f"{out}/{i + 1:03}.mp3", end - start
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{start:.3f}", "-t", f"{dur:.3f}", "-i", source, "-af",
                    f"volume={gain:.2f}dB,afade=t=in:d=0.01,afade=t=out:st={dur - 0.03:.3f}:d=0.03,apad=pad_dur=0.1",
                    "-ac", "1", "-ar", "44100", "-b:a", "64k", clip], check=True)
    said = " ".join(s.text.strip() for s in model.transcribe(
        np.pad(pcm(clip), SR // 2), language="en", condition_on_previous_text=False)[0])
    score = difflib.SequenceMatcher(None, norm(line), norm(said), autojunk=False).ratio()
    poor = score < 0.85 or max(db_a, db_b) > -30
    bad += poor
    print(f"{i + 1:03} {start:7.2f}-{end:7.2f} {max(db_a, db_b):4.0f}dB {score:.2f} {line} | {said}"
          + (" <<<" if poor else ""), flush=True)
print(f"{len(lines)} clips, {bad} to check")
