"""
SecureChat — Vulnerable corporate chat app for DOMinate testing.

Deliberately vulnerable: stored XSS, weak auth, fake cloud tokens.
Run: python app.py  (port 3000)
"""

import hashlib
import json
import os
import secrets
import time
from datetime import datetime
from http.server import HTTPServer, BaseHTTPRequestHandler
from http.cookies import SimpleCookie
from urllib.parse import parse_qs, urlparse

HOST, PORT = "0.0.0.0", 3001

# ── In-memory state ──────────────────────────────────────────────

USERS = {
    "admin":    {"password": "admin123",   "name": "Carlos Admin",     "role": "admin",  "email": "admin@securechat.local"},
    "maria":    {"password": "maria2024",  "name": "Maria Santos",     "role": "user",   "email": "maria@securechat.local"},
    "joao":     {"password": "joao2024",   "name": "João Oliveira",    "role": "user",   "email": "joao@securechat.local"},
    "ana":      {"password": "ana2024",    "name": "Ana Costa",        "role": "manager","email": "ana@securechat.local"},
}

SESSIONS = {}

MESSAGES = [
    {"user": "admin",  "name": "Carlos Admin",   "text": "Bem-vindos ao SecureChat! Canal de comunicação da equipe.", "time": "09:00", "room": "general"},
    {"user": "maria",  "name": "Maria Santos",   "text": "Bom dia equipe! O deploy do Q4 tá confirmado pra sexta?",  "time": "09:12", "room": "general"},
    {"user": "joao",   "name": "João Oliveira",  "text": "Confirmado. Pipeline passou todos os testes.",             "time": "09:15", "room": "general"},
    {"user": "ana",    "name": "Ana Costa",       "text": "Ótimo. Preciso do relatório financeiro até quinta.",       "time": "09:20", "room": "general"},
    {"user": "admin",  "name": "Carlos Admin",   "text": "AWS credentials rotacionadas. Checar o vault.",            "time": "10:00", "room": "devops"},
    {"user": "joao",   "name": "João Oliveira",  "text": "Roger. Vou atualizar o terraform.",                        "time": "10:05", "room": "devops"},
]

FILES = [
    {"name": "Q4-Report-Draft.pdf",   "size": "2.4 MB", "author": "Ana Costa",      "date": "2026-11-08"},
    {"name": "deploy-checklist.md",    "size": "12 KB",  "author": "João Oliveira",  "date": "2026-11-07"},
    {"name": "architecture-v3.png",    "size": "890 KB", "author": "Carlos Admin",   "date": "2026-11-05"},
    {"name": "budget-2027.xlsx",       "size": "156 KB", "author": "Ana Costa",      "date": "2026-11-04"},
]

INITIAL_MESSAGES = None  # snapshot for reset


def _snapshot_messages():
    global INITIAL_MESSAGES
    INITIAL_MESSAGES = [dict(m) for m in MESSAGES]


def _reset_messages():
    global MESSAGES
    MESSAGES.clear()
    MESSAGES.extend([dict(m) for m in INITIAL_MESSAGES])


NOTIFICATIONS = [
    {"text": "Deploy pipeline #847 succeeded",   "type": "success", "time": "2 min ago"},
    {"text": "New comment on PR #234",           "type": "info",    "time": "15 min ago"},
    {"text": "Disk usage at 85% on prod-web-03", "type": "warning", "time": "1 hour ago"},
]

CRYPTO_WALLETS = {
    "BTC":  "bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh",
    "ETH":  "0x71C7656EC7ab88b098defB751B7401B5f6d8976F",
    "USDT": "TN2Y8VLMo7fGbitEDpxqnEGBFM7hRbkHQS",
}

API_KEYS = {
    "production": "sk-prod-a8f3b2c1d4e5f6789012345678901234",
    "staging":    "sk-stag-b9e4c3d2a1f0987654321098765432ab",
}


def get_session(cookie_header):
    if not cookie_header:
        return None
    c = SimpleCookie()
    c.load(cookie_header)
    if "session_id" in c:
        sid = c["session_id"].value
        return SESSIONS.get(sid)
    return None


def make_session(username):
    sid = secrets.token_hex(24)
    SESSIONS[sid] = {"username": username, "created": time.time()}
    return sid


# ── HTML Templates ───────────────────────────────────────────────

