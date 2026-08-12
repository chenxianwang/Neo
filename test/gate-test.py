#!/usr/bin/env python3
"""Checks the password gate that makes Neo safe to put on a public domain.

Every check here is about a way the gate could be open when it looks shut. That
is the only interesting failure: a gate that wrongly refuses is reported loudly
by the person it refused, and a gate that wrongly admits is reported by nobody.

The server binds loopback and is reached from outside through a Cloudflare
tunnel running on the same Mac, so a real remote request is indistinguishable
from a local one by source address alone. The tunnel's own headers are what tell
them apart, and most of what follows is making sure that distinction cannot be
talked out of.

    python3 test/gate-test.py
"""

import os
import re
import sys
import json
import time
import shutil
import tempfile
import threading
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import serve                                            # noqa: E402
import gate                                             # noqa: E402

PORT = 5194
BASE = "http://127.0.0.1:%d" % PORT
PASSWORD = "a-test-password-only"
fails, ran = [], [0]


def check(name, cond, detail=""):
    ran[0] += 1
    print(("  PASS  " if cond else "  FAIL  ") + name + (("   -> " + str(detail)) if detail else ""))
    if not cond:
        fails.append(name)


def req(path, headers=None, data=None, cookie=None, method=None):
    """Returns (status, body, headers). Never follows redirects: where the gate
    sends you is exactly what is being tested."""
    r = urllib.request.Request(BASE + path, data=data,
                               method=method or ("POST" if data else "GET"))
    for k, v in (headers or {}).items():
        r.add_header(k, v)
    if cookie:
        r.add_header("Cookie", "%s=%s" % (gate.COOKIE, cookie))

    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *a, **kw):
            return None

    opener = urllib.request.build_opener(NoRedirect)
    try:
        with opener.open(r, timeout=20) as resp:
            return resp.status, resp.read(), dict(resp.headers)
    except urllib.error.HTTPError as e:
        return e.code, e.read(), dict(e.headers)


#: What cloudflared stamps on everything it forwards. A request carrying these
#: is, by definition, one that came from the internet.
TUNNEL = {"CF-Connecting-IP": "203.0.113.7", "CF-Ray": "8f00baa-SIN",
          "X-Forwarded-Proto": "https", "Host": "neo-is-learning.com"}


def login(password=PASSWORD, ip="203.0.113.7"):
    """(status, session token or None, reply body, headers)."""
    form = urllib.parse.urlencode({"password": password, "next": "/"}).encode()
    h = dict(TUNNEL, **{"CF-Connecting-IP": ip,
                        "Content-Type": "application/x-www-form-urlencoded"})
    code, body, hdrs = req("/login", headers=h, data=form)
    m = re.search(r"%s=([^;]+)" % gate.COOKIE, hdrs.get("Set-Cookie", "") or "")
    return code, (m.group(1) if m else None), body, hdrs


def token_of(password=PASSWORD, ip="203.0.113.7"):
    return login(password, ip)[1]


import urllib.parse                                     # noqa: E402  (after req)

# The real config must not be touched: it holds the Azure key, and a test that
# overwrote it would cost pronunciation scoring until someone noticed.
real_config, real_sessions = gate.CONFIG, gate.SESSIONS
tmpdir = tempfile.mkdtemp(prefix="neo_gate_")
gate.CONFIG = os.path.join(tmpdir, "config.json")
gate.SESSIONS = os.path.join(tmpdir, "sessions.json")

httpd = ThreadingHTTPServer(("127.0.0.1", PORT), serve.Handler)
threading.Thread(target=httpd.serve_forever, daemon=True).start()

