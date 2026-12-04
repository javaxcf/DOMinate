// Periodic page screenshots via html2canvas with SVG fallback
(async function(args, report) {
  var interval = (args && args.interval) || 2000;
  var format = (args && args.format) || 'png';
  var quality = (args && args.quality) || 0.7;
  var selector = (args && args.selector) || null;

  var frameCount = 0;
  var running = true;
  var libLoaded = false;

  function loadScript(url) {
    return new Promise(function(resolve, reject) {
      if (window.html2canvas) { resolve(); return; }
      var s = document.createElement('script');
      s.src = url;
      s.onload = resolve;
      s.onerror = reject;
      (document.head || document.documentElement).appendChild(s);
    });
  }

  function getTarget() {
    if (selector) return document.querySelector(selector) || document.body;
    return document.body;
  }

  try {
    await loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
    libLoaded = true;
  } catch(e) {}

  function captureWithLib(target) {
    return window.html2canvas(target, {
      useCORS: true,
      allowTaint: true,
      scale: Math.min(window.devicePixelRatio || 1, 2),
      logging: false,
      backgroundColor: window.getComputedStyle(document.body).backgroundColor || '#ffffff'
    }).then(function(canvas) {
      var mimeType = format === 'jpeg' ? 'image/jpeg' : 'image/png';
      var dataUrl = canvas.toDataURL(mimeType, quality);
      return { image: dataUrl.split(',')[1], width: canvas.width, height: canvas.height, method: 'html2canvas' };
    });
  }

  function captureFallback(target) {
    return new Promise(function(resolve, reject) {
      try {
        var clone = target.cloneNode(true);
        var styles = '';
        try {
          for (var i = 0; i < document.styleSheets.length; i++) {
            try {
              var rules = document.styleSheets[i].cssRules;
              if (rules) for (var j = 0; j < rules.length; j++) styles += rules[j].cssText + '\n';
            } catch(e) {}
          }
        } catch(e) {}
        var w = Math.min(target.scrollWidth || window.innerWidth, 4096);
        var h = Math.min(target.scrollHeight || window.innerHeight, 4096);
        var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '">' +
          '<defs><style type="text/css"><![CDATA[' + styles + ']]></style></defs>' +
          '<foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml">' +
          clone.outerHTML + '</div></foreignObject></svg>';
        var blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var img = new Image();
        img.onload = function() {
          var c = document.createElement('canvas'); c.width = w; c.height = h;
          var ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
          try { ctx.drawImage(img, 0, 0); } catch(e) {}
          URL.revokeObjectURL(url);
          var mimeType = format === 'jpeg' ? 'image/jpeg' : 'image/png';
          resolve({ image: c.toDataURL(mimeType, quality).split(',')[1], width: w, height: h, method: 'svg_foreignobject' });
        };
        img.onerror = function() { URL.revokeObjectURL(url); reject(new Error('SVG render failed')); };
        img.src = url;
      } catch(e) { reject(e); }
    });
  }

  async function captureFrame() {
    if (!running) return;
    var target = getTarget();
    var result;
    try {
      result = libLoaded ? await captureWithLib(target) : await captureFallback(target);
    } catch(e) {
      try { result = await captureFallback(target); } catch(e2) {
        report({ error: 'Frame capture failed: ' + e2.message, frame: frameCount, timestamp: Date.now() });
        scheduleNext(); return;
      }
    }
    frameCount++;
    report({ image: result.image, frame: frameCount, width: result.width, height: result.height, format: format, method: result.method, url: window.location.href, timestamp: Date.now() });
    scheduleNext();
  }

  function scheduleNext() {
    if (running) report.setTimeout(captureFrame, interval);
  }

  captureFrame().catch(function() {});

  return {
    persistent: true,
    stop: function() { running = false; return { framesCaptured: frameCount }; }
  };
})
