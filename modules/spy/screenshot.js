// Single page screenshot capture — html2canvas with fallback
(async function(args, report) {
  var format = (args && args.format) || 'png';
  var quality = (args && args.quality) || 0.92;
  var selector = (args && args.selector) || null;
  var target = selector ? document.querySelector(selector) : document.body;
  if (!target) return { error: 'Target element not found', selector: selector };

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

  function captureWithLib() {
    return loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js')
      .then(function() {
        return window.html2canvas(target, {
          useCORS: true,
          allowTaint: true,
          scale: window.devicePixelRatio || 1,
          logging: false,
          backgroundColor: window.getComputedStyle(document.body).backgroundColor || '#ffffff'
        });
      })
      .then(function(canvas) {
        var mimeType = format === 'jpeg' ? 'image/jpeg' : 'image/png';
        var dataUrl = canvas.toDataURL(mimeType, quality);
        return {
          image: dataUrl.split(',')[1],
          width: canvas.width,
          height: canvas.height,
          format: format,
          method: 'html2canvas',
          timestamp: Date.now()
        };
      });
  }

  function captureViaClone() {
    return new Promise(function(resolve, reject) {
      try {
        var clone = target.cloneNode(true);
        var styles = '';
        try {
          for (var i = 0; i < document.styleSheets.length; i++) {
            try {
              var rules = document.styleSheets[i].cssRules || document.styleSheets[i].rules;
              if (rules) {
                for (var j = 0; j < rules.length; j++) {
                  styles += rules[j].cssText + '\n';
                }
              }
            } catch(e) {}
          }
        } catch(e) {}

        var computed = window.getComputedStyle(target);
        var width = Math.min(target.scrollWidth || parseInt(computed.width) || window.innerWidth, 4096);
        var height = Math.min(target.scrollHeight || parseInt(computed.height) || window.innerHeight, 4096);

        var svgStr = '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '">' +
          '<defs><style type="text/css"><![CDATA[' + styles + ']]></style></defs>' +
          '<foreignObject width="100%" height="100%">' +
          '<div xmlns="http://www.w3.org/1999/xhtml">' + clone.outerHTML + '</div>' +
          '</foreignObject></svg>';

        var blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var img = new Image();

        img.onload = function() {
          var canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, width, height);
          try { ctx.drawImage(img, 0, 0); } catch(e) {}
          URL.revokeObjectURL(url);
          var mimeType = format === 'jpeg' ? 'image/jpeg' : 'image/png';
          var dataUrl = canvas.toDataURL(mimeType, quality);
          resolve({
            image: dataUrl.split(',')[1],
            width: width,
            height: height,
            format: format,
            method: 'svg_foreignobject',
            timestamp: Date.now()
          });
        };

        img.onerror = function() {
          URL.revokeObjectURL(url);
          reject(new Error('SVG render failed'));
        };

        img.src = url;
      } catch(e) {
        reject(e);
      }
    });
  }

  try {
    return await captureWithLib();
  } catch(e) {
    try {
      return await captureViaClone();
    } catch(e2) {
      return { error: 'All capture methods failed: ' + e2.message, timestamp: Date.now() };
    }
  }
})