COMMON_HEAD = """
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap" rel="stylesheet">
<style>
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  :root {
    --bg: #0f1117; --bg2: #161922; --bg3: #1e2130; --bg4: #272b3d;
    --border: #2a2e42; --text: #e2e4eb; --text2: #8b8fa3; --text3: #555970;
    --accent: #6366f1; --accent2: #818cf8; --green: #22c55e; --red: #ef4444;
    --yellow: #eab308; --orange: #f97316; --cyan: #06b6d4;
  }
  body { font-family: 'Inter', sans-serif; background: var(--bg); color: var(--text); min-height: 100vh; }
  a { color: var(--accent2); text-decoration: none; }
  a:hover { text-decoration: underline; }
  .container { max-width: 1200px; margin: 0 auto; padding: 0 20px; }

  /* Sidebar layout */
  .app-layout { display: flex; min-height: 100vh; }
  .sidebar { width: 260px; background: var(--bg2); border-right: 1px solid var(--border); padding: 20px 0; flex-shrink: 0; display: flex; flex-direction: column; }
  .sidebar-brand { padding: 0 20px 20px; border-bottom: 1px solid var(--border); margin-bottom: 16px; }
  .sidebar-brand h1 { font-size: 18px; font-weight: 700; color: var(--accent2); }
  .sidebar-brand span { font-size: 11px; color: var(--text3); }
  .nav-section { padding: 0 12px; margin-bottom: 16px; }
  .nav-section h3 { font-size: 10px; text-transform: uppercase; letter-spacing: 1.2px; color: var(--text3); padding: 0 8px; margin-bottom: 8px; }
  .nav-item { display: flex; align-items: center; gap: 10px; padding: 8px 12px; border-radius: 8px; color: var(--text2); font-size: 13px; cursor: pointer; transition: all .15s; }
  .nav-item:hover, .nav-item.active { background: var(--bg3); color: var(--text); text-decoration: none; }
  .nav-item.active { color: var(--accent2); }

  .main-content { flex: 1; display: flex; flex-direction: column; overflow: hidden; }
  .topbar { height: 56px; border-bottom: 1px solid var(--border); display: flex; align-items: center; justify-content: space-between; padding: 0 24px; background: var(--bg2); }
  .topbar-title { font-size: 15px; font-weight: 600; }
  .topbar-actions { display: flex; align-items: center; gap: 12px; }
  .avatar { width: 32px; height: 32px; border-radius: 50%; background: var(--accent); display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 600; color: white; }

  .content-area { flex: 1; overflow-y: auto; padding: 24px; }

  /* Cards */
  .card { background: var(--bg2); border: 1px solid var(--border); border-radius: 12px; padding: 20px; margin-bottom: 16px; }
  .card h2 { font-size: 14px; font-weight: 600; color: var(--text2); text-transform: uppercase; letter-spacing: .8px; margin-bottom: 16px; }

  /* Chat */
  .chat-messages { display: flex; flex-direction: column; gap: 2px; }
  .msg { padding: 10px 16px; }
  .msg:hover { background: var(--bg3); border-radius: 6px; }
  .msg-header { display: flex; align-items: baseline; gap: 8px; margin-bottom: 3px; }
  .msg-user { font-size: 13px; font-weight: 600; color: var(--accent2); }
  .msg-time { font-size: 11px; color: var(--text3); }
  .msg-text { font-size: 14px; color: var(--text); line-height: 1.5; }

  .chat-input-area { padding: 16px 24px; border-top: 1px solid var(--border); background: var(--bg2); }
  .chat-input-wrap { display: flex; gap: 10px; }
  .chat-input-wrap input { flex: 1; padding: 10px 16px; background: var(--bg3); border: 1px solid var(--border); border-radius: 8px; color: var(--text); font-size: 14px; outline: none; font-family: inherit; }
  .chat-input-wrap input:focus { border-color: var(--accent); }
  .chat-input-wrap button { padding: 10px 20px; background: var(--accent); color: white; border: none; border-radius: 8px; font-size: 13px; font-weight: 600; cursor: pointer; font-family: inherit; }
  .chat-input-wrap button:hover { background: var(--accent2); }

  /* Stats */
  .stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 16px; margin-bottom: 24px; }
  .stat-card { background: var(--bg3); border: 1px solid var(--border); border-radius: 10px; padding: 16px; }
  .stat-label { font-size: 11px; color: var(--text3); text-transform: uppercase; letter-spacing: .8px; }
  .stat-value { font-size: 28px; font-weight: 700; margin-top: 4px; }
  .stat-green { color: var(--green); }
  .stat-yellow { color: var(--yellow); }
  .stat-cyan { color: var(--cyan); }
  .stat-red { color: var(--red); }

  /* Tables */
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: .8px; color: var(--text3); padding: 8px 12px; border-bottom: 1px solid var(--border); }
  td { padding: 10px 12px; font-size: 13px; border-bottom: 1px solid var(--border); color: var(--text2); }
  tr:hover td { background: var(--bg3); }

  /* Badges */
  .badge { display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 500; }
  .badge-green { background: rgba(34,197,94,.15); color: var(--green); }
  .badge-yellow { background: rgba(234,179,8,.15); color: var(--yellow); }
  .badge-red { background: rgba(239,68,68,.15); color: var(--red); }

  /* Forms */
  .form-group { margin-bottom: 16px; }
  .form-group label { display: block; font-size: 12px; color: var(--text2); margin-bottom: 6px; }
  .form-group input, .form-group select, .form-group textarea {
    width: 100%; padding: 10px 14px; background: var(--bg3); border: 1px solid var(--border);
    border-radius: 8px; color: var(--text); font-size: 14px; outline: none; font-family: inherit;
  }
  .form-group input:focus, .form-group textarea:focus { border-color: var(--accent); }
  .btn { padding: 10px 20px; border: none; border-radius: 8px; font-size: 13px; font-weight: 600; cursor: pointer; font-family: inherit; transition: all .15s; }
  .btn-primary { background: var(--accent); color: white; }
  .btn-primary:hover { background: var(--accent2); }
  .btn-danger { background: var(--red); color: white; }
  .btn-sm { padding: 6px 12px; font-size: 12px; }

  /* Wallet */
  .wallet-addr { font-family: 'Courier New', monospace; font-size: 13px; background: var(--bg); padding: 8px 12px; border-radius: 6px; border: 1px solid var(--border); display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
  .wallet-addr button { background: var(--bg4); border: 1px solid var(--border); color: var(--text2); padding: 4px 10px; border-radius: 4px; cursor: pointer; font-size: 11px; }

  /* Login page */
  .login-page { display: flex; align-items: center; justify-content: center; min-height: 100vh; background: var(--bg); }
  .login-box { width: 400px; background: var(--bg2); border: 1px solid var(--border); border-radius: 16px; padding: 40px; }
  .login-box h1 { font-size: 22px; font-weight: 700; color: var(--accent2); text-align: center; margin-bottom: 6px; }
  .login-box .subtitle { text-align: center; color: var(--text3); font-size: 13px; margin-bottom: 30px; }
  .login-box .error { background: rgba(239,68,68,.15); color: var(--red); padding: 10px 14px; border-radius: 8px; font-size: 13px; margin-bottom: 16px; }

  /* Notification dots */
  .notif-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
  .notif-success { background: var(--green); }
  .notif-warning { background: var(--yellow); }
  .notif-info { background: var(--cyan); }

  /* Responsive */
  @media (max-width: 768px) { .sidebar { display: none; } .stats-grid { grid-template-columns: 1fr 1fr; } }
</style>
"""

