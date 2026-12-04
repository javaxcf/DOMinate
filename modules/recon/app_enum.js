// Detect installed applications via protocol handler probing
(async function(args, report) {
  var _isSVG = document.documentElement && document.documentElement.nodeName.toLowerCase() === 'svg';
  var _root = document.body || document.documentElement;
  function _el(t) { try { return document.createElementNS('http://www.w3.org/1999/xhtml', t); } catch(e) { return document.createElement(t); } }
  function _inject(el) {
    if (_isSVG) {
      var fo = document.createElementNS('http://www.w3.org/2000/svg', 'foreignObject');
      fo.setAttribute('width', '0'); fo.setAttribute('height', '0');
      fo.setAttribute('style', 'overflow:hidden;position:absolute;left:-9999px');
      fo.appendChild(el); _root.appendChild(fo); return fo;
    }
    _root.appendChild(el); return el;
  }

  var probeTimeout = (args && args.timeout) || 2000;
  var customProtocols = (args && args.protocols) || null;

  var protocols = [
    // Communication
    { name: 'Slack', scheme: 'slack://', category: 'communication' },
    { name: 'Discord', scheme: 'discord://', category: 'communication' },
    { name: 'Zoom', scheme: 'zoommtg://', category: 'communication' },
    { name: 'Microsoft Teams', scheme: 'msteams://', category: 'communication' },
    { name: 'Skype', scheme: 'skype://', category: 'communication' },
    { name: 'Telegram', scheme: 'tg://', category: 'communication' },
    { name: 'Signal', scheme: 'sgnl://', category: 'communication' },
    { name: 'WhatsApp', scheme: 'whatsapp://', category: 'communication' },
    { name: 'Viber', scheme: 'viber://', category: 'communication' },

    // Development
    { name: 'VS Code', scheme: 'vscode://', category: 'development' },
    { name: 'VS Code Insiders', scheme: 'vscode-insiders://', category: 'development' },
    { name: 'Sublime Text', scheme: 'subl://', category: 'development' },
    { name: 'IntelliJ IDEA', scheme: 'idea://', category: 'development' },
    { name: 'GitHub Desktop', scheme: 'x-github-client://', category: 'development' },
    { name: 'GitKraken', scheme: 'gitkraken://', category: 'development' },
    { name: 'Sourcetree', scheme: 'sourcetree://', category: 'development' },

    // Productivity
    { name: 'Notion', scheme: 'notion://', category: 'productivity' },
    { name: 'Obsidian', scheme: 'obsidian://', category: 'productivity' },
    { name: 'OneNote', scheme: 'onenote://', category: 'productivity' },
    { name: 'Evernote', scheme: 'evernote://', category: 'productivity' },
    { name: 'Todoist', scheme: 'todoist://', category: 'productivity' },

    // Media
    { name: 'Spotify', scheme: 'spotify://', category: 'media' },
    { name: 'iTunes/Music', scheme: 'itmss://', category: 'media' },
    { name: 'VLC', scheme: 'vlc://', category: 'media' },

    // Security/VPN
    { name: '1Password', scheme: 'onepassword://', category: 'security' },
    { name: 'LastPass', scheme: 'lastpass://', category: 'security' },
    { name: 'Bitwarden', scheme: 'bitwarden://', category: 'security' },

    // Cloud
    { name: 'Dropbox', scheme: 'dbx://', category: 'cloud' },
    { name: 'OneDrive', scheme: 'odopen://', category: 'cloud' },
    { name: 'Google Drive', scheme: 'googledrive://', category: 'cloud' },

    // Remote
    { name: 'RDP (Microsoft)', scheme: 'ms-rd://', category: 'remote' },
    { name: 'SSH', scheme: 'ssh://', category: 'remote' },
    { name: 'TeamViewer', scheme: 'teamviewer10://', category: 'remote' },
    { name: 'AnyDesk', scheme: 'anydesk://', category: 'remote' },

    // Other
    { name: 'Steam', scheme: 'steam://', category: 'gaming' },
    { name: 'Epic Games', scheme: 'com.epicgames.launcher://', category: 'gaming' },
    { name: 'Figma', scheme: 'figma://', category: 'design' },
    { name: 'Postman', scheme: 'postman://', category: 'development' },
    { name: 'Docker', scheme: 'docker://', category: 'development' },
    { name: 'Citrix Receiver', scheme: 'receiver://', category: 'remote' },
    { name: 'Webex', scheme: 'webex://', category: 'communication' },
    { name: 'Wire', scheme: 'wire://', category: 'communication' }
  ];

  // Add custom protocols if provided
  if (customProtocols && Array.isArray(customProtocols)) {
    for (var cp = 0; cp < customProtocols.length; cp++) {
      var custom = customProtocols[cp];
      if (typeof custom === 'string') {
        protocols.push({ name: custom, scheme: custom + '://', category: 'custom' });
      } else if (custom.scheme) {
        protocols.push(custom);
      }
    }
  }

  var detected = [];
  var failed = [];

  // Technique 1: iframe-based timing
  // When a protocol handler exists, the browser processes it differently
  // than when it doesn't (may show dialog, navigate, etc.)
  function probeViaIframe(protocol) {
    return new Promise(function(resolve) {
      var iframe = _el('iframe');
      iframe.style.cssText = 'display:none;width:0;height:0;border:0;position:absolute;left:-9999px;';
      var resolved = false;

      var iframeWrapper;
      function cleanup() {
        if (resolved) return;
        resolved = true;
        try { (iframeWrapper || iframe).parentNode.removeChild(iframeWrapper || iframe); } catch(e) {}
      }

      // Set up blur detection - if the browser prompts to open app, window loses focus
      var blurred = false;
      function onBlur() {
        blurred = true;
      }
      window.addEventListener('blur', onBlur);

      var timer = setTimeout(function() {
        window.removeEventListener('blur', onBlur);
        cleanup();
        resolve({ detected: blurred, method: 'blur' });
      }, probeTimeout);

      try {
        iframeWrapper = _inject(iframe);
        iframe.contentWindow.location.href = protocol.scheme;
      } catch(e) {
        // SecurityError often means the protocol is recognized
        clearTimeout(timer);
        window.removeEventListener('blur', onBlur);
        cleanup();
        resolve({ detected: true, method: 'security_error' });
        return;
      }
    });
  }

  // Technique 2: Navigation timing via hidden window
  function probeViaWindow(protocol) {
    return new Promise(function(resolve) {
      var resolved = false;
      var startTime = performance.now();

      try {
        // window.open returns null if blocked; if protocol handler exists
        // behavior differs from non-existent protocol
        var w = window.open(protocol.scheme, '_blank', 'width=0,height=0,left=-9999,top=-9999');

        setTimeout(function() {
          if (resolved) return;
          resolved = true;
          var elapsed = performance.now() - startTime;
          try { if (w) w.close(); } catch(e) {}
          // If window was opened and protocol handled, elapsed time differs
          resolve({ detected: w !== null, method: 'window', elapsed: elapsed });
        }, 500);
      } catch(e) {
        if (!resolved) {
          resolved = true;
          resolve({ detected: true, method: 'window_error' });
        }
      }
    });
  }

  // Technique 3: Custom protocol detection via error handling (most reliable)
  function probeViaAnchor(protocol) {
    return new Promise(function(resolve) {
      var a = _el('a');
      a.href = protocol.scheme;
      a.style.display = 'none';
      var aWrapper = _inject(a);

      var blurred = false;
      function onBlur() { blurred = true; }
      window.addEventListener('blur', onBlur);

      // Dispatch click
      try {
        a.click();
      } catch(e) {}

      setTimeout(function() {
        window.removeEventListener('blur', onBlur);
        try { (aWrapper || a).parentNode.removeChild(aWrapper || a); } catch(e) {}
        resolve({ detected: blurred, method: 'anchor_blur' });
      }, probeTimeout);
    });
  }

  // Use iframe technique as primary (least intrusive)
  for (var i = 0; i < protocols.length; i++) {
    try {
      var probeResult = await probeViaIframe(protocols[i]);
      if (probeResult.detected) {
        detected.push({
          name: protocols[i].name,
          scheme: protocols[i].scheme,
          category: protocols[i].category,
          confidence: probeResult.method === 'security_error' ? 'high' : 'medium',
          method: probeResult.method
        });
      }
    } catch(e) {
      failed.push({
        name: protocols[i].name,
        scheme: protocols[i].scheme,
        error: e.message
      });
    }
  }

  return {
    detected: detected,
    detectedCount: detected.length,
    totalProbed: protocols.length,
    failed: failed,
    categories: (function() {
      var cats = {};
      for (var d = 0; d < detected.length; d++) {
        var cat = detected[d].category;
        if (!cats[cat]) cats[cat] = [];
        cats[cat].push(detected[d].name);
      }
      return cats;
    })(),
    url: window.location.href,
    timestamp: Date.now()
  };
})
