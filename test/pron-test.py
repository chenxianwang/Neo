#!/usr/bin/env python3
"""Checks for pronunciation scoring.

Azure is not called by default -- it costs quota and needs the internet -- so
`azure_pronunciation` is stubbed and everything around it is exercised: the
audio guard, the stars, the two very different ways a score can be missing.

    python3 test/pron-test.py
    python3 test/pron-test.py --live      # makes one real Azure call

--live synthesises the word with `say`, converts it to webm with ffmpeg, and
scores it. A clearly spoken word should come back near 100; the same audio
labelled as a different word should not be scored at all.
"""

import os
import sys
import json
import base64
import shutil
import subprocess
import tempfile
import threading
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import serve                                            # noqa: E402

PORT = 5198
BASE = "http://127.0.0.1:%d" % PORT
fails, ran = [], [0]


def check(name, cond, detail=""):
    ran[0] += 1
    print(("  PASS  " if cond else "  FAIL  ") + name + (("   -> " + str(detail)) if detail else ""))
    if not cond:
        fails.append(name)


def post(path, obj):
    req = urllib.request.Request(
        BASE + path, data=json.dumps(obj).encode(), method="POST",
        headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return r.status, json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode() or "{}")


def get(path):
    with urllib.request.urlopen(BASE + path, timeout=30) as r:
        return json.loads(r.read().decode())


def audio_url(raw, kind="audio/webm"):
    return "data:%s;base64,%s" % (kind, base64.b64encode(raw).decode())


PLAUSIBLE = b"\x1aE\xdf\xa3" + b"neo" * 700          # webm magic + enough bytes


print("\n=== reading a recording ===")
check("a plausible recording is accepted",
      serve.decode_audio(audio_url(PLAUSIBLE)) == PLAUSIBLE)
for bad, why in [
    (None, "nothing at all"),
    ("no comma here", "a string with no comma"),
    ("data:image/jpeg;base64,//4=", "an image pretending to be audio"),
    (audio_url(b"tiny"), "a recording that is far too short"),
    (audio_url(b"x" * (serve.MAX_AUDIO + 10)), "a recording that is far too long"),
]:
    try:
        serve.decode_audio(bad)
        check("rejects " + why, False, "it was accepted")
    except ValueError:
        check("rejects " + why, True)

try:
    serve.decode_audio(audio_url(b"x" * 900))
except ValueError as e:
    check("the too-short message tells a child what to do",
          "microphone" in str(e) and "out loud" in str(e), str(e))


print("\n=== stars and praise ===")
check("90+ is five stars", serve.stars_for(97) == 5)
check("the pass mark is four stars", serve.stars_for(80) == 4)
check("a poor attempt still earns one", serve.stars_for(3) == 1)
check("stars never leave 1..5",
      all(1 <= serve.stars_for(s) <= 5 for s in range(0, 101)))
check("stars never go down as the score goes up",
      all(serve.stars_for(s) <= serve.stars_for(s + 1) for s in range(0, 100)))
check("praise is always encouraging",
      all(not any(w in serve.praise_for(s).lower() for w in ("wrong", "bad", "fail"))
          for s in (0, 30, 60, 80, 95)))
check("a low score still says what to do next",
      "again" in serve.praise_for(20).lower(), serve.praise_for(20))


print("\n=== scoring a word, with Azure stubbed ===")
real_ready, real_ec = serve.scoring_ready, serve.english_coach
serve.scoring_ready = lambda: (True, "")

# Every scored recording — stubbed or real — is added to the free-tier ledger,
# so the ledger is redirected for the whole run. A test that quietly spent 15
# seconds of a five-hour monthly allowance and left it on the Home card would be
# a test lying about the thing it exists to check.
real_usage_file = serve.USAGE_FILE
serve.USAGE_FILE = os.path.join(tempfile.mkdtemp(prefix="neo_ledger_"), "usage.json")


class FakeEC(object):
    reply = {"accuracy": 88.4, "pron_score": 80}
    seen = {}

    def azure_pronunciation(self, path, ref, **kw):
        FakeEC.seen = dict(kw, ref=ref, size=os.path.getsize(path), path=path)
        if isinstance(self.reply, Exception):
            raise self.reply
        return self.reply


fake = FakeEC()
serve.english_coach = lambda: fake

