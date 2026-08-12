#!/usr/bin/env python3
"""The password gate that makes Neo safe to put on a public domain.

Neo runs on this Mac bound to 127.0.0.1 and is reached from outside through a
Cloudflare tunnel, which connects to that same loopback address. So every
request arrives from 127.0.0.1 and the source address says nothing about who
sent it. What does say something is the header cloudflared adds to everything it
forwards: `CF-Connecting-IP`. A request carrying it came from the internet; a
request from 127.0.0.1 without it came from this Mac.

That asymmetry is the whole design, and it only holds because the server binds
loopback: nothing on the LAN can reach it at all, so the two cases above are the
only two that exist. Forging the header can only make a caller *more* restricted,
never less.

Everything is behind the gate -- the pages, the photos, /tts, every POST route.
The exceptions are the login page and its form, which have to be reachable to be
useful, and requests from this Mac itself, which is how a six-year-old uses it
without being asked for a password he does not have.

**It fails closed.** With no password set, a request from the internet gets a
page saying how to set one, never the app. Turning the tunnel on before setting
a password is the obvious way to end up accidentally publishing a child's
photos, so that order is made impossible rather than merely discouraged.

The password itself is never stored, and never passes through anyone's hands but
the owner's: `python3 serve.py --set-password` prompts without echoing and keeps
a PBKDF2-SHA256 hash with a random salt.
"""

import os
import re
import json
import time
import hmac
import base64
import hashlib
import secrets
import threading

#: Where the hash lives: the same private file as Neo's Azure key, which is
#: already mode 600 and already outside the directory the server serves.
CONFIG = os.path.join(os.path.expanduser("~"), ".neo_speech.json")

#: PBKDF2 cost. Roughly 100ms on this Mac -- unnoticeable on a login, and it
#: multiplies the cost of guessing offline by the same factor.
ITERATIONS = 200_000
SALT_BYTES = 16

#: A session lasts a month so an iPad is not asked every evening, and it
#: survives a restart of the server.
#:
#: English Coach persists its Flask signing key for exactly this reason -- "so
#: restarting the server (or the launchd service) doesn't invalidate every
#: session". That matters more here than it looks: Neo runs under launchd with
#: KeepAlive, so it restarts on its own, at times nobody chose. In-memory
#: sessions would mean being asked for the password again on a Sunday afternoon
#: for no reason a child or a parent could see.
#:
#: Kept as a file of tokens rather than a signing key, so that signing out
#: really does revoke that device rather than merely dropping its cookie.
SESSION_TTL = 30 * 24 * 3600
COOKIE = "neo_session"
SESSIONS = os.path.join(os.path.expanduser("~"), ".neo_sessions.json")

#: Guessing defence. Ten wrong tries from one address buys a fifteen-minute
#: lockout; the counter is per-address so one attacker cannot lock the owner
#: out, and a global cap catches an attacker spread across many addresses.
MAX_TRIES = 10
LOCKOUT = 15 * 60
GLOBAL_TRIES = 60
GLOBAL_WINDOW = 15 * 60

_lock = threading.Lock()
_sessions = {}          # token -> expires_at
_fails = {}             # ip -> [count, first_seen]
_global = []            # timestamps of recent failures, any address


# --------------------------------------------------------------- the password
def _read_config():
    try:
        with open(CONFIG, encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def hash_password(password, salt=None, iterations=ITERATIONS):
    salt = salt or secrets.token_bytes(SALT_BYTES)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iterations)
    return "pbkdf2_sha256$%d$%s$%s" % (
        iterations, base64.b64encode(salt).decode(), base64.b64encode(dk).decode())


def verify_password(password, stored):
    """Constant-time check against a stored hash.

    A plain string is accepted too, for anyone who would rather type the
    password straight into the config file than run the helper. It is compared
    the same way; it is simply worse to leave lying around.
    """
    if not stored or not password:
        return False
    if not stored.startswith("pbkdf2_sha256$"):
        return hmac.compare_digest(str(stored), password)
    try:
        _, iters, salt_b64, dk_b64 = stored.split("$", 3)
        salt = base64.b64decode(salt_b64)
        want = base64.b64decode(dk_b64)
    except (ValueError, TypeError):
        return False
    got = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, int(iters))
    return hmac.compare_digest(got, want)


