// Trigger file download from URL or base64 data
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

  if (!args || (!args.url && !args.data)) {
    return { success: false, error: 'Required: args.url or args.data (base64). Will not download without explicit payload.', timestamp: Date.now() };
  }

  var filename = (args && args.filename) || 'download';
  var mime = (args && args.mime) || 'application/octet-stream';
  var blob = null;
  var method = null;

  try {
    if (args.url) {
      method = 'url';
      var resp = await fetch(args.url, { credentials: 'include' });
      if (!resp.ok) return { success: false, error: 'fetch failed: ' + resp.status, method: method, filename: filename, timestamp: Date.now() };
      blob = await resp.blob();
    } else {
      method = 'data';
      var raw = atob(args.data);
      var bytes = new Uint8Array(raw.length);
      for (var i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      blob = new Blob([bytes], { type: mime });
    }

    var blobUrl = URL.createObjectURL(blob);
    var anchor = _el('a');
    anchor.href = blobUrl;
    anchor.download = filename;
    anchor.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0;pointer-events:none';
    var wrapper = _inject(anchor);
    anchor.click();
    setTimeout(function() {
      try { (wrapper || anchor).parentNode.removeChild(wrapper || anchor); } catch(e) {}
      URL.revokeObjectURL(blobUrl);
    }, 1000);

    return { success: true, filename: filename, size: blob.size, method: method, timestamp: Date.now() };
  } catch(e) {
    return { success: false, error: e.message, filename: filename, method: method, timestamp: Date.now() };
  }
})