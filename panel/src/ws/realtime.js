/**
 * WebSocket real-time event manager.
 * Connects to the C2 /ws endpoint, auto-reconnects, and provides
 * a subscribe/unsubscribe event emitter pattern for React components.
 *
 * Event types dispatched by the C2:
 *   - session_new      : new browser hooked
 *   - session_update    : session status changed
 *   - task_complete     : a task finished (result available)
 *   - loot_new          : new loot item captured
 */

import { getUser } from '../api.js';

const _VALID_WS_EVENTS = new Set([
  'session_new', 'session_update', 'task_complete', 'loot_new',
  'hooklet_deployed', 'hooklet_undeployed', 'error',
]);

class RealtimeClient {
  constructor() {
    this._ws = null;
    this._listeners = {};        // { eventType: Set<callback> }
    this._globalListeners = new Set();
    this._reconnectTimer = null;
    this._reconnectDelay = 2000; // ms, doubles on each failure up to 30s
    this._maxDelay = 30000;
    this._currentDelay = this._reconnectDelay;
    this._intentionalClose = false;
  }

  connect() {
    if (this._ws && (this._ws.readyState === WebSocket.OPEN || this._ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    if (!getUser()) return;

    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const host = import.meta.env.VITE_WS_HOST || window.location.host;
    const url = `${proto}://${host}/ws`;

    this._intentionalClose = false;

    try {
      this._ws = new WebSocket(url);
    } catch {
      this._scheduleReconnect();
      return;
    }

    this._ws.onopen = () => {
      this._currentDelay = this._reconnectDelay;
      try {
        this._ws.send(JSON.stringify({ type: 'auth' }));
      } catch {}
      this._dispatch('_connected', { timestamp: Date.now() });
    };

    this._ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (!msg || typeof msg !== 'object' || typeof (msg.type || msg.event) !== 'string') {
          return;
        }
        const eventType = msg.type || msg.event;
        if (!_VALID_WS_EVENTS.has(eventType)) {
          return;
        }
        this._dispatch(eventType, msg);
        this._dispatch('*', msg);
      } catch {
        // ignore non-JSON frames
      }
    };

    this._ws.onclose = () => {
      this._dispatch('_disconnected', { timestamp: Date.now() });
      if (!this._intentionalClose) {
        this._scheduleReconnect();
      }
    };

    this._ws.onerror = () => {
      // onclose will fire after onerror, which triggers reconnect
    };
  }

  disconnect() {
    this._intentionalClose = true;
    clearTimeout(this._reconnectTimer);
    if (this._ws) {
      this._ws.close();
      this._ws = null;
    }
  }

  /**
   * Subscribe to a specific event type.
   * Use '*' for all events.
   * Returns an unsubscribe function.
   */
  subscribe(eventType, callback) {
    if (!this._listeners[eventType]) {
      this._listeners[eventType] = new Set();
    }
    this._listeners[eventType].add(callback);

    return () => {
      this._listeners[eventType]?.delete(callback);
    };
  }

  /**
   * Subscribe to all events (convenience).
   */
  onAny(callback) {
    this._globalListeners.add(callback);
    return () => this._globalListeners.delete(callback);
  }

  get connected() {
    return this._ws?.readyState === WebSocket.OPEN;
  }

  // --- internal ---

  _dispatch(eventType, data) {
    const listeners = this._listeners[eventType];
    if (listeners) {
      listeners.forEach((cb) => {
        try { cb(data); } catch (e) { console.error('[WS] listener error:', e); }
      });
    }
    // also fire global
    this._globalListeners.forEach((cb) => {
      try { cb(eventType, data); } catch (e) { console.error('[WS] global listener error:', e); }
    });
  }

  _scheduleReconnect() {
    clearTimeout(this._reconnectTimer);
    this._reconnectTimer = setTimeout(() => {
      this.connect();
    }, this._currentDelay);
    this._currentDelay = Math.min(this._currentDelay * 2, this._maxDelay);
  }
}

// Singleton
const realtime = new RealtimeClient();
export default realtime;
