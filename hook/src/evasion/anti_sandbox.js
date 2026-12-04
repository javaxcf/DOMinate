/**
 * anti_sandbox.js - Sandbox / VM / headless-browser detection.
 * Returns confidence score 0-100.
 */

const AntiSandbox = (() => {
  const _checks = [];

  _checks.push({
    name: 'webgl_renderer', weight: 25,
    run() {
      try {
        const c = document.createElement('canvas');
        const gl = c.getContext('webgl') || c.getContext('experimental-webgl');
        if (!gl) return 0;
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        if (!dbg) return 0;
        const renderer = (gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '').toLowerCase();
        const vendor = (gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) || '').toLowerCase();
        const indicators = [
          'vmware', 'virtualbox', 'parallels', 'hyper-v', 'qemu', 'xen',
          'bochs', 'kvm', 'bhyve', 'swiftshader', 'llvmpipe', 'mesa',
          'chromium', 'basic render', 'microsoft basic',
        ];
        const combined = renderer + ' ' + vendor;
        for (const ind of indicators) {
          if (combined.indexOf(ind) !== -1) return 1;
        }
        return 0;
      } catch (_) { return 0; }
    },
  });

  _checks.push({
    name: 'canvas_consistency', weight: 10,
    run() {
      try {
        const c = document.createElement('canvas');
        c.width = 200; c.height = 50;
        const ctx = c.getContext('2d');
        ctx.textBaseline = 'top';
        ctx.font = '14px Arial';
        ctx.fillStyle = '#f60';
        ctx.fillRect(125, 1, 62, 20);
        ctx.fillStyle = '#069';
        ctx.fillText('BIF.fp', 2, 15);
        ctx.fillStyle = 'rgba(102,204,0,0.7)';
        ctx.fillText('BIF.fp', 4, 17);
        const d = c.toDataURL();
        if (d.length < 100) return 1;
        return 0;
      } catch (_) { return 0.5; }
    },
  });

  _checks.push({
    name: 'hardware_concurrency', weight: 15,
    run() {
      const cores = navigator.hardwareConcurrency;
      if (typeof cores === 'undefined') return 0.3;
      if (cores <= 1) return 1;
      if (cores === 2) return 0.6;
      return 0;
    },
  });

  _checks.push({
    name: 'headless_indicators', weight: 30,
    run() {
      let score = 0;
      if (navigator.webdriver) score += 0.4;
      const props = [
        '__selenium_unwrapped', '__webdriver_evaluate', '__driver_evaluate',
        '__webdriver_script_function', '__webdriver_script_func',
        '__webdriver_script_fn', '__fxdriver_unwrapped',
        '__phantomas', '_phantom', 'phantom', 'callPhantom',
        '_selenium', 'calledSelenium', '_Selenium_IDE_Recorder',
        '__nightmare', 'domAutomation', 'domAutomationController',
        '__playwright', '__pw_manual',
      ];
      for (const p of props) {
        if (p in window) { score += 0.3; break; }
      }
      if (document.documentElement) {
        for (const a of document.documentElement.getAttributeNames()) {
          if (a.indexOf('webdriver') !== -1 || a.indexOf('selenium') !== -1) {
            score += 0.2; break;
          }
        }
      }
      const ua = (navigator.userAgent || '').toLowerCase();
      if (ua.indexOf('headless') !== -1) score += 0.3;
      if (navigator.userAgentData && navigator.userAgentData.brands) {
        var brands = navigator.userAgentData.brands.map(function(b) { return b.brand.toLowerCase(); });
        if (brands.some(function(b) { return b.indexOf('headless') !== -1; })) score += 0.3;
      }
      if (!navigator.languages || navigator.languages.length === 0) score += 0.1;
      return Math.min(score, 1);
    },
  });

  _checks.push({
    name: 'screen_properties', weight: 15,
    run() {
      let score = 0;
      const w = screen.width, h = screen.height;
      if (w === 800 && h === 600) score += 0.7;
      if (w < 800 || h < 600) score += 0.5;
      if (screen.colorDepth < 24) score += 0.3;
      if (typeof window.outerWidth !== 'undefined' && window.outerWidth === 0) score += 0.5;
      return Math.min(score, 1);
    },
  });

  _checks.push({
    name: 'permission_anomaly', weight: 5,
    run() {
      try {
        if (typeof Notification !== 'undefined' && Notification.permission === 'denied') return 0.4;
      } catch (_) {}
      return 0;
    },
  });

  function analyse() {
    let totalWeight = 0, weightedSum = 0;
    const details = {};
    for (const check of _checks) {
      try {
        const result = check.run();
        details[check.name] = result;
        weightedSum += result * check.weight;
        totalWeight += check.weight;
      } catch (_) { details[check.name] = null; }
    }
    const score = totalWeight > 0 ? Math.round((weightedSum / totalWeight) * 100) : 0;
    return { score, details };
  }

  function isSandbox(threshold = 50) {
    return analyse().score >= threshold;
  }

  return { analyse, isSandbox };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = AntiSandbox;
}
