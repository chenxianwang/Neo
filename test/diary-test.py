#!/usr/bin/env python3
"""Checks for the diary's server side.

The model is never called -- that costs money and needs the internet -- so
`read_diary` is exercised against stubbed replies, which is where the bugs
actually live. What is being guarded here is the boundary: an answer from a
model is not trusted, it is rebuilt field by field, because it goes straight
into the page's store and from there onto a six-year-old's screen.

Three things in particular:

- **A model's answer is not a page.** Every field is capped and stripped of
  control characters here, not in the browser.
- **An entry with nothing readable in it is refused**, because saving one would
  leave a card on the diary page with no diary on it.
- **Two devices both keep what they wrote.** The diary merges by id like the
  photo list, so an afternoon written on the iPad does not erase a morning
  written on the Mac -- and a deletion still has to say that it is one.

    python3 test/diary-test.py
"""

import os
import sys
import json
import threading
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import serve                                            # noqa: E402

PORT = 5198
BASE = "http://127.0.0.1:%d" % PORT
fails = []
ran = [0]


def check(name, cond, detail=""):
    ran[0] += 1
    print(("  PASS  " if cond else "  FAIL  ") + name + (("   -> " + str(detail)) if detail else ""))
    if not cond:
        fails.append(name)


def post(path, obj, origin=None):
    req = urllib.request.Request(
        BASE + path, data=json.dumps(obj).encode(), method="POST",
        headers={"Content-Type": "application/json"})
    if origin:
        req.add_header("Origin", origin)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, json.loads(r.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", "replace")
        try:
            return e.code, json.loads(raw or "{}")
        except ValueError:
            return e.code, {"body": raw[:80]}


class Stub:
    """Stands in for the model for the length of a `with` block, and records
    the prompt it was handed."""

    def __init__(self, reply):
        self.reply = reply
        self.prompt = None

    def __enter__(self):
        self._was = (serve.model_provider, serve.ask_kimi)
        serve.model_provider = lambda: "kimi"

        def fake(prompt, image_b64=None, what=None):
            self.prompt = prompt
            return self.reply

        serve.ask_kimi = fake
        return self

    def __exit__(self, *a):
        serve.model_provider, serve.ask_kimi = self._was


GOOD = json.dumps({
    "zh": "今天我和爸爸去公园玩了，很开心。",
    "en": "Today I went to the park with Dad. We played. I was very happy.",
    "title": "去公园",
    "emoji": "🛝",
    "scene": "Outside",
    "items": [{"word": "park", "zh": "公园", "emoji": "🏞"},
              {"word": "happy", "zh": "开心", "emoji": "😄"}],
}, ensure_ascii=False)


# ------------------------------------------------------------ what comes back
print("\n=== reading a diary ===")
with Stub(GOOD) as s:
    out = serve.read_diary("jin tian wo he ba ba qu gong yuan wan le")

check("the Chinese comes back", out["zh"].startswith("今天我和爸爸"), out["zh"])
check("so does the English", "park" in out["en"], out["en"])
check("and a title and an emoji", out["title"] == "去公园" and out["emoji"] == "🛝", out)
check("the scene is kept when it is a real one", out["scene"] == "Outside", out["scene"])
check("the words are cleaned like a photo's",
      [i["word"] for i in out["items"]] == ["park", "happy"], out["items"])
check("and which model answered is reported", out["provider"] == "kimi", out)

# The child's own words have to reach the model unchanged -- this is the whole
# job -- and nothing else about him should be in there.
check("what he typed is in the prompt",
      "jin tian wo he ba ba qu gong yuan wan le" in s.prompt)
check("and the scene list with it",
      all(name in s.prompt for name in serve.SCENES))


print("\n=== an answer that is not quite an answer ===")
with Stub(json.dumps({"zh": "今天", "en": "Today.", "scene": "Invented"})) as s:
    out = serve.read_diary("jin tian")
check("an off-list scene falls back to Other", out["scene"] == "Other", out["scene"])
check("a missing emoji gets a default", out["emoji"] == "📔", out["emoji"])
check("a missing title is simply empty", out["title"] == "", out)
check("and no items is an empty list, not a crash", out["items"] == [], out)

with Stub(json.dumps({"zh": "  今天\t我\x00很好  ", "en": "I am\x07fine."})) as s:
    out = serve.read_diary("jin tian wo hen hao")
check("control characters never reach the page",
      "\x00" not in out["zh"] and "\x07" not in out["en"], out)
check("and the text is trimmed", out["zh"] == "今天 我 很好", repr(out["zh"]))

with Stub(json.dumps({"zh": "今" * 2000, "en": "hi. " * 800,
                      "title": "标" * 90, "emoji": "🛝" * 40})) as s:
    out = serve.read_diary("chang")
check("a runaway answer is capped", len(out["zh"]) == 900 and len(out["en"]) == 900,
      (len(out["zh"]), len(out["en"])))
check("so are the title and the emoji",
      len(out["title"]) == 24 and len(out["emoji"]) == 8,
      (out["title"], out["emoji"]))

# A card with neither the Chinese nor the English on it says nothing at all,
# and it would still be sitting there tomorrow. Better to refuse and let the
# page keep the pinyin with a Try again on it.
for reply, why in [
    ('{"zh":"","en":""}', "both empty"),
    ('{"zh":"   ","en":"\\n"}', "both blank"),
    ('{"items":[]}', "neither field present"),
]:
    with Stub(reply):
        try:
            serve.read_diary("jin tian")
            check("refuses an answer with " + why, False, "it was accepted")
        except ValueError:
            check("refuses an answer with " + why, True)

with Stub('{"zh":"今天","en":""}'):
    out = serve.read_diary("jin tian")
check("but Chinese with no English is still an entry", out["zh"] == "今天", out)


print("\n=== what he typed ===")
for bad, why in [("", "an empty entry"), ("   \n\t ", "whitespace only"),
                 (None, "nothing at all"), (12, "a number")]:
    with Stub(GOOD):
        try:
            serve.read_diary(bad)
            check("refuses %s" % why, False, "it was accepted")
        except ValueError:
            check("refuses %s" % why, True)

with Stub(GOOD) as s:
    serve.read_diary("wo " * 4000)
check("a very long entry is cut, not refused",
      s.prompt is not None and len("wo " * 4000) > serve.MAX_DIARY
      and ("wo " * 4000)[:serve.MAX_DIARY].strip() in s.prompt)

# The box takes pinyin, characters, or the two mixed in one sentence, so the
# characters have to survive the trip -- they are also the context that tells
# the model what the pinyin beside them means.
with Stub(GOOD) as s:
    mixed = "今天我 he ba ba qu 公园 wan le, hen kai xin"
    serve.read_diary(mixed)
check("a sentence that mixes characters and pinyin reaches the model whole",
      mixed in s.prompt)
check("and the prompt says to expect that mixture",
      "mixture of the two" in s.prompt)

with Stub(GOOD) as s:
    serve.read_diary("jin tian\x00wo\x1b[31m hao")
check("control characters are stripped before the model sees them",
      "\x00" not in s.prompt and "\x1b" not in s.prompt)

# Not a security boundary -- it is his own diary on his own screen -- but the
# prompt should still say plainly that the entry is a diary and not an order.
check("the prompt tells the model the entry is not an instruction",
      "not an instruction" in s.prompt.lower(), s.prompt[:0])


print("\n=== two devices, one diary ===")
a = {"diary": [{"id": "d1", "py": "jin tian", "zh": "今天"}]}
b = {"diary": [{"id": "d2", "py": "zuo tian", "zh": "昨天"}]}
merged = serve.merge_progress(a, b)
check("an entry written on each device survives the merge",
      sorted(e["id"] for e in merged["diary"]) == ["d1", "d2"], merged["diary"])

again = serve.merge_progress(merged, {"diary": [{"id": "d1", "py": "jin tian", "zh": "今天啊"}]})
check("an entry edited on one device wins over the old copy",
      [e for e in again["diary"] if e["id"] == "d1"][0]["zh"] == "今天啊", again["diary"])

kept = serve.merge_progress(merged, {"diary": [{"id": "d2"}]})
check("a plain save can never delete an entry",
      len(kept["diary"]) == 2, kept["diary"])
gone = serve.merge_progress(merged, {"diary": [{"id": "d2"}]}, replace=("diary",))
check("but a save that says `replace` can",
      [e["id"] for e in gone["diary"]] == ["d2"], gone["diary"])

many = {"diary": [{"id": "d%d" % i} for i in range(serve.CAPS["diary"] + 50)]}
check("the list is capped",
      len(serve.merge_progress({}, many)["diary"]) == serve.CAPS["diary"],
      len(serve.merge_progress({}, many)["diary"]))


print("\n=== the live server ===")
httpd = ThreadingHTTPServer(("127.0.0.1", PORT), serve.Handler)
threading.Thread(target=httpd.serve_forever, daemon=True).start()

with Stub(GOOD):
    code, j = post("/diary/read", {"text": "jin tian wo qu gong yuan"})
    check("the route answers with the day", code == 200 and j.get("title") == "去公园", j)

    code, j = post("/diary/read", {"text": ""}, origin=BASE)
    check("an empty diary comes back as a message, not a crash",
          "error" in j and "Write something" in j["error"], j)

    code, j = post("/diary/read", {"text": "jin tian"}, origin="https://evil.example")
    check("a foreign origin is refused", code == 403, (code, j))

    code, j = post("/diary/read", {"text": "jin tian"}, origin=BASE)
    check("our own origin is allowed", code == 200 and "zh" in j, (code, j))

code, _ = post("/diary/nonsense", {})
check("an unknown diary route is a 404", code == 404, code)

# With no key at all the page must be told what to set up -- and told it in a
# way that names the diary, not the photos.
_was = serve.model_provider
serve.model_provider = lambda: None
_, j = post("/diary/read", {"text": "jin tian"})
serve.model_provider = _was
check("with no key the answer says so", "no key is set up" in (j.get("error") or ""), j)
check("and names the diary rather than Photo Words",
      (j.get("error") or "").startswith("The diary"), j)

# The same sentence is shown for a photo and for a diary, so it must not call
# the one a "picture helper" while the child is looking at his own writing.
_was = serve.ask_kimi


def _boom(prompt, image_b64=None, what=None):
    raise ValueError("Could not reach the %s (timeout)." % what)


with Stub(GOOD):
    serve.ask_kimi = _boom
    _, j = post("/diary/read", {"text": "jin tian"})
serve.ask_kimi = _was
check("a failure names the diary helper, not the picture one",
      "diary helper" in (j.get("error") or ""), j)

httpd.shutdown()

print("\n  %d checks" % ran[0])
if fails:
    print("  %d FAILED: %s\n" % (len(fails), ", ".join(fails)))
    sys.exit(1)
print("  all %d checks passed\n" % ran[0])