def stored_password():
    cfg = _read_config()
    return str(cfg.get("password_hash") or cfg.get("password") or "")


def have_password():
    return bool(stored_password())


def set_password(password):
    """Write the hash into the config, leaving every other setting alone."""
    if len(password) < 8:
        raise ValueError("Use at least 8 characters.")
    cfg = _read_config()
    cfg.pop("password", None)                  # never leave a plaintext one behind
    cfg["password_hash"] = hash_password(password)
    tmp = CONFIG + ".tmp"
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(cfg, f, indent=2)
        f.write("\n")
    os.replace(tmp, CONFIG)
    os.chmod(CONFIG, 0o600)
    clear_sessions()                           # a new password ends old sessions


# ---------------------------------------------------------------- who is this
def from_internet(handler):
    """True when the request came through the tunnel rather than from this Mac.

    Two things must both hold for a request to count as local: it arrived from
    the loopback address, and it carries none of the headers cloudflared stamps
    on what it forwards. The server binds loopback, so those are the only two
    origins a request can have.
    """
    for h in ("CF-Connecting-IP", "CF-Ray", "X-Forwarded-For", "CF-IPCountry"):
        if handler.headers.get(h):
            return True
    try:
        return handler.client_address[0] not in ("127.0.0.1", "::1")
    except (AttributeError, IndexError):
        return True                            # cannot tell => treat as remote


def caller_ip(handler):
    ip = (handler.headers.get("CF-Connecting-IP") or "").strip()
    if ip and len(ip) <= 45:
        return ip
    try:
        return handler.client_address[0]
    except (AttributeError, IndexError):
        return "?"


# ------------------------------------------------------------------ sessions
_loaded = [False]


def _prune(now):
    for tok, exp in list(_sessions.items()):
        if exp <= now:
            _sessions.pop(tok, None)


def _load_sessions():
    """Read the saved tokens once, on first use. A missing or unreadable file
    just means nobody is signed in -- never a reason to fail to start."""
    if _loaded[0]:
        return
    _loaded[0] = True
    try:
        with open(SESSIONS, encoding="utf-8") as f:
            data = json.load(f)
        if isinstance(data, dict):
            now = time.time()
            for tok, exp in data.items():
                if isinstance(tok, str) and isinstance(exp, (int, float)) and exp > now:
                    _sessions[tok] = float(exp)
    except (OSError, ValueError):
        pass


def _save_sessions():
    """Best effort, and 0600: these tokens are as good as the password."""
    try:
        tmp = SESSIONS + ".tmp"
        fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(_sessions, f)
        os.replace(tmp, SESSIONS)
    except OSError:
        pass                                   # a full disk must not break login


def new_session():
    now = time.time()
    tok = secrets.token_urlsafe(32)
    with _lock:
        _load_sessions()
        _prune(now)
        _sessions[tok] = now + SESSION_TTL
        _save_sessions()
    return tok


def valid_session(handler):
    raw = handler.headers.get("Cookie") or ""
    for part in raw.split(";"):
        name, _, value = part.strip().partition("=")
        if name != COOKIE or not value:
            continue
        now = time.time()
        with _lock:
            _load_sessions()
            exp = _sessions.get(value)
            if exp and exp > now:
                return True
            if exp:
                _sessions.pop(value, None)
                _save_sessions()
    return False


def end_session(handler):
    raw = handler.headers.get("Cookie") or ""
    for part in raw.split(";"):
        name, _, value = part.strip().partition("=")
        if name == COOKIE and value:
            with _lock:
                _load_sessions()
                if _sessions.pop(value, None) is not None:
                    _save_sessions()


def clear_sessions():
    with _lock:
        _loaded[0] = True
        _sessions.clear()
        _save_sessions()


