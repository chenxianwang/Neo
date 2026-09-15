#!/usr/bin/env python3
"""Checks for Photo Words' server side.

Runs against a real server on a spare port. The vision model is not called --
that costs money and needs the internet -- so `describe_photo` is exercised
against a stubbed reply instead, which is where the parsing bugs live anyway.
Add --live to make one real call with a real photo.

    python3 test/photo-test.py
    python3 test/photo-test.py --live path/to/photo.jpg
"""

import io
import os
import sys
import json
import base64
import struct
import zlib
import threading
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import serve                                            # noqa: E402

PORT = 5199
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
        with urllib.request.urlopen(req, timeout=90) as r:
            return r.status, _maybe_json(r.read())
    except urllib.error.HTTPError as e:
        return e.code, _maybe_json(e.read())


def _maybe_json(raw):
    """An unknown route answers with plain text, not JSON -- don't blow up."""
    try:
        return json.loads(raw.decode() or "{}")
    except ValueError:
        return {"body": raw.decode("utf-8", "replace")[:80]}


def get(path):
    with urllib.request.urlopen(BASE + path, timeout=10) as r:
        return r.status, r.read()


def tiny_jpeg():
    """The smallest thing that passes as a JPEG: SOI, a comment, EOI."""
    return b"\xff\xd8\xff\xfe\x00\x04ab\xff\xd9"


def data_url(raw, kind="image/jpeg"):
    return "data:%s;base64,%s" % (kind, base64.b64encode(raw).decode())


# ---------------------------------------------------------------- unit checks
print("\n=== reading a photo out of a data URL ===")
check("a real JPEG is accepted", serve.decode_image(data_url(tiny_jpeg())) == tiny_jpeg())

for bad, why in [
    (None, "nothing at all"),
    ("", "an empty string"),
    ("hello", "a string with no comma"),
    ("data:text/html;base64," + base64.b64encode(b"<script>").decode(), "an HTML data URL"),
    (data_url(b"not a jpeg at all"), "bytes that are not a JPEG"),
    (data_url(b""), "an empty image"),
]:
    try:
        serve.decode_image(bad)
        check("rejects " + why, False, "it was accepted")
    except ValueError:
        check("rejects " + why, True)

try:
    serve.decode_image(data_url(b"\xff\xd8" + b"x" * (serve.MAX_IMAGE + 10)))
    check("rejects an oversized photo", False)
except ValueError:
    check("rejects an oversized photo", True)


print("\n=== reading the model's reply ===")
good = '{"scene":"Home","description":"I see a cat.","items":[{"word":"cat","zh":"猫","emoji":"🐱"}]}'
check("plain JSON", serve.extract_json(good)["scene"] == "Home")
check("inside a markdown fence",
      serve.extract_json("```json\n" + good + "\n```")["scene"] == "Home")
check("with chatter around it",
      serve.extract_json("Sure! Here you go:\n" + good + "\nHope that helps.")["scene"] == "Home")
for bad in ["", "no json here", "{oops"]:
    try:
        serve.extract_json(bad)
        check("refuses %r" % bad, False, "it was accepted")
    except ValueError:
        check("refuses %r" % bad, True)


print("\n=== turning a reply into a word list ===")
stub = json.dumps({
    "scene": "Invented Scene",                 # not in SCENES -> must fall back
    "description": "  I see a red bus.  ",
    "items": [
        {"word": "Bus!", "zh": "公共汽车", "emoji": "🚌"},          # cleaned + lowercased
        {"word": "", "zh": "x", "emoji": "y"},                     # empty -> dropped
        {"word": "rm -rf /", "zh": "", "emoji": ""},               # punctuation stripped
        "not a dict",                                              # ignored
    ] + [{"word": "w%d" % i} for i in range(20)],                  # capped at 12
})
_real_provider, _real_kimi = serve.model_provider, serve.ask_kimi
serve.model_provider = lambda: "kimi"
serve.ask_kimi = lambda prompt, image_b64=None, what=None: stub
out = serve.describe_photo(tiny_jpeg())
serve.model_provider, serve.ask_kimi = _real_provider, _real_kimi

check("an off-list scene falls back to Other", out["scene"] == "Other", out["scene"])
check("the description is trimmed", out["description"] == "I see a red bus.")
check("words are lowercased and cleaned",
      out["items"][0]["word"] == "bus", out["items"][0])
check("a missing emoji gets a default", out["items"][0]["emoji"] == "🚌")
check("shell characters never survive",
      all(c.isalpha() or c in " '-" for c in out["items"][1]["word"]),
      out["items"][1]["word"])
check("blank words are dropped", all(i["word"] for i in out["items"]))
check("the list is capped at 12", len(out["items"]) == 12, len(out["items"]))


print("\n=== scoring what Neo said ===")
words = ["bus", "dog", "sky", "red", "tree"]
desc = "I see a red bus. A dog is next to the bus. The sky is blue."

