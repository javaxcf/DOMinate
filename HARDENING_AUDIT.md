# DOMinate v2 — Server Hardening Audit

**Date:** 2026-11-10  
**Scope:** All server Python code (`server/`, `delivery/builders/`), models, and API surface  
**Auditor:** Automated code review  

### Fixes Applied

| Finding | Status |
|---------|--------|
| C1 — HTTP session hijack | **FIXED** — resume_token verification added to `hook_comms._do_checkin()` |
| C2 — Path traversal in hook_comms | **FIXED** — `is_relative_to()` check added |
| C3 — Secret key file permissions | **FIXED** — `chmod 0o600` after creation |
| H3 — C2 URL leak | **FIXED** — removed from public path list (requires auth now) |
| H4 — Error message leaks | **FIXED** — all 8 builder + 2 hooklet + 1 module endpoints sanitized |
| H5 — SSE connection limits | **FIXED** — 3/session, 500 global cap |
| M3 — Default creds in stdout | **FIXED** — removed from `run.py` output |
| H1 — SSRF DNS rebinding | **NOT FIXED** — requires httpx transport-level changes |
| H2 — /collect rate limiting | **NOT FIXED** — needs slowapi or similar dependency |


---

## CRITICAL (3 findings)

### C1 — HTTP Alt-Comms Session Hijack (No Resume Token Verification)

**File:** `server/api/hook_comms.py:137-185` (`_do_checkin()`)  
**Impact:** Any attacker who knows a session UUID can hijack the session and receive its AES-256 key in plaintext.

The HTTP alt-comms `_do_checkin()` allows session resume with **only a session_id** — no `resume_token` is required. Compare with the WebSocket handler (`ws_handler.handle_checkin()` line 164-179) which properly requires and verifies an HMAC-SHA256 resume token.

**Attack:** `POST /api/hook/msg` with `{"type": "checkin", "session_id": "<target>"}` → server returns `{"key": "<AES-256 base64>"}`. The attacker now has the session key and can:
- Decrypt all pending tasks (which contain module source code)
- Submit fake results/loot
- Impersonate the hooked browser

**Fix:**
```python
# In _do_checkin(), add resume_token verification (like ws_handler does):
resume_token = data.get("resume_token")
if resume_sid:
    if not resume_token:
        raise HTTPException(status_code=403, detail="Resume token required")
    async with AsyncSessionLocal() as db:
        existing = await _sm.get_session(db, resume_sid)
    if existing and existing.get("metadata_", {}).get("session_key"):
        key_b64 = existing["metadata_"]["session_key"]
        session_key = base64.b64decode(key_b64)
        if not verify_resume_token(resume_sid, session_key, resume_token):
            raise HTTPException(status_code=403, detail="Invalid resume token")
        # ... proceed with resume
```

---

### C2 — Path Traversal in hook_comms Module Loader

**File:** `server/api/hook_comms.py:53-59` (`_load_module_code()`)  
**Impact:** Arbitrary file read from disk as the server process user.

The `_load_module_code()` in hook_comms **has no path traversal protection**:
```python
def _load_module_code(module_name: str) -> str | None:
    js_path = MODULES_DIR / f"{module_name}.js"
    if js_path.exists():
        return js_path.read_text(encoding="utf-8")
    for p in MODULES_DIR.rglob(f"{module_name}.js"):
        return p.read_text(encoding="utf-8")
```

Compare with `ws_handler._load_module_code()` (line 400-410) which correctly checks `is_relative_to()`.

**Attack:** An operator creates a task with `module_name: "../../server/data/.secret_key"` — when delivered via HTTP alt-comms poll, the server reads the secret key file and sends it to the hook.

While this requires operator-level access to create the task, it breaks the sandboxing boundary — operators should only be able to load modules from the modules directory.

**Fix:**
```python
def _load_module_code(module_name: str) -> str | None:
    js_path = MODULES_DIR / f"{module_name}.js"
    if not js_path.resolve().is_relative_to(MODULES_DIR.resolve()):
        logger.warning("Path traversal attempt blocked: %s", module_name)
        return None
    if js_path.exists():
        return js_path.read_text(encoding="utf-8")
    for p in MODULES_DIR.rglob(f"{module_name}.js"):
        return p.read_text(encoding="utf-8")
    return None
```

---

### C3 — Secret Key File Created World-Readable

