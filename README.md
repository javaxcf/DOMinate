# DOMinate v2

A modern browser post-exploitation framework for authorized security engagements. Inspired by BeEF, rebuilt from scratch with a modern stack and operational capabilities.

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    Operator Panel                        │
│              React + Vite + Tailwind CSS                 │
│           14 views · real-time WebSocket                 │
└──────────────────────┬──────────────────────────────────┘
                       │ WSS
┌──────────────────────┴──────────────────────────────────┐
│                     C2 Server                            │
│        FastAPI · SQLAlchemy · aiosqlite · JWT            │
│    WebSocket dual-pool (hooks + panel) · REST API        │
└──────┬────────────────┬────────────────┬────────────────┘
       │                │                │
┌──────┴──────┐  ┌──────┴──────┐  ┌──────┴──────┐
│ Hook Engine │  │  Hooklet    │  │  Delivery   │
│ Vanilla JS  │  │  Engine     │  │  Engine     │
│ bootstrap → │  │  Builder +  │  │  8 builders │
│ hook → run  │  │  Proxy MITM │  │  phish/xss/ │
│ → channel   │  │  + encoders │  │  smuggle/…  │
└─────────────┘  └─────────────┘  └─────────────┘
```

## Features

- **41 modules** across 9 categories: recon, credentials, exfiltration, manipulation, surveillance, network, cloud, persistence, spread
- **Hooklet Engine** — compiles hook + selected modules into a single obfuscated JS payload (3 obfuscation levels)
- **Proxy Hooklets** — reverse proxy MITM (evilginx-style), auto-injects hook, captures credentials/tokens. Templates: GitHub, Microsoft 365, Okta, AWS, Slack, Jira, Citrix, Generic
- **Delivery Engine** — 8 delivery builders: Phishing, XSS Payload, SVG Payload, QR Code, HTML Smuggling, Redirect Chain, Watering Hole, Browser-in-Browser
- **Auto Hooklet Builder** — analyzes target URL (forms, CSP, WAF, frameworks), suggests modules, generates optimized hooklet
- **Evasion Engine** — anti-debug, anti-sandbox, DOM blending (framework-aware decoys), crypto-random jitter
- **Persistence** — Service Worker, cache poisoning, push notification re-hook
- **Communication** — WebSocket primary, with SSE/XHR/DNS-exfil/WebRTC fallback channels
- **Encrypted C2** — AES-GCM encrypted WebSocket traffic with per-session keys

## Modules

| Category | Modules |
|----------|---------|
| **Recon** (7) | fingerprint, dom_dump, storage_dump, app_enum, resource_enum, port_scan, network_map |
| **Credentials** (5) | cookie_steal, keylogger, form_grabber, clipboard_monitor, autofill_grab |
| **Exfiltration** (5) | beacon, dns_prefetch, css_leak, steganography, webrtc_channel |
| **Manipulation** (4) | content_swap, phish_inject, clipboard_hijack, download_drop |
| **Surveillance** (7) | screenshot, screencast, webcam, tab_monitor, input_mirror, dom_watcher, request_intercept |
| **Network** (3) | port_scan, intranet_spider, http_proxy, websocket_scan |
| **Cloud** (6) | aws_session, azure_session, gcp_session, o365_mail, github_backdoor, slack_dump |
| **Persistence** (3) | sw_install, cache_poison, push_subscribe |
| **Spread** (2) | link_poison, shared_worker |

## Quick Start

### Requirements

- Python 3.10+
- Node.js 18+
- pip packages: `pip install -r server/requirements.txt`
- npm packages: `cd panel && npm install`

### Run

```bash
# Start both C2 server and panel
./start.sh

# Or run separately:
python3 run.py          # C2 on :8443
cd panel && npm run dev # Panel on :3000
```

Default credentials: `java` / `mudar@123`

### Panel

The operator panel is accessible at `http://localhost:3000/panel/` and provides:

- **Dashboard** — live session feed, stats
- **Sessions** — connected browsers, detailed fingerprint
- **Modules** — browse/execute 41+ modules
- **Hooklets** — create, manage, deploy hooklets
- **Auto Builder** — target analysis + optimized hooklet generation
- **Listeners** — reverse proxy MITM deployment
- **Loot** — collected credentials, tokens, screenshots, data
- **Network** — discovered hosts, ports, services
- **Builder** — delivery payload generation
- **Docs** — built-in documentation

## Project Structure