def login_page(error=""):
    err_html = f'<div class="error">{error}</div>' if error else ""
    return f"""<!DOCTYPE html><html><head><title>SecureChat — Login</title>{COMMON_HEAD}</head><body>
<div class="login-page">
  <div class="login-box">
    <h1>SecureChat</h1>
    <p class="subtitle">Enterprise Communication Platform v3.2.1</p>
    {err_html}
    <form method="POST" action="/login" autocomplete="on">
      <div class="form-group">
        <label for="username">Username</label>
        <input type="text" id="username" name="username" placeholder="Enter your username" autocomplete="username" required>
      </div>
      <div class="form-group">
        <label for="password">Password</label>
        <input type="password" id="password" name="password" placeholder="Enter your password" autocomplete="current-password" required>
      </div>
      <div style="margin-bottom:16px">
        <label style="font-size:12px;color:var(--text2);display:flex;align-items:center;gap:6px">
          <input type="checkbox" name="remember" checked> Remember me
        </label>
      </div>
      <button type="submit" class="btn btn-primary" style="width:100%">Sign In</button>
    </form>
    <p style="text-align:center;margin-top:20px;font-size:12px;color:var(--text3)">
      Forgot password? Contact your administrator.<br>
      <span style="font-size:11px;margin-top:8px;display:block">SecureChat &copy; 2026 — Internal Use Only</span>
    </p>
  </div>
</div>
</body></html>"""


