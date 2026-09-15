"""Checks Neo's /tts endpoint really produces playable audio.

/tts has three tiers -- an Azure neural voice, macOS `say`, then a 404 that
sends the page back to Web Speech -- and which one answers depends on the
machine. So the checks below are written against the *contract* rather than
against one tier: something playable comes back, the same request twice gives
the same bytes, a slower rate gives longer audio, and a hostile string is only
ever spoken. Whichever tier served them, all of those must hold.

Where the neural voice is configured, a few extra checks run: the audio is
MP3, it is cached under the project rather than /tmp, and the character tally
counts a first synthesis but not a replay.

Run:  python3 ~/Desktop/Neo/test/tts-test.py
"""
import os
import sys
import json
import time
import shutil
import struct
import socket
import subprocess
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
NEO = os.path.dirname(HERE)
PORT = 5199
BASE = f"http://127.0.0.1:{PORT}"

sys.path.insert(0, NEO)
import serve                                          # noqa: E402

results = []


def check(name, ok, detail=""):
    results.append(ok)
    print(("  PASS  " if ok else "  FAIL  ") + name + ("   -> " + detail if detail else ""))


def get(path):
    try:
        with urllib.request.urlopen(BASE + path, timeout=30) as r:
            return r.status, r.headers.get("Content-Type", ""), r.read()
    except urllib.error.HTTPError as e:
        return e.code, "", b""


#: Layer III bitrates, by MPEG version. Azure sends 24 kHz, which is MPEG-2 --
#: a different table and a different frame length from the MPEG-1 most examples
#: show, and reading it as MPEG-1 gives a plausible, wrong number rather than
#: an error.
MP3_BITS = {
    3: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0],
    2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0],
}
MP3_RATES = {3: [44100, 48000, 32000],      # MPEG-1
             2: [22050, 24000, 16000],      # MPEG-2
             0: [11025, 12000, 8000]}       # MPEG-2.5