out = serve.score_word("cat", audio_url(PLAUSIBLE))
check("the accuracy score is what comes back", out["score"] == 88, out)
check("it arrives with stars and a sentence",
      out["stars"] == 4 and out["say"], out)
check("prosody is off, as in English Coach's own drill",
      FakeEC.seen.get("enable_prosody") is False, FakeEC.seen)
check("miscue is off too", FakeEC.seen.get("enable_miscue") is False, FakeEC.seen)
check("it is billed as practice, not analysis",
      FakeEC.seen.get("usage_kind") == "practice", FakeEC.seen)
check("the audio really reached the scorer",
      FakeEC.seen.get("size") == len(PLAUSIBLE), FakeEC.seen)
check("the temp recording is deleted afterwards",
      not os.path.exists(FakeEC.seen.get("path", "")), FakeEC.seen.get("path"))

FakeEC.reply = {"accuracy": None, "pron_score": 71.6}
check("pron_score is used when accuracy is missing",
      serve.score_word("cat", audio_url(PLAUSIBLE))["score"] == 72)

FakeEC.reply = {"accuracy": 140}
check("an impossible score is clamped to 100",
      serve.score_word("cat", audio_url(PLAUSIBLE))["score"] == 100)
FakeEC.reply = {"accuracy": -5}
check("and a negative one to 0",
      serve.score_word("cat", audio_url(PLAUSIBLE))["score"] == 0)

# The distinction that matters most: a service refusal is not the child's fault,
# and telling him to record again would be useless advice.
FakeEC.reply = {"accuracy": None, "pron_score": None,
                "azure_fault": {"code": "401", "detail": "key expired"}}
try:
    serve.score_word("cat", audio_url(PLAUSIBLE))
    check("a service refusal is reported as such", False)
except ValueError as e:
    check("a service refusal is reported as such",
          "service problem" in str(e) and "401" in str(e), str(e))
    check("it does not blame the recording",
          "quiet" not in str(e).lower(), str(e))

FakeEC.reply = {"accuracy": None, "pron_score": None}
try:
    serve.score_word("cat", audio_url(PLAUSIBLE))
    check("an unscorable recording is reported kindly", False)
except ValueError as e:
    check("an unscorable recording is reported kindly",
          "another go" in str(e), str(e))

FakeEC.reply = RuntimeError("Invalid data found when processing input")
try:
    serve.score_word("cat", audio_url(PLAUSIBLE))
    check("a broken recording is explained in plain words", False)
except ValueError as e:
    check("a broken recording is explained in plain words",
          "empty" in str(e).lower() and "Invalid data" not in str(e), str(e))

FakeEC.reply = {"accuracy": 90}
for bad in ("", "   ", "!!!", "a" * 40):
    try:
        serve.score_word(bad, audio_url(PLAUSIBLE))
        check("refuses %r as a word" % bad, False)
    except ValueError:
        check("refuses %r as a word" % bad, True)

# A word is interpolated into nothing and shelled out to nowhere, but it does
# reach Azure as a reference string -- so it is cleaned on the way through.
serve.score_word("cat; rm -rf /", audio_url(PLAUSIBLE))
check("punctuation never survives into the reference",
      FakeEC.seen["ref"] == "cat rm -rf", FakeEC.seen["ref"])

serve.scoring_ready = lambda: (False, "no key here")
try:
    serve.score_word("cat", audio_url(PLAUSIBLE))
    check("scoring is refused when it is not set up", False)
except ValueError as e:
    check("scoring is refused when it is not set up", str(e) == "no key here", str(e))
serve.scoring_ready = lambda: (True, "")


print("\n=== scoring a whole sentence ===")
FakeEC.reply = {"pron_score": 91.2, "accuracy": 94, "fluency": 88, "prosody": 80,
                "words": [{"word": "i", "accuracy": 97},
                          {"word": "play", "accuracy": 61},
                          {"word": "a", "accuracy": 100},
                          {"word": "ukulele", "accuracy": 94}],
                "fluency_derived": {"wpm": 132}}
real_secs = serve.audio_seconds
serve.audio_seconds = lambda p: 3.7

s = serve.score_sentence("I play a ukulele", audio_url(PLAUSIBLE))
check("the sentence gets an overall score", s["score"] == 91, s["score"])
check("and how long it took to say", s["seconds"] == 3.7, s["seconds"])
check("with flow and accuracy alongside",
      s["fluency"] == 88 and s["accuracy"] == 94, s)
