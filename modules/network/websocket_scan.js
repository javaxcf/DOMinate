// Scan WebSocket endpoints for open connections
(async function(args, report) {
  var targets = (args && args.targets) || [];
  var timeout = (args && args.timeout) || 5000;
  var concurrency = (args && args.concurrency) || 5;

  if (!targets || targets.length === 0) {
    var h = window.location.hostname || '127.0.0.1';
    targets = [
      h + ':80', h + ':443', h + ':8080', h + ':8443', h + ':3000',
      h + ':5000', h + ':9090', h + ':4443'
    ];
  }

  var results = [];

  function normalizeUrl(url) {
    if (url.indexOf('ws://') !== 0 && url.indexOf('wss://') !== 0) {
      if (url.indexOf('https://') === 0) {
        url = 'wss://' + url.substring(8);
      } else if (url.indexOf('http://') === 0) {
        url = 'ws://' + url.substring(7);
      } else {
        url = (window.location.protocol === 'https:' ? 'wss://' : 'ws://') + url;
      }
    }
    return url;
  }

  function scanTarget(url) {
    return new Promise(function(resolve) {
      url = normalizeUrl(url);
      var startTime = Date.now();
      var result = {
        url: url,
        open: false,
        messages: [],
        error: null,
        duration: 0,
        timestamp: startTime
      };

      var ws;
      var timeoutId;
      var resolved = false;

      function finish() {
        if (resolved) return;
        resolved = true;
        result.duration = Date.now() - startTime;
        if (timeoutId) clearTimeout(timeoutId);
        try { ws.close(); } catch(e) {}
        resolve(result);
      }

      try {
        ws = new WebSocket(url);
      } catch(e) {
        result.error = 'Construction failed: ' + e.message;
        resolve(result);
        return;
      }

      timeoutId = setTimeout(function() {
        result.error = 'Connection timeout (' + timeout + 'ms)';
        finish();
      }, timeout);

      ws.onopen = function() {
        result.open = true;
        result.protocol = ws.protocol || null;
        result.extensions = ws.extensions || null;

        // Wait briefly for any initial messages
        setTimeout(function() {
          finish();
        }, Math.min(2000, timeout / 2));
      };

      ws.onmessage = function(e) {
        var msg = {
          timestamp: Date.now(),
          type: typeof e.data
        };
        if (typeof e.data === 'string') {
          msg.data = e.data.substring(0, 2048);
          msg.size = e.data.length;
        } else if (e.data instanceof Blob) {
          msg.data = '[Blob: ' + e.data.size + ' bytes]';
          msg.size = e.data.size;
        } else if (e.data instanceof ArrayBuffer) {
          msg.data = '[ArrayBuffer: ' + e.data.byteLength + ' bytes]';
          msg.size = e.data.byteLength;
        }
        result.messages.push(msg);

        if (result.messages.length >= 5) {
          finish();
        }
      };

      ws.onerror = function() {
        result.error = 'Connection error';
        finish();
      };

      ws.onclose = function(e) {
        result.closeCode = e.code;
        result.closeReason = e.reason || '';
        result.wasClean = e.wasClean;
        if (!result.open && !result.error) {
          result.error = 'Connection closed (code: ' + e.code + ')';
        }
        finish();
      };
    });
  }

  // Process targets with concurrency limit
  var index = 0;
  var active = 0;

  await new Promise(function(resolveAll) {
    function next() {
      while (active < concurrency && index < targets.length) {
        active++;
        var target = targets[index++];
        scanTarget(target).then(function(result) {
          results.push(result);
          active--;
          if (results.length === targets.length) {
            resolveAll();
          } else {
            next();
          }
        });
      }
    }
    if (targets.length === 0) {
      resolveAll();
    } else {
      next();
    }
  });

  var openEndpoints = results.filter(function(r) { return r.open; });
  var closedEndpoints = results.filter(function(r) { return !r.open; });

  return {
    summary: {
      total: results.length,
      open: openEndpoints.length,
      closed: closedEndpoints.length
    },
    open: openEndpoints,
    closed: closedEndpoints,
    timestamp: Date.now()
  };
})
