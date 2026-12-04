// Browser-based port scanner using fetch and image probes
(async function(args, report) {
  var targets = (args && args.targets) || ['127.0.0.1'];
  var ports = (args && args.ports) || [80, 443, 8080, 8443, 3000, 3306, 5432, 5900, 6379, 8000, 8888, 9090, 22, 21, 25, 53, 110, 143, 445, 993, 995, 1433, 27017];
  var scanTimeout = (args && args.timeout) || 3000;
  var concurrency = (args && args.concurrency) || 10;
  var results = [];

  if (typeof targets === 'string') targets = [targets];
  if (typeof ports === 'number') ports = [ports];

  function probePort(host, port) {
    return new Promise(function(resolve) {
      var status = 'filtered';
      var startTime = performance.now();
      var done = false;

      function finish(s) {
        if (done) return;
        done = true;
        var elapsed = Math.round(performance.now() - startTime);
        resolve({
          host: host,
          port: port,
          status: s,
          latency: elapsed
        });
      }

      // Timeout handler
      var timer = setTimeout(function() {
        finish('filtered');
      }, scanTimeout);

      // Strategy 1: fetch-based probe
      var controller = null;
      var signal = null;
      try {
        controller = new AbortController();
        signal = controller.signal;
      } catch(e) {}

      var url = 'http://' + host + ':' + port + '/' + Math.random().toString(36).substring(2);

      try {
        var fetchOpts = {
          method: 'GET',
          mode: 'no-cors',
          cache: 'no-store'
        };
        if (signal) fetchOpts.signal = signal;

        fetch(url, fetchOpts).then(function() {
          clearTimeout(timer);
          finish('open');
        }).catch(function(err) {
          clearTimeout(timer);
          var elapsed = performance.now() - startTime;
          // Fast rejection (< 100ms) typically means connection refused = closed
          // Slower errors could mean filtered or open with errors
          if (elapsed < 100) {
            finish('closed');
          } else {
            finish('open');
          }
        });
      } catch(e) {
        // Fallback: Image-based probe
        try {
          var img = new Image();
          img.onload = function() {
            clearTimeout(timer);
            finish('open');
          };
          img.onerror = function() {
            clearTimeout(timer);
            var elapsed = performance.now() - startTime;
            if (elapsed < 100) {
              finish('closed');
            } else {
              finish('open');
            }
          };
          img.src = url;
        } catch(e2) {
          clearTimeout(timer);
          finish('error');
        }
      }
    });
  }

  // Run scans with concurrency limit
  var queue = [];
  for (var t = 0; t < targets.length; t++) {
    for (var p = 0; p < ports.length; p++) {
      queue.push({ host: targets[t], port: ports[p] });
    }
  }

  var idx = 0;

  function runBatch() {
    var batch = [];
    while (batch.length < concurrency && idx < queue.length) {
      var item = queue[idx++];
      batch.push(probePort(item.host, item.port));
    }
    return Promise.all(batch);
  }

  while (idx < queue.length) {
    var batchResults = await runBatch();
    for (var r = 0; r < batchResults.length; r++) {
      results.push(batchResults[r]);
    }
  }

  // Summarize
  var open = [];
  var closed = [];
  var filtered = [];

  for (var i = 0; i < results.length; i++) {
    if (results[i].status === 'open') open.push(results[i]);
    else if (results[i].status === 'closed') closed.push(results[i]);
    else filtered.push(results[i]);
  }

  return {
    results: results,
    summary: {
      total: results.length,
      open: open.length,
      closed: closed.length,
      filtered: filtered.length
    },
    openPorts: open,
    targets: targets,
    portsScanned: ports.length,
    url: window.location.href,
    timestamp: Date.now()
  };
})
