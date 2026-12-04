// Intercept and log all fetch and XHR requests with headers and body
(async function(args, report) {
  var captureBody = args && args.captureBody === false ? false : true;
  var captureResponse = args && args.captureResponse === false ? false : true;
  var maxBodySize = (args && args.maxBodySize) || 10240;
  var urlFilter = (args && args.urlFilter) || null;

  var running = true;
  var requestCount = 0;

  var originalFetch = window.fetch;
  var originalXHROpen = XMLHttpRequest.prototype.open;
  var originalXHRSend = XMLHttpRequest.prototype.send;
  var originalXHRSetHeader = XMLHttpRequest.prototype.setRequestHeader;

  function shouldCapture(url) {
    if (!urlFilter) return true;
    try {
      if (urlFilter instanceof RegExp) return urlFilter.test(url);
      return url.indexOf(urlFilter) !== -1;
    } catch(e) {
      return true;
    }
  }

  function truncateBody(body) {
    if (!body) return null;
    if (!captureBody) return '[body capture disabled]';
    var str;
    if (typeof body === 'string') {
      str = body;
    } else if (body instanceof FormData) {
      var parts = [];
      try {
        body.forEach(function(value, key) {
          if (value instanceof File) {
            parts.push(key + '=[File: ' + value.name + ', ' + value.size + ' bytes]');
          } else {
            parts.push(key + '=' + String(value).substring(0, 200));
          }
        });
      } catch(e) {}
      return parts.join('&');
    } else if (body instanceof ArrayBuffer || (typeof ArrayBuffer !== 'undefined' && ArrayBuffer.isView && ArrayBuffer.isView(body))) {
      return '[Binary: ' + (body.byteLength || body.length || 0) + ' bytes]';
    } else if (body instanceof Blob) {
      return '[Blob: ' + body.size + ' bytes, type=' + body.type + ']';
    } else if (typeof body === 'object') {
      try {
        str = JSON.stringify(body);
      } catch(e) {
        str = String(body);
      }
    } else {
      str = String(body);
    }
    if (str && str.length > maxBodySize) {
      return str.substring(0, maxBodySize) + '...[truncated]';
    }
    return str;
  }

  function headersToObject(headers) {
    var obj = {};
    try {
      if (headers instanceof Headers) {
        headers.forEach(function(value, key) {
          obj[key] = value;
        });
      } else if (typeof headers === 'object' && headers !== null) {
        for (var key in headers) {
          if (headers.hasOwnProperty(key)) obj[key] = headers[key];
        }
      }
    } catch(e) {}
    return obj;
  }

  // Hook fetch
  window.fetch = function(input, init) {
    if (!running) return originalFetch.apply(this, arguments);

    var url = typeof input === 'string' ? input : (input && input.url ? input.url : String(input));
    if (!shouldCapture(url)) return originalFetch.apply(this, arguments);

    var method = (init && init.method) || (input && input.method) || 'GET';
    var headers = {};
    if (init && init.headers) headers = headersToObject(init.headers);
    else if (input && input.headers) headers = headersToObject(input.headers);

    var body = truncateBody((init && init.body) || (input && input.body) || null);

    var reqId = ++requestCount;
    var startTime = Date.now();

    return originalFetch.apply(this, arguments).then(function(response) {
      var entry = {
        id: reqId,
        type: 'fetch',
        method: method.toUpperCase(),
        url: url,
        requestHeaders: headers,
        requestBody: body,
        status: response.status,
        statusText: response.statusText,
        responseHeaders: headersToObject(response.headers),
        duration: Date.now() - startTime,
        timestamp: startTime
      };

      if (captureResponse) {
        var cloned = response.clone();
        cloned.text().then(function(text) {
          if (text.length > maxBodySize) {
            entry.responseBody = text.substring(0, maxBodySize) + '...[truncated]';
          } else {
            entry.responseBody = text;
          }
          report(entry);
        }).catch(function() {
          entry.responseBody = '[unreadable]';
          report(entry);
        });
      } else {
        report(entry);
      }

      return response;
    }).catch(function(err) {
      report({
        id: reqId,
        type: 'fetch',
        method: method.toUpperCase(),
        url: url,
        requestHeaders: headers,
        requestBody: body,
        error: err.message,
        duration: Date.now() - startTime,
        timestamp: startTime
      });
      throw err;
    });
  };

  // Hook XMLHttpRequest
  XMLHttpRequest.prototype.open = function(method, url) {
    this._dominate_method = method;
    this._dominate_url = url;
    this._dominate_headers = {};
    return originalXHROpen.apply(this, arguments);
  };

  XMLHttpRequest.prototype.setRequestHeader = function(name, value) {
    if (this._dominate_headers) {
      this._dominate_headers[name] = value;
    }
    return originalXHRSetHeader.apply(this, arguments);
  };

  XMLHttpRequest.prototype.send = function(body) {
    if (!running || !shouldCapture(this._dominate_url)) {
      return originalXHRSend.apply(this, arguments);
    }

    var xhr = this;
    var reqId = ++requestCount;
    var startTime = Date.now();
    var method = xhr._dominate_method || 'GET';
    var url = xhr._dominate_url || '';
    var headers = xhr._dominate_headers || {};
    var reqBody = truncateBody(body);

    var originalOnReadyStateChange = xhr.onreadystatechange;

    function handleComplete() {
      if (xhr.readyState !== 4) return;

      var responseHeaders = {};
      try {
        var raw = xhr.getAllResponseHeaders();
        if (raw) {
          var lines = raw.trim().split(/[\r\n]+/);
          for (var i = 0; i < lines.length; i++) {
            var parts = lines[i].split(': ');
            var key = parts.shift();
            responseHeaders[key] = parts.join(': ');
          }
        }
      } catch(e) {}

      var responseBody = null;
      if (captureResponse) {
        try {
          var rt = xhr.responseType;
          if (!rt || rt === 'text' || rt === 'json') {
            responseBody = xhr.responseText;
            if (responseBody && responseBody.length > maxBodySize) {
              responseBody = responseBody.substring(0, maxBodySize) + '...[truncated]';
            }
          } else if (rt === 'arraybuffer') {
            responseBody = '[ArrayBuffer: ' + (xhr.response ? xhr.response.byteLength : 0) + ' bytes]';
          } else if (rt === 'blob') {
            responseBody = '[Blob: ' + (xhr.response ? xhr.response.size : 0) + ' bytes]';
          } else {
            responseBody = '[' + rt + ' response]';
          }
        } catch(e) {
          responseBody = '[unreadable]';
        }
      }

      report({
        id: reqId,
        type: 'xhr',
        method: method.toUpperCase(),
        url: url,
        requestHeaders: headers,
        requestBody: reqBody,
        status: xhr.status,
        statusText: xhr.statusText,
        responseHeaders: responseHeaders,
        responseBody: responseBody,
        duration: Date.now() - startTime,
        timestamp: startTime
      });
    }

    xhr.addEventListener('loadend', handleComplete);

    return originalXHRSend.apply(this, arguments);
  };

  return {
    persistent: true,
    stop: function() {
      running = false;
      window.fetch = originalFetch;
      XMLHttpRequest.prototype.open = originalXHROpen;
      XMLHttpRequest.prototype.send = originalXHRSend;
      XMLHttpRequest.prototype.setRequestHeader = originalXHRSetHeader;
      return { totalRequests: requestCount };
    }
  };
})
