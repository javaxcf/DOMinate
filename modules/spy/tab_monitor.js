// Track tab visibility, focus, navigation, and window lifecycle
(async function(args, report) {
  var running = true;
  var stateHistory = [];
  var listeners = [];
  var totalEvents = 0;

  var originalWindowOpen = window.open;

  function getVisibilityState() {
    return {
      hidden: document.hidden,
      visibilityState: document.visibilityState,
      hasFocus: document.hasFocus(),
      timestamp: Date.now()
    };
  }

  function addListener(target, event, handler, options) {
    target.addEventListener(event, handler, options || false);
    listeners.push({ target: target, event: event, handler: handler, options: options || false });
  }

  function reportStateChange(eventType, details) {
    if (!running) return;
    totalEvents++;
    var entry = {
      event: eventType,
      state: getVisibilityState(),
      url: window.location.href,
      title: document.title,
      timestamp: Date.now()
    };
    if (details) {
      for (var key in details) {
        if (details.hasOwnProperty(key)) entry[key] = details[key];
      }
    }
    stateHistory.push({
      event: eventType,
      timestamp: entry.timestamp,
      hidden: entry.state.hidden
    });
    if (stateHistory.length > 100) stateHistory.shift();
    report(entry);
  }

  // Report initial state
  reportStateChange('init', {
    userAgent: navigator.userAgent,
    screenWidth: (typeof screen !== 'undefined' && screen.width) || 0,
    screenHeight: (typeof screen !== 'undefined' && screen.height) || 0,
    windowWidth: (typeof window !== 'undefined' && window.innerWidth) || 0,
    windowHeight: (typeof window !== 'undefined' && window.innerHeight) || 0
  });

  // Page Visibility API
  addListener(document, 'visibilitychange', function() {
    reportStateChange('visibilitychange', {
      transitionTo: document.visibilityState
    });
  });

  // Window focus/blur
  addListener(window, 'focus', function() {
    reportStateChange('window_focus');
  });

  addListener(window, 'blur', function() {
    reportStateChange('window_blur');
  });

  // Document focus/blur (catches iframe focus changes)
  addListener(document, 'focus', function(e) {
    if (e.target === document || e.target === window) {
      reportStateChange('document_focus');
    }
  });

  addListener(document, 'blur', function(e) {
    if (e.target === document || e.target === window) {
      reportStateChange('document_blur');
    }
  });

  // Page lifecycle events
  addListener(window, 'beforeunload', function() {
    reportStateChange('beforeunload', {
      duration: Date.now() - stateHistory[0].timestamp
    });
  });

  addListener(window, 'pagehide', function(e) {
    reportStateChange('pagehide', {
      persisted: e.persisted
    });
  });

  addListener(window, 'pageshow', function(e) {
    reportStateChange('pageshow', {
      persisted: e.persisted
    });
  });

  // Detect page freeze/resume (Page Lifecycle API)
  if (document.onfreeze !== undefined) {
    addListener(document, 'freeze', function() {
      reportStateChange('freeze');
    });

    addListener(document, 'resume', function() {
      reportStateChange('resume');
    });
  }

  // Hook window.open to detect new tabs/popups
  window.open = function() {
    var url = arguments[0] || '';
    var target = arguments[1] || '_blank';
    var features = arguments[2] || '';

    reportStateChange('window_open', {
      openedUrl: String(url),
      target: target,
      features: features
    });

    return originalWindowOpen.apply(this, arguments);
  };

  // Monitor hash changes (SPA navigation)
  addListener(window, 'hashchange', function(e) {
    reportStateChange('hashchange', {
      oldURL: e.oldURL,
      newURL: e.newURL
    });
  });

  // Monitor popstate (SPA navigation)
  addListener(window, 'popstate', function(e) {
    reportStateChange('popstate', {
      url: window.location.href,
      state: e.state ? JSON.stringify(e.state).substring(0, 500) : null
    });
  });

  // Hook pushState/replaceState (SPA navigation that popstate misses)
  var origPushState = history.pushState;
  var origReplaceState = history.replaceState;
  history.pushState = function() {
    var result = origPushState.apply(this, arguments);
    reportStateChange('pushstate', {
      url: window.location.href,
      state: arguments[0] ? JSON.stringify(arguments[0]).substring(0, 500) : null
    });
    return result;
  };
  history.replaceState = function() {
    var result = origReplaceState.apply(this, arguments);
    reportStateChange('replacestate', {
      url: window.location.href,
      state: arguments[0] ? JSON.stringify(arguments[0]).substring(0, 500) : null
    });
    return result;
  };

  // Enumerate frames and popups accessible from this tab
  function enumerateRelatedContexts() {
    var contexts = [];
    try {
      for (var i = 0; i < window.frames.length; i++) {
        try {
          var f = window.frames[i];
          contexts.push({ type: 'iframe', index: i, url: f.location.href, title: f.document.title });
        } catch(e) {
          contexts.push({ type: 'iframe', index: i, url: '(cross-origin)', title: null });
        }
      }
    } catch(e) {}
    if (window.opener) {
      try {
        contexts.push({ type: 'opener', url: window.opener.location.href });
      } catch(e) {
        contexts.push({ type: 'opener', url: '(cross-origin)' });
      }
    }
    return contexts;
  }

  // BroadcastChannel — sync with hook instances in other tabs of same origin
  var bc = null;
  var knownTabs = {};
  var tabId = Math.random().toString(36).slice(2, 8);
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel('_dtm');
      bc.onmessage = function(e) {
        if (e.data && e.data.type === 'tab_ping') {
          knownTabs[e.data.tabId] = { url: e.data.url, title: e.data.title, ts: e.data.ts };
        }
      };
      setInterval(function() {
        if (!running || !bc) return;
        bc.postMessage({ type: 'tab_ping', tabId: tabId, url: location.href, title: document.title, ts: Date.now() });
        // Clean stale tabs (no ping in 10s)
        var now = Date.now();
        for (var id in knownTabs) {
          if (now - knownTabs[id].ts > 10000) delete knownTabs[id];
        }
      }, 3000);
    }
  } catch(e) {}

  // Track page navigations (not fetch/XHR noise)
  var lastReportedUrl = location.href;
  var lastTabCount = 0;
  var lastHidden = document.hidden;

  // Periodic report — only when something changed
  var contextInterval = setInterval(function() {
    if (!running) return;
    var activeTabs = [];
    for (var id in knownTabs) {
      activeTabs.push({ tabId: id, url: knownTabs[id].url, title: knownTabs[id].title });
    }
    var urlChanged = location.href !== lastReportedUrl;
    var tabCountChanged = activeTabs.length !== lastTabCount;
    var visChanged = document.hidden !== lastHidden;

    if (!urlChanged && !tabCountChanged && !visChanged) return;

    lastReportedUrl = location.href;
    lastTabCount = activeTabs.length;
    lastHidden = document.hidden;

    reportStateChange('context_report', {
      thisTab: tabId,
      activeTabs: activeTabs,
      relatedContexts: enumerateRelatedContexts(),
      currentPage: { url: location.href, title: document.title, hidden: document.hidden }
    });
  }, 5000);

  // Window resize (can indicate devtools, split screen)
  var resizeTimer = null;
  addListener(window, 'resize', function() {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function() {
      reportStateChange('resize', {
        windowWidth: window.innerWidth,
        windowHeight: window.innerHeight,
        outerWidth: window.outerWidth,
        outerHeight: window.outerHeight
      });
    }, 300);
  });

  return {
    persistent: true,
    stop: function() {
      running = false;
      window.open = originalWindowOpen;
      history.pushState = origPushState;
      history.replaceState = origReplaceState;
      for (var i = 0; i < listeners.length; i++) {
        var l = listeners[i];
        l.target.removeEventListener(l.event, l.handler, l.options);
      }
      listeners = [];
      if (resizeTimer) clearTimeout(resizeTimer);
      if (contextInterval) clearInterval(contextInterval);
      if (bc) { bc.close(); bc = null; }
      return {
        totalEvents: totalEvents,
        history: stateHistory,
        knownTabs: knownTabs
      };
    }
  };
})
