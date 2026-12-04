import React, { useEffect, useState, useCallback } from 'react';
import {
  getHooklets, createHooklet, updateHooklet, buildHooklet,
  deleteHooklet, getAvailableModules, getHookletPayloadUrl,
} from '../api';

const STATUS_COLORS = {
  compiled: 'bg-green-500',
  draft:    'bg-yellow-500',
};

const CATEGORY_COLORS = {
  recon:      'bg-cyan-900/50 text-cyan-400',
  creds:      'bg-red-900/50 text-red-400',
  spy:        'bg-purple-900/50 text-purple-400',
  network:    'bg-blue-900/50 text-blue-400',
  cloud:      'bg-orange-900/50 text-orange-400',
  manipulate: 'bg-pink-900/50 text-pink-400',
  persist:    'bg-yellow-900/50 text-yellow-400',
  spread:     'bg-red-900/50 text-red-400',
  exfil:      'bg-green-900/50 text-green-400',
};

function formatSize(bytes) {
  if (!bytes) return '-';
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export default function Hooklets() {
  const [hooklets, setHooklets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState(null);

  const fetchHooklets = useCallback(async () => {
    try {
      const data = await getHooklets();
      setHooklets(data.hooklets || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchHooklets(); }, [fetchHooklets]);

  async function handleBuild(id) {
    try {
      await buildHooklet(id);
      fetchHooklets();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDelete(id) {
    try {
      await deleteHooklet(id);
      fetchHooklets();
    } catch (err) {
      setError(err.message);
    }
  }

  function handleCopyUrl(id) {
    const url = window.location.origin + getHookletPayloadUrl(id);
    navigator.clipboard.writeText(url).catch(() => {});
  }

  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center h-64">
        <span className="text-gray-500">Loading hooklets...</span>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-200">Hooklets</h2>
          <p className="text-gray-500 text-sm mt-1">
            Compiled JS payloads — hook.js + bundled modules
          </p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white text-sm rounded-md
                     transition-colors focus:outline-none focus:ring-2 focus:ring-red-500/50"
        >
          + New Hooklet
        </button>
      </div>

      {error && (
        <div className="bg-red-900/30 border border-red-800 rounded-lg px-4 py-2 text-red-400 text-sm">
          {error}
          <button onClick={() => setError(null)} className="ml-3 text-red-500 hover:text-red-300">&times;</button>
        </div>
      )}

      {hooklets.length === 0 ? (
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-12 text-center">
          <p className="text-gray-500">No hooklets yet.</p>
          <p className="text-gray-600 text-sm mt-1">
            Create a hooklet by selecting modules, then compile it into a JS payload.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 grid-cols-1 lg:grid-cols-2 xl:grid-cols-3">
          {hooklets.map((h) => (
            <HookletCard
              key={h.id}
              hooklet={h}
              onBuild={handleBuild}
              onDelete={handleDelete}
              onEdit={setEditing}
              onCopyUrl={handleCopyUrl}
            />
          ))}
        </div>
      )}

      {showCreate && (
        <HookletEditor
          hooklet={null}
          onClose={() => setShowCreate(false)}
          onSaved={() => { setShowCreate(false); fetchHooklets(); }}
        />
      )}

      {editing && (
        <HookletEditor
          hooklet={editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); fetchHooklets(); }}
        />
      )}
    </div>
  );
}


function HookletCard({ hooklet, onBuild, onDelete, onEdit, onCopyUrl }) {
  const h = hooklet;
  const isCompiled = h.status === 'compiled';
  const statusColor = STATUS_COLORS[h.status] || 'bg-gray-500';

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-lg p-4 space-y-3">
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${statusColor}`} />
            <h3 className="text-sm font-semibold text-gray-200">{h.name}</h3>
          </div>
          {h.description && (
            <p className="text-xs text-gray-500 mt-0.5">{h.description}</p>
          )}
        </div>
        <span className={`badge ${isCompiled ? 'bg-green-900/50 text-green-400' : 'bg-gray-800 text-gray-400'}`}>
          {h.status}
        </span>
      </div>

      <div className="space-y-1">
        <span className="text-xs text-gray-600">Modules ({(h.modules || []).length}):</span>
        <div className="flex flex-wrap gap-1">
          {(h.modules || []).map((m, i) => {
            const cat = m.split('/')[0];
            const color = CATEGORY_COLORS[cat] || 'bg-gray-800 text-gray-400';
            return (
              <span key={i} className={`badge ${color}`}>{m}</span>
            );
          })}
        </div>
      </div>

      {((h.persistence && h.persistence.length > 0) || h.alt_comms) && (
        <div className="flex flex-wrap gap-1">
          {(h.persistence || []).map((p) => (
            <span key={p} className="badge bg-yellow-900/50 text-yellow-400">{p}</span>
          ))}
          {h.alt_comms && (
            <span className="badge bg-blue-900/50 text-blue-400">{h.alt_comms}</span>
          )}
        </div>
      )}

      <div className="flex items-center gap-4 text-xs text-gray-500">
        <div>
          <span className="text-gray-600">Size: </span>
          <span className="font-mono">{formatSize(h.payload_size)}</span>
        </div>
        <div>
          <span className="text-gray-600">Obfuscation: </span>
          <span>{h.obfuscation}</span>
        </div>
        {h.sessions_hooked > 0 && (
          <div>
            <span className="text-gray-600">Hooked: </span>
            <span className="text-red-400 font-medium">{h.sessions_hooked}</span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 pt-1 border-t border-gray-800">
        <button
          onClick={() => onEdit(h)}
          className="px-2.5 py-1 bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs rounded transition-colors"
        >
          Edit
        </button>
        <button
          onClick={() => onBuild(h.id)}
          className="px-2.5 py-1 bg-red-600 hover:bg-red-500 text-white text-xs rounded transition-colors"
        >
          {isCompiled ? 'Rebuild' : 'Build'}
        </button>
        {isCompiled && (
          <button
            onClick={() => onCopyUrl(h.id)}
            className="px-2.5 py-1 bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs rounded transition-colors"
            title="Copy payload URL"
          >
            Copy URL
          </button>
        )}
        <button
          onClick={() => onDelete(h.id)}
          className="px-2.5 py-1 bg-gray-800 hover:bg-red-900 text-gray-400 hover:text-red-400
                     text-xs rounded transition-colors ml-auto"
        >
          Delete
        </button>
      </div>
    </div>
  );
}


function HookletEditor({ hooklet, onClose, onSaved }) {
  const isNew = !hooklet;
  const [form, setForm] = useState({
    name: hooklet?.name || '',
    description: hooklet?.description || '',
    modules: hooklet?.modules || [],
    obfuscation: hooklet?.obfuscation || 1,
    persistence: hooklet?.persistence || [],
    alt_comms: hooklet?.alt_comms || '',
  });
  const [availableModules, setAvailableModules] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    getAvailableModules()
      .then((data) => setAvailableModules(data.modules || []))
      .catch(() => {});
  }, []);

  function toggleModule(path) {
    setForm((prev) => {
      const has = prev.modules.includes(path);
      return {
        ...prev,
        modules: has
          ? prev.modules.filter((m) => m !== path)
          : [...prev.modules, path],
      };
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.name.trim()) {
      setError('Name is required');
      return;
    }
    if (form.modules.length === 0) {
      setError('Select at least one module');
      return;
    }

    setSaving(true);
    setError('');
    try {
      if (isNew) {
        await createHooklet(form);
      } else {
        await updateHooklet(hooklet.id, form);
      }
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const grouped = {};
  for (const m of availableModules) {
    if (!grouped[m.category]) grouped[m.category] = [];
    grouped[m.category].push(m);
  }

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50" onClick={onClose}>
      <div
        className="bg-gray-900 border border-gray-800 rounded-lg w-full max-w-lg p-6 max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-lg font-semibold text-gray-200 mb-4">
          {isNew ? 'New Hooklet' : `Edit: ${hooklet.name}`}
        </h3>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm text-gray-400 mb-1">Name</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3 py-2 bg-neutral-900 border border-gray-700 rounded-md text-gray-200
                         text-sm focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500/30"
              placeholder="Credential Harvester"
              autoFocus
            />
          </div>

          <div>
            <label className="block text-sm text-gray-400 mb-1">Description</label>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 bg-neutral-900 border border-gray-700 rounded-md text-gray-200
                         text-sm focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500/30"
              placeholder="Keylogger + cookie steal + form grabber"
            />
          </div>

          <div>
            <label className="block text-sm text-gray-400 mb-2">
              Modules ({form.modules.length} selected)
            </label>
            <div className="bg-neutral-900 border border-gray-700 rounded-md p-3 space-y-3 max-h-52 overflow-y-auto">
              {Object.keys(grouped).length === 0 ? (
                <p className="text-gray-600 text-xs">Loading modules...</p>
              ) : (
                Object.entries(grouped).map(([category, mods]) => {
                  const catColor = CATEGORY_COLORS[category] || 'text-gray-400';
                  return (
                    <div key={category}>
                      <div className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">
                        {category}
                      </div>
                      <div className="space-y-1">
                        {mods.map((m) => {
                          const selected = form.modules.includes(m.path);
                          return (
                            <label
                              key={m.path}
                              className={`flex items-center gap-2 px-2 py-1 rounded cursor-pointer text-sm transition-colors ${
                                selected
                                  ? 'bg-gray-800 text-gray-200'
                                  : 'text-gray-500 hover:text-gray-300 hover:bg-gray-800/50'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={selected}
                                onChange={() => toggleModule(m.path)}
                                className="accent-red-500"
                              />
                              <span className="font-mono text-xs">{m.name}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div>
            <label className="block text-sm text-gray-400 mb-1">Obfuscation Level</label>
            <select
              value={form.obfuscation}
              onChange={(e) => setForm({ ...form, obfuscation: parseInt(e.target.value) })}
              className="w-full px-3 py-2 bg-neutral-900 border border-gray-700 rounded-md text-gray-200
                         text-sm focus:outline-none focus:border-red-500"
            >
              <option value={1}>1 — Minify</option>
              <option value={2}>2 — Minify + Variable Morphing</option>
              <option value={3}>3 — Full Obfuscation</option>
            </select>
          </div>

          {/* Persistence */}
          <div>
            <label className="block text-sm text-gray-400 mb-2">
              Persistence ({form.persistence.length} selected)
            </label>
            <div className="bg-neutral-900 border border-gray-700 rounded-md p-3 space-y-1">
              {[
                { key: 'service_worker', label: 'ServiceWorker', desc: 'Intercepts navigations to re-inject hook' },
                { key: 'cache_poison', label: 'Cache Poison', desc: 'Poisons Cache API entries with hook-injected versions' },
                { key: 'push_notif', label: 'Push Notifications', desc: 'Reactivates hook via Web Push (if permitted)' },
                { key: 'storage', label: 'Storage Layer', desc: 'IndexedDB/localStorage for config & loot queue' },
              ].map((p) => {
                const selected = form.persistence.includes(p.key);
                return (
                  <label
                    key={p.key}
                    className={`flex items-center gap-2 px-2 py-1.5 rounded cursor-pointer text-sm transition-colors ${
                      selected
                        ? 'bg-gray-800 text-gray-200'
                        : 'text-gray-500 hover:text-gray-300 hover:bg-gray-800/50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() =>
                        setForm((prev) => ({
                          ...prev,
                          persistence: selected
                            ? prev.persistence.filter((k) => k !== p.key)
                            : [...prev.persistence, p.key],
                        }))
                      }
                      className="accent-red-500"
                    />
                    <div>
                      <span className="font-mono text-xs">{p.label}</span>
                      <span className="text-xs text-gray-600 ml-2">{p.desc}</span>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Alt Comms */}
          <div>
            <label className="block text-sm text-gray-400 mb-1">Alt Comms Channel</label>
            <select
              value={form.alt_comms}
              onChange={(e) => setForm({ ...form, alt_comms: e.target.value })}
              className="w-full px-3 py-2 bg-neutral-900 border border-gray-700 rounded-md text-gray-200
                         text-sm focus:outline-none focus:border-red-500"
            >
              <option value="">WebSocket only (default)</option>
              <option value="xhr_poll">XHR Long Polling (fallback for WS-blocked envs)</option>
              <option value="sse">Server-Sent Events (SSE stream + POST)</option>
              <option value="dns_exfil">DNS Exfil (send-only, bypasses CSP)</option>
              <option value="webrtc">WebRTC Data Channel (P2P, bypasses proxy)</option>
            </select>
          </div>

          {error && <p className="text-red-400 text-xs">{error}</p>}

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-red-600 hover:bg-red-500 disabled:bg-gray-700 text-white text-sm
                         rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-red-500/50"
            >
              {saving ? 'Saving...' : isNew ? 'Create Hooklet' : 'Save Changes'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-gray-500 hover:text-gray-300 text-sm transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