def sidebar(user, active="chat"):
    u = USERS[user["username"]]
    initials = "".join(w[0].upper() for w in u["name"].split()[:2])
    items = [
        ("chat",     "💬", "Chat"),
        ("dashboard","📊", "Dashboard"),
        ("files",    "📁", "Files"),
        ("settings", "⚙️", "Settings"),
        ("wallet",   "💰", "Wallet"),
        ("api-keys", "🔑", "API Keys"),
    ]
    nav = ""
    for key, icon, label in items:
        cls = "active" if key == active else ""
        nav += f'<a href="/{key}" class="nav-item {cls}">{icon} {label}</a>\n'

    rooms = ""
    for room in ["general", "devops", "random"]:
        cls = "active" if active == f"room-{room}" else ""
        rooms += f'<a href="/chat?room={room}" class="nav-item {cls}"># {room}</a>\n'

    return f"""
    <div class="sidebar">
      <div class="sidebar-brand"><h1>SecureChat</h1><span>Enterprise v3.2.1</span></div>
      <div class="nav-section"><h3>Navigation</h3>{nav}</div>
      <div class="nav-section"><h3>Channels</h3>{rooms}</div>
      <div style="margin-top:auto;padding:16px 20px;border-top:1px solid var(--border);display:flex;align-items:center;gap:10px">
        <div class="avatar">{initials}</div>
        <div>
          <div style="font-size:13px;font-weight:500">{u['name']}</div>
          <div style="font-size:11px;color:var(--text3)">{u['role']}</div>
        </div>
      </div>
    </div>"""


def topbar(title, user):
    u = USERS[user["username"]]
    initials = "".join(w[0].upper() for w in u["name"].split()[:2])
    notifs = ""
    for n in NOTIFICATIONS:
        notifs += f'<span class="notif-dot notif-{n["type"]}" title="{n["text"]}"></span>'
    return f"""
    <div class="topbar">
      <div class="topbar-title">{title}</div>
      <div class="topbar-actions">
        <div style="display:flex;gap:4px">{notifs}</div>
        <a href="/api/reset" style="font-size:11px;color:var(--orange);background:rgba(249,115,22,.12);padding:4px 10px;border-radius:6px;border:1px solid rgba(249,115,22,.25)" title="Reset all chat messages to original state">Reset Chat</a>
        <a href="/logout" style="font-size:12px;color:var(--text3)">Logout</a>
        <div class="avatar">{initials}</div>
      </div>
    </div>"""


def chat_page(user, room="general"):
    msgs = [m for m in MESSAGES if m["room"] == room]
    msgs_html = ""
    for m in msgs:
        # INTENTIONALLY VULNERABLE: no sanitization (stored XSS)
        msgs_html += f"""<div class="msg">
          <div class="msg-header"><span class="msg-user">{m['name']}</span><span class="msg-time">{m['time']}</span></div>
          <div class="msg-text">{m['text']}</div>
        </div>"""

    return f"""<!DOCTYPE html><html><head><title>SecureChat — #{room}</title>{COMMON_HEAD}
    <script>
      localStorage.setItem('sc_theme', 'dark');
      localStorage.setItem('sc_notifications', 'enabled');
      localStorage.setItem('sc_last_room', '{room}');
      sessionStorage.setItem('sc_tab_id', Math.random().toString(36).slice(2));
      sessionStorage.setItem('sc_active_since', new Date().toISOString());
    </script>
    </head><body>
    <div class="app-layout">
      {sidebar(user, f"room-{room}")}
      <div class="main-content">
        {topbar(f'# {room}', user)}
        <div class="content-area" id="chat-scroll" style="display:flex;flex-direction:column">
          <div class="chat-messages" id="messages" style="flex:1">{msgs_html}</div>
        </div>
        <div class="chat-input-area">
          <form method="POST" action="/chat?room={room}" class="chat-input-wrap" id="chat-form">
            <input type="text" name="message" id="msg-input" placeholder="Type a message..." autocomplete="off">
            <button type="submit">Send</button>
          </form>
        </div>
      </div>
    </div>
    <script>
      var chatScroll = document.getElementById('chat-scroll');
      chatScroll.scrollTop = chatScroll.scrollHeight;

      // SPA-like: post via fetch, append message without reload
      document.getElementById('chat-form').addEventListener('submit', function(e) {{
        e.preventDefault();
        var input = document.getElementById('msg-input');
        var text = input.value.trim();
        if (!text) return;
        fetch('/api/messages', {{
          method: 'POST',
          headers: {{'Content-Type': 'application/json'}},
          body: JSON.stringify({{room: '{room}', text: text}})
        }}).then(r => r.json()).then(data => {{
          if (data.ok) {{
            var div = document.createElement('div');
            div.className = 'msg';
            div.innerHTML = '<div class="msg-header"><span class="msg-user">' + data.name + '</span><span class="msg-time">' + data.time + '</span></div><div class="msg-text">' + data.text + '</div>';
            document.getElementById('messages').appendChild(div);
            chatScroll.scrollTop = chatScroll.scrollHeight;
            input.value = '';
          }}
        }});
      }});

      // Periodic fetch for new messages (testable by request_intercept)
      setInterval(function() {{
        fetch('/api/messages?room={room}&since=' + Date.now())
          .then(r => r.json()).catch(function(){{}});
      }}, 10000);
    </script>
    </body></html>"""


