<p align="center">
  <img src="panel/src/assets/logo.png" alt="DOMinate" width="600">
</p>

# DOMinate

Modern browser post-exploitation framework. Inspired by BeEF, rebuilt with FastAPI, React, and WebSocket C2.

## Features

- **41+ attack modules** — recon, credentials, exfiltration, manipulation, surveillance, network, cloud, persistence, spread
- **Hooklet Engine** — compiles hook + modules into obfuscated JS payload (3 levels)
- **Proxy Hooklets** — reverse proxy MITM (evilginx-style), auto-injects hook, captures creds/tokens
- **Delivery Engine** — 8 builders (phishing, XSS, SVG, QR, HTML smuggling, redirect chain, watering hole, Browser-in-Browser)
- **Auto Builder** — analyzes target URL (forms, CSP, WAF), suggests modules, generates optimized hooklet
- **Evasion** — anti-debug, anti-sandbox, DOM blending, crypto-random jitter
- **Encrypted C2** — AES-GCM with per-session keys, WebSocket primary + SSE/XHR/WebRTC/DNS fallbacks

## Quick Start

```bash
pip install -r server/requirements.txt
cd panel && npm install && cd ..

# Start C2 + Panel
./start.sh
```

- C2 Server: `http://localhost:8443`
- Panel: `http://localhost:3000/panel/`
- Default credentials: `admin` / `mudar@123`

## Stack

| Component | Tech |
|-----------|------|
| C2 Server | FastAPI + SQLAlchemy + aiosqlite + JWT |
| Hook Engine | Vanilla JS (bootstrap → hook → runner → channel) |
| Hooklet Engine | Python (builder + proxy MITM + encoders + generators) |
| Operator Panel | React + Vite + Tailwind CSS (14 views) |
| Delivery | 8 Python builders |

## Proxy Templates

Pre-built YAML profiles: GitHub, Microsoft 365, Okta, AWS, Slack, Jira, Citrix, Google Workspace, Generic.

## Testing

Includes `targets/vuln-chat/app.py` — a vulnerable chat application for testing modules in a controlled environment.

## Disclaimer

**Authorized security testing and research only.** Use exclusively on systems you own or have explicit written authorization to test. Unauthorized access to computer systems is illegal. The authors assume no liability for misuse.