```
.
├── run.py                     # Launcher
├── start.sh                   # Start C2 + Panel
├── server/                    # C2 Server (FastAPI)
│   ├── main.py                # App entry, routes, middleware
│   ├── config.py              # Settings (env-based)
│   ├── api/                   # REST + WS endpoints
│   │   ├── auth.py            # JWT authentication
│   │   ├── sessions.py        # Session management
│   │   ├── hooklets.py        # Hooklet CRUD + auto-generate
│   │   ├── hook_comms.py      # WebSocket hook communication
│   │   ├── tasks.py           # Task queue API
│   │   ├── loot.py            # Loot retrieval
│   │   ├── modules.py         # Module listing
│   │   ├── builders.py        # Delivery builder API
│   │   └── collect.py         # Data collection endpoint
│   ├── core/                  # Business logic
│   │   ├── ws_handler.py      # WebSocket handler (hooks + panel)
│   │   ├── session_manager.py # Session tracking
│   │   ├── task_queue.py      # Async task queue
│   │   ├── hooklet_deployer.py# Hooklet deployment
│   │   ├── crypto.py          # AES-GCM encryption
│   │   └── auth.py            # Auth helpers
│   ├── models/                # SQLAlchemy models
│   └── data/                  # Runtime data (DB, loot)
├── hook/                      # Hook Engine (Vanilla JS)
│   ├── src/
│   │   ├── bootstrap.js       # Initial loader
│   │   ├── hook.js            # Core hook + session mgmt
│   │   ├── runner.js          # Module execution engine
│   │   ├── comms/             # Communication channels
│   │   │   ├── channel.js     # Channel abstraction
│   │   │   ├── websocket.js   # Primary WS channel
│   │   │   ├── sse.js         # SSE fallback
│   │   │   ├── xhr_poll.js    # XHR polling fallback
│   │   │   ├── webrtc.js      # WebRTC data channel
│   │   │   └── dns_exfil.js   # DNS exfiltration
│   │   ├── evasion/           # Evasion modules
│   │   │   ├── anti_debug.js
│   │   │   ├── anti_sandbox.js
│   │   │   ├── dom_blend.js
│   │   │   └── jitter.js
│   │   └── persistence/       # Persistence mechanisms
│   │       ├── service_worker.js
│   │       ├── cache_poison.js
│   │       ├── push_notif.js
│   │       └── storage.js
│   └── build/
│       └── compiler.js        # Hook compiler
├── hooklet_engine/            # Hooklet Engine (Python)
│   ├── builder.py             # Hooklet compiler + obfuscator
│   ├── proxy/                 # Reverse proxy MITM
│   │   ├── reverse_proxy.py   # Core proxy
│   │   ├── credential_sniffer.py
│   │   ├── header_stripper.py
│   │   ├── response_injector.py
│   │   ├── ssl_manager.py
│   │   └── token_extractor.py
│   ├── encoders/              # Payload encoders (7 types)
│   ├── generators/            # Auto-hooklet, CSP analyzer, WAF detector, XSS fuzzer
│   ├── hooklets/              # Loader + validator
│   └── deser/                 # Deserialization gadget engine
├── hooklets/                  # Hooklet YAML templates
│   ├── proxy/                 # Proxy templates (GitHub, M365, Okta, AWS, etc.)
│   ├── xss/                   # XSS hooklets
│   ├── injection/             # Injection hooklets
│   ├── phishing/              # Phishing hooklets
│   └── community/             # Community template
├── modules/                   # Attack modules (JS)
│   ├── recon/                 # 7 modules
│   ├── creds/                 # 5 modules
│   ├── exfil/                 # 5 modules
│   ├── manipulate/            # 4 modules
│   ├── spy/                   # 7 modules
│   ├── network/               # 3 modules
│   ├── cloud/                 # 6 modules
│   ├── persist/               # 3 modules
│   └── spread/                # 2 modules
├── delivery/                  # Delivery Engine
│   └── builders/              # 8 delivery builders
├── panel/                     # Operator Panel (React)
│   ├── src/
│   │   ├── App.jsx            # Main app + routing
│   │   ├── api.js             # API client
│   │   ├── views/             # 14 views
│   │   ├── components/        # Shared components
│   │   └── ws/realtime.js     # WebSocket client
│   └── vite.config.js
├── tests/                     # Test suite
├── scripts/                   # CI/CD scripts
└── targets/                   # Test targets
    └── vuln-chat/app.py       # Vulnerable chat app for testing
```

## Hooklet Templates

Pre-built YAML profiles for common targets:

| Template | Target |
|----------|--------|
| `microsoft365.yaml` | Microsoft 365 login |
| `github.yaml` | GitHub authentication |
| `okta.yaml` | Okta SSO |
| `aws_console.yaml` | AWS Console |
| `slack.yaml` | Slack workspace |
| `jira.yaml` | Jira / Atlassian |
| `citrix.yaml` | Citrix Gateway |
| `google_workspace.yaml` | Google Workspace |
| `generic_login.yaml` | Any login form |

## Tests

```bash
# Run test suite
./run_tests.sh

# Or directly
pytest tests/ -v
```

## Disclaimer

This tool is designed for **authorized security testing and research only**. Use it exclusively on systems you own or have explicit written authorization to test. Unauthorized access to computer systems is illegal. The authors assume no liability for misuse.

## License

For authorized security research and educational use only.
