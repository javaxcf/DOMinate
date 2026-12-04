// Replace page text, attributes, or HTML content by rules
(async function(args, report) {
  var replacements = (args && args.replacements) || [];
  if (!replacements.length) return { changes: 0, details: [], error: 'no replacements provided', url: window.location.href, timestamp: Date.now() };

  var changes = 0;
  var details = [];

  for (var i = 0; i < replacements.length; i++) {
    var r = replacements[i];
    try {
      if (r.old_text && r.new_text) {
        var walker = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_TEXT, null, false);
        var node;
        var matched = 0;
        while ((node = walker.nextNode())) {
          if (node.nodeValue && node.nodeValue.indexOf(r.old_text) !== -1) {
            node.nodeValue = node.nodeValue.split(r.old_text).join(r.new_text);
            matched++;
          }
        }
        if (matched > 0) {
          changes += matched;
          details.push({ type: 'text_replace', old_text: r.old_text, new_text: r.new_text, nodes_affected: matched });
        }
      } else if (r.selector && r.attribute) {
        var els = document.querySelectorAll(r.selector);
        for (var j = 0; j < els.length; j++) {
          els[j].setAttribute(r.attribute, r.value);
          changes++;
        }
        if (els.length) {
          details.push({ type: 'attribute_swap', selector: r.selector, attribute: r.attribute, elements: els.length });
        }
      } else if (r.selector && r.content !== undefined) {
        var targets = document.querySelectorAll(r.selector);
        for (var k = 0; k < targets.length; k++) {
          targets[k].innerHTML = r.content;
          changes++;
        }
        if (targets.length) {
          details.push({ type: 'html_replace', selector: r.selector, elements: targets.length });
        }
      }
    } catch(e) {
      details.push({ type: 'error', rule: i, message: e.message });
    }
  }

  return { changes: changes, details: details, url: window.location.href, timestamp: Date.now() };
})