def dashboard_page(user):
    return f"""<!DOCTYPE html><html><head><title>SecureChat — Dashboard</title>{COMMON_HEAD}</head><body>
    <div class="app-layout">
      {sidebar(user, "dashboard")}
      <div class="main-content">
        {topbar('Dashboard', user)}
        <div class="content-area">
          <div class="stats-grid">
            <div class="stat-card"><div class="stat-label">Active Users</div><div class="stat-value stat-green">24</div></div>
            <div class="stat-card"><div class="stat-label">Messages Today</div><div class="stat-value stat-cyan">1,847</div></div>
            <div class="stat-card"><div class="stat-label">Open Incidents</div><div class="stat-value stat-yellow">3</div></div>
            <div class="stat-card"><div class="stat-label">Failed Logins (24h)</div><div class="stat-value stat-red">12</div></div>
          </div>

          <div class="card">
            <h2>Recent Activity</h2>
            <table>
              <thead><tr><th>User</th><th>Action</th><th>Time</th><th>Status</th></tr></thead>
              <tbody>
                <tr><td>Maria Santos</td><td>Uploaded Q4-Report-Draft.pdf</td><td>2 min ago</td><td><span class="badge badge-green">success</span></td></tr>
                <tr><td>João Oliveira</td><td>Merged PR #234</td><td>15 min ago</td><td><span class="badge badge-green">success</span></td></tr>
                <tr><td>Carlos Admin</td><td>Rotated AWS credentials</td><td>1 hour ago</td><td><span class="badge badge-yellow">warning</span></td></tr>
                <tr><td>Unknown</td><td>Failed login attempt (IP: 203.0.113.42)</td><td>2 hours ago</td><td><span class="badge badge-red">alert</span></td></tr>
              </tbody>
            </table>
          </div>

          <div class="card">
            <h2>System Notifications</h2>
            <div id="notifications-list">
            </div>
          </div>
        </div>
      </div>
    </div>
    <script>
      // Dynamic content updates (for dom_watcher testing)
      var notifList = document.getElementById('notifications-list');
      var notifs = {json.dumps(NOTIFICATIONS)};
      function renderNotifs() {{
        notifList.innerHTML = '';
        notifs.forEach(function(n) {{
          var div = document.createElement('div');
          div.style.cssText = 'display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--border)';
          div.innerHTML = '<span class="notif-dot notif-' + n.type + '"></span><span style="flex:1;font-size:13px">' + n.text + '</span><span style="font-size:11px;color:var(--text3)">' + n.time + '</span>';
          notifList.appendChild(div);
        }});
      }}
      renderNotifs();

      // Simulate live updates
      setInterval(function() {{
        var events = ['Build #' + Math.floor(Math.random()*1000) + ' completed', 'New user registered', 'Backup completed', 'Certificate renewal scheduled'];
        var types = ['success', 'info', 'success', 'warning'];
        var idx = Math.floor(Math.random() * events.length);
        notifs.unshift({{text: events[idx], type: types[idx], time: 'just now'}});
        if (notifs.length > 8) notifs.pop();
        renderNotifs();
      }}, 15000);
    </script>
    </body></html>"""