check("per-word accuracy comes back for the weak-word hint",
      len(s["words"]) == 4 and s["words"][1] == {"w": "play", "a": 61}, s["words"])
check("words per minute is carried through", s["wpm"] == 132, s["wpm"])

# The single-word drill turns these OFF; a sentence must turn them back ON, or
# the half of speaking that is rhythm never gets looked at.
check("prosody is ON for a sentence, unlike one word",
      FakeEC.seen.get("enable_prosody") is True, FakeEC.seen)
check("miscue stays off", FakeEC.seen.get("enable_miscue") is False, FakeEC.seen)
check("the reference is what the child said, not the model's description",
      FakeEC.seen["ref"] == "I play a ukulele", FakeEC.seen["ref"])

FakeEC.reply = {"pron_score": None, "accuracy": 77}
check("accuracy stands in when the overall score is missing",
      serve.score_sentence("hello there", audio_url(PLAUSIBLE))["score"] == 77)

FakeEC.reply = {"pron_score": None, "accuracy": None,
                "azure_fault": {"code": "403", "detail": "quota"}}
try:
    serve.score_sentence("hello there", audio_url(PLAUSIBLE))
    check("a refused sentence is reported as a service problem", False)
except ValueError as e:
    check("a refused sentence is reported as a service problem",
          "service problem" in str(e), str(e))

FakeEC.reply = {"pron_score": 90}
for bad, why in [
    ("", "no words to grade against"),
    ("   ", "only whitespace"),
]:
    try:
        serve.score_sentence(bad, audio_url(PLAUSIBLE))
        check("refuses a sentence with " + why, False)
    except ValueError:
        check("refuses a sentence with " + why, True)

for bad, why in [
    (None, "no recording"),
    ("data:image/jpeg;base64,//4=", "an image instead of audio"),
    (audio_url(b"tiny"), "a recording too short to score"),
    (audio_url(b"x" * (serve.MAX_SENTENCE_AUDIO + 10)), "a recording too long to score"),
]:
    try:
        serve.score_sentence("I see a bus", bad)
        check("refuses " + why, False)
    except ValueError:
        check("refuses " + why, True)

# A sentence may run longer than a single word, so it gets its own ceiling.
check("a sentence may be longer than a single word",
      serve.MAX_SENTENCE_AUDIO > serve.MAX_AUDIO)
long_enough = audio_url(b"\x1aE\xdf\xa3" + b"z" * (serve.MAX_AUDIO + 1000))
try:
    serve.score_sentence("a long story about my day", long_enough)
    check("and audio over the single-word cap is still accepted", True)
except ValueError as e:
    check("and audio over the single-word cap is still accepted", False, str(e))

serve.audio_seconds = real_secs
serve.scoring_ready, serve.english_coach = real_ready, real_ec


# --------------------------------------------------- which speech resource
# Neo has its own Azure resource; English Coach has a different one. The order
# these are looked up in is the whole of that separation, and it is invisible
# when wrong: the scorers export AZURE_SPEECH_KEY into the process before
# calling English Coach's code, so an environment that outranked Neo's own file
# would go on billing and scoring against the old resource, return a perfectly
# good number, and leave nothing to notice.
print("\n=== which speech resource ===")
real_env = os.environ.get("AZURE_SPEECH_KEY")
real_neo, real_ec_cfg = serve.NEO_CONFIG, serve.EC_CONFIG
tmpdir = tempfile.mkdtemp(prefix="neo_cfg_")


def write_cfg(name, obj):
    p = os.path.join(tmpdir, name)
    with open(p, "w", encoding="utf-8") as f:
        json.dump(obj, f)
    return p


serve.NEO_CONFIG = write_cfg("neo.json", {"azure_key": "neo-key",
                                          "azure_region": "westus2"})
serve.EC_CONFIG = write_cfg("ec.json", {"azure_key": "coach-key",
                                        "azure_region": "eastus"})