**File:** `server/config.py:20-28` (`_load_or_create_secret()`)  
**Impact:** JWT signing key readable by any local user, enabling authentication bypass.

```python
def _load_or_create_secret() -> str:
    key_file = PROJECT_ROOT / "server" / "data" / ".secret_key"
    if key_file.exists():
        return key_file.read_text().strip()
    key = secrets.token_hex(32)
    key_file.parent.mkdir(parents=True, exist_ok=True)
    key_file.write_text(key)  # ← no chmod, default umask applies
    return key
```

**Fix:**
```python
import stat
key_file.write_text(key)
key_file.chmod(stat.S_IRUSR | stat.S_IWUSR)  # 0o600
```

---

## HIGH (5 findings)

### H1 — SSRF Bypass via DNS Rebinding / TOCTOU

**File:** `server/api/builders.py:60-74` (`_validate_target_url()`)  
**Impact:** Phishing builder can be used to reach internal services despite the IP validation.

The check resolves the hostname and validates the IP. But between the check and the actual `httpx` request in `PhishingBuilder.clone_page()`, the DNS record can change (DNS rebinding). Also, multi-homed hosts may resolve to a public IP for the check and an internal IP for the request.

**Fix:** Use httpx's `transport` with a custom resolver that pins the resolved IP, or resolve once and use the IP directly for the request. Alternatively, use httpx's `extensions` to intercept the connection and validate at connect time.

---

### H2 — `/collect` Endpoint Has No Rate Limiting or Size Limit

**File:** `server/api/collect.py:32-70`  
**Impact:** Unauthenticated endpoint open to the internet. An attacker can flood it to fill the database/disk.

The `/collect` endpoint accepts arbitrary JSON from any origin, with no:
- Rate limiting
- Request size limit
- Duplicate detection
- IP throttling

**Fix:** Add rate limiting (e.g., slowapi), request body size limit, and optionally a nonce/token that the delivery payloads embed.

---

### H3 — `/api/v1/config/c2-url` Leaks Server Internal Address

**File:** `server/main.py:47-51, 274-277`  
**Impact:** Unauthenticated endpoint reveals the C2 server's LAN IP and port.

The endpoint is in `_PUBLIC_PATHS_EXACT` and calls `get_c2_url()` which can return the server's private IP (from `socket.connect(("8.8.8.8", 80))`).

**Fix:** Require authentication, or only return the configured `EXTERNAL_URL` (never the auto-detected LAN IP).

---

### H4 — Error Messages Expose Internal Details

**Files:** `server/api/builders.py:129`, `server/api/hooklets.py:238`, `server/api/modules.py:113`, others  
**Impact:** Stack traces and internal paths leaked to API clients.

Examples:
- `raise HTTPException(500, f"Build failed: {exc}")` — exposes Python exception details
- `raise HTTPException(status_code=500, detail=str(exc))` — same pattern

**Fix:** Log the exception server-side, return a generic error message to the client:
```python
logger.exception("Build failed")
raise HTTPException(500, "Internal server error")
```

---

### H5 — SSE Endpoint Has No Connection Limits

**File:** `server/api/hook_comms.py:273-328`  
**Impact:** Resource exhaustion — an attacker can open unlimited SSE connections per session or globally.

Each SSE connection creates an `asyncio.Queue` and enters an infinite loop with `asyncio.sleep(5)`. There's no:
- Max connections per session
- Max total SSE connections
- Idle timeout
- Authentication beyond session_id presence in `_http_keys`

**Fix:** Cap SSE connections per session (e.g., 3) and globally (e.g., 1000). Add an idle timeout.

---

## MEDIUM (6 findings)

### M1 — `verify=False` on Auto-Generate Analysis Request

**File:** `server/api/hooklets.py:502-503`  
**Impact:** MITM can inject malicious analysis data into the auto-generate scan.

```python
async with httpx.AsyncClient(follow_redirects=True, timeout=15, verify=False) as client:
```

For the phishing builder (`delivery/builders/phishing.py:29`) this is somewhat expected (cloning sites with self-signed certs). But for the auto-generate analysis that informs module selection, it means a MITM could influence which modules get suggested/built.

**Fix:** Default to `verify=True` for auto-generate. Accept `verify=False` only as an explicit option.

---

### M2 — Module Creation Can Overwrite Built-in Modules