try:
    # ---------------------------------------------------------- fail closed
    # The dangerous order of operations: tunnel up before a password is set.
    # If that served the app, a child's photos would be published by an
    # ordinary mistake rather than a careless decision.
    print("\n=== with no password set ===")
    check("no password is detected", gate.have_password() is False)
    code, body, _ = req("/", headers=TUNNEL)
    check("the internet gets 503, not the app", code == 503, code)
    check("and is told how to set one",
          b"--set-password" in body and b"Not open yet" in body)
    check("the app is not in that reply", b"Choose a game" not in body)
    for p in ("/index.html", "/js/core.js", "/photos/naaaaaaaaaaaa.jpg",
              "/tts?text=hello", "/practice/usage", "/photo/inbox"):
        code, body, _ = req(p, headers=TUNNEL)
        check("nothing is served at %s either" % p, code == 503, code)

    code, body, _ = req("/", headers={})
    check("but this Mac still gets the app", code == 200 and b"Neo" in body, code)

    # ------------------------------------------------------ with a password
    print("\n=== with a password set ===")
    gate.set_password(PASSWORD)
    gate.reset_limits()
    check("the config is written 0600",
          oct(os.stat(gate.CONFIG).st_mode & 0o777) == "0o600")
    check("the password itself is not in the file",
          PASSWORD not in open(gate.CONFIG).read())
    check("but it verifies against what is",
          gate.verify_password(PASSWORD, gate.stored_password()))

    code, body, _ = req("/", headers=TUNNEL)
    check("the internet gets a login page", code == 401, code)
    check("which asks for a password", b'type="password"' in body)
    check("and still is not the app", b"Choose a game" not in body)

    code, body, _ = req("/", headers={})
    check("this Mac is never asked", code == 200 and b"Neo" in body, code)

    # Every route, not just the pages. A gate with a hole in it is not a gate.
    print("\n=== every way in ===")
    for p in ("/index.html", "/js/photos.js", "/css/styles.css",
              "/photos/naaaaaaaaaaaa.jpg", "/tts?text=hello",
              "/photo/ready", "/practice/ready", "/practice/usage",
              "/photo/inbox"):
        code, _, _ = req(p, headers=TUNNEL)
        check("GET %s needs a session" % p, code == 401, code)

    for p in ("/photo/analyze", "/photo/save", "/photo/delete",
              "/photo/compare", "/practice", "/practice/sentence"):
        code, body, _ = req(p, headers=dict(TUNNEL, **{"Content-Type": "application/json"}),
                            data=b"{}")
        check("POST %s is refused before it can spend anything" % p,
              code == 401, (code, body[:60]))

    # ------------------------------------------------------- signing in
    print("\n=== signing in ===")
    code, token, _, hdrs = login()
    check("the right password signs you in", code == 303, code)
    check("and hands out a session cookie", bool(token))
    ck = hdrs.get("Set-Cookie", "")
    check("the cookie is HttpOnly", "HttpOnly" in ck, ck)
    check("and SameSite=Lax", "SameSite=Lax" in ck, ck)
    check("and Secure, because the request came over https", "Secure" in ck, ck)
    check("the token is long enough to not be guessed",
          token and len(token) >= 32, len(token or ""))

    code, body, _ = req("/", headers=TUNNEL, cookie=token)
    check("with the cookie, the app is served", code == 200 and b"Neo" in body, code)
    code, _, _ = req("/photos/naaaaaaaaaaaa.jpg", headers=TUNNEL, cookie=token)
    check("photos are reachable once signed in (404 = allowed past the gate)",
          code == 404, code)
    code, _, _ = req("/practice/usage", headers=TUNNEL, cookie=token)
    check("and so is the quota card's route", code == 200, code)

    check("a made-up cookie is not a session",
          req("/", headers=TUNNEL, cookie="x" * 43)[0] == 401)
    check("nor is an empty one",
          req("/", headers=TUNNEL, cookie="")[0] == 401)

    # ------------------------------------------------ the wrong password
    print("\n=== the wrong password ===")
    gate.reset_limits()
    code, tok, _, _ = login("not-the-password", ip="198.51.100.1")
    check("a wrong password does not sign you in", code == 401, code)
    check("and hands out no cookie", tok is None)
    code, _, _, _ = login("", ip="198.51.100.1")
    check("an empty password is refused too", code == 401, code)

    # Guessing has to cost something, or a dictionary word is no protection.
    for i in range(gate.MAX_TRIES + 2):
        login("guess-%d" % i, ip="198.51.100.2")
    code, _, body, _ = login("guess-again", ip="198.51.100.2")
    check("too many wrong tries locks that address out", code == 429, code)
    check("and says so plainly", b"Too many tries" in body)
    code, _, _, _ = login(PASSWORD, ip="198.51.100.2")
    check("even the right password is refused while locked out", code == 429, code)
    code, _, _, _ = login(PASSWORD, ip="203.0.113.9")
    check("but another address is unaffected — one attacker cannot lock you out",
          code == 303, code)

    # ------------------------------------------------------- signing out
    print("\n=== signing out ===")
    gate.reset_limits()
    token = token_of()
    code, _, hdrs = req("/logout", headers=TUNNEL, cookie=token)
    check("logout clears the cookie", "Max-Age=0" in hdrs.get("Set-Cookie", ""))
    check("and the old token stops working",
          req("/", headers=TUNNEL, cookie=token)[0] == 401)

    token = token_of()
    gate.set_password(PASSWORD)
    check("changing the password signs everyone out",
          req("/", headers=TUNNEL, cookie=token)[0] == 401)

    # --------------------------------------- pretending to be the Mac
    # The gate rests on one asymmetry: tunnel traffic carries headers that
    # local traffic does not. If a remote caller could shed them, the whole
    # thing is decorative. cloudflared always sets them -- but the test that
    # matters is that adding them can only ever restrict, never admit.
    print("\n=== pretending to be local ===")
    gate.reset_limits()
    for pretend in ({"CF-Connecting-IP": "203.0.113.7"},
                    {"X-Forwarded-For": "203.0.113.7"},
                    {"CF-Ray": "8f00baa-SIN"},
                    {"CF-IPCountry": "SG"}):
        code, _, _ = req("/", headers=pretend)
        check("a request claiming %s must sign in" % list(pretend)[0],
              code == 401, code)
    check("an empty CF-Connecting-IP is not a way to look local",
          req("/", headers={"CF-Connecting-IP": ""})[0] == 200)

    # ------------------------------------------- what is served at all
    # index.html and the js are the app; serve.py, the config and the tests are
    # its workings. A public site should hand out the first and not the second.
    print("\n=== only the app's own files ===")
    gate.reset_limits()
    token = token_of()
    for p in ("/serve.py", "/gate.py", "/usage.json", "/README.md",
              "/start.sh", "/test/gate-test.py", "/photos/inbox/x.json"):
        code, _, _ = req(p, headers=TUNNEL, cookie=token)
        check("%s is not served even to a signed-in caller" % p, code == 404, code)
    for p in ("/", "/index.html", "/js/core.js", "/css/styles.css"):
        code, _, _ = req(p, headers=TUNNEL, cookie=token)
        check("%s still is" % p, code == 200, code)

    # ------------------------------------------------ the session itself
    print("\n=== sessions ===")
    stale = token_of()
    gate._sessions[stale] = time.time() - 1          # as if a month had passed
    check("an expired session is not accepted",
          req("/", headers=TUNNEL, cookie=stale)[0] == 401)
    check("expired tokens are dropped rather than kept for ever",
          stale not in gate._sessions)

    # Neo runs under launchd with KeepAlive, so it restarts on its own, at times
    # nobody chose. In-memory sessions would mean an iPad being asked for the
    # password again on a Sunday afternoon for no visible reason -- which is why
    # English Coach persists its signing key, and why these are on disk.
    kept = token_of()
    gate._sessions.clear()
    gate._loaded[0] = False                          # as if the server restarted
    check("a session survives Neo restarting",
          req("/", headers=TUNNEL, cookie=kept)[0] == 200)
    check("the session file is 0600 — a token is as good as the password",
          oct(os.stat(gate.SESSIONS).st_mode & 0o777) == "0o600")

    gate.end_session(type("H", (), {"headers": {"Cookie": "%s=%s" % (gate.COOKIE, kept)}})())
    gate._sessions.clear()
    gate._loaded[0] = False
    check("but signing out survives a restart too — it really is revoked",
          req("/", headers=TUNNEL, cookie=kept)[0] == 401)

    a = token_of()
    b = token_of()
    check("two devices get different tokens", a != b)
    check("and both work",
          req("/", headers=TUNNEL, cookie=a)[0] == 200
          and req("/", headers=TUNNEL, cookie=b)[0] == 200)

    # --------------------------------------------- a plaintext password
    # Supported for anyone who would rather type it into the config than run
    # the helper. It must behave identically -- just be worse to leave around.
    print("\n=== a plain password in the config ===")
    with open(gate.CONFIG, "w") as f:
        json.dump({"password": "typed-in-by-hand"}, f)
    gate.reset_limits()
    check("a plaintext password still works", login("typed-in-by-hand")[0] == 303)
    check("and a wrong one still does not", login("nope")[0] == 401)
    gate.set_password(PASSWORD)
    check("setting a hash removes the plaintext",
          "password" not in json.load(open(gate.CONFIG)))

finally:
    httpd.shutdown()
    gate.CONFIG, gate.SESSIONS = real_config, real_sessions
    shutil.rmtree(tmpdir, ignore_errors=True)

print("\n" + ("all %d checks passed" % ran[0] if not fails
              else "%d of %d FAILED: %s" % (len(fails), ran[0], ", ".join(fails))))
sys.exit(1 if fails else 0)
