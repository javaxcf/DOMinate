// Dump all browser storage: cookies, localStorage, sessionStorage, IndexedDB, caches
(async function(args, report) {
  var result = {
    cookies: [],
    localStorage: [],
    sessionStorage: [],
    indexedDB: [],
    cacheStorage: [],
    url: window.location.href,
    timestamp: Date.now()
  };

  // 1. Cookies - parsed
  try {
    var raw = document.cookie;
    if (raw) {
      var pairs = raw.split(';');
      for (var i = 0; i < pairs.length; i++) {
        var pair = pairs[i].trim();
        if (!pair) continue;
        var eqIdx = pair.indexOf('=');
        var name = eqIdx > -1 ? pair.substring(0, eqIdx).trim() : pair.trim();
        var value = eqIdx > -1 ? pair.substring(eqIdx + 1).trim() : '';

        var decoded = value;
        try { decoded = decodeURIComponent(value); } catch(e) {}

        // Try to parse JSON values
        var parsed = decoded;
        try {
          if (decoded.charAt(0) === '{' || decoded.charAt(0) === '[') {
            parsed = JSON.parse(decoded);
          }
        } catch(e) {}

        result.cookies.push({
          name: name,
          value: value,
          decoded: typeof parsed === 'object' ? parsed : decoded,
          length: value.length
        });
      }
    }
  } catch(e) {
    result.cookies = { error: e.message };
  }

  // 2. localStorage - all keys/values
  try {
    for (var j = 0; j < localStorage.length; j++) {
      var lsKey = localStorage.key(j);
      var lsVal = localStorage.getItem(lsKey);

      var lsParsed = lsVal;
      try {
        if (lsVal && (lsVal.charAt(0) === '{' || lsVal.charAt(0) === '[')) {
          lsParsed = JSON.parse(lsVal);
        }
      } catch(e) {}

      result.localStorage.push({
        key: lsKey,
        value: lsVal,
        parsed: typeof lsParsed === 'object' ? lsParsed : null,
        length: lsVal ? lsVal.length : 0
      });
    }
  } catch(e) {
    result.localStorage = { error: e.message };
  }

  // 3. sessionStorage - all keys/values
  try {
    for (var k = 0; k < sessionStorage.length; k++) {
      var ssKey = sessionStorage.key(k);
      var ssVal = sessionStorage.getItem(ssKey);

      var ssParsed = ssVal;
      try {
        if (ssVal && (ssVal.charAt(0) === '{' || ssVal.charAt(0) === '[')) {
          ssParsed = JSON.parse(ssVal);
        }
      } catch(e) {}

      result.sessionStorage.push({
        key: ssKey,
        value: ssVal,
        parsed: typeof ssParsed === 'object' ? ssParsed : null,
        length: ssVal ? ssVal.length : 0
      });
    }
  } catch(e) {
    result.sessionStorage = { error: e.message };
  }

  // 4. IndexedDB - enumerate databases, object stores, and optionally dump data
  var dumpData = args && args.dumpData;
  var maxRecords = (args && args.maxRecords) || 100;

  try {
    if (window.indexedDB) {
      // indexedDB.databases() is available in most modern browsers
      var databases = [];
      try {
        databases = await indexedDB.databases();
      } catch(e) {
        // Fallback: databases() not available in all browsers
        databases = [];
      }

      for (var d = 0; d < databases.length; d++) {
        var dbInfo = {
          name: databases[d].name,
          version: databases[d].version,
          objectStores: []
        };

        try {
          var db = await new Promise(function(resolve, reject) {
            var req = indexedDB.open(databases[d].name);
            req.onsuccess = function() { resolve(req.result); };
            req.onerror = function() { reject(req.error); };
          });

          var storeNames = Array.from(db.objectStoreNames);
          for (var s = 0; s < storeNames.length; s++) {
            var storeInfo = {
              name: storeNames[s],
              count: 0,
              keyPath: null,
              indexes: [],
              sample: null
            };

            try {
              var tx = db.transaction(storeNames[s], 'readonly');
              var store = tx.objectStore(storeNames[s]);
              storeInfo.keyPath = store.keyPath;
              storeInfo.autoIncrement = store.autoIncrement;

              // Get index names
              for (var idx = 0; idx < store.indexNames.length; idx++) {
                storeInfo.indexes.push(store.indexNames[idx]);
              }

              // Count records
              var count = await new Promise(function(resolve) {
                var cr = store.count();
                cr.onsuccess = function() { resolve(cr.result); };
                cr.onerror = function() { resolve(0); };
              });
              storeInfo.count = count;

              // Optionally dump records
              if (dumpData && count > 0) {
                var records = await new Promise(function(resolve) {
                  var all = [];
                  var cursor = store.openCursor();
                  cursor.onsuccess = function(e) {
                    var c = e.target.result;
                    if (c && all.length < maxRecords) {
                      all.push({ key: c.key, value: c.value });
                      c.continue();
                    } else {
                      resolve(all);
                    }
                  };
                  cursor.onerror = function() { resolve(all); };
                });
                storeInfo.sample = records;
              }
            } catch(e) {
              storeInfo.error = e.message;
            }

            dbInfo.objectStores.push(storeInfo);
          }

          db.close();
        } catch(e) {
          dbInfo.error = e.message;
        }

        result.indexedDB.push(dbInfo);
      }
    }
  } catch(e) {
    result.indexedDB = { error: e.message };
  }

  // 5. Cache Storage - list cache names and URLs
  try {
    if (window.caches) {
      var cacheNames = await caches.keys();
      for (var cn = 0; cn < cacheNames.length; cn++) {
        var cache = await caches.open(cacheNames[cn]);
        var requests = await cache.keys();
        var urls = [];
        for (var cr = 0; cr < Math.min(requests.length, 50); cr++) {
          urls.push(requests[cr].url);
        }
        result.cacheStorage.push({
          name: cacheNames[cn],
          entries: requests.length,
          urls: urls
        });
      }
    }
  } catch(e) {
    result.cacheStorage = { error: e.message };
  }

  // Summary
  result.summary = {
    cookies: Array.isArray(result.cookies) ? result.cookies.length : 0,
    localStorage: Array.isArray(result.localStorage) ? result.localStorage.length : 0,
    sessionStorage: Array.isArray(result.sessionStorage) ? result.sessionStorage.length : 0,
    indexedDB: Array.isArray(result.indexedDB) ? result.indexedDB.length : 0,
    cacheStorage: Array.isArray(result.cacheStorage) ? result.cacheStorage.length : 0
  };

  return result;
})