**File:** `server/api/modules.py:128-146`  
**Impact:** Operator can overwrite built-in modules (e.g., `creds/cookie_steal.js`).

The `create_module` endpoint creates/overwrites any module file if the category/name passes the regex check. There's no distinction between built-in and custom modules.

**Fix:** Either disallow overwriting existing files without a `force` flag, or maintain a separate `custom_modules` directory.

---

### M3 — Default Credentials Printed to Stdout on Every Start

**File:** `run.py:20`  
**Impact:** Credentials visible in process output, log aggregators, tmux scrollback.

```python
print(f"  Default user: java / mudar@123 (change on first login)\n")
```

**Fix:** Only print this on first run (when the user is actually created), not on every restart.

---

### M4 — Proxy Hooklet Binds to 0.0.0.0

**File:** `server/core/hooklet_deployer.py:69`  
**Impact:** Deployed proxy hooklets listen on all interfaces, potentially exposing them to unintended networks.

```python
server_config = uvicorn.Config(
    app=proxy.app,
    host="0.0.0.0",  # ← should use settings.HOST or a configurable bind
    port=port,
)
```

**Fix:** Use `settings.HOST` or make the bind address configurable per hooklet.

---

### M5 — In-Memory Login Rate Limiting

**File:** `server/api/auth.py:25-26`  
**Impact:** Rate limiting resets on server restart and doesn't work behind load balancers.

The `_login_attempts` dict is in-memory. For a single-process C2 this is acceptable, but:
- Restarting the server clears all rate limit state
- `time.monotonic()` resets on reboot

**Fix:** Acceptable for current deployment model. Document the limitation.

---

### M6 — Hooklet Payload Endpoint Has No Access Control

**File:** `server/api/hooklets.py:335-355` + `server/main.py:82-83`  
**Impact:** Anyone who knows a hooklet UUID can download its compiled payload.

The `/api/v1/hooklets/{id}/payload` path is explicitly excluded from auth in the middleware:
```python
if path.startswith("/api/v1/hooklets/") and path.endswith("/payload"):
    await self.app(scope, receive, send)
    return
```

This is by design (hooks need to fetch it without auth), but means enumeration or a leaked UUID exposes the full implant JS including all embedded module code.

**Fix:** Consider adding a short-lived signed token or one-time download token instead of UUIDv4 secrecy.

---

## LOW (2 findings)

### L1 — CORS Allows Localhost Origins Only

**File:** `server/config.py:54-57`  
**Impact:** If deployed to a remote host, the panel won't work unless `ALLOWED_ORIGINS` is updated.

```python
ALLOWED_ORIGINS: list[str] = [
    "http://localhost:3000",
    "http://localhost:8443",
]
```

Not a vulnerability, but a deployment footgun. Consider auto-adding the `EXTERNAL_URL` origin.

---

### L2 — `hmac.new()` Typo in `compute_resume_token()`

**File:** `server/core/crypto.py:86`  
**Impact:** Bug — will raise `AttributeError` at runtime.

```python
return hmac.new(session_key, session_id.encode("utf-8"), hashlib.sha256).hexdigest()
```

Should be `hmac.HMAC(...)` or the function-form `hmac.new(...)`. Wait — `hmac.new` is actually the correct function name in Python's hmac module. Let me re-check... Yes, `hmac.new()` is correct. This is fine.

**RETRACTED** — `hmac.new()` is valid Python.

---

## Summary

| Severity | Count | Key Issues |
|----------|-------|------------|
| **CRITICAL** | 3 | Session hijack, path traversal, secret key permissions |
| **HIGH** | 5 | SSRF bypass, no rate limiting on /collect, C2 address leak, error info leak, SSE exhaustion |
| **MEDIUM** | 6 | TLS verification, module overwrite, default creds in output, proxy bind, rate limit memory, payload access |
| **LOW** | 1 | CORS config |

## Recommended Fix Priority

1. **C1** — HTTP session hijack (add resume_token verification) — **immediate**
2. **C2** — Path traversal in hook_comms module loader — **immediate**
3. **C3** — Secret key file permissions — **quick fix**
4. **H1** — SSRF DNS rebinding — **next sprint**
5. **H2** — `/collect` rate limiting — **next sprint**
6. **H3** — C2 URL leak — **quick fix**
7. **H4** — Error message sanitization — **batch fix**
