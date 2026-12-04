/**
 * channel.js - Base channel interface/mixin for C2 communications.
 */

class Channel {
  constructor(opts = {}) {
    this._handlers = [];
    this._connected = false;
    this._queue = [];
    this._sessionId = null;
    this._encKey = null;
    this._seqOut = 0;
    this._seqIn = 0;
    this._config = Object.assign({
      maxQueueSize: 500,
      encryptionEnabled: true,
    }, opts);
  }

  async connect() {
    this._connected = true;
    this._flushQueue();
  }

  disconnect() {
    this._connected = false;
  }

  isConnected() {
    return this._connected;
  }

  onMessage(callback) {
    if (typeof callback === 'function') {
      this._handlers.push(callback);
    }
  }

  offMessage(callback) {
    this._handlers = this._handlers.filter(h => h !== callback);
  }

  async send(data) {
    if (!this._connected) {
      if (this._queue.length < this._config.maxQueueSize) {
        this._queue.push(data);
      }
      return;
    }
    const payload = await this._preparePayload(data);
    return this._transmit(payload);
  }

  async _preparePayload(data) {
    const json = JSON.stringify(data);
    if (this._config.encryptionEnabled) {
      if (!this._encKey) {
        throw new Error('Encryption key not ready');
      }
      return this._encrypt(json);
    }
    return json;
  }

  async _parsePayload(raw) {
    if (this._config.encryptionEnabled && this._encKey) {
      if (raw instanceof ArrayBuffer || raw instanceof Uint8Array) {
        const decrypted = await this._decrypt(raw);
        return JSON.parse(decrypted);
      }
      if (typeof raw === 'string') {
        const decrypted = await this._decrypt(raw);
        return JSON.parse(decrypted);
      }
    }
    if (typeof raw === 'string') {
      return JSON.parse(raw);
    }
    const text = new TextDecoder().decode(raw);
    return JSON.parse(text);
  }

  _dispatch(msg) {
    for (const handler of this._handlers) {
      try { handler(msg); } catch (_) {}
    }
  }

  async _flushQueue() {
    while (this._queue.length > 0 && this._connected) {
      const msg = this._queue.shift();
      try {
        const payload = await this._preparePayload(msg);
        await this._transmit(payload);
      } catch (e) {
        if (e && e.message && e.message.indexOf('encrypt') !== -1) {
          continue;
        }
        this._queue.unshift(msg);
        break;
      }
    }
  }

  async _importKey(rawKey) {
    this._encKey = await crypto.subtle.importKey(
      'raw', rawKey,
      { name: 'AES-GCM', length: 256 },
      false, ['encrypt', 'decrypt']
    );
  }

  async _encrypt(plaintext) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const seq = this._seqOut++;
    const seqBytes = new Uint8Array(4);
    new DataView(seqBytes.buffer).setUint32(0, seq);
    const encoded = new TextEncoder().encode(plaintext);
    const ciphertext = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: seqBytes }, this._encKey, encoded
    );
    const combined = new Uint8Array(4 + iv.length + ciphertext.byteLength);
    combined.set(seqBytes, 0);
    combined.set(iv, 4);
    combined.set(new Uint8Array(ciphertext), 4 + iv.length);
    return this._toBase64(combined);
  }

  async _decrypt(data) {
    var buf;
    if (typeof data === 'string') {
      buf = this._fromBase64(data);
    } else {
      buf = data instanceof Uint8Array ? data : new Uint8Array(data);
    }
    const seqBytes = buf.slice(0, 4);
    const seq = new DataView(seqBytes.buffer, seqBytes.byteOffset).getUint32(0);
    if (seq < this._seqIn) {
      throw new Error('Replay detected');
    }
    this._seqIn = seq + 1;
    const iv = buf.slice(4, 16);
    const ciphertext = buf.slice(16);
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv, additionalData: seqBytes }, this._encKey, ciphertext
    );
    return new TextDecoder().decode(decrypted);
  }

  _toBase64(uint8Array) {
    var binary = '';
    for (var i = 0; i < uint8Array.length; i++) {
      binary += String.fromCharCode(uint8Array[i]);
    }
    return btoa(binary);
  }

  _fromBase64(b64) {
    var binary = atob(b64);
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  async _transmit(payload) {
    throw new Error('Channel._transmit() must be implemented by subclass');
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = Channel;
}
