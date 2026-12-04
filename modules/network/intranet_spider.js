// Spider intranet pages with form and metadata extraction
(async function(args, report) {
  var startUrl = (args && args.start_url) || (args && args.startUrl) || null;
  var maxDepth = (args && args.depth) || 2;
  var maxPages = (args && args.maxPages) || 100;
  var timeout = (args && args.timeout) || 10000;
  var concurrency = (args && args.concurrency) || 3;
  var sameDomain = args && args.sameDomain === false ? false : true;

  if (!startUrl) {
    startUrl = window.location.href;
  }

  var visited = {};
  var queue = [];
  var sitemap = [];
  var pageCount = 0;
  var errors = [];

  function parseUrl(url) {
    try {
      return new URL(url);
    } catch(e) {
      return null;
    }
  }

  var startParsed = parseUrl(startUrl);
  if (!startParsed) {
    return { error: 'Invalid start_url: ' + startUrl };
  }
  var baseDomain = startParsed.hostname;

  function normalizeUrl(url, baseUrl) {
    try {
      var resolved = new URL(url, baseUrl);
      // Remove fragments
      resolved.hash = '';
      // Normalize trailing slashes for paths
      var normalized = resolved.href;
      return normalized;
    } catch(e) {
      return null;
    }
  }

  function shouldFollow(url) {
    if (!url) return false;
    var parsed = parseUrl(url);
    if (!parsed) return false;

    // Only HTTP(S)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;

    // Same domain check
    if (sameDomain && parsed.hostname !== baseDomain) return false;

    // Skip common non-page resources
    var path = parsed.pathname.toLowerCase();
    var skipExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.svg', '.ico', '.css',
      '.js', '.woff', '.woff2', '.ttf', '.eot', '.pdf', '.zip', '.tar', '.gz',
      '.mp3', '.mp4', '.avi', '.mov', '.wmv', '.doc', '.docx', '.xls', '.xlsx'];
    for (var i = 0; i < skipExtensions.length; i++) {
      if (path.indexOf(skipExtensions[i], path.length - skipExtensions[i].length) !== -1) {
        return false;
      }
    }

    // Skip common patterns
    if (path.indexOf('/logout') !== -1 || path.indexOf('/signout') !== -1) return false;
    if (url.indexOf('javascript:') === 0 || url.indexOf('mailto:') === 0 || url.indexOf('tel:') === 0) return false;

    return true;
  }

  function extractLinks(html, baseUrl) {
    var links = [];
    // Extract href attributes
    var hrefRegex = /href\s*=\s*["']([^"']+)["']/gi;
    var match;
    while ((match = hrefRegex.exec(html)) !== null) {
      var url = normalizeUrl(match[1], baseUrl);
      if (url && shouldFollow(url) && !visited[url]) {
        links.push(url);
      }
    }
    return links;
  }

  function extractForms(html, baseUrl) {
    var forms = [];
    var formRegex = /<form[^>]*>([\s\S]*?)<\/form>/gi;
    var match;
    while ((match = formRegex.exec(html)) !== null) {
      var formTag = match[0];
      var formContent = match[1];
      var form = { fields: [] };

      // Extract action
      var actionMatch = /action\s*=\s*["']([^"']+)["']/i.exec(formTag);
      form.action = actionMatch ? normalizeUrl(actionMatch[1], baseUrl) : baseUrl;

      // Extract method
      var methodMatch = /method\s*=\s*["']([^"']+)["']/i.exec(formTag);
      form.method = methodMatch ? methodMatch[1].toUpperCase() : 'GET';

      // Extract id
      var idMatch = /id\s*=\s*["']([^"']+)["']/i.exec(formTag);
      if (idMatch) form.id = idMatch[1];

      // Extract input fields
      var inputRegex = /<(?:input|textarea|select)[^>]*>/gi;
      var inputMatch;
      while ((inputMatch = inputRegex.exec(formContent)) !== null) {
        var field = {};
        var nameMatch = /name\s*=\s*["']([^"']+)["']/i.exec(inputMatch[0]);
        var typeMatch = /type\s*=\s*["']([^"']+)["']/i.exec(inputMatch[0]);
        if (nameMatch) field.name = nameMatch[1];
        if (typeMatch) field.type = typeMatch[1].toLowerCase();
        else if (inputMatch[0].toLowerCase().indexOf('<textarea') === 0) field.type = 'textarea';
        else if (inputMatch[0].toLowerCase().indexOf('<select') === 0) field.type = 'select';
        else field.type = 'text';
        if (field.name) form.fields.push(field);
      }

      forms.push(form);
    }
    return forms;
  }

  function extractTitle(html) {
    var match = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
    return match ? match[1].trim().substring(0, 200) : null;
  }

  function extractMeta(html) {
    var meta = {};
    var metaRegex = /<meta[^>]+>/gi;
    var match;
    while ((match = metaRegex.exec(html)) !== null) {
      var nameMatch = /(?:name|property)\s*=\s*["']([^"']+)["']/i.exec(match[0]);
      var contentMatch = /content\s*=\s*["']([^"']+)["']/i.exec(match[0]);
      if (nameMatch && contentMatch) {
        var key = nameMatch[1].toLowerCase();
        if (key === 'description' || key === 'keywords' || key === 'author' || key === 'generator' ||
            key === 'csrf-token' || key === 'csrf-param') {
          meta[key] = contentMatch[1].substring(0, 500);
        }
      }
    }
    return meta;
  }

  async function fetchPage(url) {
    try {
      var controller = new AbortController();
      var timeoutId = setTimeout(function() { controller.abort(); }, timeout);

      var response = await fetch(url, {
        method: 'GET',
        credentials: 'include',
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
        }
      });

      clearTimeout(timeoutId);

      var contentType = response.headers.get('content-type') || '';
      if (contentType.indexOf('text/html') === -1 && contentType.indexOf('application/xhtml') === -1) {
        return {
          url: url,
          status: response.status,
          contentType: contentType,
          skipped: true,
          reason: 'Non-HTML content type'
        };
      }

      var html = await response.text();

      var title = extractTitle(html);
      var meta = extractMeta(html);
      var links = extractLinks(html, url);
      var forms = extractForms(html, url);

      var headers = {};
      try {
        response.headers.forEach(function(value, key) {
          var lk = key.toLowerCase();
          if (lk === 'server' || lk === 'x-powered-by' || lk === 'x-frame-options' ||
              lk === 'content-security-policy' || lk === 'set-cookie' ||
              lk === 'www-authenticate' || lk === 'x-aspnet-version') {
            headers[key] = value;
          }
        });
      } catch(e) {}

      return {
        url: url,
        finalUrl: response.url,
        redirected: response.redirected,
        status: response.status,
        title: title,
        meta: meta,
        links: links,
        forms: forms.length > 0 ? forms : undefined,
        interestingHeaders: Object.keys(headers).length > 0 ? headers : undefined,
        contentLength: html.length,
        timestamp: Date.now()
      };

    } catch(err) {
      return {
        url: url,
        error: err.name === 'AbortError' ? 'Timeout (' + timeout + 'ms)' : err.message,
        timestamp: Date.now()
      };
    }
  }

  // BFS spider
  queue.push({ url: startUrl, depth: 0 });
  visited[startUrl] = true;

  while (queue.length > 0 && pageCount < maxPages) {
    // Process batch with concurrency
    var batch = [];
    while (batch.length < concurrency && queue.length > 0) {
      batch.push(queue.shift());
    }

    var results = await Promise.all(batch.map(function(item) {
      return fetchPage(item.url).then(function(result) {
        result.depth = item.depth;
        return result;
      });
    }));

    for (var i = 0; i < results.length; i++) {
      var result = results[i];
      pageCount++;

      if (result.error) {
        errors.push({ url: result.url, error: result.error });
        continue;
      }

      if (result.skipped) continue;

      var pageEntry = {
        url: result.url,
        finalUrl: result.finalUrl !== result.url ? result.finalUrl : undefined,
        status: result.status,
        title: result.title,
        depth: result.depth,
        forms: result.forms,
        meta: result.meta,
        interestingHeaders: result.interestingHeaders,
        linkCount: result.links ? result.links.length : 0
      };

      sitemap.push(pageEntry);

      // Queue discovered links for next depth
      if (result.links && result.depth < maxDepth) {
        for (var j = 0; j < result.links.length; j++) {
          var link = result.links[j];
          if (!visited[link] && pageCount + queue.length < maxPages) {
            visited[link] = true;
            queue.push({ url: link, depth: result.depth + 1 });
          }
        }
      }
    }
  }

  // Build summary
  var formPages = sitemap.filter(function(p) { return p.forms && p.forms.length > 0; });
  var uniqueHosts = {};
  sitemap.forEach(function(p) {
    try { uniqueHosts[new URL(p.url).hostname] = true; } catch(e) {}
  });

  return {
    summary: {
      startUrl: startUrl,
      pagesVisited: sitemap.length,
      errors: errors.length,
      maxDepthReached: maxDepth,
      pagesWithForms: formPages.length,
      uniqueHosts: Object.keys(uniqueHosts)
    },
    sitemap: sitemap,
    formLocations: formPages.map(function(p) {
      return { url: p.url, title: p.title, forms: p.forms };
    }),
    errors: errors.length > 0 ? errors : undefined,
    timestamp: Date.now()
  };
})
