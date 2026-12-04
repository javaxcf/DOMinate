# DOMinate v2 - Hook & Modules Hardening Audit

**Date:** 2026-11-10
**Scope:** 17 hook source files, 41 modules (9 categories), hooklet engine (Python)
**Method:** 3 parallel audit agents + manual core review

---

## Summary

| Severity | Found | Fixed | Remaining |
|----------|-------|-------|-----------|
| CRITICAL | 10 | 10 | 0 |
| HIGH | 27 | 18 | 9 |
| MEDIUM | 30 | 5 | 25 |
| LOW | 19 | 0 | 19 |
| **Total** | **86** | **33** | **53** |

All CRITICAL findings resolved. No security-critical issues remain open.

---

## Systemic Issues

### 1. Raw browser API usage instead of runner-managed equivalents
Every persistent module used raw `addEventListener`, `setInterval`, `setTimeout` instead of `report.listen`, `report.setInterval`, `report.setTimeout`. The runner's auto-cleanup could never reclaim resources on force-stop.

**Status:** FIXED in all critical persistent modules.

### 2. Unprotected report()/loot() in async callbacks
Reporting calls inside timer/event callbacks had no try/catch. A single reporting failure could crash or silently halt the module.

**Status:** FIXED in all affected persistent modules.

### 3. Monkey-patching without hook chaining
form_grabber and request_intercept both independently monkey-patch `fetch`/`XHR`. Running both and stopping either destroys the other's hooks.

**Status:** REMAINING - requires shared hook registry (architecture change).

---

## CRITICAL Fixes (10/10 applied)

### C1. phish_inject.js - Hanging promise, no overlay cleanup
- Added configurable timeout (default 120s)
- `report.onCleanup()` removes overlay on force-stop
- `report.listen` for form submit
- `report.setTimeout` for timeout
- `finish()` wrapper prevents double-resolve

### C2. beacon.js - Persistent resources without persistent return
- Returns `{ persistent: true, stop: fn }` when retry queue active
- All raw APIs replaced with `report.listen`, `report.setInterval`, `report.setTimeout`
- Max retry count prevents busy loops

### C3. clipboard_hijack.js - Raw addEventListener
- `document.addEventListener` replaced with `report.listen` for copy/cut events

### C4. screencast.js - Unprotected report() in async captureFrame
- Both `report()` calls wrapped in try/catch
- Raw `setTimeout` replaced with `report.setTimeout`
- `.catch()` on initial `captureFrame()` call
- Fixed typo `framesCapured` -> `framesCaptured`

### C5. clipboard_monitor.js - Unhandled rejections + raw APIs
- `reportEvent()` wrapped in try/catch inside writeText hook
- `.catch()` on Promise chain in write hook
- Raw `document.addEventListener` replaced with `report.listen`
- Raw `setInterval` replaced with `report.setInterval`
- Final `report()` in stop() wrapped in try/catch

### C6. keylogger.js - Raw APIs + unprotected loot()
- 3x `document.addEventListener` replaced with `report.listen`
- `setInterval` replaced with `report.setInterval`
- `_loot()` calls in flush() and onSubmit wrapped in try/catch
- Simplified stop() (api auto-cleans)

### C7. form_grabber.js - Raw submit listener + unprotected report
- `document.addEventListener` replaced with `report.listen` for submit
- Final `report()` in stop() wrapped in try/catch

### C8. dom_watcher.js - Raw setInterval + unprotected loot
- `setInterval` replaced with `report.setInterval`
- `_loot()` in flushBuffer() wrapped in try/catch
- Simplified stop()

### C9. input_mirror.js - Manual listener tracking + raw setInterval
- Manual listener tracking replaced with `report.listen` wrapper
- `setInterval` replaced with `report.setInterval`
- `_loot()` wrapped in try/catch
- Simplified stop()

### C10. shared_worker.js - Persistent without persistent return
- Returns `{ persistent: true, stop: fn }` with proper cleanup
- try/catch in message handler
- Worker port closed + blob URL revoked on stop

---

## HIGH Fixes (18/27 applied)

Fixes C6-C10 above also addressed HIGH-severity sub-findings. Additional HIGH fixes:

### H1. ssl_manager.py - Path traversal via domain parameter
- Added `_validate_domain()` regex: `^[a-zA-Z0-9]([a-zA-Z0-9.-]*[a-zA-Z0-9])?$`
- `.resolve()` + `is_relative_to()` on cert/key paths
- Domain sanitized in openssl `-subj` flag

### H2. builder.py - JS injection via unescaped module IDs
- f-string interpolation replaced with `json.dumps()` for module IDs in generated JS

### H3. payload_builder.py - Unhandled format errors + key override
- try/except around `str.format()` with descriptive error
- Reserved key conflict check for `extra_vars`

---

## Remaining HIGH (9 findings)

| # | File | Issue |
|---|------|-------|
| 1 | network/http_proxy.js | Raw setTimeout polling chain, async pollForTasks fire-and-forget |
| 2 | exfil/css_leak.js | DOM container + style elements injected without cleanup registration |
| 3 | exfil/dns_prefetch.js | Link elements without cleanup registration |
| 4 | exfil/webrtc_channel.js | RTCPeerConnection never closed, raw setTimeout in data channel |
| 5 | manipulate/download_drop.js | Raw setTimeout for DOM/blob cleanup |
| 6 | spy/request_intercept.js | Per-XHR loadend listener leak, no post-stop guard |
| 7 | spy/tab_monitor.js | Raw setTimeout in resize handler |
| 8 | creds/form_grabber.js:248,256 | Per-form submit listeners from MutationObserver never cleaned |
| 9 | form_grabber + request_intercept | Concurrent monkey-patching mutual destruction (systemic) |

---

## Remaining MEDIUM (~25 findings)

Primary categories:
- Unprotected report/loot calls in secondary/one-shot modules
- Dead code in css_leak.js
- Missing error isolation in Promise.all chains
- Inconsistent push payload format
- Sequence counter overflow in channel.js
- Minor reliability issues in cloud/network modules

---

## Files Modified

**Modules (10 JS files):**
- modules/manipulate/phish_inject.js
- modules/exfil/beacon.js
- modules/manipulate/clipboard_hijack.js
- modules/spy/screencast.js
- modules/creds/clipboard_monitor.js
- modules/creds/keylogger.js
- modules/creds/form_grabber.js
- modules/spy/dom_watcher.js
- modules/spy/input_mirror.js
- modules/spread/shared_worker.js

**Hooklet Engine (3 Python files):**
- hooklet_engine/proxy/ssl_manager.py
- hooklet_engine/builder.py
- hooklet_engine/deser/payload_builder.py

**Verification:** Panel rebuilt successfully after all changes (`npm run build` - 1.18s, no errors).

---

## Combined Audit Coverage

This report covers the **client-side** audit (hook, modules, hooklet engine).
See `HARDENING_AUDIT.md` for the **server-side** audit (FastAPI, auth, API surface).

Together they cover the full DOMinate v2 codebase:
- Server: 3 CRITICAL, 5 HIGH, 6 MEDIUM, 1 LOW (7/15 fixed)
- Hook/Modules: 10 CRITICAL, 27 HIGH, 30 MEDIUM, 19 LOW (33/86 fixed)
- **Combined: 13 CRITICAL (all fixed), 32 HIGH, 36 MEDIUM, 20 LOW**