# -------------------------------------------------------------- rate limiting
def locked_out(ip):
    """(is locked, seconds left). Checked before the password is even looked at."""
    now = time.time()
    with _lock:
        _global[:] = [t for t in _global if now - t < GLOBAL_WINDOW]
        if len(_global) >= GLOBAL_TRIES:
            return True, int(GLOBAL_WINDOW - (now - _global[0])) + 1
        count, first = _fails.get(ip, (0, now))
        if now - first > LOCKOUT:
            _fails.pop(ip, None)
            return False, 0
        if count >= MAX_TRIES:
            return True, int(LOCKOUT - (now - first)) + 1
    return False, 0


def note_failure(ip):
    now = time.time()
    with _lock:
        count, first = _fails.get(ip, (0, now))
        if now - first > LOCKOUT:
            count, first = 0, now
        _fails[ip] = (count + 1, first)
        _global.append(now)


def note_success(ip):
    with _lock:
        _fails.pop(ip, None)


def reset_limits():
    """For the tests, and for a restart."""
    with _lock:
        _fails.clear()
        _global[:] = []


# ------------------------------------------------------------------ the pages
def _page(title, body, status_note=""):
    return """<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>%s</title><style>
:root{color-scheme:light}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:flex;align-items:center;
 justify-content:center;padding:24px;font:16px/1.5 -apple-system,BlinkMacSystemFont,
 "Segoe UI",system-ui,sans-serif;color:#2b2340;
 background:linear-gradient(160deg,#ffe9c7,#e7f0ff 45%%,#ffe4ef)}
.box{background:#fff;border-radius:26px;padding:34px 30px;max-width:380px;width:100%%;
 box-shadow:0 18px 44px rgba(90,60,140,.18);text-align:center}
.fox{font-size:60px;line-height:1}
h1{font-size:25px;margin:8px 0 2px;font-weight:800}
p{color:#6b6382;font-size:14px;font-weight:600;margin:0 0 20px}
input{width:100%%;padding:14px 16px;font:inherit;font-weight:700;
 border:3px solid #efe9fb;border-radius:16px;background:#fbf9ff;margin-bottom:12px}
input:focus{outline:none;border-color:#b388ff}
button{width:100%%;padding:14px;font:inherit;font-size:17px;font-weight:800;color:#fff;
 border:0;border-radius:16px;cursor:pointer;
 background:linear-gradient(150deg,#8b5cf6,#6d3fd4)}
.note{margin:16px 0 0;font-size:13px;color:#ff5d73;font-weight:700}
code{background:#f4f0fb;padding:3px 7px;border-radius:8px;font-size:13px;
 word-break:break-all;display:inline-block}
</style></head><body><div class="box">%s%s</div></body></html>""" % (
        title, body,
        ('<p class="note">%s</p>' % status_note) if status_note else "")


def login_page(note="", nxt="/"):
    return _page("Neo · sign in", """
<div class="fox">🦊</div>
<h1>Neo</h1>
<p>English Adventure · 英语大冒险</p>
<form method="POST" action="/login">
  <input type="hidden" name="next" value="%s">
  <input type="password" name="password" placeholder="Password 密码"
         autocomplete="current-password" autofocus required>
  <button type="submit">Let me in</button>
</form>""" % re.sub(r"[^A-Za-z0-9/_#?=&.-]", "", nxt)[:120], note)


def no_password_page():
    """Shown to the internet when no password has been set.

    The app is never shown in this state. Somebody who reaches this page learns
    only that a Neo lives here and that it is not open -- and the owner, who is
    the one likely to hit it, gets told exactly what to run.
    """
    return _page("Neo · not set up", """
<div class="fox">🔒</div>
<h1>Not open yet</h1>
<p>Neo is running, but no password has been set — so it will not serve anything
from the internet.</p>
<p>On the Mac that runs it:</p>
<p><code>python3 ~/Desktop/Neo/serve.py --set-password</code></p>""")
