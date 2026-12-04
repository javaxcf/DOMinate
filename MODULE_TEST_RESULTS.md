# DOMinate v2 — Module Test Results

**Date:** 2026-11-09  
**Target:** SecureChat (localhost:3001) — Stored XSS via chat  
**Hooklet:** PassiveOnly (18067d34)  
**Session:** 84941206

---

## Tested (Passive/Non-Destructive)

| Module | Status | Result Summary |
|--------|--------|----------------|
| `recon/fingerprint` | **OK** | 1.4KB — navigator, screen, webgl, canvas, window |
| `recon/dom_dump` | **OK** | 17KB — full DOM: HTML, forms, links, scripts, meta |
| `recon/storage_dump` | **OK** | 1.8KB — cookies, localStorage, sessionStorage, indexedDB, cacheStorage |
| `recon/resource_enum` | **OK** | 7.5KB — loaded resources via Performance API, timing analysis |
| `creds/cookie_steal` | **OK** | 2.1KB — 10 cookies extracted + localStorage auth tokens |
| `spy/screenshot` | **OK** | 185KB — full page screenshot via DOM cloning |
| `spy/tab_monitor` | **OK** | 407B — tab visibility, focus state, URL, title |
| `cloud/aws_session` | **OK** | 375B — scanned for AWS creds (none found, expected on test target) |
| `cloud/azure_session` | **OK** | 107B — scanned for Azure/MSAL tokens (none found, expected) |
| `cloud/gcp_session` | **OK** | 122B — scanned for GCP tokens (none found, expected) |
| `cloud/slack_dump` | **FAIL** | NetworkError on auth test request (expected — no Slack session) |

**Pass rate: 10/11 (91%)** — slack_dump failed expectedly (no Slack context)

---

## Not Tested (Destructive / Disruptive)

These modules modify the page, download files, intercept traffic, or persist — need individual controlled testing.

| Module | Category | Reason Skipped |
|--------|----------|----------------|
| `recon/port_scan` | recon | Network scanning — slow, generates traffic |
| `recon/app_enum` | recon | Protocol handler probing — may trigger popups |
| `recon/network_map` | recon | WebRTC ICE — may be slow |
| `creds/autofill_grab` | creds | Creates hidden form fields in DOM |
| `creds/form_grabber` | creds | Persistent listener — intercepts form submissions |
| `creds/keylogger` | creds | Persistent listener — captures keystrokes |
| `creds/clipboard_monitor` | creds | Persistent listener — monitors clipboard |
| `spy/screencast` | spy | Periodic screenshots — CPU heavy |
| `spy/dom_watcher` | spy | Persistent MutationObserver |
| `spy/input_mirror` | spy | Persistent listener — all input events |
| `spy/request_intercept` | spy | Monkey-patches fetch/XHR |
| `manipulate/phish_inject` | manipulate | Injects login overlay on page |
| `manipulate/content_swap` | manipulate | Modifies visible DOM content |
| `manipulate/download_drop` | manipulate | Triggers file download (FIXED: now requires explicit args) |
| `manipulate/clipboard_hijack` | manipulate | Replaces clipboard content |
| `network/intranet_spider` | network | Crawls internal URLs — generates traffic |
| `network/websocket_scan` | network | Scans WebSocket endpoints |
| `network/http_proxy` | network | Turns browser into HTTP proxy |
| `persist/sw_install` | persist | Installs Service Worker |
| `persist/cache_poison` | persist | Modifies Cache Storage entries |
| `persist/push_subscribe` | persist | Subscribes to push notifications |
| `spread/link_poison` | spread | Rewrites page links |
| `spread/shared_worker` | spread | Spreads hook via SharedWorker |
| `exfil/beacon` | exfil | Sends data via sendBeacon |
| `exfil/dns_prefetch` | exfil | DNS-based exfiltration |
| `exfil/steganography` | exfil | Hides data in image pixels |
| `exfil/css_leak` | exfil | CSS-based data leak |
| `exfil/webrtc_channel` | exfil | WebRTC data channel exfil |
| `cloud/github_backdoor` | cloud | Creates GitHub PATs (destructive) |
| `cloud/o365_mail` | cloud | Reads O365 mail (needs real session) |

---

## Bugs Fixed This Session

| Bug | Root Cause | Fix |
|-----|-----------|-----|
| `screen is undefined` | `screen` not in runner.js `_ALLOWED_GLOBALS` | Added 16 missing globals |
| Session dies after module error | `anti_debug.js` detects DevTools, calls `shutdown()` | Added debug mode (`config.debug` / `#debug` hash) |
| Cookie steal not in Loot | `handle_result` never copies to Loot table | Added auto-loot for `creds/*`, `spy/*`, `recon/*` modules |
| Loot panel wrong field names | `source_module` instead of `source` | Fixed in Loot.jsx and SessionDetail.jsx |
| Loot category colors missing | `credential`/`recon` not in CATEGORY_COLORS | Added to color map |
| `download_drop` downloads without args | Default generates `update.html` with hook payload | Now requires explicit `url` or `data` arg |
| `phish_inject` redirect kills session | `window.location.href` unloads page + hook | Changed to `window.open()` (newtab mode default) |
| XSS re-executes on re-render | `<img onerror>` fires every render cycle | Use `<script>` with `window.__dom_h` once-guard |