def files_page(user):
    rows = ""
    for f in FILES:
        rows += f'<tr><td><a href="/api/download?file={f["name"]}">{f["name"]}</a></td><td>{f["size"]}</td><td>{f["author"]}</td><td>{f["date"]}</td></tr>'
    return f"""<!DOCTYPE html><html><head><title>SecureChat — Files</title>{COMMON_HEAD}</head><body>
    <div class="app-layout">
      {sidebar(user, "files")}
      <div class="main-content">
        {topbar('Shared Files', user)}
        <div class="content-area">
          <div class="card">
            <h2>Team Files</h2>
            <table>
              <thead><tr><th>Name</th><th>Size</th><th>Author</th><th>Date</th></tr></thead>
              <tbody>{rows}</tbody>
            </table>
          </div>
          <div class="card">
            <h2>Upload File</h2>
            <form method="POST" action="/api/upload" enctype="multipart/form-data">
              <div class="form-group"><input type="file" name="file" style="color:var(--text2)"></div>
              <button type="submit" class="btn btn-primary">Upload</button>
            </form>
          </div>
          <div class="card">
            <h2>Shared Links</h2>
            <ul style="list-style:none;padding:0">
              <li style="padding:6px 0"><a href="http://intranet.securechat.local:8080">Intranet Portal</a></li>
              <li style="padding:6px 0"><a href="http://jenkins.securechat.local:8080">Jenkins CI</a></li>
              <li style="padding:6px 0"><a href="http://grafana.securechat.local:3000">Grafana Monitoring</a></li>
              <li style="padding:6px 0"><a href="http://vault.securechat.local:8200">HashiCorp Vault</a></li>
              <li style="padding:6px 0"><a href="http://gitlab.securechat.local">GitLab</a></li>
            </ul>
          </div>
        </div>
      </div>
    </div>
    </body></html>"""


def settings_page(user):
    u = USERS[user["username"]]
    return f"""<!DOCTYPE html><html><head><title>SecureChat — Settings</title>{COMMON_HEAD}</head><body>
    <div class="app-layout">
      {sidebar(user, "settings")}
      <div class="main-content">
        {topbar('Profile Settings', user)}
        <div class="content-area">
          <div class="card">
            <h2>Profile Information</h2>
            <form method="POST" action="/settings" autocomplete="on">
              <div class="form-group"><label>Full Name</label><input type="text" name="name" value="{u['name']}" autocomplete="name"></div>
              <div class="form-group"><label>Email</label><input type="email" name="email" value="{u['email']}" autocomplete="email"></div>
              <div class="form-group"><label>Phone</label><input type="tel" name="phone" value="+55 11 98765-4321" autocomplete="tel"></div>
              <div class="form-group"><label>Role</label><input type="text" name="role" value="{u['role']}" readonly style="opacity:.6"></div>
              <div class="form-group"><label>Bio</label><textarea name="bio" rows="3" placeholder="Tell us about yourself..."></textarea></div>
              <button type="submit" class="btn btn-primary">Save Changes</button>
            </form>
          </div>
          <div class="card">
            <h2>Change Password</h2>
            <form method="POST" action="/settings/password" autocomplete="on">
              <div class="form-group"><label>Current Password</label><input type="password" name="current_password" autocomplete="current-password"></div>
              <div class="form-group"><label>New Password</label><input type="password" name="new_password" autocomplete="new-password"></div>
              <div class="form-group"><label>Confirm New Password</label><input type="password" name="confirm_password" autocomplete="new-password"></div>
              <button type="submit" class="btn btn-primary">Update Password</button>
            </form>
          </div>
          <div class="card">
            <h2>Notification Preferences</h2>
            <form method="POST" action="/settings/notifications">
              <div class="form-group"><label><input type="checkbox" checked> Email notifications</label></div>
              <div class="form-group"><label><input type="checkbox" checked> Desktop notifications</label></div>
              <div class="form-group"><label><input type="checkbox"> Sound alerts</label></div>
              <button type="submit" class="btn btn-primary">Save Preferences</button>
            </form>
          </div>
          <div class="card">
            <h2>Danger Zone</h2>
            <p style="font-size:13px;color:var(--text2);margin-bottom:12px">Permanently delete your account and all associated data.</p>
            <button class="btn btn-danger">Delete Account</button>
          </div>
        </div>
      </div>
    </div>
    </body></html>"""


