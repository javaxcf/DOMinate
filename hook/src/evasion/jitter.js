/**
 * jitter.js - Timing randomization utilities.
 */

const Jitter = (() => {
  const _active = new Map();
  let _idCounter = 0;

  function _rand(min, max) {
    const range = max - min;
    if (range <= 0) return min;
    try {
      const arr = new Uint32Array(1);
      crypto.getRandomValues(arr);
      return min + (arr[0] % (range + 1));
    } catch (_) {
      return min + Math.floor(Math.random() * (range + 1));
    }
  }

  function jitteredInterval(fn, minMs, maxMs) {
    const id = ++_idCounter;
    let timerId = null;
    let stopped = false;

    function schedule() {
      if (stopped) return;
      const delay = _rand(minMs, maxMs);
      timerId = setTimeout(() => {
        if (stopped) return;
        try { fn(); } catch (_) {}
        schedule();
      }, delay);
    }

    _active.set(id, () => {
      stopped = true;
      if (timerId !== null) clearTimeout(timerId);
    });

    schedule();
    return id;
  }

  function clearJitteredInterval(id) {
    const cancel = _active.get(id);
    if (cancel) { cancel(); _active.delete(id); }
  }

  function jitteredDelay(fn, baseMs, variance) {
    const lo = Math.max(0, baseMs - variance);
    const hi = baseMs + variance;
    const delay = _rand(lo, hi);
    return new Promise((resolve, reject) => {
      setTimeout(() => {
        try { resolve(fn()); }
        catch (e) { reject(e); }
      }, delay);
    });
  }

  function sleep(baseMs, variance = 0) {
    return jitteredDelay(() => {}, baseMs, variance);
  }

  function cancelAll() {
    for (const cancel of _active.values()) cancel();
    _active.clear();
  }

  return { jitteredInterval, clearJitteredInterval, jitteredDelay, sleep, cancelAll, _rand };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = Jitter;
}
