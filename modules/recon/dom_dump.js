// Full page DOM dump with forms, links, scripts, metadata
(async function(args, report) {
  var includeHtml = !(args && args.include_html === false);
  var includeStorage = !(args && args.include_storage === false);
  var includeForms = !(args && args.include_forms === false);
  var maxHtml = (args && args.max_html_size) || 500000;

  var result = {
    url: window.location.href,
    title: document.title,
    referrer: document.referrer,
    timestamp: Date.now()
  };

  if (includeHtml) {
    var html = document.documentElement.outerHTML;
    result.html = html.length > maxHtml ? html.substring(0, maxHtml) + '...[truncated]' : html;
    result.htmlSize = html.length;
  }

  result.cookies = document.cookie;

  if (includeStorage) {
    result.localStorage = {};
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        result.localStorage[k] = localStorage.getItem(k);
      }
    } catch(e) { result.localStorage = { error: e.message }; }

    result.sessionStorage = {};
    try {
      for (var j = 0; j < sessionStorage.length; j++) {
        var sk = sessionStorage.key(j);
        result.sessionStorage[sk] = sessionStorage.getItem(sk);
      }
    } catch(e) { result.sessionStorage = { error: e.message }; }
  }

  if (includeForms) {
    result.forms = [];
    var forms = document.querySelectorAll('form');
    for (var f = 0; f < forms.length; f++) {
      var form = forms[f];
      var fields = [];
      var inputs = form.querySelectorAll('input, textarea, select');
      for (var fi = 0; fi < inputs.length; fi++) {
        var inp = inputs[fi];
        fields.push({
          tag: inp.tagName.toLowerCase(),
          type: inp.type || null,
          name: inp.name || null,
          id: inp.id || null,
          value: inp.type === 'password' ? '[password field]' : (inp.value || '').substring(0, 200),
          placeholder: inp.placeholder || null,
          required: inp.required || false
        });
      }
      result.forms.push({
        action: form.action,
        method: form.method,
        id: form.id || null,
        name: form.name || null,
        fields: fields
      });
    }
  }

  result.links = [];
  var links = document.querySelectorAll('a[href]');
  for (var l = 0; l < Math.min(links.length, 200); l++) {
    result.links.push({
      href: links[l].href,
      text: (links[l].textContent || '').trim().substring(0, 100),
      target: links[l].target || null
    });
  }

  result.scripts = [];
  var scripts = document.querySelectorAll('script');
  for (var s = 0; s < scripts.length; s++) {
    var scr = scripts[s];
    var entry = { src: scr.src || null };
    if (!scr.src && scr.textContent) {
      var content = scr.textContent;
      var hash = 0;
      for (var h = 0; h < content.length; h++) {
        hash = ((hash << 5) - hash) + content.charCodeAt(h);
        hash |= 0;
      }
      entry.inlineHash = hash >>> 0;
      entry.inlineLength = content.length;
    }
    result.scripts.push(entry);
  }

  result.meta = [];
  var metas = document.querySelectorAll('meta');
  for (var m = 0; m < metas.length; m++) {
    var meta = metas[m];
    result.meta.push({
      name: meta.name || meta.getAttribute('property') || meta.httpEquiv || null,
      content: (meta.content || '').substring(0, 500)
    });
  }

  result.iframes = [];
  var iframes = document.querySelectorAll('iframe');
  for (var ifr = 0; ifr < iframes.length; ifr++) {
    result.iframes.push({
      src: iframes[ifr].src || null,
      name: iframes[ifr].name || null,
      sandbox: iframes[ifr].sandbox ? iframes[ifr].sandbox.toString() : null
    });
  }

  return result;
})