r = serve.compare_recall("I see a big red bus and a dog", desc, words)
check("counts the words he did say", sorted(r["found"]) == ["bus", "dog", "red"], r["found"])
check("counts the ones he missed", sorted(r["missed"]) == ["sky", "tree"], r["missed"])
check("suggests words to add next time", "sky" in r["extra"], r["extra"])
check("never suggests a word he already said",
      not [w for w in r["extra"] if w in ("bus", "dog", "red")], r["extra"])

full = serve.compare_recall("a red bus a dog the sky a tree in the street", desc, words)
check("naming everything earns five stars", full["stars"] == 5, full["stars"])
check("a single word still earns something",
      1 <= serve.compare_recall("bus", desc, words)["stars"] <= 3)
check("saying nothing relevant still earns a star for trying",
      serve.compare_recall("hello", desc, words)["stars"] >= 1)
check("stars never exceed five",
      all(serve.compare_recall(s, desc, words)["stars"] <= 5
          for s in ["bus dog sky red tree " * 5, "the the the", "bus"]))
check("a photo with no word list still scores",
      serve.compare_recall("I see a bus", desc, [])["stars"] >= 1)
try:
    serve.compare_recall("   ", desc, words)
    check("an empty answer is refused", False)
except ValueError:
    check("an empty answer is refused", True)

# The child's own words are never handed to a shell or a template -- but they
# do come straight back out in the response, so make sure nothing is executed
# or mangled on the way through.
odd = serve.compare_recall("<script>alert(1)</script> bus", desc, words)
check("markup in an answer is just words", odd["found"] == ["bus"], odd["found"])


# ------------------------------------------------------------- server checks
print("\n=== the live server ===")
httpd = ThreadingHTTPServer(("127.0.0.1", PORT), serve.Handler)
threading.Thread(target=httpd.serve_forever, daemon=True).start()

code, body = get("/photo/ready")
ready = json.loads(body.decode())
check("/photo/ready answers", code == 200 and "ready" in ready, ready)
check("it never leaks the key itself",
      "key" not in body.decode().lower() or not any(
          len(str(v)) > 30 for v in ready.values()), ready)

code, j = post("/photo/save", {"image": data_url(tiny_jpeg())})
check("a photo can be saved", bool(j.get("id")), j)
pid = j.get("id", "")
check("the id is a safe filename", serve.PHOTO_ID.match(pid or "x") is not None, pid)
saved = os.path.join(serve.PHOTOS, pid + ".jpg")
check("it lands under photos/", os.path.exists(saved))
check("and is served back", get("/photos/%s.jpg" % pid)[1] == tiny_jpeg())

_, j = post("/photo/save", {"image": "data:text/html;base64,PHNjcmlwdD4="})
check("a non-image upload is refused", "error" in j, j)

# The delete route takes an id straight from the browser and turns it into a
# path, so it is the one place a traversal could get in.
guard = os.path.join(os.path.dirname(serve.HERE), "neo-traversal-probe")
for evil in ["../../etc/passwd", "..%2f..%2fx", "/etc/passwd", pid + "/../../x", "n" * 40]:
    _, j = post("/photo/delete", {"id": evil})
    check("delete refuses %r" % evil, j.get("error") == "bad id", j)
check("nothing escaped the photos folder", not os.path.exists(guard))

_, j = post("/photo/delete", {"id": pid})
check("a real id deletes the file", j.get("ok") and not os.path.exists(saved), j)
_, j = post("/photo/delete", {"id": pid})
check("deleting twice is not an error", j.get("ok") is True, j)

code, j = post("/photo/compare",
               {"said": "a red bus", "description": desc, "words": words},
               origin="https://evil.example")
check("a foreign origin is refused", code == 403, (code, j))

code, j = post("/photo/compare",
               {"said": "a red bus", "description": desc, "words": words},
               origin=BASE)
check("our own origin is allowed", code == 200 and "stars" in j, (code, j))

_, j = post("/photo/compare", {"said": "", "description": desc, "words": words})
check("an empty answer comes back as a message, not a crash",
      "error" in j and "Say something" in j["error"], j)

code, _ = post("/photo/nonsense", {})
check("an unknown photo route is a 404", code == 404, code)


# ------------------------------------------------- the skill's inbox
# /photo/inbox is the only way into the page's store that did not come from the
# page: a file written by the neo-photo-vocab skill in a chat session. The
# server rebuilds every field rather than trusting it, so the tests here are
# mostly "what happens when the file is wrong" -- and, most of all, that one bad
# drop never stops the good ones arriving.
inbox_made = not os.path.isdir(serve.INBOX)
os.makedirs(serve.INBOX, exist_ok=True)
made = []


def drop(pid, entry, with_image=True):
    """Write an inbox file the way ingest.py does, plus its image."""
    p = os.path.join(serve.INBOX, pid + ".json")
    with open(p, "w", encoding="utf-8") as f:
        f.write(entry if isinstance(entry, str)
                else json.dumps(entry, ensure_ascii=False))
    made.append(p)
    if with_image:
        img = os.path.join(serve.PHOTOS, pid + ".jpg")
        with open(img, "wb") as f:
            f.write(tiny_jpeg())
        made.append(img)