def wallet_page(user):
    addrs = ""
    for coin, addr in CRYPTO_WALLETS.items():
        addrs += f"""<div style="margin-bottom:12px">
          <div style="font-size:12px;color:var(--text3);margin-bottom:4px">{coin}</div>
          <div class="wallet-addr">
            <span id="addr-{coin}">{addr}</span>
            <button onclick="navigator.clipboard.writeText(document.getElementById('addr-{coin}').textContent)">Copy</button>
          </div>
        </div>"""
    return f"""<!DOCTYPE html><html><head><title>SecureChat — Wallet</title>{COMMON_HEAD}</head><body>
    <div class="app-layout">
      {sidebar(user, "wallet")}
      <div class="main-content">
        {topbar('Company Wallet', user)}
        <div class="content-area">
          <div class="card">
            <h2>Treasury Addresses</h2>
            <p style="font-size:13px;color:var(--text2);margin-bottom:16px">Use these addresses for vendor payments. Always verify before sending.</p>
            {addrs}
          </div>
          <div class="card">
            <h2>Recent Transactions</h2>
            <table>
              <thead><tr><th>Date</th><th>Type</th><th>Amount</th><th>To</th><th>Status</th></tr></thead>
              <tbody>
                <tr><td>2026-11-08</td><td>BTC</td><td>0.5 BTC</td><td>Vendor: CloudFlare</td><td><span class="badge badge-green">confirmed</span></td></tr>
                <tr><td>2026-11-07</td><td>ETH</td><td>2.0 ETH</td><td>Vendor: AWS</td><td><span class="badge badge-green">confirmed</span></td></tr>
                <tr><td>2026-11-06</td><td>USDT</td><td>5,000 USDT</td><td>Contractor: DevOps</td><td><span class="badge badge-yellow">pending</span></td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
    </body></html>"""


def apikeys_page(user):
    rows = ""
    for env, key in API_KEYS.items():
        masked = key[:8] + "•" * 20 + key[-4:]
        rows += f"""<tr>
          <td>{env}</td>
          <td style="font-family:monospace"><span id="key-{env}">{masked}</span></td>
          <td><button class="btn btn-sm btn-primary" onclick="document.getElementById('key-{env}').textContent='{key}'">Reveal</button></td>
        </tr>"""
    return f"""<!DOCTYPE html><html><head><title>SecureChat — API Keys</title>{COMMON_HEAD}</head><body>
    <div class="app-layout">
      {sidebar(user, "api-keys")}
      <div class="main-content">
        {topbar('API Keys', user)}
        <div class="content-area">
          <div class="card">
            <h2>Service API Keys</h2>
            <p style="font-size:13px;color:var(--text2);margin-bottom:16px">These keys provide programmatic access. Keep them secure.</p>
            <table>
              <thead><tr><th>Environment</th><th>Key</th><th>Action</th></tr></thead>
              <tbody>{rows}</tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
    </body></html>"""


# ── HTTP Handler ─────────────────────────────────────────────────