try:
    os.environ.pop("AZURE_SPEECH_KEY", None)
    check("Neo's own file is used when it has one",
          serve.azure_creds() == ("neo-key", "westus2"), serve.azure_creds())

    os.environ["AZURE_SPEECH_KEY"] = "shell-key"
    check("and it still wins over an exported AZURE_SPEECH_KEY",
          serve.azure_creds()[0] == "neo-key", serve.azure_creds()[0])

    serve.NEO_CONFIG = os.path.join(tmpdir, "does-not-exist.json")
    check("without a file of its own, the environment is used",
          serve.azure_creds()[0] == "shell-key", serve.azure_creds()[0])

    os.environ.pop("AZURE_SPEECH_KEY", None)
    check("and English Coach's key is the last resort",
          serve.azure_creds() == ("coach-key", "eastus"), serve.azure_creds())

    serve.EC_CONFIG = os.path.join(tmpdir, "nor-this.json")
    check("no key anywhere is an empty string, not a crash",
          serve.azure_creds() == ("", "eastus"), serve.azure_creds())

    serve.NEO_CONFIG = write_cfg("broken.json", {})
    with open(serve.NEO_CONFIG, "w") as f:
        f.write("{ this is not json")
    check("a corrupt config file is skipped, not fatal",
          serve.azure_creds() == ("", "eastus"), serve.azure_creds())

    # The whole point of the split: a resource swap must actually take effect.
    serve.NEO_CONFIG, serve.EC_CONFIG = real_neo, real_ec_cfg
    coach = serve._from_file(serve.EC_CONFIG, "azure_key")
    mine = serve._from_file(serve.NEO_CONFIG, "azure_key")
    check("this Mac has a Neo speech key of its own", bool(mine))
    check("and it is not the one English Coach uses",
          bool(mine) and mine != coach)
    check("the region comes from Neo's file too",
          serve.azure_creds()[1] == serve._from_file(serve.NEO_CONFIG, "azure_region"),
          serve.azure_creds()[1])
finally:
    serve.NEO_CONFIG, serve.EC_CONFIG = real_neo, real_ec_cfg
    if real_env is None:
        os.environ.pop("AZURE_SPEECH_KEY", None)
    else:
        os.environ["AZURE_SPEECH_KEY"] = real_env
    shutil.rmtree(tmpdir, ignore_errors=True)


# ------------------------------------------------------- the free-tier meter
# The resource is on Azure's free tier: five audio hours a month. Running out
# looks exactly like a broken microphone from where a six-year-old is sitting,
# so the Home card exists to see it coming -- and a meter that is wrong is worse
# than no meter, because it would be believed.
print("\n=== the free-tier meter ===")
real_month = serve._month
udir = tempfile.mkdtemp(prefix="neo_usage_")
serve.USAGE_FILE = os.path.join(udir, "usage.json")
try:
    u = serve.usage_report()
    check("a Mac that has never scored reads zero, not an error",
          u["used"] == 0 and u["calls"] == 0 and u["left"] == u["limit"], u)
    check("the free tier is five hours", u["limit"] == 5 * 3600, u["limit"])
    check("and it is named as the free tier", u["tier"] == "free", u["tier"])

    serve.log_usage(12.5)
    serve.log_usage(7.5)
    u = serve.usage_report()
    check("two recordings add up", u["used"] == 20.0 and u["calls"] == 2, u)
    check("what is left is the allowance minus that",
          u["left"] == 5 * 3600 - 20.0, u["left"])
    check("the percentage is of the whole month",
          abs(u["pct"] - 20.0 / (5 * 3600) * 100) < 0.05, u["pct"])

    # Nothing here may cost a child his score, so every bad input is a no-op.
    # NaN is the one that matters: it fails every comparison, so a `<= 0` guard
    # waves it through, and one NaN in the total makes every later reading NaN
    # for good. This check is why the guard is written the way it is.
    for junk in (None, 0, -5, "", "abc", float("nan"), float("inf"), 99999):
        serve.log_usage(junk)
    check("junk seconds are ignored rather than recorded",
          serve.usage_report()["calls"] == 2, serve.usage_report())
    check("and the total is still a real number",
          serve.usage_report()["used"] == 20.0, serve.usage_report()["used"])

    with open(serve.USAGE_FILE, "w") as f:
        f.write("{ not json")
    check("a corrupt ledger reads as zero instead of crashing the page",
          serve.usage_report()["used"] == 0, serve.usage_report())
    serve.log_usage(3.0)
    check("and the next recording starts it again",
          serve.usage_report()["used"] == 3.0, serve.usage_report())

    # A month boundary must not carry usage forward, and old months are kept
    # only so the trend is there to look at.
    serve._month = lambda: "2026-09"
    check("a new month starts from zero", serve.usage_report()["used"] == 0)
    serve.log_usage(60)
    check("and the old month is still on file",
          len(serve.usage_report()["months"]) == 2, serve.usage_report()["months"])
    serve._month = real_month

    check("the reset date is the 1st of next month",
          serve.usage_report()["resets"].endswith("-01"),
          serve.usage_report()["resets"])

    # Left in place for the route check below, which reads it over HTTP.
    serve.USAGE_FILE = os.path.join(udir, "live.json")
    serve.log_usage(90)