def mp3_duration(data):
    """Seconds of audio in a CBR MP3: the frames counted, times how long a
    frame lasts. Returns None rather than a guess for anything unexpected."""
    i, frames, rate, samples = 0, 0, None, None
    if data[:3] == b"ID3":                             # skip the tag, if any
        i = 10 + int.from_bytes(bytes(b & 0x7F for b in data[6:10]), "big")
    while i + 4 <= len(data):
        if data[i] != 0xFF or (data[i + 1] & 0xE0) != 0xE0:
            i += 1
            continue
        ver = data[i + 1] >> 3 & 3                     # 3=MPEG-1, 2=MPEG-2, 0=2.5
        if ver == 1 or (data[i + 1] >> 1 & 3) != 1:    # reserved, or not Layer III
            return None
        idx = data[i + 2] >> 2 & 3
        if idx == 3:
            return None
        kbps = MP3_BITS[3 if ver == 3 else 2][data[i + 2] >> 4]
        rate = MP3_RATES[ver][idx]
        if not kbps or not rate:
            return None
        # Layer III carries 1152 samples per frame under MPEG-1 and 576 under
        # MPEG-2, which is why the frame-length constant halves with it.
        samples = 1152 if ver == 3 else 576
        size = (samples // 8) * kbps * 1000 // rate + (data[i + 2] >> 1 & 1)
        if size <= 0:
            return None
        frames += 1
        i += size
    return frames * samples / float(rate) if frames and rate else None


def duration(ctype, data):
    """Seconds of audio, whichever tier produced it."""
    if "mpeg" in ctype:
        return mp3_duration(data)
    return wav_duration(data)


def secs(v):
    """A duration for a detail line. Unreadable audio is a failure to report,
    not an exception to die of -- the check has already recorded it."""
    return ("%.2fs" % v) if isinstance(v, float) else "unreadable"


def wav_duration(data):
    """Seconds of audio in a PCM WAV, straight from its own header."""
    if data[:4] != b"RIFF" or data[8:12] != b"WAVE":
        return None
    pos, rate, bits, ch = 12, None, None, None
    while pos + 8 <= len(data):
        cid = data[pos:pos + 4]
        size = struct.unpack("<I", data[pos + 4:pos + 8])[0]
        body = data[pos + 8:pos + 8 + size]
        if cid == b"fmt " and len(body) >= 16:
            ch, rate = struct.unpack("<HI", body[2:8])
            bits = struct.unpack("<H", body[14:16])[0]
        elif cid == b"data" and rate:
            return len(body) / float(rate * ch * (bits // 8))
        pos += 8 + size + (size & 1)
    return None


proc = subprocess.Popen([sys.executable, os.path.join(NEO, "serve.py"),
                         "--port", str(PORT)],
                        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(60):                       # wait for the port
        try:
            socket.create_connection(("127.0.0.1", PORT), timeout=0.3).close()
            break
        except OSError:
            time.sleep(0.1)

    status, _, body = get("/")
    check("serves the app", status == 200 and b"Neo" in body)

    # Which tier is actually going to answer. `neo` is a word Azure has almost
    # certainly never been asked for on this machine, so the timing below is a
    # cold synthesis rather than a cache read.
    voice = serve.tts_voice()
    neural = bool(voice and serve.english_coach() and serve.azure_creds()[0])
    have_say = shutil.which("say") is not None
    print("  ....  tier: %s" % ("Azure neural voice · " + voice if neural
                                else "macOS `say`" if have_say else "neither"))

    if not neural and not have_say:
        status, _, _ = get("/tts?text=apple")
        check("with no voice at all, /tts returns 404 so the page falls back",
              status == 404)
    else:
        t0 = time.time()
        status, ctype, audio = get("/tts?text=apple&r=150")
        first = time.time() - t0
        check("/tts responds", status == 200, f"HTTP {status}")
        check("it is playable audio",
              ctype in ("audio/wav", "audio/mpeg") and len(audio) > 500,
              f"{ctype}, {len(audio)} bytes")
        dur = duration(ctype, audio)
        check("the audio is real, not empty", bool(dur and dur > 0.15), secs(dur))

        t0 = time.time()
        status2, _, audio2 = get("/tts?text=apple&r=150")
        second = time.time() - t0
        check("the same word is cached", status2 == 200 and audio2 == audio,
              f"{first * 1000:.0f}ms first, {second * 1000:.0f}ms cached")

        _, sct, slow = get("/tts?text=apple&r=90")
        check("a slower rate gives longer audio",
              bool(duration(sct, slow) and dur and duration(sct, slow) > dur),
              f"{secs(duration(sct, slow))} at r=90 vs {secs(dur)} at r=150")

        _, nct, sentence = get("/tts?text=" + urllib.request.quote("The cat is sleeping"))
        check("whole sentences work",
              bool(duration(nct, sentence) and dur and duration(nct, sentence) > dur),
              secs(duration(nct, sentence)))

        # Nothing is passed through a shell, so this must be treated as words.
        _, hct, hostile = get("/tts?text=" + urllib.request.quote("apple; touch /tmp/neo_pwned"))
        check("shell characters are only ever spoken, never run",
              not os.path.exists("/tmp/neo_pwned") and len(hostile) > 500
              and hct in ("audio/wav", "audio/mpeg"))

    # ---- the neural tier, where it is configured -------------------------
    if neural:
        _, ctype, _ = get("/tts?text=" + urllib.request.quote("a quiet blue kite")
                          + "&r=149")
        check("the neural voice answers as MP3", ctype == "audio/mpeg", ctype)

        cache = os.path.join(NEO, "voice", "TTSCache")
        mp3s = [f for f in os.listdir(cache) if f.endswith(".mp3")] \
            if os.path.isdir(cache) else []
        check("its audio is kept under the project, not /tmp",
              bool(mp3s), f"{len(mp3s)} file(s) in voice/TTSCache")

        # A word Azure was just asked for costs characters; asking again does
        # not. The tally has to tell those apart or it climbs all afternoon
        # while nothing leaves the machine.
        before = json.loads(urllib.request.urlopen(BASE + "/practice/usage",
                                                   timeout=20).read())["tts"]
        get("/tts?text=" + urllib.request.quote("a quiet blue kite") + "&r=149")
        after = json.loads(urllib.request.urlopen(BASE + "/practice/usage",
                                                  timeout=20).read())["tts"]
        check("a replay off the cache is not counted as spending",
              after["chars"] == before["chars"],
              f"{before['chars']} -> {after['chars']} characters")
        check("the voice is named in the usage report",
              bool(after.get("label")) and after.get("voice") == voice,
              str(after.get("label")))

        if have_say:
            _, ctype, wav = get("/tts?v=say&text=apple&r=150")
            check("v=say forces the system voice past the configured one",
                  ctype == "audio/wav" and wav[:4] == b"RIFF", ctype)

        _, ctype, _ = get("/tts?v=" + urllib.request.quote("en-GB-SoniaNeural")
                          + "&text=cup&r=150")
        check("a voice can be auditioned from the address bar",
              ctype == "audio/mpeg", ctype)

    status, _, _ = get("/tts?text=")
    check("empty text returns 404", status == 404, f"HTTP {status}")
finally:
    proc.terminate()
    try:
        proc.wait(timeout=5)
    except subprocess.TimeoutExpired:
        proc.kill()
    for junk in ("/tmp/neo_pwned",):
        if os.path.exists(junk):
            os.remove(junk)

print()
bad = results.count(False)
print(f"{bad} FAILING" if bad else f"all {len(results)} checks passed")
sys.exit(1 if bad else 0)