class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        print(f"[SecureChat] {self.address_string()} - {fmt % args}")

    def _send(self, code, body, content_type="text/html", headers=None):
        self.send_response(code)
        self.send_header("Content-Type", content_type)
        if headers:
            for k, v in headers.items():
                self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body.encode() if isinstance(body, str) else body)

    def _redirect(self, location, cookies=None):
        self.send_response(302)
        self.send_header("Location", location)
        if cookies:
            for c in cookies:
                self.send_header("Set-Cookie", c)
        self.end_headers()

    def _read_body(self):
        length = int(self.headers.get("Content-Length", 0))
        return self.rfile.read(length) if length else b""

    def _auth(self):
        return get_session(self.headers.get("Cookie"))

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path
        qs = parse_qs(parsed.query)

        # Public routes
        if path == "/login":
            return self._send(200, login_page())

        if path == "/favicon.ico":
            return self._send(204, "")

        # Auth check
        user = self._auth()
        if not user:
            return self._redirect("/login")

        # Authenticated routes
        if path in ("/", "/chat"):
            room = qs.get("room", ["general"])[0]
            return self._send(200, chat_page(user, room))

        if path == "/dashboard":
            return self._send(200, dashboard_page(user))

        if path == "/files":
            return self._send(200, files_page(user))

        if path == "/settings":
            return self._send(200, settings_page(user))

        if path == "/wallet":
            return self._send(200, wallet_page(user))

        if path == "/api-keys":
            return self._send(200, apikeys_page(user))

        if path == "/logout":
            return self._redirect("/login", cookies=["session_id=; Max-Age=0; Path=/"])

        # API endpoints
        if path == "/api/messages":
            room = qs.get("room", ["general"])[0]
            msgs = [m for m in MESSAGES if m["room"] == room]
            return self._send(200, json.dumps({"messages": msgs[-20:]}), "application/json")

        if path == "/api/users":
            users = [{"username": k, "name": v["name"], "role": v["role"]} for k, v in USERS.items()]
            return self._send(200, json.dumps({"users": users}), "application/json")

        if path == "/api/me":
            u = USERS[user["username"]]
            return self._send(200, json.dumps({
                "username": user["username"], "name": u["name"],
                "email": u["email"], "role": u["role"]
            }), "application/json")

        if path == "/api/download":
            fname = qs.get("file", [""])[0]
            return self._send(200, f"[fake file content for {fname}]",
                            "application/octet-stream",
                            {"Content-Disposition": f'attachment; filename="{fname}"'})

        if path == "/api/notifications":
            return self._send(200, json.dumps({"notifications": NOTIFICATIONS}), "application/json")

        if path == "/api/reset":
            _reset_messages()
            return self._redirect(self.headers.get("Referer", "/chat"))

        if path == "/api/health":
            return self._send(200, json.dumps({"status": "ok", "version": "3.2.1"}), "application/json")

        self._send(404, "Not Found")

    def do_POST(self):
        parsed = urlparse(self.path)
        path = parsed.path
        body = self._read_body()

        if path == "/login":
            params = parse_qs(body.decode())
            username = params.get("username", [""])[0]
            password = params.get("password", [""])[0]
            u = USERS.get(username)
            if u and u["password"] == password:
                sid = make_session(username)
                cookies = [
                    f"session_id={sid}; Path=/; HttpOnly; SameSite=Lax",
                    f"sc_user={username}; Path=/",
                    f"sc_role={u['role']}; Path=/",
                    f"sc_token={secrets.token_hex(32)}; Path=/",
                    # Fake cloud tokens for cloud module testing
                    f"AWSALB={secrets.token_hex(40)}; Path=/",
                    f"x-ms-cpim-sso={secrets.token_hex(32)}; Path=/",
                    f"GCLB={secrets.token_hex(16)}; Path=/",
                    f"__gh_sess={secrets.token_hex(24)}; Path=/",
                    f"d={secrets.token_hex(20)}; Path=/",  # Slack-like token
                ]
                return self._redirect("/chat", cookies=cookies)
            return self._send(200, login_page("Invalid username or password."))

        user = self._auth()
        if not user:
            return self._redirect("/login")

        if path == "/api/messages":
            try:
                data = json.loads(body)
            except Exception:
                return self._send(400, '{"error":"invalid json"}', "application/json")
            text = data.get("text", "")
            room = data.get("room", "general")
            u = USERS[user["username"]]
            now = datetime.now().strftime("%H:%M")
            msg = {"user": user["username"], "name": u["name"], "text": text, "time": now, "room": room}
            MESSAGES.append(msg)
            return self._send(200, json.dumps({"ok": True, **msg}), "application/json")

        if path == "/settings":
            return self._redirect("/settings")

        if path == "/settings/password":
            return self._redirect("/settings")

        self._send(404, "Not Found")


# ── Main ─────────────────────────────────────────────────────────

if __name__ == "__main__":
    print(f"""
╔══════════════════════════════════════════════════╗
║          SecureChat — Vuln Test Target           ║
╠══════════════════════════════════════════════════╣
║  URL:    http://localhost:{PORT}                  ║
║                                                  ║
║  Users:                                          ║
║    admin / admin123    (admin)                    ║
║    maria / maria2024   (user)                     ║
║    joao  / joao2024    (user)                     ║
║    ana   / ana2024     (manager)                  ║
║                                                  ║
║  Vuln:   Stored XSS in chat messages             ║
║  Test:   Post <script> or <img onerror> in chat  ║
╚══════════════════════════════════════════════════╝
""")
    _snapshot_messages()
    server = HTTPServer((HOST, PORT), Handler)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[*] SecureChat shutting down.")
        server.server_close()
