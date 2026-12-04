/**
 * dom_blend.js - DOM blending / camouflage module.
 */

const DOMBlend = (() => {
  const _decoys = [];

  function _analysePagePatterns() {
    const classNames = [], ids = [], tagCounts = {};
    const all = document.querySelectorAll('*');
    const n = Math.min(all.length, 200);
    for (let i = 0; i < n; i++) {
      const el = all[i];
      if (el.className && typeof el.className === 'string') {
        el.className.split(/\s+/).forEach(c => {
          if (c.length > 2 && c.length < 30) classNames.push(c);
        });
      }
      if (el.id && el.id.length > 2 && el.id.length < 30) ids.push(el.id);
      const tag = el.tagName.toLowerCase();
      tagCounts[tag] = (tagCounts[tag] || 0) + 1;
    }
    return { classNames, ids, tagCounts };
  }

  function _deriveConventions(patterns) {
    const conv = { prefixes: [], separators: ['-', '_', ''], suffixes: [] };
    const pc = {};
    for (const cls of patterns.classNames) {
      for (const sep of ['-', '_']) {
        const parts = cls.split(sep);
        if (parts.length >= 2 && parts[0].length >= 2) {
          pc[parts[0]] = (pc[parts[0]] || 0) + 1;
        }
      }
    }
    for (const [p, c] of Object.entries(pc)) { if (c >= 2) conv.prefixes.push(p); }
    if (conv.prefixes.length === 0) {
      conv.prefixes = ['app', 'ui', 'content', 'page', 'main', 'wrapper'];
    }
    conv.suffixes = [
      'container', 'wrapper', 'inner', 'content', 'block', 'item', 'text',
      'label', 'group', 'section', 'panel', 'box', 'row', 'col', 'cell',
      'view', 'layer', 'area',
    ];
    return conv;
  }

  function _pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function _genClass(c) { return _pick(c.prefixes) + _pick(c.separators) + _pick(c.suffixes); }
  function _genId(c) {
    const s = _pick(c.separators);
    return _pick(c.prefixes) + s + _pick(c.suffixes) + s + (Math.floor(Math.random() * 900) + 100);
  }

  function _genUniqueId(conv) {
    for (var attempt = 0; attempt < 10; attempt++) {
      var id = _genId(conv);
      if (!document.getElementById(id)) return id;
    }
    return _genId(conv) + Date.now();
  }

  function _detectFramework() {
    if (document.querySelector('[data-reactroot],[data-reactid]')) return 'react';
    if (document.querySelector('[data-v-]') || document.querySelector('.__vue')) return 'vue';
    if (document.querySelector('[ng-app],[ng-controller],[_ngcontent]')) return 'ng';
    return null;
  }

  function _createDecoy(conv) {
    const tags = ['div', 'span', 'section', 'aside', 'article', 'p'];
    const el = document.createElement(_pick(tags));
    el.className = _genClass(conv);
    el.id = _genUniqueId(conv);
    el.setAttribute('style',
      'position:absolute;clip-path:inset(100%);overflow:hidden;pointer-events:none');
    el.textContent = ' ';
    var fw = _detectFramework();
    if (fw && Math.random() > 0.5) {
      var fwAttrs = {
        react: 'data-reactid',
        vue: 'data-v-' + Math.random().toString(36).slice(2, 10),
        ng: 'ng-reflect-class'
      };
      el.setAttribute(fwAttrs[fw] || ('data-' + fw), String(Math.floor(Math.random() * 9999)));
    }
    return el;
  }

  function inject(count = 5) {
    if (!document.body) return;
    const patterns = _analysePagePatterns();
    const conv = _deriveConventions(patterns);
    for (let i = 0; i < count; i++) {
      const decoy = _createDecoy(conv);
      const ch = document.body.children;
      if (ch.length > 0) {
        document.body.insertBefore(decoy, ch[Math.floor(Math.random() * ch.length)]);
      } else {
        document.body.appendChild(decoy);
      }
      _decoys.push(decoy);
    }
  }

  function cleanup() {
    for (const el of _decoys) {
      try { if (el.parentNode) el.parentNode.removeChild(el); } catch (_) {}
    }
    _decoys.length = 0;
  }

  function camouflage(el) {
    const conv = _deriveConventions(_analysePagePatterns());
    el.className = _genClass(conv);
    el.id = _genId(conv);
    return el;
  }

  function realisticClass() {
    const conv = _deriveConventions(_analysePagePatterns());
    return _genClass(conv);
  }

  return { inject, cleanup, camouflage, realisticClass };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = DOMBlend;
}
