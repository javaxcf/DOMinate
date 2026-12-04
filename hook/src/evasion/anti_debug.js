/**
 * anti_debug.js - DevTools / debugger detection and countermeasures.
 */

const AntiDebug = (() => {
  let _running = false;
  let _intervalId = null;
  let _detected = false;
  let _onDetect = null;
  let _pauseComms = null;
  let _clearSensitive = null;

  function _checkWindowSize() {
    const wDiff = window.outerWidth - window.innerWidth;
    const hDiff = window.outerHeight - window.innerHeight;
    return wDiff > 200 || hDiff > 200;
  }

  function _checkConsoleTiming() {
    let detected = false;
    const threshold = 50;
    try {
      const el = new Image();
      Object.defineProperty(el, 'id', { get() { detected = true; return ''; } });
      console.debug('%c', el);
    } catch (_) {}
    if (detected) return true;
    try {
      const t0 = performance.now();
      (function(){}).constructor('debugger')();
      const t1 = performance.now();
      if (t1 - t0 > threshold) return true;
    } catch (_) {}
    return false;
  }

  function _checkDateTiming() {
    const t0 = Date.now();
    for (let i = 0; i < 100; i++) {}
    return (Date.now() - t0) > 100;
  }

  function _runChecks() {
    return _checkWindowSize() || _checkConsoleTiming() || _checkDateTiming();
  }

  function _handleDetection() {
    if (_detected) return;
    _detected = true;
    if (typeof _pauseComms === 'function') try { _pauseComms(); } catch (_) {}
    if (typeof _clearSensitive === 'function') try { _clearSensitive(); } catch (_) {}
    if (typeof _onDetect === 'function') try { _onDetect(); } catch (_) {}
  }

  function start(opts = {}) {
    if (_running) return;
    _running = true;
    _detected = false;
    const minInterval = opts.minInterval || 3000;
    const maxInterval = opts.maxInterval || 15000;
    _onDetect = opts.onDetect || null;
    _pauseComms = opts.pauseComms || null;
    _clearSensitive = opts.clearSensitive || null;

    if (typeof Jitter !== 'undefined' && Jitter.jitteredInterval) {
      _intervalId = Jitter.jitteredInterval(() => {
        if (_runChecks()) _handleDetection();
      }, minInterval, maxInterval);
    } else {
      function tick() {
        if (!_running) return;
        if (_runChecks()) _handleDetection();
        const delay = minInterval + Math.floor(Math.random() * (maxInterval - minInterval));
        _intervalId = setTimeout(tick, delay);
      }
      tick();
    }
  }

  function stop() {
    _running = false;
    if (_intervalId !== null) {
      if (typeof Jitter !== 'undefined' && Jitter.clearJitteredInterval) {
        Jitter.clearJitteredInterval(_intervalId);
      } else {
        clearTimeout(_intervalId);
      }
      _intervalId = null;
    }
  }

  function isDebugging() { return _runChecks(); }
  function reset() { _detected = false; }

  return { start, stop, isDebugging, reset };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = AntiDebug;
}