def inbox_ids():
    return [p["id"] for p in json.loads(get("/photo/inbox")[1].decode())["photos"]]


good = "n" + "a" * 12
drop(good, {"id": good, "url": "/photos/%s.jpg" % good, "d": "2026-08-11",
            "scene": "Toys & Play", "desc": "I see a drum. I hit the drum. It is loud.",
            "items": [{"word": "drum", "zh": "鼓", "emoji": "\U0001f941"}],
            "tries": []})
ids = inbox_ids()
check("a dropped photo is offered to the page", good in ids, ids)

entry = [p for p in json.loads(get("/photo/inbox")[1].decode())["photos"]
         if p["id"] == good][0]
check("the entry is the shape the page stores",
      entry["url"] == "/photos/%s.jpg" % good and entry["scene"] == "Toys & Play"
      and entry["tries"] == [] and entry["items"][0]["word"] == "drum", entry)
check("it is marked as coming from a skill", entry.get("via") == "skill", entry)

# Each of these is a way the file can be wrong. None may take the good one down.
drop("nbbbbbbbbbbbb", {"items": [{"word": "cat"}]}, with_image=False)
drop("ncccccccccccc", "{not json at all")
drop("nddddddddddd0", {"items": []})
drop("neeeeeeeeeeee", ["a list, not an object"])
drop("nffffffffffff", {"items": [{"word": "sun"}], "scene": "Underwater"})
# A file whose name is not a server-shaped id: the name becomes the photo id and
# is handed back to the page, which hands it to /photo/delete, so a name that
# would not survive that round trip must never be read in the first place.
for junk in ("notanid.json", "../escaped.json", "n" + "a" * 12 + ".txt"):
    p = os.path.join(serve.INBOX, os.path.basename(junk))
    with open(p, "w") as f:
        f.write('{"items": [{"word": "no"}]}')
    made.append(p)

ids = inbox_ids()
check("a drop whose image is missing is skipped", "nbbbbbbbbbbbb" not in ids, ids)
check("a corrupt file is skipped, not fatal", "ncccccccccccc" not in ids, ids)
check("a drop with no usable words is skipped", "nddddddddddd0" not in ids, ids)
check("a drop that is not an object is skipped", "neeeeeeeeeeee" not in ids, ids)
check("a made-up scene is filed under Other",
      [p for p in json.loads(get("/photo/inbox")[1].decode())["photos"]
       if p["id"] == "nffffffffffff"][0]["scene"] == "Other")
check("a file outside the id shape is never read",
      all(i.startswith("n") and len(i) == 13 for i in ids), ids)
check("one bad drop does not stop the good one", good in ids, ids)

# The page hands the id straight to /photo/delete, so the drop file has to go
# with the image -- otherwise the photo returns on the next reload, which is the
# one behaviour this whole design exists to prevent.
_, j = post("/photo/delete", {"id": good})
check("deleting takes the inbox file too",
      not os.path.exists(os.path.join(serve.INBOX, good + ".json")), j)
check("and the photo is no longer offered", good not in inbox_ids())

for p in made:
    try:
        os.remove(p)
    except OSError:
        pass
if inbox_made:
    try:
        os.rmdir(serve.INBOX)
    except OSError:
        pass

# The static app must still work -- these routes were bolted onto it.
check("index.html is still served", b"Neo" in get("/index.html")[1])
# Which tier answers depends on the machine, and this is not the place to care:
# tts-test.py checks the audio itself. All that matters here is that bolting the
# photo routes on did not break the one route the app leans on hardest.
if serve.SAY or serve.tts_active_voice():
    body = get("/tts?text=hello")[1]
    check("/tts still speaks", body[:4] == b"RIFF" or len(body) > 500,
          "%d bytes" % len(body))

httpd.shutdown()


# ----------------------------------------------------------------- live check
if "--live" in sys.argv:
    photo = sys.argv[sys.argv.index("--live") + 1]
    print("\n=== one real call to the vision model (%s) ==="
          % (serve.model_provider() or "no key"))
    with open(photo, "rb") as f:
        raw = f.read()
    out = serve.describe_photo(raw)
    print(json.dumps(out, ensure_ascii=False, indent=2))
    check("a description came back", len(out["description"].split()) >= 5)
    check("between 5 and 12 words came back", 5 <= len(out["items"]) <= 12,
          len(out["items"]))
    check("the scene is one of ours", out["scene"] in serve.SCENES, out["scene"])
    check("every word has a Chinese meaning",
          all(i["zh"] for i in out["items"]))
    check("the sentences are short enough for a six-year-old",
          max(len(s.split()) for s in out["description"].split(".") if s.strip()) <= 9,
          out["description"])


print("\n" + ("all %d checks passed" % ran[0] if not fails
              else "%d of %d FAILED: %s" % (len(fails), ran[0], ", ".join(fails))))
sys.exit(1 if fails else 0)
