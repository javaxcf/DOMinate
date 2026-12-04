// Enumerate loaded resources via Performance API with timing analysis
(async function(args, report) {
  var includeTimings = args ? args.includeTimings !== false : true;
  var filterType = (args && args.type) || null;
  var resources = [];

  // Gather all performance resource entries
  try {
    var entries = performance.getEntriesByType('resource');

    for (var i = 0; i < entries.length; i++) {
      var entry = entries[i];

      // Determine resource type from initiatorType
      var type = entry.initiatorType || 'other';

      // Skip if filter is active and doesn't match
      if (filterType && type !== filterType) continue;

      var resource = {
        url: entry.name,
        type: type,
        duration: Math.round(entry.duration * 100) / 100,
        transferSize: entry.transferSize || 0,
        encodedBodySize: entry.encodedBodySize || 0,
        decodedBodySize: entry.decodedBodySize || 0,
        startTime: Math.round(entry.startTime * 100) / 100
      };

      // Extract domain for grouping
      try {
        var urlObj = new URL(entry.name);
        resource.domain = urlObj.hostname;
        resource.protocol = urlObj.protocol;
        resource.path = urlObj.pathname;
      } catch(e) {
        resource.domain = 'unknown';
      }

      // Classify as same-origin or cross-origin
      try {
        resource.crossOrigin = new URL(entry.name).origin !== window.location.origin;
      } catch(e) {
        resource.crossOrigin = true;
      }

      // Include detailed timing if available and requested
      if (includeTimings) {
        try {
          resource.timing = {
            dns: Math.round((entry.domainLookupEnd - entry.domainLookupStart) * 100) / 100,
            tcp: Math.round((entry.connectEnd - entry.connectStart) * 100) / 100,
            ssl: entry.secureConnectionStart > 0 ? Math.round((entry.connectEnd - entry.secureConnectionStart) * 100) / 100 : 0,
            ttfb: Math.round((entry.responseStart - entry.requestStart) * 100) / 100,
            download: Math.round((entry.responseEnd - entry.responseStart) * 100) / 100
          };
        } catch(e) {}
      }

      resources.push(resource);
    }
  } catch(e) {
    return { error: 'Performance API not available: ' + e.message };
  }

  // Gather navigation timing
  var navigation = null;
  try {
    var navEntries = performance.getEntriesByType('navigation');
    if (navEntries.length > 0) {
      var nav = navEntries[0];
      navigation = {
        url: nav.name,
        type: nav.type,
        redirectCount: nav.redirectCount,
        duration: Math.round(nav.duration * 100) / 100,
        domContentLoaded: Math.round(nav.domContentLoadedEventEnd * 100) / 100,
        loadEvent: Math.round(nav.loadEventEnd * 100) / 100,
        transferSize: nav.transferSize || 0,
        domInteractive: Math.round(nav.domInteractive * 100) / 100,
        domComplete: Math.round(nav.domComplete * 100) / 100
      };
    }
  } catch(e) {}

  // Build summary statistics
  var byType = {};
  var byDomain = {};
  var totalSize = 0;
  var totalDuration = 0;
  var crossOriginCount = 0;

  for (var j = 0; j < resources.length; j++) {
    var r = resources[j];

    // By type
    if (!byType[r.type]) {
      byType[r.type] = { count: 0, totalSize: 0, totalDuration: 0 };
    }
    byType[r.type].count++;
    byType[r.type].totalSize += r.transferSize;
    byType[r.type].totalDuration += r.duration;

    // By domain
    if (!byDomain[r.domain]) {
      byDomain[r.domain] = { count: 0, totalSize: 0, types: {} };
    }
    byDomain[r.domain].count++;
    byDomain[r.domain].totalSize += r.transferSize;
    if (!byDomain[r.domain].types[r.type]) {
      byDomain[r.domain].types[r.type] = 0;
    }
    byDomain[r.domain].types[r.type]++;

    totalSize += r.transferSize;
    totalDuration += r.duration;
    if (r.crossOrigin) crossOriginCount++;
  }

  // Detect interesting patterns
  var interesting = [];

  // Look for API endpoints
  for (var k = 0; k < resources.length; k++) {
    var res = resources[k];
    if (res.type === 'xmlhttprequest' || res.type === 'fetch') {
      if (/\/api\//i.test(res.url) || /graphql/i.test(res.url)) {
        interesting.push({
          type: 'api_endpoint',
          url: res.url,
          method: res.type
        });
      }
    }
    // Look for potential sensitive files
    if (/\.(env|config|json|xml|yml|yaml|sql|bak|log|key|pem|cert)/i.test(res.path || '')) {
      interesting.push({
        type: 'sensitive_file',
        url: res.url,
        path: res.path
      });
    }
  }

  return {
    resources: resources,
    navigation: navigation,
    summary: {
      total: resources.length,
      totalSize: totalSize,
      totalSizeHuman: (totalSize / 1024).toFixed(1) + ' KB',
      avgDuration: resources.length > 0 ? Math.round(totalDuration / resources.length) : 0,
      crossOrigin: crossOriginCount,
      sameOrigin: resources.length - crossOriginCount
    },
    byType: byType,
    byDomain: byDomain,
    interesting: interesting,
    url: window.location.href,
    timestamp: Date.now()
  };
})
