import React, { useEffect, useState, useCallback } from 'react';
import { getModules, getModuleSource, createModule, deleteModule } from '../api';

const CATEGORY_COLORS = {
  recon:      'text-cyan-400 border-cyan-800 bg-cyan-950/30',
  creds:      'text-yellow-400 border-yellow-800 bg-yellow-950/30',
  spy:        'text-red-400 border-red-800 bg-red-950/30',
  exploit:    'text-orange-400 border-orange-800 bg-orange-950/30',
  network:    'text-blue-400 border-blue-800 bg-blue-950/30',
  cloud:      'text-sky-400 border-sky-800 bg-sky-950/30',
  persist:    'text-purple-400 border-purple-800 bg-purple-950/30',
  spread:     'text-rose-400 border-rose-800 bg-rose-950/30',
  exfil:      'text-pink-400 border-pink-800 bg-pink-950/30',
  manipulate: 'text-green-400 border-green-800 bg-green-950/30',
  custom:     'text-amber-400 border-amber-800 bg-amber-950/30',
};

function getCatColor(cat) {
  return CATEGORY_COLORS[cat] || 'text-gray-400 border-gray-700 bg-gray-900';
}

const MODULE_TEMPLATE = `(async function(args, report) {
  // args  — parameters passed to the module
  // report — function to send data back to C2 (for persistent modules)
  //
  // For one-shot modules: return your result object.
  // For persistent modules: call report(data) to stream data,
  //   return { persistent: true, stop: function() { /* cleanup */ } }

  var result = {};

  // Your code here...
  result.url = window.location.href;
  result.title = document.title;

  return result;
})`;

