// Browser fingerprinting via canvas, audio, WebGL, plugins
(async function(args, report) {
  function _el(t) { try { return document.createElementNS('http://www.w3.org/1999/xhtml', t); } catch(e) { return document.createElement(t); } }

  const fp = {};

  fp.navigator = {
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    language: navigator.language,
    languages: Array.from(navigator.languages || []),
    hardwareConcurrency: navigator.hardwareConcurrency || 0,
    deviceMemory: navigator.deviceMemory || 0,
    maxTouchPoints: navigator.maxTouchPoints || 0,
    cookieEnabled: navigator.cookieEnabled,
    doNotTrack: navigator.doNotTrack,
    vendor: navigator.vendor
  };

  try {
    fp.screen = {
      width: (typeof screen !== 'undefined' && screen.width) || 0,
      height: (typeof screen !== 'undefined' && screen.height) || 0,
      availWidth: (typeof screen !== 'undefined' && screen.availWidth) || 0,
      availHeight: (typeof screen !== 'undefined' && screen.availHeight) || 0,
      colorDepth: (typeof screen !== 'undefined' && screen.colorDepth) || 0,
      pixelRatio: (typeof window !== 'undefined' && window.devicePixelRatio) || 1
    };
  } catch(e) { fp.screen = null; }

  try {
    fp.window = {
      innerWidth: (typeof window !== 'undefined' && window.innerWidth) || 0,
      innerHeight: (typeof window !== 'undefined' && window.innerHeight) || 0,
      outerWidth: (typeof window !== 'undefined' && window.outerWidth) || 0,
      outerHeight: (typeof window !== 'undefined' && window.outerHeight) || 0
    };
  } catch(e) { fp.window = null; }

  try {
    var c = _el('canvas');
    var gl = c.getContext('webgl') || c.getContext('experimental-webgl');
    if (gl) {
      var dbg = gl.getExtension('WEBGL_debug_renderer_info');
      fp.webgl = {
        vendor: dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
        renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
        version: gl.getParameter(gl.VERSION)
      };
    }
  } catch(e) { fp.webgl = null; }

  try {
    var cv = _el('canvas');
    cv.width = 200; cv.height = 50;
    var ctx = cv.getContext('2d');
    ctx.textBaseline = 'top';
    ctx.font = '14px Arial';
    ctx.fillStyle = '#f60';
    ctx.fillRect(0, 0, 200, 50);
    ctx.fillStyle = '#069';
    ctx.fillText('DOM:canvas:fp', 2, 2);
    ctx.fillStyle = 'rgba(102,204,0,0.7)';
    ctx.fillText('DOM:canvas:fp', 4, 4);
    var data = cv.toDataURL();
    var hash = 0;
    for (var i = 0; i < data.length; i++) {
      hash = ((hash << 5) - hash) + data.charCodeAt(i);
      hash |= 0;
    }
    fp.canvas = { hash: hash >>> 0 };
  } catch(e) { fp.canvas = null; }

  try {
    var actx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 44100, 44100);
    var osc = actx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(10000, actx.currentTime);
    var comp = actx.createDynamicsCompressor();
    osc.connect(comp);
    comp.connect(actx.destination);
    osc.start(0);
    var audioResult = await actx.startRendering();
    var audioData = audioResult.getChannelData(0);
    var audioHash = 0;
    for (var j = 4500; j < 5000; j++) {
      audioHash += Math.abs(audioData[j]);
    }
    fp.audio = { hash: audioHash };
  } catch(e) { fp.audio = null; }

  fp.timezone = {
    offset: new Date().getTimezoneOffset(),
    name: Intl.DateTimeFormat().resolvedOptions().timeZone
  };

  fp.features = {
    webrtc: !!window.RTCPeerConnection,
    serviceWorker: 'serviceWorker' in navigator,
    webAssembly: typeof WebAssembly === 'object',
    sharedArrayBuffer: typeof SharedArrayBuffer === 'function',
    indexedDB: !!window.indexedDB,
    webSocket: !!window.WebSocket,
    webGL: !!_el('canvas').getContext('webgl'),
    notifications: 'Notification' in window,
    geolocation: 'geolocation' in navigator
  };

  try {
    var conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (conn) {
      fp.connection = {
        type: conn.type || conn.effectiveType,
        downlink: conn.downlink,
        rtt: conn.rtt
      };
    }
  } catch(e) {}

  fp.plugins = [];
  if (navigator.plugins) {
    for (var k = 0; k < Math.min(navigator.plugins.length, 20); k++) {
      fp.plugins.push({ name: navigator.plugins[k].name, filename: navigator.plugins[k].filename });
    }
  }

  fp.timestamp = Date.now();
  fp.url = window.location.href;
  fp.referrer = document.referrer;

  return fp;
})