except Exception:                                      # noqa: BLE001
    serve.USAGE_FILE, serve._month = real_usage_file, real_month
    raise


print("\n=== the live server ===")
httpd = ThreadingHTTPServer(("127.0.0.1", PORT), serve.Handler)
threading.Thread(target=httpd.serve_forever, daemon=True).start()

# The card reads this route, and it sits one function away from the Azure key.
r = get("/practice/usage")
check("/practice/usage answers", r.get("limit") == 5 * 3600, r)
check("it reports what was logged", r.get("used") == 90.0, r)
# The canary, and it has to look inside the nested blocks too -- str()-ing a
# dict makes it long whatever is in it, so a shallow check would both miss a
# key hidden one level down and cry wolf over an honest sub-report.
def leaves(v):
    if isinstance(v, dict):
        return [x for w in v.values() for x in leaves(w)]
    if isinstance(v, list):
        return [x for w in v for x in leaves(w)]
    return [v]

check("and never returns a key",
      not any(len(str(v)) > 60 for v in leaves(r)), sorted(r))

serve.USAGE_FILE, serve._month = real_usage_file, real_month
shutil.rmtree(udir, ignore_errors=True)

r = get("/practice/ready")
check("/practice/ready answers", "ready" in r, r)
check("it never returns a key",
      not any(len(str(v)) > 60 for v in r.values()), r)
if r["ready"]:
    check("scoring is available on this Mac (English Coach + Azure key)", True)
else:
    check("when unavailable it says why", bool(r.get("why")), r)

code, j = post("/practice", {"word": "cat", "audio": audio_url(b"tiny")})
check("a too-short recording is a message, not a crash",
      code == 200 and "error" in j, j)
code, j = post("/practice", {"word": "", "audio": audio_url(PLAUSIBLE)})
check("a missing word is a message too", "error" in j, j)

code, j = post("/practice/sentence", {"said": "", "audio": audio_url(PLAUSIBLE)})
check("/practice/sentence is routed", code == 200 and "error" in j, j)
check("and refuses an empty sentence with a message",
      "did not hear any words" in j.get("error", ""), j)

httpd.shutdown()


# ----------------------------------------------------------------- live check
if "--live" in sys.argv:
    print("\n=== one real Azure call ===")
    say, ff = shutil.which("say"), shutil.which("ffmpeg")
    if not (say and ff):
        print("  SKIP  needs `say` and `ffmpeg`")
    else:
        d = tempfile.mkdtemp()
        wav, webm = os.path.join(d, "w.wav"), os.path.join(d, "w.webm")
        subprocess.run([say, "-v", "Samantha", "-o", wav, "--file-format=WAVE",
                        "--data-format=LEI16@22050", "apple"], check=True)
        subprocess.run([ff, "-loglevel", "error", "-y", "-i", wav,
                        "-c:a", "libopus", "-b:a", "32k", webm], check=True)
        with open(webm, "rb") as f:
            url = audio_url(f.read())

        res = serve.score_word("apple", url)
        print("   ", json.dumps(res))
        check("a clearly spoken word scores well", res["score"] >= 70, res)
        check("and earns at least four stars", res["stars"] >= 4, res)

        # The same audio, claimed to be a different word. Azure should not hand
        # back a good score for it -- either it refuses, or it scores it low.
        try:
            other = serve.score_word("helicopter", url)
            check("different audio does not score well",
                  other["score"] < res["score"], other)
        except ValueError as e:
            check("different audio is refused rather than scored", True, str(e)[:70])
        shutil.rmtree(d, ignore_errors=True)


print("\n" + ("all %d checks passed" % ran[0] if not fails
              else "%d of %d FAILED: %s" % (len(fails), ran[0], ", ".join(fails))))
sys.exit(1 if fails else 0)