export default function Modules() {
  const [modules, setModules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [viewingModule, setViewingModule] = useState(null);
  const [source, setSource] = useState('');
  const [sourceLoading, setSourceLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);

  const fetchModules = useCallback(async () => {
    try {
      const data = await getModules();
      setModules(data.modules || (Array.isArray(data) ? data : []));
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchModules(); }, [fetchModules]);

  const grouped = modules.reduce((acc, mod) => {
    const cat = mod.category || 'uncategorized';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(mod);
    return acc;
  }, {});

  const categories = Object.keys(grouped).sort();

  async function handleViewSource(mod) {
    setViewingModule(mod);
    setSourceLoading(true);
    setSource('');
    try {
      const src = await getModuleSource(mod.category, mod.name);
      setSource(typeof src === 'string' ? src : (src.code || JSON.stringify(src, null, 2)));
    } catch (err) {
      setSource(`// Error loading source: ${err.message}`);
    } finally {
      setSourceLoading(false);
    }
  }

  async function handleDelete(mod) {
    try {
      await deleteModule(mod.category, mod.name);
      setViewingModule(null);
      fetchModules();
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <span className="text-gray-500 text-sm">Loading modules...</span>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-gray-100">Modules</h2>
          <p className="text-sm text-gray-500 mt-0.5">
            {modules.length} modules in {categories.length} categories
          </p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white text-sm rounded-md
                     transition-colors focus:outline-none focus:ring-2 focus:ring-red-500/50"
        >
          + New Module
        </button>
      </div>

      {error && (
        <div className="bg-red-900/30 border border-red-800 text-red-300 text-sm px-4 py-2 rounded-md">
          {error}
          <button onClick={() => setError(null)} className="ml-3 text-red-500 hover:text-red-300">&times;</button>
        </div>
      )}

      {categories.map((cat) => (
        <div key={cat}>
          <h3 className="text-sm font-medium text-gray-400 uppercase tracking-wide mb-3 flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${getCatColor(cat).split(' ')[0].replace('text-', 'bg-')}`} />
            {cat}
            <span className="text-gray-600 text-xs font-normal">({grouped[cat].length})</span>
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 mb-6">
            {grouped[cat].map((mod) => (
              <div
                key={`${mod.category}/${mod.name}`}
                className={`border rounded-lg p-4 cursor-pointer hover:brightness-125 transition-all ${getCatColor(cat)}`}
                onClick={() => handleViewSource(mod)}
              >
                <h4 className="font-mono text-sm font-semibold">{mod.name}</h4>
                <p className="text-xs mt-1 opacity-70">{mod.description || 'No description'}</p>
                {mod.path && (
                  <p className="text-xs mt-2 font-mono opacity-40 truncate">{mod.path}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}

      {modules.length === 0 && (
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-12 text-center text-gray-600 text-sm">
          No modules available. Create your first custom module.
        </div>
      )}

      {viewingModule && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70"
          onClick={() => setViewingModule(null)}
        >
          <div
            className="bg-gray-900 border border-gray-700 rounded-lg w-full max-w-3xl max-h-[80vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3 border-b border-gray-800">
              <div>
                <h3 className="font-mono text-sm text-red-400">{viewingModule.name}</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  {viewingModule.category}/{viewingModule.name}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleDelete(viewingModule)}
                  className="px-2 py-1 text-xs bg-gray-800 hover:bg-red-900 text-gray-400 hover:text-red-400 rounded transition-colors"
                >
                  Delete
                </button>
                <button
                  onClick={() => setViewingModule(null)}
                  className="text-gray-500 hover:text-gray-300 text-lg transition-colors"
                >
                  x
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-4">
              {sourceLoading ? (
                <p className="text-gray-500 text-sm">Loading source...</p>
              ) : (
                <pre className="font-mono text-xs text-gray-300 leading-relaxed whitespace-pre-wrap">
                  {source}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}

      {showCreate && (
        <ModuleEditor
          onClose={() => setShowCreate(false)}
          onSaved={() => { setShowCreate(false); fetchModules(); }}
        />
      )}
    </div>
  );
}


function ModuleEditor({ onClose, onSaved }) {
  const [form, setForm] = useState({
    category: 'custom',
    name: '',
    description: '',
    code: MODULE_TEMPLATE,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.name.trim()) { setError('Name is required'); return; }
    if (!form.code.trim()) { setError('Code is required'); return; }
    if (!/^[a-zA-Z0-9_-]+$/.test(form.name)) {
      setError('Name must be alphanumeric (a-z, 0-9, _, -)');
      return;
    }
    if (!/^[a-zA-Z0-9_-]+$/.test(form.category)) {
      setError('Category must be alphanumeric (a-z, 0-9, _, -)');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await createModule(form);
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50" onClick={onClose}>
      <div
        className="bg-gray-900 border border-gray-800 rounded-lg w-full max-w-2xl p-6 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-lg font-semibold text-gray-200 mb-4">New Custom Module</h3>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm text-gray-400 mb-1">Category</label>
              <input
                type="text"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 bg-neutral-900 border border-gray-700 rounded-md text-gray-200
                           text-sm focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500/30"
                placeholder="custom"
              />
            </div>
            <div>
              <label className="block text-sm text-gray-400 mb-1">Name</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3 py-2 bg-neutral-900 border border-gray-700 rounded-md text-gray-200
                           text-sm focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500/30"
                placeholder="popup_phish"
                autoFocus
              />
            </div>
          </div>

          <div>
            <label className="block text-sm text-gray-400 mb-1">Description</label>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 bg-neutral-900 border border-gray-700 rounded-md text-gray-200
                         text-sm focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500/30"
              placeholder="Opens a fake login popup to capture credentials"
            />
          </div>

          <div>
            <label className="block text-sm text-gray-400 mb-1">Code</label>
            <textarea
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
              rows={18}
              spellCheck={false}
              className="w-full px-3 py-2 bg-neutral-900 border border-gray-700 rounded-md text-gray-200
                         font-mono text-xs leading-relaxed resize-y
                         focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500/30"
            />
          </div>

          {error && <p className="text-red-400 text-xs">{error}</p>}

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-red-600 hover:bg-red-500 disabled:bg-gray-700 text-white text-sm
                         rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-red-500/50"
            >
              {saving ? 'Saving...' : 'Save Module'}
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
