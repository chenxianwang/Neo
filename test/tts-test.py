"""Checks Neo's /tts endpoint really produces playable audio.

Run:  python3 ~/Desktop/Neo/test/tts-test.py
"""
import os
import sys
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

    have_say = shutil.which("say") is not None
    if not have_say:
        status, _, _ = get("/tts?text=apple")
        check("without `say`, /tts returns 404 so the page falls back", status == 404)
    else:
        t0 = time.time()
        status, ctype, audio = get("/tts?text=apple&r=150")
        first = time.time() - t0
        check("/tts responds", status == 200, f"HTTP {status}")
        check("it is a WAV", ctype == "audio/wav" and audio[:4] == b"RIFF",
              f"{ctype}, {len(audio)} bytes")
        dur = wav_duration(audio)
        check("the audio is real, not empty", bool(dur and dur > 0.15),
              f"{dur:.2f}s" if dur else "unreadable")

        t0 = time.time()
        status2, _, audio2 = get("/tts?text=apple&r=150")
        second = time.time() - t0
        check("the same word is cached", status2 == 200 and audio2 == audio,
              f"{first * 1000:.0f}ms first, {second * 1000:.0f}ms cached")

        _, _, slow = get("/tts?text=apple&r=90")
        check("a slower rate gives longer audio",
              bool(wav_duration(slow) and wav_duration(slow) > dur),
              f"{wav_duration(slow):.2f}s at r=90 vs {dur:.2f}s at r=150")

        _, _, sentence = get("/tts?text=" + urllib.request.quote("The cat is sleeping"))
        check("whole sentences work", bool(wav_duration(sentence) and wav_duration(sentence) > dur),
              f"{wav_duration(sentence):.2f}s")

        # Nothing is passed through a shell, so this must be treated as words.
        _, _, hostile = get("/tts?text=" + urllib.request.quote("apple; touch /tmp/neo_pwned"))
        check("shell characters are only ever spoken, never run",
              not os.path.exists("/tmp/neo_pwned") and hostile[:4] == b"RIFF")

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
